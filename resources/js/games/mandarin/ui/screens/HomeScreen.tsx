import { BookOpen, Headphones, Play, RefreshCw, Settings as SettingsIcon } from 'lucide-react'
import { type ReactElement, useEffect } from 'react'

import { tRich } from '@/i18n/rich'
import { t } from '@/i18n/translate'
import { cn } from '@/lib/utils'

import { isCheckpointUnlocked, nodeStatus } from '../../domain/progress'
import { useGame } from '../GameContext'
import { JourneyMap } from '../JourneyMap'
import { PreviewBanner } from '../PreviewBanner'
import { Chip, CourseText, Eyebrow, GameButton, MUTED, Panel, SectionTitle } from '../primitives'
import { useRuntime } from '../RuntimeContext'
import { saveStateLabel } from '../SaveStatusChip'

export function HomeScreen(): ReactElement {
  const game = useGame()
  const { course, progress, projection, bootstrap } = game
  const currentNode = course.nodeById.get(progress.currentNodeId)
  const currentScene = currentNode ? course.sceneForNode(currentNode.id) : course.scenes[0]!
  const currentStatus = nodeStatus(progress, course, progress.currentNodeId)
  const allDone = course.nodes.every((node) => progress.completedNodeIds.includes(node.id))
  const due = game.eventContext.schemaVersion === 2 && course.recallById.size > 0
    ? (projection?.dueCardKeys ?? (projection?.dueTargetIds ?? []).map((id) => `target:${id}#listen.meaning`)).filter((key) => key.startsWith('target:') || [...course.recallById.values()].some((item) => key === `utterance:${item.assesses.id}#form.recall`)).length
    : projection?.dueTargetIds.length ?? 0
  const checkpointOpen = isCheckpointUnlocked(progress, course)
  const { scenario } = useRuntime()
  const mock = scenario !== null
  const account = saveStateLabel(game.saveState, mock)

  // Returning from a lesson or review: read the schedule back so the due count is current (#106).
  useEffect(() => {
    void game.refreshProjection()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function openCurrent(): void {
    if (!currentNode) return
    game.navigate(currentStatus === 'introduced' ? { name: 'lesson', nodeId: currentNode.id } : { name: 'teaching', nodeId: currentNode.id })
  }

  return (
    <div className="flex flex-col gap-3" data-testid="home-screen">
      <PreviewBanner />
      <Panel className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <Eyebrow>{t('The Seven-School Supper')}</Eyebrow>
            <SectionTitle>{allDone ? t('You made it to the supper.') : tRich('Scene :order: :title', { order: currentScene.order, title: <CourseText>{currentScene.title}</CourseText> })}</SectionTitle>
            <p className={cn('text-sm', MUTED)}>{allDone ? t('Every scene is complete. Review, practice, or take the listening check.') : tRich('Next: :lesson', { lesson: <CourseText>{currentNode?.title ?? ''}. {currentScene.objective}</CourseText> })}</p>
          </div>
          <Chip tone={account.tone}>{mock ? <span lang="en">{bootstrap.account.signedIn ? 'Mock account' : 'Preview'}</span> : bootstrap.account.signedIn ? t('Signed in') : t('Guest')}</Chip>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <GameButton variant="primary" size="lg" onClick={openCurrent} disabled={allDone && !currentNode} data-testid="continue-button">
            <Play aria-hidden="true" className="size-5" />
            {progress.completedNodeIds.length > 0 || currentStatus === 'introduced' ? t('Continue') : t('Start')}
          </GameButton>
          <GameButton variant="secondary" size="lg" onClick={() => game.navigate({ name: 'review', kind: 'scheduled' })} data-testid="review-button">
            <RefreshCw aria-hidden="true" className="size-5" />
            {due > 0 ? t('Review (:count due)', { count: due }) : t('Review')}
          </GameButton>
          <GameButton variant="secondary" size="lg" onClick={() => game.navigate({ name: 'review', kind: 'extra' })} data-testid="practice-button">
            <BookOpen aria-hidden="true" className="size-5" />
            {t('Practice')}
          </GameButton>
          <GameButton variant="secondary" size="lg" onClick={() => game.navigate({ name: 'checkpoint' })} disabled={!checkpointOpen} data-testid="listening-check-button" title={checkpointOpen ? undefined : t('Unlocks after the last scene')}>
            <Headphones aria-hidden="true" className="size-5" />
            {checkpointOpen ? t('Listening check') : t('Listening check (locked)')}
          </GameButton>
        </div>
        {!mock && !bootstrap.account.signedIn && (
          <p className={cn('text-sm', MUTED)} data-testid="guest-notice">
            {tRich('You can play as a guest. :signIn to save progress across devices.', { signIn: <a className="font-semibold underline decoration-dotted underline-offset-2" href="/login">{t('Sign in')}</a> })}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className={cn('text-xs', MUTED)}>{account.label}</p>
          <GameButton variant="quiet" onClick={() => game.navigate({ name: 'settings' })}>
            <SettingsIcon aria-hidden="true" className="size-4" /> {t('Settings')}
          </GameButton>
        </div>
      </Panel>
      <details className="rounded-xl border border-[#e2dccd] bg-white/80 p-3"><summary className="cursor-pointer font-bold">{t('The story so far · meet the friends')}</summary><p lang="en" className="mt-2 text-sm">{course.course.synopsis}</p><ul lang="en" className="mt-2 space-y-2 text-sm">{course.course.roles.map((role) => <li key={role.id}><strong>{role.name}</strong> — {role.description}</li>)}</ul></details>
      <section aria-labelledby="journey-heading" className="flex flex-col gap-2">
        <h2 id="journey-heading" className="text-base font-bold">{t('Journey')}</h2>
        <JourneyMap
          course={course}
          progress={progress}
          onOpenNode={(nodeId) => {
            const status = nodeStatus(progress, course, nodeId)
            game.navigate(status === 'introduced' ? { name: 'lesson', nodeId } : { name: 'teaching', nodeId })
          }}
        />
      </section>
    </div>
  )
}
