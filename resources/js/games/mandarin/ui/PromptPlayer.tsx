/**
 * The one control that plays a Mandarin source. Shows the honest audio state
 * for the source: preview (device voice / simulated), pending (bounded wait),
 * failed (explicit retry) or unavailable. Never claims real audio exists.
 */
import { Play, RotateCcw, Snail } from 'lucide-react'
import { type ReactElement, useEffect, useRef, useState } from 'react'

import { msg, t } from '@/i18n/translate'
import { cn } from '@/lib/utils'

import type { SourceStatus } from '../audio/audioManager'
import type { AudioErrorCode, AudioResolution, AudioSourceRef } from '../contracts/mandarin'
import type { PlaybackOutcome } from '../domain/assessment'
import { GameButton } from './primitives'
import { useRuntime } from './RuntimeContext'
import { useSourceStatus, useSpeaking } from './useAudioSource'

export interface PromptPlayerProps {
  source: AudioSourceRef
  /** Slow variant of the same source, when the exercise allows it. */
  slowSource?: AudioSourceRef | null
  /** Called after each playback attempt with the honest outcome. */
  onPlayback?: (variant: 'normal' | 'slow', outcome: PlaybackOutcome) => void
  /** Label for the first play; becomes "Replay" after the first attempt. */
  playLabel?: string
  size?: 'md' | 'lg'
  autoRequest?: boolean
  className?: string
  disabled?: boolean
  /** Try once when the source becomes playable; blocked playback keeps the Play control. */
  autoPlay?: boolean
}

/** Sentences the server, the gateway or the audio manager sends that say more than their code. */
const KNOWN_MESSAGES = [
  msg('Audio for this line has not been generated yet.'),
  msg('Still preparing after several checks. You can try again in a moment.'),
]

/** Server messages can name providers and settings; the player gets the reason in their language. */
const PROBLEMS: Record<AudioErrorCode, string> = {
  not_available_in_preview: msg('This recording is not part of the preview.'),
  generation_disabled: msg('Audio for this line has not been generated yet.'),
  not_generated: msg('Audio for this line has not been generated yet.'),
  sign_in_required: msg('Your session has expired. Reload the page to keep listening.'),
  provider_unconfigured: msg('Speech generation is not configured, so this line has no audio.'),
  provider_unavailable: msg('The speech service did not respond. You can try again.'),
  budget_exhausted: msg('No more recordings can be made today. Try again tomorrow.'),
  storage_unavailable: msg('The recording could not be reached. Try again in a moment.'),
  asset_missing: msg('This recording is missing.'),
  unknown_source: msg('This recording is missing.'),
  unsupported_language: msg('This recording could not be made.'),
  unsupported_voice: msg('This recording could not be made.'),
}

function problemText(resolution: Extract<AudioResolution, { state: 'failed' | 'unavailable' }>): string {
  return t(KNOWN_MESSAGES.includes(resolution.message) ? resolution.message : PROBLEMS[resolution.code] ?? PROBLEMS.unsupported_voice)
}

export function describeResolution(status: SourceStatus | null): { tone: 'preview' | 'pending' | 'failed' | 'unavailable' | 'ready' | 'idle'; label: string; retryable: boolean } {
  if (!status) return { tone: 'idle', label: '', retryable: false }
  if (status.transportError) return { tone: 'failed', label: t('Could not reach the audio service. Check your connection and try again.'), retryable: true }
  const resolution: AudioResolution | null = status.resolution
  if (!resolution) return { tone: 'pending', label: t('Preparing audio…'), retryable: false }
  switch (resolution.state) {
    case 'preview':
      return {
        tone: 'preview',
        label: status.effectiveDelivery === 'device_voice'
          ? t('Preview voice from this device. Not the final recording.')
          : t('Simulated playback (no audio). Answers here are unscored.'),
        retryable: false,
      }
    case 'ready':
      return { tone: 'ready', label: '', retryable: false }
    case 'queued':
      return { tone: 'pending', label: status.pollCount ? t('Preparing audio… (queued, check :count)', { count: status.pollCount }) : t('Preparing audio… (queued)'), retryable: false }
    case 'generating':
      return { tone: 'pending', label: status.pollCount ? t('Preparing audio… (generating, check :count)', { count: status.pollCount }) : t('Preparing audio… (generating)'), retryable: false }
    case 'failed':
      return { tone: 'failed', label: problemText(resolution), retryable: resolution.retryable }
    case 'unavailable':
      return { tone: 'unavailable', label: problemText(resolution), retryable: resolution.retryable }
  }
}

export function PromptPlayer({ source, slowSource = null, onPlayback, playLabel = t('Play'), size = 'lg', className, disabled = false, autoPlay = false }: PromptPlayerProps): ReactElement {
  const { audio } = useRuntime()
  const status = useSourceStatus(source)
  const slowStatus = useSourceStatus(slowSource)
  const speaking = useSpeaking()
  const [played, setPlayed] = useState(false)
  const [lastOutcome, setLastOutcome] = useState<PlaybackOutcome | null>(null)
  const info = describeResolution(status)
  const playable = status?.effectiveDelivery !== null && status?.effectiveDelivery !== undefined
  const slowPlayable = !!slowSource && !!slowStatus && slowStatus.effectiveDelivery !== null
  const autoAttempted = useRef(false)
  useEffect(() => {
    if (autoPlay && playable && !disabled && !autoAttempted.current) {
      autoAttempted.current = true
      void run('normal')
    }
    // Each player is mounted for one source; this is one automatic attempt,
    // not another play every time its callback or status changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlay, playable, disabled])

  async function run(variant: 'normal' | 'slow'): Promise<void> {
    const ref = variant === 'slow' && slowSource ? slowSource : source
    audio.unlock()
    let outcome: PlaybackOutcome
    try { outcome = await audio.play(ref) } catch { outcome = 'failed' }
    setLastOutcome(outcome)
    if (outcome === 'completed' || outcome === 'simulated') setPlayed(true)
    onPlayback?.(variant, outcome)
  }

  const slowInfo = describeResolution(slowStatus)
  // Normal and slow resolve independently; offer one Retry that covers whichever failed.
  const retryRefs: AudioSourceRef[] = [
    ...(info.retryable ? [source] : []),
    ...(slowSource && slowInfo.retryable ? [slowSource] : []),
  ]
  const showRetry = retryRefs.length > 0
  const busy = speaking

  return (
    <div className={cn('flex flex-col gap-2', className)} data-testid="prompt-player" data-audio-tone={info.tone}>
      <div className="flex flex-wrap items-center gap-2">
        <GameButton
          variant="primary"
          size={size}
          onClick={() => void run('normal')}
          disabled={disabled || !playable}
          aria-label={played ? t('Replay the Mandarin prompt') : t('Play the Mandarin prompt')}
          data-testid="play-button"
          className={cn(size === 'lg' && 'min-w-36')}
        >
          {played ? <RotateCcw aria-hidden="true" className="size-5" /> : <Play aria-hidden="true" className="size-5" />}
          {busy ? t('Playing…') : played ? t('Replay') : playLabel}
        </GameButton>
        {slowSource && (
          <GameButton
            variant="secondary"
            size={size}
            onClick={() => void run('slow')}
            disabled={disabled || !slowPlayable}
            aria-label={t('Play slower')}
            data-testid="slow-button"
          >
            <Snail aria-hidden="true" className="size-5" />
            {t('Slower')}
          </GameButton>
        )}
        {showRetry && (
          <GameButton variant="secondary" size={size} onClick={() => { for (const ref of retryRefs) audio.retry(ref) }} data-testid="retry-audio">
            {retryRefs.length === 1 && !info.retryable ? t('Retry slower audio') : t('Retry audio')}
          </GameButton>
        )}
      </div>
      {!info.label && slowInfo.tone === 'failed' && slowInfo.label && (
        <p role="status" data-testid="audio-status" className="text-xs leading-snug text-[#8a3232] sm:text-sm">{t('Slower audio: :problem', { problem: slowInfo.label })}</p>
      )}
      {info.label && (
        <p
          role="status"
          data-testid="audio-status"
          className={cn(
            'text-xs leading-snug sm:text-sm',
            info.tone === 'failed' && 'text-[#8a3232]',
            info.tone === 'unavailable' && 'text-[#8a3232]',
            info.tone === 'pending' && 'text-[#33465c]',
            info.tone === 'preview' && 'text-[#7a5a14]',
          )}
        >
          {info.label}
        </p>
      )}
      {lastOutcome === 'blocked' && (
        <p role="status" className="text-xs text-[#33465c] sm:text-sm">{t('Your browser paused audio. Press Play to try again.')}</p>
      )}
      {lastOutcome === 'failed' && (
        <p role="status" className="text-xs text-[#8a3232] sm:text-sm">{t('Playback stopped before it finished. This attempt is not counted as heard.')}</p>
      )}
    </div>
  )
}
