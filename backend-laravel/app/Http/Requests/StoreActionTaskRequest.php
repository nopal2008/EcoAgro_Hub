<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreActionTaskRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'max:255'],
            'condition_detected' => ['required', 'string'],
            'crop_impact' => ['required', 'string'],
            'exact_action' => ['required', 'string'],
            'priority' => ['sometimes', 'in:low,medium,high'],
            'category' => ['required', 'in:soil_treatment,spray_window,irrigation,drainage,pest_control'],
            'due_at' => ['nullable', 'date'],
        ];
    }
}
