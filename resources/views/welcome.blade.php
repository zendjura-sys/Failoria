@php
    $legal = match ($page) {
        'privacy' => require resource_path('legal/privacy.php'),
        'terms' => require resource_path('legal/terms.php'),
        default => null,
    };
    $title = match ($page) {
        'app' => 'Завантажити гру',
        'mods' => 'Бібліотека модів',
        'mod-create' => 'Оформлення сторінки мода',
        'mod-detail' => 'Модифікація',
        'wiki' => 'Вікі та Симулятор призову',
        'community' => 'Симулятор призову',
        'developers' => 'Для розробників і моддерів',
        'account' => 'Акаунт',
        'admin' => 'Панель керування',
        'privacy' => 'Політика конфіденційності',
        'terms' => 'Умови використання',
        default => 'Не той призов, не та Система',
    };
    $canonicalPath = match ($page) {
        'home' => '',
        'mod-create' => 'mods/create',
        'mod-detail' => 'mods/'.($modSlug ?? ''),
        default => $page,
    };
    $fb = config('services.firebase');
    $firebaseConfig = (! empty($fb['api_key']) && ! empty($fb['project_id'])) ? array_filter([
        'apiKey' => $fb['api_key'],
        'authDomain' => $fb['auth_domain'] ?: $fb['project_id'].'.firebaseapp.com',
        'projectId' => $fb['project_id'],
        'storageBucket' => $fb['storage_bucket'] ?? null,
        'messagingSenderId' => $fb['messaging_sender_id'] ?? null,
        'appId' => $fb['app_id'] ?? null,
        'measurementId' => $fb['measurement_id'] ?? null,
    ]) : null;
@endphp
<!doctype html>
<html lang="uk">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#0E1022">
    @if ($page === 'admin')
        <meta name="csrf-token" content="{{ csrf_token() }}">
        <meta name="robots" content="noindex,nofollow">
    @endif
    <title>Failoria — {{ $title }}</title>
    @if ($legal)
        <meta name="description" content="{{ $title }} · Failoria · {{ config('legal.operator') }}">
    @else
    <meta name="description" content="Фентезійна візуальна новела від GCDEV Studio. Знайомтеся з героями, обирайте навички та завантажуйте Failoria.">
    @endif
    <link rel="icon" href="/art/gcdev.webp" type="image/webp">
    <link rel="canonical" href="https://failoria.sbs/{{ $canonicalPath }}">
    <meta property="og:image" content="https://failoria.sbs/art/cover.jpg">
    @if ($page === 'home')
    <link rel="preload" href="/art/cover.jpg" as="image">
    @endif
    @viteReactRefresh
    @vite(['resources/css/app.css', 'resources/js/app.jsx'])
</head>
<body>
    <div id="app" data-page="{{ $page }}" data-slug="{{ $modSlug ?? '' }}" data-release="{{ json_encode($release ?? null) }}" data-firebase="{{ json_encode($firebaseConfig) }}">
        @if ($legal)
            <article id="legal" class="wrap subpage legal" data-sections="{{ json_encode($legal, JSON_UNESCAPED_UNICODE) }}"
                     data-operator="{{ config('legal.operator') }}" data-email="{{ config('legal.email') }}">
                <a href="/">Failoria</a>
                <h1>{{ $title }}</h1>
                @foreach ($legal as [$heading, $body])
                    <h3>{{ $heading[0] }}</h3>
                    <p>{{ $body[0] }}</p>
                @endforeach
                <p>{{ config('legal.operator') }} · <a href="mailto:{{ config('legal.email') }}">{{ config('legal.email') }}</a></p>
                <a href="/privacy">Політика конфіденційності</a> · <a href="/terms">Умови використання</a>
            </article>
        @else
        <noscript>Failoria · Щоб відкрити портал, увімкніть JavaScript.</noscript>
        @endif
    </div>
</body>
</html>
