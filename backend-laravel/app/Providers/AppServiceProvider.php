<?php

namespace App\Providers;

use App\Contracts\ActionTaskRepositoryInterface;
use App\Contracts\AgronomyServiceInterface;
use App\Contracts\AlertRepositoryInterface;
use App\Contracts\CropRecommendationRepositoryInterface;
use App\Contracts\CropRecommendationServiceInterface;
use App\Contracts\CropRepositoryInterface;
use App\Contracts\IotDeviceRepositoryInterface;
use App\Contracts\IotIngestionServiceInterface;
use App\Contracts\IotOfflineDetectionServiceInterface;
use App\Contracts\LandPlotRepositoryInterface;
use App\Contracts\SensorReadingRepositoryInterface;
use App\Contracts\SporeDriftGatewayInterface;
use App\Contracts\SporeDriftServiceInterface;
use App\Contracts\SystemCheckServiceInterface;
use App\Repositories\EloquentActionTaskRepository;
use App\Repositories\EloquentAlertRepository;
use App\Repositories\EloquentCropRecommendationRepository;
use App\Repositories\EloquentCropRepository;
use App\Repositories\EloquentIotDeviceRepository;
use App\Repositories\EloquentLandPlotRepository;
use App\Repositories\EloquentSensorReadingRepository;
use App\Services\AgronomyService;
use App\Services\CropRecommendationService;
use App\Services\FastApiSporeDriftGateway;
use App\Services\IotIngestionService;
use App\Services\IotOfflineDetectionService;
use App\Services\SporeDriftService;
use App\Services\SystemCheckService;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->bind(ActionTaskRepositoryInterface::class, EloquentActionTaskRepository::class);
        $this->app->bind(AlertRepositoryInterface::class, EloquentAlertRepository::class);
        $this->app->bind(CropRepositoryInterface::class, EloquentCropRepository::class);
        $this->app->bind(
            CropRecommendationRepositoryInterface::class,
            EloquentCropRecommendationRepository::class
        );
        $this->app->bind(IotDeviceRepositoryInterface::class, EloquentIotDeviceRepository::class);
        $this->app->bind(LandPlotRepositoryInterface::class, EloquentLandPlotRepository::class);
        $this->app->bind(SensorReadingRepositoryInterface::class, EloquentSensorReadingRepository::class);
        $this->app->bind(SporeDriftGatewayInterface::class, FastApiSporeDriftGateway::class);
        $this->app->bind(AgronomyServiceInterface::class, AgronomyService::class);
        $this->app->bind(CropRecommendationServiceInterface::class, CropRecommendationService::class);
        $this->app->bind(IotIngestionServiceInterface::class, IotIngestionService::class);
        $this->app->bind(IotOfflineDetectionServiceInterface::class, IotOfflineDetectionService::class);
        $this->app->bind(SporeDriftServiceInterface::class, SporeDriftService::class);
        $this->app->bind(SystemCheckServiceInterface::class, SystemCheckService::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        //
    }
}
