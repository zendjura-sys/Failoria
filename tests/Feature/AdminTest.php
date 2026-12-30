<?php

namespace Tests\Feature;

use App\Services\FirebaseIdentity;
use Tests\TestCase;

class AdminTest extends TestCase
{
    public function test_admin_data_requires_an_allowed_firebase_uid_on_every_request(): void
    {
        $admin = 'https://admin.'.parse_url(config('app.url'), PHP_URL_HOST);
        config(['services.firebase_admin_uids' => ['admin-user']]);
        $this->mock(FirebaseIdentity::class, function ($mock) {
            $mock->shouldReceive('verifiedUid')->with('invalid')->andReturn(null);
            $mock->shouldReceive('verifiedUid')->with('member')->andReturn('normal-user');
            $mock->shouldReceive('verifiedUid')->with('admin')->andReturn('admin-user');
        });
        $this->withoutVite()->get($admin.'/')->assertViewHas('page', 'admin')->assertDontSee('admin-user');
        $this->getJson($admin.'/overview')->assertUnauthorized();
        $this->withToken('invalid')->getJson($admin.'/overview')->assertUnauthorized();
        $this->withToken('member')->getJson($admin.'/overview')->assertForbidden();
        $this->withToken('admin')->getJson($admin.'/overview')->assertOk()
            ->assertJsonPath('wiki', 19)->assertHeader('Cache-Control', 'no-store, private');
        config(['services.firebase_admin_uids' => []]);
        $this->withToken('admin')->getJson($admin.'/overview')->assertForbidden();
        $this->getJson(config('app.url').'/overview')->assertNotFound();
    }
}
