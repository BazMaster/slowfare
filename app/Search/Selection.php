<?php

declare(strict_types=1);

namespace App\Search;

use App\Models\StoredOffer;
use App\Offers\Money;

final readonly class Selection
{
    public function __construct(
        public SelectionStatus $status,
        public StoredOffer $offer,
        public ?Money $previousPrice = null,
    ) {}
}
