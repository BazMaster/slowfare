<?php

declare(strict_types=1);

use App\Offers\Offer;
use App\Offers\SearchCriteria;
use App\Resilience\CircuitBreaker;
use App\Resilience\Deadline;
use App\Suppliers\Contracts\SupplierException;
use App\Suppliers\SupplierRegistry;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Fakes\FakeSupplier;
use Tests\TestCase;

pest()->extend(TestCase::class)->in('Unit', 'Contract');
pest()->extend(TestCase::class)->use(RefreshDatabase::class)->in('Feature');

function savedAnswer(string $path): string
{
    return (string) file_get_contents(__DIR__."/Contract/fixtures/$path");
}

/** The search for which the simulator's answers were saved. */
function savedSearch(): SearchCriteria
{
    return new SearchCriteria('LIS', 'BER', '2027-03-14', 2);
}

/**
 * All batches a supplier yields for the saved search.
 *
 * @return list<list<Offer>>
 */
function searchBatches(string $supplier): array
{
    $batches = app(SupplierRegistry::class)->get($supplier)->search(savedSearch(), Deadline::in(10));

    return array_values(is_array($batches) ? $batches : iterator_to_array($batches, false));
}

function supplierError(Closure $call): SupplierException
{
    try {
        $call();
    } catch (SupplierException $e) {
        return $e;
    }

    throw new RuntimeException('Expected a SupplierException.');
}

/** Replaces all configured suppliers. The search code must not notice. */
function useSuppliers(FakeSupplier ...$suppliers): void
{
    $config = [];

    foreach ($suppliers as $supplier) {
        $config[$supplier->key] = [
            'name' => ucfirst($supplier->key), 'class' => "fake.$supplier->key", 'url' => '', 'timeout' => 1, 'workers' => 1,
        ];
        app()->bind("fake.$supplier->key", fn (): FakeSupplier => $supplier);
    }

    config(['suppliers' => $config]);
    app()->forgetInstance(SupplierRegistry::class);
}

/** Three failures in a row: no more calls to this supplier. */
function breakCircuit(CircuitBreaker $breaker, string $supplier): void
{
    for ($i = 0; $i < 3; $i++) {
        $breaker->recordFailure($breaker->permit($supplier) ?? throw new RuntimeException('The circuit is already open.'));
    }
}

/**
 * @param  array<string, mixed>  $changes
 * @return array<string, mixed>
 */
function searchInput(array $changes = []): array
{
    return [
        'origin' => 'LIS',
        'destination' => 'BER',
        'departure_date' => now()->addMonth()->format('Y-m-d'),
        'adults' => 2,
        ...$changes,
    ];
}
