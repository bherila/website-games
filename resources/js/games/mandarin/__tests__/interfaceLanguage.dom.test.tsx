/**
 * A learner can put the buttons in Chinese. The questions ask what Chinese means, so the
 * choices and meanings must not follow, or the interface would give the answers away.
 */
import { fireEvent, render, screen, within } from '@testing-library/react'

import { loadMessages } from '@/i18n/translate'

import { findPreviewScenario } from '../adapters/previewScenarios'
import { createMemoryPreviewStore } from '../adapters/previewStore'
import { NULL_SFX_PLAYER } from '../audio/sfxRecipes'
import { MandarinGame } from '../MandarinGame'
import { createPreviewRuntime } from '../runtime/previewRuntime'

jest.mock('../scene/webglSupport', () => ({ probeWebGl: () => false }))

beforeEach(async () => {
  document.documentElement.lang = 'zh-Hans'
  await loadMessages([(locale) => import(`../lang/${locale}.json`)])
})

afterEach(async () => {
  document.documentElement.lang = 'en'
  await loadMessages([])
})

function startGame(): ReturnType<typeof createPreviewRuntime> {
  const store = createMemoryPreviewStore()
  store.saveSettings({ twoDMode: true, lowMotion: true })
  store.saveProgress({ version: 1, courseId: 'mandarin-foundations', contentVersion: '1.1.1', onboardingComplete: true, currentNodeId: 's1n1' })
  const runtime = createPreviewRuntime({ scenario: findPreviewScenario('fresh'), store, speechSynthesis: null, sfx: NULL_SFX_PLAYER, appendDelayMs: 0 })
  render(<MandarinGame runtime={runtime} />)

  return runtime
}

it('asks in English with Chinese buttons', async () => {
  const runtime = startGame()
  fireEvent.click(within(await screen.findByTestId('home-screen')).getByRole('button', { name: '开始' }))
  fireEvent.click(await screen.findByTestId('start-questions'))

  const question = await screen.findByTestId('listening-question')
  expect(within(question).getByRole('button', { name: '我不知道' })).toBeInTheDocument()
  expect(within(question).getByText('What does this person say?')).toHaveAttribute('lang', 'en')
  for (const option of within(question).getAllByTestId('answer-option')) {
    expect(option.textContent).not.toMatch(/\p{Script=Han}/u)
    expect(option.querySelector('[lang="en"]')).not.toBeNull()
  }
  runtime.dispose()
})

it('offers every language in Settings', async () => {
  const choose = jest.fn()
  Object.assign(window, { bwhLocale: { choose } })
  const runtime = startGame()
  await screen.findByTestId('home-screen')
  fireEvent.click(screen.getAllByRole('button', { name: '设置' })[0]!)

  const choice = await screen.findByTestId('language-choice')
  expect(within(choice).getAllByRole('button').map((button) => button.textContent)).toEqual(['English', 'Español', 'Français', '简体中文', '繁體中文'])
  expect(within(choice).getByRole('button', { name: '简体中文' })).toHaveAttribute('aria-current', 'true')
  fireEvent.click(within(choice).getByRole('button', { name: 'Français' }))
  expect(choose).toHaveBeenCalledWith('fr')
  runtime.dispose()
  Reflect.deleteProperty(window, 'bwhLocale')
})
