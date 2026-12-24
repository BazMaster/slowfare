<?php

declare(strict_types=1);

namespace App\Offers;

use Carbon\CarbonImmutable;
use InvalidArgumentException;

/**
 * One flight. Times keep the local offset of their airport.
 *
 * Suppliers write the same flight number as "VL 204", "VL0204" or "VL204". Here it is always "VL204".
 */
final readonly class Segment
{
    public string $flightNumber;

    public function __construct(
        string $flightNumber,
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

        $this->flightNumber = self::normalize($flightNumber);
    }

    /**
     * Two characters for the airline (at least one is a letter), up to four digits, and sometimes one letter.
     * A number in any other form only gets capital letters and no spaces: we must not guess what it means.
     */
    private static function normalize(string $flightNumber): string
    {
        $compact = strtoupper((string) preg_replace('/\s+/', '', $flightNumber));

        return preg_match('/^([A-Z][A-Z0-9]|\d[A-Z])(\d{1,4})([A-Z]?)$/D', $compact, $parts) === 1
            ? $parts[1].(int) $parts[2].$parts[3]
            : $compact;
    }
}
