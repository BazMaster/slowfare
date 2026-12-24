<?php

declare(strict_types=1);

namespace App\Search;

use App\Models\Search;
use App\Offers\SearchCriteria;
use App\Resilience\Deadline;
use App\Search\Jobs\CloseSearch;
use App\Search\Jobs\QuerySupplier;
use App\Suppliers\SupplierRegistry;
use Carbon\CarbonImmutable;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use Throwable;

/**
 * Starts a search, or joins the same search if it is already running.
 *
 * Returns quickly: cached offers are saved here, slow suppliers are asked in the queue.
 */
final readonly class StartSearch
{
    public function __construct(
        private SupplierRegistry $suppliers,
        private OfferCache $cache,
        private FreshnessPolicy $freshness,
        private OfferCollector $collector,
        private int $deadlineSeconds,
    ) {}

    public function __invoke(SearchCriteria $criteria, bool $skipCache): Search
    {
        $requestKey = $criteria->key().($skipCache ? '-live' : '');

        // Two rounds are normal: the search we want to join may finish between our two queries.
        for ($attempt = 0; $attempt < 5; $attempt++) {
            $running = $this->findRunning($requestKey);

            if ($running !== null) {
                return $running;
            }

            try {
                $search = $this->create($criteria, $requestKey, $skipCache);
            } catch (UniqueConstraintViolationException) {
                continue; // Somebody else was faster: join their search.
            }

            try {
                $this->askSuppliers($search, $criteria);
            } catch (Throwable $e) {
                // Nobody may join a search that asks no suppliers.
                $search->delete();

                throw $e;
            }

            return $search;
        }

        throw new RuntimeException('Could not start or join the search.');
    }

    private function findRunning(string $requestKey): ?Search
    {
        $search = Search::query()
            ->where('request_key', $requestKey)
            ->where('status', SearchStatus::Running)
            ->first();

        // An overdue search is not worth joining. Closing it also makes room for a new one.
        if ($search === null || $this->collector->closeIfOverdue($search)) {
            return null;
        }

        return $search;
    }

    private function create(SearchCriteria $criteria, string $requestKey, bool $skipCache): Search
    {
        return DB::transaction(function () use ($criteria, $requestKey, $skipCache): Search {
            $search = Search::query()->create([
                'origin' => $criteria->origin,
                'destination' => $criteria->destination,
                'departure_date' => $criteria->departureDate,
                'adults' => $criteria->adults,
                'skip_cache' => $skipCache,
                'request_key' => $requestKey,
                'status' => SearchStatus::Running,
                'started_at' => CarbonImmutable::now(),
                'deadline_at' => Deadline::in($this->deadlineSeconds)->at,
            ]);

            foreach ($this->suppliers->keys() as $supplier) {
                $search->runs()->create(['supplier' => $supplier, 'status' => RunStatus::Pending]);
            }

            return $search;
        });
    }

    private function askSuppliers(Search $search, SearchCriteria $criteria): void
    {
        // The queue drops the milliseconds of this time. Without the extra second the job could come too early.
        CloseSearch::dispatch($search->id)->delay($search->deadline_at->addSecond());

        foreach ($this->suppliers->keys() as $supplier) {
            if (! $this->answeredFromCache($search, $supplier, $criteria)) {
                QuerySupplier::dispatch($search->id, $supplier);
            }
        }
    }

    /** Shows what the cache has. Returns true if it is fresh, so the supplier need not be asked. */
    private function answeredFromCache(Search $search, string $supplier, SearchCriteria $criteria): bool
    {
        $cached = $search->skip_cache ? null : $this->cache->get($supplier, $criteria);
        $freshness = $cached === null ? Freshness::Expired : $this->freshness->of($cached->checkedAt);

        if ($cached === null || $freshness === Freshness::Expired) {
            return false;
        }

        if ($freshness === Freshness::Fresh) {
            return $this->collector->completeFromCache($search, $supplier, $cached);
        }

        $this->collector->add($search, $supplier, $cached->offers, OfferSource::Cache, $cached->checkedAt);

        return false;
    }
}
