<?php

declare(strict_types=1);

namespace App\Models;

use App\Offers\Itinerary;
use App\Offers\Money;
use App\Search\OfferSource;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * An offer as shown in one search.
 *
 * @phpstan-import-type SegmentData from Itinerary
 *
 * @property string $id
 * @property string $search_id
 * @property string $supplier
 * @property string $supplier_offer_id
 * @property int $amount_minor
 * @property string $currency
 * @property list<SegmentData> $segments
 * @property OfferSource $source
 * @property CarbonImmutable $price_checked_at
 * @property-read Search $search
 */
final class StoredOffer extends Model
{
    use HasUuids;

    public $timestamps = false;

    protected $table = 'offers';

    protected $guarded = [];

    protected $dateFormat = 'Y-m-d H:i:s.vP';

    protected function casts(): array
    {
        return [
            'segments' => 'array',
            'source' => OfferSource::class,
            'price_checked_at' => 'immutable_datetime',
        ];
    }

    /** @return BelongsTo<Search, $this> */
    public function search(): BelongsTo
    {
        return $this->belongsTo(Search::class);
    }

    public function price(): Money
    {
        return new Money($this->amount_minor, $this->currency);
    }

    public function itinerary(): Itinerary
    {
        return Itinerary::fromArray($this->segments);
    }
}
