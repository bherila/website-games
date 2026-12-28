import { render, screen } from '@testing-library/react'

import { OfflineGames } from '../OfflineGames'

const saved = { ready: ['/parking-pickup'], complete: true, bytes: 512 }

it('distinguishes a pending update from a finished offline install', () => {
  const props = { status: saved, failed: false, busy: false, download: jest.fn(), stale: true, installing: false }
  const { rerender } = render(<OfflineGames {...props} />)
  expect(screen.getByRole('heading').textContent).toBe('Offline update pending')
  rerender(<OfflineGames {...props} installing />)
  expect(screen.getByRole('heading').textContent).toBe('Updating offline games…')
  expect(screen.getByRole('button').hasAttribute('disabled')).toBe(true)
  rerender(<OfflineGames {...props} stale={false} />)
  expect(screen.getByRole('heading').textContent).toContain('games saved offline')
})
