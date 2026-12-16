import * as THREE from 'three';
import {
  ResolvedFighterSculptConfig,
  UniversalHeadVariantId,
} from './factionSculptProfiles';
import { SculptedGeoBank } from './sculptedGeometry';

export type SkinnedBoneName =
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
  | 'footR'
  | 'capeUpper'
  | 'capeLower'
  | 'coatTailL'
  | 'coatTailR';

export interface SkinWeightSpec {
  indices: [number, number, number, number];
  weights: [number, number, number, number];
}

export interface SkinnedMaterialBuckets {
  skin: THREE.BufferGeometry[];
  armor: THREE.BufferGeometry[];
  cloth: THREE.BufferGeometry[];
  clothFlow: THREE.BufferGeometry[];
  leather: THREE.BufferGeometry[];
  steel: THREE.BufferGeometry[];
  trim: THREE.BufferGeometry[];
  accent: THREE.BufferGeometry[];
  hair: THREE.BufferGeometry[];
}

export interface BodySurfaceSample {
  position: THREE.Vector3;
  normal: THREE.Vector3;
  weight: SkinWeightSpec;
}

export type LoftSurfaceSampler = (t: number, theta: number) => BodySurfaceSample;

export interface ConformalShellOptions {
  tMin: number;
  tMax: number;
  thetaMin: number;
  thetaMax: number;
  tSegs?: number;
  thetaSegs?: number;
  innerOffset?: number;
  thickness?: number;
  bevelEdge?: number;
  profileRidge?: (u: number, v: number) => number;
  hemCurve?: (u: number) => number;
  weightOverride?: (sampleWeight: SkinWeightSpec, u: number, v: number) => SkinWeightSpec;
  rgbTint?: [number, number, number];
  colorFn?: (u: number, v: number, pos: THREE.Vector3) => [number, number, number];
}

export interface SculptedClothSheetOptions {
  uSegs: number;
  vSegs: number;
  evaluate: (u: number, v: number) => { pos: THREE.Vector3; weight: SkinWeightSpec; ao?: number };
  rgbTint?: [number, number, number];
}

export interface SkinnedDetailHelpers {
  makeWeights: (pairs: Array<[SkinnedBoneName, number]>) => SkinWeightSpec;
  blendWeights: (a: SkinWeightSpec, b: SkinWeightSpec, t: number) => SkinWeightSpec;
  skinStaticPart: (
    geo: THREE.BufferGeometry,
    matrix: THREE.Matrix4,
    weight: SkinWeightSpec,
    rgbTint?: [number, number, number],
    disposeSource?: boolean
  ) => THREE.BufferGeometry;
  skinFlowClothPart: (
    geo: THREE.BufferGeometry,
    matrix: THREE.Matrix4,
    weightTop: SkinWeightSpec,
    weightBot: SkinWeightSpec,
    rgbTint?: [number, number, number],
    disposeSource?: boolean
  ) => THREE.BufferGeometry;
  buildConformalArmorShell: (
    sampler: LoftSurfaceSampler,
    opts: ConformalShellOptions
  ) => THREE.BufferGeometry;
  buildSculptedClothSheet: (opts: SculptedClothSheetOptions) => THREE.BufferGeometry;
  buildRibbedHoseGeo: (
    points: THREE.Vector3[],
    radius: number,
    wStart: SkinWeightSpec,
    wEnd: SkinWeightSpec,
    tubularSegs?: number,
    radialSegs?: number,
    rgbTint?: [number, number, number]
  ) => THREE.BufferGeometry;
  buildTaperedPlumeGeo: (
    points: THREE.Vector3[],
    baseR: number,
    tipR: number,
    tubularSegs: number,
    radialSegs: number,
    weight: SkinWeightSpec,
    rootColor: [number, number, number],
    tipColor: [number, number, number],
    flattenX?: number
  ) => THREE.BufferGeometry;
  appendChainAlongCurve: (
    bucket: THREE.BufferGeometry[],
    points: THREE.Vector3[],
    linkCount: number,
    linkRadius: number,
    weight: SkinWeightSpec
  ) => void;
  makeBevelPlate: (w: number, h: number, d: number, bevel?: number) => THREE.BufferGeometry;
}

export interface SkinnedSculptAnchors {
  pelvisPt: THREE.Vector3;
  spinePt: THREE.Vector3;
  chestPt: THREE.Vector3;
  neckPt: THREE.Vector3;
  headPt: THREE.Vector3;
  shLPt: THREE.Vector3;
  elbLPt: THREE.Vector3;
  handLPt: THREE.Vector3;
  shRPt: THREE.Vector3;
  elbRPt: THREE.Vector3;
  handRPt: THREE.Vector3;
  hipLPt: THREE.Vector3;
  kneeLPt: THREE.Vector3;
  footLPt: THREE.Vector3;
  hipRPt: THREE.Vector3;
  kneeRPt: THREE.Vector3;
  footRPt: THREE.Vector3;
  torsoH: number;
  chestHalfW: number;
  chestDepth: number;
  waistHalfW: number;
  hipHalfW: number;
  isLow: boolean;
  isHigh: boolean;
  surfaces: {
    torso: LoftSurfaceSampler;
    legL: LoftSurfaceSampler;
    legR: LoftSurfaceSampler;
    armL: LoftSurfaceSampler;
    armR: LoftSurfaceSampler;
  };
}

function matTRS(
  px: number,
  py: number,
  pz: number,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = 1,
  sz = 1
): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(px, py, pz),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz)
  );
}

/**
 * Builds high-poly sculpted heroic 28mm boots (4 distinct faction archetypes) anchored at EXACT
 * bind-pose sole y = 0.000 (which lies exactly -0.105 below footL/footR) so both planted boots
 * and raised tactical_step boots sit 100% flush onto the plinth deck and base scatter!
 */
export function appendHeroicSculptedBoot(
  footPt: THREE.Vector3,
  side: -1 | 1,
  cfg: ResolvedFighterSculptConfig,
  geos: SculptedGeoBank,
  buckets: SkinnedMaterialBuckets,
  helpers: SkinnedDetailHelpers
): void {
  const { makeWeights, skinStaticPart, makeBevelPlate } = helpers;
  const p = cfg.proportions;
  const wSqrt = Math.sqrt(cfg.widthScale);
  const legT = p.legThickness * Math.pow(cfg.widthScale, 0.25);
  const style = cfg.bootStyle;

  const footW = makeWeights([['foot' + (side < 0 ? 'L' : 'R') as SkinnedBoneName, 1]]);
  const ankleW = makeWeights([
    [('foot' + (side < 0 ? 'L' : 'R')) as SkinnedBoneName, 0.72],
    [('shin' + (side < 0 ? 'L' : 'R')) as SkinnedBoneName, 0.28],
  ]);
  const shinW = makeWeights([
    [('shin' + (side < 0 ? 'L' : 'R')) as SkinnedBoneName, 0.85],
    [('foot' + (side < 0 ? 'L' : 'R')) as SkinnedBoneName, 0.15],
  ]);

  // Exact heroic 28mm boot scale matching legacy geos.boot (sole at local y=0 -> world y=0.000!)
  const bootSX =
    legT *
    (style === 'spiked_stomper'
      ? 1.14
      : style === 'heeled_knee'
      ? 0.96
      : style === 'exo_sabaton'
      ? 1.08
      : 1.03);
  const bootSY = style === 'heeled_knee' ? 1.02 : 0.96;
  const bootSZ =
    (style === 'spiked_stomper' ? 1.08 : style === 'heeled_knee' ? 0.98 : 1.04) *
    Math.min(1.16, Math.max(0.92, wSqrt));

  const mainBucket =
    style === 'exo_sabaton'
      ? buckets.armor
      : style === 'spiked_stomper' && (cfg.role === 'Brute' || cfg.houseId === 'goliath')
      ? buckets.steel
      : buckets.leather;

  // 1. Primary high-poly SculptedGeoBank contoured boot (curveSegments: 28, bevelSegments: 8, sole strictly at y = 0.000!)
  mainBucket.push(
    skinStaticPart(
      geos.boot,
      matTRS(footPt.x, 0.0, footPt.z, 0, side * 0.04, 0, bootSX, bootSY, bootSZ),
      footW,
      [1, 1, 1],
      false
    )
  );

  // 2. Sculpted anatomical rear heel block & curved armored toe-cap hugging the contoured forefoot (no brick slabs!)
  const toeCapBucket =
    style === 'exo_sabaton' || style === 'spiked_stomper' ? buckets.steel : buckets.armor;
  toeCapBucket.push(
    skinStaticPart(
      new THREE.SphereGeometry(0.052 * bootSX, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
      matTRS(
        footPt.x,
        0.016,
        footPt.z + 0.098 * bootSZ,
        0,
        side * 0.04,
        0,
        0.96,
        0.74 * bootSY,
        1.10 * (bootSZ / Math.max(0.7, bootSX))
      ),
      footW,
      [0.95, 0.96, 1.0]
    )
  );

  // 4. Sculpted overlapping ankle collar cuff + shin boot-top gaiter (zero seam between shin & boot!)
  const collarBucket = style === 'exo_sabaton' ? buckets.armor : buckets.leather;
  collarBucket.push(
    skinStaticPart(
      geos.jointCollar,
      matTRS(footPt.x, footPt.y + 0.005, footPt.z - 0.004, 0, 0, 0, 0.066 * bootSX, 0.068, 0.068 * bootSX),
      ankleW,
      [0.94, 0.94, 0.94],
      false
    )
  );

  // 5. Instep leather straps + brass outer side buckles
  const strapCount = style === 'heeled_knee' ? 3 : 2;
  for (let i = 0; i < strapCount; i++) {
    const sy = 0.072 + i * 0.036;
    const sz = footPt.z + (0.045 - i * 0.022) * bootSZ;
    buckets.leather.push(
      skinStaticPart(
        new THREE.TorusGeometry(0.056 * bootSX, 0.008, 6, 14, Math.PI * 1.15),
        matTRS(footPt.x, sy, sz, 0.25, 0, 0, 1.04, 0.8, 1.0),
        i === 0 ? footW : ankleW,
        [0.88, 0.86, 0.84]
      )
    );
    buckets.trim.push(
      skinStaticPart(
        makeBevelPlate(0.016, 0.018, 0.018, 0.003),
        matTRS(footPt.x + side * 0.058 * bootSX, sy + 0.004, sz),
        i === 0 ? footW : ankleW
      )
    );
  }

  // 6. Archetype-specific iconic boot details
  if (style === 'heeled_knee') {
    // Escher tall armored knee-high greave-cuff with stiletto heel spur & gold trim lip
    buckets.armor.push(
      skinStaticPart(
        geos.greave,
        matTRS(
          footPt.x,
          footPt.y + 0.115,
          footPt.z + 0.052 * bootSX,
          0.04,
          0,
          0,
          0.92 * bootSX,
          0.95,
          0.9
        ),
        shinW,
        [1, 1, 1],
        false
      )
    );
    buckets.trim.push(
      skinStaticPart(
        new THREE.ConeGeometry(0.012, 0.04, 8),
        matTRS(footPt.x, 0.042, footPt.z - 0.095 * bootSZ, -Math.PI * 0.45, 0, 0),
        ankleW
      )
    );
  } else if (style === 'spiked_stomper') {
    // Goliath / Corpse Grinder / Brute heavy riveted toe bumper + rear steel heel spur + shin armor bolt-bar
    buckets.trim.push(
      skinStaticPart(
        new THREE.ConeGeometry(0.014 * bootSX, 0.044 * bootSZ, 8),
        matTRS(footPt.x, 0.044, footPt.z - 0.102 * bootSZ, -Math.PI * 0.5, 0, 0),
        ankleW
      )
    );
    for (const sx of [-0.036, 0, 0.036]) {
      buckets.steel.push(
        skinStaticPart(
          new THREE.ConeGeometry(0.009 * bootSX, 0.026 * bootSZ, 6),
          matTRS(footPt.x + sx * bootSX, 0.032, footPt.z + 0.168 * bootSZ, Math.PI * 0.48, 0, 0),
          footW
        )
      );
    }
  } else if (style === 'exo_sabaton') {
    // Van Saar / Enforcer / Spyrer / Squat articulated segmented sabaton crest + armored ankle flange
    buckets.trim.push(
      skinStaticPart(
        makeBevelPlate(0.022 * bootSX, 0.024, 0.105 * bootSZ, 0.004),
        matTRS(footPt.x, 0.068, footPt.z + 0.068 * bootSZ, 0.34, 0, 0),
        footW
      )
    );
    buckets.armor.push(
      skinStaticPart(
        new THREE.CylinderGeometry(0.024 * bootSX, 0.024 * bootSX, 0.018, 10),
        matTRS(footPt.x + side * 0.062 * bootSX, footPt.y + 0.004, footPt.z - 0.006, 0, 0, Math.PI / 2),
        ankleW
      )
    );
  } else if (cfg.houseId === 'cawdor' || cfg.houseId === 'nomads') {
    // Wrapped leather / burlap shin puttees spiraling cleanly up from ankle
    for (let w = 0; w < 3; w++) {
      buckets.cloth.push(
        skinStaticPart(
          new THREE.TorusGeometry(0.056 * bootSX, 0.011, 6, 14),
          matTRS(
            footPt.x,
            footPt.y + 0.025 + w * 0.042,
            footPt.z,
            Math.PI / 2 + (w % 2 === 0 ? 0.12 : -0.12),
            0,
            0
          ),
          shinW,
          [0.86, 0.82, 0.78]
        )
      );
    }
  }
}

/**
 * Orient a small surface-anchored prop (buckle, pouch, grenade, canteen, spike, holster, ornament)
 * strictly flush on an exact BodySurfaceSample along its outward normal!
 */
function matOnSurface(
  sample: BodySurfaceSample,
  normalOffset: number,
  sx = 1,
  sy = 1,
  sz = 1,
  localEuler?: THREE.Euler
): THREE.Matrix4 {
  const pos = sample.position.clone().addScaledVector(sample.normal, normalOffset);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), sample.normal);
  if (localEuler) {
    q.multiply(new THREE.Quaternion().setFromEuler(localEuler));
  }
  return new THREE.Matrix4().compose(pos, q, new THREE.Vector3(sx, sy, sz));
}

interface TopPauldronDomeOpts {
  center: THREE.Vector3;
  side: -1 | 1;
  rx: number;
  ry: number;
  rz: number;
  phiMin: number; // polar angle from +Y top (0 = straight up over clavicle, PI/2 = outer equator)
  phiMax: number; // down past equator onto upper arm
  azHalf: number; // front-to-back wrap half-angle around outer +/-X axis
  thickness: number;
  uSegs: number;
  vSegs: number;
  topW: SkinWeightSpec;
  botW: SkinWeightSpec;
  blendWeights: (a: SkinWeightSpec, b: SkinWeightSpec, t: number) => SkinWeightSpec;
  rimLip?: number;
  rgbTint?: [number, number, number];
  colorFn?: (u: number, v: number) => [number, number, number];
}

/**
 * Evaluates a point and outward unit normal on a true top-covering spherical-dome shoulder pauldron
 * that arches from the clavicle edge OVER the top of the shoulder joint and down onto the outer deltoid.
 */
function samplePauldronDome(
  opts: TopPauldronDomeOpts,
  u: number,
  v: number,
  extraRadial = 0
): { pos: THREE.Vector3; normal: THREE.Vector3; weight: SkinWeightSpec } {
  const phi = THREE.MathUtils.lerp(opts.phiMin, opts.phiMax, v);
  const az = (u - 0.5) * 2 * opts.azHalf; // -azHalf (back) .. 0 (outer) .. +azHalf (front)
  const sinP = Math.sin(phi);
  const cosP = Math.cos(phi);
  const cosA = Math.cos(az);
  const sinA = Math.sin(az);

  // Subtle gothic rolled rim flare along the upper clavicle & lower deltoid borders
  const rimAmt = opts.rimLip ?? 0.0045;
  const rimFlare = (v > 0.85 || v < 0.14 ? rimAmt : 0) + Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 0.005;
  // Slight scalloped arch cutout at front/back bottom corners so arm swing stays crisp
  const lowerFlare = Math.pow(v, 1.4) * 0.008;

  const rx = opts.rx + extraRadial + rimFlare + lowerFlare;
  const ry = opts.ry + extraRadial + rimFlare * 0.8;
  const rz = opts.rz + extraRadial + rimFlare + lowerFlare * 0.7;

  // Center sits slightly inside & above shoulder joint so phi=phiMin covers the TOP of the clavicle/deltoid!
  const lx = opts.side * sinP * cosA * rx;
  const ly = cosP * ry;
  const lz = sinP * sinA * rz;

  const pos = new THREE.Vector3(opts.center.x + lx, opts.center.y + ly, opts.center.z + lz);
  const normal = new THREE.Vector3(
    (opts.side * sinP * cosA) / Math.max(0.02, rx),
    cosP / Math.max(0.02, ry),
    (sinP * sinA) / Math.max(0.02, rz)
  ).normalize();

  // Top edge blends with clavicle so raising arms never detaches or pinches the pauldron!
  const weight = opts.blendWeights(opts.topW, opts.botW, Math.pow(v, 0.82));
  return { pos, normal, weight };
}

/**
 * Builds a watertight, thick-walled, curved spherical-dome pauldron geometry with outward-verified
 * winding, darkened recessed inner lining, beveled perimeter walls, and full vertex-color / hazard-stripe support.
 */
function buildTopCoveringPauldronDome(opts: TopPauldronDomeOpts): THREE.BufferGeometry {
  const uSegs = Math.max(4, opts.uSegs);
  const vSegs = Math.max(3, opts.vSegs);
  const stride = uSegs + 1;
  const ringVerts = (vSegs + 1) * stride;
  const tint = opts.rgbTint ?? [1, 1, 1];

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  for (let layer = 0; layer < 2; layer++) {
    const isOuter = layer === 0;
    for (let iv = 0; iv <= vSegs; iv++) {
      const v = iv / vSegs;
      for (let iu = 0; iu <= uSegs; iu++) {
        const u = iu / uSegs;
        const s = samplePauldronDome(opts, u, v, isOuter ? opts.thickness : 0);
        positions.push(s.pos.x, s.pos.y, s.pos.z);
        uvs.push(u, 1 - v);

        const baseRgb = opts.colorFn ? opts.colorFn(u, v) : tint;
        const ao = isOuter
          ? THREE.MathUtils.clamp(0.88 + s.normal.y * 0.16, 0.72, 1.08)
          : 0.50;
        colors.push(baseRgb[0] * ao, baseRgb[1] * ao, baseRgb[2] * ao);
        skinIndices.push(...s.weight.indices);
        skinWeights.push(...s.weight.weights);
      }
    }
  }

  // Verify winding on mid-dome quad so outer face normal ALWAYS matches outward dome normal!
  const midU = Math.floor(uSegs / 2);
  const midV = Math.floor(vSegs / 2);
  const idxA = midV * stride + midU;
  const idxB = idxA + 1;
  const idxC = (midV + 1) * stride + midU;
  const pA = new THREE.Vector3(positions[idxA * 3], positions[idxA * 3 + 1], positions[idxA * 3 + 2]);
  const pB = new THREE.Vector3(positions[idxB * 3], positions[idxB * 3 + 1], positions[idxB * 3 + 2]);
  const pC = new THREE.Vector3(positions[idxC * 3], positions[idxC * 3 + 1], positions[idxC * 3 + 2]);
  const triN = new THREE.Vector3().subVectors(pB, pA).cross(new THREE.Vector3().subVectors(pC, pA));
  const expectedN = pA.clone().sub(opts.center);
  const flipOuter = triN.dot(expectedN) < 0;

  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = (iv + 1) * stride + iu;
      const d = c + 1;
      if (!flipOuter) {
        indices.push(a, b, c, b, d, c);
      } else {
        indices.push(a, c, b, b, c, d);
      }
      // Inner cavity faces inward (opposite winding)
      const ia = ringVerts + a;
      const ib = ringVerts + b;
      const ic = ringVerts + c;
      const id = ringVerts + d;
      if (!flipOuter) {
        indices.push(ia, ic, ib, ib, ic, id);
      } else {
        indices.push(ia, ib, ic, ib, id, ic);
      }
    }
  }

  // Watertight perimeter bevel walls bridging outer and inner shells
  const stitch = (o0: number, o1: number, rev: boolean) => {
    const i0 = ringVerts + o0;
    const i1 = ringVerts + o1;
    if (!rev) {
      indices.push(o0, o1, i0, o1, i1, i0);
    } else {
      indices.push(o0, i0, o1, o1, i0, i1);
    }
  };
  for (let iu = 0; iu < uSegs; iu++) {
    stitch(iu, iu + 1, !flipOuter); // top clavicle rim
    const bot0 = vSegs * stride + iu;
    stitch(bot0, bot0 + 1, flipOuter); // bottom deltoid rim
  }
  for (let iv = 0; iv < vSegs; iv++) {
    const l0 = iv * stride;
    const l1 = (iv + 1) * stride;
    stitch(l0, l1, flipOuter); // back rim
    const r0 = iv * stride + uSegs;
    const r1 = (iv + 1) * stride + uSegs;
    stitch(r0, r1, !flipOuter); // front rim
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
 * Builds a closed, thick-walled, double-shell sculpted gothic hood with ZERO crown hole and ZERO
 * backface-culling transparency! Outer draped cloth folds over a rounded front face-arch brim into
 * a darkened interior shadow cavity framing the recessed face/eyes/respirator.
 */
function buildClosedVaultedHoodGeo(
  headCenterY: number,
  headCenterZ: number,
  hs: number,
  uSegs: number,
  vSegs: number,
  headW: SkinWeightSpec,
  neckW: SkinWeightSpec,
  blendWeights: (a: SkinWeightSpec, b: SkinWeightSpec, t: number) => SkinWeightSpec,
  rgbTint: [number, number, number]
): THREE.BufferGeometry {
  const stride = uSegs + 1;
  const ringVerts = (vSegs + 1) * stride;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  const hoodCenter = new THREE.Vector3(0, headCenterY + 0.015 * hs, headCenterZ - 0.012 * hs);
  const wallThick = 0.022 * hs;

  // Evaluate closed dome from pointed crown apex (v=0, radius collapses cleanly to apex point -> ZERO HOLE!)
  // down around the cranium and chin/collar base (v=1). u=0 -> right cheek rim, u=0.5 -> center back, u=1 -> left cheek rim.
  const evalHood = (u: number, v: number, isInner: boolean) => {
    const s = (u - 0.5) * 2; // -1..+1
    // Front face opening spans roughly ±0.26*PI around +Z (+PI/2); hood wraps around the back (-PI/2)
    const openHalf = THREE.MathUtils.lerp(0.06, 0.25, Math.sin(v * Math.PI * 0.85));
    const theta = -Math.PI * 0.5 - s * (Math.PI * (1 - openHalf));
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    // Closed spherical polar arch: phi=0 at exact top crown apex -> phi=0.88*PI at neck/collar base
    const phi = v * Math.PI * 0.88;
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);

    // Full draped hood volume clearing cranium & ears cleanly with gothic pointed peak and forward brow cowl!
    const brimRoll = Math.pow(Math.abs(s), 4.0) * (isInner ? -0.008 : 0.012) * hs;
    const backTail = Math.max(0, -sinT) * Math.sin(v * Math.PI * 0.72) * 0.052 * hs;
    const browOverhang = Math.max(0, sinT) * Math.pow(1 - Math.abs(v - 0.26), 2) * 0.046 * hs;
    const clothFold = Math.sin(u * Math.PI * 6) * 0.0075 * sinP * hs;

    const rBaseX = 0.146 * hs + clothFold + brimRoll - (isInner ? wallThick : 0);
    const rBaseY = 0.172 * hs - (isInner ? wallThick * 0.85 : 0);
    const rBaseZ = 0.156 * hs + clothFold + brimRoll - (isInner ? wallThick : 0);

    // Pointed gothic crown peak slightly lofted at v=0
    const crownPeak = Math.pow(1 - v, 2.6) * 0.028 * hs;

    const x = cosT * sinP * rBaseX;
    const y = hoodCenter.y + cosP * rBaseY + crownPeak;
    const z = hoodCenter.z + sinT * sinP * rBaseZ + browOverhang - backTail;

    const w = v < 0.74 ? headW : blendWeights(headW, neckW, (v - 0.74) / 0.26);
    const ao = isInner
      ? THREE.MathUtils.clamp(0.32 + Math.pow(Math.abs(s), 2) * 0.14, 0.26, 0.48)
      : THREE.MathUtils.clamp(0.94 + cosP * 0.12 - Math.max(0, -sinT) * 0.08 + clothFold * 6, 0.72, 1.06);

    return { pos: new THREE.Vector3(x, y, z), weight: w, ao };
  };

  for (let layer = 0; layer < 2; layer++) {
    const isInner = layer === 1;
    for (let iv = 0; iv <= vSegs; iv++) {
      const v = iv / vSegs;
      for (let iu = 0; iu <= uSegs; iu++) {
        const u = iu / uSegs;
        const pt = evalHood(u, v, isInner);
        positions.push(pt.pos.x, pt.pos.y, pt.pos.z);
        uvs.push(u, 1 - v);
        colors.push(rgbTint[0] * pt.ao, rgbTint[1] * pt.ao, rgbTint[2] * pt.ao);
        skinIndices.push(...pt.weight.indices);
        skinWeights.push(...pt.weight.weights);
      }
    }
  }

  // Verify outward winding on center back of outer shell
  const mU = Math.floor(uSegs / 2);
  const mV = Math.floor(vSegs / 2);
  const iA = mV * stride + mU;
  const iB = iA + 1;
  const iC = (mV + 1) * stride + mU;
  const vA = new THREE.Vector3(positions[iA * 3], positions[iA * 3 + 1], positions[iA * 3 + 2]);
  const vB = new THREE.Vector3(positions[iB * 3], positions[iB * 3 + 1], positions[iB * 3 + 2]);
  const vC = new THREE.Vector3(positions[iC * 3], positions[iC * 3 + 1], positions[iC * 3 + 2]);
  const testN = new THREE.Vector3().subVectors(vB, vA).cross(new THREE.Vector3().subVectors(vC, vA));
  const outVec = vA.clone().sub(hoodCenter);
  const flipOuter = testN.dot(outVec) < 0;

  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = (iv + 1) * stride + iu;
      const d = c + 1;
      if (!flipOuter) {
        indices.push(a, b, c, b, d, c);
      } else {
        indices.push(a, c, b, b, c, d);
      }
      const ia = ringVerts + a;
      const ib = ringVerts + b;
      const ic = ringVerts + c;
      const id = ringVerts + d;
      if (!flipOuter) {
        indices.push(ia, ic, ib, ib, ic, id);
      } else {
        indices.push(ia, ib, ic, ib, id, ic);
      }
    }
  }

  // Stitch thick front face-arch brim (u=0 right cheek rim and u=uSegs left cheek rim) & bottom collar edge!
  const stitch = (o0: number, o1: number, rev: boolean) => {
    const i0 = ringVerts + o0;
    const i1 = ringVerts + o1;
    if (!rev) {
      indices.push(o0, o1, i0, o1, i1, i0);
    } else {
      indices.push(o0, i0, o1, o1, i0, i1);
    }
  };
  for (let iv = 0; iv < vSegs; iv++) {
    stitch(iv * stride, (iv + 1) * stride, flipOuter);
    stitch(iv * stride + uSegs, (iv + 1) * stride + uSegs, !flipOuter);
  }
  for (let iu = 0; iu < uSegs; iu++) {
    const b0 = vSegs * stride + iu;
    stitch(b0, b0 + 1, flipOuter);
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
 * Builds next-gen parametric surface-fitted conformal 3D armor shells (cuirass, abdominal lames,
 * dorsal carapace, collar gorget, stepped pauldrons, curved vambraces, patella knee cops, fluted
 * greaves, hinged hip tassets, fitted belt & surface-anchored pouches/holsters/bandoliers) with
 * inherited multi-bone skin weights — ZERO floating gaps, ZERO poke-through clipping!
 */
export function appendHighPolyCoreArmorAndGear(
  cfg: ResolvedFighterSculptConfig,
  a: SkinnedSculptAnchors,
  geos: SculptedGeoBank,
  buckets: SkinnedMaterialBuckets,
  helpers: SkinnedDetailHelpers
): void {
  const {
    makeWeights,
    blendWeights,
    skinStaticPart,
    buildConformalArmorShell,
    buildRibbedHoseGeo,
    makeBevelPlate,
    appendChainAlongCurve,
  } = helpers;
  const eq = cfg.equipment;
  const v = cfg.variance;
  const house = cfg.houseId;
  const isLeaderRole = cfg.role === 'Leader';
  const isChampRole = cfg.role === 'Champion';
  const isSpecRole = cfg.role === 'Specialist';
  const isProspectRole = cfg.role === 'Prospect';
  const isJuveRole = cfg.role === 'Juve';
  const isHeavy = eq.heavyCarapace || cfg.role === 'Brute';
  const isLow = a.isLow;
  const segMul = isLow ? 0.55 : a.isHigh ? 1.0 : 0.78;
  const segs = (base: number) => Math.max(3, Math.round(base * segMul));

  const torso = a.surfaces.torso;
  const chestW = makeWeights([['chest', 0.9], ['spine', 0.1]]);
  const pelvisW = makeWeights([['pelvis', 0.88], ['spine', 0.12]]);
  const isOrlock = house === 'orlock';

  // Crisp industrial diagonal safety-yellow & charcoal-black hazard stripe vertex-color generator (0 extra draw calls!)
  const makeHazardColorFn = (
    freqU = 7.5,
    freqV = 4.2,
    flip = false
  ): ((u: number, vv: number) => [number, number, number]) => {
    return (u: number, vv: number) => {
      const phase = ((flip ? (1 - u) * freqU : u * freqU) + vv * freqV) % 1;
      const pPos = phase < 0 ? phase + 1 : phase;
      // Crisp industrial yellow vs weathered charcoal-black chevron bands
      return pPos < 0.5 ? [1.14, 1.06, 0.42] : [0.08, 0.08, 0.09];
    };
  };

  // --- 1. PARAMETRIC SURFACE-FITTED CUIRASS, ABDOMINAL LAMES, BACKPLATE & GORGET ---
  const cuirassBucket =
    house === 'cawdor' || house === 'outcasts'
      ? isHeavy
        ? buckets.armor
        : buckets.leather
      : house === 'orlock' || house === 'venators'
      ? buckets.leather
      : buckets.armor;

  if (isJuveRole && !isHeavy) {
    const isUniformedJuve =
      house === 'vansaar' || house === 'enforcers' || house === 'spyrers' || house === 'squats';
    if (isUniformedJuve) {
      // Disciplined/tech rookies wear a slim, cropped lightweight faction chest-vest (no heavy gorget or bulky plates)
      buckets.armor.push(
        buildConformalArmorShell(torso, {
          tMin: 0.45,
          tMax: 0.72,
          thetaMin: Math.PI * 0.22,
          thetaMax: Math.PI * 0.78,
          tSegs: segs(6),
          thetaSegs: segs(12),
          innerOffset: 0.002,
          thickness: 0.0085,
          bevelEdge: 0.45,
          rgbTint: [0.95, 0.96, 1.0],
        })
      );
    } else if (house === 'escher') {
      // Escher Little Sister: sleek lightweight cropped corset bodice + slim diagonal strap
      buckets.armor.push(
        buildConformalArmorShell(torso, {
          tMin: 0.40,
          tMax: 0.68,
          thetaMin: Math.PI * 0.20,
          thetaMax: Math.PI * 0.80,
          tSegs: segs(6),
          thetaSegs: segs(12),
          innerOffset: 0.002,
          thickness: 0.008,
          bevelEdge: 0.44,
          rgbTint: [1.0, 0.96, 0.98],
        })
      );
    } else {
      // Raw/outlaw/brutal Juve rookie torso: NO heavy breastplate — scrappy diagonal leather chest harness!
      const strapPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 6; i++) {
        const u = i / 6;
        const st = THREE.MathUtils.lerp(0.76, 0.22, u);
        const sAng = THREE.MathUtils.lerp(Math.PI * 0.78, Math.PI * 0.22, u);
        const sb = torso(st, sAng);
        strapPts.push(sb.position.clone().addScaledVector(sb.normal, 0.015));
      }
      buckets.leather.push(buildRibbedHoseGeo(strapPts, 0.014, chestW, pelvisW, 10, 7, [0.82, 0.74, 0.66]));
      // Orlock Greenhorn keeps a compact yellow/black hazard utility tab on the chest strap!
      if (isOrlock) {
        const sTab = torso(0.56, Math.PI * 0.56);
        buckets.trim.push(
          skinStaticPart(
            makeBevelPlate(0.052, 0.036, 0.014, 0.003),
            matOnSurface(sTab, 0.022),
            sTab.weight,
            [1.12, 1.04, 0.38],
            false
          )
        );
      }
    }
  } else if (house !== 'delaque' || isHeavy || isLeaderRole) {
    const isCorset = house === 'escher' && !isHeavy;
    const isFurnace = house === 'goliath' || house === 'corpsegrinder' || cfg.role === 'Brute';
    const baseThick = isHeavy || isFurnace ? 0.019 : isCorset ? 0.012 : 0.015;
    const plateThick = isLeaderRole
      ? baseThick * 1.18
      : isChampRole
      ? baseThick * 1.10
      : isProspectRole
      ? baseThick * 0.72
      : baseThick;

    // Front contoured breastplate with gothic sternum crest & pointed V-hem
    cuirassBucket.push(
      buildConformalArmorShell(torso, {
        tMin: isProspectRole ? 0.44 : isCorset ? 0.36 : 0.38,
        tMax: isProspectRole ? 0.74 : 0.77,
        thetaMin: isProspectRole ? Math.PI * 0.19 : Math.PI * 0.13,
        thetaMax: isProspectRole ? Math.PI * 0.81 : Math.PI * 0.87,
        tSegs: segs(10),
        thetaSegs: segs(16),
        innerOffset: 0.0025,
        thickness: plateThick,
        bevelEdge: 0.48,
        hemCurve: (u) => {
          // Pointed gothic lower V-hem at center sternum
          const center = Math.sin(u * Math.PI);
          return -0.055 * Math.pow(center, 1.45);
        },
        profileRidge: (u, vv) => {
          const centerPeak = Math.exp(-Math.pow((u - 0.5) / 0.12, 2));
          const pecRidge = Math.sin(u * Math.PI * 2) * 0.0025;
          const trimLip = vv > 0.86 || vv < 0.12 ? 0.004 : 0;
          return (
            centerPeak * 0.008 * Math.sin(vv * Math.PI) +
            Math.abs(pecRidge) * Math.sin(vv * Math.PI) +
            trimLip
          );
        },
        rgbTint: [1.0, 1.0, 1.0],
      })
    );

    // House Orlock riveted steel girder chest-plates + unmistakable diagonal yellow/black hazard stripe collar band!
    if (isOrlock) {
      buckets.armor.push(
        buildConformalArmorShell(torso, {
          tMin: 0.56,
          tMax: 0.75,
          thetaMin: Math.PI * 0.19,
          thetaMax: Math.PI * 0.81,
          tSegs: segs(5),
          thetaSegs: segs(14),
          innerOffset: 0.006,
          thickness: 0.014,
          bevelEdge: 0.45,
          profileRidge: (u, vv) => {
            const flange = Math.abs(u - 0.5) < 0.08 ? -0.003 : 0.003;
            const bar = vv > 0.78 || vv < 0.22 ? 0.0035 : 0;
            return flange + bar;
          },
        })
      );
      buckets.trim.push(
        buildConformalArmorShell(torso, {
          tMin: 0.69,
          tMax: 0.77,
          thetaMin: Math.PI * 0.20,
          thetaMax: Math.PI * 0.80,
          tSegs: 4,
          thetaSegs: segs(22),
          innerOffset: 0.009,
          thickness: 0.012,
          bevelEdge: 0.42,
          colorFn: makeHazardColorFn(9.5, 2.2, false),
        })
      );
      // Bolted industrial rivets across Orlock chest girder
      for (const ang of [Math.PI * 0.25, Math.PI * 0.38, Math.PI * 0.62, Math.PI * 0.75]) {
        const sR = torso(0.61, ang);
        buckets.steel.push(
          skinStaticPart(
            new THREE.CylinderGeometry(0.007, 0.007, 0.009, 6),
            matOnSurface(sR, plateThick + 0.012, 1, 1, 1, new THREE.Euler(Math.PI / 2, 0, 0)),
            sR.weight
          )
        );
      }
    }

    // Sculpted metallic chest trim rim along upper neckline of cuirass
    if (!isOrlock && (isHeavy || house === 'escher' || house === 'enforcers' || house === 'spyrers' || house === 'squats' || cfg.role === 'Leader')) {
      buckets.trim.push(
        buildConformalArmorShell(torso, {
          tMin: 0.74,
          tMax: 0.785,
          thetaMin: Math.PI * 0.16,
          thetaMax: Math.PI * 0.84,
          tSegs: 3,
          thetaSegs: segs(14),
          innerOffset: 0.004,
          thickness: plateThick + 0.004,
          bevelEdge: 0.5,
        })
      );
    }

    // Articulated overlapping abdominal fauld lame (flexes cleanly with spine bone — skipped on agile Prospects!)
    if (
      !isProspectRole &&
      (isHeavy ||
        isLeaderRole ||
        isChampRole ||
        house === 'enforcers' ||
        house === 'vansaar' ||
        house === 'spyrers' ||
        house === 'squats' ||
        house === 'goliath' ||
        isOrlock)
    ) {
      cuirassBucket.push(
        buildConformalArmorShell(torso, {
          tMin: 0.25,
          tMax: 0.37,
          thetaMin: Math.PI * 0.18,
          thetaMax: Math.PI * 0.82,
          tSegs: segs(5),
          thetaSegs: segs(12),
          innerOffset: 0.0022,
          thickness: plateThick * 0.78,
          bevelEdge: 0.45,
          hemCurve: (u) => -0.025 * Math.sin(u * Math.PI),
          rgbTint: [0.92, 0.92, 0.94],
        })
      );
    }

    // Individualized sternum centerpiece ornament seated flush on the breastplate surface!
    const chestCenter = torso(0.61, Math.PI * 0.5);
    const chestOut = plateThick + 0.008;
    if (v.chestOrnament === 'badge') {
      buckets.trim.push(
        skinStaticPart(
          geos.beltBuckle,
          matOnSurface(chestCenter, chestOut, 0.72, 0.72, 0.72),
          chestCenter.weight,
          [1, 1, 1],
          false
        )
      );
    } else if (v.chestOrnament === 'twin_bars') {
      for (const dy of [-0.018, 0.018]) {
        const sBar = torso(0.61 + dy * 1.4, Math.PI * 0.5);
        buckets.trim.push(
          skinStaticPart(
            makeBevelPlate(0.075, 0.014, 0.012, 0.003),
            matOnSurface(sBar, chestOut),
            sBar.weight
          )
        );
      }
    } else if (v.chestOrnament === 'skull_medallion') {
      buckets.trim.push(
        skinStaticPart(
          geos.skullCharm,
          matOnSurface(chestCenter, chestOut + 0.004, 0.85, 0.85, 0.85),
          chestCenter.weight,
          [1, 0.96, 0.86],
          false
        )
      );
    } else if (v.chestOrnament === 'vent_grille') {
      for (const ang of [Math.PI * 0.36, Math.PI * 0.64]) {
        const sVent = torso(0.60, ang);
        buckets.steel.push(
          skinStaticPart(
            makeBevelPlate(0.032, 0.044, 0.012, 0.003),
            matOnSurface(sVent, chestOut - 0.002),
            sVent.weight,
            [0.82, 0.86, 0.9]
          )
        );
      }
    }
  }

  // Conformal dorsal carapace backplate with sculpted spinal power rib (skipped on light Juves & Prospects!)
  if (
    !isJuveRole &&
    !isProspectRole &&
    (isHeavy ||
      isLeaderRole ||
      isChampRole ||
      house === 'escher' ||
      house === 'goliath' ||
      house === 'vansaar' ||
      house === 'enforcers' ||
      house === 'spyrers' ||
      house === 'squats' ||
      house === 'genestealer')
  ) {
    buckets.armor.push(
      buildConformalArmorShell(torso, {
        tMin: 0.34,
        tMax: 0.78,
        thetaMin: -Math.PI * 0.87,
        thetaMax: -Math.PI * 0.13,
        tSegs: segs(9),
        thetaSegs: segs(14),
        innerOffset: 0.0025,
        thickness: isHeavy || isLeaderRole ? 0.018 : 0.013,
        bevelEdge: 0.45,
        profileRidge: (u, vv) => {
          const spineRib = Math.exp(-Math.pow((u - 0.5) / 0.14, 2)) * 0.009 * Math.sin(vv * Math.PI);
          return spineRib;
        },
        rgbTint: [0.95, 0.95, 0.97],
      })
    );
  }

  // Conformal armored collar gorget hugging clavicle-to-neck transition!
  // Leaders ALWAYS get a taller, commanding high-collar gorget with gilded trim rim; Juves & Prospects stay open-necked!
  if (
    !isJuveRole &&
    !isProspectRole &&
    (isHeavy ||
      isLeaderRole ||
      house === 'goliath' ||
      house === 'vansaar' ||
      house === 'enforcers' ||
      house === 'spyrers' ||
      house === 'squats' ||
      house === 'genestealer' ||
      house === 'escher')
  ) {
    const gorgetBucket = isLeaderRole || house === 'escher' || house === 'spyrers' ? buckets.trim : buckets.armor;
    gorgetBucket.push(
      buildConformalArmorShell(torso, {
        tMin: 0.77,
        tMax: isLeaderRole ? 0.905 : 0.875,
        thetaMin: isLeaderRole ? Math.PI * 0.02 : Math.PI * 0.08,
        thetaMax: isLeaderRole ? Math.PI * 0.98 : Math.PI * 0.92,
        tSegs: segs(4),
        thetaSegs: segs(14),
        innerOffset: 0.003,
        thickness: isLeaderRole ? 0.017 : isHeavy ? 0.015 : 0.011,
        bevelEdge: 0.46,
        profileRidge: (u, vv) => Math.sin(u * Math.PI) * vv * (isLeaderRole ? 0.011 : 0.007),
      })
    );
  }

  // --- 2. TRUE TOP-COVERING SPHERICAL-DOME PAULDRONS (TIER-GRADED & ASYMMETRIC MIX BY GANG) ---
  const isNaturallyAsymGang =
    house === 'escher' ||
    house === 'nomads' ||
    house === 'outcasts' ||
    house === 'cawdor' ||
    house === 'venators' ||
    house === 'chaos_helot';
  const juveBareShoulders = isJuveRole && !isHeavy && (cfg.seed & 2) !== 0;
  const showPauldronL =
    !juveBareShoulders &&
    v.pauldronMode !== 'right_only' &&
    !(isNaturallyAsymGang && !isHeavy && !isLeaderRole && v.pauldronMode === 'both' && v.pouchLayout % 2 === 1);
  const showPauldronR =
    !juveBareShoulders &&
    v.pauldronMode !== 'left_only' &&
    !(isNaturallyAsymGang && !isHeavy && !isLeaderRole && v.pauldronMode === 'both' && v.pouchLayout % 2 === 0);

  const armTLocal = Math.pow(cfg.proportions.armThickness, 0.88) * Math.pow(cfg.widthScale, 0.20);

  ([-1, 1] as const).forEach((side) => {
    const show = side < 0 ? showPauldronL : showPauldronR;
    if (!show) return;

    const armSampler = side < 0 ? a.surfaces.armL : a.surfaces.armR;
    const shPt = side < 0 ? a.shLPt : a.shRPt;
    const clavBone: SkinnedBoneName = side < 0 ? 'clavicleL' : 'clavicleR';
    const upArmBone: SkinnedBoneName = side < 0 ? 'upperArmL' : 'upperArmR';
    const pauldronTopW = makeWeights([['chest', 0.22], [clavBone, 0.44], [upArmBone, 0.34]]);
    const pauldronBotW = makeWeights([[clavBone, 0.10], [upArmBone, 0.90]]);

    const isChampHeavySide =
      isChampRole &&
      ((side < 0 && v.pauldronMode === 'heavy_left') || (side > 0 && v.pauldronMode === 'heavy_right'));
    const isHeavySide =
      !isJuveRole &&
      !isProspectRole &&
      (isHeavy ||
        isLeaderRole ||
        isChampHeavySide ||
        (side < 0 && v.pauldronMode === 'heavy_left') ||
        (side > 0 && v.pauldronMode === 'heavy_right') ||
        house === 'goliath' ||
        house === 'corpsegrinder' ||
        house === 'enforcers' ||
        house === 'squats');

    const hazardPauldron =
      (isOrlock && (side === -1 || isLeaderRole || isChampRole)) ||
      (v.hasHazardStripes && !isOrlock && !isJuveRole && side === -1);

    const pBucket = hazardPauldron
      ? buckets.trim
      : house === 'corpsegrinder' || house === 'chaos_helot'
      ? buckets.steel
      : buckets.armor;

    const tierPauldronScale = isLeaderRole
      ? 1.12
      : isChampHeavySide
      ? 1.15
      : isProspectRole
      ? 0.84
      : isJuveRole
      ? 0.78
      : 1.0;

    const pauldronThick =
      cfg.role === 'Brute'
        ? 0.024
        : isLeaderRole || isChampHeavySide
        ? 0.020
        : isHeavySide
        ? 0.018
        : isJuveRole || isProspectRole
        ? 0.011
        : house === 'escher'
        ? 0.012
        : 0.015;

    // Anchor dome center slightly inward and above shPt so phiMin cleanly domes OVER the top of the shoulder!
    const domeCenter = new THREE.Vector3(
      shPt.x - side * 0.018 * armTLocal,
      shPt.y - 0.012,
      shPt.z
    );
    const baseRx = (isHeavySide ? 0.112 : house === 'escher' ? 0.088 : 0.098) * armTLocal * tierPauldronScale;
    const baseRy = (isHeavySide ? 0.104 : house === 'escher' ? 0.082 : 0.092) * Math.max(0.92, armTLocal) * tierPauldronScale;
    const baseRz = (isHeavySide ? 0.102 : house === 'escher' ? 0.084 : 0.092) * armTLocal * tierPauldronScale;

    const domeOpts: TopPauldronDomeOpts = {
      center: domeCenter,
      side,
      rx: baseRx,
      ry: baseRy,
      rz: baseRz,
      phiMin: isHeavySide ? 0.06 * Math.PI : 0.10 * Math.PI, // covers top of clavicle/shoulder crown!
      phiMax: isHeavySide ? 0.68 * Math.PI : isJuveRole || isProspectRole ? 0.50 * Math.PI : 0.58 * Math.PI,
      azHalf: isHeavySide ? 0.58 * Math.PI : isJuveRole || isProspectRole ? 0.44 * Math.PI : 0.50 * Math.PI,
      thickness: pauldronThick,
      uSegs: segs(hazardPauldron ? 22 : 16),
      vSegs: segs(hazardPauldron ? 12 : 9),
      topW: pauldronTopW,
      botW: pauldronBotW,
      blendWeights,
      rimLip: isHeavySide ? 0.0065 : 0.004,
      colorFn: hazardPauldron ? makeHazardColorFn(6.8, 3.6, side > 0) : undefined,
    };

    // 1. Primary top-covering spherical-dome shoulder pauldron!
    pBucket.push(buildTopCoveringPauldronDome(domeOpts));

    // 2. Orlock bolted industrial girder flange + hex bolts right along the shoulder crown & lower rim!
    if (isOrlock && !isJuveRole) {
      const girderOpts: TopPauldronDomeOpts = {
        ...domeOpts,
        phiMin: 0.07 * Math.PI,
        phiMax: 0.22 * Math.PI,
        azHalf: domeOpts.azHalf * 0.94,
        thickness: pauldronThick + 0.006,
        uSegs: segs(14),
        vSegs: 3,
        colorFn: undefined,
        rgbTint: [0.82, 0.84, 0.86],
      };
      buckets.steel.push(buildTopCoveringPauldronDome(girderOpts));
      for (const uBolt of [0.22, 0.5, 0.78]) {
        const sBolt = samplePauldronDome(domeOpts, uBolt, 0.18, pauldronThick + 0.008);
        buckets.steel.push(
          skinStaticPart(
            new THREE.CylinderGeometry(0.0085, 0.0085, 0.012, 6),
            matOnSurface(
              { position: sBolt.pos, normal: sBolt.normal, weight: sBolt.weight },
              0.003,
              1,
              1,
              1,
              new THREE.Euler(Math.PI / 2, 0, 0)
            ),
            sBolt.weight
          )
        );
      }
    }

    // 3. Secondary overlapping lower articulated pauldron lame hugging the upper deltoid below the dome
    const outerCenter = side > 0 ? 0 : Math.PI;
    const arcHalf = isHeavySide ? 1.50 : 1.30;
    if (!isJuveRole && !isProspectRole && (isHeavySide || isOrlock || isLeaderRole || isChampRole)) {
      const lowerHazard = isOrlock && !hazardPauldron;
      (lowerHazard ? buckets.trim : buckets.armor).push(
        buildConformalArmorShell(armSampler, {
          tMin: 0.22,
          tMax: isHeavySide ? 0.36 : 0.31,
          thetaMin: outerCenter - arcHalf * 0.88,
          thetaMax: outerCenter + arcHalf * 0.88,
          tSegs: segs(lowerHazard ? 6 : 4),
          thetaSegs: segs(lowerHazard ? 18 : 12),
          innerOffset: 0.0035,
          thickness: pauldronThick * 0.76,
          bevelEdge: 0.46,
          rgbTint: [0.92, 0.92, 0.95],
          colorFn: lowerHazard ? makeHazardColorFn(7.5, 2.8, side > 0) : undefined,
        })
      );
    }

    // 3b. CHAMPION HEAVY-SHOULDER FACTION SIGNATURE CREST (tailored to each house!)
    if (isChampHeavySide) {
      const sCrown = samplePauldronDome(domeOpts, 0.5, 0.16, pauldronThick + 0.006);
      if (house === 'vansaar' || house === 'enforcers' || house === 'spyrers') {
        // Disciplined/Hi-Tech Champion: sleek tactical rank crest-fin + glowing officer badge!
        buckets.trim.push(
          skinStaticPart(
            makeBevelPlate(0.022, 0.082, 0.058, 0.004),
            matOnSurface({ position: sCrown.pos, normal: sCrown.normal, weight: sCrown.weight }, 0.028),
            sCrown.weight
          )
        );
        buckets.accent.push(
          skinStaticPart(
            makeBevelPlate(0.026, 0.022, 0.044, 0.002),
            matOnSurface({ position: sCrown.pos, normal: sCrown.normal, weight: sCrown.weight }, 0.052),
            sCrown.weight
          )
        );
      } else if (house === 'orlock' || house === 'squats') {
        // Road Sergeant / Squat Drill-Kyn Champion: bolted heavy bumper bar + rivet studs / work-lamp!
        buckets.steel.push(
          skinStaticPart(
            makeBevelPlate(0.092, 0.028, 0.036, 0.005),
            matOnSurface({ position: sCrown.pos, normal: sCrown.normal, weight: sCrown.weight }, 0.016),
            sCrown.weight
          )
        );
        for (const uSt of [0.25, 0.75]) {
          const sSt = samplePauldronDome(domeOpts, uSt, 0.22, pauldronThick + 0.004);
          buckets.trim.push(
            skinStaticPart(
              new THREE.CylinderGeometry(0.012, 0.012, 0.024, 6),
              matOnSurface(
                { position: sSt.pos, normal: sSt.normal, weight: sSt.weight },
                0.014,
                1,
                1,
                1,
                new THREE.Euler(Math.PI / 2, 0, 0)
              ),
              sSt.weight,
              house === 'orlock' ? [1.14, 1.06, 0.40] : undefined,
              false
            )
          );
        }
      } else if (house === 'escher') {
        // Death-Maiden Champion: gilded twin swept blade-fins flanking a glowing chem-jewel!
        buckets.accent.push(
          skinStaticPart(
            new THREE.OctahedronGeometry(0.022, 0),
            matOnSurface({ position: sCrown.pos, normal: sCrown.normal, weight: sCrown.weight }, 0.022),
            sCrown.weight
          )
        );
        for (const uFin of [0.22, 0.78]) {
          const sFin = samplePauldronDome(domeOpts, uFin, 0.20, pauldronThick + 0.005);
          buckets.trim.push(
            skinStaticPart(
              makeBevelPlate(0.012, 0.078, 0.036, 0.002),
              matOnSurface(
                { position: sFin.pos, normal: sFin.normal, weight: sFin.weight },
                0.030,
                1,
                1,
                1,
                new THREE.Euler(0.18, 0, (uFin < 0.5 ? -1 : 1) * 0.28)
              ),
              sFin.weight
            )
          );
        }
      } else if (house === 'delaque') {
        // Phantom Champion: sleek dorsal shadow-vane fin + glowing spy-eye lens!
        buckets.steel.push(
          skinStaticPart(
            makeBevelPlate(0.014, 0.095, 0.048, 0.002),
            matOnSurface({ position: sCrown.pos, normal: sCrown.normal, weight: sCrown.weight }, 0.036),
            sCrown.weight
          )
        );
        buckets.accent.push(
          skinStaticPart(
            new THREE.SphereGeometry(0.012, 8, 6),
            matOnSurface({ position: sCrown.pos, normal: sCrown.normal, weight: sCrown.weight }, 0.018),
            sCrown.weight
          )
        );
      } else if (house === 'cawdor') {
        // Deacon Champion: nailed iron shoulder mini-censer & flickering candle stub!
        buckets.steel.push(
          skinStaticPart(
            new THREE.CylinderGeometry(0.026, 0.018, 0.042, 8),
            matOnSurface(
              { position: sCrown.pos, normal: sCrown.normal, weight: sCrown.weight },
              0.024,
              1,
              1,
              1,
              new THREE.Euler(Math.PI / 2, 0, 0)
            ),
            sCrown.weight
          )
        );
        buckets.accent.push(
          skinStaticPart(
            new THREE.ConeGeometry(0.018, 0.048, 8),
            matOnSurface(
              { position: sCrown.pos, normal: sCrown.normal, weight: sCrown.weight },
              0.056,
              1,
              1,
              1,
              new THREE.Euler(Math.PI / 2, 0, 0)
            ),
            sCrown.weight
          )
        );
      } else if (house === 'nomads' || house === 'genestealer') {
        // Watcher / Hybrid Champion: triple curved chitin carapace spines!
        for (const uSpk of [0.22, 0.50, 0.78]) {
          const sSpk = samplePauldronDome(domeOpts, uSpk, 0.22, pauldronThick + 0.004);
          buckets.trim.push(
            skinStaticPart(
              new THREE.ConeGeometry(0.014, uSpk === 0.5 ? 0.078 : 0.056, 6),
              matOnSurface(
                { position: sSpk.pos, normal: sSpk.normal, weight: sSpk.weight },
                0.030,
                1,
                1,
                1,
                new THREE.Euler(Math.PI / 2 - 0.24, 0, 0)
              ),
              sSpk.weight,
              [0.86, 0.80, 0.68],
              false
            )
          );
        }
      } else {
        // Goliath, Corpse Grinder, Chaos Helot, Venators, Outcasts: brutal trophy skull & twin iron spike rack!
        buckets.trim.push(
          skinStaticPart(
            geos.skullCharm,
            matOnSurface({ position: sCrown.pos, normal: sCrown.normal, weight: sCrown.weight }, 0.024, 1.15, 1.15, 1.15),
            sCrown.weight,
            [0.98, 0.94, 0.84],
            false
          )
        );
        for (const uSpk of [0.24, 0.76]) {
          const sSpk = samplePauldronDome(domeOpts, uSpk, 0.20, pauldronThick + 0.004);
          buckets.steel.push(
            skinStaticPart(
              new THREE.ConeGeometry(0.012, 0.072, 8),
              matOnSurface(
                { position: sSpk.pos, normal: sSpk.normal, weight: sSpk.weight },
                0.032,
                1,
                1,
                1,
                new THREE.Euler(Math.PI / 2, 0, 0)
              ),
              sSpk.weight
            )
          );
        }
      }
    }

    // 4. Surface-anchored individual pauldron ornaments seated flush on the curved dome!
    const orn = v.pauldronOrnament;
    if (orn === 'spikes' && (isHeavySide || side === -1)) {
      for (const uSp of [0.24, 0.5, 0.76]) {
        const sSp = samplePauldronDome(domeOpts, uSp, 0.34, pauldronThick);
        buckets.steel.push(
          skinStaticPart(
            new THREE.ConeGeometry(0.011, 0.052, 8),
            matOnSurface(
              { position: sSp.pos, normal: sSp.normal, weight: sSp.weight },
              0.022,
              1,
              1,
              1,
              new THREE.Euler(Math.PI / 2, 0, 0)
            ),
            sSp.weight
          )
        );
      }
    } else if ((orn === 'trim_ridge' || isLeaderRole) && !hazardPauldron) {
      buckets.trim.push(
        buildTopCoveringPauldronDome({
          ...domeOpts,
          phiMin: domeOpts.phiMax - 0.11 * Math.PI,
          phiMax: domeOpts.phiMax + 0.015 * Math.PI,
          azHalf: domeOpts.azHalf * 0.98,
          thickness: pauldronThick + 0.0055,
          uSegs: segs(14),
          vSegs: 2,
          colorFn: undefined,
        })
      );
    } else if (orn === 'studs') {
      for (const uSt of [0.18, 0.4, 0.6, 0.82]) {
        const sSt = samplePauldronDome(domeOpts, uSt, 0.52, pauldronThick);
        buckets.trim.push(
          skinStaticPart(
            new THREE.SphereGeometry(0.0095, 8, 6),
            matOnSurface({ position: sSt.pos, normal: sSt.normal, weight: sSt.weight }, 0.005),
            sSt.weight
          )
        );
      }
    } else if (orn === 'chain_drape' && side === -1) {
      const cPts = [
        samplePauldronDome(domeOpts, 0.15, 0.35, pauldronThick + 0.010),
        samplePauldronDome(domeOpts, 0.50, 0.62, pauldronThick + 0.014),
        samplePauldronDome(domeOpts, 0.85, 0.35, pauldronThick + 0.010),
      ];
      appendChainAlongCurve(
        buckets.steel,
        cPts.map((pt) => pt.pos),
        6,
        0.011,
        cPts[1].weight
      );
    }
  });

  // --- 2b. SPECIALIST FACTION-AUTHENTIC SIGNATURE RIGS ---
  if (isSpecRole) {
    const specBaseX = -a.chestHalfW * 0.78;
    const specBaseY = a.neckPt.y - 0.02;
    const specBaseZ = a.chestPt.z - a.chestDepth * 0.72;

    if (house === 'escher') {
      // Escher Chem-Alchemist Specialist: twin glowing overhead chem-brewing tanks + brass valves + arching hoses!
      for (const side of [-1, 1] as const) {
        const tx = side * a.chestHalfW * 0.68;
        const ty = a.neckPt.y + 0.095;
        const tz = a.chestPt.z - a.chestDepth * 1.18;
        buckets.accent.push(
          skinStaticPart(new THREE.CylinderGeometry(0.034, 0.034, 0.20, 12), matTRS(tx, ty, tz, -0.10, 0, side * 0.14), chestW)
        );
        buckets.trim.push(
          skinStaticPart(new THREE.CylinderGeometry(0.040, 0.040, 0.026, 12), matTRS(tx, ty + 0.105, tz - 0.01, -0.10, 0, side * 0.14), chestW)
        );
        buckets.trim.push(
          skinStaticPart(new THREE.CylinderGeometry(0.040, 0.040, 0.026, 12), matTRS(tx, ty - 0.10, tz + 0.01, -0.10, 0, side * 0.14), chestW)
        );
        buckets.steel.push(
          buildRibbedHoseGeo(
            [
              new THREE.Vector3(tx, ty + 0.115, tz - 0.01),
              new THREE.Vector3(tx * 1.18, a.neckPt.y + 0.14, a.chestPt.z + 0.02),
              new THREE.Vector3(side * a.chestHalfW * 0.56, a.chestPt.y + 0.04, a.chestPt.z + a.chestDepth * 0.85),
            ],
            0.011,
            chestW,
            chestW,
            10,
            6
          )
        );
      }
    } else if (house === 'goliath') {
      // Goliath Stimm-Forge Specialist: twin oversized pressurized stimm-injector silos + iron cages + thick hoses!
      for (const side of [-1, 1] as const) {
        const sx = side * a.chestHalfW * 0.74;
        const sy = a.neckPt.y + 0.11;
        const sz = a.chestPt.z - a.chestDepth * 1.16;
        buckets.steel.push(
          skinStaticPart(new THREE.CylinderGeometry(0.052, 0.056, 0.25, 12), matTRS(sx, sy, sz, -0.12, 0, side * 0.16), chestW)
        );
        buckets.accent.push(
          skinStaticPart(new THREE.CylinderGeometry(0.055, 0.055, 0.075, 12), matTRS(sx, sy + 0.02, sz, -0.12, 0, side * 0.16), chestW)
        );
        buckets.trim.push(
          skinStaticPart(new THREE.CylinderGeometry(0.044, 0.056, 0.032, 10), matTRS(sx, sy + 0.135, sz - 0.016, -0.12, 0, side * 0.16), chestW)
        );
      }
      buckets.steel.push(
        buildRibbedHoseGeo(
          [
            new THREE.Vector3(-a.chestHalfW * 0.74, a.neckPt.y + 0.22, a.chestPt.z - a.chestDepth * 1.16),
            new THREE.Vector3(-a.chestHalfW * 1.15, a.chestPt.y + 0.02, a.chestPt.z - 0.04),
            new THREE.Vector3(-a.chestHalfW * 0.65, a.pelvisPt.y + 0.08, a.chestPt.z + a.chestDepth * 0.65),
          ],
          0.018,
          chestW,
          pelvisW,
          12,
          7
        )
      );
    } else if (house === 'cawdor') {
      // Cawdor Zealot Specialist: riveted promethium fuel drum + braided flame hose + blazing shoulder censer!
      buckets.steel.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.072, 0.072, 0.24, 12),
          matTRS(0, a.chestPt.y + a.torsoH * 0.24, a.chestPt.z - a.chestDepth * 1.24, 0, 0, Math.PI / 2),
          chestW
        )
      );
      buckets.trim.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.076, 0.076, 0.022, 12),
          matTRS(-0.07, a.chestPt.y + a.torsoH * 0.24, a.chestPt.z - a.chestDepth * 1.24, 0, 0, Math.PI / 2),
          chestW
        )
      );
      // Blazing shoulder iron brazier rising above right shoulder
      buckets.steel.push(
        skinStaticPart(new THREE.CylinderGeometry(0.011, 0.014, 0.24, 8), matTRS(specBaseX, specBaseY + 0.11, specBaseZ, -0.08, 0, -0.12), chestW)
      );
      buckets.steel.push(
        skinStaticPart(new THREE.CylinderGeometry(0.042, 0.026, 0.056, 8), matTRS(specBaseX - 0.018, specBaseY + 0.23, specBaseZ - 0.01), chestW)
      );
      buckets.accent.push(
        skinStaticPart(new THREE.ConeGeometry(0.032, 0.085, 8), matTRS(specBaseX - 0.018, specBaseY + 0.29, specBaseZ - 0.01), chestW)
      );
      buckets.steel.push(
        buildRibbedHoseGeo(
          [
            new THREE.Vector3(-0.09, a.chestPt.y + a.torsoH * 0.24, a.chestPt.z - a.chestDepth * 1.24),
            new THREE.Vector3(-a.chestHalfW * 1.12, a.chestPt.y - 0.04, a.chestPt.z - 0.06),
            new THREE.Vector3(-a.chestHalfW * 0.82, a.pelvisPt.y + 0.05, a.chestPt.z + a.chestDepth * 0.42),
          ],
          0.015,
          chestW,
          pelvisW,
          12,
          7
        )
      );
    } else if (house === 'corpsegrinder') {
      // Corpse Grinder Flenser Specialist: iron meat-hook trophy bar + dangling chain + twin crimson blood-vial canisters!
      buckets.steel.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.012, 0.012, a.chestHalfW * 1.9, 8),
          matTRS(0, a.neckPt.y + 0.14, a.chestPt.z - a.chestDepth * 1.18, 0, 0, Math.PI / 2),
          chestW
        )
      );
      for (const side of [-1, 1] as const) {
        const hx = side * a.chestHalfW * 0.78;
        buckets.steel.push(
          skinStaticPart(new THREE.CylinderGeometry(0.010, 0.012, 0.18, 8), matTRS(hx, a.neckPt.y + 0.05, a.chestPt.z - a.chestDepth * 1.16), chestW)
        );
        // Curved meat-hook & crimson blood-vial hanging off rack
        buckets.steel.push(
          skinStaticPart(
            new THREE.TorusGeometry(0.028, 0.008, 6, 12, Math.PI * 1.35),
            matTRS(hx, a.neckPt.y + 0.19, a.chestPt.z - a.chestDepth * 1.18, 0, 0, side * 0.4),
            chestW
          )
        );
        buckets.accent.push(
          skinStaticPart(
            new THREE.CylinderGeometry(0.026, 0.026, 0.14, 10),
            matTRS(side * a.chestHalfW * 0.46, a.neckPt.y + 0.02, a.chestPt.z - a.chestDepth * 1.24),
            chestW
          )
        );
      }
      appendChainAlongCurve(
        buckets.steel,
        [
          new THREE.Vector3(-a.chestHalfW * 0.75, a.neckPt.y + 0.13, a.chestPt.z - a.chestDepth * 1.18),
          new THREE.Vector3(0, a.neckPt.y + 0.04, a.chestPt.z - a.chestDepth * 1.28),
          new THREE.Vector3(a.chestHalfW * 0.75, a.neckPt.y + 0.13, a.chestPt.z - a.chestDepth * 1.18),
        ],
        8,
        0.013,
        chestW
      );
    } else if (house === 'chaos_helot') {
      // Chaos Helot Witch/Cult Specialist: dorsal iron warp-brazier cauldron + hovering warp flame + ritual chains!
      const bzY = a.neckPt.y + 0.18;
      const bzZ = a.chestPt.z - a.chestDepth * 1.20;
      buckets.steel.push(
        skinStaticPart(new THREE.CylinderGeometry(0.013, 0.016, 0.24, 8), matTRS(0, bzY - 0.12, bzZ, -0.08, 0, 0), chestW)
      );
      buckets.steel.push(
        skinStaticPart(new THREE.CylinderGeometry(0.068, 0.036, 0.072, 8), matTRS(0, bzY, bzZ), chestW)
      );
      buckets.accent.push(
        skinStaticPart(new THREE.OctahedronGeometry(0.042, 0), matTRS(0, bzY + 0.068, bzZ), chestW)
      );
      for (const side of [-1, 1] as const) {
        buckets.steel.push(
          skinStaticPart(new THREE.ConeGeometry(0.012, 0.085, 6), matTRS(side * 0.068, bzY + 0.04, bzZ, 0, 0, side * -0.42), chestW)
        );
      }
      appendChainAlongCurve(
        buckets.steel,
        [
          new THREE.Vector3(-0.06, bzY - 0.02, bzZ),
          new THREE.Vector3(-a.chestHalfW * 0.92, a.chestPt.y + 0.04, a.chestPt.z - 0.02),
          new THREE.Vector3(-a.chestHalfW * 0.56, a.pelvisPt.y + 0.08, a.chestPt.z + a.chestDepth * 0.55),
        ],
        9,
        0.012,
        chestW
      );
    } else if (house === 'nomads' || house === 'genestealer') {
      // Ash Waste Nomads Stormcaller / Genestealer Seismic Specialist: tall weather/seismic beacon staff + storm/power canister!
      const mastX = specBaseX;
      const mastY = a.neckPt.y + 0.20;
      const mastZ = a.chestPt.z - a.chestDepth * 1.16;
      buckets.steel.push(
        skinStaticPart(new THREE.CylinderGeometry(0.010, 0.014, 0.52, 8), matTRS(mastX, mastY, mastZ, -0.08, 0, -0.08), chestW)
      );
      buckets.trim.push(
        skinStaticPart(new THREE.TorusGeometry(0.048, 0.010, 6, 14), matTRS(mastX - 0.02, mastY + 0.22, mastZ - 0.02), chestW)
      );
      buckets.accent.push(
        skinStaticPart(new THREE.OctahedronGeometry(0.026, 0), matTRS(mastX - 0.02, mastY + 0.22, mastZ - 0.02), chestW)
      );
      buckets.steel.push(
        skinStaticPart(new THREE.CylinderGeometry(0.042, 0.042, 0.18, 10), matTRS(-specBaseX * 0.85, a.chestPt.y + a.torsoH * 0.24, mastZ - 0.02), chestW)
      );
      buckets.steel.push(
        buildRibbedHoseGeo(
          [
            new THREE.Vector3(mastX, a.chestPt.y + a.torsoH * 0.14, mastZ),
            new THREE.Vector3(-a.chestHalfW * 1.06, a.chestPt.y - 0.06, a.chestPt.z - 0.04),
            new THREE.Vector3(-a.chestHalfW * 0.82, a.pelvisPt.y + 0.04, a.chestPt.z + a.chestDepth * 0.34),
          ],
          0.013,
          chestW,
          pelvisW,
          12,
          7
        )
      );
    } else if (house === 'delaque') {
      // Delaque Spy-Tech Specialist: slender dorsal optic-probe stalk + glowing teal spy-eye lens + neural spine cable!
      const prX = specBaseX * 0.88;
      const prY = a.neckPt.y + 0.14;
      const prZ = a.chestPt.z - a.chestDepth * 0.92;
      buckets.steel.push(
        buildRibbedHoseGeo(
          [
            new THREE.Vector3(prX * 0.65, a.chestPt.y + a.torsoH * 0.16, a.chestPt.z - a.chestDepth * 1.12),
            new THREE.Vector3(prX * 1.08, prY + 0.05, prZ + 0.04),
            new THREE.Vector3(prX, prY + 0.03, a.chestPt.z + 0.06),
          ],
          0.011,
          chestW,
          chestW,
          10,
          7
        )
      );
      buckets.steel.push(
        skinStaticPart(new THREE.SphereGeometry(0.030, 10, 8), matTRS(prX, prY + 0.03, a.chestPt.z + 0.075), chestW)
      );
      buckets.accent.push(
        skinStaticPart(new THREE.CylinderGeometry(0.017, 0.017, 0.016, 10), matTRS(prX, prY + 0.03, a.chestPt.z + 0.104, Math.PI / 2, 0, 0), chestW)
      );
    } else {
      // Tech / Industrial / Disciplined Specialists (Van Saar, Enforcers, Orlock, Squats, Spyrers, Venators, Outcasts):
      // Shoulder-mounted servo-auspex targeting gimbal, twin glowing lenses, tall whip aerial, data-slate & feed hose!
      buckets.steel.push(
        skinStaticPart(
          makeBevelPlate(0.032, 0.16, 0.032, 0.004),
          matTRS(specBaseX, specBaseY + 0.075, specBaseZ, 0.18, 0, -0.14),
          chestW
        )
      );
      const podX = specBaseX - 0.032;
      const podY = a.neckPt.y + 0.145;
      const podZ = a.chestPt.z + 0.025;
      buckets.armor.push(
        skinStaticPart(
          makeBevelPlate(0.068, 0.056, 0.088, 0.008),
          matTRS(podX, podY, podZ, 0.04, 0, 0),
          chestW
        )
      );
      // Orlock industrial yellow/black hazard visor cap on top of the servo-auspex housing!
      if (isOrlock) {
        buckets.trim.push(
          skinStaticPart(
            makeBevelPlate(0.072, 0.016, 0.092, 0.003),
            matTRS(podX, podY + 0.034, podZ, 0.04, 0, 0),
            chestW,
            [1.14, 1.06, 0.40],
            false
          )
        );
      }
      buckets.accent.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.018, 0.018, 0.018, 12),
          matTRS(podX - 0.014, podY + 0.004, podZ + 0.046, Math.PI / 2, 0, 0),
          chestW
        )
      );
      buckets.accent.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.011, 0.011, 0.016, 10),
          matTRS(podX + 0.016, podY - 0.006, podZ + 0.046, Math.PI / 2, 0, 0),
          chestW
        )
      );
      buckets.steel.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.005, 0.008, 0.44, 6),
          matTRS(podX + 0.018, podY + 0.22, podZ - 0.025, -0.12, 0, -0.06),
          chestW
        )
      );
      buckets.trim.push(
        skinStaticPart(
          new THREE.SphereGeometry(0.013, 8, 6),
          matTRS(podX + 0.004, podY + 0.435, podZ - 0.075),
          chestW
        )
      );
      const sSlate = torso(0.64, Math.PI * 0.34);
      buckets.steel.push(
        skinStaticPart(makeBevelPlate(0.066, 0.052, 0.018, 0.004), matOnSurface(sSlate, 0.024), sSlate.weight)
      );
      buckets.accent.push(
        skinStaticPart(makeBevelPlate(0.048, 0.032, 0.006, 0.001), matOnSurface(sSlate, 0.034), sSlate.weight)
      );
      buckets.steel.push(
        buildRibbedHoseGeo(
          [
            new THREE.Vector3(-a.chestHalfW * 0.65, a.chestPt.y + a.torsoH * 0.14, a.chestPt.z - a.chestDepth * 1.15),
            new THREE.Vector3(-a.chestHalfW * 1.08, a.chestPt.y - a.torsoH * 0.06, a.chestPt.z - a.chestDepth * 0.35),
            new THREE.Vector3(-a.chestHalfW * 0.88, a.pelvisPt.y + 0.04, a.chestPt.z + a.chestDepth * 0.32),
          ],
          0.014,
          chestW,
          pelvisW,
          12,
          7
        )
      );
    }
  }

  // --- 3. CONFORMAL FOREARM VAMBRACES, PATELLA KNEE COPS, FLUTED GREAVES & HINGED TASSETS ---
  ([-1, 1] as const).forEach((side) => {
    const armSampler = side < 0 ? a.surfaces.armL : a.surfaces.armR;
    const legSampler = side < 0 ? a.surfaces.legL : a.surfaces.legR;
    const outerCenter = side > 0 ? 0 : Math.PI;

    // Conformal armored vambrace / bracer hugging outer forearm (Juves wear only a slim single leather wrist wrap!)
    const showVambrace = !isJuveRole || side === 1;
    if (showVambrace) {
      const hazardVam = isOrlock && !isJuveRole && side === 1;
      const vamBucket = hazardVam
        ? buckets.trim
        : isJuveRole
        ? buckets.leather
        : isHeavy ||
          isLeaderRole ||
          isChampRole ||
          house === 'escher' ||
          house === 'vansaar' ||
          house === 'enforcers' ||
          house === 'spyrers' ||
          house === 'squats'
        ? buckets.armor
        : buckets.leather;
      vamBucket.push(
        buildConformalArmorShell(armSampler, {
          tMin: isJuveRole ? 0.72 : 0.58,
          tMax: 0.91,
          thetaMin: outerCenter - 1.75,
          thetaMax: outerCenter + 1.75,
          tSegs: segs(hazardVam ? 9 : 7),
          thetaSegs: segs(hazardVam ? 18 : 12),
          innerOffset: 0.0025,
          thickness: isJuveRole ? 0.007 : isHeavy || isLeaderRole ? 0.013 : 0.0095,
          bevelEdge: 0.45,
          profileRidge: (u, vv) => Math.exp(-Math.pow((u - 0.5) / 0.16, 2)) * 0.004 * Math.sin(vv * Math.PI),
          colorFn: hazardVam ? makeHazardColorFn(6.5, 4.2, true) : undefined,
        })
      );
    }

    // Conformal articulated patella knee cop (inherits exact knee-bend weights — zero float/clip!)
    const showKnee =
      (house !== 'delaque' || isHeavy || isLeaderRole) &&
      !(v.kneeGuardStyle === 'asym_left' && side === 1);
    if (showKnee) {
      const hazardKnee = isOrlock && !isJuveRole && side === 1;
      const kneeBucket = hazardKnee
        ? buckets.trim
        : isHeavy ||
          isLeaderRole ||
          isChampRole ||
          house === 'goliath' ||
          house === 'enforcers' ||
          house === 'vansaar' ||
          house === 'spyrers' ||
          house === 'squats' ||
          house === 'escher'
        ? buckets.armor
        : buckets.steel;
      const isFluted = v.kneeGuardStyle === 'fluted';
      kneeBucket.push(
        buildConformalArmorShell(legSampler, {
          tMin: 0.475,
          tMax: 0.595,
          thetaMin: Math.PI * 0.18,
          thetaMax: Math.PI * 0.82,
          tSegs: segs(hazardKnee ? 8 : 6),
          thetaSegs: segs(hazardKnee ? 16 : 10),
          innerOffset: 0.003,
          thickness: isHeavy || isLeaderRole ? 0.015 : isJuveRole ? 0.009 : 0.0115,
          bevelEdge: 0.52,
          profileRidge: (u, vv) => {
            const dome = Math.sin(u * Math.PI) * Math.sin(vv * Math.PI) * (isFluted ? 0.009 : 0.006);
            const flute = isFluted ? Math.exp(-Math.pow((u - 0.5) / 0.14, 2)) * 0.005 : 0;
            return dome + flute;
          },
          colorFn: hazardKnee ? makeHazardColorFn(6.5, 3.6, false) : undefined,
        })
      );
      if (v.kneeGuardStyle === 'studded' && !hazardKnee) {
        const sK = legSampler(0.54, Math.PI * 0.5);
        buckets.trim.push(
          skinStaticPart(
            new THREE.SphereGeometry(0.0085, 8, 6),
            matOnSurface(sK, 0.019),
            sK.weight
          )
        );
      }
    }

    // Conformal fluted armored shin greaves (skipped on agile Prospects & stripped-down Juves!)
    if (
      !isJuveRole &&
      !isProspectRole &&
      (isHeavy ||
        isLeaderRole ||
        isChampRole ||
        house === 'goliath' ||
        house === 'vansaar' ||
        house === 'enforcers' ||
        house === 'spyrers' ||
        house === 'squats' ||
        house === 'corpsegrinder')
    ) {
      buckets.armor.push(
        buildConformalArmorShell(legSampler, {
          tMin: 0.60,
          tMax: 0.93,
          thetaMin: Math.PI * 0.04,
          thetaMax: Math.PI * 0.96,
          tSegs: segs(8),
          thetaSegs: segs(12),
          innerOffset: 0.003,
          thickness: isHeavy || isLeaderRole ? 0.015 : 0.011,
          bevelEdge: 0.46,
          profileRidge: (u, vv) => Math.exp(-Math.pow((u - 0.5) / 0.14, 2)) * 0.006 * Math.sin(vv * Math.PI),
        })
      );
    }

    // Conformal hinged outer-thigh armor tassets (Leaders, Champions & heavy armored houses — never Juves/Prospects!)
    if (
      !isJuveRole &&
      !isProspectRole &&
      (isHeavy ||
        isLeaderRole ||
        isChampRole ||
        house === 'enforcers' ||
        house === 'goliath' ||
        house === 'squats' ||
        house === 'spyrers' ||
        house === 'escher')
    ) {
      const tassetBucket = house === 'escher' ? buckets.leather : buckets.armor;
      const thighBone: SkinnedBoneName = side < 0 ? 'thighL' : 'thighR';
      const tasTopW = makeWeights([['pelvis', 0.42], [thighBone, 0.58]]);
      const tasBotW = makeWeights([['pelvis', 0.08], [thighBone, 0.92]]);
      tassetBucket.push(
        buildConformalArmorShell(legSampler, {
          tMin: 0.05,
          tMax: 0.28,
          thetaMin: outerCenter - 0.98,
          thetaMax: outerCenter + 0.98,
          tSegs: segs(6),
          thetaSegs: segs(10),
          innerOffset: 0.0055,
          thickness: isHeavy || isLeaderRole ? 0.015 : 0.011,
          bevelEdge: 0.48,
          hemCurve: (u) => -0.025 * Math.sin(u * Math.PI),
          weightOverride: (_w, _u, vv) => blendWeights(tasTopW, tasBotW, vv),
        })
      );
    }
  });

  // --- 4. CONFORMAL UTILITY BELT + SURFACE-ANCHORED POUCHES, GRENADES, CANTEEN, HOLSTER & BANDOLIER ---
  const beltT = 0.205;
  buckets.leather.push(
    buildConformalArmorShell(torso, {
      tMin: 0.165,
      tMax: 0.245,
      thetaMin: 0,
      thetaMax: Math.PI * 2,
      tSegs: 3,
      thetaSegs: segs(24),
      innerOffset: 0.003,
      thickness: 0.012,
      bevelEdge: 0.35,
      rgbTint: [0.88, 0.85, 0.82],
    })
  );

  // Ornate belt buckle anchored flush at front center of belt
  const buckleS = torso(beltT, Math.PI * 0.5);
  buckets.trim.push(
    skinStaticPart(
      geos.beltBuckle,
      matOnSurface(buckleS, 0.017, 0.96, 0.96, 0.96),
      buckleS.weight,
      [1, 1, 1],
      false
    )
  );

  // Full conformal front & rear pelvic armor / reinforced leather breech plates (ZERO exposed groins or butts!)
  if (house !== 'delaque' && house !== 'cawdor') {
    const pelvicArmorBucket =
      isHeavy || house === 'vansaar' || house === 'spyrers' || house === 'enforcers' || house === 'squats'
        ? buckets.armor
        : buckets.leather;
    // Front groin guard & pelvic fauld
    pelvicArmorBucket.push(
      buildConformalArmorShell(torso, {
        tMin: 0.01,
        tMax: 0.185,
        thetaMin: Math.PI * 0.18,
        thetaMax: Math.PI * 0.82,
        tSegs: segs(5),
        thetaSegs: segs(10),
        innerOffset: 0.0035,
        thickness: isHeavy ? 0.016 : 0.0115,
        bevelEdge: 0.5,
        profileRidge: (u, vv) => Math.sin(u * Math.PI) * Math.sin(vv * Math.PI) * 0.007,
      })
    );
    // Matching rear glute/pelvic breech guard so back views of large/muscular models are 100% clothed & armored!
    pelvicArmorBucket.push(
      buildConformalArmorShell(torso, {
        tMin: 0.01,
        tMax: 0.185,
        thetaMin: -Math.PI * 0.84,
        thetaMax: -Math.PI * 0.16,
        tSegs: segs(5),
        thetaSegs: segs(10),
        innerOffset: 0.0035,
        thickness: isHeavy ? 0.014 : 0.0105,
        bevelEdge: 0.48,
        profileRidge: (u, vv) => Math.sin(u * Math.PI) * Math.sin(vv * Math.PI) * 0.004,
        rgbTint: [0.92, 0.90, 0.88],
      })
    );
  }

  if (eq.beltGear) {
    // Varied surface-anchored pouch / grenade / canteen layouts per individual!
    const layout = v.pouchLayout;
    const pouchAngles =
      layout === 0
        ? [Math.PI * 0.22, Math.PI * 0.78]
        : layout === 1
        ? [Math.PI * 0.18, Math.PI * 0.84, -Math.PI * 0.28]
        : layout === 2
        ? [Math.PI * 0.76, -Math.PI * 0.72]
        : [Math.PI * 0.24, -Math.PI * 0.24];

    for (const ang of pouchAngles) {
      const sp = torso(beltT - 0.02, ang);
      buckets.leather.push(
        skinStaticPart(
          geos.pouch,
          matOnSurface(sp, 0.022, 0.86, 0.86, 0.86),
          sp.weight,
          [0.92, 0.9, 0.88],
          false
        )
      );
    }

    // Multi-grenade cluster: ribbed frag + cylindrical krak/smoke grenade with brass ring!
    const grenAng = layout % 2 === 0 ? -Math.PI * 0.12 : Math.PI * 1.12;
    const sGren = torso(beltT - 0.018, grenAng);
    buckets.steel.push(
      skinStaticPart(
        geos.grenade,
        matOnSurface(sGren, 0.024, 0.88, 0.88, 0.88, new THREE.Euler(0.14, 0, -0.12)),
        sGren.weight,
        [0.86, 0.94, 0.82],
        false
      )
    );
    const sSmoke = torso(beltT - 0.016, grenAng + (layout % 2 === 0 ? 0.22 : -0.22));
    buckets.steel.push(
      skinStaticPart(
        new THREE.CylinderGeometry(0.014, 0.014, 0.056, 8),
        matOnSurface(sSmoke, 0.022, 1, 1, 1, new THREE.Euler(0.08, 0, 0.14)),
        sSmoke.weight,
        [0.72, 0.78, 0.82]
      )
    );
    buckets.trim.push(
      skinStaticPart(
        new THREE.TorusGeometry(0.009, 0.0025, 5, 10),
        matOnSurface(sSmoke, 0.024, 1, 1, 1, new THREE.Euler(0, 0, 0)),
        sSmoke.weight
      )
    );

    // Twin spare curved magazine carrier clipped onto front-side belt
    const magAng = layout % 2 === 0 ? Math.PI * 0.34 : Math.PI * 0.66;
    const sMag = torso(beltT - 0.022, magAng);
    buckets.leather.push(
      skinStaticPart(
        makeBevelPlate(0.044, 0.062, 0.024, 0.004),
        matOnSurface(sMag, 0.02, 1, 1, 1, new THREE.Euler(0, 0, magAng < Math.PI * 0.5 ? -0.14 : 0.14)),
        sMag.weight
      )
    );
    for (const mx of [-0.011, 0.011]) {
      buckets.steel.push(
        skinStaticPart(
          makeBevelPlate(0.015, 0.036, 0.018, 0.002),
          matOnSurface(sMag, 0.022, 1, 1, 1, new THREE.Euler(0.18, 0, mx * 6)).multiply(
            new THREE.Matrix4().makeTranslation(mx, 0.032, 0)
          ),
          sMag.weight,
          [0.78, 0.82, 0.86]
        )
      );
    }

    // Strapped combat knife in leather sheath (back-belt horizontal, chest diagonal, or opposite thigh!)
    const knifeSample =
      v.knifeMount === 'back_belt'
        ? torso(beltT - 0.015, -Math.PI * 0.5)
        : v.knifeMount === 'chest'
        ? torso(0.56, v.bandolierDir > 0 ? Math.PI * 0.72 : Math.PI * 0.28)
        : (v.holsterSide > 0 ? a.surfaces.legL : a.surfaces.legR)(0.26, v.holsterSide > 0 ? Math.PI - 0.2 : 0.2);
    const knifeRot =
      v.knifeMount === 'back_belt'
        ? new THREE.Euler(0, 0, Math.PI * 0.44)
        : v.knifeMount === 'chest'
        ? new THREE.Euler(0, 0, v.bandolierDir > 0 ? -0.68 : 0.68)
        : new THREE.Euler(0, 0, v.holsterSide > 0 ? 0.12 : -0.12);
    const knifeMat = matOnSurface(knifeSample, 0.024, 1, 1, 1, knifeRot);
    buckets.leather.push(
      skinStaticPart(
        makeBevelPlate(0.026, 0.135, 0.014, 0.003),
        knifeMat.clone(),
        knifeSample.weight,
        [0.86, 0.78, 0.7]
      )
    );
    buckets.steel.push(
      skinStaticPart(
        makeBevelPlate(0.044, 0.011, 0.016, 0.002),
        knifeMat.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.07, 0)),
        knifeSample.weight
      )
    );
    buckets.leather.push(
      skinStaticPart(
        new THREE.CylinderGeometry(0.009, 0.01, 0.056, 8),
        knifeMat.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.102, 0)),
        knifeSample.weight,
        [0.52, 0.44, 0.38]
      )
    );
    buckets.trim.push(
      skinStaticPart(
        new THREE.SphereGeometry(0.011, 8, 6),
        knifeMat.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.132, 0)),
        knifeSample.weight
      )
    );

    // Sculpted canteen + rolled utility rope coil / belt auspex scanner anchored flush on rear belt flank
    const cantAng = layout % 2 === 0 ? -Math.PI * 0.78 : -Math.PI * 0.22;
    const sCant = torso(beltT - 0.02, cantAng);
    buckets.leather.push(
      skinStaticPart(
        geos.canteen,
        matOnSurface(sCant, 0.024, 0.9, 0.9, 0.9),
        sCant.weight,
        [0.9, 0.88, 0.85],
        false
      )
    );
    const auxAng = layout % 2 === 0 ? -Math.PI * 0.26 : -Math.PI * 0.74;
    const sAux = torso(beltT - 0.018, auxAng);
    if (house === 'vansaar' || house === 'enforcers' || house === 'delaque' || house === 'spyrers') {
      // Tactical auspex belt scanner with glowing screen
      buckets.steel.push(
        skinStaticPart(makeBevelPlate(0.046, 0.064, 0.022, 0.004), matOnSurface(sAux, 0.022), sAux.weight)
      );
      buckets.accent.push(
        skinStaticPart(
          makeBevelPlate(0.032, 0.028, 0.006, 0.001),
          matOnSurface(sAux, 0.033).multiply(new THREE.Matrix4().makeTranslation(0, 0.01, 0)),
          sAux.weight
        )
      );
    } else {
      // Rolled braided underhive climbing rope coil clipped to belt!
      for (let r = 0; r < 3; r++) {
        buckets.cloth.push(
          skinStaticPart(
            new THREE.TorusGeometry(0.032, 0.008, 6, 14),
            matOnSurface(sAux, 0.018 + r * 0.011),
            sAux.weight,
            [1.15, 1.02, 0.78]
          )
        );
      }
    }

    // Surface-anchored thigh pistol holster (left or right thigh per fighter!)
    const hSide = v.holsterSide;
    const hLegSampler = hSide < 0 ? a.surfaces.legL : a.surfaces.legR;
    const hOuterAng = hSide > 0 ? 0.18 : Math.PI - 0.18;
    const sHol = hLegSampler(0.24, hOuterAng);
    buckets.leather.push(
      skinStaticPart(
        makeBevelPlate(0.064, 0.135, 0.044, 0.008),
        matOnSurface(sHol, 0.024, 1, 1, 1, new THREE.Euler(0, 0, hSide * -0.06)),
        sHol.weight
      )
    );
    const sGrip = hLegSampler(0.14, hOuterAng);
    buckets.steel.push(
      skinStaticPart(
        makeBevelPlate(0.042, 0.048, 0.024, 0.005),
        matOnSurface(sGrip, 0.026, 1, 1, 1, new THREE.Euler(0.22, 0, hSide * -0.18)),
        sGrip.weight
      )
    );

    // Glowing chem-stimm ampoule vial rack on opposite thigh or upper chest!
    if (v.hasChemVials) {
      const oppSide = -hSide;
      const oppLeg = oppSide < 0 ? a.surfaces.legL : a.surfaces.legR;
      const sVial = oppLeg(0.26, oppSide > 0 ? 0.24 : Math.PI - 0.24);
      const vMat = matOnSurface(sVial, 0.022);
      buckets.steel.push(
        skinStaticPart(makeBevelPlate(0.064, 0.02, 0.022, 0.003), vMat.clone().multiply(new THREE.Matrix4().makeTranslation(0, -0.026, 0)), sVial.weight)
      );
      buckets.steel.push(
        skinStaticPart(makeBevelPlate(0.064, 0.016, 0.022, 0.003), vMat.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.028, 0)), sVial.weight)
      );
      for (const vx of [-0.02, 0, 0.02]) {
        buckets.accent.push(
          skinStaticPart(
            new THREE.CylinderGeometry(0.0075, 0.0075, 0.056, 8),
            vMat.clone().multiply(new THREE.Matrix4().makeTranslation(vx, 0.001, 0.004)),
            sVial.weight
          )
        );
      }
    }

    // Sculpted wax purity seals with LIVE WIND-FLUTTERING parchment ribbons (zero extra draw calls!)
    if (v.hasPuritySeals && v.puritySealCount > 0) {
      const sealAnchors = [
        { s: torso(0.66, Math.PI * 0.28), out: 0.024, len: 0.145, w: 0.022 },
        { s: a.surfaces.armL(0.18, Math.PI - 0.35), out: 0.028, len: 0.13, w: 0.02 },
        { s: a.surfaces.legR(0.32, Math.PI * 0.42), out: 0.022, len: 0.125, w: 0.019 },
      ];
      for (let i = 0; i < Math.min(v.puritySealCount, sealAnchors.length); i++) {
        const sa = sealAnchors[i];
        const waxOrigin = sa.s.position.clone().addScaledVector(sa.s.normal, sa.out);
        // Sculpted crimson wax seal stamp
        buckets.cloth.push(
          skinStaticPart(
            new THREE.CylinderGeometry(0.014, 0.016, 0.008, 10),
            matOnSurface(sa.s, sa.out, 1, 1, 1, new THREE.Euler(Math.PI / 2, 0, 0)),
            sa.s.weight,
            [1.35, 0.24, 0.24]
          )
        );
        // Twin fluttering parchment ribbons routed into live clothFlow GPU wind shader!
        const rightAxis = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), sa.s.normal);
        if (rightAxis.lengthSq() < 0.001) rightAxis.set(1, 0, 0);
        rightAxis.normalize();
        for (const rIdx of [0, 1]) {
          const rLen = sa.len * (rIdx === 0 ? 1.0 : 0.78);
          const xOff = (rIdx === 0 ? -0.006 : 0.008);
          buckets.clothFlow.push(
            helpers.buildSculptedClothSheet({
              uSegs: 2,
              vSegs: 6,
              rgbTint: [1.32, 1.22, 0.96],
              evaluate: (u, vv) => {
                const su = (u - 0.5) * sa.w;
                const flutter = Math.sin(vv * Math.PI * 2.2 + rIdx * 1.4) * 0.012 * vv;
                const pos = waxOrigin
                  .clone()
                  .addScaledVector(rightAxis, xOff + su + vv * (rIdx === 0 ? -0.01 : 0.014))
                  .addScaledVector(sa.s.normal, 0.008 + vv * 0.018 + flutter);
                pos.y -= vv * rLen;
                return { pos, weight: sa.s.weight, ao: 1.0 - vv * 0.08 };
              },
            })
          );
        }
      }
    }

    // Trophy skulls & draped front belt chains anchored strictly on belt surface (Leaders get twin flanking skulls!)
    if (cfg.trophyTier >= 1 || cfg.profile.hasTrophies) {
      const skullAngles =
        cfg.trophyTier >= 2
          ? [Math.PI * 0.92, Math.PI * 0.08]
          : [hSide > 0 ? Math.PI * 0.92 : Math.PI * 0.08];
      for (const skAng of skullAngles) {
        const sSk = torso(beltT - 0.035, skAng);
        buckets.trim.push(
          skinStaticPart(
            geos.skullCharm,
            matOnSurface(sSk, 0.028, 1.0, 1.0, 1.0),
            sSk.weight,
            [0.98, 0.94, 0.84],
            false
          )
        );
      }
    }
    if (cfg.profile.hasChains) {
      const chainPts = [0.85, 0.66, 0.5, 0.34, 0.15].map((f, idx) => {
        const sC = torso(beltT - (idx === 2 ? 0.065 : idx === 1 || idx === 3 ? 0.045 : 0.005), Math.PI * f);
        return sC.position.clone().addScaledVector(sC.normal, 0.022);
      });
      appendChainAlongCurve(buckets.steel, chainPts, 9, 0.012, pelvisW);
    }

    // Surface-conformal diagonal chest bandolier (Orlock gets brass shotgun shell loops! Others get chain or ribbed strap!)
    if (v.hasBandolier) {
      const dir = v.bandolierDir;
      const bSteps = 7;
      const bPts: THREE.Vector3[] = [];
      const bSamples: BodySurfaceSample[] = [];
      for (let i = 0; i <= bSteps; i++) {
        const u = i / bSteps;
        const bt = THREE.MathUtils.lerp(0.76, beltT + 0.01, u);
        const bAng = dir > 0
          ? THREE.MathUtils.lerp(Math.PI * 0.80, Math.PI * 0.18, u)
          : THREE.MathUtils.lerp(Math.PI * 0.20, Math.PI * 0.82, u);
        const sb = torso(bt, bAng);
        bSamples.push(sb);
        bPts.push(sb.position.clone().addScaledVector(sb.normal, 0.025));
      }
      if (isOrlock) {
        // Heavy leather work-bandolier loaded with individual brass-capped shotgun shells!
        buckets.leather.push(
          buildRibbedHoseGeo(bPts, 0.017, chestW, pelvisW, 14, 8, [0.78, 0.66, 0.58])
        );
        for (let i = 1; i < bSamples.length - 1; i++) {
          const sb = bSamples[i];
          const shMat = matOnSurface(sb, 0.032, 1, 1, 1, new THREE.Euler(0, 0, dir > 0 ? 0.65 : -0.65));
          buckets.cloth.push(
            skinStaticPart(
              new THREE.CylinderGeometry(0.0065, 0.0065, 0.032, 8),
              shMat.clone(),
              sb.weight,
              [1.35, 0.22, 0.18]
            )
          );
          buckets.trim.push(
            skinStaticPart(
              new THREE.CylinderGeometry(0.0072, 0.0072, 0.011, 8),
              shMat.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.016, 0)),
              sb.weight
            )
          );
        }
      } else if (house === 'goliath') {
        appendChainAlongCurve(buckets.steel, bPts, 10, 0.013, chestW);
      } else {
        buckets.leather.push(
          buildRibbedHoseGeo(bPts, 0.015, chestW, pelvisW, 14, 8, [0.85, 0.78, 0.72])
        );
      }
    }
  } else if (isJuveRole) {
    // Minimal Juve rookie belt loadout: just 1 scrappy ammo pouch & 1 frag grenade!
    const sJuvePouch = torso(beltT - 0.02, Math.PI * 0.24);
    buckets.leather.push(
      skinStaticPart(geos.pouch, matOnSurface(sJuvePouch, 0.02, 0.78, 0.78, 0.78), sJuvePouch.weight, [0.9, 0.88, 0.85], false)
    );
    const sJuveGren = torso(beltT - 0.018, Math.PI * 0.82);
    buckets.steel.push(
      skinStaticPart(geos.grenade, matOnSurface(sJuveGren, 0.022, 0.82, 0.82, 0.82), sJuveGren.weight, [0.86, 0.92, 0.82], false)
    );
  }
}

/**
 * Builds double-sided, leg-clearing, flared sculpted cloth garments (draped capes, 3-panel split
 * leg-clearing trenchcoats, Cawdor/Chaos rag-skirts, Corpse Grinder butcher aprons, Escher pleated
 * hip sashes, pleated tabards, Leader swallowtail banners, and Champion pennants) routed into the
 * live GPU-rippling clothFlow bucket with exact uv.y = 1 (pinned) -> 0 (billowing hem) AND
 * thigh-coupled lower weights so moving legs NEVER pierce cloth!
 */
export function appendFlowingClothAndRoleBanners(
  cfg: ResolvedFighterSculptConfig,
  a: SkinnedSculptAnchors,
  geos: SculptedGeoBank,
  buckets: SkinnedMaterialBuckets,
  helpers: SkinnedDetailHelpers
): void {
  const {
    makeWeights,
    blendWeights,
    skinStaticPart,
    buildConformalArmorShell,
    buildSculptedClothSheet,
  } = helpers;
  const house = cfg.houseId;
  const isLow = a.isLow;
  const torso = a.surfaces.torso;

  const chestW = makeWeights([['chest', 0.9], ['spine', 0.1]]);
  const capeTopW = makeWeights([['chest', 0.82], ['capeUpper', 0.18]]);
  const capeMidW = makeWeights([['capeUpper', 0.82], ['capeLower', 0.18]]);
  const capeBotW = makeWeights([['capeUpper', 0.22], ['capeLower', 0.78]]);
  const pelvisTopW = makeWeights([['pelvis', 0.86], ['spine', 0.14]]);
  const tailLThighW = makeWeights([['coatTailL', 0.56], ['thighL', 0.44]]);
  const tailRThighW = makeWeights([['coatTailR', 0.56], ['thighR', 0.44]]);
  const tailRearW = makeWeights([['coatTailL', 0.5], ['coatTailR', 0.5]]);

  // --- 1. DOUBLE-SIDED DRAPED SHOULDER CAPE (GRAND FULL BOSS CAPE FOR LEADERS, RUGGED HALF-CAPE FOR CHAMPIONS!) ---
  const isLeaderCloth = cfg.role === 'Leader';
  const isChampCloth = cfg.role === 'Champion';
  const isProspectCloth = cfg.role === 'Prospect';
  const forceCowlCloak = cfg.headVariant === 'hooded_cowl';
  if (cfg.hasCape || forceCowlCloak) {
    const isChampHalfCape = isChampCloth && !forceCowlCloak;
    const capeTopHalfW = a.chestHalfW * (isChampHalfCape ? 0.94 : isLeaderCloth ? 1.26 : 1.18);
    const capeBotHalfW = a.chestHalfW * (
      isChampHalfCape
        ? 1.48
        : isLeaderCloth
        ? 2.18
        : forceCowlCloak && !cfg.hasCape
        ? 1.65
        : 1.94
    );
    const capeDropH =
      (a.pelvisPt.y + a.torsoH * 0.36) *
      (isChampHalfCape
        ? 0.56
        : isLeaderCloth
        ? 0.96
        : forceCowlCloak && !cfg.hasCape
        ? 0.68
        : house === 'escher'
        ? 0.78
        : 0.88);
    const backAnchor = torso(0.78, -Math.PI * 0.5);
    const packClear = cfg.equipment.backPack ? 0.088 : 0.032;
    const topY = backAnchor.position.y + (forceCowlCloak ? 0.042 : isLeaderCloth ? 0.026 : 0.016);
    const topZ = backAnchor.position.z - packClear;
    const capeTint: [number, number, number] =
      isLeaderCloth
        ? [1.08, 1.04, 1.0]
        : house === 'goliath' || house === 'corpsegrinder' || house === 'chaos_helot'
        ? [0.92, 0.86, 0.8]
        : [1.0, 1.0, 1.0];

    buckets.clothFlow.push(
      buildSculptedClothSheet({
        uSegs: isLow ? 8 : 16,
        vSegs: isLow ? 8 : 16,
        rgbTint: capeTint,
        evaluate: (u, v) => {
          const s = (u - 0.5) * 2; // -1 left -> +1 right
          const halfW = THREE.MathUtils.lerp(capeTopHalfW, capeBotHalfW, Math.pow(v, 0.88));
          // Champion half-cape offsets asymmetrically across the heavy shoulder!
          const asymShift = isChampHalfCape ? -a.chestHalfW * 0.24 * (1 - v * 0.25) : 0;
          const x = s * halfW + asymShift;
          // Wrap tightly around shoulders at top (overlapping directly into cowl mantle!) then cascade behind heels!
          const shoulderWrapZ = (1 - v) * (1 - s * s) * -0.018 + (1 - v) * s * s * 0.068;
          const packArchZ = -Math.sin(Math.min(1, v / 0.38) * Math.PI * 0.5) * (cfg.equipment.backPack ? 0.068 : 0.022);
          const rearFlareZ = -(isLeaderCloth ? 0.185 : 0.155) * Math.pow(v, 1.25);
          // 5 sculpted vertical drape pleats deepening toward hem!
          const pleat = Math.sin(u * Math.PI * 5) * 0.022 * Math.pow(v, 0.85);
          const z = topZ + shoulderWrapZ + packArchZ + rearFlareZ + pleat;
          // Diagonal tattered sweep on Champion half-cape, regal scalloped hem on Leader!
          const hemJag = isChampHalfCape
            ? (u - 0.5) * 0.14 * v + Math.sin(u * Math.PI * 7) * 0.018 * v
            : house === 'cawdor' || house === 'chaos_helot'
            ? Math.sin(u * Math.PI * 9) * 0.032 * v
            : Math.cos(s * Math.PI * 0.5) * -0.032 * v;
          const y = topY - v * capeDropH + hemJag;

          const w =
            v < 0.45
              ? blendWeights(capeTopW, capeMidW, v / 0.45)
              : blendWeights(capeMidW, capeBotW, (v - 0.45) / 0.55);
          const ao = THREE.MathUtils.clamp(0.95 - v * 0.1 + pleat * 3.8, 0.72, 1.04);
          return { pos: new THREE.Vector3(x, y, z), weight: w, ao };
        },
      })
    );

    // Ornate metallic cloak clasps seated strictly on the upper chest surface!
    const claspAngles = isChampHalfCape ? [Math.PI * 0.75] : [Math.PI * 0.25, Math.PI * 0.75];
    const claspRadius = isLeaderCloth ? 0.024 : 0.018;
    for (const ang of claspAngles) {
      const sCl = torso(0.75, ang);
      buckets.trim.push(
        skinStaticPart(
          new THREE.CylinderGeometry(claspRadius, claspRadius * 1.1, 0.014, 10),
          matOnSurface(sCl, 0.022, 1, 1, 1, new THREE.Euler(Math.PI / 2, 0, 0)),
          sCl.weight
        )
      );
    }
  } else if (isProspectCloth) {
    // --- 1b. PROSPECT FACTION-AUTHENTIC NECKWEAR (NO fluttering cloth scarf on Goliath/Van Saar/Enforcers/Spyrers/Squats!) ---
    if (house === 'goliath') {
      // Goliath Forge-Born: heavy diagonal iron forge-chain harness across chest & shoulder!
      const chPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 6; i++) {
        const u = i / 6;
        const sb = torso(THREE.MathUtils.lerp(0.80, 0.24, u), THREE.MathUtils.lerp(Math.PI * 0.78, Math.PI * 0.22, u));
        chPts.push(sb.position.clone().addScaledVector(sb.normal, 0.020));
      }
      helpers.appendChainAlongCurve(buckets.steel, chPts, 10, 0.015, chestW);
    } else if (house === 'vansaar' || house === 'enforcers' || house === 'spyrers' || house === 'squats') {
      // Disciplined/Hi-Tech Prospects (Neotek, Rookie Enforcer, Drill-Runner): sleek armored aero-collar neckguard!
      buckets.armor.push(
        buildConformalArmorShell(torso, {
          tMin: 0.79,
          tMax: 0.90,
          thetaMin: -Math.PI * 0.95,
          thetaMax: Math.PI * 0.12,
          tSegs: 4,
          thetaSegs: isLow ? 8 : 14,
          innerOffset: 0.008,
          thickness: 0.014,
          bevelEdge: 0.46,
          rgbTint: [1.02, 1.04, 1.08],
        })
      );
      buckets.accent.push(
        skinStaticPart(
          helpers.makeBevelPlate(0.056, 0.014, 0.016, 0.002),
          matTRS(0, a.neckPt.y - 0.01, a.chestPt.z - a.chestDepth * 0.96),
          chestW
        )
      );
    } else {
      // Wyld Runner, Wrecker, Dust-Runner, Bonepicker, Psy-Gheist, Initiate, Outcast: wind-whipped scout scarf & tail!
      const isTatteredScarf = house === 'cawdor' || house === 'corpsegrinder' || house === 'chaos_helot';
      const isLongFlow = house === 'escher' || house === 'nomads';
      buckets.cloth.push(
        buildConformalArmorShell(torso, {
          tMin: 0.79,
          tMax: 0.90,
          thetaMin: 0,
          thetaMax: Math.PI * 2,
          tSegs: 4,
          thetaSegs: isLow ? 10 : 18,
          innerOffset: 0.008,
          thickness: 0.016,
          bevelEdge: 0.42,
          profileRidge: (u) => Math.sin(u * Math.PI * 6) * 0.004,
          rgbTint: house === 'delaque' ? [0.78, 0.82, 0.88] : [1.12, 1.08, 1.04],
        })
      );
      const scarfAnchor = torso(0.82, -Math.PI * 0.72);
      buckets.clothFlow.push(
        buildSculptedClothSheet({
          uSegs: 5,
          vSegs: isLow ? 6 : 12,
          rgbTint: house === 'delaque' ? [0.80, 0.84, 0.90] : [1.14, 1.10, 1.04],
          evaluate: (u, v) => {
            const s = (u - 0.5) * 2;
            const halfW = THREE.MathUtils.lerp(0.052, isLongFlow ? 0.032 : 0.022, v);
            const lenScale = isLongFlow ? 1.24 : 1.0;
            const waveX = Math.sin(v * Math.PI * 1.6) * 0.048 * v;
            const x = scarfAnchor.position.x - v * 0.14 * lenScale + waveX + s * halfW;
            const jag = isTatteredScarf ? Math.sin(u * Math.PI * 7) * 0.022 * v : 0;
            const y = scarfAnchor.position.y + 0.02 - v * 0.34 * lenScale - Math.pow(v, 1.4) * 0.08 + jag;
            const z = scarfAnchor.position.z - 0.05 - v * 0.32 * lenScale + Math.sin(u * Math.PI * 2) * 0.008 * v;
            const w = blendWeights(chestW, capeTopW, Math.min(1, v * 1.15));
            return { pos: new THREE.Vector3(x, y, z), weight: w, ao: 0.98 - v * 0.12 };
          },
        })
      );
    }
  }

  // --- 2. 3-PANEL SPLIT LEG-CLEARING TRENCHCOAT (DELAQUE, ASH WASTE NOMADS, VENATORS) ---
  if (cfg.hasLongcoat) {
    const coatLen = a.pelvisPt.y * 0.78;
    const coatBeltT = 0.21;

    // Helper for one A-line flared coat panel starting flush on the waist surface
    const addCoatPanel = (
      thStart: number,
      thEnd: number,
      botWeight: SkinWeightSpec,
      rearFlareExtra: number,
      uSegs: number,
      vSegs: number,
      tint: [number, number, number]
    ) => {
      buckets.clothFlow.push(
        buildSculptedClothSheet({
          uSegs,
          vSegs,
          rgbTint: tint,
          evaluate: (u, v) => {
            const ang = THREE.MathUtils.lerp(thStart, thEnd, u);
            const waistS = torso(coatBeltT, ang);
            // Generous outward A-line flare so thighs, knees, and shins NEVER clip the coat!
            const radialFlare = 0.022 + 0.115 * Math.pow(v, 1.08);
            const pleat = Math.sin(u * Math.PI * 4) * 0.014 * Math.pow(v, 0.9);
            const outN = waistS.normal.clone();
            outN.y = 0;
            if (outN.lengthSq() > 1e-6) outN.normalize();
            const pos = waistS.position
              .clone()
              .addScaledVector(outN, radialFlare + pleat);
            pos.y -= v * coatLen;
            pos.z -= rearFlareExtra * Math.pow(v, 1.2);

            const w = blendWeights(pelvisTopW, botWeight, Math.pow(v, 0.85));
            const ao = THREE.MathUtils.clamp(0.95 - v * 0.12 + pleat * 4.0, 0.72, 1.04);
            return { pos, weight: w, ao };
          },
        })
      );
    };

    // Left front-to-side coat flap (sweeps cleanly with left thigh!)
    addCoatPanel(
      Math.PI * 0.62,
      Math.PI * 1.32,
      tailLThighW,
      0.03,
      isLow ? 6 : 12,
      isLow ? 7 : 14,
      [1.0, 1.0, 1.0]
    );
    // Right front-to-side coat flap (sweeps cleanly with right thigh!)
    addCoatPanel(
      -Math.PI * 0.32,
      Math.PI * 0.38,
      tailRThighW,
      0.03,
      isLow ? 6 : 12,
      isLow ? 7 : 14,
      [1.0, 1.0, 1.0]
    );
    // Rear vent tail panel (flares dramatically rearward behind legs!)
    addCoatPanel(
      -Math.PI * 0.76,
      -Math.PI * 0.24,
      tailRearW,
      0.11,
      isLow ? 6 : 10,
      isLow ? 7 : 14,
      [0.92, 0.92, 0.95]
    );

    // Conformal upturned high trenchcoat collar hugging back & flanks of neck!
    buckets.cloth.push(
      buildConformalArmorShell(torso, {
        tMin: 0.77,
        tMax: house === 'delaque' ? 0.95 : 0.90,
        thetaMin: -Math.PI * 0.96,
        thetaMax: -Math.PI * 0.04,
        tSegs: 4,
        thetaSegs: isLow ? 8 : 14,
        innerOffset: 0.010,
        thickness: 0.011,
        bevelEdge: 0.35,
        profileRidge: (_u, vv) => vv * 0.016,
      })
    );
  }

  // --- 3. CAWDOR / CHAOS / OUTCAST LAYERED LEG-CLEARING TATTERED RAG-SKIRT ---
  if (cfg.hasRagSkirt) {
    const stripCount = isLow ? 8 : 12;
    const skirtLen = a.pelvisPt.y * 0.68;
    for (let i = 0; i < stripCount; i++) {
      const angCenter = (i / stripCount) * Math.PI * 2 + (house === 'cawdor' ? 0.22 : 0.05);
      // Leave slight front stride clearance gap
      const angHalf = 0.28 + (i % 3) * 0.04;
      const lenVar = skirtLen * (0.82 + ((i * 7) % 5) * 0.08);
      const isLeft = Math.cos(angCenter) < 0;
      const isRear = Math.sin(angCenter) < -0.35;
      const botW = isRear ? tailRearW : isLeft ? tailLThighW : tailRThighW;
      const tint: [number, number, number] =
        i % 3 === 0 ? [0.84, 0.79, 0.73] : i % 3 === 1 ? [1.0, 0.97, 0.93] : [0.74, 0.7, 0.65];

      buckets.clothFlow.push(
        buildSculptedClothSheet({
          uSegs: 4,
          vSegs: isLow ? 5 : 9,
          rgbTint: tint,
          evaluate: (u, v) => {
            const taper = 1.0 - v * 0.28;
            const ang = angCenter + (u - 0.5) * 2 * angHalf * taper;
            const ws = torso(0.205, ang);
            const outN = ws.normal.clone();
            outN.y = 0;
            if (outN.lengthSq() > 1e-6) outN.normalize();
            const flare = 0.02 + 0.115 * Math.pow(v, 1.12);
            const pos = ws.position.clone().addScaledVector(outN, flare);
            const jag = Math.sin(u * Math.PI * 3 + i) * 0.025 * v;
            pos.y -= v * lenVar + jag;
            const w = blendWeights(pelvisTopW, botW, Math.pow(v, 0.85));
            return { pos, weight: w, ao: 0.94 - v * 0.16 };
          },
        })
      );
    }

    // Conformal ragged shoulder shawl wrapping hunched upper back & shoulders
    buckets.cloth.push(
      buildConformalArmorShell(torso, {
        tMin: 0.68,
        tMax: 0.86,
        thetaMin: -Math.PI * 1.12,
        thetaMax: Math.PI * 0.12,
        tSegs: 4,
        thetaSegs: isLow ? 8 : 14,
        innerOffset: 0.008,
        thickness: 0.012,
        bevelEdge: 0.45,
        rgbTint: [0.88, 0.83, 0.77],
      })
    );
  }

  // --- 4. CORPSE GRINDER LEG-CLEARING BLOOD-STAINED BUTCHER APRON ---
  if (cfg.hasApron) {
    const apronLen = a.pelvisPt.y * 0.72;
    for (const side of [-1, 1] as const) {
      // Split front butcher apron into two overlapping thigh-coupled panels so thighs push it forward cleanly!
      const thStart = side < 0 ? Math.PI * 0.49 : Math.PI * 0.18;
      const thEnd = side < 0 ? Math.PI * 0.82 : Math.PI * 0.51;
      const botW = side < 0 ? tailLThighW : tailRThighW;
      buckets.clothFlow.push(
        buildSculptedClothSheet({
          uSegs: isLow ? 5 : 8,
          vSegs: isLow ? 6 : 12,
          rgbTint: [0.95, 0.74, 0.70],
          evaluate: (u, v) => {
            const ang = THREE.MathUtils.lerp(thStart, thEnd, u);
            const ws = torso(0.215, ang);
            const outN = ws.normal.clone();
            outN.y = 0;
            if (outN.lengthSq() > 1e-6) outN.normalize();
            const flare = 0.022 + 0.11 * Math.pow(v, 1.15);
            const fold = Math.sin(u * Math.PI * 3) * 0.01 * v;
            const pos = ws.position.clone().addScaledVector(outN, flare + fold);
            pos.y -= v * apronLen;
            const w = blendWeights(pelvisTopW, botW, Math.pow(v, 0.82));
            return { pos, weight: w, ao: 0.92 - v * 0.22 };
          },
        })
      );
    }
  }

  // --- 5. ESCHER LAYERED PLEATED HIP SASH & SWEEPING BATTLE-KILT ---
  if (cfg.hasHipSash) {
    const sashLen = a.pelvisPt.y * 0.58;
    // Asymmetric sweeping left-front pleated hip sash
    buckets.clothFlow.push(
      buildSculptedClothSheet({
        uSegs: isLow ? 6 : 10,
        vSegs: isLow ? 6 : 11,
        rgbTint: [1.0, 1.0, 1.0],
        evaluate: (u, v) => {
          const ang = THREE.MathUtils.lerp(Math.PI * 0.56, Math.PI * 1.24, u);
          const ws = torso(0.21, ang);
          const outN = ws.normal.clone();
          outN.y = 0;
          if (outN.lengthSq() > 1e-6) outN.normalize();
          const flare = 0.018 + 0.105 * Math.pow(v, 1.1);
          const pleat = Math.sin(u * Math.PI * 6) * 0.013 * v;
          const pos = ws.position.clone().addScaledVector(outN, flare + pleat);
          // Asymmetric diagonal hemline sweep!
          const diagDrop = THREE.MathUtils.lerp(0.62, 1.14, u);
          pos.y -= v * sashLen * diagDrop;
          const w = blendWeights(pelvisTopW, tailLThighW, Math.pow(v, 0.85));
          return { pos, weight: w, ao: 0.96 - v * 0.1 + pleat * 4.5 };
        },
      })
    );
    // Sweeping right-rear battle-kilt panel
    buckets.clothFlow.push(
      buildSculptedClothSheet({
        uSegs: isLow ? 6 : 10,
        vSegs: isLow ? 6 : 11,
        rgbTint: [0.94, 0.92, 0.97],
        evaluate: (u, v) => {
          const ang = THREE.MathUtils.lerp(-Math.PI * 0.72, Math.PI * 0.18, u);
          const ws = torso(0.21, ang);
          const outN = ws.normal.clone();
          outN.y = 0;
          if (outN.lengthSq() > 1e-6) outN.normalize();
          const flare = 0.018 + 0.115 * Math.pow(v, 1.12);
          const pleat = Math.sin(u * Math.PI * 6) * 0.014 * v;
          const pos = ws.position.clone().addScaledVector(outN, flare + pleat);
          const diagDrop = THREE.MathUtils.lerp(1.12, 0.68, u);
          pos.y -= v * sashLen * diagDrop;
          const w = blendWeights(pelvisTopW, tailRThighW, Math.pow(v, 0.85));
          return { pos, weight: w, ao: 0.95 - v * 0.1 + pleat * 4.5 };
        },
      })
    );
  }

  // --- 6. LEG-CLEARING PLEATED FRONT & REAR TABARDS ---
  if (cfg.hasTabard) {
    const tabLen = a.pelvisPt.y * 0.62;
    // Front pleated tabard flaring forward cleanly clear of thighs
    buckets.clothFlow.push(
      buildSculptedClothSheet({
        uSegs: isLow ? 5 : 9,
        vSegs: isLow ? 6 : 11,
        rgbTint: [1.0, 1.0, 1.0],
        evaluate: (u, v) => {
          const widthSpread = THREE.MathUtils.lerp(0.14, 0.19, v);
          const ang = Math.PI * 0.5 + (u - 0.5) * 2 * Math.PI * widthSpread;
          const ws = torso(0.20, ang);
          const outN = ws.normal.clone();
          outN.y = 0;
          if (outN.lengthSq() > 1e-6) outN.normalize();
          const flare = 0.022 + 0.095 * Math.pow(v, 1.18);
          const pleat = Math.sin(u * Math.PI * 4) * 0.009 * v;
          const pos = ws.position.clone().addScaledVector(outN, flare + pleat);
          const pointedHem = Math.sin(u * Math.PI) * 0.045 * v;
          pos.y -= v * tabLen + pointedHem;
          // Left half tracks thighL+coatTailL, right half tracks thighR+coatTailR!
          const botW = u < 0.5 ? tailLThighW : tailRThighW;
          const w = blendWeights(pelvisTopW, botW, Math.pow(v, 0.84));
          return { pos, weight: w, ao: 0.96 - v * 0.12 };
        },
      })
    );
    // Rear pleated tabard flaring rearward
    buckets.clothFlow.push(
      buildSculptedClothSheet({
        uSegs: isLow ? 5 : 9,
        vSegs: isLow ? 6 : 11,
        rgbTint: [0.9, 0.9, 0.93],
        evaluate: (u, v) => {
          const widthSpread = THREE.MathUtils.lerp(0.15, 0.21, v);
          const ang = -Math.PI * 0.5 + (u - 0.5) * 2 * Math.PI * widthSpread;
          const ws = torso(0.20, ang);
          const outN = ws.normal.clone();
          outN.y = 0;
          if (outN.lengthSq() > 1e-6) outN.normalize();
          const flare = 0.024 + 0.11 * Math.pow(v, 1.18);
          const pleat = Math.sin(u * Math.PI * 4) * 0.01 * v;
          const pos = ws.position.clone().addScaledVector(outN, flare + pleat);
          pos.y -= v * tabLen * 1.06;
          const w = blendWeights(pelvisTopW, tailRearW, Math.pow(v, 0.84));
          return { pos, weight: w, ao: 0.94 - v * 0.14 };
        },
      })
    );
  }

  // --- 7. FACTION-MATCHED LEADER BOSS STANDARDS & CHAMPION VETERAN ICONS (LIVE WIND RIPPLE!) ---
  if (cfg.hasBanner) {
    const poleX = 0;
    const poleBaseY = a.chestPt.y + a.torsoH * 0.16;
    const poleZ = a.chestPt.z - a.chestDepth * 1.24;

    if (house === 'delaque') {
      // Delaque Master of Shadow: sleek twin-spire dorsal stealth beacon with glowing psionic orb crown!
      for (const side of [-1, 1] as const) {
        buckets.steel.push(
          skinStaticPart(
            new THREE.CylinderGeometry(0.008, 0.016, 0.58, 8),
            matTRS(side * 0.09, poleBaseY + 0.28, poleZ, -0.10, 0, side * -0.14),
            chestW
          )
        );
      }
      buckets.trim.push(
        skinStaticPart(new THREE.TorusGeometry(0.068, 0.012, 8, 18), matTRS(0, poleBaseY + 0.54, poleZ - 0.03), chestW)
      );
      buckets.accent.push(
        skinStaticPart(new THREE.OctahedronGeometry(0.036, 1), matTRS(0, poleBaseY + 0.54, poleZ - 0.03), chestW)
      );
    } else if (house === 'spyrers') {
      // Spyrer Patriarch / Matriarch: gilded twin aristocratic dorsal hunting crest-blades + glowing apex crystal!
      for (const side of [-1, 1] as const) {
        buckets.trim.push(
          skinStaticPart(
            helpers.makeBevelPlate(0.022, 0.52, 0.095, 0.005),
            matTRS(side * 0.11, poleBaseY + 0.26, poleZ - 0.02, -0.18, side * 0.22, side * -0.24),
            chestW
          )
        );
      }
      buckets.accent.push(
        skinStaticPart(new THREE.OctahedronGeometry(0.042, 0), matTRS(0, poleBaseY + 0.44, poleZ - 0.04), chestW)
      );
    } else if (house === 'vansaar') {
      // Van Saar Prime: hovering cyan holo-halo command array + twin swept aero tech-wings (NO cloth rag or skulls!)
      buckets.steel.push(
        skinStaticPart(new THREE.CylinderGeometry(0.014, 0.018, 0.42, 10), matTRS(0, poleBaseY + 0.21, poleZ, -0.06, 0, 0), chestW)
      );
      buckets.accent.push(
        skinStaticPart(new THREE.TorusGeometry(0.115, 0.011, 8, 24), matTRS(0, poleBaseY + 0.48, poleZ - 0.02), chestW)
      );
      buckets.accent.push(
        skinStaticPart(new THREE.OctahedronGeometry(0.034, 0), matTRS(0, poleBaseY + 0.48, poleZ - 0.02), chestW)
      );
      for (const side of [-1, 1] as const) {
        buckets.armor.push(
          skinStaticPart(
            helpers.makeBevelPlate(0.24, 0.042, 0.024, 0.004),
            matTRS(side * 0.17, poleBaseY + 0.36, poleZ - 0.02, -0.10, side * 0.18, side * 0.34),
            chestW
          )
        );
        buckets.accent.push(
          skinStaticPart(
            helpers.makeBevelPlate(0.18, 0.012, 0.028, 0.002),
            matTRS(side * 0.17, poleBaseY + 0.36, poleZ - 0.02, -0.10, side * 0.18, side * 0.34),
            chestW
          )
        );
      }
    } else if (house === 'enforcers') {
      // Palanite Captain: armored command vox-rig + twin tall tactical aerials + flashing precinct strobe beacon!
      buckets.armor.push(
        skinStaticPart(helpers.makeBevelPlate(0.22, 0.14, 0.085, 0.010), matTRS(0, poleBaseY + 0.16, poleZ), chestW)
      );
      // Gilded Precinct Eagle-Crest wing bar
      buckets.trim.push(
        skinStaticPart(helpers.makeBevelPlate(0.32, 0.036, 0.024, 0.004), matTRS(0, poleBaseY + 0.28, poleZ - 0.01), chestW)
      );
      buckets.accent.push(
        skinStaticPart(new THREE.CylinderGeometry(0.028, 0.032, 0.052, 12), matTRS(0, poleBaseY + 0.34, poleZ - 0.01), chestW)
      );
      for (const side of [-1, 1] as const) {
        buckets.steel.push(
          skinStaticPart(new THREE.CylinderGeometry(0.006, 0.010, 0.56, 8), matTRS(side * 0.12, poleBaseY + 0.44, poleZ - 0.02, -0.08, 0, side * 0.06), chestW)
        );
        buckets.trim.push(
          skinStaticPart(new THREE.SphereGeometry(0.014, 8, 6), matTRS(side * 0.135, poleBaseY + 0.72, poleZ - 0.05), chestW)
        );
      }
    } else if (house === 'escher') {
      // Escher Gang Queen: gilded crescent crown-halo crest + central chem-gem + twin flowing forked silk streamers!
      buckets.trim.push(
        skinStaticPart(new THREE.CylinderGeometry(0.010, 0.014, 0.46, 8), matTRS(0, poleBaseY + 0.22, poleZ, -0.06, 0, 0), chestW)
      );
      const topY = poleBaseY + 0.48;
      const topZ = poleZ - 0.03;
      buckets.trim.push(
        skinStaticPart(new THREE.TorusGeometry(0.11, 0.015, 8, 22, Math.PI * 1.35), matTRS(0, topY, topZ, 0, 0, -Math.PI * 0.175), chestW)
      );
      buckets.accent.push(
        skinStaticPart(new THREE.OctahedronGeometry(0.036, 0), matTRS(0, topY + 0.01, topZ), chestW)
      );
      for (const side of [-1, 1] as const) {
        buckets.clothFlow.push(
          buildSculptedClothSheet({
            uSegs: 4,
            vSegs: isLow ? 6 : 11,
            rgbTint: [1.14, 1.06, 1.10],
            evaluate: (u, v) => {
              const s = (u - 0.5) * 2;
              const halfW = THREE.MathUtils.lerp(0.044, 0.016, v);
              const x = side * (0.10 + v * 0.08) + Math.sin(v * Math.PI * 2) * 0.022 * v + s * halfW;
              const y = topY - 0.02 - v * 0.50;
              const z = topZ - 0.02 - v * 0.14;
              const w = blendWeights(chestW, capeTopW, v * 0.7);
              return { pos: new THREE.Vector3(x, y, z), weight: w, ao: 1.0 - v * 0.08 };
            },
          })
        );
      }
    } else if (house === 'orlock') {
      // Orlock Road Captain: bolted steel girder-frame industrial standard + yellow/black hazard header + amber work-beacon + gang cloth!
      const poleH = 0.70;
      const barY = poleBaseY + poleH - 0.08;
      const barZ = poleZ - 0.035;
      for (const side of [-1, 1] as const) {
        buckets.steel.push(
          skinStaticPart(new THREE.CylinderGeometry(0.013, 0.015, poleH, 8), matTRS(side * 0.095, poleBaseY + poleH * 0.5, poleZ, -0.05, 0, 0), chestW)
        );
      }
      // Riveted yellow/black hazard stripe steel header beam!
      buckets.trim.push(
        skinStaticPart(
          helpers.makeBevelPlate(0.42, 0.072, 0.032, 0.005),
          matTRS(0, barY, barZ),
          chestW,
          [1.14, 1.06, 0.40],
          false
        )
      );
      for (const bx of [-0.14, -0.04, 0.06, 0.16]) {
        buckets.steel.push(
          skinStaticPart(
            helpers.makeBevelPlate(0.034, 0.076, 0.036, 0.002),
            matTRS(bx, barY, barZ, 0, 0, -0.45),
            chestW,
            [0.14, 0.14, 0.16],
            false
          )
        );
      }
      // Overhead glowing amber industrial construction work-beacon + protective cage!
      buckets.accent.push(
        skinStaticPart(new THREE.CylinderGeometry(0.032, 0.036, 0.068, 12), matTRS(0, barY + 0.072, barZ), chestW)
      );
      buckets.steel.push(
        skinStaticPart(new THREE.TorusGeometry(0.052, 0.008, 6, 16, Math.PI), matTRS(0, barY + 0.055, barZ), chestW)
      );
      // Heavy industrial gang banner hanging cleanly below the girder
      buckets.clothFlow.push(
        buildSculptedClothSheet({
          uSegs: isLow ? 6 : 12,
          vSegs: isLow ? 6 : 12,
          rgbTint: [1.05, 1.02, 1.0],
          evaluate: (u, v) => {
            const s = (u - 0.5) * 2;
            const halfW = THREE.MathUtils.lerp(0.175, 0.165, v);
            const x = s * halfW;
            const notch = Math.pow(1 - Math.abs(s), 1.6) * 0.075 * v;
            const y = barY - 0.04 - v * 0.44 + notch;
            const z = barZ - 0.016 - 0.032 * Math.pow(v, 1.2) + Math.sin(u * Math.PI * 3) * 0.012 * v;
            const w = blendWeights(chestW, capeTopW, v * 0.7);
            return { pos: new THREE.Vector3(x, y, z), weight: w, ao: 1.0 - v * 0.1 };
          },
        })
      );
    } else if (house === 'goliath') {
      // Goliath Forge Tyrant: massive iron forge-boss trophy rack — twin curved exhaust horns + central iron jaw/skull icon & hanging chains!
      const barY = poleBaseY + 0.44;
      const barZ = poleZ - 0.03;
      buckets.steel.push(
        skinStaticPart(new THREE.CylinderGeometry(0.018, 0.022, 0.46, 10), matTRS(0, poleBaseY + 0.22, poleZ, -0.06, 0, 0), chestW)
      );
      buckets.steel.push(
        skinStaticPart(helpers.makeBevelPlate(0.42, 0.044, 0.042, 0.006), matTRS(0, barY, barZ), chestW)
      );
      for (const side of [-1, 1] as const) {
        // Curved heavy forge exhaust horns flaring outward!
        buckets.steel.push(
          skinStaticPart(new THREE.CylinderGeometry(0.022, 0.036, 0.24, 10), matTRS(side * 0.22, barY + 0.10, barZ, -0.10, 0, side * -0.45), chestW)
        );
        buckets.trim.push(
          skinStaticPart(new THREE.ConeGeometry(0.022, 0.11, 8), matTRS(side * 0.28, barY + 0.24, barZ - 0.01, -0.10, 0, side * -0.30), chestW)
        );
      }
      // Central blazing furnace ring + massive trophy skull!
      buckets.trim.push(
        skinStaticPart(new THREE.TorusGeometry(0.072, 0.016, 8, 16), matTRS(0, barY + 0.09, barZ), chestW)
      );
      buckets.trim.push(
        skinStaticPart(geos.skullCharm, matTRS(0, barY + 0.085, barZ + 0.022, 0, 0, 0, 1.45, 1.45, 1.45), chestW, [1, 0.95, 0.84], false)
      );
      helpers.appendChainAlongCurve(
        buckets.steel,
        [
          new THREE.Vector3(-0.20, barY - 0.02, barZ),
          new THREE.Vector3(0, barY - 0.16, barZ - 0.04),
          new THREE.Vector3(0.20, barY - 0.02, barZ),
        ],
        10,
        0.015,
        chestW
      );
    } else if (house === 'cawdor') {
      // Cawdor Word-Keeper: towering iron reliquary cathedral spire + 5-candle blazing brazier + tattered scripture banner!
      const poleH = 0.72;
      const barY = poleBaseY + poleH - 0.08;
      const barZ = poleZ - 0.036;
      buckets.steel.push(
        skinStaticPart(new THREE.CylinderGeometry(0.014, 0.018, poleH, 8), matTRS(0, poleBaseY + poleH * 0.5, poleZ, -0.06, 0, 0), chestW)
      );
      buckets.steel.push(
        skinStaticPart(helpers.makeBevelPlate(0.38, 0.036, 0.056, 0.004), matTRS(0, barY, barZ), chestW)
      );
      // 5 blazing shrine candles along the cathedral crossbar!
      for (let c = -2; c <= 2; c++) {
        const ch = 0.085 + (c === 0 ? 0.055 : Math.abs(c) === 1 ? 0.025 : 0);
        buckets.trim.push(
          skinStaticPart(new THREE.CylinderGeometry(0.012, 0.015, ch, 8), matTRS(c * 0.072, barY + 0.02 + ch * 0.5, barZ), chestW, [0.98, 0.94, 0.82], false)
        );
        buckets.accent.push(
          skinStaticPart(new THREE.ConeGeometry(0.014, 0.048, 8), matTRS(c * 0.072, barY + 0.04 + ch, barZ), chestW)
        );
      }
      // Tattered scripture banner hanging from the reliquary
      buckets.clothFlow.push(
        buildSculptedClothSheet({
          uSegs: isLow ? 6 : 12,
          vSegs: isLow ? 6 : 12,
          rgbTint: [0.96, 0.90, 0.80],
          evaluate: (u, v) => {
            const s = (u - 0.5) * 2;
            const halfW = THREE.MathUtils.lerp(0.165, 0.145, v);
            const x = s * halfW;
            const shred = Math.sin(u * Math.PI * 9) * 0.042 * v;
            const y = barY - 0.02 - v * 0.48 + shred;
            const z = barZ - 0.014 - 0.034 * Math.pow(v, 1.2) + Math.sin(u * Math.PI * 3) * 0.014 * v;
            const w = blendWeights(chestW, capeTopW, v * 0.7);
            return { pos: new THREE.Vector3(x, y, z), weight: w, ao: 0.96 - v * 0.12 };
          },
        })
      );
    } else if (house === 'corpsegrinder') {
      // Corpse Grinder Butcher: brutal iron butcher's meat-hook trophy arch hung with horned skulls & hanging chains!
      const archY = poleBaseY + 0.44;
      const archZ = poleZ - 0.03;
      for (const side of [-1, 1] as const) {
        buckets.steel.push(
          skinStaticPart(new THREE.CylinderGeometry(0.014, 0.018, 0.48, 8), matTRS(side * 0.17, poleBaseY + 0.24, poleZ, -0.06, 0, side * 0.06), chestW)
        );
        buckets.steel.push(
          skinStaticPart(new THREE.TorusGeometry(0.036, 0.009, 6, 12, Math.PI * 1.4), matTRS(side * 0.17, archY - 0.04, archZ, 0, 0, side * 0.35), chestW)
        );
      }
      buckets.steel.push(
        skinStaticPart(new THREE.TorusGeometry(0.175, 0.018, 8, 18, Math.PI), matTRS(0, archY, archZ), chestW)
      );
      for (const skX of [-0.14, 0, 0.14]) {
        const sc = skX === 0 ? 1.32 : 0.95;
        buckets.trim.push(
          skinStaticPart(geos.skullCharm, matTRS(skX, archY + (skX === 0 ? 0.165 : 0.08), archZ + 0.018, 0, 0, 0, sc, sc, sc), chestW, [1, 0.94, 0.84], false)
        );
      }
      helpers.appendChainAlongCurve(
        buckets.steel,
        [
          new THREE.Vector3(-0.16, archY, archZ),
          new THREE.Vector3(0, archY - 0.14, archZ - 0.03),
          new THREE.Vector3(0.16, archY, archZ),
        ],
        9,
        0.015,
        chestW
      );
    } else if (house === 'nomads') {
      // Ash Waste Nomads Chieftain: tall carved bone/chitin tribal totem pole + horned crossbar + wind-shredded desert streamers!
      const poleH = 0.76;
      const barY = poleBaseY + poleH - 0.10;
      const barZ = poleZ - 0.035;
      buckets.trim.push(
        skinStaticPart(new THREE.CylinderGeometry(0.013, 0.019, poleH, 8), matTRS(0, poleBaseY + poleH * 0.5, poleZ, -0.07, 0, 0), chestW, [0.88, 0.82, 0.68], false)
      );
      buckets.trim.push(
        skinStaticPart(new THREE.TorusGeometry(0.16, 0.014, 7, 16, Math.PI * 0.9), matTRS(0, barY + 0.08, barZ, 0, 0, Math.PI * 1.05), chestW, [0.90, 0.84, 0.70], false)
      );
      buckets.accent.push(
        skinStaticPart(new THREE.OctahedronGeometry(0.034, 0), matTRS(0, barY + 0.02, barZ), chestW)
      );
      for (const side of [-1, 1] as const) {
        buckets.clothFlow.push(
          buildSculptedClothSheet({
            uSegs: 4,
            vSegs: isLow ? 6 : 10,
            rgbTint: [1.04, 0.96, 0.84],
            evaluate: (u, v) => {
              const s = (u - 0.5) * 2;
              const halfW = THREE.MathUtils.lerp(0.048, 0.018, v);
              const x = side * 0.13 + Math.sin(v * Math.PI * 2.2) * 0.026 * v + s * halfW;
              const y = barY - 0.02 - v * 0.46;
              const z = barZ - 0.01 - v * 0.12;
              const w = blendWeights(chestW, capeTopW, v * 0.7);
              return { pos: new THREE.Vector3(x, y, z), weight: w, ao: 0.96 - v * 0.1 };
            },
          })
        );
      }
    } else if (house === 'squats') {
      // Ironhead Squat Charter Master: reinforced gilded mining roll-cage crest + twin overhead floodlamps + compact brass clan banner!
      const cageY = poleBaseY + 0.36;
      const cageZ = poleZ - 0.025;
      buckets.trim.push(
        skinStaticPart(new THREE.TorusGeometry(0.185, 0.018, 8, 18, Math.PI), matTRS(0, cageY, cageZ), chestW)
      );
      for (const side of [-1, 1] as const) {
        buckets.steel.push(
          skinStaticPart(new THREE.CylinderGeometry(0.016, 0.018, 0.38, 8), matTRS(side * 0.18, poleBaseY + 0.19, poleZ), chestW)
        );
        // Overhead mining floodlamps!
        buckets.steel.push(
          skinStaticPart(new THREE.CylinderGeometry(0.032, 0.024, 0.042, 10), matTRS(side * 0.13, cageY + 0.15, cageZ + 0.02, Math.PI / 2, 0, 0), chestW)
        );
        buckets.accent.push(
          skinStaticPart(new THREE.CylinderGeometry(0.026, 0.026, 0.012, 10), matTRS(side * 0.13, cageY + 0.15, cageZ + 0.045, Math.PI / 2, 0, 0), chestW)
        );
      }
      // Compact brass-bound guild rune plate at apex
      buckets.trim.push(
        skinStaticPart(helpers.makeBevelPlate(0.12, 0.11, 0.024, 0.004), matTRS(0, cageY + 0.21, cageZ), chestW)
      );
    } else if (house === 'genestealer') {
      // Genestealer Cult Alpha: tall industrial rebar Wyrm-Star standard + curved chitin pincers + glowing purple psychic node!
      const poleH = 0.72;
      const topY = poleBaseY + poleH - 0.04;
      const topZ = poleZ - 0.035;
      buckets.steel.push(
        skinStaticPart(new THREE.CylinderGeometry(0.013, 0.016, poleH, 8), matTRS(0, poleBaseY + poleH * 0.5, poleZ, -0.06, 0, 0), chestW)
      );
      buckets.trim.push(
        skinStaticPart(new THREE.TorusGeometry(0.105, 0.016, 8, 18, Math.PI * 1.65), matTRS(0, topY, topZ, 0, 0, -Math.PI * 0.32), chestW)
      );
      buckets.accent.push(
        skinStaticPart(new THREE.OctahedronGeometry(0.042, 1), matTRS(0, topY, topZ), chestW)
      );
      for (const side of [-1, 1] as const) {
        buckets.steel.push(
          skinStaticPart(new THREE.ConeGeometry(0.016, 0.13, 6), matTRS(side * 0.11, topY + 0.08, topZ, 0, 0, side * -0.45), chestW)
        );
      }
    } else if (house === 'chaos_helot') {
      // Chaos Helot Demagogue: towering 8-pointed blazing Chaos Star boss icon + jagged crimson banner & ritual chains!
      const poleH = 0.74;
      const starY = poleBaseY + poleH - 0.04;
      const starZ = poleZ - 0.036;
      buckets.steel.push(
        skinStaticPart(new THREE.CylinderGeometry(0.015, 0.018, poleH, 8), matTRS(0, poleBaseY + poleH * 0.5, poleZ, -0.06, 0, 0), chestW)
      );
      buckets.trim.push(
        skinStaticPart(new THREE.TorusGeometry(0.095, 0.015, 8, 18), matTRS(0, starY, starZ), chestW)
      );
      buckets.accent.push(
        skinStaticPart(new THREE.OctahedronGeometry(0.038, 0), matTRS(0, starY, starZ), chestW)
      );
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const len = i % 2 === 0 ? 0.13 : 0.09;
        buckets.trim.push(
          skinStaticPart(
            new THREE.ConeGeometry(0.014, len, 6),
            matTRS(Math.cos(ang) * (0.10 + len * 0.4), starY + Math.sin(ang) * (0.10 + len * 0.4), starZ, 0, 0, ang - Math.PI / 2),
            chestW
          )
        );
      }
      buckets.clothFlow.push(
        buildSculptedClothSheet({
          uSegs: isLow ? 6 : 12,
          vSegs: isLow ? 6 : 12,
          rgbTint: [1.08, 0.88, 0.88],
          evaluate: (u, v) => {
            const s = (u - 0.5) * 2;
            const halfW = THREE.MathUtils.lerp(0.16, 0.14, v);
            const x = s * halfW;
            const jag = Math.sin(u * Math.PI * 7) * 0.045 * v;
            const y = starY - 0.10 - v * 0.46 + jag;
            const z = starZ - 0.015 - 0.036 * Math.pow(v, 1.2);
            const w = blendWeights(chestW, capeTopW, v * 0.7);
            return { pos: new THREE.Vector3(x, y, z), weight: w, ao: 0.96 - v * 0.12 };
          },
        })
      );
    } else {
      // Venators / Outcasts: classic bounty/scum Boss Banner with gilded crossbar, trophy skulls, iron halo & swallowtail cloth!
      const poleH = 0.74;
      buckets.steel.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.015, 0.018, poleH, 10),
          matTRS(poleX, poleBaseY + poleH * 0.5, poleZ, -0.06, 0, 0),
          chestW
        )
      );
      const barY = poleBaseY + poleH - 0.07;
      const barZ = poleZ - 0.036;
      buckets.trim.push(
        skinStaticPart(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 10), matTRS(poleX, barY, barZ, 0, 0, Math.PI / 2), chestW)
      );
      buckets.trim.push(
        skinStaticPart(new THREE.TorusGeometry(0.056, 0.011, 8, 18), matTRS(poleX, barY + 0.082, barZ), chestW)
      );
      buckets.trim.push(
        skinStaticPart(new THREE.ConeGeometry(0.026, 0.105, 8), matTRS(poleX, barY + 0.14, barZ), chestW)
      );
      buckets.accent.push(
        skinStaticPart(new THREE.OctahedronGeometry(0.024, 0), matTRS(poleX, barY + 0.082, barZ), chestW)
      );
      for (const skX of [-0.185, 0, 0.185]) {
        const sc = skX === 0 ? 1.18 : 0.88;
        buckets.trim.push(
          skinStaticPart(
            geos.skullCharm,
            matTRS(poleX + skX, barY + (skX === 0 ? 0.024 : 0.012), barZ + 0.016, 0, 0, 0, sc, sc, sc),
            chestW,
            [1, 0.96, 0.86],
            false
          )
        );
      }
      buckets.clothFlow.push(
        buildSculptedClothSheet({
          uSegs: isLow ? 6 : 12,
          vSegs: isLow ? 6 : 12,
          rgbTint: [1.10, 1.04, 1.0],
          evaluate: (u, v) => {
            const s = (u - 0.5) * 2;
            const halfW = THREE.MathUtils.lerp(0.185, 0.162, v);
            const x = poleX + s * halfW;
            const notch = Math.pow(1 - Math.abs(s), 1.4) * 0.135 * v;
            const y = barY - 0.012 - v * 0.48 + notch;
            const z = barZ - 0.014 - 0.036 * Math.pow(v, 1.2) + Math.sin(u * Math.PI * 3) * 0.014 * v;
            const w = blendWeights(chestW, capeTopW, v * 0.7);
            return { pos: new THREE.Vector3(x, y, z), weight: w, ao: 1.0 - v * 0.1 };
          },
        })
      );
    }
  } else if (cfg.hasPennant) {
    // Faction-authentic Champion Lieutenant Back-Icon / Pennant!
    const poleX = -a.chestHalfW * 0.58;
    const poleBaseY = a.chestPt.y + a.torsoH * 0.18;
    const poleH = 0.54;
    const poleZ = a.chestPt.z - a.chestDepth * 1.18;
    const tipX = poleX - 0.052;
    const tipY = poleBaseY + poleH - 0.06;
    const tipZ = poleZ - 0.034;

    if (house === 'vansaar' || house === 'spyrers') {
      // Sleek angled cyan holo-vane / dorsal hunting blade crest (NO skull or rag!)
      buckets.steel.push(
        skinStaticPart(new THREE.CylinderGeometry(0.009, 0.012, 0.44, 8), matTRS(poleX, poleBaseY + 0.22, poleZ, -0.08, 0, 0.14), chestW)
      );
      buckets.trim.push(
        skinStaticPart(helpers.makeBevelPlate(0.018, 0.24, 0.075, 0.003), matTRS(tipX, tipY - 0.06, tipZ, -0.14, 0.18, 0.16), chestW)
      );
      buckets.accent.push(
        skinStaticPart(new THREE.OctahedronGeometry(0.024, 0), matTRS(tipX, tipY + 0.04, tipZ), chestW)
      );
    } else if (house === 'enforcers') {
      // Precinct Sergeant: twin tactical comms whip aerials + glowing shoulder floodlight beacon!
      buckets.steel.push(
        skinStaticPart(new THREE.CylinderGeometry(0.006, 0.009, 0.50, 8), matTRS(poleX, poleBaseY + 0.25, poleZ, -0.08, 0, 0.10), chestW)
      );
      buckets.steel.push(
        skinStaticPart(new THREE.CylinderGeometry(0.005, 0.008, 0.36, 8), matTRS(poleX + 0.05, poleBaseY + 0.18, poleZ, -0.08, 0, 0.04), chestW)
      );
      buckets.accent.push(
        skinStaticPart(new THREE.CylinderGeometry(0.022, 0.024, 0.036, 10), matTRS(poleX - 0.02, poleBaseY + 0.24, poleZ + 0.02), chestW)
      );
    } else if (house === 'delaque') {
      // Delaque Phantom: twin slender dorsal neural-needle spires + glowing eye-node!
      for (const dx of [-0.04, 0.04]) {
        buckets.steel.push(
          skinStaticPart(new THREE.CylinderGeometry(0.005, 0.010, 0.46, 6), matTRS(poleX + dx, poleBaseY + 0.23, poleZ, -0.10, 0, 0.12), chestW)
        );
      }
      buckets.accent.push(
        skinStaticPart(new THREE.SphereGeometry(0.018, 8, 6), matTRS(tipX, tipY - 0.04, tipZ), chestW)
      );
    } else if (house === 'orlock' || house === 'squats') {
      // Orlock Road Sergeant / Squat Drill-Kyn: bolted amber work-beacon mast + hazard/brass-capped rugged pennant!
      buckets.steel.push(
        skinStaticPart(new THREE.CylinderGeometry(0.012, 0.014, poleH, 8), matTRS(poleX, poleBaseY + poleH * 0.5, poleZ, -0.08, 0, 0.12), chestW)
      );
      buckets.trim.push(
        skinStaticPart(
          helpers.makeBevelPlate(0.11, 0.032, 0.028, 0.004),
          matTRS(tipX, tipY + 0.01, tipZ, 0, 0, 0.12),
          chestW,
          house === 'orlock' ? [1.14, 1.06, 0.40] : undefined,
          false
        )
      );
      buckets.accent.push(
        skinStaticPart(new THREE.CylinderGeometry(0.022, 0.024, 0.042, 10), matTRS(tipX, tipY + 0.048, tipZ), chestW)
      );
      buckets.clothFlow.push(
        buildSculptedClothSheet({
          uSegs: 4,
          vSegs: isLow ? 6 : 10,
          rgbTint: [1.04, 1.02, 1.0],
          evaluate: (u, v) => {
            const hHalf = THREE.MathUtils.lerp(0.068, 0.014, Math.pow(v, 0.9));
            const x = tipX - v * 0.08 + Math.sin(v * Math.PI * 2) * 0.016 * v;
            const y = tipY - 0.065 + (u - 0.5) * 2 * hHalf - v * 0.05;
            const z = tipZ - v * 0.24;
            const w = blendWeights(chestW, capeTopW, v * 0.65);
            return { pos: new THREE.Vector3(x, y, z), weight: w, ao: 1.0 - v * 0.08 };
          },
        })
      );
    } else if (house === 'cawdor') {
      // Cawdor Deacon: angled iron flaming censer pole + nailed tattered scripture strip!
      buckets.steel.push(
        skinStaticPart(new THREE.CylinderGeometry(0.011, 0.014, poleH, 8), matTRS(poleX, poleBaseY + poleH * 0.5, poleZ, -0.08, 0, 0.14), chestW)
      );
      buckets.steel.push(
        skinStaticPart(new THREE.CylinderGeometry(0.038, 0.024, 0.056, 8), matTRS(tipX, tipY + 0.03, tipZ), chestW)
      );
      buckets.accent.push(
        skinStaticPart(new THREE.ConeGeometry(0.028, 0.075, 8), matTRS(tipX, tipY + 0.085, tipZ), chestW)
      );
      buckets.clothFlow.push(
        buildSculptedClothSheet({
          uSegs: 4,
          vSegs: isLow ? 6 : 10,
          rgbTint: [0.96, 0.90, 0.80],
          evaluate: (u, v) => {
            const hHalf = THREE.MathUtils.lerp(0.064, 0.012, v);
            const x = tipX - v * 0.08 + Math.sin(v * Math.PI * 2) * 0.018 * v;
            const y = tipY - 0.06 + (u - 0.5) * 2 * hHalf - v * 0.06;
            const z = tipZ - v * 0.26;
            const w = blendWeights(chestW, capeTopW, v * 0.65);
            return { pos: new THREE.Vector3(x, y, z), weight: w, ao: 0.96 - v * 0.1 };
          },
        })
      );
    } else if (house === 'escher') {
      // Escher Death-Maiden: gilded crescent finial pole + flowing vibrant silk ribbon!
      buckets.trim.push(
        skinStaticPart(new THREE.CylinderGeometry(0.009, 0.012, poleH, 8), matTRS(poleX, poleBaseY + poleH * 0.5, poleZ, -0.08, 0, 0.16), chestW)
      );
      buckets.trim.push(
        skinStaticPart(new THREE.TorusGeometry(0.056, 0.010, 6, 16, Math.PI * 1.25), matTRS(tipX, tipY + 0.04, tipZ, 0, 0, -0.2), chestW)
      );
      buckets.accent.push(
        skinStaticPart(new THREE.OctahedronGeometry(0.020, 0), matTRS(tipX, tipY + 0.04, tipZ), chestW)
      );
      buckets.clothFlow.push(
        buildSculptedClothSheet({
          uSegs: 4,
          vSegs: isLow ? 6 : 10,
          rgbTint: [1.14, 1.06, 1.10],
          evaluate: (u, v) => {
            const hHalf = THREE.MathUtils.lerp(0.058, 0.010, v);
            const x = tipX - v * 0.10 + Math.sin(v * Math.PI * 2.4) * 0.024 * v;
            const y = tipY - 0.05 + (u - 0.5) * 2 * hHalf - v * 0.06;
            const z = tipZ - v * 0.30;
            const w = blendWeights(chestW, capeTopW, v * 0.65);
            return { pos: new THREE.Vector3(x, y, z), weight: w, ao: 1.0 - v * 0.08 };
          },
        })
      );
    } else {
      // Goliath, Corpse Grinder, Chaos Helot, Nomads, Genestealer, Venators, Outcasts: Veteran Trophy Pole & streaming battle pennant!
      buckets.steel.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.012, 0.014, poleH, 8),
          matTRS(poleX, poleBaseY + poleH * 0.5, poleZ, -0.08, 0, 0.14),
          chestW
        )
      );
      buckets.steel.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.009, 0.009, 0.16, 8),
          matTRS(tipX, tipY + 0.01, tipZ, 0, 0, Math.PI / 2 + 0.14),
          chestW
        )
      );
      if (house === 'nomads' || house === 'genestealer') {
        buckets.accent.push(
          skinStaticPart(new THREE.OctahedronGeometry(0.028, 0), matTRS(tipX, tipY + 0.048, tipZ), chestW)
        );
      } else {
        buckets.trim.push(
          skinStaticPart(
            geos.skullCharm,
            matTRS(tipX, tipY + 0.045, tipZ + 0.012, 0, 0, 0.12, 1.05, 1.05, 1.05),
            chestW,
            [1, 0.95, 0.85],
            false
          )
        );
      }
      buckets.clothFlow.push(
        buildSculptedClothSheet({
          uSegs: 4,
          vSegs: isLow ? 6 : 10,
          rgbTint: [1.06, 1.02, 1.0],
          evaluate: (u, v) => {
            const hHalf = THREE.MathUtils.lerp(0.074, 0.008, Math.pow(v, 0.92));
            const x = tipX - v * 0.09 + Math.sin(v * Math.PI * 2) * 0.018 * v;
            const y = tipY - 0.065 + (u - 0.5) * 2 * hHalf - v * 0.055;
            const z = tipZ - v * 0.28;
            const w = blendWeights(chestW, capeTopW, v * 0.65);
            return { pos: new THREE.Vector3(x, y, z), weight: w, ao: 1.0 - v * 0.08 };
          },
        })
      );
    }
  }
}

/**
 * Builds high-poly real 3D facial anatomy (inset eyeballs, irises/pupils, sculpted upper/lower eyelids,
 * 3D eyebrow arches, bridged nose & flared nostrils, contoured lips, multi-part helix ears with optional
 * punk rings/studs, 3D battle scars, and sculpted facial hair), PLUS all 22 punk & grimdark hairstyles,
 * helmets, respirators, and a seamless connected hood-cowl-mantle drape!
 */
export function appendSignatureHeadwearAndHair(
  cfg: ResolvedFighterSculptConfig,
  headCenterY: number,
  headCenterZ: number,
  anchors: SkinnedSculptAnchors,
  geos: SculptedGeoBank,
  buckets: SkinnedMaterialBuckets,
  helpers: SkinnedDetailHelpers
): void {
  const {
    makeWeights,
    blendWeights,
    skinStaticPart,
    buildTaperedPlumeGeo,
    buildRibbedHoseGeo,
    appendChainAlongCurve,
    makeBevelPlate,
  } = helpers;
  const hs = cfg.proportions.headScale;
  const variant: UniversalHeadVariantId = cfg.headVariant;
  const v = cfg.variance;
  const headW = makeWeights([['head', 1]]);
  const neckW = makeWeights([['neck', 1]]);
  const chestW = makeWeights([['chest', 0.85], ['neck', 0.15]]);
  const hairCol = new THREE.Color(cfg.hairHex);
  const hairRoot: [number, number, number] = [hairCol.r * 0.58, hairCol.g * 0.58, hairCol.b * 0.58];
  const hairTip: [number, number, number] = [
    Math.min(1, hairCol.r * 1.18),
    Math.min(1, hairCol.g * 1.18),
    Math.min(1, hairCol.b * 1.18),
  ];

  // Exact cranium front/side surface radii so 3D facial features & cranial hair caps sit PROUD on the skull (never buried!)
  const isBroadSkull =
    cfg.houseId === 'goliath' ||
    cfg.houseId === 'corpsegrinder' ||
    cfg.houseId === 'squats' ||
    cfg.role === 'Brute';
  const isNarrowSkull = cfg.houseId === 'escher' || cfg.houseId === 'delaque';
  const skullWFactor = isBroadSkull ? 0.118 : isNarrowSkull ? 0.104 : 0.110;
  const faceZ = headCenterZ + skullWFactor * 1.07 * hs;
  const earBaseX = (skullWFactor + 0.005) * hs;

  // Helper to lay down a lush sculpted cranial hair base-cap covering crown, hairline, temples & occiput (eliminates sparse hair gaps!)
  const addCranialHairCap = (
    capScaleX = 1.08,
    capScaleY = 1.06,
    capScaleZ = 1.13,
    yOff = 0.024,
    zOff = -0.010,
    phiSpan = Math.PI * 0.63,
    tiltX = -0.18
  ) => {
    const capR = skullWFactor * 1.035 * hs;
    buckets.hair.push(
      skinStaticPart(
        new THREE.SphereGeometry(capR, 18, 12, 0, Math.PI * 2, 0, phiSpan),
        matTRS(0, headCenterY + yOff * hs, headCenterZ + zOff * hs, tiltX, 0, 0, capScaleX, capScaleY, capScaleZ),
        headW,
        hairRoot
      )
    );
    // Lower occipital nape hair-pad so the back of the head looks full from rear views too
    buckets.hair.push(
      skinStaticPart(
        new THREE.SphereGeometry(capR * 0.88, 12, 10),
        matTRS(0, headCenterY - 0.018 * hs, headCenterZ - 0.042 * hs, 0, 0, 0, capScaleX * 0.96, 0.92, 0.86),
        headW,
        hairRoot
      )
    );
  };

  const isFullHelm = variant === 'visor_helm' || variant === 'butcher_helm';
  const isLowerMasked =
    isFullHelm ||
    variant === 'chem_rebreather' ||
    variant === 'skull_mask' ||
    variant === 'hooded_cowl';
  const areEyesCovered =
    isFullHelm ||
    variant === 'shadow_bald_optics' ||
    variant === 'hooded_cowl';
  const hasBareEars =
    !isFullHelm &&
    variant !== 'hooded_cowl' &&
    variant !== 'squat_beard_helm' &&
    variant !== 'wild_mane' &&
    variant !== 'chem_dreads';

  // --- A. BOLD HEROIC 28mm SURFACE-SEATED 3D FACIAL ANATOMY (EYES, LIDS, BROWS, NOSE, LIPS, EARS, SCARS & BEARDS) ---
  if (!isFullHelm) {
    // 1. Bold Heroic 3D Eyes (bright sclera + deep iris/pupil), Sculpted Upper/Lower Eyelids & Thick Eyebrows!
    if (!areEyesCovered) {
      for (const side of [-1, 1] as const) {
        // Right eye (+1) on bionic_veteran wears a glowing augmetic monocle — skip fleshy eye on that side!
        if (variant === 'bionic_veteran' && side === 1) continue;
        const ex = side * 0.041 * hs;
        const ey = headCenterY + 0.008 * hs;
        const ez = faceZ - 0.009 * hs;

        // Bold surface-seated eyeball (matte white sclera tinted crisp off-white)
        buckets.skin.push(
          skinStaticPart(
            new THREE.SphereGeometry(0.0175 * hs, 12, 8),
            matTRS(ex, ey, ez, 0, 0, 0, 1.02, 0.88, 0.82),
            headW,
            [1.48, 1.44, 1.40]
          )
        );
        // Deep contrasting iris & pupil proud on cornea so gaze reads unmistakably at tabletop zoom!
        buckets.skin.push(
          skinStaticPart(
            new THREE.SphereGeometry(0.0102 * hs, 8, 6),
            matTRS(ex * 0.985, ey, ez + 0.0125 * hs, 0, 0, 0, 1.0, 1.0, 0.45),
            headW,
            [0.09, 0.08, 0.09]
          )
        );
        // Prominent sculpted upper eyelid arch (intense grimdark scowl)
        buckets.skin.push(
          skinStaticPart(
            new THREE.TorusGeometry(0.0185 * hs, 0.0054 * hs, 6, 12, Math.PI),
            matTRS(ex, ey + 0.0035 * hs, ez + 0.0055 * hs, 0.24, side * 0.18, side * -0.16),
            headW,
            [0.84, 0.76, 0.72]
          )
        );
        // Sculpted lower eyelid rim
        buckets.skin.push(
          skinStaticPart(
            new THREE.TorusGeometry(0.0175 * hs, 0.0040 * hs, 5, 10, Math.PI),
            matTRS(ex, ey - 0.004 * hs, ez + 0.0045 * hs, -0.16, side * 0.15, Math.PI + side * 0.06),
            headW,
            [0.86, 0.78, 0.74]
          )
        );
        // Bold 3D Heroic Eyebrow Arch sitting cleanly above the orbital brow ridge!
        buckets.hair.push(
          skinStaticPart(
            makeBevelPlate(0.042 * hs, 0.0115 * hs, 0.013 * hs, 0.003 * hs),
            matTRS(ex, ey + 0.026 * hs, ez + 0.015 * hs, 0.08, side * 0.24, side * 0.16),
            headW,
            hairRoot
          )
        );
      }
    }

    // 2. Bold Heroic Sculpted 3D Nose (bridged dorsal ridge, protruding rounded tip & twin flared nostrils!)
    if (!isLowerMasked) {
      const noseY = headCenterY - 0.022 * hs;
      const noseZ = faceZ + 0.011 * hs;
      // Angled nasal bridge & dorsal ridge
      buckets.skin.push(
        skinStaticPart(
          new THREE.ConeGeometry(0.0175 * hs, 0.052 * hs, 7),
          matTRS(0, noseY + 0.006 * hs, noseZ - 0.002 * hs, 0.36, 0, 0, 0.80, 1.0, 1.18),
          headW,
          [1.0, 0.96, 0.93]
        )
      );
      // Prominent rounded nasal tip
      buckets.skin.push(
        skinStaticPart(
          new THREE.SphereGeometry(0.0132 * hs, 8, 6),
          matTRS(0, noseY - 0.013 * hs, noseZ + 0.010 * hs, 0, 0, 0, 1.06, 0.86, 0.96),
          headW,
          [1.04, 0.98, 0.95]
        )
      );
      // Twin flared nostril alae
      for (const side of [-1, 1] as const) {
        buckets.skin.push(
          skinStaticPart(
            new THREE.SphereGeometry(0.0098 * hs, 7, 6),
            matTRS(side * 0.0145 * hs, noseY - 0.016 * hs, noseZ + 0.002 * hs, 0, 0, 0, 1.02, 0.80, 0.90),
            headW,
            [0.92, 0.85, 0.82]
          )
        );
      }

      // 3. Bold Contoured 3D Upper & Lower Lips + dark mouth parting shadow
      const beardCoversLips =
        v.facialHairStyle === 'full_beard' ||
        v.facialHairStyle === 'braided_beard' ||
        variant === 'squat_beard_helm' ||
        variant === 'braided_beard_bare';
      if (!beardCoversLips) {
        const lipY = headCenterY - 0.066 * hs;
        const lipZ = faceZ - 0.003 * hs;
        const lipTint: [number, number, number] =
          cfg.houseId === 'escher' ? [1.02, 0.44, 0.54] : [0.88, 0.64, 0.60];
        // Upper lip Cupid's bow
        buckets.skin.push(
          skinStaticPart(
            new THREE.CylinderGeometry(0.0076 * hs, 0.0076 * hs, 0.044 * hs, 8),
            matTRS(0, lipY + 0.0052 * hs, lipZ + 0.003 * hs, 0, 0, Math.PI / 2, 1.0, 1.0, 0.84),
            headW,
            lipTint
          )
        );
        // Subtle dark mouth seam between upper & lower lip for instant grimdark expression readability
        buckets.skin.push(
          skinStaticPart(
            new THREE.CylinderGeometry(0.0032 * hs, 0.0032 * hs, 0.040 * hs, 6),
            matTRS(0, lipY - 0.0005 * hs, lipZ + 0.005 * hs, 0, 0, Math.PI / 2, 1.0, 1.0, 0.65),
            headW,
            [0.32, 0.22, 0.22]
          )
        );
        // Fuller lower lip pillow
        buckets.skin.push(
          skinStaticPart(
            new THREE.CylinderGeometry(0.0084 * hs, 0.0072 * hs, 0.039 * hs, 8),
            matTRS(0, lipY - 0.0068 * hs, lipZ + 0.002 * hs, 0, 0, Math.PI / 2, 1.0, 1.0, 0.88),
            headW,
            lipTint
          )
        );
      }
    }

    // 4. Bold Multi-part Sculpted Ears (protruding cleanly from skull sides + punk rings/studs!)
    if (hasBareEars) {
      for (const side of [-1, 1] as const) {
        const earX = side * earBaseX;
        const earY = headCenterY - 0.006 * hs;
        const earZ = headCenterZ - 0.010 * hs;
        // Bold C-shaped outer helix rim
        buckets.skin.push(
          skinStaticPart(
            new THREE.TorusGeometry(0.023 * hs, 0.0072 * hs, 6, 12, Math.PI * 1.48),
            matTRS(earX, earY, earZ, 0, side * (Math.PI * 0.40), side > 0 ? -0.45 : 2.7),
            headW,
            [0.98, 0.92, 0.90]
          )
        );
        // Recessed concha bowl
        buckets.skin.push(
          skinStaticPart(
            new THREE.SphereGeometry(0.018 * hs, 8, 6),
            matTRS(earX - side * 0.004 * hs, earY - 0.002 * hs, earZ, 0, side * 0.25, 0, 0.40, 1.05, 0.72),
            headW,
            [0.80, 0.72, 0.70]
          )
        );
        // Punk / industrial ear rings & helix studs!
        if (v.earJewelry) {
          buckets.trim.push(
            skinStaticPart(
              new THREE.TorusGeometry(0.0125 * hs, 0.0032 * hs, 5, 10),
              matTRS(earX + side * 0.006 * hs, earY - 0.026 * hs, earZ + 0.003 * hs, 0, side * 0.35, 0),
              headW
            )
          );
          if (side === -1) {
            buckets.trim.push(
              skinStaticPart(
                new THREE.TorusGeometry(0.008 * hs, 0.0026 * hs, 5, 8),
                matTRS(earX + side * 0.007 * hs, earY + 0.014 * hs, earZ - 0.006 * hs, Math.PI * 0.4, 0, 0),
                headW
              )
            );
          }
        }
      }
    }

    // 5. Raised 3D Grimdark Battle Scars across brow/cheek/jaw (seated proud on faceZ!)
    const showScar =
      !isLowerMasked &&
      (variant === 'scarred_buzzcut' ||
        variant === 'wild_mane' ||
        variant === 'bionic_veteran' ||
        cfg.battleScarLevel >= 1 ||
        v.scarStyle >= 2);
    if (showScar) {
      const scarSide = v.scarStyle % 2 === 0 ? -1 : 1;
      buckets.skin.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.0036 * hs, 0.0026 * hs, 0.078 * hs, 6),
          matTRS(scarSide * 0.044 * hs, headCenterY - 0.004 * hs, faceZ + 0.002 * hs, 0.08, scarSide * 0.38, scarSide * -0.26),
          headW,
          [0.72, 0.42, 0.42]
        )
      );
    }

    // 6. Chunky Sculpted 3D Facial Hair (goatee, thick Orlock muttonchops, full beard, or triple-braided beard!)
    const wantsSeparateBeard =
      !isLowerMasked &&
      variant !== 'squat_beard_helm' &&
      variant !== 'braided_beard_bare' &&
      v.facialHairStyle !== 'none' &&
      v.facialHairStyle !== 'stubble';
    if (wantsSeparateBeard) {
      if (v.facialHairStyle === 'goatee') {
        buckets.hair.push(
          skinStaticPart(
            new THREE.ConeGeometry(0.032 * hs, 0.062 * hs, 8),
            matTRS(0, headCenterY - 0.106 * hs, faceZ - 0.006 * hs, Math.PI + 0.16, 0, 0, 1.15, 1.0, 0.78),
            headW,
            hairRoot
          )
        );
        for (const side of [-1, 1] as const) {
          buckets.hair.push(
            skinStaticPart(
              new THREE.CapsuleGeometry(0.0095 * hs, 0.024 * hs, 4, 6),
              matTRS(side * 0.020 * hs, headCenterY - 0.056 * hs, faceZ + 0.004 * hs, 0, side * 0.28, side * 1.18),
              headW,
              hairRoot
            )
          );
        }
      } else if (v.facialHairStyle === 'muttonchops') {
        // Bold House Orlock / industrial biker muttonchops + thick sweeping handlebar mustache!
        for (const side of [-1, 1] as const) {
          buckets.hair.push(
            buildTaperedPlumeGeo(
              [
                new THREE.Vector3(side * (earBaseX - 0.010 * hs), headCenterY + 0.005 * hs, headCenterZ + 0.025 * hs),
                new THREE.Vector3(side * (earBaseX - 0.012 * hs), headCenterY - 0.062 * hs, faceZ - 0.044 * hs),
                new THREE.Vector3(side * 0.058 * hs, headCenterY - 0.104 * hs, faceZ - 0.006 * hs),
              ],
              0.030 * hs,
              0.022 * hs,
              8,
              7,
              headW,
              hairRoot,
              hairTip,
              0.76
            )
          );
          buckets.hair.push(
            buildTaperedPlumeGeo(
              [
                new THREE.Vector3(side * 0.008 * hs, headCenterY - 0.052 * hs, faceZ + 0.008 * hs),
                new THREE.Vector3(side * 0.042 * hs, headCenterY - 0.064 * hs, faceZ + 0.002 * hs),
                new THREE.Vector3(side * 0.064 * hs, headCenterY - 0.092 * hs, faceZ - 0.014 * hs),
              ],
              0.0145 * hs,
              0.0075 * hs,
              7,
              6,
              headW,
              hairRoot,
              hairTip,
              0.88
            )
          );
        }
      } else if (v.facialHairStyle === 'full_beard' || v.facialHairStyle === 'braided_beard') {
        const xs = [-0.052, -0.020, 0.020, 0.052];
        for (const bx of xs) {
          const isMid = Math.abs(bx) < 0.028;
          buckets.hair.push(
            buildTaperedPlumeGeo(
              [
                new THREE.Vector3(bx * hs, headCenterY - 0.054 * hs, faceZ - (isMid ? 0.004 : 0.026) * hs),
                new THREE.Vector3(bx * 1.06 * hs, headCenterY - (isMid ? 0.138 : 0.114) * hs, faceZ + 0.008 * hs),
                new THREE.Vector3(bx * 0.84 * hs, headCenterY - (isMid ? 0.190 : 0.150) * hs, faceZ - 0.012 * hs),
              ],
              0.034 * hs,
              0.013 * hs,
              8,
              7,
              headW,
              hairRoot,
              hairTip,
              0.90
            )
          );
        }
        // Thick full mustache bridging upper lip
        for (const side of [-1, 1] as const) {
          buckets.hair.push(
            skinStaticPart(
              new THREE.CapsuleGeometry(0.0125 * hs, 0.032 * hs, 4, 6),
              matTRS(side * 0.024 * hs, headCenterY - 0.054 * hs, faceZ + 0.006 * hs, 0, side * 0.25, side * 1.28),
              headW,
              hairRoot
            )
          );
        }
      }
    }
  }

  // --- B. ALL 22 HEROIC FULL-VOLUME PUNK, GRIMDARK & INDUSTRIAL HAIRSTYLES, MASKS, HELMETS & CLOSED HOOD ---
  if (variant === 'queen_mohawk') {
    // Iconic towering full-volume multi-plume punk Escher mohawk + root scalp ridge + thick swept nape braid!
    buckets.hair.push(
      skinStaticPart(
        new THREE.CapsuleGeometry(0.034 * hs, 0.175 * hs, 6, 10),
        matTRS(0, headCenterY + 0.112 * hs, headCenterZ - 0.012 * hs, Math.PI / 2 - 0.16, 0, 0, 1.12, 1.0, 0.85),
        headW,
        hairRoot
      )
    );
    const plumeSpecs = [
      { z0: 0.082, y0: 0.095, z1: 0.118, y1: 0.238, z2: 0.032, y2: 0.300, r0: 0.038 },
      { z0: 0.036, y0: 0.118, z1: 0.032, y1: 0.296, z2: -0.055, y2: 0.348, r0: 0.044 },
      { z0: -0.018, y0: 0.118, z1: -0.060, y1: 0.292, z2: -0.158, y2: 0.312, r0: 0.045 },
      { z0: -0.072, y0: 0.098, z1: -0.148, y1: 0.245, z2: -0.248, y2: 0.225, r0: 0.041 },
      { z0: -0.106, y0: 0.052, z1: -0.198, y1: 0.155, z2: -0.285, y2: 0.088, r0: 0.035 },
    ];
    for (const pl of plumeSpecs) {
      for (const xOff of [-0.022, 0, 0.022]) {
        buckets.hair.push(
          buildTaperedPlumeGeo(
            [
              new THREE.Vector3(xOff * hs, headCenterY + pl.y0 * hs, headCenterZ + pl.z0 * hs),
              new THREE.Vector3(xOff * 1.45 * hs, headCenterY + pl.y1 * hs, headCenterZ + pl.z1 * hs),
              new THREE.Vector3(xOff * 1.9 * hs, headCenterY + pl.y2 * hs, headCenterZ + pl.z2 * hs),
            ],
            pl.r0 * hs,
            0.007 * hs,
            12,
            8,
            headW,
            hairRoot,
            hairTip,
            0.74
          )
        );
      }
    }
    // Swept nape braid with brass hair-clasp rings
    buckets.hair.push(
      buildTaperedPlumeGeo(
        [
          new THREE.Vector3(0, headCenterY - 0.018 * hs, headCenterZ - 0.108 * hs),
          new THREE.Vector3(0.032 * hs, headCenterY - 0.15 * hs, headCenterZ - 0.168 * hs),
          new THREE.Vector3(0.048 * hs, headCenterY - 0.28 * hs, headCenterZ - 0.148 * hs),
        ],
        0.039 * hs,
        0.010 * hs,
        14,
        8,
        headW,
        hairRoot,
        hairTip,
        0.88
      )
    );
    // Punk brow circlet / hair-comb crest
    buckets.trim.push(
      skinStaticPart(
        new THREE.TorusGeometry(skullWFactor * 1.02 * hs, 0.009 * hs, 6, 18, Math.PI),
        matTRS(0, headCenterY + 0.068 * hs, headCenterZ + 0.012 * hs, Math.PI * 0.42, 0, 0),
        headW
      )
    );
  } else if (variant === 'forge_mohawk') {
    // Goliath riveted iron chin jaw-guard + bolted industrial crest + thick wide forge mohawk brush!
    buckets.steel.push(
      skinStaticPart(
        new THREE.TorusGeometry((skullWFactor - 0.006) * hs, 0.026 * hs, 8, 16, Math.PI * 1.05),
        matTRS(0, headCenterY - 0.068 * hs, headCenterZ + 0.022 * hs, Math.PI * 0.56, 0, -Math.PI * 0.025),
        headW
      )
    );
    // Steel mohawk base-plate bolted into skull
    buckets.steel.push(
      skinStaticPart(
        makeBevelPlate(0.056 * hs, 0.028 * hs, 0.195 * hs, 0.006),
        matTRS(0, headCenterY + 0.122 * hs, headCenterZ - 0.005 * hs),
        headW
      )
    );
    for (let i = 0; i < 7; i++) {
      const z = (0.078 - i * 0.028) * hs;
      for (const xOff of [-0.012, 0.012]) {
        buckets.hair.push(
          buildTaperedPlumeGeo(
            [
              new THREE.Vector3(xOff * hs, headCenterY + 0.125 * hs, headCenterZ + z),
              new THREE.Vector3(xOff * 1.3 * hs, headCenterY + 0.212 * hs, headCenterZ + z - 0.020 * hs),
              new THREE.Vector3(xOff * 1.5 * hs, headCenterY + 0.268 * hs, headCenterZ + z - 0.054 * hs),
            ],
            0.032 * hs,
            0.008 * hs,
            10,
            8,
            headW,
            hairRoot,
            hairTip,
            0.78
          )
        );
      }
    }
  } else if (variant === 'visor_helm') {
    // High-poly SculptedGeoBank enclosed tactical helmet + glowing wraparound visor + comms aerial!
    buckets.armor.push(
      skinStaticPart(
        geos.sculptedTacticalHelm,
        matTRS(0, headCenterY + 0.008 * hs, headCenterZ - 0.004 * hs, 0, 0, 0, hs * 1.08, hs * 1.08, hs * 1.08),
        headW,
        [1, 1, 1],
        false
      )
    );
    buckets.accent.push(
      skinStaticPart(
        geos.sculptedVisor,
        matTRS(0, headCenterY + 0.012 * hs, headCenterZ + 0.008 * hs, 0, 0, 0, hs * 1.1, hs * 1.1, hs * 1.1),
        headW,
        [1, 1, 1],
        false
      )
    );
    // Ear-mounted comms aerial antenna & trim cheek-vents
    buckets.steel.push(
      skinStaticPart(
        new THREE.CylinderGeometry(0.005 * hs, 0.008 * hs, 0.22 * hs, 8),
        matTRS(0.112 * hs, headCenterY + 0.115 * hs, headCenterZ - 0.018 * hs, -0.15, 0, -0.06),
        headW
      )
    );
    if (cfg.role === 'Leader' || cfg.houseId === 'spyrers') {
      // Swept metallic crest fin atop helm
      buckets.trim.push(
        skinStaticPart(
          makeBevelPlate(0.018 * hs, 0.072 * hs, 0.185 * hs, 0.004),
          matTRS(0, headCenterY + 0.145 * hs, headCenterZ - 0.02 * hs, -0.16, 0, 0),
          headW
        )
      );
    }
  } else if (variant === 'hooded_cowl') {
    // CLOSED, THICK-WALLED DOUBLE-SHELL GOTHIC HOOD -> LAYERED NECK COWL -> CONFORMAL SHOULDER MANTLE!
    const torso = anchors.surfaces.torso;
    const uSegs = anchors.isLow ? 16 : 26;
    const vSegs = anchors.isLow ? 10 : 16;
    const hoodTint: [number, number, number] = [0.96, 0.94, 0.92];

    // 1. Closed double-walled vaulted hood dome (ZERO crown hole, ZERO backface-culling inside hood!)
    buckets.cloth.push(
      buildClosedVaultedHoodGeo(
        headCenterY,
        headCenterZ,
        hs,
        uSegs,
        vSegs,
        headW,
        neckW,
        blendWeights,
        hoodTint
      )
    );

    // 2. Sculpted folded cloth neck-cowl collar bridging hood base seamlessly into upper shoulders
    buckets.cloth.push(
      skinStaticPart(
        new THREE.TorusGeometry(0.118 * hs, 0.034 * hs, 10, 22),
        matTRS(0, headCenterY - 0.125 * hs, headCenterZ - 0.008 * hs, Math.PI / 2 + 0.12, 0, 0, 1.08, 1.12, 0.92),
        blendWeights(neckW, chestW, 0.55),
        [0.92, 0.90, 0.88]
      )
    );

    // 3. Thick-walled torso-conformal draped shoulder mantle bridging neck cowl directly onto upper chest & back cloak!
    const clavLW = makeWeights([['chest', 0.65], ['clavicleL', 0.35]]);
    const clavRW = makeWeights([['chest', 0.65], ['clavicleR', 0.35]]);
    const mantleChestW = makeWeights([['chest', 0.92], ['neck', 0.08]]);
    buckets.cloth.push(
      helpers.buildConformalArmorShell(torso, {
        tMin: 0.63,
        tMax: 0.88,
        thetaMin: -Math.PI,
        thetaMax: Math.PI,
        tSegs: anchors.isLow ? 5 : 9,
        thetaSegs: anchors.isLow ? 16 : 26,
        innerOffset: 0.012,
        thickness: 0.018,
        bevelEdge: 0.45,
        hemCurve: (u) => {
          // Pointed front tabard-cowl V-dip and deeper back cape-bridge sweep
          const ang = -Math.PI + u * Math.PI * 2;
          const frontDip = Math.max(0, Math.sin(ang)) * 0.065;
          const backSweep = Math.max(0, -Math.sin(ang)) * 0.045;
          return -(frontDip + backSweep);
        },
        profileRidge: (u, vv) => Math.sin(u * Math.PI * 10) * 0.008 * (0.35 + vv * 0.65),
        weightOverride: (_w, u, vv) => {
          const ang = -Math.PI + u * Math.PI * 2;
          const cosA = Math.cos(ang);
          const baseW = cosA < -0.25 ? clavLW : cosA > 0.25 ? clavRW : mantleChestW;
          return vv > 0.72 ? blendWeights(baseW, neckW, (vv - 0.72) / 0.28 * 0.45) : baseW;
        },
        rgbTint: hoodTint,
      })
    );

    // 4. Recessed dark respirator mask & glowing eyes peering cleanly out from inside the shadowed hood opening!
    buckets.leather.push(
      skinStaticPart(
        geos.sculptedRespirator,
        matTRS(0, headCenterY - 0.044 * hs, headCenterZ + 0.098 * hs, 0.08, 0, 0, hs * 1.12, hs * 1.12, hs * 1.12),
        headW,
        [0.88, 0.84, 0.80],
        false
      )
    );
    for (const side of [-1, 1] as const) {
      buckets.accent.push(
        skinStaticPart(
          new THREE.SphereGeometry(0.0175 * hs, 10, 8),
          matTRS(side * 0.038 * hs, headCenterY + 0.012 * hs, headCenterZ + 0.106 * hs),
          headW
        )
      );
    }
  } else if (variant === 'butcher_helm') {
    // Iconic Corpse Grinder / Chaos horned iron flensing cage-mask + vertical grille + hanging cheek chains!
    buckets.steel.push(
      skinStaticPart(
        geos.sculptedTacticalHelm,
        matTRS(0, headCenterY + 0.005 * hs, headCenterZ - 0.004 * hs, 0, 0, 0, hs * 1.12, hs * 1.12, hs * 1.12),
        headW,
        [0.84, 0.82, 0.84],
        false
      )
    );
    // Sweeping curved iron bull-horns framing the mask
    for (const side of [-1, 1] as const) {
      buckets.trim.push(
        buildTaperedPlumeGeo(
          [
            new THREE.Vector3(side * 0.085 * hs, headCenterY + 0.075 * hs, headCenterZ + 0.01 * hs),
            new THREE.Vector3(side * 0.175 * hs, headCenterY + 0.135 * hs, headCenterZ + 0.045 * hs),
            new THREE.Vector3(side * 0.215 * hs, headCenterY + 0.225 * hs, headCenterZ + 0.085 * hs),
          ],
          0.028 * hs,
          0.005 * hs,
          12,
          10,
          headW,
          [0.55, 0.5, 0.45],
          [0.96, 0.92, 0.84],
          1.0
        )
      );
      // Hanging cheek chains
      appendChainAlongCurve(
        buckets.steel,
        [
          new THREE.Vector3(side * 0.092 * hs, headCenterY - 0.01 * hs, headCenterZ + 0.048 * hs),
          new THREE.Vector3(side * 0.105 * hs, headCenterY - 0.09 * hs, headCenterZ + 0.055 * hs),
          new THREE.Vector3(side * 0.092 * hs, headCenterY - 0.16 * hs, headCenterZ + 0.035 * hs),
        ],
        5,
        0.011 * hs,
        headW
      );
    }
    // Iron vertical face-grille bars + glowing red eye slits
    for (let b = -2; b <= 2; b++) {
      buckets.steel.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.0055 * hs, 0.0055 * hs, 0.105 * hs, 6),
          matTRS(b * 0.022 * hs, headCenterY - 0.038 * hs, headCenterZ + 0.118 * hs),
          headW
        )
      );
    }
    for (const side of [-1, 1] as const) {
      buckets.accent.push(
        skinStaticPart(
          makeBevelPlate(0.032 * hs, 0.013 * hs, 0.016 * hs, 0.002),
          matTRS(side * 0.038 * hs, headCenterY + 0.018 * hs, headCenterZ + 0.116 * hs, 0, side * 0.18, side * -0.14),
          headW
        )
      );
    }
  } else if (variant === 'squat_beard_helm') {
    // Iconic Ironhead Squat mining visor-helm + MASSIVE multi-braided sculpted beard with brass clasps!
    buckets.armor.push(
      skinStaticPart(
        geos.sculptedTacticalHelm,
        matTRS(0, headCenterY + 0.028 * hs, headCenterZ - 0.008 * hs, -0.06, 0, 0, hs * 1.15, hs * 0.96, hs * 1.14),
        headW,
        [1, 1, 1],
        false
      )
    );
    // Mining headlamp mounted dead-center on Squat brow!
    buckets.trim.push(
      skinStaticPart(
        new THREE.CylinderGeometry(0.026 * hs, 0.03 * hs, 0.032 * hs, 12),
        matTRS(0, headCenterY + 0.092 * hs, headCenterZ + 0.108 * hs, Math.PI / 2, 0, 0),
        headW
      )
    );
    buckets.accent.push(
      skinStaticPart(
        new THREE.CircleGeometry(0.02 * hs, 12),
        matTRS(0, headCenterY + 0.092 * hs, headCenterZ + 0.125 * hs),
        headW
      )
    );
    // Massive 3-strand sculpted braided Squat beard spilling down over chestplate!
    const braidXs = [-0.044, 0, 0.044];
    for (let i = 0; i < braidXs.length; i++) {
      const bx = braidXs[i] * hs;
      const len = i === 1 ? 0.24 : 0.195;
      buckets.hair.push(
        buildTaperedPlumeGeo(
          [
            new THREE.Vector3(bx, headCenterY - 0.055 * hs, headCenterZ + 0.088 * hs),
            new THREE.Vector3(bx * 1.1, headCenterY - (0.055 + len * 0.5) * hs, headCenterZ + 0.118 * hs),
            new THREE.Vector3(bx * 0.95, headCenterY - (0.055 + len) * hs, headCenterZ + 0.098 * hs),
          ],
          0.036 * hs,
          0.012 * hs,
          12,
          10,
          headW,
          hairRoot,
          hairTip,
          0.92
        )
      );
      // Brass beard-clasp ring
      buckets.trim.push(
        skinStaticPart(
          new THREE.TorusGeometry(0.022 * hs, 0.007 * hs, 6, 12),
          matTRS(bx * 1.02, headCenterY - (0.055 + len * 0.68) * hs, headCenterZ + 0.108 * hs, Math.PI / 2, 0, 0),
          headW
        )
      );
    }
  } else if (variant === 'shadow_bald_optics') {
    // Iconic Delaque gaunt bald spy cranium + twin glowing recessed spy-goggles + cranial data-jacks & dorsal cables!
    for (const side of [-1, 1] as const) {
      buckets.steel.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.026 * hs, 0.028 * hs, 0.036 * hs, 14),
          matTRS(side * 0.042 * hs, headCenterY + 0.012 * hs, headCenterZ + 0.098 * hs, Math.PI / 2, side * 0.18, 0),
          headW
        )
      );
      buckets.accent.push(
        skinStaticPart(
          new THREE.SphereGeometry(0.02 * hs, 10, 8),
          matTRS(side * 0.043 * hs, headCenterY + 0.012 * hs, headCenterZ + 0.112 * hs, 0, 0, 0, 1, 1, 0.55),
          headW
        )
      );
      // Cranial neural data-plugs & spine cables sweeping back into coat collar
      buckets.steel.push(
        buildRibbedHoseGeo(
          [
            new THREE.Vector3(side * 0.072 * hs, headCenterY - 0.01 * hs, headCenterZ - 0.055 * hs),
            new THREE.Vector3(side * 0.088 * hs, headCenterY - 0.09 * hs, headCenterZ - 0.098 * hs),
            new THREE.Vector3(side * 0.065 * hs, headCenterY - 0.18 * hs, headCenterZ - 0.085 * hs),
          ],
          0.0085 * hs,
          headW,
          chestW,
          10,
          6
        )
      );
    }
    // Goggle nose-bridge & strap band wrapping cranium
    buckets.leather.push(
      skinStaticPart(
        new THREE.TorusGeometry(0.102 * hs, 0.011 * hs, 6, 20),
        matTRS(0, headCenterY + 0.012 * hs, headCenterZ - 0.004 * hs, Math.PI / 2, 0, 0),
        headW
      )
    );
  } else if (variant === 'skull_mask') {
    // Escher Death Maiden / Fanatic sculpted bone half-skull war-mask + full hair cap + thick twin swept braids!
    addCranialHairCap(1.08, 1.06, 1.12, 0.026, -0.010);
    buckets.trim.push(
      skinStaticPart(
        geos.sculptedMaskSkull,
        matTRS(0, headCenterY - 0.018 * hs, headCenterZ + 0.022 * hs, 0, 0, 0, hs * 1.10, hs * 1.10, hs * 1.10),
        headW,
        [1.0, 0.96, 0.88],
        false
      )
    );
    for (const side of [-1, 1] as const) {
      buckets.hair.push(
        buildTaperedPlumeGeo(
          [
            new THREE.Vector3(side * 0.066 * hs, headCenterY + 0.088 * hs, headCenterZ - 0.04 * hs),
            new THREE.Vector3(side * 0.126 * hs, headCenterY - 0.04 * hs, headCenterZ - 0.122 * hs),
            new THREE.Vector3(side * 0.142 * hs, headCenterY - 0.20 * hs, headCenterZ - 0.125 * hs),
          ],
          0.036 * hs,
          0.010 * hs,
          12,
          8,
          headW,
          hairRoot,
          hairTip,
          0.85
        )
      );
    }
  } else if (variant === 'chem_rebreather') {
    // Dual-canister sculpted respirator + glowing forehead tactical goggles + twin collar breather hoses!
    buckets.steel.push(
      skinStaticPart(
        geos.sculptedRespirator,
        matTRS(0, headCenterY - 0.045 * hs, headCenterZ + 0.092 * hs, 0.06, 0, 0, hs * 1.12, hs * 1.12, hs * 1.12),
        headW,
        [1, 1, 1],
        false
      )
    );
    for (const side of [-1, 1] as const) {
      buckets.steel.push(
        buildRibbedHoseGeo(
          [
            new THREE.Vector3(side * 0.055 * hs, headCenterY - 0.062 * hs, headCenterZ + 0.105 * hs),
            new THREE.Vector3(side * 0.105 * hs, headCenterY - 0.12 * hs, headCenterZ + 0.075 * hs),
            new THREE.Vector3(side * 0.095 * hs, headCenterY - 0.19 * hs, headCenterZ + 0.025 * hs),
          ],
          0.009 * hs,
          headW,
          chestW,
          10,
          6
        )
      );
      // Forehead tactical goggle lenses
      buckets.trim.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.024 * hs, 0.026 * hs, 0.026 * hs, 12),
          matTRS(side * 0.038 * hs, headCenterY + 0.068 * hs, headCenterZ + 0.09 * hs, Math.PI * 0.42, side * 0.18, 0),
          headW
        )
      );
      buckets.accent.push(
        skinStaticPart(
          new THREE.CircleGeometry(0.018 * hs, 10),
          matTRS(side * 0.038 * hs, headCenterY + 0.071 * hs, headCenterZ + 0.104 * hs, -0.08, side * 0.18, 0),
          headW
        )
      );
    }
  } else if (variant === 'hybrid_ridged') {
    // Genestealer Cult industrial mining gorget collar + shoulder lamp + forehead mining torch!
    buckets.armor.push(
      skinStaticPart(
        new THREE.TorusGeometry(0.118 * hs, 0.022 * hs, 8, 18),
        matTRS(0, headCenterY - 0.115 * hs, headCenterZ, Math.PI / 2, 0, 0),
        chestW
      )
    );
    buckets.steel.push(
      skinStaticPart(
        new THREE.TorusGeometry(0.104 * hs, 0.011 * hs, 6, 18),
        matTRS(0, headCenterY + 0.058 * hs, headCenterZ - 0.006 * hs, Math.PI / 2 - 0.1, 0, 0),
        headW
      )
    );
    buckets.accent.push(
      skinStaticPart(
        new THREE.CylinderGeometry(0.022 * hs, 0.026 * hs, 0.03 * hs, 10),
        matTRS(0, headCenterY + 0.068 * hs, headCenterZ + 0.105 * hs, Math.PI / 2, 0, 0),
        headW
      )
    );
  } else if (variant === 'liberty_spikes') {
    // Towering full-volume radial punk liberty spikes (11 chunky spikes + scalp root ridge + brow piercing bar!)
    buckets.hair.push(
      skinStaticPart(
        new THREE.CapsuleGeometry(0.032 * hs, 0.165 * hs, 6, 10),
        matTRS(0, headCenterY + 0.112 * hs, headCenterZ - 0.010 * hs, Math.PI / 2 - 0.12, 0, 0),
        headW,
        hairRoot
      )
    );
    const spikeCount = 11;
    for (let i = 0; i < spikeCount; i++) {
      const f = i / (spikeCount - 1); // 0 front -> 1 nape
      const ang = THREE.MathUtils.lerp(-0.60, 1.62, f);
      const len = (0.175 + Math.sin(f * Math.PI) * 0.105) * hs;
      const sx0 = (i % 2 === 0 ? -0.018 : 0.018) * hs;
      const sy0 = headCenterY + Math.cos(ang) * 0.116 * hs + 0.015 * hs;
      const sz0 = headCenterZ - Math.sin(ang) * 0.106 * hs + 0.025 * hs;
      const dx = sx0 * 2.5;
      const dy = Math.cos(ang) * len;
      const dz = -Math.sin(ang) * len;
      buckets.hair.push(
        buildTaperedPlumeGeo(
          [
            new THREE.Vector3(sx0, sy0, sz0),
            new THREE.Vector3(sx0 + dx * 0.55, sy0 + dy * 0.55, sz0 + dz * 0.55),
            new THREE.Vector3(sx0 + dx, sy0 + dy, sz0 + dz),
          ],
          0.038 * hs,
          0.004 * hs,
          10,
          7,
          headW,
          hairRoot,
          hairTip,
          0.88
        )
      );
    }
    // Steel brow-piercing barbell
    buckets.steel.push(
      skinStaticPart(
        new THREE.CylinderGeometry(0.0032 * hs, 0.0032 * hs, 0.026 * hs, 6),
        matTRS(-0.048 * hs, headCenterY + 0.036 * hs, faceZ + 0.006 * hs, 0, 0.22, -0.35),
        headW
      )
    );
  } else if (variant === 'undercut_sweep') {
    // Shaved-side punk undercut with contoured scalp hair base + lush sweeping asymmetrical cascade!
    addCranialHairCap(1.04, 1.05, 1.12, 0.032, -0.008, Math.PI * 0.52, -0.15);
    for (let i = 0; i < 9; i++) {
      const f = i / 8;
      const z0 = THREE.MathUtils.lerp(0.088, -0.095, f);
      buckets.hair.push(
        buildTaperedPlumeGeo(
          [
            new THREE.Vector3(-0.048 * hs, headCenterY + (0.112 + Math.sin(f * Math.PI) * 0.032) * hs, headCenterZ + z0 * hs),
            new THREE.Vector3(0.062 * hs, headCenterY + (0.145 - f * 0.032) * hs, headCenterZ + (z0 - 0.015) * hs),
            new THREE.Vector3(0.140 * hs, headCenterY + (0.045 - f * 0.085) * hs, headCenterZ + (z0 - 0.060) * hs),
          ],
          0.038 * hs,
          0.010 * hs,
          10,
          7,
          headW,
          hairRoot,
          hairTip,
          0.86
        )
      );
    }
    // Temple cyber-studs on the shaved left side
    for (const sy of [-0.01, 0.015]) {
      buckets.steel.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.006 * hs, 0.006 * hs, 0.010 * hs, 6),
          matTRS(-earBaseX + 0.004 * hs, headCenterY + sy * hs, headCenterZ + 0.032 * hs, 0, 0, Math.PI / 2),
          headW
        )
      );
    }
  } else if (variant === 'battle_braids') {
    // Full cranial hair base + sculpted crown parting + thick shoulder-draping war braids with brass hair rings!
    addCranialHairCap(1.09, 1.08, 1.14, 0.025, -0.010);
    for (const side of [-1, 1] as const) {
      // Thick crown hair sweep framing brow & temples
      buckets.hair.push(
        buildTaperedPlumeGeo(
          [
            new THREE.Vector3(side * 0.012 * hs, headCenterY + 0.136 * hs, headCenterZ + 0.056 * hs),
            new THREE.Vector3(side * 0.098 * hs, headCenterY + 0.088 * hs, headCenterZ - 0.012 * hs),
            new THREE.Vector3(side * 0.118 * hs, headCenterY - 0.045 * hs, headCenterZ - 0.052 * hs),
          ],
          0.046 * hs,
          0.034 * hs,
          9,
          7,
          headW,
          hairRoot,
          hairTip,
          0.88
        )
      );
      // Heavy multi-segment shoulder war-braid
      buckets.hair.push(
        buildTaperedPlumeGeo(
          [
            new THREE.Vector3(side * 0.102 * hs, headCenterY - 0.012 * hs, headCenterZ - 0.045 * hs),
            new THREE.Vector3(side * 0.138 * hs, headCenterY - 0.142 * hs, headCenterZ - 0.016 * hs),
            new THREE.Vector3(side * 0.124 * hs, headCenterY - 0.275 * hs, headCenterZ + 0.042 * hs),
          ],
          0.038 * hs,
          0.014 * hs,
          12,
          8,
          blendWeights(headW, chestW, 0.42),
          hairRoot,
          hairTip,
          0.96
        )
      );
      // Bold brass hair-clasp rings along each braid
      for (const frac of [0.35, 0.72]) {
        buckets.trim.push(
          skinStaticPart(
            new THREE.TorusGeometry(0.026 * hs, 0.006 * hs, 5, 10),
            matTRS(
              side * THREE.MathUtils.lerp(0.128, 0.130, frac) * hs,
              headCenterY - THREE.MathUtils.lerp(0.09, 0.21, frac) * hs,
              headCenterZ + THREE.MathUtils.lerp(-0.025, 0.020, frac) * hs,
              Math.PI / 2,
              0,
              0
            ),
            blendWeights(headW, chestW, 0.42)
          )
        );
      }
    }
  } else if (variant === 'topknot_shave') {
    // High cinched warrior topknot plume + thick shaved-crown bun base + cloth headband & brass cinch ring!
    buckets.cloth.push(
      skinStaticPart(
        new THREE.TorusGeometry(skullWFactor * 1.02 * hs, 0.018 * hs, 8, 20),
        matTRS(0, headCenterY + 0.058 * hs, headCenterZ - 0.004 * hs, Math.PI / 2 - 0.1, 0, 0),
        headW
      )
    );
    // Sculpted crown hair-bun gathered into the brass ring
    buckets.hair.push(
      skinStaticPart(
        new THREE.SphereGeometry(0.056 * hs, 12, 8),
        matTRS(0, headCenterY + 0.118 * hs, headCenterZ - 0.016 * hs, 0, 0, 0, 1.15, 0.78, 1.2),
        headW,
        hairRoot
      )
    );
    buckets.trim.push(
      skinStaticPart(
        new THREE.CylinderGeometry(0.028 * hs, 0.032 * hs, 0.036 * hs, 10),
        matTRS(0, headCenterY + 0.152 * hs, headCenterZ - 0.022 * hs, -0.18, 0, 0),
        headW
      )
    );
    for (const xOff of [-0.026, -0.012, 0, 0.012, 0.026]) {
      buckets.hair.push(
        buildTaperedPlumeGeo(
          [
            new THREE.Vector3(xOff * 0.4 * hs, headCenterY + 0.162 * hs, headCenterZ - 0.024 * hs),
            new THREE.Vector3(xOff * 1.5 * hs, headCenterY + 0.295 * hs, headCenterZ - 0.105 * hs),
            new THREE.Vector3(xOff * 2.2 * hs, headCenterY + 0.165 * hs, headCenterZ - 0.275 * hs),
          ],
          0.034 * hs,
          0.009 * hs,
          12,
          8,
          headW,
          hairRoot,
          hairTip,
          0.84
        )
      );
    }
  } else if (variant === 'wild_mane') {
    // Full cranial hair base + dramatic 15-strand windswept outlaw mane cascading over shoulders & brow!
    addCranialHairCap(1.12, 1.10, 1.16, 0.026, -0.012);
    for (let i = -7; i <= 7; i++) {
      const f = i / 7;
      const sideX = f * 0.108;
      const zRoot = 0.068 - Math.abs(f) * 0.072;
      buckets.hair.push(
        buildTaperedPlumeGeo(
          [
            new THREE.Vector3(sideX * 0.68 * hs, headCenterY + (0.130 - Math.abs(f) * 0.028) * hs, headCenterZ + zRoot * hs),
            new THREE.Vector3(sideX * 1.38 * hs, headCenterY + (0.048 - Math.abs(f) * 0.022) * hs, headCenterZ - (0.082 - Math.abs(f) * 0.032) * hs),
            new THREE.Vector3(sideX * 1.56 * hs, headCenterY - (0.128 + (1 - Math.abs(f)) * 0.048) * hs, headCenterZ - (0.162 - Math.abs(f) * 0.045) * hs),
          ],
          0.038 * hs,
          0.010 * hs,
          10,
          7,
          blendWeights(headW, chestW, 0.28),
          hairRoot,
          hairTip,
          0.86
        )
      );
    }
  } else if (variant === 'chem_dreads') {
    // Full cranial lock-cap + 16 heavy beaded underhive dreadlocks sweeping dramatically over shoulders!
    addCranialHairCap(1.10, 1.09, 1.14, 0.026, -0.010);
    for (let i = 0; i < 16; i++) {
      const ang = ((i / 15) - 0.5) * Math.PI * 1.44;
      const sx = Math.sin(ang);
      const cz = -Math.cos(ang);
      const rRoot = 0.074 * hs;
      const drop = (0.215 + (i % 3) * 0.042) * hs;
      const p0 = new THREE.Vector3(sx * rRoot, headCenterY + 0.124 * hs, headCenterZ + cz * rRoot * 0.78 + 0.012 * hs);
      const p1 = new THREE.Vector3(sx * 0.148 * hs, headCenterY + 0.015 * hs, headCenterZ + cz * 0.148 * hs - 0.022 * hs);
      const p2 = new THREE.Vector3(sx * 0.162 * hs, headCenterY - drop, headCenterZ + cz * 0.162 * hs - 0.038 * hs);
      const wDread = blendWeights(headW, chestW, 0.25);
      buckets.hair.push(
        buildTaperedPlumeGeo([p0, p1, p2], 0.026 * hs, 0.019 * hs, 10, 7, wDread, hairRoot, hairTip, 0.96)
      );
      if (i % 2 === 0) {
        buckets.trim.push(
          skinStaticPart(
            new THREE.TorusGeometry(0.023 * hs, 0.0055 * hs, 5, 8),
            matTRS(p1.x * 1.02, p1.y - 0.048 * hs, p1.z, Math.PI / 2, 0, 0),
            wDread
          )
        );
      }
    }
  } else if (variant === 'biker_quiff') {
    // Signature House Orlock full-volume rockabilly pompadour/quiff + heavy welding goggles pushed up on brow!
    addCranialHairCap(1.08, 1.07, 1.14, 0.024, -0.012);
    for (let i = -3; i <= 3; i++) {
      const f = i / 3;
      const heightBoost = (1 - Math.abs(f) * 0.42) * 0.062;
      buckets.hair.push(
        buildTaperedPlumeGeo(
          [
            new THREE.Vector3(f * 0.068 * hs, headCenterY + (0.094 + heightBoost * 0.65) * hs, headCenterZ + 0.102 * hs),
            new THREE.Vector3(f * 0.076 * hs, headCenterY + (0.148 + heightBoost) * hs, headCenterZ + 0.014 * hs),
            new THREE.Vector3(f * 0.078 * hs, headCenterY + 0.048 * hs, headCenterZ - 0.132 * hs),
          ],
          0.042 * hs,
          0.018 * hs,
          10,
          8,
          headW,
          hairRoot,
          hairTip,
          0.94
        )
      );
    }
    // Leather welding goggle strap & twin heavy steel-rimmed amber welding goggles on brow!
    buckets.leather.push(
      skinStaticPart(
        new THREE.TorusGeometry(skullWFactor * 1.04 * hs, 0.013 * hs, 6, 20),
        matTRS(0, headCenterY + 0.060 * hs, headCenterZ - 0.004 * hs, Math.PI / 2 - 0.16, 0, 0),
        headW
      )
    );
    for (const side of [-1, 1] as const) {
      buckets.steel.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.028 * hs, 0.030 * hs, 0.030 * hs, 12),
          matTRS(side * 0.042 * hs, headCenterY + 0.066 * hs, faceZ - 0.006 * hs, Math.PI / 2 - 0.18, side * 0.18, 0),
          headW
        )
      );
      buckets.accent.push(
        skinStaticPart(
          new THREE.CircleGeometry(0.021 * hs, 10),
          matTRS(side * 0.042 * hs, headCenterY + 0.069 * hs, faceZ + 0.010 * hs, -0.18, side * 0.18, 0),
          headW
        )
      );
    }
  } else if (variant === 'scarred_buzzcut') {
    // Bold grizzled close-cropped military/ganger crew-cut cap (proud of skull — zero bald gap!) + ear-comms headset!
    addCranialHairCap(1.06, 1.07, 1.12, 0.026, -0.008, Math.PI * 0.58, -0.15);
    // Ear-comms unit & cheek mic boom on right ear
    buckets.steel.push(
      skinStaticPart(
        makeBevelPlate(0.020 * hs, 0.044 * hs, 0.030 * hs, 0.003 * hs),
        matTRS(earBaseX + 0.008 * hs, headCenterY - 0.004 * hs, headCenterZ - 0.006 * hs),
        headW
      )
    );
    buckets.steel.push(
      buildRibbedHoseGeo(
        [
          new THREE.Vector3(earBaseX + 0.004 * hs, headCenterY - 0.015 * hs, headCenterZ + 0.004 * hs),
          new THREE.Vector3(0.094 * hs, headCenterY - 0.056 * hs, faceZ - 0.032 * hs),
          new THREE.Vector3(0.042 * hs, headCenterY - 0.068 * hs, faceZ + 0.004 * hs),
        ],
        0.0048 * hs,
        headW,
        headW,
        8,
        5
      )
    );
    buckets.steel.push(
      skinStaticPart(
        new THREE.CylinderGeometry(0.003 * hs, 0.004 * hs, 0.105 * hs, 6),
        matTRS(earBaseX + 0.012 * hs, headCenterY + 0.052 * hs, headCenterZ - 0.012 * hs, -0.14, 0, 0),
        headW
      )
    );
  } else if (variant === 'muttonchops_vet') {
    // Full cranial hair base + thick swept industrial waves + brow goggles (paired with chunky muttonchops!)
    addCranialHairCap(1.09, 1.08, 1.14, 0.025, -0.010);
    for (let i = -3; i <= 3; i++) {
      const f = i / 3;
      buckets.hair.push(
        buildTaperedPlumeGeo(
          [
            new THREE.Vector3(f * 0.072 * hs, headCenterY + 0.114 * hs, headCenterZ + 0.062 * hs),
            new THREE.Vector3(f * 0.088 * hs, headCenterY + 0.136 * hs, headCenterZ - 0.042 * hs),
            new THREE.Vector3(f * 0.090 * hs, headCenterY + 0.025 * hs, headCenterZ - 0.138 * hs),
          ],
          0.040 * hs,
          0.015 * hs,
          10,
          7,
          headW,
          hairRoot,
          hairTip,
          0.95
        )
      );
    }
    // Forehead industrial goggles
    for (const side of [-1, 1] as const) {
      buckets.trim.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.027 * hs, 0.028 * hs, 0.028 * hs, 12),
          matTRS(side * 0.041 * hs, headCenterY + 0.064 * hs, faceZ - 0.008 * hs, Math.PI / 2 - 0.14, side * 0.16, 0),
          headW
        )
      );
      buckets.accent.push(
        skinStaticPart(
          new THREE.CircleGeometry(0.020 * hs, 10),
          matTRS(side * 0.041 * hs, headCenterY + 0.066 * hs, faceZ + 0.007 * hs, -0.14, side * 0.16, 0),
          headW
        )
      );
    }
  } else if (variant === 'braided_beard_bare') {
    // Rugged scarred brow with metal headband + MASSIVE triple-braided sculpted beard & brass clasps!
    buckets.steel.push(
      skinStaticPart(
        new THREE.TorusGeometry(skullWFactor * 1.03 * hs, 0.012 * hs, 6, 20),
        matTRS(0, headCenterY + 0.058 * hs, headCenterZ - 0.005 * hs, Math.PI / 2 - 0.12, 0, 0),
        headW
      )
    );
    const braidXs = [-0.048, 0, 0.048];
    for (let i = 0; i < braidXs.length; i++) {
      const bx = braidXs[i] * hs;
      const len = i === 1 ? 0.255 : 0.205;
      buckets.hair.push(
        buildTaperedPlumeGeo(
          [
            new THREE.Vector3(bx, headCenterY - 0.052 * hs, faceZ - 0.010 * hs),
            new THREE.Vector3(bx * 1.08, headCenterY - (0.052 + len * 0.5) * hs, faceZ + 0.016 * hs),
            new THREE.Vector3(bx * 0.92, headCenterY - (0.052 + len) * hs, faceZ - 0.004 * hs),
          ],
          0.042 * hs,
          0.015 * hs,
          12,
          9,
          headW,
          hairRoot,
          hairTip,
          0.92
        )
      );
      buckets.trim.push(
        skinStaticPart(
          new THREE.TorusGeometry(0.025 * hs, 0.0075 * hs, 6, 12),
          matTRS(bx * 1.02, headCenterY - (0.052 + len * 0.66) * hs, faceZ + 0.006 * hs, Math.PI / 2, 0, 0),
          headW
        )
      );
    }
    // Sweeping handlebar mustache
    for (const side of [-1, 1] as const) {
      buckets.hair.push(
        skinStaticPart(
          new THREE.CapsuleGeometry(0.013 * hs, 0.036 * hs, 4, 6),
          matTRS(side * 0.026 * hs, headCenterY - 0.052 * hs, faceZ + 0.006 * hs, 0, side * 0.24, side * 1.25),
          headW,
          hairRoot
        )
      );
    }
  } else {
    // bionic_veteran / goggled_diadem: full cranial hair base + lush swept veteran hair + bionic optic or brow goggles!
    addCranialHairCap(1.09, 1.08, 1.14, 0.026, -0.010);
    for (let i = -3; i <= 3; i++) {
      const f = i / 3;
      buckets.hair.push(
        buildTaperedPlumeGeo(
          [
            new THREE.Vector3(f * 0.068 * hs, headCenterY + 0.112 * hs, headCenterZ + 0.062 * hs),
            new THREE.Vector3(f * 0.084 * hs, headCenterY + 0.138 * hs, headCenterZ - 0.045 * hs),
            new THREE.Vector3(f * 0.082 * hs, headCenterY + 0.028 * hs, headCenterZ - 0.142 * hs),
          ],
          0.039 * hs,
          0.014 * hs,
          10,
          8,
          headW,
          hairRoot,
          hairTip,
          0.95
        )
      );
    }
    if (variant === 'bionic_veteran') {
      // Bold glowing bionic right-eye augmetic monocle seated flush over right orbit
      buckets.steel.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.025 * hs, 0.027 * hs, 0.034 * hs, 12),
          matTRS(0.044 * hs, headCenterY + 0.010 * hs, faceZ - 0.004 * hs, Math.PI / 2, 0.15, 0),
          headW
        )
      );
      buckets.accent.push(
        skinStaticPart(
          new THREE.SphereGeometry(0.018 * hs, 10, 8),
          matTRS(0.045 * hs, headCenterY + 0.010 * hs, faceZ + 0.013 * hs),
          headW
        )
      );
    } else {
      // Tactical bandana / brow-crest & twin resting goggles
      buckets.cloth.push(
        skinStaticPart(
          new THREE.TorusGeometry(skullWFactor * 1.04 * hs, 0.019 * hs, 8, 20),
          matTRS(0, headCenterY + 0.060 * hs, headCenterZ - 0.004 * hs, Math.PI / 2 - 0.12, 0, 0),
          headW
        )
      );
      for (const side of [-1, 1] as const) {
        buckets.trim.push(
          skinStaticPart(
            new THREE.CylinderGeometry(0.026 * hs, 0.026 * hs, 0.026 * hs, 12),
            matTRS(side * 0.040 * hs, headCenterY + 0.064 * hs, faceZ - 0.008 * hs, Math.PI / 2 - 0.12, side * 0.16, 0),
            headW
          )
        );
        buckets.accent.push(
          skinStaticPart(
            new THREE.CircleGeometry(0.020 * hs, 10),
            matTRS(side * 0.040 * hs, headCenterY + 0.066 * hs, faceZ + 0.006 * hs, -0.12, side * 0.16, 0),
            headW
          )
        );
      }
    }
  }
}

/**
 * Builds unmistakable on-sight faction backpacks, feathered mantles, reliquary candle-braziers,
 * Spyrer hunting wings/claws/bolt-pods, Squat roll-cages, Chaos icons, and ALL 15 Brute chassis!
 */
export function appendSignatureFactionAndBruteRigs(
  cfg: ResolvedFighterSculptConfig,
  a: SkinnedSculptAnchors,
  geos: SculptedGeoBank,
  buckets: SkinnedMaterialBuckets,
  helpers: SkinnedDetailHelpers
): void {
  const { makeWeights, skinStaticPart, buildTaperedPlumeGeo, buildRibbedHoseGeo, appendChainAlongCurve, makeBevelPlate } =
    helpers;
  const house = cfg.houseId;
  const eq = cfg.equipment;
  const wSqrt = Math.sqrt(cfg.widthScale);
  const chestW = makeWeights([['chest', 0.92], ['spine', 0.08]]);
  const armLW = makeWeights([['forearmL', 0.85], ['handL', 0.15]]);
  const armRW = makeWeights([['forearmR', 0.85], ['handR', 0.15]]);
  const backZ = a.chestPt.z - a.chestDepth * 1.05;
  const packY = a.chestPt.y + a.torsoH * 0.22;

  // --- 1. ALL 15 BESPOKE BRUTE CHASSIS SILHOUETTES ---
  if (cfg.role === 'Brute' && cfg.bruteVariant) {
    const bv = cfg.bruteVariant;
    if (bv === 'ambot' || bv === 'exo_driller' || bv === 'orlock_lugger') {
      // Massive domed industrial carapace cowl arching behind/over head + hydraulic shoulder rams + twin exhaust stacks!
      buckets.armor.push(
        skinStaticPart(
          new THREE.SphereGeometry(a.chestHalfW * 0.92, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
          matTRS(0, a.neckPt.y + 0.02, a.chestPt.z - 0.02, -0.22, 0, 0, 1.08, 0.95, 1.08),
          chestW
        )
      );
      // Glowing horizontal armored optic slit
      buckets.accent.push(
        skinStaticPart(
          makeBevelPlate(a.chestHalfW * 0.68, 0.036, 0.04, 0.006),
          matTRS(0, a.headPt.y + 0.015, a.chestPt.z + a.chestDepth * 0.95),
          chestW
        )
      );
      // Heavy overhead roll-bar & twin dorsal exhaust stacks
      buckets.trim.push(
        skinStaticPart(
          new THREE.TorusGeometry(a.chestHalfW * 0.96, 0.024, 8, 20, Math.PI),
          matTRS(0, a.neckPt.y + 0.08, a.chestPt.z - 0.03, -0.25, 0, 0),
          chestW
        )
      );
      for (const side of [-1, 1] as const) {
        buckets.steel.push(
          skinStaticPart(
            new THREE.CylinderGeometry(0.038, 0.046, 0.42, 12),
            matTRS(side * a.chestHalfW * 0.56, packY + 0.24, backZ - 0.08, -0.18, 0, side * 0.14),
            chestW
          )
        );
        // Oversized pneumatic tunneling / loader forearm casings
        const faMid = new THREE.Vector3().lerpVectors(
          side < 0 ? a.elbLPt : a.elbRPt,
          side < 0 ? a.handLPt : a.handRPt,
          0.6
        );
        buckets.armor.push(
          skinStaticPart(
            makeBevelPlate(0.14, 0.24, 0.15, 0.02),
            matTRS(faMid.x + side * 0.015, faMid.y, faMid.z + 0.015),
            side < 0 ? armLW : armRW
          )
        );
      }
      return;
    }

    if (bv === 'arachni_rig') {
      // Van Saar Arachni-Rig: glowing dorsal rad-core + 4 articulated spider servo-arms fanning boldly from back!
      buckets.armor.push(
        skinStaticPart(
          new THREE.SphereGeometry(a.chestHalfW * 0.85, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
          matTRS(0, a.neckPt.y + 0.01, a.chestPt.z - 0.02, -0.15, 0, 0),
          chestW
        )
      );
      buckets.accent.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.075, 0.075, 0.22, 14),
          matTRS(0, packY + 0.04, backZ - 0.06),
          chestW
        )
      );
      const legAngles = [
        { side: -1, yOff: 0.26, spread: 0.42, lift: 0.46 },
        { side: 1, yOff: 0.26, spread: 0.42, lift: 0.46 },
        { side: -1, yOff: 0.06, spread: 0.46, lift: 0.22 },
        { side: 1, yOff: 0.06, spread: 0.46, lift: 0.22 },
      ];
      for (const la of legAngles) {
        const s = la.side;
        const pts = [
          new THREE.Vector3(s * a.chestHalfW * 0.45, packY + la.yOff, backZ - 0.04),
          new THREE.Vector3(s * (a.chestHalfW + la.spread * 0.6), packY + la.yOff + la.lift, backZ - 0.14),
          new THREE.Vector3(s * (a.chestHalfW + la.spread), packY + la.yOff + la.lift * 0.55, a.chestPt.z + 0.16),
        ];
        buckets.steel.push(buildRibbedHoseGeo(pts, 0.024, chestW, chestW, 14, 8));
        buckets.trim.push(
          skinStaticPart(new THREE.ConeGeometry(0.022, 0.085, 8), matTRS(pts[2].x, pts[2].y, pts[2].z, Math.PI * 0.45, 0, s * -0.35), chestW)
        );
      }
      return;
    }

    if (bv === 'stig_shambler') {
      // Cawdor Stig-Shambler: towering iron reliquary cage & candle cathedral mounted onto massive hunched back!
      const cageY = packY + 0.28;
      buckets.steel.push(
        skinStaticPart(makeBevelPlate(0.32, 0.04, 0.26, 0.008), matTRS(0, cageY - 0.14, backZ - 0.08), chestW)
      );
      buckets.steel.push(
        skinStaticPart(makeBevelPlate(0.32, 0.04, 0.26, 0.008), matTRS(0, cageY + 0.18, backZ - 0.08), chestW)
      );
      for (const cx of [-0.13, 0, 0.13]) {
        for (const cz of [-0.1, 0.1]) {
          buckets.steel.push(
            skinStaticPart(new THREE.CylinderGeometry(0.011, 0.011, 0.34, 6), matTRS(cx, cageY + 0.02, backZ - 0.08 + cz), chestW)
          );
        }
      }
      for (let c = -2; c <= 2; c++) {
        buckets.trim.push(
          skinStaticPart(new THREE.CylinderGeometry(0.014, 0.016, 0.11 + (c % 2) * 0.04, 8), matTRS(c * 0.065, cageY + 0.24, backZ - 0.08), chestW)
        );
        buckets.accent.push(
          skinStaticPart(new THREE.ConeGeometry(0.015, 0.048, 8), matTRS(c * 0.065, cageY + 0.32 + (c % 2) * 0.04, backZ - 0.08), chestW)
        );
      }
      return;
    }

    if (bv === 'sanctioner') {
      // Palanite Sanctioner: heavy riot-automaton shoulder shield-plates + overhead amber searchlight beacon!
      buckets.armor.push(
        skinStaticPart(makeBevelPlate(0.36, 0.32, 0.16, 0.022), matTRS(0, packY + 0.06, backZ - 0.06), chestW)
      );
      buckets.trim.push(
        skinStaticPart(new THREE.CylinderGeometry(0.048, 0.056, 0.075, 14), matTRS(0, a.neckPt.y + 0.26, backZ - 0.04), chestW)
      );
      buckets.accent.push(
        skinStaticPart(new THREE.SphereGeometry(0.044, 14, 10), matTRS(0, a.neckPt.y + 0.31, backZ - 0.04), chestW)
      );
      return;
    }

    // Zerker / Corpse Harvester / Ogryn / Aberrant / Khimerix / Duneskuttler / Spektor / Chaos Spawn Brute
    // Heavy dorsal furnace/stimm/chitin/warp silhouette!
    for (const side of [-1, 1] as const) {
      buckets.steel.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.045, 0.055, 0.38, 12),
          matTRS(side * a.chestHalfW * 0.54, packY + 0.18, backZ - 0.06, -0.2, 0, side * 0.16),
          chestW
        )
      );
      buckets.accent.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.032, 0.032, 0.16, 12),
          matTRS(side * a.chestHalfW * 0.54, packY + 0.04, backZ - 0.08, -0.2, 0, side * 0.16),
          chestW
        )
      );
      // Dorsal bone spurs / warp horns / chitin plates
      buckets.trim.push(
        buildTaperedPlumeGeo(
          [
            new THREE.Vector3(side * a.chestHalfW * 0.42, packY + 0.22, backZ - 0.04),
            new THREE.Vector3(side * a.chestHalfW * 0.72, packY + 0.38, backZ - 0.12),
            new THREE.Vector3(side * a.chestHalfW * 0.92, packY + 0.48, backZ - 0.16),
          ],
          0.036,
          0.006,
          10,
          8,
          chestW,
          [0.5, 0.44, 0.38],
          [0.96, 0.9, 0.8]
        )
      );
    }
    return;
  }

  // --- 2. ALL 4 ICONIC SPYRER HUNTER RIGS ---
  if (house === 'spyrers' && cfg.spyrerRig) {
    const rig = cfg.spyrerRig;
    if (rig === 'yeld') {
      // Dramatic articulated 6-blade metallic hunting wing-pack fanning boldly across the back!
      for (const side of [-1, 1] as const) {
        for (let b = 0; b < 3; b++) {
          const angZ = side * -(0.35 + b * 0.34);
          const len = 0.58 - b * 0.09;
          buckets.armor.push(
            skinStaticPart(
              makeBevelPlate(len, 0.072 - b * 0.01, 0.018, 0.004),
              matTRS(
                side * (0.14 + len * 0.42),
                packY + 0.22 - b * 0.10,
                backZ - 0.05 - b * 0.025,
                0.15,
                side * -0.28,
                angZ
              ),
              chestW
            )
          );
          buckets.accent.push(
            skinStaticPart(
              makeBevelPlate(len * 0.82, 0.016, 0.022, 0.002),
              matTRS(
                side * (0.14 + len * 0.42),
                packY + 0.22 - b * 0.10,
                backZ - 0.05 - b * 0.025,
                0.15,
                side * -0.28,
                angZ
              ),
              chestW
            )
          );
        }
      }
    } else if (rig === 'orrus') {
      // Massive boxy shoulder bolt-pods + oversized power-gauntlet casings
      for (const side of [-1, 1] as const) {
        buckets.armor.push(
          skinStaticPart(
            makeBevelPlate(0.14, 0.13, 0.18, 0.015),
            matTRS(side * (a.chestHalfW * 0.96), a.neckPt.y + 0.10, a.chestPt.z - 0.02),
            chestW
          )
        );
        buckets.accent.push(
          skinStaticPart(
            new THREE.CylinderGeometry(0.022, 0.022, 0.04, 10),
            matTRS(side * (a.chestHalfW * 0.96), a.neckPt.y + 0.10, a.chestPt.z + 0.08, Math.PI / 2, 0, 0),
            chestW
          )
        );
      }
    } else if (rig === 'malcadon') {
      // Swept arachnid dorsal spinal-blade fins + curved forearm claws
      for (let i = 0; i < 4; i++) {
        buckets.steel.push(
          skinStaticPart(
            new THREE.ConeGeometry(0.022, 0.18 - i * 0.02, 6),
            matTRS(0, packY + 0.22 - i * 0.08, backZ - 0.06 - i * 0.01, -0.75, 0, 0),
            chestW
          )
        );
      }
    } else {
      // Jakara sleek twin dorsal crest-fins & glowing reactor spine
      for (const side of [-1, 1] as const) {
        buckets.trim.push(
          skinStaticPart(
            makeBevelPlate(0.02, 0.34, 0.11, 0.004),
            matTRS(side * 0.085, packY + 0.14, backZ - 0.06, -0.25, side * 0.25, side * -0.18),
            chestW
          )
        );
      }
    }
    return;
  }

  // --- 3. TIER-EXCLUSIVE PROSPECT JUMP/GRAPPLE PACK & SPECIALIST AMMO-CELL RIG, PLUS 15-FACTION BACKPACKS ---
  if (cfg.role === 'Juve' && !eq.backPack) {
    // Stripped-down Juve rookie keeps an unmistakable clean, packless silhouette!
    return;
  }

  if (cfg.role === 'Prospect' && eq.backPack) {
    if (house === 'orlock') {
      // Orlock Wrecker: bolted industrial demolition jump-booster pack with unmistakable yellow/black hazard casing!
      buckets.trim.push(
        skinStaticPart(
          makeBevelPlate(0.19 * wSqrt, 0.20, 0.095, 0.014),
          matTRS(0, packY + 0.02, backZ - 0.03),
          chestW,
          [1.14, 1.06, 0.40],
          false
        )
      );
      for (const sy of [-0.045, 0.035]) {
        buckets.steel.push(
          skinStaticPart(
            makeBevelPlate(0.20 * wSqrt, 0.024, 0.10, 0.002),
            matTRS(0, packY + 0.02 + sy, backZ - 0.03, 0, 0, -0.26),
            chestW,
            [0.14, 0.14, 0.16],
            false
          )
        );
      }
      for (const side of [-1, 1] as const) {
        buckets.steel.push(
          skinStaticPart(
            new THREE.CylinderGeometry(0.032, 0.046, 0.18, 10),
            matTRS(side * 0.115 * wSqrt, packY - 0.02, backZ - 0.065, 0.34, 0, side * 0.20),
            chestW
          )
        );
        buckets.accent.push(
          skinStaticPart(
            new THREE.CylinderGeometry(0.030, 0.022, 0.024, 10),
            matTRS(side * 0.132 * wSqrt, packY - 0.105, backZ - 0.092, 0.34, 0, side * 0.20),
            chestW
          )
        );
      }
      // Top industrial roll-bar over the jump-booster!
      buckets.steel.push(
        skinStaticPart(new THREE.TorusGeometry(0.095 * wSqrt, 0.012, 6, 16, Math.PI), matTRS(0, packY + 0.115, backZ - 0.035), chestW)
      );
    } else if (house === 'vansaar' || house === 'enforcers' || house === 'spyrers' || house === 'squats' || house === 'venators') {
      // Disciplined/Hi-Tech Prospects (Neotek, Enforcer Rookie, Drill-Runner, Bounty Scout): sleek twin-vent grav/tactical jump-grapple pack!
      buckets.armor.push(
        skinStaticPart(makeBevelPlate(0.175 * wSqrt, 0.185, 0.085, 0.014), matTRS(0, packY + 0.02, backZ - 0.03), chestW)
      );
      for (const side of [-1, 1] as const) {
        buckets.steel.push(
          skinStaticPart(
            new THREE.CylinderGeometry(0.024, 0.038, 0.16, 10),
            matTRS(side * 0.105 * wSqrt, packY - 0.02, backZ - 0.065, 0.32, 0, side * 0.22),
            chestW
          )
        );
        buckets.accent.push(
          skinStaticPart(
            new THREE.CylinderGeometry(0.026, 0.020, 0.022, 10),
            matTRS(side * 0.122 * wSqrt, packY - 0.095, backZ - 0.09, 0.32, 0, side * 0.22),
            chestW
          )
        );
        buckets.trim.push(
          skinStaticPart(
            makeBevelPlate(0.014, 0.18, 0.065, 0.003),
            matTRS(side * 0.145 * wSqrt, packY + 0.09, backZ - 0.06, -0.28, side * 0.26, side * -0.34),
            chestW
          )
        );
      }
      buckets.steel.push(
        skinStaticPart(new THREE.CylinderGeometry(0.036, 0.036, 0.12, 12), matTRS(0, packY + 0.125, backZ - 0.045, 0, 0, Math.PI / 2), chestW)
      );
    } else if (house === 'escher') {
      // Escher Wyld Runner: diagonal feathered quiver & throwing-blade bandolier pack (NO bulky jetpack!)
      buckets.leather.push(
        skinStaticPart(new THREE.CylinderGeometry(0.042, 0.032, 0.28, 10), matTRS(0.02, packY + 0.02, backZ - 0.03, 0.06, 0, -0.44), chestW)
      );
      buckets.trim.push(
        skinStaticPart(new THREE.CylinderGeometry(0.046, 0.046, 0.022, 10), matTRS(-0.04, packY + 0.13, backZ - 0.03, 0.06, 0, -0.44), chestW)
      );
      for (let f = 0; f < 4; f++) {
        const ang = (f - 1.5) * 0.18;
        buckets.hair.push(
          buildTaperedPlumeGeo(
            [
              new THREE.Vector3(-0.05 + f * 0.012, packY + 0.14, backZ - 0.03),
              new THREE.Vector3(-0.11 + ang * 0.16, packY + 0.25, backZ - 0.06),
              new THREE.Vector3(-0.17 + ang * 0.24, packY + 0.28, backZ - 0.11),
            ],
            0.018,
            0.004,
            8,
            6,
            chestW,
            [0.34, 0.12, 0.44],
            [0.98, 0.30, 0.58],
            0.35
          )
        );
      }
    } else if (house === 'goliath') {
      // Goliath Forge-Born: compact single oversized stimm-booster canister + iron guard cage!
      buckets.steel.push(
        skinStaticPart(new THREE.CylinderGeometry(0.062, 0.066, 0.24, 12), matTRS(0, packY + 0.02, backZ - 0.05, 0.08, 0, 0), chestW)
      );
      buckets.accent.push(
        skinStaticPart(new THREE.CylinderGeometry(0.066, 0.066, 0.065, 12), matTRS(0, packY + 0.04, backZ - 0.05, 0.08, 0, 0), chestW)
      );
      buckets.trim.push(
        skinStaticPart(new THREE.TorusGeometry(0.078, 0.011, 6, 16), matTRS(0, packY + 0.02, backZ - 0.05, Math.PI / 2, 0, 0), chestW)
      );
    } else if (house === 'delaque') {
      // Delaque Psy-Gheist: slim silent stealth spine + twin glowing neural needles!
      buckets.steel.push(
        skinStaticPart(makeBevelPlate(0.09, 0.22, 0.055, 0.008), matTRS(0, packY + 0.01, backZ - 0.02), chestW)
      );
      for (const side of [-1, 1] as const) {
        buckets.steel.push(
          skinStaticPart(new THREE.CylinderGeometry(0.005, 0.009, 0.28, 6), matTRS(side * 0.045, packY + 0.16, backZ - 0.035, -0.14, 0, side * -0.12), chestW)
        );
        buckets.accent.push(
          skinStaticPart(new THREE.SphereGeometry(0.012, 8, 6), matTRS(side * 0.062, packY + 0.30, backZ - 0.055), chestW)
        );
      }
    } else {
      // Cawdor Bonepicker, Nomad Dust-Runner, Corpse Grinder Initiate, Chaos/Genestealer/Outcast Runner:
      // Rugged scout satchel + rolled climbing rope/bedroll + iron grappling hook!
      buckets.leather.push(
        skinStaticPart(makeBevelPlate(0.17 * wSqrt, 0.16, 0.085, 0.016), matTRS(0, packY - 0.01, backZ - 0.03), chestW)
      );
      // Rolled canvas bedroll/rope cylinder strapped across top of satchel
      buckets.cloth.push(
        skinStaticPart(new THREE.CylinderGeometry(0.042, 0.042, 0.21 * wSqrt, 10), matTRS(0, packY + 0.105, backZ - 0.035, 0, 0, Math.PI / 2), chestW)
      );
      // Coiled grapple hook / iron hook slung on right flank
      buckets.steel.push(
        skinStaticPart(new THREE.TorusGeometry(0.036, 0.009, 6, 14), matTRS(0.10 * wSqrt, packY - 0.01, backZ - 0.055, 0, Math.PI / 2, 0), chestW)
      );
      if (house === 'nomads') {
        for (const side of [-1, 1] as const) {
          buckets.steel.push(
            skinStaticPart(new THREE.CylinderGeometry(0.005, 0.008, 0.34, 6), matTRS(side * 0.085, packY + 0.22, backZ - 0.04, -0.14, 0, side * -0.12), chestW)
          );
        }
      }
    }
    return;
  }

  // Specialist bonus flanking ammo-drum / energy-cell twin canisters ONLY on tech/industrial ammo-fed houses!
  const usesTechSpecFlanks =
    house === 'vansaar' ||
    house === 'enforcers' ||
    house === 'orlock' ||
    house === 'squats' ||
    house === 'venators' ||
    house === 'outcasts';
  if (cfg.role === 'Specialist' && eq.backPack && usesTechSpecFlanks) {
    for (const side of [-1, 1] as const) {
      buckets.steel.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.042, 0.042, 0.19, 12),
          matTRS(side * 0.145 * wSqrt, packY - 0.01, backZ - 0.055, 0.08, 0, side * 0.08),
          chestW
        )
      );
      buckets.accent.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.045, 0.045, 0.026, 12),
          matTRS(side * 0.145 * wSqrt, packY + 0.04, backZ - 0.055, 0.08, 0, side * 0.08),
          chestW
        )
      );
    }
  }

  if (house === 'escher') {
    // Sweeping feathered shoulder mantle (10 sculpted layered plumes!) + glowing chem-synth backpack with hoses
    if (eq.cloakOrMantle) {
      const featherSides = cfg.role === 'Leader' || cfg.role === 'Champion' ? [-1, 1] : [-1];
      for (const side of featherSides) {
        for (let f = 0; f < 5; f++) {
          const spread = (f - 2) * 0.045;
          buckets.hair.push(
            buildTaperedPlumeGeo(
              [
                new THREE.Vector3(side * (a.chestHalfW * 0.72), a.neckPt.y + 0.02, a.chestPt.z - 0.03 + spread * 0.4),
                new THREE.Vector3(side * (a.chestHalfW * 1.18 + f * 0.014), a.neckPt.y + 0.09 - f * 0.015, a.chestPt.z - 0.08 + spread),
                new THREE.Vector3(side * (a.chestHalfW * 1.48 + f * 0.018), a.neckPt.y + 0.01 - f * 0.025, a.chestPt.z - 0.16 + spread * 1.2),
              ],
              0.026,
              0.005,
              10,
              7,
              chestW,
              [0.32, 0.1, 0.42],
              [0.98, 0.28, 0.56],
              0.42
            )
          );
        }
      }
    }
    if (eq.backPack) {
      buckets.steel.push(
        skinStaticPart(makeBevelPlate(0.16, 0.19, 0.085, 0.012), matTRS(0, packY, backZ - 0.03), chestW)
      );
      for (const side of [-1, 1] as const) {
        buckets.accent.push(
          skinStaticPart(new THREE.CylinderGeometry(0.028, 0.028, 0.16, 12), matTRS(side * 0.056, packY + 0.01, backZ - 0.06), chestW)
        );
        buckets.trim.push(
          skinStaticPart(new THREE.CylinderGeometry(0.033, 0.033, 0.024, 12), matTRS(side * 0.056, packY + 0.09, backZ - 0.06), chestW)
        );
        buckets.steel.push(
          buildRibbedHoseGeo(
            [
              new THREE.Vector3(side * 0.056, packY + 0.095, backZ - 0.055),
              new THREE.Vector3(side * 0.095, a.neckPt.y + 0.03, a.chestPt.z - 0.02),
              new THREE.Vector3(side * 0.068, a.neckPt.y - 0.02, a.chestPt.z + 0.06),
            ],
            0.009,
            chestW,
            chestW,
            10,
            6
          )
        );
      }
    }
  } else if (house === 'goliath') {
    // Twin heavy iron furnace exhaust stacks + glowing orange stimm-injector tanks + fur shoulder pelt!
    if (eq.backPack) {
      buckets.steel.push(
        skinStaticPart(makeBevelPlate(0.24 * wSqrt, 0.24, 0.12, 0.015), matTRS(0, packY + 0.01, backZ - 0.04), chestW)
      );
      for (const side of [-1, 1] as const) {
        buckets.steel.push(
          skinStaticPart(
            new THREE.CylinderGeometry(0.032, 0.04, 0.34, 12),
            matTRS(side * 0.105 * wSqrt, packY + 0.14, backZ - 0.06, -0.18, 0, side * 0.14),
            chestW
          )
        );
        buckets.accent.push(
          skinStaticPart(
            new THREE.CylinderGeometry(0.026, 0.026, 0.12, 10),
            matTRS(side * 0.105 * wSqrt, packY + 0.02, backZ - 0.08, -0.18, 0, side * 0.14),
            chestW
          )
        );
      }
    }
    if (eq.cloakOrMantle) {
      // Sculpted layered fur pelt mantle draped over massive Goliath traps
      for (let f = -3; f <= 3; f++) {
        buckets.hair.push(
          buildTaperedPlumeGeo(
            [
              new THREE.Vector3(f * 0.052 * wSqrt, a.neckPt.y + 0.02, a.chestPt.z - 0.04),
              new THREE.Vector3(f * 0.064 * wSqrt, a.neckPt.y - 0.04, backZ - 0.03),
              new THREE.Vector3(f * 0.072 * wSqrt, packY - 0.08, backZ - 0.06),
            ],
            0.032,
            0.012,
            8,
            7,
            chestW,
            [0.34, 0.25, 0.18],
            [0.58, 0.45, 0.34],
            0.75
          )
        );
      }
    }
  } else if (house === 'vansaar') {
    // Sleek glowing cyan rad-reactor spine + twin sweeping tech-wings + dorsal optic scanner!
    if (eq.backPack) {
      buckets.armor.push(
        skinStaticPart(makeBevelPlate(0.18, 0.26, 0.095, 0.014), matTRS(0, packY + 0.02, backZ - 0.03), chestW)
      );
      buckets.accent.push(
        skinStaticPart(new THREE.CylinderGeometry(0.042, 0.042, 0.18, 14), matTRS(0, packY + 0.02, backZ - 0.07), chestW)
      );
      for (const side of [-1, 1] as const) {
        buckets.trim.push(
          skinStaticPart(
            makeBevelPlate(0.018, 0.28, 0.085, 0.004),
            matTRS(side * 0.125, packY + 0.14, backZ - 0.07, -0.24, side * 0.25, side * -0.28),
            chestW
          )
        );
      }
    }
  } else if (house === 'cawdor') {
    // Iconic iron reliquary brazier rack on back topped with flickering sculpted wax candles & glowing flames!
    if (eq.backPack || cfg.role === 'Leader' || cfg.role === 'Champion') {
      const rackY = packY + 0.14;
      buckets.steel.push(
        skinStaticPart(makeBevelPlate(0.24, 0.028, 0.08, 0.005), matTRS(0, rackY + 0.12, backZ - 0.05), chestW)
      );
      for (const side of [-1, 1] as const) {
        buckets.steel.push(
          skinStaticPart(new THREE.CylinderGeometry(0.01, 0.012, 0.34, 8), matTRS(side * 0.09, rackY - 0.02, backZ - 0.05), chestW)
        );
      }
      for (let c = -2; c <= 2; c++) {
        const ch = 0.08 + ((c + 3) % 2) * 0.04;
        buckets.trim.push(
          skinStaticPart(new THREE.CylinderGeometry(0.011, 0.013, ch, 8), matTRS(c * 0.046, rackY + 0.13 + ch * 0.5, backZ - 0.05), chestW, [0.96, 0.9, 0.78])
        );
        buckets.accent.push(
          skinStaticPart(new THREE.ConeGeometry(0.012, 0.04, 8), matTRS(c * 0.046, rackY + 0.15 + ch, backZ - 0.05), chestW)
        );
      }
    }
  } else if (house === 'corpsegrinder') {
    // Back-mounted iron butcher rack hung with curved meat-hooks, chains & trophy skulls!
    if (eq.backPack) {
      const rackY = packY + 0.16;
      buckets.steel.push(
        skinStaticPart(new THREE.CylinderGeometry(0.014, 0.014, 0.36 * wSqrt, 10), matTRS(0, rackY + 0.12, backZ - 0.05, 0, 0, Math.PI / 2), chestW)
      );
      for (const side of [-1, 1] as const) {
        buckets.steel.push(
          skinStaticPart(new THREE.CylinderGeometry(0.014, 0.016, 0.34, 8), matTRS(side * 0.12 * wSqrt, rackY - 0.02, backZ - 0.05), chestW)
        );
        // Hanging trophy skull on butcher rack
        buckets.trim.push(
          skinStaticPart(geos.skullCharm, matTRS(side * 0.15 * wSqrt, rackY + 0.08, backZ - 0.05, 0, Math.PI, 0, 1.15, 1.15, 1.15), chestW, [0.98, 0.93, 0.82], false)
        );
        // Curved meat-hook
        buckets.steel.push(
          skinStaticPart(new THREE.TorusGeometry(0.028, 0.007, 6, 12, Math.PI * 1.35), matTRS(side * 0.06 * wSqrt, rackY + 0.06, backZ - 0.06, 0, 0, Math.PI), chestW)
        );
      }
    }
  } else if (house === 'squats') {
    // Iconic Ironhead Squat protective overhead steel mining roll-bar + glowing floodlamp + heavy exo power-core!
    buckets.armor.push(
      skinStaticPart(makeBevelPlate(0.28 * wSqrt, 0.25, 0.14, 0.018), matTRS(0, packY + 0.02, backZ - 0.05), chestW)
    );
    buckets.trim.push(
      skinStaticPart(
        new THREE.TorusGeometry(0.19 * wSqrt, 0.02, 8, 22, Math.PI),
        matTRS(0, a.neckPt.y + 0.05, a.chestPt.z - 0.02, -0.22, 0, 0),
        chestW
      )
    );
    // Glowing shoulder mining floodlamp
    buckets.steel.push(
      skinStaticPart(new THREE.CylinderGeometry(0.032, 0.036, 0.055, 12), matTRS(a.chestHalfW * 0.78, a.neckPt.y + 0.14, a.chestPt.z + 0.02, Math.PI / 2, 0, 0), chestW)
    );
    buckets.accent.push(
      skinStaticPart(new THREE.CircleGeometry(0.026, 12), matTRS(a.chestHalfW * 0.78, a.neckPt.y + 0.14, a.chestPt.z + 0.05), chestW)
    );
  } else if (house === 'enforcers') {
    // Palanite Enforcer tactical comms backpack + tall vox-mast aerial + shoulder floodlight!
    if (eq.backPack) {
      buckets.armor.push(
        skinStaticPart(makeBevelPlate(0.22, 0.24, 0.10, 0.014), matTRS(0, packY + 0.02, backZ - 0.04), chestW)
      );
      buckets.steel.push(
        skinStaticPart(new THREE.CylinderGeometry(0.007, 0.01, 0.42, 8), matTRS(0.085, packY + 0.26, backZ - 0.05, -0.1, 0, 0), chestW)
      );
      // Shoulder floodlight
      buckets.steel.push(
        skinStaticPart(new THREE.CylinderGeometry(0.028, 0.032, 0.052, 12), matTRS(-a.chestHalfW * 0.85, a.neckPt.y + 0.09, a.chestPt.z + 0.03, Math.PI / 2, 0, 0), chestW)
      );
      buckets.accent.push(
        skinStaticPart(new THREE.CircleGeometry(0.022, 12), matTRS(-a.chestHalfW * 0.85, a.neckPt.y + 0.09, a.chestPt.z + 0.058), chestW)
      );
    }
  } else if (house === 'chaos_helot') {
    // Tall iconic 8-pointed Chaos Star mounted high on back + draped cult chains!
    const iconY = a.neckPt.y + 0.28;
    const iconZ = backZ - 0.06;
    buckets.steel.push(
      skinStaticPart(new THREE.CylinderGeometry(0.012, 0.015, 0.44, 8), matTRS(0, packY + 0.18, iconZ), chestW)
    );
    buckets.trim.push(
      skinStaticPart(new THREE.TorusGeometry(0.072, 0.014, 8, 18), matTRS(0, iconY, iconZ), chestW)
    );
    for (let ray = 0; ray < 8; ray++) {
      const ang = (ray / 8) * Math.PI * 2;
      const len = ray % 2 === 0 ? 0.105 : 0.075;
      buckets.trim.push(
        skinStaticPart(
          new THREE.ConeGeometry(0.013, len, 6),
          matTRS(Math.sin(ang) * (0.072 + len * 0.45), iconY + Math.cos(ang) * (0.072 + len * 0.45), iconZ, 0, 0, -ang),
          chestW
        )
      );
    }
  } else if (house === 'nomads') {
    // Tall desert whip-aerials + strapped water-tanks & survival bedroll pack!
    if (eq.backPack) {
      buckets.leather.push(
        skinStaticPart(makeBevelPlate(0.21, 0.24, 0.11, 0.018), matTRS(0, packY, backZ - 0.05), chestW)
      );
      buckets.cloth.push(
        skinStaticPart(new THREE.CylinderGeometry(0.044, 0.044, 0.26, 12), matTRS(0, packY + 0.14, backZ - 0.05, 0, 0, Math.PI / 2), chestW)
      );
      for (const side of [-1, 1] as const) {
        buckets.steel.push(
          skinStaticPart(new THREE.CylinderGeometry(0.004, 0.007, 0.48, 6), matTRS(side * 0.09, packY + 0.28, backZ - 0.06, -0.18, 0, side * 0.12), chestW)
        );
      }
    }
  } else if (house === 'genestealer') {
    // Industrial mining pipe-manifold backpack + glowing purple cult wyrm-icon + shoulder work-lamp!
    if (eq.backPack) {
      buckets.steel.push(
        skinStaticPart(makeBevelPlate(0.22, 0.24, 0.11, 0.014), matTRS(0, packY + 0.01, backZ - 0.04), chestW)
      );
      buckets.trim.push(
        skinStaticPart(new THREE.TorusGeometry(0.068, 0.015, 8, 18, Math.PI * 1.45), matTRS(0, a.neckPt.y + 0.22, backZ - 0.06, 0, 0, 0.4), chestW)
      );
      buckets.accent.push(
        skinStaticPart(new THREE.SphereGeometry(0.026, 10, 8), matTRS(0, a.neckPt.y + 0.22, backZ - 0.06), chestW)
      );
    }
  } else if (house === 'delaque') {
    // Sleek stealth dorsal spine-manifold with glowing teal neural nodes
    if (eq.backPack) {
      buckets.steel.push(
        skinStaticPart(makeBevelPlate(0.11, 0.26, 0.065, 0.012), matTRS(0, packY + 0.02, backZ - 0.02), chestW)
      );
      for (let i = 0; i < 3; i++) {
        buckets.accent.push(
          skinStaticPart(new THREE.SphereGeometry(0.016, 10, 8), matTRS(0, packY + 0.09 - i * 0.065, backZ - 0.055), chestW)
        );
      }
    }
  } else if (house === 'orlock') {
    // House Orlock industrial construction & iron-worker back-rig: bolted girder pack, hazard-striped top housing,
    // twin industrial exhaust stacks, hydraulic fluid canister, strapped heavy pipe-wrench & prybar!
    if (eq.backPack) {
      // Main bolted industrial frame pack
      buckets.armor.push(
        skinStaticPart(makeBevelPlate(0.24 * wSqrt, 0.24, 0.115, 0.014), matTRS(0, packY + 0.01, backZ - 0.045), chestW)
      );
      // Hazard-striped caution-yellow top baffle housing (alternating bright yellow & charcoal black slats!)
      const slatCount = 5;
      for (let s = 0; s < slatCount; s++) {
        const sx = ((s / (slatCount - 1)) - 0.5) * 0.19 * wSqrt;
        const isYellow = s % 2 === 0;
        buckets.trim.push(
          skinStaticPart(
            makeBevelPlate(0.036 * wSqrt, 0.068, 0.022, 0.003),
            matTRS(sx, packY + 0.065, backZ - 0.102, 0, 0, 0.28),
            chestW,
            isYellow ? [1.15, 1.06, 0.42] : [0.08, 0.08, 0.09]
          )
        );
      }
      // Twin vertical industrial exhaust pipes rising above shoulders
      for (const side of [-1, 1] as const) {
        buckets.steel.push(
          skinStaticPart(
            new THREE.CylinderGeometry(0.02, 0.024, 0.27, 10),
            matTRS(side * 0.095 * wSqrt, packY + 0.125, backZ - 0.055, -0.14, 0, side * 0.08),
            chestW
          )
        );
        buckets.steel.push(
          skinStaticPart(
            new THREE.CylinderGeometry(0.027, 0.021, 0.034, 10),
            matTRS(side * 0.106 * wSqrt, packY + 0.255, backZ - 0.072, -0.14, 0, side * 0.08),
            chestW
          )
        );
      }
      // Horizontal pressurized hydraulic canister & glowing amber pressure gauge
      buckets.steel.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.038, 0.038, 0.22 * wSqrt, 12),
          matTRS(0, packY - 0.085, backZ - 0.075, 0, 0, Math.PI / 2),
          chestW
        )
      );
      buckets.accent.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.016, 0.016, 0.018, 10),
          matTRS(0, packY - 0.085, backZ - 0.114, Math.PI / 2, 0, 0),
          chestW
        )
      );
      // Strapped heavy iron-worker pipe-wrench & steel prybar slung diagonally across back-rig!
      const wrenchMat = matTRS(0.01, packY + 0.01, backZ - 0.125, 0, 0, -0.64);
      buckets.steel.push(
        skinStaticPart(makeBevelPlate(0.024, 0.34, 0.016, 0.003), wrenchMat.clone(), chestW, [0.76, 0.8, 0.86])
      );
      // Heavy pipe-wrench jaw head
      buckets.trim.push(
        skinStaticPart(
          makeBevelPlate(0.068, 0.048, 0.022, 0.004),
          wrenchMat.clone().multiply(new THREE.Matrix4().makeTranslation(0.014, 0.155, 0)),
          chestW,
          [0.98, 0.65, 0.22]
        )
      );
      // Industrial whip aerial
      buckets.steel.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.005, 0.008, 0.38, 6),
          matTRS(-0.085 * wSqrt, packY + 0.24, backZ - 0.05, -0.12, 0, 0),
          chestW
        )
      );
    }
  } else {
    // Venators / Outcasts: heavy drum-ammo / bounty / scavenger survival pack with bedroll, lanterns & gear!
    if (eq.backPack) {
      buckets.leather.push(
        skinStaticPart(makeBevelPlate(0.22, 0.24, 0.11, 0.016), matTRS(0, packY, backZ - 0.04), chestW)
      );
      buckets.steel.push(
        skinStaticPart(new THREE.CylinderGeometry(0.048, 0.048, 0.22, 12), matTRS(0, packY + 0.13, backZ - 0.05, 0, 0, Math.PI / 2), chestW)
      );
      buckets.trim.push(
        skinStaticPart(new THREE.CylinderGeometry(0.006, 0.009, 0.36, 8), matTRS(0.085, packY + 0.24, backZ - 0.05, -0.12, 0, 0), chestW)
      );
      // Hanging scavenger brass lantern / trophy charm on pack flank
      buckets.accent.push(
        skinStaticPart(new THREE.CylinderGeometry(0.016, 0.018, 0.044, 8), matTRS(-0.115, packY - 0.06, backZ - 0.065), chestW)
      );
      buckets.trim.push(
        skinStaticPart(new THREE.CylinderGeometry(0.022, 0.022, 0.012, 8), matTRS(-0.115, packY - 0.036, backZ - 0.065), chestW)
      );
    }
  }
}
