<?php

namespace App\Http\Controllers;

use App\Services\AdminAccess;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;

class AdminUserController extends Controller
{
    public function __construct(private AdminAccess $access) {}

    public function index(Request $request): array
    {
        $q = trim((string) $request->query('q', ''));
        $roleFilter = trim((string) $request->query('role', ''));

        $cols = ['id', 'name', 'email', 'login', 'discord_id', 'created_at'];
        foreach (['firebase_uid', 'role', 'permissions', 'marketing_opt_in', 'banned_at', 'avatar'] as $extra) {
            if (Schema::hasColumn('users', $extra)) {
                $cols[] = $extra;
            }
        }

        $query = DB::table('users')->orderBy('id');
        if ($q !== '') {
            $like = '%'.$q.'%';
            $query->where(function ($w) use ($like, $q) {
                $w->where('name', 'like', $like)
                    ->orWhere('login', 'like', $like)
                    ->orWhere('email', 'like', $like);
                if (ctype_digit($q)) {
                    $w->orWhere('id', (int) $q);
                }
            });
        }
        if ($roleFilter !== '' && array_key_exists($roleFilter, AdminAccess::ROLES) && Schema::hasColumn('users', 'role')) {
            $query->where('role', $roleFilter);
        }

        $rows = $query->limit(200)->get($cols);
        $ids = $rows->pluck('id')->all();

        $devices = $ids !== [] && Schema::hasTable('game_devices')
            ? DB::table('game_devices')
                ->whereIn('user_id', $ids)
                ->where('expires_at', '>', now())
                ->select('user_id', DB::raw('COUNT(*) as total'))
                ->groupBy('user_id')
                ->pluck('total', 'user_id')
                ->all()
            : [];

        $mods = $ids !== [] && Schema::hasTable('mods')
            ? DB::table('mods')
                ->whereIn('user_id', $ids)
                ->select('user_id', DB::raw('COUNT(*) as total'))
                ->groupBy('user_id')
                ->pluck('total', 'user_id')
                ->all()
            : [];

        $users = $rows->map(function ($u) use ($devices, $mods) {
            $isCreator = AdminAccess::isCreatorAccount($u, (string) $u->id);
            $role = $isCreator ? 'creator' : ((string) ($u->role ?? 'player'));
            $customPerms = [];
            if (! empty($u->permissions)) {
                $decoded = is_array($u->permissions) ? $u->permissions : json_decode((string) $u->permissions, true);
                if (is_array($decoded)) {
                    $customPerms = array_values(array_intersect(AdminAccess::PERMISSIONS, array_map('strval', $decoded)));
                }
            }
            $effective = $isCreator
                ? AdminAccess::PERMISSIONS
                : array_values(array_unique(array_merge(AdminAccess::ROLES[$role] ?? [], $customPerms)));

            return [
                'id' => (int) $u->id,
                'name' => (string) $u->name,
                'login' => $u->login ? (string) $u->login : null,
                'email' => $u->email ? (string) $u->email : null,
                'role' => $role,
                'is_creator' => $isCreator,
                'permissions' => $effective,
                'custom_permissions' => $customPerms,
                'discord' => (bool) ($u->discord_id ?? false),
                'firebase' => (bool) ($u->firebase_uid ?? false),
                'marketing_opt_in' => property_exists($u, 'marketing_opt_in') ? (bool) $u->marketing_opt_in : true,
                'banned' => (bool) ($u->banned_at ?? false),
                'avatar' => $u->avatar ?? null,
                'devices' => (int) ($devices[$u->id] ?? 0),
                'mods' => (int) ($mods[$u->id] ?? 0),
                'created_at' => (string) ($u->created_at ?? ''),
            ];
        })->all();

        return [
            'users' => $users,
            'roles' => AdminAccess::ROLES,
            'permissions' => AdminAccess::PERMISSIONS,
        ];
    }

    public function updateAccess(Request $request, int $id): array
    {
        $actorUid = (string) ($request->attributes->get('portal_uid') ?? '');
        $actorIsCreator = (bool) $request->attributes->get('portal_is_creator', false);

        $target = DB::table('users')->where('id', $id)->first();
        abort_unless($target, 404);

        $data = $request->validate([
            'role' => ['required', 'string', Rule::in(array_keys(AdminAccess::ROLES))],
            'permissions' => ['sometimes', 'array'],
            'permissions.*' => ['string', Rule::in(AdminAccess::PERMISSIONS)],
        ]);

        // UID #1 (Monsory) is permanently protected as Creator and can never be demoted.
        if (AdminAccess::isCreatorAccount($target, (string) $id)) {
            if ($data['role'] !== 'creator') {
                abort(403, 'Права Творця (UID #1 Monsory) неможливо зняти.');
            }
            $data['permissions'] = AdminAccess::PERMISSIONS;
        }

        // Only a Creator can assign/revoke creator or admin roles.
        if (! $actorIsCreator) {
            if (in_array($data['role'], ['creator', 'admin'], true) || in_array($target->role ?? 'player', ['creator', 'admin'], true)) {
                abort(403, 'Призначати або змінювати ролі Творця й Адміністратора може лише Творець.');
            }
        }

        // Prevent non-creator admin from accidentally stripping their own admin access.
        if ($actorUid === (string) $id && $data['role'] === 'player') {
            abort(422, 'Неможливо зняти права доступу із самого себе.');
        }

        $custom = $data['role'] === 'creator'
            ? null
            : ($data['role'] === 'player'
                ? null
                : array_values(array_unique($data['permissions'] ?? [])));

        DB::table('users')->where('id', $id)->update([
            'role' => $data['role'],
            'permissions' => $custom !== null ? json_encode($custom) : null,
            'updated_at' => now(),
        ]);

        $this->access->log($actorUid, 'user.access.updated', "UID #{$id} ({$target->name})", [
            'role' => $data['role'],
            'permissions' => $custom ?? AdminAccess::ROLES[$data['role']],
        ]);

        return [
            'ok' => true,
            'id' => $id,
            'role' => $data['role'],
            'permissions' => $data['role'] === 'creator'
                ? AdminAccess::PERMISSIONS
                : array_values(array_unique(array_merge(AdminAccess::ROLES[$data['role']], $custom ?? []))),
        ];
    }

    public function revokeDevices(Request $request, int $id): array
    {
        $actorUid = (string) ($request->attributes->get('portal_uid') ?? '');
        $count = Schema::hasTable('game_devices')
            ? DB::table('game_devices')->where('user_id', $id)->delete()
            : 0;
        $this->access->log($actorUid, 'user.devices.revoked', "UID #{$id}", ['count' => $count]);

        return ['ok' => true, 'revoked' => $count];
    }

    public function audit(Request $request): array
    {
        $like = fn (string $key) => '%'.addcslashes(mb_substr((string) $request->query($key, ''), 0, 60), '%_\\').'%';
        $rows = DB::table('admin_audit_logs')
            ->when($request->query('q'), fn ($q) => $q->where(fn ($w) => $w->where('target', 'like', $like('q'))->orWhere('actor_name', 'like', $like('q'))))
            ->when($request->query('action'), fn ($q) => $q->where('action', 'like', addcslashes((string) $request->query('action'), '%_\\').'%'))
            ->when((int) $request->query('before'), fn ($q) => $q->where('id', '<', (int) $request->query('before')))
            ->orderByDesc('id')
            ->limit(60)
            ->get(['id', 'user_id', 'actor_name', 'action', 'target', 'meta', 'created_at']);

        return [
            'logs' => $rows->map(fn ($r) => [
                'id' => (int) $r->id,
                'user_id' => $r->user_id ? (int) $r->user_id : null,
                'actor_name' => (string) $r->actor_name,
                'action' => (string) $r->action,
                'target' => $r->target ? (string) $r->target : null,
                'meta' => $r->meta ? json_decode((string) $r->meta, true) : null,
                'created_at' => (string) $r->created_at,
            ])->all(),
        ];
    }
}
