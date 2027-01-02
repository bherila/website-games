import { createMuteStorage } from '../_shared/audio/muteStorage'
import { clampIntensity, createSynthSfx, type SynthRecipe, type SynthSfx } from '../_shared/audio/synthSfx'
import { type Vehicle, VEHICLES } from './engine/types'
import type { Round, RoundEvent } from './play/round'

export type ParkingSound = 'chosen' | 'drive' | 'tow' | 'park' | 'board' | 'paid' | 'vip' | 'honk' | 'bigHonk' | 'open' | 'undo' | 'refuse' | 'breakdown' | 'repair' | 'win' | 'jam'

/** Toy-town sounds: soft motors, two-note horns, and a pop for every seat that fills. */
export const PARKING_SOUNDS: Record<ParkingSound, SynthRecipe> = {
  // A tick for every tap that counts, even when the vehicle has to wait its turn.
  chosen: ({ tone }) => tone(620, 780, 0.05, 'sine', 0.07),
  // A little motor revs up and away.
  drive: ({ tone, noise }) => {
    tone(95, 210, 0.3, 'sawtooth', 0.04)
    tone(190, 400, 0.26, 'triangle', 0.05, 0.02)
    noise(0.28, 0.03, 700, { sweepTo: 1500, attack: 0.05 })
  },
  // The winch clicks, then the vehicle swings up.
  tow: ({ tone }) => {
    for (let index = 0; index < 4; index++) tone(900 + index * 90, 800 + index * 90, 0.03, 'square', 0.03, index * 0.055)
    tone(240, 620, 0.32, 'triangle', 0.1, 0.2)
  },
  // Tires settle and the brake lets go.
  park: ({ tone, noise }) => {
    tone(170, 95, 0.12, 'sine', 0.13)
    noise(0.14, 0.03, 2600, { filter: 'bandpass', delay: 0.05, sweepTo: 1700, attack: 0.02 })
  },
  // Rises as the vehicle fills, so the last seat can be heard coming.
  board: ({ tone }, intensity) => {
    const pitch = 420 + 460 * clampIntensity(intensity)
    tone(pitch, pitch * 1.35, 0.07, 'sine', 0.12)
  },
  paid: ({ tone }) => {
    tone(1175, 1175, 0.09, 'triangle', 0.09)
    tone(1568, 1568, 0.2, 'triangle', 0.1, 0.07)
  },
  vip: ({ tone }) => {
    for (const [index, pitch] of [1047, 1319, 1568, 2093].entries()) tone(pitch, pitch, 0.18, 'triangle', 0.09, index * 0.07)
  },
  honk: ({ tone }) => {
    for (const delay of [0, 0.13]) {
      tone(440, 432, 0.1, 'square', 0.035, delay)
      tone(554, 546, 0.1, 'square', 0.03, delay)
    }
  },
  bigHonk: ({ tone }) => {
    tone(233, 226, 0.3, 'sawtooth', 0.06)
    tone(294, 286, 0.3, 'sawtooth', 0.05)
  },
  // The barrier lifts, with a bright bell at the top.
  open: ({ tone, noise }) => {
    noise(0.2, 0.04, 900, { filter: 'bandpass', sweepTo: 2200, attack: 0.03 })
    tone(330, 660, 0.18, 'triangle', 0.1)
    tone(1319, 1319, 0.25, 'sine', 0.09, 0.17)
  },
  undo: ({ tone }) => tone(760, 420, 0.13, 'sine', 0.1),
  refuse: ({ tone }) => {
    tone(260, 240, 0.09, 'triangle', 0.13)
    tone(196, 180, 0.14, 'triangle', 0.13, 0.1)
  },
  // The motor coughs twice and gives up.
  breakdown: ({ tone, noise }) => {
    for (const delay of [0, 0.16]) tone(130, 70, 0.11, 'sawtooth', 0.06, delay)
    noise(0.5, 0.05, 1800, { filter: 'bandpass', delay: 0.3, sweepTo: 600, attack: 0.05 })
  },
  // Two turns of a ratchet, then it runs again.
  repair: ({ tone }) => {
    for (let index = 0; index < 6; index++) tone(1500, 1300, 0.02, 'square', 0.03, index * 0.04 + (index > 2 ? 0.08 : 0))
    tone(440, 880, 0.2, 'triangle', 0.1, 0.36)
  },
  win: ({ tone }) => {
    for (const [index, pitch] of [523, 659, 784, 1047].entries()) tone(pitch, pitch, 0.2, 'triangle', 0.13, index * 0.1)
    tone(784, 784, 0.55, 'sine', 0.07, 0.42)
    tone(1319, 1319, 0.55, 'sine', 0.07, 0.42)
  },
  // Two tired horns.
  jam: ({ tone }) => {
    tone(349, 330, 0.24, 'triangle', 0.13)
    tone(277, 208, 0.5, 'triangle', 0.13, 0.26)
  },
}

export const parkingMute = createMuteStorage('bwh.parking-pickup.muted.v1')

export function createParkingSfx(muted: boolean): SynthSfx<ParkingSound> {
  return createSynthSfx(PARKING_SOUNDS, { muted, minIntervalMs: { drive: 60, board: 35, honk: 200, bigHonk: 300, paid: 60 } })
}

/** The sound for something that happened in a round, and how strong it is. */
export function soundFor(round: Round, event: RoundEvent): [sound: ParkingSound, intensity?: number] {
  // A repair truck has no entry in the rules.
  const vehicle = (id: number): Vehicle | undefined => round.state.vehicles[id]
  switch (event.type) {
    case 'chosen': return ['chosen']
    case 'left-lot': return [event.towed ? 'tow' : 'drive']
    case 'parked': return ['park']
    case 'boarded': return ['board', (event.seat + 1) / VEHICLES[vehicle(event.vehicle)!.kind].seats]
    case 'paid': return [vehicle(event.vehicle)?.kind === 'limo' ? 'vip' : 'paid']
    case 'honked': return [['bus', 'limo'].includes(vehicle(event.vehicle)?.kind ?? '') ? 'bigHonk' : 'honk']
    case 'finished': return [event.outcome === 'won' ? 'win' : 'jam']
    case 'broke-down': return ['breakdown']
    case 'repaired': return ['repair']
    case 'opened': return ['open']
    case 'undone': return ['undo']
    case 'refused': return ['refuse']
  }
}
