import { ELEMENT_IDS } from './catalog'
import type { ElementId, GameState, HeroUpgrade } from './gameTypes'

export const INTRODUCED: Record<ElementId, number> = { fire: 1, water: 1, nature: 2, earth: 3, light: 5, dark: 8 }

// Arrow towers and walls always remain available. Skip the first appearance of each tower.
export const EXCLUDED: Partial<Record<number, ElementId>> = {
  7: 'water', 10: 'earth', 13: 'nature', 16: 'fire', 19: 'light', 22: 'dark', 25: 'water', 28: 'earth',
}

export function campaignRoster(id: number, unlockedLevel: number): ElementId[] {
  return ELEMENT_IDS.filter((element) => INTRODUCED[element] <= unlockedLevel && EXCLUDED[id] !== element)
}

// Every player gets the same map and loaned towers, even on a new device offline.
export const CHALLENGES: { id: number; roster: ElementId[] }[] = [
  { id: 1, roster: ['light', 'nature'] },
  { id: 2, roster: ['fire', 'water', 'dark'] },
  { id: 3, roster: ['earth', 'light', 'nature'] },
  { id: 4, roster: ['fire', 'water', 'light'] },
  { id: 2, roster: ['earth', 'water', 'dark'] },
  { id: 5, roster: ['fire', 'water', 'nature'] },
  { id: 3, roster: ['fire', 'earth', 'dark'] },
]

export function today(): number {
  return Math.floor(Date.now() / 86_400_000)
}

export function challenge(day: number) {
  return CHALLENGES[day % CHALLENGES.length]!
}

// A fixed purchase order means two offline devices can reconcile purchases by
// taking the higher tier. A repeated sync never spends a second time.
export const UPGRADES: { item: HeroUpgrade; cost: number }[] = [
  { item: 'magnet', cost: 75 }, { item: 'boots', cost: 150 }, { item: 'weapon', cost: 300 },
  { item: 'magnet', cost: 500 }, { item: 'boots', cost: 750 }, { item: 'weapon', cost: 1200 },
]

export function equip(state: GameState, tier: number): void {
  for (const { item } of UPGRADES.slice(0, tier)) {
    if (item === 'boots') state.hero.speedLevel++
    if (item === 'magnet') state.hero.magnetLevel++
    if (item === 'weapon') state.hero.weaponLevel++
  }
}

export type PlayMode = 'campaign' | 'endless' | 'daily'
export function modeOf(state: GameState): PlayMode {
  return state.daily !== undefined ? 'daily' : state.endless ? 'endless' : 'campaign'
}
