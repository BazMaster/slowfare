<?php

declare(strict_types=1);

namespace App\Demo;

enum SupplierMode: string
{
    case Normal = 'normal';

    /** Answers with errors. */
    case Down = 'down';

    /** Never answers. */
    case Hang = 'hang';
}
