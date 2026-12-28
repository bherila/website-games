import { Coins, Flag, Heart } from 'lucide-react'
import type { ReactElement } from 'react'

import { tRich } from '@/i18n/rich'
import { formatNumber, t } from '@/i18n/translate'
import { cn } from '@/lib/utils'

import { ELEMENTS, elementWeakTo, ENEMIES } from '../catalog'
import type { ElementId, HudSnapshot, WaveDef } from '../gameTypes'
import { ElementName } from './ElementName'
import { GameIcon, INLINE_ICON } from './GameIcon'

interface GameHudProps {
  roster?: readonly ElementId[] | undefined
  title: string
  hud: HudSnapshot
}

function Stat({ icon, label, value, testId, className }: { icon: ReactElement; label: string; value: string; testId: string; className?: string }): ReactElement {
  return (
    <div className={cn('flex items-center gap-1.5 rounded-full border border-white/10 bg-slate-800 px-2.5 py-1 phone-landscape:py-0', className)} title={label}>
      {icon}
      <span className="sr-only">{label}: </span>
      <span className="text-base font-black tabular-nums leading-5 md:text-lg" data-testid={testId}>{value}</span>
    </div>
  )
}

/** What is coming and what beats it, so the next build can be a decision and not a guess. */
export function waveSummary(wave: WaveDef): string {
  return wave.groups.map((group) => `${formatNumber(group.count)} ${t(ENEMIES[group.kind].name)}`).join(' + ')
}

export function GameHud({ title, hud, roster }: GameHudProps): ReactElement {
  const wave = hud.nextWave
  const air = wave?.groups.some((group) => group.kind === 'flyer')
  const element = wave?.element ? ELEMENTS[wave.element] : null
  const counter = wave ? elementWeakTo(wave.element ?? 'fire') : null

  return (
    <header className="z-10 flex shrink-0 flex-col gap-1 bg-slate-900 px-3 py-1.5 text-white phone-landscape:gap-0 phone-landscape:py-0.5" data-testid="tower-defense-hud">
      <div className="flex flex-wrap items-center gap-1.5 phone-landscape:flex-nowrap">
        <h1 className="mr-auto min-w-0 truncate text-sm font-black md:text-base">{title}</h1>
        <Stat icon={<Flag aria-hidden="true" className="size-4 text-sky-300" />} label={t('Wave')} testId="wave" value={`${hud.waveNumber}/${hud.totalWaves === Infinity ? '∞' : hud.totalWaves}`} />
        <Stat icon={<Heart aria-hidden="true" className="size-4 fill-rose-500 text-rose-500" />} label={t('Lives')} testId="lives" value={String(hud.lives)} />
        <Stat className="border-amber-300/40" icon={<Coins aria-hidden="true" className="size-4 text-amber-300" />} label={t('Gold')} testId="gold" value={String(hud.gold)} />
      </div>
      <p className="flex min-h-5 items-center gap-1.5 truncate text-xs font-semibold text-slate-300" data-testid="next-wave">
        {wave ? (
          <>
            <span className={cn('shrink-0 rounded-full px-1.5 font-black', wave.boss ? 'bg-rose-600 text-white' : 'bg-slate-700 text-slate-100')}>{wave.boss ? t('BOSS') : t('NEXT')}</span>
            {hud.nextWaveIn !== null && <span className="shrink-0 font-black tabular-nums text-amber-200">{t(':seconds s', { seconds: Math.ceil(hud.nextWaveIn) })}</span>}
            {air && <span className="shrink-0 rounded bg-cyan-200 px-1 font-black text-slate-950">{t('AIR')}</span>}
            <span className="truncate">{element && <span><ElementName element={element.id} /> </span>}{waveSummary(wave)}</span>
            {element && counter && (!roster || roster.includes(counter)) && <span className="shrink-0 text-emerald-300">· {tRich(':element beats it', { element: <GameIcon className={INLINE_ICON} name={counter} /> })}</span>}
          </>
        ) : (
          <span>{t('Final wave. Hold the keep!')}</span>
        )}
      </p>
    </header>
  )
}
