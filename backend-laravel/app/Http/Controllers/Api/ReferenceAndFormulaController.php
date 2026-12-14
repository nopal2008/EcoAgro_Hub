<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ProblemException;
use App\Http\Controllers\Controller;
use App\Models\Crop;
use App\Models\CropSeasonFit;
use App\Models\FormulaVersion;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ReferenceAndFormulaController extends Controller
{
    public function __construct(private readonly AuditService $audit) {}

    public function listCrops(): JsonResponse
    {
        return response()->json([
            'data' => Crop::query()->with('seasonFits')->orderBy('name')->get(),
        ]);
    }

    public function storeCrop(Request $request): JsonResponse
    {
        if (! $request->user()->hasRole('super_admin')) {
            throw new ProblemException('forbidden', 403, 'Hanya super admin yang dapat menambah referensi tanaman.', 'Forbidden');
        }

        $data = $request->validate([
            'name' => ['required', 'string', 'max:100', 'unique:crops,name'],
            'min_ph' => ['required', 'numeric', 'between:0,14'],
            'max_ph' => ['required', 'numeric', 'gt:min_ph', 'between:0,14'],
            'optimal_temp_min' => ['required', 'numeric'],
            'optimal_temp_max' => ['required', 'numeric', 'gte:optimal_temp_min'],
            'preferred_season' => ['required', 'string', 'max:30'],
            'growth_duration_days' => ['required', 'integer', 'min:1'],
            'season_fits' => ['nullable', 'array'],
        ]);

        $crop = Crop::query()->create(collect($data)->except('season_fits')->all());

        if (! empty($data['season_fits'])) {
            foreach ($data['season_fits'] as $phase => $pct) {
                if (in_array($phase, ['dry', 'transition', 'wet'], true)) {
                    CropSeasonFit::query()->updateOrInsert(
                        ['crop_id' => $crop->id, 'season_phase' => $phase],
                        ['fit_pct' => (int) $pct]
                    );
                }
            }
        }

        $this->audit->log($request->user(), 'admin.crop_created', 'crop', $crop->id, null, $crop->toArray());

        return response()->json($crop->load('seasonFits'), 201);
    }

    public function listFormulas(Request $request): JsonResponse
    {
        $query = FormulaVersion::query()->with('validatedBy:id,public_id,name');
        if ($request->filled('code')) {
            $query->where('code', $request->string('code'));
        }

        return response()->json(['data' => $query->orderBy('code')->orderByDesc('version')->get()]);
    }

    public function storeFormula(Request $request): JsonResponse
    {
        if (! $request->user()->hasAnyRole(['agronomist', 'super_admin'])) {
            throw new ProblemException('forbidden', 403, 'Hanya agronomis atau super admin yang dapat membuat versi formula.', 'Forbidden');
        }

        $data = $request->validate([
            'code' => ['required', 'string', 'max:64'],
            'params' => ['required', 'array'],
            'source_ref' => ['nullable', 'string', 'max:255'],
        ]);

        $nextVersion = ((int) FormulaVersion::query()->where('code', $data['code'])->max('version')) + 1;

        $formula = FormulaVersion::query()->create([
            'code' => $data['code'],
            'version' => $nextVersion,
            'params' => $data['params'],
            'status' => 'draft',
            'source_ref' => $data['source_ref'] ?? null,
        ]);

        $this->audit->log($request->user(), 'formula.created', 'formula_version', $formula->public_id, null, [
            'code' => $formula->code,
            'version' => $formula->version,
        ]);

        return response()->json($formula, 201);
    }

    public function validateFormula(Request $request, string $formula): JsonResponse
    {
        if (! $request->user()->hasAnyRole(['agronomist', 'super_admin'])) {
            throw new ProblemException('forbidden', 403, 'Hanya agronomis atau super admin yang dapat memvalidasi formula.', 'Forbidden');
        }

        $model = FormulaVersion::query()->byIdentifier($formula)->firstOrFail();
        $before = ['status' => $model->status];

        $model->update([
            'status' => 'validated',
            'validated_by_id' => $request->user()->id,
            'validated_at' => now(),
        ]);

        $this->audit->log($request->user(), 'formula.validated', 'formula_version', $model->public_id, $before, [
            'status' => 'validated',
            'code' => $model->code,
            'version' => $model->version,
        ]);

        return response()->json($model->fresh('validatedBy:id,public_id,name'));
    }
}
