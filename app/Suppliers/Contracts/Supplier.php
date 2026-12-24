<?php

declare(strict_types=1);

namespace App\Suppliers\Contracts;

use App\Offers\Money;
use App\Offers\Offer;
use App\Offers\SearchCriteria;
use App\Resilience\Deadline;

/**
 * Everything the search needs from a supplier.
 */
interface Supplier
{
    /**
     * Yields offers in batches, each as soon as it is known. A supplier with
     * pages yields one batch per page, so visitors do not wait for the last one.
     *
     * @return iterable<list<Offer>>
     *
     * @throws SupplierException
     */
    public function search(SearchCriteria $criteria, Deadline $deadline): iterable;

    /**
     * The price right now, or null if the offer is no longer for sale.
     *
     * @throws SupplierException
     */
    public function currentPrice(string $supplierOfferId, Deadline $deadline): ?Money;
}
