import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HOUSES } from '../data/houses';
import { inferFighterSpyrerRig, SpyrerRigId } from '../data/equipmentLists';
import { HouseId, SkirmishFighter, Weapon } from '../types/game';
import { BodyArchetype, getSculptGeo, SculptedGeoBank } from './sculptedGeometry';
import { getSurfaceTextureBank } from './textures';
import { buildAssaultShieldMesh, buildWeaponMesh } from './weaponMeshes';

export { buildWeaponMesh };

let cachedHazardStripeTex: THREE.CanvasTexture | null = null;
function getHazardStripeTexture(): THREE.CanvasTexture {
  if (cachedHazardStripeTex) return cachedHazardStripeTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Weathered industrial ochre-yellow base
    ctx.fillStyle = '#d49a1a';
    ctx.fillRect(0, 0, size, size);
    // Bold diagonal soot-black chevron stripes
    ctx.fillStyle = '#1b1a18';
    const stripeW = 32;
    for (let x = -size; x < size * 2; x += stripeW * 2) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + stripeW, 0);
      ctx.lineTo(x + stripeW - size, size);
      ctx.lineTo(x - size, size);
      ctx.closePath();
      ctx.fill();
    }
    // Chipped paint edge wear & underhive oil grime speckles
    let s = 4219;
    const nextR = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
    for (let i = 0; i < 420; i++) {
      const gx = nextR() * size;
      const gy = nextR() * size;
      const gr = 1.5 + nextR() * 5.5;
      ctx.fillStyle =
        i % 4 === 0
          ? `rgba(110, 114, 118, ${0.22 + nextR() * 0.25})`
          : `rgba(26, 20, 15, ${0.14 + nextR() * 0.26})`;
      ctx.beginPath();
      ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(1.3, 1.3);
  cachedHazardStripeTex = tex;
  return tex;
}

/**
 * Collapses all static descendant meshes on an articulated bone into 1 merged BufferGeometry
 * per unique material while preserving child joint pivots and dynamic mounts in `skipNodes`.
 * Also guarantees every merged geometry carries a valid `color` BufferAttribute (preserving
 * sculpted vertex-color AO or baking subtle zenithal normal-Y AO for auxiliary sub-parts).
 */
function mergeStaticMeshesInBone(
  bone: THREE.Group,
  skipNodes: Set<THREE.Object3D>
): void {
  const buckets = new Map<
    THREE.Material,
    { geos: THREE.BufferGeometry[]; castShadow: boolean; receiveShadow: boolean }
  >();
  const meshesToRemove: THREE.Mesh[] = [];
  const subGroups: THREE.Group[] = [];
  const identity = new THREE.Matrix4();

  const collect = (node: THREE.Object3D, parentRelMat: THREE.Matrix4) => {
    for (const child of node.children) {
      if (skipNodes.has(child)) continue;
      child.updateMatrix();
      const relMat = new THREE.Matrix4().multiplyMatrices(parentRelMat, child.matrix);

      if (child instanceof THREE.Mesh) {
        if (!child.geometry || Array.isArray(child.material)) continue;
        const raw = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone();
        raw.applyMatrix4(relMat);

        // Handle negative-scale mirrored sub-parts cleanly by flipping triangle winding
        if (relMat.determinant() < 0) {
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
            attr.needsUpdate = true;
          };
          flipAttr(raw.attributes.position);
          flipAttr(raw.attributes.normal);
          flipAttr(raw.attributes.uv);
          flipAttr(raw.attributes.color);
          raw.computeVertexNormals();
        } else if (!raw.attributes.normal) {
          raw.computeVertexNormals();
        }

        const vCount = raw.attributes.position.count;
        if (!raw.attributes.uv) {
          raw.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vCount * 2), 2));
        }
        if (!raw.attributes.color) {
          const norm = raw.attributes.normal;
          const colors = new Float32Array(vCount * 3);
          for (let i = 0; i < vCount; i++) {
            const ny = norm ? norm.getY(i) : 0.4;
            const ao = THREE.MathUtils.clamp(0.84 + 0.18 * (ny * 0.5 + 0.5), 0.72, 1.04);
            colors[i * 3] = ao;
            colors[i * 3 + 1] = ao;
            colors[i * 3 + 2] = ao;
          }
          raw.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        }

        // Normalize attribute set strictly to position/normal/uv/color for clean mergeGeometries
        for (const attrName of Object.keys(raw.attributes)) {
          if (
            attrName !== 'position' &&
            attrName !== 'normal' &&
            attrName !== 'uv' &&
            attrName !== 'color'
          ) {
            raw.deleteAttribute(attrName);
          }
        }

        const mat = child.material;
        let bucket = buckets.get(mat);
        if (!bucket) {
          const isTransparentBasic =
            mat instanceof THREE.MeshBasicMaterial && mat.transparent;
          bucket = {
            geos: [],
            castShadow: !isTransparentBasic,
            receiveShadow: !isTransparentBasic,
          };
          buckets.set(mat, bucket);
        }
        bucket.geos.push(raw);
        meshesToRemove.push(child);
      } else if (child instanceof THREE.Group) {
        subGroups.push(child);
        collect(child, relMat);
      }
    }
  };

  collect(bone, identity);

  for (const m of meshesToRemove) {
    m.parent?.remove(m);
  }
  for (let i = subGroups.length - 1; i >= 0; i--) {
    if (subGroups[i].children.length === 0) {
      subGroups[i].parent?.remove(subGroups[i]);
    }
  }

  for (const [mat, bucket] of buckets.entries()) {
    if (bucket.geos.length === 0) continue;
    let finalGeo: THREE.BufferGeometry | null = null;
    if (bucket.geos.length === 1) {
      finalGeo = bucket.geos[0];
    } else {
      finalGeo = mergeGeometries(bucket.geos, false);
      bucket.geos.forEach((g) => g.dispose());
    }
    if (!finalGeo) continue;
    const mergedMesh = new THREE.Mesh(finalGeo, mat);
    mergedMesh.castShadow = bucket.castShadow;
    mergedMesh.receiveShadow = bucket.receiveShadow;
    bone.add(mergedMesh);
  }
}

type ArmorVisualKind =
  | 'none'
  | 'flak'
  | 'mesh'
  | 'furnace'
  | 'bodiglove'
  | 'carapace'
  | 'squat_carapace'
  | 'hazard_suit'
  | 'spyrer';

function resolveArmorKind(armorId: string, isSpyrer: boolean, isBruteRole: boolean): ArmorVisualKind {
  if (isSpyrer || armorId.endsWith('_rig')) return 'spyrer';
  if (armorId === 'none') return isBruteRole ? 'furnace' : 'none';
  if (armorId === 'flak') return 'flak';
  if (armorId === 'mesh') return 'mesh';
  if (armorId === 'furnace') return 'furnace';
  if (armorId === 'bodiglove') return 'bodiglove';
  if (armorId === 'carapace') return 'carapace';
  if (armorId === 'squat_carapace') return 'squat_carapace';
  if (armorId === 'hazard_suit') return 'hazard_suit';
  return isBruteRole ? 'carapace' : 'flak';
}

export interface MiniaturePoseRig {
  hipsGroup: THREE.Group;
  spineGroup: THREE.Group;
  headPivot: THREE.Group;
  leftHipPivot: THREE.Group;
  leftKneePivot: THREE.Group;
  leftAnklePivot: THREE.Group;
  rightHipPivot: THREE.Group;
  rightKneePivot: THREE.Group;
  rightAnklePivot: THREE.Group;
  leftShoulderPivot: THREE.Group;
  leftElbowPivot: THREE.Group;
  leftWristPivot: THREE.Group;
  rightShoulderPivot: THREE.Group;
  rightElbowPivot: THREE.Group;
  rightWristPivot: THREE.Group;
  backSlingMount: THREE.Group;
  hipHolsterMount: THREE.Group;
  hipSheathMount: THREE.Group;
  legH: number;
  baseHunch: number;
  poseSeed: number;
  preferStowedOffhand: boolean;
  headYaw: number;
  headPitch: number;
  houseId: HouseId;
  role: SkirmishFighter['role'];
  spyrerRig: SpyrerRigId | null;
  baseJoints?: {
    hipsY: number;
    lHipX: number;
    lKneeX: number;
    rHipX: number;
    rKneeX: number;
    lShoulderX: number;
    rShoulderX: number;
    spinePitch: number;
    spineYaw: number;
    headYaw: number;
    headPitch: number;
    isTwoHanded?: boolean;
  };
}

export interface MiniatureHandle {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  weaponMountRight: THREE.Group;
  weaponMountLeft: THREE.Group;
  equippedWeaponId: string;
  accentHex: number;
  statusRing: THREE.Mesh;
  statusRingMat: THREE.MeshBasicMaterial;
  selectRing: THREE.Mesh;
  aimRing: THREE.Mesh;
  fireGroup: THREE.Group;
  hitProxy: THREE.Mesh;
  woundPips: THREE.Mesh[];
  statusPlate: THREE.Sprite;
  statusPlateKey: string;
  targetPos: THREE.Vector3;
  targetFacing: number;
  bobPhase: number;
  recoilTimer: number;
  lungeDir: THREE.Vector3;
  lungeTimer: number;
  flinchDir: THREE.Vector3;
  flinchTimer: number;
  targetTilt: number;
  targetPivotY: number;
  stepDustAccum: number;
  poseRig?: MiniaturePoseRig;
}

// ---------------------------------------------------------------------------
// DETERMINISTIC PRNG & COLOR UTILITIES
// ---------------------------------------------------------------------------
function hashString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length) % items.length];
}

function jitterHex(
  baseHex: number,
  hRange: number,
  sRange: number,
  lRange: number,
  rng: () => number
): THREE.Color {
  const c = new THREE.Color(baseHex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  hsl.h = (hsl.h + (rng() - 0.5) * 2 * hRange + 1) % 1;
  hsl.s = Math.max(0, Math.min(1, hsl.s + (rng() - 0.5) * 2 * sRange));
  hsl.l = Math.max(0.06, Math.min(0.92, hsl.l + (rng() - 0.5) * 2 * lRange));
  c.setHSL(hsl.h, hsl.s, hsl.l);
  return c;
}

// ---------------------------------------------------------------------------
// HOUSE SILHOUETTE & CURATED 4-TONE PALETTE PROFILES
// Boosted anatomical body bulk (+14-18% limb & torso mass) with sleek fitted armor
// ---------------------------------------------------------------------------
interface HouseVisualProfile {
  archetype: BodyArchetype;
  avgHeight: number;
  avgWidth: number;
  legRatio: number;
  torsoRatio: number;
  shoulderScale: number;
  waistScale: number;
  limbThickness: number;
  headScale: number;
  baseHunch: number;
  armorHex: number;
  trimHex: number;
  clothHex: number;
  leatherHex: number;
  accentHex: number;
  metalHex: number;
  armorRoughness: number;
  armorMetalness: number;
  bareArmsDefault: boolean;
  skinPalette: number[];
  hairPalette: number[];
}

const HOUSE_PROFILES: Record<HouseId, HouseVisualProfile> = {
  escher: {
    archetype: 'feminine_agile',
    avgHeight: 1.04,
    avgWidth: 0.94,
    legRatio: 1.08,
    torsoRatio: 0.98,
    shoulderScale: 0.92,
    waistScale: 0.78,
    limbThickness: 0.94,
    headScale: 0.95,
    baseHunch: 0.05,
    armorHex: 0x3b1246,
    trimHex: 0xd9a036,
    clothHex: 0xb91c8c,
    leatherHex: 0x261428,
    accentHex: 0xfacc15,
    metalHex: 0xb8c4d4,
    armorRoughness: 0.34,
    armorMetalness: 0.58,
    bareArmsDefault: true,
    skinPalette: [0xe3b89c, 0xd49f7d, 0xb57c59, 0x8a563b, 0xebd0bd],
    hairPalette: [0xf43f5e, 0x22d3ee, 0xf97316, 0xa3e635, 0xe879f9, 0xfef08a],
  },
  goliath: {
    archetype: 'gene_titan',
    avgHeight: 1.2,
    avgWidth: 1.35,
    legRatio: 1.02,
    torsoRatio: 1.15,
    shoulderScale: 1.44,
    waistScale: 1.14,
    limbThickness: 1.54,
    headScale: 1.01,
    baseHunch: 0.07,
    armorHex: 0xb22818,
    trimHex: 0xd9a226,
    clothHex: 0x262c36,
    leatherHex: 0x422618,
    accentHex: 0xff8c1a,
    metalHex: 0x8a939e,
    armorRoughness: 0.38,
    armorMetalness: 0.76,
    bareArmsDefault: true,
    skinPalette: [0xd49268, 0xbf7c54, 0xa36644, 0xdba27d, 0x8b543a],
    hairPalette: [0xef4444, 0xf97316, 0xfacc15, 0xf1f5f9, 0x1e293b],
  },
  vansaar: {
    archetype: 'sleek_tech',
    avgHeight: 1.02,
    avgWidth: 1.02,
    legRatio: 1.04,
    torsoRatio: 1.01,
    shoulderScale: 1.04,
    waistScale: 0.92,
    limbThickness: 1.06,
    headScale: 0.98,
    baseHunch: 0.03,
    armorHex: 0x155e75,
    trimHex: 0xcbd5e1,
    clothHex: 0x172538,
    leatherHex: 0x1e293b,
    accentHex: 0x22d3ee,
    metalHex: 0x94a3b8,
    armorRoughness: 0.25,
    armorMetalness: 0.78,
    bareArmsDefault: false,
    skinPalette: [0xd9b8a2, 0xc9a38b, 0xe4cbb8, 0xb48a72],
    hairPalette: [0x38bdf8, 0x1e293b, 0xe2e8f0, 0x64748b],
  },
  orlock: {
    archetype: 'biker_veteran',
    avgHeight: 1.03,
    avgWidth: 1.13,
    legRatio: 1.0,
    torsoRatio: 1.04,
    shoulderScale: 1.14,
    waistScale: 1.05,
    limbThickness: 1.2,
    headScale: 1.0,
    baseHunch: 0.06,
    armorHex: 0x475569,
    trimHex: 0xd97706,
    clothHex: 0x5c3018,
    leatherHex: 0x3b2214,
    accentHex: 0xf59e0b,
    metalHex: 0x9ca3af,
    armorRoughness: 0.48,
    armorMetalness: 0.62,
    bareArmsDefault: false,
    skinPalette: [0xd6a483, 0xc28e6c, 0xa87150, 0x85553b, 0xe0b599],
    hairPalette: [0x292524, 0x78350f, 0x57534e, 0xb45309, 0x1c1917],
  },
  cawdor: {
    archetype: 'zealot_hunched',
    avgHeight: 0.99,
    avgWidth: 0.98,
    legRatio: 0.98,
    torsoRatio: 1.0,
    shoulderScale: 0.97,
    waistScale: 0.93,
    limbThickness: 1.0,
    headScale: 0.96,
    baseHunch: 0.22,
    armorHex: 0x4b4540,
    trimHex: 0xb4761c,
    clothHex: 0x73451c,
    leatherHex: 0x3f2918,
    accentHex: 0xfacc15,
    metalHex: 0x78716c,
    armorRoughness: 0.72,
    armorMetalness: 0.48,
    bareArmsDefault: false,
    skinPalette: [0xcfa68a, 0xbb8f72, 0xd8b9a3, 0x9b7257],
    hairPalette: [0x44403c, 0x78716c, 0x292524, 0xa8a29e],
  },
  delaque: {
    archetype: 'tall_gaunt',
    avgHeight: 1.12,
    avgWidth: 0.92,
    legRatio: 1.12,
    torsoRatio: 1.05,
    shoulderScale: 0.96,
    waistScale: 0.84,
    limbThickness: 0.93,
    headScale: 0.94,
    baseHunch: 0.14,
    armorHex: 0x0f172a,
    trimHex: 0x0d9488,
    clothHex: 0x11363a,
    leatherHex: 0x141923,
    accentHex: 0x2dd4bf,
    metalHex: 0x64748b,
    armorRoughness: 0.52,
    armorMetalness: 0.44,
    bareArmsDefault: false,
    skinPalette: [0xd6dadf, 0xc4c9d1, 0xe1e4ea, 0xb6bcc6],
    hairPalette: [0x1e293b, 0x334155],
  },
  enforcers: {
    archetype: 'riot_armored',
    avgHeight: 1.07,
    avgWidth: 1.16,
    legRatio: 1.02,
    torsoRatio: 1.07,
    shoulderScale: 1.2,
    waistScale: 1.04,
    limbThickness: 1.24,
    headScale: 1.02,
    baseHunch: 0.02,
    armorHex: 0x1d3557,
    trimHex: 0xd4a024,
    clothHex: 0x111827,
    leatherHex: 0x1f2937,
    accentHex: 0xfbbf24,
    metalHex: 0x94a3b8,
    armorRoughness: 0.3,
    armorMetalness: 0.74,
    bareArmsDefault: false,
    skinPalette: [0xd6a587, 0xbe8b6c, 0x9b6b4f],
    hairPalette: [0x1e293b, 0x3f3f46],
  },
  corpsegrinder: {
    archetype: 'butcher_hulk',
    avgHeight: 1.13,
    avgWidth: 1.14,
    legRatio: 1.04,
    torsoRatio: 1.06,
    shoulderScale: 1.18,
    waistScale: 0.92,
    limbThickness: 1.24,
    headScale: 1.06,
    baseHunch: 0.29,
    armorHex: 0x252224,
    trimHex: 0xd8ccb6,
    clothHex: 0x6b1d1b,
    leatherHex: 0x361c17,
    accentHex: 0xff1e2d,
    metalHex: 0x6b6764,
    armorRoughness: 0.56,
    armorMetalness: 0.68,
    bareArmsDefault: true,
    skinPalette: [0xd0b7aa, 0xbfa397, 0xae9084, 0xdac4b8],
    hairPalette: [0x1c1917, 0x44403c, 0xd6d3d1],
  },
  nomads: {
    archetype: 'desert_stalker',
    avgHeight: 1.02,
    avgWidth: 1.02,
    legRatio: 1.05,
    torsoRatio: 0.99,
    shoulderScale: 1.02,
    waistScale: 0.92,
    limbThickness: 1.04,
    headScale: 0.98,
    baseHunch: 0.16,
    armorHex: 0x455430,
    trimHex: 0xa16207,
    clothHex: 0x7c4d25,
    leatherHex: 0x4b2e19,
    accentHex: 0xa3e635,
    metalHex: 0x8c7853,
    armorRoughness: 0.62,
    armorMetalness: 0.42,
    bareArmsDefault: false,
    skinPalette: [0xb48b6c, 0x9e7457, 0x876045],
    hairPalette: [0x44403c, 0x713f12],
  },
  squats: {
    archetype: 'stocky_squat',
    avgHeight: 0.82,
    avgWidth: 1.32,
    legRatio: 0.74,
    torsoRatio: 1.08,
    shoulderScale: 1.28,
    waistScale: 1.22,
    limbThickness: 1.36,
    headScale: 1.14,
    baseHunch: 0.05,
    armorHex: 0xb4690e,
    trimHex: 0xd4af37,
    clothHex: 0x334155,
    leatherHex: 0x4a2c18,
    accentHex: 0x38bdf8,
    metalHex: 0x94a3b8,
    armorRoughness: 0.34,
    armorMetalness: 0.76,
    bareArmsDefault: false,
    skinPalette: [0xdba788, 0xc89272, 0xe4baa0, 0xb07c5e],
    hairPalette: [0xb45309, 0x92400e, 0x64748b, 0xd97706, 0x3f3f46, 0xe2e8f0],
  },
  spyrers: {
    archetype: 'spyrer_predator',
    avgHeight: 1.11,
    avgWidth: 1.08,
    legRatio: 1.1,
    torsoRatio: 1.06,
    shoulderScale: 1.16,
    waistScale: 0.88,
    limbThickness: 1.14,
    headScale: 0.98,
    baseHunch: 0.07,
    armorHex: 0x2e2a72,
    trimHex: 0xe0b24c,
    clothHex: 0x17153b,
    leatherHex: 0x1e1b4b,
    accentHex: 0xf43f5e,
    metalHex: 0xdbeafe,
    armorRoughness: 0.2,
    armorMetalness: 0.88,
    bareArmsDefault: false,
    skinPalette: [0xe0c8b8],
    hairPalette: [0xe2e8f0],
  },
  genestealer: {
    archetype: 'mutant_hybrid',
    avgHeight: 1.01,
    avgWidth: 1.09,
    legRatio: 0.98,
    torsoRatio: 1.02,
    shoulderScale: 1.12,
    waistScale: 0.98,
    limbThickness: 1.14,
    headScale: 1.02,
    baseHunch: 0.21,
    armorHex: 0x452459,
    trimHex: 0xd97706,
    clothHex: 0x475569,
    leatherHex: 0x2d2438,
    accentHex: 0xc084fc,
    metalHex: 0x71717a,
    armorRoughness: 0.5,
    armorMetalness: 0.58,
    bareArmsDefault: false,
    skinPalette: [0xb9a1c4, 0xa88eb8, 0xc7b2d1, 0x967ea8],
    hairPalette: [0x27272a],
  },
};

const SPYRER_RIG_OVERRIDES: Record<
  SpyrerRigId,
  {
    armorHex: number;
    trimHex: number;
    accentHex: number;
    heightMult: number;
    widthMult: number;
    shoulderMult: number;
  }
> = {
  orrus: {
    armorHex: 0x2a183b,
    trimHex: 0xe0a93b,
    accentHex: 0xf43f5e,
    heightMult: 1.13,
    widthMult: 1.24,
    shoulderMult: 1.22,
  },
  jakara: {
    armorHex: 0x1e2959,
    trimHex: 0xf1c254,
    accentHex: 0x38bdf8,
    heightMult: 1.03,
    widthMult: 0.94,
    shoulderMult: 0.95,
  },
  yeld: {
    armorHex: 0x134e5e,
    trimHex: 0xcbd5e1,
    accentHex: 0x22d3ee,
    heightMult: 1.04,
    widthMult: 0.96,
    shoulderMult: 0.98,
  },
  malcadon: {
    armorHex: 0x311442,
    trimHex: 0x84cc16,
    accentHex: 0x4ade80,
    heightMult: 1.0,
    widthMult: 0.98,
    shoulderMult: 1.0,
  },
};

// ---------------------------------------------------------------------------
// PER-FIGHTER VARIETY TRAITS
// ---------------------------------------------------------------------------
interface FighterVisualTraits {
  heightMult: number;
  widthMult: number;
  poseSeed: number;
  headYaw: number;
  headPitch: number;
  headVariant: number;
  pauldronStyle: number;
  skinHex: number;
  hairHex: number;
  preferStowedOffhand: boolean;
  hasBandolier: boolean;
  hasHipPouches: boolean;
  hasGrenades: boolean;
  hasCanteen: boolean;
  hasRopeCoil: boolean;
  hasTabard: boolean;
  hasHalfCape: boolean;
  hasTrophyCharm: boolean;
  hasVoxAntenna: boolean;
  hasKneeAsymmetry: boolean;
  hasArmWrap: boolean;
  baseDecor: number;
  bionicSide: -1 | 1;
}

function makeFighterTraits(
  fighter: SkirmishFighter,
  profile: HouseVisualProfile
): FighterVisualTraits {
  const seed = hashString(`${fighter.id}|${fighter.name}|${fighter.houseId}|${fighter.role}`);
  const rng = createRng(seed);

  const isLeader = fighter.role === 'Leader';
  const isChamp = fighter.role === 'Champion';
  const isSpec = fighter.role === 'Specialist';

  return {
    heightMult: 0.94 + rng() * 0.13,
    widthMult: 0.94 + rng() * 0.13,
    poseSeed: Math.floor(rng() * 1000),
    headYaw: (rng() - 0.5) * 0.4,
    headPitch: (rng() - 0.5) * 0.14,
    headVariant: Math.floor(rng() * 4),
    pauldronStyle: Math.floor(rng() * 4),
    skinHex: pick(rng, profile.skinPalette),
    hairHex: pick(rng, profile.hairPalette),
    preferStowedOffhand: rng() < 0.5,
    hasBandolier: rng() < (isSpec || isChamp ? 0.58 : 0.36),
    hasHipPouches: rng() < 0.74,
    hasGrenades: rng() < 0.46,
    hasCanteen: rng() < 0.44,
    hasRopeCoil: rng() < 0.32,
    hasTabard: rng() < (isLeader || isChamp ? 0.54 : 0.25),
    hasHalfCape: rng() < (isLeader ? 0.68 : isChamp ? 0.44 : 0.16),
    hasTrophyCharm: rng() < (isLeader || isChamp ? 0.48 : 0.26),
    hasVoxAntenna: rng() < (isLeader || isSpec ? 0.58 : 0.22),
    hasKneeAsymmetry: rng() < 0.52,
    hasArmWrap: rng() < 0.36,
    baseDecor: Math.floor(rng() * 5),
    bionicSide: rng() < 0.5 ? -1 : 1,
  };
}

// ---------------------------------------------------------------------------
// WEAPON GRIP CLASSIFICATION & EXAGGERATED ACTION POSE SOLVER
// ---------------------------------------------------------------------------
const TWO_HANDED_MELEE_IDS = new Set([
  'renderizer',
  'shock_stave',
  'chain_glaive',
  'blunderpole',
  'heavy_rock_cutter',
  'power_hammer',
]);

const LONG_RIFLE_IDS = new Set(['long_las', 'long_rifle', 'needle_rifle']);

const STEALTH_HOUSES = new Set<HouseId>(['delaque', 'nomads', 'escher', 'genestealer']);

function isTwoHandedWeapon(weapon: Weapon | undefined, hasShield: boolean): boolean {
  if (!weapon) return false;
  if (hasShield) return false;
  if (weapon.category === 'Heavy') return true;
  if (weapon.category === 'Ranged') {
    if (
      weapon.id === 'yeld_laser_gauntlets' ||
      weapon.id === 'yeld_missile_gauntlets' ||
      weapon.id === 'orrus_bolt_launchers' ||
      weapon.id === 'malcadon_web_spinner'
    ) {
      return false;
    }
    return true;
  }
  if (weapon.category === 'Melee' && TWO_HANDED_MELEE_IDS.has(weapon.id)) {
    return true;
  }
  return false;
}

function getTwoHandedForegripLocal(primary: Weapon | undefined): THREE.Vector3 {
  if (!primary) return new THREE.Vector3(0, 0.044, 0.29);
  const id = primary.id;
  if (
    primary.category === 'Heavy' ||
    id === 'heavy_stubber' ||
    id === 'heavy_bolter' ||
    id === 'mining_laser' ||
    id === 'seismic_cannon' ||
    id === 'plasma_cannon' ||
    id === 'rad_cannon' ||
    id === 'rivet_cannon' ||
    id === 'stub_cannon'
  ) {
    // Matches tubular top carry handle grip (-0.04, 0.295, 0.26) * 0.92 root scale
    return new THREE.Vector3(-0.036, 0.268, 0.238);
  }
  if (TWO_HANDED_MELEE_IDS.has(id)) {
    // Upper polearm haft above the right-hand grip at y = 0
    return new THREE.Vector3(0, 0.25, 0.0);
  }
  if (id === 'sawn_off') {
    return new THREE.Vector3(0, 0.04, 0.23);
  }
  if (id === 'grenade_launcher') {
    return new THREE.Vector3(0, 0.038, 0.36);
  }
  if (id === 'flamer' || id === 'meltagun' || id === 'grav_gun') {
    return new THREE.Vector3(0, 0.042, 0.3);
  }
  if (id === 'shotgun' || id === 'combat_shotgun') {
    return new THREE.Vector3(0, 0.044, 0.33);
  }
  if (LONG_RIFLE_IDS.has(id)) {
    return new THREE.Vector3(0, 0.042, 0.32);
  }
  return new THREE.Vector3(0, 0.044, 0.295);
}

/**
 * Exact 2-bone analytical IK locking the left hand onto the weapon's real foregrip / carry-handle / haft
 * in spineGroup local space across all gang widths and weapon stances.
 */
function solveLeftArmToForegrip(
  rig: MiniaturePoseRig,
  weaponMountRight: THREE.Group,
  foregripLocal: THREE.Vector3,
  poleHint: THREE.Vector3 = new THREE.Vector3(-0.72, -0.88, -0.18)
) {
  const { hipsGroup, spineGroup, leftShoulderPivot, leftElbowPivot, leftWristPivot, rightShoulderPivot } =
    rig;
  const upperL = 0.258;
  const foreEff = 0.268; // foreL (0.248) + sculpted palm center offset (~0.02)
  const maxSafeReach = (upperL + foreEff) * 0.945;

  const S = leftShoulderPivot.position.clone();
  const invSpine = new THREE.Matrix4();
  const worldPt = new THREE.Vector3();
  const targetInSpine = new THREE.Vector3();

  const computeTargetInSpine = () => {
    hipsGroup.updateMatrixWorld(true);
    worldPt.copy(foregripLocal).applyMatrix4(weaponMountRight.matrixWorld);
    invSpine.copy(spineGroup.matrixWorld).invert();
    targetInSpine.copy(worldPt).applyMatrix4(invSpine);
    return targetInSpine.distanceTo(S);
  };

  // If broad shoulders (e.g. Goliath Brute) put the foregrip slightly beyond left-arm reach,
  // naturally angle the right arm/gun slightly closer across the torso so BOTH hands lock cleanly.
  let dist = computeTargetInSpine();
  for (let attempt = 0; attempt < 4 && dist > maxSafeReach; attempt++) {
    rightShoulderPivot.rotation.y -= 0.1;
    weaponMountRight.rotation.y -= 0.1;
    dist = computeTargetInSpine();
  }

  const toTarget = new THREE.Vector3().subVectors(targetInSpine, S);
  const rawD = toTarget.length();
  if (rawD < 1e-4) return;
  const dir = toTarget.clone().divideScalar(rawD);
  const d = THREE.MathUtils.clamp(
    rawD,
    Math.abs(upperL - foreEff) + 0.035,
    upperL + foreEff - 0.006
  );

  const a = (upperL * upperL - foreEff * foreEff + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, upperL * upperL - a * a));

  const pole = poleHint.clone().normalize();
  const bendDir = pole.clone().addScaledVector(dir, -pole.dot(dir));
  if (bendDir.lengthSq() < 1e-5) {
    bendDir.set(-1, -1, 0).addScaledVector(dir, 0.1);
  }
  bendDir.normalize();

  const E = S.clone().addScaledVector(dir, a).addScaledVector(bendDir, h);
  const upperDir = new THREE.Vector3().subVectors(E, S).normalize();
  const foreDir = new THREE.Vector3().subVectors(targetInSpine, E).normalize();

  // In buildSculptedArmRig, upper arm extends along local -Y, and negative elbowPivot.rotation.x bends forearm toward local +Z.
  const yAxis = upperDir.clone().negate();
  const zAxis = foreDir.clone().addScaledVector(yAxis, -foreDir.dot(yAxis));
  if (zAxis.lengthSq() < 1e-5) {
    zAxis.copy(bendDir).negate();
  }
  zAxis.normalize();
  const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();
  zAxis.crossVectors(xAxis, yAxis).normalize();

  const basis = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
  leftShoulderPivot.quaternion.setFromRotationMatrix(basis);

  const elbowBend = Math.acos(THREE.MathUtils.clamp(upperDir.dot(foreDir), -0.999, 0.999));
  leftElbowPivot.rotation.set(-elbowBend, 0, 0);
  leftWristPivot.rotation.set(0.18, 0, -0.15);
}

function applyDynamicPose(
  rig: MiniaturePoseRig,
  weaponMountRight: THREE.Group,
  weaponMountLeft: THREE.Group,
  primary: Weapon | undefined,
  hasShield: boolean,
  holdingOffhand: boolean
) {
  const {
    hipsGroup,
    spineGroup,
    headPivot,
    leftHipPivot,
    leftKneePivot,
    leftAnklePivot,
    rightHipPivot,
    rightKneePivot,
    rightAnklePivot,
    leftShoulderPivot,
    leftElbowPivot,
    leftWristPivot,
    rightShoulderPivot,
    rightElbowPivot,
    rightWristPivot,
    legH,
    baseHunch,
    poseSeed,
    headYaw,
    headPitch,
    houseId,
    role,
    spyrerRig,
  } = rig;

  const variant = poseSeed % 4;
  const twoHanded = isTwoHandedWeapon(primary, hasShield);
  const isHeavy = primary?.category === 'Heavy';
  const isMelee = primary?.category === 'Melee';
  const isPolearm = isMelee && twoHanded;
  const isLongRifle = Boolean(primary && LONG_RIFLE_IDS.has(primary.id));
  const isSneakyHouse =
    STEALTH_HOUSES.has(houseId) || spyrerRig === 'malcadon' || role === 'Juve';
  const hasFlowingCloth =
    houseId === 'delaque' ||
    houseId === 'nomads' ||
    houseId === 'cawdor' ||
    houseId === 'corpsegrinder';

  leftWristPivot.rotation.set(0, 0, 0);
  rightWristPivot.rotation.set(0, 0, 0);
  weaponMountRight.position.set(0, -0.025, 0.02);
  weaponMountLeft.position.set(0, -0.025, 0.02);
  weaponMountLeft.rotation.set(Math.PI * 0.5, 0, 0);

  let lHipX = -0.32;
  let lKneeX = 0.36;
  let lHipZ = -0.09;
  let rHipX = 0.26;
  let rKneeX = 0.18;
  let rHipZ = 0.09;
  let hipYaw = 0.15;
  let spineYaw = 0.24;
  let spinePitch = baseHunch + 0.06;
  let spineRoll = 0;

  if (isHeavy) {
    // BRACED HIP-FIRE HEAVY WEAPON STANCE (wide planted crouch, torso turned slightly, leaning back against recoil)
    if (variant % 2 === 0) {
      lHipX = -0.42;
      lKneeX = 0.62;
      lHipZ = -0.2;
      rHipX = 0.28;
      rKneeX = 0.4;
      rHipZ = 0.2;
      hipYaw = 0.32;
      spineYaw = 0.3;
      spinePitch = baseHunch - 0.14;
      spineRoll = -0.06;
    } else {
      lHipX = -0.5;
      lKneeX = 0.68;
      lHipZ = -0.17;
      rHipX = 0.34;
      rKneeX = 0.34;
      rHipZ = 0.17;
      hipYaw = 0.26;
      spineYaw = 0.28;
      spinePitch = baseHunch - 0.1;
      spineRoll = -0.04;
    }
  } else if (isLongRifle && !hasShield) {
    // BLADED CROUCHED / MARKSMAN SNIPER STANCE (torso turned sideways into the stock!)
    if (variant !== 3) {
      lHipX = -0.92;
      lKneeX = 1.14;
      lHipZ = -0.14;
      rHipX = 0.38;
      rKneeX = 0.92;
      rHipZ = 0.14;
      hipYaw = 0.4;
      spineYaw = 0.38;
      spinePitch = baseHunch + 0.16;
      spineRoll = 0.07;
    } else {
      lHipX = -0.7;
      lKneeX = 0.98;
      lHipZ = -0.15;
      rHipX = -0.16;
      rKneeX = 0.82;
      rHipZ = 0.15;
      hipYaw = 0.36;
      spineYaw = 0.36;
      spinePitch = baseHunch + 0.22;
      spineRoll = 0.06;
    }
  } else if (twoHanded && !isPolearm) {
    // 4 DISTINCT TWO-HANDED RIFLE/SHOTGUN STANCES (varied torso twist, across-body vs held-back vs shouldered!)
    if (variant === 0) {
      // Across-body patrol / low-ready tactical stance (torso gently turned, rifle carried diagonally across chest)
      lHipX = -0.44;
      lKneeX = 0.52;
      lHipZ = -0.13;
      rHipX = 0.32;
      rKneeX = 0.28;
      rHipZ = 0.13;
      hipYaw = 0.22;
      spineYaw = 0.24;
      spinePitch = baseHunch + 0.1;
      spineRoll = 0.02;
    } else if (variant === 1 || (variant === 2 && isSneakyHouse)) {
      // Bladed shouldered aimed stance (torso twisted ~40 deg, cheek down behind sights!)
      lHipX = -0.68;
      lKneeX = 0.88;
      lHipZ = -0.14;
      rHipX = 0.32;
      rKneeX = 0.56;
      rHipZ = 0.14;
      hipYaw = 0.36;
      spineYaw = 0.38;
      spinePitch = baseHunch + (isSneakyHouse ? 0.24 : 0.14);
      spineRoll = 0.06;
    } else if (variant === 2) {
      // Held-back hip-braced breach stride (gun pulled back toward right hip/flank, torso turned!)
      lHipX = -0.48;
      lKneeX = 0.56;
      lHipZ = -0.16;
      rHipX = 0.4;
      rKneeX = 0.28;
      rHipZ = 0.16;
      hipYaw = 0.32;
      spineYaw = 0.34;
      spinePitch = baseHunch - 0.04;
      spineRoll = -0.04;
    } else {
      // Advancing high-ready across-chest flanking sweep
      lHipX = -0.58;
      lKneeX = 0.68;
      lHipZ = -0.11;
      rHipX = 0.48;
      rKneeX = 0.32;
      rHipZ = 0.11;
      hipYaw = -0.12;
      spineYaw = 0.28;
      spinePitch = baseHunch + 0.18;
      spineRoll = 0.05;
    }
  } else if (isPolearm || isMelee) {
    if (variant === 0) {
      lHipX = -0.46;
      lKneeX = 0.52;
      lHipZ = -0.16;
      rHipX = 0.36;
      rKneeX = 0.24;
      rHipZ = 0.16;
      hipYaw = isPolearm ? 0.26 : -0.34;
      spineYaw = isPolearm ? 0.28 : -0.38;
      spinePitch = baseHunch + 0.12;
      spineRoll = isPolearm ? 0.04 : -0.09;
    } else if (variant === 1) {
      lHipX = -0.68;
      lKneeX = 0.78;
      lHipZ = -0.12;
      rHipX = 0.54;
      rKneeX = 0.32;
      rHipZ = 0.12;
      hipYaw = isPolearm ? 0.22 : -0.28;
      spineYaw = isPolearm ? 0.26 : -0.36;
      spinePitch = baseHunch + 0.22;
      spineRoll = isPolearm ? 0.05 : -0.1;
    } else if (variant === 2 && isSneakyHouse) {
      lHipX = -0.7;
      lKneeX = 1.04;
      lHipZ = -0.15;
      rHipX = -0.16;
      rKneeX = 0.84;
      rHipZ = 0.15;
      hipYaw = 0.22;
      spineYaw = isPolearm ? 0.24 : -0.22;
      spinePitch = baseHunch + 0.32;
      spineRoll = 0.06;
    } else {
      lHipX = 0.38;
      lKneeX = 0.24;
      lHipZ = -0.15;
      rHipX = -0.54;
      rKneeX = 0.64;
      rHipZ = 0.15;
      hipYaw = 0.38;
      spineYaw = 0.34;
      spinePitch = baseHunch + 0.14;
      spineRoll = 0.08;
    }
  } else if (hasShield) {
    lHipX = -0.54;
    lKneeX = 0.68;
    lHipZ = -0.16;
    rHipX = 0.42;
    rKneeX = 0.3;
    rHipZ = 0.16;
    hipYaw = -0.36;
    spineYaw = -0.34;
    spinePitch = baseHunch + 0.2;
    spineRoll = -0.07;
  } else {
    if (variant === 0 || role === 'Leader') {
      lHipX = -0.44;
      lKneeX = 0.48;
      lHipZ = -0.14;
      rHipX = 0.38;
      rKneeX = 0.22;
      rHipZ = 0.14;
      hipYaw = -0.24;
      spineYaw = -0.22;
      spinePitch = baseHunch - 0.05;
      spineRoll = -0.05;
    } else if (variant === 1) {
      lHipX = 0.36;
      lKneeX = 0.24;
      lHipZ = -0.14;
      rHipX = -0.52;
      rKneeX = 0.62;
      rHipZ = 0.14;
      hipYaw = 0.44;
      spineYaw = 0.38;
      spinePitch = baseHunch + 0.14;
      spineRoll = 0.08;
    } else if (variant === 2 && isSneakyHouse) {
      lHipX = -0.68;
      lKneeX = 0.98;
      lHipZ = -0.14;
      rHipX = 0.22;
      rKneeX = 0.56;
      rHipZ = 0.14;
      hipYaw = 0.18;
      spineYaw = 0.16;
      spinePitch = baseHunch + 0.3;
      spineRoll = -0.04;
    } else {
      lHipX = -0.58;
      lKneeX = 0.68;
      lHipZ = -0.12;
      rHipX = 0.48;
      rKneeX = 0.3;
      rHipZ = 0.12;
      hipYaw = -0.18;
      spineYaw = 0.24;
      spinePitch = baseHunch + 0.18;
      spineRoll = 0.05;
    }
  }

  // Keep leg stride controlled on longcoat, ragged-robe, and butcher-apron fighters so cloth never clips thighs/knees
  if (hasFlowingCloth) {
    lHipX = THREE.MathUtils.clamp(lHipX * 0.68, -0.52, 0.34);
    lKneeX = THREE.MathUtils.clamp(lKneeX * 0.72, 0.12, 0.62);
    rHipX = THREE.MathUtils.clamp(rHipX * 0.68, -0.44, 0.38);
    rKneeX = THREE.MathUtils.clamp(rKneeX * 0.72, 0.12, 0.58);
  }

  leftHipPivot.rotation.set(lHipX, 0, lHipZ);
  leftKneePivot.rotation.set(lKneeX, 0, 0);
  // Counter-rotate ankles so boots stay planted flat on the tabletop base even in deep crouch/lunge!
  leftAnklePivot.rotation.set(-(lHipX + lKneeX) * 0.85, 0, -lHipZ * 0.7);

  rightHipPivot.rotation.set(rHipX, 0, rHipZ);
  rightKneePivot.rotation.set(rKneeX, 0, 0);
  rightAnklePivot.rotation.set(-(rHipX + rKneeX) * 0.85, 0, -rHipZ * 0.7);

  // Auto-ground hips Y so the lowest planted boot sits flush at y = 0
  const thighL = legH * 0.49;
  const shinL = legH * 0.42;
  const bootH = 0.105;
  const dropL = thighL * Math.cos(lHipX) + shinL * Math.cos(lHipX + lKneeX) + bootH;
  const dropR = thighL * Math.cos(rHipX) + shinL * Math.cos(rHipX + rKneeX) + bootH;
  hipsGroup.position.y = Math.max(0.28, Math.max(dropL, dropR) - 0.02);
  hipsGroup.rotation.y = hipYaw;

  spineGroup.rotation.set(spinePitch, spineYaw, spineRoll);
  headPivot.rotation.set(
    -spinePitch * 0.78 + headPitch,
    -(hipYaw + spineYaw) * 0.88 + headYaw * 0.35,
    -spineRoll * 0.65
  );

  // --- UPPER BODY & ARM KINEMATICS (WITH EXACT 2-BONE LEFT-ARM IK ON ALL TWO-HANDED WEAPONS) ---
  if (isHeavy) {
    // Held-back braced low hip-fire heavy weapon: right arm pulled back low on pistol grip,
    // heavy chassis slung across front hip, left hand locked onto the top tubular carry handle!
    rightShoulderPivot.rotation.set(0.18, -0.22, -0.28);
    rightElbowPivot.rotation.set(-1.42, 0.0, 0.24);
    weaponMountRight.position.set(-0.01, -0.025, 0.025);
    weaponMountRight.rotation.set(1.38, -0.46, 0.08);
    solveLeftArmToForegrip(
      rig,
      weaponMountRight,
      getTwoHandedForegripLocal(primary),
      new THREE.Vector3(-0.88, -0.52, -0.25)
    );
  } else if (isLongRifle && !hasShield) {
    // Bladed sniper stance: right arm pulled back cleanly into shoulder pocket, barrel aimed forward,
    // left hand IK'd squarely under the rifle foregrip!
    rightShoulderPivot.rotation.set(-0.62, -0.34, -0.38);
    rightElbowPivot.rotation.set(-1.32, 0.0, 0.42);
    weaponMountRight.position.set(-0.02, -0.02, 0.02);
    weaponMountRight.rotation.set(1.94, -0.52, 0.08);
    solveLeftArmToForegrip(
      rig,
      weaponMountRight,
      getTwoHandedForegripLocal(primary),
      new THREE.Vector3(-0.65, -0.92, -0.15)
    );
  } else if (isPolearm) {
    // Two-handed polearm stances: right hand lower on shaft, left hand IK'd squarely onto upper haft!
    if (variant === 0) {
      // Diagonal across-chest battle guard
      rightShoulderPivot.rotation.set(-0.48, -0.24, -0.26);
      rightElbowPivot.rotation.set(-1.18, 0, 0.36);
      weaponMountRight.position.set(0, -0.02, 0.02);
      weaponMountRight.rotation.set(0.95, 0.14, 0.86);
    } else if (variant === 1) {
      // Raised high-diagonal cleave stance
      rightShoulderPivot.rotation.set(-1.35, -0.14, -0.34);
      rightElbowPivot.rotation.set(-0.86, 0, 0.32);
      weaponMountRight.position.set(0, -0.02, 0.02);
      weaponMountRight.rotation.set(0.74, 0.1, 0.72);
    } else {
      // Low executioner ready guard held back across right flank
      rightShoulderPivot.rotation.set(-0.18, -0.2, -0.24);
      rightElbowPivot.rotation.set(-1.26, 0, 0.34);
      weaponMountRight.position.set(0, -0.02, 0.02);
      weaponMountRight.rotation.set(1.18, 0.18, 0.92);
    }
    solveLeftArmToForegrip(
      rig,
      weaponMountRight,
      getTwoHandedForegripLocal(primary),
      new THREE.Vector3(-0.78, -0.82, -0.22)
    );
  } else if (twoHanded) {
    // Varied natural two-handed gun carries: across body, shouldered, held back at hip, and high-ready!
    if (variant === 0) {
      // Carried diagonally ACROSS THE CHEST (classic tactical low-ready patrol carry)
      rightShoulderPivot.rotation.set(-0.24, -0.26, -0.24);
      rightElbowPivot.rotation.set(-1.38, 0.0, 0.42);
      weaponMountRight.position.set(-0.015, -0.02, 0.02);
      weaponMountRight.rotation.set(1.56, -0.78, 0.18);
    } else if (variant === 1 || (variant === 2 && isSneakyHouse)) {
      // Bladed SHOULDERED AIMED stance (stock tucked back into shoulder, torso turned slightly)
      rightShoulderPivot.rotation.set(-0.66, -0.32, -0.36);
      rightElbowPivot.rotation.set(-1.26, 0.0, 0.42);
      weaponMountRight.position.set(-0.02, -0.02, 0.02);
      weaponMountRight.rotation.set(1.92, -0.54, 0.08);
    } else if (variant === 2) {
      // HELD-BACK HIP-FIRE / ASSAULT CARRY (right shoulder drawn back along ribcage, muzzle angled forward-left)
      rightShoulderPivot.rotation.set(0.14, -0.2, -0.26);
      rightElbowPivot.rotation.set(-1.42, 0.0, 0.28);
      weaponMountRight.position.set(-0.01, -0.025, 0.02);
      weaponMountRight.rotation.set(1.36, -0.54, 0.1);
    } else {
      // High-ready breach carry angled across upper chest
      rightShoulderPivot.rotation.set(-0.56, -0.26, -0.28);
      rightElbowPivot.rotation.set(-1.14, 0.0, 0.36);
      weaponMountRight.position.set(-0.015, -0.02, 0.02);
      weaponMountRight.rotation.set(1.66, -0.66, 0.16);
    }
    solveLeftArmToForegrip(
      rig,
      weaponMountRight,
      getTwoHandedForegripLocal(primary),
      new THREE.Vector3(-0.7, -0.9, -0.18)
    );
  } else if (hasShield) {
    // Shield-wall slam forward + weapon cocked to strike over/around shield rim!
    leftShoulderPivot.rotation.set(-1.34, 0.54, 0.22);
    leftElbowPivot.rotation.set(-0.84, 0, -0.42);
    weaponMountLeft.rotation.set(2.04, -0.32, 0.12);

    if (isMelee) {
      rightShoulderPivot.rotation.set(-2.18, 0.16, -0.44);
      rightElbowPivot.rotation.set(-0.52, 0, 0.22);
      weaponMountRight.rotation.set(1.32, 0.08, -0.18);
    } else {
      rightShoulderPivot.rotation.set(-1.44, 0.12, -0.14);
      rightElbowPivot.rotation.set(-0.24, 0, 0.1);
      weaponMountRight.rotation.set(1.66, 0.08, 0);
    }
  } else if (isMelee) {
    // EXAGGERATED ONE-HANDED MELEE: THREATENING, OVERHEAD EXECUTION, SNEAKING REVERSE-GRIP, DUELIST THRUST!
    if (variant === 0) {
      rightShoulderPivot.rotation.set(-1.56, -0.06, -0.18);
      rightElbowPivot.rotation.set(-0.18, 0, 0.08);
      weaponMountRight.rotation.set(2.15, 0.08, -0.06);
    } else if (variant === 1) {
      rightShoulderPivot.rotation.set(-2.46, 0.24, -0.52);
      rightElbowPivot.rotation.set(-0.48, 0, 0.18);
      weaponMountRight.rotation.set(1.18, 0.12, -0.26);
    } else if (variant === 2 && isSneakyHouse) {
      rightShoulderPivot.rotation.set(0.46, 0.28, -0.46);
      rightElbowPivot.rotation.set(-0.68, 0, 0.14);
      weaponMountRight.rotation.set(2.45, 0.18, -0.22);
    } else {
      rightShoulderPivot.rotation.set(-0.68, 0.36, -0.48);
      rightElbowPivot.rotation.set(-0.62, 0, 0.16);
      weaponMountRight.rotation.set(1.42, 0.22, -0.32);
    }

    if (holdingOffhand) {
      leftShoulderPivot.rotation.set(variant === 1 ? -1.42 : -0.92, -0.2, 0.38);
      leftElbowPivot.rotation.set(-0.64, 0, -0.22);
      weaponMountLeft.rotation.set(1.74, -0.14, 0.18);
    } else if (variant === 0) {
      leftShoulderPivot.rotation.set(-1.32, 0.18, 0.34);
      leftElbowPivot.rotation.set(-0.96, 0, -0.28);
    } else if (variant === 1) {
      leftShoulderPivot.rotation.set(-1.46, 0.14, 0.26);
      leftElbowPivot.rotation.set(-0.28, 0, -0.14);
    } else {
      leftShoulderPivot.rotation.set(0.42, -0.16, 0.44);
      leftElbowPivot.rotation.set(-0.56, 0, -0.22);
    }
  } else {
    // EXAGGERATED GUNSLINGER / OFFICER / STALKER PISTOL POSES
    if (variant === 0 || role === 'Leader') {
      rightShoulderPivot.rotation.set(-1.92, 0.14, -0.28);
      rightElbowPivot.rotation.set(-0.46, 0, 0.16);
      weaponMountRight.rotation.set(1.52, -0.06, -0.14);
    } else if (variant === 1) {
      rightShoulderPivot.rotation.set(-1.52, -0.18, -0.12);
      rightElbowPivot.rotation.set(-0.1, 0, 0.06);
      weaponMountRight.rotation.set(1.62, -0.12, 0);
    } else if (variant === 2 && isSneakyHouse) {
      rightShoulderPivot.rotation.set(-1.12, -0.22, -0.22);
      rightElbowPivot.rotation.set(-0.62, 0, 0.22);
      weaponMountRight.rotation.set(1.7, -0.14, 0.14);
    } else {
      rightShoulderPivot.rotation.set(-0.76, -0.12, -0.24);
      rightElbowPivot.rotation.set(-0.86, 0, 0.18);
      weaponMountRight.rotation.set(1.58, -0.08, -0.12);
    }

    if (holdingOffhand) {
      leftShoulderPivot.rotation.set(-1.38, 0.2, 0.22);
      leftElbowPivot.rotation.set(-0.34, 0, -0.14);
      weaponMountLeft.rotation.set(1.68, 0.14, 0.06);
    } else if (variant === 0 || role === 'Leader') {
      leftShoulderPivot.rotation.set(-1.54, 0.1, 0.12);
      leftElbowPivot.rotation.set(-0.1, 0, -0.06);
    } else if (variant === 1) {
      leftShoulderPivot.rotation.set(0.32, 0.16, 0.36);
      leftElbowPivot.rotation.set(-0.92, 0, -0.48);
    } else {
      leftShoulderPivot.rotation.set(0.62, -0.16, 0.32);
      leftElbowPivot.rotation.set(-0.66, 0, -0.14);
    }
  }

  // Snapshot posed joint angles so runtime walk/breathing/head-tracking layers cleanly on top
  rig.baseJoints = {
    hipsY: hipsGroup.position.y,
    lHipX: leftHipPivot.rotation.x,
    lKneeX: leftKneePivot.rotation.x,
    rHipX: rightHipPivot.rotation.x,
    rKneeX: rightKneePivot.rotation.x,
    lShoulderX: leftShoulderPivot.rotation.x,
    rShoulderX: rightShoulderPivot.rotation.x,
    spinePitch: spineGroup.rotation.x,
    spineYaw: spineGroup.rotation.y,
    headYaw: headPivot.rotation.y,
    headPitch: headPivot.rotation.x,
    isTwoHanded: twoHanded,
  };
}

export function animateMiniatureRig(
  handle: MiniatureHandle,
  elapsed: number,
  delta: number,
  isMoving: boolean,
  isStanding: boolean,
  lookYawOffset: number
) {
  const rig = handle.poseRig;
  const base = rig?.baseJoints;
  if (!rig || !base) return;

  const blend = 1 - Math.exp(-10 * delta);

  if (!isStanding) {
    // Gently hold base pose when pinned or seriously injured
    rig.leftHipPivot.rotation.x += (base.lHipX - rig.leftHipPivot.rotation.x) * blend;
    rig.leftKneePivot.rotation.x += (base.lKneeX - rig.leftKneePivot.rotation.x) * blend;
    rig.rightHipPivot.rotation.x += (base.rHipX - rig.rightHipPivot.rotation.x) * blend;
    rig.rightKneePivot.rotation.x += (base.rKneeX - rig.rightKneePivot.rotation.x) * blend;
    rig.spineGroup.rotation.x += (base.spinePitch - rig.spineGroup.rotation.x) * blend;
    rig.spineGroup.rotation.y += (base.spineYaw - rig.spineGroup.rotation.y) * blend;
    rig.headPivot.rotation.y += (base.headYaw - rig.headPivot.rotation.y) * blend;
    return;
  }

  const hasFlowingCloth =
    rig.houseId === 'delaque' ||
    rig.houseId === 'nomads' ||
    rig.houseId === 'cawdor' ||
    rig.houseId === 'corpsegrinder';

  if (isMoving) {
    // Articulated bipedal walk / tactical jog stride
    const phase = elapsed * 13.5 + handle.bobPhase;
    const stride = Math.sin(phase);
    const legAmp = hasFlowingCloth ? 0.28 : 0.44;
    const kneeAmp = hasFlowingCloth ? 0.3 : 0.48;
    const lHipTarget = base.lHipX + stride * legAmp;
    const lKneeTarget = base.lKneeX + Math.max(0, -stride) * kneeAmp;
    const rHipTarget = base.rHipX - stride * legAmp;
    const rKneeTarget = base.rKneeX + Math.max(0, stride) * kneeAmp;
    const spineYawTarget = base.spineYaw - stride * (base.isTwoHanded ? 0.055 : 0.08);
    const spinePitchTarget = base.spinePitch + 0.07 + Math.abs(stride) * 0.03;

    const strideBlend = 1 - Math.exp(-16 * delta);
    rig.leftHipPivot.rotation.x += (lHipTarget - rig.leftHipPivot.rotation.x) * strideBlend;
    rig.leftKneePivot.rotation.x += (lKneeTarget - rig.leftKneePivot.rotation.x) * strideBlend;
    rig.rightHipPivot.rotation.x += (rHipTarget - rig.rightHipPivot.rotation.x) * strideBlend;
    rig.rightKneePivot.rotation.x += (rKneeTarget - rig.rightKneePivot.rotation.x) * strideBlend;
    // Keep both arms welded to two-handed weapon foregrip/carry handle via spine sway instead of desyncing shoulders
    if (!base.isTwoHanded) {
      const lShTarget = base.lShoulderX - stride * 0.14;
      const rShTarget = base.rShoulderX + stride * 0.1;
      rig.leftShoulderPivot.rotation.x += (lShTarget - rig.leftShoulderPivot.rotation.x) * strideBlend;
      rig.rightShoulderPivot.rotation.x += (rShTarget - rig.rightShoulderPivot.rotation.x) * strideBlend;
    }
    rig.spineGroup.rotation.y += (spineYawTarget - rig.spineGroup.rotation.y) * strideBlend;
    rig.spineGroup.rotation.x += (spinePitchTarget - rig.spineGroup.rotation.x) * strideBlend;
    rig.headPivot.rotation.y += (base.headYaw - rig.headPivot.rotation.y) * strideBlend;
  } else {
    // Settle legs smoothly back to posed stance
    rig.leftHipPivot.rotation.x += (base.lHipX - rig.leftHipPivot.rotation.x) * blend;
    rig.leftKneePivot.rotation.x += (base.lKneeX - rig.leftKneePivot.rotation.x) * blend;
    rig.rightHipPivot.rotation.x += (base.rHipX - rig.rightHipPivot.rotation.x) * blend;
    rig.rightKneePivot.rotation.x += (base.rKneeX - rig.rightKneePivot.rotation.x) * blend;

    // Subtle idle breathing & shoulder rise
    const breath = Math.sin(elapsed * 2.15 + handle.bobPhase);
    const breathShift = Math.sin(elapsed * 2.15 + handle.bobPhase - 0.35);
    const spinePitchTarget = base.spinePitch + breath * 0.024;

    // Target head & upper-spine tracking (or subtle idle scan when no target locked)
    const hasLookTarget = Math.abs(lookYawOffset) > 0.005;
    const headYawTarget = hasLookTarget
      ? THREE.MathUtils.clamp(lookYawOffset * 0.72, -0.68, 0.68)
      : base.headYaw + Math.sin(elapsed * 0.7 + handle.bobPhase * 1.7) * 0.095;
    const spineYawTarget = hasLookTarget
      ? base.spineYaw + THREE.MathUtils.clamp(lookYawOffset * 0.32, -0.3, 0.3)
      : base.spineYaw + Math.sin(elapsed * 0.45 + handle.bobPhase) * 0.025;

    rig.spineGroup.rotation.x += (spinePitchTarget - rig.spineGroup.rotation.x) * blend;
    rig.spineGroup.rotation.y += (spineYawTarget - rig.spineGroup.rotation.y) * blend;
    if (!base.isTwoHanded) {
      const lShTarget = base.lShoulderX + breathShift * 0.022;
      const rShTarget = base.rShoulderX + breathShift * 0.018;
      rig.leftShoulderPivot.rotation.x += (lShTarget - rig.leftShoulderPivot.rotation.x) * blend;
      rig.rightShoulderPivot.rotation.x += (rShTarget - rig.rightShoulderPivot.rotation.x) * blend;
    }
    rig.headPivot.rotation.y += (headYawTarget - rig.headPivot.rotation.y) * blend;
  }
}

// ---------------------------------------------------------------------------
// WORLD-SPACE TACTICAL STATUS PLATE
// ---------------------------------------------------------------------------
function buildStatusPlateTexture(
  fighter: SkirmishFighter,
  selected: boolean
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 84;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 84);
    const isPlayer = fighter.team === 'player';
    const borderCol = selected
      ? '#facc15'
      : fighter.broken
      ? '#c084fc'
      : fighter.onFire
      ? '#f97316'
      : fighter.carryingLoot
      ? '#fbbf24'
      : fighter.onOverwatch
      ? '#22d3ee'
      : fighter.psychicShroud
      ? '#818cf8'
      : fighter.condition === 'seriously_injured'
      ? '#ef4444'
      : fighter.activated
      ? '#475569'
      : isPlayer
      ? '#38bdf8'
      : '#f87171';

    ctx.fillStyle =
      fighter.activated && !fighter.onOverwatch
        ? 'rgba(14, 18, 24, 0.78)'
        : 'rgba(12, 16, 22, 0.9)';
    ctx.beginPath();
    ctx.roundRect(8, 8, 240, 68, 12);
    ctx.fill();
    ctx.lineWidth = selected ? 4 : 2.5;
    ctx.strokeStyle = borderCol;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(28, 30, 7, 0, Math.PI * 2);
    ctx.fillStyle = fighter.broken
      ? '#c084fc'
      : fighter.onOverwatch
      ? '#22d3ee'
      : fighter.activated
      ? '#64748b'
      : isPlayer
      ? '#38bdf8'
      : '#ef4444';
    ctx.fill();

    const shortName = fighter.name.split(' ')[0].slice(0, 11);
    ctx.font = '700 22px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = fighter.activated && !fighter.onOverwatch ? '#94a3b8' : '#ffffff';
    ctx.fillText(shortName, 44, 30);

    let tag = fighter.activated ? 'DONE' : `${fighter.actionsRemaining}AP`;
    let tagCol = fighter.activated ? '#64748b' : '#e89b2d';
    if (fighter.broken) {
      tag = 'BRK';
      tagCol = '#d8b4fe';
    } else if (fighter.onFire) {
      tag = 'FIRE';
      tagCol = '#fb923c';
    } else if (fighter.condition === 'seriously_injured') {
      tag = 'INJ';
      tagCol = '#f87171';
    } else if (fighter.carryingLoot) {
      tag = 'LOOT';
      tagCol = '#fbbf24';
    } else if (fighter.onOverwatch) {
      tag = 'OW';
      tagCol = '#22d3ee';
    } else if (fighter.psychicShroud) {
      tag = 'SHRD';
      tagCol = '#a5b4fc';
    } else if (fighter.disarmed) {
      tag = 'DIS';
      tagCol = '#fda4af';
    } else if (fighter.stimmed) {
      tag = 'STIM';
      tagCol = '#e879f9';
    } else if (fighter.condition === 'pinned') {
      tag = 'PIN';
      tagCol = '#facc15';
    } else if (fighter.concussed) {
      tag = 'STUN';
      tagCol = '#a78bfa';
    } else if (fighter.aimed) {
      tag = 'AIM';
      tagCol = '#facc15';
    }
    ctx.font = '800 18px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillStyle = tagCol;
    ctx.fillText(tag, 236, 30);

    const maxW = Math.max(1, fighter.stats.w);
    const pipW = Math.min(36, Math.floor(196 / maxW) - 6);
    const startX = 24;
    for (let i = 0; i < maxW; i++) {
      const filled = i < fighter.currentWounds;
      ctx.fillStyle = filled
        ? isPlayer
          ? '#38bdf8'
          : '#f87171'
        : 'rgba(100, 116, 139, 0.35)';
      ctx.beginPath();
      ctx.roundRect(startX + i * (pipW + 6), 52, pipW, 11, 3);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function updateMiniatureStatusPlate(
  handle: MiniatureHandle,
  fighter: SkirmishFighter,
  selected: boolean
) {
  const key = `${fighter.name}|${fighter.currentWounds}/${fighter.stats.w}|${fighter.condition}|${fighter.activated}|${fighter.actionsRemaining}|${Boolean(fighter.onFire)}|${Boolean(fighter.concussed)}|${Boolean(fighter.aimed)}|${Boolean(fighter.onOverwatch)}|${Boolean(fighter.carryingLoot)}|${Boolean(fighter.stimmed)}|${Boolean(fighter.broken)}|${Boolean(fighter.psychicShroud)}|${Boolean(fighter.disarmed)}|${selected}`;
  if (handle.statusPlateKey === key) return;
  handle.statusPlateKey = key;
  const mat = handle.statusPlate.material as THREE.SpriteMaterial;
  mat.map?.dispose();
  mat.map = buildStatusPlateTexture(fighter, selected);
  mat.needsUpdate = true;
}

// ---------------------------------------------------------------------------
// HIGH-POLY ARTICULATED LIMB RIG BUILDERS (MORE BODY BULK, SLEEKER ARMOR)
// ---------------------------------------------------------------------------
function buildSculptedLegRig(params: {
  side: -1 | 1;
  legH: number;
  thickness: number;
  isBionic: boolean;
  armorKind: ArmorVisualKind;
  hasUndersuit: boolean;
  hasKneePad: boolean;
  geos: SculptedGeoBank;
  clothMat: THREE.Material;
  meshWeaveMat: THREE.Material;
  armorMat: THREE.Material;
  leatherMat: THREE.Material;
  bootMat: THREE.Material;
  steelMat: THREE.Material;
  darkSteelMat: THREE.Material;
  brassMat: THREE.Material;
  accentMat: THREE.Material;
}): { hipPivot: THREE.Group; kneePivot: THREE.Group; anklePivot: THREE.Group } {
  const {
    side,
    legH,
    thickness,
    isBionic,
    armorKind,
    hasUndersuit,
    hasKneePad,
    geos,
    clothMat,
    meshWeaveMat,
    armorMat,
    leatherMat,
    bootMat,
    steelMat,
    darkSteelMat,
    brassMat,
    accentMat,
  } = params;

  const isPlateLeg =
    armorKind === 'carapace' ||
    armorKind === 'squat_carapace' ||
    armorKind === 'spyrer';
  const isFurnace = armorKind === 'furnace';
  const isBodiglove = armorKind === 'bodiglove';
  const isHazard = armorKind === 'hazard_suit';
  const isMesh = armorKind === 'mesh';
  const isNone = armorKind === 'none';

  const thighL = legH * 0.49;
  const shinL = legH * 0.42;

  const hipPivot = new THREE.Group();
  const kneePivot = new THREE.Group();
  kneePivot.position.set(0, -thighL, 0);
  hipPivot.add(kneePivot);

  const anklePivot = new THREE.Group();
  anklePivot.position.set(0, -shinL, 0);
  kneePivot.add(anklePivot);

  if (isBionic) {
    const hipJoint = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.088, 28), steelMat);
    hipJoint.rotation.z = Math.PI / 2;
    const thighRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038 * thickness, 0.032 * thickness, thighL, 24),
      steelMat
    );
    thighRod.position.y = -thighL * 0.5;
    const piston = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02 * thickness, 0.02 * thickness, thighL * 0.84, 20),
      brassMat
    );
    piston.position.set(side * 0.04 * thickness, -thighL * 0.5, -0.02);
    const pistonCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.038 * thickness, 0.008, 10, 22),
      brassMat
    );
    pistonCollar.rotation.x = Math.PI / 2;
    pistonCollar.position.y = -thighL * 0.52;
    hipPivot.add(hipJoint, thighRod, piston, pistonCollar);

    const kneeDrum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052 * thickness, 0.052 * thickness, 0.1 * thickness, 28),
      brassMat
    );
    kneeDrum.rotation.z = Math.PI / 2;
    const shinStrut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032 * thickness, 0.026 * thickness, shinL, 24),
      steelMat
    );
    shinStrut.position.y = -shinL * 0.5;
    const ankleActuator = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014 * thickness, 0.014 * thickness, shinL * 0.78, 16),
      brassMat
    );
    ankleActuator.position.set(0, -shinL * 0.5, -0.036 * thickness);
    kneePivot.add(kneeDrum, shinStrut, ankleActuator);

    const mechFoot = new THREE.Mesh(geos.boot, steelMat);
    mechFoot.scale.set(0.95 * thickness, 0.92, 1.02);
    mechFoot.position.set(0, -0.105, 0);
    const toeGlow = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.022, 0.03), accentMat);
    toeGlow.position.set(0, -0.055, 0.145);
    anklePivot.add(mechFoot, toeGlow);
    return { hipPivot, kneePivot, anklePivot };
  }

  // Base leg garment reflects worn armor (bodiglove/spyrer sealed suit, mesh thermoplas weave, or woven cloth)
  const baseLegMat =
    armorKind === 'spyrer' || isBodiglove
      ? armorMat
      : isMesh
      ? meshWeaveMat
      : clothMat;

  const thigh = new THREE.Mesh(geos.thigh, baseLegMat);
  thigh.scale.set(thickness, thighL, thickness);
  thigh.castShadow = true;
  hipPivot.add(thigh);

  // Armor-specific thigh protection
  if (isPlateLeg) {
    const cuisse = new THREE.Mesh(geos.thigh, armorMat);
    cuisse.scale.set(thickness * 1.06, thighL * 0.72, thickness * 1.06);
    cuisse.position.set(0, -thighL * 0.14, 0.008);
    const cuisseTrim = new THREE.Mesh(
      new THREE.TorusGeometry(0.068 * thickness, 0.007, 8, 20),
      brassMat
    );
    cuisseTrim.rotation.x = Math.PI / 2;
    cuisseTrim.position.y = -thighL * 0.82;
    hipPivot.add(cuisse, cuisseTrim);
  } else if (isFurnace) {
    // Bolted forged front thigh plate with leather thigh strap
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(0.115 * thickness, thighL * 0.52, 0.038 * thickness),
      armorMat
    );
    slab.position.set(side * 0.015, -thighL * 0.45, 0.062 * thickness);
    const strap = new THREE.Mesh(
      new THREE.TorusGeometry(0.078 * thickness, 0.009, 8, 20),
      leatherMat
    );
    strap.rotation.x = Math.PI / 2;
    strap.position.y = -thighL * 0.48;
    hipPivot.add(slab, strap);
  } else if (isHazard) {
    // Ribbed industrial bellows rings down thigh
    for (let r = 0; r < 3; r++) {
      const rib = new THREE.Mesh(
        new THREE.TorusGeometry(0.075 * thickness, 0.011, 8, 20),
        darkSteelMat
      );
      rib.rotation.x = Math.PI / 2;
      rib.position.y = -thighL * (0.28 + r * 0.24);
      hipPivot.add(rib);
    }
  } else if (isBodiglove) {
    const techSeam = new THREE.Mesh(
      new THREE.BoxGeometry(0.016, thighL * 0.68, 0.018),
      accentMat
    );
    techSeam.position.set(side * 0.068 * thickness, -thighL * 0.48, 0.015);
    hipPivot.add(techSeam);
  } else if (!isNone) {
    // Utility thigh strap + small ammo pouch on outer thigh
    const thighStrap = new THREE.Mesh(
      new THREE.TorusGeometry(0.075 * thickness, 0.008, 8, 18),
      leatherMat
    );
    thighStrap.rotation.x = Math.PI / 2;
    thighStrap.position.y = -thighL * 0.48;
    const thighPad = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, 0.072, 0.056),
      leatherMat
    );
    thighPad.position.set(side * 0.076 * thickness, -thighL * 0.48, 0.01);
    hipPivot.add(thighStrap, thighPad);
  }

  // Armored Undersuit ballistic rib collar behind knee
  if (hasUndersuit) {
    const underKnee = new THREE.Mesh(
      new THREE.TorusGeometry(0.062 * thickness, 0.011, 8, 20),
      darkSteelMat
    );
    underKnee.rotation.x = Math.PI / 2;
    underKnee.position.y = 0.015;
    kneePivot.add(underKnee);
  }

  // Knee guard — skipped on unarmored unless asymmetric scrap pad
  if (isPlateLeg || isFurnace || isBodiglove || isHazard || isMesh || (!isNone && hasKneePad)) {
    const kneeMat = isPlateLeg || isFurnace || isBodiglove
      ? armorMat
      : isHazard
      ? darkSteelMat
      : steelMat;
    const knee = new THREE.Mesh(geos.kneeGuard, kneeMat);
    const kScale = isPlateLeg || isFurnace ? 1.04 : isMesh ? 0.85 : 0.9;
    knee.scale.setScalar(thickness * kScale);
    knee.position.set(0, -0.01, 0.064 * thickness);
    kneePivot.add(knee);

    // Knee pad mounting rivets & retention strap
    [-0.028, 0.028].forEach((rx) => {
      const stud = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), brassMat);
      stud.position.set(rx * thickness, 0.012, 0.082 * thickness);
      kneePivot.add(stud);
    });
    const kneeStrap = new THREE.Mesh(
      new THREE.TorusGeometry(0.06 * thickness, 0.007, 8, 18),
      leatherMat
    );
    kneeStrap.rotation.x = Math.PI / 2;
    kneeStrap.position.y = -0.015;
    kneePivot.add(kneeStrap);
  }

  // Sculpted calf / shin
  const shin = new THREE.Mesh(geos.shin, isPlateLeg || isBodiglove ? armorMat : baseLegMat);
  shin.scale.set(thickness, shinL, thickness);
  shin.castShadow = true;
  kneePivot.add(shin);

  if (isPlateLeg || isFurnace) {
    const greave = new THREE.Mesh(geos.greave, armorMat);
    greave.scale.set(thickness * 0.96, (shinL * 0.84) / 0.22, thickness * 0.96);
    greave.position.set(0, -shinL * 0.48, 0.068 * thickness);
    const shinTrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.02 * thickness, shinL * 0.72, 0.016),
      brassMat
    );
    shinTrim.position.set(0, -shinL * 0.48, 0.079 * thickness);
    kneePivot.add(greave, shinTrim);
  } else if (!isNone) {
    // Leather shin gaiter wrap + buckle strap
    const gaiter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056 * thickness, 0.052 * thickness, shinL * 0.44, 18),
      leatherMat
    );
    gaiter.position.y = -shinL * 0.72;
    const gaiterBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.022), brassMat);
    gaiterBuckle.position.set(side * 0.054 * thickness, -shinL * 0.68, 0.01);
    kneePivot.add(gaiter, gaiterBuckle);
  }

  // Sculpted combat boot + armored toe cap + ankle strap collar
  const boot = new THREE.Mesh(geos.boot, bootMat);
  boot.scale.set(thickness * 0.98, 0.94, 1.0);
  boot.position.set(0, -0.105, 0.0);
  boot.castShadow = true;
  const toeCap = new THREE.Mesh(
    new THREE.BoxGeometry(0.088 * thickness, 0.042, 0.075),
    isPlateLeg || isFurnace || isHazard ? steelMat : darkSteelMat
  );
  toeCap.position.set(0, -0.076, 0.11);
  const ankleCollar = new THREE.Mesh(
    new THREE.TorusGeometry(0.052 * thickness, 0.009, 8, 18),
    leatherMat
  );
  ankleCollar.rotation.x = Math.PI / 2;
  ankleCollar.position.y = -0.015;
  anklePivot.add(boot, toeCap, ankleCollar);

  return { hipPivot, kneePivot, anklePivot };
}

function buildSculptedArmRig(params: {
  side: -1 | 1;
  thickness: number;
  isBionic: boolean;
  isBareSkin: boolean;
  armorKind: ArmorVisualKind;
  hasUndersuit: boolean;
  hasArmWrap: boolean;
  isCorpseGrinder: boolean;
  geos: SculptedGeoBank;
  skinMat: THREE.Material;
  clothMat: THREE.Material;
  meshWeaveMat: THREE.Material;
  armorMat: THREE.Material;
  leatherMat: THREE.Material;
  bootMat: THREE.Material;
  steelMat: THREE.Material;
  darkSteelMat: THREE.Material;
  brassMat: THREE.Material;
  accentMat: THREE.Material;
}): { shoulderPivot: THREE.Group; elbowPivot: THREE.Group; wristPivot: THREE.Group } {
  const {
    side,
    thickness,
    isBionic,
    isBareSkin,
    armorKind,
    hasUndersuit,
    hasArmWrap,
    isCorpseGrinder,
    geos,
    skinMat,
    clothMat,
    meshWeaveMat,
    armorMat,
    leatherMat,
    bootMat,
    steelMat,
    darkSteelMat,
    brassMat,
    accentMat,
  } = params;

  const isSealedArm =
    armorKind === 'carapace' ||
    armorKind === 'squat_carapace' ||
    armorKind === 'bodiglove' ||
    armorKind === 'hazard_suit' ||
    armorKind === 'spyrer';
  const isFurnace = armorKind === 'furnace';
  const isMesh = armorKind === 'mesh';
  const isNone = armorKind === 'none';

  const upperL = 0.258;
  const foreL = 0.248;

  const shoulderPivot = new THREE.Group();
  const elbowPivot = new THREE.Group();
  elbowPivot.position.set(0, -upperL, 0);
  shoulderPivot.add(elbowPivot);

  const wristPivot = new THREE.Group();
  wristPivot.position.set(0, -foreL, 0);
  elbowPivot.add(wristPivot);

  if (isBionic) {
    const shBall = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.075, 24), steelMat);
    shBall.rotation.z = Math.PI / 2;
    const uRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.034 * thickness, 0.028 * thickness, upperL, 22),
      steelMat
    );
    uRod.position.y = -upperL * 0.5;
    const piston = new THREE.Mesh(
      new THREE.CylinderGeometry(0.017 * thickness, 0.017 * thickness, upperL * 0.82, 18),
      brassMat
    );
    piston.position.set(side * 0.032, -upperL * 0.5, -0.015);
    shoulderPivot.add(shBall, uRod, piston);

    const elbDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.072, 24), brassMat);
    elbDrum.rotation.z = Math.PI / 2;
    const fRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03 * thickness, 0.025 * thickness, foreL, 22),
      steelMat
    );
    fRod.position.y = -foreL * 0.5;
    const servoRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.034 * thickness, 0.007, 10, 22),
      brassMat
    );
    servoRing.rotation.x = Math.PI / 2;
    servoRing.position.y = -foreL * 0.44;
    const node = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.03), accentMat);
    node.position.set(side * 0.025, -foreL * 0.5, 0.015);
    elbowPivot.add(elbDrum, fRod, servoRing, node);

    const hand = new THREE.Mesh(geos.hand, steelMat);
    hand.scale.setScalar(thickness);
    wristPivot.add(hand);
    return { shoulderPivot, elbowPivot, wristPivot };
  }

  // Armor-aware upper arm material: sealed suits cover arms, furnace shows muscular skin on bare-arm houses!
  const upperArmMat = isSealedArm
    ? armorKind === 'hazard_suit'
      ? clothMat
      : armorMat
    : isBareSkin
    ? skinMat
    : isMesh
    ? meshWeaveMat
    : clothMat;

  const upper = new THREE.Mesh(geos.upperArm, upperArmMat);
  upper.scale.set(thickness, upperL, thickness);
  upper.castShadow = true;
  shoulderPivot.add(upper);

  // Bicep strap / ribbed hazard bellows / undersuit cuff
  if (armorKind === 'hazard_suit') {
    for (let r = 0; r < 2; r++) {
      const rib = new THREE.Mesh(
        new THREE.TorusGeometry(0.056 * thickness, 0.01, 8, 18),
        darkSteelMat
      );
      rib.rotation.x = Math.PI / 2;
      rib.position.y = -upperL * (0.4 + r * 0.3);
      shoulderPivot.add(rib);
    }
  } else if (hasUndersuit || isBareSkin || isFurnace) {
    const bicepBand = new THREE.Mesh(
      new THREE.TorusGeometry(0.054 * thickness, 0.009, 8, 18),
      isCorpseGrinder ? steelMat : leatherMat
    );
    bicepBand.rotation.x = Math.PI / 2;
    bicepBand.position.y = -upperL * 0.52;
    shoulderPivot.add(bicepBand);
  }

  // Sculpted elbow guard + hinge pin
  if (!isNone || hasUndersuit) {
    const elbowGuard = new THREE.Mesh(
      geos.kneeGuard,
      isSealedArm || isFurnace ? armorMat : bootMat
    );
    elbowGuard.scale.setScalar(thickness * (isSealedArm ? 0.72 : 0.6));
    elbowGuard.position.set(0, 0, -0.042 * thickness);
    elbowPivot.add(elbowGuard);
  }

  // Forearm material adapts to worn armor
  const foreMat =
    isSealedArm || isFurnace
      ? armorKind === 'hazard_suit'
        ? clothMat
        : armorMat
      : hasArmWrap
      ? leatherMat
      : upperArmMat;
  const fore = new THREE.Mesh(geos.forearm, foreMat);
  fore.scale.set(thickness, foreL, thickness);
  fore.castShadow = true;
  elbowPivot.add(fore);

  // Armor-specific forearm vambraces, hazard bellows, Corpse Grinder butcher chains, or wrist auspex
  if (!isNone) {
    const vambrace = new THREE.Mesh(
      geos.vambrace,
      isSealedArm || isFurnace ? armorMat : isMesh ? meshWeaveMat : steelMat
    );
    vambrace.scale.set(
      thickness * 0.92,
      (foreL * (isSealedArm || isFurnace ? 0.64 : 0.48)) / 0.155,
      thickness * 0.92
    );
    vambrace.position.set(0, -foreL * 0.56, 0.048 * thickness);
    elbowPivot.add(vambrace);
  }

  if (isCorpseGrinder) {
    // Butcher slaughter-chains wrapped tightly around forearms!
    for (let c = 0; c < 3; c++) {
      const chainRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.048 * thickness, 0.008, 8, 18),
        steelMat
      );
      chainRing.rotation.x = Math.PI / 2 + 0.14;
      chainRing.position.y = -foreL * (0.38 + c * 0.2);
      elbowPivot.add(chainRing);
    }
  } else if (side === -1 && (armorKind === 'bodiglove' || armorKind === 'carapace' || armorKind === 'spyrer' || armorKind === 'squat_carapace')) {
    // Tactical glowing wrist auspex / environmental data-pad on left forearm
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.068, 0.022), darkSteelMat);
    pad.position.set(-0.042 * thickness, -foreL * 0.64, 0.02);
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.042, 0.026), accentMat);
    screen.position.set(-0.042 * thickness, -foreL * 0.64, 0.021);
    elbowPivot.add(pad, screen);
  }

  const wristTrim = new THREE.Mesh(
    new THREE.TorusGeometry(0.042 * thickness, 0.007, 8, 18),
    isSealedArm || isFurnace ? brassMat : leatherMat
  );
  wristTrim.rotation.x = Math.PI / 2;
  wristTrim.position.y = -foreL * 0.88;
  elbowPivot.add(wristTrim);

  // Sculpted 5-digit gripping hand (with subtle dorsal gauntlet plate for heavy armor)
  const hand = new THREE.Mesh(
    geos.hand,
    isSealedArm || isFurnace ? armorMat : bootMat
  );
  hand.scale.set(side * thickness * 0.96, thickness * 0.96, thickness * 0.96);
  wristPivot.add(hand);
  if (isSealedArm || isFurnace) {
    const knucklePlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.044 * thickness, 0.022, 0.018 * thickness),
      brassMat
    );
    knucklePlate.position.set(side * 0.008, -0.01, -0.022 * thickness);
    wristPivot.add(knucklePlate);
  }

  return { shoulderPivot, elbowPivot, wristPivot };
}

// ---------------------------------------------------------------------------
// HIGH-POLY INDUSTRIAL BASE STORYTELLING PROPS (MULTI-ELEMENT KITBASH)
// ---------------------------------------------------------------------------
function buildBaseStorytelling(
  decorIndex: number,
  baseRadius: number,
  steelMat: THREE.Material,
  brassMat: THREE.Material,
  darkMat: THREE.Material,
  geos: SculptedGeoBank
): THREE.Group {
  const g = new THREE.Group();
  const y = 0.088;

  if (decorIndex === 0) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.28, 28), steelMat);
    pipe.rotation.z = Math.PI / 2;
    pipe.rotation.y = 0.45;
    pipe.position.set(-baseRadius * 0.44, y + 0.03, baseRadius * 0.36);
    const pipe2 = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 20), brassMat);
    pipe2.rotation.z = Math.PI / 2;
    pipe2.rotation.y = 0.45;
    pipe2.position.set(-baseRadius * 0.36, y + 0.02, baseRadius * 0.48);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.012, 12, 24), brassMat);
    ring.rotation.y = 0.45 + Math.PI / 2;
    ring.position.set(-baseRadius * 0.34, y + 0.03, baseRadius * 0.31);
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 0.11), darkMat);
    clamp.rotation.y = 0.45;
    clamp.position.set(-baseRadius * 0.48, y + 0.022, baseRadius * 0.38);
    g.add(pipe, pipe2, ring, clamp);
  } else if (decorIndex === 1) {
    const rockA = new THREE.Mesh(new THREE.DodecahedronGeometry(0.075, 2), darkMat);
    rockA.scale.set(1.2, 0.6, 0.9);
    rockA.position.set(baseRadius * 0.44, y + 0.03, -baseRadius * 0.36);
    const rockB = new THREE.Mesh(new THREE.DodecahedronGeometry(0.048, 2), steelMat);
    rockB.scale.set(1.0, 0.5, 1.1);
    rockB.position.set(baseRadius * 0.3, y + 0.018, -baseRadius * 0.44);
    const rebar = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 10), brassMat);
    rebar.rotation.z = 1.1;
    rebar.position.set(baseRadius * 0.48, y + 0.05, -baseRadius * 0.32);
    const rockC = new THREE.Mesh(new THREE.DodecahedronGeometry(0.032, 1), darkMat);
    rockC.position.set(-baseRadius * 0.38, y + 0.014, baseRadius * 0.42);
    g.add(rockA, rockB, rebar, rockC);
  } else if (decorIndex === 2) {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.018, 0.17), steelMat);
    plate.rotation.y = 0.35;
    plate.position.set(baseRadius * 0.34, y + 0.008, baseRadius * 0.36);
    const tread = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.022, 0.04), darkMat);
    tread.rotation.y = 0.35;
    tread.position.set(baseRadius * 0.34, y + 0.012, baseRadius * 0.36);
    g.add(plate, tread);
    for (let i = 0; i < 5; i++) {
      const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.034, 14), brassMat);
      shell.rotation.z = Math.PI / 2;
      shell.rotation.y = i * 1.15;
      shell.position.set(-baseRadius * 0.38 + i * 0.04, y + 0.01, baseRadius * 0.4 - i * 0.026);
      g.add(shell);
    }
  } else if (decorIndex === 3) {
    const girder = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.032, 0.072), darkMat);
    girder.rotation.y = -0.5;
    girder.position.set(-baseRadius * 0.36, y + 0.016, -baseRadius * 0.36);
    const flange = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.012, 0.105), steelMat);
    flange.rotation.y = -0.5;
    flange.position.set(-baseRadius * 0.36, y + 0.032, -baseRadius * 0.36);
    const skull = new THREE.Mesh(
      geos.skullCharm,
      new THREE.MeshStandardMaterial({ color: 0xd8d0c0, roughness: 0.72 })
    );
    skull.scale.setScalar(1.25);
    skull.position.set(baseRadius * 0.44, y + 0.038, baseRadius * 0.28);
    skull.rotation.set(-0.2, -0.6, 0.2);
    g.add(girder, flange, skull);
  } else {
    const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.022, 28), darkMat);
    hatch.position.set(-baseRadius * 0.36, y + 0.01, -baseRadius * 0.36);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 12, 24), brassMat);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(-baseRadius * 0.36, y + 0.03, -baseRadius * 0.36);
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 10), steelMat);
    spoke.rotation.z = Math.PI / 2;
    spoke.position.set(-baseRadius * 0.36, y + 0.03, -baseRadius * 0.36);
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.026, 0.055), steelMat);
    curb.rotation.y = 0.6;
    curb.position.set(baseRadius * 0.38, y + 0.013, baseRadius * 0.34);
    g.add(hatch, wheel, spoke, curb);
  }
  return g;
}

// ---------------------------------------------------------------------------
// MOUNT & STOW EQUIPMENT HELPER
// ---------------------------------------------------------------------------
function mountFighterWeaponsAndPose(
  handle: Pick<
    MiniatureHandle,
    'weaponMountRight' | 'weaponMountLeft' | 'accentHex' | 'poseRig'
  >,
  fighter: SkirmishFighter
) {
  const rig = handle.poseRig;
  if (!rig) return;

  const clearGroup = (g: THREE.Group) => {
    while (g.children.length > 0) g.remove(g.children[0]);
  };
  clearGroup(handle.weaponMountRight);
  clearGroup(handle.weaponMountLeft);
  clearGroup(rig.backSlingMount);
  clearGroup(rig.hipHolsterMount);
  clearGroup(rig.hipSheathMount);

  const primary =
    fighter.weapons.find((w) => w.id === fighter.selectedWeaponId) || fighter.weapons[0];
  const others = fighter.weapons.filter((w) => w.id !== primary?.id);
  const hasShield = Boolean(fighter.wargear?.includes('assault_shield'));
  const isSpyrer = fighter.houseId === 'spyrers';
  const isCleanMetal = isSpyrer || fighter.houseId === 'enforcers';
  const twoHanded = isTwoHandedWeapon(primary, hasShield);

  if (primary) {
    handle.weaponMountRight.add(
      buildWeaponMesh(primary, handle.accentHex, fighter.attachments, isCleanMetal)
    );
  }

  let holdingOffhand = false;
  let offhandConsumedId: string | null = null;

  if (hasShield) {
    handle.weaponMountLeft.add(buildAssaultShieldMesh(handle.accentHex, isSpyrer));
    holdingOffhand = true;
  } else if (!twoHanded && others.length > 0) {
    const oneHandSecondary = others.find(
      (w) =>
        w.category === 'Pistol' ||
        (w.category === 'Melee' && !TWO_HANDED_MELEE_IDS.has(w.id))
    );
    if (oneHandSecondary && !rig.preferStowedOffhand) {
      const offMesh = buildWeaponMesh(oneHandSecondary, handle.accentHex, [], isCleanMetal);
      offMesh.scale.setScalar(0.92);
      handle.weaponMountLeft.add(offMesh);
      holdingOffhand = true;
      offhandConsumedId = oneHandSecondary.id;
    }
  }

  let backUsed = false;
  let holsterUsed = false;
  let sheathUsed = false;

  const surf = getSurfaceTextureBank();
  const leatherStrapMat = new THREE.MeshStandardMaterial({
    color: 0x3f2617,
    map: surf.leatherMap,
    bumpMap: surf.leatherBump,
    bumpScale: 0.016,
    roughness: 0.8,
  });
  const buckleBrassMat = new THREE.MeshStandardMaterial({
    color: isCleanMetal ? 0xc99642 : 0x9b773c,
    map: surf.metalMap,
    bumpMap: surf.metalBump,
    bumpScale: isCleanMetal ? 0.008 : 0.015,
    metalness: isCleanMetal ? 0.85 : 0.6,
    roughness: isCleanMetal ? 0.28 : 0.56,
  });

  for (const w of others) {
    if (w.id === offhandConsumedId) continue;
    if (w.category === 'Grenade') continue;

    if (
      (w.category === 'Ranged' ||
        w.category === 'Heavy' ||
        TWO_HANDED_MELEE_IDS.has(w.id)) &&
      !backUsed
    ) {
      const slung = buildWeaponMesh(w, handle.accentHex, [], isCleanMetal);
      slung.scale.setScalar(0.84);
      slung.position.set(0.02, -0.04, -0.04);
      slung.rotation.set(Math.PI * 0.44, 0.18, 0.56);
      const slingStrap = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, 0.42, 0.015),
        leatherStrapMat
      );
      slingStrap.rotation.z = -0.56;
      slingStrap.position.set(0, 0.02, 0.02);
      const slingBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.03, 0.022), buckleBrassMat);
      slingBuckle.position.set(-0.04, 0.07, 0.024);
      rig.backSlingMount.add(slung, slingStrap, slingBuckle);
      backUsed = true;
    } else if (w.category === 'Pistol' && !holsterUsed) {
      const holsterBody = new THREE.Mesh(
        new THREE.BoxGeometry(0.064, 0.16, 0.09),
        leatherStrapMat
      );
      holsterBody.position.set(0.02, -0.08, 0);
      holsterBody.rotation.z = -0.14;
      const holsterFlap = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, 0.095), leatherStrapMat);
      holsterFlap.position.set(0.024, -0.01, 0.005);
      const snap = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.014, 10), buckleBrassMat);
      snap.rotation.z = Math.PI / 2;
      snap.position.set(0.056, -0.015, 0.02);
      const stowedPistol = buildWeaponMesh(w, handle.accentHex, [], isCleanMetal);
      stowedPistol.scale.setScalar(0.76);
      stowedPistol.position.set(0.02, 0.0, 0.02);
      stowedPistol.rotation.set(Math.PI * 0.48, 0, -0.14);
      rig.hipHolsterMount.add(holsterBody, holsterFlap, snap, stowedPistol);
      holsterUsed = true;
    } else if (w.category === 'Melee' && !sheathUsed) {
      const scabbard = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.34, 0.07),
        leatherStrapMat
      );
      scabbard.position.set(-0.02, -0.1, -0.08);
      scabbard.rotation.x = -0.72;
      const chape = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.05, 0.074), buckleBrassMat);
      chape.position.set(-0.02, -0.22, -0.18);
      chape.rotation.x = -0.72;
      const stowedBlade = buildWeaponMesh(w, handle.accentHex, [], isCleanMetal);
      stowedBlade.scale.setScalar(0.78);
      stowedBlade.position.set(-0.02, 0.02, 0.04);
      stowedBlade.rotation.set(Math.PI - 0.72, 0, 0.12);
      rig.hipSheathMount.add(scabbard, chape, stowedBlade);
      sheathUsed = true;
    }
  }

  applyDynamicPose(
    rig,
    handle.weaponMountRight,
    handle.weaponMountLeft,
    primary,
    hasShield,
    holdingOffhand
  );
}

// ---------------------------------------------------------------------------
// MAIN FIGHTER MINIATURE FACTORY (~4X POLY, BULKIER BODIES, SLEEK ARMOR, EXAGGERATED POSES)
// ---------------------------------------------------------------------------
export function createFighterMiniature(
  fighter: SkirmishFighter,
  baseAlbedoTex?: THREE.CanvasTexture
): MiniatureHandle {
  const house = HOUSES[fighter.houseId];
  const profile = HOUSE_PROFILES[fighter.houseId];
  const geos = getSculptGeo();
  const traits = makeFighterTraits(fighter, profile);
  const rng = createRng(hashString(`mat|${fighter.id}|${fighter.name}`));

  const group = new THREE.Group();
  group.userData.fighterId = fighter.id;
  group.userData.kind = 'fighter';

  const isLeader = fighter.role === 'Leader';
  const isChampion = fighter.role === 'Champion';
  const isSpecialist = fighter.role === 'Specialist';
  const isJuve = fighter.role === 'Juve';
  const isProspect = fighter.role === 'Prospect';
  const isBruteRole = fighter.role === 'Brute';

  const isSpyrer = fighter.houseId === 'spyrers';
  const isCorpseGrinder = fighter.houseId === 'corpsegrinder';
  const isGoliath = fighter.houseId === 'goliath';
  const armorId = fighter.armorId || house.defaultArmor || 'flak';
  const spyrerRig = isSpyrer
    ? inferFighterSpyrerRig({
        armorId,
        weapons: fighter.weapons.map((w) => w.id),
      })
    : null;
  const rigStyle = spyrerRig ? SPYRER_RIG_OVERRIDES[spyrerRig] : null;

  const armorKind = resolveArmorKind(armorId, isSpyrer, isBruteRole);
  const isHeavyArmor =
    armorKind === 'carapace' ||
    armorKind === 'furnace' ||
    armorKind === 'squat_carapace' ||
    armorKind === 'spyrer' ||
    isBruteRole;
  const isUnarmored = armorKind === 'none';

  const bionics = fighter.bionics || [];
  const hasBionicEye = bionics.includes('bionic_eye') || bionics.includes('ocular_cyber');
  const hasBionicArm = bionics.includes('bionic_arm') || bionics.includes('torsonic_cyber');
  const hasBionicLeg = bionics.includes('bionic_leg') || bionics.includes('motive_cyber');
  const wargear = fighter.wargear || [];
  const hasRespirator = wargear.includes('respirator');
  const hasPhotoGoggles = wargear.includes('photo_goggles');
  const hasRefractor = wargear.includes('refractor_field');
  const hasGrapple = wargear.includes('grapple_launcher');
  const hasSuspensors = wargear.includes('suspensors');
  const hasUndersuit = wargear.includes('armored_undersuit');

  const roleHeight = isBruteRole
    ? 1.3
    : isLeader
    ? 1.1
    : isChampion
    ? 1.06
    : isSpecialist
    ? 1.02
    : isProspect
    ? 0.99
    : isJuve
    ? 0.91
    : 1.0;
  const roleWidth = isBruteRole ? 1.24 : isLeader ? 1.06 : isJuve ? 0.92 : 1.0;

  const heightScale =
    profile.avgHeight * (rigStyle?.heightMult ?? 1.0) * roleHeight * traits.heightMult;
  const widthScale =
    profile.avgWidth * (rigStyle?.widthMult ?? 1.0) * roleWidth * traits.widthMult;

  const baseRadius = isBruteRole
    ? 0.58
    : isLeader
    ? 0.46
    : profile.avgWidth > 1.2
    ? 0.44
    : 0.4;

  // --- PRO-PAINTED TABLETOP MINIATURE SHADER ('EAVY METAL ZENITHAL + EDGE HIGHLIGHT + CAVITY WASH) ---
  // Injects subtle top-down zenithal sculpt contrast, curvature edge-drybrush, crevice darkening & grazing rim
  // into MeshStandardMaterial while preserving full PBR shadows, normal maps, and RoomEnvironment reflections.
  const applyMiniPaintShader = (
    mat: THREE.MeshStandardMaterial,
    zenStrength = 0.42,
    edgeStrength = 0.58,
    rimStrength = 0.24
  ): THREE.MeshStandardMaterial => {
    mat.vertexColors = true;
    const key = `mini_paint_ao_${Math.round(zenStrength * 100)}_${Math.round(edgeStrength * 100)}_${Math.round(rimStrength * 100)}`;
    mat.customProgramCacheKey = () => key;
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vMiniWorldNormal;
varying vec3 vMiniViewPos;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
vMiniWorldNormal = normalize((modelMatrix * vec4(objectNormal, 0.0)).xyz);
vMiniViewPos = -mvPosition.xyz;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vMiniWorldNormal;
varying vec3 vMiniViewPos;`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
{
  vec3 miniWN = normalize(vMiniWorldNormal);
  float zen = clamp(miniWN.y * 0.5 + 0.5, 0.0, 1.0);
  float zenMul = mix(1.0 - ${zenStrength.toFixed(3)} * 0.54, 1.0 + ${zenStrength.toFixed(3)} * 0.34, smoothstep(0.14, 0.90, zen));
  vec3 dNdx = dFdx(miniWN);
  vec3 dNdy = dFdy(miniWN);
  float curv = clamp((length(dNdx) + length(dNdy)) * 1.15, 0.0, 1.0);
  float edgeHighlight = smoothstep(0.16, 0.68, curv) * ${edgeStrength.toFixed(3)} * (0.42 + 0.58 * zen);
  float cavityShade = smoothstep(0.04, 0.32, curv) * (1.0 - zen) * ${edgeStrength.toFixed(3)} * 0.48;
  diffuseColor.rgb = diffuseColor.rgb * (zenMul - cavityShade) + vec3(edgeHighlight * 0.26);
}`
        )
        .replace(
          '#include <dithering_fragment>',
          `{
  vec3 miniVD = normalize(vMiniViewPos);
  float rimDot = 1.0 - clamp(abs(dot(normalize(vNormal), miniVD)), 0.0, 1.0);
  float miniRim = pow(rimDot, 2.8) * ${rimStrength.toFixed(3)};
  gl_FragColor.rgb += mix(vec3(0.42, 0.62, 0.84), vec3(0.96, 0.78, 0.54), clamp(vMiniWorldNormal.y * 0.5 + 0.5, 0.0, 1.0)) * miniRim;
}
#include <dithering_fragment>`
        );
    };
    return mat;
  };

  // --- CURATED 4-TONE HOUSE PBR MATERIALS WITH TANGENT-SPACE NORMAL MAPS & MINIATURE SHADING ---
  const surf = getSurfaceTextureBank();
  const baseArmorHex = rigStyle?.armorHex ?? profile.armorHex;
  const baseTrimHex = rigStyle?.trimHex ?? profile.trimHex;
  const baseAccentHex = rigStyle?.accentHex ?? profile.accentHex;
  const isCleanMetal = isSpyrer || fighter.houseId === 'enforcers';
  const isOrlock = fighter.houseId === 'orlock';
  const orlockHasHazard = isOrlock && (traits.poseSeed % 10) < 6;

  const baseArmorRough = isSpyrer
    ? 0.22
    : armorKind === 'carapace' || armorKind === 'squat_carapace'
    ? Math.max(0.22, profile.armorRoughness - 0.08)
    : armorKind === 'furnace'
    ? 0.46
    : profile.armorRoughness;
  const baseArmorMetal = isSpyrer
    ? 0.88
    : armorKind === 'furnace' || armorKind === 'carapace' || armorKind === 'squat_carapace'
    ? Math.min(0.88, profile.armorMetalness + 0.1)
    : profile.armorMetalness;

  const armorMat = applyMiniPaintShader(
    new THREE.MeshStandardMaterial({
      color: isCleanMetal
        ? jitterHex(baseArmorHex, 0.015, 0.06, 0.04, rng)
        : jitterHex(baseArmorHex, 0.015, 0.06, 0.04, rng).lerp(new THREE.Color(0x2e2a25), 0.14),
      map: surf.armorMap,
      normalMap: surf.armorNormal,
      normalScale: new THREE.Vector2(isSpyrer ? 0.55 : isCleanMetal ? 0.95 : 1.24, isSpyrer ? 0.55 : isCleanMetal ? 0.95 : 1.24),
      roughness: isCleanMetal ? baseArmorRough : Math.min(0.84, baseArmorRough + 0.15),
      metalness: isCleanMetal ? baseArmorMetal : baseArmorMetal * 0.76,
    }),
    0.46,
    0.72,
    0.26
  );
  const meshWeaveMat = applyMiniPaintShader(
    new THREE.MeshStandardMaterial({
      color: jitterHex(baseArmorHex, 0.015, 0.06, 0.04, rng).lerp(
        new THREE.Color(isCleanMetal ? 0x526072 : 0x44423f),
        0.34
      ),
      map: surf.fabricMap,
      normalMap: surf.fabricNormal,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughness: isCleanMetal ? 0.44 : 0.62,
      metalness: isCleanMetal ? 0.52 : 0.36,
    }),
    0.44,
    0.65,
    0.24
  );
  const trimMat = applyMiniPaintShader(
    new THREE.MeshStandardMaterial({
      color:
        isCorpseGrinder || isCleanMetal
          ? jitterHex(baseTrimHex, 0.015, 0.05, 0.04, rng)
          : jitterHex(baseTrimHex, 0.015, 0.05, 0.04, rng).lerp(new THREE.Color(0x4a3b26), 0.24),
      map: isCorpseGrinder ? surf.armorMap : surf.metalMap,
      normalMap: isCorpseGrinder ? surf.armorNormal : surf.metalNormal,
      normalScale: new THREE.Vector2(isCleanMetal ? 0.85 : 1.18, isCleanMetal ? 0.85 : 1.18),
      roughness: isCorpseGrinder ? 0.66 : isCleanMetal ? 0.28 : 0.54,
      metalness: isCorpseGrinder ? 0.18 : isCleanMetal ? 0.86 : 0.6,
    }),
    0.4,
    0.74,
    0.28
  );
  const clothMat = applyMiniPaintShader(
    new THREE.MeshStandardMaterial({
      color: jitterHex(profile.clothHex, 0.022, 0.08, 0.055, rng),
      map: surf.fabricMap,
      normalMap: surf.fabricNormal,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughness: 0.86,
      metalness: 0.05,
    }),
    0.5,
    0.58,
    0.22
  );
  const leatherMat = applyMiniPaintShader(
    new THREE.MeshStandardMaterial({
      color: jitterHex(profile.leatherHex, 0.018, 0.07, 0.05, rng),
      map: surf.leatherMap,
      normalMap: surf.leatherNormal,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughness: 0.76,
      metalness: 0.12,
    }),
    0.46,
    0.64,
    0.24
  );
  const accentMat = new THREE.MeshStandardMaterial({
    color: baseAccentHex,
    emissive: baseAccentHex,
    emissiveIntensity: isSpyrer ? 1.55 : 1.25,
    roughness: 0.22,
    metalness: 0.3,
  });
  const skinMat = applyMiniPaintShader(
    new THREE.MeshStandardMaterial({
      color: jitterHex(traits.skinHex, 0.01, 0.04, 0.035, rng),
      map: surf.skinMap,
      normalMap: surf.skinNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.68,
      metalness: 0.03,
    }),
    0.52,
    0.44,
    0.2
  );
  const hairMat = applyMiniPaintShader(
    new THREE.MeshStandardMaterial({
      color: jitterHex(traits.hairHex, 0.02, 0.06, 0.05, rng),
      normalMap: surf.fabricNormal,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughness: 0.62,
      metalness: 0.08,
    }),
    0.48,
    0.62,
    0.24
  );
  const bootMat = applyMiniPaintShader(
    new THREE.MeshStandardMaterial({
      color: 0x1b2028,
      map: surf.leatherMap,
      normalMap: surf.leatherNormal,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughness: isCleanMetal ? 0.58 : 0.72,
      metalness: isCleanMetal ? 0.28 : 0.18,
    }),
    0.42,
    0.66,
    0.24
  );
  const steelMat = applyMiniPaintShader(
    new THREE.MeshStandardMaterial({
      color: isCleanMetal
        ? profile.metalHex
        : new THREE.Color(profile.metalHex).lerp(new THREE.Color(0x4d4a46), 0.38),
      map: surf.metalMap,
      normalMap: surf.metalNormal,
      normalScale: new THREE.Vector2(isCleanMetal ? 0.9 : 1.28, isCleanMetal ? 0.9 : 1.28),
      roughness: isCleanMetal ? 0.28 : 0.58,
      metalness: isCleanMetal ? 0.86 : 0.54,
    }),
    0.38,
    0.76,
    0.3
  );
  const darkSteelMat = applyMiniPaintShader(
    new THREE.MeshStandardMaterial({
      color: isCleanMetal ? 0x262d38 : 0x242221,
      map: surf.metalMap,
      normalMap: surf.metalNormal,
      normalScale: new THREE.Vector2(isCleanMetal ? 0.95 : 1.28, isCleanMetal ? 0.95 : 1.28),
      roughness: isCleanMetal ? 0.42 : 0.68,
      metalness: isCleanMetal ? 0.76 : 0.44,
    }),
    0.42,
    0.72,
    0.28
  );
  const boneMat = applyMiniPaintShader(
    new THREE.MeshStandardMaterial({
      color: 0xd9ceb8,
      map: surf.armorMap,
      normalMap: surf.armorNormal,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.66,
      metalness: 0.06,
    }),
    0.5,
    0.66,
    0.22
  );
  const orlockHazardMat = isOrlock
    ? applyMiniPaintShader(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: getHazardStripeTexture(),
          normalMap: surf.armorNormal,
          normalScale: new THREE.Vector2(1.1, 1.1),
          roughness: 0.66,
          metalness: 0.2,
        }),
        0.44,
        0.68,
        0.24
      )
    : armorMat;
  const orlockSafetyVestMat = isOrlock
    ? applyMiniPaintShader(
        new THREE.MeshStandardMaterial({
          color: jitterHex(0xcf8e1a, 0.015, 0.06, 0.04, rng),
          map: surf.fabricMap,
          normalMap: surf.fabricNormal,
          normalScale: new THREE.Vector2(1.15, 1.15),
          roughness: 0.82,
          metalness: 0.05,
        }),
        0.48,
        0.6,
        0.22
      )
    : clothMat;

  const isCawdor = fighter.houseId === 'cawdor';
  const cawdorRagPatchMat = isCawdor
    ? applyMiniPaintShader(
        new THREE.MeshStandardMaterial({
          color: jitterHex(traits.pauldronStyle % 2 === 0 ? 0x8c7b61 : 0x6b2f24, 0.025, 0.08, 0.06, rng),
          map: surf.fabricMap,
          normalMap: surf.fabricNormal,
          normalScale: new THREE.Vector2(1.4, 1.4),
          roughness: 0.95,
          metalness: 0.02,
        }),
        0.52,
        0.64,
        0.22
      )
    : clothMat;
  const cawdorSootRagMat = isCawdor
    ? applyMiniPaintShader(
        new THREE.MeshStandardMaterial({
          color: jitterHex(0x3a322c, 0.02, 0.06, 0.05, rng),
          map: surf.fabricMap,
          normalMap: surf.fabricNormal,
          normalScale: new THREE.Vector2(1.45, 1.45),
          roughness: 0.96,
          metalness: 0.02,
        }),
        0.52,
        0.66,
        0.22
      )
    : clothMat;
  const cawdorParchmentMat = isCawdor
    ? applyMiniPaintShader(
        new THREE.MeshStandardMaterial({
          color: 0xeadbc0,
          map: surf.fabricMap,
          normalMap: surf.fabricNormal,
          normalScale: new THREE.Vector2(0.75, 0.75),
          roughness: 0.88,
          metalness: 0.02,
          side: THREE.DoubleSide,
        }),
        0.4,
        0.48,
        0.2
      )
    : boneMat;
  const cawdorWaxSealMat = isCawdor
    ? new THREE.MeshStandardMaterial({
        color: 0x991b1b,
        roughness: 0.42,
        metalness: 0.06,
      })
    : trimMat;
  const cawdorRopeMat = isCawdor
    ? applyMiniPaintShader(
        new THREE.MeshStandardMaterial({
          color: 0xa6895f,
          map: surf.fabricMap,
          normalMap: surf.fabricNormal,
          normalScale: new THREE.Vector2(1.35, 1.35),
          roughness: 0.94,
          metalness: 0.02,
        }),
        0.5,
        0.64,
        0.2
      )
    : leatherMat;
  const cawdorCandleWaxMat = isCawdor
    ? new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        roughness: 0.64,
        metalness: 0.02,
      })
    : boneMat;
  const cawdorFlameMat = isCawdor
    ? new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf97316,
        emissiveIntensity: 2.2,
        roughness: 0.2,
      })
    : accentMat;

  // Helper: stamped crimson wax purity seal with dual fluttering parchment litany strips
  const addCawdorPuritySeal = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    rotY = 0,
    stripLen = 0.14
  ) => {
    const sealGrp = new THREE.Group();
    sealGrp.position.set(x, y, z);
    sealGrp.rotation.y = rotY;
    const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 0.012, 14), cawdorWaxSealMat);
    wax.rotation.x = Math.PI / 2;
    sealGrp.add(wax);
    [-0.008, 0.008].forEach((sx, i) => {
      const len = stripLen * (i === 0 ? 1.0 : 0.78);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.018, len, 0.004), cawdorParchmentMat);
      strip.position.set(sx, -len * 0.52, -0.003);
      strip.rotation.z = i === 0 ? -0.14 : 0.18;
      strip.rotation.x = -0.1;
      sealGrp.add(strip);
    });
    parent.add(sealGrp);
  };

  // Helper: dripping tallow votive candle with warm flickering flame tongue
  const addCawdorVotiveCandle = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    h = 0.095,
    rad = 0.014
  ) => {
    const wax = new THREE.Mesh(
      new THREE.CylinderGeometry(rad * 0.88, rad * 1.15, h, 16),
      cawdorCandleWaxMat
    );
    wax.position.set(x, y + h * 0.5, z);
    const dripPool = new THREE.Mesh(
      new THREE.CylinderGeometry(rad * 1.45, rad * 1.65, 0.014, 14),
      cawdorCandleWaxMat
    );
    dripPool.position.set(x, y + 0.006, z);
    const wick = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.014, 6), darkSteelMat);
    wick.position.set(x, y + h + 0.006, z);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(rad * 1.05, 0.046, 14), cawdorFlameMat);
    flame.position.set(x, y + h + 0.03, z);
    parent.add(wax, dripPool, wick, flame);
  };

  // --- HIGH-POLY TABLETOP INDUSTRIAL MINIATURE BASE ---
  const baseBevel = new THREE.Mesh(
    new THREE.CylinderGeometry(baseRadius * 0.96, baseRadius * 1.04, 0.085, 64),
    new THREE.MeshStandardMaterial({
      color: fighter.team === 'player' ? 0x1d2d40 : 0x3b1b1d,
      roughness: 0.62,
      metalness: 0.32,
    })
  );
  baseBevel.position.y = 0.0425;
  baseBevel.receiveShadow = true;
  baseBevel.castShadow = true;
  group.add(baseBevel);

  const baseDeck = new THREE.Mesh(
    new THREE.CylinderGeometry(baseRadius * 0.92, baseRadius * 0.94, 0.022, 64),
    new THREE.MeshStandardMaterial({
      color: 0x6b7280,
      map: baseAlbedoTex,
      bumpMap: surf.metalBump,
      bumpScale: 0.018,
      roughness: 0.84,
      metalness: 0.38,
    })
  );
  baseDeck.position.y = 0.085;
  baseDeck.receiveShadow = true;
  group.add(baseDeck);

  const baseDecorGroup = buildBaseStorytelling(
    traits.baseDecor,
    baseRadius,
    steelMat,
    trimMat,
    darkSteelMat,
    geos
  );
  group.add(baseDecorGroup);

  const teamRim = new THREE.Mesh(
    new THREE.TorusGeometry(baseRadius * 1.01, 0.024, 18, 64),
    new THREE.MeshStandardMaterial({
      color: fighter.team === 'player' ? 0x38bdf8 : 0xf43f5e,
      emissive: fighter.team === 'player' ? 0x0369a1 : 0x9f1239,
      emissiveIntensity: 0.85,
      roughness: 0.3,
    })
  );
  teamRim.rotation.x = Math.PI / 2;
  teamRim.position.y = 0.032;
  group.add(teamRim);

  const statusRingMat = new THREE.MeshBasicMaterial({
    color: fighter.team === 'player' ? 0xe89b2d : 0xef4444,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const statusRing = new THREE.Mesh(
    new THREE.RingGeometry(baseRadius + 0.05, baseRadius + 0.13, 64),
    statusRingMat
  );
  statusRing.rotation.x = -Math.PI / 2;
  statusRing.position.y = 0.024;
  group.add(statusRing);

  const selectRing = new THREE.Mesh(
    new THREE.RingGeometry(baseRadius + 0.15, baseRadius + 0.25, 64),
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  selectRing.rotation.x = -Math.PI / 2;
  selectRing.position.y = 0.04;
  selectRing.visible = false;
  group.add(selectRing);

  // --- HIERARCHICAL SCULPTED BODY PIVOT ---
  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.11;
  bodyPivot.scale.set(widthScale, heightScale, widthScale);
  group.add(bodyPivot);

  const legH = 0.62 * profile.legRatio;
  const torsoH = 0.465 * profile.torsoRatio;
  const hipSpan = 0.104 * profile.waistScale;
  const shoulderSpan =
    0.224 * profile.shoulderScale * (rigStyle?.shoulderMult ?? 1.0);
  const ARCHETYPE_TORSO_DEPTH: Record<BodyArchetype, number> = {
    feminine_agile: 0.148,
    tall_gaunt: 0.138,
    sleek_tech: 0.172,
    spyrer_predator: 0.174,
    biker_veteran: 0.178,
    zealot_hunched: 0.174,
    riot_armored: 0.182,
    desert_stalker: 0.174,
    mutant_hybrid: 0.178,
    butcher_hulk: 0.192,
    stocky_squat: 0.21,
    gene_titan: 0.218,
  };
  const torsoDepth = ARCHETYPE_TORSO_DEPTH[profile.archetype] ?? 0.176;

  // --- SCULPTED ANATOMICAL HIPS, BELT & ARMOR-AWARE TASSETS ---
  const hipsGroup = new THREE.Group();
  hipsGroup.position.y = legH;
  bodyPivot.add(hipsGroup);

  const pelvisMesh = new THREE.Mesh(
    geos.pelvis,
    armorKind === 'carapace' ||
      armorKind === 'squat_carapace' ||
      armorKind === 'bodiglove' ||
      armorKind === 'spyrer'
      ? armorMat
      : armorKind === 'mesh'
      ? meshWeaveMat
      : clothMat
  );
  pelvisMesh.scale.set(profile.waistScale * 1.0, 1.0, profile.waistScale * 0.94);
  pelvisMesh.position.y = 0.02;
  pelvisMesh.castShadow = true;
  hipsGroup.add(pelvisMesh);

  // Armor-aware groin guard & side hip tassets
  if (!isUnarmored) {
    const groinGuard = new THREE.Mesh(
      geos.kneeGuard,
      isHeavyArmor || armorKind === 'bodiglove' ? armorMat : darkSteelMat
    );
    groinGuard.scale.set(1.2 * profile.waistScale, 1.34, 0.72);
    groinGuard.position.set(0, -0.025, 0.104 * profile.waistScale);
    hipsGroup.add(groinGuard);

    if (
      armorKind === 'carapace' ||
      armorKind === 'furnace' ||
      armorKind === 'squat_carapace' ||
      armorKind === 'mesh' ||
      armorKind === 'spyrer'
    ) {
      [-1, 1].forEach((side) => {
        const tasset = new THREE.Mesh(
          geos.sculptedTasset,
          armorKind === 'mesh' ? meshWeaveMat : armorMat
        );
        tasset.position.set(side * (hipSpan + 0.068), -0.025, 0.008);
        tasset.rotation.y = side < 0 ? Math.PI : 0;
        tasset.rotation.z = side * 0.16;
        const tassetStud = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.02, 12), trimMat);
        tassetStud.rotation.z = Math.PI / 2;
        tassetStud.position.set(side * (hipSpan + 0.08), -0.042, 0.008);
        hipsGroup.add(tasset, tassetStud);
      });
    }
  }

  // Sculpted utility belt + beveled buckle + segmented wrap pouches & belt studs
  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(
      0.156 * profile.waistScale,
      0.162 * profile.waistScale,
      0.068,
      40
    ),
    leatherMat
  );
  belt.scale.set(1, 1, 0.68);
  belt.position.y = 0.078;
  const buckle = new THREE.Mesh(
    geos.beltBuckle,
    isLeader || isSpyrer || isGoliath ? trimMat : steelMat
  );
  buckle.scale.setScalar(isGoliath ? 1.2 : 0.96);
  buckle.position.set(0, 0.078, 0.112 * profile.waistScale);
  hipsGroup.add(belt, buckle);

  // Segmented belt ammo clips & hanging purity seal / rag strip
  [-0.085, 0.085].forEach((px) => {
    const clip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.056, 0.032), leatherMat);
    clip.position.set(px * profile.waistScale, 0.068, 0.106 * profile.waistScale);
    const clipStud = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.014, 0.036), trimMat);
    clipStud.position.set(px * profile.waistScale, 0.075, 0.108 * profile.waistScale);
    hipsGroup.add(clip, clipStud);
  });

  // Goliath forged industrial waist chain draping across front belt
  if (isGoliath) {
    for (let c = -3; c <= 3; c++) {
      const link = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.005, 8, 14), steelMat);
      link.position.set(
        c * 0.035 * profile.waistScale,
        0.048 - Math.cos(c * 0.42) * 0.026,
        0.12 * profile.waistScale
      );
      link.rotation.y = (c % 2) * (Math.PI / 2);
      hipsGroup.add(link);
    }
  } else if (isCawdor) {
    // Cawdor knotted hemp pilgrim rope cincture looped twice around waist + frayed hanging rope ends
    [0.062, 0.095].forEach((ry, idx) => {
      const cord = new THREE.Mesh(
        new THREE.TorusGeometry(0.158 * profile.waistScale, 0.014, 10, 32),
        cawdorRopeMat
      );
      cord.rotation.x = Math.PI / 2 + (idx === 0 ? 0.08 : -0.06);
      cord.scale.set(1.0, 0.72, 1.0);
      cord.position.set(0, ry, 0);
      hipsGroup.add(cord);
    });
    const waistKnot = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 10), cawdorRopeMat);
    waistKnot.position.set(-0.075 * profile.waistScale, 0.068, 0.118 * profile.waistScale);
    hipsGroup.add(waistKnot);
    [-1, 1].forEach((s) => {
      const ropeTail = new THREE.Mesh(
        new THREE.CylinderGeometry(0.01, 0.015, 0.24 + (s === 1 ? 0.07 : 0), 10),
        cawdorRopeMat
      );
      ropeTail.position.set(
        (-0.075 + s * 0.018) * profile.waistScale,
        -0.06,
        0.128 * profile.waistScale
      );
      ropeTail.rotation.z = s * 0.14;
      ropeTail.rotation.x = -0.14;
      hipsGroup.add(ropeTail);
    });

    // Hanging brass rosary prayer beads + perforated glowing brass incense censer (thurible) on right hip!
    for (let b = 0; b < 5; b++) {
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), trimMat);
      bead.position.set(
        (hipSpan + 0.048) + Math.sin(b * 0.45) * 0.012,
        0.04 - b * 0.034,
        0.075 - b * 0.008
      );
      hipsGroup.add(bead);
    }
    const censerOrb = new THREE.Mesh(new THREE.SphereGeometry(0.042, 16, 12), trimMat);
    censerOrb.position.set(hipSpan + 0.056, -0.14, 0.052);
    const censerRing = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.008, 8, 18), darkSteelMat);
    censerRing.rotation.x = Math.PI / 2;
    censerRing.position.set(hipSpan + 0.056, -0.14, 0.052);
    const censerEmber = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.018, 14), cawdorFlameMat);
    censerEmber.position.set(hipSpan + 0.056, -0.14, 0.052);
    const censerSpire = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.042, 12), trimMat);
    censerSpire.position.set(hipSpan + 0.056, -0.105, 0.052);
    hipsGroup.add(censerOrb, censerRing, censerEmber, censerSpire);
  }

  const hipHolsterMount = new THREE.Group();
  hipHolsterMount.position.set(hipSpan + 0.07, 0.01, 0.02);
  hipsGroup.add(hipHolsterMount);

  const hipSheathMount = new THREE.Group();
  hipSheathMount.position.set(-(hipSpan + 0.07), 0.02, -0.02);
  hipsGroup.add(hipSheathMount);

  // --- HIGH-POLY ARMOR-AWARE ARTICULATED LEGS ---
  const leftLegRig = buildSculptedLegRig({
    side: -1,
    legH,
    thickness: profile.limbThickness,
    isBionic: hasBionicLeg && traits.bionicSide === -1,
    armorKind,
    hasUndersuit,
    hasKneePad: true,
    geos,
    clothMat,
    meshWeaveMat,
    armorMat,
    leatherMat,
    bootMat,
    steelMat,
    darkSteelMat,
    brassMat: trimMat,
    accentMat,
  });
  leftLegRig.hipPivot.position.set(-hipSpan, -0.02, 0);
  hipsGroup.add(leftLegRig.hipPivot);

  const rightLegRig = buildSculptedLegRig({
    side: 1,
    legH,
    thickness: profile.limbThickness,
    isBionic: hasBionicLeg && traits.bionicSide === 1,
    armorKind,
    hasUndersuit,
    hasKneePad: !traits.hasKneeAsymmetry,
    geos,
    clothMat,
    meshWeaveMat,
    armorMat,
    leatherMat,
    bootMat,
    steelMat,
    darkSteelMat,
    brassMat: trimMat,
    accentMat,
  });
  rightLegRig.hipPivot.position.set(hipSpan, -0.02, 0);
  hipsGroup.add(rightLegRig.hipPivot);

  // --- SPINE & ARMOR-AWARE ANATOMICAL TORSO ---
  const spineGroup = new THREE.Group();
  spineGroup.position.set(0, 0.078, 0);
  hipsGroup.add(spineGroup);

  const torsoBaseMat =
    armorKind === 'none'
      ? profile.bareArmsDefault
        ? skinMat
        : clothMat
      : armorKind === 'mesh'
      ? meshWeaveMat
      : armorKind === 'carapace' ||
        armorKind === 'squat_carapace' ||
        armorKind === 'bodiglove' ||
        armorKind === 'spyrer'
      ? armorMat
      : armorKind === 'furnace' && profile.bareArmsDefault
      ? skinMat
      : clothMat;

  const torsoMesh = new THREE.Mesh(geos.torsoByArch[profile.archetype], torsoBaseMat);
  torsoMesh.scale.set(1.09, profile.torsoRatio, 0.93);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  spineGroup.add(torsoMesh);

  // --- ARMOR-SPECIFIC CHEST, BACK, COLLAR & UNDERSUIT ARCHITECTURE ---
  if (armorKind === 'none') {
    // Scrap Cloth: criss-cross worn leather harness straps with brass buckles — clearly unarmored!
    [-1, 1].forEach((sx) => {
      const strap = new THREE.Mesh(
        new THREE.BoxGeometry(0.042, torsoH * 0.88, torsoDepth * 1.48),
        leatherMat
      );
      strap.position.set(0, torsoH * 0.52, 0);
      strap.rotation.z = sx * 0.5;
      spineGroup.add(strap);
    });
    const centerRing = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 8, 18), steelMat);
    centerRing.position.set(0, torsoH * 0.54, torsoDepth * 0.78);
    spineGroup.add(centerRing);
  } else if (armorKind === 'flak') {
    // Flak Armor (6+): quilted modular ballistic vest with front/side cloth panels, riveted sternum plate & shoulder straps!
    const flakVest = new THREE.Mesh(geos.cuirassPlate, clothMat);
    flakVest.scale.set(profile.shoulderScale * 0.86, profile.torsoRatio * 0.86, 0.74);
    flakVest.position.set(0, torsoH * 0.62, torsoDepth * 0.72);
    flakVest.rotation.x = -0.05;
    flakVest.castShadow = true;
    const flakBack = new THREE.Mesh(geos.backPlate, clothMat);
    flakBack.scale.set(profile.shoulderScale * 0.84, profile.torsoRatio * 0.84, 0.72);
    flakBack.position.set(0, torsoH * 0.62, -(torsoDepth * 0.7));
    // Central stitched ballistic insert + flanking chest pads
    const centerPad = new THREE.Mesh(
      new THREE.BoxGeometry(0.15 * profile.shoulderScale, torsoH * 0.42, 0.035),
      armorMat
    );
    centerPad.position.set(0, torsoH * 0.62, torsoDepth * 0.82);
    [-1, 1].forEach((sx) => {
      const strap = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, torsoH * 0.56, torsoDepth * 1.44),
        leatherMat
      );
      strap.position.set(sx * 0.095 * profile.shoulderScale, torsoH * 0.68, 0);
      const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.026, 0.024), trimMat);
      clasp.position.set(sx * 0.095 * profile.shoulderScale, torsoH * 0.78, torsoDepth * 0.78);
      spineGroup.add(strap, clasp);
    });
    spineGroup.add(flakVest, flakBack, centerPad);
  } else if (armorKind === 'mesh') {
    // Mesh Armor (5+): sleek overlapping thermoplas scale-weave chest & articulated sternum plates!
    const meshCuirass = new THREE.Mesh(geos.cuirassPlate, meshWeaveMat);
    meshCuirass.scale.set(profile.shoulderScale * 0.88, profile.torsoRatio * 0.9, 0.82);
    meshCuirass.position.set(0, torsoH * 0.64, torsoDepth * 0.73);
    meshCuirass.rotation.x = -0.05;
    const meshBack = new THREE.Mesh(geos.backPlate, meshWeaveMat);
    meshBack.scale.set(profile.shoulderScale * 0.86, profile.torsoRatio * 0.88, 0.8);
    meshBack.position.set(0, torsoH * 0.64, -(torsoDepth * 0.71));
    spineGroup.add(meshCuirass, meshBack);
    for (let row = 0; row < 3; row++) {
      const lamella = new THREE.Mesh(
        new THREE.BoxGeometry((0.2 - row * 0.024) * profile.shoulderScale, 0.048, 0.032),
        armorMat
      );
      lamella.position.set(0, torsoH * (0.76 - row * 0.16), torsoDepth * (0.85 - row * 0.02));
      spineGroup.add(lamella);
    }
  } else if (armorKind === 'furnace') {
    // Furnace Plates (5+): thick bolted forged iron breastplate with industrial slag-vent grille, corner bolts & heavy welded collar!
    const cuirass = new THREE.Mesh(geos.cuirassPlate, armorMat);
    cuirass.scale.set(profile.shoulderScale * 0.92, profile.torsoRatio * 0.92, 1.06);
    cuirass.position.set(0, torsoH * 0.64, torsoDepth * 0.76);
    cuirass.rotation.x = -0.06;
    cuirass.castShadow = true;
    const backPlate = new THREE.Mesh(geos.backPlate, armorMat);
    backPlate.scale.set(profile.shoulderScale * 0.88, profile.torsoRatio * 0.88, 0.92);
    backPlate.position.set(0, torsoH * 0.64, -(torsoDepth * 0.74));
    // Heavy welded furnace collar gorget
    const gorget = new THREE.Mesh(geos.collarGorget, darkSteelMat);
    gorget.scale.set(profile.shoulderScale * 0.96, 1.12, 1.04);
    gorget.position.set(0, torsoH * 0.96, 0.015);
    // Forged horizontal slag-grill slats + corner industrial rivets
    for (let s = 0; s < 3; s++) {
      const slat = new THREE.Mesh(
        new THREE.BoxGeometry(0.17 * profile.shoulderScale, 0.022, 0.035),
        darkSteelMat
      );
      slat.position.set(0, torsoH * (0.74 - s * 0.1), torsoDepth * 0.9);
      spineGroup.add(slat);
    }
    [-1, 1].forEach((sx) => {
      [0.48, 0.78].forEach((ry) => {
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.022, 8), steelMat);
        bolt.rotation.x = Math.PI / 2;
        bolt.position.set(sx * 0.11 * profile.shoulderScale, torsoH * ry, torsoDepth * 0.88);
        spineGroup.add(bolt);
      });
    });
    const abSlab = new THREE.Mesh(geos.kneeGuard, darkSteelMat);
    abSlab.scale.set(1.65 * profile.waistScale, 1.0, 0.58);
    abSlab.position.set(0, torsoH * 0.28, torsoDepth * 0.78);
    spineGroup.add(cuirass, backPlate, gorget, abSlab);
  } else if (armorKind === 'bodiglove') {
    // Armored Bodiglove (4+): sleek environmental tech-suit with segmented sternum plates, glowing bio-nodes & collar seal!
    const cuirass = new THREE.Mesh(geos.cuirassPlate, armorMat);
    cuirass.scale.set(profile.shoulderScale * 0.86, profile.torsoRatio * 0.9, 0.88);
    cuirass.position.set(0, torsoH * 0.64, torsoDepth * 0.74);
    const backPlate = new THREE.Mesh(geos.backPlate, armorMat);
    backPlate.scale.set(profile.shoulderScale * 0.84, profile.torsoRatio * 0.88, 0.86);
    backPlate.position.set(0, torsoH * 0.64, -(torsoDepth * 0.72));
    const neckSeal = new THREE.Mesh(
      new THREE.TorusGeometry(0.125 * profile.shoulderScale, 0.022, 12, 26),
      steelMat
    );
    neckSeal.rotation.x = Math.PI / 2;
    neckSeal.position.set(0, torsoH * 0.96, 0.01);
    spineGroup.add(cuirass, backPlate, neckSeal);
    [-0.072, 0, 0.072].forEach((nx) => {
      const node = new THREE.Mesh(new THREE.SphereGeometry(0.019, 14, 12), accentMat);
      node.position.set(nx, torsoH * 0.66, torsoDepth * 0.9);
      spineGroup.add(node);
    });
    // Twin curved spinal coolant tubes looping over collar
    [-1, 1].forEach((sx) => {
      const hose = new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(sx * 0.08, torsoH * 0.82, -(torsoDepth * 0.82)),
            new THREE.Vector3(sx * 0.13, torsoH * 1.04, -0.02),
            new THREE.Vector3(sx * 0.08, torsoH * 0.88, torsoDepth * 0.62),
          ]),
          18,
          0.013,
          10,
          false
        ),
        darkSteelMat
      );
      spineGroup.add(hose);
    });
  } else if (armorKind === 'hazard_suit') {
    // Mining Hazard Suit (5+): ribbed industrial void-suit with heavy round neck pressure ring & twin chest harness!
    for (let r = 0; r < 4; r++) {
      const rib = new THREE.Mesh(
        new THREE.TorusGeometry((0.148 + r * 0.014) * profile.waistScale, 0.015, 10, 26),
        darkSteelMat
      );
      rib.rotation.x = Math.PI / 2;
      rib.scale.set(1.04, 0.64, 1);
      rib.position.set(0, torsoH * (0.24 + r * 0.18), 0);
      spineGroup.add(rib);
    }
    const pressureCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.145 * profile.shoulderScale, 0.032, 14, 28),
      armorMat
    );
    pressureCollar.rotation.x = Math.PI / 2;
    pressureCollar.position.set(0, torsoH * 0.96, 0.01);
    const chestGauge = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.03, 18), trimMat);
    chestGauge.rotation.x = Math.PI / 2;
    chestGauge.position.set(0, torsoH * 0.66, torsoDepth * 0.86);
    const gaugeDial = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.034, 16), accentMat);
    gaugeDial.rotation.x = Math.PI / 2;
    gaugeDial.position.set(0, torsoH * 0.66, torsoDepth * 0.865);
    const breatheHose = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.06, torsoH * 0.72, -(torsoDepth * 0.85)),
          new THREE.Vector3(0.18, torsoH * 0.94, 0.0),
          new THREE.Vector3(0.07, torsoH * 0.88, torsoDepth * 0.76),
        ]),
        18,
        0.016,
        10,
        false
      ),
      darkSteelMat
    );
    spineGroup.add(pressureCollar, chestGauge, gaugeDial, breatheHose);
  } else if (armorKind === 'squat_carapace') {
    // Mining Carapace (4+): thick rounded void-mining exo-boiler cuirass with brass bolt ring & heavy collar!
    const cuirass = new THREE.Mesh(geos.cuirassPlate, armorMat);
    cuirass.scale.set(profile.shoulderScale * 0.95, profile.torsoRatio * 0.95, 1.12);
    cuirass.position.set(0, torsoH * 0.64, torsoDepth * 0.76);
    cuirass.castShadow = true;
    const backPlate = new THREE.Mesh(geos.backPlate, armorMat);
    backPlate.scale.set(profile.shoulderScale * 0.92, profile.torsoRatio * 0.92, 1.0);
    backPlate.position.set(0, torsoH * 0.64, -(torsoDepth * 0.74));
    const voidCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.155 * profile.shoulderScale, 0.036, 14, 28),
      trimMat
    );
    voidCollar.rotation.x = Math.PI / 2;
    voidCollar.position.set(0, torsoH * 0.96, 0.015);
    const chestLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.04, 18), accentMat);
    chestLamp.rotation.x = Math.PI / 2;
    chestLamp.position.set(0.075, torsoH * 0.74, torsoDepth * 0.92);
    const abPlate = new THREE.Mesh(geos.kneeGuard, darkSteelMat);
    abPlate.scale.set(1.65 * profile.waistScale, 1.0, 0.62);
    abPlate.position.set(0, torsoH * 0.28, torsoDepth * 0.8);
    spineGroup.add(cuirass, backPlate, voidCollar, chestLamp, abPlate);
  } else {
    // Enforcer Carapace (4+) & Spyrer Hunting Rigs (3+/4+): full rigid multi-layered armaplas cuirass, gorget & segmented abs!
    const cuirass = new THREE.Mesh(geos.cuirassPlate, armorMat);
    cuirass.scale.set(profile.shoulderScale * 0.91, profile.torsoRatio * 0.93, 1.04);
    cuirass.position.set(0, torsoH * 0.64, torsoDepth * 0.76);
    cuirass.rotation.x = -0.06;
    cuirass.castShadow = true;
    const backPlate = new THREE.Mesh(geos.backPlate, armorMat);
    backPlate.scale.set(profile.shoulderScale * 0.88, profile.torsoRatio * 0.9, 0.9);
    backPlate.position.set(0, torsoH * 0.64, -(torsoDepth * 0.74));
    const gorget = new THREE.Mesh(geos.collarGorget, darkSteelMat);
    gorget.scale.set(profile.shoulderScale * 0.96, 1.08, 1.02);
    gorget.position.set(0, torsoH * 0.96, 0.015);
    const abPlate = new THREE.Mesh(geos.kneeGuard, darkSteelMat);
    abPlate.scale.set(1.62 * profile.waistScale, 0.98, 0.58);
    abPlate.position.set(0, torsoH * 0.28, torsoDepth * 0.78);
    // Layered pectoral trim bars
    [-1, 1].forEach((sx) => {
      const pecTrim = new THREE.Mesh(
        new THREE.BoxGeometry(0.095 * profile.shoulderScale, 0.022, 0.032),
        trimMat
      );
      pecTrim.position.set(sx * 0.068 * profile.shoulderScale, torsoH * 0.74, torsoDepth * 0.88);
      pecTrim.rotation.z = sx * 0.2;
      spineGroup.add(pecTrim);
    });
    const emblem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.04, 1),
      isLeader || isSpyrer ? accentMat : trimMat
    );
    emblem.scale.set(1.18, 1.1, 0.38);
    emblem.position.set(0, torsoH * 0.66, torsoDepth * 0.91);
    spineGroup.add(cuirass, backPlate, gorget, abPlate, emblem);
  }

  // Armored Undersuit wargear visibly adds ballistic ribbed neck collar & flank armor plates
  if (hasUndersuit) {
    const underCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.118 * profile.shoulderScale, 0.018, 10, 24),
      darkSteelMat
    );
    underCollar.rotation.x = Math.PI / 2;
    underCollar.position.set(0, torsoH * 0.92, 0.01);
    [-1, 1].forEach((sx) => {
      const flank = new THREE.Mesh(new THREE.BoxGeometry(0.036, torsoH * 0.45, 0.14), darkSteelMat);
      flank.position.set(sx * 0.165 * profile.waistScale, torsoH * 0.44, 0);
      spineGroup.add(flank);
    });
    spineGroup.add(underCollar);
  }

  // --- HOUSE-SPECIFIC SIGNATURE TORSO ELEMENTS (INCLUDING GOLIATH CHEM-STIMM RIG VS CORPSE GRINDER BUTCHER APRON & TROPHY RACK!) ---
  if (isGoliath) {
    // Iconic Goliath Chem-Stimm Injector Vials + Glowing Orange Feed Tubes plugging into neck/traps!
    [-0.1, 0.1].forEach((vx) => {
      const vial = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.095, 10, 18), accentMat);
      vial.position.set(vx, torsoH * 0.86, -(torsoDepth * 0.86 + 0.04));
      vial.rotation.z = vx > 0 ? -0.22 : 0.22;
      const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.022, 14), steelMat);
      capTop.position.set(vx * 1.1, torsoH * 0.98, -(torsoDepth * 0.86 + 0.04));
      const hose = new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(vx * 1.1, torsoH * 0.99, -(torsoDepth * 0.86 + 0.04)),
            new THREE.Vector3(vx * 1.35, torsoH * 1.12, -0.02),
            new THREE.Vector3(vx * 0.65, torsoH * 1.02, 0.04),
          ]),
          16,
          0.012,
          10,
          false
        ),
        accentMat
      );
      spineGroup.add(vial, capTop, hose);
    });
  } else if (isCorpseGrinder) {
    // UNMISTAKABLE CORPSE GRINDER SIGNATURE 1: Full-length blood-stained layered Butcher's Apron!
    const apronBib = new THREE.Mesh(
      new THREE.BoxGeometry(0.22 * profile.waistScale, torsoH * 0.56, 0.024),
      clothMat
    );
    apronBib.position.set(0, torsoH * 0.44, torsoDepth * 0.88);
    const apronStrapL = new THREE.Mesh(new THREE.BoxGeometry(0.032, torsoH * 0.48, 0.028), leatherMat);
    apronStrapL.position.set(-0.08 * profile.waistScale, torsoH * 0.78, torsoDepth * 0.82);
    const apronStrapR = new THREE.Mesh(new THREE.BoxGeometry(0.032, torsoH * 0.48, 0.028), leatherMat);
    apronStrapR.position.set(0.08 * profile.waistScale, torsoH * 0.78, torsoDepth * 0.82);
    spineGroup.add(apronBib, apronStrapL, apronStrapR);

    // Multi-panel flared butcher's skirt tilted cleanly forward/outward to clear striding legs
    const apronCenterH = 0.37 * profile.legRatio;
    const apronCenter = new THREE.Mesh(
      new THREE.BoxGeometry(0.24 * profile.waistScale, apronCenterH, 0.024),
      clothMat
    );
    apronCenter.position.set(0, -apronCenterH * 0.44, 0.175 * profile.waistScale + 0.045);
    apronCenter.rotation.x = -0.3;
    apronCenter.castShadow = true;
    const apronHem = new THREE.Mesh(
      new THREE.BoxGeometry(0.25 * profile.waistScale, 0.042, 0.028),
      leatherMat
    );
    apronHem.position.set(0, -apronCenterH * 0.88, 0.175 * profile.waistScale + 0.092);
    apronHem.rotation.x = -0.3;
    [-1, 1].forEach((side) => {
      const sideFlap = new THREE.Mesh(
        new THREE.BoxGeometry(0.11 * profile.waistScale, 0.34 * profile.legRatio, 0.022),
        leatherMat
      );
      sideFlap.position.set(
        side * (0.19 * profile.waistScale + 0.03),
        -0.15 * profile.legRatio,
        0.135 * profile.waistScale
      );
      sideFlap.rotation.order = 'YXZ';
      sideFlap.rotation.set(-0.24, side * 0.56, side * 0.14);
      // Curved iron meat-hook dangling from butcher's belt!
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 8, 16, Math.PI * 1.35), steelMat);
      hook.position.set(side * 0.135 * profile.waistScale, 0.01, 0.178 * profile.waistScale);
      hook.rotation.z = side * 0.4;
      hipsGroup.add(sideFlap, hook);
    });
    hipsGroup.add(apronCenter, apronHem);

    // UNMISTAKABLE CORPSE GRINDER SIGNATURE 2: Dorsal Iron Butcher's Trophy Rack with Hanging Meat-Hooks & Bone Skulls!
    const rackBar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, shoulderSpan * 2.15, 14),
      darkSteelMat
    );
    rackBar.rotation.z = Math.PI / 2;
    rackBar.position.set(0, torsoH * 1.24, -(torsoDepth * 0.85 + 0.06));
    spineGroup.add(rackBar);

    [-shoulderSpan * 0.72, shoulderSpan * 0.72].forEach((rx) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.36, 14), darkSteelMat);
      post.position.set(rx, torsoH * 1.02, -(torsoDepth * 0.85 + 0.06));
      post.rotation.z = rx > 0 ? -0.18 : 0.18;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.11, 10), steelMat);
      spike.position.set(rx * 1.15, torsoH * 1.44, -(torsoDepth * 0.85 + 0.06));
      const trophySkull = new THREE.Mesh(geos.skullCharm, boneMat);
      trophySkull.scale.setScalar(1.38);
      trophySkull.position.set(rx * 1.12, torsoH * 1.3, -(torsoDepth * 0.85 + 0.04));
      const hangHook = new THREE.Mesh(
        new THREE.TorusGeometry(0.038, 0.009, 8, 16, Math.PI * 1.3),
        steelMat
      );
      hangHook.position.set(rx * 0.65, torsoH * 1.14, -(torsoDepth * 0.85 + 0.06));
      hangHook.rotation.z = Math.PI;
      spineGroup.add(post, spike, trophySkull, hangHook);
    });
  } else if (fighter.houseId === 'escher') {
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.148, 0.118, 0.095, 24, 1, true, Math.PI * 0.3, Math.PI * 1.4),
      clothMat
    );
    collar.position.set(0, torsoH * 1.0, -0.02);
    spineGroup.add(collar);
    // Side hip sash flared outward on hipsGroup so it clears the left thigh completely
    const sash = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.3, 0.02), clothMat);
    sash.position.set(-0.195 * profile.waistScale, -0.12, 0.095);
    sash.rotation.set(-0.18, 0.22, -0.4);
    const sashTrim = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.03, 0.024), trimMat);
    sashTrim.position.set(-0.245 * profile.waistScale, -0.25, 0.12);
    sashTrim.rotation.set(-0.18, 0.22, -0.4);
    hipsGroup.add(sash, sashTrim);
  } else if (isOrlock) {
    // Rugged House Orlock construction/rig-worker vest lapels, high-vis safety harness & industrial tool belt!
    [-1, 1].forEach((sx) => {
      const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.026), leatherMat);
      lapel.position.set(sx * 0.095, torsoH * 0.68, torsoDepth * 0.86);
      lapel.rotation.z = sx * -0.18;
      const lapelPin = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), trimMat);
      lapelPin.position.set(sx * 0.095, torsoH * 0.74, torsoDepth * 0.89);
      // Heavy-duty construction suspender / safety-harness straps over shoulders (hi-vis amber on hazard-rigged crew)
      const brace = new THREE.Mesh(
        new THREE.BoxGeometry(0.044, torsoH * 0.78, 0.022),
        orlockHasHazard ? orlockSafetyVestMat : leatherMat
      );
      brace.position.set(sx * 0.105, torsoH * 0.56, torsoDepth * 0.83);
      const braceBack = new THREE.Mesh(
        new THREE.BoxGeometry(0.044, torsoH * 0.74, 0.022),
        orlockHasHazard ? orlockSafetyVestMat : leatherMat
      );
      braceBack.position.set(sx * 0.098, torsoH * 0.56, -(torsoDepth * 0.78));
      const dRing = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.005, 8, 16), steelMat);
      dRing.position.set(sx * 0.105, torsoH * 0.64, torsoDepth * 0.86);
      spineGroup.add(lapel, lapelPin, brace, braceBack, dRing);
    });

    // Optional weathered hazard-stripe chest bumper / hi-vis work-vest waist band
    if (orlockHasHazard) {
      const hiVisBand = new THREE.Mesh(
        new THREE.BoxGeometry(0.28 * profile.waistScale, 0.068, 0.026),
        orlockHazardMat
      );
      hiVisBand.position.set(0, torsoH * 0.28, torsoDepth * 0.85);
      const hiVisBack = new THREE.Mesh(
        new THREE.BoxGeometry(0.26 * profile.waistScale, 0.068, 0.024),
        orlockHazardMat
      );
      hiVisBack.position.set(0, torsoH * 0.28, -(torsoDepth * 0.8));
      spineGroup.add(hiVisBand, hiVisBack);
    }

    // Construction worker hip tools: heavy pipe-wrench tucked on right belt + coiled tow-cable on left hip
    const wrenchHandle = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.18, 0.016), steelMat);
    wrenchHandle.position.set(0.185 * profile.waistScale, -0.05, -0.04);
    wrenchHandle.rotation.z = -0.22;
    const wrenchJaw = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.042, 0.022), darkSteelMat);
    wrenchJaw.position.set(0.17 * profile.waistScale, 0.038, -0.04);
    wrenchJaw.rotation.z = -0.22;
    const coilCable = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.014, 10, 22), darkSteelMat);
    coilCable.rotation.y = Math.PI / 2;
    coilCable.position.set(-0.195 * profile.waistScale, -0.02, -0.02);
    const cableClip = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.042, 0.034), trimMat);
    cableClip.position.set(-0.195 * profile.waistScale, 0.036, -0.02);
    hipsGroup.add(wrenchHandle, wrenchJaw, coilCable, cableClip);
  }

  // --- MULTI-PANEL TEXTURED FABRIC COATS, RAGGED PILGRIM ROBES, LAYERED TABARDS & DRAPED CAPES ---
  if (isCawdor) {
    // BESPOKE CAWDOR RAGGED & PIOUS SILHOUETTE:
    // 1. Shredded asymmetrical 12-strip tattered patchwork robe skirt flared cleanly radially outward (YXZ order!)
    const stripCount = 12;
    for (let i = 0; i < stripCount; i++) {
      const angle = (i / stripCount) * Math.PI * 2 + 0.18;
      // Wide open front stride slit so knees and thighs never poke through tatters
      if (Math.abs(Math.sin(angle)) < 0.44 && Math.cos(angle) > 0.62) continue;
      const stripH = (0.31 + ((i * 37) % 10) * 0.02) * profile.legRatio;
      const stripW = 0.095 + (i % 3) * 0.022;
      const stripMat =
        i % 4 === 0 ? cawdorRagPatchMat : i % 5 === 0 ? cawdorSootRagMat : clothMat;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(stripW, stripH, 0.018), stripMat);
      const flare = 0.36 + (i % 3) * 0.05;
      const radX = 0.195 * profile.waistScale + Math.sin(flare) * stripH * 0.45;
      const radZ = 0.185 * profile.waistScale + Math.sin(flare) * stripH * 0.45;
      strip.position.set(
        Math.sin(angle) * radX,
        0.015 - Math.cos(flare) * stripH * 0.48,
        Math.cos(angle) * radZ
      );
      strip.rotation.order = 'YXZ';
      strip.rotation.set(-flare, angle, 0);
      strip.castShadow = true;
      hipsGroup.add(strip);

      // Jagged frayed lower hem tatter tongue aligned cleanly to the flared bottom edge
      if (i % 2 === 0) {
        const tatter = new THREE.Mesh(
          new THREE.ConeGeometry(stripW * 0.44, 0.11 + (i % 3) * 0.025, 4),
          i % 4 === 0 ? cawdorSootRagMat : cawdorRagPatchMat
        );
        tatter.scale.set(1.0, 1.0, 0.25);
        const botR_X = 0.195 * profile.waistScale + Math.sin(flare) * (stripH + 0.045);
        const botR_Z = 0.185 * profile.waistScale + Math.sin(flare) * (stripH + 0.045);
        tatter.position.set(
          Math.sin(angle) * botR_X,
          0.015 - Math.cos(flare) * (stripH + 0.042),
          Math.cos(angle) * botR_Z
        );
        tatter.rotation.order = 'YXZ';
        tatter.rotation.set(Math.PI - flare, angle, 0);
        hipsGroup.add(tatter);
      }
    }

    // 2. Asymmetrical ragged pilgrim shoulder-shawl / poncho with stitched contrasting patches & frayed edge strips
    const ragMantle = new THREE.Mesh(
      new THREE.CylinderGeometry(
        shoulderSpan * 0.72,
        shoulderSpan * 1.16,
        0.19,
        18,
        1,
        true,
        Math.PI * 0.08,
        Math.PI * 1.84
      ),
      clothMat
    );
    ragMantle.position.set(0, torsoH * 0.83, -0.015);
    ragMantle.rotation.z = 0.09; // crooked ragged drape
    spineGroup.add(ragMantle);

    // Contrasting stitched scrap-cloth patches & frayed shawl fringes hanging over chest & back
    const patchSpecs: [number, number, number, number, number, number, boolean][] = [
      [-0.12, torsoH * 0.76, torsoDepth * 0.78, 0.095, 0.085, 0.22, true],
      [0.13, torsoH * 0.68, torsoDepth * 0.75, 0.088, 0.078, -0.18, false],
      [0.02, torsoH * 0.56, -(torsoDepth * 0.8), 0.135, 0.11, 0.12, true],
      [-0.14, torsoH * 0.78, -(torsoDepth * 0.72), 0.082, 0.095, -0.25, false],
    ];
    patchSpecs.forEach(([px, py, pz, pw, ph, rz, isLight]) => {
      const patch = new THREE.Mesh(
        new THREE.BoxGeometry(pw, ph, 0.016),
        isLight ? cawdorRagPatchMat : cawdorSootRagMat
      );
      patch.position.set(px, py, pz);
      patch.rotation.z = rz;
      spineGroup.add(patch);
    });

    // Frayed hanging rag fringes around shawl rim
    for (let f = 0; f < 8; f++) {
      const fa = (f / 8) * Math.PI * 2 + 0.35;
      const fringe = new THREE.Mesh(
        new THREE.BoxGeometry(0.048, 0.11 + (f % 3) * 0.032, 0.012),
        f % 2 === 0 ? cawdorRagPatchMat : clothMat
      );
      fringe.position.set(
        Math.sin(fa) * shoulderSpan * 0.96,
        torsoH * 0.69 - (f % 2) * 0.02,
        Math.cos(fa) * (torsoDepth * 0.86)
      );
      fringe.rotation.order = 'YXZ';
      fringe.rotation.set(-0.22, fa, 0);
      spineGroup.add(fringe);
    }

    // 3. Pious iron-and-brass reliquary cross pendant hung on hemp neck-cord over sternum
    const cordLoop = new THREE.Mesh(
      new THREE.TorusGeometry(0.098, 0.008, 8, 22),
      cawdorRopeMat
    );
    cordLoop.position.set(0, torsoH * 0.86, torsoDepth * 0.42);
    cordLoop.rotation.x = 0.78;
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.115, 0.016), trimMat);
    crossV.position.set(0, torsoH * 0.64, torsoDepth * 0.88);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.018, 0.016), trimMat);
    crossH.position.set(0, torsoH * 0.67, torsoDepth * 0.88);
    const crossCenter = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), boneMat);
    crossCenter.position.set(0, torsoH * 0.67, torsoDepth * 0.9);
    spineGroup.add(cordLoop, crossV, crossH, crossCenter);

    // 4. Stamped crimson wax purity seals & fluttering parchment prayer scrolls across chest, shawl & waist!
    addCawdorPuritySeal(spineGroup, -0.11, torsoH * 0.79, torsoDepth * 0.83, -0.22, 0.15);
    addCawdorPuritySeal(spineGroup, 0.12, torsoH * 0.72, torsoDepth * 0.8, 0.25, 0.13);
    addCawdorPuritySeal(hipsGroup, 0.095 * profile.waistScale, 0.04, 0.155 * profile.waistScale, 0.18, 0.17);
    addCawdorPuritySeal(spineGroup, -0.06, torsoH * 0.72, -(torsoDepth * 0.82), Math.PI, 0.16);

    // 5. Ragged cloth bandage wraps on lower shins so legs look scavenged and threadbare
    [leftLegRig.kneePivot, rightLegRig.kneePivot].forEach((kp, idx) => {
      for (let w = 0; w < 3; w++) {
        const wrap = new THREE.Mesh(
          new THREE.TorusGeometry(0.056 * profile.limbThickness, 0.013, 8, 18),
          w % 2 === 0 ? cawdorRagPatchMat : cawdorRopeMat
        );
        wrap.rotation.x = Math.PI / 2 + (w % 2 === 0 ? 0.16 : -0.14);
        wrap.position.set(0, -(legH * (0.14 + w * 0.095)), 0);
        kp.add(wrap);
      }
      if (idx === 0) {
        addCawdorPuritySeal(kp, -0.052 * profile.limbThickness, -legH * 0.14, 0.032, -0.6, 0.1);
      }
    });
  } else if (fighter.houseId === 'delaque' || fighter.houseId === 'nomads') {
    const coat = new THREE.Mesh(geos.coatSkirt, clothMat);
    coat.scale.set(profile.waistScale * 1.14, profile.legRatio * 0.88, 1.1);
    coat.position.set(0, -0.24 * profile.legRatio, -0.045);
    coat.castShadow = true;
    hipsGroup.add(coat);

    // Layered shoulder mantle shawl with trim border over trenchcoat/robes
    const mantle = new THREE.Mesh(
      new THREE.CylinderGeometry(
        shoulderSpan * 0.78,
        shoulderSpan * 1.12,
        0.16,
        24,
        1,
        true,
        Math.PI * 0.15,
        Math.PI * 1.7
      ),
      clothMat
    );
    mantle.position.set(0, torsoH * 0.84, -0.02);
    spineGroup.add(mantle);

    const highCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.148, 0.165, 0.14, 24, 1, true, Math.PI * 0.25, Math.PI * 1.5),
      clothMat
    );
    highCollar.position.set(0, torsoH * 1.03, -0.02);
    spineGroup.add(highCollar);
  } else if (traits.hasTabard && !isCorpseGrinder) {
    // Flowing sculpted pleated cloth tabard (front + back) tilted outward in YXZ order to clear striding legs!
    const tabard = new THREE.Mesh(geos.sculptedTabard, clothMat);
    tabard.position.set(0, 0.052, 0.162 * profile.waistScale);
    tabard.rotation.x = -0.18;
    tabard.scale.set(1.04, 0.94, 1.0);
    const tabardBack = new THREE.Mesh(geos.sculptedTabard, clothMat);
    tabardBack.position.set(0, 0.052, -0.162 * profile.waistScale);
    tabardBack.rotation.order = 'YXZ';
    tabardBack.rotation.set(-0.24, Math.PI, 0);
    tabardBack.scale.set(1.12, 0.9, 1.0);
    hipsGroup.add(tabard, tabardBack);
  }

  if (traits.hasHalfCape && !isSpyrer && !isCorpseGrinder) {
    // Continuous draped organic cloak swept cleanly backward to clear backplate & trailing legs!
    const cape = new THREE.Mesh(geos.drapedCape, clothMat);
    const capeWidthScale = Math.max(0.84, (shoulderSpan * 2.15) / 0.48);
    cape.scale.set(capeWidthScale, 0.96, 1.0);
    cape.position.set(isLeader ? 0 : -0.025, torsoH * 0.9, -(torsoDepth * 0.92 + 0.024));
    cape.rotation.x = 0.15;
    spineGroup.add(cape);
    [-1, 1].forEach((side) => {
      const clasp = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.018, 16), trimMat);
      clasp.rotation.x = Math.PI / 2;
      clasp.position.set(side * shoulderSpan * 0.56, torsoH * 0.88, torsoDepth * 0.45);
      spineGroup.add(clasp);
    });
  }

  // --- ARMOR-AWARE DORSAL PACK / SPYRER HUNTING RIG SILHOUETTE ---
  if (isSpyrer && spyrerRig) {
    if (spyrerRig === 'orrus') {
      const reactor = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.33, 0.2), armorMat);
      reactor.position.set(0, torsoH * 0.62, -0.2);
      reactor.castShadow = true;
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.07, 32), accentMat);
      core.rotation.x = Math.PI / 2;
      core.position.set(0, torsoH * 0.64, -0.31);
      const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.014, 14, 32), trimMat);
      coreRing.position.set(0, torsoH * 0.64, -0.31);
      spineGroup.add(reactor, core, coreRing);

      [-0.21, 0.21].forEach((px) => {
        const pod = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.14, 0.23), darkSteelMat);
        pod.position.set(px, torsoH * 1.08, -0.05);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.22, 22), steelMat);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(px, torsoH * 1.08, 0.1);
        const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.048, 0.24, 22), trimMat);
        vent.position.set(px * 0.82, torsoH * 1.0, -0.21);
        vent.rotation.x = -0.22;
        spineGroup.add(pod, barrel, vent);
      });
    } else if (spyrerRig === 'yeld') {
      const hub = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 0.14), armorMat);
      hub.position.set(0, torsoH * 0.65, -0.18);
      spineGroup.add(hub);
      [-1, 1].forEach((side) => {
        for (let f = 0; f < 4; f++) {
          const vaneLen = 0.62 - f * 0.09;
          const vane = new THREE.Mesh(
            new THREE.BoxGeometry(vaneLen, 0.078, 0.022),
            f % 2 === 0 ? armorMat : darkSteelMat
          );
          vane.position.set(
            side * (0.26 + vaneLen * 0.38),
            torsoH * 0.94 - f * 0.085,
            -0.21 - f * 0.02
          );
          vane.rotation.z = side * (0.38 - f * 0.14);
          vane.rotation.y = side * -0.28;
          vane.castShadow = true;
          const glowEdge = new THREE.Mesh(
            new THREE.BoxGeometry(vaneLen * 0.92, 0.018, 0.026),
            accentMat
          );
          glowEdge.position.set(
            side * (0.26 + vaneLen * 0.38),
            torsoH * 0.87 - f * 0.085,
            -0.21 - f * 0.02
          );
          glowEdge.rotation.z = side * (0.38 - f * 0.14);
          glowEdge.rotation.y = side * -0.28;
          spineGroup.add(vane, glowEdge);
        }
      });
    } else if (spyrerRig === 'malcadon') {
      const carapace = new THREE.Mesh(new THREE.SphereGeometry(0.155, 28, 22), armorMat);
      carapace.scale.set(0.95, 1.25, 0.65);
      carapace.position.set(0, torsoH * 0.62, -0.18);
      spineGroup.add(carapace);
      [-1, 1].forEach((side) => {
        [0, 1].forEach((tier) => {
          const seg1 = new THREE.Mesh(
            new THREE.CylinderGeometry(0.02, 0.024, 0.36, 18),
            darkSteelMat
          );
          seg1.position.set(side * (0.19 + tier * 0.06), torsoH * 0.96 - tier * 0.13, -0.15);
          seg1.rotation.z = side * -(0.65 + tier * 0.25);
          seg1.rotation.x = 0.2;
          const seg2 = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.38, 18), steelMat);
          seg2.position.set(side * (0.34 + tier * 0.08), torsoH * 0.94 - tier * 0.16, 0.05);
          seg2.rotation.x = Math.PI * 0.45;
          seg2.rotation.z = side * 0.35;
          const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 2), accentMat);
          tip.position.set(side * (0.36 + tier * 0.08), torsoH * 0.96 - tier * 0.16, 0.23);
          spineGroup.add(seg1, seg2, tip);
        });
      });
    } else {
      const spinePack = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.34, 0.12), armorMat);
      spinePack.position.set(0, torsoH * 0.62, -0.18);
      spineGroup.add(spinePack);
      for (let i = 0; i < 4; i++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.075, 0.13), trimMat);
        fin.position.set(0, torsoH * 0.34 + i * 0.095, -0.25);
        fin.rotation.x = -0.35;
        spineGroup.add(fin);
      }
    }
  } else if (armorKind === 'squat_carapace' || armorKind === 'hazard_suit') {
    // Pressurized industrial twin-tank void/scrubber backpack with brass manifold!
    [-0.085, 0.085].forEach((tx) => {
      const tank = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.055, 0.24, 12, 24),
        armorKind === 'squat_carapace' ? armorMat : darkSteelMat
      );
      tank.position.set(tx, torsoH * 0.62, -(torsoDepth * 0.82 + 0.08));
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.008, 8, 20), trimMat);
      band.rotation.x = Math.PI / 2;
      band.position.set(tx, torsoH * 0.62, -(torsoDepth * 0.82 + 0.08));
      spineGroup.add(tank, band);
    });
    const manifold = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.055, 0.09), trimMat);
    manifold.position.set(0, torsoH * 0.86, -(torsoDepth * 0.82 + 0.08));
    const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.03, 16), accentMat);
    gauge.rotation.x = Math.PI / 2;
    gauge.position.set(0, torsoH * 0.62, -(torsoDepth * 0.82 + 0.14));
    spineGroup.add(manifold, gauge);
  } else if (armorKind === 'carapace' || armorKind === 'bodiglove') {
    // Armored power/environmental carapace dorsal unit with twin vents & glowing regulator cell
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.28, 0.15), darkSteelMat);
    pack.position.set(0, torsoH * 0.62, -(torsoDepth * 0.82 + 0.06));
    pack.castShadow = true;
    const frameBracket = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.04, 0.16), steelMat);
    frameBracket.position.set(0, torsoH * 0.72, -(torsoDepth * 0.82 + 0.06));
    const cell = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.16, 24), accentMat);
    cell.position.set(0, torsoH * 0.63, -(torsoDepth * 0.82 + 0.135));
    const cellRing = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.008, 10, 22), trimMat);
    cellRing.rotation.x = Math.PI / 2;
    cellRing.position.set(0, torsoH * 0.63, -(torsoDepth * 0.82 + 0.135));
    spineGroup.add(pack, frameBracket, cell, cellRing);
    [-0.105, 0.105].forEach((vx) => {
      const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.14, 20), steelMat);
      vent.position.set(vx, torsoH * 0.88, -(torsoDepth * 0.82 + 0.06));
      vent.rotation.z = vx > 0 ? -0.32 : 0.32;
      const cap = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.007, 8, 18), trimMat);
      cap.rotation.x = Math.PI / 2;
      cap.position.set(vx * 1.15, torsoH * 0.96, -(torsoDepth * 0.82 + 0.06));
      spineGroup.add(vent, cap);
    });
  } else if (armorKind === 'furnace') {
    // Forged industrial dorsal exhaust/furnace manifold (distinct for Goliath vs Corpse Grinder!)
    const furnaceBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.12), darkSteelMat);
    furnaceBox.position.set(0, torsoH * 0.56, -(torsoDepth * 0.82 + 0.05));
    [-0.08, 0.08].forEach((sx) => {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.2, 16), steelMat);
      pipe.position.set(sx, torsoH * 0.78, -(torsoDepth * 0.82 + 0.06));
      pipe.rotation.x = -0.25;
      spineGroup.add(pipe);
    });
    spineGroup.add(furnaceBox);
  } else if (fighter.houseId === 'nomads') {
    [-0.075, 0.075].forEach((tx) => {
      const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.24, 12, 24), trimMat);
      tank.position.set(tx, torsoH * 0.62, -(torsoDepth * 0.82 + 0.07));
      spineGroup.add(tank);
    });
    const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.28, 24), clothMat);
    bedroll.rotation.z = Math.PI / 2;
    bedroll.position.set(0, torsoH * 0.26, -(torsoDepth * 0.82 + 0.09));
    spineGroup.add(bedroll);
  } else if (isCawdor) {
    // Cawdor Scrap Pilgrim Sack + Lashed Bone-Relic Cross Shrine & Dripping Votive Candles!
    const packZ = -(torsoDepth * 0.82 + 0.06);
    const sack = new THREE.Mesh(geos.pouch, cawdorRagPatchMat);
    sack.scale.set(2.35, 2.05, 1.65);
    sack.position.set(0, torsoH * 0.56, packZ);
    const lashing = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.011, 8, 22), cawdorRopeMat);
    lashing.position.set(0, torsoH * 0.56, packZ);
    lashing.rotation.y = Math.PI / 2;
    const relicSkull = new THREE.Mesh(geos.skullCharm, boneMat);
    relicSkull.scale.setScalar(1.15);
    relicSkull.position.set(0, torsoH * 0.62, packZ - 0.088);
    spineGroup.add(sack, lashing, relicSkull);

    // Every Cawdor ganger/juve carries a crooked lashed pilgrim icon-cross & lit tallow candles on their pack!
    if (!isLeader && !isChampion) {
      const shrinePole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.54, 12), darkSteelMat);
      shrinePole.position.set(-0.08, torsoH * 1.15, packZ - 0.02);
      shrinePole.rotation.z = 0.14;
      const shrineBar = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.011, 0.22, 12), darkSteelMat);
      shrineBar.rotation.z = Math.PI / 2 + 0.12;
      shrineBar.position.set(-0.115, torsoH * 1.48, packZ - 0.02);
      const cordBind = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), cawdorRopeMat);
      cordBind.position.set(-0.115, torsoH * 1.48, packZ - 0.02);
      spineGroup.add(shrinePole, shrineBar, cordBind);
      addCawdorPuritySeal(spineGroup, -0.18, torsoH * 1.45, packZ - 0.02, Math.PI, 0.15);
      addCawdorVotiveCandle(spineGroup, 0.068, torsoH * 0.82, packZ - 0.01, 0.095, 0.014);
      addCawdorVotiveCandle(spineGroup, 0.105, torsoH * 0.8, packZ + 0.01, 0.068, 0.012);
    }
  } else if (!isUnarmored) {
    // Field rucksack / leather kitbag for Flak & Mesh fighters
    const pack = new THREE.Mesh(geos.pouch, leatherMat);
    pack.scale.set(2.5, 2.1, 1.75);
    pack.position.set(0, torsoH * 0.6, -(torsoDepth * 0.82 + 0.05));
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.03, 0.12), trimMat);
    strap.position.set(0, torsoH * 0.66, -(torsoDepth * 0.82 + 0.05));
    const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.24, 20), clothMat);
    bedroll.rotation.z = Math.PI / 2;
    bedroll.position.set(0, torsoH * 0.36, -(torsoDepth * 0.82 + 0.07));
    spineGroup.add(pack, strap, bedroll);
  }

  const backSlingMount = new THREE.Group();
  backSlingMount.position.set(0, torsoH * 0.62, -(torsoDepth * 0.88 + 0.14));
  spineGroup.add(backSlingMount);

  // --- ULTRA-DETAILED SCULPTED FIGHTER ACCESSORIES ---
  if (traits.hasBandolier && !isUnarmored && !isSpyrer && !isCorpseGrinder) {
    const strap = new THREE.Mesh(
      new THREE.BoxGeometry(0.045, torsoH * 0.96, torsoDepth * 1.54),
      leatherMat
    );
    strap.position.set(0, torsoH * 0.56, 0);
    strap.rotation.z = 0.56;
    spineGroup.add(strap);
    for (let s = -2; s <= 2; s++) {
      const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.052, 16), trimMat);
      shell.position.set(s * 0.048, torsoH * 0.58 - s * 0.032, torsoDepth * 0.82);
      shell.rotation.z = 0.56;
      spineGroup.add(shell);
    }
  }

  if (traits.hasHipPouches) {
    const pouch = new THREE.Mesh(geos.pouch, leatherMat);
    pouch.position.set(-(hipSpan + 0.05), 0.05, 0.075);
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.068), trimMat);
    clasp.position.set(-(hipSpan + 0.05), 0.06, 0.076);
    hipsGroup.add(pouch, clasp);
  }

  if (traits.hasGrenades) {
    const grenMat = new THREE.MeshStandardMaterial({
      color: 0x365314,
      map: surf.metalMap,
      bumpMap: surf.metalBump,
      bumpScale: 0.012,
      roughness: 0.48,
      metalness: 0.46,
    });
    [0.055, 0.125].forEach((gx) => {
      const gren = new THREE.Mesh(geos.grenade, grenMat);
      gren.position.set(gx, 0.052, 0.148 * profile.waistScale);
      const pin = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.004, 8, 16), steelMat);
      pin.position.set(gx + 0.012, 0.098, 0.148 * profile.waistScale);
      hipsGroup.add(gren, pin);
    });
  }

  if (traits.hasCanteen) {
    const flask = new THREE.Mesh(geos.canteen, steelMat);
    flask.position.set(-(hipSpan + 0.035), 0.05, -0.1);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.024, 16), trimMat);
    cap.position.set(-(hipSpan + 0.035), 0.112, -0.1);
    hipsGroup.add(flask, cap);
  }

  if (traits.hasRopeCoil) {
    const rope = new THREE.Mesh(
      new THREE.TorusGeometry(0.062, 0.019, 14, 32),
      new THREE.MeshStandardMaterial({
        color: 0xa6875e,
        map: surf.fabricMap,
        bumpMap: surf.fabricBump,
        bumpScale: 0.025,
        roughness: 0.92,
      })
    );
    rope.rotation.y = Math.PI / 2;
    rope.position.set(hipSpan + 0.062, 0.05, -0.06);
    hipsGroup.add(rope);
  }

  if (traits.hasTrophyCharm || isCorpseGrinder) {
    const skull = new THREE.Mesh(geos.skullCharm, boneMat);
    skull.scale.setScalar(isCorpseGrinder ? 1.25 : 1.0);
    skull.position.set(-hipSpan * 0.95, 0.04, 0.148 * profile.waistScale);
    hipsGroup.add(skull);
  }

  if (traits.hasVoxAntenna && !isLeader && !isCorpseGrinder) {
    const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.013, 0.4, 16), steelMat);
    whip.position.set(-shoulderSpan * 0.62, torsoH * 1.18, -(torsoDepth * 0.82 + 0.06));
    whip.rotation.z = 0.12;
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.018, 14, 12), accentMat);
    tip.position.set(-shoulderSpan * 0.68, torsoH * 1.6, -(torsoDepth * 0.82 + 0.06));
    spineGroup.add(whip, tip);
  }

  if (hasGrapple) {
    const winch = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.075, 24), darkSteelMat);
    winch.rotation.z = Math.PI / 2;
    winch.position.set(hipSpan + 0.062, 0.08, 0.05);
    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.1, 18), steelMat);
    claw.rotation.x = Math.PI / 2;
    claw.position.set(hipSpan + 0.062, 0.08, 0.13);
    hipsGroup.add(winch, claw);
  }

  if (hasRefractor) {
    const fieldHalo = new THREE.Mesh(
      new THREE.TorusGeometry(shoulderSpan * 1.18, 0.011, 14, 48),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.4,
      })
    );
    fieldHalo.rotation.x = Math.PI / 2;
    fieldHalo.position.y = torsoH * 0.56;
    spineGroup.add(fieldHalo);
  }

  if (hasSuspensors) {
    [-0.12, 0.12].forEach((sx) => {
      const grav = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.013, 14, 30), accentMat);
      grav.rotation.x = Math.PI / 2;
      grav.position.set(sx, 0.06, 0.145 * profile.waistScale);
      hipsGroup.add(grav);
    });
  }

  // --- ARMOR-AWARE ARTICULATED ARMS & PAULDRONS ---
  const isBareArms =
    profile.bareArmsDefault &&
    (armorKind === 'none' || armorKind === 'flak' || armorKind === 'furnace');
  const leftArmRig = buildSculptedArmRig({
    side: -1,
    thickness: profile.limbThickness,
    isBionic: hasBionicArm && traits.bionicSide === -1,
    isBareSkin: isBareArms,
    armorKind,
    hasUndersuit,
    hasArmWrap: traits.hasArmWrap,
    isCorpseGrinder,
    geos,
    skinMat,
    clothMat,
    meshWeaveMat,
    armorMat,
    leatherMat,
    bootMat,
    steelMat,
    darkSteelMat,
    brassMat: trimMat,
    accentMat,
  });
  leftArmRig.shoulderPivot.position.set(-shoulderSpan, torsoH * 0.85, 0);
  spineGroup.add(leftArmRig.shoulderPivot);

  const rightArmRig = buildSculptedArmRig({
    side: 1,
    thickness: profile.limbThickness,
    isBionic: hasBionicArm && traits.bionicSide === 1,
    isBareSkin: isBareArms,
    armorKind,
    hasUndersuit,
    hasArmWrap: !traits.hasArmWrap && profile.bareArmsDefault,
    isCorpseGrinder,
    geos,
    skinMat,
    clothMat,
    meshWeaveMat,
    armorMat,
    leatherMat,
    bootMat,
    steelMat,
    darkSteelMat,
    brassMat: trimMat,
    accentMat,
  });
  rightArmRig.shoulderPivot.position.set(shoulderSpan, torsoH * 0.85, 0);
  spineGroup.add(rightArmRig.shoulderPivot);

  // Armor-aware shoulder pauldrons:
  // - none: NO pauldrons!
  // - flak: compact stitched shoulder pads (often asymmetric)
  // - mesh: sleek fitted scale-weave shoulder guards
  // - furnace: heavy bolted foundry slabs (squared industrial rivets for Goliath; bone/chain trim for Corpse Grinders!)
  // - carapace / squat_carapace / spyrer / bodiglove: full twin sculpted pauldrons with rim arch & rivets!
  const showLeftPauldron =
    armorKind === 'none'
      ? false
      : armorKind === 'flak'
      ? traits.pauldronStyle !== 2
      : true;
  const showRightPauldron =
    armorKind === 'none'
      ? false
      : armorKind === 'flak'
      ? traits.pauldronStyle === 0 || traits.pauldronStyle === 3
      : armorKind === 'furnace' && isGoliath
      ? traits.pauldronStyle !== 1
      : true;

  const pScale =
    armorKind === 'carapace' || armorKind === 'squat_carapace' || isBruteRole
      ? 1.08
      : armorKind === 'furnace'
      ? 1.04
      : armorKind === 'spyrer'
      ? 0.98
      : armorKind === 'bodiglove' || armorKind === 'hazard_suit'
      ? 0.9
      : armorKind === 'mesh'
      ? 0.82
      : 0.68;

  const pauldronMat =
    armorKind === 'flak'
      ? leatherMat
      : armorKind === 'mesh'
      ? meshWeaveMat
      : armorMat;

  [
    { side: -1 as const, pivot: leftArmRig.shoulderPivot, show: showLeftPauldron },
    { side: 1 as const, pivot: rightArmRig.shoulderPivot, show: showRightPauldron },
  ].forEach(({ side, pivot, show }) => {
    if (!show) return;
    const pauldron = new THREE.Mesh(geos.pauldron, pauldronMat);
    pauldron.scale.set(
      side * pScale * profile.limbThickness,
      pScale * profile.limbThickness,
      pScale * profile.limbThickness
    );
    pauldron.position.set(0, 0.015, 0);
    pauldron.castShadow = true;
    pivot.add(pauldron);

    // Raised trim arch + 3 edge rivet studs along pauldron rim
    if (armorKind !== 'flak') {
      const rimArch = new THREE.Mesh(
        new THREE.TorusGeometry(0.088 * pScale * profile.limbThickness, 0.011, 8, 20, Math.PI),
        trimMat
      );
      rimArch.rotation.y = Math.PI / 2;
      rimArch.position.set(side * 0.032 * pScale * profile.limbThickness, 0.005, 0);
      pivot.add(rimArch);
      [-0.04, 0, 0.04].forEach((rz) => {
        const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 6), steelMat);
        rivet.position.set(side * 0.088 * pScale * profile.limbThickness, -0.012, rz);
        pivot.add(rivet);
      });
    }

    // Distinct shoulder silhouette accents:
    // Goliath = heavy industrial bolted foundry plate & twin exhaust studs (NO cult horns/skulls)
    // Corpse Grinder = jagged butcher hooks & bone-spike teeth
    // Squat Carapace = shoulder flood-lamp pod
    if (isGoliath && (armorKind === 'furnace' || armorKind === 'carapace')) {
      const foundryPlate = new THREE.Mesh(
        new THREE.BoxGeometry(0.045, 0.14 * pScale, 0.16 * pScale),
        darkSteelMat
      );
      foundryPlate.position.set(side * 0.098 * pScale * profile.limbThickness, 0.04, 0);
      foundryPlate.rotation.z = side * -0.24;
      const hazardTrim = new THREE.Mesh(
        new THREE.BoxGeometry(0.052, 0.028, 0.165 * pScale),
        trimMat
      );
      hazardTrim.position.set(side * 0.102 * pScale * profile.limbThickness, 0.085, 0);
      hazardTrim.rotation.z = side * -0.24;
      pivot.add(foundryPlate, hazardTrim);
    } else if (isOrlock && orlockHasHazard && side === -1) {
      // Weathered yellow/black hazard-striped industrial shoulder bumper plate!
      const hazPlate = new THREE.Mesh(
        new THREE.BoxGeometry(0.038, 0.135 * pScale, 0.145 * pScale),
        orlockHazardMat
      );
      hazPlate.position.set(-0.092 * pScale * profile.limbThickness, 0.032, 0);
      hazPlate.rotation.z = 0.24;
      const hazBorder = new THREE.Mesh(
        new THREE.BoxGeometry(0.044, 0.024, 0.152 * pScale),
        darkSteelMat
      );
      hazBorder.position.set(-0.095 * pScale * profile.limbThickness, -0.025, 0);
      hazBorder.rotation.z = 0.24;
      pivot.add(hazPlate, hazBorder);
    } else if (isCorpseGrinder) {
      [-0.032, 0.032].forEach((sz) => {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.11, 10), boneMat);
        spike.position.set(side * 0.09 * pScale, 0.08 * pScale, sz);
        spike.rotation.z = side * -0.58;
        pivot.add(spike);
      });
    } else if (armorKind === 'squat_carapace' && side === -1) {
      const lampPod = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.05, 16), darkSteelMat);
      lampPod.rotation.x = Math.PI / 2;
      lampPod.position.set(-0.075 * pScale, 0.09 * pScale, 0.05);
      const lampLens = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), accentMat);
      lampLens.position.set(-0.075 * pScale, 0.09 * pScale, 0.076);
      pivot.add(lampPod, lampLens);
    }
  });

  if (fighter.thirdArm || (fighter.houseId === 'genestealer' && (isLeader || isChampion))) {
    const mutantArm = buildSculptedArmRig({
      side: 1,
      thickness: profile.limbThickness * 0.82,
      isBionic: false,
      isBareSkin: true,
      armorKind: 'none',
      hasUndersuit: false,
      hasArmWrap: false,
      isCorpseGrinder: false,
      geos,
      skinMat,
      clothMat,
      meshWeaveMat,
      armorMat,
      leatherMat,
      bootMat,
      steelMat,
      darkSteelMat,
      brassMat: trimMat,
      accentMat,
    });
    mutantArm.shoulderPivot.position.set(shoulderSpan * 0.84, torsoH * 0.44, 0.04);
    mutantArm.shoulderPivot.rotation.set(-0.92, -0.28, -0.28);
    mutantArm.elbowPivot.rotation.set(-0.74, 0, 0.16);
    const clawBlade = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.22, 12), steelMat);
    clawBlade.rotation.x = Math.PI;
    clawBlade.position.set(0, -0.1, 0.02);
    mutantArm.wristPivot.add(clawBlade);
    spineGroup.add(mutantArm.shoulderPivot);
  }

  // --- HIGH-POLY SCULPTED HEAD, NECK & HOUSE-SPECIFIC HEADGEAR ---
  const headPivot = new THREE.Group();
  headPivot.position.set(0, torsoH + 0.02, 0.015);
  spineGroup.add(headPivot);

  const neck = new THREE.Mesh(
    geos.neck,
    isHeavyArmor || isSpyrer ? darkSteelMat : skinMat
  );
  neck.scale.setScalar(profile.headScale);
  headPivot.add(neck);

  const headMount = new THREE.Group();
  headMount.position.set(0, 0.15 * profile.headScale, 0.01);
  headMount.scale.setScalar(profile.headScale);
  headPivot.add(headMount);

  const isFullyMasked =
    fighter.houseId === 'enforcers' ||
    fighter.houseId === 'corpsegrinder' ||
    fighter.houseId === 'nomads' ||
    fighter.houseId === 'spyrers' ||
    (fighter.houseId === 'vansaar' && traits.headVariant !== 1) ||
    (fighter.houseId === 'cawdor' && traits.headVariant !== 2);

  const cranium = new THREE.Mesh(geos.cranium, isFullyMasked ? armorMat : skinMat);
  cranium.castShadow = true;
  headMount.add(cranium);

  // Subtle scalp / hair shadow cap material & facial detail materials
  const eyeWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.25,
    metalness: 0.05,
  });
  const pupilMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.15,
    metalness: 0.1,
  });

  // High-detail facial anatomy on unmasked heads: sculpted ears, brow arches, eyes, nose wings & chin detail
  if (!isFullyMasked) {
    // Sculpted ears + ear helixes (with occasional industrial ear-ring or comms stud)
    [-1, 1].forEach((s) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.025, 16, 12), skinMat);
      ear.scale.set(0.55, 1.32, 0.92);
      ear.position.set(s * 0.101, 0.008, -0.006);
      ear.rotation.y = s * -0.22;
      const helix = new THREE.Mesh(
        new THREE.TorusGeometry(0.021, 0.006, 8, 16, Math.PI * 1.35),
        skinMat
      );
      helix.rotation.y = Math.PI / 2;
      helix.position.set(s * 0.106, 0.01, -0.008);
      headMount.add(ear, helix);
      if (s === -1 && (fighter.houseId === 'escher' || fighter.houseId === 'orlock' || fighter.houseId === 'goliath')) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.013, 0.0035, 8, 16), trimMat);
        ring.position.set(s * 0.107, -0.02, -0.003);
        headMount.add(ring);
      }
    });

    // Twin arched eyebrow ridges
    [-1, 1].forEach((s) => {
      const eyebrow = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.032, 8, 12), hairMat);
      eyebrow.rotation.z = Math.PI / 2 + s * 0.16;
      eyebrow.position.set(s * 0.04, 0.044, 0.105);
      headMount.add(eyebrow);

      // Recessed sclera + dark iris pupil + upper eyelid crease
      const eyeBall = new THREE.Mesh(new THREE.SphereGeometry(0.014, 14, 10), eyeWhiteMat);
      eyeBall.scale.set(1.15, 0.72, 0.72);
      eyeBall.position.set(s * 0.038, 0.022, 0.104);
      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 12, 10), pupilMat);
      iris.position.set(s * 0.038, 0.022, 0.112);
      const upperLid = new THREE.Mesh(
        new THREE.TorusGeometry(0.0145, 0.0032, 6, 14, Math.PI),
        skinMat
      );
      upperLid.position.set(s * 0.038, 0.023, 0.106);
      headMount.add(eyeBall, iris, upperLid);
    });

    // Sculpted nasal bridge + tip + nostril wings
    const noseBridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.028, 10, 14), skinMat);
    noseBridge.rotation.x = -0.26;
    noseBridge.position.set(0, 0.004, 0.118);
    const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.0135, 14, 12), skinMat);
    noseTip.scale.set(1.12, 0.85, 1.0);
    noseTip.position.set(0, -0.011, 0.125);
    [-1, 1].forEach((s) => {
      const wing = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 10, 8), skinMat);
      wing.position.set(s * 0.012, -0.015, 0.117);
      headMount.add(wing);
    });
    headMount.add(noseBridge, noseTip);
  } else {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.026, 0.048), armorMat);
    brow.position.set(0, 0.036, 0.094);
    headMount.add(brow);
  }

  // Helper to add a snug high-poly sculpted scalp hair cap beneath mohawks / locks / braids
  const addScalpCap = (mat: THREE.Material, yOff = 0.036, coverage = 0.56, scaleZ = 1.15) => {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.113, 36, 22, 0, Math.PI * 2, 0, Math.PI * coverage),
      mat
    );
    cap.scale.set(1.0, 1.04, scaleZ);
    cap.position.set(0, yOff, -0.005);
    cap.castShadow = true;
    headMount.add(cap);
    return cap;
  };

  // Helper to build a curved multi-segment tapered hair lock along a Catmull-Rom curve
  const addCurvedHairLock = (
    pts: THREE.Vector3[],
    radius: number,
    mat: THREE.Material = hairMat,
    tubularSegs = 20,
    radialSegs = 12
  ) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false);
    // Taper tip gracefully toward the final control point
    const pos = geo.attributes.position;
    const endPt = pts[pts.length - 1];
    for (let i = 0; i < pos.count; i++) {
      const ringIdx = Math.floor(i / (radialSegs + 1));
      const frac = ringIdx / tubularSegs;
      const taper = frac > 0.65 ? Math.max(0.18, 1 - ((frac - 0.65) / 0.35) * 0.82) : 1.0;
      if (taper < 1) {
        const cPt = curve.getPoint(Math.min(1, frac));
        pos.setXYZ(
          i,
          cPt.x + (pos.getX(i) - cPt.x) * taper,
          cPt.y + (pos.getY(i) - cPt.y) * taper,
          cPt.z + (pos.getZ(i) - cPt.z) * taper
        );
      }
    }
    void endPt;
    geo.computeVertexNormals();
    const lock = new THREE.Mesh(geo, mat);
    lock.castShadow = true;
    headMount.add(lock);
    return lock;
  };

  const hv = traits.headVariant;

  if (fighter.houseId === 'spyrers' && spyrerRig) {
    if (spyrerRig === 'orrus') {
      const helm = new THREE.Mesh(geos.sculptedTacticalHelm, armorMat);
      helm.scale.set(1.08, 1.06, 1.08);
      helm.position.y = 0.008;
      const slit = new THREE.Mesh(geos.sculptedVisor, accentMat);
      slit.scale.set(1.04, 0.82, 1.04);
      slit.position.set(0, 0.028, 0.004);
      const jawVent = new THREE.Mesh(geos.sculptedRespirator, darkSteelMat);
      jawVent.scale.set(1.12, 1.05, 1.05);
      jawVent.position.set(0, -0.052, 0.116);
      headMount.add(helm, slit, jawVent);
    } else if (spyrerRig === 'jakara') {
      const visor = new THREE.Mesh(geos.sculptedVisor, accentMat);
      visor.scale.set(0.98, 0.92, 1.0);
      visor.position.set(0, 0.024, 0.002);
      // Swept multi-blade duelist crest
      for (let c = 0; c < 4; c++) {
        const fin = new THREE.Mesh(
          new THREE.ConeGeometry(0.028 - c * 0.003, 0.25 - c * 0.025, 18),
          c % 2 === 0 ? trimMat : armorMat
        );
        fin.position.set(0, 0.19 - c * 0.022, 0.045 - c * 0.062);
        fin.rotation.x = -0.35 - c * 0.2;
        headMount.add(fin);
      }
      const chinGuard = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.12, 20), trimMat);
      chinGuard.rotation.x = Math.PI;
      chinGuard.position.set(0, -0.07, 0.075);
      headMount.add(visor, chinGuard);
    } else if (spyrerRig === 'yeld') {
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.082, 0.19, 32), armorMat);
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, 0.004, 0.145);
      const beakRidge = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.032, 0.16), trimMat);
      beakRidge.position.set(0, 0.035, 0.13);
      const visor = new THREE.Mesh(geos.sculptedVisor, accentMat);
      visor.scale.set(1.0, 0.85, 1.0);
      visor.position.set(0, 0.038, 0.004);
      [-1, 1].forEach((s) => {
        for (let f = 0; f < 2; f++) {
          const fin = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.15 - f * 0.03, 0.15), trimMat);
          fin.position.set(s * (0.108 + f * 0.018), 0.085 - f * 0.025, -0.035 - f * 0.04);
          fin.rotation.z = s * (-0.32 - f * 0.14);
          fin.rotation.x = -0.25;
          headMount.add(fin);
        }
      });
      headMount.add(beak, beakRidge, visor);
    } else {
      const mask = new THREE.Mesh(new THREE.ConeGeometry(0.106, 0.165, 32), darkSteelMat);
      mask.rotation.x = Math.PI / 2;
      mask.position.set(0, -0.01, 0.105);
      headMount.add(mask);
      [
        [-0.042, 0.032, 0.02],
        [0.042, 0.032, 0.02],
        [-0.022, 0.065, 0.016],
        [0.022, 0.065, 0.016],
        [-0.056, 0.058, 0.012],
        [0.056, 0.058, 0.012],
      ].forEach(([ex, ey, er]) => {
        const bezel = new THREE.Mesh(new THREE.TorusGeometry(er, 0.005, 8, 18), trimMat);
        bezel.position.set(ex, ey, 0.118);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(er * 0.9, 18, 14), accentMat);
        eye.position.set(ex, ey, 0.122);
        headMount.add(bezel, eye);
      });
    }
  } else if (fighter.houseId === 'escher') {
    // Rich high-poly Escher punk hair: curved overlapping mohawk plumes, segmented braids with cuffs, swept bangs & feathered crests!
    if (hv === 0) {
      addScalpCap(darkSteelMat, 0.042, 0.45);
      // 7 layered curved mohawk spikes + flanking feather plumes
      for (let i = 0; i < 7; i++) {
        const zOff = 0.085 - i * 0.038;
        const h = 0.24 - Math.abs(i - 2) * 0.024;
        addCurvedHairLock(
          [
            new THREE.Vector3(0, 0.115 - i * 0.008, zOff),
            new THREE.Vector3(0, 0.115 + h * 0.52, zOff - 0.025),
            new THREE.Vector3(0, 0.115 + h, zOff - 0.075 - i * 0.008),
          ],
          0.032 - i * 0.0022,
          hairMat,
          18,
          12
        );
      }
      // Subtle shaved-side hair locks sweeping past temples
      [-1, 1].forEach((s) => {
        addCurvedHairLock(
          [
            new THREE.Vector3(s * 0.078, 0.078, 0.03),
            new THREE.Vector3(s * 0.112, 0.025, 0.045),
            new THREE.Vector3(s * 0.098, -0.045, 0.052),
          ],
          0.014,
          hairMat,
          14,
          10
        );
      });
    } else if (hv === 1) {
      addScalpCap(hairMat, 0.038, 0.56);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.014, 18, 44), trimMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.068;
      const bandGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.02, 0), accentMat);
      bandGem.position.set(0, 0.072, 0.118);
      headMount.add(band, bandGem);
      // Swept forehead bangs
      for (let b = -2; b <= 2; b++) {
        addCurvedHairLock(
          [
            new THREE.Vector3(b * 0.024, 0.095, 0.08),
            new THREE.Vector3(b * 0.03 + 0.016, 0.072, 0.112),
            new THREE.Vector3(b * 0.034 + 0.028, 0.042, 0.11),
          ],
          0.013,
          hairMat,
          12,
          10
        );
      }
      // Twin thick segmented flowing braids with brass hair-cuffs!
      [-1, 1].forEach((s) => {
        addCurvedHairLock(
          [
            new THREE.Vector3(s * 0.065, 0.072, -0.065),
            new THREE.Vector3(s * 0.118, 0.01, -0.145),
            new THREE.Vector3(s * 0.132, -0.11, -0.17),
            new THREE.Vector3(s * 0.095, -0.24, -0.155),
          ],
          0.034,
          hairMat,
          24,
          14
        );
        // Secondary fine loose ribbon strand beside each braid
        addCurvedHairLock(
          [
            new THREE.Vector3(s * 0.072, 0.06, -0.055),
            new THREE.Vector3(s * 0.138, -0.04, -0.11),
            new THREE.Vector3(s * 0.148, -0.17, -0.125),
          ],
          0.015,
          hairMat,
          16,
          10
        );
        // 3 metallic braid-binding cuffs along each braid
        [
          [s * 0.098, 0.036, -0.115],
          [s * 0.128, -0.055, -0.162],
          [s * 0.114, -0.165, -0.166],
        ].forEach(([cx, cy, cz]) => {
          const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.007, 10, 20), trimMat);
          cuff.rotation.x = Math.PI / 2;
          cuff.position.set(cx, cy, cz);
          headMount.add(cuff);
        });
      });
    } else if (hv === 2) {
      addScalpCap(hairMat, 0.038, 0.54);
      // Dramatic asymmetric swept multi-strand punk mane cascading to the right!
      for (let i = 0; i < 6; i++) {
        const zOff = 0.07 - i * 0.042;
        addCurvedHairLock(
          [
            new THREE.Vector3(-0.045, 0.11 - i * 0.008, zOff),
            new THREE.Vector3(0.065, 0.135 - i * 0.01, zOff - 0.015),
            new THREE.Vector3(0.145 + (i % 2) * 0.02, 0.035 - i * 0.018, zOff - 0.045),
            new THREE.Vector3(0.135, -0.11 - i * 0.015, zOff - 0.07),
          ],
          0.025,
          hairMat,
          22,
          12
        );
      }
      // Sculpted chem-respirator half-mask with twin side filter canisters
      const mask = new THREE.Mesh(geos.sculptedRespirator, darkSteelMat);
      mask.scale.set(0.96, 0.94, 0.96);
      mask.position.set(0, -0.042, 0.104);
      const maskGrill = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.028, 20), steelMat);
      maskGrill.rotation.x = Math.PI / 2;
      maskGrill.position.set(0, -0.045, 0.132);
      [-1, 1].forEach((s) => {
        const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.042, 16), trimMat);
        canister.rotation.z = s * 0.6;
        canister.rotation.x = Math.PI / 2;
        canister.position.set(s * 0.064, -0.048, 0.104);
        headMount.add(canister);
      });
      headMount.add(mask, maskGrill);
    } else {
      addScalpCap(hairMat, 0.04, 0.52);
      // High-volume feathered punk crest built from 6 curved blades + 2 side temple plumes
      for (let i = 0; i < 6; i++) {
        const z = 0.08 - i * 0.042;
        addCurvedHairLock(
          [
            new THREE.Vector3(0, 0.11, z),
            new THREE.Vector3(0, 0.24 - i * 0.012, z - 0.035),
            new THREE.Vector3(0, 0.275 - i * 0.022, z - 0.095),
          ],
          0.034 - i * 0.002,
          hairMat,
          18,
          12
        );
      }
      [-1, 1].forEach((s) => {
        addCurvedHairLock(
          [
            new THREE.Vector3(s * 0.06, 0.1, -0.02),
            new THREE.Vector3(s * 0.125, 0.14, -0.09),
            new THREE.Vector3(s * 0.145, 0.07, -0.17),
          ],
          0.022,
          accentMat,
          16,
          10
        );
      });
      // Contoured wrap-around Escher cyber-shades
      const shades = new THREE.Mesh(geos.sculptedVisor, accentMat);
      shades.scale.set(0.96, 0.78, 0.96);
      shades.position.set(0, 0.025, 0.002);
      headMount.add(shades);
    }
  } else if (fighter.houseId === 'goliath') {
    // Distinct House Goliath Industrial Forge-Punk Headgear (high-poly layered mohawks, dermal studs, riveted welder helms, bolted iron jaws & braided topknots!)
    if (hv === 0) {
      // Shaved dermal-studded scalp + 6 thick serrated punk mohawk blades
      for (let m = 0; m < 6; m++) {
        const z = 0.082 - m * 0.042;
        const h = 0.24 - m * 0.016;
        addCurvedHairLock(
          [
            new THREE.Vector3(0, 0.11, z),
            new THREE.Vector3(0, 0.11 + h * 0.56, z - 0.02),
            new THREE.Vector3(0, 0.11 + h, z - 0.062),
          ],
          0.038 - m * 0.0025,
          hairMat,
          16,
          12
        );
      }
      const browBand = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.014, 12, 32), steelMat);
      browBand.rotation.x = Math.PI / 2;
      browBand.position.y = 0.064;
      headMount.add(browBand);
      // 6 bolted dermal forehead studs
      [-0.06, -0.03, 0, 0.03, 0.06].forEach((sx) => {
        const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.009, 0.018, 10), trimMat);
        stud.rotation.x = Math.PI / 2;
        stud.position.set(sx, 0.066, 0.116);
        headMount.add(stud);
      });
    } else if (hv === 1) {
      // Sculpted Forge-Welder Helmet with contoured armored shell, wrap visor slit & cheek vent pipes
      const welderHelm = new THREE.Mesh(geos.sculptedTacticalHelm, armorMat);
      welderHelm.scale.set(1.04, 1.02, 1.04);
      welderHelm.position.y = 0.008;
      const slit = new THREE.Mesh(geos.sculptedVisor, accentMat);
      slit.scale.set(1.01, 0.72, 1.01);
      slit.position.set(0, 0.028, 0.004);
      const jawGrill = new THREE.Mesh(geos.sculptedRespirator, darkSteelMat);
      jawGrill.scale.set(1.08, 1.04, 1.04);
      jawGrill.position.set(0, -0.048, 0.114);
      [-1, 1].forEach((s) => {
        const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.032, 16), steelMat);
        hinge.rotation.z = Math.PI / 2;
        hinge.position.set(s * 0.124, 0.028, 0.025);
        const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.072, 12), trimMat);
        vent.rotation.z = s * 0.35;
        vent.position.set(s * 0.068, -0.056, 0.122);
        headMount.add(hinge, vent);
      });
      headMount.add(welderHelm, slit, jawGrill);
    } else if (hv === 2) {
      // Sculpted Bolted Iron Jaw Guard + High-Poly Braided Topknot with Steel Cuff + Chem-Stimm Feed Tubes!
      const ironJaw = new THREE.Mesh(geos.sculptedRespirator, steelMat);
      ironJaw.scale.set(1.18, 1.12, 1.12);
      ironJaw.position.set(0, -0.052, 0.106);
      [-0.052, 0, 0.052].forEach((bx) => {
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.02, 10), trimMat);
        bolt.rotation.x = Math.PI / 2;
        bolt.position.set(bx, -0.052, 0.132);
        headMount.add(bolt);
      });
      const knotCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.036, 0.032, 20), trimMat);
      knotCuff.position.set(0, 0.155, -0.018);
      headMount.add(knotCuff);
      // 4 flowing topknot tail locks bursting out of the brass cuff!
      for (let k = 0; k < 4; k++) {
        const ang = (k / 4) * Math.PI * 2;
        addCurvedHairLock(
          [
            new THREE.Vector3(Math.cos(ang) * 0.014, 0.165, -0.018 + Math.sin(ang) * 0.014),
            new THREE.Vector3(Math.cos(ang) * 0.048, 0.25, -0.065 + Math.sin(ang) * 0.03),
            new THREE.Vector3(Math.cos(ang) * 0.065, 0.17, -0.155 + Math.sin(ang) * 0.04),
            new THREE.Vector3(Math.cos(ang) * 0.045, 0.04, -0.195),
          ],
          0.024,
          hairMat,
          20,
          12
        );
      }
      const tubeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.065, 0.09, -0.04),
        new THREE.Vector3(0.145, 0.04, -0.13),
        new THREE.Vector3(0.095, -0.1, -0.15),
      ]);
      const stimTube = new THREE.Mesh(new THREE.TubeGeometry(tubeCurve, 28, 0.015, 14, false), accentMat);
      headMount.add(ironJaw, stimTube);
    } else {
      // Twin-Ridge Double Punk Mohawks + Round Welder Goggles + Vented Rebreather!
      [-0.045, 0.045].forEach((mx) => {
        for (let m = 0; m < 5; m++) {
          const z = 0.072 - m * 0.042;
          addCurvedHairLock(
            [
              new THREE.Vector3(mx, 0.102, z),
              new THREE.Vector3(mx * 1.18, 0.215 - m * 0.014, z - 0.02),
              new THREE.Vector3(mx * 1.28, 0.235 - m * 0.022, z - 0.062),
            ],
            0.024,
            hairMat,
            16,
            10
          );
        }
      });
      const grille = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.054, 0.06, 26), steelMat);
      grille.rotation.x = Math.PI / 2;
      grille.position.set(0, -0.046, 0.106);
      [-1, 1].forEach((s) => {
        const gogFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.042, 22), trimMat);
        gogFrame.rotation.x = Math.PI / 2;
        gogFrame.position.set(s * 0.044, 0.03, 0.106);
        const gogLens = new THREE.Mesh(new THREE.SphereGeometry(0.024, 16, 12), accentMat);
        gogLens.scale.set(1, 1, 0.55);
        gogLens.position.set(s * 0.044, 0.03, 0.124);
        headMount.add(gogFrame, gogLens);
      });
      headMount.add(grille);
    }
  } else if (fighter.houseId === 'orlock') {
    if (hv === 0) {
      // Folded Biker Bandana with rear knot & trailing tails + sculpted hair tufts + beveled dual work-goggles!
      addScalpCap(hairMat, 0.038, 0.52);
      const bandana = new THREE.Mesh(
        new THREE.CylinderGeometry(0.116, 0.116, 0.064, 40),
        orlockHasHazard ? orlockHazardMat : armorMat
      );
      bandana.position.y = 0.065;
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.026, 14, 12), armorMat);
      knot.position.set(0, 0.055, -0.125);
      [-1, 1].forEach((s) => {
        addCurvedHairLock(
          [
            new THREE.Vector3(0, 0.052, -0.125),
            new THREE.Vector3(s * 0.042, 0.01, -0.165),
            new THREE.Vector3(s * 0.065, -0.065, -0.175),
          ],
          0.015,
          armorMat,
          14,
          10
        );
        addCurvedHairLock(
          [
            new THREE.Vector3(s * 0.085, 0.038, -0.025),
            new THREE.Vector3(s * 0.102, -0.018, -0.04),
            new THREE.Vector3(s * 0.092, -0.075, -0.052),
          ],
          0.018,
          hairMat,
          14,
          10
        );
        const gog = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 26), trimMat);
        gog.rotation.x = Math.PI / 2;
        gog.position.set(s * 0.044, 0.076, 0.108);
        const gogLens = new THREE.Mesh(new THREE.SphereGeometry(0.022, 16, 12), accentMat);
        gogLens.scale.set(1, 1, 0.5);
        gogLens.position.set(s * 0.044, 0.076, 0.125);
        headMount.add(gog, gogLens);
      });
      headMount.add(bandana, knot);
    } else if (hv === 1) {
      // Ribbed Industrial Construction Hard-Hat with front safety brim, clip-on work lamp, ear defenders & safety goggles!
      const hardHatMat = orlockHasHazard ? orlockSafetyVestMat : darkSteelMat;
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.132, 42, 26, 0, Math.PI * 2, 0, Math.PI * 0.54),
        hardHatMat
      );
      dome.position.y = 0.04;
      // Classic molded top reinforcement ridge on industrial hard-hat
      const centerRib = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.24), hardHatMat);
      centerRib.position.set(0, 0.162, 0.005);
      // Wraparound safety brim with extended front bill
      const hatBrim = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.013, 12, 36), hardHatMat);
      hatBrim.rotation.x = Math.PI / 2;
      hatBrim.position.y = 0.046;
      const frontBill = new THREE.Mesh(
        new THREE.CylinderGeometry(0.132, 0.138, 0.015, 24, 1, false, -0.82, 1.64),
        orlockHasHazard ? orlockHazardMat : hardHatMat
      );
      frontBill.position.set(0, 0.046, 0.058);
      frontBill.rotation.x = 0.12;
      // Clip-on headlamp pod on front brow
      const lampHousing = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.034, 0.038), darkSteelMat);
      lampHousing.position.set(0, 0.088, 0.125);
      const lampLens = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.012, 16), accentMat);
      lampLens.rotation.x = Math.PI / 2;
      lampLens.position.set(0, 0.088, 0.145);
      // Heavy industrial ear-defender muffs on both sides
      [-1, 1].forEach((s) => {
        const muff = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.026, 18), darkSteelMat);
        muff.rotation.z = Math.PI / 2;
        muff.position.set(s * 0.118, 0.008, -0.004);
        const muffCap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.024, 0.024, 0.03, 16),
          orlockHasHazard ? orlockSafetyVestMat : trimMat
        );
        muffCap.rotation.z = Math.PI / 2;
        muffCap.position.set(s * 0.122, 0.008, -0.004);
        headMount.add(muff, muffCap);
      });
      const shades = new THREE.Mesh(geos.sculptedVisor, accentMat);
      shades.scale.set(0.95, 0.78, 0.96);
      shades.position.set(0, 0.024, 0.002);
      for (let h = -2; h <= 2; h++) {
        addCurvedHairLock(
          [
            new THREE.Vector3(h * 0.032, 0.03, -0.098),
            new THREE.Vector3(h * 0.038, -0.035, -0.126),
            new THREE.Vector3(h * 0.04, -0.095, -0.118),
          ],
          0.019,
          hairMat,
          14,
          10
        );
      }
      headMount.add(dome, centerRib, hatBrim, frontBill, lampHousing, lampLens, shades);
    } else if (hv === 2) {
      // Full Multi-Strand Swept Road-Warrior Hair + industrial safety visor & optional work ear-comms!
      addScalpCap(hairMat, 0.038, 0.56);
      for (let i = 0; i < 9; i++) {
        const col = (i % 3) - 1;
        const row = Math.floor(i / 3);
        const xBase = col * 0.045;
        const zBase = 0.075 - row * 0.062;
        addCurvedHairLock(
          [
            new THREE.Vector3(xBase, 0.118 - row * 0.008, zBase),
            new THREE.Vector3(xBase * 1.15, 0.155 - row * 0.012, zBase - 0.055),
            new THREE.Vector3(xBase * 1.2, 0.095 - row * 0.035, zBase - 0.125),
          ],
          0.027,
          hairMat,
          16,
          12
        );
      }
      [-1, 1].forEach((s) => {
        const burn = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.065, 0.038), hairMat);
        burn.position.set(s * 0.096, -0.008, 0.032);
        headMount.add(burn);
      });
      const visor = new THREE.Mesh(geos.sculptedVisor, trimMat);
      visor.scale.set(0.96, 0.82, 0.96);
      visor.position.set(0, 0.025, 0.002);
      headMount.add(visor);
    } else {
      // Industrial Foreman Work-Cap with hazard-stripe brim accent, dust-respirator & protective goggles
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.122, 36, 22, 0, Math.PI * 2, 0, Math.PI * 0.52),
        orlockHasHazard ? orlockSafetyVestMat : leatherMat
      );
      cap.position.y = 0.042;
      const capBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.121, 0.124, 0.038, 36),
        orlockHasHazard ? orlockHazardMat : leatherMat
      );
      capBand.position.y = 0.062;
      const brim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.128, 0.014, 24, 1, false, -0.75, 1.5),
        leatherMat
      );
      brim.position.set(0, 0.054, 0.058);
      brim.rotation.x = 0.14;
      const resp = new THREE.Mesh(geos.sculptedRespirator, steelMat);
      resp.position.set(0, -0.045, 0.105);
      for (let h = -2; h <= 2; h++) {
        addCurvedHairLock(
          [
            new THREE.Vector3(h * 0.034, 0.032, -0.095),
            new THREE.Vector3(h * 0.038, -0.032, -0.115),
          ],
          0.018,
          hairMat,
          10,
          10
        );
      }
      headMount.add(cap, capBand, brim, resp);
    }
  } else if (fighter.houseId === 'cawdor') {
    if (hv === 0) {
      // Variant 0: Continuous sculpted drooping executioner/pilgrim sackcloth hood + burlap face-sack + hemp noose + prayer strip!
      const hoodShell = new THREE.Mesh(geos.sculptedHood, clothMat);
      hoodShell.scale.set(1.04, 1.06, 1.08);
      hoodShell.position.set(0, 0.01, -0.005);
      // Rough stitched executioner face-sack peeking inside the shadowed cowl
      const faceSack = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.116, 0.18, 28), cawdorRagPatchMat);
      faceSack.position.set(0, -0.008, 0.012);
      // Knotted hemp noose-rope tied tight around brow & neck
      const browRope = new THREE.Mesh(new THREE.TorusGeometry(0.136, 0.012, 10, 32), cawdorRopeMat);
      browRope.rotation.x = Math.PI / 2 + 0.1;
      browRope.position.set(0, 0.072, 0.004);
      const neckNoose = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.013, 10, 28), cawdorRopeMat);
      neckNoose.rotation.x = Math.PI / 2;
      neckNoose.position.set(0, -0.095, 0.005);
      // Uneven darkened eye cutouts with glowing fanatic eyes peering through
      [-0.036, 0.036].forEach((ex, i) => {
        const slit = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.02, 0.016), cawdorSootRagMat);
        slit.position.set(ex, 0.024, 0.114);
        slit.rotation.z = i === 0 ? 0.15 : -0.12;
        const eyeGlow = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 10), cawdorFlameMat);
        eyeGlow.position.set(ex, 0.024, 0.122);
        headMount.add(slit, eyeGlow);
      });
      // Parchment prayer scroll tucked under the brow rope!
      addCawdorPuritySeal(headMount, 0.088, 0.065, 0.092, 0.72, 0.12);
      headMount.add(hoodShell, faceSack, browRope, neckNoose);
    } else if (hv === 1) {
      // Variant 1: Candle-Crowned Iron Penitent Mask — welded cross, barbed iron halo, 4 dripping candles & tattered cowl drape!
      const mask = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.114, 0.235, 36), darkSteelMat);
      mask.position.y = 0.02;
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.185, 0.038), trimMat);
      crossV.position.set(0, 0.028, 0.116);
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.128, 0.024, 0.036), trimMat);
      crossH.position.set(0, 0.056, 0.116);
      const crownRim = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.015, 10, 32), trimMat);
      crownRim.rotation.x = Math.PI / 2;
      crownRim.position.y = 0.132;
      // Spiked wrought-iron penitent halo arch rising behind the mask
      const haloArch = new THREE.Mesh(
        new THREE.TorusGeometry(0.165, 0.01, 10, 28, Math.PI * 1.15),
        darkSteelMat
      );
      haloArch.position.set(0, 0.09, -0.055);
      haloArch.rotation.z = -0.24;
      for (let sp = 0; sp < 5; sp++) {
        const a = Math.PI * 0.12 + (sp / 4) * Math.PI * 0.76;
        const ray = new THREE.Mesh(new THREE.ConeGeometry(0.01, 0.065, 8), trimMat);
        ray.position.set(Math.cos(a) * 0.195, 0.09 + Math.sin(a) * 0.195, -0.055);
        ray.rotation.z = a - Math.PI / 2;
        headMount.add(ray);
      }
      // Ragged hood cloth hanging down the back of the iron mask
      const backVeil = new THREE.Mesh(
        new THREE.CylinderGeometry(0.124, 0.145, 0.18, 20, 1, true, Math.PI * 0.65, Math.PI * 0.7),
        clothMat
      );
      backVeil.position.set(0, -0.02, -0.015);
      headMount.add(mask, crossV, crossH, crownRim, haloArch, backVeil);
      // 4 uneven dripping tallow candles melted onto the iron crown!
      [
        [-0.065, 0.025, 0.088, 0.014],
        [-0.018, -0.012, 0.126, 0.015],
        [0.032, 0.02, 0.096, 0.013],
        [0.068, -0.02, 0.072, 0.012],
      ].forEach(([cx, cz, ch, cr]) => {
        addCawdorVotiveCandle(headMount, cx, 0.136, cz, ch, cr);
      });
    } else if (hv === 2) {
      // Variant 2: Exposed gaunt zealot face wrapped in frayed bandages, crooked hood, matted locks & wrought-iron barbed penitent halo!
      const halfHood = new THREE.Mesh(
        new THREE.SphereGeometry(0.136, 34, 24, Math.PI * 0.5, Math.PI, 0, Math.PI * 0.76),
        clothMat
      );
      halfHood.rotation.y = Math.PI * 0.5;
      halfHood.position.set(0, 0.032, -0.018);
      // Frayed chin & jaw bandage wrap
      const jawWrap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.114, 0.106, 0.072, 26),
        cawdorParchmentMat
      );
      jawWrap.position.set(0, -0.052, 0.012);
      // Straggly matted hair locks poking from beneath the hood
      [-0.068, -0.028, 0.024, 0.068].forEach((hx, idx) => {
        addCurvedHairLock(
          [
            new THREE.Vector3(hx, 0.095, 0.055),
            new THREE.Vector3(hx * 1.15, 0.045, 0.095),
            new THREE.Vector3(hx * 1.05, -0.025 - (idx % 2) * 0.02, 0.085),
          ],
          0.016,
          hairMat,
          12,
          10
        );
      });
      // Wrought-iron spiked halo-crown bolted above the brow + hanging wax purity seal
      const ironHalo = new THREE.Mesh(new THREE.TorusGeometry(0.142, 0.011, 10, 30), darkSteelMat);
      ironHalo.rotation.x = Math.PI / 2 - 0.35;
      ironHalo.position.set(0, 0.135, -0.035);
      for (let n = 0; n < 6; n++) {
        const na = (n / 6) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.048, 8), trimMat);
        spike.position.set(Math.cos(na) * 0.158, 0.148 + Math.sin(na) * 0.045, -0.035 + Math.sin(na) * 0.14);
        headMount.add(spike);
      }
      addCawdorPuritySeal(headMount, -0.105, 0.06, 0.065, -0.8, 0.13);
      headMount.add(halfHood, jawWrap, ironHalo);
    } else {
      // Variant 3: Redemptionist Scrap-Iron Bell/Mitre Helm with flaming grate visor, iron sunburst crest & tattered nape veil!
      const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.156, 0.25, 36), steelMat);
      bell.position.y = 0.062;
      const bellRim = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.013, 10, 34), trimMat);
      bellRim.rotation.x = Math.PI / 2;
      bellRim.position.y = -0.062;
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.138, 0.026, 0.05), cawdorFlameMat);
      slit.position.set(0, 0.024, 0.126);
      // Vertical iron visor bars over the glowing grate slit
      [-0.042, -0.014, 0.014, 0.042].forEach((bx) => {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.042, 0.056), darkSteelMat);
        bar.position.set(bx, 0.024, 0.128);
        headMount.add(bar);
      });
      // Sunburst Redemptionist brow icon + single votive candle melted on helm crown!
      const crestPlate = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 1), trimMat);
      crestPlate.scale.set(1.0, 1.35, 0.32);
      crestPlate.position.set(0, 0.155, 0.095);
      addCawdorVotiveCandle(headMount, 0, 0.186, -0.005, 0.09, 0.015);
      const napeRag = new THREE.Mesh(
        new THREE.BoxGeometry(0.19, 0.16, 0.016),
        cawdorRagPatchMat
      );
      napeRag.position.set(0, -0.095, -0.11);
      napeRag.rotation.x = 0.28;
      headMount.add(bell, bellRim, slit, crestPlate, napeRag);
    }
  } else if (fighter.houseId === 'delaque') {
    if (hv === 1) {
      const hood = new THREE.Mesh(geos.sculptedHood, clothMat);
      hood.scale.set(1.02, 1.04, 1.05);
      hood.position.set(0, 0.008, -0.004);
      headMount.add(hood);
    } else {
      // Sculpted cranial neural-plug cables along shaved Delaque skull
      [-1, 1].forEach((s) => {
        const plug = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.024, 14), steelMat);
        plug.rotation.z = Math.PI / 2;
        plug.position.set(s * 0.104, 0.055, -0.015);
        const wireCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(s * 0.108, 0.055, -0.015),
          new THREE.Vector3(s * 0.118, -0.01, -0.075),
          new THREE.Vector3(s * 0.075, -0.1, -0.09),
        ]);
        const wire = new THREE.Mesh(new THREE.TubeGeometry(wireCurve, 18, 0.007, 8, false), darkSteelMat);
        headMount.add(plug, wire);
      });
    }
    const lenses =
      hv === 0
        ? [
            [-0.04, 0.024, 0.024],
            [0.04, 0.024, 0.024],
            [0, 0.068, 0.02],
          ]
        : hv === 3
        ? [[0.04, 0.026, 0.028]]
        : [
            [-0.04, 0.024, 0.024],
            [0.04, 0.024, 0.024],
          ];
    lenses.forEach(([lx, ly, rad]) => {
      const mount = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 1.1, 0.042, 28), darkSteelMat);
      mount.rotation.x = Math.PI / 2;
      mount.position.set(lx, ly, 0.112);
      const aperture = new THREE.Mesh(new THREE.TorusGeometry(rad * 0.92, 0.005, 10, 22), trimMat);
      aperture.position.set(lx, ly, 0.132);
      const lens = new THREE.Mesh(new THREE.SphereGeometry(rad * 0.78, 22, 16), accentMat);
      lens.position.set(lx, ly, 0.13);
      headMount.add(mount, aperture, lens);
    });
    if (hv === 2) {
      const vox = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.044, 0.048, 28), steelMat);
      vox.rotation.x = Math.PI / 2;
      vox.position.set(0, -0.046, 0.106);
      const voxRing = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.007, 10, 24), trimMat);
      voxRing.position.set(0, -0.046, 0.128);
      headMount.add(vox, voxRing);
    }
  } else if (fighter.houseId === 'vansaar') {
    if (hv === 1) {
      addScalpCap(hairMat, 0.04, 0.5);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.116, 0.017, 18, 44), steelMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.062;
      const mono = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.04, 0.042), accentMat);
      mono.position.set(0.042, 0.025, 0.114);
      const earPod = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.032, 18), trimMat);
      earPod.rotation.z = Math.PI / 2;
      earPod.position.set(0.112, 0.022, 0.01);
      headMount.add(band, mono, earPod);
      // 9 curved cyber-dreadlocks with metallic rings cascading down back of neck
      for (let d = -4; d <= 4; d++) {
        const dx = d * 0.023;
        const zArch = -0.07 - Math.cos((d / 4) * 1.1) * 0.042;
        addCurvedHairLock(
          [
            new THREE.Vector3(dx, 0.075, zArch),
            new THREE.Vector3(dx * 1.18, -0.015, zArch - 0.048),
            new THREE.Vector3(dx * 1.15, -0.155 - (Math.abs(d) % 2) * 0.035, zArch - 0.055),
          ],
          0.0155,
          hairMat,
          18,
          10
        );
      }
    } else {
      // Sculpted Van Saar aerodynamic enviro-helmet + panoramic curved visor + respirator chin-vent
      const vsHelm = new THREE.Mesh(geos.sculptedTacticalHelm, armorMat);
      vsHelm.scale.set(1.0, 1.02, 1.03);
      vsHelm.position.y = 0.006;
      const visor = new THREE.Mesh(geos.sculptedVisor, accentMat);
      visor.scale.set(1.01, 1.08, 1.01);
      visor.position.set(0, 0.026, 0.004);
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.055, 0.21), steelMat);
      crest.position.set(0, 0.152, -0.02);
      const chinVent = new THREE.Mesh(geos.sculptedRespirator, darkSteelMat);
      chinVent.scale.set(0.88, 0.88, 0.94);
      chinVent.position.set(0, -0.054, 0.106);
      headMount.add(vsHelm, visor, crest, chinVent);
    }
  } else if (fighter.houseId === 'enforcers') {
    // Sculpted Palanite Enforcer riot-suppression helm + recessed panoramic visor + contoured vox-grille
    const enfHelm = new THREE.Mesh(geos.sculptedTacticalHelm, armorMat);
    enfHelm.scale.set(1.04, 1.03, 1.04);
    enfHelm.position.y = 0.008;
    const visor = new THREE.Mesh(geos.sculptedVisor, accentMat);
    visor.scale.set(1.02, 1.02, 1.02);
    visor.position.set(0, 0.028, 0.005);
    const chinGuard = new THREE.Mesh(geos.sculptedRespirator, darkSteelMat);
    chinGuard.scale.set(1.06, 1.02, 1.04);
    chinGuard.position.set(0, -0.05, 0.112);
    const voxSlit = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.022, 0.024), steelMat);
    voxSlit.position.set(0, -0.052, 0.136);
    headMount.add(enfHelm, visor, chinGuard, voxSlit);
    if (hv === 2 || isLeader) {
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.075, 0.225), trimMat);
      crest.position.set(0, 0.162, -0.01);
      const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.2, 10), steelMat);
      antenna.position.set(-0.126, 0.13, -0.01);
      headMount.add(crest, antenna);
    } else if (hv === 3) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.088, 0.078), steelMat);
      pod.position.set(0.136, 0.042, 0.038);
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.016, 14, 10), accentMat);
      lens.position.set(0.136, 0.048, 0.078);
      headMount.add(pod, lens);
    }
  } else if (fighter.houseId === 'corpsegrinder') {
    // UNMISTAKABLE SCULPTED CORPSE GRINDER BONE-AND-IRON SKULL MASKS (deep orbital sockets + zygomatic bone ridges + iron jaw cage!)
    const boneMask = new THREE.Mesh(geos.sculptedMaskSkull, boneMat);
    boneMask.scale.set(1.04, 1.04, 1.04);
    boneMask.position.set(0, 0.004, 0.0);
    const ironJawGrill = new THREE.Mesh(geos.sculptedRespirator, darkSteelMat);
    ironJawGrill.scale.set(1.16, 1.08, 1.08);
    ironJawGrill.position.set(0, -0.056, 0.108);
    // Glowing recessed eyes inside the sculpted skull orbitals
    [-0.042, 0.042].forEach((ex) => {
      const eyeGlow = new THREE.Mesh(new THREE.SphereGeometry(0.017, 14, 12), accentMat);
      eyeGlow.scale.set(1.35, 0.65, 0.7);
      eyeGlow.position.set(ex, 0.034, 0.13);
      headMount.add(eyeGlow);
    });
    // Vertical slaughterhouse mouth cage bars
    for (let gb = -2; gb <= 2; gb++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.092, 10), steelMat);
      bar.position.set(gb * 0.026, -0.056, 0.146);
      headMount.add(bar);
    }
    headMount.add(boneMask, ironJawGrill);

    if (hv === 0) {
      [-1, 1].forEach((s) => {
        const hornCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(s * 0.09, 0.11, 0.05),
          new THREE.Vector3(s * 0.21, 0.18, 0.02),
          new THREE.Vector3(s * 0.24, 0.29, 0.1),
          new THREE.Vector3(s * 0.17, 0.36, 0.18),
        ]);
        const horn = new THREE.Mesh(new THREE.TubeGeometry(hornCurve, 24, 0.027, 16, false), boneMat);
        const hornRing = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 8, 18), trimMat);
        hornRing.position.set(s * 0.125, 0.135, 0.04);
        hornRing.rotation.y = s * 0.7;
        const hornTip = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.095, 16), boneMat);
        hornTip.position.set(s * 0.15, 0.39, 0.21);
        hornTip.rotation.x = 0.5;
        hornTip.rotation.z = s * 0.4;
        headMount.add(horn, hornRing, hornTip);
      });
    } else if (hv === 1) {
      const crown = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.265, 0.225), darkSteelMat);
      crown.position.set(0, 0.19, 0.01);
      headMount.add(crown);
      for (let i = -2; i <= 2; i++) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.021, 0.17, 14), boneMat);
        spike.position.set(i * 0.048, 0.178, 0.065);
        spike.rotation.z = i * -0.18;
        headMount.add(spike);
      }
    } else if (hv === 2) {
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.225, 0.185), steelMat);
      crest.position.set(0, 0.182, 0.04);
      headMount.add(crest);
      [-1, 1].forEach((s) => {
        const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.175, 16), boneMat);
        tusk.position.set(s * 0.105, -0.06, 0.132);
        tusk.rotation.z = s * -0.45;
        tusk.rotation.x = 0.32;
        headMount.add(tusk);
      });
    } else {
      const hood = new THREE.Mesh(geos.sculptedHood, clothMat);
      hood.scale.set(1.1, 1.12, 1.12);
      hood.position.set(0, 0.014, -0.004);
      const chainCollar = new THREE.Mesh(new THREE.TorusGeometry(0.136, 0.018, 12, 30), steelMat);
      chainCollar.rotation.x = Math.PI / 2;
      chainCollar.position.set(0, -0.1, 0.02);
      headMount.add(hood, chainCollar);
    }
  } else if (fighter.houseId === 'nomads') {
    const hood = new THREE.Mesh(geos.sculptedHood, clothMat);
    hood.scale.set(1.05, 1.06, 1.06);
    hood.position.set(0, 0.01, -0.004);
    const headWrap = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.018, 12, 32), leatherMat);
    headWrap.rotation.x = Math.PI / 2;
    headWrap.position.y = 0.07;
    const snout = new THREE.Mesh(geos.sculptedRespirator, darkSteelMat);
    snout.scale.set(1.06, 1.04, 1.18);
    snout.position.set(0, -0.042, 0.112);
    [-1, 1].forEach((s) => {
      const filter = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.045, 16), trimMat);
      filter.rotation.z = s * 0.55;
      filter.position.set(s * 0.062, -0.048, 0.106);
      headMount.add(filter);
    });
    headMount.add(hood, headWrap, snout);
    const eyes = hv === 1 ? [-0.048, 0, 0.048] : [-0.044, 0.044];
    eyes.forEach((ex) => {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.006, 10, 20), trimMat);
      rim.position.set(ex, 0.03, 0.118);
      const gog = new THREE.Mesh(new THREE.SphereGeometry(0.024, 22, 18), accentMat);
      gog.position.set(ex, 0.03, 0.12);
      headMount.add(rim, gog);
    });
  } else if (fighter.houseId === 'squats') {
    const helm = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 44, 28, 0, Math.PI * 2, 0, Math.PI * 0.58),
      armorMat
    );
    helm.position.y = 0.036;
    const helmRim = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.013, 12, 36), trimMat);
    helmRim.rotation.x = Math.PI / 2;
    helmRim.position.y = 0.044;
    const lampHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.036, 0.048, 26), darkSteelMat);
    lampHousing.rotation.x = Math.PI / 2;
    lampHousing.position.set(0, 0.102, 0.114);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.026, 18, 14), accentMat);
    lamp.scale.set(1, 1, 0.55);
    lamp.position.set(0, 0.102, 0.136);
    headMount.add(helm, helmRim, lampHousing, lamp);

    if (hv === 2) {
      const visor = new THREE.Mesh(geos.sculptedVisor, accentMat);
      visor.scale.set(1.04, 1.1, 1.04);
      visor.position.set(0, 0.024, 0.004);
      const guard = new THREE.Mesh(geos.sculptedRespirator, steelMat);
      guard.scale.set(1.22, 1.38, 1.15);
      guard.position.set(0, -0.068, 0.105);
      headMount.add(visor, guard);
    } else if (hv === 1) {
      // Multi-strand braided Dwarf Kin beard + curled handlebar mustache + brass rune clasps!
      [-0.048, 0.048].forEach((bx) => {
        addCurvedHairLock(
          [
            new THREE.Vector3(bx, -0.045, 0.082),
            new THREE.Vector3(bx * 1.15, -0.14, 0.095),
            new THREE.Vector3(bx * 0.92, -0.25, 0.082),
          ],
          0.036,
          hairMat,
          20,
          14
        );
        [-0.12, -0.195].forEach((cy) => {
          const clasp = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.024, 22), trimMat);
          clasp.position.set(bx * 1.08, cy, 0.09);
          headMount.add(clasp);
        });
      });
      // Center chin beard tuft + curved handlebar mustache
      const chinMass = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.16, 22), hairMat);
      chinMass.rotation.x = Math.PI;
      chinMass.position.set(0, -0.115, 0.075);
      headMount.add(chinMass);
      [-1, 1].forEach((s) => {
        addCurvedHairLock(
          [
            new THREE.Vector3(0, -0.032, 0.116),
            new THREE.Vector3(s * 0.055, -0.036, 0.122),
            new THREE.Vector3(s * 0.102, -0.02, 0.106),
          ],
          0.017,
          hairMat,
          14,
          10
        );
      });
    } else {
      // Full layered Squat prospector beard (central mane + 4 braided side strands + sweeping mustache!)
      const beard = new THREE.Mesh(new THREE.ConeGeometry(0.108, 0.25, 32), hairMat);
      beard.rotation.x = Math.PI;
      beard.position.set(0, -0.145, 0.068);
      headMount.add(beard);
      [-0.075, -0.032, 0.032, 0.075].forEach((bx, idx) => {
        addCurvedHairLock(
          [
            new THREE.Vector3(bx, -0.035, 0.082),
            new THREE.Vector3(bx * 1.05, -0.125, 0.095),
            new THREE.Vector3(bx * 0.65, -0.22 - (idx === 1 || idx === 2 ? 0.035 : 0), 0.082),
          ],
          0.024,
          hairMat,
          16,
          12
        );
      });
      [-1, 1].forEach((s) => {
        addCurvedHairLock(
          [
            new THREE.Vector3(0, -0.03, 0.116),
            new THREE.Vector3(s * 0.06, -0.035, 0.122),
            new THREE.Vector3(s * 0.105, -0.052, 0.102),
          ],
          0.018,
          hairMat,
          14,
          10
        );
      });
    }
  } else if (fighter.houseId === 'genestealer') {
    if (hv === 1 || hv === 3) {
      const hardhat = new THREE.Mesh(
        new THREE.SphereGeometry(0.128, 40, 26, 0, Math.PI * 2, 0, Math.PI * 0.56),
        armorMat
      );
      hardhat.position.y = 0.038;
      const topRib = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.2), armorMat);
      topRib.position.set(0, 0.156, 0.0);
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.198, 0.02, 0.115), armorMat);
      brim.position.set(0, 0.052, 0.095);
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.044, 24), accentMat);
      lamp.rotation.x = Math.PI / 2;
      lamp.position.set(0, 0.095, 0.12);
      headMount.add(hardhat, topRib, brim, lamp);
    } else {
      // 5 segmented alien-hybrid cranial chitin ridges sweeping back over the crown
      for (let r = 0; r < 5; r++) {
        const ridge = new THREE.Mesh(
          new THREE.TorusGeometry(0.1 - r * 0.009, 0.0155, 16, 38, Math.PI),
          clothMat
        );
        ridge.position.set(0, 0.046 + r * 0.022, 0.056 - r * 0.025);
        ridge.rotation.x = -0.32 - r * 0.08;
        headMount.add(ridge);
      }
    }
    const gog = new THREE.Mesh(geos.sculptedVisor, accentMat);
    gog.scale.set(0.95, 0.78, 0.96);
    gog.position.set(0, 0.022, 0.004);
    headMount.add(gog);
  }

  // Armor-aware sculpted helmet/visor reinforcement when a normally open-faced fighter equips Carapace, Squat Carapace, Bodiglove, or Hazard Suit!
  if (
    !isFullyMasked &&
    (armorKind === 'carapace' ||
      armorKind === 'squat_carapace' ||
      armorKind === 'bodiglove' ||
      armorKind === 'hazard_suit')
  ) {
    const tacHelm = new THREE.Mesh(geos.sculptedTacticalHelm, armorMat);
    tacHelm.scale.set(1.02, 1.02, 1.02);
    tacHelm.position.y = 0.008;
    const tacVisor = new THREE.Mesh(geos.sculptedVisor, accentMat);
    tacVisor.scale.set(1.01, 0.96, 1.02);
    tacVisor.position.set(0, 0.028, 0.004);
    headMount.add(tacHelm, tacVisor);
  }

  if (hasRespirator && !isFullyMasked) {
    const snout = new THREE.Mesh(geos.sculptedRespirator, darkSteelMat);
    snout.position.set(0, -0.044, 0.108);
    [-0.058, 0.058].forEach((cx) => {
      const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.055, 20), steelMat);
      canister.rotation.z = Math.PI / 2;
      canister.position.set(cx, -0.045, 0.11);
      headMount.add(canister);
    });
    headMount.add(snout);
  }

  if (hasBionicEye || hasPhotoGoggles) {
    const opticMat = new THREE.MeshStandardMaterial({
      color: hasBionicEye ? 0xef4444 : 0x22d3ee,
      emissive: hasBionicEye ? 0xdc2626 : 0x06b6d4,
      emissiveIntensity: 1.8,
    });
    if (hasPhotoGoggles) {
      [-0.042, 0.042].forEach((gx) => {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.05, 24), darkSteelMat);
        tube.rotation.x = Math.PI / 2;
        tube.position.set(gx, 0.025, 0.112);
        const lens = new THREE.Mesh(new THREE.SphereGeometry(0.02, 20, 16), opticMat);
        lens.position.set(gx, 0.025, 0.136);
        headMount.add(tube, lens);
      });
    } else {
      const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.046, 24), steelMat);
      mount.rotation.x = Math.PI / 2;
      mount.position.set(traits.bionicSide * 0.042, 0.025, 0.112);
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.022, 20, 16), opticMat);
      lens.position.set(traits.bionicSide * 0.042, 0.025, 0.136);
      headMount.add(mount, lens);
    }
  }

  // --- HIGH-POLY ROLE RANK SILHOUETTES ---
  if (isLeader && isCawdor) {
    // Cawdor Word-Keeper / Redemptionist Priest: Towering Cathedral-Scrap Reliquary Standard + Flaming Iron Brazier + 4 Votive Candles + Tattered Banner Strips!
    const sz = -(torsoDepth * 0.82 + 0.09);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.84, 18), darkSteelMat);
    pole.position.set(0.08, torsoH * 1.54, sz);
    const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.42, 16), darkSteelMat);
    crossbar.rotation.z = Math.PI / 2 + 0.05;
    crossbar.position.set(0.08, torsoH * 2.08, sz);
    // Flaming iron cage brazier crowning the reliquary standard
    const brazierCup = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.042, 0.075, 16), darkSteelMat);
    brazierCup.position.set(0.08, torsoH * 2.46, sz);
    const brazierRim = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.009, 8, 20), trimMat);
    brazierRim.rotation.x = Math.PI / 2;
    brazierRim.position.set(0.08, torsoH * 2.54, sz);
    const brazierFlameMain = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.15, 14), cawdorFlameMat);
    brazierFlameMain.position.set(0.08, torsoH * 2.66, sz);
    [-0.032, 0.032].forEach((fx) => {
      const sideTongue = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.095, 10), cawdorFlameMat);
      sideTongue.position.set(0.08 + fx, torsoH * 2.62, sz);
      sideTongue.rotation.z = fx > 0 ? -0.22 : 0.22;
      spineGroup.add(sideTongue);
    });
    // Central skull reliquary icon & 4 dripping votive candles perched along crossbar
    const reliquarySkull = new THREE.Mesh(geos.skullCharm, boneMat);
    reliquarySkull.scale.setScalar(1.38);
    reliquarySkull.position.set(0.08, torsoH * 2.08, sz + 0.032);
    [-0.17, -0.09, 0.09, 0.17].forEach((cx, idx) => {
      addCawdorVotiveCandle(spineGroup, 0.08 + cx, torsoH * 2.11, sz, 0.085 + (idx % 2) * 0.03, 0.013);
    });
    // Shredded ragged cloth banner strips + streaming parchment litanies hanging below crossbar
    [-0.13, -0.045, 0.045, 0.13].forEach((bx, idx) => {
      const stripH = 0.28 + (idx % 2) * 0.09;
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.068, stripH, 0.014),
        idx % 2 === 0 ? cawdorRagPatchMat : clothMat
      );
      strip.position.set(0.08 + bx, torsoH * 2.04 - stripH * 0.5, sz);
      strip.rotation.z = (idx - 1.5) * 0.04;
      spineGroup.add(strip);
    });
    addCawdorPuritySeal(spineGroup, 0.08 - 0.16, torsoH * 2.04, sz + 0.016, 0, 0.24);
    addCawdorPuritySeal(spineGroup, 0.08 + 0.16, torsoH * 2.04, sz + 0.016, 0, 0.22);
    spineGroup.add(pole, crossbar, brazierCup, brazierRim, brazierFlameMain, reliquarySkull);
  } else if (isChampion && isCawdor) {
    // Cawdor Champion / Deacon: Wrought-Iron Votive Candelabra Back-Shrine Arch with 3 Lit Candles & Hanging Litanies!
    const sz = -(torsoDepth * 0.82 + 0.085);
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.013, 10, 26, Math.PI),
      darkSteelMat
    );
    arch.position.set(0, torsoH * 1.15, sz);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.22, 0.016), trimMat);
    crossV.position.set(0, torsoH * 1.66, sz);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.02, 0.016), trimMat);
    crossH.position.set(0, torsoH * 1.72, sz);
    [-0.155, 0, 0.155].forEach((cx, idx) => {
      const cy = idx === 1 ? torsoH * 1.54 : torsoH * 1.24;
      const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.018, 0.014, 12), trimMat);
      saucer.position.set(cx, cy, sz);
      spineGroup.add(saucer);
      addCawdorVotiveCandle(spineGroup, cx, cy + 0.006, sz, idx === 1 ? 0.115 : 0.085, 0.014);
    });
    addCawdorPuritySeal(spineGroup, -0.14, torsoH * 1.18, sz + 0.014, 0, 0.19);
    addCawdorPuritySeal(spineGroup, 0.14, torsoH * 1.18, sz + 0.014, 0, 0.17);
    spineGroup.add(arch, crossV, crossH);
  } else if (isLeader) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.72, 22), steelMat);
    pole.position.set(0.15, torsoH * 1.45, -(torsoDepth * 0.82 + 0.08));
    const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.26, 20), trimMat);
    crossbar.rotation.z = Math.PI / 2;
    crossbar.position.set(0.15, torsoH * 2.02, -(torsoDepth * 0.82 + 0.08));
    const banner = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.02), armorMat);
    banner.position.set(0.15, torsoH * 1.7, -(torsoDepth * 0.82 + 0.08));
    const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 2), accentMat);
    emblem.scale.set(1, 1.3, 0.4);
    emblem.position.set(0.15, torsoH * 1.74, -(torsoDepth * 0.82 + 0.065));
    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.044, 2), trimMat);
    finial.position.set(0.15, torsoH * 2.2, -(torsoDepth * 0.82 + 0.08));
    spineGroup.add(pole, crossbar, banner, emblem, finial);
  } else if (isChampion) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.44, 20), steelMat);
    pole.position.set(-0.14, torsoH * 1.24, -(torsoDepth * 0.82 + 0.08));
    const pennant = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.018), accentMat);
    pennant.position.set(-0.055, torsoH * 1.54, -(torsoDepth * 0.82 + 0.08));
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.055, 20), trimMat);
    tip.position.set(-0.14, torsoH * 1.74, -(torsoDepth * 0.82 + 0.08));
    spineGroup.add(pole, pennant, tip);
  } else if (isSpecialist) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.25, 20), steelMat);
    mast.position.set(0.18, torsoH * 1.18, -(torsoDepth * 0.82 + 0.03));
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.09, 0.1), darkSteelMat);
    housing.position.set(0.18, torsoH * 1.48, -(torsoDepth * 0.82 + 0.01));
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.028, 26), accentMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0.18, torsoH * 1.48, -(torsoDepth * 0.82 - 0.045));
    spineGroup.add(mast, housing, lens);
  } else if (isProspect) {
    if (fighter.houseId === 'vansaar') {
      const gravDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.27, 0.055, 48), armorMat);
      gravDisc.position.set(0, 0.04, 0.02);
      const gravGlow = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.022, 18, 52), accentMat);
      gravGlow.rotation.x = Math.PI / 2;
      gravGlow.position.set(0, 0.025, 0.02);
      bodyPivot.add(gravDisc, gravGlow);
    } else if (fighter.houseId === 'orlock') {
      [-0.13, 0.13].forEach((tx) => {
        const thruster = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.32, 28), darkSteelMat);
        thruster.position.set(tx, torsoH * 0.65, -0.2);
        thruster.rotation.x = 0.22;
        const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.12, 24), accentMat);
        nozzle.rotation.x = Math.PI;
        nozzle.position.set(tx, torsoH * 0.22, -0.24);
        spineGroup.add(thruster, nozzle);
      });
    } else if (fighter.houseId === 'delaque' || fighter.houseId === 'genestealer') {
      const psyHalo = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.016, 18, 48), accentMat);
      psyHalo.position.set(0, torsoH * 1.48, -0.05);
      spineGroup.add(psyHalo);
    }
  } else if (isBruteRole) {
    const cowl = new THREE.Mesh(new THREE.BoxGeometry(shoulderSpan * 1.85, 0.18, 0.34), armorMat);
    cowl.position.set(0, torsoH * 1.18, -0.05);
    spineGroup.add(cowl);
    [-0.21, 0.21].forEach((sx) => {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.066, 0.46, 28), darkSteelMat);
      stack.position.set(sx, torsoH * 1.45, -0.19);
      stack.rotation.x = -0.18;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.055, 28), trimMat);
      cap.position.set(sx, torsoH * 1.92, -0.23);
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.13, 0.085), accentMat);
      vent.position.set(sx, torsoH * 0.76, -0.23);
      spineGroup.add(stack, cap, vent);
    });
  }

  // --- WEAPON MOUNTS ATTACHED DIRECTLY TO ARTICULATED WRISTS ---
  const weaponMountRight = new THREE.Group();
  rightArmRig.wristPivot.add(weaponMountRight);

  const weaponMountLeft = new THREE.Group();
  leftArmRig.wristPivot.add(weaponMountLeft);

  // --- PER-BONE MATERIAL-GROUPED GEOMETRY MERGING (COLLAPSES ~120 DRAW CALLS TO ~20!) ---
  const articulatedPivots = new Set<THREE.Object3D>([
    hipsGroup,
    spineGroup,
    headPivot,
    leftLegRig.hipPivot,
    leftLegRig.kneePivot,
    leftLegRig.anklePivot,
    rightLegRig.hipPivot,
    rightLegRig.kneePivot,
    rightLegRig.anklePivot,
    leftArmRig.shoulderPivot,
    leftArmRig.elbowPivot,
    leftArmRig.wristPivot,
    rightArmRig.shoulderPivot,
    rightArmRig.elbowPivot,
    rightArmRig.wristPivot,
    backSlingMount,
    hipHolsterMount,
    hipSheathMount,
    weaponMountRight,
    weaponMountLeft,
  ]);
  const bonesToMerge: THREE.Group[] = [
    baseDecorGroup,
    bodyPivot,
    hipsGroup,
    spineGroup,
    headPivot,
    leftLegRig.hipPivot,
    leftLegRig.kneePivot,
    leftLegRig.anklePivot,
    rightLegRig.hipPivot,
    rightLegRig.kneePivot,
    rightLegRig.anklePivot,
    leftArmRig.shoulderPivot,
    leftArmRig.elbowPivot,
    leftArmRig.wristPivot,
    rightArmRig.shoulderPivot,
    rightArmRig.elbowPivot,
    rightArmRig.wristPivot,
  ];
  for (const bone of bonesToMerge) {
    mergeStaticMeshesInBone(bone, articulatedPivots);
  }

  const poseRig: MiniaturePoseRig = {
    hipsGroup,
    spineGroup,
    headPivot,
    leftHipPivot: leftLegRig.hipPivot,
    leftKneePivot: leftLegRig.kneePivot,
    leftAnklePivot: leftLegRig.anklePivot,
    rightHipPivot: rightLegRig.hipPivot,
    rightKneePivot: rightLegRig.kneePivot,
    rightAnklePivot: rightLegRig.anklePivot,
    leftShoulderPivot: leftArmRig.shoulderPivot,
    leftElbowPivot: leftArmRig.elbowPivot,
    leftWristPivot: leftArmRig.wristPivot,
    rightShoulderPivot: rightArmRig.shoulderPivot,
    rightElbowPivot: rightArmRig.elbowPivot,
    rightWristPivot: rightArmRig.wristPivot,
    backSlingMount,
    hipHolsterMount,
    hipSheathMount,
    legH,
    baseHunch: profile.baseHunch,
    poseSeed: traits.poseSeed,
    preferStowedOffhand: traits.preferStowedOffhand,
    headYaw: traits.headYaw,
    headPitch: traits.headPitch,
    houseId: fighter.houseId,
    role: fighter.role,
    spyrerRig,
  };

  const primaryWeapon =
    fighter.weapons.find((w) => w.id === fighter.selectedWeaponId) || fighter.weapons[0];

  mountFighterWeaponsAndPose(
    {
      weaponMountRight,
      weaponMountLeft,
      accentHex: baseAccentHex,
      poseRig,
    },
    fighter
  );

  // --- HIGH-POLY 3D EXOTIC BEAST COMPANION ---
  if (fighter.exoticBeast) {
    const petMesh = buildExoticBeastMesh(fighter.exoticBeast, baseAccentHex);
    petMesh.position.set(0.58, 0.08, -0.22);
    group.add(petMesh);
  }

  // --- FLOATING WOUND PIPS ---
  const woundPips: THREE.Mesh[] = [];
  const totalW = Math.max(1, fighter.stats.w);
  const pipY = (legH + torsoH + 0.56) * heightScale;
  for (let i = 0; i < totalW; i++) {
    const pip = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.05, 0.04),
      new THREE.MeshBasicMaterial({ color: fighter.team === 'player' ? 0x38bdf8 : 0xf87171 })
    );
    const offset = (i - (totalW - 1) / 2) * 0.15;
    pip.position.set(offset, pipY, 0);
    group.add(pip);
    woundPips.push(pip);
  }

  // --- AIM RETICLE RING ---
  const aimRing = new THREE.Mesh(
    new THREE.RingGeometry(baseRadius + 0.27, baseRadius + 0.34, 18),
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
    })
  );
  aimRing.rotation.x = -Math.PI / 2;
  aimRing.position.y = 0.05;
  aimRing.visible = false;
  group.add(aimRing);

  // --- PERSISTENT BLAZE FLAME CLUSTER ---
  const fireGroup = new THREE.Group();
  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0.85,
  });
  const flameCoreMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.92,
  });
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2;
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.13 + (i % 2) * 0.04, 0.55 + (i % 2) * 0.18, 14),
      i === 0 ? flameCoreMat : flameOuterMat
    );
    cone.position.set(Math.cos(angle) * 0.14, 0.95 + (i % 2) * 0.14, Math.sin(angle) * 0.14);
    fireGroup.add(cone);
  }
  fireGroup.visible = false;
  group.add(fireGroup);

  // --- OVERHEAD WORLD-SPACE TACTICAL STATUS PLATE ---
  const initPlateTex = buildStatusPlateTexture(fighter, false);
  const plateMat = new THREE.SpriteMaterial({
    map: initPlateTex,
    transparent: true,
    opacity: 0.96,
    depthTest: false,
    depthWrite: false,
  });
  const statusPlate = new THREE.Sprite(plateMat);
  statusPlate.position.set(0, pipY + 0.44, 0);
  statusPlate.scale.set(1.55, 1.55 * (84 / 256), 1);
  statusPlate.renderOrder = 30;
  group.add(statusPlate);

  // Invisible touch hit proxy
  const hitProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(
      isBruteRole ? 0.68 : 0.56,
      isBruteRole ? 0.68 : 0.56,
      isBruteRole ? 2.15 : 1.85,
      16
    ),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitProxy.position.y = isBruteRole ? 1.05 : 0.92;
  hitProxy.userData.fighterId = fighter.id;
  hitProxy.userData.kind = 'fighter';
  group.add(hitProxy);

  return {
    group,
    bodyPivot,
    weaponMountRight,
    weaponMountLeft,
    equippedWeaponId: primaryWeapon?.id || '',
    accentHex: baseAccentHex,
    statusRing,
    statusRingMat,
    selectRing,
    aimRing,
    fireGroup,
    hitProxy,
    woundPips,
    statusPlate,
    statusPlateKey: '',
    targetPos: new THREE.Vector3(),
    targetFacing: fighter.facing,
    bobPhase: rng() * Math.PI * 2,
    recoilTimer: 0,
    lungeDir: new THREE.Vector3(),
    lungeTimer: 0,
    flinchDir: new THREE.Vector3(),
    flinchTimer: 0,
    targetTilt: 0,
    targetPivotY: 0.11,
    stepDustAccum: 0,
    poseRig,
  };
}

export function refreshMiniatureEquipment(handle: MiniatureHandle, fighter: SkirmishFighter) {
  if (handle.equippedWeaponId === fighter.selectedWeaponId) return;
  const primary =
    fighter.weapons.find((w) => w.id === fighter.selectedWeaponId) || fighter.weapons[0];
  mountFighterWeaponsAndPose(handle, fighter);
  handle.equippedWeaponId = primary?.id || '';
}

// ---------------------------------------------------------------------------
// HIGH-POLY EXOTIC BEAST COMPANION MINIATURES
// ---------------------------------------------------------------------------
function buildExoticBeastMesh(petId: string, accentHex: number): THREE.Group {
  const g = new THREE.Group();
  const darkSteel = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.34,
    metalness: 0.82,
  });
  const brass = new THREE.MeshStandardMaterial({
    color: 0xb45309,
    roughness: 0.28,
    metalness: 0.86,
  });
  const glow = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.6,
  });

  if (petId === 'phyrr_cat') {
    const fur = new THREE.MeshStandardMaterial({ color: 0x9d174d, roughness: 0.62, metalness: 0.15 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.28, 20, 34), fur);
    body.rotation.x = Math.PI / 2;
    body.position.y = 0.24;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 30, 24), fur);
    head.scale.set(0.95, 0.88, 1.18);
    head.position.set(0, 0.34, 0.24);
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.026, 0.04), glow);
    eye.position.set(0, 0.35, 0.33);
    [-0.06, 0.06].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.085, 20), fur);
      ear.position.set(ex, 0.44, 0.22);
      g.add(ear);
    });
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.26, -0.2),
      new THREE.Vector3(0.05, 0.37, -0.34),
      new THREE.Vector3(-0.02, 0.49, -0.39),
    ]);
    const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 36, 0.02, 18, false), fur);
    g.add(body, head, eye, tail);
    [-0.08, 0.08].forEach((lx) => {
      [-0.14, 0.14].forEach((lz) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.018, 0.22, 22), fur);
        leg.position.set(lx, 0.11, lz);
        g.add(leg);
      });
    });
  } else if (petId === 'sumpkroc') {
    const scale = new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.58, metalness: 0.2 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.34, 18, 32), scale);
    body.scale.set(1.15, 0.65, 1.0);
    body.rotation.x = Math.PI / 2;
    body.position.y = 0.14;
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.1, 0.28), scale);
    snout.position.set(0, 0.15, 0.38);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.38, 28), scale);
    tail.rotation.x = -Math.PI / 2;
    tail.position.set(0, 0.12, -0.44);
    g.add(body, snout, tail);
    for (let i = -2; i <= 2; i++) {
      const scute = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.085, 18), darkSteel);
      scute.position.set(0, 0.235, i * 0.12);
      g.add(scute);
    }
    [-0.18, 0.18].forEach((lx) => {
      [-0.16, 0.16].forEach((lz) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.032, 0.14, 22), scale);
        leg.position.set(lx, 0.07, lz);
        leg.rotation.z = lx > 0 ? -0.45 : 0.45;
        g.add(leg);
      });
    });
  } else if (petId === 'cyber_mastiff') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.21, 0.44), darkSteel);
    body.position.y = 0.26;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.024, 18, 36), brass);
    collar.position.set(0, 0.32, 0.21);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.155, 0.22), darkSteel);
    head.position.set(0, 0.37, 0.28);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.058, 0.16), brass);
    jaw.position.set(0, 0.28, 0.32);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.042, 0.048), glow);
    visor.position.set(0, 0.4, 0.38);
    g.add(body, collar, head, jaw, visor);
    [-0.1, 0.1].forEach((lx) => {
      [-0.15, 0.15].forEach((lz) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.024, 0.22, 22), darkSteel);
        leg.position.set(lx, 0.11, lz);
        g.add(leg);
      });
    });
  } else if (petId === 'sheen_bird') {
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.34, 30), brass);
    body.rotation.x = Math.PI / 2;
    body.position.y = 0.94;
    [-1, 1].forEach((s) => {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.026, 0.14), brass);
      wing.position.set(s * 0.21, 0.98, 0);
      wing.rotation.z = s * -0.26;
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.1), darkSteel);
      tip.position.set(s * 0.44, 0.92, -0.02);
      tip.rotation.z = s * -0.45;
      g.add(wing, tip);
    });
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.044, 24, 18), glow);
    beacon.position.set(0, 0.94, 0.18);
    g.add(body, beacon);
  } else if (petId === 'psychic_familiar') {
    const cloak = new THREE.MeshStandardMaterial({ color: 0x581c87, roughness: 0.72 });
    const robe = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.44, 32), cloak);
    robe.position.y = 0.24;
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.18, 28), cloak);
    hood.position.set(0, 0.48, 0);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 28, 22), glow);
    orb.position.set(0, 0.62, 0.1);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.014, 18, 40), glow);
    halo.position.set(0, 0.56, -0.04);
    g.add(robe, hood, orb, halo);
  } else {
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.13, 28, 22), darkSteel);
    core.scale.set(1, 0.72, 1.22);
    core.position.y = 0.2;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.048, 22, 18), glow);
    eye.position.set(0, 0.21, 0.14);
    g.add(core, eye);
    [-1, 1].forEach((sx) => {
      [-0.12, -0.04, 0.04, 0.12].forEach((lz) => {
        const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.18, 18), darkSteel);
        upper.position.set(sx * 0.16, 0.24, lz);
        upper.rotation.z = sx * -0.9;
        const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.008, 0.22, 18), brass);
        lower.position.set(sx * 0.26, 0.11, lz);
        lower.rotation.z = sx * 0.22;
        g.add(upper, lower);
      });
    });
  }
  return g;
}
