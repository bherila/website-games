import { type ReactElement, useId, useState } from 'react'

import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'
import { t } from '@/i18n/translate'

import { DRAW_COUNTS } from './engine/table'
import type { DealOptions } from './gameTypes'

interface NewGameDialogProps {
  options: DealOptions
  /** A game is under way, so a new deal ends it and the same cards can be started over. */
  inProgress: boolean
  onDeal: (options: DealOptions) => void
  onRestart: () => void
  onClose: () => void
}

const BUTTON_CLASS = 'min-h-12 rounded-full px-5 font-bold outline-none transition focus-visible:ring-4 focus-visible:ring-ring/50 active:scale-95'

/** The choices for the next deal. The game on the table keeps the ones it was dealt with. */
export function NewGameDialog({ options, inProgress, onDeal, onRestart, onClose }: NewGameDialogProps): ReactElement {
  const [drawCount, setDrawCount] = useState(options.drawCount)
  const [winnable, setWinnable] = useState(options.winnable)
  const id = useId()

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="sm:max-w-md phone-landscape:max-w-[min(42rem,calc(100%-2rem))] phone-landscape:grid-cols-2 phone-landscape:gap-x-4 phone-landscape:gap-y-3 phone-landscape:p-4">
        <DialogTitle className="phone-landscape:col-span-2">{t('New game')}</DialogTitle>
        <DialogDescription className="phone-landscape:col-span-2">
          {inProgress ? t('A new deal ends the game on the table.') : t('Choose how to play, then deal the cards.')}
        </DialogDescription>
        <fieldset className="grid grid-cols-2 gap-2 phone-landscape:content-start">
          <legend className="mb-2 text-sm font-semibold">{t('Cards to draw')}</legend>
          {DRAW_COUNTS.map((count) => (
            <label
              className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl border-2 border-border px-3 font-bold transition-colors has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-4 has-focus-visible:ring-ring/50"
              key={count}
            >
              <input
                checked={drawCount === count}
                className="sr-only"
                name={`${id}-draw`}
                type="radio"
                value={count}
                onChange={() => setDrawCount(count)}
              />
              {t('Draw :count', { count })}
            </label>
          ))}
        </fieldset>
        <div className="flex items-start justify-between gap-4 rounded-xl border-2 border-border p-3 phone-landscape:row-span-2">
          <div>
            <label className="cursor-pointer font-bold" htmlFor={`${id}-winnable`}>{t('Guarantee winnable')}</label>
            <p className="mt-1 text-sm" id={`${id}-winnable-help`}>
              {winnable
                ? t('Every deal has been solved, so there is always a way to win. You can still get stuck, but undo has no limit.')
                : t('Cards are shuffled at random. Some deals cannot be won.')}
            </p>
          </div>
          <Switch
            aria-describedby={`${id}-winnable-help`}
            checked={winnable}
            className="mt-0.5"
            id={`${id}-winnable`}
            onCheckedChange={setWinnable}
          />
        </div>
        <div className="flex flex-col gap-2 sm:flex-row-reverse phone-landscape:flex-col phone-landscape:self-end">
          <button className={`${BUTTON_CLASS} bg-primary text-primary-foreground sm:flex-1 phone-landscape:flex-none`} type="button" onClick={() => onDeal({ drawCount, winnable })}>
            {t('Deal')}
          </button>
          {inProgress && (
            <button className={`${BUTTON_CLASS} border-2 border-border sm:flex-1 phone-landscape:flex-none`} type="button" onClick={onRestart}>
              {t('Restart this deal')}
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
