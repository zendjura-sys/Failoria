@php
    $legal = match ($page) {
        'privacy' => require resource_path('legal/privacy.php'),
        'terms' => require resource_path('legal/terms.php'),
        default => null,
    };
    $portalCfg = app(\App\Services\PortalSettings::class)->forPublic();
    $title = match ($page) {
        'app' => 'Завантажити гру',
        'mods' => 'Бібліотека модів',
        'mod-create' => 'Оформлення сторінки мода',
        'mod-detail' => 'Модифікація',
        'wiki' => 'Вікі та Симулятор призову',
        'community' => 'Симулятор призову',
        'characters', 'character' => 'Герої та монстри',
        'news', 'news-item' => 'Новини',
        'gallery' => 'Галерея',
        'roadmap' => 'План робіт',
        'support' => 'Підтримка',
        'creator' => 'Автор модів',
        'docs' => 'Як грати',
        'rules' => 'Правила',
        'developers' => 'Для розробників і моддерів',
        'account' => 'Акаунт',
        'admin' => 'Панель керування',
        'privacy' => 'Політика конфіденційності',
        'terms' => 'Умови використання',
        default => ($portalCfg['site_tagline'] ?? '') !== '' ? $portalCfg['site_tagline'] : 'Не той призов, не та Система',
    };
    $meta = $meta ?? [];
    $title = $meta['title'] ?? $title;
    $canonicalPath = match ($page) {
        'home' => '',
        'mod-create' => 'mods/create',
        'mod-detail' => 'mods/'.($modSlug ?? ''),
        'character' => 'characters/'.($modSlug ?? ''),
        'news-item' => 'news/'.($modSlug ?? ''),
        'creator' => 'creators/'.($modSlug ?? ''),
        default => $page,
    };
    $fb = config('services.firebase');
    $firebaseConfig = (! empty($fb['api_key']) && ! empty($fb['project_id']) && ($portalCfg['firebase_auth_enabled'] || $portalCfg['firebase_analytics_enabled'])) ? array_filter([
        'apiKey' => $fb['api_key'],
        'authDomain' => $fb['auth_domain'] ?: $fb['project_id'].'.firebaseapp.com',
        'projectId' => $fb['project_id'],
        'storageBucket' => $fb['storage_bucket'] ?? null,
        'messagingSenderId' => $fb['messaging_sender_id'] ?? null,
        'appId' => $fb['app_id'] ?? null,
        'measurementId' => $portalCfg['firebase_analytics_enabled'] ? ($fb['measurement_id'] ?? null) : null,
        'authEnabled' => $portalCfg['firebase_auth_enabled'],
        'analyticsEnabled' => $portalCfg['firebase_analytics_enabled'],
    ], fn ($v) => $v !== null && $v !== '') : null;
@endphp
<!doctype html>
<html lang="{{ $portalCfg['default_locale'] ?: 'uk' }}" data-app="{{ $page === 'admin' ? 'admin' : 'site' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#1f6fe0">
    <meta name="color-scheme" content="light dark">
    <script>try{var t=localStorage.getItem('failoria.theme');document.documentElement.dataset.theme=t||(matchMedia('(prefers-color-scheme: dark)').matches?'night':'day')}catch(e){document.documentElement.dataset.theme='day'}</script>
    @if ($page === 'admin')
        <meta name="csrf-token" content="{{ csrf_token() }}">
        <meta name="robots" content="noindex,nofollow">
    @endif
    @php
        $siteName = $portalCfg['site_name'] ?: 'Failoria';
        $metaDesc = $legal
            ? ($title.' · '.$siteName.' · '.config('legal.operator'))
            : ($meta['description'] ?? $portalCfg['site_description']);
        $metaImage = 'https://failoria.sbs'.($meta['image'] ?? '/art/cover.jpg');
        $canonicalUrl = 'https://failoria.sbs/'.$canonicalPath;
        $ldAuthor = array_filter([
            '@type' => 'Organization',
            'name' => config('legal.operator', 'GCDEV Studio'),
            'sameAs' => $portalCfg['seo_same_as'] ?: null,
        ]);
        $ldGame = array_filter([
            '@context' => 'https://schema.org',
            '@type' => 'VideoGame',
            'name' => $siteName,
            'description' => $metaDesc,
            'url' => 'https://failoria.sbs/',
            'image' => 'https://failoria.sbs/art/cover.jpg',
            'genre' => ['Visual Novel', 'Fantasy RPG'],
            'gamePlatform' => ['Android'],
            'sameAs' => $portalCfg['seo_same_as'] ?: null,
            'author' => $ldAuthor,
        ]);
    @endphp
    <title>{{ $siteName }} — {{ $title }}</title>
    <meta name="description" content="{{ $metaDesc }}">
    <link rel="icon" href="/art/w/icon-192.png" type="image/png">
    <link rel="apple-touch-icon" href="/art/w/icon-192.png">
    @if ($page !== 'admin')
    <link rel="manifest" href="/manifest.webmanifest">
    @endif
    <link rel="canonical" href="{{ $canonicalUrl }}">
    <meta property="og:type" content="{{ $page === 'news-item' ? 'article' : 'website' }}">
    <meta property="og:site_name" content="{{ $siteName }}">
    <meta property="og:title" content="{{ $siteName }} — {{ $title }}">
    <meta property="og:description" content="{{ $metaDesc }}">
    <meta property="og:url" content="{{ $canonicalUrl }}">
    <meta property="og:image" content="{{ $metaImage }}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="{{ $siteName }} — {{ $title }}">
    <meta name="twitter:description" content="{{ $metaDesc }}">
    <meta name="twitter:image" content="{{ $metaImage }}">
    @if ($page === 'home')
    <link rel="preload" href="/art/w/bg/cover.webp" as="image" type="image/webp" fetchpriority="high">
    <script type="application/ld+json">{!! json_encode($ldGame, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) !!}</script>
    @endif
    @viteReactRefresh
    @if ($page === 'admin')
        @vite(['resources/css/admin.css', 'resources/js/admin/main.jsx'])
    @else
        @vite(['resources/css/site.css', 'resources/js/site/main.jsx'])
    @endif
</head>
<body>
    @if (! empty($article))
        <script type="application/json" id="article">{!! json_encode($article, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP) !!}</script>
    @endif
    <div id="app" data-page="{{ $page }}" data-slug="{{ $modSlug ?? '' }}" data-release="{{ json_encode($release ?? null, JSON_UNESCAPED_SLASHES) }}" data-firebase="{{ json_encode($firebaseConfig, JSON_UNESCAPED_SLASHES) }}" data-portal="{{ json_encode($portalCfg, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) }}">
        @if ($legal)
            <article id="legal" class="wrap subpage legal" data-sections="{{ json_encode($legal, JSON_UNESCAPED_UNICODE) }}"
                     data-operator="{{ config('legal.operator') }}" data-email="{{ config('legal.email') }}"
                     data-address="{{ config('legal.address') }}" data-country="{{ config('legal.country') }}"
                     data-updated="{{ config('legal.updated') }}" data-tax-id="{{ config('legal.tax_id') }}"
                     data-registry="{{ config('legal.registry') }}" data-tax-status="{{ config('legal.tax_status') }}">
                <a href="/">Failoria</a>
                <h1>{{ $title }}</h1>
                @foreach ($legal as [$heading, $body])
                    <h3>{{ $heading[0] }}</h3>
                    <p>{{ $body[0] }}</p>
                @endforeach
                <p>{{ config('legal.operator') }} · <a href="mailto:{{ config('legal.email') }}">{{ config('legal.email') }}</a></p>
                @if (config('legal.tax_id'))
                    <p>РНОКПП: {{ config('legal.tax_id') }}@if (config('legal.registry')) · {{ config('legal.registry') }}@endif</p>
                @endif
                @if (config('legal.address'))
                    <p>{{ config('legal.address') }}@if (config('legal.country')), {{ config('legal.country') }}@endif</p>
                @endif
                <a href="/privacy">Політика конфіденційності</a> · <a href="/terms">Умови використання</a>
            </article>
        @elseif (! empty($article))
            <article class="wrap">
                <h1>{{ $article['title'][0] }}</h1>
                <p>{{ $article['body'][0] }}</p>
            </article>
        @else
        <noscript>Failoria · Щоб відкрити портал, увімкніть JavaScript.</noscript>
        @endif
    </div>
</body>
</html>
