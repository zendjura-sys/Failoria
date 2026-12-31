<?php

namespace App\Services;

use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;

class ReleaseCatalog
{
    public const STORES = ['google_play', 'app_store', 'galaxy_store', 'app_gallery', 'xiaomi', 'amazon', 'microsoft_store'];

    public const FILES = [
        'apk' => ['apk'],
        'windows' => ['exe', 'msi', 'msix', 'zip'],
        'macos' => ['dmg', 'pkg', 'zip'],
        'linux' => ['deb', 'rpm', 'appimage', 'tar.gz', 'zip'],
    ];

    public const CHUNK = 4 * 1024 * 1024;

    public function settings(): array
    {
        $settings = Storage::disk('local')->json('releases/settings.json') ?? [
            'version' => null, 'engine_version' => '1.0.0', 'links' => ['apk' => config('app.android_url')],
        ];
        $settings['engine_version'] = $settings['engine_version'] ?? '1.0.0';
        $settings['links'] = array_filter($settings['links'] ?? [], fn ($url) => is_string($url)
            && filter_var($url, FILTER_VALIDATE_URL) && str_starts_with($url, 'https://'));

        return $settings;
    }

    public function catalog(): array
    {
        $settings = $this->settings();
        $disk = Storage::disk('local');
        $files = [];
        foreach (array_keys(self::FILES) as $platform) {
            $info = $disk->json("releases/$platform.json");
            if ($info && $disk->exists("releases/$platform/".$info['sha256'])) {
                $files[$platform] = $info;
            }
        }

        return [...$settings, 'files' => $files];
    }

    public function publish(string $key, array $value): void
    {
        $disk = Storage::disk('local');
        $disk->makeDirectory('releases');
        File::replace($disk->path("releases/$key.json"), json_encode($value, JSON_THROW_ON_ERROR));
    }
}
