import { t } from '@/i18n/translate'

import { CourseUpdateRequiredError } from '../adapters/HttpMandarinGateway'

/** What the player is told: never an internal error. */
export function loadErrorText(error: unknown): string {
  return error instanceof CourseUpdateRequiredError
    ? t('A course update is available. Reload to get the latest version.')
    : t('Could not load the course. Check your connection and reload to try again.')
}

/** The bootstrap fails before React mounts; keep its recovery control accessible. */
export function renderLoadError(root: HTMLElement, error: unknown, reload: () => void = () => window.location.reload()): void {
  root.replaceChildren()
  const message = document.createElement('p')
  message.setAttribute('role', 'alert')
  message.className = 'p-4 text-sm'
  message.textContent = loadErrorText(error)
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'm-4 rounded-lg bg-[#1e3c34] px-4 py-2 text-white'
  button.textContent = t('Reload')
  button.addEventListener('click', reload)
  root.append(message, button)
}
