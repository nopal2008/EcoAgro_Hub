<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StorePlotRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'plot_name' => ['required', 'string', 'max:255'],
            'region_code' => ['nullable', 'string', 'max:50'],
            'geojson_polygon' => ['required', 'array'],
            'geojson_polygon.type' => ['required', 'in:Polygon'],
            'geojson_polygon.coordinates' => ['required', 'array', 'min:1'],
            'geojson_polygon.coordinates.*' => ['required', 'array', 'min:4'],
            'geojson_polygon.coordinates.*.*' => ['required', 'array', 'size:2'],
            'geojson_polygon.coordinates.*.*.0' => ['required', 'numeric', 'between:-180,180'],
            'geojson_polygon.coordinates.*.*.1' => ['required', 'numeric', 'between:-90,90'],
            'active_mode' => ['sometimes', 'in:api,iot'],
            'soil_type' => ['nullable', 'in:berpasir,lempung,liat,gambut'],
        ];
    }
}
