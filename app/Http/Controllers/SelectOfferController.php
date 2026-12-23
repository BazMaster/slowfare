<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\Resources\OfferResource;
use App\Models\StoredOffer;
use App\Search\SelectOffer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final readonly class SelectOfferController
{
    public function __invoke(Request $request, StoredOffer $offer, SelectOffer $selectOffer): JsonResponse
    {
        $request->validate(['expected_amount_minor' => ['required', 'integer', 'min:0']]);

        $selection = $selectOffer($offer, $request->integer('expected_amount_minor'));

        return new JsonResponse(['data' => [
            'status' => $selection->status->value,
            'offer' => OfferResource::make($selection->offer),
            'previous_price' => $selection->previousPrice === null ? null : OfferResource::money($selection->previousPrice),
        ]]);
    }
}
