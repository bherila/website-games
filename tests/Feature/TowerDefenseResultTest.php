<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

final class TowerDefenseResultTest extends TestCase
{
    use RefreshDatabase;

    private const ENDPOINT = '/api/games/tower-defense/results';

    /** @return array<string, mixed> */
    private function round(): array
    {
        return [
            'receipt' => (string) Str::uuid(), 'level' => 30, 'hard' => true,
            'waves' => 30, 'wave' => 27, 'lives' => 0, 'half_minutes' => 32,
        ];
    }

    public function test_results_are_signed_in_only_bounded_and_separate_from_saves(): void
    {
        $round = $this->round();
        $this->postJson(self::ENDPOINT, ['result' => $round])->assertUnauthorized();
        $this->actingAs(User::factory()->create());
        foreach (['level' => 31, 'wave' => 31, 'lives' => 5, 'half_minutes' => -1, 'user_id' => 1] as $key => $value) {
            $this->postJson(self::ENDPOINT, ['result' => [$key => $value] + $round])->assertUnprocessable();
        }
        $this->assertDatabaseCount('tower_defense_results', 0);
        $this->postJson(self::ENDPOINT, ['result' => $round])->assertNoContent();
        $this->postJson(self::ENDPOINT, ['result' => $round])->assertNoContent();
        $this->assertDatabaseCount('tower_defense_results', 1);
        $this->assertDatabaseHas('tower_defense_results', $round + ['month' => now()->startOfMonth()->toDateString()]);
        $this->assertDatabaseCount('user_game_data', 0);
    }

    public function test_admin_review_excludes_small_samples_and_shows_the_earliest_peak_loss_wave(): void
    {
        $this->withoutVite();
        $month = now()->startOfMonth();
        $rows = [];
        for ($i = 0; $i < 20; $i++) {
            $rows[] = [
                'month' => $month->copy()->subMonths($i % 3)->toDateString(),
                'wave' => $i < 10 ? 30 : ($i < 15 ? 21 : 27),
                'lives' => $i < 10 ? 12 : 0,
            ] + $this->round();
        }
        $rows[] = ['month' => $month->toDateString(), 'hard' => false] + $this->round();
        $rows[] = ['month' => $month->toDateString(), 'waves' => 25, 'wave' => 18] + $this->round();
        $rows[] = ['month' => $month->copy()->subMonths(3)->toDateString()] + $this->round();
        DB::table('tower_defense_results')->insert($rows);

        $this->actingThroughIdentityProvider(User::factory()->create())->get('/admin')->assertForbidden();
        $response = $this->actingThroughIdentityProvider(User::factory()->administrator()->create())->get('/admin')->assertOk();
        $response->assertDontSee($rows[0]['receipt']);
        $this->assertSame([
            'minimum' => 20,
            'rounds' => 22,
            'groups' => [[
                'level' => 30, 'hard' => true, 'waves' => 30, 'rounds' => 20,
                'wins' => 10, 'peak' => 21, 'losses' => 5,
            ]],
        ], $response->viewData('panel')['towerDefense']);
    }

    public function test_report_separates_modes_counts_losses_and_expires_old_receipts(): void
    {
        $this->actingAs(User::factory()->create());
        foreach ([$this->round(), ['lives' => 8, 'wave' => 30] + $this->round(), ['hard' => false, 'waves' => 25, 'wave' => 12] + $this->round()] as $round) {
            $this->postJson(self::ENDPOINT, ['result' => $round])->assertNoContent();
        }
        $this->artisan('tower-defense:balance')->expectsOutputToContain('50%')->expectsOutputToContain('Normal')->expectsOutputToContain('Lost on wave')->expectsOutputToContain('27')->assertSuccessful();

        DB::table('tower_defense_results')->insert($this->round() + ['month' => now()->startOfMonth()->subMonths(3)->toDateString()]);
        $this->artisan('tower-defense:balance --prune')->assertSuccessful();
        $this->assertDatabaseCount('tower_defense_results', 3);
    }
}
