<?php

namespace App\Exceptions;

use Illuminate\Http\JsonResponse;
use RuntimeException;

class ProblemException extends RuntimeException
{
    public function __construct(
        public readonly string $errorCode,
        public readonly int $statusCode,
        public readonly string $detail,
        public readonly string $title = 'Request Error',
        public readonly array $extra = [],
    ) {
        parent::__construct($detail, $statusCode);
    }

    public function render(): JsonResponse
    {
        return response()->json(array_merge([
            'type' => "https://ecoagro.hub/errors/{$this->errorCode}",
            'title' => $this->title,
            'status' => $this->statusCode,
            'code' => $this->errorCode,
            'detail' => $this->detail,
        ], $this->extra), $this->statusCode, [
            'Content-Type' => 'application/problem+json',
        ]);
    }
}
