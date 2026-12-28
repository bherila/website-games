import { createRoot } from 'react-dom/client'

import { loadMessages, type MessageLoader } from '@/i18n/translate'

import { loadSharedMessages, mountPersistedGame } from '../_shared/mountPersistedGame'
import { readParkingPickupVisualTestOptions } from '../cars/visualTestMode'
import { ParkingPickupGame } from './ParkingPickupGame'
import { PARKING_PICKUP_GAME_DATA, TOTAL_LEVELS } from './progress'

const mountId = 'parking-pickup-root'
const messages: MessageLoader = (locale) => import(`./lang/${locale}.json`)
const visual = readParkingPickupVisualTestOptions()

if (visual.enabled) {
  // Even hydrating a signed-in game can migrate guest saves. Bypass it for the screenshot harness.
  const mount = document.getElementById(mountId)
  const level = Math.min(visual.level ?? 1, TOTAL_LEVELS)
  if (mount) void loadMessages([loadSharedMessages, messages]).then(() => {
    createRoot(mount).render(<ParkingPickupGame visual={{ ...visual, level }} />)
  })
} else {
  mountPersistedGame(mountId, () => <ParkingPickupGame />, PARKING_PICKUP_GAME_DATA, messages)
}
