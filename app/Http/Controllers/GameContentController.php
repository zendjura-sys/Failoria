<?php

namespace App\Http\Controllers;

use App\Services\AdminAccess;
use App\Services\GameContent;
use App\Services\SiteStats;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class GameContentController extends Controller
{
    public function __construct(private GameContent $content, private AdminAccess $access) {}

    public function manifest()
    {
        $packet = $this->content->packet();
        abort_if($packet === null, 404);

        return response($packet, 200, ['Content-Type' => 'application/octet-stream', 'Cache-Control' => 'no-cache', 'X-Content-Type-Options' => 'nosniff']);
    }

    public function object(string $sha)
    {
        $disk = Storage::disk('local');
        abort_unless($disk->exists($this->content->path($sha)), 404);

        return response()->file($disk->path($this->content->path($sha)), [
            'Content-Type' => 'application/octet-stream', 'Cache-Control' => 'public, max-age=31536000, immutable', 'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /** Складання ігор на GitHub: дозвіл — це підпис власника під списком файлів. */
    public function offer(Request $request): array
    {
        $result = $this->content->offer((string) $request->getContent());
        if ($result['fresh'] ?? false) {
            $this->access->log((string) $request->attributes->get('portal_uid', ''), 'content.published', $result['version']);
            SiteStats::add('content', $result['version']);
        }

        return $result;
    }

    public function put(Request $request, string $sha): array
    {
        $this->content->store($sha, (int) $request->query('at', 0), (string) $request->getContent());

        return ['ok' => true];
    }

    public function show(): array
    {
        return $this->content->info();
    }

    public function key(Request $request): array
    {
        $key = strtolower($request->validate(['key' => ['required', 'regex:/^[0-9a-fA-F]{64}$/D']])['key']);
        if ($key !== $this->content->key()) {
            $this->content->setKey($key);
            $this->access->log((string) $request->attributes->get('portal_uid'), 'content.key', substr($key, 0, 12));
        }

        return $this->content->info();
    }

    public function stop(Request $request): array
    {
        $this->content->stop();
        $this->access->log((string) $request->attributes->get('portal_uid'), 'content.stopped');

        return $this->content->info();
    }
}
