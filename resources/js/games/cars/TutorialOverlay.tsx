import { ArrowRight, CarFront, Check, Circle } from 'lucide-react'
import { type ReactElement, useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { msg, t } from '@/i18n/translate'
import { cn } from '@/lib/utils'

export const CARS_TUTORIAL_STEPS = [
  msg('Click a car — it drives into a parking space.'),
  msg('Passengers walk around the loop. They board when their color matches a parked car.'),
  msg('When a car fills up, it departs. Clear all the cars to win.'),
] as const

export interface TutorialOverlayProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function TutorialOverlay({ open, onOpenChange }: TutorialOverlayProps): ReactElement {
  const [currentStep, setCurrentStep] = useState(0)
  const isFinalStep = currentStep === CARS_TUTORIAL_STEPS.length - 1

  const handleOpenChange = (nextOpen: boolean): void => {
    if (!nextOpen) {
      setCurrentStep(0)
    }

    onOpenChange(nextOpen)
  }

  const handlePrimaryAction = (): void => {
    if (isFinalStep) {
      setCurrentStep(0)
      onOpenChange(false)
      return
    }

    setCurrentStep((step) => step + 1)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="gap-5 overflow-hidden border-slate-200 bg-white p-0 shadow-2xl sm:max-w-md dark:border-slate-800 dark:bg-slate-950"
        showCloseButton={false}
      >
        <div className="motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-95 motion-safe:duration-200">
          <DialogHeader className="border-b border-slate-200 bg-slate-50 px-5 py-4 text-left dark:border-slate-800 dark:bg-slate-900/80">
            <div className="flex items-center gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                <CarFront className="size-5" />
              </div>
              <div>
                <DialogTitle className="text-xl text-slate-950 dark:text-slate-50">{t('Parking Pickup')}</DialogTitle>
                <DialogDescription className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  {t('Learn the loop in three quick steps.')}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="px-5 py-5">
            <div className="flex items-start gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-900 text-sm font-bold tabular-nums text-white dark:bg-slate-100 dark:text-slate-950">
                {currentStep + 1}
              </div>
              <p className="min-h-20 text-lg font-semibold leading-7 text-slate-950 dark:text-slate-50">
                {t(CARS_TUTORIAL_STEPS[currentStep] ?? '')}
              </p>
            </div>

            <div className="mt-5 flex items-center justify-center gap-2" aria-label={t('Tutorial progress')}>
              {CARS_TUTORIAL_STEPS.map((step, index) => (
                <span className="sr-only" key={step}>
                  {t('Step :step of :total', { step: index + 1, total: CARS_TUTORIAL_STEPS.length })}
                </span>
              ))}
              {CARS_TUTORIAL_STEPS.map((step, index) => (
                <Circle
                  aria-hidden="true"
                  className={cn(
                    'size-2.5 fill-current transition-colors motion-reduce:transition-none',
                    index === currentStep ? 'text-emerald-500' : 'text-slate-300 dark:text-slate-700',
                  )}
                  key={step}
                />
              ))}
            </div>
          </div>

          <DialogFooter className="border-t border-slate-200 bg-slate-50 px-5 py-4 dark:border-slate-800 dark:bg-slate-900/80">
            <Button className="h-11 w-full sm:w-auto" type="button" onClick={handlePrimaryAction}>
              {primaryActionLabel(currentStep)}
              {isFinalStep ? <Check className="size-4" /> : <ArrowRight className="size-4" />}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function primaryActionLabel(currentStep: number): string {
  if (currentStep === 0) {
    return t('Got it')
  }

  if (currentStep === CARS_TUTORIAL_STEPS.length - 1) {
    return t('Start playing')
  }

  return t('Next')
}
