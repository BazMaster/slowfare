<?php

declare(strict_types=1);

namespace App\Offers;

use Carbon\CarbonImmutable;
use InvalidArgumentException;

/**
 * One flight. Times keep the local offset of their airport.
 */
final readonly class Segment
{
    public function __construct(
        public string $flightNumber,
        public string $origin,
        public string $destination,
        public CarbonImmutable $departsAt,
        public CarbonImmutable $arrivesAt,
    ) {
        if ($flightNumber === '' || $origin === '' || $destination === '') {
            throw new InvalidArgumentException('A segment needs a flight number and two airports.');
        }

        if ($arrivesAt <= $departsAt) {
            throw new InvalidArgumentException("Flight [$flightNumber] arrives before it departs.");
        }
    }
}
