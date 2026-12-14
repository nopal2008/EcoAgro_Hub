<?php

namespace App\Http\Controllers\Api;

use App\Contracts\SystemCheckServiceInterface;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;

class SystemCheckController extends Controller
{
    public function __construct(private readonly SystemCheckServiceInterface $systemCheck) {}

    public function __invoke(): JsonResponse
    {
        return response()->json($this->systemCheck->check());
    }
}
