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
    public const COVERS = ['cover', 'luntatta', 'guild', 'tavern', 'hall', 'mountains', 'lantern'];

    public function __construct(private AdminAccess $access) {}

    private function format(object $row): array
    {
        return [
            'id' => (int) $row->id,
            'slug' => (string) $row->slug,
            'tag' => (string) $row->tag,
            'cover' => (string) $row->cover,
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

        return DB::table('portal_news')
            ->where('published', true)
            ->orderByDesc('pinned')
            ->orderByDesc('published_at')
            ->orderByDesc('id')
            ->limit(12)
            ->get()
            ->map(fn ($r) => $this->format($r))
            ->all();
    }

    public function adminIndex(): array
    {
        if (! Schema::hasTable('portal_news')) {
            return ['items' => []];
        }

        $items = DB::table('portal_news')
            ->orderByDesc('pinned')
            ->orderByDesc('id')
            ->limit(60)
            ->get()
            ->map(fn ($r) => $this->format($r))
            ->all();

        return ['items' => $items, 'covers' => self::COVERS];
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
            'published_at' => $now,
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
        ]);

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
            'cover' => ['sometimes', 'string', Rule::in(self::COVERS)],
            'title_uk' => ['required', 'string', 'min:3', 'max:160'],
            'title_ru' => ['sometimes', 'nullable', 'string', 'max:160'],
            'title_en' => ['sometimes', 'nullable', 'string', 'max:160'],
            'body_uk' => ['required', 'string', 'min:5', 'max:4000'],
            'body_ru' => ['sometimes', 'nullable', 'string', 'max:4000'],
            'body_en' => ['sometimes', 'nullable', 'string', 'max:4000'],
            'published' => ['sometimes', 'boolean'],
            'pinned' => ['sometimes', 'boolean'],
        ]);
    }
}
