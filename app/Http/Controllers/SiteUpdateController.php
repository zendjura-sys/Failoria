<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\SiteUpdate;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rule;

/**
 * Адмінка → Оновлення сайту (деплой через systemd path-unit).
 * Статус і журнал бачать адміністратори; запуск оновлення або відкату — лише власник із повторним підтвердженням пароля.
 */
class SiteUpdateController extends Controller
{
    public function __construct(private SiteUpdate $update) {}

    public function show(Request $request): array
    {
        $uid = (string) ($request->attributes->get('portal_uid') ?? '');
        $fresh = $request->boolean('fresh');

        return $this->update->status($uid) + [
            'news' => $this->update->news($fresh),
        ];
    }

    public function status(Request $request): array
    {
        $uid = (string) ($request->attributes->get('portal_uid') ?? '');

        return $this->update->status($uid);
    }

    public function trigger(Request $request): array
    {
        $uid = (string) ($request->attributes->get('portal_uid') ?? '');
        abort_unless($this->update->ready(), 503, 'Службу оновлення ще не встановлено на сервері.');
        abort_unless($this->update->isOwner($uid), 403, 'Оновлювати сайт може лише власник сервера.');

        $data = $request->validate([
            'action' => ['required', Rule::in(SiteUpdate::ACTIONS)],
            'password' => ['required', 'string', 'max:72'],
        ]);

        $user = User::query()->find((int) $uid);
        if (! $user?->password || ! Hash::check($data['password'], $user->password)) {
            Log::warning('admin: site update refused, wrong password', ['action' => $data['action'], 'by' => $uid]);

            abort(422, 'Невірний пароль акаунту.');
        }

        if ($this->update->busy()) {
            abort(409, 'Оновлення вже виконується.');
        }

        $this->update->request($data['action']);
        Log::info('admin: site update requested', [
            'action' => $data['action'],
            'by' => $uid,
            'from' => $this->update->current(),
        ]);
        app(\App\Services\AdminAccess::class)->log($uid, 'site.'.$data['action'], $this->update->current());

        return $this->update->status($uid);
    }
}
