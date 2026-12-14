<?php

namespace App\Contracts;

interface SporeDriftGatewayInterface
{
    /** @return array{http_status: int, data: array} */
    public function analyze(array $payload): array;
}
