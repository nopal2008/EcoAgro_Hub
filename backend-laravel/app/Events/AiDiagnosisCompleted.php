<?php

namespace App\Events;

use App\Models\ConsultationMessage;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class AiDiagnosisCompleted implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(public readonly ConsultationMessage $message) {}

    public function broadcastOn(): array
    {
        return [new PrivateChannel('consultation.'.$this->message->consultation_id)];
    }

    public function broadcastAs(): string
    {
        return 'ai.diagnosis.completed';
    }

    public function broadcastWith(): array
    {
        return [
            'message_id' => $this->message->id,
            'consultation_id' => $this->message->consultation_id,
            'ai_diagnosis_payload' => $this->message->ai_diagnosis_payload,
        ];
    }
}
