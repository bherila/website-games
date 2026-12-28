import { createContext, useContext } from 'react'

import type { Bootstrap, PracticeEvent, ProgressProjection, SaveState } from '../contracts/mandarin'
import type { CourseIndex } from '../domain/course'
import type { Course, SceneSetting } from '../domain/courseSchema'
import type { EventContext } from '../domain/events'
import type { PreviewProgress } from '../domain/progress'
import type { MandarinSettings } from '../domain/settings'
import type { UnitProgress } from '../domain/unitProgress'
import type { DioramaBeat } from '../scene/sceneConfigs'

export type Route =
  | { name: 'home' }
  /** A unit lesson, or the warm-up under its own id. */
  | { name: 'unit'; lessonId: string }
  | { name: 'onboarding' }
  | { name: 'teaching'; nodeId: string }
  | { name: 'lesson'; nodeId: string }
  | { name: 'sceneComplete'; sceneId: string }
  | { name: 'review'; kind: 'scheduled' | 'extra' }
  | { name: 'checkpoint' }
  | { name: 'settings' }

export type Overlay = 'map' | 'glossary' | null

/**
 * The question currently on screen, published so the shell's header controls
 * cannot hand out help behind the assessment's back. The glossary lists the
 * English meaning of every introduced word, so opening it mid-question is
 * exactly the `meaning` help the question already knows how to record.
 */
export interface ActiveAssessment {
  /** Identifies the question itself, so the shell can tell one item from the next. */
  opportunityId: string
  /** Checkpoint items refuse the shortcut outright while the item is unanswered. */
  strict: boolean
  /** True while the learner can still answer; help after that changes no record. */
  unanswered: boolean
  /** Records glossary use as `meaning` help on this opportunity. */
  revealMeaning(): void
}

export interface GameApi {
  course: CourseIndex
  bootstrap: Bootstrap<Course>
  projection: ProgressProjection | null
  progress: PreviewProgress
  unitProgress: UnitProgress
  settings: MandarinSettings
  saveState: SaveState
  /** Answers the server refused for good; set aside and never resent. */
  deadLetterCount: number
  /** The server's scheduler policy differs from this bundle's: the page needs a reload. */
  schedulerOutdated: boolean
  route: Route
  overlay: Overlay
  /** Null whenever no question is mounted. */
  activeAssessment: ActiveAssessment | null
  beat: DioramaBeat
  /** Diorama setting for the current route. */
  setting: SceneSetting
  /** Scene the current route belongs to. */
  sceneId: string
  posterSlotId: string
  reducedMotion: boolean
  eventContext: EventContext
  navigate: (route: Route) => void
  setOverlay: (overlay: Overlay) => void
  /** Publishes the mounted question; returns the matching unregister. */
  registerAssessment: (entry: ActiveAssessment) => () => void
  setBeat: (beat: DioramaBeat) => void
  updateProgress: (update: (progress: PreviewProgress) => PreviewProgress) => void
  updateUnitProgress: (update: (progress: UnitProgress) => UnitProgress) => void
  updateSettings: (patch: Partial<MandarinSettings>) => void
  resetPreview: () => void
  appendEvents: (events: PracticeEvent[]) => void
  refreshProjection: () => Promise<void>
}

export const GameContext = createContext<GameApi | null>(null)

export function useGame(): GameApi {
  const api = useContext(GameContext)
  if (!api) throw new Error('useGame must be used inside MandarinGame')
  return api
}
