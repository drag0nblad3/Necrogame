import * as THREE from 'three';
import { ArenaBlueprint, ArenaTile, SectorBiomeId } from '../types/game';

/**
 * Surface decay for the battlefield: a painted stain map unique to each board, a shader
 * layer of rust, soot and wet patches shared by all terrain materials, and wall decals.
 * Everything is a texture lookup on geometry that is already drawn, so it adds no triangles.
 */

type Rng = () => number;

export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function tileRng(tile: ArenaTile, seed: number, salt = 0): Rng {
  return seededRng((tile.x * 73856093) ^ (tile.z * 19349663) ^ (seed * 83492791) ^ (salt * 2654435761));
}

interface BiomeDecay {
  rust: [number, number, number]; // corrosion colour (linear 0..1)
  rustAmount: number;
  wetness: number; // share of deck left slick with oil, slime or condensation
  stain: string; // seepage painted around walls and sumps, as "r,g,b"
}

const BIOME_DECAY: Record<SectorBiomeId, BiomeDecay> = {
  slag_foundry: { rust: [0.075, 0.024, 0.009], rustAmount: 0.8, wetness: 0.25, stain: '30,16,9' },
  sump_docks: { rust: [0.052, 0.027, 0.011], rustAmount: 0.95, wetness: 0.95, stain: '22,38,18' },
  underhive_bazaar: { rust: [0.078, 0.032, 0.012], rustAmount: 0.8, wetness: 0.4, stain: '40,27,13' },
  fungal_warren: { rust: [0.026, 0.036, 0.02], rustAmount: 0.9, wetness: 0.85, stain: '14,36,32' },
  promethium_refinery: { rust: [0.064, 0.031, 0.01], rustAmount: 0.8, wetness: 0.75, stain: '24,19,9' },
  archeotech_vault: { rust: [0.04, 0.026, 0.016], rustAmount: 0.6, wetness: 0.4, stain: '18,20,28' },
};

const decayFor = (id?: SectorBiomeId): BiomeDecay => BIOME_DECAY[id ?? 'promethium_refinery'];

/** Tileable noise: R = broad blotches, G = fine grit, B = narrow vertical runs. */
function makeNoiseTexture(): THREE.DataTexture {
  const size = 256;
  const rng = seededRng(4711);
  const lattice = (cells: number): Float32Array => Float32Array.from({ length: cells * cells }, () => rng());
  const sample = (g: Float32Array, cells: number, u: number, v: number): number => {
    const x = u * cells;
    const y = v * cells;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = (x - x0) ** 2 * (3 - 2 * (x - x0));
    const fy = (y - y0) ** 2 * (3 - 2 * (y - y0));
    const at = (i: number, j: number) => g[((j + cells) % cells) * cells + ((i + cells) % cells)];
    const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * fx;
    const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * fx;
    return top + (bottom - top) * fy;
  };
  const broad = [4, 8, 16, 32].map((c) => ({ c, g: lattice(c) }));
  const fine = [32, 64, 128].map((c) => ({ c, g: lattice(c) }));
  const fbm = (octaves: { c: number; g: Float32Array }[], u: number, v: number): number => {
    let sum = 0;
    let amp = 1;
    let norm = 0;
    for (const o of octaves) {
      sum += sample(o.g, o.c, u, v) * amp;
      norm += amp;
      amp *= 0.55;
    }
    return sum / norm;
  };
  const columns = Float32Array.from({ length: size }, () => rng());
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const r = fbm(broad, u, v);
      const i = (y * size + x) * 4;
      const run = columns[x] * 0.45 + columns[(x + 1) % size] * 0.25 + r * 0.3;
      data[i] = Math.min(255, Math.max(0, ((r - 0.5) * 1.9 + 0.5) * 255));
      data[i + 1] = Math.min(255, Math.max(0, ((fbm(fine, u, v) - 0.5) * 1.8 + 0.5) * 255));
      data[i + 2] = run * 255;
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

const isBlocked = (t?: ArenaTile): boolean => t?.type === 'blocked';

/** Paints this board's history onto one transparent sheet: seepage, soot, oil, blood and drag marks. */
function paintStainMap(arena: ArenaBlueprint): HTMLCanvasElement {
  const px = Math.floor(Math.min(48, 1024 / Math.max(arena.width, arena.depth)));
  const canvas = document.createElement('canvas');
  canvas.width = arena.width * px;
  canvas.height = arena.depth * px;
  const ctx = canvas.getContext('2d')!;
  const rng = seededRng(arena.seed ^ 0x51ab);
  const { stain, wetness } = decayFor(arena.biomeId);
  const at = (x: number, z: number): ArenaTile | undefined =>
    x < 0 || z < 0 || x >= arena.width || z >= arena.depth ? undefined : arena.tiles[z * arena.width + x];

  const blob = (x: number, y: number, r: number, rgb: string, alpha: number, squash = 1, rot = 0) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(1, squash);
    const g = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r);
    g.addColorStop(0, `rgba(${rgb},${alpha})`);
    g.addColorStop(0.6, `rgba(${rgb},${alpha * 0.7})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
  };

  // A puddle made of overlapping lobes with satellite drops, so it never reads as a circle
  const spill = (x: number, y: number, r: number, rgb: string, alpha: number) => {
    for (let i = 0; i < 6; i++) {
      const a = rng() * Math.PI * 2;
      blob(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, r * (0.45 + rng() * 0.5), rgb, alpha * 0.6, 0.6 + rng() * 0.4, a);
    }
    ctx.fillStyle = `rgba(${rgb},${alpha})`;
    for (let i = 0; i < 9; i++) {
      const a = rng() * Math.PI * 2;
      const dist = r * (0.8 + rng() * 0.8);
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * dist, y + Math.sin(a) * dist, px * (0.015 + rng() * 0.035), 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const smear = (x: number, y: number, angle: number, length: number, width: number, rgb: string, alpha: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    for (let i = 0; i < 7; i++) {
      const off = (i / 6 - 0.5) * width;
      const end = length * (0.55 + rng() * 0.45);
      const g = ctx.createLinearGradient(0, 0, end, 0);
      g.addColorStop(0, `rgba(${rgb},${alpha})`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(0, off, end, width / 8 + rng() * 1.5);
    }
    ctx.restore();
  };

  for (const t of arena.tiles) {
    const cx = (t.x + 0.5) * px;
    const cy = (t.z + 0.5) * px;

    // Uneven wear: neighbouring plates are never the same shade
    const shade = rng();
    if (shade < 0.45) {
      ctx.fillStyle = `rgba(8,7,6,${0.1 + shade * 0.5})`;
      ctx.fillRect(t.x * px, t.z * px, px, px);
    }

    if (t.type === 'sump') {
      for (let i = 0; i < 6; i++) {
        blob(cx + (rng() - 0.5) * px * 1.5, cy + (rng() - 0.5) * px * 1.5, px * (0.4 + rng() * 0.4), stain, 0.55);
      }
      continue;
    }
    if (isBlocked(t)) continue;

    // Filth gathers in corners and along the foot of every wall and raised deck
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nb = at(t.x + dx, t.z + dz);
      if (!nb || !(isBlocked(nb) || nb.elevation > t.elevation)) continue;
      const depth = px * (0.34 + rng() * 0.2);
      const ex = cx + dx * px * 0.5;
      const ey = cy + dz * px * 0.5;
      const g = ctx.createLinearGradient(ex, ey, ex - dx * depth, ey - dz * depth);
      g.addColorStop(0, 'rgba(5,4,3,0.82)');
      g.addColorStop(0.45, `rgba(${stain},0.46)`);
      g.addColorStop(1, `rgba(${stain},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(t.x * px, t.z * px, px, px);
      if (rng() < 0.6) {
        const along = (rng() - 0.5) * px * 0.8;
        blob(ex + (dz ? along : 0), ey + (dx ? along : 0), px * (0.2 + rng() * 0.28), stain, 0.6);
      }
    }

    if (t.propType === 'rubble') {
      for (let i = 0; i < 5; i++) {
        blob(cx + (rng() - 0.5) * px, cy + (rng() - 0.5) * px, px * (0.35 + rng() * 0.35), '46,42,36', 0.4);
      }
    }
    // Chalked corner marks where gangers have learned there is something to duck behind
    if (t.cover === 'half') {
      ctx.strokeStyle = 'rgba(206,190,150,0.85)';
      ctx.lineWidth = px * 0.06;
      const r = px * 0.42;
      const arm = px * 0.2;
      for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        ctx.beginPath();
        ctx.moveTo(cx + sx * r, cy + sy * (r - arm));
        ctx.lineTo(cx + sx * r, cy + sy * r);
        ctx.lineTo(cx + sx * (r - arm), cy + sy * r);
        ctx.stroke();
      }
    }
    if (t.propType === 'fuel_barrel') spill(cx, cy, px * 0.42, '6,5,8', 0.75);

    const roll = rng();
    const ox = cx + (rng() - 0.5) * px * 0.6;
    const oy = cy + (rng() - 0.5) * px * 0.6;
    if (roll < 0.05 + wetness * 0.07) {
      spill(ox, oy, px * (0.2 + rng() * 0.22), '7,7,8', 0.72);
    } else if (roll < 0.2) {
      blob(ox, oy, px * (0.35 + rng() * 0.4), '10,8,7', 0.6, 0.7 + rng() * 0.3, rng() * 3);
    } else if (roll < 0.245) {
      // Old blood, dried brown: a pool and the track where something was dragged off
      spill(ox, oy, px * (0.13 + rng() * 0.13), '52,9,6', 0.72);
      if (rng() < 0.6) smear(ox, oy, rng() * Math.PI * 2, px * (0.7 + rng() * 0.9), px * 0.2, '50,10,7', 0.5);
    } else if (roll < 0.36) {
      // Stress cracks
      ctx.strokeStyle = 'rgba(3,3,3,0.75)';
      for (let c = 0; c < 3; c++) {
        ctx.lineWidth = Math.max(0.8, px * (0.02 + rng() * 0.015));
        ctx.beginPath();
        let x = ox;
        let y = oy;
        let a = rng() * Math.PI * 2;
        ctx.moveTo(x, y);
        for (let k = 0; k < 6; k++) {
          a += (rng() - 0.5) * 1.3;
          x += Math.cos(a) * px * 0.12;
          y += Math.sin(a) * px * 0.12;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    } else if (roll < 0.43) {
      smear(ox, oy, rng() < 0.5 ? 0 : Math.PI / 2, px * 1.1, px * 0.3, '9,8,7', 0.45); // skid and drag marks
    }
  }
  return canvas;
}

export interface GrimeLayer {
  /**
   * Adds rust, soot and damp to a terrain material. `deck` also applies this board's stain map;
   * `roof` blackens upward faces above head height.
   */
  apply: <T extends THREE.MeshStandardMaterial>(
    mat: T,
    opts?: { deck?: boolean; amount?: number; roof?: boolean }
  ) => T;
  decalTexture: THREE.CanvasTexture;
  dispose: () => void;
}

export function createGrimeLayer(arena: ArenaBlueprint, boardW: number, boardD: number): GrimeLayer {
  const decay = decayFor(arena.biomeId);
  const noise = makeNoiseTexture();
  const stains = new THREE.CanvasTexture(paintStainMap(arena));
  stains.colorSpace = THREE.SRGBColorSpace;
  stains.anisotropy = 4;
  const decalTexture = new THREE.CanvasTexture(paintDecalAtlas());
  decalTexture.colorSpace = THREE.SRGBColorSpace;
  decalTexture.anisotropy = 4;

  const shared = {
    uGrimeNoise: { value: noise },
    uGrimeStains: { value: stains },
    uGrimeBoard: { value: new THREE.Vector2(boardW, boardD) },
    uGrimeRust: { value: new THREE.Vector3(...decay.rust) },
    uGrimeRustAmount: { value: decay.rustAmount },
    uGrimeWet: { value: decay.wetness },
  };

  return {
    decalTexture,
    apply(mat, { deck = false, amount = 1, roof = false } = {}) {
      mat.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, shared, { uGrimeAmount: { value: amount }, uGrimeRoof: { value: roof ? 1 : 0 } });
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vGrimePos;\nvarying vec3 vGrimeNormal;')
          .replace(
            '#include <project_vertex>',
            `#include <project_vertex>
            vGrimePos = (modelMatrix * vec4(transformed, 1.0)).xyz;
            vGrimeNormal = mat3(modelMatrix) * objectNormal;`
          );
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            /* glsl */ `#include <common>
            varying vec3 vGrimePos;
            varying vec3 vGrimeNormal;
            uniform sampler2D uGrimeNoise;
            uniform sampler2D uGrimeStains;
            uniform vec2 uGrimeBoard;
            uniform vec3 uGrimeRust;
            uniform float uGrimeRustAmount;
            uniform float uGrimeWet;
            uniform float uGrimeAmount;
            uniform float uGrimeRoof;`
          )
          .replace(
            '#include <map_fragment>',
            /* glsl */ `#include <map_fragment>
            vec3 gN = abs(normalize(vGrimeNormal));
            float gUp = smoothstep(0.55, 0.8, gN.y);
            vec2 gUv = gN.y > 0.6 ? vGrimePos.xz : vec2(vGrimePos.x + vGrimePos.z, vGrimePos.y);
            vec3 gBroad = texture2D(uGrimeNoise, gUv * 0.047).rgb;
            vec3 gFine = texture2D(uGrimeNoise, gUv * 0.29 + 0.37).rgb;
            float gRun = texture2D(uGrimeNoise, vec2((vGrimePos.x + vGrimePos.z) * 0.13, vGrimePos.y * 0.03)).b;

            // Soot in broad uneven patches
            float gSoot = smoothstep(0.34, 0.86, gBroad.r * 0.55 + gFine.r * 0.45) * uGrimeAmount;
            diffuseColor.rgb *= mix(1.0, 0.42, gSoot);

            // Corrosion eating through in scabs, bleeding down vertical faces
            float gScab = smoothstep(0.52, 0.86, gFine.r * 0.4 + gBroad.r * 0.45 + gFine.g * 0.25) * mix(1.0, 0.5, gUp);
            float gBleed = (1.0 - gUp) * smoothstep(0.5, 0.78, gRun) * (0.35 + gFine.r * 0.5);
            float gRust = clamp((gScab + gBleed) * uGrimeRustAmount * uGrimeAmount, 0.0, 0.78);
            diffuseColor.rgb = mix(diffuseColor.rgb, uGrimeRust * (0.4 + gFine.g * 1.1), gRust);

            // Splash line: muck thrown up the foot of every wall
            float gFoot = (1.0 - gUp) * smoothstep(0.75 + gBroad.r * 0.5, 0.0, vGrimePos.y) * uGrimeAmount;
            diffuseColor.rgb *= mix(1.0, 0.3, gFoot);

            float gWet = 0.0;
            ${
              deck
                ? /* glsl */ `
            vec2 gBoardUv = vec2(vGrimePos.x / uGrimeBoard.x + 0.5, 0.5 - vGrimePos.z / uGrimeBoard.y);
            vec4 gStain = texture2D(uGrimeStains, gBoardUv);
            diffuseColor.rgb = mix(diffuseColor.rgb, gStain.rgb, gStain.a * gUp);
            gRust *= 1.0 - gStain.a;
            // Boot-worn metal keeps walkable floor paler than the wall tops around it
            diffuseColor.rgb *= 1.0 + 0.45 * gUp;
            gWet = gUp * uGrimeWet * smoothstep(0.6, 0.72, gBroad.r * 0.75 + gFine.r * 0.25);
            diffuseColor.rgb *= 1.0 - gWet * 0.5;`
                : /* glsl */ `
            // Nobody walks on wall tops: soot blacks them out so they never read as floor
            float gRoof = gUp * smoothstep(1.2, 1.5, vGrimePos.y) * uGrimeRoof;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.333))) * 0.32, gRoof);`
            }`
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `#include <roughnessmap_fragment>
            roughnessFactor = mix(max(roughnessFactor, 0.55 + max(gSoot, gRust) * 0.4), 0.36, gWet);`
          )
          .replace(
            '#include <metalnessmap_fragment>',
            `#include <metalnessmap_fragment>
            metalnessFactor *= 1.0 - max(gRust, gSoot * 0.6) * 0.85;${
              deck ? '' : '\n            metalnessFactor *= 1.0 - gRoof;\n            roughnessFactor = mix(roughnessFactor, 1.0, gRoof);'
            }`
          );
      };
      mat.customProgramCacheKey = () => (deck ? 'grime-deck' : 'grime');
      return mat;
    },
    dispose() {
      noise.dispose();
      stains.dispose();
      decalTexture.dispose();
    },
  };
}

// ---------------------------------------------------------------------------
// WALL DECALS
// ---------------------------------------------------------------------------
export const DECAL_GRID = 4;
export type DecalId =
  | 'blood' | 'bloodRun' | 'scorch' | 'bullets'
  | 'tagEye' | 'tagTeeth' | 'tagSkull' | 'tally'
  | 'poster' | 'posterTorn' | 'rustRun' | 'oilRun'
  | 'slimeRun' | 'stencil' | 'cracks' | 'handprint';

export const DECAL_CELLS: Record<DecalId, number> = {
  blood: 0, bloodRun: 1, scorch: 2, bullets: 3,
  tagEye: 4, tagTeeth: 5, tagSkull: 6, tally: 7,
  poster: 8, posterTorn: 9, rustRun: 10, oilRun: 11,
  slimeRun: 12, stencil: 13, cracks: 14, handprint: 15,
};

function paintDecalAtlas(): HTMLCanvasElement {
  const c = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = c * DECAL_GRID;
  const ctx = canvas.getContext('2d')!;
  const rng = seededRng(90210);

  const cell = (id: DecalId, draw: () => void) => {
    const i = DECAL_CELLS[id];
    ctx.save();
    ctx.translate((i % DECAL_GRID) * c, Math.floor(i / DECAL_GRID) * c);
    ctx.beginPath();
    ctx.rect(2, 2, c - 4, c - 4);
    ctx.clip();
    draw();
    ctx.restore();
  };
  const dot = (x: number, y: number, r: number) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  const splat = (x: number, y: number, r: number) => {
    for (let i = 0; i < 9; i++) dot(x + (rng() - 0.5) * r, y + (rng() - 0.5) * r, r * (0.3 + rng() * 0.35));
    for (let i = 0; i < 34; i++) {
      const a = rng() * Math.PI * 2;
      const dist = r * (0.8 + rng() * 1.3);
      dot(x + Math.cos(a) * dist, y + Math.sin(a) * dist, 0.8 + rng() * 3);
    }
  };
  const runs = (rgb: string, alpha: number, count: number) => {
    for (let i = 0; i < count; i++) {
      const x = 14 + rng() * 100;
      const len = 40 + rng() * 80;
      const g = ctx.createLinearGradient(0, 4, 0, 4 + len);
      g.addColorStop(0, `rgba(${rgb},${alpha})`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x, 4, 1.5 + rng() * 6, len);
    }
  };
  const paint = (colour: string, width: number) => {
    ctx.strokeStyle = colour;
    ctx.fillStyle = colour;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  };
  const line = (...pts: number[]) => {
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.stroke();
  };
  // Eats holes in fresh paint so it looks years old
  const wear = (amount: number) => {
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < amount; i++) {
      ctx.fillStyle = `rgba(0,0,0,${0.3 + rng() * 0.7})`;
      ctx.fillRect(rng() * c, rng() * c, 1 + rng() * 5, 1 + rng() * 4);
    }
    ctx.globalCompositeOperation = 'source-over';
  };

  cell('blood', () => {
    ctx.fillStyle = 'rgba(64,9,6,0.9)';
    splat(64, 58, 24);
    runs('58,9,6', 0.7, 5);
  });
  cell('bloodRun', () => {
    runs('60,8,6', 0.85, 14);
  });
  cell('scorch', () => {
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
    g.addColorStop(0, 'rgba(4,3,3,0.95)');
    g.addColorStop(0.5, 'rgba(8,6,5,0.65)');
    g.addColorStop(1, 'rgba(10,8,7,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, c, c);
  });
  cell('bullets', () => {
    for (let i = 0; i < 11; i++) {
      const x = 16 + i * 9 + rng() * 6;
      const y = 48 + rng() * 34;
      ctx.fillStyle = 'rgba(150,145,138,0.55)';
      dot(x, y, 4.6 + rng() * 2);
      ctx.fillStyle = 'rgba(4,4,4,0.95)';
      dot(x + 0.4, y + 0.4, 2.8);
    }
  });
  cell('tagEye', () => {
    // Crude staring eye with lashes: deliberately not an arrow, so it never looks like a hint
    paint('rgba(140,46,26,0.8)', 7);
    line(14, 66, 40, 44, 66, 38, 92, 46, 114, 66, 90, 86, 64, 92, 38, 86, 14, 66);
    dot(64, 65, 13);
    line(36, 34, 28, 20);
    line(64, 26, 64, 10);
    line(92, 34, 100, 20);
    wear(170);
  });
  cell('tagTeeth', () => {
    paint('rgba(178,162,58,0.75)', 6);
    line(12, 50, 26, 78, 40, 50, 54, 78, 68, 50, 82, 78, 96, 50, 114, 78);
    line(12, 50, 114, 46);
    wear(170);
  });
  cell('tagSkull', () => {
    paint('rgba(188,182,168,0.75)', 5);
    dot(64, 52, 30);
    ctx.fillRect(48, 72, 32, 24);
    ctx.globalCompositeOperation = 'destination-out';
    dot(52, 54, 8);
    dot(76, 54, 8);
    ctx.fillRect(61, 66, 6, 9);
    [54, 62, 70].forEach((x) => ctx.fillRect(x, 82, 3, 16));
    ctx.globalCompositeOperation = 'source-over';
    wear(190);
  });
  cell('tally', () => {
    paint('rgba(170,164,150,0.8)', 3);
    for (let g = 0; g < 4; g++) {
      const ox = 14 + (g % 2) * 54;
      const oy = 24 + Math.floor(g / 2) * 46;
      for (let k = 0; k < 4; k++) line(ox + k * 9, oy + rng() * 4, ox + k * 9 + 2, oy + 30 + rng() * 4);
      line(ox - 4, oy + 24, ox + 34, oy + 6);
    }
    wear(80);
  });
  const poster = (torn: boolean) => {
    ctx.fillStyle = '#7d6c4c';
    ctx.fillRect(28, 12, 72, 104);
    ctx.fillStyle = '#4c1712';
    ctx.fillRect(34, 18, 60, 62);
    ctx.fillStyle = '#b39a68';
    dot(64, 44, 15);
    ctx.fillRect(55, 52, 18, 16);
    ctx.fillStyle = '#1b1310';
    dot(58, 45, 4);
    dot(70, 45, 4);
    for (let i = 0; i < 3; i++) ctx.fillRect(36, 87 + i * 9, 56 - i * 10, 4);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(24,17,10,${rng() * 0.4})`;
      ctx.fillRect(28 + rng() * 70, 12 + rng() * 100, 3 + rng() * 12, 2 + rng() * 9);
    }
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    if (torn) {
      ctx.moveTo(22, 122);
      for (let x = 22; x <= 108; x += 9) ctx.lineTo(x, 66 + rng() * 26 - (x - 22) * 0.25);
      ctx.lineTo(108, 122);
    } else {
      ctx.moveTo(74, 122);
      for (let k = 0; k <= 5; k++) ctx.lineTo(74 + k * 6, 116 - k * 9 + rng() * 6);
      ctx.lineTo(106, 122);
    }
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  };
  cell('poster', () => poster(false));
  cell('posterTorn', () => poster(true));
  cell('rustRun', () => runs('58,24,9', 0.75, 16));
  cell('oilRun', () => runs('6,6,7', 0.9, 12));
  cell('slimeRun', () => runs('30,44,16', 0.75, 14));
  cell('stencil', () => {
    ctx.fillStyle = 'rgba(176,168,146,0.65)';
    ctx.font = 'bold 58px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('XIII', 64, 80);
    wear(230);
  });
  cell('cracks', () => {
    paint('rgba(3,3,3,0.9)', 2.2);
    for (let b = 0; b < 7; b++) {
      let x = 64;
      let y = 64;
      let a = (b / 7) * Math.PI * 2;
      const pts = [x, y];
      for (let k = 0; k < 6; k++) {
        a += (rng() - 0.5) * 0.9;
        x += Math.cos(a) * 10;
        y += Math.sin(a) * 10;
        pts.push(x, y);
      }
      line(...pts);
    }
  });
  cell('handprint', () => {
    ctx.fillStyle = 'rgba(66,9,6,0.85)';
    dot(60, 56, 11);
    paint('rgba(66,9,6,0.85)', 6);
    [[46, 34], [55, 28], [65, 28], [75, 34], [80, 56]].forEach(([x, y]) => line(60, 54, x, y));
    paint('rgba(66,9,6,0.45)', 5);
    [52, 60, 68].forEach((x) => line(x, 64, x + 2, 92 + rng() * 24));
  });
  return canvas;
}
