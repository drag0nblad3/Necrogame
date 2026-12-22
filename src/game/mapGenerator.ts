import {
  getBiomeProfile,
  LANDMARK_LABELS,
  LAYOUT_ARCHETYPES,
  SECTOR_BIOME_LIST,
} from '../data/biomes';
import { BOARD_SIZES, BOOK_MISSIONS } from '../data/missions';
import {
  ArenaBlueprint,
  ArenaLandmark,
  ArenaTile,
  BoardSize,
  BoardStyle,
  CardinalDir,
  LandmarkType,
  LayoutArchetypeId,
  MissionId,
  SectorBiomeId,
} from '../types/game';
import {
  countSeparateRoutes,
  isFullyConnected,
  openFlankRoutes,
  openSealedPockets,
  repairVerticalAccess,
  stepsFromEdge,
  targetRouteCount,
} from './mapFlow';

// Deterministic Mulberry32 PRNG for reproducible & re-rollable procedural maps
function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function idxOf(x: number, z: number, w: number): number {
  return z * w + x;
}

function getAt(tiles: ArenaTile[], w: number, d: number, x: number, z: number): ArenaTile | null {
  if (x < 0 || z < 0 || x >= w || z >= d) return null;
  return tiles[idxOf(x, z, w)];
}

function isWalkable(tile: ArenaTile | null): boolean {
  return Boolean(tile && tile.type !== 'blocked' && tile.type !== 'sump');
}

function isLosBlocker(tile: ArenaTile | null): boolean {
  return Boolean(
    tile &&
      (tile.type === 'blocked' ||
        tile.propType === 'bulkhead' ||
        tile.propType === 'high_wall' ||
        tile.propType === 'container' ||
        tile.propType === 'pillar')
  );
}

function isAdjacentToDoorway(tiles: ArenaTile[], w: number, d: number, x: number, z: number): boolean {
  const nbs = [
    getAt(tiles, w, d, x + 1, z),
    getAt(tiles, w, d, x - 1, z),
    getAt(tiles, w, d, x, z + 1),
    getAt(tiles, w, d, x, z - 1),
  ];
  return nbs.some((nb) => nb?.propType === 'doorway');
}

// Fast zero-string-allocation BFS checking that all walkable tiles remain connected
function isBoardConnected(tiles: ArenaTile[], w: number, d: number): boolean {
  let walkableCount = 0;
  let startIdx = -1;
  let fallbackStart = -1;
  let northDeployCount = 0;
  let southDeployCount = 0;

  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i];
    if (isWalkable(t)) {
      walkableCount++;
      if (fallbackStart === -1) fallbackStart = i;
      if (startIdx === -1 && t.z >= d - 2) startIdx = i;
    }
  }
  if (walkableCount === 0) return false;
  if (startIdx === -1) startIdx = fallbackStart;

  const visited = new Uint8Array(w * d);
  const queue = new Int32Array(w * d);
  let head = 0;
  let tail = 0;
  visited[startIdx] = 1;
  queue[tail++] = startIdx;

  let visitedCount = 1;
  if (tiles[startIdx].z <= 1) northDeployCount++;
  if (tiles[startIdx].z >= d - 2) southDeployCount++;

  while (head < tail) {
    const currIdx = queue[head++];
    const curr = tiles[currIdx];
    const cx = curr.x;
    const cz = curr.z;

    for (let dir = 0; dir < 4; dir++) {
      const nx = dir === 0 ? cx + 1 : dir === 1 ? cx - 1 : cx;
      const nz = dir === 2 ? cz + 1 : dir === 3 ? cz - 1 : cz;
      if (nx < 0 || nz < 0 || nx >= w || nz >= d) continue;
      const nbIdx = nz * w + nx;
      if (visited[nbIdx]) continue;
      const nb = tiles[nbIdx];
      if (!isWalkable(nb)) continue;

      const elevDiff = Math.abs(nb.elevation - curr.elevation);
      if (elevDiff > 1) continue;
      if (
        elevDiff === 1 &&
        !curr.hasStairs &&
        !nb.hasStairs &&
        !curr.hasLadder &&
        !nb.hasLadder
      ) {
        continue;
      }

      visited[nbIdx] = 1;
      queue[tail++] = nbIdx;
      visitedCount++;
      if (nb.z <= 1) northDeployCount++;
      if (nb.z >= d - 2) southDeployCount++;
    }
  }

  // Ensure both deployment zones have plenty of connected slots and >= 94% of walkable tiles are reachable
  return (
    northDeployCount >= 10 &&
    southDeployCount >= 10 &&
    visitedCount >= Math.floor(walkableCount * 0.94)
  );
}

// Compute maximum unobstructed sightline length in tiles across rows, columns, and diagonals
function measureMaxSightlineTiles(tiles: ArenaTile[], w: number, d: number): {
  maxRun: number;
  longestSegment: { x: number; z: number }[];
  dx: number;
  dz: number;
} {
  let maxRun = 0;
  let longestSegment: { x: number; z: number }[] = [];
  let bestDx = 1;
  let bestDz = 0;

  const scanLine = (startX: number, startZ: number, dx: number, dz: number) => {
    let run: { x: number; z: number }[] = [];
    let x = startX;
    let z = startZ;
    while (x >= 0 && z >= 0 && x < w && z < d) {
      const t = tiles[idxOf(x, z, w)];
      if (isLosBlocker(t)) {
        if (run.length > maxRun) {
          maxRun = run.length;
          longestSegment = [...run];
          bestDx = dx;
          bestDz = dz;
        }
        run = [];
      } else {
        run.push({ x, z });
      }
      x += dx;
      z += dz;
    }
    if (run.length > maxRun) {
      maxRun = run.length;
      longestSegment = [...run];
      bestDx = dx;
      bestDz = dz;
    }
  };

  for (let z = 0; z < d; z++) scanLine(0, z, 1, 0);
  for (let x = 0; x < w; x++) scanLine(x, 0, 0, 1);
  // Diagonals
  for (let x = 0; x < w; x++) {
    scanLine(x, 0, 1, 1);
    scanLine(x, 0, -1, 1);
  }
  for (let z = 1; z < d; z++) {
    scanLine(0, z, 1, 1);
    scanLine(w - 1, z, -1, 1);
  }

  return { maxRun, longestSegment, dx: bestDx, dz: bestDz };
}

// Collect all unobstructed sightlines exceeding maxAllowedTiles, sorted longest-first
function collectLongSightlines(
  tiles: ArenaTile[],
  w: number,
  d: number,
  maxAllowedTiles: number
): { segment: { x: number; z: number }[]; dx: number; dz: number }[] {
  const longLines: { segment: { x: number; z: number }[]; dx: number; dz: number }[] = [];

  const scanLine = (startX: number, startZ: number, dx: number, dz: number) => {
    let run: { x: number; z: number }[] = [];
    let x = startX;
    let z = startZ;
    while (x >= 0 && z >= 0 && x < w && z < d) {
      const t = tiles[idxOf(x, z, w)];
      if (isLosBlocker(t)) {
        if (run.length > maxAllowedTiles) {
          longLines.push({ segment: [...run], dx, dz });
        }
        run = [];
      } else {
        run.push({ x, z });
      }
      x += dx;
      z += dz;
    }
    if (run.length > maxAllowedTiles) {
      longLines.push({ segment: [...run], dx, dz });
    }
  };

  for (let z = 0; z < d; z++) scanLine(0, z, 1, 0);
  for (let x = 0; x < w; x++) scanLine(x, 0, 0, 1);
  for (let x = 0; x < w; x++) {
    scanLine(x, 0, 1, 1);
    scanLine(x, 0, -1, 1);
  }
  for (let z = 1; z < d; z++) {
    scanLine(0, z, 1, 1);
    scanLine(w - 1, z, -1, 1);
  }

  longLines.sort((a, b) => b.segment.length - a.segment.length);
  return longLines;
}

// Try placing a multi-tile solid structure atomically (rolls back if connectivity breaks)
function tryPlaceStructure(
  tiles: ArenaTile[],
  w: number,
  d: number,
  coords: [number, number][],
  propType: ArenaTile['propType'],
  requireAll = false,
  allowElevated = false,
  staysPlayable: () => boolean = () => isBoardConnected(tiles, w, d)
): number {
  const backups: { tile: ArenaTile; prev: ArenaTile }[] = [];
  for (const [sx, sz] of coords) {
    const st = getAt(tiles, w, d, sx, sz);
    const validSurface =
      st &&
      (st.type === 'floor' || (allowElevated && st.type === 'gantry' && st.elevation === 1));
    if (
      !st ||
      !validSurface ||
      (!allowElevated && st.elevation !== 0) ||
      st.hasStairs ||
      st.hasLadder ||
      st.objective ||
      st.propType !== 'none' ||
      isAdjacentToDoorway(tiles, w, d, sx, sz)
    ) {
      if (requireAll) {
        backups.forEach(({ tile, prev }) => Object.assign(tile, prev));
        return 0;
      }
      continue;
    }
    backups.push({ tile: st, prev: { ...st } });
    st.type = 'blocked';
    st.cover = 'full';
    st.propType = propType;
  }

  if (backups.length === 0) return 0;
  if (staysPlayable()) {
    return backups.length;
  }
  backups.forEach(({ tile, prev }) => Object.assign(tile, prev));
  return 0;
}

// Active Open-Kill-Zone Eliminator: scans every 3x3 patch and breaks up any empty flat desert
function eliminateOpenKillZones(
  tiles: ArenaTile[],
  w: number,
  d: number,
  boardStyle: BoardStyle,
  rng: () => number
) {
  const wallKinds: ArenaTile['propType'][] =
    boardStyle === 'zone_mortalis'
      ? ['bulkhead', 'pillar', 'container']
      : ['container', 'high_wall', 'bulkhead', 'pillar'];
  const coverKinds: ArenaTile['propType'][] = ['barricade', 'crate', 'pipe'];

  const windows: { cx: number; cz: number }[] = [];
  for (let cz = 1; cz <= d - 2; cz++) {
    for (let cx = 1; cx <= w - 2; cx++) {
      windows.push({ cx, cz });
    }
  }
  windows.sort(() => rng() - 0.5);

  for (const { cx, cz } of windows) {
    let hasFullTerrain = false;
    let halfCoverCount = 0;
    for (let dz = -1; dz <= 1 && !hasFullTerrain; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const t = getAt(tiles, w, d, cx + dx, cz + dz);
        if (!t) continue;
        if (
          isLosBlocker(t) ||
          t.elevation > 0 ||
          t.type === 'sump' ||
          t.propType === 'doorway' ||
          t.hasStairs ||
          t.hasLadder
        ) {
          hasFullTerrain = true;
          break;
        }
        if (t.cover === 'half') halfCoverCount++;
      }
    }
    if (hasFullTerrain) continue;

    // Drop a compact 2-tile container/wall right into the open kill zone
    const horiz = rng() < 0.5;
    const kind = wallKinds[Math.floor(rng() * wallKinds.length)];
    const seg: [number, number][] =
      rng() < 0.65
        ? [
            [cx, cz],
            horiz ? [cx + 1, cz] : [cx, cz + 1],
          ]
        : [[cx, cz]];

    const placed = tryPlaceStructure(tiles, w, d, seg, kind, false);
    if (placed === 0 && halfCoverCount === 0) {
      const center = getAt(tiles, w, d, cx, cz);
      if (
        center &&
        center.type === 'floor' &&
        center.propType === 'none' &&
        !center.objective &&
        !center.hasStairs &&
        !center.hasLadder &&
        !isAdjacentToDoorway(tiles, w, d, cx, cz) &&
        !hasAdjacentLooseCover(tiles, w, d, cx, cz)
      ) {
        center.cover = 'half';
        center.propType = coverKinds[Math.floor(rng() * coverKinds.length)];
      }
    }
  }
}

const maxSightTiles = (boardStyle: BoardStyle, w: number): number =>
  boardStyle === 'zone_mortalis' ? (w >= 18 ? 7 : 6) : w >= 18 ? 8 : 7;

// Sightline Breaker Pass: guarantees authentic Necromunda fire lanes (<= 12"-14" ZM, <= 14"-16" SM)
// INCLUDING perimeter edges & upper gantries so no naked board-length sniper alleys exist!
function enforceShortSightlines(
  tiles: ArenaTile[],
  w: number,
  d: number,
  boardStyle: BoardStyle,
  rng: () => number,
  staysPlayable?: () => boolean
) {
  const maxAllowedTiles = maxSightTiles(boardStyle, w);
  const wallKinds: ArenaTile['propType'][] =
    boardStyle === 'zone_mortalis'
      ? ['bulkhead', 'bulkhead', 'pillar']
      : ['high_wall', 'container', 'bulkhead', 'pillar'];

  const areaScale = (w * d) / 144;
  const maxAttempts = Math.round(90 * areaScale);

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const longLines = collectLongSightlines(tiles, w, d, maxAllowedTiles);
    if (longLines.length === 0) break;

    let placedAny = false;
    for (const line of longLines) {
      const seg = line.segment;
      if (seg.length <= maxAllowedTiles) continue;

      const midStart = Math.floor(seg.length * 0.22);
      const midEnd = Math.ceil(seg.length * 0.78);
      const candidates = seg.slice(midStart, Math.max(midStart + 1, midEnd));
      const perpX = line.dz !== 0 ? 1 : 0;
      const perpZ = line.dx !== 0 ? 1 : 0;

      // Try ground placements first, then allow rooftop gantry bulkheads if line runs over catwalks
      for (const allowElev of [false, boardStyle === 'sector_mechanicus']) {
        if (allowElev && boardStyle !== 'sector_mechanicus') continue;
        for (let i = 0; i < candidates.length; i++) {
          const c = candidates[(i + Math.floor(rng() * candidates.length)) % candidates.length];
          const kind = wallKinds[Math.floor(rng() * wallKinds.length)];
          const dirSign = rng() < 0.5 ? 1 : -1;

          // On ground prefer 2-tile baffle walls; on elevated gantries place compact 1-tile rooftop bulkheads/pillars
          if (!allowElev) {
            const twoTile: [number, number][] = [
              [c.x, c.z],
              [c.x + perpX * dirSign, c.z + perpZ * dirSign],
            ];
            if (tryPlaceStructure(tiles, w, d, twoTile, kind, false, false, staysPlayable) > 0) {
              placedAny = true;
              break;
            }
          }
          if (tryPlaceStructure(tiles, w, d, [[c.x, c.z]], kind, true, allowElev, staysPlayable) > 0) {
            placedAny = true;
            break;
          }
        }
        if (placedAny) break;
      }
      if (placedAny) break;
    }

    if (!placedAny) break;
  }
}

function isLooseCoverProp(prop: ArenaTile['propType']): boolean {
  return prop === 'barricade' || prop === 'crate' || prop === 'pipe' || prop === 'fuel_barrel' || prop === 'rubble';
}

function hasAdjacentLooseCover(
  tiles: ArenaTile[],
  w: number,
  d: number,
  x: number,
  z: number
): boolean {
  for (const [dx, dz] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    const nb = getAt(tiles, w, d, x + dx, z + dz);
    if (nb && isLooseCoverProp(nb.propType)) return true;
  }
  return false;
}

function isAdjacentToVerticalAccess(
  tiles: ArenaTile[],
  w: number,
  d: number,
  x: number,
  z: number
): boolean {
  for (const [dx, dz] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    const nb = getAt(tiles, w, d, x + dx, z + dz);
    if (nb && (nb.hasStairs || nb.hasLadder)) return true;
  }
  return false;
}

function countOpenWalkableNeighbors(
  tiles: ArenaTile[],
  w: number,
  d: number,
  x: number,
  z: number
): number {
  const self = getAt(tiles, w, d, x, z);
  if (!self) return 0;
  let open = 0;
  for (const [dx, dz] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    const nb = getAt(tiles, w, d, x + dx, z + dz);
    if (!nb || !isWalkable(nb)) continue;
    if (Math.abs(nb.elevation - self.elevation) > 1) continue;
    if (nb.propType === 'none' && nb.cover === 'none') open++;
  }
  return open;
}

function isHuggingStructure(
  tiles: ArenaTile[],
  w: number,
  d: number,
  x: number,
  z: number
): boolean {
  for (const [dx, dz] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    const nb = getAt(tiles, w, d, x + dx, z + dz);
    if (!nb) continue;
    if (nb.type === 'blocked' || nb.type === 'sump') return true;
  }
  return false;
}

// Build a protected walkable-lane mask via BFS shortest paths connecting deployment flanks,
// center cross-corridor, doorways, stair/ladder landings, and mission objectives.
function buildWalkableLaneMask(tiles: ArenaTile[], w: number, d: number): Uint8Array {
  const total = w * d;
  const mask = new Uint8Array(total);
  const visited = new Uint8Array(total);
  const parent = new Int32Array(total);
  const queue = new Int32Array(total);

  // Protect deployment edges, doorways + approaches, stair/ladder landings, and objectives
  for (let i = 0; i < total; i++) {
    const t = tiles[i];
    if (t.z === 0 || t.z === d - 1 || t.objective) {
      mask[i] = 1;
    }
    if (t.propType === 'doorway' || t.hasStairs || t.hasLadder) {
      mask[i] = 1;
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nb = getAt(tiles, w, d, t.x + dx, t.z + dz);
        if (nb && isWalkable(nb)) {
          mask[idxOf(nb.x, nb.z, w)] = 1;
        }
      }
    }
  }

  const findNearestWalkable = (tx: number, tz: number): number => {
    let bestIdx = -1;
    let bestDist = Infinity;
    for (let i = 0; i < total; i++) {
      const t = tiles[i];
      if (!isWalkable(t)) continue;
      const dist = Math.abs(t.x - tx) + Math.abs(t.z - tz);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    return bestIdx;
  };

  const markShortestPath = (startIdx: number, goalIdx: number) => {
    if (startIdx < 0 || goalIdx < 0 || startIdx === goalIdx) return;
    visited.fill(0);
    parent.fill(-1);
    let head = 0;
    let tail = 0;
    queue[tail++] = startIdx;
    visited[startIdx] = 1;

    while (head < tail) {
      const curr = queue[head++];
      if (curr === goalIdx) break;
      const ct = tiles[curr];
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nx = ct.x + dx;
        const nz = ct.z + dz;
        if (nx < 0 || nz < 0 || nx >= w || nz >= d) continue;
        const ni = idxOf(nx, nz, w);
        if (visited[ni]) continue;
        const nt = tiles[ni];
        if (!isWalkable(nt)) continue;
        const elevDiff = Math.abs(nt.elevation - ct.elevation);
        if (
          elevDiff > 1 ||
          (elevDiff === 1 && !ct.hasStairs && !ct.hasLadder && !nt.hasStairs && !nt.hasLadder)
        ) {
          continue;
        }
        visited[ni] = 1;
        parent[ni] = curr;
        queue[tail++] = ni;
      }
    }

    if (!visited[goalIdx]) return;
    let p = goalIdx;
    while (p !== -1) {
      mask[p] = 1;
      p = parent[p];
    }
  };

  // Three North <-> South primary deployment transit lanes (left flank, center, right flank)
  const laneXs = [
    Math.max(1, Math.floor(w * 0.2)),
    Math.floor(w * 0.5),
    Math.min(w - 2, Math.floor(w * 0.8)),
  ];
  const northAnchors = laneXs.map((lx) => findNearestWalkable(lx, 0));
  const southAnchors = laneXs.map((lx) => findNearestWalkable(lx, d - 1));
  for (let k = 0; k < laneXs.length; k++) {
    markShortestPath(northAnchors[k], southAnchors[k]);
  }

  // Mid-board East <-> West cross-corridor
  const midZ = Math.floor(d * 0.5);
  markShortestPath(findNearestWalkable(1, midZ), findNearestWalkable(w - 2, midZ));

  // Connect every mission objective to center deployment anchors so objectives always have clean approaches
  for (let i = 0; i < total; i++) {
    if (!tiles[i].objective) continue;
    markShortestPath(northAnchors[1], i);
    markShortestPath(southAnchors[1], i);
  }

  return mask;
}

// Scatter tactical half-cover (barricades, crates, pipes) AFTER structural, sightline & objective passes
// Keeps primary walkable corridors open, forbids adjacent loose-prop clumping, and hugs walls/corners first!
function scatterHalfCover(
  tiles: ArenaTile[],
  w: number,
  d: number,
  boardStyle: BoardStyle,
  laneMask: Uint8Array,
  rng: () => number
) {
  const areaScale = (w * d) / 144;
  const coverKinds: ArenaTile['propType'][] = ['barricade', 'crate', 'pipe'];
  const baseCount = boardStyle === 'zone_mortalis' ? 10 : 13;
  const targetCover = Math.round(baseCount * areaScale);
  const wallHugGoal = Math.round(targetCover * 0.75);
  let coverPlaced = 0;

  const isEligibleCoverTile = (t: ArenaTile, requireWallHug: boolean): boolean => {
    const i = idxOf(t.x, t.z, w);
    if (
      !isWalkable(t) ||
      t.z === 0 ||
      t.z === d - 1 ||
      laneMask[i] === 1 ||
      t.hasStairs ||
      t.hasLadder ||
      t.cover !== 'none' ||
      t.propType !== 'none' ||
      t.objective ||
      isAdjacentToDoorway(tiles, w, d, t.x, t.z) ||
      isAdjacentToVerticalAccess(tiles, w, d, t.x, t.z) ||
      hasAdjacentLooseCover(tiles, w, d, t.x, t.z)
    ) {
      return false;
    }
    const openNbs = countOpenWalkableNeighbors(tiles, w, d, t.x, t.z);
    if (requireWallHug) {
      return isHuggingStructure(tiles, w, d, t.x, t.z) && openNbs >= 2;
    }
    return openNbs >= 3;
  };

  // Pass 1: Tuck tactical crates/barricades cleanly alongside walls, corners & machinery islands
  const wallHugCands = tiles.filter((t) => isEligibleCoverTile(t, true)).sort(() => rng() - 0.5);
  for (const t of wallHugCands) {
    if (coverPlaced >= wallHugGoal) break;
    if (!isEligibleCoverTile(t, true)) continue;
    t.cover = 'half';
    t.propType = rng() < 0.3 ? 'rubble' : coverKinds[Math.floor(rng() * coverKinds.length)];
    coverPlaced++;
  }

  // Pass 2: Place remaining cover sparingly in spacious pockets (>= 3 open neighbors) so lanes never choke
  const pocketCands = tiles.filter((t) => isEligibleCoverTile(t, false)).sort(() => rng() - 0.5);
  for (const t of pocketCands) {
    if (coverPlaced >= targetCover) break;
    if (!isEligibleCoverTile(t, false)) continue;
    t.cover = 'half';
    t.propType = coverKinds[Math.floor(rng() * coverKinds.length)];
    coverPlaced++;
  }
}

// ============================================================================
// ZONE MORTALIS PROCEDURAL GENERATOR
// Asymmetric BSP chambers connected flush to outer hull walls, winding corridors,
// open breached archways, machinery islands & ONLY 3-6 strategic Blast Doors!
// ============================================================================
interface Rect {
  x: number;
  z: number;
  w: number;
  d: number;
}

interface PartitionWall {
  orient: 'h' | 'v';
  fixed: number;
  start: number;
  end: number;
  isVaultWall?: boolean;
}

function generateZoneMortalis(
  tiles: ArenaTile[],
  w: number,
  d: number,
  missionId: MissionId,
  rng: () => number
) {
  const areaScale = (w * d) / 144;
  const walls: PartitionWall[] = [];
  const leafRooms: Rect[] = [];

  // Draw a solid bulkhead wall flush to perimeter edges (leaving only row 0 / d-1 deployment pockets open)
  const drawWallLine = (wall: PartitionWall) => {
    for (let pos = wall.start; pos <= wall.end; pos++) {
      const tx = wall.orient === 'h' ? pos : wall.fixed;
      const tz = wall.orient === 'h' ? wall.fixed : pos;
      const t = getAt(tiles, w, d, tx, tz);
      if (!t) continue;
      if (t.type === 'blocked') {
        t.propType = 'pillar';
      } else {
        t.type = 'blocked';
        t.cover = 'full';
        t.propType = 'bulkhead';
      }
    }
  };

  // Irregular BSP partitioning across FULL width (0..w-1) and playable depth (1..d-2)
  // so bulkhead walls anchor cleanly into the outer Zone Mortalis hull instead of leaving a moat ring!
  const splitRegion = (rect: Rect, depth: number) => {
    const minSpan = w >= 18 ? 4 : 3;
    const maxSpan = w >= 24 ? 9 : w >= 18 ? 8 : 6;
    const canSplitH = rect.d >= minSpan * 2 + 1;
    const canSplitV = rect.w >= minSpan * 2 + 1;

    const tooLarge = rect.w > maxSpan || rect.d > maxSpan;
    if ((!canSplitH && !canSplitV) || (!tooLarge && depth >= 2 && rng() < 0.35)) {
      leafRooms.push(rect);
      return;
    }

    let splitHoriz: boolean;
    if (canSplitH && canSplitV) {
      if (rect.d > rect.w + 1) splitHoriz = rng() < 0.82;
      else if (rect.w > rect.d + 1) splitHoriz = rng() < 0.18;
      else splitHoriz = rng() < 0.5;
    } else {
      splitHoriz = canSplitH;
    }

    if (splitHoriz) {
      const minCut = rect.z + minSpan;
      const maxCut = rect.z + rect.d - minSpan - 1;
      if (maxCut < minCut) {
        leafRooms.push(rect);
        return;
      }
      const cut = minCut + Math.floor(rng() * (maxCut - minCut + 1));
      walls.push({
        orient: 'h',
        fixed: cut,
        start: rect.x,
        end: rect.x + rect.w - 1,
      });
      splitRegion({ x: rect.x, z: rect.z, w: rect.w, d: cut - rect.z }, depth + 1);
      splitRegion(
        { x: rect.x, z: cut + 1, w: rect.w, d: rect.z + rect.d - (cut + 1) },
        depth + 1
      );
    } else {
      const minCut = rect.x + minSpan;
      const maxCut = rect.x + rect.w - minSpan - 1;
      if (maxCut < minCut) {
        leafRooms.push(rect);
        return;
      }
      const cut = minCut + Math.floor(rng() * (maxCut - minCut + 1));
      walls.push({
        orient: 'v',
        fixed: cut,
        start: rect.z,
        end: rect.z + rect.d - 1,
      });
      splitRegion({ x: rect.x, z: rect.z, w: cut - rect.x, d: rect.d }, depth + 1);
      splitRegion(
        { x: cut + 1, z: rect.z, w: rect.x + rect.w - (cut + 1), d: rect.d },
        depth + 1
      );
    }
  };

  if (missionId === 'sabotage' || missionId === 'looters' || missionId === 'rescue_mission') {
    const vw = Math.max(4, Math.round(w * 0.34));
    const vd = Math.max(4, Math.round(d * 0.34));
    const vx0 = Math.floor((w - vw) / 2);
    const vz0 = missionId === 'rescue_mission' ? Math.max(2, Math.floor(d * 0.18)) : Math.floor((d - vd) / 2);
    const vx1 = vx0 + vw - 1;
    const vz1 = vz0 + vd - 1;

    walls.push(
      { orient: 'h', fixed: vz0, start: vx0, end: vx1, isVaultWall: true },
      { orient: 'h', fixed: vz1, start: vx0, end: vx1, isVaultWall: true },
      { orient: 'v', fixed: vx0, start: vz0, end: vz1, isVaultWall: true },
      { orient: 'v', fixed: vx1, start: vz0, end: vz1, isVaultWall: true }
    );
    leafRooms.push({ x: vx0 + 1, z: vz0 + 1, w: vw - 2, d: vd - 2 });

    splitRegion({ x: 0, z: 1, w, d: Math.max(1, vz0 - 1) }, 1);
    splitRegion({ x: 0, z: vz1 + 1, w, d: Math.max(1, d - 2 - vz1) }, 1);
    splitRegion({ x: 0, z: vz0, w: Math.max(1, vx0), d: vd }, 2);
    splitRegion({ x: vx1 + 1, z: vz0, w: Math.max(1, w - 1 - vx1), d: vd }, 2);
  } else if (missionId === 'ambush' || missionId === 'caravan_heist') {
    const laneHalf = w >= 18 ? 2 : 1;
    const midX = Math.floor(w / 2);
    const leftWallX = midX - laneHalf - 1;
    const rightWallX = midX + laneHalf + 1;
    walls.push(
      { orient: 'v', fixed: leftWallX, start: 2, end: d - 3, isVaultWall: true },
      { orient: 'v', fixed: rightWallX, start: 2, end: d - 3, isVaultWall: true }
    );
    leafRooms.push({
      x: leftWallX + 1,
      z: 1,
      w: rightWallX - leftWallX - 1,
      d: d - 2,
    });
    splitRegion({ x: 0, z: 1, w: Math.max(1, leftWallX), d: d - 2 }, 1);
    splitRegion({ x: rightWallX + 1, z: 1, w: Math.max(1, w - 1 - rightWallX), d: d - 2 }, 1);
  } else {
    splitRegion({ x: 0, z: 1, w, d: d - 2 }, 0);
  }

  for (const wall of walls) {
    drawWallLine(wall);
  }

  // 2. Carve mostly OPEN ARCHWAYS / BREACHED CORRIDORS + only 3-6 strategic Blast Doors!
  const targetBlastDoors = w >= 24 ? 6 : w >= 18 ? 5 : 3;
  const doorCandidates: { x: number; z: number; orient: 'h' | 'v'; priority: number }[] = [];

  const clearFloor = (x: number, z: number) => {
    const t = getAt(tiles, w, d, x, z);
    if (!t) return;
    t.type = 'floor';
    t.cover = 'none';
    t.propType = 'none';
  };

  for (const wall of walls) {
    const span = wall.end - wall.start + 1;
    if (span < 2) continue;

    const openingCount = span >= 12 ? 3 : span >= 6 ? 2 : 1;
    const segLen = span / openingCount;

    for (let o = 0; o < openingCount; o++) {
      const segMin = wall.start + Math.floor(o * segLen);
      const segMax = Math.min(wall.end, wall.start + Math.floor((o + 1) * segLen) - 1);
      if (segMax < segMin) continue;

      const safeMin = Math.min(segMax, segMin + (segMax - segMin >= 2 ? 1 : 0));
      const safeMax = Math.max(safeMin, segMax - (segMax - segMin >= 2 ? 1 : 0));
      const pos = safeMin + Math.floor(rng() * (safeMax - safeMin + 1));

      const roll = rng();
      const canWideBreach = !wall.isVaultWall && segMax - segMin >= 4 && roll < 0.24;
      const canDoubleOpen = !wall.isVaultWall && pos + 1 <= safeMax && roll < 0.65;

      if (canWideBreach && pos + 2 <= segMax) {
        for (let k = 0; k < 3; k++) {
          const ox = wall.orient === 'h' ? pos + k : wall.fixed;
          const oz = wall.orient === 'h' ? wall.fixed : pos + k;
          clearFloor(ox, oz);
        }
      } else if (canDoubleOpen) {
        for (let k = 0; k < 2; k++) {
          const ox = wall.orient === 'h' ? pos + k : wall.fixed;
          const oz = wall.orient === 'h' ? wall.fixed : pos + k;
          clearFloor(ox, oz);
        }
      } else {
        const ox = wall.orient === 'h' ? pos : wall.fixed;
        const oz = wall.orient === 'h' ? wall.fixed : pos;
        clearFloor(ox, oz);
        doorCandidates.push({
          x: ox,
          z: oz,
          orient: wall.orient,
          priority: wall.isVaultWall ? 2 + rng() : rng(),
        });
      }
    }
  }

  // Convert ONLY the top 3-6 cleanly flanked 1-tile chokepoints into Armored Blast Doors
  doorCandidates.sort((a, b) => b.priority - a.priority);
  const placedDoors: { x: number; z: number }[] = [];
  for (const cand of doorCandidates) {
    if (placedDoors.length >= targetBlastDoors) break;
    const flankA =
      cand.orient === 'h'
        ? getAt(tiles, w, d, cand.x - 1, cand.z)
        : getAt(tiles, w, d, cand.x, cand.z - 1);
    const flankB =
      cand.orient === 'h'
        ? getAt(tiles, w, d, cand.x + 1, cand.z)
        : getAt(tiles, w, d, cand.x, cand.z + 1);
    if (flankA?.type !== 'blocked' || flankB?.type !== 'blocked') continue;
    if (placedDoors.some((p) => Math.abs(p.x - cand.x) + Math.abs(p.z - cand.z) < 4)) continue;

    const tile = getAt(tiles, w, d, cand.x, cand.z);
    if (!tile || tile.type !== 'floor') continue;
    tile.cover = 'half';
    tile.propType = 'doorway';
    placedDoors.push({ x: cand.x, z: cand.z });
  }

  // 3. Furnish rooms with solid machinery islands, baffle walls & sump vats (never empty boxes!)
  for (const room of leafRooms) {
    if (room.w < 3 || room.d < 3) continue;
    const roomArea = room.w * room.d;
    const features = roomArea >= 24 ? 2 : 1;

    for (let f = 0; f < features; f++) {
      const fx = room.x + 1 + Math.floor(rng() * Math.max(1, room.w - 2));
      const fz = room.z + 1 + Math.floor(rng() * Math.max(1, room.d - 2));
      const roll = rng();

      if (roll < 0.38 && room.w >= 4 && room.d >= 4) {
        const coords: [number, number][] =
          rng() < 0.5
            ? [
                [fx, fz],
                [fx + 1, fz],
              ]
            : [
                [fx, fz],
                [fx, fz + 1],
              ];
        const kind: ArenaTile['propType'] = rng() < 0.5 ? 'container' : 'bulkhead';
        tryPlaceStructure(tiles, w, d, coords, kind, false);
      } else if (roll < 0.65) {
        tryPlaceStructure(tiles, w, d, [[fx, fz]], 'pillar', true);
      } else if (roll < 0.84) {
        const t = getAt(tiles, w, d, fx, fz);
        if (
          t &&
          t.type === 'floor' &&
          t.propType === 'none' &&
          !isAdjacentToDoorway(tiles, w, d, fx, fz)
        ) {
          const prev = { ...t };
          t.type = 'sump';
          t.propType = 'vat';
          if (!isBoardConnected(tiles, w, d)) Object.assign(t, prev);
        }
      }
    }
  }

  // 4. Staggered bulkhead buttresses on deployment edges (breaks edge-to-edge sniper lanes)
  const edgeStep = Math.max(5, Math.floor(w / 3));
  for (let ex = edgeStep; ex < w - 2; ex += edgeStep) {
    tryPlaceStructure(tiles, w, d, [[ex, 0]], 'pillar', true);
    tryPlaceStructure(tiles, w, d, [[w - 1 - ex, d - 1]], 'pillar', true);
  }
}

// ============================================================================
// SECTOR MECHANICUS PROCEDURAL GENERATOR
// Dense multi-level industrial cityscape covering EVERY quadrant + flanks:
// linked gantry clusters, raised skybridges, ruined L/T-walls, shipping
// container yards, pipe stacks, and ZERO open kill zones!
// ============================================================================
function generateSectorMechanicus(
  tiles: ArenaTile[],
  w: number,
  d: number,
  missionId: MissionId,
  layoutArchetype: LayoutArchetypeId,
  rng: () => number
) {
  const areaScale = (w * d) / 144;
  const linearScale = Math.sqrt(areaScale);

  const placePlatform = (x0: number, z0: number, pw: number, pd: number, elev: number) => {
    for (let z = z0; z < z0 + pd; z++) {
      for (let x = x0; x < x0 + pw; x++) {
        const t = getAt(tiles, w, d, x, z);
        if (t && z >= 1 && z <= d - 2 && x >= 0 && x <= w - 1) {
          t.elevation = Math.max(t.elevation, elev);
          t.type = t.elevation >= 2 ? 'tower' : 'gantry';
        }
      }
    }
  };

  // Place substantial multi-tile industrial terrain pieces (L-walls, containers, silos, chicanes)
  const placeDistrictTerrain = (x0: number, z0: number, cw: number, cd: number) => {
    const cx = x0 + Math.floor(cw / 2);
    const cz = z0 + Math.floor(cd / 2);
    const roll = rng();

    if (roll < 0.34) {
      // L-shaped ruined bulkhead wall (4-5 tiles)
      const kind: ArenaTile['propType'] = rng() < 0.55 ? 'high_wall' : 'bulkhead';
      const sx = rng() < 0.5 ? 1 : -1;
      const sz = rng() < 0.5 ? 1 : -1;
      const coords: [number, number][] = [
        [cx, cz],
        [cx + sx, cz],
        [cx + sx * 2, cz],
        [cx, cz + sz],
        [cx, cz + sz * 2],
      ];
      tryPlaceStructure(tiles, w, d, coords, kind, false);
    } else if (roll < 0.65) {
      // Shipping Container Yard: 3-tile shipping container + offset staggered container/pillar
      const horiz = rng() < 0.5;
      const coords: [number, number][] = horiz
        ? [
            [cx - 1, cz],
            [cx, cz],
            [cx + 1, cz],
          ]
        : [
            [cx, cz - 1],
            [cx, cz],
            [cx, cz + 1],
          ];
      tryPlaceStructure(tiles, w, d, coords, 'container', false);
      const offX = horiz ? cx + (rng() < 0.5 ? -1 : 1) : cx + (rng() < 0.5 ? -2 : 2);
      const offZ = horiz ? cz + (rng() < 0.5 ? -2 : 2) : cz + (rng() < 0.5 ? -1 : 1);
      tryPlaceStructure(tiles, w, d, [[offX, offZ]], rng() < 0.5 ? 'container' : 'pillar', false);
    } else if (roll < 0.85) {
      // 2x2 Industrial Silo / Generator Core
      const kind: ArenaTile['propType'] = rng() < 0.5 ? 'bulkhead' : 'high_wall';
      const coords: [number, number][] = [
        [cx, cz],
        [cx + 1, cz],
        [cx, cz + 1],
        [cx + 1, cz + 1],
      ];
      if (tryPlaceStructure(tiles, w, d, coords, kind, false) === 0) {
        tryPlaceStructure(
          tiles,
          w,
          d,
          [
            [cx, cz],
            [cx + 1, cz],
          ],
          'pillar',
          false
        );
      }
    } else {
      // Staggered dual-wall refinery chicane
      const kind: ArenaTile['propType'] = rng() < 0.5 ? 'high_wall' : 'container';
      tryPlaceStructure(
        tiles,
        w,
        d,
        [
          [cx - 1, cz - 1],
          [cx, cz - 1],
        ],
        kind,
        false
      );
      tryPlaceStructure(
        tiles,
        w,
        d,
        [
          [cx, cz + 1],
          [cx + 1, cz + 1],
        ],
        'bulkhead',
        false
      );
    }
  };

  // 1. Layout-Archetype & Mission-flavored Elevated Multi-Level Gantry Networks + Skybridges
  if (layoutArchetype === 'vertical_spire') {
    // Terraced central ziggurat rising to Level 2 spire crown with 4-way flank catwalks
    const cw = Math.max(5, Math.round(w * 0.46));
    const cd = Math.max(5, Math.round(d * 0.44));
    const cx0 = Math.floor((w - cw) / 2);
    const cz0 = Math.floor((d - cd) / 2);
    placePlatform(cx0, cz0, cw, cd, 1);

    const tw = Math.max(3, Math.round(cw * 0.52));
    const td = Math.max(3, Math.round(cd * 0.52));
    placePlatform(Math.floor((w - tw) / 2), Math.floor((d - td) / 2), tw, td, 2);

    // East & West elevated sniper ledges linked by narrow catwalks
    const sideW = 2;
    const midZ = Math.floor(d / 2);
    placePlatform(0, Math.max(2, midZ - 2), sideW, 5, 1);
    placePlatform(w - sideW, Math.max(2, midZ - 2), sideW, 5, 1);
    if (cx0 > sideW) {
      placePlatform(sideW, midZ, cx0 - sideW, 1, 1);
      placePlatform(cx0 + cw, midZ, w - sideW - (cx0 + cw), 1, 1);
    }
  } else if (layoutArchetype === 'bridge_choke') {
    // Central hazard canal spanned by 2-3 reinforced crossings & flanking pier gantries
    const midZ = Math.floor(d / 2);
    const canalRows = d >= 16 ? [midZ - 1, midZ] : [midZ];
    const midX = Math.floor(w / 2);
    const bridgeCols = new Set<number>([
      midX - 1,
      midX,
      Math.max(1, Math.floor(w * 0.18)),
      Math.min(w - 2, Math.floor(w * 0.82)),
    ]);
    for (const cz of canalRows) {
      for (let x = 0; x < w; x++) {
        if (bridgeCols.has(x)) continue;
        const t = getAt(tiles, w, d, x, cz);
        if (t) {
          t.type = 'sump';
          t.propType = 'vat';
          t.elevation = 0;
        }
      }
    }
    // North & South elevated dockside piers overlooking the canal crossings
    const pierW = Math.max(3, Math.round(w * 0.24));
    placePlatform(1, Math.max(2, canalRows[0] - 3), pierW, 2, 1);
    placePlatform(w - pierW - 1, Math.max(2, canalRows[0] - 3), pierW, 2, 1);
    placePlatform(1, Math.min(d - 4, canalRows[canalRows.length - 1] + 2), pierW, 2, 1);
    placePlatform(w - pierW - 1, Math.min(d - 4, canalRows[canalRows.length - 1] + 2), pierW, 2, 1);
    // Overhead skybridge on one flank
    const skyX = rng() < 0.5 ? 2 : w - 3;
    placePlatform(
      skyX,
      Math.max(2, canalRows[0] - 1),
      1,
      canalRows.length + 2,
      1
    );
  } else if (layoutArchetype === 'courtyard_plaza') {
    // Fortified 4-corner perimeter bastions overlooking a central courtyard plaza
    const bw = Math.max(3, Math.round(w * 0.24));
    const bd = Math.max(3, Math.round(d * 0.22));
    placePlatform(0, 2, bw, bd, 1);
    placePlatform(w - bw, 2, bw, bd, 1);
    placePlatform(0, d - bd - 2, bw, bd, 1);
    placePlatform(w - bw, d - bd - 2, bw, bd, 1);
    // Corner Level-2 watchposts on diagonal corners
    placePlatform(0, 2, 2, 2, 2);
    placePlatform(w - 2, d - 4, 2, 2, 2);
    // Flanking parapet catwalks along West & East rims
    const midSpan = Math.max(2, d - (bd + 2) * 2);
    placePlatform(0, 2 + bd, 2, midSpan, 1);
    placePlatform(w - 2, 2 + bd, 2, midSpan, 1);
  } else if (missionId === 'looters' || missionId === 'sabotage' || missionId === 'king_of_the_spire') {
    const cw = Math.max(4, Math.round(w * 0.34));
    const cd = Math.max(4, Math.round(d * 0.34));
    const cx0 = Math.floor((w - cw) / 2);
    const cz0 = Math.floor((d - cd) / 2);
    placePlatform(cx0, cz0, cw, cd, 1);

    const tw = Math.max(2, Math.floor(cw * 0.52));
    const td = Math.max(2, Math.floor(cd * 0.52));
    placePlatform(Math.floor((w - tw) / 2), Math.floor((d - td) / 2), tw, td, 2);

    if (w >= 16) {
      const fz = Math.floor(d * 0.32);
      const fd = Math.max(4, Math.round(d * 0.34));
      placePlatform(0, fz, 2, fd, 1);
      placePlatform(w - 2, fz, 2, fd, 1);
      const bridgeSide = rng() < 0.5 ? 'w' : 'e';
      const bz = Math.floor(d / 2);
      if (bridgeSide === 'w') {
        placePlatform(2, bz, Math.max(1, cx0 - 2), 1, 1);
      } else {
        placePlatform(cx0 + cw, bz, Math.max(1, w - 2 - (cx0 + cw)), 1, 1);
      }
      placePlatform(Math.floor(w * 0.18), 2, 3, 2, 1);
      placePlatform(Math.floor(w * 0.65), d - 4, 3, 2, 1);
    }
  } else if (missionId === 'ambush' || missionId === 'caravan_heist') {
    const flankW = w >= 22 ? 3 : 2;
    const zStart = Math.max(2, Math.floor(d * 0.2));
    const zSpan = Math.max(6, Math.round(d * 0.58));
    placePlatform(0, zStart, flankW, zSpan, 1);
    placePlatform(w - flankW, zStart, flankW, zSpan, 1);

    const bridgeZ = Math.floor(d / 2) + (rng() < 0.5 ? -1 : 1);
    const midX = Math.floor(w / 2);
    // Staggered dogleg overhead catwalk crossing the ambush alley (breaks straight edge-to-edge bridge sightlines)
    placePlatform(flankW, bridgeZ - 1, Math.max(2, midX - flankW + 1), 2, 1);
    placePlatform(midX, bridgeZ, Math.max(2, w - flankW - midX), 2, 1);

    if (d >= 18) {
      placePlatform(0, zStart + 1, 2, 2, 2);
      placePlatform(0, zStart + zSpan - 3, 2, 2, 2);
      placePlatform(w - 2, zStart + 1, 2, 2, 2);
      placePlatform(w - 2, zStart + zSpan - 3, 2, 2, 2);
    } else {
      const nestZ = Math.floor(d / 2) - 1;
      placePlatform(0, nestZ, 2, 2, 2);
      placePlatform(w - 2, nestZ, 2, 2, 2);
    }

    // Staggered convoy wreckage containers down the central track so the patrol has hard cover
    const wreckStep = Math.max(3, Math.floor(d / 5));
    for (let wz = 3; wz <= d - 4; wz += wreckStep) {
      const sideShift = ((wz / wreckStep) % 2 === 0 ? -1 : 1) * (w >= 18 ? 1 : 0);
      tryPlaceStructure(
        tiles,
        w,
        d,
        [
          [midX + sideShift, wz],
          [midX + sideShift, wz + 1],
        ],
        'container',
        false
      );
    }
  } else {
    const offset = rng() < 0.5 ? 0 : 1;
    const gw = Math.max(3, Math.round(w * 0.22));
    const gd = Math.max(4, Math.round(d * 0.28));
    const gzLeft = Math.floor((d - gd) / 2) + (rng() < 0.5 ? -1 : 1);
    const gzRight = Math.floor((d - gd) / 2) + (gzLeft < d / 2 ? 1 : -1);
    const leftX = Math.max(0, Math.floor(w * 0.12) + offset);
    const rightX = Math.min(w - gw, Math.ceil(w * 0.88) - gw - offset);

    placePlatform(leftX, gzLeft, gw, gd, 1);
    placePlatform(rightX, gzRight, gw, gd, 1);

    const bridgeZ = Math.floor(d / 2);
    const bridgeStart = leftX + gw;
    const bridgeLen = Math.max(2, rightX - bridgeStart);
    placePlatform(bridgeStart, bridgeZ, bridgeLen, 1, 1);
    if (w >= 18) {
      const midHubX = Math.floor(w / 2) - 1;
      placePlatform(midHubX, bridgeZ - 1, 3, 3, 1);
    }

    const towerX1 = leftX + Math.min(1, gw - 1);
    placePlatform(towerX1, gzLeft + 1, w >= 18 ? 2 : 1, 2, 2);

    if (w >= 16) {
      const towerX2 = rightX + Math.max(0, gw - 2);
      placePlatform(towerX2, gzRight + Math.max(0, gd - 3), 2, 2, 2);

      const nX = rng() < 0.5 ? Math.floor(w * 0.14) : Math.floor(w * 0.62);
      const sX = nX < w / 2 ? Math.floor(w * 0.62) : Math.floor(w * 0.14);
      placePlatform(nX, 2, 4, 3, 1);
      placePlatform(sX, d - 5, 4, 3, 1);

      if (w >= 22) {
        const nX2 = nX < w / 2 ? Math.floor(w * 0.72) : Math.floor(w * 0.1);
        const sX2 = sX < w / 2 ? Math.floor(w * 0.72) : Math.floor(w * 0.1);
        placePlatform(nX2, 3, 3, 3, 1);
        placePlatform(sX2, d - 6, 3, 3, 1);
      }
    }
  }

  // 2. Attach real 3D STAIRCASES & ladders to every elevated platform island
  const dirs: { dx: number; dz: number; dir: CardinalDir }[] = [
    { dx: 0, dz: -1, dir: 'n' },
    { dx: 0, dz: 1, dir: 's' },
    { dx: 1, dz: 0, dir: 'e' },
    { dx: -1, dz: 0, dir: 'w' },
  ];

  const l1StairCandidates: { tile: ArenaTile; dir: CardinalDir }[] = [];
  for (let z = 1; z < d - 1; z++) {
    for (let x = 0; x < w; x++) {
      const t = tiles[idxOf(x, z, w)];
      if (t.elevation !== 0 || t.type !== 'floor') continue;
      for (const { dx, dz, dir } of dirs) {
        const nb = getAt(tiles, w, d, x + dx, z + dz);
        if (nb && nb.elevation === 1) {
          l1StairCandidates.push({ tile: t, dir });
          break;
        }
      }
    }
  }

  const placedStairs: ArenaTile[] = [];
  const shuffledL1 = [...l1StairCandidates].sort(() => rng() - 0.5);
  const targetStairs = Math.round(7 * linearScale);

  const l1Visited = new Uint8Array(w * d);
  for (let i = 0; i < tiles.length; i++) {
    const start = tiles[i];
    if (start.elevation !== 1 || l1Visited[i]) continue;
    const islandSet = new Set<number>([i]);
    const q = [i];
    l1Visited[i] = 1;
    while (q.length > 0) {
      const curr = tiles[q.pop()!];
      for (const { dx, dz } of dirs) {
        const nb = getAt(tiles, w, d, curr.x + dx, curr.z + dz);
        if (!nb || nb.elevation < 1) continue;
        const ni = idxOf(nb.x, nb.z, w);
        if (!l1Visited[ni]) {
          l1Visited[ni] = 1;
          if (nb.elevation === 1) islandSet.add(ni);
          q.push(ni);
        }
      }
    }
    const islandGoal = islandSet.size >= 10 ? 2 : 1;
    let islandAdded = 0;
    for (const c of shuffledL1) {
      if (islandAdded >= islandGoal) break;
      if (c.tile.hasStairs) continue;
      const touches = dirs.some(({ dx, dz }) => {
        const nb = getAt(tiles, w, d, c.tile.x + dx, c.tile.z + dz);
        return nb && islandSet.has(idxOf(nb.x, nb.z, w));
      });
      if (!touches) continue;
      if (
        placedStairs.some((s) => Math.abs(s.x - c.tile.x) + Math.abs(s.z - c.tile.z) < 3) &&
        islandAdded > 0
      ) {
        continue;
      }
      c.tile.hasStairs = true;
      c.tile.stairDir = c.dir;
      placedStairs.push(c.tile);
      islandAdded++;
    }
  }

  for (const cand of shuffledL1) {
    if (placedStairs.length >= targetStairs) break;
    if (cand.tile.hasStairs) continue;
    if (placedStairs.some((s) => Math.abs(s.x - cand.tile.x) + Math.abs(s.z - cand.tile.z) < 3)) {
      continue;
    }
    cand.tile.hasStairs = true;
    cand.tile.stairDir = cand.dir;
    placedStairs.push(cand.tile);
  }

  for (let z = 1; z < d - 1; z++) {
    for (let x = 0; x < w; x++) {
      const t = tiles[idxOf(x, z, w)];
      if (t.elevation !== 1) continue;
      for (const { dx, dz, dir } of dirs) {
        const nb = getAt(tiles, w, d, x + dx, z + dz);
        if (nb && nb.elevation === 2) {
          const alreadyConnected = dirs.some((d2) => {
            const adj = getAt(tiles, w, d, nb.x + d2.dx, nb.z + d2.dz);
            return adj && (adj.hasStairs || adj.hasLadder) && adj.elevation === 1;
          });
          if (!alreadyConnected) {
            t.hasStairs = true;
            t.stairDir = dir;
          }
          break;
        }
      }
    }
  }

  const targetLadders = Math.round(3 * linearScale);
  let laddersAdded = 0;
  for (const cand of shuffledL1) {
    if (laddersAdded >= targetLadders) break;
    if (cand.tile.hasStairs || cand.tile.hasLadder) continue;
    cand.tile.hasLadder = true;
    laddersAdded++;
  }

  // 3. DISTRICT-BASED ARCHITECTURAL FILL across full width (0..w-1) & playable depth (1..d-2)
  const cols = w >= 24 ? 5 : w >= 18 ? 4 : 3;
  const rows = d >= 24 ? 5 : d >= 18 ? 4 : 3;
  const cellW = Math.floor(w / cols);
  const cellD = Math.floor((d - 2) / rows);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x0 = c * cellW;
      const z0 = 1 + r * cellD;
      let openFloor = 0;
      let total = 0;
      for (let z = z0; z < Math.min(d - 1, z0 + cellD); z++) {
        for (let x = x0; x < Math.min(w, x0 + cellW); x++) {
          total++;
          const t = tiles[idxOf(x, z, w)];
          if (t.type === 'floor' && t.elevation === 0 && !t.hasStairs && !t.hasLadder) {
            openFloor++;
          }
        }
      }
      if (total > 0 && openFloor / total >= 0.4) {
        placeDistrictTerrain(x0, z0, cellW, cellD);
      }
    }
  }

  // 4. Perimeter flank buttresses (breaks edge-to-edge sniper alleys on West, East, North & South rims)
  const flankStep = Math.max(5, Math.floor(d / 3));
  for (let fz = 3; fz < d - 3; fz += flankStep) {
    tryPlaceStructure(tiles, w, d, [[0, fz], [1, fz]], 'container', false);
    tryPlaceStructure(tiles, w, d, [[w - 1, fz + 1], [w - 2, fz + 1]], 'high_wall', false);
  }
  const edgeStep = Math.max(5, Math.floor(w / 3));
  for (let ex = edgeStep; ex < w - 2; ex += edgeStep) {
    tryPlaceStructure(tiles, w, d, [[ex, 0]], 'pillar', true);
    tryPlaceStructure(tiles, w, d, [[w - 1 - ex, d - 1]], 'pillar', true);
  }

  // 5. Add bubbling toxic Sump Vats off main alleys
  const targetSumps = Math.round(3 * areaScale);
  let sumpsPlaced = 0;
  for (let tries = 0; tries < targetSumps * 9 && sumpsPlaced < targetSumps; tries++) {
    const sx = 1 + Math.floor(rng() * (w - 2));
    const sz = 2 + Math.floor(rng() * (d - 4));
    const t = tiles[idxOf(sx, sz, w)];
    if (t.type !== 'floor' || t.elevation > 0 || t.hasStairs || t.hasLadder || t.propType !== 'none') {
      continue;
    }
    const prev = { ...t };
    t.type = 'sump';
    t.propType = 'vat';
    if (isBoardConnected(tiles, w, d)) {
      sumpsPlaced++;
    } else {
      Object.assign(t, prev);
    }
  }
}

// Missions where both gangs race for the same objectives from opposite edges
const CONTESTED_MISSIONS = new Set<MissionId>(['stand_off', 'tunnel_skirmish', 'looters', 'border_dispute']);

// --- PLACE MISSION OBJECTIVES ---
function placeMissionObjectives(
  tiles: ArenaTile[],
  w: number,
  d: number,
  missionId: MissionId,
  rng: () => number
) {
  const mission = BOOK_MISSIONS[missionId];
  const xMin = Math.floor(w * 0.22);
  const xMax = Math.ceil(w * 0.78) - 1;
  const zMin = Math.floor(d * 0.25);
  const zMax = Math.ceil(d * 0.75) - 1;

  const candidates = tiles.filter((t) => {
    if (!isWalkable(t) || t.hasStairs || t.hasLadder || t.propType === 'doorway') return false;
    if (missionId === 'looters' || missionId === 'sabotage') {
      return t.x >= xMin && t.x <= xMax && t.z >= zMin && t.z <= zMax;
    }
    if (missionId === 'king_of_the_spire') {
      return t.elevation >= 1 && t.x >= xMin && t.x <= xMax && t.z >= zMin && t.z <= zMax;
    }
    if (missionId === 'rescue_mission') {
      return t.elevation === 0 && t.x >= xMin && t.x <= xMax && t.z >= 2 && t.z <= Math.floor(d * 0.42);
    }
    if (missionId === 'caravan_heist') {
      const midX = Math.floor(w / 2);
      return t.elevation === 0 && Math.abs(t.x - midX) <= Math.max(2, Math.floor(w * 0.18)) && t.z >= 2 && t.z <= d - 3;
    }
    if (missionId === 'border_dispute') {
      const midZ = Math.floor(d / 2);
      return Math.abs(t.z - midZ) <= 2 && t.x >= 1 && t.x <= w - 2;
    }
    if (missionId === 'sneak_attack') {
      return t.z >= 1 && t.z <= Math.floor(d * 0.45);
    }
    return t.z >= zMin && t.z <= zMax;
  });

  // For King of the Spire, prefer highest elevation tile closest to board center
  const ordered =
    missionId === 'king_of_the_spire'
      ? [...candidates].sort((a, b) => {
          if (b.elevation !== a.elevation) return b.elevation - a.elevation;
          const da = Math.abs(a.x - w / 2) + Math.abs(a.z - d / 2);
          const db = Math.abs(b.x - w / 2) + Math.abs(b.z - d / 2);
          return da - db;
        })
      : [...candidates].sort(() => rng() - 0.5);

  const fallbackPool =
    ordered.length > 0
      ? ordered
      : tiles.filter((t) => isWalkable(t) && !t.hasStairs && !t.hasLadder && t.propType !== 'doorway');

  const minSpacing = w >= 18 ? 4 : 3;
  const pickSpaced = (pool: ArenaTile[], spacing: number): ArenaTile[] => {
    const picked: ArenaTile[] = [];
    for (const cand of pool) {
      if (picked.length >= mission.objectiveCount) break;
      if (picked.some((o) => Math.abs(o.x - cand.x) + Math.abs(o.z - cand.z) < spacing)) continue;
      picked.push(cand);
    }
    return picked;
  };

  let placed = pickSpaced(fallbackPool, minSpacing);

  // Evenly matched missions: of several layouts, keep the one both gangs can reach in about the same walk
  if (CONTESTED_MISSIONS.has(missionId)) {
    const fromNorth = stepsFromEdge(tiles, w, d, 0);
    const fromSouth = stepsFromEdge(tiles, w, d, d - 1);
    const unfairness = (set: ArenaTile[]) =>
      Math.abs(
        set.reduce((sum, t) => sum + fromNorth[idxOf(t.x, t.z, w)] - fromSouth[idxOf(t.x, t.z, w)], 0)
      ) +
      (mission.objectiveCount - set.length) * 100;
    for (let attempt = 0; attempt < 24; attempt++) {
      const alt = pickSpaced([...fallbackPool].sort(() => rng() - 0.5), minSpacing);
      if (unfairness(alt) < unfairness(placed)) placed = alt;
    }
  }

  // Cramped boards: accept tighter spacing rather than playing with a casket missing
  for (let spacing = minSpacing - 1; placed.length < mission.objectiveCount && spacing >= 1; spacing--) {
    placed = pickSpaced(fallbackPool, spacing);
  }
  for (const t of placed) t.objective = true;
}

// --- PLACE 3D INTERACTIVE BOARD HAZARDS (Promethium Barrels & Fragile Catwalks) ---
function placeBoardHazards(
  tiles: ArenaTile[],
  w: number,
  d: number,
  laneMask: Uint8Array,
  rng: () => number
) {
  const linearScale = Math.sqrt((w * d) / 144);
  const targetBarrels = Math.round(3 * linearScale);
  const targetFragile = Math.round(3 * linearScale);

  const barrelCands = tiles.filter(
    (t) =>
      t.type === 'floor' &&
      t.elevation === 0 &&
      t.cover === 'none' &&
      t.propType === 'none' &&
      laneMask[idxOf(t.x, t.z, w)] === 0 &&
      !t.objective &&
      !t.hasStairs &&
      !t.hasLadder &&
      !isAdjacentToDoorway(tiles, w, d, t.x, t.z) &&
      !isAdjacentToVerticalAccess(tiles, w, d, t.x, t.z) &&
      !hasAdjacentLooseCover(tiles, w, d, t.x, t.z) &&
      t.x >= 2 &&
      t.x <= w - 3 &&
      t.z >= 2 &&
      t.z <= d - 3
  );
  // Favour spots a fighter wants to stand near: beside cover and within a blast of a main route
  const temptation = (t: ArenaTile): number => {
    let score = 0;
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        const nb = getAt(tiles, w, d, t.x + dx, t.z + dz);
        if (!nb || !isWalkable(nb)) continue;
        if (nb.cover === 'half') score += 1;
        if (laneMask[idxOf(nb.x, nb.z, w)] === 1) score += 0.35;
      }
    }
    return score;
  };
  const shuffledBarrels = barrelCands
    .map((t) => ({ t, score: temptation(t) + rng() * 2.5 }))
    .sort((a, b) => b.score - a.score)
    .map((c) => c.t);
  const placedBarrels: ArenaTile[] = [];
  for (const cand of shuffledBarrels) {
    if (placedBarrels.length >= targetBarrels) break;
    if (placedBarrels.some((b) => Math.abs(b.x - cand.x) + Math.abs(b.z - cand.z) < 4)) continue;
    cand.propType = 'fuel_barrel';
    cand.cover = 'half';
    placedBarrels.push(cand);
  }

  const gantryCands = tiles.filter(
    (t) =>
      t.type === 'gantry' &&
      t.elevation >= 1 &&
      !t.objective &&
      !t.hasStairs &&
      !t.hasLadder
  );
  // Rust eats through narrow spans first, so the quickest way across is also the risky one
  const isNarrowSpan = (t: ArenaTile): boolean => {
    const drop = (dx: number, dz: number) => (getAt(tiles, w, d, t.x + dx, t.z + dz)?.elevation ?? 0) < t.elevation;
    return (drop(1, 0) && drop(-1, 0)) || (drop(0, 1) && drop(0, -1));
  };
  const shuffledGantries = gantryCands
    .map((t) => ({ t, score: rng() + (isNarrowSpan(t) ? 0.45 : 0) }))
    .sort((a, b) => b.score - a.score)
    .map((c) => c.t);
  let fragileCount = 0;
  for (const g of shuffledGantries) {
    if (fragileCount >= targetFragile) break;
    g.fragile = true;
    fragileCount++;
  }
}

function applyZoneMortalisArchetype(
  tiles: ArenaTile[],
  w: number,
  d: number,
  layoutArchetype: LayoutArchetypeId
) {
  if (layoutArchetype === 'standard') return;
  const midX = Math.floor(w / 2);
  const midZ = Math.floor(d / 2);

  if (layoutArchetype === 'bridge_choke') {
    // Carve an indoor sump culvert across mid-board with 3 reinforced crossings
    const bridges = new Set([midX, Math.max(1, Math.floor(w * 0.2)), Math.min(w - 2, Math.floor(w * 0.8))]);
    for (let x = 1; x < w - 1; x++) {
      const t = getAt(tiles, w, d, x, midZ);
      if (!t) continue;
      if (bridges.has(x)) {
        t.type = 'floor';
        t.propType = 'none';
        t.cover = 'none';
      } else if (t.type === 'floor' && t.propType === 'none') {
        const prev = { ...t };
        t.type = 'sump';
        t.propType = 'vat';
        if (!isBoardConnected(tiles, w, d)) {
          Object.assign(t, prev);
        }
      }
    }
  } else if (layoutArchetype === 'courtyard_plaza') {
    // Open a vaulted central plaza chamber surrounded by Zone Mortalis corridors
    for (let z = midZ - 2; z <= midZ + 2; z++) {
      for (let x = midX - 2; x <= midX + 2; x++) {
        const t = getAt(tiles, w, d, x, z);
        if (!t || z <= 1 || z >= d - 2) continue;
        if (Math.abs(x - midX) <= 1 && Math.abs(z - midZ) <= 1) {
          t.type = 'floor';
          t.propType = 'none';
          t.cover = 'none';
        }
      }
    }
  } else if (layoutArchetype === 'vertical_spire') {
    // Add a raised interior mezzanine command platform with stair access
    for (let z = midZ - 1; z <= midZ + 1; z++) {
      for (let x = midX - 1; x <= midX + 1; x++) {
        const t = getAt(tiles, w, d, x, z);
        if (!t) continue;
        t.type = 'gantry';
        t.elevation = 1;
        t.propType = 'none';
        t.cover = 'none';
      }
    }
    const stairCands: [number, number, CardinalDir][] = [
      [midX, midZ - 2, 's'],
      [midX, midZ + 2, 'n'],
      [midX - 2, midZ, 'e'],
      [midX + 2, midZ, 'w'],
    ];
    for (const [sx, sz, dir] of stairCands) {
      const st = getAt(tiles, w, d, sx, sz);
      if (st && st.elevation === 0 && st.type !== 'sump') {
        st.type = 'floor';
        st.propType = 'none';
        st.cover = 'none';
        st.hasStairs = true;
        st.stairDir = dir;
        break;
      }
    }
  }
}

function placeHeroLandmark(
  tiles: ArenaTile[],
  w: number,
  d: number,
  biomeId: SectorBiomeId,
  layoutArchetype: LayoutArchetypeId,
  staysPlayable: () => boolean
): ArenaLandmark {
  const biome = getBiomeProfile(biomeId);
  const type: LandmarkType =
    layoutArchetype === 'bridge_choke' ? 'sump_sluice_bridge' : biome.defaultLandmark;

  const midX = Math.floor(w / 2);
  const midZ = Math.floor(d / 2);
  let anchorX = midX;
  let anchorZ = midZ;

  // Prefer a non-objective tile near board center for crisp framing
  const offsets: [number, number][] = [
    [0, 0],
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [-1, -1],
  ];
  for (const [dx, dz] of offsets) {
    const t = getAt(tiles, w, d, midX + dx, midZ + dz);
    if (!t || t.objective || t.hasStairs || t.hasLadder || t.propType === 'doorway') continue;
    if (type === 'sump_sluice_bridge') {
      if (t.type === 'floor' || t.type === 'gantry') {
        anchorX = t.x;
        anchorZ = t.z;
        break;
      }
    } else {
      anchorX = t.x;
      anchorZ = t.z;
      break;
    }
  }

  // Ground-anchored solid cores occupy their single anchor tile for accurate cover & LOS
  if (type === 'plasma_reactor' || type === 'fungal_monolith') {
    const coreTile = getAt(tiles, w, d, anchorX, anchorZ);
    if (
      coreTile &&
      !coreTile.objective &&
      !coreTile.hasStairs &&
      !coreTile.hasLadder &&
      coreTile.propType !== 'doorway' &&
      coreTile.elevation === 0
    ) {
      const prev = { ...coreTile };
      coreTile.type = 'blocked';
      coreTile.cover = 'full';
      coreTile.propType = 'pillar';
      if (!staysPlayable()) {
        Object.assign(coreTile, prev);
      }
    }
  }

  return {
    type,
    centerX: anchorX,
    centerZ: anchorZ,
    label: LANDMARK_LABELS[type],
  };
}

export function generateProceduralArena(params: {
  missionId: MissionId;
  boardStyle: BoardStyle;
  boardSize?: BoardSize;
  biomeId?: SectorBiomeId;
  layoutArchetype?: LayoutArchetypeId;
  seed?: number;
  sectorName?: string;
}): ArenaBlueprint {
  const mission = BOOK_MISSIONS[params.missionId];
  const boardSize: BoardSize = params.boardSize ?? mission.defaultSize ?? 'standard';
  const sizeSpec = BOARD_SIZES[boardSize];
  const w = sizeSpec.tiles;
  const d = sizeSpec.tiles;
  const seed = params.seed ?? Math.floor(Math.random() * 899999 + 100000);
  const rng = createRng(seed);

  const biomeId: SectorBiomeId =
    params.biomeId ?? SECTOR_BIOME_LIST[seed % SECTOR_BIOME_LIST.length].id;
  const biome = getBiomeProfile(biomeId);
  const layoutArchetype: LayoutArchetypeId = params.layoutArchetype ?? 'standard';
  const layoutSpec = LAYOUT_ARCHETYPES[layoutArchetype];

  const tiles: ArenaTile[] = [];
  for (let z = 0; z < d; z++) {
    for (let x = 0; x < w; x++) {
      tiles.push({
        x,
        z,
        elevation: 0,
        type: 'floor',
        cover: 'none',
        propType: 'none',
      });
    }
  }

  if (params.boardStyle === 'zone_mortalis') {
    generateZoneMortalis(tiles, w, d, params.missionId, rng);
    applyZoneMortalisArchetype(tiles, w, d, layoutArchetype);
  } else {
    generateSectorMechanicus(tiles, w, d, params.missionId, layoutArchetype, rng);
  }

  // Eliminate any remaining open 3x3 kill zones across the board
  eliminateOpenKillZones(tiles, w, d, params.boardStyle, rng);

  // Enforce authentic Necromunda fire-lane sightlines across rows, columns & diagonals
  enforceShortSightlines(tiles, w, d, params.boardStyle, rng);

  // Every stair leads somewhere, no floor is sealed off, and each side gets several ways across
  repairVerticalAccess(tiles, w, d);
  openSealedPockets(tiles, w, d);
  openFlankRoutes(tiles, w, d, maxSightTiles(params.boardStyle, w), rng);
  // Breaches can open new fire lanes; close those again, but never at the cost of a route
  const routeGoal = countSeparateRoutes(tiles, w, d, targetRouteCount(w));
  const staysPlayable = () =>
    isFullyConnected(tiles, w, d) && countSeparateRoutes(tiles, w, d, routeGoal) >= routeGoal;
  enforceShortSightlines(tiles, w, d, params.boardStyle, rng, staysPlayable);
  repairVerticalAccess(tiles, w, d);
  openSealedPockets(tiles, w, d);

  // Place Book Mission objectives on valid reachable tiles first so transit lanes protect them
  placeMissionObjectives(tiles, w, d, params.missionId, rng);

  // Anchor the sector's signature Hero Centerpiece Landmark near board center
  const landmark = placeHeroLandmark(tiles, w, d, biomeId, layoutArchetype, staysPlayable);

  // Build protected BFS walkable transit corridor mask (deployment lanes, doorways, stairs, objectives)
  const laneMask = buildWalkableLaneMask(tiles, w, d);

  // Scatter tactical half-cover sparingly along walls & pockets without blocking primary walkable paths
  scatterHalfCover(tiles, w, d, params.boardStyle, laneMask, rng);

  // Place interactive 3D Promethium Fuel Barrels & Fragile Catwalks
  placeBoardHazards(tiles, w, d, laneMask, rng);

  // Compute real sightline & structure metrics
  const { maxRun } = measureMaxSightlineTiles(tiles, w, d);
  const wallCount = tiles.filter((t) => isLosBlocker(t)).length;
  const stairCount = tiles.filter((t) => t.hasStairs || t.hasLadder).length;
  const styleLabel = params.boardStyle === 'zone_mortalis' ? 'Zone Mortalis' : 'Sector Mechanicus';

  return {
    id: `proc_${params.missionId}_${params.boardStyle}_${biomeId}_${layoutArchetype}_${boardSize}_${seed}`,
    name: params.sectorName || `${biome.name} — ${mission.name}`,
    subtitle: `${biome.name} · ${layoutSpec.shortName} · ${styleLabel} · ${sizeSpec.shortLabel} · #${seed}`,
    boardStyle: params.boardStyle,
    boardSize,
    biomeId,
    layoutArchetype,
    landmark,
    missionId: params.missionId,
    seed,
    maxSightlineInches: maxRun * 2,
    wallCount,
    stairCount,
    width: w,
    depth: d,
    fogColor: biome.fogColor,
    keyLightColor: biome.keyLightColor,
    sumpColor: biome.sumpColor,
    accentColor: biome.accentColor,
    tiles,
  };
}
