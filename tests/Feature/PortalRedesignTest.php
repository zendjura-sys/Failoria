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
}
