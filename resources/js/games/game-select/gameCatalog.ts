import { formatNumber, msg, t, tn } from '@/i18n/translate'

import type { LevelSelectProgress } from '../_shared/LevelSelectGrid'
import { loadScoreSummary as loadTwenty48Summary } from '../2048/gameProgress'
import { BOARD_SIZES as TWENTY48_BOARD_SIZES } from '../2048/gameTypes'
import { loadProgress as loadBlockBlasterProgress } from '../block-blaster/gameProgress'
import { TOTAL_LEVELS as BLOCK_BLASTER_TOTAL_LEVELS } from '../block-blaster/gameTypes'
import { loadProgress as loadChicksProgress } from '../chicks-challenge/gameProgress'
import { TOTAL_LEVELS as CHICKS_TOTAL_LEVELS } from '../chicks-challenge/gameTypes'
import { loadProgress as loadHoverProgress } from '../hover/gameProgress'
import { TOTAL_LEVELS as HOVER_TOTAL_LEVELS } from '../hover/maps/maps'
import { formatDuration } from '../klondike/formatDuration'
import { loadStatsSummary as loadKlondikeSummary } from '../klondike/gameProgress'
import { loadProgress as loadMarbleSortProgress } from '../marble-sort/gameProgress'
import { TOTAL_LEVELS as MARBLE_SORT_TOTAL_LEVELS } from '../marble-sort/levels'
import { loadProgress as loadMarbleWorksProgress } from '../marble-works/gameProgress'
import { TOTAL_LEVELS as MARBLE_WORKS_TOTAL_LEVELS } from '../marble-works/gameTypes'
import { loadProgress as loadMathHordeProgress } from '../math-horde/gameProgress'
import { TOTAL_LEVELS as MATH_HORDE_TOTAL_LEVELS } from '../math-horde/gameTypes'
import { loadCampaign as loadParkingPickupProgress, TOTAL_LEVELS as PARKING_PICKUP_TOTAL_LEVELS } from '../parking-pickup/progress'
import { loadProgress as loadPlateEscapeProgress } from '../plate-escape/gameProgress'
import { LEVELS as PLATE_ESCAPE_LEVELS } from '../plate-escape/level'
import { loadProgress as loadTowerDefenseProgress } from '../tower-defense/gameProgress'
import { TOTAL_LEVELS as TOWER_DEFENSE_TOTAL_LEVELS } from '../tower-defense/levels'
import { loadProgress as loadTowerProgress } from '../tower-throwback/gameProgress'
import { TOTAL_MILESTONES as TOWER_TOTAL_LEVELS } from '../tower-throwback/gameTypes'

export const GAME_SELECT_PATH = '/'

interface GameCatalogEntryBase {
  slug: string
  /** English, marked with `msg()`; the page translates it. */
  title: string
  emoji: string
  /** English, marked with `msg()`; the page translates it. */
  description: string
  href: string
}

/** A campaign game: the card reports cleared levels and earned stars. */
export interface LevelGameCatalogEntry extends GameCatalogEntryBase {
  kind: 'levels'
  totalLevels: number
  loadProgress: () => LevelSelectProgress
}

/**
 * An endless, score-driven game with no level campaign: the card reports a short
 * list of label/value stats instead of levels and stars.
 */
export interface ScoreGameCatalogEntry extends GameCatalogEntryBase {
  kind: 'score'
  loadSummary: () => GameScoreSummary
}

export type GameCatalogEntry = LevelGameCatalogEntry | ScoreGameCatalogEntry

export interface GameProgressSummary {
  kind: 'levels'
  started: boolean
  levelsCleared: number
  starsEarned: number
  totalLevels: number
  totalStars: number
}

export interface GameSummaryStat {
  /** English, marked with `msg()`; the page translates it. */
  label: string
  value: string
}

export interface GameScoreSummary {
  kind: 'score'
  started: boolean
  /** Shown instead of the stats for a player who hasn't started yet. */
  emptyLabel: string
  stats: readonly GameSummaryStat[]
}

export type GameCardSummary = GameProgressSummary | GameScoreSummary

const CATALOG: GameCatalogEntry[] = [
  {
    kind: 'levels',
    slug: 'plate-escape',
    title: msg('Plate Escape'),
    emoji: '🔩',
    description: msg('Turn a 3D assembly, sort colorful screws, and free every plate in a gentle mechanical puzzle.'),
    href: '/plate-escape',
    totalLevels: PLATE_ESCAPE_LEVELS.length,
    loadProgress: () => loadPlateEscapeProgress(),
  },
  {
    kind: 'levels',
    slug: 'math-horde',
    title: msg('Math Horde'),
    emoji: '🤖',
    description: msg('Break math gates, multiply your neon army, and blast through enemy hordes and bosses.'),
    href: '/math-horde',
    totalLevels: MATH_HORDE_TOTAL_LEVELS,
    loadProgress: () => loadMathHordeProgress(),
  },
  {
    kind: 'levels',
    slug: 'parking-pickup',
    title: msg('Parking Pickup'),
    emoji: '🚕',
    description: msg('Send vehicles out of a packed parking lot so everyone can board a ride of their color.'),
    href: '/parking-pickup',
    totalLevels: PARKING_PICKUP_TOTAL_LEVELS,
    loadProgress: () => loadParkingPickupProgress(),
  },
  {
    kind: 'levels',
    slug: 'marble-sort',
    title: msg('Marble Sort'),
    emoji: '🎱',
    description: msg('Pop crates onto the conveyor and sort marbles into matching blocks before the belt fills up.'),
    href: '/marble-sort',
    totalLevels: MARBLE_SORT_TOTAL_LEVELS,
    loadProgress: () => loadMarbleSortProgress(),
  },
  {
    kind: 'levels',
    slug: 'marble-works',
    title: msg('Marble Works'),
    emoji: '🎢',
    description: msg('Build a marble run from ramps, tubes, turns and jumps to roll the marble into the basket.'),
    href: '/marble-works',
    totalLevels: MARBLE_WORKS_TOTAL_LEVELS,
    loadProgress: () => loadMarbleWorksProgress(),
  },
  {
    kind: 'levels',
    slug: 'tower-defense',
    title: msg('Tower Defense'),
    emoji: '🏰',
    description: msg('Run your hero around the field to build towers and mazes, collect the gold, and hold back wave after wave.'),
    href: '/tower-defense',
    totalLevels: TOWER_DEFENSE_TOTAL_LEVELS,
    loadProgress: () => loadTowerDefenseProgress(),
  },
  {
    kind: 'levels',
    slug: 'block-blaster',
    title: msg('Block Blaster'),
    emoji: '🎪',
    description: msg('Aim the cannon and clear every block tower with a limited supply of balls.'),
    href: '/block-blaster',
    totalLevels: BLOCK_BLASTER_TOTAL_LEVELS,
    loadProgress: () => loadBlockBlasterProgress(),
  },
  {
    kind: 'levels',
    slug: 'hover',
    title: msg('Hover'),
    emoji: '🛸',
    description: msg('Race a rival drone through neon mazes in first-person hovercraft capture-the-flag.'),
    href: '/hover',
    totalLevels: HOVER_TOTAL_LEVELS,
    loadProgress: () => loadHoverProgress(),
  },
  {
    kind: 'levels',
    slug: 'chicks-challenge',
    title: msg("Chick's Challenge"),
    emoji: '🐥',
    description: msg('Guide the chick to every chip through keys, boots, ice, and monsters in a step-based tile puzzler.'),
    href: '/chicks-challenge',
    totalLevels: CHICKS_TOTAL_LEVELS,
    loadProgress: () => loadChicksProgress(),
  },
  {
    kind: 'levels',
    slug: 'tower-throwback',
    title: msg('Tower Throwback'),
    emoji: '🏙️',
    description: msg('Grow an empty lot into a 100-story skyscraper — a SimTower throwback with elevators, tenants, and a living economy.'),
    href: '/tower-throwback',
    totalLevels: TOWER_TOTAL_LEVELS,
    loadProgress: () => loadTowerProgress(),
  },
  {
    kind: 'score',
    slug: '2048',
    title: msg('2048'),
    emoji: '🔢',
    description: msg('Swipe to slide and merge numbered tiles into 2048 — with undo, four board sizes, and no level to finish.'),
    href: '/2048',
    loadSummary: () => summarizeTwenty48(),
  },
  {
    kind: 'score',
    slug: 'klondike',
    title: msg('Klondike Solitaire'),
    emoji: '🃏',
    description: msg('Build each suit up from its ace. Draw one card or three, and deal only games that can be won.'),
    href: '/klondike',
    loadSummary: () => summarizeKlondike(),
  },
]

/**
 * The cards shown on the game-select page, in display order. Games with their own
 * backend or runtime add themselves through {@link registerGame} (see
 * `registerGames.ts`) so this module never imports their internals.
 */
export const GAME_CATALOG: readonly GameCatalogEntry[] = CATALOG

/**
 * Appends a game's card to the catalog. Registering a slug that is already present
 * replaces that entry in place, so repeated registration is harmless.
 */
export function registerGame(entry: GameCatalogEntry): void {
  const existing = CATALOG.findIndex((candidate) => candidate.slug === entry.slug)
  if (existing === -1) {
    CATALOG.push(entry)
  } else {
    CATALOG[existing] = entry
  }
}

/** Builds the card summary for either catalog variant. */
export function summarizeEntry(entry: GameCatalogEntry): GameCardSummary {
  return entry.kind === 'score'
    ? entry.loadSummary()
    : summarizeProgress(entry.loadProgress(), entry.totalLevels)
}

/**
 * Collapses per-level star records into card-level totals; star entries above
 * the current level count are ignored so a shrunken campaign can't overflow.
 */
export function summarizeProgress(progress: LevelSelectProgress, totalLevels: number): GameProgressSummary {
  let levelsCleared = 0
  let starsEarned = 0

  for (const [levelId, stars] of Object.entries(progress.stars)) {
    if (Number(levelId) > totalLevels) {
      continue
    }

    levelsCleared += 1
    starsEarned += Math.min(3, Math.max(0, stars))
  }

  return {
    kind: 'levels',
    started: levelsCleared > 0,
    levelsCleared,
    starsEarned,
    totalLevels,
    totalStars: totalLevels * 3,
  }
}

function summarizeTwenty48(): GameScoreSummary {
  const summary = loadTwenty48Summary()

  return {
    kind: 'score',
    started: summary.gamesPlayed > 0 || summary.bestScore > 0,
    emptyLabel: tn(':count board size · not played yet|:count board sizes · not played yet', TWENTY48_BOARD_SIZES.length),
    stats: [
      { label: msg('Best'), value: formatNumber(summary.bestScore) },
      { label: msg('Highest tile'), value: formatNumber(summary.highestTile) },
      { label: msg('Games played'), value: formatNumber(summary.gamesPlayed) },
    ],
  }
}

function summarizeKlondike(): GameScoreSummary {
  const summary = loadKlondikeSummary()

  return {
    kind: 'score',
    started: summary.gamesPlayed > 0,
    emptyLabel: t('Draw 1 or draw 3 · not played yet'),
    stats: [
      { label: msg('Games won'), value: formatNumber(summary.gamesWon) },
      { label: msg('Games played'), value: formatNumber(summary.gamesPlayed) },
      ...(summary.bestSeconds === null ? [] : [{ label: msg('Best time'), value: formatDuration(summary.bestSeconds) }]),
    ],
  }
}
