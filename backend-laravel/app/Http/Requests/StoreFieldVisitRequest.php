<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreFieldVisitRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'land_plot_id' => ['required', 'integer', 'exists:land_plots,id'],
            'purpose' => ['required', 'string'],
        ];
    }
}
