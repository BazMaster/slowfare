<?php

declare(strict_types=1);

namespace App\Search;

use Carbon\CarbonImmutable;

final readonly class FreshnessPolicy
{
    public function __construct(private int $freshSeconds, public int $staleSeconds) {}

    public function of(CarbonImmutable $checkedAt): Freshness
    {
        $age = CarbonImmutable::now()->getTimestamp() - $checkedAt->getTimestamp();

        return match (true) {
            $age < $this->freshSeconds => Freshness::Fresh,
            $age < $this->staleSeconds => Freshness::Stale,
            default => Freshness::Expired,
        };
    }
}
