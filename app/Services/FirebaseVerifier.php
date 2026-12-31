<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

class FirebaseVerifier
{
    private const CERTS_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

    public function verify(string $idToken): ?array
    {
        $projectId = config('services.firebase.project_id');
        if (! is_string($projectId) || $projectId === '') {
            return null;
        }

        $parts = explode('.', $idToken);
        if (count($parts) !== 3) {
            return null;
        }

        [$encodedHeader, $encodedPayload, $encodedSignature] = $parts;
        $header = json_decode($this->b64urlDecode($encodedHeader), true);
        $payload = json_decode($this->b64urlDecode($encodedPayload), true);
        $signature = $this->b64urlDecode($encodedSignature);

        if (! is_array($header) || ! is_array($payload) || $signature === '') {
            return null;
        }
        if (($header['alg'] ?? null) !== 'RS256' || empty($header['kid'])) {
            return null;
        }

        $now = time();
        if (
            ($payload['aud'] ?? null) !== $projectId
            || ($payload['iss'] ?? null) !== 'https://securetoken.google.com/'.$projectId
            || empty($payload['sub'])
            || ! is_string($payload['sub'])
            || strlen($payload['sub']) > 128
            || ($payload['exp'] ?? 0) <= $now
            || ($payload['iat'] ?? ($now + 120)) > $now + 60
        ) {
            return null;
        }

        $certs = $this->certificates();
        $pem = $certs[$header['kid']] ?? null;
        if (! is_string($pem)) {
            return null;
        }

        $pubKey = openssl_pkey_get_public($pem);
        if (! $pubKey) {
            return null;
        }

        $valid = openssl_verify($encodedHeader.'.'.$encodedPayload, $signature, $pubKey, OPENSSL_ALGO_SHA256) === 1;
        if (! $valid) {
            return null;
        }

        return [
            'uid' => $payload['sub'],
            'name' => is_string($payload['name'] ?? null) ? $payload['name'] : null,
            'email' => is_string($payload['email'] ?? null) ? $payload['email'] : null,
        ];
    }

    protected function certificates(): array
    {
        return Cache::remember('firebase:x509_certs', 3600, function () {
            $res = Http::timeout(8)->get(self::CERTS_URL);

            return $res->successful() && is_array($res->json()) ? $res->json() : [];
        });
    }

    private function b64urlDecode(string $value): string
    {
        $pad = strlen($value) % 4;
        if ($pad > 0) {
            $value .= str_repeat('=', 4 - $pad);
        }

        return base64_decode(strtr($value, '-_', '+/'), true) ?: '';
    }
}
