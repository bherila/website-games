/**
 * Shell/controller: owns the engine state's lifecycle (new game / resume /
 * autosave), HUD composition, and the command queue — the single mutation
 * path into the engine. The scene steps the sim; components stay
 * presentational and enqueue commands through the callbacks here.
 */
import { type MouseEvent, type ReactElement, useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { t } from '@/i18n/translate'

import { SoundToggle } from '../_shared/audio/SoundToggle'
import { FullscreenIconButton } from '../_shared/FullscreenButton'
import { useGameSounds } from './audio/useGameSounds'
import { isBlockingModalOpen } from './blockingModals'
import { encodeChallengeCode, randomSeed } from './challengeCode'
import { isStateChangingCommand } from './dirtyCommands'
import { itemDef } from './engine/catalog'
import { createEngineState } from './engine/engine'
import { isSlabFamily, selectableAt } from './engine/grid'
import { catchmentField as computeCatchmentField } from './engine/heatmaps'
import { CITY_TOWER, getMap } from './engine/maps'
import { evalBreakdown } from './engine/occupancy'
import { hasRouteToLobby } from './engine/routing'
import { buildScenario } from './engine/scenarios'
import {
  claimSandboxSlot,
  clearSandbox,
  exportSandbox,
  getOrCreateTabSessionId,
  importSandbox,
  isSandboxSlotEmpty,
  isSandboxSlotOwnedByAnotherTab,
  loadSandbox,
  loadSandboxSlotSummaries,
  recordMilestone,
  restoreSandbox,
  sandboxLoadFailure,
  sandboxOwnerStorageKey,
  saveSandbox,
} from './gameProgress'
import {
  type EngineCommand,
  type EngineEvent,
  type EngineState,
  type GameSpeed,
  type HudSnapshot,
  SANDBOX_SLOT_LABELS,
  type SandboxSlotId,
} from './gameTypes'
import { BuildPalette, type SelectedTool } from './hud/BuildPalette'
import { CameraControls } from './hud/CameraControls'
import { DisplaySettings } from './hud/DisplaySettings'
import { FinancialsPanel } from './hud/FinancialsPanel'
import { FloorNavigator, floorRangeForState } from './hud/FloorNavigator'
import { GettingStarted } from './hud/GettingStarted'
import { HUD_TOOLBAR_BUTTON, HUD_TOOLBAR_SAVE_BUTTON } from './hud/hudButtonStyles'
import { FireBanner, IncidentBanner } from './hud/IncidentBanner'
import { InspectPanel, type InspectSelection } from './hud/InspectPanel'
import { LoanDialog } from './hud/LoanDialog'
import { MoreSheet, useNarrowHud } from './hud/MoreSheet'
import { ObservationDeckHint } from './hud/ObservationDeckHint'
import { type OverlayChoice, OverlayToggles } from './hud/OverlayToggles'
import { RenderPoolReadout } from './hud/RenderPoolReadout'
import { SaveHealthReadout } from './hud/SaveHealthReadout'
import { SpeedControls } from './hud/SpeedControls'
import { TenantRequestCard } from './hud/TenantRequestCard'
import {
  appendToastHistory,
  ToastHistoryButton,
  ToastHistoryDrawer,
  type ToastHistoryItem,
} from './hud/ToastHistoryDrawer'
import { type ToastItem, Toasts, toastsFromEvents } from './hud/Toasts'
import { TopBar } from './hud/TopBar'
import { TowerInventory } from './hud/TowerInventory'
import { TowerIssuesNavigator } from './hud/TowerIssuesNavigator'
import { NewGameOverlay } from './overlays/NewGameOverlay'
import { SaveLoadOverlay } from './overlays/SaveLoadOverlay'
import { ShortcutHelpOverlay } from './overlays/ShortcutHelpOverlay'
import { TowerComplete } from './overlays/TowerComplete'
import type { CameraViewport } from './scene/camera'
import { measureDynamicPoolUtilization } from './scene/dynamicPools'
import type { HeatmapTileSample } from './scene/heatmapLayer'
import type { RenderMetrics, SceneController } from './scene/sceneController'
import { STYLE_GATE_PERSON_CAP } from './scene/styleGateArt'
import { TowerScene } from './TowerScene'
import { useCloudSaveSync } from './useCloudSaveSync'
import { type AutosaveOutcome, useDirtyAutosave } from './useDirtyAutosave'
import { usePresentationPrefs } from './usePresentationPrefs'
import { useTowerKeyboardShortcuts } from './useTowerKeyboardShortcuts'
import { getVisualTestConfig, shouldShowRenderCost, visualToastHistoryFixture } from './visualTestMode'

type GameMode = 'run' | 'build'

type SaveMessage = { kind: 'success' | 'error'; text: string }

/** One press of the HUD zoom buttons; matches roughly one wheel notch. */
const ZOOM_STEP = 1.25

interface CatchmentCache {
  structureVersion: number
  fields: Map<number, Float32Array>
}

const catchmentCache = new WeakMap<EngineState, CatchmentCache>()

function storageFailureMessage(reason: 'storageUnavailable' | 'quotaExceeded' | 'slotOwnedByAnotherTab'): string {
  if (reason === 'slotOwnedByAnotherTab') {
    return t('This save is open in another tab. Autosave stopped here to prevent overwriting newer progress.')
  }

  return reason === 'storageUnavailable' ? t('Browser storage is unavailable.') : t('Browser storage is full. The save was not written.')
}

function importFailureMessage(reason: 'invalidJson' | 'invalidPayload' | 'storageUnavailable' | 'quotaExceeded' | 'slotOwnedByAnotherTab'): string {
  switch (reason) {
    case 'invalidJson':
      return t('Import failed: the JSON is incomplete or malformed.')
    case 'invalidPayload':
      return t('Import failed: the payload is not a compatible Tower Throwback save.')
    case 'storageUnavailable':
    case 'quotaExceeded':
    case 'slotOwnedByAnotherTab':
      return storageFailureMessage(reason)
  }
}

function slotLabel(slotId: SandboxSlotId): string {
  return t(SANDBOX_SLOT_LABELS[slotId])
}

/**
 * A save on a map this build does not know is intact — it just needs a newer
 * version. Saying "empty or unreadable" would tell the player their tower is
 * gone when it is not.
 */
function slotFailureMessage(slotId: SandboxSlotId): string {
  return sandboxLoadFailure(slotId) === 'unknownMap'
    ? t(":slot was built on a map this version doesn't have. Update to load it.", { slot: slotLabel(slotId) })
    : t(':slot is empty or unreadable.', { slot: slotLabel(slotId) })
}

export function catchmentFieldForSelection(state: EngineState | null, selection: InspectSelection | null): Float32Array | null {
  if (!state || !selection || selection.type !== 'unit' || itemDef(selection.unit.kind).category !== 'commerce') {
    return null
  }

  let cache = catchmentCache.get(state)
  if (!cache || cache.structureVersion !== state.structureVersion) {
    cache = { structureVersion: state.structureVersion, fields: new Map() }
    catchmentCache.set(state, cache)
  }

  let field = cache.fields.get(selection.unit.id)
  if (!field) {
    field = computeCatchmentField(state, selection.unit)
    cache.fields.set(selection.unit.id, field)
  }

  return field
}

export function saveAndExit(
  state: EngineState,
  slotId: SandboxSlotId,
  sessionId: string,
  navigate: () => void,
  persist: typeof saveSandbox = saveSandbox,
): ReturnType<typeof saveSandbox> {
  const result = persist(state, slotId, sessionId)
  if (result.ok) {
    navigate()
  }
  return result
}

export function TowerGame(): ReactElement {
  const narrowHud = useNarrowHud()
  const [showMore, setShowMore] = useState(false)
  const moreButtonRef = useRef<HTMLButtonElement | null>(null)
  const visualTestConfig = getVisualTestConfig()
  const visualTestMode = visualTestConfig !== null
  const [engineState, setEngineState] = useState<EngineState | null>(() => {
    if (!visualTestConfig) {
      return null
    }
    const state = buildScenario(visualTestConfig.scenario, visualTestConfig.seed)
    if (visualTestConfig.time !== null) {
      state.clock.minute = visualTestConfig.time === 'day' ? 720 : 60
    }
    state.speed = 0
    return state
  })
  const [runId, setRunId] = useState(0)

  const commandQueueRef = useRef<EngineCommand[]>([])
  const buildToolRef = useRef<SelectedTool | null>(null)
  const engineStateRef = useRef<EngineState | null>(engineState)
  const activeSlotRef = useRef<SandboxSlotId>('autosave')
  const [sandboxSessionId] = useState(getOrCreateTabSessionId)
  const sandboxSessionIdRef = useRef(sandboxSessionId)
  const restoringSlotsRef = useRef(new Set<SandboxSlotId>())
  const deletingSlotsRef = useRef(new Set<SandboxSlotId>())
  const sceneControllerRef = useRef<SceneController | null>(null)
  const inspectorPanelRef = useRef<HTMLDivElement | null>(null)
  const saveLoadButtonRef = useRef<HTMLButtonElement | null>(null)
  const saveLoadReturnFocusRef = useRef<HTMLElement | null>(null)
  const topHudRef = useRef<HTMLDivElement | null>(null)

  const [snapshot, setSnapshot] = useState<HudSnapshot | null>(null)
  const [mode, setMode] = useState<GameMode>('run')
  const [selectedTool, setSelectedTool] = useState<SelectedTool | null>(null)
  const [selection, setSelection] = useState<InspectSelection | null>(null)
  const [overlay, setOverlay] = useState<OverlayChoice>(
    visualTestConfig?.surface === 'eval' ? 'eval' : visualTestConfig?.surface === 'heatmap' ? 'noise' : null,
  )
  const [overlaySample, setOverlaySample] = useState<HeatmapTileSample | null>(null)
  const [cameraViewport, setCameraViewport] = useState<CameraViewport | null>(null)
  const [renderMetrics, setRenderMetrics] = useState<RenderMetrics | null>(null)
  const [showRenderCost] = useState(() => shouldShowRenderCost())
  const handleRenderMetrics = useCallback((metrics: RenderMetrics) => {
    if (showRenderCost) {
      setRenderMetrics(metrics)
    }
    // Expose the GPU draw-call count so the Playwright draw-call budget spec can
    // assert against the real renderer, not scraped HUD text.
    if (visualTestMode && typeof window !== 'undefined') {
      window.__TOWER_DRAW_CALLS__ = metrics.drawCalls
    }
  }, [showRenderCost, visualTestMode])
  const [showFinancials, setShowFinancials] = useState(false)
  const [showInventory, setShowInventory] = useState(false)
  const [showSaveLoad, setShowSaveLoad] = useState(visualTestConfig?.surface === 'disasters')
  const [slotSummaries, setSlotSummaries] = useState(loadSandboxSlotSummaries)
  const [activeSlotId, setActiveSlotId] = useState<SandboxSlotId>('autosave')
  const [saveMessage, setSaveMessage] = useState<SaveMessage | null>(null)
  const [exportText, setExportText] = useState('')
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const [toastHistory, setToastHistory] = useState<ToastHistoryItem[]>(() =>
    visualTestConfig?.surface === 'toastHistory' ? visualToastHistoryFixture() : [],
  )
  const [showToastHistory, setShowToastHistory] = useState(visualTestConfig?.surface === 'toastHistory')
  const [showTowerCard, setShowTowerCard] = useState(false)
  const [showShortcutHelp, setShowShortcutHelp] = useState(false)
  const inventoryButtonRef = useRef<HTMLButtonElement | null>(null)
  const toastBatchRef = useRef(0)
  const [incidentStackTop, setIncidentStackTop] = useState(56)

  const presentation = usePresentationPrefs()

  // Presentation preferences are pushed into the scene, never into the engine.
  useEffect(() => {
    sceneControllerRef.current?.setDiagnosticPalette(presentation.diagnosticPalette)
  }, [presentation.diagnosticPalette])
  useEffect(() => {
    sceneControllerRef.current?.setReducedMotion(presentation.motionReduced)
  }, [presentation.motionReduced])

  const { playEvents, muted, toggleMute, level, setLevel } = useGameSounds(engineState ? snapshot : null)
  const playEventsRef = useRef(playEvents)

  useEffect(() => {
    playEventsRef.current = playEvents
  }, [playEvents])

  useEffect(() => {
    engineStateRef.current = engineState
  }, [engineState])

  useEffect(() => {
    activeSlotRef.current = activeSlotId
  }, [activeSlotId])

  const topHudVisible = engineState !== null && snapshot !== null
  useEffect(() => {
    const topHud = topHudRef.current
    if (!topHud || typeof ResizeObserver === 'undefined') {
      return
    }
    const observer = new ResizeObserver(() => {
      const nextTop = Math.ceil(topHud.getBoundingClientRect().bottom + 8)
      setIncidentStackTop((current) => current === nextTop ? current : nextTop)
    })
    observer.observe(topHud)
    return () => observer.disconnect()
  }, [topHudVisible])

  const markDirtyRef = useRef<() => void>(() => {})
  const resetAutosaveRef = useRef<() => void>(() => {})

  const enqueue = useCallback((cmd: EngineCommand) => {
    commandQueueRef.current.push(cmd)
    if (isStateChangingCommand(cmd)) {
      markDirtyRef.current()
    }
  }, [])

  const selectTool = useCallback((tool: SelectedTool | null) => {
    buildToolRef.current = tool
    setSelectedTool(tool)
    sceneControllerRef.current?.setBuildMode(tool !== null)
  }, [])

  const refreshSlots = useCallback(() => {
    setSlotSummaries(loadSandboxSlotSummaries())
  }, [])

  const localSavedSlots = useMemo(
    () => new Set(slotSummaries.filter((slot) => slot.saved).map((slot) => slot.id)),
    [slotSummaries],
  )
  const cloud = useCloudSaveSync(localSavedSlots, sandboxSessionId)
  const otherTabSlots = slotSummaries
    .filter((slot) => isSandboxSlotOwnedByAnotherTab(slot.id, sandboxSessionId))
    .map((slot) => slot.id)

  const refusePendingRestore = useCallback((slotId: SandboxSlotId): SaveMessage | null => {
    if (deletingSlotsRef.current.has(slotId)) {
      const message = { kind: 'error' as const, text: t('Wait for the cloud deletion of :slot to finish.', { slot: slotLabel(slotId) }) }
      setSaveMessage(message)
      return message
    }
    if (!restoringSlotsRef.current.has(slotId)) {
      return null
    }
    const message = { kind: 'error' as const, text: t('Wait for the cloud restore of :slot to finish.', { slot: slotLabel(slotId) }) }
    setSaveMessage(message)
    return message
  }, [])

  const takeOverLocalSlot = useCallback((slotId: SandboxSlotId) => {
    if (refusePendingRestore(slotId)) {
      return
    }
    const result = claimSandboxSlot(slotId, sandboxSessionIdRef.current)
    if (!result.ok) {
      setSaveMessage({ kind: 'error', text: storageFailureMessage(result.reason) })
      return
    }
    refreshSlots()
    setSaveMessage({ kind: 'success', text: t('Took over :slot in this browser. The saved tower is unchanged.', { slot: slotLabel(slotId) }) })
  }, [refreshSlots, refusePendingRestore])

  // A running tower remains the writer for its slot until another tower loads.
  // Refuse storage-only replacements rather than reporting success and letting
  // a later settlement, dirty autosave or tab-hide overwrite the replacement.
  const refuseActiveSlotReplacement = useCallback((slotId: SandboxSlotId): SaveMessage | null => {
    const pending = refusePendingRestore(slotId)
    if (pending) {
      return pending
    }
    if (isSandboxSlotOwnedByAnotherTab(slotId, sandboxSessionIdRef.current)) {
      const message = { kind: 'error' as const, text: storageFailureMessage('slotOwnedByAnotherTab') }
      setSaveMessage(message)
      return message
    }
    if (!engineStateRef.current || activeSlotRef.current !== slotId) {
      return null
    }
    const message = {
      kind: 'error' as const,
      text: t('Load a different slot before replacing or clearing :slot; its tower is currently running.', { slot: slotLabel(slotId) }),
    }
    setSaveMessage(message)
    return message
  }, [refusePendingRestore])

  // Mirror the just-written local slot to the cloud (best-effort; never blocks).
  const mirrorToCloud = useCallback((slotId: SandboxSlotId) => {
    if (!cloud.enabled) {
      return
    }
    const saved = loadSandbox(slotId)
    if (saved) {
      cloud.pushSlot(slotId, saved)
    }
  }, [cloud])

  const restoreFromCloud = useCallback((slotId: SandboxSlotId, revision?: string) => {
    if (refuseActiveSlotReplacement(slotId)) {
      return
    }
    restoringSlotsRef.current.add(slotId)
    void (async () => {
      try {
        const restored = await cloud.restore(slotId, revision)
        refreshSlots()
        setSaveMessage(
          restored
            ? { kind: 'success', text: t('Restored :slot from the cloud.', { slot: slotLabel(slotId) }) }
            : { kind: 'error', text: t('Could not restore :slot from the cloud.', { slot: slotLabel(slotId) }) },
        )
      } catch {
        setSaveMessage({ kind: 'error', text: t('Could not restore :slot from the cloud.', { slot: slotLabel(slotId) }) })
      } finally {
        restoringSlotsRef.current.delete(slotId)
      }
    })()
  }, [cloud, refreshSlots, refuseActiveSlotReplacement])

  const takeOverCloudSlot = useCallback((slotId: SandboxSlotId) => {
    void (async () => {
      const ok = await cloud.takeOver(slotId)
      if (ok) {
        mirrorToCloud(slotId)
        setSaveMessage({ kind: 'success', text: t('Took over :slot. Cloud sync resumed.', { slot: slotLabel(slotId) }) })
      } else {
        setSaveMessage({ kind: 'error', text: t('Could not take over :slot.', { slot: slotLabel(slotId) }) })
      }
    })()
  }, [cloud, mirrorToCloud])

  // These refs keep transition callbacks stable: changing the conflict callback
  // would also retrigger the unmount-save effect below.
  const resetRunUi = useCallback(() => {
    commandQueueRef.current = []
    resetAutosaveRef.current()
    setSnapshot(null)
    setToasts([])
    setToastHistory([])
    setExportText('')
    setShowTowerCard(false)
    setShowFinancials(false)
    setShowInventory(false)
    setShowShortcutHelp(false)
    setShowToastHistory(false)
    setShowMore(false)
    setSelection(null)
    setOverlaySample(null)
    selectTool(null)
    setMode('run')
  }, [selectTool])

  const leaveGameForSlotConflict = useCallback((slotId: SandboxSlotId) => {
    resetRunUi()
    setEngineState(null)
    setRunId((id) => id + 1)
    setActiveSlotId(slotId)
    setShowSaveLoad(false)
    refreshSlots()
    setSaveMessage({
      kind: 'error',
      text: t(':slot was opened in another tab, so this tab stopped autosaving to avoid overwriting newer progress.', { slot: slotLabel(slotId) }),
    })
  }, [refreshSlots, resetRunUi])

  /**
   * The dirty-autosave write. Shares the ownership gate with every other save
   * path: a slot claimed by another tab refuses the write and tears this
   * session down rather than overwriting newer progress.
   */
  const persistCurrentTower = useCallback((): AutosaveOutcome => {
    const state = engineStateRef.current
    if (!state) {
      return { ok: true }
    }
    const slotId = activeSlotRef.current
    const result = saveSandbox(state, slotId, sandboxSessionIdRef.current)
    if (result.ok) {
      refreshSlots()
      mirrorToCloud(slotId)
      return { ok: true, pendingChanges: commandQueueRef.current.some(isStateChangingCommand) }
    }
    if (result.reason === 'slotOwnedByAnotherTab') {
      leaveGameForSlotConflict(slotId)
      return { ok: false, error: storageFailureMessage(result.reason), conflict: true }
    }
    return { ok: false, error: storageFailureMessage(result.reason), conflict: false }
  }, [leaveGameForSlotConflict, mirrorToCloud, refreshSlots])

  const autosave = useDirtyAutosave({
    save: persistCurrentTower,
    enabled: !visualTestMode && engineState !== null,
  })
  const { recordResult: recordSaveResult } = autosave

  const startGame = useCallback((lobbyHeight: 1 | 2 | 3, seed?: number, mapId: string = CITY_TOWER.id) => {
    if (refusePendingRestore('autosave')) {
      return
    }
    // A supplied seed replays a shared challenge; it selects a different point
    // in the same rng stream and changes no draw counts or ordering.
    const state = createEngineState({ seed: seed ?? randomSeed(), mapId, lobbyHeight })
    const result = saveSandbox(state, 'autosave', sandboxSessionIdRef.current, true)
    if (!result.ok) {
      setSaveMessage({ kind: 'error', text: storageFailureMessage(result.reason) })
      return
    }
    resetRunUi()
    recordMilestone('started')
    mirrorToCloud('autosave')
    setSaveMessage(null)
    setActiveSlotId('autosave')
    refreshSlots()
    setEngineState(state)
    setRunId((id) => id + 1)
  }, [mirrorToCloud, refreshSlots, refusePendingRestore, resetRunUi])

  const resumeGame = useCallback((slotId: SandboxSlotId) => {
    if (refusePendingRestore(slotId)) {
      return
    }
    const saved = loadSandbox(slotId)
    if (saved) {
      const claim = claimSandboxSlot(slotId, sandboxSessionIdRef.current)
      if (!claim.ok) {
        setSaveMessage({ kind: 'error', text: storageFailureMessage(claim.reason) })
        return
      }
      cloud.openSlot(slotId)
      resetRunUi()
      setEngineState(restoreSandbox(saved))
      setRunId((id) => id + 1)
      setActiveSlotId(slotId)
    }
  }, [cloud, refusePendingRestore, resetRunUi])

  const onSnapshot = useCallback((snap: HudSnapshot) => setSnapshot(snap), [])

  const onEvents = useCallback((events: EngineEvent[]) => {
    const state = engineStateRef.current
    if (!state) {
      return
    }
    playEventsRef.current(events)
    const newToasts = toastsFromEvents(events, state.clock, toastBatchRef.current)
    toastBatchRef.current += 1
    if (newToasts.length > 0) {
      const toastClock = { ...state.clock }
      // Cap the COMBINED list — capping only prev lets one large batch
      // (e.g. a bulk-build rejection wave) flood the stack unbounded.
      setToasts((prev) => [...prev, ...newToasts].slice(-7))
      setToastHistory((history) => appendToastHistory(history, newToasts, toastClock))
    }
    for (const event of events) {
      if (event.type === 'milestone') {
        recordMilestone(event.milestone)
      }
      if (event.type === 'towerAchieved') {
        setShowTowerCard(true)
      }
      if (event.type === 'settlement' || event.type === 'starUp') {
        const result = persistCurrentTower()
        recordSaveResult(result)
      }
      if (event.type === 'demolished') {
        setSelection((prev) => {
          if (!prev) {
            return prev
          }
          const stillThere =
            prev.type === 'unit'
              ? state.units.some((u) => u.id === prev.unit.id)
              : state.shafts.some((s) => s.id === prev.shaft.id)
          return stillThere ? prev : null
        })
      }
    }
  }, [recordSaveResult, persistCurrentTower])

  const onSelectTile = useCallback((tile: { floor: number; x: number }) => {
    const state = engineStateRef.current
    if (!state) {
      return
    }
    setSelection(selectableAt(state, tile.floor, tile.x))
  }, [])

  const onToolCancel = useCallback(() => selectTool(null), [selectTool])

  const onDemolish = useCallback(
    (sel: InspectSelection) => {
      enqueue(sel.type === 'unit' ? { type: 'demolishUnit', unitId: sel.unit.id } : { type: 'demolishShaft', shaftId: sel.shaft.id })
      setSelection(null)
    },
    [enqueue],
  )

  const saveToSlot = useCallback((slotId: SandboxSlotId) => {
    if (refusePendingRestore(slotId)) {
      return
    }
    const state = engineStateRef.current
    if (!state) {
      return
    }

    // Take ownership BEFORE writing: an explicit manual save should always win,
    // and claiming first means the write's ownership gate never rejects our own save.
    claimSandboxSlot(slotId, sandboxSessionIdRef.current)
    const result = saveSandbox(state, slotId, sandboxSessionIdRef.current, slotId !== activeSlotRef.current)
    if (slotId === activeSlotRef.current) {
      recordSaveResult(result.ok
        ? { ok: true, pendingChanges: commandQueueRef.current.some(isStateChangingCommand) }
        : { ok: false, error: storageFailureMessage(result.reason), conflict: false })
    }
    if (result.ok) {
      refreshSlots()
      mirrorToCloud(slotId)
      setSaveMessage({ kind: 'success', text: t('Saved to :slot.', { slot: slotLabel(slotId) }) })
      return
    }

    setSaveMessage({ kind: 'error', text: storageFailureMessage(result.reason) })
  }, [recordSaveResult, mirrorToCloud, refreshSlots, refusePendingRestore])

  const loadFromSlot = useCallback((slotId: SandboxSlotId) => {
    if (refusePendingRestore(slotId)) {
      return
    }
    const saved = loadSandbox(slotId)
    if (!saved) {
      setSaveMessage({ kind: 'error', text: slotFailureMessage(slotId) })
      return
    }

    const claim = claimSandboxSlot(slotId, sandboxSessionIdRef.current)
    if (!claim.ok) {
      setSaveMessage({ kind: 'error', text: storageFailureMessage(claim.reason) })
      return
    }
    cloud.openSlot(slotId)
    resetRunUi()
    setEngineState(restoreSandbox(saved))
    setRunId((id) => id + 1)
    setActiveSlotId(slotId)
    setShowSaveLoad(false)
    setSaveMessage({ kind: 'success', text: t('Loaded :slot.', { slot: slotLabel(slotId) }) })
  }, [cloud, refusePendingRestore, resetRunUi])

  const exportSlot = useCallback((slotId: SandboxSlotId) => {
    const saved = loadSandbox(slotId)
    if (!saved) {
      setExportText('')
      setSaveMessage({ kind: 'error', text: t(':slot is empty or unreadable.', { slot: slotLabel(slotId) }) })
      return
    }

    setExportText(exportSandbox(saved))
    setSaveMessage({ kind: 'success', text: t('Exported :slot.', { slot: slotLabel(slotId) }) })
  }, [])

  const importToSlot = useCallback((slotId: SandboxSlotId, raw: string): SaveMessage => {
    const refusal = refuseActiveSlotReplacement(slotId)
    if (refusal) {
      return refusal
    }
    const result = importSandbox(raw, slotId, sandboxSessionIdRef.current)
    if (!result.ok) {
      const message = { kind: 'error' as const, text: importFailureMessage(result.reason) }
      setSaveMessage(message)
      return message
    }

    refreshSlots()
    mirrorToCloud(slotId)
    const message = { kind: 'success' as const, text: t('Imported to :slot.', { slot: slotLabel(slotId) }) }
    setSaveMessage(message)
    return message
  }, [mirrorToCloud, refreshSlots, refuseActiveSlotReplacement])

  const deleteCloudCopy = useCallback((slotId: SandboxSlotId, retry = false, revision?: string) => {
    deletingSlotsRef.current.add(slotId)
    void (retry ? cloud.remove(slotId, true) : revision === undefined ? cloud.remove(slotId) : cloud.remove(slotId, false, revision)).finally(() => deletingSlotsRef.current.delete(slotId))
  }, [cloud])

  const retryCloudDeletion = useCallback((slotId: SandboxSlotId) => {
    if (refuseActiveSlotReplacement(slotId)) return
    if (!isSandboxSlotEmpty(slotId)) {
      setSaveMessage({ kind: 'error', text: t('This browser slot has changed. Its tower was kept. Use Clear again if you want to remove it and its cloud copy.') })
      return
    }
    deleteCloudCopy(slotId, true)
  }, [deleteCloudCopy, refuseActiveSlotReplacement])

  const clearSlot = useCallback((slotId: SandboxSlotId, revision?: string) => {
    if (refuseActiveSlotReplacement(slotId)) {
      return
    }
    const result = clearSandbox(slotId, sandboxSessionIdRef.current)
    if (!result.ok) {
      const text = result.reason === 'removalFailed'
        ? result.saveRemoved
          ? t('The local tower was removed, but this browser could not finish clearing the slot. The cloud copy is retained. Retry Clear to finish.')
          : t('Could not clear this browser slot. Its saved tower and cloud copy are retained. Retry Clear.')
        : storageFailureMessage(result.reason)
      if (result.reason === 'removalFailed' && result.saveRemoved) {
        refreshSlots()
      }
      setSaveMessage({ kind: 'error', text })
      return
    }
    refreshSlots()
    setExportText('')
    setSaveMessage({ kind: 'success', text: cloud.enabled
      ? t("Cleared :slot in this browser. See the slot's cloud deletion status below.", { slot: slotLabel(slotId) })
      : t('Cleared :slot in this browser.', { slot: slotLabel(slotId) }) })
    if (cloud.enabled) deleteCloudCopy(slotId, false, revision)
  }, [cloud.enabled, deleteCloudCopy, refreshSlots, refuseActiveSlotReplacement])

  useEffect(() => {
    markDirtyRef.current = autosave.markDirty
    resetAutosaveRef.current = autosave.reset
  }, [autosave.markDirty, autosave.reset])

  // Drives only the "saved 30s ago" relative time. Kept off the render path's
  // clock so the readout does not re-render the HUD every frame.
  const [saveHealthNow, setSaveHealthNow] = useState(() => Date.now())
  useEffect(() => {
    if (visualTestMode) {
      return
    }
    const id = setInterval(() => setSaveHealthNow(Date.now()), 5_000)
    return () => clearInterval(id)
  }, [visualTestMode])

  // Autosave on tab hide and unmount.
  useEffect(() => {
    if (visualTestMode) {
      return
    }

    const save = (): void => {
      const state = engineStateRef.current
      if (state) {
        const slotId = activeSlotRef.current
        if (isSandboxSlotOwnedByAnotherTab(slotId, sandboxSessionIdRef.current)) {
          leaveGameForSlotConflict(slotId)
          return
        }
        saveSandbox(state, slotId, sandboxSessionIdRef.current)
      }
    }
    return save
  }, [leaveGameForSlotConflict, visualTestMode])

  useEffect(() => {
    if (visualTestMode) {
      return
    }
    const onVisibility = (): void => {
      if (document.hidden && engineStateRef.current) {
        recordSaveResult(persistCurrentTower())
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [recordSaveResult, persistCurrentTower, visualTestMode])

  useEffect(() => {
    const onStorage = (event: StorageEvent): void => {
      const slotId = activeSlotRef.current
      if (event.key === sandboxOwnerStorageKey(slotId) && event.newValue && event.newValue !== sandboxSessionIdRef.current) {
        leaveGameForSlotConflict(slotId)
      }
    }

    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [leaveGameForSlotConflict])

  const toggleMode = useCallback(() => {
    setMode((prev) => {
      const next = prev === 'run' ? 'build' : 'run'
      if (next === 'run') {
        selectTool(null)
      }
      return next
    })
  }, [selectTool])

  const setSpeed = useCallback((speed: GameSpeed) => enqueue({ type: 'setSpeed', speed }), [enqueue])
  const setFastMode = useCallback((enabled: boolean) => enqueue({ type: 'setFastMode', enabled }), [enqueue])
  const setDisastersEnabled = useCallback((enabled: boolean) => enqueue({ type: 'setDisastersEnabled', enabled }), [enqueue])
  const toggleFinancials = useCallback(() => {
    if (narrowHud) setShowMore(true)
    setShowFinancials((visible) => !visible)
  }, [narrowHud])
  const toggleToastHistory = useCallback(() => setShowToastHistory((visible) => !visible), [])
  const toggleShortcutHelp = useCallback(() => setShowShortcutHelp((visible) => !visible), [])
  const changeOverlay = useCallback((nextOverlay: OverlayChoice) => {
    setOverlaySample(null)
    setOverlay(nextOverlay)
  }, [])
  const onSceneController = useCallback((controller: SceneController) => {
    sceneControllerRef.current = controller
    // A controller can be replaced after a renderer rebuild, so presentation
    // preferences are re-applied here rather than only on the prefs effect.
    controller.setDiagnosticPalette(presentation.diagnosticPalette)
    controller.setReducedMotion(presentation.motionReduced)
    controller.setBuildMode(buildToolRef.current !== null)
  }, [presentation.diagnosticPalette, presentation.motionReduced])
  const goToFloor = useCallback((floor: number) => {
    sceneControllerRef.current?.goToFloor(floor)
  }, [])
  const zoomIn = useCallback(() => sceneControllerRef.current?.zoomBy(1 / ZOOM_STEP), [])
  const zoomOut = useCallback(() => sceneControllerRef.current?.zoomBy(ZOOM_STEP), [])
  const fitTower = useCallback(() => sceneControllerRef.current?.fitTower(), [])
  const restoreSaveLoadFocus = useCallback(() => {
    const target = saveLoadReturnFocusRef.current ?? (narrowHud ? moreButtonRef.current : saveLoadButtonRef.current)
    saveLoadReturnFocusRef.current = null
    target?.focus()
  }, [narrowHud])
  const saveCurrentTowerAndExit = useCallback(() => {
    const state = engineStateRef.current
    if (!state) {
      return
    }
    const result = saveAndExit(
      state,
      activeSlotRef.current,
      sandboxSessionIdRef.current,
      () => window.location.assign('/'),
    )
    if (!result.ok) {
      saveLoadReturnFocusRef.current = document.activeElement instanceof HTMLElement
        ? document.activeElement
        : saveLoadButtonRef.current
      setSaveMessage({ kind: 'error', text: storageFailureMessage(result.reason) })
      refreshSlots()
      setShowSaveLoad(true)
    }
  }, [refreshSlots])

  const openSaves = useCallback((event: MouseEvent<HTMLButtonElement>, close: () => void): void => {
    saveLoadReturnFocusRef.current = narrowHud ? moreButtonRef.current : event.currentTarget
    close()
    refreshSlots()
    setShowSaveLoad(true)
  }, [narrowHud, refreshSlots])

  const blockingModalOpen = (narrowHud && showMore) || isBlockingModalOpen({
    inventoryOpen: showInventory,
    saveLoadOpen: showSaveLoad,
    shortcutHelpOpen: showShortcutHelp,
    towerCardOpen: showTowerCard,
    loanPromptOpen: (snapshot?.pendingLoanPrompt ?? null) !== null,
    financialsOpen: showFinancials,
    toastHistoryOpen: showToastHistory,
  })

  useTowerKeyboardShortcuts(
    {
      speed: snapshot?.speed ?? engineState?.speed ?? 1,
      overlay,
      hasSelectedTool: selectedTool !== null,
      hasSelection: selection !== null || overlaySample !== null,
      modalOpen: engineState === null || blockingModalOpen,
    },
    {
      onSetSpeed: setSpeed,
      onToggleBuildMode: toggleMode,
      onCancelTool: onToolCancel,
      onDeselect: () => {
        setSelection(null)
        setOverlaySample(null)
      },
      onSetOverlay: changeOverlay,
      onToggleMute: toggleMute,
      onToggleFinancials: toggleFinancials,
      onToggleToastHistory: toggleToastHistory,
      onToggleHelp: toggleShortcutHelp,
    },
  )

  // Reachability fields are cached per selected venue and tower structure.
  const catchmentField = catchmentFieldForSelection(engineState, selection)

  if (!engineState) {
    return (
      <div className="fixed inset-0 touch-none overflow-hidden bg-slate-950 text-white">
        <NewGameOverlay
          slots={slotSummaries}
          onStart={startGame}
          onResume={resumeGame}
          onImport={importToSlot}
          startError={saveMessage?.kind === 'error' ? saveMessage.text : undefined}
          otherTabSlots={otherTabSlots}
          onTakeOverSlot={takeOverLocalSlot}
        />
      </div>
    )
  }

  const renderPoolUtilization = measureDynamicPoolUtilization(engineState, STYLE_GATE_PERSON_CAP)
  const occupiedFloors = floorRangeForState(engineState)
  const inspectorVisible = selection !== null || overlaySample !== null
  const activeAlert = engineState.activeBombThreat !== null || engineState.activeFire !== null || engineState.activeRequest !== null
  const incidentFloors = [
    ...(engineState.activeBombThreat ? [{ floor: engineState.activeBombThreat.floor, kind: 'bomb' as const }] : []),
    ...(engineState.activeFire ? [{ floor: engineState.activeFire.floor, kind: 'fire' as const }] : []),
  ]

  const secondaryActions = (close: () => void): ReactElement => (
    <>
      <button
        type="button"
        onClick={toggleFinancials}
        title={t('Shortcut: F')}
        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold shadow ${HUD_TOOLBAR_BUTTON}`}
      >
        <span>{t('Financials')}</span>
        <kbd className="rounded bg-black/25 px-1 text-[10px]">F</kbd>
      </button>
      <button
        ref={inventoryButtonRef}
        type="button"
        onClick={() => { close(); setShowInventory(true) }}
        className={`rounded-md px-3 py-1.5 text-sm font-semibold shadow ${HUD_TOOLBAR_BUTTON}`}
      >
        {t('Inventory')}
      </button>
      <button
        ref={saveLoadButtonRef}
        type="button"
        onClick={(event) => openSaves(event, close)}
        className={`rounded-md px-3 py-1.5 text-sm font-semibold shadow ${HUD_TOOLBAR_BUTTON}`}
      >
        {t('Saves')}
      </button>
      <button
        type="button"
        onClick={() => { close(); saveCurrentTowerAndExit() }}
        className={`rounded-md px-3 py-1.5 text-sm font-semibold shadow ${HUD_TOOLBAR_SAVE_BUTTON}`}
      >
        {t('Save & Exit')}
      </button>
      <ToastHistoryButton count={toastHistory.length} open={showToastHistory} onToggle={() => { close(); toggleToastHistory() }} />
    </>
  )
  const displayControl = (
    <DisplaySettings
      inline={narrowHud}
      paletteMode={presentation.diagnosticPalette}
      motion={presentation.motion}
      motionReduced={presentation.motionReduced}
      onSetPaletteMode={presentation.setDiagnosticPalette}
      onSetMotion={presentation.setMotion}
    />
  )
  const soundAndHelp = (close: () => void): ReactElement => (
    <>
      <div className={`inline-flex items-center gap-2 rounded-md px-2.5 py-1.5 shadow ${HUD_TOOLBAR_BUTTON}`}>
        <SoundToggle muted={muted} onMutedChange={toggleMute} title={t('Shortcut: M')} className="inline-flex h-auto w-auto items-center gap-1.5 rounded-none text-sm hover:opacity-80">
          <span>{narrowHud ? muted ? t('Unmute') : t('Mute') : muted ? '🔇' : '🔊'}</span>
          <kbd className="hidden rounded bg-black/25 px-1 text-[10px] sm:inline">M</kbd>
        </SoundToggle>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={level}
          onChange={(e) => setLevel(Number.parseFloat(e.target.value))}
          aria-label={t('Master volume')}
          title={t('Master volume')}
          className="h-11 w-16 cursor-pointer sm:h-1 accent-sky-400"
        />
      </div>
      <button
        type="button"
        onClick={() => { close(); toggleShortcutHelp() }}
        aria-label={t('Keyboard shortcuts')}
        title={t('Keyboard shortcuts (?)')}
        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-semibold shadow ${HUD_TOOLBAR_BUTTON}`}
      >
        {narrowHud ? <span>{t('Help')}</span> : <kbd className="rounded bg-black/25 px-1 text-[10px]">?</kbd>}
      </button>
    </>
  )
  const closeMore = (): void => {
    setShowMore(false)
    setShowFinancials(false)
  }

  return (
    <div className="fixed inset-0 touch-none overflow-hidden bg-slate-950 text-white" data-map-id={engineState.mapId}>
      <div className="absolute inset-0">
        <TowerScene
          key={runId}
          engineState={engineState}
          commandQueueRef={commandQueueRef}
          buildToolRef={buildToolRef}
          onSnapshot={onSnapshot}
          onEvents={onEvents}
          onPlaceCommand={enqueue}
          onSelectTile={onSelectTile}
          onOverlaySample={setOverlaySample}
          onViewportChange={setCameraViewport}
          onRenderMetrics={handleRenderMetrics}
          onToggleStop={enqueue}
          onToolCancel={onToolCancel}
          onController={onSceneController}
          onExit={saveCurrentTowerAndExit}
          paused={blockingModalOpen}
          overlay={overlay}
          catchmentField={catchmentField}
        />
      </div>

      {snapshot && (
        <div
          ref={topHudRef}
          className={`pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-wrap items-start justify-between gap-2 p-2 ${
            activeAlert ? 'max-h-[calc(100vh-12rem)] overflow-y-auto' : ''
          }`}
        >
          <div className="pointer-events-auto">
            <TopBar snapshot={snapshot} />
            <div className="mt-2">
              <RenderPoolReadout utilization={renderPoolUtilization} metrics={renderMetrics} />
            </div>
            {!visualTestMode && (
              // On phones, reserve this row before the first save so controls never jump under a finger.
              <div data-testid="save-health-row" className="mt-2 min-h-[26px] sm:min-h-0">
                <SaveHealthReadout health={autosave.health} now={saveHealthNow} />
              </div>
            )}
            {!visualTestMode && !narrowHud && <GettingStarted snapshot={snapshot} />}
            {!visualTestMode && <ObservationDeckHint snapshot={snapshot} />}
          </div>
          <div className="pointer-events-none flex w-full max-w-full flex-wrap items-start justify-start gap-2 sm:w-auto sm:justify-end [&>*]:pointer-events-auto">
            <SpeedControls
              speed={snapshot.speed}
              fastMode={snapshot.fastMode}
              fastModeActive={snapshot.fastModeActive}
              onSetSpeed={setSpeed}
              onSetFastMode={setFastMode}
            />
            <button
              type="button"
              onClick={toggleMode}
              title={t('Shortcut: B')}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold shadow sm:min-h-0 ${
                mode === 'build' ? 'bg-amber-500 text-black' : HUD_TOOLBAR_BUTTON
              }`}
            >
              <span>{mode === 'build' ? t('Done') : t('Build')}</span>
              <kbd className="hidden rounded bg-black/25 px-1 text-[10px] sm:inline">B</kbd>
            </button>
            {narrowHud && !visualTestMode && <GettingStarted snapshot={snapshot} />}
            {narrowHud ? (
              <button
                ref={moreButtonRef}
                type="button"
                aria-haspopup="dialog"
                aria-expanded={showMore}
                onClick={() => setShowMore(true)}
                className={`min-h-11 min-w-11 rounded-md px-3 text-sm font-semibold shadow ${HUD_TOOLBAR_BUTTON}`}
              >
                {t('More')}
              </button>
            ) : secondaryActions(() => {})}
            <OverlayToggles overlay={overlay} onSetOverlay={changeOverlay} paletteMode={presentation.diagnosticPalette} />
            {!narrowHud && displayControl}
            <FullscreenIconButton className={`rounded-md shadow ${HUD_TOOLBAR_BUTTON}`} iconClassName="size-4" />
            {!narrowHud && soundAndHelp(() => {})}
          </div>
        </div>
      )}

      {blockingModalOpen && snapshot && (
        <div
          className="pointer-events-none absolute inset-x-0 top-2 z-40 flex justify-center"
          data-testid="paused-indicator"
          role="status"
        >
          <span className="rounded-full border border-sky-400/50 bg-slate-950/90 px-3 py-1 text-[12px] font-bold text-sky-100 shadow-lg">
            {t('Paused — the tower resumes when you close this')}
          </span>
        </div>
      )}

      {mode === 'build' && snapshot && (
        <div
          className="absolute left-2 top-16 z-10 overflow-y-auto sm:overflow-visible"
          style={narrowHud ? { top: incidentStackTop, maxHeight: `calc(100dvh - ${incidentStackTop + 8}px)` } : undefined}
        >
          <BuildPalette
            maxStarReached={snapshot.maxStarReached}
            mapId={engineState.mapId}
            selectedTool={selectedTool}
            onSelectTool={selectTool}
          />
        </div>
      )}

      {cameraViewport && (
        <div
          className={`pointer-events-auto absolute bottom-2 right-2 z-[5] sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 ${
            inspectorVisible ? 'sm:right-[21rem]' : 'sm:right-2'
          }`}
        >
          <div className="flex flex-col items-end gap-2">
            <CameraControls onZoomIn={zoomIn} onZoomOut={zoomOut} onFitTower={fitTower} />
            <FloorNavigator
              incidents={incidentFloors}
              occupied={occupiedFloors}
              viewport={cameraViewport}
              floorRange={getMap(engineState.mapId).floorRange}
              onGoToFloor={goToFloor}
            />
            <TowerIssuesNavigator
              units={engineState.units}
              shafts={engineState.shafts}
              onSelectUnit={(unitId) => {
                const unit = engineState.units.find((candidate) => candidate.id === unitId)
                if (unit) {
                  setSelection({ type: 'unit', unit })
                }
              }}
              onSelectShaft={(shaftId) => {
                const shaft = engineState.shafts.find((candidate) => candidate.id === shaftId)
                if (shaft) {
                  setSelection({ type: 'shaft', shaft })
                }
              }}
              onViewFloor={goToFloor}
            />
          </div>
        </div>
      )}

      {inspectorVisible && (
        <div
          ref={inspectorPanelRef}
          tabIndex={-1}
          aria-label={t('Item inspector')}
          className="absolute bottom-2 left-2 right-16 z-10 max-h-[42vh] w-auto overflow-y-auto focus-visible:outline-2 focus-visible:outline-sky-300 sm:left-auto sm:right-2 sm:top-16 sm:max-h-none sm:w-80"
        >
          <InspectPanel
            selection={selection}
            currentDay={engineState.clock.day}
            overlaySample={overlaySample}
            maxStarReached={engineState.maxStarReached}
            vipRecords={engineState.vips}
            evalBreakdown={
              selection?.type === 'unit' && !isSlabFamily(selection.unit.kind)
                ? evalBreakdown(engineState, selection.unit)
                : undefined
            }
            routedToLobby={
              selection?.type === 'unit' && !isSlabFamily(selection.unit.kind)
                ? hasRouteToLobby(engineState, selection.unit, { bypassCache: true })
                : undefined
            }
            lobbyHeight={engineState.lobbyHeight}
            mapId={engineState.mapId}
            onSetRentTier={(unitId, tier) => enqueue({ type: 'setRentTier', unitId, tier })}
            onApplyUpgrade={(unitId, upgradeId) => enqueue({ type: 'applyUpgrade', unitId, upgradeId })}
            onDemolish={onDemolish}
            onAddCar={(shaftId) => enqueue({ type: 'addCar', shaftId })}
            onSetStopEnabled={(shaftId, floor, enabled) => enqueue({ type: 'setStopEnabled', shaftId, floor, enabled })}
            onSetProgram={(shaftId, program) => enqueue({ type: 'setShaftProgram', shaftId, program })}
            onSetCarHomeFloor={(shaftId, carIndex, floor) => enqueue({ type: 'setCarHomeFloor', shaftId, carIndex, floor })}
            onPestControl={(unitId) => enqueue({ type: 'pestControl', unitId })}
            onRepair={(unitId) => enqueue({ type: 'repairUnit', unitId })}
          />
        </div>
      )}

      {activeAlert && (
        <div
          className="pointer-events-none absolute inset-x-0 bottom-2 z-30 flex flex-col items-start gap-2 overflow-y-auto pl-2 pr-16 sm:items-center sm:px-0"
          style={{ top: incidentStackTop }}
        >
          {engineState.activeBombThreat && (
            <IncidentBanner
              threat={engineState.activeBombThreat}
              hasSecurityOffice={engineState.units.some((u) => u.kind === 'securityOffice' && !u.offline)}
              onResolve={(choice) => enqueue({ type: 'resolveBombThreat', choice })}
              onViewFloor={goToFloor}
            />
          )}
          {engineState.activeFire && (
            <FireBanner
              fire={engineState.activeFire}
              onRespond={(choice) => enqueue({ type: 'respondToFire', choice })}
              onViewFloor={goToFloor}
            />
          )}
          {engineState.activeRequest && <TenantRequestCard request={engineState.activeRequest} onViewFloor={goToFloor} />}
        </div>
      )}

      {narrowHud && showMore && (
        <MoreSheet onClose={closeMore} onRestoreFocus={() => moreButtonRef.current?.focus()}>
          {(close) => (
            <>
              {secondaryActions(close)}
              {displayControl}
              {soundAndHelp(close)}
              {showFinancials && (
                <div className="w-full">
                  <FinancialsPanel ledgerHistory={engineState.ledgerHistory} ledgerToday={engineState.ledgerToday} loans={engineState.loans} />
                </div>
              )}
            </>
          )}
        </MoreSheet>
      )}

      {showFinancials && !narrowHud && (
        <div className="absolute inset-x-4 top-16 z-20 mx-auto max-h-[70vh] max-w-3xl overflow-y-auto">
          <FinancialsPanel
            ledgerHistory={engineState.ledgerHistory}
            ledgerToday={engineState.ledgerToday}
            loans={engineState.loans}
          />
        </div>
      )}

      {showToastHistory && (
        <div hidden={blockingModalOpen}>
          <ToastHistoryDrawer history={toastHistory} onClose={() => setShowToastHistory(false)} />
        </div>
      )}

      {showInventory && (
        <TowerInventory
          units={engineState.units}
          shafts={engineState.shafts}
          onClose={() => setShowInventory(false)}
          onSelectUnit={(unitId) => {
            const unit = engineStateRef.current?.units.find((candidate) => candidate.id === unitId)
            if (unit) {
              setSelection({ type: 'unit', unit })
              setOverlaySample(null)
            }
          }}
          onSelectShaft={(shaftId) => {
            const shaft = engineStateRef.current?.shafts.find((candidate) => candidate.id === shaftId)
            if (shaft) {
              setSelection({ type: 'shaft', shaft })
              setOverlaySample(null)
            }
          }}
          onViewFloor={goToFloor}
          onFocusInspector={() => requestAnimationFrame(() => inspectorPanelRef.current?.focus())}
          onRestoreFocus={() => (narrowHud ? moreButtonRef.current : inventoryButtonRef.current)?.focus()}
        />
      )}

      {showSaveLoad && (
        <SaveLoadOverlay
          slots={slotSummaries}
          activeSlotId={activeSlotId}
          canSave={engineState !== null}
          exportText={exportText}
          challengeCode={encodeChallengeCode({
            seed: engineState.seed,
            lobbyHeight: engineState.lobbyHeight,
            mapId: engineState.mapId,
          })}
          message={saveMessage}
          disastersEnabled={snapshot?.disastersEnabled ?? engineState.options.disastersEnabled}
          onClose={() => setShowSaveLoad(false)}
          onSave={saveToSlot}
          onLoad={loadFromSlot}
          onExport={exportSlot}
          onImport={importToSlot}
          onClear={clearSlot}
          onSetDisastersEnabled={setDisastersEnabled}
          onRestoreFocus={restoreSaveLoadFocus}
          otherTabSlots={otherTabSlots}
          onTakeOverSlot={takeOverLocalSlot}
          cloudEnabled={cloud.enabled}
          cloudSlots={cloud.slots}
          onCloudRestore={restoreFromCloud}
          onTakeOver={takeOverCloudSlot}
          onCloudRetry={cloud.retry}
          onCloudDeleteRetry={retryCloudDeletion}
        />
      )}

      {snapshot?.pendingLoanPrompt && (
        <LoanDialog
          prompt={snapshot.pendingLoanPrompt}
          queuedBuilds={engineState.pendingLoanCommands.length}
          hasLoans={engineState.loans.length > 0}
          onAccept={(amount) => enqueue({ type: 'acceptLoan', amount })}
          onDecline={() => enqueue({ type: 'declineLoan' })}
        />
      )}

      {showTowerCard && snapshot && (
        <TowerComplete
          daysElapsed={snapshot.day}
          population={snapshot.population}
          funds={snapshot.funds}
          endgameKind={snapshot.endgame.kind}
          onDismiss={() => setShowTowerCard(false)}
        />
      )}

      {showShortcutHelp && <ShortcutHelpOverlay onClose={() => setShowShortcutHelp(false)} />}

      <Toasts historyOpen={showToastHistory} toasts={toasts} onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))} />
    </div>
  )
}
