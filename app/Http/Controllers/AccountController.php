<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Laravel\Sanctum\PersonalAccessToken;

class AccountController
{
    public static function player(Request $request, bool $optional = false): ?User
    {
        if ($optional && ! $request->bearerToken()) {
            return null;
        }
        $token = PersonalAccessToken::findToken($request->bearerToken() ?? '');
        abort_unless($token && $token->can('portal') && $token->expires_at?->isFuture() &&
            $token->tokenable instanceof User, 401);

        // Заблокований гравець бачить причину замість загальної помилки.
        abort_if($token->tokenable->banned_at !== null, 403, 'banned');

        return $token->tokenable->withAccessToken($token);
    }

    private function session(User $player): array
    {
        $player->tokens()->where('expires_at', '<=', now())->delete();

        return ['token' => $player->createToken('portal', ['portal'], now()->addDay())->plainTextToken];
    }

    public function password(Request $request, string $action): array
    {
        $request->validate([
            'login' => ['required', 'regex:/^[A-Za-z0-9_-]{3,32}$/D'],
            'password' => ['required', 'string', 'min:10', 'max:72'],
            'name' => ['sometimes', 'nullable', 'string', 'min:2', 'max:32'],
            'email' => ['sometimes', 'nullable', 'email', 'max:160'],
            'marketing_opt_in' => ['sometimes', 'boolean'],
        ]);
        abort_if(strlen($request->password) > 72, 422);
        $login = strtolower($request->login);
        $key = 'auth:'.$login;
        abort_if(RateLimiter::tooManyAttempts($key, 10), 429);
        RateLimiter::hit($key, 60);
        if ($action === 'register') {
            $portal = app(\App\Services\PortalSettings::class)->all();
            abort_unless($portal['registration_enabled'], 403);
            // Цей логін дає права Творця, тож вільним він буває лише на порожньому сайті.
            abort_if($login === 'monsory' && User::query()->exists(), 409);
            $user = new User;
            $user->login = $login;
            $user->name = trim((string) $request->input('name')) ?: $request->login;
            $email = trim((string) $request->input('email', ''));
            if ($email !== '') {
                $user->email = strtolower($email);
            }
            if (\Illuminate\Support\Facades\Schema::hasColumn('users', 'marketing_opt_in')) {
                $user->marketing_opt_in = $request->has('marketing_opt_in') ? (bool) $request->boolean('marketing_opt_in') : true;
            }
            if (\Illuminate\Support\Facades\Schema::hasColumn('users', 'unsubscribe_token')) {
                $user->unsubscribe_token = Str::random(48);
            }
            $user->password = Hash::make($request->password);
            try {
                $user->save();
            } catch (UniqueConstraintViolationException) {
                abort(409);
            }
        } else {
            $user = User::where('login', $login)->first();
            abort_unless($user?->password && Hash::check($request->password, $user->password), 401);
            abort_if($user->banned_at !== null, 403, 'banned');
        }
        RateLimiter::clear($key);

        return $this->session($user);
    }

    public function updateProfile(Request $request): array
    {
        $player = self::player($request);
        $data = $request->validate([
            'name' => ['sometimes', 'string', 'min:2', 'max:32'],
            'email' => ['sometimes', 'nullable', 'email', 'max:160'],
            'marketing_opt_in' => ['sometimes', 'boolean'],
            'avatar' => ['sometimes', 'nullable', 'regex:#^[a-z_]{2,20}/[a-z]{2,16}$#D'],
        ]);

        if (array_key_exists('avatar', $data)) {
            abort_if($data['avatar'] && ! is_file(public_path('art/w/cast/'.$data['avatar'].'.webp')), 422);
            $player->avatar = $data['avatar'];
        }
        if (array_key_exists('name', $data)) {
            $player->name = trim($data['name']);
        }
        if (array_key_exists('email', $data)) {
            $email = trim((string) ($data['email'] ?? ''));
            $player->email = $email !== '' ? strtolower($email) : null;
        }
        if (array_key_exists('marketing_opt_in', $data) && \Illuminate\Support\Facades\Schema::hasColumn('users', 'marketing_opt_in')) {
            $player->marketing_opt_in = (bool) $data['marketing_opt_in'];
        }
        if (\Illuminate\Support\Facades\Schema::hasColumn('users', 'unsubscribe_token') && empty($player->unsubscribe_token)) {
            $player->unsubscribe_token = Str::random(48);
        }

        try {
            $player->save();
        } catch (UniqueConstraintViolationException) {
            abort(409);
        }

        return [
            'id' => $player->id,
            'name' => $player->name,
            'email' => $player->email,
            'marketing_opt_in' => (bool) ($player->marketing_opt_in ?? true),
        ];
    }

    public function unsubscribe(string $token)
    {
        $found = false;
        if (\Illuminate\Support\Facades\Schema::hasColumn('users', 'unsubscribe_token')) {
            $updated = DB::table('users')
                ->where('unsubscribe_token', $token)
                ->update(['marketing_opt_in' => false, 'updated_at' => now()]);
            $found = $updated > 0;
        }
        $title = $found ? 'Ви відписалися від розсилки Failoria' : 'Посилання недійсне або вже використано';
        $siteUrl = rtrim((string) config('app.url', 'https://failoria.sbs'), '/');

        return response(
            '<!doctype html><html lang="uk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            .'<title>Failoria</title></head><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0E1022;color:#F3F2EC;font-family:sans-serif;padding:24px;">'
            .'<div style="max-width:460px;background:#171933;border:1px solid rgba(217,184,108,0.35);border-radius:12px;padding:28px;text-align:center;">'
            .'<div style="color:#56CCF2;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;margin-bottom:8px;">FAILORIA ◆ EMAIL</div>'
            .'<h1 style="margin:0 0 12px;font-size:20px;color:#D9B86C;">'.e($title).'</h1>'
            .'<p style="color:#9A9BB8;font-size:14px;line-height:1.6;">Ви завжди можете змінити налаштування сповіщень у своєму профілі на порталі.</p>'
            .'<a href="'.e($siteUrl).'/account" style="display:inline-block;margin-top:14px;padding:10px 18px;border-radius:8px;background:#D9B86C;color:#0E1022;font-weight:700;text-decoration:none;">Перейти на failoria.sbs</a>'
            .'</div></body></html>',
            200,
            ['Content-Type' => 'text/html; charset=UTF-8'],
        );
    }

    public function discord(Request $r): array
    {
        $portal = app(\App\Services\PortalSettings::class)->all();
        abort_unless($portal['discord_enabled'], 503);
        $config = config('services.discord');
        abort_unless($config['client_id'] && $config['client_secret'], 503);
        $state = Str::random(64);
        Cache::put('discord:'.$state, self::player($r, true)?->id ?? 0, 300);

        return ['state' => $state, 'url' => 'https://discord.com/oauth2/authorize?'.http_build_query([
            'client_id' => $config['client_id'], 'redirect_uri' => $config['redirect_uri'],
            'response_type' => 'code', 'scope' => 'identify', 'state' => $state])];
    }

    public function callback(Request $r): array
    {
        $r->validate(['state' => 'required|alpha_num:ascii|size:64', 'code' => 'required|string|max:512']);
        $uid = Cache::pull('discord:'.$r->state);
        abort_if($uid === null || ($uid && self::player($r)->id !== $uid), 401);
        $config = config('services.discord');
        $token = Http::asForm()->timeout(8)->post('https://discord.com/api/oauth2/token',
            $config + ['grant_type' => 'authorization_code', 'code' => $r->code]);
        abort_unless($token->successful() && $token->json('access_token'), 401);
        $me = Http::withToken($token->json('access_token'))->timeout(8)->get('https://discord.com/api/users/@me');
        $id = $me->json('id');
        abort_unless($me->successful() && is_string($id) && preg_match('/^[0-9]{15,22}$/D', $id), 401);
        try {
            if ($uid) {
                $user = User::findOrFail($uid);
                abort_if($user->discord_id && $user->discord_id !== $id, 409);
                $user->discord_id = $id;
                $user->save();

                return ['linked' => true];
            }
            $user = User::where('discord_id', $id)->first();
            if (! $user) {
                $user = new User;
                $user->name = mb_substr($me->json('global_name') ?: $me->json('username'), 0, 32);
                $user->discord_id = $id;
                $user->save();
            }
        } catch (UniqueConstraintViolationException) {
            abort(409);
        }

        return $this->session($user);
    }

    public function firebase(Request $r, \App\Services\FirebaseVerifier $verifier): array
    {
        $r->validate(['id_token' => ['required', 'string', 'max:4096']]);
        $portal = app(\App\Services\PortalSettings::class)->all();
        abort_unless($portal['firebase_auth_enabled'] && config('services.firebase.project_id'), 503);
        $claims = $verifier->verify($r->input('id_token'));
        abort_unless($claims && ! empty($claims['uid']), 401);
        $fbUid = $claims['uid'];
        $current = self::player($r, true);

        try {
            if ($current) {
                abort_if($current->firebase_uid && $current->firebase_uid !== $fbUid, 409);
                $current->firebase_uid = $fbUid;
                $current->save();

                return ['linked' => true];
            }

            $user = User::where('firebase_uid', $fbUid)->first();
            if (! $user) {
                $user = new User;
                $fallbackName = $claims['name']
                    ?: ($claims['email'] ? strstr($claims['email'], '@', true) : 'Player_'.substr($fbUid, 0, 6));
                $user->name = mb_substr($fallbackName ?: 'Player', 0, 32);
                $user->email = $claims['email'];
                $user->firebase_uid = $fbUid;
                $user->save();
            }
        } catch (UniqueConstraintViolationException) {
            abort(409);
        }

        return $this->session($user);
    }

    public function approve(Request $r): array
    {
        $player = self::player($r);
        $r->validate(['key' => ['required', 'regex:/^[a-f0-9]{64}$/D']]);
        DB::table('game_devices')->where('expires_at', '<=', now())->delete();
        abort_unless(DB::table('game_devices')->insertOrIgnore(['digest' => $r->key, 'user_id' => $player->id,
            'expires_at' => now()->addDays(30)]), 409);

        return ['ok' => true];
    }

    public function device(Request $r, string $action)
    {
        $key = hash('sha256', $r->bearerToken() ?? '');
        $device = DB::table('game_devices')->where('digest', $key)->where('expires_at', '>', now());
        $uid = $device->value('user_id');
        abort_unless($uid, 401);
        abort_if(User::whereKey($uid)->whereNotNull('banned_at')->exists(), 403);
        if ($action === 'pack') {
            return ModController::download($uid, $r);
        }
        if ($action === 'logout') {
            $device->delete();

            return ['ok' => true];
        }
        if ($action === 'hello') {
            $first = User::whereKey($uid)->whereNull('welcomed_at')->update(['welcomed_at' => now()]);

            return ['first' => (bool) $first, 'name' => User::findOrFail($uid)->name];
        }

        return response()->json(ModController::snapshot($uid,$r->input('revision')),200,['Cache-Control' => 'private, no-store'],JSON_UNESCAPED_UNICODE);
    }
}
