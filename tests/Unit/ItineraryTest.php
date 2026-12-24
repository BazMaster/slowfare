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

/** A trip with a stop. Each argument replaces one part of it. */
function trip(string $number = 'VL204', string $via = 'CDG', string $departs = '2027-03-14T08:00:00+00:00', string $arrives = '2027-03-14T14:45:00+01:00', string $second = 'NW31'): Itinerary
{
    return Itinerary::of([
        new Segment($number, 'LIS', $via, CarbonImmutable::parse($departs), CarbonImmutable::parse('2027-03-14T11:30:00+01:00')),
        new Segment($second, $via, 'BER', CarbonImmutable::parse('2027-03-14T13:00:00+01:00'), CarbonImmutable::parse($arrives)),
    ]);
}

it('recognizes the same flight however a supplier writes it', function (Itinerary $other): void {
    expect($other->flightKey())->toBe(trip()->flightKey());
})->with([
    'a space in the number' => [fn () => trip(number: 'VL 204')],
    'zeros and small letters' => [fn () => trip(number: 'vl0204', second: 'NW0031')],
    'the same moment in another offset' => [fn () => trip(departs: '2027-03-14T09:00:00+01:00', arrives: '2027-03-14T13:45:00Z')],
]);

it('keeps flights apart when anything about them differs', function (Itinerary $other): void {
    expect($other->flightKey())->not->toBe(trip()->flightKey());
})->with([
    'airline' => [fn () => trip(number: 'KT204')],
    'number' => [fn () => trip(number: 'VL205')],
    'letter after the number' => [fn () => trip(number: 'VL204A')],
    'second flight' => [fn () => trip(second: 'NW32')],
    'airport of the stop' => [fn () => trip(via: 'AMS')],
    'the same local time in another offset' => [fn () => trip(departs: '2027-03-14T08:00:00+01:00')],
    'departure five minutes later' => [fn () => trip(departs: '2027-03-14T08:05:00+00:00')],
    'arrival five minutes later' => [fn () => trip(arrives: '2027-03-14T14:50:00+01:00')],
    'only the first flight' => [fn () => Itinerary::of([trip()->segments[0]])],
    'the next day' => [fn () => Itinerary::of([
        segment('LIS', 'BER', '2027-03-15T08:00:00+00:00', '2027-03-15T12:00:00+00:00'),
    ])],
]);

it('writes flight numbers in one way, but does not guess unknown ones', function (string $written, string $expected): void {
    $time = CarbonImmutable::parse('2027-03-14T08:00:00Z');

    expect((new Segment($written, 'LIS', 'BER', $time, $time->addHour()))->flightNumber)->toBe($expected);
})->with([
    ['VL 204', 'VL204'],
    ['NW0118', 'NW118'],
    ['U20042', 'U242'],
    ['3K 0007b', '3K7B'],
    ['VLG0204', 'VLG0204'],
    ['120042', '120042'],
    ['VL00204', 'VL00204'],
]);
