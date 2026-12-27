<?php

namespace App\Http\Controllers\Api;

use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

final class TowerDefenseResultController
{
    public function __invoke(Request $request): Response
    {
        $data = $request->validate([
            'result' => ['required', 'array:receipt,level,hard,waves,wave,lives,half_minutes'],
            'result.receipt' => ['required', 'uuid:4'],
            'result.level' => ['required', 'integer', 'between:1,30'],
            'result.hard' => ['required', 'boolean'],
            'result.waves' => ['required', 'integer', 'between:8,30'],
            'result.wave' => ['required', 'integer', 'min:1', 'lte:result.waves'],
            'result.lives' => ['required', 'integer', 'between:0,20'],
            'result.half_minutes' => ['required', 'integer', 'between:0,1440'],
        ])['result'];

        // Only a finished round can have lives left. Treat these as untrusted
        // observations, never as evidence for stars, unlocks or a leaderboard.
        if ((int) $data['lives'] > 0 && (int) $data['wave'] !== (int) $data['waves']) {
            abort(422, 'A victory must complete the last wave.');
        }

        DB::table('tower_defense_results')->insertOrIgnore([
            'receipt' => strtolower($data['receipt']),
            'month' => now()->startOfMonth()->toDateString(),
            'level' => $data['level'],
            'hard' => $data['hard'],
            'waves' => $data['waves'],
            'wave' => $data['wave'],
            'lives' => $data['lives'],
            'half_minutes' => $data['half_minutes'],
        ]);

        return response()->noContent();
    }
}
