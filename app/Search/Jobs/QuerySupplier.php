<?php

declare(strict_types=1);

namespace App\Search\Jobs;

use App\Models\Search;
use App\Resilience\CircuitBreaker;
use App\Search\OfferCache;
use App\Search\OfferCollector;
use App\Search\OfferSource;
use App\Search\RunStatus;
use App\Suppliers\Contracts\SupplierException;
use App\Suppliers\SupplierRegistry;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Throwable;

/**
 * Asks one supplier for one search and passes offers on as they arrive.
 *
 * Safe to run twice: a finished run is not started again, and offers are updated, not copied.
 */
final class QuerySupplier implements ShouldQueue
{
    use Queueable;

    /** SupplierHttp repeats failed requests. Repeating the whole job would come after the deadline. */
    public int $tries = 1;

    /** Longer than any search, shorter than retry_after in config/queue.php. */
    public int $timeout = 60;

    public function __construct(public readonly string $searchId, public readonly string $supplier)
    {
        $this->onQueue(self::queueFor($supplier));
    }

    /** Every supplier has its own queue and workers, so a slow one cannot hold up the others. */
    public static function queueFor(string $supplier): string
    {
        return "supplier-$supplier";
    }

    public function handle(
        SupplierRegistry $suppliers,
        OfferCollector $collector,
        OfferCache $cache,
        CircuitBreaker $breaker,
    ): void {
        $search = Search::query()->find($this->searchId);

        if ($search === null || $collector->closeIfOverdue($search) || ! $collector->start($search, $this->supplier)) {
            return;
        }

        $permit = $breaker->permit($this->supplier);

        if ($permit === null) {
            $collector->fail($search, $this->supplier, RunStatus::Skipped, 'Not asked: too many errors in a row.');

            return;
        }

        $askedAt = $firstAskedAt = CarbonImmutable::now();
        $offers = [];

        try {
            foreach ($suppliers->get($this->supplier)->search($search->criteria(), $search->deadline()) as $batch) {
                $collector->add($search, $this->supplier, $batch, OfferSource::Live, $askedAt);
                $offers = [...$offers, ...$batch];
                $askedAt = CarbonImmutable::now(); // The next batch is requested now.
            }
        } catch (SupplierException $e) {
            $e->supplierAtFault ? $breaker->recordFailure($permit) : $breaker->recordNothing($permit);
            $collector->fail($search, $this->supplier, $e->timedOut ? RunStatus::TimedOut : RunStatus::Failed, $e->getMessage());

            return;
        } catch (Throwable $e) {
            $breaker->recordNothing($permit);

            throw $e; // Our own mistake: the queue records it and calls failed().
        }

        $breaker->recordSuccess($permit);
        // The age counts from the first page: the whole list is only as fresh as its oldest price.
        $cache->put($this->supplier, $search->criteria(), $offers, $firstAskedAt);
        $collector->complete($search, $this->supplier);
    }

    /** An unexpected error, for example a bug in a mapper: the search must still come to an end. */
    public function failed(?Throwable $e): void
    {
        $search = Search::query()->find($this->searchId);

        if ($search !== null) {
            app(OfferCollector::class)->fail($search, $this->supplier, RunStatus::Failed, 'Something went wrong on our side.');
        }
    }
}
