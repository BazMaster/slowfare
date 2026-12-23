<?php

declare(strict_types=1);

return [
    // A search never takes longer than this. Suppliers still working then are left behind.
    'deadline_seconds' => 45,

    // Offers in other currencies are dropped: prices without a common currency cannot be compared.
    'currency' => 'EUR',

    'freshness' => [
        // Younger than this: use the cache and do not call the supplier.
        'fresh_seconds' => (int) env('SEARCH_FRESH_SECONDS', 120),
        // Younger than this: show it at once, marked as cached, and refresh it.
        'stale_seconds' => (int) env('SEARCH_STALE_SECONDS', 900),
    ],

    'price_check_seconds' => 5,

    'circuit_breaker' => [
        'failure_threshold' => 3,
        'pause_seconds' => 20,
        'trial_seconds' => 60,
    ],

    'keep_searches_hours' => 24,

    'simulator_url' => env('SIMULATOR_URL', 'http://supplier-sim:8080'),

    // Real airport codes, invented flights. No supplier flies to FAE: it shows the empty result.
    'airports' => [
        'AMS' => 'Amsterdam',
        'ATH' => 'Athens',
        'BER' => 'Berlin',
        'CDG' => 'Paris',
        'CPH' => 'Copenhagen',
        'FAE' => 'Faroe Islands',
        'FCO' => 'Rome',
        'LIS' => 'Lisbon',
        'MAD' => 'Madrid',
        'VIE' => 'Vienna',
        'WAW' => 'Warsaw',
    ],
];
