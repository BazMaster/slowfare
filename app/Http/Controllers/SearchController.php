<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\Requests\StartSearchRequest;
use App\Http\Resources\SearchSnapshot;
use App\Models\Search;
use App\Search\OfferCollector;
use App\Search\StartSearch;
use Illuminate\Http\JsonResponse;

final readonly class SearchController
{
    public function store(StartSearchRequest $request, StartSearch $startSearch): JsonResponse
    {
        $search = $startSearch($request->criteria(), $request->boolean('skip_cache'));

        return SearchSnapshot::make($search->refresh())
            ->response()
            ->setStatusCode($search->wasRecentlyCreated ? 201 : 200);
    }

    public function show(Search $search, OfferCollector $collector): SearchSnapshot
    {
        // Normally a queued job does this. If the queue is down, a reload still ends the search.
        if ($search->isRunning() && $search->deadline()->hasPassed() && $collector->closeIfOverdue($search)) {
            $search->refresh();
        }

        return SearchSnapshot::make($search);
    }
}
