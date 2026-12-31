<?php

namespace App\Http\Controllers;

use App\Services\AdminAccess;
use App\Services\PortalSettings;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Throwable;

class MailBroadcastController extends Controller
{
    public const AUDIENCES = ['subscribed', 'all_email', 'staff'];

    public function __construct(
        private PortalSettings $settings,
        private AdminAccess $access,
    ) {}

    public function index(): array
    {
        $counts = [
            'all_email' => 0,
            'subscribed' => 0,
            'staff' => 0,
        ];

        if (Schema::hasTable('users')) {
            $base = DB::table('users')->whereNotNull('email')->where('email', '!=', '');
            $counts['all_email'] = (clone $base)->count();
            $counts['subscribed'] = Schema::hasColumn('users', 'marketing_opt_in')
                ? (clone $base)->where('marketing_opt_in', true)->count()
                : $counts['all_email'];
            $counts['staff'] = Schema::hasColumn('users', 'role')
                ? (clone $base)->where(function ($q) {
                    $q->whereIn('role', ['creator', 'admin', 'developer', 'moderator'])->orWhere('id', AdminAccess::CREATOR_UID);
                })->count()
                : 0;
        }

        $history = Schema::hasTable('email_broadcasts')
            ? DB::table('email_broadcasts')
                ->orderByDesc('id')
                ->limit(30)
                ->get()
                ->map(fn ($b) => [
                    'id' => (int) $b->id,
                    'subject' => (string) $b->subject,
                    'audience' => (string) $b->audience,
                    'status' => (string) $b->status,
                    'recipients_total' => (int) $b->recipients_total,
                    'sent_count' => (int) $b->sent_count,
                    'failed_count' => (int) $b->failed_count,
                    'error_summary' => $b->error_summary ? (string) $b->error_summary : null,
                    'sent_at' => (string) ($b->sent_at ?? $b->created_at ?? ''),
                ])
                ->all()
            : [];

        return [
            'counts' => $counts,
            'history' => $history,
            'settings' => $this->settings->forAdmin(),
        ];
    }

    public function test(Request $request): array
    {
        $actorUid = (string) ($request->attributes->get('portal_uid') ?? '');
        $data = $request->validate([
            'to' => ['required', 'email', 'max:160'],
            'subject' => ['sometimes', 'nullable', 'string', 'max:160'],
        ]);

        $this->settings->applyToConfig();
        $all = $this->settings->all();
        $subject = trim((string) ($data['subject'] ?? '')) ?: 'Failoria · Тестовий лист SMTP';
        $siteUrl = rtrim((string) config('app.url', 'https://failoria.sbs'), '/');

        try {
            Mail::send('emails.broadcast', [
                'subject' => $subject,
                'bodyText' => "Це тестовий лист із панелі керування Failoria.\n\nДрайвер: {$all['mail_mailer']}\nВідправник: {$all['mail_from_name']} <{$all['mail_from_address']}>\nЧас: ".now()->toDateTimeString().' UTC',
                'recipientName' => 'Administrator',
                'siteName' => $all['site_name'] ?: 'Failoria',
                'siteUrl' => $siteUrl,
                'unsubscribeUrl' => null,
            ], function ($message) use ($data, $subject, $all) {
                $message->to($data['to'])
                    ->subject($subject);
                if (! empty($all['mail_from_address'])) {
                    $message->from($all['mail_from_address'], $all['mail_from_name'] ?: 'Failoria');
                }
            });
        } catch (Throwable $e) {
            abort(502, 'Помилка відправки пошти: '.$e->getMessage());
        }

        $this->access->log($actorUid, 'mail.test', $data['to'], ['mailer' => $all['mail_mailer']]);

        return [
            'ok' => true,
            'mailer' => $all['mail_mailer'],
            'to' => $data['to'],
        ];
    }

    public function send(Request $request): array
    {
        $actorUid = (string) ($request->attributes->get('portal_uid') ?? '');
        $data = $request->validate([
            'subject' => ['required', 'string', 'min:3', 'max:200'],
            'body' => ['required', 'string', 'min:5', 'max:10000'],
            'audience' => ['required', 'string', Rule::in(self::AUDIENCES)],
        ]);

        $this->settings->applyToConfig();
        $all = $this->settings->all();
        $siteUrl = rtrim((string) config('app.url', 'https://failoria.sbs'), '/');

        $query = DB::table('users')
            ->whereNotNull('email')
            ->where('email', '!=', '');

        if ($data['audience'] === 'subscribed' && Schema::hasColumn('users', 'marketing_opt_in')) {
            $query->where('marketing_opt_in', true);
        } elseif ($data['audience'] === 'staff' && Schema::hasColumn('users', 'role')) {
            $query->where(function ($q) {
                $q->whereIn('role', ['creator', 'admin', 'developer', 'moderator'])->orWhere('id', AdminAccess::CREATOR_UID);
            });
        }

        $cols = ['id', 'name', 'email'];
        if (Schema::hasColumn('users', 'unsubscribe_token')) {
            $cols[] = 'unsubscribe_token';
        }
        $recipients = $query->orderBy('id')->limit(1000)->get($cols);

        $sent = 0;
        $failed = 0;
        $lastError = null;

        foreach ($recipients as $user) {
            $unsubToken = property_exists($user, 'unsubscribe_token') ? $user->unsubscribe_token : null;
            if (! $unsubToken && Schema::hasColumn('users', 'unsubscribe_token')) {
                $unsubToken = Str::random(48);
                DB::table('users')->where('id', $user->id)->update(['unsubscribe_token' => $unsubToken]);
            }
            $unsubscribeUrl = $unsubToken ? $siteUrl.'/unsubscribe/'.$unsubToken : null;

            try {
                Mail::send('emails.broadcast', [
                    'subject' => $data['subject'],
                    'bodyText' => $data['body'],
                    'recipientName' => (string) $user->name,
                    'siteName' => $all['site_name'] ?: 'Failoria',
                    'siteUrl' => $siteUrl,
                    'unsubscribeUrl' => $unsubscribeUrl,
                ], function ($message) use ($user, $data, $all) {
                    $message->to($user->email, (string) $user->name)
                        ->subject($data['subject']);
                    if (! empty($all['mail_from_address'])) {
                        $message->from($all['mail_from_address'], $all['mail_from_name'] ?: 'Failoria');
                    }
                });
                $sent++;
            } catch (Throwable $e) {
                $failed++;
                $lastError = mb_substr($e->getMessage(), 0, 500);
            }
        }

        $status = $failed === 0 ? 'sent' : ($sent > 0 ? 'partial' : 'failed');
        $now = now();
        $id = DB::table('email_broadcasts')->insertGetId([
            'created_by' => ctype_digit($actorUid) ? (int) $actorUid : null,
            'subject' => $data['subject'],
            'body' => $data['body'],
            'audience' => $data['audience'],
            'status' => $status,
            'recipients_total' => $recipients->count(),
            'sent_count' => $sent,
            'failed_count' => $failed,
            'error_summary' => $lastError,
            'sent_at' => $now,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        $this->access->log($actorUid, 'mail.broadcast', $data['subject'], [
            'audience' => $data['audience'],
            'total' => $recipients->count(),
            'sent' => $sent,
            'failed' => $failed,
        ]);

        return [
            'ok' => true,
            'id' => $id,
            'status' => $status,
            'recipients_total' => $recipients->count(),
            'sent_count' => $sent,
            'failed_count' => $failed,
            'error_summary' => $lastError,
        ];
    }
}
