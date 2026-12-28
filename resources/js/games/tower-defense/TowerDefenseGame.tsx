import { FastForward, Grid3x3, Pause, Play, SkipForward } from 'lucide-react'
import { type ReactElement, useCallback, useEffect, useRef, useState } from 'react'

import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { msg, t } from '@/i18n/translate'

import { createMuteStorage } from '../_shared/audio/muteStorage'
import { SoundBottomControlButton } from '../_shared/audio/SoundToggle'
import { FullscreenBottomControlButton } from '../_shared/FullscreenButton'
import { BottomControlButton, GAME_TOOLBAR_PADDING_CLASS, GameBottomToolbar } from '../_shared/GameControlPrimitives'
import { learning } from '../_shared/learning'
import { LevelSelectGrid } from '../_shared/LevelSelectGrid'
import { recordWeekly } from '../_shared/WeeklyChallenge'
import { PortraitGameShell } from '../PortraitGameShell'
import { createSfxEngine, type SfxName } from './audio/sfx'
import { recordResult, retryResultsOnReconnect } from './balance'
import { campaignRoster, challenge, equip, EXCLUDED, INTRODUCED, modeOf, type PlayMode } from './campaign'
import { ELEMENT_IDS, ELEMENTS } from './catalog'
import { describeConditions } from './conditions'
import {
  buildHudSnapshot,
  buyHeroUpgrade,
  callNextWave,
  cancelPlan,
  computeStars,
  createGameState,
  moveHero,
  orderBuild,
  orderUpgrade,
  pickElement,
  placementProblem,
  sellBuilding,
  setHeroInput,
  toggleAirPriority,
} from './gameEngine'
import { bank, finish, loadProgress, paidTiers, purchase, saveProgress, score } from './gameProgress'
import type { ElementId, GameState, HeroUpgrade, HudSnapshot, TowerId } from './gameTypes'
import { levelById, LEVELS, TOTAL_LEVELS } from './levels'
import { clearRun, discardInvalidBrowserRun, loadRun, saveRun } from './runProgress'
import { restoreRun, savedLevel } from './runSnapshot'
import type { BoardOverlay } from './scene/buildingView'
import { type BoardPointer, TowerDefenseScene } from './TowerDefenseScene'
import { BuildTray } from './ui/BuildTray'
import { CampaignTools, DailyPreview, modeName, personalBest, restriction, TowerCollection, towerName } from './ui/Campaign'
import { GameHud } from './ui/GameHud'
import { GameIcon } from './ui/GameIcon'
import { GraphicsUnavailable } from './ui/GraphicsUnavailable'
import { ElementPickOverlay, LostOverlay, PauseOverlay, TutorialOverlay, WonOverlay } from './ui/Overlays'
import { BuildingPanel, HeroPanel, TowerPreview } from './ui/Panels'

// Pin both screens to the dynamic viewport. The page behind them can be taller
// when Safari shows its address bar. Keep the notch outside every child, including dialogs.
const GAME_VIEWPORT = 'fixed inset-x-0 top-0 touch-manipulation select-none pt-[env(safe-area-inset-top)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] [-webkit-touch-callout:none]'

/** What a boost adds: about a third of what a level starts with. */
const EXTRA_GOLD = 40
const TUTORIAL_STORAGE_KEY = 'bwh.tower-defense.tutorial.v1'
const MUTED_STORAGE_KEY = 'bwh.tower-defense.muted.v1'
const mute = createMuteStorage(MUTED_STORAGE_KEY, 'flag')

type Phase = 'select' | 'playing' | 'paused' | 'won' | 'lost'

const PLACEMENT_MESSAGE = {
  terrain: msg('You can’t build there.'),
  occupied: msg('That spot is taken.'),
  gold: msg('Not enough gold. Collect more coins!'),
  locked: msg('That tower is locked.'),
} as const

function tutorialSeen(): boolean {
  try {
    return window.localStorage.getItem(TUTORIAL_STORAGE_KEY) === 'seen'
  } catch {
    return false
  }
}

const SHORTCUT_TARGETS = 'button, a[href], input, select, textarea, summary, [role="button"], [role="link"], [role="textbox"], [contenteditable]:not([contenteditable="false"])'

export function TowerDefenseGame(): ReactElement {
  useEffect(retryResultsOnReconnect, [])
  const [progress, setProgress] = useState(loadProgress)
  const [recovery, setRecovery] = useState(loadRun)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [hard, setHard] = useState(false)
  const [endless, setEndless] = useState(false)
  const [pendingLevel, setPendingLevel] = useState<{ id: number; day?: number } | null>(null)
  const [deposit, setDeposit] = useState(0)
  const [newTower, setNewTower] = useState<ElementId | null>(null)
  const [phase, setPhase] = useState<Phase>('select')
  const [game, setGame] = useState<GameState | null>(null)
  const [retainedRun, setRetainedRun] = useState<GameState | null>(null)
  const [hud, setHud] = useState<HudSnapshot | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [graphicsReady, setGraphicsReady] = useState(false)
  const [graphicsFailed, setGraphicsFailed] = useState(false)
  const graphicsReadyRef = useRef(false)
  const playRef = useRef<HTMLDivElement | null>(null)
  const selectRef = useRef<HTMLDivElement | null>(null)
  const [speed, setSpeed] = useState(1)
  const [tool, setToolState] = useState<TowerId | null>(null)
  const [selectedId, setSelectedIdState] = useState<number | null>(null)
  const [heroOpen, setHeroOpenState] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [showTutorial, setShowTutorial] = useState(false)
  const [earned, setEarned] = useState<1 | 2 | 3>(1)
  const [muted, setMuted] = useState(mute.load)
  const [sfx] = useState(() => createSfxEngine(mute.load()))

  // The scene reads this every frame, so hovering never has to re-render React.
  const overlayRef = useRef<BoardOverlay>({ tool: null, hover: null, selectedId: null, heroSelected: false })
  const [previewAbove, setPreviewAbove] = useState(false)
  const previewRef = useRef<string | null>(null)
  const paintedCellRef = useRef<string | null>(null)
  const noticeTimerRef = useRef<number | undefined>(undefined)
  const heldKeysRef = useRef(new Set<string>())
  const activeRunRef = useRef<GameState | null>(null)
  const checkpointTimerRef = useRef<number | undefined>(undefined)
  const savedWaveRef = useRef(0)
  const replacementOriginRef = useRef<HTMLElement | null>(null)
  const keepRunRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => () => {
    sfx.dispose()
    window.clearTimeout(noticeTimerRef.current)
  }, [sfx])

  const playSfx = useCallback((name: SfxName, intensity?: number): void => sfx.play(name, intensity), [sfx])

  const flash = useCallback((message: string): void => {
    setNotice(message)
    window.clearTimeout(noticeTimerRef.current)
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 2200)
  }, [])

  const setTool = useCallback((next: TowerId | null): void => {
    previewRef.current = null
    paintedCellRef.current = null
    overlayRef.current.tool = next
    overlayRef.current.hover = null
    setPreviewAbove(false)
    setToolState(next)
  }, [])
  const setSelectedId = useCallback((next: number | null): void => {
    overlayRef.current.selectedId = next
    setSelectedIdState(next)
  }, [])
  const setHeroOpen = useCallback((next: boolean): void => {
    overlayRef.current.heroSelected = next
    setHeroOpenState(next)
  }, [])

  const clearSelections = useCallback((): void => {
    setTool(null)
    setSelectedId(null)
    setHeroOpen(false)
  }, [setHeroOpen, setSelectedId, setTool])

  const checkpoint = useCallback((): void => {
    const current = activeRunRef.current
    if (!current || current.status !== 'playing') return
    const result = saveRun(current)
    if (result.ok) {
      setRecovery({ snapshot: result.snapshot, problem: null })
      setSaveError(null)
    } else {
      setSaveError(result.reason === 'conflict'
        ? t('Another tab or device changed this run. Reload before saving.')
        : t('Your latest changes could not be saved. The previous saved run is unchanged.'))
    }
  }, [])

  const resetPhysicalInput = useCallback((): void => {
    heldKeysRef.current.clear()
    paintedCellRef.current = null
    overlayRef.current.hover = null
    if (activeRunRef.current) setHeroInput(activeRunRef.current, 0, 0)
  }, [])

  const handleGraphicsAvailable = useCallback((state: GameState, available: boolean): void => {
    if (activeRunRef.current !== state) return
    graphicsReadyRef.current = available
    setGraphicsReady(available)
    setGraphicsFailed(!available)
    if (!available) {
      resetPhysicalInput()
      clearSelections()
      setPhase('paused')
      window.clearTimeout(checkpointTimerRef.current)
      checkpoint()
    }
  }, [checkpoint, clearSelections, resetPhysicalInput])

  const retryGraphics = useCallback((): void => {
    graphicsReadyRef.current = false
    setGraphicsReady(false)
    resetPhysicalInput()
    setPhase('paused')
    setAttempt((value) => value + 1)
  }, [resetPhysicalInput])

  const scheduleCheckpoint = useCallback((): void => {
    window.clearTimeout(checkpointTimerRef.current)
    checkpointTimerRef.current = window.setTimeout(checkpoint, 750)
  }, [checkpoint])

  const startLevel = useCallback((id: number, mode: PlayMode = endless ? 'endless' : 'campaign', day?: number): void => learning.breakThen((boosted) => {
    const difficult = mode === 'campaign' && hard
    if (mode === 'endless' && !progress.stars[id] && !(game?.endless && game.level.id === id)) return false
    if (difficult && !progress.stars[id] && !(game?.level.hard && game.level.id === id)) return false
    const level = levelById(id, difficult)
    if (!level) {
      return false
    }
    sfx.unlock()
    const next = createGameState(level)
    if (mode === 'daily' && day !== undefined) {
      next.daily = day
      next.roster = [...challenge(day).roster]
    } else {
      next.roster = campaignRoster(id, progress.unlockedLevel)
      if (mode === 'endless') next.endless = true
      equip(next, paidTiers(progress), progress.ledger?.choices)
      if (boosted) next.gold += EXTRA_GOLD
    }
    const result = saveRun(next)
    if (!result.ok && (retainedRun || recovery.snapshot || recovery.problem === 'invalid')) {
      setSaveError(t('The new run could not be saved. Your previous saved run is unchanged.'))
      return false
    }
    if (result.ok) {
      discardInvalidBrowserRun()
      setRecovery({ snapshot: result.snapshot, problem: null })
      setSaveError(null)
    } else {
      setSaveError(t('Saving is unavailable. You can play, but this run may be lost when you leave.'))
    }
    graphicsReadyRef.current = false
    setGraphicsReady(false)
    setGraphicsFailed(false)
    setRetainedRun(null)
    activeRunRef.current = next
    savedWaveRef.current = next.waveNumber
    window.clearTimeout(checkpointTimerRef.current)
    clearSelections()
    setHard(Boolean(next.level.hard))
    setEndless(Boolean(next.endless))
    setGame(next)
    setHud(buildHudSnapshot(next))
    setPhase('playing')
    setSpeed(1)
    setNotice(null)
    setAttempt((value) => value + 1)
    setShowTutorial(!tutorialSeen())
    setPendingLevel(null)
    return true
  // Everyone plays the daily challenge with the same gold.
  }, mode === 'daily' ? undefined : t(':count extra gold', { count: EXTRA_GOLD })), [clearSelections, endless, game, hard, progress, recovery.problem, recovery.snapshot, retainedRun, sfx])

  const replacing = Boolean(retainedRun || recovery.snapshot || recovery.problem === 'invalid')
  const requestLevel = useCallback((id: number, day?: number): void => {
    if (replacing || day !== undefined || EXCLUDED[id]) {
      replacementOriginRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      setPendingLevel(day === undefined ? { id } : { id, day })
    } else startLevel(id)
  }, [replacing, startLevel])

  const resumeRun = useCallback((): void => {
    const current = loadRun()
    setRecovery(current)
    const next = retainedRun ?? (current.snapshot ? restoreRun(current.snapshot) : null)
    if (!next) return
    // Physical keys are not held after a reload. Queued movement/jobs still resume.
    setHeroInput(next, 0, 0)
    graphicsReadyRef.current = false
    setGraphicsReady(false)
    setGraphicsFailed(false)
    setRetainedRun(null)
    activeRunRef.current = next
    savedWaveRef.current = next.waveNumber
    clearSelections()
    setHard(Boolean(next.level.hard))
    setEndless(Boolean(next.endless))
    setGame(next)
    setHud(buildHudSnapshot(next))
    setPhase('paused')
    setSpeed(1)
    setShowTutorial(false)
    if (!retainedRun) setSaveError(null)
    setAttempt((value) => value + 1)
  }, [clearSelections, retainedRun])

  const finishTutorial = useCallback((): void => {
    sfx.unlock()
    setShowTutorial(false)
    try {
      window.localStorage.setItem(TUTORIAL_STORAGE_KEY, 'seen')
    } catch {
      // Private browsing can decline this preference without blocking play.
    }
  }, [sfx])

  const toSelect = useCallback((): void => {
    graphicsReadyRef.current = false
    resetPhysicalInput()
    const current = activeRunRef.current
    // Keep the live run even if this checkpoint or a later checkpoint cannot be written.
    setRetainedRun(current?.status === 'playing' ? current : null)
    checkpoint()
    activeRunRef.current = null
    window.clearTimeout(checkpointTimerRef.current)
    clearSelections()
    setProgress(loadProgress())
    setPhase('select')
  }, [checkpoint, clearSelections, resetPhysicalInput])

  const handleFinish = useCallback((finished: GameState): void => {
    if (activeRunRef.current !== finished) return
    learning.attemptEnded()
    if (modeOf(finished) === 'campaign') recordResult(finished)
    activeRunRef.current = null
    window.clearTimeout(checkpointTimerRef.current)
    const removeFinishedRun = (): void => {
      if (clearRun()) {
        setRecovery({ snapshot: null, problem: null })
        setSaveError(null)
      } else {
        setSaveError(t('The completed run could not be removed from saved games.'))
      }
    }
    clearSelections()
    const previous = loadProgress()
    const stars = computeStars(finished)
    const next = finish(previous, finished, stars)
    const saved = previous === next || saveProgress(next)
    if (saved && modeOf(finished) === 'campaign' && finished.status === 'won') recordWeekly('tower-defense', finished.level.id, stars)
    if (saved) removeFinishedRun()
    else setSaveError(t('Your stars could not be saved. The previous saved run was kept so you can try again.'))
    setProgress(next)
    setDeposit(saved ? bank(next) - bank(previous) : 0)
    setNewTower(ELEMENT_IDS.find((id) => INTRODUCED[id] > previous.unlockedLevel && INTRODUCED[id] <= next.unlockedLevel) ?? null)
    if (finished.status === 'lost') {
      playSfx('lose')
      setPhase('lost')

      return
    }
    playSfx('win')
    setEarned(stars)
    setPhase('won')
  }, [clearSelections, playSfx])

  const refreshHud = useCallback((state: GameState): void => {
    setHud(buildHudSnapshot(state))
    scheduleCheckpoint()
  }, [scheduleCheckpoint])

  const handleHud = useCallback((next: HudSnapshot): void => {
    setHud(next)
    if (savedWaveRef.current !== next.waveNumber) {
      savedWaveRef.current = next.waveNumber
      scheduleCheckpoint()
    }
  }, [scheduleCheckpoint])

  const placeTool = useCallback((state: GameState, tower: TowerId, col: number, row: number, quiet: boolean): void => {
    const problem = placementProblem(state, tower, col, row)
    if (problem) {
      if (!quiet) {
        playSfx('deny')
        flash(t(PLACEMENT_MESSAGE[problem]))
      }

      return
    }
    orderBuild(state, tower, col, row)
    playSfx('place')
    refreshHud(state)
  }, [flash, playSfx, refreshHud])

  const handlePointer = useCallback((pointer: BoardPointer): void => {
    if (!graphicsReadyRef.current || !game || phase !== 'playing' || showTutorial || game.pendingPicks > 0) {
      return
    }
    const armed = overlayRef.current.tool
    if (armed) {
      if (pointer.phase === 'cancel' || (pointer.phase === 'up' && !pointer.inBoard)) {
        previewRef.current = null
        paintedCellRef.current = null
        overlayRef.current.hover = null
        return
      }
      if (previewRef.current && !pointer.pressed && pointer.phase === 'move') return
      if (pointer.pressed || pointer.phase === 'up') setPreviewAbove(Boolean(pointer.nearBottom))
      overlayRef.current.hover = pointer.inBoard
        ? { col: pointer.col, row: pointer.row, valid: placementProblem(game, armed, pointer.col, pointer.row) === null }
        : null
      // Walls paint as the finger drags, so a whole line of maze takes one stroke.
      if (armed === 'wall' && pointer.pressed && pointer.inBoard) {
        const key = `${pointer.col},${pointer.row}`
        if (paintedCellRef.current !== key) {
          const firstCell = paintedCellRef.current === null
          paintedCellRef.current = key
          placeTool(game, armed, pointer.col, pointer.row, !firstCell)
        }
      } else if (armed !== 'wall' && pointer.phase === 'up' && pointer.inBoard) {
        const key = `${pointer.col},${pointer.row}`
        if (overlayRef.current.hover?.valid && previewRef.current !== key) {
          previewRef.current = key
          setNotice(null)
          return
        }
        previewRef.current = null
        placeTool(game, armed, pointer.col, pointer.row, false)
      }
      if (pointer.phase === 'up') {
        paintedCellRef.current = null
        overlayRef.current.hover = null
      }

      return
    }

    if (pointer.phase === 'down') {
      const plan = pointer.inBoard ? game.plans.find((entry) => entry.type === 'build' && entry.buildingId === null && entry.col === pointer.col && entry.row === pointer.row) : undefined
      if (plan) {
        cancelPlan(game, plan.id)
        playSfx('sold')
        refreshHud(game)

        return
      }
      setHeroOpen(false)
      if (pointer.buildingId !== null) {
        setSelectedId(pointer.buildingId)

        return
      }
      setSelectedId(null)
      if (pointer.inBoard) {
        moveHero(game, pointer.x, pointer.y)
      }
    } else if (pointer.phase === 'move' && pointer.pressed && overlayRef.current.selectedId === null && pointer.inBoard) {
      // Holding on the ground keeps the hero chasing the finger.
      moveHero(game, pointer.x, pointer.y)
    }
  }, [game, phase, placeTool, playSfx, refreshHud, setHeroOpen, setSelectedId, showTutorial])

  const togglePause = useCallback((): void => {
    if (!graphicsReadyRef.current) return
    sfx.unlock()
    checkpoint()
    setPhase((current) => (current === 'paused' ? 'playing' : current === 'playing' ? 'paused' : current))
  }, [checkpoint, sfx])

  const chooseTool = useCallback((tower: TowerId): void => {
    if (!graphicsReadyRef.current) return
    sfx.unlock()
    setSelectedId(null)
    setHeroOpen(false)
    setTool(overlayRef.current.tool === tower ? null : tower)
  }, [setHeroOpen, setSelectedId, setTool, sfx])

  const handleCallWave = useCallback((): void => {
    if (!graphicsReadyRef.current || !game) {
      return
    }
    sfx.unlock()
    const bonus = callNextWave(game)
    if (bonus !== null) {
      if (bonus > 0) {
        flash(t('Called early: +:bonus gold', { bonus }))
      }
      refreshHud(game)
    }
  }, [flash, game, refreshHud, sfx])

  const handlePick = useCallback((element: ElementId): void => {
    if (graphicsReadyRef.current && game && pickElement(game, element)) {
      playSfx('pick')
      refreshHud(game)
    }
  }, [game, playSfx, refreshHud])

  const handleBuyHero = useCallback((upgrade: HeroUpgrade): void => {
    if (graphicsReadyRef.current && game && buyHeroUpgrade(game, upgrade)) {
      playSfx('upgraded')
      refreshHud(game)
    }
  }, [game, playSfx, refreshHud])

  // A game running in a hidden tab would lose lives nobody could defend.
  useEffect(() => {
    const handleVisibility = (): void => {
      if (document.hidden) {
        setPhase((current) => (current === 'playing' ? 'paused' : current))
        checkpoint()
      }
    }
    const interval = window.setInterval(checkpoint, 10_000)
    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('pagehide', checkpoint)
    return () => {
      window.clearInterval(interval)
      window.clearTimeout(checkpointTimerRef.current)
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('pagehide', checkpoint)
      checkpoint()
    }
  }, [checkpoint])

  useEffect(() => {
    if (!game || phase === 'select') {
      return undefined
    }
    const applySteering = (): void => {
      const keys = heldKeysRef.current
      const x = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0)
      const y = (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0) - (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0)
      setHeroInput(game, x, y)
    }
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (!graphicsReadyRef.current || event.defaultPrevented || (event.target instanceof Element && event.target.closest(SHORTCUT_TARGETS))) {
        return
      }
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(event.code)) {
        event.preventDefault()
        heldKeysRef.current.add(event.code)
        applySteering()
      } else if (event.code === 'Space' && !event.repeat) {
        event.preventDefault()
        togglePause()
      } else if (event.code === 'Escape') {
        clearSelections()
      } else if (event.code === 'KeyN' && !event.repeat) {
        handleCallWave()
      } else if (/^Digit[1-8]$/.test(event.code)) {
        const unlocked: TowerId[] = ['wall', 'arrow', ...game.unlocked.map((element) => ELEMENTS[element].tower)]
        const choice = unlocked[Number(event.code.slice(5)) - 1]
        if (choice) {
          chooseTool(choice)
        }
      }
    }
    const handleKeyUp = (event: KeyboardEvent): void => {
      if (heldKeysRef.current.delete(event.code)) {
        applySteering()
      }
    }
    const held = heldKeysRef.current
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
      held.clear()
      setHeroInput(game, 0, 0)
    }
  }, [chooseTool, clearSelections, game, handleCallWave, phase, togglePause])

  // Looked up on every render: the HUD ticks ten times a second, which keeps the panel's numbers
  // live, and a building that is destroyed simply takes its panel with it.
  const selected = game && selectedId !== null ? game.buildings.find((building) => building.id === selectedId) ?? null : null

  if (phase === 'select' || !game || !hud) {
    const resume = retainedRun ?? recovery.snapshot
    const resumeMode = resume && modeName(resume, Boolean(retainedRun?.level.hard ?? recovery.snapshot?.hard))
    const daily = pendingLevel?.day !== undefined
    return (
      <PortraitGameShell allowLandscape className={`${GAME_VIEWPORT} dark bg-[radial-gradient(circle_at_top,#14532d,#020617_70%)] pb-[env(safe-area-inset-bottom)]`}>
        <div className="flex min-h-0 flex-1 flex-col" ref={selectRef}>
          {pendingLevel === null && (saveError || recovery.problem) && (
            <p className="mx-auto mt-3 max-w-md px-4 text-center text-sm font-bold text-amber-200" role="alert">
              {saveError ?? (recovery.problem === 'invalid' ? t('The saved run is damaged or from an incompatible version. You can start a new level; your stars are safe.') : t('Saving is unavailable in this browser.'))}
            </p>
          )}
          {(retainedRun || recovery.snapshot) && (
            <div className="mx-auto mt-3 flex max-w-md flex-wrap items-center justify-center gap-3 px-4 text-sm text-white">
              <span>{resumeMode && resumeMode + ' · '}{t('Level :level · wave :wave/:total', {
                level: retainedRun?.level.id ?? recovery.snapshot?.levelId ?? 0,
                wave: retainedRun?.waveNumber ?? recovery.snapshot?.waveNumber ?? 0,
                total: resume?.endless ? '∞' : retainedRun?.level.waves ?? (recovery.snapshot ? savedLevel(recovery.snapshot)?.waves : 0) ?? 0,
              })}</span>
              <button type="button" data-testid="resume-run" className="min-h-12 rounded-full bg-amber-400 px-5 font-black text-amber-950" onClick={resumeRun}>{retainedRun ? t('Resume current run') : t('Resume saved run')}</button>
            </div>
          )}
          <div className="mx-auto mt-3 flex shrink-0 gap-1 rounded-full bg-slate-950/60 p-1 text-sm font-bold text-white">
            {(['normal', 'hard', 'endless'] as const).map((mode) => (
              <button key={String(mode)} type="button" aria-pressed={mode === (hard ? 'hard' : endless ? 'endless' : 'normal')} className="min-h-11 rounded-full px-3 aria-pressed:bg-amber-300 aria-pressed:text-slate-950" onClick={() => { setHard(mode === 'hard'); setEndless(mode === 'endless') }}>
                {mode === 'hard' ? t('Hard') : mode === 'endless' ? t('Endless') : t('Normal')}
              </button>
            ))}
          </div>
          <div className="mx-auto min-h-0 w-full max-w-sm flex-1">
            <LevelSelectGrid
              weekly={{ game: 'tower-defense', stars: progress.stars }}
              challenge={<CampaignTools progress={progress} onDaily={(day) => requestLevel(challenge(day).id, day)} onBuy={(branch) => {
                const current = loadProgress()
                if (paidTiers(current) !== paidTiers(progress)) {
                  setProgress(current)
                  return false
                }
                const bought = purchase(current, branch)
                if (!bought || !saveProgress(bought)) return false
                setProgress(bought)
                return true
              }} />}
              collection={<TowerCollection progress={progress} />}
              detail={(id) => personalBest(progress, id, hard, endless)}
              emoji={<GameIcon name="sun" className="size-9" />}
              exitHref="/"
              footer={endless ? t('Win on Normal, then survive as many waves as you can. Your best wave is saved when the keep falls.') : hard ? t('Win on Normal to unlock Hard. Defend through the next boss, up to wave 30.') : t('Build a maze, collect the gold, and hold the keep.')}
              isUnlocked={(id) => hard || endless ? Boolean(progress.stars[id]) : id <= progress.unlockedLevel}
              levelIds={LEVELS.map((level) => level.id)}
              progress={hard || endless ? { unlockedLevel: progress.unlockedLevel, stars: endless ? {} : progress.hardStars ?? {} } : progress}
              title={t('Tower Defense')}
              onSelectLevel={requestLevel}
            />
          </div>
        </div>
        <Dialog open={pendingLevel !== null} onOpenChange={(open) => { if (!open) setPendingLevel(null) }}>
          <DialogContent
            className="dark max-h-[75dvh] w-[calc(100%-1.5rem)] max-w-sm rounded-3xl border-white/15 bg-slate-900 p-5 text-white"
            showCloseButton={false}
            finalFocus={replacementOriginRef}
            onOpenAutoFocus={(event) => { event.preventDefault(); keepRunRef.current?.focus() }}
          >
            <DialogTitle className="text-xl font-black">{replacing ? t('Replace saved run') : daily ? t('Daily challenge') : t('Tower Defense')}</DialogTitle>
            {pendingLevel?.day !== undefined && <DailyPreview day={pendingLevel.day} progress={progress} />}
            {!daily && pendingLevel && <p className="font-bold text-amber-200">{restriction(pendingLevel.id)}</p>}
            <DialogDescription className="text-sm text-slate-200">{!replacing ? t('Build a maze, collect the gold, and hold the keep.') : recovery.problem === 'invalid' ? t('This saved run cannot be loaded by this version. Starting a new run permanently replaces it.') : t('Starting a new run replaces your saved run. Your earned stars stay safe.')}</DialogDescription>
            {saveError && <p role="alert" className="text-sm text-amber-200">{saveError}</p>}
            <div className="flex flex-wrap gap-3">
              <button type="button" className="min-h-12 rounded-full bg-amber-400 px-4 font-black text-amber-950" onClick={() => { if (pendingLevel !== null) startLevel(pendingLevel.id, daily ? 'daily' : undefined, pendingLevel.day) }}>{t('Start new run')}</button>
              <button ref={keepRunRef} type="button" className="min-h-12 rounded-full bg-white/10 px-4 font-bold" onClick={() => setPendingLevel(null)}>{replacing ? t('Keep saved run') : t('Cancel')}</button>
            </div>
          </DialogContent>
        </Dialog>
      </PortraitGameShell>
    )
  }

  const level = game.level
  const mode = modeName(game, Boolean(level.hard))
  const retry = (): void => { startLevel(level.id, modeOf(game), game.daily) }
  const needsPick = hud.pendingPicks > 0
  const active = graphicsReady && phase === 'playing' && !showTutorial && !needsPick
  const hint = level.id === 1 && phase === 'playing' && !notice && !tool ? firstLevelHint(hud, tool) : null

  return (
    <PortraitGameShell allowLandscape className={`${GAME_VIEWPORT} bg-slate-950`}>
      <div
        className={`relative flex min-h-0 flex-1 flex-col ${GAME_TOOLBAR_PADDING_CLASS} phone-landscape:pb-0!`}
        data-buildings={hud.buildingCount}
        data-enemies={hud.enemiesAlive}
        data-phase={phase}
        data-testid="tower-defense-play"
        ref={playRef}
      >
        {!graphicsReady && !graphicsFailed && <div className="absolute inset-0 z-30 grid place-items-center bg-slate-950 text-lg font-bold text-white" role="status">{t('Loading battlefield…')}</div>}
        <div className="contents" inert={!graphicsReady}>
          {saveError && <p className="absolute inset-x-3 top-16 z-40 rounded-xl bg-amber-950/95 p-2 text-center text-xs font-bold text-amber-100" role="alert">{saveError}</p>}
          <GameHud roster={game.roster} hud={hud} title={`${mode ? mode + ' · ' : ''}${level.id}. ${t(level.title)}`} />
          {level.id > 1 && <p className="bg-slate-800 px-2 py-1 text-center text-[11px] font-bold text-cyan-100 phone-landscape:py-0">{describeConditions(level.id)}</p>}
          {/* The toolbar moves up above the home indicator. Reserve that space for the tray too. */}
          <div className="flex min-h-0 flex-1 flex-col pb-[env(safe-area-inset-bottom)] md:flex-row phone-landscape:flex-row phone-landscape:pr-28">
            <section aria-label={t('Battlefield')} className="relative min-h-0 flex-1 overflow-hidden md:order-2">
              <TowerDefenseScene
                active={active}
                key={`${level.id}-${attempt}`}
                overlayRef={overlayRef}
                playSfx={playSfx}
                speed={speed}
                state={game}
                onGraphicsAvailable={handleGraphicsAvailable}
                onFinish={handleFinish}
                onHud={handleHud}
                onPointer={handlePointer}
              />

              {tool && !notice && <TowerPreview above={previewAbove} tower={tool} levelId={level.id} />}
              {hud.pathBlocked && (!previewAbove || !tool) && (
                <div className="pointer-events-none absolute inset-x-2 top-2 z-10 flex justify-center" data-testid="path-blocked" role="status">
                  <span className="rounded-full bg-rose-600/95 px-3 py-1 text-xs font-black text-white shadow-lg">{t('Path blocked: enemies will smash through!')}</span>
                </div>
              )}
              {(notice ?? hint) && (
                <div className="pointer-events-none absolute inset-x-2 bottom-2 z-10 flex justify-center" data-testid="game-notice" role="status">
                  <span className="rounded-2xl bg-slate-950/90 px-3 py-1.5 text-center text-xs font-bold text-amber-100 shadow-lg md:text-sm">{notice ?? hint}</span>
                </div>
              )}

              {selected && phase === 'playing' && (
                <BuildingPanel
                  building={selected}
                  levelId={level.id}
                  onPriority={() => {
                    toggleAirPriority(selected)
                    refreshHud(game)
                  }}
                  gold={hud.gold}
                  upgradeQueued={game.plans.some((plan) => plan.buildingId === selected.id && plan.type === 'upgrade')}
                  onClose={() => setSelectedId(null)}
                  onSell={() => {
                    if (!graphicsReadyRef.current) return
                    if (sellBuilding(game, selected.id)) {
                      setSelectedId(null)
                      refreshHud(game)
                    }
                  }}
                  onUpgrade={() => {
                    if (!graphicsReadyRef.current) return
                    if (orderUpgrade(game, selected.id)) {
                      playSfx('place')
                      refreshHud(game)
                    }
                  }}
                />
              )}
              {heroOpen && phase === 'playing' && <HeroPanel hud={hud} onBuy={handleBuyHero} onClose={() => setHeroOpen(false)} />}
            </section>
            <BuildTray
              disabled={!graphicsReady || phase !== 'playing'}
              heroOpen={heroOpen}
              hud={hud}
              tool={tool}
              onHero={() => {
                if (!graphicsReadyRef.current) return
                setTool(null)
                setSelectedId(null)
                setHeroOpen(!heroOpen)
              }}
              onTool={chooseTool}
            />
          </div>

          <div className="contents phone-landscape:absolute phone-landscape:inset-x-0 phone-landscape:bottom-0 phone-landscape:block phone-landscape:[&>div]:right-1!">
            <GameBottomToolbar cornerInPhoneLandscape>
              <BottomControlButton disabled={!graphicsReady} icon={<Grid3x3 />} label={t('Level select')} variant="ghost" onClick={toSelect} />
              <BottomControlButton
                disabled={!graphicsReady || (phase !== 'playing' && phase !== 'paused')}
                icon={phase === 'paused' ? <Play /> : <Pause />}
                label={phase === 'paused' ? t('Resume') : t('Pause')}
                variant="ghost"
                onClick={togglePause}
              />
              <BottomControlButton
                accentClassName="border-emerald-700 bg-emerald-600 text-white hover:bg-emerald-600 dark:border-emerald-600 dark:bg-emerald-600 dark:text-white"
                {...(hud.nextWaveIn !== null ? { count: Math.ceil(hud.nextWaveIn) } : {})}
                disabled={!graphicsReady || hud.nextWaveIn === null || phase !== 'playing' || needsPick}
                icon={<SkipForward className="fill-current" />}
                label={t('Send next wave')}
                onClick={handleCallWave}
              />
              <BottomControlButton
                active={speed > 1}
                disabled={!graphicsReady}
                icon={<FastForward />}
                label={speed > 1 ? t('Normal speed') : t('Double speed')}
                variant="ghost"
                onClick={() => { if (graphicsReadyRef.current) setSpeed((current) => (current > 1 ? 1 : 2)) }}
              />
              <SoundBottomControlButton
                muted={muted}
                onMutedChange={(next) => {
                  setMuted(next)
                  sfx.setMuted(next)
                  mute.save(next)
                }}
              />
              <FullscreenBottomControlButton />
            </GameBottomToolbar>
          </div>

          {showTutorial && phase === 'playing' && <TutorialOverlay onStart={finishTutorial} />}
          {!showTutorial && needsPick && phase === 'playing' && <ElementPickOverlay roster={game.roster} nextWave={hud.nextWave} unlocked={hud.unlocked} onPick={handlePick} />}
          {phase === 'paused' && <PauseOverlay onExit={toSelect} onResume={togglePause} />}
          {phase === 'lost' && <LostOverlay wave={hud.waveNumber} onExit={toSelect} onRetry={retry}>
            {game.endless && <p>{t('Best wave · :wave', { wave: progress.ledger?.survival['m' + String(level.id)]?.best_wave ?? hud.waveNumber })}</p>}
          </LostOverlay>}
          {phase === 'won' && (
            <WonOverlay
              finalLevel={game.daily !== undefined || Boolean(level.hard) || level.id >= TOTAL_LEVELS}
              lives={hud.lives}
              maxLives={hud.maxLives}
              stars={earned}
              onExit={toSelect}
              onNext={() => startLevel(level.id + 1)}
              onRetry={retry}
            >
              <p className="font-bold text-amber-200">{game.daily !== undefined ? t('Score · :score', { score: score(game) }) : t('Score :score · Bank +:gold', { score: score(game), gold: deposit })}</p>
              {newTower && <p className="text-emerald-200">{t('Unlocked :tower for Normal and Hard!', { tower: towerName(newTower) })}</p>}
              {game.daily === undefined && !level.hard && restriction(level.id + 1) && <p className="text-sm text-amber-200">{restriction(level.id + 1)}</p>}
            </WonOverlay>
          )}
        </div>
        {graphicsFailed && (
          <GraphicsUnavailable
            onRetry={retryGraphics}
            onExit={toSelect}
            onRestoreFocus={() => {
              if (activeRunRef.current === game) {
                playRef.current?.querySelector<HTMLButtonElement>('[data-testid="pause-overlay"] button')?.focus()
              } else if (!activeRunRef.current) {
                selectRef.current?.querySelector<HTMLButtonElement>('[data-testid="resume-run"], [data-testid="level-tile-1"]')?.focus()
              }
            }}
          />
        )}
      </div>
    </PortraitGameShell>
  )
}

/** Teaches the first level by what the player has not done yet. */
function firstLevelHint(hud: HudSnapshot, tool: TowerId | null): string | null {
  if (hud.buildingCount === 0 && hud.plans === 0) {
    return tool ? t('Now tap the ground beside the arrows.') : t('Pick the Arrow tower, then tap the ground beside the arrows.')
  }
  if (hud.coinsOnGround > 0) {
    return t('Tap near the coins so your hero collects them.')
  }
  if (hud.waveNumber === 0 && hud.plans === 0) {
    return t('Ready? Press the green button to send the first wave early.')
  }

  return null
}
