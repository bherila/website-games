import { TWENTY48_GAME_DATA, TWENTY48_SAVE_DATA } from '../2048/gameProgress'
import { BLOCK_BLASTER_GAME_DATA } from '../block-blaster/gameProgress'
import { CHICKS_GAME_DATA } from '../chicks-challenge/gameProgress'
import { HOVER_GAME_DATA } from '../hover/gameProgress'
import { KLONDIKE_GAME_DATA, KLONDIKE_SAVE_DATA } from '../klondike/gameProgress'
import { MARBLE_SORT_CATALOG_GAME_DATA, MARBLE_SORT_GAME_DATA } from '../marble-sort/gameProgress'
import { MARBLE_WORKS_GAME_DATA } from '../marble-works/gameProgress'
import { MATH_HORDE_GAME_DATA } from '../math-horde/gameProgress'
import { PARKING_PICKUP_CATALOG_GAME_DATA, PARKING_PICKUP_GAME_DATA } from '../parking-pickup/progress'
import { PLATE_ESCAPE_GAME_DATA } from '../plate-escape/gameProgress'
import { TOWER_DEFENSE_GAME_DATA } from '../tower-defense/gameProgress'
import { TOWER_DEFENSE_SAVE_DATA } from '../tower-defense/runProgress'

export const DATABASE_GAME_PROGRESS_DATA = [
  CHICKS_GAME_DATA,
  BLOCK_BLASTER_GAME_DATA,
  PLATE_ESCAPE_GAME_DATA,
  MARBLE_SORT_CATALOG_GAME_DATA,
  PARKING_PICKUP_CATALOG_GAME_DATA,
  HOVER_GAME_DATA,
  MATH_HORDE_GAME_DATA,
  TWENTY48_GAME_DATA,
  MARBLE_WORKS_GAME_DATA,
  TOWER_DEFENSE_GAME_DATA,
  KLONDIKE_GAME_DATA,
] as const

export const DATABASE_GAME_DATA = [
  CHICKS_GAME_DATA,
  BLOCK_BLASTER_GAME_DATA,
  PLATE_ESCAPE_GAME_DATA,
  ...MARBLE_SORT_GAME_DATA,
  ...PARKING_PICKUP_GAME_DATA,
  HOVER_GAME_DATA,
  MATH_HORDE_GAME_DATA,
  TWENTY48_GAME_DATA,
  TWENTY48_SAVE_DATA,
  MARBLE_WORKS_GAME_DATA,
  TOWER_DEFENSE_GAME_DATA,
  TOWER_DEFENSE_SAVE_DATA,
  KLONDIKE_GAME_DATA,
  KLONDIKE_SAVE_DATA,
] as const
