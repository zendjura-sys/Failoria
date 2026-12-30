<?php

use Illuminate\Support\Facades\Route;

Route::view('/', 'welcome', ['page' => 'home']);

foreach (['mods', 'community', 'wiki', 'docs', 'developers', 'rules', 'privacy', 'account'] as $page) {
    Route::view('/'.$page, 'welcome', ['page' => $page]);
}
