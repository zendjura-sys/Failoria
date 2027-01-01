<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Throwable;

class AdminAccess
{
    public const CREATOR_UID = 1;

    public const PERMISSIONS = [
        'overview',
        'releases',
        'mods',
        'content',
        'support',
        'users',
        'mail',
        'integrations',
        'settings',
        'deploy',
        'roles',
    ];

    public const ROLES = [
        'creator' => self::PERMISSIONS,
        'admin' => self::PERMISSIONS,
        'developer' => ['overview', 'releases', 'mods', 'deploy'],
        'moderator' => ['overview', 'mods', 'support', 'users'],
        'player' => [],
    ];

    public static function isCreatorAccount(?object $user, string $uid = ''): bool
    {
        if ($uid === (string) self::CREATOR_UID) {
            return true;
        }
        if (! $user) {
            return false;
        }
        if ((int) ($user->id ?? 0) === self::CREATOR_UID) {
            return true;
        }
        if (strtolower((string) ($user->login ?? '')) === 'monsory') {
            return true;
        }

        return ($user->role ?? '') === 'creator';
    }

    /**
     * Resolve role and effective permission list for a verified portal UID.
     *
     * @return array{allowed: bool, role: string, permissions: list<string>, is_creator: bool, name: string}
     */
    public function resolve(string $uid): array
    {
        $allowedConfig = array_values(array_filter(array_map('trim', (array) config('services.admin_ids', []))));
        $inConfig = in_array($uid, $allowedConfig, true);

        $user = null;
        if (ctype_digit($uid)) {
            try {
                if (Schema::hasTable('users')) {
                    $cols = ['id', 'name'];
                    if (Schema::hasColumn('users', 'login')) {
                        $cols[] = 'login';
                    }
                    if (Schema::hasColumn('users', 'role')) {
                        $cols[] = 'role';
                    }
                    foreach (['permissions', 'banned_at'] as $extra) {
                        if (Schema::hasColumn('users', $extra)) {
                            $cols[] = $extra;
                        }
                    }
                    $user = DB::table('users')->where('id', (int) $uid)->first($cols);
                }
            } catch (Throwable) {
                $user = null;
            }
        }

        // UID #1 (Monsory) or explicit creator role always gets full Creator rights,
        // provided the real users table row exists (so unit tests using mocked UIDs remain strict).
        if ($user && self::isCreatorAccount($user, $uid)) {
            return [
                'allowed' => true,
                'role' => 'creator',
                'permissions' => self::PERMISSIONS,
                'is_creator' => true,
                'name' => (string) ($user->name ?? 'Monsory'),
            ];
        }

        $dbRole = (string) ($user->role ?? 'player');
        if (! empty($user->banned_at)) {
            $dbRole = 'player';
            $inConfig = false;
        }
        if (! array_key_exists($dbRole, self::ROLES)) {
            $dbRole = 'player';
        }

        $custom = [];
        if ($user && ! empty($user->permissions)) {
            $decoded = is_array($user->permissions)
                ? $user->permissions
                : json_decode((string) $user->permissions, true);
            if (is_array($decoded)) {
                $custom = array_values(array_intersect(self::PERMISSIONS, array_map('strval', $decoded)));
            }
        }

        if ($dbRole !== 'player') {
            $perms = array_values(array_unique(array_merge(self::ROLES[$dbRole], $custom)));

            return [
                'allowed' => true,
                'role' => $dbRole,
                'permissions' => $perms,
                'is_creator' => $dbRole === 'creator',
                'name' => (string) ($user->name ?? 'UID #'.$uid),
            ];
        }

        if ($inConfig) {
            $role = $uid === (string) self::CREATOR_UID ? 'creator' : 'admin';

            return [
                'allowed' => true,
                'role' => $role,
                'permissions' => self::ROLES[$role],
                'is_creator' => $role === 'creator',
                'name' => (string) ($user->name ?? 'UID #'.$uid),
            ];
        }

        return [
            'allowed' => false,
            'role' => 'player',
            'permissions' => [],
            'is_creator' => false,
            'name' => (string) ($user->name ?? ''),
        ];
    }

    public function can(string $uid, string $permission): bool
    {
        $info = $this->resolve($uid);

        return $info['allowed'] && ($info['is_creator'] || in_array($permission, $info['permissions'], true));
    }

    public function log(string $uid, string $action, ?string $target = null, array $meta = []): void
    {
        try {
            if (! Schema::hasTable('admin_audit_logs')) {
                return;
            }
            $info = $this->resolve($uid);
            DB::table('admin_audit_logs')->insert([
                'user_id' => ctype_digit($uid) ? (int) $uid : null,
                'actor_name' => mb_substr($info['name'] ?: ('UID #'.$uid), 0, 64),
                'action' => mb_substr($action, 0, 64),
                'target' => $target !== null ? mb_substr($target, 0, 120) : null,
                'meta' => $meta !== [] ? json_encode($meta, JSON_UNESCAPED_UNICODE) : null,
                'created_at' => now(),
            ]);
        } catch (Throwable) {
            // Never break primary admin action on audit insert failure.
        }
    }
}
