<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\StoredOffer;
use App\Offers\Money;
use App\Search\Freshness;
use App\Search\FreshnessPolicy;
use App\Search\OfferSource;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @property StoredOffer $resource
 */
final class OfferResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $offer = $this->resource;
        $itinerary = $offer->itinerary();

        return [
            'id' => $offer->id,
            'supplier' => $offer->supplier,
            'flight_key' => $itinerary->flightKey(),
            'price' => self::money($offer->price()),
            'price_state' => $this->isLive($offer) ? 'live' : 'cached',
            'price_checked_at' => $offer->price_checked_at->toIso8601String(),
            'itinerary' => [
                'duration_minutes' => $itinerary->durationMinutes(),
                'stops' => $itinerary->stops(),
                'segments' => $itinerary->toArray(),
            ],
        ];
    }

    /** @return array{amount_minor: int, currency: string} */
    public static function money(Money $money): array
    {
        return ['amount_minor' => $money->amountMinor, 'currency' => $money->currency];
    }

    /** A price that was live is also just a saved price when somebody opens the page much later. */
    private function isLive(StoredOffer $offer): bool
    {
        return $offer->source === OfferSource::Live
            && app(FreshnessPolicy::class)->of($offer->price_checked_at) === Freshness::Fresh;
    }
}
