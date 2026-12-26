import type { ReactElement } from 'react'

import { t } from '@/i18n/translate'

import { ELEMENTS } from '../catalog'
import type { ElementId } from '../gameTypes'
import { GameIcon, INLINE_ICON } from './GameIcon'

/** An element's icon and name, for the middle of a sentence. */
export function ElementName({ element }: { element: ElementId }): ReactElement {
  return <><GameIcon className={INLINE_ICON} name={element} /> {t(ELEMENTS[element].name)}</>
}
