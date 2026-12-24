<?php

declare(strict_types=1);

namespace App\Search;

use App\Offers\Offer;
use App\Offers\SearchCriteria;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Cache\Repository;

/**
 * Remembers complete supplier answers. Stores plain arrays, because Laravel
 * does not restore objects from the cache by default.
 *
 * @phpstan-import-type OfferData from Offer
 */
final readonly class OfferCache
{
    public function __construct(private Repository $cache, private FreshnessPolicy $freshness) {}

    public function get(string $supplier, SearchCriteria $criteria): ?CachedOffers
    {
        /** @var array{checked_at: int, offers: list<OfferData>}|null $entry */
        $entry = $this->cache->get($this->key($supplier, $criteria));

        return $entry === null ? null : new CachedOffers(
            array_map(Offer::fromArray(...), $entry['offers']),
            CarbonImmutable::createFromTimestamp($entry['checked_at']),
        );
    }

    /** @param list<Offer> $offers */
    public function put(string $supplier, SearchCriteria $criteria, array $offers, CarbonImmutable $checkedAt): void
    {
        $this->cache->put($this->key($supplier, $criteria), [
            'checked_at' => $checkedAt->getTimestamp(),
            'offers' => array_map(static fn (Offer $offer): array => $offer->toArray(), $offers),
        ], $this->freshness->staleSeconds);
    }

    private function key(string $supplier, SearchCriteria $criteria): string
    {
        return "offers:v1:$supplier:{$criteria->key()}";
    }
}
