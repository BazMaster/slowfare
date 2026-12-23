<?php

declare(strict_types=1);

namespace App\Resilience;

enum CircuitState: string
{
    /** Calls go through. */
    case Closed = 'closed';

    /** Too many failures: no calls until the pause is over. */
    case Open = 'open';

    /** The pause is over: one trial call decides what happens next. */
    case HalfOpen = 'half_open';
}
