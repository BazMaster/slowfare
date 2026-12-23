<?php

declare(strict_types=1);

use App\Http\Controllers\SearchController;
use App\Http\Controllers\SelectOfferController;
use App\Http\Controllers\SupplierController;
use Illuminate\Support\Facades\Route;

Route::get('/airports', fn (): array => [
    'data' => collect(config()->array('search.airports'))
        ->map(fn (string $city, string $code): array => ['code' => $code, 'city' => $city])
        ->values(),
]);

Route::get('/suppliers', [SupplierController::class, 'index']);
Route::put('/suppliers/{supplier}/mode', [SupplierController::class, 'updateMode']);

Route::post('/searches', [SearchController::class, 'store']);
Route::get('/searches/{search}', [SearchController::class, 'show'])->whereUuid('search');
Route::post('/offers/{offer}/select', SelectOfferController::class)->whereUuid('offer');
