import { render, screen } from '@testing-library/react'

import { OverlayDialog } from '../OverlayDialog'

describe('OverlayDialog', () => {
  it('takes focus from play when it opens, without focusing a button', () => {
    render(<OverlayDialog aria-label="Level complete"><button type="button">Next level</button></OverlayDialog>)

    expect(screen.getByRole('dialog', { name: 'Level complete' })).toHaveFocus()
  })

  it('leaves focus on a control inside that asked for it', () => {
    render(<OverlayDialog aria-label="Game paused"><button autoFocus type="button">Resume</button></OverlayDialog>)

    expect(screen.getByRole('button', { name: 'Resume' })).toHaveFocus()
  })
})
