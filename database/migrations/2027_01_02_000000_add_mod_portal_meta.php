<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('mods') && ! Schema::hasColumn('mods', 'portal_meta')) {
            Schema::table('mods', function (Blueprint $table) {
                $table->json('portal_meta')->nullable()->after('meta');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('mods') && Schema::hasColumn('mods', 'portal_meta')) {
            Schema::table('mods', function (Blueprint $table) {
                $table->dropColumn('portal_meta');
            });
        }
    }
};
