import { z } from 'zod'

import { createEngineState } from './engine/engine'
import { createRng } from './engine/rng'
import type { EngineState } from './gameTypes'
import { TOTAL_LEVELS } from './maps/maps'

const point = z.object({ x: z.number(), z: z.number() })
const craft = z.object({
  pos: point, vel: point, heading: z.number(), angularVel: z.number(), altitude: z.number(),
  verticalVel: z.number(), airborne: z.boolean(), hasJumpPower: z.boolean(),
  stuckSec: z.number(), trapGraceSec: z.number(), arrowGraceSec: z.number(),
  speedEffect: z.object({ kind: z.enum(['boost', 'slow']), multiplier: z.number(), remainingSec: z.number() }).nullable(),
})
const run = z.object({
  seed: z.int().nonnegative(), roundIndex: z.int().nonnegative(), lossesOnMap: z.int().nonnegative(),
  flagValue: z.number(), mapScore: z.number(), score: z.number(), elapsedSec: z.number().nonnegative(),
  player: craft, drone: craft,
  flags: z.array(z.object({ collected: z.boolean() })),
  pods: z.array(z.object({ active: z.boolean(), respawnSec: z.number() })),
})

export function saveRound(state: EngineState, seed: number) {
  const { roundIndex, lossesOnMap, player, drone, flags, pods, score, mapScore, flagValue, elapsedSec } = state
  return { seed, roundIndex, lossesOnMap, player, drone, flags, pods, score, mapScore, flagValue, elapsedSec }
}

export function restoreRound(data: unknown, unlocked: number) {
  const parsed = run.safeParse(data)
  if (!parsed.success) return null
  const { seed, player, drone, flags, pods, ...values } = parsed.data
  if (values.roundIndex > 10_000) return null
  const state = createEngineState({ ...values, rng: createRng(seed) })
  if (state.roundIndex >= unlocked && unlocked < TOTAL_LEVELS) return null
  if (flags.length !== state.flags.length || pods.length !== state.pods.length) return null
  state.flags.forEach((flag, i) => Object.assign(flag, flags[i]))
  state.pods.forEach((pod, i) => Object.assign(pod, pods[i]))
  Object.assign(state.player, player)
  Object.assign(state.drone, drone)
  Object.assign(state, values)
  return { state, seed }
}
