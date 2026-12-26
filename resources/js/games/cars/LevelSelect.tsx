import type { ReactElement } from 'react'

import { t } from '@/i18n/translate'

import { LevelSelectGrid } from '../_shared/LevelSelectGrid'
import type { SavedGameProgress } from './gameTypes'
import type { LevelDef } from './levels/levelTypes'

interface LevelSelectProps {
  levels: readonly LevelDef[]
  progress: SavedGameProgress
  onSelectLevel: (levelId: number) => void
}

export function LevelSelect({ levels, progress, onSelectLevel }: LevelSelectProps): ReactElement {
  return (
    <LevelSelectGrid
      emoji="🚗"
      exitHref="/"
      footer={t('More levels coming soon.')}
      levelIds={levels.map((level) => level.id)}
      progress={progress}
      title={t('Parking Pickup')}
      onSelectLevel={onSelectLevel}
    />
  )
}
