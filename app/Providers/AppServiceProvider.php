<?php

declare(strict_types=1);

namespace App\Providers;

use App\Demo\SimulatorControl;
use App\Resilience\CircuitBreaker;
use App\Search\FreshnessPolicy;
use App\Search\OfferCollector;
use App\Search\SelectOffer;
use App\Search\StartSearch;
use App\Suppliers\SupplierRegistry;
use Illuminate\Cache\Repository;
use Illuminate\Contracts\Cache\LockProvider;
use Illuminate\Contracts\Container\Container;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\ServiceProvider;
use RuntimeException;

/**
 * Passes settings from config files into the classes that need them.
 */
final class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(SupplierRegistry::class, fn (Container $app): SupplierRegistry => new SupplierRegistry(
            $app,
            config()->array('suppliers'),
        ));

        $this->app->singleton(CircuitBreaker::class, function (Container $app): CircuitBreaker {
            $cache = $app->make(Repository::class);
            $locks = $cache->getStore();

            if (! $locks instanceof LockProvider) {
                throw new RuntimeException('The circuit breaker needs a cache store with locks.');
            }

            return new CircuitBreaker(
                $cache,
                $locks,
                config()->integer('search.circuit_breaker.failure_threshold'),
                config()->integer('search.circuit_breaker.pause_seconds'),
                config()->integer('search.circuit_breaker.trial_seconds'),
            );
        });

        $this->app->singleton(FreshnessPolicy::class, fn (): FreshnessPolicy => new FreshnessPolicy(
            config()->integer('search.freshness.fresh_seconds'),
            config()->integer('search.freshness.stale_seconds'),
        ));

        $this->app->when(OfferCollector::class)->needs('$currency')->giveConfig('search.currency');
        $this->app->when(StartSearch::class)->needs('$deadlineSeconds')->giveConfig('search.deadline_seconds');
        $this->app->when(SelectOffer::class)->needs('$timeoutSeconds')->giveConfig('search.price_check_seconds');
        $this->app->when(SimulatorControl::class)->needs('$baseUrl')->giveConfig('search.simulator_url');
    }

    public function boot(): void
    {
        // Finds missing eager loading and typos in attribute names early.
        Model::shouldBeStrict(! $this->app->isProduction());
    }
}
