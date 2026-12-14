<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreActionTaskRequest;
use App\Http\Requests\UpdateActionTaskStatusRequest;
use App\Models\ActionTask;
use App\Services\PlotAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ActionTaskController extends Controller
{
    public function __construct(
        private readonly PlotAccessService $access,
        private readonly \App\Services\AuditService $audit,
    ) {}

    public function index(Request $request, int $plot): JsonResponse
    {
        $landPlot = $this->access->findVisiblePlotOrFail($request->user(), $plot);
        $tasks = $landPlot->actionTasks()->with('creator')->orderBy('due_at')->paginate(30);

        return response()->json($tasks);
    }

    public function store(StoreActionTaskRequest $request, int $plot): JsonResponse
    {
        abort_unless(
            $request->user()->hasAnyRole(['client', 'agronomist', 'company_admin', 'super_admin']),
            403
        );
        $landPlot = $this->access->findVisiblePlotOrFail($request->user(), $plot);
        $task = $landPlot->actionTasks()->create([
            ...$request->validated(),
            'created_by' => $request->user()->id,
            'status' => 'pending',
        ]);

        return response()->json($task, 201);
    }

    public function updateStatus(UpdateActionTaskStatusRequest $request, int $task): JsonResponse
    {
        abort_unless(
            $request->user()->hasAnyRole(['client', 'agronomist', 'company_admin', 'super_admin']),
            403
        );
        $actionTask = ActionTask::query()->findOrFail($task);
        $this->access->findVisiblePlotOrFail($request->user(), (int) $actionTask->land_plot_id);
        $status = $request->validated('status');
        $actionTask->update([
            'status' => $status,
            'completed_at' => $status === 'completed' ? now() : null,
        ]);

        return response()->json(['task' => $actionTask->refresh()]);
    }

    public function validateTask(Request $request, string $task): JsonResponse
    {
        if (! $request->user()->hasAnyRole(['agronomist', 'super_admin'])) {
            throw new \App\Exceptions\ProblemException('forbidden', 403, 'Hanya agronomis atau super admin yang dapat memvalidasi tugas dosis.', 'Forbidden');
        }

        $actionTask = ActionTask::query()->byIdentifier($task)->firstOrFail();
        $this->access->findVisiblePlotOrFail($request->user(), (int) $actionTask->land_plot_id);

        $actionTask->update([
            'validated_by_id' => $request->user()->id,
            'validated_at' => now(),
        ]);

        $this->audit->log($request->user(), 'task.validated', 'action_task', $actionTask->public_id);

        return response()->json(['task' => $actionTask->refresh()]);
    }
}
