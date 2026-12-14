<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateFieldVisitRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'status' => ['required', 'in:scheduled,completed,cancelled'],
            'scheduled_at' => ['required_if:status,scheduled', 'nullable', 'date', 'after:now'],
            'assigned_officer_id' => ['required_if:status,scheduled', 'nullable', 'integer', 'exists:users,id'],
            'officer_notes' => ['nullable', 'string'],
        ];
    }
}
