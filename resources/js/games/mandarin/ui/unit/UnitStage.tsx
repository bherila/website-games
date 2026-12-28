import type { ReactElement, ReactNode } from 'react'

import { t } from '@/i18n/translate'
import { cn } from '@/lib/utils'

import type { StageScene } from '../../domain/units'

interface UnitStageProps {
  scene: StageScene
  zh?: string | null
  en?: string | null
  /** Shorter on a phone, so a question and its answers fit under the picture. */
  compact?: boolean
}

/** The kitchen where the unit's story happens, with the line being read as its subtitle. */
export function UnitStage({ scene, zh, en, compact = false }: UnitStageProps): ReactElement {
  return (
    <figure className="relative overflow-hidden rounded-2xl bg-[#0a212b]" data-testid="unit-stage">
      <Kitchen scene={scene} compact={compact} />
      {/* Below the picture from `lg`, where there is room, so it never covers the friends. */}
      <figcaption
        className="absolute inset-x-3 bottom-3 min-h-0 text-center text-white [text-shadow:0_2px_3px_#000,0_0_10px_#000b] lg:static lg:flex lg:min-h-28 lg:flex-col lg:justify-center lg:px-3 lg:py-4"
        aria-live="polite"
        data-testid="unit-subtitle"
      >
        {zh && <p lang="zh-Hans" className={cn('font-bold leading-tight sm:text-4xl', zh.length > 10 ? 'text-2xl' : 'text-3xl')}>{zh}</p>}
        {en && <p lang="en" className="text-base font-semibold sm:text-lg">{en}</p>}
      </figcaption>
    </figure>
  )
}

function sceneLabel(scene: StageScene): string {
  switch (scene) {
    case 'cake': return t('A kitchen in the evening. Two friends stand by a table with a cake.')
    case 'door': return t('A kitchen in the evening. One friend is inside, the other is at the open door.')
    default: return t('A kitchen in the evening. Two friends stand by an empty plate.')
  }
}

function Kitchen({ scene, compact }: { scene: StageScene; compact: boolean }): ReactElement {
  const doorOpen = scene === 'door'
  return (
    <svg viewBox="0 0 800 430" preserveAspectRatio="xMidYMax slice" role="img" aria-label={sceneLabel(scene)} className={cn('block w-full lg:aspect-[800/430] lg:h-auto', compact ? 'h-[clamp(96px,17dvh,200px)]' : 'h-[min(30dvh,260px)]')}>
      <rect width="800" height="430" fill="#1f6474" />
      <path d="M0 0H800V120L0 210Z" fill="#287585" />
      <rect y="336" width="800" height="94" fill="#143f4b" />
      <rect x="314" y="46" width="172" height="142" rx="4" fill="#f3ead8" />
      <rect x="324" y="56" width="152" height="122" fill="#17324a" />
      <circle cx="440" cy="86" r="14" fill="#ffe7ae" />
      <path d="M324 150l22-26 18 18 26-38 24 34 20-20 42 36v24H324z" fill="#0e2234" />
      <path d="M400 56v122M324 116h152" stroke="#f3ead8" strokeWidth="6" />
      <rect x="592" y="66" width="140" height="272" fill="#f3ead8" />
      <rect x="604" y="78" width="116" height="260" fill={doorOpen ? '#0e2a35' : '#e2452f'} />
      {doorOpen
        ? (
            <>
              <path d="M604 78l-58 24v252l58-16z" fill="#c23522" />
              <circle cx="560" cy="226" r="6" fill="#ffd36b" />
            </>
          )
        : (
            <>
              <path d="M620 96h84v92h-84zM620 206h84v112h-84z" fill="none" stroke="#c23522" strokeWidth="6" />
              <circle cx="614" cy="214" r="6" fill="#ffd36b" />
            </>
          )}
      <path d="M40 118H176" stroke="#f3ead8" strokeWidth="9" />
      <path d="M56 114v-34h30v34zM132 114q-4-30 14-30t14 30z" fill="#e8b25a" />
      <path d="M98 114v-46h22v46z" fill="#e2452f" />
      <Friend x={doorOpen ? 200 : 215} shirt="#fff" shade="#cfdcdf">
        <path d="M-29 74Q-38 0 0-2Q38 0 30 74Q24 60 25 34Q10 26 4 12Q-8 28-25 32Q-24 60-29 74Z" fill="#23202a" />
      </Friend>
      <Friend x={doorOpen ? 655 : 585} shirt="#f0b54a" shade="#cf9330">
        <path d="M-27 34Q-32-2 0-4Q32-2 27 34Q22 16 8 14Q-12 18-20 12Q-26 22-27 34Z" fill="#2b221f" />
        {scene === 'plate' && <path d="M-6 40q6-8 12 0q0 6-6 6q-7 0-6-6z" fill="#fff" />}
      </Friend>
      <path d="M250 296H550L574 318H226Z" fill="#d59a5b" />
      <path d="M226 318H574V334H226Z" fill="#a96f38" />
      <path d="M252 334h20l-6 96h-16zM528 334h20l2 96h-16z" fill="#8a5728" />
      <ellipse cx="400" cy="294" rx="70" ry="9" fill="#fff" />
      {scene === 'cake'
        ? (
            <>
              <path d="M352 292v-34q48-14 96 0v34z" fill="#fbeedd" />
              <path d="M352 258q48-20 96 0q0 12-10 12q-8 0-10 8q-6 4-10-6q-8-6-14 4q-6 10-14 0q-6-8-14 0q-8 6-12-4q-12 2-12-14z" fill="#e2452f" />
              <path d="M400 246v-24" stroke="#fff" strokeWidth="5" />
              <path d="M400 206q9 10 0 17q-9-7 0-17z" fill="#ffd36b" />
            </>
          )
        : <path d="M372 288l8-5 7 5zM408 289l10-7 8 7zM394 290l5-4 5 4z" fill="#fbeedd" />}
    </svg>
  )
}

function Friend({ x, shirt, shade, children }: { x: number; shirt: string; shade: string; children: ReactNode }): ReactElement {
  return (
    <g transform={`translate(${x} 178)`}>
      <path d="M-46 180H48L44 262H8L2 200L-6 262H-42Z" fill="#22303a" />
      <path d="M-52 190Q-54 92-20 78Q0 86 20 78Q56 92 54 190Z" fill={shirt} />
      <path d="M20 78Q56 92 54 190H22Q34 130 12 82Z" fill={shade} />
      <path d="M-9 58h20v22q-10 10-20 0z" fill="#d9a47f" />
      <ellipse cy="36" rx="25" ry="29" fill="#f0c4a0" />
      <path d="M12 12Q28 22 24 48Q18 62 6 64Q18 44 12 12Z" fill="#dfa983" />
      <circle cx="-9" cy="37" r="2.6" fill="#1d1d22" />
      <circle cx="8" cy="37" r="2.6" fill="#1d1d22" />
      <path d="M-7 49q7 6 14 0" stroke="#8c3b2f" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      {children}
    </g>
  )
}
