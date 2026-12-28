import { commitGameData, type DatabaseGameSlug, defineGameData, definitionRowKey, type GameDataDefinition, gameDataStorage } from '../_shared/gameDataPersistence'
import { defineLevelStarsProgress, type LevelStarsProgress } from '../_shared/levelStarsProgress'
import { isRecord, parseArray, parseInteger, parseString } from '../_shared/progressParsers'
import type { SavedRound } from './play/round'

export const TOTAL_LEVELS = 40

const GAME: DatabaseGameSlug = 'parking-pickup'
/** The rebuilt campaign starts everyone afresh: rows of the first game carry no revision and are ignored. */
const CAMPAIGN_REVISION = 2
const VERSION = 1
const COINS_KEY = 'bwh.parking-pickup.coins.v1'
const ROUND_KEY = 'bwh.parking-pickup.round.v1'

const stars = defineLevelStarsProgress({
  game: GAME,
  storageKey: 'bwh.parking-pickup.progress.v1',
  totalLevels: TOTAL_LEVELS,
  campaignRevision: CAMPAIGN_REVISION,
})

interface Purse { version: typeof VERSION, coins: number }

function parsePurse(value: unknown): Purse | null {
  if (!isRecord(value) || value.version !== VERSION) return null
  const coins = parseInteger(value.coins, 0)
  return coins === null ? null : { version: VERSION, coins }
}

/** The level that was left unfinished. */
export interface SavedLevel extends SavedRound { level: number }

function parseLevel(value: unknown): SavedLevel | null {
  if (!isRecord(value) || value.version !== VERSION || value.campaign_revision !== CAMPAIGN_REVISION) return null
  const level = parseInteger(value.level, 1)
  const coins = parseInteger(value.coins, 0)
  const undos = parseInteger(value.undos, 0)
  const moves = parseArray(value.moves, parseString)
  if (level === null || level > TOTAL_LEVELS || coins === null || undos === null || moves === null) return null
  return { level, coins, undos, moves }
}

const writeLevel = (saved: SavedLevel): Record<string, unknown> => ({ version: VERSION, campaign_revision: CAMPAIGN_REVISION, ...saved })

// Coins go down as well as up, so they live in the inventory row, which the server replaces instead of merging.
const COINS_DATA = defineGameData<Purse>({
  game: GAME,
  localStorageKey: COINS_KEY,
  parse: parsePurse,
  encode: (purse) => [{ scope: 'profile', slot: 'inventory', data: { ...purse, campaign_revision: CAMPAIGN_REVISION } }],
  decode: (rows) => {
    const data = rows.get(definitionRowKey('profile', 'inventory'))?.data
    return data?.campaign_revision === CAMPAIGN_REVISION ? parsePurse(data) : null
  },
})

const ROUND_DATA = defineGameData<Record<string, unknown>>({
  game: GAME,
  localStorageKey: ROUND_KEY,
  parse: (value) => {
    const saved = parseLevel(value)
    return saved && writeLevel(saved)
  },
  encode: (data) => [{ scope: 'save', slot: 'autosave', data }],
  decode: (rows) => {
    const row = rows.get(definitionRowKey('save', 'autosave'))
    const saved = row && !row.isDeleted ? parseLevel(row.data) : null
    return saved && writeLevel(saved)
  },
  clearSlots: [{ scope: 'save', slot: 'autosave' }],
})

// The catalog only loads stars. Promote guest progress when the game can also migrate the wallet and round.
export const PARKING_PICKUP_CATALOG_DATA: GameDataDefinition = { ...stars.gameData, promoteLocal: false }
export const PARKING_PICKUP_GAME_DATA = [stars.gameData, COINS_DATA, ROUND_DATA] as const

export interface Campaign extends LevelStarsProgress { coins: number }

function read(key: string): unknown {
  try {
    return JSON.parse(gameDataStorage()?.getItem(key) ?? 'null')
  } catch {
    return null
  }
}

export function loadCampaign(): Campaign {
  return { ...stars.loadProgress(), coins: parsePurse(read(COINS_KEY))?.coins ?? 0 }
}

/** `earned` is what the level paid minus what was spent on spaces, so it can be negative. */
export function recordWin(campaign: Campaign, level: number, earnedStars: number, earned: number): Campaign {
  return { ...stars.recordWin(campaign, level, earnedStars), coins: Math.max(0, campaign.coins + earned) }
}

/**
 * Commit an absolute balance, never an increment. Retrying a failed win cannot
 * pay twice. The old checkpoint is the last key touched, after stars and coins.
 * A boost replaces the checkpoint with the new round without deleting it first.
 */
export function saveCampaign({ coins, ...progress }: Campaign, next: SavedLevel | null): boolean {
  return commitGameData(GAME, {
    [stars.gameData.localStorageKey]: JSON.stringify(progress),
    [COINS_KEY]: JSON.stringify({ version: VERSION, coins } satisfies Purse),
    [ROUND_KEY]: next && JSON.stringify(writeLevel(next)),
  })
}

export function saveWin(campaign: Campaign): boolean {
  return saveCampaign(campaign, null)
}

export function loadLevel(): SavedLevel | null {
  return parseLevel(read(ROUND_KEY))
}

export function saveLevel(saved: SavedLevel): boolean {
  return commitGameData(GAME, { [ROUND_KEY]: JSON.stringify(writeLevel(saved)) })
}
