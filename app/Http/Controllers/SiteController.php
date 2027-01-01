<?php

namespace App\Http\Controllers;

use App\Services\AdminAccess;
use App\Services\SiteStats;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** Публічні функції сайту: плани, опитування, голоси, відгуки, скарги, звернення. */
class SiteController extends Controller
{
    public const HEROES = ['elia', 'hero', 'toru', 'kaede_travel', 'flamira', 'marianna_travel', 'mirel', 'urara', 'sein', 'lisa', 'nei', 'soara',
        'roan', 'sebas', 'jonathan', 'king', 'healer', 'guard', 'cook', 'smith', 'merchant', 'tailor', 'goblin', 'archivist', 'fate',
        'elia_mini', 'panta', 'rozuke', 'spirit'];

    public const TOPICS = ['game', 'account', 'mods', 'idea', 'other'];

    public const REASONS = ['spam', 'abuse', 'adult', 'stolen', 'broken', 'other'];

    private const SLUG = '/^[a-z0-9][a-z0-9_-]{0,39}$/D';

    public function bundle(Request $r): array
    {
        $uid = AccountController::player($r, true)?->id;
        $rows = DB::table('portal_content')->where('published', true)->orderBy('sort')->orderBy('id')->get();
        $of = fn (string $type) => $rows->where('type', $type)
            ->map(fn ($x) => ['id' => (int) $x->id] + (json_decode($x->data, true) ?: []))->values();
        $polls = $of('poll')->filter(fn ($p) => empty($p['ends_at']) || $p['ends_at'] >= now()->toDateString())->values();

        return [
            'faq' => $of('faq')->all(),
            'roadmap' => $of('roadmap')->all(),
            'polls' => $polls->map(fn ($p) => $this->poll($p, $uid))->all(),
            'votes' => DB::table('hero_votes')->select('hero', DB::raw('COUNT(*) as n'))->groupBy('hero')->pluck('n', 'hero')->map(fn ($n) => (int) $n),
            'my_hero' => $uid ? DB::table('hero_votes')->where('user_id', $uid)->value('hero') : null,
        ];
    }

    private function poll(array $p, ?int $uid): array
    {
        $votes = DB::table('poll_votes')->where('poll_id', $p['id'])->select('option', DB::raw('COUNT(*) as n'))->groupBy('option')->pluck('n', 'option');
        $mine = $uid ? DB::table('poll_votes')->where(['poll_id' => $p['id'], 'user_id' => $uid])->value('option') : null;

        return $p + [
            'results' => array_map(fn ($i) => (int) ($votes[$i] ?? 0), array_keys($p['options'] ?? [])),
            'mine' => $mine === null ? null : (int) $mine,
        ];
    }

    public function hit(Request $r)
    {
        SiteStats::visit($r, (string) $r->input('page'));

        return response()->noContent();
    }

    public function voteHero(Request $r): array
    {
        $uid = AccountController::player($r)->id;
        $r->validate(['hero' => ['required', Rule::in(self::HEROES)]]);
        DB::table('hero_votes')->updateOrInsert(['user_id' => $uid], ['hero' => $r->hero, 'updated_at' => now()]);

        return ['my_hero' => $r->hero, 'votes' => $this->bundle($r)['votes']];
    }

    public function votePoll(Request $r, int $id): array
    {
        $uid = AccountController::player($r)->id;
        $row = DB::table('portal_content')->where(['id' => $id, 'type' => 'poll', 'published' => true])->first();
        abort_unless($row, 404);
        $poll = ['id' => $id] + json_decode($row->data, true);
        abort_if(! empty($poll['ends_at']) && $poll['ends_at'] < now()->toDateString(), 409);
        $r->validate(['option' => ['required', 'integer', 'min:0', 'max:'.(count($poll['options']) - 1)]]);
        DB::table('poll_votes')->updateOrInsert(['poll_id' => $id, 'user_id' => $uid], ['option' => (int) $r->option]);

        return $this->poll($poll, $uid);
    }

    private function listedMod(string $slug): object
    {
        $mod = preg_match(self::SLUG, $slug) ? DB::table('mods')->where('slug', $slug)->where('listed', true)->first(['slug', 'user_id']) : null;
        abort_unless($mod, 404);

        return $mod;
    }

    public function reviews(Request $r, string $slug): array
    {
        $uid = AccountController::player($r, true)?->id;
        $this->listedMod($slug);

        return DB::table('mod_reviews as v')->join('users as u', 'u.id', '=', 'v.user_id')
            ->where('v.slug', $slug)
            ->where(fn ($q) => $q->where('v.hidden', false)->when($uid, fn ($w) => $w->orWhere('v.user_id', $uid)))
            ->orderByDesc('v.updated_at')->limit(100)
            ->get(['v.id', 'v.stars', 'v.body', 'v.hidden', 'v.updated_at', 'v.user_id', 'u.name', 'u.avatar'])
            ->map(fn ($v) => [
                'id' => (int) $v->id, 'stars' => (int) $v->stars, 'body' => $v->body, 'author' => $v->name, 'avatar' => $v->avatar,
                'mine' => $v->user_id === $uid, 'hidden' => (bool) $v->hidden, 'date' => substr((string) $v->updated_at, 0, 10),
            ])->all();
    }

    public function review(Request $r, string $slug): array
    {
        $uid = AccountController::player($r)->id;
        $mod = $this->listedMod($slug);
        if ($r->isMethod('delete')) {
            DB::table('mod_reviews')->where(['slug' => $slug, 'user_id' => $uid])->delete();

            return $this->reviews($r, $slug);
        }
        $data = $r->validate(['stars' => ['required', 'integer', 'between:1,5'], 'body' => ['sometimes', 'nullable', 'string', 'max:1200']]);
        abort_if($mod->user_id === $uid, 403);
        // Оцінює лише той, хто додав мод собі.
        abort_unless(DB::table('mod_library')->where(['slug' => $slug, 'user_id' => $uid])->exists(), 409);
        $key = ['slug' => $slug, 'user_id' => $uid];
        $values = ['stars' => $data['stars'], 'body' => trim((string) ($data['body'] ?? '')), 'updated_at' => now()];
        if (! DB::table('mod_reviews')->where($key)->update($values)) {
            DB::table('mod_reviews')->insertOrIgnore($key + $values + ['created_at' => now()]);
        }

        return $this->reviews($r, $slug);
    }

    public function report(Request $r): array
    {
        $uid = AccountController::player($r)->id;
        $data = $r->validate([
            'kind' => ['required', Rule::in(['mod', 'review'])],
            'target' => ['required', 'string', 'max:48'],
            'reason' => ['required', Rule::in(self::REASONS)],
            'body' => ['sometimes', 'nullable', 'string', 'max:1000'],
        ]);
        if ($data['kind'] === 'mod') {
            $this->listedMod($data['target']);
        } else {
            abort_unless(ctype_digit($data['target']) && DB::table('mod_reviews')->where('id', (int) $data['target'])->exists(), 404);
        }
        $key = ['kind' => $data['kind'], 'target' => $data['target'], 'user_id' => $uid, 'status' => 'open'];
        if (! DB::table('portal_reports')->where($key)->exists()) {
            DB::table('portal_reports')->insert($key + ['reason' => $data['reason'], 'body' => trim((string) ($data['body'] ?? '')),
                'created_at' => now(), 'updated_at' => now()]);
        }

        return ['ok' => true];
    }

    public function creator(Request $r, int $id): array
    {
        $uid = AccountController::player($r, true)?->id;
        $user = DB::table('users')->where('id', $id)->first(['id', 'name', 'avatar', 'created_at']);
        abort_unless($user && DB::table('mods')->where('user_id', $id)->where('listed', true)->exists(), 404);

        return [
            'id' => $id, 'name' => $user->name, 'avatar' => $user->avatar, 'since' => substr((string) $user->created_at, 0, 10),
            'mods' => ModController::listBy($id, $uid),
        ];
    }

    public function tickets(Request $r): array
    {
        $uid = AccountController::player($r)->id;

        return DB::table('support_tickets')->where('user_id', $uid)->orderByDesc('updated_at')->limit(50)->get()
            ->map(fn ($t) => self::ticketView($t))->all();
    }

    public static function ticketView(object $t): array
    {
        return [
            'id' => (int) $t->id, 'topic' => $t->topic, 'title' => $t->title, 'status' => $t->status,
            'created_at' => (string) $t->created_at, 'updated_at' => (string) $t->updated_at,
            'messages' => DB::table('support_messages')->where('ticket_id', $t->id)->orderBy('id')->limit(200)
                ->get(['staff', 'author', 'body', 'created_at'])
                ->map(fn ($m) => ['staff' => (bool) $m->staff, 'author' => $m->author, 'body' => $m->body, 'date' => (string) $m->created_at])->all(),
        ];
    }

    public function openTicket(Request $r): array
    {
        $player = AccountController::player($r, true);
        $data = $r->validate([
            'topic' => ['required', Rule::in(self::TOPICS)],
            'title' => ['required', 'string', 'min:3', 'max:140'],
            'body' => ['required', 'string', 'min:10', 'max:4000'],
            'email' => [Rule::requiredIf(! $player?->email), 'nullable', 'email', 'max:160'],
        ]);
        // Поле-пастка для ботів: людина його не бачить.
        if (filled($r->input('website'))) {
            return ['ok' => true];
        }
        abort_if($player && DB::table('support_tickets')->where('user_id', $player->id)->where('status', '!=', 'closed')->count() >= 5, 429);
        $id = DB::transaction(function () use ($player, $data) {
            $id = DB::table('support_tickets')->insertGetId([
                'user_id' => $player?->id, 'email' => strtolower(trim((string) ($data['email'] ?? ''))) ?: $player?->email,
                'topic' => $data['topic'], 'title' => trim($data['title']), 'created_at' => now(), 'updated_at' => now(),
            ]);
            self::say($id, false, $player?->name ?? '', $data['body']);

            return $id;
        });

        return ['ok' => true, 'id' => $player ? $id : null];
    }

    public static function say(int $ticket, bool $staff, string $author, string $body): void
    {
        DB::table('support_messages')->insert(['ticket_id' => $ticket, 'staff' => $staff, 'author' => mb_substr($author, 0, 64),
            'body' => trim($body), 'created_at' => now()]);
    }

    public function replyTicket(Request $r, int $id): array
    {
        $player = AccountController::player($r);
        $r->validate(['body' => ['required', 'string', 'min:1', 'max:4000']]);
        $ticket = DB::table('support_tickets')->where(['id' => $id, 'user_id' => $player->id])->first();
        abort_unless($ticket, 404);
        self::say($id, false, $player->name, $r->body);
        DB::table('support_tickets')->where('id', $id)->update(['status' => 'open', 'updated_at' => now()]);

        return self::ticketView(DB::table('support_tickets')->find($id));
    }

    public function changePassword(Request $r): array
    {
        $player = AccountController::player($r);
        $r->validate(['current' => ['nullable', 'string', 'max:72'], 'password' => ['required', 'string', 'min:10', 'max:72']]);
        abort_if(strlen($r->password) > 72 || ! $player->login, 422);
        abort_unless(! $player->password || password_verify((string) $r->current, $player->password), 403);
        $player->password = $r->password;
        $player->save();
        // Інші входи закриваємо: старий пароль міг знати хтось чужий.
        $player->tokens()->where('id', '!=', $player->currentAccessToken()->id)->delete();
        DB::table('game_devices')->where('user_id', $player->id)->delete();

        return ['ok' => true];
    }

    public function exportData(Request $r)
    {
        $player = AccountController::player($r);
        $mine = fn (string $table, array $cols) => DB::table($table)->where('user_id', $player->id)->get($cols)->all();
        $data = [
            'account' => ['id' => $player->id, 'name' => $player->name, 'login' => $player->login, 'email' => $player->email,
                'discord_id' => $player->discord_id, 'news_by_email' => (bool) $player->marketing_opt_in, 'created_at' => (string) $player->created_at],
            'library' => DB::table('mod_library')->where('user_id', $player->id)->pluck('slug')->all(),
            'mods' => $mine('mods', ['slug', 'version', 'listed', 'meta', 'created_at']),
            'reviews' => $mine('mod_reviews', ['slug', 'stars', 'body', 'updated_at']),
            'saves' => $mine('cloud_saves', ['profile_slot', 'slot_key', 'chapter', 'progress_pct', 'playtime_sec', 'updated_at', 'payload']),
            'tickets' => $this->tickets($r),
        ];

        return response()->json($data, 200, ['Content-Disposition' => 'attachment; filename="failoria-data.json"', 'Cache-Control' => 'private, no-store'],
            JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    }

    public function destroyAccount(Request $r): array
    {
        $player = AccountController::player($r);
        $r->validate(['name' => ['required', 'string'], 'password' => ['nullable', 'string', 'max:72']]);
        abort_unless($r->name === $player->name, 422);
        abort_unless(! $player->password || password_verify((string) $r->password, $player->password), 403);
        abort_if(app(AdminAccess::class)->resolve((string) $player->id)['is_creator'], 403);
        DB::transaction(function () use ($player) {
            $player->tokens()->delete();
            DB::table('support_tickets')->where('user_id', $player->id)->delete();
            if (DB::table('mods')->where('user_id', $player->id)->exists()) {
                // Моди вже стоять у бібліотеках інших гравців: лишаємо їх, а все особисте стираємо.
                foreach (['mod_library', 'game_devices', 'cloud_saves', 'cloud_save_backups', 'mod_reviews', 'hero_votes', 'poll_votes', 'dlc_grants'] as $table) {
                    DB::table($table)->where('user_id', $player->id)->delete();
                }
                DB::table('users')->where('id', $player->id)->update(['name' => 'Deleted player', 'login' => null, 'email' => null, 'password' => null,
                    'discord_id' => null, 'firebase_uid' => null, 'avatar' => null, 'role' => 'player', 'permissions' => null, 'marketing_opt_in' => false,
                    'unsubscribe_token' => null, 'admin_note' => null, 'updated_at' => now()]);
            } else {
                $player->delete();
            }
        });

        return ['ok' => true];
    }
}
