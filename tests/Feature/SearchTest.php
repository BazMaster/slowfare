<?php

declare(strict_types=1);

use App\Models\Search;
use App\Models\StoredOffer;
use App\Offers\SearchCriteria;
use App\Resilience\CircuitBreaker;
use App\Search\Events\SearchUpdated;
use App\Search\Jobs\CloseSearch;
use App\Search\Jobs\QuerySupplier;
use App\Search\OfferCollector;
use App\Search\OfferSource;
use App\Search\StartSearch;
use App\Suppliers\Contracts\SupplierException;
use Carbon\CarbonImmutable;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Queue;
use Tests\Fakes\FakeSupplier;

function startSearch(bool $skipCache = false): Search
{
    return app(StartSearch::class)(new SearchCriteria('LIS', 'BER', '2027-03-14', 2), $skipCache);
}

function runSupplier(Search $search, string $supplier): void
{
    app()->call([new QuerySupplier($search->id, $supplier), 'handle']);
}

it('collects offers of all suppliers, cheapest first', function (): void {
    useSuppliers(new FakeSupplier('one', ['a' => 30000]), new FakeSupplier('two', ['b' => 10000], ['c' => 20000]));

    $this->postJson('/api/searches', searchInput())
        ->assertCreated()
        ->assertJsonPath('data.status', 'completed')
        ->assertJsonPath('data.offers.*.price.amount_minor', [10000, 20000, 30000])
        ->assertJsonPath('data.offers.0.price_state', 'live')
        ->assertJsonPath('data.fresh_seconds', 120)
        ->assertJsonPath('data.offers.0.itinerary.duration_minutes', 200)
        ->assertJsonPath('data.suppliers.*.status', ['completed', 'completed'])
        ->assertJsonPath('data.suppliers.*.offers_count', [1, 2]);
});

it('shows the first page of a supplier while the next one is still on its way', function (): void {
    $supplier = new FakeSupplier('one', ['a' => 100], ['b' => 200]);
    useSuppliers($supplier);
    $seen = [];
    $supplier->beforeBatch = function () use (&$seen): void {
        $id = Search::query()->sole()->id;
        $seen[] = $this->getJson("/api/searches/$id")->json('data');
    };

    startSearch();

    expect(array_column($seen, 'status'))->toBe(['running', 'running'])
        ->and(array_map(fn (array $snapshot): int => count($snapshot['offers']), $seen))->toBe([0, 1])
        ->and($seen[1]['version'])->toBeGreaterThan($seen[0]['version']);
});

it('gives every supplier its own queue and plans the end of the search', function (): void {
    Queue::fake();
    useSuppliers(new FakeSupplier('one'), new FakeSupplier('two'));

    startSearch();

    Queue::assertPushedOn('supplier-one', QuerySupplier::class);
    Queue::assertPushedOn('supplier-two', QuerySupplier::class);
    Queue::assertPushed(CloseSearch::class);
});

it('does not close the search too early, although the queue counts in whole seconds', function (): void {
    Queue::fake();
    useSuppliers(new FakeSupplier('silent'));
    $this->travelTo('2027-03-01 10:00:00.900');
    $search = startSearch();
    $job = Queue::pushed(CloseSearch::class)->sole();

    $this->travelTo(CarbonImmutable::createFromTimestamp($job->delay->getTimestamp()));
    app()->call([$job, 'handle']);

    expect($search->refresh()->isRunning())->toBeFalse();
});

it('keeps working when one supplier fails', function (): void {
    $broken = new FakeSupplier('broken', ['a' => 100]);
    $broken->error = SupplierException::unavailable();
    useSuppliers($broken, new FakeSupplier('good', ['b' => 200]));

    $this->postJson('/api/searches', searchInput())
        ->assertJsonPath('data.status', 'completed')
        ->assertJsonPath('data.suppliers.*.status', ['failed', 'completed'])
        ->assertJsonPath('data.suppliers.0.error', 'The supplier answered with an error.')
        // The page that arrived before the error is still useful.
        ->assertJsonCount(2, 'data.offers');
});

it('stops asking a supplier after three failed searches', function (): void {
    $broken = new FakeSupplier('broken');
    $broken->error = SupplierException::timedOut();
    useSuppliers($broken);

    $statuses = array_map(fn (): string => startSearch()->refresh()->runs[0]->status->value, range(1, 4));

    expect($statuses)->toBe(['timed_out', 'timed_out', 'timed_out', 'skipped'])
        ->and($broken->searches)->toBe(3);
});

it('keeps asking a healthy supplier when only our own time runs out', function (): void {
    $supplier = new FakeSupplier('one');
    $supplier->error = SupplierException::outOfTime();
    useSuppliers($supplier);

    $statuses = array_map(fn (): string => startSearch()->refresh()->runs[0]->status->value, range(1, 5));

    expect(array_unique($statuses))->toBe(['timed_out'])->and($supplier->searches)->toBe(5);
});

it('gives the trial call back when it ended without a verdict', function (Throwable $error): void {
    Queue::fake();
    $supplier = new FakeSupplier('one', ['a' => 100]);
    useSuppliers($supplier);
    $breaker = app(CircuitBreaker::class);
    breakCircuit($breaker, 'one');
    $this->travel(45)->seconds();

    $supplier->beforeBatch = fn () => throw $error;
    rescue(fn () => runSupplier(startSearch(), 'one'), report: false);

    expect($breaker->permit('one'))->not->toBeNull();
})->with([[fn () => SupplierException::outOfTime()], [fn () => new LogicException('Bug')]]);

it('leaves no search behind when the suppliers cannot be asked', function (): void {
    useSuppliers(new FakeSupplier('one'));
    Queue::shouldReceive('connection')->andThrow(new RuntimeException('Redis is down'));

    $this->postJson('/api/searches', searchInput())->assertServerError();

    expect(Search::query()->count())->toBe(0);
});

it('can run the same job twice', function (): void {
    Queue::fake();
    $supplier = new FakeSupplier('one', ['a' => 100, 'b' => 200]);
    // The second supplier keeps the search open, so only the finished run can stop the repeated job.
    useSuppliers($supplier, new FakeSupplier('two'));
    $search = startSearch();

    runSupplier($search, 'one');
    $before = $search->refresh()->version;
    runSupplier($search, 'one');

    expect(StoredOffer::query()->count())->toBe(2)
        ->and($supplier->searches)->toBe(1)
        ->and($search->refresh()->version)->toBe($before)
        ->and($search->isRunning())->toBeTrue();
});

it('does not copy offers when a job starts again after an error', function (): void {
    Queue::fake();
    $supplier = new FakeSupplier('one', ['a' => 100], ['b' => 200]);
    useSuppliers($supplier);
    $search = startSearch();
    $supplier->beforeBatch = fn (int $i) => $i === 1 ? throw new LogicException('The job breaks here.') : null;
    rescue(fn () => runSupplier($search, 'one'), report: false);
    $firstId = StoredOffer::query()->sole()->id;

    $supplier->beforeBatch = null;
    $supplier->batches[0]['a'] = 150;
    runSupplier($search, 'one');

    expect($search->refresh()->offers->pluck('amount_minor')->all())->toBe([150, 200])
        ->and($search->offers[0]->id)->toBe($firstId)
        ->and($search->isRunning())->toBeFalse();
});

it('ends the run when our own code breaks', function (): void {
    Queue::fake();
    useSuppliers(new FakeSupplier('one'));
    $search = startSearch();

    (new QuerySupplier($search->id, 'one'))->failed(new LogicException('Bug'));

    expect($search->refresh()->isRunning())->toBeFalse()
        ->and($search->runs[0]->error)->toBe('Something went wrong on our side.');
});

it('ends at the deadline and ignores later answers', function (): void {
    Queue::fake();
    useSuppliers(new FakeSupplier('fast', ['a' => 100]), new FakeSupplier('silent', ['b' => 100]));
    $search = startSearch();
    runSupplier($search, 'fast');

    app()->call([new CloseSearch($search->id), 'handle']);
    expect($search->refresh()->isRunning())->toBeTrue();

    $this->travel(46)->seconds();
    app()->call([new CloseSearch($search->id), 'handle']);

    $added = app(OfferCollector::class)->add($search, 'silent', [FakeSupplier::offer('b', 100)], OfferSource::Live, now()->toImmutable());

    expect($search->refresh()->isRunning())->toBeFalse()
        ->and($search->runs->pluck('status.value')->all())->toBe(['completed', 'timed_out'])
        ->and($added)->toBeFalse()
        ->and($search->offers)->toHaveCount(1)
        // Closing it again changes nothing.
        ->and(app(OfferCollector::class)->closeIfOverdue($search))->toBeFalse();
});

it('ends an overdue search on reload even if the queue is dead', function (): void {
    Queue::fake();
    useSuppliers(new FakeSupplier('one'));
    $search = startSearch();
    $this->travel(46)->seconds();

    $this->getJson("/api/searches/$search->id")->assertOk()->assertJsonPath('data.status', 'completed');
});

it('lets identical searches share one run', function (): void {
    Queue::fake();
    useSuppliers(new FakeSupplier('one'));

    $first = $this->postJson('/api/searches', searchInput())->assertCreated()->json('data.id');
    $second = $this->postJson('/api/searches', searchInput())->assertOk()->json('data.id');
    $this->postJson('/api/searches', searchInput(['adults' => 1]))->assertCreated();

    expect($second)->toBe($first);
    Queue::assertPushedTimes(QuerySupplier::class, 2);
});

it('cannot store two identical running searches', function (): void {
    Queue::fake();
    useSuppliers(new FakeSupplier('one'));
    $copy = startSearch()->replicate();

    expect(fn () => $copy->save())->toThrow(UniqueConstraintViolationException::class);
});

it('does not join a search that is overdue', function (): void {
    Queue::fake();
    useSuppliers(new FakeSupplier('one'));
    $old = startSearch();
    $this->travel(46)->seconds();

    expect(startSearch()->id)->not->toBe($old->id)->and($old->refresh()->isRunning())->toBeFalse();
});

it('tells browsers about every change with a growing version', function (): void {
    Event::fake([SearchUpdated::class]);
    useSuppliers(new FakeSupplier('one', ['a' => 100], ['b' => 200]));

    $search = startSearch()->refresh();

    $versions = Event::dispatched(SearchUpdated::class)->map(fn (array $call): int => $call[0]->version)->all();
    expect($versions)->toBe([2, 3, 4, 5])->and($search->version)->toBe(5);
});

it('drops offers in another currency', function (): void {
    Queue::fake();
    useSuppliers(new FakeSupplier('one'));
    $search = startSearch();

    app(OfferCollector::class)->add($search, 'one', [
        FakeSupplier::offer('a', 100), FakeSupplier::offer('b', 50, 'USD'),
    ], OfferSource::Live, now()->toImmutable());

    expect($search->refresh()->offers->pluck('supplier_offer_id')->all())->toBe(['a']);
});

it('refuses searches that make no sense', function (array $changes, string $field): void {
    $this->postJson('/api/searches', searchInput($changes))->assertUnprocessable()->assertJsonValidationErrors($field);
})->with([
    [['origin' => 'XXX'], 'origin'],
    [['destination' => 'LIS'], 'destination'],
    [['departure_date' => '2020-01-01'], 'departure_date'],
    [['departure_date' => 'soon'], 'departure_date'],
    [['adults' => 0], 'adults'],
]);

it('answers 404 for unknown searches', function (string $id): void {
    $this->getJson("/api/searches/$id")->assertNotFound();
})->with(['0199f0a0-0000-7000-8000-000000000000', 'nonsense']);

it('deletes searches after a day', function (): void {
    useSuppliers(new FakeSupplier('one', ['a' => 100]));
    startSearch();
    $this->travel(25)->hours();
    $this->artisan('model:prune', ['--model' => [Search::class]]);

    expect(Search::query()->count())->toBe(0)->and(StoredOffer::query()->count())->toBe(0);
});
