<?php

declare(strict_types=1);

namespace App\Search\Jobs;

use App\Models\Search;
use App\Search\OfferCollector;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/**
 * Runs at the deadline and closes the search if some supplier is still silent.
 */
final class CloseSearch implements ShouldQueue
{
    use Queueable;

    public function __construct(public readonly string $searchId) {}

    public function handle(OfferCollector $collector): void
    {
        $search = Search::query()->find($this->searchId);

        if ($search !== null) {
            $collector->closeIfOverdue($search);
        }
    }
}
