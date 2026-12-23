<?php

declare(strict_types=1);

use App\Suppliers\Alpha\AlphaSupplier;
use App\Suppliers\Bravo\BravoSupplier;
use App\Suppliers\Charlie\CharlieSupplier;

$simulator = env('SIMULATOR_URL', 'http://supplier-sim:8080');

/*
 * To add a supplier, write a class that implements the Supplier interface and add it here.
 *
 * timeout: seconds for one HTTP request, not for the whole search.
 * workers: queue workers reserved for this supplier, so it can never use up the workers of another one.
 */
return [
    'alpha' => [
        'name' => 'Alpha Fares',
        'class' => AlphaSupplier::class,
        'url' => $simulator,
        'timeout' => 10,
        'workers' => 5,
    ],
    'bravo' => [
        'name' => 'Bravo Travel',
        'class' => BravoSupplier::class,
        'url' => $simulator,
        'timeout' => 20,
        'workers' => 5,
    ],
    'charlie' => [
        'name' => 'Charlie Air',
        'class' => CharlieSupplier::class,
        'url' => $simulator,
        'timeout' => 15,
        'workers' => 8,
    ],
];
