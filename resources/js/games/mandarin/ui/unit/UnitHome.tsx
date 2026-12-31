import { Check, Lock, Play } from 'lucide-react'
import { type ReactElement, useLayoutEffect } from 'react'

import { currentLocale } from '@/i18n/locale'
import { tRich } from '@/i18n/rich'
import { t } from '@/i18n/translate'
import { cn } from '@/lib/utils'

import { weekOfLanterns, wordStrength } from '../../domain/unitProgress'
import { parseRun, WARM_UP } from '../../domain/unitRun'
import { UNIT_LESSONS, UNITS, unitWord, WATCH_GOALS } from '../../domain/units'
import { useGame } from '../GameContext'
import { CourseText, Eyebrow, GameButton, MUTED, Panel, SectionTitle } from '../primitives'
import { useRuntime } from '../RuntimeContext'
import { usePlay } from '../useAudioSource'
import { unitSource, useCanHear } from './HearButton'
import { TrickCollection, unlockedTricks } from './SoundTrick'
import { UnitStage } from './UnitStage'
import { WatchGoalCard } from './WatchGoalCard'

export function UnitHome(): ReactElement {
  const { bootstrap, navigate, unitProgress } = useGame()
  const { audio, scenario, store } = useRuntime()
  const { lessons, words } = unitProgress
  const met = Object.keys(words)
  // Before any word asks for its own sound, so that they go out together.
  useLayoutEffect(() => {
    audio.ensure([...Object.keys(words), ...unlockedTricks(lessons)].map(unitSource))
  }, [audio, lessons, words])

  const saved = parseRun(store.loadUnitRun())
  const resume = saved && saved.at > 0 ? saved.lessonId : null
  const next = UNIT_LESSONS.find((lesson) => !lessons[lesson.id])
  const main = resume ?? next?.id ?? WARM_UP
  const mainLesson = UNIT_LESSONS.find((lesson) => lesson.id === main)
  const title = <CourseText>{mainLesson?.title}</CourseText>
  const open = (lessonId: string): void => navigate({ name: 'unit', lessonId })

  return (
    <div className="flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:items-start lg:gap-5" data-testid="unit-home">
      <div className="flex flex-col gap-3">
        <UnitStage scene={UNIT_LESSONS.filter((lesson) => lessons[lesson.id]).length > 1 ? 'plate' : 'cake'} zh="你好" en="Hello" />
        <Panel className="flex flex-col gap-3">
          <p>{t('Learn a few characters, snap them into words, then read them at subtitle speed. Everything works with the sound off.')}</p>
          <GameButton variant="primary" size="lg" block onClick={() => open(main)} data-testid="unit-main">
            <Play aria-hidden="true" className="size-5 shrink-0" />
            <span>
              {!mainLesson
                ? t('Warm up your words')
                : resume
                  ? tRich('Continue: :lesson', { lesson: title })
                  : met.length === 0
                    ? tRich('Start: :lesson', { lesson: title })
                    : tRich('Next lesson: :lesson', { lesson: title })}
            </span>
          </GameButton>
          {met.length > 0 && main !== WARM_UP && <GameButton block onClick={() => open(WARM_UP)} data-testid="unit-warm-up">{t('Warm up your words')}</GameButton>}
          <Lanterns />
          {scenario === null && !bootstrap.account.signedIn && (
            <p className={cn('text-sm', MUTED)} data-testid="guest-notice">
              {tRich('You can play as a guest. :signIn to save progress across devices.', { signIn: <a className="font-semibold underline decoration-dotted underline-offset-2" href="/login">{t('Sign in')}</a> })}
            </p>
          )}
        </Panel>
        {UNITS.map((unit) => (
          <Panel key={unit.id} className="flex flex-col gap-3">
            <div>
              <Eyebrow>{t('Unit :order', { order: unit.order })}</Eyebrow>
              <SectionTitle><CourseText>{unit.title}</CourseText></SectionTitle>
            </div>
            <ol className="flex flex-col gap-2">
              {unit.lessons.map((lesson) => {
                const done = lessons[lesson.id] !== undefined
                const locked = !done && lesson !== next
                return (
                  <li key={lesson.id}>
                    <GameButton variant="choice" size="lg" block className="justify-between px-4 sm:text-base" disabled={locked} onClick={() => open(lesson.id)} data-testid="unit-lesson-button" data-lesson-id={lesson.id}>
                      <CourseText>{lesson.title}</CourseText>
                      <span className={cn('flex shrink-0 items-center gap-1 text-sm font-normal', MUTED)}>
                        {done
                          ? <><Check aria-hidden="true" className="size-4" /> {t('Play again')}</>
                          : <>{locked && <Lock aria-hidden="true" className="size-4" />} {t(':count new', { count: lesson.words.length })}</>}
                      </span>
                    </GameButton>
                  </li>
                )
              })}
            </ol>
          </Panel>
        ))}
      </div>
      <div className="flex flex-col gap-3">
        {met.length > 0 && <MetWords />}
        {met.length > 0 && <TrickCollection />}
        <h2 className="text-lg font-bold">{t('Try watching')}</h2>
        {WATCH_GOALS.map((goal) => <WatchGoalCard key={goal.id} goal={goal} />)}
      </div>
    </div>
  )
}

function Lanterns(): ReactElement {
  const { unitProgress } = useGame()
  const { now } = useRuntime()
  const short = new Intl.DateTimeFormat(currentLocale(), { weekday: 'narrow' })
  const long = new Intl.DateTimeFormat(currentLocale(), { weekday: 'long' })
  return (
    <div>
      <ul className="flex justify-between gap-1" data-testid="unit-week">
        {weekOfLanterns(unitProgress, now()).map(({ date, lit }) => (
          <li key={date.getDay()} className={cn('flex flex-col items-center text-xs', MUTED)} data-lit={lit}>
            <svg viewBox="0 0 28 36" aria-hidden="true" className="h-9 w-7">
              <path d="M14 0v5M9 30h10M14 30v6" stroke={lit ? '#9b3a2a' : '#c9c3b2'} strokeWidth="2" />
              <rect x="3" y="5" width="22" height="25" rx="10" fill={lit ? '#d8432e' : '#ece7da'} />
              <path d="M14 5v25M8 7q-3 11 0 21M20 7q3 11 0 21" stroke={lit ? '#ff9c86' : '#d9d2c0'} fill="none" />
            </svg>
            <span aria-hidden="true">{short.format(date)}</span>
            <span className="sr-only">{lit ? t(':day: played', { day: long.format(date) }) : long.format(date)}</span>
          </li>
        ))}
      </ul>
      <p className={cn('mt-1 text-sm', MUTED)}>{t('A lantern lights on each day you play. Missing a day costs nothing.')}</p>
    </div>
  )
}

function MetWords(): ReactElement {
  const { unitProgress: { words } } = useGame()
  const met = Object.keys(words)
  const strong = met.filter((id) => wordStrength(words[id]) === 3).length
  return (
    <Panel className="flex flex-col gap-3" data-testid="unit-words">
      <div>
        <SectionTitle>{t('Your characters and words')}</SectionTitle>
        <p className={cn('text-sm', MUTED)}>{t(':met met, :strong strong. A word becomes strong when you get it right on two different days.', { met: met.length, strong })}</p>
      </div>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-2">
        {met.map((id) => <li key={id}><MetWord id={id} strength={wordStrength(words[id])} /></li>)}
      </ul>
    </Panel>
  )
}

/** Tapping a word says it, when there is something to hear. */
function MetWord({ id, strength }: { id: string; strength: number }): ReactElement {
  const play = usePlay()
  const word = unitWord(id)
  return (
    <GameButton
      block
      className="h-full flex-col gap-0.5 px-2 py-2 font-normal disabled:cursor-default disabled:opacity-100"
      disabled={!useCanHear(id)}
      onClick={() => void play(unitSource(id))}
      data-testid="unit-word"
      data-strength={strength}
    >
      <span lang="zh-Hans" className="text-3xl font-bold">{word.zh}</span>
      <span lang="zh-Latn-pinyin" className={cn('text-sm', MUTED)}>{word.pinyin}</span>
      <span lang="en" className="text-sm">{word.en}</span>
      {word.sound && <span className="text-sm italic text-[#7a5a14]">{tRich('like “:sound”', { sound: <CourseText>{word.sound.like}</CourseText> })}</span>}
      <span role="img" aria-label={t('Strength :level of :total', { level: strength, total: 3 })} className="mt-1 flex gap-1">
        {[1, 2, 3].map((level) => <span key={level} className={cn('h-1.5 w-5 rounded-full', level <= strength ? 'bg-[#4f7a62]' : 'bg-[#dfe4df]')} />)}
      </span>
    </GameButton>
  )
}
