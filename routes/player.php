<?php

use App\Http\Controllers\AccountController as Account;
use App\Http\Controllers\ModController as Mods;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

Route::prefix('api/failoria')->middleware('throttle:150,1')->group(function () {
    Route::post('auth/{action}', [Account::class, 'password'])->whereIn('action', ['register', 'login'])->middleware('throttle:12,1,password');
    Route::post('auth/discord', [Account::class, 'discord']);
    Route::post('auth/callback', [Account::class, 'callback']);
    Route::get('me', function (Request $r) {
        $player = Account::player($r);

        return ['name' => $player->name, 'id' => $player->id, 'discord' => (bool) $player->discord_id];
    });
    Route::post('auth/logout', function (Request $r) {
        Account::player($r)->currentAccessToken()->delete();

        return ['ok' => true];
    });
    Route::post('approve', [Account::class, 'approve']);
    Route::delete('devices', function (Request $r) {
        DB::table('game_devices')->where('user_id', Account::player($r)->id)->delete();

        return ['ok' => true];
    });
    Route::post('device/{action}', [Account::class, 'device'])->whereIn('action', ['hello', 'sync', 'logout', 'pack']);
    Route::get('catalog', [Mods::class, 'catalog']);
    Route::post('catalog', [Mods::class, 'publish'])->middleware('throttle:10,1,publish');
    Route::delete('catalog/{slug}', [Mods::class, 'hide']);
    Route::match(['PUT', 'DELETE'], 'library/{slug}', [Mods::class, 'change']);
});
