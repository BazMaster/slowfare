<?php

declare(strict_types=1);

namespace App\Resilience;

use Carbon\CarbonImmutable;

/**
 * The moment after which an answer is useless. Passed down to every HTTP call,
 * so nested retries can never take longer than the whole search may.
 */
final readonly class Deadline
{
    public function __construct(public CarbonImmutable $at) {}

    public static function in(int $seconds): self
    {
        return new self(CarbonImmutable::now()->addSeconds($seconds));
    }

    public function secondsLeft(): float
    {
        return max(0.0, CarbonImmutable::now()->diffInMilliseconds($this->at) / 1000);
    }

    public function hasPassed(): bool
    {
        return $this->secondsLeft() <= 0.0;
    }
}
