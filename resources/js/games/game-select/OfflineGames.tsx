import { CheckCircle2, Download, RefreshCw } from 'lucide-react'
import { type ReactElement, useCallback, useEffect, useRef, useState } from 'react'

import { t } from '@/i18n/translate'

import { GAME_CATALOG } from './gameCatalog'

declare const __PWA_CACHE_VERSION__: string
interface Status { version?: string, ready: string[], complete: boolean, bytes: number }

export function useDownloads() {
  const [status, setStatus] = useState<Status | null>(null)
  const [installing, setInstalling] = useState(false)
  const stale = status !== null && typeof __PWA_CACHE_VERSION__ !== 'undefined' && status.version !== __PWA_CACHE_VERSION__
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
    let disposed = false
    let registration: ServiceWorkerRegistration | undefined
    let watched: ServiceWorker | null = null
    const inspect = () => {
      watched?.removeEventListener('statechange', inspect)
      watched = registration?.installing ?? registration?.waiting ?? null
      watched?.addEventListener('statechange', inspect)
      setInstalling(Boolean(watched && registration?.active && watched.state !== 'redundant'))
    }
    void navigator.serviceWorker?.ready?.then((value) => {
      if (disposed) return
      registration = value
      registration.addEventListener('updatefound', inspect)
      inspect()
    })
    const refresh = () => { if (!document.hidden) check(false) }
    const changed = () => { inspect(); currentRef.current?.(); check(false) }
    refresh()
    navigator.serviceWorker?.addEventListener('controllerchange', changed)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', refresh)
    window.addEventListener('offline', refresh)
    return () => {
      disposed = true
      registration?.removeEventListener('updatefound', inspect)
      watched?.removeEventListener('statechange', inspect)
      currentRef.current?.()
      navigator.serviceWorker?.removeEventListener('controllerchange', changed)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('online', refresh)
      window.removeEventListener('offline', refresh)
    }
  }, [check])

  const download = () => {
    if (!stale) return check(true)
    // Never ask an older worker to rebuild its working cache with a newer manifest.
    setBusy(true)
    void navigator.serviceWorker.ready.then(async (registration) => {
      await registration.update()
      if (!registration.installing && !registration.waiting) window.location.reload()
    }).catch(() => setFailed(true)).finally(() => setBusy(false))
  }

  return { status, busy, failed, download, stale, installing }
}

export function OfflineGames({ status, busy, failed, download, stale, installing }: ReturnType<typeof useDownloads>): ReactElement | null {
  if (!status && !failed && !busy) return null
  const ready = GAME_CATALOG.filter(({ href }) => status?.ready.includes(href)).length
  const complete = status?.complete
  const Icon = complete && !stale && !installing ? CheckCircle2 : Download

  return (
    <aside className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-5 py-4">
      <div className="flex items-center gap-3">
        <Icon aria-hidden="true" className="size-6 shrink-0 text-primary" />
        <div aria-live="polite">
          <h2 className="font-bold">{installing ? t('Updating offline games…') : stale ? t('Offline update pending') : t(':ready of :total games saved offline', { ready, total: GAME_CATALOG.length })}</h2>
          <p className="text-sm text-muted-foreground">
            {(stale || installing) && t('The previous version stays available until the update finishes.') + ' '}
            {status && status.bytes > 0 && t(':size MB on this device', { size: Math.ceil(status.bytes / 1048576) }) + ' · '}
            {t('Mandarin audio saves as you listen.')}
          </p>
          {failed && <p className="text-sm">{t('Check your connection and storage, then try again.')}</p>}
        </div>
      </div>
      <button className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold hover:bg-accent disabled:opacity-60"
        type="button" onClick={download} disabled={busy || installing}>
        {complete ? <RefreshCw aria-hidden="true" className="size-4" /> : <Download aria-hidden="true" className="size-4" />}
        {busy || installing ? t('Downloading…') : stale ? t('Check for updates') : complete ? t('Refresh downloads') : t('Download all games')}
      </button>
    </aside>
  )
}
