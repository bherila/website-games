/**
 * Presentation helper: turn the engine's EvalBreakdown into a labeled, signed
 * factor list for the inspect panel. Only non-zero terms are shown, which
 * naturally filters to what's relevant per unit kind (e.g. parking only affects
 * offices, view/glass only glass-backed units), so no per-kind config is needed.
 */

import { msg, t } from '@/i18n/translate'

import type { EvalBreakdown } from '../engine/occupancy'

export interface EvalFactorLine {
  key: string
  label: string
  /** Signed contribution to the score: positive = bonus, negative = penalty. */
  value: number
}

// Penalties are stored as positive magnitudes and subtracted, so they carry sign -1.
const FACTORS: Array<{ key: keyof EvalBreakdown; label: string; sign: 1 | -1 }> = [
  { key: 'amenityBonus', label: msg('Nearby amenities'), sign: 1 },
  { key: 'landmarkBonus', label: msg('Nearby landmark'), sign: 1 },
  { key: 'fallsViewBonus', label: msg('Falls view'), sign: 1 },
  { key: 'affinityBonus', label: msg('Good neighbors'), sign: 1 },
  { key: 'superLobbyBonus', label: msg('Grand lobby'), sign: 1 },
  { key: 'glassBonus', label: msg('View / natural light'), sign: 1 },
  { key: 'liveWorkBonus', label: msg('Jobs in the tower'), sign: 1 },
  { key: 'requestBonus', label: msg('Fulfilled request'), sign: 1 },
  { key: 'noisePenalty', label: msg('Noise'), sign: -1 },
  { key: 'congestionPenalty', label: msg('Elevator congestion (peak today)'), sign: -1 },
  { key: 'restroomComfortPenalty', label: msg('No restroom on the floor'), sign: -1 },
  { key: 'trashPenalty', label: msg('Trash nearby'), sign: -1 },
  { key: 'dirtyPenalty', label: msg('Dirty'), sign: -1 },
  { key: 'incidentPenalty', label: msg('Incident damage'), sign: -1 },
  { key: 'parkingPenalty', label: msg('Parking shortfall'), sign: -1 },
  { key: 'infestationPenalty', label: msg('Infestation nearby'), sign: -1 },
]

export function evalFactorLines(breakdown: EvalBreakdown): EvalFactorLine[] {
  const lines: EvalFactorLine[] = []
  for (const factor of FACTORS) {
    const magnitude = Math.round(breakdown[factor.key])
    if (magnitude === 0) {
      continue
    }
    lines.push({ key: factor.key, label: t(factor.label), value: factor.sign * magnitude })
  }
  return lines
}
