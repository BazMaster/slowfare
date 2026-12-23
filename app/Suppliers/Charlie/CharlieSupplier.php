<?php

declare(strict_types=1);

namespace App\Suppliers\Charlie;

use App\Offers\Money;
use App\Offers\SearchCriteria;
use App\Resilience\Deadline;
use App\Suppliers\Contracts\Supplier;
use App\Suppliers\Contracts\SupplierException;
use App\Suppliers\SupplierHttp;
use Throwable;

/**
 * JSON in slow pages, and some pages fail at first. Each page is passed on as soon as it arrives.
 */
final readonly class CharlieSupplier implements Supplier
{
    /** Protects us from a supplier that never stops announcing pages. */
    private const int MAX_PAGES = 20;

    public function __construct(private SupplierHttp $http, private CharlieMapper $mapper) {}

    public function search(SearchCriteria $criteria, Deadline $deadline): iterable
    {
        $page = 1;

        do {
            $response = $this->http->get('/charlie/flights', $deadline, [
                'route' => "$criteria->origin-$criteria->destination",
                'day' => $criteria->departureDate,
                'travellers' => $criteria->adults,
                'page' => $page,
            ]);

            if (! $response->successful()) {
                throw SupplierException::unavailable();
            }

            $pages = $response->json('pages');

            if (! is_int($pages)) {
                throw SupplierException::unreadable();
            }

            yield $this->mapper->offers($response->json('results'));
        } while (++$page <= min($pages, self::MAX_PAGES));
    }

    public function currentPrice(string $supplierOfferId, Deadline $deadline): ?Money
    {
        $response = $this->http->postJson('/charlie/price-check', $deadline, ['id' => $supplierOfferId]);

        if (! $response->successful()) {
            throw SupplierException::unavailable();
        }

        if ($response->json('available') === false) {
            return null;
        }

        try {
            return $this->mapper->price($response->json('price'));
        } catch (Throwable $e) {
            throw SupplierException::unreadable($e);
        }
    }
}
