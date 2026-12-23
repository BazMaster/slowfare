<?php

declare(strict_types=1);

namespace App\Search;

/**
 * Where one supplier is within one search.
 */
enum RunStatus: string
{
    case Pending = 'pending';
    case Running = 'running';
    case Completed = 'completed';
    case Failed = 'failed';
    case TimedOut = 'timed_out';

    /** The circuit breaker did not allow a call. */
    case Skipped = 'skipped';

    /** @return list<self> */
    public static function unfinished(): array
    {
        return [self::Pending, self::Running];
    }
}
