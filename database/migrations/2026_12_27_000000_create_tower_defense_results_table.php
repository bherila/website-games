<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('tower_defense_results', function (Blueprint $table): void {
            // A random per-round receipt for retry deduplication. No player or device key.
            $table->uuid('receipt')->primary();
            $table->date('month')->index();
            $table->unsignedTinyInteger('level');
            $table->boolean('hard');
            $table->unsignedTinyInteger('waves');
            $table->unsignedTinyInteger('wave');
            $table->unsignedTinyInteger('lives');
            $table->unsignedSmallInteger('half_minutes');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('tower_defense_results');
    }
};
