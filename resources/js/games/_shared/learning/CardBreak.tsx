import { Check, Settings, Sparkles, Volume2, X } from 'lucide-react'
import { type ReactElement, type ReactNode, useEffect, useRef, useState } from 'react'

import { t, tn } from '@/i18n/translate'
import { cn } from '@/lib/utils'

import type { CardText, DeckItem } from './deck'
import { LearningOptions } from './LearningOptions'
import { BOOST_PRICE, POINTS } from './rewards'
import { type CardAnswer, type ChoiceCard, type LearningCard, remember } from './schedule'
import { learningState, updateLearning, useLearningState } from './state'

const FOCUS = 'outline-none focus-visible:ring-4 focus-visible:ring-[#d9a441]/70'
const BUTTON = `flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl px-5 py-2 text-lg font-semibold leading-tight transition-colors ${FOCUS}`
const PRIMARY = `${BUTTON} bg-[#3f6a53] text-white hover:bg-[#365c48]`

function saveAnswer({ id }: DeckItem, answer: CardAnswer): void {
  const { cards, points } = learningState()
  updateLearning({
    cards: { ...cards, [id]: remember(cards[id], answer, Math.floor(Date.now() / 60_000)) },
    points: points + POINTS[answer],
  })
}

interface CardBreakProps {
  cards: readonly LearningCard[]
  /** What the player may buy for the next attempt, in a few words. */
  boost: string | undefined
  onDone: (boosted: boolean) => void
}

/** One to three flash cards. Every one can be answered in silence. */
export function CardBreak({ boost, cards, onDone }: CardBreakProps): ReactElement {
  const { points, subject } = useLearningState()
  const [index, setIndex] = useState(0)
  const [showOptions, setShowOptions] = useState(false)
  const isLast = index === cards.length - 1

  return (
    <div className="m-auto flex w-full max-w-sm flex-col rounded-[1.75rem] bg-[#faf6ec] p-5 text-[#2f3a44] shadow-2xl phone-landscape:max-w-2xl phone-landscape:py-2">
      <div className="flex h-11 items-center justify-between">
        <div aria-hidden="true" className="flex gap-1.5">
          {cards.length > 1 && cards.map(({ item }, position) => (
            <span className={cn('h-1.5 w-8 rounded-full', position <= index ? 'bg-[#3f6a53]' : 'bg-[#d8d0bd]')} key={item.id} />
          ))}
        </div>
        <button
          aria-label={showOptions ? t('Back to the card') : t('Learning Mode settings')}
          className={`-mr-2 flex size-11 items-center justify-center rounded-full text-[#5b6470] hover:bg-[#ece5d5] ${FOCUS}`}
          type="button"
          onClick={() => setShowOptions(!showOptions)}
        >
          {showOptions ? <X aria-hidden="true" className="size-5" /> : <Settings aria-hidden="true" className="size-5" />}
        </button>
      </div>

      {showOptions && (
        <div className="flex flex-col gap-5 pt-2">
          <LearningOptions />
          <button className={PRIMARY} type="button" onClick={() => subject === null ? onDone(false) : setShowOptions(false)}>
            {subject === null ? t('Play without cards') : t('Done')}
          </button>
        </div>
      )}
      {/* Kept while the settings are open, so an answer already given stays given. */}
      <div hidden={showOptions}>
        <CardFace card={cards[index]!} key={index}>
          {isLast && boost && points < BOOST_PRICE && (
            <p className="text-center text-base text-[#5b6470]">{tn(':count more point for a boost: :boost|:count more points for a boost: :boost', BOOST_PRICE - points, { boost })}</p>
          )}
          {isLast && boost && points >= BOOST_PRICE && (
            <button
              className={`${BUTTON} border-2 border-[#d9a441] bg-[#fdf0cf] hover:bg-[#fae5b0]`}
              data-testid="card-boost"
              type="button"
              onClick={() => onDone(true)}
            >
              {tn('Use :count point: :boost|Use :count points: :boost', BOOST_PRICE, { boost })}
            </button>
          )}
          <button className={PRIMARY} data-testid="card-continue" type="button" onClick={() => isLast ? onDone(false) : setIndex(index + 1)}>
            {isLast ? t('Keep playing') : t('Next card')}
          </button>
        </CardFace>
      </div>
    </div>
  )
}

/** The question and its answer. The children show once there is nothing left to answer. */
function CardFace({ card, children }: { card: LearningCard, children: ReactNode }): ReactElement {
  const { pinyin, points } = useLearningState()
  const { item } = card
  const [answer, setAnswer] = useState<CardAnswer | null>(card.kind === 'meet' ? 'seen' : null)
  const statusRef = useRef<HTMLParagraphElement | null>(null)
  const savedRef = useRef(false)
  const showTerm = answer !== null || (card.kind === 'choice' && card.ask === 'meaning')
  const showMeaning = answer !== null || !showTerm

  // The status takes the focus, so a card is read out from its start, and a key still held from
  // play presses nothing.
  useEffect(() => statusRef.current?.focus({ preventScroll: true }), [answer])

  // Each card is remembered as soon as it is answered. A new word asks nothing, so seeing it is enough.
  useEffect(() => {
    if (answer === null || savedRef.current) return
    savedRef.current = true
    saveAnswer(item, answer)
  }, [answer, item])

  const subject = item.id.split(':')[0]
  const question = subject === 'math' ? t('What is the result?')
    : subject === 'geography' ? (showTerm ? t('Which capital?') : t('Which country?'))
      : showTerm ? t('What does it mean?') : t('Which one means this?')
  const status = answer === null ? question
    : { seen: subject === 'math' || subject === 'geography' ? t('New card') : t('New word'), correct: t('Right'), wrong: t('Not quite'), unknown: t('Now you know') }[answer]

  return (
    // Side by side on a phone held sideways, where height runs out.
    <div className="flex flex-col phone-landscape:grid phone-landscape:grid-cols-2 phone-landscape:items-center phone-landscape:gap-5">
      <div>
        <p ref={statusRef} className="text-center text-base font-semibold text-[#5b6470] outline-none" id="learning-card-status" tabIndex={-1}>{status}</p>

        <div className="flex min-h-44 flex-col items-center justify-center gap-1 py-3 text-center">
          {showTerm && <Text className={cn('font-medium leading-tight', item.term.text.length > 7 ? 'text-3xl break-words' : item.term.text.length > 4 ? 'text-4xl' : 'text-7xl')} value={item.term} />}
          {showTerm && item.reading && (answer !== null || pinyin === 'always') && <Text className="text-xl text-[#5b6470]" value={item.reading} />}
          {showMeaning && <Text className={answer === null ? 'text-4xl font-semibold' : 'text-xl font-semibold'} value={item.meaning} />}
          {answer !== null && subject !== 'math' && <HearIt text={item.term} />}
        </div>
      </div>
      <div>
        {card.kind === 'choice' && <Options card={card} onAnswer={setAnswer} />}

        {answer === null ? (
          <button className={cn(BUTTON, 'mt-3 text-base text-[#4d5761] hover:bg-[#ece5d5]')} type="button" onClick={() => setAnswer('unknown')}>
            {t('I don’t know')}
          </button>
        ) : (
          <div className="mt-3 flex flex-col gap-2.5">
            <p className="flex items-center justify-center gap-1.5 text-center text-base font-semibold text-[#7a5410]" data-testid="card-points">
              <Sparkles aria-hidden="true" className="size-4 shrink-0" />
              {t('+:earned · Learning points: :points', { earned: POINTS[answer], points })}
            </p>
            {children}
          </div>
        )}
      </div>
    </div>
  )
}

function Options({ card, onAnswer }: { card: ChoiceCard, onAnswer: (answer: CardAnswer) => void }): ReactElement {
  const [picked, setPicked] = useState<number | null>(null)

  return (
    <div className="flex flex-col gap-2">
      {card.options.map((option, position) => {
        const isCorrect = position === card.correct
        const isPicked = position === picked

        return (
          <button
            className={cn(
              BUTTON, 'border-2 border-[#d8d0bd] bg-white disabled:cursor-default',
              card.ask === 'term' && 'text-2xl',
              picked === null && 'hover:border-[#3f6a53]',
              picked !== null && !isCorrect && !isPicked && 'opacity-45',
              picked !== null && isCorrect && 'border-[#3f6a53] bg-[#e1efe6]',
              isPicked && !isCorrect && 'border-[#b4534b] bg-[#fbe9e6]',
            )}
            data-choice={position + 1}
            disabled={picked !== null}
            key={option.text}
            type="button"
            onClick={() => {
              setPicked(position)
              onAnswer(isCorrect ? 'correct' : 'wrong')
            }}
          >
            <Text value={option} />
            {picked !== null && isCorrect && <Check aria-label={t('Right answer')} className="size-5 text-[#3f6a53]" />}
            {isPicked && !isCorrect && <X aria-label={t('Your answer')} className="size-5 text-[#b4534b]" />}
          </button>
        )
      })}
    </div>
  )
}

function Text({ className, value }: { className?: string, value: CardText }): ReactElement {
  return <span className={className} lang={value.lang}>{value.text}</span>
}

/** An extra for whoever can listen, in the device's own voice. It is missing where there is none. */
function HearIt({ text }: { text: CardText }): ReactElement | null {
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null>(null)
  useEffect(() => {
    if (typeof speechSynthesis === 'undefined') return
    const language = text.lang.split('-')[0]!
    const find = (): void => setVoice(speechSynthesis.getVoices().find(({ lang }) => lang.toLowerCase().startsWith(language)) ?? null)
    find()
    speechSynthesis.addEventListener('voiceschanged', find)

    return () => speechSynthesis.removeEventListener('voiceschanged', find)
  }, [text])
  if (!voice) return null

  return (
    <button
      className={`mt-1 flex min-h-11 items-center gap-2 rounded-full px-4 text-base font-semibold text-[#3f6a53] hover:bg-[#ece5d5] ${FOCUS}`}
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
