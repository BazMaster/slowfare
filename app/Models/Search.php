<?php

declare(strict_types=1);

namespace App\Models;

use App\Offers\SearchCriteria;
use App\Resilience\Deadline;
use App\Search\SearchStatus;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\MassPrunable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * @property string $id
 * @property string $origin
 * @property string $destination
 * @property CarbonImmutable $departure_date
 * @property int $adults
 * @property bool $skip_cache
 * @property string $request_key
 * @property SearchStatus $status
 * @property int $version
 * @property CarbonImmutable $started_at
 * @property CarbonImmutable $deadline_at
 * @property CarbonImmutable|null $completed_at
 * @property-read Collection<int, SupplierRun> $runs
 * @property-read Collection<int, StoredOffer> $offers
 */
final class Search extends Model
{
    use HasUuids;
    use MassPrunable;

    public $timestamps = false;

    protected $guarded = [];

    protected $dateFormat = 'Y-m-d H:i:s.vP';

    protected function casts(): array
    {
        return [
            'departure_date' => 'immutable_date',
            'skip_cache' => 'boolean',
            'status' => SearchStatus::class,
            'started_at' => 'immutable_datetime',
            'deadline_at' => 'immutable_datetime',
            'completed_at' => 'immutable_datetime',
        ];
    }

    /** @return HasMany<SupplierRun, $this> */
    public function runs(): HasMany
    {
        return $this->hasMany(SupplierRun::class)->orderBy('id');
    }

    /** @return HasMany<StoredOffer, $this> */
    public function offers(): HasMany
    {
        return $this->hasMany(StoredOffer::class)->orderBy('amount_minor')->orderBy('id');
    }

    public function criteria(): SearchCriteria
    {
        return new SearchCriteria(
            $this->origin,
            $this->destination,
            $this->departure_date->format('Y-m-d'),
            $this->adults,
        );
    }

    public function isRunning(): bool
    {
        return $this->status === SearchStatus::Running;
    }

    public function deadline(): Deadline
    {
        return new Deadline($this->deadline_at);
    }

    /** @return Builder<self> */
    public function prunable(): Builder
    {
        return self::query()->where('started_at', '<', now()->subHours(config()->integer('search.keep_searches_hours')));
    }
}
