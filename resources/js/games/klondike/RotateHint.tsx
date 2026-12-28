import { RotateCcwSquare, X } from 'lucide-react'
import { type ReactElement, useEffect, useState } from 'react'

import { t } from '@/i18n/translate'

import { dismissRotateHint, wantsRotateHint } from './gameProgress'

/** The `phone-landscape` variant in `app.css`. */
const PHONE_LANDSCAPE = '(orientation: landscape) and (max-height: 500px)'

/**
 * Suggests turning a phone held upright, before the first move. It is gone for good once the
 * player closes it or has turned the phone.
 */
export function RotateHint(): ReactElement | null {
  const [wanted, setWanted] = useState(() => wantsRotateHint())

  useEffect(() => {
    if (!wanted || typeof window.matchMedia !== 'function') return
    const sideways = window.matchMedia(PHONE_LANDSCAPE)
    const handleTurn = (): void => { if (sideways.matches) dismissRotateHint() }
    handleTurn()
    sideways.addEventListener('change', handleTurn)

    return () => sideways.removeEventListener('change', handleTurn)
  }, [wanted])

  if (!wanted) return null

  return (
    <div
      className="absolute inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-10 hidden justify-center px-3 [@media(orientation:portrait)_and_(pointer:coarse)_and_(max-width:500px)]:flex"
      data-testid="rotate-hint"
    >
      <p className="flex items-center gap-2 rounded-2xl bg-black/45 pl-3 text-sm font-semibold text-white">
        <RotateCcwSquare aria-hidden="true" className="size-5 shrink-0" />
        <span className="py-2">{t('Turn your phone sideways for bigger cards.')}</span>
        <button
          aria-label={t('Close')}
          className="grid size-11 shrink-0 place-items-center rounded-2xl outline-none hover:bg-white/10 focus-visible:ring-4 focus-visible:ring-amber-300"
          type="button"
          onClick={() => {
            dismissRotateHint()
            setWanted(false)
          }}
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </p>
    </div>
  )
}
