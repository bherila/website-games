/**
 * One to three flash cards between levels. Every card can be answered in silence. Speech is only
 * offered once the answer is showing, and never starts by itself.
 */
import { Check, Settings, Volume2, X } from 'lucide-react'
import { type ReactElement, useEffect, useRef, useState } from 'react'

import { t } from '@/i18n/translate'
import { cn } from '@/lib/utils'

import { OverlayDialog } from '../OverlayDialog'
import { LearningOptions } from './LearningOptions'
import { useLearningSettings } from './learningSettings'
import type { CardAnswer, CardText, LearningCard } from './subject'

const BUTTON = 'flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl px-5 text-lg font-semibold leading-tight outline-none transition-colors focus-visible:ring-4 focus-visible:ring-[#d9a441]/70'
const PRIMARY = `${BUTTON} bg-[#3f6a53] text-white hover:bg-[#365c48]`

interface CardBreakProps {
  cards: readonly LearningCard[]
  /** What the last button does, such as "Play level 4". */
  continueLabel: string
  /** This break finishes today's cards. */
  lastOfDay: boolean
  onAnswer: (card: LearningCard, answer: CardAnswer) => void
  onDone: () => void
}

export function CardBreak({ cards, continueLabel, lastOfDay, onAnswer, onDone }: CardBreakProps): ReactElement {
  const [index, setIndex] = useState(0)
  const [showOptions, setShowOptions] = useState(false)
  const card = cards[index]!
  const isLast = index === cards.length - 1

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-slate-950/70 px-4 pt-[calc(env(safe-area-inset-top)+1rem)] pb-[calc(env(safe-area-inset-bottom)+1rem)] backdrop-blur-sm" data-testid="card-break">
      <OverlayDialog
        key={index}
        aria-label={showOptions ? t('Learning Mode') : t('Card :number of :total', { number: index + 1, total: cards.length })}
        aria-modal="true"
        className="m-auto flex w-full max-w-sm flex-col rounded-[1.75rem] bg-[#faf6ec] p-5 text-[#2f3a44] shadow-2xl"
      >
        <div className="flex h-11 items-center justify-between">
          <div aria-hidden="true" className="flex gap-1.5">
            {cards.length > 1 && cards.map((entry, position) => (
              <span className={cn('h-1.5 w-8 rounded-full', position <= index ? 'bg-[#3f6a53]' : 'bg-[#d8d0bd]')} key={`${entry.id}-${position}`} />
            ))}
          </div>
          <button
            aria-label={showOptions ? t('Back to the card') : t('Learning Mode settings')}
            className="-mr-2 flex size-11 items-center justify-center rounded-full text-[#5b6470] outline-none hover:bg-[#ece5d5] focus-visible:ring-4 focus-visible:ring-[#d9a441]/70"
            type="button"
            onClick={() => setShowOptions(!showOptions)}
          >
            {showOptions ? <X aria-hidden="true" className="size-5" /> : <Settings aria-hidden="true" className="size-5" />}
          </button>
        </div>

        {showOptions && <OptionsPanel onClose={() => setShowOptions(false)} onTurnedOff={onDone} />}
        {/* Kept while the settings are open, so an answer already given stays given. */}
        <div hidden={showOptions}>
          <CardFace
            card={card}
            note={isLast && lastOfDay ? t('That was today’s last card. Play on without breaks.') : null}
            continueLabel={isLast ? continueLabel : t('Next card')}
            onAnswer={(answer) => onAnswer(card, answer)}
            onContinue={() => isLast ? onDone() : setIndex(index + 1)}
          />
        </div>
      </OverlayDialog>
    </div>
  )
}

function OptionsPanel({ onClose, onTurnedOff }: { onClose: () => void, onTurnedOff: () => void }): ReactElement {
  const { subject } = useLearningSettings()

  return (
    <div className="flex flex-col gap-5 pt-2">
      <LearningOptions />
      <button className={PRIMARY} type="button" onClick={subject === null ? onTurnedOff : onClose}>
        {subject === null ? t('Play without cards') : t('Done')}
      </button>
    </div>
  )
}

interface CardFaceProps {
  card: LearningCard
  continueLabel: string
  note: string | null
  onAnswer: (answer: CardAnswer) => void
  onContinue: () => void
}

function CardFace({ card, continueLabel, note, onAnswer, onContinue }: CardFaceProps): ReactElement {
  const { pinyin } = useLearningSettings()
  const [picked, setPicked] = useState<number | 'unknown' | null>(null)
  const continueRef = useRef<HTMLButtonElement | null>(null)
  const answered = card.kind === 'meet' || picked !== null
  const askTerm = card.kind === 'choice' && card.ask === 'term'

  const choose = (choice: number | 'unknown'): void => {
    if (card.kind !== 'choice' || picked !== null) return
    setPicked(choice)
    onAnswer(choice === 'unknown' ? 'unknown' : choice === card.correct ? 'correct' : 'wrong')
  }

  useEffect(() => {
    if (picked !== null) continueRef.current?.focus({ preventScroll: true })
  }, [picked])

  useEffect(() => {
    if (card.kind !== 'choice' || picked !== null) return
    const onKey = (event: KeyboardEvent): void => {
      const choice = Number(event.key) - 1
      if (!event.repeat && Number.isInteger(choice) && choice >= 0 && choice < card.options.length) choose(choice)
    }
    window.addEventListener('keydown', onKey)

    return () => window.removeEventListener('keydown', onKey)
  })

  const status = card.kind === 'meet' ? t('New word')
    : picked === null ? (askTerm ? t('Which one means this?') : t('What does it mean?'))
      : picked === card.correct ? t('Right') : picked === 'unknown' ? t('Now you know') : t('Not quite')

  return (
    <div className="flex flex-col">
      <p aria-live="polite" className="text-center text-base font-semibold text-[#5b6470]">{status}</p>

      <div className="flex min-h-44 flex-col items-center justify-center gap-1 py-3 text-center">
        {(!askTerm || answered) && <Text className={cn('font-medium leading-tight', card.term.text.length > 4 ? 'text-5xl' : 'text-7xl')} value={card.term} />}
        {card.reading && (answered || (pinyin === 'always' && !askTerm)) && <Text className="text-xl text-[#5b6470]" value={card.reading} />}
        {(askTerm || answered) && <Text className={askTerm && !answered ? 'text-4xl font-semibold' : 'text-xl font-semibold'} value={card.meaning} />}
        {answered && <HearIt text={card.term} />}
      </div>

      {card.kind === 'choice' && (
        <div className="flex flex-col gap-2">
          {card.options.map((option, position) => (
            <button
              className={cn(
                BUTTON, 'border-2 border-[#d8d0bd] bg-white disabled:cursor-default',
                option.lang.startsWith('zh') && 'text-2xl',
                picked === null && 'hover:border-[#3f6a53]',
                picked !== null && position === card.correct && 'border-[#3f6a53] bg-[#e1efe6]',
                picked === position && position !== card.correct && 'border-[#b4534b] bg-[#fbe9e6]',
                picked !== null && position !== card.correct && picked !== position && 'opacity-45',
              )}
              data-correct={position === card.correct}
              disabled={picked !== null}
              key={option.text}
              type="button"
              onClick={() => choose(position)}
            >
              <Text value={option} />
              {picked !== null && position === card.correct && <Check aria-label={t('Right answer')} className="size-5 text-[#3f6a53]" />}
              {picked === position && position !== card.correct && <X aria-label={t('Your answer')} className="size-5 text-[#b4534b]" />}
            </button>
          ))}
        </div>
      )}

      {note && answered && <p className="mt-4 text-center text-base text-[#5b6470]">{note}</p>}
      {answered ? (
        <button
          ref={continueRef}
          className={cn(PRIMARY, 'mt-3')}
          data-testid="card-continue"
          type="button"
          onClick={() => {
            if (card.kind === 'meet') onAnswer('seen')
            onContinue()
          }}
        >
          {continueLabel}
        </button>
      ) : (
        <button className={cn(BUTTON, 'mt-3 text-base text-[#4d5761] hover:bg-[#ece5d5]')} type="button" onClick={() => choose('unknown')}>
          {t('I don’t know')}
        </button>
      )}
    </div>
  )
}

function Text({ className, value }: { className?: string, value: CardText }): ReactElement {
  return <span className={className} lang={value.lang}>{value.text}</span>
}

/** PROTOTYPE: the device's own voice. The real cards play Mandarin Quest's recordings. */
function HearIt({ text }: { text: CardText }): ReactElement | null {
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null>(null)
  useEffect(() => {
    if (typeof speechSynthesis === 'undefined') return
    const find = (): void => setVoice(speechSynthesis.getVoices().find(({ lang }) => /^zh[-_]CN/i.test(lang)) ?? null)
    find()
    speechSynthesis.addEventListener?.('voiceschanged', find)

    return () => speechSynthesis.removeEventListener?.('voiceschanged', find)
  }, [])
  if (!voice) return null

  return (
    <button
      className="mt-1 flex min-h-11 items-center gap-2 rounded-full px-4 text-base font-semibold text-[#3f6a53] outline-none hover:bg-[#ece5d5] focus-visible:ring-4 focus-visible:ring-[#d9a441]/70"
      type="button"
      onClick={() => {
        const speech = new SpeechSynthesisUtterance(text.text)
        speech.voice = voice
        speech.lang = voice.lang
        speechSynthesis.cancel()
        speechSynthesis.speak(speech)
      }}
    >
      <Volume2 aria-hidden="true" className="size-5" />
      {t('Hear it')}
    </button>
  )
}
