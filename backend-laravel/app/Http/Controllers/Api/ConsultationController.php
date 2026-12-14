<?php

namespace App\Http\Controllers\Api;

use App\Events\MessageSent;
use App\Http\Controllers\Controller;
use App\Http\Requests\StoreConsultationMessageRequest;
use App\Http\Requests\StoreConsultationRequest;
use App\Http\Requests\ValidateDiagnosisRequest;
use App\Jobs\DiagnoseLeafImageJob;
use App\Models\Consultation;
use App\Models\ConsultationMessage;
use App\Models\LandPlot;
use App\Models\SensorReading;
use App\Models\User;
use App\Services\PlotAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ConsultationController extends Controller
{
    public function __construct(private readonly PlotAccessService $access) {}

    public function store(StoreConsultationRequest $request, int $plot): JsonResponse
    {
        $landPlot = $this->access->findVisiblePlotOrFail($request->user(), $plot);
        $user = $request->user();
        abort_unless(
            $user->hasAnyRole(['client', 'agronomist', 'company_admin', 'super_admin']),
            403
        );

        $consultation = Consultation::query()->create([
            'land_plot_id' => $landPlot->id,
            'client_id' => $user->hasRole('client') ? $user->id : $landPlot->user_id,
            'agronomist_id' => $user->hasRole('client') ? null : $user->id,
            'subject' => $request->validated('subject'),
            'status' => 'open',
        ]);

        return response()->json(['consultation' => $consultation], 201);
    }

    public function index(Request $request, int $consultation): JsonResponse
    {
        $conversation = $this->accessibleConsultation($request->user(), $consultation);

        return response()->json(
            $conversation->messages()->with('sender')->oldest()->paginate(50)
        );
    }

    public function storeMessage(StoreConsultationMessageRequest $request, int $consultation): JsonResponse
    {
        $conversation = $this->accessibleConsultation($request->user(), $consultation);
        $imagePath = $request->file('image')?->storePublicly('consultations', 'public');
        $snapshot = $request->boolean('attach_sensor_snapshot')
            ? $this->sensorSnapshot($conversation->landPlot)
            : null;

        try {
            $message = DB::transaction(fn (): ConsultationMessage => $conversation->messages()->create([
                'sender_id' => $request->user()->id,
                'message' => $request->validated('message', ''),
                'attachment_image_url' => $imagePath,
                'attached_sensor_snapshot' => $snapshot,
                'ai_diagnosis_payload' => $imagePath ? ['status' => 'pending'] : null,
            ]));
        } catch (\Throwable $exception) {
            if ($imagePath) {
                \Storage::disk('public')->delete($imagePath);
            }

            throw $exception;
        }

        MessageSent::dispatch($message);
        if ($imagePath) {
            DiagnoseLeafImageJob::dispatch((int) $message->id)->afterCommit();
        }

        return response()->json(['message' => $message->load('sender')], 201);
    }

    public function validateDiagnosis(ValidateDiagnosisRequest $request, int $message): JsonResponse
    {
        $consultationMessage = ConsultationMessage::query()
            ->with('consultation.landPlot')
            ->findOrFail($message);
        $this->accessibleConsultation($request->user(), (int) $consultationMessage->consultation_id);
        abort_unless(
            $request->user()->hasAnyRole(['agronomist', 'company_admin', 'super_admin']),
            403
        );

        $consultationMessage->update([
            'is_agronomist_validated' => $request->validated('is_agronomist_validated'),
        ]);

        return response()->json(['message' => $consultationMessage->refresh()]);
    }

    public function resolve(Request $request, string $consultation): JsonResponse
    {
        $conversation = Consultation::query()->byIdentifier($consultation)->firstOrFail();
        $this->accessibleConsultation($request->user(), (int) $conversation->id);

        $conversation->update([
            'status' => 'resolved',
            'closed_at' => now(),
        ]);

        return response()->json(['consultation' => $conversation->fresh()]);
    }

    private function accessibleConsultation(User $user, int $consultationId): Consultation
    {
        $consultation = Consultation::query()
            ->with('landPlot')
            ->findOrFail($consultationId);
        $this->access->findVisiblePlotOrFail($user, (int) $consultation->land_plot_id);
        abort_unless(
            $user->hasRole('super_admin')
            || $consultation->client_id === $user->id
            || $consultation->agronomist_id === $user->id
            || $user->hasAnyRole(['company_admin', 'agronomist']),
            403
        );

        return $consultation;
    }

    private function sensorSnapshot(LandPlot $plot): array
    {
        $deviceIds = $plot->iotDevices()->pluck('id');
        $reading = $deviceIds->isNotEmpty()
            ? SensorReading::query()
                ->whereIn('iot_device_id', $deviceIds)
                ->latest('recorded_at')
                ->first()
            : null;
        $weather = $plot->weatherSnapshots()->latest('fetched_at')->first();

        return [
            'sensor_reading' => $reading?->only([
                'soil_ph',
                'air_rain_ph',
                'soil_moisture_pct',
                'air_temp_c',
                'air_humidity_pct',
                'wind_speed_kmh',
                'wind_bearing_deg',
                'wind_direction',
                'recorded_at',
            ]),
            'weather_snapshot' => $weather?->only([
                'source',
                'temperature_c',
                'rainfall_mm',
                'rain_probability_pct',
                'wind_speed_kmh',
                'wind_bearing_deg',
                'wind_direction',
                'solar_radiation',
                'ndvi_index',
                'season_phase',
                'fetched_at',
            ]),
        ];
    }
}
