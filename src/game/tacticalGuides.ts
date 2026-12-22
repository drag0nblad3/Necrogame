import type { ArenaTile, CardinalDir, SkirmishFighter, SkirmishState } from '../types/game';
import { getEffectiveTileElevation, getTile } from './skirmishLogic';

export interface CoverGuide {
  x: number;
  z: number;
  elevation: number;
  /** Standing on this tile gives Half Cover (-1). */
  half: boolean;
  /** Sides with a solid wall that gives Full Cover (-2) against at least one active enemy. */
  walls: CardinalDir[];
}

const SIDES: { dir: CardinalDir; dx: number; dz: number }[] = [
  { dir: 'n', dx: 0, dz: -1 },
  { dir: 's', dx: 0, dz: 1 },
  { dir: 'e', dx: 1, dz: 0 },
  { dir: 'w', dx: -1, dz: 0 },
];

/** Shots from closer than this ignore a wall the target is leaning on (see evaluateShot). */
const FULL_COVER_MIN_RANGE = 2.2;

const isHeavyWall = (t: ArenaTile): boolean =>
  t.type === 'blocked' || t.propType === 'bulkhead' || t.propType === 'high_wall' || t.propType === 'container';

/**
 * Cover each tile offers, using the same wall test as evaluateShot. Walls on a side no enemy
 * could shoot from are left out, because they would not protect the fighter.
 */
export function getCoverGuides(
  state: SkirmishState,
  fighter: SkirmishFighter,
  tiles: { x: number; z: number }[]
): CoverGuide[] {
  const enemies = state.fighters.filter((f) => f.team !== fighter.team && f.condition !== 'out_of_action');
  const guides: CoverGuide[] = [];
  for (const { x, z } of tiles) {
    const tile = getTile(state.arena, x, z);
    if (!tile) continue;
    const elevation = getEffectiveTileElevation(state, tile);
    const walls = SIDES.filter(({ dx, dz }) => {
      const wall = getTile(state.arena, x + dx, z + dz);
      if (!wall || !isHeavyWall(wall) || getEffectiveTileElevation(state, wall) < elevation) return false;
      return enemies.some(
        (e) => (e.x - x) * dx + (e.z - z) * dz > 0 && Math.hypot(e.x - x, e.z - z) >= FULL_COVER_MIN_RANGE
      );
    }).map((s) => s.dir);
    const half = tile.cover === 'half';
    if (half || walls.length > 0) guides.push({ x, z, elevation, half, walls });
  }
  return guides;
}
