<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Route;

// The page is a built React application. Its URL keeps the search id: /?search=...
Route::get('/', fn () => response()->file(resource_path('spa/index.html'), ['Cache-Control' => 'no-cache']));
