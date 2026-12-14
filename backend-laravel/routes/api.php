<?php

use App\Http\Controllers\Api\ActionTaskController;
use App\Http\Controllers\Api\AlertController;
use App\Http\Controllers\Api\AttachmentController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CompanyCommandCenterController;
use App\Http\Controllers\Api\CompanyPortalController;
use App\Http\Controllers\Api\ConsultationController;
use App\Http\Controllers\Api\CropCycleController;
use App\Http\Controllers\Api\DecisionController;
use App\Http\Controllers\Api\FarmController;
use App\Http\Controllers\Api\FieldVisitController;
use App\Http\Controllers\Api\IotDeviceController;
use App\Http\Controllers\Api\IotIngestionController;
use App\Http\Controllers\Api\LandPlotController;
use App\Http\Controllers\Api\ManualMeasurementController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\PartnershipController;
use App\Http\Controllers\Api\ReferenceAndFormulaController;
use App\Http\Controllers\Api\SystemCheckController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

// Health probes (PRD §6)
Route::get('/healthz', fn () => response()->json(['status' => 'ok', 'timestamp' => now()->toIso8601String()]));
Route::get('/readyz', function () {
    try {
        DB::select('SELECT 1');

        return response()->json(['status' => 'ready', 'database' => 'ok']);
    } catch (\Throwable $e) {
        return response()->json(['status' => 'not_ready', 'database' => 'error'], 503);
    }
});

// Legacy unprefixed routes (backward compatibility)
Route::post('/auth/register', [AuthController::class, 'register'])->middleware('throttle:10,1');
Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:10,1');
Route::post('/auth/refresh', [AuthController::class, 'refresh'])->middleware('throttle:20,1');
Route::post('/iot/readings', [IotIngestionController::class, 'store']);
Route::get('/system-check', SystemCheckController::class);

Route::middleware('auth:sanctum')->group(function (): void {
    Route::get('/user', fn (Request $request) => $request->user());
    Route::post('/auth/logout', [AuthController::class, 'logout']);

    Route::get('/plots', [LandPlotController::class, 'index']);
    Route::post('/plots', [LandPlotController::class, 'store']);
    Route::get('/plots/{plot}', [LandPlotController::class, 'show']);
    Route::patch('/plots/{plot}/mode', [LandPlotController::class, 'switchMode']);
    Route::get('/plots/{plot}/dashboard', [LandPlotController::class, 'dashboard']);
    Route::post('/plots/{plot}/sync-weather', [LandPlotController::class, 'syncWeather']);

    Route::get('/plots/{plot}/tasks', [ActionTaskController::class, 'index']);
    Route::post('/plots/{plot}/tasks', [ActionTaskController::class, 'store']);
    Route::patch('/tasks/{task}/status', [ActionTaskController::class, 'updateStatus']);

    Route::post('/plots/{plot}/consultations', [ConsultationController::class, 'store']);
    Route::get('/consultations/{consultation}/messages', [ConsultationController::class, 'index']);
    Route::post('/consultations/{consultation}/messages', [ConsultationController::class, 'storeMessage']);
    Route::patch('/consultation-messages/{message}/diagnosis', [ConsultationController::class, 'validateDiagnosis']);

    Route::get('/field-visits', [FieldVisitController::class, 'index']);
    Route::post('/field-visits', [FieldVisitController::class, 'store']);
    Route::patch('/field-visits/{visit}', [FieldVisitController::class, 'update']);

    Route::get('/company/command-center', CompanyCommandCenterController::class);
});

// PRD v1 API Routes (/api/v1/*)
Route::prefix('v1')->group(function (): void {
    // M1: Public Auth
    Route::post('/auth/register', [AuthController::class, 'register'])->middleware('throttle:10,1');
    Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:5,1');
    Route::post('/auth/refresh', [AuthController::class, 'refresh'])->middleware('throttle:20,1');

    // M5: IoT Device Ingestion (Bearer or X-Device-Token)
    Route::post('/iot/readings', [IotIngestionController::class, 'store'])->middleware('throttle:120,1');

    // M4: Public Crops Reference
    Route::get('/crops', [ReferenceAndFormulaController::class, 'listCrops']);

    Route::middleware('auth:sanctum')->group(function (): void {
        // M1: Profile & Staff Invite
        Route::post('/auth/logout', [AuthController::class, 'logout']);
        Route::get('/me', [AuthController::class, 'me']);
        Route::patch('/me', [AuthController::class, 'updateMe']);
        Route::post('/companies/{company}/staff', [AuthController::class, 'inviteStaff']);

        // M2: Companies & Partnerships + Consent
        Route::get('/companies', [PartnershipController::class, 'listCompanies']);
        Route::get('/partnerships', [PartnershipController::class, 'index']);
        Route::post('/partnerships', [PartnershipController::class, 'store']);
        Route::patch('/partnerships/{partnership}', [PartnershipController::class, 'update']);
        Route::put('/partnerships/{partnership}/consent', [PartnershipController::class, 'updateConsent']);
        Route::post('/plots/{plot}/partnership', [PartnershipController::class, 'linkPlot']);

        // M3: Farms & Plots (GIS)
        Route::get('/farms', [FarmController::class, 'index']);
        Route::post('/farms', [FarmController::class, 'store']);
        Route::get('/farms/{farm}', [FarmController::class, 'show']);
        Route::patch('/farms/{farm}', [FarmController::class, 'update']);
        Route::delete('/farms/{farm}', [FarmController::class, 'destroy']);
        Route::post('/farms/{farm}/plots', [FarmController::class, 'storePlot']);

        Route::get('/plots', [LandPlotController::class, 'index']);
        Route::post('/plots', [LandPlotController::class, 'store']);
        Route::get('/plots/{plot}', [LandPlotController::class, 'show']);
        Route::patch('/plots/{plot}/mode', [LandPlotController::class, 'switchMode']);
        Route::get('/plots/{plot}/dashboard', [LandPlotController::class, 'dashboard']);
        Route::post('/plots/{plot}/sync-weather', [LandPlotController::class, 'syncWeather']);

        // M5: IoT Device Management & Calibrations
        Route::get('/plots/{plot}/devices', [IotDeviceController::class, 'index']);
        Route::post('/plots/{plot}/devices', [IotDeviceController::class, 'store']);
        Route::post('/devices/{device}/rotate-token', [IotDeviceController::class, 'rotateToken']);
        Route::delete('/devices/{device}', [IotDeviceController::class, 'destroy']);
        Route::post('/devices/{device}/calibrations', [IotDeviceController::class, 'storeCalibration']);
        Route::get('/devices/{device}/readings', [IotDeviceController::class, 'readings']);

        // M6: Manual Measurements
        Route::get('/plots/{plot}/measurements', [ManualMeasurementController::class, 'index']);
        Route::post('/plots/{plot}/measurements', [ManualMeasurementController::class, 'store']);

        // M7, M8, M16: Weather, Decision Engine, History & Export
        Route::get('/plots/{plot}/weather', [DecisionController::class, 'weather']);
        Route::get('/plots/{plot}/weather/history', [DecisionController::class, 'weatherHistory']);
        Route::get('/plots/{plot}/decision-summary', [DecisionController::class, 'decisionSummary']);
        Route::post('/plots/{plot}/calculations/{kind}', [DecisionController::class, 'runCalculation']);
        Route::get('/plots/{plot}/history', [DecisionController::class, 'history']);
        Route::get('/plots/{plot}/export.csv', [DecisionController::class, 'exportCsv']);

        // M9: Alerts
        Route::get('/alerts', [AlertController::class, 'index']);
        Route::post('/alerts/{alert}/acknowledge', [AlertController::class, 'acknowledge']);
        Route::post('/alerts/{alert}/resolve', [AlertController::class, 'resolve']);

        // M10: Action Tasks
        Route::get('/plots/{plot}/tasks', [ActionTaskController::class, 'index']);
        Route::post('/plots/{plot}/tasks', [ActionTaskController::class, 'store']);
        Route::patch('/tasks/{task}/status', [ActionTaskController::class, 'updateStatus']);
        Route::post('/tasks/{task}/validate', [ActionTaskController::class, 'validateTask']);

        // M11: Notifications & SSE Stream
        Route::get('/notifications', [NotificationController::class, 'index']);
        Route::patch('/notifications/{notification}/read', [NotificationController::class, 'markRead']);
        Route::get('/me/notification-preferences', [NotificationController::class, 'getPreferences']);
        Route::put('/me/notification-preferences', [NotificationController::class, 'updatePreferences']);
        Route::get('/stream', [NotificationController::class, 'stream']);

        // M12: Consultations & Uploads (Presign -> Put -> Confirm)
        Route::post('/uploads/presign', [AttachmentController::class, 'presign']);
        Route::put('/uploads/{attachment}/content', [AttachmentController::class, 'uploadContent']);
        Route::post('/uploads/{attachment}/confirm', [AttachmentController::class, 'confirm']);
        Route::post('/plots/{plot}/consultations', [ConsultationController::class, 'store']);
        Route::get('/consultations/{consultation}/messages', [ConsultationController::class, 'index']);
        Route::post('/consultations/{consultation}/messages', [ConsultationController::class, 'storeMessage']);
        Route::post('/consultations/{consultation}/resolve', [ConsultationController::class, 'resolve']);
        Route::patch('/consultation-messages/{message}/diagnosis', [ConsultationController::class, 'validateDiagnosis']);

        // M13: Field Visits
        Route::get('/visits', [FieldVisitController::class, 'index']);
        Route::post('/visits', [FieldVisitController::class, 'store']);
        Route::patch('/visits/{visit}', [FieldVisitController::class, 'update']);

        // M14: Crop Cycles & Calendar
        Route::post('/plots/{plot}/cycles', [CropCycleController::class, 'store']);
        Route::patch('/cycles/{cycle}/phase', [CropCycleController::class, 'updatePhase']);
        Route::get('/plots/{plot}/calendar', [CropCycleController::class, 'calendar']);

        // M15 & M17: Company Portal & Logistics
        Route::get('/company/dashboard', [CompanyPortalController::class, 'dashboard']);
        Route::get('/company/plots', [CompanyPortalController::class, 'plots']);
        Route::get('/company/incidents', [CompanyPortalController::class, 'incidents']);
        Route::get('/company/consultations', [CompanyPortalController::class, 'consultations']);
        Route::get('/company/harvest-forecast', [CompanyPortalController::class, 'harvestForecast']);
        Route::post('/company/logistics-jobs', [CompanyPortalController::class, 'storeLogisticsJob']);
        Route::patch('/company/logistics-jobs/{job}', [CompanyPortalController::class, 'updateLogisticsJob']);

        // M4, M18, M19: Admin, Formulas, Integrations & Audit
        Route::post('/admin/crops', [ReferenceAndFormulaController::class, 'storeCrop']);
        Route::get('/admin/formulas', [ReferenceAndFormulaController::class, 'listFormulas']);
        Route::post('/admin/formulas', [ReferenceAndFormulaController::class, 'storeFormula']);
        Route::post('/admin/formulas/{formula}/validate', [ReferenceAndFormulaController::class, 'validateFormula']);
        Route::patch('/admin/companies/{company}/verify', [CompanyPortalController::class, 'verifyCompany']);
        Route::get('/admin/integration-runs', [CompanyPortalController::class, 'integrationRuns']);
        Route::get('/admin/audit-logs', [CompanyPortalController::class, 'auditLogs']);
    });
});
