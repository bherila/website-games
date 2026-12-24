import { type KeyboardEvent as ReactKeyboardEvent, type ReactElement, useRef } from 'react'

import { t } from '@/i18n/translate'

import { TOWER_SHORTCUT_BINDINGS } from '../useTowerKeyboardShortcuts'
import { useDialogFocus } from './dialogFocus'

interface ShortcutHelpOverlayProps {
  onClose: () => void
}

/**
 * Static keyboard cheat-sheet generated from the shared TOWER_SHORTCUT_BINDINGS
 * table so it can never drift from the keys the hook actually dispatches. As a
 * blocking surface it PAUSES the sim while open (TowerGame passes `paused` to
 * TowerScene); the dialog owns Esc and `?` while open so those keys cannot
 * fall through to gameplay, and the close button offers the pointer path.
 */
export function ShortcutHelpOverlay({ onClose }: ShortcutHelpOverlayProps): ReactElement {
  const dialogRef = useRef<HTMLElement | null>(null)
  const closeButtonRef = useRef<HTMLButtonElement | null>(null)
  const { onDialogKeyDown } = useDialogFocus({
    dialogRef,
    initialFocusRef: closeButtonRef,
    onEscape: onClose,
  })
  const handleKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    if (event.key === '?') {
      event.preventDefault()
      event.stopPropagation()
      onClose()
      return
    }
    onDialogKeyDown(event)
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-4"
      data-testid="shortcut-help"
      onClick={onClose}
    >
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcut-help-title"
        className="max-h-full w-[24rem] max-w-full overflow-y-auto overscroll-contain rounded-2xl border border-white/15 bg-slate-900/95 p-5 shadow-2xl"
        onKeyDown={handleKeyDown}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3">
          <h2 id="shortcut-help-title" className="text-sm font-bold tracking-widest text-white/80">{t('KEYBOARD SHORTCUTS')}</h2>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label={t('Close shortcuts')}
            className="rounded-md bg-white/10 px-2 py-1 text-xs font-semibold text-white hover:bg-white/20"
          >
            {t('Esc')}
          </button>
        </div>
        <dl className="space-y-1.5">
          {TOWER_SHORTCUT_BINDINGS.map((binding) => (
            <div key={binding.keys} className="flex items-start gap-3" data-testid="shortcut-row">
              <dt className="w-24 shrink-0">
                <kbd className="rounded bg-black/40 px-1.5 py-0.5 text-[11px] font-semibold text-white/90">
                  {t(binding.keys)}
                </kbd>
              </dt>
              <dd className="min-w-0 text-[12px]">
                <span className="font-semibold text-white/90">{t(binding.label)}</span>
                <span className="block text-white/55">{t(binding.description)}</span>
              </dd>
            </div>
          ))}
        </dl>
        <section aria-label={t('Playfield controls')} className="mt-4 space-y-1 border-t border-white/15 pt-3 text-xs text-white/80">
          <h3 className="font-bold text-white">{t('With the playfield focused')}</h3>
          <p>{t('Pan with the arrow keys or WASD. Hold Shift for larger steps.')}</p>
          <p>{t('Use + and − to zoom. Enter inspects the center tile or places the selected tool there.')}</p>
          <p>{t('Press Esc to cancel a drag before releasing.')}</p>
        </section>
      </section>
    </div>
  )
}
