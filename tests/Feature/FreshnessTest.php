<?php

declare(strict_types=1);

use App\Models\Search;
use App\Suppliers\Contracts\SupplierException;
use Illuminate\Support\Facades\Queue;
use Tests\Fakes\FakeSupplier;

// Settings: fresh for 120 seconds, shown as stale until 900 seconds.

beforeEach(function (): void {
    $this->freezeSecond();
    $this->supplier = new FakeSupplier('one', ['a' => 100, 'b' => 200]);
    useSuppliers($this->supplier);
    $this->input = searchInput();
    $this->postJson('/api/searches', $this->input)->assertCreated();
});

it('uses fresh offers without asking the supplier, and marks them', function (): void {
    $checkedAt = now()->toIso8601String();
    $this->travel(119)->seconds();

    $this->postJson('/api/searches', $this->input)
        ->assertCreated()
        ->assertJsonPath('data.status', 'completed')
        ->assertJsonPath('data.suppliers.0.source', 'cache')
        ->assertJsonPath('data.offers.*.price_state', ['cached', 'cached'])
        ->assertJsonPath('data.offers.0.price_checked_at', $checkedAt);

    expect($this->supplier->searches)->toBe(1);
});

it('shows stale offers at once and then replaces them', function (): void {
    $this->travel(120)->seconds();
    $this->supplier->batches = [['a' => 130, 'c' => 300]];
    $during = null;
    $this->supplier->beforeBatch = function () use (&$during): void {
        $id = Search::query()->where('status', 'running')->sole()->id;
        $during = $this->getJson("/api/searches/$id")->json('data');
    };

    $after = $this->postJson('/api/searches', $this->input)->json('data');

    expect($during['status'])->toBe('running')
        ->and(array_column($during['offers'], 'price_state'))->toBe(['cached', 'cached'])
        ->and($after['suppliers'][0]['source'])->toBe('live')
        ->and(array_column($after['offers'], 'price_state'))->toBe(['live', 'live'])
        // The price of "a" changed, "b" is gone, "c" is new.
        ->and(array_column(array_column($after['offers'], 'price'), 'amount_minor'))->toBe([130, 300])
        // Same offer, same id: the row on the page stays in place.
        ->and($after['offers'][0]['id'])->toBe($during['offers'][0]['id']);
});

it('keeps stale offers, still marked, when the refresh fails', function (): void {
    $this->travel(120)->seconds();
    $this->supplier->batches = [];
    $this->supplier->error = SupplierException::unavailable();

    $this->postJson('/api/searches', $this->input)
        ->assertJsonPath('data.suppliers.0.status', 'failed')
        ->assertJsonPath('data.suppliers.0.source', 'cache')
        ->assertJsonPath('data.offers.*.price_state', ['cached', 'cached']);
});

it('does not show offers that are too old', function (): void {
    $this->travel(900)->seconds();
    Queue::fake();

    $this->postJson('/api/searches', $this->input)->assertJsonCount(0, 'data.offers');
});

it('can skip the cache', function (): void {
    $this->postJson('/api/searches', [...$this->input, 'skip_cache' => true])
        ->assertJsonPath('data.offers.0.price_state', 'live');

    expect($this->supplier->searches)->toBe(2);
});

it('does not cache an incomplete answer', function (): void {
    $this->travel(900)->seconds();
    $this->supplier->error = SupplierException::unavailable();
    $this->postJson('/api/searches', $this->input);
    $this->postJson('/api/searches', $this->input);

    expect($this->supplier->searches)->toBe(3);
});

it('marks a live price as cached when somebody opens the result later', function (): void {
    $id = Search::query()->sole()->id;
    $this->getJson("/api/searches/$id")->assertJsonPath('data.offers.0.price_state', 'live');
    $this->travel(120)->seconds();

    $this->getJson("/api/searches/$id")->assertJsonPath('data.offers.0.price_state', 'cached');
});
