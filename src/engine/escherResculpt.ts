import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getBiomeProfile } from '../data/biomes';
import { WEAPON_CATALOG } from '../data/weapons';
import { SectorBiomeId } from '../types/game';
import { getPortraitFaceTexture } from './faceTextures';
import { getSurfaceTextureBank } from './textures';
import { buildWeaponMesh } from './weaponMeshes';

export type StudioPoseId = 'idle' | 'stride' | 'aim' | 'slash' | 'bind';

export type EscherHeadVariantId =
  | 'queen_mohawk'
  | 'bionic_veteran'
  | 'chem_rebreather'
  | 'death_maiden'
  | 'visor_helm'
  | 'goggled_diadem';

export interface EscherHeadVariantMeta {
  id: EscherHeadVariantId;
  label: string;
  summary: string;
}

export const ESCHER_HEAD_VARIANTS: EscherHeadVariantMeta[] = [
  {
    id: 'queen_mohawk',
    label: 'Queen Mohawk',
    summary: 'Sharp aristocratic cheekbones, narrow chin, layered punk mohawk & braided nape tail',
  },
  {
    id: 'bionic_veteran',
    label: 'Bionic Optic',
    summary: 'Squared veteran jaw, monocular augmetic targeting eye with temple conduit & battle ponytail',
  },
  {
    id: 'chem_rebreather',
    label: 'Rebreather',
    summary: 'Gaunt angular brow, dual-canister chem respirator with collar hoses & forehead photo-goggles',
  },
  {
    id: 'death_maiden',
    label: 'Skull Mask',
    summary: 'Sculpted bone Death-Maiden half-skull jaw mask, brass tiara & twin segmented braids',
  },
  {
    id: 'visor_helm',
    label: 'Visor Helm',
    summary: 'Open-chin armored tactical helm, glowing wraparound visor, comms aerial & rear plume crest',
  },
  {
    id: 'goggled_diadem',
    label: 'Goggled Diadem',
    summary: 'Scarred veteran face, low-slung tactical eye-goggles & ornate fanned brass combat diadem',
  },
];

export interface EscherEquipmentOptions {
  chemPack: boolean;
  featheredMantle: boolean;
  beltGear: boolean;
  heavyCarapace: boolean;
}

export const DEFAULT_ESCHER_EQUIPMENT: EscherEquipmentOptions = {
  chemPack: true,
  featheredMantle: true,
  beltGear: true,
  heavyCarapace: false,
};

export interface EscherResculptOptions {
  biomeId?: SectorBiomeId;
  headVariant?: EscherHeadVariantId;
  equipment?: Partial<EscherEquipmentOptions>;
}

export interface EscherResculptRig {
  group: THREE.Group;
  skeleton: THREE.Skeleton;
  bones: Record<EscherBoneName, THREE.Bone>;
  skinnedMeshes: THREE.SkinnedMesh[];
  weaponRightMount: THREE.Group;
  weaponLeftMount: THREE.Group;
  dispose: () => void;
}

export type EscherBoneName =
  | 'pelvis'
  | 'spine'
  | 'chest'
  | 'neck'
  | 'head'
  | 'clavicleL'
  | 'upperArmL'
  | 'forearmL'
  | 'handL'
  | 'clavicleR'
  | 'upperArmR'
  | 'forearmR'
  | 'handR'
  | 'thighL'
  | 'shinL'
  | 'footL'
  | 'thighR'
  | 'shinR'
  | 'footR';

const BONE_ORDER: EscherBoneName[] = [
  'pelvis',     // 0
  'spine',      // 1
  'chest',      // 2
  'neck',       // 3
  'head',       // 4
  'clavicleL',  // 5
  'upperArmL',  // 6
  'forearmL',   // 7
  'handL',      // 8
  'clavicleR',  // 9
  'upperArmR',  // 10
  'forearmR',   // 11
  'handR',      // 12
  'thighL',     // 13
  'shinL',      // 14
  'footL',      // 15
  'thighR',     // 16
  'shinR',      // 17
  'footR',      // 18
];

const BONE_INDEX: Record<EscherBoneName, number> = Object.fromEntries(
  BONE_ORDER.map((name, idx) => [name, idx])
) as Record<EscherBoneName, number>;

interface BoneWeightSpec {
  bones: [number, number, number, number];
  weights: [number, number, number, number];
}

function makeWeights(pairs: Array<[EscherBoneName, number]>): BoneWeightSpec {
  const b: [number, number, number, number] = [0, 0, 0, 0];
  const w: [number, number, number, number] = [0, 0, 0, 0];
  let sum = 0;
  for (let i = 0; i < Math.min(4, pairs.length); i++) {
    b[i] = BONE_INDEX[pairs[i][0]];
    w[i] = Math.max(0, pairs[i][1]);
    sum += w[i];
  }
  if (sum > 0.0001) {
    for (let i = 0; i < 4; i++) w[i] /= sum;
  } else {
    w[0] = 1;
  }
  return { bones: b, weights: w };
}

interface LoftRing {
  cx: number;
  cy: number;
  cz: number;
  rx: number;
  rz: number;
  v: number;
  weight: BoneWeightSpec;
  profileFn?: (theta: number) => {
    drx?: number;
    drz?: number;
    dy?: number;
    dx?: number;
    dz?: number;
    ao?: number;
    color?: [number, number, number];
  };
}

/**
 * Generates an indexed, vertex-colored, bone-weighted anatomical loft with automatic
 * outward triangle winding verification so descending limbs, cloth skirts, and Frenet
 * tubes never invert normals.
 */
function buildWeightedLoft(
  rings: LoftRing[],
  radialSegs: number,
  options?: {
    capBottom?: boolean;
    capTop?: boolean;
    baseColor?: [number, number, number];
    uScale?: number;
    uOffset?: number;
    thetaStart?: number;
    thetaLength?: number;
    frames?: Array<{ right: THREE.Vector3; forward: THREE.Vector3; up: THREE.Vector3 }>;
  }
): THREE.BufferGeometry {
  const cols = radialSegs + 1;
  const rows = rings.length;
  const baseCol = options?.baseColor ?? [1, 1, 1];
  const uScale = options?.uScale ?? 1;
  const uOffset = options?.uOffset ?? 0;
  const thetaStart = options?.thetaStart ?? -Math.PI * 0.5;
  const thetaLength = options?.thetaLength ?? Math.PI * 2;
  const isClosed = Math.abs(thetaLength - Math.PI * 2) < 0.001;

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < rows; r++) {
    const ring = rings[r];
    const frame = options?.frames?.[r];
    for (let s = 0; s <= radialSegs; s++) {
      const frac = s / radialSegs;
      const theta = thetaStart + frac * thetaLength;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const mod = ring.profileFn ? ring.profileFn(theta) : undefined;
      const rx = Math.max(0.0008, ring.rx + (mod?.drx ?? 0));
      const rz = Math.max(0.0008, ring.rz + (mod?.drz ?? 0));

      const lx = cosT * rx + (mod?.dx ?? 0);
      const lz = sinT * rz + (mod?.dz ?? 0);
      const ly = mod?.dy ?? 0;

      let px: number;
      let py: number;
      let pz: number;
      if (frame) {
        px = ring.cx + frame.right.x * lx + frame.forward.x * lz + frame.up.x * ly;
        py = ring.cy + frame.right.y * lx + frame.forward.y * lz + frame.up.y * ly;
        pz = ring.cz + frame.right.z * lx + frame.forward.z * lz + frame.up.z * ly;
      } else {
        px = ring.cx + lx;
        py = ring.cy + ly;
        pz = ring.cz + lz;
      }

      positions.push(px, py, pz);
      uvs.push(uOffset + frac * uScale, ring.v);

      const ao = mod?.ao ?? 1.0;
      const c = mod?.color ?? baseCol;
      colors.push(c[0] * ao, c[1] * ao, c[2] * ao);

      skinIndices.push(
        ring.weight.bones[0],
        ring.weight.bones[1],
        ring.weight.bones[2],
        ring.weight.bones[3]
      );
      skinWeights.push(
        ring.weight.weights[0],
        ring.weight.weights[1],
        ring.weight.weights[2],
        ring.weight.weights[3]
      );
    }
  }

  // Verify outward winding on middle ring
  let flipWinding = false;
  if (rows >= 2 && radialSegs >= 2) {
    const midR = Math.floor((rows - 1) / 2);
    const midS = Math.floor(radialSegs / 2);
    const aIdx = midR * cols + midS;
    const bIdx = aIdx + 1;
    const cIdx = (midR + 1) * cols + midS;
    const pA = new THREE.Vector3(positions[aIdx * 3], positions[aIdx * 3 + 1], positions[aIdx * 3 + 2]);
    const pB = new THREE.Vector3(positions[bIdx * 3], positions[bIdx * 3 + 1], positions[bIdx * 3 + 2]);
    const pC = new THREE.Vector3(positions[cIdx * 3], positions[cIdx * 3 + 1], positions[cIdx * 3 + 2]);
    const triN = pC.clone().sub(pA).cross(pB.clone().sub(pA));
    const radialOut = pA.clone().sub(new THREE.Vector3(rings[midR].cx, rings[midR].cy, rings[midR].cz));
    if (triN.dot(radialOut) < 0) {
      flipWinding = true;
    }
  }

  for (let r = 0; r < rows - 1; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = r * cols + s;
      const b = a + 1;
      const c = (r + 1) * cols + s;
      const d = c + 1;
      if (flipWinding) {
        indices.push(a, b, c);
        indices.push(b, d, c);
      } else {
        indices.push(a, c, b);
        indices.push(b, c, d);
      }
    }
  }

  if (options?.capBottom && isClosed && rows > 0) {
    const ring0 = rings[0];
    const centerIdx = positions.length / 3;
    positions.push(ring0.cx, ring0.cy, ring0.cz);
    uvs.push(0.5, ring0.v);
    colors.push(baseCol[0] * 0.8, baseCol[1] * 0.8, baseCol[2] * 0.8);
    skinIndices.push(...ring0.weight.bones);
    skinWeights.push(...ring0.weight.weights);
    for (let s = 0; s < radialSegs; s++) {
      if (flipWinding) indices.push(centerIdx, s + 1, s);
      else indices.push(centerIdx, s, s + 1);
    }
  }

  if (options?.capTop && isClosed && rows > 0) {
    const ringLast = rings[rows - 1];
    const baseRow = (rows - 1) * cols;
    const centerIdx = positions.length / 3;
    positions.push(ringLast.cx, ringLast.cy, ringLast.cz);
    uvs.push(0.5, ringLast.v);
    colors.push(baseCol[0], baseCol[1], baseCol[2]);
    skinIndices.push(...ringLast.weight.bones);
    skinWeights.push(...ringLast.weight.weights);
    for (let s = 0; s < radialSegs; s++) {
      if (flipWinding) indices.push(centerIdx, baseRow + s, baseRow + s + 1);
      else indices.push(centerIdx, baseRow + s + 1, baseRow + s);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a thick, double-sided curved armor/cloth shell panel (solid front + back + crisp beveled edge)
 * so battle-skirts, hip tassets, and curved carapace plates look like thick sculpted plastic, never paper-thin!
 */
function buildThickCurvedPanel(
  rings: LoftRing[],
  radialSegs: number,
  thickness: number,
  thetaStart: number,
  thetaLength: number,
  baseColor: [number, number, number] = [1, 1, 1]
): THREE.BufferGeometry {
  const outer = buildWeightedLoft(rings, radialSegs, {
    thetaStart,
    thetaLength,
    baseColor,
  });

  // Inner surface offset inward along radial vector with reversed winding
  const innerRings: LoftRing[] = rings.map((r) => ({
    ...r,
    rx: Math.max(0.002, r.rx - thickness),
    rz: Math.max(0.002, r.rz - thickness),
  }));
  const inner = buildWeightedLoft(innerRings, radialSegs, {
    thetaStart,
    thetaLength,
    baseColor: [baseColor[0] * 0.72, baseColor[1] * 0.72, baseColor[2] * 0.72],
  });
  // Flip inner face winding so its normals point inward
  const idxAttr = inner.getIndex();
  if (idxAttr) {
    const arr = idxAttr.array as Uint16Array | Uint32Array;
    for (let i = 0; i < arr.length; i += 3) {
      const tmp = arr[i + 1];
      arr[i + 1] = arr[i + 2];
      arr[i + 2] = tmp;
    }
    idxAttr.needsUpdate = true;
    inner.computeVertexNormals();
  }

  const outNon = normalizeSkinnedGeo(outer);
  const inNon = normalizeSkinnedGeo(inner);
  outer.dispose();
  inner.dispose();
  const merged = mergeGeometries([outNon, inNon], false);
  outNon.dispose();
  inNon.dispose();
  return merged!;
}

/**
 * Creates a crisp beveled box geometry for pouches, buckles, armor plates, and tactical hardware.
 */
function makeBevelPlate(w: number, h: number, d: number, bevel = 0.006): THREE.BufferGeometry {
  const b = Math.min(bevel, w * 0.3, h * 0.3, d * 0.3);
  const hw = Math.max(0.0015, w * 0.5 - b);
  const hh = Math.max(0.0015, h * 0.5 - b);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.003, d - b * 2),
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 2,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

/**
 * Converts any standard BufferGeometry into a bone-weighted geometry ready for bucketed SkinnedMesh merging.
 */
function skinStaticPart(
  source: THREE.BufferGeometry,
  matrix: THREE.Matrix4,
  weight: BoneWeightSpec,
  vertexTint: [number, number, number] = [1, 1, 1],
  aoStrength = 0.16
): THREE.BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source.clone();
  source.dispose();
  geo.applyMatrix4(matrix);
  if (matrix.determinant() < 0) {
    const flip = (attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined) => {
      if (!attr) return;
      const arr = attr.array as Float32Array;
      const sz = attr.itemSize;
      for (let i = 0; i < attr.count; i += 3) {
        const i1 = (i + 1) * sz;
        const i2 = (i + 2) * sz;
        for (let k = 0; k < sz; k++) {
          const tmp = arr[i1 + k];
          arr[i1 + k] = arr[i2 + k];
          arr[i2 + k] = tmp;
        }
      }
      attr.needsUpdate = true;
    };
    flip(geo.attributes.position);
    flip(geo.attributes.normal);
    flip(geo.attributes.uv);
    flip(geo.attributes.color);
  }
  geo.computeVertexNormals();

  const count = geo.attributes.position.count;
  if (!geo.attributes.uv) {
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
  }

  const norm = geo.attributes.normal;
  const existingColor = geo.attributes.color;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const ny = norm ? norm.getY(i) : 0.4;
    const zen = 1 - aoStrength * (0.5 - ny * 0.5);
    const cr = existingColor ? existingColor.getX(i) : 1;
    const cg = existingColor ? existingColor.getY(i) : 1;
    const cb = existingColor ? existingColor.getZ(i) : 1;
    colors[i * 3] = cr * vertexTint[0] * zen;
    colors[i * 3 + 1] = cg * vertexTint[1] * zen;
    colors[i * 3 + 2] = cb * vertexTint[2] * zen;
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

  const sIdx = new Uint16Array(count * 4);
  const sWgt = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    sIdx[i * 4] = weight.bones[0];
    sIdx[i * 4 + 1] = weight.bones[1];
    sIdx[i * 4 + 2] = weight.bones[2];
    sIdx[i * 4 + 3] = weight.bones[3];
    sWgt[i * 4] = weight.weights[0];
    sWgt[i * 4 + 1] = weight.weights[1];
    sWgt[i * 4 + 2] = weight.weights[2];
    sWgt[i * 4 + 3] = weight.weights[3];
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sIdx, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sWgt, 4));

  for (const attr of Object.keys(geo.attributes)) {
    if (
      attr !== 'position' &&
      attr !== 'normal' &&
      attr !== 'uv' &&
      attr !== 'color' &&
      attr !== 'skinIndex' &&
      attr !== 'skinWeight'
    ) {
      geo.deleteAttribute(attr);
    }
  }
  return geo;
}

function normalizeSkinnedGeo(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!out.attributes.normal) out.computeVertexNormals();
  const count = out.attributes.position.count;
  if (!out.attributes.uv) {
    out.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
  }
  if (!out.attributes.color) {
    const col = new Float32Array(count * 3).fill(1);
    out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  }
  for (const attr of Object.keys(out.attributes)) {
    if (
      attr !== 'position' &&
      attr !== 'normal' &&
      attr !== 'uv' &&
      attr !== 'color' &&
      attr !== 'skinIndex' &&
      attr !== 'skinWeight'
    ) {
      out.deleteAttribute(attr);
    }
  }
  return out;
}

function mergeSkinnedBucket(parts: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (parts.length === 0) return null;
  const normalized = parts.map((p) => normalizeSkinnedGeo(p));
  parts.forEach((p) => p.dispose());
  if (normalized.length === 1) return normalized[0];
  const merged = mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  return merged;
}

function buildTaperedPlumeGeo(
  points: THREE.Vector3[],
  baseRx: number,
  baseRz: number,
  lengthSegs: number,
  radialSegs: number,
  weight: BoneWeightSpec,
  rootColor: [number, number, number],
  tipColor: [number, number, number],
  flattenTip = 0.25
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(lengthSegs, false);
  const rings: LoftRing[] = [];
  const loftFrames: Array<{ right: THREE.Vector3; forward: THREE.Vector3; up: THREE.Vector3 }> = [];

  for (let i = 0; i <= lengthSegs; i++) {
    const t = i / lengthSegs;
    const pt = curve.getPoint(t);
    const bulge = Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.65);
    const taper = Math.pow(1 - t, 0.85) * (0.45 + 0.65 * bulge);
    const col: [number, number, number] = [
      THREE.MathUtils.lerp(rootColor[0], tipColor[0], t),
      THREE.MathUtils.lerp(rootColor[1], tipColor[1], t),
      THREE.MathUtils.lerp(rootColor[2], tipColor[2], t),
    ];
    rings.push({
      cx: pt.x,
      cy: pt.y,
      cz: pt.z,
      rx: Math.max(0.0018, baseRx * (0.15 + taper)),
      rz: Math.max(0.0012, baseRz * (flattenTip + taper * (1 - flattenTip))),
      v: t,
      weight,
      profileFn: () => ({ color: col, ao: 0.86 + 0.16 * t }),
    });
    loftFrames.push({
      right: frames.normals[i],
      forward: frames.binormals[i],
      up: frames.tangents[i],
    });
  }

  return buildWeightedLoft(rings, radialSegs, {
    capBottom: true,
    capTop: true,
    frames: loftFrames,
  });
}

function buildRibbedHoseGeo(
  points: THREE.Vector3[],
  radius: number,
  weightStart: BoneWeightSpec,
  weightEnd: BoneWeightSpec,
  segs = 18
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(segs, false);
  const rings: LoftRing[] = [];
  const loftFrames: Array<{ right: THREE.Vector3; forward: THREE.Vector3; up: THREE.Vector3 }> = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const pt = curve.getPoint(t);
    const rib = 1 + Math.sin(t * Math.PI * 18) * 0.18;
    const w = t < 0.5 ? weightStart : weightEnd;
    rings.push({
      cx: pt.x,
      cy: pt.y,
      cz: pt.z,
      rx: radius * rib,
      rz: radius * rib,
      v: t,
      weight: w,
      profileFn: () => ({ ao: 0.86 + 0.14 * rib }),
    });
    loftFrames.push({
      right: frames.normals[i],
      forward: frames.binormals[i],
      up: frames.tangents[i],
    });
  }
  return buildWeightedLoft(rings, 8, { capBottom: true, capTop: true, frames: loftFrames });
}

function applyResculptPaintShader(
  mat: THREE.MeshStandardMaterial,
  opts: {
    zenStrength: number;
    edgeStrength: number;
    rimStrength: number;
    isMetallicWear?: boolean;
    biomeId?: SectorBiomeId;
    tag: string;
  }
): THREE.MeshStandardMaterial {
  mat.vertexColors = true;
  const biome = getBiomeProfile(opts.biomeId ?? 'promethium_refinery');
  const [gr, gg, gb] = biome.grimeHex;
  const grimeVec = `vec3(${gr.toFixed(3)}, ${gg.toFixed(3)}, ${gb.toFixed(3)})`;
  const isMetal = Boolean(opts.isMetallicWear);
  const key = `escher_resculpt_v2_${opts.tag}_${isMetal ? 'm' : 'n'}_${opts.biomeId ?? 'def'}`;
  mat.customProgramCacheKey = () => key;

  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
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

    const edgeTint = isMetal
      ? `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.84, 0.80), clamp(edgeHighlight * 0.38, 0.0, 0.58));`
      : `diffuseColor.rgb += vec3(edgeHighlight * 0.18);`;

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vMiniWorldNormal;
varying vec3 vMiniViewPos;
varying float vMiniWorldY;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float miniEdgeChip = 0.0;
float miniBootGrime = 0.0;
{
  vec3 miniWN = normalize(vMiniWorldNormal);
  float zen = clamp(miniWN.y * 0.5 + 0.5, 0.0, 1.0);
  float zenMul = mix(1.0 - ${opts.zenStrength.toFixed(3)} * 0.48, 1.0 + ${opts.zenStrength.toFixed(3)} * 0.34, smoothstep(0.14, 0.88, zen));
  vec3 dNdx = dFdx(miniWN);
  vec3 dNdy = dFdy(miniWN);
  float curv = clamp((length(dNdx) + length(dNdy)) * 1.18, 0.0, 1.0);
  float edgeHighlight = smoothstep(0.15, 0.60, curv) * ${opts.edgeStrength.toFixed(3)} * (0.48 + 0.52 * zen);
  miniEdgeChip = edgeHighlight;
  float cavityShade = smoothstep(0.05, 0.32, curv) * (1.0 - zen) * ${opts.edgeStrength.toFixed(3)} * 0.46;
  diffuseColor.rgb = mix(diffuseColor.rgb * zenMul, diffuseColor.rgb * vec3(0.32, 0.25, 0.22), clamp(cavityShade, 0.0, 0.64));
  ${edgeTint}
  float deckH = clamp(vMiniWorldY - 0.08, 0.0, 2.0);
  miniBootGrime = (1.0 - smoothstep(0.04, 0.34, deckH)) * 0.24 * (0.65 + 0.35 * (1.0 - zen));
  diffuseColor.rgb = mix(diffuseColor.rgb, ${grimeVec}, clamp(miniBootGrime, 0.0, 0.40));
}`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
{
  roughnessFactor = clamp(roughnessFactor * (1.0 - miniEdgeChip * ${isMetal ? '0.36' : '0.14'}), 0.16, 1.0);
  roughnessFactor = mix(roughnessFactor, 0.92, clamp(miniBootGrime * 0.8, 0.0, 0.65));
}`
      )
      .replace(
        '#include <dithering_fragment>',
        `{
  vec3 miniVD = normalize(vMiniViewPos);
  float rimDot = 1.0 - clamp(abs(dot(normalize(vNormal), miniVD)), 0.0, 1.0);
  float miniRim = pow(rimDot, 2.6) * ${opts.rimStrength.toFixed(3)};
  gl_FragColor.rgb += mix(vec3(0.36, 0.70, 0.94), vec3(1.00, 0.80, 0.44), clamp(vMiniWorldNormal.y * 0.5 + 0.5, 0.0, 1.0)) * miniRim;
}
#include <dithering_fragment>`
      );
  };
  return mat;
}

function evaluateTorsoContour(y: number, theta: number): {
  rx: number;
  rz: number;
  cz: number;
  drx: number;
  drz: number;
  ao: number;
} {
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  const frontMask = Math.max(0, sinT);
  const backMask = Math.max(0, -sinT);
  const sideMask = Math.abs(cosT);

  const cz =
    Math.sin(((y - 0.84) / 0.56) * Math.PI) * 0.012 -
    Math.exp(-Math.pow((y - 1.0) / 0.085, 2)) * 0.014 +
    Math.exp(-Math.pow((y - 1.24) / 0.09, 2)) * 0.012;

  let rx = 0.11;
  let rz = 0.085;
  if (y < 0.92) {
    const u = THREE.MathUtils.clamp((y - 0.80) / 0.12, 0, 1);
    rx = THREE.MathUtils.lerp(0.118, 0.128, Math.sin(u * Math.PI * 0.72));
    rz = THREE.MathUtils.lerp(0.082, 0.094, Math.sin(u * Math.PI * 0.75));
  } else if (y < 1.06) {
    const u = (y - 0.92) / 0.14;
    const pinch = Math.sin(u * Math.PI);
    rx = THREE.MathUtils.lerp(0.126, 0.124, u) - pinch * 0.024;
    rz = THREE.MathUtils.lerp(0.092, 0.090, u) - pinch * 0.014;
  } else if (y < 1.32) {
    const u = (y - 1.06) / 0.26;
    rx = THREE.MathUtils.lerp(0.114, 0.168, Math.pow(u, 0.78));
    rz = THREE.MathUtils.lerp(0.086, 0.096, Math.sin(u * Math.PI * 0.75));
    if (u > 0.82) {
      const topT = (u - 0.82) / 0.18;
      rx = THREE.MathUtils.lerp(rx, 0.102, topT * topT);
      rz = THREE.MathUtils.lerp(rz, 0.066, topT * topT);
    }
  } else {
    const u = THREE.MathUtils.clamp((y - 1.32) / 0.12, 0, 1);
    const s = u * u * (3 - 2 * u);
    rx = THREE.MathUtils.lerp(0.102, 0.043, s);
    rz = THREE.MathUtils.lerp(0.066, 0.046, s);
  }

  let drx = 0;
  let drz = 0;
  let ao = 1.0;

  const gluteBand = Math.exp(-Math.pow((y - 0.845) / 0.055, 2));
  drz += gluteBand * backMask * (0.020 + 0.008 * Math.cos(2 * theta));

  const bustBand = Math.exp(-Math.pow((y - 1.195) / 0.048, 2));
  const twinPeak = Math.pow(Math.abs(Math.sin(theta * 2)), 1.35) * frontMask;
  const sternumValley = Math.pow(frontMask, 6) * bustBand;
  drz += bustBand * (frontMask * 0.016 + twinPeak * 0.022 - sternumValley * 0.007);
  ao -= sternumValley * 0.10;

  const backFurrow = Math.pow(backMask, 8) * Math.exp(-Math.pow((y - 1.08) / 0.18, 2));
  drz -= backFurrow * 0.008;
  ao -= backFurrow * 0.12;

  const clavBand = Math.exp(-Math.pow((y - 1.31) / 0.032, 2));
  drz += clavBand * frontMask * 0.007 * (0.5 + 0.5 * sideMask);

  const underBustAO = Math.exp(-Math.pow((y - 1.135) / 0.026, 2)) * frontMask;
  ao -= underBustAO * 0.10;

  return { rx, rz, cz, drx, drz, ao: THREE.MathUtils.clamp(ao, 0.72, 1.05) };
}

interface HeadShapeParams {
  jawWidth: number;      // 0.78 sharp aristocratic -> 1.05 broad squared veteran
  chinTaper: number;     // 0.82 pointed -> 1.05 squared
  cheekProminence: number;
  browProjection: number;
  craniumDepth: number;  // occipital front-back ratio
  occiputBack: number;
}

const HEAD_SHAPE_PRESETS: Record<EscherHeadVariantId, HeadShapeParams> = {
  queen_mohawk: {
    jawWidth: 0.84,
    chinTaper: 0.82,
    cheekProminence: 1.18,
    browProjection: 0.95,
    craniumDepth: 1.04,
    occiputBack: -0.018,
  },
  bionic_veteran: {
    jawWidth: 1.02,
    chinTaper: 1.02,
    cheekProminence: 0.98,
    browProjection: 1.18,
    craniumDepth: 1.02,
    occiputBack: -0.015,
  },
  chem_rebreather: {
    jawWidth: 0.88,
    chinTaper: 0.86,
    cheekProminence: 1.05,
    browProjection: 1.15,
    craniumDepth: 1.06,
    occiputBack: -0.020,
  },
  death_maiden: {
    jawWidth: 0.80,
    chinTaper: 0.78,
    cheekProminence: 1.28,
    browProjection: 1.08,
    craniumDepth: 1.06,
    occiputBack: -0.020,
  },
  visor_helm: {
    jawWidth: 0.94,
    chinTaper: 0.92,
    cheekProminence: 0.95,
    browProjection: 1.0,
    craniumDepth: 1.0,
    occiputBack: -0.016,
  },
  goggled_diadem: {
    jawWidth: 0.92,
    chinTaper: 0.90,
    cheekProminence: 1.12,
    browProjection: 1.06,
    craniumDepth: 1.04,
    occiputBack: -0.018,
  },
};

/**
 * Builds a genuine planar human cranium & face sculpture (NOT an oval egg!):
 * - Real occipital rear-skull projection behind the ears
 * - Flattened temporal walls & distinct zygomatic cheekbones
 * - Deeply recessed orbital eye sockets under a sharp brow ridge
 * - Protruding aquiline nose bridge + sculpted nostrils & tip
 * - Hollowed cheeks tapering cleanly to an angular mandible corner & chiseled chin shelf
 * - Sculpted upper/lower lip planes & under-chin throat recess
 */
function buildPlanarAnatomicalHead(
  wHead: THREE.Vector3,
  shape: HeadShapeParams,
  buckets: {
    faceParts: THREE.BufferGeometry[];
    skinParts: THREE.BufferGeometry[];
    trimParts: THREE.BufferGeometry[];
  }
): void {
  // 20 tightly-spaced vertical rings concentrated around chin/lips/nose/eyes/brow for sharp facial planes
  const headYLocal = [
    -0.096, // submental under-chin shelf
    -0.088, // chin point
    -0.076, // lower chin / labiomental fold
    -0.062, // lower lip shelf
    -0.050, // mouth parting line
    -0.039, // upper lip / philtrum
    -0.026, // under-nose / mandible angle
    -0.013, // nose tip & cheekbones
    0.000,  // mid-nose / high zygomatic arch
    0.012,  // lower orbital rim
    0.022,  // eye center (deep recessed socket)
    0.033,  // upper eyelid crease
    0.045,  // sharp brow ridge
    0.058,  // lower forehead
    0.074,  // mid forehead / frontal bossing
    0.092,  // upper forehead / occipital peak
    0.109,  // parietal dome
    0.123,  // crown
    0.132,  // apex
  ];

  const headRings: LoftRing[] = headYLocal.map((ly) => {
    // Exact UV-V alignment with faceTextures.ts (eyes at ly=0.022 -> v=0.502, mouth at -0.049 -> v=0.23)
    const v = THREE.MathUtils.clamp(0.5 + (ly - 0.022) / 0.258, 0.02, 0.98);
    const u = THREE.MathUtils.clamp((ly + 0.096) / 0.228, 0, 1);

    // Real skull centerline shifts BACKWARD in the upper cranium (occiput) and FORWARD at the jaw/face!
    const occiputShift =
      Math.exp(-Math.pow((ly - 0.055) / 0.065, 2)) * shape.occiputBack +
      Math.exp(-Math.pow((ly + 0.045) / 0.045, 2)) * 0.008;

    // Base transverse width (rx) and sagittal depth (rz) — realistic 1.26 front-back skull proportion
    let rx = 0.074;
    let rz = 0.096 * shape.craniumDepth;
    if (ly < -0.058) {
      // Narrow chiseled chin & under-chin shelf (NOT a round bottom!)
      const t = THREE.MathUtils.clamp((ly + 0.096) / 0.038, 0, 1);
      rx = THREE.MathUtils.lerp(0.020 * shape.chinTaper, 0.046 * shape.jawWidth, Math.pow(t, 0.72));
      rz = THREE.MathUtils.lerp(0.036, 0.072, Math.pow(t, 0.62));
    } else if (ly < 0.006) {
      // Mandible jaw widening to zygomatic arch
      const t = (ly + 0.058) / 0.064;
      rx = THREE.MathUtils.lerp(0.046 * shape.jawWidth, 0.074, t);
      rz = THREE.MathUtils.lerp(0.072, 0.088, t);
    } else if (ly < 0.085) {
      // Narrower temporal walls + full cranial depth
      const t = (ly - 0.006) / 0.079;
      rx = THREE.MathUtils.lerp(0.074, 0.078, Math.sin(t * Math.PI * 0.75));
      rz = THREE.MathUtils.lerp(0.088, 0.102 * shape.craniumDepth, Math.sin(t * Math.PI * 0.72));
    } else {
      // Cranial vault dome closing cleanly
      const t = THREE.MathUtils.clamp((ly - 0.085) / 0.047, 0, 1);
      const dome = Math.sqrt(Math.max(0.02, 1 - t * t));
      rx = 0.076 * dome;
      rz = 0.100 * shape.craniumDepth * dome;
    }

    const neckBlend = u < 0.14 ? (1 - u / 0.14) * 0.34 : 0;
    const w = makeWeights([['head', 1 - neckBlend], ['neck', neckBlend]]);

    return {
      cx: wHead.x,
      cy: wHead.y + ly,
      cz: wHead.z + occiputShift,
      rx,
      rz,
      v,
      weight: w,
      profileFn: (theta) => {
        const sinT = Math.sin(theta); // +1 dead front (+Z), -1 dead back (-Z)
        const cosT = Math.cos(theta); // ±1 temples/ears (±X)
        const front = Math.max(0, sinT);
        const back = Math.max(0, -sinT);
        const absCos = Math.abs(cosT);

        let drx = 0;
        let drz = 0;
        let ao = 1.0;

        // 1. Planar facial mask flattening (prevents barrel/egg front face!)
        if (front > 0.35 && ly > -0.075 && ly < 0.075) {
          const faceFlat = Math.pow(front, 2.2) * (1 - Math.pow(front, 12));
          drz -= faceFlat * 0.006;
        }

        // 2. Flattened temporal walls above cheekbones
        const templeBand = Math.exp(-Math.pow((ly - 0.036) / 0.032, 2));
        drx -= templeBand * Math.pow(absCos, 4) * 0.008;

        // 3. Pronounced occipital back-of-skull curve + nape hollow below it
        const occipPeak = Math.exp(-Math.pow((ly - 0.042) / 0.045, 2));
        drz += occipPeak * Math.pow(back, 2.5) * 0.016;
        const napeHollow = Math.exp(-Math.pow((ly + 0.045) / 0.036, 2));
        drz -= napeHollow * Math.pow(back, 2.2) * 0.024;

        // 4. Angular mandible jaw corner (gonion) & sub-malar hollow cheek
        const jawCornerBand = Math.exp(-Math.pow((ly + 0.048) / 0.020, 2));
        const jawCornerAngle = Math.exp(-Math.pow((absCos - 0.78) / 0.16, 2)) * (sinT > -0.35 ? 1 : 0);
        drx += jawCornerBand * jawCornerAngle * 0.010 * shape.jawWidth;

        const cheekHollowBand = Math.exp(-Math.pow((ly + 0.032) / 0.020, 2));
        const cheekHollowAngle = Math.exp(-Math.pow((absCos - 0.56) / 0.18, 2)) * front;
        drx -= cheekHollowBand * cheekHollowAngle * 0.008;
        drz -= cheekHollowBand * cheekHollowAngle * 0.006;
        ao -= cheekHollowBand * cheekHollowAngle * 0.09;

        // 5. High angular zygomatic cheekbones (45° front-side plane break!)
        const cheekBand = Math.exp(-Math.pow((ly + 0.004) / 0.018, 2));
        const cheekAngle = Math.exp(-Math.pow((absCos - 0.64) / 0.16, 2)) * Math.max(0, sinT + 0.15);
        drx += cheekBand * cheekAngle * 0.011 * shape.cheekProminence;
        drz += cheekBand * cheekAngle * 0.009 * shape.cheekProminence;

        // 6. Sharp brow ridge + deep recessed orbital eye sockets
        const browBand = Math.exp(-Math.pow((ly - 0.044) / 0.011, 2));
        drz += browBand * Math.pow(front, 2.2) * 0.013 * shape.browProjection;

        const eyeBand = Math.exp(-Math.pow((ly - 0.022) / 0.013, 2));
        const eyeSockets = Math.exp(-Math.pow((absCos - 0.34) / 0.15, 2)) * front;
        drz -= eyeBand * eyeSockets * 0.016;
        ao -= eyeBand * eyeSockets * 0.18;

        // 7. Crisp aquiline nose bridge + protruding tip + slight nostril flare
        const noseBridge = Math.exp(-Math.pow((ly - 0.010) / 0.026, 2)) * Math.pow(front, 24);
        const noseTip = Math.exp(-Math.pow((ly + 0.012) / 0.011, 2)) * Math.pow(front, 18);
        drz += noseBridge * 0.017 + noseTip * 0.024;
        const underNoseShadow = Math.exp(-Math.pow((ly + 0.026) / 0.007, 2)) * Math.pow(front, 12);
        ao -= underNoseShadow * 0.15;

        // 8. Sculpted upper/lower lip shelves + mentolabial hollow + chiseled chin point
        const upperLip = Math.exp(-Math.pow((ly + 0.039) / 0.007, 2)) * Math.pow(front, 9);
        const mouthPart = Math.exp(-Math.pow((ly + 0.050) / 0.005, 2)) * Math.pow(front, 8);
        const lowerLip = Math.exp(-Math.pow((ly + 0.059) / 0.007, 2)) * Math.pow(front, 9);
        const chinCrease = Math.exp(-Math.pow((ly + 0.070) / 0.008, 2)) * Math.pow(front, 6);
        const chinTip = Math.exp(-Math.pow((ly + 0.084) / 0.012, 2)) * Math.pow(front, 4);
        drz += upperLip * 0.010 - mouthPart * 0.005 + lowerLip * 0.009 - chinCrease * 0.006 + chinTip * 0.018;
        ao -= mouthPart * 0.14 + chinCrease * 0.10;

        // 9. Strong under-jaw shadow separating chin sharply from neck
        if (ly < -0.078) ao *= 0.78;

        return { drx, drz, ao: THREE.MathUtils.clamp(ao, 0.65, 1.04) };
      },
    };
  });

  buckets.faceParts.push(buildWeightedLoft(headRings, 36, { capBottom: true, capTop: true }));

  // Sculpted ears + brass Escher ear-cuffs cleanly positioned behind jaw plane
  const headW = makeWeights([['head', 1]]);
  for (const side of [-1, 1]) {
    const earMat = new THREE.Matrix4().compose(
      new THREE.Vector3(wHead.x + side * 0.075, wHead.y + 0.002, wHead.z - 0.012),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.08, side * 0.34, side * -0.14)),
      new THREE.Vector3(0.42, 1.08, 0.72)
    );
    buckets.skinParts.push(skinStaticPart(new THREE.SphereGeometry(0.022, 10, 8), earMat, headW));

    const cuffMat = new THREE.Matrix4().compose(
      new THREE.Vector3(wHead.x + side * 0.081, wHead.y - 0.024, wHead.z - 0.008),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, side * 0.48, 0)),
      new THREE.Vector3(1, 1, 1)
    );
    buckets.trimParts.push(skinStaticPart(new THREE.TorusGeometry(0.013, 0.0032, 6, 14), cuffMat, headW));
  }
}

/**
 * Adds the hair, masks, goggles, bionic optic, visor helm, or diadem for the selected head variant.
 */
function applyHeadVariantAccessories(
  variant: EscherHeadVariantId,
  wHead: THREE.Vector3,
  buckets: {
    armorParts: THREE.BufferGeometry[];
    leatherParts: THREE.BufferGeometry[];
    trimParts: THREE.BufferGeometry[];
    hairParts: THREE.BufferGeometry[];
    chemParts: THREE.BufferGeometry[];
    boneParts: THREE.BufferGeometry[];
  }
): void {
  const headW = makeWeights([['head', 1]]);
  const braidW = makeWeights([['head', 0.68], ['neck', 0.32]]);
  const hoseChestW = makeWeights([['chest', 0.75], ['neck', 0.25]]);

  const addUndercutCap = (yOff = 0.044, scaleZ = 1.12) => {
    const scalpM = new THREE.Matrix4().compose(
      new THREE.Vector3(wHead.x, wHead.y + yOff, wHead.z - 0.018),
      new THREE.Quaternion(),
      new THREE.Vector3(0.95, 0.96, scaleZ)
    );
    buckets.leatherParts.push(
      skinStaticPart(
        new THREE.SphereGeometry(0.084, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
        scalpM,
        headW
      )
    );
  };

  if (variant === 'queen_mohawk') {
    addUndercutCap();
    // 9 layered sweeping punk mohawk plumes
    for (let i = 0; i < 9; i++) {
      const frac = i / 8;
      const zRoot = wHead.z + 0.072 - frac * 0.178;
      const yRoot = wHead.y + 0.106 - Math.pow(frac - 0.25, 2) * 0.075;
      const h = 0.255 - Math.abs(frac - 0.26) * 0.135;
      const sweepZ = -0.078 - frac * 0.092;
      const swayX = Math.sin(frac * 3.1) * 0.018;
      const p0 = new THREE.Vector3(wHead.x, yRoot, zRoot);
      const p1 = new THREE.Vector3(wHead.x + swayX * 0.5, yRoot + h * 0.56, zRoot + sweepZ * 0.45);
      const p2 = new THREE.Vector3(wHead.x + swayX, yRoot + h, zRoot + sweepZ);
      const rootC: [number, number, number] = [0.24, 0.05, 0.14];
      const tipC: [number, number, number] =
        i % 3 === 0 ? [0.99, 0.44, 0.26] : [0.96, 0.22, 0.42];
      buckets.hairParts.push(
        buildTaperedPlumeGeo([p0, p1, p2], 0.025 - frac * 0.005, 0.018, 12, 8, headW, rootC, tipC, 0.20)
      );
    }
    // Swept framing temple locks
    for (const side of [-1, 1]) {
      buckets.hairParts.push(
        buildTaperedPlumeGeo(
          [
            new THREE.Vector3(wHead.x + side * 0.062, wHead.y + 0.066, wHead.z + 0.024),
            new THREE.Vector3(wHead.x + side * 0.088, wHead.y + 0.012, wHead.z + 0.040),
            new THREE.Vector3(wHead.x + side * 0.076, wHead.y - 0.056, wHead.z + 0.032),
          ],
          0.013,
          0.010,
          10,
          7,
          headW,
          [0.28, 0.06, 0.16],
          [0.98, 0.30, 0.48]
        )
      );
    }
    // Braided nape tail + brass cuffs
    const braidPts = [
      new THREE.Vector3(wHead.x, wHead.y + 0.038, wHead.z - 0.104),
      new THREE.Vector3(wHead.x + 0.018, wHead.y - 0.028, wHead.z - 0.172),
      new THREE.Vector3(wHead.x + 0.038, wHead.y - 0.15, wHead.z - 0.195),
      new THREE.Vector3(wHead.x + 0.018, wHead.y - 0.25, wHead.z - 0.165),
    ];
    buckets.hairParts.push(
      buildTaperedPlumeGeo(braidPts, 0.028, 0.024, 14, 9, braidW, [0.30, 0.07, 0.16], [0.99, 0.72, 0.18])
    );
    [0.28, 0.56].forEach((bt) => {
      const bc = new THREE.CatmullRomCurve3(braidPts);
      const pt = bc.getPoint(bt);
      const tan = bc.getTangent(bt).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan);
      buckets.trimParts.push(
        skinStaticPart(
          new THREE.TorusGeometry(0.024, 0.0048, 6, 14),
          new THREE.Matrix4().compose(pt, q, new THREE.Vector3(1, 1, 1)),
          braidW
        )
      );
    });
    return;
  }

  if (variant === 'bionic_veteran') {
    addUndercutCap();
    // Heavy monocular augmetic bionic eye housing on left eye (+X) + brass bezel + crimson lens + cranial temple cable
    const eyeX = wHead.x + 0.030;
    const eyeY = wHead.y + 0.022;
    const eyeZ = wHead.z + 0.088;
    const housingM = new THREE.Matrix4().compose(
      new THREE.Vector3(eyeX, eyeY, eyeZ),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)),
      new THREE.Vector3(1, 1, 1)
    );
    buckets.armorParts.push(
      skinStaticPart(new THREE.CylinderGeometry(0.024, 0.028, 0.032, 16), housingM, headW)
    );
    buckets.trimParts.push(
      skinStaticPart(
        new THREE.TorusGeometry(0.024, 0.005, 8, 16),
        new THREE.Matrix4().makeTranslation(eyeX, eyeY, eyeZ + 0.015),
        headW
      )
    );
    buckets.chemParts.push(
      skinStaticPart(
        new THREE.SphereGeometry(0.017, 12, 10),
        new THREE.Matrix4().makeTranslation(eyeX, eyeY, eyeZ + 0.018),
        headW,
        [1.0, 0.25, 0.15]
      )
    );
    // Side temple augmetic mounting plate & copper cable wrapping behind ear
    buckets.armorParts.push(
      skinStaticPart(
        makeBevelPlate(0.022, 0.042, 0.048, 0.004),
        new THREE.Matrix4().makeTranslation(wHead.x + 0.072, wHead.y + 0.026, wHead.z + 0.022),
        headW
      )
    );
    buckets.trimParts.push(
      buildRibbedHoseGeo(
        [
          new THREE.Vector3(eyeX + 0.022, eyeY, eyeZ - 0.004),
          new THREE.Vector3(wHead.x + 0.078, eyeY + 0.008, wHead.z + 0.036),
          new THREE.Vector3(wHead.x + 0.078, wHead.y + 0.018, wHead.z - 0.032),
          new THREE.Vector3(wHead.x + 0.048, wHead.y - 0.028, wHead.z - 0.078),
        ],
        0.0065,
        headW,
        headW,
        12
      )
    );

    // High-tied spiked battle ponytail + brass clasp crown + swept bangs
    buckets.trimParts.push(
      skinStaticPart(
        new THREE.TorusGeometry(0.032, 0.008, 8, 16),
        new THREE.Matrix4().compose(
          new THREE.Vector3(wHead.x, wHead.y + 0.118, wHead.z - 0.075),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0.65, 0, 0)),
          new THREE.Vector3(1, 1, 1)
        ),
        headW
      )
    );
    for (let s = -2; s <= 2; s++) {
      const fanX = s * 0.038;
      buckets.hairParts.push(
        buildTaperedPlumeGeo(
          [
            new THREE.Vector3(wHead.x, wHead.y + 0.122, wHead.z - 0.078),
            new THREE.Vector3(wHead.x + fanX * 0.6, wHead.y + 0.165, wHead.z - 0.165),
            new THREE.Vector3(wHead.x + fanX, wHead.y + 0.025 - Math.abs(s) * 0.02, wHead.z - 0.235),
            new THREE.Vector3(wHead.x + fanX * 1.15, wHead.y - 0.145, wHead.z - 0.195),
          ],
          0.024,
          0.016,
          14,
          8,
          braidW,
          [0.14, 0.08, 0.26],
          [0.18, 0.85, 0.94]
        )
      );
    }
    // Diagonal swept forehead bangs
    for (let b = -1; b <= 2; b++) {
      buckets.hairParts.push(
        buildTaperedPlumeGeo(
          [
            new THREE.Vector3(wHead.x - 0.042 + b * 0.018, wHead.y + 0.095, wHead.z + 0.056),
            new THREE.Vector3(wHead.x - 0.068 + b * 0.014, wHead.y + 0.055, wHead.z + 0.078),
            new THREE.Vector3(wHead.x - 0.078 + b * 0.008, wHead.y + 0.005, wHead.z + 0.068),
          ],
          0.014,
          0.009,
          8,
          7,
          headW,
          [0.16, 0.08, 0.28],
          [0.24, 0.88, 0.96]
        )
      );
    }
    return;
  }

  if (variant === 'chem_rebreather') {
    addUndercutCap();
    // Dual-filter Underhive chem-respirator half-mask covering nose bridge, mouth, and chin
    const snoutM = new THREE.Matrix4().compose(
      new THREE.Vector3(wHead.x, wHead.y - 0.040, wHead.z + 0.082),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.24, 0, 0)),
      new THREE.Vector3(1.0, 0.92, 0.95)
    );
    buckets.armorParts.push(
      skinStaticPart(makeBevelPlate(0.074, 0.064, 0.058, 0.012), snoutM, headW)
    );
    // Front slatted grille plate
    buckets.trimParts.push(
      skinStaticPart(
        makeBevelPlate(0.044, 0.036, 0.012, 0.003),
        new THREE.Matrix4().makeTranslation(wHead.x, wHead.y - 0.044, wHead.z + 0.112),
        headW
      )
    );
    // Twin circular filter drums on cheeks + ribbed collar feed hoses
    for (const side of [-1, 1]) {
      const fPos = new THREE.Vector3(wHead.x + side * 0.048, wHead.y - 0.046, wHead.z + 0.074);
      const qDrum = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, side * -0.58));
      buckets.armorParts.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.024, 0.026, 0.028, 14),
          new THREE.Matrix4().compose(fPos, qDrum, new THREE.Vector3(1, 1, 1)),
          headW
        )
      );
      buckets.trimParts.push(
        skinStaticPart(
          new THREE.TorusGeometry(0.024, 0.0045, 6, 14),
          new THREE.Matrix4().compose(
            fPos.clone().add(new THREE.Vector3(side * 0.010, -0.004, 0.012)),
            new THREE.Quaternion().setFromEuler(new THREE.Euler(0, side * 0.58, 0)),
            new THREE.Vector3(1, 1, 1)
          ),
          headW
        )
      );
      // Curved ribbed respirator hose looping neatly down into gorget collar
      buckets.leatherParts.push(
        buildRibbedHoseGeo(
          [
            fPos.clone().add(new THREE.Vector3(side * 0.008, -0.014, -0.004)),
            new THREE.Vector3(wHead.x + side * 0.074, wHead.y - 0.095, wHead.z + 0.042),
            new THREE.Vector3(wHead.x + side * 0.068, wHead.y - 0.145, wHead.z + 0.028),
          ],
          0.009,
          headW,
          hoseChestW,
          12
        )
      );
    }

    // Bulky twin-lens tactical photo-goggles pushed onto forehead + leather strap
    buckets.leatherParts.push(
      skinStaticPart(
        new THREE.TorusGeometry(0.088, 0.010, 6, 22),
        new THREE.Matrix4().compose(
          new THREE.Vector3(wHead.x, wHead.y + 0.068, wHead.z - 0.012),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.14, 0, 0)),
          new THREE.Vector3(0.95, 1.15, 1.0)
        ),
        headW
      )
    );
    for (const side of [-1, 1]) {
      const gx = wHead.x + side * 0.032;
      const gy = wHead.y + 0.072;
      const gz = wHead.z + 0.086;
      const qGog = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.25, 0, side * -0.18));
      buckets.trimParts.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.023, 0.025, 0.026, 14),
          new THREE.Matrix4().compose(new THREE.Vector3(gx, gy, gz), qGog, new THREE.Vector3(1, 1, 1)),
          headW
        )
      );
      buckets.chemParts.push(
        skinStaticPart(
          new THREE.SphereGeometry(0.018, 12, 8),
          new THREE.Matrix4().makeTranslation(gx, gy + 0.004, gz + 0.010),
          headW,
          [0.98, 0.78, 0.14]
        )
      );
    }
    // Swept side-shave punk crest streaming back behind goggles
    for (let i = 0; i < 6; i++) {
      const frac = i / 5;
      buckets.hairParts.push(
        buildTaperedPlumeGeo(
          [
            new THREE.Vector3(wHead.x - 0.012 + frac * 0.032, wHead.y + 0.105, wHead.z + 0.025 - frac * 0.09),
            new THREE.Vector3(wHead.x + 0.045 + frac * 0.02, wHead.y + 0.135 - frac * 0.02, wHead.z - 0.085 - frac * 0.04),
            new THREE.Vector3(wHead.x + 0.078, wHead.y + 0.035 - frac * 0.03, wHead.z - 0.155 - frac * 0.03),
          ],
          0.022,
          0.014,
          12,
          8,
          headW,
          [0.14, 0.22, 0.08],
          [0.64, 0.94, 0.18]
        )
      );
    }
    return;
  }

  if (variant === 'death_maiden') {
    addUndercutCap();
    // Sculpted Bone-White Death-Maiden Anatomical Half-Skull Jaw Mask!
    const skullRings: LoftRing[] = [
      { cx: wHead.x, cy: wHead.y - 0.088, cz: wHead.z + 0.018, rx: 0.038, rz: 0.074, v: 0, weight: headW },
      { cx: wHead.x, cy: wHead.y - 0.056, cz: wHead.z + 0.018, rx: 0.058, rz: 0.086, v: 0.35, weight: headW },
      { cx: wHead.x, cy: wHead.y - 0.024, cz: wHead.z + 0.015, rx: 0.074, rz: 0.092, v: 0.72, weight: headW },
      { cx: wHead.x, cy: wHead.y + 0.004, cz: wHead.z + 0.010, rx: 0.078, rz: 0.090, v: 1.0, weight: headW },
    ];
    buckets.boneParts.push(
      buildThickCurvedPanel(skullRings, 18, 0.010, Math.PI * 0.08, Math.PI * 0.84, [0.95, 0.91, 0.82])
    );
    // Dark carved teeth slits across front jaw mask
    [-0.024, -0.008, 0.008, 0.024].forEach((tx) => {
      buckets.leatherParts.push(
        skinStaticPart(
          new THREE.BoxGeometry(0.0055, 0.028, 0.010),
          new THREE.Matrix4().makeTranslation(wHead.x + tx, wHead.y - 0.056, wHead.z + 0.104),
          headW
        )
      );
    });
    // Spiked brass brow crown/tiara
    for (let k = -2; k <= 2; k++) {
      const ang = k * 0.32;
      const sx = wHead.x + Math.sin(ang) * 0.078;
      const sz = wHead.z + Math.cos(ang) * 0.088;
      const spM = new THREE.Matrix4().compose(
        new THREE.Vector3(sx, wHead.y + 0.082 + (2 - Math.abs(k)) * 0.012, sz),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0.22, ang, -ang * 0.4)),
        new THREE.Vector3(1, 1, 1)
      );
      buckets.trimParts.push(
        skinStaticPart(new THREE.ConeGeometry(0.009, 0.054 - Math.abs(k) * 0.008, 6), spM, headW)
      );
    }
    // Twin dramatic thick sweeping Escher braids with brass hair-cuffs
    for (const side of [-1, 1]) {
      const bPts = [
        new THREE.Vector3(wHead.x + side * 0.055, wHead.y + 0.068, wHead.z - 0.062),
        new THREE.Vector3(wHead.x + side * 0.108, wHead.y + 0.015, wHead.z - 0.145),
        new THREE.Vector3(wHead.x + side * 0.128, wHead.y - 0.115, wHead.z - 0.172),
        new THREE.Vector3(wHead.x + side * 0.092, wHead.y - 0.255, wHead.z - 0.142),
      ];
      buckets.hairParts.push(
        buildTaperedPlumeGeo(bPts, 0.029, 0.025, 16, 9, braidW, [0.16, 0.04, 0.22], [0.88, 0.22, 0.86])
      );
      [0.32, 0.64].forEach((bt) => {
        const bc = new THREE.CatmullRomCurve3(bPts);
        const pt = bc.getPoint(bt);
        const tan = bc.getTangent(bt).normalize();
        buckets.trimParts.push(
          skinStaticPart(
            new THREE.TorusGeometry(0.024, 0.0048, 6, 14),
            new THREE.Matrix4().compose(
              pt,
              new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan),
              new THREE.Vector3(1, 1, 1)
            ),
            braidW
          )
        );
      });
    }
    return;
  }

  if (variant === 'visor_helm') {
    // Sleek Open-Chin Tactical Combat Helmet + Glowing Wraparound Ballistic Visor + Comms Aerial + Rear Plume!
    const helmDomeM = new THREE.Matrix4().compose(
      new THREE.Vector3(wHead.x, wHead.y + 0.036, wHead.z - 0.012),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.08, 0, 0)),
      new THREE.Vector3(1.06, 1.02, 1.24)
    );
    buckets.armorParts.push(
      skinStaticPart(
        new THREE.SphereGeometry(0.096, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
        helmDomeM,
        headW
      )
    );
    // Angular cheek guards framing the sculpted open chin
    for (const side of [-1, 1]) {
      const ckM = new THREE.Matrix4().compose(
        new THREE.Vector3(wHead.x + side * 0.078, wHead.y - 0.028, wHead.z + 0.016),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0.18, side * 0.32, side * -0.18)),
        new THREE.Vector3(1, 1, 1)
      );
      buckets.armorParts.push(skinStaticPart(makeBevelPlate(0.024, 0.072, 0.078, 0.005), ckM, headW));
    }
    // Central armored dorsal crest ridge
    buckets.trimParts.push(
      skinStaticPart(
        makeBevelPlate(0.022, 0.034, 0.175, 0.004),
        new THREE.Matrix4().compose(
          new THREE.Vector3(wHead.x, wHead.y + 0.132, wHead.z - 0.015),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.12, 0, 0)),
          new THREE.Vector3(1, 1, 1)
        ),
        headW
      )
    );
    // Glowing wraparound tactical ballistic visor spanning eyes/brow
    const visorRings: LoftRing[] = [
      { cx: wHead.x, cy: wHead.y + 0.002, cz: wHead.z + 0.012, rx: 0.082, rz: 0.096, v: 0, weight: headW },
      { cx: wHead.x, cy: wHead.y + 0.044, cz: wHead.z + 0.010, rx: 0.086, rz: 0.098, v: 1, weight: headW },
    ];
    buckets.chemParts.push(
      buildWeightedLoft(visorRings, 18, {
        thetaStart: Math.PI * 0.06,
        thetaLength: Math.PI * 0.88,
        baseColor: [0.16, 0.88, 0.98],
      })
    );
    // Left-side comms pod + tall tactical whip antenna
    buckets.trimParts.push(
      skinStaticPart(
        makeBevelPlate(0.022, 0.044, 0.038, 0.004),
        new THREE.Matrix4().makeTranslation(wHead.x + 0.094, wHead.y + 0.012, wHead.z - 0.016),
        headW
      )
    );
    buckets.trimParts.push(
      skinStaticPart(
        new THREE.CylinderGeometry(0.0025, 0.005, 0.19, 8),
        new THREE.Matrix4().compose(
          new THREE.Vector3(wHead.x + 0.098, wHead.y + 0.118, wHead.z - 0.022),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.14, 0, -0.06)),
          new THREE.Vector3(1, 1, 1)
        ),
        headW
      )
    );
    // Dramatic crimson rear helmet crest plume
    for (let i = 0; i < 4; i++) {
      const f = i / 3;
      buckets.hairParts.push(
        buildTaperedPlumeGeo(
          [
            new THREE.Vector3(wHead.x, wHead.y + 0.138 - f * 0.018, wHead.z - 0.055 - f * 0.03),
            new THREE.Vector3(wHead.x, wHead.y + 0.205 - f * 0.02, wHead.z - 0.145 - f * 0.02),
            new THREE.Vector3(wHead.x, wHead.y + 0.085 - f * 0.04, wHead.z - 0.235),
          ],
          0.024,
          0.012,
          12,
          8,
          braidW,
          [0.36, 0.04, 0.12],
          [0.98, 0.22, 0.32]
        )
      );
    }
    return;
  }

  // 'goggled_diadem': Low-slung tactical eye-goggles OVER the eyes + Ornate Brass Combat Diadem + Wild Flowing Locks
  addUndercutCap();
  buckets.leatherParts.push(
    skinStaticPart(
      new THREE.TorusGeometry(0.084, 0.009, 6, 22),
      new THREE.Matrix4().compose(
        new THREE.Vector3(wHead.x, wHead.y + 0.022, wHead.z - 0.012),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)),
        new THREE.Vector3(0.96, 1.16, 1.0)
      ),
      headW
    )
  );
  for (const side of [-1, 1]) {
    const gx = wHead.x + side * 0.030;
    const gy = wHead.y + 0.022;
    const gz = wHead.z + 0.088;
    const qGog = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, side * -0.15));
    buckets.trimParts.push(
      skinStaticPart(
        new THREE.CylinderGeometry(0.023, 0.025, 0.024, 14),
        new THREE.Matrix4().compose(new THREE.Vector3(gx, gy, gz), qGog, new THREE.Vector3(1, 1, 1)),
        headW
      )
    );
    buckets.chemParts.push(
      skinStaticPart(
        new THREE.SphereGeometry(0.018, 12, 8),
        new THREE.Matrix4().makeTranslation(gx, gy, gz + 0.010),
        headW,
        [1.0, 0.68, 0.12]
      )
    );
  }
  // Ornate fanned brass combat diadem across forehead
  for (let k = -3; k <= 3; k++) {
    const ang = k * 0.26;
    const len = 0.068 - Math.abs(k) * 0.011;
    const dM = new THREE.Matrix4().compose(
      new THREE.Vector3(
        wHead.x + Math.sin(ang) * 0.076,
        wHead.y + 0.078 + len * 0.35,
        wHead.z + Math.cos(ang) * 0.086
      ),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.18, ang, -ang * 0.45)),
      new THREE.Vector3(0.75, 1.0, 0.35)
    );
    buckets.trimParts.push(skinStaticPart(new THREE.ConeGeometry(0.012, len, 6), dM, headW));
  }
  // Wild layered flame-orange & magenta sweeping warrior mane
  for (let i = 0; i < 8; i++) {
    const frac = i / 7;
    const sideAng = (frac - 0.5) * 1.45;
    buckets.hairParts.push(
      buildTaperedPlumeGeo(
        [
          new THREE.Vector3(wHead.x + Math.sin(sideAng) * 0.055, wHead.y + 0.095, wHead.z - 0.015),
          new THREE.Vector3(wHead.x + Math.sin(sideAng) * 0.115, wHead.y + 0.085, wHead.z - 0.115),
          new THREE.Vector3(wHead.x + Math.sin(sideAng) * 0.125, wHead.y - 0.065, wHead.z - 0.165),
          new THREE.Vector3(wHead.x + Math.sin(sideAng) * 0.095, wHead.y - 0.195, wHead.z - 0.135),
        ],
        0.024,
        0.015,
        12,
        8,
        braidW,
        [0.32, 0.06, 0.18],
        i % 2 === 0 ? [0.99, 0.52, 0.14] : [0.96, 0.22, 0.58]
      )
    );
  }
}

/**
 * Builds the Escher Gang Queen v2 continuous 19-bone SkinnedMesh prototype:
 * - Authentic official-style Necromunda Escher warrior silhouette (layered armored cuirass,
 *   gorget, heavy riveted belt, pleated battle-skirt & split coat-tails, beveled hip tassets,
 *   buckled gauntlets & tall armored combat boots — zero underwear look!)
 * - Optional modular equipment toggles (Chem-Synth Pack & hoses, Feathered Mantle, Belt Pouches/
 *   Grenades/Holster/Scabbard, Full Undersuit Carapace)
 * - True planar anatomical head sculptor with 6 swappable head-shape & accessory variants
 */
export function buildEscherResculpt(
  options: EscherResculptOptions | SectorBiomeId = {}
): EscherResculptRig {
  const opts: EscherResculptOptions =
    typeof options === 'string' ? { biomeId: options } : options;
  const biomeId: SectorBiomeId = opts.biomeId ?? 'promethium_refinery';
  const headVariant: EscherHeadVariantId = opts.headVariant ?? 'queen_mohawk';
  const eq: EscherEquipmentOptions = {
    ...DEFAULT_ESCHER_EQUIPMENT,
    ...(opts.equipment ?? {}),
  };

  const root = new THREE.Group();
  root.name = 'EscherGangQueenResculptV2';

  // --- 1. CREATE 19-BONE SKELETON ---
  const bones = {} as Record<EscherBoneName, THREE.Bone>;
  for (const name of BONE_ORDER) {
    const b = new THREE.Bone();
    b.name = name;
    bones[name] = b;
  }

  bones.pelvis.position.set(0, 0.87, 0);
  bones.spine.position.set(0, 0.14, 0);
  bones.chest.position.set(0, 0.21, 0);
  bones.neck.position.set(0, 0.14, 0.005);
  bones.head.position.set(0, 0.125, 0.008);

  bones.clavicleL.position.set(0.055, 0.095, -0.008);
  bones.upperArmL.position.set(0.118, -0.008, -0.004);
  bones.forearmL.position.set(0.048, -0.245, -0.006);
  bones.handL.position.set(0.032, -0.225, 0.012);

  bones.clavicleR.position.set(-0.055, 0.095, -0.008);
  bones.upperArmR.position.set(-0.118, -0.008, -0.004);
  bones.forearmR.position.set(-0.048, -0.245, -0.006);
  bones.handR.position.set(-0.032, -0.225, 0.012);

  bones.thighL.position.set(0.084, -0.035, 0);
  bones.shinL.position.set(0.014, -0.375, 0.008);
  bones.footL.position.set(0.008, -0.365, -0.012);

  bones.thighR.position.set(-0.084, -0.035, 0);
  bones.shinR.position.set(-0.014, -0.375, 0.008);
  bones.footR.position.set(-0.008, -0.365, -0.012);

  bones.pelvis.add(bones.spine, bones.thighL, bones.thighR);
  bones.spine.add(bones.chest);
  bones.chest.add(bones.neck, bones.clavicleL, bones.clavicleR);
  bones.neck.add(bones.head);

  bones.clavicleL.add(bones.upperArmL);
  bones.upperArmL.add(bones.forearmL);
  bones.forearmL.add(bones.handL);

  bones.clavicleR.add(bones.upperArmR);
  bones.upperArmR.add(bones.forearmR);
  bones.forearmR.add(bones.handR);

  bones.thighL.add(bones.shinL);
  bones.shinL.add(bones.footL);

  bones.thighR.add(bones.shinR);
  bones.shinR.add(bones.footR);

  root.add(bones.pelvis);
  root.updateMatrixWorld(true);

  const skeleton = new THREE.Skeleton(BONE_ORDER.map((n) => bones[n]));

  const jointWorld = (name: EscherBoneName): THREE.Vector3 => {
    const v = new THREE.Vector3();
    bones[name].getWorldPosition(v);
    return v;
  };

  const wShoulderL = jointWorld('upperArmL');
  const wElbowL = jointWorld('forearmL');
  const wWristL = jointWorld('handL');
  const wShoulderR = jointWorld('upperArmR');
  const wElbowR = jointWorld('forearmR');
  const wWristR = jointWorld('handR');
  const wHipL = jointWorld('thighL');
  const wKneeL = jointWorld('shinL');
  const wAnkleL = jointWorld('footL');
  const wHipR = jointWorld('thighR');
  const wKneeR = jointWorld('shinR');
  const wAnkleR = jointWorld('footR');
  const wHead = jointWorld('head');

  // --- 2. MATERIAL PALETTE (9 BATCHED PBR MATERIALS -> ZERO DRAW-CALL BLOAT!) ---
  const surf = getSurfaceTextureBank();
  const skinHex = 0xe2b496;
  const hairHex = 0xf43f5e;
  const accentHex = 0xfacc15;
  const scarLevel: 0 | 1 | 2 = headVariant === 'bionic_veteran' || headVariant === 'goggled_diadem' ? 1 : 0;
  const faceVariantIdx = ESCHER_HEAD_VARIANTS.findIndex((h) => h.id === headVariant);
  const faceTex = getPortraitFaceTexture('escher', skinHex, hairHex, accentHex, Math.max(0, faceVariantIdx), 'high', scarLevel);

  const faceMat = applyResculptPaintShader(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: faceTex,
      roughness: 0.56,
      metalness: 0.02,
    }),
    { zenStrength: 0.24, edgeStrength: 0.24, rimStrength: 0.22, biomeId, tag: 'face' }
  );

  const skinBodyMat = applyResculptPaintShader(
    new THREE.MeshStandardMaterial({
      color: skinHex,
      roughness: 0.54,
      metalness: 0.03,
    }),
    { zenStrength: 0.34, edgeStrength: 0.26, rimStrength: 0.24, biomeId, tag: 'skin' }
  );

  const armorMat = applyResculptPaintShader(
    new THREE.MeshStandardMaterial({
      color: 0x3b124a,
      map: surf.armorMap,
      normalMap: surf.armorNormal,
      normalScale: new THREE.Vector2(0.62, 0.62),
      roughnessMap: surf.armorRoughness,
      roughness: 0.31,
      metalness: 0.66,
    }),
    { zenStrength: 0.48, edgeStrength: 0.72, rimStrength: 0.36, isMetallicWear: true, biomeId, tag: 'armor' }
  );

  const leatherMat = applyResculptPaintShader(
    new THREE.MeshStandardMaterial({
      color: 0x261528,
      map: surf.leatherMap,
      normalMap: surf.leatherNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: surf.leatherRoughness,
      roughness: 0.54,
      metalness: 0.14,
    }),
    { zenStrength: 0.42, edgeStrength: 0.54, rimStrength: 0.28, biomeId, tag: 'leather' }
  );

  const clothMat = applyResculptPaintShader(
    new THREE.MeshStandardMaterial({
      color: 0xb91c8c,
      map: surf.fabricMap,
      normalMap: surf.fabricNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: surf.fabricRoughness,
      roughness: 0.82,
      metalness: 0.05,
    }),
    { zenStrength: 0.44, edgeStrength: 0.44, rimStrength: 0.32, biomeId, tag: 'cloth' }
  );

  const trimMat = applyResculptPaintShader(
    new THREE.MeshStandardMaterial({
      color: 0xdba238,
      map: surf.metalMap,
      normalMap: surf.metalNormal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: surf.metalRoughness,
      roughness: 0.26,
      metalness: 0.88,
    }),
    { zenStrength: 0.45, edgeStrength: 0.64, rimStrength: 0.38, isMetallicWear: true, biomeId, tag: 'trim' }
  );

  const hairPlumeMat = applyResculptPaintShader(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.58,
      metalness: 0.08,
    }),
    { zenStrength: 0.36, edgeStrength: 0.45, rimStrength: 0.36, biomeId, tag: 'hair' }
  );

  const boneMat = applyResculptPaintShader(
    new THREE.MeshStandardMaterial({
      color: 0xe7dec8,
      roughness: 0.62,
      metalness: 0.04,
    }),
    { zenStrength: 0.40, edgeStrength: 0.50, rimStrength: 0.26, biomeId, tag: 'bone' }
  );

  const chemGlowMat = new THREE.MeshStandardMaterial({
    color: 0xa3e635,
    emissive: 0x65a30d,
    emissiveIntensity: 0.92,
    roughness: 0.20,
    metalness: 0.14,
    vertexColors: true,
  });

  const faceParts: THREE.BufferGeometry[] = [];
  const skinParts: THREE.BufferGeometry[] = [];
  const armorParts: THREE.BufferGeometry[] = [];
  const leatherParts: THREE.BufferGeometry[] = [];
  const clothParts: THREE.BufferGeometry[] = [];
  const trimParts: THREE.BufferGeometry[] = [];
  const hairParts: THREE.BufferGeometry[] = [];
  const boneParts: THREE.BufferGeometry[] = [];
  const chemParts: THREE.BufferGeometry[] = [];

  // =========================================================================
  // 3A. CONTINUOUS SEAMLESS TORSO -> COLLAR -> NECK (RIBBED BODYSUIT + SKIN)
  // =========================================================================
  const buildTorsoSegment = (
    yList: number[],
    radialSegs: number,
    targetBucket: THREE.BufferGeometry[],
    scaleOffset = 0,
    ribbed = false
  ) => {
    const rings: LoftRing[] = yList.map((y, idx) => {
      let w: BoneWeightSpec;
      if (y < 0.91) {
        const t = THREE.MathUtils.clamp((y - 0.80) / 0.11, 0, 1);
        w = makeWeights([['pelvis', 1 - t * 0.25], ['spine', t * 0.25]]);
      } else if (y < 1.07) {
        const t = (y - 0.91) / 0.16;
        w = makeWeights([
          ['pelvis', (1 - t) * 0.65],
          ['spine', 0.35 + (1 - Math.abs(t - 0.5) * 2) * 0.35],
          ['chest', t * 0.5],
        ]);
      } else if (y < 1.29) {
        const t = (y - 1.07) / 0.22;
        w = makeWeights([['spine', (1 - t) * 0.35], ['chest', 0.65 + t * 0.35]]);
      } else if (y < 1.38) {
        const t = (y - 1.29) / 0.09;
        w = makeWeights([['chest', 1 - t * 0.78], ['neck', t * 0.78]]);
      } else {
        const t = THREE.MathUtils.clamp((y - 1.38) / 0.07, 0, 1);
        w = makeWeights([['neck', 1 - t * 0.62], ['head', t * 0.62]]);
      }

      const sample0 = evaluateTorsoContour(y, 0);
      const ribBump = ribbed ? Math.sin(idx * Math.PI) * 0.0025 : 0;
      return {
        cx: 0,
        cy: y,
        cz: sample0.cz,
        rx: sample0.rx + scaleOffset + ribBump,
        rz: sample0.rz + scaleOffset + ribBump,
        v: idx / Math.max(1, yList.length - 1),
        weight: w,
        profileFn: (theta) => {
          const c = evaluateTorsoContour(y, theta);
          return { drx: c.drx, drz: c.drz, ao: c.ao };
        },
      };
    });
    targetBucket.push(buildWeightedLoft(rings, radialSegs, { capBottom: yList[0] <= 0.81, capTop: false }));
  };

  if (eq.heavyCarapace) {
    // Full ribbed armored tactical undersuit from pelvis all the way up to armored gorget collar!
    buildTorsoSegment(
      [0.80, 0.84, 0.88, 0.92, 0.96, 1.00, 1.04, 1.08, 1.12, 1.16, 1.20, 1.24, 1.28, 1.32, 1.35],
      28,
      leatherParts,
      0.003,
      true
    );
    buildTorsoSegment([1.345, 1.375, 1.405, 1.435, 1.465], 24, skinParts, 0);
  } else {
    // Official Escher silhouette: fitted tactical under-shorts + armored midriff corset + bare athletic collarbone & neck
    buildTorsoSegment([0.80, 0.835, 0.87, 0.905, 0.94], 28, leatherParts, 0.003, true);
    buildTorsoSegment(
      [0.93, 0.97, 1.01, 1.055, 1.10, 1.145, 1.19, 1.235, 1.275, 1.31, 1.34, 1.37, 1.40, 1.435, 1.465],
      30,
      skinParts,
      0
    );
  }

  // =========================================================================
  // 3B. PLANAR ANATOMICAL HEAD & SELECTED VARIANT ACCESSORIES (ZERO EGG!)
  // =========================================================================
  buildPlanarAnatomicalHead(wHead, HEAD_SHAPE_PRESETS[headVariant], {
    faceParts,
    skinParts,
    trimParts,
  });
  applyHeadVariantAccessories(headVariant, wHead, {
    armorParts,
    leatherParts,
    trimParts,
    hairParts,
    chemParts,
    boneParts,
  });

  // =========================================================================
  // 3C. SEAMLESS ARMS + ARTICULATED ARMORED GAUNTLETS & BUCKLED VAMBRACES
  // =========================================================================
  const buildSeamlessArm = (side: 1 | -1) => {
    const clavB: EscherBoneName = side === 1 ? 'clavicleL' : 'clavicleR';
    const upB: EscherBoneName = side === 1 ? 'upperArmL' : 'upperArmR';
    const foreB: EscherBoneName = side === 1 ? 'forearmL' : 'forearmR';
    const handB: EscherBoneName = side === 1 ? 'handL' : 'handR';

    const sh = side === 1 ? wShoulderL : wShoulderR;
    const el = side === 1 ? wElbowL : wElbowR;
    const wr = side === 1 ? wWristL : wWristR;
    const lerp3 = (a: THREE.Vector3, b: THREE.Vector3, t: number) => a.clone().lerp(b, t);

    const rootPt = new THREE.Vector3(sh.x - side * 0.056, sh.y + 0.016, sh.z + 0.004);
    const samples: Array<{
      pt: THREE.Vector3;
      rx: number;
      rz: number;
      w: BoneWeightSpec;
      zone: 'upper' | 'glove';
    }> = [];

    for (let i = 0; i <= 4; i++) {
      const t = i / 4;
      const pt = lerp3(rootPt, sh, t);
      pt.y += Math.sin(t * Math.PI) * 0.018;
      const r = THREE.MathUtils.lerp(0.056, 0.052, t) + Math.sin(t * Math.PI) * 0.008;
      samples.push({
        pt,
        rx: r * 0.96,
        rz: r * 1.06,
        w: makeWeights([['chest', (1 - t) * 0.65], [clavB, 0.35 * (1 - t * 0.5)], [upB, t * 0.85]]),
        zone: 'upper',
      });
    }

    for (const t of [0.16, 0.36, 0.56, 0.74, 0.86, 0.94, 1.0]) {
      const pt = lerp3(sh, el, t);
      const r = THREE.MathUtils.lerp(0.050, 0.036, t) + Math.sin(t * Math.PI) * 0.006;
      const elbowMix = THREE.MathUtils.smoothstep(t, 0.74, 1.0) * 0.5;
      const shMix = (1 - THREE.MathUtils.smoothstep(t, 0.0, 0.25)) * 0.2;
      samples.push({
        pt,
        rx: r * 0.94,
        rz: r * 1.04,
        w: makeWeights([[clavB, shMix], [upB, 1 - elbowMix - shMix], [foreB, elbowMix]]),
        zone: 'upper',
      });
    }

    for (const t of [0.08, 0.22, 0.42, 0.62, 0.82, 0.94, 1.0]) {
      const pt = lerp3(el, wr, t);
      const r = THREE.MathUtils.lerp(0.036, 0.025, t) + Math.sin(Math.min(1, t * 1.4) * Math.PI) * 0.007;
      const upMix = (1 - THREE.MathUtils.smoothstep(t, 0.0, 0.24)) * 0.45;
      const handMix = THREE.MathUtils.smoothstep(t, 0.82, 1.0) * 0.45;
      samples.push({
        pt,
        rx: r * 0.94,
        rz: r * 1.06,
        w: makeWeights([[upB, upMix], [foreB, 1 - upMix - handMix], [handB, handMix]]),
        zone: t >= 0.40 ? 'glove' : 'upper',
      });
    }

    const buildArmFrames = (pts: THREE.Vector3[]) => {
      const out: Array<{ right: THREE.Vector3; forward: THREE.Vector3; up: THREE.Vector3 }> = [];
      const refFwd = new THREE.Vector3(0, 0, 1);
      for (let i = 0; i < pts.length; i++) {
        const prev = pts[Math.max(0, i - 1)];
        const next = pts[Math.min(pts.length - 1, i + 1)];
        const up = next.clone().sub(prev).normalize();
        const right = new THREE.Vector3().crossVectors(refFwd, up).normalize();
        if (right.lengthSq() < 0.01) right.set(1, 0, 0);
        const forward = new THREE.Vector3().crossVectors(up, right).normalize();
        out.push({ right, forward, up });
      }
      return out;
    };

    const allFrames = buildArmFrames(samples.map((s) => s.pt));
    const splitIdx = samples.findIndex((s) => s.zone === 'glove');
    const upperBucket = eq.heavyCarapace ? leatherParts : skinParts;

    upperBucket.push(
      buildWeightedLoft(
        samples.slice(0, splitIdx + 1).map((s, idx, arr) => ({
          cx: s.pt.x,
          cy: s.pt.y,
          cz: s.pt.z,
          rx: s.rx + (eq.heavyCarapace ? 0.003 : 0),
          rz: s.rz + (eq.heavyCarapace ? 0.003 : 0),
          v: idx / Math.max(1, arr.length - 1),
          weight: s.w,
        })),
        18,
        { capBottom: true, capTop: false, frames: allFrames.slice(0, splitIdx + 1) }
      )
    );

    leatherParts.push(
      buildWeightedLoft(
        samples.slice(splitIdx).map((s, idx, arr) => ({
          cx: s.pt.x,
          cy: s.pt.y,
          cz: s.pt.z,
          rx: s.rx + (idx === 0 ? 0.006 : 0.003),
          rz: s.rz + (idx === 0 ? 0.006 : 0.003),
          v: idx / Math.max(1, arr.length - 1),
          weight: s.w,
        })),
        16,
        { capBottom: false, capTop: true, frames: allFrames.slice(splitIdx) }
      )
    );

    // Sculpted layered beveled vambrace armor + twin buckled straps on forearm
    const foreDir = wr.clone().sub(el).normalize();
    const qFore = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), foreDir);
    const vCenter = lerp3(el, wr, 0.66);
    armorParts.push(
      skinStaticPart(
        new THREE.CylinderGeometry(0.039, 0.031, 0.125, 14),
        new THREE.Matrix4().compose(vCenter, qFore, new THREE.Vector3(1, 1, 1)),
        makeWeights([[foreB, 0.90], [handB, 0.10]])
      )
    );
    // Vambrace outer armored ridge & twin brass buckle straps
    armorParts.push(
      skinStaticPart(
        makeBevelPlate(0.018, 0.11, 0.022, 0.003),
        new THREE.Matrix4().compose(
          vCenter.clone().add(new THREE.Vector3(side * 0.032, 0, 0)),
          qFore,
          new THREE.Vector3(1, 1, 1)
        ),
        makeWeights([[foreB, 1]])
      )
    );
    for (const st of [0.46, 0.78]) {
      const sPt = lerp3(el, wr, st);
      const sMat = new THREE.Matrix4()
        .compose(sPt, qFore, new THREE.Vector3(1, 1, 1))
        .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
      trimParts.push(
        skinStaticPart(new THREE.TorusGeometry(0.038 - st * 0.006, 0.0045, 6, 16), sMat, makeWeights([[foreB, 1]]))
      );
      trimParts.push(
        skinStaticPart(
          makeBevelPlate(0.014, 0.016, 0.010, 0.002),
          new THREE.Matrix4().compose(
            sPt.clone().add(new THREE.Vector3(side * 0.035, 0, 0.008)),
            qFore,
            new THREE.Vector3(1, 1, 1)
          ),
          makeWeights([[foreB, 1]])
        )
      );
    }

    // Articulated Sculpted Armored Gauntlet Hand (armored backplate, curled fingers with knuckles, opposable thumb!)
    const handW = makeWeights([[handB, 1]]);
    const palmPos = wr.clone().add(new THREE.Vector3(side * 0.006, -0.034, 0.006));
    leatherParts.push(
      skinStaticPart(
        makeBevelPlate(0.044, 0.056, 0.032, 0.007),
        new THREE.Matrix4().compose(palmPos, qFore, new THREE.Vector3(1, 1, 1)),
        handW
      )
    );
    // Beveled armored metacarpal back-of-hand guard + brass knuckle rivets
    armorParts.push(
      skinStaticPart(
        makeBevelPlate(0.040, 0.042, 0.014, 0.004),
        new THREE.Matrix4().compose(
          palmPos.clone().add(new THREE.Vector3(side * 0.014, 0.004, 0.008)),
          qFore,
          new THREE.Vector3(1, 1, 1)
        ),
        handW
      )
    );
    // 4 sculpted curled grip fingers + brass knuckle studs
    for (let fi = 0; fi < 4; fi++) {
      const fz = -0.014 + fi * 0.011;
      const fPos = palmPos.clone().add(new THREE.Vector3(-side * 0.014, -0.028, fz + 0.010));
      leatherParts.push(
        skinStaticPart(
          new THREE.CapsuleGeometry(0.0065, 0.022, 4, 8),
          new THREE.Matrix4().compose(
            fPos,
            new THREE.Quaternion().setFromEuler(new THREE.Euler(0.35, 0, side * 0.82)),
            new THREE.Vector3(1, 1, 1)
          ),
          handW
        )
      );
      trimParts.push(
        skinStaticPart(
          new THREE.SphereGeometry(0.005, 6, 6),
          new THREE.Matrix4().makeTranslation(
            palmPos.x + side * 0.016,
            palmPos.y - 0.016,
            palmPos.z + fz + 0.006
          ),
          handW
        )
      );
    }
    // Sculpted opposable thumb wrapping grip
    leatherParts.push(
      skinStaticPart(
        new THREE.CapsuleGeometry(0.0075, 0.024, 4, 8),
        new THREE.Matrix4().compose(
          palmPos.clone().add(new THREE.Vector3(-side * 0.014, -0.008, 0.024)),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0.85, side * -0.45, side * 0.4)),
          new THREE.Vector3(1, 1, 1)
        ),
        handW
      )
    );

    // Riveted brass armguard & leather strap on bare right upper arm (when not in full carapace)
    if (side === -1 && !eq.heavyCarapace) {
      const bicepPt = lerp3(sh, el, 0.44);
      const upDir = el.clone().sub(sh).normalize();
      const qUp = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), upDir);
      leatherParts.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.052, 0.049, 0.042, 16),
          new THREE.Matrix4().compose(bicepPt, qUp, new THREE.Vector3(1, 1, 1)),
          makeWeights([[upB, 1]])
        )
      );
      trimParts.push(
        skinStaticPart(
          new THREE.TorusGeometry(0.051, 0.005, 6, 18),
          new THREE.Matrix4()
            .compose(bicepPt.clone().add(new THREE.Vector3(0, 0.018, 0)), qUp, new THREE.Vector3(1, 1, 1))
            .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)),
          makeWeights([[upB, 1]])
        )
      );
    }
  };

  buildSeamlessArm(1);
  buildSeamlessArm(-1);

  // =========================================================================
  // 3D. SEAMLESS LEGS + BUCKLED TALL COMBAT BOOTS, GREAVES & KNEE COPS
  // =========================================================================
  const buildSeamlessLeg = (side: 1 | -1) => {
    const thighB: EscherBoneName = side === 1 ? 'thighL' : 'thighR';
    const shinB: EscherBoneName = side === 1 ? 'shinL' : 'shinR';
    const footB: EscherBoneName = side === 1 ? 'footL' : 'footR';

    const hip = side === 1 ? wHipL : wHipR;
    const knee = side === 1 ? wKneeL : wKneeR;
    const ankle = side === 1 ? wAnkleL : wAnkleR;
    const lerp3 = (a: THREE.Vector3, b: THREE.Vector3, t: number) => a.clone().lerp(b, t);

    // Upper thigh: ribbed tactical leggings when heavyCarapace is ON, or athletic thigh framed by battle-skirt + holster straps by default
    const thighStops = [-0.08, 0.0, 0.14, 0.32, 0.50, 0.64];
    const thighRings: LoftRing[] = thighStops.map((t, i) => {
      const pt = lerp3(hip, knee, t);
      if (t < 0) pt.x -= side * 0.015;
      const rx = THREE.MathUtils.lerp(0.072, 0.056, Math.max(0, t)) + (t === 0.14 ? 0.005 : 0);
      const rz = THREE.MathUtils.lerp(0.076, 0.058, Math.max(0, t)) + (t === 0.14 ? 0.006 : 0);
      const pelvW = 1 - THREE.MathUtils.smoothstep(t, -0.06, 0.24);
      return {
        cx: pt.x,
        cy: pt.y,
        cz: pt.z,
        rx: rx + (eq.heavyCarapace ? 0.003 : 0),
        rz: rz + (eq.heavyCarapace ? 0.003 : 0),
        v: i / (thighStops.length - 1),
        weight: makeWeights([['pelvis', pelvW * 0.72], [thighB, 1 - pelvW * 0.72]]),
      };
    });
    (eq.heavyCarapace ? leatherParts : skinParts).push(
      buildWeightedLoft(thighRings, 20, { capBottom: false, capTop: true })
    );

    // Tall buckled leather & armored thigh-high combat boot (starts at t=0.58 -> dense knee rings -> calf -> ankle)
    const bootRings: LoftRing[] = [];
    for (const [i, t] of [0.58, 0.72, 0.85, 0.94, 1.0].entries()) {
      const pt = lerp3(hip, knee, t);
      const cuffFlare = i === 0 ? 0.010 : 0.004;
      const rx = THREE.MathUtils.lerp(0.058, 0.048, (t - 0.58) / 0.42) + cuffFlare;
      const rz = THREE.MathUtils.lerp(0.060, 0.052, (t - 0.58) / 0.42) + cuffFlare;
      const shinMix = THREE.MathUtils.smoothstep(t, 0.82, 1.0) * 0.48;
      bootRings.push({
        cx: pt.x,
        cy: pt.y,
        cz: pt.z,
        rx,
        rz,
        v: i * 0.08,
        weight: makeWeights([[thighB, 1 - shinMix], [shinB, shinMix]]),
        profileFn: (theta) => ({
          drz: t > 0.88 ? Math.max(0, Math.sin(theta)) * 0.008 : 0,
        }),
      });
    }
    for (const t of [0.10, 0.26, 0.44, 0.64, 0.82, 0.94, 1.0]) {
      const pt = lerp3(knee, ankle, t);
      const calfBulge = Math.exp(-Math.pow((t - 0.30) / 0.22, 2)) * 0.013;
      const rx = THREE.MathUtils.lerp(0.047, 0.034, t) + calfBulge * 0.75;
      const rz = THREE.MathUtils.lerp(0.050, 0.038, t) + calfBulge;
      const thighMix = (1 - THREE.MathUtils.smoothstep(t, 0.0, 0.22)) * 0.42;
      const footMix = THREE.MathUtils.smoothstep(t, 0.85, 1.0) * 0.45;
      bootRings.push({
        cx: pt.x,
        cy: pt.y,
        cz: pt.z - calfBulge * 0.45,
        rx,
        rz,
        v: 0.4 + t * 0.6,
        weight: makeWeights([[thighB, thighMix], [shinB, 1 - thighMix - footMix], [footB, footMix]]),
      });
    }
    leatherParts.push(buildWeightedLoft(bootRings, 20, { capBottom: true, capTop: false }));

    // Armored thigh cuisse plate (always subtle armored guard on left thigh, full heavy cuisse on both when heavyCarapace ON)
    if (eq.heavyCarapace || side === 1) {
      const cuissePt = lerp3(hip, knee, 0.36);
      const cuisseRings: LoftRing[] = [
        { cx: cuissePt.x, cy: cuissePt.y - 0.075, cz: cuissePt.z, rx: 0.064, rz: 0.068, v: 0, weight: makeWeights([[thighB, 1]]) },
        { cx: cuissePt.x, cy: cuissePt.y, cz: cuissePt.z, rx: 0.070, rz: 0.074, v: 0.5, weight: makeWeights([[thighB, 1]]) },
        { cx: cuissePt.x, cy: cuissePt.y + 0.068, cz: cuissePt.z, rx: 0.074, rz: 0.078, v: 1, weight: makeWeights([[thighB, 0.85], ['pelvis', 0.15]]) },
      ];
      const thStart = side === 1 ? -0.15 : Math.PI * 0.28;
      armorParts.push(buildThickCurvedPanel(cuisseRings, 12, 0.008, thStart, Math.PI * 0.85));
      // Twin leather thigh harness straps + brass buckles
      for (const st of [0.24, 0.48]) {
        const sPt = lerp3(hip, knee, st);
        trimParts.push(
          skinStaticPart(
            new THREE.TorusGeometry(0.067 - st * 0.012, 0.0045, 6, 18),
            new THREE.Matrix4()
              .makeTranslation(sPt.x, sPt.y, sPt.z)
              .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)),
            makeWeights([[thighB, 1]])
          )
        );
      }
    }

    // Multi-buckled tall boot cuff & shin straps (3 horizontal straps + outer brass buckles!)
    const cuffPt = lerp3(hip, knee, 0.59);
    trimParts.push(
      skinStaticPart(
        new THREE.TorusGeometry(0.065, 0.0055, 6, 20),
        new THREE.Matrix4()
          .makeTranslation(cuffPt.x, cuffPt.y, cuffPt.z)
          .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)),
        makeWeights([[thighB, 1]])
      )
    );
    for (const st of [0.24, 0.54, 0.82]) {
      const sPt = lerp3(knee, ankle, st);
      const rad = THREE.MathUtils.lerp(0.052, 0.039, st);
      leatherParts.push(
        skinStaticPart(
          new THREE.TorusGeometry(rad, 0.0055, 6, 18),
          new THREE.Matrix4()
            .makeTranslation(sPt.x, sPt.y, sPt.z)
            .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)),
          makeWeights([[shinB, 1]])
        )
      );
      trimParts.push(
        skinStaticPart(
          makeBevelPlate(0.012, 0.018, 0.016, 0.002),
          new THREE.Matrix4().makeTranslation(sPt.x + side * (rad + 0.002), sPt.y, sPt.z + 0.008),
          makeWeights([[shinB, 1]])
        )
      );
    }

    // Faceted beveled knee cop armor + brass side hinge rivets (rides cleanly over knee bend!)
    const kneeW = makeWeights([[thighB, 0.48], [shinB, 0.52]]);
    armorParts.push(
      skinStaticPart(
        makeBevelPlate(0.066, 0.078, 0.034, 0.010),
        new THREE.Matrix4().compose(
          new THREE.Vector3(knee.x, knee.y + 0.008, knee.z + 0.044),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0.14, 0, 0)),
          new THREE.Vector3(1, 1, 1)
        ),
        kneeW
      )
    );
    for (const rs of [-1, 1]) {
      trimParts.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.008, 0.008, 0.012, 8),
          new THREE.Matrix4().compose(
            new THREE.Vector3(knee.x + rs * 0.038, knee.y + 0.006, knee.z + 0.032),
            new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2)),
            new THREE.Vector3(1, 1, 1)
          ),
          kneeW
        )
      );
    }
    if (eq.heavyCarapace) {
      trimParts.push(
        skinStaticPart(
          new THREE.ConeGeometry(0.011, 0.036, 6),
          new THREE.Matrix4().compose(
            new THREE.Vector3(knee.x, knee.y + 0.012, knee.z + 0.074),
            new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)),
            new THREE.Vector3(1, 1, 1)
          ),
          kneeW
        )
      );
    }

    // Sculpted ribbed shin greave front armor + center crest ridge
    const greavePt = lerp3(knee, ankle, 0.52);
    armorParts.push(
      skinStaticPart(
        new THREE.CylinderGeometry(0.049, 0.038, 0.22, 14, 1, false, -Math.PI * 0.45, Math.PI * 0.9),
        new THREE.Matrix4().compose(
          new THREE.Vector3(greavePt.x, greavePt.y, greavePt.z + 0.022),
          new THREE.Quaternion(),
          new THREE.Vector3(0.95, 1.0, 0.76)
        ),
        makeWeights([[shinB, 1]])
      )
    );
    trimParts.push(
      skinStaticPart(
        makeBevelPlate(0.010, 0.20, 0.016, 0.002),
        new THREE.Matrix4().makeTranslation(greavePt.x, greavePt.y, greavePt.z + 0.056),
        makeWeights([[shinB, 1]])
      )
    );

    // Detailed multi-part combat boot foot: vamp, lugged tread sole, reinforced heel & brass heel-spur, armored toe cap!
    const footW = makeWeights([[footB, 1]]);
    leatherParts.push(
      skinStaticPart(
        new THREE.SphereGeometry(0.045, 14, 10),
        new THREE.Matrix4().compose(
          new THREE.Vector3(ankle.x, 0.106, ankle.z + 0.046),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0.14, 0, 0)),
          new THREE.Vector3(0.86, 0.60, 1.56)
        ),
        footW
      )
    );
    // Lugged treaded sole block
    armorParts.push(
      skinStaticPart(
        makeBevelPlate(0.076, 0.022, 0.125, 0.004),
        new THREE.Matrix4().makeTranslation(ankle.x, 0.090, ankle.z + 0.056),
        footW
      )
    );
    // Reinforced combat heel block + rear brass spur
    armorParts.push(
      skinStaticPart(
        makeBevelPlate(0.046, 0.032, 0.044, 0.004),
        new THREE.Matrix4().makeTranslation(ankle.x, 0.096, ankle.z - 0.016),
        footW
      )
    );
    trimParts.push(
      skinStaticPart(
        new THREE.ConeGeometry(0.008, 0.028, 6),
        new THREE.Matrix4().compose(
          new THREE.Vector3(ankle.x, 0.102, ankle.z - 0.048),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)),
          new THREE.Vector3(1, 1, 1)
        ),
        footW
      )
    );
    // Riveted brass armored toe-cap
    trimParts.push(
      skinStaticPart(
        new THREE.SphereGeometry(0.038, 12, 8),
        new THREE.Matrix4().compose(
          new THREE.Vector3(ankle.x, 0.099, ankle.z + 0.108),
          new THREE.Quaternion(),
          new THREE.Vector3(0.88, 0.56, 0.72)
        ),
        footW
      )
    );
  };

  buildSeamlessLeg(1);
  buildSeamlessLeg(-1);

  // =========================================================================
  // 3E. STRUCTURED BEVELED CUIRASS, GORGET, LAYERED BATTLE-SKIRT & HIP TASSETS
  // =========================================================================
  {
    // 1) Contour-hugging paneled flak/carapace cuirass (thick beveled armor with raised sternum & segmented ribs)
    const cuirassY = [0.905, 0.945, 0.99, 1.035, 1.08, 1.125, 1.175, 1.225, 1.265];
    const cuirassRings: LoftRing[] = cuirassY.map((y, idx) => {
      const t = idx / (cuirassY.length - 1);
      const base = evaluateTorsoContour(y, 0);
      const thick = (eq.heavyCarapace ? 0.017 : 0.013) + (idx === 0 || idx === cuirassY.length - 1 ? -0.003 : 0.002);
      const w =
        y < 0.97
          ? makeWeights([['pelvis', 0.52], ['spine', 0.48]])
          : y < 1.11
          ? makeWeights([['spine', 0.58], ['chest', 0.42]])
          : makeWeights([['spine', 0.12], ['chest', 0.88]]);
      return {
        cx: 0,
        cy: y,
        cz: base.cz,
        rx: base.rx + thick,
        rz: base.rz + thick,
        v: t,
        weight: w,
        profileFn: (theta) => {
          const c = evaluateTorsoContour(y, theta);
          const front = Math.max(0, Math.sin(theta));
          const topDip = idx === cuirassY.length - 1 ? -Math.pow(front, 6) * 0.018 : 0;
          const hemDrop = idx === 0 ? -Math.pow(front, 4) * 0.042 : 0;
          const sternumRidge = Math.pow(front, 14) * 0.008;
          return {
            drx: c.drx,
            drz: c.drz + sternumRidge,
            dy: topDip + hemDrop,
            ao: c.ao,
          };
        },
      };
    });
    armorParts.push(buildWeightedLoft(cuirassRings, 30));

    // Heavy beveled raised armored gorget collar framing the lower neck cleanly
    const gorgetY = [1.285, 1.325, 1.355];
    const gorgetRings: LoftRing[] = gorgetY.map((y, idx) => {
      const base = evaluateTorsoContour(y, 0);
      return {
        cx: 0,
        cy: y,
        cz: base.cz,
        rx: base.rx + 0.018 - idx * 0.003,
        rz: base.rz + 0.020 - idx * 0.003,
        v: idx / 2,
        weight: makeWeights([['chest', 0.82], ['neck', 0.18]]),
        profileFn: (theta) => ({
          dy: Math.max(0, Math.sin(theta)) * -0.016,
          ao: 0.86 + idx * 0.07,
        }),
      };
    });
    armorParts.push(buildThickCurvedPanel(gorgetRings, 24, 0.009, -Math.PI * 0.5, Math.PI * 2));
    // Brass gorget collar rim + 4 brass armor rivets
    const gTop = evaluateTorsoContour(1.345, 0);
    trimParts.push(
      skinStaticPart(
        new THREE.TorusGeometry(gTop.rx + 0.014, 0.0055, 6, 22),
        new THREE.Matrix4().compose(
          new THREE.Vector3(0, 1.342, gTop.cz),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 + 0.12, 0, 0)),
          new THREE.Vector3(1.0, (gTop.rz + 0.014) / (gTop.rx + 0.014), 1.0)
        ),
        makeWeights([['chest', 0.85], ['neck', 0.15]])
      )
    );

    // Diagonal leather shoulder harness straps & brass chest buckles over cuirass
    for (const side of [-1, 1]) {
      const strapPts = [
        new THREE.Vector3(side * 0.072, 1.315, -0.068),
        new THREE.Vector3(side * 0.088, 1.335, 0.012),
        new THREE.Vector3(side * 0.076, 1.245, 0.106),
        new THREE.Vector3(side * 0.048, 1.085, 0.104),
        new THREE.Vector3(side * 0.056, 0.925, 0.098),
      ];
      leatherParts.push(
        buildRibbedHoseGeo(strapPts, 0.011, makeWeights([['chest', 1]]), makeWeights([['spine', 0.6], ['pelvis', 0.4]]), 14)
      );
      // Brass harness buckle on upper pectoral strap
      trimParts.push(
        skinStaticPart(
          makeBevelPlate(0.024, 0.028, 0.014, 0.003),
          new THREE.Matrix4().makeTranslation(side * 0.074, 1.255, 0.112),
          makeWeights([['chest', 1]])
        )
      );
    }

    // Segmented armored corset ribs + brass rivets across abdomen
    for (const ry of [0.955, 1.015, 1.075]) {
      const c = evaluateTorsoContour(ry, 0);
      const ribW = ry < 1.0 ? makeWeights([['pelvis', 0.45], ['spine', 0.55]]) : makeWeights([['spine', 0.55], ['chest', 0.45]]);
      trimParts.push(
        skinStaticPart(
          new THREE.TorusGeometry(c.rx + (eq.heavyCarapace ? 0.020 : 0.016), 0.005, 6, 24),
          new THREE.Matrix4().compose(
            new THREE.Vector3(0, ry, c.cz + 0.004),
            new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)),
            new THREE.Vector3(1.0, (c.rz + 0.018) / (c.rx + 0.018), 1.0)
          ),
          ribW
        )
      );
      for (const side of [-1, 1]) {
        trimParts.push(
          skinStaticPart(
            new THREE.SphereGeometry(0.0055, 6, 6),
            new THREE.Matrix4().makeTranslation(side * 0.036, ry, c.cz + c.rz + 0.021),
            ribW
          )
        );
      }
    }

    // Extra heavy layered carapace chestplate reinforcement when heavyCarapace is ON
    if (eq.heavyCarapace) {
      const plateM = new THREE.Matrix4().compose(
        new THREE.Vector3(0, 1.205, 0.118),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.10, 0, 0)),
        new THREE.Vector3(1, 1, 1)
      );
      armorParts.push(skinStaticPart(makeBevelPlate(0.185, 0.125, 0.036, 0.009), plateM, makeWeights([['chest', 1]])));
      trimParts.push(
        skinStaticPart(
          makeBevelPlate(0.034, 0.048, 0.014, 0.004),
          new THREE.Matrix4().makeTranslation(0, 1.21, 0.142),
          makeWeights([['chest', 1]])
        )
      );
    }

    // 3 glowing Escher chem-alchemy vials racked diagonally across sternum
    [-0.052, 0, 0.052].forEach((vx, idx) => {
      const vy = 1.248 - idx * 0.014;
      const vc = evaluateTorsoContour(vy, Math.PI / 2);
      const qVial = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.15, 0, 0.34));
      const vPos = new THREE.Vector3(vx, vy, vc.cz + vc.rz + (eq.heavyCarapace ? 0.044 : 0.030));
      chemParts.push(
        skinStaticPart(
          new THREE.CapsuleGeometry(0.0095, 0.030, 6, 10),
          new THREE.Matrix4().compose(vPos, qVial, new THREE.Vector3(1, 1, 1)),
          makeWeights([['chest', 1]])
        )
      );
      trimParts.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.0115, 0.0115, 0.012, 10),
          new THREE.Matrix4().compose(
            vPos.clone().add(new THREE.Vector3(-0.007, 0.020, 0)),
            qVial,
            new THREE.Vector3(1, 1, 1)
          ),
          makeWeights([['chest', 1]])
        )
      );
    });

    // 2) HEAVY RIVETED UTILITY BELT + LAYERED PLEATED BATTLE-SKIRT, SPLIT COAT-TAILS & HIP TASSETS!
    // (Completely eliminates any "underwear" impression — authentic Games Workshop Necromunda Escher silhouette!)
    const beltY = 0.895;
    const beltC = evaluateTorsoContour(beltY, 0);
    const pelvW = makeWeights([['pelvis', 0.88], ['spine', 0.12]]);
    leatherParts.push(
      skinStaticPart(
        new THREE.CylinderGeometry(beltC.rx + 0.022, beltC.rx + 0.024, 0.056, 26),
        new THREE.Matrix4().compose(
          new THREE.Vector3(0, beltY, beltC.cz),
          new THREE.Quaternion(),
          new THREE.Vector3(1.0, 1.0, (beltC.rz + 0.022) / (beltC.rx + 0.022))
        ),
        pelvW
      )
    );
    // Ornate heavy brass center belt buckle + armored fauld plate
    trimParts.push(
      skinStaticPart(
        makeBevelPlate(0.068, 0.052, 0.024, 0.006),
        new THREE.Matrix4().makeTranslation(0, beltY, beltC.cz + beltC.rz + 0.024),
        pelvW
      )
    );
    armorParts.push(
      skinStaticPart(
        makeBevelPlate(0.095, 0.085, 0.022, 0.008),
        new THREE.Matrix4().compose(
          new THREE.Vector3(0, 0.825, 0.112),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0.14, 0, 0)),
          new THREE.Vector3(1, 1, 1)
        ),
        makeWeights([['pelvis', 1]])
      )
    );

    // Front pleated battle-tabard / loin-drape hanging cleanly between legs down to mid-thigh
    const frontTabardRings: LoftRing[] = [];
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      const y = THREE.MathUtils.lerp(0.865, 0.56, t);
      const w = makeWeights([
        ['pelvis', 1 - t * 0.45],
        ['thighL', t * 0.225],
        ['thighR', t * 0.225],
      ]);
      frontTabardRings.push({
        cx: 0,
        cy: y,
        cz: 0.032 + t * 0.034,
        rx: THREE.MathUtils.lerp(0.088, 0.068, t),
        rz: THREE.MathUtils.lerp(0.096, 0.112, t),
        v: 1 - t,
        weight: w,
        profileFn: (theta) => ({
          drz: Math.sin((theta - Math.PI * 0.5) * 6) * 0.008 * t,
          ao: 0.82 + 0.18 * (1 - t * 0.3),
        }),
      });
    }
    clothParts.push(buildThickCurvedPanel(frontTabardRings, 12, 0.007, Math.PI * 0.26, Math.PI * 0.48));
    // Brass hem border bar at bottom of front tabard
    trimParts.push(
      skinStaticPart(
        makeBevelPlate(0.086, 0.014, 0.012, 0.003),
        new THREE.Matrix4().makeTranslation(0, 0.562, 0.174),
        makeWeights([['pelvis', 0.55], ['thighL', 0.225], ['thighR', 0.225]])
      )
    );

    // Wide sweeping rear & side pleated tactical coat-skirt / battle-kilt (draping down to lower calves behind!)
    const rearSkirtRings: LoftRing[] = [];
    for (let i = 0; i < 10; i++) {
      const t = i / 9;
      const y = THREE.MathUtils.lerp(0.885, 0.34, t);
      const w =
        t < 0.35
          ? makeWeights([['pelvis', 1 - t * 1.4], ['thighL', t * 0.7], ['thighR', t * 0.7]])
          : makeWeights([
              ['pelvis', 0.24 * (1 - t)],
              ['thighL', 0.38],
              ['thighR', 0.38],
              ['shinL', t * 0.14],
            ]);
      rearSkirtRings.push({
        cx: 0,
        cy: y,
        cz: -0.012 - t * 0.052,
        rx: THREE.MathUtils.lerp(0.146, 0.245, Math.pow(t, 0.85)),
        rz: THREE.MathUtils.lerp(0.114, 0.195, Math.pow(t, 0.85)),
        v: 1 - t,
        weight: w,
        profileFn: (theta) => ({
          // Rich sculpted cloth pleats flowing downward
          drx: Math.sin(theta * 7) * 0.014 * t,
          drz: Math.cos(theta * 7) * 0.014 * t,
          ao: 0.78 + 0.22 * (1 - t * 0.35),
        }),
      });
    }
    clothParts.push(
      buildThickCurvedPanel(rearSkirtRings, 22, 0.009, -Math.PI * 1.12, Math.PI * 1.24)
    );

    // Beveled overlapping armored hip tassets hung from belt over both outer hips (with brass edge trim & rivets!)
    for (const side of [-1, 1] as const) {
      const thighName: EscherBoneName = side === 1 ? 'thighL' : 'thighR';
      const tassetW = makeWeights([['pelvis', 0.58], [thighName, 0.42]]);
      for (let tier = 0; tier < 2; tier++) {
        const ty = 0.835 - tier * 0.058;
        const tM = new THREE.Matrix4().compose(
          new THREE.Vector3(side * (0.146 + tier * 0.014), ty, 0.008),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, side * (0.24 + tier * 0.06))),
          new THREE.Vector3(1, 1, 1)
        );
        armorParts.push(
          skinStaticPart(makeBevelPlate(0.020, 0.062, 0.125 - tier * 0.014, 0.005), tM, tassetW)
        );
        // Pair of brass rivets on each tasset plate
        for (const rzOff of [-0.036, 0.036]) {
          trimParts.push(
            skinStaticPart(
              new THREE.SphereGeometry(0.006, 6, 6),
              new THREE.Matrix4().makeTranslation(side * (0.158 + tier * 0.014), ty + 0.014, 0.008 + rzOff),
              tassetW
            )
          );
        }
      }
    }
  }

  // =========================================================================
  // 3F. SHOULDER PAULDRONS + OPTIONAL EQUIPMENT (MANTLE, CHEM-PACK, BELT GEAR)
  // =========================================================================
  // Layered beveled spiked shoulder pauldron (left always; both sides when heavyCarapace is ON!)
  const pauldronSides: Array<1 | -1> = eq.heavyCarapace ? [1, -1] : [1];
  for (const side of pauldronSides) {
    const shPt = side === 1 ? wShoulderL : wShoulderR;
    const clavB: EscherBoneName = side === 1 ? 'clavicleL' : 'clavicleR';
    const upB: EscherBoneName = side === 1 ? 'upperArmL' : 'upperArmR';
    const pauldronW = makeWeights([['chest', 0.22], [clavB, 0.38], [upB, 0.40]]);

    const tiers = eq.heavyCarapace ? 3 : 2;
    for (let tier = 0; tier < tiers; tier++) {
      const pMat = new THREE.Matrix4().compose(
        new THREE.Vector3(
          shPt.x + side * (0.016 + tier * 0.016),
          shPt.y + 0.032 - tier * 0.034,
          shPt.z
        ),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, side * -(0.34 + tier * 0.14))),
        new THREE.Vector3(0.98 - tier * 0.08, 0.68, 1.16 - tier * 0.08)
      );
      armorParts.push(
        skinStaticPart(
          new THREE.SphereGeometry(0.090, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
          pMat,
          pauldronW
        )
      );
      trimParts.push(
        skinStaticPart(
          new THREE.TorusGeometry(0.086 * (0.98 - tier * 0.08), 0.0058, 6, 18, Math.PI * 1.15),
          pMat.clone().multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)),
          pauldronW
        )
      );
    }
    // Jagged brass spikes crowning pauldron
    [-0.034, 0, 0.034].forEach((sz, i) => {
      trimParts.push(
        skinStaticPart(
          new THREE.ConeGeometry(0.010, i === 1 ? 0.072 : 0.052, 8),
          new THREE.Matrix4().compose(
            new THREE.Vector3(shPt.x + side * 0.040, shPt.y + 0.086, shPt.z + sz),
            new THREE.Quaternion().setFromEuler(new THREE.Euler(sz * 4, 0, side * -0.44)),
            new THREE.Vector3(1, 1, 1)
          ),
          pauldronW
        )
      );
    });
  }

  // OPTIONAL MODULE 1: Flared Escher Collar Mantle & Exotic Fanned Shoulder Feather Plumes
  if (eq.featheredMantle) {
    const mantleY = [1.285, 1.325, 1.375, 1.425];
    const mantleRings: LoftRing[] = mantleY.map((y, idx) => {
      const u = idx / (mantleY.length - 1);
      return {
        cx: 0,
        cy: y,
        cz: -0.016 - u * 0.022,
        rx: THREE.MathUtils.lerp(0.148, 0.128, u),
        rz: THREE.MathUtils.lerp(0.096, 0.090, u),
        v: u,
        weight: makeWeights([['chest', 1 - u * 0.30], ['neck', u * 0.30]]),
        profileFn: (theta) => {
          const sinT = Math.sin(theta);
          return {
            dy: Math.max(0, -sinT) * u * 0.058 - Math.max(0, sinT) * u * 0.095,
            drz: Math.max(0, -sinT) * u * 0.024,
            ao: 0.84 + 0.16 * u,
          };
        },
      };
    });
    clothParts.push(buildThickCurvedPanel(mantleRings, 24, 0.007, -Math.PI * 1.15, Math.PI * 1.30));

    for (const side of [-1, 1] as const) {
      const shPt = side === 1 ? wShoulderL : wShoulderR;
      const clavName: EscherBoneName = side === 1 ? 'clavicleL' : 'clavicleR';
      const plumeW = makeWeights([['chest', 0.72], [clavName, 0.28]]);
      for (let f = 0; f < 5; f++) {
        const frac = f / 4;
        const fanAngle = 0.25 + frac * 0.78;
        const fLen = 0.24 + (1 - Math.abs(frac - 0.42)) * 0.12;
        const p0 = new THREE.Vector3(shPt.x - side * 0.028, shPt.y + 0.022, -0.072);
        const p1 = new THREE.Vector3(
          p0.x + side * Math.sin(fanAngle) * fLen * 0.55,
          p0.y + Math.cos(fanAngle) * fLen * 0.58,
          p0.z - 0.048 - frac * 0.02
        );
        const p2 = new THREE.Vector3(
          p0.x + side * Math.sin(fanAngle + 0.24) * fLen,
          p0.y + Math.cos(fanAngle + 0.18) * fLen * 0.92,
          p0.z - 0.098 - frac * 0.03
        );
        const rootC: [number, number, number] = f % 2 === 0 ? [0.35, 0.06, 0.24] : [0.22, 0.10, 0.34];
        const tipC: [number, number, number] =
          f % 3 === 0 ? [0.98, 0.80, 0.12] : f % 2 === 0 ? [0.96, 0.25, 0.42] : [0.85, 0.18, 0.68];
        hairParts.push(buildTaperedPlumeGeo([p0, p1, p2], 0.026, 0.007, 10, 8, plumeW, rootC, tipC, 0.18));
      }
      trimParts.push(
        skinStaticPart(
          new THREE.OctahedronGeometry(0.022, 1),
          new THREE.Matrix4().makeTranslation(shPt.x - side * 0.030, shPt.y + 0.024, -0.072),
          plumeW
        )
      );
    }
  }

  // OPTIONAL MODULE 2: Dorsal Twin-Tank Chem-Synth Backpack + Pressure Valves + Curved Ribbed Hoses!
  if (eq.chemPack) {
    const packW = makeWeights([['chest', 0.82], ['spine', 0.18]]);
    // Riveted dorsal mounting chassis
    armorParts.push(
      skinStaticPart(
        makeBevelPlate(0.165, 0.215, 0.056, 0.008),
        new THREE.Matrix4().makeTranslation(0, 1.185, -0.122),
        packW
      )
    );
    // Top armored exhaust vent hood
    armorParts.push(
      skinStaticPart(
        makeBevelPlate(0.125, 0.044, 0.068, 0.006),
        new THREE.Matrix4().makeTranslation(0, 1.305, -0.132),
        packW
      )
    );
    // Center brass pressure valve wheel
    trimParts.push(
      skinStaticPart(
        new THREE.TorusGeometry(0.024, 0.005, 6, 14),
        new THREE.Matrix4().makeTranslation(0, 1.19, -0.158),
        packW
      )
    );
    // Twin pressurized glass/emerald chem-synth tanks with brass end-caps & cage rings
    for (const side of [-1, 1]) {
      const tx = side * 0.056;
      const ty = 1.185;
      const tz = -0.158;
      chemParts.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.026, 0.026, 0.155, 14),
          new THREE.Matrix4().makeTranslation(tx, ty, tz),
          packW,
          [0.64, 0.96, 0.20]
        )
      );
      for (const cyOff of [-0.082, 0.0, 0.082]) {
        trimParts.push(
          skinStaticPart(
            new THREE.CylinderGeometry(0.031, 0.031, cyOff === 0 ? 0.014 : 0.022, 14),
            new THREE.Matrix4().makeTranslation(tx, ty + cyOff, tz),
            packW
          )
        );
      }
      // Ribbed flexible chem-feed hoses curving cleanly from pack bottom around waist/ribs into chest
      leatherParts.push(
        buildRibbedHoseGeo(
          [
            new THREE.Vector3(tx, ty - 0.088, tz),
            new THREE.Vector3(side * 0.138, 1.075, -0.095),
            new THREE.Vector3(side * 0.145, 1.045, 0.018),
            new THREE.Vector3(side * 0.092, 1.085, 0.092),
          ],
          0.0095,
          packW,
          makeWeights([['spine', 0.6], ['chest', 0.4]]),
          16
        )
      );
    }
  }

  // OPTIONAL MODULE 3: Belt Pouches, Twin Frag/Choke Grenades, Strapped Thigh Holster & Rear Scabbard!
  if (eq.beltGear) {
    const beltW = makeWeights([['pelvis', 0.88], ['spine', 0.12]]);
    // 3 contoured tactical leather ammo pouches with flap & brass stud
    const pouchSpecs: Array<[number, number, number, number]> = [
      [0.105, 0.892, 0.098, -0.58],
      [0.068, 0.892, -0.118, 2.75],
      [-0.072, 0.892, -0.116, -2.75],
    ];
    for (const [px, py, pz, ry] of pouchSpecs) {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0));
      leatherParts.push(
        skinStaticPart(
          makeBevelPlate(0.056, 0.064, 0.034, 0.006),
          new THREE.Matrix4().compose(new THREE.Vector3(px, py, pz), q, new THREE.Vector3(1, 1, 1)),
          beltW
        )
      );
      trimParts.push(
        skinStaticPart(
          new THREE.SphereGeometry(0.0065, 6, 6),
          new THREE.Matrix4().compose(
            new THREE.Vector3(px, py - 0.006, pz).add(new THREE.Vector3(0, 0, 0.020).applyQuaternion(q)),
            q,
            new THREE.Vector3(1, 1, 1)
          ),
          beltW
        )
      );
    }

    // Twin ribbed cylindrical frag/choke grenades clipped to front-right belt
    for (const gIdx of [0, 1]) {
      const gx = -0.098 - gIdx * 0.036;
      const gz = 0.098 - gIdx * 0.024;
      armorParts.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.017, 0.016, 0.052, 10),
          new THREE.Matrix4().makeTranslation(gx, 0.878, gz),
          beltW
        )
      );
      trimParts.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.011, 0.013, 0.016, 10),
          new THREE.Matrix4().makeTranslation(gx, 0.910, gz),
          beltW
        )
      );
      trimParts.push(
        skinStaticPart(
          new THREE.TorusGeometry(0.009, 0.0025, 6, 10),
          new THREE.Matrix4().makeTranslation(gx, 0.920, gz + 0.010),
          beltW
        )
      );
    }

    // Molded Right-Thigh Leather Sidearm Holster + twin strapped thigh harness bands (bound cleanly to thighR!)
    const thighRW = makeWeights([['thighR', 1]]);
    const holstPt = wHipR.clone().lerp(wKneeR, 0.36);
    for (const st of [0.24, 0.46]) {
      const sp = wHipR.clone().lerp(wKneeR, st);
      leatherParts.push(
        skinStaticPart(
          new THREE.TorusGeometry(0.068 - st * 0.012, 0.0065, 6, 18),
          new THREE.Matrix4()
            .makeTranslation(sp.x, sp.y, sp.z)
            .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)),
          thighRW
        )
      );
      trimParts.push(
        skinStaticPart(
          makeBevelPlate(0.014, 0.018, 0.014, 0.002),
          new THREE.Matrix4().makeTranslation(sp.x - 0.056, sp.y, sp.z + 0.032),
          thighRW
        )
      );
    }
    // Tapered molded holster body on outer right thigh
    const holstM = new THREE.Matrix4().compose(
      new THREE.Vector3(holstPt.x - 0.072, holstPt.y, holstPt.z + 0.012),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.10, -0.18, -0.12)),
      new THREE.Vector3(1, 1, 1)
    );
    leatherParts.push(skinStaticPart(makeBevelPlate(0.036, 0.135, 0.064, 0.008), holstM, thighRW));
    trimParts.push(
      skinStaticPart(
        makeBevelPlate(0.040, 0.016, 0.068, 0.003),
        holstM.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.048, 0)),
        thighRW
      )
    );

    // Diagonal rear blade scabbard strapped across small of back
    const scabM = new THREE.Matrix4().compose(
      new THREE.Vector3(0.015, 0.885, -0.138),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.06, 0, -1.18)),
      new THREE.Vector3(1, 1, 1)
    );
    leatherParts.push(skinStaticPart(makeBevelPlate(0.028, 0.24, 0.020, 0.005), scabM, beltW));
    trimParts.push(
      skinStaticPart(
        new THREE.ConeGeometry(0.016, 0.042, 6),
        scabM.clone().multiply(new THREE.Matrix4().makeTranslation(0, -0.135, 0)).multiply(new THREE.Matrix4().makeRotationZ(Math.PI)),
        beltW
      )
    );
  }

  // --- 4. BIND MERGED SKINNED MESH BUCKETS TO THE SINGLE 19-BONE SKELETON ---
  const skinnedMeshes: THREE.SkinnedMesh[] = [];
  const bindBucket = (parts: THREE.BufferGeometry[], mat: THREE.Material, name: string) => {
    const geo = mergeSkinnedBucket(parts);
    if (!geo) return;
    const sm = new THREE.SkinnedMesh(geo, mat);
    sm.name = name;
    sm.castShadow = true;
    sm.receiveShadow = true;
    sm.frustumCulled = false;
    sm.bind(skeleton);
    root.add(sm);
    skinnedMeshes.push(sm);
  };

  bindBucket(faceParts, faceMat, 'EscherFace_Skinned');
  bindBucket(skinParts, skinBodyMat, 'EscherAnatomy_Skinned');
  bindBucket(armorParts, armorMat, 'EscherArmor_Skinned');
  bindBucket(leatherParts, leatherMat, 'EscherLeather_Skinned');
  bindBucket(clothParts, clothMat, 'EscherCloth_Skinned');
  bindBucket(trimParts, trimMat, 'EscherBrassTrim_Skinned');
  bindBucket(hairParts, hairPlumeMat, 'EscherPlumesHair_Skinned');
  bindBucket(boneParts, boneMat, 'EscherBone_Skinned');
  bindBucket(chemParts, chemGlowMat, 'EscherChemGlow_Skinned');

  // --- 5. ATTACH SIGNATURE ESCHER GANG QUEEN WEAPONS TO HAND BONES ---
  // Note: handR hangs along -Y in bind pose (palm facing +X inward, thumb facing +Z).
  // Rotating weapon +PI/2 around X aligns barrel (+Z) straight along forearm (-Y) and slide top (+Y) along thumb (+Z).
  const weaponRightMount = new THREE.Group();
  weaponRightMount.position.set(0.012, -0.048, 0.014);
  weaponRightMount.rotation.set(Math.PI / 2 - 0.14, 0, 0);
  bones.handR.add(weaponRightMount);

  const plasmaPistolMesh = buildWeaponMesh(WEAPON_CATALOG.plasma_pistol, 0x22d3ee, [], false);
  weaponRightMount.add(plasmaPistolMesh);

  const weaponLeftMount = new THREE.Group();
  weaponLeftMount.position.set(-0.012, -0.046, 0.012);
  weaponLeftMount.rotation.set(Math.PI / 2 + 0.12, 0.08, 0);
  bones.handL.add(weaponLeftMount);

  const stilettoMesh = buildWeaponMesh(WEAPON_CATALOG.stiletto_knife, 0xa3e635, [], false);
  weaponLeftMount.add(stilettoMesh);

  // --- 6. MERGED 32MM SCENIC TABLETOP BASE ---
  const baseGroup = buildResculptScenicBase(biomeId, surf);
  root.add(baseGroup);

  const dispose = () => {
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (obj.geometry && !geos.has(obj.geometry)) {
          geos.add(obj.geometry);
          obj.geometry.dispose();
        }
        const mList = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mList) {
          if (m && !m.userData?.shared && !mats.has(m)) {
            mats.add(m);
            m.dispose();
          }
        }
      }
    });
    skeleton.dispose();
  };

  return {
    group: root,
    skeleton,
    bones,
    skinnedMeshes,
    weaponRightMount,
    weaponLeftMount,
    dispose,
  };
}

function buildResculptScenicBase(
  biomeId: SectorBiomeId,
  surf: ReturnType<typeof getSurfaceTextureBank>
): THREE.Group {
  const baseGroup = new THREE.Group();
  baseGroup.name = 'EscherScenicBase32mm';
  const biome = getBiomeProfile(biomeId);

  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x1c2026,
    roughness: 0.72,
    metalness: 0.22,
  });
  const deckMat = new THREE.MeshStandardMaterial({
    color: biome.floorTint,
    map: surf.armorMap,
    roughnessMap: surf.armorRoughness,
    roughness: 0.68,
    metalness: 0.42,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc89a32,
    roughness: 0.34,
    metalness: 0.85,
  });

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.41, 0.08, 28), baseMat);
  rim.position.y = 0.04;
  rim.receiveShadow = true;
  rim.castShadow = true;
  baseGroup.add(rim);

  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.345, 0.355, 0.014, 24), deckMat);
  plate.position.y = 0.082;
  plate.receiveShadow = true;
  baseGroup.add(plate);

  const brassGeos: THREE.BufferGeometry[] = [];
  const casings: Array<[number, number, number]> = [
    [-0.19, 0.14, 0.4],
    [-0.14, 0.21, 1.3],
    [0.21, 0.12, -0.6],
    [0.16, -0.18, 0.9],
  ];
  for (const [cx, cz, rotY] of casings) {
    const g = new THREE.CylinderGeometry(0.008, 0.008, 0.028, 7).toNonIndexed();
    g.rotateZ(Math.PI / 2);
    g.rotateY(rotY);
    g.translate(cx, 0.092, cz);
    brassGeos.push(g);
  }
  for (let n = 0; n < 3; n++) {
    const ang = -0.55 + n * 0.11;
    const g = new THREE.BoxGeometry(0.012, 0.032, 0.012).toNonIndexed();
    g.rotateY(-ang);
    g.translate(Math.sin(ang) * 0.392, 0.042, Math.cos(ang) * 0.392);
    brassGeos.push(g);
  }
  const mergedBrass = mergeGeometries(brassGeos, false);
  brassGeos.forEach((g) => g.dispose());
  if (mergedBrass) {
    const brassMesh = new THREE.Mesh(mergedBrass, brassMat);
    brassMesh.castShadow = true;
    brassMesh.receiveShadow = true;
    baseGroup.add(brassMesh);
  }

  return baseGroup;
}

/**
 * Smoothly animates the 19-bone Escher Resculpt skeleton across all 5 studio inspection poses.
 */
export function updateEscherResculptPose(
  rig: EscherResculptRig,
  pose: StudioPoseId,
  elapsed: number,
  delta: number
): void {
  const b = rig.bones;
  const k = 1 - Math.exp(-9.5 * Math.min(delta, 0.05));
  const dampRot = (bone: THREE.Bone, tx: number, ty: number, tz: number) => {
    bone.rotation.x += (tx - bone.rotation.x) * k;
    bone.rotation.y += (ty - bone.rotation.y) * k;
    bone.rotation.z += (tz - bone.rotation.z) * k;
  };
  const dampY = (bone: THREE.Bone, ty: number) => {
    bone.position.y += (ty - bone.position.y) * k;
  };

  if (pose === 'bind') {
    dampY(b.pelvis, 0.87);
    for (const name of BONE_ORDER) {
      dampRot(b[name], 0, 0, 0);
    }
    return;
  }

  if (pose === 'idle') {
    const breath = Math.sin(elapsed * 2.1);
    const sway = Math.sin(elapsed * 1.15);
    dampY(b.pelvis, 0.855 + breath * 0.008);
    dampRot(b.pelvis, 0.03, -0.18, 0.04);
    dampRot(b.spine, 0.04 + breath * 0.018, 0.14, -0.05);
    dampRot(b.chest, -0.04 + breath * 0.022, 0.14, -0.02);
    dampRot(b.neck, 0.04, -0.06, 0.02);
    dampRot(b.head, -0.04 + Math.sin(elapsed * 0.9) * 0.03, -0.16 + sway * 0.12, -0.04);

    dampRot(b.clavicleR, 0, 0.05, 0.06);
    dampRot(b.upperArmR, -0.58 + breath * 0.03, -0.18, -0.16);
    dampRot(b.forearmR, -0.68, 0.12, 0.18);
    dampRot(b.handR, 0.18, 0.05, -0.1);

    dampRot(b.clavicleL, 0, -0.04, -0.05);
    dampRot(b.upperArmL, 0.18 - breath * 0.02, 0.18, 0.22);
    dampRot(b.forearmL, -0.78, -0.22, -0.12);
    dampRot(b.handL, 0.12, -0.18, 0.16);

    dampRot(b.thighL, 0.12, 0.08, 0.08);
    dampRot(b.shinL, 0.16, 0, -0.03);
    dampRot(b.footL, -0.26, 0, -0.04);

    dampRot(b.thighR, -0.24, -0.12, -0.07);
    dampRot(b.shinR, 0.34, 0, 0.02);
    dampRot(b.footR, -0.10, 0, 0.04);
    return;
  }

  if (pose === 'stride') {
    const cyc = elapsed * 5.2;
    const s = Math.sin(cyc);
    const c = Math.cos(cyc);
    const bounce = Math.abs(s) * 0.032;

    dampY(b.pelvis, 0.815 + bounce);
    dampRot(b.pelvis, 0.14, s * 0.24, c * 0.05);
    dampRot(b.spine, 0.10, -s * 0.18, -c * 0.04);
    dampRot(b.chest, 0.06, -s * 0.20, 0);
    dampRot(b.neck, -0.08, s * 0.08, 0);
    dampRot(b.head, -0.10, s * 0.10, 0);

    dampRot(b.clavicleR, 0, -s * 0.08, 0.04);
    dampRot(b.upperArmR, -0.35 + s * 0.52, -0.12, -0.14);
    dampRot(b.forearmR, -0.95 - Math.max(0, -s) * 0.32, 0, 0.1);
    dampRot(b.handR, 0.15, 0, 0);

    dampRot(b.clavicleL, 0, s * 0.08, -0.04);
    dampRot(b.upperArmL, -0.20 - s * 0.55, 0.12, 0.16);
    dampRot(b.forearmL, -0.88 - Math.max(0, s) * 0.32, 0, -0.1);
    dampRot(b.handL, 0.1, 0, 0);

    const lHip = -0.15 + s * 0.62;
    const rHip = -0.15 - s * 0.62;
    const lKnee = 0.28 + Math.max(0, -c) * 0.85;
    const rKnee = 0.28 + Math.max(0, c) * 0.85;

    dampRot(b.thighL, lHip, 0.04, 0.04);
    dampRot(b.shinL, lKnee, 0, 0);
    dampRot(b.footL, -0.18 - lKnee * 0.35, 0, 0);

    dampRot(b.thighR, rHip, -0.04, -0.04);
    dampRot(b.shinR, rKnee, 0, 0);
    dampRot(b.footR, -0.18 - rKnee * 0.35, 0, 0);
    return;
  }

  if (pose === 'aim') {
    const micro = Math.sin(elapsed * 2.6) * 0.015;
    dampY(b.pelvis, 0.835);
    dampRot(b.pelvis, 0.06, 0.26, 0.02);
    dampRot(b.spine, 0.04, 0.22, -0.03);
    dampRot(b.chest, -0.02, 0.24, -0.02);
    dampRot(b.neck, 0.02, -0.22, 0);
    dampRot(b.head, 0.04, -0.44, 0.06);

    dampRot(b.clavicleR, -0.04, -0.14, 0.12);
    dampRot(b.upperArmR, -1.42 + micro, -0.12, -0.08);
    dampRot(b.forearmR, -0.14, 0.08, 0.05);
    dampRot(b.handR, 0.08, 0, 0);

    dampRot(b.clavicleL, 0, 0.08, -0.06);
    dampRot(b.upperArmL, 0.28, 0.26, 0.28);
    dampRot(b.forearmL, -0.92, -0.28, -0.15);
    dampRot(b.handL, 0.12, 0, 0.1);

    dampRot(b.thighL, -0.28, 0.14, 0.10);
    dampRot(b.shinL, 0.42, 0, -0.03);
    dampRot(b.footL, -0.16, 0, -0.06);

    dampRot(b.thighR, 0.22, -0.18, -0.12);
    dampRot(b.shinR, 0.24, 0, 0.04);
    dampRot(b.footR, -0.42, 0, 0.08);
    return;
  }

  const phase = (elapsed * 1.45) % 1;
  let swing = 0;
  let windup = 0;
  if (phase < 0.32) {
    windup = Math.sin((phase / 0.32) * (Math.PI / 2));
  } else if (phase < 0.58) {
    const u = (phase - 0.32) / 0.26;
    const ease = 1 - Math.pow(1 - u, 3);
    windup = 1 - ease;
    swing = ease;
  } else {
    const u = (phase - 0.58) / 0.42;
    swing = 1 - (u * u * (3 - 2 * u));
  }

  dampY(b.pelvis, 0.81 - swing * 0.055);
  dampRot(b.pelvis, 0.14 + swing * 0.12, -0.32 * windup + 0.42 * swing, 0.04);
  dampRot(b.spine, 0.12 + swing * 0.14, -0.28 * windup + 0.38 * swing, -0.05);
  dampRot(b.chest, 0.08, -0.34 * windup + 0.44 * swing, 0.04 * swing);
  dampRot(b.neck, -0.06, 0.16 * windup - 0.22 * swing, 0);
  dampRot(b.head, -0.10, 0.24 * windup - 0.34 * swing, -0.05);

  dampRot(b.clavicleL, -0.05, 0.18 * windup - 0.22 * swing, -0.12 * windup);
  dampRot(
    b.upperArmL,
    -0.55 - 0.85 * windup - 0.35 * swing,
    0.45 * windup - 0.72 * swing,
    0.58 * windup + 0.16 * swing
  );
  dampRot(b.forearmL, -0.95 * windup - 0.32 * swing, -0.25, -0.15);
  dampRot(b.handL, 0.25 * swing, -0.2, 0.25);

  dampRot(b.clavicleR, 0, -0.15 * swing, 0.08);
  dampRot(b.upperArmR, -0.35 + 0.78 * swing, -0.35 * swing, -0.38 * swing - 0.14);
  dampRot(b.forearmR, -0.68, 0.12, 0.14);
  dampRot(b.handR, 0.12, 0, 0);

  dampRot(b.thighL, -0.32 - 0.36 * swing, 0.08, 0.08);
  dampRot(b.shinL, 0.46 + 0.42 * swing, 0, 0);
  dampRot(b.footL, -0.18 - 0.12 * swing, 0, 0);

  dampRot(b.thighR, 0.26 + 0.34 * swing, -0.12, -0.08);
  dampRot(b.shinR, 0.26 + 0.14 * swing, 0, 0);
  dampRot(b.footR, -0.45 - 0.15 * swing, 0, 0);
}
