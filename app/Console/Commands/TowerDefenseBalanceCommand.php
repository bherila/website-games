<?php

namespace App\Console\Commands;

use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

#[Signature('tower-defense:balance {--prune : Delete results older than the last three calendar months}')]
#[Description('Show finished rounds, wins and loss waves by month, map, mode and campaign length.')]
final class TowerDefenseBalanceCommand extends Command
{
    public function handle(): int
    {
        $results = DB::table('tower_defense_results');
        if ($this->option('prune')) {
            $results->where('month', '<', now()->startOfMonth()->subMonths(2)->toDateString())->delete();

            return self::SUCCESS;
        }

        $rows = $results->select(['month', 'level', 'hard', 'waves'])
            ->selectRaw('COUNT(*) AS rounds, SUM(CASE WHEN lives > 0 THEN 1 ELSE 0 END) AS wins')
            ->selectRaw('AVG(NULLIF(lives, 0)) AS survivors, AVG(half_minutes) AS duration')
            ->groupBy('month', 'level', 'hard', 'waves')
            ->orderByDesc('month')->orderBy('level')->orderBy('hard')->orderBy('waves')
            ->get();
        $summary = [];
        foreach ($rows as $row) {
            $summary[] = [
                $row->month, $row->level, $row->hard ? 'Hard' : 'Normal', $row->waves, $row->rounds,
                round(100 * $row->wins / $row->rounds, 1).'%',
                $row->survivors === null ? '-' : round($row->survivors, 1),
                round($row->duration / 2, 1),
            ];
        }
        $this->table(['Month', 'Map', 'Mode', 'Waves', 'Rounds', 'Win rate', 'Avg lives on win', 'Avg minutes'], $summary);

        $losses = DB::table('tower_defense_results')->where('lives', 0)
            ->select(['month', 'level', 'hard', 'waves', 'wave'])->selectRaw('COUNT(*) AS losses')
            ->groupBy('month', 'level', 'hard', 'waves', 'wave')
            ->orderByDesc('month')->orderByDesc('losses')->orderBy('level')->orderBy('wave')->get();
        $breakdown = [];
        foreach ($losses as $row) {
            $breakdown[] = [$row->month, $row->level, $row->hard ? 'Hard' : 'Normal', $row->waves, $row->wave, $row->losses];
        }
        $this->table(['Month', 'Map', 'Mode', 'Waves', 'Lost on wave', 'Losses'], $breakdown);

        return self::SUCCESS;
    }
}
