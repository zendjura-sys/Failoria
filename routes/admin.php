<?php

use App\Http\Middleware\FirebaseAdmin;
use App\Http\Controllers\ReleaseController;
use App\Services\ReleaseCatalog;
use Illuminate\Support\Facades\Route;

Route::view('/', 'welcome', ['page' => 'admin']);

Route::middleware(['throttle:30,1', FirebaseAdmin::class])->group(function () {
    Route::get('/overview', fn (ReleaseCatalog $catalog) => response()->json([
        'release' => $catalog->catalog(),
        'mod' => is_file(public_path('lantern.zip')),
        'wiki' => count(json_decode(file_get_contents(resource_path('js/skills.json')), true, flags: JSON_THROW_ON_ERROR)),
        'site' => config('app.url'),
    ]));
});

Route::middleware(['throttle:400,1', FirebaseAdmin::class])->group(function () {
    Route::put('/releases', [ReleaseController::class, 'settings']);
    Route::post('/releases/{platform}', [ReleaseController::class, 'upload'])
        ->whereIn('platform', array_keys(ReleaseCatalog::FILES));
    Route::delete('/releases/{platform}/{sha}', [ReleaseController::class, 'remove'])
        ->whereIn('platform', array_keys(ReleaseCatalog::FILES))->where('sha', '[a-f0-9]{64}');
});
