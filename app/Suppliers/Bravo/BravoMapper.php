<?php

declare(strict_types=1);

namespace App\Suppliers\Bravo;

use App\Offers\Itinerary;
use App\Offers\Money;
use App\Offers\Offer;
use App\Offers\Segment;
use App\Suppliers\ReadsOffers;
use Carbon\CarbonImmutable;
use InvalidArgumentException;
use SimpleXMLElement;

final readonly class BravoMapper
{
    use ReadsOffers;

    /** @return list<Offer> */
    public function offers(SimpleXMLElement $response): array
    {
        return $this->readOffers($this->children($response, 'Journeys/Journey'), fn (SimpleXMLElement $journey): Offer => new Offer(
            (string) $journey['ref'],
            $this->price($journey),
            Itinerary::of(array_map($this->segment(...), $this->children($journey, 'Leg'))),
        ));
    }

    /** Reads <Fare currency="EUR" decimals="2">25980</Fare> inside the given element. */
    public function price(SimpleXMLElement $parent): Money
    {
        $fare = $this->children($parent, 'Fare')[0] ?? throw new InvalidArgumentException('There is no fare.');

        $decimals = (string) $fare['decimals'];

        // (int) '' is 0, which would make the price 100 times too high.
        if (! ctype_digit($decimals)) {
            throw new InvalidArgumentException('The fare does not say how many decimals it has.');
        }

        return Money::fromScaledInteger((string) $fare, (int) $decimals, (string) $fare['currency']);
    }

    private function segment(SimpleXMLElement $leg): Segment
    {
        return new Segment(
            $leg['carrier'].$leg['number'],
            (string) $leg['origin'],
            (string) $leg['destination'],
            $this->time($leg, 'Departure'),
            $this->time($leg, 'Arrival'),
        );
    }

    /** Reads <Departure date="14MAR27" time="0815" offset="+0000"/>. */
    private function time(SimpleXMLElement $leg, string $element): CarbonImmutable
    {
        $time = $this->children($leg, $element)[0] ?? throw new InvalidArgumentException("There is no $element.");

        return CarbonImmutable::createFromFormat('!dMy Hi O', "{$time['date']} {$time['time']} {$time['offset']}")
            ?? throw new InvalidArgumentException("Invalid $element time.");
    }

    /** @return list<SimpleXMLElement> */
    private function children(SimpleXMLElement $parent, string $path): array
    {
        return array_values($parent->xpath($path) ?: []);
    }
}
