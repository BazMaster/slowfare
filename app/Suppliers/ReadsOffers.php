<?php

declare(strict_types=1);

namespace App\Suppliers;

use App\Offers\Offer;
use App\Suppliers\Contracts\SupplierException;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * One broken record must not cost us all the good ones next to it.
 */
trait ReadsOffers
{
    /**
     * @template TRecord
     *
     * @param  iterable<TRecord>  $records
     * @param  callable(TRecord): Offer  $toOffer
     * @return list<Offer>
     */
    private function readOffers(iterable $records, callable $toOffer): array
    {
        $offers = [];
        $broken = 0;

        foreach ($records as $record) {
            try {
                $offers[] = $toOffer($record);
            } catch (Throwable $e) {
                $broken++;
                Log::warning('Skipped a broken supplier record.', ['reader' => self::class, 'reason' => $e->getMessage()]);
            }
        }

        // Nothing readable at all means that the format has changed, not that there are no flights.
        if ($broken > 0 && $offers === []) {
            throw SupplierException::unreadable();
        }

        return $offers;
    }
}
