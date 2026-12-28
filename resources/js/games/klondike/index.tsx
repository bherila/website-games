import { mountPersistedGame } from '../_shared/mountPersistedGame'
import { KLONDIKE_GAME_DATA, KLONDIKE_SAVE_DATA } from './gameProgress'
import { KlondikeGame } from './KlondikeGame'

mountPersistedGame('klondike-root', () => <KlondikeGame />, [KLONDIKE_GAME_DATA, KLONDIKE_SAVE_DATA], (locale) => import(`./lang/${locale}.json`))
