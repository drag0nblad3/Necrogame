import { BOOK_MISSIONS } from '../data/missions';
import {
  ArenaBlueprint,
  ArenaTile,
  BoardStyle,
  CardinalDir,
  MissionId,
} from '../types/game';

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

const UNDERHIVE_THEMES = [
  { fogColor: 0x0e1217, keyLightColor: 0xffb366, sumpColor: 0x39ff14 }, // Acid Sump
  { fogColor: 0x0c1416, keyLightColor: 0xffc680, sumpColor: 0x00e5a0 }, // Chem Canal
  { fogColor: 0x111116, keyLightColor: 0xf5a65b, sumpColor: 0xff6b2b }, // Zone Conduit
  { fogColor: 0x16100d, keyLightColor: 0xff8c42, sumpColor: 0xff4d00 }, // Slag Forge
];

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

// Checks whether all walkable tiles remain connected (with stairs/ladders allowing elevation change)
function isBoardConnected(tiles: ArenaTile[], w: number, d: number): boolean {
  const walkable = tiles.filter((t) => isWalkable(t));
  if (walkable.length === 0) return false;

  // Start BFS from first walkable tile in southern deployment zone
  const start = walkable.find((t) => t.z >= d - 2) || walkable[0];
  const visited = new Set<string>([`${start.x},${start.z}`]);
  const queue: ArenaTile[] = [start];

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const [dx, dz] of dirs) {
      const nb = getAt(tiles, w, d, curr.x + dx, curr.z + dz);
      if (!nb || !isWalkable(nb)) continue;
      const key = `${nb.x},${nb.z}`;
      if (visited.has(key)) continue;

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

      visited.add(key);
      queue.push(nb);
    }
  }

  // Ensure both deployment zones and at least 92% of walkable floor are mutually reachable
  const northReachable = walkable.some((t) => t.z <= 1 && visited.has(`${t.x},${t.z}`));
  const southReachable = walkable.some((t) => t.z >= d - 2 && visited.has(`${t.x},${t.z}`));
  return northReachable && southReachable && visited.size >= Math.floor(walkable.length * 0.92);
}

// Compute maximum unobstructed sightline length in tiles across rows, columns, and diagonals
function measureMaxSightlineTiles(tiles: ArenaTile[], w: number, d: number): {
  maxRun: number;
  longestSegment: { x: number; z: number }[];
} {
  let maxRun = 0;
  let longestSegment: { x: number; z: number }[] = [];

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

  return { maxRun, longestSegment };
}

function isProtectedDeployment(x: number, z: number, w: number, d: number, missionId: MissionId): boolean {
  if (missionId === 'ambush') {
    // Protect center convoy lane slightly & outer entry edges
    if (x >= 4 && x <= 7 && z >= 4 && z <= 7) return true;
  }
  // Keep outer deployment edge strip clear enough for 6 fighters to deploy
  if (z === 0 || z === d - 1) return x >= 2 && x <= w - 3;
  return false;
}

// Sightline Breaker Pass: guarantees open sightlines rarely exceed ~16"-18" (8-9 tiles) and almost never hit 24"+ (12 tiles)
function enforceShortSightlines(
  tiles: ArenaTile[],
  w: number,
  d: number,
  boardStyle: BoardStyle,
  missionId: MissionId,
  rng: () => number
) {
  const maxAllowedTiles = boardStyle === 'zone_mortalis' ? 6 : 8; // 12" in ZM, 16" in SM!
  const wallKinds: ArenaTile['propType'][] =
    boardStyle === 'zone_mortalis'
      ? ['bulkhead', 'bulkhead', 'pillar']
      : ['high_wall', 'bulkhead', 'container', 'pillar'];

  for (let attempt = 0; attempt < 36; attempt++) {
    const { maxRun, longestSegment } = measureMaxSightlineTiles(tiles, w, d);
    if (maxRun <= maxAllowedTiles || longestSegment.length < 4) break;

    // Pick candidate tiles near the middle third of the long sightline
    const midStart = Math.floor(longestSegment.length * 0.3);
    const midEnd = Math.ceil(longestSegment.length * 0.7);
    const candidates = longestSegment.slice(midStart, Math.max(midStart + 1, midEnd));
    let placed = false;

    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[(i + Math.floor(rng() * candidates.length)) % candidates.length];
      const tile = getAt(tiles, w, d, c.x, c.z);
      if (
        !tile ||
        tile.type !== 'floor' ||
        tile.elevation > 0 ||
        tile.hasStairs ||
        tile.hasLadder ||
        tile.objective ||
        isProtectedDeployment(c.x, c.z, w, d, missionId)
      ) {
        continue;
      }

      const prev = { ...tile };
      tile.type = 'blocked';
      tile.cover = 'full';
      tile.propType = wallKinds[Math.floor(rng() * wallKinds.length)];

      if (isBoardConnected(tiles, w, d)) {
        placed = true;
        break;
      } else {
        Object.assign(tile, prev);
      }
    }

    if (!placed) break;
  }
}

// --- ZONE MORTALIS PROCEDURAL GENERATOR ---
// Classic Necromunda Underhive: tight single-level bulkhead corridors, rooms, blast doorways, pillars & short sightlines!
function generateZoneMortalis(
  tiles: ArenaTile[],
  w: number,
  d: number,
  missionId: MissionId,
  rng: () => number
) {
  // 1. Build a classic Zone Mortalis 3x3 modular bulkhead room grid (walls at x=3,8 and z=3,8 + randomized inner partitions)
  const wallLinesX = [3, 8];
  const wallLinesZ = [3, 8];

  for (let z = 1; z < d - 1; z++) {
    for (let x = 1; x < w - 1; x++) {
      const onGridX = wallLinesX.includes(x);
      const onGridZ = wallLinesZ.includes(z);
      if (onGridX || onGridZ) {
        const t = tiles[idxOf(x, z, w)];
        t.type = 'blocked';
        t.cover = 'full';
        t.propType = onGridX && onGridZ ? 'pillar' : 'bulkhead';
      }
    }
  }

  // 2. Carve staggered Blast Doorways & Corridors through every bulkhead wall segment (staggered so doors don't line up!)
  const carveDoor = (x: number, z: number, forceOpen = false) => {
    const t = getAt(tiles, w, d, x, z);
    if (!t) return;
    t.type = 'floor';
    t.cover = forceOpen ? 'none' : 'half';
    t.propType = forceOpen ? 'none' : 'doorway';
  };

  // Horizontal wall segments at z = 3 and z = 8
  const hSegs = [
    [1, 2],
    [4, 7],
    [9, 10],
  ];
  wallLinesZ.forEach((wz, rowIdx) => {
    hSegs.forEach(([minX, maxX], segIdx) => {
      const offset = Math.floor(rng() * (maxX - minX + 1));
      const dx = minX + ((offset + rowIdx + segIdx) % (maxX - minX + 1));
      carveDoor(dx, wz, false);
      // Optionally widen central room entry on Looters / Ambush
      if (segIdx === 1 && (missionId === 'looters' || missionId === 'ambush') && dx + 1 <= maxX) {
        carveDoor(dx + 1, wz, true);
      }
    });
  });

  // Vertical wall segments at x = 3 and x = 8
  const vSegs = [
    [1, 2],
    [4, 7],
    [9, 10],
  ];
  wallLinesX.forEach((wx, colIdx) => {
    vSegs.forEach(([minZ, maxZ], segIdx) => {
      const offset = Math.floor(rng() * (maxZ - minZ + 1));
      const dz = minZ + ((offset + colIdx + segIdx) % (maxZ - minZ + 1));
      carveDoor(wx, dz, false);
    });
  });

  // 3. Add interior staggered room dividers inside the central 4..7 chamber so you can't shoot straight through it
  const centerWallCount = missionId === 'tunnel_skirmish' || missionId === 'sabotage' ? 5 : 3;
  let placedInner = 0;
  for (let tries = 0; tries < 24 && placedInner < centerWallCount; tries++) {
    const rx = 4 + Math.floor(rng() * 4);
    const rz = 4 + Math.floor(rng() * 4);
    const t = tiles[idxOf(rx, rz, w)];
    if (t.type !== 'floor' || t.propType !== 'none') continue;
    const prev = { ...t };
    t.type = 'blocked';
    t.cover = 'full';
    t.propType = rng() < 0.65 ? 'bulkhead' : 'pillar';
    if (isBoardConnected(tiles, w, d)) {
      placedInner++;
    } else {
      Object.assign(t, prev);
    }
  }

  // 4. Add a couple of small sump vats / hazard pits tucked in side rooms
  const sideSumpSpots = [
    [1, 5],
    [10, 6],
    [2, 6],
    [9, 5],
  ];
  sideSumpSpots.forEach(([sx, sz]) => {
    if (rng() < 0.45) {
      const t = tiles[idxOf(sx, sz, w)];
      if (t.type === 'floor' && t.propType === 'none') {
        const prev = { ...t };
        t.type = 'sump';
        t.propType = 'vat';
        if (!isBoardConnected(tiles, w, d)) Object.assign(t, prev);
      }
    }
  });

  // 5. Sprinkle tight Zone Mortalis cover (crates, barricades, pipe manifolds) in alleys & rooms
  const coverKinds: ArenaTile['propType'][] = ['barricade', 'crate', 'pipe'];
  let coverPlaced = 0;
  for (let tries = 0; tries < 60 && coverPlaced < 16; tries++) {
    const cx = 1 + Math.floor(rng() * (w - 2));
    const cz = 1 + Math.floor(rng() * (d - 2));
    const t = tiles[idxOf(cx, cz, w)];
    if (t.type !== 'floor' || t.propType !== 'none' || t.cover !== 'none') continue;
    t.cover = 'half';
    t.propType = coverKinds[Math.floor(rng() * coverKinds.length)];
    coverPlaced++;
  }
}

// --- SECTOR MECHANICUS PROCEDURAL GENERATOR ---
// Vertical multi-level Underhive: LOTS of tall LOS-blocking walls, shipping containers, multi-level platforms, real 3D STAIRS, & ladders!
function generateSectorMechanicus(
  tiles: ArenaTile[],
  w: number,
  d: number,
  missionId: MissionId,
  rng: () => number
) {
  // 1. Place 2-3 elevated multi-level Sector Mechanicus gantry clusters based on the book mission
  const placePlatform = (x0: number, z0: number, pw: number, pd: number, elev: number) => {
    for (let z = z0; z < z0 + pd; z++) {
      for (let x = x0; x < x0 + pw; x++) {
        const t = getAt(tiles, w, d, x, z);
        if (t && z >= 1 && z <= d - 2 && x >= 1 && x <= w - 2) {
          t.elevation = elev;
          t.type = elev >= 2 ? 'tower' : 'gantry';
        }
      }
    }
  };

  if (missionId === 'looters' || missionId === 'sabotage') {
    // Central fortified two-tier industrial compound
    placePlatform(4, 4, 4, 4, 1);
    placePlatform(5, 5, 2, 2, 2);
  } else if (missionId === 'ambush') {
    // Twin overhanging flank catwalks overlooking the central convoy alley
    placePlatform(1, 3, 2, 6, 1);
    placePlatform(9, 3, 2, 6, 1);
    placePlatform(1, 5, 2, 2, 2);
    placePlatform(9, 5, 2, 2, 2);
  } else {
    // Stand-Off / Sneak Attack: procedural asymmetric multi-level gantries + bridge
    const offset = rng() < 0.5 ? 0 : 1;
    placePlatform(2 + offset, 4, 3, 4, 1);
    placePlatform(7 - offset, 4, 3, 4, 1);
    // Connecting raised catwalk bridge
    const bridgeZ = rng() < 0.5 ? 5 : 6;
    placePlatform(4, bridgeZ, 4, 1, 1);
    // Raised Level 2 Overwatch Bastion on one flank
    const towerX = rng() < 0.5 ? 3 : 8;
    placePlatform(towerX, 5, 1, 2, 2);
  }

  // 2. Attach real 3D STAIRCASES (and occasional ladders) to every elevated platform so fighters stride cleanly up & down!
  const dirs: { dx: number; dz: number; dir: CardinalDir }[] = [
    { dx: 0, dz: -1, dir: 'n' },
    { dx: 0, dz: 1, dir: 's' },
    { dx: 1, dz: 0, dir: 'e' },
    { dx: -1, dz: 0, dir: 'w' },
  ];

  // Attach stairs from Level 0 -> Level 1
  const l1StairCandidates: { tile: ArenaTile; dir: CardinalDir }[] = [];
  for (let z = 1; z < d - 1; z++) {
    for (let x = 1; x < w - 1; x++) {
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

  // Pick well-spaced staircases around the gantries (5-7 staircases!)
  const placedStairs: ArenaTile[] = [];
  const shuffledL1 = [...l1StairCandidates].sort(() => rng() - 0.5);
  for (const cand of shuffledL1) {
    if (placedStairs.length >= 6) break;
    const tooClose = placedStairs.some(
      (s) => Math.abs(s.x - cand.tile.x) + Math.abs(s.z - cand.tile.z) < 3
    );
    if (tooClose) continue;
    cand.tile.hasStairs = true;
    cand.tile.stairDir = cand.dir;
    placedStairs.push(cand.tile);
  }

  // Attach stairs / ladders from Level 1 -> Level 2 towers
  for (let z = 1; z < d - 1; z++) {
    for (let x = 1; x < w - 1; x++) {
      const t = tiles[idxOf(x, z, w)];
      if (t.elevation !== 1) continue;
      for (const { dx, dz, dir } of dirs) {
        const nb = getAt(tiles, w, d, x + dx, z + dz);
        if (nb && nb.elevation === 2) {
          // Ensure tower has at least one stair or ladder onto it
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

  // Add 2 extra shortcut ladders on gantry flanks
  let laddersAdded = 0;
  for (const cand of shuffledL1) {
    if (laddersAdded >= 2) break;
    if (cand.tile.hasStairs || cand.tile.hasLadder) continue;
    cand.tile.hasLadder = true;
    laddersAdded++;
  }

  // 3. Build DENSE Line-of-Sight Blocking Walls, High Walls, Shipping Containers & Pillars!
  // Place contiguous 2-3 tile wall segments on ground level AND high walls to break cross-map sightlines
  const wallStructures: ArenaTile['propType'][] = ['high_wall', 'bulkhead', 'container', 'pillar'];
  let wallsPlaced = 0;
  const targetWalls = missionId === 'sneak_attack' ? 24 : 20;

  for (let tries = 0; tries < 95 && wallsPlaced < targetWalls; tries++) {
    const wx = 1 + Math.floor(rng() * (w - 2));
    const wz = 1 + Math.floor(rng() * (d - 2));
    const t = tiles[idxOf(wx, wz, w)];
    if (
      t.type !== 'floor' ||
      t.elevation > 0 ||
      t.hasStairs ||
      t.hasLadder ||
      isProtectedDeployment(wx, wz, w, d, missionId)
    ) {
      continue;
    }

    // Try placing a 2-tile wall segment (feels like real tabletop terrain walls!)
    const horiz = rng() < 0.5;
    const wallKind = wallStructures[Math.floor(rng() * wallStructures.length)];
    const segCoords = [
      [wx, wz],
      horiz ? [wx + 1, wz] : [wx, wz + 1],
    ];

    const backups: { tile: ArenaTile; prev: ArenaTile }[] = [];
    for (const [sx, sz] of segCoords) {
      const st = getAt(tiles, w, d, sx, sz);
      if (
        st &&
        st.type === 'floor' &&
        st.elevation === 0 &&
        !st.hasStairs &&
        !st.hasLadder &&
        !isProtectedDeployment(sx, sz, w, d, missionId)
      ) {
        backups.push({ tile: st, prev: { ...st } });
        st.type = 'blocked';
        st.cover = 'full';
        st.propType = wallKind;
      }
    }

    if (backups.length > 0 && isBoardConnected(tiles, w, d)) {
      wallsPlaced += backups.length;
    } else {
      backups.forEach(({ tile, prev }) => Object.assign(tile, prev));
    }
  }

  // 4. Add a couple of bubbling toxic Sump Vats off the main walkways
  let sumpsPlaced = 0;
  for (let tries = 0; tries < 25 && sumpsPlaced < 3; tries++) {
    const sx = 1 + Math.floor(rng() * (w - 2));
    const sz = 2 + Math.floor(rng() * (d - 4));
    const t = tiles[idxOf(sx, sz, w)];
    if (t.type !== 'floor' || t.elevation > 0 || t.hasStairs || t.hasLadder) continue;
    const prev = { ...t };
    t.type = 'sump';
    t.propType = 'vat';
    if (isBoardConnected(tiles, w, d)) {
      sumpsPlaced++;
    } else {
      Object.assign(t, prev);
    }
  }

  // 5. Dense Half-Cover Scatter (barricades, crates, pipes) on both ground AND elevated gantries!
  const coverKinds: ArenaTile['propType'][] = ['barricade', 'crate', 'pipe'];
  let coverCount = 0;
  for (let tries = 0; tries < 80 && coverCount < 18; tries++) {
    const cx = 1 + Math.floor(rng() * (w - 2));
    const cz = 1 + Math.floor(rng() * (d - 2));
    const t = tiles[idxOf(cx, cz, w)];
    if (!isWalkable(t) || t.hasStairs || t.hasLadder || t.cover !== 'none') continue;
    t.cover = 'half';
    t.propType = coverKinds[Math.floor(rng() * coverKinds.length)];
    coverCount++;
  }
}

// --- PLACE MISSION OBJECTIVES ---
function placeMissionObjectives(
  tiles: ArenaTile[],
  w: number,
  d: number,
  missionId: MissionId,
  rng: () => number
) {
  const mission = BOOK_MISSIONS[missionId];
  const candidates = tiles.filter((t) => {
    if (!isWalkable(t) || t.hasStairs || t.hasLadder) return false;
    if (missionId === 'looters' || missionId === 'sabotage') {
      return t.x >= 3 && t.x <= 8 && t.z >= 3 && t.z <= 8;
    }
    if (missionId === 'sneak_attack') {
      return t.z >= 1 && t.z <= 5;
    }
    return t.z >= 3 && t.z <= d - 4;
  });

  const shuffled = [...candidates].sort(() => rng() - 0.5);
  const placed: ArenaTile[] = [];

  for (const cand of shuffled) {
    if (placed.length >= mission.objectiveCount) break;
    const tooClose = placed.some(
      (o) => Math.abs(o.x - cand.x) + Math.abs(o.z - cand.z) < 3
    );
    if (tooClose) continue;
    cand.objective = true;
    placed.push(cand);
  }
}

// --- PLACE 3D INTERACTIVE BOARD HAZARDS (Promethium Barrels & Fragile Catwalks) ---
function placeBoardHazards(
  tiles: ArenaTile[],
  w: number,
  d: number,
  missionId: MissionId,
  rng: () => number
) {
  // 1. Place 3 Explosive Promethium Fuel Barrels on mid-board walkable ground tiles
  const barrelCands = tiles.filter(
    (t) =>
      t.type === 'floor' &&
      t.elevation === 0 &&
      t.cover === 'none' &&
      !t.objective &&
      !t.hasStairs &&
      !t.hasLadder &&
      !isProtectedDeployment(t.x, t.z, w, d, missionId) &&
      t.x >= 2 &&
      t.x <= w - 3 &&
      t.z >= 2 &&
      t.z <= d - 3
  );
  const shuffledBarrels = [...barrelCands].sort(() => rng() - 0.5);
  const placedBarrels: ArenaTile[] = [];
  for (const cand of shuffledBarrels) {
    if (placedBarrels.length >= 3) break;
    if (placedBarrels.some((b) => Math.abs(b.x - cand.x) + Math.abs(b.z - cand.z) < 4)) continue;
    cand.propType = 'fuel_barrel';
    cand.cover = 'half';
    placedBarrels.push(cand);
  }

  // 2. Mark 2-3 elevated gantry tiles as Fragile Rusted Catwalks
  const gantryCands = tiles.filter(
    (t) =>
      t.type === 'gantry' &&
      t.elevation >= 1 &&
      !t.objective &&
      !t.hasStairs &&
      !t.hasLadder &&
      !isProtectedDeployment(t.x, t.z, w, d, missionId)
  );
  const shuffledGantries = [...gantryCands].sort(() => rng() - 0.5);
  let fragileCount = 0;
  for (const g of shuffledGantries) {
    if (fragileCount >= 3) break;
    g.fragile = true;
    fragileCount++;
  }
}

export function generateProceduralArena(params: {
  missionId: MissionId;
  boardStyle: BoardStyle;
  seed?: number;
  sectorName?: string;
}): ArenaBlueprint {
  const w = 12;
  const d = 12;
  const seed = params.seed ?? Math.floor(Math.random() * 899999 + 100000);
  const rng = createRng(seed);
  const mission = BOOK_MISSIONS[params.missionId];
  const theme = UNDERHIVE_THEMES[seed % UNDERHIVE_THEMES.length];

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
  } else {
    generateSectorMechanicus(tiles, w, d, params.missionId, rng);
  }

  // Enforce short Underhive sightlines (< 24", targeting <= 16"-18")
  enforceShortSightlines(tiles, w, d, params.boardStyle, params.missionId, rng);

  // Place Book Mission objectives on valid reachable tiles
  placeMissionObjectives(tiles, w, d, params.missionId, rng);

  // Place interactive 3D Promethium Fuel Barrels & Fragile Catwalks
  placeBoardHazards(tiles, w, d, params.missionId, rng);

  // Compute real sightline & structure metrics
  const { maxRun } = measureMaxSightlineTiles(tiles, w, d);
  const wallCount = tiles.filter((t) => isLosBlocker(t)).length;
  const stairCount = tiles.filter((t) => t.hasStairs || t.hasLadder).length;
  const styleLabel = params.boardStyle === 'zone_mortalis' ? 'Zone Mortalis' : 'Sector Mechanicus';

  return {
    id: `proc_${params.missionId}_${params.boardStyle}_${seed}`,
    name: params.sectorName || `${mission.name} — ${styleLabel}`,
    subtitle: `${mission.bookRef} · ${styleLabel} · Seed #${seed}`,
    boardStyle: params.boardStyle,
    missionId: params.missionId,
    seed,
    maxSightlineInches: maxRun * 2,
    wallCount,
    stairCount,
    width: w,
    depth: d,
    fogColor: theme.fogColor,
    keyLightColor: theme.keyLightColor,
    sumpColor: theme.sumpColor,
    tiles,
  };
}
