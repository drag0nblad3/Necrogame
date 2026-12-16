import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type BodyArchetype =
  | 'feminine_agile'
  | 'gene_titan'
  | 'sleek_tech'
  | 'biker_veteran'
  | 'zealot_hunched'
  | 'tall_gaunt'
  | 'riot_armored'
  | 'butcher_hulk'
  | 'desert_stalker'
  | 'stocky_squat'
  | 'spyrer_predator'
  | 'mutant_hybrid';

export type ModelDetailTier = 'low' | 'standard' | 'high';
export type ModelDetailPref = 'auto' | ModelDetailTier;

export const MODEL_DETAIL_STORAGE_KEY = 'necromunda_model_detail_v2';

export function loadModelDetailPref(): ModelDetailPref {
  try {
    const raw = window.localStorage.getItem(MODEL_DETAIL_STORAGE_KEY);
    if (raw === 'auto' || raw === 'low' || raw === 'standard' || raw === 'high') return raw;
    return 'auto';
  } catch {
    return 'auto';
  }
}

export function saveModelDetailPref(pref: ModelDetailPref): void {
  try {
    window.localStorage.setItem(MODEL_DETAIL_STORAGE_KEY, pref);
  } catch {
    // Ignore storage errors
  }
}

export function resolveStaticDetailTier(
  pref: ModelDetailPref,
  autoFallback: ModelDetailTier = 'high'
): ModelDetailTier {
  return pref === 'auto' ? autoFallback : pref;
}

export type CraniumArchetype =
  | 'sharp_feminine'
  | 'heavy_jaw'
  | 'gaunt_angular'
  | 'rugged_veteran';

export interface SculptedGeoBank {
  torsoByArch: Record<BodyArchetype, THREE.BufferGeometry>;
  craniumByArch: Record<CraniumArchetype, THREE.BufferGeometry>;
  pelvis: THREE.BufferGeometry;
  thigh: THREE.BufferGeometry;
  shin: THREE.BufferGeometry;
  upperArm: THREE.BufferGeometry;
  forearm: THREE.BufferGeometry;
  neck: THREE.BufferGeometry;
  cranium: THREE.BufferGeometry;
  boot: THREE.BufferGeometry;
  hand: THREE.BufferGeometry;
  cuirassPlate: THREE.BufferGeometry;
  backPlate: THREE.BufferGeometry;
  pauldron: THREE.BufferGeometry;
  kneeGuard: THREE.BufferGeometry;
  vambrace: THREE.BufferGeometry;
  greave: THREE.BufferGeometry;
  collarGorget: THREE.BufferGeometry;
  coatSkirt: THREE.BufferGeometry;
  drapedCape: THREE.BufferGeometry;
  sculptedTabard: THREE.BufferGeometry;
  sculptedTasset: THREE.BufferGeometry;
  sculptedHood: THREE.BufferGeometry;
  sculptedTacticalHelm: THREE.BufferGeometry;
  sculptedVisor: THREE.BufferGeometry;
  sculptedMaskSkull: THREE.BufferGeometry;
  sculptedRespirator: THREE.BufferGeometry;
  beltBuckle: THREE.BufferGeometry;
  pouch: THREE.BufferGeometry;
  grenade: THREE.BufferGeometry;
  canteen: THREE.BufferGeometry;
  skullCharm: THREE.BufferGeometry;
  swallowtailBanner: THREE.BufferGeometry;
  pennantBanner: THREE.BufferGeometry;
  shoulderMantle: THREE.BufferGeometry;
  butcherApron: THREE.BufferGeometry;
  hipSash: THREE.BufferGeometry;
  tatteredClothStrip: THREE.BufferGeometry;
  jointBall: THREE.BufferGeometry;
  lumbarCore: THREE.BufferGeometry;
  jointCollar: THREE.BufferGeometry;
}

const cachedGeosByTier = new Map<ModelDetailTier, SculptedGeoBank>();

type SculptModifier = (
  x: number,
  y: number,
  z: number,
  angle: number,
  r: number,
  yNorm: number
) => { dx: number; dy: number; dz: number; ao?: number };

/**
 * Bakes smooth crevice/underside ambient occlusion into vertex colors on any BufferGeometry.
 * Gives tabletop-sculpt depth even before runtime lights hit the surface.
 */
function bakeSurfaceAO(
  geo: THREE.BufferGeometry,
  fn?: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => number
): THREE.BufferGeometry {
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = norm.getX(i);
    const ny = norm.getY(i);
    const nz = norm.getZ(i);

    let ao = 0.86 + 0.16 * THREE.MathUtils.clamp(ny * 0.5 + 0.5, 0, 1);
    if (fn) {
      ao *= fn(x, y, z, nx, ny, nz);
    }
    const c = THREE.MathUtils.clamp(ao, 0.42, 1.08);
    colors[i * 3] = c;
    colors[i * 3 + 1] = c;
    colors[i * 3 + 2] = c;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * Ensures geometry is non-indexed and has position, normal, uv, and color attributes
 * so mergeGeometries succeeds cleanly on sculpted sub-parts.
 */
function normalizeForMerge(src: THREE.BufferGeometry, aoTint = 1.0): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  const count = g.attributes.position.count;
  if (!g.attributes.uv) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  if (!g.attributes.color) {
    const col = new Float32Array(count * 3);
    col.fill(aoTint);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  } else if (aoTint !== 1.0) {
    const col = g.attributes.color;
    for (let i = 0; i < col.count; i++) {
      col.setXYZ(
        i,
        THREE.MathUtils.clamp(col.getX(i) * aoTint, 0.35, 1.08),
        THREE.MathUtils.clamp(col.getY(i) * aoTint, 0.35, 1.08),
        THREE.MathUtils.clamp(col.getZ(i) * aoTint, 0.35, 1.08)
      );
    }
  }
  // Remove extraneous attributes that could break merge
  Object.keys(g.attributes).forEach((key) => {
    if (key !== 'position' && key !== 'normal' && key !== 'uv' && key !== 'color') {
      g.deleteAttribute(key);
    }
  });
  return g;
}

/**
 * High-density continuous sculpted LatheGeometry with anatomical cross-section displacement
 * AND baked vertex-color ambient occlusion in crevices, muscle furrows, and undercuts.
 */
function smoothLathe(
  controlPts: Array<[number, number]>,
  curveSamples = 44,
  radialSegments = 56,
  scaleZ = 1.0,
  modifier?: SculptModifier,
  phiStart = 0
): THREE.BufferGeometry {
  const vecs = controlPts.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y));
  // THREE.LatheGeometry winds outward-facing triangles only when profile points ascend (+Y).
  if (vecs.length >= 2 && vecs[0].y > vecs[vecs.length - 1].y) {
    vecs.reverse();
  }
  const spline = new THREE.SplineCurve(vecs);
  const sampled = spline.getPoints(curveSamples);
  let minY = Infinity;
  let maxY = -Infinity;
  sampled.forEach((p) => {
    if (p.x < 0.001) p.x = 0.001;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  });
  const ySpan = Math.max(0.0001, maxY - minY);

  const geo = new THREE.LatheGeometry(sampled, radialSegments, phiStart, Math.PI * 2);
  const pos = geo.attributes.position;
  const aoValues = new Float32Array(pos.count);

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i) * scaleZ;
    const r = Math.hypot(x, z);
    const angle = Math.atan2(x, z); // 0 = front (+Z), PI/-PI = back (-Z)
    const yNorm = (y - minY) / ySpan;

    let ao = 1.0;
    if (modifier && r > 0.002) {
      const res = modifier(x, y, z, angle, r, yNorm);
      x += res.dx;
      y += res.dy;
      z += res.dz;
      if (res.ao !== undefined) ao = res.ao;
    }

    pos.setXYZ(i, x, y, z);
    aoValues[i] = ao;
  }
  geo.computeVertexNormals();

  // Combine modifier crevice AO with subtle normal-Y zenithal sculpt contrast
  const norm = geo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const ny = norm.getY(i);
    const zen = 0.88 + 0.14 * THREE.MathUtils.clamp(ny * 0.5 + 0.5, 0, 1);
    const c = THREE.MathUtils.clamp(aoValues[i] * zen, 0.42, 1.08);
    colors[i * 3] = c;
    colors[i * 3 + 1] = c;
    colors[i * 3 + 2] = c;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

function makeTorsoSculpt(
  pectoralStrength: number,
  absStrength: number,
  spineGroove: number,
  latFlare: number
): SculptModifier {
  return (x, _y, _z, angle, r, yNorm) => {
    const frontFactor = Math.max(0, Math.cos(angle));
    const backFactor = Math.max(0, -Math.cos(angle));
    const sideFactor = Math.abs(Math.sin(angle));

    let dx = 0;
    let dz = 0;
    let ao = 1.0;

    // Clavicles / collarbone ridge & sternal hollow near top of chest (yNorm ~ 0.82..0.95)
    if (frontFactor > 0.15 && yNorm > 0.78 && yNorm < 0.96) {
      const clavEnv = Math.exp(-Math.pow((yNorm - 0.88) / 0.036, 2));
      const clavSpan = Math.sin(Math.min(Math.PI, Math.abs(angle) * 1.9));
      const sternalNotch = Math.exp(-Math.pow(angle / 0.2, 2));
      dz += 0.008 * clavEnv * frontFactor * (clavSpan - sternalNotch * 0.7);
      ao -= sternalNotch * clavEnv * 0.18;
    }

    // Bilateral pectoral domes with crisp sternum cleft & under-pec shadow shelf (yNorm ~ 0.50..0.88)
    if (frontFactor > 0.05 && yNorm > 0.46 && yNorm < 0.9) {
      const chestBell = Math.sin(((yNorm - 0.46) / 0.44) * Math.PI);
      const pecSeparation = Math.sin(Math.min(Math.PI, Math.abs(angle) * 2.15));
      const sternumDip = Math.exp(-Math.pow(angle / 0.2, 2)) * 0.5;
      dz += pectoralStrength * chestBell * frontFactor * (0.72 + 0.56 * pecSeparation - sternumDip);
      // Bake crevice shadow into sternum cleft and right below the lower pectoral shelf
      ao -= sternumDip * chestBell * frontFactor * 0.28;
      const underPec = Math.exp(-Math.pow((yNorm - 0.51) / 0.042, 2)) * pecSeparation * frontFactor;
      ao -= underPec * 0.22;
    }

    // Defined rectus abdominis + oblique ribcage serratus ridges (natural full core, never wasp-pinched!)
    if (frontFactor > 0.12 && yNorm > 0.06 && yNorm < 0.54) {
      const abEnv = Math.sin(((yNorm - 0.06) / 0.48) * Math.PI);
      const abSegments = 0.5 + 0.5 * Math.sin((yNorm - 0.1) * Math.PI * 5.2);
      const lineaAlba = Math.exp(-Math.pow(angle / 0.16, 2)) * 0.46;
      dz += absStrength * abEnv * frontFactor * (0.58 + 0.44 * abSegments - lineaAlba);
      dz += 0.004 * abEnv * frontFactor;
      ao -= lineaAlba * abEnv * frontFactor * 0.2;
      ao -= (1 - abSegments) * abEnv * frontFactor * 0.1;
    }

    // Subtle oblique flank fullness connecting ribcage down to iliac crest
    if (sideFactor > 0.35 && yNorm > 0.06 && yNorm < 0.46) {
      const obEnv = Math.sin(((yNorm - 0.06) / 0.4) * Math.PI);
      dx += Math.sign(x || 1) * 0.008 * obEnv * sideFactor;
    }

    // Sculpted dorsal spine furrow + shoulder-blade fullness along back
    if (backFactor > 0.1 && yNorm > 0.1 && yNorm < 0.92) {
      const backEnv = Math.sin(((yNorm - 0.1) / 0.82) * Math.PI);
      const backCenter = Math.exp(-Math.pow((Math.PI - Math.abs(angle)) / 0.2, 2));
      const scapula = Math.sin(Math.min(Math.PI, (Math.PI - Math.abs(angle)) * 1.9));
      dz += spineGroove * backEnv * backFactor * (backCenter * 1.25 - scapula * 0.52);
      ao -= backCenter * backEnv * backFactor * 0.28;
    }

    // Lateral ribcage / broad latissimus V-taper flare + waist-belt undercut AO
    if (sideFactor > 0.25 && yNorm > 0.36 && yNorm < 0.88) {
      const latEnv = Math.sin(((yNorm - 0.36) / 0.52) * Math.PI);
      dx += Math.sign(x || 1) * latFlare * latEnv * sideFactor * (r > 0.02 ? 1 : 0);
      // Subtle rib serratus ripples on flanks
      const ribWave = Math.sin(yNorm * Math.PI * 9) * 0.0025 * latEnv * sideFactor;
      dx += Math.sign(x || 1) * ribWave;
    }
    if (yNorm < 0.12) {
      ao -= (1 - yNorm / 0.12) * 0.16;
    }

    return { dx, dy: 0, dz, ao };
  };
}

function buildSculptedTorsoGeo(arch: BodyArchetype, segScale = 1.0): THREE.BufferGeometry {
  const sc = (n: number, min = 14) => Math.max(min, Math.round(n * segScale));
  if (arch === 'feminine_agile') {
    return smoothLathe(
      [
        [0.146, 0.0],
        [0.148, 0.05],
        [0.138, 0.15],
        [0.162, 0.255],
        [0.184, 0.355],
        [0.164, 0.425],
        [0.074, 0.468],
      ],
      sc(48, 20),
      sc(60, 24),
      0.62,
      makeTorsoSculpt(0.025, 0.007, 0.013, 0.012)
    );
  }
  if (arch === 'gene_titan') {
    return smoothLathe(
      [
        [0.228, 0.0],
        [0.226, 0.1],
        [0.26, 0.23],
        [0.298, 0.365],
        [0.278, 0.445],
        [0.132, 0.498],
      ],
      sc(52, 22),
      sc(64, 26),
      0.63,
      makeTorsoSculpt(0.032, 0.014, 0.02, 0.024)
    );
  }
  if (arch === 'butcher_hulk') {
    return smoothLathe(
      [
        [0.202, 0.0],
        [0.2, 0.1],
        [0.232, 0.23],
        [0.264, 0.365],
        [0.244, 0.442],
        [0.12, 0.492],
      ],
      sc(52, 22),
      sc(64, 26),
      0.62,
      makeTorsoSculpt(0.028, 0.013, 0.02, 0.02)
    );
  }
  if (arch === 'stocky_squat') {
    return smoothLathe(
      [
        [0.226, 0.0],
        [0.228, 0.1],
        [0.25, 0.24],
        [0.268, 0.365],
        [0.236, 0.435],
        [0.118, 0.472],
      ],
      sc(48, 20),
      sc(60, 24),
      0.65,
      makeTorsoSculpt(0.023, 0.009, 0.015, 0.015)
    );
  }
  if (arch === 'tall_gaunt') {
    return smoothLathe(
      [
        [0.15, 0.0],
        [0.146, 0.135],
        [0.168, 0.275],
        [0.19, 0.388],
        [0.16, 0.445],
        [0.074, 0.482],
      ],
      sc(48, 20),
      sc(56, 24),
      0.6,
      makeTorsoSculpt(0.015, 0.007, 0.014, 0.011)
    );
  }
  if (arch === 'sleek_tech' || arch === 'spyrer_predator') {
    return smoothLathe(
      [
        [0.178, 0.0],
        [0.174, 0.125],
        [0.206, 0.265],
        [0.234, 0.375],
        [0.21, 0.435],
        [0.088, 0.472],
      ],
      sc(48, 20),
      sc(60, 24),
      0.61,
      makeTorsoSculpt(0.025, 0.01, 0.016, 0.018)
    );
  }
  return smoothLathe(
    [
      [0.188, 0.0],
      [0.184, 0.115],
      [0.212, 0.255],
      [0.236, 0.368],
      [0.21, 0.435],
      [0.092, 0.472],
    ],
    sc(48, 20),
    sc(60, 24),
    0.62,
    makeTorsoSculpt(0.025, 0.011, 0.016, 0.018)
  );
}

function buildSculptedBootGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 1. True 3D contoured anatomical combat boot foot/vamp/toe-box lofted along Z (heel -> arch -> ball -> rounded toe)
  // Sole heel and forefoot rest strictly flush on y = 0.000!
  const zSegs = 22;
  const ringSegs = 20;
  const stride = ringSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const zStart = -0.094;
  const zEnd = 0.168;

  for (let iz = 0; iz <= zSegs; iz++) {
    const t = iz / zSegs; // 0 = rear heel cap, 0.34 = midfoot waist, 0.68 = ball of foot, 1.0 = rounded toe tip
    const z = THREE.MathUtils.lerp(zStart, zEnd, t);

    // Anatomical foot width profile: narrow heel -> pinched arch waist -> flared ball -> smooth rounded toe!
    const heelCap = t < 0.08 ? Math.sin((t / 0.08) * Math.PI * 0.5) : 1.0;
    const toeCap = t > 0.72 ? Math.cos(((t - 0.72) / 0.28) * Math.PI * 0.5) : 1.0;
    const archPinch = Math.exp(-Math.pow((t - 0.36) / 0.14, 2)) * 0.0085;
    const ballFlare = Math.exp(-Math.pow((t - 0.66) / 0.17, 2)) * 0.0115;
    const halfW = Math.max(0.003, (0.048 - archPinch + ballFlare) * Math.pow(heelCap, 0.52) * Math.pow(toeCap, 0.56));

    // Slight medial/lateral asymmetry (big toe side slightly fuller forward)
    const centerX = Math.sin(t * Math.PI) * 0.0035;

    // Contoured sole bottom Y: flat heel (y=0) -> arched midfoot cutout (y=0.015) -> flat forefoot (y=0) -> toe spring
    const archLift = Math.exp(-Math.pow((t - 0.38) / 0.095, 2)) * 0.0155;
    const toeSpring = t > 0.86 ? Math.pow((t - 0.86) / 0.14, 1.7) * 0.015 : 0;
    const heelBevel = t < 0.05 ? Math.pow((0.05 - t) / 0.05, 1.6) * 0.012 : 0;
    const botY = archLift + toeSpring + heelBevel;

    // Sculpted upper vamp height: tall heel counter -> smooth concave instep -> domed armored toe box!
    let topY: number;
    if (t < 0.34) {
      topY = THREE.MathUtils.lerp(0.088, 0.098, t / 0.34) * (0.68 + 0.32 * Math.pow(heelCap, 0.45));
    } else if (t < 0.68) {
      const u = (t - 0.34) / 0.34;
      topY = THREE.MathUtils.lerp(0.098, 0.059, Math.pow(u, 0.82));
    } else {
      const u = (t - 0.68) / 0.32;
      topY = THREE.MathUtils.lerp(0.059, botY + 0.009, Math.pow(u, 1.42));
    }
    const weltY = botY + Math.min(0.017, (topY - botY) * 0.38);

    for (let ir = 0; ir <= ringSegs; ir++) {
      const u = ir / ringSegs; // 0..1 around cross-section perimeter
      let x = 0;
      let y = 0;
      let ao = 0.96;

      if (u <= 0.22) {
        // Flat bottom tread sole (-X to +X)
        const f = u / 0.22; // 0..1
        const s = (f - 0.5) * 2; // -1..+1
        x = centerX + s * halfW * 0.92;
        y = botY;
        ao = 0.68;
      } else if (u <= 0.34) {
        // Right rubber/steel sole welt bevel rising outward slightly
        const f = (u - 0.22) / 0.12;
        const bulge = Math.sin(f * Math.PI) * 0.0045;
        x = centerX + halfW * (0.92 + f * 0.08) + bulge;
        y = THREE.MathUtils.lerp(botY, weltY, f);
        ao = 0.78 + f * 0.12;
      } else if (u <= 0.88) {
        // Smoothly domed upper quarter -> rounded vamp/instep -> opposite quarter (0..PI arch)
        const f = (u - 0.34) / 0.54;
        const ang = f * Math.PI; // 0 (+X side) -> PI/2 (top crest) -> PI (-X side)
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        // Sculpted narrower instep ridge near top, fuller rounded cheeks near welt
        const archWidth = Math.pow(Math.abs(cosA), 0.86) * Math.sign(cosA);
        const crownPinch = t > 0.25 && t < 0.72 ? 0.92 : 0.98;
        x = centerX + archWidth * halfW * (1.0 - sinA * (1 - crownPinch));
        y = weltY + Math.pow(sinA, 0.82) * Math.max(0.004, topY - weltY);
        const weltCrease = Math.exp(-Math.pow(sinA / 0.18, 2)) * 0.14;
        ao = THREE.MathUtils.clamp(0.90 + sinA * 0.12 - weltCrease, 0.7, 1.05);
      } else {
        // Left rubber/steel sole welt bevel descending back to flat sole
        const f = (u - 0.88) / 0.12;
        const bulge = Math.sin(f * Math.PI) * 0.0045;
        x = centerX - halfW * (1.0 - f * 0.08) - bulge;
        y = THREE.MathUtils.lerp(weltY, botY, f);
        ao = 0.90 - f * 0.12;
      }

      positions.push(x, y, z);
      uvs.push(u * 1.4, t * 1.8);
      colors.push(ao, ao, ao);
    }
  }

  for (let iz = 0; iz < zSegs; iz++) {
    for (let ir = 0; ir < ringSegs; ir++) {
      const a = iz * stride + ir;
      const b = a + 1;
      const c = (iz + 1) * stride + ir;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  // Close tiny front toe & rear heel end caps cleanly
  const capRing = (ringIdx: number, zCenter: number, yCenter: number, invert: boolean) => {
    const cIdx = positions.length / 3;
    positions.push(0, yCenter, zCenter);
    uvs.push(0.5, invert ? 0 : 1);
    colors.push(0.84, 0.84, 0.84);
    const base = ringIdx * stride;
    for (let ir = 0; ir < ringSegs; ir++) {
      if (invert) indices.push(cIdx, base + ir, base + ir + 1);
      else indices.push(cIdx, base + ir + 1, base + ir);
    }
  };
  capRing(0, zStart, 0.036, true);
  capRing(zSegs, zEnd, 0.022, false);

  const footGeo = new THREE.BufferGeometry();
  footGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  footGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  footGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  footGeo.setIndex(indices);
  footGeo.computeVertexNormals();
  // Verify outward normals on top vamp & flip if needed
  const topSampleIdx = Math.floor(zSegs * 0.6) * stride + Math.floor(ringSegs * 0.61);
  if (footGeo.attributes.normal.getY(topSampleIdx) < 0) {
    const idxArr = footGeo.index!.array as Uint16Array | Uint32Array;
    for (let i = 0; i < idxArr.length; i += 3) {
      const tmp = idxArr[i + 1];
      idxArr[i + 1] = idxArr[i + 2];
      idxArr[i + 2] = tmp;
    }
    footGeo.index!.needsUpdate = true;
    footGeo.computeVertexNormals();
  }
  parts.push(normalizeForMerge(footGeo, 1.0));

  // 2. Contoured ankle/shin boot shaft merging seamlessly down into the heel counter and instep vamp
  const shaftGeo = smoothLathe(
    [
      [0.056, 0.042],
      [0.052, 0.068],
      [0.049, 0.098],
      [0.055, 0.124],
      [0.053, 0.136],
    ],
    18,
    20,
    1.08,
    (_x, _y, _z, angle, _r, yNorm) => {
      const front = Math.max(0, Math.cos(angle));
      const back = Math.max(0, -Math.cos(angle));
      // Slight anterior tongue slope & Achilles tendon pinch at rear ankle
      const dz = front * (1 - yNorm) * 0.012 - back * Math.sin(yNorm * Math.PI) * 0.006;
      const ao = yNorm > 0.85 ? 0.92 : 0.96 - back * 0.08;
      return { dx: 0, dy: 0, dz, ao };
    }
  );
  shaftGeo.translate(0, 0, -0.014);
  parts.push(normalizeForMerge(shaftGeo, 1.0));

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  merged.computeVertexNormals();
  return merged;
}

function buildFittedCuirassGeo(): THREE.BufferGeometry {
  // Anatomically contoured gothic breastplate with pectoral facets, central sternum keel & rim groove
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.152);
  shape.quadraticCurveTo(0.098, -0.094, 0.135, -0.03);
  shape.quadraticCurveTo(0.174, 0.062, 0.162, 0.13);
  shape.lineTo(0.114, 0.16);
  shape.quadraticCurveTo(0.056, 0.116, 0, 0.116);
  shape.quadraticCurveTo(-0.056, 0.116, -0.114, 0.16);
  shape.lineTo(-0.162, 0.13);
  shape.quadraticCurveTo(-0.174, 0.062, -0.135, -0.03);
  shape.quadraticCurveTo(-0.098, -0.094, 0, -0.152);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.02,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.014,
    bevelSegments: 8,
    curveSegments: 28,
  });
  geo.translate(0, 0, -0.01);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);
    z -= x * x * 1.15;
    if (z > -0.002) {
      const keel = Math.max(0, 1 - Math.abs(x) / 0.055) * 0.018 * (1 - Math.abs(y) * 2.1);
      // Bilateral armored pectoral relief
      const pec =
        Math.exp(-Math.pow((Math.abs(x) - 0.072) / 0.048, 2)) *
        Math.exp(-Math.pow((y - 0.042) / 0.058, 2)) *
        0.013;
      z += Math.max(0, keel) + pec;
    }
    pos.setZ(i, z);
  }
  geo.computeVertexNormals();
  return bakeSurfaceAO(geo, (x, y, z) => {
    // Darken inner recessed underside & bottom armor seam
    const backAO = z < -0.008 ? 0.68 : 1.0;
    const edgeCrease = Math.abs(x) > 0.13 || y < -0.10 ? 0.84 : 1.0;
    const underPec = Math.exp(-Math.pow((y + 0.025) / 0.025, 2)) * 0.14;
    return backAO * edgeCrease * (1.0 - underPec);
  });
}

function buildFittedBackPlateGeo(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.136);
  shape.quadraticCurveTo(0.082, -0.095, 0.12, -0.06);
  shape.quadraticCurveTo(0.154, 0.02, 0.152, 0.094);
  shape.lineTo(0.094, 0.15);
  shape.quadraticCurveTo(0, 0.132, -0.094, 0.15);
  shape.lineTo(-0.152, 0.094);
  shape.quadraticCurveTo(-0.154, 0.02, -0.12, -0.06);
  shape.quadraticCurveTo(-0.082, -0.095, 0, -0.136);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 7,
    curveSegments: 24,
  });
  geo.translate(0, 0, -0.009);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);
    z += x * x * 1.04;
    // Recessed central spine channel on back plate
    if (z < 0.002) {
      z += Math.exp(-Math.pow(x / 0.028, 2)) * 0.01 * (1 - Math.abs(y) * 2.5);
    }
    pos.setZ(i, z);
  }
  geo.computeVertexNormals();
  return bakeSurfaceAO(geo, (x) => 1.0 - Math.exp(-Math.pow(x / 0.028, 2)) * 0.22);
}

/**
 * Doubly-curved anatomical dome pauldron with rolled bottom rim lip & inner cavity AO.
 * Oriented on +X (mirrored via negative X scale for left shoulder) just like the legacy pauldron.
 */
function buildSculptedPauldronGeo(): THREE.BufferGeometry {
  const segU = 22; // polar arc from top-inner crown to outer-lower skirt
  const segV = 24; // front-to-back wrap arc
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const layers = [0, 1]; // outer shell (0) and inner shell (1) for real solid armor thickness
  const ringVerts = (segU + 1) * (segV + 1);

  layers.forEach((layer) => {
    const isInner = layer === 1;
    const thick = isInner ? -0.016 : 0;

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU; // 0 = top inner edge, 1 = bottom outer hem
      const theta = -0.18 + u * 1.82; // wraps over top of deltoid and down outer bicep
      for (let iv = 0; iv <= segV; iv++) {
        const v = iv / segV; // 0 = back, 1 = front
        const phi = (v - 0.5) * Math.PI * 1.18;

        // Raised rolled rim lip along outer hem (u > 0.84) and front/back borders
        const rimWave =
          Math.exp(-Math.pow((u - 0.94) / 0.075, 2)) * 0.012 +
          Math.exp(-Math.pow((Math.abs(v - 0.5) - 0.46) / 0.06, 2)) * 0.008;
        // Subtle gothic medial crest ridge down middle of pauldron
        const ridge = Math.exp(-Math.pow((v - 0.5) / 0.12, 2)) * Math.sin(u * Math.PI) * 0.009;

        const rBase = 0.098 + Math.sin(u * Math.PI) * 0.016 + (isInner ? 0 : rimWave + ridge) + thick;
        const rZ = rBase * 0.86;

        const x = Math.sin(theta) * rBase * Math.cos(phi * 0.55) + 0.014;
        const y = Math.cos(theta) * rBase * 0.96 - 0.005;
        const z = Math.sin(phi) * rZ * (0.45 + 0.65 * Math.sin(u * Math.PI * 0.85));

        positions.push(x, y, z);
        uvs.push(v, 1 - u);

        // Bake deep shadow inside inner cavity & along rolled trim crease
        let ao = isInner ? 0.52 : 0.92 + Math.cos(theta) * 0.14;
        if (!isInner && u > 0.82 && u < 0.92) ao -= 0.18;
        const c = THREE.MathUtils.clamp(ao, 0.42, 1.06);
        colors.push(c, c, c);
      }
    }
  });

  // Outer surface triangles (outward normal = +X/+Y dome)
  for (let iu = 0; iu < segU; iu++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = iu * (segV + 1) + iv;
      const b = a + 1;
      const c = a + (segV + 1);
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  // Inner surface triangles (reversed winding facing inner cavity)
  for (let iu = 0; iu < segU; iu++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = ringVerts + iu * (segV + 1) + iv;
      const b = a + 1;
      const c = a + (segV + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  // Stitch perimeter borders so the pauldron is completely watertight
  const stitch = (o0: number, o1: number) => {
    const i0 = ringVerts + o0;
    const i1 = ringVerts + o1;
    indices.push(o0, o1, i0, o1, i1, i0);
  };
  for (let iv = 0; iv < segV; iv++) {
    stitch(iv + 1, iv); // top rim
    stitch(segU * (segV + 1) + iv, segU * (segV + 1) + iv + 1); // bottom rim
  }
  for (let iu = 0; iu < segU; iu++) {
    stitch(iu * (segV + 1), (iu + 1) * (segV + 1)); // back edge
    stitch((iu + 1) * (segV + 1) + segV, iu * (segV + 1) + segV); // front edge
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Bold Heroic 28mm 5-digit gripping hand/gauntlet: sculpted wrist cuff, broad knuckle-ridged palm,
 * strong opposable thumb, and 4 chunky articulated fingers curled cleanly around the weapon grip cavity!
 */
function buildSculptedHandGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 1. Sculpted wrist-glove cuff bridging seamlessly into the distal forearm
  const cuff = new THREE.CylinderGeometry(0.036, 0.039, 0.032, 12);
  cuff.scale(1.06, 1.0, 0.88);
  cuff.translate(0, 0.028, 0.002);
  bakeSurfaceAO(cuff, (_x, y) => (y > 0.034 ? 0.84 : 0.96));
  parts.push(normalizeForMerge(cuff, 0.96));

  // 2. Broad heroic anatomical palm & metacarpal backplate
  const palmShape = new THREE.Shape();
  palmShape.moveTo(-0.034, 0.034);
  palmShape.lineTo(0.036, 0.034);
  palmShape.quadraticCurveTo(0.048, 0.004, 0.042, -0.032);
  palmShape.lineTo(-0.038, -0.032);
  palmShape.quadraticCurveTo(-0.046, 0.004, -0.034, 0.034);
  palmShape.closePath();

  const palm = new THREE.ExtrudeGeometry(palmShape, {
    depth: 0.034,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 5,
    curveSegments: 14,
  });
  palm.translate(0, -0.002, -0.016);
  bakeSurfaceAO(palm, (_x, y, z) => (y < -0.016 ? 0.86 : z > 0.012 ? 0.88 : 1.02));
  parts.push(normalizeForMerge(palm, 1.0));

  // 3. Sculpted knuckle-boss ridge across distal dorsal palm
  const knuckleRidge = new THREE.CapsuleGeometry(0.013, 0.064, 5, 10);
  knuckleRidge.rotateZ(Math.PI / 2);
  knuckleRidge.translate(0.002, -0.034, -0.012);
  bakeSurfaceAO(knuckleRidge);
  parts.push(normalizeForMerge(knuckleRidge, 1.04));

  // 4. Four bold heroic curled fingers wrapping tightly around the weapon grip cavity (y ~ -0.038, z ~ +0.022)
  const fingerOffsets = [
    { x: -0.028, len: 0.056, r: 0.0108 }, // index
    { x: -0.009, len: 0.062, r: 0.0114 }, // middle
    { x: 0.010, len: 0.059, r: 0.0110 },  // ring
    { x: 0.028, len: 0.050, r: 0.0100 },  // pinky
  ];
  fingerOffsets.forEach((f, idx) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(f.x, -0.028, 0.004),
      new THREE.Vector3(f.x, -0.028 - f.len * 0.44, 0.036),
      new THREE.Vector3(f.x, -0.028 - f.len * 0.82, 0.030),
      new THREE.Vector3(f.x, -0.028 - f.len * 0.78, 0.004),
    ]);
    const fGeo = new THREE.TubeGeometry(curve, 12, f.r, 8, false);
    bakeSurfaceAO(fGeo, (_x, _y, z) => (z < 0.014 ? 0.72 : 0.98 - (idx % 2) * 0.04));
    parts.push(normalizeForMerge(fGeo, 1.0));
  });

  // 5. Strong opposable thumb wrapping across the top-inner side of the grip
  const thumbCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.036, 0.012, 0.008),
    new THREE.Vector3(-0.048, -0.012, 0.034),
    new THREE.Vector3(-0.022, -0.024, 0.048),
    new THREE.Vector3(0.002, -0.028, 0.044),
  ]);
  const thumbGeo = new THREE.TubeGeometry(thumbCurve, 12, 0.0122, 8, false);
  bakeSurfaceAO(thumbGeo);
  parts.push(normalizeForMerge(thumbGeo, 0.98));

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  merged.computeVertexNormals();
  return merged;
}

function buildSculptedKneeGeo(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.052);
  shape.quadraticCurveTo(0.046, 0.038, 0.045, 0.0);
  shape.quadraticCurveTo(0.043, -0.038, 0, -0.054);
  shape.quadraticCurveTo(-0.043, -0.038, -0.045, 0.0);
  shape.quadraticCurveTo(-0.046, 0.038, 0, 0.052);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.013,
    bevelSize: 0.01,
    bevelSegments: 8,
    curveSegments: 24,
  });
  geo.translate(0, 0, -0.007);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const ridge = Math.max(0, 1 - Math.abs(x) / 0.024) * 0.007;
    pos.setZ(i, z - x * x * 2.3 + (z > 0 ? ridge : 0));
  }
  geo.computeVertexNormals();
  return bakeSurfaceAO(geo);
}

function buildCurvedGuardGeo(
  width: number,
  height: number,
  curveFactor: number
): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(0, hh);
  shape.quadraticCurveTo(hw, hh * 0.86, hw * 0.96, 0);
  shape.quadraticCurveTo(hw * 0.82, -hh * 0.82, 0, -hh);
  shape.quadraticCurveTo(-hw * 0.82, -hh * 0.82, -hw * 0.96, 0);
  shape.quadraticCurveTo(-hw, hh * 0.86, 0, hh);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.009,
    bevelSize: 0.008,
    bevelSegments: 6,
    curveSegments: 20,
  });
  geo.translate(0, 0, -0.006);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const ridge = Math.max(0, 1 - Math.abs(x) / (hw * 0.35)) * 0.006;
    pos.setZ(i, z - x * x * curveFactor + (z > 0 ? ridge : 0));
  }
  geo.computeVertexNormals();
  return bakeSurfaceAO(geo);
}

/**
 * Curved hexagonal beveled armor hip tasset plate (replaces blocky BoxGeometry hip armor).
 */
function buildSculptedTassetGeo(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.056, 0.072);
  shape.lineTo(0.056, 0.072);
  shape.lineTo(0.068, -0.015);
  shape.lineTo(0.042, -0.074);
  shape.lineTo(-0.042, -0.074);
  shape.lineTo(-0.068, -0.015);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 5,
  });
  geo.translate(0, 0, -0.007);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setZ(i, z - x * x * 1.9);
  }
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return bakeSurfaceAO(geo, (_x, y) => (y < -0.05 ? 0.84 : 1.0));
}

/**
 * Organic draped multi-fold cloak/cape with an integrated wrap-over shoulder yoke connecting
 * cleanly to front chest clasps, deep sinusoidal drapery folds, stitched perimeter thickness,
 * and baked cloth flow weight in uv.y (1.0 pinned at shoulder yoke -> 0.0 at free bottom hem).
 */
function buildDrapedCapeGeo(segScale = 1.0): THREE.BufferGeometry {
  const segW = Math.max(14, Math.round(30 * segScale));
  const segH = Math.max(12, Math.round(24 * segScale));
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const layerVerts = (segW + 1) * (segH + 1);

  [0, 1].forEach((layer) => {
    const isInner = layer === 1;
    const thick = isInner ? 0.014 : 0;

    for (let ih = 0; ih <= segH; ih++) {
      // First 20% of rows curve over the shoulders toward front chest clasps; remaining 80% drape down the back
      const tRaw = ih / segH;
      const isYoke = tRaw < 0.2;
      const yokeT = isYoke ? tRaw / 0.2 : 1.0; // 0 = front clasps, 1 = rear shoulder crest
      const v = isYoke ? 0.0 : (tRaw - 0.2) / 0.8; // 0 = rear shoulder crest, 1 = bottom hem

      const widthAtV = isYoke
        ? 0.215 + yokeT * 0.045
        : 0.26 + v * 0.265;

      const hemScallop = v > 0.78 ? Math.sin(v * Math.PI) * 0.012 : 0;

      for (let iw = 0; iw <= segW; iw++) {
        const u = iw / segW; // 0 = left, 1 = right
        const uCentered = (u - 0.5) * 2; // -1..1

        let x: number;
        let yMod: number;
        let z: number;
        let fold = 0;

        if (isYoke) {
          // Arch smoothly from front chest clasps (+Z) up over trapezius/shoulders and down to rear shoulder crest (-Z)
          const collarOpening = Math.exp(-Math.pow(uCentered / 0.44, 2)) * (1.0 - yokeT);
          const wrapAngle = uCentered * (0.86 - yokeT * 0.12);
          x = Math.sin(wrapAngle) * widthAtV * 1.04;
          // Hug shoulders snugly without floating up like a stiff collar
          const shoulderArchY = Math.sin(yokeT * Math.PI) * 0.042 - (1 - yokeT) * 0.026;
          yMod = shoulderArchY - collarOpening * 0.022 - (isInner ? thick * 0.75 : 0);
          // Sweep from front collarbone (+0.16) cleanly over shoulders to upper back (-0.03)
          const zSweep = THREE.MathUtils.lerp(0.16, -0.032, yokeT) - collarOpening * 0.068;
          const zWrap = -(1 - Math.cos(wrapAngle)) * widthAtV * 0.24;
          z = zSweep + zWrap + (isInner ? thick * 0.45 : 0);
          fold = Math.sin(uCentered * Math.PI * 3.5) * 0.006 * yokeT;
          z -= fold;
        } else {
          // Gravity-true vertical cloak drape hugging the back with tailored pleats and subtle heel clearance
          const wrapAngle = uCentered * (0.76 - v * 0.22);
          const foldPrimary = Math.sin(uCentered * Math.PI * 3.5) * 0.024 * (0.25 + 0.75 * v);
          const foldSecondary = Math.sin(uCentered * Math.PI * 7.5 + 0.65) * 0.009 * v;
          fold = foldPrimary + foldSecondary;

          x = Math.sin(wrapAngle) * (0.24 + v * 0.145) * 1.12;
          const zWrap = -(1 - Math.cos(wrapAngle)) * (0.24 + v * 0.12) * 0.28;
          // Hang nearly straight down under gravity (only -0.105 total heel clearance instead of jutting -0.46 back!)
          const gravityDropZ = -0.032 - v * 0.058 - v * v * 0.026;
          z = zWrap + gravityDropZ - fold + thick;
          const y = -v * 0.72;
          yMod = y - hemScallop - Math.abs(Math.sin(u * Math.PI * 5)) * 0.018 * Math.pow(v, 2.6);
        }

        positions.push(x, yMod, z);
        // Baked flow weight: uv.y = 1.0 on pinned shoulder yoke -> 0.0 at free lower hem
        uvs.push(u, 1 - v);

        const valleyAO = THREE.MathUtils.clamp(0.89 + fold * 5.6, 0.54, 1.06);
        const c = THREE.MathUtils.clamp(
          (isInner ? 0.62 : valleyAO) * (1.02 - v * 0.14),
          0.42,
          1.06
        );
        colors.push(c, c, c);
      }
    }
  });

  for (let ih = 0; ih < segH; ih++) {
    for (let iw = 0; iw < segW; iw++) {
      const a = ih * (segW + 1) + iw;
      const b = a + 1;
      const c = a + (segW + 1);
      const d = c + 1;
      // Outer back/top face
      indices.push(a, b, c, b, d, c);
      // Inner lining face
      const ia = layerVerts + a;
      const ib = layerVerts + b;
      const ic = layerVerts + c;
      const id = layerVerts + d;
      indices.push(ia, ic, ib, ib, ic, id);
    }
  }
  // Stitch hem & side borders so the cape reads with solid tailored cloth thickness from every angle
  const stitch = (o0: number, o1: number) => {
    const i0 = layerVerts + o0;
    const i1 = layerVerts + o1;
    indices.push(o0, o1, i0, o1, i1, i0);
  };
  for (let iw = 0; iw < segW; iw++) {
    stitch(segH * (segW + 1) + iw + 1, segH * (segW + 1) + iw); // bottom hem
    stitch(iw, iw + 1); // front collar edge
  }
  for (let ih = 0; ih < segH; ih++) {
    stitch((ih + 1) * (segW + 1), ih * (segW + 1)); // left border
    stitch(ih * (segW + 1) + segW, (ih + 1) * (segW + 1) + segW); // right border
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Double-sided thickened split-tail trench coat / longcoat skirt (Delaque & Ash Waste Nomads).
 * Features a real darker inner lining, open front stride gap, rear tactical vent slit so tails part naturally,
 * deep pleated folds, and unified cloth flow weight in uv.y (1.0 pinned at belt -> 0.0 free hem).
 */
function buildSplitCoatSkirtGeo(segScale = 1.0): THREE.BufferGeometry {
  const segHalfW = Math.max(9, Math.round(16 * segScale));
  const segH = Math.max(9, Math.round(16 * segScale));
  const parts: THREE.BufferGeometry[] = [];

  // Build left (-1) and right (+1) split coat panels with front stride opening & rear vent slit!
  ([-1, 1] as const).forEach((side) => {
    const positions: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const layerVerts = (segHalfW + 1) * (segH + 1);

    [0, 1].forEach((layer) => {
      const isInner = layer === 1;
      const rThick = isInner ? -0.014 : 0.0;

      for (let ih = 0; ih <= segH; ih++) {
        const v = ih / segH; // 0 = waist belt, 1 = bottom hem
        const y = 0.27 - v * 0.56;
        // Tailored narrow Delaque/Nomad trenchcoat hanging sleekly along the legs (flares dynamically on movement)
        const frontOpen = 0.48 + v * 0.2;
        const rearVent = Math.max(0, (v - 0.32) / 0.68) * 0.14 + 0.02;
        const angStart = frontOpen;
        const angEnd = Math.PI - rearVent;

        const baseR = 0.172 + v * 0.092 + v * v * 0.014 + rThick;

        for (let iw = 0; iw <= segHalfW; iw++) {
          const u = iw / segHalfW; // 0 = front lapel edge, 1 = rear vent edge
          const angMag = THREE.MathUtils.lerp(angStart, angEnd, u);
          const angle = side * angMag;

          // Crisp tailored trenchcoat vertical pleats
          const fold =
            (Math.sin(angMag * 8.5) * 0.012 + Math.sin(angMag * 15.5 + 0.6) * 0.005) *
            (0.18 + 0.82 * v * v);
          const r = baseR + fold;
          let x = Math.sin(angle) * r;
          let z = Math.cos(angle) * r;

          // Subtle gravity-weighted heel clearance at rear (no stiff bell-skirt stick-out at rest)
          const rearBias = Math.max(0, -Math.cos(angle));
          z -= rearBias * v * v * 0.048;
          x += Math.sin(angle) * v * 0.012;
          const hemDrop = Math.sin(u * Math.PI * 0.85) * 0.022 * v * v;

          positions.push(x, y - hemDrop, z);
          uvs.push(u, 1 - v);

          const foldAO = THREE.MathUtils.clamp(0.89 + fold * 16.0 - v * 0.1, 0.5, 1.06);
          const c = THREE.MathUtils.clamp(isInner ? 0.56 : foldAO, 0.42, 1.06);
          colors.push(c, c, c);
        }
      }
    });

    for (let ih = 0; ih < segH; ih++) {
      for (let iw = 0; iw < segHalfW; iw++) {
        const a = ih * (segHalfW + 1) + iw;
        const b = a + 1;
        const c = a + (segHalfW + 1);
        const d = c + 1;
        const ia = layerVerts + a;
        const ib = layerVerts + b;
        const ic = layerVerts + c;
        const id = layerVerts + d;
        if (side > 0) {
          indices.push(a, c, b, b, c, d);
          indices.push(ia, ib, ic, ib, id, ic);
        } else {
          indices.push(a, b, c, b, d, c);
          indices.push(ia, ic, ib, ib, ic, id);
        }
      }
    }

    // Stitch bottom hem & front/rear slit edges so coat has real thickness
    const stitch = (o0: number, o1: number) => {
      const i0 = layerVerts + o0;
      const i1 = layerVerts + o1;
      if (side > 0) {
        indices.push(o0, o1, i0, o1, i1, i0);
      } else {
        indices.push(o0, i0, o1, o1, i0, i1);
      }
    };
    for (let iw = 0; iw < segHalfW; iw++) {
      stitch(segH * (segHalfW + 1) + iw, segH * (segHalfW + 1) + iw + 1);
    }
    for (let ih = 0; ih < segH; ih++) {
      stitch(ih * (segHalfW + 1), (ih + 1) * (segHalfW + 1));
      stitch((ih + 1) * (segHalfW + 1) + segHalfW, ih * (segHalfW + 1) + segHalfW);
    }

    const panelGeo = new THREE.BufferGeometry();
    panelGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    panelGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    panelGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    panelGeo.setIndex(indices);
    panelGeo.computeVertexNormals();
    parts.push(normalizeForMerge(panelGeo, 1.0));
    panelGeo.dispose();
  });

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  merged.computeVertexNormals();
  return merged;
}

/**
 * Organic curved tattered cloth strip for Cawdor ragged robes, shawl fringes & shredded banners.
 * Replaces plank-like BoxGeometry strips with creased, double-sided frayed fabric panels.
 * Pinned at top (y = 0, uv.y = 1.0) -> frayed pointed tip at bottom (y = -1.0, uv.y = 0.0).
 */
function buildTatteredClothStripGeo(segScale = 1.0): THREE.BufferGeometry {
  const segW = Math.max(4, Math.round(6 * segScale));
  const segH = Math.max(7, Math.round(12 * segScale));
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const layerVerts = (segW + 1) * (segH + 1);

  [0, 1].forEach((layer) => {
    const isBack = layer === 1;
    const thickZ = isBack ? -0.011 : 0.0;
    for (let ih = 0; ih <= segH; ih++) {
      const v = ih / segH; // 0 = waist/shawl seam, 1 = frayed bottom tatter tip
      // Slight organic widening mid-strip then jagged taper into a frayed swallowtail/point
      const widthEnv = v < 0.72 ? 0.5 + 0.09 * Math.sin(v * Math.PI) : 0.55 * (1 - ((v - 0.72) / 0.28) * 0.78);
      for (let iw = 0; iw <= segW; iw++) {
        const u = iw / segW;
        const uc = (u - 0.5) * 2; // -1..1
        const x = uc * widthEnv + Math.sin(v * Math.PI * 1.4) * 0.06 * v;
        // Asymmetric jagged fray drop at bottom
        const frayDrop = Math.sin(u * Math.PI * 2.5 + 0.4) * 0.08 * v * v;
        const y = -v - frayDrop;
        // Heavy hanging vertical crease with minimal idle outward curl
        const crease = Math.sin(uc * Math.PI * 1.6) * 0.022 * (0.2 + 0.8 * v);
        const curl = v * v * 0.032 + Math.sin(v * Math.PI * 2.0) * 0.014 * v;
        const z = curl + crease + thickZ;

        positions.push(x, y, z);
        uvs.push(u, 1 - v);
        const shade = THREE.MathUtils.clamp((isBack ? 0.62 : 0.92) + crease * 5.0 - v * 0.14, 0.45, 1.06);
        colors.push(shade, shade, shade);
      }
    }
  });

  for (let ih = 0; ih < segH; ih++) {
    for (let iw = 0; iw < segW; iw++) {
      const a = ih * (segW + 1) + iw;
      const b = a + 1;
      const c = a + (segW + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
      const ia = layerVerts + a;
      const ib = layerVerts + b;
      const ic = layerVerts + c;
      const id = layerVerts + d;
      indices.push(ia, ib, ic, ib, id, ic);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Flowing pleated cloth tabard with curved belt wrap, outward stride clearance, vertical folds & baked AO.
 */
function buildSculptedTabardGeo(segScale = 1.0): THREE.BufferGeometry {
  const segW = Math.max(10, Math.round(16 * segScale));
  const segH = Math.max(9, Math.round(14 * segScale));
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const layerVerts = (segW + 1) * (segH + 1);

  [0, 1].forEach((layer) => {
    const isBack = layer === 1;
    const thickZ = isBack ? -0.011 : 0;
    for (let ih = 0; ih <= segH; ih++) {
      const v = ih / segH;
      const halfW = 0.068 + v * 0.024;
      for (let iw = 0; iw <= segW; iw++) {
        const u = iw / segW;
        const uc = (u - 0.5) * 2;
        const x = uc * halfW;
        // Subtle pointed banner tip at center bottom, trimmed to clear forward-striding knees
        const tipDrop = (1 - Math.abs(uc)) * 0.038 * Math.pow(v, 2);
        const y = -v * 0.29 - tipDrop;
        const fold = Math.sin(uc * Math.PI * 2.5) * 0.009 * (0.2 + 0.8 * v);
        const curveWrap = -uc * uc * 0.01;
        // Gravity-true vertical drape at rest (swings outward dynamically on stride via pivot!)
        const z = curveWrap + fold + v * 0.022 + v * v * 0.012 + thickZ;

        positions.push(x, y, z);
        uvs.push(u, 1 - v);
        const ao = isBack ? 0.66 : THREE.MathUtils.clamp(0.92 + fold * 9.0 - v * 0.08, 0.56, 1.06);
        colors.push(ao, ao, ao);
      }
    }
  });

  for (let ih = 0; ih < segH; ih++) {
    for (let iw = 0; iw < segW; iw++) {
      const a = ih * (segW + 1) + iw;
      const b = a + 1;
      const c = a + (segW + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
      const ia = layerVerts + a;
      const ib = layerVerts + b;
      const ic = layerVerts + c;
      const id = layerVerts + d;
      indices.push(ia, ib, ic, ib, id, ic);
    }
  }
  // Stitch perimeter edges cleanly for crisp silhouette thickness
  const stitch = (o0: number, o1: number) => {
    const i0 = layerVerts + o0;
    const i1 = layerVerts + o1;
    indices.push(o0, i0, o1, o1, i0, i1);
  };
  for (let iw = 0; iw < segW; iw++) {
    stitch(segH * (segW + 1) + iw, segH * (segW + 1) + iw + 1);
  }
  for (let ih = 0; ih < segH; ih++) {
    stitch((ih + 1) * (segW + 1), ih * (segW + 1));
    stitch(ih * (segW + 1) + segW, (ih + 1) * (segW + 1) + segW);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Continuous draped organic cloth hood (Nomads, Delaque, Cawdor, hooded Corpse Grinder).
 * Features overhanging brow fold, thick draped cowl opening, drooping rear tail, and deep shadowed cavity AO!
 */
function buildSculptedHoodGeo(): THREE.BufferGeometry {
  const segU = 28; // front cowl opening -> back drooping point
  const segV = 32; // radial ring around face/head
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  // Build thickened outer + recessed dark inner lining
  const layerVerts = (segU + 1) * (segV + 1);
  [0, 1].forEach((layer) => {
    const isInner = layer === 1;
    const thick = isInner ? -0.015 : 0;

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU; // 0 = front overhanging rim, 1 = rear drooping tail tip
      // Spine curve from front overhanging brow to drooping tail behind skull
      const spineZ = 0.132 - u * 0.34;
      const spineY =
        0.025 +
        Math.sin(u * Math.PI * 0.88) * 0.085 -
        Math.pow(Math.max(0, u - 0.58) / 0.42, 1.6) * 0.09;

      // Cross-section radius swells smoothly over skull then tapers to pointed drooping tail
      const baseR =
        u < 0.12
          ? 0.138 + Math.sin((u / 0.12) * Math.PI) * 0.012 // rolled cowl lip
          : Math.max(0.008, 0.148 * Math.pow(Math.cos(((u - 0.12) / 0.88) * Math.PI * 0.48), 0.82));

      for (let iv = 0; iv <= segV; iv++) {
        const v = iv / segV;
        const theta = v * Math.PI * 2; // 0 = top crown, PI/2 = right, PI = chin/neck

        // Fabric drape folds running lengthwise back from cowl rim
        const folds =
          (Math.sin(theta * 5 + u * 2.2) * 0.007 + Math.sin(theta * 9 - u * 3.1) * 0.0035) *
          Math.sin(u * Math.PI);
        const r = Math.max(0.004, baseR + folds + thick);

        const x = Math.sin(theta) * r * 0.96;
        // Slightly taller brow peak at top, tucked under chin at bottom
        const topPeak = Math.max(0, Math.cos(theta)) * 0.026 * (1 - u * 0.4);
        const chinCut = Math.max(0, -Math.cos(theta)) * (1 - u) * 0.045;
        const y = spineY + Math.cos(theta) * r * 1.04 + topPeak;
        const z = spineZ - chinCut - Math.abs(Math.sin(theta)) * (1 - u) * 0.024;

        positions.push(x, y, z);
        uvs.push(v, u);

        // Deep dark shadow inside cowl cavity and in fabric fold troughs
        let ao = isInner ? 0.44 : 0.92 + folds * 18.0;
        if (!isInner && u < 0.18) ao -= (0.18 - u) * 0.65;
        const c = THREE.MathUtils.clamp(ao, 0.4, 1.06);
        colors.push(c, c, c);
      }
    }
  });

  for (let iu = 0; iu < segU; iu++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = iu * (segV + 1) + iv;
      const b = a + 1;
      const c = a + (segV + 1);
      const d = c + 1;
      // Outer hood surface (outward radial normal)
      indices.push(a, b, c, b, d, c);
      // Inner hood cavity lining (inward radial normal)
      const ia = layerVerts + a;
      const ib = layerVerts + b;
      const ic = layerVerts + c;
      const id = layerVerts + d;
      indices.push(ia, ic, ib, ib, ic, id);
    }
  }
  // Stitch front rolled cowl rim cleanly (facing +Z outward)
  for (let iv = 0; iv < segV; iv++) {
    const o0 = iv;
    const o1 = iv + 1;
    const i0 = layerVerts + iv;
    const i1 = layerVerts + iv + 1;
    indices.push(o0, i0, o1, o1, i0, i1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Contoured sci-fi/riot tactical helmet shell (Enforcers, Van Saar, Carapace, Goliath Welder).
 * Replaces stacked BoxGeometry/SphereGeometry bricks with a continuous sculpted armored helm!
 */
function buildSculptedTacticalHelmGeo(): THREE.BufferGeometry {
  return smoothLathe(
    [
      [0.088, -0.095], // neck seal bottom
      [0.114, -0.072], // armored jaw line
      [0.124, -0.025], // cheek plates
      [0.128, 0.028],  // visor level
      [0.134, 0.068],  // brow overhang
      [0.126, 0.112],  // upper dome
      [0.095, 0.144],  // crown shoulder
      [0.048, 0.16],   // apex
      [0.004, 0.166],  // crown center
    ],
    44,
    56,
    1.12,
    (x, y, _z, angle, _r, _yNorm) => {
      const front = Math.max(0, Math.cos(angle));
      const side = Math.abs(Math.sin(angle));
      let dx = 0;
      let dz = 0;
      let ao = 1.0;

      // Aggressive angled brow visor hood overhang
      if (front > 0.15 && y > 0.046 && y < 0.094) {
        const browEnv = Math.exp(-Math.pow((y - 0.068) / 0.017, 2));
        dz += front * browEnv * 0.024;
      }
      // Deep recessed panoramic visor channel (baked dark AO inside socket!)
      if (front > 0.2 && y > 0.002 && y < 0.052) {
        const visEnv = Math.exp(-Math.pow((y - 0.026) / 0.016, 2)) * Math.exp(-Math.pow(angle / 0.82, 2));
        dz -= visEnv * 0.018;
        ao -= visEnv * 0.34;
      }
      // Contoured armored cheek guards & angular respirator mandible
      if (front > 0.15 && y < -0.005 && y > -0.09) {
        const jawEnv = Math.exp(-Math.pow((y + 0.048) / 0.032, 2));
        const snout = Math.exp(-Math.pow(angle / 0.38, 2));
        dz += front * jawEnv * (0.012 + snout * 0.014);
        const ventGroove = Math.exp(-Math.pow((y + 0.052) / 0.007, 2)) * snout;
        dz -= ventGroove * 0.008;
        ao -= ventGroove * 0.28;
      }
      // Sleek dorsal mohawk crest ridge running front-to-back across crown
      if (y > 0.075) {
        const crestEnv = Math.exp(-Math.pow(x / 0.02, 2)) * Math.max(0, (y - 0.075) / 0.09);
        dz += 0;
        const lift = crestEnv * 0.014;
        return { dx, dy: lift, dz, ao };
      }
      // Recessed ear-comms pods on sides
      if (side > 0.85 && Math.abs(y - 0.012) < 0.036) {
        const pod = Math.exp(-Math.pow((y - 0.012) / 0.024, 2));
        dx += Math.sign(x || 1) * pod * 0.01;
        ao -= pod * 0.12;
      }
      return { dx, dy: 0, dz, ao };
    }
  );
}

/**
 * Curved wrap-around panoramic visor lens conforming smoothly to curved helmets/faces.
 */
function buildSculptedVisorGeo(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(
    0.122,
    0.118,
    0.044,
    28,
    4,
    false,
    -Math.PI * 0.34,
    Math.PI * 0.68
  );
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Taper subtly at outer temples and angle brow sweep slightly downward toward nose bridge
    const angle = Math.atan2(x, z);
    const dip = Math.cos(angle * 2) * 0.004;
    const zScale = 1.08;
    pos.setXYZ(i, x, y - dip * (y < 0 ? 1.4 : 0.6), z * zScale);
  }
  geo.computeVertexNormals();
  return bakeSurfaceAO(geo);
}

/**
 * Contoured anatomical bone-and-iron butcher cult mask for Corpse Grinders.
 * Sculpted brow ridge, deep sunken orbital hollows, skull zygomatic cheekbones, and nasal cavity!
 */
function buildSculptedMaskSkullGeo(): THREE.BufferGeometry {
  const segU = 24;
  const segV = 22;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 = bottom jaw, 1 = top brow crown
    const y = -0.105 + v * 0.225;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU; // 0 = left temple, 1 = right temple
      const angle = (u - 0.5) * Math.PI * 1.16;

      // Taper jaw narrower than cheekbones/brow for unmistakable skull silhouette
      const jawTaper = 0.78 + 0.28 * Math.sin(v * Math.PI * 0.85);
      let r = 0.126 * jawTaper;
      let ao = 0.96;

      // Heavy overhanging furrowed bone brow ridge
      const brow = Math.exp(-Math.pow((v - 0.78) / 0.1, 2)) * Math.exp(-Math.pow(angle / 0.9, 2));
      r += brow * 0.022;

      // Deep menacing orbital eye sockets
      const eyeL = Math.exp(-Math.pow((v - 0.61) / 0.09, 2)) * Math.exp(-Math.pow((angle - 0.34) / 0.2, 2));
      const eyeR = Math.exp(-Math.pow((v - 0.61) / 0.09, 2)) * Math.exp(-Math.pow((angle + 0.34) / 0.2, 2));
      r -= (eyeL + eyeR) * 0.024;
      ao -= (eyeL + eyeR) * 0.45;

      // Flared zygomatic skull cheekbones
      const cheek =
        Math.exp(-Math.pow((v - 0.45) / 0.11, 2)) *
        (Math.exp(-Math.pow((angle - 0.58) / 0.22, 2)) +
          Math.exp(-Math.pow((angle + 0.58) / 0.22, 2)));
      r += cheek * 0.018;

      // Skull nasal bridge & dark piriform nose cavity
      const noseHole =
        Math.exp(-Math.pow((v - 0.42) / 0.075, 2)) * Math.exp(-Math.pow(angle / 0.13, 2));
      r -= noseHole * 0.018;
      ao -= noseHole * 0.42;

      // Hollowed cheeks below zygomatic arch & ribbed iron-jaw ridge
      const hollow =
        Math.exp(-Math.pow((v - 0.24) / 0.12, 2)) *
        (Math.exp(-Math.pow((angle - 0.45) / 0.2, 2)) +
          Math.exp(-Math.pow((angle + 0.45) / 0.2, 2)));
      r -= hollow * 0.012;
      ao -= hollow * 0.22;

      const x = Math.sin(angle) * r * 0.96;
      const z = Math.cos(angle) * r * 1.12 + 0.01;
      positions.push(x, y, z);
      uvs.push(u, v);
      const c = THREE.MathUtils.clamp(ao, 0.38, 1.06);
      colors.push(c, c, c);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = a + (segU + 1);
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Contoured angular rebreather / chem-respirator mask hugging the lower jaw & cheeks.
 */
function buildSculptedRespiratorGeo(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.036);
  shape.lineTo(0.052, 0.022);
  shape.lineTo(0.064, -0.014);
  shape.lineTo(0.036, -0.042);
  shape.lineTo(-0.036, -0.042);
  shape.lineTo(-0.064, -0.014);
  shape.lineTo(-0.052, 0.022);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.01,
    bevelSegments: 6,
  });
  geo.translate(0, 0, -0.018);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);
    // Curve cheeks back around jawline while projecting nose/mouth snout forward
    z -= x * x * 4.2;
    if (z > 0) {
      z += Math.max(0, 1 - Math.abs(x) / 0.042) * 0.014 * (1 - Math.abs(y) * 8);
    }
    pos.setZ(i, z);
  }
  geo.computeVertexNormals();
  return bakeSurfaceAO(geo, (_x, y) => (y < -0.02 ? 0.74 : 1.0));
}

function buildBeltBuckleGeo(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.044, -0.032);
  shape.lineTo(0.044, -0.032);
  shape.lineTo(0.054, 0);
  shape.lineTo(0.044, 0.032);
  shape.lineTo(-0.044, 0.032);
  shape.lineTo(-0.054, 0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.009,
    bevelSize: 0.008,
    bevelSegments: 6,
  });
  geo.translate(0, 0, -0.009);
  geo.computeVertexNormals();
  return bakeSurfaceAO(geo);
}

function buildBeveledAccessoryBox(
  w: number,
  h: number,
  d: number,
  bevel = 0.012
): THREE.BufferGeometry {
  const hw = Math.max(0.004, w * 0.5 - bevel);
  const hh = Math.max(0.004, h * 0.5 - bevel);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.006, d - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 5,
  });
  geo.center();
  geo.computeVertexNormals();
  return bakeSurfaceAO(geo);
}

/**
 * Builds one of 4 House-matched anatomical cranium sculpts with integrated nose bridge,
 * nostril wings, deep eye orbitals, cheekbones, jaw contour, and seamless front-centered UVs
 * (phiStart = PI places seam cleanly at back of skull so u = 0.5 is dead-center front face).
 */
function buildSculptedCraniumGeo(
  arch: CraniumArchetype,
  segScale: number
): THREE.BufferGeometry {
  const sc = (n: number, min = 22) => Math.max(min, Math.round(n * segScale));

  // Archetype-specific profile curves [radius, y]
  const profilePts: Array<[number, number]> =
    arch === 'sharp_feminine'
      ? [
          [0.004, -0.106],
          [0.034, -0.096],
          [0.052, -0.08],
          [0.074, -0.044],
          [0.088, -0.008],
          [0.098, 0.026],
          [0.105, 0.068],
          [0.099, 0.102],
          [0.079, 0.128],
          [0.044, 0.144],
          [0.004, 0.15],
        ]
      : arch === 'heavy_jaw'
      ? [
          [0.004, -0.112],
          [0.056, -0.102],
          [0.08, -0.082],
          [0.098, -0.044],
          [0.106, -0.006],
          [0.111, 0.028],
          [0.116, 0.068],
          [0.108, 0.102],
          [0.085, 0.128],
          [0.048, 0.144],
          [0.004, 0.151],
        ]
      : arch === 'gaunt_angular'
      ? [
          [0.004, -0.114],
          [0.036, -0.103],
          [0.052, -0.084],
          [0.072, -0.044],
          [0.088, -0.004],
          [0.099, 0.03],
          [0.11, 0.074],
          [0.105, 0.11],
          [0.084, 0.136],
          [0.046, 0.152],
          [0.004, 0.158],
        ]
      : [
          [0.004, -0.109],
          [0.044, -0.099],
          [0.064, -0.083],
          [0.086, -0.045],
          [0.097, -0.008],
          [0.105, 0.026],
          [0.111, 0.068],
          [0.104, 0.102],
          [0.082, 0.129],
          [0.046, 0.146],
          [0.004, 0.152],
        ];

  const browStrength =
    arch === 'heavy_jaw' ? 0.022 : arch === 'gaunt_angular' ? 0.017 : arch === 'sharp_feminine' ? 0.011 : 0.016;
  const jawFlare =
    arch === 'heavy_jaw' ? 0.014 : arch === 'sharp_feminine' ? -0.007 : arch === 'gaunt_angular' ? -0.006 : 0.003;
  const cheekHollowAmt =
    arch === 'gaunt_angular' ? 0.011 : arch === 'sharp_feminine' ? 0.007 : arch === 'heavy_jaw' ? 0.003 : 0.006;
  const noseLen = arch === 'sharp_feminine' ? 0.022 : arch === 'heavy_jaw' ? 0.025 : 0.024;
  const scaleZ = arch === 'gaunt_angular' ? 1.18 : arch === 'heavy_jaw' ? 1.12 : 1.14;

  const geo = smoothLathe(
    profilePts,
    sc(60, 26),
    sc(72, 32),
    scaleZ,
    (x, y, _z, angle, _r, _yNorm) => {
      const front = Math.max(0, Math.cos(angle));
      const back = Math.max(0, -Math.cos(angle));
      let dz = 0;
      let dx = 0;
      let ao = 1.0;

      if (front > 0.08) {
        // Sculpted brow ridge & glabella
        const brow =
          Math.exp(-Math.pow((y - 0.047) / 0.015, 2)) * Math.exp(-Math.pow(angle / 0.72, 2));
        dz += brow * browStrength;

        // Deep orbital eye sockets with baked miniature-paint wash
        const eyeL =
          Math.exp(-Math.pow((y - 0.022) / 0.015, 2)) * Math.exp(-Math.pow((angle - 0.36) / 0.17, 2));
        const eyeR =
          Math.exp(-Math.pow((y - 0.022) / 0.015, 2)) * Math.exp(-Math.pow((angle + 0.36) / 0.17, 2));
        dz -= (eyeL + eyeR) * 0.016;
        ao -= (eyeL + eyeR) * 0.34;

        // Integrated sculpted nasal bridge, tip & nostril wings (no separate blobby primitive spheres!)
        const noseBridge =
          Math.exp(-Math.pow((y - 0.006) / 0.022, 2)) * Math.exp(-Math.pow(angle / 0.115, 2));
        const noseTip =
          Math.exp(-Math.pow((y + 0.01) / 0.011, 2)) * Math.exp(-Math.pow(angle / 0.125, 2));
        const nostrilL =
          Math.exp(-Math.pow((y + 0.014) / 0.0075, 2)) * Math.exp(-Math.pow((angle - 0.115) / 0.06, 2));
        const nostrilR =
          Math.exp(-Math.pow((y + 0.014) / 0.0075, 2)) * Math.exp(-Math.pow((angle + 0.115) / 0.06, 2));
        const underNose =
          Math.exp(-Math.pow((y + 0.023) / 0.008, 2)) * Math.exp(-Math.pow(angle / 0.17, 2));
        dz += noseBridge * noseLen + noseTip * 0.015 + (nostrilL + nostrilR) * 0.009;
        dx += Math.sign(x || 1) * (nostrilL + nostrilR) * 0.0055;
        ao -= underNose * 0.24;

        // Defined upper/lower lip planes with crisp parting shadow
        const upperLip =
          Math.exp(-Math.pow((y + 0.039) / 0.0075, 2)) * Math.exp(-Math.pow(angle / 0.23, 2));
        const mouthCrease =
          Math.exp(-Math.pow((y + 0.049) / 0.0045, 2)) * Math.exp(-Math.pow(angle / 0.24, 2));
        const lowerLip =
          Math.exp(-Math.pow((y + 0.058) / 0.008, 2)) * Math.exp(-Math.pow(angle / 0.2, 2));
        dz += (upperLip + lowerLip) * 0.0105 - mouthCrease * 0.0095;
        ao -= mouthCrease * 0.34;

        // Strong chin & jawline definition
        const chin =
          Math.exp(-Math.pow((y + 0.084) / 0.018, 2)) * Math.exp(-Math.pow(angle / 0.26, 2));
        const labiomental =
          Math.exp(-Math.pow((y + 0.068) / 0.0075, 2)) * Math.exp(-Math.pow(angle / 0.22, 2));
        const jawAngle =
          Math.exp(-Math.pow((y + 0.062) / 0.026, 2)) *
          (Math.exp(-Math.pow((angle - 0.85) / 0.26, 2)) +
            Math.exp(-Math.pow((angle + 0.85) / 0.26, 2)));
        dz += chin * (arch === 'heavy_jaw' ? 0.02 : 0.016) - labiomental * 0.0045;
        dx += Math.sign(x || 1) * jawAngle * jawFlare;
        ao -= labiomental * 0.19;

        // Sculpted cheekbones & cheek hollows
        const cheek =
          Math.exp(-Math.pow((y + 0.008) / 0.02, 2)) *
          (Math.exp(-Math.pow((angle - 0.56) / 0.22, 2)) +
            Math.exp(-Math.pow((angle + 0.56) / 0.22, 2)));
        const cheekHollow =
          Math.exp(-Math.pow((y + 0.05) / 0.02, 2)) *
          (Math.exp(-Math.pow((angle - 0.54) / 0.21, 2)) +
            Math.exp(-Math.pow((angle + 0.54) / 0.21, 2)));
        dx += Math.sign(x || 1) * (cheek * 0.012 - cheekHollow * cheekHollowAmt);
        dz += cheek * 0.009;
        ao -= cheekHollow * (arch === 'gaunt_angular' ? 0.26 : 0.16);
      }

      if (y < -0.086) {
        ao -= ((-0.086 - y) / 0.026) * 0.28;
      }
      if (back > 0.2 && y > -0.02 && y < 0.09) {
        const occ = Math.exp(-Math.pow((y - 0.032) / 0.048, 2));
        dz -= back * occ * 0.012;
      }
      return { dx, dy: 0, dz, ao };
    },
    Math.PI // Seam cleanly behind the skull -> u = 0.5 is dead-center front face!
  );

  // Enforce exact linear vertical UV from y ∈ [-0.112, 0.156] so portrait face features align across all 4 archetypes
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const v = THREE.MathUtils.clamp((y + 0.109) / 0.261, 0, 1);
    uv.setY(i, v);
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Flowing wavy double-sided swallowtail battle standard banner (replaces flat BoxGeometry Leader banners).
 */
function buildSwallowtailBannerGeo(segScale = 1.0): THREE.BufferGeometry {
  const segW = Math.max(8, Math.round(14 * segScale));
  const segH = Math.max(10, Math.round(16 * segScale));
  const width = 0.24;
  const height = 0.34;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const layerVerts = (segW + 1) * (segH + 1);

  [0, 1].forEach((layer) => {
    const thickZ = layer === 1 ? -0.012 : 0.0;
    for (let ih = 0; ih <= segH; ih++) {
      const v = ih / segH; // 0 = crossbar top, 1 = bottom swallowtail tips
      for (let iw = 0; iw <= segW; iw++) {
        const u = iw / segW;
        const uc = (u - 0.5) * 2; // -1..1
        // Swallowtail V-notch cutout rising at the center bottom
        const notch = Math.max(0, 1 - Math.abs(uc) * 1.15) * 0.095;
        const effectiveH = height - notch;
        const y = -v * effectiveH;
        // Slight taper inward at mid-banner, then slight flare at bottom tips
        const x = uc * (width * 0.5) * (1.0 - Math.sin(v * Math.PI) * 0.07 + v * 0.04);
        // Sculpted cloth billow wave
        const wave =
          Math.sin(v * Math.PI * 1.7 + uc * 1.4) * 0.022 * v +
          Math.cos(uc * Math.PI * 2.2) * 0.008 * v;
        const z = wave + thickZ;
        positions.push(x, y, z);
        uvs.push(u, 1 - v);
        const shade = THREE.MathUtils.clamp(0.92 + wave * 4.5 - v * 0.08, 0.58, 1.08);
        colors.push(shade, shade, shade);
      }
    }
  });

  for (let ih = 0; ih < segH; ih++) {
    for (let iw = 0; iw < segW; iw++) {
      const a = ih * (segW + 1) + iw;
      const b = a + 1;
      const c = a + (segW + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
      const ia = layerVerts + a;
      const ib = layerVerts + b;
      const ic = layerVerts + c;
      const id = layerVerts + d;
      indices.push(ia, ib, ic, ib, id, ic);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Tapered rippling Champion pennant flag flying from a dorsal pole.
 */
function buildPennantBannerGeo(segScale = 1.0): THREE.BufferGeometry {
  const segW = Math.max(8, Math.round(14 * segScale));
  const segH = Math.max(5, Math.round(8 * segScale));
  const len = 0.25;
  const baseH = 0.13;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const layerVerts = (segW + 1) * (segH + 1);

  [0, 1].forEach((layer) => {
    const thickZ = layer === 1 ? -0.01 : 0.0;
    for (let ih = 0; ih <= segH; ih++) {
      const v = ih / segH;
      const vc = (v - 0.5) * 2; // -1..1
      for (let iw = 0; iw <= segW; iw++) {
        const u = iw / segW; // 0 = pole, 1 = forked tip
        const halfH = baseH * 0.5 * (1 - u * 0.72);
        const y = vc * halfH - u * u * 0.028;
        const x = u * len;
        const wave = Math.sin(u * Math.PI * 2.4) * 0.022 * u;
        const z = wave + thickZ;
        positions.push(x, y, z);
        // Store 1 - u in uv.y so unified cloth shader pins u = 0 (pole) and ripples u = 1 (forked tip)
        uvs.push(v, 1 - u);
        const shade = THREE.MathUtils.clamp(0.94 + wave * 5.0, 0.62, 1.08);
        colors.push(shade, shade, shade);
      }
    }
  });

  for (let ih = 0; ih < segH; ih++) {
    for (let iw = 0; iw < segW; iw++) {
      const a = ih * (segW + 1) + iw;
      const b = a + 1;
      const c = a + (segW + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
      const ia = layerVerts + a;
      const ib = layerVerts + b;
      const ic = layerVerts + c;
      const id = layerVerts + d;
      indices.push(ia, ib, ic, ib, id, ic);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Draped sculpted shoulder mantle / high upturned collar wrapping around upper back & shoulders.
 */
function buildShoulderMantleGeo(segScale = 1.0): THREE.BufferGeometry {
  const segU = Math.max(14, Math.round(24 * segScale));
  const segV = Math.max(6, Math.round(10 * segScale));
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const layerVerts = (segU + 1) * (segV + 1);

  [0, 1].forEach((layer) => {
    const rOff = layer === 1 ? -0.014 : 0.0;
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV; // 0 = high neck rim, 1 = shoulder edge
      const rad = 0.14 + v * 0.13 + rOff;
      const y = 0.085 - v * 0.17;
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        // Wraps across back & sides (angle PI*0.24 .. PI*1.76, open at front throat)
        const ang = Math.PI * (0.24 + u * 1.52);
        const pleat = Math.sin(u * Math.PI * 10) * 0.011 * v;
        const x = Math.sin(ang) * (rad + pleat);
        const z = Math.cos(ang) * (rad * 0.86 + pleat);
        const scallop = v > 0.7 ? Math.abs(Math.sin(u * Math.PI * 8)) * 0.018 * v : 0;
        positions.push(x, y - scallop, z);
        uvs.push(u, 1 - v);
        const ao = THREE.MathUtils.clamp((layer === 1 ? 0.66 : 0.94) + pleat * 8.0, 0.48, 1.08);
        colors.push(ao, ao, ao);
      }
    }
  });

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = a + (segU + 1);
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
      const ia = layerVerts + a;
      const ib = layerVerts + b;
      const ic = layerVerts + c;
      const id = layerVerts + d;
      indices.push(ia, ic, ib, ib, ic, id);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Draped heavy leather butcher apron skirt with deep organic folds and leg-clearing forward sweep.
 */
function buildButcherApronGeo(segScale = 1.0): THREE.BufferGeometry {
  const segW = Math.max(10, Math.round(16 * segScale));
  const segH = Math.max(8, Math.round(14 * segScale));
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const layerVerts = (segW + 1) * (segH + 1);

  [0, 1].forEach((layer) => {
    const thickZ = layer === 1 ? -0.014 : 0.0;
    for (let ih = 0; ih <= segH; ih++) {
      const v = ih / segH;
      const y = -v * 0.42;
      const halfW = 0.145 + v * 0.075;
      for (let iw = 0; iw <= segW; iw++) {
        const u = iw / segW;
        const uc = (u - 0.5) * 2;
        const wrap = uc * 0.62;
        const fold = Math.sin(uc * Math.PI * 3.0) * 0.016 * v;
        const x = Math.sin(wrap) * halfW * 1.42;
        const zCurve = Math.cos(wrap) * 0.16 + v * 0.115 + fold + thickZ;
        positions.push(x, y, zCurve);
        uvs.push(u, 1 - v);
        const shade = THREE.MathUtils.clamp((layer === 1 ? 0.6 : 0.92) + fold * 9.0 - v * 0.12, 0.45, 1.06);
        colors.push(shade, shade, shade);
      }
    }
  });

  for (let ih = 0; ih < segH; ih++) {
    for (let iw = 0; iw < segW; iw++) {
      const a = ih * (segW + 1) + iw;
      const b = a + 1;
      const c = a + (segW + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
      const ia = layerVerts + a;
      const ib = layerVerts + b;
      const ic = layerVerts + c;
      const id = layerVerts + d;
      indices.push(ia, ib, ic, ib, id, ic);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Draped asymmetric diagonal cloth hip sash with pleated folds (replaces flat Escher BoxGeometry sash).
 */
function buildHipSashGeo(segScale = 1.0): THREE.BufferGeometry {
  const segW = Math.max(8, Math.round(12 * segScale));
  const segH = Math.max(8, Math.round(14 * segScale));
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const layerVerts = (segW + 1) * (segH + 1);

  [0, 1].forEach((layer) => {
    const thick = layer === 1 ? -0.01 : 0;
    for (let ih = 0; ih <= segH; ih++) {
      const v = ih / segH;
      const y = -v * 0.34;
      const w = 0.08 + v * 0.045;
      for (let iw = 0; iw <= segW; iw++) {
        const u = iw / segW;
        const uc = (u - 0.5) * 2;
        const fold = Math.sin(uc * Math.PI * 3.5) * 0.012 * (0.2 + 0.8 * v);
        const x = uc * w - v * 0.075;
        const z = 0.04 + v * 0.065 + fold + thick;
        positions.push(x, y - u * 0.045 * v, z);
        uvs.push(u, 1 - v);
        const shade = THREE.MathUtils.clamp((layer === 1 ? 0.65 : 0.94) + fold * 10.0, 0.5, 1.06);
        colors.push(shade, shade, shade);
      }
    }
  });

  for (let ih = 0; ih < segH; ih++) {
    for (let iw = 0; iw < segW; iw++) {
      const a = ih * (segW + 1) + iw;
      const b = a + 1;
      const c = a + (segW + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
      const ia = layerVerts + a;
      const ib = layerVerts + b;
      const ic = layerVerts + c;
      const id = layerVerts + d;
      indices.push(ia, ib, ic, ib, id, ic);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function getSculptGeo(tier: ModelDetailTier = 'standard'): SculptedGeoBank {
  const existing = cachedGeosByTier.get(tier);
  if (existing) return existing;

  const segScale = tier === 'low' ? 0.48 : tier === 'standard' ? 0.76 : 1.0;
  const sc = (n: number, min = 12) => Math.max(min, Math.round(n * segScale));

  const arches: BodyArchetype[] = [
    'feminine_agile',
    'gene_titan',
    'sleek_tech',
    'biker_veteran',
    'zealot_hunched',
    'tall_gaunt',
    'riot_armored',
    'butcher_hulk',
    'desert_stalker',
    'stocky_squat',
    'spyrer_predator',
    'mutant_hybrid',
  ];
  const torsoByArch = {} as Record<BodyArchetype, THREE.BufferGeometry>;
  arches.forEach((a) => {
    torsoByArch[a] = buildSculptedTorsoGeo(a, segScale);
  });

  const craniumArches: CraniumArchetype[] = [
    'sharp_feminine',
    'heavy_jaw',
    'gaunt_angular',
    'rugged_veteran',
  ];
  const craniumByArch = {} as Record<CraniumArchetype, THREE.BufferGeometry>;
  craniumArches.forEach((ca) => {
    craniumByArch[ca] = buildSculptedCraniumGeo(ca, segScale);
  });

  // Sculpted pelvis with iliac crest contour & hip-crease AO
  const pelvis = smoothLathe(
    [
      [0.09, -0.078],
      [0.142, -0.022],
      [0.158, 0.035],
      [0.148, 0.082],
    ],
    sc(28, 14),
    sc(48, 20),
    0.72,
    (_x, _y, _z, _angle, _r, yNorm) => ({
      dx: 0,
      dy: 0,
      dz: 0,
      ao: yNorm < 0.25 ? 0.78 + yNorm * 0.8 : 1.0,
    })
  );

  // Sculpted athletic thigh with quad/hamstring separation & baked muscle sulcus AO
  const thigh = smoothLathe(
    [
      [0.07, 0.0],
      [0.097, -0.15],
      [0.091, -0.46],
      [0.069, -0.82],
      [0.058, -1.0],
    ],
    sc(36, 16),
    sc(48, 20),
    1.08,
    (_x, _y, _z, angle, _r, yNorm) => {
      const quad = Math.max(0, Math.cos(angle)) * Math.sin(yNorm * Math.PI) * 0.015;
      const ham = Math.max(0, -Math.cos(angle)) * Math.sin(Math.pow(yNorm, 0.85) * Math.PI) * 0.008;
      // Subtle lateral IT-band groove along outer thigh
      const sulcus = Math.exp(-Math.pow((Math.abs(angle) - Math.PI * 0.5) / 0.22, 2)) * Math.sin(yNorm * Math.PI);
      const ao = 1.0 - sulcus * 0.14 - (yNorm > 0.86 ? (yNorm - 0.86) * 1.1 : 0);
      return { dx: 0, dy: 0, dz: quad - ham, ao };
    }
  );

  // Sculpted muscular calf / shin with bilateral gastrocnemius split & shin crest
  const shin = smoothLathe(
    [
      [0.058, 0.0],
      [0.078, -0.24],
      [0.072, -0.48],
      [0.051, -0.82],
      [0.047, -1.0],
    ],
    sc(36, 16),
    sc(48, 20),
    1.06,
    (_x, _y, _z, angle, _r, yNorm) => {
      const calfBell = Math.sin(Math.max(0, Math.min(1, (yNorm - 0.35) / 0.6)) * Math.PI);
      const backBulge = Math.max(0, -Math.cos(angle)) * calfBell * 0.016;
      const calfSplit = Math.exp(-Math.pow((Math.PI - Math.abs(angle)) / 0.18, 2)) * calfBell;
      const shinCrest = Math.max(0, Math.cos(angle)) * Math.exp(-Math.pow(angle / 0.32, 2)) * 0.006;
      const ao = 1.0 - calfSplit * 0.16 - (yNorm < 0.12 ? (0.12 - yNorm) * 1.4 : 0);
      return { dx: 0, dy: 0, dz: shinCrest - backBulge + calfSplit * 0.003, ao };
    }
  );

  // Sculpted upper arm with deltoid cap seam & bicep/tricep separation
  const upperArm = smoothLathe(
    [
      [0.06, 0.0],
      [0.076, -0.22],
      [0.069, -0.56],
      [0.051, -0.9],
      [0.047, -1.0],
    ],
    sc(34, 16),
    sc(44, 18),
    1.04,
    (_x, _y, _z, angle, _r, yNorm) => {
      const bicep = Math.max(0, Math.cos(angle)) * Math.sin(yNorm * Math.PI) * 0.011;
      const tricep = Math.max(0, -Math.cos(angle)) * Math.sin(Math.pow(yNorm, 0.8) * Math.PI) * 0.008;
      const sideGroove = Math.exp(-Math.pow((Math.abs(angle) - Math.PI * 0.5) / 0.2, 2)) * Math.sin(yNorm * Math.PI);
      const deltCrease = Math.exp(-Math.pow((yNorm - 0.72) / 0.06, 2));
      const ao = 1.0 - sideGroove * 0.16 - deltCrease * 0.12;
      return { dx: 0, dy: 0, dz: bicep - tricep, ao };
    }
  );

  // Sculpted forearm with brachioradialis taper & wrist tendon furrow
  const forearm = smoothLathe(
    [
      [0.05, 0.0],
      [0.064, -0.22],
      [0.054, -0.58],
      [0.038, -0.92],
      [0.035, -1.0],
    ],
    sc(32, 14),
    sc(44, 18),
    1.03,
    (_x, _y, _z, angle, _r, yNorm) => {
      const ridge = Math.max(0, Math.sin(angle)) * Math.sin(yNorm * Math.PI) * 0.006;
      const ao = 1.0 - (yNorm < 0.12 ? (0.12 - yNorm) * 1.2 : 0);
      return { dx: ridge, dy: 0, dz: 0, ao };
    }
  );

  // Sculpted neck with sternocleidomastoid tendons, throat hollow & baked AO
  const neck = smoothLathe(
    [
      [0.084, 0.0],
      [0.064, 0.042],
      [0.058, 0.095],
      [0.066, 0.122],
    ],
    sc(30, 14),
    sc(44, 18),
    1.03,
    (_x, _y, _z, angle, _r, yNorm) => {
      const tendonL = Math.exp(-Math.pow((angle - 0.52) / 0.22, 2));
      const tendonR = Math.exp(-Math.pow((angle + 0.52) / 0.22, 2));
      const env = Math.sin(yNorm * Math.PI);
      const adam = Math.exp(-Math.pow(angle / 0.2, 2)) * Math.exp(-Math.pow((yNorm - 0.56) / 0.16, 2));
      const jawShadow = yNorm > 0.76 ? ((yNorm - 0.76) / 0.24) * 0.26 : 0;
      const ao = 1.0 - jawShadow - Math.exp(-Math.pow(angle / 0.28, 2)) * (1 - yNorm) * 0.16;
      return { dx: 0, dy: 0, dz: (tendonL + tendonR) * env * 0.005 + adam * 0.0055, ao };
    }
  );

  const cranium = craniumByArch.rugged_veteran;

  const coatSkirt = buildSplitCoatSkirtGeo(segScale);

  // Seamless anatomical joint ball dome (shoulders, elbows, knees, hips, wrists, ankles)
  const jointBall = bakeSurfaceAO(
    new THREE.SphereGeometry(1.0, sc(20, 10), sc(14, 8)),
    (_x, y) => 0.92 + y * 0.08
  );

  // Tapered internal lumbar/waist core bridging pelvis -> spine smoothly across twists & crouches
  const lumbarCore = smoothLathe(
    [
      [0.118, -0.055],
      [0.132, -0.01],
      [0.138, 0.042],
      [0.146, 0.095],
      [0.136, 0.128],
    ],
    sc(16, 8),
    sc(28, 14),
    0.66,
    (_x, _y, _z, _angle, _r, yNorm) => ({
      dx: 0,
      dy: 0,
      dz: 0,
      ao: 0.78 + Math.sin(yNorm * Math.PI) * 0.14,
    })
  );

  // Contoured flared sleeve/armor joint collar bridging wrists, ankles, neck, elbows & knees
  const jointCollar = smoothLathe(
    [
      [1.06, -0.5],
      [0.95, -0.18],
      [0.92, 0.0],
      [0.96, 0.2],
      [1.08, 0.5],
    ],
    sc(14, 8),
    sc(24, 12),
    1.0,
    (_x, _y, _z, _angle, _r, yNorm) => ({
      dx: 0,
      dy: 0,
      dz: 0,
      ao: 0.84 + Math.sin(yNorm * Math.PI) * 0.18,
    })
  );

  // Contoured armored gorget neck guard with baked inner-collar AO
  const collarGorget = new THREE.TorusGeometry(0.112, 0.022, sc(16, 8), sc(40, 18), Math.PI * 1.25);
  collarGorget.rotateX(Math.PI / 2);
  collarGorget.rotateZ(-Math.PI * 0.125);
  collarGorget.computeVertexNormals();
  bakeSurfaceAO(collarGorget);

  // Ribbed frag grenade cached lathe with baked groove AO
  const grenade = smoothLathe(
    [
      [0.002, -0.054],
      [0.028, -0.044],
      [0.037, -0.02],
      [0.034, -0.008],
      [0.039, 0.006],
      [0.034, 0.018],
      [0.036, 0.032],
      [0.022, 0.046],
      [0.016, 0.056],
      [0.002, 0.058],
    ],
    sc(26, 12),
    sc(28, 12),
    1.0,
    (_x, _y, _z, angle, _r, yNorm) => {
      const groove = Math.sin(yNorm * Math.PI * 8) * Math.sin(angle * 6);
      return { dx: 0, dy: 0, dz: 0, ao: 0.92 + groove * 0.12 };
    }
  );

  // Sculpted mini trophy skull charm with dark eye-socket AO
  const skullCharm = smoothLathe(
    [
      [0.002, -0.038],
      [0.018, -0.032],
      [0.022, -0.016],
      [0.034, 0.008],
      [0.032, 0.028],
      [0.016, 0.04],
      [0.002, 0.042],
    ],
    sc(22, 12),
    sc(28, 14),
    1.12,
    (_x, y, _z, angle) => {
      const front = Math.max(0, Math.cos(angle));
      const eye =
        front *
        Math.exp(-Math.pow((y - 0.004) / 0.01, 2)) *
        (Math.exp(-Math.pow((angle - 0.42) / 0.22, 2)) +
          Math.exp(-Math.pow((angle + 0.42) / 0.22, 2)));
      return { dx: 0, dy: 0, dz: -eye * 0.008, ao: 1.0 - eye * 0.52 };
    }
  );

  const bank: SculptedGeoBank = {
    torsoByArch,
    craniumByArch,
    pelvis,
    thigh,
    shin,
    upperArm,
    forearm,
    neck,
    cranium,
    boot: buildSculptedBootGeo(),
    hand: buildSculptedHandGeo(),
    cuirassPlate: buildFittedCuirassGeo(),
    backPlate: buildFittedBackPlateGeo(),
    pauldron: buildSculptedPauldronGeo(),
    kneeGuard: buildSculptedKneeGeo(),
    vambrace: buildCurvedGuardGeo(0.088, 0.155, 2.5),
    greave: buildCurvedGuardGeo(0.105, 0.22, 2.1),
    collarGorget,
    coatSkirt,
    drapedCape: buildDrapedCapeGeo(segScale),
    sculptedTabard: buildSculptedTabardGeo(segScale),
    sculptedTasset: buildSculptedTassetGeo(),
    sculptedHood: buildSculptedHoodGeo(),
    sculptedTacticalHelm: buildSculptedTacticalHelmGeo(),
    sculptedVisor: buildSculptedVisorGeo(),
    sculptedMaskSkull: buildSculptedMaskSkullGeo(),
    sculptedRespirator: buildSculptedRespiratorGeo(),
    beltBuckle: buildBeltBuckleGeo(),
    pouch: buildBeveledAccessoryBox(0.084, 0.102, 0.052, 0.012),
    grenade,
    canteen: buildBeveledAccessoryBox(0.072, 0.098, 0.048, 0.018),
    skullCharm,
    swallowtailBanner: buildSwallowtailBannerGeo(segScale),
    pennantBanner: buildPennantBannerGeo(segScale),
    shoulderMantle: buildShoulderMantleGeo(segScale),
    butcherApron: buildButcherApronGeo(segScale),
    hipSash: buildHipSashGeo(segScale),
    tatteredClothStrip: buildTatteredClothStripGeo(segScale),
    jointBall,
    lumbarCore,
    jointCollar,
  };
  cachedGeosByTier.set(tier, bank);
  return bank;
}
