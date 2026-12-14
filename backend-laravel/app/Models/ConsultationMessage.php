<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ConsultationMessage extends Model
{
    protected $fillable = [
        'consultation_id',
        'sender_id',
        'message',
        'attachment_image_url',
        'attached_sensor_snapshot',
        'ai_diagnosis_payload',
        'is_agronomist_validated',
    ];

    protected function casts(): array
    {
        return [
            'attached_sensor_snapshot' => 'array',
            'ai_diagnosis_payload' => 'array',
            'is_agronomist_validated' => 'boolean',
        ];
    }

    public function consultation(): BelongsTo
    {
        return $this->belongsTo(Consultation::class);
    }

    public function sender(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sender_id');
    }
}
