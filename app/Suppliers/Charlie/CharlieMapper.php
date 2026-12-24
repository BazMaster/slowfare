<?php

declare(strict_types=1);

namespace App\Suppliers\Charlie;

use App\Offers\Itinerary;
use App\Offers\Money;
use App\Offers\Offer;
use App\Offers\Segment;
use App\Suppliers\Contracts\SupplierException;
use App\Suppliers\ReadsOffers;
use Carbon\CarbonImmutable;
use InvalidArgumentException;

final readonly class CharlieMapper
{
    use ReadsOffers;

    /** @return list<Offer> */
    public function offers(mixed $results): array
    {
        if (! is_array($results)) {
            throw SupplierException::unreadable();
        }

        return $this->readOffers($results, fn (array $result): Offer => new Offer(
            $result['id'],
            $this->price($result['price']),
            Itinerary::of(array_values(array_map($this->segment(...), $result['hops']))),
        ));
    }

    /** Reads "EUR 1,259.80". */
    public function price(string $price): Money
    {
        if (preg_match('/^([A-Z]{3}) (\d{1,3}(?:,\d{3})*(?:\.\d+)?)$/D', $price, $parts) !== 1) {
            throw new InvalidArgumentException("Invalid price [$price].");
        }

        return Money::fromDecimal(str_replace(',', '', $parts[2]), $parts[1]);
    }

    /** @param array{code: string, airports: array{string, string}, dep: int, depOffset: int, arr: int, arrOffset: int} $hop */
    private function segment(array $hop): Segment
    {
        return new Segment(
            $hop['code'],
            $hop['airports'][0],
            $hop['airports'][1],
            $this->localTime($hop['dep'], $hop['depOffset']),
            $this->localTime($hop['arr'], $hop['arrOffset']),
        );
    }

    private function localTime(int $timestamp, int $offsetMinutes): CarbonImmutable
    {
        return CarbonImmutable::createFromTimestamp($timestamp)->utcOffset($offsetMinutes);
    }
}
