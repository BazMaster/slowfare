<?php

declare(strict_types=1);

use App\Resilience\Deadline;
use App\Suppliers\SupplierRegistry;
use GuzzleHttp\Exception\NetworkTimeoutException;
use GuzzleHttp\Promise\Create;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;

/*
 * Rules for every supplier in config/suppliers.php, so a new one is tested without new code here.
 */
dataset('suppliers', fn (): array => array_keys(require __DIR__.'/../../config/suppliers.php'));

it('reports server errors after a few attempts', function (string $supplier): void {
    Http::fake(['*' => Http::response('Oops', 500)]);

    expect(supplierError(fn () => searchBatches($supplier))->timedOut)->toBeFalse();
    Http::assertSentCount(3);
})->with('suppliers');

it('reports a timeout and does not repeat the call', function (string $supplier): void {
    Http::fake(fn (Request $request) => Create::rejectionFor(new NetworkTimeoutException('Timed out', $request->toPsrRequest())));

    expect(supplierError(fn () => searchBatches($supplier))->timedOut)->toBeTrue();
    Http::assertSentCount(1);
})->with('suppliers');

it('does not blame the supplier when our own deadline ends the call', function (string $supplier): void {
    Http::fake(fn (Request $request) => Create::rejectionFor(new NetworkTimeoutException('Timed out', $request->toPsrRequest())));
    $registry = app(SupplierRegistry::class);
    $search = fn (int $seconds) => supplierError(fn () => iterator_to_array($registry->get($supplier)->search(savedSearch(), Deadline::in($seconds))));

    expect($search(1)->supplierAtFault)->toBeFalse()
        ->and($search(45)->supplierAtFault)->toBeTrue();
})->with('suppliers');

it('does not call anybody after the deadline', function (string $supplier): void {
    Http::fake();
    $search = app(SupplierRegistry::class)->get($supplier)->search(savedSearch(), Deadline::in(0));

    expect(supplierError(fn () => iterator_to_array($search))->timedOut)->toBeTrue();
    Http::assertNothingSent();
})->with('suppliers');

it('does not start a call that has no chance to finish', function (string $supplier): void {
    $this->freezeTime();
    Http::fake();
    $search = fn (int $milliseconds) => supplierError(fn () => iterator_to_array(
        app(SupplierRegistry::class)->get($supplier)->search(savedSearch(), new Deadline(now()->toImmutable()->addMilliseconds($milliseconds))),
    ));

    expect($search(49)->supplierAtFault)->toBeFalse();
    Http::assertNothingSent();

    $search(50); // The empty fake answer cannot be read, but the call was made.
    Http::assertSentCount(1);
})->with('suppliers');
