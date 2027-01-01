<?php

namespace App\Http\Controllers;

use App\Services\AdminAccess;
use App\Services\PortalSettings;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\Rule;
use Throwable;

/** Розширена адмінка: статистика, картка гравця, модерація, підтримка, вміст сайту. */
class AdminSiteController extends Controller
{
    public const TYPES = ['faq', 'roadmap', 'poll'];

    public function __construct(private AdminAccess $access) {}

    private function actor(Request $r): string
    {
        return (string) $r->attributes->get('portal_uid', '');
    }

    private function can(Request $r, string $permission): bool
    {
        return $r->attributes->get('portal_is_creator') || in_array($permission, (array) $r->attributes->get('portal_permissions', []), true);
    }

    /** Ряди по днях за обраний проміжок і попередній такий самий — для порівняння. */
    public function stats(Request $r): array
    {
        $days = in_array((int) $r->query('days'), [7, 30, 90], true) ? (int) $r->query('days') : 30;
        $from = now()->subDays($days - 1)->startOfDay();
        $before = $from->copy()->subDays($days);
        $rows = DB::table('site_stats')->where('day', '>=', $before->toDateString())->get();
        $labels = collect(range(0, $days - 1))->map(fn ($i) => $from->copy()->addDays($i)->toDateString());
        $perDay = function ($source) use ($labels) {
            $sum = [];
            foreach ($source as $x) {
                $day = substr((string) $x->day, 0, 10);
                $sum[$day] = ($sum[$day] ?? 0) + (int) $x->total;
            }

            return ['series' => $labels->map(fn ($d) => $sum[$d] ?? 0)->all(),
                'before' => array_sum(array_filter($sum, fn ($d) => $d < $labels[0], ARRAY_FILTER_USE_KEY))];
        };
        $signups = DB::table('users')->where('created_at', '>=', $before)->selectRaw('DATE(created_at) as day, COUNT(*) as total')->groupBy('day')->get();
        $top = fn (string $metric) => $rows->where('metric', $metric)->filter(fn ($x) => substr((string) $x->day, 0, 10) >= $labels[0])
            ->groupBy('name')->map(fn ($g, $name) => ['name' => $name, 'total' => (int) $g->sum('total')])->sortByDesc('total')->values()->take(12)->all();

        return [
            'days' => $labels->all(),
            'visitors' => $perDay($rows->where('metric', 'visitors')),
            'views' => $perDay($rows->where('metric', 'views')),
            'downloads' => $perDay($rows->where('metric', 'downloads')),
            'signups' => $perDay($signups),
            'pages' => $top('views'),
            'devices' => $top('device'),
            'builds' => $top('downloads'),
            'todo' => [
                'tickets' => $this->can($r, 'support') ? DB::table('support_tickets')->where('status', 'open')->count() : null,
                'reports' => $this->can($r, 'mods') ? DB::table('portal_reports')->where('status', 'open')->count() : null,
            ],
            'heroes' => DB::table('hero_votes')->select('hero as name', DB::raw('COUNT(*) as total'))->groupBy('hero')->orderByDesc('total')->limit(6)->get(),
        ];
    }

    public function user(Request $r, int $id): array
    {
        $u = DB::table('users')->find($id);
        abort_unless($u, 404);
        $role = $this->access->resolve((string) $id);

        return [
            'id' => $id, 'name' => $u->name, 'login' => $u->login, 'email' => $u->email, 'avatar' => $u->avatar, 'role' => $role['role'],
            'discord' => (bool) $u->discord_id, 'firebase' => (bool) $u->firebase_uid, 'created_at' => (string) $u->created_at,
            'banned_at' => $u->banned_at, 'ban_reason' => $u->ban_reason, 'note' => (string) $u->admin_note,
            'devices' => DB::table('game_devices')->where('user_id', $id)->where('expires_at', '>', now())->count(),
            'last_login' => DB::table('personal_access_tokens')->where('tokenable_id', $id)->max('created_at'),
            'library' => DB::table('mod_library')->where('user_id', $id)->pluck('slug')->all(),
            'mods' => DB::table('mods')->where('user_id', $id)->get(['slug', 'version', 'listed'])->all(),
            'dlc' => DB::table('dlc_grants')->where('user_id', $id)->pluck('slug')->all(),
            'saves' => DB::table('cloud_saves')->where('user_id', $id)->orderByDesc('updated_at')->limit(12)
                ->get(['profile_slot', 'slot_key', 'chapter', 'progress_pct', 'playtime_sec', 'updated_at'])->all(),
            'reviews' => DB::table('mod_reviews')->where('user_id', $id)->orderByDesc('id')->limit(12)->get(['id', 'slug', 'stars', 'body', 'hidden'])->all(),
            'tickets' => DB::table('support_tickets')->where('user_id', $id)->orderByDesc('id')->limit(12)->get(['id', 'title', 'status'])->all(),
        ];
    }

    public function updateUser(Request $r, int $id): array
    {
        $target = DB::table('users')->find($id);
        abort_unless($target, 404);
        $data = $r->validate([
            'note' => ['sometimes', 'nullable', 'string', 'max:4000'],
            'banned' => ['sometimes', 'boolean'],
            'ban_reason' => ['sometimes', 'nullable', 'string', 'max:240'],
        ]);
        $set = [];
        if (array_key_exists('note', $data)) {
            $set['admin_note'] = $data['note'];
        }
        if (array_key_exists('banned', $data)) {
            // Персонал блокує лише Творець, себе не блокує ніхто.
            abort_if((string) $id === $this->actor($r), 422);
            $role = $this->access->resolve((string) $id);
            abort_if($role['is_creator'] || ($role['allowed'] && ! $r->attributes->get('portal_is_creator')), 403);
            $set += ['banned_at' => $data['banned'] ? ($target->banned_at ?? now()) : null, 'ban_reason' => $data['banned'] ? ($data['ban_reason'] ?? null) : null];
            if ($data['banned']) {
                DB::table('personal_access_tokens')->where('tokenable_id', $id)->where('tokenable_type', \App\Models\User::class)->delete();
            }
            $this->access->log($this->actor($r), $data['banned'] ? 'user.banned' : 'user.unbanned', "UID #{$id} ({$target->name})", array_filter(['reason' => $set['ban_reason']]));
        }
        DB::table('users')->where('id', $id)->update($set + ['updated_at' => now()]);
        if (isset($set['admin_note'])) {
            $this->access->log($this->actor($r), 'user.note', "UID #{$id} ({$target->name})");
        }

        return $this->user($r, $id);
    }

    public function moderation(): array
    {
        $reports = DB::table('portal_reports as p')->leftJoin('users as u', 'u.id', '=', 'p.user_id')
            ->orderByRaw("CASE WHEN p.status = 'open' THEN 0 ELSE 1 END")->orderByDesc('p.id')->limit(100)->get(['p.*', 'u.name as author']);
        $ids = $reports->where('kind', 'review')->pluck('target')->map(fn ($x) => (int) $x)->all();
        $quoted = DB::table('mod_reviews')->whereIn('id', $ids)->get(['id', 'slug', 'body', 'stars'])->keyBy('id');

        return [
            'reports' => $reports->map(fn ($p) => [
                'id' => (int) $p->id, 'kind' => $p->kind, 'target' => $p->target, 'reason' => $p->reason, 'body' => $p->body, 'status' => $p->status,
                'author' => $p->author, 'date' => (string) $p->created_at, 'review' => $p->kind === 'review' ? ($quoted[(int) $p->target] ?? null) : null,
            ])->all(),
            'reviews' => DB::table('mod_reviews as v')->join('users as u', 'u.id', '=', 'v.user_id')->orderByDesc('v.updated_at')->limit(100)
                ->get(['v.id', 'v.slug', 'v.stars', 'v.body', 'v.hidden', 'v.updated_at as date', 'v.user_id', 'u.name as author'])
                ->map(fn ($v) => ['hidden' => (bool) $v->hidden] + (array) $v)->all(),
            'featured' => DB::table('mods')->where('featured', true)->pluck('slug')->all(),
        ];
    }

    public function closeReport(Request $r, int $id): array
    {
        $r->validate(['status' => ['required', Rule::in(['open', 'done', 'rejected'])]]);
        abort_unless(DB::table('portal_reports')->where('id', $id)->update(['status' => $r->status,
            'handled_by' => (int) $this->actor($r), 'updated_at' => now()]), 404);
        $this->access->log($this->actor($r), 'report.'.$r->status, '#'.$id);

        return $this->moderation();
    }

    public function hideReview(Request $r, int $id): array
    {
        $r->validate(['hidden' => ['required', 'boolean']]);
        $row = DB::table('mod_reviews')->find($id);
        abort_unless($row, 404);
        DB::table('mod_reviews')->where('id', $id)->update(['hidden' => $r->boolean('hidden')]);
        $this->access->log($this->actor($r), $r->boolean('hidden') ? 'review.hidden' : 'review.shown', $row->slug.' #'.$id);

        return $this->moderation();
    }

    public function feature(Request $r, string $slug): array
    {
        $r->validate(['featured' => ['required', 'boolean']]);
        abort_unless(DB::table('mods')->where('slug', $slug)->exists(), 404);
        DB::table('mods')->where('slug', $slug)->update(['featured' => $r->boolean('featured')]);
        $this->access->log($this->actor($r), $r->boolean('featured') ? 'mod.featured' : 'mod.unfeatured', $slug);

        return ['slug' => $slug, 'featured' => $r->boolean('featured')];
    }

    public function tickets(Request $r): array
    {
        $status = (string) $r->query('status', '');

        return DB::table('support_tickets as t')->leftJoin('users as u', 'u.id', '=', 't.user_id')
            ->when(in_array($status, ['open', 'answered', 'closed'], true), fn ($q) => $q->where('t.status', $status))
            ->orderByRaw("CASE t.status WHEN 'open' THEN 0 WHEN 'answered' THEN 1 ELSE 2 END")->orderByDesc('t.updated_at')->limit(100)
            ->get(['t.*', 'u.name as author'])
            ->map(fn ($t) => SiteController::ticketView($t) + ['author' => $t->author, 'email' => $t->email, 'user_id' => $t->user_id])->all();
    }

    public function answerTicket(Request $r, int $id, PortalSettings $settings): array
    {
        $data = $r->validate([
            'body' => ['sometimes', 'nullable', 'string', 'max:4000'],
            'status' => ['sometimes', Rule::in(['open', 'answered', 'closed'])],
        ]);
        $ticket = DB::table('support_tickets')->find($id);
        abort_unless($ticket, 404);
        $body = trim((string) ($data['body'] ?? ''));
        $mailed = null;
        if ($body !== '') {
            SiteController::say($id, true, 'Failoria', $body);
            if ($ticket->email) {
                $mailed = $this->mail($settings, $ticket, $body);
            }
        }
        DB::table('support_tickets')->where('id', $id)->update(['status' => $data['status'] ?? ($body !== '' ? 'answered' : $ticket->status),
            'assigned_to' => (int) $this->actor($r), 'updated_at' => now()]);
        $this->access->log($this->actor($r), $body !== '' ? 'ticket.answered' : 'ticket.status', '#'.$id.' '.$ticket->title);

        return ['mailed' => $mailed, 'tickets' => $this->tickets($r)];
    }

    private function mail(PortalSettings $settings, object $ticket, string $body): bool
    {
        $settings->applyToConfig();
        $all = $settings->all();
        $subject = 'Re: '.$ticket->title;
        try {
            Mail::send('emails.broadcast', [
                'subject' => $subject, 'bodyText' => $body, 'recipientName' => '', 'siteName' => $all['site_name'] ?: 'Failoria',
                'siteUrl' => rtrim((string) config('app.url'), '/').'/support', 'unsubscribeUrl' => null,
            ], function ($message) use ($ticket, $subject, $all) {
                $message->to($ticket->email)->subject($subject);
                if (! empty($all['mail_from_address'])) {
                    $message->from($all['mail_from_address'], $all['mail_from_name'] ?: 'Failoria');
                }
            });

            return true;
        } catch (Throwable) {
            return false;
        }
    }

    public function content(string $type): array
    {
        $votes = $type === 'poll' ? DB::table('poll_votes')->select('poll_id', 'option', DB::raw('COUNT(*) as n'))->groupBy('poll_id', 'option')->get() : collect();

        return DB::table('portal_content')->where('type', $type)->orderBy('sort')->orderBy('id')->get()->map(fn ($x) => [
            'id' => (int) $x->id, 'published' => (bool) $x->published, 'sort' => (int) $x->sort, 'data' => json_decode($x->data, true),
            'votes' => $votes->where('poll_id', $x->id)->pluck('n', 'option'),
        ])->all();
    }

    public function saveContent(Request $r, string $type, ?int $id = null): array
    {
        $text = fn (string $key, int $max) => [$key => ['required', 'array', 'size:3'], $key.'.0' => ['required', 'string', 'max:'.$max],
            $key.'.1' => ['nullable', 'string', 'max:'.$max], $key.'.2' => ['nullable', 'string', 'max:'.$max]];
        $rules = match ($type) {
            'faq' => $text('data.title', 200) + $text('data.body', 4000),
            'roadmap' => $text('data.title', 160) + $text('data.body', 1000) + ['data.status' => ['required', Rule::in(['planned', 'doing', 'done'])], 'data.when' => ['nullable', 'string', 'max:40']],
            'poll' => $text('data.title', 200) + ['data.options' => ['required', 'array', 'between:2,8'], 'data.options.*' => ['array', 'size:3'],
                'data.options.*.0' => ['required', 'string', 'max:120'], 'data.options.*.1' => ['nullable', 'string', 'max:120'],
                'data.options.*.2' => ['nullable', 'string', 'max:120'], 'data.ends_at' => ['nullable', 'date_format:Y-m-d']],
        };
        $v = $r->validate($rules + ['published' => ['sometimes', 'boolean'], 'sort' => ['sometimes', 'integer', 'between:0,999']]);
        $fill = fn (array $t) => [trim($t[0]), trim((string) ($t[1] ?? '')) ?: trim($t[0]), trim((string) ($t[2] ?? '')) ?: trim($t[0])];
        $data = $v['data'];
        foreach (['title', 'body'] as $key) {
            if (isset($data[$key])) {
                $data[$key] = $fill($data[$key]);
            }
        }
        if (isset($data['options'])) {
            $data['options'] = array_map($fill, array_values($data['options']));
            // Прибрати варіант із голосами — значить переписати чужий вибір.
            abort_if($id && DB::table('poll_votes')->where('poll_id', $id)->where('option', '>=', count($data['options']))->exists(), 409);
        }
        $row = ['data' => json_encode($data, JSON_UNESCAPED_UNICODE), 'published' => $v['published'] ?? true, 'sort' => $v['sort'] ?? 0, 'updated_at' => now()];
        if ($id) {
            abort_unless(DB::table('portal_content')->where(['id' => $id, 'type' => $type])->update($row), 404);
        } else {
            DB::table('portal_content')->insert($row + ['type' => $type, 'created_at' => now()]);
        }
        $this->access->log($this->actor($r), "content.$type.saved", $data['title'][0]);

        return $this->content($type);
    }

    public function deleteContent(Request $r, string $type, int $id): array
    {
        abort_unless(DB::table('portal_content')->where(['id' => $id, 'type' => $type])->delete(), 404);
        $this->access->log($this->actor($r), "content.$type.deleted", '#'.$id);

        return $this->content($type);
    }

    public function media(): array
    {
        $used = DB::table('portal_news')->pluck('title_uk', 'cover')->all();
        $out = [];
        foreach (glob(NewsController::coverDir().'/u-*') ?: [] as $file) {
            $name = basename($file);
            if (NewsController::isCustomCover($name)) {
                $size = @getimagesize($file) ?: [0, 0];
                $out[] = ['id' => $name, 'url' => NewsController::coverUrl($name), 'bytes' => filesize($file), 'width' => $size[0], 'height' => $size[1],
                    'date' => date('Y-m-d H:i', filemtime($file)), 'used' => $used[$name] ?? null];
            }
        }
        usort($out, fn ($a, $b) => strcmp($b['date'], $a['date']));

        return $out;
    }

    public function deleteMedia(Request $r, string $file): array
    {
        abort_unless(NewsController::isCustomCover($file) && is_file(NewsController::coverDir().'/'.$file), 404);
        abort_if(DB::table('portal_news')->where('cover', $file)->exists(), 409, 'Картинка стоїть у новині.');
        unlink(NewsController::coverDir().'/'.$file);
        $this->access->log($this->actor($r), 'media.deleted', $file);

        return $this->media();
    }

    /** Таблиця для Excel. Формули на початку клітинки знешкоджуємо. */
    public function csv(Request $r, string $what)
    {
        [$permission, $query, $cols] = match ($what) {
            'users' => ['users', DB::table('users')->orderBy('id'), ['id', 'name', 'login', 'email', 'role', 'marketing_opt_in', 'banned_at', 'created_at']],
            'audit' => ['roles', DB::table('admin_audit_logs')->orderByDesc('id')->limit(5000), ['id', 'created_at', 'actor_name', 'action', 'target', 'meta']],
            'stats' => ['overview', DB::table('site_stats')->orderBy('day'), ['day', 'metric', 'name', 'total']],
        };
        abort_unless($this->can($r, $permission), 403);
        $this->access->log($this->actor($r), 'export.csv', $what);

        return response()->streamDownload(function () use ($query, $cols) {
            $out = fopen('php://output', 'wb');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, $cols, ';', '"', '');
            foreach ($query->cursor() as $row) {
                fputcsv($out, array_map(fn ($c) => preg_replace('/^[=+\-@\t\r]/', "'$0", (string) ($row->$c ?? '')), $cols), ';', '"', '');
            }
            fclose($out);
        }, "failoria-$what-".now()->toDateString().'.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }
}
