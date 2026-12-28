import { canSend, convoyOf, copyState, hasRoom, outcome, pathIsClear, send, settle, starsFor, startLevel, tow, unlockPrice, unlockSpace } from '../engine/rules'
import { type GameState, type Level, type Rider, STARTING_SPACES } from '../engine/types'
import { type Move, Playback, type PlaybackEvent } from './playback'

export const UNDOS_PER_LEVEL = 3

/** Something the player should be told about their last action. */
export type Notice =
  | 'blocked' | 'no-space' | 'no-room-for-two' | 'red-carpet-taken' | 'taxi' | 'limo' | 'tow-ready' | 'undone' | 'opened' | 'open-in-order' | 'cannot-afford'

/** What the controls around the lot show. A new object whenever any of it changes. */
export interface RoundStatus {
  left: number
  coins: number
  undos: number
  canUndo: boolean
  tows: number
  towing: boolean
  unlockPrice: number | null
  notice: Notice | null
  /** Set once everything has come to rest. */
  ending: 'won' | 'jammed' | null
  stars: 1 | 2 | 3
  /** Rises when the vehicles that can be chosen may have changed. */
  moves: number
}

/** One play of a level: the rules, the undo history, and the playback that shows it all. */
export class Round {
  state: GameState
  playback: Playback
  status: RoundStatus
  private moves = 0
  private undos = UNDOS_PER_LEVEL
  private towing = false
  private notice: Notice | null = null
  private ending: RoundStatus['ending'] = null
  private readonly history: GameState[] = []
  private readonly watchers = new Set<() => void>()
  private readonly listeners = new Set<(event: PlaybackEvent) => void>()

  constructor(readonly level: Level, coins: number, private readonly calm: boolean) {
    this.state = startLevel(level, coins)
    this.playback = this.show()
    this.status = this.read()
  }

  /** For `useSyncExternalStore`: calls back when `status` changes. */
  readonly watch = (callback: () => void): (() => void) => {
    this.watchers.add(callback)
    return () => { this.watchers.delete(callback) }
  }

  listen(listener: (event: PlaybackEvent) => void): () => void {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  step(seconds: number): void {
    this.playback.step(seconds)
    this.refresh()
  }

  /** Sends a vehicle out, or tows it when the tow truck is ready. */
  tap(id: number): void {
    if (this.ending || this.state.vehicles[id]?.status !== 'lot') return
    if (this.towing) this.move(id, true)
    else if (canSend(this.state, id)) this.move(id, false)
    else if (!pathIsClear(this.state, id)) {
      this.playback.bump(convoyOf(this.state, id))
      this.notice = 'blocked'
    } else this.refuse(id)
    this.refresh()
  }

  toggleTow(): void {
    if (this.ending || this.state.tows < 1) return
    this.towing = !this.towing
    this.notice = this.towing ? 'tow-ready' : null
    this.refresh()
  }

  /** Opens the next locked space. `space` is the one that was tapped, if any. */
  unlock(space?: number): void {
    const price = unlockPrice(this.state)
    if (price === null || this.ending === 'won') return
    if (space !== undefined && this.state.spaces[space]?.open !== false) return
    if (space !== undefined && space !== 1 + STARTING_SPACES + this.state.unlocked) this.notice = 'open-in-order'
    else if (this.state.coins < price) this.notice = 'cannot-afford'
    else {
      this.history.push(copyState(this.state))
      unlockSpace(this.state)
      this.playback.coins -= price
      this.playback.expect(outcome(this.state))
      this.ending = null
      this.notice = 'opened'
      this.moves++
    }
    this.refresh()
  }

  undo(): void {
    const before = this.undos > 0 && this.ending !== 'won' ? this.history.pop() : undefined
    if (!before) return
    this.undos--
    this.state = before
    this.towing = false
    this.ending = null
    this.notice = 'undone'
    this.playback = this.show()
    this.moves++
    this.refresh()
  }

  /** Whom the player can see coming: everyone in the loop, then the next few in line. */
  waiting(ahead: number): { inLoop: Rider[], next: Rider[] } {
    const { loop, next, people } = this.state
    return { inLoop: loop.flatMap((person) => (person === null ? [] : [people[person]!])), next: people.slice(next, next + ahead) }
  }

  private move(id: number, towed: boolean): void {
    const before = copyState(this.state)
    const convoy = towed ? [id] : convoyOf(this.state, id)
    if (!(towed ? tow(this.state, id) : send(this.state, id))) {
      this.refuse(id)
      return
    }
    this.history.push(before)
    this.towing = false
    const arrivals = convoy.map((vehicle) => ({ vehicle, space: this.state.vehicles[vehicle]!.space! }))
    const rides: Move['rides'] = []
    settle(this.state, undefined, (person, vehicle) => rides.push({ person, vehicle }))
    this.playback.play({ arrivals, rides, towed }, outcome(this.state))
    const { kind } = this.state.vehicles[id]!
    this.notice = kind === 'taxi' || kind === 'limo' ? kind : null
    this.moves++
  }

  private refuse(id: number): void {
    const convoy = this.towing ? [id] : convoyOf(this.state, id)
    this.playback.hop(id)
    const limo = this.state.vehicles[id]!.kind === 'limo'
    const oneSpace = convoy.length > 1 && !hasRoom(this.state, id) && this.state.spaces.some(({ open, vehicle }, index) => index > 0 && open && vehicle === null)
    this.notice = limo ? 'red-carpet-taken' : oneSpace ? 'no-room-for-two' : 'no-space'
  }

  private show(): Playback {
    const playback = new Playback(this.level, this.state, this.calm, (event) => {
      if (event.type === 'finished') this.ending = event.outcome
      for (const listener of this.listeners) listener(event)
    })
    playback.expect(outcome(this.state))
    return playback
  }

  private read(): RoundStatus {
    return {
      left: this.playback.left,
      coins: this.playback.coins,
      undos: this.undos,
      canUndo: this.undos > 0 && this.history.length > 0 && this.ending !== 'won',
      tows: this.state.tows,
      towing: this.towing,
      unlockPrice: unlockPrice(this.state),
      notice: this.notice,
      ending: this.ending,
      stars: starsFor(this.state),
      moves: this.moves,
    }
  }

  private refresh(): void {
    const status = this.read()
    const keys = Object.keys(status) as (keyof RoundStatus)[]
    if (keys.every((key) => status[key] === this.status[key])) return
    this.status = status
    for (const callback of this.watchers) callback()
  }
}
