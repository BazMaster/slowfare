<?php

declare(strict_types=1);

namespace App\Search;

enum Freshness
{
    /** Good enough to show without asking the supplier. */
    case Fresh;

    /** Good enough to show while the supplier is asked again. */
    case Stale;

    /** Too old to show at all. */
    case Expired;
}
