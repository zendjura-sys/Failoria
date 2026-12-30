<?php

use Illuminate\Support\Facades\Route;

Route::get('/', fn () => response()->json([
    'status' => 'ok',
    'service' => 'admin',
    'domain' => request()->getHost(),
]));
