import { Coins, Lock, Sparkles } from 'lucide-react'
import { type ReactElement, useRef, useState } from 'react'

import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { formatNumber, t } from '@/i18n/translate'

import { BRANCHES, challenge, EXCLUDED, INTRODUCED, starterLevels, today, UPGRADES } from '../campaign'
import { ELEMENT_IDS, ELEMENTS, HERO_UPGRADES, TOWERS } from '../catalog'
import { bank, type Campaign, dailyBest, paidTiers, recordKey } from '../gameProgress'
import type { ElementId, HeroUpgrade } from '../gameTypes'
import { GameIcon } from './GameIcon'

export function towerName(element: ElementId): string {
  return t(TOWERS[ELEMENTS[element].tower].name)
}

export function restriction(id: number): string | null {
  const excluded = EXCLUDED[id]
  return excluded ? t('Level :level excludes :tower.', { level: id, tower: towerName(excluded) }) : null
}

interface Props {
  progress: Campaign
  onBuy: (branch: HeroUpgrade) => boolean
  onDaily: (day: number) => void
}

export function CampaignTools({ progress, onBuy, onDaily }: Props): ReactElement {
  const headingRef = useRef<HTMLSpanElement>(null)
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  const tier = paidTiers(progress)
  const ranks = starterLevels(tier, progress.ledger?.choices)
  const balance = bank(progress)
  const next = UPGRADES[tier]
  const available = next && balance >= next.cost

  return (
    <div className="flex w-full justify-center gap-2 text-sm font-bold">
      <button type="button" className="flex min-h-11 flex-1 items-center justify-center gap-1 rounded-xl border border-amber-300/40 bg-amber-300/10 px-2 text-amber-200" onClick={() => { setFailed(false); setOpen(true) }}>
        <Coins aria-hidden="true" className="size-4 shrink-0" />
        {t('Bank · :gold', { gold: balance })}
        {available && <Sparkles aria-hidden="true" className="size-4" />}
      </button>
      <button type="button" className="min-h-11 flex-1 rounded-xl border border-cyan-300/40 bg-cyan-300/10 px-2 text-cyan-100" onClick={() => onDaily(today())}>{t('Daily challenge')}</button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="dark max-h-[75dvh] w-[calc(100%-1.5rem)] max-w-sm overflow-y-auto rounded-3xl border-white/15 bg-slate-900 p-5 text-white"
          onOpenAutoFocus={(event) => { event.preventDefault(); headingRef.current?.focus() }}
        >
          <DialogTitle className="text-xl font-black text-amber-200"><span ref={headingRef} tabIndex={-1}>{t('Bank · :gold', { gold: balance })}</span></DialogTitle>
          <DialogDescription className="text-sm text-slate-200">{t('Each Normal and Hard map banks your best unspent coin haul. Beat it to deposit the difference. Upgrades apply to new runs except daily challenges.')}</DialogDescription>
          <p className="text-xs font-bold text-amber-200">{next ? t('Choose a permanent rank. Next rank costs :cost gold on any path.', { cost: next.cost }) : t('All ranks owned')}</p>
          <ul className="grid gap-2" aria-live="polite">
            {BRANCHES.map((item) => (
              <li key={item} className="rounded-2xl border border-white/10 bg-white/5 p-3">
                <div className="flex items-center gap-2">
                  <GameIcon name={item} className="size-8" />
                  <strong className="flex-1">{t(HERO_UPGRADES[item].name)}</strong>
                  <span className="font-black text-amber-200">{formatNumber(ranks[item])}/3</span>
                </div>
                <p className="my-2 text-sm text-slate-200">{t(HERO_UPGRADES[item].blurb)}</p>
                {next && ranks[item] < 3 ? (
                  <button type="button" disabled={!available} className="min-h-11 w-full rounded-xl bg-amber-300 px-2 text-sm font-black text-amber-950 disabled:bg-slate-400" onClick={() => setFailed(!onBuy(item))}>
                    {t('Buy :name for :gold gold', { name: t(HERO_UPGRADES[item].name), gold: next.cost })}
                  </button>
                ) : <span className="text-emerald-200">{t('Owned')}</span>}
              </li>
            ))}
          </ul>
          {failed && <p role="alert" className="sticky bottom-0 rounded-xl bg-rose-950 p-2">{t('Purchase could not be saved.')}</p>}
        </DialogContent>
      </Dialog>
    </div>
  )
}

export function TowerCollection({ progress }: { progress: Campaign }): ReactElement {
  return (
    <div className="grid w-full grid-cols-3 gap-1 text-center text-xs text-slate-100">
      {ELEMENT_IDS.map((element) => {
        const locked = INTRODUCED[element] > progress.unlockedLevel
        return (
          <div key={element} className="flex flex-col items-center rounded-lg bg-white/5 py-2">
            <GameIcon name={ELEMENTS[element].tower} className={locked ? 'size-7 grayscale' : 'size-7'} />
            {towerName(element)}
            {locked && <span className="flex items-center gap-1 text-amber-200"><Lock aria-hidden="true" className="size-3" />{t('Level :level', { level: INTRODUCED[element] })}</span>}
          </div>
        )
      })}
    </div>
  )
}

export function DailyPreview({ day, progress }: { day: number; progress: Campaign }): ReactElement {
  const daily = challenge(day)
  return (
    <>
      <p>{t('Level :level · Best score :score', { level: daily.id, score: dailyBest(progress, day) })}</p>
      <div className="flex justify-around gap-2">
        {daily.roster.map((element) => (
          <span className="flex flex-col items-center text-center text-xs font-bold" key={element}>
            <GameIcon className="size-10" name={ELEMENTS[element].tower} />
            {towerName(element)}
          </span>
        ))}
      </div>
      <p className="text-sm text-slate-300">{t('Borrow these towers for today. No Bank bonuses, deposits or campaign unlocks. A new challenge starts at midnight UTC.')}</p>
    </>
  )
}

export function personalBest(progress: Campaign, id: number, hard: boolean, endless: boolean): string {
  const wave = progress.ledger?.survival['m' + String(id)]?.best_wave
  const score = progress.ledger?.records[recordKey(id, hard)]?.score
  if (endless) return wave ? t('Wave :wave', { wave }) : '∞'
  return score ? formatNumber(score) : ''
}

export function modeName(run: { daily?: number | undefined; endless?: boolean | undefined }, hard: boolean): string {
  if (run.daily !== undefined) return t('Daily challenge')
  if (run.endless) return t('Endless')
  return hard ? t('Hard') : ''
}
