<?php

declare(strict_types=1);

use App\Search\Jobs\QuerySupplier;

/*
 * One worker pool per supplier, built from config/suppliers.php. A slow supplier
 * can fill only its own pool, never the workers of another one.
 */
$pool = static fn (string $queue, int $workers): array => [
    'connection' => 'redis',
    'queue' => [$queue],
    'balance' => false,
    'minProcesses' => $workers,
    'maxProcesses' => $workers,
    'maxJobs' => 500,
    'memory' => 128,
    'tries' => 2,
    // No extra pause: an idle worker already waits inside Redis, see block_for in config/queue.php.
    'sleep' => 0,
    // Must stay below retry_after in config/queue.php.
    'timeout' => 60,
];

$pools = ['default' => $pool('default', 1)];

foreach (require __DIR__.'/suppliers.php' as $key => $supplier) {
    $pools["supplier-$key"] = $pool(QuerySupplier::queueFor($key), $supplier['workers']);
}

return [
    'path' => 'horizon',
    'use' => 'default',
    'prefix' => 'slowfare_horizon:',
    'middleware' => ['web'],
    'waits' => ['redis:default' => 60],

    // Minutes to keep job records.
    'trim' => [
        'recent' => 60,
        'pending' => 60,
        'completed' => 60,
        'recent_failed' => 1440,
        'failed' => 1440,
        'monitored' => 1440,
    ],

    'metrics' => ['trim_snapshots' => ['job' => 24, 'queue' => 24]],
    'fast_termination' => false,
    'memory_limit' => 64,
    'defaults' => $pools,
    'environments' => ['*' => []],
];
