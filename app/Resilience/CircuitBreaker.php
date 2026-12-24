<?php

declare(strict_types=1);

namespace App\Resilience;

use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Contracts\Cache\LockProvider;
use Illuminate\Contracts\Cache\Repository;

/**
 * Stops calling a service after several failures in a row, then lets one trial call through.
 *
 * State lives in the shared cache because every queue worker is a separate process.
 *
 * @phpstan-type Circuit array{failures: int, open_until: int|null, trial_until: int|null}
 */
final readonly class CircuitBreaker
{
    private const int REMEMBER_SECONDS = 3600;

    public function __construct(
        private Repository $cache,
        private LockProvider $locks,
        private int $failureThreshold,
        private int $pauseSeconds,
        /** If a trial call never reports back, another one may start after this time. */
        private int $trialSeconds,
    ) {}

    /**
     * Asks for permission to call. In the half-open state only one caller gets it.
     */
    public function allows(string $service): bool
    {
        return $this->locked($service, function (array $circuit) use ($service): bool {
            if ($circuit['open_until'] === null) {
                return true;
            }

            $now = CarbonImmutable::now()->getTimestamp();

            if ($now < $circuit['open_until'] || $now < ($circuit['trial_until'] ?? 0)) {
                return false;
            }

            $this->save($service, [...$circuit, 'trial_until' => $now + $this->trialSeconds]);

            return true;
        });
    }

    public function recordSuccess(string $service): void
    {
        $this->locked($service, fn (): bool => $this->cache->forget($this->key($service)));
    }

    public function recordFailure(string $service): void
    {
        $this->locked($service, function (array $circuit) use ($service): void {
            $failures = $circuit['failures'] + 1;
            $pauseEnds = CarbonImmutable::now()->getTimestamp() + $this->pauseSeconds;

            $this->save($service, [
                'failures' => $failures,
                'open_until' => $failures >= $this->failureThreshold ? $pauseEnds : null,
                'trial_until' => null,
            ]);
        });
    }

    /** The call ended without telling us anything about the service. A trial call may start again. */
    public function recordNothing(string $service): void
    {
        $this->locked($service, function (array $circuit) use ($service): void {
            if ($circuit['trial_until'] !== null) {
                $this->save($service, [...$circuit, 'trial_until' => null]);
            }
        });
    }

    public function state(string $service): CircuitState
    {
        $openUntil = $this->load($service)['open_until'];

        return match (true) {
            $openUntil === null => CircuitState::Closed,
            CarbonImmutable::now()->getTimestamp() < $openUntil => CircuitState::Open,
            default => CircuitState::HalfOpen,
        };
    }

    /** When the next trial call is possible, or null if calls are not paused. */
    public function retryAt(string $service): ?CarbonImmutable
    {
        $openUntil = $this->load($service)['open_until'];

        return $openUntil === null ? null : CarbonImmutable::createFromTimestamp($openUntil);
    }

    /**
     * @template T
     *
     * @param  Closure(Circuit): T  $callback
     * @return T
     */
    private function locked(string $service, Closure $callback): mixed
    {
        return $this->locks->lock($this->key($service).':lock', 5)
            ->block(3, fn (): mixed => $callback($this->load($service)));
    }

    /** @return Circuit */
    private function load(string $service): array
    {
        /** @var Circuit|null $circuit */
        $circuit = $this->cache->get($this->key($service));

        return $circuit ?? ['failures' => 0, 'open_until' => null, 'trial_until' => null];
    }

    /** @param Circuit $circuit */
    private function save(string $service, array $circuit): void
    {
        $this->cache->put($this->key($service), $circuit, self::REMEMBER_SECONDS);
    }

    private function key(string $service): string
    {
        return "circuit:$service";
    }
}
