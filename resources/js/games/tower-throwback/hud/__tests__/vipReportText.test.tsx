import { loadMessages } from '@/i18n/translate'

import { vipReportText } from '../../vipFlavor'

describe('vipReportText', () => {
  beforeEach(async () => {
    document.documentElement.lang = 'fr'
    await loadMessages([(locale) => import(`../../lang/${locale}.json`)])
  })

  afterEach(async () => {
    document.documentElement.lang = 'en'
    await loadMessages([])
  })

  it('translates the reports kept in English in the save', () => {
    expect(vipReportText('Saw overflowing trash')).toBe('Des déchets débordaient')
    expect(vipReportText('Waited 12 min for an elevator')).toBe('12 min d’attente pour un ascenseur')
    expect(vipReportText('The cathedral is gone')).toBe('Disparition : cathédrale')
  })
})
