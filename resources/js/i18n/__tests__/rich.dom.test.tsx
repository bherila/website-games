import { render } from '@testing-library/react'

import { tRich } from '../rich'
import { loadMessages } from '../translate'

afterEach(async () => {
  document.documentElement.lang = 'en'
  await loadMessages([])
})

it('puts elements where the translated sentence needs them', async () => {
  document.documentElement.lang = 'fr'
  await loadMessages([() => Promise.resolve({ default: { ':count lines, read :link': 'Lis :link (:count lignes)' } })])
  const { container } = render(<p>{tRich(':count lines, read :link', { count: 1200, link: <a href="/x">ici</a> })}</p>)

  expect(container.innerHTML.replace(/\s/g, ' ')).toBe('<p>Lis <a href="/x">ici</a> (1 200 lignes)</p>')
})
