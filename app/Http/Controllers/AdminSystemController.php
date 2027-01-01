<?php

namespace App\Http\Controllers;

use App\Services\AdminAccess;
use App\Services\PortalSettings;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Throwable;

/**
 * System health telemetry, cache & log management, queue tools, and integration self-tests.
 * Modeled after Glendale's SystemController / HealthController with strict secret redaction.
 */
class AdminSystemController extends Controller
{
    public function __construct(
        private PortalSettings $settings,
        private AdminAccess $access,
    ) {}

    public function health(): array
    {
        $dbOk = false;
        $dbMs = null;
        try {
            $t0 = microtime(true);
            DB::select('SELECT 1');
            $dbMs = round((microtime(true) - $t0) * 1000, 1);
            $dbOk = true;
        } catch (Throwable) {
            $dbOk = false;
        }

        $tables = [];
        foreach (['users', 'mods', 'mod_library', 'portal_news', 'dlc_grants', 'cloud_saves', 'admin_audit_logs', 'jobs', 'failed_jobs'] as $table) {
            $tables[$table] = Schema::hasTable($table) ? DB::table($table)->count() : null;
        }

        $failedJobs = [];
        if (Schema::hasTable('failed_jobs')) {
            $failedJobs = DB::table('failed_jobs')
                ->orderByDesc('id')
                ->limit(20)
                ->get()
                ->map(function (object $j) {
                    $payload = json_decode((string) $j->payload, true);

                    return [
                        'uuid' => (string) $j->uuid,
                        'queue' => (string) $j->queue,
                        'job' => class_basename((string) (is_array($payload) ? ($payload['displayName'] ?? '') : '')),
                        'error' => mb_substr(strtok((string) $j->exception, "\n") ?: '', 0, 260),
                        'failed_at' => (string) $j->failed_at,
                    ];
                })
                ->all();
        }

        $storagePath = storage_path();
        $diskFree = @disk_free_space($storagePath);
        $diskTotal = @disk_total_space($storagePath);

        $logPath = storage_path('logs/laravel.log');
        $logSize = is_file($logPath) ? (int) filesize($logPath) : 0;
        $logEntries = $this->tailErrorLog($logPath, 30);

        return [
            'runtime' => [
                'php' => PHP_VERSION,
                'laravel' => app()->version(),
                'env' => (string) config('app.env'),
                'debug' => (bool) config('app.debug'),
                'timezone' => (string) config('app.timezone'),
                'upload_max' => (string) ini_get('upload_max_filesize'),
                'post_max' => (string) ini_get('post_max_size'),
                'memory_limit' => (string) ini_get('memory_limit'),
            ],
            'database' => [
                'ok' => $dbOk,
                'driver' => (string) config('database.default'),
                'latency_ms' => $dbMs,
                'tables' => $tables,
            ],
            'storage' => [
                'storage_writable' => is_writable($storagePath),
                'cache_writable' => is_writable(base_path('bootstrap/cache')),
                'covers_dir_ready' => is_dir(NewsController::coverDir()) ? is_writable(NewsController::coverDir()) : is_writable(storage_path('app')),
                'disk_free_mb' => $diskFree !== false ? round($diskFree / 1048576) : null,
                'disk_total_mb' => $diskTotal !== false ? round($diskTotal / 1048576) : null,
            ],
            'queue' => [
                'pending' => $tables['jobs'] ?? 0,
                'failed_total' => $tables['failed_jobs'] ?? 0,
                'failed' => $failedJobs,
            ],
            'log' => [
                'size_kb' => round($logSize / 1024, 1),
                'entries' => $logEntries,
            ],
            'integrations' => $this->evaluateIntegrations(),
        ];
    }

    public function clearCache(Request $request): array
    {
        $actorUid = (string) ($request->attributes->get('portal_uid') ?? '');
        $cleared = [];
        foreach (['cache:clear', 'view:clear'] as $cmd) {
            try {
                Artisan::call($cmd);
                $cleared[] = $cmd;
            } catch (Throwable) {
                // Keep going if a cache store is unavailable in the environment
            }
        }
        $this->settings->forgetCache();
        $this->settings->applyToConfig();
        $this->access->log($actorUid, 'system.cache_cleared', implode(', ', $cleared));

        return ['ok' => true, 'cleared' => $cleared];
    }

    public function clearLog(Request $request): array
    {
        $actorUid = (string) ($request->attributes->get('portal_uid') ?? '');
        $logPath = storage_path('logs/laravel.log');
        if (is_file($logPath) && is_writable($logPath)) {
            @file_put_contents($logPath, '');
        }
        $this->access->log($actorUid, 'system.log_cleared', 'laravel.log');

        return ['ok' => true];
    }

    public function retryFailedJobs(Request $request): array
    {
        $actorUid = (string) ($request->attributes->get('portal_uid') ?? '');
        if (Schema::hasTable('failed_jobs')) {
            Artisan::call('queue:retry', ['id' => ['all']]);
        }
        $this->access->log($actorUid, 'system.queue_retried', 'all');

        return ['ok' => true];
    }

    public function flushFailedJobs(Request $request): array
    {
        $actorUid = (string) ($request->attributes->get('portal_uid') ?? '');
        if (Schema::hasTable('failed_jobs')) {
            Artisan::call('queue:flush');
        }
        $this->access->log($actorUid, 'system.queue_flushed', 'all');

        return ['ok' => true];
    }

    public function testIntegrations(Request $request): array
    {
        $actorUid = (string) ($request->attributes->get('portal_uid') ?? '');
        $checks = $this->evaluateIntegrations();
        $this->access->log($actorUid, 'integrations.tested', 'firebase,discord,modkit,mail');

        return ['ok' => true, 'checks' => $checks];
    }

    private function evaluateIntegrations(): array
    {
        $all = $this->settings->all();

        $fbReady = $all['firebase_api_key'] !== '' && $all['firebase_project_id'] !== '';
        $dcReady = $all['discord_client_id'] !== '' && $all['discord_client_secret'] !== '';
        $compiler = $all['mod_compiler'];
        $compilerOk = $compiler !== '' && is_file($compiler);
        $mailMailer = $all['mail_mailer'];
        $mailOk = $mailMailer === 'smtp'
            ? ($all['mail_host'] !== '' && $all['mail_from_address'] !== '')
            : ($mailMailer === 'sendmail');

        return [
            [
                'id' => 'firebase',
                'ok' => $fbReady,
                'status' => $fbReady ? 'ready' : 'unconfigured',
                'detail' => $fbReady
                    ? ('Project: '.$all['firebase_project_id'].($all['firebase_auth_enabled'] ? ' · Google Auth ON' : ' · Auth OFF'))
                    : 'Set API Key & Project ID',
            ],
            [
                'id' => 'discord',
                'ok' => $dcReady,
                'status' => $dcReady ? ($all['discord_enabled'] ? 'ready' : 'disabled') : 'unconfigured',
                'detail' => $dcReady
                    ? ('Client ID: '.substr($all['discord_client_id'], 0, 6).'…'.($all['discord_enabled'] ? ' · ON' : ' · OFF'))
                    : 'Set Client ID & Secret',
            ],
            [
                'id' => 'modkit',
                'ok' => $compilerOk,
                'status' => $compilerOk ? 'ready' : 'unconfigured',
                'detail' => $compilerOk
                    ? (basename($compiler).' · max '.$all['mod_max_mb'].' MB')
                    : ($compiler !== '' ? 'File not found: '.$compiler : 'Compiler path not set'),
            ],
            [
                'id' => 'mail',
                'ok' => $mailOk,
                'status' => $mailOk ? 'ready' : 'log_only',
                'detail' => $mailOk
                    ? ($mailMailer.($mailMailer === 'smtp' ? ' · '.$all['mail_host'].':'.$all['mail_port'] : ''))
                    : ('Mailer: '.$mailMailer.' (local log only)'),
            ],
        ];
    }

    /**
     * Read last N lines of laravel.log (capped to last 48 KB) and redact any sensitive tokens.
     *
     * @return array<int, string>
     */
    private function tailErrorLog(string $path, int $limit): array
    {
        if (! is_file($path) || ! is_readable($path)) {
            return [];
        }
        $size = (int) filesize($path);
        if ($size === 0) {
            return [];
        }
        $chunk = min($size, 49152);
        $fh = @fopen($path, 'rb');
        if (! $fh) {
            return [];
        }
        fseek($fh, -$chunk, SEEK_END);
        $raw = (string) fread($fh, $chunk);
        fclose($fh);

        $lines = preg_split('/\R/', trim($raw)) ?: [];
        $filtered = [];
        foreach (array_reverse($lines) as $line) {
            if (! preg_match('/^\[20\d\d-\d\d-\d\d\s+\d\d:\d\d:\d\d\]/', $line)) {
                continue;
            }
            $clean = preg_replace('/(Bearer\s+|password["\']?\s*[:=]\s*["\']?|secret["\']?\s*[:=]\s*["\']?|token["\']?\s*[:=]\s*["\']?)[^\s"\',;]+/i', '$1[REDACTED]', $line) ?? $line;
            $filtered[] = mb_substr($clean, 0, 320);
            if (count($filtered) >= $limit) {
                break;
            }
        }

        return $filtered;
    }
}
