<?php

namespace App\Http\Controllers;

use App\Services\AdminAccess;
use App\Services\PortalSettings;
use Illuminate\Http\Request;

class SettingsController extends Controller
{
    public function __construct(
        private PortalSettings $settings,
        private AdminAccess $access,
    ) {}

    public function show(Request $request): array
    {
        $isCreator = (bool) $request->attributes->get('portal_is_creator', false);
        $perms = (array) $request->attributes->get('portal_permissions', []);
        abort_unless($isCreator || array_intersect($perms, ['settings', 'integrations', 'mail']) !== [], 403);

        return $this->settings->forAdmin();
    }

    public function update(Request $request): array
    {
        $isCreator = (bool) $request->attributes->get('portal_is_creator', false);
        $perms = (array) $request->attributes->get('portal_permissions', []);
        $keys = array_keys($request->all());
        $mailKeys = ['mail_mailer', 'mail_host', 'mail_port', 'mail_encryption', 'mail_username', 'mail_password', 'clear_mail_password', 'mail_from_address', 'mail_from_name'];
        $intKeys = ['firebase_auth_enabled', 'firebase_analytics_enabled', 'firebase_api_key', 'firebase_auth_domain', 'firebase_project_id', 'firebase_storage_bucket', 'firebase_messaging_sender_id', 'firebase_app_id', 'firebase_measurement_id', 'discord_enabled', 'discord_client_id', 'discord_client_secret', 'clear_discord_secret', 'discord_redirect_uri', 'discord_invite_url', 'mod_compiler', 'mod_max_mb'];
        $hasMailOnly = $keys !== [] && array_diff($keys, $mailKeys) === [];
        $hasIntOnly = $keys !== [] && array_diff($keys, $intKeys) === [];

        $allowed = $isCreator
            || in_array('settings', $perms, true)
            || ($hasMailOnly && in_array('mail', $perms, true))
            || ($hasIntOnly && in_array('integrations', $perms, true));
        abort_unless($allowed, 403, 'Недостатньо прав для зміни цих налаштувань.');

        $data = $request->validate([
            // System
            'site_name' => ['sometimes', 'nullable', 'string', 'max:64'],
            'site_description' => ['sometimes', 'nullable', 'string', 'max:300'],
            'default_locale' => ['sometimes', 'string', 'in:uk,ru,en'],
            'maintenance_mode' => ['sometimes', 'boolean'],
            'registration_enabled' => ['sometimes', 'boolean'],
            'show_app_page' => ['sometimes', 'boolean'],
            'allow_nsfw_mods' => ['sometimes', 'boolean'],
            'cookie_banner_enabled' => ['sometimes', 'boolean'],
            'android_fallback_url' => ['sometimes', 'nullable', 'url:https', 'max:2048', 'regex:/^https:\/\//'],
            'admin_ids' => ['sometimes', 'nullable', 'string', 'max:500'],
            'legal_operator' => ['sometimes', 'nullable', 'string', 'max:120'],
            'legal_email' => ['sometimes', 'nullable', 'email', 'max:160'],
            // Firebase
            'firebase_auth_enabled' => ['sometimes', 'boolean'],
            'firebase_analytics_enabled' => ['sometimes', 'boolean'],
            'firebase_api_key' => ['sometimes', 'nullable', 'string', 'max:160'],
            'firebase_auth_domain' => ['sometimes', 'nullable', 'string', 'max:160'],
            'firebase_project_id' => ['sometimes', 'nullable', 'string', 'max:120', 'regex:/^[a-z0-9-]+$/i'],
            'firebase_storage_bucket' => ['sometimes', 'nullable', 'string', 'max:160'],
            'firebase_messaging_sender_id' => ['sometimes', 'nullable', 'string', 'max:64'],
            'firebase_app_id' => ['sometimes', 'nullable', 'string', 'max:160'],
            'firebase_measurement_id' => ['sometimes', 'nullable', 'string', 'max:64'],
            // Discord
            'discord_enabled' => ['sometimes', 'boolean'],
            'discord_client_id' => ['sometimes', 'nullable', 'string', 'max:64'],
            'discord_client_secret' => ['sometimes', 'nullable', 'string', 'max:256'],
            'clear_discord_secret' => ['sometimes', 'boolean'],
            'discord_redirect_uri' => ['sometimes', 'nullable', 'url:https', 'max:512', 'regex:/^https:\/\//'],
            'discord_invite_url' => ['sometimes', 'nullable', 'url:https', 'max:512', 'regex:/^https:\/\//'],
            // ModKit
            'mod_compiler' => ['sometimes', 'nullable', 'string', 'max:512'],
            'mod_max_mb' => ['sometimes', 'integer', 'min:1', 'max:256'],
            // Mail / SMTP
            'mail_mailer' => ['sometimes', 'string', 'in:log,smtp,sendmail'],
            'mail_host' => ['sometimes', 'nullable', 'string', 'max:160'],
            'mail_port' => ['sometimes', 'integer', 'min:1', 'max:65535'],
            'mail_encryption' => ['sometimes', 'nullable', 'string', 'in:tls,ssl,none'],
            'mail_username' => ['sometimes', 'nullable', 'string', 'max:160'],
            'mail_password' => ['sometimes', 'nullable', 'string', 'max:256'],
            'clear_mail_password' => ['sometimes', 'boolean'],
            'mail_from_address' => ['sometimes', 'nullable', 'email', 'max:160'],
            'mail_from_name' => ['sometimes', 'nullable', 'string', 'max:80'],
        ]);

        // Preserve existing encrypted Discord secret unless explicitly updated or cleared.
        $clearSecret = (bool) ($data['clear_discord_secret'] ?? false);
        unset($data['clear_discord_secret']);
        if ($clearSecret) {
            $data['discord_client_secret'] = null;
        } elseif (array_key_exists('discord_client_secret', $data) && trim((string) $data['discord_client_secret']) === '') {
            unset($data['discord_client_secret']);
        }

        // Preserve existing encrypted Mail password unless explicitly updated or cleared.
        $clearMailPass = (bool) ($data['clear_mail_password'] ?? false);
        unset($data['clear_mail_password']);
        if ($clearMailPass) {
            $data['mail_password'] = null;
        } elseif (array_key_exists('mail_password', $data) && trim((string) $data['mail_password']) === '') {
            unset($data['mail_password']);
        }

        // Prevent the currently logged-in admin from accidentally locking themselves out.
        $currentUid = (string) ($request->attributes->get('portal_uid') ?? '');
        if (array_key_exists('admin_ids', $data)) {
            $ids = array_values(array_filter(array_map('trim', explode(',', (string) $data['admin_ids']))));
            if ($currentUid !== '' && ! in_array($currentUid, $ids, true)) {
                $ids[] = $currentUid;
            }
            $data['admin_ids'] = implode(',', array_unique($ids));
        }

        $this->settings->save($data);

        $changedKeys = array_values(array_diff(array_keys($data), ['discord_client_secret', 'mail_password']));
        if (array_key_exists('discord_client_secret', $data)) {
            $changedKeys[] = 'discord_client_secret(updated)';
        }
        if (array_key_exists('mail_password', $data)) {
            $changedKeys[] = 'mail_password(updated)';
        }
        $this->access->log($currentUid, 'settings.updated', implode(', ', array_slice($changedKeys, 0, 8)));

        return $this->settings->forAdmin();
    }
}
