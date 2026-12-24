import type { ReactElement } from 'react'

import { formatNumber, t } from '@/i18n/translate'

import { oneDecimal } from '../floorLabels'
import type { DynamicPoolUtilization, PoolUsage } from '../scene/dynamicPools'
import type { RenderMetrics } from '../scene/sceneController'

interface RenderPoolReadoutProps {
  metrics?: RenderMetrics | null
  utilization: DynamicPoolUtilization
}

function stressed(usage: PoolUsage): boolean {
  return usage.atCap || usage.overflow > 0
}

function poolLine(label: string, usage: PoolUsage): string {
  const overflow = usage.overflow > 0 ? ` ${t('+:count clipped', { count: usage.overflow })}` : ''
  return `${label} ${formatNumber(usage.used)}/${formatNumber(usage.cap)}${overflow}`
}

export function hasRenderPoolPressure(utilization: DynamicPoolUtilization): boolean {
  return (
    stressed(utilization.persons) ||
    stressed(utilization.cars) ||
    stressed(utilization.badges) ||
    stressed(utilization.fullBadges) ||
    stressed(utilization.bars)
  )
}

export function RenderPoolReadout({ metrics = null, utilization }: RenderPoolReadoutProps): ReactElement | null {
  if (!hasRenderPoolPressure(utilization) && !metrics) {
    return null
  }

  return (
    <div className="rounded-lg bg-slate-950/75 px-3 py-2 text-[11px] text-white/70 shadow-lg backdrop-blur-sm" data-testid="render-pool-utilization">
      <div className="pb-1 text-[10px] font-bold tracking-widest text-white/60">{t('RENDER POOLS')}</div>
      {hasRenderPoolPressure(utilization) && (
        <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 tabular-nums">
          <span>{poolLine(t('People'), utilization.persons)}</span>
          <span>{poolLine(t('Cars'), utilization.cars)}</span>
          <span>{poolLine(t('Badges'), utilization.badges)}</span>
          <span>{poolLine(t('Full flags'), utilization.fullBadges)}</span>
          <span>{poolLine(t('Bars'), utilization.bars)}</span>
        </div>
      )}
      {metrics && (
        <div className="flex flex-wrap gap-x-3 tabular-nums text-white/55" data-testid="render-cost-metrics">
          <span>{t(':count calls', { count: metrics.drawCalls })}</span>
          <span>{t(':count tris', { count: metrics.triangles })}</span>
          <span>{t(':time ms render', { time: oneDecimal(metrics.frameMs) })}</span>
        </div>
      )}
    </div>
  )
}
