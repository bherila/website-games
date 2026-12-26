import currency from 'currency.js'
import { type ChangeEvent, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent, type ReactElement, useCallback, useEffect, useRef, useState } from 'react'

import { currentLocale } from '@/i18n/locale'
import { msg, t } from '@/i18n/translate'

import type { CloudSlotStatus, CloudSlotView } from '../cloudSync'
import type { SandboxSlotSummary } from '../gameProgress'
import { SANDBOX_SLOT_IDS, type SandboxSlotId } from '../gameTypes'
import { ChallengeCodeCard } from '../hud/ChallengeCodeCard'
import { DestructiveActionConfirmation } from './DestructiveActionConfirmation'
import { readTowerSaveFile } from './importSaveFile'
import { LocalSlotTakeover } from './LocalSlotTakeover'

type PendingSaveAction =
  | { type: 'replaceCloud'; slotId: SandboxSlotId; revision: string; incarnation: string | null }
  | { type: 'save' | 'load' | 'clear' | 'restore'; slotId: SandboxSlotId; revision?: string }
  | { type: 'import'; slotId: SandboxSlotId; raw: string }

interface SaveLoadOverlayProps {
  slots: SandboxSlotSummary[]
  activeSlotId: SandboxSlotId
  canSave: boolean
  exportText: string
  /** Shareable code for the tower currently in play; omitted on the title card. */
  challengeCode?: string
  message: { kind: 'success' | 'error'; text: string } | null
  disastersEnabled: boolean
  onClose: () => void
  onSave: (slotId: SandboxSlotId) => void
  onLoad: (slotId: SandboxSlotId) => void
  onExport: (slotId: SandboxSlotId) => void
  onImport: (slotId: SandboxSlotId, raw: string) => void
  onClear: (slotId: SandboxSlotId, revision?: string) => void
  onSetDisastersEnabled: (enabled: boolean) => void
  onRestoreFocus?: () => void
  otherTabSlots?: readonly SandboxSlotId[]
  onTakeOverSlot?: (slotId: SandboxSlotId) => void
  cloudEnabled?: boolean
  cloudSlots?: Record<SandboxSlotId, CloudSlotView>
  onCloudRestore?: (slotId: SandboxSlotId, revision?: string) => void
  onTakeOver?: (slotId: SandboxSlotId) => void
  /** Re-attempt a failed or behind cloud mirror. */
  onCloudRetry?: (slotId: SandboxSlotId, revision?: string, incarnation?: string | null) => void
  onCloudDeleteRetry?: (slotId: SandboxSlotId) => void
}

const CLOUD_STATUS_COPY: Record<CloudSlotStatus, { label: string; className: string }> = {
  changed: { label: msg('Cloud: changed — choose which copy to keep'), className: 'text-amber-200' },
  upgrade: { label: msg('Cloud: reload required — tower kept in this browser'), className: 'text-amber-200' },
  synced: { label: msg('Cloud: synced'), className: 'text-emerald-200' },
  matched: { label: msg('Cloud: matched on last check'), className: 'text-emerald-200' },
  unverified: { label: msg('Cloud: not verified'), className: 'text-amber-200' },
  different: { label: msg('Cloud: copies differ'), className: 'text-amber-200' },
  pushing: { label: msg('Cloud: saving…'), className: 'text-sky-200' },
  stale: { label: msg('Cloud: not compared'), className: 'text-amber-200' },
  failed: { label: msg('Cloud: save failed'), className: 'text-red-200' },
  tooLarge: { label: msg('Cloud: too large — local only'), className: 'text-amber-200' },
  localOnly: { label: msg('Cloud: local only'), className: 'text-white/50' },
  cloudAvailable: { label: msg('Cloud save available'), className: 'text-sky-200' },
  conflict: { label: msg('Open on another device — read-only'), className: 'text-amber-200' },
  checking: { label: msg('Cloud: checking…'), className: 'text-white/50' },
  offline: { label: msg('Cloud: offline'), className: 'text-white/50' },
}

/** Extra explanation for the states a player would otherwise have to guess at. */
const CLOUD_STATUS_DETAIL: Partial<Record<CloudSlotStatus, string>> = {
  changed: msg('Cloud saving is paused to protect another version. Restore it, or explicitly replace the displayed cloud copy with this browser save.'),
  stale: msg('The cloud copy has not been compared with this browser. Retry to mirror the current browser save.'),
  unverified: msg('The cloud result could not be verified. Retry to mirror the current browser save.'),
  different: msg('The cloud copy differs from this browser. Retry to mirror the current browser save.'),
  failed: msg('Your tower is saved in this browser. The cloud mirror could not be confirmed.'),
  tooLarge: msg('This tower exceeds the cloud size limit. It stays saved in this browser.'),
}

function slotSummary(slot: SandboxSlotSummary): string {
  if (slot.loadFailure === 'unknownMap') {
    return t('Requires a newer version to load')
  }
  if (!slot.saved) {
    return t('Empty')
  }

  return t('Day :day · :stars · :population pop · :funds', {
    day: slot.day ?? 0,
    stars: '★'.repeat(slot.star ?? 1),
    population: slot.population ?? 0,
    funds: currency(slot.funds ?? 0, { precision: 0 }).format(),
  })
}

function slotHasStoredData(slot: SandboxSlotSummary): boolean {
  return slot.saved || slot.loadFailure === 'unknownMap'
}

function actionCopy(action: PendingSaveAction, slot: SandboxSlotSummary, cloudEnabled: boolean): { confirmLabel: string; description: string; title: string } {
  switch (action.type) {
    case 'replaceCloud':
      return { title: t('Replace the cloud copy of :slot?', { slot: t(slot.label) }), description: t('The displayed account cloud backup will be replaced by the tower saved in this browser. A newer cloud change will cancel this replacement.'), confirmLabel: t('Replace cloud backup') }
    case 'save':
      return {
        title: t('Overwrite :slot?', { slot: t(slot.label) }),
        description: t('The existing tower in this slot will be replaced by the current tower.'),
        confirmLabel: t('Overwrite save'),
      }
    case 'load':
      return {
        title: t('Load :slot?', { slot: t(slot.label) }),
        description: t('Unsaved changes in the current tower will be discarded.'),
        confirmLabel: t('Load tower'),
      }
    case 'clear':
      return {
        title: t('Clear :slot?', { slot: t(slot.label) }),
        description: cloudEnabled
          ? t("This saved tower will be permanently removed from browser storage and your account's cloud copy will be deleted.")
          : t('This saved tower will be permanently removed from browser storage.'),
        confirmLabel: t('Clear slot'),
      }
    case 'restore':
      return {
        title: t('Replace :slot with the cloud save?', { slot: t(slot.label) }),
        description: t('The existing tower in this browser slot will be replaced by the cloud tower.'),
        confirmLabel: t('Restore and replace'),
      }
    case 'import':
      return {
        title: t('Replace :slot with imported data?', { slot: t(slot.label) }),
        description: t('The existing tower in this slot will be replaced by the imported tower.'),
        confirmLabel: t('Import and replace'),
      }
  }
}

interface CloudSlotStatusRowProps {
  slotId: SandboxSlotId
  view: CloudSlotView
  onCloudRestore: ((slotId: SandboxSlotId, event: MouseEvent<HTMLButtonElement>) => void) | undefined
  onTakeOver: ((slotId: SandboxSlotId) => void) | undefined
  onCloudRetry: ((slotId: SandboxSlotId, event: MouseEvent<HTMLButtonElement>) => void) | undefined
  onCloudDeleteRetry: ((slotId: SandboxSlotId) => void) | undefined
}

function CloudSlotStatusRow({ slotId, view, onCloudRestore, onTakeOver, onCloudRetry, onCloudDeleteRetry }: CloudSlotStatusRowProps): ReactElement {
  const deletion = view.deletion ?? 'idle'
  const copy = deletion === 'pending' ? { label: msg('Cloud: deleting…'), className: 'text-sky-200' }
    : deletion === 'failed' ? { label: msg('Cloud: deletion unconfirmed'), className: 'text-red-200' }
      : deletion === 'deleted' ? { label: msg('Cloud: deleted'), className: 'text-emerald-200' }
        : CLOUD_STATUS_COPY[view.status]
  const statusDetail = CLOUD_STATUS_DETAIL[view.status]
  const detail = deletion === 'failed'
    ? view.status === 'changed' ? t('The cloud copy changed after Clear. It was kept. Use Clear again to review and confirm a new deletion.') : t('This browser slot was cleared. Cloud deletion could not be confirmed; retry to finish.')
    : deletion === 'idle' && view.status === 'matched' && view.matchedAt !== null
      ? t('The cloud copy matched this browser at :time.', { time: new Date(view.matchedAt).toLocaleTimeString(currentLocale(), { hour: '2-digit', minute: '2-digit' }) })
      : deletion === 'idle' ? statusDetail && t(statusDetail) : undefined

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-white/10 pt-2">
      <span role={deletion === 'failed' ? 'alert' : 'status'} data-testid={`cloud-status-${slotId}`} className={`text-[11px] font-semibold ${copy.className}`}>
        {t(copy.label)}
      </span>
      {deletion === 'failed' && view.status !== 'changed' && onCloudDeleteRetry && (
        <button type="button" data-testid={`cloud-delete-retry-${slotId}`} onClick={() => onCloudDeleteRetry(slotId)}
          className="rounded bg-red-500/20 px-2 py-1 text-sm font-bold text-red-100 hover:bg-red-500/35">
          {t('Retry cloud deletion')}
        </button>
      )}
      {deletion === 'idle' && view.canRetry && onCloudRetry && (
        <button
          type="button"
          data-testid={`cloud-retry-${slotId}`}
          onClick={(event) => onCloudRetry(slotId, event)}
          className="rounded bg-white/10 px-2 py-0.5 text-[11px] font-bold text-white/85 hover:bg-white/20"
        >
          {view.status === 'changed' ? t('Replace cloud…') : t('Retry')}
        </button>
      )}
      {detail && (
        <span className="w-full text-[10px] text-white/60" data-testid={`cloud-detail-${slotId}`}>
          {detail}
        </span>
      )}
      {deletion === 'idle' && view.canRestore && onCloudRestore && (
        <button
          type="button"
          data-testid={`cloud-restore-${slotId}`}
          onClick={(event) => onCloudRestore(slotId, event)}
          className="rounded bg-sky-500/25 px-2 py-0.5 text-[11px] font-bold text-sky-100 hover:bg-sky-500/40"
        >
          {t('Restore from cloud')}
        </button>
      )}
      {deletion === 'idle' && view.conflict !== null && onTakeOver && (
        <button
          type="button"
          data-testid={`cloud-takeover-${slotId}`}
          onClick={() => onTakeOver(slotId)}
          className="rounded bg-amber-500/80 px-2 py-0.5 text-[11px] font-bold text-slate-950 hover:bg-amber-400"
        >
          {t('Take over')}
        </button>
      )}
    </div>
  )
}

export function SaveLoadOverlay({
  slots,
  activeSlotId,
  canSave,
  exportText,
  challengeCode,
  message,
  disastersEnabled,
  onClose,
  onSave,
  onLoad,
  onExport,
  onImport,
  onClear,
  onSetDisastersEnabled,
  onRestoreFocus,
  otherTabSlots = [],
  onTakeOverSlot,
  cloudEnabled = false,
  cloudSlots,
  onCloudRestore,
  onTakeOver,
  onCloudRetry,
  onCloudDeleteRetry,
}: SaveLoadOverlayProps): ReactElement {
  const [importSlotId, setImportSlotId] = useState<SandboxSlotId>('slot-a')
  const [importPayload, setImportPayload] = useState('')
  const [pendingAction, setPendingAction] = useState<PendingSaveAction | null>(null)
  const [exportCopyResult, setExportCopyResult] = useState<{ state: 'copied' | 'failed'; text: string } | null>(null)
  const [importFileError, setImportFileError] = useState(false)
  const confirmationTriggerRef = useRef<HTMLButtonElement | null>(null)
  const dialogRef = useRef<HTMLElement | null>(null)
  const closeButtonRef = useRef<HTMLButtonElement | null>(null)
  const exportRef = useRef<HTMLTextAreaElement | null>(null)
  const onCloseRef = useRef(onClose)
  const onRestoreFocusRef = useRef(onRestoreFocus)
  const focusRestoredRef = useRef(false)
  const exportCopyState = exportCopyResult?.text === exportText ? exportCopyResult.state : 'idle'

  useEffect(() => {
    onCloseRef.current = onClose
    onRestoreFocusRef.current = onRestoreFocus
  }, [onClose, onRestoreFocus])

  const restoreFocus = useCallback((): void => {
    if (!focusRestoredRef.current) {
      focusRestoredRef.current = true
      onRestoreFocusRef.current?.()
    }
  }, [])

  const close = useCallback((): void => {
    onCloseRef.current()
    restoreFocus()
  }, [restoreFocus])

  useEffect(() => {
    // Strict Mode replays setup → cleanup → setup in development. Re-arm the
    // guard so the later real close/unmount still restores focus.
    focusRestoredRef.current = false
    closeButtonRef.current?.focus()
    return restoreFocus
  }, [restoreFocus])

  const trapTabKey = (event: ReactKeyboardEvent<HTMLElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      close()
      return
    }
    if (event.key !== 'Tab') {
      return
    }
    const dialog = dialogRef.current
    if (!dialog) {
      return
    }
    const focusable = [...dialog.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
    )].filter((element) => element.getAttribute('aria-hidden') !== 'true')
    const first = focusable[0]
    const last = focusable.at(-1)
    if (!first || !last) {
      event.preventDefault()
      return
    }
    if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
      event.preventDefault()
      first.focus()
    }
  }

  const copyExport = useCallback((): void => {
    exportRef.current?.focus()
    exportRef.current?.select()
    void (async () => {
      try {
        if (!navigator.clipboard) {
          throw new Error('clipboard unavailable')
        }
        await navigator.clipboard.writeText(exportText)
        setExportCopyResult({ state: 'copied', text: exportText })
      } catch {
        setExportCopyResult({ state: 'failed', text: exportText })
      }
    })()
  }, [exportText])

  const downloadExport = useCallback((): void => {
    const objectUrl = URL.createObjectURL(new Blob([exportText], { type: 'application/json' }))
    const anchor = document.createElement('a')
    anchor.href = objectUrl
    anchor.download = 'tower-throwback-save.json'
    document.body.append(anchor)
    try {
      anchor.click()
    } finally {
      anchor.remove()
      URL.revokeObjectURL(objectUrl)
    }
  }, [exportText])

  const slotFor = (slotId: SandboxSlotId): SandboxSlotSummary =>
    slots.find((slot) => slot.id === slotId) ?? { id: slotId, label: slotId, saved: false, loadFailure: null, day: null, star: null, population: null, funds: null }

  const executeAction = (action: PendingSaveAction): void => {
    switch (action.type) {
      case 'replaceCloud':
        onCloudRetry?.(action.slotId, action.revision, action.incarnation)
        break
      case 'save':
        onSave(action.slotId)
        break
      case 'load':
        onLoad(action.slotId)
        break
      case 'clear':
        if (action.revision === undefined) onClear(action.slotId)
        else onClear(action.slotId, action.revision)
        break
      case 'restore':
        if (action.revision === undefined) onCloudRestore?.(action.slotId)
        else onCloudRestore?.(action.slotId, action.revision)
        break
      case 'import':
        onImport(action.slotId, action.raw)
        break
    }
  }

  const requestAction = (action: PendingSaveAction, event: MouseEvent<HTMLButtonElement>): void => {
    if ((action.type === 'clear' || action.type === 'restore') && cloudEnabled) action = { ...action, revision: cloudSlots?.[action.slotId].revision ?? 'absent' }
    const slot = slotFor(action.slotId)
    const destructive = action.type === 'replaceCloud' || action.type === 'load' || action.type === 'clear' || slotHasStoredData(slot)
    if (!destructive) {
      executeAction(action)
      return
    }
    confirmationTriggerRef.current = event.currentTarget
    setPendingAction(action)
  }

  const closeConfirmation = (): void => {
    setPendingAction(null)
    confirmationTriggerRef.current?.focus()
    confirmationTriggerRef.current = null
  }

  const confirmAction = (): void => {
    if (pendingAction) {
      executeAction(pendingAction)
    }
    closeConfirmation()
  }

  const loadImportFile = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) {
      return
    }

    void readTowerSaveFile(file)
      .then((payload) => {
        setImportPayload(payload)
        setImportFileError(false)
      })
      .catch(() => setImportFileError(true))
  }

  const pendingSlot = pendingAction ? slotFor(pendingAction.slotId) : null
  const pendingCopy = pendingAction && pendingSlot ? actionCopy(pendingAction, pendingSlot, cloudEnabled) : null

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/85 p-4">
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="save-load-title"
        onKeyDown={trapTabKey}
        className="flex max-h-[90vh] w-[42rem] flex-col gap-4 overflow-y-auto rounded-2xl bg-slate-900 p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-4">
          <h2 id="save-load-title" className="text-xl font-black tracking-tight">{t('Save / Load')}</h2>
          <button
            ref={closeButtonRef}
            type="button"
            aria-label={t('Close save overlay')}
            onClick={close}
            className="rounded-md bg-white/10 px-2.5 py-1 text-sm font-bold text-white/80 hover:bg-white/20"
          >
            {t('Close')}
          </button>
        </div>

        {message && (
          <div
            data-testid="save-message"
            className={`rounded px-3 py-2 text-sm ${message.kind === 'success' ? 'bg-emerald-500/15 text-emerald-100' : 'bg-red-500/15 text-red-100'}`}
          >
            {message.text}
          </div>
        )}

        {pendingAction && pendingCopy && (
          <DestructiveActionConfirmation
            title={pendingCopy.title}
            description={pendingCopy.description}
            confirmLabel={pendingCopy.confirmLabel}
            onConfirm={confirmAction}
            onCancel={closeConfirmation}
          />
        )}

        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-white/10 bg-white/5 p-3">
          <input
            type="checkbox"
            data-testid="disasters-toggle"
            checked={disastersEnabled}
            onChange={(event) => onSetDisastersEnabled(event.target.checked)}
            className="mt-0.5 size-4 accent-amber-400"
          />
          <span>
            <span className="block font-bold">{disastersEnabled ? t('Disasters: on') : t('Disasters: off')}</span>
            <span className="block text-[12px] text-white/60">{t('Bomb threats, fires, and new infestations')}</span>
          </span>
        </label>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {slots.map((slot) => (
            <div key={slot.id} className="rounded-lg border border-white/10 bg-white/5 p-3" data-testid={`save-slot-${slot.id}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold">
                    {t(slot.label)}
                    {slot.id === activeSlotId && <span className="ml-2 rounded bg-emerald-400/20 px-1.5 py-0.5 text-[10px] text-emerald-100">{t('ACTIVE')}</span>}
                  </div>
                  <div className="text-[12px] text-white/60" data-testid={`slot-summary-${slot.id}`}>
                    {slotSummary(slot)}
                  </div>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  data-testid={`save-${slot.id}`}
                  disabled={!canSave || cloudSlots?.[slot.id].deletion === 'pending'}
                  onClick={(event) => requestAction({ type: 'save', slotId: slot.id }, event)}
                  className="rounded bg-emerald-500/25 px-2 py-1 text-[12px] font-bold text-emerald-100 hover:bg-emerald-500/40 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {t('Save')}
                </button>
                <button
                  type="button"
                  data-testid={`load-${slot.id}`}
                  disabled={!slot.saved || cloudSlots?.[slot.id].deletion === 'pending'}
                  onClick={(event) => requestAction({ type: 'load', slotId: slot.id }, event)}
                  className="rounded bg-sky-500/25 px-2 py-1 text-[12px] font-bold text-sky-100 hover:bg-sky-500/40 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {slot.loadFailure === 'unknownMap' ? t('Update required') : t('Load')}
                </button>
                <button
                  type="button"
                  data-testid={`export-${slot.id}`}
                  disabled={!slot.saved}
                  onClick={() => onExport(slot.id)}
                  className="rounded bg-white/10 px-2 py-1 text-[12px] font-bold text-white/75 hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {t('Export')}
                </button>
                <button
                  type="button"
                  data-testid={`clear-${slot.id}`}
                  disabled={cloudSlots?.[slot.id].deletion === 'pending' || (!slotHasStoredData(slot) && !slot.hasOwner && !(cloudEnabled && (cloudSlots?.[slot.id].canClear || cloudSlots?.[slot.id].canRestore)))}
                  onClick={(event) => requestAction({ type: 'clear', slotId: slot.id }, event)}
                  className="rounded bg-red-500/20 px-2 py-1 text-[12px] font-bold text-red-100 hover:bg-red-500/35 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {t('Clear')}
                </button>
              </div>
              {cloudSlots?.[slot.id].deletion !== 'pending' && otherTabSlots.includes(slot.id) && onTakeOverSlot && (
                <LocalSlotTakeover slotId={slot.id} label={t(slot.label)} onTakeOver={onTakeOverSlot} />
              )}
              {cloudEnabled && cloudSlots && (
                <CloudSlotStatusRow
                  slotId={slot.id}
                  view={cloudSlots[slot.id]}
                  onCloudRestore={onCloudRestore ? (slotId, event) => requestAction({ type: 'restore', slotId }, event) : undefined}
                  onTakeOver={onTakeOver}
                  onCloudRetry={onCloudRetry ? (slotId, event) => {
                    const view = cloudSlots[slotId]
                    if (view.status === 'changed' && view.revision) requestAction({ type: 'replaceCloud', slotId, revision: view.revision, incarnation: view.localIncarnation ?? null }, event)
                    else onCloudRetry(slotId)
                  } : undefined}
                  onCloudDeleteRetry={onCloudDeleteRetry}
                />
              )}
            </div>
          ))}
        </div>

        {challengeCode && <ChallengeCodeCard code={challengeCode} />}

        <div className="rounded-lg bg-white/5 p-3">
          <div className="pb-1 text-[10px] font-bold tracking-widest text-white/50">{t('EXPORT JSON')}</div>
          <textarea
            ref={exportRef}
            readOnly
            aria-label={t('Exported tower JSON')}
            data-testid="export-payload"
            value={exportText}
            className="h-28 w-full resize-none rounded bg-slate-950/70 p-2 font-mono text-[11px] text-white/75"
            placeholder={t('Choose Export on a saved slot.')}
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              data-testid="copy-export"
              disabled={exportText.length === 0}
              onClick={copyExport}
              className="rounded bg-white/10 px-3 py-1.5 text-[12px] font-bold text-white/85 hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {exportCopyState === 'copied' ? t('Copied') : exportCopyState === 'failed' ? t('Select & copy') : t('Copy JSON')}
            </button>
            <button
              type="button"
              data-testid="download-export"
              disabled={exportText.length === 0}
              onClick={downloadExport}
              className="rounded bg-sky-500/25 px-3 py-1.5 text-[12px] font-bold text-sky-100 hover:bg-sky-500/40 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t('Download JSON')}
            </button>
          </div>
        </div>

        <div className="rounded-lg bg-white/5 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
            <div className="text-[10px] font-bold tracking-widest text-white/50">{t('IMPORT JSON')}</div>
            <select
              aria-label={t('Import into slot')}
              data-testid="import-slot"
              value={importSlotId}
              onChange={(event) => setImportSlotId(event.target.value as SandboxSlotId)}
              className="rounded bg-slate-950/80 px-2 py-1 text-[12px] text-white"
            >
              {SANDBOX_SLOT_IDS.map((slotId) => (
                <option key={slotId} value={slotId} className="bg-slate-950">
                  {t(slots.find((slot) => slot.id === slotId)?.label ?? slotId)}
                </option>
              ))}
            </select>
          </div>
          <textarea
            aria-label={t('Tower JSON to import')}
            data-testid="import-payload"
            value={importPayload}
            onChange={(event) => setImportPayload(event.target.value)}
            className="h-28 w-full resize-none rounded bg-slate-950/70 p-2 font-mono text-[11px] text-white/75"
            placeholder={t('Paste exported tower JSON.')}
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer rounded bg-white/10 px-3 py-1.5 text-sm font-bold text-white/85 hover:bg-white/20 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-sky-300">
              {t('Choose JSON file')}
              <input
                type="file"
                accept=".json,application/json"
                data-testid="import-file"
                onChange={loadImportFile}
                className="sr-only"
              />
            </label>
            {importFileError && <span className="text-[12px] text-red-200">{t('Could not read that save file.')}</span>}
          </div>
          <button
            type="button"
            data-testid="import-save"
            disabled={importPayload.trim().length === 0 || cloudSlots?.[importSlotId].deletion === 'pending'}
            onClick={(event) => requestAction({ type: 'import', slotId: importSlotId, raw: importPayload }, event)}
            className="mt-2 rounded bg-amber-500/80 px-3 py-1.5 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t('Import to slot')}
          </button>
        </div>

        <p className="text-[12px] text-white/55">
          {t('Loads resume the full deterministic simulation, including active journeys, incidents, requests, ledgers, and scheduled work.')}
        </p>
      </section>
    </div>
  )
}
