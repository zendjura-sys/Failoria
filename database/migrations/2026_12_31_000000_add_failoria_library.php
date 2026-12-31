<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $t) {
            $t->string('email')->nullable()->change();
            $t->string('password')->nullable()->change();
            $t->string('login', 32)->nullable()->unique();
            $t->string('discord_id', 22)->nullable()->unique();
            $t->timestamp('welcomed_at')->nullable();
        });
        Schema::create('game_devices', function (Blueprint $t) {
            $t->char('digest', 64)->primary();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->timestamp('expires_at')->index();
        });
        Schema::create('mods', function (Blueprint $t) {
            $t->string('slug', 40)->primary();
            $t->foreignId('user_id')->constrained();
            $t->boolean('listed')->default(true);
            $t->unsignedInteger('version');
            $t->json('meta');
            $t->json('story');
            $t->timestamps();
        });
        Schema::create('mod_library', function (Blueprint $t) {
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->string('slug', 40);
            $t->foreign('slug')->references('slug')->on('mods');
            $t->primary(['user_id', 'slug']);
        });
    }

    public function down(): void
    {
        // Do not discard identities that depend on the extended users table.
        if (DB::table('users')->whereNull('email')->orWhereNull('password')->exists()) {
            throw new RuntimeException('Migrate Failoria identities before rolling back');
        }
        foreach (['mod_library', 'mods', 'game_devices'] as $table) {
            Schema::dropIfExists($table);
        }
        Schema::table('users', function (Blueprint $t) {
            $t->dropColumn(['login', 'discord_id', 'welcomed_at']);
            $t->string('email')->nullable(false)->change();
            $t->string('password')->nullable(false)->change();
        });
    }
};
