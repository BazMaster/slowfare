<?php

declare(strict_types=1);

use App\Resilience\CircuitBreaker;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;

it('lists suppliers with mode and circuit', function (): void {
    Http::fake(['*/control/suppliers' => Http::response(['alpha' => ['mode' => 'down'], 'bravo' => ['mode' => 'normal']])]);
    $breaker = app(CircuitBreaker::class);
    collect(range(1, 3))->each(fn () => $breaker->recordFailure('alpha'));

    $this->getJson('/api/suppliers')->assertOk()
        ->assertJsonPath('data.*.key', ['alpha', 'bravo', 'charlie'])
        ->assertJsonPath('data.*.mode', ['down', 'normal', 'unknown'])
        ->assertJsonPath('data.*.circuit.state', ['open', 'closed', 'closed']);
});

it('still lists suppliers when the simulator is gone', function (): void {
    Http::fake(['*' => Http::failedConnection()]);

    $this->getJson('/api/suppliers')->assertOk()->assertJsonPath('data.0.mode', 'unknown');
    $this->putJson('/api/suppliers/alpha/mode', ['mode' => 'down'])->assertServiceUnavailable();
});

it('breaks a supplier', function (): void {
    Http::fake(['*' => Http::response(['mode' => 'down'])]);

    $this->putJson('/api/suppliers/alpha/mode', ['mode' => 'down'])->assertOk()->assertJsonPath('data.mode', 'down');

    Http::assertSent(fn (Request $request): bool => $request->method() === 'PUT'
        && str_ends_with($request->url(), '/control/suppliers/alpha')
        && $request->data() === ['mode' => 'down']);
});

it('does not let other websites call the API', function (): void {
    $this->options('/api/suppliers/alpha/mode', headers: [
        'Origin' => 'http://other.example', 'Access-Control-Request-Method' => 'PUT',
    ])->assertHeaderMissing('Access-Control-Allow-Origin');
});

it('refuses unknown suppliers and modes', function (): void {
    $this->putJson('/api/suppliers/delta/mode', ['mode' => 'down'])->assertNotFound();
    $this->putJson('/api/suppliers/alpha/mode', ['mode' => 'explode'])->assertUnprocessable();
});
