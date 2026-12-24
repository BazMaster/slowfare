<?php

declare(strict_types=1);

namespace App\Suppliers\Alpha;

use App\Offers\Itinerary;
use App\Offers\Money;
use App\Offers\Offer;
use App\Offers\Segment;
use App\Suppliers\Contracts\SupplierException;
use App\Suppliers\ReadsOffers;
use Carbon\CarbonImmutable;

final readonly class AlphaMapper
{
    use ReadsOffers;

    /** @return list<Offer> */
    public function offers(mixed $body): array
    {
        $fares = data_get($body, 'data.fares');
        $currency = data_get($body, 'data.currency');

        if (! is_array($fares) || ! is_string($currency)) {
            throw SupplierException::unreadable();
        }

        return $this->readOffers($fares, fn (array $fare): Offer => new Offer(
            $fare['fareId'],
            Money::fromDecimal($fare['totalPrice'], $currency),
            Itinerary::of(array_values(array_map($this->segment(...), $fare['segments']))),
        ));
    }

    /** @param array<string, string> $segment */
    private function segment(array $segment): Segment
    {
        return new Segment(
            str_replace(' ', '', $segment['flight']),
            $segment['from'],
            $segment['to'],
            CarbonImmutable::parse($segment['departsAt']),
            CarbonImmutable::parse($segment['arrivesAt']),
        );
    }
}
