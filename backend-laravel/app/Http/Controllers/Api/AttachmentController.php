<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ProblemException;
use App\Http\Controllers\Controller;
use App\Models\Attachment;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class AttachmentController extends Controller
{
    private const MAX_SIZE_BYTES = 8_388_608; // 8 MB

    private const ALLOWED_MIMES = ['image/jpeg', 'image/png', 'image/webp'];

    public function presign(Request $request): JsonResponse
    {
        $data = $request->validate([
            'kind' => ['nullable', 'in:leaf_photo,attachment,report'],
            'mime_type' => ['required', 'string', 'in:image/jpeg,image/png,image/webp'],
            'size_bytes' => ['required', 'integer', 'min:1', 'max:'.self::MAX_SIZE_BYTES],
            'filename' => ['nullable', 'string', 'max:180'],
        ]);

        $ext = match ($data['mime_type']) {
            'image/png' => 'png',
            'image/webp' => 'webp',
            default => 'jpg',
        };

        $storageKey = 'attachments/'.now()->format('Y/m/d').'/'.Str::uuid().'.'.$ext;

        $attachment = Attachment::query()->create([
            'owner_id' => $request->user()->id,
            'kind' => $data['kind'] ?? 'attachment',
            'storage_key' => $storageKey,
            'mime_type' => $data['mime_type'],
            'size_bytes' => $data['size_bytes'],
        ]);

        $uploadUrl = url("/api/v1/uploads/{$attachment->public_id}/content");

        return response()->json([
            'attachment' => $attachment,
            'upload_url' => $uploadUrl,
            'method' => 'PUT',
            'headers' => [
                'Content-Type' => $data['mime_type'],
            ],
        ], 201);
    }

    public function uploadContent(Request $request, string $attachment): JsonResponse
    {
        $model = Attachment::query()->byIdentifier($attachment)->firstOrFail();

        if ((int) $model->owner_id !== (int) $request->user()->id) {
            throw new ProblemException('forbidden', 403, 'Anda bukan pemilik lampiran ini.', 'Forbidden');
        }

        $content = $request->getContent();
        if ($content === '' && $request->hasFile('file')) {
            $content = (string) file_get_contents($request->file('file')->getRealPath());
        }

        if (strlen($content) === 0 || strlen($content) > self::MAX_SIZE_BYTES) {
            throw new ProblemException('invalid_file_size', 422, 'Ukuran berkas tidak valid (maksimal 8 MB).', 'Invalid File');
        }

        Storage::disk(config('filesystems.default', 'local'))->put($model->storage_key, $content);

        return response()->json([
            'attachment_id' => $model->public_id,
            'size_bytes' => strlen($content),
            'checksum_sha256' => hash('sha256', $content),
        ]);
    }

    public function confirm(Request $request, string $attachment): JsonResponse
    {
        $model = Attachment::query()->byIdentifier($attachment)->firstOrFail();

        if ((int) $model->owner_id !== (int) $request->user()->id) {
            throw new ProblemException('forbidden', 403, 'Anda bukan pemilik lampiran ini.', 'Forbidden');
        }

        $disk = Storage::disk(config('filesystems.default', 'local'));
        if (! $disk->exists($model->storage_key)) {
            throw new ProblemException('upload_missing', 422, 'Berkas belum diunggah ke penyimpanan.', 'Upload Not Found');
        }

        $content = $disk->get($model->storage_key);
        $actualSize = strlen($content);
        if ($actualSize === 0 || $actualSize > self::MAX_SIZE_BYTES) {
            throw new ProblemException('invalid_file_size', 422, 'Ukuran berkas melebihi batas 8 MB.', 'Invalid File');
        }

        if (! in_array($model->mime_type, self::ALLOWED_MIMES, true)) {
            throw new ProblemException('invalid_mime_type', 422, 'Hanya gambar jpeg/png/webp yang diizinkan.', 'Invalid File');
        }

        $model->update([
            'size_bytes' => $actualSize,
            'checksum_sha256' => hash('sha256', $content),
            'confirmed_at' => now(),
        ]);

        return response()->json($model->fresh());
    }
}
