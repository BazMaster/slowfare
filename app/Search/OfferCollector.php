<?php

declare(strict_types=1);

namespace App\Search;

use App\Models\Search;
use App\Models\StoredOffer;
use App\Models\SupplierRun;
use App\Offers\Money;
use App\Offers\Offer;
use App\Search\Events\SearchUpdated;
use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

/**
 * The only place that changes a running search.
 *
 * Every change locks the search row first. So changes of one search happen one after another,
 * and nothing can be added once the search is completed.
 */
final readonly class OfferCollector
{
    public function __construct(private string $currency) {}

    /**
     * Returns false if there is nothing left to do: the search is over, or this supplier has already finished.
     */
    public function start(Search $search, string $supplier): bool
    {
        return $this->change($search, $supplier, function (SupplierRun $run): void {
            $run->status = RunStatus::Running;
            $run->started_at ??= CarbonImmutable::now();
        });
    }

    /**
     * Saves a batch. Offers that are already there get the new price.
     *
     * @param  list<Offer>  $offers
     */
    public function add(Search $search, string $supplier, array $offers, OfferSource $source, CarbonImmutable $checkedAt): bool
    {
        return $this->change($search, $supplier, fn (SupplierRun $run) => $this->saveOffers($run, $offers, $source, $checkedAt));
    }

    /** Saves a fresh answer from the cache. It is complete, so the supplier is done in the same step. */
    public function completeFromCache(Search $search, string $supplier, CachedOffers $cached): bool
    {
        return $this->change($search, $supplier, function (SupplierRun $run) use ($cached): void {
            $this->saveOffers($run, $cached->offers, OfferSource::Cache, $cached->checkedAt);
            $this->finish($run, RunStatus::Completed);
        });
    }

    /** The supplier has answered in full, so cached offers it did not repeat are gone. */
    public function complete(Search $search, string $supplier): bool
    {
        return $this->change($search, $supplier, function (SupplierRun $run): void {
            StoredOffer::query()
                ->where('search_id', $run->search_id)
                ->where('supplier', $run->supplier)
                ->where('source', OfferSource::Cache)
                ->delete();

            $this->finish($run, RunStatus::Completed);
        });
    }

    /** Ends the run without a full answer. Offers found so far, also cached ones, stay. */
    public function fail(Search $search, string $supplier, RunStatus $status, string $error): bool
    {
        return $this->change($search, $supplier, fn (SupplierRun $run) => $this->finish($run, $status, $error));
    }

    /** Completes a search whose deadline has passed. Safe to call at any time. */
    public function closeIfOverdue(Search $search): bool
    {
        return DB::transaction(function () use ($search): bool {
            $locked = $this->lockRunning($search);

            if ($locked === null || ! $locked->deadline()->hasPassed()) {
                return false;
            }

            foreach ($locked->runs as $run) {
                if (! $run->isFinished()) {
                    $this->finish($run, RunStatus::TimedOut, 'The supplier did not answer in time.');
                    $run->save();
                }
            }

            $this->publish($locked);

            return true;
        });
    }

    /**
     * Saves a price that was checked again, also after the search is completed.
     *
     * Reads the offer again under the lock: a refresh may have changed or removed it during the check.
     */
    public function updatePrice(StoredOffer $offer, Money $price): ?StoredOffer
    {
        return DB::transaction(function () use ($offer, $price): ?StoredOffer {
            $search = Search::query()->lockForUpdate()->findOrFail($offer->search_id);
            $current = StoredOffer::query()->find($offer->id);

            $current?->update([
                'amount_minor' => $price->amountMinor,
                'source' => OfferSource::Live,
                'price_checked_at' => CarbonImmutable::now(),
            ]);
            $this->publish($search);

            return $current;
        });
    }

    /**
     * Removes an offer that turned out to be sold out, also after the search is completed.
     * Offers of other suppliers for the same flight stay.
     */
    public function remove(StoredOffer $offer): void
    {
        DB::transaction(function () use ($offer): void {
            $search = Search::query()->lockForUpdate()->findOrFail($offer->search_id);

            if (StoredOffer::query()->whereKey($offer->id)->delete() > 0) {
                $this->publish($search);
            }
        });
    }

    /** @param Closure(SupplierRun): mixed $change */
    private function change(Search $search, string $supplier, Closure $change): bool
    {
        return DB::transaction(function () use ($search, $supplier, $change): bool {
            $locked = $this->lockRunning($search);
            $run = $locked?->runs->firstWhere('supplier', $supplier);

            if ($locked === null || $run === null || $run->isFinished()) {
                return false;
            }

            $change($run);
            $run->save();
            $this->publish($locked);

            return true;
        });
    }

    private function lockRunning(Search $search): ?Search
    {
        return Search::query()
            ->whereKey($search->id)
            ->where('status', SearchStatus::Running)
            ->lockForUpdate()
            ->first();
    }

    private function finish(SupplierRun $run, RunStatus $status, ?string $error = null): void
    {
        $run->status = $status;
        $run->error = $error;
        $run->started_at ??= CarbonImmutable::now();
        $run->finished_at = CarbonImmutable::now();
    }

    /** Completes the search when all suppliers are done, and tells browsers about the change. */
    private function publish(Search $search): void
    {
        if ($search->isRunning() && $search->runs->every(fn (SupplierRun $run): bool => $run->isFinished())) {
            $search->status = SearchStatus::Completed;
            $search->completed_at = CarbonImmutable::now();
        }

        $search->version++;
        $search->save();

        SearchUpdated::dispatch($search->id, $search->version);
    }

    /** @param list<Offer> $offers */
    private function saveOffers(SupplierRun $run, array $offers, OfferSource $source, CarbonImmutable $checkedAt): void
    {
        $rows = $this->rows($run, $offers, $source, $checkedAt);

        StoredOffer::query()->upsert(
            $rows,
            ['search_id', 'supplier', 'supplier_offer_id'],
            ['amount_minor', 'currency', 'segments', 'source', 'price_checked_at'],
        );

        if ($rows !== []) {
            $run->first_offer_at ??= CarbonImmutable::now();
        }

        if ($rows !== [] || $run->source === null) {
            $run->source = $source;
        }
    }

    /**
     * @param  list<Offer>  $offers
     * @return list<array<string, mixed>>
     */
    private function rows(SupplierRun $run, array $offers, OfferSource $source, CarbonImmutable $checkedAt): array
    {
        $rows = [];

        foreach ($offers as $offer) {
            if ($offer->price->currency !== $this->currency) {
                Log::warning('Dropped an offer in another currency.', ['supplier' => $run->supplier, 'currency' => $offer->price->currency]);

                continue;
            }

            // Keyed by offer id: PostgreSQL refuses an upsert that contains the same row twice.
            $rows[$offer->supplierOfferId] = [
                'id' => (string) Str::uuid7(),
                'search_id' => $run->search_id,
                'supplier' => $run->supplier,
                'supplier_offer_id' => $offer->supplierOfferId,
                'amount_minor' => $offer->price->amountMinor,
                'currency' => $offer->price->currency,
                'segments' => json_encode($offer->itinerary->toArray(), JSON_THROW_ON_ERROR),
                'source' => $source->value,
                'price_checked_at' => $checkedAt->format('Y-m-d H:i:s.vP'),
            ];
        }

        return array_values($rows);
    }
}
