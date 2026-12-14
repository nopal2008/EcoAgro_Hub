<?php

namespace App\Http\Controllers\Api;

use App\Contracts\IotIngestionServiceInterface;
use App\Exceptions\InvalidDeviceTokenException;
use App\Http\Controllers\Controller;
use App\Services\IotBatchIngestionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Throwable;

class IotIngestionController extends Controller
{
    public function __construct(
        private readonly IotIngestionServiceInterface $ingestion,
        private readonly IotBatchIngestionService $batchIngestion,
    ) {}

    public function store(Request $request): JsonResponse
    {
        $rawToken = (string) ($request->bearerToken() ?: $request->header('X-Device-Token', ''));

        try {
            $device = $this->ingestion->authenticateDevice($rawToken);
        } catch (InvalidDeviceTokenException) {
            return response()->json([
                'type' => 'https://ecoagro.hub/errors/invalid_device_token',
                'title' => 'Unauthorized',
                'status' => 401,
                'code' => 'invalid_device_token',
                'detail' => 'Device token tidak valid atau sudah dicabut.',
                'message' => 'Device token tidak valid.',
            ], 401);
        }

        // PRD M5 (BE-IOT-03): batch ingestion mode when `readings` array is provided
        if ($request->has('readings')) {
            $validated = $request->validate([
                'readings' => ['required', 'array', 'min:1', 'max:100'],
            ]);

            $summary = $this->batchIngestion->ingestBatch($device, $validated['readings']);

            return response()->json($summary, 202);
        }

        // Backward-compatible single-reading ingestion
        $data = $request->validate([
            'soil_ph' => ['required', 'numeric', 'between:0,14'],
            'air_rain_ph' => ['nullable', 'numeric', 'between:0,14'],
            'soil_moisture_pct' => ['required', 'numeric', 'between:0,100'],
            'air_temp_c' => ['required', 'numeric', 'between:-10,60'],
            'air_humidity_pct' => ['required', 'numeric', 'between:0,100'],
            'wind_speed_kmh' => ['required', 'numeric', 'min:0'],
            'wind_bearing_deg' => ['nullable', 'numeric', 'between:0,360'],
            'wind_direction' => ['nullable', 'string', 'max:10'],
        ]);

        try {
            return response()->json($this->ingestion->ingest($device, $data), 201);
        } catch (Throwable $exception) {
            report($exception);

            return response()->json([
                'message' => 'Data sensor gagal diproses.',
            ], 500);
        }
    }
}
