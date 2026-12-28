import { mountPersistedGame } from '../_shared/mountPersistedGame'
import { ParkingPickupGame } from './ParkingPickupGame'
import { PARKING_PICKUP_GAME_DATA } from './progress'

mountPersistedGame('parking-pickup-root', () => <ParkingPickupGame />, PARKING_PICKUP_GAME_DATA, (locale) => import(`./lang/${locale}.json`))
