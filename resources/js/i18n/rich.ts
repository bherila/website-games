import { createElement, Fragment, type ReactNode } from 'react'

import { formatNumber, t } from './translate'

/**
 * `t` for a sentence with elements in it, such as a link or a name in another language:
 * `tRich('Sign in at :link.', { link: <a href="/login">…</a> })`. The sentence stays whole, so
 * a language can put the element where its word order needs it.
 */
export function tRich(english: string, parts: Record<string, ReactNode>): ReactNode {
  const pieces = t(english).split(/(:[a-z][A-Za-z]*)/).map((piece) => {
    const part = piece.startsWith(':') ? parts[piece.slice(1)] : undefined

    return typeof part === 'number' ? formatNumber(part) : part ?? piece
  })

  return createElement(Fragment, null, ...pieces)
}
