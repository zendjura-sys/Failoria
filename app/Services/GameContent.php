<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

/**
 * Оновлення гри для вже встановлених застосунків: підписаний список файлів і самі файли за SHA-256.
 * Підписує збірка ключем власника, сайт знає лише публічну половину й без неї нічого не приймає.
 */
class GameContent
{
    public const MAX_MANIFEST = 1024 * 1024;

    public const MAX_FILE = 32 * 1024 * 1024;

    private const DIR = 'game-content';

    private function read(string $name): ?string
    {
        $disk = Storage::disk('local');

        return $disk->exists(self::DIR.'/'.$name) ? $disk->get(self::DIR.'/'.$name) : null;
    }

    private function write(string $name, string $bytes): void
    {
        $disk = Storage::disk('local');
        $disk->makeDirectory(self::DIR.'/objects');
        File::replace($disk->path(self::DIR.'/'.$name), $bytes);
    }

    public function path(string $sha): string
    {
        return self::DIR.'/objects/'.$sha;
    }

    public function packet(): ?string
    {
        return $this->read('manifest.bin');
    }

    public function key(): ?string
    {
        return $this->read('key') ?: null;
    }

    public function setKey(string $key): void
    {
        $this->write('key', $key);
    }

    /** @return array{revision:int,version:string,engine:int,files:list<array{0:string,1:int,2:string}>} */
    public function verify(string $packet): array
    {
        $fail = fn (string $why) => throw ValidationException::withMessages(['content' => $why]);
        $key = $this->key() ?? $fail('Спершу впишіть публічний ключ оновлень.');
        if (! function_exists('sodium_crypto_sign_verify_detached')) {
            $fail('На сервері вимкнено розширення PHP sodium.');
        }
        if (strlen($packet) <= 64 || strlen($packet) > self::MAX_MANIFEST
            || ! sodium_crypto_sign_verify_detached(substr($packet, 0, 64), substr($packet, 64), hex2bin($key))) {
            $fail('Підпис не підходить до ключа оновлень.');
        }
        $m = json_decode(substr($packet, 64), true, 8);
        if (! is_array($m) || ($m['format'] ?? 0) !== 3 || ($m['game'] ?? '') !== 'failoria'
            || ! is_int($m['revision'] ?? null) || $m['revision'] < 1 || ! is_string($m['version'] ?? null)
            || ! is_int($m['engine'] ?? null) || ! is_array($m['files'] ?? null) || ! $m['files'] || count($m['files']) > 4096) {
            $fail('Це не оновлення Failoria.');
        }
        foreach ($m['files'] as $row) {
            if (! is_array($row) || count($row) !== 3 || ! is_string($row[0]) || ! is_int($row[1]) || $row[1] < 1
                || $row[1] > self::MAX_FILE || ! is_string($row[2]) || ! preg_match('/^[0-9a-f]{64}$/D', $row[2])) {
                $fail('Список файлів пошкоджено.');
            }
        }

        return $m;
    }

    /** @return array<string,int> */
    private function objects(array $manifest): array
    {
        return array_column($manifest['files'], 1, 2);
    }

    /** @return list<string> */
    private function missing(array $manifest): array
    {
        $disk = Storage::disk('local');

        return array_values(array_filter(array_keys($this->objects($manifest)), fn ($sha) => ! $disk->exists($this->path($sha))));
    }

    /** Перший виклик каже, яких файлів бракує. Коли є все, оновлення стає видимим для гравців. */
    public function offer(string $packet): array
    {
        return Cache::lock('game-content', 120)->block(10, function () use ($packet) {
            $next = $this->verify($packet);
            $now = $this->packet();
            if ($now !== null && $now !== $packet && $next['revision'] <= $this->summary($now)['revision']) {
                throw ValidationException::withMessages(['content' => 'На сайті вже є новіше оновлення.']);
            }
            if ($missing = $this->missing($next)) {
                $this->write('pending.bin', $packet);

                return ['published' => false, 'missing' => $missing];
            }
            if ($now !== $packet) {
                if ($now !== null) {
                    $this->write('previous.bin', $now);
                }
                $this->write('manifest.bin', $packet);
                $this->write('published', (string) now()->timestamp);
                $this->clean();
            }

            return ['published' => true, 'fresh' => $now !== $packet, 'missing' => []] + $this->summary($packet);
        });
    }

    /** Приймаємо лише те, що назване в підписаному списку. Частинами до 1 МБ, щоб не впертися в межу вебсервера. */
    public function store(string $sha, int $at, string $bytes): void
    {
        $pending = $this->read('pending.bin');
        $size = $pending === null ? null : ($this->objects(json_decode(substr($pending, 64), true))[$sha] ?? null);
        abort_if($size === null, 404);
        $disk = Storage::disk('local');
        $part = $disk->path(self::DIR.'/'.$sha.'.part');
        $have = $at === 0 ? 0 : (is_file($part) ? filesize($part) : -1);
        abort_unless($bytes !== '' && $at === $have && $at + strlen($bytes) <= $size, 409);
        abort_unless(file_put_contents($part, $bytes, ($at ? FILE_APPEND : 0) | LOCK_EX) === strlen($bytes), 500, 'На диску немає місця.');
        if ($at + strlen($bytes) < $size) {
            return;
        }
        $good = hash_file('sha256', $part) === $sha;
        $good ? rename($part, $disk->path($this->path($sha))) : unlink($part);
        abort_unless($good, 422, 'Файл пошкоджено дорогою.');
    }

    /** Файли попередньої версії лишаються: хтось може саме зараз її завантажувати. */
    private function clean(): void
    {
        $disk = Storage::disk('local');
        $keep = [];
        foreach (['manifest.bin', 'previous.bin'] as $name) {
            if ($packet = $this->read($name)) {
                $keep += $this->objects(json_decode(substr($packet, 64), true));
            }
        }
        $disk->delete([self::DIR.'/pending.bin', ...array_filter($disk->files(self::DIR), fn ($f) => str_ends_with($f, '.part'))]);
        foreach ($disk->files(self::DIR.'/objects') as $file) {
            if (! isset($keep[basename($file)])) {
                $disk->delete($file);
            }
        }
    }

    /** Гравці знову отримують те, що вшито в застосунок. Уже завантажені оновлення лишаються в них. */
    public function stop(): void
    {
        Cache::lock('game-content', 120)->block(10, fn () => Storage::disk('local')->delete([self::DIR.'/manifest.bin', self::DIR.'/published']));
    }

    private function summary(string $packet): array
    {
        $m = json_decode(substr($packet, 64), true);

        return ['revision' => $m['revision'], 'version' => $m['version'], 'engine' => $m['engine'],
            'files' => count($m['files']), 'bytes' => array_sum($this->objects($m))];
    }

    public function info(): array
    {
        $packet = $this->packet();

        return ['key' => $this->key(), 'current' => $packet === null ? null
            : $this->summary($packet) + ['published_at' => date('c', (int) $this->read('published'))]];
    }
}
