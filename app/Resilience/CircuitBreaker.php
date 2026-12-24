<?php

declare(strict_types=1);

namespace App\Resilience;

use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Contracts\Cache\LockProvider;
use Illuminate\Contracts\Cache\Repository;
use Illuminate\Support\Str;

/**
 * Stops calling a service after several failures in a row, then lets one trial call through.
 *
 * State lives in the shared cache because every queue worker is a separate process.
 * The token in it changes when the circuit opens and when a trial call begins.
 *
 * @phpstan-type Circuit array{failures: int, open_until: int|null, trial_until: int|null, token: string|null}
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
     * Asks for permission to call. Null means no. After a pause only one caller gets it: the trial call.
     */
    public function permit(string $service): ?CallPermit
    {
        return $this->locked($service, function (array $circuit) use ($service): ?CallPermit {
            if ($circuit['open_until'] === null) {
                return new CallPermit($service, $circuit['token']);
            }

            $now = CarbonImmutable::now()->getTimestamp();

            if ($now < $circuit['open_until'] || $now < ($circuit['trial_until'] ?? 0)) {
                return null;
            }

            $token = Str::random();
            $this->save($service, [...$circuit, 'trial_until' => $now + $this->trialSeconds, 'token' => $token]);

            return new CallPermit($service, $token);
        });
    }

    public function recordSuccess(CallPermit $permit): void
    {
        // The token stays, so results from before the pause are still ignored.
        $this->update($permit, fn (array $circuit): array => [
            'failures' => 0,
            'open_until' => null,
            'trial_until' => null,
            'token' => $circuit['token'],
        ]);
    }

    public function recordFailure(CallPermit $permit): void
    {
        $this->update($permit, function (array $circuit): array {
            $failures = $circuit['failures'] + 1;

            if ($failures < $this->failureThreshold) {
                return [...$circuit, 'failures' => $failures];
            }

            return [
                'failures' => $failures,
                'open_until' => CarbonImmutable::now()->getTimestamp() + $this->pauseSeconds,
                'trial_until' => null,
                'token' => Str::random(),
            ];
        });
    }

    /** The call ended without telling us anything about the service. A trial call may start again. */
    public function recordNothing(CallPermit $permit): void
    {
        $this->update($permit, fn (array $circuit): array => [...$circuit, 'trial_until' => null]);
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
     * Changes the circuit, but only if the token is still the same. Otherwise the circuit has opened
     * or another trial has begun since the call started, and its result is out of date.
     *
     * @param  Closure(Circuit): Circuit  $change
     */
    private function update(CallPermit $permit, Closure $change): void
    {
        $this->locked($permit->service, function (array $circuit) use ($permit, $change): void {
            if ($circuit['token'] === $permit->token) {
                $this->save($permit->service, $change($circuit));
            }
        });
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

        return $circuit ?? ['failures' => 0, 'open_until' => null, 'trial_until' => null, 'token' => null];
    }

    /** @param Circuit $circuit */
    private function save(string $service, array $circuit): void
    {
        $this->cache->put($this->key($service), $circuit, self::REMEMBER_SECONDS);
    }

    private function key(string $service): string
    {
        // Not "circuit:", where v0.1.0 may have left entries without a token.
        return "circuit-breaker:$service";
    }
}
