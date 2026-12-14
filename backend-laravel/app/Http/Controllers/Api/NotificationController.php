<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Notification;
use App\Models\NotificationPreference;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class NotificationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = Notification::query()
            ->where('user_id', $request->user()->id)
            ->orderByDesc('created_at');

        if ($request->filled('status')) {
            $query->where('status', $request->string('status'));
        }

        return response()->json(['data' => $query->limit(100)->get()]);
    }

    public function markRead(Request $request, string $notification): JsonResponse
    {
        $model = Notification::query()
            ->byIdentifier($notification)
            ->where('user_id', $request->user()->id)
            ->firstOrFail();

        $model->update([
            'status' => 'read',
            'read_at' => now(),
        ]);

        return response()->json($model->fresh());
    }

    public function getPreferences(Request $request): JsonResponse
    {
        $prefs = NotificationPreference::query()
            ->where('user_id', $request->user()->id)
            ->get();

        return response()->json(['data' => $prefs]);
    }

    public function updatePreferences(Request $request): JsonResponse
    {
        $data = $request->validate([
            'preferences' => ['required', 'array', 'min:1'],
            'preferences.*.channel' => ['required', 'in:in_app,push,whatsapp,sms'],
            'preferences.*.enabled' => ['required', 'boolean'],
            'preferences.*.quiet_from' => ['nullable', 'regex:/^\d{2}:\d{2}$/'],
            'preferences.*.quiet_to' => ['nullable', 'regex:/^\d{2}:\d{2}$/'],
        ]);

        $userId = $request->user()->id;
        foreach ($data['preferences'] as $pref) {
            NotificationPreference::query()->updateOrInsert(
                ['user_id' => $userId, 'channel' => $pref['channel']],
                [
                    'enabled' => (bool) $pref['enabled'],
                    'quiet_from' => $pref['quiet_from'] ?? null,
                    'quiet_to' => $pref['quiet_to'] ?? null,
                ]
            );
        }

        return $this->getPreferences($request);
    }

    public function stream(Request $request): StreamedResponse
    {
        $user = $request->user();

        return response()->stream(function () use ($user): void {
            $notifications = Notification::query()
                ->where('user_id', $user->id)
                ->whereIn('status', ['queued', 'sent'])
                ->orderByDesc('created_at')
                ->limit(20)
                ->get();

            echo "event: connected\n";
            echo 'data: '.json_encode(['user_id' => $user->public_id, 'timestamp' => now()->toIso8601String()])."\n\n";

            foreach ($notifications as $notif) {
                echo "event: notification\n";
                echo 'data: '.json_encode($notif)."\n\n";
            }

            if (ob_get_level() > 0) {
                ob_flush();
            }
            flush();
        }, 200, [
            'Content-Type' => 'text/event-stream',
            'Cache-Control' => 'no-cache',
            'Connection' => 'keep-alive',
        ]);
    }
}
