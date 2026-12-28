import { DATABASE_GAME_PROGRESS_DATA } from '../_shared/databaseGameData'
import { mountPersistedGame } from '../_shared/mountPersistedGame'
import { GameSelectPage } from './GameSelectPage'
import { MANDARIN_PROGRESS_DATA } from './mandarinCatalogEntry'
import { registerGames } from './registerGames'

registerGames()

mountPersistedGame('game-select-root', () => <GameSelectPage />, [...DATABASE_GAME_PROGRESS_DATA, MANDARIN_PROGRESS_DATA], (locale) => import(`./lang/${locale}.json`))
