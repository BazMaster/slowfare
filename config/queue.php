<?php

declare(strict_types=1);

return [
    'default' => env('QUEUE_CONNECTION', 'redis'),

    'connections' => [
        'sync' => ['driver' => 'sync'],

        'redis' => [
            'driver' => 'redis',
            'connection' => 'default',
            'queue' => 'default',
            // Must stay above the timeout of every job, or a job that is still running starts twice.
            'retry_after' => 90,
            // Wait inside Redis for the next job. Polling would add up to 3 seconds to every search.
            'block_for' => 2,
            'after_commit' => true,
        ],
    ],

    'failed' => [
        'driver' => 'database-uuids',
        'database' => env('DB_CONNECTION', 'pgsql'),
        'table' => 'failed_jobs',
    ],
];
