import { createSynthSfx, type SynthRecipe, type SynthSfx } from '../../_shared/audio/synthSfx'

export type SfxName = 'draw' | 'place' | 'foundation' | 'blocked' | 'undo' | 'win'

export const SFX_RECIPES: Record<SfxName, SynthRecipe> = {
  // Paper sounds: a short brush for a turned card, a duller tap for one put down.
  draw: ({ noise }) => noise(0.07, 0.1, 2600, { filter: 'bandpass', sweepTo: 4200, q: 0.8 }),
  place: ({ noise, tone }) => {
    noise(0.05, 0.12, 1400, { filter: 'lowpass' })
    tone(190, 120, 0.05, 'sine', 0.08)
  },
  foundation: ({ noise, tone }) => {
    noise(0.04, 0.08, 1600, { filter: 'lowpass' })
    tone(660, 880, 0.12, 'sine', 0.07)
  },
  blocked: ({ tone }) => tone(170, 130, 0.08, 'triangle', 0.08),
  undo: ({ noise }) => noise(0.08, 0.08, 3600, { filter: 'bandpass', sweepTo: 1800, q: 0.8 }),
  win: ({ tone }) => {
    tone(523, 523, 0.14, 'triangle', 0.13)
    tone(659, 659, 0.14, 'triangle', 0.13, 0.12)
    tone(784, 784, 0.14, 'triangle', 0.13, 0.24)
    tone(1047, 1047, 0.5, 'triangle', 0.14, 0.36)
  },
}

export function createSfxEngine(muted: boolean): SynthSfx<SfxName> {
  return createSynthSfx(SFX_RECIPES, { muted, volume: 1, attack: 0.008, minIntervalMs: { foundation: 50, blocked: 200 } })
}
