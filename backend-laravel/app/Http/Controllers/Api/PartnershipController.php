<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ProblemException;
use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\LandPlot;
use App\Models\Partnership;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PartnershipController extends Controller
{
    public function __construct(private readonly AuditService $audit) {}

    public function listCompanies(Request $request): JsonResponse
    {
        $query = Company::query()->where('is_active', true);

        if ($request->boolean('verified')) {
            $query->where('is_verified', true);
        }

        return response()->json([
            'data' => $query->orderBy('name')->get(),
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = Partnership::query()->with(['farmer:id,public_id,name,email', 'company:id,public_id,name,is_verified']);

        if ($user->hasRole('super_admin')) {
            // all
        } elseif ($user->hasAnyRole(['agronomist', 'company_admin'])) {
            $query->where('company_id', $user->company_id);
        } else {
            $query->where('farmer_id', $user->id);
        }

        return response()->json(['data' => $query->latest()->get()]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'company_id' => ['required'],
        ]);

        $company = Company::query()->byIdentifier($data['company_id'])->where('is_active', true)->firstOrFail();

        $duplicate = Partnership::query()
            ->where('farmer_id', $user->id)
            ->where('company_id', $company->id)
            ->whereIn('status', ['pending', 'active'])
            ->exists();

        if ($duplicate) {
            throw new ProblemException(
                'partnership_exists',
                409,
                'Kemitraan aktif atau menunggu persetujuan dengan perusahaan ini sudah ada.',
                'Duplicate Partnership'
            );
        }

        $partnership = Partnership::query()->create([
            'farmer_id' => $user->id,
            'company_id' => $company->id,
            'status' => 'pending',
            'data_sharing_consent' => false,
        ]);

        $this->audit->log($user, 'partnership.requested', 'partnership', $partnership->public_id, null, [
            'company_id' => $company->public_id,
        ]);

        return response()->json($partnership->load('company'), 201);
    }

    public function update(Request $request, string $partnership): JsonResponse
    {
        $user = $request->user();
        $model = Partnership::query()->byIdentifier($partnership)->firstOrFail();

        $data = $request->validate([
            'status' => ['required', 'in:active,rejected,ended'],
        ]);

        $isFarmer = (int) $model->farmer_id === (int) $user->id;
        $isCompanySide = $user->hasAnyRole(['company_admin', 'agronomist']) && (int) $user->company_id === (int) $model->company_id;
        $isSuper = $user->hasRole('super_admin');

        if (in_array($data['status'], ['active', 'rejected'], true) && ! ($isCompanySide || $isSuper)) {
            throw new ProblemException('forbidden', 403, 'Hanya pihak perusahaan mitra yang dapat menerima atau menolak kemitraan.', 'Forbidden');
        }

        if ($data['status'] === 'ended' && ! ($isFarmer || $isCompanySide || $isSuper)) {
            throw new ProblemException('forbidden', 403, 'Anda tidak berhak mengakhiri kemitraan ini.', 'Forbidden');
        }

        $before = ['status' => $model->status];
        $updates = ['status' => $data['status']];
        if ($data['status'] === 'active') {
            $updates['started_at'] = now();
        }
        if ($data['status'] === 'ended') {
            $updates['ended_at'] = now();
            $updates['data_sharing_consent'] = false;
            $updates['consent_revoked_at'] = now();
        }

        $model->update($updates);
        $this->audit->log($user, 'partnership.status_changed', 'partnership', $model->public_id, $before, ['status' => $model->status]);

        return response()->json($model->fresh());
    }

    public function updateConsent(Request $request, string $partnership): JsonResponse
    {
        $user = $request->user();
        $model = Partnership::query()->byIdentifier($partnership)->firstOrFail();

        if ((int) $model->farmer_id !== (int) $user->id && ! $user->hasRole('super_admin')) {
            throw new ProblemException('forbidden', 403, 'Hanya petani pemilik yang dapat mengubah persetujuan berbagi data.', 'Forbidden');
        }

        $data = $request->validate([
            'granted' => ['required', 'boolean'],
        ]);

        $before = ['data_sharing_consent' => $model->data_sharing_consent];
        $granted = (bool) $data['granted'];

        $model->update([
            'data_sharing_consent' => $granted,
            'consent_granted_at' => $granted ? now() : $model->consent_granted_at,
            'consent_revoked_at' => $granted ? null : now(),
        ]);

        $this->audit->log($user, 'partnership.consent_updated', 'partnership', $model->public_id, $before, [
            'data_sharing_consent' => $granted,
        ]);

        return response()->json($model->fresh());
    }

    public function linkPlot(Request $request, string $plot): JsonResponse
    {
        $user = $request->user();
        $plotModel = LandPlot::query()->byIdentifier($plot)->firstOrFail();

        if ((int) $plotModel->user_id !== (int) $user->id && ! $user->hasRole('super_admin')) {
            throw new ProblemException('forbidden', 403, 'Anda bukan pemilik blok lahan ini.', 'Forbidden');
        }

        $data = $request->validate([
            'partnership_id' => ['required'],
        ]);

        $partnership = Partnership::query()
            ->byIdentifier($data['partnership_id'])
            ->where('farmer_id', $plotModel->user_id)
            ->where('status', 'active')
            ->first();

        if (! $partnership) {
            throw new ProblemException(
                'partnership_not_active',
                422,
                'Kemitraan harus berstatus aktif milik petani yang sama untuk ditautkan ke blok lahan.',
                'Invalid Partnership'
            );
        }

        $plotModel->update([
            'partnership_id' => $partnership->id,
            'company_id' => $partnership->company_id,
        ]);

        $this->audit->log($user, 'plot.partnership_linked', 'plot', $plotModel->public_id, null, [
            'partnership_id' => $partnership->public_id,
        ]);

        return response()->json($plotModel->fresh('partnership'));
    }
}
