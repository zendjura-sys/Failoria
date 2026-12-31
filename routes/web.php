<?php

use App\Http\Controllers\ReleaseController;
use App\Services\ReleaseCatalog;
use Illuminate\Support\Facades\Route;

Route::get('/', fn (ReleaseCatalog $catalog) => view('welcome', [
    'page' => 'home', 'release' => $catalog->catalog(),
]));

Route::get('/mods/create', fn (ReleaseCatalog $catalog) => view('welcome', [
    'page' => 'mod-create', 'release' => $catalog->catalog(),
]));

Route::get('/mods/{slug}', fn (ReleaseCatalog $catalog, string $slug) => view('welcome', [
    'page' => 'mod-detail', 'modSlug' => $slug, 'release' => $catalog->catalog(),
]))->where('slug', '[a-z0-9][a-z0-9_-]{0,39}');

foreach (['mods', 'community', 'wiki', 'docs', 'developers', 'rules', 'privacy', 'terms', 'account'] as $page) {
    Route::get('/'.$page, fn (ReleaseCatalog $catalog) => view('welcome', [
        'page' => $page, 'release' => $catalog->catalog(),
    ]));
}

Route::get('/app', fn (ReleaseCatalog $catalog) => view('welcome', [
    'page' => 'app', 'release' => $catalog->catalog(),
]))->name('app.download');

Route::get('/app/files/{platform}/{sha}', [ReleaseController::class, 'download'])
    ->whereIn('platform', array_keys(ReleaseCatalog::FILES))->where('sha', '[a-f0-9]{64}');

Route::get('/unsubscribe/{token}', [\App\Http\Controllers\AccountController::class, 'unsubscribe'])
    ->where('token', '[A-Za-z0-9]{24,64}');

Route::get('/sitemap.xml', function () {
    $base = rtrim((string) config('app.url', 'https://failoria.sbs'), '/');
    $urls = [
        ['loc' => $base.'/', 'priority' => '1.0'],
        ['loc' => $base.'/app', 'priority' => '0.9'],
        ['loc' => $base.'/mods', 'priority' => '0.9'],
        ['loc' => $base.'/wiki', 'priority' => '0.8'],
        ['loc' => $base.'/developers', 'priority' => '0.7'],
        ['loc' => $base.'/docs', 'priority' => '0.7'],
        ['loc' => $base.'/rules', 'priority' => '0.5'],
        ['loc' => $base.'/privacy', 'priority' => '0.4'],
        ['loc' => $base.'/terms', 'priority' => '0.4'],
    ];

    try {
        if (\Illuminate\Support\Facades\Schema::hasTable('mods')) {
            $mods = \Illuminate\Support\Facades\DB::table('mods')
                ->where('listed', true)
                ->orderByDesc('updated_at')
                ->limit(200)
                ->get(['slug', 'updated_at']);
            foreach ($mods as $m) {
                $urls[] = [
                    'loc' => $base.'/mods/'.$m->slug,
                    'lastmod' => $m->updated_at ? substr((string) $m->updated_at, 0, 10) : null,
                    'priority' => '0.7',
                ];
            }
        }
    } catch (\Throwable) {
        // Return static pages if DB is unavailable.
    }

    $xml = '<?xml version="1.0" encoding="UTF-8"?>'."\n"
        .'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'."\n";
    foreach ($urls as $u) {
        $xml .= '  <url><loc>'.e($u['loc']).'</loc>';
        if (! empty($u['lastmod'])) {
            $xml .= '<lastmod>'.e($u['lastmod']).'</lastmod>';
        }
        $xml .= '<priority>'.$u['priority'].'</priority></url>'."\n";
    }
    $xml .= '</urlset>'."\n";

    return response($xml, 200, ['Content-Type' => 'application/xml; charset=UTF-8']);
});
