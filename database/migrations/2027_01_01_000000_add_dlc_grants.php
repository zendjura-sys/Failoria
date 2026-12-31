<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('dlc_grants', function (Blueprint $table) {
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('slug', 48);
            $table->char('digest', 64);
            $table->unsignedInteger('bytes');
            $table->primary(['user_id', 'slug']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('dlc_grants');
    }
};
