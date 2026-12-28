import type { BlockPlacement, LevelDef } from './levelTypes'

/**
 * The Block Blaster campaign (see docs/games/block-blaster.md).
 * Coordinates are the level author's own; budgets/thresholds/platform shapes/rotation/teaching
 * intent follow the spec table. Every level is checked by `__tests__/levels.test.ts` (placement
 * rules + difficulty curve) and `__tests__/levelStability.test.ts` (8s of real cannon-es
 * simulation with no ball fired).
 */
export const LEVELS: readonly LevelDef[] = [
  // ---- Phase 1 — wordless tutorial (1-6) ----
  {
    id: 1,
    balls: 5,
    starThresholds: { twoStar: 2, threeStar: 4 },
    platforms: [
      {
        shape: 'round',
        radius: 2.2,
        topY: 2,
        center: [0, 0],
        blocks: [
          { type: 'crate', position: [0, 0, 0] },
        ],
      },
    ],
    hint: { platform: 0, block: 0 },
  },
  {
    id: 2,
    balls: 5,
    starThresholds: { twoStar: 1, threeStar: 3 },
    platforms: [
      {
        shape: 'round',
        radius: 2.4,
        topY: 2,
        center: [0, 0],
        blocks: [
          { type: 'crate', position: [-0.8, 0, 0] },
          { type: 'crate', position: [0.8, 0, 0] },
        ],
      },
    ],
    hint: { platform: 0, block: 0 },
  },
  {
    id: 3,
    balls: 3,
    starThresholds: { twoStar: 1, threeStar: 2 },
    platforms: [
      {
        shape: 'round',
        radius: 2.2,
        topY: 2,
        center: [0, 0],
        blocks: [
          { type: 'crate', position: [0, 0, 0] },
          { type: 'crate', position: [0, 1.0, 0] },
          { type: 'crate', position: [0, 2.0, 0] },
        ],
      },
    ],
    hint: { platform: 0, block: 0 },
  },
  {
    id: 4,
    balls: 4,
    starThresholds: { twoStar: 1, threeStar: 2 },
    platforms: [
      {
        shape: 'round',
        radius: 1.85,
        topY: 2,
        center: [0, 0],
        blocks: [
          { type: 'crate', position: [0, 0, 0] },
          { type: 'crate', position: [0, 1, 0] },
          { type: 'plank', position: [0, 2, 0] },
          { type: 'crate', position: [-0.72, 2.3, 0] },
          { type: 'crate', position: [0.72, 2.3, 0] },
        ],
      },
    ],
    hint: { platform: 0, block: 0 },
  },
  {
    id: 5,
    balls: 4,
    starThresholds: { twoStar: 1, threeStar: 2 },
    platforms: [
      {
        shape: 'square',
        radius: 1.8,
        topY: 2,
        center: [0, 0],
        blocks: [
          { type: 'crate', position: [-0.85, 0, 0] },
          { type: 'crate', position: [0.85, 0, 0] },
          { type: 'plank', position: [0, 1, 0] },
          { type: 'crate', position: [0, 1.3, 0] },
        ],
      },
    ],
  },
  {
    id: 6,
    balls: 5,
    starThresholds: { twoStar: 1, threeStar: 3 },
    platforms: [
      {
        shape: 'round',
        radius: 2.2,
        topY: 2,
        center: [0, 0],
        blocks: [
          { type: 'stone', position: [0, 0, 0.65] },
          { type: 'crate', position: [-0.55, 0, -0.5] },
          { type: 'crate', position: [0.55, 0, -0.5] },
        ],
      },
    ],
  },

  // ---- Phase 2 — mechanics (7-12) ----
  {
    id: 7,
    balls: 5,
    starThresholds: { twoStar: 1, threeStar: 3 },
    platforms: [
      {
        shape: 'round',
        radius: 2.4,
        topY: 2,
        center: [0, 0],
        rotation: { mode: 'continuous', speedDegPerSec: 15 },
        blocks: [
          { type: 'crate', position: [-0.5, 0, -0.5] },
          { type: 'crate', position: [-0.5, 0, 0.5] },
          { type: 'crate', position: [0.5, 0, -0.5] },
          { type: 'crate', position: [0.5, 0, 0.5] },
        ],
      },
    ],
  },
  {
    id: 8,
    balls: 4,
    starThresholds: { twoStar: 1, threeStar: 2 },
    platforms: [
      {
        shape: 'square',
        radius: 2.05,
        topY: 2,
        center: [0, 0],
        blocks: [
          { type: 'barrel', position: [-1.05, 0, -1], layOnSide: true },
          { type: 'barrel', position: [0, 0, -1], layOnSide: true },
          { type: 'barrel', position: [1.05, 0, -1], layOnSide: true },
          { type: 'barrel', position: [-0.525, 0, 0.05], layOnSide: true },
          { type: 'barrel', position: [0.525, 0, 0.05], layOnSide: true },
          { type: 'barrel', position: [0, 0, 1.1], layOnSide: true },
        ],
      },
    ],
  },
  {
    id: 9,
    balls: 5,
    starThresholds: { twoStar: 1, threeStar: 2 },
    platforms: [
      {
        shape: 'square',
        radius: 1.75,
        topY: 2,
        center: [0, 0],
        blocks: [
          { type: 'crate', position: [-1, 0, 0.4] },
          { type: 'crate', position: [0, 0, 0.4] },
          { type: 'crate', position: [1, 0, 0.4] },
          { type: 'crate', position: [-1, 1.0, 0.4] },
          { type: 'crate', position: [0, 1.0, 0.4] },
          { type: 'crate', position: [1, 1.0, 0.4] },
          { type: 'crate', position: [-1, 2.0, 0.4] },
          { type: 'crate', position: [0, 2.0, 0.4] },
          { type: 'crate', position: [1, 2.0, 0.4] },
        ],
      },
    ],
  },
  {
    id: 10,
    balls: 5,
    starThresholds: { twoStar: 1, threeStar: 2 },
    platforms: [
      {
        shape: 'round',
        radius: 2,
        topY: 2,
        center: [0, 0],
        rotation: { mode: 'continuous', speedDegPerSec: 20 },
        blocks: [
          { type: 'stone', position: [-0.65, 0, 0.5] },
          { type: 'stone', position: [0.65, 0, 0.5] },
          { type: 'smallCube', position: [-0.64, 0, -0.6] },
          { type: 'smallCube', position: [0, 0, -0.6] },
          { type: 'smallCube', position: [0.64, 0, -0.6] },
        ],
      },
    ],
  },
  {
    id: 11,
    balls: 6,
    starThresholds: { twoStar: 2, threeStar: 4 },
    platforms: [
      {
        shape: 'round',
        radius: 1.8,
        topY: 2,
        center: [-2.4, 0],
        blocks: [
          { type: 'crate', position: [0, 0, 0] },
          { type: 'crate', position: [0, 1.0, 0] },
          { type: 'crate', position: [0, 2.0, 0] },
        ],
      },
      {
        shape: 'round',
        radius: 1.8,
        topY: 2,
        center: [2.4, 0],
        blocks: [
          { type: 'crate', position: [0, 0, 0] },
          { type: 'crate', position: [0, 1.0, 0] },
          { type: 'crate', position: [0, 2.0, 0] },
        ],
      },
    ],
  },
  {
    id: 12,
    balls: 3,
    starThresholds: { twoStar: 1, threeStar: 2 },
    platforms: [
      {
        shape: 'round',
        radius: 1.4,
        topY: 2,
        center: [0, 0],
        blocks: [
          { type: 'crate', position: [0, 0, 0] },
          { type: 'plank', position: [0, 1, 0] },
          { type: 'smallCube', position: [-0.78, 1.3, 0] },
          { type: 'smallCube', position: [0, 1.3, 0] },
          { type: 'smallCube', position: [0.78, 1.3, 0] },
        ],
      },
    ],
  },

  // ---- Phase 3 — challenge (13-19) ----
  {
    id: 13,
    balls: 4,
    starThresholds: { twoStar: 1, threeStar: 2 },
    platforms: [
      {
        shape: 'square',
        radius: 1.95,
        topY: 2,
        center: [0, 0],
        blocks: [
          { type: 'crate', position: [0.66, 0, 0] },
          { type: 'plank', position: [0.9, 1, 0] },
          { type: 'stone', position: [0.4, 1.3, 0] },
          { type: 'smallCube', position: [1.35, 1.3, 0] },
          { type: 'smallCube', position: [1.95, 1.3, 0] },
        ],
      },
    ],
  },
  {
    id: 14,
    balls: 3,
    starThresholds: { twoStar: 1, threeStar: 2 },
    platforms: [
      {
        shape: 'square',
        radius: 2.8,
        topY: 2,
        center: [0, 0],
        blocks: [
          { type: 'plank', position: [0, 0, 1.8], layOnSide: true, rotationYDeg: 90 },
          { type: 'plank', position: [0, 0, 0.9], layOnSide: true, rotationYDeg: 90 },
          { type: 'plank', position: [0, 0, 0], layOnSide: true, rotationYDeg: 90 },
          { type: 'plank', position: [0, 0, -0.9], layOnSide: true, rotationYDeg: 90 },
          { type: 'plank', position: [0, 0, -1.8], layOnSide: true, rotationYDeg: 90 },
        ],
      },
    ],
  },
  {
    id: 15,
    balls: 6,
    starThresholds: { twoStar: 1, threeStar: 3 },
    platforms: [
      {
        shape: 'round',
        radius: 2.2,
        topY: 2,
        center: [0, 0],
        rotation: { mode: 'continuous', speedDegPerSec: 18 },
        blocks: [
          { type: 'crate', position: [-1.2, 0, -1.2] },
          { type: 'crate', position: [-1.2, 0, 0] },
          { type: 'crate', position: [-1.2, 0, 1.2] },
          { type: 'crate', position: [0, 0, -1.2] },
          { type: 'crate', position: [0, 0, 1.2] },
          { type: 'crate', position: [1.2, 0, -1.2] },
          { type: 'crate', position: [1.2, 0, 0] },
          { type: 'crate', position: [1.2, 0, 1.2] },
          { type: 'stone', position: [0, 0, 0] },
        ],
      },
    ],
  },
  {
    id: 16,
    balls: 5,
    starThresholds: { twoStar: 1, threeStar: 3 },
    platforms: [
      {
        shape: 'square',
        radius: 2,
        topY: 2,
        center: [0, 0],
        blocks: [
          { type: 'barrel', position: [-1, 0, 0] },
          { type: 'barrel', position: [1, 0, 0] },
          { type: 'beam', position: [0, 1, 0] },
          { type: 'smallCube', position: [-0.8, 1.75, 0] },
          { type: 'smallCube', position: [0, 1.75, 0] },
          { type: 'smallCube', position: [0.8, 1.75, 0] },
        ],
      },
    ],
  },
  {
    id: 17,
    balls: 5,
    starThresholds: { twoStar: 1, threeStar: 3 },
    platforms: [
      {
        shape: 'round',
        radius: 2.4,
        topY: 2,
        center: [0, 0],
        rotation: { mode: 'continuous', speedDegPerSec: 40 },
        blocks: [
          { type: 'crate', position: [-1, 0, 0] },
          { type: 'crate', position: [1, 0, 0] },
          { type: 'beam', position: [0, 1, 0] },
          { type: 'barrel', position: [0, 0, 1.4] },
          { type: 'barrel', position: [0, 0, -1.4] },
        ],
      },
    ],
  },
  {
    id: 18,
    balls: 6,
    starThresholds: { twoStar: 1, threeStar: 2 },
    platforms: [
      {
        shape: 'square',
        radius: 2.35,
        topY: 2,
        center: [0, 0],
        blocks: [
          { type: 'stone', position: [-0.95, 0, 0.5] },
          { type: 'stone', position: [0.95, 0, 0.5] },
          { type: 'beam', position: [0, 1.2, 0.5] },
          { type: 'stone', position: [-0.95, 0, -0.8] },
          { type: 'stone', position: [0.95, 0, -0.8] },
          { type: 'beam', position: [0, 1.2, -0.8] },
          { type: 'stone', position: [-0.95, 1.95, -0.8] },
          { type: 'stone', position: [0.95, 1.95, -0.8] },
          { type: 'beam', position: [0, 3.15, -0.8] },
        ],
      },
    ],
  },
  {
    id: 19,
    balls: 5,
    starThresholds: { twoStar: 1, threeStar: 3 },
    platforms: [
      {
        shape: 'round',
        radius: 1.9,
        topY: 2,
        center: [0, 0],
        rotation: { mode: 'oscillate', speedDegPerSec: 35, maxAngleDeg: 90 },
        blocks: [
          { type: 'stone', position: [0, 0, 0.5] },
          { type: 'smallCube', position: [-0.35, 0, -0.6] },
          { type: 'smallCube', position: [0.35, 0, -0.6] },
          { type: 'smallCube', position: [-0.35, 0.6, -0.6] },
          { type: 'smallCube', position: [0.35, 0.6, -0.6] },
        ],
      },
    ],
  },

  // ---- Phase 4 — mastery (20-25) ----
  {
    id: 20,
    balls: 5,
    starThresholds: { twoStar: 1, threeStar: 2 },
    platforms: [
      {
        shape: 'square',
        radius: 1.95,
        topY: 2,
        center: [0, 0],
        blocks: [
          { type: 'crate', position: [-0.75, 0, 0] },
          { type: 'crate', position: [0.75, 0, 0] },
          { type: 'plank', position: [0, 1, 0] },
          { type: 'crate', position: [-1, 1.3, 0] },
          { type: 'crate', position: [1, 1.3, 0] },
          { type: 'barrel', position: [0, 1.3, 0] },
          { type: 'plank', position: [0, 2.3, 0] },
          { type: 'smallCube', position: [-0.75, 2.6, 0] },
          { type: 'smallCube', position: [0.75, 2.6, 0] },
          { type: 'smallCube', position: [0, 2.6, 0] },
        ],
      },
    ],
  },
  {
    id: 21,
    balls: 7,
    starThresholds: { twoStar: 2, threeStar: 4 },
    platforms: [
      {
        shape: 'round',
        radius: 1.8,
        topY: 2,
        center: [-2.4, 0],
        rotation: { mode: 'continuous', speedDegPerSec: 25 },
        blocks: [
          { type: 'crate', position: [0, 0, 0] },
          { type: 'crate', position: [0, 1.0, 0] },
          { type: 'barrel', position: [1.0, 0, 0] },
        ],
      },
      {
        shape: 'round',
        radius: 1.8,
        topY: 2,
        center: [2.4, 0],
        rotation: { mode: 'continuous', speedDegPerSec: -25 },
        blocks: [
          { type: 'crate', position: [0, 0, 0] },
          { type: 'crate', position: [0, 1.0, 0] },
          { type: 'stone', position: [-1.1, 0, 0] },
        ],
      },
    ],
  },
  {
    id: 22,
    balls: 6,
    starThresholds: { twoStar: 1, threeStar: 3 },
    platforms: [
      {
        shape: 'round',
        radius: 2.2,
        topY: 2,
        center: [0, 0],
        rotation: { mode: 'continuous', speedDegPerSec: 20 },
        blocks: [
          { type: 'crate', position: [-1, 0, 0.7] },
          { type: 'crate', position: [1, 0, 0.7] },
          { type: 'beam', position: [0, 1, 0.7] },
          { type: 'crate', position: [-1, 0, -0.7] },
          { type: 'crate', position: [1, 0, -0.7] },
          { type: 'beam', position: [0, 1, -0.7] },
          { type: 'stone', position: [-1, 1.75, 0] },
          { type: 'stone', position: [1, 1.75, 0] },
          { type: 'beam', position: [0, 2.95, 0] },
          { type: 'smallCube', position: [0, 3.7, 0] },
        ],
      },
    ],
  },
  {
    id: 23,
    balls: 4,
    starThresholds: { twoStar: 1, threeStar: 2 },
    platforms: [
      {
        shape: 'round',
        radius: 2.15,
        topY: 2,
        center: [0, 0],
        blocks: [
          { type: 'plank', position: [-0.9, 0, 1.3], layOnSide: true, rotationYDeg: 90 },
          { type: 'plank', position: [0.9, 0, 1.3], layOnSide: true, rotationYDeg: 90 },
          { type: 'plank', position: [-0.9, 0, 0.45], layOnSide: true, rotationYDeg: 90 },
          { type: 'plank', position: [0.9, 0, 0.45], layOnSide: true, rotationYDeg: 90 },
          { type: 'plank', position: [-0.9, 0, -0.4], layOnSide: true, rotationYDeg: 90 },
          { type: 'plank', position: [0.9, 0, -0.4], layOnSide: true, rotationYDeg: 90 },
          { type: 'plank', position: [-0.9, 0, -1.25], layOnSide: true, rotationYDeg: 90 },
          { type: 'plank', position: [0.9, 0, -1.25], layOnSide: true, rotationYDeg: 90 },
        ],
      },
    ],
  },
  {
    id: 24,
    balls: 10,
    starThresholds: { twoStar: 2, threeStar: 4 },
    platforms: [
      {
        shape: 'square',
        radius: 2.45,
        topY: 2,
        center: [0, 0],
        blocks: [
          { type: 'stone', position: [-2.15, 0, 0] },
          { type: 'stone', position: [2.15, 0, 0] },
          { type: 'crate', position: [-1, 0, 0] },
          { type: 'crate', position: [0, 0, 0] },
          { type: 'crate', position: [1, 0, 0] },
          { type: 'barrel', position: [-2.15, 1.2, 0] },
          { type: 'barrel', position: [2.15, 1.2, 0] },
          { type: 'barrel', position: [-1, 1, 0] },
          { type: 'barrel', position: [0, 1, 0] },
          { type: 'barrel', position: [1, 1, 0] },
          { type: 'crate', position: [-1, 2, 0] },
          { type: 'crate', position: [0, 2, 0] },
          { type: 'crate', position: [1, 2, 0] },
          { type: 'smallCube', position: [-2.15, 2.2, 0] },
          { type: 'smallCube', position: [2.15, 2.2, 0] },
          { type: 'smallCube', position: [-0.75, 3, 0] },
          { type: 'smallCube', position: [0, 3, 0] },
          { type: 'smallCube', position: [0.75, 3, 0] },
          { type: 'smallCube', position: [0, 3.6, 0] },
          { type: 'crate', position: [-1, 0, 1.1] },
          { type: 'crate', position: [1, 0, 1.1] },
          { type: 'beam', position: [0, 1, 1.1] },
          { type: 'smallCube', position: [-0.8, 1.75, 1.1] },
          { type: 'smallCube', position: [0.8, 1.75, 1.1] },
        ],
      },
    ],
  },
  {
    id: 25,
    balls: 10,
    starThresholds: { twoStar: 2, threeStar: 5 },
    platforms: [
      {
        shape: 'round',
        radius: 2.6,
        topY: 2,
        center: [0, 0],
        rotation: { mode: 'oscillate', speedDegPerSec: 30, maxAngleDeg: 120 },
        blocks: [
          { type: 'stone', position: [-1.25, 0, 1] },
          { type: 'stone', position: [1.25, 0, 1] },
          { type: 'stone', position: [-1.25, 0, -1] },
          { type: 'stone', position: [1.25, 0, -1] },
          { type: 'crate', position: [-1.25, 1.2, 1] },
          { type: 'crate', position: [1.25, 1.2, 1] },
          { type: 'crate', position: [-1.25, 1.2, -1] },
          { type: 'crate', position: [1.25, 1.2, -1] },
          { type: 'beam', position: [0, 2.2, 1] },
          { type: 'beam', position: [0, 2.2, -1] },
          { type: 'barrel', position: [0, 0, 0] },
          { type: 'crate', position: [0, 1, 0] },
          { type: 'crate', position: [0, 2, 0] },
          { type: 'smallCube', position: [0, 3, 0] },
          { type: 'smallCube', position: [-1.2, 2.95, 1] },
          { type: 'smallCube', position: [1.2, 2.95, 1] },
          { type: 'smallCube', position: [-1.2, 2.95, -1] },
          { type: 'smallCube', position: [1.2, 2.95, -1] },
        ],
      },
    ],
  },
  // ---- Phase 5 — extended campaign (26-30) ----
  // A row of arches. The top beam spans the two lintels.
  {
    id: 26, balls: 10, starThresholds: { twoStar: 2, threeStar: 4 },
    platforms: [{
      shape: 'square', radius: 2.9, topY: 2, center: [0, 0],
      blocks: [
        ...[-2.45, -0.6, 0.6, 2.45].flatMap((x): BlockPlacement[] => [
          { type: 'crate', position: [x, 0, 0] }, { type: 'barrel', position: [x, 1, 0] },
        ]),
        ...[-1.52, 1.52].flatMap((x): BlockPlacement[] => [
          { type: 'beam', position: [x, 2, 0] }, { type: 'crate', position: [x, 2.75, 0] },
        ]),
        { type: 'beam', position: [0, 3.75, 0] }, { type: 'smallCube', position: [0, 4.5, 0] },
      ],
    }],
  },
  // Two windmills. Opposite spins take the rear targets into view.
  {
    id: 27, balls: 10, starThresholds: { twoStar: 2, threeStar: 4 },
    platforms: [-1, 1].map((side) => ({
      shape: 'round', radius: 1.65, topY: side < 0 ? 1.7 : 2.3, center: [side * 1.95, 0],
      rotation: { mode: 'continuous', speedDegPerSec: side * 14 },
      blocks: [
        { type: 'barrel', position: [-0.9, 0, 0] }, { type: 'barrel', position: [0.9, 0, 0] },
        { type: 'beam', position: [0, 1, 0] }, { type: 'crate', position: [0, 1.75, 0] },
        { type: 'plank', rotationYDeg: 90, position: [0, 2.75, 0] },
        { type: 'smallCube', position: [0, 3.05, -0.85] }, { type: 'smallCube', position: [0, 3.05, 0.85] },
      ],
    })),
  },
  // Staircase. Shoot through the lower steps to topple the rear guard.
  {
    id: 28, balls: 10, starThresholds: { twoStar: 2, threeStar: 4 },
    platforms: [{
      shape: 'square', radius: 2.4, topY: 1.8, center: [0, 0],
      blocks: [0, 1, 2].flatMap((step): BlockPlacement[] => [
        ...[-1, 1].flatMap((x) => Array.from({ length: step + 1 }, (_, y): BlockPlacement => ({
          type: y === step ? 'barrel' : 'crate', position: [x, y, 1.25 - step * 1.25],
        }))),
        { type: 'beam', position: [0, step + 1, 1.25 - step * 1.25] },
        { type: 'smallCube', position: [0, step + 1.75, 1.25 - step * 1.25] },
      ]),
    }],
  },
  // A revolving drum with alternating tall and short columns.
  {
    id: 29, balls: 11, starThresholds: { twoStar: 2, threeStar: 4 },
    platforms: [{
      shape: 'round', radius: 2.55, topY: 2, center: [0, 0],
      rotation: { mode: 'continuous', speedDegPerSec: -18 },
      blocks: [
        ...Array.from({ length: 8 }, (_, i): BlockPlacement[] => {
          const x = Math.cos(i * Math.PI / 4) * 1.9
          const z = Math.sin(i * Math.PI / 4) * 1.9
          return [{ type: 'barrel', position: [x, 0, z] }, { type: i % 2 ? 'smallCube' : 'crate', position: [x, 1, z] }]
        }).flat(),
        { type: 'stone', position: [0, 0, 0] }, { type: 'crate', position: [0, 1.2, 0] },
        { type: 'barrel', position: [0, 2.2, 0] }, { type: 'smallCube', position: [0, 3.2, 0] },
      ],
    }],
  },
  // A courtyard with two layers of perpendicular bridges. The round rim stays
  // at a constant distance as it turns. A square corner swings into low shots.
  {
    id: 30, balls: 11, starThresholds: { twoStar: 2, threeStar: 5 },
    platforms: [{
      shape: 'round', radius: 2.15, topY: 2, center: [0, 0],
      rotation: { mode: 'oscillate', speedDegPerSec: 18, maxAngleDeg: 80 },
      blocks: [
        ...[-1.15, 1.15].flatMap((z): BlockPlacement[] => [
          ...[-1.15, 1.15].flatMap((x): BlockPlacement[] => [
            { type: 'stone', position: [x, 0, z] }, { type: 'crate', position: [x, 1.2, z] },
            { type: 'smallCube', position: [x, 3.7, z] },
          ]),
          { type: 'beam', position: [0, 2.2, z] }, { type: 'beam', position: [z, 2.95, 0], rotationYDeg: 90 },
        ]),
        { type: 'barrel', position: [0, 0, 0] }, { type: 'crate', position: [0, 1, 0] },
        { type: 'crate', position: [0, 2, 0] }, { type: 'smallCube', position: [0, 3, 0] },
      ],
    }],
  },
]
