<?php

namespace App\Services;

use App\Models\User;
use Laravel\Sanctum\PersonalAccessToken;

class PortalIdentity
{
    public function verifiedUid(string $token): ?string
    {
        $session = PersonalAccessToken::findToken($token);
        if (! $session?->can('portal') || ! $session->expires_at?->isFuture() ||
            ! ($session->tokenable instanceof User)) {
            return null;
        }

        return (string) $session->tokenable_id;
    }
}
