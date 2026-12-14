<?php

namespace App\Console\Commands;

use App\Contracts\IotOfflineDetectionServiceInterface;
use Illuminate\Console\Command;

class MarkOfflineIotDevices extends Command
{
    protected $signature = 'iot:mark-offline';

    protected $description = 'Mark stale IoT devices offline and create plot alerts';

    public function handle(IotOfflineDetectionServiceInterface $offlineDetection): int
    {
        $count = $offlineDetection->markStaleDevicesOffline();
        $this->info("Marked {$count} IoT device(s) offline.");

        return self::SUCCESS;
    }
}
