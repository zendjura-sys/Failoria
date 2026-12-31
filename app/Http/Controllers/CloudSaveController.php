<?php

namespace App\Http\Controllers;

use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * G50.8 · Хмарні збереження Failoria / Valkyrie та безпечне розв’язання конфліктів прогресу.
 * - Формат слоту: profile_slot (1..3), slot_key (quick, auto, slot_1..slot_20), format_version (1..10).
 * - Оптимістичне блокування за revision / base_revision:
 *   • Повторний запит із тим самим sha256 — ідемпотентний (200 OK без дублювання версії).
 *   • Застарілий base_revision без явного resolution повертає 409 Conflict із метаданими обох копій
 *     (глава, прогрес, час, ревізія) і НЕ перезаписує новішу копію.
 *   • Явне розв’язання (keep_client / keep_server) зберігає замінену/відхилену версію у cloud_save_backups.
 */
class CloudSaveController extends Controller
{
    public const MAX_PAYLOAD_BYTES = 524288; // 512 KiB per save slot

    public const MAX_SLOTS_PER_USER = 64;

    public const MAX_BACKUPS_PER_USER = 40;

    private function deviceUserId(Request $request): int
    {
        $key = hash('sha256', $request->bearerToken() ?? '');
        $uid = DB::table('game_devices')
            ->where('digest', $key)
            ->where('expires_at', '>', now())
            ->value('user_id');
        abort_unless($uid, 401);

        return (int) $uid;
    }

    private function formatMeta(object $row): array
    {
        return [
            'profile' => (int) $row->profile_slot,
            'slot' => (string) $row->slot_key,
            'format_version' => (int) $row->format_version,
            'revision' => (int) $row->revision,
            'chapter' => (string) $row->chapter,
            'scene_label' => $row->scene_label ? (string) $row->scene_label : null,
            'progress_pct' => (int) $row->progress_pct,
            'playtime_sec' => (int) $row->playtime_sec,
            'client_saved_at' => $row->client_saved_at ? Carbon::parse($row->client_saved_at)->toIso8601String() : null,
            'device_name' => $row->device_name ? (string) $row->device_name : null,
            'sha256' => (string) $row->sha256,
            'bytes' => strlen((string) ($row->payload ?? '')),
            'updated_at' => $row->updated_at ? Carbon::parse($row->updated_at)->toIso8601String() : null,
        ];
    }

    private function pruneBackups(int $uid): void
    {
        $keepIds = DB::table('cloud_save_backups')
            ->where('user_id', $uid)
            ->orderByDesc('id')
            ->limit(self::MAX_BACKUPS_PER_USER)
            ->pluck('id')
            ->all();
        if ($keepIds !== []) {
            DB::table('cloud_save_backups')
                ->where('user_id', $uid)
                ->whereNotIn('id', $keepIds)
                ->delete();
        }
    }

    /* ==================== GAME DEVICE ENDPOINTS ==================== */

    public function deviceIndex(Request $request): array
    {
        $uid = $this->deviceUserId($request);
        $rows = DB::table('cloud_saves')
            ->where('user_id', $uid)
            ->orderBy('profile_slot')
            ->orderBy('slot_key')
            ->get();

        return [
            'format_version' => 2,
            'slots' => $rows->map(fn ($r) => $this->formatMeta($r))->all(),
        ];
    }

    public function deviceShow(Request $request, int $profile, string $slot): array
    {
        $uid = $this->deviceUserId($request);
        $row = DB::table('cloud_saves')
            ->where('user_id', $uid)
            ->where('profile_slot', $profile)
            ->where('slot_key', $slot)
            ->first();
        abort_unless($row, 404);

        return $this->formatMeta($row) + ['payload' => (string) $row->payload];
    }

    public function deviceUpsert(Request $request, int $profile, string $slot): JsonResponse
    {
        $uid = $this->deviceUserId($request);

        $data = $request->validate([
            'format_version' => ['required', 'integer', 'min:1', 'max:10'],
            'base_revision' => ['required', 'integer', 'min:0'],
            'chapter' => ['required', 'string', 'max:120'],
            'scene_label' => ['sometimes', 'nullable', 'string', 'max:120'],
            'progress_pct' => ['required', 'integer', 'min:0', 'max:100'],
            'playtime_sec' => ['sometimes', 'integer', 'min:0', 'max:36000000'],
            'client_saved_at' => ['required', 'date'],
            'device_name' => ['sometimes', 'nullable', 'string', 'max:80'],
            'payload' => ['required', 'string'],
            'resolution' => ['sometimes', 'nullable', Rule::in(['keep_client', 'keep_server'])],
        ]);

        $payload = (string) $data['payload'];
        abort_if(strlen($payload) > self::MAX_PAYLOAD_BYTES, 413, 'Save payload exceeds 512 KiB.');

        $sha256 = hash('sha256', $payload);
        $clientSavedAt = Carbon::parse($data['client_saved_at'])->utc();
        $baseRevision = (int) $data['base_revision'];
        $resolution = $data['resolution'] ?? null;

        return DB::transaction(function () use ($uid, $profile, $slot, $data, $payload, $sha256, $clientSavedAt, $baseRevision, $resolution) {
            $existing = DB::table('cloud_saves')
                ->where('user_id', $uid)
                ->where('profile_slot', $profile)
                ->where('slot_key', $slot)
                ->lockForUpdate()
                ->first();

            // 1. Idempotent retry: identical content already stored on server.
            if ($existing && $existing->sha256 === $sha256) {
                return response()->json([
                    'status' => 'unchanged',
                    'save' => $this->formatMeta($existing),
                ], 200);
            }

            // 2. Conflict check: server has a newer/different revision than client's base_revision.
            if ($existing && $baseRevision !== (int) $existing->revision) {
                if ($resolution === null) {
                    return response()->json([
                        'status' => 'conflict',
                        'message' => 'Виявлено конфлікт збереження. Оберіть версію, яку залишити.',
                        'server' => $this->formatMeta($existing),
                        'client' => [
                            'profile' => $profile,
                            'slot' => $slot,
                            'format_version' => (int) $data['format_version'],
                            'base_revision' => $baseRevision,
                            'chapter' => (string) $data['chapter'],
                            'scene_label' => $data['scene_label'] ?? null,
                            'progress_pct' => (int) $data['progress_pct'],
                            'playtime_sec' => (int) ($data['playtime_sec'] ?? 0),
                            'client_saved_at' => $clientSavedAt->toIso8601String(),
                            'device_name' => $data['device_name'] ?? null,
                            'sha256' => $sha256,
                            'bytes' => strlen($payload),
                        ],
                    ], 409);
                }

                // Explicit resolution: keep_server -> archive rejected client copy as backup and return server copy
                if ($resolution === 'keep_server') {
                    $backupId = DB::table('cloud_save_backups')->insertGetId([
                        'user_id' => $uid,
                        'profile_slot' => $profile,
                        'slot_key' => $slot,
                        'format_version' => (int) $data['format_version'],
                        'revision' => $baseRevision,
                        'chapter' => (string) $data['chapter'],
                        'scene_label' => $data['scene_label'] ?? null,
                        'progress_pct' => (int) $data['progress_pct'],
                        'playtime_sec' => (int) ($data['playtime_sec'] ?? 0),
                        'client_saved_at' => $clientSavedAt,
                        'reason' => 'conflict_client',
                        'sha256' => $sha256,
                        'payload' => $payload,
                        'created_at' => now(),
                    ]);
                    $this->pruneBackups($uid);

                    return response()->json([
                        'status' => 'resolved_server',
                        'backup_id' => $backupId,
                        'save' => $this->formatMeta($existing) + ['payload' => (string) $existing->payload],
                    ], 200);
                }

                // Explicit resolution: keep_client -> archive previous server copy before writing client copy
                $backupId = DB::table('cloud_save_backups')->insertGetId([
                    'user_id' => $uid,
                    'profile_slot' => $profile,
                    'slot_key' => $slot,
                    'format_version' => (int) $existing->format_version,
                    'revision' => (int) $existing->revision,
                    'chapter' => (string) $existing->chapter,
                    'scene_label' => $existing->scene_label,
                    'progress_pct' => (int) $existing->progress_pct,
                    'playtime_sec' => (int) $existing->playtime_sec,
                    'client_saved_at' => $existing->client_saved_at,
                    'reason' => 'conflict_server',
                    'sha256' => (string) $existing->sha256,
                    'payload' => (string) $existing->payload,
                    'created_at' => now(),
                ]);
                $this->pruneBackups($uid);

                $nextRev = (int) $existing->revision + 1;
                DB::table('cloud_saves')->where('id', $existing->id)->update([
                    'format_version' => (int) $data['format_version'],
                    'revision' => $nextRev,
                    'chapter' => (string) $data['chapter'],
                    'scene_label' => $data['scene_label'] ?? null,
                    'progress_pct' => (int) $data['progress_pct'],
                    'playtime_sec' => (int) ($data['playtime_sec'] ?? 0),
                    'client_saved_at' => $clientSavedAt,
                    'device_name' => $data['device_name'] ?? null,
                    'sha256' => $sha256,
                    'payload' => $payload,
                    'updated_at' => now(),
                ]);
                $fresh = DB::table('cloud_saves')->where('id', $existing->id)->first();

                return response()->json([
                    'status' => 'resolved_client',
                    'backup_id' => $backupId,
                    'save' => $this->formatMeta($fresh),
                ], 200);
            }

            // 3. Normal write (create new slot or fast-forward update)
            if (! $existing) {
                $count = DB::table('cloud_saves')->where('user_id', $uid)->count();
                abort_if($count >= self::MAX_SLOTS_PER_USER, 422, 'Cloud save slot limit reached.');

                $id = DB::table('cloud_saves')->insertGetId([
                    'user_id' => $uid,
                    'profile_slot' => $profile,
                    'slot_key' => $slot,
                    'format_version' => (int) $data['format_version'],
                    'revision' => 1,
                    'chapter' => (string) $data['chapter'],
                    'scene_label' => $data['scene_label'] ?? null,
                    'progress_pct' => (int) $data['progress_pct'],
                    'playtime_sec' => (int) ($data['playtime_sec'] ?? 0),
                    'client_saved_at' => $clientSavedAt,
                    'device_name' => $data['device_name'] ?? null,
                    'sha256' => $sha256,
                    'payload' => $payload,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
                $fresh = DB::table('cloud_saves')->where('id', $id)->first();

                return response()->json([
                    'status' => 'created',
                    'save' => $this->formatMeta($fresh),
                ], 200);
            }

            $nextRev = (int) $existing->revision + 1;
            DB::table('cloud_saves')->where('id', $existing->id)->update([
                'format_version' => (int) $data['format_version'],
                'revision' => $nextRev,
                'chapter' => (string) $data['chapter'],
                'scene_label' => $data['scene_label'] ?? null,
                'progress_pct' => (int) $data['progress_pct'],
                'playtime_sec' => (int) ($data['playtime_sec'] ?? 0),
                'client_saved_at' => $clientSavedAt,
                'device_name' => $data['device_name'] ?? null,
                'sha256' => $sha256,
                'payload' => $payload,
                'updated_at' => now(),
            ]);
            $fresh = DB::table('cloud_saves')->where('id', $existing->id)->first();

            return response()->json([
                'status' => 'updated',
                'save' => $this->formatMeta($fresh),
            ], 200);
        });
    }

    /* ==================== WEB ACCOUNT ENDPOINTS ==================== */

    public function webIndex(Request $request): array
    {
        $uid = AccountController::player($request)->id;
        $slots = DB::table('cloud_saves')
            ->where('user_id', $uid)
            ->orderByDesc('updated_at')
            ->get()
            ->map(fn ($r) => $this->formatMeta($r))
            ->all();

        $backups = DB::table('cloud_save_backups')
            ->where('user_id', $uid)
            ->orderByDesc('id')
            ->limit(20)
            ->get()
            ->map(fn ($b) => [
                'id' => (int) $b->id,
                'profile' => (int) $b->profile_slot,
                'slot' => (string) $b->slot_key,
                'format_version' => (int) $b->format_version,
                'revision' => (int) $b->revision,
                'chapter' => (string) $b->chapter,
                'progress_pct' => (int) $b->progress_pct,
                'reason' => (string) $b->reason,
                'client_saved_at' => $b->client_saved_at ? Carbon::parse($b->client_saved_at)->toIso8601String() : null,
                'created_at' => (string) $b->created_at,
            ])
            ->all();

        return [
            'slots' => $slots,
            'backups' => $backups,
        ];
    }

    public function restoreBackup(Request $request, int $id): array
    {
        $uid = AccountController::player($request)->id;

        return DB::transaction(function () use ($uid, $id) {
            $backup = DB::table('cloud_save_backups')
                ->where('id', $id)
                ->where('user_id', $uid)
                ->first();
            abort_unless($backup, 404);

            $existing = DB::table('cloud_saves')
                ->where('user_id', $uid)
                ->where('profile_slot', $backup->profile_slot)
                ->where('slot_key', $backup->slot_key)
                ->lockForUpdate()
                ->first();

            if ($existing) {
                DB::table('cloud_save_backups')->insert([
                    'user_id' => $uid,
                    'profile_slot' => $existing->profile_slot,
                    'slot_key' => $existing->slot_key,
                    'format_version' => $existing->format_version,
                    'revision' => $existing->revision,
                    'chapter' => $existing->chapter,
                    'scene_label' => $existing->scene_label,
                    'progress_pct' => $existing->progress_pct,
                    'playtime_sec' => $existing->playtime_sec,
                    'client_saved_at' => $existing->client_saved_at,
                    'reason' => 'manual_restore',
                    'sha256' => $existing->sha256,
                    'payload' => $existing->payload,
                    'created_at' => now(),
                ]);
                $this->pruneBackups($uid);

                $nextRev = (int) $existing->revision + 1;
                DB::table('cloud_saves')->where('id', $existing->id)->update([
                    'format_version' => $backup->format_version,
                    'revision' => $nextRev,
                    'chapter' => $backup->chapter,
                    'scene_label' => $backup->scene_label,
                    'progress_pct' => $backup->progress_pct,
                    'playtime_sec' => $backup->playtime_sec,
                    'client_saved_at' => $backup->client_saved_at,
                    'sha256' => $backup->sha256,
                    'payload' => $backup->payload,
                    'updated_at' => now(),
                ]);
                $fresh = DB::table('cloud_saves')->where('id', $existing->id)->first();
            } else {
                $newId = DB::table('cloud_saves')->insertGetId([
                    'user_id' => $uid,
                    'profile_slot' => $backup->profile_slot,
                    'slot_key' => $backup->slot_key,
                    'format_version' => $backup->format_version,
                    'revision' => 1,
                    'chapter' => $backup->chapter,
                    'scene_label' => $backup->scene_label,
                    'progress_pct' => $backup->progress_pct,
                    'playtime_sec' => $backup->playtime_sec,
                    'client_saved_at' => $backup->client_saved_at,
                    'sha256' => $backup->sha256,
                    'payload' => $backup->payload,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
                $fresh = DB::table('cloud_saves')->where('id', $newId)->first();
            }

            return ['ok' => true, 'save' => $this->formatMeta($fresh)];
        });
    }
}
