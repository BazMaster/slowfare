<?php

declare(strict_types=1);

use App\Offers\Money;
use App\Resilience\Deadline;
use App\Suppliers\SupplierRegistry;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;

function alphaPrice(): ?Money
{
    return app(SupplierRegistry::class)->get('alpha')->currentPrice('AL-LIS-BER-2027-03-14-2-0', Deadline::in(5));
}

it('turns JSON fares into offers', function (): void {
    Http::fake(['*/alpha/v1/search' => Http::response(savedAnswer('alpha/search.json'))]);

    $batches = searchBatches('alpha');

    expect($batches)->toHaveCount(1)
        ->and($batches[0])->toHaveCount(8)
        ->and($batches[0][0]->toArray())->toBe([
            'id' => 'AL-LIS-BER-2027-03-14-2-0',
            'amount_minor' => 24188,
            'currency' => 'EUR',
            'segments' => [[
                'flight_number' => 'VL537',
                'origin' => 'LIS',
                'destination' => 'BER',
                'departs_at' => '2027-03-14T13:00:00+00:00',
                'arrives_at' => '2027-03-14T17:35:00+01:00',
            ]],
        ])
        ->and($batches[0][1]->itinerary->stops())->toBe(1);

    Http::assertSent(fn (Request $request): bool => $request->method() === 'POST' && $request->data() === [
        'from' => 'LIS', 'to' => 'BER', 'date' => '2027-03-14', 'adults' => 2,
    ]);
});

it('accepts an answer without flights', function (): void {
    Http::fake(['*' => Http::response(savedAnswer('alpha/empty.json'))]);

    expect(searchBatches('alpha'))->toBe([[]]);
});

it('keeps good fares next to a broken one', function (): void {
    $body = json_decode(savedAnswer('alpha/search.json'), true);
    $body['data']['fares'][0]['totalPrice'] = 'call us';
    Http::fake(['*' => Http::response($body)]);

    expect(searchBatches('alpha')[0])->toHaveCount(7);
});

it('reports an answer in another format', function (string $body): void {
    Http::fake(['*' => Http::response($body)]);

    expect(supplierError(fn () => searchBatches('alpha'))->getMessage())->toContain('cannot be read');
})->with(['<html>Maintenance</html>', '{"data":{"currency":"EUR","fares":[{"new":"format"}]}}']);

it('asks for the current price', function (): void {
    Http::fake(['*/alpha/v1/fares/AL-LIS-BER-2027-03-14-2-0' => Http::response(savedAnswer('alpha/quote.json'))]);

    expect(alphaPrice())->toEqual(new Money(24188, 'EUR'));
});

it('knows when an offer is sold out', function (): void {
    Http::fake(['*' => Http::response(['message' => 'Fare not found'], 404)]);

    expect(alphaPrice())->toBeNull();
});
