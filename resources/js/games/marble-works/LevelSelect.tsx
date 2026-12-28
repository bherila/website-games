import type { ReactElement } from 'react'

import { t } from '@/i18n/translate'

import { LevelSelectGrid } from '../_shared/LevelSelectGrid'
import type { LevelStarsProgress } from '../_shared/levelStarsProgress'
import type { LevelDef } from './levels/levelTypes'

interface LevelSelectProps {
  levels: readonly LevelDef[]
  progress: LevelStarsProgress
  onSelectLevel: (levelId: number) => void
}

export function LevelSelect({ levels, progress, onSelectLevel }: LevelSelectProps): ReactElement {
  return (
    <LevelSelectGrid
      emoji="🎢"
      exitHref="/"
      footer={t('Build a run, press Go, and land the marble in the basket.')}
      levelTitle={(id) => t(levels.find((level) => level.id === id)?.title ?? '')}
      levelIds={levels.map((level) => level.id)}
      progress={progress}
      title={t('Marble Works')}
      onSelectLevel={onSelectLevel}
    />
  )
}
