<?php

declare(strict_types=1);

use App\Resilience\CallPermit;
use App\Resilience\CircuitBreaker;
use App\Resilience\CircuitState;

// Settings: 3 failures in a row, pause of 45 seconds, 60 seconds for a trial call.

function failTimes(CircuitBreaker $breaker, int $times): void
{
    for ($i = 0; $i < $times; $i++) {
        $breaker->recordFailure(permit($breaker));
    }
}

function permit(CircuitBreaker $breaker): CallPermit
{
    return $breaker->permit('slow') ?? throw new RuntimeException('Expected a permit.');
}

beforeEach(function (): void {
    $this->freezeSecond();
    $this->breaker = app(CircuitBreaker::class);
});

it('allows calls until there are three failures in a row', function (): void {
    failTimes($this->breaker, 2);
    expect($this->breaker->permit('slow'))->not->toBeNull();

    failTimes($this->breaker, 1);
    expect($this->breaker->permit('slow'))->toBeNull()
        ->and($this->breaker->state('slow'))->toBe(CircuitState::Open)
        ->and($this->breaker->retryAt('slow')?->getTimestamp())->toBe(now()->addSeconds(45)->getTimestamp());
});

it('forgets failures after a success', function (): void {
    failTimes($this->breaker, 2);
    $this->breaker->recordSuccess(permit($this->breaker));
    failTimes($this->breaker, 2);

    expect($this->breaker->permit('slow'))->not->toBeNull();
});

it('keeps suppliers apart', function (): void {
    failTimes($this->breaker, 3);

    expect($this->breaker->permit('other'))->not->toBeNull();
});

it('lets exactly one trial call through after the pause', function (): void {
    failTimes($this->breaker, 3);
    $this->travel(45)->seconds();

    expect($this->breaker->state('slow'))->toBe(CircuitState::HalfOpen)
        ->and($this->breaker->permit('slow'))->not->toBeNull()
        ->and($this->breaker->permit('slow'))->toBeNull();
});

it('closes after a good trial and opens again after a bad one', function (): void {
    failTimes($this->breaker, 3);
    $this->travel(45)->seconds();
    $this->breaker->recordFailure(permit($this->breaker));
    expect($this->breaker->state('slow'))->toBe(CircuitState::Open);

    $this->travel(45)->seconds();
    $this->breaker->recordSuccess(permit($this->breaker));
    expect($this->breaker->state('slow'))->toBe(CircuitState::Closed)
        ->and($this->breaker->permit('slow'))->not->toBeNull();
});

it('allows another trial if the first one never reports back', function (): void {
    failTimes($this->breaker, 3);
    $this->travel(45)->seconds();
    permit($this->breaker);
    $this->travel(60)->seconds();

    expect($this->breaker->permit('slow'))->not->toBeNull();
});

it('ignores a call from before the pause during the pause', function (): void {
    $late = permit($this->breaker);
    failTimes($this->breaker, 3);

    $this->breaker->recordSuccess($late);

    expect($this->breaker->state('slow'))->toBe(CircuitState::Open);
});

it('ignores a call from before the pause while a trial is running', function (string $lateResult): void {
    $late = permit($this->breaker);
    failTimes($this->breaker, 3);
    $this->travel(45)->seconds();
    $trial = permit($this->breaker);

    $this->breaker->{$lateResult}($late);
    expect($this->breaker->state('slow'))->toBe(CircuitState::HalfOpen)
        ->and($this->breaker->permit('slow'))->toBeNull();

    $this->breaker->recordSuccess($trial);
    expect($this->breaker->state('slow'))->toBe(CircuitState::Closed);
})->with(['recordSuccess', 'recordFailure', 'recordNothing']);

it('ignores a call from before the pause after the circuit has closed again', function (): void {
    $late = permit($this->breaker);
    failTimes($this->breaker, 3);
    $this->travel(45)->seconds();
    $this->breaker->recordSuccess(permit($this->breaker));

    failTimes($this->breaker, 2);
    $this->breaker->recordFailure($late);

    expect($this->breaker->state('slow'))->toBe(CircuitState::Closed);
});

it('ignores a trial that was replaced by a newer one', function (): void {
    failTimes($this->breaker, 3);
    $this->travel(45)->seconds();
    $lost = permit($this->breaker);
    $this->travel(60)->seconds();
    permit($this->breaker);

    $this->breaker->recordSuccess($lost);

    expect($this->breaker->state('slow'))->toBe(CircuitState::HalfOpen)
        ->and($this->breaker->permit('slow'))->toBeNull();
});
