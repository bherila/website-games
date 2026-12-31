import { Volume2, VolumeX } from 'lucide-react'
import { type ReactElement, useCallback, useEffect, useRef, useState } from 'react'

import { tRich } from '@/i18n/rich'
import { t } from '@/i18n/translate'
import { cn } from '@/lib/utils'

import { recordFinished, recordMet, recordRight } from '../../domain/unitProgress'
import { askAgain, nextStep, parseRun, skipWord, startLesson, startWarmUp, type UnitRun, WARM_UP } from '../../domain/unitRun'
import { UNIT_LESSONS, type UnitLesson, unitLine, UNITS, unitWord, WATCH_GOALS } from '../../domain/units'
import { useGame } from '../GameContext'
import { CourseText, GameButton, MUTED, Panel, SectionTitle } from '../primitives'
import { useRuntime } from '../RuntimeContext'
import { HearButton, unitSource, useCanHear } from '../unit/HearButton'
import { TrickList } from '../unit/SoundTrick'
import { UnitStage } from '../unit/UnitStage'
import { UnitStepView } from '../unit/UnitSteps'
import { WatchGoalCard } from '../unit/WatchGoalCard'

/** "I know this one" is worth two right answers, so the word starts as one being learned. */
const SKIP_CREDIT = 2

export function UnitLessonScreen({ lessonId }: { lessonId: string }): ReactElement {
  const { store, audio, now } = useRuntime()
  const { navigate, settings, unitProgress, updateSettings, updateUnitProgress } = useGame()
  const [run, setRun] = useState<UnitRun>(() => {
    const saved = parseRun(store.loadUnitRun())
    if (saved?.lessonId === lessonId) return saved
    const seed = String(now().getTime())
    return lessonId === WARM_UP ? startWarmUp(unitProgress, seed) : startLesson(lessonId, seed)
  })
  const [subtitle, setSubtitle] = useState<{ zh: string | null; en: string | null }>({ zh: null, en: null })
  const lesson = UNIT_LESSONS.find((entry) => entry.id === lessonId) ?? null
  const step = run.steps[run.at]
  const speakAloud = settings.speakInLessons

  useEffect(() => {
    store.saveUnitRun(run)
  }, [run, store])

  // A long answer can leave the page scrolled down, and the next question starts at the top.
  const topRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    topRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [run.at])

  // Ready before they are needed, so a word can be heard as it appears.
  useEffect(() => {
    audio.ensure([...new Set(run.steps.map((entry) => 'word' in entry ? entry.word : entry.line))].map(unitSource))
    // The steps only ever repeat, so the first set covers the lesson.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audio])

  const show = useCallback((zh: string | null, en: string | null = null) => setSubtitle({ zh, en }), [])
  /** The word or line to say as soon as it can be heard, which may be a moment after it appears. */
  const [toSay, setToSay] = useState<string | null>(null)
  const canSay = useCanHear(toSay)
  useEffect(() => {
    if (!toSay || !canSay) return
    setToSay(null)
    if (speakAloud) void audio.play(unitSource(toSay)).catch(() => {})
  }, [audio, canSay, speakAloud, toSay])

  /** Moves on, and drops a word that never got to be said. */
  function advance(update: (current: UnitRun) => UnitRun): void {
    setToSay(null)
    setRun(update)
  }

  /** Finishes with the run cleared, so the next visit starts the lesson afresh. */
  function finish(next: Parameters<typeof navigate>[0]): void {
    store.saveUnitRun(null)
    navigate(next)
  }

  return (
    <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[1.2fr_1fr] lg:items-center lg:gap-5" data-testid="unit-lesson" data-lesson-id={lessonId} data-step={run.at}>
      <div ref={topRef} className="scroll-mt-3">
        <UnitStage scene={lesson?.scene ?? 'cake'} zh={subtitle.zh} en={subtitle.en} compact={step !== undefined && step.kind !== 'subtitle'} />
      </div>
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <GameButton variant="quiet" className="px-2" onClick={() => navigate({ name: 'home' })} data-testid="unit-leave">{t('Leave')}</GameButton>
          <progress
            className="h-2 flex-1 appearance-none overflow-hidden rounded-full border-0 bg-[#ddd6c5] [&::-moz-progress-bar]:bg-[#4f7a62] [&::-webkit-progress-bar]:bg-[#ddd6c5] [&::-webkit-progress-value]:bg-[#4f7a62]"
            value={run.at}
            max={run.steps.length}
            aria-label={t('Lesson progress')}
          />
          <GameButton
            variant="quiet"
            className="px-2"
            aria-pressed={speakAloud}
            aria-label={t('Speak the words')}
            onClick={() => {
              if (speakAloud) audio.stop()
              updateSettings({ speakInLessons: !speakAloud })
            }}
            data-testid="unit-sound"
          >
            {speakAloud ? <Volume2 aria-hidden="true" className="size-5" /> : <VolumeX aria-hidden="true" className="size-5" />}
          </GameButton>
        </div>
        <Panel className="flex flex-col gap-4">
          {step
            ? (
                <UnitStepView
                  key={run.at}
                  run={run}
                  progress={unitProgress}
                  show={show}
                  speak={setToSay}
                  onRight={(words) => updateUnitProgress((progress) => recordRight(progress, words, now()))}
                  onMiss={() => setRun(askAgain)}
                  onNext={() => {
                    if (step.kind === 'meet') updateUnitProgress((progress) => recordMet(progress, step.word))
                    advance(nextStep)
                  }}
                  onSkip={() => {
                    if (step.kind === 'meet') updateUnitProgress((progress) => recordRight(progress, [step.word], now(), SKIP_CREDIT))
                    advance(skipWord)
                  }}
                />
              )
            : lesson
              ? <LessonStory lesson={lesson} show={show} speak={setToSay} onFinish={finish} />
              : <WarmUpDone show={show} onFinish={finish} />}
        </Panel>
      </div>
    </div>
  )
}

interface EndProps {
  show: (zh: string | null, en?: string | null) => void
  onFinish: (next: Parameters<ReturnType<typeof useGame>['navigate']>[0]) => void
}

/** Marks the day played, and the lesson finished, as soon as its last question is behind the player. */
function useRecordFinished(lessonId: string | null): void {
  const { updateUnitProgress } = useGame()
  const { now } = useRuntime()
  useEffect(() => {
    updateUnitProgress((progress) => recordFinished(progress, lessonId, now()))
  }, [lessonId, now, updateUnitProgress])
}

function WarmUpDone({ show, onFinish }: EndProps): ReactElement {
  useRecordFinished(null)
  useEffect(() => show('你好', 'Hello'), [show])
  return (
    <div className="flex flex-col gap-3" data-testid="unit-warm-up-done">
      <SectionTitle>{t('Warm-up done.')}</SectionTitle>
      <p>{t('Words you get right again on another day become strong.')}</p>
      <GameButton variant="primary" size="lg" block onClick={() => onFinish({ name: 'home' })}>{t('Back to the start')}</GameButton>
    </div>
  )
}

/** The short scene a lesson was building up to, one line at a time, and then what was learned. */
function LessonStory({ lesson, show, speak, onFinish }: EndProps & { lesson: UnitLesson; speak: (sourceId: string) => void }): ReactElement {
  const [at, setAt] = useState(0)
  useRecordFinished(lesson.id)
  const part = lesson.story[at]
  const line = part ? unitLine(part.line) : null

  useEffect(() => {
    show(line?.zh ?? null)
    if (line) speak(line.id)
    // Each line is spoken once, as it comes up.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at])

  if (part && line) {
    return (
      <div className="flex flex-col gap-3" data-testid="unit-story">
        <p className={cn('text-sm', MUTED)}>{t('Now watch the scene. You know every word in it.')}</p>
        <p className="font-bold">{tRich(':name says:', { name: <CourseText>{part.speaker}</CourseText> })}</p>
        <p lang="zh-Hans" className="text-center text-4xl font-bold">{line.zh}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <GameButton onClick={() => show(line.zh, line.en)}>{t('Show the English')}</GameButton>
          <HearButton key={line.id} sourceId={line.id} />
        </div>
        <GameButton variant="primary" size="lg" block onClick={() => setAt(at + 1)} data-testid="unit-next">
          {at < lesson.story.length - 1 ? t('Next line') : t('What happens next?')}
        </GameButton>
      </div>
    )
  }

  const next = UNIT_LESSONS[UNIT_LESSONS.indexOf(lesson) + 1]
  const unit = UNITS.find((entry) => entry.lessons.includes(lesson))!
  const lastOfUnit = unit.lessons.at(-1) === lesson
  const goal = lastOfUnit ? WATCH_GOALS.find((entry) => entry.afterUnit === unit.order) : undefined
  return (
    <div className="flex flex-col gap-3" data-testid="unit-lesson-done">
      <SectionTitle>{lastOfUnit ? t('Unit :order complete.', { order: unit.order }) : t('You read that in Chinese.')}</SectionTitle>
      <p lang="en">{lesson.ending}</p>
      <div>
        <p className="font-semibold">{t('New today')}</p>
        <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
          {lesson.words.map((id) => <li key={id}><span lang="zh-Hans" className="font-bold">{unitWord(id).zh}</span> <CourseText>{unitWord(id).en}</CourseText></li>)}
        </ul>
      </div>
      <div className="flex flex-col gap-2">
        <p className="font-semibold">{t('Extras to remember by sound')}</p>
        <TrickList ids={lesson.tricks} />
      </div>
      {goal && <WatchGoalCard goal={goal} />}
      {next && (
        <GameButton variant="primary" size="lg" block onClick={() => onFinish({ name: 'unit', lessonId: next.id })} data-testid="unit-next-lesson">
          <span>{tRich('Next lesson: :lesson', { lesson: <CourseText>{next.title}</CourseText> })}</span>
        </GameButton>
      )}
      <GameButton variant={next ? 'secondary' : 'primary'} block onClick={() => onFinish({ name: 'home' })} data-testid="unit-back-home">{t('Back to the start')}</GameButton>
    </div>
  )
}
