<?php

declare(strict_types=1);

namespace App\Models;

use App\Search\OfferSource;
use App\Search\RunStatus;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Model;

/**
 * What one supplier did within one search.
 *
 * @property int $id
 * @property string $search_id
 * @property string $supplier
 * @property RunStatus $status
 * @property OfferSource|null $source
 * @property string|null $error
 * @property CarbonImmutable|null $started_at
 * @property CarbonImmutable|null $first_offer_at
 * @property CarbonImmutable|null $finished_at
 */
final class SupplierRun extends Model
{
    public $timestamps = false;

    protected $guarded = [];

    protected $dateFormat = 'Y-m-d H:i:s.vP';

    protected function casts(): array
    {
        return [
            'status' => RunStatus::class,
            'source' => OfferSource::class,
            'started_at' => 'immutable_datetime',
            'first_offer_at' => 'immutable_datetime',
            'finished_at' => 'immutable_datetime',
        ];
    }

    public function isFinished(): bool
    {
        return ! in_array($this->status, RunStatus::unfinished(), true);
    }
}
