<?php

namespace Tests\Feature;

use App\Enums\Games\GameDataScope;
use App\Enums\Games\GameSlug;
use App\Models\User;
use App\Models\UserGameData;
use App\Rules\ValidGameDataPayload;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class GameDataApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_guest_cannot_access_game_data_endpoints(): void
    {
        $this->getJson('/api/games/data')->assertUnauthorized();
        $this->putJson('/api/games/chicks-challenge/data/profile/default', [
            'data' => ['unlocked_level' => 2],
        ])->assertUnauthorized();
        $this->putJson('/api/games/chicks-challenge/data', [
            'operations' => [],
        ])->assertUnauthorized();
        $this->deleteJson('/api/games/chicks-challenge/data/profile/default')->assertUnauthorized();
    }

    public function test_index_is_empty_for_user_without_saved_game_data(): void
    {
        $this->actingAs(User::factory()->create())
            ->getJson('/api/games/data')
            ->assertOk()
            ->assertExactJson(['data' => []]);
    }

    public function test_profile_upsert_merges_data_and_preserves_better_metrics(): void
    {
        $user = User::factory()->create();
        $url = '/api/games/chicks-challenge/data/profile/default';

        $this->actingAs($user)->putJson($url, [
            'data' => [
                'score' => 100,
                'stars' => 3,
                'best_moves' => 12,
                'unlockedLevel' => 5,
                'nested' => ['highScore' => 50],
                'difficulty' => 'easy',
            ],
        ])->assertOk()
            ->assertJsonPath('data.game', 'chicks-challenge')
            ->assertJsonPath('data.scope', 'profile')
            ->assertJsonPath('data.slot', 'default')
            ->assertJsonStructure(['data' => ['created_at', 'updated_at']]);

        $this->actingAs($user)->putJson($url, [
            'data' => [
                'score' => 80,
                'stars' => 2,
                'best_moves' => 15,
                'unlockedLevel' => 4,
                'nested' => ['highScore' => 45, 'label' => 'new'],
                'difficulty' => 'hard',
                'lives' => 2,
            ],
        ])->assertOk()
            ->assertJsonPath('data.data.score', 100)
            ->assertJsonPath('data.data.stars', 3)
            ->assertJsonPath('data.data.best_moves', 12)
            ->assertJsonPath('data.data.unlockedLevel', 5)
            ->assertJsonPath('data.data.nested.highScore', 50)
            ->assertJsonPath('data.data.nested.label', 'new')
            ->assertJsonPath('data.data.difficulty', 'hard')
            ->assertJsonPath('data.data.lives', 2);

        $this->assertSame(1, UserGameData::query()->where('user_id', $user->id)->count());
    }

    public function test_level_rows_are_upserted_independently(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)->putJson('/api/games/block-blaster/data/level/1', [
            'data' => ['score' => 400, 'stars' => 2],
        ])->assertOk();
        $this->actingAs($user)->putJson('/api/games/block-blaster/data/level/2', [
            'data' => ['score' => 250, 'stars' => 1],
        ])->assertOk();
        $this->actingAs($user)->putJson('/api/games/block-blaster/data/level/1', [
            'data' => ['score' => 450, 'stars' => 3],
        ])->assertOk();

        $rows = UserGameData::query()
            ->where('user_id', $user->id)
            ->where('game', GameSlug::BlockBlaster)
            ->where('scope', GameDataScope::Level)
            ->orderBy('slot')
            ->get();

        $this->assertCount(2, $rows);
        $this->assertSame(['score' => 450, 'stars' => 3], $rows[0]->data);
        $this->assertSame(['score' => 250, 'stars' => 1], $rows[1]->data);
    }

    public function test_save_scope_replaces_the_slot_payload(): void
    {
        $user = User::factory()->create();
        $url = '/api/games/marble-sort/data/save/autosave';

        $this->actingAs($user)->putJson($url, [
            'data' => ['score' => 500, 'board' => [1, 2, 3]],
        ])->assertOk();

        $this->actingAs($user)->putJson($url, [
            'data' => ['score' => 100, 'board' => [4, 5]],
            'revision' => 1,
        ])->assertOk()
            ->assertJsonPath('data.data.score', 100)
            ->assertJsonPath('data.data.board', [4, 5]);
    }

    public function test_batch_saves_completion_rows_before_deleting_the_autosave_in_one_transaction(): void
    {
        $user = User::factory()->create();
        UserGameData::factory()->for($user)->create([
            'game' => GameSlug::MarbleSort,
            'scope' => GameDataScope::Save,
            'slot' => 'autosave',
            'data' => ['version' => 2, 'state' => ['moves' => 10]],
            'revision' => 4,
        ]);

        $this->actingAs($user)->putJson('/api/games/marble-sort/data', [
            'operations' => [
                [
                    'action' => 'put',
                    'scope' => 'profile',
                    'slot' => 'default',
                    'revision' => null,
                    'data' => ['version' => 2, 'unlocked_level' => 2, 'total_score' => 500],
                ],
                [
                    'action' => 'put',
                    'scope' => 'level',
                    'slot' => '1',
                    'revision' => null,
                    'data' => ['version' => 2, 'stars' => 3, 'score' => 500],
                ],
                [
                    'action' => 'delete',
                    'scope' => 'save',
                    'slot' => 'autosave',
                    'revision' => 4,
                ],
            ],
        ])->assertOk()
            ->assertJsonPath('data.0.status', 'saved')
            ->assertJsonPath('data.1.status', 'saved')
            ->assertJsonPath('data.2.status', 'deleted');

        $this->assertDatabaseHas('user_game_data', [
            'user_id' => $user->id,
            'game' => GameSlug::MarbleSort->value,
            'scope' => GameDataScope::Level->value,
            'slot' => '1',
        ]);
        $this->assertDatabaseHas('user_game_data', [
            'user_id' => $user->id,
            'game' => GameSlug::MarbleSort->value,
            'scope' => GameDataScope::Save->value,
            'slot' => 'autosave',
            'revision' => 5,
            'is_deleted' => true,
        ]);
    }

    public function test_users_only_read_and_delete_their_own_rows(): void
    {
        $user = User::factory()->create();
        $otherUser = User::factory()->create();
        $attributes = [
            'game' => GameSlug::Hover,
            'scope' => GameDataScope::Profile,
            'slot' => 'default',
        ];

        UserGameData::factory()->for($user)->create([
            ...$attributes,
            'data' => ['best_score' => 10],
        ]);
        $otherRow = UserGameData::factory()->for($otherUser)->create([
            ...$attributes,
            'data' => ['best_score' => 999],
        ]);

        $this->actingAs($user)->getJson('/api/games/data')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.data.best_score', 10);

        $this->actingAs($user)
            ->deleteJson('/api/games/hover/data/profile/default')
            ->assertNoContent();

        $this->assertDatabaseHas('user_game_data', ['id' => $otherRow->id]);
    }

    public function test_stale_save_revision_cannot_replace_or_delete_a_newer_slot(): void
    {
        $user = User::factory()->create();
        $row = UserGameData::factory()->for($user)->create([
            'game' => GameSlug::ParkingPickup,
            'scope' => GameDataScope::Save,
            'slot' => 'autosave',
            'data' => ['version' => 3, 'state' => ['moves' => 8]],
            'revision' => 3,
        ]);
        $url = '/api/games/parking-pickup/data/save/autosave';

        $this->actingAs($user)->putJson($url, [
            'data' => ['version' => 3, 'state' => ['moves' => 2]],
            'revision' => 2,
        ])->assertOk()
            ->assertJsonPath('data.revision', 3)
            ->assertJsonPath('data.data.state.moves', 8);

        $this->actingAs($user)->deleteJson($url, ['revision' => 2])->assertNoContent();
        $this->assertDatabaseHas('user_game_data', ['id' => $row->id, 'revision' => 3]);

        $this->actingAs($user)->deleteJson($url, ['revision' => 3])->assertNoContent();
        $this->assertDatabaseHas('user_game_data', [
            'id' => $row->id,
            'revision' => 4,
            'is_deleted' => true,
        ]);
    }

    public function test_tower_and_invalid_route_values_are_rejected(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)->putJson('/api/games/tower-throwback/data/profile/default', [
            'data' => ['score' => 10],
        ])->assertUnprocessable()->assertJsonValidationErrors('game');

        $this->actingAs($user)->putJson('/api/games/hover/data/checkpoint/default', [
            'data' => ['score' => 10],
        ])->assertUnprocessable()->assertJsonValidationErrors('scope');

        $this->actingAs($user)->putJson('/api/games/hover/data/profile/bad!', [
            'data' => ['score' => 10],
        ])->assertUnprocessable()->assertJsonValidationErrors('slot');

        $this->actingAs($user)->putJson('/api/games/chicks-challenge/data/level/46', [
            'data' => ['version' => 1, 'stars' => 1],
        ])->assertUnprocessable()->assertJsonValidationErrors('slot');

        $this->actingAs($user)->putJson('/api/games/block-blaster/data/save/autosave', [
            'data' => ['version' => 1],
        ])->assertUnprocessable()->assertJsonValidationErrors('slot');

        foreach (['block-blaster' => 30, 'parking-pickup' => 40] as $game => $last) {
            $this->actingAs($user)->putJson("/api/games/{$game}/data/level/{$last}", [
                'data' => ['version' => 1, 'stars' => 3],
            ])->assertOk();
            $this->actingAs($user)->putJson("/api/games/{$game}/data/level/".($last + 1), [
                'data' => ['version' => 1, 'stars' => 3],
            ])->assertUnprocessable()->assertJsonValidationErrors('slot');
        }

        $this->actingAs($user)->putJson('/api/games/math-horde/data/level/13', [
            'data' => ['version' => 1, 'stars' => 1],
        ])->assertUnprocessable()->assertJsonValidationErrors('slot');

        $this->actingAs($user)->putJson('/api/games/marble-works/data/level/25', [
            'data' => ['version' => 1, 'stars' => 1],
        ])->assertUnprocessable()->assertJsonValidationErrors('slot');

        $this->actingAs($user)->putJson('/api/games/marble-works/data/save/autosave', [
            'data' => ['version' => 1],
        ])->assertUnprocessable()->assertJsonValidationErrors('slot');

        // 2048 is score-only: it has board sizes, not levels.
        $this->actingAs($user)->putJson('/api/games/2048/data/level/1', [
            'data' => ['version' => 1, 'score' => 10],
        ])->assertUnprocessable()->assertJsonValidationErrors('slot');
    }

    public function test_2048_accepts_its_profile_and_autosave_rows(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->putJson('/api/games/2048/data/profile/default', [
                'data' => [
                    'version' => 1,
                    'games_played' => 3,
                    'high_score' => 12480,
                    'highest_tile' => 2048,
                    'boards' => ['size_4' => ['best_score' => 12480, 'highest_tile' => 2048]],
                ],
            ])
            ->assertOk()
            ->assertJsonPath('data.game', GameSlug::TwentyFortyEight->value);

        // Best-score and games-played metrics must never move backwards.
        $this->actingAs($user)
            ->putJson('/api/games/2048/data/profile/default', [
                'data' => [
                    'version' => 1,
                    'games_played' => 1,
                    'high_score' => 100,
                    'highest_tile' => 32,
                    'boards' => ['size_4' => ['best_score' => 100, 'highest_tile' => 32]],
                ],
                'revision' => 1,
            ])
            ->assertOk()
            ->assertJsonPath('data.data.games_played', 3)
            ->assertJsonPath('data.data.high_score', 12480)
            ->assertJsonPath('data.data.highest_tile', 2048)
            ->assertJsonPath('data.data.boards.size_4.best_score', 12480);

        $this->actingAs($user)
            ->putJson('/api/games/2048/data/save/autosave', [
                'data' => [
                    'version' => 1,
                    'score' => 480,
                    'status' => 'playing',
                    'board' => ['size' => 4, 'next_tile_id' => 2, 'tiles' => [['id' => 1, 'value' => 2, 'row' => 0, 'column' => 0]]],
                ],
            ])
            ->assertOk()
            ->assertJsonPath('data.slot', 'autosave');
    }

    public function test_klondike_accepts_its_stats_and_autosave_and_keeps_the_best_of_two_devices(): void
    {
        $user = User::factory()->create();
        $stats = fn (int $played, int $won, int $seconds, int $moves): array => ['data' => [
            'version' => 1,
            'draws' => [
                'draw_1' => ['games_played' => $played, 'games_won' => $won, 'best_seconds' => $seconds, 'best_moves' => $moves],
                'draw_3' => ['games_played' => 0, 'games_won' => 0],
            ],
        ]];

        $this->actingAs($user)->putJson('/api/games/klondike/data/profile/default', $stats(9, 4, 240, 130))
            ->assertOk()
            ->assertJsonPath('data.game', GameSlug::Klondike->value);
        $this->actingAs($user)->putJson('/api/games/klondike/data/profile/default', [...$stats(3, 1, 180, 150), 'revision' => 1])
            ->assertOk()
            ->assertJsonPath('data.data.draws.draw_1', ['games_played' => 9, 'games_won' => 4, 'best_seconds' => 180, 'best_moves' => 130]);
        $this->actingAs($user)->putJson('/api/games/klondike/data/profile/default', $stats(3, -1, 180, 150))
            ->assertUnprocessable();

        $this->actingAs($user)->putJson('/api/games/klondike/data/save/autosave', [
            'data' => ['version' => 1, 'draw_count' => 3, 'winnable' => true, 'deck' => 'ABC', 'moves' => 'd w>c3', 'elapsed_seconds' => 12, 'counted' => true],
        ])->assertOk()->assertJsonPath('data.slot', 'autosave');

        $this->actingAs($user)->putJson('/api/games/klondike/data/level/1', ['data' => ['version' => 1]])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('slot');
    }

    public function test_mandarin_unit_progress_merges_from_two_devices(): void
    {
        $this->actingAs(User::factory()->create());
        $unit = '/api/games/mandarin/data/level/1';

        $this->putJson($unit, ['data' => ['words' => ['you' => ['clears' => 4, 'first' => '2026-12-28', 'last' => '2026-12-29']]]])->assertOk();
        $this->putJson($unit, ['data' => ['lessons' => ['u1-l1' => '2026-12-29'], 'words' => ['you' => ['clears' => 1], 'i' => ['clears' => 0]]]])
            ->assertOk()
            ->assertJsonPath('data.data.words.you', ['clears' => 4, 'first' => '2026-12-28', 'last' => '2026-12-29'])
            ->assertJsonPath('data.data.words.i.clears', 0)
            ->assertJsonPath('data.data.lessons.u1-l1', '2026-12-29');
        $this->putJson('/api/games/mandarin/data/profile/default', ['data' => ['days' => ['mon' => '2026-12-28']]])->assertOk();
        $this->putJson('/api/games/mandarin/data/save/autosave', ['data' => ['at' => 1]])->assertUnprocessable();
    }

    public function test_learning_mode_merges_cards_from_two_devices_and_lets_points_go_down(): void
    {
        $user = User::factory()->create();
        $url = '/api/games/learning/data/profile';
        $this->actingAs($user);

        $this->putJson("$url/inventory", ['data' => ['subject' => 'mandarin', 'points' => 8]])->assertOk();
        $this->putJson("$url/inventory", ['data' => ['subject' => null, 'points' => 2]])->assertOk()
            ->assertJsonPath('data.data.points', 2)
            ->assertJsonPath('data.data.subject', null);

        $this->putJson("$url/cards-8", ['data' => ['mandarin:hello' => [3, 100, 100]]])->assertOk();
        $this->putJson("$url/cards-8", ['data' => ['mandarin:hello' => [0, 200, 200]]])->assertOk();
        $this->putJson("$url/cards-8", ['data' => ['mandarin:bowl' => [1, 150, 150]]])->assertOk()
            ->assertJsonPath('data.data.mandarin:hello', [0, 200, 200])
            ->assertJsonPath('data.data.mandarin:bowl', [1, 150, 150]);

        foreach (['profile/default', 'profile/cards-9', 'profile/cards-0', 'level/1', 'save/autosave'] as $address) {
            $this->putJson("/api/games/learning/data/$address", ['data' => ['points' => 1]])->assertUnprocessable();
        }
    }

    public function test_tower_2_keeps_one_tower_per_account_in_its_main_save_slot(): void
    {
        $user = User::factory()->create();
        $tower = ['version' => 3, 'plates' => ['width' => 40, 'depth' => 40, 'plates' => [['floor' => 0, 'runs' => [1132, 16]]], 'utilities' => [], 'verticals' => []], 'corridors' => [], 'rooms' => [], 'nextRoomId' => 1, 'nextCoreId' => 1];

        $this->actingAs($user)
            ->putJson('/api/games/tower-2/data/save/main', ['data' => $tower])
            ->assertOk()
            ->assertJsonPath('data.game', GameSlug::Tower2->value)
            ->assertJsonPath('data.slot', 'main')
            ->assertJsonPath('data.data.plates.plates.0.runs', [1132, 16]);

        // One tower for now: other save slots, levels and the generic autosave are refused.
        foreach (['/api/games/tower-2/data/save/autosave', '/api/games/tower-2/data/save/second', '/api/games/tower-2/data/level/1'] as $url) {
            $this->actingAs($user)->putJson($url, ['data' => $tower])
                ->assertUnprocessable()
                ->assertJsonValidationErrors('slot');
        }
    }

    public function test_index_accepts_a_request_for_every_supported_game(): void
    {
        $slugs = array_map(static fn (GameSlug $game): string => $game->value, GameSlug::cases());

        // Game Select asks for every database-backed game at once, so the
        // `games` array limit must never fall behind the supported-game count.
        $this->actingAs(User::factory()->create())
            ->getJson('/api/games/data?'.http_build_query(['games' => $slugs]))
            ->assertOk()
            ->assertExactJson(['data' => []]);
    }

    public function test_math_horde_accepts_its_final_campaign_level(): void
    {
        $this->actingAs(User::factory()->create())
            ->putJson('/api/games/math-horde/data/level/12', [
                'data' => ['version' => 1, 'stars' => 3, 'score' => 900, 'survivors' => 25],
            ])
            ->assertOk()
            ->assertJsonPath('data.game', GameSlug::MathHorde->value)
            ->assertJsonPath('data.slot', '12');
    }

    public function test_tower_defense_accepts_only_its_campaign_levels(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->putJson('/api/games/tower-defense/data/level/30', [
                'data' => ['version' => 1, 'stars' => 3],
            ])
            ->assertOk()
            ->assertJsonPath('data.game', GameSlug::TowerDefense->value);

        $this->actingAs($user)
            ->putJson('/api/games/tower-defense/data/level/31', [
                'data' => ['version' => 1, 'stars' => 3],
            ])
            ->assertUnprocessable();
    }

    public function test_tower_defense_accepts_only_its_autosave_run_slot(): void
    {
        $this->actingAs(User::factory()->create())
            ->putJson('/api/games/tower-defense/data/save/autosave', [
                'data' => ['version' => 1, 'levelId' => 1],
            ])
            ->assertOk()
            ->assertJsonPath('data.game', GameSlug::TowerDefense->value)
            ->assertJsonPath('data.scope', 'save')
            ->assertJsonPath('data.slot', 'autosave');

        $this->putJson('/api/games/tower-defense/data/save/other', [
            'data' => ['version' => 1],
        ])->assertUnprocessable();
    }

    public function test_marble_works_accepts_its_final_campaign_level(): void
    {
        $this->actingAs(User::factory()->create())
            ->putJson('/api/games/marble-works/data/level/24', [
                'data' => ['version' => 1, 'stars' => 3, 'campaign_revision' => 2],
            ])
            ->assertOk()
            ->assertJsonPath('data.game', GameSlug::MarbleWorks->value)
            ->assertJsonPath('data.slot', '24');
    }

    public function test_a_rebuilt_campaign_replaces_the_inventory_and_lets_coins_go_down(): void
    {
        $url = '/api/games/parking-pickup/data/profile/inventory';
        $this->actingAs(User::factory()->create())
            ->putJson($url, ['data' => ['version' => 3, 'power_ups' => ['vip' => 2]]])
            ->assertOk();

        foreach ([120, 20] as $coins) {
            $this->putJson($url, ['data' => ['version' => 1, 'coins' => $coins, 'campaign_revision' => 2]])
                ->assertOk()
                ->assertJsonPath('data.data.coins', $coins)
                ->assertJsonMissingPath('data.data.power_ups');
        }
    }

    public function test_payload_must_be_an_array_within_the_size_limit(): void
    {
        $user = User::factory()->create();
        $url = '/api/games/parking-pickup/data/save/autosave';

        $this->actingAs($user)->putJson($url, [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('data');

        $this->actingAs($user)->putJson($url, ['data' => []])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('data');

        $this->actingAs($user)->putJson($url, ['data' => 'not-an-object'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('data');

        $this->actingAs($user)->putJson($url, ['data' => [['snapshot' => true]]])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('data');

        $this->actingAs($user)->putJson($url, ['data' => ['score' => 'invalid']])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('data');

        $this->actingAs($user)->putJson($url, [
            'data' => ['snapshot' => str_repeat('x', ValidGameDataPayload::MAX_ENCODED_BYTES)],
        ])->assertUnprocessable()->assertJsonValidationErrors('data');
    }

    public function test_delete_is_idempotent_and_user_deletion_cascades(): void
    {
        $user = User::factory()->create();
        $row = UserGameData::factory()->for($user)->create([
            'game' => GameSlug::MarbleSort,
            'scope' => GameDataScope::Save,
            'slot' => 'autosave',
        ]);

        $this->actingAs($user)
            ->deleteJson('/api/games/marble-sort/data/save/autosave', ['revision' => 0])
            ->assertNoContent();
        $this->assertDatabaseHas('user_game_data', ['id' => $row->id, 'is_deleted' => true]);

        $this->actingAs($user)
            ->deleteJson('/api/games/marble-sort/data/save/autosave', ['revision' => 0])
            ->assertNoContent();

        $this->actingAs($user)
            ->putJson('/api/games/marble-sort/data/save/autosave', [
                'data' => ['version' => 2, 'state' => ['moves' => 4]],
                'revision' => null,
            ])
            ->assertOk()
            ->assertJsonPath('status', 'saved')
            ->assertJsonPath('data.revision', 2)
            ->assertJsonPath('data.is_deleted', false);

        $cascadeRow = UserGameData::factory()->for($user)->create();
        $user->delete();

        $this->assertDatabaseMissing('user_game_data', ['id' => $cascadeRow->id]);
    }

    public function test_index_returns_all_supported_games_in_stable_order(): void
    {
        $user = User::factory()->create();
        UserGameData::factory()->for($user)->create([
            'game' => GameSlug::Hover,
            'scope' => GameDataScope::Profile,
        ]);
        UserGameData::factory()->for($user)->create([
            'game' => GameSlug::ChicksChallenge,
            'scope' => GameDataScope::Level,
            'slot' => '2',
        ]);
        UserGameData::factory()->for($user)->create([
            'game' => GameSlug::TwentyFortyEight,
            'scope' => GameDataScope::Profile,
        ]);

        $this->actingAs($user)->getJson('/api/games/data')
            ->assertOk()
            ->assertJsonCount(3, 'data')
            ->assertJsonPath('data.0.game', '2048')
            ->assertJsonPath('data.1.game', 'chicks-challenge')
            ->assertJsonPath('data.2.game', 'hover');
    }
}
