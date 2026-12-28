/**
 * Everything a game needs for Learning Mode: say when an attempt ends, route every level start
 * through `beforeStart`, and render `layer`. With Learning Mode off, or no cards left today,
 * `beforeStart` runs the start at once.
 */
import { type ReactElement, useCallback, useRef, useState } from 'react'

import { attemptAbandoned, attemptEnded, attemptStarted, breakTaken, isBreakDue, NEW_CLOCK } from './breakPolicy'
import { CardBreak } from './CardBreak'
import { learningSettings } from './learningSettings'
import type { LearningCard, LearningSubject } from './subject'

interface ActiveBreak {
  cards: readonly LearningCard[]
  continueLabel: string
  lastOfDay: boolean
  start: () => void
}

export interface LearningBreak {
  attemptEnded: () => void
  beforeStart: (start: () => void, continueLabel: string) => void
  layer: ReactElement | null
}

let subject: LearningSubject | null = null

/** PROTOTYPE: the real version loads the chosen subject itself, only when Learning Mode is on. */
export function setLearningSubject(next: LearningSubject): void {
  subject = next
}

export function useLearningBreak(): LearningBreak {
  const clock = useRef(NEW_CLOCK)
  const [active, setActive] = useState<ActiveBreak | null>(null)

  const begin = useCallback((start: () => void): void => {
    clock.current = attemptStarted(clock.current, Date.now())
    start()
  }, [])

  const beforeStart = useCallback((start: () => void, continueLabel: string): void => {
    const settings = learningSettings()
    clock.current = attemptAbandoned(clock.current, Date.now())
    const due = subject !== null && settings.subject !== null && isBreakDue(clock.current, Date.now(), settings.gapMinutes)
    const cards = due ? subject!.nextCards(settings.cardsPerBreak) : []
    if (cards.length === 0) {
      begin(start)

      return
    }
    setActive({ cards, continueLabel, lastOfDay: false, start })
  }, [begin])

  return {
    attemptEnded: useCallback(() => { clock.current = attemptEnded(clock.current) }, []),
    beforeStart,
    layer: active && (
      <CardBreak
        cards={active.cards}
        continueLabel={active.continueLabel}
        lastOfDay={active.lastOfDay}
        onAnswer={(card, answer) => {
          subject?.answer(card, answer)
          setActive((current) => current && { ...current, lastOfDay: subject?.isDone() ?? false })
        }}
        onDone={() => {
          clock.current = breakTaken(clock.current, Date.now())
          setActive(null)
          begin(active.start)
        }}
      />
    ),
  }
}
