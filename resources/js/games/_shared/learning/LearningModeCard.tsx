import { type ReactElement, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { t, tn } from '@/i18n/translate'

import { LearningOptions } from './LearningOptions'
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
            ? t('Learn a few words while you play: one to three flash cards between levels, no sound needed.')
            : `${tn(':count word learned|:count words learned', learned)} · ${tn(':count learning point|:count learning points', state.points)}`}
        </p>
      </div>
      <Button type="button" variant={state.subject === null ? 'default' : 'outline'} onClick={() => setOpen(true)}>
        {state.subject === null ? t('Set up') : t('Settings')}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bg-[#faf6ec] text-[#2f3a44]">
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
