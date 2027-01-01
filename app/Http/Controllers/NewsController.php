<?php

namespace App\Http\Controllers;

use App\Services\AdminAccess;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class NewsController extends Controller
{
    public const COVERS = ['cover', 'luntatta', 'guild', 'tavern', 'hall', 'mountains', 'lantern',
        'meadow', 'market', 'capital_gate', 'crater', 'dungeon_core', 'mushroom_hall', 'throne', 'ruins_bridge'];

    public const COVER_URLS = [
        'cover' => '/art/cover.webp',
        'luntatta' => '/art/luntatta.webp',
        'guild' => '/art/guild.webp',
        'tavern' => '/art/tavern.webp',
        'hall' => '/art/hall.webp',
        'mountains' => '/art/mountains.webp',
        'lantern' => '/art/lantern.jpg',
    ];

    public const CUSTOM_COVER_PATTERN = '/^u-[a-f0-9]{16}\.(jpg|png|webp|gif)$/';

    public function __construct(private AdminAccess $access) {}

    public static function coverDir(): string
    {
        return storage_path('app/private/news-covers');
    }

    public static function isCustomCover(string $cover): bool
    {
        return (bool) preg_match(self::CUSTOM_COVER_PATTERN, $cover);
    }

    public static function coverUrl(string $cover): string
    {
        if (isset(self::COVER_URLS[$cover])) {
            return self::COVER_URLS[$cover];
        }
        if (self::isCustomCover($cover)) {
            return '/api/failoria/news/cover/'.$cover;
        }

        return self::COVER_URLS['cover'];
    }

    /**
     * @return array<int, array{id: string, url: string}>
     */
    private function listCustomCovers(): array
    {
        $dir = self::coverDir();
        if (! is_dir($dir)) {
            return [];
        }

        $found = [];
        foreach (scandir($dir) ?: [] as $entry) {
            if (! self::isCustomCover($entry)) {
                continue;
            }
            $full = $dir.DIRECTORY_SEPARATOR.$entry;
            if (! is_file($full)) {
                continue;
            }
            $found[] = [
                'id' => $entry,
                'url' => '/api/failoria/news/cover/'.$entry,
                'mtime' => (int) (@filemtime($full) ?: 0),
            ];
        }

        usort($found, fn ($a, $b) => $b['mtime'] <=> $a['mtime']);

        return array_map(
            fn ($item) => ['id' => $item['id'], 'url' => $item['url']],
            array_slice($found, 0, 24),
        );
    }

    private function format(object $row): array
    {
        $cover = (string) $row->cover;

        return [
            'id' => (int) $row->id,
            'slug' => (string) $row->slug,
            'tag' => (string) $row->tag,
            'cover' => $cover,
            'cover_url' => self::coverUrl($cover),
            'title' => [
                (string) $row->title_uk,
                (string) ($row->title_ru ?: $row->title_uk),
                (string) ($row->title_en ?: $row->title_uk),
            ],
            'body' => [
                (string) $row->body_uk,
                (string) ($row->body_ru ?: $row->body_uk),
                (string) ($row->body_en ?: $row->body_uk),
            ],
            'title_uk' => (string) $row->title_uk,
            'title_ru' => $row->title_ru ? (string) $row->title_ru : '',
            'title_en' => $row->title_en ? (string) $row->title_en : '',
            'body_uk' => (string) $row->body_uk,
            'body_ru' => $row->body_ru ? (string) $row->body_ru : '',
            'body_en' => $row->body_en ? (string) $row->body_en : '',
            'published' => (bool) $row->published,
            'pinned' => (bool) $row->pinned,
            'published_at' => (string) ($row->published_at ?? $row->created_at ?? ''),
        ];
    }

    public function publicIndex(): array
    {
        if (! Schema::hasTable('portal_news')) {
            return [];
        }

        return $this->live()
            ->orderByDesc('pinned')
            ->orderByDesc('published_at')
            ->orderByDesc('id')
            ->limit(60)
            ->get()
            ->map(fn ($r) => $this->format($r))
            ->all();
    }

    /** Опубліковане і таке, чий час уже настав. */
    private function live()
    {
        return DB::table('portal_news')->where('published', true)
            ->where(fn ($q) => $q->whereNull('published_at')->orWhere('published_at', '<=', now()));
    }

    public function find(string $slug): ?array
    {
        $row = Schema::hasTable('portal_news') ? $this->live()->where('slug', $slug)->first() : null;

        return $row ? $this->format($row) : null;
    }

    public function adminIndex(): array
    {
        if (! Schema::hasTable('portal_news')) {
            return ['items' => [], 'covers' => self::COVERS, 'custom_covers' => []];
        }

        $items = DB::table('portal_news')
            ->orderByDesc('pinned')
            ->orderByDesc('published_at')
            ->orderByDesc('id')
            ->limit(60)
            ->get()
            ->map(fn ($r) => $this->format($r))
            ->all();

        return [
            'items' => $items,
            'covers' => self::COVERS,
            'custom_covers' => $this->listCustomCovers(),
        ];
    }

    public function uploadCover(Request $request): array
    {
        $actorUid = (string) ($request->attributes->get('portal_uid') ?? '');
        $request->validate([
            'image' => ['required', 'file', 'max:5120', 'mimes:jpg,jpeg,png,webp,gif'],
        ]);

        $file = $request->file('image');
        $realPath = $file?->getRealPath();
        $info = $realPath ? @getimagesize($realPath) : false;
        if (! is_array($info) || ($info[0] ?? 0) < 16 || ($info[1] ?? 0) < 16 || ($info[0] ?? 0) > 6000 || ($info[1] ?? 0) > 6000) {
            abort(422, 'Unsupported or invalid image file.');
        }

        $extMap = [
            IMAGETYPE_JPEG => 'jpg',
            IMAGETYPE_PNG => 'png',
            IMAGETYPE_WEBP => 'webp',
            IMAGETYPE_GIF => 'gif',
        ];
        $ext = $extMap[$info[2] ?? 0] ?? null;
        if (! $ext) {
            abort(422, 'Only JPG, PNG, WebP, and GIF images are supported.');
        }

        $dir = self::coverDir();
        if (! is_dir($dir)) {
            @mkdir($dir, 0775, true);
        }

        $filename = 'u-'.bin2hex(random_bytes(8)).'.'.$ext;
        $file->move($dir, $filename);

        $this->access->log($actorUid, 'news.cover_uploaded', $filename);

        return [
            'cover' => $filename,
            'cover_url' => '/api/failoria/news/cover/'.$filename,
        ];
    }

    public function showCover(string $file)
    {
        abort_unless(self::isCustomCover($file), 404);
        $path = self::coverDir().DIRECTORY_SEPARATOR.$file;
        abort_unless(is_file($path), 404);

        $mime = match (pathinfo($file, PATHINFO_EXTENSION)) {
            'png' => 'image/png',
            'webp' => 'image/webp',
            'gif' => 'image/gif',
            default => 'image/jpeg',
        };

        return response()->file($path, [
            'Content-Type' => $mime,
            'Cache-Control' => 'public, max-age=31536000, immutable',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function store(Request $request): array
    {
        $actorUid = (string) ($request->attributes->get('portal_uid') ?? '');
        $data = $this->validatePayload($request);
        $slugBase = Str::slug(($data['title_en'] ?? '') ?: $data['title_uk']) ?: 'news';
        $slug = substr($slugBase, 0, 48).'-'.substr(Str::lower(Str::random(6)), 0, 6);
        $now = now();

        $id = DB::table('portal_news')->insertGetId([
            'slug' => $slug,
            'tag' => ($data['tag'] ?? '') ?: 'Failoria',
            'cover' => ($data['cover'] ?? '') ?: 'cover',
            'title_uk' => $data['title_uk'],
            'title_ru' => ($data['title_ru'] ?? '') ?: null,
            'title_en' => ($data['title_en'] ?? '') ?: null,
            'body_uk' => $data['body_uk'],
            'body_ru' => ($data['body_ru'] ?? '') ?: null,
            'body_en' => ($data['body_en'] ?? '') ?: null,
            'published' => (bool) ($data['published'] ?? true),
            'pinned' => (bool) ($data['pinned'] ?? false),
            'created_by' => ctype_digit($actorUid) ? (int) $actorUid : null,
            'published_at' => $data['published_at'] ?? $now,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        $this->access->log($actorUid, 'news.created', $data['title_uk']);

        return $this->format(DB::table('portal_news')->where('id', $id)->first());
    }

    public function update(Request $request, int $id): array
    {
        $actorUid = (string) ($request->attributes->get('portal_uid') ?? '');
        abort_unless(DB::table('portal_news')->where('id', $id)->exists(), 404);
        $data = $this->validatePayload($request);

        DB::table('portal_news')->where('id', $id)->update([
            'tag' => ($data['tag'] ?? '') ?: 'Failoria',
            'cover' => ($data['cover'] ?? '') ?: 'cover',
            'title_uk' => $data['title_uk'],
            'title_ru' => ($data['title_ru'] ?? '') ?: null,
            'title_en' => ($data['title_en'] ?? '') ?: null,
            'body_uk' => $data['body_uk'],
            'body_ru' => ($data['body_ru'] ?? '') ?: null,
            'body_en' => ($data['body_en'] ?? '') ?: null,
            'published' => (bool) ($data['published'] ?? true),
            'pinned' => (bool) ($data['pinned'] ?? false),
            'updated_at' => now(),
        ] + (isset($data['published_at']) ? ['published_at' => $data['published_at']] : []));

        $this->access->log($actorUid, 'news.updated', "#{$id} {$data['title_uk']}");

        return $this->format(DB::table('portal_news')->where('id', $id)->first());
    }

    public function destroy(Request $request, int $id): array
    {
        $actorUid = (string) ($request->attributes->get('portal_uid') ?? '');
        $row = DB::table('portal_news')->where('id', $id)->first(['title_uk']);
        abort_unless($row, 404);
        DB::table('portal_news')->where('id', $id)->delete();
        $this->access->log($actorUid, 'news.deleted', "#{$id} {$row->title_uk}");

        return ['ok' => true];
    }

    private function validatePayload(Request $request): array
    {
        return $request->validate([
            'tag' => ['sometimes', 'nullable', 'string', 'max:48'],
            'cover' => [
                'sometimes',
                'string',
                'max:32',
                function (string $attribute, mixed $value, \Closure $fail) {
                    $v = (string) $value;
                    if (in_array($v, self::COVERS, true)) {
                        return;
                    }
                    if (self::isCustomCover($v) && is_file(self::coverDir().DIRECTORY_SEPARATOR.$v)) {
                        return;
                    }
                    $fail('The selected cover artwork is invalid.');
                },
            ],
            'title_uk' => ['required', 'string', 'min:3', 'max:160'],
            'title_ru' => ['sometimes', 'nullable', 'string', 'max:160'],
            'title_en' => ['sometimes', 'nullable', 'string', 'max:160'],
            'body_uk' => ['required', 'string', 'min:5', 'max:12000'],
            'body_ru' => ['sometimes', 'nullable', 'string', 'max:12000'],
            'body_en' => ['sometimes', 'nullable', 'string', 'max:12000'],
            'published' => ['sometimes', 'boolean'],
            'pinned' => ['sometimes', 'boolean'],
            'published_at' => ['sometimes', 'nullable', 'date_format:Y-m-d H:i:s,Y-m-d\TH:i,Y-m-d\TH:i:s'],
        ]);
    }
}
