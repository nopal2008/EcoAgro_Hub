<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ProblemException;
use App\Http\Controllers\Controller;
use App\Models\DeviceCalibration;
use App\Models\IotDevice;
use App\Models\SensorReading;
use App\Services\AuditService;
use App\Services\PlotAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class IotDeviceController extends Controller
{
    public function __construct(
        private readonly PlotAccessService $plotAccess,
        private readonly AuditService $audit,
    ) {}

    public function index(Request $request, string $plot): JsonResponse
    {
        $plotModel = $this->plotAccess->findVisiblePlotOrFail($request->user(), $plot);

        return response()->json([
            'data' => $plotModel->iotDevices()->whereNull('revoked_at')->with('calibrations')->get(),
        ]);
    }

    public function store(Request $request, string $plot): JsonResponse
    {
        $user = $request->user();
        $plotModel = $this->plotAccess->findVisiblePlotOrFail($user, $plot);

        if (! $user->hasAnyRole(['super_admin', 'company_admin']) && (int) $plotModel->user_id !== (int) $user->id) {
            throw new ProblemException('forbidden', 403, 'Anda tidak berhak mendaftarkan perangkat IoT pada blok ini.', 'Forbidden');
        }

        $data = $request->validate([
            'device_code' => ['required', 'string', 'max:64', 'unique:iot_devices,device_code'],
            'connectivity' => ['nullable', 'in:wifi,lora,gsm'],
            'firmware_version' => ['nullable', 'string', 'max:50'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
        ]);

        $prefix = 'eco_'.Str::lower(Str::random(8));
        $secret = Str::random(40);
        $rawToken = "{$prefix}.{$secret}";

        $device = IotDevice::query()->create([
            'land_plot_id' => $plotModel->id,
            'device_code' => $data['device_code'],
            'api_token' => hash('sha256', $rawToken), // never store raw token
            'token_hash' => hash('sha256', $rawToken),
            'token_prefix' => $prefix,
            'connectivity' => $data['connectivity'] ?? 'wifi',
            'firmware_version' => $data['firmware_version'] ?? null,
            'latitude' => $data['latitude'] ?? $plotModel->center_lat,
            'longitude' => $data['longitude'] ?? $plotModel->center_lng,
            'status' => 'offline',
        ]);

        $this->audit->log($user, 'iot_device.registered', 'iot_device', $device->public_id, null, [
            'device_code' => $device->device_code,
            'plot_id' => $plotModel->public_id,
        ]);

        return response()->json([
            'device' => $device,
            'device_token' => $rawToken,
            'notice' => 'Simpan token ini sekarang. Token hanya ditampilkan sekali.',
        ], 201);
    }

    public function rotateToken(Request $request, string $device): JsonResponse
    {
        $deviceModel = $this->findAuthorizedDeviceOrFail($request, $device);

        $prefix = 'eco_'.Str::lower(Str::random(8));
        $secret = Str::random(40);
        $rawToken = "{$prefix}.{$secret}";
        $hash = hash('sha256', $rawToken);

        $deviceModel->update([
            'api_token' => $hash,
            'token_hash' => $hash,
            'token_prefix' => $prefix,
        ]);

        $this->audit->log($request->user(), 'iot_device.token_rotated', 'iot_device', $deviceModel->public_id);

        return response()->json([
            'device_public_id' => $deviceModel->public_id,
            'token_prefix' => $prefix,
            'device_token' => $rawToken,
            'notice' => 'Token baru hanya ditampilkan sekali. Token lama langsung tidak berlaku.',
        ]);
    }

    public function destroy(Request $request, string $device): JsonResponse
    {
        $deviceModel = $this->findAuthorizedDeviceOrFail($request, $device);

        $deviceModel->update([
            'status' => 'offline',
            'revoked_at' => now(),
        ]);

        $this->audit->log($request->user(), 'iot_device.revoked', 'iot_device', $deviceModel->public_id);

        return response()->json(['message' => 'Perangkat IoT berhasil dicabut aksesnya.']);
    }

    public function storeCalibration(Request $request, string $device): JsonResponse
    {
        $deviceModel = $this->findAuthorizedDeviceOrFail($request, $device);

        $data = $request->validate([
            'sensor' => ['required', 'in:soil_ph,rain_ph,soil_moisture,air_temp,humidity,wind'],
            'method' => ['nullable', 'string', 'max:100'],
            'offset_value' => ['nullable', 'numeric'],
            'slope_value' => ['nullable', 'numeric'],
            'calibrated_at' => ['required', 'date'],
            'next_due_at' => ['nullable', 'date', 'after:calibrated_at'],
            'note' => ['nullable', 'string', 'max:500'],
        ]);

        $calibration = DeviceCalibration::query()->create(array_merge($data, [
            'iot_device_id' => $deviceModel->id,
            'performed_by_id' => $request->user()->id,
        ]));

        return response()->json($calibration, 201);
    }

    public function readings(Request $request, string $device): JsonResponse
    {
        $deviceModel = IotDevice::query()->byIdentifier($device)->with('landPlot')->firstOrFail();
        $this->plotAccess->findVisiblePlotOrFail($request->user(), $deviceModel->land_plot_id);

        $query = SensorReading::query()->where('iot_device_id', $deviceModel->id);
        if ($request->filled('from')) {
            $query->where('recorded_at', '>=', $request->string('from'));
        }
        if ($request->filled('to')) {
            $query->where('recorded_at', '<=', $request->string('to'));
        }

        $bucket = $request->string('bucket', 'raw')->toString();
        $rows = $query->orderBy('recorded_at')->limit(500)->get();

        if ($bucket === 'hour' || $bucket === 'day') {
            $format = $bucket === 'hour' ? 'Y-m-d H:00:00' : 'Y-m-d';
            $grouped = $rows->where('quality', 'ok')->groupBy(fn ($r) => $r->recorded_at?->format($format))->map(function ($items, $key) {
                return [
                    'bucket' => $key,
                    'soil_ph' => round((float) $items->avg('soil_ph'), 2),
                    'soil_moisture_pct' => round((float) $items->avg('soil_moisture_pct'), 2),
                    'air_temp_c' => round((float) $items->avg('air_temp_c'), 2),
                    'wind_speed_kmh' => round((float) $items->avg('wind_speed_kmh'), 2),
                    'samples' => $items->count(),
                ];
            })->values();

            return response()->json(['bucket' => $bucket, 'data' => $grouped]);
        }

        return response()->json(['bucket' => 'raw', 'data' => $rows]);
    }

    private function findAuthorizedDeviceOrFail(Request $request, string $identifier): IotDevice
    {
        $device = IotDevice::query()->byIdentifier($identifier)->with('landPlot')->firstOrFail();
        $plot = $this->plotAccess->findVisiblePlotOrFail($request->user(), $device->land_plot_id);
        $user = $request->user();

        if (! $user->hasAnyRole(['super_admin', 'company_admin']) && (int) $plot->user_id !== (int) $user->id) {
            throw new ProblemException('forbidden', 403, 'Anda tidak berhak mengelola perangkat IoT ini.', 'Forbidden');
        }

        return $device;
    }
}
