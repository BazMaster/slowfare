<?php

declare(strict_types=1);

namespace App\Suppliers\Alpha;

use App\Offers\Money;
use App\Offers\SearchCriteria;
use App\Resilience\Deadline;
use App\Suppliers\Contracts\Supplier;
use App\Suppliers\Contracts\SupplierException;
use App\Suppliers\SupplierHttp;
use Throwable;

/**
 * JSON, one answer with everything in it.
 */
final readonly class AlphaSupplier implements Supplier
{
    public function __construct(private SupplierHttp $http, private AlphaMapper $mapper) {}

    public function search(SearchCriteria $criteria, Deadline $deadline): iterable
    {
        $response = $this->http->postJson('/alpha/v1/search', $deadline, [
            'from' => $criteria->origin,
            'to' => $criteria->destination,
            'date' => $criteria->departureDate,
            'adults' => $criteria->adults,
        ]);

        if (! $response->successful()) {
            throw SupplierException::unavailable();
        }

        yield $this->mapper->offers($response->json());
    }

    public function currentPrice(string $supplierOfferId, Deadline $deadline): ?Money
    {
        $response = $this->http->get('/alpha/v1/fares/'.rawurlencode($supplierOfferId), $deadline);

        if ($response->notFound()) {
            return null;
        }

        if (! $response->successful()) {
            throw SupplierException::unavailable();
        }

        try {
            return Money::fromDecimal($response->json('totalPrice'), $response->json('currency'));
        } catch (Throwable $e) {
            throw SupplierException::unreadable($e);
        }
    }
}
