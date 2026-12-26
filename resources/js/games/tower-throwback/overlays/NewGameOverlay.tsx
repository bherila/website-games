import currency from 'currency.js'
import { type ChangeEvent, type ReactElement, useRef, useState } from 'react'

import { msg, t } from '@/i18n/translate'

import { decodeChallengeCode, formatChallengeCode } from '../challengeCode'
import { allMaps, CITY_TOWER, getMap } from '../engine/maps'
import type { SandboxSlotSummary } from '../gameProgress'
import { SANDBOX_SLOT_IDS, type SandboxSlotId } from '../gameTypes'
import { DestructiveActionConfirmation } from './DestructiveActionConfirmation'
import { readTowerSaveFile } from './importSaveFile'
import { LocalSlotTakeover } from './LocalSlotTakeover'

interface ImportFeedback {
  kind: 'success' | 'error'
  text: string
}

interface NewGameOverlayProps {
  slots: SandboxSlotSummary[]
  /** `seed` omitted ⇒ pick a fresh one; supplied ⇒ replay a shared challenge. */
  onStart: (lobbyHeight: 1 | 2 | 3, seed?: number, mapId?: string) => void
  onResume: (slotId: SandboxSlotId) => void
  onImport: (slotId: SandboxSlotId, raw: string) => ImportFeedback
  startError?: string | undefined
  otherTabSlots?: readonly SandboxSlotId[]
  onTakeOverSlot?: (slotId: SandboxSlotId) => void
}

const LOBBY_CHOICES: Array<{ height: 1 | 2 | 3; name: string; note: string }> = [
  { height: 1, name: msg('Standard lobby'), note: msg('$300/tile · no bonus') },
  { height: 2, name: msg('Grand lobby'), note: msg('$600/tile · +3 desirability tower-wide') },
  { height: 3, name: msg('Super lobby'), note: msg('$900/tile · +6 desirability tower-wide') },
]

const CHALLENGE_READY: Record<1 | 2 | 3, string> = {
  1: msg('Ready — :map, standard lobby. Map and lobby choices are locked to this code.'),
  2: msg('Ready — :map, grand lobby. Map and lobby choices are locked to this code.'),
  3: msg('Ready — :map, super lobby. Map and lobby choices are locked to this code.'),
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

/** Title card: pick the permanent lobby height, or resume the saved tower. */
export function NewGameOverlay({ slots, onStart, onResume, onImport, startError, otherTabSlots = [], onTakeOverSlot }: NewGameOverlayProps): ReactElement {
  const [lobbyHeight, setLobbyHeight] = useState<1 | 2 | 3>(1)
  const [confirming, setConfirming] = useState(false)
  const [importSlotId, setImportSlotId] = useState<SandboxSlotId>('slot-a')
  const [importPayload, setImportPayload] = useState('')
  const [importFeedback, setImportFeedback] = useState<ImportFeedback | null>(null)
  const [confirmingImport, setConfirmingImport] = useState(false)
  const [challengeCode, setChallengeCode] = useState('')
  const maps = allMaps()
  const [mapId, setMapId] = useState(maps[0]?.id ?? CITY_TOWER.id)
  const importButtonRef = useRef<HTMLButtonElement | null>(null)
  const startButtonRef = useRef<HTMLButtonElement | null>(null)
  const autosave = slots.find((slot) => slot.id === 'autosave')
  const replacesAutosave = autosave?.saved === true || autosave?.loadFailure === 'unknownMap'
  const importSlot = slots.find((slot) => slot.id === importSlotId)

  const trimmedCode = challengeCode.trim()
  const decodedChallenge = trimmedCode.length > 0 ? decodeChallengeCode(trimmedCode) : null
  const challengeInvalid = trimmedCode.length > 0 && decodedChallenge === null
  const displayedMapId = decodedChallenge?.mapId ?? mapId
  const displayedLobbyHeight = decodedChallenge?.lobbyHeight ?? lobbyHeight

  const start = (): void => {
    // A code that is present but unreadable must never fall back to a random
    // tower — the player asked for a specific one.
    if (challengeInvalid) {
      return
    }
    if (replacesAutosave && !confirming) {
      setConfirming(true)
      return
    }
    if (decodedChallenge) {
      onStart(decodedChallenge.lobbyHeight, decodedChallenge.seed, decodedChallenge.mapId)
      return
    }
    onStart(lobbyHeight, undefined, mapId)
  }

  const runImport = (): void => {
    setImportFeedback(onImport(importSlotId, importPayload))
    setConfirmingImport(false)
    importButtonRef.current?.focus()
  }

  const requestImport = (): void => {
    if (importSlot?.saved || importSlot?.loadFailure === 'unknownMap') {
      setConfirmingImport(true)
      return
    }
    runImport()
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
        setImportFeedback(null)
      })
      .catch(() => {
        setImportFeedback({ kind: 'error', text: t('Could not read that save file.') })
      })
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/90 p-4">
      <div className="max-h-[90vh] w-[34rem] overflow-y-auto rounded-2xl bg-slate-900 p-6 shadow-2xl">
        <h1 className="text-center text-3xl font-black tracking-tight">{t('Tower Throwback')}</h1>
        <p className="mt-1 text-center text-sm text-white/60">{t('Grow an empty lot into a five-star skyscraper.')}</p>

        {maps.length > 1 && (
          <div className="mt-5">
            <div className="pb-2 text-[10px] font-bold tracking-widest text-white/50">{t('MAP')}</div>
            <div className="flex flex-wrap gap-2" role="group" aria-label={t('Map')}>
              {maps.map((map) => (
                <button
                  key={map.id}
                  type="button"
                  data-testid={`map-${map.id}`}
                  aria-pressed={displayedMapId === map.id}
                  disabled={decodedChallenge !== null}
                  onClick={() => setMapId(map.id)}
                  className={`flex-1 rounded-lg border p-2 text-left text-sm transition-colors ${
                    displayedMapId === map.id ? 'border-sky-400 bg-sky-500/20' : 'border-white/15 bg-white/5 hover:bg-white/10'
                  } disabled:cursor-not-allowed disabled:opacity-40`}
                >
                  <div className="font-bold">{t(map.name)}</div>
                  <div className="text-[11px] text-white/60">{t(map.blurb)}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-5">
          <div className="pb-2 text-[10px] font-bold tracking-widest text-white/50">
            {t('LOBBY HEIGHT — PERMANENT, CHOOSE WISELY')}
          </div>
          <div className="flex gap-2">
            {LOBBY_CHOICES.map((choice) => (
              <button
                key={choice.height}
                type="button"
                data-testid={`lobby-${choice.height}`}
                aria-pressed={displayedLobbyHeight === choice.height}
                disabled={decodedChallenge !== null}
                onClick={() => setLobbyHeight(choice.height)}
                className={`flex-1 rounded-lg border p-2 text-left text-sm transition-colors ${
                  displayedLobbyHeight === choice.height
                    ? 'border-emerald-400 bg-emerald-500/20'
                    : 'border-white/15 bg-white/5 hover:bg-white/10'
                } disabled:cursor-not-allowed disabled:opacity-40`}
              >
                <div className="font-bold">{t(choice.name)}</div>
                <div className="text-[11px] text-white/60">{t(choice.note)}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 rounded-lg bg-white/5 p-3">
          <label
            htmlFor="challenge-code"
            className="block pb-2 text-[10px] font-bold tracking-widest text-white/50"
          >
            {t('CHALLENGE CODE — OPTIONAL')}
          </label>
          <input
            id="challenge-code"
            data-testid="challenge-code"
            value={challengeCode}
            onChange={(event) => setChallengeCode(event.target.value)}
            placeholder={t("Paste a code to replay someone else's tower")}
            aria-invalid={challengeInvalid}
            aria-describedby="challenge-code-status"
            className={`w-full rounded bg-slate-950/70 px-2 py-1.5 font-mono text-[12px] uppercase text-white/85 placeholder:normal-case placeholder:font-sans placeholder:text-white/60 ${
              challengeInvalid ? 'ring-1 ring-red-400/70' : ''
            }`}
          />
          <div id="challenge-code-status" className="mt-1 text-[11px]" data-testid="challenge-code-status">
            {challengeInvalid ? (
              <span className="text-red-200">{t('That code is not valid. Check for a mistyped character.')}</span>
            ) : decodedChallenge ? (
              <span className="text-emerald-200">
                {t(CHALLENGE_READY[decodedChallenge.lobbyHeight], { map: t(getMap(decodedChallenge.mapId).name) })}
              </span>
            ) : (
              <span className="text-white/60">{t('Leave blank for a fresh random tower.')}</span>
            )}
          </div>
        </div>

        <div className="mt-5">
          <div className="pb-2 text-[10px] font-bold tracking-widest text-white/50">{t('SAVED TOWERS')}</div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {slots.map((slot) => (
              <div key={slot.id} className="rounded-lg bg-white/5 p-2" data-testid={`title-slot-${slot.id}`}>
                <div className="font-bold">{t(slot.label)}</div>
                <div className="text-[11px] text-white/60" data-testid={`title-slot-summary-${slot.id}`}>
                  {slotSummary(slot)}
                </div>
                <button
                  type="button"
                  data-testid={`resume-${slot.id}`}
                  disabled={!slot.saved}
                  onClick={() => onResume(slot.id)}
                  className="mt-2 w-full rounded bg-emerald-500/25 px-2 py-1 text-[12px] font-bold text-emerald-100 hover:bg-emerald-500/40 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {slot.loadFailure === 'unknownMap' ? t('Update required') : t('Load')}
                </button>
                {otherTabSlots.includes(slot.id) && onTakeOverSlot && (
                  <LocalSlotTakeover slotId={slot.id} label={t(slot.label)} onTakeOver={onTakeOverSlot} />
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="mt-5 rounded-lg bg-white/5 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
            <div className="text-[10px] font-bold tracking-widest text-white/50">{t('IMPORT JSON')}</div>
            <select
              aria-label={t('Import into slot')}
              data-testid="title-import-slot"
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
            data-testid="title-import-payload"
            value={importPayload}
            onChange={(event) => setImportPayload(event.target.value)}
            className="h-20 w-full resize-none rounded bg-slate-950/70 p-2 font-mono text-[11px] text-white/75"
            placeholder={t('Paste exported tower JSON.')}
          />
          <label className="mt-2 inline-flex cursor-pointer rounded bg-white/10 px-3 py-1.5 text-sm font-bold text-white/85 hover:bg-white/20 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-sky-300">
            {t('Choose JSON file')}
            <input
              type="file"
              accept=".json,application/json"
              data-testid="title-import-file"
              onChange={loadImportFile}
              className="sr-only"
            />
          </label>
          {importFeedback && (
            <div
              data-testid="title-import-message"
              className={`mt-2 rounded px-2 py-1 text-[12px] ${importFeedback.kind === 'success' ? 'bg-emerald-500/15 text-emerald-100' : 'bg-red-500/15 text-red-100'}`}
            >
              {importFeedback.text}
            </div>
          )}
          {confirmingImport && importSlot && (
            <div className="mt-2">
              <DestructiveActionConfirmation
                title={t('Replace :slot with imported data?', { slot: t(importSlot.label) })}
                description={t('The existing tower in this slot will be replaced by the imported tower.')}
                confirmLabel={t('Import and replace')}
                onConfirm={runImport}
                onCancel={() => {
                  setConfirmingImport(false)
                  importButtonRef.current?.focus()
                }}
              />
            </div>
          )}
          <button
            type="button"
            ref={importButtonRef}
            data-testid="title-import-save"
            disabled={importPayload.trim().length === 0}
            onClick={requestImport}
            className="mt-2 rounded bg-amber-500/80 px-3 py-1.5 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t('Import to slot')}
          </button>
        </div>

        <div className="mt-5 flex flex-col gap-2">
          {startError && <p role="alert" className="rounded bg-red-500/15 px-3 py-2 text-sm text-red-100">{startError}</p>}
          <button
            type="button"
            ref={startButtonRef}
            data-testid="start"
            onClick={start}
            disabled={challengeInvalid}
            className={`w-full rounded-lg px-4 py-2 font-bold ${
              confirming
                ? 'bg-red-500/85 text-white hover:bg-red-400'
                : replacesAutosave
                  ? 'bg-white/10 text-white/85 hover:bg-white/20'
                  : 'bg-emerald-500/85 text-slate-950 hover:bg-emerald-400'
            } disabled:cursor-not-allowed disabled:opacity-40`}
          >
            {confirming
              ? t('Replace autosave with a new tower?')
              : decodedChallenge
                ? t('Start challenge :code', { code: formatChallengeCode(trimmedCode) })
                : replacesAutosave
                  ? t('New tower')
                  : t('Start building')}
          </button>
          {confirming && (
            <button
              type="button"
              data-testid="cancel-new"
              onClick={() => {
                setConfirming(false)
                startButtonRef.current?.focus()
              }}
              className="w-full rounded-lg bg-white/5 px-4 py-1.5 text-sm text-white/60 hover:bg-white/10"
            >
              {t('Keep my tower')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
