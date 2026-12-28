import type { Body } from 'cannon-es'
import { useRef } from 'react'
import { z } from 'zod'

import { readRun, useDeviceRun } from '../_shared/deviceRun'
import { LEVELS } from './levels/levels'
import type { LevelDef } from './levels/levelTypes'
import type { LevelWorld } from './scene/physics/levelWorld'

const coordinate = z.number().min(-1000).max(1000)
const vector = z.tuple([coordinate, coordinate, coordinate])
const bodySchema = z.object({
  position: vector, velocity: vector, spin: vector,
  rotation: z.tuple([coordinate, coordinate, coordinate, coordinate]).refine((q) => Math.abs(Math.hypot(...q) - 1) < 0.01),
})
const run = z.object({
  id: z.int().positive(), layout: z.string(), elapsed: z.number().nonnegative(), shots: z.int().positive(),
  platforms: z.array(bodySchema), blocks: z.array(bodySchema.nullable()),
  balls: z.array(z.object({ body: bodySchema, age: z.number().nonnegative() })),
})
export type BlockRun = z.infer<typeof run>

export function loadBlockRun(unlocked: number) {
  return readRun('block-blaster', (data) => restoreBlocks(data, unlocked))
}

export function useBlockCheckpoint(active: boolean, enabled: boolean) {
  const checkpointRef = useRef<(() => unknown) | null>(null)
  useDeviceRun('block-blaster', active, () => checkpointRef.current?.(), enabled)
  return checkpointRef
}

function capture(body: Body) {
  const { x, y, z, w } = body.quaternion
  return { position: body.position.toArray(), velocity: body.velocity.toArray(), spin: body.angularVelocity.toArray(), rotation: [x, y, z, w] }
}

export function saveBlocks(level: LevelDef, world: LevelWorld, shots: number, balls: { body: Body, firedAt: number }[], now: number) {
  return {
    id: level.id, shots, elapsed: world.elapsed, layout: JSON.stringify(level),
    platforms: world.platforms.map(({ body }) => capture(body)),
    blocks: world.blocks.map((block) => world.clearedBlockIds.has(block.id) ? null : capture(block.body)),
    balls: balls.map(({ body, firedAt }) => ({ body: capture(body), age: Math.max(0, now - firedAt) })),
  }
}

/** The level as it is played with a ball bought with learning points. */
export const withExtraBall = (level: LevelDef): LevelDef => ({ ...level, balls: level.balls + 1 })

// Only accept layouts we shipped. The arches gained one ball without moving
// any pieces. Keep the old courtyard floor until retry so a suspended piece
// resting on a square corner still has a surface under it.
function checkpointLevel(state: BlockRun): LevelDef | null {
  const level = LEVELS[state.id - 1]
  if (!level || state.layout === JSON.stringify(level)) return level ?? null
  if (state.layout === JSON.stringify(withExtraBall(level))) return withExtraBall(level)
  if (level.id === 26 && state.shots <= 9 && state.layout === JSON.stringify({ ...level, balls: 9 })) return level
  if (level.id === 30) {
    const square: LevelDef = {
      ...level,
      platforms: level.platforms.map((platform) => ({ ...platform, shape: 'square', radius: 2.35 })),
    }
    if (state.layout === JSON.stringify(square)) return square
  }
  return null
}

export function restoreBlocks(data: unknown, unlocked: number) {
  const parsed = run.safeParse(data)
  if (!parsed.success) return null
  const state = parsed.data
  const level = checkpointLevel(state)
  if (!level || level.id > unlocked || state.shots > level.balls
    || state.balls.length > state.shots || state.platforms.length !== level.platforms.length
    || !state.blocks.some(Boolean) || state.blocks.length !== level.platforms.flatMap((p) => p.blocks).length) return null
  return { state, level }
}

export function restoreBody(body: Body, data: z.infer<typeof bodySchema>): void {
  body.position.set(...data.position)
  body.previousPosition.copy(body.position)
  body.velocity.set(...data.velocity)
  body.angularVelocity.set(...data.spin)
  body.quaternion.set(...data.rotation)
  body.previousQuaternion.copy(body.quaternion)
  body.aabbNeedsUpdate = true
}

export function applyBlocks(world: LevelWorld, state: BlockRun): void {
  world.elapsed = state.elapsed
  world.platforms.forEach(({ body }, i) => restoreBody(body, state.platforms[i]!))
  world.blocks.forEach(({ body, id }, i) => {
    const saved = state.blocks[i]
    if (saved) restoreBody(body, saved)
    else {
      world.clearedBlockIds.add(id)
      world.handles.world.removeBody(body)
    }
  })
}
