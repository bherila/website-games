import { createMuteStorage } from '../../_shared/audio/muteStorage'
import { KLONDIKE_MUTED_STORAGE_KEY } from '../gameTypes'

const storage = createMuteStorage(KLONDIKE_MUTED_STORAGE_KEY, 'flag')

export const loadMuted = storage.load
export const saveMuted = storage.save
