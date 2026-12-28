import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

import { ParkingPickupGame } from '../ParkingPickupGame'
import { createParkingView, type ParkingView } from '../scene/view'

jest.mock('../scene/view', () => ({ createParkingView: jest.fn() }))

const createView = jest.mocked(createParkingView)
const view = { resize: jest.fn(), draw: jest.fn(), pick: jest.fn(), project: jest.fn(() => ({ x: 0, y: 0 })), dispose: jest.fn() }

beforeEach(() => {
  jest.clearAllMocks()
  createView.mockImplementation(() => ({ ...view, canvas: document.createElement('canvas') }) as unknown as ParkingView)
  globalThis.ResizeObserver ??= class { observe(): void {} unobserve(): void {} disconnect(): void {} }
})

const vehicles = (): HTMLElement[] => within(screen.getByRole('group', { name: 'Vehicles in the lot' })).getAllByRole('button')

it('offers every vehicle by name behind a single tab stop', () => {
  render(<ParkingPickupGame firstLevel={13} />)
  expect(vehicles().filter(({ tabIndex }) => tabIndex === 0)).toHaveLength(1)
  for (const vehicle of vehicles()) expect(vehicle).toHaveAccessibleName(/seats?, (?:.*, )?(?:Can leave|Blocked)$/)
  expect(screen.getByText(/^In the loop: /)).toBeInTheDocument()
  expect(screen.getByText(/^Next in line: /)).toBeInTheDocument()
})

it('moves between vehicles with the arrow keys and sends one', () => {
  render(<ParkingPickupGame firstLevel={13} />)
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
  render(<ParkingPickupGame firstLevel={13} />)
  fireEvent.click(vehicles().find((vehicle) => vehicle.textContent.endsWith('Blocked'))!)
  expect(screen.getByRole('status')).toHaveTextContent('Blocked. Move the vehicle in front first.')
})

it('turns shapes on and off', () => {
  render(<ParkingPickupGame />)
  const toggle = screen.getByRole('button', { name: 'Show shapes with the colors' })
  expect(toggle).toHaveAttribute('aria-pressed', 'false')
  fireEvent.click(toggle)
  expect(toggle).toHaveAttribute('aria-pressed', 'true')
})

it('offers to try again when the browser cannot draw the lot', async () => {
  const error = jest.spyOn(console, 'error').mockImplementation(() => {})
  createView.mockImplementationOnce(() => { throw new Error('No WebGL') })
  render(<ParkingPickupGame />)
  expect(await screen.findByRole('alert')).toHaveTextContent('Graphics unavailable')
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  expect(vehicles().length).toBeGreaterThan(0)
  error.mockRestore()
})
