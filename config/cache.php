<?php

declare(strict_types=1);

return [
    'default' => env('CACHE_STORE', 'redis'),

    'stores' => [
        // Serializes like Redis does, so tests notice objects that would not survive.
        'array' => ['driver' => 'array', 'serialize' => true],

        'redis' => [
            'driver' => 'redis',
            'connection' => 'cache',
            'lock_connection' => 'default',
        ],
    ],

    'prefix' => env('CACHE_PREFIX', 'slowfare-cache-'),

    // Only plain arrays are cached. No PHP object is ever restored from the cache.
    'serializable_classes' => false,
];
