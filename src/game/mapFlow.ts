import { ArenaTile, CardinalDir } from '../types/game';

/**
 * Playability passes that run once the walls, gantries and sumps are down.
 * They guarantee that stairs lead somewhere, that no floor is sealed off, and that
 * each side can take several routes across the board. Openings are made by collapsing
 * a wall into rubble (walkable half cover), so every fix also adds to the decay.
 */

const DIRS: { dx: number; dz: number; dir: CardinalDir }[] = [
  { dx: 0, dz: -1, dir: 'n' },
  { dx: 0, dz: 1, dir: 's' },
  { dx: 1, dz: 0, dir: 'e' },
  { dx: -1, dz: 0, dir: 'w' },
];

/** Pockets this small are filled in rather than opened up. */
const SEAL_POCKET_MAX = 1;

const tileAt = (tiles: ArenaTile[], w: number, d: number, x: number, z: number): ArenaTile | null =>
  x < 0 || z < 0 || x >= w || z >= d ? null : tiles[z * w + x];

const walkable = (t: ArenaTile | null): t is ArenaTile =>
  t !== null && t.type !== 'blocked' && t.type !== 'sump';

const hasAccess = (t: ArenaTile): boolean => Boolean(t.hasStairs || t.hasLadder);

/** True when a fighter can walk both ways between two neighbouring tiles. */
function canStep(a: ArenaTile, b: ArenaTile): boolean {
  const rise = Math.abs(a.elevation - b.elevation);
  return rise === 0 || (rise === 1 && (hasAccess(a) || hasAccess(b)));
}

/** Labels each walkable tile with a connected-region number; returns region sizes. */
function labelRegions(tiles: ArenaTile[], w: number, d: number): { label: Int32Array; sizes: number[] } {
  const label = new Int32Array(tiles.length).fill(-1);
  const sizes: number[] = [];
  for (let i = 0; i < tiles.length; i++) {
    if (label[i] !== -1 || !walkable(tiles[i])) continue;
    const id = sizes.length;
    const queue = [i];
    label[i] = id;
    for (let q = 0; q < queue.length; q++) {
      const cur = tiles[queue[q]];
      for (const { dx, dz } of DIRS) {
        const nb = tileAt(tiles, w, d, cur.x + dx, cur.z + dz);
        if (!walkable(nb) || !canStep(cur, nb)) continue;
        const ni = nb.z * w + nb.x;
        if (label[ni] !== -1) continue;
        label[ni] = id;
        queue.push(ni);
      }
    }
    sizes.push(queue.length);
  }
  return { label, sizes };
}

export function isFullyConnected(tiles: ArenaTile[], w: number, d: number): boolean {
  return labelRegions(tiles, w, d).sizes.length <= 1;
}

function collapseToRubble(t: ArenaTile) {
  t.type = t.elevation >= 2 ? 'tower' : t.elevation === 1 ? 'gantry' : 'floor';
  t.cover = 'half';
  t.propType = 'rubble';
}

/** Re-aims stairs at a deck they can actually reach, and removes stairs and ladders that lead nowhere. */
export function repairVerticalAccess(tiles: ArenaTile[], w: number, d: number) {
  for (const t of tiles) {
    if (!hasAccess(t)) continue;
    const up = DIRS.filter(({ dx, dz }) => {
      const nb = tileAt(tiles, w, d, t.x + dx, t.z + dz);
      return walkable(nb) && nb.elevation === t.elevation + 1;
    });
    if (!walkable(t) || up.length === 0) {
      delete t.hasStairs;
      delete t.stairDir;
      delete t.hasLadder;
    } else if (t.hasStairs && !up.some((u) => u.dir === t.stairDir)) {
      t.stairDir = up[0].dir;
    }
  }
}

/** Cheapest-first search. `cost` returns Infinity for a step that is not allowed. */
function findPath(
  tiles: ArenaTile[],
  w: number,
  d: number,
  starts: number[],
  isGoal: (i: number) => boolean,
  cost: (from: ArenaTile, to: ArenaTile) => number
): number[] | null {
  const best = new Float64Array(tiles.length).fill(Infinity);
  const parent = new Int32Array(tiles.length).fill(-1);
  const open = new Set<number>(starts);
  for (const s of starts) best[s] = 0;
  while (open.size > 0) {
    let cur = -1;
    for (const i of open) if (cur === -1 || best[i] < best[cur]) cur = i;
    open.delete(cur);
    if (isGoal(cur)) {
      const path: number[] = [];
      for (let p = cur; p !== -1; p = parent[p]) path.push(p);
      return path.reverse();
    }
    const from = tiles[cur];
    for (const { dx, dz } of DIRS) {
      const to = tileAt(tiles, w, d, from.x + dx, from.z + dz);
      if (!to) continue;
      const next = best[cur] + cost(from, to);
      const ti = to.z * w + to.x;
      if (next < best[ti] - 1e-9) {
        best[ti] = next;
        parent[ti] = cur;
        open.add(ti);
      }
    }
  }
  return null;
}

/** Cost of collapsing a wall tile. Loose hulls and walls go before load-bearing pillars. */
function breachCost(t: ArenaTile): number {
  return t.propType === 'pillar' ? 11 : t.propType === 'container' ? 9 : 7;
}

/** Applies a path: collapses the walls on it and adds a ladder where it changes level without one. */
function carvePath(tiles: ArenaTile[], path: number[]) {
  for (const i of path) if (tiles[i].type === 'blocked') collapseToRubble(tiles[i]);
  for (let k = 1; k < path.length; k++) {
    const a = tiles[path[k - 1]];
    const b = tiles[path[k]];
    if (!canStep(a, b)) (a.elevation < b.elevation ? a : b).hasLadder = true;
  }
}

/** Step cost for a carving search; steps that already work are cheap, structural work is dear. */
function carveStep(from: ArenaTile, to: ArenaTile): number {
  if (to.type === 'sump' || Math.abs(from.elevation - to.elevation) > 1) return Infinity;
  let c = 1;
  if (to.type === 'blocked') c += breachCost(to);
  if (!canStep(from, to)) {
    const lower = from.elevation < to.elevation ? from : to;
    if (lower.objective || lower.propType === 'doorway') return Infinity;
    c += 6;
  }
  return c;
}

/** Joins every sealed-off pocket to the main board; single-tile voids are filled in. */
export function openSealedPockets(tiles: ArenaTile[], w: number, d: number) {
  const unreachable = new Set<number>();
  for (let guard = 0; guard < tiles.length; guard++) {
    const { label, sizes } = labelRegions(tiles, w, d);
    if (sizes.length <= 1) return;
    const main = sizes.indexOf(Math.max(...sizes));
    const seed = tiles.findIndex((_, i) => label[i] !== -1 && label[i] !== main && !unreachable.has(i));
    if (seed === -1) return;
    const region = label[seed];
    const members = tiles.flatMap((_, i) => (label[i] === region ? [i] : []));

    const canSeal = members.length <= SEAL_POCKET_MAX && !members.some((i) => tiles[i].objective);
    const path = canSeal
      ? null
      : findPath(tiles, w, d, members, (i) => label[i] === main, carveStep);
    if (path) {
      carvePath(tiles, path);
    } else if (!members.some((i) => tiles[i].objective)) {
      for (const i of members) {
        const t = tiles[i];
        t.type = 'blocked';
        t.cover = 'full';
        t.propType = 'bulkhead';
        delete t.hasStairs;
        delete t.stairDir;
        delete t.hasLadder;
      }
    } else {
      members.forEach((i) => unreachable.add(i));
    }
  }
}

/** Number of separate routes wanted between the table edges for a board of this width. */
export const targetRouteCount = (w: number): number => (w >= 16 ? 3 : 2);

/**
 * Counts routes between the two table edges that share no tile, stopping at `limit`.
 * One route means a single gap both gangs must funnel through. (Unit-capacity max flow
 * with each tile split into an entry node 2i and an exit node 2i+1.)
 */
export function countSeparateRoutes(tiles: ArenaTile[], w: number, d: number, limit: number): number {
  const n = tiles.length;
  const nextOf = new Int32Array(n).fill(-1); // tile that a route leaves each tile towards
  const prevOf = new Int32Array(n).fill(-1); // tile that a route enters each tile from
  const onRoute = new Uint8Array(n);
  const parent = new Int32Array(n * 2);
  let routes = 0;

  while (routes < limit) {
    parent.fill(-2);
    const queue: number[] = [];
    const visit = (node: number, from: number) => {
      if (parent[node] !== -2) return;
      parent[node] = from;
      queue.push(node);
    };
    for (let x = 0; x < w; x++) {
      const i = (d - 1) * w + x;
      if (walkable(tiles[i]) && !(onRoute[i] && prevOf[i] === -1)) visit(2 * i, -1);
    }
    let end = -1;
    for (let q = 0; q < queue.length && end === -1; q++) {
      const node = queue[q];
      const i = node >> 1;
      const t = tiles[i];
      if ((node & 1) === 0) {
        if (!onRoute[i]) visit(node + 1, node);
        else if (prevOf[i] !== -1) visit(2 * prevOf[i] + 1, node); // back along the old route
        continue;
      }
      if (t.z === 0 && !(onRoute[i] && nextOf[i] === -1)) {
        end = node;
        break;
      }
      if (onRoute[i]) visit(node - 1, node);
      for (const { dx, dz } of DIRS) {
        const nb = tileAt(tiles, w, d, t.x + dx, t.z + dz);
        if (!walkable(nb) || !canStep(t, nb)) continue;
        const ni = nb.z * w + nb.x;
        if (nextOf[i] !== ni) visit(2 * ni, node);
      }
    }
    if (end === -1) break;

    const steps: number[] = [];
    for (let node = end; node !== -1; node = parent[node]) steps.push(node);
    steps.reverse();
    const cancelled: [number, number][] = [];
    const added: [number, number][] = [];
    for (let k = 1; k < steps.length; k++) {
      const a = steps[k - 1];
      const b = steps[k];
      if (a >> 1 === b >> 1) continue;
      if ((a & 1) === 1) added.push([a >> 1, b >> 1]);
      else cancelled.push([b >> 1, a >> 1]);
    }
    for (const [from, to] of cancelled) {
      if (nextOf[from] === to) nextOf[from] = -1;
      if (prevOf[to] === from) prevOf[to] = -1;
    }
    for (const [from, to] of added) {
      nextOf[from] = to;
      prevOf[to] = from;
    }
    // A tile stays in use if a route still enters or leaves it, or it is a one-tile route end
    const last = end >> 1;
    for (const node of steps) {
      const i = node >> 1;
      onRoute[i] = nextOf[i] !== -1 || prevOf[i] !== -1 || i === last ? 1 : 0;
    }
    routes++;
  }
  return routes;
}

/** Longest clear run (in tiles) that opening this wall tile would create. */
function openedSightline(tiles: ArenaTile[], w: number, d: number, t: ArenaTile): number {
  let longest = 0;
  for (const [dx, dz] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    let run = 1;
    for (const sign of [1, -1]) {
      for (let k = 1; ; k++) {
        const nb = tileAt(tiles, w, d, t.x + dx * sign * k, t.z + dz * sign * k);
        if (!nb || nb.type === 'blocked') break;
        run++;
      }
    }
    longest = Math.max(longest, run);
  }
  return longest;
}

/**
 * Opens a left, centre and right route between the two table edges (left and right on the
 * smallest boards). Routes prefer existing corridors and only collapse walls where the
 * alternative is funnelling both gangs through the same gap.
 */
export function openFlankRoutes(
  tiles: ArenaTile[],
  w: number,
  d: number,
  maxSightTiles: number,
  rng: () => number
) {
  const lanes = targetRouteCount(w) === 3 ? [0.16, 0.84, 0.5] : [0.2, 0.8];
  const used = new Set<number>();
  const starts = tiles.flatMap((t, i) => (t.z === d - 1 && walkable(t) ? [i] : []));

  for (const lane of lanes) {
    const laneX = lane * (w - 1);
    const slack = w * 0.14;
    const free = starts.filter((i) => !used.has(i));
    // Prefer breaches that do not open a new board-length fire lane
    const breachExtra = tiles.map((t) =>
      t.type === 'blocked'
        ? rng() * 1.5 + Math.max(0, openedSightline(tiles, w, d, t) - maxSightTiles) * 2
        : 0
    );
    const path = findPath(
      tiles,
      w,
      d,
      free.length > 0 ? free : starts,
      (i) => tiles[i].z === 0 && walkable(tiles[i]) && !used.has(i),
      (from, to) => {
        const i = to.z * w + to.x;
        // Only existing floor may touch the table edges, so deployment rows stay as generated
        if (to.type === 'blocked' && (to.z === 0 || to.z === d - 1)) return Infinity;
        const drift = Math.max(0, Math.abs(to.x - laneX) - slack);
        return carveStep(from, to) + drift * 0.45 + breachExtra[i] + (used.has(i) ? 30 : 0);
      }
    );
    if (!path) continue;
    carvePath(tiles, path);
    path.forEach((i) => used.add(i));
  }
}

/** Walking distance from one table edge to every tile (-1 where it cannot be reached). */
export function stepsFromEdge(tiles: ArenaTile[], w: number, d: number, edgeZ: number): Int32Array {
  const dist = new Int32Array(tiles.length).fill(-1);
  const queue = tiles.flatMap((t, i) => (t.z === edgeZ && walkable(t) ? [i] : []));
  queue.forEach((i) => (dist[i] = 0));
  for (let q = 0; q < queue.length; q++) {
    const cur = tiles[queue[q]];
    for (const { dx, dz } of DIRS) {
      const nb = tileAt(tiles, w, d, cur.x + dx, cur.z + dz);
      if (!walkable(nb) || !canStep(cur, nb)) continue;
      const ni = nb.z * w + nb.x;
      if (dist[ni] !== -1) continue;
      dist[ni] = dist[queue[q]] + 1;
      queue.push(ni);
    }
  }
  return dist;
}
