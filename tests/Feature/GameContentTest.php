<?php

namespace Tests\Feature;

use App\Services\PortalIdentity;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class GameContentTest extends TestCase
{
    private string $secret;

    private function packet(int $revision, array $files, array $over = []): string
    {
        $rows = [];
        foreach ($files as $path => $bytes) {
            $rows[] = [$path, strlen($bytes), hash('sha256', $bytes)];
        }
        $body = json_encode($over + ['format' => 3, 'game' => 'failoria', 'revision' => $revision, 'version' => '0.'.$revision, 'engine' => 1, 'files' => $rows]);

        return sodium_crypto_sign_detached($body, $this->secret).$body;
    }

    public function test_signed_update_reaches_players_and_nothing_else_does(): void
    {
        Storage::fake('local');
        $pair = sodium_crypto_sign_keypair();
        $this->secret = sodium_crypto_sign_secretkey($pair);
        $site = config('app.url').'/game-content';
        $admin = 'https://admin.'.parse_url(config('app.url'), PHP_URL_HOST).'/content-update';
        $post = fn (string $packet) => $this->call('POST', $site.'/publish', [], [], [], ['HTTP_ACCEPT' => 'application/json'], $packet);
        $put = fn (string $sha, int $at, string $bytes) => $this->call('PUT', $site.'/publish/objects/'.$sha.'?at='.$at, [], [], [], ['HTTP_ACCEPT' => 'application/json'], $bytes);
        $one = ['game.lua' => 'return 1', 'images/a b.webp' => str_repeat('x', 30)];

        $this->get($site.'/manifest.bin')->assertNotFound();
        $post($this->packet(5, $one))->assertUnprocessable(); // Ключа ще немає.
        $this->getJson($admin)->assertUnauthorized();
        $this->putJson($admin.'/key', ['key' => str_repeat('a', 64)])->assertUnauthorized();

        config(['services.admin_ids' => ['publisher']]);
        $this->mock(PortalIdentity::class)->shouldReceive('verifiedUid')->andReturn('publisher');
        $this->withToken('test')->putJson($admin.'/key', ['key' => 'short'])->assertUnprocessable();
        $this->putJson($admin.'/key', ['key' => bin2hex(sodium_crypto_sign_publickey($pair))])->assertOk()->assertJsonPath('current', null);

        $first = $this->packet(5, $one);
        $post(str_repeat('!', 64).substr($first, 64))->assertUnprocessable();
        $post($this->packet(5, $one, ['game' => 'other']))->assertUnprocessable();
        $script = hash('sha256', $one['game.lua']);
        $picture = hash('sha256', $one['images/a b.webp']);
        $put($script, 0, $one['game.lua'])->assertNotFound(); // Спершу список.
        $post($first)->assertOk()->assertJsonPath('published', false)->assertJsonCount(2, 'missing');
        $this->get($site.'/manifest.bin')->assertNotFound();
        $put(hash('sha256', 'чуже'), 0, 'чуже')->assertNotFound();
        $put($script, 0, 'return 2')->assertUnprocessable();
        $put($script, 0, $one['game.lua'])->assertOk();
        $put($picture, 10, 'x')->assertStatus(409);
        $put($picture, 0, str_repeat('x', 20))->assertOk();
        $post($first)->assertJsonPath('missing', [$picture]);
        $put($picture, 20, str_repeat('x', 11))->assertStatus(409);
        $put($picture, 20, str_repeat('x', 10))->assertOk();
        $post($first)->assertOk()->assertJsonPath('published', true)->assertJsonPath('version', '0.5');
        $this->assertSame($first, $this->get($site.'/manifest.bin')->assertOk()->getContent());
        $this->assertSame($one['game.lua'], file_get_contents($this->get($site.'/objects/'.$script)->assertOk()->baseResponse->getFile()->getPathname()));
        $post($first)->assertOk()->assertJsonPath('fresh', false);

        // Друге оновлення просить лише нове, старе не повертається, файли передостаннього ще лежать.
        $send = function (int $revision, string $text) use ($one, $post, $put) {
            $next = $this->packet($revision, ['game.lua' => $text] + $one);
            $post($next)->assertJsonPath('missing', [hash('sha256', $text)]);
            $put(hash('sha256', $text), 0, $text)->assertOk();
            $post($next)->assertJsonPath('published', true);
        };
        $send(6, 'return 2');
        $post($first)->assertUnprocessable();
        $this->get($site.'/objects/'.$script)->assertOk();
        $send(7, 'return 3');
        $this->get($site.'/objects/'.$script)->assertNotFound();
        $this->get($site.'/objects/'.$picture)->assertOk();
        $this->getJson($admin)->assertJsonPath('current.version', '0.7')->assertJsonPath('current.files', 2);
        $this->deleteJson($admin)->assertOk()->assertJsonPath('current', null);
        $this->get($site.'/manifest.bin')->assertNotFound();
    }
}
