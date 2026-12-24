<?php

declare(strict_types=1);

use App\Models\Search;
use Illuminate\Support\Facades\Schedule;

Schedule::command('model:prune', ['--model' => [Search::class]])->hourly();
