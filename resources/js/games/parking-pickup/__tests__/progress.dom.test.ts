import { definitionRowKey, type GameDataDefinition, type GameDataSlotInput } from '../../_shared/gameDataPersistence'
import { LEVELS } from '../levels'
import { type Campaign, loadCampaign, loadLevel, PARKING_PICKUP_GAME_DATA, recordWin, saveLevel, saveWin, TOTAL_LEVELS } from '../progress'

type Rows = Parameters<GameDataDefinition['decode']>[0]

const rowsFrom = (slots: readonly GameDataSlotInput[], isDeleted = false): Rows => new Map(slots.map((slot) => [
  definitionRowKey(slot.scope, slot.slot),
  { game: 'parking-pickup', ...slot, isDeleted, revision: 1, updatedAt: null },
]))
const [STARS, COINS, ROUND] = PARKING_PICKUP_GAME_DATA
const stored = (definition: GameDataDefinition): unknown => JSON.parse(window.localStorage.getItem(definition.localStorageKey) ?? 'null')

const fresh: Campaign = { version: 1, unlockedLevel: 1, stars: {}, coins: 0 }
const saved = { level: 7, coins: 40, undos: 2, moves: ['3', 'tow 1', 'open'] }

beforeEach(() => window.localStorage.clear())

it('knows how many levels there are without loading them', () => {
  expect(TOTAL_LEVELS).toBe(LEVELS.length)
})

it('starts everyone afresh, whatever the first Parking Pickup left behind', () => {
  expect(loadCampaign()).toEqual(fresh)
  const first = rowsFrom([
    { scope: 'profile', slot: 'default', data: { version: 3, unlocked_level: 20, total_score: 900, high_score: 900 } },
    { scope: 'profile', slot: 'inventory', data: { version: 3, power_ups: { vip: 1 } } },
    { scope: 'level', slot: '1', data: { version: 3, stars: 3, score: 100 } },
    { scope: 'save', slot: 'autosave', data: { version: 3, state: { level: 4 } } },
  ])
  for (const definition of PARKING_PICKUP_GAME_DATA) expect(definition.decode(first)).toBeNull()
})

it('keeps the best stars, and coins from every win', () => {
  let campaign = recordWin(fresh, 1, 3, 25)
  campaign = recordWin(campaign, 1, 1, 25)
  expect(campaign).toMatchObject({ unlockedLevel: 2, stars: { 1: 3 }, coins: 50 })
  expect(recordWin(campaign, 2, 2, -80).coins).toBe(0)
  saveWin(campaign)
  expect(loadCampaign()).toEqual(campaign)
})

it('keeps an unfinished level until a win', () => {
  saveLevel(saved)
  expect(loadLevel()).toEqual(saved)
  saveWin(recordWin(fresh, 7, 3, 10))
  expect(loadLevel()).toBeNull()
})

it('sends rows the server can tell from the first game’s, and reads them back', () => {
  saveWin(recordWin(fresh, 1, 2, 15))
  saveLevel(saved)
  for (const definition of PARKING_PICKUP_GAME_DATA) {
    const slots = definition.encode(definition.parse(stored(definition)))
    for (const { data } of slots) expect(data).toMatchObject({ version: 1, campaign_revision: 2 })
    expect(definition.decode(rowsFrom(slots))).toEqual(definition.parse(stored(definition)))
  }
  expect(STARS.encode(STARS.parse(stored(STARS))).map(({ scope, slot }) => `${scope}/${slot}`)).toEqual(['profile/default', 'level/1'])
  expect(COINS.encode(COINS.parse(stored(COINS))).map(({ scope, slot }) => `${scope}/${slot}`)).toEqual(['profile/inventory'])
  expect(ROUND.decode(rowsFrom(ROUND.encode(ROUND.parse(stored(ROUND))), true))).toBeNull()
})

it.each([
  ['not JSON', '{'],
  ['another version', JSON.stringify({ version: 2, campaign_revision: 2, ...saved })],
  ['no such level', JSON.stringify({ version: 1, campaign_revision: 2, ...saved, level: TOTAL_LEVELS + 1 })],
  ['bad moves', JSON.stringify({ version: 1, campaign_revision: 2, ...saved, moves: [3] })],
])('ignores a saved level with %s', (_, raw) => {
  window.localStorage.setItem(ROUND.localStorageKey, raw)
  expect(loadLevel()).toBeNull()
})

it('plays on when nothing can be stored', () => {
  const setItem = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Full') })
  expect(() => {
    saveLevel(saved)
    saveWin(fresh)
  }).not.toThrow()
  setItem.mockRestore()
})

it.each([STARS, COINS])('keeps the last playable checkpoint if $localStorageKey cannot be saved', (target) => {
  const prior = { ...fresh, coins: 40, unlockedLevel: 7 }
  saveWin(prior)
  saveLevel(saved)
  const next = recordWin(prior, 7, 3, 15)
  const original = Storage.prototype.setItem
  const full = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
    if (key === target.localStorageKey) throw new DOMException('Full', 'QuotaExceededError')
    original.call(this, key, value)
  })
  try {
    expect(saveWin(next)).toBe(false)
    expect(loadCampaign()).toEqual(prior)
    expect(loadLevel()).toEqual(saved)
  } finally {
    full.mockRestore()
  }
  expect(saveWin(next)).toBe(true)
  expect(saveWin(next)).toBe(true)
  expect(loadCampaign()).toEqual(next)
  expect(loadLevel()).toBeNull()
})

it('rolls back a failed checkpoint deletion and can retry it without paying twice', () => {
  const prior = { ...fresh, coins: 40, unlockedLevel: 7 }
  saveWin(prior)
  saveLevel(saved)
  const next = recordWin(prior, 7, 3, 15)
  const blocked = jest.spyOn(Storage.prototype, 'removeItem').mockImplementationOnce(() => { throw new Error('Blocked') })
  try {
    expect(saveWin(next)).toBe(false)
    expect(loadLevel()).toEqual(saved)
    expect(loadCampaign()).toEqual(prior)
  } finally {
    blocked.mockRestore()
  }
  expect(saveWin(next)).toBe(true)
  expect(loadCampaign().coins).toBe(55)
  expect(loadLevel()).toBeNull()
})
