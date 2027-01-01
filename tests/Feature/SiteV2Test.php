<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class SiteV2Test extends TestCase
{
    use DatabaseTransactions;

    private const API = '/api/failoria/';

    private string $admin;

    protected function setUp(): void
    {
        parent::setUp();
        if (config('database.connections.sqlite.database') === ':memory:') {
            $this->artisan('migrate')->assertExitCode(0);
        }
        $this->admin = 'https://admin.'.(parse_url(config('app.url'), PHP_URL_HOST) ?: 'failoria.sbs');
    }

    /** @return array{0:int,1:string} */
    private function player(string $login, string $role = 'player'): array
    {
        $token = $this->postJson(self::API.'auth/register', ['login' => $login, 'password' => 'long-password-1', 'email' => $login.'@example.com'])->assertOk()->json('token');
        $id = (int) DB::table('users')->where('login', strtolower($login))->value('id');
        DB::table('users')->where('id', $id)->update(['role' => $role]);

        return [$id, $token];
    }

    private function mod(int $owner, string $slug = 'lantern'): void
    {
        DB::table('mods')->insert(['slug' => $slug, 'user_id' => $owner, 'version' => 1, 'meta' => json_encode(['id' => $slug, 'name' => 'Lantern', 'version' => 1, 'requires' => [], 'conflicts' => []]),
            'story' => '{}', 'created_at' => now(), 'updated_at' => now()]);
    }

    public function test_reviews_need_the_mod_in_the_library_and_feed_the_rating(): void
    {
        [$author, $authorToken] = $this->player('Author1');
        [, $fan] = $this->player('Fan1');
        [, $staff] = $this->player('Staff1', 'moderator');
        $this->mod($author);
        $url = self::API.'catalog/lantern/reviews';

        $this->withToken($fan)->putJson($url, ['stars' => 5])->assertStatus(409);
        $this->withToken($authorToken)->putJson($url, ['stars' => 5])->assertForbidden();
        $this->withToken($fan)->putJson(self::API.'library/lantern')->assertOk();
        $this->withToken($fan)->putJson($url, ['stars' => 9])->assertUnprocessable();
        $this->withToken($fan)->putJson($url, ['stars' => 4, 'body' => 'Гарно'])->assertOk()->assertJsonPath('0.mine', true);
        $id = $this->withToken($fan)->putJson($url, ['stars' => 2, 'body' => 'Передумав'])->assertOk()->assertJsonCount(1)->json('0.id');
        $this->getJson(self::API.'catalog/lantern')->assertJsonPath('rating', 2)->assertJsonPath('reviews', 1);

        $this->withToken($authorToken)->postJson(self::API.'reports', ['kind' => 'review', 'target' => (string) $id, 'reason' => 'abuse'])->assertOk();
        $this->withToken($authorToken)->postJson(self::API.'reports', ['kind' => 'review', 'target' => (string) $id, 'reason' => 'abuse'])->assertOk();
        $queue = $this->withToken($staff)->getJson($this->admin.'/moderation')->assertOk()->assertJsonCount(1, 'reports');
        $this->withToken($staff)->putJson($this->admin.'/reviews/'.$id, ['hidden' => true])->assertOk();
        $this->withToken($staff)->putJson($this->admin.'/reports/'.$queue->json('reports.0.id'), ['status' => 'done'])->assertOk()->assertJsonPath('reports.0.status', 'done');
        $this->app['auth']->forgetGuards();
        $this->withHeaders(['Authorization' => ''])->getJson($url)->assertOk()->assertJsonCount(0);
        $this->getJson(self::API.'catalog/lantern')->assertJsonPath('rating', null);

        $this->withToken($staff)->putJson($this->admin.'/mods/lantern/feature', ['featured' => true])->assertOk();
        $this->getJson(self::API.'creators/'.$author)->assertOk()->assertJsonPath('mods.0.featured', true)->assertJsonMissingPath('email');
        $this->withToken($fan)->getJson($this->admin.'/moderation')->assertForbidden();
    }

    public function test_polls_roadmap_faq_and_hero_votes(): void
    {
        [, $admin] = $this->player('Boss1', 'admin');
        [, $moderator] = $this->player('Helper1', 'moderator');
        [, $fan] = $this->player('Voter1');
        $poll = ['data' => ['title' => ['Куди далі?', '', ''], 'options' => [['Столиця', '', ''], ['Гори', 'Горы', 'Mountains']], 'ends_at' => null]];
        $this->withToken($moderator)->postJson($this->admin.'/content/poll', $poll)->assertForbidden();
        $id = $this->withToken($admin)->postJson($this->admin.'/content/poll', $poll)->assertOk()->json('0.id');
        $this->withToken($admin)->postJson($this->admin.'/content/roadmap', ['data' => ['title' => ['Дія друга', '', ''], 'body' => ['Пишемо', '', ''], 'status' => 'doing']])->assertOk();
        $this->withToken($admin)->postJson($this->admin.'/content/faq', ['data' => ['title' => ['Є?', '', '']]])->assertUnprocessable();

        $this->withToken($fan)->putJson(self::API."vote/poll/$id", ['option' => 7])->assertUnprocessable();
        $this->withToken($fan)->putJson(self::API."vote/poll/$id", ['option' => 1])->assertOk();
        $this->withToken($fan)->putJson(self::API."vote/poll/$id", ['option' => 1])->assertOk()->assertJsonPath('results', [0, 1]);
        $this->withToken($fan)->putJson(self::API.'vote/hero', ['hero' => 'nobody'])->assertUnprocessable();
        $this->withToken($fan)->putJson(self::API.'vote/hero', ['hero' => 'elia'])->assertOk()->assertJsonPath('votes.elia', 1);
        $this->withToken($fan)->getJson(self::API.'site')->assertOk()
            ->assertJsonPath('polls.0.mine', 1)->assertJsonPath('polls.0.title.2', 'Куди далі?')
            ->assertJsonPath('roadmap.0.status', 'doing')->assertJsonPath('my_hero', 'elia');
    }

    public function test_support_tickets_from_guest_and_player(): void
    {
        Mail::fake();
        [, $fan] = $this->player('Asker1');
        [, $other] = $this->player('Other1');
        [, $staff] = $this->player('Agent1', 'moderator');
        $body = ['topic' => 'game', 'title' => 'Не йде звук', 'body' => 'Після оновлення немає музики.'];

        $this->withHeaders(['Authorization' => ''])->postJson(self::API.'tickets', $body)->assertUnprocessable();
        $this->postJson(self::API.'tickets', $body + ['email' => 'guest@example.com', 'website' => 'spam'])->assertOk();
        $this->assertSame(0, DB::table('support_tickets')->count());
        $this->postJson(self::API.'tickets', $body + ['email' => 'guest@example.com'])->assertOk()->assertJsonPath('id', null);
        $id = $this->withToken($fan)->postJson(self::API.'tickets', $body)->assertOk()->json('id');

        $this->withToken($other)->postJson(self::API."tickets/$id", ['body' => 'чуже'])->assertNotFound();
        $this->withToken($staff)->getJson($this->admin.'/tickets')->assertOk()->assertJsonCount(2);
        $this->withToken($staff)->putJson($this->admin."/tickets/$id", ['body' => 'Перевірте гучність.'])->assertOk()->assertJsonPath('mailed', true);
        $this->withToken($fan)->getJson(self::API.'tickets')->assertJsonPath('0.status', 'answered')->assertJsonPath('0.messages.1.staff', true);
        $this->withToken($fan)->postJson(self::API."tickets/$id", ['body' => 'Дякую!'])->assertOk()->assertJsonPath('status', 'open');
    }

    public function test_ban_password_export_and_account_removal(): void
    {
        [$bossId, $boss] = $this->player('Chief1', 'creator');
        [$modId, $mod] = $this->player('Guard1', 'moderator');
        [$id, $fan] = $this->player('Player1');

        $this->withToken($fan)->getJson(self::API.'me')->assertJsonPath('has_password', true);
        $this->withToken($fan)->putJson(self::API.'profile', ['avatar' => 'elia/joy'])->assertOk();
        $this->withToken($fan)->putJson(self::API.'profile', ['avatar' => '../secret'])->assertUnprocessable();
        $this->withToken($fan)->putJson(self::API.'account/password', ['current' => 'wrong', 'password' => 'another-long-1'])->assertForbidden();
        $this->withToken($fan)->putJson(self::API.'account/password', ['current' => 'long-password-1', 'password' => 'another-long-1'])->assertOk();
        $this->withToken($fan)->getJson(self::API.'account/export')->assertOk()->assertJsonPath('account.login', 'player1')->assertJsonMissingPath('account.password');

        $this->withToken($mod)->putJson($this->admin."/users/$bossId", ['banned' => true])->assertForbidden();
        $this->withToken($mod)->putJson($this->admin."/users/$modId", ['banned' => true])->assertUnprocessable();
        $this->withToken($mod)->putJson($this->admin."/users/$id", ['banned' => true, 'ban_reason' => 'Спам', 'note' => 'тест'])->assertOk()->assertJsonPath('ban_reason', 'Спам');
        $this->withToken($fan)->getJson(self::API.'me')->assertUnauthorized();
        $this->postJson(self::API.'auth/login', ['login' => 'Player1', 'password' => 'another-long-1'])->assertForbidden();
        $this->withToken($boss)->putJson($this->admin."/users/$id", ['banned' => false])->assertOk();
        $fan = $this->postJson(self::API.'auth/login', ['login' => 'Player1', 'password' => 'another-long-1'])->assertOk()->json('token');

        $this->mod($id, 'keeper');
        $this->withToken($fan)->deleteJson(self::API.'account', ['name' => 'Player1', 'password' => 'nope'])->assertForbidden();
        $this->withToken($fan)->deleteJson(self::API.'account', ['name' => 'Player1', 'password' => 'another-long-1'])->assertOk();
        $this->assertSame([null, null, 'Deleted player'], array_values((array) DB::table('users')->where('id', $id)->first(['login', 'email', 'name'])));
        $this->assertTrue(DB::table('mods')->where('slug', 'keeper')->exists());
        $this->withToken($boss)->deleteJson(self::API.'account', ['name' => 'Chief1', 'password' => 'long-password-1'])->assertForbidden();
        // Логін Творця не можна зайняти, коли на сайті вже є люди.
        $this->postJson(self::API.'auth/register', ['login' => 'Monsory', 'password' => 'long-password-1'])->assertStatus(409);
    }

    public function test_statistics_hold_only_daily_sums_and_csv_is_safe(): void
    {
        [, $admin] = $this->player('Numbers1', 'admin');
        $agent = ['User-Agent' => 'Mozilla/5.0 (Android 15) Mobile'];
        $this->withHeaders($agent)->postJson(self::API.'hit', ['page' => 'home'])->assertNoContent();
        $this->withHeaders($agent)->postJson(self::API.'hit', ['page' => 'wiki'])->assertNoContent();
        $this->withHeaders($agent)->postJson(self::API.'hit', ['page' => '<script>'])->assertNoContent();
        $this->withHeaders(['User-Agent' => 'Googlebot/2'])->postJson(self::API.'hit', ['page' => 'home'])->assertNoContent();
        $this->withToken($admin)->getJson($this->admin.'/stats?days=7')->assertOk()
            ->assertJsonPath('views.series.6', 2)->assertJsonPath('visitors.series.6', 1)->assertJsonPath('devices.0.name', 'mobile')->assertJsonCount(7, 'days');

        DB::table('users')->where('login', 'numbers1')->update(['name' => '=1+1']);
        $csv = $this->withToken($admin)->get($this->admin.'/export/users')->assertOk()->streamedContent();
        $this->assertStringContainsString("'=1+1", $csv);
        $this->withToken($admin)->getJson($this->admin.'/audit?action=export')->assertOk()->assertJsonPath('logs.0.target', 'users');
    }

    public function test_scheduled_news_waits_for_its_time(): void
    {
        [, $admin] = $this->player('Editor1', 'admin');
        $news = ['title_uk' => 'Майбутня новина', 'body_uk' => 'Ще не час.'];
        $slug = $this->withToken($admin)->postJson($this->admin.'/news', $news + ['published_at' => now()->addDay()->format('Y-m-d\TH:i')])->assertOk()->json('slug');
        $this->getJson(self::API.'news')->assertJsonMissing(['slug' => $slug]);
        $this->withoutVite()->get(str_replace('admin.', '', $this->admin).'/news/'.$slug)->assertNotFound();
        DB::table('portal_news')->where('slug', $slug)->update(['published_at' => now()->subMinute()]);
        $this->withoutVite()->get(str_replace('admin.', '', $this->admin).'/news/'.$slug)->assertOk()->assertSee('Майбутня новина');
    }
}
