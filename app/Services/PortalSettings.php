<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Throwable;

class PortalSettings
{
    private const CACHE_KEY = 'failoria:portal_settings:v1';

    public const SECRET_KEYS = [
        'discord_client_secret',
        'mail_password',
    ];

    public const BOOL_KEYS = [
        'maintenance_mode',
        'registration_enabled',
        'show_app_page',
        'allow_nsfw_mods',
        'cookie_banner_enabled',
        'discord_enabled',
        'firebase_auth_enabled',
        'firebase_analytics_enabled',
    ];

    public const ALLOWED_KEYS = [
        // General / System
        'site_name',
        'site_description',
        'default_locale',
        'maintenance_mode',
        'registration_enabled',
        'show_app_page',
        'allow_nsfw_mods',
        'cookie_banner_enabled',
        'android_fallback_url',
        'admin_ids',
        'legal_operator',
        'legal_email',
        // Integrations: Firebase
        'firebase_auth_enabled',
        'firebase_analytics_enabled',
        'firebase_api_key',
        'firebase_auth_domain',
        'firebase_project_id',
        'firebase_storage_bucket',
        'firebase_messaging_sender_id',
        'firebase_app_id',
        'firebase_measurement_id',
        // Integrations: Discord
        'discord_enabled',
        'discord_client_id',
        'discord_client_secret',
        'discord_redirect_uri',
        'discord_invite_url',
        // Integrations: ModKit
        'mod_compiler',
        'mod_max_mb',
        // Mail / SMTP
        'mail_mailer',
        'mail_host',
        'mail_port',
        'mail_encryption',
        'mail_username',
        'mail_password',
        'mail_from_address',
        'mail_from_name',
    ];

    public function raw(): array
    {
        try {
            if (! Schema::hasTable('portal_settings')) {
                return [];
            }

            return Cache::remember(self::CACHE_KEY, 300, function () {
                $rows = DB::table('portal_settings')->get(['key', 'value', 'encrypted']);
                $out = [];
                foreach ($rows as $row) {
                    if ($row->value === null) {
                        $out[$row->key] = null;

                        continue;
                    }
                    if ($row->encrypted) {
                        try {
                            $out[$row->key] = Crypt::decryptString($row->value);
                        } catch (Throwable) {
                            $out[$row->key] = null;
                        }
                    } else {
                        $out[$row->key] = $row->value;
                    }
                }

                return $out;
            });
        } catch (Throwable) {
            return [];
        }
    }

    public function all(): array
    {
        $db = $this->raw();
        $bool = fn (string $key, bool $default): bool => array_key_exists($key, $db) && $db[$key] !== null
            ? in_array((string) $db[$key], ['1', 'true', 'yes', 'on'], true)
            : $default;
        $str = fn (string $key, ?string $default = ''): string => array_key_exists($key, $db) && $db[$key] !== null
            ? (string) $db[$key]
            : (string) ($default ?? '');

        return [
            // System
            'site_name' => $str('site_name', config('app.name', 'Failoria')),
            'site_description' => $str('site_description', 'Фентезійна візуальна новела від GCDEV Studio. Знайомтеся з героями, обирайте навички та завантажуйте Failoria.'),
            'default_locale' => $str('default_locale', config('app.locale', 'uk')),
            'maintenance_mode' => $bool('maintenance_mode', false),
            'registration_enabled' => $bool('registration_enabled', true),
            'show_app_page' => $bool('show_app_page', true),
            'allow_nsfw_mods' => $bool('allow_nsfw_mods', true),
            'cookie_banner_enabled' => $bool('cookie_banner_enabled', true),
            'android_fallback_url' => $str('android_fallback_url', config('app.android_url', '')),
            'admin_ids' => $str('admin_ids', implode(',', array_filter((array) config('services.admin_ids', [])))),
            'legal_operator' => $str('legal_operator', config('legal.operator', 'GCDEV Studio')),
            'legal_email' => $str('legal_email', config('legal.email', 'support@failoria.sbs')),
            // Firebase
            'firebase_auth_enabled' => $bool('firebase_auth_enabled', true),
            'firebase_analytics_enabled' => $bool('firebase_analytics_enabled', true),
            'firebase_api_key' => $str('firebase_api_key', config('services.firebase.api_key', '')),
            'firebase_auth_domain' => $str('firebase_auth_domain', config('services.firebase.auth_domain', '')),
            'firebase_project_id' => $str('firebase_project_id', config('services.firebase.project_id', '')),
            'firebase_storage_bucket' => $str('firebase_storage_bucket', config('services.firebase.storage_bucket', '')),
            'firebase_messaging_sender_id' => $str('firebase_messaging_sender_id', config('services.firebase.messaging_sender_id', '')),
            'firebase_app_id' => $str('firebase_app_id', config('services.firebase.app_id', '')),
            'firebase_measurement_id' => $str('firebase_measurement_id', config('services.firebase.measurement_id', '')),
            // Discord
            'discord_enabled' => $bool('discord_enabled', true),
            'discord_client_id' => $str('discord_client_id', config('services.discord.client_id', '')),
            'discord_client_secret' => $str('discord_client_secret', config('services.discord.client_secret', '')),
            'discord_redirect_uri' => $str('discord_redirect_uri', config('services.discord.redirect_uri', 'https://failoria.sbs/account')),
            'discord_invite_url' => $str('discord_invite_url', ''),
            // ModKit
            'mod_compiler' => $str('mod_compiler', config('services.mod_compiler', '')),
            'mod_max_mb' => (int) ($db['mod_max_mb'] ?? 256),
            // Mail / SMTP
            'mail_mailer' => $str('mail_mailer', config('mail.default', 'log')),
            'mail_host' => $str('mail_host', config('mail.mailers.smtp.host', '')),
            'mail_port' => (int) ($db['mail_port'] ?? config('mail.mailers.smtp.port', 587)),
            'mail_encryption' => $str('mail_encryption', config('mail.mailers.smtp.scheme', 'tls') ?: 'tls'),
            'mail_username' => $str('mail_username', config('mail.mailers.smtp.username', '')),
            'mail_password' => $str('mail_password', config('mail.mailers.smtp.password', '')),
            'mail_from_address' => $str('mail_from_address', config('mail.from.address', 'noreply@failoria.sbs')),
            'mail_from_name' => $str('mail_from_name', config('mail.from.name', 'Failoria')),
        ];
    }

    /**
     * Safe representation for admin UI (masks secrets, adds status flags).
     */
    public function forAdmin(): array
    {
        $all = $this->all();
        $secret = $all['discord_client_secret'];
        $all['has_discord_client_secret'] = $secret !== '';
        $all['discord_client_secret_hint'] = $secret !== '' ? '••••••'.substr($secret, -4) : '';
        $all['discord_client_secret'] = '';

        $mailPass = $all['mail_password'];
        $all['has_mail_password'] = $mailPass !== '';
        $all['mail_password_hint'] = $mailPass !== '' ? '••••••'.substr($mailPass, -4) : '';
        $all['mail_password'] = '';

        $compiler = $all['mod_compiler'];
        $mailReady = $all['mail_mailer'] === 'smtp'
            ? ($all['mail_host'] !== '' && $all['mail_from_address'] !== '')
            : ($all['mail_mailer'] === 'sendmail');

        $all['diagnostics'] = [
            'php_version' => PHP_VERSION,
            'laravel_version' => app()->version(),
            'db_connection' => config('database.default'),
            'app_url' => config('app.url'),
            'storage_writable' => is_writable(storage_path()),
            'compiler_exists' => $compiler !== '' && is_file($compiler),
            'firebase_configured' => $all['firebase_api_key'] !== '' && $all['firebase_project_id'] !== '',
            'discord_configured' => $all['discord_client_id'] !== '' && $all['has_discord_client_secret'],
            'mail_configured' => $mailReady,
            'mail_mailer' => $all['mail_mailer'],
        ];

        return $all;
    }

    /**
     * Safe public runtime flags injected into welcome.blade.php.
     */
    public function forPublic(): array
    {
        $all = $this->all();

        return [
            'site_name' => $all['site_name'],
            'site_description' => $all['site_description'],
            'default_locale' => $all['default_locale'],
            'maintenance_mode' => $all['maintenance_mode'],
            'registration_enabled' => $all['registration_enabled'],
            'show_app_page' => $all['show_app_page'],
            'allow_nsfw_mods' => $all['allow_nsfw_mods'],
            'cookie_banner_enabled' => $all['cookie_banner_enabled'],
            'discord_enabled' => $all['discord_enabled'] && $all['discord_client_id'] !== '' && $all['discord_client_secret'] !== '',
            'discord_invite_url' => $all['discord_invite_url'],
            'firebase_auth_enabled' => $all['firebase_auth_enabled'],
            'firebase_analytics_enabled' => $all['firebase_analytics_enabled'],
            'mod_max_mb' => max(1, min(256, (int) $all['mod_max_mb'])),
        ];
    }

    public function save(array $values): void
    {
        $now = now();
        foreach ($values as $key => $val) {
            if (! in_array($key, self::ALLOWED_KEYS, true)) {
                continue;
            }
            $isSecret = in_array($key, self::SECRET_KEYS, true);
            if (is_bool($val)) {
                $stored = $val ? '1' : '0';
            } elseif ($val === null || $val === '') {
                $stored = '';
            } else {
                $stored = (string) $val;
            }

            $encrypt = $isSecret && $stored !== '';
            if ($encrypt) {
                $stored = Crypt::encryptString($stored);
            }

            DB::table('portal_settings')->updateOrInsert(
                ['key' => $key],
                ['value' => $stored, 'encrypted' => $encrypt, 'updated_at' => $now],
            );
        }

        Cache::forget(self::CACHE_KEY);
        $this->applyToConfig();
    }

    public function applyToConfig(): void
    {
        $db = $this->raw();
        if ($db === []) {
            return;
        }

        $all = $this->all();
        $map = [
            'site_name' => ['app.name', 'Failoria'],
            'android_fallback_url' => ['app.android_url', ''],
            'legal_operator' => ['legal.operator', 'GCDEV Studio'],
            'legal_email' => ['legal.email', 'support@failoria.sbs'],
            'firebase_api_key' => ['services.firebase.api_key', ''],
            'firebase_auth_domain' => ['services.firebase.auth_domain', ''],
            'firebase_project_id' => ['services.firebase.project_id', ''],
            'firebase_storage_bucket' => ['services.firebase.storage_bucket', ''],
            'firebase_messaging_sender_id' => ['services.firebase.messaging_sender_id', ''],
            'firebase_app_id' => ['services.firebase.app_id', ''],
            'firebase_measurement_id' => ['services.firebase.measurement_id', ''],
            'discord_client_id' => ['services.discord.client_id', ''],
            'discord_client_secret' => ['services.discord.client_secret', ''],
            'discord_redirect_uri' => ['services.discord.redirect_uri', 'https://failoria.sbs/account'],
            'mod_compiler' => ['services.mod_compiler', ''],
            'mail_mailer' => ['mail.default', 'log'],
            'mail_host' => ['mail.mailers.smtp.host', '127.0.0.1'],
            'mail_username' => ['mail.mailers.smtp.username', null],
            'mail_password' => ['mail.mailers.smtp.password', null],
            'mail_from_address' => ['mail.from.address', 'noreply@failoria.sbs'],
            'mail_from_name' => ['mail.from.name', 'Failoria'],
        ];

        $updates = [];
        foreach ($map as $key => [$configKey, $fallback]) {
            if (array_key_exists($key, $db) && $db[$key] !== null) {
                $updates[$configKey] = $all[$key] !== '' ? $all[$key] : $fallback;
            }
        }
        if (array_key_exists('mail_port', $db) && $db['mail_port'] !== null && (int) $db['mail_port'] > 0) {
            $updates['mail.mailers.smtp.port'] = (int) $db['mail_port'];
        }
        if (array_key_exists('mail_encryption', $db) && $db['mail_encryption'] !== null) {
            $enc = strtolower((string) $db['mail_encryption']);
            $updates['mail.mailers.smtp.scheme'] = match ($enc) {
                'ssl', 'smtps' => 'smtps',
                'tls', 'smtp' => 'smtp',
                default => null,
            };
        }
        if ($updates !== []) {
            config($updates);
        }

        if (array_key_exists('admin_ids', $db) && $db['admin_ids'] !== null && trim($db['admin_ids']) !== '') {
            config([
                'services.admin_ids' => array_values(array_filter(array_map('trim', explode(',', $db['admin_ids'])))),
            ]);
        }
    }
}
