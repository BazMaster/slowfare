<?php

declare(strict_types=1);

use App\Offers\Itinerary;
use App\Offers\Segment;
use Carbon\CarbonImmutable;

function segment(string $from, string $to, string $departs, string $arrives): Segment
{
    return new Segment('VL1', $from, $to, CarbonImmutable::parse($departs), CarbonImmutable::parse($arrives));
}

it('counts duration across time zones, with stops', function (): void {
    $itinerary = Itinerary::of([
        segment('LIS', 'CDG', '2027-03-14T08:00:00+00:00', '2027-03-14T11:30:00+01:00'),
        segment('CDG', 'BER', '2027-03-14T13:00:00+01:00', '2027-03-14T14:45:00+01:00'),
    ]);

    expect($itinerary->durationMinutes())->toBe(345)->and($itinerary->stops())->toBe(1);
});

it('keeps local times when it is saved and loaded', function (): void {
    $itinerary = Itinerary::of([segment('LIS', 'BER', '2027-03-14T08:15:00+00:00', '2027-03-14T12:35:00+01:00')]);
    $copy = Itinerary::fromArray($itinerary->toArray());

    expect($copy->toArray())->toBe($itinerary->toArray())
        ->and($copy->toArray()[0]['arrives_at'])->toBe('2027-03-14T12:35:00+01:00');
});

it('refuses impossible trips', function (Closure $build): void {
    $build();
})->with([
    'no flights' => [fn () => Itinerary::of([])],
    'arrival before departure' => [fn () => segment('LIS', 'BER', '2027-03-14T08:00:00+00:00', '2027-03-14T08:30:00+01:00')],
    'another airport' => [fn () => Itinerary::of([
        segment('LIS', 'CDG', '2027-03-14T08:00:00Z', '2027-03-14T10:00:00Z'),
        segment('AMS', 'BER', '2027-03-14T11:00:00Z', '2027-03-14T12:00:00Z'),
    ])],
    'connection missed' => [fn () => Itinerary::of([
        segment('LIS', 'CDG', '2027-03-14T08:00:00Z', '2027-03-14T10:00:00Z'),
        segment('CDG', 'BER', '2027-03-14T09:00:00Z', '2027-03-14T12:00:00Z'),
    ])],
])->throws(InvalidArgumentException::class);
