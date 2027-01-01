<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $t) {
            $t->string('avatar', 48)->nullable();
            $t->timestamp('banned_at')->nullable()->index();
            $t->string('ban_reason', 240)->nullable();
            $t->text('admin_note')->nullable();
        });
        Schema::table('mods', function (Blueprint $t) {
            $t->boolean('featured')->default(false);
        });
        Schema::create('mod_reviews', function (Blueprint $t) {
            $t->id();
            $t->string('slug', 40)->index();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->unsignedTinyInteger('stars');
            $t->string('body', 1200)->default('');
            $t->boolean('hidden')->default(false);
            $t->timestamps();
            $t->unique(['slug', 'user_id']);
        });
        Schema::create('portal_reports', function (Blueprint $t) {
            $t->id();
            $t->string('kind', 12);
            $t->string('target', 48);
            $t->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $t->string('reason', 24);
            $t->string('body', 1000)->default('');
            $t->string('status', 12)->default('open')->index();
            $t->unsignedBigInteger('handled_by')->nullable();
            $t->timestamps();
        });
        Schema::create('hero_votes', function (Blueprint $t) {
            $t->foreignId('user_id')->primary()->constrained()->cascadeOnDelete();
            $t->string('hero', 24)->index();
            $t->timestamp('updated_at')->nullable();
        });
        Schema::create('support_tickets', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $t->string('email', 160)->nullable();
            $t->string('topic', 24);
            $t->string('title', 140);
            $t->string('status', 12)->default('open')->index();
            $t->unsignedBigInteger('assigned_to')->nullable();
            $t->timestamps();
        });
        Schema::create('support_messages', function (Blueprint $t) {
            $t->id();
            $t->foreignId('ticket_id')->constrained('support_tickets')->cascadeOnDelete();
            $t->boolean('staff')->default(false);
            $t->string('author', 64)->default('');
            $t->text('body');
            $t->timestamp('created_at')->useCurrent();
        });
        // FAQ, план робіт і опитування мають однакову форму: тексти трьома мовами, порядок, видимість.
        Schema::create('portal_content', function (Blueprint $t) {
            $t->id();
            $t->string('type', 12)->index();
            $t->json('data');
            $t->unsignedSmallInteger('sort')->default(0);
            $t->boolean('published')->default(true);
            $t->timestamps();
        });
        Schema::create('poll_votes', function (Blueprint $t) {
            $t->foreignId('poll_id')->constrained('portal_content')->cascadeOnDelete();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->unsignedTinyInteger('option');
            $t->primary(['poll_id', 'user_id']);
        });
        // Лише добові суми, без адрес і без жодних даних про людину.
        Schema::create('site_stats', function (Blueprint $t) {
            $t->date('day');
            $t->string('metric', 16);
            $t->string('name', 64)->default('');
            $t->unsignedInteger('total')->default(0);
            $t->primary(['day', 'metric', 'name']);
        });
    }

    public function down(): void
    {
        foreach (['site_stats', 'poll_votes', 'portal_content', 'support_messages', 'support_tickets', 'hero_votes', 'portal_reports', 'mod_reviews'] as $table) {
            Schema::dropIfExists($table);
        }
        Schema::table('mods', fn (Blueprint $t) => $t->dropColumn('featured'));
        Schema::table('users', function (Blueprint $t) {
            $t->dropIndex(['banned_at']);
        });
        Schema::table('users', fn (Blueprint $t) => $t->dropColumn(['avatar', 'banned_at', 'ban_reason', 'admin_note']));
    }
};
