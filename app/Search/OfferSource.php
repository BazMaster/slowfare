<?php

declare(strict_types=1);

namespace App\Search;

enum OfferSource: string
{
    case Live = 'live';
    case Cache = 'cache';
}
