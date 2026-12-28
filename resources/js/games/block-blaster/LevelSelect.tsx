import type { ReactElement } from 'react'

import { t } from '@/i18n/translate'

import { DailyChallenge } from '../_shared/DailyChallenge'
import { LevelSelectGrid } from '../_shared/LevelSelectGrid'
import type { SavedProgress } from './gameTypes'
import type { LevelDef } from './levels/levelTypes'

interface LevelSelectProps {
  levels: readonly LevelDef[]
  progress: SavedProgress
  onSelectLevel: (levelId: number) => void
}

export function LevelSelect({ levels, progress, onSelectLevel }: LevelSelectProps): ReactElement {
  return (
    <LevelSelectGrid
      weekly={{ game: 'block-blaster', stars: progress.stars }}
      challenge={(
        <DailyChallenge
          game="block-blaster"
          unlocked={Math.min(levels.length, progress.unlockedLevel)}
          best={(id) => t(':stars/3 stars', { stars: progress.stars[id] ?? 0 })}
          objective={(id) => {
            const level = levels[id - 1]
            const shots = level ? level.balls - (level.starThresholds?.threeStar ?? 0) : 0
            return shots === 1 ? t('Three stars in one shot.') : t('Three stars in :shots shots or fewer.', { shots })
          }}
          onPlay={onSelectLevel}
        />
      )}
      emoji={<span aria-hidden="true">🎪</span>}
      exitHref="/"
      levelIds={levels.map((level) => level.id)}
      progress={progress}
      title={t('Block Blaster')}
      onSelectLevel={onSelectLevel}
    />
  )
}
