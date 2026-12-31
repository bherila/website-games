import type { ReactElement } from 'react'

import { tRich } from '@/i18n/rich'
import { t } from '@/i18n/translate'
import { cn } from '@/lib/utils'

import { type SoundAlike, UNIT_LESSONS, unitLine } from '../../domain/units'
import { useGame } from '../GameContext'
import { CourseText, MUTED, Panel, SectionTitle } from '../primitives'
import { HearButton } from './HearButton'

export function SoundsLike({ sound }: { sound: SoundAlike }): ReactElement {
  return <>{tRich('Sounds a little like “:sound”', { sound: <CourseText>{sound.like}</CourseText> })}</>
}

/** English that sounds close to a word, with the picture that leads back to its meaning. */
export function SoundTrick({ sound }: { sound: SoundAlike }): ReactElement {
  return (
    <div className="rounded-xl border border-[#ead7a4] bg-[#fdf8ea] px-3 py-2 text-center text-[15px]" data-testid="unit-sound-trick">
      <p className="font-bold"><SoundsLike sound={sound} /></p>
      <p lang="en">{sound.trick}</p>
    </div>
  )
}

/** Extra words and phrases, each with the meaning beside its sound-alike so that the two are not mixed up. */
export function TrickList({ ids }: { ids: readonly string[] }): ReactElement {
  return (
    <ul className="flex flex-col gap-2">
      {ids.map((id) => {
        const { zh, pinyin, en, sound, note } = unitLine(id)
        return (
          <li key={id} className="flex items-center gap-3 rounded-xl border border-[#ead7a4] bg-[#fdf8ea] px-3 py-2" data-testid="unit-trick">
            <div className="min-w-0 flex-1">
              <p>
                <span lang="zh-Hans" className="text-2xl font-bold">{zh}</span>{' '}
                <span lang="zh-Latn-pinyin" className={MUTED}>{pinyin}</span>{' '}
                <span lang="en" className="font-bold">{en}</span>
              </p>
              {sound && <p className="text-[15px] font-semibold"><SoundsLike sound={sound} /></p>}
              {sound && <p lang="en" className="text-[15px]">{sound.trick}</p>}
              {note && <p lang="en" className={cn('text-sm', MUTED)}>{note}</p>}
            </div>
            <HearButton sourceId={id} />
          </li>
        )
      })}
    </ul>
  )
}

/** The extras of a finished lesson. */
export function unlockedTricks(lessons: Readonly<Record<string, unknown>>): string[] {
  return UNIT_LESSONS.flatMap((lesson) => lessons[lesson.id] ? lesson.tricks : [])
}

/** Every extra collected so far, and how many are still to come. */
export function TrickCollection(): ReactElement {
  const { unitProgress: { lessons } } = useGame()
  const total = UNIT_LESSONS.reduce((sum, lesson) => sum + lesson.tricks.length, 0)
  const ids = unlockedTricks(lessons)
  return (
    <Panel className="flex flex-col gap-3" data-testid="unit-tricks">
      <div>
        <SectionTitle>{t('Your sound-alikes')}</SectionTitle>
        <p className={cn('text-sm', MUTED)}>{t(':found of :total collected. Each lesson adds more. English can only get close, and it can’t show the tone.', { found: ids.length, total })}</p>
      </div>
      {ids.length > 0 && (
        <details>
          <summary className="min-h-11 cursor-pointer py-2.5 font-semibold">{t('Show them all')}</summary>
          <TrickList ids={ids} />
        </details>
      )}
    </Panel>
  )
}
