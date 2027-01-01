<?php

namespace App\Http\Controllers;

use App\Services\AdminAccess;
use App\Services\ReleaseCatalog;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use ZipArchive;

class ReleaseController extends Controller
{
    public function __construct(private ReleaseCatalog $catalog, private AdminAccess $access) {}

    public function settings(Request $request): array
    {
        $keys = [...ReleaseCatalog::STORES, ...array_keys(ReleaseCatalog::FILES)];
        $fields = $request->validate([
            'version' => ['nullable', 'string', 'max:32', 'regex:/^[0-9][a-zA-Z0-9.+-]*$/'],
            'engine_version' => ['nullable', 'string', 'max:32', 'regex:/^[0-9][a-zA-Z0-9.+-]*$/'],
            'links' => ['present', 'array:'.implode(',', $keys)],
            'links.*' => ['nullable', 'url:https', 'max:2048', 'regex:/^https:\/\//'],
        ]);
        if (! array_key_exists('engine_version', $fields)) {
            $fields['engine_version'] = $this->catalog->settings()['engine_version'] ?? '1.0.0';
        }
        $this->catalog->publish('settings', $fields);
        $this->access->log((string) $request->attributes->get('portal_uid'), 'release.settings', $fields['version'] ?? null);

        return $this->catalog->catalog();
    }

    public function upload(Request $request, string $platform): array
    {
        $input = $request->validate([
            'upload_id' => ['required', 'uuid'],
            'index' => ['required', 'integer', 'min:0', 'lt:total'],
            'total' => ['required', 'integer', 'min:1', 'max:256'],
            'name' => ['required', 'string', 'max:160', 'regex:/^[a-zA-Z0-9][a-zA-Z0-9._ -]*$/'],
            'chunk' => ['required', 'file', 'max:4096'],
        ]);
        $suffixes = array_map(fn ($ext) => '.'.$ext, ReleaseCatalog::FILES[$platform]);
        abort_unless(Str::endsWith(strtolower($input['name']), $suffixes), 422);

        // Sequential, resumable appends. Never expose an unfinished build.
        $disk = Storage::disk('local');
        $id = hash('sha256', implode('|', [$request->attributes->get('portal_uid'), $platform,
            $input['upload_id'], $input['name'], $input['total']]));
        $part = "release-parts/$id";
        $index = (int) $input['index'];
        $last = $index + 1 === (int) $input['total'];
        $chunk = $request->file('chunk');
        abort_unless($chunk->getSize() > 0 && ($last || $chunk->getSize() === ReleaseCatalog::CHUNK), 422);

        return Cache::lock('release-'.$platform, 300)->block(5, function () use ($disk, $part, $index, $chunk, $last, $platform, $input) {
            if ($index === 0) {
                $disk->makeDirectory('release-parts');
                foreach ($disk->files('release-parts') as $file) {
                    if ($disk->lastModified($file) < now()->subDay()->timestamp) {
                        $disk->delete($file);
                    }
                }
            } else {
                abort_unless($disk->exists($part) && $disk->size($part) === $index * ReleaseCatalog::CHUNK, 409);
            }

            $path = $disk->path($part);
            $written = file_put_contents($path, $chunk->getContent(), $index ? FILE_APPEND : 0);
            abort_unless($written === $chunk->getSize(), 500);
            if (! $last) {
                return ['complete' => false];
            }

            try {
                if ($platform === 'apk') {
                    $zip = new ZipArchive;
                    if ($zip->open($path, ZipArchive::RDONLY) !== true || $zip->locateName('AndroidManifest.xml') === false) {
                        throw ValidationException::withMessages(['chunk' => 'Invalid APK']);
                    }
                    $zip->close();
                }
                $sha = hash_file('sha256', $path);
                $info = ['name' => $input['name'], 'size' => $index * ReleaseCatalog::CHUNK + $written, 'sha256' => $sha];
                $destination = "releases/$platform/$sha";
                $old = $disk->json("releases/$platform.json");
                if (! $disk->exists($destination)) {
                    abort_unless($disk->move($part, $destination), 500);
                }
                $this->catalog->publish($platform, $info);
                $this->access->log((string) request()->attributes->get('portal_uid'), 'release.published', $platform.': '.$info['name']);
                if ($old && $old['sha256'] !== $sha) {
                    $disk->delete("releases/$platform/".$old['sha256']);
                }

                return ['complete' => true, ...$this->catalog->catalog()];
            } finally {
                $disk->delete($part);
            }
        });
    }

    public function remove(string $platform, string $sha): array
    {
        return Cache::lock('release-'.$platform, 300)->block(5, function () use ($platform, $sha) {
            $disk = Storage::disk('local');
            abort_unless($disk->json("releases/$platform.json")['sha256'] ?? false, 404);
            abort_unless($disk->json("releases/$platform.json")['sha256'] === $sha, 409);
            abort_unless($disk->delete("releases/$platform.json", "releases/$platform/$sha"), 500);
            $this->access->log((string) request()->attributes->get('portal_uid'), 'release.removed', $platform);

            return $this->catalog->catalog();
        });
    }

    public function download(string $platform, string $sha)
    {
        $disk = Storage::disk('local');
        $file = $disk->json("releases/$platform.json");
        abort_unless($file && $file['sha256'] === $sha && $disk->exists("releases/$platform/$sha"), 404);

        \App\Services\SiteStats::add('downloads', $platform);

        return response()->download($disk->path("releases/$platform/$sha"), $file['name'], [
            'Content-Type' => 'application/octet-stream', 'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
