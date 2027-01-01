<?php

use App\Http\Controllers\AccountController;
use App\Http\Controllers\NewsController;
use App\Http\Controllers\ReleaseController;
use App\Services\ReleaseCatalog;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Schema;

$slug = '[a-z0-9][a-z0-9_-]{0,39}';
$view = fn (string $page, array $data = []) => view('welcome', ['page' => $page, 'release' => app(ReleaseCatalog::class)->catalog()] + $data);

Route::get('/', fn () => $view('home'));

foreach (['mods', 'community', 'wiki', 'docs', 'developers', 'rules', 'privacy', 'terms', 'account',
    'characters', 'news', 'gallery', 'roadmap', 'support'] as $page) {
    Route::get('/'.$page, fn () => $view($page));
}
Route::get('/app', fn () => $view('app'))->name('app.download');

Route::get('/mods/create', fn () => $view('mod-create'));
Route::get('/mods/{slug}', function (string $slug) use ($view) {
    $row = Schema::hasTable('mods') ? DB::table('mods')->where('slug', $slug)->where('listed', true)->first(['meta', 'portal_meta']) : null;
    $meta = $row ? json_decode($row->meta, true) : [];
    $portal = $row && $row->portal_meta ? json_decode($row->portal_meta, true) : [];

    return $view('mod-detail', ['modSlug' => $slug, 'meta' => ($portal['nsfw'] ?? false) ? [] : array_filter([
        'title' => $meta['name'] ?? null, 'description' => mb_substr((string) (($portal['description'] ?? '') ?: ($meta['about'] ?? '')), 0, 200),
    ])]);
})->where('slug', $slug);
Route::get('/creators/{id}', fn (int $id) => $view('creator', ['modSlug' => (string) $id]))->whereNumber('id');

Route::get('/characters/{id}', function (string $id) use ($view) {
    $people = json_decode(file_get_contents(resource_path('js/site/data/cast.json')), true);
    $hero = collect($people)->firstWhere('id', $id);
    abort_unless($hero, 404);

    return $view('character', ['modSlug' => $id, 'meta' => [
        'title' => $hero['name'][0], 'description' => $hero['bio'][0], 'image' => '/art/w/cast/'.$id.'/base.webp',
    ]]);
})->where('id', '[a-z_]{2,20}');

Route::get('/news/{slug}', function (string $slug) use ($view) {
    $item = app(NewsController::class)->find($slug);
    abort_unless($item, 404);

    return $view('news-item', ['modSlug' => $slug, 'article' => $item, 'meta' => [
        'title' => $item['title'][0], 'description' => mb_substr(preg_replace('/\s+/', ' ', strip_tags($item['body'][0])), 0, 200), 'image' => $item['cover_url'],
    ]]);
})->where('slug', '[a-z0-9-]{1,64}');

Route::get('/app/files/{platform}/{sha}', [ReleaseController::class, 'download'])
    ->whereIn('platform', array_keys(ReleaseCatalog::FILES))->where('sha', '[a-f0-9]{64}');

Route::get('/unsubscribe/{token}', [AccountController::class, 'unsubscribe'])
    ->where('token', '[A-Za-z0-9]{24,64}');

Route::get('/manifest.webmanifest', fn () => response()->json([
    'name' => 'Failoria', 'short_name' => 'Failoria', 'start_url' => '/', 'display' => 'standalone', 'lang' => 'uk',
    'background_color' => '#1f6fe0', 'theme_color' => '#1f6fe0',
    'icons' => [['src' => '/art/w/icon-192.png', 'sizes' => '192x192', 'type' => 'image/png'], ['src' => '/art/w/icon-512.png', 'sizes' => '512x512', 'type' => 'image/png']],
], 200, ['Content-Type' => 'application/manifest+json'], JSON_UNESCAPED_SLASHES));

Route::get('/sitemap.xml', function () {
    $base = rtrim((string) config('app.url', 'https://failoria.sbs'), '/');
    $urls = [];
    foreach (['' => '1.0', 'app' => '0.9', 'mods' => '0.9', 'characters' => '0.8', 'wiki' => '0.8', 'news' => '0.8', 'gallery' => '0.7', 'roadmap' => '0.6',
        'support' => '0.6', 'developers' => '0.7', 'docs' => '0.7', 'rules' => '0.5', 'privacy' => '0.4', 'terms' => '0.4'] as $path => $priority) {
        $urls[] = ['loc' => $base.'/'.$path, 'priority' => $priority];
    }
    foreach (json_decode(file_get_contents(resource_path('js/site/data/cast.json')), true) as $hero) {
        $urls[] = ['loc' => $base.'/characters/'.$hero['id'], 'priority' => '0.5'];
    }
    try {
        foreach (DB::table('mods')->where('listed', true)->orderByDesc('updated_at')->limit(200)->get(['slug', 'updated_at']) as $m) {
            $urls[] = ['loc' => $base.'/mods/'.$m->slug, 'lastmod' => substr((string) $m->updated_at, 0, 10), 'priority' => '0.7'];
        }
        foreach (app(NewsController::class)->publicIndex() as $n) {
            $urls[] = ['loc' => $base.'/news/'.$n['slug'], 'lastmod' => substr($n['published_at'], 0, 10), 'priority' => '0.6'];
        }
    } catch (Throwable) {
        // Без бази віддаємо сталі сторінки.
    }

    $xml = '<?xml version="1.0" encoding="UTF-8"?>'."\n".'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'."\n";
    foreach ($urls as $u) {
        $xml .= '  <url><loc>'.e($u['loc']).'</loc>'.(! empty($u['lastmod']) ? '<lastmod>'.e($u['lastmod']).'</lastmod>' : '')
            .'<priority>'.$u['priority'].'</priority></url>'."\n";
    }

    return response($xml.'</urlset>'."\n", 200, ['Content-Type' => 'application/xml; charset=UTF-8']);
});
