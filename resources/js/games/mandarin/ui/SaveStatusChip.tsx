import type { ReactElement } from 'react'

import { t, tn } from '@/i18n/translate'

import type { SaveState } from '../contracts/mandarin'
import { Chip } from './primitives'
import { useRuntime } from './RuntimeContext'

/** Preview scenarios only, so not translated. */
const MOCK_LABELS = { saving: 'Saving… (mock account)', saved: 'Saved to mock account · nothing sent' } as const

export function saveStateLabel(state: SaveState, mock: boolean): { label: string; tone: 'neutral' | 'jade' | 'amber' | 'slate' | 'rose' } {
  if (mock && state in MOCK_LABELS) return { label: MOCK_LABELS[state as keyof typeof MOCK_LABELS], tone: state === 'saved' ? 'jade' : 'slate' }
  const tag = mock ? ' (mock)' : ''
  switch (state) {
    case 'local_preview': return { label: t('Local preview · this browser only'), tone: 'amber' }
    case 'guest_local': return { label: t('Guest · kept in this browser') + tag, tone: 'neutral' }
    case 'saving': return { label: t('Saving…'), tone: 'slate' }
    case 'saved': return { label: t('Saved to your account'), tone: 'jade' }
    case 'offline': return { label: t('Offline · progress kept locally'), tone: 'amber' }
    case 'sign_in_required': return { label: t('Sign-in required · saves not accepted') + tag, tone: 'rose' }
    case 'conflict': return { label: t('Conflict · another device is ahead') + tag, tone: 'rose' }
  }
}

export function SaveStatusChip({ state, notAccepted = 0 }: { state: SaveState; notAccepted?: number }): ReactElement {
  const { scenario } = useRuntime()
  const { label, tone } = saveStateLabel(state, scenario !== null)
  return (
    <span className="flex max-w-full flex-wrap items-center gap-1">
      <Chip tone={tone} className="max-w-full truncate" data-testid="save-status">{label}</Chip>
      {notAccepted > 0 && (
        <Chip tone="rose" className="max-w-full truncate" data-testid="not-accepted" title={t('The server refused these answers. They are kept on this device and will not be sent again.')}>
          {tn(':count answer not accepted|:count answers not accepted', notAccepted)}
        </Chip>
      )}
    </span>
  )
}
