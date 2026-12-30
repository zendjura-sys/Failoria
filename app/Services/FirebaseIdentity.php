<?php

namespace App\Services;

use Kreait\Firebase\JWT\Error\IdTokenVerificationFailed;
use Kreait\Firebase\JWT\IdTokenVerifier;

class FirebaseIdentity
{
    public function verifiedUid(string $token): ?string
    {
        $project = config('services.firebase.projectId');
        abort_unless(filled($project), 503);

        try {
            $claims = IdTokenVerifier::createWithProjectId($project)->verifyIdToken($token)->payload();
        } catch (IdTokenVerificationFailed) {
            return null;
        }

        if (($claims['firebase']['sign_in_provider'] ?? null) !== 'google.com'
            || ($claims['email_verified'] ?? false) !== true) {
            return null;
        }

        return $claims['sub'] ?? null;
    }
}
