<?php

declare(strict_types=1);

namespace App\Search;

enum SearchStatus: string
{
    case Running = 'running';
    case Completed = 'completed';
}
