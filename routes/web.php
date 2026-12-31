<?php

use App\Http\Controllers\ReleaseController;
use App\Services\ReleaseCatalog;
use Illuminate\Support\Facades\Route;

Route::get('/', fn (ReleaseCatalog $catalog) => view('welcome', [
    'page' => 'home', 'release' => $catalog->catalog(),
]));

Route::get('/mods/create', fn (ReleaseCatalog $catalog) => view('welcome', [
    'page' => 'mod-create', 'release' => $catalog->catalog(),
]));

Route::get('/mods/{slug}', fn (ReleaseCatalog $catalog, string $slug) => view('welcome', [
    'page' => 'mod-detail', 'modSlug' => $slug, 'release' => $catalog->catalog(),
]))->where('slug', '[a-z0-9][a-z0-9_-]{0,39}');

foreach (['mods', 'community', 'wiki', 'docs', 'developers', 'rules', 'privacy', 'terms', 'account'] as $page) {
    Route::get('/'.$page, fn (ReleaseCatalog $catalog) => view('welcome', [
        'page' => $page, 'release' => $catalog->catalog(),
    ]));
}

Route::get('/app', fn (ReleaseCatalog $catalog) => view('welcome', [
    'page' => 'app', 'release' => $catalog->catalog(),
]))->name('app.download');

Route::get('/app/files/{platform}/{sha}', [ReleaseController::class, 'download'])
    ->whereIn('platform', array_keys(ReleaseCatalog::FILES))->where('sha', '[a-f0-9]{64}');

Route::get('/unsubscribe/{token}', [\App\Http\Controllers\AccountController::class, 'unsubscribe'])
    ->where('token', '[A-Za-z0-9]{24,64}');
