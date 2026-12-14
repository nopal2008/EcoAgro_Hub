<?php

namespace App\Services;

use App\Contracts\SporeDriftGatewayInterface;
use App\Contracts\SystemCheckServiceInterface;
use App\Exceptions\SporeDriftUnavailableException;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class SystemCheckService implements SystemCheckServiceInterface
{
    public function __construct(private readonly SporeDriftGatewayInterface $sporeDriftGateway) {}

    public function check(): array
    {
        try {
            $mysql = DB::selectOne('SELECT VERSION() AS version');
            $mysqlStatus = ['connected' => true, 'version' => $mysql->version ?? null];
        } catch (QueryException $exception) {
            Log::warning('System check could not connect to the database.', ['exception' => $exception]);
            $mysqlStatus = ['connected' => false, 'error' => 'Database connection failed.'];
        }

        try {
            $gatewayResponse = $this->sporeDriftGateway->analyze([
                'origin_lat' => -8.1335,
                'origin_lng' => 113.2248,
                'wind_bearing_deg' => 45,
                'radius_meters' => 500,
                'candidate_plots' => [],
            ]);

            $fastApiStatus = [
                'connected' => true,
                'http_status' => $gatewayResponse['http_status'],
                'sample_spore_cone' => $gatewayResponse['data'],
            ];
        } catch (SporeDriftUnavailableException $exception) {
            Log::warning('System check could not reach the FastAPI GIS service.', ['exception' => $exception]);
            $fastApiStatus = [
                'connected' => false,
                'error' => 'FastAPI GIS service is unavailable.',
            ];
        }

        return [
            'laravel_version' => app()->version(),
            'mysql' => $mysqlStatus,
            'fastapi' => $fastApiStatus,
        ];
    }
}
