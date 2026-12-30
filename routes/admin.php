<?php

use App\Http\Middleware\FirebaseAdmin;
use Illuminate\Support\Facades\Route;

Route::view('/', 'welcome', ['page' => 'admin']);

Route::middleware(['throttle:30,1', FirebaseAdmin::class])->group(function () {
    Route::get('/overview', fn () => response()->json([
        'android' => str_starts_with((string) config('app.android_url'), 'https://'),
        'mod' => is_file(public_path('lantern.zip')),
        'wiki' => count(json_decode(file_get_contents(resource_path('js/skills.json')), true, flags: JSON_THROW_ON_ERROR)),
        'site' => config('app.url'),
    ]));
});
