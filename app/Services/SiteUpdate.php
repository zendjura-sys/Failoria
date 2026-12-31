<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Throwable;

/**
 * Безпечне оновлення сайту з адмін-панелі (за архітектурою systemd path-unit).
 * Веб-застосунок НЕ виконує shell-команд: він лише записує слово «update» або «rollback»
 * у storage/app/deploy/request, а привілейована служба /usr/local/sbin/failoria-update
 * бере репозиторій та гілку з /etc/failoria/update.conf (куди www-data не має запису).
 */
class SiteUpdate
{
    public const ACTIONS = ['update', 'rollback'];

    private function dir(): string
    {
        return rtrim((string) config('services.site_update.dir', '/var/lib/failoria-deploy'), '/');
    }

    /**
     * @return array<string, mixed>
     */
    private function json(string $file): array
    {
        $path = $this->dir().'/'.$file;
        $data = is_file($path) ? json_decode((string) @file_get_contents($path), true) : null;

        return is_array($data) ? $data : [];
    }

    /**
     * @return array{owner_id: int, repo: string|null, branch: string|null}
     */
    public function config(): array
    {
        $cfg = $this->json('config.json');
        $repo = (string) ($cfg['repo'] ?? '');
        $branch = (string) ($cfg['branch'] ?? '');

        return [
            'owner_id' => (int) ($cfg['owner_id'] ?? 0),
            'repo' => preg_match('~^[\w.-]+/[\w.-]+$~', $repo) === 1 ? $repo : null,
            'branch' => preg_match('~^[A-Za-z0-9._/-]+$~', $branch) === 1 ? $branch : null,
        ];
    }

    public function ready(): bool
    {
        return $this->config()['owner_id'] > 0;
    }

    public function isOwner(string $uid): bool
    {
        if (! $this->ready() || ! ctype_digit($uid)) {
            return false;
        }
        $allowed = array_map('trim', (array) config('services.admin_ids', []));

        return in_array($uid, $allowed, true) && (int) $uid === $this->config()['owner_id'];
    }

    /** Поточний коміт, що працює на сервері (файл REVISION у корені сайту). */
    public function current(): ?string
    {
        $path = base_path('REVISION');
        if (is_file($path)) {
            $rev = trim((string) @file_get_contents($path));
            if ($rev !== '') {
                return $rev;
            }
        }

        return null;
    }

    /**
     * @return array<string, mixed>
     */
    public function status(string $uid = ''): array
    {
        $cfg = $this->config();
        $last = $this->json('status.json');
        $historyPath = $this->dir().'/history.jsonl';
        $history = is_file($historyPath)
            ? array_values(array_filter(
                array_map(fn (string $line) => json_decode($line, true), explode("\n", (string) @file_get_contents($historyPath))),
                'is_array',
            ))
            : [];
        $pending = is_file($this->requestPath());
        $running = ($last['state'] ?? null) === 'running';
        $log = $this->log();

        return [
            'ready' => $this->ready(),
            'owner' => $uid !== '' && $this->isOwner($uid),
            'owner_id' => $cfg['owner_id'] ?: null,
            'current_uid' => $uid !== '' ? $uid : null,
            'repo' => $cfg['repo'] ?? 'zendjura-sys/Failoria',
            'branch' => $cfg['branch'] ?? 'failoria-site-redesign',
            'current' => $this->current(),
            'pending' => $pending,
            'running' => $running,
            'busy' => $pending || $running,
            'step' => $this->step($last, $log),
            'last' => $last === [] ? null : $last,
            'history' => $history,
            'log' => $log,
        ];
    }

    /**
     * Крок поточного оновлення: 0 бекап БД, 1 збірка, 2 заміна коду, 3 перевірка HTTP, 4 готово.
     *
     * @param  array<string, mixed>  $last
     */
    private function step(array $last, string $log): int
    {
        if (($last['state'] ?? null) === 'done') {
            return 4;
        }
        foreach ([3 => '✓ Сайт був закритий', 2 => '✓ Нову версію зібрано', 1 => '✓ Бекап:'] as $step => $mark) {
            if (str_contains($log, $mark)) {
                return $step;
            }
        }

        return 0;
    }

    /** Останні 120 рядків журналу без ANSI escape-кодів. */
    private function log(): string
    {
        $path = $this->dir().'/log';
        if (! is_file($path)) {
            return '';
        }
        $size = (int) (@filesize($path) ?: 0);
        $tail = (string) @file_get_contents($path, false, null, max(0, $size - 16000));
        $clean = (string) preg_replace('/\e\[[0-9;?]*[A-Za-z]/', '', mb_scrub($tail));

        return implode("\n", array_slice(explode("\n", $clean), -120));
    }

    public function busy(): bool
    {
        $last = $this->json('status.json');

        return is_file($this->requestPath()) || ($last['state'] ?? null) === 'running';
    }

    public function request(string $action): void
    {
        abort_unless(in_array($action, self::ACTIONS, true), 422);
        File::ensureDirectoryExists(dirname($this->requestPath()));
        File::put($this->requestPath(), $action);
    }

    public function requestPath(): string
    {
        return storage_path('app/deploy/request');
    }

    /**
     * Нові коміти у гілці GitHub порівняно з поточним REVISION (кешується на 2 хв).
     *
     * @return list<array{sha: string, message: string, date: string}>|null
     */
    public function news(bool $fresh = false): ?array
    {
        $cfg = $this->config();
        $repo = $cfg['repo'] ?? 'zendjura-sys/Failoria';
        $branch = $cfg['branch'] ?? 'failoria-site-redesign';
        $sha = strtok((string) $this->current(), ' ');
        if (! is_string($sha) || preg_match('/^[0-9a-f]{7,40}$/', $sha) !== 1) {
            return null;
        }
        $cacheKey = "failoria:site-update:news:{$repo}:{$branch}:{$sha}";
        if ($fresh) {
            Cache::forget($cacheKey);
        }

        return Cache::remember($cacheKey, now()->addMinutes(2), function () use ($repo, $branch, $sha): ?array {
            try {
                $response = Http::timeout(5)
                    ->acceptJson()
                    ->withHeaders(['User-Agent' => 'Failoria-Portal'])
                    ->get("https://api.github.com/repos/{$repo}/compare/{$sha}...".rawurlencode($branch));

                if (! $response->successful()) {
                    return null;
                }
                $commits = array_slice(array_reverse(array_values((array) $response->json('commits'))), 0, 25);

                return array_map(fn ($c) => [
                    'sha' => substr((string) data_get($c, 'sha', ''), 0, 7),
                    'message' => mb_substr((string) strtok((string) data_get($c, 'commit.message', ''), "\n"), 0, 160),
                    'date' => (string) data_get($c, 'commit.author.date', ''),
                ], $commits);
            } catch (Throwable) {
                return null;
            }
        });
    }
}
