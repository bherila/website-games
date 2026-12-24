import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react'
import { type PointerEvent as ReactPointerEvent, type ReactElement, useRef, useState } from 'react'

import { t } from '@/i18n/translate'

import type { MoveIntent } from '../engine/types'
import { createHoldRepeat } from '../input/holdRepeat'
import { useInputActivity } from '../input/useInputActivity'

interface TouchDpadProps {
  /** `repeat` is true for an auto-repeat of a held arrow. */
  onIntent: (intent: MoveIntent, repeat?: boolean) => void
  /** False on levels where waiting can never matter: the centre button is shown inert. */
  waitEnabled?: boolean
}

/**
 * On-screen D-pad for touch devices, built on the same pointer-capture pattern as
 * `hover/hud/TouchControls.tsx`. A press is one step; holding past the repeat
 * delay (`input/holdRepeat.ts`) auto-repeats at the keyboard cadence. The
 * center button is wait. Buttons are 56px in portrait (narrowing
 * with the viewport below ~375px) (48px in landscape, where the
 * side column is short)
 * (above the 44px minimum). Placement (bottom row in portrait, right-hand column
 * in landscape) and safe-area insets are owned by `hud/GameToolbar.tsx`, which
 * lays the pad out as a sibling of the playfield rather than on top of it.
 */
export function TouchDpad({ onIntent, waitEnabled = true }: TouchDpadProps): ReactElement {
  const [repeat] = useState(createHoldRepeat)
  const activePointerRef = useRef<number | null>(null)
  const stopRepeat = (): void => {
    activePointerRef.current = null
    repeat.stop()
  }
  const inputActiveRef = useInputActivity(stopRepeat)

  const endPress = (event: ReactPointerEvent<HTMLButtonElement>): void => {
    // Rolling a thumb onto another arrow transfers the hold. A late release
    // or capture-loss event from the previous finger must leave it running.
    if (event.pointerId === activePointerRef.current) stopRepeat()
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  // Styled like the HUD chips: the pad now sits on the page background rather than
  // on top of the dark canvas, where a translucent dark fill washed out.
  const buttonClass =
    'pointer-events-auto flex size-full touch-none items-center justify-center rounded-xl border border-white/70 bg-white/90 text-slate-700 shadow-md transition-transform active:scale-90 active:bg-slate-200 dark:border-white/10 dark:bg-slate-900/85 dark:text-slate-100 dark:active:bg-slate-800'

  function padButton(intent: MoveIntent, label: string, icon: ReactElement, gridArea: string): ReactElement {
    if (intent === 'wait' && !waitEnabled) {
      // Nothing on this level moves on its own, so a thumb landing between the
      // arrows must not spend a move.
      return (
        <button aria-label={label} className={`${buttonClass} opacity-40`} data-testid="touch-dpad-wait" disabled style={{ gridArea }} type="button">
          {icon}
        </button>
      )
    }

    return (
      <button
        aria-label={label}
        className={buttonClass}
        data-testid={`touch-dpad-${intent}`}
        style={{ gridArea }}
        type="button"
        onClick={(event) => {
          // Keyboard and assistive activation have no preceding pointer press.
          if (event.detail === 0 && inputActiveRef.current && !document.hidden) onIntent(intent, false)
        }}
        onLostPointerCapture={endPress}
        onContextMenu={(event) => event.preventDefault()}
        onPointerCancel={endPress}
        onPointerDown={(event) => {
          if (event.button !== 0 || !inputActiveRef.current || document.hidden) return
          event.currentTarget.setPointerCapture(event.pointerId)
          activePointerRef.current = event.pointerId
          repeat.start((isRepeat) => onIntent(intent, isRepeat))
        }}
        onPointerUp={endPress}
      >
        {icon}
      </button>
    )
  }

  return (
    <div
      className="pointer-events-none grid shrink-0 touch-none grid-cols-[repeat(3,min(3.5rem,15vw))] grid-rows-[repeat(3,min(3.5rem,15vw))] gap-1.5 select-none
        landscape:grid-cols-[repeat(3,3rem)] landscape:grid-rows-[repeat(3,3rem)] landscape:gap-1"
      data-testid="touch-dpad"
      style={{ gridTemplateAreas: '". up ." "left wait right" ". down ."' }}
    >
      {padButton('up', t('Step up'), <ChevronUp aria-hidden="true" className="size-5" />, 'up')}
      {padButton('left', t('Step left'), <ChevronLeft aria-hidden="true" className="size-5" />, 'left')}
      {padButton('wait', t('Wait'), <span aria-hidden="true" className="size-2.5 rounded-full bg-slate-500 dark:bg-white/70" />, 'wait')}
      {padButton('right', t('Step right'), <ChevronRight aria-hidden="true" className="size-5" />, 'right')}
      {padButton('down', t('Step down'), <ChevronDown aria-hidden="true" className="size-5" />, 'down')}
    </div>
  )
}
