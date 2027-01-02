import { blockerOf, canRepair, canTap, convoyOf, copyState, hasRoom, isBroken, isFree, outcome, pathIsClear, peopleLeft, repairOf, settle, starsFor, startLevel, tap, tow, unlockPrice, unlockSpace } from '../engine/rules'
import { type GameState, type Level, type Rider, STARTING_SPACES, VIP_SPACE } from '../engine/types'
import { type Move, Playback, type PlaybackEvent } from './playback'

export const UNDOS_PER_LEVEL = 3

/** Something the player should be told about their last action. */
export type Notice =
  | 'blocked' | 'broke-down' | 'repair-called' | 'under-repair' | 'repaired' | 'no-space-to-repair' | 'no-space' | 'no-room-for-two' | 'red-carpet-taken' | 'taxi' | 'limo' | 'tow-ready' | 'undone' | 'opened' | 'open-in-order' | 'cannot-afford'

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
  /** What stands in the way of the blocked vehicle that was just tapped. */
  blocker: number | null
  /** Set once everything has come to rest. */
  ending: 'won' | 'jammed' | null
  stars: 1 | 2 | 3
  /** Rises when the vehicles that can be chosen may have changed. */
  moves: number
}

/** What a round tells its listeners: everything the playback shows, and what the controls did. */
export type RoundEvent = PlaybackEvent | { type: 'undone' | 'opened' | 'refused' | 'broke-down' }

/**
 * A level in progress, small enough to save after every move. The rules always play the same moves
 * the same way, so the moves alone bring back the lot, the line and what can be undone.
 */
export interface SavedRound {
  /** Coins at the start of the level. */
  coins: number
  /** Undos left. */
  undos: number
  /** `5` sends vehicle 5, or calls the repair truck when it has broken down, `tow 5` tows it, and `open` opens the next space. */
  moves: string[]
}

const OPEN = 'open'
const TOW = 'tow '

/** Makes one move in the rules. Returns what the playback has to show, or null when the move is not possible. */
function apply(state: GameState, move: string): Move | null {
  if (move === OPEN) return unlockSpace(state) ? { arrivals: [], rides: [], repaired: [], towed: false } : null
  const towed = move.startsWith(TOW)
  const number = towed ? move.slice(TOW.length) : move
  const id = Number(number)
  if (!/^\d+$/.test(number) || !state.vehicles[id]) return null
  const calls = !towed && canRepair(state, id)
  const convoy = towed ? [id] : convoyOf(state, id)
  const before = state.repairs.map(({ vehicle }) => vehicle)
  if (!(towed ? tow(state, id) : tap(state, id))) return null
  if (calls) {
    const call = { vehicle: id, space: repairOf(state, id)!.space }
    settle(state)
    return { arrivals: [], rides: [], call, repaired: repairOf(state, id) ? [] : [id], towed }
  }
  // Read before anyone boards, because a vehicle that fills up gives its space away.
  const arrivals = convoy.map((vehicle) => ({ vehicle, space: state.vehicles[vehicle]!.space! }))
  const rides: Move['rides'] = []
  settle(state, undefined, (person, vehicle) => rides.push({ person, vehicle }))
  return { arrivals, rides, repaired: before.filter((vehicle) => !repairOf(state, vehicle)), towed }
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
  private blocker: number | null = null
  private ending: RoundStatus['ending'] = null
  /** Every move so far, with the game before it. */
  private readonly history: { move: string, before: GameState }[] = []
  private readonly watchers = new Set<() => void>()
  private readonly listeners = new Set<(event: RoundEvent) => void>()

  constructor(readonly level: Level, readonly startCoins: number, private readonly calm: boolean, saved?: SavedRound) {
    this.state = startLevel(level, startCoins)
    if (saved) this.replay(saved)
    this.playback = this.show()
    this.status = this.read()
  }

  /** Picks a saved level up where it was left, or returns null when the save does not fit the level. */
  static resume(level: Level, saved: SavedRound, calm: boolean): Round | null {
    try {
      return new Round(level, saved.coins, calm, saved)
    } catch {
      return null
    }
  }

  save(): SavedRound {
    return { coins: this.startCoins, undos: this.undos, moves: this.history.map(({ move }) => move) }
  }

  /** True from the winning tap on, while the last people are still on their way. */
  get isWon(): boolean {
    return peopleLeft(this.state) === 0
  }

  /** For `useSyncExternalStore`: calls back when `status` changes. */
  readonly watch = (callback: () => void): (() => void) => {
    this.watchers.add(callback)
    return () => { this.watchers.delete(callback) }
  }

  listen(listener: (event: RoundEvent) => void): () => void {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  step(seconds: number): void {
    this.playback.step(seconds)
    this.refresh()
  }

  /** Sends a vehicle out, or tows it when the tow truck is ready. */
  tap(id: number): void {
    if (this.ending || this.isWon || this.state.vehicles[id]?.status !== 'lot') return
    this.blocker = null
    if (this.towing) this.move(id, true)
    else if (canTap(this.state, id)) this.move(id, false)
    else if (isBroken(this.state.vehicles[id]!)) {
      this.playback.hop(id)
      this.notice = repairOf(this.state, id) ? 'under-repair' : 'no-space-to-repair'
    }
    else if (!pathIsClear(this.state, id)) {
      this.playback.bump(convoyOf(this.state, id))
      this.blocker = blockerOf(this.state, id)
      this.notice = 'blocked'
    } else this.refuse(id)
    this.refresh()
  }

  toggleTow(): void {
    if (this.ending || this.isWon || this.state.tows < 1) return
    this.towing = !this.towing
    this.blocker = null
    this.notice = this.towing ? 'tow-ready' : null
    this.refresh()
  }

  /** Opens the next locked space. `space` is the one that was tapped, if any. */
  unlock(space?: number): void {
    const price = unlockPrice(this.state)
    if (price === null || this.isWon) return
    if (space !== undefined && this.state.spaces[space]?.open !== false) return
    const inOrder = space === undefined || space === 1 + STARTING_SPACES + this.state.unlocked
    if (!inOrder || this.state.coins < price) {
      this.notice = inOrder ? 'cannot-afford' : 'open-in-order'
      this.tell({ type: 'refused' })
    } else {
      this.history.push({ move: OPEN, before: copyState(this.state) })
      apply(this.state, OPEN)
      this.playback.coins -= price
      this.playback.expect(outcome(this.state))
      this.ending = null
      this.notice = 'opened'
      this.moves++
      this.tell({ type: 'opened' })
    }
    this.refresh()
  }

  undo(): void {
    const last = this.undos > 0 && !this.isWon ? this.history.pop() : undefined
    if (!last) return
    this.undos--
    this.state = last.before
    this.towing = false
    this.blocker = null
    this.ending = null
    this.notice = 'undone'
    this.playback = this.show()
    this.moves++
    this.tell({ type: 'undone' })
    this.refresh()
  }

  /** Whom the player can see coming: everyone in the loop, then the next few in line. */
  waiting(ahead: number): { inLoop: Rider[], next: Rider[] } {
    const { loop, next, people } = this.state
    return { inLoop: loop.flatMap((person) => (person === null ? [] : [people[person]!])), next: people.slice(next, next + ahead) }
  }

  /** Spaces a vehicle other than the limo could still take. */
  get freeSpaces(): number {
    return this.state.spaces.filter((_, index) => index !== VIP_SPACE && isFree(this.state, index)).length
  }

  private move(id: number, towed: boolean): void {
    const before = copyState(this.state)
    const move = `${towed ? TOW : ''}${id}`
    const shown = apply(this.state, move)
    if (!shown) {
      this.refuse(id)
      return
    }
    this.history.push({ move, before })
    this.towing = false
    this.playback.play(shown, outcome(this.state))
    const { kind } = this.state.vehicles[id]!
    const brokeDown = this.state.vehicles.some((vehicle, other) => isBroken(vehicle) && !isBroken(before.vehicles[other]!))
    this.notice = brokeDown ? 'broke-down'
      : shown.repaired.length ? 'repaired'
        : shown.call ? 'repair-called'
          : kind === 'taxi' || kind === 'limo' ? kind : null
    if (brokeDown) this.tell({ type: 'broke-down' })
    this.moves++
  }

  private replay({ moves, undos }: SavedRound): void {
    for (const move of moves) {
      const before = copyState(this.state)
      if (!apply(this.state, move)) throw new Error(`The saved move "${move}" is not possible.`)
      this.history.push({ move, before })
    }
    this.undos = Math.min(UNDOS_PER_LEVEL, undos)
  }

  private tell(event: RoundEvent): void {
    for (const listener of this.listeners) listener(event)
  }

  private refuse(id: number): void {
    const convoy = this.towing ? [id] : convoyOf(this.state, id)
    this.playback.hop(id)
    const limo = this.state.vehicles[id]!.kind === 'limo'
    const oneSpace = convoy.length > 1 && !hasRoom(this.state, id) && this.freeSpaces > 0
    this.notice = limo ? 'red-carpet-taken' : oneSpace ? 'no-room-for-two' : 'no-space'
  }

  private show(): Playback {
    const playback = new Playback(this.level, this.state, this.calm, (event) => {
      if (event.type === 'finished') this.ending = event.outcome
      this.tell(event)
    })
    playback.expect(outcome(this.state))
    return playback
  }

  private read(): RoundStatus {
    return {
      left: this.playback.left,
      coins: this.playback.coins,
      undos: this.undos,
      canUndo: this.undos > 0 && this.history.length > 0 && !this.isWon,
      tows: this.state.tows,
      towing: this.towing,
      unlockPrice: unlockPrice(this.state),
      notice: this.notice,
      blocker: this.blocker,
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
