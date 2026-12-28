import { createMuteStorage } from '../_shared/audio/muteStorage'
import { clampIntensity, createSynthSfx, type SynthRecipe, type SynthSfx } from '../_shared/audio/synthSfx'
import type { RunEvent } from './physics/runWorld'

export type MarbleSound = RunEvent['kind'] | 'place' | 'turn' | 'remove' | 'win' | 'fail'

/** Wooden-toy sounds: clicks and knocks while building, springs and chimes while marbles run. */
export const MARBLE_SOUNDS: Record<MarbleSound, SynthRecipe> = {
  // A piece snaps onto the pegboard.
  place: ({ tone, noise }) => {
    tone(320, 210, 0.08, 'triangle', 0.16)
    noise(0.03, 0.06, 2400, { filter: 'bandpass' })
  },
  turn: ({ tone }) => {
    tone(520, 640, 0.05, 'triangle', 0.1)
    tone(700, 640, 0.05, 'triangle', 0.08, 0.05)
  },
  remove: ({ tone }) => tone(300, 170, 0.11, 'triangle', 0.13),
  // The dropper's gate clicks open and the marble taps down.
  release: ({ tone, noise }) => {
    noise(0.025, 0.05, 3200, { filter: 'bandpass' })
    tone(980, 760, 0.07, 'sine', 0.1, 0.02)
  },
  // A tight spring lets go.
  launch: ({ tone, noise }) => {
    tone(180, 920, 0.2, 'triangle', 0.15)
    noise(0.16, 0.04, 900, { filter: 'bandpass', sweepTo: 2600, attack: 0.02 })
  },
  // A rounder, lower boing than the Launcher.
  bounce: ({ tone }) => {
    tone(170, 430, 0.12, 'sine', 0.2)
    tone(430, 300, 0.14, 'sine', 0.1, 0.11)
  },
  // The Switch's paddle clacks over: tick, tock.
  toggle: ({ tone }) => {
    tone(1150, 1000, 0.025, 'square', 0.04)
    tone(620, 560, 0.05, 'triangle', 0.12, 0.05)
  },
  shatter: ({ tone, noise }) => {
    noise(0.22, 0.12, 5200, { filter: 'highpass' })
    for (const [index, pitch] of [3100, 2500, 3700, 2100].entries()) tone(pitch, pitch * 0.96, 0.12, 'sine', 0.05, index * 0.035)
  },
  gem: ({ tone }) => {
    tone(1319, 1319, 0.1, 'triangle', 0.1)
    tone(1976, 1976, 0.28, 'sine', 0.1, 0.07)
  },
  // Rises with every marble that lands, so the last one can be heard coming.
  home: ({ tone, noise }, intensity) => {
    const pitch = 392 * (1 + clampIntensity(intensity))
    noise(0.05, 0.06, 700)
    tone(pitch, pitch, 0.22, 'triangle', 0.14, 0.02)
    tone(pitch * 1.5, pitch * 1.5, 0.18, 'sine', 0.06, 0.05)
  },
  win: ({ tone }) => {
    for (const [index, pitch] of [523, 659, 784, 1047, 1319].entries()) tone(pitch, pitch, 0.2, 'triangle', 0.13, 0.12 + (index * 0.09))
    tone(1047, 1047, 0.6, 'sine', 0.08, 0.58)
  },
  // A short sigh, not a buzzer: failing is part of building.
  fail: ({ tone }) => {
    tone(392, 370, 0.14, 'triangle', 0.12)
    tone(294, 247, 0.28, 'triangle', 0.12, 0.13)
  },
}

export const marbleMute = createMuteStorage('bwh.marble-works.muted.v1')

export function createMarbleSfx(muted: boolean): SynthSfx<MarbleSound> {
  return createSynthSfx(MARBLE_SOUNDS, { muted, minIntervalMs: { bounce: 50, toggle: 50, launch: 50, shatter: 60 } })
}
