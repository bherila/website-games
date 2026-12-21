/**
 * Deterministic listening-schedule projection over the server's graded
 * review log, using the pinned ts-fsrs. The backend owns the canonical log
 * and grades; this adapter only replays them. Fuzz is disabled so two
 * devices replaying the same log agree on what is due.
 *
 * Product policy applied here (mirrors the server's schedule_eligible flag):
 * only schedule-eligible reviews advance a card, and the effective due time
 * is never earlier than the end of the per-target window.
 *
 * Learning and relearning steps are disabled. With ts-fsrs's default steps a
 * card rated Hard stays in (re)learning indefinitely, and the server grades a
 * correct answer with one replay as Hard, so a learner who habitually replays
 * met the same target every few minutes forever (#107). Without steps every
 * rating moves the card to Review and spacing comes from FSRS stability alone.
 * Changing these parameters changes every replayed schedule, so the server's
 * schedulerConfigHash must change with them.
 *
 * In ts-fsrs 6, `fsrs()` is deprecated but keeps the FSRS-6 model and default weights
 * that v5 used, so existing logs replay to the same dates. Its replacement,
 * `DefaultScheduler`, defaults to FSRS-7, which would reschedule every learner.
 */
import { type Card, createEmptyCard, fsrs, generatorParameters, type Grade, Rating } from 'ts-fsrs'

import type { ProgressProjection } from '../contracts/mandarin'

/**
 * Names the library and the step policy, because changing the steps changes every
 * replayed schedule. Must match `mandarin.events.scheduler_version` on the server.
 */
export const SCHEDULER_VERSION = 'ts-fsrs-6.0.1+steps-none'
export const DESIRED_RETENTION = 0.9
/** Self-rating calibration is still pending (#103); bound recall-only intervals. */
export const RECALL_MAX_INTERVAL_DAYS = 7

export interface GradedReview {
  targetId: string | null
  cardKey?: string | null
  grade: 'Again' | 'Hard' | 'Good' | 'Easy'
  scheduleEligible: boolean
  acceptedAt: string
  sequence: number
}

export interface TargetSchedule {
  targetId: string
  card: Card
  /** FSRS due, pushed out to the end of the review window when needed. */
  effectiveDue: Date
  reviews: number
}

export interface CardSchedule extends Omit<TargetSchedule, 'targetId'> {
  cardKey: string
  targetId: string | null
}

const RATINGS: Record<GradedReview['grade'], Grade> = {
  Again: Rating.Again,
  Hard: Rating.Hard,
  Good: Rating.Good,
  Easy: Rating.Easy,
}

export const LEARNING_STEPS = [] as const
export const RELEARNING_STEPS = [] as const

const scheduler = fsrs(generatorParameters({
  request_retention: DESIRED_RETENTION,
  enable_fuzz: false,
  learning_steps: [...LEARNING_STEPS],
  relearning_steps: [...RELEARNING_STEPS],
}))

export function buildCardSchedules(reviews: readonly GradedReview[], windowMinutes: number): Map<string, CardSchedule> {
  const ordered = [...reviews].sort((a, b) => a.sequence - b.sequence)
  const schedules = new Map<string, CardSchedule>()
  for (const review of ordered) {
    if (!review.scheduleEligible) continue
    const cardKey = review.cardKey ?? (review.targetId ? `target:${review.targetId}#listen.meaning` : null)
    if (!cardKey) continue
    const at = new Date(review.acceptedAt)
    if (Number.isNaN(at.getTime())) continue
    const existing = schedules.get(cardKey)
    const card: Card = existing?.card ?? createEmptyCard(at)
    const { card: next } = scheduler.next(card, at, RATINGS[review.grade])
    const windowEnd = new Date(at.getTime() + windowMinutes * 60_000)
    const cappedDue = cardKey.endsWith('#form.recall')
      ? new Date(Math.min(next.due.getTime(), at.getTime() + RECALL_MAX_INTERVAL_DAYS * 86_400_000)) : next.due
    const effectiveDue = cappedDue.getTime() < windowEnd.getTime() ? windowEnd : cappedDue
    schedules.set(cardKey, { cardKey, targetId: review.targetId, card: next, effectiveDue, reviews: (existing?.reviews ?? 0) + 1 })
  }
  return schedules
}

/** Compatibility view for the existing listening-only UI and historical fixtures. */
export function buildSchedules(reviews: readonly GradedReview[], windowMinutes: number): Map<string, TargetSchedule> {
  const listening = new Map<string, TargetSchedule>()
  for (const schedule of buildCardSchedules(reviews, windowMinutes).values()) {
    if (schedule.targetId && schedule.cardKey === `target:${schedule.targetId}#listen.meaning`) {
      listening.set(schedule.targetId, { targetId: schedule.targetId, card: schedule.card, effectiveDue: schedule.effectiveDue, reviews: schedule.reviews })
    }
  }
  return listening
}

export function dueCardKeys(reviews: readonly GradedReview[], windowMinutes: number, now: Date): string[] {
  return [...buildCardSchedules(reviews, windowMinutes).values()]
    .filter((schedule) => schedule.effectiveDue.getTime() <= now.getTime())
    .sort((a, b) => a.effectiveDue.getTime() - b.effectiveDue.getTime() || a.cardKey.localeCompare(b.cardKey))
    .map((schedule) => schedule.cardKey)
}

/** Targets due at `now`, soonest first. */
export function dueTargetIds(reviews: readonly GradedReview[], windowMinutes: number, now: Date): string[] {
  return [...buildSchedules(reviews, windowMinutes).values()]
    .filter((schedule) => schedule.effectiveDue.getTime() <= now.getTime())
    .sort((a, b) => a.effectiveDue.getTime() - b.effectiveDue.getTime() || a.targetId.localeCompare(b.targetId))
    .map((schedule) => schedule.targetId)
}

interface GradedReviewLog {
  kind: 'graded-review-log'
  windowMinutes?: number
  reviews?: unknown[]
}

function isGradedReviewLog(value: unknown): value is GradedReviewLog {
  return typeof value === 'object' && value !== null && (value as { kind?: unknown }).kind === 'graded-review-log'
}

function isGradedReview(value: unknown): value is GradedReview {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (typeof record.targetId === 'string' || (record.targetId === null && typeof record.cardKey === 'string'))
    && (record.cardKey === undefined || record.cardKey === null || typeof record.cardKey === 'string')
    && typeof record.grade === 'string' && record.grade in RATINGS
    && typeof record.acceptedAt === 'string'
    && typeof record.sequence === 'number'
}

/**
 * True when the server names a different scheduler policy than the one this
 * bundle replays its log with, as in a tab left open across a deploy. Only a
 * signed-in account's projection names a real scheduler (guest and preview ones
 * say `guest` or `mock-…`). The log's shape is deliberately not consulted: a deploy
 * may change it along with the version, and an old bundle that cannot read the
 * new shape is exactly the one that must reload.
 */
export function isSchedulerOutdated(projection: Pick<ProgressProjection, 'schedulerVersion'> | null, fromAccount: boolean): boolean {
  return fromAccount && projection !== null && projection.schedulerVersion !== SCHEDULER_VERSION
}

/** Reads the server's `listeningCards` log and derives due targets; unknown shapes yield nothing due. */
export function dueTargetIdsFromProjection(projection: Pick<ProgressProjection, 'listeningCards'>, now: Date): string[] {
  const cards = projection.listeningCards
  if (!isGradedReviewLog(cards)) return []
  const reviews = (cards.reviews ?? []).filter(isGradedReview).map((review) => ({ ...review, scheduleEligible: (review as { scheduleEligible?: unknown }).scheduleEligible !== false }))
  return dueTargetIds(reviews, typeof cards.windowMinutes === 'number' ? cards.windowMinutes : 10, now)
}

export function cardKeysFromProjection(projection: Pick<ProgressProjection, 'listeningCards'>, now: Date): { dueCardKeys: string[]; reviewedCardKeys: string[] } {
  const log = projection.listeningCards
  if (!isGradedReviewLog(log)) return { dueCardKeys: [], reviewedCardKeys: [] }
  const reviews = (log.reviews ?? []).filter(isGradedReview).map((review) => ({ ...review, scheduleEligible: review.scheduleEligible !== false }))
  const window = typeof log.windowMinutes === 'number' ? log.windowMinutes : 10
  return { dueCardKeys: dueCardKeys(reviews, window, now), reviewedCardKeys: [...buildCardSchedules(reviews, window).keys()] }
}
