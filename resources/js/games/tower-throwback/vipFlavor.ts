import { msg, t } from '@/i18n/translate'

import { ITEM_DEFS } from './engine/catalog'
import type { VipRecord, VipTarget } from './gameTypes'

export interface VipFlavor {
  name: string
  title: string
  arrivalLine: string
}

export const VIP_TARGETS = [2, 3, 4, 5, 'tower'] as const satisfies readonly VipTarget[]

const FALLBACK_FLAVOR: VipFlavor = {
  name: msg('Skyline Guest'),
  title: msg('VIP inspector'),
  arrivalLine: msg('They are watching the tower operations closely.'),
}

const VIP_FLAVORS: Record<VipTarget, readonly VipFlavor[]> = {
  2: [
    { name: 'Avery Vell', title: msg('City desk critic'), arrivalLine: msg('They are touring the offices and street-level services.') },
    { name: 'Rowan Vale', title: msg('Downtown columnist'), arrivalLine: msg('They are checking whether the early tower has a pulse.') },
    { name: 'Mira Sable', title: msg('Neighborhood envoy'), arrivalLine: msg('They are looking for dependable access and clean amenities.') },
  ],
  3: [
    { name: 'Cassian Reed', title: msg('Regional development chair'), arrivalLine: msg('They expect smooth circulation and a stronger tenant mix.') },
    { name: 'Selene Ward', title: msg('Civic awards juror'), arrivalLine: msg('They are comparing your tower against the city shortlist.') },
    { name: 'Noel Maris', title: msg('Metro business editor'), arrivalLine: msg('They are weighing the tower as a serious destination.') },
  ],
  4: [
    { name: 'Iris Calder', title: msg('Luxury travel reviewer'), arrivalLine: msg('They need a clean suite and memorable amenities.') },
    { name: 'Theo Lark', title: msg('Hospitality board delegate'), arrivalLine: msg('They are measuring the hotel experience from curb to checkout.') },
    { name: 'Vera Quinn', title: msg('Concierge guild examiner'), arrivalLine: msg('They expect polish from the lobby through the suite.') },
  ],
  5: [
    { name: 'Dorian Pike', title: msg('International tower scout'), arrivalLine: msg('They are judging whether the building can carry a five-star name.') },
    { name: 'Lyra Holt', title: msg('Skyline council patron'), arrivalLine: msg('They want quiet luxury and flawless elevator service.') },
    { name: 'Emery Vale', title: msg('Penthouse society editor'), arrivalLine: msg('They are looking for a tower worthy of its address.') },
  ],
  tower: [
    { name: msg('The Crown Delegate'), title: msg('Tower status envoy'), arrivalLine: msg('They are here for the final walk through the landmark.') },
    { name: msg('The Skyline Chancellor'), title: msg('Civic landmark arbiter'), arrivalLine: msg('They will decide whether the tower deserves its crown.') },
    { name: msg('The Gold Ribbon Patron'), title: msg('Grand opening guest of honor'), arrivalLine: msg('They expect every signature space to be ready.') },
  ],
}

function stableHash(value: string): number {
  let hash = 2166136261
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619) >>> 0
  }
  return hash
}

export function vipVisitIdForTarget(target: VipTarget): string {
  return `target:${target}`
}

export function vipFlavorFor(target: VipTarget, visitId: string | number): VipFlavor {
  const flavors = VIP_FLAVORS[target]
  const index = stableHash(`${target}:${visitId}`) % flavors.length
  const flavor = flavors[index] ?? FALLBACK_FLAVOR
  return { name: t(flavor.name), title: t(flavor.title), arrivalLine: t(flavor.arrivalLine) }
}

export function vipDisplayName(target: VipTarget, visitId: string | number): string {
  const flavor = vipFlavorFor(target, visitId)
  return `${flavor.name}, ${flavor.title}`
}

/** Reports are kept in the save in English, so they are translated where they are shown. */
export function vipReportText(line: string): string {
  const minutes = /^Waited (\d+) min for an elevator$/.exec(line)?.[1]
  if (minutes !== undefined) {
    return t('Waited :minutes min for an elevator', { minutes: Number(minutes) })
  }
  const missing = /^The (.+) is gone$/.exec(line)?.[1]
  if (missing !== undefined) {
    const item = Object.values(ITEM_DEFS).find((def) => def.name.toLowerCase() === missing)
    return t('The :name is gone', { name: item ? t(item.name).toLowerCase() : missing })
  }

  return t(line)
}

export function vipReportLine(target: VipTarget, visitId: string | number, reportLine: string): string {
  return `${vipFlavorFor(target, visitId).name}: ${vipReportText(reportLine)}`
}

export function vipRecordDisplayName(record: VipRecord): string {
  return vipDisplayName(record.target, vipVisitIdForTarget(record.target))
}
