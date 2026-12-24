<?php

declare(strict_types=1);

use App\Resilience\CircuitBreaker;
use App\Resilience\CircuitState;

// Settings: 3 failures in a row, pause of 45 seconds, 60 seconds for a trial call.

function failTimes(CircuitBreaker $breaker, int $times): void
{
    for ($i = 0; $i < $times; $i++) {
        $breaker->recordFailure('slow');
    }
}

beforeEach(function (): void {
    $this->freezeSecond();
    $this->breaker = app(CircuitBreaker::class);
});

it('allows calls until there are three failures in a row', function (): void {
    failTimes($this->breaker, 2);
    expect($this->breaker->allows('slow'))->toBeTrue();

    failTimes($this->breaker, 1);
    expect($this->breaker->allows('slow'))->toBeFalse()
        ->and($this->breaker->state('slow'))->toBe(CircuitState::Open)
        ->and($this->breaker->retryAt('slow')?->getTimestamp())->toBe(now()->addSeconds(45)->getTimestamp());
});

it('forgets failures after a success', function (): void {
    failTimes($this->breaker, 2);
    $this->breaker->recordSuccess('slow');
    failTimes($this->breaker, 2);

    expect($this->breaker->allows('slow'))->toBeTrue();
});

it('keeps suppliers apart', function (): void {
    failTimes($this->breaker, 3);

    expect($this->breaker->allows('other'))->toBeTrue();
});

it('lets exactly one trial call through after the pause', function (): void {
    failTimes($this->breaker, 3);
    $this->travel(45)->seconds();

    expect($this->breaker->state('slow'))->toBe(CircuitState::HalfOpen)
        ->and($this->breaker->allows('slow'))->toBeTrue()
        ->and($this->breaker->allows('slow'))->toBeFalse();
});

it('closes after a good trial and opens again after a bad one', function (): void {
    failTimes($this->breaker, 3);
    $this->travel(45)->seconds();
    $this->breaker->allows('slow');
    $this->breaker->recordFailure('slow');
    expect($this->breaker->state('slow'))->toBe(CircuitState::Open);

    $this->travel(45)->seconds();
    $this->breaker->allows('slow');
    $this->breaker->recordSuccess('slow');
    expect($this->breaker->state('slow'))->toBe(CircuitState::Closed)
        ->and($this->breaker->allows('slow'))->toBeTrue();
});

it('allows another trial if the first one never reports back', function (): void {
    failTimes($this->breaker, 3);
    $this->travel(45)->seconds();
    $this->breaker->allows('slow');
    $this->travel(60)->seconds();

    expect($this->breaker->allows('slow'))->toBeTrue();
});
