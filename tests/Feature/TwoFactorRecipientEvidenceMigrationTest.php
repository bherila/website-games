<?php

namespace Tests\Feature;

use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class TwoFactorRecipientEvidenceMigrationTest extends TestCase
{
    public function test_upgrade_preserves_legacy_attempts_and_respects_the_configured_table(): void
    {
        config(['bherila-auth.two_factor.table' => 'synthetic_recipient_attempts']);
        Schema::create('synthetic_recipient_attempts', function (Blueprint $table): void {
            $table->id();
            $table->string('code_hash');
        });
        DB::table('synthetic_recipient_attempts')->insert(['id' => 1, 'code_hash' => 'synthetic-legacy-hash']);
        $migration = require database_path('migrations/2026_11_27_000000_add_recipient_hash_to_two_factor_attempts.php');
        $migration->up();
        $migration->up();
        $this->assertTrue(Schema::hasColumn('synthetic_recipient_attempts', 'recipient_hash'));
        $this->assertDatabaseHas('synthetic_recipient_attempts', ['id' => 1, 'code_hash' => 'synthetic-legacy-hash', 'recipient_hash' => null]);

        $recipientHash = hash('sha256', 'synthetic@example.test');
        DB::table('synthetic_recipient_attempts')->where('id', 1)->update(['recipient_hash' => $recipientHash]);
        $migration->up();
        $this->assertDatabaseHas('synthetic_recipient_attempts', ['id' => 1, 'code_hash' => 'synthetic-legacy-hash', 'recipient_hash' => $recipientHash]);
        $migration->down();
        $migration->down();
        $this->assertFalse(Schema::hasColumn('synthetic_recipient_attempts', 'recipient_hash'));
        $this->assertDatabaseHas('synthetic_recipient_attempts', ['id' => 1, 'code_hash' => 'synthetic-legacy-hash']);
        Schema::drop('synthetic_recipient_attempts');
    }

    public function test_optional_schema_evidence_does_not_create_an_auth_table(): void
    {
        config(['bherila-auth.two_factor.table' => 'synthetic_absent_attempts']);
        $migration = require database_path('migrations/2026_11_27_000000_add_recipient_hash_to_two_factor_attempts.php');
        $migration->up();
        $migration->down();
        $this->assertFalse(Schema::hasTable('synthetic_absent_attempts'));
        $this->assertFalse(config('bherila-auth.routes.enabled'));
    }
}
