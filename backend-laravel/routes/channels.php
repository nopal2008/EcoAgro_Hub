<?php

use App\Models\Consultation;
use App\Models\LandPlot;
use Illuminate\Support\Facades\Broadcast;

Broadcast::channel('App.Models.User.{id}', function ($user, $id) {
    return (string) $user->id === (string) $id;
});

Broadcast::channel('plot.{plotId}', function ($user, int $plotId): bool {
    $plot = LandPlot::query()->find($plotId);
    if (! $plot) {
        return false;
    }

    return $user->hasRole('super_admin')
        || ($user->hasRole('client') && (int) $plot->user_id === (int) $user->id)
        || ($user->hasAnyRole(['agronomist', 'company_admin'])
            && $user->company_id
            && (int) $plot->company_id === (int) $user->company_id);
});

Broadcast::channel('consultation.{consultationId}', function ($user, int $consultationId): bool {
    $consultation = Consultation::query()->with('landPlot')->find($consultationId);
    if (! $consultation) {
        return false;
    }

    return $user->hasRole('super_admin')
        || (int) $consultation->client_id === (int) $user->id
        || (int) $consultation->agronomist_id === (int) $user->id
        || ($user->hasAnyRole(['agronomist', 'company_admin'])
            && $user->company_id
            && (int) $consultation->landPlot->company_id === (int) $user->company_id);
});

Broadcast::channel('company.{companyId}', function ($user, int $companyId): bool {
    return $user->hasRole('super_admin')
        || ($user->hasAnyRole(['agronomist', 'company_admin'])
            && (int) $user->company_id === $companyId);
});
