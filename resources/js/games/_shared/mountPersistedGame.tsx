import { type ReactElement, StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'

import { loadMessages, type MessageLoader, t } from '@/i18n/translate'

import { type GameDataDefinition, initializeGameDataPersistence } from './gameDataPersistence'
import { prepareLearning } from './learning'
import { LEARNING_DATA } from './learning/state'

/** The text shared by every game; `mountPersistedGame` loads it, a game that mounts itself has to. */
export const loadSharedMessages: MessageLoader = (locale) => import(`./lang/${locale}.json`)

export function mountPersistedGame(
  mountId: string,
  renderGame: () => ReactElement,
  definitions: readonly GameDataDefinition[],
  /** The game's own translations; the shared ones are always loaded. */
  loadGameMessages?: MessageLoader,
): void {
  const mount = document.getElementById(mountId)
  if (!mount) {
    return
  }

  const root = createRoot(mount)
  const loaders = [loadSharedMessages, ...(loadGameMessages ? [loadGameMessages] : [])]

  void loadMessages(loaders)
    .then(() => {
      root.render(<div role="status">{t('Loading saved game…')}</div>)

      return initializeGameDataPersistence([...definitions, LEARNING_DATA])
    })
    .then(() => {
      void prepareLearning()
      root.render(
        <StrictMode>
          <PersistedGameRoot renderGame={renderGame} />
        </StrictMode>,
      )
    })
    .catch((error: unknown) => {
      console.error('Unable to load saved game data.', error)
      root.render(
        <div role="alert">
          <p>{t('Saved game data could not be loaded. Reload the page to try again.')}</p>
          <button type="button" onClick={() => window.location.reload()}>{t('Reload')}</button>
        </div>,
      )
    })
}

interface PersistedGameRootProps {
  renderGame: () => ReactElement
}

function PersistedGameRoot({ renderGame }: PersistedGameRootProps): ReactElement {
  const [hasConflict, setHasConflict] = useState(false)

  useEffect(() => {
    const handleConflict = (): void => setHasConflict(true)
    window.addEventListener('game-data-conflict', handleConflict)

    return () => window.removeEventListener('game-data-conflict', handleConflict)
  }, [])

  return (
    <>
      {hasConflict && (
        <div className="fixed inset-x-3 top-3 z-[10000] rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950 shadow-lg dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100" role="alert">
          {t('This game is active in another tab or device. This tab stopped saving its active game to protect the newer save. Reload to continue from the latest save.')}
        </div>
      )}
      {renderGame()}
    </>
  )
}
