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

// Each slot costs the same on every path. Merging two devices takes the
// highest paid tier without charging twice for competing choices in one slot.
// The first six defaults preserve the original purchases.
export const UPGRADES: { item: HeroUpgrade; cost: number }[] = [
  { item: 'magnet', cost: 75 }, { item: 'boots', cost: 150 }, { item: 'weapon', cost: 300 },
  { item: 'magnet', cost: 500 }, { item: 'boots', cost: 750 }, { item: 'weapon', cost: 1200 },
  { item: 'magnet', cost: 1500 }, { item: 'boots', cost: 1800 }, { item: 'weapon', cost: 2100 },
]

export const BRANCHES: HeroUpgrade[] = ['magnet', 'boots', 'weapon']
export type Choices = Readonly<Record<string, HeroUpgrade>>

export function starterLevels(tier: number, choices: Choices = {}): Record<HeroUpgrade, number> {
  const levels = { boots: 0, weapon: 0, magnet: 0 }
  for (const [index, { item }] of UPGRADES.slice(0, tier).entries()) {
    const choice = choices['slot' + String(index)] ?? item
    // Concurrent devices can select different paths. Every paid slot still
    // grants one rank even if their merged choices exceed a branch's cap.
    const branch = levels[choice] < 3 ? choice : BRANCHES.find((id) => levels[id] < 3)!
    levels[branch]++
  }
  return levels
}

export function equip(state: GameState, tier: number, choices?: Choices): void {
  const levels = starterLevels(tier, choices)
  state.hero.speedLevel += levels.boots
  state.hero.magnetLevel += levels.magnet
  state.hero.weaponLevel += levels.weapon
}

export type PlayMode = 'campaign' | 'endless' | 'daily'
export function modeOf(state: GameState): PlayMode {
  return state.daily !== undefined ? 'daily' : state.endless ? 'endless' : 'campaign'
}
