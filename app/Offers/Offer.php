<?php

declare(strict_types=1);

namespace App\Offers;

/**
 * The one format every supplier answer is turned into.
 *
 * @phpstan-import-type SegmentData from Itinerary
 *
 * @phpstan-type OfferData array{id: string, amount_minor: int, currency: string, segments: list<SegmentData>}
 */
final readonly class Offer
{
    public function __construct(
        /** The supplier's own id, needed to ask for the price again. */
        public string $supplierOfferId,
        public Money $price,
        public Itinerary $itinerary,
    ) {}

    /** @return OfferData */
    public function toArray(): array
    {
        return [
            'id' => $this->supplierOfferId,
            'amount_minor' => $this->price->amountMinor,
            'currency' => $this->price->currency,
            'segments' => $this->itinerary->toArray(),
        ];
    }

    /** @param OfferData $data */
    public static function fromArray(array $data): self
    {
        return new self(
            $data['id'],
            new Money($data['amount_minor'], $data['currency']),
            Itinerary::fromArray($data['segments']),
        );
    }
}
