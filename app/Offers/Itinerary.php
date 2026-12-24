<?php

declare(strict_types=1);

namespace App\Offers;

use Carbon\CarbonImmutable;
use InvalidArgumentException;

/**
 * One or more connected flights from start to end.
 *
 * @phpstan-type SegmentData array{flight_number: string, origin: string, destination: string, departs_at: string, arrives_at: string}
 */
final readonly class Itinerary
{
    /** @param non-empty-list<Segment> $segments */
    private function __construct(public array $segments) {}

    /** @param list<Segment> $segments */
    public static function of(array $segments): self
    {
        if ($segments === []) {
            throw new InvalidArgumentException('An itinerary needs at least one segment.');
        }

        foreach ($segments as $i => $segment) {
            $previous = $segments[$i - 1] ?? null;

            if ($previous === null) {
                continue;
            }

            if ($previous->destination !== $segment->origin || $segment->departsAt < $previous->arrivesAt) {
                throw new InvalidArgumentException("Flight [$segment->flightNumber] does not connect to the previous one.");
            }
        }

        return new self($segments);
    }

    public function durationMinutes(): int
    {
        $first = $this->segments[0];
        $last = $this->segments[count($this->segments) - 1];

        return intdiv($last->arrivesAt->getTimestamp() - $first->departsAt->getTimestamp(), 60);
    }

    public function stops(): int
    {
        return count($this->segments) - 1;
    }

    /**
     * The same for two offers only if every flight has the same number, airports and times.
     * Times are compared as moments in UTC, so it does not matter in which offset a supplier writes them.
     */
    public function flightKey(): string
    {
        $moment = static fn (CarbonImmutable $time): string => $time->utc()->format('Y-m-d\TH:i:s\Z');

        return implode('+', array_map(static fn (Segment $segment): string => implode('_', [
            $segment->flightNumber,
            $segment->origin,
            $moment($segment->departsAt),
            $segment->destination,
            $moment($segment->arrivesAt),
        ]), $this->segments));
    }

    /** @return list<SegmentData> */
    public function toArray(): array
    {
        return array_map(static fn (Segment $segment): array => [
            'flight_number' => $segment->flightNumber,
            'origin' => $segment->origin,
            'destination' => $segment->destination,
            'departs_at' => $segment->departsAt->toIso8601String(),
            'arrives_at' => $segment->arrivesAt->toIso8601String(),
        ], $this->segments);
    }

    /** @param list<SegmentData> $data */
    public static function fromArray(array $data): self
    {
        return self::of(array_map(static fn (array $segment): Segment => new Segment(
            $segment['flight_number'],
            $segment['origin'],
            $segment['destination'],
            CarbonImmutable::parse($segment['departs_at']),
            CarbonImmutable::parse($segment['arrives_at']),
        ), $data));
    }
}
