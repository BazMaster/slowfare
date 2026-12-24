<?php

declare(strict_types=1);

namespace App\Resilience;

/**
 * Permission for one call. The caller hands it back to the circuit breaker together with the result.
 */
final readonly class CallPermit
{
    public function __construct(
        public string $service,
        /** The token the circuit had when the call began. Null until the circuit opens for the first time. */
        public ?string $token,
    ) {}
}
