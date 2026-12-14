<?php

namespace App\Models;

use App\Models\Concerns\HasPublicId;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class LandPlot extends Model
{
    use HasPublicId, SoftDeletes;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'geojson_polygon' => 'array',
            'area_hectares' => 'float',
            'center_lat' => 'float',
            'center_lng' => 'float',
            'soil_ph_estimate' => 'float',
            'target_ph' => 'float',
        ];
    }

    public function farmer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function farm(): BelongsTo
    {
        return $this->belongsTo(Farm::class);
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function partnership(): BelongsTo
    {
        return $this->belongsTo(Partnership::class);
    }

    public function iotDevices(): HasMany
    {
        return $this->hasMany(IotDevice::class);
    }

    public function manualMeasurements(): HasMany
    {
        return $this->hasMany(ManualMeasurement::class);
    }

    public function weatherSnapshots(): HasMany
    {
        return $this->hasMany(WeatherApiSnapshot::class);
    }

    public function calculationRuns(): HasMany
    {
        return $this->hasMany(CalculationRun::class);
    }

    public function cropRecommendations(): HasMany
    {
        return $this->hasMany(CropRecommendation::class);
    }

    public function alerts(): HasMany
    {
        return $this->hasMany(Alert::class);
    }

    public function actionTasks(): HasMany
    {
        return $this->hasMany(ActionTask::class);
    }

    public function consultations(): HasMany
    {
        return $this->hasMany(Consultation::class);
    }

    public function fieldVisits(): HasMany
    {
        return $this->hasMany(FieldVisit::class);
    }

    public function cropCycles(): HasMany
    {
        return $this->hasMany(CropCycle::class);
    }
}
