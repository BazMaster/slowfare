<?php

declare(strict_types=1);

namespace Tests\Fakes;

use App\Offers\Itinerary;
use App\Offers\Money;
use App\Offers\Offer;
use App\Offers\SearchCriteria;
use App\Offers\Segment;
use App\Resilience\Deadline;
use App\Suppliers\Contracts\Supplier;
use App\Suppliers\Contracts\SupplierException;
use Carbon\CarbonImmutable;
use Closure;

/**
 * A supplier whose answers a test can change at any time.
 */
final class FakeSupplier implements Supplier
{
    public int $searches = 0;

    /** Thrown after all batches were sent. */
    public ?SupplierException $error = null;

    public Money|SupplierException|null $currentPrice = null;

    /** Runs before each batch, to look at the search from outside while it is running. */
    public ?Closure $beforeBatch = null;

    /** Runs during a price check. */
    public ?Closure $duringPriceCheck = null;

    /** @var list<array<string, int>> */
    public array $batches;

    /** @param array<string, int> ...$batches Prices in cents by offer id. */
    public function __construct(public readonly string $key, array ...$batches)
    {
        $this->batches = array_values($batches);
    }

    public function search(SearchCriteria $criteria, Deadline $deadline): iterable
    {
        $this->searches++;

        foreach ($this->batches as $i => $batch) {
            ($this->beforeBatch ?? static fn () => null)($i);

            yield array_map(
                static fn (string $id, int $cents): Offer => self::offer($id, $cents),
                array_keys($batch),
                array_values($batch),
            );
        }

        if ($this->error !== null) {
            throw $this->error;
        }
    }

    public function currentPrice(string $supplierOfferId, Deadline $deadline): ?Money
    {
        ($this->duringPriceCheck ?? static fn () => null)();

        if ($this->currentPrice instanceof SupplierException) {
            throw $this->currentPrice;
        }

        return $this->currentPrice;
    }

    public static function offer(string $id, int $cents, string $currency = 'EUR'): Offer
    {
        return new Offer($id, new Money($cents, $currency), Itinerary::of([new Segment(
            'VL100',
            'LIS',
            'BER',
            CarbonImmutable::parse('2027-03-14T08:15:00+00:00'),
            CarbonImmutable::parse('2027-03-14T12:35:00+01:00'),
        )]));
    }
}
