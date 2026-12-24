<?php

declare(strict_types=1);

use App\Offers\Offer;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;

it('recognizes a flight that all three suppliers sell in their own formats', function (): void {
    Http::fake([
        '*/alpha/v1/search' => Http::response(savedAnswer('alpha/search.json')),
        '*/bravo/search.xml*' => Http::response(savedAnswer('bravo/search.xml')),
        '*/charlie/flights*' => function (Request $request) {
            parse_str((string) parse_url($request->url(), PHP_URL_QUERY), $query);

            return Http::response(savedAnswer("charlie/page-{$query['page']}.json"));
        },
    ]);

    $offers = collect(['alpha', 'bravo', 'charlie'])->flatMap(fn (string $supplier): array => array_merge(...searchBatches($supplier)));
    $flights = $offers->groupBy(fn (Offer $offer): string => $offer->itinerary->flightKey());

    expect($offers)->toHaveCount(40)
        ->and($flights)->toHaveCount(34)
        ->and($flights['VL537_LIS_2027-03-14T13:00:00Z_BER_2027-03-14T16:35:00Z']->pluck('supplierOfferId')->all())->toBe([
            'AL-LIS-BER-2027-03-14-2-0', 'BR-LIS-BER-2027-03-14-2-2', 'CH-LIS-BER-2027-03-14-2-6',
        ]);
});
