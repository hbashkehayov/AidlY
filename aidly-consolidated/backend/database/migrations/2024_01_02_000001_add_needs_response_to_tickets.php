<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tickets', function (Blueprint $table) {
            // New tickets need response, set to false after agent replies
            $table->boolean('needs_response')->default(true)->after('is_deleted');
            $table->index(['needs_response', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::table('tickets', function (Blueprint $table) {
            $table->dropIndex(['needs_response', 'created_at']);
            $table->dropColumn('needs_response');
        });
    }
};
