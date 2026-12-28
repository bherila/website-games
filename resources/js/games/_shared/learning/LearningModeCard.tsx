import { type ReactElement, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { t, tn } from '@/i18n/translate'

import { LearningOptions } from './LearningOptions'
import { BOOST_PRICE } from './rewards'
import { cardsLearned, useLearningState } from './state'

/** Turns Learning Mode on for every game, on the page that lists them. */
export function LearningModeCard(): ReactElement {
  const state = useLearningState()
  const [open, setOpen] = useState(false)
  const learned = cardsLearned(state)

  return (
    <section aria-labelledby="learning-mode" className="mb-6 flex flex-wrap items-center gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm">
      <span aria-hidden="true" className="text-4xl">🌱</span>
      <div className="min-w-48 flex-1">
        <h2 className="text-lg font-bold text-card-foreground" id="learning-mode">{t('Learning Mode')}</h2>
        <p className="text-sm text-muted-foreground">
          {state.subject === null
            ? t('Practice with one to three silent flash cards between levels.')
            : `${tn(':count card learned|:count cards learned', learned)} · ${tn(':count learning point|:count learning points', state.points)}`}
        </p>
        {state.subject !== null && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm font-semibold text-primary">
            <progress aria-label={t('Next boost')} className="h-2 w-28 accent-emerald-600" max={BOOST_PRICE} value={Math.min(state.points, BOOST_PRICE)} />
            {state.points >= BOOST_PRICE
              ? tn(':count boost ready|:count boosts ready', Math.floor(state.points / BOOST_PRICE))
              : t(':points / :cost points for a boost', { points: state.points, cost: BOOST_PRICE })}
          </div>
        )}
      </div>
      <Button type="button" variant={state.subject === null ? 'default' : 'outline'} onClick={() => setOpen(true)}>
        {state.subject === null ? t('Set up') : t('Settings')}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[80dvh] overflow-y-auto bg-[#faf6ec] text-[#2f3a44]">
          <DialogTitle className="text-[#2f3a44]">{t('Learning Mode')}</DialogTitle>
          <DialogDescription className="text-[#5b6470]">
            {t('Cards come after you win, lose or restart. Every card earns points, right or wrong, and some games sell a boost for them.')}
          </DialogDescription>
          <LearningOptions />
          <Button className="bg-[#3f6a53] text-white hover:bg-[#365c48]" type="button" onClick={() => setOpen(false)}>{t('Done')}</Button>
        </DialogContent>
      </Dialog>
    </section>
  )
}
