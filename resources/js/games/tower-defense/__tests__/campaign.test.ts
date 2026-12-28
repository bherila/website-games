import { definitionRowKey } from '../../_shared/gameDataPersistence'
import { campaignRoster, equip } from '../campaign'
import { callNextWave, createGameState, pickElement, tickGame } from '../gameEngine'
import { bank, createInitialProgress, dailyBest, finish, loadProgress, paidTiers, purchase, score, TOWER_DEFENSE_GAME_DATA } from '../gameProgress'
import { levelById } from '../levels'
import { parseRunSnapshot, restoreRun, snapshotRun } from '../runSnapshot'

function win(gold: number, collected = gold, hard = false) {
  const state = createGameState(levelById(1, hard)!)
  state.status = 'won'
  state.gold = gold
  state.goldCollected = collected
  return state
}

it('grants later towers on both replays and respects the local ban without stranding a pick', () => {
  expect(campaignRoster(1, 1)).toEqual(['fire', 'water'])
  for (const hard of [true, false]) {
    const state = createGameState(levelById(1, hard)!)
    state.roster = campaignRoster(1, 8)
    state.pendingPicks = 1
    expect(pickElement(state, 'dark')).toBe(true)
  }
  const state = createGameState(levelById(7)!)
  state.roster = campaignRoster(7, 7)
  expect(pickElement(state, 'water')).toBe(false)
  expect(pickElement(state, 'fire')).toBe(true)
  expect(parseRunSnapshot({ ...snapshotRun(state), unlocked: ['water'] })).toBeNull()
  state.unlocked = [...state.roster]
  state.waveNumber = 4
  state.nextWaveIn = null
  tickGame(state, 1 / 30)
  expect(state.pendingPicks).toBe(0)
})

it('banks only leftover collected gold, pays improvements once and merges a Hard best independently', () => {
  const first = finish(createInitialProgress(), win(220, 100), 3)
  expect(bank(first)).toBe(100)
  const bought = purchase(first)!
  expect(bank(bought)).toBe(25)
  expect(purchase(bought)).toBeNull()
  const replay = finish(bought, win(100), 1)
  expect(bank(replay)).toBe(25)
  const improved = finish(replay, win(120, 170), 1)
  expect(bank(improved)).toBe(45)
  const both = finish(improved, win(70, 90, true), 2)
  expect(bank(both)).toBe(115)
  expect(both.stars[1]).toBe(3)
  expect(both.hardStars?.[1]).toBe(2)
  const state = createGameState(levelById(1)!)
  equip(state, both.ledger!.upgrade_tier)
  expect(restoreRun(snapshotRun(state)).hero.magnetLevel).toBe(1)
  const rows = TOWER_DEFENSE_GAME_DATA.encode(both)
  expect(TOWER_DEFENSE_GAME_DATA.decode(new Map(rows.map((row) => [
    definitionRowKey(row.scope, row.slot), { ...row, game: 'tower-defense' as const, revision: 1, updatedAt: null },
  ])))).toEqual(both)
})

it('keeps a daily best with the day of the original run, outside campaign progress', () => {
  const run = win(123)
  run.daily = 20123
  const best = finish(createInitialProgress(), run, 3)
  expect(dailyBest(best, 20123)).toBe(score(run))
  expect(dailyBest(best, 20124)).toBe(0)
  expect(best.stars).toEqual({})
  expect(bank(best)).toBe(0)
  expect(best.unlockedLevel).toBe(1)
})

it('extends Endless beyond the campaign finale and restores the next batch of waves deterministically', () => {
  const state = createGameState(levelById(1)!)
  state.endless = true
  state.waveNumber = state.level.waves - 1
  expect(callNextWave(state)).not.toBeNull()
  expect(state.waves.length).toBeGreaterThan(state.level.waves)
  const resumed = restoreRun(snapshotRun(state))
  expect(resumed.waves).toEqual(state.waves)
  expect(resumed.endless).toBe(true)
  expect(resumed.waves[9]?.boss).toBe(true)
  resumed.status = 'lost'
  const record = finish(createInitialProgress(), resumed, 1)
  expect(record.ledger?.survival.m1?.best_wave).toBe(state.waveNumber)
  expect(record.stars).toEqual({})
  expect(bank(record)).toBe(0)
})

it('keeps the original six ranks, caps branches and charges once per paid slot', () => {
  let campaign = finish(createInitialProgress(), win(10000), 3)
  for (let i = 0; i < 3; i++) campaign = purchase(campaign, 'weapon')!
  expect(purchase(campaign, 'weapon')).toBeNull()
  for (let i = 0; i < 3; i++) campaign = purchase(campaign, 'boots')!
  for (let i = 0; i < 3; i++) campaign = purchase(campaign, 'magnet')!
  const rows = TOWER_DEFENSE_GAME_DATA.encode(campaign)
  const decoded = TOWER_DEFENSE_GAME_DATA.decode(new Map(rows.map((row) => [
    definitionRowKey(row.scope, row.slot), { ...row, game: 'tower-defense' as const, revision: 1, updatedAt: null },
  ])))!
  expect(decoded).toEqual({ ...campaign, hardStars: {} })
  const saved = loadProgress({ getItem: () => JSON.stringify(decoded) })
  expect(paidTiers(saved)).toBe(9)
  expect(bank(saved)).toBe(1625)
  expect(purchase(saved)).toBeNull()
  const state = createGameState(levelById(1)!)
  equip(state, 6)
  expect(state.hero).toMatchObject({ speedLevel: 2, magnetLevel: 2, weaponLevel: 2 })
  const mixed = createGameState(levelById(1)!)
  equip(mixed, 4, { slot0: 'weapon', slot1: 'weapon', slot2: 'weapon', slot3: 'weapon' })
  expect(mixed.hero).toMatchObject({ speedLevel: 0, magnetLevel: 1, weaponLevel: 3 })
})
