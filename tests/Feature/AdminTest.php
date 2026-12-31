<?php

namespace Tests\Feature;

use App\Services\PortalIdentity;
use Tests\TestCase;

class AdminTest extends TestCase
{
    public function test_admin_data_requires_an_allowed_portal_uid_on_every_request(): void
    {
        $admin = 'https://admin.'.parse_url(config('app.url'), PHP_URL_HOST);
        config(['services.admin_ids' => ['admin-user']]);
        $this->mock(PortalIdentity::class, function ($mock) {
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
        config(['services.admin_ids' => []]);
        $this->withToken('admin')->getJson($admin.'/overview')->assertForbidden();
        $this->getJson(config('app.url').'/overview')->assertNotFound();
    }
}
