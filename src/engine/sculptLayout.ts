import type { HouseId } from '../types/game';

/**
 * Proportions and rest pose shared by the sculpt baker (tools/sculpt) and the game.
 * If these numbers change, run `npm run sculpt` so the baked meshes match the skeleton again.
 */
export interface SculptBuild {
  height: number;
  leg: number;
  torso: number;
  hip: number;
  waist: number;
  chest: number;
  depth: number;
  shoulder: number;
  arm: number;
  legT: number;
  head: number;
  hunch: number;
  neck: number;
}

const b = (
  height: number, leg: number, torso: number, hip: number, waist: number, chest: number, depth: number,
  shoulder: number, arm: number, legT: number, head: number, hunch: number, neck: number
): SculptBuild => ({
  // Heroic miniature style: big heads and hands, thick limbs and deep chests on slightly shorter legs
  height, leg: leg * 0.95, torso, hip, waist, chest: chest * 1.06, depth: depth * 1.08,
  shoulder: shoulder * 1.1, arm: arm * 1.16, legT: legT * 1.12, head: head * 1.18, hunch, neck: neck * 1.15,
});

/** Mixed-ancestry bounty hunters get their own bodies, not just the standard hunter rescaled. */
export type SculptId = HouseId | 'venators_ogryn' | 'venators_beastman' | 'venators_squat' | 'venators_ratling' | BruteSculptId;
/** Two-legged brutes. The three that are not (tools/sculpt/creatures.ts) are built from separate moving parts. */
export type BruteSculptId =
  | 'brute_ambot' | 'brute_servitor_ogryn' | 'brute_zerker' | 'brute_arachni_rig' | 'brute_stig_shambler' | 'brute_sanctioner'
  | 'brute_exo_driller' | 'brute_orlock_lugger' | 'brute_corpse_harvester' | 'brute_genestealer_aberrant' | 'brute_chaos_spawn' | 'brute_outcast_ogryn';

export const SCULPT_BUILDS: Record<SculptId, SculptBuild> = {
  escher: b(1.05, 1.22, 0.96, 0.94, 0.74, 0.84, 0.86, 0.86, 0.82, 0.88, 0.86, 0.02, 0.8),
  goliath: b(1.2, 0.98, 1.14, 1.22, 1.24, 1.5, 1.42, 1.5, 1.6, 1.36, 0.84, 0.16, 1.5),
  vansaar: b(1.05, 1.06, 1.0, 1.0, 0.94, 1.08, 1.08, 1.08, 1.02, 1.04, 0.88, 0.0, 0.95),
  orlock: b(1.06, 0.98, 1.04, 1.1, 1.12, 1.24, 1.2, 1.22, 1.26, 1.18, 0.9, 0.05, 1.1),
  cawdor: b(0.97, 0.94, 1.0, 1.04, 1.0, 1.04, 1.06, 1.04, 0.98, 1.0, 0.94, 0.3, 0.9),
  delaque: b(1.13, 1.12, 1.04, 0.88, 0.78, 0.88, 0.88, 0.88, 0.8, 0.84, 0.86, 0.1, 0.8),
  enforcers: b(1.1, 1.05, 1.02, 1.1, 1.12, 1.24, 1.22, 1.2, 1.2, 1.2, 0.96, 0.02, 1.1),
  corpsegrinder: b(1.13, 0.96, 1.12, 1.2, 1.26, 1.42, 1.38, 1.38, 1.44, 1.24, 0.88, 0.22, 1.25),
  nomads: b(1.03, 1.08, 0.98, 0.92, 0.86, 0.94, 0.94, 0.94, 0.86, 0.88, 0.9, 0.1, 0.9),
  squats: b(0.88, 0.72, 1.06, 1.22, 1.3, 1.34, 1.34, 1.32, 1.26, 1.3, 1.06, 0.04, 1.2),
  spyrers: b(1.13, 1.12, 1.02, 0.96, 0.88, 0.94, 0.9, 1.06, 0.98, 0.98, 0.84, 0.0, 0.95),
  genestealer: b(1.03, 0.94, 1.06, 1.08, 1.06, 1.2, 1.2, 1.2, 1.18, 1.1, 0.96, 0.36, 1.1),
  chaos_helot: b(1.05, 0.98, 1.04, 1.06, 1.02, 1.16, 1.14, 1.16, 1.16, 1.08, 0.9, 0.14, 1.0),
  venators: b(1.08, 1.06, 1.0, 1.02, 1.0, 1.1, 1.08, 1.1, 1.08, 1.06, 0.88, 0.02, 1.0),
  venators_ogryn: b(1.32, 0.94, 1.12, 1.26, 1.3, 1.48, 1.4, 1.46, 1.58, 1.4, 0.92, 0.14, 1.5),
  venators_beastman: b(1.09, 1.0, 1.04, 1.02, 1.0, 1.2, 1.14, 1.2, 1.2, 1.1, 1.0, 0.22, 1.35),
  venators_squat: b(0.85, 0.76, 1.06, 1.2, 1.26, 1.32, 1.3, 1.3, 1.24, 1.28, 1.06, 0.04, 1.2),
  venators_ratling: b(0.72, 0.78, 0.94, 1.0, 1.02, 0.92, 0.98, 0.9, 0.88, 0.92, 1.22, 0.08, 0.9),
  brute_ambot: b(1.2, 0.8, 1.06, 1.3, 1.4, 1.44, 1.36, 1.56, 1.42, 1.42, 1.0, 0.1, 1.2),
  brute_servitor_ogryn: b(1.3, 0.92, 1.14, 1.28, 1.34, 1.52, 1.42, 1.5, 1.56, 1.4, 0.9, 0.16, 1.5),
  brute_zerker: b(1.34, 0.92, 1.18, 1.22, 1.2, 1.66, 1.52, 1.66, 1.72, 1.42, 0.86, 0.22, 1.7),
  brute_arachni_rig: b(1.24, 1.0, 1.08, 1.12, 1.1, 1.34, 1.28, 1.36, 1.26, 1.26, 0.94, 0.06, 1.2),
  brute_stig_shambler: b(1.26, 0.9, 1.12, 1.26, 1.36, 1.48, 1.46, 1.46, 1.42, 1.36, 0.96, 0.42, 1.4),
  brute_sanctioner: b(1.22, 0.86, 1.08, 1.26, 1.34, 1.42, 1.3, 1.6, 1.4, 1.4, 1.0, 0.04, 1.2),
  brute_exo_driller: b(1.16, 0.78, 1.08, 1.3, 1.4, 1.46, 1.4, 1.58, 1.38, 1.4, 0.9, 0.04, 1.2),
  brute_orlock_lugger: b(1.22, 0.88, 1.12, 1.28, 1.36, 1.5, 1.42, 1.48, 1.46, 1.36, 0.92, 0.1, 1.4),
  brute_corpse_harvester: b(1.34, 0.9, 1.18, 1.32, 1.46, 1.62, 1.54, 1.58, 1.62, 1.42, 0.98, 0.26, 1.5),
  brute_genestealer_aberrant: b(1.24, 0.88, 1.16, 1.24, 1.24, 1.6, 1.5, 1.6, 1.64, 1.38, 0.94, 0.5, 1.6),
  brute_chaos_spawn: b(1.24, 0.88, 1.14, 1.24, 1.3, 1.5, 1.44, 1.46, 1.4, 1.34, 0.98, 0.44, 1.5),
  brute_outcast_ogryn: b(1.3, 0.92, 1.14, 1.28, 1.38, 1.54, 1.44, 1.5, 1.56, 1.38, 0.92, 0.2, 1.5),
  outcasts: b(0.99, 0.98, 0.98, 1.0, 1.02, 0.98, 1.02, 0.96, 0.94, 0.96, 0.96, 0.18, 0.95),
};

export type V3 = [number, number, number];

export const SCULPT_BONES = [
  'pelvis', 'spine', 'chest', 'neck', 'head',
  'clavicleL', 'upperArmL', 'forearmL', 'handL',
  'clavicleR', 'upperArmR', 'forearmR', 'handR',
  'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR',
  'capeUpper', 'capeLower', 'coatTailL', 'coatTailR',
] as const;
export type SculptBone = (typeof SCULPT_BONES)[number];

export const SCULPT_PARENTS: Record<SculptBone, SculptBone | null> = {
  pelvis: null, spine: 'pelvis', chest: 'spine', neck: 'chest', head: 'neck',
  clavicleL: 'chest', upperArmL: 'clavicleL', forearmL: 'upperArmL', handL: 'forearmL',
  clavicleR: 'chest', upperArmR: 'clavicleR', forearmR: 'upperArmR', handR: 'forearmR',
  thighL: 'pelvis', shinL: 'thighL', footL: 'shinL', thighR: 'pelvis', shinR: 'thighR', footR: 'shinR',
  capeUpper: 'chest', capeLower: 'capeUpper', coatTailL: 'pelvis', coatTailR: 'pelvis',
};

export interface SculptLayout {
  build: SculptBuild;
  local: Record<SculptBone, V3>;
  world: Record<SculptBone, V3>;
  legH: number;
  torsoH: number;
  chestW: number;
  chestD: number;
  waistW: number;
  hipW: number;
  neckR: number;
}

export const SCULPT_BOOT_H = 0.105;

/** Sculpts are baked with the arms held away from the body by this angle, so sleeves and coats never fuse. */
export const SCULPT_ARM_SPREAD = 0.62;

export function sculptLayout(house: SculptId): SculptLayout {
  const p = SCULPT_BUILDS[house];
  // Leg split matches the boot-grounding maths in miniatures.ts (thigh 0.49, shin 0.42, boot 0.105)
  const legH = 0.675 * p.leg;
  const torsoH = 0.455 * p.torso;
  const thigh = legH * 0.49;
  const shin = legH * 0.42;
  const hipX = 0.1 * p.hip;
  const shX = 0.205 * p.shoulder;
  const hz = p.hunch * 0.17;
  const upper = 0.265 * p.torso;
  const fore = 0.245 * p.torso;
  const local = {
    pelvis: [0, 0.02 + thigh + shin + SCULPT_BOOT_H, 0],
    spine: [0, 0.058 * p.torso, 0],
    chest: [0, torsoH * 0.44, hz * 0.35],
    neck: [0, torsoH * 0.5, hz * 0.65],
    head: [0, 0.095 * p.head, hz * 0.45],
    capeUpper: [0, torsoH * 0.44, -0.105 * p.depth],
    capeLower: [0, -0.34, -0.04],
    coatTailL: [-hipX * 0.9, 0.04, 0],
    coatTailR: [hipX * 0.9, 0.04, 0],
  } as Record<SculptBone, V3>;
  for (const [s, k] of [[-1, 'L'], [1, 'R']] as const) {
    local[`clavicle${k}`] = [s * shX * 0.36, torsoH * 0.39, -0.006];
    local[`upperArm${k}`] = [s * shX * 0.64, -0.008, -0.002];
    local[`forearm${k}`] = [s * 0.01, -upper, 0];
    local[`hand${k}`] = [s * -0.004, -fore, 0.006];
    local[`thigh${k}`] = [s * hipX, -0.02, 0];
    local[`shin${k}`] = [0, -thigh, 0.006];
    local[`foot${k}`] = [0, -shin, -0.006];
  }
  const world = {} as Record<SculptBone, V3>;
  for (const n of SCULPT_BONES) {
    const parent = SCULPT_PARENTS[n];
    const o = parent ? world[parent] : [0, 0, 0];
    const l = local[n];
    world[n] = [o[0] + l[0], o[1] + l[1], o[2] + l[2]];
  }
  return {
    build: p, local, world, legH, torsoH,
    chestW: 0.178 * p.chest,
    chestD: 0.12 * p.depth,
    waistW: 0.13 * p.waist,
    hipW: 0.142 * p.hip,
    neckR: 0.055 * p.neck,
  };
}

/** Paint slots stored per vertex. Colours are chosen in game, so one mesh serves many schemes. */
export const SCULPT_SLOTS = [
  'skin', 'hair', 'plate', 'plate2', 'cloth', 'cloth2', 'leather', 'steel', 'brass', 'glow', 'pale', 'dark',
] as const;
export type SculptSlot = (typeof SCULPT_SLOTS)[number];
