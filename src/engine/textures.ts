import * as THREE from 'three';

export interface ProceduralTextureSet {
  floorAlbedo: THREE.CanvasTexture;
  floorBump: THREE.CanvasTexture;
  gantryAlbedo: THREE.CanvasTexture;
  gantryBump: THREE.CanvasTexture;
  bulkheadAlbedo: THREE.CanvasTexture;
  bulkheadBump: THREE.CanvasTexture;
  hazardAlbedo: THREE.CanvasTexture;
  hazardBump: THREE.CanvasTexture;
  sumpAlbedo: THREE.CanvasTexture;
  hiveWindows: THREE.CanvasTexture;
  baseAlbedo: THREE.CanvasTexture;
  baseBump: THREE.CanvasTexture;
  pipeAlbedo: THREE.CanvasTexture;
  pipeBump: THREE.CanvasTexture;
  signageAlbedo: THREE.CanvasTexture;
  metalAlbedo: THREE.CanvasTexture;
  metalBump: THREE.CanvasTexture;
  crateAlbedo: THREE.CanvasTexture;
  crateBump: THREE.CanvasTexture;
  fabricAlbedo: THREE.CanvasTexture;
  fabricBump: THREE.CanvasTexture;
  dispose: () => void;
}

export interface SurfaceTextureBank {
  fabricMap: THREE.CanvasTexture;
  fabricBump: THREE.CanvasTexture;
  fabricNormal: THREE.CanvasTexture;
  fabricRoughness: THREE.CanvasTexture;
  leatherMap: THREE.CanvasTexture;
  leatherBump: THREE.CanvasTexture;
  leatherNormal: THREE.CanvasTexture;
  leatherRoughness: THREE.CanvasTexture;
  armorMap: THREE.CanvasTexture;
  armorBump: THREE.CanvasTexture;
  armorNormal: THREE.CanvasTexture;
  armorRoughness: THREE.CanvasTexture;
  metalMap: THREE.CanvasTexture;
  metalBump: THREE.CanvasTexture;
  metalNormal: THREE.CanvasTexture;
  metalRoughness: THREE.CanvasTexture;
  skinMap: THREE.CanvasTexture;
  skinBump: THREE.CanvasTexture;
  skinNormal: THREE.CanvasTexture;
  woodMap: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  woodNormal: THREE.CanvasTexture;
}

// Deterministic fast PRNG so textures are crisp & repeatable
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function configureColorTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

function configureDataTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  // Data maps (bump/roughness) MUST stay in linear color space
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a tileable grayscale bump canvas from an existing albedo canvas
 * using perceived luminance so grooves, rivets, threads, and seams catch light.
 */
function deriveBumpFromCanvas(source: HTMLCanvasElement, contrast = 1.35): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = source.width;
  out.height = source.height;
  const sCtx = source.getContext('2d')!;
  const oCtx = out.getContext('2d')!;
  const srcData = sCtx.getImageData(0, 0, source.width, source.height);
  const dstData = oCtx.createImageData(source.width, source.height);
  const sd = srcData.data;
  const dd = dstData.data;
  for (let i = 0; i < sd.length; i += 4) {
    const lum = sd[i] * 0.299 + sd[i + 1] * 0.587 + sd[i + 2] * 0.114;
    const v = Math.max(0, Math.min(255, Math.round((lum - 128) * contrast + 128)));
    dd[i] = v;
    dd[i + 1] = v;
    dd[i + 2] = v;
    dd[i + 3] = 255;
  }
  oCtx.putImageData(dstData, 0, 0);
  return out;
}

/**
 * Derives a linear-space grayscale roughness map from a height/bump canvas:
 * recessed pores, cloth grooves, and grime pits become matte (maxRough) while
 * raised scratches, worn edges, and brushed ridges stay glossier (minRough).
 */
function deriveRoughnessFromBump(
  bumpCanvas: HTMLCanvasElement,
  minRough: number,
  maxRough: number
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = bumpCanvas.width;
  out.height = bumpCanvas.height;
  const sCtx = bumpCanvas.getContext('2d')!;
  const oCtx = out.getContext('2d')!;
  const sd = sCtx.getImageData(0, 0, bumpCanvas.width, bumpCanvas.height).data;
  const dst = oCtx.createImageData(bumpCanvas.width, bumpCanvas.height);
  const dd = dst.data;
  for (let i = 0; i < sd.length; i += 4) {
    const h = sd[i] / 255; // 0 = deep recess, 1 = raised ridge/scratch
    const rVal = maxRough + (minRough - maxRough) * h;
    const byte = Math.max(0, Math.min(255, Math.round(rVal * 255)));
    dd[i] = byte;
    dd[i + 1] = byte;
    dd[i + 2] = byte;
    dd[i + 3] = 255;
  }
  oCtx.putImageData(dst, 0, 0);
  return out;
}

/**
 * Computes a seamless tileable Tangent-Space RGB Normal Map from a grayscale bump/height canvas
 * using a 3x3 Sobel operator so miniature cloth weaves, rivets, leather grain & metal scuffs
 * catch grazing light far more sharply than screen-space bump derivatives.
 */
function deriveNormalFromBump(bumpCanvas: HTMLCanvasElement, strength = 2.4): HTMLCanvasElement {
  const w = bumpCanvas.width;
  const h = bumpCanvas.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const sCtx = bumpCanvas.getContext('2d')!;
  const oCtx = out.getContext('2d')!;
  const sd = sCtx.getImageData(0, 0, w, h).data;
  const dst = oCtx.createImageData(w, h);
  const dd = dst.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return sd[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const nx = -dX;
      const ny = -dY;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);

      const idx = (y * w + x) * 4;
      dd[idx] = Math.max(0, Math.min(255, Math.round((nx * invLen * 0.5 + 0.5) * 255)));
      dd[idx + 1] = Math.max(0, Math.min(255, Math.round((ny * invLen * 0.5 + 0.5) * 255)));
      dd[idx + 2] = Math.max(0, Math.min(255, Math.round((nz * invLen * 0.5 + 0.5) * 255)));
      dd[idx + 3] = 255;
    }
  }
  oCtx.putImageData(dst, 0, 0);
  return out;
}

// ---------------------------------------------------------------------------
// HIGH-CRAFT SURFACE TEXTURES (TINT-SAFE NEAR-WHITE ALBEDO + CRISP BUMP MAPS)
// ---------------------------------------------------------------------------

/** Woven heavy underhive twill / canvas fabric (warp & weft + seam stitching + subtle mottling) */
function makeFabricCanvases(): { albedo: HTMLCanvasElement; bump: HTMLCanvasElement } {
  const size = 256;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d')!;

  const rng = mulberry32(1013);

  // Neutral near-white base so material.color tints cleanly without darkening
  ctx.fillStyle = '#e5e5e5';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Subtle cloth fold/wear mottling
  for (let i = 0; i < 160; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 10 + rng() * 28;
    const light = rng() > 0.5;
    ctx.fillStyle = light ? 'rgba(255,255,255,0.065)' : 'rgba(60,55,50,0.065)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Interlaced diagonal twill / canvas weave threads
  const step = 4;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const twill = ((x / step) + (y / step)) % 4;
      const jitter = (rng() - 0.5) * 14;
      const isWarp = twill < 2;
      const lum = Math.max(192, Math.min(254, Math.round((isWarp ? 242 : 216) + jitter)));
      ctx.fillStyle = `rgb(${lum},${lum},${lum})`;
      ctx.fillRect(x, y, step - 0.6, step - 0.6);

      const bVal = Math.max(40, Math.min(245, Math.round((isWarp ? 196 : 92) + jitter * 1.4)));
      bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bCtx.fillRect(x, y, step - 0.8, step - 0.8);
    }
  }

  // Fine slub threads running horizontally & vertically for organic woven cloth feel
  for (let i = 0; i < 48; i++) {
    const horiz = rng() > 0.5;
    const pos = Math.floor(rng() * size);
    const len = 28 + rng() * 96;
    const start = rng() * size;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.14)' : 'rgba(40,36,34,0.12)';
    bCtx.fillStyle = rng() > 0.5 ? 'rgba(235,235,235,0.38)' : 'rgba(55,55,55,0.32)';
    if (horiz) {
      ctx.fillRect(start, pos, len, 1.5);
      bCtx.fillRect(start, pos, len, 1.5);
    } else {
      ctx.fillRect(pos, start, 1.5, len);
      bCtx.fillRect(pos, start, 1.5, len);
    }
  }

  // Subtle stitched panel seam across center
  ctx.fillStyle = 'rgba(40,35,30,0.22)';
  ctx.fillRect(0, 126, size, 2);
  bCtx.fillStyle = '#2c2c2c';
  bCtx.fillRect(0, 126, size, 3);
  for (let x = 4; x < size; x += 12) {
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    ctx.fillRect(x, 122, 6, 1.5);
    ctx.fillRect(x, 130, 6, 1.5);
    bCtx.fillStyle = '#e8e8e8';
    bCtx.fillRect(x, 122, 6, 1.8);
    bCtx.fillRect(x, 130, 6, 1.8);
  }

  return { albedo, bump };
}

/** Pebbled, creased worn leather for belts, boots, holsters, biker jackets & straps */
function makeLeatherCanvases(): { albedo: HTMLCanvasElement; bump: HTMLCanvasElement } {
  const size = 256;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d')!;

  const rng = mulberry32(2047);

  ctx.fillStyle = '#dcdad8';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, size, size);

  // Organic pebble leather cells
  for (let i = 0; i < 1600; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 1.6 + rng() * 3.4;
    const v = 204 + Math.floor(rng() * 44);
    ctx.fillStyle = `rgba(${v},${v - 2},${v - 5},0.55)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    const bv = 138 + Math.floor(rng() * 90);
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.65)`;
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Subtle leather flex creases & edge scuffs
  for (let i = 0; i < 42; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const dx = (rng() - 0.5) * 60;
    const dy = (rng() - 0.5) * 32;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(255,250,240,0.18)' : 'rgba(38,28,22,0.18)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + dx * 0.5, y + dy * 0.5 + 8, x + dx, y + dy);
    ctx.stroke();

    bCtx.strokeStyle = i % 3 === 0 ? 'rgba(220,220,220,0.3)' : 'rgba(30,30,30,0.45)';
    bCtx.lineWidth = 1.4;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.quadraticCurveTo(x + dx * 0.5, y + dy * 0.5 + 8, x + dx, y + dy);
    bCtx.stroke();
  }

  return { albedo, bump };
}

/** Painted & battle-scuffed armor plating with micro-pitting, brushed grain & subtle scratches */
function makeArmorCanvases(): { albedo: HTMLCanvasElement; bump: HTMLCanvasElement } {
  const size = 256;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d')!;

  const rng = mulberry32(3089);

  ctx.fillStyle = '#e8eaed';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#848484';
  bCtx.fillRect(0, 0, size, size);

  // Subtle hammered/forged tonal variation
  for (let i = 0; i < 190; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 6 + rng() * 24;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(42,48,58,0.065)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    bCtx.fillStyle = rng() > 0.5 ? 'rgba(180,180,180,0.14)' : 'rgba(90,90,90,0.14)';
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Fine brushed directional grain
  for (let y = 0; y < size; y += 2) {
    const alpha = 0.03 + rng() * 0.05;
    ctx.fillStyle = rng() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(30,36,44,${alpha})`;
    ctx.fillRect(0, y, size, 1);
    bCtx.fillStyle = rng() > 0.5 ? 'rgba(160,160,160,0.22)' : 'rgba(100,100,100,0.22)';
    bCtx.fillRect(0, y, size, 1);
  }

  // Battle wear scratches & edge chips
  for (let i = 0; i < 46; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 8 + rng() * 34;
    const ang = rng() * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.26)' : 'rgba(35,38,44,0.2)';
    ctx.lineWidth = 0.9 + rng() * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();

    bCtx.strokeStyle = 'rgba(28,28,28,0.52)';
    bCtx.lineWidth = 1.2;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    bCtx.stroke();
  }

  // Subtle recessed armor panel line & corner rivets
  ctx.strokeStyle = 'rgba(28,32,38,0.18)';
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, size - 20, size - 20);
  bCtx.strokeStyle = '#363636';
  bCtx.lineWidth = 2.5;
  bCtx.strokeRect(10, 10, size - 20, size - 20);

  [
    [22, 22],
    [size - 22, 22],
    [22, size - 22],
    [size - 22, size - 22],
  ].forEach(([rx, ry]) => {
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    ctx.beginPath();
    ctx.arc(rx, ry, 3.2, 0, Math.PI * 2);
    ctx.fill();
    bCtx.fillStyle = '#efefef';
    bCtx.beginPath();
    bCtx.arc(rx, ry, 3.5, 0, Math.PI * 2);
    bCtx.fill();
  });

  return { albedo, bump };
}

/** Machined brushed gunmetal / industrial steel with oil streaks and fine milling lines */
function makeBrushedMetalCanvases(): { albedo: HTMLCanvasElement; bump: HTMLCanvasElement } {
  const size = 256;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d')!;

  const rng = mulberry32(4127);

  ctx.fillStyle = '#e2e6eb';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Horizontal brushed milling grain
  for (let y = 0; y < size; y++) {
    const shade = 212 + Math.floor(rng() * 38);
    ctx.fillStyle = `rgb(${shade},${shade},${shade + 2})`;
    ctx.fillRect(0, y, size, 1);

    const bShade = 104 + Math.floor(rng() * 52);
    bCtx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
    bCtx.fillRect(0, y, size, 1);
  }

  // Oil stains & subtle pitting
  for (let i = 0; i < 90; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 4 + rng() * 18;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(30,36,42,0.09)' : 'rgba(255,255,255,0.07)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine metallic gouges
  for (let i = 0; i < 36; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 12 + rng() * 44;
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y + (rng() - 0.5) * 10);
    ctx.stroke();

    bCtx.strokeStyle = 'rgba(36,36,36,0.45)';
    bCtx.lineWidth = 1;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + len, y + (rng() - 0.5) * 10);
    bCtx.stroke();
  }

  return { albedo, bump };
}

/** Subtle organic skin micro-texture (soft tonal warmth + ultra-fine pores) */
function makeSkinCanvases(): { albedo: HTMLCanvasElement; bump: HTMLCanvasElement } {
  const size = 128;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d')!;

  const rng = mulberry32(5231);

  ctx.fillStyle = '#f2eeec';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 320; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 1.5 + rng() * 6;
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(220, 180, 175, 0.08)'
        : i % 3 === 1
        ? 'rgba(255, 250, 245, 0.08)'
        : 'rgba(165, 145, 138, 0.06)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    const bv = 112 + Math.floor(rng() * 34);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, y, 2, 2);
  }

  return { albedo, bump };
}

/** Natural hardwood grain for rifle stocks, shotgun pumps & pistol grips */
function makeWoodCanvases(): { albedo: HTMLCanvasElement; bump: HTMLCanvasElement } {
  const size = 256;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d')!;

  const rng = mulberry32(6353);

  ctx.fillStyle = '#ded5cc';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 2) {
    const wave = Math.sin(y * 0.11) * 10 + Math.sin(y * 0.04) * 14;
    const lum = Math.max(176, Math.min(246, Math.round(215 + wave + (rng() - 0.5) * 12)));
    ctx.fillStyle = `rgb(${lum},${Math.max(165, lum - 6)},${Math.max(155, lum - 14)})`;
    ctx.fillRect(0, y, size, 2);

    const bv = Math.max(70, Math.min(190, Math.round(128 + wave * 2.2)));
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(0, y, size, 2);
  }

  // Fine longitudinal grain streaks
  for (let i = 0; i < 90; i++) {
    const x = rng() * size;
    const y = rng() * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(60,36,18,0.16)' : 'rgba(255,245,230,0.14)';
    ctx.fillRect(x, y, 24 + rng() * 80, 1.5);
  }

  return { albedo, bump };
}

/** Stamped military/industrial crate & armor plate texture (tint-safe) */
function makeCrateCanvases(): { albedo: HTMLCanvasElement; bump: HTMLCanvasElement } {
  const size = 256;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d')!;

  const rng = mulberry32(7411);

  ctx.fillStyle = '#dcdcd8';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Gritty painted surface speckle
  for (let i = 0; i < 240; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 3 + rng() * 16;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(40,42,38,0.08)' : 'rgba(255,255,255,0.07)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Recessed reinforced framing ribs
  ctx.strokeStyle = 'rgba(32,36,32,0.34)';
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, size - 24, size - 24);
  bCtx.strokeStyle = '#383838';
  bCtx.lineWidth = 12;
  bCtx.strokeRect(12, 12, size - 24, size - 24);

  // Inner stamped reinforcement X-ribs
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(32, 32);
  ctx.lineTo(size - 32, size - 32);
  ctx.moveTo(size - 32, 32);
  ctx.lineTo(32, size - 32);
  ctx.stroke();

  bCtx.strokeStyle = '#cfcfcf';
  bCtx.lineWidth = 8;
  bCtx.beginPath();
  bCtx.moveTo(32, 32);
  bCtx.lineTo(size - 32, size - 32);
  bCtx.moveTo(size - 32, 32);
  bCtx.lineTo(32, size - 32);
  bCtx.stroke();

  // Corner bolt heads
  [
    [24, 24],
    [size - 24, 24],
    [24, size - 24],
    [size - 24, size - 24],
  ].forEach(([bx, by]) => {
    ctx.fillStyle = 'rgba(255,255,255,0.38)';
    ctx.beginPath();
    ctx.arc(bx, by, 5, 0, Math.PI * 2);
    ctx.fill();
    bCtx.fillStyle = '#f5f5f5';
    bCtx.beginPath();
    bCtx.arc(bx, by, 5.5, 0, Math.PI * 2);
    bCtx.fill();
  });

  return { albedo, bump };
}

// ---------------------------------------------------------------------------
// SINGLETON SURFACE BANK FOR MINIATURES & WEAPONS (ZERO DUPLICATE GPU MEMORY!)
// ---------------------------------------------------------------------------
let cachedSurfaceBank: SurfaceTextureBank | null = null;

export function getSurfaceTextureBank(maxAnisotropy = 4): SurfaceTextureBank {
  if (cachedSurfaceBank) return cachedSurfaceBank;

  const fab = makeFabricCanvases();
  const lth = makeLeatherCanvases();
  const arm = makeArmorCanvases();
  const mtl = makeBrushedMetalCanvases();
  const skn = makeSkinCanvases();
  const wod = makeWoodCanvases();

  cachedSurfaceBank = {
    fabricMap: configureColorTexture(fab.albedo, maxAnisotropy, 3, 3),
    fabricBump: configureDataTexture(fab.bump, maxAnisotropy, 3, 3),
    fabricNormal: configureDataTexture(deriveNormalFromBump(fab.bump, 2.8), maxAnisotropy, 3, 3),
    fabricRoughness: configureDataTexture(deriveRoughnessFromBump(fab.bump, 0.78, 0.98), maxAnisotropy, 3, 3),
    leatherMap: configureColorTexture(lth.albedo, maxAnisotropy, 2, 2),
    leatherBump: configureDataTexture(lth.bump, maxAnisotropy, 2, 2),
    leatherNormal: configureDataTexture(deriveNormalFromBump(lth.bump, 2.6), maxAnisotropy, 2, 2),
    leatherRoughness: configureDataTexture(deriveRoughnessFromBump(lth.bump, 0.56, 0.92), maxAnisotropy, 2, 2),
    armorMap: configureColorTexture(arm.albedo, maxAnisotropy, 2, 2),
    armorBump: configureDataTexture(arm.bump, maxAnisotropy, 2, 2),
    armorNormal: configureDataTexture(deriveNormalFromBump(arm.bump, 2.4), maxAnisotropy, 2, 2),
    armorRoughness: configureDataTexture(deriveRoughnessFromBump(arm.bump, 0.42, 0.96), maxAnisotropy, 2, 2),
    metalMap: configureColorTexture(mtl.albedo, maxAnisotropy, 2, 2),
    metalBump: configureDataTexture(mtl.bump, maxAnisotropy, 2, 2),
    metalNormal: configureDataTexture(deriveNormalFromBump(mtl.bump, 2.2), maxAnisotropy, 2, 2),
    metalRoughness: configureDataTexture(deriveRoughnessFromBump(mtl.bump, 0.34, 0.88), maxAnisotropy, 2, 2),
    skinMap: configureColorTexture(skn.albedo, maxAnisotropy, 2, 2),
    skinBump: configureDataTexture(skn.bump, maxAnisotropy, 2, 2),
    skinNormal: configureDataTexture(deriveNormalFromBump(skn.bump, 1.35), maxAnisotropy, 2, 2),
    woodMap: configureColorTexture(wod.albedo, maxAnisotropy, 2, 1),
    woodBump: configureDataTexture(wod.bump, maxAnisotropy, 2, 1),
    woodNormal: configureDataTexture(deriveNormalFromBump(wod.bump, 2.2), maxAnisotropy, 2, 1),
  };

  return cachedSurfaceBank;
}

// ---------------------------------------------------------------------------
// TERRAIN & ENVIRONMENT TEXTURES
// ---------------------------------------------------------------------------
/** Scatters soft stains and pits over a finished canvas so no two areas wear alike. */
function weather(ctx: CanvasRenderingContext2D, rng: () => number, size: number, count: number) {
  const tones = ['96,42,14', '8,7,6', '8,7,6', '70,60,48'];
  for (let i = 0; i < count; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = size * (0.015 + rng() * 0.075);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const tone = tones[i % tones.length];
    g.addColorStop(0, `rgba(${tone},${0.16 + rng() * 0.2})`);
    g.addColorStop(1, `rgba(${tone},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < count * 5; i++) {
    ctx.fillStyle = rng() < 0.7 ? `rgba(6,5,5,${0.2 + rng() * 0.4})` : `rgba(170,160,145,${rng() * 0.2})`;
    ctx.fillRect(rng() * size, rng() * size, 1 + rng() * 2, 1 + rng() * 2);
  }
}

/** Four deck plates in a 2x2 sheet: tread plate, cracked ferrocrete, riveted patches and a drain grate. */
function makeFloorCanvas(): HTMLCanvasElement {
  const cell = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = cell * 2;
  const ctx = canvas.getContext('2d')!;
  const rng = mulberry32(9001);

  const plate = (cx: number, cy: number, base: string, draw: () => void) => {
    ctx.save();
    ctx.translate(cx * cell, cy * cell);
    ctx.beginPath();
    ctx.rect(0, 0, cell, cell);
    ctx.clip();
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, cell, cell);
    draw();
    weather(ctx, rng, cell, 46);
    // Black, filth-packed joint with a worn bright lip on two sides
    ctx.strokeStyle = '#070808';
    ctx.lineWidth = 11;
    ctx.strokeRect(3, 3, cell - 6, cell - 6);
    ctx.fillStyle = 'rgba(160,158,150,0.2)';
    for (let k = 0; k < 9; k++) {
      ctx.fillRect(10 + rng() * 200, 9, 8 + rng() * 26, 2);
      ctx.fillRect(9, 10 + rng() * 200, 2, 8 + rng() * 26);
    }
    ctx.restore();
  };
  const bolts = (pts: number[][]) =>
    pts.forEach(([x, y]) => {
      ctx.fillStyle = '#0b0c0d';
      ctx.beginPath();
      ctx.arc(x + 1, y + 1, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5c5a55';
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
    });

  plate(0, 0, '#2b2d2f', () => {
    for (let y = 26; y < 236; y += 20) {
      for (let x = 26; x < 236; x += 20) {
        // Tread worn flat where boots have crossed for centuries
        ctx.fillStyle = `rgba(165,165,160,${0.05 + rng() * 0.2})`;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(((x + y) % 40 === 12 ? 1 : -1) * (Math.PI / 4));
        ctx.fillRect(-6, -1.6, 12, 3.2);
        ctx.restore();
      }
    }
    bolts([[20, 20], [236, 20], [20, 236], [236, 236]]);
  });
  plate(1, 0, '#38352f', () => {
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = rng() < 0.5 ? 'rgba(110,104,92,0.16)' : 'rgba(12,11,10,0.3)';
      ctx.fillRect(rng() * cell, rng() * cell, 1 + rng() * 4, 1 + rng() * 4);
    }
    ctx.strokeStyle = '#090807';
    for (let c = 0; c < 6; c++) {
      let x = rng() * cell;
      let y = rng() * cell;
      let a = rng() * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let k = 0; k < 9; k++) {
        a += (rng() - 0.5) * 1.1;
        x += Math.cos(a) * 20;
        y += Math.sin(a) * 20;
        ctx.lineTo(x, y);
      }
      ctx.lineWidth = 1.5 + rng() * 2.5;
      ctx.stroke();
    }
  });
  plate(0, 1, '#27292c', () => {
    [[14, 14, 128, 108, '#33322f'], [120, 96, 124, 146, '#3a2d23'], [26, 138, 82, 96, '#2f3335']].forEach(([x, y, w, h, c]) => {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect((x as number) + 4, (y as number) + 4, w as number, h as number);
      ctx.fillStyle = c as string;
      ctx.fillRect(x as number, y as number, w as number, h as number);
      ctx.strokeStyle = 'rgba(140,130,115,0.25)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x as number, y as number, w as number, h as number);
      const x0 = (x as number) + 10;
      const y0 = (y as number) + 10;
      const x1 = (x as number) + (w as number) - 10;
      const y1 = (y as number) + (h as number) - 10;
      bolts([[x0, y0], [x1, y0], [x0, y1], [x1, y1]]);
    });
  });
  plate(1, 1, '#2a2c2e', () => {
    ctx.fillStyle = '#17181a';
    ctx.fillRect(34, 34, 188, 188);
    for (let y = 44; y < 214; y += 17) {
      ctx.fillStyle = '#040404';
      ctx.fillRect(44, y, 168, 9);
      ctx.fillStyle = 'rgba(150,142,130,0.2)';
      ctx.fillRect(44, y + 9, 168, 2);
    }
    ctx.fillStyle = '#292a2b';
    ctx.fillRect(122, 34, 12, 188);
    bolts([[22, 22], [234, 22], [22, 234], [234, 234]]);
  });
  return canvas;
}

function makeGantryCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const rng = mulberry32(9007);

  ctx.fillStyle = '#3b3a37';
  ctx.fillRect(0, 0, 256, 256);

  // Open mesh grating, clogged with muck in places
  for (let y = 18; y < 242; y += 15) {
    for (let x = 18; x < 242; x += 15) {
      ctx.fillStyle = rng() < 0.12 ? '#1d1813' : '#060606';
      ctx.fillRect(x, y, 10, 10);
    }
  }
  // One bolted repair plate over a rusted-out patch
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(142, 38, 80, 66);
  ctx.fillStyle = '#403025';
  ctx.fillRect(138, 34, 80, 66);
  ctx.fillStyle = '#6d655a';
  [[146, 42], [210, 42], [146, 92], [210, 92]].forEach(([x, y]) => ctx.fillRect(x - 2, y - 2, 5, 5));

  // Welded walkway frame, paint gone at the edges
  ctx.strokeStyle = '#57524a';
  ctx.lineWidth = 14;
  ctx.strokeRect(6, 6, 244, 244);
  ctx.strokeStyle = 'rgba(0,0,0,0.7)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1, 1, 254, 254);
  weather(ctx, rng, 256, 60);
  return canvas;
}

/** Ribbed wall bay with a pointed-arch recess, vent slats, rivets and centuries of rust. */
function makeBulkheadCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const rng = mulberry32(9012);
  ctx.scale(2, 2);

  ctx.fillStyle = '#35342f';
  ctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 32) {
    ctx.fillStyle = x % 64 === 0 ? '#403e38' : '#2a2926';
    ctx.fillRect(x, 0, 28, 256);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x + 28, 0, 4, 256);
  }

  // Three pointed arches: buttress, shadowed recess, slats
  const arch = (cx: number, half: number, top: number, bottom: number) => {
    ctx.beginPath();
    ctx.moveTo(cx - half, bottom);
    ctx.lineTo(cx - half, top + half * 1.3);
    ctx.quadraticCurveTo(cx - half * 0.85, top + half * 0.35, cx, top);
    ctx.quadraticCurveTo(cx + half * 0.85, top + half * 0.35, cx + half, top + half * 1.3);
    ctx.lineTo(cx + half, bottom);
    ctx.closePath();
  };
  [48, 128, 208].forEach((cx) => {
    ctx.fillStyle = '#4b483f';
    arch(cx, 35, 32, 200);
    ctx.fill();
    ctx.fillStyle = '#0c0c0c';
    arch(cx, 27, 46, 194);
    ctx.fill();
    ctx.save();
    ctx.clip();
    for (let y = 62; y < 194; y += 13) {
      ctx.fillStyle = '#23221f';
      ctx.fillRect(cx - 27, y, 54, 7);
      ctx.fillStyle = 'rgba(150,140,120,0.16)';
      ctx.fillRect(cx - 27, y, 54, 1.4);
    }
    ctx.restore();
    ctx.fillStyle = '#4b483f';
    ctx.fillRect(cx - 2.5, 46, 5, 148);
  });
  ctx.fillStyle = '#6a6354';
  for (let x = 12; x < 250; x += 16) {
    [25, 205].forEach((y) => {
      ctx.beginPath();
      ctx.arc(x, y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Kick plate: hazard paint worn down to traces
  ctx.fillStyle = '#2a2723';
  ctx.fillRect(0, 212, 256, 44);
  for (let x = -64; x < 320; x += 34) {
    ctx.fillStyle = 'rgba(148,98,28,0.6)';
    ctx.beginPath();
    ctx.moveTo(x, 256);
    ctx.lineTo(x + 17, 256);
    ctx.lineTo(x + 42, 214);
    ctx.lineTo(x + 25, 214);
    ctx.closePath();
    ctx.fill();
  }
  for (let i = 0; i < 150; i++) {
    ctx.fillStyle = rng() < 0.6 ? 'rgba(34,30,26,0.9)' : 'rgba(84,38,16,0.6)';
    ctx.fillRect(rng() * 256, 212 + rng() * 44, 2 + rng() * 9, 1 + rng() * 6);
  }
  ctx.fillStyle = '#1b1a18';
  ctx.fillRect(0, 0, 256, 17);

  // Rust weeping from every rivet and ledge
  for (let i = 0; i < 90; i++) {
    const x = rng() * 256;
    const y = rng() < 0.5 ? 25 : rng() * 190;
    const len = 20 + rng() * 90;
    const g = ctx.createLinearGradient(0, y, 0, y + len);
    const tone = rng() < 0.6 ? '104,44,16' : '8,7,6';
    g.addColorStop(0, `rgba(${tone},0.6)`);
    g.addColorStop(1, `rgba(${tone},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x, y, 1 + rng() * 5, len);
  }
  weather(ctx, rng, 256, 70);
  return canvas;
}

/** Hazard striping with most of the paint scraped, chipped or rusted away. */
function makeHazardCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const rng = mulberry32(9044);
  ctx.save();
  ctx.scale(2, 2);

  ctx.fillStyle = '#a06c1c';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#121212';
  for (let i = -128; i < 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 16, 0);
    ctx.lineTo(i - 48, 128);
    ctx.lineTo(i - 64, 128);
    ctx.closePath();
    ctx.fill();
  }
  // Chips down to bare or rusted metal, clustered so some stretches stay legible
  for (let c = 0; c < 26; c++) {
    const cx = rng() * 128;
    const cy = rng() * 128;
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = rng() < 0.55 ? '#2b2723' : rng() < 0.5 ? '#4a2412' : '#55514a';
      ctx.fillRect(cx + (rng() - 0.5) * 22, cy + (rng() - 0.5) * 18, 1 + rng() * 6, 0.8 + rng() * 3.5);
    }
  }
  ctx.restore();
  weather(ctx, rng, 256, 60);
  return canvas;
}

function makePipeCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const rng = mulberry32(9055);

  ctx.fillStyle = '#54402f';
  ctx.fillRect(0, 0, 256, 256);

  // Ribbed conduit rings with corroded lips
  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = '#1f1812';
    ctx.fillRect(0, y, 256, 6);
    ctx.fillStyle = 'rgba(190, 140, 96, 0.14)';
    ctx.fillRect(0, y + 6, 256, 3);
  }

  // Patina, scale and corrosion blotches
  for (let i = 0; i < 130; i++) {
    ctx.fillStyle = i % 4 === 0 ? 'rgba(40, 74, 58, 0.22)' : i % 4 === 1 ? 'rgba(14, 11, 9, 0.35)' : 'rgba(112, 46, 18, 0.26)';
    ctx.beginPath();
    ctx.ellipse(rng() * 256, rng() * 256, 5 + rng() * 20, 3 + rng() * 9, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  weather(ctx, rng, 256, 60);
  return canvas;
}

/** Black sheet with sparse lit windows, for the emissive skin of the distant hive spires. */
function makeHiveWindowsCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const rng = mulberry32(9099);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 8; y < 250; y += 9) {
    if (rng() < 0.45) continue; // whole decks without power
    let lit = false;
    for (let x = 6; x < 250; x += 5) {
      lit = rng() < (lit ? 0.55 : 0.035); // lights come in occupied clusters
      if (!lit) continue;
      const v = 0.15 + rng() * 0.6;
      ctx.fillStyle = rng() < 0.12 ? `rgba(120,255,190,${v})` : `rgba(255,190,110,${v})`;
      ctx.fillRect(x, y, 1.4, 2.6);
    }
  }
  return canvas;
}

function makeSignageCanvas(
  topText = 'SECTOR 14',
  bottomText = 'SUMP HAZARD',
  borderHex = '#d48d1e'
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const rng = mulberry32(9066);

  ctx.fillStyle = '#23282e';
  ctx.fillRect(0, 0, 256, 128);

  // Warning border
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 240, 112);

  // Stencil text
  ctx.fillStyle = '#e6b450';
  ctx.font = 'bold 30px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(topText, 128, 60);
  ctx.fillStyle = borderHex;
  ctx.font = 'bold 18px monospace';
  ctx.fillText(bottomText, 128, 96);

  // Weathered grime streaks
  for (let i = 0; i < 35; i++) {
    ctx.fillStyle = 'rgba(16, 12, 10, 0.32)';
    ctx.fillRect(rng() * 256, rng() * 128, 12, 24);
  }

  return canvas;
}

function makeSumpCanvas(sumpHex: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const rng = mulberry32(9077);
  const col = new THREE.Color(sumpHex);
  const darkCol = col.clone().multiplyScalar(0.28);

  ctx.fillStyle = `#${darkCol.getHexString()}`;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 110; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const r = 5 + rng() * 24;
    const grad = ctx.createRadialGradient(x, y, 1, x, y, r);
    grad.addColorStop(
      0,
      `rgba(${Math.round(col.r * 255)}, ${Math.round(col.g * 255)}, ${Math.round(col.b * 255)}, 0.65)`
    );
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Scum and crust floating on the liquor, so the glow only shows through the cracks
  for (let i = 0; i < 60; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const r = 8 + rng() * 26;
    ctx.fillStyle = `rgba(9,8,6,${0.35 + rng() * 0.45})`;
    ctx.beginPath();
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2;
      const rr = r * (0.55 + rng() * 0.5);
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.fill();
  }

  return canvas;
}

function makeBaseCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const rng = mulberry32(9088);

  ctx.fillStyle = '#22272f';
  ctx.fillRect(0, 0, 128, 128);

  // Micro-grit texture on miniature base deck
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(rng() * 128, rng() * 128, 4, 4);
  }

  ctx.strokeStyle = '#3b4450';
  ctx.lineWidth = 3;
  for (let i = 16; i < 128; i += 24) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }
  return canvas;
}

export function createProceduralTextures(
  maxAnisotropy: number,
  sumpColor = 0x39ff14,
  signage?: { top: string; bottom: string; borderHex: string }
): ProceduralTextureSet {
  const floorCanvas = makeFloorCanvas();
  const gantryCanvas = makeGantryCanvas();
  const bulkheadCanvas = makeBulkheadCanvas();
  const hazardCanvas = makeHazardCanvas();
  const sumpCanvas = makeSumpCanvas(sumpColor);
  const baseCanvas = makeBaseCanvas();
  const pipeCanvas = makePipeCanvas();
  const signageCanvas = makeSignageCanvas(
    signage?.top,
    signage?.bottom,
    signage?.borderHex
  );
  const metalC = makeBrushedMetalCanvases();
  const crateC = makeCrateCanvases();
  const fabricC = makeFabricCanvases();

  const floorAlbedo = configureColorTexture(floorCanvas, maxAnisotropy, 1, 1);
  const floorBump = configureDataTexture(deriveBumpFromCanvas(floorCanvas, 1.5), maxAnisotropy, 1, 1);
  const gantryAlbedo = configureColorTexture(gantryCanvas, maxAnisotropy, 1, 1);
  const gantryBump = configureDataTexture(deriveBumpFromCanvas(gantryCanvas, 1.6), maxAnisotropy, 1, 1);
  const bulkheadAlbedo = configureColorTexture(bulkheadCanvas, maxAnisotropy, 1, 1);
  const bulkheadBump = configureDataTexture(
    deriveBumpFromCanvas(bulkheadCanvas, 1.5),
    maxAnisotropy,
    1,
    1
  );
  const hazardAlbedo = configureColorTexture(hazardCanvas, maxAnisotropy, 2, 1);
  const hazardBump = configureDataTexture(deriveBumpFromCanvas(hazardCanvas, 1.25), maxAnisotropy, 2, 1);
  const sumpAlbedo = configureColorTexture(sumpCanvas, maxAnisotropy, 1, 1);
  const hiveWindows = configureColorTexture(makeHiveWindowsCanvas(), maxAnisotropy, 2, 2);
  const baseAlbedo = configureColorTexture(baseCanvas, maxAnisotropy, 1, 1);
  const baseBump = configureDataTexture(deriveBumpFromCanvas(baseCanvas, 1.4), maxAnisotropy, 1, 1);
  const pipeAlbedo = configureColorTexture(pipeCanvas, maxAnisotropy, 1, 3);
  const pipeBump = configureDataTexture(deriveBumpFromCanvas(pipeCanvas, 1.45), maxAnisotropy, 1, 3);
  const signageAlbedo = configureColorTexture(signageCanvas, maxAnisotropy, 1, 1);
  const metalAlbedo = configureColorTexture(metalC.albedo, maxAnisotropy, 2, 2);
  const metalBump = configureDataTexture(metalC.bump, maxAnisotropy, 2, 2);
  const crateAlbedo = configureColorTexture(crateC.albedo, maxAnisotropy, 1, 1);
  const crateBump = configureDataTexture(crateC.bump, maxAnisotropy, 1, 1);
  const fabricAlbedo = configureColorTexture(fabricC.albedo, maxAnisotropy, 2, 2);
  const fabricBump = configureDataTexture(fabricC.bump, maxAnisotropy, 2, 2);

  // Prime singleton surface bank with renderer's maxAnisotropy
  getSurfaceTextureBank(maxAnisotropy);

  return {
    floorAlbedo,
    floorBump,
    gantryAlbedo,
    gantryBump,
    bulkheadAlbedo,
    bulkheadBump,
    hazardAlbedo,
    hazardBump,
    sumpAlbedo,
    hiveWindows,
    baseAlbedo,
    baseBump,
    pipeAlbedo,
    pipeBump,
    signageAlbedo,
    metalAlbedo,
    metalBump,
    crateAlbedo,
    crateBump,
    fabricAlbedo,
    fabricBump,
    dispose() {
      floorAlbedo.dispose();
      floorBump.dispose();
      gantryAlbedo.dispose();
      gantryBump.dispose();
      bulkheadAlbedo.dispose();
      bulkheadBump.dispose();
      hazardAlbedo.dispose();
      hazardBump.dispose();
      sumpAlbedo.dispose();
      hiveWindows.dispose();
      baseAlbedo.dispose();
      baseBump.dispose();
      pipeAlbedo.dispose();
      pipeBump.dispose();
      signageAlbedo.dispose();
      metalAlbedo.dispose();
      metalBump.dispose();
      crateAlbedo.dispose();
      crateBump.dispose();
      fabricAlbedo.dispose();
      fabricBump.dispose();
    },
  };
}
