<?php

namespace App\Http\Controllers;

use App\Services\AdminAccess;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Schema;

/**
 * G50.10 · Керування приватними DLC-пакетами (VEP1 / VEA) та правами доступу (dlc_grants) з адмін-панелі.
 */
class DlcAdminController extends Controller
{
    public function __construct(private AdminAccess $access) {}

    private function dir(): string
    {
        return storage_path('app/private/dlc');
    }

    public function index(): array
    {
        $dir = $this->dir();
        $packages = [];
        if (is_dir($dir)) {
            foreach (glob($dir.'/*.vea') ?: [] as $metaPath) {
                $meta = json_decode((string) @file_get_contents($metaPath), true);
                if (! is_array($meta) || ($meta['format'] ?? null) !== 'Valkyrie DLC') {
                    continue;
                }
                $slug = (string) ($meta['id'] ?? basename($metaPath, '.vea'));
                $pkgFile = $dir.'/'.($meta['package'] ?? ($slug.'.vep'));
                $valid = is_file($pkgFile)
                    && filesize($pkgFile) <= 256 * 1024 * 1024
                    && @file_get_contents($pkgFile, false, null, 0, 4) === 'VEP1';
                $packages[] = [
                    'slug' => $slug,
                    'version' => (int) ($meta['version'] ?? 1),
                    'game' => (string) ($meta['game'] ?? 'failoria'),
                    'package' => basename($pkgFile),
                    'bytes' => is_file($pkgFile) ? (int) filesize($pkgFile) : 0,
                    'valid' => $valid,
                ];
            }
        }

        $grants = [];
        if (Schema::hasTable('dlc_grants')) {
            $rows = DB::table('dlc_grants')->orderBy('slug')->orderBy('user_id')->limit(200)->get();
            $uids = $rows->pluck('user_id')->unique()->all();
            $users = $uids !== [] && Schema::hasTable('users')
                ? DB::table('users')->whereIn('id', $uids)->get(['id', 'name', 'login', 'email'])->keyBy('id')
                : collect();

            $grants = $rows->map(function ($g) use ($users) {
                $u = $users->get($g->user_id);

                return [
                    'user_id' => (int) $g->user_id,
                    'user_name' => $u ? (string) $u->name : 'UID #'.$g->user_id,
                    'user_login' => $u && $u->login ? (string) $u->login : null,
                    'slug' => (string) $g->slug,
                    'digest' => (string) $g->digest,
                    'bytes' => (int) $g->bytes,
                ];
            })->all();
        }

        return [
            'dir' => $dir,
            'packages' => $packages,
            'grants' => $grants,
        ];
    }

    public function grant(Request $request): array
    {
        $actorUid = (string) ($request->attributes->get('portal_uid') ?? '');
        $data = $request->validate([
            'user_id' => ['required', 'integer', 'min:1'],
            'slug' => ['required', 'string', 'regex:/^[a-z0-9_-]{1,48}$/D'],
        ]);

        $userId = (int) $data['user_id'];
        $slug = $data['slug'];
        $dir = $this->dir();
        File::ensureDirectoryExists($dir, 0750);

        $metaPath = "{$dir}/{$slug}.vea";
        $filePath = "{$dir}/{$slug}.vep";
        abort_unless(is_file($metaPath) && is_file($filePath), 422, 'Файли пакета (.vea / .vep) не знайдено у storage/app/private/dlc.');

        $meta = json_decode((string) file_get_contents($metaPath), true);
        if (
            ! is_array($meta)
            || ($meta['format'] ?? null) !== 'Valkyrie DLC'
            || ($meta['version'] ?? null) !== 1
            || ($meta['game'] ?? null) !== 'failoria'
            || ($meta['id'] ?? null) !== $slug
            || ($meta['package'] ?? null) !== "{$slug}.vep"
            || filesize($filePath) > 256 * 1024 * 1024
            || file_get_contents($filePath, false, null, 0, 4) !== 'VEP1'
        ) {
            abort(422, 'Некоректний пакет Valkyrie DLC (перевірте VEP1 заголовок і .vea маніфест).');
        }

        $hash = hash_file('sha256', $filePath);
        $dest = "{$dir}/{$hash}.vep";
        if (! is_file($dest)) {
            $tmp = tempnam($dir, 'dlc-');
            try {
                if (! copy($filePath, $tmp) || hash_file('sha256', $tmp) !== $hash || ! rename($tmp, $dest)) {
                    abort(500, 'Не вдалося скопіювати DLC-пакет.');
                }
            } finally {
                if (is_file($tmp)) {
                    @unlink($tmp);
                }
            }
        }

        $bytes = (int) filesize($dest);
        $key = ['user_id' => $userId, 'slug' => $slug];

        DB::transaction(function () use ($userId, $key, $hash, $bytes) {
            $exists = DB::table('users')->where('id', $userId)->lockForUpdate()->exists();
            abort_unless($exists, 404, 'Користувача з таким UID не знайдено.');
            if (! DB::table('dlc_grants')->where($key)->exists() && DB::table('dlc_grants')->where('user_id', $userId)->count() >= 32) {
                abort(422, 'Досягнуто ліміту 32 DLC на акаунт.');
            }
            DB::table('dlc_grants')->updateOrInsert($key, ['digest' => $hash, 'bytes' => $bytes]);
        });

        $this->access->log($actorUid, 'dlc.granted', "UID #{$userId} ← {$slug}", ['bytes' => $bytes]);

        return ['ok' => true, 'user_id' => $userId, 'slug' => $slug, 'digest' => $hash, 'bytes' => $bytes];
    }

    public function revoke(Request $request, int $userId, string $slug): array
    {
        $actorUid = (string) ($request->attributes->get('portal_uid') ?? '');
        DB::table('dlc_grants')->where('user_id', $userId)->where('slug', $slug)->delete();
        $this->access->log($actorUid, 'dlc.revoked', "UID #{$userId} ✕ {$slug}");

        return ['ok' => true];
    }
}
