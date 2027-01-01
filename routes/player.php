<?php

use App\Http\Controllers\AccountController as Account;
use App\Http\Controllers\CloudSaveController as Saves;
use App\Http\Controllers\GameContentController as Content;
use App\Http\Controllers\ModController as Mods;
use App\Http\Controllers\NewsController as News;
use App\Http\Controllers\SiteController as Site;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

Route::prefix('api/failoria')->middleware('throttle:150,1')->group(function () {
    Route::get('news', [News::class, 'publicIndex']);
    Route::get('news/cover/{file}', [News::class, 'showCover'])->where('file', 'u-[a-f0-9]{16}\.(jpg|png|webp|gif)');
    Route::post('auth/{action}', [Account::class, 'password'])->whereIn('action', ['register', 'login'])->middleware('throttle:12,1,password');
    Route::get('auth/methods', [Account::class, 'methods']);
    Route::post('auth/begin', [Account::class, 'begin'])->middleware('throttle:20,1,begin');
    Route::post('auth/forgot', [Account::class, 'forgot'])->middleware('throttle:5,10,forgot');
    Route::post('auth/reset', [Account::class, 'reset'])->middleware('throttle:10,1,reset');
    Route::post('auth/discord', [Account::class, 'discord']);
    Route::post('auth/callback', [Account::class, 'callback']);
    Route::post('auth/firebase', [Account::class, 'firebase'])->middleware('throttle:15,1,firebase');
    Route::get('me', function (Request $r) {
        $player = Account::player($r);
        $access = app(\App\Services\AdminAccess::class)->resolve((string) $player->id);

        return [
            'name' => $player->name,
            'id' => $player->id,
            'email' => $player->email,
            'login' => $player->login,
            'has_password' => (bool) $player->password,
            'avatar' => $player->avatar,
            'created_at' => substr((string) $player->created_at, 0, 10),
            'marketing_opt_in' => (bool) ($player->marketing_opt_in ?? true),
            'role' => $access['role'],
            'can_admin' => $access['allowed'],
            'discord' => (bool) $player->discord_id,
            'firebase' => (bool) ($player->firebase_uid ?? false),
        ];
    });
    Route::put('profile', [Account::class, 'updateProfile']);
    Route::post('auth/logout', function (Request $r) {
        Account::player($r)->currentAccessToken()->delete();

        return ['ok' => true];
    });
    Route::post('approve', [Account::class, 'approve']);
    Route::get('devices', function (Request $r) {
        $uid = Account::player($r)->id;

        return DB::table('game_devices')
            ->where('user_id', $uid)
            ->where('expires_at', '>', now())
            ->orderByDesc('expires_at')
            ->get(['digest', 'expires_at'])
            ->map(fn ($d) => ['code' => substr($d->digest, 0, 8), 'expires_at' => (string) $d->expires_at])
            ->all();
    });
    Route::delete('devices/{prefix}', function (Request $r, string $prefix) {
        $uid = Account::player($r)->id;
        DB::table('game_devices')->where('user_id', $uid)->where('digest', 'like', $prefix.'%')->delete();

        return ['ok' => true];
    })->where('prefix', '[a-f0-9]{8}');
    Route::delete('devices', function (Request $r) {
        DB::table('game_devices')->where('user_id', Account::player($r)->id)->delete();

        return ['ok' => true];
    });
    Route::post('device/{action}', [Account::class, 'device'])->whereIn('action', ['hello', 'sync', 'logout', 'pack']);

    // G50.8 · Cloud Saves & Conflict Resolution (game client & web account)
    Route::get('device/saves', [Saves::class, 'deviceIndex']);
    Route::get('device/saves/{profile}/{slot}', [Saves::class, 'deviceShow'])
        ->where('profile', '[1-3]')->where('slot', '[a-z0-9_-]{1,32}');
    Route::put('device/saves/{profile}/{slot}', [Saves::class, 'deviceUpsert'])
        ->where('profile', '[1-3]')->where('slot', '[a-z0-9_-]{1,32}');
    Route::get('saves', [Saves::class, 'webIndex']);
    Route::post('saves/backups/{id}/restore', [Saves::class, 'restoreBackup'])->whereNumber('id');

    Route::get('catalog', [Mods::class, 'catalog']);
    Route::get('catalog/{slug}', [Mods::class, 'show'])->where('slug', '[a-z0-9][a-z0-9_-]{0,39}');
    Route::post('catalog', [Mods::class, 'publish'])->middleware('throttle:10,1,publish');
    Route::put('catalog/{slug}/page', [Mods::class, 'updatePage'])->where('slug', '[a-z0-9][a-z0-9_-]{0,39}');
    Route::delete('catalog/{slug}', [Mods::class, 'hide']);
    Route::match(['PUT', 'DELETE'], 'library/{slug}', [Mods::class, 'change']);

    // Сайт v2: відгуки, скарги, автори, голоси, звернення, керування своїм акаунтом.
    Route::get('site', [Site::class, 'bundle']);
    Route::post('hit', [Site::class, 'hit']);
    Route::put('vote/hero', [Site::class, 'voteHero'])->middleware('throttle:30,1,vote');
    Route::put('vote/poll/{id}', [Site::class, 'votePoll'])->whereNumber('id')->middleware('throttle:30,1,vote');
    Route::get('catalog/{slug}/reviews', [Site::class, 'reviews']);
    Route::match(['PUT', 'DELETE'], 'catalog/{slug}/reviews', [Site::class, 'review'])->middleware('throttle:20,1,review');
    Route::post('reports', [Site::class, 'report'])->middleware('throttle:10,1,report');
    Route::get('creators/{id}', [Site::class, 'creator'])->whereNumber('id');
    Route::get('tickets', [Site::class, 'tickets']);
    Route::post('tickets', [Site::class, 'openTicket'])->middleware('throttle:5,10,ticket');
    Route::post('tickets/{id}', [Site::class, 'replyTicket'])->whereNumber('id')->middleware('throttle:10,1,ticket-reply');
    Route::put('account/password', [Site::class, 'changePassword'])->middleware('throttle:6,1,change-password');
    Route::get('account/export', [Site::class, 'exportData'])->middleware('throttle:6,1,export');
    Route::delete('account', [Site::class, 'destroyAccount'])->middleware('throttle:6,1,delete-account');
});

// Оновлення гри. Шлях прописано в застосунку (updates.json), змінювати його не можна.
Route::prefix('game-content')->group(function () {
    Route::get('manifest.bin', [Content::class, 'manifest']);
    Route::get('objects/{sha}', [Content::class, 'object'])->where('sha', '[a-f0-9]{64}');
    Route::post('publish', [Content::class, 'offer'])->middleware('throttle:30,1,content');
    Route::put('publish/objects/{sha}', [Content::class, 'put'])->where('sha', '[a-f0-9]{64}')->middleware('throttle:3000,1,content-files');
});
