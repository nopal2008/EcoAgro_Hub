<?php

namespace App\Console\Commands;

use App\Services\ExternalApiService;
use Illuminate\Console\Command;

class SyncEcoAgroWeather extends Command
{
    protected $signature = 'ecoagro:sync-weather';

    protected $description = 'Synchronize BMKG, Open-Meteo, and NASA POWER data for API-mode plots';

    public function handle(ExternalApiService $externalApi): int
    {
        $summary = $externalApi->syncApiModePlots();
        $this->info(
            "Synchronized {$summary['successful_sources']} weather source(s) across {$summary['plots']} plot(s)."
        );

        return self::SUCCESS;
    }
}
