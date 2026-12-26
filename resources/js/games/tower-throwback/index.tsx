import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { loadMessages } from '@/i18n/translate'

import { loadSharedMessages } from '../_shared/mountPersistedGame'
import { TowerGame } from './TowerGame'

const mount = document.getElementById('tower-game-root')

if (mount) {
  void loadMessages([loadSharedMessages, (locale) => import(`./lang/${locale}.json`)]).then(() => {
    createRoot(mount).render(
      <StrictMode>
        <TowerGame />
      </StrictMode>,
    )
  })
}
