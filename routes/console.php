<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('failoria:dlc {user} {id} {--revoke}', function () {
    $id = $this->argument('id');
    $user = $this->argument('user');
    if (! ctype_digit($user) || ! preg_match('/^[a-z0-9_-]{1,48}$/D', $id)) {
        throw new InvalidArgumentException('Invalid user or DLC ID');
    }
    $key = ['user_id' => $user, 'slug' => $id];
    if ($this->option('revoke')) {
        DB::table('dlc_grants')->where($key)->delete();

        return;
    }
    $dir = storage_path('app/private/dlc');
    $meta = json_decode(file_get_contents("$dir/$id.vea"), true, flags: JSON_THROW_ON_ERROR);
    $file = "$dir/$id.vep";
    if (($meta['format'] ?? null) !== 'Valkyrie DLC' || ($meta['version'] ?? null) !== 1 ||
        ($meta['game'] ?? null) !== 'failoria' || ($meta['id'] ?? null) !== $id ||
        ($meta['package'] ?? null) !== "$id.vep" || filesize($file) > 256 * 1024 * 1024 ||
        file_get_contents($file, false, null, 0, 4) !== 'VEP1') {
        throw new InvalidArgumentException('Invalid Failoria DLC');
    }
    $hash = hash_file('sha256', $file);
    $dest = "$dir/$hash.vep";
    if (! is_file($dest)) {
        $tmp = tempnam($dir, 'dlc-');
        try {
            if (! copy($file, $tmp) || hash_file('sha256', $tmp) !== $hash || ! rename($tmp, $dest)) {
                throw new RuntimeException('DLC publication failed');
            }
        } finally {
            if (is_file($tmp)) {
                unlink($tmp);
            }
        }
    }
    DB::transaction(function () use ($user, $key, $hash, $dest) {
        DB::table('users')->where('id', $user)->lockForUpdate()->firstOrFail();
        if (! DB::table('dlc_grants')->where($key)->exists() &&
            DB::table('dlc_grants')->where('user_id', $user)->count() >= 32) {
            throw new RuntimeException('DLC grant limit reached');
        }
        DB::table('dlc_grants')->updateOrInsert($key, ['digest' => $hash, 'bytes' => filesize($dest)]);
    });
})->purpose('Grant or revoke a private Failoria DLC for one account');

Artisan::command('failoria:owner {user}', function () {
    $arg = trim((string) $this->argument('user'));
    $query = ctype_digit($arg)
        ? DB::table('users')->where('id', (int) $arg)
        : DB::table('users')->where('login', strtolower($arg));
    $row = $query->first(['id', 'login', 'name']);
    if (! $row) {
        $this->error("User not found: {$arg}");

        return 1;
    }
    $admins = array_filter(array_map('trim', (array) config('services.admin_ids', [])));
    if ($admins !== [] && ! in_array((string) $row->id, $admins, true)) {
        $this->error("User #{$row->id} ({$row->name}) is not in admin_ids.");

        return 1;
    }
    $this->line((string) $row->id);

    return 0;
})->purpose('Resolve numeric owner user ID for systemd site update installer');
