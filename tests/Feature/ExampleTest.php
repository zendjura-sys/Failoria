<?php

namespace Tests\Feature;

// use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ExampleTest extends TestCase
{
    /**
     * A basic test example.
     */
    public function test_the_portal_returns_a_successful_response(): void
    {
        $response = $this->withoutVite()->get('/');

        $response->assertOk()
            ->assertViewIs('welcome')
            ->assertSee('https://failoria.sbs/')
            ->assertSee('id="app"', false);
    }

    public function test_public_pages_can_be_opened_directly(): void
    {
        foreach (['mods', 'community', 'wiki', 'docs', 'developers', 'rules', 'privacy', 'account'] as $page) {
            $this->withoutVite()->get('/'.$page)
                ->assertOk()
                ->assertViewHas('page', $page)
                ->assertSee('https://failoria.sbs/'.$page);
        }

        $this->get('/unknown')->assertNotFound();
    }
}
