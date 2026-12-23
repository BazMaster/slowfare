<?php

declare(strict_types=1);

namespace App\Search;

use App\Offers\Offer;
use Carbon\CarbonImmutable;

final readonly class CachedOffers
{
    /** @param list<Offer> $offers */
    public function __construct(public array $offers, public CarbonImmutable $checkedAt) {}
}
