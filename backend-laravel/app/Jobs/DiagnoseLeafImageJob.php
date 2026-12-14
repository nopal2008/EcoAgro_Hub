<?php

namespace App\Jobs;

use App\Events\AiDiagnosisCompleted;
use App\Models\ConsultationMessage;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use UnexpectedValueException;

class DiagnoseLeafImageJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;

    public function __construct(public readonly int $messageId) {}

    /**
     * @throws ConnectionException
     * @throws RequestException
     */
    public function handle(): void
    {
        $message = ConsultationMessage::query()
            ->with('consultation.landPlot')
            ->findOrFail($this->messageId);

        if (! $message->attachment_image_url) {
            return;
        }

        $image = Storage::disk('public')->get($message->attachment_image_url);
        $response = Http::timeout(30)
            ->withHeaders(['X-Internal-Key' => config('services.ai_gis.key')])
            ->attach('image', $image, basename($message->attachment_image_url))
            ->post(rtrim(config('services.ai_gis.url'), '/').'/ai/diagnose-leaf', [
                'crop_type' => $message->consultation->landPlot->cropRecommendations()->with('crop')->first()?->crop?->name,
            ])
            ->throw();
        $diagnosis = $response->json();

        if (! is_array($diagnosis)) {
            throw new UnexpectedValueException('FastAPI returned an invalid leaf-diagnosis payload.');
        }

        $message->update(['ai_diagnosis_payload' => $diagnosis]);
        AiDiagnosisCompleted::dispatch($message->refresh());
    }
}
