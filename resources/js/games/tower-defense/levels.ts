import { msg } from '@/i18n/translate'

import { ENEMIES } from './catalog'
import type { EnemyKind, LevelDef, WaveDef, WaveGroup } from './gameTypes'

const OPEN_ROW = '.............'

export const LEVELS: readonly LevelDef[] = [
  {
    id: 1, title: msg('Meadow Pass'), theme: 'meadow', waves: 8, startGold: 100, hpScale: 0.8, countScale: 0.85,
    picksAfter: [3, 6], elementOrder: ['nature', 'fire', 'water'],
    map: [
      '......S......', OPEN_ROW, OPEN_ROW, OPEN_ROW, '..##.....#...', OPEN_ROW, OPEN_ROW, OPEN_ROW, OPEN_ROW, '.......##....', OPEN_ROW,
      OPEN_ROW, '.#...........', OPEN_ROW, OPEN_ROW, OPEN_ROW, '.........##..', OPEN_ROW, OPEN_ROW, OPEN_ROW, '......E......',
    ],
  },
  {
    id: 2, title: msg('Twin Creeks'), theme: 'meadow', waves: 10, startGold: 110, hpScale: 0.95, countScale: 0.9,
    picksAfter: [0, 4, 8], elementOrder: ['fire', 'earth', 'nature', 'water'],
    map: [
      '..S..........', OPEN_ROW, OPEN_ROW, OPEN_ROW, OPEN_ROW, '~~~~~~~,,~~~~', OPEN_ROW, OPEN_ROW, OPEN_ROW, OPEN_ROW, OPEN_ROW,
      OPEN_ROW, OPEN_ROW, OPEN_ROW, '~~~,,~~~~~~~~', OPEN_ROW, OPEN_ROW, OPEN_ROW, OPEN_ROW, OPEN_ROW, '..........E..',
    ],
  },
  {
    id: 3, title: msg('Stone Garden'), theme: 'dunes', waves: 12, startGold: 120, hpScale: 1, countScale: 0.95,
    picksAfter: [0, 4, 8], elementOrder: ['earth', 'light', 'fire', 'dark'],
    map: [
      '......S......', OPEN_ROW, '..#.......#..', OPEN_ROW, '.....#.#.....', OPEN_ROW, '.#.........#.', OPEN_ROW, '....#...#....', OPEN_ROW, '.##..#.#..##.',
      OPEN_ROW, '....#...#....', OPEN_ROW, '.#.........#.', OPEN_ROW, '.....#.#.....', OPEN_ROW, '..#.......#..', OPEN_ROW, '......E......',
    ],
  },
  {
    id: 4, title: msg('Two Gates'), theme: 'dunes', waves: 14, startGold: 140, hpScale: 0.8, countScale: 0.85,
    picksAfter: [0, 4, 8, 12], elementOrder: ['light', 'dark', 'water', 'earth'],
    map: [
      '..S.......S..', OPEN_ROW, OPEN_ROW, OPEN_ROW, '.....###.....', '.....###.....', OPEN_ROW, OPEN_ROW, OPEN_ROW, OPEN_ROW, '##.........##',
      OPEN_ROW, OPEN_ROW, OPEN_ROW, OPEN_ROW, '.....~~~.....', '.....~~~.....', OPEN_ROW, OPEN_ROW, OPEN_ROW, '......E......',
    ],
  },
  {
    id: 5, title: msg('Frozen Switchback'), theme: 'tundra', waves: 15, startGold: 150, hpScale: 0.95, countScale: 1,
    picksAfter: [0, 4, 8, 12], elementOrder: ['water', 'fire', 'dark', 'nature'],
    map: [
      'S............', OPEN_ROW, OPEN_ROW, OPEN_ROW, OPEN_ROW, '#########,,..', OPEN_ROW, OPEN_ROW, OPEN_ROW, OPEN_ROW, '..,,#########',
      OPEN_ROW, OPEN_ROW, OPEN_ROW, OPEN_ROW, '#########,,..', OPEN_ROW, OPEN_ROW, OPEN_ROW, OPEN_ROW, 'E............',
    ],
  },
  {
    id: 6, title: msg('Glacier Lake'), theme: 'tundra', waves: 16, startGold: 160, hpScale: 0.85, countScale: 0.85,
    picksAfter: [0, 4, 8, 12], elementOrder: ['dark', 'nature', 'light', 'water'],
    map: [
      '......S......', OPEN_ROW, OPEN_ROW, OPEN_ROW, '....~~~~~....', '...~~~~~~~...', '...~~~~~~~...', '...~~~~~~~...', '....~~~~~....', OPEN_ROW, OPEN_ROW,
      OPEN_ROW, '...##...##...', OPEN_ROW, OPEN_ROW, OPEN_ROW, '.##.......##.', OPEN_ROW, OPEN_ROW, OPEN_ROW, '......E......',
    ],
  },
  {
    id: 7, title: msg('Cinder Crossing'), theme: 'ember', waves: 18, startGold: 170, hpScale: 0.9, countScale: 0.9,
    picksAfter: [0, 4, 8, 12, 16], elementOrder: ['fire', 'light', 'earth', 'dark', 'water'],
    map: [
      'S...........S', OPEN_ROW, OPEN_ROW, OPEN_ROW, OPEN_ROW, OPEN_ROW, '..~~~~~~~~~..', '..~.......~..', '..~.......~..', '..~.......~..', '..~...E...~..',
      '..~.......~..', '..~.......~..', '..~.......~..', '..~~~~,~~~~..', OPEN_ROW, OPEN_ROW, OPEN_ROW, OPEN_ROW, OPEN_ROW, OPEN_ROW,
    ],
  },
  {
    id: 8, title: msg('The Last Keep'), theme: 'dusk', waves: 20, startGold: 190, hpScale: 1.05, countScale: 1,
    picksAfter: [0, 4, 8, 12, 16], elementOrder: ['dark', 'earth', 'water', 'light', 'nature', 'fire'],
    map: [
      'S.....S.....S', OPEN_ROW, OPEN_ROW, '..#..#.#..#..', OPEN_ROW, OPEN_ROW, OPEN_ROW, '.#.........#.', OPEN_ROW, OPEN_ROW, '...#.....#...',
      OPEN_ROW, OPEN_ROW, '.#.........#.', OPEN_ROW, OPEN_ROW, '...~~~.~~~...', OPEN_ROW, OPEN_ROW, OPEN_ROW, '......E......',
    ],
  },
  {
    id: 9, title: msg('Reed Delta'), theme: 'meadow', waves: 13, startGold: 175, hpScale: 0.97, countScale: 0.97,
    picksAfter: [0, 4, 8], elementOrder: ['light', 'dark', 'water', 'fire', 'nature', 'earth'],
    map: [
      '.S.........S.', OPEN_ROW, OPEN_ROW, OPEN_ROW, '..~~~...~~~..', OPEN_ROW, OPEN_ROW, '~~~~,,~,,~~~~', OPEN_ROW, OPEN_ROW, OPEN_ROW,
      '.....###.....', OPEN_ROW, OPEN_ROW, OPEN_ROW, '~~,,~~~~~,,~~', OPEN_ROW, OPEN_ROW, OPEN_ROW, OPEN_ROW, '......E......',
    ],
  },
  {
    id: 10, title: msg('The Narrows'), theme: 'dunes', waves: 14, startGold: 165, hpScale: 1.15, countScale: 1,
    picksAfter: [0, 4, 8, 12], elementOrder: ['earth', 'light', 'dark', 'water', 'fire', 'nature'],
    map: [
      'S............', OPEN_ROW, OPEN_ROW, OPEN_ROW, '#########,...', OPEN_ROW, OPEN_ROW, OPEN_ROW, '...##########', OPEN_ROW, OPEN_ROW,
      OPEN_ROW, '####...######', OPEN_ROW, OPEN_ROW, OPEN_ROW, '...,,########', OPEN_ROW, OPEN_ROW, OPEN_ROW, '............E',
    ],
  },
  {
    id: 11, title: msg('North Wind'), theme: 'tundra', waves: 15, startGold: 180, hpScale: 0.99, countScale: 1,
    picksAfter: [0, 4, 8, 12], elementOrder: ['nature', 'earth', 'light', 'dark', 'water', 'fire'],
    map: [
      '...S.....S...', OPEN_ROW, OPEN_ROW, OPEN_ROW, OPEN_ROW, '##..~~~~~..##', '....~~~~~....', OPEN_ROW, OPEN_ROW, '..##.....##..', OPEN_ROW,
      OPEN_ROW, OPEN_ROW, '.....###.....', OPEN_ROW, OPEN_ROW, '~~,,~~~~~,,~~', OPEN_ROW, OPEN_ROW, OPEN_ROW, '......E......',
    ],
  },
  {
    id: 12, title: msg('Ash Steps'), theme: 'ember', waves: 15, startGold: 165, hpScale: 1.12, countScale: 0.97,
    picksAfter: [0, 4, 8, 12], elementOrder: ['fire', 'nature', 'earth', 'light', 'dark', 'water'],
    map: [
      '............S', OPEN_ROW, OPEN_ROW, '.........##..', OPEN_ROW, '......##.....', OPEN_ROW, '...##........', OPEN_ROW, '##....#######', OPEN_ROW,
      OPEN_ROW, '..######.....', OPEN_ROW, OPEN_ROW, '........#..##', OPEN_ROW, OPEN_ROW, OPEN_ROW, OPEN_ROW, 'E............',
    ],
  },
  {
    id: 13, title: msg('Moon Orchard'), theme: 'dusk', waves: 16, startGold: 195, hpScale: 0.86, countScale: 0.95,
    picksAfter: [0, 4, 8, 12], elementOrder: ['water', 'fire', 'nature', 'earth', 'light', 'dark'],
    map: [
      'S.....S.....S', OPEN_ROW, OPEN_ROW, OPEN_ROW, '.#..#...#..#.', OPEN_ROW, OPEN_ROW, '...#..#..#...', OPEN_ROW, OPEN_ROW, '.#..#...#..#.',
      OPEN_ROW, OPEN_ROW, '...#..#..#...', OPEN_ROW, OPEN_ROW, '~~~~~,,,~~~~~', OPEN_ROW, OPEN_ROW, OPEN_ROW, '......E......',
    ],
  },
  {
    id: 14, title: msg('Three Bridges'), theme: 'meadow', waves: 16, startGold: 165, hpScale: 1.09, countScale: 1,
    picksAfter: [0, 4, 8, 12], elementOrder: ['dark', 'water', 'fire', 'nature', 'earth', 'light'],
    map: [
      '......S......', OPEN_ROW, OPEN_ROW, OPEN_ROW, '~~,,~~,~~,,~~', OPEN_ROW, OPEN_ROW, OPEN_ROW, '....~~.~~....', '....~~.~~....', OPEN_ROW,
      OPEN_ROW, '~~~~~~,~~~~~~', OPEN_ROW, OPEN_ROW, OPEN_ROW, '~~,,~~~~~,,~~', OPEN_ROW, OPEN_ROW, OPEN_ROW, '..E..........',
    ],
  },
  {
    id: 15, title: msg('Sunken Court'), theme: 'dunes', waves: 17, startGold: 185, hpScale: 1, countScale: 1,
    picksAfter: [0, 4, 8, 12], elementOrder: ['light', 'dark', 'water', 'fire', 'nature', 'earth'],
    map: [
      '..S.......S..', OPEN_ROW, OPEN_ROW, OPEN_ROW, OPEN_ROW, '...#######...', '...#.....#...', '...#.....#...', OPEN_ROW, OPEN_ROW, '...#.....#...',
      '...#######...', OPEN_ROW, OPEN_ROW, OPEN_ROW, '###...#...###', OPEN_ROW, OPEN_ROW, OPEN_ROW, OPEN_ROW, '......E......',
    ],
  },
  {
    id: 16, title: msg('Shattered Ice'), theme: 'tundra', waves: 18, startGold: 185, hpScale: 1.04, countScale: 1,
    picksAfter: [0, 4, 8, 12, 16], elementOrder: ['earth', 'light', 'dark', 'water', 'fire', 'nature'],
    map: [
      '.S......S....', OPEN_ROW, OPEN_ROW, OPEN_ROW, '~~~~~,,~~~~~~', OPEN_ROW, '.....##...##.', OPEN_ROW, OPEN_ROW, OPEN_ROW, '~~,,~~~~~~~,,',
      '....~~.......', OPEN_ROW, OPEN_ROW, '.~~....~~....', OPEN_ROW, '~~~~~~,,~~~~~', OPEN_ROW, OPEN_ROW, OPEN_ROW, '...........E.',
    ],
  },
  {
    id: 17, title: msg('Furnace Mouth'), theme: 'ember', waves: 18, startGold: 185, hpScale: 1.06, countScale: 1.05,
    picksAfter: [0, 4, 8, 12, 16], elementOrder: ['nature', 'earth', 'light', 'dark', 'water', 'fire'],
    map: [
      'S...........S', OPEN_ROW, OPEN_ROW, '....#...#....', OPEN_ROW, OPEN_ROW, '###..###..###', OPEN_ROW, OPEN_ROW, '~~~~~,,,~~~~~', OPEN_ROW,
      OPEN_ROW, '###..###..###', OPEN_ROW, OPEN_ROW, '....#...#....', OPEN_ROW, OPEN_ROW, OPEN_ROW, OPEN_ROW, '......E......',
    ],
  },
  {
    id: 18, title: msg('Lantern Road'), theme: 'dusk', waves: 19, startGold: 170, hpScale: 1.15, countScale: 1,
    picksAfter: [0, 4, 8, 12, 16], elementOrder: ['fire', 'nature', 'earth', 'light', 'dark', 'water'],
    map: [
      '......S......', OPEN_ROW, OPEN_ROW, OPEN_ROW, '....#####....', '..#.......#..', OPEN_ROW, OPEN_ROW, '...#.....#...', OPEN_ROW, OPEN_ROW,
      '....#...#....', OPEN_ROW, OPEN_ROW, '#####...#####', OPEN_ROW, OPEN_ROW, '......#......', OPEN_ROW, OPEN_ROW, '............E',
    ],
  },
  {
    id: 19, title: msg('Floodplain'), theme: 'meadow', waves: 20, startGold: 200, hpScale: 0.98, countScale: 1,
    picksAfter: [0, 4, 8, 12, 16], elementOrder: ['water', 'fire', 'nature', 'earth', 'light', 'dark'],
    map: [
      'S....S......S', OPEN_ROW, OPEN_ROW, OPEN_ROW, '~~~,,~~~~,,~~', OPEN_ROW, OPEN_ROW, OPEN_ROW, '...~~~....~~~', '...~~~....~~~', OPEN_ROW,
      OPEN_ROW, OPEN_ROW, '~~,,~~~~,,~~~', OPEN_ROW, OPEN_ROW, '~~~~...~~~~~~', OPEN_ROW, OPEN_ROW, OPEN_ROW, '..E..........',
    ],
  },
  {
    id: 20, title: msg('High Mesa'), theme: 'dunes', waves: 20, startGold: 190, hpScale: 0.98, countScale: 1,
    picksAfter: [0, 4, 8, 12, 16], elementOrder: ['dark', 'water', 'fire', 'nature', 'earth', 'light'],
    map: [
      'S...........S', OPEN_ROW, OPEN_ROW, '....#####....', OPEN_ROW, OPEN_ROW, '...#######...', '...#######...', OPEN_ROW, OPEN_ROW, '..##.....##..',
      OPEN_ROW, OPEN_ROW, '..#########..', '.....###.....', OPEN_ROW, OPEN_ROW, OPEN_ROW, OPEN_ROW, OPEN_ROW, '......E......',
    ],
  },
  {
    id: 21, title: msg('Whiteout'), theme: 'tundra', waves: 18, startGold: 190, hpScale: 1.13, countScale: 1.05,
    picksAfter: [0, 4, 8, 12, 16], elementOrder: ['light', 'dark', 'water', 'fire', 'nature', 'earth'],
    map: [
      'S...........S', OPEN_ROW, OPEN_ROW, OPEN_ROW, '###,,,#######', OPEN_ROW, OPEN_ROW, '..~~~...~~~..', OPEN_ROW, OPEN_ROW, '#######,,,###',
      OPEN_ROW, OPEN_ROW, '....~~~~.....', OPEN_ROW, OPEN_ROW, '###,,,#######', OPEN_ROW, OPEN_ROW, OPEN_ROW, '......E......',
    ],
  },
  {
    id: 22, title: msg('Charred Fork'), theme: 'ember', waves: 19, startGold: 175, hpScale: 1.07, countScale: 1.05,
    picksAfter: [0, 4, 8, 12, 16], elementOrder: ['earth', 'light', 'dark', 'water', 'fire', 'nature'],
    map: [
      '......S......', OPEN_ROW, OPEN_ROW, OPEN_ROW, '..#########..', OPEN_ROW, OPEN_ROW, '....~~~~~....', '....~~~~~....', '.....~~~.....', OPEN_ROW,
      OPEN_ROW, '~~~,,~~~,,~~~', OPEN_ROW, OPEN_ROW, '#####,,,#####', OPEN_ROW, OPEN_ROW, OPEN_ROW, OPEN_ROW, '......E......',
    ],
  },
  {
    id: 23, title: msg('Ghost Harbor'), theme: 'dusk', waves: 20, startGold: 205, hpScale: 0.97, countScale: 1.05,
    picksAfter: [0, 4, 8, 12, 16], elementOrder: ['nature', 'earth', 'light', 'dark', 'water', 'fire'],
    map: [
      '.S....S....S.', OPEN_ROW, OPEN_ROW, OPEN_ROW, '..~~.....~~..', OPEN_ROW, OPEN_ROW, '~~~~~,,,~~~~~', OPEN_ROW, OPEN_ROW, '..##..#..##..',
      OPEN_ROW, OPEN_ROW, '....~~.~~....', OPEN_ROW, OPEN_ROW, '~~~,,~~~,,~~~', OPEN_ROW, OPEN_ROW, OPEN_ROW, '......E......',
    ],
  },
  {
    id: 24, title: msg('Twin Orchards'), theme: 'meadow', waves: 20, startGold: 190, hpScale: 1.11, countScale: 1.05,
    picksAfter: [0, 4, 8, 12, 16], elementOrder: ['fire', 'nature', 'earth', 'light', 'dark', 'water'],
    map: [
      'S...........S', OPEN_ROW, OPEN_ROW, '..##.....##..', OPEN_ROW, OPEN_ROW, '..##.....##..', OPEN_ROW, '~~~~,,~~~~~~~', OPEN_ROW, OPEN_ROW,
      '..##.....##..', OPEN_ROW, OPEN_ROW, '~~~~~~~,,~~~~', OPEN_ROW, '..##.....##..', OPEN_ROW, OPEN_ROW, OPEN_ROW, '.E...........',
    ],
  },
  {
    id: 25, title: msg('Blinding Sands'), theme: 'dunes', waves: 20, startGold: 195, hpScale: 1.08, countScale: 1.05,
    picksAfter: [0, 4, 8, 12, 16], elementOrder: ['water', 'fire', 'nature', 'earth', 'light', 'dark'],
    map: [
      '...S.....S...', OPEN_ROW, OPEN_ROW, OPEN_ROW, '....#...#....', OPEN_ROW, OPEN_ROW, '..##.....##..', OPEN_ROW, OPEN_ROW, '##...###...##',
      OPEN_ROW, '..##.....##..', OPEN_ROW, OPEN_ROW, '....#...#....', OPEN_ROW, '~~~.......~~~', OPEN_ROW, OPEN_ROW, '......E......',
    ],
  },
  {
    id: 26, title: msg('Icebound'), theme: 'tundra', waves: 21, startGold: 210, hpScale: 1.08, countScale: 1.08,
    picksAfter: [0, 4, 8, 12, 16], elementOrder: ['dark', 'water', 'fire', 'nature', 'earth', 'light'],
    map: [
      'S.....S.....S', OPEN_ROW, OPEN_ROW, OPEN_ROW, '~~~,,~~~,,~~~', OPEN_ROW, '.....###.....', OPEN_ROW, OPEN_ROW, '~~~~~~,~~~~~~', OPEN_ROW,
      OPEN_ROW, '....#...#....', OPEN_ROW, OPEN_ROW, '~~,,~~~~~,,~~', OPEN_ROW, OPEN_ROW, OPEN_ROW, OPEN_ROW, '......E......',
    ],
  },
  {
    id: 27, title: msg('River of Fire'), theme: 'ember', waves: 21, startGold: 195, hpScale: 1.17, countScale: 1.06,
    picksAfter: [0, 4, 8, 12, 16], elementOrder: ['light', 'dark', 'water', 'fire', 'nature', 'earth'],
    map: [
      'S.........S..', OPEN_ROW, OPEN_ROW, '~~...~~~~~~~~', OPEN_ROW, OPEN_ROW, OPEN_ROW, '~~~~~~~...~~~', OPEN_ROW, OPEN_ROW, '...###.......',
      OPEN_ROW, OPEN_ROW, '~~~...~~~~~~~', OPEN_ROW, OPEN_ROW, '~~~~~~~~...~~', OPEN_ROW, OPEN_ROW, OPEN_ROW, '............E',
    ],
  },
  {
    id: 28, title: msg('Night Watch'), theme: 'dusk', waves: 22, startGold: 210, hpScale: 0.92, countScale: 1.05,
    picksAfter: [0, 4, 8, 12, 16, 20], elementOrder: ['earth', 'light', 'dark', 'water', 'fire', 'nature'],
    map: [
      'S.....S.....S', OPEN_ROW, OPEN_ROW, OPEN_ROW, '..##..#..##..', OPEN_ROW, OPEN_ROW, '#####...#####', OPEN_ROW, OPEN_ROW, '....~~~~~....',
      '....~~~~~....', OPEN_ROW, OPEN_ROW, '.###.....###.', OPEN_ROW, '....#...#....', OPEN_ROW, OPEN_ROW, OPEN_ROW, '......E......',
    ],
  },
  {
    id: 29, title: msg('Crown Ridge'), theme: 'dunes', waves: 23, startGold: 195, hpScale: 0.96, countScale: 1.07,
    picksAfter: [0, 4, 8, 12, 16, 20], elementOrder: ['nature', 'earth', 'light', 'dark', 'water', 'fire'],
    map: [
      'S...........S', OPEN_ROW, OPEN_ROW, '...#.....#...', OPEN_ROW, '.###..#..###.', OPEN_ROW, '.....###.....', OPEN_ROW, '###...#...###', OPEN_ROW,
      OPEN_ROW, '....#####....', OPEN_ROW, OPEN_ROW, '##..#####..##', OPEN_ROW, '.....#.#.....', OPEN_ROW, OPEN_ROW, '......E......',
    ],
  },
  {
    id: 30, title: msg('Citadel of Dawn'), theme: 'dusk', waves: 25, startGold: 230, hpScale: 1.06, countScale: 1.06,
    picksAfter: [0, 4, 8, 12, 16, 20], elementOrder: ['fire', 'nature', 'earth', 'light', 'dark', 'water'],
    map: [
      'S...S...S...S', OPEN_ROW, OPEN_ROW, OPEN_ROW, '..##..#..##..', OPEN_ROW, OPEN_ROW, '~~,,~~~~~,,~~', OPEN_ROW, OPEN_ROW, '....#####....',
      '....#...#....', OPEN_ROW, '..#.......#..', OPEN_ROW, '~~~,,~~~,,~~~', OPEN_ROW, '...##...##...', OPEN_ROW, OPEN_ROW, '......E......',
    ],
  },
]

export const TOTAL_LEVELS = LEVELS.length

export function levelById(id: number, hard = false): LevelDef | null {
  const level = LEVELS.find((level) => level.id === id) ?? null
  if (!level || !hard) return level

  // Play through the next boss. The additional waves already scale up health
  // and group sizes, so keep the opening close to the map the player learned.
  const waves = (Math.floor(level.waves / 5) + 1) * 5
  return { ...level, hard: true, waves, hpScale: level.hpScale * 1.05, countScale: level.countScale * 1.03 }
}

interface Pattern {
  groups: readonly { kind: EnemyKind; share: number }[]
}

// The early waves introduce one enemy at a time; later waves cycle the mixed patterns.
const INTRO_PATTERNS: readonly Pattern[] = [
  { groups: [{ kind: 'grunt', share: 1 }] },
  { groups: [{ kind: 'grunt', share: 1.2 }] },
  { groups: [{ kind: 'swift', share: 1.3 }] },
  { groups: [{ kind: 'grunt', share: 0.7 }, { kind: 'swarm', share: 1 }] },
]
const CYCLE_PATTERNS: readonly Pattern[] = [
  { groups: [{ kind: 'brute', share: 0.45 }, { kind: 'grunt', share: 0.6 }] },
  { groups: [{ kind: 'flyer', share: 0.75 }, { kind: 'swift', share: 0.5 }] },
  { groups: [{ kind: 'sapper', share: 0.6 }, { kind: 'grunt', share: 0.7 }] },
  { groups: [{ kind: 'swarm', share: 1.6 }, { kind: 'brute', share: 0.3 }] },
]

/** Health climbs steadily then bends upward, so late waves need upgrades, not just more towers. */
export function waveHpMultiplier(level: LevelDef, wave: number): number {
  const step = wave - 1

  return level.hpScale * (1 + (0.2 * step) + (0.02 * step * step))
}

export function waveCoinMultiplier(wave: number): number {
  return 1 + (0.09 * (wave - 1))
}

/** The whole campaign is data: every level's waves come from this one deterministic rule. */
export function buildWaves(level: LevelDef): WaveDef[] {
  const waves: WaveDef[] = []
  for (let number = 1; number <= level.waves; number += 1) {
    const baseCount = (5.5 + (number * 0.55)) * level.countScale
    const boss = number % 5 === 0
    const groups: WaveGroup[] = []
    if (boss) {
      const bosses = number >= 15 ? 2 : 1
      groups.push({ kind: 'boss', count: bosses, interval: ENEMIES.boss.interval, delay: 0 })
      groups.push({ kind: number % 2 === 0 ? 'swift' : 'grunt', count: Math.round(baseCount * 0.5), interval: 0.9, delay: 2 })
    } else {
      const index = number - 1 - Math.floor(number / 5)
      // Later maps rotate the mixed groups and vary when anti-air is needed.
      const offset = level.id <= 8 ? 0 : level.id % CYCLE_PATTERNS.length
      const pattern = INTRO_PATTERNS[index] ?? CYCLE_PATTERNS[(index - INTRO_PATTERNS.length + offset) % CYCLE_PATTERNS.length]
      let delay = 0
      for (const group of pattern?.groups ?? []) {
        const count = Math.max(1, Math.round(baseCount * group.share))
        groups.push({ kind: group.kind, count, interval: ENEMIES[group.kind].interval, delay })
        delay += (count * ENEMIES[group.kind].interval * 0.55) + 0.5
      }
    }
    waves.push({
      number,
      element: number <= 2 ? null : level.elementOrder[(number - 3) % level.elementOrder.length] ?? null,
      groups,
      hpMultiplier: waveHpMultiplier(level, number),
      coinMultiplier: waveCoinMultiplier(number),
      boss,
    })
  }

  return waves
}
