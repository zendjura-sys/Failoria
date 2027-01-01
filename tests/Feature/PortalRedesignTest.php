<?php

namespace Tests\Feature;

use App\Services\FirebaseVerifier;
use App\Services\PortalIdentity;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PortalRedesignTest extends TestCase
{
    use DatabaseTransactions;

    private function migrateMemory(): void
    {
        if (config('database.default') === 'sqlite' && config('database.connections.sqlite.database') === ':memory:') {
            $this->artisan('migrate')->assertExitCode(0);
        }
    }

    public function test_mod_studio_and_detail_routes_and_firebase_config_injection(): void
    {
        config([
            'services.firebase.api_key' => 'demo-public-key',
            'services.firebase.project_id' => 'failoria-demo',
            'services.firebase.measurement_id' => 'G-DEMO1234',
        ]);

        $this->withoutVite()->get('/mods/create')
            ->assertOk()
            ->assertViewHas('page', 'mod-create')
            ->assertSee('https://failoria.sbs/mods/create')
            ->assertSee('failoria-demo')
            ->assertSee('G-DEMO1234');

        $this->withoutVite()->get('/mods/lantern')
            ->assertOk()
            ->assertViewHas('page', 'mod-detail')
            ->assertViewHas('modSlug', 'lantern')
            ->assertSee('https://failoria.sbs/mods/lantern');
    }

    public function test_firebase_auth_login_and_account_linking(): void
    {
        $this->migrateMemory();
        $api = config('app.url').'/api/failoria/';

        config(['services.firebase.project_id' => null]);
        $this->postJson($api.'auth/firebase', ['id_token' => 'fake.jwt.token'])->assertStatus(503);

        config(['services.firebase.project_id' => 'failoria-demo']);
        $this->mock(FirebaseVerifier::class, function ($mock) {
            $mock->shouldReceive('verify')->with('bad-token')->andReturn(null);
            $mock->shouldReceive('verify')->with('valid-new')->andReturn([
                'uid' => 'fb_uid_1001',
                'name' => 'EliaTester',
                'email' => 'elia@example.test',
            ]);
            $mock->shouldReceive('verify')->with('valid-link')->andReturn([
                'uid' => 'fb_uid_2002',
                'name' => 'LinkedUser',
                'email' => 'linked@example.test',
            ]);
        });

        $this->postJson($api.'auth/firebase', ['id_token' => 'bad-token'])->assertUnauthorized();

        $token = $this->postJson($api.'auth/firebase', ['id_token' => 'valid-new'])
            ->assertOk()
            ->json('token');

        $this->withToken($token)->getJson($api.'me')
            ->assertOk()
            ->assertJsonPath('name', 'EliaTester')
            ->assertJsonPath('firebase', true);

        // Link Firebase to an existing password user
        $pwToken = $this->postJson($api.'auth/register', [
            'login' => 'LocalPlayer',
            'password' => 'strong-local-pass',
        ])->assertOk()->json('token');

        $this->withToken($pwToken)->postJson($api.'auth/firebase', ['id_token' => 'valid-link'])
            ->assertOk()
            ->assertJsonPath('linked', true);

        $this->withToken($pwToken)->getJson($api.'me')
            ->assertOk()
            ->assertJsonPath('firebase', true);
    }

    public function test_mod_page_metadata_categories_18_plus_and_admin_toggle(): void
    {
        $this->migrateMemory();
        $api = config('app.url').'/api/failoria/';

        $ownerToken = $this->postJson($api.'auth/register', [
            'login' => 'ModAuthor',
            'password' => 'author-secret-123',
        ])->assertOk()->json('token');

        $otherToken = $this->postJson($api.'auth/register', [
            'login' => 'OtherUser',
            'password' => 'other-secret-123',
        ])->assertOk()->json('token');

        $ownerId = $this->withToken($ownerToken)->getJson($api.'me')->json('id');

        DB::table('mods')->insert([
            'slug' => 'guild-ui',
            'user_id' => $ownerId,
            'listed' => true,
            'version' => 1,
            'meta' => json_encode([
                'id' => 'guild-ui',
                'version' => 1,
                'name' => 'Guild UI Overhaul',
                'about' => 'Custom UI skin',
                'plot' => 'Guild quest',
                'scenarios' => 'Main',
                'addons' => '',
                'requires' => [],
                'compatible' => [],
                'conflicts' => [],
            ]),
            'story' => json_encode(['nodes' => []]),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // Non-owner cannot edit page metadata
        $this->withToken($otherToken)->putJson($api.'catalog/guild-ui/page', [
            'categories' => ['ui'],
        ])->assertForbidden();

        // Owner saves full categories, 18+ flag, version compatibility, and dependencies
        $this->withToken($ownerToken)->putJson($api.'catalog/guild-ui/page', [
            'categories' => ['ui', 'characters', 'system'],
            'capabilities' => ['ui_theme', 'sprites', 'system_hooks'],
            'nsfw' => true,
            'game_version' => '0.22+',
            'engine_version' => '1.0.0',
            'cover' => 'guild',
            'description' => 'Full UI theme and character sprites.',
            'extra_requires' => ['valkyrie-core'],
        ])->assertOk()
            ->assertJsonPath('portal.nsfw', true)
            ->assertJsonPath('portal.cover', 'guild')
            ->assertJsonPath('portal.categories.0', 'ui')
            ->assertJsonPath('portal.extra_requires.0', 'valkyrie-core');

        // Public detail endpoint returns enriched metadata
        $this->getJson($api.'catalog/guild-ui')
            ->assertOk()
            ->assertJsonPath('author', 'ModAuthor')
            ->assertJsonPath('portal.game_version', '0.22+');

        // Connected devices list & single revoke
        $digest = hash('sha256', 'demo-device-token');
        $this->withToken($ownerToken)->postJson($api.'approve', ['key' => $digest])->assertOk();
        $devices = $this->withToken($ownerToken)->getJson($api.'devices')->assertOk()->json();
        $this->assertCount(1, $devices);
        $this->withToken($ownerToken)->deleteJson($api.'devices/'.$devices[0]['code'])->assertOk();
        $this->withToken($ownerToken)->getJson($api.'devices')->assertOk()->assertExactJson([]);

        // Admin toggle hide/restore & engine_version in releases
        Storage::fake('local');
        $admin = 'https://admin.'.parse_url(config('app.url'), PHP_URL_HOST);
        config(['services.admin_ids' => ['admin-1']]);
        $this->mock(PortalIdentity::class)->shouldReceive('verifiedUid')->andReturn('admin-1');

        $this->withToken('admin-tok')->postJson($admin.'/mods/guild-ui/toggle')
            ->assertOk()
            ->assertJsonPath('listed', false);

        $this->withToken('admin-tok')->postJson($admin.'/mods/guild-ui/toggle')
            ->assertOk()
            ->assertJsonPath('listed', true);

        $this->withToken('admin-tok')->putJson($admin.'/releases', [
            'version' => '0.22.4',
            'engine_version' => '1.0.1',
            'links' => ['apk' => 'https://example.org/failoria.apk'],
        ])->assertOk()->assertJsonPath('engine_version', '1.0.1');
    }

    public function test_admin_system_settings_and_integrations_without_env(): void
    {
        $this->migrateMemory();
        \Illuminate\Support\Facades\Cache::flush();

        $admin = 'https://admin.'.parse_url(config('app.url'), PHP_URL_HOST);
        $api = config('app.url').'/api/failoria/';
        config(['services.admin_ids' => ['admin-42']]);
        $this->mock(PortalIdentity::class)->shouldReceive('verifiedUid')->andReturn('admin-42');

        // Initial GET returns defaults and live diagnostics
        $this->withToken('admin-tok')->getJson($admin.'/settings')
            ->assertOk()
            ->assertJsonPath('registration_enabled', true)
            ->assertJsonPath('allow_nsfw_mods', true)
            ->assertJsonPath('has_discord_client_secret', false)
            ->assertJsonStructure(['diagnostics' => ['php_version', 'laravel_version', 'firebase_configured', 'discord_configured']]);

        // Save System + Integrations settings from admin UI (no .env editing)
        $res = $this->withToken('admin-tok')->putJson($admin.'/settings', [
            'site_name' => 'Failoria Portal',
            'default_locale' => 'en',
            'maintenance_mode' => false,
            'registration_enabled' => false,
            'allow_nsfw_mods' => false,
            'admin_ids' => 'other-admin-99',
            'legal_operator' => 'GCDEV Studio Ltd',
            'legal_email' => 'ops@failoria.sbs',
            'firebase_auth_enabled' => true,
            'firebase_analytics_enabled' => true,
            'firebase_api_key' => 'AIzaSyRuntimeKey123',
            'firebase_project_id' => 'failoria-live',
            'firebase_measurement_id' => 'G-LIVE9999',
            'discord_enabled' => true,
            'discord_client_id' => '123456789012345678',
            'discord_client_secret' => 'super-secret-value-7890',
            'discord_invite_url' => 'https://discord.gg/failoria',
            'mod_max_mb' => 128,
        ])->assertOk();

        // Secret is masked in response and encrypted in DB
        $res->assertJsonPath('discord_client_secret', '')
            ->assertJsonPath('has_discord_client_secret', true)
            ->assertJsonPath('discord_client_secret_hint', '••••••7890')
            ->assertJsonPath('mod_max_mb', 128)
            ->assertJsonPath('diagnostics.firebase_configured', true)
            ->assertJsonPath('diagnostics.discord_configured', true);

        // Anti-lockout guard preserved current admin UID ('admin-42') alongside 'other-admin-99'
        $savedAdminIds = explode(',', (string) $res->json('admin_ids'));
        $this->assertContains('other-admin-99', $savedAdminIds);
        $this->assertContains('admin-42', $savedAdminIds);

        $secretRow = DB::table('portal_settings')->where('key', 'discord_client_secret')->first();
        $this->assertNotNull($secretRow);
        $this->assertTrue((bool) $secretRow->encrypted);
        $this->assertNotSame('super-secret-value-7890', $secretRow->value);

        // Omitting/blank secret keeps the previously saved encrypted secret
        $this->withToken('admin-tok')->putJson($admin.'/settings', [
            'discord_client_secret' => '',
            'site_name' => 'Failoria Live',
        ])->assertOk()
            ->assertJsonPath('has_discord_client_secret', true)
            ->assertJsonPath('discord_client_secret_hint', '••••••7890');

        // Runtime enforcement: registration disabled returns 403
        $this->postJson($api.'auth/register', [
            'login' => 'BlockedUser',
            'password' => 'valid-password-1234',
        ])->assertForbidden();

        // Welcome view injects DB-backed Firebase config and data-portal flags
        $this->withoutVite()->get('/')
            ->assertOk()
            ->assertSee('failoria-live')
            ->assertSee('G-LIVE9999')
            ->assertSee('https://discord.gg/failoria', false)
            ->assertSee('Failoria Live');

        // Explicit clear removes the stored secret and updates runtime config
        $this->withToken('admin-tok')->putJson($admin.'/settings', [
            'clear_discord_secret' => true,
            'firebase_auth_enabled' => false,
        ])->assertOk()
            ->assertJsonPath('has_discord_client_secret', false)
            ->assertJsonPath('discord_client_secret_hint', '')
            ->assertJsonPath('diagnostics.discord_configured', false);

        // Disabled Firebase Auth returns 503
        $this->postJson($api.'auth/firebase', ['id_token' => 'any.jwt.token'])->assertStatus(503);

        \Illuminate\Support\Facades\Cache::flush();
    }

    public function test_admin_site_update_deploy_service_and_owner_command(): void
    {
        $this->migrateMemory();
        \Illuminate\Support\Facades\Cache::flush();

        $admin = 'https://admin.'.parse_url(config('app.url'), PHP_URL_HOST);
        $api = config('app.url').'/api/failoria/';

        // Create owner & secondary admin accounts
        $ownerToken = $this->postJson($api.'auth/register', [
            'login' => 'SiteOwner',
            'password' => 'owner-deploy-pass-1',
        ])->assertOk()->json('token');
        $otherToken = $this->postJson($api.'auth/register', [
            'login' => 'OtherAdmin',
            'password' => 'other-admin-pass-2',
        ])->assertOk()->json('token');

        $ownerId = (string) $this->withToken($ownerToken)->getJson($api.'me')->json('id');
        $otherId = (string) $this->withToken($otherToken)->getJson($api.'me')->json('id');
        config(['services.admin_ids' => [$ownerId, $otherId]]);

        // Test failoria:owner artisan command
        $this->artisan('failoria:owner', ['user' => 'SiteOwner'])
            ->expectsOutput($ownerId)
            ->assertExitCode(0);

        $stateDir = storage_path('framework/testing/site-update-'.uniqid());
        \Illuminate\Support\Facades\File::ensureDirectoryExists($stateDir);
        config(['services.site_update.dir' => $stateDir]);
        $reqPath = storage_path('app/deploy/request');
        @unlink($reqPath);

        try {
            // 1. Not installed yet -> ready=false, POST returns 503
            $this->withToken($ownerToken)->getJson($admin.'/update')
                ->assertOk()
                ->assertJsonPath('ready', false)
                ->assertJsonPath('owner', false);

            $this->withToken($ownerToken)->postJson($admin.'/update', [
                'action' => 'update',
                'password' => 'owner-deploy-pass-1',
            ])->assertStatus(503);

            // 2. Simulate install.sh config.json + running log + history
            file_put_contents($stateDir.'/config.json', json_encode([
                'owner_id' => (int) $ownerId,
                'repo' => 'zendjura-sys/Failoria',
                'branch' => 'failoria-site-redesign',
            ]));
            file_put_contents($stateDir.'/log', "\e[32m✓ Бекап:\e[0m /root/b.sql.gz\n✓ Нову версію зібрано\n");
            file_put_contents($stateDir.'/history.jsonl', json_encode([
                'state' => 'done',
                'action' => 'update',
                'by' => 'site',
                'started_at' => '2026-12-31T20:00:00Z',
                'finished_at' => '2026-12-31T20:01:00Z',
                'from' => '3c74724 old',
                'to' => '40716d9 new',
            ])."\n");

            $this->withToken($ownerToken)->getJson($admin.'/update/status')
                ->assertOk()
                ->assertJsonPath('ready', true)
                ->assertJsonPath('owner', true)
                ->assertJsonPath('step', 2)
                ->assertJsonPath('history.0.state', 'done');

            // 3. Non-owner admin can read status, but cannot trigger deploy (403)
            $this->withToken($otherToken)->getJson($admin.'/update/status')
                ->assertOk()
                ->assertJsonPath('owner', false);

            $this->withToken($otherToken)->postJson($admin.'/update', [
                'action' => 'update',
                'password' => 'other-admin-pass-2',
            ])->assertForbidden();

            // 4. Owner with wrong password is rejected (422)
            $this->withToken($ownerToken)->postJson($admin.'/update', [
                'action' => 'update',
                'password' => 'wrong-password-here',
            ])->assertStatus(422);

            // 5. Owner with valid password writes single word 'update' to request file
            $this->withToken($ownerToken)->postJson($admin.'/update', [
                'action' => 'update',
                'password' => 'owner-deploy-pass-1',
            ])->assertOk()
                ->assertJsonPath('pending', true)
                ->assertJsonPath('busy', true);

            $this->assertFileExists($reqPath);
            $this->assertSame('update', file_get_contents($reqPath));

            // 6. Concurrent request while busy returns 409
            $this->withToken($ownerToken)->postJson($admin.'/update', [
                'action' => 'rollback',
                'password' => 'owner-deploy-pass-1',
            ])->assertStatus(409);

            // 7. After systemd consumes request, rollback can be queued
            @unlink($reqPath);
            $this->withToken($ownerToken)->postJson($admin.'/update', [
                'action' => 'rollback',
                'password' => 'owner-deploy-pass-1',
            ])->assertOk()
                ->assertJsonPath('pending', true);
            $this->assertSame('rollback', file_get_contents($reqPath));
        } finally {
            @unlink($reqPath);
            \Illuminate\Support\Facades\File::deleteDirectory($stateDir);
            \Illuminate\Support\Facades\Cache::flush();
        }
    }

    public function test_creator_monsory_rbac_email_broadcasts_and_audit_log(): void
    {
        $this->migrateMemory();
        \Illuminate\Support\Facades\Cache::flush();

        $admin = 'https://admin.'.parse_url(config('app.url'), PHP_URL_HOST);
        $api = config('app.url').'/api/failoria/';

        // Empty admin_ids — UID #1 Monsory still gets Creator rights automatically!
        config(['services.admin_ids' => []]);

        $creatorToken = $this->postJson($api.'auth/register', [
            'login' => 'Monsory',
            'password' => 'creator-monsory-pass',
            'email' => 'monsory@failoria.sbs',
        ])->assertOk()->json('token');

        $modToken = $this->postJson($api.'auth/register', [
            'login' => 'TeamMod',
            'password' => 'moderator-secret-123',
            'email' => 'mod@failoria.sbs',
        ])->assertOk()->json('token');

        $playerToken = $this->postJson($api.'auth/register', [
            'login' => 'RegularPlayer',
            'password' => 'player-secret-1234',
        ])->assertOk()->json('token');

        $creatorMe = $this->withToken($creatorToken)->getJson($api.'me')->assertOk();
        $creatorMe->assertJsonPath('can_admin', true)->assertJsonPath('role', 'creator')->assertJsonPath('email', 'monsory@failoria.sbs');
        $creatorId = (int) $creatorMe->json('id');
        $modId = (int) $this->withToken($modToken)->getJson($api.'me')->json('id');
        $playerId = (int) $this->withToken($playerToken)->getJson($api.'me')->json('id');

        $this->withToken($playerToken)->getJson($api.'me')->assertJsonPath('can_admin', false);
        DB::table('users')->where('id', $playerId)->update(['role' => 'admin']);
        $this->withToken($playerToken)->getJson($api.'me')->assertJsonPath('can_admin', true);
        DB::table('users')->where('id', $playerId)->update(['role' => 'player']);
        $this->withToken($playerToken)->getJson($api.'me')->assertJsonPath('can_admin', false);

        // Player updates email & subscription preference via PUT /api/failoria/profile
        $this->withToken($playerToken)->putJson($api.'profile', [
            'name' => 'Ліора',
            'email' => 'player@failoria.sbs',
            'marketing_opt_in' => true,
        ])->assertOk()->assertJsonPath('email', 'player@failoria.sbs');

        $this->withToken($playerToken)->getJson($api.'me')->assertJsonPath('name', 'Ліора');
        $this->assertDatabaseHas('users', ['id' => $playerId, 'login' => 'regularplayer']);

        // One-click unsubscribe link turns marketing_opt_in off
        $unsubToken = DB::table('users')->where('id', $playerId)->value('unsubscribe_token');
        $this->assertNotEmpty($unsubToken);
        $this->get('/unsubscribe/'.$unsubToken)->assertOk()->assertSee('Failoria');
        $this->assertFalse((bool) DB::table('users')->where('id', $playerId)->value('marketing_opt_in'));

        // Creator UID #1 Monsory enters admin panel with is_creator=true
        $this->withToken($creatorToken)->getJson($admin.'/overview')
            ->assertOk()
            ->assertJsonPath('access.role', 'creator')
            ->assertJsonPath('access.is_creator', true);

        // Regular player gets 403 on admin panel
        $this->withToken($playerToken)->getJson($admin.'/overview')->assertForbidden();

        // Creator cannot be demoted even by themselves (403)
        $this->withToken($creatorToken)->putJson($admin.'/users/'.$creatorId.'/access', [
            'role' => 'player',
        ])->assertForbidden();

        // Creator promotes TeamMod to moderator (overview + mods + users only)
        $this->withToken($creatorToken)->putJson($admin.'/users/'.$modId.'/access', [
            'role' => 'moderator',
            'permissions' => ['overview', 'mods', 'users'],
        ])->assertOk()->assertJsonPath('role', 'moderator');

        // Moderator can view /overview and /users, but gets 403 on /mail, /settings, and /users/{id}/access
        $this->withToken($modToken)->getJson($admin.'/overview')->assertOk()->assertJsonPath('access.role', 'moderator');
        $this->withToken($modToken)->getJson($admin.'/users')->assertOk();
        $this->withToken($modToken)->getJson($admin.'/mail')->assertForbidden();
        $this->withToken($modToken)->putJson($admin.'/settings', ['site_name' => 'Nope'])->assertForbidden();
        $this->withToken($modToken)->putJson($admin.'/users/'.$playerId.'/access', ['role' => 'admin'])->assertForbidden();

        // Creator saves encrypted SMTP settings without .env
        $this->withToken($creatorToken)->putJson($admin.'/settings', [
            'mail_mailer' => 'log',
            'mail_host' => 'smtp.example.test',
            'mail_port' => 587,
            'mail_encryption' => 'tls',
            'mail_username' => 'noreply@failoria.sbs',
            'mail_password' => 'smtp-pass-9876',
            'mail_from_address' => 'noreply@failoria.sbs',
            'mail_from_name' => 'Failoria',
        ])->assertOk()
            ->assertJsonPath('mail_password', '')
            ->assertJsonPath('has_mail_password', true)
            ->assertJsonPath('mail_password_hint', '••••••9876');

        $mailRow = DB::table('portal_settings')->where('key', 'mail_password')->first();
        $this->assertTrue((bool) $mailRow->encrypted);
        $this->assertNotSame('smtp-pass-9876', $mailRow->value);

        // Send test email & broadcast (using log mailer; player unsubscribed so only 2 subscribed: Monsory + TeamMod)
        $this->withToken($creatorToken)->postJson($admin.'/mail/test', [
            'to' => 'monsory@failoria.sbs',
        ])->assertOk()->assertJsonPath('ok', true);

        $this->withToken($creatorToken)->postJson($admin.'/mail/broadcast', [
            'subject' => 'Failoria Update v0.22',
            'body' => 'Welcome to the new Failoria portal and Mod Library!',
            'audience' => 'subscribed',
        ])->assertOk()
            ->assertJsonPath('status', 'sent')
            ->assertJsonPath('recipients_total', 2)
            ->assertJsonPath('sent_count', 2)
            ->assertJsonPath('failed_count', 0);

        // Mail history & Audit log both recorded the events
        $this->withToken($creatorToken)->getJson($admin.'/mail')
            ->assertOk()
            ->assertJsonPath('counts.all_email', 3)
            ->assertJsonPath('counts.subscribed', 2)
            ->assertJsonPath('history.0.subject', 'Failoria Update v0.22');

        $auditActions = collect($this->withToken($creatorToken)->getJson($admin.'/audit')->assertOk()->json('logs'))
            ->pluck('action')->all();
        $this->assertContains('user.access.updated', $auditActions);
        $this->assertContains('mail.broadcast', $auditActions);

        \Illuminate\Support\Facades\Cache::flush();
    }

    public function test_g50_8_cloud_saves_conflicts_admin_dlc_and_news_cms(): void
    {
        $this->migrateMemory();
        \Illuminate\Support\Facades\Cache::flush();

        $admin = 'https://admin.'.parse_url(config('app.url'), PHP_URL_HOST);
        $api = config('app.url').'/api/failoria/';

        $creatorToken = $this->postJson($api.'auth/register', [
            'login' => 'Monsory',
            'password' => 'creator-monsory-pass',
        ])->assertOk()->json('token');
        $uid = (int) $this->withToken($creatorToken)->getJson($api.'me')->json('id');

        // Approve a Valkyrie game device token
        $rawDeviceToken = 'device-secret-token-alpha-01';
        $digest = hash('sha256', $rawDeviceToken);
        $this->withToken($creatorToken)->postJson($api.'approve', ['key' => $digest])->assertOk();

        // 1. Initial upload -> created (rev 1)
        $payloadV1 = json_encode(['v' => 2, 'scene' => 'ch1_tavern', 'gold' => 120]);
        $this->withToken($rawDeviceToken)->putJson($api.'device/saves/1/slot_1', [
            'format_version' => 2,
            'base_revision' => 0,
            'chapter' => 'Chapter 1 · Tavern',
            'progress_pct' => 25,
            'playtime_sec' => 1800,
            'client_saved_at' => '2026-12-31T20:00:00Z',
            'device_name' => 'Android Pixel',
            'payload' => $payloadV1,
        ])->assertOk()
            ->assertJsonPath('status', 'created')
            ->assertJsonPath('save.revision', 1);

        // 2. Identical retry -> unchanged (rev remains 1)
        $this->withToken($rawDeviceToken)->putJson($api.'device/saves/1/slot_1', [
            'format_version' => 2,
            'base_revision' => 0,
            'chapter' => 'Chapter 1 · Tavern',
            'progress_pct' => 25,
            'client_saved_at' => '2026-12-31T20:00:00Z',
            'payload' => $payloadV1,
        ])->assertOk()
            ->assertJsonPath('status', 'unchanged')
            ->assertJsonPath('save.revision', 1);

        // 3. Second device advances slot to rev 2
        $payloadV2 = json_encode(['v' => 2, 'scene' => 'ch2_guild', 'gold' => 350]);
        $this->withToken($rawDeviceToken)->putJson($api.'device/saves/1/slot_1', [
            'format_version' => 2,
            'base_revision' => 1,
            'chapter' => 'Chapter 2 · Guild Hall',
            'progress_pct' => 55,
            'client_saved_at' => '2026-12-31T21:00:00Z',
            'device_name' => 'Windows PC',
            'payload' => $payloadV2,
        ])->assertOk()
            ->assertJsonPath('status', 'updated')
            ->assertJsonPath('save.revision', 2);

        // 4. Stale offline device retries with base_revision=1 -> 409 Conflict, does NOT overwrite rev 2!
        $payloadOffline = json_encode(['v' => 2, 'scene' => 'ch1_forest', 'gold' => 210]);
        $this->withToken($rawDeviceToken)->putJson($api.'device/saves/1/slot_1', [
            'format_version' => 2,
            'base_revision' => 1,
            'chapter' => 'Chapter 1 · Forest',
            'progress_pct' => 35,
            'client_saved_at' => '2026-12-31T20:45:00Z',
            'device_name' => 'Android Pixel',
            'payload' => $payloadOffline,
        ])->assertStatus(409)
            ->assertJsonPath('status', 'conflict')
            ->assertJsonPath('server.revision', 2)
            ->assertJsonPath('server.chapter', 'Chapter 2 · Guild Hall')
            ->assertJsonPath('client.chapter', 'Chapter 1 · Forest');

        // Verify server copy is still rev 2
        $this->withToken($rawDeviceToken)->getJson($api.'device/saves/1/slot_1')
            ->assertOk()
            ->assertJsonPath('revision', 2)
            ->assertJsonPath('payload', $payloadV2);

        // 5. Resolve conflict with keep_client -> archives server copy to backups and writes rev 3
        $backupId = $this->withToken($rawDeviceToken)->putJson($api.'device/saves/1/slot_1', [
            'format_version' => 2,
            'base_revision' => 1,
            'chapter' => 'Chapter 1 · Forest',
            'progress_pct' => 35,
            'client_saved_at' => '2026-12-31T20:45:00Z',
            'payload' => $payloadOffline,
            'resolution' => 'keep_client',
        ])->assertOk()
            ->assertJsonPath('status', 'resolved_client')
            ->assertJsonPath('save.revision', 3)
            ->json('backup_id');

        $this->assertGreaterThan(0, $backupId);

        // 6. Player views cloud saves & restores archived Chapter 2 backup from /account web API
        $this->withToken($creatorToken)->getJson($api.'saves')
            ->assertOk()
            ->assertJsonPath('slots.0.revision', 3)
            ->assertJsonPath('backups.0.chapter', 'Chapter 2 · Guild Hall');

        $this->withToken($creatorToken)->postJson($api.'saves/backups/'.$backupId.'/restore')
            ->assertOk()
            ->assertJsonPath('save.chapter', 'Chapter 2 · Guild Hall')
            ->assertJsonPath('save.revision', 4);

        // 7. Admin DLC Manager (grant + list + revoke valid VEP1 test package)
        $dlcDir = storage_path('app/private/dlc');
        \Illuminate\Support\Facades\File::ensureDirectoryExists($dlcDir);
        $dlcSlug = 'test_dlc_'.substr(md5((string) microtime(true)), 0, 6);
        $veaPath = "{$dlcDir}/{$dlcSlug}.vea";
        $vepPath = "{$dlcDir}/{$dlcSlug}.vep";
        file_put_contents($veaPath, json_encode([
            'format' => 'Valkyrie DLC',
            'version' => 1,
            'game' => 'failoria',
            'id' => $dlcSlug,
            'package' => "{$dlcSlug}.vep",
        ]));
        file_put_contents($vepPath, 'VEP1'.str_repeat('X', 64));
        $vepHash = hash_file('sha256', $vepPath);

        try {
            $this->withToken($creatorToken)->getJson($admin.'/dlc')
                ->assertOk()
                ->assertSee($dlcSlug);

            $this->withToken($creatorToken)->postJson($admin.'/dlc/grant', [
                'user_id' => $uid,
                'slug' => $dlcSlug,
            ])->assertOk()->assertJsonPath('digest', $vepHash);

            $this->withToken($creatorToken)->deleteJson($admin."/dlc/{$uid}/{$dlcSlug}")
                ->assertOk()->assertJsonPath('ok', true);
        } finally {
            @unlink($veaPath);
            @unlink($vepPath);
            @unlink("{$dlcDir}/{$vepHash}.vep");
        }

        // 8. Admin News CMS + Custom Cover Upload -> Public /api/failoria/news
        $fakeBad = \Illuminate\Http\UploadedFile::fake()->createWithContent('evil.txt', 'not-an-image');
        $this->withToken($creatorToken)->post($admin.'/news/cover', ['image' => $fakeBad], ['Accept' => 'application/json'])
            ->assertStatus(422);

        $pngBytes = file_get_contents(public_path('art/valkyrie-gold.png'));
        $uploadFile = \Illuminate\Http\UploadedFile::fake()->createWithContent('banner.png', $pngBytes);
        $uploaded = $this->withToken($creatorToken)->post($admin.'/news/cover', ['image' => $uploadFile], ['Accept' => 'application/json'])
            ->assertOk()
            ->json();
        $customCover = $uploaded['cover'];
        $this->assertMatchesRegularExpression('/^u-[a-f0-9]{16}\.png$/', $customCover);
        $this->assertSame('/api/failoria/news/cover/'.$customCover, $uploaded['cover_url']);

        try {
            // Nonexistent custom cover ID is rejected
            $this->withToken($creatorToken)->postJson($admin.'/news', [
                'tag' => 'Failoria v0.22',
                'cover' => 'u-0000000000000000.png',
                'title_uk' => 'Неіснуюча обкладинка',
                'body_uk' => 'Тест відхилення неіснуючого файлу.',
            ])->assertStatus(422);

            $newsId = $this->withToken($creatorToken)->postJson($admin.'/news', [
                'tag' => 'Failoria v0.22',
                'cover' => $customCover,
                'title_uk' => 'Хмарні збереження готові',
                'title_ru' => 'Облачные сохранения готовы',
                'title_en' => 'Cloud Saves are live',
                'body_uk' => 'Синхронізація між ПК та Android із захистом від конфліктів.',
                'published' => true,
                'pinned' => true,
            ])->assertOk()
                ->assertJsonPath('cover', $customCover)
                ->assertJsonPath('cover_url', '/api/failoria/news/cover/'.$customCover)
                ->json('id');

            $this->getJson($api.'news')
                ->assertOk()
                ->assertJsonPath('0.title.2', 'Cloud Saves are live')
                ->assertJsonPath('0.cover_url', '/api/failoria/news/cover/'.$customCover);

            $this->get($api.'news/cover/'.$customCover)
                ->assertOk()
                ->assertHeader('Content-Type', 'image/png')
                ->assertHeader('X-Content-Type-Options', 'nosniff');

            $this->withToken($creatorToken)->getJson($admin.'/news')
                ->assertOk()
                ->assertSee($customCover);

            $this->withToken($creatorToken)->deleteJson($admin.'/news/'.$newsId)->assertOk();
        } finally {
            @unlink(\App\Http\Controllers\NewsController::coverDir().DIRECTORY_SEPARATOR.$customCover);
        }
    }

    public function test_seo_sitemap_security_headers_and_404(): void
    {
        $this->withoutVite()->get('/')
            ->assertOk()
            ->assertHeader('X-Content-Type-Options', 'nosniff')
            ->assertHeader('X-Frame-Options', 'SAMEORIGIN')
            ->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
            ->assertSee('og:title', false)
            ->assertSee('application/ld+json', false)
            ->assertSee('VideoGame', false)
            ->assertSee('cookie_banner_enabled', false)
            ->assertSee('/art/w/bg/cover.webp', false);

        $this->get('/sitemap.xml')
            ->assertOk()
            ->assertHeader('Content-Type', 'application/xml; charset=UTF-8')
            ->assertSee('<urlset', false)
            ->assertSee('/mods</loc>', false)
            ->assertSee('/wiki</loc>', false);

        $this->get('/non-existent-page-xyz')
            ->assertNotFound()
            ->assertSee('404', false)
            ->assertSee('Failoria', false);
    }

    public function test_full_admin_settings_legal_privacy_and_system_health(): void
    {
        $this->migrateMemory();
        \Illuminate\Support\Facades\Cache::flush();

        $admin = 'https://admin.'.parse_url(config('app.url'), PHP_URL_HOST);
        $api = config('app.url').'/api/failoria/';

        $creatorToken = $this->postJson($api.'auth/register', [
            'login' => 'Monsory',
            'password' => 'creator-monsory-pass',
        ])->assertOk()->json('token');

        $playerToken = $this->postJson($api.'auth/register', [
            'login' => 'regularplayer',
            'password' => 'player-secret-pass',
        ])->assertOk()->json('token');

        // 1. Strict validation rejects unsafe / malformed fields
        $this->withToken($creatorToken)->putJson($admin.'/settings', [
            'seo_same_as' => "https://discord.gg/failoria\nhttp://insecure.example",
        ])->assertStatus(422);

        $this->withToken($creatorToken)->putJson($admin.'/settings', [
            'announcement_url' => 'javascript:alert(1)',
        ])->assertStatus(422);

        $this->withToken($creatorToken)->putJson($admin.'/settings', [
            'legal_tax_id' => 'not-digits',
        ])->assertStatus(422);

        $this->withToken($creatorToken)->putJson($admin.'/settings', [
            'analytics_ga_id' => 'BAD-ID',
        ])->assertStatus(422);

        // 2. Save full Glendale-grade settings (SEO, Announcement, Stores, Legal Requisites including private phone)
        $this->withToken($creatorToken)->putJson($admin.'/settings', [
            'site_tagline' => 'Dark Fantasy RPG & Visual Novel',
            'seo_same_as' => "https://discord.gg/failoria\nhttps://x.com/failoriagame",
            'analytics_ga_id' => 'G-FAILORIA99',
            'maintenance_message' => 'Оновлюємо ігрові сервери до v0.23.',
            'announcement_enabled' => true,
            'announcement_text' => 'Доступна нова глава «Тіні Ешвейлу»!',
            'announcement_url' => '/app',
            'announcement_tone' => 'cyan',
            'play_store_enabled' => true,
            'play_store_url' => 'https://play.google.com/store/apps/details?id=com.gcdev.failoria',
            'play_store_badge' => 'preregister',
            'steam_url' => 'https://store.steampowered.com/app/999999/Failoria/',
            'itch_url' => 'https://gcdev.itch.io/failoria',
            'legal_operator' => 'ФОП Монсорі',
            'legal_email' => 'legal@failoria.sbs',
            'legal_address' => 'м. Київ, вул. Хрещатик, 1',
            'legal_country' => 'Україна',
            'legal_updated' => '2027-01-01',
            'legal_tax_id' => '1234567890',
            'legal_registry' => 'ЄДР №20270101',
            'legal_phone' => '+380671234567',
            'legal_tax_status' => 'Платник єдиного податку 3 групи',
        ])->assertOk()
            ->assertJsonPath('site_tagline', 'Dark Fantasy RPG & Visual Novel')
            ->assertJsonPath('announcement_enabled', true)
            ->assertJsonPath('play_store_badge', 'preregister')
            ->assertJsonPath('legal_tax_id', '1234567890')
            ->assertJsonPath('legal_phone', '+380671234567');

        // 3. Public pages reflect tagline, JSON-LD sameAs, announcement, store URLs, legal requisites,
        //    and NEVER expose private legal_phone!
        $site = rtrim((string) config('app.url'), '/');
        $homeHtml = $this->withoutVite()->get($site.'/')
            ->assertOk()
            ->assertSee('Dark Fantasy RPG &amp; Visual Novel', false)
            ->assertSee('https://discord.gg/failoria', false)
            ->assertSee('https://x.com/failoriagame', false)
            ->assertSee('announcement_enabled', false)
            ->assertSee('https://store.steampowered.com/app/999999/Failoria/', false)
            ->getContent();
        $this->assertStringNotContainsString('+380671234567', $homeHtml);

        $privacyHtml = $this->withoutVite()->get($site.'/privacy')
            ->assertOk()
            ->assertSee('ФОП Монсорі', false)
            ->assertSee('1234567890', false)
            ->assertSee('ЄДР №20270101', false)
            ->assertSee('м. Київ, вул. Хрещатик, 1', false)
            ->getContent();
        $this->assertStringNotContainsString('+380671234567', $privacyHtml);

        // 4. Non-admin player gets 403 on system health & operations
        $this->withToken($playerToken)->getJson($admin.'/system/health')->assertForbidden();
        $this->withToken($playerToken)->postJson($admin.'/system/cache-clear')->assertForbidden();
        $this->withToken($playerToken)->postJson($admin.'/integrations/test')->assertForbidden();

        // 5. System health, cache clear, log clear, and integrations self-test work & record audit log
        $this->withToken($creatorToken)->getJson($admin.'/system/health')
            ->assertOk()
            ->assertJsonPath('database.ok', true)
            ->assertJsonStructure([
                'runtime' => ['php', 'laravel', 'env', 'upload_max', 'post_max', 'memory_limit'],
                'database' => ['ok', 'driver', 'latency_ms', 'tables'],
                'storage' => ['storage_writable', 'cache_writable', 'covers_dir_ready'],
                'queue' => ['pending', 'failed_total', 'failed'],
                'log' => ['size_kb', 'entries'],
                'integrations',
            ]);

        $this->withToken($creatorToken)->postJson($admin.'/system/cache-clear')
            ->assertOk()
            ->assertJsonPath('ok', true);

        $this->withToken($creatorToken)->postJson($admin.'/system/log-clear')
            ->assertOk()
            ->assertJsonPath('ok', true);

        $this->withToken($creatorToken)->postJson($admin.'/integrations/test')
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonCount(4, 'checks');

        $auditActions = collect($this->withToken($creatorToken)->getJson($admin.'/audit')->assertOk()->json('logs'))
            ->pluck('action')->all();
        $this->assertContains('system.cache_cleared', $auditActions);
        $this->assertContains('system.log_cleared', $auditActions);
        $this->assertContains('integrations.tested', $auditActions);

        \Illuminate\Support\Facades\Cache::flush();
    }
}
