/**
 * Mandarin Quest's game-select card. This is the only game-select module that reaches
 * into `games/mandarin`, so the boundary guard (`scripts/check-mandarin-boundary.mjs`)
 * allow-lists this file and nothing else here.
 */
import { msg, t } from '@/i18n/translate'

import { MANDARIN_UNITS_DATA } from '../mandarin/domain/unitProgress'
import { summarizeMandarinLive, summarizeMandarinPreview } from '../mandarin/previewSummary'
import type { GameCatalogEntry, GameScoreSummary } from './gameCatalog'

/**
 * Which Mandarin runtime `/mandarin` mounts, as stamped by the game-select Blade
 * shell. Only an explicit `preview` selects the mock partition; anything else,
 * including a missing root, is live — matching the Mandarin entrypoint itself.
 */
export function readMandarinRuntime(): 'preview' | 'live' {
  if (typeof document === 'undefined') {
    return 'live'
  }
  return document.getElementById('game-select-root')?.dataset.mandarinRuntime === 'preview' ? 'preview' : 'live'
}

export function summarizeMandarin(
  storage?: Storage | null,
  accountPartitionId?: string | null,
  runtime: 'preview' | 'live' = readMandarinRuntime(),
): GameScoreSummary {
  const preview = runtime === 'preview'
  const summary = preview ? summarizeMandarinPreview(storage) : summarizeMandarinLive(storage, accountPartitionId)

  return {
    kind: 'score',
    started: summary.started,
    emptyLabel: preview
      ? t('Preview · progress stays in this browser')
      : t('Start with four characters · not played yet'),
    stats: [
      { label: msg('Words'), value: `${summary.wordsMet}/${summary.totalWords}` },
      { label: msg('Scenes'), value: `${summary.scenesCompleted}/${summary.totalScenes}` },
      { label: msg('Lessons'), value: `${summary.nodesCompleted}/${summary.totalNodes}` },
    ],
  }
}

/** Loaded with the other games' progress, so the card can count the words met. */
export const MANDARIN_PROGRESS_DATA = MANDARIN_UNITS_DATA

export const MANDARIN_CATALOG_ENTRY: GameCatalogEntry = {
  kind: 'score',
  slug: 'mandarin',
  title: msg('Mandarin Quest'),
  emoji: '🏮',
  description: msg('Learn Chinese characters, snap them into words, and read them at TV subtitle speed. No sound needed.'),
  href: '/mandarin',
  loadSummary: () => summarizeMandarin(),
}
