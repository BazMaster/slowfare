<?php

declare(strict_types=1);

arch('the search does not know individual suppliers')
    ->expect('App\Search')
    ->not->toUse(['App\Suppliers\Alpha', 'App\Suppliers\Bravo', 'App\Suppliers\Charlie', 'App\Demo']);

arch('suppliers do not know the search')
    ->expect('App\Suppliers')
    ->not->toUse(['App\Search', 'App\Models']);

arch('all code uses strict types')
    ->expect('App')
    ->toUseStrictTypes();
