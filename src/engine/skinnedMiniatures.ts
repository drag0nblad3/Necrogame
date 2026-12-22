import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getPortraitFaceTexture } from './faceTextures';
import {
  ModularEquipmentFlags,
  ResolvedFighterSculptConfig,
  resolveFighterSculptConfig,
  UniversalHeadVariantId,
} from './factionSculptProfiles';
import { buildBakedRig, hasBakedSculpt } from './bakedSculpts';
import { appendKilnWardenSculpt } from './kilnWarden';
import { getSculptGeo, ModelDetailTier } from './sculptedGeometry';
import {
  appendFlowingClothAndRoleBanners,
  appendHeroicSculptedBoot,
  appendHighPolyCoreArmorAndGear,
  appendSignatureFactionAndBruteRigs,
  appendSignatureHeadwearAndHair,
  BodySurfaceSample,
  ConformalShellOptions,
  LoftSurfaceSampler,
  SculptedClothSheetOptions,
  SkinnedBoneName,
  SkinnedDetailHelpers,
  SkinnedMaterialBuckets,
  SkinnedSculptAnchors,
  SkinWeightSpec,
} from './skinnedFactionDetails';
import { getSurfaceTextureBank } from './textures';
import { getBiomeProfile } from '../data/biomes';
import { SectorBiomeId, SkirmishFighter } from '../types/game';

export type UniversalStudioPoseId = 'idle' | 'stride' | 'aim' | 'shoot' | 'slash' | 'heavy' | 'bind';
export type { SkinnedBoneName };

const BONE_ORDER: SkinnedBoneName[] = [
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
  'capeUpper',  // 19
  'capeLower',  // 20
  'coatTailL',  // 21
  'coatTailR',  // 22
];

const BONE_INDEX: Record<SkinnedBoneName, number> = Object.fromEntries(
  BONE_ORDER.map((n, i) => [n, i])
) as Record<SkinnedBoneName, number>;

function makeWeights(pairs: Array<[SkinnedBoneName, number]>): SkinWeightSpec {
  const sorted = [...pairs].sort((a, b) => b[1] - a[1]).slice(0, 4);
  let sum = 0;
  for (const [, w] of sorted) sum += w;
  if (sum <= 1e-6) sum = 1;
  const indices: [number, number, number, number] = [0, 0, 0, 0];
  const weights: [number, number, number, number] = [0, 0, 0, 0];
  for (let i = 0; i < sorted.length; i++) {
    indices[i] = BONE_INDEX[sorted[i][0]];
    weights[i] = sorted[i][1] / sum;
  }
  return { indices, weights };
}

function blendWeights(a: SkinWeightSpec, b: SkinWeightSpec, t: number): SkinWeightSpec {
  const map = new Map<number, number>();
  const wa = 1 - t;
  const wb = t;
  for (let i = 0; i < 4; i++) {
    if (a.weights[i] > 0) map.set(a.indices[i], (map.get(a.indices[i]) ?? 0) + a.weights[i] * wa);
    if (b.weights[i] > 0) map.set(b.indices[i], (map.get(b.indices[i]) ?? 0) + b.weights[i] * wb);
  }
  const entries = [...map.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4);
  let sum = 0;
  for (const [, v] of entries) sum += v;
  if (sum <= 1e-6) sum = 1;
  const indices: [number, number, number, number] = [0, 0, 0, 0];
  const weights: [number, number, number, number] = [0, 0, 0, 0];
  for (let i = 0; i < entries.length; i++) {
    indices[i] = entries[i][0];
    weights[i] = entries[i][1] / sum;
  }
  return { indices, weights };
}

interface LoftRing {
  cx: number;
  cy: number;
  cz: number;
  rx: number;
  rz: number;
  v: number;
  weight: SkinWeightSpec;
  profileFn?: (theta: number) => {
    drx?: number;
    drz?: number;
    dy?: number;
    ao?: number;
  };
}

/**
 * Builds a high-density continuous closed-loop multi-bone weighted BufferGeometry loft
 * with automatic outward-normal winding verification and baked crevice AO vertex colors.
 */
function buildWeightedLoft(
  rings: LoftRing[],
  radialSegs: number,
  capBottom = false,
  capTop = false,
  rgbTint: [number, number, number] = [1, 1, 1]
): THREE.BufferGeometry {
  const numRings = rings.length;
  const stride = radialSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < numRings; r++) {
    const ring = rings[r];
    for (let s = 0; s <= radialSegs; s++) {
      const u = s / radialSegs;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const mod = ring.profileFn ? ring.profileFn(theta) : undefined;
      const rx = Math.max(0.002, ring.rx + (mod?.drx ?? 0));
      const rz = Math.max(0.002, ring.rz + (mod?.drz ?? 0));
      const x = ring.cx + cosT * rx;
      const y = ring.cy + (mod?.dy ?? 0);
      const z = ring.cz + sinT * rz;
      const ao = THREE.MathUtils.clamp(mod?.ao ?? 0.94, 0.45, 1.06);

      positions.push(x, y, z);
      uvs.push(u * 2.2, ring.v * 2.2);
      colors.push(rgbTint[0] * ao, rgbTint[1] * ao, rgbTint[2] * ao);
      skinIndices.push(...ring.weight.indices);
      skinWeights.push(...ring.weight.weights);
    }
  }

  let flipWinding = false;
  if (numRings >= 2) {
    const mr = Math.floor((numRings - 1) / 2);
    const aIdx = mr * stride;
    const bIdx = mr * stride + 1;
    const cIdx = (mr + 1) * stride;
    const ax = positions[aIdx * 3], ay = positions[aIdx * 3 + 1], az = positions[aIdx * 3 + 2];
    const bx = positions[bIdx * 3], by = positions[bIdx * 3 + 1], bz = positions[bIdx * 3 + 2];
    const cx = positions[cIdx * 3], cy = positions[cIdx * 3 + 1], cz = positions[cIdx * 3 + 2];
    const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
    const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
    const nx = e1y * e2z - e1z * e2y;
    const nz = e1x * e2y - e1y * e2x;
    const outX = ax - rings[mr].cx;
    const outZ = az - rings[mr].cz;
    if (nx * outX + nz * outZ < 0) flipWinding = true;
  }

  for (let r = 0; r < numRings - 1; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = r * stride + s;
      const b = r * stride + (s + 1);
      const c = (r + 1) * stride + s;
      const d = (r + 1) * stride + (s + 1);
      if (flipWinding) {
        indices.push(a, c, b, b, c, d);
      } else {
        indices.push(a, b, c, b, d, c);
      }
    }
  }

  if (capBottom && numRings > 0) {
    const first = rings[0];
    const centerIdx = positions.length / 3;
    positions.push(first.cx, first.cy, first.cz);
    uvs.push(0.5, 0);
    colors.push(rgbTint[0] * 0.74, rgbTint[1] * 0.74, rgbTint[2] * 0.74);
    skinIndices.push(...first.weight.indices);
    skinWeights.push(...first.weight.weights);
    for (let s = 0; s < radialSegs; s++) {
      if (flipWinding) indices.push(centerIdx, s, s + 1);
      else indices.push(centerIdx, s + 1, s);
    }
  }

  if (capTop && numRings > 0) {
    const last = rings[numRings - 1];
    const baseOff = (numRings - 1) * stride;
    const centerIdx = positions.length / 3;
    positions.push(last.cx, last.cy, last.cz);
    uvs.push(0.5, 1);
    colors.push(rgbTint[0] * 0.96, rgbTint[1] * 0.96, rgbTint[2] * 0.96);
    skinIndices.push(...last.weight.indices);
    skinWeights.push(...last.weight.weights);
    for (let s = 0; s < radialSegs; s++) {
      if (flipWinding) indices.push(centerIdx, baseOff + s + 1, baseOff + s);
      else indices.push(centerIdx, baseOff + s, baseOff + s + 1);
    }
  }

  const raw = new THREE.BufferGeometry();
  raw.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  raw.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  raw.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  raw.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  raw.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  raw.setIndex(indices);
  raw.computeVertexNormals();
  const nonIndexed = raw.toNonIndexed();
  raw.dispose();
  return nonIndexed;
}

/**
 * Evaluates exact surface position, outward unit normal, and blended multi-bone skin weights
 * directly on any lofted anatomical body part (torso, thighs/shins, upper arms/forearms).
 */
function createLoftSurfaceSampler(rings: LoftRing[]): LoftSurfaceSampler {
  const n = rings.length;
  const evalPosOnly = (tClamped: number, theta: number, outPos: THREE.Vector3, outCenter: THREE.Vector3): SkinWeightSpec => {
    const fIdx = tClamped * (n - 1);
    const i0 = Math.min(n - 2, Math.max(0, Math.floor(fIdx)));
    const i1 = i0 + 1;
    const frac = THREE.MathUtils.clamp(fIdx - i0, 0, 1);
    const r0 = rings[i0];
    const r1 = rings[i1];

    const cx = THREE.MathUtils.lerp(r0.cx, r1.cx, frac);
    const cy = THREE.MathUtils.lerp(r0.cy, r1.cy, frac);
    const cz = THREE.MathUtils.lerp(r0.cz, r1.cz, frac);
    const m0 = r0.profileFn ? r0.profileFn(theta) : undefined;
    const m1 = r1.profileFn ? r1.profileFn(theta) : undefined;
    const rx0 = Math.max(0.002, r0.rx + (m0?.drx ?? 0));
    const rz0 = Math.max(0.002, r0.rz + (m0?.drz ?? 0));
    const rx1 = Math.max(0.002, r1.rx + (m1?.drx ?? 0));
    const rz1 = Math.max(0.002, r1.rz + (m1?.drz ?? 0));
    const rx = THREE.MathUtils.lerp(rx0, rx1, frac);
    const rz = THREE.MathUtils.lerp(rz0, rz1, frac);
    const dy = THREE.MathUtils.lerp(m0?.dy ?? 0, m1?.dy ?? 0, frac);

    outCenter.set(cx, cy + dy, cz);
    outPos.set(cx + Math.cos(theta) * rx, cy + dy, cz + Math.sin(theta) * rz);
    return frac < 0.001 ? r0.weight : frac > 0.999 ? r1.weight : blendWeights(r0.weight, r1.weight, frac);
  };

  const p0 = new THREE.Vector3();
  const pTh = new THREE.Vector3();
  const pT = new THREE.Vector3();
  const ctr = new THREE.Vector3();
  const tmpCtr = new THREE.Vector3();
  const dTh = new THREE.Vector3();
  const dT = new THREE.Vector3();

  return (t: number, theta: number): BodySurfaceSample => {
    const tc = THREE.MathUtils.clamp(t, 0, 1);
    const weight = evalPosOnly(tc, theta, p0, ctr);
    const epsTh = 0.025;
    const epsT = 0.015;
    evalPosOnly(tc, theta + epsTh, pTh, tmpCtr);
    const t2 = tc + epsT <= 1 ? tc + epsT : tc - epsT;
    evalPosOnly(t2, theta, pT, tmpCtr);
    dTh.subVectors(pTh, p0);
    dT.subVectors(pT, p0);
    if (t2 < tc) dT.negate();

    const normal = new THREE.Vector3().crossVectors(dTh, dT);
    if (normal.lengthSq() < 1e-10) {
      normal.subVectors(p0, ctr);
    }
    normal.normalize();
    // Ensure normal strictly points outward from the limb/torso centerline!
    const radial = new THREE.Vector3().subVectors(p0, ctr);
    if (normal.dot(radial) < 0) normal.negate();

    return {
      position: p0.clone(),
      normal,
      weight,
    };
  };
}

/**
 * Generates a closed, watertight 3D conformal armor plate directly offset along the underlying
 * anatomical body loft's outward surface normals, inheriting matching multi-bone skin weights!
 * Eliminates floating gaps and joint poke-through across every faction and individual build.
 */
function buildConformalArmorShell(
  sampler: LoftSurfaceSampler,
  opts: ConformalShellOptions
): THREE.BufferGeometry {
  const tSegs = Math.max(2, opts.tSegs ?? 8);
  const thSegs = Math.max(2, opts.thetaSegs ?? 12);
  const innerOffset = opts.innerOffset ?? 0.003;
  const thickness = opts.thickness ?? 0.014;
  const bevelEdge = opts.bevelEdge ?? 0.42;
  const rgbTint = opts.rgbTint ?? [1, 1, 1];
  const stride = thSegs + 1;
  const gridVerts = (tSegs + 1) * stride;

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  const outerPos: THREE.Vector3[] = [];
  const innerPos: THREE.Vector3[] = [];
  const sampleNormals: THREE.Vector3[] = [];
  const weights: SkinWeightSpec[] = [];
  const uvArr: [number, number][] = [];
  const aoOuter: number[] = [];
  const colOuter: [number, number, number][] = [];

  for (let iv = 0; iv <= tSegs; iv++) {
    const v = iv / tSegs;
    for (let iu = 0; iu <= thSegs; iu++) {
      const u = iu / thSegs;
      const thSpan = opts.thetaMax - opts.thetaMin;
      const theta = opts.thetaMin + u * thSpan;
      const hemShift = opts.hemCurve ? opts.hemCurve(u) : 0;
      const tLocalMin = THREE.MathUtils.clamp(opts.tMin + hemShift, 0.005, 0.99);
      const t = THREE.MathUtils.lerp(tLocalMin, opts.tMax, v);
      const s = sampler(t, theta);

      // Soft chamfer taper near perimeter edges so armor plates read with crisp beveled tabletop rims
      const edgeU = Math.min(u, 1 - u);
      const edgeV = Math.min(v, 1 - v);
      const edgeDist = Math.min(edgeU, edgeV);
      const edgeProfile =
        edgeDist < 0.14 ? THREE.MathUtils.lerp(1 - bevelEdge, 1.0, edgeDist / 0.14) : 1.0;

      const ridge = opts.profileRidge ? opts.profileRidge(u, v) : 0;
      const outD = innerOffset + thickness * edgeProfile + ridge;
      const inD = Math.max(0.0008, innerOffset * 0.72);

      const po = s.position.clone().addScaledVector(s.normal, outD);
      const pi = s.position.clone().addScaledVector(s.normal, inD);
      const w = opts.weightOverride ? opts.weightOverride(s.weight, u, v) : s.weight;

      outerPos.push(po);
      innerPos.push(pi);
      sampleNormals.push(s.normal);
      weights.push(w);
      uvArr.push([u * 1.4, v * 1.4]);
      const rimShade = edgeDist < 0.12 ? 0.92 : 1.0;
      const ridgeHighlight = ridge > 0 ? Math.min(0.08, ridge * 6.0) : 0;
      aoOuter.push(THREE.MathUtils.clamp(rimShade + ridgeHighlight, 0.78, 1.06));
      colOuter.push(opts.colorFn ? opts.colorFn(u, v, po) : rgbTint);
    }
  }

  // Push outer face vertices [0 .. gridVerts - 1]
  for (let i = 0; i < gridVerts; i++) {
    const p = outerPos[i];
    const ao = aoOuter[i];
    const c = colOuter[i];
    positions.push(p.x, p.y, p.z);
    uvs.push(uvArr[i][0], uvArr[i][1]);
    colors.push(c[0] * ao, c[1] * ao, c[2] * ao);
    skinIndices.push(...weights[i].indices);
    skinWeights.push(...weights[i].weights);
  }
  // Push inner face vertices [gridVerts .. 2*gridVerts - 1]
  for (let i = 0; i < gridVerts; i++) {
    const p = innerPos[i];
    const c = colOuter[i];
    positions.push(p.x, p.y, p.z);
    uvs.push(uvArr[i][0], uvArr[i][1]);
    colors.push(c[0] * 0.62, c[1] * 0.62, c[2] * 0.62);
    skinIndices.push(...weights[i].indices);
    skinWeights.push(...weights[i].weights);
  }

  // Auto-detect winding on center quad against true outward surface normal
  const midV = Math.floor(tSegs / 2);
  const midU = Math.floor(thSegs / 2);
  const qa = midV * stride + midU;
  const qb = qa + 1;
  const qc = (midV + 1) * stride + midU;
  const e1 = new THREE.Vector3().subVectors(outerPos[qb], outerPos[qa]);
  const e2 = new THREE.Vector3().subVectors(outerPos[qc], outerPos[qa]);
  const flip = e1.cross(e2).dot(sampleNormals[qa]) < 0;

  for (let iv = 0; iv < tSegs; iv++) {
    for (let iu = 0; iu < thSegs; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = (iv + 1) * stride + iu;
      const d = c + 1;
      // Outer shell
      if (flip) indices.push(a, c, b, b, c, d);
      else indices.push(a, b, c, b, d, c);
      // Inner backing shell (opposite winding)
      const ia = gridVerts + a;
      const ib = gridVerts + b;
      const ic = gridVerts + c;
      const id = gridVerts + d;
      if (flip) indices.push(ia, ib, ic, ib, id, ic);
      else indices.push(ia, ic, ib, ib, ic, id);
    }
  }

  // Stitch 4 closed solid beveled edge walls around perimeter
  const pushRimQuad = (o0: number, o1: number, invert: boolean) => {
    const i0 = gridVerts + o0;
    const i1 = gridVerts + o1;
    if (invert) indices.push(o0, i0, o1, o1, i0, i1);
    else indices.push(o0, o1, i0, o1, i1, i0);
  };
  // Bottom & top edges (iv = 0, iv = tSegs)
  for (let iu = 0; iu < thSegs; iu++) {
    pushRimQuad(iu, iu + 1, !flip);
    const topOff = tSegs * stride + iu;
    pushRimQuad(topOff, topOff + 1, flip);
  }
  // Left & right edges (iu = 0, iu = thSegs)
  for (let iv = 0; iv < tSegs; iv++) {
    const l0 = iv * stride;
    const l1 = (iv + 1) * stride;
    pushRimQuad(l0, l1, flip);
    const r0 = iv * stride + thSegs;
    const r1 = (iv + 1) * stride + thSegs;
    pushRimQuad(r0, r1, !flip);
  }

  const raw = new THREE.BufferGeometry();
  raw.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  raw.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  raw.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  raw.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  raw.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  raw.setIndex(indices);
  raw.computeVertexNormals();
  const nonIndexed = raw.toNonIndexed();
  raw.dispose();
  return nonIndexed;
}

/**
 * Generates a high-density sculpted flowing cloth garment sheet (cape, split longcoat flap,
 * apron, tabard, hip sash, tattered rag-strip) with exact uv.y = 1.0 at the pinned top edge
 * smoothly grading to uv.y = 0.0 at the billowing hem for the GPU cloth wave shader!
 */
function buildSculptedClothSheet(opts: SculptedClothSheetOptions): THREE.BufferGeometry {
  const uSegs = Math.max(2, opts.uSegs);
  const vSegs = Math.max(2, opts.vSegs);
  const rgbTint = opts.rgbTint ?? [1, 1, 1];
  const stride = uSegs + 1;

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs; // 0 = pinned top, 1 = billowing bottom hem
    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      const sample = opts.evaluate(u, v);
      const ao = sample.ao ?? (0.96 - v * 0.14);
      positions.push(sample.pos.x, sample.pos.y, sample.pos.z);
      // uv.y = 1.0 at pinned top -> 0.0 at free hem (matches GPU shader clothFlow = 1.0 - uv.y!)
      uvs.push(u, 1.0 - v);
      colors.push(rgbTint[0] * ao, rgbTint[1] * ao, rgbTint[2] * ao);
      skinIndices.push(...sample.weight.indices);
      skinWeights.push(...sample.weight.weights);
    }
  }

  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = (iv + 1) * stride + iu;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const raw = new THREE.BufferGeometry();
  raw.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  raw.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  raw.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  raw.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  raw.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  raw.setIndex(indices);
  raw.computeVertexNormals();
  const nonIndexed = raw.toNonIndexed();
  raw.dispose();
  return nonIndexed;
}

const bevelPlateCache = new Map<string, THREE.BufferGeometry>();
function makeBevelPlate(w: number, h: number, d: number, bevel = 0.005): THREE.BufferGeometry {
  const b = Math.min(bevel, w * 0.28, h * 0.28, d * 0.28);
  const key = `${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}|${b.toFixed(3)}`;
  const hit = bevelPlateCache.get(key);
  if (hit) return hit.clone();

  const hw = Math.max(0.0015, w * 0.5 - b);
  const hh = Math.max(0.0015, h * 0.5 - b);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.002, d - b * 2),
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 3,
  });
  geo.center();
  geo.computeVertexNormals();
  bevelPlateCache.set(key, geo);
  return geo.clone();
}

function flipWindingIfMirrored(g: THREE.BufferGeometry, matrix: THREE.Matrix4): void {
  if (matrix.determinant() < 0) {
    for (const attrName of ['position', 'normal', 'uv', 'color'] as const) {
      const attr = g.attributes[attrName] as THREE.BufferAttribute | undefined;
      if (!attr) continue;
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
    }
    g.computeVertexNormals();
  } else if (!g.attributes.normal) {
    g.computeVertexNormals();
  }
}

/**
 * Skins a static or SculptedGeoBank geometry onto the 23-bone skeleton while PRESERVING any
 * pre-baked sculpted crevice AO vertex colors (multiplying cleanly by rgbTint) and handling
 * negative-scale left/right mirroring automatically.
 */
function skinStaticPart(
  geo: THREE.BufferGeometry,
  matrix: THREE.Matrix4,
  weight: SkinWeightSpec,
  rgbTint: [number, number, number] = [1, 1, 1],
  disposeSource = true
): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (disposeSource) geo.dispose();
  g.applyMatrix4(matrix);
  flipWindingIfMirrored(g, matrix);

  const vCount = g.attributes.position.count;
  if (!g.attributes.uv) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vCount * 2), 2));
  }
  const existingColor = g.attributes.color as THREE.BufferAttribute | undefined;
  const norm = g.attributes.normal;
  const cols = new Float32Array(vCount * 3);
  const sIdx = new Uint16Array(vCount * 4);
  const sWgt = new Float32Array(vCount * 4);

  for (let i = 0; i < vCount; i++) {
    if (existingColor) {
      cols[i * 3] = existingColor.getX(i) * rgbTint[0];
      cols[i * 3 + 1] = existingColor.getY(i) * rgbTint[1];
      cols[i * 3 + 2] = existingColor.getZ(i) * rgbTint[2];
    } else {
      const ny = norm ? norm.getY(i) : 0.4;
      const ao = THREE.MathUtils.clamp(0.84 + 0.18 * (ny * 0.5 + 0.5), 0.7, 1.05);
      cols[i * 3] = rgbTint[0] * ao;
      cols[i * 3 + 1] = rgbTint[1] * ao;
      cols[i * 3 + 2] = rgbTint[2] * ao;
    }
    sIdx[i * 4] = weight.indices[0];
    sIdx[i * 4 + 1] = weight.indices[1];
    sIdx[i * 4 + 2] = weight.indices[2];
    sIdx[i * 4 + 3] = weight.indices[3];
    sWgt[i * 4] = weight.weights[0];
    sWgt[i * 4 + 1] = weight.weights[1];
    sWgt[i * 4 + 2] = weight.weights[2];
    sWgt[i * 4 + 3] = weight.weights[3];
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sIdx, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sWgt, 4));

  for (const attrName of Object.keys(g.attributes)) {
    if (
      attrName !== 'position' &&
      attrName !== 'normal' &&
      attrName !== 'uv' &&
      attrName !== 'color' &&
      attrName !== 'skinIndex' &&
      attrName !== 'skinWeight'
    ) {
      g.deleteAttribute(attrName);
    }
  }
  return g;
}

/**
 * Skins a flowing cloth geometry (cape, split trenchcoat, tattered strip, tabard, banner, apron, sash)
 * smoothly blending weights from weightTop (pinned shoulder/belt/pole at uv.y = 1) down to weightBot
 * (billowing hem at uv.y = 0) while preserving exact uv.y for the GPU cloth wave shader!
 */
function skinFlowClothPart(
  geo: THREE.BufferGeometry,
  matrix: THREE.Matrix4,
  weightTop: SkinWeightSpec,
  weightBot: SkinWeightSpec,
  rgbTint: [number, number, number] = [1, 1, 1],
  disposeSource = false
): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (disposeSource) geo.dispose();
  g.applyMatrix4(matrix);
  flipWindingIfMirrored(g, matrix);

  const vCount = g.attributes.position.count;
  if (!g.attributes.uv) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vCount * 2), 2));
  }
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const existingColor = g.attributes.color as THREE.BufferAttribute | undefined;
  const cols = new Float32Array(vCount * 3);
  const sIdx = new Uint16Array(vCount * 4);
  const sWgt = new Float32Array(vCount * 4);

  for (let i = 0; i < vCount; i++) {
    const flowT = THREE.MathUtils.clamp(1 - uv.getY(i), 0, 1);
    const w = blendWeights(weightTop, weightBot, Math.pow(flowT, 1.15));
    if (existingColor) {
      cols[i * 3] = existingColor.getX(i) * rgbTint[0];
      cols[i * 3 + 1] = existingColor.getY(i) * rgbTint[1];
      cols[i * 3 + 2] = existingColor.getZ(i) * rgbTint[2];
    } else {
      const ao = 0.94 - flowT * 0.12;
      cols[i * 3] = rgbTint[0] * ao;
      cols[i * 3 + 1] = rgbTint[1] * ao;
      cols[i * 3 + 2] = rgbTint[2] * ao;
    }
    sIdx[i * 4] = w.indices[0];
    sIdx[i * 4 + 1] = w.indices[1];
    sIdx[i * 4 + 2] = w.indices[2];
    sIdx[i * 4 + 3] = w.indices[3];
    sWgt[i * 4] = w.weights[0];
    sWgt[i * 4 + 1] = w.weights[1];
    sWgt[i * 4 + 2] = w.weights[2];
    sWgt[i * 4 + 3] = w.weights[3];
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sIdx, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sWgt, 4));

  for (const attrName of Object.keys(g.attributes)) {
    if (
      attrName !== 'position' &&
      attrName !== 'normal' &&
      attrName !== 'uv' &&
      attrName !== 'color' &&
      attrName !== 'skinIndex' &&
      attrName !== 'skinWeight'
    ) {
      g.deleteAttribute(attrName);
    }
  }
  return g;
}

function buildRibbedHoseGeo(
  points: THREE.Vector3[],
  radius: number,
  wStart: SkinWeightSpec,
  wEnd: SkinWeightSpec,
  tubularSegs = 14,
  radialSegs = 8,
  rgbTint: [number, number, number] = [1, 1, 1]
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];
  const stride = radialSegs + 1;

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    const pt = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const rib = 1.0 + Math.sin(t * Math.PI * 16) * 0.12;
    const r = radius * rib;
    const w = blendWeights(wStart, wEnd, t);
    const ao = 0.82 + 0.16 * (0.5 + 0.5 * Math.sin(t * Math.PI * 16));
    for (let j = 0; j <= radialSegs; j++) {
      const ang = (j / radialSegs) * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      positions.push(
        pt.x + (N.x * ca + B.x * sa) * r,
        pt.y + (N.y * ca + B.y * sa) * r,
        pt.z + (N.z * ca + B.z * sa) * r
      );
      uvs.push(j / radialSegs, t);
      colors.push(rgbTint[0] * ao, rgbTint[1] * ao, rgbTint[2] * ao);
      skinIndices.push(...w.indices);
      skinWeights.push(...w.weights);
    }
  }
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + j + 1;
      const d = i * stride + j + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  const raw = new THREE.BufferGeometry();
  raw.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  raw.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  raw.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  raw.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  raw.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  raw.setIndex(indices);
  raw.computeVertexNormals();
  const nonIndexed = raw.toNonIndexed();
  raw.dispose();
  return nonIndexed;
}

function buildTaperedPlumeGeo(
  points: THREE.Vector3[],
  baseR: number,
  tipR: number,
  tubularSegs: number,
  radialSegs: number,
  weight: SkinWeightSpec,
  rootColor: [number, number, number],
  tipColor: [number, number, number],
  flattenX = 0.65
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];
  const stride = radialSegs + 1;

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    const pt = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const radius = THREE.MathUtils.lerp(baseR, tipR, Math.pow(t, 0.78));
    const cr = THREE.MathUtils.lerp(rootColor[0], tipColor[0], t);
    const cg = THREE.MathUtils.lerp(rootColor[1], tipColor[1], t);
    const cb = THREE.MathUtils.lerp(rootColor[2], tipColor[2], t);

    for (let j = 0; j <= radialSegs; j++) {
      const ang = (j / radialSegs) * Math.PI * 2;
      const ca = Math.cos(ang) * flattenX;
      const sa = Math.sin(ang);
      const ridge = 1 + Math.sin(ang * 3) * 0.08;
      positions.push(
        pt.x + (N.x * ca + B.x * sa) * radius * ridge,
        pt.y + (N.y * ca + B.y * sa) * radius * ridge,
        pt.z + (N.z * ca + B.z * sa) * radius * ridge
      );
      uvs.push(j / radialSegs, t);
      colors.push(cr, cg, cb);
      skinIndices.push(...weight.indices);
      skinWeights.push(...weight.weights);
    }
  }
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + j + 1;
      const d = i * stride + j + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  const raw = new THREE.BufferGeometry();
  raw.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  raw.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  raw.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  raw.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  raw.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  raw.setIndex(indices);
  raw.computeVertexNormals();
  const nonIndexed = raw.toNonIndexed();
  raw.dispose();
  return nonIndexed;
}

function appendChainAlongCurve(
  bucket: THREE.BufferGeometry[],
  points: THREE.Vector3[],
  linkCount: number,
  linkRadius: number,
  weight: SkinWeightSpec
): void {
  const curve = new THREE.CatmullRomCurve3(points);
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < linkCount; i++) {
    const t = (i + 0.5) / linkCount;
    const pt = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(up, tangent);
    const twist = new THREE.Quaternion().setFromAxisAngle(tangent, (i % 2) * (Math.PI / 2));
    q.premultiply(twist);
    const m = new THREE.Matrix4().compose(pt, q, new THREE.Vector3(0.76, 1.26, 0.76));
    bucket.push(
      skinStaticPart(new THREE.TorusGeometry(linkRadius, linkRadius * 0.28, 6, 10), m, weight)
    );
  }
}

interface HeadShapeParams {
  skullWidth: number;
  jawWidth: number;
  chinPoint: number;
  cheekSharp: number;
  browHeavy: number;
  noseLength: number;
  occiputBack: number;
  faceLength: number;
  ridgeCount: number;
}

const UNIVERSAL_HEAD_SHAPES: Record<UniversalHeadVariantId, HeadShapeParams> = {
  queen_mohawk: { skullWidth: 0.104, jawWidth: 0.74, chinPoint: 0.019, cheekSharp: 0.017, browHeavy: 0.011, noseLength: 0.02, occiputBack: 0.023, faceLength: 0.138, ridgeCount: 0 },
  liberty_spikes: { skullWidth: 0.106, jawWidth: 0.79, chinPoint: 0.019, cheekSharp: 0.017, browHeavy: 0.013, noseLength: 0.02, occiputBack: 0.022, faceLength: 0.138, ridgeCount: 0 },
  undercut_sweep: { skullWidth: 0.105, jawWidth: 0.78, chinPoint: 0.018, cheekSharp: 0.016, browHeavy: 0.012, noseLength: 0.02, occiputBack: 0.022, faceLength: 0.138, ridgeCount: 0 },
  battle_braids: { skullWidth: 0.105, jawWidth: 0.76, chinPoint: 0.019, cheekSharp: 0.017, browHeavy: 0.012, noseLength: 0.02, occiputBack: 0.023, faceLength: 0.138, ridgeCount: 0 },
  topknot_shave: { skullWidth: 0.108, jawWidth: 0.84, chinPoint: 0.019, cheekSharp: 0.016, browHeavy: 0.015, noseLength: 0.02, occiputBack: 0.022, faceLength: 0.139, ridgeCount: 0 },
  wild_mane: { skullWidth: 0.108, jawWidth: 0.85, chinPoint: 0.018, cheekSharp: 0.015, browHeavy: 0.015, noseLength: 0.021, occiputBack: 0.022, faceLength: 0.139, ridgeCount: 0 },
  chem_dreads: { skullWidth: 0.107, jawWidth: 0.84, chinPoint: 0.017, cheekSharp: 0.016, browHeavy: 0.015, noseLength: 0.02, occiputBack: 0.023, faceLength: 0.139, ridgeCount: 0 },
  biker_quiff: { skullWidth: 0.112, jawWidth: 0.92, chinPoint: 0.02, cheekSharp: 0.015, browHeavy: 0.017, noseLength: 0.021, occiputBack: 0.021, faceLength: 0.14, ridgeCount: 0 },
  scarred_buzzcut: { skullWidth: 0.112, jawWidth: 0.92, chinPoint: 0.02, cheekSharp: 0.015, browHeavy: 0.018, noseLength: 0.021, occiputBack: 0.021, faceLength: 0.14, ridgeCount: 0 },
  muttonchops_vet: { skullWidth: 0.114, jawWidth: 0.94, chinPoint: 0.02, cheekSharp: 0.014, browHeavy: 0.018, noseLength: 0.022, occiputBack: 0.021, faceLength: 0.14, ridgeCount: 0 },
  braided_beard_bare: { skullWidth: 0.12, jawWidth: 0.98, chinPoint: 0.019, cheekSharp: 0.014, browHeavy: 0.02, noseLength: 0.024, occiputBack: 0.021, faceLength: 0.136, ridgeCount: 0 },
  bionic_veteran: { skullWidth: 0.11, jawWidth: 0.88, chinPoint: 0.018, cheekSharp: 0.014, browHeavy: 0.016, noseLength: 0.021, occiputBack: 0.021, faceLength: 0.138, ridgeCount: 0 },
  chem_rebreather: { skullWidth: 0.104, jawWidth: 0.80, chinPoint: 0.013, cheekSharp: 0.014, browHeavy: 0.015, noseLength: 0.015, occiputBack: 0.022, faceLength: 0.136, ridgeCount: 0 },
  skull_mask: { skullWidth: 0.105, jawWidth: 0.78, chinPoint: 0.017, cheekSharp: 0.018, browHeavy: 0.014, noseLength: 0.016, occiputBack: 0.022, faceLength: 0.14, ridgeCount: 0 },
  visor_helm: { skullWidth: 0.11, jawWidth: 0.86, chinPoint: 0.016, cheekSharp: 0.01, browHeavy: 0.013, noseLength: 0.013, occiputBack: 0.024, faceLength: 0.136, ridgeCount: 0 },
  goggled_diadem: { skullWidth: 0.108, jawWidth: 0.84, chinPoint: 0.018, cheekSharp: 0.016, browHeavy: 0.014, noseLength: 0.02, occiputBack: 0.021, faceLength: 0.138, ridgeCount: 0 },
  forge_mohawk: { skullWidth: 0.12, jawWidth: 1.0, chinPoint: 0.022, cheekSharp: 0.016, browHeavy: 0.022, noseLength: 0.02, occiputBack: 0.019, faceLength: 0.142, ridgeCount: 0 },
  butcher_helm: { skullWidth: 0.116, jawWidth: 0.94, chinPoint: 0.017, cheekSharp: 0.013, browHeavy: 0.017, noseLength: 0.015, occiputBack: 0.022, faceLength: 0.14, ridgeCount: 0 },
  squat_beard_helm: { skullWidth: 0.122, jawWidth: 1.02, chinPoint: 0.019, cheekSharp: 0.014, browHeavy: 0.019, noseLength: 0.024, occiputBack: 0.021, faceLength: 0.134, ridgeCount: 0 },
  hooded_cowl: { skullWidth: 0.105, jawWidth: 0.82, chinPoint: 0.017, cheekSharp: 0.016, browHeavy: 0.017, noseLength: 0.019, occiputBack: 0.022, faceLength: 0.14, ridgeCount: 0 },
  shadow_bald_optics: { skullWidth: 0.10, jawWidth: 0.72, chinPoint: 0.022, cheekSharp: 0.02, browHeavy: 0.013, noseLength: 0.02, occiputBack: 0.03, faceLength: 0.148, ridgeCount: 0 },
  hybrid_ridged: { skullWidth: 0.112, jawWidth: 0.86, chinPoint: 0.017, cheekSharp: 0.015, browHeavy: 0.022, noseLength: 0.015, occiputBack: 0.032, faceLength: 0.142, ridgeCount: 5 },
};

/**
 * Builds a high-density 36x28 planar anatomical cranium + jaw + cheekbones + recessed eye sockets
 * + brow ridge + aquiline nose + parted lips aligned to getPortraitFaceTexture (u=0.50, v=0.502).
 */
function buildPlanarAnatomicalHead(
  headCenterY: number,
  headCenterZ: number,
  headScale: number,
  shape: HeadShapeParams,
  radSegs: number,
  latSegs: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  const stride = radSegs + 1;
  const H = shape.faceLength * headScale;
  const W = shape.skullWidth * headScale;
  const headW = makeWeights([['head', 1]]);
  const jawW = makeWeights([['head', 0.9], ['neck', 0.1]]);

  for (let iy = 0; iy <= latSegs; iy++) {
    const v = iy / latSegs;
    const phi = v * Math.PI;
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    const ny = -cosP;

    let y = headCenterY + ny * H;
    const lowerT = Math.max(0, -ny);
    const upperT = Math.max(0, ny);
    const widthCurve =
      sinP *
      (1.0 - lowerT * (1.0 - shape.jawWidth * 0.78) * 0.62) *
      (1.0 - Math.pow(upperT, 3) * 0.14);

    for (let ix = 0; ix <= radSegs; ix++) {
      const u = ix / radSegs;
      const az = (u - 0.5) * Math.PI * 2;
      const sx = Math.sin(az);
      const sz = Math.cos(az);

      const front = Math.max(0, sz);
      const back = Math.max(0, -sz);
      const sideAmt = Math.abs(sx);

      let rx = W * widthCurve;
      let rz = W * 1.08 * sinP;

      const occiputBand = Math.exp(-Math.pow((ny - 0.18) / 0.52, 2));
      rz += back * occiputBand * shape.occiputBack * headScale;

      const templeBand = Math.exp(-Math.pow((ny - 0.25) / 0.32, 2)) * Math.pow(sideAmt, 2.2);
      rx -= templeBand * 0.012 * headScale;

      const cheekBand = Math.exp(-Math.pow((ny + 0.11) / 0.19, 2));
      const cheekAngle = Math.exp(-Math.pow((sideAmt - 0.62) / 0.24, 2)) * Math.max(0, sz + 0.22);
      rx += cheekBand * cheekAngle * shape.cheekSharp * headScale;
      rz += cheekBand * cheekAngle * shape.cheekSharp * 0.85 * headScale;

      const hollowBand = Math.exp(-Math.pow((ny + 0.36) / 0.2, 2));
      const hollowSide = Math.exp(-Math.pow((sideAmt - 0.58) / 0.24, 2)) * front;
      rx -= hollowBand * hollowSide * 0.0095 * headScale;
      rz -= hollowBand * hollowSide * 0.0065 * headScale;

      const jawBand = Math.exp(-Math.pow((ny + 0.56) / 0.22, 2));
      const jawAngle = Math.exp(-Math.pow((sideAmt - 0.72) / 0.22, 2));
      rx += jawBand * jawAngle * 0.008 * shape.jawWidth * headScale;

      const chinBand = Math.exp(-Math.pow((ny + 0.78) / 0.18, 2));
      const chinCenter = Math.pow(front, 6);
      rz += chinBand * chinCenter * shape.chinPoint * headScale;
      if (ny < -0.58 && back > 0.1) {
        rz -= back * Math.min(1, (-ny - 0.58) * 2.4) * 0.036 * headScale;
      }

      // Deepened anatomical orbital eye sockets for 3D inset eyeballs + sculpted eyelids!
      const eyeYDist = (ny - 0.02) / 0.13;
      const eyeL = Math.exp(-(Math.pow((u - 0.443) / 0.034, 2) + eyeYDist * eyeYDist));
      const eyeR = Math.exp(-(Math.pow((u - 0.557) / 0.034, 2) + eyeYDist * eyeYDist));
      const eyeSocket = Math.max(eyeL, eyeR) * front;
      rz -= eyeSocket * 0.021 * headScale;

      // Sculpted supraorbital brow ridge arching cleanly over eye sockets
      const browBand = Math.exp(-Math.pow((ny - 0.21) / 0.095, 2));
      const browSpan = Math.exp(-Math.pow((u - 0.5) / 0.115, 2)) * front;
      const browFurrow = Math.exp(-Math.pow((u - 0.5) / 0.016, 2)) * front;
      rz += browBand * (browSpan * shape.browHeavy * 1.18 - browFurrow * 0.004) * headScale;

      // Defined nasal bridge & base (augmented with 3D sculpted bridge & nostril alae!)
      const noseX = Math.exp(-Math.pow((u - 0.5) / 0.022, 2)) * front;
      const noseBridge = Math.exp(-Math.pow((ny + 0.07) / 0.15, 2));
      const noseTip = Math.exp(-Math.pow((ny + 0.23) / 0.072, 2));
      rz += noseX * (noseBridge * 0.62 + noseTip * 1.05) * shape.noseLength * headScale;
      y -= noseX * noseTip * 0.003 * headScale;

      // Contoured upper/lower lip shelf + philtrum recess
      const mouthX = Math.exp(-Math.pow((u - 0.5) / 0.048, 2)) * front;
      const upperLip = Math.exp(-Math.pow((ny + 0.44) / 0.052, 2));
      const mouthPart = Math.exp(-Math.pow((ny + 0.51) / 0.026, 2));
      const lowerLip = Math.exp(-Math.pow((ny + 0.58) / 0.052, 2));
      const chinSulcus = Math.exp(-Math.pow((ny + 0.67) / 0.04, 2)) * Math.exp(-Math.pow((u - 0.5) / 0.042, 2)) * front;
      rz += mouthX * (upperLip * 0.0095 - mouthPart * 0.0068 + lowerLip * 0.009) * headScale - chinSulcus * 0.0055 * headScale;

      let ridgeBump = 0;
      if (shape.ridgeCount > 0 && ny > 0.24 && front > 0.15) {
        const ridgeWave = Math.pow(Math.max(0, Math.sin((ny - 0.24) * Math.PI * shape.ridgeCount * 2.0)), 2);
        const ridgeSpan = Math.exp(-Math.pow((u - 0.5) / 0.17, 2));
        ridgeBump = ridgeWave * ridgeSpan * 0.013 * headScale;
        rz += ridgeBump;
      }

      const x = sx * rx;
      const z = headCenterZ + sz * rz;

      let ao = 0.94 + ny * 0.06;
      ao -= eyeSocket * 0.24;
      ao -= hollowBand * hollowSide * 0.11;
      ao -= mouthX * mouthPart * 0.16;
      ao -= chinSulcus * 0.12;
      ao += noseX * noseTip * 0.07;
      ao += cheekBand * cheekAngle * 0.06;
      ao += ridgeBump * 4.5;
      ao = THREE.MathUtils.clamp(ao, 0.62, 1.05);

      const w = ny < -0.62 && back > 0.15 ? jawW : headW;
      positions.push(x, y, z);
      uvs.push(u, v);
      colors.push(ao, ao, ao);
      skinIndices.push(...w.indices);
      skinWeights.push(...w.weights);
    }
  }

  for (let iy = 0; iy < latSegs; iy++) {
    for (let ix = 0; ix < radSegs; ix++) {
      const a = iy * stride + ix;
      const b = iy * stride + (ix + 1);
      const c = (iy + 1) * stride + ix;
      const d = (iy + 1) * stride + (ix + 1);
      indices.push(a, b, c, b, d, c);
    }
  }

  const raw = new THREE.BufferGeometry();
  raw.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  raw.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  raw.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  raw.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  raw.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  raw.setIndex(indices);
  raw.computeVertexNormals();
  const nonIndexed = raw.toNonIndexed();
  raw.dispose();
  return nonIndexed;
}

function mergeSkinnedBucket(parts: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (parts.length === 0) return null;
  if (parts.length === 1) return parts[0];
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return merged;
}

export interface SkinnedClothUniforms {
  uClothTime: { value: number };
  uClothWind: { value: number };
  uClothStride: { value: number };
  uClothTurn: { value: number };
  uClothPhase: { value: number };
}

export interface UniversalSkinnedRig {
  bodyPivot: THREE.Group;
  skeleton: THREE.Skeleton;
  bones: Record<SkinnedBoneName, THREE.Bone>;
  skinnedMeshes: THREE.SkinnedMesh[];
  clothUniforms: SkinnedClothUniforms;
  weaponMountRight: THREE.Group;
  weaponMountLeft: THREE.Group;
  backSlingMount: THREE.Group;
  hipHolsterMount: THREE.Group;
  hipSheathMount: THREE.Group;
  config: ResolvedFighterSculptConfig;
  legH: number;
  torsoH: number;
  bootH: number;
  topHeight: number;
  dispose: () => void;
}

/**
 * Builds a pure-skinned 23-bone Heroic 28mm tabletop miniature at 3x triangle density for ANY of
 * the 15 Underhive factions, 7 roles, 4 abhuman types, 4 Spyrer Rigs, and 15 Brute chassis!
 *
 * Key guarantees:
 * - Exact leg kinematic sync (`legH = 0.675 * legRatio`, `thigh = 0.49 * legH`, `shin = 0.42 * legH`,
 *   `ankleY = bootH = 0.105`) so heroic sculpted boots rest dead-flush on y=0.000 AND tactical scatter!
 * - 3x triangle density high-poly anatomical lofts + skinned SculptedGeoBank doubly-curved armor + 5-digit hands.
 * - Dedicated 10th GPU-rippling flowing cloth SkinnedMesh bucket (capes, trenchcoats, rag-skirts, banners).
 */
export function buildUniversalSkinnedRig(
  fighter: SkirmishFighter,
  detailTier: ModelDetailTier = 'standard',
  overrides?: {
    headVariant?: UniversalHeadVariantId;
    equipment?: Partial<ModularEquipmentFlags>;
    biomeId?: SectorBiomeId;
    variantSeed?: number;
  }
): UniversalSkinnedRig {
  const cfg = resolveFighterSculptConfig(fighter, overrides);
  if (hasBakedSculpt(fighter, cfg)) {
    const headPick = overrides?.headVariant
      ? Object.keys(UNIVERSAL_HEAD_SHAPES).indexOf(overrides.headVariant)
      : undefined;
    return buildBakedRig(fighter, cfg, detailTier, headPick);
  }
  const p = cfg.proportions;
  const prof = cfg.profile;
  const geos = getSculptGeo(detailTier);
  const surf = getSurfaceTextureBank();
  const biomeId = overrides?.biomeId;
  const biomeProfile = getBiomeProfile(biomeId);

  const isLow = detailTier === 'low';
  const isHigh = detailTier === 'high';
  // 3x triangle density radial/vertical resolution targets
  const radMain = isLow ? 16 : isHigh ? 36 : 28;
  const radLimb = isLow ? 12 : isHigh ? 24 : 18;
  const torsoSteps = isLow ? 14 : isHigh ? 28 : 22;
  const legSteps = isLow ? 12 : isHigh ? 24 : 18;
  const armSteps = isLow ? 12 : isHigh ? 22 : 16;

  const bodyPivot = new THREE.Group();
  bodyPivot.name = `SkinnedMini_${cfg.houseId}_${cfg.role}`;

  // --- 1. EXACT LEGACY-LOCKED HEROIC 28mm DIMENSION LADDER & 23-BONE SKELETON ---
  // Baking heroic widthScale into horizontal bone spans & body radii keeps uniform root scaling
  // so held weapons and base scatter NEVER distort!
  const wBake = Math.pow(cfg.widthScale, 0.45);
  const legH = 0.675 * p.legRatio;
  const torsoH = 0.455 * p.torsoRatio;
  const thighLen = legH * 0.49;
  const shinLen = legH * 0.42;
  const bootH = 0.105;
  const hipDropY = 0.02;

  // Guarantees footLPt.y === footRPt.y === bootH (0.105) for EVERY faction/Squat/Goliath/Brute!
  const pelvisY = hipDropY + thighLen + shinLen + bootH;

  const hipSpan = 0.100 * p.hipWidth * wBake;
  const chestHalfWPre = 0.184 * p.chestWidth * wBake;
  const armTPre = Math.pow(p.armThickness, 0.88) * Math.pow(cfg.widthScale, 0.20);
  // Lock shoulder joint tightly to the lateral ribcage shelf so arms sit WELDED into the torso across every build!
  const shoulderSpan = Math.min(0.202 * p.shoulderSpan * wBake, chestHalfWPre + 0.036 * armTPre);
  const upperArmLen = 0.265 * p.torsoRatio;
  const forearmLen = 0.245 * p.torsoRatio;

  const spineRelY = 0.058 * p.torsoRatio;
  const chestRelY = torsoH * 0.44;
  const neckRelY = torsoH * 0.50;
  const headRelY = 0.095 * p.headScale;
  const hunchZ = p.hunch * 0.17;

  const bones = {} as Record<SkinnedBoneName, THREE.Bone>;
  for (const name of BONE_ORDER) {
    const b = new THREE.Bone();
    b.name = name;
    bones[name] = b;
  }

  bones.pelvis.position.set(0, pelvisY, 0);
  bones.spine.position.set(0, spineRelY, 0);
  bones.chest.position.set(0, chestRelY, hunchZ * 0.35);
  bones.neck.position.set(0, neckRelY, hunchZ * 0.65);
  bones.head.position.set(0, headRelY, hunchZ * 0.25);

  const clavX = shoulderSpan * 0.36;
  const shOffX = shoulderSpan * 0.64;
  const shY = torsoH * 0.39;

  bones.clavicleL.position.set(-clavX, shY, -0.006);
  bones.upperArmL.position.set(-shOffX, -0.008, -0.002);
  bones.forearmL.position.set(-0.010 * p.armThickness, -upperArmLen, 0);
  bones.handL.position.set(0.004, -forearmLen, 0.006);

  bones.clavicleR.position.set(clavX, shY, -0.006);
  bones.upperArmR.position.set(shOffX, -0.008, -0.002);
  bones.forearmR.position.set(0.010 * p.armThickness, -upperArmLen, 0);
  bones.handR.position.set(-0.004, -forearmLen, 0.006);

  bones.thighL.position.set(-hipSpan, -hipDropY, 0);
  bones.shinL.position.set(0, -thighLen, 0.006);
  bones.footL.position.set(0, -shinLen, -0.006);

  bones.thighR.position.set(hipSpan, -hipDropY, 0);
  bones.shinR.position.set(0, -thighLen, 0.006);
  bones.footR.position.set(0, -shinLen, -0.006);

  // 4 Dynamic Cloth Tail Bones for gravity-true capes, trenchcoats, rag-skirts, tabards & banners!
  bones.capeUpper.position.set(0, torsoH * 0.44, -0.105 * p.chestDepth);
  bones.capeLower.position.set(0, -0.34, -0.04);
  bones.coatTailL.position.set(-hipSpan * 0.9, 0.04, 0);
  bones.coatTailR.position.set(hipSpan * 0.9, 0.04, 0);

  bones.pelvis.add(bones.spine, bones.thighL, bones.thighR, bones.coatTailL, bones.coatTailR);
  bones.spine.add(bones.chest);
  bones.chest.add(bones.neck, bones.clavicleL, bones.clavicleR, bones.capeUpper);
  bones.capeUpper.add(bones.capeLower);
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

  bodyPivot.add(bones.pelvis);
  bodyPivot.updateMatrixWorld(true);

  const wp = (name: SkinnedBoneName) => {
    const v = new THREE.Vector3();
    bones[name].getWorldPosition(v);
    return v;
  };

  const pelvisPt = wp('pelvis');
  const spinePt = wp('spine');
  const chestPt = wp('chest');
  const neckPt = wp('neck');
  const headPt = wp('head');
  const shLPt = wp('upperArmL');
  const elbLPt = wp('forearmL');
  const handLPt = wp('handL');
  const shRPt = wp('upperArmR');
  const elbRPt = wp('forearmR');
  const handRPt = wp('handR');
  const hipLPt = wp('thighL');
  const kneeLPt = wp('shinL');
  const footLPt = wp('footL');
  const hipRPt = wp('thighR');
  const kneeRPt = wp('shinR');
  const footRPt = wp('footR');

  const skeleton = new THREE.Skeleton(BONE_ORDER.map((n) => bones[n]));

  // --- 2. MATERIAL BUCKETS (10 Shared PBR Materials + 'Eavy Metal Paint Shader + GPU Cloth Wave) ---
  const clothUniforms: SkinnedClothUniforms = {
    uClothTime: { value: 0 },
    uClothWind: { value: isLow ? 0.0 : 0.24 },
    uClothStride: { value: 0 },
    uClothTurn: { value: 0 },
    uClothPhase: { value: (cfg.seed % 360) * 0.01745 },
  };

  const [grimeR, grimeG, grimeB] = biomeProfile.grimeHex;
  const grimeVecLiteral = `vec3(${grimeR.toFixed(3)}, ${grimeG.toFixed(3)}, ${grimeB.toFixed(3)})`;
  const wearLevel = Math.min(1.0, 0.28 + cfg.battleScarLevel * 0.22 + cfg.variance.wearDelta);
  const isPlayerTeam = fighter.team === 'player';
  const teamRimHigh = isPlayerTeam ? 'vec3(1.00, 0.80, 0.42)' : 'vec3(1.00, 0.42, 0.46)';
  const teamRimLow = isPlayerTeam ? 'vec3(0.36, 0.72, 0.96)' : 'vec3(0.62, 0.28, 0.42)';

  const applySkinnedPaintShader = (
    mat: THREE.MeshStandardMaterial,
    zenStrength = 0.46,
    edgeStrength = 0.64,
    rimStrength = 0.34,
    isMetallicWear = false,
    isFlowingCloth = false
  ): THREE.MeshStandardMaterial => {
    mat.vertexColors = true;
    const teamTag = isPlayerTeam ? 'p' : 'r';
    const tierTag = isLow ? 'lo' : 'hi';
    const metalTag = isMetallicWear ? 'm' : 'n';
    const clothTag = isFlowingCloth && !isLow ? 'cloth' : 'rigid';
    const wearTag = Math.round(wearLevel * 10);
    const biomeTag = biomeId ?? 'def';
    const key = `skinned_paint_v7_${tierTag}_${teamTag}_${metalTag}_${clothTag}_${wearTag}_${biomeTag}_${Math.round(zenStrength * 100)}_${Math.round(edgeStrength * 100)}_${Math.round(rimStrength * 100)}`;
    mat.customProgramCacheKey = () => key;
    mat.onBeforeCompile = (shader) => {
      const enableClothWave = isFlowingCloth && !isLow;
      if (enableClothWave) {
        shader.uniforms.uClothTime = clothUniforms.uClothTime;
        shader.uniforms.uClothWind = clothUniforms.uClothWind;
        shader.uniforms.uClothStride = clothUniforms.uClothStride;
        shader.uniforms.uClothTurn = clothUniforms.uClothTurn;
        shader.uniforms.uClothPhase = clothUniforms.uClothPhase;
      }

      const clothUniformDecl = enableClothWave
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
${clothUniformDecl}
varying vec3 vMiniWorldNormal;
varying vec3 vMiniViewPos;
varying float vMiniWorldY;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
vMiniWorldNormal = normalize((modelMatrix * vec4(objectNormal, 0.0)).xyz);
vMiniViewPos = -mvPosition.xyz;
vMiniWorldY = (modelMatrix * vec4(transformed, 1.0)).y - modelMatrix[3].y;`
        );

      if (enableClothWave) {
        shader.vertexShader = shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
{
  float clothFlow = clamp(1.0 - uv.y, 0.0, 1.0);
  float clothFlowSq = clothFlow * clothFlow;
  float speedBoost = 1.0 + uClothStride * 1.45;
  float cPhase = uClothTime * (3.1 * speedBoost) + uClothPhase + position.x * 8.4 - position.y * 6.2;
  float w1 = sin(cPhase);
  float w2 = sin(cPhase * 1.85 + 1.3 + position.x * 5.2 + position.z * 7.0) * 0.48;
  float gust = (0.58 + 0.42 * sin(uClothTime * 1.35 + uClothPhase * 1.9)) * max(0.32, uClothWind);
  float cAmp = (0.042 * gust + 0.068 * uClothStride) * clothFlowSq;
  // Traveling wind ripple + rearward stride billow + centrifugal turn-banking whip!
  transformed.z += (w1 + w2) * cAmp - uClothStride * 0.072 * clothFlowSq;
  transformed.x += (w1 * 0.52 + w2 * 0.38) * cAmp + uClothTurn * 0.135 * clothFlowSq;
  transformed.y += (abs(w1) * 0.24 + uClothStride * 0.28) * cAmp;
}`
        );
      }

      const wearEdgeBoost = (0.24 + wearLevel * 0.22).toFixed(3);
      const grimeStrength = (0.22 + wearLevel * 0.16).toFixed(3);
      const edgeTintCode = isMetallicWear
        ? `diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.55 + vec3(0.07, 0.07, 0.065), clamp(edgeHighlight * ${wearEdgeBoost} * 2.0, 0.0, 0.75));`
        : `diffuseColor.rgb += diffuseColor.rgb * edgeHighlight * 0.45;`;

      const colorSnippet = isLow
        ? `#include <color_fragment>
{
  vec3 miniWN = normalize(vMiniWorldNormal);
  float zen = clamp(miniWN.y * 0.5 + 0.5, 0.0, 1.0);
  float zenMul = mix(1.0 - ${zenStrength.toFixed(3)} * 0.50, 1.0 + ${zenStrength.toFixed(3)} * 0.34, smoothstep(0.14, 0.90, zen));
  float deckH = max(0.0, vMiniWorldY);
  float bootGrime = (1.0 - smoothstep(0.02, 0.36, deckH)) * ${grimeStrength};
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
  float miniFacing = clamp(abs(dot(normalize(vNormal), normalize(vMiniViewPos))), 0.0, 1.0);
  float edgeHighlight = smoothstep(0.20, 0.70, curv) * smoothstep(0.30, 0.62, miniFacing) * ${edgeStrength.toFixed(3)} * (0.35 + 0.65 * zen);
  miniEdgeChip = edgeHighlight;
  float cavityShade = smoothstep(0.04, 0.32, curv) * (1.0 - zen) * ${edgeStrength.toFixed(3)} * 0.48;
  diffuseColor.rgb = mix(diffuseColor.rgb * zenMul, diffuseColor.rgb * vec3(0.32, 0.26, 0.22), clamp(cavityShade, 0.0, 0.68));
  ${edgeTintCode}
  float deckH = max(0.0, vMiniWorldY);
  miniBootGrime = (1.0 - smoothstep(0.02, 0.34, deckH)) * ${grimeStrength} * (0.65 + 0.35 * (1.0 - zen));
  diffuseColor.rgb = mix(diffuseColor.rgb, ${grimeVecLiteral}, clamp(miniBootGrime, 0.0, 0.52));
}`;

      const roughSnippet = isLow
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
  float miniRim = pow(rimDot, 3.5) * ${(rimStrength * 0.3).toFixed(3)};
  gl_FragColor.rgb += mix(${teamRimLow}, ${teamRimHigh}, clamp(vMiniWorldNormal.y * 0.5 + 0.5, 0.0, 1.0)) * miniRim;
}
#include <dithering_fragment>`
        );
    };
    return mat;
  };

  const isCleanMetal = cfg.houseId === 'spyrers' || cfg.houseId === 'enforcers' || cfg.houseId === 'vansaar';
  const skinMat = applySkinnedPaintShader(
    new THREE.MeshStandardMaterial({
      color: cfg.skinHex,
      roughness: 0.66,
      metalness: 0.02,
    }),
    0.34,
    0.22,
    0.26,
    false,
    false
  );

  const faceTex = getPortraitFaceTexture(
    cfg.houseId,
    cfg.skinHex,
    cfg.hairHex,
    cfg.accentHex,
    cfg.seed % 6,
    detailTier,
    cfg.battleScarLevel
  );
  const headMat = applySkinnedPaintShader(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: faceTex,
      roughness: 0.62,
      metalness: 0.03,
    }),
    0.28,
    0.2,
    0.22,
    false,
    false
  );

  const armorMat = applySkinnedPaintShader(
    new THREE.MeshStandardMaterial({
      color: cfg.armorHex,
      map: surf.armorMap,
      normalMap: surf.armorNormal,
      roughnessMap: surf.armorRoughness,
      normalScale: new THREE.Vector2(isCleanMetal ? 0.4 : 0.6, isCleanMetal ? 0.4 : 0.6),
      roughness: THREE.MathUtils.clamp(prof.armorRoughness + 0.34, 0.6, 0.86),
      metalness: prof.armorMetalness * 0.28,
    }),
    0.48,
    0.78,
    0.36,
    true,
    false
  );

  const clothMat = applySkinnedPaintShader(
    new THREE.MeshStandardMaterial({
      color: cfg.clothHex,
      map: surf.fabricMap,
      normalMap: surf.fabricNormal,
      roughnessMap: surf.fabricRoughness,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughness: 0.88,
      metalness: 0.04,
    }),
    0.42,
    0.44,
    0.3,
    false,
    false
  );

  const clothFlowMat = applySkinnedPaintShader(
    new THREE.MeshStandardMaterial({
      color: cfg.clothHex,
      map: surf.fabricMap,
      normalMap: surf.fabricNormal,
      roughnessMap: surf.fabricRoughness,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughness: 0.86,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
    0.44,
    0.48,
    0.32,
    false,
    true
  );

  const leatherMat = applySkinnedPaintShader(
    new THREE.MeshStandardMaterial({
      color: prof.leatherHex,
      map: surf.leatherMap,
      normalMap: surf.leatherNormal,
      roughnessMap: surf.leatherRoughness,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughness: 0.72,
      metalness: 0.08,
    }),
    0.44,
    0.58,
    0.3,
    false,
    false
  );

  const steelMat = applySkinnedPaintShader(
    new THREE.MeshStandardMaterial({
      color: 0x7a8594,
      map: surf.armorMap,
      normalMap: surf.armorNormal,
      roughnessMap: surf.armorRoughness,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughness: 0.52,
      metalness: 0.62,
    }),
    0.48,
    0.74,
    0.34,
    true,
    false
  );

  const trimMat = applySkinnedPaintShader(
    new THREE.MeshStandardMaterial({
      color: cfg.trimHex,
      map: surf.armorMap,
      normalMap: surf.armorNormal,
      roughnessMap: surf.armorRoughness,
      normalScale: new THREE.Vector2(0.82, 0.82),
      roughness: 0.52,
      metalness: 0.5,
    }),
    0.48,
    0.72,
    0.34,
    true,
    false
  );

  const accentMat = new THREE.MeshStandardMaterial({
    color: cfg.accentHex,
    emissive: new THREE.Color(cfg.accentHex),
    emissiveIntensity: 0.85,
    roughness: 0.22,
    metalness: 0.2,
    vertexColors: true,
  });

  const hairMat = applySkinnedPaintShader(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.62,
      metalness: 0.05,
    }),
    0.38,
    0.46,
    0.34,
    false,
    false
  );

  const buckets: SkinnedMaterialBuckets = {
    skin: [],
    armor: [],
    cloth: [],
    clothFlow: [],
    leather: [],
    steel: [],
    trim: [],
    accent: [],
    hair: [],
  };

  // --- 3. REFINED ANATOMICAL TORSO + PELVIS + NECK LOFT (NATURAL S-CURVE, ATHLETIC V-TAPER) ---
  const chestHalfW = 0.184 * p.chestWidth * wBake;
  const chestDepth = 0.118 * p.chestDepth * wBake;
  const ribHalfW = Math.max(chestHalfW * 0.98, shoulderSpan * 0.84);
  // Keep the waist in proportion to the ribcage so wide builds do not taper to a point
  const waistHalfW = Math.max(0.126 * p.waistWidth * wBake, ribHalfW * (p.bustCurve > 0.4 ? 0.64 : 0.72));
  const hipHalfW = 0.142 * p.hipWidth * wBake;
  const neckR = 0.059 * p.neckThickness * Math.pow(wBake, 0.62);

  const torsoRings: LoftRing[] = [];
  const pelvisBotY = pelvisPt.y - 0.064;
  const neckTopY = headPt.y - 0.028 * p.headScale;

  for (let i = 0; i <= torsoSteps; i++) {
    const t = i / torsoSteps; // 0 = pelvis base -> 0.18 iliac hip -> 0.30 waist -> 0.74 high lats/clavicles -> 1.0 neck
    const cy = THREE.MathUtils.lerp(pelvisBotY, neckTopY, t);
    // Natural anatomical S-curve spine: subtle glute fullness -> lumbar lordosis -> thoracic chest -> neck!
    const sCurveZ =
      -0.01 * Math.sin(Math.min(1, t / 0.22) * Math.PI) +
      0.015 * Math.sin(THREE.MathUtils.clamp((t - 0.18) / 0.3, 0, 1) * Math.PI) +
      0.008 * Math.sin(THREE.MathUtils.clamp((t - 0.5) / 0.34, 0, 1) * Math.PI);
    const cz = THREE.MathUtils.lerp(pelvisPt.z, neckPt.z, Math.pow(t, 1.25)) + sCurveZ;

    let rx: number;
    let rz: number;
    let weight: SkinWeightSpec;
    if (t < 0.18) {
      // Smooth hip-socket to iliac crest taper (eliminates diaper-pelvis bulge!)
      const u = t / 0.18;
      rx = THREE.MathUtils.lerp(hipHalfW * 0.80, hipHalfW * 1.02, Math.sin(u * Math.PI * 0.52));
      rz = THREE.MathUtils.lerp(chestDepth * 0.70, chestDepth * 0.82, Math.sin(u * Math.PI * 0.55));
      weight = makeWeights([['pelvis', 1]]);
    } else if (t < 0.34) {
      // Clean athletic oblique waist pinch
      const u = (t - 0.18) / 0.16;
      const smoothU = u * u * (3 - 2 * u);
      rx = THREE.MathUtils.lerp(hipHalfW * 1.02, waistHalfW, smoothU);
      rz = THREE.MathUtils.lerp(chestDepth * 0.82, chestDepth * 0.76, smoothU);
      weight = blendWeights(makeWeights([['pelvis', 0.85], ['spine', 0.15]]), makeWeights([['pelvis', 0.3], ['spine', 0.7]]), smoothU);
    } else if (t < 0.79) {
      // High athletic V-taper ribcage widening cleanly up into the lateral shoulder-lat shelf!
      const u = (t - 0.34) / 0.45;
      const vTaper = Math.sin(Math.pow(u, 0.95) * Math.PI * 0.54);
      rx = THREE.MathUtils.lerp(waistHalfW, ribHalfW, vTaper);
      rz = THREE.MathUtils.lerp(chestDepth * 0.76, chestDepth * 1.04, Math.sin(Math.pow(u, 0.74) * Math.PI * 0.64));
      weight =
        u < 0.42
          ? blendWeights(makeWeights([['pelvis', 0.25], ['spine', 0.75]]), makeWeights([['spine', 0.45], ['chest', 0.55]]), u / 0.42)
          : blendWeights(makeWeights([['spine', 0.45], ['chest', 0.55]]), makeWeights([['chest', 0.96], ['spine', 0.04]]), (u - 0.42) / 0.58);
    } else if (t < 0.90) {
      // Broad muscular trapezius shoulder-to-neck slope bridging smoothly over clavicles
      const u = (t - 0.79) / 0.11;
      const trapCurve = Math.pow(u, 0.84);
      rx = THREE.MathUtils.lerp(ribHalfW * 0.95, neckR * 1.16, trapCurve);
      rz = THREE.MathUtils.lerp(chestDepth * 0.88, neckR * 1.05, trapCurve);
      weight = blendWeights(makeWeights([['chest', 0.92], ['neck', 0.08]]), makeWeights([['chest', 0.3], ['neck', 0.7]]), u);
    } else {
      // Athletic cylindrical neck column into skull base
      const u = (t - 0.89) / 0.11;
      rx = THREE.MathUtils.lerp(neckR * 1.12, neckR * 0.95, u);
      rz = THREE.MathUtils.lerp(neckR * 1.02, neckR * 0.94, u);
      weight = blendWeights(makeWeights([['neck', 0.86], ['chest', 0.14]]), makeWeights([['head', 0.78], ['neck', 0.22]]), u);
    }

    torsoRings.push({
      cx: 0,
      cy,
      cz,
      rx,
      rz,
      v: t,
      weight,
      profileFn: (theta) => {
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta); // +1 = front (+Z), -1 = back (-Z)
        const front = Math.max(0, sinT);
        const back = Math.max(0, -sinT);
        const side = Math.abs(cosT);
        let drx = 0;
        let drz = 0;
        let ao = 0.95;

        // Broad sculpted upper ribcage / pectoral plane (more squared athletic chest, not tubular!)
        if (t > 0.44 && t < 0.80) {
          const chestBell = Math.sin(((t - 0.44) / 0.36) * Math.PI);
          // Squared lateral shoulder-lat shelf
          drx += chestBell * Math.pow(side, 2.2) * 0.012 * p.chestWidth;
          if (front > 0.08) {
            const pecSep = Math.sin(Math.min(Math.PI, Math.abs(cosT) * 2.15));
            const sternDip = Math.exp(-Math.pow(cosT / 0.22, 2));
            const pecStrength = p.bustCurve > 0.4 ? 0.025 * p.bustCurve : 0.018 * p.chestDepth;
            drz += pecStrength * chestBell * front * (0.64 + 0.62 * pecSep - sternDip * 0.62);
            ao -= sternDip * chestBell * front * 0.24;
          }
        }

        // Glute contour on rear pelvis (t < 0.24)
        if (t > 0.03 && t < 0.24 && back > 0.12) {
          const gluteEnv = Math.sin(((t - 0.03) / 0.21) * Math.PI);
          const gluteSplit = Math.exp(-Math.pow(cosT / 0.22, 2));
          drz += gluteEnv * back * (0.018 - gluteSplit * 0.014) * p.hipWidth;
          ao -= gluteSplit * gluteEnv * back * 0.22;
        }

        // Subtle sculpted abs & oblique taper
        if (t > 0.22 && t < 0.48 && front > 0.15) {
          const abEnv = Math.sin(((t - 0.22) / 0.26) * Math.PI);
          const abRip = 0.5 + 0.5 * Math.sin((t - 0.22) * Math.PI * 7);
          const lineaAlba = Math.exp(-Math.pow(cosT / 0.18, 2));
          drz += 0.006 * abEnv * front * (abRip - lineaAlba * 0.45);
          ao -= ((1 - abRip) * 0.07 + lineaAlba * 0.08) * abEnv * front;
        }

        // Dorsal spinal furrow & scapulae planes
        if (t > 0.22 && t < 0.80 && back > 0.12) {
          const backEnv = Math.sin(((t - 0.22) / 0.58) * Math.PI);
          const spineDip = Math.exp(-Math.pow(cosT / 0.20, 2));
          const scapPeak = Math.exp(-Math.pow((Math.abs(cosT) - 0.55) / 0.24, 2));
          drz += backEnv * back * (scapPeak * 0.009 - spineDip * 0.014);
          ao -= spineDip * backEnv * back * 0.24;
        }

        // Clavicle ridge & sternocleidomastoid tendons at neck base
        if (t > 0.82 && front > 0.15) {
          const tend = Math.exp(-Math.pow((Math.abs(cosT) - 0.46) / 0.19, 2));
          drz += tend * 0.006 * front;
          ao -= (1 - side) * 0.1;
        }
        return { drx, drz, ao };
      },
    });
  }

  const torsoSampler = createLoftSurfaceSampler(torsoRings);

  const torsoBucket =
    cfg.sculptId === 'kiln_warden'
      ? buckets.cloth
      : cfg.houseId === 'escher' && !cfg.equipment.heavyCarapace
      ? buckets.leather
      : cfg.houseId === 'vansaar' || cfg.houseId === 'spyrers'
      ? buckets.armor
      : cfg.houseId === 'goliath' || cfg.houseId === 'corpsegrinder'
      ? buckets.skin
      : buckets.cloth;

  // CRITICAL: Pelvis / groin / glutes below the beltline ALWAYS render in trousers/leather breeches (NEVER bare skin!),
  // eliminating any naked-groin/butt appearance on Goliath, Corpse Grinder, and Brute builds!
  const pelvisBucket =
    cfg.houseId === 'vansaar' || cfg.houseId === 'spyrers' || cfg.houseId === 'squats'
      ? buckets.armor
      : cfg.houseId === 'goliath' || cfg.houseId === 'corpsegrinder' || cfg.houseId === 'escher' || cfg.role === 'Brute'
      ? buckets.leather
      : buckets.cloth;

  if (torsoBucket === pelvisBucket) {
    torsoBucket.push(buildWeightedLoft(torsoRings, radMain, true, true, [1, 1, 1]));
  } else {
    let splitIdx = torsoRings.findIndex((r) => r.v >= 0.22);
    if (splitIdx < 2) splitIdx = Math.min(torsoRings.length - 2, 3);
    const pelvisRings = torsoRings.slice(0, splitIdx + 1);
    const upperTorsoRings = torsoRings.slice(splitIdx);
    // Slightly fuller trouser/breech wrap over the lower pelvis & glutes for solid tabletop clothing mass
    const clothedPelvisRings = pelvisRings.map((r) => ({
      ...r,
      rx: r.rx + 0.0055,
      rz: r.rz + 0.0065,
    }));
    pelvisBucket.push(buildWeightedLoft(clothedPelvisRings, radMain, true, false, [0.92, 0.90, 0.88]));
    torsoBucket.push(buildWeightedLoft(upperTorsoRings, radMain, false, true, [1, 1, 1]));
  }

  // Neck skin collar (if torso bucket was cloth/armor/leather, add dedicated continuous neck skin tube)
  if (torsoBucket !== buckets.skin) {
    const neckOnlyRings = torsoRings
      .filter((r) => r.v >= 0.84)
      .map((r) => ({ ...r, rx: r.rx + 0.0018, rz: r.rz + 0.0018 }));
    if (neckOnlyRings.length >= 2) {
      buckets.skin.push(buildWeightedLoft(neckOnlyRings, Math.max(12, radLimb), false, true, [1, 1, 1]));
    }
  }

  // --- 4. REFINED ANATOMICAL LEGS (GLUTE-THIGH SWEEP -> QUAD TEARDROP -> PATELLA -> SPLIT CALF -> ACHILLES) ---
  const legT = p.legThickness * Math.pow(cfg.widthScale, 0.24);
  const legBucket =
    cfg.houseId === 'vansaar' || cfg.houseId === 'spyrers' || cfg.houseId === 'squats'
      ? buckets.armor
      : cfg.houseId === 'escher'
      ? buckets.leather
      : buckets.cloth;

  const legRingsMap: Record<'-1' | '1', LoftRing[]> = { '-1': [], '1': [] };

  ([-1, 1] as const).forEach((side) => {
    const hipPt = side < 0 ? hipLPt : hipRPt;
    const kneePt = side < 0 ? kneeLPt : kneeRPt;
    const footPt = side < 0 ? footLPt : footRPt;
    const thighBone: SkinnedBoneName = side < 0 ? 'thighL' : 'thighR';
    const shinBone: SkinnedBoneName = side < 0 ? 'shinL' : 'shinR';
    const footBone: SkinnedBoneName = side < 0 ? 'footL' : 'footR';
    const isBionicLeg = side === 1 && cfg.bionicRightLeg;

    const rings: LoftRing[] = [];
    for (let i = 0; i <= legSteps; i++) {
      const t = i / legSteps; // 0 = upper hip socket -> 0.54 = knee -> 1.0 = ankle inside boot collar!
      let cx: number;
      let cy: number;
      let cz: number;
      let rx: number;
      let rz: number;
      let weight: SkinWeightSpec;

      if (t <= 0.54) {
        const u = t / 0.54;
        // Subtle natural Q-angle & anterior femoral bow
        cx = THREE.MathUtils.lerp(hipPt.x, kneePt.x, u) + side * Math.sin(u * Math.PI) * 0.005 * legT;
        cy = THREE.MathUtils.lerp(hipPt.y + 0.026, kneePt.y, u);
        cz = THREE.MathUtils.lerp(hipPt.z, kneePt.z, u) + Math.sin(u * Math.PI) * 0.008 * legT;
        const quadEnv = Math.sin(Math.pow(u, 0.72) * Math.PI) * 1.5;
        const kneePinch = Math.exp(-Math.pow((u - 1.0) / 0.16, 2)) * 0.011;
        rx = (0.084 * (1 - u * 0.34) + quadEnv * 0.011 - kneePinch) * legT;
        rz = (0.090 * (1 - u * 0.33) + quadEnv * 0.015 - kneePinch * 0.6) * legT;
        if (u < 0.28) {
          weight = blendWeights(makeWeights([['pelvis', 0.68], [thighBone, 0.32]]), makeWeights([[thighBone, 1]]), u / 0.28);
        } else if (u > 0.78) {
          weight = blendWeights(makeWeights([[thighBone, 1]]), makeWeights([[thighBone, 0.5], [shinBone, 0.5]]), (u - 0.78) / 0.22);
        } else {
          weight = makeWeights([[thighBone, 1]]);
        }
      } else {
        const u = (t - 0.54) / 0.46;
        cx = THREE.MathUtils.lerp(kneePt.x, footPt.x, u);
        cy = THREE.MathUtils.lerp(kneePt.y, footPt.y - 0.016, u);
        cz = THREE.MathUtils.lerp(kneePt.z, footPt.z, u) - Math.sin(u * Math.PI) * 0.006 * legT;
        // Asymmetrical high-peaked gastrocnemius calf tapering cleanly into lean Achilles ankle!
        const calfBell = Math.sin(Math.pow(u, 0.62) * Math.PI);
        const ankleTaper = Math.pow(u, 1.35);
        rx = (0.056 * (1 - ankleTaper * 0.36) + calfBell * 0.020) * legT;
        rz = (0.059 * (1 - ankleTaper * 0.34) + calfBell * 0.027) * legT;
        if (u < 0.22) {
          weight = blendWeights(makeWeights([[thighBone, 0.5], [shinBone, 0.5]]), makeWeights([[shinBone, 1]]), u / 0.22);
        } else if (u > 0.82) {
          weight = blendWeights(makeWeights([[shinBone, 1]]), makeWeights([[shinBone, 0.32], [footBone, 0.68]]), (u - 0.82) / 0.18);
        } else {
          weight = makeWeights([[shinBone, 1]]);
        }
      }

      rings.push({
        cx,
        cy,
        cz,
        rx: isBionicLeg ? rx * 0.82 : rx,
        rz: isBionicLeg ? rz * 0.82 : rz,
        v: t,
        weight,
        profileFn: (theta) => {
          const sinT = Math.sin(theta); // +1 front, -1 back
          const cosT = Math.cos(theta);
          let drx = 0;
          let drz = 0;
          let ao = 0.95;
          // Anterior quadriceps teardrop above knee
          if (t > 0.22 && t < 0.50 && sinT > 0.2) {
            const qPeak = Math.sin(((t - 0.22) / 0.28) * Math.PI);
            drz += qPeak * 0.010 * sinT * legT;
          }
          // Sculpted patella kneecap + rear popliteal hollow
          const kneeNear = Math.exp(-Math.pow((t - 0.54) / 0.055, 2));
          if (sinT > 0.25) drz += kneeNear * 0.013 * sinT * legT;
          if (sinT < -0.25) {
            drz -= kneeNear * 0.008 * -sinT * legT;
            ao -= kneeNear * 0.14;
          }
          // Subtle anterior tibial crest ridge + split gastrocnemius calf heads
          if (t > 0.58 && t < 0.88) {
            const calfPeak = Math.sin(((t - 0.58) / 0.30) * Math.PI);
            if (sinT > 0.55) {
              drz += calfPeak * 0.005 * Math.pow(sinT, 2) * legT;
            }
            if (sinT < -0.2) {
              const split = Math.exp(-Math.pow(cosT / 0.24, 2));
              drz += calfPeak * (0.015 * -sinT - split * 0.006) * legT;
              ao -= split * calfPeak * 0.18;
            }
            // Slight lateral calf sweep
            if (cosT * side > 0.3) drx += calfPeak * 0.005 * legT;
          }
          // Lateral IT-band thigh sulcus
          if (t > 0.14 && t < 0.48) {
            const sul = Math.exp(-Math.pow((cosT * side - 0.9) / 0.2, 2));
            ao -= sul * 0.1;
          }
          return { drx, drz, ao };
        },
      });
    }

    legRingsMap[side < 0 ? '-1' : '1'] = rings;

    (isBionicLeg ? buckets.steel : legBucket).push(
      buildWeightedLoft(rings, radLimb, true, true, isBionicLeg ? [0.92, 0.95, 1.0] : [1, 1, 1])
    );

    // Mount FULL HEROIC 28mm SCULPTED BOOT anchored at exact y = 0.000!
    appendHeroicSculptedBoot(footPt, side, cfg, geos, buckets, {
      makeWeights,
      blendWeights,
      skinStaticPart,
      skinFlowClothPart,
      buildConformalArmorShell,
      buildSculptedClothSheet,
      buildRibbedHoseGeo,
      buildTaperedPlumeGeo,
      appendChainAlongCurve,
      makeBevelPlate,
    });
  });

  const legLSampler = createLoftSurfaceSampler(legRingsMap['-1']);
  const legRSampler = createLoftSurfaceSampler(legRingsMap['1']);

  // --- 5. ANATOMICAL HEROIC ARMS (COMPACT ROUNDED DELTOID -> FULL CYLINDRICAL BICEP/TRICEP -> SUBSTANTIAL ELBOW -> CLEAN FOREARM) ---
  // Preserves each faction's true heroic muscularity while eliminating the inverted-triangle "ham-arm" flare & elbow pinch!
  const armT = Math.pow(p.armThickness, 0.88) * Math.pow(cfg.widthScale, 0.20);
  const defaultArmBucket = cfg.sculptId === 'kiln_warden'
    ? buckets.cloth
    : prof.bareArms
    ? buckets.skin
    : cfg.houseId === 'vansaar' || cfg.houseId === 'spyrers' || cfg.houseId === 'enforcers' || cfg.houseId === 'squats'
    ? buckets.armor
    : buckets.cloth;

  const armRingsMap: Record<'-1' | '1', LoftRing[]> = { '-1': [], '1': [] };

  ([-1, 1] as const).forEach((side) => {
    const shPt = side < 0 ? shLPt : shRPt;
    const elbPt = side < 0 ? elbLPt : elbRPt;
    const handPt = side < 0 ? handLPt : handRPt;
    const clavBone: SkinnedBoneName = side < 0 ? 'clavicleL' : 'clavicleR';
    const upBone: SkinnedBoneName = side < 0 ? 'upperArmL' : 'upperArmR';
    const faBone: SkinnedBoneName = side < 0 ? 'forearmL' : 'forearmR';
    const handBone: SkinnedBoneName = side < 0 ? 'handL' : 'handR';
    const isBionicArm = side === -1 && cfg.bionicLeftArm;

    const rings: LoftRing[] = [];
    for (let i = 0; i <= armSteps; i++) {
      const t = i / armSteps; // 0 = rounded deltoid cap -> 0.52 = elbow -> 1.0 = wrist
      let cx: number;
      let cy: number;
      let cz: number;
      let rx: number;
      let rz: number;
      let weight: SkinWeightSpec;

      if (t <= 0.52) {
        const u = t / 0.52;
        // Root of upper arm embeds DEEP INSIDE the lateral torso/clavicle socket (zero detached-arm gap at any pose!)
        const socketInX = side * Math.max(chestHalfW * 0.62, Math.abs(shPt.x) - 0.058 * armT);
        const outerDeltX = shPt.x + side * 0.006 * armT;
        if (u < 0.24) {
          const su = u / 0.24;
          cx = THREE.MathUtils.lerp(socketInX, outerDeltX, Math.sin(su * Math.PI * 0.5));
        } else {
          cx = THREE.MathUtils.lerp(outerDeltX, elbPt.x, (u - 0.24) / 0.76);
        }
        cy = THREE.MathUtils.lerp(shPt.y + 0.028 * armT, elbPt.y, u);
        cz = THREE.MathUtils.lerp(shPt.z, elbPt.z, u);
        // Rounded shoulder-socket deltoid cap transitioning into a steady muscular upper-arm shaft (NO triangular flare!)
        const deltCap = Math.exp(-Math.pow((u - 0.16) / 0.18, 2)) * 0.011;
        const bicepShaft = Math.sin(Math.pow(u, 0.85) * Math.PI) * 0.0075;
        rx = (0.053 * (1 - u * 0.10) + deltCap + bicepShaft * 0.55) * armT;
        rz = (0.056 * (1 - u * 0.08) + deltCap * 0.90 + bicepShaft * 0.95) * armT;
        if (u < 0.14) {
          weight = blendWeights(
            makeWeights([['chest', 0.62], [clavBone, 0.38]]),
            makeWeights([['chest', 0.20], [clavBone, 0.44], [upBone, 0.36]]),
            u / 0.14
          );
        } else if (u < 0.34) {
          weight = blendWeights(
            makeWeights([['chest', 0.20], [clavBone, 0.44], [upBone, 0.36]]),
            makeWeights([[upBone, 1]]),
            (u - 0.14) / 0.20
          );
        } else if (u > 0.78) {
          weight = blendWeights(makeWeights([[upBone, 1]]), makeWeights([[upBone, 0.5], [faBone, 0.5]]), (u - 0.78) / 0.22);
        } else {
          weight = makeWeights([[upBone, 1]]);
        }
      } else {
        const u = (t - 0.52) / 0.48;
        cx = THREE.MathUtils.lerp(elbPt.x, handPt.x, u);
        cy = THREE.MathUtils.lerp(elbPt.y, handPt.y + 0.008, u);
        cz = THREE.MathUtils.lerp(elbPt.z, handPt.z, u);
        // Substantial elbow transitioning smoothly through muscular brachioradialis into a heroic wrist
        const brachFlare = Math.exp(-Math.pow((u - 0.26) / 0.28, 2)) * 0.0095;
        const wristTaper = Math.pow(u, 1.32);
        rx = (0.045 * (1 - wristTaper * 0.36) + brachFlare * 1.35) * armT;
        rz = (0.047 * (1 - wristTaper * 0.34) + brachFlare * 1.35) * armT;
        if (u < 0.20) {
          weight = blendWeights(makeWeights([[upBone, 0.5], [faBone, 0.5]]), makeWeights([[faBone, 1]]), u / 0.20);
        } else if (u > 0.82) {
          weight = blendWeights(makeWeights([[faBone, 1]]), makeWeights([[faBone, 0.35], [handBone, 0.65]]), (u - 0.82) / 0.18);
        } else {
          weight = makeWeights([[faBone, 1]]);
        }
      }

      rings.push({
        cx,
        cy,
        cz,
        rx: isBionicArm ? rx * 0.84 : rx,
        rz: isBionicArm ? rz * 0.84 : rz,
        v: t,
        weight,
        profileFn: (theta) => {
          const sinT = Math.sin(theta);
          const cosT = Math.cos(theta);
          let drx = 0;
          let drz = 0;
          const groove = Math.exp(-Math.pow((Math.abs(cosT) - 0.86) / 0.22, 2));
          // Compact sculpted deltoid dome (smoothly rounded — never wedge-flared!)
          if (t < 0.22 && cosT * side > 0.25) {
            drx += Math.sin((t / 0.22) * Math.PI) * 0.0052 * (cosT * side) * armT;
          }
          // Defined anterior bicep & posterior tricep horseshoe bellies along mid-humerus
          if (t > 0.16 && t < 0.48) {
            const midBell = Math.sin(((t - 0.16) / 0.32) * Math.PI);
            if (sinT > 0.2) drz += midBell * 0.0075 * sinT * armT;
            if (sinT < -0.25) drz += midBell * 0.0068 * -sinT * armT;
          }
          // Subtle posterior elbow olecranon ridge so the joint looks solid & natural
          if (t > 0.44 && t < 0.60 && sinT < -0.3) {
            drz += Math.sin(((t - 0.44) / 0.16) * Math.PI) * 0.004 * -sinT * armT;
          }
          return { drx, drz, ao: 0.95 - groove * 0.12 };
        },
      });
    }

    armRingsMap[side < 0 ? '-1' : '1'] = rings;

    (isBionicArm ? buckets.steel : defaultArmBucket).push(
      buildWeightedLoft(rings, radLimb, true, true, isBionicArm ? [0.92, 0.95, 1.0] : [1, 1, 1])
    );

    // Seamless glenohumeral shoulder-socket weld cap bridging lateral ribcage/trapezius into upper arm!
    const weldBucket = isBionicArm ? buckets.steel : defaultArmBucket;
    weldBucket.push(
      skinStaticPart(
        new THREE.SphereGeometry(0.068 * armT, 14, 12),
        new THREE.Matrix4().compose(
          new THREE.Vector3(shPt.x - side * 0.022 * armT, shPt.y + 0.004, shPt.z),
          new THREE.Quaternion(),
          new THREE.Vector3(1.18, 0.98, 1.04)
        ),
        makeWeights([['chest', 0.34], [clavBone, 0.38], [upBone, 0.28]]),
        isBionicArm ? [0.92, 0.95, 1.0] : [0.96, 0.96, 0.96]
      )
    );

    // Bold Heroic 28mm 5-digit gripping hand/gauntlet (scaled for crisp tabletop readability & oriented toward grip!)
    const handBucket = isBionicArm
      ? buckets.steel
      : cfg.houseId === 'vansaar' || cfg.houseId === 'spyrers' || cfg.houseId === 'enforcers' || cfg.houseId === 'squats'
      ? buckets.armor
      : buckets.leather;
    const handScale = Math.max(0.90, armT * 1.0);
    const handRot = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(0.08, side * -0.24, side * -0.06)
    );
    handBucket.push(
      skinStaticPart(
        geos.hand,
        new THREE.Matrix4().compose(
          new THREE.Vector3(handPt.x, handPt.y + 0.004, handPt.z),
          handRot,
          new THREE.Vector3(side * handScale, handScale, handScale)
        ),
        makeWeights([[handBone, 0.88], [faBone, 0.12]]),
        [1, 1, 1],
        false
      )
    );
  });

  const armLSampler = createLoftSurfaceSampler(armRingsMap['-1']);
  const armRSampler = createLoftSurfaceSampler(armRingsMap['1']);

  // --- 6. HIGH-POLY PLANAR ANATOMICAL HEAD + ICONIC HEADWEAR/HAIR ---
  const headCenterY = headPt.y + 0.044 * p.headScale;
  const headCenterZ = headPt.z + 0.008 * p.headScale;
  const headShape = UNIVERSAL_HEAD_SHAPES[cfg.headVariant] ?? UNIVERSAL_HEAD_SHAPES.bionic_veteran;
  const headGeo = buildPlanarAnatomicalHead(
    headCenterY,
    headCenterZ,
    p.headScale,
    headShape,
    isLow ? 20 : isHigh ? 36 : 28,
    isLow ? 16 : isHigh ? 28 : 22
  );

  const helpers: SkinnedDetailHelpers = {
    makeWeights,
    blendWeights,
    skinStaticPart,
    skinFlowClothPart,
    buildConformalArmorShell,
    buildSculptedClothSheet,
    buildRibbedHoseGeo,
    buildTaperedPlumeGeo,
    appendChainAlongCurve,
    makeBevelPlate,
  };

  const anchors: SkinnedSculptAnchors = {
    pelvisPt,
    spinePt,
    chestPt,
    neckPt,
    headPt,
    shLPt,
    elbLPt,
    handLPt,
    shRPt,
    elbRPt,
    handRPt,
    hipLPt,
    kneeLPt,
    footLPt,
    hipRPt,
    kneeRPt,
    footRPt,
    torsoH,
    chestHalfW,
    chestDepth,
    waistHalfW,
    hipHalfW,
    isLow,
    isHigh,
    surfaces: {
      torso: torsoSampler,
      legL: legLSampler,
      legR: legRSampler,
      armL: armLSampler,
      armR: armRSampler,
    },
  };

  if (cfg.sculptId === 'kiln_warden') {
    appendKilnWardenSculpt(cfg, headCenterY, headCenterZ, anchors, buckets, helpers);
  } else {
    appendSignatureHeadwearAndHair(cfg, headCenterY, headCenterZ, anchors, geos, buckets, helpers);
  }

  // --- 7. SURFACE-FITTED CONFORMAL ARMOR, LEG-CLEARING CLOTH, BANNERS & FACTION/BRUTE RIGS ---
  if (cfg.sculptId !== 'kiln_warden') {
    appendHighPolyCoreArmorAndGear(cfg, anchors, geos, buckets, helpers);
    appendFlowingClothAndRoleBanners(cfg, anchors, geos, buckets, helpers);
    appendSignatureFactionAndBruteRigs(cfg, anchors, geos, buckets, helpers);
  }

  // --- 8. MERGE INTO 10 SHARED-MATERIAL SKINNEDMESH BUCKETS (~10 DRAW CALLS TOTAL!) ---
  const skinnedMeshes: THREE.SkinnedMesh[] = [];
  const bindMatrix = new THREE.Matrix4();

  const attachSkinnedMesh = (
    name: string,
    geo: THREE.BufferGeometry | null,
    mat: THREE.Material,
    castShadow = true
  ) => {
    if (!geo) return;
    const mesh = new THREE.SkinnedMesh(geo, mat);
    mesh.name = name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.bind(skeleton, bindMatrix);
    bodyPivot.add(mesh);
    skinnedMeshes.push(mesh);
  };

  attachSkinnedMesh('HeadSkinned', headGeo, headMat, true);
  attachSkinnedMesh('SkinSkinned', mergeSkinnedBucket(buckets.skin), skinMat, true);
  attachSkinnedMesh('ArmorSkinned', mergeSkinnedBucket(buckets.armor), armorMat, true);
  attachSkinnedMesh('ClothSkinned', mergeSkinnedBucket(buckets.cloth), clothMat, true);
  attachSkinnedMesh('ClothFlowSkinned', mergeSkinnedBucket(buckets.clothFlow), clothFlowMat, true);
  attachSkinnedMesh('LeatherSkinned', mergeSkinnedBucket(buckets.leather), leatherMat, true);
  attachSkinnedMesh('SteelSkinned', mergeSkinnedBucket(buckets.steel), steelMat, true);
  attachSkinnedMesh('TrimSkinned', mergeSkinnedBucket(buckets.trim), trimMat, true);
  attachSkinnedMesh('AccentSkinned', mergeSkinnedBucket(buckets.accent), accentMat, false);
  attachSkinnedMesh('HairSkinned', mergeSkinnedBucket(buckets.hair), hairMat, true);

  // --- 9. WEAPON & HOLSTER MOUNTS ON HAND / CHEST / PELVIS BONES ---
  const weaponMountRight = new THREE.Group();
  weaponMountRight.name = 'WeaponMountRight';
  bones.handR.add(weaponMountRight);

  const weaponMountLeft = new THREE.Group();
  weaponMountLeft.name = 'WeaponMountLeft';
  bones.handL.add(weaponMountLeft);

  const backSlingMount = new THREE.Group();
  backSlingMount.name = 'BackSlingMount';
  backSlingMount.position.set(0, torsoH * 0.22, -chestDepth * 1.05);
  bones.chest.add(backSlingMount);

  const hipHolsterMount = new THREE.Group();
  hipHolsterMount.name = 'HipHolsterMount';
  hipHolsterMount.position.set(hipSpan + 0.08, -0.02, 0.02);
  bones.pelvis.add(hipHolsterMount);

  const hipSheathMount = new THREE.Group();
  hipSheathMount.name = 'HipSheathMount';
  hipSheathMount.position.set(-(hipSpan + 0.08), -0.02, -0.02);
  bones.pelvis.add(hipSheathMount);

  const topHeight =
    headCenterY +
    headShape.faceLength * p.headScale +
    (cfg.hasBanner
      ? 0.42
      : cfg.headVariant === 'queen_mohawk' ||
        cfg.headVariant === 'liberty_spikes' ||
        cfg.headVariant === 'topknot_shave'
      ? 0.24
      : 0.08);

  const dispose = () => {
    for (const m of skinnedMeshes) {
      m.geometry.dispose();
    }
    skinMat.dispose();
    headMat.dispose();
    armorMat.dispose();
    clothMat.dispose();
    clothFlowMat.dispose();
    leatherMat.dispose();
    steelMat.dispose();
    trimMat.dispose();
    accentMat.dispose();
    hairMat.dispose();
    skeleton.dispose();
  };

  return {
    bodyPivot,
    skeleton,
    bones,
    skinnedMeshes,
    clothUniforms,
    weaponMountRight,
    weaponMountLeft,
    backSlingMount,
    hipHolsterMount,
    hipSheathMount,
    config: cfg,
    legH,
    torsoH,
    bootH,
    topHeight,
    dispose,
  };
}
