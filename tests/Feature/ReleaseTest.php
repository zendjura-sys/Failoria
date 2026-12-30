<?php

namespace Tests\Feature;

use App\Services\FirebaseIdentity;
use App\Services\ReleaseCatalog;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

class ReleaseTest extends TestCase
{
    public function test_release_workflow(): void
    {
        Storage::fake('local');
        $admin = 'https://admin.'.parse_url(config('app.url'), PHP_URL_HOST).'/releases';
        $site = config('app.url').'/app';
        config(['services.firebase_admin_uids' => ['publisher'], 'app.android_url' => null]);
        $this->get($site)->assertOk()->assertViewHas('release');
        $this->putJson($admin, [])->assertUnauthorized();
        $this->mock(FirebaseIdentity::class)->shouldReceive('verifiedUid')->andReturn('publisher');
        $this->withToken('test');
        $this->putJson($admin, ['links' => ['apk' => 'javascript:test']])->assertUnprocessable();
        $this->putJson($admin, ['links' => ['windows' => 'https://example.org/file.zip'], 'version' => '0.22'])->assertOk();
        $base = ['upload_id' => Str::uuid()->toString(), 'name' => 'game.zip', 'total' => 2];
        $send = fn ($i, $bytes) => $this->postJson($admin.'/windows', $base + [
            'index' => $i, 'chunk' => UploadedFile::fake()->createWithContent('part.bin', $bytes),
        ]);
        $send(1, 'late')->assertStatus(409);
        $chunk = str_repeat('A', ReleaseCatalog::CHUNK);
        $send(0, $chunk)->assertJsonPath('complete', false);
        $sha = hash('sha256', $chunk.'tail');
        $send(1, 'tail')->assertJsonPath('files.windows.sha256', $sha);
        $this->get($site.'/files/windows/'.$sha)->assertDownload('game.zip');
        $this->deleteJson($admin.'/windows/'.$sha)->assertOk()->assertJsonPath('links.windows', 'https://example.org/file.zip');
        $this->get($site.'/files/windows/'.$sha)->assertNotFound();
    }
}
