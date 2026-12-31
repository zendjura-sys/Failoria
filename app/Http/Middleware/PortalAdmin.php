<?php

namespace App\Http\Middleware;

use App\Services\PortalIdentity;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class PortalAdmin
{
    public function __construct(private PortalIdentity $identity) {}

    public function handle(Request $request, Closure $next): Response
    {
        $token = $request->bearerToken();
        abort_unless(filled($token) && strlen($token) <= 16384, 401);
        $uid = $this->identity->verifiedUid($token);
        abort_unless(filled($uid), 401);
        $allowed = array_map('trim', config('services.admin_ids'));
        abort_unless(in_array($uid, $allowed, true), 403);

        $request->attributes->set('portal_uid', $uid);

        $response = $next($request);
        $response->headers->set('Cache-Control', 'private, no-store');

        return $response;
    }
}
