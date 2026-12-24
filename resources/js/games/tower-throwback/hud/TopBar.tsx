import currency from 'currency.js'
import type { ReactElement } from 'react'

import { formatNumber, msg, t } from '@/i18n/translate'

import type { DayPhase, HudSnapshot, VipGoalStatus, VipTarget } from '../gameTypes'
import { vipReportText } from '../vipFlavor'
import { clockTimeLabel } from './clockLabel'

interface TopBarProps {
  snapshot: HudSnapshot
}

const PHASE_LABELS: Record<DayPhase, string> = {
  night: msg('Night'),
  morningRush: msg('Morning Rush'),
  day: msg('Daytime'),
  lunch: msg('Lunch'),
  afternoon: msg('Afternoon'),
  eveningRush: msg('Evening Rush'),
  evening: msg('Evening'),
}

const VIP_STATUS_LABELS: Record<VipGoalStatus, string> = {
  notArmed: msg('Grow population'),
  armed: msg('Visit ready'),
  pending: msg('Visit scheduled'),
  visiting: msg('VIP in tower'),
  cooldown: msg('Cooling down'),
  resident: msg('Resident secured'),
  movedOut: msg('Re-earn visit'),
}

function vipTargetLabel(target: VipTarget): string {
  return target === 'tower' ? t('TOWER') : `★${target}`
}

/** Persistent status strip: funds, yesterday's net, population, star rating, clock. */
export function TopBar({ snapshot }: TopBarProps): ReactElement {
  const net = snapshot.netYesterday
  const starProgress = snapshot.starProgress
  const vipGoal = snapshot.vipGoal
  return (
    <div className="grid grid-cols-3 items-center gap-x-2 gap-y-1 rounded-xl bg-slate-950/70 px-3 py-2 text-xs sm:flex sm:flex-wrap sm:gap-4 sm:px-4 sm:text-sm shadow-lg backdrop-blur-sm">
      <div className="flex flex-col">
        <span className="font-bold tabular-nums text-emerald-300" data-testid="funds">
          {currency(snapshot.funds, { precision: 0 }).format()}
        </span>
        <span
          className={`text-[11px] tabular-nums ${net >= 0 ? 'text-emerald-400/80' : 'text-red-400/90'}`}
          data-testid="net-yesterday"
        >
          {t(':amount yesterday', { amount: `${net >= 0 ? '+' : ''}${currency(net, { precision: 0 }).format()}` })}
        </span>
      </div>

      <div className="flex flex-col items-center">
        <span className="font-bold tabular-nums" data-testid="population">
          {formatNumber(snapshot.population)}
        </span>
        <span className="text-[10px] tracking-widest text-white/50">{t('POP')}</span>
        {snapshot.trafficUnderstated && (
          <span className="mt-0.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-200" data-testid="traffic-cap-warning">
            {t('Traffic understated · :active/:max', { active: snapshot.peopleCap.active, max: snapshot.peopleCap.max })}
          </span>
        )}
      </div>

      {starProgress && (
        <div className="flex min-w-0 flex-col gap-1 sm:min-w-40" data-testid="star-progress">
          <div className="flex items-center justify-between gap-3 text-[11px]">
            <span className="font-bold text-amber-200">{t('Next ★:star', { star: starProgress.nextStar })}</span>
            <span className="tabular-nums text-white/60">
              {formatNumber(snapshot.population)}/{formatNumber(starProgress.threshold)}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
            <div className="h-full bg-amber-300" style={{ width: `${Math.round(starProgress.progress * 100)}%` }} />
          </div>
          <span className="text-[10px] tabular-nums text-white/50" data-testid="star-remaining">
            {starProgress.remaining === 0 ? t('Threshold reached') : t(':count pop to go', { count: starProgress.remaining })}
          </span>
        </div>
      )}

      <div className="flex flex-col items-center" data-testid="star-badge">
        {snapshot.towerAchieved ? (
          <span className="font-bold text-amber-300">{t('👑 TOWER')}</span>
        ) : (
          <span className="font-bold text-amber-300">{'★'.repeat(snapshot.star)}</span>
        )}
        <span className="text-[10px] tracking-widest text-white/50">{t('RATING')}</span>
      </div>

      {vipGoal && (
        <div className="flex max-w-56 flex-col gap-0.5 rounded-md bg-white/5 px-2 py-1" data-testid="vip-goal">
          <div className="flex items-center justify-between gap-3 text-[11px]">
            <span className="font-bold text-amber-200">{t('VIP')} {vipTargetLabel(vipGoal.target)}</span>
            <span className="text-white/70" data-testid="vip-status">
              {t(VIP_STATUS_LABELS[vipGoal.status])}
            </span>
          </div>
          {vipGoal.blockedReason && (
            <span className="truncate text-[10px] text-amber-100/70" data-testid="vip-blocked">
              {t('Blocked: :reason', { reason: vipGoal.blockedReason.split('; ').map(vipReportText).join('; ') })}
            </span>
          )}
          {vipGoal.status === 'cooldown' && vipGoal.cooldownUntilDay !== null && (
            <span className="text-[10px] tabular-nums text-white/50" data-testid="vip-cooldown">
              {t('Retry day :day', { day: vipGoal.cooldownUntilDay })}
            </span>
          )}
        </div>
      )}

      <div className="flex flex-col items-end">
        <span className="font-bold tabular-nums" data-testid="clock">
          {t('Day :day · :time', { day: snapshot.day, time: clockTimeLabel(snapshot.minute) })}
        </span>
        <span className="flex items-center gap-1.5 text-[11px] text-white/60" data-testid="phase">
          {t(PHASE_LABELS[snapshot.phase])}
          {snapshot.weekend ? ` · ${t('Weekend')}` : ''}
          {snapshot.fastModeActive && (
            <span
              className="rounded bg-amber-400/90 px-1 text-[10px] font-bold text-slate-950"
              data-testid="fast-mode-badge"
            >
              {t('FAST :speed×', { speed: snapshot.effectiveSpeed })}
            </span>
          )}
        </span>
      </div>
    </div>
  )
}
