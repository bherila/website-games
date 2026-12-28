import { ExternalLink, Lock } from 'lucide-react'
import type { ReactElement } from 'react'

import { tRich } from '@/i18n/rich'
import { t } from '@/i18n/translate'

import { toggleCaught } from '../../domain/unitProgress'
import { UNITS, unitWord, type WatchGoal } from '../../domain/units'
import { useGame } from '../GameContext'
import { CourseText, GameButton, MUTED, Panel } from '../primitives'

/** Something real to watch once a unit is finished, with words to catch while it plays. */
export function WatchGoalCard({ goal }: { goal: WatchGoal }): ReactElement {
  const { unitProgress, updateUnitProgress } = useGame()
  const open = UNITS.some((unit) => unit.order === goal.afterUnit && unit.lessons.every((lesson) => unitProgress.lessons[lesson.id]))
  if (!open) {
    return (
      <Panel as="div" className="flex flex-col gap-1 bg-[#f7f4ec]" data-testid="watch-goal" data-goal-id={goal.id} data-open="false">
        <p lang="en" className="font-bold">{goal.title}</p>
        <p lang="en" className={`text-sm ${MUTED}`}>{goal.detail}</p>
        <p className={`flex items-center gap-1.5 text-sm font-semibold ${MUTED}`}><Lock aria-hidden="true" className="size-4" /> {t('Opens after unit :order', { order: goal.afterUnit })}</p>
      </Panel>
    )
  }
  const caught = unitProgress.caught[goal.id] ?? {}
  const count = goal.words.filter((id) => caught[id]).length
  return (
    <Panel as="div" className="flex flex-col gap-3 border-[#ead7a4] bg-[#fdf8ea]" data-testid="watch-goal" data-goal-id={goal.id} data-open="true">
      <div>
        <p className="text-lg font-bold">{tRich('Try watching: :title', { title: <CourseText>{goal.title}</CourseText> })}</p>
        <p lang="en">{goal.detail}</p>
      </div>
      {goal.words.length > 0 && (
        <>
          <div className="flex flex-wrap gap-2">
            {goal.words.map((id) => (
              <GameButton
                key={id}
                lang="zh-Hans"
                variant={caught[id] ? 'primary' : 'secondary'}
                className="text-2xl"
                aria-pressed={caught[id] === true}
                onClick={() => updateUnitProgress((progress) => toggleCaught(progress, goal.id, id))}
              >
                {unitWord(id).zh}
              </GameButton>
            ))}
          </div>
          <p className="text-sm" role="status">{count === goal.words.length ? t('You caught them all.') : t('Tap a word when you catch it. :found of :total so far.', { found: count, total: goal.words.length })}</p>
        </>
      )}
      {goal.url && (
        <a
          href={goal.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#4f7a62] px-4 font-semibold text-white outline-none hover:bg-[#476f59] focus-visible:ring-4 focus-visible:ring-[#d9a441]/60"
        >
          {t('Watch on YouTube')} <ExternalLink aria-hidden="true" className="size-4" /><span className="sr-only">{t('(opens in a new tab)')}</span>
        </a>
      )}
    </Panel>
  )
}
