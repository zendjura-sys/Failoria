<?php

use App\Http\Controllers\ReleaseController;
use App\Services\ReleaseCatalog;
use Illuminate\Support\Facades\Route;

Route::view('/', 'welcome', ['page' => 'home']);

foreach (['mods', 'community', 'wiki', 'docs', 'developers', 'rules', 'privacy', 'terms', 'account'] as $page) {
    Route::view('/'.$page, 'welcome', ['page' => $page]);
}

Route::get('/app', fn (ReleaseCatalog $catalog) => view('welcome', [
    'page' => 'app', 'release' => $catalog->catalog(),
]))->name('app.download');

Route::get('/app/files/{platform}/{sha}', [ReleaseController::class, 'download'])
    ->whereIn('platform', array_keys(ReleaseCatalog::FILES))->where('sha', '[a-f0-9]{64}');
