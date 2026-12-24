<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\Search;
use App\Models\SupplierRun;
use App\Search\FreshnessPolicy;
use App\Suppliers\SupplierRegistry;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Everything the page needs to draw a search, at any moment and after any reload.
 *
 * @property Search $resource
 */
final class SearchSnapshot extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $search = $this->resource->load(['runs', 'offers']);
        $offerCounts = $search->offers->countBy('supplier');

        return [
            'id' => $search->id,
            'version' => $search->version,
            'status' => $search->status->value,
            'server_time' => self::time(CarbonImmutable::now()),
            'started_at' => self::time($search->started_at),
            'deadline_at' => self::time($search->deadline_at),
            'completed_at' => self::time($search->completed_at),
            'criteria' => [
                'origin' => $search->origin,
                'destination' => $search->destination,
                'departure_date' => $search->departure_date->format('Y-m-d'),
                'adults' => $search->adults,
                'skip_cache' => $search->skip_cache,
            ],
            'suppliers' => $search->runs->map(fn (SupplierRun $run): array => [
                'key' => $run->supplier,
                'name' => app(SupplierRegistry::class)->name($run->supplier),
                'status' => $run->status->value,
                'source' => $run->source?->value,
                'offers_count' => $offerCounts->get($run->supplier, 0),
                'error' => $run->error,
                'started_at' => self::time($run->started_at),
                'first_offer_at' => self::time($run->first_offer_at),
                'finished_at' => self::time($run->finished_at),
            ])->all(),
            'fresh_seconds' => app(FreshnessPolicy::class)->freshSeconds,
            'offers' => OfferResource::collection($search->offers),
        ];
    }

    /** With milliseconds: the timeline and the benchmark need them. */
    private static function time(?CarbonImmutable $time): ?string
    {
        return $time?->format('Y-m-d\TH:i:s.vP');
    }
}
