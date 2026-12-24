import currency from 'currency.js'
import { type ReactElement, useRef } from 'react'

import { formatNumber, t } from '@/i18n/translate'

import type { ItemKind } from '../gameTypes'
import { useDialogFocus } from './dialogFocus'

interface TowerCompleteProps {
  daysElapsed: number
  population: number
  funds: number
  endgameKind: ItemKind
  onDismiss: () => void
}

/** Full-screen TOWER celebration; the sim is paused while it is up. */
export function TowerComplete({ daysElapsed, population, funds, endgameKind, onDismiss }: TowerCompleteProps): ReactElement {
  const dialogRef = useRef<HTMLElement | null>(null)
  const keepBuildingButtonRef = useRef<HTMLButtonElement | null>(null)
  const { onDialogKeyDown } = useDialogFocus({
    dialogRef,
    initialFocusRef: keepBuildingButtonRef,
    onEscape: onDismiss,
  })

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/85" data-testid="tower-complete">
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tower-complete-title"
        onKeyDown={onDialogKeyDown}
        className="w-[26rem] rounded-2xl border border-amber-400/60 bg-gradient-to-b from-slate-900 to-slate-950 p-8 text-center shadow-2xl"
      >
        <div className="text-6xl leading-none">👑</div>
        <div className="mt-2 text-5xl leading-none">🏙️</div>
        <h1 id="tower-complete-title" className="mt-4 text-4xl font-black tracking-[0.3em] text-amber-300">{t('TOWER')}</h1>
        <p className="mt-2 text-sm text-white/70">
          {endgameKind === 'observationDeck'
            ? t('The Observation Deck opens above the gorge — Niagara has earned the highest honor.')
            : t('The cathedral bells ring out — your skyscraper has earned the highest honor.')}
        </p>

        <dl className="mt-5 grid grid-cols-3 gap-2 text-sm">
          <div className="rounded-lg bg-white/5 p-2">
            <dt className="text-[10px] tracking-widest text-white/50">{t('DAYS')}</dt>
            <dd className="font-bold tabular-nums" data-testid="stat-days">
              {formatNumber(daysElapsed)}
            </dd>
          </div>
          <div className="rounded-lg bg-white/5 p-2">
            <dt className="text-[10px] tracking-widest text-white/50">{t('POPULATION')}</dt>
            <dd className="font-bold tabular-nums" data-testid="stat-population">
              {formatNumber(population)}
            </dd>
          </div>
          <div className="rounded-lg bg-white/5 p-2">
            <dt className="text-[10px] tracking-widest text-white/50">{t('FUNDS')}</dt>
            <dd className="font-bold tabular-nums" data-testid="stat-funds">
              {currency(funds, { precision: 0 }).format()}
            </dd>
          </div>
        </dl>

        <button
          ref={keepBuildingButtonRef}
          type="button"
          data-testid="keep-building"
          onClick={onDismiss}
          className="mt-6 w-full rounded-lg bg-amber-500/85 px-4 py-2 font-bold text-slate-950 hover:bg-amber-400"
        >
          {t('Keep building')}
        </button>
      </section>
    </div>
  )
}
