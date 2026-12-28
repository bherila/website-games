import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

import { LEVELS } from '../levels'
import { ParkingPickupGame } from '../ParkingPickupGame'
import { loadCampaign, loadLevel, saveLevel, saveWin } from '../progress'
import { createParkingView, type ParkingView } from '../scene/view'

jest.mock('../scene/view', () => ({ createParkingView: jest.fn() }))

const createView = jest.mocked(createParkingView)
const view = { resize: jest.fn(), draw: jest.fn(), pick: jest.fn(), project: jest.fn(() => ({ x: 0, y: 0 })), dispose: jest.fn() }

beforeEach(() => {
  window.localStorage.clear()
  jest.clearAllMocks()
  createView.mockImplementation(() => ({ ...view, canvas: document.createElement('canvas') }) as unknown as ParkingView)
  globalThis.ResizeObserver ??= class { observe(): void {} unobserve(): void {} disconnect(): void {} }
})

/** Opens a level from the level select, with every level up to it unlocked. */
function open(level: number, coins = 0): ReturnType<typeof render> {
  saveWin({ ...loadCampaign(), unlockedLevel: level, coins })
  const page = render(<ParkingPickupGame />)
  fireEvent.click(screen.getByTestId(`level-tile-${level}`))
  return page
}

const send = (id: number): void => { fireEvent.click(document.querySelector(`[data-vehicle="${id}"]`)!) }
const press = (name: string): void => { fireEvent.click(screen.getByRole('button', { name })) }

const vehicles = (): HTMLElement[] => within(screen.getByRole('group', { name: 'Vehicles in the lot' })).getAllByRole('button')

it('offers every vehicle by name behind a single tab stop', () => {
  open(13)
  expect(vehicles().filter(({ tabIndex }) => tabIndex === 0)).toHaveLength(1)
  for (const vehicle of vehicles()) expect(vehicle).toHaveAccessibleName(/seats?, (?:.*, )?(?:Can leave|Blocked)$/)
  expect(screen.getByText(/^In the loop: /)).toBeInTheDocument()
  expect(screen.getByText(/^Next in line: /)).toBeInTheDocument()
})

it('moves between vehicles with the arrow keys and sends one', () => {
  open(13)
  const first = vehicles().find(({ tabIndex }) => tabIndex === 0)!
  act(() => first.focus())
  fireEvent.keyDown(first, { key: 'ArrowDown' })
  expect(vehicles()).toContain(document.activeElement)
  expect(document.activeElement).not.toBe(first)

  const before = vehicles().length
  const free = vehicles().find((vehicle) => vehicle.textContent.endsWith('Can leave'))!
  act(() => free.focus())
  fireEvent.click(free)
  expect(vehicles().length).toBeLessThan(before)
  expect(vehicles()).toContain(document.activeElement)
})

it('says why a blocked vehicle stays', () => {
  open(13)
  fireEvent.click(vehicles().find((vehicle) => vehicle.textContent.endsWith('Blocked'))!)
  expect(screen.getByRole('status')).toHaveTextContent('Blocked. Move the vehicle in front first.')
})

it('turns shapes on and off, and remembers', () => {
  open(1)
  const toggle = screen.getByRole('button', { name: 'Show shapes with the colors' })
  expect(toggle).toHaveAttribute('aria-pressed', 'false')
  fireEvent.click(toggle)
  expect(toggle).toHaveAttribute('aria-pressed', 'true')
  press('Level select')
  fireEvent.click(screen.getByTestId('level-tile-1'))
  expect(screen.getByRole('button', { name: 'Show shapes with the colors' })).toHaveAttribute('aria-pressed', 'true')
})

it('offers to try again when the browser cannot draw the lot', async () => {
  const error = jest.spyOn(console, 'error').mockImplementation(() => {})
  createView.mockImplementationOnce(() => { throw new Error('No WebGL') })
  open(1)
  expect(await screen.findByRole('alert')).toHaveTextContent('Graphics unavailable')
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  expect(vehicles().length).toBeGreaterThan(0)
  error.mockRestore()
})

it('starts with one open level and no coins', () => {
  render(<ParkingPickupGame />)
  expect(screen.getAllByTestId(/^level-tile-/)).toHaveLength(LEVELS.length)
  expect(screen.getAllByTestId(/^level-tile-/).filter(({ dataset }) => dataset.unlocked === 'true')).toHaveLength(1)
  expect(screen.getByText('0 coins')).toBeInTheDocument()
})

it('picks an unfinished level up after a reload and from the level select', () => {
  const page = open(13)
  const total = vehicles().length
  for (const id of LEVELS[12]!.solution.slice(0, 2)) send(id)
  const left = vehicles().length
  expect(left).toBeLessThan(total)
  page.unmount()

  render(<ParkingPickupGame />)
  expect(screen.getByRole('heading', { name: 'Level 13' })).toBeInTheDocument()
  expect(vehicles()).toHaveLength(left)

  press('Level select')
  fireEvent.click(screen.getByTestId('level-tile-13'))
  expect(vehicles()).toHaveLength(left)

  press('Restart')
  expect(vehicles()).toHaveLength(total)
  expect(loadLevel()).toMatchObject({ level: 13, moves: [] })
})

it('keeps the win, its stars and its coins from the winning tap on', () => {
  open(1, 30)
  for (const id of LEVELS[0]!.solution) send(id)
  const campaign = loadCampaign()
  expect(campaign).toMatchObject({ unlockedLevel: 2, stars: { 1: 3 } })
  expect(campaign.coins).toBeGreaterThan(30)
  expect(loadLevel()).toBeNull()

  press('Level select')
  expect(screen.getByRole('button', { name: 'Level 1, 3 stars' })).toBeInTheDocument()
  expect(screen.getByText(`${campaign.coins} coins`)).toBeInTheDocument()
})

it('mutes, and remembers', () => {
  const page = open(1)
  press('Mute sound')
  page.unmount()
  render(<ParkingPickupGame />)
  fireEvent.click(screen.getByTestId('level-tile-1'))
  expect(screen.getByRole('button', { name: 'Unmute sound' })).toBeInTheDocument()
})

it('uses the same level picker for the daily, keeps its three stars and unlocks the next level', () => {
  render(<ParkingPickupGame />)
  fireEvent.click(screen.getByTestId('daily-challenge'))
  expect(screen.getByRole('status')).toHaveTextContent('Tap a car with a clear road')
  expect(screen.getByTestId('tap-hint')).toBeInTheDocument()
  for (const id of LEVELS[0]!.solution) send(id)
  expect(screen.queryByTestId('tap-hint')).not.toBeInTheDocument()
  press('Level select')
  const challenge = screen.getByTestId('daily-challenge')
  expect(challenge).toHaveTextContent('Daily challenge · Level 1')
  expect(challenge).toHaveTextContent('Three stars earned today!')
  expect(challenge).toHaveTextContent('Today 3/3 · Best 3/3')
  expect(screen.getByTestId('level-tile-2')).toBeEnabled()
})

it('pauses the controls on context loss and restores the same round', () => {
  open(1)
  send(LEVELS[0]!.solution[0]!)
  const before = loadLevel()
  const canvas = document.querySelector('canvas')!
  fireEvent(canvas, new Event('webglcontextlost', { cancelable: true }))
  for (const name of ['Undo, 3', 'Tow, 1', 'Open space, 100', 'Restart']) {
    expect(screen.getByRole('button', { name })).toBeDisabled()
  }
  expect(screen.getByRole('button', { name: 'Level select' })).toBeEnabled()
  fireEvent(canvas, new Event('webglcontextrestored'))
  expect(screen.getByRole('button', { name: 'Undo, 3' })).toBeEnabled()
  expect(loadLevel()).toEqual(before)
  expect(screen.queryByTestId('tap-hint')).not.toBeInTheDocument()
})

it('ignores a stale round after its coins have been paid out', () => {
  saveWin({ version: 1, unlockedLevel: 2, stars: { 1: 3 }, coins: 15 })
  saveLevel({ level: 1, coins: 0, moves: ['1', '0'], undos: 3 })
  render(<ParkingPickupGame />)
  expect(screen.getByTestId('level-tile-2')).toBeEnabled()
  expect(screen.getByText('15 coins')).toBeVisible()
})

it('leaves the previous campaign and its unfinished lot untouched after a new win', () => {
  const previous = {
    'bwh.cars-game.progress.v3': JSON.stringify({ version: 3, unlockedLevel: 20, stars: { 1: 3 } }),
    'bwh.cars-game.snapshot.v3': JSON.stringify({ version: 3, state: { level: 20 } }),
  }
  for (const [key, value] of Object.entries(previous)) localStorage.setItem(key, value)
  render(<ParkingPickupGame />)
  expect(screen.getByText(/40 new levels!/)).toBeVisible()
  expect(screen.getByTestId('level-tile-20')).toHaveAttribute('data-unlocked', 'false')
  fireEvent.click(screen.getByTestId('level-tile-1'))
  for (const id of LEVELS[0]!.solution) send(id)
  expect(loadCampaign()).toMatchObject({ unlockedLevel: 2, stars: { 1: 3 }, coins: 15 })
  for (const [key, value] of Object.entries(previous)) expect(localStorage.getItem(key)).toBe(value)
})
