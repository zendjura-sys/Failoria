<?php

namespace App\Http\Controllers;

use App\Services\PortalSettings;
use Illuminate\Http\Request;

class SettingsController extends Controller
{
    public function __construct(private PortalSettings $settings) {}

    public function show(): array
    {
        return $this->settings->forAdmin();
    }

    public function update(Request $request): array
    {
        $data = $request->validate([
            // System
            'site_name' => ['sometimes', 'nullable', 'string', 'max:64'],
            'site_description' => ['sometimes', 'nullable', 'string', 'max:300'],
            'default_locale' => ['sometimes', 'string', 'in:uk,ru,en'],
            'maintenance_mode' => ['sometimes', 'boolean'],
            'registration_enabled' => ['sometimes', 'boolean'],
            'show_app_page' => ['sometimes', 'boolean'],
            'allow_nsfw_mods' => ['sometimes', 'boolean'],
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
        ]);

        // Preserve existing encrypted Discord secret unless explicitly updated or cleared.
        $clearSecret = (bool) ($data['clear_discord_secret'] ?? false);
        unset($data['clear_discord_secret']);
        if ($clearSecret) {
            $data['discord_client_secret'] = null;
        } elseif (array_key_exists('discord_client_secret', $data) && trim((string) $data['discord_client_secret']) === '') {
            unset($data['discord_client_secret']);
        }

        // Prevent the currently logged-in admin from accidentally locking themselves out.
        if (array_key_exists('admin_ids', $data)) {
            $ids = array_values(array_filter(array_map('trim', explode(',', (string) $data['admin_ids']))));
            $currentUid = (string) ($request->attributes->get('portal_uid') ?? '');
            if ($currentUid !== '' && ! in_array($currentUid, $ids, true)) {
                $ids[] = $currentUid;
            }
            $data['admin_ids'] = implode(',', array_unique($ids));
        }

        $this->settings->save($data);

        return $this->settings->forAdmin();
    }
}
