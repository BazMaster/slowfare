<?php

declare(strict_types=1);

namespace App\Search;

enum SelectionStatus: string
{
    case Confirmed = 'confirmed';
    case PriceChanged = 'price_changed';
    case Unavailable = 'unavailable';

    /** The supplier did not answer, so nothing is known about the price. */
    case CheckFailed = 'check_failed';
}
