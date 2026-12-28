import { type ReactElement, useCallback, useMemo, useRef, useState } from 'react'

import { t } from '@/i18n/translate'

import { recordDaily, retryChallenges } from '../_shared/DailyChallenge'
import { learning } from '../_shared/learning'
import { TapHint } from '../_shared/TapHint'
import { PortraitGameShell } from '../PortraitGameShell'
import { BlockBlasterScene } from './BlockBlasterScene'
import { loadBlockRun, useBlockCheckpoint, withExtraBall } from './deviceRun'
import { GameHud } from './GameHud'
import { GameOverOverlay } from './GameOverOverlay'
import { latestProgress, loadProgress, recordWin, saveProgress } from './gameProgress'
import { type GameStatus, type HintScreenPosition, type SavedProgress, starsForAttempt } from './gameTypes'
import { LevelCompleteOverlay } from './LevelCompleteOverlay'
import { LEVELS } from './levels/levels'
import type { LevelDef } from './levels/levelTypes'
import { LevelSelect } from './LevelSelect'

// Keep the five-column menu and playfield wide enough on short landscape phones.
const PHONE_WIDTH = '[@media(max-height:500px)]:max-w-lg!'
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
  const [saveFailed, setSaveFailed] = useState(false)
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

  const [extraBall, setExtraBall] = useState(false)
  const level = useMemo(() => {
    if (attempt === 0 && resume) return resume.level
    const played = LEVELS.find((candidate) => candidate.id === levelId) ?? null

    return played && extraBall ? withExtraBall(played) : played
  }, [attempt, extraBall, levelId, resume])

  const startLevel = useCallback((id: number): void => {
    const target = LEVELS.find((candidate) => candidate.id === id)
    if (!target) {
      return
    }

    learning.breakThen((boosted) => {
      const { balls } = boosted ? withExtraBall(target) : target
      setGraphicsUnavailable(false)
      endedRef.current = false
      ballsRemainingRef.current = balls
      setExtraBall(boosted)
      setBlocksCleared(0)
      setLevelId(id)
      setBallsRemaining(balls)
      setStatus('playing')
      setHintVisible(Boolean(target.hint))
      setHintPosition(null)
      setAttempt((current) => current + 1)
    }, t('1 extra ball'))
  }, [])

  const handleSelectLevel = useCallback((id: number): void => {
    startLevel(id)
  }, [startLevel])

  const handleRetry = useCallback((): void => {
    if (levelId !== null) {
      startLevel(levelId)
    }
  }, [levelId, startLevel])

  const handleGoToSelect = useCallback((): void => {
    setStatus('select')
    setLevelId(null)
  }, [])

  const handleNext = useCallback((): void => {
    if (levelId !== null) {
      startLevel(levelId + 1)
    }
  }, [levelId, startLevel])

  const handleShotFired = useCallback((): void => {
    ballsRemainingRef.current = Math.max(0, ballsRemainingRef.current - 1)
    setBallsRemaining(ballsRemainingRef.current)
    setHintVisible(false)
  }, [])

  const persist = useCallback((value: SavedProgress): void => {
    const saved = saveProgress(value)
    if (saved) retryChallenges('block-blaster')
    setSaveFailed(!saved)
    setProgress(value)
  }, [])

  const handleWin = useCallback((): void => {
    if (level === null || endedRef.current) {
      return
    }

    endedRef.current = true
    learning.attemptEnded()
    const stars = starsForAttempt(level, ballsRemainingRef.current)
    setLastWinStars(stars)
    setStatus('won')
    const previous = latestProgress(saveFailed ? progress : undefined)
    persist(recordWin(previous, level.id, stars))
    recordDaily('block-blaster', level.id, stars, previous.unlockedLevel)
  }, [level, persist, progress, saveFailed])

  const handleLose = useCallback((): void => {
    if (endedRef.current) {
      return
    }

    endedRef.current = true
    learning.attemptEnded()
    setStatus('lost')
  }, [])

  const saveWarning = saveFailed ? (
    <div className="mx-2 flex max-w-96 shrink-0 items-center gap-2 self-center rounded-xl bg-amber-50 px-3 py-1 text-sm font-semibold text-amber-950 shadow-md">
      <span role="alert">{t('Progress not saved. Keep this tab open.')}</span>
      <button
        className="min-h-11 shrink-0 rounded-lg bg-amber-900 px-3 text-white"
        onClick={() => persist(latestProgress(progress))}
        type="button"
      >
        {t('Retry save')}
      </button>
    </div>
  ) : null

  if (status === 'select' || level === null) {
    return (
      <PortraitGameShell contentClassName={PHONE_WIDTH} className={`${GAME_VIEWPORT} pb-[env(safe-area-inset-bottom)]`}>
        {saveWarning}
        <LevelSelect levels={LEVELS} progress={progress} onSelectLevel={handleSelectLevel} />
      </PortraitGameShell>
    )
  }

  return (
    <PortraitGameShell contentClassName={PHONE_WIDTH} className={`${GAME_VIEWPORT} bg-slate-950`}>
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

        {status === 'playing' && !graphicsUnavailable && <GameHud ballsRemaining={ballsRemaining} blocksCleared={blocksCleared} level={level} onLevelSelect={handleGoToSelect} onRetry={handleRetry} />}

        <TapHint position={!graphicsUnavailable && hintVisible ? hintPosition : null} />

        {status === 'won' && (
          <LevelCompleteOverlay
            isFinalLevel={level.id >= LEVELS.length}
            saveWarning={saveWarning}
            stars={lastWinStars}
            onLevelSelect={handleGoToSelect}
            onNext={handleNext}
            onReplay={handleRetry}
          />
        )}

        {status === 'lost' && (
          <GameOverOverlay onLevelSelect={handleGoToSelect} onReplay={handleRetry} />
        )}
      </section>
    </PortraitGameShell>
  )
}
