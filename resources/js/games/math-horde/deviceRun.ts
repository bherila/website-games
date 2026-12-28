import { z } from 'zod'

import { createGameState } from './gameEngine'
import { type GameState, MAX_ARMY_SIZE } from './gameTypes'
import { levelById } from './levels'

const side = z.object({ hits: z.int().nonnegative(), value: z.int().nonnegative() })
const run = z.object({
  level: z.object({ id: z.int().positive() }),
  elapsed: z.number().nonnegative(), progress: z.number().nonnegative(), playerX: z.number(),
  armySize: z.int().min(1).max(MAX_ARMY_SIZE), score: z.int().nonnegative(), kills: z.int().nonnegative(),
  gatesClaimed: z.int().nonnegative(), fireCooldown: z.number(),
  gatePairs: z.array(z.object({
    id: z.string(), left: side, right: side, resolved: z.boolean(), chosen: z.enum(['left', 'right']).nullable(),
  })),
  hordes: z.array(z.object({
    id: z.string(), x: z.number(), z: z.number(), count: z.int().nonnegative(),
    status: z.enum(['active', 'destroyed', 'escaped']), nextPulseAt: z.number().nullable(),
  })),
})

export function restoreHorde(data: unknown, unlocked: number): GameState | null {
  const parsed = run.safeParse(data)
  if (!parsed.success) return null
  const { level: { id }, gatePairs, hordes, ...values } = parsed.data
  const level = levelById(id)
  if (!level || id > unlocked || values.progress >= level.length) return null
  const state = createGameState(level)
  if (gatePairs.length !== state.gatePairs.length || hordes.length !== state.hordes.length) return null
  for (const [i, pair] of state.gatePairs.entries()) {
    const saved = gatePairs[i]
    if (saved?.id !== pair.id) return null
    Object.assign(pair.left, saved.left)
    Object.assign(pair.right, saved.right)
    pair.resolved = saved.resolved
    pair.chosen = saved.chosen
  }
  for (const [i, horde] of state.hordes.entries()) {
    const saved = hordes[i]
    if (saved?.id !== horde.id || saved.count > horde.initialCount) return null
    Object.assign(horde, saved, { nextPulseAt: saved.nextPulseAt ?? Infinity })
  }
  return { ...state, ...values, targetX: values.playerX }
}
