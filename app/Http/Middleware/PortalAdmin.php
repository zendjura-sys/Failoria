<?php

namespace App\Http\Middleware;

use App\Services\AdminAccess;
use App\Services\PortalIdentity;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class PortalAdmin
{
    public function __construct(
        private PortalIdentity $identity,
        private AdminAccess $access,
    ) {}

    public function handle(Request $request, Closure $next, ?string $permission = null): Response
    {
        $token = $request->bearerToken();
        abort_unless(filled($token) && strlen($token) <= 16384, 401);
        $uid = $this->identity->verifiedUid($token);
        abort_unless(filled($uid), 401);

        $resolved = $this->access->resolve($uid);
        abort_unless($resolved['allowed'], 403);
        if ($permission !== null && ! $resolved['is_creator'] && array_intersect(explode('|', $permission), $resolved['permissions']) === []) {
            abort(403, 'Недостатньо прав для цієї дії.');
        }

        $request->attributes->set('portal_uid', $uid);
        $request->attributes->set('portal_role', $resolved['role']);
        $request->attributes->set('portal_permissions', $resolved['permissions']);
        $request->attributes->set('portal_is_creator', $resolved['is_creator']);

        $response = $next($request);
        $response->headers->set('Cache-Control', 'private, no-store');

        return $response;
    }
}
