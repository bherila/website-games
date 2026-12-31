/**
 * The questions of a unit lesson. Each one is mounted fresh for its step, shows its subtitle on
 * the stage, and reports back; what happens next is decided in `domain/unitRun.ts`.
 */
import { type ReactElement, type ReactNode, useEffect, useRef, useState } from 'react'

import { tRich } from '@/i18n/rich'
import { formatNumber, t } from '@/i18n/translate'
import { cn } from '@/lib/utils'

import type { UnitProgress } from '../../domain/unitProgress'
import { optionsFor, tilesFor, type UnitOption, type UnitRun } from '../../domain/unitRun'
import { type UnitLine, unitLine, type UnitStep, unitWord, wordsInLine } from '../../domain/units'
import { useGame } from '../GameContext'
import { CourseText, GameButton, MUTED } from '../primitives'
import { HearButton } from './HearButton'
import { SoundsLike, SoundTrick } from './SoundTrick'

const AUTO_NEXT_MS = 1300
const SLOWER = 2.5

export interface StepProps {
  run: UnitRun
  progress: UnitProgress
  /** Puts a line on the stage. */
  show: (zh: string | null, en?: string | null) => void
  speak: (sourceId: string) => void
  onRight: (wordIds: readonly string[]) => void
  onMiss: () => void
  onNext: () => void
  onSkip: () => void
}

type Step<Kind extends UnitStep['kind']> = Extract<UnitStep, { kind: Kind }>

export function UnitStepView(props: StepProps): ReactElement {
  const step = props.run.steps[props.run.at]!
  switch (step.kind) {
    case 'meet': return <Meet {...props} step={step} />
    case 'guess': return <Guess {...props} step={step} />
    case 'make': return <Make {...props} step={step} />
    case 'meaning': return <Meaning {...props} step={step} />
    case 'find': return <Find {...props} step={step} />
    case 'read': return <Read {...props} step={step} />
    case 'order': return <Order {...props} step={step} />
    case 'subtitle': return <Subtitle {...props} step={step} />
    case 'spot': return <Spot {...props} step={step} />
  }
}

function Zh({ children }: { children: ReactNode }): ReactElement {
  return <span lang="zh-Hans">{children}</span>
}

/** The step's question. It takes focus, so a screen reader hears each new one. */
function Ask({ children }: { children: ReactNode }): ReactElement {
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => headingRef.current?.focus({ preventScroll: true }), [])
  return <h2 ref={headingRef} tabIndex={-1} className="text-center text-xl font-bold outline-none sm:text-2xl">{children}</h2>
}

function Character({ zh, pinyin }: { zh: string; pinyin: string }): ReactElement {
  return (
    <div className="text-center">
      <p lang="zh-Hans" className="text-6xl font-bold leading-tight sm:text-8xl">{zh}</p>
      <p lang="zh-Latn-pinyin" className={cn('text-xl', MUTED)}>{pinyin}</p>
    </div>
  )
}

function Note({ children }: { children: ReactNode }): ReactElement {
  return <div className="rounded-xl bg-[#eef3ee] px-4 py-3 text-[15px]" role="status" data-testid="unit-feedback">{children}</div>
}

function NextButton({ children, onClick }: { children: ReactNode; onClick: () => void }): ReactElement {
  const buttonRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    buttonRef.current?.focus({ preventScroll: true })
    buttonRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [])
  return <GameButton ref={buttonRef} variant="primary" size="lg" block onClick={onClick} data-testid="unit-next">{children}</GameButton>
}

/** The answers, then what the player gets for theirs. A right answer moves on by itself. */
function Choices({ step, run, progress, explain, sourceId, words, chinese = false, wait = false, onAnswered, ...props }: StepProps & {
  step: UnitStep
  explain: ReactNode
  sourceId: string
  words: readonly string[]
  chinese?: boolean
  /** Leaves the explanation up until the player moves on. */
  wait?: boolean
  onAnswered?: () => void
}): ReactElement {
  const { reducedMotion } = useGame()
  // Fixed when the question appears: an answer changes the progress the options come from.
  const [options] = useState(() => optionsFor(run, progress))
  const [picked, setPicked] = useState<UnitOption | null>(null)
  const onNextRef = useRef(props.onNext)
  useEffect(() => { onNextRef.current = props.onNext })

  const moveOn = picked?.correct === true && !wait && !reducedMotion
  useEffect(() => {
    if (!moveOn) return
    const timer = setTimeout(() => onNextRef.current(), AUTO_NEXT_MS)
    return () => clearTimeout(timer)
  }, [moveOn])

  function answer(option: UnitOption): void {
    if (picked) return
    setPicked(option)
    if (option.correct) props.onRight(words)
    else props.onMiss()
    onAnswered?.()
    if (step.kind !== 'meaning') props.speak(sourceId)
  }

  return (
    <>
      <div className={cn('grid gap-2.5', chinese && 'grid-cols-3')}>
        {options.map((option) => (
          <GameButton
            key={option.id}
            variant="choice"
            size="lg"
            lang={chinese ? 'zh-Hans' : 'en'}
            disabled={picked !== null}
            onClick={() => answer(option)}
            className={cn(
              chinese && 'justify-center px-1 text-3xl sm:text-3xl',
              picked && option.correct && 'border-[#4f7a62] bg-[#e4efe8] ring-2 ring-[#4f7a62] disabled:opacity-100',
              picked && !option.correct && option === picked && 'line-through',
            )}
            data-testid="unit-option"
            data-correct={option.correct}
          >
            {option.label}
          </GameButton>
        ))}
      </div>
      {picked && (
        <>
          <Note>
            <p className="font-bold">{picked.correct ? wait ? t('Yes, and nobody told you.') : t('Yes.') : t('Close, but not that one. It will come back in a moment.')}</p>
            <p>{explain}</p>
          </Note>
          {!picked.correct && 'word' in step && <WordTrick id={step.word} />}
          {(wait || !picked.correct || reducedMotion) && <NextButton onClick={props.onNext}>{picked.correct ? t('Next') : t('Got it')}</NextButton>}
        </>
      )}
    </>
  )
}

function Meet({ step, show, speak, onNext, onSkip }: StepProps & { step: Step<'meet'> }): ReactElement {
  const word = unitWord(step.word)
  useEffect(() => {
    show(word.zh)
    speak(word.id)
    // Once, as the word is introduced.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <>
      <Ask>{word.zh.length > 1 ? t('New word') : t('New character')}</Ask>
      <div>
        <Character zh={word.zh} pinyin={word.pinyin} />
        <p lang="en" className="text-center text-2xl font-bold">{word.en}</p>
      </div>
      {word.sound && <SoundTrick sound={word.sound} />}
      <p lang="en" className={cn('text-center text-[15px]', MUTED)}>{word.tip}</p>
      <div className="flex flex-wrap items-stretch justify-center gap-2">
        <HearButton sourceId={word.id} />
        <GameButton onClick={onSkip} data-testid="unit-skip">{t('I know this one')}</GameButton>
        <GameButton variant="primary" size="lg" className="flex-1 basis-32" onClick={onNext} data-testid="unit-next">{t('Got it')}</GameButton>
      </div>
    </>
  )
}

function Guess({ step, ...props }: StepProps & { step: Step<'guess'> }): ReactElement {
  const word = unitWord(step.word)
  useShow(props.show, word.zh)
  return (
    <>
      <Ask>{t('You can work this one out')}</Ask>
      <div className="flex items-center justify-center gap-3">
        {(word.parts ?? []).map((id, index) => (
          <div key={id} className="contents">
            {index > 0 && <span aria-hidden="true" className="text-2xl font-black">+</span>}
            <p className="rounded-xl bg-[#eef3ee] px-5 py-2 text-center">
              <span lang="zh-Hans" className="block text-4xl font-bold">{unitWord(id).zh}</span>
              <CourseText>{unitWord(id).en}</CourseText>
            </p>
          </div>
        ))}
      </div>
      <p className="text-center font-semibold">{tRich('What could :word mean?', { word: <Zh>{word.zh}</Zh> })}</p>
      <Choices {...props} step={step} sourceId={word.id} words={[word.id]} wait explain={<WordExplained id={word.id} tip />} />
    </>
  )
}

/** A word's sound-alike, or its parts' when the word itself has none. */
function WordTrick({ id }: { id: string }): ReactElement {
  const word = unitWord(id)
  const sounds = word.sound ? [word.sound] : (word.parts ?? []).flatMap((part) => unitWord(part).sound ?? [])
  return <>{sounds.map((sound) => <SoundTrick key={sound.like} sound={sound} />)}</>
}

function WordExplained({ id, tip = false }: { id: string; tip?: boolean }): ReactElement {
  const word = unitWord(id)
  return (
    <>
      <Zh>{word.zh}</Zh> <span lang="zh-Latn-pinyin">{word.pinyin}</span>: <CourseText>{word.en}{tip && `. ${word.tip}`}</CourseText>
    </>
  )
}

function LineExplained({ line }: { line: UnitLine }): ReactElement {
  return <CourseText>{line.note ?? line.en}</CourseText>
}

function Meaning({ step, ...props }: StepProps & { step: Step<'meaning'> }): ReactElement {
  const word = unitWord(step.word)
  const { show, speak } = props
  const [hint, setHint] = useState(false)
  const [answered, setAnswered] = useState(false)
  useEffect(() => {
    show(null)
    speak(word.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <>
      <Character zh={word.zh} pinyin={word.pinyin} />
      <Ask>{t('What does it mean?')}</Ask>
      <Choices {...props} step={step} sourceId={word.id} words={[word.id]} onAnswered={() => setAnswered(true)} explain={<WordExplained id={word.id} />} />
      {word.sound && !answered && (hint
        ? <p className="text-center font-semibold" role="status" data-testid="unit-hint"><SoundsLike sound={word.sound} /></p>
        : <GameButton variant="quiet" className="self-center" onClick={() => setHint(true)} data-testid="unit-hint-button">{t('Remind me what it sounds like')}</GameButton>)}
    </>
  )
}

function Find({ step, ...props }: StepProps & { step: Step<'find'> }): ReactElement {
  const word = unitWord(step.word)
  useShow(props.show, null)
  return (
    <>
      <Ask>{tRich('Find “:meaning”', { meaning: <CourseText>{word.en}</CourseText> })}</Ask>
      <Choices {...props} step={step} sourceId={word.id} words={[word.id]} chinese explain={<WordExplained id={word.id} />} />
    </>
  )
}

function Read({ step, ...props }: StepProps & { step: Step<'read'> }): ReactElement {
  const line = unitLine(step.line)
  useShow(props.show, line.zh)
  return (
    <>
      <p lang="zh-Hans" className="text-center text-4xl font-bold leading-snug">{line.zh}</p>
      <p lang="zh-Latn-pinyin" className={cn('text-center text-lg', MUTED)}>{line.pinyin}</p>
      <Ask>{t('What are they saying?')}</Ask>
      <Choices {...props} step={step} sourceId={line.id} words={wordsInLine(line.zh)} explain={<LineExplained line={line} />} />
    </>
  )
}

function Subtitle({ step, ...props }: StepProps & { step: Step<'subtitle'> }): ReactElement {
  const line = unitLine(step.line)
  const { show } = props
  /** How long the line is up for while it is on the stage. */
  const [rolling, setRolling] = useState<number | null>(null)
  const [asked, setAsked] = useState(false)
  useShow(show, null)

  useEffect(() => {
    if (rolling === null) return
    show(line.zh)
    const timer = setTimeout(() => {
      show(null)
      setRolling(null)
      setAsked(true)
    }, rolling)
    return () => clearTimeout(timer)
  }, [line.zh, rolling, show])

  if (asked) {
    return (
      <>
        <Ask>{t('What did it say?')}</Ask>
        <SubtitleChoices {...props} step={step} line={line} replaying={rolling !== null} onReplay={() => setRolling(step.ms)} onSlower={() => setRolling(step.ms * SLOWER)} />
      </>
    )
  }
  const pace = step.ms <= 1500 ? t('TV speed') : step.ms < 3000 ? t('Quicker') : t('Slow')
  return (
    <>
      <Ask>{t('Catch the subtitle')}</Ask>
      {rolling === null
        ? (
            <>
              <p className={cn('text-center', MUTED)}>
                {t(':pace. The line appears for :seconds seconds. You can replay it as often as you like.', { pace, seconds: formatNumber(step.ms / 1000, { minimumFractionDigits: 1 }) })}
              </p>
              <GameButton variant="primary" size="lg" block onClick={() => setRolling(step.ms)} data-testid="unit-roll">{t('Play the line')}</GameButton>
            </>
          )
        : <p className="py-6 text-center text-lg font-semibold">{t('Read it…')}</p>}
    </>
  )
}

function SubtitleChoices({ line, replaying, onReplay, onSlower, ...props }: StepProps & { step: Step<'subtitle'>; line: UnitLine; replaying: boolean; onReplay: () => void; onSlower: () => void }): ReactElement {
  const [answered, setAnswered] = useState(false)
  return (
    <>
      {!answered && (
        <div className="order-last flex flex-wrap justify-center gap-2">
          <GameButton onClick={onReplay} aria-disabled={replaying} data-testid="unit-replay">{t('Play again')}</GameButton>
          <GameButton onClick={onSlower}>{t('Slower')}</GameButton>
        </div>
      )}
      <Choices
        {...props}
        sourceId={line.id}
        words={wordsInLine(line.zh)}
        onAnswered={() => {
          setAnswered(true)
          props.show(line.zh, line.en)
        }}
        explain={<><Zh>{line.zh}</Zh> <span lang="zh-Latn-pinyin">{line.pinyin}</span></>}
      />
    </>
  )
}

/** Tap the pieces into place; tap one again to take it back. */
function Assemble({ prompt, hint, startsWith, done, onSolved, ...props }: StepProps & {
  prompt: ReactNode
  hint?: ReactNode
  startsWith: ReactNode
  done: ReactNode
  onSolved: () => void
}): ReactElement {
  const [{ tiles, answer }] = useState(() => tilesFor(props.run, props.progress))
  const [placed, setPlaced] = useState<string[]>([])
  const full = placed.length === answer.length
  const solved = full && placed.every((id, index) => id === answer[index])

  function place(id: string): void {
    if (full) return
    const next = [...placed, id]
    setPlaced(next)
    if (next.length === answer.length && next.every((entry, index) => entry === answer[index])) onSolved()
  }

  return (
    <>
      <Ask>{prompt}</Ask>
      <div className="flex min-h-16 flex-wrap justify-center gap-2 border-b-2 border-[#9aa8a0] pb-2" data-testid="unit-answer">
        {placed.map((id) => (
          <GameButton key={id} lang="zh-Hans" className="min-h-14 text-3xl" disabled={solved} onClick={() => setPlaced(placed.filter((entry) => entry !== id))}>
            {tiles.find((tile) => tile.id === id)?.zh}
          </GameButton>
        ))}
      </div>
      <div className="flex min-h-14 flex-wrap justify-center gap-2" data-testid="unit-tiles">
        {!solved && tiles.filter((tile) => !placed.includes(tile.id)).map((tile) => (
          <GameButton key={tile.id} lang="zh-Hans" className="min-h-14 text-3xl" onClick={() => place(tile.id)} data-tile-id={tile.id}>{tile.zh}</GameButton>
        ))}
      </div>
      {solved && (
        <>
          <Note>{done}</Note>
          <NextButton onClick={props.onNext}>{t('Next')}</NextButton>
        </>
      )}
      {full && !solved && <Note>{startsWith}</Note>}
      {!full && hint && <p className={cn('text-center', MUTED)}>{hint}</p>}
    </>
  )
}

function Make({ step, ...props }: StepProps & { step: Step<'make'> }): ReactElement {
  const word = unitWord(step.word)
  const parts = word.parts ?? []
  const first = unitWord(parts[0]!)
  useShow(props.show, null)
  return (
    <Assemble
      {...props}
      prompt={tRich('Build “:meaning”', { meaning: <CourseText>{word.en}</CourseText> })}
      hint={t('Tap :count pieces. One is not needed.', { count: parts.length })}
      startsWith={tRich('Not quite. It starts with :word. Tap a piece to take it back.', { word: <><Zh>{first.zh}</Zh> (<CourseText>{first.en}</CourseText>)</> })}
      done={<WordExplained id={word.id} tip />}
      onSolved={() => {
        props.show(word.zh, word.en)
        props.speak(word.id)
        props.onRight([word.id])
      }}
    />
  )
}

function Order({ step, ...props }: StepProps & { step: Step<'order'> }): ReactElement {
  const line = unitLine(step.line)
  useShow(props.show, null)
  return (
    <Assemble
      {...props}
      prompt={tRich('Say “:meaning”', { meaning: <CourseText>{line.en}</CourseText> })}
      startsWith={tRich('Right words, different order. It starts with :word. Tap a word to take it back.', { word: <Zh>{line.tiles?.[0]}</Zh> })}
      done={<><Zh>{line.zh}</Zh> <span lang="zh-Latn-pinyin">{line.pinyin}</span></>}
      onSolved={() => {
        props.show(line.zh, line.en)
        props.speak(line.id)
        props.onRight(wordsInLine(line.zh))
      }}
    />
  )
}

function Spot({ step, show, speak, onNext }: StepProps & { step: Step<'spot'> }): ReactElement {
  const line = unitLine(step.line)
  const known = step.words.map((id) => unitWord(id).zh)
  const [found, setFound] = useState<readonly string[]>([])
  const all = found.length === known.length
  useShow(show, line.zh)

  function tap(character: string): void {
    if (!known.includes(character) || found.includes(character)) return
    const next = [...found, character]
    setFound(next)
    if (next.length === known.length) {
      show(line.zh, line.en)
      speak(line.id)
    }
  }

  return (
    <>
      <Ask>{t('A real subtitle')}</Ask>
      <p className="text-center">{t('This line is from a real video. Tap the :count characters you already know.', { count: known.length })}</p>
      <div className="flex flex-wrap justify-center gap-1">
        {(line.zh.match(/\p{Script=Han}/gu) ?? []).map((character, index) => (
          <button
            // The same character can appear twice; the line itself never changes.
            // oxlint-disable-next-line react/no-array-index-key
            key={index}
            type="button"
            lang="zh-Hans"
            aria-pressed={found.includes(character)}
            onClick={() => tap(character)}
            className={cn('min-h-12 min-w-11 rounded-lg px-1.5 text-3xl font-bold outline-none focus-visible:ring-4 focus-visible:ring-[#d9a441]/60', found.includes(character) ? 'bg-[#4f7a62] text-white' : 'bg-[#eef0ec]')}
            data-testid="unit-spot"
          >
            {character}
          </button>
        ))}
      </div>
      {all
        ? (
            <>
              <Note>{tRich('The whole line is “:meaning”', { meaning: <CourseText>{line.en}</CourseText> })}</Note>
              <NextButton onClick={onNext}>{t('Next')}</NextButton>
            </>
          )
        : <p className={cn('text-center', MUTED)} role="status">{t(':found of :total found', { found: found.length, total: known.length })}</p>}
    </>
  )
}

/** Sets the stage's subtitle once, as the step begins. */
function useShow(show: StepProps['show'], zh: string | null): void {
  useEffect(() => show(zh), [show, zh])
}
