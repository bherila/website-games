import { CircleCheck, Play, Star } from 'lucide-react'
import { type ReactElement, useState } from 'react'

import Container from '@/components/container'
import MainTitle from '@/components/MainTitle'
import { t, tn } from '@/i18n/translate'

import { LearningModeCard } from '../_shared/learning/LearningModeCard'
import {
  GAME_CATALOG,
  type GameCardSummary,
  type GameCatalogEntry,
  type GameProgressSummary,
  type GameScoreSummary,
  summarizeEntry,
} from './gameCatalog'
import { GameInstallCard } from './GameInstallCard'
import { OfflineGames, useDownloads } from './OfflineGames'

export function GameSelectPage(): ReactElement {
  const downloads = useDownloads()
  // The entrypoint hydrates account-backed progress before mounting. Anonymous
  // games and Tower Throwback continue to resolve from localStorage.
  const [summaries] = useState<ReadonlyMap<string, GameCardSummary>>(() => new Map(
    GAME_CATALOG.map((game) => [game.slug, summarizeEntry(game)]),
  ))

  return (
    <Container>
      <div className="mx-auto max-w-5xl py-10">
        <header className="mb-8 flex flex-col gap-2">
          <div className="flex items-center gap-4">
            <img alt="" aria-hidden="true" className="size-14 sm:size-16" src="/mascot.svg" />
            <MainTitle>{t('Game Select')}</MainTitle>
          </div>
          <p className="text-muted-foreground">
            {t('Pick a game to play. Progress saves automatically, so you can switch games any time and pick up where you left off.')}
          </p>
        </header>
        <GameInstallCard />
        <LearningModeCard />
        <OfflineGames {...downloads} />
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {GAME_CATALOG.map((game) => (
            <GameCard offline={downloads.status?.ready.includes(game.href)} key={game.slug} game={game} summary={summaries.get(game.slug)} />
          ))}
        </div>
      </div>
    </Container>
  )
}

interface GameCardProps {
  offline: boolean | undefined
  game: GameCatalogEntry
  summary: GameCardSummary | undefined
}

function GameCard({ game, summary, offline }: GameCardProps): ReactElement {
  const started = summary?.started ?? false

  return (
    <a
      className="group flex flex-col gap-3 rounded-2xl border border-border bg-card p-6 no-underline shadow-sm transition hover:-translate-y-1 hover:border-ring/40 hover:no-underline hover:shadow-lg"
      data-testid={`game-card-${game.slug}`}
      href={game.href}
    >
      <span className="flex items-center justify-between gap-2">
        <span aria-hidden="true" className="text-5xl">{game.emoji}</span>
        {offline !== undefined && (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
            {offline && <CircleCheck aria-hidden="true" className="size-4 text-emerald-600 dark:text-emerald-400" />}
            {offline ? t('Available offline') : t('Download needed')}
          </span>
        )}
      </span>
      <h2 className="text-xl font-bold text-card-foreground">{t(game.title)}</h2>
      <p className="flex-1 text-sm text-muted-foreground">{t(game.description)}</p>
      {summary && <ProgressSummaryRow summary={summary} />}
      <span className="flex items-center gap-2 text-sm font-semibold text-primary group-hover:underline">
        <Play aria-hidden="true" className="size-4" />
        {started ? t('Continue playing') : t('Play now')}
      </span>
    </a>
  )
}

interface ProgressSummaryRowProps {
  summary: GameCardSummary
}

function ProgressSummaryRow({ summary }: ProgressSummaryRowProps): ReactElement {
  return summary.kind === 'score'
    ? <ScoreSummaryRow summary={summary} />
    : <LevelSummaryRow summary={summary} />
}

function LevelSummaryRow({ summary }: { summary: GameProgressSummary }): ReactElement {
  if (!summary.started) {
    return (
      <span className="text-xs font-medium text-muted-foreground">
        {tn(':count level · not played yet|:count levels · not played yet', summary.totalLevels)}
      </span>
    )
  }

  return (
    <span className="flex items-center gap-3 text-xs font-medium text-muted-foreground">
      <span>{tn(':cleared / :count level|:cleared / :count levels', summary.totalLevels, { cleared: summary.levelsCleared })}</span>
      <span className="flex items-center gap-1">
        <Star aria-hidden="true" className="size-3.5 fill-amber-400 text-amber-500" />
        {summary.starsEarned} / {summary.totalStars}
      </span>
    </span>
  )
}

function ScoreSummaryRow({ summary }: { summary: GameScoreSummary }): ReactElement {
  if (!summary.started) {
    return (
      <span className="text-xs font-medium text-muted-foreground">{summary.emptyLabel}</span>
    )
  }

  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-muted-foreground">
      {summary.stats.map((stat, index) => (
        <span key={stat.label}>
          {index > 0 && <span aria-hidden="true" className="mr-2">·</span>}
          {t(stat.label)}: <span className="font-bold text-foreground tabular-nums">{stat.value}</span>
        </span>
      ))}
    </span>
  )
}
