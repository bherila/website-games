import type { CardAnswer } from './schedule'

/** Every card pays, because the practice is the point. Knowing the answer pays double. */
export const POINTS: Readonly<Record<CardAnswer, number>> = { correct: 2, wrong: 1, unknown: 1, seen: 1 }

/** The price of a boost, the same in every game: about two breaks of two cards. */
export const BOOST_PRICE = 6
