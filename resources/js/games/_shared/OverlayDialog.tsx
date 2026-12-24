import { type ComponentProps, type ReactElement, useEffect, useRef } from 'react'

import { cn } from '@/lib/utils'

/**
 * A layer over the playfield, such as "Level complete". It takes keyboard and screen reader
 * focus when it opens, so its name is announced and Tab reaches its buttons next. The layer is
 * focused rather than a button because a Space or Enter held from play must not press one.
 * A control inside that already has focus keeps it.
 */
export function OverlayDialog({ className, ...props }: ComponentProps<'div'>): ReactElement {
  const overlayRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const overlay = overlayRef.current
    if (overlay && !overlay.contains(document.activeElement)) {
      overlay.focus({ preventScroll: true })
    }
  }, [])

  return <div ref={overlayRef} className={cn('outline-none', className)} role="dialog" tabIndex={-1} {...props} />
}
