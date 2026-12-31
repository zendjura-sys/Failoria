<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Support\Facades\Route;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        commands: __DIR__.'/../routes/console.php',
        channels: __DIR__.'/../routes/channels.php',
        health: '/up',
        then: function () {
            $domain = parse_url(config('app.url'), PHP_URL_HOST) ?: 'failoria.sbs';

            foreach ([$domain, 'admin.'.$domain] as $host) {
                Route::middleware('api')->domain($host)->group(base_path('routes/player.php'));
            }

            Route::middleware('api')
                ->domain('api.'.$domain)
                ->group(base_path('routes/api.php'));

            Route::middleware('web')
                ->domain('admin.'.$domain)
                ->group(base_path('routes/admin.php'));

            Route::middleware('web')
                ->domain($domain)
                ->group(base_path('routes/web.php'));
        },
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->append(\App\Http\Middleware\SecurityHeaders::class);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        //
    })->create();
