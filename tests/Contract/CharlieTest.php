<?php

declare(strict_types=1);

use App\Offers\Money;
use App\Resilience\Deadline;
use App\Suppliers\SupplierRegistry;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;

function charliePrice(): ?Money
{
    return app(SupplierRegistry::class)->get('charlie')->currentPrice('CH-LIS-BER-2027-03-14-2-0', Deadline::in(5));
}

/** Answers with the saved pages. Page 3 fails the given number of times first. */
function fakePages(int $failures): void
{
    Http::fake(function (Request $request) use (&$failures) {
        parse_str((string) parse_url($request->url(), PHP_URL_QUERY), $query);

        if ($query['page'] === '3' && $failures-- > 0) {
            return Http::response(['error' => 'try again later'], 503);
        }

        return Http::response(savedAnswer("charlie/page-{$query['page']}.json"));
    });
}

it('turns every page into its own batch and repeats a failed page', function (): void {
    fakePages(failures: 1);

    $batches = searchBatches('charlie');

    expect(array_map(count(...), $batches))->toBe([4, 4, 4, 4, 4])
        ->and($batches[0][0]->toArray())->toBe([
            'id' => 'CH-LIS-BER-2027-03-14-2-0',
            'amount_minor' => 30160,
            'currency' => 'EUR',
            'segments' => [[
                'flight_number' => 'KT709',
                'origin' => 'LIS',
                'destination' => 'BER',
                'departs_at' => '2027-03-14T15:00:00+00:00',
                'arrives_at' => '2027-03-14T19:35:00+01:00',
            ]],
        ])
        // "EUR 1,661.38"
        ->and($batches[0][2]->price)->toEqual(new Money(166138, 'EUR'));

    Http::assertSentCount(6);
    Http::assertSent(fn (Request $request): bool => str_ends_with(
        $request->url(),
        '/charlie/flights?route=LIS-BER&day=2027-03-14&travellers=2&page=1',
    ));
});

it('hands over the pages before the one that keeps failing', function (): void {
    fakePages(failures: 99);
    $received = 0;

    $error = supplierError(function () use (&$received): void {
        foreach (app(SupplierRegistry::class)->get('charlie')->search(savedSearch(), Deadline::in(10)) as $batch) {
            $received += count($batch);
        }
    });

    expect($received)->toBe(8)->and($error->timedOut)->toBeFalse();
});

it('accepts an answer without flights', function (): void {
    Http::fake(['*' => Http::response(savedAnswer('charlie/empty.json'))]);

    expect(searchBatches('charlie'))->toBe([[]]);
    Http::assertSentCount(1);
});

it('asks for the current price', function (): void {
    Http::fake(['*/charlie/price-check' => Http::response(savedAnswer('charlie/price-check.json'))]);

    expect(charliePrice())->toEqual(new Money(30160, 'EUR'));
});

it('knows when an offer is sold out', function (): void {
    Http::fake(['*' => Http::response(savedAnswer('charlie/sold-out.json'))]);

    expect(charliePrice())->toBeNull();
});
