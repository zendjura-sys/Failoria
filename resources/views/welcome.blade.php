<!doctype html>
<html lang="uk">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#0E1022">
    @if ($page === 'admin')
        <meta name="robots" content="noindex,nofollow">
    @endif
    <title>Failoria — Не той призов, не та Система</title>
    <meta name="description" content="Фентезійна візуальна новела від GCDEV Studio. Знайомтеся з героями Failoria та зіграйте у фрагмент прологу.">
    <link rel="canonical" href="https://failoria.sbs/{{ $page === 'home' ? '' : $page }}">
    <meta property="og:image" content="https://failoria.sbs/art/cover.jpg">
    @if ($page === 'home')
    <link rel="preload" href="/art/cover.jpg" as="image">
    @endif
    @viteReactRefresh
    @vite(['resources/css/app.css', 'resources/js/app.jsx'])
</head>
<body>
    <div id="app" data-page="{{ $page }}" data-firebase="{{ json_encode(config('services.firebase')) }}" data-download="{{ config('app.android_url') }}">
        <noscript>Failoria · Для інтерактивного прологу увімкніть JavaScript.</noscript>
    </div>
</body>
</html>
