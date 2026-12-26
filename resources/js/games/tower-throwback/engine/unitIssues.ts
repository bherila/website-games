/**
 * Pure derivation of a unit's active "issues" — the problems a player should
 * resolve before a tenant leaves. Shared by the inspect panel (full list with
 * fix hints) and the map issues overlay (worst severity → badge color), so both
 * agree on what counts as a warning vs a critical problem.
 *
 * Severity model (per design):
 *   critical (red)  — losing or already-lost tenant / earning nothing:
 *                     offline, infested, no route, imminent/actual vacancy.
 *   warning (yellow) — act soon, tenant still in place: no restroom/reception,
 *                     trash overflow, dirty room, desirability slipping.
 */

import { msg, t } from '@/i18n/translate'

import type { RentTier, Unit, VacancyReason } from '../gameTypes'
import { TUNING } from '../gameTypes'
import { weeklyStressThreshold, weeklyTenantStress } from './tenantStress'

export type IssueSeverity = 'warning' | 'critical'

export interface UnitIssue {
  key: string
  severity: IssueSeverity
  label: string
  /** One-line, actionable guidance (diagnostics only — no auto-resolve). */
  hint: string
}

const VACANCY_ISSUE: Record<VacancyReason, { label: string; hint: string }> = {
  elevatorCrowded: { label: msg('Vacant — elevators too crowded'), hint: msg('Add elevator capacity or tune routing so waits drop.') },
  tooNoisy: { label: msg('Vacant — too noisy'), hint: msg('Move noisy neighbors away or add distance/floors between them.') },
  noRestroom: { label: msg('Vacant — no restroom nearby'), hint: msg('Place a restroom within :tiles tiles on this floor.') },
  rentTooHigh: { label: msg('Vacant — rent too high'), hint: msg('Lower the rent tier to lease.') },
  noRoute: { label: msg('Vacant — no route to the lobby'), hint: msg('Connect a passenger elevator or stairs down to the lobby.') },
  hotelDirty: { label: msg('Vacant — room left dirty'), hint: msg('Ensure a reception and a service elevator so housekeeping can clean it.') },
  noReception: { label: msg('Vacant — no hotel reception'), hint: msg('Add a hotel reception so rooms can operate.') },
  lowEval: { label: msg('Vacant — poor conditions'), hint: msg('Raise desirability (amenities, quiet, restroom nearby) to lease.') },
  incidentDamage: { label: msg('Vacant — incident damage'), hint: msg('Repair the unit to bring it back online before re-leasing.') },
}

/** Vacancy causes that are an eval shortfall, so the lease gap is worth stating. */
const EVAL_VACANCY_REASONS: ReadonlySet<VacancyReason> = new Set<VacancyReason>([
  'elevatorCrowded',
  'tooNoisy',
  'noRestroom',
  'rentTooHigh',
  'lowEval',
])

const RENT_TIER_NAME: Record<RentTier, string> = { low: msg('Low'), avg: msg('Average'), high: msg('High') }

/**
 * A vacant unit below its leasing bar says by how much, and whether a rent cut
 * alone would lease it — the two numbers a player needs to act.
 */
function vacancyHint(unit: Unit, reason: VacancyReason, base: string): string {
  if (!EVAL_VACANCY_REASONS.has(reason)) {
    return base
  }
  const thresholds = TUNING.rent.leasabilityThreshold
  const needed = thresholds[unit.rentTier]
  const score = Math.round(unit.evalScore)
  if (score >= needed) {
    return base
  }
  const lowRent = unit.rentTier !== 'low' && score >= thresholds.low ? ` ${t('Or set Low rent, which leases from :score.', { score: thresholds.low })}` : ''
  return `${t('Desirability :score/100 is below the :needed that :tier rent needs.', { score, needed, tier: t(RENT_TIER_NAME[unit.rentTier]) })} ${base}${lowRent}`
}

/** Active issues for a unit, most severe first, in a stable order. */
export function unitIssues(unit: Unit): UnitIssue[] {
  const issues: UnitIssue[] = []

  if (unit.offline) {
    issues.push({ key: 'offline', severity: 'critical', label: t('Damaged — offline'), hint: t('Repair it to bring the unit back online and earning.') })
  }
  if (unit.infested) {
    issues.push({ key: 'infested', severity: 'critical', label: t('Infested'), hint: t('Call pest control to clear the infestation.') })
  }
  if (unit.flags.noRoute) {
    // Parking stalls reuse noRoute to mean "not ramp-served" — a different fix
    // (a contiguous parking-ramp chain), not passenger transit to the lobby.
    if (unit.kind === 'parkingSpace') {
      issues.push({ key: 'noRamp', severity: 'critical', label: t('Not ramp-served'), hint: t('Extend a contiguous parking-ramp chain to reach these stalls.') })
    } else {
      issues.push({ key: 'noRoute', severity: 'critical', label: t('No route to the lobby'), hint: t('Connect a passenger elevator or stairs down to the lobby.') })
    }
  }

  if (!unit.occupied && unit.vacancyReason) {
    const v = VACANCY_ISSUE[unit.vacancyReason]
    issues.push({ key: 'vacant', severity: 'critical', label: t(v.label), hint: vacancyHint(unit, unit.vacancyReason, t(v.hint, { tiles: TUNING.grid.restroomRangeTiles })) })
  } else if (unit.occupied && unit.lowEvalDays >= TUNING.stress.lowEvalRiskDays - 1) {
    issues.push({
      key: 'vacating',
      severity: 'critical',
      label: t('About to vacate — low desirability'),
      hint: t('Raise desirability now (amenities, quieter location, restroom nearby) before the tenant leaves.'),
    })
  }

  const weeklyStress = weeklyTenantStress(unit)
  if (weeklyStress && weeklyStress.marks >= weeklyStress.threshold) {
    const rentCutCanPreventMoveOut = unit.rentTier !== 'low'
      && weeklyStress.marks < weeklyStressThreshold('low')
    issues.push({
      key: 'weeklyStressCritical',
      severity: 'critical',
      label: t('Weekly stress at move-out risk — :marks/:limit', { marks: weeklyStress.marks, limit: weeklyStress.threshold }),
      hint: rentCutCanPreventMoveOut
        ? t('Lower rent to the low tier before the weekly pass to raise this tenant\'s threshold; better elevator service only prevents future marks.')
        : t('This week\'s move-out is unavoidable at the weekly pass; improve elevator service now to protect the next tenant.'),
    })
  }

  if (unit.flags.noRestroom) {
    issues.push({
      key: 'noRestroom',
      severity: 'warning',
      label: t('No restroom on the floor'),
      hint: t('Lowers desirability — place a restroom within :tiles tiles on this floor to lift the eval.', { tiles: TUNING.grid.restroomRangeTiles }),
    })
  }
  if (unit.flags.noReception) {
    issues.push({ key: 'noReception', severity: 'warning', label: t('No hotel reception'), hint: t('Add a hotel reception so rooms can be serviced.') })
  }
  if (unit.flags.trashOverflow) {
    issues.push({ key: 'trashOverflow', severity: 'warning', label: t('Trash overflowing nearby'), hint: t('Add or service a trash room to clear the overflow.') })
  }
  if (unit.dirty) {
    issues.push({ key: 'dirty', severity: 'warning', label: t('Room needs cleaning'), hint: t('Housekeeping will clean it — ensure a reception and a service elevator can reach.') })
  } else if (unit.occupied && unit.lowEvalDays > 0 && unit.lowEvalDays < TUNING.stress.lowEvalRiskDays - 1) {
    issues.push({ key: 'lowEval', severity: 'warning', label: t('Desirability slipping'), hint: t('Improve nearby amenities or reduce noise before tenants leave.') })
  }
  if (weeklyStress && weeklyStress.marks > 0 && weeklyStress.marks < weeklyStress.threshold) {
    issues.push({
      key: 'weeklyStress',
      severity: 'warning',
      label: t('Elevator stress building — :marks/:limit', { marks: weeklyStress.marks, limit: weeklyStress.threshold }),
      hint: t('Tenants record failed elevator trips until the weekly reset; reduce waits before the threshold is reached.'),
    })
  }

  return issues
}

/** The worst severity among a unit's issues, or null if the unit is healthy. */
export function worstUnitSeverity(unit: Unit): IssueSeverity | null {
  const issues = unitIssues(unit)
  if (issues.some((issue) => issue.severity === 'critical')) {
    return 'critical'
  }
  return issues.length > 0 ? 'warning' : null
}
