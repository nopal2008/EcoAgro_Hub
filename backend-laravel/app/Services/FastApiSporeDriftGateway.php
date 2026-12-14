<?php

namespace App\Services;

use App\Contracts\SporeDriftGatewayInterface;
use App\Exceptions\SporeDriftUnavailableException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

class FastApiSporeDriftGateway implements SporeDriftGatewayInterface
{
    public function analyze(array $payload): array
    {
        try {
            $response = Http::timeout(5)
                ->withHeaders(['X-Internal-Key' => config('services.ai_gis.key')])
                ->post(rtrim(config('services.ai_gis.url'), '/').'/gis/spore-cone', $payload);
        } catch (ConnectionException $exception) {
            throw new SporeDriftUnavailableException('FastAPI GIS service connection failed.', previous: $exception);
        }

        if (! $response->successful()) {
            throw new SporeDriftUnavailableException(
                "FastAPI GIS service returned HTTP {$response->status()}."
            );
        }

        $data = $response->json();
        if (! is_array($data)) {
            throw new SporeDriftUnavailableException('FastAPI GIS service returned an invalid response.');
        }

        return [
            'http_status' => $response->status(),
            'data' => $data,
        ];
    }
}
