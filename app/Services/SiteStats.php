<?php

namespace App\Services;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Throwable;

/** Добові лічильники без cookie: у базі лежать лише суми. */
class SiteStats
{
    public const PAGES = ['home', 'app', 'mods', 'mod-detail', 'mod-create', 'creator', 'characters', 'character', 'wiki', 'community',
        'news', 'news-item', 'gallery', 'roadmap', 'support', 'developers', 'docs', 'rules', 'privacy', 'terms', 'account'];

    public static function add(string $metric, string $name = '', int $by = 1): void
    {
        try {
            DB::table('site_stats')->upsert(
                [['day' => now()->toDateString(), 'metric' => $metric, 'name' => mb_substr($name, 0, 64), 'total' => $by]],
                ['day', 'metric', 'name'],
                ['total' => DB::raw('site_stats.total + '.$by)],
            );
        } catch (Throwable) {
            // Статистика не має права ламати сторінку.
        }
    }

    public static function visit(Request $request, string $page): void
    {
        $agent = (string) $request->userAgent();
        if (! in_array($page, self::PAGES, true) || $agent === '' || preg_match('/bot|crawl|spider|preview|headless|curl|wget/i', $agent)) {
            return;
        }
        self::add('views', $page);
        // Сіль живе добу і лише в кеші, тому відвідувача не впізнати ні завтра, ні з бази.
        $day = now()->toDateString();
        $salt = Cache::remember('stats:salt:'.$day, now()->endOfDay(), fn () => Str::random(40));
        if (Cache::add('stats:v:'.hash('sha256', $salt.$request->ip().$agent), 1, now()->endOfDay())) {
            self::add('visitors');
            self::add('device', preg_match('/Android|iPhone|iPad|Mobile/i', $agent) ? 'mobile' : 'desktop');
        }
    }
}
