<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('users')) {
            Schema::table('users', function (Blueprint $table) {
                if (! Schema::hasColumn('users', 'role')) {
                    $table->string('role', 24)->default('player')->index();
                }
                if (! Schema::hasColumn('users', 'permissions')) {
                    $table->json('permissions')->nullable();
                }
                if (! Schema::hasColumn('users', 'marketing_opt_in')) {
                    $table->boolean('marketing_opt_in')->default(true);
                }
                if (! Schema::hasColumn('users', 'unsubscribe_token')) {
                    $table->string('unsubscribe_token', 64)->nullable()->unique();
                }
            });

            // Automatically grant Creator rights to UID #1 (Monsory) if the account already exists.
            DB::table('users')
                ->where('id', 1)
                ->orWhere('login', 'monsory')
                ->update(['role' => 'creator']);
        }

        if (! Schema::hasTable('email_broadcasts')) {
            Schema::create('email_broadcasts', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('created_by')->nullable()->index();
                $table->string('subject', 200);
                $table->text('body');
                $table->string('audience', 32)->default('subscribed');
                $table->string('status', 24)->default('sent');
                $table->unsignedInteger('recipients_total')->default(0);
                $table->unsignedInteger('sent_count')->default(0);
                $table->unsignedInteger('failed_count')->default(0);
                $table->text('error_summary')->nullable();
                $table->timestamp('sent_at')->nullable();
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('admin_audit_logs')) {
            Schema::create('admin_audit_logs', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('user_id')->nullable()->index();
                $table->string('actor_name', 64)->default('Admin');
                $table->string('action', 64)->index();
                $table->string('target', 120)->nullable();
                $table->json('meta')->nullable();
                $table->timestamp('created_at')->useCurrent()->index();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('admin_audit_logs');
        Schema::dropIfExists('email_broadcasts');

        if (Schema::hasTable('users')) {
            Schema::table('users', function (Blueprint $table) {
                foreach (['role', 'permissions', 'marketing_opt_in', 'unsubscribe_token'] as $col) {
                    if (Schema::hasColumn('users', $col)) {
                        $table->dropColumn($col);
                    }
                }
            });
        }
    }
};
