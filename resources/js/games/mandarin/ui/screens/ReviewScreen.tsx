/**
 * Bounded review session (≤10) from the due list, or visibly-separate extra
 * practice. Empty / loaded / completed / backlogged states. "Another session"
 * continues into the backlog: targets already presented during this visit are
 * left out, so a continuation never repeats the session just finished (#106).
 * A scheduled visit first reads the schedule back (uploading queued answers),
 * waiting at most REFRESH_WAIT_MS, so a plan is never frozen from a due list a
 * refresh already in flight is about to replace.
 */
import { type ReactElement, useEffect, useMemo, useState } from 'react'

import { t, tn } from '@/i18n/translate'
import { cn } from '@/lib/utils'

import { summarizeOpportunity } from '../../domain/assessment'
import type { ChoiceExercise } from '../../domain/courseSchema'
import { recordOpportunity, recordReviewSessionComplete } from '../../domain/progress'
import { buildExtraPractice, buildScheduledReview, REVIEW_SESSION_LIMIT, type ReviewPlan } from '../../domain/reviewSession'
import { useGame } from '../GameContext'
import { ListeningQuestion } from '../ListeningQuestion'
import { PreviewBanner } from '../PreviewBanner'
import { Chip, Eyebrow, GameButton, MUTED, Panel, SectionTitle } from '../primitives'
import { RecallQuestion } from '../RecallQuestion'
import { useRuntime } from '../RuntimeContext'
import { useAssessment } from '../useAssessment'

/** Longest a scheduled visit waits for a fresh schedule before using the one it has. */
export const REFRESH_WAIT_MS = 3000

export function ReviewScreen({ kind }: { kind: 'scheduled' | 'extra' }): ReactElement {
  const game = useGame()
  const { audio } = useRuntime()
  const { course, progress, projection } = game
  const [seed] = useState(() => `${Date.now()}`)
  // Targets already presented in earlier sessions of this visit; changes only on "Another session".
  const [presented, setPresented] = useState<ReadonlySet<string>>(() => new Set())
  const [scheduleReady, setScheduleReady] = useState(kind !== 'scheduled')
  useEffect(() => {
    if (kind !== 'scheduled') return
    let active = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const timeout = new Promise<void>((resolve) => { timer = setTimeout(resolve, REFRESH_WAIT_MS) })
    void Promise.race([game.refreshProjection(), timeout]).then(() => {
      if (active) setScheduleReady(true)
    })
    return () => {
      active = false
      clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind])
  const plan = useMemo<ReviewPlan>(() => !scheduleReady
    ? { kind: 'scheduled', items: [], backlog: 0 }
    : kind === 'scheduled'
      ? buildScheduledReview(course, progress, (projection?.dueTargetIds ?? []).filter((id) => !presented.has(`target:${id}#listen.meaning`)), REVIEW_SESSION_LIMIT,
        game.eventContext.schemaVersion === 2 && course.recallById.size > 0 ? {
          dueCardKeys: projection?.dueCardKeys ?? (projection?.dueTargetIds ?? []).map((id) => `target:${id}#listen.meaning`),
          reviewedCardKeys: projection?.reviewedCardKeys ?? [], presentedCardKeys: presented,
        } : undefined)
      : buildExtraPractice(course, progress, seed),
  // The plan is built once per session, after the schedule is read back; later progress
  // and projection updates must not reshuffle it.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [kind, seed, presented, scheduleReady])
  const [index, setIndex] = useState(0)
  const [correctCount, setCorrectCount] = useState(0)
  const done = index >= plan.items.length
  const item = plan.items[index]
  const taughtAnything = progress.completedNodeIds.length > 0

  useEffect(() => {
    game.setBeat('idle')
    audio.ensure(plan.items.flatMap((entry) => {
      if (entry.exercise.kind === 'say_check') return [{ sourceKind: 'utterance' as const, sourceId: entry.exercise.sourceUtteranceId, variant: 'normal' as const }]
      const ref = entry.exercise.promptAudio[0]
      return ref ? [{ ...ref }, { ...ref, variant: 'slow' as const }] : []
    }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan])

  useEffect(() => {
    if (done && plan.items.length > 0 && kind === 'scheduled') {
      game.updateProgress((current) => recordReviewSessionComplete(current))
      // Read the schedule back once these answers are uploaded, so Home and the next visit see it.
      void game.refreshProjection()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done])

  const title = kind === 'scheduled' ? t('Review') : t('Extra practice')
  const state = !scheduleReady ? 'loading' : plan.items.length === 0 ? 'empty' : done ? 'completed' : plan.backlog > 0 ? 'backlogged' : 'loaded'

  return (
    <div className="flex flex-col gap-3" data-testid="review-screen" data-review-kind={kind} data-review-state={state}>
      <PreviewBanner compact />
      <Panel className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <Eyebrow>{kind === 'scheduled' ? t('Scheduled from your earlier answers') : t('Not scheduled · does not change your review plan')}</Eyebrow>
            <SectionTitle>{title}</SectionTitle>
          </div>
          <Chip tone={kind === 'scheduled' ? 'slate' : 'amber'}>{title}</Chip>
        </div>

        {state === 'loading' && (
          <p className={cn('text-sm', MUTED)} data-testid="review-loading" aria-live="polite">{t('Checking what is due…')}</p>
        )}

        {state === 'empty' && (
          <div className="flex flex-col gap-2" data-testid="review-empty">
            <p>{!taughtAnything ? t('Finish your first lesson to unlock review.') : kind === 'scheduled' ? t('Nothing is due right now. Come back after your next lesson, or do a short round of extra practice.') : t('Nothing to practise yet.')}</p>
            <div className="flex flex-wrap gap-2">
              {kind === 'scheduled' && taughtAnything && (
                <GameButton variant="primary" size="lg" onClick={() => game.navigate({ name: 'review', kind: 'extra' })}>{t('Extra practice instead')}</GameButton>
              )}
              <GameButton variant="secondary" size="lg" onClick={() => game.navigate({ name: 'home' })}>{t('Back to journey')}</GameButton>
            </div>
          </div>
        )}

        {(state === 'loaded' || state === 'backlogged') && item && (
          <>
            <div className="flex items-center justify-between gap-2">
              <p className={cn('text-xs font-semibold', MUTED)} aria-live="polite">{t(':current of :total', { current: index + 1, total: plan.items.length })}</p>
              {plan.backlog > 0 && (
                <p className={cn('text-xs', MUTED)} data-testid="review-backlog">{t(':count more due after this session (sessions stop at :limit).', { count: plan.backlog, limit: REVIEW_SESSION_LIMIT })}</p>
              )}
            </div>
            {item.exercise.kind === 'say_check' ? <RecallQuestion
              key={`${index}-${item.exercise.id}`}
              exercise={item.exercise} mode="review" sessionKind={presented.size > 0 ? 'continuation' : 'scheduled'}
              onDone={() => { audio.stop(); setIndex(index + 1) }}
            /> : <ReviewQuestion
              key={`${index}-${item.exercise.id}`}
              exercise={item.exercise}
              mode={kind === 'scheduled' ? 'review' : 'extra_practice'}
              sessionKind={kind === 'extra' ? 'extra' : presented.size > 0 ? 'continuation' : 'scheduled'}
              onDone={(correct) => {
                audio.stop()
                if (correct) setCorrectCount((count) => count + 1)
                setIndex(index + 1)
              }}
            />}
          </>
        )}

        {state === 'completed' && (
          <div className="flex flex-col gap-2" data-testid="review-complete">
            <p className="font-bold">{t('Session finished.')}</p>
            <p className={cn('text-sm', MUTED)}>{t('Listening questions answered correctly: :correct of :total.', { correct: correctCount, total: plan.items.filter((entry) => entry.exercise.kind === 'audio_choice').length })} {kind === 'scheduled' ? t('Your answers decide when each item comes back. Speaking ratings are your own assessment.') : t('Extra practice is logged but does not move any review dates.')}</p>
            {plan.backlog > 0 && <p className={cn('text-sm', MUTED)}>{tn(':count item is still due.|:count items are still due.', plan.backlog)}</p>}
            <div className="flex flex-wrap gap-2">
              {plan.backlog > 0 && <GameButton variant="primary" size="lg" onClick={() => {
                setPresented((current) => new Set([...current, ...plan.items.map((entry) => entry.cardKey)]))
                setIndex(0)
                setCorrectCount(0)
              }}>{t('Another session')}</GameButton>}
              <GameButton variant="secondary" size="lg" onClick={() => game.navigate({ name: 'home' })}>{t('Back to journey')}</GameButton>
            </div>
          </div>
        )}
      </Panel>
    </div>
  )
}

function ReviewQuestion({ exercise, mode, sessionKind, onDone }: { exercise: ChoiceExercise; mode: 'review' | 'extra_practice'; sessionKind: 'scheduled' | 'continuation' | 'extra'; onDone: (correct: boolean) => void }): ReactElement {
  const game = useGame()
  const { state, dispatch } = useAssessment(exercise, mode, { sceneId: exercise.sceneId, nodeId: exercise.nodeId }, sessionKind)
  return (
    <ListeningQuestion
      course={game.course}
      exercise={exercise}
      state={state}
      dispatch={dispatch}
      showPinyin={game.settings.pinyinAssist === 'always'}
      continueLabel={t('Next')}
      onContinue={() => {
        const outcome = summarizeOpportunity({ ...state, phase: 'resolved' })
        game.updateProgress((progress) => recordOpportunity(progress, outcome, exercise.nodeId))
        onDone(outcome.resolvedCorrect)
      }}
    />
  )
}
