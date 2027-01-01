<?php

use App\Http\Controllers\AdminSiteController as Site;
use App\Http\Controllers\AdminUserController;
use App\Http\Controllers\DlcAdminController;
use App\Http\Controllers\GameContentController as Content;
use App\Http\Controllers\MailBroadcastController;
use App\Http\Controllers\ModController;
use App\Http\Controllers\NewsController;
use App\Http\Controllers\ReleaseController;
use App\Http\Controllers\SettingsController;
use App\Http\Controllers\SiteUpdateController;
use App\Http\Middleware\PortalAdmin;
use App\Services\AdminAccess;
use App\Services\PortalSettings;
use App\Services\ReleaseCatalog;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Schema;

Route::view('/', 'welcome', ['page' => 'admin']);

Route::middleware(['throttle:240,1', PortalAdmin::class])->group(function () {
    Route::get('/overview', function (Request $request, ReleaseCatalog $catalog, PortalSettings $portalSettings) {
        $stats = [
            'users' => 0,
            'users_email' => 0,
            'devices' => 0,
            'mods_active' => 0,
            'mods_hidden' => 0,
            'dlc_grants' => 0,
        ];
        $mods = [];
        if (Schema::hasTable('users')) {
            $stats['users'] = DB::table('users')->count();
            $stats['users_email'] = DB::table('users')->whereNotNull('email')->where('email', '!=', '')->count();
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
            $rows = DB::table('mods')->orderByDesc('updated_at')->limit(50)->get(['slug', 'user_id', 'listed', 'version', 'meta', 'story', 'updated_at', 'featured']);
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
                    'featured' => (bool) $m->featured,
                    'bytes' => strlen((string) $m->story),
                    'updated_at' => (string) ($m->updated_at ?? ''),
                ];
            })->all();
        }

        if (! $request->attributes->get('portal_is_creator') && ! in_array('mods', (array) $request->attributes->get('portal_permissions', []), true)) {
            $mods = [];
        }
        $canSettings = (bool) $request->attributes->get('portal_is_creator')
            || in_array('settings', (array) $request->attributes->get('portal_permissions', []), true)
            || in_array('integrations', (array) $request->attributes->get('portal_permissions', []), true)
            || in_array('mail', (array) $request->attributes->get('portal_permissions', []), true);

        return response()->json([
            'release' => $catalog->catalog(),
            'mod' => is_file(public_path('lantern.zip')),
            'wiki' => count(json_decode(file_get_contents(resource_path('js/skills.json')), true, flags: JSON_THROW_ON_ERROR)),
            'site' => config('app.url'),
            'stats' => $stats,
            'mods' => $mods,
            'settings' => $canSettings ? $portalSettings->forAdmin() : null,
            'access' => [
                'uid' => (string) $request->attributes->get('portal_uid', ''),
                'role' => (string) $request->attributes->get('portal_role', 'admin'),
                'is_creator' => (bool) $request->attributes->get('portal_is_creator', false),
                'permissions' => (array) $request->attributes->get('portal_permissions', AdminAccess::PERMISSIONS),
            ],
        ]);
    });

    Route::get('/audit', [AdminUserController::class, 'audit']);
    Route::get('/settings', [SettingsController::class, 'show']);
    Route::get('/system/health', [\App\Http\Controllers\AdminSystemController::class, 'health'])->middleware(PortalAdmin::class.':settings');
    Route::get('/users', [AdminUserController::class, 'index'])->middleware(PortalAdmin::class.':users');
    Route::get('/mail', [MailBroadcastController::class, 'index'])->middleware(PortalAdmin::class.':mail');
    Route::get('/dlc', [DlcAdminController::class, 'index'])->middleware(PortalAdmin::class.':releases');
    Route::get('/news', [NewsController::class, 'adminIndex']);
    Route::get('/content-update', [Content::class, 'show'])->middleware(PortalAdmin::class.':releases');
    Route::get('/update', [SiteUpdateController::class, 'show'])->middleware(PortalAdmin::class.':deploy');
});

Route::middleware(['throttle:400,1', PortalAdmin::class])->group(function () {
    Route::get('/update/status', [SiteUpdateController::class, 'status'])->middleware(PortalAdmin::class.':deploy');
    Route::post('/update', [SiteUpdateController::class, 'trigger'])->middleware(PortalAdmin::class.':deploy');

    Route::put('/settings', [SettingsController::class, 'update']);
    Route::post('/system/cache-clear', [\App\Http\Controllers\AdminSystemController::class, 'clearCache'])->middleware(PortalAdmin::class.':settings');
    Route::post('/system/log-clear', [\App\Http\Controllers\AdminSystemController::class, 'clearLog'])->middleware(PortalAdmin::class.':settings');
    Route::post('/system/queue/retry', [\App\Http\Controllers\AdminSystemController::class, 'retryFailedJobs'])->middleware(PortalAdmin::class.':settings');
    Route::post('/system/queue/flush', [\App\Http\Controllers\AdminSystemController::class, 'flushFailedJobs'])->middleware(PortalAdmin::class.':settings');
    Route::post('/integrations/test', [\App\Http\Controllers\AdminSystemController::class, 'testIntegrations'])->middleware(PortalAdmin::class.':integrations');
    Route::put('/users/{id}/access', [AdminUserController::class, 'updateAccess'])->whereNumber('id')->middleware(PortalAdmin::class.':roles');
    Route::delete('/users/{id}/devices', [AdminUserController::class, 'revokeDevices'])->whereNumber('id')->middleware(PortalAdmin::class.':users');

    Route::post('/mail/test', [MailBroadcastController::class, 'test'])->middleware(PortalAdmin::class.':mail');
    Route::post('/mail/broadcast', [MailBroadcastController::class, 'send'])->middleware(PortalAdmin::class.':mail');

    Route::post('/dlc/grant', [DlcAdminController::class, 'grant'])->middleware(PortalAdmin::class.':releases');
    Route::delete('/dlc/{userId}/{slug}', [DlcAdminController::class, 'revoke'])
        ->whereNumber('userId')->where('slug', '[a-z0-9_-]{1,48}')
        ->middleware(PortalAdmin::class.':releases');

    Route::post('/news/cover', [NewsController::class, 'uploadCover'])->middleware(PortalAdmin::class.':content|mods');
    Route::post('/news', [NewsController::class, 'store'])->middleware(PortalAdmin::class.':content|mods');
    Route::put('/news/{id}', [NewsController::class, 'update'])->whereNumber('id')->middleware(PortalAdmin::class.':content|mods');
    Route::delete('/news/{id}', [NewsController::class, 'destroy'])->whereNumber('id')->middleware(PortalAdmin::class.':content|mods');

    Route::put('/releases', [ReleaseController::class, 'settings'])->middleware(PortalAdmin::class.':releases');
    Route::post('/releases/{platform}', [ReleaseController::class, 'upload'])
        ->whereIn('platform', array_keys(ReleaseCatalog::FILES))
        ->middleware(PortalAdmin::class.':releases');
    Route::delete('/releases/{platform}/{sha}', [ReleaseController::class, 'remove'])
        ->whereIn('platform', array_keys(ReleaseCatalog::FILES))->where('sha', '[a-f0-9]{64}')
        ->middleware(PortalAdmin::class.':releases');

    Route::put('/content-update/key', [Content::class, 'key'])->middleware(PortalAdmin::class.':releases');
    Route::post('/content-update', [Content::class, 'offer'])->middleware(PortalAdmin::class.':releases');
    Route::delete('/content-update', [Content::class, 'stop'])->middleware(PortalAdmin::class.':releases');

    Route::post('/mods/{slug}/toggle', [ModController::class, 'toggleListing'])
        ->where('slug', '[a-z0-9][a-z0-9_-]{0,39}')
        ->middleware(PortalAdmin::class.':mods');

    // Адмінка v2
    $can = fn (string $permission) => PortalAdmin::class.':'.$permission;
    Route::get('/stats', [Site::class, 'stats'])->middleware($can('overview'));
    Route::get('/export/{what}', [Site::class, 'csv'])->whereIn('what', ['users', 'audit', 'stats']);
    Route::get('/users/{id}', [Site::class, 'user'])->whereNumber('id')->middleware($can('users'));
    Route::put('/users/{id}', [Site::class, 'updateUser'])->whereNumber('id')->middleware($can('users'));
    Route::get('/moderation', [Site::class, 'moderation'])->middleware($can('mods'));
    Route::put('/reports/{id}', [Site::class, 'closeReport'])->whereNumber('id')->middleware($can('mods'));
    Route::put('/reviews/{id}', [Site::class, 'hideReview'])->whereNumber('id')->middleware($can('mods'));
    Route::put('/mods/{slug}/feature', [Site::class, 'feature'])->where('slug', '[a-z0-9][a-z0-9_-]{0,39}')->middleware($can('mods'));
    Route::get('/tickets', [Site::class, 'tickets'])->middleware($can('support'));
    Route::put('/tickets/{id}', [Site::class, 'answerTicket'])->whereNumber('id')->middleware($can('support'));
    Route::get('/media', [Site::class, 'media'])->middleware($can('content'));
    Route::delete('/media/{file}', [Site::class, 'deleteMedia'])->middleware($can('content'));
    Route::prefix('content/{type}')->whereIn('type', Site::TYPES)->middleware($can('content'))->group(function () {
        Route::get('/', [Site::class, 'content']);
        Route::post('/', [Site::class, 'saveContent']);
        Route::put('/{id}', [Site::class, 'saveContent'])->whereNumber('id');
        Route::delete('/{id}', [Site::class, 'deleteContent'])->whereNumber('id');
    });
});

// Сотні дрібних файлів одного оновлення: окрема, вища межа.
Route::put('/content-update/objects/{sha}', [Content::class, 'put'])->where('sha', '[a-f0-9]{64}')
    ->middleware(['throttle:3000,1,content-files', PortalAdmin::class.':releases']);
