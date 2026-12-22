import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getBiomeProfile } from '../data/biomes';
import { HOUSES } from '../data/houses';
import { inferFighterSpyrerRig, SpyrerRigId } from '../data/equipmentLists';
import { getDefaultBruteForHouse } from '../data/expansionContent';
import { BruteVariantId,
  ExoticBeastId, HouseId, SectorBiomeId, SkirmishFighter, Weapon } from '../types/game';
import {
  BodyArchetype,
  CraniumArchetype,
  getSculptGeo,
  loadModelDetailPref,
  ModelDetailTier,
  resolveStaticDetailTier,
  SculptedGeoBank,
} from './sculptedGeometry';
import { getPortraitFaceTexture } from './faceTextures';
import { getSurfaceTextureBank } from './textures';
import { buildAssaultShieldMesh, buildWeaponMesh } from './weaponMeshes';
import {
  animateCustomRig,
  applyDramatisLegendVisuals,
  applyExpandedArmorAndWargear,
  applyExpandedBruteChassis,
  applyFighterVariantVisuals,
  buildExpandedExoticBeastMesh,
  buildNonHumanoidBruteBody,
  createEmptyCustomRig,
  CustomAttachContext,
  CustomMiniMaterialSet,
  CustomRigAnimData,
  hasCustomRigContent,
  isTrueNonHumanoidBrute,
} from './customMiniatures';
import {
  ModularEquipmentFlags,
  UniversalHeadVariantId,
} from './factionSculptProfiles';
import { buildBakedBeastPart, buildBakedProp, buildBakedStowedBlade, hasSpawnSculpt } from './bakedSculpts';
import { buildUniversalSkinnedRig } from './skinnedMiniatures';

export { buildWeaponMesh };

export interface CreateFighterMiniatureOptions {
  forceLegacy?: boolean;
  headVariant?: UniversalHeadVariantId;
  equipment?: Partial<ModularEquipmentFlags>;
  variantSeed?: number;
}

/**
 * Cleanly disposes all per-miniature BufferGeometries, Materials, and unique status-plate textures
 * while keeping shared cached texture banks and SculptedGeoBank intact.
 */
export function disposeMiniatureHandle(handle: MiniatureHandle): void {
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();

  if (handle.statusPlate?.material instanceof THREE.SpriteMaterial) {
    handle.statusPlate.material.map?.dispose();
  }

  handle.group.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
      if (obj instanceof THREE.Mesh && obj.geometry && !disposedGeos.has(obj.geometry)) {
        disposedGeos.add(obj.geometry);
        obj.geometry.dispose();
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m && !m.userData?.shared && !disposedMats.has(m)) {
          disposedMats.add(m);
          m.dispose();
        }
      }
    }
  });

  handle.skeleton?.dispose();
}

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
  if (armorId === 'flak' || armorId === 'ablative_overlay' || armorId === 'ash_cloak') return 'flak';
  if (armorId === 'mesh' || armorId === 'bounty_coat') return 'mesh';
  if (armorId === 'furnace') return 'furnace';
  if (armorId === 'bodiglove') return 'bodiglove';
  if (armorId === 'carapace' || armorId === 'light_carapace' || armorId === 'heavy_carapace') return 'carapace';
  if (armorId === 'squat_carapace') return 'squat_carapace';
  if (armorId === 'hazard_suit') return 'hazard_suit';
  if (armorId === 'cult_robes') return 'none';
  return isBruteRole ? 'carapace' : 'flak';
}

export interface ClothUniformSet {
  uClothTime: { value: number };
  uClothWind: { value: number };
  uClothStride: { value: number };
  uClothTurn: { value: number };
  uClothPhase: { value: number };
}

export interface MiniatureClothRig {
  uniforms: ClothUniformSet;
  capePivot?: THREE.Group;
  coatPivot?: THREE.Group;
  frontTabardPivot?: THREE.Group;
  backTabardPivot?: THREE.Group;
  apronPivot?: THREE.Group;
  sashPivot?: THREE.Group;
  bannerPivot?: THREE.Group;
  pennantPivot?: THREE.Group;
  ragSkirtPivot?: THREE.Group;
  capeBaseRotX: number;
  coatBaseRotX: number;
  frontTabardBaseRotX: number;
  backTabardBaseRotX: number;
  smoothStride: number;
  smoothTurn: number;
  smoothKick: number;
  lastYaw: number;
  yawInitialized: boolean;
  capeVelX?: number;
  capeVelZ?: number;
  capeLowerVelX?: number;
  capeLowerVelZ?: number;
  tailLVelX?: number;
  tailLVelZ?: number;
  tailRVelX?: number;
  tailRVelZ?: number;
}

export type CombatActionKind =
  | 'none'
  | 'shoot_rifle'
  | 'shoot_heavy'
  | 'shoot_pistol'
  | 'shoot_flamer'
  | 'throw_grenade'
  | 'melee_slash'
  | 'melee_heavy'
  | 'melee_thrust'
  | 'jam_clear'
  | 'flinch'
  | 'brace_save'
  | 'knockdown'
  | 'stand_up'
  | 'ooa_collapse';

export interface MiniatureCombatAction {
  kind: CombatActionKind;
  elapsed: number;
  duration: number;
  burstCount: number;
  intensity: number;
  localHitX: number;
  localHitZ: number;
  dualWield: boolean;
  /** Seconds spent bringing a gun up before the first shot. */
  lead: number;
  /** Upward tilt towards the target, in radians. */
  pitch: number;
  /** Recoil still in each arm. Kicked by the engine on every shot, so it always matches the flash. */
  recoilRight: number;
  recoilLeft: number;
}

export interface MiniatureMotionInput {
  moveSpeed?: number;
  turnRate?: number;
  clothScale?: number;
  skipLimbs?: boolean;
  isAimed?: boolean;
}

export interface MiniaturePoseRig {
  bodyPivot: THREE.Group;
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
  tacticalStepGroup?: THREE.Group;
  legH: number;
  baseHunch: number;
  poseSeed: number;
  preferStowedOffhand: boolean;
  headYaw: number;
  headPitch: number;
  houseId: HouseId;
  role: SkirmishFighter['role'];
  spyrerRig: SpyrerRigId | null;
  /** A walking machine whose arms are its tools: stands square and carries nothing in its hands. */
  machine?: boolean;
  clothRig?: MiniatureClothRig;
  idleTempo?: number;
  headTiltAttitude?: number;
  stanceBias?: number;
  baseJoints?: {
    hipsY: number;
    walkHipsY: number;
    hipYaw: number;
    lHipX: number;
    lHipZ: number;
    lKneeX: number;
    lAnkleX: number;
    lAnkleZ: number;
    rHipX: number;
    rHipZ: number;
    rKneeX: number;
    rAnkleX: number;
    rAnkleZ: number;
    lShoulderX: number;
    lShoulderY: number;
    lShoulderZ: number;
    lElbowX: number;
    lElbowZ: number;
    lWristX: number;
    lWristY: number;
    lWristZ: number;
    rShoulderX: number;
    rShoulderY: number;
    rShoulderZ: number;
    rElbowX: number;
    rElbowZ: number;
    rWristX: number;
    rWristY: number;
    rWristZ: number;
    spinePitch: number;
    spineYaw: number;
    spineRoll: number;
    headYaw: number;
    headPitch: number;
    headRoll: number;
    wMountRX: number;
    wMountRY: number;
    wMountRZ: number;
    wMountLX: number;
    wMountLY: number;
    wMountLZ: number;
    baseWMountRQ: THREE.Quaternion;
    baseWMountLQ: THREE.Quaternion;
    aimJoints?: {
      hipYaw: number;
      spinePitch: number;
      spineYaw: number;
      spineRoll: number;
      headYaw: number;
      headPitch: number;
      headRoll: number;
      lShoulderX: number;
      lShoulderY: number;
      lShoulderZ: number;
      lElbowX: number;
      lElbowZ: number;
      lWristX: number;
      lWristY: number;
      lWristZ: number;
      rShoulderX: number;
      rShoulderY: number;
      rShoulderZ: number;
      rElbowX: number;
      rElbowZ: number;
      rWristX: number;
      rWristY: number;
      rWristZ: number;
      wMountRQ: THREE.Quaternion;
      wMountLQ?: THREE.Quaternion;
    };
    isTwoHanded?: boolean;
    isHeavy?: boolean;
    isPolearm?: boolean;
    isMelee?: boolean;
    hasShield?: boolean;
    holdingOffhand?: boolean;
    hasTacticalStep?: boolean;
    stepScaleY?: number;
  };
}

export interface MiniatureConditionVisuals {
  pinnedGroup: THREE.Group;
  pinnedChevrons: THREE.Group;
  pinnedRing: THREE.Mesh;
  injuredGroup: THREE.Group;
  injuredBeacon: THREE.Group;
  injuredRing: THREE.Mesh;
  stunGroup: THREE.Group;
  webbedGroup: THREE.Group;
  blindGroup: THREE.Group;
  insaneGroup: THREE.Group;
  sentryCone: THREE.Group;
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
  conditionVisuals: MiniatureConditionVisuals;
  hitProxy: THREE.Mesh;
  woundPips: THREE.Mesh[];
  statusPlate: THREE.Sprite;
  statusPlateKey: string;
  targetPos: THREE.Vector3;
  targetFacing: number;
  bobPhase: number;
  lungeDir: THREE.Vector3;
  lungeTimer: number;
  flinchDir: THREE.Vector3;
  flinchTimer: number;
  targetTilt: number;
  targetPivotY: number;
  targetPivotZ: number;
  targetRoll: number;
  currentPivotZ: number;
  currentRoll: number;
  stepDustAccum: number;
  detailTier: ModelDetailTier;
  lodLevel: 0 | 1 | 2;
  lodHysteresisTimer: number;
  detailPropsNodes: THREE.Object3D[];
  animFrameCounter: number;
  combatAction: MiniatureCombatAction;
  aimWeight: number;
  ooaCollapseTimer: number;
  lastCondition: SkirmishFighter['condition'];
  poseRig?: MiniaturePoseRig;
  customRig?: CustomRigAnimData;
  skeleton?: THREE.Skeleton;
}

const DEFAULT_ACTION_DURATIONS: Record<CombatActionKind, number> = {
  none: 0,
  shoot_rifle: 0.44,
  shoot_heavy: 0.56,
  shoot_pistol: 0.36,
  shoot_flamer: 0.68,
  throw_grenade: 0.54,
  melee_slash: 0.56,
  melee_heavy: 0.68,
  melee_thrust: 0.54,
  jam_clear: 0.62,
  flinch: 0.36,
  brace_save: 0.34,
  knockdown: 0.42,
  stand_up: 0.46,
  ooa_collapse: 0.65,
};

/**
 * Triggers a layered weapon-class combat choreography action on a miniature rig (zero GC).
 */
export function triggerMiniatureCombatAction(
  handle: MiniatureHandle,
  kind: CombatActionKind,
  opts?: {
    duration?: number;
    burstCount?: number;
    intensity?: number;
    localHitX?: number;
    localHitZ?: number;
    lead?: number;
    pitch?: number;
  }
): void {
  const act = handle.combatAction;
  // Never overwrite an active lethal collapse with a minor flinch
  if (act.kind === 'ooa_collapse' && kind !== 'ooa_collapse' && kind !== 'none') {
    return;
  }
  act.kind = kind;
  act.elapsed = 0;
  act.duration = opts?.duration ?? DEFAULT_ACTION_DURATIONS[kind] ?? 0.4;
  act.burstCount = Math.max(1, Math.min(4, opts?.burstCount ?? 1));
  act.intensity = opts?.intensity ?? 1.0;
  act.localHitX = opts?.localHitX ?? 0;
  act.localHitZ = opts?.localHitZ ?? -1;
  act.dualWield = Boolean(handle.poseRig?.baseJoints?.holdingOffhand && !handle.poseRig?.baseJoints?.hasShield);
  act.lead = opts?.lead ?? act.duration * 0.1;
  act.pitch = opts?.pitch ?? 0;
}

/** Kicks the firing arm back. Call it at the moment a shot leaves the barrel. */
export function kickMiniatureRecoil(handle: MiniatureHandle, strength: number, leftHand = false): void {
  const act = handle.combatAction;
  if (leftHand) act.recoilLeft = Math.min(1.5, act.recoilLeft + strength);
  else act.recoilRight = Math.min(1.5, act.recoilRight + strength);
}

const _emitterBox = new THREE.Box3();

/**
 * Finds the business end of a held weapon in world space: the mouth of a gun's barrel or the tip of a blade,
 * plus the grip end. Returns false when the fighter holds nothing on that side.
 */
export function getWeaponEmitter(handle: MiniatureHandle, leftHand: boolean, tip: THREE.Vector3, grip?: THREE.Vector3): boolean {
  let mount: THREE.Object3D = leftHand ? handle.weaponMountLeft : handle.weaponMountRight;
  // Machines carry their gun on the hull instead of in a hand
  if (!leftHand && handle.poseRig?.machine && handle.poseRig.backSlingMount.children.length) mount = handle.poseRig.backSlingMount;
  const held = mount.children[0];
  if (!held) return false;
  let end = held.userData.emitterTip as THREE.Vector3 | undefined;
  if (!end) {
    end = measureEmitter(held);
    held.userData.emitterTip = end;
  }
  held.updateWorldMatrix(true, false);
  tip.copy(end).applyMatrix4(held.matrixWorld);
  grip?.copy(end).multiplyScalar(0.22).applyMatrix4(held.matrixWorld);
  return true;
}

/** Averages the vertices at the far end of the weapon's longest reach, in the weapon's own space. */
function measureEmitter(held: THREE.Object3D): THREE.Vector3 {
  held.updateWorldMatrix(true, true);
  const toLocal = held.matrixWorld.clone().invert();
  const m = new THREE.Matrix4();
  const v = new THREE.Vector3();
  const points: number[] = [];
  held.traverse((o) => {
    const pos = o instanceof THREE.Mesh ? (o.geometry as THREE.BufferGeometry).getAttribute('position') : null;
    if (!pos) return;
    m.multiplyMatrices(toLocal, o.matrixWorld);
    const stride = Math.max(1, Math.floor(pos.count / 6000));
    for (let i = 0; i < pos.count; i += stride) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      points.push(v.x, v.y, v.z);
    }
  });
  if (!points.length) return new THREE.Vector3(0, 0.1, 0.4);
  _emitterBox.setFromArray(points);
  // Barrels run along +Z, hafts and blades along +Y
  const axis = _emitterBox.max.z >= _emitterBox.max.y ? 2 : 1;
  const far = _emitterBox.max.getComponent(axis);
  const out = new THREE.Vector3();
  let n = 0;
  for (let i = 0; i < points.length; i += 3) {
    if (points[i + axis] < far - 0.02) continue;
    out.x += points[i];
    out.y += points[i + 1];
    out.z += points[i + 2];
    n++;
  }
  return out.divideScalar(Math.max(1, n));
}

/**
 * Instant zero-allocation visual LOD update (toggles silhouette-neutral micro-props
 * and scales GPU cloth wave intensity without rebuilding geometry).
 */
export function applyMiniatureLodVisuals(handle: MiniatureHandle, lodLevel: 0 | 1 | 2): void {
  if (handle.lodLevel === lodLevel) return;
  handle.lodLevel = lodLevel;
  const showMicro = lodLevel === 0 && handle.detailTier !== 'low';
  for (let i = 0; i < handle.detailPropsNodes.length; i++) {
    handle.detailPropsNodes[i].visible = showMicro;
  }
  const cloth = handle.poseRig?.clothRig;
  if (cloth) {
    cloth.uniforms.uClothWind.value = lodLevel === 0 ? 0.24 : lodLevel === 1 ? 0.12 : 0.0;
  }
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
// Calibrated to modern 28-32mm Heroic True-Scale Necromunda miniature ratios (~6.7-7.1 heads tall)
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
    avgHeight: 1.05,
    avgWidth: 0.96,
    legRatio: 1.12,
    torsoRatio: 0.96,
    shoulderScale: 0.91,
    waistScale: 0.76,
    limbThickness: 0.9,
    headScale: 0.88,
    baseHunch: 0.03,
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
    avgHeight: 1.18,
    avgWidth: 1.18,
    legRatio: 1.03,
    torsoRatio: 1.12,
    shoulderScale: 1.34,
    waistScale: 1.0,
    limbThickness: 1.38,
    headScale: 0.92,
    baseHunch: 0.05,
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
    avgHeight: 1.03,
    avgWidth: 1.0,
    legRatio: 1.06,
    torsoRatio: 1.0,
    shoulderScale: 1.03,
    waistScale: 0.89,
    limbThickness: 1.0,
    headScale: 0.9,
    baseHunch: 0.01,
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
    avgHeight: 1.02,
    avgWidth: 1.05,
    legRatio: 1.02,
    torsoRatio: 1.02,
    shoulderScale: 1.11,
    waistScale: 0.98,
    limbThickness: 1.12,
    headScale: 0.91,
    baseHunch: 0.04,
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
    avgWidth: 0.95,
    legRatio: 1.01,
    torsoRatio: 0.98,
    shoulderScale: 0.95,
    waistScale: 0.89,
    limbThickness: 0.95,
    headScale: 0.89,
    baseHunch: 0.13,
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
    avgHeight: 1.14,
    avgWidth: 0.94,
    legRatio: 1.13,
    torsoRatio: 1.04,
    shoulderScale: 0.94,
    waistScale: 0.81,
    limbThickness: 0.88,
    headScale: 0.87,
    baseHunch: 0.08,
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
    avgHeight: 1.08,
    avgWidth: 1.09,
    legRatio: 1.03,
    torsoRatio: 1.05,
    shoulderScale: 1.16,
    waistScale: 0.98,
    limbThickness: 1.16,
    headScale: 0.93,
    baseHunch: 0.01,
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
    avgHeight: 1.12,
    avgWidth: 1.12,
    legRatio: 1.03,
    torsoRatio: 1.06,
    shoulderScale: 1.18,
    waistScale: 0.9,
    limbThickness: 1.2,
    headScale: 0.96,
    baseHunch: 0.16,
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
    avgHeight: 1.03,
    avgWidth: 0.99,
    legRatio: 1.07,
    torsoRatio: 0.99,
    shoulderScale: 1.0,
    waistScale: 0.89,
    limbThickness: 0.98,
    headScale: 0.9,
    baseHunch: 0.09,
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
    avgHeight: 0.86,
    avgWidth: 1.04,
    legRatio: 0.78,
    torsoRatio: 1.05,
    shoulderScale: 1.24,
    waistScale: 1.14,
    limbThickness: 1.26,
    headScale: 1.04,
    baseHunch: 0.03,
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
    avgHeight: 1.13,
    avgWidth: 1.06,
    legRatio: 1.11,
    torsoRatio: 1.04,
    shoulderScale: 1.14,
    waistScale: 0.85,
    limbThickness: 1.08,
    headScale: 0.9,
    baseHunch: 0.05,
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
    avgWidth: 1.04,
    legRatio: 1.0,
    torsoRatio: 1.01,
    shoulderScale: 1.1,
    waistScale: 0.94,
    limbThickness: 1.08,
    headScale: 0.94,
    baseHunch: 0.13,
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
  chaos_helot: {
    archetype: 'zealot_hunched',
    avgHeight: 1.01,
    avgWidth: 1.0,
    legRatio: 1.02,
    torsoRatio: 1.01,
    shoulderScale: 1.04,
    waistScale: 0.9,
    limbThickness: 1.0,
    headScale: 0.9,
    baseHunch: 0.11,
    armorHex: 0x3f1018,
    trimHex: 0xb45309,
    clothHex: 0x5c111d,
    leatherHex: 0x261214,
    accentHex: 0xf43f5e,
    metalHex: 0x71717a,
    armorRoughness: 0.62,
    armorMetalness: 0.54,
    bareArmsDefault: false,
    skinPalette: [0xc7b2a6, 0xb0998d, 0x9a8379, 0xd4c1b6],
    hairPalette: [0x1c1917, 0x450a0a, 0x57534e],
  },
  venators: {
    archetype: 'biker_veteran',
    avgHeight: 1.05,
    avgWidth: 1.04,
    legRatio: 1.05,
    torsoRatio: 1.02,
    shoulderScale: 1.1,
    waistScale: 0.94,
    limbThickness: 1.08,
    headScale: 0.91,
    baseHunch: 0.03,
    armorHex: 0x334155,
    trimHex: 0xd97706,
    clothHex: 0x5c3a1e,
    leatherHex: 0x2e1f14,
    accentHex: 0xf59e0b,
    metalHex: 0x94a3b8,
    armorRoughness: 0.44,
    armorMetalness: 0.66,
    bareArmsDefault: false,
    skinPalette: [0xd6a483, 0xc28e6c, 0xa87150, 0x85553b, 0xe0b599],
    hairPalette: [0x292524, 0x78350f, 0x57534e, 0xd97706, 0x1c1917],
  },
  outcasts: {
    archetype: 'zealot_hunched',
    avgHeight: 0.99,
    avgWidth: 0.98,
    legRatio: 1.0,
    torsoRatio: 0.98,
    shoulderScale: 1.02,
    waistScale: 0.92,
    limbThickness: 0.98,
    headScale: 0.94,
    baseHunch: 0.08,
    armorHex: 0x44403c,
    trimHex: 0xd97706,
    clothHex: 0x57534e,
    leatherHex: 0x3b2618,
    accentHex: 0xf59e0b,
    metalHex: 0x78716c,
    armorRoughness: 0.62,
    armorMetalness: 0.48,
    bareArmsDefault: false,
    skinPalette: [0xd6a483, 0xc28e6c, 0xa87150, 0x8f6246, 0xddb79d],
    hairPalette: [0x1c1917, 0x44403c, 0x78350f, 0x57534e, 0x92400e],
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

type HouseStanceArchetype =
  | 'brawler'
  | 'duelist'
  | 'tactical'
  | 'stalker'
  | 'swagger'
  | 'zealot';

function getHouseStanceArchetype(
  houseId: HouseId,
  spyrerRig?: string | null
): HouseStanceArchetype {
  if (spyrerRig === 'malcadon') return 'stalker';
  switch (houseId) {
    case 'goliath':
    case 'corpsegrinder':
      return 'brawler';
    case 'escher':
    case 'spyrers':
      return 'duelist';
    case 'vansaar':
    case 'enforcers':
      return 'tactical';
    case 'delaque':
    case 'nomads':
    case 'genestealer':
      return 'stalker';
    case 'orlock':
    case 'squats':
    case 'venators':
    case 'outcasts':
      return 'swagger';
    case 'cawdor':
    case 'chaos_helot':
      return 'zealot';
  }
}

/**
 * Side-aware arm posture setter enforcing athletic open silhouettes:
 * positive `abductOut` ALWAYS flares the elbow outward away from the torso
 * (`right` arm is at +X so +rotZ flares outward; `left` arm is at -X so -rotZ flares outward),
 * while `foreInward` subtly converges the forearm back onto the weapon/guard centerline.
 */
function setArmPosture(
  shoulder: THREE.Group,
  elbow: THREE.Group,
  side: -1 | 1,
  pitchX: number,
  yawY: number,
  abductOut: number,
  elbowFlexX: number,
  foreInward = 0
) {
  shoulder.rotation.set(pitchX, yawY, side * abductOut);
  elbow.rotation.set(elbowFlexX, 0, -side * foreInward);
}

/**
 * Exact 2-bone analytical IK locking the left hand onto the weapon's real foregrip / carry-handle / haft
 * in spineGroup local space across all gang widths and weapon stances.
 */
function alignWeaponMountForward(
  bodyPivot: THREE.Object3D,
  mount: THREE.Group,
  targetInBodyQuat: THREE.Quaternion
) {
  bodyPivot.updateMatrixWorld(true);
  const rootQ = new THREE.Quaternion();
  const parentQ = new THREE.Quaternion();
  bodyPivot.getWorldQuaternion(rootQ);
  (mount.parent || bodyPivot).getWorldQuaternion(parentQ);
  mount.quaternion.copy(parentQ.invert().multiply(rootQ).multiply(targetInBodyQuat));
}

function solveLeftArmToForegrip(
  rig: MiniaturePoseRig,
  weaponMountRight: THREE.Group,
  foregripLocal: THREE.Vector3,
  poleHint: THREE.Vector3 = new THREE.Vector3(-1.08, -0.74, -0.16),
  preserveWeaponAim?: { bodyPivot: THREE.Object3D; targetQuat: THREE.Quaternion }
) {
  const { hipsGroup, spineGroup, leftShoulderPivot, leftElbowPivot, leftWristPivot, rightShoulderPivot } =
    rig;
  const upperLenMeasured = leftElbowPivot.position.length();
  const foreLenMeasured = leftWristPivot.position.length();
  const upperL = upperLenMeasured > 0.05 ? upperLenMeasured : 0.258;
  const foreEff = foreLenMeasured > 0.05 ? foreLenMeasured + 0.038 : 0.268;
  const maxSafeReach = (upperL + foreEff) * 0.945;

  const shoulderParent = leftShoulderPivot.parent || spineGroup;
  const S = leftShoulderPivot.position.clone();
  const invParent = new THREE.Matrix4();
  const worldPt = new THREE.Vector3();
  const targetInSpine = new THREE.Vector3();

  const computeTargetInSpine = () => {
    (preserveWeaponAim?.bodyPivot || hipsGroup).updateMatrixWorld(true);
    worldPt.copy(foregripLocal).applyMatrix4(weaponMountRight.matrixWorld);
    invParent.copy(shoulderParent.matrixWorld).invert();
    targetInSpine.copy(worldPt).applyMatrix4(invParent);
    return targetInSpine.distanceTo(S);
  };

  // If broad shoulders (e.g. Goliath Brute / Squat) put the foregrip slightly beyond left-arm reach,
  // pull the right shoulder subtly inward; when aiming straight forward, re-lock the barrel strictly to +Z!
  let dist = computeTargetInSpine();
  for (let attempt = 0; attempt < 6 && dist > maxSafeReach; attempt++) {
    rightShoulderPivot.rotation.y -= 0.075;
    rightShoulderPivot.rotation.z = Math.max(0.18, rightShoulderPivot.rotation.z);
    if (preserveWeaponAim) {
      alignWeaponMountForward(
        preserveWeaponAim.bodyPivot,
        weaponMountRight,
        preserveWeaponAim.targetQuat
      );
    } else {
      weaponMountRight.rotation.y -= 0.075;
    }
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
    bendDir.set(-1.1, -0.75, 0).addScaledVector(dir, 0.1);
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
  // Supinate left wrist cleanly so the sculpted 5-digit palm cups underneath the foregrip / barrel shroud!
  leftWristPivot.rotation.set(0.32, 0.24, -0.28);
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

  const archetype = getHouseStanceArchetype(houseId, spyrerRig);
  const isLeader = role === 'Leader';
  const isElite = role === 'Champion' || role === 'Specialist';
  const isJuve = role === 'Juve' || role === 'Prospect';
  const isBrute = role === 'Brute';
  const twoHanded = isTwoHandedWeapon(primary, hasShield);
  const isHeavy = primary?.category === 'Heavy';
  const isMelee = primary?.category === 'Melee';
  const isPolearm = isMelee && twoHanded;
  const isLongRifle = Boolean(primary && LONG_RIFLE_IDS.has(primary.id));
  const hasFlowingCloth =
    houseId === 'delaque' ||
    houseId === 'nomads' ||
    houseId === 'cawdor' ||
    houseId === 'corpsegrinder';

  // House-biased stance pools so each House reads with authentic tabletop personality while poseSeed keeps squadmates distinct
  const pickFromPool = (pool: readonly number[]) => pool[poseSeed % pool.length];

  const riflePool: readonly number[] =
    isLeader
      ? [3, 0, 4, 2]
      : isJuve
      ? [2, 5, 0, 4]
      : archetype === 'brawler'
      ? [3, 2, 0, 3, 4]
      : archetype === 'duelist'
      ? [2, 5, 1, 0, 4]
      : archetype === 'tactical'
      ? [1, 4, 2, 0, 1]
      : archetype === 'stalker'
      ? [5, 1, 0, 5, 4]
      : archetype === 'swagger'
      ? [3, 0, 2, 3, 1]
      : [2, 5, 4, 0, 2]; // zealot

  const meleePool: readonly number[] =
    isLeader
      ? [3, 1, 0, 2]
      : isJuve
      ? [2, 5, 4, 0]
      : archetype === 'brawler'
      ? [1, 5, 3, 1, 2]
      : archetype === 'duelist'
      ? [0, 2, 4, 0, 3]
      : archetype === 'tactical'
      ? [0, 3, 1, 2]
      : archetype === 'stalker'
      ? [4, 2, 0, 4, 5]
      : archetype === 'swagger'
      ? [1, 3, 0, 5]
      : [5, 1, 2, 5, 4]; // zealot

  const pistolPool: readonly number[] =
    isLeader
      ? [0, 4, 1, 2]
      : isJuve
      ? [3, 2, 1, 5]
      : archetype === 'brawler'
      ? [4, 2, 3, 1]
      : archetype === 'duelist'
      ? [1, 2, 3, 0, 5]
      : archetype === 'tactical'
      ? [1, 5, 0, 1]
      : archetype === 'stalker'
      ? [5, 1, 3, 5, 4]
      : archetype === 'swagger'
      ? [4, 2, 0, 1, 4]
      : [3, 5, 2, 0]; // zealot

  const polearmPool: readonly number[] =
    isLeader
      ? [0, 1, 3]
      : archetype === 'brawler' || archetype === 'zealot'
      ? [1, 2, 3, 0]
      : archetype === 'duelist' || archetype === 'stalker'
      ? [2, 0, 3, 1]
      : [0, 2, 1, 3];

  const rifleStyle = pickFromPool(riflePool);
  const meleeStyle = pickFromPool(meleePool);
  const pistolStyle = pickFromPool(pistolPool);
  const polearmStyle = pickFromPool(polearmPool);
  const heavyStyle =
    archetype === 'tactical' || isElite
      ? poseSeed % 3 === 0
        ? 2
        : poseSeed % 2
      : poseSeed % 3;
  const sniperStyle =
    archetype === 'stalker' ? [0, 1, 0, 2][poseSeed % 4] : poseSeed % 3;
  const shieldStyle = isLeader ? 0 : poseSeed % 3;

  // House & Role subtle posture flavor offsets
  const extraWidth = isBrute || archetype === 'brawler' ? 0.045 : archetype === 'swagger' ? 0.025 : 0;
  const extraForward =
    isJuve ? 0.065 : archetype === 'zealot' ? 0.075 : archetype === 'stalker' ? 0.06 : 0;
  const leaderLift = isLeader ? -0.055 : 0;
  const elbowFlareBoost =
    isBrute || archetype === 'brawler'
      ? 0.07
      : archetype === 'duelist'
      ? 0.05
      : archetype === 'swagger'
      ? 0.04
      : 0;

  leftWristPivot.rotation.set(0, 0, 0);
  rightWristPivot.rotation.set(0, 0, 0);
  weaponMountRight.position.set(0, -0.025, 0.02);
  weaponMountLeft.position.set(0, -0.025, 0.02);
  weaponMountLeft.rotation.set(Math.PI * 0.5, 0, 0);

  let lHipX = -0.26;
  let lKneeX = 0.28;
  let lHipZ = -0.1;
  let rHipX = 0.22;
  let rKneeX = 0.16;
  let rHipZ = 0.1;
  let hipYaw = 0.16;
  let spineYaw = 0.18;
  let spinePitch = baseHunch + 0.03;
  let spineRoll = 0;
  let headAttitudePitch = 0;
  let headAttitudeRoll = 0;

  // --- 1. DYNAMIC ACTION-READY LOWER-BODY & TORSO STANCES ---
  if (isHeavy) {
    if (heavyStyle === 0) {
      // Wide anchored heavy gun-platform (braced rear lean)
      lHipX = -0.34;
      lKneeX = 0.42;
      lHipZ = -(0.17 + extraWidth);
      rHipX = 0.24;
      rKneeX = 0.24;
      rHipZ = 0.17 + extraWidth;
      hipYaw = 0.24;
      spineYaw = 0.2;
      spinePitch = baseHunch - 0.08 + leaderLift * 0.4;
      spineRoll = -0.05;
      headAttitudePitch = 0.04;
    } else if (heavyStyle === 1) {
      // Suppressive advancing stride (driving forward into heavy weapon mass)
      lHipX = -0.46;
      lKneeX = 0.52;
      lHipZ = -(0.14 + extraWidth);
      rHipX = 0.34;
      rKneeX = 0.22;
      rHipZ = 0.14 + extraWidth;
      hipYaw = 0.18;
      spineYaw = 0.24;
      spinePitch = baseHunch + 0.06;
      spineRoll = 0.04;
    } else {
      // Low braced turret-crouch (rock-steady Van Saar / Squat / Champion fire-base)
      lHipX = -0.52;
      lKneeX = 0.66;
      lHipZ = -(0.16 + extraWidth);
      rHipX = 0.2;
      rKneeX = 0.46;
      rHipZ = 0.16 + extraWidth;
      hipYaw = 0.28;
      spineYaw = 0.26;
      spinePitch = baseHunch + 0.05;
      spineRoll = -0.03;
    }
  } else if (isLongRifle && !hasShield) {
    if (sniperStyle === 0) {
      // Deep bladed sharpshooter crouch (classic tabletop marksman)
      lHipX = -0.56;
      lKneeX = 0.68;
      lHipZ = -0.14;
      rHipX = 0.26;
      rKneeX = 0.46;
      rHipZ = 0.14;
      hipYaw = 0.32;
      spineYaw = 0.3;
      spinePitch = baseHunch + 0.12;
      spineRoll = 0.06;
      headAttitudeRoll = -0.08;
    } else if (sniperStyle === 1) {
      // Low prowling scout advance
      lHipX = -0.48;
      lKneeX = 0.58;
      lHipZ = -0.11;
      rHipX = 0.34;
      rKneeX = 0.3;
      rHipZ = 0.11;
      hipYaw = 0.16;
      spineYaw = 0.26;
      spinePitch = baseHunch + 0.17;
      spineRoll = 0.03;
    } else {
      // Elevated contrapposto spotter/overwatch poise
      lHipX = -0.26;
      lKneeX = 0.24;
      lHipZ = -0.12;
      rHipX = 0.28;
      rKneeX = 0.18;
      rHipZ = 0.12;
      hipYaw = 0.3;
      spineYaw = 0.28;
      spinePitch = baseHunch - 0.03;
      spineRoll = -0.04;
      headAttitudePitch = -0.05;
    }
  } else if (twoHanded && !isPolearm) {
    if (rifleStyle === 0) {
      // Confident low-ready patrol stride (heroic weight shift)
      lHipX = -0.34;
      lKneeX = 0.34;
      lHipZ = -(0.11 + extraWidth);
      rHipX = 0.28;
      rKneeX = 0.16;
      rHipZ = 0.11 + extraWidth;
      hipYaw = 0.18;
      spineYaw = 0.2;
      spinePitch = baseHunch + 0.03 + leaderLift;
      spineRoll = -0.03;
    } else if (rifleStyle === 1) {
      // Bladed shouldered marksman crouch
      lHipX = -0.48;
      lKneeX = 0.58;
      lHipZ = -(0.13 + extraWidth);
      rHipX = 0.24;
      rKneeX = 0.38;
      rHipZ = 0.13 + extraWidth;
      hipYaw = 0.32;
      spineYaw = 0.3;
      spinePitch = baseHunch + 0.11 + extraForward * 0.5;
      spineRoll = 0.05;
      headAttitudeRoll = -0.07;
    } else if (rifleStyle === 2) {
      // Dynamic breacher assault lunge (deep stride driving forward)
      lHipX = -0.5;
      lKneeX = 0.54;
      lHipZ = -(0.12 + extraWidth);
      rHipX = 0.4;
      rKneeX = 0.24;
      rHipZ = 0.12 + extraWidth;
      hipYaw = -0.12;
      spineYaw = 0.26;
      spinePitch = baseHunch + 0.14 + extraForward * 0.6;
      spineRoll = 0.05;
    } else if (rifleStyle === 3) {
      // Hip-braced underhive swagger (weight settled onto rear leg, chin lifted!)
      lHipX = -0.28;
      lKneeX = 0.22;
      lHipZ = -(0.14 + extraWidth);
      rHipX = 0.24;
      rKneeX = 0.28;
      rHipZ = 0.15 + extraWidth;
      hipYaw = 0.28;
      spineYaw = 0.18;
      spinePitch = baseHunch - 0.07 + leaderLift;
      spineRoll = -0.06;
      headAttitudePitch = -0.07;
    } else if (rifleStyle === 4) {
      // High-ready CQB room-clear (square planted readiness)
      lHipX = -0.36;
      lKneeX = 0.44;
      lHipZ = -(0.13 + extraWidth);
      rHipX = 0.22;
      rKneeX = 0.3;
      rHipZ = 0.13 + extraWidth;
      hipYaw = 0.12;
      spineYaw = 0.22;
      spinePitch = baseHunch + 0.08;
      spineRoll = 0.02;
    } else {
      // Prowling flanker sweep (stalking asymmetric twist)
      lHipX = -0.46;
      lKneeX = 0.58;
      lHipZ = -0.11;
      rHipX = 0.26;
      rKneeX = 0.4;
      rHipZ = 0.11;
      hipYaw = -0.18;
      spineYaw = 0.34;
      spinePitch = baseHunch + 0.16 + extraForward * 0.5;
      spineRoll = -0.04;
    }
  } else if (isPolearm) {
    if (polearmStyle === 0) {
      // Diagonal halberd battle guard (wide authoritative contrapposto)
      lHipX = -0.38;
      lKneeX = 0.42;
      lHipZ = -(0.15 + extraWidth);
      rHipX = 0.3;
      rKneeX = 0.22;
      rHipZ = 0.15 + extraWidth;
      hipYaw = 0.26;
      spineYaw = 0.22;
      spinePitch = baseHunch + 0.05 + leaderLift;
      spineRoll = -0.04;
    } else if (polearmStyle === 1) {
      // Raised executioner ready-cleave (coiled upward torsion)
      lHipX = -0.44;
      lKneeX = 0.48;
      lHipZ = -(0.16 + extraWidth);
      rHipX = 0.34;
      rKneeX = 0.26;
      rHipZ = 0.16 + extraWidth;
      hipYaw = 0.3;
      spineYaw = 0.32;
      spinePitch = baseHunch - 0.05;
      spineRoll = 0.06;
      headAttitudePitch = -0.04;
    } else if (polearmStyle === 2) {
      // Forward pike-lunge stance (deep predatory skewering stride)
      lHipX = -0.54;
      lKneeX = 0.62;
      lHipZ = -(0.12 + extraWidth);
      rHipX = 0.42;
      rKneeX = 0.22;
      rHipZ = 0.12 + extraWidth;
      hipYaw = 0.28;
      spineYaw = 0.32;
      spinePitch = baseHunch + 0.17 + extraForward * 0.5;
      spineRoll = 0.05;
    } else {
      // Low sweeping reaper guard (twisted torso coiled for upswing)
      lHipX = 0.28;
      lKneeX = 0.24;
      lHipZ = -(0.14 + extraWidth);
      rHipX = -0.42;
      rKneeX = 0.48;
      rHipZ = 0.14 + extraWidth;
      hipYaw = -0.24;
      spineYaw = -0.26;
      spinePitch = baseHunch + 0.12;
      spineRoll = -0.06;
    }
  } else if (hasShield) {
    if (shieldStyle === 0) {
      // Braced phalanx shield-wall advance
      lHipX = -0.42;
      lKneeX = 0.48;
      lHipZ = -(0.14 + extraWidth);
      rHipX = 0.3;
      rKneeX = 0.22;
      rHipZ = 0.14 + extraWidth;
      hipYaw = -0.26;
      spineYaw = -0.24;
      spinePitch = baseHunch + 0.09;
      spineRoll = -0.05;
    } else if (shieldStyle === 1) {
      // Aggressive riot-breach bash lunge
      lHipX = -0.52;
      lKneeX = 0.58;
      lHipZ = -(0.13 + extraWidth);
      rHipX = 0.38;
      rKneeX = 0.24;
      rHipZ = 0.13 + extraWidth;
      hipYaw = -0.32;
      spineYaw = -0.28;
      spinePitch = baseHunch + 0.16;
      spineRoll = -0.07;
    } else {
      // Low crouched over-shield firing line
      lHipX = -0.46;
      lKneeX = 0.58;
      lHipZ = -(0.15 + extraWidth);
      rHipX = 0.22;
      rKneeX = 0.4;
      rHipZ = 0.15 + extraWidth;
      hipYaw = -0.22;
      spineYaw = -0.18;
      spinePitch = baseHunch + 0.12;
      spineRoll = -0.03;
    }
  } else if (isMelee) {
    if (meleeStyle === 0) {
      // Extended duelist en-garde (agile blade-forward lunge, opposite shoulder swept back)
      lHipX = 0.32;
      lKneeX = 0.18;
      lHipZ = -0.13;
      rHipX = -0.46;
      rKneeX = 0.52;
      rHipZ = 0.13;
      hipYaw = -0.3;
      spineYaw = -0.34;
      spinePitch = baseHunch + 0.1 + extraForward * 0.4;
      spineRoll = 0.06;
    } else if (meleeStyle === 1) {
      // Shoulder-cocked heavy cleave guard (wide intimidating brawler base)
      lHipX = -0.4;
      lKneeX = 0.44;
      lHipZ = -(0.16 + extraWidth);
      rHipX = 0.32;
      rKneeX = 0.26;
      rHipZ = 0.16 + extraWidth;
      hipYaw = -0.22;
      spineYaw = -0.32;
      spinePitch = baseHunch + 0.04;
      spineRoll = -0.07;
    } else if (meleeStyle === 2) {
      // Predatory twin-blade / cross-lunge (deep coiled athletic sprint-strike)
      lHipX = -0.52;
      lKneeX = 0.58;
      lHipZ = -(0.13 + extraWidth);
      rHipX = 0.4;
      rKneeX = 0.28;
      rHipZ = 0.13 + extraWidth;
      hipYaw = 0.22;
      spineYaw = -0.24;
      spinePitch = baseHunch + 0.18 + extraForward * 0.5;
      spineRoll = 0.07;
    } else if (meleeStyle === 3) {
      // Commanding champion challenge (heroic upright contrapposto, chin lifted!)
      lHipX = -0.28;
      lKneeX = 0.26;
      lHipZ = -(0.14 + extraWidth);
      rHipX = 0.24;
      rKneeX = 0.18;
      rHipZ = 0.14 + extraWidth;
      hipYaw = -0.22;
      spineYaw = -0.16;
      spinePitch = baseHunch - 0.07 + leaderLift;
      spineRoll = -0.05;
      headAttitudePitch = -0.08;
    } else if (meleeStyle === 4) {
      // Low stalker reverse-draw prowl (crouched ambush coil)
      lHipX = -0.5;
      lKneeX = 0.64;
      lHipZ = -0.13;
      rHipX = 0.2;
      rKneeX = 0.46;
      rHipZ = 0.13;
      hipYaw = 0.24;
      spineYaw = -0.26;
      spinePitch = baseHunch + 0.2 + extraForward * 0.4;
      spineRoll = -0.05;
    } else {
      // Berserker charging sweep (explosive forward lean, wide furious stride)
      lHipX = -0.54;
      lKneeX = 0.56;
      lHipZ = -(0.15 + extraWidth);
      rHipX = 0.42;
      rKneeX = 0.24;
      rHipZ = 0.15 + extraWidth;
      hipYaw = -0.18;
      spineYaw = -0.36;
      spinePitch = baseHunch + 0.2 + extraForward * 0.5;
      spineRoll = 0.08;
    }
  } else {
    // PISTOLS / SIDEARMS / GUNSLINGERS / OFFICERS
    if (pistolStyle === 0) {
      // Officer command stance (heroic contrapposto, elevated chin, authoritative presence)
      lHipX = -0.28;
      lKneeX = 0.26;
      lHipZ = -(0.12 + extraWidth);
      rHipX = 0.24;
      rKneeX = 0.16;
      rHipZ = 0.12 + extraWidth;
      hipYaw = -0.22;
      spineYaw = -0.18;
      spinePitch = baseHunch - 0.05 + leaderLift;
      spineRoll = -0.04;
      headAttitudePitch = -0.07;
    } else if (pistolStyle === 1) {
      // Sighted duelist pistol aim (sharp bladed profile, lead shoulder forward)
      lHipX = 0.28;
      lKneeX = 0.2;
      lHipZ = -0.12;
      rHipX = -0.42;
      rKneeX = 0.46;
      rHipZ = 0.12;
      hipYaw = -0.34;
      spineYaw = -0.3;
      spinePitch = baseHunch + 0.08;
      spineRoll = 0.05;
      headAttitudeRoll = 0.06;
    } else if (pistolStyle === 2) {
      // Gunslinger akimbo / wide spread (bold dynamic action plant)
      lHipX = -0.4;
      lKneeX = 0.46;
      lHipZ = -(0.16 + extraWidth);
      rHipX = 0.28;
      rKneeX = 0.3;
      rHipZ = 0.16 + extraWidth;
      hipYaw = 0.16;
      spineYaw = 0.14;
      spinePitch = baseHunch + 0.09;
      spineRoll = -0.05;
    } else if (pistolStyle === 3) {
      // Kinetic quick-draw sprint-lean (Juve / Escher energetic stride)
      lHipX = -0.52;
      lKneeX = 0.56;
      lHipZ = -0.11;
      rHipX = 0.42;
      rKneeX = 0.24;
      rHipZ = 0.11;
      hipYaw = 0.22;
      spineYaw = -0.24;
      spinePitch = baseHunch + 0.16 + extraForward * 0.5;
      spineRoll = 0.07;
    } else if (pistolStyle === 4) {
      // Hip-cocked underhive swagger (weight settled onto rear leg, bold lean)
      lHipX = -0.26;
      lKneeX = 0.2;
      lHipZ = -(0.13 + extraWidth);
      rHipX = 0.22;
      rKneeX = 0.28;
      rHipZ = 0.14 + extraWidth;
      hipYaw = 0.28;
      spineYaw = 0.22;
      spinePitch = baseHunch - 0.07;
      spineRoll = -0.07;
      headAttitudePitch = -0.06;
      headAttitudeRoll = 0.06;
    } else {
      // CQB stalker point-shoot (crouched low readiness)
      lHipX = -0.48;
      lKneeX = 0.6;
      lHipZ = -0.12;
      rHipX = 0.22;
      rKneeX = 0.42;
      rHipZ = 0.12;
      hipYaw = -0.18;
      spineYaw = -0.2;
      spinePitch = baseHunch + 0.17 + extraForward * 0.4;
      spineRoll = 0.03;
    }
  }

  // --- 1B. OFF-FLAT TABLETOP FOOTING OVERRIDES (KNEELING, TOE-OFF SPRINT, TACTICAL BASE-STEP, HEEL-LIFT LUNGE) ---
  // Breaks flat-boot predictability with authentic sculpted miniature silhouettes driven by House, Role, Weapon & seed.
  type FootingMode = 'planted' | 'kneeling' | 'sprint' | 'tactical_step' | 'lunge';
  const hasFullLongcoat =
    houseId === 'delaque' ||
    houseId === 'nomads' ||
    houseId === 'venators' ||
    houseId === 'chaos_helot';
  const footingHash = (poseSeed * 7 + (isLeader ? 3 : isElite ? 5 : isJuve ? 1 : 0)) % 12;

  let footing: FootingMode = 'planted';
  if (isHeavy) {
    const heavyFootings: FootingMode[] = hasFullLongcoat
      ? ['planted', 'tactical_step', 'lunge', 'planted', 'tactical_step', 'planted']
      : ['kneeling', 'tactical_step', 'planted', 'kneeling', 'lunge', 'tactical_step'];
    footing = heavyFootings[footingHash % heavyFootings.length];
  } else if (isLongRifle && !hasShield) {
    const sniperFootings: FootingMode[] = hasFullLongcoat
      ? ['tactical_step', 'lunge', 'planted', 'tactical_step', 'lunge', 'sprint']
      : ['kneeling', 'tactical_step', 'kneeling', 'lunge', 'kneeling', 'tactical_step'];
    footing = sniperFootings[footingHash % sniperFootings.length];
  } else if (isLeader || isElite) {
    const heroFootings: FootingMode[] = hasFullLongcoat
      ? ['tactical_step', 'lunge', 'tactical_step', 'sprint', 'planted', 'tactical_step']
      : ['tactical_step', 'lunge', 'tactical_step', 'sprint', 'kneeling', 'tactical_step'];
    footing = heroFootings[footingHash % heroFootings.length];
  } else if (isJuve || (isMelee && !hasShield && !isPolearm)) {
    const chargerFootings: FootingMode[] = hasFullLongcoat
      ? ['sprint', 'lunge', 'tactical_step', 'sprint', 'lunge', 'planted']
      : ['sprint', 'lunge', 'sprint', 'tactical_step', 'lunge', 'sprint'];
    footing = chargerFootings[footingHash % chargerFootings.length];
  } else if (hasShield) {
    const shieldFootings: FootingMode[] = hasFullLongcoat
      ? ['lunge', 'tactical_step', 'planted', 'lunge', 'sprint', 'tactical_step']
      : ['lunge', 'tactical_step', 'kneeling', 'lunge', 'planted', 'tactical_step'];
    footing = shieldFootings[footingHash % shieldFootings.length];
  } else {
    const generalFootings: FootingMode[] = hasFullLongcoat
      ? ['lunge', 'tactical_step', 'sprint', 'planted', 'lunge', 'tactical_step', 'sprint', 'planted']
      : archetype === 'tactical' || archetype === 'stalker'
      ? ['kneeling', 'tactical_step', 'lunge', 'sprint', 'kneeling', 'tactical_step', 'planted', 'lunge']
      : archetype === 'duelist' || archetype === 'zealot'
      ? ['sprint', 'lunge', 'tactical_step', 'sprint', 'kneeling', 'lunge', 'tactical_step', 'planted']
      : ['tactical_step', 'lunge', 'kneeling', 'sprint', 'planted', 'tactical_step', 'lunge', 'sprint'];
    footing = generalFootings[footingHash % generalFootings.length];
  }
  // Machines never kneel, sprint or perch on rubble
  if (rig.machine) footing = 'planted';

  // Mirror lead leg cleanly on right-lead stances (e.g. duelist en-garde, reverse reaper, sighted pistol)
  const rightLead = rHipX < lHipX - 0.12;
  const thighL = legH * 0.49;
  const shinL = legH * 0.42;
  const bootH = 0.105;

  let lAnkleX = 0;
  let lAnkleZ = 0;
  let rAnkleX = 0;
  let rAnkleZ = 0;
  let computedHipsY = 0.65;
  let hasTacticalStep = false;
  let raisedLegSide: -1 | 1 = -1;

  if (footing === 'kneeling') {
    // Classic one-knee-down braced tabletop sculpt (both lead boot & kneeling rear knee flush on base!)
    if (!rightLead) {
      lHipX = -1.42;
      lKneeX = 1.18;
      lHipZ = -(0.13 + extraWidth * 0.6);
      rHipX = 0.08;
      rKneeX = 1.48;
      rHipZ = 0.11 + extraWidth * 0.6;
      lAnkleX = -(lHipX + lKneeX) * 0.92;
      lAnkleZ = -lHipZ * 0.72;
      rAnkleX = -0.6; // Ball of rear boot digging into deck behind kneeling knee
      rAnkleZ = 0;
    } else {
      rHipX = -1.42;
      rKneeX = 1.18;
      rHipZ = 0.13 + extraWidth * 0.6;
      lHipX = 0.08;
      lKneeX = 1.48;
      lHipZ = -(0.11 + extraWidth * 0.6);
      rAnkleX = -(rHipX + rKneeX) * 0.92;
      rAnkleZ = -rHipZ * 0.72;
      lAnkleX = -0.6;
      lAnkleZ = 0;
    }
    spinePitch = Math.max(spinePitch, baseHunch + 0.06);
    const leadDrop = 0.02 + thighL * Math.cos(-1.42) + shinL * Math.cos(-1.42 + 1.18) + bootH;
    const kneeDrop = 0.02 + thighL * Math.cos(0.08) + 0.085;
    computedHipsY = Math.max(0.28, (leadDrop + kneeDrop) * 0.5 - 0.012);
  } else if (footing === 'sprint') {
    // Dynamic toe-off mid-stride charge (lead boot planted, rear boot lifted off deck with pointed toes!)
    const coatScale = hasFlowingCloth ? 0.86 : 1.0;
    if (!rightLead) {
      lHipX = -0.58 * coatScale;
      lKneeX = 0.64 * coatScale;
      lHipZ = -(0.09 + extraWidth * 0.4);
      rHipX = 0.66 * coatScale;
      rKneeX = 0.62 * coatScale;
      rHipZ = 0.1 + extraWidth * 0.4;
      lAnkleX = -(lHipX + lKneeX) * 0.92;
      lAnkleZ = -lHipZ * 0.7;
      rAnkleX = -(rHipX + rKneeX) * 0.3; // Toe-off plantarflexion!
      rAnkleZ = -rHipZ * 0.4;
      const leadDrop = 0.02 + thighL * Math.cos(lHipX) + shinL * Math.cos(lHipX + lKneeX) + bootH;
      computedHipsY = Math.max(0.34, leadDrop - 0.018);
    } else {
      rHipX = -0.58 * coatScale;
      rKneeX = 0.64 * coatScale;
      rHipZ = 0.09 + extraWidth * 0.4;
      lHipX = 0.66 * coatScale;
      lKneeX = 0.62 * coatScale;
      lHipZ = -(0.1 + extraWidth * 0.4);
      rAnkleX = -(rHipX + rKneeX) * 0.92;
      rAnkleZ = -rHipZ * 0.7;
      lAnkleX = -(lHipX + lKneeX) * 0.3;
      lAnkleZ = -lHipZ * 0.4;
      const leadDrop = 0.02 + thighL * Math.cos(rHipX) + shinL * Math.cos(rHipX + rKneeX) + bootH;
      computedHipsY = Math.max(0.34, leadDrop - 0.018);
    }
    spinePitch = THREE.MathUtils.clamp(spinePitch + 0.13, -0.05, 0.36);
    spineRoll += rightLead ? -0.04 : 0.04;
  } else if (footing === 'tactical_step') {
    // Heroic tactical rock / pipe / girder base-step perch (lead boot elevated onto sculpted rubble!)
    hasTacticalStep = true;
    const stepFlex = hasFullLongcoat ? 0.86 : 1.0;
    if (!rightLead) {
      raisedLegSide = -1;
      lHipX = -1.16 * stepFlex;
      lKneeX = 1.18 * stepFlex;
      lHipZ = -(0.1 + extraWidth * 0.4);
      rHipX = 0.16;
      rKneeX = 0.12;
      rHipZ = 0.11 + extraWidth * 0.5;
      lAnkleX = -(lHipX + lKneeX) * 0.94;
      lAnkleZ = -lHipZ * 0.75;
      rAnkleX = -(rHipX + rKneeX) * 0.92;
      rAnkleZ = -rHipZ * 0.75;
      const plantedDrop = 0.02 + thighL * Math.cos(rHipX) + shinL * Math.cos(rHipX + rKneeX) + bootH;
      computedHipsY = Math.max(0.36, plantedDrop - 0.018);
    } else {
      raisedLegSide = 1;
      rHipX = -1.16 * stepFlex;
      rKneeX = 1.18 * stepFlex;
      rHipZ = 0.1 + extraWidth * 0.4;
      lHipX = 0.16;
      lKneeX = 0.12;
      lHipZ = -(0.11 + extraWidth * 0.5);
      rAnkleX = -(rHipX + rKneeX) * 0.94;
      rAnkleZ = -rHipZ * 0.75;
      lAnkleX = -(lHipX + lKneeX) * 0.92;
      lAnkleZ = -lHipZ * 0.75;
      const plantedDrop = 0.02 + thighL * Math.cos(lHipX) + shinL * Math.cos(lHipX + lKneeX) + bootH;
      computedHipsY = Math.max(0.36, plantedDrop - 0.018);
    }
    spinePitch = THREE.MathUtils.clamp(spinePitch - 0.04 + leaderLift * 0.5, -0.14, 0.24);
    headAttitudePitch = Math.min(headAttitudePitch, -0.05);
  } else if (footing === 'lunge') {
    // Deep asymmetric combat lunge with coiled rear heel-lift off the ball of the boot!
    const coatScale = hasFlowingCloth ? 0.85 : 1.0;
    if (!rightLead) {
      lHipX = -0.54 * coatScale;
      lKneeX = 0.6 * coatScale;
      lHipZ = -(0.12 + extraWidth * 0.5);
      rHipX = 0.46 * coatScale;
      rKneeX = 0.24 * coatScale;
      rHipZ = 0.12 + extraWidth * 0.5;
      lAnkleX = -(lHipX + lKneeX) * 0.92;
      lAnkleZ = -lHipZ * 0.75;
      rAnkleX = -(rHipX + rKneeX) * 0.44; // Coiled heel-lift driving off the toes!
      rAnkleZ = -rHipZ * 0.55;
      const leadDrop = 0.02 + thighL * Math.cos(lHipX) + shinL * Math.cos(lHipX + lKneeX) + bootH;
      computedHipsY = Math.max(0.34, leadDrop - 0.018);
    } else {
      rHipX = -0.54 * coatScale;
      rKneeX = 0.6 * coatScale;
      rHipZ = 0.12 + extraWidth * 0.5;
      lHipX = 0.46 * coatScale;
      lKneeX = 0.24 * coatScale;
      lHipZ = -(0.12 + extraWidth * 0.5);
      rAnkleX = -(rHipX + rKneeX) * 0.92;
      rAnkleZ = -rHipZ * 0.75;
      lAnkleX = -(lHipX + lKneeX) * 0.44;
      lAnkleZ = -lHipZ * 0.55;
      const leadDrop = 0.02 + thighL * Math.cos(rHipX) + shinL * Math.cos(rHipX + rKneeX) + bootH;
      computedHipsY = Math.max(0.34, leadDrop - 0.018);
    }
    spinePitch = THREE.MathUtils.clamp(spinePitch + 0.06, -0.08, 0.32);
  } else {
    // Bold heroic contrapposto / braced combat platform (planted wide & dynamic!)
    if (hasFlowingCloth) {
      lHipX = THREE.MathUtils.clamp(lHipX * 0.88, -0.48, 0.34);
      lKneeX = THREE.MathUtils.clamp(lKneeX * 0.88, 0.16, 0.54);
      rHipX = THREE.MathUtils.clamp(rHipX * 0.88, -0.42, 0.36);
      rKneeX = THREE.MathUtils.clamp(rKneeX * 0.88, 0.14, 0.50);
    }
    lHipZ -= 0.032;
    rHipZ += 0.032;
    lAnkleX = -(lHipX + lKneeX) * 0.9;
    lAnkleZ = -lHipZ * 0.78;
    rAnkleX = -(rHipX + rKneeX) * 0.9;
    rAnkleZ = -rHipZ * 0.78;
    const dropL = 0.02 + thighL * Math.cos(lHipX) + shinL * Math.cos(lHipX + lKneeX) + bootH;
    const dropR = 0.02 + thighL * Math.cos(rHipX) + shinL * Math.cos(rHipX + rKneeX) + bootH;
    computedHipsY = Math.max(0.32, Math.max(dropL, dropR) - 0.018);
  }

  leftHipPivot.rotation.set(lHipX, 0, lHipZ);
  leftKneePivot.rotation.set(lKneeX, 0, 0);
  leftAnklePivot.rotation.set(lAnkleX, 0, lAnkleZ);

  rightHipPivot.rotation.set(rHipX, 0, rHipZ);
  rightKneePivot.rotation.set(rKneeX, 0, 0);
  rightAnklePivot.rotation.set(rAnkleX, 0, rAnkleZ);

  hipsGroup.position.y = computedHipsY;
  hipsGroup.rotation.y = hipYaw;

  // --- EXACT FORWARD-KINEMATICS BOOT-SOLE-TO-DECK GROUNDING PASS ---
  // Sample the actual posed heel, midsole, and toe ball points (at y = -bootH in ankle local space)
  // and snap hipsGroup.position.y so the lowest planted boot contact rests dead-flush on y = 0.000!
  rig.bodyPivot.updateMatrixWorld(true);
  const invBodyGround = new THREE.Matrix4().copy(rig.bodyPivot.matrixWorld).invert();
  const soleSamplePts: [number, number, number][] = [
    [0, -bootH, -0.048],
    [0, -bootH, 0.028],
    [0, -bootH, 0.098],
  ];
  const sampleMinLocalY = (pivot: THREE.Object3D, pts: [number, number, number][]): number => {
    let minY = Infinity;
    const tmp = new THREE.Vector3();
    for (let i = 0; i < pts.length; i++) {
      tmp.set(pts[i][0], pts[i][1], pts[i][2]).applyMatrix4(pivot.matrixWorld).applyMatrix4(invBodyGround);
      if (tmp.y < minY) minY = tmp.y;
    }
    return minY;
  };
  let minPlantedSoleY = Infinity;
  if (footing === 'kneeling') {
    minPlantedSoleY = Math.min(
      sampleMinLocalY(leftAnklePivot, soleSamplePts),
      sampleMinLocalY(rightKneePivot, [[0, -0.032, 0.032]])
    );
  } else if (hasTacticalStep) {
    const plantedAnkle = raisedLegSide < 0 ? rightAnklePivot : leftAnklePivot;
    minPlantedSoleY = sampleMinLocalY(plantedAnkle, soleSamplePts);
  } else {
    minPlantedSoleY = Math.min(
      sampleMinLocalY(leftAnklePivot, soleSamplePts),
      sampleMinLocalY(rightAnklePivot, soleSamplePts)
    );
  }
  if (Number.isFinite(minPlantedSoleY)) {
    const snapDelta = THREE.MathUtils.clamp(-minPlantedSoleY, -0.18, 0.18);
    hipsGroup.position.y += snapDelta;
  }

  // Mount & scale the sculpted tactical base-step directly flush under the raised boot sole!
  let stepScaleY = 1.0;
  if (rig.tacticalStepGroup) {
    if (hasTacticalStep) {
      rig.bodyPivot.updateMatrixWorld(true);
      const invBody = new THREE.Matrix4().copy(rig.bodyPivot.matrixWorld).invert();
      const raisedAnkle = raisedLegSide < 0 ? leftAnklePivot : rightAnklePivot;
      const bootMidLocal = new THREE.Vector3(0, -bootH, 0.032)
        .applyMatrix4(raisedAnkle.matrixWorld)
        .applyMatrix4(invBody);
      const bootHeelLocal = new THREE.Vector3(0, -bootH, -0.042)
        .applyMatrix4(raisedAnkle.matrixWorld)
        .applyMatrix4(invBody);
      const bootToeLocal = new THREE.Vector3(0, -bootH, 0.094)
        .applyMatrix4(raisedAnkle.matrixWorld)
        .applyMatrix4(invBody);
      const raisedSoleMinY = Math.min(bootMidLocal.y, bootHeelLocal.y, bootToeLocal.y);
      // Nominal scatter top surface is y = 0.18; add +0.005 positive tread seat for zero air gap!
      stepScaleY = THREE.MathUtils.clamp((raisedSoleMinY + 0.005) / 0.18, 0.35, 1.65);
      rig.tacticalStepGroup.position.set(bootMidLocal.x, 0, bootMidLocal.z);
      rig.tacticalStepGroup.rotation.y = hipYaw + (poseSeed % 5) * 0.28 - 0.56;
      rig.tacticalStepGroup.scale.set(1.14, stepScaleY, 1.14);
      rig.tacticalStepGroup.visible = true;
    } else {
      rig.tacticalStepGroup.visible = false;
    }
  }

  spineGroup.rotation.set(spinePitch, spineYaw, spineRoll);
  headPivot.rotation.set(
    -spinePitch * 0.82 + headPitch + headAttitudePitch,
    -(hipYaw + spineYaw) * 0.88 + headYaw * 0.42,
    -spineRoll * 0.7 + headAttitudeRoll
  );

  // Immediately align resting cape pivot to hang vertically under gravity regardless of torso lean
  if (rig.clothRig?.capePivot) {
    rig.clothRig.capePivot.rotation.x = rig.clothRig.capeBaseRotX - spinePitch * 0.78;
  }

  // --- 2. ATHLETIC OPEN-ELBOW ARM KINEMATICS & OUTWARD-CLEARED 2-BONE FOREGRIP IK ---
  if (isHeavy) {
    if (heavyStyle === 0) {
      // Wide braced hip-fire carriage (elbows clearly flared out from ribs)
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        0.1,
        -0.28,
        0.3 + elbowFlareBoost,
        -1.36,
        0.2
      );
      weaponMountRight.position.set(-0.015, -0.025, 0.025);
      weaponMountRight.rotation.set(1.42, -0.36, -0.08);
    } else if (heavyStyle === 1) {
      // Advancing suppressive carry (higher lift, wide athletic shoulders)
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        -0.06,
        -0.3,
        0.34 + elbowFlareBoost,
        -1.28,
        0.22
      );
      weaponMountRight.position.set(-0.015, -0.025, 0.025);
      weaponMountRight.rotation.set(1.5, -0.38, -0.1);
    } else {
      // Low braced turret-crouch
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        0.16,
        -0.26,
        0.32 + elbowFlareBoost,
        -1.4,
        0.2
      );
      weaponMountRight.position.set(-0.015, -0.025, 0.025);
      weaponMountRight.rotation.set(1.36, -0.38, -0.08);
    }
    solveLeftArmToForegrip(
      rig,
      weaponMountRight,
      getTwoHandedForegripLocal(primary),
      new THREE.Vector3(-1.18, -0.45, -0.22)
    );
  } else if (isLongRifle && !hasShield) {
    if (sniperStyle === 0) {
      // Classic bladed marksman aim (shooting elbow flared athletically outward!)
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        -0.52,
        -0.36,
        0.38 + elbowFlareBoost,
        -1.26,
        0.24
      );
      weaponMountRight.position.set(-0.02, -0.02, 0.02);
      weaponMountRight.rotation.set(1.86, -0.44, -0.12);
    } else if (sniperStyle === 1) {
      // Low prowling scout carry
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        -0.34,
        -0.34,
        0.32 + elbowFlareBoost,
        -1.32,
        0.22
      );
      weaponMountRight.position.set(-0.018, -0.02, 0.02);
      weaponMountRight.rotation.set(1.66, -0.5, -0.1);
    } else {
      // Overwatch diagonal sentry hold
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        -0.22,
        -0.34,
        0.34 + elbowFlareBoost,
        -1.32,
        0.22
      );
      weaponMountRight.position.set(-0.018, -0.02, 0.02);
      weaponMountRight.rotation.set(1.52, -0.62, -0.12);
    }
    solveLeftArmToForegrip(
      rig,
      weaponMountRight,
      getTwoHandedForegripLocal(primary),
      new THREE.Vector3(-1.05, -0.78, -0.16)
    );
  } else if (isPolearm) {
    if (polearmStyle === 0) {
      // Diagonal halberd battle guard (wide athletic arm framing)
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        -0.42,
        -0.26,
        0.34 + elbowFlareBoost,
        -1.12,
        0.22
      );
      weaponMountRight.position.set(0, -0.02, 0.02);
      weaponMountRight.rotation.set(0.95, 0.14, 0.78);
    } else if (polearmStyle === 1) {
      // Raised executioner cleave ready
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        -1.06,
        -0.18,
        0.4 + elbowFlareBoost,
        -0.88,
        0.22
      );
      weaponMountRight.position.set(0, -0.02, 0.02);
      weaponMountRight.rotation.set(0.82, 0.1, 0.66);
    } else if (polearmStyle === 2) {
      // Forward pike-lunge skewering guard
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        -0.28,
        -0.28,
        0.32 + elbowFlareBoost,
        -1.22,
        0.22
      );
      weaponMountRight.position.set(0, -0.02, 0.02);
      weaponMountRight.rotation.set(1.22, 0.12, 0.68);
    } else {
      // Low sweeping reaper guard
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        -0.14,
        -0.24,
        0.34 + elbowFlareBoost,
        -1.18,
        0.2
      );
      weaponMountRight.position.set(0, -0.02, 0.02);
      weaponMountRight.rotation.set(1.1, 0.18, 0.86);
    }
    solveLeftArmToForegrip(
      rig,
      weaponMountRight,
      getTwoHandedForegripLocal(primary),
      new THREE.Vector3(-1.12, -0.68, -0.18)
    );
  } else if (twoHanded) {
    // 6 distinct athletic two-handed rifle / shotgun / flamer guards (open elbows on both arms!)
    if (rifleStyle === 0) {
      // Heroic low-ready patrol carry across front
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        -0.22,
        -0.32,
        0.32 + elbowFlareBoost,
        -1.32,
        0.22
      );
      weaponMountRight.position.set(-0.015, -0.02, 0.02);
      weaponMountRight.rotation.set(1.56, -0.66, -0.08);
    } else if (rifleStyle === 1) {
      // Bladed shouldered marksman stance (classic open shooting elbow!)
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        -0.56,
        -0.36,
        0.38 + elbowFlareBoost,
        -1.24,
        0.24
      );
      weaponMountRight.position.set(-0.02, -0.02, 0.02);
      weaponMountRight.rotation.set(1.86, -0.44, -0.12);
    } else if (rifleStyle === 2) {
      // Breacher assault lunge (muzzle driving forward aggressively)
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        -0.44,
        -0.32,
        0.34 + elbowFlareBoost,
        -1.16,
        0.22
      );
      weaponMountRight.position.set(-0.015, -0.02, 0.02);
      weaponMountRight.rotation.set(1.7, -0.5, -0.1);
    } else if (rifleStyle === 3) {
      // Hip-braced road-captain swagger
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        0.12,
        -0.26,
        0.32 + elbowFlareBoost,
        -1.38,
        0.2
      );
      weaponMountRight.position.set(-0.015, -0.025, 0.02);
      weaponMountRight.rotation.set(1.38, -0.44, -0.08);
    } else if (rifleStyle === 4) {
      // High-ready CQB breach carry
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        -0.6,
        -0.3,
        0.36 + elbowFlareBoost,
        -1.12,
        0.22
      );
      weaponMountRight.position.set(-0.015, -0.02, 0.02);
      weaponMountRight.rotation.set(1.68, -0.56, -0.1);
    } else {
      // Prowling flanker sweep
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        -0.32,
        -0.34,
        0.3 + elbowFlareBoost,
        -1.3,
        0.22
      );
      weaponMountRight.position.set(-0.015, -0.02, 0.02);
      weaponMountRight.rotation.set(1.62, -0.54, -0.1);
    }
    solveLeftArmToForegrip(
      rig,
      weaponMountRight,
      getTwoHandedForegripLocal(primary),
      new THREE.Vector3(-1.08, -0.74, -0.16)
    );
  } else if (hasShield) {
    // Shield-wall braced cleanly forward with outward-cleared left elbow
    const shieldLift = shieldStyle === 1 ? -1.2 : shieldStyle === 2 ? -1.04 : -1.12;
    setArmPosture(
      leftShoulderPivot,
      leftElbowPivot,
      -1,
      shieldLift,
      0.46,
      0.28 + elbowFlareBoost * 0.6,
      -0.82,
      0.2
    );
    weaponMountLeft.rotation.set(1.94, -0.26, -0.08);

    if (isMelee) {
      if (shieldStyle === 1) {
        // Cocked back high & wide to strike past the shield!
        setArmPosture(
          rightShoulderPivot,
          rightElbowPivot,
          1,
          -1.22,
          0.22,
          0.44 + elbowFlareBoost,
          -0.84,
          0.16
        );
        weaponMountRight.rotation.set(1.32, 0.1, 0.14);
      } else {
        setArmPosture(
          rightShoulderPivot,
          rightElbowPivot,
          1,
          -0.96,
          0.14,
          0.36 + elbowFlareBoost,
          -0.82,
          0.16
        );
        weaponMountRight.rotation.set(1.48, 0.08, 0.1);
      }
    } else {
      // Sidearm extended cleanly past shield edge
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        shieldStyle === 2 ? -1.24 : -1.12,
        0.04,
        0.26 + elbowFlareBoost * 0.5,
        -0.42,
        0.12
      );
      weaponMountRight.rotation.set(1.64, 0.04, -0.06);
    }
  } else if (isMelee) {
    // 6 DISTINCT ACTION-READY ONE-HANDED MELEE & DUAL-WIELD GUARDS (wide athletic silhouettes!)
    if (meleeStyle === 0) {
      // Extended duelist en-garde (blade forward, elbow wide & crisp)
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        -0.98,
        -0.06,
        0.3 + elbowFlareBoost,
        -0.52,
        0.12
      );
      weaponMountRight.rotation.set(1.88, 0.08, 0.06);
    } else if (meleeStyle === 1) {
      // Shoulder-cocked heavy cleave guard (high wide heroic arc!)
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        -1.26,
        0.24,
        0.46 + elbowFlareBoost,
        -0.88,
        0.18
      );
      weaponMountRight.rotation.set(1.28, 0.12, 0.18);
    } else if (meleeStyle === 2) {
      // Predatory twin-blade / cross-lunge (swept wide ready to scissor-slash!)
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        -0.78,
        0.22,
        0.42 + elbowFlareBoost,
        -0.74,
        0.14
      );
      weaponMountRight.rotation.set(1.62, 0.16, 0.14);
    } else if (meleeStyle === 3) {
      // Commanding champion challenge (weapon presented heroically out to the flank!)
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        -0.68,
        0.32,
        0.48 + elbowFlareBoost,
        -0.56,
        0.1
      );
      weaponMountRight.rotation.set(1.54, 0.14, 0.16);
    } else if (meleeStyle === 4) {
      // Low stalker reverse-draw guard (swept back & clear of hip!)
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        0.3,
        0.24,
        0.36 + elbowFlareBoost,
        -0.72,
        0.12
      );
      weaponMountRight.rotation.set(2.26, 0.14, 0.14);
    } else {
      // Berserker charging sweep (coiled low-outward rip guard)
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        0.14,
        0.34,
        0.46 + elbowFlareBoost,
        -0.78,
        0.14
      );
      weaponMountRight.rotation.set(1.46, 0.18, 0.18);
    }

    // Dynamic off-hand melee framing (always outward-cleared, tailored to each guard!)
    if (holdingOffhand) {
      if (meleeStyle === 0 || meleeStyle === 2) {
        // High sweeping secondary blade / off-hand pistol counterweight
        setArmPosture(
          leftShoulderPivot,
          leftElbowPivot,
          -1,
          -1.08,
          -0.24,
          0.42 + elbowFlareBoost,
          -0.66,
          0.14
        );
        weaponMountLeft.rotation.set(1.68, -0.14, -0.14);
      } else if (meleeStyle === 4 || meleeStyle === 5) {
        // Forward-extended parrying off-hand
        setArmPosture(
          leftShoulderPivot,
          leftElbowPivot,
          -1,
          -0.88,
          0.16,
          0.34 + elbowFlareBoost,
          -0.58,
          0.14
        );
        weaponMountLeft.rotation.set(1.82, -0.1, -0.1);
      } else {
        setArmPosture(
          leftShoulderPivot,
          leftElbowPivot,
          -1,
          -0.74,
          -0.18,
          0.38 + elbowFlareBoost,
          -0.78,
          0.14
        );
        weaponMountLeft.rotation.set(1.72, -0.12, -0.12);
      }
    } else if (meleeStyle === 0) {
      // Fencing balance arm swept dramatically back & out
      setArmPosture(
        leftShoulderPivot,
        leftElbowPivot,
        -1,
        0.36,
        -0.22,
        0.44 + elbowFlareBoost,
        -0.52,
        0.08
      );
    } else if (meleeStyle === 3) {
      // Commanding leader pointing / beckoning forward!
      setArmPosture(
        leftShoulderPivot,
        leftElbowPivot,
        -1,
        -1.02,
        0.14,
        0.3 + elbowFlareBoost * 0.6,
        -0.36,
        0.08
      );
    } else if (meleeStyle === 4 || meleeStyle === 1) {
      // Forward guard / grapple-ready off-hand
      setArmPosture(
        leftShoulderPivot,
        leftElbowPivot,
        -1,
        -0.82,
        0.18,
        0.34 + elbowFlareBoost,
        -0.74,
        0.16
      );
    } else {
      // Sweeping athletic counterweight arm
      setArmPosture(
        leftShoulderPivot,
        leftElbowPivot,
        -1,
        -0.46,
        -0.26,
        0.42 + elbowFlareBoost,
        -0.68,
        0.12
      );
    }
  } else {
    // 6 DISTINCT GUNSLINGER / OFFICER / STALKER PISTOL POSES (athletic open silhouettes!)
    if (pistolStyle === 0) {
      // Officer command hold (pistol angled dramatically at ready, open shoulder)
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        -1.04,
        0.16,
        0.34 + elbowFlareBoost,
        -0.72,
        0.14
      );
      weaponMountRight.rotation.set(1.44, -0.06, 0.06);
    } else if (pistolStyle === 1) {
      // Sighted duelist pistol extension (clean straight arm sightline!)
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        -1.28,
        -0.08,
        0.24 + elbowFlareBoost * 0.5,
        -0.26,
        0.08
      );
      weaponMountRight.rotation.set(1.46, -0.06, -0.02);
    } else if (pistolStyle === 2) {
      // Gunslinger wide-spread action aim
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        -1.12,
        0.18,
        0.38 + elbowFlareBoost,
        -0.44,
        0.1
      );
      weaponMountRight.rotation.set(1.45, 0.04, 0.06);
    } else if (pistolStyle === 3) {
      // Kinetic quick-draw sprint-lean
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        -0.76,
        -0.06,
        0.34 + elbowFlareBoost,
        -0.74,
        0.14
      );
      weaponMountRight.rotation.set(1.46, -0.04, 0.04);
    } else if (pistolStyle === 4) {
      // Hip-cocked underhive swagger (pistol held loose & proud out from hip)
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        -0.48,
        0.22,
        0.36 + elbowFlareBoost,
        -0.88,
        0.14
      );
      weaponMountRight.rotation.set(1.42, 0.06, 0.08);
    } else {
      // CQB stalker point-shoot (tactical forward punch, elbows clear)
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        -1.02,
        -0.14,
        0.28 + elbowFlareBoost,
        -0.66,
        0.16
      );
      weaponMountRight.rotation.set(1.48, -0.08, -0.04);
    }

    // Dynamic off-hand pistol / command / balance poses (always clear of ribcage!)
    if (holdingOffhand) {
      if (pistolStyle === 2) {
        // Akimbo twin-gunslinger spread!
        setArmPosture(
          leftShoulderPivot,
          leftElbowPivot,
          -1,
          -1.14,
          -0.2,
          0.4 + elbowFlareBoost,
          -0.42,
          0.1
        );
        weaponMountLeft.rotation.set(1.46, -0.06, -0.06);
      } else if (pistolStyle === 3 || pistolStyle === 4) {
        // Swept counterweight secondary weapon
        setArmPosture(
          leftShoulderPivot,
          leftElbowPivot,
          -1,
          -0.62,
          -0.22,
          0.36 + elbowFlareBoost,
          -0.74,
          0.12
        );
        weaponMountLeft.rotation.set(1.46, -0.08, -0.08);
      } else {
        // Coordinated dual-threat ready
        setArmPosture(
          leftShoulderPivot,
          leftElbowPivot,
          -1,
          -0.98,
          0.12,
          0.32 + elbowFlareBoost,
          -0.58,
          0.14
        );
        weaponMountLeft.rotation.set(1.48, 0.06, -0.06);
      }
    } else if (pistolStyle === 0 || isLeader) {
      // Authoritative officer pointing forward!
      setArmPosture(
        leftShoulderPivot,
        leftElbowPivot,
        -1,
        -1.04,
        0.12,
        0.28 + elbowFlareBoost * 0.6,
        -0.32,
        0.06
      );
    } else if (pistolStyle === 1) {
      // Duelist rear-swept counterweight arm (elbow clearly out from waist)
      setArmPosture(
        leftShoulderPivot,
        leftElbowPivot,
        -1,
        0.26,
        -0.18,
        0.34 + elbowFlareBoost,
        -0.64,
        0.1
      );
    } else if (pistolStyle === 3) {
      // Sprint balance arm trailing dynamically
      setArmPosture(
        leftShoulderPivot,
        leftElbowPivot,
        -1,
        0.42,
        -0.2,
        0.38 + elbowFlareBoost,
        -0.56,
        0.08
      );
    } else if (pistolStyle === 4) {
      // Swagger open-elbow hip/belt rest (clearly flared elbow!)
      setArmPosture(
        leftShoulderPivot,
        leftElbowPivot,
        -1,
        0.16,
        0.12,
        0.38 + elbowFlareBoost,
        -0.92,
        0.26
      );
    } else {
      // Ready close-quarters guard off-hand
      setArmPosture(
        leftShoulderPivot,
        leftElbowPivot,
        -1,
        -0.74,
        0.2,
        0.3 + elbowFlareBoost,
        -0.76,
        0.18
      );
    }
  }

  // Orient right & left gripping wrists naturally so sculpted 5-digit gauntlets wrap firmly around weapon grips/hilts!
  if (isMelee || isPolearm) {
    rightWristPivot.rotation.set(-0.18, -0.14, 0.12);
    if (!twoHanded) {
      leftWristPivot.rotation.set(holdingOffhand ? -0.18 : 0.10, holdingOffhand ? 0.14 : 0.08, holdingOffhand ? -0.12 : -0.10);
    }
  } else if (twoHanded) {
    // Right trigger hand angled cleanly onto rifle pistol grip (left support wrist already oriented by IK)
    rightWristPivot.rotation.set(-0.24, -0.22, 0.14);
  } else {
    // Pistol grip right hand + optional offhand weapon / shield grip
    rightWristPivot.rotation.set(-0.22, -0.16, 0.10);
    if (hasShield) {
      leftWristPivot.rotation.set(0.12, 0.28, -0.18);
    } else if (holdingOffhand) {
      leftWristPivot.rotation.set(-0.22, 0.16, -0.10);
    } else {
      leftWristPivot.rotation.set(0.12, 0.10, -0.08);
    }
  }

  if (rig.machine) {
    // Square, splayed mechanical stance: the hull stays level and the legs bend evenly
    const bend = 0.26;
    leftHipPivot.rotation.set(-bend, 0, -0.17);
    rightHipPivot.rotation.set(-bend, 0, 0.17);
    leftKneePivot.rotation.set(bend * 2, 0, 0);
    rightKneePivot.rotation.set(bend * 2, 0, 0);
    leftAnklePivot.rotation.set(-bend, 0, 0.17);
    rightAnklePivot.rotation.set(-bend, 0, -0.17);
    hipsGroup.position.y = 0.02 + (thighL + shinL) * Math.cos(bend) * Math.cos(0.17) + bootH;
    hipsGroup.rotation.y = 0;
    // Tool arms held low, wide and forward, one leading so the pose is not a mirror image
    const lead = poseSeed % 2 === 0 ? 0.22 : -0.22;
    spineGroup.rotation.set(baseHunch, lead * 0.5, 0);
    headPivot.rotation.set(0, lead * 0.4, 0);
    setArmPosture(rightShoulderPivot, rightElbowPivot, 1, -0.3 - lead, 0, 0.36, -0.85 - lead * 0.6, 0);
    setArmPosture(leftShoulderPivot, leftElbowPivot, -1, -0.3 + lead, 0, 0.36, -0.85 + lead * 0.6, 0);
    rightWristPivot.rotation.set(0.12, 0, 0);
    leftWristPivot.rotation.set(0.12, 0, 0);
  }

  // Snapshot Idle combat-ready pose angles + base weapon quaternions
  const standingWalkHipsY = Math.max(hipsGroup.position.y, 0.02 + thighL * 0.96 + shinL * 0.94 + bootH - 0.035);
  const idleSnap = {
    hipYaw: hipsGroup.rotation.y,
    spinePitch: spineGroup.rotation.x,
    spineYaw: spineGroup.rotation.y,
    spineRoll: spineGroup.rotation.z,
    headYaw: headPivot.rotation.y,
    headPitch: headPivot.rotation.x,
    headRoll: headPivot.rotation.z,
    lShoulderX: leftShoulderPivot.rotation.x,
    lShoulderY: leftShoulderPivot.rotation.y,
    lShoulderZ: leftShoulderPivot.rotation.z,
    lElbowX: leftElbowPivot.rotation.x,
    lElbowZ: leftElbowPivot.rotation.z,
    lWristX: leftWristPivot.rotation.x,
    lWristY: leftWristPivot.rotation.y,
    lWristZ: leftWristPivot.rotation.z,
    rShoulderX: rightShoulderPivot.rotation.x,
    rShoulderY: rightShoulderPivot.rotation.y,
    rShoulderZ: rightShoulderPivot.rotation.z,
    rElbowX: rightElbowPivot.rotation.x,
    rElbowZ: rightElbowPivot.rotation.z,
    rWristX: rightWristPivot.rotation.x,
    rWristY: rightWristPivot.rotation.y,
    rWristZ: rightWristPivot.rotation.z,
    wMountRX: weaponMountRight.rotation.x,
    wMountRY: weaponMountRight.rotation.y,
    wMountRZ: weaponMountRight.rotation.z,
    wMountLX: weaponMountLeft.rotation.x,
    wMountLY: weaponMountLeft.rotation.y,
    wMountLZ: weaponMountLeft.rotation.z,
    baseWMountRQ: weaponMountRight.quaternion.clone(),
    baseWMountLQ: weaponMountLeft.quaternion.clone(),
  };

  // Pre-solve exact mathematically straight-forward (+Z, level downrange) Aim & Shoot pose for every ranged/heavy fighter!
  // Keeps dynamic varied tabletop carry in Idle while locking barrels DEAD STRAIGHT FORWARD when Aiming or Firing!
  let aimJoints: NonNullable<MiniaturePoseRig['baseJoints']>['aimJoints'] = undefined;
  if (!isMelee && !isPolearm && !rig.machine) {
    // 1. Blade hips & torso cleanly into marksman / heavy-brace / sighted-pistol firing stance
    if (isHeavy) {
      hipsGroup.rotation.y = 0.22;
      spineGroup.rotation.set(baseHunch - 0.04, 0.20, -0.02);
      headPivot.rotation.set(0.05, -0.36, 0.02);
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        -0.30,
        -0.24,
        0.30 + elbowFlareBoost * 0.4,
        -1.18,
        0.18
      );
      rightWristPivot.rotation.set(-0.22, -0.20, 0.12);
    } else if (twoHanded) {
      // Classic bladed rifle marksman stance: left shoulder forward, right stock pocketed, cheek canted onto sights!
      hipsGroup.rotation.y = 0.30;
      spineGroup.rotation.set(baseHunch + 0.10, 0.30, 0.04);
      headPivot.rotation.set(0.08, -0.52, -0.07);
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        -0.72,
        -0.30,
        0.34 + elbowFlareBoost * 0.5,
        -1.26,
        0.22
      );
      rightWristPivot.rotation.set(-0.26, -0.22, 0.14);
    } else {
      // Sighted 1H pistol / shield-pistol forward extension down sightline
      hipsGroup.rotation.y = 0.22;
      spineGroup.rotation.set(baseHunch + 0.05, 0.24, 0.02);
      headPivot.rotation.set(0.03, -0.40, -0.03);
      setArmPosture(
        rightShoulderPivot,
        rightElbowPivot,
        1,
        -1.36,
        -0.06,
        0.18 + elbowFlareBoost * 0.3,
        -0.20,
        0.06
      );
      rightWristPivot.rotation.set(-0.20, -0.14, 0.08);
      if (holdingOffhand && !hasShield) {
        setArmPosture(
          leftShoulderPivot,
          leftElbowPivot,
          -1,
          -1.32,
          0.06,
          0.18 + elbowFlareBoost * 0.3,
          -0.24,
          0.06
        );
        leftWristPivot.rotation.set(-0.20, 0.14, -0.08);
      } else if (hasShield) {
        setArmPosture(
          leftShoulderPivot,
          leftElbowPivot,
          -1,
          -1.26,
          0.52,
          0.26 + elbowFlareBoost * 0.4,
          -0.84,
          0.18
        );
      }
    }

    // 2. Mathematically align weaponMountRight so barrel (+Z) points DEAD STRAIGHT FORWARD (+Z, 0° yaw, 0° pitch) in bodyPivot space!
    const targetForwardQuat = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(0, 0, isHeavy ? 0.0 : twoHanded ? 0.04 : 0.02)
    );
    alignWeaponMountForward(rig.bodyPivot, weaponMountRight, targetForwardQuat);

    // 3. For two-handed rifles & heavy weapons, lock left gripping hand onto the aimed foregrip WITHOUT drifting barrel off +Z!
    if (twoHanded) {
      solveLeftArmToForegrip(
        rig,
        weaponMountRight,
        getTwoHandedForegripLocal(primary),
        isHeavy ? new THREE.Vector3(-1.18, -0.45, -0.22) : new THREE.Vector3(-1.08, -0.76, -0.16),
        { bodyPivot: rig.bodyPivot, targetQuat: targetForwardQuat }
      );
    }

    // 4. For akimbo dual pistols, align the off-hand pistol dead straight forward (+Z) too!
    let aimWMountLQ: THREE.Quaternion | undefined = undefined;
    if (!twoHanded && holdingOffhand && !hasShield) {
      const targetLeftQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -0.02));
      alignWeaponMountForward(rig.bodyPivot, weaponMountLeft, targetLeftQuat);
      aimWMountLQ = weaponMountLeft.quaternion.clone();
    }

    aimJoints = {
      hipYaw: hipsGroup.rotation.y,
      spinePitch: spineGroup.rotation.x,
      spineYaw: spineGroup.rotation.y,
      spineRoll: spineGroup.rotation.z,
      headYaw: headPivot.rotation.y,
      headPitch: headPivot.rotation.x,
      headRoll: headPivot.rotation.z,
      lShoulderX: leftShoulderPivot.rotation.x,
      lShoulderY: leftShoulderPivot.rotation.y,
      lShoulderZ: leftShoulderPivot.rotation.z,
      lElbowX: leftElbowPivot.rotation.x,
      lElbowZ: leftElbowPivot.rotation.z,
      lWristX: leftWristPivot.rotation.x,
      lWristY: leftWristPivot.rotation.y,
      lWristZ: leftWristPivot.rotation.z,
      rShoulderX: rightShoulderPivot.rotation.x,
      rShoulderY: rightShoulderPivot.rotation.y,
      rShoulderZ: rightShoulderPivot.rotation.z,
      rElbowX: rightElbowPivot.rotation.x,
      rElbowZ: rightElbowPivot.rotation.z,
      rWristX: rightWristPivot.rotation.x,
      rWristY: rightWristPivot.rotation.y,
      rWristZ: rightWristPivot.rotation.z,
      wMountRQ: weaponMountRight.quaternion.clone(),
      wMountLQ: aimWMountLQ,
    };

    // 5. Restore Idle combat-ready pose so fighters stand in varied dynamic tabletop carries until Aiming/Firing!
    hipsGroup.rotation.y = idleSnap.hipYaw;
    spineGroup.rotation.set(idleSnap.spinePitch, idleSnap.spineYaw, idleSnap.spineRoll);
    headPivot.rotation.set(idleSnap.headPitch, idleSnap.headYaw, idleSnap.headRoll);
    leftShoulderPivot.rotation.set(idleSnap.lShoulderX, idleSnap.lShoulderY, idleSnap.lShoulderZ);
    leftElbowPivot.rotation.set(idleSnap.lElbowX, 0, idleSnap.lElbowZ);
    leftWristPivot.rotation.set(idleSnap.lWristX, idleSnap.lWristY, idleSnap.lWristZ);
    rightShoulderPivot.rotation.set(idleSnap.rShoulderX, idleSnap.rShoulderY, idleSnap.rShoulderZ);
    rightElbowPivot.rotation.set(idleSnap.rElbowX, 0, idleSnap.rElbowZ);
    rightWristPivot.rotation.set(idleSnap.rWristX, idleSnap.rWristY, idleSnap.rWristZ);
    weaponMountRight.quaternion.copy(idleSnap.baseWMountRQ);
    weaponMountLeft.quaternion.copy(idleSnap.baseWMountLQ);
  }

  // Snapshot full 3-axis posed joint angles (including wrists & pre-solved straight-forward aimJoints!)
  rig.baseJoints = {
    hipsY: hipsGroup.position.y,
    walkHipsY: standingWalkHipsY,
    hipYaw: idleSnap.hipYaw,
    lHipX: leftHipPivot.rotation.x,
    lHipZ: leftHipPivot.rotation.z,
    lKneeX: leftKneePivot.rotation.x,
    lAnkleX: leftAnklePivot.rotation.x,
    lAnkleZ: leftAnklePivot.rotation.z,
    rHipX: rightHipPivot.rotation.x,
    rHipZ: rightHipPivot.rotation.z,
    rKneeX: rightKneePivot.rotation.x,
    rAnkleX: rightAnklePivot.rotation.x,
    rAnkleZ: rightAnklePivot.rotation.z,
    lShoulderX: idleSnap.lShoulderX,
    lShoulderY: idleSnap.lShoulderY,
    lShoulderZ: idleSnap.lShoulderZ,
    lElbowX: idleSnap.lElbowX,
    lElbowZ: idleSnap.lElbowZ,
    lWristX: idleSnap.lWristX,
    lWristY: idleSnap.lWristY,
    lWristZ: idleSnap.lWristZ,
    rShoulderX: idleSnap.rShoulderX,
    rShoulderY: idleSnap.rShoulderY,
    rShoulderZ: idleSnap.rShoulderZ,
    rElbowX: idleSnap.rElbowX,
    rElbowZ: idleSnap.rElbowZ,
    rWristX: idleSnap.rWristX,
    rWristY: idleSnap.rWristY,
    rWristZ: idleSnap.rWristZ,
    spinePitch: idleSnap.spinePitch,
    spineYaw: idleSnap.spineYaw,
    spineRoll: idleSnap.spineRoll,
    headYaw: idleSnap.headYaw,
    headPitch: idleSnap.headPitch,
    headRoll: idleSnap.headRoll,
    wMountRX: idleSnap.wMountRX,
    wMountRY: idleSnap.wMountRY,
    wMountRZ: idleSnap.wMountRZ,
    wMountLX: idleSnap.wMountLX,
    wMountLY: idleSnap.wMountLY,
    wMountLZ: idleSnap.wMountLZ,
    baseWMountRQ: idleSnap.baseWMountRQ,
    baseWMountLQ: idleSnap.baseWMountLQ,
    aimJoints,
    isTwoHanded: twoHanded,
    isHeavy,
    isPolearm,
    isMelee,
    hasShield,
    holdingOffhand,
    hasTacticalStep,
    stepScaleY,
  };
}

// Zero-allocation scratch quaternion/euler helpers for smooth Idle <-> Straight-Forward Aim slerping
const _animQuatTarget = new THREE.Quaternion();
const _animQuatDelta = new THREE.Quaternion();
const _animEulerDelta = new THREE.Euler();
const _sprintLegOut = { hipX: 0, kneeX: 0, ankleX: 0 };

/**
 * Evaluates a C1-continuous 4-phase biomechanical running leg cycle (zero allocations):
 *   0.00..0.28: Toe-off -> High-knee recovery drive (deep knee fold clearing deck)
 *   0.28..0.46: High-knee peak -> Reach & crisp heel-strike (knee opens, toes dorsiflex)
 *   0.46..0.66: Heel-strike -> Mid-stance weight absorption (knee flexes to cushion CoM)
 *   0.66..1.00: Mid-stance -> Rearward drive & powerful plantarflexed toe-off
 */
function evalSprintLeg(phaseRad: number, hipScale: number, kneeScale: number) {
  const TWO_PI = Math.PI * 2;
  const u = (((phaseRad % TWO_PI) + TWO_PI) % TWO_PI) / TWO_PI;
  const hipRear = 0.54 * hipScale;
  const hipHigh = -0.84 * hipScale;
  const hipStrike = -0.54 * hipScale;
  const hipMidStance = 0.08 * hipScale;
  const kneeToeOff = 0.42 * kneeScale;
  const kneeTuck = 1.24 * kneeScale;
  const kneeStrike = 0.20;
  const kneeAbsorb = 0.40;

  if (u < 0.28) {
    const t = u / 0.28;
    const s = 0.5 - 0.5 * Math.cos(Math.PI * t);
    _sprintLegOut.hipX = THREE.MathUtils.lerp(hipRear, hipHigh, s);
    _sprintLegOut.kneeX = THREE.MathUtils.lerp(kneeToeOff, kneeTuck, s);
    _sprintLegOut.ankleX = THREE.MathUtils.lerp(0.42, -0.22, s);
  } else if (u < 0.46) {
    const t = (u - 0.28) / 0.18;
    const s = 0.5 - 0.5 * Math.cos(Math.PI * t);
    // Brief peak lift before extending forward to heel-strike
    const peakLift = -0.06 * hipScale * Math.sin(Math.PI * t);
    _sprintLegOut.hipX = THREE.MathUtils.lerp(hipHigh, hipStrike, s) + peakLift;
    _sprintLegOut.kneeX = THREE.MathUtils.lerp(kneeTuck, kneeStrike, s);
    _sprintLegOut.ankleX = THREE.MathUtils.lerp(-0.22, -0.26, s);
  } else if (u < 0.66) {
    const t = (u - 0.46) / 0.20;
    const s = 0.5 - 0.5 * Math.cos(Math.PI * t);
    // Impact cushioning peak right at mid-stance absorption
    const absorbBump = 0.08 * Math.sin(Math.PI * t);
    _sprintLegOut.hipX = THREE.MathUtils.lerp(hipStrike, hipMidStance, s);
    _sprintLegOut.kneeX = THREE.MathUtils.lerp(kneeStrike, kneeAbsorb, s) + absorbBump;
    _sprintLegOut.ankleX = THREE.MathUtils.lerp(-0.26, -0.10, s);
  } else {
    const t = (u - 0.66) / 0.34;
    const s = 0.5 - 0.5 * Math.cos(Math.PI * t);
    // Knee extends firmly through push-off then begins tucking right before toe-off
    const pushExtend = -0.18 * Math.sin(Math.PI * t);
    _sprintLegOut.hipX = THREE.MathUtils.lerp(hipMidStance, hipRear, s);
    _sprintLegOut.kneeX = Math.max(0.14, THREE.MathUtils.lerp(kneeAbsorb, kneeToeOff, s) + pushExtend);
    _sprintLegOut.ankleX = THREE.MathUtils.lerp(-0.10, 0.42, s);
  }
}

export function animateMiniatureRig(
  handle: MiniatureHandle,
  elapsed: number,
  delta: number,
  isMoving: boolean,
  isStanding: boolean,
  lookYawOffset: number,
  motion?: MiniatureMotionInput
) {
  const rig = handle.poseRig;
  const base = rig?.baseJoints;

  // Advance active combat choreography state machine (shared by humanoid & non-humanoid rigs)
  const act = handle.combatAction;
  let actKind: CombatActionKind = act.kind;
  let actU = 0;
  if (actKind !== 'none') {
    act.elapsed += delta;
    if (act.duration > 0.001) {
      actU = Math.min(1, act.elapsed / act.duration);
    }
    if (act.elapsed >= act.duration && actKind !== 'ooa_collapse') {
      act.kind = 'none';
      act.elapsed = 0;
      actKind = 'none';
      actU = 0;
    }
  }

  if (!rig || !base) {
    if (handle.customRig) {
      animateCustomRig(
        handle.customRig,
        elapsed,
        delta,
        isMoving,
        isStanding,
        handle.bobPhase,
        actKind,
        actU,
        handle.lastCondition
      );
    }
    return;
  }

  const blend = 1 - Math.exp(-11 * delta);

  // Smoothly damp sights-up combat Aim / Overwatch blend weight
  const wantAim =
    Boolean(motion?.isAimed) &&
    isStanding &&
    !isMoving &&
    actKind !== 'ooa_collapse' &&
    actKind !== 'knockdown' &&
    actKind !== 'flinch' &&
    actKind !== 'jam_clear';
  const targetAim = wantAim ? 1.0 : 0.0;
  handle.aimWeight += (targetAim - handle.aimWeight) * (1 - Math.exp(-8.5 * delta));
  const aimW = handle.aimWeight;

  // --- COMPUTE LAYERED COMBAT CHOREOGRAPHY OFFSETS (ZERO ALLOCATION) ---
  let hipYawOff = 0;
  let hipsYOff = 0;
  let spinePitchOff = 0;
  let spineYawOff = 0;
  let spineRollOff = 0;
  let headPitchOff = 0;
  let headYawOff = 0;
  let rShX = 0;
  let rShY = 0;
  let rShZ = 0;
  let rElbX = 0;
  let lShX = 0;
  let lShY = 0;
  let lShZ = 0;
  let lElbX = 0;
  let wRX = 0;
  let wRY = 0;
  let wRZ = 0;
  let wLX = 0;
  let clothShock = 0;
  let clothSwirl = 0;

  // Compute unified straight-forward Aim/Shoot blend (locks rifles/heavy/pistols dead straight down +Z during Aim AND Shoot!)
  let shootAimEnv = 0;
  const isShooting = actKind === 'shoot_rifle' || actKind === 'shoot_heavy' || actKind === 'shoot_pistol' || actKind === 'shoot_flamer';
  if (isShooting) {
    // Weapon up during the lead-in, held through the burst, lowered over the last quarter second
    shootAimEnv =
      THREE.MathUtils.smoothstep(act.elapsed, 0, Math.max(0.05, act.lead * 0.7)) *
      (1 - THREE.MathUtils.smoothstep(act.elapsed, Math.max(act.lead, act.duration - 0.24), act.duration));
  }
  const settle = Math.exp(-(actKind === 'shoot_heavy' ? 8.5 : 12) * delta);
  act.recoilRight *= settle;
  act.recoilLeft *= settle;
  const aimData = base.aimJoints;
  const aimBlend = aimData ? Math.min(1, Math.max(aimW, shootAimEnv)) : 0;

  // 1. Tactical Sights-Up Aim / Overwatch Pose Layer (exact straight-forward aimJoints + subtle stance brace & breath)
  if (aimW > 0.005) {
    const aimBreath = Math.sin(elapsed * 1.45 + handle.bobPhase) * 0.008 * aimW;
    hipsYOff += -0.028 * aimW;
    if (aimData) {
      spinePitchOff += aimBreath;
    } else if (base.hasShield) {
      // Brace shield tighter forward into combat guard
      lShX += -0.26 * aimW;
      spinePitchOff += 0.11 * aimW;
    }
  }

  // 2. Exaggerated Dramatic 4-Phase Combat Choreography (Straight-Forward Aim Lock + Punchy Recoil & Follow-Through!)
  if (isShooting) spinePitchOff += -THREE.MathUtils.clamp(act.pitch, -0.55, 0.55) * shootAimEnv;
  if (actKind === 'shoot_rifle') {
    const kick = act.recoilRight;
    // Lean into the stock, then let each round push the shoulder back and the barrel up
    hipsYOff += -0.03 * shootAimEnv - 0.014 * kick;
    spinePitchOff += 0.06 * shootAimEnv - 0.13 * kick;
    spineYawOff += -0.07 * kick;
    rShX += -0.13 * kick;
    lShX += -0.13 * kick;
    wRX += -0.17 * kick;
    headPitchOff += 0.05 * kick;
    clothShock = Math.max(clothShock, 0.9 * kick + 0.24 * shootAimEnv);
  } else if (actKind === 'shoot_heavy') {
    const kick = act.recoilRight;
    const rattle = Math.sin(act.elapsed * 71) * Math.min(1, kick);
    hipsYOff += -0.06 * shootAimEnv - 0.018 * kick;
    spinePitchOff += 0.05 * shootAimEnv - 0.12 * kick;
    spineRollOff += 0.035 * rattle;
    spineYawOff += -0.05 * kick;
    rShX += -0.11 * kick;
    lShX += -0.11 * kick;
    wRX += -0.13 * kick;
    headPitchOff += 0.05 * kick;
    clothShock = Math.max(clothShock, 1.2 * kick + 0.3 * shootAimEnv);
  } else if (actKind === 'shoot_pistol') {
    const kick = act.recoilRight;
    const altKick = act.recoilLeft;
    hipsYOff += -0.022 * shootAimEnv;
    spinePitchOff += -0.09 * (kick + altKick * 0.8);
    spineYawOff += -0.13 * kick + 0.13 * altKick;
    rShX += -0.36 * kick;
    rElbX += -0.24 * kick;
    wRX += -0.32 * kick;
    lShX += -0.34 * altKick;
    lElbX += -0.22 * altKick;
    wLX += -0.3 * altKick;
    clothShock = Math.max(clothShock, 0.8 * (kick + altKick * 0.65));
  } else if (actKind === 'shoot_flamer') {
    const env = shootAimEnv;
    const sweep = Math.sin((act.elapsed - act.lead) * 7) * 0.13 * env;
    hipsYOff += -0.036 * env;
    spinePitchOff += -0.05 * Math.abs(sweep);
    spineYawOff += sweep;
    hipYawOff += sweep * 0.42;
    clothShock = Math.max(clothShock, 1.15 * env);
    clothSwirl += sweep * 2.1;
  } else if (actKind === 'throw_grenade') {
    if (actU < 0.36) {
      const w = THREE.MathUtils.smoothstep(actU, 0, 0.36);
      spinePitchOff += -0.26 * w;
      spineYawOff += -0.58 * w;
      lShX += -1.52 * w;
      lShZ += -0.34 * w;
      lElbX += -0.68 * w;
      clothSwirl -= 1.15 * w;
    } else {
      const f = THREE.MathUtils.smoothstep(actU, 0.36, 0.62);
      const rec = 1 - THREE.MathUtils.smoothstep(actU, 0.64, 1.0);
      const whip = f * rec;
      spinePitchOff += 0.36 * whip;
      spineYawOff += 0.62 * whip;
      lShX += (-1.52 * (1 - f) + 0.72 * f) * rec;
      lShZ += -0.34 * (1 - f) * rec;
      lElbX += 0.58 * whip;
      clothShock = Math.max(clothShock, 1.25 * whip);
      clothSwirl += 1.65 * whip;
    }
  } else if (actKind === 'melee_slash') {
    // BOLD 4-phase tabletop slash: deep coiled anticipation -> explosive hip-to-wrist whip -> overshoot beat -> spring settle
    if (actU < 0.25) {
      const w = THREE.MathUtils.smoothstep(actU, 0, 0.25);
      hipsYOff += 0.02 * w;
      hipYawOff += -0.38 * w;
      spineYawOff += -0.74 * w;
      spinePitchOff += -0.22 * w;
      spineRollOff += -0.11 * w;
      rShX += -1.16 * w;
      rShY += 0.52 * w;
      rShZ += 0.52 * w;
      rElbX += -0.56 * w;
      if (!base.isTwoHanded && !base.hasShield) {
        lShX += 0.28 * w;
        lShZ += -0.26 * w;
      }
      clothSwirl -= 1.45 * w;
    } else if (actU < 0.48) {
      const sRaw = THREE.MathUtils.smoothstep(actU, 0.25, 0.48);
      const s = Math.pow(sRaw, 0.66); // explosive hip-leads-blade whip acceleration
      hipsYOff += THREE.MathUtils.lerp(0.02, -0.056, s);
      hipYawOff += THREE.MathUtils.lerp(-0.38, 0.52, Math.min(1, s * 1.14));
      spineYawOff += THREE.MathUtils.lerp(-0.74, 0.86, s);
      spinePitchOff += THREE.MathUtils.lerp(-0.22, 0.38, s);
      spineRollOff += THREE.MathUtils.lerp(-0.11, 0.24, s);
      rShX += THREE.MathUtils.lerp(-1.16, 0.78, s);
      rShY += THREE.MathUtils.lerp(0.52, -0.84, s);
      rShZ += THREE.MathUtils.lerp(0.52, -0.22, s);
      rElbX += THREE.MathUtils.lerp(-0.56, 0.62, s);
      wRX += 0.76 * s;
      if (act.dualWield) {
        lShX += -0.76 * s;
        lShY += 0.46 * s;
        lShZ += -0.28 * s;
      } else if (!base.isTwoHanded && !base.hasShield) {
        lShX += THREE.MathUtils.lerp(0.28, -0.42, s);
        lShZ += THREE.MathUtils.lerp(-0.26, -0.34, s);
      }
      clothShock = Math.max(clothShock, 1.55 * (0.35 + 0.65 * Math.sin(sRaw * Math.PI)));
      clothSwirl += 2.2 * s;
    } else if (actU < 0.64) {
      const beat = (actU - 0.48) / 0.16;
      const micro = Math.sin(beat * Math.PI) * 0.068;
      hipsYOff += -0.056 - micro * 0.32;
      hipYawOff += 0.52 + micro;
      spineYawOff += 0.86 + micro * 1.3;
      spinePitchOff += 0.38 + micro * 0.9;
      spineRollOff += 0.24;
      rShX += 0.78 + micro;
      rShY += -0.84;
      rShZ += -0.22;
      rElbX += 0.62;
      wRX += 0.76;
      clothShock = Math.max(clothShock, 0.75 * (1 - beat));
      clothSwirl += 1.45 * (1 - beat * 0.4);
    } else {
      const uRec = (actU - 0.64) / 0.36;
      const rec = (1 - THREE.MathUtils.smoothstep(uRec, 0, 1)) * (1 + Math.sin(uRec * Math.PI) * 0.09);
      hipsYOff += -0.056 * rec;
      hipYawOff += 0.52 * rec;
      spineYawOff += 0.86 * rec;
      spinePitchOff += 0.38 * rec;
      spineRollOff += 0.24 * rec;
      rShX += 0.78 * rec;
      rShY += -0.84 * rec;
      rShZ += -0.22 * rec;
      rElbX += 0.62 * rec;
      wRX += 0.76 * rec;
    }
  } else if (actKind === 'melee_heavy') {
    // BRUTAL towering overhead 2H cleave / ground-shaking smash (both shoulders welded for 2H grip!)
    if (actU < 0.32) {
      const w = THREE.MathUtils.smoothstep(actU, 0, 0.32);
      hipsYOff += 0.042 * w;
      hipYawOff += -0.28 * w;
      spinePitchOff += -0.40 * w;
      spineYawOff += -0.46 * w;
      rShX += -1.28 * w;
      lShX += base.isTwoHanded ? -1.28 * w : -0.62 * w;
      clothSwirl -= 1.25 * w;
    } else if (actU < 0.54) {
      const s = Math.pow(THREE.MathUtils.smoothstep(actU, 0.32, 0.54), 0.62);
      hipsYOff += THREE.MathUtils.lerp(0.042, -0.095, s);
      hipYawOff += THREE.MathUtils.lerp(-0.28, 0.36, s);
      spinePitchOff += THREE.MathUtils.lerp(-0.40, 0.56, s);
      spineYawOff += THREE.MathUtils.lerp(-0.46, 0.52, s);
      rShX += THREE.MathUtils.lerp(-1.28, 0.92, s);
      lShX += base.isTwoHanded ? THREE.MathUtils.lerp(-1.28, 0.92, s) : 0.36 * s;
      wRX += 0.70 * s;
      clothShock = Math.max(clothShock, 1.85 * s);
      clothSwirl += 1.95 * s;
    } else if (actU < 0.69) {
      const beat = (actU - 0.54) / 0.15;
      const thud = Math.sin(beat * Math.PI) * 0.024;
      hipsYOff += -0.095 - thud;
      hipYawOff += 0.36;
      spinePitchOff += 0.56 + thud * 2.5;
      spineYawOff += 0.52;
      rShX += 0.92;
      lShX += base.isTwoHanded ? 0.92 : 0.36;
      wRX += 0.70;
      clothShock = Math.max(clothShock, 0.98 * (1 - beat));
    } else {
      const rec = 1 - THREE.MathUtils.smoothstep(actU, 0.69, 1.0);
      hipsYOff += -0.095 * rec;
      hipYawOff += 0.36 * rec;
      spinePitchOff += 0.56 * rec;
      spineYawOff += 0.52 * rec;
      rShX += 0.92 * rec;
      lShX += base.isTwoHanded ? 0.92 * rec : 0.36 * rec;
      wRX += 0.70 * rec;
    }
  } else if (actKind === 'melee_thrust') {
    // Explosive 4-phase polearm / bayonet lunge-thrust
    if (actU < 0.26) {
      const w = THREE.MathUtils.smoothstep(actU, 0, 0.26);
      hipsYOff += 0.018 * w;
      hipYawOff += -0.32 * w;
      spineYawOff += -0.52 * w;
      spinePitchOff += -0.15 * w;
      rShX += 0.38 * w;
      lShX += 0.38 * w;
    } else if (actU < 0.52) {
      const s = Math.pow(THREE.MathUtils.smoothstep(actU, 0.26, 0.52), 0.66);
      hipsYOff += THREE.MathUtils.lerp(0.018, -0.068, s);
      hipYawOff += THREE.MathUtils.lerp(-0.32, 0.38, s);
      spineYawOff += THREE.MathUtils.lerp(-0.52, 0.54, s);
      spinePitchOff += THREE.MathUtils.lerp(-0.15, 0.38, s);
      rShX += THREE.MathUtils.lerp(0.38, -0.86, s);
      lShX += THREE.MathUtils.lerp(0.38, -0.86, s);
      wRX += 0.54 * s;
      clothShock = Math.max(clothShock, 1.45 * s);
    } else if (actU < 0.64) {
      hipsYOff += -0.068;
      hipYawOff += 0.38;
      spineYawOff += 0.54;
      spinePitchOff += 0.38;
      rShX += -0.86;
      lShX += -0.86;
      wRX += 0.54;
    } else {
      const rec = 1 - THREE.MathUtils.smoothstep(actU, 0.64, 1.0);
      hipsYOff += -0.068 * rec;
      hipYawOff += 0.38 * rec;
      spineYawOff += 0.54 * rec;
      spinePitchOff += 0.38 * rec;
      rShX += -0.86 * rec;
      lShX += -0.86 * rec;
      wRX += 0.54 * rec;
    }
  } else if (actKind === 'jam_clear') {
    // Crisp weapon tilt & double tap/rack fumble when ammo clicks dry/jams
    const env = Math.sin(actU * Math.PI);
    const tap = Math.sin(actU * Math.PI * 5.0) * env;
    spinePitchOff += 0.1 * env;
    headPitchOff += 0.24 * env;
    rShX += -0.14 * env;
    wRZ += 0.48 * env + 0.12 * tap;
    wRY += 0.28 * env;
    if (!base.isTwoHanded) {
      lShX += -0.38 * env + 0.12 * tap;
      lElbX += -0.35 * env;
    }
  } else if (actKind === 'flinch') {
    // Directional hit reaction along incoming impact vector in local fighter space
    const jolt = Math.sin(actU * Math.PI) * act.intensity;
    const hitBack = THREE.MathUtils.clamp(-act.localHitZ, -1, 1); // +1 when hit from front
    const hitSide = THREE.MathUtils.clamp(act.localHitX, -1, 1);
    hipsYOff += -0.03 * jolt;
    spinePitchOff += (-0.3 * hitBack - 0.1) * jolt;
    spineYawOff += hitSide * 0.34 * jolt;
    spineRollOff += -hitSide * 0.18 * jolt;
    headPitchOff += -0.22 * jolt;
    rShX += 0.2 * jolt;
    lShX += 0.22 * jolt;
    clothShock = Math.max(clothShock, 0.95 * jolt);
    clothSwirl += hitSide * 0.9 * jolt;
  } else if (actKind === 'brace_save') {
    // Shield raise or shoulder-hunch armor deflection / duck
    const b = Math.sin(actU * Math.PI);
    hipsYOff += -0.035 * b;
    spinePitchOff += 0.12 * b;
    spineYawOff += -0.16 * b;
    headPitchOff += 0.12 * b;
    if (base.hasShield) {
      lShX += -0.38 * b;
      lShY += 0.26 * b;
    } else if (!base.isTwoHanded) {
      lShX += -0.45 * b;
      lElbX += -0.4 * b;
    }
    clothShock = Math.max(clothShock, 0.35 * b);
  } else if (actKind === 'knockdown') {
    const drop = Math.sin(actU * Math.PI);
    hipsYOff += -0.06 * drop;
    spinePitchOff += -0.26 * drop;
    rShX += 0.28 * drop;
    lShX += 0.32 * drop;
    clothShock = Math.max(clothShock, 1.0 * drop);
  } else if (actKind === 'stand_up') {
    const push = Math.sin(actU * Math.PI);
    hipsYOff += -0.07 * (1 - actU);
    spinePitchOff += 0.26 * push;
    headPitchOff += -0.18 * push;
    clothShock = Math.max(clothShock, 0.45 * push);
  } else if (actKind === 'ooa_collapse') {
    // Dramatic 0.65s tabletop collapse: sharp stagger back -> buckle knees -> topple onto base
    const buckle = THREE.MathUtils.smoothstep(actU, 0.08, 0.52);
    const fall = THREE.MathUtils.smoothstep(actU, 0.28, 0.92);
    hipsYOff += -0.22 * buckle;
    spinePitchOff += -0.22 * (1 - fall) + 0.38 * fall;
    spineRollOff += 0.34 * fall;
    spineYawOff += 0.28 * fall;
    headPitchOff += 0.32 * fall;
    rShX += 0.48 * fall;
    lShX += 0.56 * fall;
    clothShock = Math.max(clothShock, 1.1 * Math.sin(actU * Math.PI));
  }

  // --- HYBRID GPU CLOTH WAVE & GRAVITY-COMPENSATED GARMENT PIVOT FLOW (ZERO-ALLOCATION) ---
  const cloth = rig.clothRig;
  if (cloth) {
    const clothScale =
      motion?.clothScale !== undefined
        ? motion.clothScale
        : handle.lodLevel === 0
        ? 1.0
        : handle.lodLevel === 1
        ? 0.52
        : 0.0;

    // Infer smooth angular yaw velocity for turn-banking flare
    const currentYaw = handle.group.rotation.y;
    let rawTurn = motion?.turnRate;
    if (rawTurn === undefined) {
      if (!cloth.yawInitialized) {
        cloth.lastYaw = currentYaw;
        cloth.yawInitialized = true;
        rawTurn = 0;
      } else {
        let dy = currentYaw - cloth.lastYaw;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        cloth.lastYaw = currentYaw;
        rawTurn = delta > 0.0005 ? dy / delta : 0;
      }
    }

    const targetStride = isMoving
      ? THREE.MathUtils.clamp(motion?.moveSpeed !== undefined ? motion.moveSpeed * 0.28 : 1.0, 0.4, 1.55)
      : 0.0;
    const targetTurn = THREE.MathUtils.clamp(rawTurn * 0.22 + clothSwirl * 0.35, -1.1, 1.1);
    const combatImpulse =
      clothShock +
      (handle.lungeTimer > 0 ? 0.55 : 0) +
      Math.min(0.4, Math.max(handle.combatAction.recoilRight, handle.combatAction.recoilLeft) * 0.6) +
      (handle.flinchTimer > 0 ? 0.5 : 0);

    const clothBlend = 1 - Math.exp(-8.5 * delta);
    cloth.smoothStride += (targetStride - cloth.smoothStride) * clothBlend;
    cloth.smoothTurn += (targetTurn - cloth.smoothTurn) * clothBlend;
    cloth.smoothKick += (combatImpulse - cloth.smoothKick) * (1 - Math.exp(-14 * delta));

    const kineticFactor = THREE.MathUtils.clamp(
      cloth.smoothStride + Math.abs(cloth.smoothTurn) * 0.85 + cloth.smoothKick,
      0,
      1.8
    );
    // Visible ambient underhive draft even at rest (~48% baseline); full dynamic billow on stride/turn/combat!
    const activeWind = (0.48 + 0.52 * Math.min(1, kineticFactor)) * clothScale;

    cloth.uniforms.uClothTime.value = elapsed;
    cloth.uniforms.uClothWind.value = isStanding ? activeWind : activeWind * 0.25;
    cloth.uniforms.uClothStride.value =
      (cloth.smoothStride + cloth.smoothKick * 0.62) * (clothScale > 0 ? 1 : 0);
    cloth.uniforms.uClothTurn.value = cloth.smoothTurn * (clothScale > 0 ? 1 : 0);

    if (clothScale > 0.01) {
      const dtSpring = Math.min(delta, 0.04);
      const sway = Math.sin(elapsed * 2.15 + handle.bobPhase);
      const gust = Math.sin(elapsed * 3.8 + handle.bobPhase * 1.6);
      const strideOsc = isMoving ? Math.sin(elapsed * 13.5 + handle.bobPhase) : 0;
      const draftScale = clothScale;

      if (cloth.capePivot) {
        // Gravity counter-compensation + lively second-order spring cape upper billow
        const gravityCompX = -rig.spineGroup.rotation.x * 0.72;
        const targetX =
          cloth.capeBaseRotX +
          gravityCompX +
          (0.055 * sway + 0.036 * gust) * draftScale +
          cloth.smoothStride * 0.34 +
          cloth.smoothKick * 0.32;
        const targetZ =
          cloth.smoothTurn * 0.26 +
          0.038 * gust * draftScale +
          strideOsc * 0.062 * cloth.smoothStride;
        const vX = ((cloth.capeVelX ?? 0) + (targetX - cloth.capePivot.rotation.x) * 34 * dtSpring) * Math.exp(-6.2 * dtSpring);
        const vZ = ((cloth.capeVelZ ?? 0) + (targetZ - cloth.capePivot.rotation.z) * 30 * dtSpring) * Math.exp(-5.8 * dtSpring);
        cloth.capeVelX = vX;
        cloth.capeVelZ = vZ;
        cloth.capePivot.rotation.x += vX * dtSpring;
        cloth.capePivot.rotation.z += vZ * dtSpring;
      }

      if (cloth.coatPivot) {
        // Legacy coat pivot support with boosted draft & stride flare
        const targetX =
          cloth.coatBaseRotX +
          (0.03 * sway + 0.018 * gust) * draftScale +
          cloth.smoothStride * 0.22 +
          cloth.smoothKick * 0.16;
        const targetZ = cloth.smoothTurn * 0.18 + strideOsc * 0.048 * cloth.smoothStride;
        cloth.coatPivot.rotation.x += (targetX - cloth.coatPivot.rotation.x) * clothBlend;
        cloth.coatPivot.rotation.z += (targetZ - cloth.coatPivot.rotation.z) * clothBlend;
      }

      if (cloth.frontTabardPivot) {
        const legKick = isMoving ? Math.abs(strideOsc) * 0.2 + 0.1 : 0;
        const targetX = cloth.frontTabardBaseRotX - legKick - 0.025 * sway * draftScale;
        const targetZ = cloth.smoothTurn * 0.15 + strideOsc * 0.055 * cloth.smoothStride;
        cloth.frontTabardPivot.rotation.x += (targetX - cloth.frontTabardPivot.rotation.x) * clothBlend;
        cloth.frontTabardPivot.rotation.z += (targetZ - cloth.frontTabardPivot.rotation.z) * clothBlend;
      }

      if (cloth.backTabardPivot) {
        const targetX =
          cloth.backTabardBaseRotX -
          cloth.smoothStride * 0.22 -
          0.028 * sway * draftScale -
          cloth.smoothKick * 0.18;
        const targetZ = -cloth.smoothTurn * 0.15;
        cloth.backTabardPivot.rotation.x += (targetX - cloth.backTabardPivot.rotation.x) * clothBlend;
        cloth.backTabardPivot.rotation.z += (targetZ - cloth.backTabardPivot.rotation.z) * clothBlend;
      }

      if (cloth.apronPivot) {
        const legKick = isMoving ? Math.abs(strideOsc) * 0.18 + 0.08 : 0;
        const targetX = -legKick - 0.022 * sway * draftScale;
        const targetZ = cloth.smoothTurn * 0.12 + strideOsc * 0.042 * cloth.smoothStride;
        cloth.apronPivot.rotation.x += (targetX - cloth.apronPivot.rotation.x) * clothBlend;
        cloth.apronPivot.rotation.z += (targetZ - cloth.apronPivot.rotation.z) * clothBlend;
      }

      if (cloth.sashPivot) {
        const targetX = -0.032 * sway * draftScale - cloth.smoothStride * 0.22;
        const targetZ = cloth.smoothTurn * 0.2 + 0.035 * gust * draftScale;
        cloth.sashPivot.rotation.x += (targetX - cloth.sashPivot.rotation.x) * clothBlend;
        cloth.sashPivot.rotation.z += (targetZ - cloth.sashPivot.rotation.z) * clothBlend;
      }

      if (cloth.ragSkirtPivot) {
        const targetX = 0.024 * sway * draftScale + cloth.smoothStride * 0.16;
        const targetZ = cloth.smoothTurn * 0.14 + strideOsc * 0.04 * cloth.smoothStride;
        cloth.ragSkirtPivot.rotation.x += (targetX - cloth.ragSkirtPivot.rotation.x) * clothBlend;
        cloth.ragSkirtPivot.rotation.z += (targetZ - cloth.ragSkirtPivot.rotation.z) * clothBlend;
      }

      if (cloth.bannerPivot) {
        const gravityCompX = -rig.spineGroup.rotation.x * 0.55;
        const targetX =
          gravityCompX +
          (0.024 * sway + 0.014 * gust) * clothScale +
          cloth.smoothStride * 0.22 +
          cloth.smoothKick * 0.18;
        const targetZ = cloth.smoothTurn * 0.15 + 0.018 * gust * clothScale;
        cloth.bannerPivot.rotation.x += (targetX - cloth.bannerPivot.rotation.x) * clothBlend;
        cloth.bannerPivot.rotation.z += (targetZ - cloth.bannerPivot.rotation.z) * clothBlend;
      }

      if (cloth.pennantPivot) {
        const targetY =
          (0.045 * sway + 0.025 * gust) * clothScale -
          cloth.smoothTurn * 0.24 -
          cloth.smoothStride * 0.22;
        const targetZ = 0.02 * gust * clothScale + cloth.smoothStride * 0.08;
        cloth.pennantPivot.rotation.y += (targetY - cloth.pennantPivot.rotation.y) * clothBlend;
        cloth.pennantPivot.rotation.z += (targetZ - cloth.pennantPivot.rotation.z) * clothBlend;
      }
    }
  }

  if (motion?.skipLimbs && actKind === 'none' && aimW < 0.02) return;

  const actionBlend = actKind !== 'none' ? 1 - Math.exp(-(isShooting ? 34 : 24) * delta) : blend;

  if (!isStanding && actKind !== 'ooa_collapse') {
    if (rig.tacticalStepGroup) rig.tacticalStepGroup.visible = false;
    const isDownedUnconscious = handle.lastCondition === 'seriously_injured';

    if (isDownedUnconscious) {
      // Unconscious / Seriously Injured: limp supine sprawl on deck (or slow desperate crawl if moving)
      const crawlPhase = elapsed * 5.2 + handle.bobPhase;
      const crawl = isMoving ? Math.sin(crawlPhase) : 0;
      const heave = Math.sin(elapsed * 1.15 + handle.bobPhase) * 0.035;

      rig.hipsGroup.position.x += (0 - rig.hipsGroup.position.x) * actionBlend;
      rig.hipsGroup.position.y += (base.hipsY - rig.legH * 0.08 + hipsYOff - rig.hipsGroup.position.y) * actionBlend;
      rig.hipsGroup.rotation.x += (0 - rig.hipsGroup.rotation.x) * actionBlend;
      rig.hipsGroup.rotation.y += (0.14 + crawl * 0.14 + hipYawOff - rig.hipsGroup.rotation.y) * actionBlend;
      rig.hipsGroup.rotation.z += (0 - rig.hipsGroup.rotation.z) * actionBlend;
      rig.leftHipPivot.rotation.x += (-0.22 + crawl * 0.24 - rig.leftHipPivot.rotation.x) * blend;
      rig.leftKneePivot.rotation.x += (0.58 + Math.max(0, -crawl) * 0.35 - rig.leftKneePivot.rotation.x) * blend;
      rig.leftAnklePivot.rotation.x += (0.35 - rig.leftAnklePivot.rotation.x) * blend;
      rig.leftAnklePivot.rotation.z += (0.18 - rig.leftAnklePivot.rotation.z) * blend;
      rig.rightHipPivot.rotation.x += (-0.12 - crawl * 0.24 - rig.rightHipPivot.rotation.x) * blend;
      rig.rightKneePivot.rotation.x += (0.34 + Math.max(0, crawl) * 0.35 - rig.rightKneePivot.rotation.x) * blend;
      rig.rightAnklePivot.rotation.x += (0.42 - rig.rightAnklePivot.rotation.x) * blend;
      rig.rightAnklePivot.rotation.z += (-0.22 - rig.rightAnklePivot.rotation.z) * blend;

      rig.spineGroup.rotation.x += (-0.08 + heave + spinePitchOff - rig.spineGroup.rotation.x) * actionBlend;
      rig.spineGroup.rotation.y += (0.12 - crawl * 0.16 + spineYawOff - rig.spineGroup.rotation.y) * actionBlend;
      rig.spineGroup.rotation.z += (0.14 + spineRollOff - rig.spineGroup.rotation.z) * actionBlend;
      // Head lolled weakly to one side
      rig.headPivot.rotation.y += (0.48 + Math.sin(elapsed * 0.8 + handle.bobPhase) * 0.06 + headYawOff - rig.headPivot.rotation.y) * actionBlend;
      rig.headPivot.rotation.x += (0.28 + heave * 0.6 + headPitchOff - rig.headPivot.rotation.x) * actionBlend;

      // Arms splayed limp out from torso (or dragging forward during a wounded crawl)
      rig.leftShoulderPivot.rotation.x += ((isMoving ? -0.75 + crawl * 0.35 : 0.26) + lShX - rig.leftShoulderPivot.rotation.x) * actionBlend;
      rig.leftShoulderPivot.rotation.y += (0.18 - rig.leftShoulderPivot.rotation.y) * actionBlend;
      rig.leftShoulderPivot.rotation.z += ((isMoving ? 0.38 : 0.72) - rig.leftShoulderPivot.rotation.z) * actionBlend;
      rig.leftElbowPivot.rotation.x += ((isMoving ? -0.88 : -0.24) - rig.leftElbowPivot.rotation.x) * actionBlend;

      rig.rightShoulderPivot.rotation.x += ((isMoving ? -0.75 - crawl * 0.35 : 0.16) + rShX - rig.rightShoulderPivot.rotation.x) * actionBlend;
      rig.rightShoulderPivot.rotation.y += (-0.18 - rig.rightShoulderPivot.rotation.y) * actionBlend;
      rig.rightShoulderPivot.rotation.z += ((isMoving ? -0.38 : -0.68) - rig.rightShoulderPivot.rotation.z) * actionBlend;
      rig.rightElbowPivot.rotation.x += ((isMoving ? -0.88 : -0.32) - rig.rightElbowPivot.rotation.x) * actionBlend;
    } else {
      // Pinned / Suppressed: braced low face-down tactical cover stance, knees flexed, elbows tucked guarding weapon & head
      const tenseBreath = Math.sin(elapsed * 3.4 + handle.bobPhase) * 0.025;
      const peekYaw = Math.sin(elapsed * 2.0 + handle.bobPhase * 1.4) * 0.28;

      rig.hipsGroup.position.x += (0 - rig.hipsGroup.position.x) * actionBlend;
      rig.hipsGroup.position.y += (base.hipsY - rig.legH * 0.14 + hipsYOff - rig.hipsGroup.position.y) * actionBlend;
      rig.hipsGroup.rotation.x += (0 - rig.hipsGroup.rotation.x) * actionBlend;
      rig.hipsGroup.rotation.y += (base.hipYaw * 0.4 + hipYawOff - rig.hipsGroup.rotation.y) * actionBlend;
      rig.hipsGroup.rotation.z += (0 - rig.hipsGroup.rotation.z) * actionBlend;
      rig.leftHipPivot.rotation.x += (-0.56 - rig.leftHipPivot.rotation.x) * blend;
      rig.leftKneePivot.rotation.x += (1.22 - rig.leftKneePivot.rotation.x) * blend;
      rig.leftAnklePivot.rotation.x += (-0.42 - rig.leftAnklePivot.rotation.x) * blend;
      rig.leftAnklePivot.rotation.z += (0.08 - rig.leftAnklePivot.rotation.z) * blend;
      rig.rightHipPivot.rotation.x += (-0.28 - rig.rightHipPivot.rotation.x) * blend;
      rig.rightKneePivot.rotation.x += (0.94 - rig.rightKneePivot.rotation.x) * blend;
      rig.rightAnklePivot.rotation.x += (-0.36 - rig.rightAnklePivot.rotation.x) * blend;
      rig.rightAnklePivot.rotation.z += (-0.08 - rig.rightAnklePivot.rotation.z) * blend;

      // Arched slightly back relative to pitched-forward body so fighter watches downrange from cover
      rig.spineGroup.rotation.x += (-0.28 + tenseBreath + spinePitchOff - rig.spineGroup.rotation.x) * actionBlend;
      rig.spineGroup.rotation.y += (base.spineYaw * 0.45 + spineYawOff - rig.spineGroup.rotation.y) * actionBlend;
      rig.spineGroup.rotation.z += (spineRollOff - rig.spineGroup.rotation.z) * actionBlend;
      rig.headPivot.rotation.y += (peekYaw + headYawOff - rig.headPivot.rotation.y) * actionBlend;
      rig.headPivot.rotation.x += (-0.34 + headPitchOff - rig.headPivot.rotation.x) * actionBlend;

      // Elbows tucked tightly in front bracing weapon / shielding head
      rig.leftShoulderPivot.rotation.x += (-0.88 + lShX - rig.leftShoulderPivot.rotation.x) * actionBlend;
      rig.leftShoulderPivot.rotation.y += (0.28 - rig.leftShoulderPivot.rotation.y) * actionBlend;
      rig.leftShoulderPivot.rotation.z += (-0.18 - rig.leftShoulderPivot.rotation.z) * actionBlend;
      rig.leftElbowPivot.rotation.x += (-1.08 - rig.leftElbowPivot.rotation.x) * actionBlend;

      rig.rightShoulderPivot.rotation.x += (-0.82 + rShX - rig.rightShoulderPivot.rotation.x) * actionBlend;
      rig.rightShoulderPivot.rotation.y += (-0.28 - rig.rightShoulderPivot.rotation.y) * actionBlend;
      rig.rightShoulderPivot.rotation.z += (0.18 - rig.rightShoulderPivot.rotation.z) * actionBlend;
      rig.rightElbowPivot.rotation.x += (-0.98 - rig.rightElbowPivot.rotation.x) * actionBlend;
    }

    if (handle.customRig) {
      animateCustomRig(
        handle.customRig,
        elapsed,
        delta,
        isMoving,
        isStanding,
        handle.bobPhase,
        actKind,
        actU,
        handle.lastCondition
      );
    }
    return;
  }

  const hasFlowingCloth =
    rig.houseId === 'delaque' ||
    rig.houseId === 'nomads' ||
    rig.houseId === 'cawdor' ||
    rig.houseId === 'corpsegrinder';

  const idleTempo = rig.idleTempo ?? 1.0;
  const headTiltAttitude = rig.headTiltAttitude ?? 0;
  const strideSpeedNorm = THREE.MathUtils.clamp(
    motion?.moveSpeed !== undefined ? motion.moveSpeed * 0.34 : 1.0,
    0.7,
    1.45
  );
  const walkFreq = 11.2 + strideSpeedNorm * 2.6;
  const walkPhase = elapsed * walkFreq + handle.bobPhase;

  let currentBreath = 0;
  let currentHeadScanYaw = 0;
  let currentSprintDiff = 0;

  if (isMoving) {
    // Biomechanical high-knee sprint cycle: authentic forward lean, counter-lifted gaze,
    // high-knee recovery fold -> crisp heel-strike -> stance absorption -> plantarflexed push-off,
    // opposing pelvic/thoracic counter-twist, CoM flight bounce, and lively arm/weapon drive!
    if (rig.tacticalStepGroup) rig.tacticalStepGroup.visible = false;
    const speedScale = Math.min(1.24, 0.84 + strideSpeedNorm * 0.30);
    // Machines trudge: short level strides on flat feet, with the arms held out rather than pumping
    const machine = Boolean(rig.machine);
    const hipScale = (machine ? 0.6 : hasFlowingCloth ? 0.82 : 1.0) * speedScale;
    const kneeScale = (machine ? 0.62 : hasFlowingCloth ? 0.86 : 1.0) * speedScale;

    evalSprintLeg(walkPhase, hipScale, kneeScale);
    const lHipTarget = _sprintLegOut.hipX;
    const lKneeTarget = _sprintLegOut.kneeX;
    const lAnkleTarget = machine ? -(lHipTarget + lKneeTarget) : _sprintLegOut.ankleX;

    evalSprintLeg(walkPhase + Math.PI, hipScale, kneeScale);
    const rHipTarget = _sprintLegOut.hipX;
    const rKneeTarget = _sprintLegOut.kneeX;
    const rAnkleTarget = machine ? -(rHipTarget + rKneeTarget) : _sprintLegOut.ankleX;

    // Phase-locked biomechanical drivers from actual stride progression uL in [0, 1)
    const TWO_PI = Math.PI * 2;
    const uL = (((walkPhase % TWO_PI) + TWO_PI) % TWO_PI) / TWO_PI;
    // strideDiff: +1 when Left leg drives forward / Right pushes back; -1 when Right drives forward
    const normDenom = Math.max(0.45, 0.68 * hipScale);
    const strideDiff = THREE.MathUtils.clamp((rHipTarget - lHipTarget) / (normDenom * 2), -1.15, 1.15);
    currentSprintDiff = strideDiff;
    // stanceSide: +1 during Left foot support (uL ~ 0.46..0.96), -1 during Right foot support
    const stanceSide = Math.sin((uL - 0.46) * TWO_PI);
    // Double-frequency CoM vertical wave: -1 at stance impact absorption (uL ~ 0.05 & 0.55), +1 at flight/launch (uL ~ 0.30 & 0.80)
    const comWave = -Math.cos((uL * 2 - 0.10) * TWO_PI);

    // Expressive athletic pelvis: lowered sprint CoM, flight bounce, lateral weight shift, forward tilt, yaw & hip drop
    const comBounce = (-0.018 + comWave * 0.044) * speedScale;
    const hipSwayX = stanceSide * 0.028 * speedScale;
    const hipPitchTarget = machine ? 0 : 0.08 + 0.032 * speedScale + comWave * 0.022;
    // Left hip is +X: advancing Left hip forward (+Z) is NEGATIVE Y yaw
    const hipYawWalk = base.hipYaw * 0.20 - strideDiff * 0.19 * speedScale + hipYawOff;
    const hipRollZ = stanceSide * 0.092 * speedScale;

    // Connected upper body: purposeful forward sprint lean + strong opposing thoracic counter-twist + shoulder counter-roll!
    const spinePitchTarget =
      base.spinePitch + (machine ? 0.03 : 0.22 + 0.075 * speedScale) - comWave * 0.032 + spinePitchOff;
    const spineYawTarget =
      base.spineYaw * 0.25 +
      strideDiff * (base.isTwoHanded ? 0.145 : 0.24) * speedScale +
      spineYawOff;
    const spineRollTarget = base.spineRoll - hipRollZ * 0.92 + spineRollOff;

    const strideBlend = 1 - Math.exp(-19 * delta);
    rig.hipsGroup.position.x += (hipSwayX - rig.hipsGroup.position.x) * strideBlend;
    rig.hipsGroup.position.y += (base.walkHipsY + comBounce + hipsYOff - rig.hipsGroup.position.y) * strideBlend;
    rig.hipsGroup.rotation.x += (hipPitchTarget - rig.hipsGroup.rotation.x) * strideBlend;
    rig.hipsGroup.rotation.y += (hipYawWalk - rig.hipsGroup.rotation.y) * strideBlend;
    rig.hipsGroup.rotation.z += (hipRollZ - rig.hipsGroup.rotation.z) * strideBlend;

    rig.leftHipPivot.rotation.x += (lHipTarget - rig.leftHipPivot.rotation.x) * strideBlend;
    rig.leftKneePivot.rotation.x += (lKneeTarget - rig.leftKneePivot.rotation.x) * strideBlend;
    rig.leftAnklePivot.rotation.x += (lAnkleTarget - rig.leftAnklePivot.rotation.x) * strideBlend;
    rig.leftAnklePivot.rotation.z += (-hipRollZ * 0.52 - rig.leftAnklePivot.rotation.z) * strideBlend;

    rig.rightHipPivot.rotation.x += (rHipTarget - rig.rightHipPivot.rotation.x) * strideBlend;
    rig.rightKneePivot.rotation.x += (rKneeTarget - rig.rightKneePivot.rotation.x) * strideBlend;
    rig.rightAnklePivot.rotation.x += (rAnkleTarget - rig.rightAnklePivot.rotation.x) * strideBlend;
    rig.rightAnklePivot.rotation.z += (-hipRollZ * 0.52 - rig.rightAnklePivot.rotation.z) * strideBlend;

    let sprintGunPitch = 0;
    let sprintGunRoll = 0;

    if (!base.isTwoHanded) {
      // Contralateral bent-elbow sprinter arm drive: Left arm swings BACK when Left leg drives FORWARD!
      const armSwingL = strideDiff;
      const armSwingR = -strideDiff;
      const lShTarget = (machine ? base.lShoulderX + armSwingL * 0.16 : -0.14 + armSwingL * 0.62 * speedScale) + lShX;
      const rShTarget = (machine ? base.rShoulderX + armSwingR * 0.16 : -0.18 + armSwingR * 0.52 * speedScale) + rShX;
      // Elbows pump tighter on forward upswing, open slightly on rear drive
      const lElbPump = (machine ? base.lElbowX : -0.88 - Math.max(0, -armSwingL) * 0.42 + Math.max(0, armSwingL) * 0.22) + lElbX;
      const rElbPump = (machine ? base.rElbowX : -0.84 - Math.max(0, -armSwingR) * 0.36 + Math.max(0, armSwingR) * 0.18) + rElbX;
      const lShYTarget = base.lShoulderY * 0.45 + Math.max(0, -armSwingL) * 0.22 + lShY;
      const rShYTarget = base.rShoulderY * 0.45 - Math.max(0, -armSwingR) * 0.22 + rShY;
      const lShZTarget = (machine ? base.lShoulderZ : Math.max(0.08, base.lShoulderZ * 0.65)) + lShZ;
      const rShZTarget = (machine ? base.rShoulderZ : Math.min(-0.08, base.rShoulderZ * 0.65)) + rShZ;

      rig.leftShoulderPivot.rotation.x += (lShTarget - rig.leftShoulderPivot.rotation.x) * strideBlend;
      rig.leftShoulderPivot.rotation.y += (lShYTarget - rig.leftShoulderPivot.rotation.y) * strideBlend;
      rig.leftShoulderPivot.rotation.z += (lShZTarget - rig.leftShoulderPivot.rotation.z) * strideBlend;
      rig.leftElbowPivot.rotation.x += (lElbPump - rig.leftElbowPivot.rotation.x) * strideBlend;
      rig.leftElbowPivot.rotation.z += (base.lElbowZ - rig.leftElbowPivot.rotation.z) * strideBlend;

      rig.rightShoulderPivot.rotation.x += (rShTarget - rig.rightShoulderPivot.rotation.x) * strideBlend;
      rig.rightShoulderPivot.rotation.y += (rShYTarget - rig.rightShoulderPivot.rotation.y) * strideBlend;
      rig.rightShoulderPivot.rotation.z += (rShZTarget - rig.rightShoulderPivot.rotation.z) * strideBlend;
      rig.rightElbowPivot.rotation.x += (rElbPump - rig.rightElbowPivot.rotation.x) * strideBlend;
      rig.rightElbowPivot.rotation.z += (base.rElbowZ - rig.rightElbowPivot.rotation.z) * strideBlend;
    } else {
      // Tactical 2-handed rifle / heavy weapon sprint carry: both arms bounce & roll in unison keeping foregrip welded!
      const gunBounce = -comWave * 0.082 * speedScale;
      const gunSwayY = strideDiff * 0.042 * speedScale;
      sprintGunPitch = -comWave * 0.055 * speedScale;
      sprintGunRoll = strideDiff * 0.065 * speedScale;

      rig.leftShoulderPivot.rotation.x += (base.lShoulderX + gunBounce + lShX - rig.leftShoulderPivot.rotation.x) * strideBlend;
      rig.leftShoulderPivot.rotation.y += (base.lShoulderY + gunSwayY - rig.leftShoulderPivot.rotation.y) * strideBlend;
      rig.leftShoulderPivot.rotation.z += (base.lShoulderZ - rig.leftShoulderPivot.rotation.z) * strideBlend;
      rig.leftElbowPivot.rotation.x += (base.lElbowX - rig.leftElbowPivot.rotation.x) * strideBlend;
      rig.leftElbowPivot.rotation.z += (base.lElbowZ - rig.leftElbowPivot.rotation.z) * strideBlend;

      rig.rightShoulderPivot.rotation.x += (base.rShoulderX + gunBounce + rShX - rig.rightShoulderPivot.rotation.x) * strideBlend;
      rig.rightShoulderPivot.rotation.y += (base.rShoulderY + gunSwayY - rig.rightShoulderPivot.rotation.y) * strideBlend;
      rig.rightShoulderPivot.rotation.z += (base.rShoulderZ - rig.rightShoulderPivot.rotation.z) * strideBlend;
      rig.rightElbowPivot.rotation.x += (base.rElbowX - rig.rightElbowPivot.rotation.x) * strideBlend;
      rig.rightElbowPivot.rotation.z += (base.rElbowZ - rig.rightElbowPivot.rotation.z) * strideBlend;
    }

    rig.leftWristPivot.rotation.x += (base.lWristX - rig.leftWristPivot.rotation.x) * strideBlend;
    rig.leftWristPivot.rotation.y += (base.lWristY - rig.leftWristPivot.rotation.y) * strideBlend;
    rig.leftWristPivot.rotation.z += (base.lWristZ - rig.leftWristPivot.rotation.z) * strideBlend;
    rig.rightWristPivot.rotation.x += (base.rWristX - rig.rightWristPivot.rotation.x) * strideBlend;
    rig.rightWristPivot.rotation.y += (base.rWristY - rig.rightWristPivot.rotation.y) * strideBlend;
    rig.rightWristPivot.rotation.z += (base.rWristZ - rig.rightWristPivot.rotation.z) * strideBlend;

    rig.spineGroup.rotation.y += (spineYawTarget - rig.spineGroup.rotation.y) * strideBlend;
    rig.spineGroup.rotation.x += (spinePitchTarget - rig.spineGroup.rotation.x) * strideBlend;
    rig.spineGroup.rotation.z += (spineRollTarget - rig.spineGroup.rotation.z) * strideBlend;

    // Counter-lifted head looking forward downrange despite forward sprint lean, stabilized against thoracic twist
    rig.headPivot.rotation.y += (base.headYaw * 0.35 - strideDiff * 0.08 + headYawOff - rig.headPivot.rotation.y) * strideBlend;
    rig.headPivot.rotation.x += (base.headPitch - 0.21 - 0.045 * speedScale + comWave * 0.022 + headPitchOff - rig.headPivot.rotation.x) * strideBlend;
    rig.headPivot.rotation.z += (headTiltAttitude * 0.35 + stanceSide * 0.028 - rig.headPivot.rotation.z) * strideBlend;

    // Gimbal-free quaternion slerp back to combat-ready carry (+ subtle sprint rifle pump) so Aim/Shoot -> Run transitions cleanly!
    _animQuatTarget.copy(base.baseWMountRQ);
    if (Math.abs(wRX + sprintGunPitch) + Math.abs(wRY) + Math.abs(wRZ + sprintGunRoll) > 0.0005) {
      _animEulerDelta.set(wRX + sprintGunPitch, wRY, wRZ + sprintGunRoll);
      _animQuatDelta.setFromEuler(_animEulerDelta);
      _animQuatTarget.multiply(_animQuatDelta);
    }
    handle.weaponMountRight.quaternion.slerp(_animQuatTarget, strideBlend);

    _animQuatTarget.copy(base.baseWMountLQ);
    if (Math.abs(wLX) > 0.0005) {
      _animEulerDelta.set(wLX, 0, 0);
      _animQuatDelta.setFromEuler(_animEulerDelta);
      _animQuatTarget.multiply(_animQuatDelta);
    }
    handle.weaponMountLeft.quaternion.slerp(_animQuatTarget, strideBlend);
  } else {
    // Expressive lifelike standing idle: deep multi-frequency breathing, visible weight shifts,
    // organic sector scanning, AND periodic character fidgets (weapon heft, lookout sweep, shoulder roll)!
    const collapseBuckle = actKind === 'ooa_collapse' ? THREE.MathUtils.smoothstep(actU, 0.08, 0.52) : 0;
    if (rig.tacticalStepGroup) {
      rig.tacticalStepGroup.visible = Boolean(base.hasTacticalStep) && actKind !== 'ooa_collapse';
    }

    const idleLife = (1 - aimBlend * 0.88) * (actKind === 'none' ? 1 : 0.14);
    const breathAmp = (1 - aimBlend * 0.62) * (actKind === 'none' ? 1 : 0.22);
    const factionBreathScale =
      rig.houseId === 'goliath' || rig.houseId === 'corpsegrinder' || rig.role === 'Brute'
        ? 1.42
        : rig.houseId === 'enforcers' || rig.houseId === 'vansaar'
        ? 0.92
        : 1.08;
    const factionSwayScale =
      rig.houseId === 'escher'
        ? 1.45
        : rig.houseId === 'enforcers' || rig.houseId === 'squats'
        ? 0.74
        : 1.08;
    const factionScanScale =
      rig.houseId === 'delaque' || rig.houseId === 'nomads'
        ? 1.42
        : rig.houseId === 'goliath'
        ? 0.92
        : 1.1;

    // Asymmetric inhale/exhale breathing curve
    const breathRaw = Math.sin(elapsed * 1.98 * idleTempo + handle.bobPhase);
    const breath = (Math.pow(0.5 + 0.5 * breathRaw, 1.35) * 2 - 1) * breathAmp * factionBreathScale;
    const breathLag = Math.sin(elapsed * 1.98 * idleTempo + handle.bobPhase - 0.42) * breathAmp * factionBreathScale;
    currentBreath = breath;

    // Periodic smoothly-gated character fidgets (~6.2s cycle per fighter, zero allocations!)
    const fidCycle = 6.2 / Math.max(0.75, idleTempo);
    const fidTime = (elapsed + handle.bobPhase * 1.9) % fidCycle;
    const fidIdx = Math.floor((elapsed + handle.bobPhase * 1.9) / fidCycle) % 3;
    const fidU = fidTime < 2.15 ? fidTime / 2.15 : 0;
    const fidEnv =
      fidTime < 2.15
        ? Math.sin(fidU * Math.PI) * Math.sin(fidU * Math.PI) * idleLife
        : 0;
    let fidSpineYaw = 0;
    let fidSpinePitch = 0;
    let fidHeadYaw = 0;
    let fidHeadPitch = 0;
    let fidRShX = 0;
    let fidRElbX = 0;
    let fidLShX = 0;
    let fidWRZ = 0;
    if (fidEnv > 0.002) {
      if (fidIdx === 0) {
        // Confident weapon heft & check (keeps 2H foregrip locked!)
        fidSpinePitch = -0.04 * fidEnv;
        fidHeadPitch = 0.10 * fidEnv;
        fidHeadYaw = -0.10 * fidEnv;
        fidRShX = -0.15 * fidEnv;
        fidLShX = base.isTwoHanded ? -0.15 * fidEnv : 0.08 * fidEnv;
        fidRElbX = base.isTwoHanded ? 0 : -0.16 * fidEnv;
        fidWRZ = 0.16 * fidEnv;
      } else if (fidIdx === 1) {
        // Tactical lookout sweep turning torso + head + weapon smoothly
        const sweepDir = Math.sin(fidU * Math.PI * 2);
        fidSpineYaw = sweepDir * 0.14 * fidEnv;
        fidHeadYaw = sweepDir * 0.26 * fidEnv;
      } else {
        // Defiant shoulder roll & aggressive combat ready shift
        fidSpinePitch = 0.045 * fidEnv;
        fidHeadPitch = -0.065 * fidEnv;
        fidRShX = 0.09 * fidEnv;
        fidLShX = base.isTwoHanded ? 0.09 * fidEnv : -0.16 * fidEnv;
      }
    }

    // Visible organic weight transfer between left and right foot (keeps boots grounded via counter-ankle/knee flex)
    const weightShift =
      (Math.sin(elapsed * 0.62 * idleTempo + handle.bobPhase * 1.3) * 0.62 +
        Math.sin(elapsed * 0.29 * idleTempo + handle.bobPhase * 0.65) * 0.38) *
      idleLife *
      factionSwayScale;
    const idleHipX = weightShift * 0.022;
    const idleHipRoll = weightShift * 0.038;
    const idleHipDrop = -Math.abs(weightShift) * 0.009;

    // Blend seamlessly between Idle combat-ready carry and exact straight-forward (+Z) Aim/Shoot joints!
    const bHipYaw = aimData ? THREE.MathUtils.lerp(base.hipYaw, aimData.hipYaw, aimBlend) : base.hipYaw;
    const bSpinePitch = aimData ? THREE.MathUtils.lerp(base.spinePitch, aimData.spinePitch, aimBlend) : base.spinePitch;
    const bSpineYaw = aimData ? THREE.MathUtils.lerp(base.spineYaw, aimData.spineYaw, aimBlend) : base.spineYaw;
    const bSpineRoll = aimData ? THREE.MathUtils.lerp(base.spineRoll, aimData.spineRoll, aimBlend) : base.spineRoll;
    const bHeadYaw = aimData ? THREE.MathUtils.lerp(base.headYaw, aimData.headYaw, aimBlend) : base.headYaw;
    const bHeadPitch = aimData ? THREE.MathUtils.lerp(base.headPitch, aimData.headPitch, aimBlend) : base.headPitch;
    const bHeadRoll = aimData ? THREE.MathUtils.lerp(headTiltAttitude, aimData.headRoll, aimBlend) : headTiltAttitude;

    const bLShX = aimData ? THREE.MathUtils.lerp(base.lShoulderX, aimData.lShoulderX, aimBlend) : base.lShoulderX;
    const bLShY = aimData ? THREE.MathUtils.lerp(base.lShoulderY, aimData.lShoulderY, aimBlend) : base.lShoulderY;
    const bLShZ = aimData ? THREE.MathUtils.lerp(base.lShoulderZ, aimData.lShoulderZ, aimBlend) : base.lShoulderZ;
    const bLElbX = aimData ? THREE.MathUtils.lerp(base.lElbowX, aimData.lElbowX, aimBlend) : base.lElbowX;
    const bLElbZ = aimData ? THREE.MathUtils.lerp(base.lElbowZ, aimData.lElbowZ, aimBlend) : base.lElbowZ;
    const bLWrX = aimData ? THREE.MathUtils.lerp(base.lWristX, aimData.lWristX, aimBlend) : base.lWristX;
    const bLWrY = aimData ? THREE.MathUtils.lerp(base.lWristY, aimData.lWristY, aimBlend) : base.lWristY;
    const bLWrZ = aimData ? THREE.MathUtils.lerp(base.lWristZ, aimData.lWristZ, aimBlend) : base.lWristZ;

    const bRShX = aimData ? THREE.MathUtils.lerp(base.rShoulderX, aimData.rShoulderX, aimBlend) : base.rShoulderX;
    const bRShY = aimData ? THREE.MathUtils.lerp(base.rShoulderY, aimData.rShoulderY, aimBlend) : base.rShoulderY;
    const bRShZ = aimData ? THREE.MathUtils.lerp(base.rShoulderZ, aimData.rShoulderZ, aimBlend) : base.rShoulderZ;
    const bRElbX = aimData ? THREE.MathUtils.lerp(base.rElbowX, aimData.rElbowX, aimBlend) : base.rElbowX;
    const bRElbZ = aimData ? THREE.MathUtils.lerp(base.rElbowZ, aimData.rElbowZ, aimBlend) : base.rElbowZ;
    const bRWrX = aimData ? THREE.MathUtils.lerp(base.rWristX, aimData.rWristX, aimBlend) : base.rWristX;
    const bRWrY = aimData ? THREE.MathUtils.lerp(base.rWristY, aimData.rWristY, aimBlend) : base.rWristY;
    const bRWrZ = aimData ? THREE.MathUtils.lerp(base.rWristZ, aimData.rWristZ, aimBlend) : base.rWristZ;

    rig.hipsGroup.position.x += (idleHipX - rig.hipsGroup.position.x) * actionBlend;
    rig.hipsGroup.position.y += (base.hipsY + idleHipDrop + hipsYOff - rig.hipsGroup.position.y) * actionBlend;
    rig.hipsGroup.rotation.x += (0 - rig.hipsGroup.rotation.x) * actionBlend;
    rig.hipsGroup.rotation.y += (bHipYaw + weightShift * 0.045 + hipYawOff - rig.hipsGroup.rotation.y) * actionBlend;
    rig.hipsGroup.rotation.z += (idleHipRoll - rig.hipsGroup.rotation.z) * actionBlend;

    rig.leftHipPivot.rotation.x += (base.lHipX - weightShift * 0.034 - 0.45 * collapseBuckle - rig.leftHipPivot.rotation.x) * actionBlend;
    rig.leftKneePivot.rotation.x += (base.lKneeX + weightShift * 0.06 + 0.85 * collapseBuckle - rig.leftKneePivot.rotation.x) * actionBlend;
    rig.leftAnklePivot.rotation.x += (base.lAnkleX - weightShift * 0.026 - rig.leftAnklePivot.rotation.x) * actionBlend;
    rig.leftAnklePivot.rotation.z += (base.lAnkleZ - idleHipRoll * 0.65 - rig.leftAnklePivot.rotation.z) * actionBlend;

    rig.rightHipPivot.rotation.x += (base.rHipX + weightShift * 0.034 - 0.35 * collapseBuckle - rig.rightHipPivot.rotation.x) * actionBlend;
    rig.rightKneePivot.rotation.x += (base.rKneeX - weightShift * 0.06 + 0.78 * collapseBuckle - rig.rightKneePivot.rotation.x) * actionBlend;
    rig.rightAnklePivot.rotation.x += (base.rAnkleX + weightShift * 0.026 - rig.rightAnklePivot.rotation.x) * actionBlend;
    rig.rightAnklePivot.rotation.z += (base.rAnkleZ - idleHipRoll * 0.65 - rig.rightAnklePivot.rotation.z) * actionBlend;

    const spinePitchTarget = bSpinePitch + breath * 0.032 + fidSpinePitch + spinePitchOff;

    // Periodic organic sector-scanning head glances (smooth plateau holds!)
    const scanPrimary = Math.tanh(Math.sin(elapsed * 0.44 * idleTempo + handle.bobPhase * 1.7) * 2.15) * 0.175;
    const scanMicro = Math.sin(elapsed * 0.98 * idleTempo + handle.bobPhase * 0.9) * 0.038;
    const idleScanYaw = (scanPrimary + scanMicro) * idleLife * factionScanScale + fidHeadYaw;
    const idleScanPitch = Math.sin(elapsed * 0.66 * idleTempo + handle.bobPhase * 2.1) * 0.036 * idleLife + fidHeadPitch;
    currentHeadScanYaw = idleScanYaw;

    const hasLookTarget = Math.abs(lookYawOffset) > 0.005 && aimBlend < 0.25;
    const headYawTarget = hasLookTarget
      ? THREE.MathUtils.clamp(lookYawOffset * 0.72, -0.68, 0.68) + headYawOff
      : bHeadYaw + idleScanYaw * 0.76 + headYawOff;
    const spineYawTarget = hasLookTarget
      ? bSpineYaw + THREE.MathUtils.clamp(lookYawOffset * 0.32, -0.3, 0.3) + spineYawOff
      : bSpineYaw + weightShift * 0.044 + idleScanYaw * 0.16 + fidSpineYaw + spineYawOff;
    const spineRollTarget = bSpineRoll - idleHipRoll * 0.85 + spineRollOff;

    rig.spineGroup.rotation.x += (spinePitchTarget - rig.spineGroup.rotation.x) * actionBlend;
    rig.spineGroup.rotation.y += (spineYawTarget - rig.spineGroup.rotation.y) * actionBlend;
    rig.spineGroup.rotation.z += (spineRollTarget - rig.spineGroup.rotation.z) * actionBlend;
    rig.headPivot.rotation.y += (headYawTarget - rig.headPivot.rotation.y) * actionBlend;
    rig.headPivot.rotation.x += (bHeadPitch - breath * 0.015 + idleScanPitch + headPitchOff - rig.headPivot.rotation.x) * actionBlend;
    rig.headPivot.rotation.z += (bHeadRoll + idleScanYaw * 0.14 - rig.headPivot.rotation.z) * actionBlend;

    if (!base.isTwoHanded) {
      rig.leftShoulderPivot.rotation.x += (bLShX + breathLag * 0.032 + fidLShX + lShX - rig.leftShoulderPivot.rotation.x) * actionBlend;
      rig.leftShoulderPivot.rotation.y += (bLShY + lShY - rig.leftShoulderPivot.rotation.y) * actionBlend;
      rig.leftShoulderPivot.rotation.z += (bLShZ + breath * 0.02 + lShZ - rig.leftShoulderPivot.rotation.z) * actionBlend;
      rig.leftElbowPivot.rotation.x += (bLElbX - breathLag * 0.024 + lElbX - rig.leftElbowPivot.rotation.x) * actionBlend;
      rig.leftElbowPivot.rotation.z += (bLElbZ - rig.leftElbowPivot.rotation.z) * actionBlend;
      rig.rightShoulderPivot.rotation.x += (bRShX + breathLag * 0.028 + fidRShX + rShX - rig.rightShoulderPivot.rotation.x) * actionBlend;
      rig.rightShoulderPivot.rotation.y += (bRShY + rShY - rig.rightShoulderPivot.rotation.y) * actionBlend;
      rig.rightShoulderPivot.rotation.z += (bRShZ - breath * 0.02 + rShZ - rig.rightShoulderPivot.rotation.z) * actionBlend;
      rig.rightElbowPivot.rotation.x += (bRElbX - breathLag * 0.02 + fidRElbX + rElbX - rig.rightElbowPivot.rotation.x) * actionBlend;
      rig.rightElbowPivot.rotation.z += (bRElbZ - rig.rightElbowPivot.rotation.z) * actionBlend;
    } else {
      // Keep two-handed foregrip welded in unison during breathing, weapon-heft fidgets, and Aim/Shoot transitions!
      const dualLift = breathLag * 0.022 + fidRShX;
      rig.leftShoulderPivot.rotation.x += (bLShX + dualLift + lShX - rig.leftShoulderPivot.rotation.x) * actionBlend;
      rig.leftShoulderPivot.rotation.y += (bLShY - rig.leftShoulderPivot.rotation.y) * actionBlend;
      rig.leftShoulderPivot.rotation.z += (bLShZ - rig.leftShoulderPivot.rotation.z) * actionBlend;
      rig.leftElbowPivot.rotation.x += (bLElbX - rig.leftElbowPivot.rotation.x) * actionBlend;
      rig.leftElbowPivot.rotation.z += (bLElbZ - rig.leftElbowPivot.rotation.z) * actionBlend;
      rig.rightShoulderPivot.rotation.x += (bRShX + dualLift + rShX - rig.rightShoulderPivot.rotation.x) * actionBlend;
      rig.rightShoulderPivot.rotation.y += (bRShY - rig.rightShoulderPivot.rotation.y) * actionBlend;
      rig.rightShoulderPivot.rotation.z += (bRShZ - rig.rightShoulderPivot.rotation.z) * actionBlend;
      rig.rightElbowPivot.rotation.x += (bRElbX - rig.rightElbowPivot.rotation.x) * actionBlend;
      rig.rightElbowPivot.rotation.z += (bRElbZ - rig.rightElbowPivot.rotation.z) * actionBlend;
    }

    // Drive sculpted gripping wrists smoothly to match Idle carry or straight-forward Aim alignment!
    rig.leftWristPivot.rotation.x += (bLWrX - rig.leftWristPivot.rotation.x) * actionBlend;
    rig.leftWristPivot.rotation.y += (bLWrY - rig.leftWristPivot.rotation.y) * actionBlend;
    rig.leftWristPivot.rotation.z += (bLWrZ - rig.leftWristPivot.rotation.z) * actionBlend;
    rig.rightWristPivot.rotation.x += (bRWrX - rig.rightWristPivot.rotation.x) * actionBlend;
    rig.rightWristPivot.rotation.y += (bRWrY - rig.rightWristPivot.rotation.y) * actionBlend;
    rig.rightWristPivot.rotation.z += (bRWrZ - rig.rightWristPivot.rotation.z) * actionBlend;

    // Gimbal-free quaternion slerp from Idle weapon carry -> exact straight-forward (+Z) Aim/Shoot + recoil kick!
    if (aimData && aimBlend > 0.001) {
      _animQuatTarget.slerpQuaternions(base.baseWMountRQ, aimData.wMountRQ, aimBlend);
    } else {
      _animQuatTarget.copy(base.baseWMountRQ);
    }
    if (Math.abs(wRX) + Math.abs(wRY) + Math.abs(wRZ) + Math.abs(fidWRZ) > 0.0005) {
      _animEulerDelta.set(wRX, wRY, fidWRZ * (1 - aimBlend) + wRZ);
      _animQuatDelta.setFromEuler(_animEulerDelta);
      _animQuatTarget.multiply(_animQuatDelta);
    }
    handle.weaponMountRight.quaternion.slerp(_animQuatTarget, actionBlend);

    if (aimData?.wMountLQ && aimBlend > 0.001) {
      _animQuatTarget.slerpQuaternions(base.baseWMountLQ, aimData.wMountLQ, aimBlend);
    } else {
      _animQuatTarget.copy(base.baseWMountLQ);
    }
    if (Math.abs(wLX) > 0.0005) {
      _animEulerDelta.set(wLX, 0, 0);
      _animQuatDelta.setFromEuler(_animEulerDelta);
      _animQuatTarget.multiply(_animQuatDelta);
    }
    handle.weaponMountLeft.quaternion.slerp(_animQuatTarget, actionBlend);
  }

  // Secondary 23-bone organic polish: chest expansion, neck lead-follow, clavicle breath,
  // and spring-damped capeLower + leg-clearing coatTailL/coatTailR (active during BOTH walk & idle!)
  if (handle.skeleton) {
    const chestBone = handle.skeleton.bones[2];
    const neckBone = handle.skeleton.bones[3];
    const clavLBone = handle.skeleton.bones[5];
    const clavRBone = handle.skeleton.bones[9];
    const capeLowerBone = handle.skeleton.bones[20];
    const coatTailLBone = handle.skeleton.bones[21];
    const coatTailRBone = handle.skeleton.bones[22];

    const chestBreath = isMoving
      ? Math.sin(walkPhase) * 0.015
      : currentBreath * 0.028 * (1 - aimBlend * 0.85);

    if (chestBone) {
      // Keep chest bone steady during straight-forward Aim/Shoot so barrel stays laser-locked along +Z!
      const chestSteady = isMoving ? 1.0 : 1.0 - aimBlend * 0.88;
      const targetChestX = (isMoving ? 0.085 : 0) + chestBreath + spinePitchOff * 0.14;
      const targetChestY = isMoving
        ? currentSprintDiff * (base.isTwoHanded ? 0.065 : 0.115)
        : (currentHeadScanYaw * 0.12 + spineYawOff * 0.14) * chestSteady;
      chestBone.rotation.x += (targetChestX - chestBone.rotation.x) * actionBlend;
      chestBone.rotation.y += (targetChestY - chestBone.rotation.y) * actionBlend;
    }
    if (neckBone) {
      const targetNeckX = (isMoving ? -0.065 : 0) - chestBreath * 0.55;
      const targetNeckY = isMoving ? -currentSprintDiff * 0.055 : currentHeadScanYaw * 0.28 * (1 - aimBlend * 0.8);
      neckBone.rotation.x += (targetNeckX - neckBone.rotation.x) * actionBlend;
      neckBone.rotation.y += (targetNeckY - neckBone.rotation.y) * actionBlend;
    }
    if (clavLBone && clavRBone && !base.isTwoHanded) {
      const clavLift = chestBreath * 0.72;
      clavLBone.rotation.z += (clavLift - clavLBone.rotation.z) * actionBlend;
      clavRBone.rotation.z += (-clavLift - clavRBone.rotation.z) * actionBlend;
    }

    const dtSpring = Math.min(delta, 0.04);
    const strideVal = cloth ? cloth.smoothStride : isMoving ? 0.9 : 0;
    const turnVal = cloth ? cloth.smoothTurn : 0;
    const kickVal = cloth ? cloth.smoothKick : 0;
    const clothWaveLag1 = Math.sin(elapsed * 2.35 + handle.bobPhase - 0.9);
    const clothWaveLag2 = Math.sin(elapsed * 4.1 + handle.bobPhase * 1.4 - 1.25);

    if (capeLowerBone) {
      const targetLowerX =
        0.075 * clothWaveLag1 +
        0.042 * clothWaveLag2 +
        strideVal * 0.34 +
        kickVal * 0.28;
      const targetLowerZ =
        turnVal * 0.34 +
        0.048 * clothWaveLag2 +
        (isMoving ? Math.sin(walkPhase - 0.75) * 0.085 : 0);
      if (cloth) {
        const vX = ((cloth.capeLowerVelX ?? 0) + (targetLowerX - capeLowerBone.rotation.x) * 28 * dtSpring) * Math.exp(-5.4 * dtSpring);
        const vZ = ((cloth.capeLowerVelZ ?? 0) + (targetLowerZ - capeLowerBone.rotation.z) * 24 * dtSpring) * Math.exp(-5.0 * dtSpring);
        cloth.capeLowerVelX = vX;
        cloth.capeLowerVelZ = vZ;
        capeLowerBone.rotation.x += vX * dtSpring;
        capeLowerBone.rotation.z += vZ * dtSpring;
      } else {
        capeLowerBone.rotation.x += (targetLowerX - capeLowerBone.rotation.x) * actionBlend;
        capeLowerBone.rotation.z += (targetLowerZ - capeLowerBone.rotation.z) * actionBlend;
      }
    }

    if (coatTailLBone && coatTailRBone) {
      // Actively part & lift split coat/apron/skirt panels around advancing thighs + trail with stride/wind/turn!
      const lThighFwd = Math.max(0, -rig.leftHipPivot.rotation.x);
      const rThighFwd = Math.max(0, -rig.rightHipPivot.rotation.x);
      const lThighBack = Math.max(0, rig.leftHipPivot.rotation.x);
      const rThighBack = Math.max(0, rig.rightHipPivot.rotation.x);
      const windX = 0.045 * clothWaveLag1 + 0.025 * clothWaveLag2;
      const tailBaseX = strideVal * 0.24 + kickVal * 0.2 + windX;

      const targetLX = tailBaseX - lThighFwd * 0.38 + lThighBack * 0.22;
      const targetLZ = -0.06 - lThighFwd * 0.62 + turnVal * 0.22 + 0.028 * clothWaveLag2;
      const targetRX = tailBaseX - rThighFwd * 0.38 + rThighBack * 0.22;
      const targetRZ = 0.06 + rThighFwd * 0.62 + turnVal * 0.22 + 0.028 * clothWaveLag2;

      if (cloth) {
        const vLX = ((cloth.tailLVelX ?? 0) + (targetLX - coatTailLBone.rotation.x) * 34 * dtSpring) * Math.exp(-6.2 * dtSpring);
        const vLZ = ((cloth.tailLVelZ ?? 0) + (targetLZ - coatTailLBone.rotation.z) * 34 * dtSpring) * Math.exp(-6.2 * dtSpring);
        const vRX = ((cloth.tailRVelX ?? 0) + (targetRX - coatTailRBone.rotation.x) * 34 * dtSpring) * Math.exp(-6.2 * dtSpring);
        const vRZ = ((cloth.tailRVelZ ?? 0) + (targetRZ - coatTailRBone.rotation.z) * 34 * dtSpring) * Math.exp(-6.2 * dtSpring);
        cloth.tailLVelX = vLX;
        cloth.tailLVelZ = vLZ;
        cloth.tailRVelX = vRX;
        cloth.tailRVelZ = vRZ;
        coatTailLBone.rotation.x += vLX * dtSpring;
        coatTailLBone.rotation.z += vLZ * dtSpring;
        coatTailRBone.rotation.x += vRX * dtSpring;
        coatTailRBone.rotation.z += vRZ * dtSpring;
      } else {
        coatTailLBone.rotation.x += (targetLX - coatTailLBone.rotation.x) * actionBlend;
        coatTailLBone.rotation.z += (targetLZ - coatTailLBone.rotation.z) * actionBlend;
        coatTailRBone.rotation.x += (targetRX - coatTailRBone.rotation.x) * actionBlend;
        coatTailRBone.rotation.z += (targetRZ - coatTailRBone.rotation.z) * actionBlend;
      }
    }
  }

  // Layer custom animated elements on humanoid rigs (hoverboard rings, thruster flames, servo-arms, warp tentacles, halos)
  if (handle.customRig) {
    animateCustomRig(
      handle.customRig,
      elapsed,
      delta,
      isMoving,
      isStanding,
      handle.bobPhase,
      actKind,
      actU,
      handle.lastCondition
    );
  }
}

// ---------------------------------------------------------------------------
// 3D CONDITION VISUAL RIGS (PINNED SUPPRESSION, SERIOUSLY INJURED / UNCONSCIOUS, STUNNED)
// ---------------------------------------------------------------------------
function createConditionVisualRig(
  baseRadius: number,
  topY: number,
  isBruteRole: boolean
): MiniatureConditionVisuals {
  // 1. PINNED: Amber suppression ground ring + 4 deck corner chevrons + 3 floating downward suppression chevrons
  const pinnedGroup = new THREE.Group();
  const amberRingMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const pinnedRing = new THREE.Mesh(
    new THREE.RingGeometry(baseRadius + 0.02, baseRadius + 0.1, 32),
    amberRingMat
  );
  pinnedRing.rotation.x = -Math.PI / 2;
  pinnedRing.position.y = 0.036;
  pinnedGroup.add(pinnedRing);

  const amberGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xd97706,
    emissiveIntensity: 1.5,
    roughness: 0.22,
    metalness: 0.3,
  });
  const deckTickGeo = new THREE.BoxGeometry(0.11, 0.018, 0.04);
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const tick = new THREE.Mesh(deckTickGeo, amberGlowMat);
    tick.position.set(
      Math.cos(ang) * (baseRadius + 0.07),
      0.045,
      Math.sin(ang) * (baseRadius + 0.07)
    );
    tick.rotation.y = -ang;
    pinnedGroup.add(tick);
  }

  const pinnedChevrons = new THREE.Group();
  pinnedChevrons.position.y = isBruteRole ? 1.05 : 0.84;
  const armGeo = new THREE.BoxGeometry(0.145, 0.034, 0.032);
  const chevOrbit = baseRadius + 0.16;
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2;
    const chev = new THREE.Group();
    const leftArm = new THREE.Mesh(armGeo, amberGlowMat);
    leftArm.position.set(-0.046, 0.042, 0);
    leftArm.rotation.z = -0.68;
    const rightArm = new THREE.Mesh(armGeo, amberGlowMat);
    rightArm.position.set(0.046, 0.042, 0);
    rightArm.rotation.z = 0.68;
    chev.add(leftArm, rightArm);
    chev.position.set(Math.cos(ang) * chevOrbit, 0, Math.sin(ang) * chevOrbit);
    chev.rotation.y = -ang + Math.PI / 2;
    pinnedChevrons.add(chev);
  }
  pinnedGroup.add(pinnedChevrons);
  pinnedGroup.visible = false;

  // 2. SERIOUSLY INJURED (UNCONSCIOUS / BLEEDING OUT): Glossy crimson trauma pool + hazard ring + floating 3D unconscious/trauma cross beacon
  const injuredGroup = new THREE.Group();
  const poolMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    emissive: 0x3b0707,
    emissiveIntensity: 0.45,
    roughness: 0.12,
    metalness: 0.18,
    transparent: true,
    opacity: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const poolMain = new THREE.Mesh(new THREE.CircleGeometry(baseRadius * 0.72, 24), poolMat);
  poolMain.rotation.x = -Math.PI / 2;
  poolMain.scale.set(1.18, 0.86, 1);
  poolMain.position.set(0.04, 0.092, 0.05);
  injuredGroup.add(poolMain);

  const poolLobes: [number, number, number][] = [
    [-0.18, 0.16, baseRadius * 0.34],
    [0.2, -0.14, baseRadius * 0.28],
    [0.06, 0.24, baseRadius * 0.22],
  ];
  poolLobes.forEach(([px, pz, rad]) => {
    const lobe = new THREE.Mesh(new THREE.CircleGeometry(rad, 16), poolMat);
    lobe.rotation.x = -Math.PI / 2;
    lobe.position.set(px, 0.093, pz);
    injuredGroup.add(lobe);
  });

  const crimsonRingMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.92,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const injuredRing = new THREE.Mesh(
    new THREE.RingGeometry(baseRadius + 0.03, baseRadius + 0.13, 36),
    crimsonRingMat
  );
  injuredRing.rotation.x = -Math.PI / 2;
  injuredRing.position.y = 0.038;
  injuredGroup.add(injuredRing);

  const injuredBeacon = new THREE.Group();
  injuredBeacon.position.y = isBruteRole ? 0.92 : 0.72;
  const beaconRedMat = new THREE.MeshStandardMaterial({
    color: 0xf87171,
    emissive: 0xdc2626,
    emissiveIntensity: 2.0,
    roughness: 0.18,
    metalness: 0.2,
  });
  const beaconPaleMat = new THREE.MeshStandardMaterial({
    color: 0xfecaca,
    emissive: 0xef4444,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.15,
  });
  // Crisp 3D Trauma / Medicae Cross at center of unconscious halo
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.24, 0.036), beaconRedMat);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.065, 0.036), beaconRedMat);
  // Two tilted orbiting unconscious/dizzy rings around the trauma cross
  const haloA = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.015, 10, 28), beaconRedMat);
  haloA.rotation.x = Math.PI * 0.42;
  haloA.rotation.y = 0.32;
  const haloB = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.012, 8, 24), beaconPaleMat);
  haloB.rotation.x = -Math.PI * 0.36;
  haloB.rotation.z = 0.45;
  injuredBeacon.add(crossV, crossH, haloA, haloB);
  injuredGroup.add(injuredBeacon);
  injuredGroup.visible = false;

  // 3. CONCUSSED / STUNNED: Orbiting violet stun sparks above head
  const stunGroup = new THREE.Group();
  stunGroup.position.y = Math.max(1.25, topY + 0.14);
  const stunMat = new THREE.MeshStandardMaterial({
    color: 0xc4b5fd,
    emissive: 0x7c3aed,
    emissiveIntensity: 1.9,
    roughness: 0.2,
    metalness: 0.2,
  });
  const stunRing = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.01, 8, 24), stunMat);
  stunRing.rotation.x = Math.PI / 2;
  stunGroup.add(stunRing);
  const sparkGeo = new THREE.OctahedronGeometry(0.038, 0);
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2;
    const spark = new THREE.Mesh(sparkGeo, stunMat);
    spark.position.set(Math.cos(ang) * 0.22, 0.02, Math.sin(ang) * 0.22);
    stunGroup.add(spark);
  }
  stunGroup.visible = false;

  // 4. WEBBED: Monofilament silk cocoon strands wrapping torso & base
  const webbedGroup = new THREE.Group();
  const webSilkMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.75,
    roughness: 0.25,
    metalness: 0.1,
    transparent: true,
    opacity: 0.84,
  });
  const webShellMat = new THREE.MeshBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const cocoonR = Math.max(0.32, baseRadius * 0.78);
  const cocoonH = isBruteRole ? 1.05 : 0.82;
  const cocoonShell = new THREE.Mesh(
    new THREE.CylinderGeometry(cocoonR * 0.85, cocoonR * 1.02, cocoonH, 14, 1, true),
    webShellMat
  );
  cocoonShell.position.y = cocoonH * 0.52;
  webbedGroup.add(cocoonShell);
  const strandAngles: [number, number, number, number][] = [
    [0.24, 0.22, 0.35, 0.18],
    [0.42, -0.35, 0.15, -0.32],
    [0.58, 0.44, -0.25, 0.28],
    [0.74, -0.28, -0.38, -0.22],
    [0.9, 0.32, 0.22, 0.36],
  ];
  for (const [sy, rx, ry, rz] of strandAngles) {
    const strand = new THREE.Mesh(
      new THREE.TorusGeometry(cocoonR * (0.94 + (sy - 0.5) * 0.12), 0.022, 6, 22),
      webSilkMat
    );
    strand.position.y = sy * (isBruteRole ? 1.18 : 0.92);
    strand.rotation.set(Math.PI / 2 + rx, ry, rz);
    webbedGroup.add(strand);
  }
  const webRing = new THREE.Mesh(
    new THREE.RingGeometry(baseRadius + 0.01, baseRadius + 0.09, 28),
    new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  webRing.rotation.x = -Math.PI / 2;
  webRing.position.y = 0.039;
  webbedGroup.add(webRing);
  webbedGroup.visible = false;

  // 5. BLIND (PHOTON FLASH): Radiant white-gold starburst halo & orbiting dazzle shards at head level
  const blindGroup = new THREE.Group();
  blindGroup.position.y = Math.max(1.18, topY + 0.08);
  const flashMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfacc15,
    emissiveIntensity: 2.2,
    roughness: 0.12,
    metalness: 0.1,
    transparent: true,
    opacity: 0.92,
  });
  const flashRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.016, 8, 24), flashMat);
  flashRing.rotation.x = Math.PI / 2;
  blindGroup.add(flashRing);
  const rayGeo = new THREE.OctahedronGeometry(0.055, 0);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const ray = new THREE.Mesh(rayGeo, flashMat);
    ray.position.set(Math.cos(a) * 0.28, 0, Math.sin(a) * 0.28);
    ray.scale.set(0.65, 1.85, 0.65);
    blindGroup.add(ray);
  }
  blindGroup.visible = false;

  // 6. INSANE (SCARE GAS / MADNESS): Twisting magenta-violet eldritch rings & jittering shards
  const insaneGroup = new THREE.Group();
  insaneGroup.position.y = Math.max(1.12, topY + 0.04);
  const insaneMatA = new THREE.MeshStandardMaterial({
    color: 0xf0abfc,
    emissive: 0xc026d3,
    emissiveIntensity: 2.1,
    roughness: 0.18,
    metalness: 0.2,
  });
  const insaneMatB = new THREE.MeshStandardMaterial({
    color: 0xfda4af,
    emissive: 0xe11d48,
    emissiveIntensity: 1.8,
    roughness: 0.2,
    metalness: 0.2,
  });
  const madRingA = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.014, 8, 28), insaneMatA);
  madRingA.rotation.set(0.65, 0.2, 0.35);
  const madRingB = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.012, 8, 24), insaneMatB);
  madRingB.rotation.set(-0.72, 0.45, -0.4);
  insaneGroup.add(madRingA, madRingB);
  insaneGroup.visible = false;

  // 7. STEALTH SENTRY VISION CONE: Translucent amber 100° forward patrol cone on ground plane (+Z facing)
  const sentryCone = new THREE.Group();
  const coneRadius = 7.6;
  const coneHalfAngle = Math.PI * 0.29;
  const coneShape = new THREE.Shape();
  coneShape.moveTo(0, 0);
  const coneSegs = 16;
  for (let i = 0; i <= coneSegs; i++) {
    const a = -coneHalfAngle + (i / coneSegs) * coneHalfAngle * 2;
    coneShape.lineTo(Math.sin(a) * coneRadius, Math.cos(a) * coneRadius);
  }
  coneShape.closePath();
  const coneFill = new THREE.Mesh(
    new THREE.ShapeGeometry(coneShape),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.13,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  // Rotate Shape (XY plane where +Y is cone forward) onto XZ ground plane where +Z is miniature forward
  coneFill.rotation.x = Math.PI / 2;
  coneFill.position.y = 0.052;
  sentryCone.add(coneFill);

  const coneRimPoints: THREE.Vector3[] = [new THREE.Vector3(0, 0.06, 0)];
  for (let i = 0; i <= coneSegs; i++) {
    const a = -coneHalfAngle + (i / coneSegs) * coneHalfAngle * 2;
    coneRimPoints.push(new THREE.Vector3(Math.sin(a) * coneRadius, 0.06, Math.cos(a) * coneRadius));
  }
  coneRimPoints.push(new THREE.Vector3(0, 0.06, 0));
  const coneRimGeo = new THREE.BufferGeometry().setFromPoints(coneRimPoints);
  const coneRim = new THREE.Line(
    coneRimGeo,
    new THREE.LineBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    })
  );
  sentryCone.add(coneRim);
  sentryCone.visible = false;

  return {
    pinnedGroup,
    pinnedChevrons,
    pinnedRing,
    injuredGroup,
    injuredBeacon,
    injuredRing,
    stunGroup,
    webbedGroup,
    blindGroup,
    insaneGroup,
    sentryCone,
  };
}

export function animateConditionVisuals(handle: MiniatureHandle, elapsed: number): void {
  const cv = handle.conditionVisuals;
  if (cv.pinnedGroup.visible) {
    // Downward pulsing suppression chevrons + crisp tactical spin
    const dropBob = -Math.abs(Math.sin(elapsed * 3.8 + handle.bobPhase)) * 0.1;
    cv.pinnedChevrons.position.y =
      (handle.hitProxy.position.y > 1.0 ? 1.06 : 0.84) + dropBob;
    cv.pinnedChevrons.rotation.y = elapsed * 1.15;
    const ringPulse = 1 + Math.sin(elapsed * 4.5 + handle.bobPhase) * 0.04;
    cv.pinnedRing.scale.set(ringPulse, ringPulse, 1);
  }
  if (cv.injuredGroup.visible) {
    // Slow heartbeat pulse on crimson trauma ring + rotating unconscious beacon
    const beat = 1 + Math.pow(Math.max(0, Math.sin(elapsed * 3.2 + handle.bobPhase)), 4) * 0.09;
    cv.injuredRing.scale.set(beat, beat, 1);
    cv.injuredBeacon.rotation.y = elapsed * 1.45;
    cv.injuredBeacon.position.y =
      (handle.hitProxy.position.y > 1.0 ? 0.94 : 0.72) +
      Math.sin(elapsed * 2.4 + handle.bobPhase) * 0.055;
  }
  if (cv.stunGroup.visible) {
    cv.stunGroup.rotation.y = elapsed * 3.2;
  }
  if (cv.webbedGroup.visible) {
    const tight = 1 + Math.sin(elapsed * 2.2 + handle.bobPhase) * 0.03;
    cv.webbedGroup.scale.set(tight, 1, tight);
  }
  if (cv.blindGroup.visible) {
    cv.blindGroup.rotation.y = -elapsed * 4.4;
    const flashPulse = 1 + Math.sin(elapsed * 8.5 + handle.bobPhase) * 0.12;
    cv.blindGroup.scale.set(flashPulse, flashPulse, flashPulse);
  }
  if (cv.insaneGroup.visible) {
    cv.insaneGroup.rotation.y = elapsed * 2.7;
    cv.insaneGroup.rotation.z = Math.sin(elapsed * 4.1 + handle.bobPhase) * 0.28;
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
      : fighter.webbed
      ? '#67e8f9'
      : fighter.insane
      ? '#e879f9'
      : fighter.blind
      ? '#fef08a'
      : fighter.broken
      ? '#c084fc'
      : fighter.onFire
      ? '#f97316'
      : fighter.carryingLoot
      ? '#fbbf24'
      : fighter.onOverwatch
      ? '#22d3ee'
      : fighter.isSentry
      ? '#f59e0b'
      : fighter.psychicShroud
      ? '#818cf8'
      : fighter.condition === 'seriously_injured'
      ? '#ef4444'
      : fighter.condition === 'pinned'
      ? '#facc15'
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
    ctx.fillStyle = fighter.webbed
      ? '#67e8f9'
      : fighter.insane
      ? '#e879f9'
      : fighter.blind
      ? '#fef08a'
      : fighter.broken
      ? '#c084fc'
      : fighter.onOverwatch
      ? '#22d3ee'
      : fighter.isSentry
      ? '#f59e0b'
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
    if (fighter.webbed) {
      tag = 'WEB';
      tagCol = '#67e8f9';
    } else if (fighter.insane) {
      tag = 'INS';
      tagCol = '#e879f9';
    } else if (fighter.blind) {
      tag = 'BLND';
      tagCol = '#fef08a';
    } else if (fighter.broken) {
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
    } else if (fighter.isSentry) {
      tag = 'SNTY';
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
  const key = `${fighter.name}|${fighter.currentWounds}/${fighter.stats.w}|${fighter.condition}|${fighter.activated}|${fighter.actionsRemaining}|${Boolean(fighter.onFire)}|${Boolean(fighter.concussed)}|${Boolean(fighter.webbed)}|${Boolean(fighter.blind)}|${Boolean(fighter.insane)}|${Boolean(fighter.isSentry)}|${Boolean(fighter.aimed)}|${Boolean(fighter.onOverwatch)}|${Boolean(fighter.carryingLoot)}|${Boolean(fighter.stimmed)}|${Boolean(fighter.broken)}|${Boolean(fighter.psychicShroud)}|${Boolean(fighter.disarmed)}|${selected}`;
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

  // Seamless anatomical hip socket ball bridging thigh cleanly into pelvis at every stride & crouch angle
  const hipSocket = new THREE.Mesh(
    geos.jointBall,
    hasUndersuit || isPlateLeg ? darkSteelMat : baseLegMat
  );
  hipSocket.scale.set(0.074 * thickness, 0.078 * thickness, 0.08 * thickness);
  hipSocket.position.set(-side * 0.006, 0.008, 0);
  hipPivot.add(hipSocket);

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

  // Seamless anatomical knee hinge ball + flexible sleeve/undersuit collar preventing gaps at deep bends
  const kneeJointMat =
    hasUndersuit || isPlateLeg || isHazard ? darkSteelMat : baseLegMat;
  const kneeBall = new THREE.Mesh(geos.jointBall, kneeJointMat);
  kneeBall.scale.set(0.058 * thickness, 0.06 * thickness, 0.062 * thickness);
  kneePivot.add(kneeBall);

  const kneeCollar = new THREE.Mesh(geos.jointCollar, kneeJointMat);
  kneeCollar.scale.set(0.057 * thickness, 0.055, 0.06 * thickness);
  kneeCollar.position.y = 0.006;
  kneePivot.add(kneeCollar);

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

  // Seamless ankle hinge ball & boot shaft transition collar bridging shin cleanly into combat boot
  const ankleBall = new THREE.Mesh(geos.jointBall, bootMat);
  ankleBall.scale.set(0.049 * thickness, 0.052, 0.052 * thickness);
  ankleBall.position.y = 0.004;
  const ankleCuff = new THREE.Mesh(geos.jointCollar, isPlateLeg ? armorMat : leatherMat);
  ankleCuff.scale.set(0.052 * thickness, 0.052, 0.054 * thickness);
  ankleCuff.position.y = -0.004;
  anklePivot.add(ankleBall, ankleCuff);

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

  // Seamless anatomical deltoid socket ball & inner clavicle bridge eliminating armpit gaps at all arm raises
  const deltoidCap = new THREE.Mesh(geos.jointBall, upperArmMat);
  deltoidCap.scale.set(0.068 * thickness, 0.074 * thickness, 0.07 * thickness);
  deltoidCap.position.set(-side * 0.012, 0.004, 0);
  const shoulderBridge = new THREE.Mesh(
    geos.jointBall,
    hasUndersuit || isSealedArm ? darkSteelMat : upperArmMat
  );
  shoulderBridge.scale.set(0.06 * thickness, 0.064 * thickness, 0.062 * thickness);
  shoulderBridge.position.set(-side * 0.036, -0.006, 0);
  shoulderPivot.add(deltoidCap, shoulderBridge);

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

  // Seamless anatomical elbow hinge ball & flexible sleeve/undersuit collar bridging upper arm -> forearm
  const elbowJointMat =
    hasUndersuit || isSealedArm ? darkSteelMat : upperArmMat;
  const elbowBall = new THREE.Mesh(geos.jointBall, elbowJointMat);
  elbowBall.scale.set(0.05 * thickness, 0.052 * thickness, 0.052 * thickness);
  elbowPivot.add(elbowBall);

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

  if (foreMat !== upperArmMat || hasUndersuit) {
    const elbowCuff = new THREE.Mesh(
      geos.jointCollar,
      hasUndersuit || isSealedArm ? darkSteelMat : leatherMat
    );
    elbowCuff.scale.set(0.051 * thickness, 0.046, 0.051 * thickness);
    elbowCuff.position.y = -0.012;
    elbowPivot.add(elbowCuff);
  }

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

  // Seamless wrist hinge ball + gauntlet cuff bridging forearm cleanly into gripping hand
  const wristBall = new THREE.Mesh(
    geos.jointBall,
    isSealedArm || isFurnace ? darkSteelMat : bootMat
  );
  wristBall.scale.set(0.036 * thickness, 0.038 * thickness, 0.036 * thickness);
  wristBall.position.y = 0.006;
  const wristCuff = new THREE.Mesh(
    geos.jointCollar,
    isSealedArm || isFurnace ? armorMat : leatherMat
  );
  wristCuff.scale.set(0.04 * thickness, 0.04, 0.04 * thickness);
  wristCuff.position.y = 0.016;
  wristPivot.add(wristBall, wristCuff);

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
  geos: SculptedGeoBank,
  opts?: {
    biomeId?: SectorBiomeId;
    hasRangedWeapon?: boolean;
    totalKills?: number;
    boneMat?: THREE.Material;
    hazardMat?: THREE.Material;
    biomeGlowMat?: THREE.Material;
  }
): THREE.Group {
  const g = new THREE.Group();
  const y = 0.088;

  if (decorIndex === 0) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.28, 16), steelMat);
    pipe.rotation.z = Math.PI / 2;
    pipe.rotation.y = 0.45;
    pipe.position.set(-baseRadius * 0.44, y + 0.03, baseRadius * 0.36);
    const pipe2 = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 12), brassMat);
    pipe2.rotation.z = Math.PI / 2;
    pipe2.rotation.y = 0.45;
    pipe2.position.set(-baseRadius * 0.36, y + 0.02, baseRadius * 0.48);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.012, 8, 16), brassMat);
    ring.rotation.y = 0.45 + Math.PI / 2;
    ring.position.set(-baseRadius * 0.34, y + 0.03, baseRadius * 0.31);
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 0.11), darkMat);
    clamp.rotation.y = 0.45;
    clamp.position.set(-baseRadius * 0.48, y + 0.022, baseRadius * 0.38);
    g.add(pipe, pipe2, ring, clamp);
  } else if (decorIndex === 1) {
    const rockA = new THREE.Mesh(new THREE.DodecahedronGeometry(0.075, 1), darkMat);
    rockA.scale.set(1.2, 0.6, 0.9);
    rockA.position.set(baseRadius * 0.44, y + 0.03, -baseRadius * 0.36);
    const rockB = new THREE.Mesh(new THREE.DodecahedronGeometry(0.048, 1), steelMat);
    rockB.scale.set(1.0, 0.5, 1.1);
    rockB.position.set(baseRadius * 0.3, y + 0.018, -baseRadius * 0.44);
    const rebar = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 8), brassMat);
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
  } else if (decorIndex === 3) {
    const girder = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.032, 0.072), darkMat);
    girder.rotation.y = -0.5;
    girder.position.set(-baseRadius * 0.36, y + 0.016, -baseRadius * 0.36);
    const flange = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.012, 0.105), steelMat);
    flange.rotation.y = -0.5;
    flange.position.set(-baseRadius * 0.36, y + 0.032, -baseRadius * 0.36);
    const skull = new THREE.Mesh(geos.skullCharm, opts?.boneMat ?? steelMat);
    skull.scale.setScalar(1.25);
    skull.position.set(baseRadius * 0.44, y + 0.038, baseRadius * 0.28);
    skull.rotation.set(-0.2, -0.6, 0.2);
    g.add(girder, flange, skull);
  } else {
    const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.022, 16), darkMat);
    hatch.position.set(-baseRadius * 0.36, y + 0.01, -baseRadius * 0.36);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 8, 16), brassMat);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(-baseRadius * 0.36, y + 0.03, -baseRadius * 0.36);
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 8), steelMat);
    spoke.rotation.z = Math.PI / 2;
    spoke.position.set(-baseRadius * 0.36, y + 0.03, -baseRadius * 0.36);
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.026, 0.055), opts?.hazardMat ?? steelMat);
    curb.rotation.y = 0.6;
    curb.position.set(baseRadius * 0.38, y + 0.013, baseRadius * 0.34);
    g.add(hatch, wheel, spoke, curb);
  }

  // Hazard chevron deck curb strip on alternating scenic bases
  if (opts?.hazardMat && decorIndex !== 4) {
    const hazardStrip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.014, 0.052), opts.hazardMat);
    hazardStrip.rotation.y = decorIndex % 2 === 0 ? -0.42 : 0.55;
    hazardStrip.position.set(
      decorIndex % 2 === 0 ? baseRadius * 0.36 : -baseRadius * 0.36,
      y + 0.007,
      decorIndex % 2 === 0 ? -baseRadius * 0.38 : baseRadius * 0.38
    );
    g.add(hazardStrip);
  }

  // Spent brass shell casings scattered on 32mm base for ranged fighters
  if (opts?.hasRangedWeapon) {
    const shellCount = decorIndex === 2 ? 6 : 4;
    for (let i = 0; i < shellCount; i++) {
      const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.036, 8), brassMat);
      shell.rotation.z = Math.PI / 2;
      shell.rotation.y = i * 1.28 + decorIndex * 0.5;
      const angle = 0.65 + i * 0.52 + decorIndex * 0.4;
      const dist = baseRadius * (0.48 + (i % 2) * 0.16);
      shell.position.set(Math.cos(angle) * dist, y + 0.011, Math.sin(angle) * dist);
      g.add(shell);
    }
  }

  // Biome-matched scenic ground accent (puddles, slag cinders, fungal caps, data conduit)
  const biomeId = opts?.biomeId;
  if (opts?.biomeGlowMat && biomeId) {
    if (biomeId === 'sump_docks' || biomeId === 'promethium_refinery') {
      const puddle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.008, 12), opts.biomeGlowMat);
      puddle.scale.set(1.25, 1, 0.8);
      puddle.position.set(-baseRadius * 0.28, y + 0.005, -baseRadius * 0.34);
      g.add(puddle);
    } else if (biomeId === 'slag_foundry') {
      for (let c = 0; c < 3; c++) {
        const ember = new THREE.Mesh(new THREE.DodecahedronGeometry(0.026 + c * 0.006, 0), opts.biomeGlowMat);
        ember.scale.set(1.1, 0.55, 0.9);
        ember.position.set(
          baseRadius * (0.34 - c * 0.11),
          y + 0.012,
          -baseRadius * (0.28 + (c % 2) * 0.14)
        );
        g.add(ember);
      }
    } else if (biomeId === 'fungal_warren') {
      for (let m = 0; m < 3; m++) {
        const stemH = 0.045 + m * 0.018;
        const mx = -baseRadius * 0.44 + m * 0.07;
        const mz = -baseRadius * 0.24 - (m % 2) * 0.08;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.013, stemH, 6), darkMat);
        stem.position.set(mx, y + stemH * 0.5, mz);
        const cap = new THREE.Mesh(
          new THREE.SphereGeometry(0.024 + m * 0.006, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55),
          opts.biomeGlowMat
        );
        cap.position.set(mx, y + stemH, mz);
        g.add(stem, cap);
      }
    } else if (biomeId === 'archeotech_vault') {
      const conduit = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.008, 0.032), opts.biomeGlowMat);
      conduit.rotation.y = 0.75;
      conduit.position.set(-baseRadius * 0.22, y + 0.006, baseRadius * 0.36);
      g.add(conduit);
    } else if (biomeId === 'underhive_bazaar') {
      const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.085, 10), opts.biomeGlowMat);
      canister.rotation.z = 0.18;
      canister.position.set(-baseRadius * 0.44, y + 0.042, -baseRadius * 0.22);
      g.add(canister);
    }
  }

  // Veteran Kill-Tally Brass Notches stamped along the front-right base rim
  const killCount = Math.min(5, Math.max(0, opts?.totalKills ?? 0));
  for (let k = 0; k < killCount; k++) {
    const theta = 0.36 + k * 0.14;
    const notch = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.032, 0.024), brassMat);
    notch.position.set(Math.sin(theta) * baseRadius * 1.01, 0.056, Math.cos(theta) * baseRadius * 1.01);
    notch.rotation.y = theta;
    g.add(notch);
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

  if (rig.machine) {
    // Its arms are its tools; any gun it is given rides on the hull, pointing forward
    const gun = [primary, ...others].find((w) => w && w.category !== 'Melee' && w.category !== 'Grenade');
    if (gun) {
      const mounted = buildWeaponMesh(gun, handle.accentHex, [], isCleanMetal);
      mounted.position.set(0.1, 0.46, 0.4);
      rig.backSlingMount.add(mounted);
    }
    applyDynamicPose(rig, handle.weaponMountRight, handle.weaponMountLeft, primary, false, false);
    return;
  }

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
      backUsed = true;
      if (slung.userData.sculpted) {
        // Lie the weapon flat against the back: guns muzzle down, hafted weapons head up
        slung.scale.setScalar(0.84);
        if (w.category === 'Melee') {
          slung.rotation.z = 0.5;
          slung.position.set(0.06, -0.12, 0);
        } else {
          slung.quaternion
            .setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.55)
            .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, Math.PI / 2)));
          slung.position.set(-0.05, 0.14, 0);
        }
        rig.backSlingMount.add(slung);
        continue;
      }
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
    } else if (w.category === 'Pistol' && !holsterUsed) {
      holsterUsed = true;
      const holster = buildBakedProp('holster', handle.accentHex);
      if (holster) {
        const pistol = buildWeaponMesh(w, handle.accentHex, [], isCleanMetal);
        pistol.scale.setScalar(0.76);
        pistol.position.set(0.02, 0.0, 0.02);
        pistol.rotation.set(Math.PI * 0.5, 0, 0);
        rig.hipHolsterMount.add(holster, pistol);
        continue;
      }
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
    } else if (w.category === 'Melee' && !sheathUsed) {
      sheathUsed = true;
      const sheathed = buildBakedStowedBlade(w, handle.accentHex, isCleanMetal);
      if (sheathed) {
        sheathed.scale.setScalar(0.78);
        sheathed.position.set(-0.02, 0.02, 0.04);
        sheathed.rotation.set(Math.PI - 0.5, 0, 0.12);
        rig.hipSheathMount.add(sheathed);
        continue;
      }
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
  baseAlbedoTex?: THREE.CanvasTexture,
  detailTier: ModelDetailTier = resolveStaticDetailTier(loadModelDetailPref(), 'standard'),
  biomeId?: SectorBiomeId,
  options?: CreateFighterMiniatureOptions
): MiniatureHandle {
  const house = HOUSES[fighter.houseId];
  const baseProfile = HOUSE_PROFILES[fighter.houseId];
  const abhuman = fighter.abhumanLineage;
  const bruteVariant: BruteVariantId | null =
    fighter.role === 'Brute' && !fighter.chaosSpawn
      ? fighter.bruteVariantId || getDefaultBruteForHouse(fighter.houseId)
      : null;

  const bruteProfileOverride: Partial<typeof baseProfile> | null = bruteVariant
    ? bruteVariant === 'ambot'
      ? {
          archetype: 'stocky_squat',
          avgHeight: 1.12,
          avgWidth: 1.48,
          legRatio: 0.78,
          torsoRatio: 1.18,
          shoulderScale: 1.44,
          waistScale: 1.24,
          limbThickness: 1.42,
          headScale: 0.88,
          baseHunch: 0.14,
          armorHex: 0x92400e,
          trimHex: 0xf59e0b,
          accentHex: 0x38bdf8,
          armorRoughness: 0.38,
          armorMetalness: 0.78,
          bareArmsDefault: false,
        }
      : bruteVariant === 'servitor_ogryn'
      ? {
          archetype: 'gene_titan',
          avgHeight: 1.28,
          avgWidth: 1.38,
          legRatio: 0.94,
          torsoRatio: 1.14,
          shoulderScale: 1.38,
          waistScale: 1.18,
          limbThickness: 1.44,
          headScale: 0.92,
          baseHunch: 0.12,
          bareArmsDefault: true,
        }
      : bruteVariant === 'khimerix'
      ? {
          archetype: 'butcher_hulk',
          avgHeight: 1.1,
          avgWidth: 1.24,
          legRatio: 1.04,
          torsoRatio: 1.1,
          shoulderScale: 1.3,
          waistScale: 0.8,
          limbThickness: 1.18,
          headScale: 0.98,
          baseHunch: 0.32,
          bareArmsDefault: true,
          accentHex: 0x4ade80,
          skinPalette: [0x3f4e3c, 0x364434, 0x4c5e47],
        }
      : bruteVariant === 'zerker'
      ? {
          archetype: 'gene_titan',
          avgHeight: 1.34,
          avgWidth: 1.44,
          legRatio: 0.94,
          torsoRatio: 1.18,
          shoulderScale: 1.48,
          waistScale: 1.16,
          limbThickness: 1.48,
          headScale: 0.9,
          baseHunch: 0.18,
          bareArmsDefault: true,
        }
      : bruteVariant === 'arachni_rig'
      ? {
          archetype: 'sleek_tech',
          avgHeight: 1.24,
          avgWidth: 1.26,
          legRatio: 1.06,
          torsoRatio: 1.08,
          shoulderScale: 1.34,
          waistScale: 1.02,
          limbThickness: 1.24,
          headScale: 0.9,
          baseHunch: 0.06,
          armorRoughness: 0.24,
          armorMetalness: 0.82,
          bareArmsDefault: false,
        }
      : bruteVariant === 'stig_shambler'
      ? {
          archetype: 'butcher_hulk',
          avgHeight: 1.24,
          avgWidth: 1.36,
          legRatio: 0.92,
          torsoRatio: 1.16,
          shoulderScale: 1.36,
          waistScale: 1.18,
          limbThickness: 1.36,
          headScale: 0.92,
          baseHunch: 0.24,
          bareArmsDefault: false,
        }
      : bruteVariant === 'piscean_spektor'
      ? {
          archetype: 'tall_gaunt',
          avgHeight: 1.18,
          avgWidth: 1.14,
          legRatio: 0.96,
          torsoRatio: 1.08,
          shoulderScale: 1.12,
          waistScale: 0.94,
          limbThickness: 1.02,
          headScale: 1.06,
          baseHunch: 0.06,
          armorHex: 0x1e293b,
          trimHex: 0x64748b,
          accentHex: 0x22d3ee,
          armorRoughness: 0.26,
          armorMetalness: 0.86,
          bareArmsDefault: false,
        }
      : bruteVariant === 'sanctioner'
      ? {
          archetype: 'riot_armored',
          avgHeight: 1.24,
          avgWidth: 1.38,
          legRatio: 0.92,
          torsoRatio: 1.18,
          shoulderScale: 1.4,
          waistScale: 1.18,
          limbThickness: 1.38,
          headScale: 0.9,
          baseHunch: 0.04,
          armorRoughness: 0.28,
          armorMetalness: 0.78,
          bareArmsDefault: false,
        }
      : bruteVariant === 'orlock_lugger'
      ? {
          archetype: 'stocky_squat',
          avgHeight: 1.18,
          avgWidth: 1.46,
          legRatio: 0.84,
          torsoRatio: 1.2,
          shoulderScale: 1.42,
          waistScale: 1.22,
          limbThickness: 1.38,
          headScale: 0.9,
          baseHunch: 0.1,
          armorHex: 0x3f3f46,
          trimHex: 0xf59e0b,
          armorRoughness: 0.42,
          armorMetalness: 0.74,
          bareArmsDefault: false,
        }
      : bruteVariant === 'corpse_harvester'
      ? {
          archetype: 'butcher_hulk',
          avgHeight: 1.32,
          avgWidth: 1.42,
          legRatio: 0.96,
          torsoRatio: 1.18,
          shoulderScale: 1.46,
          waistScale: 1.12,
          limbThickness: 1.44,
          headScale: 0.94,
          baseHunch: 0.22,
          armorHex: 0x7f1d1d,
          trimHex: 0xd97706,
          bareArmsDefault: true,
        }
      : bruteVariant === 'arthromite_duneskuttler'
      ? {
          archetype: 'butcher_hulk',
          avgHeight: 1.14,
          avgWidth: 1.36,
          legRatio: 0.9,
          torsoRatio: 1.16,
          shoulderScale: 1.38,
          waistScale: 0.88,
          limbThickness: 1.24,
          headScale: 0.96,
          baseHunch: 0.34,
          armorHex: 0x78350f,
          trimHex: 0xd97706,
          accentHex: 0x84cc16,
          armorRoughness: 0.3,
          armorMetalness: 0.56,
          bareArmsDefault: false,
        }
      : bruteVariant === 'genestealer_aberrant'
      ? {
          archetype: 'gene_titan',
          avgHeight: 1.26,
          avgWidth: 1.38,
          legRatio: 0.94,
          torsoRatio: 1.16,
          shoulderScale: 1.42,
          waistScale: 1.08,
          limbThickness: 1.4,
          headScale: 0.96,
          baseHunch: 0.26,
          skinPalette: [0x6d5d7a, 0x5d4c6b, 0x7c6a8a],
          bareArmsDefault: true,
        }
      : bruteVariant === 'chaos_spawn_brute'
      ? {
          archetype: 'butcher_hulk',
          avgHeight: 1.28,
          avgWidth: 1.4,
          legRatio: 0.92,
          torsoRatio: 1.18,
          shoulderScale: 1.44,
          waistScale: 1.0,
          limbThickness: 1.34,
          headScale: 1.04,
          baseHunch: 0.3,
          skinPalette: [0x6b2c3e, 0x542233, 0x7f364b],
          accentHex: 0xc084fc,
          bareArmsDefault: true,
        }
      : bruteVariant === 'outcast_mutated_ogryn'
      ? {
          archetype: 'gene_titan',
          avgHeight: 1.3,
          avgWidth: 1.4,
          legRatio: 0.94,
          torsoRatio: 1.16,
          shoulderScale: 1.4,
          waistScale: 1.18,
          limbThickness: 1.44,
          headScale: 0.92,
          baseHunch: 0.14,
          bareArmsDefault: true,
        }
      : {
          archetype: 'stocky_squat',
          avgHeight: 1.14,
          avgWidth: 1.46,
          legRatio: 0.82,
          torsoRatio: 1.2,
          shoulderScale: 1.44,
          waistScale: 1.24,
          limbThickness: 1.44,
          headScale: 0.94,
          baseHunch: 0.06,
          armorRoughness: 0.34,
          armorMetalness: 0.82,
          bareArmsDefault: false,
        }
    : null;

  const profile: typeof baseProfile = bruteProfileOverride
    ? { ...baseProfile, ...bruteProfileOverride }
    : abhuman === 'beastman'
      ? {
          ...baseProfile,
          archetype: 'butcher_hulk',
          avgHeight: 1.09,
          avgWidth: 1.12,
          legRatio: 1.03,
          torsoRatio: 1.04,
          shoulderScale: 1.18,
          waistScale: 0.94,
          limbThickness: 1.16,
          headScale: 0.96,
          baseHunch: 0.14,
          bareArmsDefault: true,
          skinPalette: [0x7a573e, 0x694833, 0x8a6449, 0x5c3e2b],
          hairPalette: [0x291c14, 0x1c1917, 0x452715],
        }
      : abhuman === 'ogryn'
      ? {
          ...baseProfile,
          archetype: 'gene_titan',
          avgHeight: 1.32,
          avgWidth: 1.38,
          legRatio: 0.94,
          torsoRatio: 1.14,
          shoulderScale: 1.36,
          waistScale: 1.18,
          limbThickness: 1.42,
          headScale: 0.92,
          baseHunch: 0.1,
          bareArmsDefault: true,
          skinPalette: [0xc6987b, 0xb8896d, 0xd4a88c, 0xa87a60],
          hairPalette: [0x292524, 0x44403c, 0x57534e],
        }
      : abhuman === 'squat'
      ? {
          ...baseProfile,
          archetype: 'stocky_squat',
          avgHeight: 0.85,
          avgWidth: 1.06,
          legRatio: 0.78,
          torsoRatio: 1.05,
          shoulderScale: 1.24,
          waistScale: 1.14,
          limbThickness: 1.26,
          headScale: 1.04,
          baseHunch: 0.03,
          bareArmsDefault: false,
          hairPalette: [0xb45309, 0x92400e, 0x64748b, 0xd97706, 0x3f3f46, 0xe2e8f0],
        }
      : abhuman === 'ratling'
      ? {
          ...baseProfile,
          archetype: 'desert_stalker',
          avgHeight: 0.72,
          avgWidth: 0.82,
          legRatio: 0.72,
          torsoRatio: 0.92,
          shoulderScale: 0.88,
          waistScale: 0.92,
          limbThickness: 0.86,
          headScale: 1.12,
          baseHunch: 0.08,
          bareArmsDefault: false,
        }
      : baseProfile;
  const geos = getSculptGeo(detailTier);
  const isLowDetail = detailTier === 'low';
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

  const roleHeight =
    bruteVariant || (isBruteRole && abhuman === 'ogryn')
      ? 1.04
      : isBruteRole
      ? 1.3
      : isLeader
      ? 1.13
      : isChampion
      ? 1.07
      : isSpecialist
      ? 1.03
      : isProspect
      ? 0.96
      : isJuve
      ? 0.86
      : 1.0;
  const roleWidth =
    bruteVariant || (isBruteRole && abhuman === 'ogryn')
      ? 1.04
      : isBruteRole
      ? 1.24
      : isLeader
      ? 1.09
      : isChampion
      ? 1.08
      : isProspect
      ? 0.92
      : isJuve
      ? 0.86
      : 1.0;

  const heightScale =
    profile.avgHeight * (rigStyle?.heightMult ?? 1.0) * roleHeight * traits.heightMult;
  const widthScale =
    profile.avgWidth * (rigStyle?.widthMult ?? 1.0) * roleWidth * traits.widthMult;

  const baseRadius =
    bruteVariant === 'ambot' || bruteVariant === 'exo_driller'
      ? 0.64
      : isBruteRole || abhuman === 'ogryn'
      ? 0.56
      : isLeader
      ? 0.48
      : isChampion
      ? 0.44
      : isSpecialist
      ? 0.41
      : isProspect
      ? 0.38
      : isJuve
      ? 0.36
      : profile.avgWidth > 1.2
      ? 0.44
      : 0.4;

  // --- SHARED PER-FIGHTER CLOTH FLOW SHADER UNIFORMS (ZERO ALLOCATION IN FRAME LOOP) ---
  const clothUniforms: ClothUniformSet = {
    uClothTime: { value: 0 },
    uClothWind: { value: isLowDetail ? 0.0 : 0.24 },
    uClothStride: { value: 0 },
    uClothTurn: { value: 0 },
    uClothPhase: { value: (traits.poseSeed % 360) * 0.01745 },
  };
  const clothRig: MiniatureClothRig = {
    uniforms: clothUniforms,
    capeBaseRotX: -0.02,
    coatBaseRotX: 0,
    frontTabardBaseRotX: -0.03,
    backTabardBaseRotX: -0.04,
    smoothStride: 0,
    smoothTurn: 0,
    smoothKick: 0,
    lastYaw: fighter.facing,
    yawInitialized: false,
    capeVelX: 0,
    capeVelZ: 0,
    capeLowerVelX: 0,
    capeLowerVelZ: 0,
    tailLVelX: 0,
    tailLVelZ: 0,
    tailRVelX: 0,
    tailRVelZ: 0,
  };
  const clothPivots: THREE.Group[] = [];
  const detailPropsNodes: THREE.Object3D[] = [];

  // --- TABLETOP PAINT SHADER v4 ('EAVY METAL ZENITHAL + METALLIC EDGE-CHIPPING + RECESS WASH + BIOME BOOT GRIME) ---
  // Injects crisp zenithal sculpt contrast, metallic/drybrush edge-wear, Nuln/Agrax cavity wash, biome-tinted boot dust,
  // roughness edge contrast, team-keyed Fresnel rim, and optional GPU cloth ripple with ZERO extra draw calls.
  const biomeProfile = getBiomeProfile(biomeId);
  const injuryCount = fighter.lastingInjuries?.length ?? 0;
  const totalKills = (fighter.careerKills ?? 0) + (fighter.killsThisBattle ?? 0);
  const veteranTier: 0 | 1 | 2 =
    (fighter.advances ?? 0) >= 2 || fighter.xp >= 10 || totalKills >= 3
      ? 2
      : (fighter.advances ?? 0) >= 1 || fighter.xp >= 5 || totalKills >= 1
      ? 1
      : 0;
  const battleScarLevel: 0 | 1 | 2 = injuryCount > 0 ? 2 : veteranTier >= 1 ? 1 : 0;
  const wearLevel = Math.min(1.0, 0.3 + veteranTier * 0.25 + injuryCount * 0.28);
  const [grimeR, grimeG, grimeB] = biomeProfile.grimeHex;
  const grimeVecLiteral = `vec3(${grimeR.toFixed(3)}, ${grimeG.toFixed(3)}, ${grimeB.toFixed(3)})`;

  const isPlayerTeam = fighter.team === 'player';
  const teamRimHigh = isPlayerTeam ? 'vec3(1.00, 0.80, 0.42)' : 'vec3(1.00, 0.42, 0.46)';
  const teamRimLow = isPlayerTeam ? 'vec3(0.36, 0.72, 0.96)' : 'vec3(0.62, 0.28, 0.42)';

  const applyMiniPaintShader = (
    mat: THREE.MeshStandardMaterial,
    zenStrength = 0.46,
    edgeStrength = 0.64,
    rimStrength = 0.34,
    isFlowingCloth = false,
    isMetallicWear = false
  ): THREE.MeshStandardMaterial => {
    mat.vertexColors = true;
    const teamTag = isPlayerTeam ? 'p' : 'r';
    const tierTag = isLowDetail ? 'lo' : 'hi';
    const clothTag = isFlowingCloth && !isLowDetail ? 'cloth' : 'rigid';
    const metalTag = isMetallicWear ? 'm' : 'n';
    const wearTag = Math.round(wearLevel * 10);
    const biomeTag = biomeId ?? 'def';
    const key = `mini_paint_v4_${tierTag}_${teamTag}_${clothTag}_${metalTag}_${wearTag}_${biomeTag}_${Math.round(zenStrength * 100)}_${Math.round(edgeStrength * 100)}_${Math.round(rimStrength * 100)}`;
    mat.customProgramCacheKey = () => key;
    mat.onBeforeCompile = (shader) => {
      const enableClothWave = isFlowingCloth && !isLowDetail;
      if (enableClothWave) {
        shader.uniforms.uClothTime = clothUniforms.uClothTime;
        shader.uniforms.uClothWind = clothUniforms.uClothWind;
        shader.uniforms.uClothStride = clothUniforms.uClothStride;
        shader.uniforms.uClothTurn = clothUniforms.uClothTurn;
        shader.uniforms.uClothPhase = clothUniforms.uClothPhase;
      }

      const clothVertUniforms = enableClothWave
        ? `uniform float uClothTime;
uniform float uClothWind;
uniform float uClothStride;
uniform float uClothTurn;
uniform float uClothPhase;`
        : '';

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
${clothVertUniforms}
varying vec3 vMiniWorldNormal;
varying vec3 vMiniViewPos;
varying float vMiniWorldY;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
vMiniWorldNormal = normalize((modelMatrix * vec4(objectNormal, 0.0)).xyz);
vMiniViewPos = -mvPosition.xyz;
vMiniWorldY = (modelMatrix * vec4(transformed, 1.0)).y;`
        );

      if (enableClothWave) {
        shader.vertexShader = shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
{
  // uv.y = 1.0 at pinned clasps/waist/crossbar -> 0.0 at free bottom hem/tips
  float clothFlow = clamp(1.0 - uv.y, 0.0, 1.0);
  float clothFlowSq = clothFlow * clothFlow;
  float cPhase = uClothTime * (2.8 + uClothStride * 3.6) + uClothPhase + position.x * 7.2 - position.y * 5.6;
  float w1 = sin(cPhase);
  float w2 = sin(cPhase * 1.9 + 1.4 + position.z * 6.5) * 0.45;
  float gust = (0.45 + 0.55 * sin(uClothTime * 1.05 + uClothPhase * 1.9)) * uClothWind;
  float cAmp = (0.017 * gust + 0.032 * uClothStride) * clothFlowSq;
  transformed.z += (w1 + w2) * cAmp;
  transformed.x += (w1 * 0.55 + w2 * 0.35) * cAmp + uClothTurn * 0.075 * clothFlowSq;
  transformed.y += abs(w1) * cAmp * 0.22;
}`
        );
      }

      const wearEdgeBoost = (0.24 + wearLevel * 0.22).toFixed(3);
      const grimeStrength = (0.22 + wearLevel * 0.16).toFixed(3);
      const edgeTintCode = isMetallicWear
        ? `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.80, 0.84), clamp(edgeHighlight * ${wearEdgeBoost}, 0.0, 0.62));`
        : `diffuseColor.rgb += vec3(edgeHighlight * 0.24);`;

      const colorSnippet = isLowDetail
        ? `#include <color_fragment>
{
  vec3 miniWN = normalize(vMiniWorldNormal);
  float zen = clamp(miniWN.y * 0.5 + 0.5, 0.0, 1.0);
  float zenMul = mix(1.0 - ${zenStrength.toFixed(3)} * 0.50, 1.0 + ${zenStrength.toFixed(3)} * 0.34, smoothstep(0.14, 0.90, zen));
  float deckH = mod(max(0.0, vMiniWorldY + 0.02), 1.65);
  float bootGrime = (1.0 - smoothstep(0.08, 0.46, deckH)) * ${grimeStrength};
  diffuseColor.rgb = mix(diffuseColor.rgb * zenMul, ${grimeVecLiteral}, bootGrime * 0.65);
}`
        : `#include <color_fragment>
float miniEdgeChip = 0.0;
float miniBootGrime = 0.0;
{
  vec3 miniWN = normalize(vMiniWorldNormal);
  float zen = clamp(miniWN.y * 0.5 + 0.5, 0.0, 1.0);
  float zenMul = mix(1.0 - ${zenStrength.toFixed(3)} * 0.54, 1.0 + ${zenStrength.toFixed(3)} * 0.38, smoothstep(0.14, 0.88, zen));
  vec3 dNdx = dFdx(miniWN);
  vec3 dNdy = dFdy(miniWN);
  float curv = clamp((length(dNdx) + length(dNdy)) * 1.28, 0.0, 1.0);
  float edgeHighlight = smoothstep(0.14, 0.62, curv) * ${edgeStrength.toFixed(3)} * (0.48 + 0.52 * zen);
  miniEdgeChip = edgeHighlight;
  float cavityShade = smoothstep(0.04, 0.32, curv) * (1.0 - zen) * ${edgeStrength.toFixed(3)} * 0.48;
  // Nuln/Agrax warm-dark recess wash
  diffuseColor.rgb = mix(diffuseColor.rgb * zenMul, diffuseColor.rgb * vec3(0.32, 0.26, 0.22), clamp(cavityShade, 0.0, 0.68));
  ${edgeTintCode}
  // Biome-tinted dust & sump grime rising softly from boots up to knees
  float deckH = mod(max(0.0, vMiniWorldY + 0.02), 1.65);
  miniBootGrime = (1.0 - smoothstep(0.08, 0.44, deckH)) * ${grimeStrength} * (0.65 + 0.35 * (1.0 - zen));
  diffuseColor.rgb = mix(diffuseColor.rgb, ${grimeVecLiteral}, clamp(miniBootGrime, 0.0, 0.52));
}`;

      const roughSnippet = isLowDetail
        ? `#include <roughnessmap_fragment>`
        : `#include <roughnessmap_fragment>
{
  roughnessFactor = clamp(roughnessFactor * (1.0 - miniEdgeChip * ${isMetallicWear ? '0.38' : '0.16'}), 0.14, 1.0);
  roughnessFactor = mix(roughnessFactor, 0.94, clamp(miniBootGrime * 0.85, 0.0, 0.72));
}`;

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vMiniWorldNormal;
varying vec3 vMiniViewPos;
varying float vMiniWorldY;`
        )
        .replace('#include <color_fragment>', colorSnippet)
        .replace('#include <roughnessmap_fragment>', roughSnippet)
        .replace(
          '#include <dithering_fragment>',
          `{
  vec3 miniVD = normalize(vMiniViewPos);
  float rimDot = 1.0 - clamp(abs(dot(normalize(vNormal), miniVD)), 0.0, 1.0);
  float miniRim = pow(rimDot, 2.5) * ${rimStrength.toFixed(3)};
  gl_FragColor.rgb += mix(${teamRimLow}, ${teamRimHigh}, clamp(vMiniWorldNormal.y * 0.5 + 0.5, 0.0, 1.0)) * miniRim;
}
#include <dithering_fragment>`
        );
    };
    return mat;
  };

  // --- CURATED HIGH-CONTRAST HOUSE PBR MATERIALS WITH TANGENT-SPACE NORMAL MAPS & MINIATURE SHADING ---
  const surf = getSurfaceTextureBank();
  const baseArmorHex = rigStyle?.armorHex ?? profile.armorHex;
  const baseTrimHex = rigStyle?.trimHex ?? profile.trimHex;
  const baseAccentHex = rigStyle?.accentHex ?? profile.accentHex;
  const isCleanMetal = isSpyrer || fighter.houseId === 'enforcers' || fighter.houseId === 'vansaar';
  const isOrlock = fighter.houseId === 'orlock';
  const orlockHasHazard = isOrlock && (traits.poseSeed % 10) < 6;

  const baseArmorRough = isSpyrer
    ? 0.2
    : armorKind === 'carapace' || armorKind === 'squat_carapace'
    ? Math.max(0.22, profile.armorRoughness - 0.1)
    : armorKind === 'furnace'
    ? 0.42
    : profile.armorRoughness;
  const baseArmorMetal = isSpyrer
    ? 0.9
    : armorKind === 'furnace' || armorKind === 'carapace' || armorKind === 'squat_carapace'
    ? Math.min(0.88, profile.armorMetalness + 0.12)
    : profile.armorMetalness;

  const armorMat = applyMiniPaintShader(
    new THREE.MeshStandardMaterial({
      color: isCleanMetal
        ? jitterHex(baseArmorHex, 0.015, 0.06, 0.04, rng)
        : jitterHex(baseArmorHex, 0.015, 0.06, 0.04, rng).lerp(new THREE.Color(0x2e2a25), 0.06),
      map: surf.armorMap,
      normalMap: surf.armorNormal,
      roughnessMap: surf.armorRoughness,
      normalScale: new THREE.Vector2(isSpyrer ? 0.55 : isCleanMetal ? 0.95 : 1.18, isSpyrer ? 0.55 : isCleanMetal ? 0.95 : 1.18),
      roughness: isCleanMetal ? Math.min(0.65, baseArmorRough + 0.14) : Math.min(0.88, baseArmorRough + 0.2),
      metalness: isCleanMetal ? baseArmorMetal : Math.min(0.86, baseArmorMetal * 0.92),
    }),
    0.48,
    0.78,
    0.36,
    false,
    true
  );
  const meshWeaveMat = applyMiniPaintShader(
    new THREE.MeshStandardMaterial({
      color: jitterHex(baseArmorHex, 0.015, 0.06, 0.04, rng).lerp(
        new THREE.Color(isCleanMetal ? 0x526072 : 0x3b3d42),
        0.28
      ),
      map: surf.fabricMap,
      normalMap: surf.fabricNormal,
      roughnessMap: surf.fabricRoughness,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughness: isCleanMetal ? 0.54 : 0.72,
      metalness: isCleanMetal ? 0.54 : 0.4,
    }),
    0.46,
    0.68,
    0.32
  );
  const trimMat = applyMiniPaintShader(
    new THREE.MeshStandardMaterial({
      color:
        isCorpseGrinder || isCleanMetal
          ? jitterHex(baseTrimHex, 0.015, 0.05, 0.04, rng)
          : jitterHex(baseTrimHex, 0.015, 0.05, 0.04, rng).lerp(new THREE.Color(0x4a3b26), 0.08),
      map: isCorpseGrinder ? surf.armorMap : surf.metalMap,
      normalMap: isCorpseGrinder ? surf.armorNormal : surf.metalNormal,
      roughnessMap: isCorpseGrinder ? surf.armorRoughness : surf.metalRoughness,
      normalScale: new THREE.Vector2(isCleanMetal ? 0.85 : 1.12, isCleanMetal ? 0.85 : 1.12),
      roughness: isCorpseGrinder ? 0.72 : isCleanMetal ? 0.36 : 0.5,
      metalness: isCorpseGrinder ? 0.22 : isCleanMetal ? 0.9 : 0.8,
    }),
    0.42,
    0.84,
    0.4,
    false,
    !isCorpseGrinder
  );
  const clothMat = applyMiniPaintShader(
    new THREE.MeshStandardMaterial({
      color: jitterHex(profile.clothHex, 0.022, 0.08, 0.055, rng),
      map: surf.fabricMap,
      normalMap: surf.fabricNormal,
      roughnessMap: surf.fabricRoughness,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughness: 0.94,
      metalness: 0.04,
    }),
    0.52,
    0.6,
    0.3
  );
  // GPU-animated flowing cloth variants (capes, split longcoats, tabards, sashes, aprons, banners)
  const flowingClothMat = applyMiniPaintShader(
    new THREE.MeshStandardMaterial({
      color: clothMat.color.clone(),
      map: surf.fabricMap,
      normalMap: surf.fabricNormal,
      roughnessMap: surf.fabricRoughness,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughness: 0.94,
      metalness: 0.04,
    }),
    0.52,
    0.6,
    0.32,
    true
  );
  const flowingBannerMat = applyMiniPaintShader(
    new THREE.MeshStandardMaterial({
      color: armorMat.color.clone(),
      map: surf.fabricMap,
      normalMap: surf.fabricNormal,
      roughnessMap: surf.fabricRoughness,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughness: 0.82,
      metalness: 0.14,
    }),
    0.48,
    0.66,
    0.36,
    true
  );
  const flowingPennantMat = applyMiniPaintShader(
    new THREE.MeshStandardMaterial({
      color: baseAccentHex,
      emissive: baseAccentHex,
      emissiveIntensity: 0.42,
      map: surf.fabricMap,
      normalMap: surf.fabricNormal,
      roughnessMap: surf.fabricRoughness,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughness: 0.72,
      metalness: 0.15,
    }),
    0.44,
    0.58,
    0.38,
    true
  );
  const leatherMat = applyMiniPaintShader(
    new THREE.MeshStandardMaterial({
      color: jitterHex(profile.leatherHex, 0.018, 0.07, 0.05, rng),
      map: surf.leatherMap,
      normalMap: surf.leatherNormal,
      roughnessMap: surf.leatherRoughness,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughness: 0.86,
      metalness: 0.12,
    }),
    0.48,
    0.66,
    0.3
  );
  const accentMat = new THREE.MeshStandardMaterial({
    color: baseAccentHex,
    emissive: baseAccentHex,
    emissiveIntensity: isSpyrer ? 1.65 : 1.4,
    roughness: 0.2,
    metalness: 0.3,
  });
  const skinColorObj = jitterHex(traits.skinHex, 0.01, 0.04, 0.035, rng);
  const skinMat = applyMiniPaintShader(
    new THREE.MeshStandardMaterial({
      color: skinColorObj,
      map: surf.skinMap,
      normalMap: surf.skinNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.66,
      metalness: 0.03,
    }),
    0.52,
    0.44,
    0.26
  );
  const faceSkinMat = applyMiniPaintShader(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: getPortraitFaceTexture(
        fighter.houseId,
        skinColorObj.getHex(),
        traits.hairHex,
        baseAccentHex,
        traits.headVariant,
        detailTier,
        battleScarLevel
      ),
      normalMap: surf.skinNormal,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughness: 0.62,
      metalness: 0.03,
    }),
    0.46,
    0.34,
    0.24
  );
  const hairMat = applyMiniPaintShader(
    new THREE.MeshStandardMaterial({
      color: jitterHex(traits.hairHex, 0.02, 0.06, 0.05, rng),
      normalMap: surf.fabricNormal,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughness: 0.58,
      metalness: 0.1,
    }),
    0.5,
    0.68,
    0.34
  );
  const bootMat = applyMiniPaintShader(
    new THREE.MeshStandardMaterial({
      color: 0x1b2028,
      map: surf.leatherMap,
      normalMap: surf.leatherNormal,
      roughnessMap: surf.leatherRoughness,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughness: isCleanMetal ? 0.64 : 0.82,
      metalness: isCleanMetal ? 0.32 : 0.2,
    }),
    0.44,
    0.68,
    0.28
  );
  const steelMat = applyMiniPaintShader(
    new THREE.MeshStandardMaterial({
      color: isCleanMetal
        ? profile.metalHex
        : new THREE.Color(profile.metalHex).lerp(new THREE.Color(0x646870), 0.18),
      map: surf.metalMap,
      normalMap: surf.metalNormal,
      roughnessMap: surf.metalRoughness,
      normalScale: new THREE.Vector2(isCleanMetal ? 0.9 : 1.2, isCleanMetal ? 0.9 : 1.2),
      roughness: isCleanMetal ? 0.38 : 0.56,
      metalness: isCleanMetal ? 0.88 : 0.76,
    }),
    0.4,
    0.84,
    0.38,
    false,
    true
  );
  const darkSteelMat = applyMiniPaintShader(
    new THREE.MeshStandardMaterial({
      color: isCleanMetal ? 0x262d38 : 0x24262b,
      map: surf.metalMap,
      normalMap: surf.metalNormal,
      roughnessMap: surf.metalRoughness,
      normalScale: new THREE.Vector2(isCleanMetal ? 0.95 : 1.22, isCleanMetal ? 0.95 : 1.22),
      roughness: isCleanMetal ? 0.48 : 0.68,
      metalness: isCleanMetal ? 0.8 : 0.62,
    }),
    0.44,
    0.78,
    0.34,
    false,
    true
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
  const flowingCawdorPatchMat = isCawdor
    ? applyMiniPaintShader(
        new THREE.MeshStandardMaterial({
          color: cawdorRagPatchMat.color.clone(),
          map: surf.fabricMap,
          normalMap: surf.fabricNormal,
          normalScale: new THREE.Vector2(1.4, 1.4),
          roughness: 0.95,
          metalness: 0.02,
        }),
        0.52,
        0.64,
        0.24,
        true
      )
    : flowingClothMat;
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
  const flowingCawdorSootMat = isCawdor
    ? applyMiniPaintShader(
        new THREE.MeshStandardMaterial({
          color: cawdorSootRagMat.color.clone(),
          map: surf.fabricMap,
          normalMap: surf.fabricNormal,
          normalScale: new THREE.Vector2(1.45, 1.45),
          roughness: 0.96,
          metalness: 0.02,
        }),
        0.52,
        0.66,
        0.24,
        true
      )
    : flowingClothMat;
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

  const baseHazardMat = new THREE.MeshStandardMaterial({
    map: getHazardStripeTexture(),
    roughness: 0.62,
    metalness: 0.28,
  });
  const baseBiomeGlowMat = new THREE.MeshStandardMaterial({
    color: biomeProfile.sumpColor,
    emissive: biomeProfile.sumpColor,
    emissiveIntensity: biomeId === 'underhive_bazaar' ? 0.45 : 0.95,
    roughness: 0.28,
    metalness: 0.25,
  });
  const hasRangedWeapon = fighter.weapons.some(
    (w) => w.category === 'Ranged' || w.category === 'Pistol' || w.category === 'Heavy'
  );
  const baseDecorGroup = isLowDetail
    ? new THREE.Group()
    : buildBaseStorytelling(
        traits.baseDecor,
        baseRadius,
        steelMat,
        trimMat,
        darkSteelMat,
        geos,
        {
          biomeId,
          hasRangedWeapon,
          totalKills,
          boneMat,
          hazardMat: baseHazardMat,
          biomeGlowMat: baseBiomeGlowMat,
        }
      );
  group.add(baseDecorGroup);
  if (!isLowDetail) {
    detailPropsNodes.push(baseDecorGroup);
  }

  const teamRim = new THREE.Mesh(
    new THREE.TorusGeometry(baseRadius * 1.01, 0.024, isLowDetail ? 10 : 18, isLowDetail ? 32 : 64),
    new THREE.MeshStandardMaterial({
      color: fighter.team === 'player' ? 0x38bdf8 : 0xf43f5e,
      emissive: fighter.team === 'player' ? 0x0369a1 : 0x9f1239,
      emissiveIntensity: 0.9,
      roughness: 0.28,
    })
  );
  teamRim.rotation.x = Math.PI / 2;
  teamRim.position.y = 0.032;
  group.add(teamRim);

  // Front-facing tactical chevron notch on base bevel (+Z) for instant facing readability at tabletop zoom
  const facingChevron = new THREE.Mesh(
    new THREE.ConeGeometry(0.068, 0.11, 3),
    new THREE.MeshStandardMaterial({
      color: fighter.team === 'player' ? 0xfbbf24 : 0xfb7185,
      emissive: fighter.team === 'player' ? 0xd97706 : 0xe11d48,
      emissiveIntensity: 0.75,
      roughness: 0.3,
    })
  );
  facingChevron.rotation.x = Math.PI / 2;
  facingChevron.scale.set(1.0, 1.0, 0.35);
  facingChevron.position.set(0, 0.056, baseRadius * 1.02);
  group.add(facingChevron);

  // Tabletop Tier Rank Rim Accents on the Base Bevel — tailored to each faction's aesthetic!
  const rankHouse = fighter.houseId;
  const isIndustrialBase = rankHouse === 'orlock' || rankHouse === 'squats' || rankHouse === 'genestealer';
  const isTechBase =
    rankHouse === 'vansaar' || rankHouse === 'enforcers' || rankHouse === 'spyrers' || rankHouse === 'delaque';
  const isBrutalBase =
    rankHouse === 'goliath' ||
    rankHouse === 'corpsegrinder' ||
    rankHouse === 'chaos_helot' ||
    rankHouse === 'cawdor';

  if (isLeader) {
    const bossRimMat =
      rankHouse === 'orlock'
        ? baseHazardMat
        : isBrutalBase
        ? darkSteelMat
        : isTechBase
        ? steelMat
        : trimMat;
    const bossRim = new THREE.Mesh(
      new THREE.TorusGeometry(baseRadius * 0.965, 0.018, 10, isLowDetail ? 28 : 48),
      bossRimMat
    );
    bossRim.rotation.x = Math.PI / 2;
    bossRim.position.y = 0.098;
    group.add(bossRim);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      if (isIndustrialBase) {
        const lug = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.024, 6), trimMat);
        lug.position.set(Math.cos(a) * baseRadius * 0.96, 0.112, Math.sin(a) * baseRadius * 0.96);
        group.add(lug);
      } else if (isTechBase) {
        const node = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.018, 0.022), accentMat);
        node.position.set(Math.cos(a) * baseRadius * 0.96, 0.112, Math.sin(a) * baseRadius * 0.96);
        node.rotation.y = -a + Math.PI / 2;
        group.add(node);
      } else if (isBrutalBase) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.064, 6), trimMat);
        spike.position.set(Math.cos(a) * baseRadius * 0.99, 0.114, Math.sin(a) * baseRadius * 0.99);
        spike.rotation.z = -Math.PI / 2;
        spike.rotation.y = -a;
        group.add(spike);
      } else {
        const stud = new THREE.Mesh(new THREE.OctahedronGeometry(0.026, 0), trimMat);
        stud.position.set(Math.cos(a) * baseRadius * 0.96, 0.112, Math.sin(a) * baseRadius * 0.96);
        group.add(stud);
      }
    }
  } else if (isChampion) {
    const champRim = new THREE.Mesh(
      new THREE.TorusGeometry(baseRadius * 0.965, 0.013, 8, isLowDetail ? 24 : 44),
      rankHouse === 'orlock' ? baseHazardMat : isBrutalBase ? darkSteelMat : steelMat
    );
    champRim.rotation.x = Math.PI / 2;
    champRim.position.y = 0.096;
    group.add(champRim);
    for (const side of [-1, 1] as const) {
      if (isIndustrialBase) {
        const hex = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.022, 6), trimMat);
        hex.position.set(side * baseRadius * 0.95, 0.108, 0);
        group.add(hex);
      } else if (isTechBase) {
        const pip = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.018, 0.044), accentMat);
        pip.position.set(side * baseRadius * 0.95, 0.106, 0);
        group.add(pip);
      } else if (isBrutalBase) {
        const spk = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.052, 6), trimMat);
        spk.position.set(side * baseRadius * 0.98, 0.108, 0);
        spk.rotation.z = side * -Math.PI / 2;
        group.add(spk);
      } else {
        const pip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.024, 0.032), trimMat);
        pip.position.set(side * baseRadius * 0.95, 0.106, 0);
        group.add(pip);
      }
    }
  } else if (isSpecialist) {
    for (const side of [-1, 1] as const) {
      const techPip = new THREE.Mesh(
        isIndustrialBase
          ? new THREE.CylinderGeometry(0.022, 0.022, 0.022, 8)
          : new THREE.BoxGeometry(isTechBase ? 0.052 : 0.042, 0.018, 0.024),
        accentMat
      );
      techPip.position.set(side * baseRadius * 0.42, 0.098, baseRadius * 0.87);
      techPip.rotation.y = side * -0.45;
      group.add(techPip);
    }
  } else if (isProspect) {
    for (const side of [-1, 1] as const) {
      const wing = new THREE.Mesh(
        new THREE.ConeGeometry(isBrutalBase ? 0.026 : 0.034, isTechBase ? 0.10 : 0.085, isBrutalBase ? 4 : 3),
        rankHouse === 'orlock' ? baseHazardMat : isBrutalBase ? trimMat : accentMat
      );
      wing.rotation.x = Math.PI / 2;
      wing.rotation.z = side * 0.48;
      wing.scale.set(1, 1, 0.32);
      wing.position.set(side * baseRadius * 0.34, 0.068, baseRadius * 0.94);
      group.add(wing);
    }
  }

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

  const customMiniMats: CustomMiniMaterialSet = {
    armorMat,
    clothMat,
    flowingClothMat,
    skinMat,
    steelMat,
    darkSteelMat,
    trimMat,
    leatherMat,
    boneMat,
    accentMat,
    cawdorFlameMat,
    hoodGeo: geos.sculptedHood,
    tatteredStripGeo: geos.tatteredClothStrip,
    respiratorGeo: geos.sculptedRespirator,
  };

  // --- BESPOKE NON-HUMANOID BRUTE BRANCH (Piscean Spektor, Khimerix, Arthromite Duneskuttler) ---
  const nonHumanoidBrute = isTrueNonHumanoidBrute(bruteVariant) ? bruteVariant : null;
  if (nonHumanoidBrute) {
    const built = buildNonHumanoidBruteBody({
      bruteVariant: nonHumanoidBrute,
      bodyPivot,
      mats: customMiniMats,
      detailTier,
    });

    if (fighter.exoticBeast) {
      const petMesh = buildExoticBeastMesh(fighter.exoticBeast, baseAccentHex, detailTier);
      petMesh.position.set(0.64, 0.08, -0.24);
      group.add(petMesh);
    }

    const woundPips: THREE.Mesh[] = [];
    const totalW = Math.max(1, fighter.stats.w);
    const pipY = (built.topHeight + 0.42) * heightScale;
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

    const fireGroup = new THREE.Group();
    fireGroup.visible = false;
    group.add(fireGroup);

    const conditionVisuals = createConditionVisualRig(baseRadius, built.topHeight * heightScale, true);
    group.add(
      conditionVisuals.pinnedGroup,
      conditionVisuals.injuredGroup,
      conditionVisuals.stunGroup,
      conditionVisuals.webbedGroup,
      conditionVisuals.blindGroup,
      conditionVisuals.insaneGroup,
      conditionVisuals.sentryCone
    );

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

    const hitProxy = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 0.72, Math.max(1.7, built.topHeight * heightScale + 0.35), 16),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitProxy.position.y = Math.max(0.85, (built.topHeight * heightScale) * 0.55);
    hitProxy.userData.fighterId = fighter.id;
    hitProxy.userData.kind = 'fighter';
    group.add(hitProxy);

    const primaryWeapon =
      fighter.weapons.find((w) => w.id === fighter.selectedWeaponId) || fighter.weapons[0];

    return {
      group,
      bodyPivot,
      weaponMountRight: built.weaponMountRight,
      weaponMountLeft: built.weaponMountLeft,
      equippedWeaponId: primaryWeapon?.id || '',
      accentHex: baseAccentHex,
      statusRing,
      statusRingMat,
      selectRing,
      aimRing,
      fireGroup,
      conditionVisuals,
      hitProxy,
      woundPips,
      statusPlate,
      statusPlateKey: '',
      targetPos: new THREE.Vector3(),
      targetFacing: fighter.facing,
      bobPhase: rng() * Math.PI * 2,
      lungeDir: new THREE.Vector3(),
      lungeTimer: 0,
      flinchDir: new THREE.Vector3(),
      flinchTimer: 0,
      targetTilt: 0,
      targetPivotY: 0.11,
      targetPivotZ: 0,
      targetRoll: 0,
      currentPivotZ: 0,
      currentRoll: 0,
      stepDustAccum: 0,
      detailTier,
      lodLevel: isLowDetail ? 2 : 0,
      lodHysteresisTimer: 0,
      detailPropsNodes,
      animFrameCounter: traits.poseSeed & 3,
      combatAction: {
        kind: 'none',
        elapsed: 0,
        duration: 0,
        burstCount: 1,
        intensity: 1,
        localHitX: 0,
        localHitZ: -1,
        dualWield: false,
        lead: 0,
        pitch: 0,
        recoilRight: 0,
        recoilLeft: 0,
      },
      aimWeight: 0,
      ooaCollapseTimer: 0,
      lastCondition: fighter.condition,
      customRig: built.customRig,
    };
  }

  // Sculpted Underhive tactical base-step prop (nominal height = 0.18 from y=0 to y=0.18; toggled & seated under raised boot!)
  const tacticalStepGroup = new THREE.Group();
  tacticalStepGroup.visible = false;
  const stepVariant = traits.poseSeed % 3;
  if (stepVariant === 0) {
    // Chunky industrial ferrocrete rubble slab + bolted steel tread plate
    const slabBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115, 0.148, 0.15, 7),
      darkSteelMat
    );
    slabBase.position.y = 0.075;
    slabBase.castShadow = true;
    slabBase.receiveShadow = true;
    const treadPlate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.032, 0.2), steelMat);
    treadPlate.position.y = 0.164;
    treadPlate.castShadow = true;
    treadPlate.receiveShadow = true;
    const rebarA = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6), trimMat);
    rebarA.rotation.z = 1.25;
    rebarA.position.set(0.08, 0.06, 0.06);
    tacticalStepGroup.add(slabBase, treadPlate, rebarA);
  } else if (stepVariant === 1) {
    // Crushed promethium conduit pipe with flanged coupling on sump plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.19), darkSteelMat);
    plinth.position.y = 0.035;
    plinth.castShadow = true;
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.24, 14), trimMat);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.y = 0.118;
    pipe.castShadow = true;
    const flangeL = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.074, 0.026, 14), steelMat);
    flangeL.rotation.z = Math.PI / 2;
    flangeL.position.set(-0.085, 0.118, 0);
    const flangeR = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.074, 0.026, 14), steelMat);
    flangeR.rotation.z = Math.PI / 2;
    flangeR.position.set(0.085, 0.118, 0);
    tacticalStepGroup.add(plinth, pipe, flangeL, flangeR);
  } else {
    // Stacked broken masonry step
    const crateBlock = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.15, 0.11, 6), darkSteelMat);
    crateBlock.position.y = 0.055;
    crateBlock.castShadow = true;
    crateBlock.receiveShadow = true;
    const lidRim = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.112, 0.075, 5), darkSteelMat);
    lidRim.rotation.y = 0.6;
    lidRim.position.set(0.01, 0.1425, -0.008);
    lidRim.castShadow = true;
    const strap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.03, 0), darkSteelMat);
    strap.position.set(0.06, 0.02, -0.12);
    tacticalStepGroup.add(crateBlock, lidRim, strap);
  }
  bodyPivot.add(tacticalStepGroup);

  // --- UNIFIED 23-BONE HEROIC HIGH-POLY SKINNEDMESH MINIATURE ROLLOUT (ALL 15 FACTIONS + HUMANOID BRUTES) ---
  if (!options?.forceLegacy && (!fighter.chaosSpawn || hasSpawnSculpt())) {
    group.remove(bodyPivot);
    const skinned = buildUniversalSkinnedRig(fighter, detailTier, {
      headVariant: options?.headVariant,
      equipment: options?.equipment,
      biomeId,
      variantSeed: options?.variantSeed,
    });
    const skScale = skinned.config.proportions.heightScale;
    const skPivot = skinned.bodyPivot;
    skPivot.position.y = 0.11;
    skPivot.scale.setScalar(skScale);
    group.add(skPivot);

    // Move the sculpted tactical rubble/pipe/crate step onto the SkinnedMesh body pivot
    bodyPivot.remove(tacticalStepGroup);
    skPivot.add(tacticalStepGroup);

    // Wire live GPU cloth wave uniforms + second-order spring cape/coat bones into MiniatureClothRig
    const skClothRig: MiniatureClothRig = {
      uniforms: skinned.clothUniforms,
      capePivot: skinned.bones.capeUpper as unknown as THREE.Group,
      capeBaseRotX: -0.02,
      coatBaseRotX: 0,
      frontTabardBaseRotX: -0.03,
      backTabardBaseRotX: -0.04,
      smoothStride: 0,
      smoothTurn: 0,
      smoothKick: 0,
      lastYaw: fighter.facing,
      yawInitialized: false,
      capeVelX: 0,
      capeVelZ: 0,
      capeLowerVelX: 0,
      capeLowerVelZ: 0,
      tailLVelX: 0,
      tailLVelZ: 0,
      tailRVelX: 0,
      tailRVelZ: 0,
    };

    const skPoseRig: MiniaturePoseRig = {
      bodyPivot: skPivot,
      hipsGroup: skinned.bones.pelvis as unknown as THREE.Group,
      spineGroup: skinned.bones.spine as unknown as THREE.Group,
      headPivot: skinned.bones.head as unknown as THREE.Group,
      leftHipPivot: skinned.bones.thighL as unknown as THREE.Group,
      leftKneePivot: skinned.bones.shinL as unknown as THREE.Group,
      leftAnklePivot: skinned.bones.footL as unknown as THREE.Group,
      rightHipPivot: skinned.bones.thighR as unknown as THREE.Group,
      rightKneePivot: skinned.bones.shinR as unknown as THREE.Group,
      rightAnklePivot: skinned.bones.footR as unknown as THREE.Group,
      leftShoulderPivot: skinned.bones.upperArmL as unknown as THREE.Group,
      leftElbowPivot: skinned.bones.forearmL as unknown as THREE.Group,
      leftWristPivot: skinned.bones.handL as unknown as THREE.Group,
      rightShoulderPivot: skinned.bones.upperArmR as unknown as THREE.Group,
      rightElbowPivot: skinned.bones.forearmR as unknown as THREE.Group,
      rightWristPivot: skinned.bones.handR as unknown as THREE.Group,
      backSlingMount: skinned.backSlingMount,
      hipHolsterMount: skinned.hipHolsterMount,
      hipSheathMount: skinned.hipSheathMount,
      tacticalStepGroup,
      legH: skinned.legH,
      baseHunch: skinned.config.proportions.hunch,
      poseSeed: traits.poseSeed + (options?.variantSeed ?? 0) * 97,
      preferStowedOffhand: traits.preferStowedOffhand,
      headYaw: traits.headYaw + skinned.config.variance.stanceBias * 0.08,
      headPitch: traits.headPitch,
      houseId: fighter.houseId,
      role: fighter.role,
      spyrerRig,
      machine: bruteVariant === 'ambot' && skinned.skinnedMeshes[0].name === 'SculptSkinned',
      clothRig: skClothRig,
      idleTempo: skinned.config.variance.idleTempo,
      headTiltAttitude: skinned.config.variance.headTiltAttitude,
      stanceBias: skinned.config.variance.stanceBias,
    };

    const primaryWeaponSk =
      fighter.weapons.find((w) => w.id === fighter.selectedWeaponId) || fighter.weapons[0];

    mountFighterWeaponsAndPose(
      {
        weaponMountRight: skinned.weaponMountRight,
        weaponMountLeft: skinned.weaponMountLeft,
        accentHex: skinned.config.accentHex,
        poseRig: skPoseRig,
      },
      fighter
    );

    // Leave chest bone at neutral rest right after IK so 2-handed foregrips stay pixel-locked;
    // animateMiniatureRig layers subtle chest/neck/clavicle breathing dynamically!

    if (fighter.exoticBeast) {
      const petMesh = buildExoticBeastMesh(fighter.exoticBeast, skinned.config.accentHex, detailTier);
      petMesh.position.set(0.58, 0.08, -0.22);
      group.add(petMesh);
    }

    const skWoundPips: THREE.Mesh[] = [];
    const skTotalW = Math.max(1, fighter.stats.w);
    const skPipY = (skinned.topHeight + 0.36) * skScale;
    for (let i = 0; i < skTotalW; i++) {
      const pip = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.05, 0.04),
        new THREE.MeshBasicMaterial({ color: fighter.team === 'player' ? 0x38bdf8 : 0xf87171 })
      );
      const offset = (i - (skTotalW - 1) / 2) * 0.15;
      pip.position.set(offset, skPipY, 0);
      group.add(pip);
      skWoundPips.push(pip);
    }

    const skAimRing = new THREE.Mesh(
      new THREE.RingGeometry(baseRadius + 0.27, baseRadius + 0.34, 18),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.88,
      })
    );
    skAimRing.rotation.x = -Math.PI / 2;
    skAimRing.position.y = 0.05;
    skAimRing.visible = false;
    group.add(skAimRing);

    const skFireGroup = new THREE.Group();
    skFireGroup.visible = false;
    group.add(skFireGroup);

    const skPlateTex = buildStatusPlateTexture(fighter, false);
    const skPlateMat = new THREE.SpriteMaterial({
      map: skPlateTex,
      transparent: true,
      opacity: 0.96,
      depthTest: false,
      depthWrite: false,
    });
    const skStatusPlate = new THREE.Sprite(skPlateMat);
    skStatusPlate.position.set(0, skPipY + 0.44, 0);
    skStatusPlate.scale.set(1.55, 1.55 * (84 / 256), 1);
    skStatusPlate.renderOrder = 30;
    group.add(skStatusPlate);

    const skHitProxy = new THREE.Mesh(
      new THREE.CylinderGeometry(
        isBruteRole ? 0.68 : 0.56,
        isBruteRole ? 0.68 : 0.56,
        Math.max(1.75, skinned.topHeight * skScale + 0.3),
        16
      ),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    skHitProxy.position.y = Math.max(0.92, skinned.topHeight * skScale * 0.54);
    skHitProxy.userData.fighterId = fighter.id;
    skHitProxy.userData.kind = 'fighter';
    group.add(skHitProxy);

    const skConditionVisuals = createConditionVisualRig(
      baseRadius,
      (skinned.topHeight + 0.14) * skScale,
      isBruteRole
    );
    group.add(
      skConditionVisuals.pinnedGroup,
      skConditionVisuals.injuredGroup,
      skConditionVisuals.stunGroup,
      skConditionVisuals.webbedGroup,
      skConditionVisuals.blindGroup,
      skConditionVisuals.insaneGroup,
      skConditionVisuals.sentryCone
    );

    return {
      group,
      bodyPivot: skPivot,
      weaponMountRight: skinned.weaponMountRight,
      weaponMountLeft: skinned.weaponMountLeft,
      equippedWeaponId: primaryWeaponSk?.id || '',
      accentHex: skinned.config.accentHex,
      statusRing,
      statusRingMat,
      selectRing,
      aimRing: skAimRing,
      fireGroup: skFireGroup,
      conditionVisuals: skConditionVisuals,
      hitProxy: skHitProxy,
      woundPips: skWoundPips,
      statusPlate: skStatusPlate,
      statusPlateKey: '',
      targetPos: new THREE.Vector3(),
      targetFacing: fighter.facing,
      bobPhase: rng() * Math.PI * 2,
      lungeDir: new THREE.Vector3(),
      lungeTimer: 0,
      flinchDir: new THREE.Vector3(),
      flinchTimer: 0,
      targetTilt: 0,
      targetPivotY: 0.11,
      targetPivotZ: 0,
      targetRoll: 0,
      currentPivotZ: 0,
      currentRoll: 0,
      stepDustAccum: 0,
      detailTier,
      lodLevel: isLowDetail ? 2 : 0,
      lodHysteresisTimer: 0,
      detailPropsNodes,
      animFrameCounter: traits.poseSeed & 3,
      combatAction: {
        kind: 'none',
        elapsed: 0,
        duration: 0,
        burstCount: 1,
        intensity: 1,
        localHitX: 0,
        localHitZ: -1,
        dualWield: false,
        lead: 0,
        pitch: 0,
        recoilRight: 0,
        recoilLeft: 0,
      },
      aimWeight: 0,
      ooaCollapseTimer: 0,
      lastCondition: fighter.condition,
      poseRig: skPoseRig,
      skeleton: skinned.skeleton,
    };
  }

  const legH = 0.675 * profile.legRatio;
  const torsoH = 0.455 * profile.torsoRatio;
  const hipSpan = 0.1 * profile.waistScale;
  const shoulderSpan =
    0.214 * profile.shoulderScale * (rigStyle?.shoulderMult ?? 1.0);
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

  // Toggleable micro-detail group on hips (instant zero-cost LOD culling at mid/far distance)
  const microPropsHips = new THREE.Group();
  hipsGroup.add(microPropsHips);
  detailPropsNodes.push(microPropsHips);

  // Segmented belt ammo clips & hanging purity seal / rag strip (gated off on Low detail)
  if (!isLowDetail) {
    [-0.085, 0.085].forEach((px) => {
      const clip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.056, 0.032), leatherMat);
      clip.position.set(px * profile.waistScale, 0.068, 0.106 * profile.waistScale);
      const clipStud = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.014, 0.036), trimMat);
      clipStud.position.set(px * profile.waistScale, 0.075, 0.108 * profile.waistScale);
      microPropsHips.add(clip, clipStud);
    });
  }

  // Goliath forged industrial waist chains draping across front belt + hanging thigh-loop chain
  if (isGoliath && !isLowDetail) {
    for (let c = -3; c <= 3; c++) {
      const link = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.0055, 8, 14), steelMat);
      link.position.set(
        c * 0.036 * profile.waistScale,
        0.048 - Math.cos(c * 0.42) * 0.028,
        0.122 * profile.waistScale
      );
      link.rotation.y = (c % 2) * (Math.PI / 2);
      hipsGroup.add(link);
    }
    // Heavy dangling industrial chain loop off left hip
    for (let c = 0; c < 5; c++) {
      const drop = new THREE.Mesh(new THREE.TorusGeometry(0.015, 0.0048, 8, 12), darkSteelMat);
      drop.position.set(
        -(hipSpan + 0.055) + Math.sin(c * 0.5) * 0.012,
        0.02 - c * 0.032,
        0.068 - c * 0.014
      );
      drop.rotation.y = (c % 2) * (Math.PI / 2);
      hipsGroup.add(drop);
    }
  } else if (fighter.houseId === 'escher' && !isLowDetail) {
    // Escher belted hip chem-synth injector pack (twin glowing micro-vials, pressure dial & stiletto sheath)
    const chemBase = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.072, 0.052), darkSteelMat);
    chemBase.position.set(hipSpan + 0.052, 0.032, 0.058);
    chemBase.rotation.y = 0.25;
    [-0.018, 0.018].forEach((vx) => {
      const miniVial = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.046, 6, 12), accentMat);
      miniVial.position.set(hipSpan + 0.054 + vx * 0.6, 0.034, 0.088);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.012, 10), trimMat);
      cap.position.set(hipSpan + 0.054 + vx * 0.6, 0.064, 0.088);
      microPropsHips.add(miniVial, cap);
    });
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.014, 12), trimMat);
    dial.rotation.z = Math.PI / 2;
    dial.position.set(hipSpan + 0.088, 0.042, 0.056);
    microPropsHips.add(chemBase, dial);
  } else if (fighter.houseId === 'delaque' && !isLowDetail) {
    // Delaque hidden stiletto dagger holster & glowing spy data-slate clipped to trenchcoat belt
    const slateBody = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.095, 0.068), darkSteelMat);
    slateBody.position.set(hipSpan + 0.054, 0.022, 0.045);
    slateBody.rotation.z = -0.14;
    const slateScreen = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.068, 0.048), accentMat);
    slateScreen.position.set(hipSpan + 0.066, 0.024, 0.045);
    slateScreen.rotation.z = -0.14;
    const daggerSheath = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.17, 8), leatherMat);
    daggerSheath.rotation.x = Math.PI + 0.45;
    daggerSheath.position.set(-(hipSpan + 0.052), -0.02, -0.055);
    const daggerPommel = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), trimMat);
    daggerPommel.position.set(-(hipSpan + 0.052), 0.062, -0.018);
    microPropsHips.add(slateBody, slateScreen, daggerSheath, daggerPommel);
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

    // Hanging wrought-iron fire-lantern / incense censer on iron chain links + brass rosary beads!
    for (let b = 0; b < 5; b++) {
      const link = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0036, 6, 12), darkSteelMat);
      link.position.set(
        hipSpan + 0.05 + Math.sin(b * 0.45) * 0.008,
        0.036 - b * 0.03,
        0.072 - b * 0.005
      );
      link.rotation.y = (b % 2) * (Math.PI / 2);
      hipsGroup.add(link);
    }
    const censerCage = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.032, 0.068, 6), darkSteelMat);
    censerCage.position.set(hipSpan + 0.056, -0.145, 0.052);
    const censerRing = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.007, 8, 18), trimMat);
    censerRing.rotation.x = Math.PI / 2;
    censerRing.position.set(hipSpan + 0.056, -0.114, 0.052);
    const censerEmber = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), cawdorFlameMat);
    censerEmber.position.set(hipSpan + 0.056, -0.145, 0.052);
    const censerSpire = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.048, 8), trimMat);
    censerSpire.position.set(hipSpan + 0.056, -0.095, 0.052);
    hipsGroup.add(censerCage, censerRing, censerEmber, censerSpire);
  } else if (fighter.houseId === 'enforcers' && !isLowDetail) {
    // Palanite Enforcer belt-hung iron Magna-Cuffs, stun-baton holster & twin riot-grenade canisters!
    [-1, 1].forEach((s) => {
      const cuffRing = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.0055, 8, 16), steelMat);
      cuffRing.position.set(s * 0.026 - 0.04, 0.015, -(0.125 * profile.waistScale));
      microPropsHips.add(cuffRing);
    });
    const cuffLink = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.008, 0.008), steelMat);
    cuffLink.position.set(-0.04, 0.015, -(0.125 * profile.waistScale));
    const batonHolster = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.015, 0.16, 12), darkSteelMat);
    batonHolster.position.set(-(hipSpan + 0.058), -0.025, 0.025);
    batonHolster.rotation.z = 0.2;
    const batonCap = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.024, 12), accentMat);
    batonCap.position.set(-(hipSpan + 0.044), 0.055, 0.025);
    batonCap.rotation.z = 0.2;
    microPropsHips.add(cuffLink, batonHolster, batonCap);
    [0.042, 0.092].forEach((gx) => {
      const riotCan = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.068, 12), darkSteelMat);
      riotCan.position.set(gx, 0.048, -(0.122 * profile.waistScale));
      const canBand = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.004, 6, 12), trimMat);
      canBand.rotation.x = Math.PI / 2;
      canBand.position.set(gx, 0.056, -(0.122 * profile.waistScale));
      microPropsHips.add(riotCan, canBand);
    });
  } else if (isCorpseGrinder && !isLowDetail) {
    // Corpse Grinder heavy bolted iron flaying chains & meat-cleaver hook rack slung across waist/hips!
    for (let c = -2; c <= 2; c++) {
      const link = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.005, 8, 12), steelMat);
      link.position.set(
        c * 0.042 * profile.waistScale,
        0.036 - Math.cos(c * 0.5) * 0.022,
        0.132 * profile.waistScale
      );
      link.rotation.y = (c % 2) * (Math.PI / 2);
      hipsGroup.add(link);
    }
    const cleaverRack = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.145, 0.058), steelMat);
    cleaverRack.position.set(hipSpan + 0.064, -0.045, -0.025);
    cleaverRack.rotation.z = -0.18;
    const cleaverHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.072, 10), leatherMat);
    cleaverHandle.position.set(hipSpan + 0.054, 0.048, -0.025);
    cleaverHandle.rotation.z = -0.18;
    microPropsHips.add(cleaverRack, cleaverHandle);
  } else if (fighter.houseId === 'nomads' && !isLowDetail) {
    // Ash Waste Nomad hanging bone/chitin trinkets, desert water-gourd & dust-catcher pouches
    const gourd = new THREE.Mesh(new THREE.SphereGeometry(0.042, 14, 12), leatherMat);
    gourd.scale.set(0.85, 1.18, 0.85);
    gourd.position.set(hipSpan + 0.058, 0.02, -0.055);
    const gourdNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.02, 0.028, 10), trimMat);
    gourdNeck.position.set(hipSpan + 0.058, 0.072, -0.055);
    microPropsHips.add(gourd, gourdNeck);
    [-0.032, 0.028].forEach((tx, idx) => {
      const talon = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.072, 7), boneMat);
      talon.rotation.x = Math.PI - 0.18;
      talon.rotation.z = idx === 0 ? 0.18 : -0.15;
      talon.position.set(-(hipSpan + 0.042) + tx * 0.5, -0.035, 0.068);
      microPropsHips.add(talon);
    });
  } else if (fighter.houseId === 'genestealer' && !isLowDetail) {
    // Genestealer Cult belted mining blasting-charges & detonator pack with armed indicator light!
    const detBox = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.072, 0.042), darkSteelMat);
    detBox.position.set(-(hipSpan + 0.048), 0.042, 0.055);
    const detLed = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 8), accentMat);
    detLed.position.set(-(hipSpan + 0.066), 0.062, 0.074);
    microPropsHips.add(detBox, detLed);
    [-0.02, 0.018].forEach((bx) => {
      const charge = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.088, 12), trimMat);
      charge.position.set(hipSpan + 0.048 + bx, 0.035, 0.052);
      charge.rotation.z = -0.12;
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.004, 6, 12), darkSteelMat);
      band.rotation.x = Math.PI / 2;
      band.position.set(hipSpan + 0.048 + bx, 0.035, 0.052);
      microPropsHips.add(charge, band);
    });
  } else if (isSpyrer && spyrerRig) {
    // Spyre Hunter rig-signature hip & waist silhouette plates!
    if (spyrerRig === 'orrus') {
      [-1, 1].forEach((side) => {
        const hipPod = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.056, 0.14, 16), darkSteelMat);
        hipPod.position.set(side * (hipSpan + 0.086), -0.015, -0.055);
        hipPod.rotation.x = 0.28;
        const ventGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.02, 14), accentMat);
        ventGlow.position.set(side * (hipSpan + 0.086), -0.082, -0.075);
        ventGlow.rotation.x = 0.28;
        hipsGroup.add(hipPod, ventGlow);
      });
    } else if (spyrerRig === 'yeld') {
      [-1, 1].forEach((side) => {
        const tailVane = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.022, 0.095), armorMat);
        tailVane.position.set(side * 0.14, -0.04, -0.19);
        tailVane.rotation.set(0.32, side * -0.42, side * -0.22);
        const vaneEdge = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.012, 0.018), accentMat);
        vaneEdge.position.set(side * 0.14, -0.055, -0.235);
        vaneEdge.rotation.set(0.32, side * -0.42, side * -0.22);
        hipsGroup.add(tailVane, vaneEdge);
      });
    } else if (spyrerRig === 'malcadon') {
      [-1, 1].forEach((side) => {
        const hipBlade = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.24, 6), steelMat);
        hipBlade.scale.set(0.55, 1.0, 1.3);
        hipBlade.position.set(side * (hipSpan + 0.092), -0.095, -0.03);
        hipBlade.rotation.z = side * 0.28;
        hipBlade.rotation.x = Math.PI + 0.15;
        hipsGroup.add(hipBlade);
      });
    } else {
      // Jakara aristocratic fluted waist tassets + monomolecular blade scabbard
      [-1, 1].forEach((side) => {
        for (let t = 0; t < 2; t++) {
          const tassetPlate = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.16 - t * 0.03, 0.022), armorMat);
          tassetPlate.position.set(side * (hipSpan + 0.068), -0.055 - t * 0.042, 0.055 - t * 0.075);
          tassetPlate.rotation.y = side * (0.45 - t * 0.65);
          tassetPlate.rotation.z = side * 0.18;
          const trimRib = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.016, 0.026), trimMat);
          trimRib.position.set(side * (hipSpan + 0.068), -0.125 - t * 0.025, 0.055 - t * 0.075);
          trimRib.rotation.y = side * (0.45 - t * 0.65);
          trimRib.rotation.z = side * 0.18;
          hipsGroup.add(tassetPlate, trimRib);
        }
      });
      const monoScabbard = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.34, 0.044), darkSteelMat);
      monoScabbard.position.set(-(hipSpan + 0.088), -0.11, -0.085);
      monoScabbard.rotation.x = -0.68;
      const scabbardGold = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.048, 0.048), trimMat);
      scabbardGold.position.set(-(hipSpan + 0.088), -0.22, -0.175);
      scabbardGold.rotation.x = -0.68;
      hipsGroup.add(monoScabbard, scabbardGold);
    }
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

  // Beastman cloven hooves & shaggy fetlock tufts over ankle pivots
  if (abhuman === 'beastman') {
    const hoofMat = new THREE.MeshStandardMaterial({
      color: 0x1c1714,
      roughness: 0.34,
      metalness: 0.14,
    });
    const furMat = new THREE.MeshStandardMaterial({
      color: 0x3b271c,
      roughness: 0.94,
      metalness: 0.02,
    });
    [leftLegRig.anklePivot, rightLegRig.anklePivot].forEach((ankle) => {
      const fetlock = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.09, 12), furMat);
      fetlock.position.set(0, 0.04, -0.008);
      const cleftL = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.062, 0.14), hoofMat);
      cleftL.position.set(-0.026, -0.04, 0.048);
      const cleftR = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.062, 0.14), hoofMat);
      cleftR.position.set(0.026, -0.04, 0.048);
      const dewClaw = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.048, 6), boneMat);
      dewClaw.rotation.x = -0.8;
      dewClaw.position.set(0, 0.008, -0.062);
      ankle.add(fetlock, cleftL, cleftR, dewClaw);
    });
  }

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

  // Seamless internal lumbar/waist core bridging pelvis -> lower ribcage cleanly across twists & crouches
  const lumbarMesh = new THREE.Mesh(
    geos.lumbarCore,
    hasUndersuit || isHeavyArmor ? darkSteelMat : torsoBaseMat
  );
  lumbarMesh.scale.set(profile.waistScale * 1.04, 1.08, profile.waistScale * 0.98);
  lumbarMesh.position.set(0, -0.015, 0);
  spineGroup.add(lumbarMesh);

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

  // --- HOUSE-SPECIFIC SIGNATURE TORSO ELEMENTS (INCLUDING GOLIATH CHEM-STIMM RIG & CHAINS VS CORPSE GRINDER BUTCHER APRON & TROPHY RACK!) ---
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

    // House of Chains: Heavy forged industrial iron chain bandolier draped diagonally across chest!
    if (!isLowDetail) {
      for (let c = -3; c <= 3; c++) {
        const t = c / 3;
        const link = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.006, 8, 14), steelMat);
        link.position.set(
          t * 0.145 * profile.shoulderScale,
          torsoH * (0.58 - t * 0.24),
          torsoDepth * 0.91 - Math.abs(t) * 0.018
        );
        link.rotation.set(0.18, (c % 2) * (Math.PI / 2), -0.58);
        spineGroup.add(link);
      }
    }

    // Spiked industrial furnace-grill belly-guard with forged vent slats & rivets
    const bellyFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.21 * profile.waistScale, 0.088, 0.032),
      darkSteelMat
    );
    bellyFrame.position.set(0, torsoH * 0.24, torsoDepth * 0.84);
    spineGroup.add(bellyFrame);
    [-0.068, -0.022, 0.022, 0.068].forEach((sx) => {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.036, 8), steelMat);
      spike.rotation.x = Math.PI / 2;
      spike.position.set(sx * profile.waistScale, torsoH * 0.24, torsoDepth * 0.875);
      spineGroup.add(spike);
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

    // Sculpted draped multi-fold heavy leather butcher's apron skirt on articulated pivot with GPU cloth flow!
    const apronPivot = new THREE.Group();
    apronPivot.position.set(0, 0.03, 0.03 * profile.waistScale);
    const butcherSkirt = new THREE.Mesh(geos.butcherApron, flowingClothMat);
    butcherSkirt.scale.set(profile.waistScale * 1.04, profile.legRatio * 0.96, 1.0);
    butcherSkirt.castShadow = true;
    apronPivot.add(butcherSkirt);
    hipsGroup.add(apronPivot);
    clothRig.apronPivot = apronPivot;
    clothPivots.push(apronPivot);

    [-1, 1].forEach((side) => {
      // Curved iron meat-hook dangling from butcher's belt!
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 8, 16, Math.PI * 1.35), steelMat);
      hook.position.set(side * 0.135 * profile.waistScale, 0.01, 0.178 * profile.waistScale);
      hook.rotation.z = side * 0.4;
      hipsGroup.add(hook);
    });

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

    // UNMISTAKABLE CORPSE GRINDER SIGNATURE 3: Industrial Slaughterhouse Hydraulic Spine-Engine & Pressurized Blood Tanks!
    const engineCore = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.066, 0.24, 14), darkSteelMat);
    engineCore.position.set(0, torsoH * 0.56, -(torsoDepth * 0.86 + 0.065));
    spineGroup.add(engineCore);
    [-0.082, 0.082].forEach((bx) => {
      const bloodTank = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.14, 8, 14), accentMat);
      bloodTank.position.set(bx, torsoH * 0.58, -(torsoDepth * 0.86 + 0.075));
      const tankCap = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.024, 12), steelMat);
      tankCap.position.set(bx, torsoH * 0.72, -(torsoDepth * 0.86 + 0.075));
      spineGroup.add(bloodTank, tankCap);
      if (!isLowDetail) {
        const hydCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(bx, torsoH * 0.73, -(torsoDepth * 0.86 + 0.075)),
          new THREE.Vector3(bx * 1.65, torsoH * 0.96, -(torsoDepth * 0.45)),
          new THREE.Vector3(bx * 1.35, torsoH * 0.88, 0.02),
        ]);
        const hydHose = new THREE.Mesh(new THREE.TubeGeometry(hydCurve, 12, 0.011, 8, false), darkSteelMat);
        spineGroup.add(hydHose);
      }
    });
  } else if (fighter.houseId === 'escher') {
    // Sculpted Escher high-fashion feathered shoulder mantle + dramatic fanned exotic feather plumes + laced corset + chem-vials + hip sash!
    const collarMantle = new THREE.Mesh(geos.shoulderMantle, clothMat);
    collarMantle.scale.set(0.96, 0.88, 0.94);
    collarMantle.position.set(0, torsoH * 0.96, -0.015);
    spineGroup.add(collarMantle);

    // SIGNATURE GW ESCHER SILHOUETTE: Exotic multi-blade feather plumes fanning dramatically off the shoulder mantle!
    const featherSides = isLeader || isChampion || isProspect ? [-1, 1] : [-1];
    featherSides.forEach((side) => {
      const featherCount = isLowDetail ? 3 : 5;
      for (let f = 0; f < featherCount; f++) {
        const frac = f / Math.max(1, featherCount - 1);
        const fLen = 0.2 + (1 - Math.abs(frac - 0.45)) * 0.12;
        const fMat = f % 3 === 0 ? accentMat : f % 2 === 0 ? hairMat : clothMat;
        const quill = new THREE.Mesh(new THREE.ConeGeometry(0.022, fLen, 6), fMat);
        quill.scale.set(1.35, 1.0, 0.28);
        quill.position.set(
          side * (shoulderSpan * 0.64 + frac * 0.095),
          torsoH * 1.08 + (1 - frac) * 0.06,
          -(torsoDepth * 0.48 + frac * 0.05)
        );
        quill.rotation.order = 'YXZ';
        quill.rotation.set(
          -0.36 - frac * 0.14,
          side * (0.28 - frac * 0.22),
          side * -(0.32 + frac * 0.62)
        );
        quill.castShadow = true;
        spineGroup.add(quill);
      }
      const plumeClasp = new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 1), trimMat);
      plumeClasp.position.set(side * shoulderSpan * 0.62, torsoH * 0.98, -(torsoDepth * 0.36));
      spineGroup.add(plumeClasp);
    });

    // Laced & ribbed Escher armored corset stays across lower ribcage & waist
    for (let r = 0; r < 3; r++) {
      const rib = new THREE.Mesh(
        new THREE.TorusGeometry((0.126 + r * 0.011) * profile.waistScale, 0.009, 8, 22, Math.PI * 1.15),
        leatherMat
      );
      rib.rotation.x = Math.PI / 2;
      rib.rotation.z = -Math.PI * 0.075;
      rib.scale.set(1.0, 0.68, 1.0);
      rib.position.set(0, torsoH * (0.2 + r * 0.125), 0.006);
      spineGroup.add(rib);
      if (!isLowDetail) {
        [-0.036, 0.036].forEach((ex) => {
          const eyelet = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.014, 8), trimMat);
          eyelet.rotation.x = Math.PI / 2;
          eyelet.position.set(ex, torsoH * (0.2 + r * 0.125), torsoDepth * 0.85);
          spineGroup.add(eyelet);
        });
      }
    }

    // Glowing chem-alchemy chest vials racked diagonally across upper sternum
    [-0.062, 0, 0.062].forEach((vx, idx) => {
      const chemVial = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.038, 6, 12), accentMat);
      chemVial.position.set(vx, torsoH * 0.72 - idx * 0.018, torsoDepth * 0.88);
      chemVial.rotation.z = 0.36;
      const vialCap = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.012, 10), trimMat);
      vialCap.position.set(vx - 0.009, torsoH * 0.77 - idx * 0.018, torsoDepth * 0.88);
      vialCap.rotation.z = 0.36;
      spineGroup.add(chemVial, vialCap);
    });

    // Draped pleated cloth hip sash on articulated pivot with GPU cloth ripple clearing the left thigh cleanly
    const sashPivot = new THREE.Group();
    sashPivot.position.set(-0.15 * profile.waistScale, 0.045, 0.075);
    sashPivot.rotation.set(0, 0.36, 0);
    const sash = new THREE.Mesh(geos.hipSash, flowingClothMat);
    sash.castShadow = true;
    sashPivot.add(sash);
    clothRig.sashPivot = sashPivot;
    clothPivots.push(sashPivot);
    const sashClasp = new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 1), trimMat);
    sashClasp.scale.set(1.0, 1.25, 0.55);
    sashClasp.position.set(-0.155 * profile.waistScale, 0.055, 0.125);
    hipsGroup.add(sashPivot, sashClasp);
  } else if (fighter.houseId === 'vansaar') {
    // House Van Saar high-collar hexagonal energy gorget, chest telemetry core, dorsal radiator fins & iconic ribbed rad-suit spine cables!
    const chestCore = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.024, 6), trimMat);
    chestCore.rotation.x = Math.PI / 2;
    chestCore.position.set(0, torsoH * 0.68, torsoDepth * 0.88);
    const chestGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.028, 6), accentMat);
    chestGlow.rotation.x = Math.PI / 2;
    chestGlow.position.set(0, torsoH * 0.68, torsoDepth * 0.892);
    spineGroup.add(chestCore, chestGlow);

    // High-collar segmented hexagonal energy gorget framing the neck
    const hexCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.132 * profile.shoulderScale, 0.156 * profile.shoulderScale, 0.088, 6, 1, true, Math.PI * 0.42, Math.PI * 1.16),
      armorMat
    );
    hexCollar.position.set(0, torsoH * 1.03, -0.015);
    const hexCollarRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.134 * profile.shoulderScale, 0.009, 8, 6, Math.PI * 1.1),
      accentMat
    );
    hexCollarRim.rotation.x = Math.PI / 2;
    hexCollarRim.rotation.z = Math.PI * 0.95;
    hexCollarRim.position.set(0, torsoH * 1.075, -0.015);
    spineGroup.add(hexCollar, hexCollarRim);

    // UNMISTAKABLE VAN SAAR RAD-SUIT SIGNATURE: Segmented cybernetic spine-tail + ribbed power cables snaking from dorsal pack!
    const spineSegCount = isLowDetail ? 4 : 6;
    for (let s = 0; s < spineSegCount; s++) {
      const sy = torsoH * (0.86 - s * 0.135);
      const sz = -(torsoDepth * 0.85 + 0.095 + Math.sin((s / spineSegCount) * Math.PI) * 0.035);
      const vertebra = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028 - s * 0.002, 0.032 - s * 0.002, 0.042, 6),
        s % 2 === 0 ? steelMat : darkSteelMat
      );
      vertebra.position.set(0, sy, sz);
      spineGroup.add(vertebra);
    }
    // Lower trailing cyber-tail cable curving from base of dorsal spine unit
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, torsoH * 0.24, -(torsoDepth * 0.85 + 0.095)),
      new THREE.Vector3(0.045, torsoH * 0.02, -(torsoDepth * 0.96 + 0.12)),
      new THREE.Vector3(0.085, -0.14, -(torsoDepth * 0.82 + 0.08)),
    ]);
    const spineTail = new THREE.Mesh(
      new THREE.TubeGeometry(tailCurve, isLowDetail ? 8 : 16, 0.015, 8, false),
      darkSteelMat
    );
    spineGroup.add(spineTail);

    [-1, 1].forEach((side) => {
      // Ribbed rad-suit power conduits curving from neck/pack into flanks
      const conduitCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.06, torsoH * 0.92, -(torsoDepth * 0.82 + 0.08)),
        new THREE.Vector3(side * (shoulderSpan * 0.78), torsoH * 0.88, -(torsoDepth * 0.35)),
        new THREE.Vector3(side * (profile.waistScale * 0.16), torsoH * 0.34, -(torsoDepth * 0.65)),
      ]);
      const conduit = new THREE.Mesh(
        new THREE.TubeGeometry(conduitCurve, isLowDetail ? 8 : 14, 0.011, 8, false),
        steelMat
      );
      spineGroup.add(conduit);

      for (let f = 0; f < 2; f++) {
        const fin = new THREE.Mesh(
          new THREE.BoxGeometry(0.024, 0.24 - f * 0.04, 0.11),
          f === 0 ? armorMat : darkSteelMat
        );
        fin.position.set(
          side * (0.12 + f * 0.042),
          torsoH * 0.96 - f * 0.06,
          -(torsoDepth * 0.82 + 0.08)
        );
        fin.rotation.set(-0.28, side * -0.22, side * -(0.34 + f * 0.14));
        const finTrim = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.21 - f * 0.04, 0.02), accentMat);
        finTrim.position.set(
          side * (0.12 + f * 0.042),
          torsoH * 0.96 - f * 0.06,
          -(torsoDepth * 0.82 + 0.132)
        );
        finTrim.rotation.set(-0.28, side * -0.22, side * -(0.34 + f * 0.14));
        spineGroup.add(fin, finTrim);
      }
    });
  } else if (fighter.houseId === 'enforcers') {
    // Palanite Enforcer Helmawr winged-eagle chest crest, beveled precinct badge, shoulder-mounted Precinct Spotlight pod & vox-comms!
    const aquilaCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 1), trimMat);
    aquilaCore.scale.set(0.95, 1.25, 0.42);
    aquilaCore.position.set(0, torsoH * 0.72, torsoDepth * 0.915);
    spineGroup.add(aquilaCore);
    [-1, 1].forEach((side) => {
      for (let w = 0; w < 2; w++) {
        const wing = new THREE.Mesh(
          new THREE.BoxGeometry(0.082 - w * 0.018, 0.022, 0.02),
          trimMat
        );
        wing.position.set(
          side * (0.056 + w * 0.012),
          torsoH * (0.74 - w * 0.048),
          torsoDepth * 0.905
        );
        wing.rotation.z = side * (0.28 - w * 0.14);
        spineGroup.add(wing);
      }
    });
    const badgePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.02, 6), trimMat);
    badgePlate.rotation.x = Math.PI / 2;
    badgePlate.position.set(-0.095, torsoH * 0.56, torsoDepth * 0.89);
    const commsUnit = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.072, 0.032), darkSteelMat);
    commsUnit.position.set(0.096, torsoH * 0.6, torsoDepth * 0.89);
    const commsLed = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 8), accentMat);
    commsLed.position.set(0.096, torsoH * 0.63, torsoDepth * 0.91);
    const whipAnt = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.007, 0.24, 8), steelMat);
    whipAnt.position.set(0.11, torsoH * 1.12, -(torsoDepth * 0.72));
    // ICONIC PALANITE SILHOUETTE: Shoulder-mounted tactical Precinct Spotlight / Searchlight pod arching over left shoulder!
    const spotArm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.16, 10), darkSteelMat);
    spotArm.position.set(-shoulderSpan * 0.74, torsoH * 1.08, -(torsoDepth * 0.45));
    spotArm.rotation.x = 0.28;
    const spotHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.036, 0.095, 16), darkSteelMat);
    spotHousing.rotation.x = Math.PI / 2;
    spotHousing.position.set(-shoulderSpan * 0.76, torsoH * 1.2, -(torsoDepth * 0.22));
    const spotBezel = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.008, 8, 18), trimMat);
    spotBezel.position.set(-shoulderSpan * 0.76, torsoH * 1.2, -(torsoDepth * 0.22) + 0.048);
    const spotLens = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 12), accentMat);
    spotLens.scale.set(1, 1, 0.45);
    spotLens.position.set(-shoulderSpan * 0.76, torsoH * 1.2, -(torsoDepth * 0.22) + 0.045);
    spineGroup.add(badgePlate, commsUnit, commsLed, whipAnt, spotArm, spotHousing, spotBezel, spotLens);
  } else if (fighter.houseId === 'genestealer') {
    // ICONIC GENESTEALER CULT NEOPHYTE SILHOUETTE: Heavy ribbed void-mining collar-frame with twin shoulder floodlamps + Cult Wyrm-Icon chest medallion!
    const collarFrame = new THREE.Mesh(
      new THREE.TorusGeometry(shoulderSpan * 0.86, 0.026, 12, 24, Math.PI * 1.15),
      armorMat
    );
    collarFrame.position.set(0, torsoH * 0.96, -(torsoDepth * 0.34));
    collarFrame.rotation.z = -Math.PI * 0.075;
    collarFrame.rotation.x = -0.26;
    spineGroup.add(collarFrame);
    [-1, 1].forEach((side) => {
      const lampCan = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, 0.068, 14), darkSteelMat);
      lampCan.rotation.x = Math.PI / 2;
      lampCan.position.set(side * shoulderSpan * 0.76, torsoH * 1.14, -(torsoDepth * 0.16));
      const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), accentMat);
      lampBulb.scale.set(1, 1, 0.55);
      lampBulb.position.set(side * shoulderSpan * 0.76, torsoH * 1.14, -(torsoDepth * 0.16) + 0.034);
      spineGroup.add(lampCan, lampBulb);
    });
    // Cult Wyrm-Icon chest medallion (curved crescent wyrm + glowing central eye)
    const wyrmArc = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.011, 8, 18, Math.PI * 1.45), trimMat);
    wyrmArc.position.set(0, torsoH * 0.68, torsoDepth * 0.91);
    wyrmArc.rotation.z = -Math.PI * 0.22;
    const wyrmCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 1), accentMat);
    wyrmCore.scale.set(1, 1.2, 0.45);
    wyrmCore.position.set(0, torsoH * 0.68, torsoDepth * 0.92);
    spineGroup.add(wyrmArc, wyrmCore);
    // Dorsal chitin crest spikes + bio-canister pressure hose
    for (let s = 0; s < 3; s++) {
      const chitinSpike = new THREE.Mesh(new THREE.ConeGeometry(0.022 - s * 0.003, 0.11 - s * 0.015, 8), clothMat);
      chitinSpike.position.set(0, torsoH * (0.86 - s * 0.2), -(torsoDepth * 0.84 + 0.04));
      chitinSpike.rotation.x = -0.85;
      spineGroup.add(chitinSpike);
    }
    if (!isLowDetail) {
      const bioTube = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.13, 8, 12), accentMat);
      bioTube.position.set(0, torsoH * 0.56, -(torsoDepth * 0.86 + 0.14));
      spineGroup.add(bioTube);
    }
  } else if (fighter.houseId === 'squats') {
    // Squat Ironhead arched exo-harness roll-cage, twin shoulder floodlights, rune-trimmed chest emblem, dorsal exo-struts & stowed mining tool-rack!
    const cageArch = new THREE.Mesh(
      new THREE.TorusGeometry(shoulderSpan * 0.92, 0.019, 10, 26, Math.PI),
      trimMat
    );
    cageArch.position.set(0, torsoH * 0.96, -(torsoDepth * 0.52));
    cageArch.rotation.x = -0.22;
    spineGroup.add(cageArch);
    // Bolted armored rune-trimmed dwarven chest emblem plate
    const kinShield = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.056, 0.024, 8), trimMat);
    kinShield.rotation.x = Math.PI / 2;
    kinShield.position.set(0, torsoH * 0.64, torsoDepth * 0.91);
    const kinRuneV = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.068, 0.016), darkSteelMat);
    kinRuneV.position.set(0, torsoH * 0.64, torsoDepth * 0.924);
    const kinRuneH = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.016, 0.016), darkSteelMat);
    kinRuneH.position.set(0, torsoH * 0.66, torsoDepth * 0.924);
    spineGroup.add(kinShield, kinRuneV, kinRuneH);
    [-1, 1].forEach((side) => {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.056, 14), darkSteelMat);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(side * shoulderSpan * 0.78, torsoH * 1.08, -(torsoDepth * 0.36));
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), accentMat);
      bulb.position.set(side * shoulderSpan * 0.78, torsoH * 1.08, -(torsoDepth * 0.36) + 0.03);
      // Heavy dorsal hydraulic exo-strut connecting lower torso into overhead roll-cage!
      const exoStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, torsoH * 0.72, 10), steelMat);
      exoStrut.position.set(side * shoulderSpan * 0.74, torsoH * 0.62, -(torsoDepth * 0.68));
      exoStrut.rotation.z = side * -0.14;
      const pistonCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.055, 10), trimMat);
      pistonCollar.position.set(side * shoulderSpan * 0.72, torsoH * 0.52, -(torsoDepth * 0.68));
      pistonCollar.rotation.z = side * -0.14;
      spineGroup.add(pod, bulb, exoStrut, pistonCollar);
    });
    // Stowed dorsal mining tool-rack (circular stone-saw blade + mining pickaxe strapped to twin-tank pack!)
    if (!isLowDetail) {
      const packBackZ = -(torsoDepth * 0.82 + 0.165);
      const sawDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.014, 16), steelMat);
      sawDisc.rotation.x = Math.PI / 2;
      sawDisc.position.set(-0.045, torsoH * 0.48, packBackZ);
      const sawHub = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.022, 12), trimMat);
      sawHub.rotation.x = Math.PI / 2;
      sawHub.position.set(-0.045, torsoH * 0.48, packBackZ - 0.004);
      const pickHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.36, 10), leatherMat);
      pickHandle.position.set(0.055, torsoH * 0.56, packBackZ - 0.01);
      pickHandle.rotation.z = -0.35;
      const pickHead = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.024, 0.026), darkSteelMat);
      pickHead.position.set(0.11, torsoH * 0.78, packBackZ - 0.01);
      pickHead.rotation.z = -0.35;
      spineGroup.add(sawDisc, sawHub, pickHandle, pickHead);
    }
  } else if (isOrlock) {
    // Rugged House Orlock studded biker leather cut, dorsal House-of-Iron cog-and-hammer emblem, hi-vis safety harness & industrial mining tools!
    [-1, 1].forEach((sx) => {
      const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.23, 0.028), leatherMat);
      lapel.position.set(sx * 0.095, torsoH * 0.68, torsoDepth * 0.86);
      lapel.rotation.z = sx * -0.18;
      // Studded biker vest brass rivets along lapels
      [0.77, 0.68, 0.59].forEach((ry) => {
        const stud = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 6), trimMat);
        stud.position.set(sx * 0.098, torsoH * ry, torsoDepth * 0.895);
        spineGroup.add(stud);
      });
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
      spineGroup.add(lapel, brace, braceBack, dRing);
    });

    // Embossed dorsal House-of-Iron Cog-and-Hammer emblem plate on back of biker cut + stowed mining pick/prybar!
    const backZ = -(torsoDepth * 0.82 + (isUnarmored ? 0.02 : 0.135));
    const cogRing = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.014, 8, 16), trimMat);
    cogRing.position.set(0, torsoH * 0.68, backZ);
    const hammerShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.125, 8), steelMat);
    hammerShaft.position.set(0, torsoH * 0.68, backZ - 0.008);
    hammerShaft.rotation.z = 0.45;
    const hammerHead = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.024, 0.02), steelMat);
    hammerHead.position.set(-0.022, torsoH * 0.73, backZ - 0.008);
    hammerHead.rotation.z = 0.45;
    spineGroup.add(cogRing, hammerShaft, hammerHead);
    if (!isLowDetail) {
      // Stowed heavy iron mining pick / prybar strapped diagonally across back pack
      const pickShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.44, 10), leatherMat);
      pickShaft.position.set(0.02, torsoH * 0.58, backZ - 0.032);
      pickShaft.rotation.z = -0.62;
      const pickHead = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.024, 0.026), darkSteelMat);
      pickHead.position.set(0.14, torsoH * 0.82, backZ - 0.032);
      pickHead.rotation.z = -0.62;
      spineGroup.add(pickShaft, pickHead);
    }

    // Bandolier heavy ammo-drum canisters on chest/waist
    if (!isLowDetail) {
      [-0.052, 0.052].forEach((ax) => {
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.044, 14), darkSteelMat);
        drum.rotation.x = Math.PI / 2;
        drum.position.set(ax, torsoH * 0.36, torsoDepth * 0.88);
        const drumRim = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.004, 6, 14), trimMat);
        drumRim.position.set(ax, torsoH * 0.36, torsoDepth * 0.902);
        spineGroup.add(drum, drumRim);
      });
    }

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
    // 1. Sculpted organic frayed 12-panel tattered patchwork robe skirt on articulated flow pivot (replaces plank BoxGeometry!)
    const ragSkirtPivot = new THREE.Group();
    ragSkirtPivot.position.set(0, 0.032, 0);
    const stripCount = 12;
    for (let i = 0; i < stripCount; i++) {
      const angle = (i / stripCount) * Math.PI * 2 + 0.18;
      // Wide open front stride slit so knees and thighs never poke through tatters
      if (Math.abs(Math.sin(angle)) < 0.44 && Math.cos(angle) > 0.62) continue;
      const stripH = (0.37 + ((i * 37) % 10) * 0.022) * profile.legRatio;
      const stripW = 0.115 + (i % 3) * 0.024;
      const stripMat =
        i % 4 === 0 ? flowingCawdorPatchMat : i % 5 === 0 ? flowingCawdorSootMat : flowingClothMat;
      const strip = new THREE.Mesh(geos.tatteredClothStrip, stripMat);
      strip.scale.set(stripW, stripH, 1.0);
      const flare = 0.24 + (i % 3) * 0.045;
      const radX = 0.182 * profile.waistScale;
      const radZ = 0.172 * profile.waistScale;
      strip.position.set(Math.sin(angle) * radX, 0, Math.cos(angle) * radZ);
      strip.rotation.order = 'YXZ';
      strip.rotation.set(-flare, angle, 0);
      strip.castShadow = true;
      ragSkirtPivot.add(strip);
    }
    hipsGroup.add(ragSkirtPivot);
    clothRig.ragSkirtPivot = ragSkirtPivot;
    clothPivots.push(ragSkirtPivot);

    // 2. Asymmetrical ragged pilgrim shoulder-shawl / poncho with stitched contrasting patches & curved frayed edge strips
    const ragMantle = new THREE.Mesh(geos.shoulderMantle, clothMat);
    ragMantle.scale.set(Math.max(0.95, shoulderSpan / 0.21), 1.06, 1.02);
    ragMantle.position.set(0, torsoH * 0.94, -0.015);
    ragMantle.rotation.z = 0.07; // crooked ragged drape
    spineGroup.add(ragMantle);

    // Contrasting stitched scrap-cloth patches & curved frayed shawl fringes hanging over chest & back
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

    // Frayed curved rag fringes around shawl rim (flowing GPU cloth!)
    for (let f = 0; f < 8; f++) {
      const fa = (f / 8) * Math.PI * 2 + 0.35;
      const fringe = new THREE.Mesh(
        geos.tatteredClothStrip,
        f % 2 === 0 ? flowingCawdorPatchMat : flowingClothMat
      );
      fringe.scale.set(0.056, 0.13 + (f % 3) * 0.032, 0.7);
      fringe.position.set(
        Math.sin(fa) * shoulderSpan * 0.94,
        torsoH * 0.76 - (f % 2) * 0.02,
        Math.cos(fa) * (torsoDepth * 0.84)
      );
      fringe.rotation.order = 'YXZ';
      fringe.rotation.set(-0.2, fa, 0);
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

    // 3b. Bound bone-and-relic ribcage straps lashed diagonally across piecemeal chest armor
    if (!isLowDetail) {
      [-1, 1].forEach((side) => {
        for (let r = 0; r < 3; r++) {
          const boneRib = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.068, 6, 8), boneMat);
          boneRib.position.set(
            side * (0.062 + r * 0.012),
            torsoH * (0.56 - r * 0.115),
            torsoDepth * 0.84
          );
          boneRib.rotation.z = Math.PI / 2 + side * (0.28 - r * 0.05);
          spineGroup.add(boneRib);
        }
      });
    }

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
    // Double-sided thickened split-tail longcoat on articulated waist pivot + GPU cloth flow!
    const coatPivot = new THREE.Group();
    coatPivot.position.set(0, 0.03, -0.022);
    const coat = new THREE.Mesh(geos.coatSkirt, flowingClothMat);
    coat.scale.set(profile.waistScale * 1.04, profile.legRatio * 0.92, 1.02);
    coat.position.set(0, -0.27 * profile.legRatio * 0.92, -0.008);
    coat.castShadow = true;
    coatPivot.add(coat);
    hipsGroup.add(coatPivot);
    clothRig.coatPivot = coatPivot;
    clothRig.coatBaseRotX = 0;
    clothPivots.push(coatPivot);

    // Sculpted layered shoulder mantle & high upturned espionage/desert collar!
    const mantle = new THREE.Mesh(geos.shoulderMantle, clothMat);
    mantle.scale.set(
      Math.max(1.0, shoulderSpan / 0.22),
      1.18,
      1.06
    );
    mantle.position.set(0, torsoH * 0.96, -0.02);
    spineGroup.add(mantle);

    if (fighter.houseId === 'delaque') {
      // High-collared ribbed espionage trenchcoat lapels framing the chest
      const highCollar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.125, 0.142, 0.115, 18, 1, true, Math.PI * 0.35, Math.PI * 1.3),
        clothMat
      );
      highCollar.position.set(0, torsoH * 1.04, -0.012);
      spineGroup.add(highCollar);
      [-1, 1].forEach((side) => {
        const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.26, 0.024), leatherMat);
        lapel.position.set(side * 0.068, torsoH * 0.62, torsoDepth * 0.87);
        lapel.rotation.z = side * -0.22;
        spineGroup.add(lapel);
        for (let b = 0; b < 3; b++) {
          const ribPip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.012, 0.016), darkSteelMat);
          ribPip.position.set(side * 0.068, torsoH * (0.72 - b * 0.1), torsoDepth * 0.89);
          ribPip.rotation.z = side * -0.22;
          spineGroup.add(ribPip);
        }
        // Twin curved Delaque spy-tendril cyber-optic sensor cables arching above the high collar!
        const tendrilCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.09, torsoH * 0.86, -(torsoDepth * 0.72)),
          new THREE.Vector3(side * 0.16, torsoH * 1.18, -(torsoDepth * 0.62)),
          new THREE.Vector3(side * 0.14, torsoH * 1.32, 0.02),
        ]);
        const tendril = new THREE.Mesh(
          new THREE.TubeGeometry(tendrilCurve, isLowDetail ? 10 : 18, 0.011, 8, false),
          darkSteelMat
        );
        const sensorTip = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 8), accentMat);
        sensorTip.position.set(side * 0.14, torsoH * 1.32, 0.03);
        spineGroup.add(tendril, sensorTip);
      });

      // Dorsal spinal neural-jack array (vertical metallic spine-ports & looped fiber-optic filaments down coat back!)
      const portZ = -(torsoDepth * 0.82 + 0.02);
      for (let p = 0; p < 4; p++) {
        const py = torsoH * (0.86 - p * 0.16);
        const jack = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.021, 0.032, 12), steelMat);
        jack.rotation.x = Math.PI / 2;
        jack.position.set(0, py, portZ);
        const led = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), accentMat);
        led.position.set(0, py, portZ - 0.018);
        spineGroup.add(jack, led);
      }
      if (!isLowDetail) {
        [-1, 1].forEach((side) => {
          const fiberCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(0, torsoH * 0.86, portZ - 0.012),
            new THREE.Vector3(side * 0.075, torsoH * 0.64, portZ - 0.052),
            new THREE.Vector3(0, torsoH * 0.38, portZ - 0.012),
          ]);
          const fiber = new THREE.Mesh(new THREE.TubeGeometry(fiberCurve, 12, 0.006, 6, false), darkSteelMat);
          spineGroup.add(fiber);
        });
      }
    } else if (fighter.houseId === 'nomads') {
      // #1 ICONIC ASH WASTE NOMAD SILHOUETTE: Sculpted insectoid Blast-Carapace segmented dorsal shell & spine-fins protruding through cloak!
      const shellCount = isLowDetail ? 3 : 4;
      for (let c = 0; c < shellCount; c++) {
        const plateW = (0.28 - c * 0.035) * profile.shoulderScale;
        const shellPlate = new THREE.Mesh(
          new THREE.SphereGeometry(plateW * 0.58, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.48),
          armorMat
        );
        shellPlate.scale.set(1.18, 0.62, 0.86);
        shellPlate.position.set(0, torsoH * (0.94 - c * 0.145), -(torsoDepth * 0.78 + 0.05 + c * 0.012));
        shellPlate.rotation.x = -Math.PI * 0.48;
        shellPlate.castShadow = true;
        spineGroup.add(shellPlate);

        // Twin serrated chitin spine-fins rising cleanly from the dorsal shell
        [-1, 1].forEach((side) => {
          const fin = new THREE.Mesh(
            new THREE.ConeGeometry(0.018, 0.14 - c * 0.018, 6),
            c % 2 === 0 ? boneMat : trimMat
          );
          fin.scale.set(0.45, 1.0, 1.35);
          fin.position.set(
            side * (0.068 - c * 0.008),
            torsoH * (1.02 - c * 0.135),
            -(torsoDepth * 0.82 + 0.095)
          );
          fin.rotation.set(-0.62, 0, side * -0.24);
          spineGroup.add(fin);
        });
      }
      // Sky-Mantle asymmetrical storm-cloak layered across left shoulder
      const skyMantle = new THREE.Mesh(geos.shoulderMantle, leatherMat);
      skyMantle.scale.set(0.82, 0.92, 0.88);
      skyMantle.position.set(-0.045, torsoH * 0.94, 0.01);
      skyMantle.rotation.z = 0.24;
      spineGroup.add(skyMantle);
    }
  } else if (traits.hasTabard && !isCorpseGrinder) {
    // Flowing sculpted pleated cloth tabards hanging vertically by gravity at rest (kick out on stride!)
    const frontTabardPivot = new THREE.Group();
    frontTabardPivot.position.set(0, 0.052, 0.156 * profile.waistScale);
    frontTabardPivot.rotation.x = -0.03;
    const tabard = new THREE.Mesh(geos.sculptedTabard, flowingClothMat);
    tabard.scale.set(1.02, 0.94, 1.0);
    tabard.castShadow = true;
    frontTabardPivot.add(tabard);

    const backTabardPivot = new THREE.Group();
    backTabardPivot.position.set(0, 0.052, -0.156 * profile.waistScale);
    backTabardPivot.rotation.order = 'YXZ';
    backTabardPivot.rotation.set(-0.04, Math.PI, 0);
    const tabardBack = new THREE.Mesh(geos.sculptedTabard, flowingClothMat);
    tabardBack.scale.set(1.08, 0.9, 1.0);
    tabardBack.castShadow = true;
    backTabardPivot.add(tabardBack);

    hipsGroup.add(frontTabardPivot, backTabardPivot);
    clothRig.frontTabardPivot = frontTabardPivot;
    clothRig.backTabardPivot = backTabardPivot;
    clothRig.frontTabardBaseRotX = -0.03;
    clothRig.backTabardBaseRotX = -0.04;
    clothPivots.push(frontTabardPivot, backTabardPivot);
  }

  if (traits.hasHalfCape && !isSpyrer && !isCorpseGrinder) {
    // Wrap-over shoulder yoke cloak hanging naturally down the back with gravity counter-pitch!
    const capePivot = new THREE.Group();
    capePivot.position.set(isLeader ? 0 : -0.015, torsoH * 0.93, -(torsoDepth * 0.56));
    capePivot.rotation.x = -0.02;
    const cape = new THREE.Mesh(geos.drapedCape, flowingClothMat);
    const capeWidthScale = Math.max(0.84, (shoulderSpan * 2.08) / 0.5);
    cape.scale.set(capeWidthScale, 1.02, 1.0);
    cape.castShadow = true;
    capePivot.add(cape);
    spineGroup.add(capePivot);
    clothRig.capePivot = capePivot;
    clothRig.capeBaseRotX = -0.02;
    clothPivots.push(capePivot);

    // Ornate chest clasps anchored cleanly where the wrap-over shoulder yoke meets the front collarbone
    [-1, 1].forEach((side) => {
      const clasp = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.02, 16), trimMat);
      clasp.rotation.x = Math.PI / 2;
      clasp.position.set(side * shoulderSpan * 0.58, torsoH * 0.89, torsoDepth * 0.48);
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
    // House Helmawr aristocratic gold filigree trim & glowing power-conduit veins across all 4 Spyrer hunting rigs!
    [-1, 1].forEach((side) => {
      const filigree = new THREE.Mesh(new THREE.BoxGeometry(0.018, torsoH * 0.52, 0.022), trimMat);
      filigree.position.set(side * 0.072 * profile.shoulderScale, torsoH * 0.56, torsoDepth * 0.88);
      filigree.rotation.z = side * 0.28;
      const vein = new THREE.Mesh(new THREE.BoxGeometry(0.01, torsoH * 0.44, 0.026), accentMat);
      vein.position.set(side * 0.056 * profile.shoulderScale, torsoH * 0.56, torsoDepth * 0.888);
      vein.rotation.z = side * 0.28;
      spineGroup.add(filigree, vein);
    });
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
      const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.24, 10, 20), trimMat);
      tank.position.set(tx, torsoH * 0.62, -(torsoDepth * 0.82 + 0.07));
      // Twin ribbed breather hoses curving from dorsal tanks over shoulders toward hood/respirator
      const hoseCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(tx, torsoH * 0.84, -(torsoDepth * 0.82 + 0.07)),
        new THREE.Vector3(tx * 1.45, torsoH * 1.06, -(torsoDepth * 0.32)),
        new THREE.Vector3(tx * 0.85, torsoH * 1.02, 0.06),
      ]);
      const breatherHose = new THREE.Mesh(
        new THREE.TubeGeometry(hoseCurve, isLowDetail ? 8 : 16, 0.013, 8, false),
        darkSteelMat
      );
      spineGroup.add(tank, breatherHose);
    });
    const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.28, 20), clothMat);
    bedroll.rotation.z = Math.PI / 2;
    bedroll.position.set(0, torsoH * 0.26, -(torsoDepth * 0.82 + 0.09));
    // Ash Waste Nomad tall twin-antenna weather-vane mast!
    const mastPole = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.56, 10), steelMat);
    mastPole.position.set(0.11, torsoH * 1.24, -(torsoDepth * 0.82 + 0.08));
    mastPole.rotation.z = -0.1;
    const vaneCross = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.014, 0.014), trimMat);
    vaneCross.position.set(0.135, torsoH * 1.66, -(torsoDepth * 0.82 + 0.08));
    const vaneTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 1), accentMat);
    vaneTip.position.set(0.145, torsoH * 1.84, -(torsoDepth * 0.82 + 0.08));
    spineGroup.add(bedroll, mastPole, vaneCross, vaneTip);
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
  } else if (fighter.houseId === 'delaque') {
    // Low-profile Delaque stealth silence-harness (replaces bulky field rucksack so spinal neural-jack array shines!)
    const stealthPlate = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.036), darkSteelMat);
    stealthPlate.position.set(0, torsoH * 0.62, -(torsoDepth * 0.81));
    [-1, 1].forEach((sx) => {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.28, 0.024), leatherMat);
      strap.position.set(sx * 0.075, torsoH * 0.64, -(torsoDepth * 0.8));
      spineGroup.add(strap);
    });
    spineGroup.add(stealthPlate);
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

  if (traits.hasHipPouches && !isLowDetail) {
    const pouch = new THREE.Mesh(geos.pouch, leatherMat);
    pouch.position.set(-(hipSpan + 0.05), 0.05, 0.075);
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.068), trimMat);
    clasp.position.set(-(hipSpan + 0.05), 0.06, 0.076);
    microPropsHips.add(pouch, clasp);
  }

  if (traits.hasGrenades && !isLowDetail) {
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
      microPropsHips.add(gren, pin);
    });
  }

  if (traits.hasCanteen && !isLowDetail) {
    const flask = new THREE.Mesh(geos.canteen, steelMat);
    flask.position.set(-(hipSpan + 0.035), 0.05, -0.1);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.024, 16), trimMat);
    cap.position.set(-(hipSpan + 0.035), 0.112, -0.1);
    microPropsHips.add(flask, cap);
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
    microPropsHips.add(rope);
  }

  if (traits.hasTrophyCharm || isCorpseGrinder) {
    const skull = new THREE.Mesh(geos.skullCharm, boneMat);
    skull.scale.setScalar(isCorpseGrinder ? 1.25 : 1.0);
    skull.position.set(-hipSpan * 0.95, 0.04, 0.148 * profile.waistScale);
    microPropsHips.add(skull);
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
    } else if (fighter.houseId === 'escher') {
      // Escher spiked/studded asymmetric punk pauldron accents!
      const spikeCount = side === -1 ? 3 : 2;
      for (let sp = 0; sp < spikeCount; sp++) {
        const ang = (sp - (spikeCount - 1) * 0.5) * 0.42;
        const punkSpike = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.075, 8), steelMat);
        punkSpike.position.set(
          side * 0.088 * pScale * profile.limbThickness,
          0.055 * pScale,
          Math.sin(ang) * 0.068
        );
        punkSpike.rotation.z = side * -0.78;
        punkSpike.rotation.x = ang * 0.5;
        pivot.add(punkSpike);
      }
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

  // --- HOUSE-SPECIFIC LIMB-MOUNTED SILHOUETTE GEAR (ARMS & LEGS) ---
  if (isGoliath && !isLowDetail) {
    // Exposed Goliath bicep & forearm hydraulic stimm-cables running cleanly down outer arms!
    [
      { side: -1, rig: leftArmRig },
      { side: 1, rig: rightArmRig },
    ].forEach(({ side, rig }) => {
      const bicepCable = new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(side * 0.064 * profile.limbThickness, -0.05, -0.015),
            new THREE.Vector3(side * 0.082 * profile.limbThickness, -0.14, -0.01),
            new THREE.Vector3(side * 0.058 * profile.limbThickness, -0.23, 0.008),
          ]),
          10,
          0.009,
          8,
          false
        ),
        accentMat
      );
      const wristClamp = new THREE.Mesh(
        new THREE.TorusGeometry(0.044 * profile.limbThickness, 0.009, 8, 16),
        darkSteelMat
      );
      wristClamp.rotation.x = Math.PI / 2;
      wristClamp.position.y = -0.17;
      rig.shoulderPivot.add(bicepCable);
      rig.elbowPivot.add(wristClamp);
    });
  } else if (fighter.houseId === 'vansaar') {
    // Van Saar glowing hexagonal energy shield-emitter nodes mounted on outer forearms!
    [
      { side: -1, rig: leftArmRig },
      { side: 1, rig: rightArmRig },
    ].forEach(({ side, rig }) => {
      const emitterFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.022, 6), darkSteelMat);
      emitterFrame.rotation.z = Math.PI / 2;
      emitterFrame.position.set(side * 0.052 * profile.limbThickness, -0.13, 0.012);
      const emitterCore = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.026, 6), accentMat);
      emitterCore.rotation.z = Math.PI / 2;
      emitterCore.position.set(side * 0.054 * profile.limbThickness, -0.13, 0.012);
      rig.elbowPivot.add(emitterFrame, emitterCore);
    });
  } else if (fighter.houseId === 'enforcers') {
    // Palanite Enforcer segmented thigh & angular riot-greave shin armor plates!
    [
      { side: -1, leg: leftLegRig },
      { side: 1, leg: rightLegRig },
    ].forEach(({ side, leg }) => {
      const thighPlate = new THREE.Mesh(
        new THREE.BoxGeometry(0.045 * profile.limbThickness, legH * 0.3, 0.115 * profile.limbThickness),
        armorMat
      );
      thighPlate.position.set(side * 0.068 * profile.limbThickness, -legH * 0.24, 0.012);
      const shinGreave = new THREE.Mesh(
        new THREE.BoxGeometry(0.11 * profile.limbThickness, legH * 0.34, 0.052 * profile.limbThickness),
        armorMat
      );
      shinGreave.position.set(0, -legH * 0.24, 0.062 * profile.limbThickness);
      const greaveTrim = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, legH * 0.32, 0.018),
        trimMat
      );
      greaveTrim.position.set(0, -legH * 0.24, 0.088 * profile.limbThickness);
      leg.hipPivot.add(thighPlate);
      leg.kneePivot.add(shinGreave, greaveTrim);
    });
  } else if (fighter.houseId === 'squats') {
    // Ironhead Squat heavy hydraulic exo-piston braces running along outer thighs!
    [
      { side: -1, leg: leftLegRig },
      { side: 1, leg: rightLegRig },
    ].forEach(({ side, leg }) => {
      const pistonOuter = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.024, legH * 0.36, 10),
        darkSteelMat
      );
      pistonOuter.position.set(side * 0.084 * profile.limbThickness, -legH * 0.24, 0);
      const pistonRod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.012, legH * 0.44, 10),
        steelMat
      );
      pistonRod.position.set(side * 0.084 * profile.limbThickness, -legH * 0.28, 0);
      const hipHinge = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.036, 12), trimMat);
      hipHinge.rotation.z = Math.PI / 2;
      hipHinge.position.set(side * 0.084 * profile.limbThickness, -legH * 0.06, 0);
      leg.hipPivot.add(pistonOuter, pistonRod, hipHinge);
    });
  } else if (fighter.houseId === 'nomads' && !isLowDetail) {
    // Ash Waste Nomad layered forearm & shin desert dust-wraps!
    [leftArmRig.elbowPivot, rightArmRig.elbowPivot].forEach((ep) => {
      for (let w = 0; w < 3; w++) {
        const wrap = new THREE.Mesh(
          new THREE.TorusGeometry(0.043 * profile.limbThickness, 0.01, 6, 14),
          w % 2 === 0 ? clothMat : leatherMat
        );
        wrap.rotation.x = Math.PI / 2 + (w % 2 === 0 ? 0.18 : -0.15);
        wrap.position.y = -(0.075 + w * 0.048);
        ep.add(wrap);
      }
    });
    [leftLegRig.kneePivot, rightLegRig.kneePivot].forEach((kp) => {
      for (let w = 0; w < 3; w++) {
        const wrap = new THREE.Mesh(
          new THREE.TorusGeometry(0.058 * profile.limbThickness, 0.012, 6, 16),
          w % 2 === 0 ? clothMat : leatherMat
        );
        wrap.rotation.x = Math.PI / 2 + (w % 2 === 0 ? 0.14 : -0.14);
        wrap.position.y = -(legH * (0.14 + w * 0.092));
        kp.add(wrap);
      }
    });
  } else if (fighter.houseId === 'genestealer' && (isChampion || isSpecialist)) {
    // Acolyte Hybrid / Aberrant exposed alien chitinous shoulder & forearm growths!
    [
      { side: -1, rig: leftArmRig },
      { side: 1, rig: rightArmRig },
    ].forEach(({ side, rig }) => {
      for (let c = 0; c < 2; c++) {
        const shSpine = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.095, 7), clothMat);
        shSpine.position.set(side * (0.075 + c * 0.012), 0.06 - c * 0.055, -0.02);
        shSpine.rotation.z = side * -(0.55 + c * 0.25);
        const armSpine = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.082, 7), clothMat);
        armSpine.position.set(side * 0.056 * profile.limbThickness, -0.08 - c * 0.065, -0.015);
        armSpine.rotation.z = side * -0.95;
        rig.shoulderPivot.add(shSpine);
        rig.elbowPivot.add(armSpine);
      }
    });
  } else if (isSpyrer && spyrerRig) {
    // Signature Spyrer integrated forearm/wrist hunting weaponry!
    [
      { side: -1, rig: leftArmRig },
      { side: 1, rig: rightArmRig },
    ].forEach(({ side, rig }) => {
      if (spyrerRig === 'orrus') {
        // Oversized Orrus power-fist knuckle-duster gauntlets & wrist-mounted twin bolt/volkite barrels!
        const gauntlet = new THREE.Mesh(
          new THREE.BoxGeometry(0.115 * profile.limbThickness, 0.17, 0.125 * profile.limbThickness),
          armorMat
        );
        gauntlet.position.set(0, -0.165, 0.012);
        const knuckleBar = new THREE.Mesh(new THREE.BoxGeometry(0.122 * profile.limbThickness, 0.036, 0.044), trimMat);
        knuckleBar.position.set(0, -0.235, 0.052);
        [-0.02, 0.02].forEach((bx) => {
          const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.14, 10), steelMat);
          barrel.position.set(side * 0.068 * profile.limbThickness + bx * 0.4, -0.18, 0.025);
          const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), accentMat);
          muzzle.position.set(side * 0.068 * profile.limbThickness + bx * 0.4, -0.252, 0.025);
          rig.elbowPivot.add(barrel, muzzle);
        });
        rig.elbowPivot.add(gauntlet, knuckleBar);
      } else if (spyrerRig === 'yeld') {
        // Yeld sleek gauntlet-mounted twin laser emitters
        [-0.016, 0.016].forEach((lx) => {
          const laserPod = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.18, 10), darkSteelMat);
          laserPod.position.set(side * 0.056 * profile.limbThickness + lx * 0.4, -0.16, 0.018);
          const emitterTip = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.032, 8), accentMat);
          emitterTip.rotation.x = Math.PI;
          emitterTip.position.set(side * 0.056 * profile.limbThickness + lx * 0.4, -0.26, 0.018);
          rig.elbowPivot.add(laserPod, emitterTip);
        });
      } else if (spyrerRig === 'malcadon') {
        // Malcadon paired venomous forearm grappling-claws & web-spinner pods
        const webPod = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.085, 8, 12), darkSteelMat);
        webPod.position.set(side * 0.058 * profile.limbThickness, -0.13, -0.015);
        rig.elbowPivot.add(webPod);
        [-0.022, 0.022].forEach((cz) => {
          const claw = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.18, 6), steelMat);
          claw.rotation.x = Math.PI;
          claw.position.set(side * 0.062 * profile.limbThickness, -0.24, cz + 0.015);
          rig.elbowPivot.add(claw);
        });
      } else {
        // Jakara forearm-mounted shimmering hexagonal Mirror-Shield emitter (left arm) & aristocratic gold cuff (right arm)
        if (side === -1) {
          const emitterBase = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 0.028, 6), trimMat);
          emitterBase.rotation.z = Math.PI / 2;
          emitterBase.position.set(-0.056 * profile.limbThickness, -0.15, 0.018);
          const mirrorDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.014, 6), accentMat);
          mirrorDisc.rotation.z = Math.PI / 2;
          mirrorDisc.position.set(-0.082 * profile.limbThickness, -0.15, 0.022);
          const mirrorRim = new THREE.Mesh(new THREE.TorusGeometry(0.116, 0.008, 6, 6), trimMat);
          mirrorRim.rotation.y = Math.PI / 2;
          mirrorRim.position.set(-0.082 * profile.limbThickness, -0.15, 0.022);
          rig.elbowPivot.add(emitterBase, mirrorDisc, mirrorRim);
        } else {
          const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.044 * profile.limbThickness, 0.04 * profile.limbThickness, 0.08, 12), trimMat);
          cuff.position.set(0, -0.16, 0);
          rig.elbowPivot.add(cuff);
        }
      }
    });
  } else if (fighter.houseId === 'chaos_helot') {
    // Spiked Chaos Cult pauldrons + Warp Witch crackling orb + grotesque Chaos Spawn tendrils
    [
      { side: -1, rig: leftArmRig },
      { side: 1, rig: rightArmRig },
    ].forEach(({ side, rig }) => {
      for (let s = 0; s < 3; s++) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.11, 6), darkSteelMat);
        spike.position.set(side * (0.07 + s * 0.014), 0.075 - s * 0.035, (s - 1) * 0.032);
        spike.rotation.z = side * -(0.65 + s * 0.22);
        rig.shoulderPivot.add(spike);
      }
      if (fighter.chaosSpawn) {
        // Oversized mutated warp-claws & writhing dorsal tendrils
        for (let c = 0; c < 3; c++) {
          const claw = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.24, 6), boneMat);
          claw.rotation.x = Math.PI;
          claw.position.set((c - 1) * 0.032, -0.24, 0.03);
          rig.elbowPivot.add(claw);
        }
      }
    });
    if (isSpecialist && !fighter.chaosSpawn) {
      // Cult Witch hovering warp-flame sigil orb above left wrist
      const warpOrb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.055, 1),
        new THREE.MeshStandardMaterial({
          color: 0xe879f9,
          emissive: 0xc026d3,
          emissiveIntensity: 2.2,
          roughness: 0.2,
        })
      );
      warpOrb.position.set(0, -0.2, 0.055);
      leftArmRig.elbowPivot.add(warpOrb);
    }
  } else if (fighter.houseId === 'venators') {
    if (abhuman === 'beastman') {
      // Beastman shaggy dark fur shoulder pelt mantle + crossed spiked strap + iron wrist shackles
      const furMantleMat = new THREE.MeshStandardMaterial({
        color: 0x3a2519,
        roughness: 0.94,
        metalness: 0.02,
      });
      const peltMantle = new THREE.Mesh(
        new THREE.CylinderGeometry(shoulderSpan * 0.96, shoulderSpan * 1.12, 0.14, 14),
        furMantleMat
      );
      peltMantle.scale.set(1.06, 1.0, 0.72);
      peltMantle.position.set(0, torsoH * 0.84, -0.015);
      const peltTail = new THREE.Mesh(new THREE.BoxGeometry(shoulderSpan * 1.15, 0.24, 0.055), furMantleMat);
      peltTail.position.set(0, torsoH * 0.62, -(torsoDepth * 0.52 + 0.032));
      peltTail.rotation.x = 0.12;
      spineGroup.add(peltMantle, peltTail);
      [-1, 1].forEach((side) => {
        const hornStud = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.07, 7), boneMat);
        hornStud.position.set(side * (shoulderSpan * 0.94), torsoH * 0.92, 0.01);
        hornStud.rotation.z = side * -0.65;
        spineGroup.add(hornStud);
      });
      [leftArmRig.elbowPivot, rightArmRig.elbowPivot].forEach((elbow) => {
        const shackle = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.052, 12), darkSteelMat);
        shackle.position.set(0, -0.175, 0);
        elbow.add(shackle);
      });
    } else if (abhuman === 'ogryn') {
      // Ogryn colossal bolted scrap-iron slab pauldron + heavy chest ammo harness + iron wrist bracers
      const slabMain = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.2), darkSteelMat);
      slabMain.position.set(-0.08, 0.04, 0);
      slabMain.rotation.z = 0.24;
      const slabTrim = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.03, 0.21), trimMat);
      slabTrim.position.set(-0.085, 0.11, 0);
      slabTrim.rotation.z = 0.24;
      leftArmRig.shoulderPivot.add(slabMain, slabTrim);

      // Heavy diagonal munitions bandolier with oversized brass shells across Ogryn chest
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.068, torsoH * 1.15, torsoDepth * 1.16), leatherMat);
      strap.position.set(0, torsoH * 0.48, 0.004);
      strap.rotation.z = 0.56;
      spineGroup.add(strap);
      for (let b = -1; b <= 1; b++) {
        const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.075, 10), trimMat);
        shell.position.set(b * 0.06, torsoH * 0.5 + b * 0.055, torsoDepth * 0.58 + 0.015);
        shell.rotation.z = 0.56;
        spineGroup.add(shell);
      }
      [leftArmRig.elbowPivot, rightArmRig.elbowPivot].forEach((elbow) => {
        const bracer = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.056, 0.11, 12), steelMat);
        bracer.position.set(0, -0.155, 0);
        elbow.add(bracer);
      });
    } else if (abhuman === 'squat') {
      // Squat Venator riveted prospector pauldrons & expedition bedroll pack
      [-1, 1].forEach((side) => {
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.098, 0.11, 12), armorMat);
        pad.position.set(side * -0.02, 0.03, 0);
        pad.rotation.z = side * 0.35;
        const padRim = new THREE.Mesh(new THREE.TorusGeometry(0.086, 0.012, 8, 16), trimMat);
        padRim.rotation.x = Math.PI / 2;
        padRim.position.set(side * -0.02, -0.018, 0);
        (side === -1 ? leftArmRig : rightArmRig).shoulderPivot.add(pad, padRim);
      });
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.13), leatherMat);
      pack.position.set(0, torsoH * 0.55, -(torsoDepth * 0.52 + 0.06));
      const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.3, 14), clothMat);
      bedroll.rotation.z = Math.PI / 2;
      bedroll.position.set(0, torsoH * 0.78, -(torsoDepth * 0.52 + 0.06));
      spineGroup.add(pack, bedroll);
    } else if (abhuman === 'ratling') {
      // Ratling camo-sniper shoulder poncho + oversized expedition pack & brass ration canteen
      const ponchoMat = new THREE.MeshStandardMaterial({
        color: 0x4b5336,
        roughness: 0.9,
        metalness: 0.04,
      });
      const poncho = new THREE.Mesh(
        new THREE.CylinderGeometry(shoulderSpan * 0.9, shoulderSpan * 1.38, 0.24, 16),
        ponchoMat
      );
      poncho.scale.set(1.06, 1.0, 0.76);
      poncho.position.set(0, torsoH * 0.76, -0.01);
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.15), leatherMat);
      pack.position.set(0, torsoH * 0.5, -(torsoDepth * 0.52 + 0.075));
      const canteen = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.044, 14), trimMat);
      canteen.rotation.x = Math.PI / 2;
      canteen.position.set(0.075, torsoH * 0.42, -(torsoDepth * 0.52 + 0.155));
      const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.28, 12), ponchoMat);
      bedroll.rotation.z = Math.PI / 2;
      bedroll.position.set(0, torsoH * 0.73, -(torsoDepth * 0.52 + 0.08));
      spineGroup.add(poncho, pack, canteen, bedroll);
    } else {
      // Asymmetric bounty hunter reinforced pauldron & tactical forearm vambrace
      const trophyPad = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.12), trimMat);
      trophyPad.position.set(-0.06, 0.03, 0);
      leftArmRig.shoulderPivot.add(trophyPad);
      const gauntletRig = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.11, 10), darkSteelMat);
      gauntletRig.position.set(0, -0.15, 0);
      rightArmRig.elbowPivot.add(gauntletRig);
    }
  } else if (fighter.houseId === 'outcasts') {
    // Underhive Outcasts: scavenged mismatched shoulder plate, diagonal rope coil & scrap pouches
    const scrapPauldron = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.11, 0.14), darkSteelMat);
    scrapPauldron.position.set(-0.058, 0.032, 0);
    scrapPauldron.rotation.z = 0.28;
    const scrapTrim = new THREE.Mesh(new THREE.BoxGeometry(0.136, 0.02, 0.146), trimMat);
    scrapTrim.position.set(-0.06, 0.082, 0);
    scrapTrim.rotation.z = 0.28;
    leftArmRig.shoulderPivot.add(scrapPauldron, scrapTrim);

    // Diagonal scavenged rope & satchel strap
    const ropeCoil = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.016, 8, 16), leatherMat);
    ropeCoil.position.set(shoulderSpan * 0.56, torsoH * 0.24, -(torsoDepth * 0.5 + 0.03));
    ropeCoil.rotation.y = 0.35;
    spineGroup.add(ropeCoil);

    // Elevated Leader Archetype signature torso/back kits
    if (isLeader) {
      const arch = fighter.outcastArchetype || 'survivor';
      if (arch === 'survivor') {
        // Trophy beast-pelt mantle & twin skull studs across shoulders
        const peltMat = new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 0.92, metalness: 0.03 });
        const pelt = new THREE.Mesh(
          new THREE.CylinderGeometry(shoulderSpan * 0.95, shoulderSpan * 1.1, 0.12, 14),
          peltMat
        );
        pelt.scale.set(1.05, 1, 0.72);
        pelt.position.set(0, torsoH * 0.86, -0.015);
        spineGroup.add(pelt);
        [-1, 1].forEach((side) => {
          const skull = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), boneMat);
          skull.position.set(side * (shoulderSpan * 0.86), torsoH * 0.92, 0.02);
          spineGroup.add(skull);
        });
      } else if (arch === 'gunslinger') {
        // Upturned outlaw duster collar & twin leather hip holsters
        const collar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.135, 0.118, 0.09, 16, 1, true, Math.PI * 0.25, Math.PI * 1.5),
          leatherMat
        );
        collar.position.set(0, torsoH * 0.96, -0.01);
        spineGroup.add(collar);
        [-1, 1].forEach((side) => {
          const holster = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.14, 0.068), leatherMat);
          holster.position.set(side * (hipSpan * 1.45), -0.06, 0.02);
          holster.rotation.z = side * -0.18;
          hipsGroup.add(holster);
        });
      } else if (arch === 'mastermind') {
        // Brass vox-caster backpack with twin comms antennae & glowing telemetry dial
        const voxPack = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.11), darkSteelMat);
        voxPack.position.set(0, torsoH * 0.56, -(torsoDepth * 0.5 + 0.06));
        const voxGrill = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.02), trimMat);
        voxGrill.position.set(0, torsoH * 0.58, -(torsoDepth * 0.5 + 0.115));
        const ant1 = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.009, 0.34, 8), steelMat);
        ant1.position.set(0.065, torsoH * 0.86, -(torsoDepth * 0.5 + 0.06));
        const ant2 = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.007, 0.24, 8), trimMat);
        ant2.position.set(-0.065, torsoH * 0.8, -(torsoDepth * 0.5 + 0.06));
        spineGroup.add(voxPack, voxGrill, ant1, ant2);
      } else if (arch === 'wyrd') {
        // Orbiting glowing warp-conduit arcane ring behind shoulders + glowing rune orb
        const warpMat = new THREE.MeshStandardMaterial({
          color: 0xc084fc,
          emissive: 0x9333ea,
          emissiveIntensity: 2.3,
          roughness: 0.18,
        });
        const halo = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.012, 10, 28), warpMat);
        halo.position.set(0, torsoH * 0.94, -(torsoDepth * 0.48 + 0.05));
        const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 1), warpMat);
        orb.position.set(0, -0.2, 0.06);
        leftArmRig.elbowPivot.add(orb);
        spineGroup.add(halo);
      }
    }
  }

  // --- BESPOKE 3D COMPOSITE SCULPTURES FOR ALL 9 ICONIC NECROMUNDA BRUTES ---
  if (bruteVariant) {
    const glowCyanMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 2.1,
      roughness: 0.15,
    });
    const glowAmberMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 2.0,
      roughness: 0.18,
    });
    const glowToxicMat = new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x16a34a,
      emissiveIntensity: 2.2,
      roughness: 0.18,
    });

    if (bruteVariant === 'ambot') {
      // Luther Pattern Ambot: domed industrial carapace shell, dorsal exhaust pipes, hydraulic pistons & twin tunneling pincer claws
      const carapaceDome = new THREE.Mesh(
        new THREE.SphereGeometry(shoulderSpan * 0.92, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
        armorMat
      );
      carapaceDome.scale.set(1.06, 0.85, 0.92);
      carapaceDome.position.set(0, torsoH * 0.62, -0.02);
      const hazardBand = new THREE.Mesh(
        new THREE.BoxGeometry(shoulderSpan * 1.4, 0.05, torsoDepth * 1.08),
        trimMat
      );
      hazardBand.position.set(0, torsoH * 0.52, 0.01);
      spineGroup.add(carapaceDome, hazardBand);

      [-1, 1].forEach((side) => {
        // Dorsal exhaust stacks
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.04, 0.34, 12), darkSteelMat);
        stack.position.set(side * 0.13, torsoH * 0.92, -(torsoDepth * 0.45 + 0.07));
        stack.rotation.x = -0.18;
        const cap = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.009, 8, 14), trimMat);
        cap.rotation.x = Math.PI / 2;
        cap.position.set(side * 0.13, torsoH * 1.08, -(torsoDepth * 0.45 + 0.1));
        // Shoulder hydraulic pistons
        const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.22, 10), steelMat);
        piston.position.set(side * (shoulderSpan * 0.82), torsoH * 0.78, 0.05);
        piston.rotation.z = side * -0.35;
        spineGroup.add(stack, cap, piston);

        // Oversized twin tunneling pincer claws on both forearms
        const elbow = side === -1 ? leftArmRig.elbowPivot : rightArmRig.elbowPivot;
        const housing = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.15), armorMat);
        housing.position.set(0, -0.21, 0.01);
        const upperJaw = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.2, 6), steelMat);
        upperJaw.rotation.x = Math.PI;
        upperJaw.rotation.z = 0.26;
        upperJaw.position.set(-0.04, -0.34, 0.03);
        const lowerJaw = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.2, 6), steelMat);
        lowerJaw.rotation.x = Math.PI;
        lowerJaw.rotation.z = -0.26;
        lowerJaw.position.set(0.04, -0.34, 0.03);
        elbow.add(housing, upperJaw, lowerJaw);
      });
    } else if (bruteVariant === 'servitor_ogryn') {
      // Jotunn Servitor Ogryn: heavy bolted furnace chest, dorsal generator power-pack with hoses & massive augmetic crushing fist
      const chestSlab = new THREE.Mesh(new THREE.BoxGeometry(shoulderSpan * 1.35, torsoH * 0.62, 0.08), darkSteelMat);
      chestSlab.position.set(0, torsoH * 0.56, torsoDepth * 0.5 + 0.02);
      const genPack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 0.18), darkSteelMat);
      genPack.position.set(0, torsoH * 0.56, -(torsoDepth * 0.5 + 0.09));
      const genCore = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.26, 14), glowAmberMat);
      genCore.position.set(0, torsoH * 0.58, -(torsoDepth * 0.5 + 0.18));
      spineGroup.add(chestSlab, genPack, genCore);
      // Giant industrial augmetic crushing gauntlet on left forearm
      const fistCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.088, 0.22, 12), armorMat);
      fistCuff.position.set(0, -0.2, 0);
      const fistBlock = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.17, 0.16), steelMat);
      fistBlock.position.set(0, -0.34, 0.02);
      const fistStud = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.04), trimMat);
      fistStud.position.set(0, -0.4, 0.09);
      leftArmRig.elbowPivot.add(fistCuff, fistBlock, fistStud);
    } else if (bruteVariant === 'khimerix') {
      // Escher Khimerix: arched spine bone ridges, glowing green toxin vials, elongated serrated predator claws
      for (let i = 0; i < 4; i++) {
        const ridge = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.18 - i * 0.02, 7), boneMat);
        ridge.position.set(0, torsoH * (0.86 - i * 0.18), -(torsoDepth * 0.48 + 0.05));
        ridge.rotation.x = -0.85;
        spineGroup.add(ridge);
      }
      [-0.1, 0.1].forEach((vx) => {
        const vial = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.15, 10), glowToxicMat);
        vial.position.set(vx, torsoH * 0.72, -(torsoDepth * 0.48 + 0.06));
        vial.rotation.x = -0.25;
        spineGroup.add(vial);
      });
      [leftArmRig.elbowPivot, rightArmRig.elbowPivot].forEach((elbow) => {
        for (let c = -1; c <= 1; c++) {
          const talon = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.24, 6), boneMat);
          talon.rotation.x = Math.PI + 0.15;
          talon.position.set(c * 0.032, -0.32, 0.04);
          elbow.add(talon);
        }
      });
    } else if (bruteVariant === 'zerker') {
      // Goliath 'Zerker: erupting pale bone spurs, cracked glowing dorsal stimm-tanks & giant asymmetric battering fist
      [-1, 1].forEach((side) => {
        for (let s = 0; s < 3; s++) {
          const spur = new THREE.Mesh(new THREE.ConeGeometry(0.032 - s * 0.005, 0.24 - s * 0.04, 7), boneMat);
          spur.position.set(side * (shoulderSpan * 0.85), torsoH * (0.9 - s * 0.16), -0.02 + s * 0.02);
          spur.rotation.z = side * -(0.55 + s * 0.28);
          spineGroup.add(spur);
        }
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.24, 12), glowAmberMat);
        tank.position.set(side * 0.095, torsoH * 0.62, -(torsoDepth * 0.48 + 0.06));
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.04, 12), darkSteelMat);
        cap.position.set(side * 0.095, torsoH * 0.74, -(torsoDepth * 0.48 + 0.06));
        spineGroup.add(tank, cap);
      });
      // Asymmetric giant gene-mutated battering fist on left arm
      const megaFist = new THREE.Mesh(new THREE.DodecahedronGeometry(0.115, 1), skinMat);
      megaFist.position.set(0, -0.32, 0.02);
      const knuckleSpike = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.12, 6), boneMat);
      knuckleSpike.rotation.x = Math.PI / 2;
      knuckleSpike.position.set(0, -0.32, 0.13);
      leftArmRig.elbowPivot.add(megaFist, knuckleSpike);
    } else if (bruteVariant === 'arachni_rig') {
      // Van Saar Arachni-Rig: dorsal thruster carapace & 4 articulated upper servo-arms arching overhead with plasma claws
      const exoPack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.3, 0.16), armorMat);
      exoPack.position.set(0, torsoH * 0.62, -(torsoDepth * 0.5 + 0.07));
      const thrusters = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.16, 12), glowCyanMat);
      thrusters.position.set(0, torsoH * 0.46, -(torsoDepth * 0.5 + 0.12));
      spineGroup.add(exoPack, thrusters);
      [-1, 1].forEach((side) => {
        [0, 1].forEach((tier) => {
          const upperSeg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.34, 10), darkSteelMat);
          upperSeg.position.set(side * (0.16 + tier * 0.08), torsoH * (0.94 + tier * 0.14), -0.06);
          upperSeg.rotation.z = side * -(0.45 + tier * 0.26);
          const foreSeg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.32, 10), steelMat);
          foreSeg.position.set(side * (0.31 + tier * 0.09), torsoH * (1.06 + tier * 0.08), 0.08);
          foreSeg.rotation.x = 0.78;
          foreSeg.rotation.z = side * 0.25;
          const clawTip = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.12, 8), glowCyanMat);
          clawTip.position.set(side * (0.32 + tier * 0.09), torsoH * (0.98 + tier * 0.08), 0.22);
          clawTip.rotation.x = Math.PI / 2;
          spineGroup.add(upperSeg, foreSeg, clawTip);
        });
      });
    } else if (bruteVariant === 'stig_shambler') {
      // Cawdor Stig-Shambler: riveted scrap plates & perched twin-barrel scavenged shoulder gun-turret on right shoulder
      const scrapChest = new THREE.Mesh(new THREE.BoxGeometry(shoulderSpan * 1.25, torsoH * 0.58, 0.09), darkSteelMat);
      scrapChest.position.set(0.01, torsoH * 0.52, torsoDepth * 0.5 + 0.02);
      scrapChest.rotation.z = -0.08;
      // Perched shoulder gun-turret rig (representing the perched scavenger gunner)
      const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.14, 10), darkSteelMat);
      turretBase.position.set(shoulderSpan * 0.64, torsoH * 0.98, -0.02);
      const turretBox = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.11, 0.2), steelMat);
      turretBox.position.set(shoulderSpan * 0.64, torsoH * 1.1, 0.03);
      const barrelL = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.34, 10), darkSteelMat);
      barrelL.rotation.x = Math.PI / 2;
      barrelL.position.set(shoulderSpan * 0.58, torsoH * 1.1, 0.24);
      const barrelR = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.34, 10), darkSteelMat);
      barrelR.rotation.x = Math.PI / 2;
      barrelR.position.set(shoulderSpan * 0.7, torsoH * 1.1, 0.24);
      const turretHood = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.13, 10), clothMat);
      turretHood.position.set(shoulderSpan * 0.64, torsoH * 1.21, -0.04);
      spineGroup.add(scrapChest, turretBase, turretBox, barrelL, barrelR, turretHood);
    } else if (bruteVariant === 'piscean_spektor') {
      // Delaque Piscean Spektor: metallic cephalopod mantle carapace, 6 sweeping mech-tentacles & hover ring
      const mantle = new THREE.Mesh(
        new THREE.SphereGeometry(shoulderSpan * 0.96, 20, 16),
        armorMat
      );
      mantle.scale.set(1.05, 1.15, 0.98);
      mantle.position.set(0, torsoH * 0.78, -0.02);
      const hoverRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.018, 10, 28), glowCyanMat);
      hoverRing.rotation.x = Math.PI / 2;
      hoverRing.position.set(0, -0.14, 0);
      hipsGroup.add(hoverRing);
      spineGroup.add(mantle);
      for (let t = 0; t < 6; t++) {
        const ang = (t / 6) * Math.PI * 2;
        const tentUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.014, 0.42, 10), steelMat);
        tentUpper.position.set(Math.cos(ang) * 0.16, -0.04, Math.sin(ang) * 0.15);
        tentUpper.rotation.z = Math.cos(ang) * 0.42;
        tentUpper.rotation.x = Math.sin(ang) * -0.35;
        const tentTip = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.2, 8), glowCyanMat);
        tentTip.position.set(Math.cos(ang) * 0.24, -0.26, Math.sin(ang) * 0.22);
        tentTip.rotation.x = Math.PI;
        hipsGroup.add(tentUpper, tentTip);
      }
    } else if (bruteVariant === 'sanctioner') {
      // Enforcer Sanctioner Automata: heavy Precinct chest shield-plate, twin shoulder riot barrels & hydraulic concussion ram
      const chestShield = new THREE.Mesh(new THREE.BoxGeometry(shoulderSpan * 1.42, torsoH * 0.72, 0.12), armorMat);
      chestShield.position.set(0, torsoH * 0.56, torsoDepth * 0.5 + 0.03);
      const precinctBar = new THREE.Mesh(new THREE.BoxGeometry(shoulderSpan * 1.18, 0.045, 0.14), trimMat);
      precinctBar.position.set(0, torsoH * 0.68, torsoDepth * 0.5 + 0.04);
      spineGroup.add(chestShield, precinctBar);
      [-1, 1].forEach((side) => {
        const riotPod = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.044, 0.24, 12), darkSteelMat);
        riotPod.rotation.x = Math.PI / 2;
        riotPod.position.set(side * (shoulderSpan * 0.78), torsoH * 0.96, 0.06);
        spineGroup.add(riotPod);
      });
      // Concussion Ram Gauntlet on left arm
      const ramHead = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.16), darkSteelMat);
      ramHead.position.set(0, -0.3, 0.04);
      const ramPlate = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.06, 0.17), trimMat);
      ramPlate.position.set(0, -0.38, 0.05);
      leftArmRig.elbowPivot.add(ramHead, ramPlate);
    } else if (bruteVariant === 'exo_driller') {
      // Squat Vartijan Exo-Driller: riveted mining roll-cage, dorsal promethium canister & oversized rotary seismic drill arm
      const rollBarL = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.022, 10, 20, Math.PI), trimMat);
      rollBarL.position.set(0, torsoH * 0.96, 0);
      const fuelTank = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.34, 14), armorMat);
      fuelTank.position.set(0, torsoH * 0.58, -(torsoDepth * 0.5 + 0.1));
      const fuelBand = new THREE.Mesh(new THREE.CylinderGeometry(0.116, 0.116, 0.055, 14), trimMat);
      fuelBand.position.set(0, torsoH * 0.62, -(torsoDepth * 0.5 + 0.1));
      spineGroup.add(rollBarL, fuelTank, fuelBand);

      // Oversized Rotary Seismic Drill on left forearm
      const drillHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.098, 0.2, 12), armorMat);
      drillHousing.position.set(0, -0.22, 0.02);
      const drillBit = new THREE.Mesh(new THREE.ConeGeometry(0.082, 0.32, 10), steelMat);
      drillBit.rotation.x = Math.PI;
      drillBit.position.set(0, -0.46, 0.02);
      const drillRing = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.016, 8, 16), glowAmberMat);
      drillRing.rotation.x = Math.PI / 2;
      drillRing.position.set(0, -0.32, 0.02);
      leftArmRig.elbowPivot.add(drillHousing, drillBit, drillRing);
    }
  }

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
  headPivot.position.set(0, torsoH + 0.015, 0.015);
  spineGroup.add(headPivot);

  const neckMat = isHeavyArmor || isSpyrer ? darkSteelMat : skinMat;
  // Seamless lower trapezius collar & upper skull-base socket bridging torso -> neck -> cranium
  const neckBaseCollar = new THREE.Mesh(
    geos.jointCollar,
    isHeavyArmor || isSpyrer || hasUndersuit ? darkSteelMat : torsoBaseMat
  );
  neckBaseCollar.scale.set(
    0.088 * profile.headScale,
    0.052 * profile.headScale,
    0.084 * profile.headScale
  );
  neckBaseCollar.position.set(0, -0.008, -0.004);
  const neck = new THREE.Mesh(geos.neck, neckMat);
  neck.scale.setScalar(profile.headScale);
  const neckTopSocket = new THREE.Mesh(geos.jointBall, neckMat);
  neckTopSocket.scale.set(
    0.064 * profile.headScale,
    0.056 * profile.headScale,
    0.066 * profile.headScale
  );
  neckTopSocket.position.set(0, 0.12 * profile.headScale, 0.004);
  headPivot.add(neckBaseCollar, neck, neckTopSocket);

  const headMount = new THREE.Group();
  headMount.position.set(0, 0.146 * profile.headScale, 0.01);
  // Inverse aspect compensation keeps heads & helmets perfectly isotropic (never squashed on Squats/Goliaths!)
  const headAspect = THREE.MathUtils.clamp(heightScale / Math.max(0.5, widthScale), 0.8, 1.24);
  headMount.scale.set(profile.headScale * headAspect, profile.headScale, profile.headScale * headAspect);
  headPivot.add(headMount);

  const isFullyMasked =
    fighter.houseId === 'enforcers' ||
    fighter.houseId === 'corpsegrinder' ||
    fighter.houseId === 'nomads' ||
    fighter.houseId === 'spyrers' ||
    (fighter.houseId === 'vansaar' && traits.headVariant !== 1) ||
    (fighter.houseId === 'cawdor' && traits.headVariant !== 2);

  // Heavy-armor tactical helmet replaces open-face hair/hats cleanly so helmets never clip through mohawks/hats
  // (Squats and Genestealer Cult retain their own iconic bespoke mining/exo headgear).
  const wearsHeavyArmorHelm =
    !isFullyMasked &&
    fighter.houseId !== 'squats' &&
    fighter.houseId !== 'genestealer' &&
    (!abhuman || abhuman === 'human') &&
    (armorKind === 'carapace' ||
      armorKind === 'squat_carapace' ||
      armorKind === 'bodiglove' ||
      armorKind === 'hazard_suit');

  const craniumArch: CraniumArchetype =
    fighter.houseId === 'escher'
      ? 'sharp_feminine'
      : fighter.houseId === 'goliath' || fighter.houseId === 'squats' || isBruteRole
      ? 'heavy_jaw'
      : fighter.houseId === 'delaque' || fighter.houseId === 'cawdor' || fighter.houseId === 'genestealer'
      ? 'gaunt_angular'
      : 'rugged_veteran';

  const isHeadEnclosed = isFullyMasked || wearsHeavyArmorHelm;
  const cranium = new THREE.Mesh(
    geos.craniumByArch[craniumArch],
    isHeadEnclosed ? armorMat : faceSkinMat
  );
  cranium.castShadow = true;
  headMount.add(cranium);

  // Subtle facial detail materials (sclera, dark iris & crisp white specular eye catchlight)
  const eyeWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.2,
    metalness: 0.04,
  });
  const pupilMat = new THREE.MeshStandardMaterial({
    color: 0x090d16,
    roughness: 0.1,
    metalness: 0.12,
  });
  const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  // High-detail facial anatomy on unmasked heads: integrated sculpted nose/lips + crisp UV portrait + ears, brows & catchlight eyes
  if (!isHeadEnclosed) {
    // Sculpted ears + ear helixes (with occasional industrial ear-ring or comms stud)
    [-1, 1].forEach((s) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.023, 14, 10), skinMat);
      ear.scale.set(0.52, 1.28, 0.88);
      ear.position.set(s * 0.101, 0.008, -0.006);
      ear.rotation.y = s * -0.22;
      headMount.add(ear);
      if (!isLowDetail) {
        const helix = new THREE.Mesh(
          new THREE.TorusGeometry(0.019, 0.0055, 6, 14, Math.PI * 1.35),
          skinMat
        );
        helix.rotation.y = Math.PI / 2;
        helix.position.set(s * 0.105, 0.01, -0.008);
        headMount.add(helix);
        if (s === -1 && (fighter.houseId === 'escher' || fighter.houseId === 'orlock' || fighter.houseId === 'goliath')) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.013, 0.0035, 6, 14), trimMat);
          ring.position.set(s * 0.107, -0.02, -0.003);
          headMount.add(ring);
        }
      }
    });

    // Expressive arched eyebrow ridges & recessed catchlight eyes (integrated cranium sculpt handles nose & lips seamlessly!)
    const browTilt = craniumArch === 'heavy_jaw' ? 0.22 : craniumArch === 'sharp_feminine' ? 0.12 : 0.16;
    [-1, 1].forEach((s) => {
      const eyebrow = new THREE.Mesh(
        new THREE.CapsuleGeometry(craniumArch === 'sharp_feminine' ? 0.0065 : 0.0082, 0.03, 6, 10),
        hairMat
      );
      eyebrow.rotation.z = Math.PI / 2 + s * browTilt;
      eyebrow.position.set(s * 0.039, 0.044, 0.104);
      headMount.add(eyebrow);

      // Recessed sclera + dark iris + bright specular catchlight pinprick dot
      const eyeBall = new THREE.Mesh(new THREE.SphereGeometry(0.0135, 12, 10), eyeWhiteMat);
      eyeBall.scale.set(1.16, 0.68, 0.7);
      eyeBall.position.set(s * 0.038, 0.022, 0.103);
      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0074, 10, 8), pupilMat);
      iris.position.set(s * 0.038, 0.022, 0.111);
      headMount.add(eyeBall, iris);
      if (!isLowDetail) {
        const catchlight = new THREE.Mesh(new THREE.SphereGeometry(0.0024, 6, 6), catchlightMat);
        catchlight.position.set(s * 0.038 + 0.0028, 0.0245, 0.1175);
        headMount.add(catchlight);
      }
    });
  } else {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.026, 0.048), armorMat);
    brow.position.set(0, 0.036, 0.094);
    headMount.add(brow);
  }

  // Helper to add a snug high-poly sculpted scalp hair cap beneath mohawks / locks / braids
  const addScalpCap = (mat: THREE.Material, yOff = 0.036, coverage = 0.56, scaleZ = 1.15) => {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.113, isLowDetail ? 20 : 36, isLowDetail ? 14 : 22, 0, Math.PI * 2, 0, Math.PI * coverage),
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
    const tSegs = isLowDetail ? Math.max(8, Math.round(tubularSegs * 0.55)) : tubularSegs;
    const rSegs = isLowDetail ? Math.max(6, Math.round(radialSegs * 0.6)) : radialSegs;
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, tSegs, radius, rSegs, false);
    // Taper tip gracefully toward the final control point
    const pos = geo.attributes.position;
    const endPt = pts[pts.length - 1];
    for (let i = 0; i < pos.count; i++) {
      const ringIdx = Math.floor(i / (rSegs + 1));
      const frac = ringIdx / tSegs;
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

  if (wearsHeavyArmorHelm) {
    // Clean sculpted tactical armored helmet + glowing wraparound visor + jaw respirator guard (zero clipping!)
    const tacHelm = new THREE.Mesh(geos.sculptedTacticalHelm, armorMat);
    tacHelm.scale.set(1.03, 1.03, 1.03);
    tacHelm.position.y = 0.008;
    const tacVisor = new THREE.Mesh(geos.sculptedVisor, accentMat);
    tacVisor.scale.set(1.02, 0.96, 1.02);
    tacVisor.position.set(0, 0.028, 0.004);
    const tacJaw = new THREE.Mesh(geos.sculptedRespirator, darkSteelMat);
    tacJaw.scale.set(1.05, 1.0, 1.04);
    tacJaw.position.set(0, -0.05, 0.11);
    const helmCrest = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.048, 0.18), trimMat);
    helmCrest.position.set(0, 0.155, -0.01);
    headMount.add(tacHelm, tacVisor, tacJaw, helmCrest);
  } else if (fighter.houseId === 'spyrers' && spyrerRig) {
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
      // Industrial Foreman Work-Cap with hazard-stripe brim accent, pushed-up welding goggles & dust-respirator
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
      // Pushed-up twin welding goggles resting on the foreman cap brow!
      [-1, 1].forEach((s) => {
        const gogRim = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.036, 18), trimMat);
        gogRim.rotation.x = Math.PI / 2 - 0.25;
        gogRim.position.set(s * 0.042, 0.095, 0.104);
        const gogGlass = new THREE.Mesh(new THREE.SphereGeometry(0.021, 12, 10), accentMat);
        gogGlass.scale.set(1, 1, 0.5);
        gogGlass.position.set(s * 0.042, 0.098, 0.122);
        headMount.add(gogRim, gogGlass);
      });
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
    // Gritty Orlock lit stogie cigar angled out of mouth on unmasked/non-respirator variants!
    if ((hv === 0 || hv === 2) && !hasRespirator && !isLowDetail) {
      const cigar = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.007, 0.072, 10), leatherMat);
      cigar.rotation.set(Math.PI / 2 + 0.18, 0, -0.32);
      cigar.position.set(0.038, -0.052, 0.132);
      const ember = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 8, 8), accentMat);
      ember.position.set(0.05, -0.058, 0.166);
      headMount.add(cigar, ember);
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

    // Reinforced hinged Squat mining visor-frame framing open bearded faces cleanly!
    if (hv !== 2) {
      const visorArch = new THREE.Mesh(
        new THREE.TorusGeometry(0.126, 0.011, 8, 22, Math.PI * 0.85),
        steelMat
      );
      visorArch.position.set(0, 0.026, 0.034);
      visorArch.rotation.z = Math.PI * 0.075;
      visorArch.rotation.x = 0.42;
      headMount.add(visorArch);
      [-1, 1].forEach((s) => {
        const hingeBolt = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.028, 12), trimMat);
        hingeBolt.rotation.z = Math.PI / 2;
        hingeBolt.position.set(s * 0.124, 0.032, 0.025);
        headMount.add(hingeBolt);
      });
    }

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
  } else if (fighter.houseId === 'chaos_helot') {
    // Hooded Helot Cultist with eight-pointed bronze Chaos icon & glowing warp eyes (or grotesque Spawn crown)
    const cultHood = new THREE.Mesh(geos.sculptedHood, clothMat);
    cultHood.scale.set(1.06, 1.08, 1.08);
    cultHood.position.set(0, 0.012, -0.008);
    headMount.add(cultHood);

    // Eight-pointed Chaos star crest above brow (Leaders/Champions/Witches)
    if (isLeader || isChampion || isSpecialist || fighter.chaosSpawn) {
      const starRing = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.009, 8, 16), trimMat);
      starRing.position.set(0, 0.165, 0.04);
      headMount.add(starRing);
      for (let r = 0; r < 8; r++) {
        const ang = (r / 8) * Math.PI * 2;
        const ray = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.065, 5), trimMat);
        ray.position.set(Math.cos(ang) * 0.085, 0.165 + Math.sin(ang) * 0.085, 0.04);
        ray.rotation.z = ang - Math.PI / 2;
        headMount.add(ray);
      }
    }
    // Glowing crimson/magenta cultist eyes inside hood
    [-0.036, 0.036].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 10), accentMat);
      eye.position.set(ex, 0.022, 0.112);
      headMount.add(eye);
    });
    if (fighter.chaosSpawn) {
      // Curved warp-horns erupting from cranium
      [-1, 1].forEach((side) => {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.22, 8), boneMat);
        horn.position.set(side * 0.095, 0.14, 0.02);
        horn.rotation.z = side * -0.52;
        horn.rotation.x = 0.25;
        headMount.add(horn);
      });
    }
  } else if (fighter.houseId === 'venators') {
    if (abhuman === 'beastman') {
      // Sculpted Beastman bovine/caprine muzzle snout, swept two-stage curved horns with rings, pointed ears & feral mane
      const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.095, 0.135), skinMat);
      muzzle.position.set(0, -0.046, 0.118);
      muzzle.rotation.x = 0.14;
      const nosePad = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.036, 0.035), darkSteelMat);
      nosePad.position.set(0, -0.025, 0.184);
      const jawLower = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.042, 0.115), skinMat);
      jawLower.position.set(0, -0.092, 0.102);
      const maneMat = new THREE.MeshStandardMaterial({ color: 0x2c1b12, roughness: 0.94, metalness: 0.02 });
      const mane = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.22, 0.11), maneMat);
      mane.position.set(0, 0.02, -0.098);
      headMount.add(muzzle, nosePad, jawLower, mane);

      // Swept curved twin horns with brass horn-rings + flared animal ears
      [-1, 1].forEach((side) => {
        const hornBase = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.034, 0.13, 10), boneMat);
        hornBase.position.set(side * 0.095, 0.12, 0.015);
        hornBase.rotation.z = side * -0.78;
        hornBase.rotation.x = -0.18;
        const hornTip = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.17, 10), boneMat);
        hornTip.position.set(side * 0.175, 0.195, 0.045);
        hornTip.rotation.z = side * -0.25;
        hornTip.rotation.x = 0.34;
        const hornRing = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.007, 6, 14), trimMat);
        hornRing.position.set(side * 0.112, 0.132, 0.018);
        hornRing.rotation.y = Math.PI / 2;
        hornRing.rotation.x = side * 0.55;
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.095, 8), skinMat);
        ear.position.set(side * 0.145, 0.02, -0.01);
        ear.rotation.z = side * -1.25;
        const eye = new THREE.Mesh(
          new THREE.SphereGeometry(0.015, 10, 10),
          new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 1.6 })
        );
        eye.position.set(side * 0.046, 0.026, 0.118);
        headMount.add(hornBase, hornTip, hornRing, ear, eye);
      });
    } else if (abhuman === 'ogryn') {
      // Heavy Ogryn protruding brow ridge, square jawbone, bolted BONE-head cranial plate & optional jaw grill
      const browRidge = new THREE.Mesh(new THREE.BoxGeometry(0.195, 0.056, 0.115), skinMat);
      browRidge.position.set(0, 0.058, 0.072);
      const squareJaw = new THREE.Mesh(new THREE.BoxGeometry(0.176, 0.096, 0.135), skinMat);
      squareJaw.position.set(0, -0.072, 0.052);
      // Bolted BONE-head neural augment skull plate on cranium
      const bonePlate = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.088, 0.11), steelMat);
      bonePlate.position.set(0.048, 0.098, 0.018);
      bonePlate.rotation.z = -0.28;
      const boneDiode = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 10), accentMat);
      boneDiode.position.set(0.096, 0.106, 0.048);
      headMount.add(browRidge, squareJaw, bonePlate, boneDiode);
      if (hv % 2 === 1) {
        const jawGrill = new THREE.Mesh(new THREE.BoxGeometry(0.148, 0.072, 0.068), darkSteelMat);
        jawGrill.position.set(0, -0.068, 0.108);
        headMount.add(jawGrill);
      }
    } else if (abhuman === 'squat') {
      // Squat Venator open-face Ironhead mining helm + lamp + multi-strand braided beard with brass clasps!
      const helm = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 32, 22, 0, Math.PI * 2, 0, Math.PI * 0.56),
        armorMat
      );
      helm.position.y = 0.036;
      const helmRim = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.013, 10, 28), trimMat);
      helmRim.rotation.x = Math.PI / 2;
      helmRim.position.y = 0.044;
      const lampHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.046, 18), darkSteelMat);
      lampHousing.rotation.x = Math.PI / 2;
      lampHousing.position.set(0, 0.102, 0.114);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.024, 14, 12), accentMat);
      lamp.scale.set(1, 1, 0.55);
      lamp.position.set(0, 0.102, 0.136);
      headMount.add(helm, helmRim, lampHousing, lamp);
      [-0.046, 0.046].forEach((bx) => {
        addCurvedHairLock(
          [
            new THREE.Vector3(bx, -0.045, 0.082),
            new THREE.Vector3(bx * 1.12, -0.135, 0.096),
            new THREE.Vector3(bx * 0.9, -0.235, 0.082),
          ],
          0.036,
          hairMat,
          16,
          12
        );
        const clasp = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.024, 16), trimMat);
        clasp.position.set(bx * 1.05, -0.145, 0.092);
        headMount.add(clasp);
      });
      const stache = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.14, 12), hairMat);
      stache.rotation.z = Math.PI / 2;
      stache.position.set(0, -0.042, 0.106);
      headMount.add(stache);
    } else if (abhuman === 'ratling') {
      // Ratling deep weathered camo sniper cowl, oversized pointed ears & big dual brass optical rangefinder goggles
      const cowlMat = new THREE.MeshStandardMaterial({ color: 0x4b5336, roughness: 0.9, metalness: 0.04 });
      const cowl = new THREE.Mesh(geos.sculptedHood, cowlMat);
      cowl.scale.set(1.12, 1.14, 1.16);
      cowl.position.set(0, 0.015, -0.012);
      headMount.add(cowl);
      [-1, 1].forEach((side) => {
        const pointedEar = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.105, 8), skinMat);
        pointedEar.position.set(side * 0.148, 0.006, 0.012);
        pointedEar.rotation.z = side * -1.32;
        pointedEar.rotation.y = side * -0.25;
        const gogHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.048, 16), trimMat);
        gogHousing.rotation.x = Math.PI / 2;
        gogHousing.position.set(side * 0.046, 0.034, 0.118);
        const gogLens = new THREE.Mesh(
          new THREE.SphereGeometry(0.026, 14, 12),
          new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0284c7,
            emissiveIntensity: 1.7,
            roughness: 0.15,
          })
        );
        gogLens.scale.set(1, 1, 0.55);
        gogLens.position.set(side * 0.046, 0.034, 0.138);
        headMount.add(pointedEar, gogHousing, gogLens);
      });
    } else {
      // Underhive Bounty Hunter wide-brim hat OR tactical visor + bandana mask
      if (hv % 2 === 0 || isLeader) {
        const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.195, 0.018, 24), leatherMat);
        hatBrim.position.set(0, 0.095, 0);
        const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.12, 0.095, 20), leatherMat);
        hatCrown.position.set(0, 0.145, 0);
        const hatBand = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.012, 8, 22), trimMat);
        hatBand.rotation.x = Math.PI / 2;
        hatBand.position.set(0, 0.106, 0);
        headMount.add(hatBrim, hatCrown, hatBand);
      } else {
        const visor = new THREE.Mesh(geos.sculptedVisor, accentMat);
        visor.scale.set(0.98, 0.72, 0.96);
        visor.position.set(0, 0.024, 0.01);
        headMount.add(visor);
      }
      const bandana = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.104, 0.064, 20), clothMat);
      bandana.position.set(0, -0.052, 0.014);
      headMount.add(bandana);
    }
  } else if (fighter.houseId === 'outcasts') {
    const arch = isLeader ? fighter.outcastArchetype || 'survivor' : null;
    if (arch === 'gunslinger') {
      // Wide-brim Underhive outlaw hat with crimson band
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.205, 0.018, 24), leatherMat);
      brim.position.set(0, 0.095, 0);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.118, 0.09, 20), leatherMat);
      crown.position.set(0, 0.145, 0);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.012, 8, 22), accentMat);
      band.rotation.x = Math.PI / 2;
      band.position.set(0, 0.104, 0);
      headMount.add(brim, crown, band);
    } else if (arch === 'mastermind') {
      // Tactical command monocular + sleek swept hair/cap
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.125, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
        darkSteelMat
      );
      cap.position.set(0, 0.036, 0);
      const monoLens = new THREE.Mesh(
        new THREE.CylinderGeometry(0.026, 0.026, 0.04, 14),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.9 })
      );
      monoLens.rotation.x = Math.PI / 2;
      monoLens.position.set(0.044, 0.025, 0.125);
      headMount.add(cap, monoLens);
    } else if (arch === 'wyrd') {
      // Deep hooded psyker cowl with glowing violet warp eyes
      const cowl = new THREE.Mesh(geos.sculptedHood, clothMat);
      cowl.scale.set(1.12, 1.14, 1.14);
      cowl.position.set(0, 0.02, -0.01);
      const eyeMat = new THREE.MeshStandardMaterial({
        color: 0xe879f9,
        emissive: 0xa855f7,
        emissiveIntensity: 2.2,
      });
      [-0.038, 0.038].forEach((ex) => {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 10), eyeMat);
        eye.position.set(ex, 0.024, 0.114);
        headMount.add(eye);
      });
      headMount.add(cowl);
    } else {
      // Gritty Outcast bandana face-wrap + scavenger hood or battered goggles
      const bandana = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.104, 0.068, 18), clothMat);
      bandana.position.set(0, -0.052, 0.016);
      headMount.add(bandana);
      if (hv % 2 === 0 || arch === 'survivor') {
        const hood = new THREE.Mesh(geos.sculptedHood, leatherMat);
        hood.scale.set(1.06, 1.06, 1.08);
        hood.position.set(0, 0.014, -0.01);
        headMount.add(hood);
      } else {
        [-0.042, 0.042].forEach((gx) => {
          const gog = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.03, 12), trimMat);
          gog.rotation.x = Math.PI / 2;
          gog.position.set(gx, 0.088, 0.095);
          headMount.add(gog);
        });
      }
    }
  }

  // --- BESPOKE HEAD / VISOR / HELMET SCULPTS FOR THE 9 ICONIC BRUTES ---
  if (bruteVariant) {
    const cyanLensMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 2.2,
      roughness: 0.15,
    });
    const amberLensMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 2.1,
      roughness: 0.15,
    });
    const redLensMat = new THREE.MeshStandardMaterial({
      color: 0xf87171,
      emissive: 0xdc2626,
      emissiveIntensity: 2.2,
      roughness: 0.15,
    });
    const blueBeaconMat = new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      emissive: 0x2563eb,
      emissiveIntensity: 2.5,
      roughness: 0.12,
    });

    if (bruteVariant === 'ambot') {
      const visorDome = new THREE.Mesh(new THREE.SphereGeometry(0.145, 22, 16), armorMat);
      visorDome.scale.set(1.08, 0.92, 1.04);
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.042, 0.05), cyanLensMat);
      slit.position.set(0, 0.02, 0.13);
      headMount.add(visorDome, slit);
    } else if (bruteVariant === 'servitor_ogryn') {
      const loboHalo = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.016, 8, 22), steelMat);
      loboHalo.rotation.x = Math.PI / 2;
      loboHalo.position.set(0, 0.085, 0);
      const eyeLens = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.05, 12), redLensMat);
      eyeLens.rotation.x = Math.PI / 2;
      eyeLens.position.set(0.046, 0.026, 0.124);
      const jawGrill = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.072, 0.06), darkSteelMat);
      jawGrill.position.set(0, -0.06, 0.105);
      headMount.add(loboHalo, eyeLens, jawGrill);
    } else if (bruteVariant === 'khimerix') {
      const snout = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.22, 8), skinMat);
      snout.rotation.x = Math.PI / 2 + 0.12;
      snout.position.set(0, -0.03, 0.13);
      const toxicEyeMat = new THREE.MeshStandardMaterial({
        color: 0x4ade80,
        emissive: 0x16a34a,
        emissiveIntensity: 2.3,
      });
      [-0.046, 0.046].forEach((ex) => {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 10), toxicEyeMat);
        eye.position.set(ex, 0.034, 0.115);
        headMount.add(eye);
      });
      headMount.add(snout);
    } else if (bruteVariant === 'zerker') {
      const skullCrest = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.17, 7), boneMat);
      skullCrest.position.set(0, 0.145, 0.02);
      const jawBone = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.095, 0.14), skinMat);
      jawBone.position.set(0, -0.068, 0.05);
      headMount.add(skullCrest, jawBone);
    } else if (bruteVariant === 'arachni_rig') {
      const spiderHelm = new THREE.Mesh(new THREE.SphereGeometry(0.138, 22, 16), armorMat);
      headMount.add(spiderHelm);
      const lensCoords: [number, number, number][] = [
        [-0.05, 0.042, 0.128],
        [0.05, 0.042, 0.128],
        [-0.026, 0.012, 0.138],
        [0.026, 0.012, 0.138],
        [-0.064, 0.008, 0.114],
        [0.064, 0.008, 0.114],
      ];
      lensCoords.forEach(([lx, ly, lz]) => {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 10), cyanLensMat);
        eye.position.set(lx, ly, lz);
        headMount.add(eye);
      });
    } else if (bruteVariant === 'stig_shambler') {
      const sackHood = new THREE.Mesh(new THREE.ConeGeometry(0.145, 0.28, 12), clothMat);
      sackHood.position.set(0, 0.06, 0);
      const stitchBand = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.012, 8, 18), leatherMat);
      stitchBand.rotation.x = Math.PI / 2;
      stitchBand.position.set(0, -0.03, 0);
      headMount.add(sackHood, stitchBand);
    } else if (bruteVariant === 'piscean_spektor') {
      const cephDome = new THREE.Mesh(new THREE.SphereGeometry(0.165, 22, 18), armorMat);
      cephDome.scale.set(1.04, 1.18, 1.06);
      cephDome.position.set(0, 0.04, 0);
      const irisRing = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 10, 20), trimMat);
      irisRing.position.set(0, 0.01, 0.158);
      const monoOptic = new THREE.Mesh(new THREE.SphereGeometry(0.046, 14, 14), cyanLensMat);
      monoOptic.scale.set(1, 1, 0.55);
      monoOptic.position.set(0, 0.01, 0.16);
      headMount.add(cephDome, irisRing, monoOptic);
    } else if (bruteVariant === 'sanctioner') {
      const precinctDome = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.145, 0.2, 20), armorMat);
      precinctDome.position.set(0, 0.03, 0);
      const visorBar = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.034, 0.04), cyanLensMat);
      visorBar.position.set(0, 0.03, 0.132);
      const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.065, 14), blueBeaconMat);
      beacon.position.set(0, 0.16, 0);
      headMount.add(precinctDome, visorBar, beacon);
    } else if (bruteVariant === 'exo_driller') {
      const exoHelm = new THREE.Mesh(new THREE.SphereGeometry(0.145, 20, 16), armorMat);
      const cageVisor = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.064, 0.06), amberLensMat);
      cageVisor.position.set(0, 0.022, 0.126);
      const cageBar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.014, 0.072), darkSteelMat);
      cageBar.position.set(0, 0.022, 0.132);
      headMount.add(exoHelm, cageVisor, cageBar);
    }
  }

  // --- BESPOKE DRAMATIS PERSONAE LEGENDARY VISUALS ---
  if (fighter.dramatisId === 'kal_jerico') {
    // Kal Jerico's iconic wide-brim Spire bounty hat with gold feather plume!
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.018, 24), leatherMat);
    brim.position.set(0, 0.1, 0);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.122, 0.1, 20), leatherMat);
    crown.position.set(0, 0.15, 0);
    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.24, 8), accentMat);
    plume.position.set(0.09, 0.22, -0.04);
    plume.rotation.z = -0.48;
    plume.rotation.x = -0.35;
    headMount.add(brim, crown, plume);
  } else if (fighter.dramatisId === 'mad_donna') {
    // Mad Donna Ulanti's towering twin-fin crimson noble punk crest!
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.26, 0.24), accentMat);
    crest.position.set(0, 0.19, -0.02);
    headMount.add(crest);
  } else if (fighter.dramatisId === 'krotos_hark') {
    // Krotos Hark's iron bounty-enforcer vox-halo & targeter mast
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.014, 8, 24), trimMat);
    halo.position.set(0, 0.16, -0.04);
    headMount.add(halo);
  } else if (fighter.dramatisId === 'yar_umbra') {
    // Yar Umbra's deep stealth sniper cowl with glowing cyan lens array
    const cowl = new THREE.Mesh(geos.sculptedHood, darkSteelMat);
    cowl.scale.set(1.1, 1.12, 1.12);
    cowl.position.set(0, 0.015, -0.01);
    const sniperLens = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 12), accentMat);
    sniperLens.position.set(0.038, 0.026, 0.128);
    headMount.add(cowl, sniperLens);
  } else if (fighter.dramatisId === 'gor_half_horn') {
    // Gor Half-Horn's unmistakable Abhuman Beastman horns (one full, one broken half-horn!)
    const fullHorn = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.24, 10), boneMat);
    fullHorn.position.set(-0.09, 0.15, 0.03);
    fullHorn.rotation.z = 0.45;
    fullHorn.rotation.x = 0.22;
    const halfHorn = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.028, 0.11, 10), boneMat);
    halfHorn.position.set(0.085, 0.115, 0.025);
    halfHorn.rotation.z = -0.42;
    halfHorn.rotation.x = 0.2;
    headMount.add(fullHorn, halfHorn);
  } else if (fighter.dramatisId === 'eyros_slagmyst') {
    // Eyros Slagmyst's glowing toxic emerald sump-chem breather tanks on shoulders
    [-0.18, 0.18].forEach((tx) => {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.22, 12), accentMat);
      tank.position.set(tx, 0.26, -0.14);
      spineGroup.add(tank);
    });
  }

  if (hasRespirator && !isHeadEnclosed) {
    const snout = new THREE.Mesh(geos.sculptedRespirator, darkSteelMat);
    snout.position.set(0, -0.044, 0.108);
    [-0.058, 0.058].forEach((cx) => {
      const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.055, 16), steelMat);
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
      const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.046, 16), steelMat);
      mount.rotation.x = Math.PI / 2;
      mount.position.set(traits.bionicSide * 0.042, 0.025, 0.112);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.007, 6, 14), trimMat);
      collar.position.set(traits.bionicSide * 0.042, 0.025, 0.125);
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.022, 14, 10), opticMat);
      lens.position.set(traits.bionicSide * 0.042, 0.025, 0.136);
      // Copper augmetic temple conduit linking bionic eye back into cranial socket
      const templeCable = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.095, 8), trimMat);
      templeCable.rotation.z = traits.bionicSide * 0.32;
      templeCable.rotation.x = Math.PI / 2.2;
      templeCable.position.set(traits.bionicSide * 0.092, 0.022, 0.055);
      headMount.add(mount, collar, lens, templeCable);
    }
  }

  // --- VETERAN PROGRESSION & LASTING-INJURY MERGED MINIATURE ACCENTS (0 EXTRA DRAW CALLS!) ---
  if (veteranTier >= 1 && !isLowDetail) {
    // Wax purity seal & parchment oath strip pinned on chest armor
    const waxSeal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.03, 0.014, 10),
      new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.48, metalness: 0.12 })
    );
    waxSeal.rotation.x = Math.PI / 2;
    waxSeal.position.set(0.11, torsoH * 0.68, torsoDepth * 0.92);
    const parchment = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.12, 0.008), boneMat);
    parchment.position.set(0.112, torsoH * 0.68 - 0.068, torsoDepth * 0.91);
    parchment.rotation.z = -0.08;
    spineGroup.add(waxSeal, parchment);

    if (veteranTier >= 2) {
      // Elite Veteran: bone skull trophy & brass honors clasp hanging at chest/pauldron
      const vetSkull = new THREE.Mesh(geos.skullCharm, boneMat);
      vetSkull.scale.setScalar(1.05);
      vetSkull.position.set(-0.14, torsoH * 0.64, torsoDepth * 0.9);
      const vetRing = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.006, 6, 12), trimMat);
      vetRing.position.set(-0.14, torsoH * 0.685, torsoDepth * 0.9);
      spineGroup.add(vetSkull, vetRing);
    }
  }

  if (injuryCount > 0 && !isLowDetail) {
    // Visible field-dressings / riveted battle-repair patch on shoulder for Lasting Injury survivors
    const bandageWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.084, 0.09, 12), boneMat);
    bandageWrap.position.set(-traits.bionicSide * (shoulderSpan * 0.96), torsoH * 0.84, 0.0);
    bandageWrap.rotation.z = traits.bionicSide * 0.25;
    const repairStrap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.14), steelMat);
    repairStrap.position.set(-traits.bionicSide * (shoulderSpan * 0.96), torsoH * 0.84, 0.0);
    spineGroup.add(bandageWrap, repairStrap);
  }

  // --- FACTION-SIGNATURE ROLE HEADPIECES (DEATH MAIDEN, REDEMPTIONIST, NACHT-GHUL, INITIATE, PSY-GHEIST) ---
  if (fighter.houseId === 'escher' && isChampion) {
    // Escher Death Maiden: Alchemical bone skull half-mask over lower face!
    const skullMask = new THREE.Mesh(geos.sculptedRespirator, boneMat);
    skullMask.scale.set(1.06, 1.08, 1.06);
    skullMask.position.set(0, -0.044, 0.108);
    [-0.026, 0, 0.026].forEach((tx) => {
      const toothSlit = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.034, 0.016), darkSteelMat);
      toothSlit.position.set(tx, -0.056, 0.134);
      headMount.add(toothSlit);
    });
    headMount.add(skullMask);
  } else if (isCawdor && isSpecialist) {
    // Cawdor Redemptionist Firebrand: Flaming wrought-iron brazier-crown atop helmet/hood!
    const crownCup = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.064, 0.068, 12), darkSteelMat);
    crownCup.position.set(0, 0.175, -0.006);
    const crownBand = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.009, 8, 16), trimMat);
    crownBand.rotation.x = Math.PI / 2;
    crownBand.position.set(0, 0.21, -0.006);
    const crownFlame = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.16, 12), cawdorFlameMat);
    crownFlame.position.set(0, 0.27, -0.006);
    headMount.add(crownCup, crownBand, crownFlame);
    [-0.036, 0.036].forEach((fx) => {
      const sideFlame = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.1, 8), cawdorFlameMat);
      sideFlame.position.set(fx, 0.245, -0.006);
      sideFlame.rotation.z = fx > 0 ? -0.24 : 0.24;
      headMount.add(sideFlame);
    });
  } else if (fighter.houseId === 'delaque' && isSpecialist && hv !== 1) {
    // Delaque Nacht-Ghul: Deep hooded assassin cowl enclosing the cranium!
    const assassinCowl = new THREE.Mesh(geos.sculptedHood, clothMat);
    assassinCowl.scale.set(1.06, 1.08, 1.1);
    assassinCowl.position.set(0, 0.012, -0.006);
    headMount.add(assassinCowl);
  } else if (isCorpseGrinder && (isJuve || isProspect)) {
    // Corpse Grinder Initiate: Compact riveted welding-visor face shield
    const weldShield = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.088, 0.032), darkSteelMat);
    weldShield.position.set(0, 0.025, 0.118);
    const weldSlit = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.018, 0.038), accentMat);
    weldSlit.position.set(0, 0.026, 0.122);
    headMount.add(weldShield, weldSlit);
  } else if (isProspect && (fighter.houseId === 'delaque' || fighter.houseId === 'genestealer')) {
    // Psy-Gheist & Cult Adept: Sculpted cranial psychic amplifier frame bolted to temples with glowing emitter nodes!
    const psyArc = new THREE.Mesh(new THREE.TorusGeometry(0.148, 0.012, 10, 26, Math.PI * 1.18), trimMat);
    psyArc.position.set(0, 0.048, -0.015);
    psyArc.rotation.z = -Math.PI * 0.09;
    headMount.add(psyArc);
    [-1, 0, 1].forEach((idx) => {
      const ang = Math.PI * 0.5 + idx * 0.72;
      const emitter = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 1), accentMat);
      emitter.position.set(Math.cos(ang) * 0.155, 0.048 + Math.sin(ang) * 0.155, -0.012);
      headMount.add(emitter);
    });
  }

  // --- HOUSE-SIGNATURE OFFICER COLLAR & RIG SILHOUETTES (ENFORCERS, CORPSE GRINDER, SQUATS, GSC, NOMADS) ---
  if (fighter.houseId === 'enforcers' && (isLeader || isSpecialist)) {
    // Palanite Captain / Subjugator: Heavy ballistic armored gorget & reinforced helmet collar cowl!
    const heavyGorget = new THREE.Mesh(
      new THREE.CylinderGeometry(0.155 * profile.shoulderScale, 0.185 * profile.shoulderScale, 0.12, 14, 1, true, Math.PI * 0.25, Math.PI * 1.5),
      armorMat
    );
    heavyGorget.position.set(0, torsoH * 1.05, -0.01);
    const gorgetTrim = new THREE.Mesh(
      new THREE.TorusGeometry(0.158 * profile.shoulderScale, 0.014, 8, 22, Math.PI * 1.45),
      trimMat
    );
    gorgetTrim.rotation.x = Math.PI / 2;
    gorgetTrim.rotation.z = Math.PI * 0.78;
    gorgetTrim.position.set(0, torsoH * 1.11, -0.01);
    spineGroup.add(heavyGorget, gorgetTrim);
  } else if (isCorpseGrinder && (isLeader || isChampion)) {
    // Butcher / Cutter: Heightened horned iron slaughter-collar with serrated meat-grinder teeth!
    const slaughterCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.165 * profile.shoulderScale, 0.188 * profile.shoulderScale, 0.135, 14, 1, true, Math.PI * 0.32, Math.PI * 1.36),
      darkSteelMat
    );
    slaughterCollar.position.set(0, torsoH * 1.08, -0.02);
    spineGroup.add(slaughterCollar);
    for (let t = -2; t <= 2; t++) {
      const ang = Math.PI + t * 0.42;
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.075, 6), steelMat);
      tooth.position.set(
        Math.sin(ang) * 0.168 * profile.shoulderScale,
        torsoH * 1.19,
        -0.02 + Math.cos(ang) * 0.168 * profile.shoulderScale
      );
      spineGroup.add(tooth);
    }
  } else if (fighter.houseId === 'squats' && (isLeader || isChampion)) {
    // Charter Master / Drill Master: Ornate crested roll-cage arch with dwarven geometric finials & overhead dual floodlight rack!
    const crestBar = new THREE.Mesh(new THREE.BoxGeometry(shoulderSpan * 1.45, 0.032, 0.042), trimMat);
    crestBar.position.set(0, torsoH * 1.36, -(torsoDepth * 0.56));
    const crestGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.044, 1), accentMat);
    crestGem.scale.set(1.2, 0.9, 0.55);
    crestGem.position.set(0, torsoH * 1.44, -(torsoDepth * 0.54));
    spineGroup.add(crestBar, crestGem);
    [-1, 1].forEach((side) => {
      const rackLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.06, 14), darkSteelMat);
      rackLamp.rotation.x = Math.PI / 2;
      rackLamp.position.set(side * shoulderSpan * 0.56, torsoH * 1.42, -(torsoDepth * 0.5));
      const rackBulb = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), accentMat);
      rackBulb.position.set(side * shoulderSpan * 0.56, torsoH * 1.42, -(torsoDepth * 0.5) + 0.032);
      spineGroup.add(rackLamp, rackBulb);
    });
  } else if (fighter.houseId === 'nomads' && (isChampion || isProspect)) {
    // Ash Waste Nomad Watcher / Stormcaller: Tall insect-chitin totem crest & fin-staff rising above Blast-Carapace!
    const totemPole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.68, 10), boneMat);
    totemPole.position.set(-0.09, torsoH * 1.42, -(torsoDepth * 0.84 + 0.09));
    totemPole.rotation.z = 0.08;
    const totemCrescent = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.014, 8, 18, Math.PI * 1.25), boneMat);
    totemCrescent.position.set(-0.115, torsoH * 1.88, -(torsoDepth * 0.84 + 0.09));
    totemCrescent.rotation.z = -0.35;
    const totemGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 1), accentMat);
    totemGem.position.set(-0.115, torsoH * 1.88, -(torsoDepth * 0.84 + 0.09));
    spineGroup.add(totemPole, totemCrescent, totemGem);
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
    const cawdorBannerPivot = new THREE.Group();
    cawdorBannerPivot.position.set(0.08, torsoH * 2.04, sz);
    [-0.13, -0.045, 0.045, 0.13].forEach((bx, idx) => {
      const stripH = 0.31 + (idx % 2) * 0.09;
      const strip = new THREE.Mesh(
        geos.tatteredClothStrip,
        idx % 2 === 0 ? flowingCawdorPatchMat : flowingClothMat
      );
      strip.scale.set(0.075, stripH, 0.85);
      strip.position.set(bx, 0, 0);
      strip.rotation.z = (idx - 1.5) * 0.04;
      strip.castShadow = true;
      cawdorBannerPivot.add(strip);
    });
    spineGroup.add(cawdorBannerPivot);
    clothRig.bannerPivot = cawdorBannerPivot;
    clothPivots.push(cawdorBannerPivot);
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
  } else if (isChampion && fighter.houseId === 'escher') {
    // Escher Death Maiden: Dorsal twin alchemical venom-vial injector rig + curved poison hoses arching over shoulders!
    const rigZ = -(torsoDepth * 0.84 + 0.055);
    const rigRack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.065), darkSteelMat);
    rigRack.position.set(0, torsoH * 0.72, rigZ);
    spineGroup.add(rigRack);
    [-0.075, 0.075].forEach((vx) => {
      const venomTank = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.14, 8, 14), accentMat);
      venomTank.position.set(vx, torsoH * 0.78, rigZ - 0.02);
      venomTank.rotation.z = vx > 0 ? -0.18 : 0.18;
      const vCap = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.022, 12), trimMat);
      vCap.position.set(vx * 1.1, torsoH * 0.96, rigZ - 0.02);
      const hose = new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(vx * 1.1, torsoH * 0.97, rigZ - 0.02),
            new THREE.Vector3(vx * 1.55, torsoH * 1.14, -0.02),
            new THREE.Vector3(vx * 0.85, torsoH * 0.96, 0.055),
          ]),
          14,
          0.01,
          8,
          false
        ),
        accentMat
      );
      spineGroup.add(venomTank, vCap, hose);
    });
  } else if (isChampion && fighter.houseId === 'genestealer') {
    // GSC Acolyte Hybrid: Dorsal Cult Wyrm-Icon banner pole crowned with curved Wyrm-Serpent sigil!
    const sz = -(torsoDepth * 0.84 + 0.09);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.76, 12), darkSteelMat);
    pole.position.set(0.11, torsoH * 1.5, sz);
    const wyrmRing = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.018, 10, 22, Math.PI * 1.55), trimMat);
    wyrmRing.position.set(0.11, torsoH * 2.15, sz);
    wyrmRing.rotation.z = -0.35;
    const wyrmEye = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 1), accentMat);
    wyrmEye.position.set(0.11, torsoH * 2.15, sz);
    spineGroup.add(pole, wyrmRing, wyrmEye);
  } else if (isLeader) {
    // Sculpted wavy swallowtail Leader battle standard on articulated flow pivot with GPU ripple!
    const sz = -(torsoDepth * 0.82 + 0.085);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.74, 18), steelMat);
    pole.position.set(0.15, torsoH * 1.46, sz);
    const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.3, 16), trimMat);
    crossbar.rotation.z = Math.PI / 2;
    crossbar.position.set(0.15, torsoH * 2.04, sz);
    [-0.155, 0.155].forEach((cx) => {
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.019, 0.048, 10), trimMat);
      cap.rotation.z = cx > 0 ? -Math.PI / 2 : Math.PI / 2;
      cap.position.set(0.15 + cx, torsoH * 2.04, sz);
      spineGroup.add(cap);
    });
    const bannerPivot = new THREE.Group();
    bannerPivot.position.set(0.15, torsoH * 2.02, sz + 0.004);
    const banner = new THREE.Mesh(geos.swallowtailBanner, flowingBannerMat);
    banner.castShadow = true;
    const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 1), accentMat);
    emblem.scale.set(1.0, 1.35, 0.42);
    emblem.position.set(0, -0.14, 0.02);
    bannerPivot.add(banner, emblem);
    clothRig.bannerPivot = bannerPivot;
    clothPivots.push(bannerPivot);

    const finialHalo = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.009, 8, 18), trimMat);
    finialHalo.position.set(0.15, torsoH * 2.2, sz);
    const finial = new THREE.Mesh(
      isCorpseGrinder || isGoliath ? geos.skullCharm : new THREE.OctahedronGeometry(0.036, 1),
      isCorpseGrinder || isGoliath ? boneMat : trimMat
    );
    finial.position.set(0.15, torsoH * 2.2, sz);
    spineGroup.add(pole, crossbar, bannerPivot, finialHalo, finial);
  } else if (isChampion) {
    // Sculpted rippling tapered Champion dorsal pennant on articulated wind pivot!
    const sz = -(torsoDepth * 0.82 + 0.085);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.48, 16), steelMat);
    pole.position.set(-0.14, torsoH * 1.26, sz);
    const pennantPivot = new THREE.Group();
    pennantPivot.position.set(-0.14, torsoH * 1.56, sz + 0.004);
    const pennant = new THREE.Mesh(geos.pennantBanner, flowingPennantMat);
    pennant.castShadow = true;
    pennantPivot.add(pennant);
    clothRig.pennantPivot = pennantPivot;
    clothPivots.push(pennantPivot);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.068, 14), trimMat);
    tip.position.set(-0.14, torsoH * 1.78, sz);
    spineGroup.add(pole, pennantPivot, tip);
  } else if (isSpecialist) {
    if (isGoliath) {
      // Goliath Stimmer: Massive dorsal 4-cylinder pressurized Stimm-Stash pump rig + angled shoulder exhaust vents!
      const sz = -(torsoDepth * 0.86 + 0.08);
      const cage = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.14), darkSteelMat);
      cage.position.set(0, torsoH * 0.72, sz);
      spineGroup.add(cage);
      [-0.12, -0.04, 0.04, 0.12].forEach((cx, idx) => {
        const cyl = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.18, 8, 14), accentMat);
        cyl.position.set(cx, torsoH * (0.76 + (idx === 1 || idx === 2 ? 0.08 : 0)), sz - 0.045);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.024, 10), steelMat);
        cap.position.set(cx, torsoH * (0.98 + (idx === 1 || idx === 2 ? 0.08 : 0)), sz - 0.045);
        spineGroup.add(cyl, cap);
      });
      [-1, 1].forEach((side) => {
        const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.034, 0.22, 12), steelMat);
        exhaust.position.set(side * 0.17, torsoH * 1.16, sz + 0.02);
        exhaust.rotation.z = side * -0.32;
        exhaust.rotation.x = -0.22;
        spineGroup.add(exhaust);
      });
    } else if (fighter.houseId === 'vansaar') {
      // Van Saar Archeotek: Articulated over-shoulder cyberteknika servo-harness arm + glowing rad-scanner dish!
      const sz = -(torsoDepth * 0.84 + 0.07);
      const seg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.28, 12), steelMat);
      seg1.position.set(-shoulderSpan * 0.65, torsoH * 1.18, sz + 0.02);
      seg1.rotation.set(0.32, 0, 0.28);
      const joint = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), trimMat);
      joint.position.set(-shoulderSpan * 0.82, torsoH * 1.44, sz + 0.08);
      const seg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.24, 12), darkSteelMat);
      seg2.position.set(-shoulderSpan * 0.86, torsoH * 1.48, sz + 0.2);
      seg2.rotation.x = Math.PI * 0.48;
      // Twin servo-pincer blades + glowing laser-cutter emitter at tip
      [-0.024, 0.024].forEach((px) => {
        const pincer = new THREE.Mesh(new THREE.ConeGeometry(0.01, 0.085, 6), steelMat);
        pincer.rotation.x = Math.PI / 2;
        pincer.position.set(-shoulderSpan * 0.86 + px, torsoH * 1.48, sz + 0.34);
        spineGroup.add(pincer);
      });
      const cutterCore = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), accentMat);
      cutterCore.position.set(-shoulderSpan * 0.86, torsoH * 1.48, sz + 0.32);
      // Right-shoulder glowing rad-scanner dish
      const dishStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.2, 10), steelMat);
      dishStem.position.set(shoulderSpan * 0.68, torsoH * 1.15, sz + 0.04);
      const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.018, 0.036, 16), darkSteelMat);
      dish.rotation.x = Math.PI / 2;
      dish.position.set(shoulderSpan * 0.68, torsoH * 1.32, sz + 0.08);
      const dishCore = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), accentMat);
      dishCore.position.set(shoulderSpan * 0.68, torsoH * 1.32, sz + 0.1);
      spineGroup.add(seg1, joint, seg2, cutterCore, dishStem, dish, dishCore);
    } else if (isCawdor) {
      // Cawdor Redemptionist: Spiked flamer fuel-tank harness (twin pressurized promethium tanks + barbed iron cage)!
      const sz = -(torsoDepth * 0.84 + 0.08);
      [-0.072, 0.072].forEach((fx) => {
        const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.22, 10, 16), darkSteelMat);
        tank.position.set(fx, torsoH * 0.68, sz);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.048, 0.038, 12), trimMat);
        cap.position.set(fx, torsoH * 0.96, sz);
        const barb = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.075, 6), steelMat);
        barb.position.set(fx * 1.2, torsoH * 1.04, sz);
        spineGroup.add(tank, cap, barb);
      });
      const pilotGlow = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), cawdorFlameMat);
      pilotGlow.position.set(0, torsoH * 0.98, sz - 0.03);
      spineGroup.add(pilotGlow);
    } else if (fighter.houseId === 'delaque') {
      // Delaque Nacht-Ghul: Trailing shadow-ribbon mantle + twin dorsal serpent-sheaths crossed cleanly behind shoulders!
      const sz = -(torsoDepth * 0.82 + 0.04);
      [-1, 1].forEach((side) => {
        const sheath = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.44, 0.044), darkSteelMat);
        sheath.position.set(side * 0.055, torsoH * 0.72, sz);
        sheath.rotation.z = side * -0.46;
        const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 10), trimMat);
        hilt.position.set(side * 0.18, torsoH * 1.15, sz);
        hilt.rotation.z = side * -0.46;
        const ribbon = new THREE.Mesh(geos.tatteredClothStrip, flowingClothMat);
        ribbon.scale.set(0.07, 0.34, 0.8);
        ribbon.position.set(side * shoulderSpan * 0.65, torsoH * 0.88, sz - 0.02);
        ribbon.rotation.z = side * 0.15;
        spineGroup.add(sheath, hilt, ribbon);
      });
    } else if (fighter.houseId === 'genestealer') {
      // GSC Aberrant: Dorsal Cult Icon trophy totem + heavy seismic mining harness
      const sz = -(torsoDepth * 0.84 + 0.08);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.56, 10), darkSteelMat);
      pole.position.set(-0.12, torsoH * 1.38, sz);
      const icon = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.014, 8, 18, Math.PI * 1.45), trimMat);
      icon.position.set(-0.12, torsoH * 1.88, sz);
      const iconGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 1), accentMat);
      iconGem.position.set(-0.12, torsoH * 1.88, sz);
      spineGroup.add(pole, icon, iconGem);
    } else {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.25, 20), steelMat);
      mast.position.set(0.18, torsoH * 1.18, -(torsoDepth * 0.82 + 0.03));
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.09, 0.1), darkSteelMat);
      housing.position.set(0.18, torsoH * 1.48, -(torsoDepth * 0.82 + 0.01));
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.028, 26), accentMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(0.18, torsoH * 1.48, -(torsoDepth * 0.82 - 0.045));
      spineGroup.add(mast, housing, lens);
    }
  } else if (isProspect && !fighter.fighterVariantId) {
    if (fighter.houseId === 'vansaar') {
      // Upgraded Van Saar Neotek Grav-Cutter: sculpted swept airfoil board deck, twin forward fins, glowing under-thrusters & boot clamps!
      const deck = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.042, 0.52), armorMat);
      deck.position.set(0, 0.038, 0.04);
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.24, 6), armorMat);
      nose.scale.set(1.15, 1.0, 0.24);
      nose.rotation.x = Math.PI / 2;
      nose.position.set(0, 0.038, 0.36);
      const underRing = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.018, 10, 28), accentMat);
      underRing.rotation.x = Math.PI / 2;
      underRing.position.set(0, 0.016, 0.04);
      bodyPivot.add(deck, nose, underRing);
      [-1, 1].forEach((side) => {
        const airfoilFin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.024, 0.28), darkSteelMat);
        airfoilFin.position.set(side * 0.25, 0.052, 0.14);
        airfoilFin.rotation.y = side * -0.35;
        airfoilFin.rotation.z = side * 0.22;
        const finGlow = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.012, 0.02), accentMat);
        finGlow.position.set(side * 0.25, 0.058, 0.26);
        finGlow.rotation.y = side * -0.35;
        const bootClamp = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.01, 8, 16, Math.PI), trimMat);
        bootClamp.position.set(side * hipSpan, 0.064, 0.02);
        const thrusterJet = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.032, 0.028, 14), accentMat);
        thrusterJet.position.set(side * 0.12, 0.018, -0.14);
        bodyPivot.add(airfoilFin, finGlow, bootClamp, thrusterJet);
      });
    } else if (fighter.houseId === 'orlock') {
      // Upgraded Orlock Wrecker Jump-Booster: angled twin promethium fuel tanks, armored blast-shield fins, chest straps & glowing plumes!
      const boosterFrame = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.09), darkSteelMat);
      boosterFrame.position.set(0, torsoH * 0.64, -(torsoDepth * 0.84 + 0.05));
      spineGroup.add(boosterFrame);
      [-1, 1].forEach((side) => {
        const tx = side * 0.135;
        const fuelTank = new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.26, 10, 20), armorMat);
        fuelTank.position.set(tx, torsoH * 0.68, -(torsoDepth * 0.86 + 0.09));
        fuelTank.rotation.set(0.26, 0, side * -0.16);
        const tankStrap = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.008, 8, 18), trimMat);
        tankStrap.rotation.x = Math.PI / 2 + 0.26;
        tankStrap.position.set(tx, torsoH * 0.68, -(torsoDepth * 0.86 + 0.09));
        const blastFin = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.22, 0.11), darkSteelMat);
        blastFin.position.set(tx + side * 0.052, torsoH * 0.72, -(torsoDepth * 0.86 + 0.11));
        blastFin.rotation.z = side * -0.22;
        const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.054, 0.085, 16), steelMat);
        nozzle.position.set(tx * 1.1, torsoH * 0.34, -(torsoDepth * 0.86 + 0.135));
        nozzle.rotation.set(0.26, 0, side * -0.16);
        const flamePlume = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.17, 16), accentMat);
        flamePlume.rotation.x = Math.PI + 0.26;
        flamePlume.position.set(tx * 1.14, torsoH * 0.12, -(torsoDepth * 0.86 + 0.165));
        spineGroup.add(fuelTank, tankStrap, blastFin, nozzle, flamePlume);
      });
    } else if (fighter.houseId === 'escher') {
      // Escher Wyld Runner: Sculpted feathered cloak mantle + diagonal dorsal arrow quiver packed with feathered arrow shafts!
      const quiverZ = -(torsoDepth * 0.84 + 0.05);
      const quiver = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.032, 0.34, 14), leatherMat);
      quiver.position.set(0.055, torsoH * 0.62, quiverZ);
      quiver.rotation.z = -0.34;
      const quiverRim = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.008, 8, 16), trimMat);
      quiverRim.rotation.x = Math.PI / 2;
      quiverRim.position.set(0.11, torsoH * 0.96, quiverZ);
      spineGroup.add(quiver, quiverRim);
      for (let a = -1; a <= 1; a++) {
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 8), boneMat);
        shaft.position.set(0.115 + a * 0.018, torsoH * 1.08, quiverZ + (a % 2) * 0.012);
        shaft.rotation.z = -0.34 + a * 0.08;
        const fletch = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.048, 6), accentMat);
        fletch.position.set(0.14 + a * 0.022, torsoH * 1.22, quiverZ + (a % 2) * 0.012);
        fletch.rotation.z = -0.34 + a * 0.08;
        spineGroup.add(shaft, fletch);
      }
    } else if (isGoliath) {
      // Goliath Forge-Born: Compact heavy leather welder apron bib + stowed industrial furnace-hammer tool pack!
      const weldBib = new THREE.Mesh(new THREE.BoxGeometry(0.2 * profile.waistScale, torsoH * 0.56, 0.022), leatherMat);
      weldBib.position.set(0, torsoH * 0.42, torsoDepth * 0.88);
      const apronFlap = new THREE.Mesh(new THREE.BoxGeometry(0.21 * profile.waistScale, 0.24, 0.022), leatherMat);
      apronFlap.position.set(0, -0.06, 0.135 * profile.waistScale);
      const toolPack = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.09), darkSteelMat);
      toolPack.position.set(0, torsoH * 0.54, -(torsoDepth * 0.84 + 0.05));
      spineGroup.add(weldBib, toolPack);
      hipsGroup.add(apronFlap);
    } else if (isCawdor) {
      // Cawdor Bonepicker: Scavenged iron scrap-buckler bolted to left forearm + cluttered scavenger tin-can relic pack!
      const buckler = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.118, 0.018, 10), darkSteelMat);
      buckler.rotation.z = Math.PI / 2;
      buckler.position.set(-0.072 * profile.limbThickness, -0.14, 0.02);
      const bucklerBoss = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), trimMat);
      bucklerBoss.position.set(-0.084 * profile.limbThickness, -0.14, 0.02);
      leftArmRig.elbowPivot.add(buckler, bucklerBoss);
      [-0.065, 0.065].forEach((tx) => {
        const tin = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.058, 10), steelMat);
        tin.position.set(tx, torsoH * 0.34, -(torsoDepth * 0.84 + 0.12));
        spineGroup.add(tin);
      });
    } else if (fighter.houseId === 'delaque' || fighter.houseId === 'genestealer') {
      // Psy-Gheist / Cult Adept: Twin collar amplifier pylons supporting a humming cranial psychic halo!
      [-1, 1].forEach((side) => {
        const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.26, 10), trimMat);
        pylon.position.set(side * 0.115, torsoH * 1.18, -(torsoDepth * 0.65));
        pylon.rotation.z = side * -0.18;
        spineGroup.add(pylon);
      });
      const psyHalo = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.012, 12, 36), accentMat);
      psyHalo.position.set(0, torsoH * 1.48, -0.05);
      spineGroup.add(psyHalo);
    }
  } else if (
    isBruteRole &&
    bruteVariant !== 'corpse_harvester' &&
    bruteVariant !== 'genestealer_aberrant' &&
    bruteVariant !== 'chaos_spawn_brute' &&
    bruteVariant !== 'outcast_mutated_ogryn' &&
    bruteVariant !== 'orlock_lugger' &&
    bruteVariant !== 'sanctioner'
  ) {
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

  // --- BESPOKE BRUTE CHASSIS, 21 FIGHTER VARIANTS, 12 DRAMATIS PERSONAE LEGENDS & EXPANDED GEAR ---
  const customRig = createEmptyCustomRig('warp_aura', false);
  const customAnimatedPivots: THREE.Object3D[] = [];
  const customAttachCtx: CustomAttachContext = {
    fighter,
    bodyPivot,
    hipsGroup,
    spineGroup,
    headMount,
    leftElbowPivot: leftArmRig.elbowPivot,
    rightElbowPivot: rightArmRig.elbowPivot,
    leftShoulderPivot: leftArmRig.shoulderPivot,
    rightShoulderPivot: rightArmRig.shoulderPivot,
    shoulderSpan,
    hipSpan,
    torsoH,
    torsoDepth,
    legH,
    waistScale: profile.waistScale,
    shoulderScale: profile.shoulderScale,
    limbThickness: profile.limbThickness,
    isHeadEnclosed,
    mats: customMiniMats,
    animatedPivots: customAnimatedPivots,
    customRig,
  };
  if (bruteVariant) {
    applyExpandedBruteChassis(bruteVariant, customAttachCtx);
  }
  if (fighter.fighterVariantId) {
    applyFighterVariantVisuals(fighter.fighterVariantId, customAttachCtx);
  }
  if (fighter.dramatisId) {
    applyDramatisLegendVisuals(fighter.dramatisId, customAttachCtx);
  }
  applyExpandedArmorAndWargear(customAttachCtx);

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
    microPropsHips,
    tacticalStepGroup,
    ...clothPivots,
    ...customAnimatedPivots,
  ]);
  const bonesToMerge: THREE.Group[] = [
    baseDecorGroup,
    microPropsHips,
    tacticalStepGroup,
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
    ...clothPivots,
  ];
  for (const bone of bonesToMerge) {
    mergeStaticMeshesInBone(bone, articulatedPivots);
  }

  const poseRig: MiniaturePoseRig = {
    bodyPivot,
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
    tacticalStepGroup,
    legH,
    baseHunch: profile.baseHunch,
    poseSeed: traits.poseSeed,
    preferStowedOffhand: traits.preferStowedOffhand,
    headYaw: traits.headYaw,
    headPitch: traits.headPitch,
    houseId: fighter.houseId,
    role: fighter.role,
    spyrerRig,
    clothRig,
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
    const petMesh = buildExoticBeastMesh(fighter.exoticBeast, baseAccentHex, detailTier);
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

  const conditionVisuals = createConditionVisualRig(
    baseRadius,
    (legH + torsoH + 0.34) * heightScale,
    isBruteRole
  );
  group.add(
    conditionVisuals.pinnedGroup,
    conditionVisuals.injuredGroup,
    conditionVisuals.stunGroup,
    conditionVisuals.webbedGroup,
    conditionVisuals.blindGroup,
    conditionVisuals.insaneGroup,
    conditionVisuals.sentryCone
  );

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
    conditionVisuals,
    hitProxy,
    woundPips,
    statusPlate,
    statusPlateKey: '',
    targetPos: new THREE.Vector3(),
    targetFacing: fighter.facing,
    bobPhase: rng() * Math.PI * 2,
    lungeDir: new THREE.Vector3(),
    lungeTimer: 0,
    flinchDir: new THREE.Vector3(),
    flinchTimer: 0,
    targetTilt: 0,
    targetPivotY: 0.11,
    targetPivotZ: 0,
    targetRoll: 0,
    currentPivotZ: 0,
    currentRoll: 0,
    stepDustAccum: 0,
    detailTier,
    lodLevel: isLowDetail ? 2 : 0,
    lodHysteresisTimer: 0,
    detailPropsNodes,
    animFrameCounter: traits.poseSeed & 3,
    combatAction: {
      kind: 'none',
      elapsed: 0,
      duration: 0,
      burstCount: 1,
      intensity: 1,
      localHitX: 0,
      localHitZ: -1,
      dualWield: false,
      lead: 0,
      pitch: 0,
      recoilRight: 0,
      recoilLeft: 0,
    },
    aimWeight: 0,
    ooaCollapseTimer: 0,
    lastCondition: fighter.condition,
    poseRig,
    customRig: hasCustomRigContent(customRig) ? customRig : undefined,
  };
}

export function refreshMiniatureEquipment(handle: MiniatureHandle, fighter: SkirmishFighter) {
  if (handle.equippedWeaponId === fighter.selectedWeaponId) return;
  const primary =
    fighter.weapons.find((w) => w.id === fighter.selectedWeaponId) || fighter.weapons[0];
  if (!handle.poseRig) {
    handle.equippedWeaponId = primary?.id || '';
    return;
  }
  mountFighterWeaponsAndPose(handle, fighter);
  handle.equippedWeaponId = primary?.id || '';
}

// ---------------------------------------------------------------------------
// HIGH-POLY EXOTIC BEAST COMPANION MINIATURES
// ---------------------------------------------------------------------------
function buildExoticBeastMesh(petId: ExoticBeastId, accentHex: number, detailTier: ModelDetailTier): THREE.Group {
  const sculpt = buildBakedBeastPart(petId, petId, detailTier);
  if (sculpt) return new THREE.Group().add(sculpt);
  const expanded = buildExpandedExoticBeastMesh(petId, accentHex);
  if (expanded) return expanded;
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
