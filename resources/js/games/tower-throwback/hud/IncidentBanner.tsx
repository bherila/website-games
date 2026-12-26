import currency from 'currency.js'
import { type ReactElement, useId } from 'react'

import { t, tn } from '@/i18n/translate'

import { fireDispatchCost } from '../engine/incidents'
import { floorLabel } from '../floorLabels'
import type { BombThreatState, FireState } from '../gameTypes'

interface IncidentBannerProps {
  threat: BombThreatState
  hasSecurityOffice: boolean
  onResolve: (choice: 'ransom' | 'sweep') => void
  onViewFloor: (floor: number) => void
}

interface ViewIncidentFloorButtonProps {
  floor: number
  onViewFloor: (floor: number) => void
}

function ViewIncidentFloorButton({ floor, onViewFloor }: ViewIncidentFloorButtonProps): ReactElement {
  return (
    <button
      type="button"
      data-testid="view-incident-floor"
      onClick={() => onViewFloor(floor)}
      className="pointer-events-auto min-h-11 rounded bg-white/15 px-3 py-2 text-[12px] font-bold text-white hover:bg-white/25"
    >
      {t('View floor')}
    </button>
  )
}

/** Top-center bomb-threat alert; buttons enqueue the resolveBombThreat command. Positioned by TowerGame's incident-banner stack. */
export function IncidentBanner({ threat, hasSecurityOffice, onResolve, onViewFloor }: IncidentBannerProps): ReactElement {
  const sweeping = threat.sweepRemainingMin !== null
  return (
    <div
      className="pointer-events-auto w-full max-w-3xl shrink-0 rounded-xl border border-red-500/70 bg-red-950/90 px-4 py-2 text-sm shadow-2xl backdrop-blur-sm sm:w-fit"
      role="alert"
      data-testid="incident-banner"
    >
      <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
        <span className="text-lg">💣</span>
        <div>
          <div className="font-bold text-red-100">{t('Bomb threat on floor :floor!', { floor: floorLabel(threat.floor) })}</div>
          {sweeping ? (
            <div className="text-[12px] text-red-200/90" data-testid="sweep-eta">
              {t('Security sweep under way — :minutes min remaining', { minutes: Math.ceil(threat.sweepRemainingMin ?? 0) })}
            </div>
          ) : (
            <div className="text-[12px] text-red-200/80">
              {hasSecurityOffice ? t('Security can sweep the floor.') : t('No security office — a sweep means risking it (25% detonation).')}
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2" data-testid="incident-actions">
          <ViewIncidentFloorButton floor={threat.floor} onViewFloor={onViewFloor} />
          {!sweeping && (
            <>
              <button
                type="button"
                data-testid="pay-ransom"
                onClick={() => onResolve('ransom')}
                className="pointer-events-auto min-h-11 rounded bg-amber-500/85 px-3 py-2 font-bold text-slate-950 hover:bg-amber-400"
              >
                {t('Pay :amount', { amount: currency(threat.ransom, { precision: 0 }).format() })}
              </button>
              <button
                type="button"
                data-testid="start-sweep"
                onClick={() => onResolve('sweep')}
                className="pointer-events-auto min-h-11 rounded bg-white/15 px-3 py-2 font-bold text-white hover:bg-white/25"
              >
                {hasSecurityOffice ? t('Sweep') : t('Risk it')}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

interface FireBannerProps {
  fire: FireState
  onRespond: (choice: 'dispatch' | 'firebreak' | 'wait') => void
  onViewFloor: (floor: number) => void
}

/** Top-center fire alert; buttons enqueue the respondToFire command. Positioned by TowerGame's incident-banner stack. */
export function FireBanner({ fire, onRespond, onViewFloor }: FireBannerProps): ReactElement {
  const warningId = useId()
  const burningCount = fire.burningUnitIds.length
  return (
    <div
      className="pointer-events-auto w-full max-w-3xl shrink-0 rounded-xl border border-orange-500/70 bg-red-950/90 px-4 py-2 text-sm shadow-2xl backdrop-blur-sm sm:w-fit"
      role="alert"
      data-testid="fire-banner"
    >
      <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
        <span className="text-lg">🔥</span>
        <div>
          <div className="font-bold text-orange-100">{t('Fire on floor :floor!', { floor: floorLabel(fire.floor) })}</div>
          <div className="text-[12px] text-orange-200/90">
            {tn(
              'Security response in :minutes min · :count unit burning|Security response in :minutes min · :count units burning',
              burningCount,
              { minutes: Math.ceil(fire.responseRemainingMin) },
            )}
          </div>
          <p id={warningId} className="text-xs text-orange-100">{t('Firebreak sacrifices adjacent units to stop the fire.')}</p>
        </div>
        <div className="flex flex-wrap gap-2" data-testid="fire-actions">
          <ViewIncidentFloorButton floor={fire.floor} onViewFloor={onViewFloor} />
          <button
            type="button"
            data-testid="fire-dispatch"
            onClick={() => onRespond('dispatch')}
            className="pointer-events-auto min-h-11 rounded bg-amber-500/85 px-3 py-2 font-bold text-slate-950 hover:bg-amber-400"
          >
            {t('Dispatch :amount', { amount: currency(fireDispatchCost(fire), { precision: 0 }).format() })}
          </button>
          <button
            type="button"
            data-testid="fire-firebreak"
            aria-describedby={warningId}
            onClick={() => onRespond('firebreak')}
            className="pointer-events-auto min-h-11 rounded bg-white/15 px-3 py-2 font-bold text-white hover:bg-white/25"
          >
            {t('Firebreak')}
          </button>
        </div>
      </div>
    </div>
  )
}
