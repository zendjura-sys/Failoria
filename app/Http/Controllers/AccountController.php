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

        return $token->tokenable->withAccessToken($token);
    }

    private function session(User $player): array
    {
        $player->tokens()->where('expires_at', '<=', now())->delete();

        return ['token' => $player->createToken('portal', ['portal'], now()->addDay())->plainTextToken];
    }

    public function password(Request $request, string $action): array
    {
        $request->validate(['login' => ['required', 'regex:/^[A-Za-z0-9_-]{3,32}$/D'],
            'password' => ['required', 'string', 'min:10', 'max:72']]);
        abort_if(strlen($request->password) > 72, 422);
        $login = strtolower($request->login);
        $key = 'auth:'.$login;
        abort_if(RateLimiter::tooManyAttempts($key, 10), 429);
        RateLimiter::hit($key, 60);
        if ($action === 'register') {
            $portal = app(\App\Services\PortalSettings::class)->all();
            abort_unless($portal['registration_enabled'], 403);
            $user = new User;
            $user->login = $login;
            $user->name = $request->login;
            $user->password = Hash::make($request->password);
            try {
                $user->save();
            } catch (UniqueConstraintViolationException) {
                abort(409);
            }
        } else {
            $user = User::where('login', $login)->first();
            abort_unless($user?->password && Hash::check($request->password, $user->password), 401);
        }
        RateLimiter::clear($key);

        return $this->session($user);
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
