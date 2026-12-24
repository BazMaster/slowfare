<?php

declare(strict_types=1);

use App\Offers\Money;
use App\Resilience\Deadline;
use App\Suppliers\SupplierRegistry;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;

function bravoPrice(): ?Money
{
    return app(SupplierRegistry::class)->get('bravo')->currentPrice('BR-LIS-BER-2027-03-14-2-0', Deadline::in(5));
}

it('turns XML journeys into offers and skips the one without a fare', function (): void {
    Http::fake(['*/bravo/search.xml*' => Http::response(savedAnswer('bravo/search.xml'))]);

    $batches = searchBatches('bravo');

    expect($batches)->toHaveCount(1)
        ->and($batches[0])->toHaveCount(12)
        ->and($batches[0][0]->toArray())->toBe([
            'id' => 'BR-LIS-BER-2027-03-14-2-0',
            'amount_minor' => 29618,
            'currency' => 'EUR',
            'segments' => [[
                'flight_number' => 'NW0303',
                'origin' => 'LIS',
                'destination' => 'BER',
                'departs_at' => '2027-03-14T14:40:00+00:00',
                'arrives_at' => '2027-03-14T19:15:00+01:00',
            ]],
        ])
        ->and($batches[0][1]->itinerary->stops())->toBe(1);

    Http::assertSent(fn (Request $request): bool => str_ends_with(
        $request->url(),
        '/bravo/search.xml?origin=LIS&destination=BER&date=14032027&pax=2',
    ));
});

it('skips a fare that does not say how many decimals it has', function (): void {
    $broken = preg_replace('/ decimals="2"/', '', savedAnswer('bravo/search.xml'), 1);
    Http::fake(['*' => Http::response($broken)]);

    expect(searchBatches('bravo')[0])->toHaveCount(11);
});

it('accepts an answer without flights', function (): void {
    Http::fake(['*' => Http::response(savedAnswer('bravo/empty.xml'))]);

    expect(searchBatches('bravo'))->toBe([[]]);
});

it('finds the error behind HTTP 200', function (): void {
    Http::fake(['*' => Http::response(savedAnswer('bravo/error.xml'))]);

    expect(supplierError(fn () => searchBatches('bravo'))->getMessage())->toContain('answered with an error')
        ->and(supplierError(fn () => bravoPrice())->getMessage())->toContain('answered with an error');
});

it('reports broken XML', function (): void {
    Http::fake(['*' => Http::response('<AvailabilityResponse><Journeys>')]);

    expect(supplierError(fn () => searchBatches('bravo'))->getMessage())->toContain('cannot be read');
});

it('asks for the current price', function (): void {
    Http::fake(['*/bravo/price.xml?ref=BR-LIS-BER-2027-03-14-2-0' => Http::response(savedAnswer('bravo/price.xml'))]);

    expect(bravoPrice())->toEqual(new Money(29618, 'EUR'));
});

it('knows when an offer is sold out', function (): void {
    Http::fake(['*' => Http::response(savedAnswer('bravo/not-found.xml'))]);

    expect(bravoPrice())->toBeNull();
});
