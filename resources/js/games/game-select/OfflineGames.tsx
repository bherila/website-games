import { CheckCircle2, Download, RefreshCw } from 'lucide-react'
import { type ReactElement, useCallback, useEffect, useRef, useState } from 'react'

import { t } from '@/i18n/translate'

import { GAME_CATALOG } from './gameCatalog'

interface Status { ready: string[], complete: boolean, bytes: number }

export function useDownloads() {
  const [status, setStatus] = useState<Status | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const currentRef = useRef<(() => void) | null>(null)
  const check = useCallback((download: boolean) => {
    const worker = navigator.serviceWorker?.controller
    if (!worker || (!download && currentRef.current)) return
    currentRef.current?.()
    const channel = new MessageChannel()
    const cancel = () => {
      window.clearTimeout(timer)
      channel.port1.close()
      currentRef.current = null
    }
    const finish = (next: Status | null) => {
      cancel()
      setStatus(next)
      setBusy(false)
      setFailed(!next || (download && !next.complete))
    }
    const timer = window.setTimeout(() => finish(null), download ? 90_000 : 6000)
    currentRef.current = cancel
    channel.port1.onmessage = (event: MessageEvent<Status | null>) => finish(event.data)
    setBusy(download)
    setFailed(false)
    try {
      worker.postMessage(download ? 'DOWNLOAD_GAMES' : 'GAME_DOWNLOAD_STATUS', [channel.port2])
    } catch {
      finish(null)
    }
  }, [])
  useEffect(() => {
    const refresh = () => { if (!document.hidden) check(false) }
    const changed = () => { currentRef.current?.(); check(false) }
    refresh()
    navigator.serviceWorker?.addEventListener('controllerchange', changed)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', refresh)
    window.addEventListener('offline', refresh)
    return () => {
      currentRef.current?.()
      navigator.serviceWorker?.removeEventListener('controllerchange', changed)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('online', refresh)
      window.removeEventListener('offline', refresh)
    }
  }, [check])

  return { status, busy, failed, download: () => check(true) }
}

export function OfflineGames({ status, busy, failed, download }: ReturnType<typeof useDownloads>): ReactElement | null {
  if (!status && !failed && !busy) return null
  const ready = GAME_CATALOG.filter(({ href }) => status?.ready.includes(href)).length
  const complete = status?.complete
  const Icon = complete ? CheckCircle2 : Download

  return (
    <aside className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-5 py-4">
      <div className="flex items-center gap-3">
        <Icon aria-hidden="true" className="size-6 shrink-0 text-primary" />
        <div aria-live="polite">
          <h2 className="font-bold">{t(':ready of :total games saved offline', { ready, total: GAME_CATALOG.length })}</h2>
          <p className="text-sm text-muted-foreground">
            {status && status.bytes > 0 && t(':size MB on this device', { size: Math.ceil(status.bytes / 1048576) }) + ' · '}
            {t('Mandarin audio saves as you listen.')}
          </p>
          {failed && <p className="text-sm">{t('Check your connection and storage, then try again.')}</p>}
        </div>
      </div>
      <button className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold hover:bg-accent disabled:opacity-60"
        type="button" onClick={download} disabled={busy}>
        {complete ? <RefreshCw aria-hidden="true" className="size-4" /> : <Download aria-hidden="true" className="size-4" />}
        {busy ? t('Downloading…') : complete ? t('Refresh downloads') : t('Download all games')}
      </button>
    </aside>
  )
}
