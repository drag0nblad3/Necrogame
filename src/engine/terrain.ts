import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getBiomeProfile } from '../data/biomes';
import { ArenaBlueprint, ArenaLandmark, ArenaTile, SectorBiomeId } from '../types/game';
import { createDecayKit, WallSide } from './terrainDecay';
import { createGrimeLayer, DecalId, tileRng } from './terrainGrime';
import { ProceduralTextureSet } from './textures';

export const TILE_SIZE = 2.0;
export const ELEVATION_STEP = 1.65;
export const MOVE_GRID_STEP = 0.25;

export function snapQuarterCoord(v: number): number {
  return Math.round(v * 4) / 4;
}

export function tileToWorld(
  x: number,
  z: number,
  elevation: number,
  arena: ArenaBlueprint,
  out = new THREE.Vector3()
): THREE.Vector3 {
  const halfW = (arena.width - 1) * TILE_SIZE * 0.5;
  const halfD = (arena.depth - 1) * TILE_SIZE * 0.5;
  return out.set(x * TILE_SIZE - halfW, elevation * ELEVATION_STEP, z * TILE_SIZE - halfD);
}

export function worldToTileCoord(
  worldX: number,
  worldZ: number,
  arena: ArenaBlueprint
): { x: number; z: number } {
  const halfW = (arena.width - 1) * TILE_SIZE * 0.5;
  const halfD = (arena.depth - 1) * TILE_SIZE * 0.5;
  return {
    x: (worldX + halfW) / TILE_SIZE,
    z: (worldZ + halfD) / TILE_SIZE,
  };
}

export interface SteamPuff {
  mesh: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  speed: number;
}

export interface DoorRig {
  slab: THREE.Group;
  lampMat: THREE.MeshStandardMaterial;
  closedY: number;
  openY: number;
  targetClosed: boolean;
}

export interface GeneratorRig {
  group: THREE.Group;
  coreMat: THREE.MeshStandardMaterial;
  ringMesh: THREE.Mesh;
}

export interface TerrainBuildResult {
  terrainGroup: THREE.Group;
  tileProxies: THREE.Mesh[];
  inspectProxies: THREE.Mesh[];
  highlightMeshes: Map<string, THREE.Mesh>;
  highlightTexture: THREE.Texture;
  highlightFarTexture: THREE.Texture;
  sumpMeshes: THREE.Mesh[];
  objectiveBeacons: THREE.Mesh[];
  objectiveMeshes: Map<string, THREE.Object3D>;
  doorMeshes: Map<string, DoorRig>;
  barrelMeshes: Map<string, THREE.Object3D>;
  fragileTileMeshes: Map<string, THREE.Object3D>;
  generatorRig?: GeneratorRig;
  spinningFans: THREE.Object3D[];
  steamPuffs: SteamPuff[];
  beaconLights: THREE.Mesh[];
  dispose: () => void;
}

// What ends up on the walls of each sector (repeats make an entry more likely)
const WALL_DECALS: Record<SectorBiomeId, DecalId[]> = {
  slag_foundry: ['scorch', 'scorch', 'rustRun', 'rustRun', 'tagSkull', 'bullets', 'cracks', 'stencil', 'oilRun', 'tally'],
  sump_docks: ['slimeRun', 'slimeRun', 'rustRun', 'rustRun', 'stencil', 'tagTeeth', 'bullets', 'handprint', 'oilRun', 'bloodRun'],
  underhive_bazaar: ['poster', 'poster', 'posterTorn', 'posterTorn', 'tagEye', 'tagSkull', 'tagTeeth', 'bullets', 'blood', 'rustRun'],
  fungal_warren: ['slimeRun', 'slimeRun', 'slimeRun', 'cracks', 'cracks', 'tally', 'handprint', 'bloodRun', 'tagSkull', 'rustRun'],
  promethium_refinery: ['oilRun', 'oilRun', 'rustRun', 'rustRun', 'scorch', 'stencil', 'tagEye', 'bullets', 'poster', 'blood'],
  archeotech_vault: ['cracks', 'cracks', 'rustRun', 'tally', 'bullets', 'handprint', 'stencil', 'bloodRun', 'scorch', 'posterTorn'],
};

const REFUSE: Record<SectorBiomeId, ('ossuary' | 'shrine' | 'shroud' | 'scrap')[]> = {
  slag_foundry: ['scrap', 'scrap', 'scrap', 'ossuary', 'shroud'],
  sump_docks: ['scrap', 'scrap', 'shroud', 'ossuary'],
  underhive_bazaar: ['shrine', 'shroud', 'scrap', 'scrap'],
  fungal_warren: ['ossuary', 'ossuary', 'shroud', 'scrap'],
  promethium_refinery: ['scrap', 'scrap', 'shroud', 'ossuary'],
  archeotech_vault: ['shrine', 'shrine', 'ossuary', 'scrap'],
};

/** Tile highlight: a solid frame over a light fill, or a dashed outline for a second Move. */
function paintHighlight(dashed: boolean): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = `rgba(255,255,255,${dashed ? 0.06 : 0.24})`;
  ctx.fillRect(4, 4, 120, 120);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = dashed ? 6 : 9;
  if (dashed) {
    ctx.setLineDash([13, 14.5]);
    ctx.lineDashOffset = 6.5;
  }
  ctx.strokeRect(9, 9, 110, 110);
  return canvas;
}

/** Two stacked chevrons pointing up (+Y). */
function makeClimbChevron(): THREE.BufferGeometry {
  const shapes = [-0.2, 0.08].map((y) => {
    const s = new THREE.Shape();
    s.moveTo(-0.34, y - 0.1);
    s.lineTo(0, y + 0.16);
    s.lineTo(0.34, y - 0.1);
    s.lineTo(0.34, y + 0.04);
    s.lineTo(0, y + 0.3);
    s.lineTo(-0.34, y + 0.04);
    s.closePath();
    return s;
  });
  return new THREE.ShapeGeometry(shapes);
}

export function buildArenaTerrain(
  arena: ArenaBlueprint,
  textures: ProceduralTextureSet
): TerrainBuildResult {
  const terrainGroup = new THREE.Group();
  const tileProxies: THREE.Mesh[] = [];
  const inspectProxies: THREE.Mesh[] = [];
  const highlightMeshes = new Map<string, THREE.Mesh>();
  const sumpMeshes: THREE.Mesh[] = [];
  const objectiveBeacons: THREE.Mesh[] = [];
  const objectiveMeshes = new Map<string, THREE.Object3D>();
  const doorMeshes = new Map<string, DoorRig>();
  const barrelMeshes = new Map<string, THREE.Object3D>();
  const fragileTileMeshes = new Map<string, THREE.Object3D>();
  let generatorRig: GeneratorRig | undefined;
  const spinningFans: THREE.Object3D[] = [];
  const steamPuffs: SteamPuff[] = [];
  const beaconLights: THREE.Mesh[] = [];
  const disposables: { dispose(): void }[] = [];

  const track = <T extends { dispose(): void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const biome = getBiomeProfile(arena.biomeId);
  const boardW = arena.width * TILE_SIZE;
  const boardD = arena.depth * TILE_SIZE;
  const grime = createGrimeLayer(arena, boardW, boardD);

  // --- SHARED PBR MATERIALS (BIOME-TINTED PROCEDURAL ALBEDO + BUMP MAPS) ---
  const floorMat = track(
    new THREE.MeshStandardMaterial({
      color: biome.floorTint,
      map: textures.floorAlbedo,
      bumpMap: textures.floorBump,
      bumpScale: 0.045,
      roughness: 0.78,
      metalness: 0.36,
    })
  );
  const gantryMat = track(
    new THREE.MeshStandardMaterial({
      color: biome.gantryTint,
      map: textures.gantryAlbedo,
      bumpMap: textures.gantryBump,
      bumpScale: 0.04,
      roughness: 0.54,
      metalness: 0.68,
    })
  );
  const bulkheadMat = track(
    new THREE.MeshStandardMaterial({
      color: biome.bulkheadTint,
      map: textures.bulkheadAlbedo,
      bumpMap: textures.bulkheadBump,
      bumpScale: 0.05,
      roughness: 0.72,
      metalness: 0.44,
    })
  );
  const biomeGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: biome.accentColor,
      emissive: biome.accentColor,
      emissiveIntensity: 1.45,
      roughness: 0.24,
      metalness: 0.28,
    })
  );
  const fungalCapMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.25,
      roughness: 0.36,
      metalness: 0.08,
    })
  );
  const fungalStemMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2b3640,
      roughness: 0.88,
      metalness: 0.05,
    })
  );
  const bazaarTarpMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x6b3520,
      map: textures.fabricAlbedo,
      bumpMap: textures.fabricBump,
      bumpScale: 0.055,
      roughness: 0.9,
      metalness: 0.04,
    })
  );
  const vaultBrassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xb48a3e,
      map: textures.metalAlbedo,
      bumpMap: textures.metalBump,
      bumpScale: 0.028,
      roughness: 0.38,
      metalness: 0.84,
    })
  );
  const steelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x4b4b48,
      map: textures.metalAlbedo,
      bumpMap: textures.metalBump,
      bumpScale: 0.028,
      roughness: 0.46,
      metalness: 0.78,
    })
  );
  const darkIronMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2b2a29,
      map: textures.metalAlbedo,
      bumpMap: textures.metalBump,
      bumpScale: 0.032,
      roughness: 0.62,
      metalness: 0.65,
    })
  );
  const rustMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.pipeAlbedo,
      bumpMap: textures.pipeBump,
      bumpScale: 0.04,
      color: 0x9c6240,
      roughness: 0.84,
      metalness: 0.34,
    })
  );
  const copperMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x6a4630,
      map: textures.metalAlbedo,
      bumpMap: textures.metalBump,
      bumpScale: 0.025,
      roughness: 0.48,
      metalness: 0.76,
    })
  );
  const hazardMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.hazardAlbedo,
      bumpMap: textures.hazardBump,
      bumpScale: 0.03,
      roughness: 0.64,
      metalness: 0.25,
    })
  );
  const signMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.signageAlbedo,
      roughness: 0.68,
      metalness: 0.25,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const crateMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x52614c,
      map: textures.crateAlbedo,
      bumpMap: textures.crateBump,
      bumpScale: 0.045,
      roughness: 0.74,
      metalness: 0.22,
    })
  );
  const drumMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x963a2a,
      map: textures.metalAlbedo,
      bumpMap: textures.metalBump,
      bumpScale: 0.03,
      roughness: 0.6,
      metalness: 0.45,
    })
  );
  const fuelRedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      map: textures.metalAlbedo,
      bumpMap: textures.metalBump,
      bumpScale: 0.03,
      emissive: 0x450a0a,
      emissiveIntensity: 0.45,
      roughness: 0.42,
      metalness: 0.52,
    })
  );
  const containerMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.bulkheadAlbedo,
      bumpMap: textures.bulkheadBump,
      bumpScale: 0.048,
      color: 0x6a5342,
      roughness: 0.74,
      metalness: 0.42,
    })
  );
  const tarpMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x6b6550,
      map: textures.fabricAlbedo,
      bumpMap: textures.fabricBump,
      bumpScale: 0.055,
      roughness: 0.92,
      metalness: 0.04,
    })
  );
  const sandbagMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x857860,
      map: textures.fabricAlbedo,
      bumpMap: textures.fabricBump,
      bumpScale: 0.06,
      roughness: 0.94,
      metalness: 0.02,
    })
  );
  const gaugeDialMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe6dec8,
      emissive: 0x6b6248,
      emissiveIntensity: 0.35,
      roughness: 0.3,
      metalness: 0.15,
    })
  );
  const sumpMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.sumpAlbedo,
      emissive: 0xffffff,
      emissiveMap: textures.sumpAlbedo,
      emissiveIntensity: 0.75,
      roughness: 0.26,
      metalness: 0.12,
    })
  );
  const amberLampMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffb347,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.6,
      roughness: 0.2,
    })
  );
  const redLampMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x7f1d1d,
      emissive: 0xef4444,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    })
  );
  const greenLedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x22c55e,
      emissiveIntensity: 1.7,
      roughness: 0.2,
    })
  );
  const deadLampMat = track(new THREE.MeshStandardMaterial({ color: 0x2a211a, roughness: 0.45, metalness: 0.3 }));

  // Walkable plating stays a step lighter than wall tops, so routes read at a glance under the dirt
  floorMat.color.multiplyScalar(1.7);
  gantryMat.color.multiplyScalar(1.35);

  // Rust, soot and damp on every structural surface; decks also take this board's stain map
  grime.apply(floorMat, { deck: true });
  grime.apply(gantryMat, { deck: true, amount: 0.9 });
  [steelMat, copperMat, hazardMat, vaultBrassMat, signMat].forEach((m) => grime.apply(m));
  [bulkheadMat, containerMat, darkIronMat, rustMat].forEach((m) => grime.apply(m, { roof: true }));
  // Loose props stay a little cleaner so cover and explosive drums are easy to pick out
  [crateMat, tarpMat, bazaarTarpMat, sandbagMat, drumMat].forEach((m) => grime.apply(m, { amount: 0.4 }));
  grime.apply(fuelRedMat, { amount: 0.4 });

  const bannerMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x4c1812,
      map: textures.fabricAlbedo,
      roughness: 0.96,
      metalness: 0,
      side: THREE.DoubleSide,
    })
  );
  grime.apply(bannerMat);
  const concreteMat = track(new THREE.MeshStandardMaterial({ color: 0x6b665a, roughness: 0.95, metalness: 0, flatShading: true }));
  grime.apply(concreteMat, { amount: 0.6 });
  const boneMat = track(new THREE.MeshStandardMaterial({ color: 0x6f6247, roughness: 0.9, metalness: 0 }));
  grime.apply(boneMat, { amount: 0.8 });

  const decay = createDecayKit(track, {
    masonry: bulkheadMat,
    concrete: concreteMat,
    bone: boneMat,
    iron: darkIronMat,
    rust: rustMat,
    cloth: tarpMat,
    banner: bannerMat,
    flame: amberLampMat,
    decals: grime.decalTexture,
  });

  const steamMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x8fa3b0,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    })
  );

  // --- 1. DEEP UNDERHIVE CHASM, SUB-DECK SUMP RIVER & EXTENDED APRON ---
  const abyssSpan = Math.max(180, Math.max(boardW, boardD) * 4.5);

  const abyssPlane = new THREE.Mesh(
    track(new THREE.PlaneGeometry(abyssSpan, abyssSpan)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x090c10,
        roughness: 0.94,
        metalness: 0.18,
      })
    )
  );
  abyssPlane.rotation.x = -Math.PI / 2;
  abyssPlane.position.y = -2.2;
  abyssPlane.receiveShadow = true;
  terrainGroup.add(abyssPlane);

  // Glowing toxic sump drainage channels flanking the arena below deck level
  const canalGeo = track(new THREE.PlaneGeometry(Math.max(120, boardW * 3.5), 6.5));
  // Repeat the sludge along the channel instead of stretching one copy over its whole length
  const canalUv = canalGeo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < canalUv.count; i++) canalUv.setX(i, canalUv.getX(i) * 18);
  [-boardD * 0.5 - 4.4, boardD * 0.5 + 4.4].forEach((cz) => {
    const canal = new THREE.Mesh(canalGeo, sumpMat);
    canal.rotation.x = -Math.PI / 2;
    canal.position.set(0, -1.65, cz);
    terrainGroup.add(canal);
  });

  // Heavy cantilevered deck foundation & massive support piers descending into the sump
  const deckSlab = new THREE.Mesh(
    track(new THREE.BoxGeometry(boardW + 2.4, 0.52, boardD + 2.4)),
    darkIronMat
  );
  deckSlab.position.y = -0.34;
  deckSlab.receiveShadow = true;
  terrainGroup.add(deckSlab);

  // Non-overlapping deck perimeter hazard trims (Z-bars fit cleanly between X-bars to prevent corner z-fighting)
  const hazardTrimGeoX = track(new THREE.BoxGeometry(boardW + 2.56, 0.22, 0.16));
  const hazardTrimGeoZ = track(new THREE.BoxGeometry(0.16, 0.22, boardD + 2.24));
  [-boardD * 0.5 - 1.2, boardD * 0.5 + 1.2].forEach((zPos) => {
    const trim = new THREE.Mesh(hazardTrimGeoX, hazardMat);
    trim.position.set(0, -0.18, zPos);
    terrainGroup.add(trim);
  });
  [-boardW * 0.5 - 1.2, boardW * 0.5 + 1.2].forEach((xPos) => {
    const trim = new THREE.Mesh(hazardTrimGeoZ, hazardMat);
    trim.position.set(xPos, -0.18, 0);
    terrainGroup.add(trim);
  });

  // Under-deck structural piers descending into the chasm
  const pierGeo = track(new THREE.BoxGeometry(1.4, 3.0, 1.4));
  for (let px = -boardW * 0.45; px <= boardW * 0.45; px += boardW * 0.45) {
    for (let pz = -boardD * 0.45; pz <= boardD * 0.45; pz += boardD * 0.45) {
      const pier = new THREE.Mesh(pierGeo, steelMat);
      pier.position.set(px, -1.9, pz);
      terrainGroup.add(pier);
    }
  }

  // --- 2. SURROUNDING UNDERHIVE MEGASTRUCTURE (PERIMETER SILOS, BUTTRESSES, OVERHEAD PIPES, CRANE) ---
  // Helper: build a composite industrial promethium silo / boiler tower
  const buildSiloCluster = (cx: number, cz: number, height: number, hasFlameVent: boolean) => {
    const g = new THREE.Group();
    const tank = new THREE.Mesh(
      track(new THREE.CylinderGeometry(1.75, 1.85, height, 28)),
      rustMat
    );
    tank.position.y = height * 0.5 - 1.2;
    g.add(tank);

    // Flanged steel rib bands + bolted seam collars
    for (let y = 0.2; y < height - 1.5; y += 2.0) {
      const band = new THREE.Mesh(
        track(new THREE.TorusGeometry(1.86, 0.11, 8, 32)),
        darkIronMat
      );
      band.rotation.x = Math.PI / 2;
      band.position.y = y;
      g.add(band);
    }

    // Smooth domed pressure cap + crown ring
    const dome = new THREE.Mesh(
      track(new THREE.SphereGeometry(1.74, 28, 10, 0, Math.PI * 2, 0, Math.PI * 0.5)),
      steelMat
    );
    dome.position.y = height - 1.2;
    g.add(dome);

    const stack = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.45, 0.58, 3.2, 18)),
      darkIronMat
    );
    stack.position.set(0.65, height + 0.4, -0.35);
    g.add(stack);

    const stackCowl = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.48, 0.075, 6, 14)),
      copperMat
    );
    stackCowl.rotation.x = Math.PI / 2;
    stackCowl.position.set(0.65, height + 1.98, -0.35);
    g.add(stackCowl);

    // Glowing furnace viewport or warning beacon with protective cage
    const beacon = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.24, 0.24, 0.36, 12)),
      hasFlameVent ? amberLampMat : redLampMat
    );
    beacon.position.set(0, height + 0.65, 0);
    g.add(beacon);
    beaconLights.push(beacon);

    // Side pipe manifold + clamping flanges
    const sidePipe = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.24, 0.24, height * 0.85, 12)),
      copperMat
    );
    sidePipe.position.set(-1.95, height * 0.38, 0.3);
    g.add(sidePipe);

    for (let fy = 0.8; fy < height * 0.78; fy += 2.4) {
      const clamp = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.27, 0.045, 6, 14)),
        darkIronMat
      );
      clamp.rotation.x = Math.PI / 2;
      clamp.position.set(-1.95, fy, 0.3);
      g.add(clamp);
    }

    g.position.set(cx, 0, cz);
    terrainGroup.add(g);

    // Rising smooth steam puffs from chimney
    const puffGeo = track(new THREE.SphereGeometry(0.65, 12, 8));
    for (let s = 0; s < 3; s++) {
      const puff = new THREE.Mesh(puffGeo, steamMat);
      puff.position.set(cx + 0.65, height + 2.2 + s * 1.4, cz - 0.35);
      terrainGroup.add(puff);
      steamPuffs.push({
        mesh: puff,
        baseX: cx + 0.65,
        baseY: height + 1.8,
        baseZ: cz - 0.35,
        phase: s * 0.33 + Math.random() * 0.2,
        speed: 0.26 + Math.random() * 0.1,
      });
    }
  };

  // Place towering silos & refinery tanks around outer perimeter (never blocking board taps)
  buildSiloCluster(-boardW * 0.5 - 4.8, -boardD * 0.5 - 3.5, 11.5, true);
  buildSiloCluster(boardW * 0.5 + 4.8, -boardD * 0.5 - 3.8, 13.0, false);
  buildSiloCluster(-boardW * 0.5 - 5.2, boardD * 0.5 + 3.2, 9.5, false);
  buildSiloCluster(boardW * 0.5 + 5.0, boardD * 0.5 + 3.5, 10.5, true);

  // Far-North Underhive Overhead Gantry Crane & Massive Conduit Archway (frames the scene cinematically!)
  const northZ = -boardD * 0.5 - 2.6;
  const craneTowerGeo = track(new THREE.BoxGeometry(1.3, 12.5, 1.3));
  const craneBraceGeo = track(new THREE.BoxGeometry(0.14, 2.35, 0.14));
  const craneCollarGeo = track(new THREE.BoxGeometry(1.52, 0.26, 1.52));
  [-boardW * 0.46, boardW * 0.46].forEach((tx) => {
    const leg = new THREE.Mesh(craneTowerGeo, steelMat);
    leg.position.set(tx, 5.2, northZ);
    terrainGroup.add(leg);

    const footing = new THREE.Mesh(track(new THREE.BoxGeometry(2.2, 0.8, 2.2)), hazardMat);
    footing.position.set(tx, -0.1, northZ);
    terrainGroup.add(footing);

    // Reinforced bolted horizontal collars & diagonal truss X-bracing on tower faces
    for (let cy = 1.6; cy <= 9.2; cy += 2.5) {
      const collar = new THREE.Mesh(craneCollarGeo, darkIronMat);
      collar.position.set(tx, cy, northZ);
      terrainGroup.add(collar);

      const xBraceA = new THREE.Mesh(craneBraceGeo, darkIronMat);
      xBraceA.position.set(tx, cy + 1.25, northZ + 0.69);
      xBraceA.rotation.z = 0.52;
      const xBraceB = new THREE.Mesh(craneBraceGeo, darkIronMat);
      xBraceB.position.set(tx, cy + 1.25, northZ + 0.69);
      xBraceB.rotation.z = -0.52;
      terrainGroup.add(xBraceA, xBraceB);
    }

    // Sector sign bolted to crane tower
    const sign = new THREE.Mesh(track(new THREE.PlaneGeometry(1.8, 0.9)), signMat);
    sign.position.set(tx, 3.2, northZ + 0.72);
    terrainGroup.add(sign);
  });

  // Overhead horizontal yellow-and-black crane bridge girder + top catwalk rail & floodlights
  const craneSpan = new THREE.Mesh(
    track(new THREE.BoxGeometry(boardW + 2.4, 1.05, 1.1)),
    hazardMat
  );
  craneSpan.position.set(0, 10.6, northZ);
  terrainGroup.add(craneSpan);

  const craneCatwalkRail = new THREE.Mesh(
    track(new THREE.BoxGeometry(boardW + 2.0, 0.08, 0.08)),
    steelMat
  );
  craneCatwalkRail.position.set(0, 11.65, northZ + 0.52);
  terrainGroup.add(craneCatwalkRail);

  const craneRailPostGeo = track(new THREE.BoxGeometry(0.08, 0.55, 0.08));
  const floodHousingGeo = track(new THREE.BoxGeometry(0.54, 0.34, 0.36));
  const floodLensGeo = track(new THREE.BoxGeometry(0.42, 0.22, 0.06));
  for (let fx = -boardW * 0.4; fx <= boardW * 0.4; fx += boardW * 0.2) {
    const post = new THREE.Mesh(craneRailPostGeo, darkIronMat);
    post.position.set(fx, 11.38, northZ + 0.52);
    terrainGroup.add(post);

    if (Math.abs(fx) > 0.5) {
      const fBox = new THREE.Mesh(floodHousingGeo, darkIronMat);
      fBox.position.set(fx, 10.12, northZ + 0.68);
      fBox.rotation.x = 0.35;
      const fLens = new THREE.Mesh(floodLensGeo, amberLampMat);
      fLens.position.set(fx, 10.06, northZ + 0.85);
      fLens.rotation.x = 0.35;
      terrainGroup.add(fBox, fLens);
      beaconLights.push(fLens);
    }
  }

  // Suspended hoist trolley + pulley block + twin hanging cables + strapped cargo
  const trolley = new THREE.Mesh(track(new THREE.BoxGeometry(2.2, 0.75, 1.45)), darkIronMat);
  trolley.position.set(-2.5, 9.8, northZ);
  terrainGroup.add(trolley);

  const cableGeo = track(new THREE.CylinderGeometry(0.042, 0.042, 4.3, 8));
  [-0.22, 0.22].forEach((cx) => {
    const cable = new THREE.Mesh(cableGeo, steelMat);
    cable.position.set(-2.5 + cx, 7.35, northZ);
    terrainGroup.add(cable);
  });

  const pulleyBlock = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 0.36, 0.36)), hazardMat);
  pulleyBlock.position.set(-2.5, 5.55, northZ);
  const pulleyWheel = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.16, 0.18, 12)), copperMat);
  pulleyWheel.rotation.x = Math.PI / 2;
  pulleyWheel.position.set(-2.5, 5.55, northZ);
  terrainGroup.add(pulleyBlock, pulleyWheel);

  const hoistCargo = new THREE.Mesh(track(new THREE.BoxGeometry(1.6, 1.1, 1.2)), crateMat);
  hoistCargo.position.set(-2.5, 4.75, northZ);
  const cargoStrap = new THREE.Mesh(track(new THREE.BoxGeometry(1.66, 0.14, 1.26)), darkIronMat);
  cargoStrap.position.set(-2.5, 4.75, northZ);
  terrainGroup.add(hoistCargo, cargoStrap);

  // Overhead curved heavy pipe conduits using TubeGeometry along East & West flanks
  [-1, 1].forEach((side) => {
    const xFlank = side * (boardW * 0.5 + 2.8);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(xFlank, -0.5, -boardD * 0.45),
      new THREE.Vector3(xFlank, 4.8, -boardD * 0.28),
      new THREE.Vector3(xFlank, 5.2, boardD * 0.25),
      new THREE.Vector3(xFlank, -0.5, boardD * 0.45),
    ]);
    const bigPipe = new THREE.Mesh(
      track(new THREE.TubeGeometry(curve, 48, 0.48, 16, false)),
      rustMat
    );
    terrainGroup.add(bigPipe);

    // Parallel thin high-pressure copper conduit
    const curve2 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(xFlank + side * 0.7, -0.5, -boardD * 0.42),
      new THREE.Vector3(xFlank + side * 0.7, 3.9, -boardD * 0.22),
      new THREE.Vector3(xFlank + side * 0.7, 4.1, boardD * 0.22),
      new THREE.Vector3(xFlank + side * 0.7, -0.5, boardD * 0.42),
    ]);
    const smallPipe = new THREE.Mesh(
      track(new THREE.TubeGeometry(curve2, 40, 0.2, 10, false)),
      copperMat
    );
    terrainGroup.add(smallPipe);

    // Industrial Vent Fan housing embedded on flank wall
    const fanHousing = new THREE.Group();
    const frame = new THREE.Mesh(
      track(new THREE.TorusGeometry(1.35, 0.22, 8, 32)),
      darkIronMat
    );
    const fanHub = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.28, 0.34, 0.32, 12)),
      copperMat
    );
    fanHub.rotation.x = Math.PI / 2;
    fanHousing.add(frame, fanHub);

    const bladesPivot = new THREE.Group();
    const bladeGeo = track(new THREE.BoxGeometry(2.26, 0.3, 0.08));
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(bladeGeo, steelMat);
      blade.rotation.z = (b * Math.PI) / 4;
      blade.rotation.y = 0.22;
      bladesPivot.add(blade);
    }
    fanHousing.add(bladesPivot);
    spinningFans.push(bladesPivot);

    fanHousing.rotation.y = side * (Math.PI / 2);
    fanHousing.position.set(xFlank + side * 0.3, 1.9, 0);
    terrainGroup.add(fanHousing);
  });

  // Perimeter glowing sodium work-light bollards along board edges
  const bollardPoleGeo = track(new THREE.CylinderGeometry(0.08, 0.12, 2.4, 8));
  const bollardLampGeo = track(new THREE.BoxGeometry(0.32, 0.18, 0.22));
  [
    [-boardW * 0.5 - 0.85, -boardD * 0.25],
    [-boardW * 0.5 - 0.85, boardD * 0.25],
    [boardW * 0.5 + 0.85, -boardD * 0.25],
    [boardW * 0.5 + 0.85, boardD * 0.25],
    [-boardW * 0.25, -boardD * 0.5 - 0.85],
    [boardW * 0.25, -boardD * 0.5 - 0.85],
  ].forEach(([bx, bz]) => {
    const pole = new THREE.Mesh(bollardPoleGeo, darkIronMat);
    pole.position.set(bx, 1.1, bz);
    terrainGroup.add(pole);

    const lamp = new THREE.Mesh(bollardLampGeo, amberLampMat);
    lamp.position.set(bx, 2.32, bz);
    terrainGroup.add(lamp);
    beaconLights.push(lamp);
  });

  // Distant colossal Underhive megastructure pillars fading into fog
  const spireGeo = track(new THREE.BoxGeometry(1, 1, 1));
  const spireMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1a202b,
      map: textures.bulkheadAlbedo,
      bumpMap: textures.bulkheadBump,
      bumpScale: 0.05,
      emissive: 0xffa64d,
      emissiveMap: textures.hiveWindows,
      emissiveIntensity: 0.85,
      roughness: 0.88,
      metalness: 0.38,
    })
  );
  const halfW = boardW * 0.5;
  const halfD = boardD * 0.5;
  const bgPillars = [
    [-(halfW + 13), 11, -(halfD + 12), 6, 26, 6],
    [halfW + 13, 13, -(halfD + 13), 7, 30, 7],
    [-(halfW + 16), 9, halfD + 8, 6, 22, 6],
    [halfW + 15, 11, halfD + 9, 7, 25, 7],
    [0, 15, -(halfD + 18), Math.max(18, boardW * 0.72), 34, 5],
    [-(halfW + 18), 8, -2, 5, 20, Math.max(16, boardD * 0.65)],
    [halfW + 18, 8, 2, 5, 20, Math.max(16, boardD * 0.65)],
  ];
  bgPillars.forEach(([px, py, pz, sx, sy, sz]) => {
    const p = new THREE.Mesh(spireGeo, spireMat);
    p.position.set(px, py - 2.0, pz);
    p.scale.set(sx, sy, sz);
    terrainGroup.add(p);

    // Stepped gothic industrial buttress rib + top beacon strip on distant megastructures
    const rib = new THREE.Mesh(spireGeo, darkIronMat);
    rib.position.set(px, py * 0.72 - 2.0, pz);
    rib.scale.set(sx * 1.18, sy * 0.62, sz * 0.36);
    terrainGroup.add(rib);
  });

  // Zone Mortalis Claustrophobic Perimeter Bulkhead Rim (encloses the underground tunnel complex!)
  if (arena.boardStyle === 'zone_mortalis') {
    const zmWallX = track(new THREE.BoxGeometry(boardW + 1.2, 2.2, 0.55));
    const zmWallZ = track(new THREE.BoxGeometry(0.55, 2.2, boardD + 1.2));
    // North, East, West tunnel walls (leave South low so camera never gets clipped looking inward)
    const northWall = new THREE.Mesh(zmWallX, bulkheadMat);
    northWall.position.set(0, 1.0, -boardD * 0.5 - 0.55);
    terrainGroup.add(northWall);

    const westWall = new THREE.Mesh(zmWallZ, bulkheadMat);
    westWall.position.set(-boardW * 0.5 - 0.55, 1.0, 0);
    terrainGroup.add(westWall);

    const eastWall = new THREE.Mesh(zmWallZ, bulkheadMat);
    eastWall.position.set(boardW * 0.5 + 0.55, 1.0, 0);
    terrainGroup.add(eastWall);

    // Low South inspection parapet
    const southRim = new THREE.Mesh(
      track(new THREE.BoxGeometry(boardW + 1.2, 0.55, 0.45)),
      hazardMat
    );
    southRim.position.set(0, 0.2, boardD * 0.5 + 0.5);
    terrainGroup.add(southRim);
  }

  // --- 3. PLAYABLE 12x12 MULTI-LEVEL SECTOR TILES & ULTRA-DETAILED COMPOSITE PROPS ---
  const floorTileGeo = track(new THREE.BoxGeometry(TILE_SIZE - 0.03, 0.16, TILE_SIZE - 0.03));
  // Four plate designs share one texture sheet; each tile picks a design and a quarter turn
  const floorPlateGeos = Array.from({ length: 16 }, (_, n) => {
    const geo = track(floorTileGeo.clone());
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) {
      let u = uv.getX(i) - 0.5;
      let v = uv.getY(i) - 0.5;
      for (let turn = 0; turn < n >> 2; turn++) [u, v] = [-v, u];
      uv.setXY(i, ((n & 1) + 0.5 + u * 0.985) / 2, (((n >> 1) & 1) + 0.5 + v * 0.985) / 2);
    }
    return geo;
  });
  const gantryTileGeo = track(new THREE.BoxGeometry(TILE_SIZE - 0.02, 0.18, TILE_SIZE - 0.02));
  const strutGeo = track(new THREE.CylinderGeometry(0.08, 0.1, ELEVATION_STEP, 8));
  const crossBraceGeo = track(new THREE.BoxGeometry(0.05, ELEVATION_STEP * 1.32, 0.05));

  // Beveled helper for chamfered industrial crates, bulkheads, doorways & barricades (single-step bevels: anything finer is invisible at board scale)
  const makeBeveledBox = (w: number, h: number, d: number, bevel = 0.035) => {
    const s = new THREE.Shape();
    const hw = w * 0.5 - bevel;
    const hh = h * 0.5 - bevel;
    s.moveTo(-hw, -hh);
    s.lineTo(hw, -hh);
    s.lineTo(hw, hh);
    s.lineTo(-hw, hh);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: Math.max(0.02, d - bevel * 2),
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 1,
    });
    g.center();
    g.computeVertexNormals();
    return track(g);
  };

  // Non-overlapping recessed sump curb bars (eliminates coping-vs-liquid coplanar z-fighting!)
  const sumpCurbW = 0.17;
  const sumpCurbXGeo = makeBeveledBox(TILE_SIZE - 0.02, 0.24, sumpCurbW, 0.02);
  const sumpCurbZGeo = makeBeveledBox(sumpCurbW, 0.24, TILE_SIZE - 0.02 - sumpCurbW * 2, 0.02);
  const sumpBasinFloorGeo = track(
    new THREE.PlaneGeometry(TILE_SIZE - sumpCurbW * 2 + 0.02, TILE_SIZE - sumpCurbW * 2 + 0.02)
  );
  const sumpLiquidGeo = track(
    new THREE.PlaneGeometry(TILE_SIZE - sumpCurbW * 2 + 0.02, TILE_SIZE - sumpCurbW * 2 + 0.02)
  );
  const sumpSpoutGeo = track(new THREE.CylinderGeometry(0.16, 0.16, 0.6, 12));
  const sumpSpoutRimGeo = track(new THREE.TorusGeometry(0.165, 0.025, 6, 14));
  const sumpPuffGeo = track(new THREE.SphereGeometry(0.32, 10, 7));

  // Fragile catwalk non-overlapping X hazard stripes (staggered Y so zero coplanar faces ever collide!)
  const fragileStripeGeo = makeBeveledBox(TILE_SIZE * 0.86, 0.018, 0.21, 0.005);

  // Continuous Connected Bulkhead & High-Wall Architectural Geometries (Zero-Gap Runs, Corner Pillars & End-Caps)
  const WALL_T = 1.24;
  const WALL_CAP_T = 1.38;
  const PILLAR_W = 1.5;
  const PILLAR_CAP_W = 1.66;
  const ENDCAP_W = 1.38;

  // Straight full-span segments (span exact TILE_SIZE = 2.0 along local X, thickness along Z)
  const wallStraightLowerGeo = track(new THREE.BoxGeometry(TILE_SIZE, 1.92, WALL_T));
  const wallStraightCapGeo = track(new THREE.BoxGeometry(TILE_SIZE, 0.18, WALL_CAP_T));
  const wallStraightMidBeltGeo = track(new THREE.BoxGeometry(TILE_SIZE, 0.2, WALL_T + 0.08));
  const wallStraightUpperGeo = track(new THREE.BoxGeometry(TILE_SIZE, 1.42, WALL_T - 0.08));
  const wallStraightUpperCapGeo = track(new THREE.BoxGeometry(TILE_SIZE, 0.18, WALL_CAP_T - 0.04));

  // Directional half-span arms (extend from tile center 0 to exact tile edge +1.0 along local +Z)
  const wallArmLowerGeo = track(new THREE.BoxGeometry(WALL_T, 1.92, TILE_SIZE * 0.5));
  const wallArmCapGeo = track(new THREE.BoxGeometry(WALL_CAP_T, 0.18, TILE_SIZE * 0.5));
  const wallArmMidBeltGeo = track(new THREE.BoxGeometry(WALL_T + 0.08, 0.2, TILE_SIZE * 0.5));
  const wallArmUpperGeo = track(new THREE.BoxGeometry(WALL_T - 0.08, 1.42, TILE_SIZE * 0.5));
  const wallArmUpperCapGeo = track(new THREE.BoxGeometry(WALL_CAP_T - 0.04, 0.18, TILE_SIZE * 0.5));

  // Heavy Structural Corner / T-Junction / 4-Way / Standalone Anchor Pillars
  const wallPillarLowerGeo = makeBeveledBox(PILLAR_W, 1.96, PILLAR_W, 0.03);
  const wallPillarCapGeo = makeBeveledBox(PILLAR_CAP_W, 0.22, PILLAR_CAP_W, 0.035);
  const wallPillarMidBeltGeo = makeBeveledBox(PILLAR_W + 0.1, 0.22, PILLAR_W + 0.1, 0.025);
  const wallPillarUpperGeo = makeBeveledBox(PILLAR_W - 0.08, 1.46, PILLAR_W - 0.08, 0.03);
  const wallPillarUpperCapGeo = makeBeveledBox(PILLAR_CAP_W - 0.04, 0.24, PILLAR_CAP_W - 0.04, 0.035);
  const wallPillarPlinthGeo = makeBeveledBox(PILLAR_W + 0.14, 0.18, PILLAR_W + 0.14, 0.02);

  // Armored Terminal End-Cap Pier & Bumper Plates (for free terminal wall ends)
  const wallEndPierLowerGeo = makeBeveledBox(ENDCAP_W, 1.95, ENDCAP_W, 0.03);
  const wallEndPierCapGeo = makeBeveledBox(ENDCAP_W + 0.16, 0.21, ENDCAP_W + 0.16, 0.035);
  const wallEndPierMidBeltGeo = makeBeveledBox(ENDCAP_W + 0.1, 0.22, ENDCAP_W + 0.1, 0.025);
  const wallEndPierUpperGeo = makeBeveledBox(ENDCAP_W - 0.08, 1.45, ENDCAP_W - 0.08, 0.03);
  const wallEndBumperGeo = makeBeveledBox(WALL_T * 0.78, 1.62, 0.14, 0.02);
  const wallEndHazardGeo = track(new THREE.BoxGeometry(WALL_T * 0.72, 0.22, 0.17));

  const buttressGeo = makeBeveledBox(0.24, 1.88, 0.24, 0.025);
  const tallButtressGeo = makeBeveledBox(0.24, 3.34, 0.24, 0.025);
  const wallRibGeo = makeBeveledBox(0.18, 1.84, 0.14, 0.02);
  const tallWallRibGeo = makeBeveledBox(0.18, 3.28, 0.14, 0.02);
  const sconceGeo = makeBeveledBox(0.24, 0.13, 0.12, 0.02);
  const wallSignGeo = track(new THREE.PlaneGeometry(1.06, 0.52));

  // Composite Pillar geometries
  const pillarGeo = track(new THREE.CylinderGeometry(0.66, 0.78, 2.55, 18));
  const pillarFlangeGeo = track(new THREE.CylinderGeometry(0.84, 0.87, 0.22, 18));
  const pillarPipeGeo = track(new THREE.CylinderGeometry(0.11, 0.11, 2.4, 8));

  // Beveled Cover geometries
  const crateGeo = makeBeveledBox(0.86, 0.64, 0.74, 0.04);
  const smallCrateGeo = makeBeveledBox(0.46, 0.42, 0.46, 0.03);
  const drumGeo = track(new THREE.CylinderGeometry(0.22, 0.22, 0.64, 12));
  const drumRibGeo = track(new THREE.TorusGeometry(0.226, 0.018, 6, 14));
  const barricadeGeo = makeBeveledBox(1.44, 0.64, 0.22, 0.03);
  const barricadeRibGeo = makeBeveledBox(0.14, 0.72, 0.34, 0.022);
  const pipeMainGeo = track(new THREE.CylinderGeometry(0.26, 0.26, 1.62, 12));
  const pipeFlangeGeo = track(new THREE.CylinderGeometry(0.34, 0.34, 0.14, 12));
  const valveWheelGeo = track(new THREE.TorusGeometry(0.16, 0.028, 6, 14));
  const valveSpokeGeo = track(new THREE.CylinderGeometry(0.014, 0.014, 0.3, 8));

  // Shared detail geometries
  const underPipeGeo = track(new THREE.CylinderGeometry(0.11, 0.11, TILE_SIZE, 8));
  const underPipeClampGeo = track(new THREE.TorusGeometry(0.128, 0.022, 6, 14));
  const strutFootGeo = track(new THREE.CylinderGeometry(0.16, 0.19, 0.14, 12));
  const strutCapGeo = track(new THREE.BoxGeometry(0.26, 0.1, 0.26));
  const cableRunGeo = track(new THREE.CylinderGeometry(0.04, 0.04, TILE_SIZE * 0.92, 8));
  const cableTieGeo = track(new THREE.BoxGeometry(0.08, 0.06, 0.12));
  const grateRimGeo = makeBeveledBox(0.76, 0.05, 0.76, 0.012);
  const grateBarGeo = track(new THREE.BoxGeometry(0.68, 0.02, 0.04));
  const junctionBoxGeo = makeBeveledBox(0.28, 0.34, 0.14, 0.018);
  const ledDotGeo = track(new THREE.SphereGeometry(0.024, 6, 4));
  const rubbleChunkGeo = makeBeveledBox(0.18, 0.08, 0.14, 0.018);
  const wallConduitGeo = track(new THREE.CylinderGeometry(0.055, 0.055, 1.85, 8));
  const wallClampGeo = track(new THREE.TorusGeometry(0.072, 0.016, 6, 14));
  const gussetGeo = track(new THREE.BoxGeometry(0.12, 0.42, 0.28));
  const crenellationGeo = makeBeveledBox(0.32, 0.24, 0.18, 0.02);
  const isoCornerGeo = track(new THREE.BoxGeometry(0.22, 0.22, 0.22));
  const doorLockRodGeo = track(new THREE.CylinderGeometry(0.024, 0.024, 1.5, 8));
  const liftRingGeo = track(new THREE.TorusGeometry(0.08, 0.02, 6, 14));
  const doorRamOuterGeo = track(new THREE.CylinderGeometry(0.075, 0.075, 1.2, 8));
  const doorRamRodGeo = track(new THREE.CylinderGeometry(0.04, 0.04, 0.72, 8));
  const doorDriveGeo = makeBeveledBox(0.86, 0.28, 0.48, 0.025);
  const doorThresholdGeo = track(new THREE.BoxGeometry(1.24, 0.045, 0.34));
  const doorBraceGeo = track(new THREE.BoxGeometry(1.06, 0.07, 0.05));
  const pillarClampGeo = track(new THREE.TorusGeometry(0.76, 0.032, 6, 20));
  const beaconCageGeo = track(new THREE.TorusGeometry(0.2, 0.018, 6, 14));
  const crateCornerGeo = track(new THREE.BoxGeometry(0.12, 0.66, 0.12));
  const crateLatchGeo = track(new THREE.BoxGeometry(0.12, 0.11, 0.05));
  const crateHandleGeo = track(new THREE.TorusGeometry(0.08, 0.016, 6, 14, Math.PI));
  const ammoTinGeo = makeBeveledBox(0.32, 0.18, 0.22, 0.018);
  const tarpTopGeo = makeBeveledBox(0.84, 0.05, 0.72, 0.018);
  const tarpSideGeo = makeBeveledBox(0.84, 0.44, 0.045, 0.014);
  const tarpSmallTopGeo = makeBeveledBox(0.5, 0.04, 0.5, 0.015);
  const tarpSmallSideGeo = makeBeveledBox(0.5, 0.28, 0.04, 0.012);
  const sandbagGeo = track(new THREE.CapsuleGeometry(0.095, 0.24, 3, 8));
  const kickstandGeo = track(new THREE.BoxGeometry(0.07, 0.58, 0.07));
  const scrapPatchGeo = makeBeveledBox(0.46, 0.28, 0.04, 0.008);
  const razorCoilGeo = track(new THREE.TorusGeometry(0.11, 0.012, 6, 14));
  const saddleCradleGeo = makeBeveledBox(0.14, 0.24, 0.44, 0.016);
  const feederPipeGeo = track(new THREE.CylinderGeometry(0.12, 0.13, 0.42, 8));
  const gaugeBodyGeo = track(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 8));
  const gaugeDialGeo = track(new THREE.CylinderGeometry(0.062, 0.062, 0.056, 8));
  const palletSlatGeo = track(new THREE.BoxGeometry(0.96, 0.05, 0.12));
  const bungCapGeo = track(new THREE.CylinderGeometry(0.038, 0.038, 0.04, 8));
  const sumpBollardGeo = track(new THREE.CylinderGeometry(0.055, 0.07, 0.34, 8));
  const spoutBracketGeo = makeBeveledBox(0.16, 0.28, 0.38, 0.016);
  const fuelCollarGeo = track(new THREE.CylinderGeometry(0.232, 0.232, 0.12, 12));
  const warnLampGeo = track(new THREE.SphereGeometry(0.08, 10, 8));
  const roofPipeGeo = track(new THREE.CylinderGeometry(0.24, 0.28, 0.45, 12));
  const roofRimGeo = track(new THREE.TorusGeometry(0.25, 0.036, 6, 14));
  const topLampGeo = track(new THREE.CylinderGeometry(0.16, 0.16, 0.26, 12));
  const topBarPipeGeo = track(new THREE.CylinderGeometry(0.06, 0.06, 1.5, 8));
  const upperPipeGeo = track(new THREE.CylinderGeometry(0.14, 0.14, 1.6, 8));

  const proxyGeo = track(new THREE.PlaneGeometry(TILE_SIZE * 0.96, TILE_SIZE * 0.96));
  const inspectBoxGeo = track(new THREE.BoxGeometry(1, 1, 1));
  const invisibleProxyMat = track(new THREE.MeshBasicMaterial({ visible: false }));
  const highlightGeo = track(new THREE.PlaneGeometry(TILE_SIZE * 0.96, TILE_SIZE * 0.96));
  const highlightTexture = track(new THREE.CanvasTexture(paintHighlight(false)));
  const highlightFarTexture = track(new THREE.CanvasTexture(paintHighlight(true)));
  // Upward chevrons on every way up, coloured like the move highlight of the level they lead to
  const climbGeo = track(makeClimbChevron());
  const climbMats = [0x34d399, 0xfbbf24].map((color) =>
    track(new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, toneMapped: false }))
  );
  const climbMatFor = (fromElevation: number) => climbMats[Math.min(1, fromElevation)];
  const objectiveGeo = track(new THREE.OctahedronGeometry(0.22, 2));

  const tileLookup = new Map<string, ArenaTile>();
  arena.tiles.forEach((t) => tileLookup.set(`${t.x},${t.z}`, t));

  // Helper: determine whether a wall tile (bulkhead/high_wall) connects seamlessly in direction (dx, dz)
  const isDoorwayHorizontal = (t: ArenaTile): boolean => {
    const lb = tileLookup.get(`${t.x - 1},${t.z}`)?.type === 'blocked';
    const rb = tileLookup.get(`${t.x + 1},${t.z}`)?.type === 'blocked';
    return lb || rb;
  };

  const connectsWallTo = (tile: ArenaTile, dx: number, dz: number): boolean => {
    const nx = tile.x + dx;
    const nz = tile.z + dz;
    // Zone Mortalis outer hull walls enclose North, West & East edges at ground level
    if (nx < 0 || nx >= arena.width || nz < 0 || nz >= arena.depth) {
      return arena.boardStyle === 'zone_mortalis' && tile.elevation === 0 && nz < arena.depth;
    }
    const nb = tileLookup.get(`${nx},${nz}`);
    if (!nb || nb.elevation !== tile.elevation) return false;
    if (nb.propType === 'bulkhead' || nb.propType === 'high_wall' || nb.propType === 'pillar') {
      return true;
    }
    if (nb.propType === 'doorway') {
      const doorHoriz = isDoorwayHorizontal(nb);
      return (dx !== 0 && doorHoriz) || (dz !== 0 && !doorHoriz);
    }
    return false;
  };

  // Helper: build a continuous connected wall tile (straight run, L/T/cross pillar, armored end-cap, or bastion)
  const buildConnectedWallGroup = (tile: ArenaTile, isHigh: boolean): THREE.Group => {
    const group = new THREE.Group();
    const hasN = connectsWallTo(tile, 0, -1);
    const hasS = connectsWallTo(tile, 0, 1);
    const hasE = connectsWallTo(tile, 1, 0);
    const hasW = connectsWallTo(tile, -1, 0);
    const degree = (hasN ? 1 : 0) + (hasS ? 1 : 0) + (hasE ? 1 : 0) + (hasW ? 1 : 0);

    const isStraightEW = hasE && hasW && !hasN && !hasS;
    const isStraightNS = hasN && hasS && !hasE && !hasW;
    const isStraight = isStraightEW || isStraightNS;
    const isEndCap = degree === 1;

    const addWallArm = (rotY: number) => {
      const arm = new THREE.Group();
      arm.rotation.y = rotY;
      const lower = new THREE.Mesh(wallArmLowerGeo, bulkheadMat);
      lower.position.set(0, 0.96, 0.5);
      lower.castShadow = true;
      lower.receiveShadow = true;
      arm.add(lower);

      if (isHigh) {
        const mid = new THREE.Mesh(wallArmMidBeltGeo, hazardMat);
        mid.position.set(0, 1.94, 0.5);
        const upper = new THREE.Mesh(wallArmUpperGeo, steelMat);
        upper.position.set(0, 2.66, 0.5);
        upper.castShadow = true;
        upper.receiveShadow = true;
        const cap = new THREE.Mesh(wallArmUpperCapGeo, darkIronMat);
        cap.position.set(0, 3.42, 0.5);
        cap.castShadow = true;
        arm.add(mid, upper, cap);
      } else {
        const cap = new THREE.Mesh(wallArmCapGeo, darkIronMat);
        cap.position.set(0, 1.98, 0.5);
        cap.castShadow = true;
        arm.add(cap);
      }
      group.add(arm);
    };

    const addExposedFaceDressing = (
      rotY: number,
      surfaceZ: number,
      includeFullDetails: boolean,
      showSign: boolean
    ) => {
      const face = new THREE.Group();
      face.rotation.y = rotY;
      const rng = tileRng(tile, arena.seed, Math.round(rotY * 10));
      const top = isHigh ? 3.5 : 2.06;

      // Vertical copper conduit + clamping collars cleanly mounted on exposed wall face
      const conduit = new THREE.Mesh(wallConduitGeo, copperMat);
      conduit.position.set(-0.44, 0.96, surfaceZ + 0.035);
      face.add(conduit);
      [0.44, 1.44].forEach((cy) => {
        const cl = new THREE.Mesh(wallClampGeo, darkIronMat);
        cl.rotation.x = Math.PI / 2;
        cl.position.set(-0.44, cy, surfaceZ + 0.035);
        face.add(cl);
      });

      if (includeFullDetails) {
        const jBox = new THREE.Mesh(junctionBoxGeo, darkIronMat);
        jBox.position.set(0.46, isHigh ? 2.52 : 1.38, surfaceZ + 0.04);
        const jLed = new THREE.Mesh(ledDotGeo, greenLedMat);
        jLed.position.set(0.46, isHigh ? 2.6 : 1.46, surfaceZ + 0.115);
        face.add(jBox, jLed);

        // Barely half the lumens still burn
        const sconce = new THREE.Mesh(sconceGeo, rng() < 0.5 ? amberLampMat : deadLampMat);
        sconce.position.set(0, isHigh ? 2.74 : 1.56, surfaceZ + 0.045);
        face.add(sconce);

        if (showSign) {
          const plate = new THREE.Mesh(wallSignGeo, signMat);
          plate.position.set(0, 1.04, surfaceZ + 0.04);
          face.add(plate);
        }
      }

      // Broken parapet: spikes, a last surviving block, or nothing at all
      const crown = rng();
      if (crown < 0.42) {
        decay.spikes(face, rng, top, surfaceZ - 0.06);
      } else if (crown < 0.62) {
        const merlon = new THREE.Mesh(crenellationGeo, steelMat);
        merlon.position.set(rng() < 0.5 ? -0.48 : 0.48, top + 0.08, surfaceZ - 0.02);
        merlon.rotation.z = (rng() - 0.5) * 0.3;
        face.add(merlon);
      }

      // Years of neglect and violence on the plating
      const skin = surfaceZ + 0.015;
      const signShown = includeFullDetails && showSign;
      const decalPool = WALL_DECALS[arena.biomeId ?? 'promethium_refinery'];
      const pickDecal = () => decalPool[Math.floor(rng() * decalPool.length)];
      decay.wallDecal(face, pickDecal(), signShown ? 0.62 : (rng() - 0.5) * 0.7, 0.85 + rng() * 0.3, skin, 0.8 + rng() * 0.35);
      if (isHigh) {
        decay.wallDecal(face, rng() < 0.5 ? 'rustRun' : pickDecal(), (rng() - 0.5) * 0.7, 2.65, skin - 0.03, 1);
      }
      const hang = rng();
      if (hang < 0.2) {
        decay.chain(face, 0.68, top - 0.1, surfaceZ + 0.12, 0.8 + rng() * 0.7, rng() < 0.6);
      } else if (hang < 0.42) {
        decay.cable(face, rng, top - 0.15, surfaceZ + 0.05);
      } else if (!signShown && hang < 0.42 + (arena.biomeId === 'underhive_bazaar' || arena.biomeId === 'archeotech_vault' ? 0.2 : 0.08)) {
        decay.rag(face, rng, top - 0.12, surfaceZ + 0.13, 0.7, isHigh ? 1.9 : 1.15);
      }

      group.add(face);
    };

    if (isStraight) {
      // Seamless continuous wall span (exact 2.0u length, ZERO seam gap between consecutive chunks!)
      const span = new THREE.Group();
      if (isStraightNS) span.rotation.y = Math.PI / 2;

      const lower = new THREE.Mesh(wallStraightLowerGeo, bulkheadMat);
      lower.position.y = 0.96;
      lower.castShadow = true;
      lower.receiveShadow = true;
      span.add(lower);

      if (isHigh) {
        const mid = new THREE.Mesh(wallStraightMidBeltGeo, hazardMat);
        mid.position.y = 1.94;
        const upper = new THREE.Mesh(wallStraightUpperGeo, steelMat);
        upper.position.y = 2.66;
        upper.castShadow = true;
        upper.receiveShadow = true;
        const cap = new THREE.Mesh(wallStraightUpperCapGeo, darkIronMat);
        cap.position.y = 3.42;
        cap.castShadow = true;
        span.add(mid, upper, cap);
      } else {
        const cap = new THREE.Mesh(wallStraightCapGeo, darkIronMat);
        cap.position.y = 1.98;
        cap.castShadow = true;
        span.add(cap);
      }

      // Structural vertical wall seam pilasters framing the modular bay along both exposed faces
      const ribGeoUse = isHigh ? tallWallRibGeo : wallRibGeo;
      const ribY = isHigh ? 1.66 : 0.94;
      [-0.86, 0.86].forEach((rx) => {
        [-1, 1].forEach((sz) => {
          const rib = new THREE.Mesh(ribGeoUse, darkIronMat);
          rib.position.set(rx, ribY, sz * (WALL_T * 0.5 + 0.02));
          span.add(rib);

          const gusset = new THREE.Mesh(gussetGeo, steelMat);
          gusset.position.set(rx, 0.21, sz * (WALL_T * 0.5 + 0.1));
          gusset.rotation.x = sz > 0 ? -0.36 : 0.36;
          span.add(gusset);
        });
      });

      group.add(span);

      // Dress camera-facing exposed side with conduit, sconce, junction box & occasional stencil sign
      const primaryFaceRot = isStraightEW ? 0 : Math.PI / 2;
      addExposedFaceDressing(
        primaryFaceRot,
        WALL_T * 0.5,
        true,
        isHigh || (tile.x + tile.z) % 2 === 0
      );
      // Light dressing on opposite exposed face so the corridor reads richly from both sides
      addExposedFaceDressing(primaryFaceRot + Math.PI, WALL_T * 0.5, false, false);
    } else if (isEndCap) {
      // Terminal wall end: armored end-cap pier + 1 flush wall arm + heavy front bumper & gussets
      const lower = new THREE.Mesh(wallEndPierLowerGeo, bulkheadMat);
      lower.position.y = 0.975;
      lower.castShadow = true;
      lower.receiveShadow = true;
      group.add(lower);

      const plinth = new THREE.Mesh(wallPillarPlinthGeo, darkIronMat);
      plinth.position.y = 0.09;
      plinth.scale.set(0.92, 1, 0.92);
      group.add(plinth);

      if (isHigh) {
        const mid = new THREE.Mesh(wallEndPierMidBeltGeo, hazardMat);
        mid.position.y = 1.96;
        const upper = new THREE.Mesh(wallEndPierUpperGeo, steelMat);
        upper.position.y = 2.68;
        upper.castShadow = true;
        upper.receiveShadow = true;
        const cap = new THREE.Mesh(wallEndPierCapGeo, darkIronMat);
        cap.position.y = 3.46;
        cap.castShadow = true;
        group.add(mid, upper, cap);
      } else {
        const cap = new THREE.Mesh(wallEndPierCapGeo, darkIronMat);
        cap.position.y = 2.02;
        cap.castShadow = true;
        group.add(cap);
      }

      // Connect the single arm flush to its neighbor, and armor the opposite free terminal face!
      let connRotY = 0;
      if (hasS) connRotY = 0;
      else if (hasN) connRotY = Math.PI;
      else if (hasE) connRotY = Math.PI / 2;
      else if (hasW) connRotY = -Math.PI / 2;
      addWallArm(connRotY);

      const endFaceRotY = connRotY + Math.PI;
      const capPlateGrp = new THREE.Group();
      capPlateGrp.rotation.y = endFaceRotY;
      const bumper = new THREE.Mesh(wallEndBumperGeo, steelMat);
      bumper.position.set(0, 0.92, ENDCAP_W * 0.5 + 0.04);
      bumper.castShadow = true;
      const hazardStrip = new THREE.Mesh(wallEndHazardGeo, hazardMat);
      hazardStrip.position.set(0, 0.3, ENDCAP_W * 0.5 + 0.05);
      capPlateGrp.add(bumper, hazardStrip);

      // Flanking steel base gussets bracing the terminal end-cap into the deck
      [-0.44, 0.44].forEach((gx) => {
        const gusset = new THREE.Mesh(gussetGeo, darkIronMat);
        gusset.position.set(gx, 0.21, ENDCAP_W * 0.5 + 0.14);
        gusset.rotation.x = -0.36;
        capPlateGrp.add(gusset);
      });
      group.add(capPlateGrp);

      // Corner armored ribs on the end-cap pier
      const ribGeoUse = isHigh ? tallButtressGeo : buttressGeo;
      const ribY = isHigh ? 1.68 : 0.95;
      const cr = ENDCAP_W * 0.5 - 0.04;
      [
        [-cr, -cr],
        [cr, -cr],
        [-cr, cr],
        [cr, cr],
      ].forEach(([bx, bz]) => {
        const rib = new THREE.Mesh(ribGeoUse, darkIronMat);
        rib.position.set(bx, ribY, bz);
        group.add(rib);
      });

      // Dress the terminal end face with sconce & conduit
      addExposedFaceDressing(endFaceRotY, ENDCAP_W * 0.5 + 0.08, true, false);
    } else {
      // Corner (L), T-Junction, 4-Way Cross, or Standalone Bastion: heavy structural anchor pillar + arms!
      const lower = new THREE.Mesh(wallPillarLowerGeo, bulkheadMat);
      lower.position.y = 0.98;
      lower.castShadow = true;
      lower.receiveShadow = true;
      group.add(lower);

      const plinth = new THREE.Mesh(wallPillarPlinthGeo, darkIronMat);
      plinth.position.y = 0.09;
      group.add(plinth);

      if (isHigh) {
        const mid = new THREE.Mesh(wallPillarMidBeltGeo, hazardMat);
        mid.position.y = 1.96;
        const upper = new THREE.Mesh(wallPillarUpperGeo, steelMat);
        upper.position.y = 2.69;
        upper.castShadow = true;
        upper.receiveShadow = true;
        const cap = new THREE.Mesh(wallPillarUpperCapGeo, darkIronMat);
        cap.position.y = 3.48;
        cap.castShadow = true;
        group.add(mid, upper, cap);
      } else {
        const cap = new THREE.Mesh(wallPillarCapGeo, darkIronMat);
        cap.position.y = 2.04;
        cap.castShadow = true;
        group.add(cap);
      }

      // Four heavy corner armored buttresses + base gussets on exposed pillar corners
      const ribGeoUse = isHigh ? tallButtressGeo : buttressGeo;
      const ribY = isHigh ? 1.68 : 0.96;
      const cr = PILLAR_W * 0.5 - 0.04;
      [
        [-cr, -cr],
        [cr, -cr],
        [-cr, cr],
        [cr, cr],
      ].forEach(([bx, bz]) => {
        const rib = new THREE.Mesh(ribGeoUse, darkIronMat);
        rib.position.set(bx, ribY, bz);
        group.add(rib);

        const gussetExposedZ = (bz > 0 && !hasS) || (bz < 0 && !hasN);
        if (gussetExposedZ) {
          const gusset = new THREE.Mesh(gussetGeo, steelMat);
          gusset.position.set(bx, 0.21, bz + (bz > 0 ? 0.14 : -0.14));
          gusset.rotation.x = bz > 0 ? -0.35 : 0.35;
          group.add(gusset);
        }
      });

      // Attach flush half-span wall arms in every connected direction
      if (hasS) addWallArm(0);
      if (hasN) addWallArm(Math.PI);
      if (hasE) addWallArm(Math.PI / 2);
      if (hasW) addWallArm(-Math.PI / 2);

      // Rooftop exhaust vent cowl on corner / junction anchor pillars
      const ventY = isHigh ? 3.74 : 2.3;
      if (tileRng(tile, arena.seed, 3)() < 0.35) {
        const roofPipe = new THREE.Mesh(roofPipeGeo, rustMat);
        roofPipe.position.set(-0.28, ventY, -0.22);
        const roofRim = new THREE.Mesh(roofRimGeo, darkIronMat);
        roofRim.rotation.x = Math.PI / 2;
        roofRim.position.set(-0.28, ventY + 0.22, -0.22);
        group.add(roofPipe, roofRim);
      }

      // Pick the first exposed face (S -> E -> W -> N) for sconce, junction box & stencil plate
      const exposedFaces: { rotY: number; exposed: boolean }[] = [
        { rotY: 0, exposed: !hasS },
        { rotY: Math.PI / 2, exposed: !hasE },
        { rotY: -Math.PI / 2, exposed: !hasW },
        { rotY: Math.PI, exposed: !hasN },
      ];
      let dressedPrimary = false;
      for (const f of exposedFaces) {
        if (!f.exposed) continue;
        addExposedFaceDressing(
          f.rotY,
          PILLAR_W * 0.5,
          !dressedPrimary,
          !dressedPrimary && (isHigh || (tile.x + tile.z) % 2 === 0)
        );
        dressedPrimary = true;
      }
    }

    // Nothing up here has been maintained: fallen plate, silt, loose conduit
    const roofRng = tileRng(tile, arena.seed, 4);
    const roof = roofRng();
    if (roof < 0.6) {
      const debris = decay.roofDebris(roofRng, roof < 0.2 ? 'plate' : roof < 0.42 ? 'conduit' : 'silt');
      debris.position.y = isHigh ? 3.52 : 2.08;
      if (isStraightNS) debris.rotation.y = Math.PI / 2;
      group.add(debris);
    }

    return group;
  };

  const pos = new THREE.Vector3();

  arena.tiles.forEach((tile) => {
    tileToWorld(tile.x, tile.z, 0, arena, pos);

    // Base ground tile or Recessed Toxic Sump Pit (zero coplanar overlap!)
    if (tile.type === 'sump') {
      const curbOffset = TILE_SIZE * 0.5 - sumpCurbW * 0.5 - 0.01;
      [-curbOffset, curbOffset].forEach((cz) => {
        const curbX = new THREE.Mesh(sumpCurbXGeo, hazardMat);
        curbX.position.set(pos.x, -0.01, pos.z + cz);
        curbX.receiveShadow = true;
        terrainGroup.add(curbX);
      });
      [-curbOffset, curbOffset].forEach((cx) => {
        const curbZ = new THREE.Mesh(sumpCurbZGeo, hazardMat);
        curbZ.position.set(pos.x + cx, -0.01, pos.z);
        curbZ.receiveShadow = true;
        terrainGroup.add(curbZ);
      });

      // Dark recessed basin floor well below liquid surface
      const basinFloor = new THREE.Mesh(sumpBasinFloorGeo, darkIronMat);
      basinFloor.rotation.x = -Math.PI / 2;
      basinFloor.position.set(pos.x, -0.14, pos.z);
      terrainGroup.add(basinFloor);

      // Glowing toxic sludge surface seated cleanly inside the open basin (zero overlap with coping!)
      const liquid = new THREE.Mesh(sumpLiquidGeo, sumpMat);
      liquid.rotation.x = -Math.PI / 2;
      liquid.position.set(pos.x, 0.02, pos.z);
      terrainGroup.add(liquid);
      sumpMeshes.push(liquid);

      // Corner industrial safety bollards around sump basin
      [
        [-0.86, -0.86],
        [0.86, -0.86],
        [-0.86, 0.86],
        [0.86, 0.86],
      ].forEach(([bx, bz]) => {
        const bol = new THREE.Mesh(sumpBollardGeo, darkIronMat);
        bol.position.set(pos.x + bx, 0.18, pos.z + bz);
        terrainGroup.add(bol);
      });

      // Protruding rusty drain spout + flanged mount bracket over the sump edge
      if ((tile.x + tile.z) % 2 === 0) {
        const spout = new THREE.Mesh(sumpSpoutGeo, rustMat);
        spout.rotation.z = Math.PI / 2;
        spout.position.set(pos.x - 0.72, 0.24, pos.z);
        const spoutRim = new THREE.Mesh(sumpSpoutRimGeo, darkIronMat);
        spoutRim.rotation.y = Math.PI / 2;
        spoutRim.position.set(pos.x - 0.42, 0.24, pos.z);
        const spoutMount = new THREE.Mesh(spoutBracketGeo, steelMat);
        spoutMount.position.set(pos.x - 0.88, 0.24, pos.z);
        terrainGroup.add(spout, spoutRim, spoutMount);

        const puff = new THREE.Mesh(sumpPuffGeo, steamMat);
        puff.position.set(pos.x, 0.35, pos.z);
        terrainGroup.add(puff);
        steamPuffs.push({
          mesh: puff,
          baseX: pos.x,
          baseY: 0.2,
          baseZ: pos.z,
          phase: Math.random(),
          speed: 0.34,
        });
      }
    } else {
      const baseFloor = new THREE.Mesh(floorPlateGeos[Math.floor(tileRng(tile, arena.seed, 1)() * 16)], floorMat);
      baseFloor.position.set(pos.x, -0.08, pos.z);
      baseFloor.receiveShadow = true;
      terrainGroup.add(baseFloor);

      // Underhive floor micro-storytelling (cables with ties, slatted trench grates, junction boxes, rubble clusters)
      if (tile.elevation === 0 && tile.propType === 'none' && !tile.objective) {
        const hash = (tile.x * 17 + tile.z * 31) % 13;
        if (hash === 2) {
          // Floor power conduit cable snaking along edge with steel tie-down clamps
          const cable = new THREE.Mesh(cableRunGeo, copperMat);
          cable.rotation.z = Math.PI / 2;
          cable.position.set(pos.x, 0.035, pos.z + 0.84);
          terrainGroup.add(cable);
          [-0.55, 0, 0.55].forEach((tx) => {
            const tie = new THREE.Mesh(cableTieGeo, darkIronMat);
            tie.position.set(pos.x + tx, 0.04, pos.z + 0.84);
            terrainGroup.add(tie);
          });
        } else if (hash === 7) {
          // Recessed industrial floor vent plate with slatted crossbars
          const vent = new THREE.Mesh(grateRimGeo, darkIronMat);
          vent.position.set(pos.x, 0.025, pos.z);
          terrainGroup.add(vent);
          [-0.22, -0.07, 0.08, 0.23].forEach((gz) => {
            const bar = new THREE.Mesh(grateBarGeo, steelMat);
            bar.position.set(pos.x, 0.052, pos.z + gz);
            terrainGroup.add(bar);
          });
        } else if (hash === 10) {
          // Low-profile floor utility junction box with glowing status LED
          const jBox = new THREE.Mesh(junctionBoxGeo, steelMat);
          jBox.rotation.x = Math.PI / 2;
          jBox.position.set(pos.x + 0.72, 0.07, pos.z - 0.72);
          const led = new THREE.Mesh(ledDotGeo, greenLedMat);
          led.position.set(pos.x + 0.78, 0.145, pos.z - 0.72);
          terrainGroup.add(jBox, led);
        } else if (hash === 4) {
          // Scattered industrial scrap rubble along tile perimeter
          [
            [-0.74, -0.68, 0.4, 1.0],
            [-0.58, -0.78, 1.2, 0.72],
            [-0.78, -0.52, -0.5, 0.65],
          ].forEach(([rx, rz, rot, sc]) => {
            const chunk = new THREE.Mesh(rubbleChunkGeo, darkIronMat);
            chunk.position.set(pos.x + rx, 0.035 * sc, pos.z + rz);
            chunk.rotation.y = rot;
            chunk.scale.setScalar(sc);
            terrainGroup.add(chunk);
          });
        }
      }
    }

    // Elevated Sector Mechanicus Gantry & Watchtower Decks
    if (tile.elevation > 0) {
      for (let lvl = 1; lvl <= tile.elevation; lvl++) {
        const yDeck = lvl * ELEVATION_STEP;
        const isFragileTop = Boolean(tile.fragile && lvl === tile.elevation);
        if (isFragileTop) {
          const fragileGrp = new THREE.Group();
          const deck = new THREE.Mesh(gantryTileGeo, rustMat);
          deck.position.set(pos.x, yDeck - 0.09, pos.z);
          deck.castShadow = true;
          deck.receiveShadow = true;
          fragileGrp.add(deck);

          // Offset Y heights cleanly so the two diagonal hazard bars NEVER z-fight at their X crossing!
          const crackStripe = new THREE.Mesh(fragileStripeGeo, hazardMat);
          crackStripe.position.set(pos.x, yDeck + 0.012, pos.z);
          crackStripe.rotation.y = Math.PI / 4;
          fragileGrp.add(crackStripe);

          const crackStripe2 = new THREE.Mesh(fragileStripeGeo, hazardMat);
          crackStripe2.position.set(pos.x, yDeck + 0.031, pos.z);
          crackStripe2.rotation.y = -Math.PI / 4;
          fragileGrp.add(crackStripe2);

          const trim = new THREE.Mesh(
            track(new THREE.BoxGeometry(TILE_SIZE + 0.02, 0.09, TILE_SIZE + 0.02)),
            hazardMat
          );
          trim.position.set(pos.x, yDeck - 0.16, pos.z);
          fragileGrp.add(trim);

          terrainGroup.add(fragileGrp);
          fragileTileMeshes.set(`${tile.x},${tile.z}`, fragileGrp);
        } else {
          const deck = new THREE.Mesh(gantryTileGeo, gantryMat);
          deck.position.set(pos.x, yDeck - 0.09, pos.z);
          deck.castShadow = true;
          deck.receiveShadow = true;
          terrainGroup.add(deck);

          // Under-deck yellow/iron girder collar
          const trim = new THREE.Mesh(
            track(new THREE.BoxGeometry(TILE_SIZE + 0.02, 0.09, TILE_SIZE + 0.02)),
            lvl === 2 ? hazardMat : darkIronMat
          );
          trim.position.set(pos.x, yDeck - 0.16, pos.z);
          terrainGroup.add(trim);
        }

        // Corner support struts + bolted footplates & top girder capitals
        const offsets = [
          [-0.82, -0.82],
          [0.82, 0.82],
        ];
        offsets.forEach(([ox, oz]) => {
          const strut = new THREE.Mesh(strutGeo, lvl === 2 ? rustMat : steelMat);
          strut.position.set(pos.x + ox, yDeck - ELEVATION_STEP * 0.5 - 0.09, pos.z + oz);
          strut.castShadow = true;
          const foot = new THREE.Mesh(strutFootGeo, darkIronMat);
          foot.position.set(pos.x + ox, yDeck - ELEVATION_STEP + 0.07, pos.z + oz);
          const cap = new THREE.Mesh(strutCapGeo, darkIronMat);
          cap.position.set(pos.x + ox, yDeck - 0.22, pos.z + oz);
          terrainGroup.add(strut, foot, cap);
        });

        // Diagonal X-brace on exposed side
        if ((tile.x + tile.z) % 2 === 0) {
          const brace = new THREE.Mesh(crossBraceGeo, darkIronMat);
          brace.position.set(pos.x, yDeck - ELEVATION_STEP * 0.5 - 0.09, pos.z + 0.82);
          brace.rotation.z = 0.68;
          terrainGroup.add(brace);
        }

        // Underside hanging pipe with twin clamp collars under level 1 catwalks
        if (lvl === 1 && (tile.x + tile.z) % 3 === 0) {
          const underPipe = new THREE.Mesh(underPipeGeo, copperMat);
          underPipe.rotation.z = Math.PI / 2;
          underPipe.position.set(pos.x, yDeck - 0.34, pos.z);
          terrainGroup.add(underPipe);
          [-0.56, 0.56].forEach((cx) => {
            const clamp = new THREE.Mesh(underPipeClampGeo, darkIronMat);
            clamp.rotation.y = Math.PI / 2;
            clamp.position.set(pos.x + cx, yDeck - 0.34, pos.z);
            terrainGroup.add(clamp);
          });
        }

        // Safety guardrails with 3 vertical stanchions on exposed drop edges
        const dirs: [number, number, number, number, number][] = [
          [0, -1, 0, -0.92, 0],
          [0, 1, 0, 0.92, 0],
          [-1, 0, -0.92, 0, Math.PI / 2],
          [1, 0, 0.92, 0, Math.PI / 2],
        ];
        dirs.forEach(([dx, dz, ox, oz, rotY]) => {
          const nb = tileLookup.get(`${tile.x + dx},${tile.z + dz}`);
          if (!nb || nb.elevation < lvl) {
            if (nb?.hasLadder || nb?.hasStairs) return;
            const railGroup = new THREE.Group();
            const topBar = new THREE.Mesh(
              track(new THREE.BoxGeometry(TILE_SIZE - 0.18, 0.07, 0.06)),
              lvl === 2 ? hazardMat : steelMat
            );
            topBar.position.y = 0.36;
            const midBar = new THREE.Mesh(
              track(new THREE.BoxGeometry(TILE_SIZE - 0.18, 0.04, 0.04)),
              darkIronMat
            );
            midBar.position.y = 0.19;
            const postGeoR = track(new THREE.BoxGeometry(0.07, 0.38, 0.07));
            [-0.78, 0, 0.78].forEach((px) => {
              const post = new THREE.Mesh(postGeoR, darkIronMat);
              post.position.set(px, 0.19, 0);
              railGroup.add(post);
            });
            railGroup.add(topBar, midBar);
            railGroup.position.set(pos.x + ox, yDeck, pos.z + oz);
            railGroup.rotation.y = rotY;
            terrainGroup.add(railGroup);
          }
        });
      }
    }

    // Industrial Hazard Ladders
    if (tile.hasLadder) {
      const neighbors = [
        [1, 0, Math.PI / 2],
        [-1, 0, -Math.PI / 2],
        [0, 1, 0],
        [0, -1, Math.PI],
      ];
      for (const [dx, dz, rot] of neighbors) {
        const nb = tileLookup.get(`${tile.x + dx},${tile.z + dz}`);
        if (nb && nb.elevation === tile.elevation + 1) {
          const ladderGroup = new THREE.Group();
          const yBase = tile.elevation * ELEVATION_STEP;
          const railGeo = track(new THREE.CylinderGeometry(0.038, 0.038, ELEVATION_STEP + 0.35, 8));
          const leftR = new THREE.Mesh(railGeo, hazardMat);
          leftR.position.set(-0.25, ELEVATION_STEP * 0.5 + 0.08, 0);
          const rightR = new THREE.Mesh(railGeo, hazardMat);
          rightR.position.set(0.25, ELEVATION_STEP * 0.5 + 0.08, 0);
          ladderGroup.add(leftR, rightR);

          const rungGeo = track(new THREE.CylinderGeometry(0.024, 0.024, 0.5, 8));
          for (let r = 0; r < 6; r++) {
            const rung = new THREE.Mesh(rungGeo, steelMat);
            rung.rotation.z = Math.PI / 2;
            rung.position.set(0, 0.22 + r * 0.28, 0);
            ladderGroup.add(rung);
          }

          // Glowing climb chevron indicator at top of ladder
          const climbChevron = new THREE.Mesh(climbGeo, climbMatFor(tile.elevation));
          climbChevron.position.set(0, ELEVATION_STEP + 0.5, 0);
          ladderGroup.add(climbChevron);

          ladderGroup.position.set(pos.x + dx * 0.88, yBase, pos.z + dz * 0.88);
          ladderGroup.rotation.y = rot;
          terrainGroup.add(ladderGroup);
          break;
        }
      }
    }

    // Modeled 3D Industrial Steel Staircases (7 beveled treads + sloped stringers + hazard handrails & stanchions!)
    if (tile.hasStairs && tile.stairDir) {
      const stairGroup = new THREE.Group();
      const yBase = tile.elevation * ELEVATION_STEP;
      const steps = 7;
      const stepW = TILE_SIZE * 0.68;
      const stepD = (TILE_SIZE * 0.92) / steps;

      const treadGeo = makeBeveledBox(stepW, 0.08, stepD + 0.05, 0.014);
      const nosingGeo = track(new THREE.BoxGeometry(stepW * 0.94, 0.024, 0.028));
      for (let s = 0; s < steps; s++) {
        const tread = new THREE.Mesh(treadGeo, s % 2 === 0 ? steelMat : darkIronMat);
        const progress = (s + 0.5) / steps;
        const ty = progress * ELEVATION_STEP - 0.04;
        const tz = (0.5 - progress) * TILE_SIZE * 0.92;
        tread.position.set(0, ty, tz);
        tread.castShadow = true;
        tread.receiveShadow = true;
        const nosing = new THREE.Mesh(nosingGeo, hazardMat);
        nosing.position.set(0, ty + 0.036, tz + stepD * 0.5);
        stairGroup.add(tread, nosing);
      }

      // Inclined side stringers, vertical handrail posts & yellow safety handrails
      const slopeLen = Math.hypot(TILE_SIZE * 0.94, ELEVATION_STEP);
      const slopeAngle = Math.atan2(ELEVATION_STEP, TILE_SIZE * 0.94);
      const stringerGeo = track(new THREE.BoxGeometry(0.09, 0.22, slopeLen));
      const railGeo = track(new THREE.BoxGeometry(0.06, 0.07, slopeLen));
      const postGeo = track(new THREE.CylinderGeometry(0.022, 0.022, 0.44, 8));

      [-stepW * 0.52, stepW * 0.52].forEach((sx) => {
        const stringer = new THREE.Mesh(stringerGeo, darkIronMat);
        stringer.position.set(sx, ELEVATION_STEP * 0.48, 0);
        stringer.rotation.x = slopeAngle;
        stairGroup.add(stringer);

        const rail = new THREE.Mesh(railGeo, hazardMat);
        rail.position.set(sx, ELEVATION_STEP * 0.48 + 0.44, 0);
        rail.rotation.x = slopeAngle;
        stairGroup.add(rail);

        [-0.36, 0, 0.36].forEach((frac) => {
          const post = new THREE.Mesh(postGeo, darkIronMat);
          post.position.set(
            sx,
            ELEVATION_STEP * (0.5 - frac) + 0.22,
            frac * TILE_SIZE * 0.94
          );
          stairGroup.add(post);
        });
      });

      // Subtle glowing directional ascent arrow painted over the stairs
      const stairArrow = new THREE.Mesh(climbGeo, climbMatFor(tile.elevation));
      stairArrow.rotation.x = -Math.PI * 0.5 + slopeAngle;
      stairArrow.position.set(0, ELEVATION_STEP * 0.55 + 0.14, 0);
      stairGroup.add(stairArrow);

      // Orient stairs to ascend toward stairDir ('n' = -Z, 's' = +Z, 'e' = +X, 'w' = -X)
      const dirRot: Record<string, number> = {
        n: 0,
        s: Math.PI,
        e: -Math.PI / 2,
        w: Math.PI / 2,
      };
      stairGroup.rotation.y = dirRot[tile.stairDir] ?? 0;
      stairGroup.position.set(pos.x, yBase, pos.z);
      terrainGroup.add(stairGroup);
    }

    // --- COMPOSITE MULTI-PART TACTICAL PROPS ---
    const ySurface = tile.elevation * ELEVATION_STEP;

    if (tile.propType === 'high_wall') {
      // Extra-tall multi-story connected Sector Mechanicus bulkhead bastion (3.5u tall, zero-gap runs!)
      const highGroup = buildConnectedWallGroup(tile, true);
      highGroup.position.set(pos.x, ySurface, pos.z);
      terrainGroup.add(highGroup);
    } else if (tile.propType === 'container') {
      // Heavy Munitorum-style corrugated industrial Underhive shipping container
      const contGroup = new THREE.Group();
      const body = new THREE.Mesh(
        track(new THREE.BoxGeometry(TILE_SIZE * 0.9, 1.72, TILE_SIZE * 0.8)),
        containerMat
      );
      body.position.y = 0.86;
      body.castShadow = true;
      body.receiveShadow = true;
      contGroup.add(body);

      // Corrugated vertical hull ribs on front & back flanks!
      const ribGeo = track(new THREE.BoxGeometry(0.11, 1.44, TILE_SIZE * 0.84));
      for (let rx = -0.68; rx <= 0.68; rx += 0.34) {
        const rib = new THREE.Mesh(ribGeo, steelMat);
        rib.position.set(rx, 0.9, 0);
        contGroup.add(rib);
      }

      // Corner ISO twist-lock blocks & crane lift rings
      [
        [-0.86, 1.78, -0.76],
        [0.86, 1.78, -0.76],
        [-0.86, 1.78, 0.76],
        [0.86, 1.78, 0.76],
        [-0.86, 0.14, -0.76],
        [0.86, 0.14, -0.76],
        [-0.86, 0.14, 0.76],
        [0.86, 0.14, 0.76],
      ].forEach(([cx, cy, cz]) => {
        const iso = new THREE.Mesh(isoCornerGeo, darkIronMat);
        iso.position.set(cx, cy, cz);
        contGroup.add(iso);
      });
      [-0.84, 0.84].forEach((lx) => {
        const ring = new THREE.Mesh(liftRingGeo, copperMat);
        ring.position.set(lx, 1.9, 0.68);
        contGroup.add(ring);
      });

      // End cargo doors with twin vertical locking cam rods
      [-0.24, 0.24].forEach((dz) => {
        const rod = new THREE.Mesh(doorLockRodGeo, steelMat);
        rod.position.set(0.92, 0.92, dz);
        contGroup.add(rod);
      });

      // Reinforced beveled steel roof cornice & hazard skirt
      const roof = new THREE.Mesh(
        makeBeveledBox(TILE_SIZE * 0.96, 0.16, TILE_SIZE * 0.88, 0.03),
        darkIronMat
      );
      roof.position.y = 1.76;
      contGroup.add(roof);

      const band = new THREE.Mesh(
        track(new THREE.BoxGeometry(TILE_SIZE * 0.95, 0.22, TILE_SIZE * 0.85)),
        hazardMat
      );
      band.position.y = 0.14;
      contGroup.add(band);

      // Hull graffiti, rust runs and whatever was left on the roof
      const contRng = tileRng(tile, arena.seed, 7);
      const hullArt: DecalId[] = ['rustRun', 'tagEye', 'tagSkull', 'tagTeeth', 'stencil', 'bullets', 'oilRun', 'rustRun'];
      [0, Math.PI].forEach((rotY) => {
        const face = new THREE.Group();
        face.rotation.y = rotY;
        decay.wallDecal(face, hullArt[Math.floor(contRng() * hullArt.length)], (contRng() - 0.5) * 0.5, 0.92, TILE_SIZE * 0.42 + 0.015, 1.2);
        contGroup.add(face);
      });
      const roofRoll = contRng();
      if (roofRoll < 0.22) {
        // Rooftop comms crate + draped textured canvas tarp + ammo tin
        const topLoot = new THREE.Mesh(smallCrateGeo, crateMat);
        topLoot.position.set(0.28, 2.04, -0.15);
        topLoot.rotation.y = 0.4;
        contGroup.add(topLoot);

        const tarpGrp = new THREE.Group();
        const tarpTop = new THREE.Mesh(tarpSmallTopGeo, tarpMat);
        tarpTop.position.set(0, 0.22, 0);
        const tarpFlapF = new THREE.Mesh(tarpSmallSideGeo, tarpMat);
        tarpFlapF.position.set(0, 0.08, 0.24);
        tarpFlapF.rotation.x = -0.12;
        const tarpFlapB = new THREE.Mesh(tarpSmallSideGeo, tarpMat);
        tarpFlapB.position.set(0, 0.08, -0.24);
        tarpFlapB.rotation.x = 0.14;
        tarpGrp.add(tarpTop, tarpFlapF, tarpFlapB);
        tarpGrp.position.set(0.28, 2.04, -0.15);
        tarpGrp.rotation.y = 0.4;
        contGroup.add(tarpGrp);
      } else if (roofRoll < 0.42) {
        const refuse = decay.cornerRefuse(contRng, 'scrap');
        refuse.position.set(0.15, 1.84, -0.1);
        contGroup.add(refuse);
      }

      const roofTin = new THREE.Mesh(ammoTinGeo, darkIronMat);
      roofTin.position.set(-0.42, 1.94, 0.22);
      roofTin.rotation.y = -0.28;
      contGroup.add(roofTin);

      contGroup.position.set(pos.x, ySurface, pos.z);
      terrainGroup.add(contGroup);
    } else if (tile.propType === 'doorway') {
      // Interactive Zone Mortalis Armored Blast Doorway with hydraulic rams, keypad, drive housing & spoked lock wheel!
      const doorGroup = new THREE.Group();
      const leftBlocked = tileLookup.get(`${tile.x - 1},${tile.z}`)?.type === 'blocked';
      const rightBlocked = tileLookup.get(`${tile.x + 1},${tile.z}`)?.type === 'blocked';
      const horizontalWall = leftBlocked || rightBlocked;

      const jambGeo = makeBeveledBox(0.42, 2.05, 0.84, 0.03);
      const leftJamb = new THREE.Mesh(jambGeo, steelMat);
      leftJamb.position.set(-0.81, 1.02, 0);
      leftJamb.castShadow = true;
      const rightJamb = new THREE.Mesh(jambGeo, steelMat);
      rightJamb.position.set(0.81, 1.02, 0);
      rightJamb.castShadow = true;

      // Flanking hydraulic lift ram pistons on both jambs
      [-0.8, 0.8].forEach((jx) => {
        const ramOuter = new THREE.Mesh(doorRamOuterGeo, rustMat);
        ramOuter.position.set(jx, 0.76, 0.44);
        const ramRod = new THREE.Mesh(doorRamRodGeo, steelMat);
        ramRod.position.set(jx, 1.56, 0.44);
        doorGroup.add(ramOuter, ramRod);
      });

      // Wall keypad control panel + status LED on right jamb
      const keypad = new THREE.Mesh(junctionBoxGeo, darkIronMat);
      keypad.position.set(0.84, 1.08, 0.44);
      keypad.scale.set(0.7, 0.75, 0.7);
      const padLed = new THREE.Mesh(ledDotGeo, greenLedMat);
      padLed.position.set(0.84, 1.14, 0.495);
      doorGroup.add(keypad, padLed);

      // Raised metallic floor threshold tread bar
      const threshold = new THREE.Mesh(doorThresholdGeo, darkIronMat);
      threshold.position.set(0, 0.024, 0);
      doorGroup.add(threshold);

      const lintel = new THREE.Mesh(
        makeBeveledBox(TILE_SIZE, 0.36, 0.9, 0.035),
        hazardMat
      );
      lintel.position.set(0, 1.98, 0);
      lintel.castShadow = true;

      // Overhead hydraulic drive motor box mounted on lintel
      const driveBox = new THREE.Mesh(doorDriveGeo, darkIronMat);
      driveBox.position.set(0, 2.24, 0);
      doorGroup.add(driveBox);

      // Sliding armored blast door slab with cross-braces & spoked lock wheel
      const slabGroup = new THREE.Group();
      const slabBody = new THREE.Mesh(
        track(new THREE.BoxGeometry(1.18, 1.78, 0.24)),
        bulkheadMat
      );
      slabBody.position.y = 0.89;
      slabBody.castShadow = true;
      slabBody.receiveShadow = true;
      const slabStripe = new THREE.Mesh(
        track(new THREE.BoxGeometry(1.16, 0.24, 0.28)),
        hazardMat
      );
      slabStripe.position.y = 0.85;
      const braceTop = new THREE.Mesh(doorBraceGeo, darkIronMat);
      braceTop.position.set(0, 1.42, 0.13);
      const braceBot = new THREE.Mesh(doorBraceGeo, darkIronMat);
      braceBot.position.set(0, 0.32, 0.13);
      const lockWheel = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.2, 0.032, 6, 14)),
        darkIronMat
      );
      lockWheel.position.set(0, 0.85, 0.16);
      const wheelHub = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.045, 0.045, 0.07, 8)),
        copperMat
      );
      wheelHub.rotation.x = Math.PI / 2;
      wheelHub.position.set(0, 0.85, 0.16);
      const wheelSpoke1 = new THREE.Mesh(valveSpokeGeo, steelMat);
      wheelSpoke1.position.set(0, 0.85, 0.16);
      const wheelSpoke2 = new THREE.Mesh(valveSpokeGeo, steelMat);
      wheelSpoke2.rotation.z = Math.PI / 2;
      wheelSpoke2.position.set(0, 0.85, 0.16);
      slabGroup.add(
        slabBody,
        slabStripe,
        braceTop,
        braceBot,
        lockWheel,
        wheelHub,
        wheelSpoke1,
        wheelSpoke2
      );

      const startClosed = arena.boardStyle === 'zone_mortalis';
      slabGroup.position.y = startClosed ? 0 : 1.72;
      slabGroup.scale.y = startClosed ? 1 : 0.08;

      const doorLampMat = track(
        new THREE.MeshStandardMaterial({
          color: startClosed ? 0xef4444 : 0x22c55e,
          emissive: startClosed ? 0xef4444 : 0x22c55e,
          emissiveIntensity: 1.8,
          roughness: 0.2,
        })
      );
      const statusLamp = new THREE.Mesh(sconceGeo, doorLampMat);
      statusLamp.position.set(0, 2.02, 0.48);

      doorGroup.add(leftJamb, rightJamb, lintel, slabGroup, statusLamp);
      if (!horizontalWall) {
        doorGroup.rotation.y = Math.PI / 2;
      }
      doorGroup.position.set(pos.x, ySurface, pos.z);
      terrainGroup.add(doorGroup);

      doorMeshes.set(`${tile.x},${tile.z}`, {
        slab: slabGroup,
        lampMat: doorLampMat,
        closedY: 0,
        openY: 1.72,
        targetClosed: startClosed,
      });
    } else if (tile.propType === 'bulkhead') {
      // Continuous connected Zone Mortalis / Underhive bulkhead wall run with corner pillars & armored end-caps
      const wallGroup = buildConnectedWallGroup(tile, false);
      wallGroup.position.set(pos.x, ySurface, pos.z);
      terrainGroup.add(wallGroup);
    } else if (tile.propType === 'pillar') {
      const pilGroup = new THREE.Group();

      const pil = new THREE.Mesh(pillarGeo, rustMat);
      pil.position.y = 1.28;
      pil.castShadow = true;
      pil.receiveShadow = true;
      pilGroup.add(pil);

      // Base hazard plinth & upper flange rings
      const baseRing = new THREE.Mesh(pillarFlangeGeo, hazardMat);
      baseRing.position.y = 0.14;
      const midRing = new THREE.Mesh(pillarFlangeGeo, darkIronMat);
      midRing.position.y = 1.35;
      const topRing = new THREE.Mesh(pillarFlangeGeo, steelMat);
      topRing.position.y = 2.48;
      pilGroup.add(baseRing, midRing, topRing);

      // Horizontal steel clamp bands wrapping conduits
      [0.68, 1.92].forEach((cy) => {
        const clamp = new THREE.Mesh(pillarClampGeo, darkIronMat);
        clamp.rotation.x = Math.PI / 2;
        clamp.position.y = cy;
        pilGroup.add(clamp);
      });

      // Vertical bundled copper & iron conduits hugging the column
      [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5].forEach((ang, i) => {
        const cPipe = new THREE.Mesh(pillarPipeGeo, i % 2 === 0 ? copperMat : darkIronMat);
        cPipe.position.set(Math.cos(ang) * 0.74, 1.25, Math.sin(ang) * 0.74);
        pilGroup.add(cPipe);
      });

      // Mounted pressure gauge & electrical meter box on front face
      const pBox = new THREE.Mesh(junctionBoxGeo, steelMat);
      pBox.position.set(0, 1.02, 0.78);
      const pGauge = new THREE.Mesh(gaugeDialGeo, gaugeDialMat);
      pGauge.rotation.x = Math.PI / 2;
      pGauge.position.set(0, 1.08, 0.855);
      pilGroup.add(pBox, pGauge);

      // Top warning beacon with protective wire cage
      const lampAlive = tileRng(tile, arena.seed, 5)() < 0.4;
      const topLamp = new THREE.Mesh(topLampGeo, lampAlive ? redLampMat : deadLampMat);
      topLamp.position.y = 2.7;
      const cage1 = new THREE.Mesh(beaconCageGeo, darkIronMat);
      cage1.position.y = 2.72;
      const cage2 = new THREE.Mesh(beaconCageGeo, darkIronMat);
      cage2.rotation.y = Math.PI / 2;
      cage2.position.y = 2.72;
      pilGroup.add(topLamp, cage1, cage2);
      if (lampAlive) beaconLights.push(topLamp);
      const pilRng = tileRng(tile, arena.seed, 6);
      if (pilRng() < 0.35) decay.chain(pilGroup, 0.3, 2.35, 0.86, 0.9 + pilRng() * 0.7, true);

      pilGroup.position.set(pos.x, ySurface, pos.z);
      terrainGroup.add(pilGroup);
    } else if (tile.propType === 'rubble') {
      const walls: WallSide[] = [];
      const sides: [number, number, number][] = [[0, 1, 0], [0, -1, Math.PI], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2]];
      for (const [dx, dz, rotY] of sides) {
        const nb = tileLookup.get(`${tile.x + dx},${tile.z + dz}`);
        if (nb?.elevation === tile.elevation && (nb.propType === 'bulkhead' || nb.propType === 'high_wall')) {
          walls.push({ rotY, high: nb.propType === 'high_wall' });
        }
      }
      // Two stumps mark the gap; more would hide a fighter standing in the breach
      const pile = decay.rubble(tileRng(tile, arena.seed, 8), walls.slice(0, 2));
      pile.position.set(pos.x, ySurface, pos.z);
      terrainGroup.add(pile);
    } else if (tile.propType === 'crate') {
      // Composite beveled ammo crate with corner guards, latches, draped textured canvas tarp + stacked box + chem drum + ammo tin
      const crateGroup = new THREE.Group();

      const mainWrap = new THREE.Group();
      mainWrap.position.set(0.38, 0.32, -0.36);
      mainWrap.rotation.y = 0.18;

      const mainCrate = new THREE.Mesh(crateGeo, crateMat);
      mainCrate.castShadow = true;
      mainCrate.receiveShadow = true;
      mainWrap.add(mainCrate);

      // Bolted steel corner edge guards & front clasp latches + side carry handles
      [
        [-0.4, -0.34],
        [0.4, -0.34],
        [-0.4, 0.34],
        [0.4, 0.34],
      ].forEach(([cx, cz]) => {
        const corner = new THREE.Mesh(crateCornerGeo, darkIronMat);
        corner.position.set(cx, 0, cz);
        mainWrap.add(corner);
      });
      [-0.2, 0.2].forEach((lx) => {
        const latch = new THREE.Mesh(crateLatchGeo, copperMat);
        latch.position.set(lx, 0.18, 0.38);
        mainWrap.add(latch);
      });
      [-0.44, 0.44].forEach((hx) => {
        const handle = new THREE.Mesh(crateHandleGeo, steelMat);
        handle.rotation.y = Math.PI / 2;
        handle.rotation.x = Math.PI;
        handle.position.set(hx, 0.05, 0);
        mainWrap.add(handle);
      });

      // Draped textured canvas tarp over top & rear/front edges of main supply crate
      const tarpTop = new THREE.Mesh(tarpTopGeo, tarpMat);
      tarpTop.position.set(0, 0.33, 0);
      const tarpFront = new THREE.Mesh(tarpSideGeo, tarpMat);
      tarpFront.position.set(0, 0.12, 0.38);
      tarpFront.rotation.x = -0.1;
      const tarpBack = new THREE.Mesh(tarpSideGeo, tarpMat);
      tarpBack.position.set(0, 0.12, -0.38);
      tarpBack.rotation.x = 0.12;
      mainWrap.add(tarpTop, tarpFront, tarpBack);

      const strap = new THREE.Mesh(track(new THREE.BoxGeometry(0.9, 0.09, 0.78)), hazardMat);
      strap.position.set(0, 0.24, 0);
      mainWrap.add(strap);
      crateGroup.add(mainWrap);

      const miniBox = new THREE.Mesh(smallCrateGeo, darkIronMat);
      miniBox.position.set(0.42, 0.87, -0.34);
      miniBox.rotation.y = -0.35;
      miniBox.castShadow = true;
      crateGroup.add(miniBox);

      const ammoTin = new THREE.Mesh(ammoTinGeo, crateMat);
      ammoTin.position.set(-0.08, 0.09, 0.05);
      ammoTin.rotation.y = 0.65;
      ammoTin.castShadow = true;
      crateGroup.add(ammoTin);

      const chemDrum = new THREE.Mesh(drumGeo, drumMat);
      chemDrum.position.set(-0.34, 0.32, -0.56);
      chemDrum.castShadow = true;
      crateGroup.add(chemDrum);

      const bung = new THREE.Mesh(bungCapGeo, steelMat);
      bung.position.set(-0.28, 0.65, -0.52);
      crateGroup.add(bung);

      [0.2, 0.45].forEach((ry) => {
        const drumRim = new THREE.Mesh(drumRibGeo, darkIronMat);
        drumRim.rotation.x = Math.PI / 2;
        drumRim.position.set(-0.34, ry, -0.56);
        crateGroup.add(drumRim);
      });

      crateGroup.position.set(pos.x, ySurface, pos.z);
      terrainGroup.add(crateGroup);
    } else if (tile.propType === 'barricade') {
      // Composite beveled Zone Mortalis scrap barricade with rear kickstands, welded patch, stacked textured sandbags & coiled razor wire!
      const barGroup = new THREE.Group();

      const plate = new THREE.Mesh(barricadeGeo, hazardMat);
      plate.position.set(0, 0.32, -0.7);
      plate.castShadow = true;
      plate.receiveShadow = true;
      barGroup.add(plate);

      const patch = new THREE.Mesh(scrapPatchGeo, rustMat);
      patch.position.set(0.24, 0.36, -0.57);
      patch.rotation.z = -0.08;
      barGroup.add(patch);

      [-0.52, 0, 0.52].forEach((rx) => {
        const rib = new THREE.Mesh(barricadeRibGeo, darkIronMat);
        rib.position.set(rx, 0.36, -0.7);
        barGroup.add(rib);

        // Angled rear steel kickstand bracing barricade into deck
        const strut = new THREE.Mesh(kickstandGeo, steelMat);
        strut.position.set(rx, 0.26, -0.44);
        strut.rotation.x = -0.56;
        barGroup.add(strut);
      });

      const topPipe = new THREE.Mesh(topBarPipeGeo, rustMat);
      topPipe.rotation.z = Math.PI / 2;
      topPipe.position.set(0, 0.68, -0.7);
      barGroup.add(topPipe);

      // Coiled barbed/razor wire loops strung along top rail
      for (let wx = -0.56; wx <= 0.56; wx += 0.22) {
        const coil = new THREE.Mesh(razorCoilGeo, steelMat);
        coil.position.set(wx, 0.72, -0.7);
        coil.rotation.y = 0.45;
        barGroup.add(coil);
      }

      // Stacked textured woven-burlap sandbags reinforcing the lower flank
      [
        [-0.42, 0.09, -0.48, 0.08],
        [0.02, 0.09, -0.46, -0.05],
        [0.44, 0.09, -0.49, 0.1],
        [-0.2, 0.24, -0.5, -0.06],
        [0.24, 0.24, -0.51, 0.07],
      ].forEach(([sx, sy, sz, rotY]) => {
        const bag = new THREE.Mesh(sandbagGeo, sandbagMat);
        bag.rotation.z = Math.PI / 2;
        bag.rotation.y = rotY;
        bag.scale.set(0.95, 1.0, 1.25);
        bag.position.set(sx, sy, sz);
        bag.castShadow = true;
        bag.receiveShadow = true;
        barGroup.add(bag);
      });

      barGroup.position.set(pos.x, ySurface, pos.z);
      terrainGroup.add(barGroup);
    } else if (tile.propType === 'pipe') {
      // Composite industrial twin conduit manifold with saddle cradles, T-feeder, pressure gauge & spoked valve wheel
      const pipeGroup = new THREE.Group();

      const mainPipe = new THREE.Mesh(pipeMainGeo, rustMat);
      mainPipe.rotation.z = Math.PI / 2;
      mainPipe.position.set(0, 0.34, -0.66);
      mainPipe.castShadow = true;
      mainPipe.receiveShadow = true;
      pipeGroup.add(mainPipe);

      const upperPipe = new THREE.Mesh(upperPipeGeo, copperMat);
      upperPipe.rotation.z = Math.PI / 2;
      upperPipe.position.set(0, 0.66, -0.68);
      pipeGroup.add(upperPipe);

      [-0.55, 0.55].forEach((fx) => {
        const flange = new THREE.Mesh(pipeFlangeGeo, darkIronMat);
        flange.rotation.z = Math.PI / 2;
        flange.position.set(fx, 0.34, -0.66);
        pipeGroup.add(flange);

        // Heavy steel saddle cradle anchoring main conduit to floor
        const cradle = new THREE.Mesh(saddleCradleGeo, steelMat);
        cradle.position.set(fx, 0.12, -0.66);
        pipeGroup.add(cradle);
      });

      // Vertical T-junction feeder descending into deck + pressure dial gauge
      const feeder = new THREE.Mesh(feederPipeGeo, rustMat);
      feeder.position.set(0.32, 0.18, -0.66);
      const gaugeHousing = new THREE.Mesh(gaugeBodyGeo, darkIronMat);
      gaugeHousing.rotation.x = Math.PI / 2;
      gaugeHousing.position.set(-0.32, 0.85, -0.64);
      const gaugeFace = new THREE.Mesh(gaugeDialGeo, gaugeDialMat);
      gaugeFace.rotation.x = Math.PI / 2;
      gaugeFace.position.set(-0.32, 0.85, -0.635);
      pipeGroup.add(feeder, gaugeHousing, gaugeFace);

      const valve = new THREE.Mesh(valveWheelGeo, fuelRedMat);
      valve.position.set(0, 0.72, -0.48);
      const spokeA = new THREE.Mesh(valveSpokeGeo, darkIronMat);
      spokeA.position.set(0, 0.72, -0.48);
      const spokeB = new THREE.Mesh(valveSpokeGeo, darkIronMat);
      spokeB.rotation.z = Math.PI / 2;
      spokeB.position.set(0, 0.72, -0.48);
      pipeGroup.add(valve, spokeA, spokeB);

      pipeGroup.position.set(pos.x, ySurface, pos.z);
      terrainGroup.add(pipeGroup);
    } else if (tile.propType === 'fuel_barrel') {
      // Explosive Promethium Fuel Barrel Cluster on slatted iron pallet with bung caps & pressure gauge!
      const barrelGroup = new THREE.Group();

      // Slatted industrial pallet base frame
      [-0.44, -0.22, 0.0].forEach((pz) => {
        const slat = new THREE.Mesh(palletSlatGeo, darkIronMat);
        slat.position.set(0, 0.025, pz);
        barrelGroup.add(slat);
      });

      const specs: [number, number, number][] = [
        [-0.24, 0.37, -0.34],
        [0.24, 0.37, -0.44],
        [0.02, 0.37, -0.02],
      ];
      specs.forEach(([bx, by, bz]) => {
        const b = new THREE.Mesh(drumGeo, fuelRedMat);
        b.position.set(bx, by, bz);
        b.castShadow = true;
        b.receiveShadow = true;
        barrelGroup.add(b);

        const collar = new THREE.Mesh(fuelCollarGeo, hazardMat);
        collar.position.set(bx, by + 0.08, bz);
        const ribLow = new THREE.Mesh(drumRibGeo, darkIronMat);
        ribLow.rotation.x = Math.PI / 2;
        ribLow.position.set(bx, by - 0.12, bz);
        const bung = new THREE.Mesh(bungCapGeo, steelMat);
        bung.position.set(bx + 0.08, by + 0.33, bz - 0.04);
        barrelGroup.add(collar, ribLow, bung);
      });

      // Side pressure gauge on lead fuel drum
      const fuelGauge = new THREE.Mesh(gaugeDialGeo, gaugeDialMat);
      fuelGauge.rotation.x = Math.PI / 2;
      fuelGauge.position.set(-0.24, 0.56, -0.11);
      barrelGroup.add(fuelGauge);

      const warnLamp = new THREE.Mesh(warnLampGeo, amberLampMat);
      warnLamp.position.set(0.02, 0.75, -0.02);
      barrelGroup.add(warnLamp);
      beaconLights.push(warnLamp);

      const warnRing = new THREE.Mesh(
        track(new THREE.RingGeometry(0.56, 0.68, 48)),
        track(
          new THREE.MeshBasicMaterial({
            color: 0xf97316,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.7,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -2,
          })
        )
      );
      warnRing.rotation.x = -Math.PI / 2;
      warnRing.position.set(0, 0.045, -0.25);
      barrelGroup.add(warnRing);

      barrelGroup.position.set(pos.x, ySurface, pos.z);
      terrainGroup.add(barrelGroup);
      barrelMeshes.set(`${tile.x},${tile.z}`, barrelGroup);
    }

    // Objective Archeotech Loot Casket / Sabotage Promethium Generator Core
    if (tile.objective) {
      if (arena.missionId === 'sabotage' && !generatorRig) {
        const genGroup = new THREE.Group();
        const basePlinth = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.72, 0.84, 0.32, 18)),
          hazardMat
        );
        basePlinth.position.y = 0.16;
        basePlinth.castShadow = true;
        genGroup.add(basePlinth);

        const coreMat = track(
          new THREE.MeshStandardMaterial({
            color: 0xf97316,
            emissive: 0xea580c,
            emissiveIntensity: 1.6,
            roughness: 0.2,
            metalness: 0.3,
          })
        );
        const coreCyl = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.42, 0.42, 1.48, 12)),
          coreMat
        );
        coreCyl.position.y = 1.02;
        genGroup.add(coreCyl);

        const topCap = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.58, 0.68, 0.28, 18)),
          darkIronMat
        );
        topCap.position.y = 1.84;
        genGroup.add(topCap);

        const ringMesh = new THREE.Mesh(
          track(new THREE.TorusGeometry(0.62, 0.06, 6, 20)),
          steelMat
        );
        ringMesh.rotation.x = Math.PI / 2;
        ringMesh.position.y = 1.06;
        genGroup.add(ringMesh);

        [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5].forEach((ang) => {
          const strut = new THREE.Mesh(
            track(new THREE.CylinderGeometry(0.075, 0.085, 1.56, 8)),
            copperMat
          );
          strut.position.set(Math.cos(ang) * 0.56, 1.05, Math.sin(ang) * 0.56);
          genGroup.add(strut);
        });

        genGroup.position.set(pos.x, ySurface, pos.z);
        terrainGroup.add(genGroup);
        generatorRig = { group: genGroup, coreMat, ringMesh };
      } else {
        const objGroup = new THREE.Group();
        const plinth = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.38, 0.48, 0.18, 12)),
          hazardMat
        );
        plinth.position.set(pos.x, ySurface + 0.09, pos.z);
        objGroup.add(plinth);

        const casket = new THREE.Mesh(
          makeBeveledBox(0.56, 0.34, 0.38, 0.03),
          crateMat
        );
        casket.position.set(pos.x, ySurface + 0.32, pos.z);
        casket.castShadow = true;
        objGroup.add(casket);

        const latch = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.14, 0.09, 0.42)),
          copperMat
        );
        latch.position.set(pos.x, ySurface + 0.34, pos.z);
        objGroup.add(latch);

        const beacon = new THREE.Mesh(
          objectiveGeo,
          track(
            new THREE.MeshStandardMaterial({
              color: 0xfbbf24,
              emissive: 0xf59e0b,
              emissiveIntensity: 1.25,
              roughness: 0.2,
              metalness: 0.5,
            })
          )
        );
        beacon.position.set(pos.x, ySurface + 0.78, pos.z);
        beacon.userData.baseY = ySurface + 0.78;
        objGroup.add(beacon);
        terrainGroup.add(objGroup);
        objectiveBeacons.push(beacon);
        objectiveMeshes.set(`${tile.x},${tile.z}`, objGroup);
      }
    }

    // Accurate invisible inspection proxy for EVERY battlefield tile & 3D prop (walls, doors, barrels, sumps, cover, decks!)
    const inspectH =
      tile.propType === 'high_wall'
        ? 3.45
        : tile.propType === 'pillar'
        ? 2.7
        : tile.propType === 'bulkhead' || tile.propType === 'doorway'
        ? 2.15
        : tile.propType === 'container'
        ? 1.95
        : tile.objective && arena.missionId === 'sabotage'
        ? 2.0
        : tile.propType === 'crate' ||
          tile.propType === 'barricade' ||
          tile.propType === 'pipe' ||
          tile.propType === 'fuel_barrel' ||
          tile.propType === 'rubble' ||
          tile.objective
        ? 0.95
        : tile.hasLadder || tile.hasStairs
        ? 1.4
        : 0.32;
    const inspectProxy = new THREE.Mesh(inspectBoxGeo, invisibleProxyMat);
    inspectProxy.scale.set(TILE_SIZE * 0.96, inspectH, TILE_SIZE * 0.96);
    inspectProxy.position.set(pos.x, ySurface + inspectH * 0.5 - 0.06, pos.z);
    inspectProxy.userData.kind = 'inspect_tile';
    inspectProxy.userData.tileX = tile.x;
    inspectProxy.userData.tileZ = tile.z;
    terrainGroup.add(inspectProxy);
    inspectProxies.push(inspectProxy);

    // Interactive walkable tile proxy & tactical highlight overlay
    if (tile.type !== 'blocked' && tile.type !== 'sump') {
      const proxy = new THREE.Mesh(proxyGeo, invisibleProxyMat);
      proxy.rotation.x = -Math.PI / 2;
      proxy.position.set(pos.x, ySurface + 0.04, pos.z);
      proxy.userData.kind = 'tile';
      proxy.userData.tileX = tile.x;
      proxy.userData.tileZ = tile.z;
      terrainGroup.add(proxy);
      tileProxies.push(proxy);

      const hlMat = track(
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          map: highlightTexture,
          side: THREE.DoubleSide,
          transparent: true,
          depthWrite: false,
          opacity: 0.72,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        })
      );
      const hl = new THREE.Mesh(highlightGeo, hlMat);
      hl.rotation.x = -Math.PI / 2;
      hl.position.set(pos.x, ySurface + 0.035, pos.z);
      hl.visible = false;
      terrainGroup.add(hl);
      highlightMeshes.set(`${tile.x},${tile.z}`, hl);
    }

    // Refuse settles only in corners that back onto a wall, clear of where fighters stand
    if (tile.type === 'floor' && tile.propType === 'none' && !tile.objective && !tile.hasStairs && !tile.hasLadder) {
      const rng = tileRng(tile, arena.seed, 9);
      if (rng() < 0.3) {
        const corners = [[1, 1], [1, -1], [-1, 1], [-1, -1]].filter(
          ([cx, cz]) =>
            tileLookup.get(`${tile.x + cx},${tile.z}`)?.type === 'blocked' ||
            tileLookup.get(`${tile.x},${tile.z + cz}`)?.type === 'blocked'
        );
        if (corners.length > 0) {
          const [cx, cz] = corners[Math.floor(rng() * corners.length)];
          const kinds = REFUSE[arena.biomeId ?? 'promethium_refinery'];
          const refuse = decay.cornerRefuse(rng, kinds[Math.floor(rng() * kinds.length)]);
          refuse.position.set(pos.x + cx * 0.66, ySurface, pos.z + cz * 0.62);
          refuse.rotation.y = rng() * 0.8 - 0.4 + (cz < 0 ? 0 : Math.PI);
          terrainGroup.add(refuse);
        }
      }
    }

    // --- BIOME-SPECIFIC ARCHITECTURAL DRESSING (AUTO-BATCHED AT END!) ---
    const bHash = ((tile.x * 73856093) ^ (tile.z * 19349663) ^ (arena.seed * 83492791)) >>> 0;
    const biomeId = arena.biomeId;
    if (biomeId === 'fungal_warren') {
      if (
        (tile.propType === 'pillar' || tile.propType === 'bulkhead' || tile.propType === 'high_wall') &&
        bHash % 3 === 0
      ) {
        const fGrp = new THREE.Group();
        for (let m = 0; m < 3; m++) {
          const ang = (bHash % 6) + m * 1.9;
          const rOff = 0.52 + (m % 2) * 0.22;
          const stemH = 0.24 + (m % 3) * 0.14;
          const stem = new THREE.Mesh(
            track(new THREE.CylinderGeometry(0.04, 0.065, stemH, 7)),
            fungalStemMat
          );
          stem.position.set(Math.cos(ang) * rOff, stemH * 0.5, Math.sin(ang) * rOff);
          const cap = new THREE.Mesh(
            track(new THREE.SphereGeometry(0.14 + m * 0.04, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.56)),
            fungalCapMat
          );
          cap.position.set(Math.cos(ang) * rOff, stemH, Math.sin(ang) * rOff);
          fGrp.add(stem, cap);
        }
        fGrp.position.set(pos.x, ySurface, pos.z);
        terrainGroup.add(fGrp);
      }
    } else if (biomeId === 'slag_foundry') {
      if (tile.type === 'floor' && tile.propType === 'none' && !tile.objective && bHash % 9 === 0) {
        // Recessed glowing slag heat-vent grate set flush into foundry floor
        const grateFrame = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.76, 0.03, 0.76)),
          darkIronMat
        );
        grateFrame.position.set(pos.x, ySurface + 0.015, pos.z);
        const emberSlot = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.56, 0.022, 0.56)),
          biomeGlowMat
        );
        emberSlot.position.set(pos.x, ySurface + 0.012, pos.z);
        terrainGroup.add(grateFrame, emberSlot);
      }
    } else if (biomeId === 'sump_docks') {
      if (tile.type === 'floor' && tile.propType === 'none' && !tile.objective && bHash % 10 === 0) {
        // Heavy cast-iron dock mooring bollard tucked near tile corner
        const bx = pos.x + (bHash % 2 === 0 ? 0.72 : -0.72);
        const bz = pos.z + (bHash % 4 < 2 ? 0.72 : -0.72);
        const bollardBase = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.16, 0.2, 0.1, 10)),
          darkIronMat
        );
        bollardBase.position.set(bx, ySurface + 0.05, bz);
        const bollardPost = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.1, 0.12, 0.36, 8)),
          steelMat
        );
        bollardPost.position.set(bx, ySurface + 0.22, bz);
        const bollardCap = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.14, 0.1, 0.08, 8)),
          hazardMat
        );
        bollardCap.position.set(bx, ySurface + 0.42, bz);
        terrainGroup.add(bollardBase, bollardPost, bollardCap);
      }
    } else if (biomeId === 'underhive_bazaar') {
      if ((tile.propType === 'container' || tile.propType === 'bulkhead') && bHash % 3 === 0) {
        // Corrugated bazaar awning tarp + glowing warm amber market lantern
        const awning = new THREE.Mesh(
          track(new THREE.BoxGeometry(1.5, 0.06, 0.78)),
          bazaarTarpMat
        );
        awning.position.set(pos.x, ySurface + 1.88, pos.z + 0.62);
        awning.rotation.x = 0.28;
        const lantern = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.18, 0.22, 0.18)),
          biomeGlowMat
        );
        lantern.position.set(pos.x + 0.56, ySurface + 1.62, pos.z + 0.86);
        terrainGroup.add(awning, lantern);
      }
    } else if (biomeId === 'promethium_refinery') {
      if ((tile.propType === 'pillar' || tile.propType === 'bulkhead') && bHash % 4 === 0) {
        // Pressurized vertical manifold pipe + crimson shutoff valve wheel
        const vPipe = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.1, 0.1, 2.0, 8)),
          rustMat
        );
        vPipe.position.set(pos.x + 0.54, ySurface + 1.0, pos.z + 0.48);
        const valve = new THREE.Mesh(
          track(new THREE.TorusGeometry(0.18, 0.032, 6, 14)),
          fuelRedMat
        );
        valve.position.set(pos.x + 0.54, ySurface + 1.15, pos.z + 0.62);
        terrainGroup.add(vPipe, valve);
      }
    } else if (biomeId === 'archeotech_vault') {
      if (tile.type === 'floor' && tile.propType === 'none' && !tile.objective && bHash % 7 === 0) {
        // Illuminated archeotech power conduit inlaid in deck floor
        const channel = new THREE.Mesh(
          track(new THREE.BoxGeometry(bHash % 2 === 0 ? 1.8 : 0.12, 0.02, bHash % 2 === 0 ? 0.12 : 1.8)),
          biomeGlowMat
        );
        channel.position.set(pos.x, ySurface + 0.012, pos.z);
        terrainGroup.add(channel);
      } else if (tile.propType === 'pillar' && bHash % 2 === 0) {
        // Tarnished gothic brass crown ring on Archeotech pillars
        const ring = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.56, 0.62, 0.18, 8)),
          vaultBrassMat
        );
        ring.position.set(pos.x, ySurface + 2.35, pos.z);
        terrainGroup.add(ring);
      }
    }
  });

  // --- HERO CENTERPIECE LANDMARK BUILDER ---
  const buildHeroLandmark = (lm: ArenaLandmark) => {
    const anchorTile = arena.tiles.find((t) => t.x === lm.centerX && t.z === lm.centerZ);
    const elev = anchorTile ? anchorTile.elevation : 0;
    const pos = tileToWorld(lm.centerX, lm.centerZ, elev, arena);
    const baseY = elev * ELEVATION_STEP;
    const lmGroup = new THREE.Group();
    lmGroup.position.set(pos.x, baseY, pos.z);

    if (lm.type === 'plasma_reactor') {
      // Towering multi-ring Plasma Generator Core with rotating containment coils
      const plinth = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.82, 0.94, 0.42, 12)),
        darkIronMat
      );
      plinth.position.y = 0.21;
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      lmGroup.add(plinth);

      const core = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.42, 0.46, 3.2, 12)),
        biomeGlowMat
      );
      core.position.y = 1.95;
      lmGroup.add(core);

      const crown = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.76, 0.62, 0.48, 12)),
        steelMat
      );
      crown.position.y = 3.72;
      crown.castShadow = true;
      lmGroup.add(crown);

      // 3 arched heavy industrial buttresses
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const strut = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.24, 3.5, 0.32)),
          darkIronMat
        );
        strut.position.set(Math.cos(a) * 0.72, 1.8, Math.sin(a) * 0.72);
        strut.rotation.y = -a;
        strut.castShadow = true;
        lmGroup.add(strut);
      }

      // Twin animated electromagnetic rings (auto-rotated by engine's spinningFans loop!)
      const spinPivot = new THREE.Group();
      spinPivot.position.y = 2.05;
      const ringA = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.68, 0.065, 6, 20)),
        vaultBrassMat
      );
      ringA.rotation.x = Math.PI / 2.2;
      const ringB = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.76, 0.055, 6, 20)),
        hazardMat
      );
      ringB.rotation.x = -Math.PI / 2.4;
      ringB.position.y = 0.55;
      spinPivot.add(ringA, ringB);
      lmGroup.add(spinPivot);
      spinningFans.push(spinPivot);
    } else if (lm.type === 'cargo_crane') {
      // Overhead Industrial Sump Gantry Crane straddling the tile (open walkable space below!)
      [-1.55, 1.55].forEach((lx) => {
        const leg = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 4.4, 0.36)), darkIronMat);
        leg.position.set(lx, 2.2, 0);
        leg.castShadow = true;
        const foot = new THREE.Mesh(track(new THREE.BoxGeometry(0.54, 0.24, 0.58)), hazardMat);
        foot.position.set(lx, 0.12, 0);
        lmGroup.add(leg, foot);
      });
      const boom = new THREE.Mesh(track(new THREE.BoxGeometry(4.2, 0.38, 0.44)), hazardMat);
      boom.position.set(0, 4.35, 0);
      boom.castShadow = true;
      const trolley = new THREE.Mesh(track(new THREE.BoxGeometry(0.68, 0.28, 0.56)), steelMat);
      trolley.position.set(0.35, 4.08, 0);
      lmGroup.add(boom, trolley);

      // Suspended shipping container hanging safely overhead (y = 2.7..3.6)
      [-0.22, 0.22].forEach((cx) => {
        const cable = new THREE.Mesh(track(new THREE.CylinderGeometry(0.025, 0.025, 0.85, 6)), steelMat);
        cable.position.set(0.35 + cx, 3.65, 0);
        lmGroup.add(cable);
      });
      const hangingBox = new THREE.Mesh(track(new THREE.BoxGeometry(1.15, 0.68, 0.64)), containerMat);
      hangingBox.position.set(0.35, 3.02, 0);
      hangingBox.rotation.y = 0.16;
      hangingBox.castShadow = true;
      lmGroup.add(hangingBox);

      const craneBeacon = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.14, 10, 8)),
        biomeGlowMat
      );
      craneBeacon.position.set(-1.55, 4.65, 0);
      lmGroup.add(craneBeacon);
      beaconLights.push(craneBeacon);
    } else if (lm.type === 'watchtower') {
      // Salvage Bazaar Hab-Watchtower straddling overhead with glowing lantern crown & dish
      [
        [-0.78, -0.78],
        [0.78, -0.78],
        [-0.78, 0.78],
        [0.78, 0.78],
      ].forEach(([px, pz]) => {
        const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.09, 0.11, 3.9, 8)), darkIronMat);
        post.position.set(px, 1.95, pz);
        post.castShadow = true;
        lmGroup.add(post);
      });
      const deck = new THREE.Mesh(track(new THREE.BoxGeometry(1.82, 0.18, 1.82)), gantryMat);
      deck.position.y = 3.25;
      deck.castShadow = true;
      const shack = new THREE.Mesh(track(new THREE.BoxGeometry(1.25, 1.05, 1.25)), bulkheadMat);
      shack.position.y = 3.85;
      shack.castShadow = true;
      const roof = new THREE.Mesh(track(new THREE.BoxGeometry(1.65, 0.12, 1.65)), bazaarTarpMat);
      roof.position.y = 4.44;
      roof.rotation.z = 0.08;
      const lanternCore = new THREE.Mesh(track(new THREE.BoxGeometry(0.48, 0.36, 1.32)), biomeGlowMat);
      lanternCore.position.y = 3.92;
      const signBoard = new THREE.Mesh(track(new THREE.BoxGeometry(1.35, 0.52, 0.08)), signMat);
      signBoard.position.set(0, 3.05, 0.94);
      lmGroup.add(deck, shack, roof, lanternCore, signBoard);

      // Slow-rotating radar dish atop watchtower
      const dishPivot = new THREE.Group();
      dishPivot.position.set(0.35, 4.72, 0);
      const dish = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.38, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45)),
        steelMat
      );
      dish.rotation.x = Math.PI * 0.75;
      dishPivot.add(dish);
      lmGroup.add(dishPivot);
      spinningFans.push(dishPivot);
    } else if (lm.type === 'fungal_monolith') {
      // Colossal Bioluminescent Spore-Tree erupting from cracked ferrocrete
      const rubble = new THREE.Mesh(track(new THREE.DodecahedronGeometry(0.84, 1)), darkIronMat);
      rubble.scale.set(1.1, 0.42, 1.1);
      rubble.position.y = 0.22;
      lmGroup.add(rubble);

      const trunk = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.56, 3.4, 10)), fungalStemMat);
      trunk.position.y = 1.75;
      trunk.rotation.z = 0.06;
      trunk.castShadow = true;
      lmGroup.add(trunk);

      // Layered glowing mushroom canopy tiers
      const tiers: [number, number, number, number][] = [
        [0, 3.45, 0, 1.35],
        [0.68, 2.65, 0.42, 0.78],
        [-0.64, 2.25, -0.45, 0.72],
        [0.18, 1.55, -0.62, 0.52],
      ];
      tiers.forEach(([tx, ty, tz, rad]) => {
        const cap = new THREE.Mesh(
          track(new THREE.SphereGeometry(rad, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.52)),
          fungalCapMat
        );
        cap.scale.set(1, 0.58, 1);
        cap.position.set(tx, ty, tz);
        cap.castShadow = true;
        lmGroup.add(cap);
      });
    } else if (lm.type === 'sump_sluice_bridge') {
      // Heavy Steel Truss Archway & Raised Sluice Gate straddling central crossing (walkable below!)
      [-1.18, 1.18].forEach((px) => {
        const pier = new THREE.Mesh(track(new THREE.BoxGeometry(0.36, 3.45, 0.54)), darkIronMat);
        pier.position.set(px, 1.72, 0);
        pier.castShadow = true;
        const winch = new THREE.Mesh(track(new THREE.CylinderGeometry(0.22, 0.22, 0.44, 12)), rustMat);
        winch.rotation.z = Math.PI / 2;
        winch.position.set(px, 3.55, 0);
        lmGroup.add(pier, winch);
      });
      const trussBeam = new THREE.Mesh(track(new THREE.BoxGeometry(2.8, 0.42, 0.48)), hazardMat);
      trussBeam.position.set(0, 3.25, 0);
      trussBeam.castShadow = true;
      const gateTeeth = new THREE.Mesh(track(new THREE.BoxGeometry(2.05, 0.34, 0.16)), steelMat);
      gateTeeth.position.set(0, 2.86, 0);
      const sluiceSign = new THREE.Mesh(track(new THREE.BoxGeometry(1.15, 0.44, 0.08)), signMat);
      sluiceSign.position.set(0, 3.25, 0.28);
      const bridgeLamp = new THREE.Mesh(track(new THREE.SphereGeometry(0.13, 10, 8)), biomeGlowMat);
      bridgeLamp.position.set(0, 3.62, 0);
      lmGroup.add(trussBeam, gateTeeth, sluiceSign, bridgeLamp);
      beaconLights.push(bridgeLamp);
    }

    terrainGroup.add(lmGroup);
  };

  if (arena.landmark) {
    buildHeroLandmark(arena.landmark);
  }

  // --- STATIC TERRAIN GEOMETRY BATCHER (COLLAPSES ~500+ DRAW CALLS DOWN TO ~15-20!) ---
  const dynamicRoots = new Set<THREE.Object3D>();
  tileProxies.forEach((o) => dynamicRoots.add(o));
  inspectProxies.forEach((o) => dynamicRoots.add(o));
  highlightMeshes.forEach((o) => dynamicRoots.add(o));
  sumpMeshes.forEach((o) => dynamicRoots.add(o));
  objectiveBeacons.forEach((o) => dynamicRoots.add(o));
  objectiveMeshes.forEach((o) => dynamicRoots.add(o));
  barrelMeshes.forEach((o) => dynamicRoots.add(o));
  fragileTileMeshes.forEach((o) => dynamicRoots.add(o));
  spinningFans.forEach((o) => dynamicRoots.add(o));
  steamPuffs.forEach((p) => dynamicRoots.add(p.mesh));
  beaconLights.forEach((o) => dynamicRoots.add(o));
  if (generatorRig) dynamicRoots.add(generatorRig.group);
  doorMeshes.forEach((rig) => {
    dynamicRoots.add(rig.slab);
    if (rig.slab.parent && rig.slab.parent !== terrainGroup) {
      dynamicRoots.add(rig.slab.parent);
    }
  });

  // Merges everything under `root` by material, leaving out `skip` and anything animated inside it
  const batchMeshes = (root: THREE.Object3D, skip: Set<THREE.Object3D>) => {
    root.updateWorldMatrix(true, true);
    const toRoot = root.matrixWorld.clone().invert();
    const buckets = new Map<
      string,
      {
        mat: THREE.Material;
        castShadow: boolean;
        receiveShadow: boolean;
        geos: THREE.BufferGeometry[];
      }
    >();
    const meshesToDetach: THREE.Mesh[] = [];

    const walk = (node: THREE.Object3D) => {
      if (skip.has(node)) return;
      if (node instanceof THREE.Mesh) {
        if (
          !node.visible ||
          !node.geometry ||
          Array.isArray(node.material) ||
          node.material === invisibleProxyMat
        ) {
          return;
        }
        const raw = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone();
        const local = toRoot.clone().multiply(node.matrixWorld);
        raw.applyMatrix4(local);

        // Flip triangle winding if negative-scale transform was applied
        if (local.determinant() < 0) {
          const flipAttr = (attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined) => {
            if (!attr) return;
            const itemSize = attr.itemSize;
            const arr = attr.array as Float32Array;
            for (let i = 0; i < attr.count; i += 3) {
              const i1 = (i + 1) * itemSize;
              const i2 = (i + 2) * itemSize;
              for (let k = 0; k < itemSize; k++) {
                const tmp = arr[i1 + k];
                arr[i1 + k] = arr[i2 + k];
                arr[i2 + k] = tmp;
              }
            }
          };
          flipAttr(raw.attributes.position);
          flipAttr(raw.attributes.normal);
          flipAttr(raw.attributes.uv);
        }

        const posCount = raw.attributes.position.count;
        if (!raw.attributes.normal) {
          raw.computeVertexNormals();
        }
        if (!raw.attributes.uv) {
          raw.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(posCount * 2), 2));
        }

        // Normalize strictly to position/normal/uv so mergeGeometries never fails on mismatched attributes
        const keep = new Set(['position', 'normal', 'uv']);
        for (const attrName of Object.keys(raw.attributes)) {
          if (!keep.has(attrName)) {
            raw.deleteAttribute(attrName);
          }
        }
        raw.morphAttributes = {};

        const key = `${node.material.uuid}_${node.castShadow ? 1 : 0}_${node.receiveShadow ? 1 : 0}`;
        let bucket = buckets.get(key);
        if (!bucket) {
          bucket = {
            mat: node.material,
            castShadow: node.castShadow,
            receiveShadow: node.receiveShadow,
            geos: [],
          };
          buckets.set(key, bucket);
        }
        bucket.geos.push(raw);
        meshesToDetach.push(node);
        return;
      }

      for (let i = 0; i < node.children.length; i++) {
        walk(node.children[i]);
      }
    };

    for (let i = 0; i < root.children.length; i++) {
      walk(root.children[i]);
    }

    for (const m of meshesToDetach) {
      m.parent?.remove(m);
    }

    buckets.forEach((bucket) => {
      if (bucket.geos.length === 0) return;
      const merged =
        bucket.geos.length === 1 ? bucket.geos[0] : mergeGeometries(bucket.geos, false);
      if (bucket.geos.length > 1) {
        bucket.geos.forEach((g) => g.dispose());
      }
      if (!merged) return;
      merged.computeBoundingSphere();
      track(merged);
      const batchMesh = new THREE.Mesh(merged, bucket.mat);
      batchMesh.castShadow = bucket.castShadow;
      batchMesh.receiveShadow = bucket.receiveShadow;
      root.add(batchMesh);
    });
  };

  batchMeshes(terrainGroup, dynamicRoots);
  // Props that move or vanish are merged on their own, so each costs a few draw calls instead of dozens
  const animated = new Set<THREE.Object3D>([...beaconLights, ...objectiveBeacons]);
  barrelMeshes.forEach((o) => batchMeshes(o, animated));
  fragileTileMeshes.forEach((o) => batchMeshes(o, animated));
  objectiveMeshes.forEach((o) => batchMeshes(o, animated));
  doorMeshes.forEach((rig) => {
    if (rig.slab.parent && rig.slab.parent !== terrainGroup) batchMeshes(rig.slab.parent, new Set([...animated, rig.slab]));
    batchMeshes(rig.slab, animated);
  });

  return {
    terrainGroup,
    tileProxies,
    inspectProxies,
    highlightMeshes,
    highlightTexture,
    highlightFarTexture,
    sumpMeshes,
    objectiveBeacons,
    objectiveMeshes,
    doorMeshes,
    barrelMeshes,
    fragileTileMeshes,
    generatorRig,
    spinningFans,
    steamPuffs,
    beaconLights,
    dispose() {
      disposables.forEach((d) => d.dispose());
      grime.dispose();
    },
  };
}
