import { msg } from '@/i18n/translate'

import type { RideColor, Rider, VehicleKind } from './engine/types'
import { UNLOCK_PRICES, VEHICLE_FARE, VIP_TIP } from './engine/types'
import type { Notice } from './play/round'

export const COLOR_NAMES: Record<RideColor, string> = {
  red: msg('Red'), blue: msg('Blue'), green: msg('Green'), violet: msg('Violet'), orange: msg('Orange'), pink: msg('Pink'),
}
export const RIDER_NAMES: Record<Rider, string> = { ...COLOR_NAMES, vip: 'VIP' }
export const KIND_NAMES: Record<VehicleKind, string> = {
  car: msg('Car'), van: msg('Van'), bus: msg('Bus'), taxi: msg('Taxi'), limo: msg('Limo'),
}

export const NOTICES: Record<Notice, string> = {
  blocked: msg('Blocked. Move the vehicle in front first.'),
  'no-space': msg('Every space is taken. Fill a vehicle or open a space.'),
  'no-room-for-two': msg('These two are chained together and need two free spaces.'),
  'red-carpet-taken': msg('The red carpet is taken.'),
  taxi: msg('A taxi takes whoever has waited longest without a ride.'),
  limo: msg('The limo is on the red carpet for the VIP.'),
  'tow-ready': msg('Choose any vehicle to tow, even a blocked one.'),
  undone: msg('Went back one move.'),
  opened: msg('The space stays open for this level.'),
  'open-in-order': msg('Open the yellow space first.'),
  'cannot-afford': msg('That space costs :price coins. A full vehicle pays :fare, and a VIP pays :tip.'),
}
export const noticeValues = (price: number | null): Record<string, number> => ({ price: price ?? UNLOCK_PRICES[0], fare: VEHICLE_FARE, tip: VIP_TIP })
