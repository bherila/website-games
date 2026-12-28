import { type ReactElement, useCallback, useMemo, useRef, useState } from 'react'

import { t } from '@/i18n/translate'

import { recordDaily } from '../_shared/DailyChallenge'
import { useLearningBreak } from '../_shared/learning/useLearningBreak'
import { TapHint } from '../_shared/TapHint'
import { PortraitGameShell } from '../PortraitGameShell'
import { BlockBlasterScene } from './BlockBlasterScene'
import { loadBlockRun, useBlockCheckpoint } from './deviceRun'
import { GameHud } from './GameHud'
import { GameOverOverlay } from './GameOverOverlay'
import { loadProgress, recordWin, saveProgress } from './gameProgress'
import { computeStars, type GameStatus, type HintScreenPosition, type SavedProgress } from './gameTypes'
import { LevelCompleteOverlay } from './LevelCompleteOverlay'
import { LEVELS } from './levels/levels'
import type { LevelDef } from './levels/levelTypes'
import { LevelSelect } from './LevelSelect'

// The camera, tutorial marker and taps all use the same inset playfield.
const GAME_VIEWPORT = 'fixed inset-x-0 top-0 pt-[env(safe-area-inset-top)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]'

/**
 * Dev jump: `?level=N` starts directly in level N (read once, at mount) without touching
 * persisted unlock progress — allowed in production per docs/games/block-blaster.md criteria H.
 */
function resolveDevJumpLevel(): LevelDef | null {
  if (typeof window === 'undefined') {
    return null
  }

  const raw = new URLSearchParams(window.location.search).get('level')
  if (raw === null) {
    return null
  }

  const parsed = Number.parseInt(raw, 10)
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > LEVELS.length) {
    return null
  }

  return LEVELS.find((candidate) => candidate.id === parsed) ?? null
}

export function BlockBlasterGame(): ReactElement {
  const devJumpLevel = useMemo(() => resolveDevJumpLevel(), [])

  const [progress, setProgress] = useState<SavedProgress>(() => loadProgress())
  const [resume] = useState(() => devJumpLevel ? null : loadBlockRun(progress.unlockedLevel))
  const initial = devJumpLevel ?? resume?.level
  const budget = (initial?.balls ?? 0) - (resume?.state.shots ?? 0)
  const [status, setStatus] = useState<GameStatus>(initial ? 'playing' : 'select')
  const checkpointRef = useBlockCheckpoint(status === 'playing', !devJumpLevel)
  const [levelId, setLevelId] = useState<number | null>(initial?.id ?? null)
  const [ballsRemaining, setBallsRemaining] = useState(budget)
  const [attempt, setAttempt] = useState(devJumpLevel ? 1 : 0)
  const [graphicsUnavailable, setGraphicsUnavailable] = useState(false)
  const [hintVisible, setHintVisible] = useState(Boolean(devJumpLevel?.hint))
  const [hintPosition, setHintPosition] = useState<HintScreenPosition | null>(null)
  const [blocksCleared, setBlocksCleared] = useState(resume?.state.blocks.filter((block) => !block).length ?? 0)
  const [lastWinStars, setLastWinStars] = useState<1 | 2 | 3>(1)

  // Synchronous mirrors: scene callbacks arrive from native listeners/rAF, where React state can
  // lag a frame. The ended latch keeps a late onWin from overwriting a shown Game Over (and vice
  // versa); the ball mirror keeps star computation exact on same-frame win+shot interleavings.
  const endedRef = useRef(false)
  const ballsRemainingRef = useRef(budget)

  const level = attempt === 0 && resume ? resume.level : LEVELS.find((candidate) => candidate.id === levelId) ?? null

  const { attemptEnded, beforeStart, layer: learningLayer } = useLearningBreak()

  const startLevel = useCallback((id: number): void => {
    const target = LEVELS.find((candidate) => candidate.id === id)
    if (!target) {
      return
    }

    setGraphicsUnavailable(false)
    endedRef.current = false
    ballsRemainingRef.current = target.balls
    setBlocksCleared(0)
    setLevelId(id)
    setBallsRemaining(target.balls)
    setStatus('playing')
    setHintVisible(Boolean(target.hint))
    setHintPosition(null)
    setAttempt((current) => current + 1)
  }, [])

  const handleSelectLevel = useCallback((id: number): void => {
    // The level being left must not be won or lost behind the cards.
    endedRef.current = true
    beforeStart(() => startLevel(id), id === levelId ? t('Try again') : t('Play level :level', { level: id }))
  }, [beforeStart, levelId, startLevel])

  const handleRetry = useCallback((): void => {
    if (levelId !== null) {
      handleSelectLevel(levelId)
    }
  }, [handleSelectLevel, levelId])

  const handleGoToSelect = useCallback((): void => {
    setStatus('select')
    setLevelId(null)
  }, [])

  const handleNext = useCallback((): void => {
    if (levelId !== null) {
      handleSelectLevel(levelId + 1)
    }
  }, [handleSelectLevel, levelId])

  const handleShotFired = useCallback((): void => {
    ballsRemainingRef.current = Math.max(0, ballsRemainingRef.current - 1)
    setBallsRemaining(ballsRemainingRef.current)
    setHintVisible(false)
  }, [])

  const handleWin = useCallback((): void => {
    if (level === null || endedRef.current) {
      return
    }

    endedRef.current = true
    attemptEnded()
    const stars = computeStars(ballsRemainingRef.current, level.starThresholds)
    setLastWinStars(stars)
    setStatus('won')
    const previous = loadProgress()
    recordDaily('block-blaster', level.id, stars, previous.unlockedLevel)
    const next = recordWin(previous, level.id, stars)
    saveProgress(next)
    setProgress(next)
  }, [attemptEnded, level])

  const handleLose = useCallback((): void => {
    if (endedRef.current) {
      return
    }

    endedRef.current = true
    attemptEnded()
    setStatus('lost')
  }, [attemptEnded])

  if (status === 'select' || level === null) {
    return (
      <PortraitGameShell className={`${GAME_VIEWPORT} pb-[env(safe-area-inset-bottom)]`}>
        <LevelSelect levels={LEVELS} progress={progress} onSelectLevel={handleSelectLevel} />
        {learningLayer}
      </PortraitGameShell>
    )
  }

  return (
    <PortraitGameShell className={`${GAME_VIEWPORT} bg-slate-950`}>
      <section className="relative min-h-0 flex-1 @container">
        <BlockBlasterScene
          key={`${level.id}-${attempt}`}
          resume={attempt === 0 ? resume?.state : undefined}
          checkpoint={checkpointRef}
          ballsRemaining={ballsRemaining}
          hintVisible={hintVisible}
          level={level}
          status={status === 'won' || status === 'lost' ? status : 'playing'}
          onBlocksCleared={setBlocksCleared}
          onGraphicsUnavailable={setGraphicsUnavailable}
          onReturnToMenu={handleGoToSelect}
          onHintPosition={setHintPosition}
          onLose={handleLose}
          onShotFired={handleShotFired}
          onWin={handleWin}
        />

        {!graphicsUnavailable && <GameHud ballsRemaining={ballsRemaining} blocksCleared={blocksCleared} level={level} onLevelSelect={handleGoToSelect} onRetry={handleRetry} />}

        <TapHint position={!graphicsUnavailable && hintVisible ? hintPosition : null} />

        {status === 'won' && (
          <LevelCompleteOverlay
            isFinalLevel={level.id >= LEVELS.length}
            stars={lastWinStars}
            onNext={handleNext}
            onReplay={handleRetry}
          />
        )}

        {status === 'lost' && (
          <GameOverOverlay onLevelSelect={handleGoToSelect} onReplay={handleRetry} />
        )}

        {learningLayer}
      </section>
    </PortraitGameShell>
  )
}
