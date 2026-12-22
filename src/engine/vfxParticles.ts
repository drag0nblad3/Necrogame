import * as THREE from 'three';

/**
 * Pooled combat particles. Every flash, tracer, flame, spark and smoke puff in the game is one quad in a
 * single instanced draw call, so a full firefight costs the same number of draw calls as an empty board.
 */

/** Cells of the generated 4x4 sprite sheet. */
export const TILE = {
  glow: 0, smokeA: 1, smokeB: 2, wisp: 3,
  flameA: 4, flameB: 5, star: 6, jet: 7,
  streak: 8, beam: 9, ring: 10, glint: 11,
  chunk: 12, arc: 13, web: 14, drop: 15,
} as const;
export type Tile = (typeof TILE)[keyof typeof TILE];

const CELL = 128;
const GRID = 4;
const FLOATS = 16;

let sheetPixels: Uint8Array | null = null;

function hash(x: number, y: number, s: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x: number, y: number, s: number): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, s), b = hash(ix + 1, iy, s), c = hash(ix, iy + 1, s), d = hash(ix + 1, iy + 1, s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function fbm(x: number, y: number, s: number): number {
  return noise(x, y, s) * 0.52 + noise(x * 2.1, y * 2.1, s + 1) * 0.27 + noise(x * 4.3, y * 4.3, s + 2) * 0.14 + noise(x * 8.9, y * 8.9, s + 3) * 0.07;
}
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Returns [heat or shade, coverage] for a point in a cell; x and y run from -1 to 1. */
function paint(tile: number, x: number, y: number): [number, number] {
  const r = Math.hypot(x, y);
  const th = Math.atan2(y, x);
  const edge = 1 - smooth(0.82, 0.98, r);
  switch (tile) {
    case TILE.glow: {
      const g = Math.exp(-r * r * 5.5) * edge;
      return [g, g];
    }
    case TILE.smokeA:
    case TILE.smokeB: {
      const body = (px: number, py: number) => 0.92 - Math.hypot(px, py) * 1.05 + (fbm(px * 2.3 + 9, py * 2.3 + 4, 11 + tile * 7) - 0.5) * 1.5;
      const d = body(x, y);
      // Shade each billow as if lit from above
      const lit = d - body(x + 0.05, y + 0.11);
      return [clamp01(0.6 - lit * 1.5 + (d - 0.4) * 0.12), smooth(0.02, 0.62, d) * edge];
    }
    case TILE.wisp: {
      const d = 0.62 - r * 0.8 + (fbm(x * 1.5 + 3, y * 3.4 + 8, 41) - 0.5) * 1.9;
      return [clamp01(0.62 + d * 0.2), smooth(0, 0.75, d) * edge * 0.85];
    }
    case TILE.flameA:
    case TILE.flameB: {
      const n = Math.abs(fbm(x * 2.6 + 5, y * 2.6 + 1, 61 + tile * 5) - 0.5) * 2;
      const d = 1.02 - r * 1.05 - n * 0.7 + (fbm(x * 1.7, y * 1.7, 83 + tile) - 0.5) * 0.7;
      return [smooth(0.35, 1, d) * 0.85, smooth(0, 0.75, d) * edge];
    }
    case TILE.star: {
      // Uneven burst seen from the front
      const spike = 0.24 + 0.72 * Math.pow(Math.abs(Math.cos(th * 2.5 + 0.4)), 7) * (0.55 + 0.45 * noise(th * 1.4 + 9, 2, 5));
      const d = 1 - r / Math.max(0.05, spike);
      return [smooth(0.2, 0.75, d) + Math.exp(-r * r * 22), clamp01(smooth(0, 0.35, d) + Math.exp(-r * r * 14)) * edge];
    }
    case TILE.jet: {
      // Flame tongue leaving a barrel: y = -1 at the bore, 1 at the tip
      const v = (y + 1) / 2;
      const w = 0.16 + 0.62 * Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.86 + 0.1)), 1.1) * (1 - v * 0.45);
      const rag = (fbm(x * 3.2 + 2, v * 4.2, 97) - 0.5) * (0.3 + v * 1.1);
      const d = 1 - Math.abs(x) / Math.max(0.03, w) + rag - smooth(0.62, 1, v) * 1.3;
      return [smooth(0.3, 0.95, d) * (1 - v * 0.55), smooth(0, 0.5, d) * smooth(0, 0.05, v)];
    }
    case TILE.streak: {
      // Hot head at the top, thinning tail
      const v = (y + 1) / 2;
      const w = 0.12 + 0.62 * v * v;
      const g = Math.exp(-Math.pow(x / w, 2) * 3.2) * Math.pow(v, 1.5) * (1 - smooth(0.94, 1, v));
      return [clamp01(g * 1.25), g];
    }
    case TILE.beam: {
      const g = Math.exp(-x * x * 7) * (1 - smooth(0.85, 1, Math.abs(x))) * (1 - smooth(0.88, 1, Math.abs(y)));
      return [Math.pow(g, 1.5) * 0.5, g];
    }
    case TILE.ring: {
      const g = Math.exp(-Math.pow((r - 0.8) / 0.065, 2)) + Math.exp(-Math.pow((r - 0.7) / 0.17, 2)) * 0.32 * (r < 0.8 ? 1 : 0.4);
      const a = clamp01(g * (0.72 + 0.5 * noise(th * 2.6 + 20, 1, 7))) * (1 - smooth(0.93, 1, r));
      return [a * 0.8, a];
    }
    case TILE.glint: {
      const g = Math.exp(-Math.abs(x) * 26 - Math.abs(y) * 3.4) + Math.exp(-Math.abs(y) * 26 - Math.abs(x) * 3.4) + Math.exp(-r * r * 40);
      return [clamp01(g), clamp01(g) * edge];
    }
    case TILE.chunk: {
      const d = 0.62 + 0.26 * (noise(th * 1.1 + 12, 3, 9) - 0.5) - Math.abs(Math.cos(th * 1.5)) * 0.18 - r;
      return [clamp01(0.45 + y * 0.35 - x * 0.2), smooth(0, 0.05, d)];
    }
    case TILE.arc: {
      const cx = (noise(y * 4.2 + 30, 1, 21) - 0.5) * 1.05 + (noise(y * 11 + 7, 2, 22) - 0.5) * 0.4;
      const fork = y > -0.1 ? Math.abs(x - cx - (y + 0.1) * 0.55 * (noise(y * 9, 5, 23) + 0.3)) : 9;
      const d = Math.min(Math.abs(x - cx), fork * 1.7);
      const g = Math.exp(-d * 24) + Math.exp(-d * 6) * 0.3;
      return [clamp01(g), clamp01(g) * (1 - smooth(0.9, 1, Math.abs(y)))];
    }
    case TILE.web: {
      const spoke = Math.exp(-Math.abs(Math.sin(th * 4 + 0.5 * noise(th * 2 + 9, 1, 31))) * r * 26);
      const wob = r * (1 + 0.1 * Math.cos(th * 8));
      const loop = Math.exp(-Math.abs(Math.sin(wob * 13)) * 9) * smooth(0.12, 0.25, r);
      const a = clamp01(spoke + loop * 0.8 + Math.exp(-r * r * 30)) * (1 - smooth(0.6 + 0.3 * noise(th * 3 + 4, 2, 33), 1, r));
      return [0.75 + a * 0.2, a];
    }
    default: {
      const d = 0.8 - Math.hypot(x * (1.15 + y * 0.35), y);
      return [clamp01(0.5 + smooth(0.45, 0.05, Math.hypot(x + 0.22, y - 0.28)) * 0.5), smooth(0, 0.16, d)];
    }
  }
}

function getSheet(): Uint8Array {
  if (sheetPixels) return sheetPixels;
  const size = CELL * GRID;
  const px = new Uint8Array(size * size * 4);
  for (let t = 0; t < GRID * GRID; t++) {
    const ox = (t % GRID) * CELL, oy = Math.floor(t / GRID) * CELL;
    for (let j = 0; j < CELL; j++) {
      for (let i = 0; i < CELL; i++) {
        const x = ((i + 0.5) / CELL) * 2 - 1, y = ((j + 0.5) / CELL) * 2 - 1;
        const [heat, cover] = paint(t, x, y);
        const k = ((oy + j) * size + ox + i) * 4;
        px[k] = clamp01(heat) * 255;
        px[k + 1] = clamp01(cover) * 255;
        px[k + 2] = clamp01((fbm(x * 3 + 17, y * 3 + 23, 131 + t) - 0.22) * 1.75) * 255; // dissolve pattern
        px[k + 3] = 255;
      }
    }
  }
  sheetPixels = px;
  return px;
}

/** One cell of the sheet as an ordinary white sprite texture, for long-lived clouds that are not particles. */
export function createSpriteTexture(tile: Tile): THREE.DataTexture {
  const src = getSheet(), size = CELL * GRID;
  const out = new Uint8Array(CELL * CELL * 4);
  const ox = (tile % GRID) * CELL, oy = Math.floor(tile / GRID) * CELL;
  for (let j = 0; j < CELL; j++) {
    for (let i = 0; i < CELL; i++) {
      const s = ((oy + j) * size + ox + i) * 4, d = (j * CELL + i) * 4;
      out[d] = out[d + 1] = out[d + 2] = 120 + src[s] * 0.53;
      out[d + 3] = src[s + 1];
    }
  }
  const tex = new THREE.DataTexture(out, CELL, CELL, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export interface ParticleSpec {
  tile: Tile;
  pos: THREE.Vector3;
  life: number;
  /** Width in world units at birth and at death. */
  size: number;
  sizeEnd?: number;
  color: number;
  colorEnd?: number;
  alpha?: number;
  /** 0 = covers what is behind it (smoke, dust), 1 = adds light (fire, sparks). */
  glow?: number;
  glowEnd?: number;
  vel?: THREE.Vector3;
  gravity?: number;
  drag?: number;
  spin?: number;
  rot?: number;
  delay?: number;
  fadeIn?: number;
  /** How far the sprite breaks up into holes by the end of its life, 0 to 1. */
  dissolve?: number;
  /** Draws a quad along the velocity, this many seconds of travel long. */
  stretch?: number;
  /** Fixed half-length vector for beams and flame tongues. */
  axis?: THREE.Vector3;
  /** Lies flat on the ground. */
  flat?: boolean;
  /** Ground height: smoke softens against it and falling sparks bounce on it. */
  floor?: number;
  bounce?: number;
}

const VERT = /* glsl */ `
attribute vec3 iPos; attribute vec3 iAxis; attribute vec4 iColor; attribute vec4 iMisc; attribute vec2 iTail;
varying vec2 vUv; varying vec4 vColor; varying vec3 vLook; varying float vFloor;
uniform vec3 uFlashPos; uniform vec3 uFlashColor; varying vec3 vFlash;
void main() {
  vec2 c = position.xy; float size = iMisc.x;
  vec3 view = (viewMatrix * vec4(iPos, 1.0)).xyz;
  float above = 1.0;
  if (dot(iAxis, iAxis) > 1e-7) {
    vec3 ax = mat3(viewMatrix) * iAxis;
    vec3 side = normalize(cross(ax, view) + vec3(1e-5, 0.0, 0.0));
    view += ax * c.y * 2.0 + side * c.x * size;
  } else if (size < 0.0) {
    view = (viewMatrix * vec4(iPos + vec3(c.x, 0.0, c.y) * -size, 1.0)).xyz;
  } else {
    float s = sin(iMisc.y), k = cos(iMisc.y);
    vec2 q = vec2(c.x * k - c.y * s, c.x * s + c.y * k) * size;
    view.xy += q;
    // Soft contact with the ground instead of a hard line
    float worldY = iPos.y + q.y * viewMatrix[1][1];
    above = iTail.y < -900.0 ? 1.0 : clamp((worldY - iTail.y) / max(0.12, size * 0.35), 0.0, 1.0);
    view *= 1.0 - min(0.3, size * 0.35) / max(1.0, -view.z);
  }
  float d = distance(iPos, uFlashPos);
  vFlash = uFlashColor / (1.0 + d * d * 1.4);
  float t = floor(iMisc.z + 0.5);
  vec2 cell = vec2(mod(t, 4.0), floor(t / 4.0));
  vUv = (cell + 0.5 + c * 0.984) / 4.0;
  vColor = iColor; vLook = vec3(iMisc.w, iTail.x, 0.0); vFloor = above;
  gl_Position = projectionMatrix * vec4(view, 1.0);
}`;
const FRAG = /* glsl */ `
uniform sampler2D uSheet; uniform float uAmbient;
varying vec2 vUv; varying vec4 vColor; varying vec3 vLook; varying float vFloor; varying vec3 vFlash;
void main() {
  vec4 t = texture2D(uSheet, vUv);
  float gone = vLook.y * 1.25;
  float a = t.g * (vLook.y > 0.001 ? smoothstep(gone - 0.25, gone, t.b) : 1.0) * vColor.a * vFloor;
  if (a < 0.004) discard;
  vec3 solid = vColor.rgb * (0.42 + 0.78 * t.r) * uAmbient + vFlash * (0.35 + 0.65 * t.r);
  vec3 light = mix(vColor.rgb, vec3(1.0), t.r * t.r * 0.8);
  gl_FragColor = vec4(mix(solid, light, vLook.x) * a, a * (1.0 - vLook.x));
}`;

const NO_FLOOR = -999;
const enum P {
  px, py, pz, vx, vy, vz, age, life, delay, s0, s1, r0, g0, b0, r1, g1, b1, alpha,
  glow0, glow1, grav, drag, rot, spin, fade, dissolve, stretch, ax, ay, az, floor, bounce, tile, flat, COUNT,
}

export class ParticleField {
  readonly mesh: THREE.Mesh;
  private readonly data: Float32Array;
  private readonly out: Float32Array;
  private readonly buffer: THREE.InstancedInterleavedBuffer;
  private readonly geometry = new THREE.InstancedBufferGeometry();
  private readonly material: THREE.ShaderMaterial;
  private readonly sheet: THREE.DataTexture;
  private readonly order: number[] = [];
  private readonly depth: Float32Array;
  private count = 0;
  private quads = 0;

  constructor(private readonly max: number) {
    this.data = new Float32Array(max * P.COUNT);
    this.out = new Float32Array(max * FLOATS);
    this.depth = new Float32Array(max);
    this.buffer = new THREE.InstancedInterleavedBuffer(this.out, FLOATS, 1);
    this.buffer.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    this.geometry.setIndex([0, 1, 2, 0, 2, 3]);
    this.geometry.setAttribute('iPos', new THREE.InterleavedBufferAttribute(this.buffer, 3, 0));
    this.geometry.setAttribute('iAxis', new THREE.InterleavedBufferAttribute(this.buffer, 3, 3));
    this.geometry.setAttribute('iColor', new THREE.InterleavedBufferAttribute(this.buffer, 4, 6));
    this.geometry.setAttribute('iMisc', new THREE.InterleavedBufferAttribute(this.buffer, 4, 10));
    this.geometry.setAttribute('iTail', new THREE.InterleavedBufferAttribute(this.buffer, 2, 14));
    this.geometry.instanceCount = 0;
    this.sheet = new THREE.DataTexture(getSheet(), CELL * GRID, CELL * GRID, THREE.RGBAFormat);
    this.sheet.minFilter = this.sheet.magFilter = THREE.LinearFilter;
    this.sheet.needsUpdate = true;
    // Colours are authored as final screen colours, so tone mapping is left out on purpose
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        uSheet: { value: this.sheet },
        uAmbient: { value: 1 },
        uFlashPos: { value: new THREE.Vector3() },
        uFlashColor: { value: new THREE.Color(0, 0, 0) },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 12;
    // Stays visible while empty so its shader is compiled with the scene, not on the first shot
    this.mesh.raycast = () => {};
  }

  get active(): number {
    return this.count;
  }

  setAmbient(level: number) {
    this.material.uniforms.uAmbient.value = level;
  }

  setFlash(pos: THREE.Vector3, hex: number, strength: number) {
    (this.material.uniforms.uFlashPos.value as THREE.Vector3).copy(pos);
    (this.material.uniforms.uFlashColor.value as THREE.Color).setRGB(
      (((hex >> 16) & 255) / 255) * strength, (((hex >> 8) & 255) / 255) * strength, ((hex & 255) / 255) * strength
    );
  }

  emit(s: ParticleSpec) {
    if (this.count >= this.max) return;
    const d = this.data, o = this.count++ * P.COUNT, end = s.colorEnd ?? s.color;
    d[o + P.px] = s.pos.x; d[o + P.py] = s.pos.y; d[o + P.pz] = s.pos.z;
    d[o + P.vx] = s.vel?.x ?? 0; d[o + P.vy] = s.vel?.y ?? 0; d[o + P.vz] = s.vel?.z ?? 0;
    d[o + P.age] = 0; d[o + P.life] = Math.max(0.016, s.life); d[o + P.delay] = s.delay ?? 0;
    d[o + P.s0] = s.size; d[o + P.s1] = s.sizeEnd ?? s.size;
    d[o + P.r0] = ((s.color >> 16) & 255) / 255; d[o + P.g0] = ((s.color >> 8) & 255) / 255; d[o + P.b0] = (s.color & 255) / 255;
    d[o + P.r1] = ((end >> 16) & 255) / 255; d[o + P.g1] = ((end >> 8) & 255) / 255; d[o + P.b1] = (end & 255) / 255;
    d[o + P.alpha] = s.alpha ?? 1;
    d[o + P.glow0] = s.glow ?? 1; d[o + P.glow1] = s.glowEnd ?? s.glow ?? 1;
    d[o + P.grav] = s.gravity ?? 0; d[o + P.drag] = s.drag ?? 0;
    d[o + P.rot] = s.rot ?? Math.random() * Math.PI * 2; d[o + P.spin] = s.spin ?? 0;
    d[o + P.fade] = s.fadeIn ?? 0; d[o + P.dissolve] = s.dissolve ?? 0; d[o + P.stretch] = s.stretch ?? 0;
    d[o + P.ax] = s.axis?.x ?? 0; d[o + P.ay] = s.axis?.y ?? 0; d[o + P.az] = s.axis?.z ?? 0;
    d[o + P.floor] = s.floor ?? NO_FLOOR; d[o + P.bounce] = s.bounce ?? 0;
    d[o + P.tile] = s.tile; d[o + P.flat] = s.flat ? 1 : 0;
  }

  /** Moves every particle on, then opens a new frame for `quad` calls. */
  step(dt: number, camera: THREE.Camera) {
    const d = this.data, N = P.COUNT;
    for (let i = this.count - 1; i >= 0; i--) {
      const o = i * N;
      if (d[o + P.delay] > 0) {
        d[o + P.delay] -= dt;
        continue;
      }
      d[o + P.age] += dt;
      if (d[o + P.age] >= d[o + P.life]) {
        const last = --this.count * N;
        if (last !== o) d.copyWithin(o, last, last + N);
        continue;
      }
      const drag = d[o + P.drag] > 0 ? Math.exp(-d[o + P.drag] * dt) : 1;
      d[o + P.vx] *= drag; d[o + P.vz] *= drag;
      d[o + P.vy] = d[o + P.vy] * drag - d[o + P.grav] * dt;
      d[o + P.px] += d[o + P.vx] * dt; d[o + P.py] += d[o + P.vy] * dt; d[o + P.pz] += d[o + P.vz] * dt;
      d[o + P.rot] += d[o + P.spin] * dt;
      if (d[o + P.bounce] > 0 && d[o + P.py] < d[o + P.floor] + 0.02 && d[o + P.vy] < 0) {
        d[o + P.py] = d[o + P.floor] + 0.02;
        d[o + P.vy] *= -d[o + P.bounce]; d[o + P.vx] *= 0.6; d[o + P.vz] *= 0.6;
        d[o + P.spin] *= 0.4;
      }
    }

    // Far to near, so smoke and fire layer correctly
    const e = camera.matrixWorld.elements;
    const order = this.order;
    order.length = 0;
    for (let i = 0; i < this.count; i++) {
      const o = i * N;
      if (d[o + P.delay] > 0) continue;
      this.depth[i] = (d[o] - e[12]) * e[8] + (d[o + 1] - e[13]) * e[9] + (d[o + 2] - e[14]) * e[10];
      order.push(i);
    }
    order.sort((a, b) => this.depth[a] - this.depth[b]);

    this.quads = 0;
    for (let k = 0; k < order.length; k++) {
      const o = order[k] * N, u = d[o + P.age] / d[o + P.life];
      const grow = 1 - (1 - u) * (1 - u);
      const w = d[o + P.s0] + (d[o + P.s1] - d[o + P.s0]) * grow;
      const fadeIn = d[o + P.fade] > 0 ? Math.min(1, u / d[o + P.fade]) : 1;
      const dissolve = d[o + P.dissolve];
      const fade = dissolve > 0 ? 1 - smooth(0.55, 1, u) : 1 - u * u;
      const st = d[o + P.stretch];
      let ax = d[o + P.ax], ay = d[o + P.ay], az = d[o + P.az];
      if (st > 0) {
        ax = d[o + P.vx] * st * 0.5; ay = d[o + P.vy] * st * 0.5; az = d[o + P.vz] * st * 0.5;
      }
      this.write(
        d[o], d[o + 1], d[o + 2], ax, ay, az,
        d[o + P.r0] + (d[o + P.r1] - d[o + P.r0]) * u, d[o + P.g0] + (d[o + P.g1] - d[o + P.g0]) * u, d[o + P.b0] + (d[o + P.b1] - d[o + P.b0]) * u,
        d[o + P.alpha] * fadeIn * fade, d[o + P.flat] ? -w : w, d[o + P.rot], d[o + P.tile],
        d[o + P.glow0] + (d[o + P.glow1] - d[o + P.glow0]) * u, dissolve * u, d[o + P.floor]
      );
    }
  }

  /** Draws a quad for this frame only: projectiles, beams and anything else that is re-aimed every frame. */
  quad(tile: Tile, pos: THREE.Vector3, axis: THREE.Vector3 | null, size: number, hex: number, alpha: number, rot = 0, glow = 1) {
    this.write(
      pos.x, pos.y, pos.z, axis?.x ?? 0, axis?.y ?? 0, axis?.z ?? 0,
      ((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255, alpha, size, rot, tile, glow, 0, NO_FLOOR
    );
  }

  private write(
    x: number, y: number, z: number, ax: number, ay: number, az: number, r: number, g: number, b: number, alpha: number,
    size: number, rot: number, tile: number, glow: number, dissolve: number, floor: number
  ) {
    if (this.quads >= this.max) return;
    const q = this.out, o = this.quads++ * FLOATS;
    q[o] = x; q[o + 1] = y; q[o + 2] = z; q[o + 3] = ax; q[o + 4] = ay; q[o + 5] = az;
    q[o + 6] = r; q[o + 7] = g; q[o + 8] = b; q[o + 9] = alpha;
    q[o + 10] = size; q[o + 11] = rot; q[o + 12] = tile; q[o + 13] = glow; q[o + 14] = dissolve; q[o + 15] = floor;
  }

  /** Sends the finished frame to the graphics card. */
  flush() {
    this.geometry.instanceCount = this.quads;
    if (this.quads === 0) return;
    this.buffer.clearUpdateRanges();
    this.buffer.addUpdateRange(0, this.quads * FLOATS);
    this.buffer.needsUpdate = true;
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
    this.sheet.dispose();
  }
}
