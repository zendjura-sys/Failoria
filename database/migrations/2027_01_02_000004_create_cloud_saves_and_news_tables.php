<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('cloud_saves')) {
            Schema::create('cloud_saves', function (Blueprint $table) {
                $table->id();
                $table->foreignId('user_id')->constrained()->cascadeOnDelete();
                $table->unsignedTinyInteger('profile_slot')->default(1);
                $table->string('slot_key', 32);
                $table->unsignedSmallInteger('format_version')->default(2);
                $table->unsignedInteger('revision')->default(1);
                $table->string('chapter', 120)->default('');
                $table->string('scene_label', 120)->nullable();
                $table->unsignedTinyInteger('progress_pct')->default(0);
                $table->unsignedInteger('playtime_sec')->default(0);
                $table->timestamp('client_saved_at')->nullable();
                $table->string('device_name', 80)->nullable();
                $table->char('sha256', 64);
                $table->longText('payload');
                $table->timestamps();

                $table->unique(['user_id', 'profile_slot', 'slot_key'], 'cloud_saves_user_profile_slot_unique');
                $table->index(['user_id', 'updated_at']);
            });
        }

        if (! Schema::hasTable('cloud_save_backups')) {
            Schema::create('cloud_save_backups', function (Blueprint $table) {
                $table->id();
                $table->foreignId('user_id')->constrained()->cascadeOnDelete();
                $table->unsignedTinyInteger('profile_slot')->default(1);
                $table->string('slot_key', 32);
                $table->unsignedSmallInteger('format_version')->default(2);
                $table->unsignedInteger('revision')->default(1);
                $table->string('chapter', 120)->default('');
                $table->string('scene_label', 120)->nullable();
                $table->unsignedTinyInteger('progress_pct')->default(0);
                $table->unsignedInteger('playtime_sec')->default(0);
                $table->timestamp('client_saved_at')->nullable();
                $table->string('reason', 32)->default('conflict_server');
                $table->char('sha256', 64);
                $table->longText('payload');
                $table->timestamp('created_at')->useCurrent()->index();

                $table->index(['user_id', 'profile_slot', 'slot_key']);
            });
        }

        if (! Schema::hasTable('portal_news')) {
            Schema::create('portal_news', function (Blueprint $table) {
                $table->id();
                $table->string('slug', 64)->unique();
                $table->string('tag', 48)->default('Failoria');
                $table->string('cover', 32)->default('cover');
                $table->string('title_uk', 160);
                $table->string('title_ru', 160)->nullable();
                $table->string('title_en', 160)->nullable();
                $table->text('body_uk');
                $table->text('body_ru')->nullable();
                $table->text('body_en')->nullable();
                $table->boolean('published')->default(true)->index();
                $table->boolean('pinned')->default(false);
                $table->unsignedBigInteger('created_by')->nullable();
                $table->timestamp('published_at')->nullable();
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('portal_news');
        Schema::dropIfExists('cloud_save_backups');
        Schema::dropIfExists('cloud_saves');
    }
};
