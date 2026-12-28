<?php

namespace App\Services\Games;

use Illuminate\Support\Facades\DB;

/** Aggregate finished rounds only, using the same retention window as tower-defense:balance. */
final class TowerDefenseReview
{
    private const MIN_ROUNDS = 20;

    /** @return array{minimum: int, rounds: int, groups: list<array{level: int, hard: bool, waves: int, rounds: int, wins: int, peak: int|null, losses: int}>} */
    public function summary(): array
    {
        // Keep separate finish lines for resumed runs from the shorter Hard campaign.
        $rows = DB::table('tower_defense_results')
            ->where('month', '>=', now()->startOfMonth()->subMonths(2)->toDateString())
            ->select(['level', 'hard', 'waves', 'wave'])
            ->selectRaw('COUNT(*) AS rounds, SUM(CASE WHEN lives > 0 THEN 1 ELSE 0 END) AS wins')
            ->groupBy('level', 'hard', 'waves', 'wave')
            ->orderBy('level')->orderBy('hard')->orderBy('waves')->orderBy('wave')->get();

        $groups = [];
        $total = 0;
        foreach ($rows as $row) {
            $key = $row->level.'-'.$row->hard.'-'.$row->waves;
            $group = $groups[$key] ?? [
                'level' => (int) $row->level, 'hard' => (bool) $row->hard, 'waves' => (int) $row->waves,
                'rounds' => 0, 'wins' => 0, 'peak' => null, 'losses' => 0,
            ];
            $total += (int) $row->rounds;
            $group['rounds'] += (int) $row->rounds;
            $group['wins'] += (int) $row->wins;
            $losses = (int) $row->rounds - (int) $row->wins;
            // Ascending order means ties go to the first obstacle players hit.
            if ($losses > $group['losses']) {
                $group['peak'] = (int) $row->wave;
                $group['losses'] = $losses;
            }
            $groups[$key] = $group;
        }

        return [
            'minimum' => self::MIN_ROUNDS,
            'rounds' => $total,
            'groups' => array_values(array_filter($groups, static fn (array $group): bool => $group['rounds'] >= self::MIN_ROUNDS)),
        ];
    }
}
