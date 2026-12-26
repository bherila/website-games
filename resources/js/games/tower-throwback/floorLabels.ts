import { formatNumber } from '@/i18n/translate'

/** A measurement with one decimal, in the page's number format. */
export function oneDecimal(value: number): string {
  return formatNumber(value, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
}

/** Shared floor naming for HUD text and scene labels. */
export function floorLabel(floor: number): string {
  return floor < 0 ? `B${Math.abs(floor)}` : String(floor)
}
