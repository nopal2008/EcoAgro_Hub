<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ProblemException;
use App\Http\Controllers\Controller;
use App\Models\Farm;
use App\Models\LandPlot;
use App\Services\AuditService;
use App\Services\GeoPolygonService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class FarmController extends Controller
{
    public function __construct(
        private readonly GeoPolygonService $geo,
        private readonly AuditService $audit,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = Farm::query()->withCount('plots');

        if (! $user->hasRole('super_admin')) {
            $query->where('owner_id', $user->id);
        }

        return response()->json(['data' => $query->latest()->get()]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'address' => ['nullable', 'string', 'max:500'],
            'region_code' => ['nullable', 'string', 'max:50'],
            'timezone' => ['nullable', 'string', 'max:64'],
        ]);

        $farm = Farm::query()->create([
            'owner_id' => $request->user()->id,
            'name' => $data['name'],
            'address' => $data['address'] ?? null,
            'region_code' => $data['region_code'] ?? null,
            'timezone' => $data['timezone'] ?? 'Asia/Jakarta',
        ]);

        return response()->json($farm, 201);
    }

    public function show(Request $request, string $farm): JsonResponse
    {
        $farmModel = $this->findOwnedFarmOrFail($request, $farm);

        return response()->json($farmModel->load('plots'));
    }

    public function update(Request $request, string $farm): JsonResponse
    {
        $farmModel = $this->findOwnedFarmOrFail($request, $farm);

        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:150'],
            'address' => ['sometimes', 'nullable', 'string', 'max:500'],
            'region_code' => ['sometimes', 'nullable', 'string', 'max:50'],
            'timezone' => ['sometimes', 'string', 'max:64'],
        ]);

        $farmModel->update($data);

        return response()->json($farmModel->fresh());
    }

    public function destroy(Request $request, string $farm): JsonResponse
    {
        $farmModel = $this->findOwnedFarmOrFail($request, $farm);
        $farmModel->delete();

        return response()->json(['message' => 'Kebun berhasil dihapus (soft delete).']);
    }

    public function storePlot(Request $request, string $farm): JsonResponse
    {
        $farmModel = $this->findOwnedFarmOrFail($request, $farm);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'geometry' => ['required', 'array'],
            'soil_type' => ['required', 'in:loam,sandy,peat,clay,lempung,berpasir,gambut,liat'],
            'target_ph' => ['nullable', 'numeric', 'between:3,9'],
            'bmkg_adm4_code' => ['nullable', 'string', 'max:50'],
            'active_mode' => ['nullable', 'in:api,iot'],
        ]);

        // Authoritative validation & geodesic area computation (client area is ignored)
        $measured = $this->geo->validateAndMeasure($data['geometry']);

        $plot = LandPlot::query()->create([
            'user_id' => $farmModel->owner_id,
            'farm_id' => $farmModel->id,
            'plot_name' => $data['name'],
            'geojson_polygon' => $data['geometry'],
            'area_hectares' => $measured['area_hectares'],
            'center_lat' => $measured['center_lat'],
            'center_lng' => $measured['center_lng'],
            'soil_type' => $data['soil_type'],
            'target_ph' => $data['target_ph'] ?? 6.40,
            'bmkg_adm4_code' => $data['bmkg_adm4_code'] ?? $farmModel->region_code,
            'region_code' => $data['bmkg_adm4_code'] ?? $farmModel->region_code,
            'active_mode' => $data['active_mode'] ?? 'api',
            'risk_status' => 'optimal',
        ]);

        $this->audit->log($request->user(), 'plot.created', 'plot', $plot->public_id, null, [
            'area_hectares' => $plot->area_hectares,
            'farm_id' => $farmModel->public_id,
        ]);

        return response()->json($plot, 201);
    }

    private function findOwnedFarmOrFail(Request $request, string $identifier): Farm
    {
        $farm = Farm::query()->byIdentifier($identifier)->firstOrFail();
        $user = $request->user();

        if (! $user->hasRole('super_admin') && (int) $farm->owner_id !== (int) $user->id) {
            throw new ProblemException('forbidden', 403, 'Anda tidak memiliki akses ke kebun ini.', 'Forbidden');
        }

        return $farm;
    }
}
