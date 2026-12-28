/** The package names a type file that it doesn't ship. Its `viewBox` can be overridden to crop a card. */
declare module '@letele/playing-cards' {
  import type { ComponentType, SVGProps } from 'react'

  type CardArt = ComponentType<SVGProps<SVGSVGElement>>
  export const Cj: CardArt, Cq: CardArt, Ck: CardArt
  export const Dj: CardArt, Dq: CardArt, Dk: CardArt
  export const Hj: CardArt, Hq: CardArt, Hk: CardArt
  export const Sj: CardArt, Sq: CardArt, Sk: CardArt
}
