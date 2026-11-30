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

export interface SculptedGeoBank {
  torsoByArch: Record<BodyArchetype, THREE.BufferGeometry>;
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
}

let cachedGeos: SculptedGeoBank | null = null;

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
  modifier?: SculptModifier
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

  const geo = new THREE.LatheGeometry(sampled, radialSegments);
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

function buildSculptedTorsoGeo(arch: BodyArchetype): THREE.BufferGeometry {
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
      48,
      60,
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
      52,
      64,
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
      52,
      64,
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
      48,
      60,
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
      48,
      56,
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
      48,
      60,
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
    48,
    60,
    0.62,
    makeTorsoSculpt(0.025, 0.011, 0.016, 0.018)
  );
}

function buildSculptedBootGeo(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.092, 0.0);
  shape.lineTo(-0.018, 0.0);
  shape.lineTo(-0.008, 0.013); // deep heel arch recess
  shape.lineTo(0.052, 0.013);
  shape.lineTo(0.064, 0.0);
  shape.lineTo(0.154, 0.0);
  shape.quadraticCurveTo(0.17, 0.015, 0.162, 0.04);
  shape.quadraticCurveTo(0.146, 0.065, 0.098, 0.076);
  shape.quadraticCurveTo(0.06, 0.088, 0.05, 0.132);
  shape.lineTo(-0.07, 0.132);
  shape.quadraticCurveTo(-0.088, 0.072, -0.092, 0.0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.094,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.017,
    bevelSegments: 8,
    curveSegments: 28,
  });
  geo.translate(0, 0, -0.047);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return bakeSurfaceAO(geo, (_x, y, _z, _nx, ny) => {
    // Darken sole welt seam & heel recess
    const soleBand = y < 0.024 ? 0.72 : 1.0;
    return soleBand * (ny < -0.2 ? 0.78 : 1.0);
  });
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
 * Sculpted 5-digit gripping hand: anatomical palm, knuckle ridge, curled thumb & 4 articulated fingers
 * merged into a single cached BufferGeometry with baked inter-finger shadow crevices.
 */
function buildSculptedHandGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 1. Contoured anatomical palm
  const palmShape = new THREE.Shape();
  palmShape.moveTo(-0.025, 0.036);
  palmShape.lineTo(0.027, 0.036);
  palmShape.quadraticCurveTo(0.036, 0.008, 0.031, -0.022);
  palmShape.lineTo(-0.027, -0.022);
  palmShape.quadraticCurveTo(-0.033, 0.008, -0.025, 0.036);
  palmShape.closePath();

  const palm = new THREE.ExtrudeGeometry(palmShape, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.008,
    bevelSegments: 5,
    curveSegments: 14,
  });
  palm.translate(0, 0, -0.018);
  bakeSurfaceAO(palm, (_x, y) => (y < -0.01 ? 0.85 : 1.0));
  parts.push(normalizeForMerge(palm, 1.0));

  // 2. Four curled fingers gripping around weapon handle
  const fingerOffsets = [
    { x: -0.021, len: 0.038, r: 0.0072 }, // index
    { x: -0.007, len: 0.042, r: 0.0076 }, // middle
    { x: 0.007, len: 0.04, r: 0.0073 },   // ring
    { x: 0.02, len: 0.034, r: 0.0066 },   // pinky
  ];
  fingerOffsets.forEach((f, idx) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(f.x, -0.02, 0.014),
      new THREE.Vector3(f.x, -0.02 - f.len * 0.55, 0.026),
      new THREE.Vector3(f.x, -0.02 - f.len * 0.92, 0.008),
      new THREE.Vector3(f.x, -0.02 - f.len * 0.72, -0.014),
    ]);
    const fGeo = new THREE.TubeGeometry(curve, 10, f.r, 8, false);
    // Slight darker AO on inner curled fingers for crisp digit separation
    bakeSurfaceAO(fGeo, (_x, _y, z) => (z < 0.006 ? 0.72 : 0.96 - (idx % 2) * 0.05));
    parts.push(normalizeForMerge(fGeo, 1.0));
  });

  // 3. Opposable thumb wrapping across front-inner palm
  const thumbCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.028, 0.012, 0.01),
    new THREE.Vector3(-0.036, -0.012, 0.026),
    new THREE.Vector3(-0.018, -0.028, 0.034),
  ]);
  const thumbGeo = new THREE.TubeGeometry(thumbCurve, 10, 0.0088, 8, false);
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
 * Organic draped multi-fold cloak/cape built from a thickened curved cloth mesh
 * with deep sinusoidal folds, outward lower sweep, and baked AO in every fabric valley!
 */
function buildDrapedCapeGeo(): THREE.BufferGeometry {
  const segW = 28;
  const segH = 20;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const layerVerts = (segW + 1) * (segH + 1);

  [0, 1].forEach((layer) => {
    const isInner = layer === 1;
    const thickZ = isInner ? 0.013 : 0;

    for (let ih = 0; ih <= segH; ih++) {
      const v = ih / segH; // 0 = top shoulders, 1 = bottom hem
      const widthAtV = 0.24 + v * 0.25; // flares gracefully downward
      const y = -v * 0.64;
      // Natural outward billow + slight tattered wave along hem
      const hemScallop = v > 0.82 ? Math.sin(v * Math.PI) * 0.01 : 0;

      for (let iw = 0; iw <= segW; iw++) {
        const u = iw / segW; // 0 = left, 1 = right
        const uCentered = (u - 0.5) * 2; // -1..1

        // Slight shoulder drape at top that flares cleanly backward/outward so it NEVER clips trailing legs!
        const wrapAngle = uCentered * (0.72 - v * 0.24);
        const foldPrimary = Math.sin(uCentered * Math.PI * 3.5) * 0.032 * (0.25 + 0.75 * v);
        const foldSecondary = Math.sin(uCentered * Math.PI * 7.5 + 0.6) * 0.011 * v;
        const fold = foldPrimary + foldSecondary;

        const x = Math.sin(wrapAngle) * widthAtV * 1.18;
        // Edge sweep curves gently backward (-Z) instead of forward into legs
        const zWrap = -(1 - Math.cos(wrapAngle)) * widthAtV * 0.38;
        const rearBillow = -0.045 - v * 0.29 - v * v * 0.11;
        const z = zWrap + rearBillow - fold + thickZ;
        const yMod = y - hemScallop - Math.abs(Math.sin(u * Math.PI * 5)) * 0.024 * Math.pow(v, 3);

        positions.push(x, yMod, z);
        uvs.push(u, 1 - v);

        // Bake deep shadow inside fabric valleys (fold < 0) and on inner lining
        const valleyAO = THREE.MathUtils.clamp(0.88 + fold * 5.2, 0.54, 1.06);
        const c = THREE.MathUtils.clamp((isInner ? 0.64 : valleyAO) * (1.02 - v * 0.14), 0.42, 1.06);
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
      // Outer back face (-Z facing)
      indices.push(a, b, c, b, d, c);
      // Inner face (+Z facing)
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
 * Flowing pleated cloth tabard with curved belt wrap, outward stride clearance, vertical folds & baked AO.
 */
function buildSculptedTabardGeo(): THREE.BufferGeometry {
  const segW = 16;
  const segH = 14;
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
      const halfW = 0.068 + v * 0.022;
      for (let iw = 0; iw <= segW; iw++) {
        const u = iw / segW;
        const uc = (u - 0.5) * 2;
        const x = uc * halfW;
        // Subtle pointed banner tip at center bottom, trimmed to clear forward-striding knees
        const tipDrop = (1 - Math.abs(uc)) * 0.036 * Math.pow(v, 2);
        const y = -v * 0.28 - tipDrop;
        const fold = Math.sin(uc * Math.PI * 2.5) * 0.011 * (0.2 + 0.8 * v);
        const curveWrap = -uc * uc * 0.012;
        // Sweeps cleanly forward (+Z) over striding thighs so legs never clip through!
        const z = curveWrap + fold + v * 0.09 + v * v * 0.04 + thickZ;

        positions.push(x, y, z);
        uvs.push(u, 1 - v);
        const ao = isBack ? 0.68 : THREE.MathUtils.clamp(0.92 + fold * 9.0 - v * 0.08, 0.56, 1.06);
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

export function getSculptGeo(): SculptedGeoBank {
  if (cachedGeos) return cachedGeos;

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
    torsoByArch[a] = buildSculptedTorsoGeo(a);
  });

  // Sculpted pelvis with iliac crest contour & hip-crease AO
  const pelvis = smoothLathe(
    [
      [0.09, -0.078],
      [0.142, -0.022],
      [0.158, 0.035],
      [0.148, 0.082],
    ],
    28,
    48,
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
    36,
    48,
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
    36,
    48,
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
    34,
    44,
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
    32,
    44,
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
    30,
    44,
    1.03,
    (_x, _y, _z, angle, _r, yNorm) => {
      const tendonL = Math.exp(-Math.pow((angle - 0.52) / 0.22, 2));
      const tendonR = Math.exp(-Math.pow((angle + 0.52) / 0.22, 2));
      const env = Math.sin(yNorm * Math.PI);
      const adam = Math.exp(-Math.pow(angle / 0.2, 2)) * Math.exp(-Math.pow((yNorm - 0.56) / 0.16, 2));
      // Deep shadow directly beneath jawline (yNorm > 0.78)
      const jawShadow = yNorm > 0.76 ? ((yNorm - 0.76) / 0.24) * 0.26 : 0;
      const ao = 1.0 - jawShadow - Math.exp(-Math.pow(angle / 0.28, 2)) * (1 - yNorm) * 0.16;
      return { dx: 0, dy: 0, dz: (tendonL + tendonR) * env * 0.005 + adam * 0.0055, ao };
    }
  );

  // Sculpted anatomical cranium (60x72) with crisp facial planes & baked facial crevice AO
  const cranium = smoothLathe(
    [
      [0.004, -0.109],
      [0.042, -0.1],
      [0.062, -0.084],
      [0.084, -0.046],
      [0.096, -0.008],
      [0.104, 0.026],
      [0.111, 0.068],
      [0.104, 0.102],
      [0.082, 0.129],
      [0.046, 0.146],
      [0.004, 0.152],
    ],
    60,
    72,
    1.14,
    (x, y, _z, angle, _r, _yNorm) => {
      const front = Math.max(0, Math.cos(angle));
      const back = Math.max(0, -Math.cos(angle));
      let dz = 0;
      let dx = 0;
      let ao = 1.0;

      if (front > 0.08) {
        // Sculpted brow ridge & glabella
        const brow =
          Math.exp(-Math.pow((y - 0.047) / 0.016, 2)) * Math.exp(-Math.pow(angle / 0.72, 2));
        dz += brow * 0.015;
        // Deep orbital eye sockets with baked miniature-paint eye-socket wash
        const eyeL =
          Math.exp(-Math.pow((y - 0.022) / 0.016, 2)) * Math.exp(-Math.pow((angle - 0.36) / 0.18, 2));
        const eyeR =
          Math.exp(-Math.pow((y - 0.022) / 0.016, 2)) * Math.exp(-Math.pow((angle + 0.36) / 0.18, 2));
        dz -= (eyeL + eyeR) * 0.017;
        ao -= (eyeL + eyeR) * 0.36;

        // Crisp nasal bridge, tip & under-nose philtrum shadow
        const noseBridge =
          Math.exp(-Math.pow((y - 0.006) / 0.022, 2)) * Math.exp(-Math.pow(angle / 0.12, 2));
        const noseTip =
          Math.exp(-Math.pow((y + 0.01) / 0.011, 2)) * Math.exp(-Math.pow(angle / 0.14, 2));
        const underNose =
          Math.exp(-Math.pow((y + 0.024) / 0.009, 2)) * Math.exp(-Math.pow(angle / 0.18, 2));
        dz += noseBridge * 0.018 + noseTip * 0.01;
        ao -= underNose * 0.22;

        // Defined upper/lower lip planes with dark mouth parting line
        const upperLip =
          Math.exp(-Math.pow((y + 0.039) / 0.008, 2)) * Math.exp(-Math.pow(angle / 0.24, 2));
        const mouthCrease =
          Math.exp(-Math.pow((y + 0.049) / 0.005, 2)) * Math.exp(-Math.pow(angle / 0.24, 2));
        const lowerLip =
          Math.exp(-Math.pow((y + 0.058) / 0.0085, 2)) * Math.exp(-Math.pow(angle / 0.21, 2));
        dz += (upperLip + lowerLip) * 0.0095 - mouthCrease * 0.0085;
        ao -= mouthCrease * 0.3;

        // Strong chin + under-lip cleft shadow
        const chin =
          Math.exp(-Math.pow((y + 0.084) / 0.018, 2)) * Math.exp(-Math.pow(angle / 0.26, 2));
        const labiomental =
          Math.exp(-Math.pow((y + 0.068) / 0.008, 2)) * Math.exp(-Math.pow(angle / 0.22, 2));
        dz += chin * 0.016 - labiomental * 0.004;
        ao -= labiomental * 0.18;

        // High sculpted cheekbones & shadowed hollow cheeks beneath
        const cheek =
          Math.exp(-Math.pow((y + 0.01) / 0.021, 2)) *
          (Math.exp(-Math.pow((angle - 0.56) / 0.23, 2)) +
            Math.exp(-Math.pow((angle + 0.56) / 0.23, 2)));
        const cheekHollow =
          Math.exp(-Math.pow((y + 0.052) / 0.02, 2)) *
          (Math.exp(-Math.pow((angle - 0.54) / 0.21, 2)) +
            Math.exp(-Math.pow((angle + 0.54) / 0.21, 2)));
        dx += Math.sign(x || 1) * (cheek * 0.011 - cheekHollow * 0.0055);
        dz += cheek * 0.0085;
        ao -= cheekHollow * 0.16;
      }
      if (y < -0.088) {
        ao -= ((-0.088 - y) / 0.022) * 0.26;
      }
      if (back > 0.2 && y > -0.02 && y < 0.09) {
        const occ = Math.exp(-Math.pow((y - 0.032) / 0.048, 2));
        dz -= back * occ * 0.012;
      }
      return { dx, dy: 0, dz, ao };
    }
  );

  // High-poly pleated open-front longcoat skirt with generous stride slit & billowing rear flare so legs NEVER clip!
  const coatSkirt = new THREE.CylinderGeometry(
    0.208,
    0.375,
    0.54,
    60,
    16,
    true,
    Math.PI * 0.36,
    Math.PI * 1.28
  );
  const cPos = coatSkirt.attributes.position;
  const cCols = new Float32Array(cPos.count * 3);
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i);
    const y = cPos.getY(i);
    const z = cPos.getZ(i);
    const angle = Math.atan2(x, z);
    const foldWeight = Math.max(0, (0.27 - y) / 0.54);
    const ripple =
      (Math.sin(angle * 9) * 0.018 + Math.sin(angle * 17 + 0.7) * 0.007) *
      foldWeight *
      foldWeight;
    const len = Math.hypot(x, z) + 0.0001;
    // Extra rear/side billow so trailing boots & calves stay completely inside/clear of the coat tail
    const rearSweep = z < 0 ? Math.abs(z / len) * foldWeight * foldWeight * 0.14 : 0;
    cPos.setX(i, x + (x / len) * (ripple + foldWeight * 0.032));
    cPos.setZ(i, z + (z / len) * ripple - rearSweep);
    const foldAO = THREE.MathUtils.clamp(0.88 + ripple * 16.0 - foldWeight * 0.1, 0.52, 1.06);
    cCols[i * 3] = foldAO;
    cCols[i * 3 + 1] = foldAO;
    cCols[i * 3 + 2] = foldAO;
  }
  coatSkirt.setAttribute('color', new THREE.BufferAttribute(cCols, 3));
  coatSkirt.computeVertexNormals();

  // Contoured armored gorget neck guard with baked inner-collar AO
  const collarGorget = new THREE.TorusGeometry(0.112, 0.022, 16, 40, Math.PI * 1.25);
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
    26,
    28,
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
    22,
    28,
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

  cachedGeos = {
    torsoByArch,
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
    drapedCape: buildDrapedCapeGeo(),
    sculptedTabard: buildSculptedTabardGeo(),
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
  };
  return cachedGeos;
}
