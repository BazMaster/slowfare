<?php

declare(strict_types=1);

namespace App\Search;

use App\Models\StoredOffer;
use App\Offers\Money;
use App\Resilience\Deadline;
use App\Suppliers\Contracts\SupplierException;
use App\Suppliers\SupplierRegistry;
use Carbon\CarbonImmutable;

/**
 * Asks the supplier for the price again before an offer counts as selected.
 *
 * The visitor sends the price they saw. Only if the supplier still asks exactly that,
 * the offer is confirmed. Otherwise the visitor has to accept the new price first.
 */
final readonly class SelectOffer
{
    public function __construct(
        private SupplierRegistry $suppliers,
        private OfferCollector $collector,
        private int $timeoutSeconds,
    ) {}

    public function __invoke(StoredOffer $offer, int $expectedAmountMinor): Selection
    {
        $expected = new Money($expectedAmountMinor, $offer->currency);

        try {
            $price = $this->suppliers->get($offer->supplier)
                ->currentPrice($offer->supplier_offer_id, Deadline::in($this->timeoutSeconds));
        } catch (SupplierException) {
            return new Selection(SelectionStatus::CheckFailed, $offer);
        }

        if ($price === null) {
            return new Selection(SelectionStatus::Unavailable, $offer);
        }

        if ($price->currency !== $offer->currency) {
            return new Selection(SelectionStatus::CheckFailed, $offer);
        }

        $offer->fill([
            'amount_minor' => $price->amountMinor,
            'source' => OfferSource::Live,
            'price_checked_at' => CarbonImmutable::now(),
        ]);
        $this->collector->updatePrice($offer);

        return $price->equals($expected)
            ? new Selection(SelectionStatus::Confirmed, $offer)
            : new Selection(SelectionStatus::PriceChanged, $offer, $expected);
    }
}
