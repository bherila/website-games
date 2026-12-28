import { Volume2 } from 'lucide-react'
import type { ReactElement } from 'react'

import { t } from '@/i18n/translate'

import type { AudioSourceRef } from '../../contracts/mandarin'
import { GameButton } from '../primitives'
import { usePlay, useSourceStatus } from '../useAudioSource'

export const unitSource = (sourceId: string): AudioSourceRef => ({ sourceKind: 'unit', sourceId, variant: 'normal' })

/** Whether a word or line can be heard now: a recording, or else this device's Mandarin voice. */
export function useCanHear(sourceId: string | null): boolean {
  const delivery = useSourceStatus(sourceId ? unitSource(sourceId) : null)?.effectiveDelivery
  return delivery === 'ready' || delivery === 'device_voice'
}

/** Shown only when there is something to hear. No step needs it. */
export function HearButton({ sourceId }: { sourceId: string }): ReactElement | null {
  const play = usePlay()
  if (!useCanHear(sourceId)) return null
  return (
    <GameButton onClick={() => void play(unitSource(sourceId))} data-testid="unit-hear">
      <Volume2 aria-hidden="true" className="size-5" /> {t('Hear it')}
    </GameButton>
  )
}
