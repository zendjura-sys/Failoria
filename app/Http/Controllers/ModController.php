<?php

namespace App\Http\Controllers;

use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Process\Process;

class ModController
{
    private static function library($uid)
    {
        return DB::table('mods')->join('mod_library as l', 'mods.slug', '=', 'l.slug')
            ->where('l.user_id', $uid)->orderBy('mods.slug');
    }

    private static function conflicts($a, $b): bool
    {
        return in_array($a->id, $b->conflicts, true) || in_array($b->id, $a->conflicts, true);
    }

    public static function snapshot($uid, $revision): array
    {
        return DB::transaction(function () use ($uid, $revision) {
            $query = self::library($uid);
            $versions = (clone $query)->pluck('version', 'mods.slug');
            $dlc = DB::table('dlc_grants')->where('user_id', $uid)->orderBy('slug')
                ->get(['slug as id', 'digest as hash', 'bytes as size']);
            $rev = hash('sha256', json_encode([$uid, $versions, $dlc], JSON_THROW_ON_ERROR));
            if ($revision === $rev) {
                return ['revision' => $rev];
            }
            $rows = $query->get(['meta', 'story']);
            $meta = $rows->map(fn ($row) => json_decode($row->meta));
            $blocked = [];
            foreach ($meta as $a) {
                foreach ($meta as $b) {
                    if (self::conflicts($a, $b)) {
                        $blocked[$a->id] = true;
                    }
                }
            }
            do {
                $count = count($blocked);
                foreach ($meta as $a) {
                    foreach ($a->requires as $id) {
                        if (! $versions->has($id) || isset($blocked[$id])) {
                            $blocked[$a->id] = true;
                        }
                    }
                }
            } while ($count !== count($blocked));
            $mods = [];
            foreach ($meta as $i => $a) {
                $mods[] = ['id' => $a->id, 'name' => $a->name, 'version' => $a->version,
                    'blocked' => isset($blocked[$a->id]), 'story' => json_decode($rows[$i]->story)];
            }

            return ['revision' => $rev, 'mods' => $mods, 'dlc' => $dlc];
        });
    }

    public const CATEGORIES = ['story', 'ui', 'characters', 'system', 'audio'];

    public const CAPABILITIES = ['ui_theme', 'sprites', 'scenes_audio', 'system_hooks'];

    public const COVERS = ['luntatta', 'guild', 'tavern', 'hall', 'mountains', 'lantern',
        'meadow', 'market', 'capital_gate', 'crater', 'dungeon_core', 'mushroom_hall', 'throne', 'ruins_bridge'];

    private static function defaultPortalMeta(): array
    {
        return [
            'categories' => ['story'],
            'capabilities' => ['scenes_audio'],
            'nsfw' => false,
            'game_version' => '0.22+',
            'engine_version' => '1.0',
            'description' => '',
            'changelog' => '',
            'cover' => 'luntatta',
            'extra_requires' => [],
            'extra_conflicts' => [],
        ];
    }

    private static function hasPortalMeta(): bool
    {
        return \Illuminate\Support\Facades\Schema::hasColumn('mods', 'portal_meta');
    }

    private static function formatMod(object $row, ?int $uid, array $installed, array $counts, array $authors, array $ratings = []): array
    {
        $meta = json_decode($row->meta, true) ?: [];
        $portal = self::defaultPortalMeta();
        if (property_exists($row, 'portal_meta') && $row->portal_meta) {
            $decoded = json_decode($row->portal_meta, true);
            if (is_array($decoded)) {
                $portal = array_merge($portal, $decoded);
            }
        }
        $isAdmin = $uid && in_array((string) $uid, config('services.admin_ids'), true);

        return $meta + [
            'mine' => $row->user_id === $uid,
            'installed' => in_array($row->slug, $installed, true),
            'listed' => (bool) $row->listed,
            'canHide' => $row->user_id === $uid || $isAdmin,
            'canEdit' => $row->user_id === $uid || $isAdmin,
            'author' => $authors[$row->user_id] ?? 'Creator',
            'author_id' => (int) $row->user_id,
            'featured' => (bool) ($row->featured ?? false),
            'rating' => isset($ratings[$row->slug]) ? round((float) $ratings[$row->slug]->avg, 1) : null,
            'reviews' => (int) ($ratings[$row->slug]->n ?? 0),
            'installs' => (int) ($counts[$row->slug] ?? 0),
            'updated_at' => (string) ($row->updated_at ?? ''),
            'portal' => $portal,
        ];
    }

    public function catalog(Request $r): array
    {
        $uid = AccountController::player($r, true)?->id;
        $installed = $uid ? self::library($uid)->pluck('mods.slug')->all() : [];
        $query = DB::table('mods')->where('listed', true);
        if ($uid) {
            $query->orWhere('user_id', $uid)->orWhereIn('slug', $installed);
        }

        return self::formatRows($query, $uid, $installed);
    }

    public static function listBy(int $author, ?int $uid): array
    {
        return self::formatRows(DB::table('mods')->where('user_id', $author)->where('listed', true), $uid,
            $uid ? self::library($uid)->pluck('mods.slug')->all() : []);
    }

    private static function ratings(?string $slug = null): array
    {
        return DB::table('mod_reviews')->where('hidden', false)->when($slug, fn ($q) => $q->where('slug', $slug))
            ->select('slug', DB::raw('AVG(stars) as avg'), DB::raw('COUNT(*) as n'))->groupBy('slug')->get()->keyBy('slug')->all();
    }

    private static function formatRows($query, ?int $uid, array $installed): array
    {
        $cols = ['meta', 'slug', 'listed', 'user_id', 'updated_at', 'featured'];
        if (self::hasPortalMeta()) {
            $cols[] = 'portal_meta';
        }
        $rows = $query->orderByDesc('updated_at')->get($cols);
        $counts = DB::table('mod_library')->select('slug', DB::raw('COUNT(*) as total'))->groupBy('slug')->pluck('total', 'slug')->all();
        $userIds = $rows->pluck('user_id')->unique()->all();
        $authors = $userIds ? DB::table('users')->whereIn('id', $userIds)->pluck('name', 'id')->all() : [];

        $ratings = self::ratings();

        return $rows->map(fn ($m) => self::formatMod($m, $uid, $installed, $counts, $authors, $ratings))->all();
    }

    public function show(Request $r, string $slug): array
    {
        $uid = AccountController::player($r, true)?->id;
        $installed = $uid ? self::library($uid)->pluck('mods.slug')->all() : [];
        $cols = ['meta', 'slug', 'listed', 'user_id', 'updated_at', 'featured'];
        if (self::hasPortalMeta()) {
            $cols[] = 'portal_meta';
        }
        $row = DB::table('mods')->where('slug', $slug)->first($cols);
        $isAdmin = $uid && in_array((string) $uid, config('services.admin_ids'), true);
        abort_unless($row && ($row->listed || $row->user_id === $uid || in_array($slug, $installed, true) || $isAdmin), 404);
        $counts = [$slug => DB::table('mod_library')->where('slug', $slug)->count()];
        $authors = [$row->user_id => DB::table('users')->where('id', $row->user_id)->value('name') ?: 'Creator'];

        return self::formatMod($row, $uid, $installed, $counts, $authors, self::ratings($slug));
    }

    public function updatePage(Request $r, string $slug): array
    {
        $uid = AccountController::player($r)->id;
        $isAdmin = in_array((string) $uid, config('services.admin_ids'), true);
        $row = DB::table('mods')->where('slug', $slug)->first();
        abort_unless($row, 404);
        abort_unless($row->user_id === $uid || $isAdmin, 403);

        $data = $r->validate([
            'categories' => ['sometimes', 'array', 'max:5'],
            'categories.*' => ['string', 'in:'.implode(',', self::CATEGORIES)],
            'capabilities' => ['sometimes', 'array', 'max:4'],
            'capabilities.*' => ['string', 'in:'.implode(',', self::CAPABILITIES)],
            'nsfw' => ['sometimes', 'boolean'],
            'game_version' => ['sometimes', 'string', 'max:32'],
            'engine_version' => ['sometimes', 'string', 'max:32'],
            'description' => ['sometimes', 'nullable', 'string', 'max:4000'],
            'changelog' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'cover' => ['sometimes', 'string', 'in:'.implode(',', self::COVERS)],
            'extra_requires' => ['sometimes', 'array', 'max:16'],
            'extra_requires.*' => ['string', 'max:64'],
            'extra_conflicts' => ['sometimes', 'array', 'max:16'],
            'extra_conflicts.*' => ['string', 'max:64'],
        ]);

        if (self::hasPortalMeta()) {
            $current = $row->portal_meta ? (json_decode($row->portal_meta, true) ?: []) : [];
            $merged = array_merge(self::defaultPortalMeta(), $current, $data);
            DB::table('mods')->where('slug', $slug)->update([
                'portal_meta' => json_encode($merged, JSON_UNESCAPED_UNICODE),
                'updated_at' => now(),
            ]);
        }

        return $this->show($r, $slug);
    }

    public function toggleListing(string $slug): array
    {
        $row = DB::table('mods')->where('slug', $slug)->first(['slug', 'listed']);
        abort_unless($row, 404);
        $next = ! (bool) $row->listed;
        DB::table('mods')->where('slug', $slug)->update(['listed' => $next, 'updated_at' => now()]);

        app(\App\Services\AdminAccess::class)->log((string) request()->attributes->get('portal_uid'), $next ? 'mod.shown' : 'mod.hidden', $slug);

        return ['slug' => $slug, 'listed' => $next];
    }

    public function publish(Request $r): array
    {
        $uid = AccountController::player($r)->id;
        abort_unless($r->header('Content-Type') === 'application/zip', 422);
        $maxMb = max(1, min(256, (int) (app(\App\Services\PortalSettings::class)->all()['mod_max_mb'] ?? 256)));
        $limit = $maxMb * 1024 * 1024;
        abort_if((int) $r->header('Content-Length') > $limit, 413);
        $compiler = config('services.mod_compiler');
        abort_unless($compiler && is_file($compiler), 503);
        $dir = storage_path('app/private/mods');
        \Illuminate\Support\Facades\File::ensureDirectoryExists($dir, 0700);
        $archive = tempnam($dir, 'zip-');
        $pack = tempnam($dir, 'pack-');
        try {
            $out = fopen($archive, 'wb');
            try {
                $size = stream_copy_to_stream($r->getContent(true), $out, $limit + 1);
                abort_if($size === false, 507);
                abort_if($size > $limit, 413);
                abort_if($r->hasHeader('Content-Length') && $size !== (int) $r->header('Content-Length'), 422);
            } finally {
                fclose($out);
            }
            $worker = new Process(['python3', '-IB', $compiler, '--pack', $archive, $pack], null, [], null, 240);
            $worker->run();
            abort_if($worker->getExitCode() === 3, 413);
            abort_unless($worker->isSuccessful(), 422);
            $data = json_decode($worker->getOutput(), true, flags: JSON_THROW_ON_ERROR);

            return $this->saveMod($uid, $data, $pack);
        } finally {
            foreach ([$archive, $pack] as $file) {
                if (is_file($file)) {
                    unlink($file);
                }
            }
        }
    }

    public static function download($uid, Request $r)
    {
        $r->validate(['slug' => 'required|string|max:48', 'hash' => 'required|string|regex:/^[a-f0-9]{64}$/D']);
        if ($r->input('kind') === 'dlc') {
            abort_unless(DB::table('dlc_grants')->where('user_id', $uid)
                ->where('slug', $r->slug)->where('digest', $r->hash)->exists(), 404);

            return response()->file(storage_path('app/private/dlc/'.$r->hash.'.vep'), [
                'Content-Type' => 'application/octet-stream', 'Cache-Control' => 'private, no-store',
            ]);
        }
        $story = self::library($uid)->where('mods.slug', $r->slug)->value('story');
        abort_unless($story && (json_decode($story)->pack->hash ?? null) === $r->hash, 404);

        return response()->file(storage_path('app/private/mods/'.$r->hash), [
            'Content-Type' => 'application/octet-stream', 'Cache-Control' => 'private, no-store',
        ]);
    }

    private function saveMod($uid, array $data, string $pack): array
    {
        $meta = $data['meta'];
        $slug = $meta['id'];
        DB::transaction(function () use ($uid, $meta, $slug, $data, $pack) {
            $prev = DB::table('mods')->where('slug', $slug)->lockForUpdate()->first();
            abort_if($prev && ($prev->user_id !== $uid || ! $prev->listed), 403);
            abort_if($prev && $prev->version >= (int) $meta['version'], 409);
            $values = [
                'user_id' => $uid, 'meta' => json_encode($meta, JSON_UNESCAPED_UNICODE),
                'story' => json_encode($data['story'], JSON_UNESCAPED_UNICODE),
                'version' => (int) $meta['version'], 'created_at' => $prev?->created_at ?? now(), 'updated_at' => now()];
            if ($prev) {
                DB::table('mods')->where('slug', $slug)->where('user_id', $uid)->update($values);
            } else {
                try {
                    DB::table('mods')->insert(['slug' => $slug] + $values);
                } catch (UniqueConstraintViolationException) {
                    abort(409);
                }
            }
            if (isset($data['story']['pack'])) {
                $hash = $data['story']['pack']['hash'];
                $dest = storage_path('app/private/mods/'.$hash);
                if (! is_file($dest)) {
                    abort_unless(rename($pack, $dest), 507);
                }
            }
        }, 3);

        return ['id' => $slug];
    }

    public function hide(Request $r, string $slug): array
    {
        $uid = AccountController::player($r)->id;
        $query = DB::table('mods')->where('slug', $slug);
        if (! in_array((string) $uid, config('services.admin_ids'), true)) {
            $query->where('user_id', $uid);
        }
        abort_unless($query->update(['listed' => false]), 403);

        return ['ok' => true];
    }

    public function change(Request $r, string $slug): array
    {
        $uid = AccountController::player($r)->id;
        DB::transaction(function () use ($r, $uid, $slug) {
            DB::table('users')->where('id', $uid)->lockForUpdate()->first();
            $key = ['slug' => $slug, 'user_id' => $uid];
            if ($r->isMethod('delete')) {
                DB::table('mod_library')->where($key)->delete();

                return;
            }
            $record = DB::table('mods')->where('slug', $slug)->where('listed', true)->lockForUpdate()->first();
            abort_unless($record, 404);
            $mod = json_decode($record->meta);
            $list = self::library($uid)->pluck('meta', 'mods.slug');
            if ($list->has($slug)) {
                return;
            }
            abort_if($list->count() >= 32 || array_diff($mod->requires, $list->keys()->all()), 409);
            foreach ($list as $other) {
                abort_if(self::conflicts($mod,json_decode($other)),409);
            }
            DB::table('mod_library')->insert($key);
        }, 3);

        return ['ok' => true];
    }
}
