<?php

declare(strict_types=1);

namespace App\Search\Events;

use Illuminate\Broadcasting\Channel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Contracts\Broadcasting\ShouldRescue;
use Illuminate\Contracts\Events\ShouldDispatchAfterCommit;
use Illuminate\Foundation\Events\Dispatchable;

/**
 * Tells browsers that a newer snapshot exists. It carries no offers, so losing one does no harm.
 *
 * Sent after the commit, or a browser could load the old snapshot. ShouldRescue: when Reverb
 * is down, the search still works and browsers fall back to polling.
 */
final readonly class SearchUpdated implements ShouldBroadcastNow, ShouldDispatchAfterCommit, ShouldRescue
{
    use Dispatchable;

    public function __construct(public string $searchId, public int $version) {}

    public function broadcastOn(): Channel
    {
        return new Channel("searches.$this->searchId");
    }

    public function broadcastAs(): string
    {
        return 'search.updated';
    }

    /** @return array{id: string, version: int} */
    public function broadcastWith(): array
    {
        return ['id' => $this->searchId, 'version' => $this->version];
    }
}
