<?php

namespace App\Contracts;

interface IotOfflineDetectionServiceInterface
{
    public function markStaleDevicesOffline(): int;
}
