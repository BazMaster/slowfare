<?php

declare(strict_types=1);

namespace App\Offers;

/**
 * What the visitor is looking for. Two equal criteria always have the same key.
 */
final readonly class SearchCriteria
{
    public function __construct(
        public string $origin,
        public string $destination,
        /** Local date of departure, Y-m-d. */
        public string $departureDate,
        public int $adults,
    ) {}

    public function key(): string
    {
        return "$this->origin-$this->destination-$this->departureDate-$this->adults";
    }
}
