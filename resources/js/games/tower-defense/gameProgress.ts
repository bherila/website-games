import { z } from 'zod'

import { commitGameData, defineGameData, definitionRowKey, gameDataStorage } from '../_shared/gameDataPersistence'
import { defineLevelStarsProgress, type LevelStarsProgress } from '../_shared/levelStarsProgress'
import { starterLevels, UPGRADES } from './campaign'
import { type GameState, type HeroUpgrade, TOWER_DEFENSE_PROGRESS_STORAGE_KEY } from './gameTypes'
import { TOTAL_LEVELS } from './levels'

const progress = defineLevelStarsProgress({
  game: 'tower-defense',
  storageKey: TOWER_DEFENSE_PROGRESS_STORAGE_KEY,
  totalLevels: TOTAL_LEVELS,
  hardMode: true,
})

const metric = z.int().min(0).max(1_000_000)
const best = z.object({ score: metric, banked_gold: metric })
const ledger = z.object({
  upgrade_tier: z.int().min(0).max(6).default(0),
  // Old clients accept a maximum of six. Keep their progress readable.
  mastery: z.object({ upgrade_tier: z.int().min(0).max(3) }).optional(),
  choices: z.record(z.string().regex(/^slot[0-8]$/), z.enum(['magnet', 'boots', 'weapon'])).optional(),
  records: z.record(z.string().regex(/^[nh]([1-9]|[12]\d|30)$/), best).default({}),
  survival: z.record(z.string().regex(/^m([1-9]|[12]\d|30)$/), z.object({ best_wave: metric })).default({}),
  daily_record: z.int().min(0).default(0),
})
type Ledger = z.infer<typeof ledger>
export interface Campaign extends LevelStarsProgress {
  ledger?: Ledger
}

function parse(value: unknown): Campaign | null {
  const base = progress.parseSavedProgress(value)
  if (!base) return null
  const extras = z.object({ ledger }).safeParse(value)
  return extras.success ? { ...base, ledger: extras.data.ledger } : base
}

// The profile is merged recursively by Laravel. Only write earned metrics,
// never empty collections (PHP decodes an empty object as an empty list).
export const TOWER_DEFENSE_GAME_DATA = defineGameData<Campaign>({
  game: 'tower-defense',
  localStorageKey: TOWER_DEFENSE_PROGRESS_STORAGE_KEY,
  parse,
  encode: (value) => progress.gameData.encode(value).map((row) => {
    if (row.scope !== 'profile' || !value.ledger) return row
    const { records, survival, ...metrics } = value.ledger
    const data = {
      ...metrics,
      ...(Object.keys(records).length && { records }),
      ...(Object.keys(survival).length && { survival }),
    }
    return { ...row, data: { ...row.data, ledger: data } }
  }),
  decode: (rows) => {
    const base = progress.gameData.decode(rows)
    return base ? parse({ ...base, ledger: rows.get(definitionRowKey('profile', 'default'))?.data.ledger }) : null
  },
})

export const { createInitialProgress } = progress
export function loadProgress(storage: Pick<Storage, 'getItem'> | null = gameDataStorage()): Campaign {
  try {
    return parse(JSON.parse(storage?.getItem(TOWER_DEFENSE_PROGRESS_STORAGE_KEY) ?? 'null')) ?? createInitialProgress()
  } catch {
    return createInitialProgress()
  }
}

export function recordWin(value: Campaign, id: number, stars: number, hard = false): Campaign {
  if (!hard) return progress.recordWin(value, id, stars)

  return { ...value, hardStars: { ...value.hardStars, [id]: Math.max(stars, value.hardStars?.[id] ?? 0) } }
}

export function paidTiers(value: Campaign): number {
  const base = value.ledger?.upgrade_tier ?? 0
  return base < 6 ? base : base + (value.ledger?.mastery?.upgrade_tier ?? 0)
}

export function bank(value: Campaign): number {
  const earned = Object.values(value.ledger?.records ?? {}).reduce((sum, record) => sum + record.banked_gold, 0)
  const spent = UPGRADES.slice(0, paidTiers(value)).reduce((sum, upgrade) => sum + upgrade.cost, 0)
  return Math.max(0, earned - spent)
}

export function purchase(value: Campaign, branch?: HeroUpgrade): Campaign | null {
  const current = value.ledger ?? ledger.parse({})
  const tier = paidTiers(value)
  const upgrade = UPGRADES[tier]
  if (!upgrade || bank(value) < upgrade.cost) return null
  const choice = branch ?? upgrade.item
  if (starterLevels(tier, current.choices)[choice] >= 3) return null
  return { ...value, ledger: {
    ...current,
    upgrade_tier: Math.min(tier + 1, 6),
    ...(tier >= 6 ? { mastery: { upgrade_tier: tier - 5 } } : {}),
    choices: { ...current.choices, ['slot' + String(tier)]: choice },
  } }
}

export function recordKey(id: number, hard = false): string {
  return (hard ? 'h' : 'n') + String(id)
}

// Most significant digits are the UTC day. A stale device can't replace
// today's score with yesterday's, and the profile never grows with time.
const DAY_SCALE = 100_000
export function dailyBest(value: Campaign, day: number): number {
  const saved = value.ledger?.daily_record ?? 0
  return Math.floor(saved / DAY_SCALE) === day ? saved % DAY_SCALE : 0
}

export function score(state: GameState): number {
  return state.lives * 1000 + Math.min(999, Math.floor(Math.min(state.gold, state.goldCollected)))
}

export function finish(value: Campaign, state: GameState, stars: number): Campaign {
  const { id, hard } = state.level
  const current = value.ledger ?? ledger.parse({})
  if (state.endless) {
    const key = 'm' + String(id)
    const best_wave = Math.max(current.survival[key]?.best_wave ?? 0, state.waveNumber)
    return { ...value, ledger: { ...current, survival: { ...current.survival, [key]: { best_wave } } } }
  }
  if (state.status !== 'won') return value
  if (state.daily !== undefined) {
    return { ...value, ledger: { ...current, daily_record: Math.max(current.daily_record, state.daily * DAY_SCALE + score(state)) } }
  }
  const key = recordKey(id, hard)
  const prior = current.records[key]
  const record = {
    score: Math.max(prior?.score ?? 0, score(state)),
    banked_gold: Math.max(prior?.banked_gold ?? 0, Math.floor(Math.min(state.gold, state.goldCollected, 1_000_000))),
  }
  return { ...recordWin(value, id, stars, hard), ledger: { ...current, records: { ...current.records, [key]: record } } }
}

/** A victory must commit its stars before the active run can be discarded. */
export function saveProgress(value: Campaign, storage: Pick<Storage, 'setItem'> | null = gameDataStorage()): boolean {
  if (!storage) return false
  try {
    const serialized = JSON.stringify(value)
    if (storage === gameDataStorage()) return commitGameData('tower-defense', { [TOWER_DEFENSE_PROGRESS_STORAGE_KEY]: serialized })
    storage.setItem(TOWER_DEFENSE_PROGRESS_STORAGE_KEY, serialized)
    return true
  } catch {
    return false
  }
}
