<?php

use App\Http\Controllers\ModController;
use App\Http\Controllers\ReleaseController;
use App\Http\Controllers\SettingsController;
use App\Http\Controllers\SiteUpdateController;
use App\Http\Middleware\PortalAdmin;
use App\Services\PortalSettings;
use App\Services\ReleaseCatalog;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Schema;

Route::view('/', 'welcome', ['page' => 'admin']);

Route::middleware(['throttle:30,1', PortalAdmin::class])->group(function () {
    Route::get('/overview', function (ReleaseCatalog $catalog, PortalSettings $portalSettings) {
        $stats = [
            'users' => 0,
            'devices' => 0,
            'mods_active' => 0,
            'mods_hidden' => 0,
            'dlc_grants' => 0,
        ];
        $mods = [];
        if (Schema::hasTable('users')) {
            $stats['users'] = DB::table('users')->count();
        }
        if (Schema::hasTable('game_devices')) {
            $stats['devices'] = DB::table('game_devices')->where('expires_at', '>', now())->count();
        }
        if (Schema::hasTable('dlc_grants')) {
            $stats['dlc_grants'] = DB::table('dlc_grants')->count();
        }
        if (Schema::hasTable('mods')) {
            $stats['mods_active'] = DB::table('mods')->where('listed', true)->count();
            $stats['mods_hidden'] = DB::table('mods')->where('listed', false)->count();
            $counts = Schema::hasTable('mod_library')
                ? DB::table('mod_library')->select('slug', DB::raw('COUNT(*) as total'))->groupBy('slug')->pluck('total', 'slug')->all()
                : [];
            $rows = DB::table('mods')->orderByDesc('updated_at')->limit(50)->get(['slug', 'user_id', 'listed', 'version', 'meta', 'story', 'updated_at']);
            $authors = Schema::hasTable('users') && $rows->isNotEmpty()
                ? DB::table('users')->whereIn('id', $rows->pluck('user_id')->unique()->all())->pluck('name', 'id')->all()
                : [];
            $mods = $rows->map(function ($m) use ($counts, $authors) {
                $meta = json_decode($m->meta, true) ?: [];

                return [
                    'slug' => $m->slug,
                    'name' => $meta['name'] ?? $m->slug,
                    'author' => $authors[$m->user_id] ?? 'UID #'.$m->user_id,
                    'version' => (int) $m->version,
                    'listed' => (bool) $m->listed,
                    'installs' => (int) ($counts[$m->slug] ?? 0),
                    'bytes' => strlen((string) $m->story),
                    'updated_at' => (string) ($m->updated_at ?? ''),
                ];
            })->all();
        }

        return response()->json([
            'release' => $catalog->catalog(),
            'mod' => is_file(public_path('lantern.zip')),
            'wiki' => count(json_decode(file_get_contents(resource_path('js/skills.json')), true, flags: JSON_THROW_ON_ERROR)),
            'site' => config('app.url'),
            'stats' => $stats,
            'mods' => $mods,
            'settings' => $portalSettings->forAdmin(),
        ]);
    });
    Route::get('/settings', [SettingsController::class, 'show']);
    Route::get('/update', [SiteUpdateController::class, 'show']);
});

Route::middleware(['throttle:400,1', PortalAdmin::class])->group(function () {
    Route::get('/update/status', [SiteUpdateController::class, 'status']);
    Route::post('/update', [SiteUpdateController::class, 'trigger']);
    Route::put('/settings', [SettingsController::class, 'update']);
    Route::put('/releases', [ReleaseController::class, 'settings']);
    Route::post('/releases/{platform}', [ReleaseController::class, 'upload'])
        ->whereIn('platform', array_keys(ReleaseCatalog::FILES));
    Route::delete('/releases/{platform}/{sha}', [ReleaseController::class, 'remove'])
        ->whereIn('platform', array_keys(ReleaseCatalog::FILES))->where('sha', '[a-f0-9]{64}');
    Route::post('/mods/{slug}/toggle', [ModController::class, 'toggleListing'])
        ->where('slug', '[a-z0-9][a-z0-9_-]{0,39}');
});
