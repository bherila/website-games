import { t, tn } from '@/i18n/translate'

import { oneDecimal } from '../floorLabels'
import type { Shaft } from '../gameTypes'
import { TUNING } from '../gameTypes'
import { shaftDef } from './catalog'
import type { IssueSeverity } from './unitIssues'

/** The existing vacancy-attribution edge: waits at or above this are damaging. */
export const ELEVATOR_CROWDED_WAIT_MIN = 15

export interface ShaftIssue {
  key: string
  severity: IssueSeverity
  label: string
  hint: string
}

export function recommendedEnabledStops(shaft: Shaft): number {
  const span = Math.max(1, shaft.topFloor - shaft.bottomFloor + 1)
  const maxStops = shaftDef(shaft.kind).maxStops
  const recommended = Math.max(2, Math.ceil(span / 8))
  return Math.min(shaft.stops.length, maxStops ?? recommended, recommended)
}

/** Active, player-actionable shaft problems, most severe first in stable order. */
export function shaftIssues(shaft: Shaft): ShaftIssue[] {
  const issues: ShaftIssue[] = []
  if (shaft.cars.length === 0) {
    issues.push({
      key: 'noCars',
      severity: 'critical',
      label: t('No elevator cars'),
      hint: t('Add a car so this shaft can carry riders.'),
    })
  }
  if (shaft.enabledStops.length < 2) {
    const needsAnotherLanding = shaft.stops.length < 2
    issues.push({
      key: 'noService',
      severity: 'critical',
      label: needsAnotherLanding ? t('Only one landing') : t('No usable service'),
      hint: needsAnotherLanding
        ? t('Add another reachable landing, then resize or refresh the shaft so it can serve a route.')
        : t('Enable at least two stops so riders have somewhere to travel.'),
    })
  }
  if (shaft.stats.peakWaitGameMin >= ELEVATOR_CROWDED_WAIT_MIN) {
    issues.push({
      key: 'congested',
      severity: 'critical',
      label: t('Severe congestion — :minutes min peak wait', { minutes: oneDecimal(shaft.stats.peakWaitGameMin) }),
      hint: t('Live average: :minutes min. Add cars or a relief shaft, then tune stops and home floors.', { minutes: oneDecimal(shaft.stats.avgWaitGameMin) }),
    })
  } else if (shaft.stats.peakWaitGameMin >= TUNING.elevators.waitGraceMin) {
    issues.push({
      key: 'waitRising',
      severity: 'warning',
      label: t('Waits rising — :minutes min peak wait', { minutes: oneDecimal(shaft.stats.peakWaitGameMin) }),
      hint: t('Live average: :minutes min. Watch the congestion overlay; add capacity or tune routing before tenants lose patience.', { minutes: oneDecimal(shaft.stats.avgWaitGameMin) }),
    })
  }
  if (shaft.enabledStops.length >= 2 && shaft.enabledStops.length < recommendedEnabledStops(shaft)) {
    issues.push({
      key: 'sparseStops',
      severity: 'warning',
      label: tn('Sparse service — :count enabled stop|Sparse service — :count enabled stops', shaft.enabledStops.length),
      hint: t('Enable more landings across the shaft span so riders can reach it directly.'),
    })
  }
  return issues
}
