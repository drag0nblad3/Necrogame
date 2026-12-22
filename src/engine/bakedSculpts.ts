import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { BruteVariantId, ExoticBeastId, HouseId, SkirmishFighter, Weapon } from '../types/game';
import type { SpyrerRigId } from '../data/equipmentLists';
import type { ResolvedFighterSculptConfig } from './factionSculptProfiles';
import type { ModelDetailTier } from './sculptedGeometry';
import type { SkinnedClothUniforms, UniversalSkinnedRig } from './skinnedMiniatures';
import {
  SCULPT_ARM_SPREAD,
  SCULPT_BONES,
  SCULPT_BOOT_H,
  SCULPT_BUILDS,
  SCULPT_PARENTS,
  SCULPT_SLOTS,
  BruteSculptId,
  SculptBone,
  SculptId,
  sculptLayout,
  SculptSlot,
} from './sculptLayout';

/**
 * Loads the sculpts baked by `npm run sculpt` and turns them into game-ready miniatures.
 * Each vertex carries a paint slot plus baked shading, so colours stay a per-fighter choice.
 */
interface SculptLod { off: number; n: number; i: number; vb: number; ib: number }
interface SculptEntry { name: string; lo: number[]; span: number[]; rigged: boolean; lods: SculptLod[] }
interface SculptPack { entries: Map<string, SculptEntry>; data: Uint8Array }
type PackName = SculptId | 'weapons' | 'creatures';

const packs = new Map<PackName, SculptPack>();
const geometryCache = new Map<string, THREE.BufferGeometry>();

async function loadPack(name: PackName): Promise<void> {
  if (packs.has(name)) return;
  const res = await fetch(new URL(`./sculpts/${name}.sculpt`, import.meta.url).href);
  if (!res.ok) throw new Error(`Sculpt ${name}: HTTP ${res.status}`);
  let bytes = new Uint8Array(await res.arrayBuffer());
  // Some servers unpack gzip on the way, so only inflate when the gzip marker is still there
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  }
  const headLen = new DataView(bytes.buffer).getUint32(0, true);
  const entries = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + headLen))) as SculptEntry[];
  packs.set(name, { entries: new Map(entries.map((e) => [e.name, e])), data: bytes.subarray(4 + headLen) });
}

/** Loads every sculpt. Anything that fails to load falls back to the older generated model. */
export async function preloadSculpts(): Promise<void> {
  await MeshoptDecoder.ready;
  const names: PackName[] = [...(Object.keys(SCULPT_BUILDS) as SculptId[]), 'weapons', 'creatures'];
  const results = await Promise.allSettled(names.map(loadPack));
  results.forEach((r, i) => {
    if (r.status === 'rejected') console.warn(`Sculpt ${names[i]} did not load`, r.reason);
  });
}

function mergedGeometry(pack: PackName, modules: string[], lod: number): THREE.BufferGeometry | null {
  const key = `${pack}|${modules.join('+')}|${lod}`;
  const hit = geometryCache.get(key);
  if (hit) return hit;
  const src = packs.get(pack);
  if (!src) return null;
  const used = modules.flatMap((m) => src.entries.get(m) ?? []);
  if (!used.length) return null;

  const rigged = used[0].rigged;
  const stride = rigged ? 20 : 12;
  const verts = used.reduce((t, e) => t + e.lods[lod].n, 0);
  const pos = new Float32Array(verts * 3);
  const nor = new Int8Array(verts * 4);
  const paint = new Uint8Array(verts * 4);
  const skinIndex = new Uint8Array(rigged ? verts * 4 : 0);
  const skinWeight = new Uint8Array(rigged ? verts * 4 : 0);
  const index = new Uint32Array(used.reduce((t, e) => t + e.lods[lod].i, 0));
  let v0 = 0;
  let i0 = 0;
  for (const e of used) {
    const l = e.lods[lod];
    const vb = new Uint8Array(l.n * stride);
    const ib = new Uint8Array(l.i * 2);
    MeshoptDecoder.decodeVertexBuffer(vb, l.n, stride, src.data.subarray(l.off, l.off + l.vb));
    MeshoptDecoder.decodeIndexBuffer(ib, l.i, 2, src.data.subarray(l.off + l.vb, l.off + l.vb + l.ib));
    const view = new DataView(vb.buffer);
    for (let v = 0; v < l.n; v++) {
      const o = v * stride;
      const t = v0 + v;
      for (let c = 0; c < 3; c++) {
        pos[t * 3 + c] = e.lo[c] + (view.getUint16(o + c * 2, true) / 65535) * e.span[c];
        nor[t * 4 + c] = view.getInt8(o + 6 + c);
        paint[t * 4 + c] = vb[o + 9 + c];
      }
      if (rigged) {
        for (let c = 0; c < 4; c++) {
          skinIndex[t * 4 + c] = vb[o + 12 + c];
          skinWeight[t * 4 + c] = vb[o + 16 + c];
        }
      }
    }
    const idx = new Uint16Array(ib.buffer);
    for (let i = 0; i < l.i; i++) index[i0 + i] = idx[i] + v0;
    v0 += l.n;
    i0 += l.i;
  }

  const geo = new THREE.BufferGeometry();
  geo.name = `Sculpt_${key}`;
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  geo.setAttribute('sculptPaint', new THREE.BufferAttribute(paint, 4));
  if (rigged) {
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4, true));
  }
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeBoundingSphere();
  geometryCache.set(key, geo);
  return geo;
}

// --- Paint -----------------------------------------------------------------------------------

type Palette = Record<SculptSlot, number>;

/** Metalness, roughness, glow and paint chipping for each slot. */
const FINISH: Record<SculptSlot, [number, number, number, number]> = {
  skin: [0, 0.62, 0, 0],
  hair: [0, 0.7, 0, -1], // negative chipping marks hair, which gets strands instead
  plate: [0.08, 0.52, 0, 1],
  plate2: [0.08, 0.55, 0, 1],
  cloth: [0, 0.92, 0, 0.02],
  cloth2: [0, 0.9, 0, 0.02],
  leather: [0, 0.72, 0, 0.25],
  steel: [0.72, 0.42, 0, 0.3],
  brass: [0.75, 0.38, 0, 0.2],
  glow: [0, 0.25, 1, 0],
  pale: [0, 0.6, 0, 0.1],
  dark: [0.15, 0.6, 0, 0.12],
};

type Scheme = Omit<Palette, 'skin' | 'hair'> & { skin?: number[]; hair: number[] };

/** Classic studio-inspired paint schemes per gang for clear tabletop recognition. */
const SCHEMES: Record<HouseId, Scheme> = {
  escher: { hair: [0xf23896, 0xf7dc24, 0x30e0d0, 0xf4eee0], plate: 0x282430, plate2: 0xf0be26, cloth: 0x342638, cloth2: 0xc9264e, leather: 0x3a2320, steel: 0x9aa0a4, brass: 0xd4a246, glow: 0x9cf538, pale: 0xeee6cf, dark: 0x201c22 },
  goliath: { hair: [0xe03a28, 0xf08524, 0x262220, 0xe0d6c2], plate: 0xb82822, plate2: 0x6c7278, cloth: 0x3a3533, cloth2: 0x683c28, leather: 0x523020, steel: 0x8c9296, brass: 0xc08a42, glow: 0xff9228, pale: 0xe6d8ba, dark: 0x262322 },
  vansaar: { hair: [0x2e2824, 0x827e78, 0x6b4228], plate: 0x24746a, plate2: 0x9aa4aa, cloth: 0x2e343e, cloth2: 0x1e5c56, leather: 0x34363a, steel: 0x9aa4ab, brass: 0xd0a450, glow: 0x42ebff, pale: 0xf0ede4, dark: 0x1e2227 },
  orlock: { hair: [0x3a2418, 0x1f1a18, 0x9c5828, 0x9a948c], plate: 0x54606b, plate2: 0xc8442e, cloth: 0x3f5266, cloth2: 0x363432, leather: 0x342a25, steel: 0x949a9e, brass: 0xb88a48, glow: 0xffae3a, pale: 0xe8dcc0, dark: 0x242528 },
  cawdor: { hair: [0x5a4a38, 0x8e8778, 0x3a2a20], plate: 0x7c4a2e, plate2: 0xc8b896, cloth: 0x646c74, cloth2: 0xae3c2a, leather: 0x553823, steel: 0x7a7672, brass: 0xaa7f3e, glow: 0xffb038, pale: 0xe9dfc2, dark: 0x2a2521 },
  delaque: { hair: [0x2a2a30], plate: 0x404a56, plate2: 0x5e6e7a, cloth: 0x2e343e, cloth2: 0x3d4652, leather: 0x25282e, steel: 0x8a929a, brass: 0xb09662, glow: 0x56f092, pale: 0xe6dcd6, dark: 0x1b1e24, skin: [0xe6dcd8, 0xd8cece] },
  enforcers: { hair: [0x2a2420, 0x5a4030], plate: 0x363b42, plate2: 0xe9b61e, cloth: 0x59616b, cloth2: 0x3a4048, leather: 0x4a382b, steel: 0x969ca1, brass: 0xc7a052, glow: 0x1b4f78, pale: 0xeeeeea, dark: 0x1b1d21 },
  corpsegrinder: { hair: [0x2a1f1c], plate: 0xa02220, plate2: 0x706864, cloth: 0x322c2a, cloth2: 0x6b201c, leather: 0x4a241e, steel: 0x8c9295, brass: 0xa98048, glow: 0xff4a1c, pale: 0xe8dcc0, dark: 0x26201e, skin: [0xd2a085, 0xb98468, 0xdcb49c] },
  nomads: { hair: [0x2a211c], plate: 0xb58e56, plate2: 0x9c5e38, cloth: 0xd2bc92, cloth2: 0x8c5c3a, leather: 0x62422a, steel: 0x8a8578, brass: 0xc99a48, glow: 0xf5be3e, pale: 0xeadcbc, dark: 0x2d2620 },
  squats: { hair: [0xb5581f, 0x6a3a1c, 0xb9b4a8, 0xd29b45], plate: 0xe0a222, plate2: 0x545f68, cloth: 0x444e52, cloth2: 0x8a3d28, leather: 0x603d25, steel: 0x90969a, brass: 0xc9983f, glow: 0xffe46e, pale: 0xeee6d2, dark: 0x25272a },
  spyrers: { hair: [0x1c1c22], plate: 0x364258, plate2: 0x3672e0, cloth: 0x202636, cloth2: 0x264ca8, leather: 0x24242f, steel: 0xc0cad6, brass: 0xe2b854, glow: 0x66c2ff, pale: 0xf4f2f6, dark: 0x1b1e2e },
  genestealer: { hair: [0x2a2430], plate: 0xdc9428, plate2: 0x544478, cloth: 0x465260, cloth2: 0x8a3234, leather: 0x4a3528, steel: 0x868a8c, brass: 0xab8446, glow: 0xa7f04c, pale: 0xe0d4bc, dark: 0x25232a, skin: [0xc0b0cc, 0xb0a0c0, 0xccbcdc] },
  chaos_helot: { hair: [0x241c1a], plate: 0x4a4648, plate2: 0x9c2824, cloth: 0x2a2528, cloth2: 0x9c2620, leather: 0x4a2c20, steel: 0x7c7672, brass: 0xb0823c, glow: 0xff5820, pale: 0xdccca8, dark: 0x1a1718, skin: [0xc99d84, 0xa87a60, 0xd4ae98] },
  venators: { hair: [0x3a2a1e, 0x7a7368, 0x1f1a18], plate: 0x60564a, plate2: 0xab8a54, cloth: 0x463930, cloth2: 0x56483a, leather: 0x38281e, steel: 0x8b8f90, brass: 0xc0944a, glow: 0x6fe08c, pale: 0xeadfc2, dark: 0x25211e },
  outcasts: { hair: [0x4a3526, 0x8a8278, 0x7a3a22, 0x1f1b19], plate: 0x72716d, plate2: 0xb46630, cloth: 0x646866, cloth2: 0x8e795c, leather: 0x5e4230, steel: 0x858785, brass: 0xab8346, glow: 0xffa24a, pale: 0xe2d6bc, dark: 0x2a2826 },
};

const BRUTE_FOR: Partial<Record<BruteVariantId, BruteSculptId>> = {
  ambot: 'brute_ambot', servitor_ogryn: 'brute_servitor_ogryn', zerker: 'brute_zerker', arachni_rig: 'brute_arachni_rig',
  stig_shambler: 'brute_stig_shambler', sanctioner: 'brute_sanctioner', exo_driller: 'brute_exo_driller', orlock_lugger: 'brute_orlock_lugger',
  corpse_harvester: 'brute_corpse_harvester', genestealer_aberrant: 'brute_genestealer_aberrant', chaos_spawn_brute: 'brute_chaos_spawn', outcast_mutated_ogryn: 'brute_outcast_ogryn',
};

/** Paint for each brute, close to the gang that fields it. */
const BRUTE_SCHEMES: Record<BruteSculptId, Scheme> = {
  brute_ambot: { hair: [0x2a2420], plate: 0xa8691f, plate2: 0x3d4a50, cloth: 0x4a4038, cloth2: 0x7d5a3c, leather: 0x4b3424, steel: 0x868b8d, brass: 0xb98a46, glow: 0xffc04a, pale: 0xe6dcc4, dark: 0x2a2b2d },
  brute_servitor_ogryn: { hair: [0x2a2420], plate: 0x8e3a26, plate2: 0xcab489, cloth: 0x4c4a44, cloth2: 0x7d5a3c, leather: 0x553522, steel: 0x7f8486, brass: 0xb98142, glow: 0xff8428, pale: 0xe6d8ba, dark: 0x262423, skin: [0xc79a7c, 0xb58569] },
  brute_zerker: { hair: [0xe03a28, 0xf08524, 0x262220], plate: 0xb82822, plate2: 0x6c7278, cloth: 0x3a3533, cloth2: 0x683c28, leather: 0x523020, steel: 0x8c9296, brass: 0xc08a42, glow: 0x9cf538, pale: 0xe8dcc0, dark: 0x262322, skin: [0xcf9a80, 0xc08a70] },
  brute_arachni_rig: { hair: [0x2e2824], plate: 0x24746a, plate2: 0x9aa4aa, cloth: 0x2e343e, cloth2: 0x1e5c56, leather: 0x34363a, steel: 0x9aa4ab, brass: 0xd0a450, glow: 0x42ebff, pale: 0xf0ede4, dark: 0x1e2227 },
  brute_stig_shambler: { hair: [0x5a4a38], plate: 0x7c4a2e, plate2: 0xc8b896, cloth: 0x646c74, cloth2: 0xae3c2a, leather: 0x553823, steel: 0x7a7672, brass: 0xaa7f3e, glow: 0xffb038, pale: 0xe9dfc2, dark: 0x2a2521, skin: [0xa9a383, 0xb09c86] },
  brute_sanctioner: { hair: [0x2a2420], plate: 0x363b42, plate2: 0xe9b61e, cloth: 0x59616b, cloth2: 0x3a4048, leather: 0x4a382b, steel: 0x969ca1, brass: 0xc7a052, glow: 0x2f86d6, pale: 0xeeeeea, dark: 0x1b1d21 },
  brute_exo_driller: { hair: [0xb5581f, 0xb9b4a8], plate: 0xe0a222, plate2: 0x545f68, cloth: 0x444e52, cloth2: 0x8a3d28, leather: 0x603d25, steel: 0x90969a, brass: 0xc9983f, glow: 0xffe46e, pale: 0xeee6d2, dark: 0x25272a },
  brute_orlock_lugger: { hair: [0x3a2418, 0x9c5828], plate: 0x54606b, plate2: 0xd48e28, cloth: 0x3f5266, cloth2: 0x363432, leather: 0x342a25, steel: 0x949a9e, brass: 0xb88a48, glow: 0xffae3a, pale: 0xe8dcc0, dark: 0x242528 },
  brute_corpse_harvester: { hair: [0x2a1f1c], plate: 0xa02220, plate2: 0x706864, cloth: 0x322c2a, cloth2: 0x6b201c, leather: 0x4a241e, steel: 0x8c9295, brass: 0xa98048, glow: 0xff4a1c, pale: 0xe8dcc0, dark: 0x26201e, skin: [0xcfa089, 0xbd8a70] },
  brute_genestealer_aberrant: { hair: [0x2a2430], plate: 0xdc9428, plate2: 0x544478, cloth: 0x465260, cloth2: 0x8a3234, leather: 0x4a3528, steel: 0x868a8c, brass: 0xab8446, glow: 0xa7f04c, pale: 0xe0d4bc, dark: 0x25232a, skin: [0xc0b0cc, 0xb0a0c0] },
  brute_chaos_spawn: { hair: [0x241c1a], plate: 0x4a4648, plate2: 0x8a2e46, cloth: 0x2a2528, cloth2: 0x9c2620, leather: 0x4a2c20, steel: 0x7c7672, brass: 0xb0823c, glow: 0xff5820, pale: 0xe0d0ae, dark: 0x1a1718, skin: [0xa6747a, 0x94727a] },
  brute_outcast_ogryn: { hair: [0x4a3526], plate: 0x72716d, plate2: 0xb46630, cloth: 0x646866, cloth2: 0x8e795c, leather: 0x5e4230, steel: 0x858785, brass: 0xab8346, glow: 0xffa24a, pale: 0xe2d6bc, dark: 0x2a2826, skin: [0xb98e72, 0xa87d62] },
};

/** Each Spyrer hunting rig carries its classic studio metallic livery and visor glow. */
const RIG_PAINT: Record<SpyrerRigId, Partial<Scheme>> = {
  orrus: { plate: 0x48262b, plate2: 0xcc3028, cloth: 0x261c20, cloth2: 0x9c2624, brass: 0xe6b84c, glow: 0xffa43c },
  jakara: {},
  yeld: { plate: 0x244c4a, plate2: 0x32a088, cloth: 0x1b2e32, cloth2: 0x227066, brass: 0xe2ba50, glow: 0x64f5cc },
  malcadon: { plate: 0x342a46, plate2: 0x7440b4, cloth: 0x201a2c, cloth2: 0x4a2a7a, glow: 0x86f752 },
};

const FINISH_UNIFORM = SCULPT_SLOTS.map((s) => new THREE.Vector4(...FINISH[s]));

function paintMaterial(palette: Palette, wear: number, dirt: number): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1 });
  const colours = SCULPT_SLOTS.map((s) => new THREE.Color(palette[s]));
  mat.customProgramCacheKey = () => 'baked_sculpt_paint_v2';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSlotColour = { value: colours };
    shader.uniforms.uSlotFinish = { value: FINISH_UNIFORM };
    shader.uniforms.uWear = { value: new THREE.Vector2(wear, dirt) };
    const count = SCULPT_SLOTS.length;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 sculptPaint;
uniform vec3 uSlotColour[${count}];
uniform vec4 uSlotFinish[${count}];
varying vec3 vSlotColour;
varying vec4 vSlotFinish;
varying vec2 vBaked;
varying vec3 vRest;
varying float vUp;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{
  int slot = int(sculptPaint.x + 0.5);
  vec3 pigment = uSlotColour[slot];
  // Deepen and enrich the mix so it reads as layered paint under the game's bright lights
  vSlotColour = mix(vec3(dot(pigment, vec3(0.3, 0.59, 0.11))), pigment, 1.12) * 0.7;
  vSlotColour = mix(max(vSlotColour, vec3(0.0)), pigment, uSlotFinish[slot].z);
  vSlotFinish = uSlotFinish[slot];
  vBaked = sculptPaint.yz / 255.0;
  vRest = position;
  vUp = normalize(mat3(modelMatrix) * objectNormal).y;
}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec2 uWear;
varying vec3 vSlotColour;
varying vec4 vSlotFinish;
varying vec2 vBaked;
varying vec3 vRest;
varying float vUp;
float sculptHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float sculptNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sculptHash(i), sculptHash(i + vec3(1,0,0)), f.x), mix(sculptHash(i + vec3(0,1,0)), sculptHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(sculptHash(i + vec3(0,0,1)), sculptHash(i + vec3(1,0,1)), f.x), mix(sculptHash(i + vec3(0,1,1)), sculptHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float sculptChip = 0.0;
// Fine surface relief: woven cloth, leather grain, skin pores and scratched metal. It fades
// out with distance so it never shimmers on small figures.
float sculptGrain(vec3 p) {
  if (vSlotFinish.z > 0.5 || vSlotFinish.w < -0.5) return 0.0;
  if (vSlotFinish.w > 0.01 && vSlotFinish.w < 0.05) return 0.24 * (sin((p.x + p.z) * 900.0) * sin(p.y * 900.0)) + 0.9 * sculptNoise(p * 120.0);
  if (vSlotFinish.w > 0.2 && vSlotFinish.x < 0.05) return 1.7 * abs(sculptNoise(p * 170.0) - 0.5) + 0.6 * sculptNoise(p * 60.0);
  if (vSlotFinish.w < 0.01) return 0.35 * sculptNoise(p * 260.0);
  return 0.35 * sculptNoise(p * 230.0) + 0.5 * sculptNoise(p * 75.0);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  float ao = vBaked.x, edge = vBaked.y;
  float broad = sculptNoise(vRest * 13.0), fine = sculptNoise(vRest * 70.0);
  vec3 base = vSlotColour * (0.84 + 0.28 * broad);
  // Dark wash in the recesses, layered highlight on upper faces and raised edges
  vec3 wash = base * 0.22 + vec3(0.003, 0.002, 0.002);
  float lit = smoothstep(0.30, 0.95, ao);
  vec3 c = mix(wash, base, lit);
  c *= mix(0.84, 1.12, smoothstep(-0.7, 0.9, vUp));
  c = mix(c, base * 1.6 + vec3(0.03), smoothstep(0.2, 0.95, edge) * (0.22 + 0.32 * max(vSlotFinish.w, 0.0)));
  // Streaks and stains settle on cloth and plate alike
  c *= 1.0 - 0.4 * smoothstep(0.52, 0.8, sculptNoise(vec3(vRest.x * 22.0, vRest.y * 5.0, vRest.z * 22.0))) * uWear.y;
  // Paint chips along worn edges show bare metal
  sculptChip = smoothstep(0.58, 0.72, edge * 0.75 + fine * 0.45) * max(vSlotFinish.w, 0.0) * uWear.x;
  if (vSlotFinish.w < -0.5) c *= 0.55 + 0.9 * sculptNoise(vRest * vec3(130.0, 24.0, 130.0));
  c = mix(c, vec3(0.30, 0.29, 0.28), sculptChip * 0.8);
  // Second tone in the weave and grain, and a warm blush on bare skin
  if (vSlotFinish.w > 0.01 && vSlotFinish.w < 0.05) c *= 0.9 + 0.2 * fine;
  if (vSlotFinish.w > -0.5 && vSlotFinish.w < 0.01 && vSlotFinish.z < 0.5) c = mix(c, c * vec3(1.16, 0.88, 0.84), smoothstep(0.45, 0.8, broad) * 0.6);
  // Dust gathers around the boots, measured on the unposed sculpt
  float dust = (1.0 - smoothstep(0.02, 0.26, vRest.y)) * (0.45 + 0.55 * broad) * uWear.y;
  c = mix(c, vec3(0.115, 0.085, 0.062), dust * 0.6);
  diffuseColor.rgb = mix(c, vSlotColour * 0.55, vSlotFinish.z);
}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  float near = 1.0 - smoothstep(0.0012, 0.0035, length(fwidth(vRest)));
  if (near > 0.0) {
    float h = sculptGrain(vRest) * 0.0011 * near;
    vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
    float det = dot(sx, r1);
    vec3 bumped = abs(det) * normal - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
    normal = normalize(mix(normal, normalize(bumped), 0.75));
  }
}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vSlotFinish.y, 0.42, sculptChip) + (1.0 - vBaked.x) * 0.2;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(vSlotFinish.x, 0.7, sculptChip);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += vSlotColour * vSlotFinish.z * (0.55 + 0.75 * vBaked.x);`);
  };
  return mat;
}

const pick = <T>(list: T[], seed: number): T => list[(seed >>> 0) % list.length];

// --- Fighters --------------------------------------------------------------------------------

const LOD: Record<ModelDetailTier, number> = { high: 0, standard: 1, low: 2 };
const HEADS = ['headA', 'headB', 'headC'];

function sculptIdFor(fighter: SkirmishFighter, cfg: ResolvedFighterSculptConfig): SculptId | null {
  if (fighter.chaosSpawn) return 'brute_chaos_spawn';
  if (cfg.role === 'Brute') return (cfg.bruteVariant && BRUTE_FOR[cfg.bruteVariant]) ?? null;
  const kin = cfg.houseId === 'venators' && cfg.abhuman && cfg.abhuman !== 'human';
  return kin ? (`venators_${cfg.abhuman}` as SculptId) : cfg.houseId;
}

/** Fighters twisted into chaos spawn use the older generated body until this is true. */
export const hasSpawnSculpt = (): boolean => packs.has('brute_chaos_spawn');

/** True when this fighter has a finished two-legged sculpt. */
export function hasBakedSculpt(fighter: SkirmishFighter, cfg: ResolvedFighterSculptConfig): boolean {
  const id = sculptIdFor(fighter, cfg);
  return id !== null && packs.has(id);
}

function fighterModules(cfg: ResolvedFighterSculptConfig, headPick: number | undefined): string[] {
  const leader = cfg.role === 'Leader';
  const novice = cfg.role === 'Juve' || cfg.role === 'Prospect';
  const winged = cfg.spyrerRig === 'yeld';
  const modules = ['body'];
  if (!novice || cfg.equipment.heavyCarapace) modules.push('plate');
  modules.push(headPick !== undefined ? pick([...HEADS, 'headL'], headPick) : leader ? 'headL' : pick(HEADS, cfg.seed >>> 4));
  if (cfg.spyrerRig) modules.push(`rig_${cfg.spyrerRig}`);
  else if (cfg.equipment.backPack) modules.push('pack');
  if (cfg.equipment.cloakOrMantle) modules.push('cloak');
  if (leader && !winged) modules.push('leader');
  if (cfg.role === 'Champion' && !cfg.spyrerRig) modules.push('champ');
  return modules;
}

export function buildBakedRig(
  fighter: SkirmishFighter,
  cfg: ResolvedFighterSculptConfig,
  tier: ModelDetailTier,
  headPick: number | undefined
): UniversalSkinnedRig {
  const house = cfg.houseId;
  const id = sculptIdFor(fighter, cfg)!;
  const brute = id in BRUTE_SCHEMES ? (id as BruteSculptId) : null;
  const rig = cfg.spyrerRig;
  const lay = sculptLayout(id);
  const leader = cfg.role === 'Leader';

  const modules = brute ? ['body', 'plate', 'headA', 'pack'] : fighterModules(cfg, headPick);

  const bodyPivot = new THREE.Group();
  bodyPivot.name = `SculptedMini_${house}_${cfg.role}`;
  const bones = {} as Record<SculptBone, THREE.Bone>;
  for (const name of SCULPT_BONES) {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(...lay.local[name]);
    bones[name] = b;
    const parent = SCULPT_PARENTS[name];
    (parent ? bones[parent] : bodyPivot).add(b);
  }
  // Bind against the baked pose (arms out), then let the arms hang straight for the pose code
  bones.upperArmL.rotation.z = -SCULPT_ARM_SPREAD;
  bones.upperArmR.rotation.z = SCULPT_ARM_SPREAD;
  bodyPivot.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(SCULPT_BONES.map((n) => bones[n]));
  bones.upperArmL.rotation.z = 0;
  bones.upperArmR.rotation.z = 0;

  // A fighter twisted into a spawn still wears the rags and plate of their own gang
  const scheme: Scheme = !brute
    ? { ...SCHEMES[house], ...(rig ? RIG_PAINT[rig] : undefined) }
    : fighter.chaosSpawn
      ? { ...BRUTE_SCHEMES[brute], cloth: SCHEMES[house].cloth2, plate: SCHEMES[house].plate }
      : BRUTE_SCHEMES[brute];
  const palette: Palette = {
    ...scheme,
    skin: scheme.skin ? pick(scheme.skin, cfg.seed) : cfg.skinHex,
    hair: pick(scheme.hair, cfg.seed >>> 7),
  };
  const mat = paintMaterial(palette, 0.35 + cfg.battleScarLevel * 0.3, 1);
  const mesh = new THREE.SkinnedMesh(mergedGeometry(id, modules, LOD[tier])!, mat);
  mesh.name = 'SculptSkinned';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.bind(skeleton, new THREE.Matrix4());
  bodyPivot.add(mesh);

  const mount = (name: string, bone: SculptBone, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group();
    g.name = name;
    g.position.set(x, y, z);
    bones[bone].add(g);
    return g;
  };
  const clothUniforms: SkinnedClothUniforms = {
    uClothTime: { value: 0 },
    uClothWind: { value: tier === 'low' ? 0 : 0.24 },
    uClothStride: { value: 0 },
    uClothTurn: { value: 0 },
    uClothPhase: { value: (cfg.seed % 360) * 0.01745 },
  };

  // Role stature carries over from the roster rules; only the house build comes from the sculpt
  // (senior ranks only stand a little taller: on the tabletop a leader's presence is mostly in the pose and gear)
  const stature = cfg.proportions.heightScale / cfg.profile.proportions.heightScale;
  const rank = stature > 1 ? 1 + (stature - 1) * 0.35 : stature;
  const heightScale = brute
    ? lay.build.height * (fighter.chaosSpawn ? 0.94 : 1)
    : id === house
    ? lay.build.height * rank
    : cfg.proportions.heightScale;
  const config: ResolvedFighterSculptConfig = {
    ...cfg,
    proportions: { ...cfg.proportions, heightScale, hunch: lay.build.hunch },
  };
  const hipX = lay.hipW + 0.05;
  return {
    bodyPivot,
    skeleton,
    bones,
    skinnedMeshes: [mesh],
    clothUniforms,
    weaponMountRight: mount('WeaponMountRight', 'handR'),
    weaponMountLeft: mount('WeaponMountLeft', 'handL'),
    backSlingMount: mount('BackSlingMount', 'chest', 0, lay.torsoH * 0.22, -lay.chestD - (brute || cfg.equipment.backPack ? 0.17 : 0.07)),
    hipHolsterMount: mount('HipHolsterMount', 'pelvis', hipX, -0.02, 0.02),
    hipSheathMount: mount('HipSheathMount', 'pelvis', -hipX, -0.02, -0.02),
    config,
    legH: lay.legH,
    torsoH: lay.torsoH,
    bootH: SCULPT_BOOT_H,
    topHeight: lay.world.head[1] + 0.22 * lay.build.head + (leader ? 0.24 : 0.06),
    dispose: () => {
      mat.dispose();
      skeleton.dispose();
    },
  };
}

// --- Weapons ---------------------------------------------------------------------------------

const WEAPON_SCULPTS: Record<string, string> = {
  sawn_off: 'sawn', needle_pistol: 'needle_pistol', flechette_pistol: 'needle_pistol',
  heavy_bolter: 'heavy_bolter', autocannon: 'heavy_bolter', rivet_cannon: 'heavy_bolter', heavy_flamer: 'heavy_flamer', chem_thrower: 'heavy_flamer',
  missile_launcher: 'heavy_launcher', heavy_concussion_ram: 'heavy_launcher', seismic_cannon: 'heavy_launcher', web_gun: 'heavy_launcher',
  heavy_crossbow: 'heavy_bow', harpoon_launcher: 'heavy_bow', lascannon: 'heavy_energy', heavy_stubber: 'heavy_stub', ironhead_heavy_stubber: 'heavy_stub',
  power_sword: 'sword', dueling_saber: 'sword', boning_sword: 'sword', jakara_monomolecular_blade: 'sword', jakara_naga_blade: 'sword',
  fighting_knife: 'knife', stiletto_knife: 'knife', chaos_ritual_blade: 'knife',
  chainsword: 'sawblade', eviscerator: 'sawblade', heavy_chain_cleaver: 'sawblade', rotary_flensing_saw: 'sawblade', chainaxe: 'axe', power_axe: 'axe',
  power_hammer: 'hammer', arc_hammer: 'hammer', heavy_rock_cutter: 'hammer', renderizer: 'hammer', power_maul: 'maul', flail: 'maul', spud_jacker: 'maul', power_pick: 'axe',
  shock_stave: 'stave', force_stave: 'stave', chainglaive: 'polearm', chain_glaive: 'polearm', blunderpole: 'polearm', shock_whip: 'whip', malcadon_whip_claws: 'whip',
  mutated_claws: 'claw', venom_claw: 'claw', rending_claws: 'claw', web_gauntlet: 'claw', orrus_power_talons: 'claw', servo_claw: 'fist', power_fist: 'fist', orrus_power_fists: 'fist',
  orrus_bolt_launchers: 'fist', yeld_laser_gauntlets: 'claw', yeld_missile_gauntlets: 'fist', malcadon_web_spinner: 'claw', malcadon_toxin_spines: 'claw',
};

function weaponSculptName(w: Weapon): string {
  const named = WEAPON_SCULPTS[w.id];
  if (named) return named;
  if (w.category === 'Grenade') return 'grenade';
  if (w.category === 'Melee') return w.visualType === 'blade' ? 'sword' : 'axe';
  if (w.category === 'Heavy') return w.visualType === 'stub' ? 'heavy_stub' : w.visualType === 'bolter' ? 'heavy_bolter' : w.visualType === 'flamer' ? 'heavy_flamer' : 'heavy_energy';
  const type = w.visualType === 'blade' || w.visualType === 'heavyaxe' ? 'stub' : w.visualType;
  if (w.category !== 'Pistol') return type;
  return type === 'sniper' ? 'needle_pistol' : type === 'shotgun' ? 'sawn' : `${type}_pistol`;
}

const weaponMaterials = new Map<string, THREE.Material>();
function weaponMaterial(accentHex: number, clean: boolean): THREE.Material {
  const key = `${accentHex}|${clean}`;
  let mat = weaponMaterials.get(key);
  if (!mat) {
    const casing = new THREE.Color(accentHex).lerp(new THREE.Color(clean ? 0x7c8590 : 0x5a5148), 0.76).getHex();
    mat = paintMaterial(
      { skin: 0xc9a68a, hair: 0x2a2420, plate: casing, plate2: 0xd9cba6, cloth: 0x4a4540, cloth2: 0x8a7a5e, leather: 0x5e3a24, steel: clean ? 0xa3abb3 : 0x83878a, brass: 0xba8f4a, glow: accentHex, pale: 0xe8dfca, dark: 0x2b2c30 },
      clean ? 0.25 : 0.6, 0
    );
    mat.userData.shared = true;
    weaponMaterials.set(key, mat);
  }
  return mat;
}

/** Sculpted weapon mesh, or null when the weapon pack is not loaded. */
export function buildBakedWeapon(weapon: Weapon, accentHex: number, clean: boolean): THREE.Mesh | null {
  return weaponPart(weaponSculptName(weapon), accentHex, clean);
}

/** A melee weapon as carried at the hip, with a scabbard over any straight blade. */
export function buildBakedStowedBlade(weapon: Weapon, accentHex: number, clean: boolean): THREE.Group | null {
  const blade = buildBakedWeapon(weapon, accentHex, clean);
  if (!blade) return null;
  const g = new THREE.Group();
  g.add(blade);
  const kind = weaponSculptName(weapon);
  if (kind === 'sword' || kind === 'knife') {
    const cover = buildBakedProp('scabbard', accentHex)!;
    if (kind === 'knife') cover.scale.set(0.9, 0.38, 0.75);
    cover.position.y = kind === 'knife' ? 0.03 : 0;
    g.add(cover);
  }
  return g;
}

/** Shield, holster or scabbard. */
export function buildBakedProp(name: 'shield' | 'holster' | 'scabbard', accentHex: number): THREE.Mesh | null {
  return weaponPart(name, accentHex, false);
}

function weaponPart(name: string, accentHex: number, clean: boolean): THREE.Mesh | null {
  const geo = mergedGeometry('weapons', [name], 1);
  if (!geo) return null;
  const mesh = new THREE.Mesh(geo, weaponMaterial(accentHex, clean));
  mesh.name = `Sculpt_${name}`;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// --- Beasts, drones and brutes without a human frame --------------------------------------------

type Beast = 'squid' | 'khim' | 'skut' | ExoticBeastId;
const BEAST_BASE: Palette = { skin: 0x8a6a5a, hair: 0x4a3a30, plate: 0x6a6a68, plate2: 0xb08a4a, cloth: 0x5a5048, cloth2: 0x8a4a3a, leather: 0x5a3a26, steel: 0x8b9094, brass: 0xb98f48, glow: 0xffb040, pale: 0xe8dcc2, dark: 0x25262a };
const BEAST_PAINT: Record<Beast, Partial<Palette>> = {
  squid: { plate: 0x3a4450, plate2: 0x5e6e7a, dark: 0x1e222a, glow: 0x56f092 },
  khim: { skin: 0x782848, plate: 0x282430, plate2: 0xf0be26, hair: 0xf23896, cloth2: 0xc9264e, glow: 0x9cf538 },
  skut: { skin: 0x7d6248, plate: 0xb58e56, plate2: 0x62422a, cloth: 0xd2bc92, cloth2: 0x9c5e38, glow: 0xf5be3e },
  phyrr_cat: { hair: 0x4c2038, plate: 0xf0be26, leather: 0x2c2028, glow: 0x9cf538 },
  phelynx: { skin: 0x2f6f62, cloth2: 0xc9264e, plate2: 0xf0be26, glow: 0x9cf538 },
  sumpkroc: { skin: 0x55653a, plate: 0xb82822, plate2: 0x6c7278, glow: 0xff9228 },
  millisaurs: { skin: 0x6e4634, plate: 0x8c4a26, plate2: 0x4a2a20, glow: 0xffa030 },
  cyber_mastiff: { skin: 0x8a6446, plate: 0x4a5058, plate2: 0xe0aa28, glow: 0xff4a30 },
  giant_rat: { hair: 0x6d5a48, skin: 0xc98f82, cloth2: 0xae3c2a, glow: 0xffb038 },
  psychic_familiar: { cloth: 0x4a3568, cloth2: 0xb59a4a, skin: 0x8f8aa6, glow: 0xc88aff },
  cyber_arachnid: { plate: 0x24746a, plate2: 0x9aa4aa, glow: 0x42ebff },
  grapplehawk: { hair: 0x744c2e, plate: 0x54606b, plate2: 0xc8442e, glow: 0xffae3a },
  sheen_bird: { plate: 0xb9863c, plate2: 0x7c4a2e, glow: 0xffb038 },
  psyber_eagle: { hair: 0x54402f, plate: 0x363b42, plate2: 0xe9b61e, pale: 0xf0ede4, glow: 0x4fb4ff },
};
const beastMaterials = new Map<Beast, THREE.Material>();

/** One sculpted part of a beast, or null when the creature pack is not loaded. Mirrored parts are for the left side. */
export function buildBakedBeastPart(beast: Beast, part: string, tier: ModelDetailTier, mirror = false): THREE.Mesh | null {
  const geo = mergedGeometry('creatures', [part], LOD[tier]);
  if (!geo) return null;
  let mat = beastMaterials.get(beast);
  if (!mat) {
    mat = paintMaterial({ ...BEAST_BASE, ...BEAST_PAINT[beast] }, 0.5, 0.25);
    mat.userData.shared = true;
    beastMaterials.set(beast, mat);
  }
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = `Sculpt_${part}`;
  if (mirror) mesh.scale.x = -1;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
