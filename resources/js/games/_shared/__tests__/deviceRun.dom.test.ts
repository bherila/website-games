import { act, renderHook } from '@testing-library/react'

import { applyBlocks, restoreBlocks, saveBlocks } from '../../block-blaster/deviceRun'
import { LEVELS as BLOCKS } from '../../block-blaster/levels/levels'
import { buildLevelWorld } from '../../block-blaster/scene/physics/levelWorld'
import { restoreRound, saveRound } from '../../hover/deviceRun'
import { createEngineState, stepEngine } from '../../hover/engine/engine'
import { createRng } from '../../hover/engine/rng'
import { neutralInput } from '../../hover/input/inputState'
import { restoreTrack } from '../../marble-works/deviceRun'
import { LEVELS as TRACKS } from '../../marble-works/levels/levels'
import { restoreHorde } from '../../math-horde/deviceRun'
import { createGameState, tickGame } from '../../math-horde/gameEngine'
import { levelById } from '../../math-horde/levels'
import { restorePlates } from '../../plate-escape/deviceRun'
import { readRun, useDeviceRun } from '../deviceRun'

const json = (value: unknown): unknown => JSON.parse(JSON.stringify(value))

test('a hidden run survives page exit, and leaving the level clears it', () => {
  localStorage.clear()
  const { rerender } = renderHook((active: boolean) => useDeviceRun('hover', active, () => ({ score: 42 })), { initialProps: true })
  act(() => { window.dispatchEvent(new Event('pagehide')) })
  expect(readRun('hover', (data) => data)).toEqual({ score: 42 })
  rerender(false)
  expect(readRun('hover', (data) => data)).toBeNull()
})

test('a rotating platform, cleared blocks, flight times and remaining budget survive suspension', () => {
  const level = BLOCKS[6]!
  const world = buildLevelWorld(level)
  world.step(1 / 60)
  world.clearedBlockIds.add(world.blocks[0]!.id)
  const active = [{ body: world.blocks[1]!.body, firedAt: 9.5 }]
  const data = json(saveBlocks(level, world, 1, active, 10))
  expect(restoreBlocks(data, level.id - 1)).toBeNull()
  const { state } = restoreBlocks(data, level.id)!
  expect(state.shots).toBe(1)
  expect(state.balls[0]?.age).toBe(0.5)
  const restored = buildLevelWorld(level)
  applyBlocks(restored, state)
  expect(restored.clearedBlockIds).toEqual(world.clearedBlockIds)
  expect(restored.platforms[0]?.body.quaternion).toEqual(world.platforms[0]?.body.quaternion)
  expect(restored.blocks[1]?.body.position).toEqual(world.blocks[1]?.body.position)
  expect(restoreBlocks({ ...state, layout: 'obsolete' }, level.id)).toBeNull()
})

test('the extended campaign preserves shots and the original support under suspended pieces', () => {
  const arches = { ...BLOCKS[25]!, balls: 9 }
  const saved = saveBlocks(arches, buildLevelWorld(arches), 3, [], 0)
  const resumed = restoreBlocks(json(saved), 26)!
  expect(resumed.level.balls - resumed.state.shots).toBe(7)

  const courtyard = BLOCKS[29]!
  const square = { ...courtyard, platforms: [{ ...courtyard.platforms[0]!, shape: 'square' as const, radius: 2.35 }] }
  const first = saveBlocks(square, buildLevelWorld(square), 4, [], 0)
  const restored = restoreBlocks(json(first), 30)!
  expect(restored.level).toEqual(square)
  expect(saveBlocks(restored.level, buildLevelWorld(restored.level), 5, [], 1).layout).toBe(first.layout)
  expect(restoreBlocks({ ...first, layout: first.layout.replace('2.35', '2.45') }, 30)).toBeNull()
  expect(courtyard.platforms[0]?.shape).toBe('round')
})

test('a paused math run keeps gate state, horde counts and the pulse clock', () => {
  const state = createGameState(levelById(1)!)
  tickGame(state, 1 / 30)
  const saved = restoreHorde(json(state), 1)!
  expect(saved.hordes).toEqual(state.hordes)
  expect(saved.gatePairs).toEqual(state.gatePairs)
  expect(saved.progress).toBe(state.progress)
  expect(saved.events).toEqual([])
  expect(restoreHorde({ ...state, hordes: [] }, 1)).toBeNull()
})

test('the hover seed reproduces pickups and restores both craft without held input', () => {
  const state = createEngineState({ roundIndex: 0, rng: createRng(72), score: 5, lossesOnMap: 0 })
  stepEngine(state, neutralInput(), 1 / 60)
  state.flags[0]!.collected = true
  const saved = restoreRound(json(saveRound(state, 72)), 1)!.state
  expect(saved.player).toEqual(state.player)
  expect(saved.drone).toEqual(state.drone)
  expect(saved.flags).toEqual(state.flags)
  expect(saved.elapsedSec).toBe(state.elapsedSec)
  expect(saved.prevJumpHeld).toBe(false)
})

test('rebuild the plate puzzle and undo history only from legal turns', () => {
  const saved = restorePlates({ id: 1, moves: [['front-1', 0]] }, 1)!
  expect(saved.puzzle.removed).toEqual(['front-1'])
  expect(saved.history[0]?.removed).toEqual([])
  expect(restorePlates({ id: 1, moves: [['front-1', 0], ['front-1', 0]] }, 1)).toBeNull()
})

test('a saved track must still fit the board and the inventory', () => {
  const pieces = TRACKS[0]!.solution
  expect(restoreTrack({ id: 1, placements: pieces }, 1)?.placements).toMatchObject(pieces)
  expect(restoreTrack({ id: 1, placements: [...pieces, ...pieces] }, 1)).toBeNull()
})
