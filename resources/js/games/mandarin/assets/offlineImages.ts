import { VISUAL_REGISTRY } from './visualRegistry'

// Keep each version query and the fallback used when a browser cannot decode the WebP.
export default Object.values(VISUAL_REGISTRY).flatMap(({ src, fallbackSrc }) => [src, fallbackSrc])
