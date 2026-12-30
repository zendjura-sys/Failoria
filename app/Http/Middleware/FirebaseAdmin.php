<?php

namespace App\Http\Middleware;

use App\Services\FirebaseIdentity;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class FirebaseAdmin
{
    public function __construct(private FirebaseIdentity $identity) {}

    public function handle(Request $request, Closure $next): Response
    {
        $token = $request->bearerToken();
        abort_unless(filled($token) && strlen($token) <= 16384, 401);
        $uid = $this->identity->verifiedUid($token);
        abort_unless(filled($uid), 401);
        $allowed = array_map('trim', config('services.firebase_admin_uids'));
        abort_unless(in_array($uid, $allowed, true), 403);

        $request->attributes->set('firebase_uid', $uid);

        $response = $next($request);
        $response->headers->set('Cache-Control', 'private, no-store');

        return $response;
    }
}
