<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class PlayerTest extends TestCase
{
    use DatabaseTransactions;

    public function test_identity_game_and_library(): void
    {
        if (config('database.default') === 'sqlite' && config('database.connections.sqlite.database') === ':memory:') {
            $this->artisan('migrate')->assertExitCode(0);
        }
        $api = config('app.url').'/api/failoria/';
        $login = ['login' => 'TestUser', 'password' => 'only-local-test'];
        $owner = $this->postJson($api.'auth/register', $login)->assertOk()->json('token');
        $this->postJson($api.'auth/login', $login)->assertOk();
        $this->postJson($api.'auth/login', ['login' => 'TestUser', 'password' => 'wrong-password'])->assertUnauthorized();
        $this->withToken($owner)->getJson($api.'me')->assertJsonPath('name', 'TestUser');
        config(['services.discord.client_id' => 'test', 'services.discord.client_secret' => 'test']);
        Http::fake(['discord.com/api/oauth2/token' => Http::response(['access_token' => 'demo']),
            'discord.com/api/users/@me' => Http::response(['id' => '123456789012345678', 'username' => 'Tester'])]);
        $state = $this->postJson($api.'auth/discord')->assertOk()->json('state');
        $this->postJson($api.'auth/callback', ['state' => $state, 'code' => 'mock'])->assertJsonPath('linked', true);
        $this->postJson($api.'auth/callback', ['state' => $state, 'code' => 'mock'])->assertUnauthorized();
        $this->withHeaders(['Authorization' => '']);
        $state = $this->postJson($api.'auth/discord')->assertOk()->json('state');
        $discord = $this->postJson($api.'auth/callback', ['state' => $state, 'code' => 'mock'])->assertOk()->json('token');
        $this->withToken($discord)->getJson($api.'me')->assertJsonPath('name', 'TestUser');
        $reader = $this->postJson($api.'auth/register', ['login' => 'Reader', 'password' => 'another-password'])->assertOk()->json('token');
        $upload = function ($token, $version, $extra = []) use ($api) {
            $file = tempnam(sys_get_temp_dir(), 'archive');
            $zip = new \ZipArchive;
            $zip->open($file, \ZipArchive::OVERWRITE);
            $zip->addFromString('mod.json', json_encode($extra + ['id' => 'test-mod', 'version' => $version, 'game' => 'wrong-system',
                'format' => 1, 'about' => 'Test', 'name' => 'Branch', 'plot' => 'Story', 'scenarios' => 'Paths']));
            $zip->addFromString('images/valley.png', base64_decode('iVBORw0KGgoAAAANSUhEUgAAABAAAAAJCAIAAAC0SDtlAAAAF0lEQVR4nGNkYGhgIAUwkaR6VAOtNAAA7DoAki4VukMAAAAASUVORK5CYII='));
            $zip->addFromString('story/main.txt', "label start\nscene pier\nsound bell\n> Hello\nchoice Which?\n* Home -> home\nlabel home\nscene valley\n> Done\nend");
            $zip->close();
            $raw = file_get_contents($file);
            unlink($file);

            return $this->call('POST', $api.'catalog', [], [], [], ['CONTENT_TYPE' => 'application/zip',
                'HTTP_ACCEPT' => 'application/json', 'HTTP_AUTHORIZATION' => 'Bearer '.$token], $raw);
        };
        if (! config('services.mod_compiler')) {
            $this->markTestSkipped('Set FAILORIA_MOD_COMPILER to the game-g50 ModKit compiler for the upload test.');
        }
        $upload($owner, 1, ['plot' => str_repeat('x', 1048577)])->assertStatus(413);
        $upload($owner, 1)->assertOk();
        $upload($reader, 2)->assertForbidden();
        $upload($owner, 1)->assertConflict();
        $this->withToken($reader)->putJson($api.'library/test-mod')->assertOk();
        $upload($owner, 1, ['id' => 'incompatible', 'conflicts' => ['test-mod']])->assertOk();
        $this->putJson($api.'library/incompatible')->assertConflict();
        $device = bin2hex(random_bytes(32));
        $this->postJson($api.'approve', ['key' => hash('sha256', $device)])->assertOk();
        $this->withToken($device)->postJson($api.'device/hello')->assertJsonPath('first', true);
        $this->postJson($api.'device/hello')->assertJsonPath('first', false);
        $sync = $this->postJson($api.'device/sync')
            ->assertJsonPath('mods.0.story.nodes.0.scene', 'pier')
            ->assertJsonPath('mods.0.story.nodes.0.effect', 'bell')
            ->assertJsonPath('mods.0.story.nodes.1.choices.0.target', 3);
        $this->assertStringStartsWith('webp:', $sync->json('mods.0.story.media')['images/valley.png']);
        $key = $sync->json('mods.0.story.pack.hash');
        $params = ['slug' => 'test-mod', 'hash' => $key];
        $pack = $this->postJson($api.'device/pack', $params)->assertOk()->baseResponse->getFile();
        $this->assertSame($key, hash_file('sha256', $pack->getPathname()));
        $this->postJson($api.'device/pack', ['slug' => 'incompatible', 'hash' => $key])->assertNotFound();
        $sync->assertJsonPath('mods.0.story.nodes.2.scene', 'images/valley.png');
        $this->postJson($api.'device/sync', ['revision' => $sync->json('revision')])->assertJsonMissingPath('mods');
        $upload($owner, 2)->assertOk();
        $this->postJson($api.'device/sync', ['revision' => $sync->json('revision')])->assertJsonPath('mods.0.version', '2');
        $this->withToken($owner)->deleteJson($api.'catalog/test-mod')->assertOk();
        $this->withHeaders(['Authorization' => ''])->getJson($api.'catalog')->assertJsonMissing(['id' => 'test-mod']);
        $this->withToken($device)->postJson($api.'device/sync')->assertJsonPath('mods.0.version', '2');
        $this->withToken($reader)->deleteJson($api.'library/test-mod')->assertOk();
        $this->withToken($device)->postJson($api.'device/sync')->assertJsonPath('mods', []);
        $this->postJson($api.'device/pack', $params)->assertNotFound();
        $uid = \App\Models\User::where('login', 'Reader')->firstOrFail()->id;
        $grants = \Illuminate\Support\Facades\DB::table('dlc_grants');
        $dlc = ['kind' => 'dlc', 'slug' => 'bonus', 'hash' => str_repeat('a', 64)];
        $this->postJson($api.'device/pack', $dlc)->assertNotFound();
        $grants->insert(['user_id' => $uid, 'slug' => 'bonus', 'digest' => $dlc['hash'], 'bytes' => 512]);
        $revision = $this->postJson($api.'device/sync')->assertJsonPath('dlc.0.id', 'bonus')->json('revision');
        $this->artisan('failoria:dlc', ['user' => (string) $uid, 'id' => 'bonus', '--revoke' => true])->assertExitCode(0);
        $this->postJson($api.'device/sync', ['revision' => $revision])->assertJsonPath('dlc', []);
        $this->postJson($api.'device/pack', $dlc)->assertNotFound();
        $this->postJson($api.'device/logout')->assertOk();
        $this->postJson($api.'device/hello')->assertUnauthorized();
    }
}
