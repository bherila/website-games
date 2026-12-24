/**
 * Reserved items, available only after the course. Normal speed first, no
 * subtitles before answering, help only after answering, fresh vs repeat
 * exposure tracked per item. Makes no learning or voice-transfer claim.
 */
import { type ReactElement, useEffect, useMemo, useState } from 'react'

import { t } from '@/i18n/translate'
import { cn } from '@/lib/utils'

import { assistanceLevel, firstAttempt, lastAttempt } from '../../domain/assessment'
import type { ChoiceExercise } from '../../domain/courseSchema'
import { checkpointExposureEvent } from '../../domain/events'
import { isCheckpointUnlocked, markCheckpointExposed, recordCheckpointResult } from '../../domain/progress'
import { useGame } from '../GameContext'
import { ListeningQuestion } from '../ListeningQuestion'
import { PreviewBanner } from '../PreviewBanner'
import { Chip, Eyebrow, GameButton, MUTED, Panel, SectionTitle } from '../primitives'
import { useRuntime } from '../RuntimeContext'
import { useAssessment } from '../useAssessment'

export function ListeningCheckScreen(): ReactElement {
  const game = useGame()
  const { audio } = useRuntime()
  const { course, progress } = game
  const unlocked = isCheckpointUnlocked(progress, course)
  const items = useMemo(() => [...course.checkpointById.values()], [course])
  const [started, setStarted] = useState(false)
  const [index, setIndex] = useState(0)
  const [results, setResults] = useState<CheckResult[]>([])
  const item = items[index]
  const done = started && index >= items.length
  const freshCount = useMemo(() => items.filter((entry) => !progress.checkpoint.exposedExerciseIds.includes(entry.id)).length, [items, progress.checkpoint.exposedExerciseIds])

  useEffect(() => {
    game.setBeat('idle')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (started && unlocked) audio.ensure(items.flatMap((entry) => entry.promptAudio.map((ref) => ({ ...ref }))))
  }, [audio, items, started, unlocked])

  if (!unlocked) {
    return (
      <div className="flex flex-col gap-3" data-testid="listening-check-screen" data-check-state="locked">
        <PreviewBanner compact />
        <Panel className="flex flex-col gap-3">
          <Eyebrow>{t('Listening check')}</Eyebrow>
          <SectionTitle>{t('Not yet.')}</SectionTitle>
          <p className={cn('text-sm', MUTED)}>{t('The listening check opens after the last scene. It uses :count lines you have not heard in the story, so nothing from it is shown early.', { count: items.length })}</p>
          <GameButton variant="secondary" size="lg" onClick={() => game.navigate({ name: 'home' })}>{t('Back to journey')}</GameButton>
        </Panel>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3" data-testid="listening-check-screen" data-check-state={done ? 'completed' : started ? 'running' : 'intro'}>
      <PreviewBanner compact />
      <Panel className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <Eyebrow>{t('After the story')}</Eyebrow>
            <SectionTitle>{t('Listening check')}</SectionTitle>
          </div>
          <Chip tone={freshCount === items.length ? 'jade' : freshCount === 0 ? 'neutral' : 'amber'} data-testid="fresh-chip">
            {freshCount === items.length ? t('All :count items are new to you', { count: items.length }) : freshCount === 0 ? t('Repeat · you have heard all :count before', { count: items.length }) : t(':fresh new · :repeat repeat', { fresh: freshCount, repeat: items.length - freshCount })}
          </Chip>
        </div>

        {!started && (
          <div className="flex flex-col gap-2">
            <p>{t(':count short lines, each played once at normal speed. Pick the meaning. No subtitles or hints until you answer. Replays are allowed and recorded.', { count: items.length })}</p>
            <p className={cn('text-sm', MUTED)}>{t('This checks whether you can follow these particular lines today. It is not a certificate, and it says nothing about other speakers or voices.')}</p>
            <div className="flex flex-wrap gap-2">
              <GameButton variant="primary" size="lg" onClick={() => setStarted(true)} data-testid="start-check">{t('Start')}</GameButton>
              <GameButton variant="secondary" size="lg" onClick={() => game.navigate({ name: 'home' })}>{t('Not now')}</GameButton>
            </div>
          </div>
        )}

        {started && item && !done && (
          <>
            <p className={cn('text-xs font-semibold', MUTED)} aria-live="polite">{t(':current of :total', { current: index + 1, total: items.length })}</p>
            <CheckpointQuestion
              key={item.id}
              exercise={item}
              onDone={(result) => {
                audio.stop()
                setResults((current) => [...current, result])
                setIndex(index + 1)
              }}
            />
          </>
        )}

        {done && (
          <div className="flex flex-col gap-2" data-testid="check-complete">
            <p className="font-bold">{t('Finished.')}</p>
            <dl className="grid grid-cols-2 gap-2 text-center sm:grid-cols-5">
              <Stat label={t('Answered')} value={results.length} />
              <Stat label={t('Correct')} value={results.filter((r) => r.correct === true).length} />
              <Stat label={t('Correct on first hearing')} value={results.filter((r) => r.fresh && r.firstUnaidedCorrect).length} />
              <Stat label={t('Repeat items')} value={results.filter((r) => !r.fresh).length} />
              <Stat label={t('Not scored (no audio)')} value={results.filter((r) => r.unscored).length} />
            </dl>
            <p className={cn('text-sm', MUTED)}>{t('Only first-time items count as fresh exposure, and only a correct first answer after one normal play counts as first-hearing success. Items answered without completed Mandarin audio are not scored either way.')}</p>
            <GameButton variant="secondary" size="lg" onClick={() => game.navigate({ name: 'home' })}>{t('Back to journey')}</GameButton>
          </div>
        )}
      </Panel>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number }): ReactElement {
  return (
    <div className="rounded-xl bg-[#faf7f0] p-2">
      <dt className={cn('text-xs', MUTED)}>{label}</dt>
      <dd className="text-xl font-bold">{value}</dd>
    </div>
  )
}

interface CheckResult {
  fresh: boolean
  correct: boolean | null
  unscored: boolean
  firstUnaidedCorrect: boolean
}

function CheckpointQuestion({ exercise, onDone }: { exercise: ChoiceExercise; onDone: (result: CheckResult) => void }): ReactElement {
  const game = useGame()
  const { state, dispatch } = useAssessment(exercise, 'checkpoint', { sceneId: null, nodeId: null })
  // Captured once: the exposure effect below marks the item as seen immediately.
  const [fresh] = useState(() => !game.progress.checkpoint.exposedExerciseIds.includes(exercise.id))

  useEffect(() => {
    game.updateProgress((progress) => markCheckpointExposed(progress, exercise.id))
    game.appendEvents([checkpointExposureEvent(game.eventContext, exercise.id, state.opportunityId)])
    // Exposure is recorded once when the item is first shown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exercise.id])

  return (
    <div className="flex flex-col gap-2">
      <Chip tone={fresh ? 'jade' : 'neutral'} className="self-start" data-testid="exposure-chip">{fresh ? t('First time you hear this line') : t('You have heard this line before')}</Chip>
      <ListeningQuestion
        course={game.course}
        exercise={exercise}
        state={state}
        dispatch={dispatch}
        strict
        showPinyin={false}
        continueLabel={t('Next')}
        onContinue={() => {
          const attempt = lastAttempt(state)
          const first = firstAttempt(state)
          const level = assistanceLevel(state)
          const unscored = level === 'unscored'
          // No completed Mandarin audio: the answer is not evidence either way.
          const correct = unscored ? null : (attempt?.correct ?? null)
          game.updateProgress((progress) => recordCheckpointResult(progress, {
            exerciseId: exercise.id,
            fresh,
            correct,
            assistance: level,
            replays: Math.max(0, state.normalPlayCount - 1),
          }))
          onDone({ fresh, correct, unscored, firstUnaidedCorrect: !unscored && first?.correct === true && first.assistance === 'unaided' })
        }}
      />
    </div>
  )
}
