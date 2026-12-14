<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ProblemException;
use App\Http\Controllers\Controller;
use App\Models\Alert;
use App\Models\AuditLog;
use App\Models\Company;
use App\Models\Consultation;
use App\Models\CropCycle;
use App\Models\IntegrationRun;
use App\Models\LogisticsJob;
use App\Services\AuditService;
use App\Services\PlotAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CompanyPortalController extends Controller
{
    public function __construct(
        private readonly PlotAccessService $plotAccess,
        private readonly AuditService $audit,
    ) {}

    public function dashboard(Request $request): JsonResponse
    {
        $this->ensureCompanyRole($request);
        $plots = $this->plotAccess->visiblePlots($request->user())->get();
        $plotIds = $plots->pluck('id');

        return response()->json([
            'kpis' => [
                'total_consented_plots' => $plots->count(),
                'total_area_hectares' => round((float) $plots->sum('area_hectares'), 4),
                'critical_plots' => $plots->where('risk_status', 'critical')->count(),
                'warning_plots' => $plots->where('risk_status', 'warning')->count(),
                'optimal_plots' => $plots->where('risk_status', 'optimal')->count(),
                'open_alerts' => Alert::query()->whereIn('land_plot_id', $plotIds)->where('is_resolved', false)->count(),
                'open_consultations' => Consultation::query()->whereIn('land_plot_id', $plotIds)->where('status', 'open')->count(),
            ],
        ]);
    }

    public function plots(Request $request): JsonResponse
    {
        $this->ensureCompanyRole($request);
        $plots = $this->plotAccess->visiblePlots($request->user())->with('farmer:id,public_id,name')->get();

        $features = $plots->map(fn ($plot) => [
            'type' => 'Feature',
            'geometry' => $plot->geojson_polygon,
            'properties' => [
                'id' => $plot->id,
                'public_id' => $plot->public_id,
                'plot_name' => $plot->plot_name,
                'farmer_name' => $plot->farmer?->name,
                'area_hectares' => (float) $plot->area_hectares,
                'active_mode' => $plot->active_mode,
                'risk_status' => $plot->risk_status,
            ],
        ])->values();

        return response()->json([
            'type' => 'FeatureCollection',
            'features' => $features,
        ]);
    }

    public function incidents(Request $request): JsonResponse
    {
        $this->ensureCompanyRole($request);
        $plotIds = $this->plotAccess->visiblePlots($request->user())->pluck('id');

        return response()->json([
            'data' => Alert::query()
                ->whereIn('land_plot_id', $plotIds)
                ->where('is_resolved', false)
                ->with('landPlot:id,public_id,plot_name')
                ->latest()
                ->limit(100)
                ->get(),
        ]);
    }

    public function consultations(Request $request): JsonResponse
    {
        $this->ensureCompanyRole($request);
        $plotIds = $this->plotAccess->visiblePlots($request->user())->pluck('id');

        $query = Consultation::query()
            ->whereIn('land_plot_id', $plotIds)
            ->with(['landPlot:id,public_id,plot_name', 'client:id,public_id,name', 'agronomist:id,public_id,name']);

        if ($request->filled('status')) {
            $query->where('status', $request->string('status'));
        }

        return response()->json(['data' => $query->latest()->limit(100)->get()]);
    }

    public function harvestForecast(Request $request): JsonResponse
    {
        $this->ensureCompanyRole($request);
        $plotIds = $this->plotAccess->visiblePlots($request->user())->pluck('id');

        $cycles = CropCycle::query()
            ->whereIn('land_plot_id', $plotIds)
            ->where('status', 'active')
            ->with(['landPlot.farmer:id,public_id,name', 'crop:id,name', 'logisticsJobs'])
            ->get();

        $rows = $cycles->map(function (CropCycle $cycle) {
            $latestWeather = $cycle->landPlot?->weatherSnapshots()->latest('fetched_at')->first();

            return [
                'cycle_public_id' => $cycle->public_id,
                'plot_public_id' => $cycle->landPlot?->public_id,
                'plot_name' => $cycle->landPlot?->plot_name,
                'farmer_name' => $cycle->landPlot?->farmer?->name,
                'crop_name' => $cycle->crop?->name,
                'current_phase' => $cycle->current_phase,
                'estimated_harvest_date' => $cycle->estimated_harvest_date?->toDateString(),
                'estimated_yield_tons' => $cycle->estimated_yield_tons, // null if unvalidated
                'ndvi_index' => $latestWeather?->ndvi_index, // null if unavailable
                'offtaker_status' => $cycle->offtaker_status,
                'logistics_jobs_count' => $cycle->logisticsJobs->count(),
            ];
        });

        return response()->json(['data' => $rows]);
    }

    public function storeLogisticsJob(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $user->hasAnyRole(['company_admin', 'super_admin'])) {
            throw new ProblemException('forbidden', 403, 'Hanya admin perusahaan atau super admin yang dapat membuat jadwal logistik.', 'Forbidden');
        }

        $data = $request->validate([
            'crop_cycle_id' => ['required'],
            'job_type' => ['required', 'in:lime_delivery,fertilizer_delivery,harvest_pickup'],
            'scheduled_at' => ['required', 'date'],
            'quantity' => ['nullable', 'numeric', 'min:0'],
            'unit' => ['nullable', 'string', 'max:30'],
            'note' => ['nullable', 'string', 'max:500'],
        ]);

        $cycle = CropCycle::query()->byIdentifier($data['crop_cycle_id'])->firstOrFail();
        $plot = $this->plotAccess->findVisiblePlotOrFail($user, $cycle->land_plot_id);

        $companyId = $user->company_id ?? $plot->company_id;
        if (! $companyId) {
            throw new ProblemException('company_required', 422, 'Perusahaan mitra tidak ditemukan untuk jadwal logistik ini.', 'Company Required');
        }

        $job = LogisticsJob::query()->create([
            'crop_cycle_id' => $cycle->id,
            'company_id' => $companyId,
            'job_type' => $data['job_type'],
            'status' => 'planned',
            'scheduled_at' => $data['scheduled_at'],
            'quantity' => $data['quantity'] ?? null,
            'unit' => $data['unit'] ?? null,
            'note' => $data['note'] ?? null,
        ]);

        return response()->json($job, 201);
    }

    public function updateLogisticsJob(Request $request, string $job): JsonResponse
    {
        $user = $request->user();
        if (! $user->hasAnyRole(['company_admin', 'super_admin'])) {
            throw new ProblemException('forbidden', 403, 'Hanya admin perusahaan atau super admin yang dapat memperbarui jadwal logistik.', 'Forbidden');
        }

        $model = LogisticsJob::query()->byIdentifier($job)->firstOrFail();
        if (! $user->hasRole('super_admin') && (int) $model->company_id !== (int) $user->company_id) {
            throw new ProblemException('forbidden', 403, 'Jadwal logistik bukan milik perusahaan Anda.', 'Forbidden');
        }

        $data = $request->validate([
            'status' => ['sometimes', 'in:planned,in_transit,done,cancelled'],
            'scheduled_at' => ['sometimes', 'date'],
            'quantity' => ['sometimes', 'nullable', 'numeric', 'min:0'],
            'unit' => ['sometimes', 'nullable', 'string', 'max:30'],
            'note' => ['sometimes', 'nullable', 'string', 'max:500'],
        ]);

        $model->update($data);

        return response()->json($model->fresh());
    }

    public function verifyCompany(Request $request, string $company): JsonResponse
    {
        if (! $request->user()->hasRole('super_admin')) {
            throw new ProblemException('forbidden', 403, 'Hanya super admin yang dapat memverifikasi perusahaan mitra.', 'Forbidden');
        }

        $model = Company::query()->byIdentifier($company)->firstOrFail();
        $data = $request->validate(['is_verified' => ['required', 'boolean']]);

        $before = ['is_verified' => $model->is_verified];
        $model->update(['is_verified' => (bool) $data['is_verified']]);

        $this->audit->log($request->user(), 'admin.company_verified', 'company', $model->public_id, $before, [
            'is_verified' => $model->is_verified,
        ]);

        return response()->json($model->fresh());
    }

    public function integrationRuns(Request $request): JsonResponse
    {
        if (! $request->user()->hasRole('super_admin')) {
            throw new ProblemException('forbidden', 403, 'Hanya super admin yang dapat melihat log integrasi.', 'Forbidden');
        }

        return response()->json([
            'data' => IntegrationRun::query()->orderByDesc('started_at')->limit(100)->get(),
        ]);
    }

    public function auditLogs(Request $request): JsonResponse
    {
        if (! $request->user()->hasRole('super_admin')) {
            throw new ProblemException('forbidden', 403, 'Hanya super admin yang dapat melihat audit log.', 'Forbidden');
        }

        return response()->json([
            'data' => AuditLog::query()->with('actor:id,public_id,name,email')->orderByDesc('created_at')->limit(100)->get(),
        ]);
    }

    private function ensureCompanyRole(Request $request): void
    {
        if (! $request->user()->hasAnyRole(['agronomist', 'company_admin', 'super_admin'])) {
            throw new ProblemException('forbidden', 403, 'Endpoint ini hanya dapat diakses oleh pihak perusahaan mitra atau admin.', 'Forbidden');
        }
    }
}
