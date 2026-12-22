import { any, at, blend, both, box, cap, cyl, ell, grow, lathe, minus, mix, shell, tor, tube } from './sdf';
import { Kit, type Side } from './kit';
import type { BruteSculptId, SculptId, V3 } from '../../src/engine/sculptLayout';

/**
 * Original sculpts, one gang per house slot. Each is designed from the house's trade and mood.
 * Modules: body (all), plate (not Juves), headA-C, headL (Leader), pack, cloak, leader, champ.
 */
const LR: Side[] = [-1, 1];
const PI = Math.PI;

/** "Vial Fencers": alchemist duellists with quilted half-coats, a fan of swept hair and racks of glassware. */
function vialFencers() {
  const k = new Kit('escher'), n = k.w('neck'), c = k.w('chest'), p = k.w('pelvis');
  k.mod('body', 15000).torsoBody('skin', true).arms('skin', 1, 0.95).hands('leather')
    .boots('leather', { shaft: 0.2, heel: 0.028, cuff: 'plate2', wide: 0.92 });
  // Cropped bodice, low trousers with one leg cut away above a tall laced stocking
  k.plate('cloth', k.body, k.torso, at(box(0.4, 0.1, 0.4, 0.02), [0, c[1] + 0.085, 0]), 0, 0.009);
  k.plate('cloth', 'pelvis', k.torso, at(box(0.4, 0.075, 0.4, 0.01), [0, p[1] - 0.045, 0]), 0, 0.008);
  k.add('cloth', k.leg(-1), k.sleeve('cloth', k.legForm(-1), k.w('shinL')[1]), 0.02); k.add('skin', k.leg(1), k.legForm(1, 1.04), 0.02);
  { const t = k.w('thighR'), e = k.w('shinR'), top = t[1] - 0.155;
    k.add('cloth', k.leg(1), both(shell(grow(k.legForm(1), 0.003), 0.007), at(box(0.2, (top - 0.1) / 2, 0.2, 0), [t[0], (top + 0.1) / 2, 0])));
    k.plate('leather', 'thighR', k.legForm(1), at(box(0.2, 0.011, 0.2, 0.003), [t[0], top, 0]), 0.004, 0.011);
    for (let i = 0; i < 5; i++) k.plate('brass', i < 2 ? 'thighR' : 'shinR', k.legForm(1), at(box(0.012, 0.004, 0.2, 0.001), [t[0] + 0.05, top - 0.03 - i * 0.026, 0.2]), 0.004, 0.006);
    k.plate('leather', 'thighR', k.legForm(1), at(box(0.2, 0.008, 0.2, 0.003), [t[0], (t[1] + e[1]) / 2 + 0.1, 0], 0, 0, 0.12), 0.002, 0.009); }
  k.add('skin', k.body, cap([0, n[1] - 0.005, n[2]], [0, k.w('head')[1] + 0.03, k.w('head')[2]], k.L.neckR + 0.003), 0.01);
  k.add('leather', k.arm(-1), both(grow(k.armForm(-1), 0.005), at(box(0.2, 0.13, 0.2, 0), [k.w('handL')[0], k.w('forearmL')[1] - 0.13, 0])));
  k.belt('leather', 'brass', 0.05); k.pouch(-2.2, 0.01).pouch(2.5, 0.01);
  for (let i = 0; i < 4; i++) { const q = k.on(ell(0.001), 0.9 + i * 0.33, p[1] - 0.02, 0.028); k.bottle('glow', 'pelvis', [(q.lo[0] + q.hi[0]) / 2, p[1] - 0.012, (q.lo[2] + q.hi[2]) / 2], 0.95); }
  // Quilted fencing coat skirt, long on one side only
  k.drape('cloth2', k.tail, { y0: p[1] + 0.06, y1: p[1] - 0.36, r0: k.L.hipW + 0.012, r1: 0.25, sz: 0.86, folds: 7, amp: 0.014, from: -PI * 0.98, to: -0.25, hem: (a) => 0.09 * Math.sin(a * 0.9 + 0.3) });
  k.drape('plate2', k.tail, { y0: p[1] - 0.335, y1: p[1] - 0.362, r0: 0.243, r1: 0.252, sz: 0.86, folds: 7, amp: 0.014, th: 0.02, from: -PI * 0.98, to: -0.25, hem: (a) => 0.09 * Math.sin(a * 0.9 + 0.3) });
  k.mod('plate', 6000).chestPlate('plate', { y0: -0.06, y1: 0.2, w: 0.98, back: false, trim: 'brass' }).bootKnife(1).grenade(-0.75, -0.02, 'plate');
  for (let i = 0; i < 4; i++) k.add('brass', 'chest', k.on(ell(0.008), -0.28 + i * 0.02, c[1] - 0.04 + i * 0.05, 0.024));
  k.pauldron(-1, 'plate', { r: 1.0, rim: 'brass', lames: 2, rivets: 'brass' }).pauldron(1, 'leather', { r: 0.72, rim: 'brass', cut: 0.1 }).bracer(1, 'plate', { rim: 'brass', flare: 0.016 }).strap('leather', 1);
  k.knee(-1, 'plate').knee(1, 'plate');
  for (let i = 0; i < 3; i++) { const q = k.on(ell(0.001), 0.35 - i * 0.28, c[1] + 0.1 - i * 0.055, 0.034); k.bottle(i === 1 ? 'pale' : 'glow', 'chest', [(q.lo[0] + q.hi[0]) / 2, c[1] + 0.1 - i * 0.055, (q.lo[2] + q.hi[2]) / 2], 0.62, 0.5); }
  const fan = (count: number, len: number, lean: number) => {
    for (let i = 0; i < count; i++) for (const o of [-0.012, 0.012]) {
      const u = i / (count - 1), a = -0.35 + u * 2.3, x = lean * (0.3 + u * 0.5);
      k.lock('hair', [[o, 0.034 + Math.cos(a) * 0.09, Math.sin(-a) * 0.1 + 0.02], [o * 2 + x * 0.05, 0.05 + Math.cos(a) * (0.13 + len * 0.5), 0.02 - Math.sin(a) * (0.13 + len * 0.45)], [o * 2 + x * 0.16, 0.04 + Math.cos(a) * (0.12 + len) + 0.02, -Math.sin(a) * (0.16 + len) - 0.03]], 0.021, 0.004);
    }
  };
  k.mod('headA', 6500, 0.0042).face({ fem: true, jaw: 0.86 }).brows(); k.scalp('hair', 0.004, 0.055); fan(8, 0.15, 1);
  k.h('brass', tor(0.011, 0.003), [0.097, -0.03, -0.002]);
  k.mod('headB', 6500, 0.0042).face({ fem: true, jaw: 0.9 }).brows(); k.scalp('hair', 0.012, 0.035);
  for (let i = 0; i < 9; i++) { const a = -1.9 + i * 0.36; k.lock('hair', [[Math.sin(a) * 0.05, 0.12, Math.cos(a) * 0.04 - 0.02], [0.08 + Math.sin(a) * 0.06, 0.09, Math.cos(a) * 0.08 - 0.02], [0.125 + Math.sin(a) * 0.02, -0.03 - (i % 3) * 0.02, Math.cos(a) * 0.08 - 0.01]], 0.024, 0.006); }
  k.mod('headC', 6500, 0.0042).face({ fem: true, jaw: 0.86, mouth: 0 }).brows(); k.scalp('hair', 0.01, 0.045);
  k.h('leather', ell(0.05, 0.042, 0.05), [0, -0.05, 0.062]); for (const s of LR) k.h('brass', cyl(0.017, 0.02, 0.016), [s * 0.04, -0.064, 0.1], 1.3, 0, s * -0.5);
  k.h('hair', ell(0.042, 0.04, 0.042), [0, 0.135, -0.06]); for (let i = 0; i < 6; i++) k.lock('hair', [[0, 0.14, -0.08], [(i - 2.5) * 0.02, 0.1, -0.15], [(i - 2.5) * 0.034, -0.06 - (i % 2) * 0.04, -0.15]], 0.018, 0.004);
  k.mod('headL', 8000, 0.0042).face({ fem: true, jaw: 0.86 }).brows(); k.scalp('hair', 0.006, 0.055); fan(11, 0.24, 1.6);
  k.h('brass', both(shell(ell(0.094, 0.1, 0.11), 0.008), box(0.2, 0.011, 0.2, 0.002)), [0, 0.066, -0.012], -0.16); k.h('glow', ell(0.013, 0.017, 0.009), [0, 0.078, 0.103]);
  // Sleek chem-synth vial harness on a compact backplate
  const bz = c[2] - k.L.chestD - 0.04;
  k.mod('pack', 5000);
  k.add('plate', 'chest', at(box(0.064, 0.092, 0.018, 0.01), [0, c[1] + 0.06, bz + 0.014]));
  for (let i = -1; i <= 1; i++) {
    const x = i * 0.036, tilt = i * -0.14;
    k.add('glow', 'chest', at(cyl(0.015, 0.015, 0.068, 0.008), [x, c[1] + 0.075, bz - 0.018], 0, 0, tilt));
    k.add('brass', 'chest', at(cyl(0.018, 0.018, 0.012, 0.004), [x - Math.sin(tilt) * 0.07, c[1] + 0.075 + Math.cos(tilt) * 0.07, bz - 0.018], 0, 0, tilt));
    k.add('brass', 'chest', at(cyl(0.018, 0.018, 0.012, 0.004), [x + Math.sin(tilt) * 0.068, c[1] + 0.075 - Math.cos(tilt) * 0.068, bz - 0.018], 0, 0, tilt));
  }
  k.add('brass', 'chest', at(box(0.094, 0.008, 0.022, 0.003), [0, c[1] + 0.075, bz - 0.004]));
  for (const s of LR) k.add('dark', 'chest', tube([[s * 0.036, c[1] + 0.14, bz - 0.018], [s * 0.075, c[1] + 0.18, bz + 0.02], [s * 0.095, c[1] + 0.12, c[2] + 0.02]], 0.007));
  k.mod('cloak', 4000); k.drape('cloth2', k.cape, { c: [-0.05, 0, c[2]], y0: n[1] - 0.02, y1: 0.42, r0: 0.13, r1: 0.27, sz: 0.85, folds: 6, amp: 0.02, from: -PI, to: -1.15, hem: (a) => 0.05 * Math.sin(a * 5) });
  k.add('plate2', 'chest', both(shell(grow(k.torso, 0.016), 0.016), at(box(0.3, 0.035, 0.3, 0.02), [0, n[1] - 0.045, 0], 0, 0, -0.12)));
  k.mod('leader', 4500); k.pauldron(1, 'plate', { r: 0.95, rim: 'brass', lames: 1 });
  for (let i = 0; i < 6; i++) { const a = -0.6 + i * 0.28; k.add('hair', 'clavicleL', tube([[k.w('upperArmL')[0], k.w('upperArmL')[1] + 0.06, -0.02], [k.w('upperArmL')[0] - 0.05, k.w('upperArmL')[1] + 0.16, -0.06 + a * 0.08], [k.w('upperArmL')[0] - 0.12, k.w('upperArmL')[1] + 0.16 - i * 0.02, -0.1 + a * 0.16]], 0.017, 0.004, 9)); }
  k.greave(-1, 'plate').greave(1, 'plate');
  k.mod('champ', 3500); k.bracer(-1, 'plate', { rim: 'brass', flare: 0.02 }).greave(-1, 'plate').greave(1, 'plate');
  return k;
}

/** House Goliath: hulking furnace-plate brutes with towering punk mohawks, jaw rebreathers and stimm-packs. */
function kilnWardens() {
  const k = new Kit('goliath'), n = k.w('neck'), c = k.w('chest'), p = k.w('pelvis'), W = k.L.chestW;
  k.mod('body', 15000).torsoBody('skin').arms('skin', 1, 1.28).legs('cloth').hands('leather', 0.96).boots('leather', { toe: 'steel', shaft: 0.14, wide: 1.14, cuff: 'dark' });
  k.trophy(0.75).grenade(-0.8).keys(1.2).bootKnife(1);
  k.plate('cloth', 'pelvis', k.torso, at(box(0.5, 0.12, 0.5, 0), [0, p[1] - 0.05, 0]), 0.0, 0.012);
  k.belt('leather', 'steel', 0.06, 0.022, 0.044); k.add('steel', 'pelvis', k.on(at(tor(0.042, 0.011), [0, 0, 0], PI / 2), 0, p[1] + 0.06, 0.045));
  for (const s of LR) k.bracer(s, 'plate', { flare: 0.014, len: 0.13, rim: 'steel' });
  k.drape('leather', k.tail, { y0: p[1] + 0.05, y1: p[1] - 0.31, r0: k.L.hipW + 0.024, r1: 0.23, sz: 0.84, folds: 5, amp: 0.012, th: 0.011, from: -0.68, to: 0.68, hem: (a) => 0.045 * Math.abs(a) });
  // Classic Goliath riveted furnace-plate cuirass, spiked shoulder plate and heavy iron greaves
  k.mod('plate', 9000);
  k.chestPlate('plate', { y0: 0.0, y1: 0.26, w: 0.88, gap: 0.008, t: 0.018, back: false, trim: 'steel' });
  k.plate('dark', 'spine', k.torso, at(box(W * 0.72, 0.05, 0.3, 0.014), [0, k.w('spine')[1] + 0.04, 0.25]), 0.006, 0.014);
  for (const s of LR) {
    for (let i = 0; i < 3; i++) k.add('steel', 'chest', k.on(ell(0.011), s * (0.28 + i * 0.22), c[1] + 0.22 - i * 0.075, 0.03));
    k.add('leather', 'chest', tube([[s * W * 0.58, c[1] + 0.27, c[2] + 0.13], [s * W * 0.64, n[1] + 0.045, c[2]], [s * W * 0.54, c[1] + 0.18, c[2] - k.L.chestD - 0.008], [s * W * 0.28, c[1] + 0.02, c[2] - k.L.chestD - 0.012]], 0.017));
  }
  k.pauldron(-1, 'plate', { r: 1.12, rim: 'steel', lames: 2, tilt: 0.3, rivets: 'steel' });
  { const a = k.w('upperArmL'); for (let i = -1; i <= 1; i++) k.add('steel', 'clavicleL', at(lathe([[0, 0], [0.02, 0], [0.004, 0.075], [0, 0.075]]), [a[0] - 0.085, a[1] + 0.105, a[2] + i * 0.068], i * 0.25, 0, 0.42)); }
  for (const s of LR) k.greave(s, 'plate', { knee: 'plate2', trim: 'steel' });
  // Towering punk mohawk + jaw rebreather helpers
  const mohawk = (h: number, count: number, sweep = 0) => {
    for (let i = 0; i < count; i++) {
      const u = i / (count - 1), z = 0.078 - u * 0.18, rise = h * (0.88 + 0.24 * Math.sin(u * PI));
      k.lock('hair', [[0, 0.115 - u * 0.012, z], [0, 0.115 + rise * 0.55, z - 0.018 - sweep * 0.02], [0, 0.115 + rise, z - 0.045 - sweep * 0.055]], 0.026, 0.005);
    }
    k.h('hair', box(0.019, 0.024, 0.095, 0.008), [0, 0.122, -0.015], -0.15);
  };
  const rebreather = (heavy: boolean) => {
    k.h('steel', minus(ell(0.084, 0.054, 0.084), at(box(0.2, 0.1, 0.2, 0), [0, 0.116, 0])), [0, -0.068, 0.036]);
    for (let i = -2; i <= 2; i++) k.h('dark', box(0.005, 0.022, 0.014, 0.002), [i * 0.018, -0.072, 0.116]);
    for (const s of LR) {
      k.h('plate2', cyl(0.022, 0.025, 0.024, 0.004), [s * 0.064, -0.074, 0.082], 1.25, 0, s * -0.65);
      if (heavy) k.add('dark', 'head', tube([k.P(s * 0.068, -0.078, 0.075), k.P(s * 0.115, -0.105, 0.01), [s * W * 0.45, n[1] - 0.02, c[2] - 0.06]], 0.012, 0.012, 16, (t) => 1 + 0.18 * Math.sin(t * 95)));
    }
  };
  k.mod('headA', 6500, 0.0042).face({ jaw: 1.25, brow: 1.45 }).brows('hair', 1.6); mohawk(0.145, 7, 0.2);
  for (let i = -1; i <= 1; i++) k.h('steel', ell(0.006), [i * 0.024, 0.062, 0.098]);
  k.mod('headB', 6500, 0.0042).face({ jaw: 1.25, brow: 1.45, mouth: 0 }).brows('hair', 1.6); mohawk(0.175, 8, 0.5); rebreather(true);
  k.mod('headC', 6500, 0.0042).face({ jaw: 1.28, brow: 1.5, mouth: 0 }).brows('hair', 1.5); rebreather(false);
  k.h('steel', cyl(0.027, 0.03, 0.018, 0.004), [0.038, 0.01, 0.088], PI / 2, 0.25); k.h('glow', ell(0.02, 0.02, 0.009), [0.04, 0.01, 0.104], 0, 0.25);
  k.h('steel', both(shell(ell(0.095, 0.104, 0.11), 0.011), at(box(0.065, 0.045, 0.09, 0.008), [0.042, 0.085, 0.02])), [0, 0.034, -0.014]);
  k.mod('headL', 8000, 0.0042).face({ jaw: 1.3, brow: 1.55, mouth: 0 }).brows('hair', 1.7); mohawk(0.22, 9, 0.8); rebreather(true);
  // Forge Tyrant iron brow-plate, cheek guards and glowing bionic optic
  k.h('plate', both(shell(ell(0.098, 0.106, 0.114), 0.013), at(box(0.2, 0.024, 0.14, 0.005), [0, 0.062, 0.065])), [0, 0.028, -0.01]);
  k.h('steel', cyl(0.029, 0.032, 0.018, 0.004), [-0.038, 0.01, 0.09], PI / 2, -0.25); k.h('glow', ell(0.022, 0.022, 0.009), [-0.04, 0.01, 0.106], 0, -0.25);
  for (const s of LR) k.h('steel', box(0.012, 0.05, 0.04, 0.004), [s * 0.088, -0.02, 0.03], 0, s * 0.25);
  // Twin-cylinder industrial furnace & stimm backpack
  const bz = c[2] - k.L.chestD - 0.065, by = c[1] + 0.11;
  k.mod('pack', 6000);
  k.add('plate', 'chest', at(box(0.115, 0.125, 0.046, 0.018), [0, by, bz]));
  k.add('dark', 'chest', at(box(0.075, 0.07, 0.014, 0.006), [0, by, bz - 0.045]));
  for (let i = -2; i <= 2; i++) k.add('steel', 'chest', at(box(0.065, 0.006, 0.012, 0.002), [0, by + i * 0.022, bz - 0.056]));
  for (const s of LR) {
    k.add('glow', 'chest', at(cyl(0.038, 0.038, 0.095, 0.012), [s * 0.135, by, bz - 0.015]));
    k.add('brass', 'chest', at(cyl(0.042, 0.036, 0.022, 0.006), [s * 0.135, by + 0.105, bz - 0.015]));
    k.add('steel', 'chest', at(cyl(0.042, 0.042, 0.02, 0.006), [s * 0.135, by - 0.105, bz - 0.015]));
    k.add('steel', 'chest', cap([s * 0.085, by + 0.1, bz], [s * 0.11, by + 0.27, bz - 0.025], 0.022));
    k.add('dark', 'chest', at(tor(0.024, 0.006), [s * 0.11, by + 0.26, bz - 0.025]));
  }
  k.mod('cloak', 3500); k.drape('leather', k.cape, { c: [0, 0, c[2]], y0: c[1] - 0.1, y1: 0.36, r0: 0.2, r1: 0.3, sz: 0.85, folds: 5, amp: 0.018, th: 0.011, from: PI - 0.95, to: PI + 0.95 });
  k.mod('leader', 6000);
  k.pauldron(1, 'plate', { r: 1.08, rim: 'steel', lames: 2, tilt: 0.3, rivets: 'steel' });
  { const a = k.w('upperArmR'); for (let i = -1; i <= 1; i++) k.add('steel', 'clavicleR', at(lathe([[0, 0], [0.02, 0], [0.004, 0.08], [0, 0.08]]), [a[0] + 0.085, a[1] + 0.105, a[2] + i * 0.068], i * 0.25, 0, -0.42)); }
  k.chain('steel', 'chest', [[-W * 0.72, c[1] + 0.21, c[2] + 0.17], [-W * 0.2, c[1] + 0.03, c[2] + 0.24], [W * 0.4, c[1] + 0.02, c[2] + 0.23], [W * 0.75, c[1] + 0.17, c[2] + 0.16]], 0.017);
  k.skull('chest', [0, c[1] + 0.04, c[2] + k.L.chestD + 0.06], 1.15);
  k.mod('champ', 4500); k.pauldron(1, 'plate', { r: 0.96, rim: 'steel', lames: 1, tilt: 0.3, rivets: 'steel' }); k.bottle('glow', 'pelvis', [k.L.hipW + 0.06, p[1] - 0.01, 0.05], 1.4).bottle('glow', 'pelvis', [k.L.hipW + 0.055, p[1] - 0.01, -0.02], 1.25);
  return k;
}

/** House Van Saar: sleek armoured Archeotek bodygloves, faceted cyber-visors, high topknots and glowing rad-cores. */
function bellDivers() {
  const k = new Kit('vansaar'), n = k.w('neck'), c = k.w('chest'), p = k.w('pelvis');
  k.mod('body', 15000).torsoBody('cloth').arms('cloth').legs('cloth').hands('dark').boots('plate', { sole: 'dark', shaft: 0.17, cuff: 'plate2' });
  k.pocket(-1, 'plate').pocket(1, 'plate').grenade(0.9, -0.03, 'plate2');
  for (const s of LR) for (let i = 0; i < 4; i++) { const e = k.w(s < 0 ? 'forearmL' : 'forearmR'), kn = k.w(s < 0 ? 'shinL' : 'shinR'); k.add('dark', k.arm(s), at(tor(0.036 * k.L.build.arm + 0.004, 0.007), [e[0], e[1] + 0.036 - i * 0.017, e[2]])); k.add('dark', k.leg(s), at(tor(0.05 * k.L.build.legT + 0.002, 0.008), [kn[0], kn[1] + 0.1 - i * 0.019, kn[2] + 0.006])); }
  k.belt('plate', 'glow', 0.045); k.pouch(1.5, 0.0, 0.95, 'plate').pouch(-1.5, 0, 0.95, 'plate');
  // Sleek angled high-tech cyber-gorget instead of a diving bell collar
  k.add('plate', 'chest', at(minus(lathe([[0.068, -0.012], [0.102, -0.025], [0.106, 0.01], [0.088, 0.048], [0.072, 0.045], [0.068, 0.01]]), at(box(0.06, 0.09, 0.1, 0.01), [0, 0.04, 0.09])), [0, n[1] - 0.008, n[2]]));
  k.add('plate2', 'chest', at(tor(0.086, 0.007), [0, n[1] + 0.032, n[2]], 0.1));
  k.mod('plate', 7000).chestPlate('plate', { y0: 0.01, y1: 0.27, w: 0.94, trim: 'plate2' });
  for (let i = 0; i < 3; i++) k.plate('plate', 'spine', k.torso, at(box(0.085 - i * 0.006, 0.018, 0.3, 0.008), [0, k.w('spine')[1] + 0.07 - i * 0.038, 0.3]), 0.007, 0.011);
  // Iconic circular cyan chest rad-core
  k.add('steel', 'chest', k.on(at(cyl(0.036, 0.036, 0.014, 0.004), [0, 0, 0], PI / 2), 0, c[1] + 0.12, 0.026));
  k.add('glow', 'chest', k.on(ell(0.025, 0.025, 0.011), 0, c[1] + 0.12, 0.035));
  for (const s of LR) {
    k.pauldron(s, 'plate', { r: 0.88, rim: 'plate2', cut: -0.25 }).bracer(s, 'plate', { rim: 'plate2' }).greave(s, 'plate', { full: true, knee: 'plate', trim: 'plate2' });
    k.add('dark', 'chest', tube([[s * 0.055, c[1] + 0.04, c[2] + 0.14], [s * 0.145, c[1] - 0.01, c[2] + 0.1], [s * 0.14, c[1] + 0.03, c[2] - 0.1]], 0.01, 0.01, 14, (t) => 1 + 0.16 * Math.sin(t * 95)));
  }
  // Faceted angular Van Saar cyber-helms (no round diving bubble)
  const helm = (v: number) => {
    const shellH = blend(0.022, ell(0.094, 0.108, 0.116), at(box(0.068, 0.048, 0.072, 0.022), [0, -0.055, 0.034]), at(box(0.034, 0.04, 0.095, 0.014), [0, 0.088, -0.02], -0.2));
    k.h('plate', shellH, [0, 0.015, -0.006]);
    const vis = v === 0
      ? at(box(0.098, 0.018, 0.08, 0.007), [0, 0.014, 0.095])
      : v === 1
      ? any(at(box(0.032, 0.016, 0.08, 0.006), [-0.036, 0.016, 0.095], 0, -0.25, -0.14), at(box(0.032, 0.016, 0.08, 0.006), [0.036, 0.016, 0.095], 0, 0.25, 0.14))
      : at(box(0.106, 0.026, 0.085, 0.01), [0, 0.014, 0.095]);
    k.h('dark', both(shell(grow(shellH, 0.001), 0.008), grow(vis, 0.009)), [0, 0.015, -0.006]);
    k.h('glow', both(shell(grow(shellH, 0.002), 0.012), vis), [0, 0.015, -0.006]);
    k.h('plate2', both(shell(shellH, 0.007), box(0.014, 0.16, 0.24, 0.003)), [0, 0.055, -0.008]);
    for (const s of LR) { k.h('plate2', box(0.014, 0.032, 0.042, 0.006), [s * 0.094, 0.006, -0.01]); k.h('steel', cyl(0.012, 0.014, 0.018), [s * 0.032, -0.068, 0.095], 1.25, s * 0.25); }
  };
  k.mod('headA', 5500, 0.0042); helm(0);
  k.mod('headB', 5500, 0.0042); helm(1);
  // Iconic Van Saar bare head with high braided topknot ponytail & glowing targeting monocle
  k.mod('headC', 6500, 0.0042).face({ jaw: 0.94, brow: 1.05 }).brows(); k.scalp('hair', 0.006, 0.055);
  k.h('steel', cyl(0.024, 0.022, 0.016, 0.004), [0, 0.135, -0.028], -0.25);
  for (let i = 0; i < 6; i++) {
    const a = (i - 2.5) * 0.22;
    k.lock('hair', [[a * 0.018, 0.145, -0.03], [a * 0.045, 0.14, -0.115], [a * 0.065, -0.05 - (i % 2) * 0.045, -0.145]], 0.02, 0.005);
  }
  k.h('steel', cyl(0.022, 0.024, 0.012), [0.036, 0.01, 0.092], PI / 2, 0.22); k.h('glow', ell(0.016, 0.016, 0.007), [0.038, 0.01, 0.104], 0, 0.22);
  k.h('plate', both(shell(ell(0.096, 0.1, 0.11), 0.008), at(box(0.2, 0.016, 0.18, 0.004), [0, 0.01, -0.01])), [0, 0.01, -0.008]);
  k.mod('headL', 6500, 0.0042); helm(2);
  k.h('plate2', at(box(0.008, 0.065, 0.085, 0.004), [0, 0.125, -0.035], -0.35), [0, 0.01, 0]);
  for (const s of LR) k.h('plate2', at(box(0.006, 0.055, 0.026, 0.004), [0, 0.045, 0]), [s * 0.104, 0.035, -0.028], -0.55, 0, s * -0.18);
  // Sleek geometric Archeotek rad-core backpack
  const bz = c[2] - k.L.chestD - 0.042;
  k.mod('pack', 6000);
  k.add('plate', 'chest', at(box(0.088, 0.135, 0.036, 0.016), [0, c[1] + 0.085, bz]));
  k.add('steel', 'chest', at(tor(0.046, 0.009), [0, c[1] + 0.1, bz - 0.038], PI / 2));
  k.add('glow', 'chest', at(cyl(0.036, 0.036, 0.012, 0.004), [0, c[1] + 0.1, bz - 0.038], PI / 2));
  for (const s of LR) {
    k.add('plate2', 'chest', at(box(0.016, 0.125, 0.032, 0.006), [s * 0.098, c[1] + 0.09, bz - 0.008], 0, 0, s * -0.14));
    k.add('glow', 'chest', at(box(0.006, 0.075, 0.01, 0.002), [s * 0.106, c[1] + 0.09, bz - 0.026], 0, 0, s * -0.14));
  }
  k.mod('cloak', 2500); k.drape('cloth2', k.tail, { y0: p[1] + 0.03, y1: p[1] - 0.3, r0: k.L.hipW + 0.014, r1: 0.2, sz: 0.86, folds: 4, amp: 0.006, from: PI - 0.8, to: PI + 0.8 });
  // Sleek twin-blade dorsal energy/sensor vanes for Van Saar Prime (replacing satellite dish)
  k.mod('leader', 5000);
  for (const s of LR) {
    k.add('plate', 'chest', at(box(0.011, 0.18, 0.036, 0.005), [s * 0.085, c[1] + 0.33, bz - 0.015], -0.22, 0, s * -0.28));
    k.add('glow', 'chest', at(box(0.005, 0.13, 0.01, 0.002), [s * 0.096, c[1] + 0.34, bz - 0.036], -0.22, 0, s * -0.28));
    k.plate('plate2', `clavicle${s < 0 ? 'L' : 'R'}`, k.torso, at(box(0.034, 0.055, 0.2, 0.01), [s * 0.105, n[1] - 0.05, 0.1]), 0.022, 0.01);
  }
  k.mod('champ', 3500); k.add('steel', 'chest', cap([-0.08, c[1] + 0.18, bz], [-0.1, c[1] + 0.42, bz - 0.025], 0.007)); k.add('glow', 'chest', at(box(0.008, 0.055, 0.016, 0.003), [-0.1, c[1] + 0.4, bz - 0.025]));
  return k;
}

/** House Orlock: industrial biker gangers in heavy leather vests, iron shoulder plates, bandanas and goggles. */
function treadHaulers() {
  const k = new Kit('orlock'), n = k.w('neck'), c = k.w('chest'), p = k.w('pelvis');
  k.mod('body', 15000).torsoBody('cloth2').legs('cloth').hands('leather').boots('leather', { shaft: 0.13, toe: 'steel', straps: 'dark', wide: 1.06 });
  k.pocket(-1, 'cloth').pocket(1, 'cloth').grenade(0.7).grenade(-0.65).keys(-1.7);
  k.arms('skin', 1, 1.12); for (const s of LR) { const e = k.w(s < 0 ? 'forearmL' : 'forearmR'), f = k.armForm(s, 1.08); k.plate('cloth', k.arm(s), f, at(box(0.2, 0.17, 0.2, 0), [e[0], e[1] + 0.19, 0]), 0, 0.012); k.add('cloth', k.arm(s), at(tor(0.046 * k.L.build.arm, 0.014), [e[0], e[1] + 0.025, e[2]])); const kn = k.w(s < 0 ? 'shinL' : 'shinR'); k.plate('leather', k.leg(s), k.legForm(s), at(box(0.06, 0.07, 0.08, 0.02), [kn[0], kn[1] + 0.05, kn[2] + 0.09]), 0.002, 0.01); }
  k.plate('cloth', k.body, k.torso, at(minus(box(0.5, 0.2, 0.5, 0), box(k.L.chestW * 0.72, 0.2, 0.6, 0.01)), [0, c[1] + 0.17, 0]), 0, 0.009);
  k.belt('leather', 'steel', 0.045); k.pouch(-1.1).pouch(1.3).pouch(2.2, 0, 1.15); k.chain('steel', 'pelvis', [[0.12, p[1] + 0.03, 0.1], [0.18, p[1] - 0.09, 0.05], [0.13, p[1] + 0.02, -0.08]], 0.013);
  k.drape('leather', k.body, { c: [0, 0, c[2] * 0.7], y0: c[1] - 0.02, y1: p[1] - 0.02, r0: k.L.chestW + 0.004, r1: k.L.hipW + 0.035, sz: 0.8, folds: 6, amp: 0.006, th: 0.01, from: 0.45, to: PI * 2 - 0.45 });
  k.mod('plate', 8000); const vest = both(shell(grow(k.torso, 0.006), 0.018), at(box(k.L.chestW * 1.05, 0.17, 0.4, 0.03), [0, c[1] + 0.12, c[2]])); k.add('leather', k.body, minus(vest, at(box(0.034, 0.3, 0.2, 0), [0, c[1] + 0.1, c[2] + 0.2])));
  for (let i = 0; i < 4; i++) for (const s of LR) k.plate('leather', k.body, k.torso, at(box(k.L.chestW * 0.4, 0.017, 0.2, 0.01), [s * k.L.chestW * 0.62, c[1] + 0.01 + i * 0.052, c[2] + 0.2]), 0.02, 0.012);
  // Classic Orlock riveted iron shoulder pauldrons instead of rubber tyre treads
  const ironPad = (s: Side, r = 1) => {
    k.pauldron(s, 'plate', { r, rim: 'steel', lames: 1, tilt: 0.32, rivets: 'steel' });
    const a = k.w(s < 0 ? 'upperArmL' : 'upperArmR');
    k.add('steel', s < 0 ? 'clavicleL' : 'clavicleR', at(box(0.014, 0.014, 0.11 * r, 0.004), [a[0] + s * 0.075 * r, a[1] + 0.075 * r, a[2]], 0, 0, s * -0.35));
  };
  ironPad(-1, 1.04); k.bracer(1, 'plate', { rim: 'steel' });
  const bandana = () => {
    k.h('plate2', both(shell(ell(0.094, 0.102, 0.108), 0.011), box(0.2, 0.022, 0.2, 0.004)), [0, 0.068, -0.012], -0.1);
    for (const s of LR) k.lock('plate2', [[s * 0.012, 0.055, -0.118], [s * 0.03, 0.01, -0.145], [s * 0.045, -0.055, -0.14]], 0.015, 0.005);
  };
  // Head A: Classic Orlock biker bandana + forehead goggles + handlebar moustache
  k.mod('headA', 6500, 0.0042).face({ jaw: 1.12, brow: 1.2 }).brows('hair', 1.4); k.scalp('hair', 0.012, 0.04); bandana();
  for (const s of LR) {
    k.h('steel', minus(cyl(0.028, 0.028, 0.016), cyl(0.02, 0.02, 0.03)), [s * 0.036, 0.076, 0.088], 1.15, s * 0.2);
    k.h('glow', ell(0.021, 0.021, 0.008), [s * 0.036, 0.076, 0.092], -0.35, s * 0.2);
    k.lock('hair', [[s * 0.004, -0.043, 0.112], [s * 0.034, -0.052, 0.106], [s * 0.054, -0.085, 0.086]], 0.012, 0.005);
  }
  // Head B: Swept biker hair / mullet + full rugged beard + bandana
  k.mod('headB', 6500, 0.0042).face({ jaw: 1.14, brow: 1.25 }).brows('hair', 1.4); k.scalp('hair', 0.014, 0.03); bandana();
  for (let i = 0; i < 6; i++) k.lock('hair', [[(i - 2.5) * 0.024, 0.09, -0.06], [(i - 2.5) * 0.028, 0.02, -0.125], [(i - 2.5) * 0.03, -0.07 - (i % 2) * 0.02, -0.115]], 0.02, 0.006);
  for (let i = 0; i < 8; i++) k.lock('hair', [[(i - 3.5) * 0.019, -0.05 + Math.abs(i - 3.5) * 0.006, 0.075 - Math.abs(i - 3.5) * 0.009], [(i - 3.5) * 0.02, -0.1, 0.085 - Math.abs(i - 3.5) * 0.01], [(i - 3.5) * 0.013, -0.135, 0.085]], 0.018, 0.008);
  // Head C: Heavy industrial goggles over eyes + lower-face dust bandana
  k.mod('headC', 6000, 0.0042).face({ jaw: 1.08, brow: 1.15, mouth: 0 }).brows(); k.scalp('hair', 0.014, 0.04);
  k.h('plate2', blend(0.02, ell(0.082, 0.054, 0.078), at(ell(0.045, 0.045, 0.03), [0, -0.055, 0.035])), [0, -0.062, 0.034]);
  for (const s of LR) { k.h('steel', minus(cyl(0.031, 0.031, 0.018), cyl(0.022, 0.022, 0.03)), [s * 0.038, 0.012, 0.088], PI / 2, s * 0.25); k.h('glow', ell(0.023, 0.023, 0.009), [s * 0.038, 0.012, 0.093], 0, s * 0.25); }
  k.h('leather', both(shell(ell(0.093, 0.1, 0.107), 0.006), box(0.2, 0.01, 0.2, 0)), [0, 0.012, -0.012]);
  // Head L: Orlock Road Captain — swept biker mane, brow bandana, bionic eye and rugged beard
  k.mod('headL', 7500, 0.0042).face({ jaw: 1.18, brow: 1.3 }).brows('hair', 1.5); k.scalp('hair', 0.016, 0.025); bandana();
  for (let i = 0; i < 7; i++) k.lock('hair', [[(i - 3) * 0.022, 0.12, 0.01], [(i - 3) * 0.028, 0.135, -0.075], [(i - 3) * 0.032, 0.02 - (i % 2) * 0.03, -0.13]], 0.022, 0.006);
  k.h('steel', cyl(0.028, 0.03, 0.018, 0.004), [0.038, 0.01, 0.09], PI / 2, 0.24); k.h('glow', ell(0.021, 0.021, 0.009), [0.04, 0.01, 0.106], 0, 0.24);
  for (const s of LR) { k.lock('hair', [[s * 0.004, -0.043, 0.112], [s * 0.04, -0.05, 0.108], [s * 0.072, -0.034, 0.085]], 0.014, 0.005); k.lock('hair', [[s * 0.088, 0.02, 0.02], [s * 0.086, -0.03, 0.035], [s * 0.064, -0.078, 0.062]], 0.018, 0.012); }
  // Industrial ammo-crate and twin fuel/tool canister backpack
  const bz = c[2] - k.L.chestD - 0.058;
  k.mod('pack', 5000);
  k.add('plate', 'chest', at(box(0.098, 0.1, 0.046, 0.014), [0, c[1] + 0.055, bz]));
  k.add('steel', 'chest', at(box(0.104, 0.018, 0.05, 0.006), [0, c[1] + 0.115, bz]));
  for (const s of LR) {
    k.add('steel', 'chest', at(cyl(0.032, 0.032, 0.09, 0.01), [s * 0.115, c[1] + 0.065, bz - 0.005]));
    k.add('brass', 'chest', at(cyl(0.018, 0.018, 0.018), [s * 0.115, c[1] + 0.165, bz - 0.005]));
  }
  k.add('leather', 'chest', at(box(0.104, 0.018, 0.052, 0.006), [0, c[1] + 0.02, bz]));
  k.mod('cloak', 4000); k.drape('leather', k.tail, { y0: p[1] + 0.05, y1: 0.42, r0: k.L.hipW + 0.026, r1: 0.25, sz: 0.85, folds: 7, amp: 0.016, th: 0.01, from: 0.55, to: PI * 2 - 0.55 });
  k.mod('leader', 6000); ironPad(1, 1.06); k.chain('steel', 'chest', [[-0.16, c[1] + 0.24, c[2] + 0.12], [-0.03, c[1] + 0.05, c[2] + 0.17], [0.13, c[1] - 0.02, c[2] + 0.14]], 0.017); k.add('leather', 'neck', at(minus(lathe([[0.09, 0], [0.132, 0.078], [0.116, 0.082], [0.076, 0]]), at(box(0.09, 0.3, 0.2, 0), [0, 0, 0.17])), [0, n[1] - 0.012, n[2]]));
  k.mod('champ', 5000); k.greave(-1, 'plate').greave(1, 'plate').knee(1, 'plate').knee(-1, 'plate').strap('leather', -1); for (let i = 0; i < 6; i++) k.add('brass', 'chest', k.on(cyl(0.009, 0.009, 0.022), 0.6 - i * 0.23, c[1] + 0.19 - i * 0.045, 0.038, -0.7));
  return k;
}

/** "Lantern Pilgrims": hooded salvage penitents in patched sackcloth, carrying lamps and a scrap shrine. */
function lanternPilgrims() {
  const k = new Kit('cawdor'), n = k.w('neck'), c = k.w('chest'), p = k.w('pelvis'), h = k.w('head');
  k.mod('body', 15000).torsoBody('cloth').arms('cloth', 1.12, 0.4).legs('cloth').hands('skin').boots('leather', { shaft: 0.1, straps: 'cloth2' });
  k.trophy(0.62, -0.05, 1.15).keys(1.5).bootKnife(1);
  for (const s of LR) { const hd = k.w(s < 0 ? 'handL' : 'handR'); k.add('cloth', k.arm(s), at(minus(cyl(0.056, 0.04, 0.05, 0.004), cyl(0.046, 0.03, 0.055)), [hd[0], hd[1] + 0.07, hd[2]])); for (let i = 0; i < 3; i++) k.add('cloth2', k.arm(s), at(tor(0.03, 0.007), [hd[0], hd[1] + 0.035 + i * 0.012, hd[2]], 0.15 * (i - 1))); }
  const rag = (a: number) => 0.035 * Math.sin(a * 7) + 0.022 * Math.sin(a * 17 + 1);
  k.drape('cloth', k.tail, { y0: p[1] + 0.06, y1: 0.24, r0: k.L.hipW + 0.012, r1: 0.25, sz: 0.88, folds: 8, amp: 0.018, th: 0.009, from: 0.3, to: PI * 2 - 0.12, hem: rag });
  k.drape('cloth2', k.tail, { y0: p[1] + 0.065, y1: 0.4, r0: k.L.hipW + 0.036, r1: 0.275, sz: 0.88, folds: 6, amp: 0.014, th: 0.009, from: -1.5, to: 0.5, hem: rag, phase: 1 });
  for (const y of [0.05, 0.075]) k.plate('leather', 'pelvis', k.torso, at(box(0.5, 0.009, 0.5, 0), [0, p[1] + y, 0]), 0.03, 0.014); k.add('leather', k.tail, tube([[0.05, p[1] + 0.06, 0.16], [0.07, p[1] - 0.06, 0.2], [0.06, p[1] - 0.17, 0.215]], 0.009)); k.pouch(-1.3, -0.01, 1.2).pouch(1.9, -0.01);
  k.mod('plate', 6000); // mismatched salvage plates sewn on
  k.add('plate', 'chest', k.on(box(0.06, 0.05, 0.007, 0.006), -0.35, c[1] + 0.11, 0.014, 0.12)); k.add('steel', 'chest', k.on(box(0.05, 0.038, 0.007, 0.004), 0.45, c[1] + 0.05, 0.016, -0.16)); k.add('plate2', 'chest', k.on(at(cyl(0.036, 0.036, 0.007), [0, 0, 0], PI / 2), 0.32, c[1] + 0.14, 0.018));
  k.pauldron(-1, 'plate', { r: 0.95, rivets: 'brass', cut: -0.2 }).knee(1, 'steel').strap('leather', 1);
  const hood = (m: number) => {
    const o = blend(0.03, ell(0.112, 0.124, 0.13), at(cap([0, 0.08, -0.05], [0, 0.13, -0.15], 0.05, 0.018), [0, 0, 0]), at(ell(0.12, 0.075, 0.11), [0, -0.1, -0.02]));
    const inn = any(ell(0.1, 0.112, 0.118), at(ell(0.09, 0.115, 0.13), [0, -0.005, 0.075]));
    k.h('cloth', minus(o, inn), [0, 0.026, -0.008]); k.h('cloth2', both(shell(at(ell(0.09, 0.115, 0.13), [0, -0.005, 0.075]), 0.012), shell(o, 0.007)), [0, 0.026, -0.008]);
    k.add('cloth', k.body, blend(0.03, at(ell(0.15, 0.06, 0.125), [0, n[1] - 0.012, n[2]]), at(ell(0.105, 0.06, 0.1), [0, n[1] + 0.04, h[2]])));
    if (m === 0) { k.face({ gaunt: 1, jaw: 0.92, ears: false, mouth: 0 }).brows(); k.h('cloth2', blend(0.02, ell(0.076, 0.05, 0.07)), [0, -0.062, 0.04]); for (let i = 0; i < 3; i++) k.h('cloth2', tor(0.076, 0.007), [0, -0.045 - i * 0.017, 0.032], 0.12 * (i - 1)); }
    if (m === 1) {
      // Jagged stitched-iron Cawdor zealot executioner mask
      const plate = minus(both(box(0.08, 0.108, 0.056, 0.012), at(ell(0.105, 0.135, 0.11), [0, 0.006, -0.042])), at(box(0.22, 0.22, 0.06, 0), [0, 0, -0.055]), ...LR.map((s) => at(box(0.024, 0.008, 0.07, 0.002), [s * 0.034, 0.024, 0.04], 0, 0, s * -0.22)));
      k.h('plate2', plate, [0, -0.006, 0.058]);
      k.h('steel', box(0.007, 0.095, 0.012, 0.002), [0, 0.0, 0.108]);
      k.h('steel', box(0.072, 0.01, 0.012, 0.003), [0, 0.046, 0.104]);
      k.h('dark', ell(0.072, 0.096, 0.048), [0, 0, 0.046]);
      for (let i = -2; i <= 2; i++) k.h('dark', box(0.004, 0.022, 0.012, 0.001), [i * 0.015, -0.058, 0.106]);
      for (const s of LR) k.h('brass', ell(0.0055), [s * 0.056, 0.046, 0.096]);
    }
    if (m === 2) { k.face({ gaunt: 1, jaw: 0.95, ears: false }).brows(); for (let i = 0; i < 7; i++) k.lock('hair', [[(i - 3) * 0.02, -0.07, 0.075], [(i - 3) * 0.024, -0.13, 0.095], [(i - 3) * 0.013, -0.22 + Math.abs(i - 3) * 0.02, 0.1]], 0.016, 0.004); }
  };
  k.mod('headA', 6500, 0.0045); hood(0); k.mod('headB', 6500, 0.0045); hood(1); k.mod('headC', 6500, 0.0045); hood(2);
  k.mod('headL', 8000, 0.0045); hood(1); for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.55; k.h('pale', cyl(0.013, 0.011, 0.024 + (i % 2) * 0.012), [Math.sin(a) * 0.09, 0.155 + (i % 2) * 0.01, Math.cos(a) * 0.05 - 0.01]); k.h('glow', at(ell(0.007, 0.016, 0.007), [0, 0, 0]), [Math.sin(a) * 0.09, 0.2 + (i % 2) * 0.022, Math.cos(a) * 0.05 - 0.01]); } k.h('steel', tor(0.092, 0.008), [0, 0.13, -0.012]);
  const lamp = (bone: 'chest' | 'pelvis', o: V3, s = 1) => { k.add('glow', bone, at(cyl(0.021, 0.026, 0.028), o, 0, 0, 0, s)); k.add('steel', bone, at(any(at(cyl(0.035, 0.035, 0.006), [0, -0.034, 0]), at(lathe([[0, 0.03], [0.038, 0.03], [0.014, 0.056], [0, 0.056]]), [0, 0, 0]), at(tor(0.014, 0.004), [0, 0.068, 0], PI / 2), ...[0, 1, 2, 3].map((i) => at(cyl(0.004, 0.004, 0.033), [Math.cos(i * PI / 2) * 0.03, 0, Math.sin(i * PI / 2) * 0.03]))), o, 0, 0, 0, s)); };
  const bz = c[2] - k.L.chestD - 0.07;
  k.mod('pack', 6500); k.add('leather', 'chest', minus(at(box(0.095, 0.13, 0.058, 0.008), [0, c[1] + 0.08, bz]), at(box(0.062, 0.085, 0.04, 0.02), [0, c[1] + 0.08, bz - 0.06]))); k.add('plate', 'chest', at(box(0.085, 0.01, 0.075, 0.003), [0.045, c[1] + 0.245, bz], 0, 0, -0.62)); k.add('plate', 'chest', at(box(0.085, 0.01, 0.075, 0.003), [-0.045, c[1] + 0.245, bz], 0, 0, 0.62)); k.add('glow', 'chest', at(ell(0.03, 0.045, 0.02), [0, c[1] + 0.07, bz - 0.035])); k.add('cloth2', 'chest', at(cyl(0.03, 0.03, 0.1, 0.015), [0, c[1] - 0.075, bz], 0, 0, PI / 2));
  k.mod('cloak', 4500); k.drape('cloth2', k.cape, { c: [0, 0, c[2]], y0: n[1] - 0.005, y1: 0.4, r0: 0.13, r1: 0.29, sz: 0.88, curve: 0.7, folds: 7, amp: 0.022, th: 0.009, from: PI - 1.35, to: PI + 1.35, hem: rag });
  k.mod('leader', 7000); k.add('steel', 'chest', cap([-0.12, c[1] - 0.06, bz], [-0.14, c[1] + 0.56, bz - 0.02], 0.012)); k.add('steel', 'chest', tube([[-0.14, c[1] + 0.55, bz - 0.02], [-0.12, c[1] + 0.65, bz], [-0.03, c[1] + 0.66, bz + 0.03], [0.0, c[1] + 0.6, bz + 0.03]], 0.012, 0.008)); lamp('chest', [0, c[1] + 0.51, bz + 0.03], 1.35); lamp('chest', [-0.18, c[1] + 0.4, bz - 0.02], 0.9); k.pauldron(1, 'plate2', { r: 0.9, rivets: 'brass' });
  k.mod('champ', 4000); lamp('pelvis', [0.2, p[1] - 0.09, 0.09], 1.15); k.pauldron(1, 'steel', { r: 0.92, rivets: 'brass' }).bracer(1, 'plate');
  return k;
}

/** House Delaque: gaunt bald pale cyber-spies in high-collared dark trenchcoats with shades, bionic optics and spine cables. */
function hushBrokers() {
  const k = new Kit('delaque'), n = k.w('neck'), c = k.w('chest'), p = k.w('pelvis');
  k.mod('body', 15000).torsoBody('cloth').arms('cloth', 1.1, 0.4).legs('dark').hands('dark', 0.95).boots('dark', { shaft: 0.16, wide: 0.9, sole: 'dark' });
  k.drape('cloth', k.tail, { y0: p[1] + 0.1, y1: 0.17, r0: k.L.waistW + 0.022, r1: 0.27, sz: 0.85, curve: 0.85, folds: 6, amp: 0.017, th: 0.009, from: 0.14, to: PI * 2 - 0.14 });
  k.drape('cloth2', k.tail, { y0: p[1] + 0.09, y1: 0.18, r0: k.L.waistW + 0.004, r1: 0.24, sz: 0.85, curve: 0.85, folds: 6, amp: 0.017, th: 0.007, from: 0.15, to: PI * 2 - 0.15 });
  k.plate('cloth', k.body, k.torso, at(box(0.4, 0.2, 0.4, 0), [0, c[1] + 0.06, 0]), 0.004, 0.012); for (let i = 0; i < 5; i++) for (const s of LR) k.add('steel', k.body, k.on(ell(0.008, 0.008, 0.005), s * 0.3, c[1] + 0.17 - i * 0.058, 0.02));
  k.add('cloth', k.body, minus(at(lathe([[0.075, -0.02], [0.105, 0.0], [0.144, 0.135], [0.132, 0.14], [0.09, 0.02], [0.07, 0]]), [0, n[1] - 0.01, n[2] - 0.004]), at(box(0.055, 0.3, 0.2, 0), [0, n[1] + 0.12, n[2] + 0.2])), 0);
  for (const s of LR) { const h = k.w(s < 0 ? 'handL' : 'handR'); k.add('cloth2', k.arm(s), at(minus(cyl(0.044, 0.049, 0.035), cyl(0.032, 0.036, 0.05)), [h[0], h[1] + 0.065, h[2]])); } k.belt('dark', 'steel', 0.085, 0.012, 0.016);
  k.mod('plate', 4500); for (const s of LR) k.plate('cloth2', s < 0 ? 'clavicleL' : 'clavicleR', any(k.torso, k.armForm(s, 1.1)), at(box(0.07, 0.075, 0.2, 0.03), [k.w(s < 0 ? 'upperArmL' : 'upperArmR')[0] * 0.92, k.w('upperArmL')[1] + 0.035, 0]), 0.018, 0.012); k.pouch(0.9, 0.05, 0.85, 'dark').pouch(-1.2, 0.05, 0.85, 'dark').strap('dark', -1, 0.009, 0.013);
  // Classic gaunt bald pale Delaque heads with dark shades, bionic optics and neural ports (no brass ear trumpets)
  const spyHead = (v: number) => {
    k.face({ jaw: 0.86, brow: 1.02, gaunt: 1.15, ears: true, eyes: false, mouth: v === 2 ? 0 : 0.85 });
    for (const s of LR) k.h('steel', cyl(0.011, 0.011, 0.012), [s * 0.088, 0.032, -0.022], 0, 0, PI / 2);
    if (v === 0) {
      // Classic dark narrow cyber-shades
      k.h('dark', both(shell(ell(0.095, 0.104, 0.11), 0.013), at(box(0.092, 0.02, 0.1, 0.008), [0, 0.012, 0.095])), [0, 0.004, -0.004]);
      k.h('steel', both(shell(ell(0.095, 0.104, 0.11), 0.008), at(box(0.11, 0.006, 0.16, 0.002), [0, 0.014, 0.02])), [0, 0.004, -0.004]);
      for (const s of LR) k.h('glow', ell(0.014, 0.008, 0.006), [s * 0.034, 0.016, 0.106], 0, s * 0.22);
    } else if (v === 1) {
      // Multi-lens bionic spy cluster + cranial neural jacks
      for (const [x, y, r] of [[-0.036, 0.014, 0.02], [0.028, 0.024, 0.014], [0.044, 0.002, 0.012]]) {
        k.h('steel', cyl(r + 0.006, r + 0.007, 0.015), [x, y, 0.092], PI / 2, x * 5);
        k.h('glow', ell(r, r, 0.008), [x, y, 0.104], 0, x * 5);
      }
      for (let i = 0; i < 3; i++) k.h('steel', cyl(0.009, 0.009, 0.014), [0, 0.125 - i * 0.015, 0.01 - i * 0.045], -0.4 * i);
    } else if (v === 2) {
      // Stealth vox-rebreather mask + twin glowing narrow lenses
      k.h('dark', minus(ell(0.078, 0.052, 0.082), at(box(0.2, 0.1, 0.2, 0), [0, 0.115, 0])), [0, -0.068, 0.034]);
      for (let i = -1; i <= 1; i++) k.h('steel', box(0.005, 0.018, 0.012, 0.002), [i * 0.016, -0.072, 0.112]);
      for (const s of LR) { k.h('dark', cyl(0.024, 0.026, 0.014), [s * 0.036, 0.014, 0.088], PI / 2, s * 0.28); k.h('glow', ell(0.017, 0.017, 0.007), [s * 0.036, 0.014, 0.099], 0, s * 0.28); }
    } else {
      // Master of Shadow: glowing wrap-around optic visor + neural spine conduits into collar
      k.h('dark', both(shell(ell(0.096, 0.106, 0.112), 0.013), at(box(0.098, 0.024, 0.1, 0.009), [0, 0.014, 0.096])), [0, 0.004, -0.004]);
      k.h('glow', both(shell(ell(0.097, 0.107, 0.113), 0.015), at(box(0.082, 0.009, 0.1, 0.004), [0, 0.014, 0.098])), [0, 0.004, -0.004]);
      k.h('steel', both(shell(ell(0.092, 0.104, 0.108), 0.009), box(0.014, 0.22, 0.24, 0.003)), [0, 0.032, -0.012]);
      for (const s of LR) k.add('dark', 'head', tube([k.P(s * 0.055, 0.04, -0.095), k.P(s * 0.07, -0.04, -0.115), [s * 0.045, n[1] - 0.02, c[2] - 0.08]], 0.009, 0.009, 12));
    }
  };
  k.mod('headA', 5500, 0.0042); spyHead(0);
  k.mod('headB', 5500, 0.0042); spyHead(1);
  k.mod('headC', 5500, 0.0042); spyHead(2);
  k.mod('headL', 6500, 0.0042); spyHead(3);
  // Sleek dorsal neural-capacitor & psychoteric spine harness
  const bz = c[2] - k.L.chestD - 0.036;
  k.mod('pack', 5000);
  k.add('dark', 'chest', at(box(0.056, 0.12, 0.028, 0.012), [0, c[1] + 0.07, bz]));
  k.add('glow', 'chest', at(box(0.012, 0.075, 0.01, 0.004), [0, c[1] + 0.075, bz - 0.026]));
  for (let i = 0; i < 4; i++) k.add('steel', 'chest', at(box(0.048, 0.008, 0.032, 0.003), [0, c[1] + 0.15 - i * 0.045, bz - 0.002]));
  for (const s of LR) k.add('dark', 'neck', tube([[s * 0.035, c[1] + 0.14, bz], [s * 0.075, n[1] + 0.01, bz + 0.015], [s * 0.055, n[1] + 0.09, -0.05]], 0.008));
  k.mod('cloak', 4500); k.drape('cloth2', k.cape, { c: [0, 0, c[2]], y0: n[1] + 0.0, y1: c[1] - 0.08, r0: 0.11, r1: 0.26, sz: 0.82, curve: 0.6, folds: 5, amp: 0.012, th: 0.009, from: 0.35, to: PI * 2 - 0.35 });
  // Subtle dorsal spy-optic servo mast for Master of Shadow & Phantom
  k.mod('leader', 5500);
  k.add('dark', 'chest', tube([[0.04, c[1] + 0.14, bz], [0.1, c[1] + 0.32, bz - 0.03], [0.13, c[1] + 0.44, bz + 0.02]], 0.009, 0.007, 14));
  k.add('steel', 'chest', at(ell(0.028, 0.024, 0.034), [0.135, c[1] + 0.46, bz + 0.035]));
  k.add('glow', 'chest', at(ell(0.015, 0.015, 0.01), [0.135, c[1] + 0.46, bz + 0.068]));
  k.add('dark', 'chest', tube([[-0.04, c[1] + 0.12, bz], [-0.09, c[1] + 0.28, bz - 0.04], [-0.1, c[1] + 0.38, bz - 0.02]], 0.007, 0.005, 12));
  k.mod('champ', 3500);
  k.add('steel', 'chest', cap([0.04, c[1] + 0.15, bz], [0.08, c[1] + 0.38, bz - 0.02], 0.007));
  k.add('glow', 'chest', at(ell(0.016), [0.08, c[1] + 0.39, bz - 0.02]));
  return k;
}

/** "Bastion Wardens": riot police in slab plate with brimmed helmets and chequered marks. */
function bastionWardens() {
  const k = new Kit('enforcers'), n = k.w('neck'), c = k.w('chest'), p = k.w('pelvis');
  k.mod('body', 15000).torsoBody('cloth').arms('cloth').legs('cloth').hands('dark').boots('dark', { shaft: 0.17, wide: 1.1, cuff: 'leather' });
  k.belt('dark', 'steel', 0.05, 0.016, 0.028).pouch(0.5, 0.03, 0.95).pouch(1.15, 0.03).pouch(2.3, 0.03).pouch(-2.3, 0.03).pouch(2.9, 0.03).grenade(-0.5, -0.02, 'plate').grenade(-0.85, -0.02, 'plate');
  k.pocket(-1, 'cloth2', -0.17, 1.1).pocket(1, 'cloth2', -0.17, 1.1).bootKnife(1);
  // Balaclava collar, cuffs and a baton
  k.add('dark', k.body, at(tor(k.L.neckR + 0.014, 0.022), [0, n[1] + 0.028, n[2] + 0.004]), 0.01);
  for (const o of [0, 0.035]) k.add('steel', 'pelvis', k.on(at(tor(0.02, 0.0045), [0, 0, 0], PI / 2), 1.62 + o * 3, p[1] - 0.045 - o, 0.05));
  k.add('dark', 'pelvis', cap([-0.2, p[1] + 0.03, -0.09], [-0.235, p[1] - 0.24, -0.07], 0.013)); k.add('steel', 'pelvis', at(tor(0.015, 0.005), [-0.204, p[1] - 0.01, -0.088]));
  // Plate carrier: rigid front and back plates on a webbed vest, magazines across the stomach
  k.mod('plate', 10000);
  k.plate('dark', k.body, k.torso, at(box(0.5, 0.15, 0.5, 0.02), [0, c[1] + 0.035, 0]), 0.002, 0.014);
  const slab = both(grow(k.torso, 0.038), at(box(k.L.chestW * 0.74, 0.115, 0.4, 0.03), [0, c[1] + 0.13, c[2]]));
  k.add('plate', 'chest', minus(slab, grow(k.torso, 0.012), at(box(0.1, 0.075, 0.4, 0.03), [0, c[1] + 0.285, c[2] + 0.05])), 0.004);
  for (const s of LR) for (const z of [-1, 1]) k.add('dark', 'chest', at(box(0.03, 0.012, 0.05, 0.005), [s * k.L.chestW * 0.5, c[1] + 0.225 + 0.016, c[2] + z * 0.075], z * 0.55));
  for (let i = 0; i < 4; i++) { const a = (i - 1.5) * 0.36, y = c[1] - 0.045; k.add('cloth2', 'spine', k.on(box(0.029, 0.05, 0.019, 0.007), a, y, 0.034), 0.004); k.add('dark', 'spine', k.on(box(0.022, 0.016, 0.012, 0.003), a, y + 0.054, 0.034)); k.add('leather', 'spine', k.on(box(0.007, 0.034, 0.004, 0.001), a, y + 0.018, 0.054)); }
  for (const y of [0.055, 0.085]) for (let i = 0; i < 6; i++) k.add('dark', 'chest', k.on(box(0.012, 0.006, 0.004, 0.001), (i - 2.5) * 0.15, c[1] + y, 0.04));
  // Chequered band, badge, radio with a coiled lead to a shoulder microphone
  for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2 === 0) k.add('plate2', 'chest', k.on(box(0.0155, 0.0135, 0.004, 0.001), (i - 2.5) * 0.17, c[1] + 0.115 + j * 0.027, 0.046));
  k.add('brass', 'chest', k.on(any(at(cyl(0.021, 0.021, 0.005, 0.002), [0, 0, 0], PI / 2), at(box(0.013, 0.013, 0.006, 0.002), [0, 0, 0.002], 0, 0, PI / 4)), 0.42, c[1] + 0.19, 0.042));
  k.add('dark', 'chest', k.on(box(0.022, 0.036, 0.014, 0.005), -0.62, c[1] + 0.18, 0.052)); k.add('steel', 'chest', k.on(cyl(0.0045, 0.0035, 0.03), -0.74, c[1] + 0.24, 0.05));
  k.add('dark', 'chest', at(tube([[-0.1, c[1] + 0.16, c[2] + 0.235], [-0.17, c[1] + 0.13, c[2] + 0.21], [-0.185, c[1] + 0.23, c[2] + 0.13]], 0.0065, 0.0065, 26, (t) => 1 + 0.3 * Math.sin(t * 130)), [0, 0, 0])); k.add('dark', 'chest', at(box(0.017, 0.023, 0.014, 0.005), [-0.175, c[1] + 0.245, c[2] + 0.12], -0.3));
  for (const s of LR) {
    const K = s < 0 ? 'L' : 'R', u = `upperArm${K}` as const, a = k.w(u), tilt = s * 0.14;
    const cl = () => [[`clavicle${K}` as const, 0.45], [u, 0.55]] as [`clavicleL` | 'clavicleR' | typeof u, number][];
    // Three overlapping slabs down the shoulder with a chequered edge
    for (const [q, y, r] of [[0, 0, 1], [1, -0.075, 0.94], [2, -0.13, 0.86]] as const) {
      const sq = both(shell(ell(0.128 * r, 0.15 * r, 0.14 * r), 0.019), at(box(0.14, q ? 0.036 : 0.075, 0.112 * r, 0.018), [s * 0.09, q ? 0.01 : 0.03, 0]));
      k.add('plate', q ? u : cl, at(sq, [a[0] + s * 0.004, a[1] - 0.008 + y, a[2]], 0, 0, tilt), 0);
    }
    k.add('plate2', cl, at(both(shell(ell(0.128, 0.15, 0.14), 0.0225), at(box(0.2, 0.0075, 0.115, 0.002), [s * 0.1, -0.03, 0])), [a[0] + s * 0.004, a[1] - 0.008, a[2]], 0, 0, tilt), 0);
    for (const z of [-0.075, 0.075]) k.add('steel', cl, at(at(ell(0.009), [s * 0.115, 0.03, z]), [a[0] + s * 0.004, a[1] - 0.008, a[2]], 0, 0, tilt), 0);
    k.bracer(s, 'plate', { flare: 0.014 }).greave(s, 'plate', { knee: 'plate', trim: 'dark' });
    const e = k.w(`forearm${K}` as const); k.add('dark', `forearm${K}` as const, blend(0.01, at(ell(0.05, 0.055, 0.03), [e[0], e[1], e[2] - 0.045])));
    const T = `thigh${K}` as const, th = k.w(T); k.plate('plate', T, k.legForm(s), at(box(0.055, 0.075, 0.1, 0.02), [th[0] + s * 0.03, th[1] - 0.15, 0.09]), 0.008, 0.015);
  }
  // Rounded ballistic helmet with side rails, and four ways of covering the face under it
  const helm = (v: number) => {
    const o: V3 = [0, 0.038, -0.012];
    k.h('plate', minus(blend(0.02, ell(0.112, 0.114, 0.128), ...LR.map((s) => at(ell(0.034, 0.062, 0.058), [s * 0.083, -0.055, -0.012])), at(ell(0.092, 0.07, 0.06), [0, -0.055, -0.07])), at(box(0.088, 0.12, 0.12, 0.03), [0, -0.105, 0.13])), o);
    k.h('dark', both(shell(ell(0.112, 0.114, 0.128), 0.007), at(box(0.2, 0.007, 0.2, 0.002), [0, 0.012, 0])), o, 0.07);
    k.h('plate2', both(shell(ell(0.112, 0.114, 0.128), 0.0075), at(box(0.016, 0.1, 0.3, 0.002), [0, 0.13, 0])), o);
    for (const s of LR) { k.h('dark', box(0.008, 0.009, 0.045, 0.002), [s * 0.114, 0.045, -0.012]); k.h('steel', cyl(0.019, 0.019, 0.009, 0.003), [s * 0.116, -0.012, -0.012], 0, 0, PI / 2); k.h('leather', cap([s * 0.09, -0.06, 0.02], [s * 0.03, -0.112, 0.05], 0.0075)); }
    k.h('dark', box(0.024, 0.017, 0.011, 0.004), [0, 0.095, 0.103], -0.45);
    const mask = () => k.h('dark', blend(0.02, ell(0.083, 0.085, 0.09), at(ell(0.055, 0.045, 0.05), [0, -0.055, 0.035])), [0, -0.005, 0.0]);
    if (v === 0) { // Full riot visor
      mask(); k.h('glow', both(shell(ell(0.108, 0.13, 0.128), 0.0075), at(box(0.094, 0.062, 0.12, 0.016), [0, -0.018, 0.12])), [0, 0.0, 0.002]);
      for (const y of [0.05, -0.084]) k.h('plate', both(shell(ell(0.108, 0.13, 0.128), 0.012), at(box(0.1, 0.0085, 0.12, 0.003), [0, y, 0.12])), [0, 0.0, 0.002]);
      for (const s of LR) k.h('plate', both(shell(ell(0.108, 0.13, 0.128), 0.012), at(box(0.009, 0.066, 0.12, 0.003), [s * 0.09, -0.018, 0.1])), [0, 0.0, 0.002]);
    } else if (v === 1) { // Gas mask with twin filters
      mask(); for (const s of LR) { k.h('steel', at(tor(0.028, 0.007), [0, 0, 0], PI / 2), [s * 0.037, 0.018, 0.086], 0, s * 0.35); k.h('glow', ell(0.026, 0.026, 0.01), [s * 0.037, 0.018, 0.084], 0, s * 0.35); k.h('steel', cyl(0.024, 0.027, 0.02, 0.005), [s * 0.054, -0.062, 0.085], 1.3, 0, s * -0.7); k.h('plate2', cyl(0.018, 0.018, 0.022, 0.003), [s * 0.057, -0.064, 0.089], 1.3, 0, s * -0.7); }
      k.h('steel', cyl(0.018, 0.021, 0.013, 0.004), [0, -0.045, 0.098], 1.45);
    } else if (v === 2) { // Balaclava and goggles
      k.face({ jaw: 1.1, brow: 1.1, ears: false, mouth: 0 }); k.h('dark', both(ell(0.09, 0.115, 0.108), any(at(box(0.2, 0.05, 0.2, 0.01), [0, -0.068, 0]), at(box(0.2, 0.2, 0.09, 0), [0, 0, -0.08]))), [0, -0.004, 0.0]);
      k.h('dark', both(shell(ell(0.092, 0.1, 0.114), 0.013), at(box(0.09, 0.031, 0.1, 0.014), [0, 0.02, 0.1])), [0, 0, 0]); k.h('glow', both(shell(ell(0.096, 0.1, 0.119), 0.012), at(box(0.074, 0.02, 0.1, 0.01), [0, 0.02, 0.1])), [0, 0, 0]);
    } else { // Officer: bare face, raised visor and a headset
      k.face({ jaw: 1.16, brow: 1.15, ears: false }).brows(); k.h('glow', both(shell(ell(0.126, 0.12, 0.142), 0.007), at(box(0.095, 0.036, 0.13, 0.014), [0, 0.06, 0.12])), [0, 0.034, -0.008]);
      k.h('dark', tube([[-0.1, -0.03, 0.02], [-0.085, -0.07, 0.07], [-0.03, -0.07, 0.108]], 0.0055)); k.h('dark', ell(0.012, 0.01, 0.01), [-0.026, -0.069, 0.109]); k.h('leather', cap([-0.035, -0.112, 0.05], [0.035, -0.112, 0.05], 0.009));
    }
  };
  k.mod('headA', 6000, 0.0042); helm(0); k.mod('headB', 6500, 0.0042); helm(2); k.mod('headC', 6000, 0.0042); helm(1); k.h('steel', cyl(0.004, 0.003, 0.06), [0.118, 0.12, -0.035]); k.h('dark', cyl(0.012, 0.014, 0.02), [0.118, 0.05, -0.035]);
  k.mod('headL', 7000, 0.0042); helm(3); for (const s of LR) k.h('brass', both(shell(ell(0.112, 0.114, 0.128), 0.009), at(box(0.006, 0.1, 0.3, 0.002), [s * 0.026, 0.13, 0])), [0, 0.038, -0.012]);
  const bz = c[2] - k.L.chestD - 0.055; k.mod('pack', 4500); k.add('plate', 'chest', at(box(0.095, 0.09, 0.034, 0.012), [0, c[1] + 0.1, bz])); k.add('dark', 'chest', at(box(0.05, 0.05, 0.012, 0.004), [-0.03, c[1] + 0.11, bz - 0.034])); k.add('steel', 'chest', cap([0.075, c[1] + 0.17, bz], [0.085, c[1] + 0.42, bz - 0.02], 0.005)); for (const s of LR) k.add('glow', 'chest', at(cyl(0.02, 0.02, 0.018, 0.006), [s * 0.05, c[1] + 0.2, bz - 0.01]));
  k.mod('cloak', 3500); k.drape('plate2', k.cape, { c: [0, 0, c[2]], y0: c[1] + 0.24, y1: 0.52, r0: 0.17, r1: 0.25, sz: 0.85, folds: 5, amp: 0.014, from: PI - 1.0, to: PI - 0.02 });
  k.mod('leader', 5000); k.add('steel', 'chest', cap([-0.075, c[1] + 0.12, bz], [-0.08, c[1] + 0.62, bz - 0.02], 0.01)); k.add('plate2', 'chest', at(box(0.075, 0.05, 0.008, 0.004), [-0.08, c[1] + 0.6, bz - 0.02])); k.add('plate', 'chest', at(box(0.055, 0.011, 0.011, 0.002), [-0.08, c[1] + 0.61, bz - 0.02])); k.add('plate', 'chest', at(box(0.055, 0.007, 0.011, 0.002), [-0.08, c[1] + 0.582, bz - 0.02])); k.chain('brass', 'chest', [[0.02, c[1] + 0.22, c[2] + 0.19], [0.09, c[1] + 0.12, c[2] + 0.195], [0.15, c[1] + 0.2, c[2] + 0.15]], 0.01);
  k.mod('champ', 3500); for (const s of LR) k.add('plate2', 'chest', at(box(0.026, 0.008, 0.06, 0.003), [s * 0.13, n[1] + 0.005, c[2]], 0, 0, s * -0.4)); k.add('dark', 'chest', at(cyl(0.045, 0.045, 0.02), [0.13, c[1] + 0.06, bz - 0.01], PI / 2));
  return k;
}

/** Corpse Grinder Cult: blood-armoured cannibals in horned skull-cage butcher masks, chains and trophy hook racks. */
function larderCult() {
  const k = new Kit('corpsegrinder'), n = k.w('neck'), c = k.w('chest'), p = k.w('pelvis');
  k.mod('body', 15000).torsoBody('skin', false, 0.04).arms('skin', 1, 1.18).legs('cloth').hands('skin').boots('dark', { shaft: 0.15, wide: 1.08, cuff: 'leather' });
  k.trophy(2.5, -0.06, 1.25).trophy(-2.6, -0.06, 1.1).keys(-1.9);
  k.plate('cloth', 'pelvis', k.torso, at(box(0.5, 0.11, 0.5, 0), [0, p[1] - 0.055, 0]), 0, 0.012); k.belt('leather', 'steel', 0.05, 0.016, 0.026);
  const bib = both(shell(grow(k.torso, 0.007), 0.012), at(box(0.125, 0.2, 0.3, 0.02), [0, c[1] + 0.0, c[2] + 0.3])); k.add('cloth2', k.body, bib); k.drape('cloth2', k.tail, { y0: p[1] + 0.09, y1: 0.24, r0: k.L.hipW + 0.045, r1: 0.27, sz: 1.0, folds: 5, amp: 0.016, th: 0.01, from: -1.05, to: 1.05, hem: (a) => 0.035 * Math.sin(a * 6) });
  for (const s of LR) { k.add('leather', 'chest', tube([[s * 0.1, c[1] + 0.18, c[2] + 0.2], [s * 0.11, n[1] + 0.035, c[2] + 0.02], [s * 0.1, c[1] + 0.2, c[2] - k.L.chestD - 0.004], [s * 0.05, c[1] + 0.06, c[2] - k.L.chestD - 0.012], [s * 0.01, c[1] - 0.05, c[2] - k.L.chestD + 0.005]], 0.012)); const h = k.w(s < 0 ? 'handL' : 'handR'); for (let i = 0; i < 4; i++) k.add('cloth2', k.arm(s), at(tor(0.037 * k.L.build.arm, 0.009), [h[0], h[1] + 0.045 + i * 0.017, h[2]], 0.2 * (i % 2 ? 1 : -1))); }
  const hook = (bone: 'chest' | 'pelvis', o: V3, s = 1) => k.add('steel', bone, at(any(tube([[0, 0.06, 0], [0, 0.01, 0], [0.012, -0.03, 0], [0.04, -0.03, 0], [0.048, 0.0, 0]], 0.0075, 0.003), at(tor(0.012, 0.004), [0, 0.072, 0], PI / 2)), o, 0, 0, 0, s)); hook('pelvis', [0.23, p[1] - 0.05, 0.06], 1.2); hook('pelvis', [0.23, p[1] - 0.05, 0.0], 1.1);
  k.mod('plate', 6000); k.pauldron(-1, 'plate', { r: 1.05, rim: 'steel', rivets: 'steel', lames: 1 }).pauldron(1, 'leather', { r: 0.9, cut: 0 }).knee(1, 'plate').knee(-1, 'plate').chain('steel', 'chest', [[-0.19, c[1] + 0.22, c[2] + 0.13], [-0.05, c[1] + 0.12, c[2] + 0.235], [0.1, c[1] + 0.13, c[2] + 0.23], [0.2, c[1] + 0.22, c[2] + 0.12]], 0.014);
  k.add('steel', 'pelvis', at(minus(box(0.045, 0.065, 0.006, 0.003), at(cyl(0.008, 0.008, 0.02), [0.03, 0.045, 0], PI / 2)), [-0.24, p[1] - 0.09, 0.05], 0, -1.2)); k.add('leather', 'pelvis', cap([-0.235, p[1] - 0.02, 0.06], [-0.23, p[1] + 0.06, 0.05], 0.013));
  // Classic Corpse Grinder skull-cage butcher masks with angular brows, fanged jaw grilles and horns
  const butcherMask = (v: number) => {
    k.h('dark', ell(0.094, 0.11, 0.108), [0, 0.018, -0.01]);
    const cranium = blend(0.02, ell(0.096, 0.106, 0.106), at(box(0.062, 0.052, 0.065, 0.018), [0, -0.062, 0.046]));
    const cuts = [
      ...LR.map((s) => at(ell(0.024, 0.015, 0.06), [s * 0.034, 0.016, 0.105], 0, 0, s * -0.32)),
      at(ell(0.012, 0.016, 0.05), [0, -0.016, 0.108]),
      ...[-2, -1, 0, 1, 2].map((i) => at(box(0.0065, 0.034, 0.06, 0.002), [i * 0.022, -0.072, 0.108])),
    ];
    k.h(v === 1 ? 'pale' : 'plate2', minus(cranium, ...cuts), [0, 0.016, 0.004]);
    k.h('dark', box(0.065, 0.055, 0.02, 0.006), [0, 0.01, 0.088]);
    for (const s of LR) k.h('glow', ell(0.013, 0.009, 0.006), [s * 0.034, 0.018, 0.098], 0, s * 0.25);
    // Heavy bolted iron jaw-cage & brow ridge
    k.h('steel', both(shell(cranium, 0.01), at(box(0.11, 0.015, 0.09, 0.004), [0, 0.046, 0.085])), [0, 0.016, 0.006]);
    for (let i = -2; i <= 2; i++) k.h('steel', cap([i * 0.022, -0.038, 0.106 - Math.abs(i) * 0.007], [i * 0.022, -0.102, 0.104 - Math.abs(i) * 0.007], 0.0055));
    if (v === 0) {
      // Short iron crown spikes
      for (let i = -2; i <= 2; i++) k.h('steel', lathe([[0, 0], [0.013, 0], [0.003, 0.055], [0, 0.055]]), [i * 0.036, 0.108 - Math.abs(i) * 0.012, 0.035 - Math.abs(i) * 0.012], 0.3, 0, -i * 0.28);
    } else if (v === 1) {
      // Swept butcher horns
      for (const s of LR) k.add('pale', 'head', at(tube([[s * 0.065, 0.08, 0.02], [s * 0.135, 0.115, 0.025], [s * 0.165, 0.195, 0.055]], 0.024, 0.005, 14), k.C, 0, 0, 0, k.hs));
    } else {
      // Jagged central executioner crest ridge
      k.h('plate', box(0.014, 0.055, 0.11, 0.004), [0, 0.125, -0.01], -0.18);
      for (const s of LR) k.h('steel', cyl(0.018, 0.018, 0.014), [s * 0.085, -0.045, 0.04], 0, 0, PI / 2);
    }
  };
  k.mod('headA', 6000, 0.0042); butcherMask(0);
  k.mod('headB', 6500, 0.0042); butcherMask(1);
  k.mod('headC', 6500, 0.0042); butcherMask(2);
  // Butcher Lord: towering sweeping horns + fanged skull-cage mask + spiked iron brow crest
  k.mod('headL', 8000, 0.0042); butcherMask(1);
  for (const s of LR) {
    k.add('pale', 'head', at(tube([[s * 0.072, 0.095, 0.02], [s * 0.165, 0.135, 0.025], [s * 0.22, 0.235, 0.06], [s * 0.175, 0.34, 0.095]], 0.032, 0.005, 16, (t) => 1 + 0.08 * Math.sin(t * 60)), k.C, 0, 0, 0, k.hs));
    k.h('steel', tor(0.033, 0.008), [s * 0.088, 0.102, 0.022], 0, 0, s * -1.2);
  }
  k.h('plate', box(0.016, 0.08, 0.1, 0.004), [0, 0.15, 0.005], -0.15);
  const bz = c[2] - k.L.chestD - 0.05; k.mod('pack', 5500); k.add('leather', 'chest', at(box(0.09, 0.07, 0.025, 0.012), [0, c[1] + 0.07, bz])); for (const s of LR) k.add('steel', 'chest', cap([s * 0.08, c[1] - 0.02, bz - 0.02], [s * 0.1, c[1] + 0.34, bz - 0.03], 0.012)); k.add('steel', 'chest', cap([-0.23, c[1] + 0.34, bz - 0.03], [0.23, c[1] + 0.34, bz - 0.03], 0.013)); for (let i = 0; i < 4; i++) hook('chest', [-0.19 + i * 0.125, c[1] + 0.245, bz - 0.03], 1.1); k.skull('chest', [-0.18, c[1] + 0.16, bz - 0.04], 1.25, PI);
  k.mod('cloak', 3500); k.drape('cloth2', k.tail, { y0: p[1] + 0.04, y1: 0.34, r0: k.L.hipW + 0.024, r1: 0.25, sz: 0.9, folds: 6, amp: 0.016, from: 1.25, to: PI * 2 - 1.25, hem: (a) => 0.04 * Math.sin(a * 7) });
  // Butcher Lord dorsal spiked skull trophy rack & chains (replacing cooking cauldron)
  k.mod('leader', 6500);
  k.pauldron(1, 'plate', { r: 1.1, rim: 'steel', lames: 1, rivets: 'steel' });
  for (const s of LR) {
    k.add('steel', 'chest', cap([s * 0.12, c[1] + 0.26, bz - 0.03], [s * 0.17, c[1] + 0.62, bz - 0.04], 0.012, 0.005));
    k.skull('chest', [s * 0.16, c[1] + 0.56, bz - 0.04], 1.25);
  }
  k.add('steel', 'chest', cap([0, c[1] + 0.28, bz - 0.03], [0, c[1] + 0.68, bz - 0.04], 0.014, 0.005));
  k.skull('chest', [0, c[1] + 0.61, bz - 0.04], 1.45);
  k.chain('steel', 'chest', [[-0.16, c[1] + 0.48, bz - 0.04], [0, c[1] + 0.42, bz - 0.04], [0.16, c[1] + 0.48, bz - 0.04]], 0.011);
  k.mod('champ', 4500); k.chestPlate('plate', { y0: 0.14, y1: 0.26, w: 0.82, gap: 0.016, back: false, trim: 'steel' }).bracer(-1, 'plate', { rim: 'steel' }).bracer(1, 'plate', { rim: 'steel' });
  return k;
}

/** Ash Wastes Nomads: hooded desert raiders in layered waste-cowls, insectoid gas-masks and chitin armour. */
function sundialWalkers() {
  const k = new Kit('nomads'), n = k.w('neck'), c = k.w('chest'), p = k.w('pelvis');
  k.mod('body', 15000).torsoBody('cloth').arms('cloth', 1.06, 0.6).legs('cloth').hands('leather').boots('cloth2', { shaft: 0.16, sole: 'leather', straps: 'leather' });
  k.pocket(-1, 'leather').pocket(1, 'leather').bootKnife(1).pauldron(-1, 'plate', { r: 0.94, rim: 'plate2', lames: 1 });
  for (const s of LR) { const h = k.w(s < 0 ? 'handL' : 'handR'), f = k.w(s < 0 ? 'footL' : 'footR'); for (let i = 0; i < 7; i++) k.add('cloth2', k.arm(s), at(tor(0.031 + i * 0.0014, 0.0095), [h[0], h[1] + 0.036 + i * 0.019, h[2]], 0.16 * (i % 2 ? 1 : -1))); for (let i = 0; i < 9; i++) k.add('cloth2', k.leg(s), at(tor(0.039 + i * 0.0016, 0.0095), [f[0], f[1] + 0.02 + i * 0.021, f[2] + 0.002], 0.14 * (i % 2 ? 1 : -1))); }
  k.drape('cloth', k.tail, { y0: p[1] + 0.07, y1: p[1] - 0.33, r0: k.L.hipW + 0.012, r1: 0.235, sz: 0.86, folds: 7, amp: 0.017, from: 0.35, to: PI * 2 - 0.35, hem: (a) => 0.05 * Math.sin(a * 2 + 0.6) }); k.plate('plate2', 'pelvis', k.torso, at(box(0.5, 0.036, 0.5, 0.01), [0, p[1] + 0.06, 0]), 0.012, 0.02); for (let i = 0; i < 3; i++) k.plate('cloth2', 'pelvis', k.torso, at(box(0.5, 0.006, 0.5, 0), [0, p[1] + 0.035 + i * 0.024, 0], 0, 0, 0.06 * (i - 1)), 0.03, 0.007); k.pouch(-1.2, 0.02);
  k.add('leather', 'pelvis', blend(0.015, at(ell(0.04, 0.062, 0.032), [0.2, p[1] - 0.03, 0.03]), cap([0.198, p[1] + 0.02, 0.03], [0.19, p[1] + 0.06, 0.035], 0.012)));
  k.mod('plate', 6500); const pon = k.torso; k.add('cloth2', 'chest', both(shell(grow(pon, 0.012), 0.014), at(box(0.3, 0.09, 0.3, 0.02), [0, n[1] - 0.075, 0], 0, 0, 0.2))); k.drape('cloth2', 'chest', { c: [0, 0, c[2]], y0: n[1] + 0.0, y1: c[1] + 0.03, r0: 0.108, r1: 0.25, sz: 0.86, curve: 0.45, folds: 6, amp: 0.012, th: 0.009, from: -PI, to: PI, hem: (a) => 0.06 * Math.cos(a - 0.7) }); k.greave(1, 'plate').greave(-1, 'plate').bracer(-1, 'plate', { rim: 'plate2' });
  // Classic Ash Wastes Nomad hooded desert cowls & insectoid rebreather masks (no conical disc hats)
  const cowl = (tall: number) => {
    const o = blend(0.032, ell(0.116, 0.128 + tall * 0.02, 0.132), at(cap([0, 0.09, -0.05], [0, 0.14 + tall * 0.04, -0.16], 0.054, 0.02), [0, 0, 0]), at(ell(0.128, 0.075, 0.118), [0, -0.105, -0.018]));
    const inn = any(ell(0.098, 0.112, 0.118), at(ell(0.088, 0.106, 0.13), [0, -0.006, 0.082]));
    k.h('cloth', minus(o, inn), [0, 0.024, -0.01]);
    k.h('cloth2', both(shell(at(ell(0.088, 0.106, 0.13), [0, -0.006, 0.082]), 0.011), shell(o, 0.008)), [0, 0.024, -0.01]);
    k.add('cloth', k.body, blend(0.03, at(ell(0.155, 0.065, 0.13), [0, n[1] - 0.012, n[2]]), at(ell(0.11, 0.055, 0.105), [0, n[1] + 0.042, k.w('head')[2]])));
  };
  const nomadMask = (v: number) => {
    k.h('dark', blend(0.02, ell(0.088, 0.102, 0.104), at(ell(0.065, 0.055, 0.075), [0, -0.058, 0.032])), [0, 0.014, -0.004]);
    // Ribbed breather snout + tube to collar
    k.h('steel', cyl(0.028, 0.022, 0.034, 0.006), [0, -0.058, 0.095], 1.25);
    k.add('dark', 'head', tube([k.P(0, -0.07, 0.115), k.P(0.035, -0.125, 0.105), [0.055, n[1] - 0.015, c[2] + 0.09]], 0.011, 0.011, 14, (t) => 1 + 0.2 * Math.sin(t * 95)));
    if (v === 0) {
      // Insectoid 4-lens Nomad rebreather
      for (const s of LR) {
        k.h('brass', minus(cyl(0.026, 0.028, 0.015), cyl(0.018, 0.018, 0.03)), [s * 0.034, 0.018, 0.096], PI / 2, s * 0.28);
        k.h('glow', ell(0.02, 0.02, 0.008), [s * 0.034, 0.018, 0.101], 0, s * 0.28);
        k.h('brass', cyl(0.014, 0.015, 0.012), [s * 0.056, 0.042, 0.082], PI / 2, s * 0.45);
        k.h('glow', ell(0.01, 0.01, 0.006), [s * 0.058, 0.042, 0.088], 0, s * 0.45);
      }
    } else if (v === 1) {
      // Wrapped scarf-cowl + wide twin storm goggles
      for (let i = 0; i < 3; i++) k.h('cloth2', tor(0.092 - i * 0.004, 0.011), [0, -0.034 - i * 0.02, 0.008], 0.12 * (i % 2 ? 1 : -1));
      for (const s of LR) { k.h('brass', minus(cyl(0.031, 0.033, 0.016), cyl(0.022, 0.022, 0.03)), [s * 0.036, 0.018, 0.098], PI / 2, s * 0.25); k.h('glow', ell(0.023, 0.023, 0.008), [s * 0.036, 0.018, 0.103], 0, s * 0.25); }
    } else {
      // Chitin brow-plate + narrow glowing optic slit + twin side filters
      k.h('plate', both(shell(ell(0.096, 0.106, 0.11), 0.012), at(box(0.11, 0.038, 0.1, 0.012), [0, 0.055, 0.08])), [0, 0.016, -0.004]);
      k.h('glow', both(shell(ell(0.094, 0.104, 0.108), 0.014), at(box(0.072, 0.012, 0.1, 0.004), [0, 0.016, 0.096])), [0, 0.016, -0.004]);
      for (const s of LR) k.h('plate2', cyl(0.018, 0.02, 0.02), [s * 0.056, -0.058, 0.076], 1.2, 0, s * -0.65);
    }
  };
  k.mod('headA', 6500, 0.0045); cowl(0); nomadMask(0);
  k.mod('headB', 6500, 0.0045); cowl(0); nomadMask(1);
  k.mod('headC', 6500, 0.0045); cowl(0.4); nomadMask(2);
  // Ash Wastes Chieftain: tall layered desert hood with swept chitin/bone crests & insectoid visor
  k.mod('headL', 7500, 0.0045); cowl(1); nomadMask(0);
  k.h('plate', both(shell(ell(0.118, 0.132, 0.134), 0.012), at(box(0.13, 0.034, 0.11, 0.01), [0, 0.088, 0.06])), [0, 0.026, -0.01]);
  for (const s of LR) k.add('pale', 'head', at(tube([[s * 0.075, 0.105, 0.02], [s * 0.135, 0.165, -0.03], [s * 0.16, 0.255, -0.095]], 0.019, 0.004, 12), k.C, 0, 0, 0, k.hs));
  const bz = c[2] - k.L.chestD - 0.055; k.mod('pack', 5000); k.add('cloth2', 'chest', at(cyl(0.05, 0.05, 0.14, 0.02), [0, c[1] + 0.16, bz], 0, 0, PI / 2)); for (const s of LR) { k.add('leather', 'chest', at(tor(0.052, 0.007), [s * 0.075, c[1] + 0.16, bz], 0, 0, PI / 2)); k.add('leather', 'chest', blend(0.02, at(ell(0.052, 0.075, 0.04), [s * 0.056, c[1] + 0.035, bz + 0.005]), cap([s * 0.056, c[1] + 0.09, bz], [s * 0.05, c[1] + 0.12, bz], 0.014))); }
  k.add('plate', 'chest', at(box(0.012, 0.16, 0.035, 0.005), [0, c[1] + 0.22, bz - 0.045], -0.25));
  k.mod('cloak', 4500); k.drape('cloth', k.cape, { c: [0, 0, c[2]], y0: n[1] - 0.01, y1: 0.36, r0: 0.12, r1: 0.29, sz: 0.88, curve: 0.75, folds: 7, amp: 0.022, from: PI - 1.4, to: PI + 1.4, hem: (a) => 0.06 * Math.sin(a * 1.5) }); k.drape('plate2', k.cape, { c: [0, 0, c[2]], y0: 0.42, y1: 0.4, r0: 0.283, r1: 0.287, sz: 0.88, folds: 7, amp: 0.022, th: 0.012, from: PI - 1.4, to: PI + 1.4, hem: (a) => 0.06 * Math.sin(a * 1.5) });
  // Tattered Nomad storm-banner / bone-vane staff (replacing circular sundial wheel)
  k.mod('leader', 6000);
  k.add('leather', 'chest', cap([0.1, c[1] - 0.05, bz], [0.12, c[1] + 0.64, bz - 0.04], 0.011));
  k.add('pale', 'chest', cap([0.02, c[1] + 0.56, bz - 0.04], [0.22, c[1] + 0.59, bz - 0.04], 0.009, 0.005));
  k.skull('chest', [0.12, c[1] + 0.61, bz - 0.035], 1.15);
  for (let i = 0; i < 4; i++) k.add(i % 2 ? 'cloth2' : 'cloth', 'chest', tube([[0.04 + i * 0.052, c[1] + 0.565, bz - 0.04], [0.05 + i * 0.056, c[1] + 0.44, bz - 0.08], [0.04 + i * 0.06, c[1] + 0.31 + (i % 2) * 0.05, bz - 0.1]], 0.014, 0.004, 10));
  k.mod('champ', 3500); k.pauldron(1, 'plate', { r: 0.95, rim: 'plate2', cut: -0.2 }).knee(1, 'plate').knee(-1, 'plate');
  return k;
}

/** "Lamp Delvers": short, broad miners in barrel plate with domed lamp helmets and heavy beards. */
function lampDelvers() {
  const k = new Kit('squats'), n = k.w('neck'), c = k.w('chest'), p = k.w('pelvis');
  k.mod('body', 15000).torsoBody('cloth', false, 0.03).arms('cloth', 1, 0.9).legs('cloth').hands('leather').boots('leather', { shaft: 0.09, toe: 'steel', wide: 1.15, cuff: 'cloth2' }); k.belt('leather', 'brass', 0.05, 0.02, 0.034); k.pouch(-1.0, 0.02, 1.15).pouch(1.0, 0.02, 1.15).pouch(2.2, 0.02, 1.15);
  k.grenade(0.7, -0.02, 'plate').grenade(-0.55, -0.02, 'plate').keys(1.6);
  k.mod('plate', 9000);
  // Chunky beveled Ironhead Squat exo-mining cuirass with collar guard & pressure gauge
  const exoShell = both(at(box(0.245, 0.175, 0.205, 0.036), [0, c[1] + 0.07, c[2] + 0.01]), at(lathe([[0, -0.18], [0.22, -0.17], [0.265, -0.05], [0.26, 0.09], [0.19, 0.17], [0, 0.17]], 0.86), [0, c[1] + 0.07, c[2] + 0.01]));
  k.add('plate', k.body, minus(exoShell, ...LR.map((s) => at(ell(0.088, 0.102, 0.105), [s * 0.272, c[1] + 0.15, c[2]])), at(ell(0.092, 0.055, 0.085), [0, c[1] + 0.24, c[2]])));
  k.add('plate', 'chest', at(box(0.155, 0.105, 0.048, 0.014), [0, c[1] + 0.095, c[2] + 0.172], -0.12));
  k.add('plate2', 'chest', at(box(0.175, 0.018, 0.032, 0.006), [0, c[1] + 0.205, c[2] + 0.15], -0.25));
  k.add('plate2', 'chest', at(box(0.165, 0.016, 0.034, 0.006), [0, c[1] - 0.035, c[2] + 0.175], 0.1));
  for (const s of LR) for (const y of [0.02, 0.16]) k.add('steel', 'chest', at(ell(0.01), [s * 0.128, c[1] + y, c[2] + 0.208]));
  k.add('brass', 'chest', at(minus(cyl(0.046, 0.046, 0.014), at(cyl(0.033, 0.033, 0.02), [0, 0.012, 0])), [0.075, c[1] + 0.09, c[2] + 0.214], PI / 2, 0.22));
  k.add('pale', 'chest', at(cyl(0.034, 0.034, 0.01), [0.075, c[1] + 0.09, c[2] + 0.213], PI / 2, 0.22));
  k.add('dark', 'chest', cap([0.075, c[1] + 0.09, c[2] + 0.227], [0.092, c[1] + 0.108, c[2] + 0.222], 0.004));
  for (const s of LR) k.pauldron(s, 'plate', { r: 1.0, rim: 'plate2', rivets: 'steel', tilt: 0.24 }).greave(s, 'plate', { full: true, knee: 'plate2', trim: 'steel' }).bracer(s, 'leather', { flare: 0.012, len: 0.1 });
  const beard = (len: number, v: number) => { for (let i = 0; i < 9; i++) { const u = (i - 4) / 4; k.lock('hair', [[u * 0.075, -0.045 + Math.abs(u) * 0.04, 0.078 - Math.abs(u) * 0.035], [u * 0.095, -0.11, 0.115 - Math.abs(u) * 0.04], [u * (v ? 0.03 : 0.075), -0.11 - len * (1 - Math.abs(u) * 0.45), 0.13]], 0.025, 0.008); } for (const s of LR) k.lock('hair', [[s * 0.004, -0.042, 0.115], [s * 0.04, -0.055, 0.115], [s * 0.075, -0.1, 0.11]], 0.015, 0.006); if (v) k.h('brass', cyl(0.024, 0.024, 0.014), [0, -0.1 - len * 0.72, 0.131]); };
  const helm = () => { k.h('plate', minus(blend(0.01, ell(0.115, 0.108, 0.125), at(cyl(0.133, 0.133, 0.009, 0.004), [0, 0.008, 0])), at(box(0.3, 0.2, 0.3, 0), [0, -0.2, 0])), [0, 0.05, -0.01], -0.06); k.h('brass', minus(cyl(0.034, 0.038, 0.022), at(cyl(0.026, 0.028, 0.02), [0, 0.012, 0])), [0, 0.105, 0.115], 1.4); k.h('glow', ell(0.027, 0.012, 0.027), [0, 0.108, 0.127], 1.4); k.h('brass', both(shell(ell(0.115, 0.108, 0.125), 0.008), box(0.013, 0.3, 0.3, 0.002)), [0, 0.05, -0.01], -0.06); };
  k.mod('headA', 7000, 0.0045).face({ jaw: 1.15, brow: 1.3, mouth: 0 }).brows('hair', 1.7); beard(0.12, 0); helm(); k.mod('headB', 7000, 0.0045).face({ jaw: 1.15, brow: 1.3, mouth: 0, eyes: false }); beard(0.17, 1); helm(); for (const s of LR) { k.h('brass', minus(cyl(0.032, 0.034, 0.02), cyl(0.023, 0.023, 0.04)), [s * 0.038, 0.008, 0.092], PI / 2, s * 0.2); k.h('glow', ell(0.025, 0.025, 0.008), [s * 0.038, 0.008, 0.097], 0, s * 0.2); }
  k.mod('headC', 7000, 0.0045).face({ jaw: 1.15, brow: 1.3, mouth: 0 }).brows('hair', 1.7); beard(0.08, 0); k.scalp('hair', 0.012, 0.045); k.mod('headL', 8500, 0.0045).face({ jaw: 1.15, brow: 1.35, mouth: 0 }).brows('hair', 1.9); beard(0.24, 1); helm(); for (const s of LR) k.h('brass', at(minus(cyl(0.026, 0.026, 0.02), cyl(0.018, 0.018, 0.03)), [0, 0, 0]), [s * 0.098, 0.1, 0.055], 1.4, s * 0.9);
  const bz = c[2] - k.L.chestD - 0.1; k.mod('pack', 5500); k.add('plate', 'chest', at(cyl(0.08, 0.08, 0.13, 0.03), [0, c[1] + 0.07, bz], 0, 0, PI / 2)); for (const s of LR) k.add('brass', 'chest', at(tor(0.081, 0.0095), [s * 0.075, c[1] + 0.07, bz], 0, 0, PI / 2)); k.add('steel', 'chest', cap([-0.07, c[1] + 0.13, bz], [-0.075, c[1] + 0.31, bz - 0.02], 0.024)); k.add('steel', 'chest', at(tor(0.026, 0.008), [-0.075, c[1] + 0.31, bz - 0.02])); k.add('leather', 'chest', cap([0.15, c[1] - 0.1, bz], [0.06, c[1] + 0.36, bz - 0.03], 0.013)); k.add('steel', 'chest', tube([[-0.06, c[1] + 0.33, bz - 0.03], [0.06, c[1] + 0.37, bz - 0.03], [0.18, c[1] + 0.35, bz - 0.03]], 0.02, 0.02, 10, (t) => 0.35 + 0.9 * Math.sin(t * PI)));
  k.mod('cloak', 3500); k.drape('cloth2', k.tail, { y0: p[1] + 0.05, y1: 0.18, r0: k.L.hipW + 0.04, r1: 0.27, sz: 0.9, folds: 5, amp: 0.013, from: -0.62, to: 0.62 });
  k.mod('leader', 6000); k.add('brass', 'neck', at(minus(lathe([[0.11, 0], [0.165, 0.075], [0.15, 0.082], [0.095, 0]]), at(box(0.12, 0.3, 0.2, 0), [0, 0, 0.18])), [0, n[1] - 0.02, n[2]])); k.add('steel', 'chest', cap([0.11, c[1] + 0.1, bz], [0.12, c[1] + 0.52, bz - 0.02], 0.01)); k.add('brass', 'chest', at(any(at(cyl(0.05, 0.05, 0.007), [0, -0.055, 0]), at(lathe([[0, 0.05], [0.055, 0.05], [0.02, 0.09], [0, 0.09]]), [0, 0, 0]), ...[0, 1, 2, 3].map((i) => at(cyl(0.006, 0.006, 0.055), [Math.cos(i * PI / 2) * 0.044, 0, Math.sin(i * PI / 2) * 0.044]))), [0.12, c[1] + 0.58, bz - 0.02])); k.add('glow', 'chest', at(ell(0.034, 0.044, 0.034), [0.12, c[1] + 0.575, bz - 0.02]));
  k.mod('champ', 4000); for (let i = 0; i < 3; i++) k.add('steel', 'chest', tube([[-0.18, c[1] + 0.2, c[2] + 0.13 - i * 0.012], [-0.1, c[1] - 0.06 - i * 0.018, c[2] + 0.215], [0.06, c[1] - 0.12 - i * 0.018, c[2] + 0.21], [0.17, c[1] - 0.09, c[2] + 0.13]], 0.009));
  return k;
}

/** "Porcelain Court": noble hunters in seamless lacquer suits with crescent crests and mirror masks. */
function porcelainCourt() {
  const k = new Kit('spyrers'), n = k.w('neck'), c = k.w('chest'), p = k.w('pelvis'), W = k.L.chestW;
  k.mod('body', 15000).torsoBody('dark').arms('dark').legs('dark').hands('plate').boots('plate', { shaft: 0.18, heel: 0.012, sole: 'brass', wide: 0.95 }); k.belt('brass', undefined, 0.05, 0.012, 0.01); k.add('glow', 'pelvis', k.on(ell(0.02, 0.026, 0.011), 0, p[1] + 0.05, 0.026));
  for (const s of LR) { const T = s < 0 ? 'thighL' : 'thighR', t = k.w(T); k.plate('plate', T, k.legForm(s), minus(at(ell(0.1, 0.16, 0.13), [t[0] + s * 0.02, t[1] - 0.13, 0.045]), at(ell(0.05, 0.12, 0.1), [t[0] - s * 0.05, t[1] - 0.06, -0.06])), 0.006, 0.012); const u = s < 0 ? 'upperArmL' : 'upperArmR', a = k.w(u); k.plate('plate', u, k.armForm(s), at(ell(0.08, 0.075, 0.08), [a[0] + s * 0.02, a[1] - 0.14, 0]), 0.005, 0.011); }
  k.mod('plate', 9000); const cu = both(shell(grow(k.torso, 0.007), 0.014), at(ell(W * 1.2, 0.172, 0.3), [0, c[1] + 0.11, c[2]])); k.add('plate', 'chest', minus(cu, at(ell(0.075, 0.12, 0.2), [0, c[1] - 0.06, c[2] + 0.16]))); k.add('brass', 'chest', both(shell(at(ell(0.075, 0.12, 0.2), [0, c[1] - 0.06, c[2] + 0.16]), 0.008), shell(grow(k.torso, 0.005), 0.02))); k.add('glow', 'chest', k.on(ell(0.022, 0.032, 0.012), 0, c[1] + 0.135, 0.022));
  // Segmented breastplate: inlaid ribs, a sternum seam and banded stomach plates
  for (const s of LR) for (let i = 0; i < 3; i++) k.add(i === 1 ? 'plate2' : 'brass', 'chest', both(shell(grow(k.torso, 0.021), 0.005), at(box(0.075, i === 1 ? 0.0065 : 0.0045, 0.2, 0.002), [s * 0.125, c[1] + 0.02 + i * 0.05, c[2] + 0.2], 0, 0, s * 0.5)), 0);
  k.add('brass', 'chest', both(shell(grow(k.torso, 0.021), 0.004), at(box(0.0045, 0.2, 0.2, 0.001), [0, c[1] + 0.27, c[2] + 0.2])), 0);
  for (let i = 0; i < 4; i++) k.plate('plate', 'spine', k.torso, at(box(0.075 - i * 0.004, 0.014, 0.3, 0.006), [0, c[1] - 0.02 - i * 0.034, 0.3]), 0.003, 0.01);
  for (const s of LR) { k.greave(s, 'plate', { full: true, knee: 'plate' }).bracer(s, 'plate', { rim: 'brass', flare: 0.018, len: 0.15 }); const a = k.w(s < 0 ? 'upperArmL' : 'upperArmR'), b = s < 0 ? 'clavicleL' : 'clavicleR'; for (let i = 0; i < 2; i++) k.add(i ? 'brass' : 'plate', b, at(minus(ell(0.125 - i * 0.012, 0.075, 0.1), ell(0.112 - i * 0.014, 0.063 - i * 0.006, 0.088 - i * 0.008), at(box(0.3, 0.2, 0.3, 0), [0, -0.2, 0])), [a[0] + s * (0.03 - i * 0.012), a[1] + 0.012 + i * 0.026, a[2]], 0, 0, s * (0.2 + i * 0.1))); }
  // Sleek predatory Spyrer hunting crown & swept visor fins
  const crest = (R: number, th = 0.008) => {
    k.h('brass', box(th, R * 0.56, R * 0.72, 0.003), [0, 0.115 + R * 0.22, -0.025], -0.45);
    for (const s of LR) k.h('plate2', tube([[s * 0.048, 0.09, 0.015], [s * (0.075 + R * 0.28), 0.12 + R * 0.25, -0.04], [s * (0.095 + R * 0.42), 0.14 + R * 0.52, -0.11]], 0.012, 0.003));
  };
  const mask = (v: number) => {
    const f = blend(0.024, ell(0.092, 0.112, 0.114), at(box(0.044, 0.056, 0.052, 0.016), [0, -0.072, 0.034]));
    k.h('plate', f, [0, 0.02, -0.006]);
    const ff = both(shell(f, 0.008), at(box(v ? 0.054 : 0.068, 0.096, 0.095, 0.018), [0, -0.01, 0.092]));
    k.h(v ? 'dark' : 'plate2', ff, [0, 0.02, -0.006]);
    if (v) k.h('glow', both(shell(f, 0.012), any(at(box(0.004, 0.062, 0.1, 0.002), [0, -0.01, 0.09]), at(box(0.044, 0.005, 0.1, 0.002), [0, 0.022, 0.09]))), [0, 0.02, -0.006]);
    else for (const s of LR) k.h('glow', both(shell(f, 0.012), at(box(0.024, 0.006, 0.1, 0.002), [s * 0.03, 0.014, 0.09], 0, 0, s * 0.26)), [0, 0.02, -0.006]);
  };
  k.mod('headA', 5500, 0.0042); mask(0); crest(0.095);
  k.mod('headB', 5500, 0.0042); mask(1); for (const s of LR) k.h('plate2', at(ell(0.007, 0.032, 0.078), [0, 0, 0]), [s * 0.095, 0.052, -0.055], -0.45);
  k.mod('headC', 5500, 0.0042); mask(1); crest(0.08);
  k.mod('headL', 6500, 0.0042); mask(0); crest(0.135, 0.01); k.h('glow', ell(0.013, 0.014, 0.009), [0, 0.118, 0.082]);
  const bz = c[2] - k.L.chestD - 0.03; k.mod('pack', 5000); k.add('plate', 'chest', at(ell(0.07, 0.12, 0.042), [0, c[1] + 0.09, bz])); k.add('glow', 'chest', at(box(0.01, 0.07, 0.012, 0.005), [0, c[1] + 0.09, bz - 0.036])); for (const s of LR) k.add('brass', 'chest', tube([[s * 0.04, c[1] + 0.14, bz - 0.01], [s * 0.13, c[1] + 0.25, bz - 0.06], [s * 0.16, c[1] + 0.4, bz - 0.09]], 0.018, 0.004));
  k.mod('cloak', 3500); for (const s of LR) k.drape('cloth2', k.tail, { y0: p[1] + 0.05, y1: 0.36, r0: k.L.hipW + 0.016, r1: 0.23, sz: 0.88, folds: 4, amp: 0.009, from: s < 0 ? -2.7 : 1.3, to: s < 0 ? -1.3 : 2.7, hem: (a) => 0.16 * Math.abs(Math.abs(a) - 2.7) });
  k.mod('leader', 5500); k.drape('cloth2', k.cape, { c: [0, 0, c[2]], y0: n[1] - 0.05, y1: 0.24, r0: 0.16, r1: 0.27, sz: 0.85, folds: 6, amp: 0.016, from: PI - 0.95, to: PI + 0.95, hem: (a) => 0.1 * Math.abs(Math.abs(a) - PI) }); k.add('brass', 'neck', at(minus(lathe([[0.085, 0], [0.14, 0.11], [0.13, 0.115], [0.074, 0]]), at(box(0.1, 0.3, 0.2, 0), [0, 0, 0.17])), [0, n[1] - 0.02, n[2]]));
  k.mod('champ', 4000); for (const s of LR) for (let i = 0; i < 3; i++) k.add('plate', 'chest', at(ell(0.02, 0.12 - i * 0.022, 0.009), [s * (0.1 + i * 0.05), c[1] + 0.24 - i * 0.03, bz - 0.03], -0.3, 0, s * -(0.35 + i * 0.28)));
  // Every rig wears the same court plate; its weapon system changes the outline
  const wristed = (s: 1 | -1) => ({ F: s < 0 ? 'forearmL' as const : 'forearmR' as const, e: k.w(s < 0 ? 'forearmL' : 'forearmR'), h: k.w(s < 0 ? 'handL' : 'handR') });
  k.mod('rig_orrus', 11000); // Brawler: rocket pods over the shoulders and piston gauntlets
  for (const s of LR) { const g: V3 = [s * (W + 0.05), n[1] + 0.1, c[2] - 0.03], { F, e, h } = wristed(s); k.add('plate', 'chest', at(box(0.085, 0.075, 0.115, 0.022), g)); k.add('plate2', 'chest', at(box(0.088, 0.011, 0.1, 0.003), [g[0], g[1] + 0.03, g[2]])); for (const x of [-0.04, 0, 0.04]) for (const y of [-0.025, 0.025]) { k.add('dark', 'chest', at(cyl(0.0165, 0.0165, 0.012), [g[0] + x, g[1] + y, g[2] + 0.115], PI / 2)); k.add('glow', 'chest', at(ell(0.0095, 0.0095, 0.014), [g[0] + x, g[1] + y, g[2] + 0.12])); k.add('brass', 'chest', at(tor(0.0165, 0.004), [g[0] + x, g[1] + y, g[2] + 0.126], PI / 2)); } k.add('steel', 'chest', cap([s * W * 0.7, c[1] + 0.16, bz], [g[0], g[1] - 0.05, g[2]], 0.03));
    const y = (e[1] + h[1]) / 2; k.add('plate', F, at(minus(cyl(0.078, 0.092, 0.09, 0.016), cyl(0.05, 0.06, 0.11)), [h[0], y, h[2]]), 0); for (const u of [-0.075, 0, 0.075]) k.add(u ? 'brass' : 'plate2', F, at(tor(0.086 - u * 0.08, 0.008), [h[0], y + u, h[2]]), 0); for (const z of [-0.05, 0.05]) { k.add('steel', F, cap([h[0] + s * 0.085, y + 0.09, z], [h[0] + s * 0.092, y - 0.07, z], 0.017), 0); k.add('brass', F, at(ell(0.022), [h[0] + s * 0.092, y - 0.07, z]), 0); } k.add('plate', s < 0 ? 'handL' : 'handR', at(box(0.022, 0.045, 0.055, 0.01), [h[0] + s * 0.05, h[1] - 0.055, h[2]]), 0); }
  k.mod('rig_jakara', 7500); // Duellist: mirrored fins and a glowing spine
  for (const s of LR) { const { F, e, h } = wristed(s); for (let i = 0; i < 3; i++) k.add(i === 1 ? 'plate2' : 'plate', 'chest', at(ell(0.012, 0.2 - i * 0.04, 0.05), [s * (0.09 + i * 0.05), c[1] + 0.27 - i * 0.05, bz - 0.035], -0.45, 0, s * -(0.22 + i * 0.3))); k.add('brass', F, at(both(shell(ell(0.052, 0.16, 0.11), 0.009), at(box(0.05, 0.2, 0.2, 0), [s * 0.05, 0, 0])), [h[0] + s * 0.03, mix(e[1], h[1], 0.45), h[2]]), 0); k.add('glow', F, at(ell(0.016, 0.05, 0.016), [h[0] + s * 0.082, mix(e[1], h[1], 0.45), h[2]]), 0); } for (let i = 0; i < 6; i++) { k.add('brass', 'chest', at(box(0.032, 0.012, 0.03, 0.006), [0, c[1] + 0.2 - i * 0.05, bz - 0.0 + i * 0.004], 0.3)); k.add('glow', 'chest', at(ell(0.017, 0.012, 0.018), [0, c[1] + 0.175 - i * 0.05, bz - 0.012 + i * 0.004])); }
  k.mod('rig_yeld', 12000); // Hunter: six blade-feathered wings folded on the beat
  k.add('plate', 'chest', at(ell(0.08, 0.12, 0.05), [0, c[1] + 0.1, bz])); k.add('glow', 'chest', at(ell(0.026, 0.05, 0.014), [0, c[1] + 0.12, bz - 0.046])); for (const s of LR) for (let w = 0; w < 3; w++) { const up = [0.62, 0.2, -0.24][w], len = [0.62, 0.62, 0.5][w], o: V3 = [s * 0.06, c[1] + 0.18 - w * 0.06, bz - 0.02], e: V3 = [s * (0.06 + len), o[1] + up * 0.62, bz - 0.2], m: V3 = [s * (0.06 + len * 0.5), o[1] + up * 0.6 + 0.06, bz - 0.12]; k.add('brass', 'chest', tube([o, m, e], 0.02, 0.006, 14)); k.add('steel', 'chest', at(ell(0.027), o)); for (let i = 0; i < 9; i++) { const t = 0.2 + i * 0.098, q = [0, 1, 2].map((v) => (1 - t) * (1 - t) * o[v] + 2 * t * (1 - t) * m[v] + t * t * e[v]) as V3, L = 0.1 + 0.05 * Math.sin(t * PI), f = 0.2 + t * 0.55; k.add(i % 3 === 1 ? 'plate2' : 'plate', 'chest', at(ell(0.037, L, 0.0065), [q[0] + s * Math.sin(f) * L * 0.9, q[1] - Math.cos(f) * L * 0.9, q[2] - (i % 2) * 0.008], 0, 0, s * f)); } }
  k.mod('rig_malcadon', 11000); // Stalker: arched spider limbs and wrist spinnerets
  k.add('plate2', 'chest', at(ell(0.075, 0.1, 0.055), [0, c[1] + 0.09, bz])); for (let i = 0; i < 3; i++) k.add('glow', 'chest', at(ell(0.014, 0.02, 0.01), [0, c[1] + 0.15 - i * 0.055, bz - 0.052])); for (const s of LR) { for (let w = 0; w < 3; w++) { const y = c[1] + 0.16 - w * 0.06, a: V3 = [s * (0.27 + w * 0.02), y + 0.27 - w * 0.13, bz - 0.13], z: V3 = [s * (0.4 + w * 0.04), y + 0.05 - w * 0.13, bz + 0.05 + w * 0.02]; k.add('plate', 'chest', tube([[s * 0.05, y, bz - 0.01], [s * 0.14, y + 0.17 - w * 0.08, bz - 0.12], a], 0.021, 0.016, 12)); k.add('plate2', 'chest', at(ell(0.026), a)); k.add('steel', 'chest', tube([a, [s * (0.38 + w * 0.04), y + 0.22 - w * 0.14, bz - 0.07], z], 0.016, 0.003, 12)); } const { F, h } = wristed(s); k.add('plate2', F, at(ell(0.034, 0.075, 0.05), [h[0] + s * 0.05, h[1] + 0.12, h[2]]), 0); k.add('glow', F, at(ell(0.018), [h[0] + s * 0.074, h[1] + 0.13, h[2]]), 0); for (const q of [-0.034, 0, 0.034]) k.add('steel', F, tube([[h[0] + s * 0.06, h[1] + 0.07, h[2] + q], [h[0] + s * 0.092, h[1] - 0.03, h[2] + q], [h[0] + s * 0.068, h[1] - 0.15, h[2] + q * 0.7]], 0.0125, 0.002, 10), 0); }
  return k;
}

/** "Deepvein Kin": stooped tunnel folk with ridged brows, one swollen digging arm and ore-lit gear. */
function deepveinKin() {
  const k = new Kit('genestealer'), n = k.w('neck'), c = k.w('chest'), p = k.w('pelvis');
  k.mod('body', 15000).torsoBody('cloth').legs('cloth').hands('skin', 1.05).boots('dark', { shaft: 0.12, toe: 'steel', wide: 1.08 });
  k.pocket(1, 'cloth').pocket(-1, 'cloth').grenade(0.8).bootKnife(1);
  k.add('cloth', k.arm(1), k.armForm(1, 1.05), 0.02); k.add('skin', k.arm(-1), k.armForm(-1, 1.32, 1.2), 0.02); const eL = k.w('forearmL'); for (let i = 0; i < 6; i++) k.add('plate2', k.arm(-1), at(ell(0.03 - i * 0.002, 0.017, 0.022), [eL[0] - 0.045, eL[1] + 0.06 - i * 0.035, eL[2] - 0.014], 0, 0, 0.35)); for (let i = 0; i < 4; i++) k.add('plate2', 'chest', at(ell(0.028, 0.02, 0.026), [0, n[1] - 0.01 - i * 0.055, k.w('chest')[2] - k.L.chestD * (0.72 + i * 0.12) - 0.006], -0.4));
  k.belt('leather', 'brass', 0.045); k.pouch(-1.0).pouch(1.4).pouch(2.3); for (const s of LR) { const kn = k.w(s < 0 ? 'shinL' : 'shinR'); k.add('cloth2', k.leg(s), at(tor(0.053, 0.011), [kn[0], kn[1] + 0.06, kn[2]])); }
  k.mod('plate', 7500); for (const s of LR) k.plate('leather', 'chest', k.torso, at(box(0.022, 0.25, 0.4, 0), [s * 0.085, c[1] + 0.1, c[2]]), 0.008, 0.012); k.plate('leather', 'chest', k.torso, at(box(0.4, 0.018, 0.4, 0), [0, c[1] + 0.06, 0]), 0.012, 0.013); k.add('glow', 'chest', k.on(at(cyl(0.024, 0.026, 0.012), [0, 0, 0], PI / 2), -0.5, c[1] + 0.15, 0.036)); k.add('steel', 'chest', k.on(at(tor(0.027, 0.006), [0, 0, 0], PI / 2), -0.5, c[1] + 0.15, 0.045)); k.pauldron(1, 'plate', { r: 1.05, rim: 'steel', rivets: 'steel' }).greave(1, 'plate', { knee: 'plate' }).greave(-1, 'plate', { knee: 'plate' }).bracer(1, 'plate', { rim: 'steel' });
  const kin = (v: number) => { k.face({ jaw: 0.92, brow: 1.5, gaunt: 1, ears: v !== 1, eyes: v !== 2 }); for (let i = 0; i < 4; i++) k.add('skin', 'head', at(tube([[-0.06 + i * 0.008, 0.052 + i * 0.022, 0.066 - i * 0.012], [0, 0.066 + i * 0.024, 0.1 - i * 0.014], [0.06 - i * 0.008, 0.052 + i * 0.022, 0.066 - i * 0.012]], 0.0095, 0.0095, 8), k.C, 0, 0, 0, k.hs), 0.01); k.add('cloth2', 'neck', at(tor(0.085, 0.024), [0, n[1] + 0.022, n[2] + 0.004], 0.15)); if (v === 1) { k.h('plate', minus(blend(0.01, ell(0.108, 0.1, 0.122), at(cyl(0.12, 0.12, 0.008, 0.003), [0, 0.03, 0.01])), at(box(0.3, 0.2, 0.3, 0), [0, -0.178, 0])), [0, 0.06, -0.015], -0.12); k.h('glow', cyl(0.024, 0.024, 0.012), [0, 0.13, 0.1], 1.2); k.h('steel', tor(0.026, 0.006), [0, 0.133, 0.107], 1.2); } if (v === 2) { for (const s of LR) { k.h('steel', minus(cyl(0.03, 0.032, 0.022), cyl(0.021, 0.021, 0.04)), [s * 0.037, 0.008, 0.09], PI / 2, s * 0.2); k.h('glow', ell(0.023, 0.023, 0.008), [s * 0.037, 0.008, 0.1], 0, s * 0.2); } k.h('leather', both(shell(ell(0.093, 0.1, 0.107), 0.006), box(0.2, 0.011, 0.2, 0)), [0, 0.012, -0.012]); } };
  k.mod('headA', 6500, 0.0042); kin(0); k.mod('headB', 7000, 0.0042); kin(1); k.mod('headC', 6500, 0.0042); kin(2); k.mod('headL', 7500, 0.0042); kin(0); k.h('plate2', minus(lathe([[0.1, -0.05], [0.165, 0.06], [0.155, 0.066], [0.09, -0.04]]), at(box(0.3, 0.3, 0.2, 0), [0, 0, 0.17])), [0, -0.05, -0.02], -0.25);
  const bz = c[2] - k.L.chestD - 0.065; k.mod('pack', 5000); k.add('plate', 'chest', at(box(0.09, 0.11, 0.045, 0.012), [0, c[1] + 0.06, bz])); for (let i = 0; i < 5; i++) k.add('glow', 'chest', at(both(box(0.016, 0.04 + (i % 3) * 0.016, 0.016, 0.002), at(ell(0.03, 0.06, 0.03), [0, 0, 0])), [-0.06 + i * 0.03, c[1] + 0.19, bz - 0.01 * (i % 2)], 0.2 * (i % 2 ? 1 : -1), 0.6 * i, (2 - i) * 0.16)); k.add('steel', 'chest', tube([[0.09, c[1] + 0.02, bz], [0.2, c[1] - 0.08, bz + 0.06], [0.2, p[1] + 0.05, 0.02]], 0.014, 0.014, 14, (t) => 1 + 0.2 * Math.sin(t * 80)));
  k.mod('cloak', 4000); k.drape('cloth2', k.tail, { y0: p[1] + 0.05, y1: 0.36, r0: k.L.hipW + 0.02, r1: 0.24, sz: 0.88, folds: 7, amp: 0.014, from: 0.7, to: PI * 2 - 0.7 });
  k.mod('leader', 5500); k.drape('cloth2', k.cape, { c: [0, 0, c[2]], y0: n[1] - 0.03, y1: 0.4, r0: 0.17, r1: 0.29, sz: 0.88, folds: 6, amp: 0.018, from: PI - 1.1, to: PI + 1.1, hem: (a) => 0.04 * Math.sin(a * 5) }); k.add('steel', 'chest', cap([-0.09, c[1] + 0.1, bz], [-0.12, c[1] + 0.56, bz + 0.02], 0.011)); k.add('steel', 'chest', at(tor(0.06, 0.009), [-0.125, c[1] + 0.62, bz + 0.025], PI / 2)); k.add('glow', 'chest', at(both(box(0.028, 0.044, 0.02, 0.002), ell(0.036, 0.05, 0.03)), [-0.125, c[1] + 0.62, bz + 0.025], 0, 0.4, 0.3));
  k.mod('champ', 4500); k.chestPlate('plate', { y0: 0.02, y1: 0.24, w: 0.72, gap: 0.02, back: false }); k.pauldron(-1, 'plate', { r: 1.15, rim: 'steel', cut: 0.05 });
  return k;
}

/** Chaos Helot Cult: hooded and horned cultists in tattered crimson-soot robes, spiked iron plate and eight-pointed Chaos icons. */
function nailChoir() {
  const k = new Kit('chaos_helot'), n = k.w('neck'), c = k.w('chest'), p = k.w('pelvis');
  k.mod('body', 15000).torsoBody('cloth').legs('cloth').hands('skin').boots('leather', { shaft: 0.14, straps: 'dark' }); k.add('skin', k.arm(1), k.armForm(1, 1, 1.1), 0.02); k.add('cloth', k.arm(-1), k.armForm(-1, 1.12, 0.6), 0.02);
  k.trophy(1.1, -0.05, 1.2).trophy(-1.1, -0.05, 1.05).bootKnife(1);
  const h = k.w('handR'); for (let i = 0; i < 6; i++) k.add('cloth2', k.arm(1), at(tor(0.032 + i * 0.0015, 0.009), [h[0], h[1] + 0.036 + i * 0.019, h[2]], 0.16 * (i % 2 ? 1 : -1)));
  const torn = (a: number) => 0.045 * Math.abs(Math.sin(a * 4)) + 0.02 * Math.sin(a * 13); k.drape('cloth', k.tail, { y0: p[1] + 0.06, y1: 0.24, r0: k.L.hipW + 0.012, r1: 0.25, sz: 0.88, folds: 7, amp: 0.018, from: 0.5, to: PI * 2 - 0.5, hem: torn }); k.drape('cloth2', k.tail, { y0: p[1] + 0.06, y1: 0.2, r0: k.L.hipW + 0.02, r1: 0.235, sz: 0.88, folds: 5, amp: 0.012, from: -0.42, to: 0.42, hem: torn }); for (const y of [0.04, 0.062, 0.084]) k.plate('leather', 'pelvis', k.torso, at(box(0.5, 0.0085, 0.5, 0), [0, p[1] + y, 0], 0, 0, 0.05), 0.022, 0.013); k.pouch(1.6, -0.01).pouch(-1.7, -0.01);
  const cSpike = (mat: 'steel' | 'brass', b: 'chest' | 'clavicleL' | 'clavicleR' | 'head', a: V3, d: V3, r = 0.011) => { const e: V3 = [a[0] + d[0], a[1] + d[1], a[2] + d[2]]; k.add(mat, b, cap(a, e, r, 0.002)); };
  // Spiked dark iron Chaos cuirass and pauldrons (replacing wooden planks and carpentry nails)
  k.mod('plate', 7500);
  k.chestPlate('plate', { y0: 0.0, y1: 0.24, w: 0.84, gap: 0.008, t: 0.015, back: false, trim: 'brass' });
  k.chain('steel', 'chest', [[-0.17, c[1] + 0.22, c[2] + 0.13], [0, c[1] + 0.1, c[2] + 0.22], [0.17, c[1] + 0.22, c[2] + 0.13]], 0.012);
  k.pauldron(-1, 'plate', { r: 1.06, rim: 'brass', rivets: 'steel' });
  { const a = k.w('upperArmL'); for (let i = -2; i <= 2; i++) { const g = i * 0.45; cSpike('steel', 'clavicleL', [a[0] - 0.06, a[1] + 0.075, Math.sin(g) * 0.068], [-0.045, 0.075, Math.sin(g) * 0.04], 0.013); } }
  k.knee(1, 'plate').knee(-1, 'plate');
  // Classic Chaos Cultist hoods, gas-masks and horned helms
  const cultHood = () => {
    const o = blend(0.03, ell(0.112, 0.124, 0.128), at(cap([0, 0.08, -0.04], [0, 0.16, -0.15], 0.052, 0.016), [0, 0, 0]), at(ell(0.12, 0.065, 0.112), [0, -0.105, -0.02]));
    const inn = any(ell(0.098, 0.11, 0.115), at(ell(0.086, 0.105, 0.125), [0, -0.006, 0.082]));
    k.h('cloth', minus(o, inn), [0, 0.024, -0.01]);
    k.add('cloth', k.body, blend(0.028, at(ell(0.145, 0.055, 0.125), [0, n[1] - 0.01, n[2]]), at(ell(0.102, 0.05, 0.1), [0, n[1] + 0.04, k.w('head')[2]])));
  };
  // Head A: Executioner hood + Chaos gas-mask respirator
  k.mod('headA', 6500, 0.0042); cultHood();
  k.h('dark', blend(0.02, ell(0.086, 0.1, 0.1), at(ell(0.06, 0.055, 0.065), [0, -0.055, 0.032])), [0, 0.01, -0.004]);
  k.h('steel', cyl(0.026, 0.022, 0.032, 0.005), [0, -0.058, 0.095], 1.25);
  for (const s of LR) { k.h('brass', minus(cyl(0.026, 0.028, 0.014), cyl(0.018, 0.018, 0.03)), [s * 0.035, 0.018, 0.094], PI / 2, s * 0.25); k.h('glow', ell(0.019, 0.019, 0.007), [s * 0.035, 0.018, 0.098], 0, s * 0.25); }
  // Head B: Hooded cultist with grim horned iron face-mask
  k.mod('headB', 6500, 0.0042); cultHood();
  k.h('plate', minus(ell(0.088, 0.104, 0.08), at(box(0.2, 0.2, 0.1, 0), [0, 0, -0.08]), ...LR.map((s) => at(box(0.024, 0.009, 0.08, 0.002), [s * 0.034, 0.018, 0.06], 0, 0, s * -0.25))), [0, 0.01, 0.032]);
  k.h('dark', ell(0.08, 0.095, 0.072), [0, 0.01, 0.02]);
  for (const s of LR) { k.h('glow', ell(0.012, 0.008, 0.006), [s * 0.034, 0.018, 0.096]); k.add('pale', 'head', at(tube([[s * 0.052, 0.082, 0.03], [s * 0.1, 0.13, 0.04], [s * 0.095, 0.19, 0.065]], 0.017, 0.004, 10), k.C, 0, 0, 0, k.hs)); }
  // Head C: Scarred Chaos fanatic in tight leather mask with glowing bionic optic
  k.mod('headC', 6500, 0.0042).face({ jaw: 1.04, brow: 1.3, mouth: 0 }).brows('hair', 1.4);
  k.h('leather', minus(ell(0.098, 0.106, 0.112), at(box(0.2, 0.09, 0.12, 0.01), [0, 0.01, 0.1])), [0, 0.022, -0.01]);
  k.h('steel', minus(ell(0.08, 0.048, 0.08), at(box(0.2, 0.1, 0.2, 0), [0, 0.11, 0])), [0, -0.068, 0.034]);
  k.h('brass', cyl(0.025, 0.027, 0.016), [0.035, 0.012, 0.092], PI / 2, 0.22); k.h('glow', ell(0.018, 0.018, 0.008), [0.037, 0.012, 0.104], 0, 0.22);
  // Head L: Chaos Demagogue — sweeping curved demon horns + hooded iron Chaos helm
  k.mod('headL', 8000, 0.0042); cultHood();
  k.h('plate', minus(ell(0.09, 0.106, 0.086), at(box(0.2, 0.2, 0.1, 0), [0, 0, -0.08]), ...LR.map((s) => at(box(0.026, 0.01, 0.08, 0.002), [s * 0.035, 0.02, 0.065], 0, 0, s * -0.28))), [0, 0.012, 0.032]);
  k.h('dark', ell(0.082, 0.096, 0.075), [0, 0.012, 0.022]);
  for (const s of LR) {
    k.h('glow', ell(0.014, 0.009, 0.006), [s * 0.035, 0.02, 0.098]);
    k.add('pale', 'head', at(tube([[s * 0.062, 0.09, 0.025], [s * 0.15, 0.14, 0.01], [s * 0.195, 0.23, 0.04], [s * 0.155, 0.32, 0.08]], 0.026, 0.004, 16, (t) => 1 + 0.08 * Math.sin(t * 64)), k.C, 0, 0, 0, k.hs));
    k.h('brass', tor(0.027, 0.007), [s * 0.075, 0.098, 0.022], 0, 0, s * -1.15);
  }
  // Spiked iron cultist pack with warp-brazier (replacing nailed wooden cross-planks)
  const bz = c[2] - k.L.chestD - 0.052;
  k.mod('pack', 5500);
  k.add('dark', 'chest', at(box(0.086, 0.105, 0.042, 0.014), [0, c[1] + 0.06, bz]));
  k.add('brass', 'chest', at(tor(0.045, 0.008), [0, c[1] + 0.075, bz - 0.044], PI / 2));
  k.add('glow', 'chest', at(ell(0.026, 0.026, 0.012), [0, c[1] + 0.075, bz - 0.042]));
  for (const s of LR) cSpike('steel', 'chest', [s * 0.07, c[1] + 0.15, bz], [s * 0.05, 0.14, -0.02], 0.012);
  k.mod('cloak', 4000); k.drape('cloth2', k.cape, { c: [0, 0, c[2]], y0: n[1] - 0.015, y1: 0.42, r0: 0.13, r1: 0.28, sz: 0.88, curve: 0.75, folds: 7, amp: 0.02, from: PI - 1.3, to: PI + 1.3, hem: torn });
  // Iconic eight-pointed Chaos Star dorsal icon standard for Chaos Demagogue
  k.mod('leader', 6500);
  k.add('steel', 'chest', cap([0, c[1] + 0.1, bz - 0.02], [0, c[1] + 0.56, bz - 0.03], 0.012));
  k.add('brass', 'chest', at(tor(0.082, 0.011), [0, c[1] + 0.62, bz - 0.03], PI / 2));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2;
    k.add('brass', 'chest', cap([Math.cos(a) * 0.03, c[1] + 0.62 + Math.sin(a) * 0.03, bz - 0.03], [Math.cos(a) * 0.145, c[1] + 0.62 + Math.sin(a) * 0.145, bz - 0.03], 0.009, 0.002));
  }
  k.add('glow', 'chest', at(ell(0.028, 0.028, 0.014), [0, c[1] + 0.62, bz - 0.03]));
  for (const s of LR) k.chain('steel', 'chest', [[s * 0.07, c[1] + 0.58, bz - 0.03], [s * 0.13, c[1] + 0.42, bz - 0.02], [s * 0.14, c[1] + 0.22, bz + 0.03]], 0.011);
  k.mod('champ', 4500); k.pauldron(1, 'plate', { r: 0.98, rim: 'brass', rivets: 'steel' }); { const b = k.w('upperArmR'); for (let i = -1; i <= 1; i++) cSpike('steel', 'clavicleR', [b[0] + 0.06, b[1] + 0.07, i * 0.045], [0.045, 0.075, i * 0.02], 0.012); }
  return k;
}

/** Heads for the mixed-ancestry hunters: four variations each, the last one for leaders. */
function kinHead(k: Kit, id: SculptId, i: number) {
  if (id === 'venators_beastman') {
    k.face({ jaw: 0.86, brow: 1.4, ears: false, mouth: 0 });
    k.add('skin', 'head', at(blend(0.03, cap([0, -0.01, 0.07], [0, -0.05, 0.155], 0.05, 0.034), at(ell(0.034, 0.022, 0.02), [0, -0.075, 0.13])), k.C, 0, 0, 0, k.hs), 0.03);
    for (const s of LR) {
      k.h('dark', ell(0.007, 0.006, 0.006), [s * 0.015, -0.042, 0.186]); k.h('skin', ell(0.05, 0.018, 0.026), [s * 0.12, 0.02, -0.01], 0, 0, s * -0.35);
      const h: V3[] = i % 2 ? [[s * 0.05, 0.1, 0.02], [s * 0.1, 0.17, -0.03], [s * 0.16, 0.13, -0.09], [s * 0.17, 0.04, -0.06], [s * 0.14, 0.01, 0.0]] : [[s * 0.045, 0.1, 0.03], [s * 0.07, 0.2, 0.0], [s * 0.1, 0.28, -0.07]];
      k.add('pale', 'head', at(tube(h, 0.026, 0.006, 14, (t) => 1 + 0.1 * Math.sin(t * 70)), k.C, 0, 0, 0, k.hs));
    }
    for (let q = 0; q < 5; q++) k.lock('hair', [[(q - 2) * 0.014, -0.09, 0.12], [(q - 2) * 0.016, -0.14, 0.125], [(q - 2) * 0.008, -0.2, 0.11]], 0.015, 0.004);
    for (let q = 0; q < 7; q++) k.lock('hair', [[(q - 3) * 0.022, 0.12, 0.0], [(q - 3) * 0.028, 0.1, -0.1], [(q - 3) * 0.034, -0.04 - (q % 2) * 0.04, -0.13]], 0.024, 0.006);
  } else if (id === 'venators_squat') {
    k.face({ jaw: 1.15, brow: 1.35, mouth: 0 }).brows('hair', 1.7); k.scalp('hair', 0.008, i === 1 ? 0.045 : 0.02);
    const len = [0.12, 0.18, 0.09, 0.22][i];
    for (let q = 0; q < 9; q++) { const u = (q - 4) / 4; k.lock('hair', [[u * 0.075, -0.045 + Math.abs(u) * 0.04, 0.078 - Math.abs(u) * 0.035], [u * 0.09, -0.11, 0.112 - Math.abs(u) * 0.04], [u * 0.045, -0.11 - len * (1 - Math.abs(u) * 0.45), 0.13]], 0.025, 0.008); }
    if (i === 2) k.h('leather', minus(ell(0.106, 0.1, 0.118), at(box(0.3, 0.2, 0.3, 0), [0, -0.19, 0])), [0, 0.05, -0.012]);
  } else if (id === 'venators_ratling') {
    k.face({ jaw: 0.95, brow: 0.9, mouth: 0.8 }).brows();
    for (const s of LR) k.h('skin', ell(0.012, 0.034, 0.02), [s * 0.1, 0.02, -0.006], -0.3, 0, s * -0.35);
    for (let q = 0; q < 26; q++) { const a = q * 2.4, r = Math.sqrt(q / 26) * 1.35; if (Math.cos(a) * Math.sin(r) < 0.72) k.h('hair', ell(0.027), [Math.sin(a) * Math.sin(r) * 0.09, 0.036 + Math.cos(r) * 0.1, Math.cos(a) * Math.sin(r) * 0.1 - 0.02]); }
    if (i === 1 || i === 2) for (const s of LR) { k.h('brass', minus(cyl(0.032, 0.033, 0.018), cyl(0.024, 0.024, 0.03)), [s * 0.037, 0.008, 0.09], PI / 2, s * 0.2); k.h('glow', ell(0.025, 0.025, 0.008), [s * 0.037, 0.008, 0.095], 0, s * 0.2); }
  } else {
    k.face({ jaw: 1.35, brow: 1.7, mouth: 1.3 }).brows('hair', 1.6);
    for (const s of LR) k.h('pale', cap([s * 0.026, -0.066, 0.094], [s * 0.028, -0.04, 0.104], 0.008, 0.004));
    if (i === 1) { k.h('steel', minus(ell(0.106, 0.1, 0.12), at(box(0.3, 0.2, 0.3, 0), [0, -0.18, 0])), [0, 0.045, -0.012]); k.h('brass', tor(0.108, 0.008), [0, 0.066, -0.012]); }
    if (i === 2) { k.scalp('hair', 0.006, 0.07); k.h('plate2', both(shell(ell(0.092, 0.1, 0.108), 0.01), box(0.2, 0.014, 0.2, 0)), [0, 0.068, -0.014], -0.1); }
    if (i === 3) for (let q = 0; q < 7; q++) k.lock('hair', [[(q - 3) * 0.02, -0.08, 0.08], [(q - 3) * 0.024, -0.12, 0.095], [(q - 3) * 0.014, -0.17, 0.09]], 0.018, 0.006);
  }
}

/** "Ledger Riders": bounty agents in long split coats, broad hats and boards of claimed warrants. */
function ledgerRiders(id: SculptId = 'venators') {
  const k = new Kit(id), n = k.w('neck'), c = k.w('chest'), p = k.w('pelvis');
  k.mod('body', 15000).torsoBody('cloth2').arms('cloth', 1.12, 0.7).legs('dark').hands('leather').boots('leather', { shaft: 0.21, heel: 0.018, straps: 'dark', sole: 'dark' }); k.belt('leather', 'brass', 0.045).belt('leather', undefined, 0.0, 0.014, 0.016); k.pouch(-0.9, 0.03, 0.9).pouch(1.9, 0.02);
  k.pocket(-1, 'leather').grenade(0.5).keys(-0.7);
  k.drape('cloth', k.tail, { y0: p[1] + 0.09, y1: 0.2, r0: k.L.waistW + 0.024, r1: 0.29, sz: 0.88, curve: 0.85, folds: 7, amp: 0.02, th: 0.01, from: 0.62, to: PI - 0.05, hem: (a) => 0.02 * Math.sin(a * 3) }); k.drape('cloth', k.tail, { y0: p[1] + 0.09, y1: 0.2, r0: k.L.waistW + 0.024, r1: 0.29, sz: 0.88, curve: 0.85, folds: 7, amp: 0.02, th: 0.01, from: PI + 0.05, to: PI * 2 - 0.62 });
  const coat = both(shell(grow(k.torso, 0.005), 0.015), at(box(0.4, 0.22, 0.4, 0), [0, c[1] + 0.06, 0])); k.add('cloth', k.body, minus(coat, at(box(0.055, 0.4, 0.2, 0.01), [0, c[1] + 0.05, c[2] + 0.2])));
  k.mod('plate', 6500).chestPlate('plate', { y0: 0.0, y1: 0.22, w: 0.45, gap: 0.004, back: false }); k.pauldron(-1, 'plate', { r: 1.0, rim: 'brass', lames: 1 }).strap('leather', -1); for (let i = 0; i < 6; i++) k.add('brass', 'chest', k.on(cyl(0.008, 0.008, 0.02), 0.62 - i * 0.24, c[1] + 0.19 - i * 0.05, 0.036, -0.7)); for (const s of LR) { k.bracer(s, 'leather', { len: 0.11 }); k.knee(s, 'plate'); }
  const hat = (R: number, H: number) => { const brim = { ...lathe([[0, -0.008], [R, -0.008], [R + 0.004, 0], [R, 0.008], [0, 0.008]], 1.06) }; const f = brim.f; k.h('leather', { lo: [-R - 0.01, -0.03, -R * 1.1], hi: [R + 0.01, 0.075, R * 1.1], f: (x, y, z) => f(x, y - 0.05 * (x / R) ** 2 + 0.018 * (z / R) ** 2, z) * 0.8 }, [0, 0.07, -0.01], 0.02); k.h('leather', minus(cyl(0.1, 0.082, H / 2, 0.022), at(ell(0.026, 0.024, 0.09), [0, H / 2 + 0.004, 0])), [0, 0.075 + H / 2, -0.014], -0.03); k.h('plate2', tor(0.1, 0.009), [0, 0.09, -0.012]); };
  const col = () => k.add('cloth', 'neck', at(minus(lathe([[0.08, 0], [0.122, 0.075], [0.11, 0.08], [0.066, 0]]), at(box(0.055, 0.3, 0.2, 0), [0, 0, 0.16])), [0, n[1] - 0.005, n[2]]));
  if (id === 'venators') {
    k.mod('headA', 6500, 0.0045).face({ jaw: 1.05, brow: 1.1 }).brows(); k.scalp('hair', 0.005, 0.02); hat(0.19, 0.1); col(); k.mod('headB', 6500, 0.0045).face({ jaw: 1, brow: 1.1, mouth: 0 }).brows(); k.h('plate2', blend(0.02, ell(0.08, 0.055, 0.074), at(ell(0.05, 0.05, 0.03), [0, -0.05, 0.03])), [0, -0.062, 0.036]); hat(0.17, 0.085); col();
    k.mod('headC', 6500, 0.0045).face({ jaw: 1.05, brow: 1.15 }); k.scalp('hair', 0.008, 0.04); k.h('steel', cyl(0.026, 0.029, 0.014), [0.036, 0.01, 0.092], PI / 2, 0.2); k.h('glow', ell(0.02, 0.02, 0.008), [0.038, 0.01, 0.107], 0, 0.2); for (let i = 0; i < 7; i++) k.lock('hair', [[(i - 3) * 0.02, -0.07, 0.074 - Math.abs(i - 3) * 0.008], [(i - 3) * 0.022, -0.1, 0.085 - Math.abs(i - 3) * 0.008], [(i - 3) * 0.014, -0.13, 0.085]], 0.016, 0.006); col();
    k.mod('headL', 7500, 0.0045).face({ jaw: 1.08, brow: 1.2 }).brows('hair', 1.4); k.scalp('hair', 0.006, 0.02); hat(0.225, 0.14); col(); for (const s of LR) k.lock('hair', [[s * 0.004, -0.043, 0.112], [s * 0.034, -0.055, 0.106], [s * 0.05, -0.11, 0.088]], 0.012, 0.005); for (let i = 0; i < 2; i++) k.h('hair', at(ell(0.007, 0.075, 0.02), [0, 0.06, 0]), [0.1, 0.12, -0.03 - i * 0.02], -0.5 - i * 0.2, 0, -0.25);
  } else {
    ['headA', 'headB', 'headC', 'headL'].forEach((name, i) => {
      k.mod(name, 7000, 0.0045); col(); kinHead(k, id, i);
      if (i === 3) hat(0.215, 0.13); else if (i === 0 && id !== 'venators_beastman') hat(0.18, 0.09);
    });
  }
  const bz = c[2] - k.L.chestD - 0.05;
  k.mod('pack', 5000);
  k.add('leather', 'chest', at(box(0.09, 0.1, 0.044, 0.014), [0, c[1] + 0.04, bz - 0.01]));
  k.add('brass', 'chest', at(box(0.092, 0.01, 0.048, 0.003), [0, c[1] + 0.09, bz - 0.01]));
  k.add('cloth2', 'chest', at(cyl(0.036, 0.036, 0.125, 0.016), [0, c[1] + 0.175, bz - 0.005], 0, 0, PI / 2));
  k.add('steel', 'chest', at(cyl(0.026, 0.026, 0.06, 0.008), [-0.11, c[1] + 0.03, bz - 0.015]));
  k.skull('chest', [0.06, c[1] - 0.05, bz - 0.055], 0.9, PI);
  k.mod('cloak', 4000); k.drape('cloth', k.cape, { c: [0, 0, c[2]], y0: n[1] + 0.005, y1: c[1] - 0.04, r0: 0.1, r1: 0.27, sz: 0.8, curve: 0.6, folds: 6, amp: 0.013, th: 0.01, from: 0.7, to: PI * 2 - 0.7 });
  k.mod('leader', 5500);
  k.pauldron(1, 'plate', { r: 1.0, rim: 'brass', lames: 1 });
  // Compact bounty-hunter iron trophy rack with hanging skulls & chains
  k.add('steel', 'chest', cap([-0.08, c[1] + 0.06, bz - 0.01], [-0.1, c[1] + 0.42, bz - 0.04], 0.012));
  k.add('steel', 'chest', cap([0.08, c[1] + 0.06, bz - 0.01], [0.1, c[1] + 0.42, bz - 0.04], 0.012));
  k.add('steel', 'chest', cap([-0.15, c[1] + 0.39, bz - 0.04], [0.15, c[1] + 0.39, bz - 0.04], 0.011));
  for (const s of LR) k.skull('chest', [s * 0.11, c[1] + 0.32, bz - 0.052], 0.95, PI);
  k.chain('steel', 'chest', [[-0.1, c[1] + 0.38, bz - 0.045], [0, c[1] + 0.31, bz - 0.055], [0.1, c[1] + 0.38, bz - 0.045]], 0.009);
  k.add('brass', 'chest', k.on(at(cyl(0.024, 0.024, 0.006), [0, 0, 0], PI / 2), -0.3, c[1] + 0.13, 0.03));
  k.mod('champ', 3500);
  k.greave(1, 'plate').greave(-1, 'plate').bracer(1, 'plate', { rim: 'brass' });
  k.trophy(-1.1, -0.02, 0.95);
  k.pouch(-1.55, -0.01, 0.95);
  return k;
}

/** "Patchwork Strays": exiles in blanket ponchos and cook-pot helmets, hung with everything they own. */
function patchworkStrays() {
  const k = new Kit('outcasts'), n = k.w('neck'), c = k.w('chest'), p = k.w('pelvis');
  k.mod('body', 15000).torsoBody('cloth').arms('cloth', 1.05, 0.8).legs('cloth2').hands('skin').boots('leather', { shaft: 0.09, straps: 'cloth2' }); k.belt('leather', undefined, 0.045); k.pouch(-1.0, 0, 1.2).pouch(1.2, 0, 0.9).pouch(2.0, 0, 1.2, 'cloth2');
  k.pocket(1, 'cloth2').grenade(0.6).keys(-0.8).bootKnife(-1);
  const kn = k.w('shinR'); k.plate('plate2', k.leg(1), k.legForm(1), at(box(0.045, 0.045, 0.1, 0.008), [kn[0], kn[1] + 0.02, 0.09], 0, 0, 0.2), 0.001, 0.008); const f = k.w('footL'); for (let i = 0; i < 6; i++) k.add('cloth', k.leg(-1), at(tor(0.042 + i * 0.001, 0.0095), [f[0], f[1] + 0.09 + i * 0.02, f[2]], 0.15 * (i % 2 ? 1 : -1)));
  k.mod('plate', 7000); const hem = (a: number) => 0.2 * Math.max(0, Math.cos(a - 1.9)) + 0.018 * Math.sin(a * 9); k.drape('cloth2', k.body, { c: [0, 0, c[2]], y0: n[1] + 0.004, y1: p[1] + 0.02, r0: 0.105, r1: 0.262, sz: 0.88, curve: 0.4, folds: 6, amp: 0.018, th: 0.01, hem }); for (const [a, y, m] of [[-0.5, 0.06, 'plate2'], [0.35, 0.12, 'cloth'], [2.7, 0.08, 'plate2'], [-2.3, 0.02, 'cloth']] as const) k.add(m, 'chest', at(box(0.04, 0.036, 0.007, 0.003), [Math.sin(a) * 0.238, c[1] + y - 0.06, c[2] + Math.cos(a) * 0.21], -0.1, a, 0.2)); k.pauldron(-1, 'steel', { r: 0.92, rivets: 'brass' }).knee(-1, 'steel');
  // Scavenged hive-scum dome helmet with bolted brow visor (replaces literal cook-pot with handle)
  const scrapHelm = (crest = false) => {
    k.h('steel', minus(ell(0.112, 0.1, 0.122), at(box(0.3, 0.2, 0.3, 0), [0, -0.175, 0.02], -0.12)), [0, 0.048, -0.012], -0.06);
    k.h('plate2', box(0.095, 0.015, 0.024, 0.004), [0, 0.055, 0.104], 0.14);
    for (const s of LR) k.h('brass', ell(0.008), [s * 0.088, 0.048, 0.058]);
    if (crest) {
      k.h('plate2', box(0.012, 0.046, 0.092, 0.004), [0, 0.152, -0.016], -0.18);
      for (let i = -1; i <= 1; i++) k.h('brass', ell(0.008), [0, 0.17 + i * 0.006, i * 0.045 - 0.016]);
    }
  };
  const muff = (m: 'plate2' | 'cloth') => k.add(m, 'neck', blend(0.02, at(tor(0.085, 0.028), [0, n[1] + 0.03, n[2] + 0.002], 0.15), at(tor(0.08, 0.024), [0, n[1] + 0.06, n[2] + 0.01], -0.1)));
  k.mod('headA', 6500, 0.0045).face({ jaw: 1, brow: 1.05 }).brows(); k.scalp('hair', 0.007, 0.0); scrapHelm(false); muff('plate2');
  k.mod('headB', 6500, 0.0045).face({ jaw: 1, mouth: 0, eyes: false }); k.scalp('hair', 0.01, 0.03); for (let i = 0; i < 10; i++) { const a = i * 0.63; k.lock('hair', [[Math.sin(a) * 0.05, 0.12, Math.cos(a) * 0.05 - 0.02], [Math.sin(a) * 0.1, 0.13, Math.cos(a) * 0.1 - 0.02], [Math.sin(a) * 0.14, 0.09 + (i % 3) * 0.03, Math.cos(a) * 0.12 - 0.03]], 0.02, 0.004); } for (const s of LR) { k.h('brass', minus(cyl(0.03, 0.03, 0.018), cyl(0.021, 0.021, 0.03)), [s * 0.037, 0.008, 0.09], PI / 2, s * 0.2); k.h('dark', ell(0.023, 0.023, 0.008), [s * 0.037, 0.008, 0.096], 0, s * 0.2); } muff('cloth');
  k.mod('headC', 6500, 0.0045).face({ fem: true, jaw: 0.9 }).brows(); k.h('plate2', minus(ell(0.101, 0.108, 0.117), at(box(0.3, 0.2, 0.3, 0), [0, -0.165, 0.02], -0.25)), [0, 0.034, -0.014]); k.h('plate2', blend(0.01, ell(0.026, 0.02, 0.02), at(ell(0.015, 0.045, 0.01), [0.02, -0.04, -0.01], 0, 0, 0.4), at(ell(0.015, 0.04, 0.01), [-0.02, -0.04, -0.01], 0, 0, -0.3)), [0, 0.03, -0.13]); muff('cloth');
  k.mod('headL', 8000, 0.0045).face({ jaw: 1.05, brow: 1.2, mouth: 0 }).brows('hair', 1.5); for (let i = 0; i < 9; i++) { const u = (i - 4) / 4; k.lock('hair', [[u * 0.075, -0.045 + Math.abs(u) * 0.04, 0.076 - Math.abs(u) * 0.035], [u * 0.085, -0.1, 0.1 - Math.abs(u) * 0.035], [u * 0.05, -0.2 + Math.abs(u) * 0.05, 0.1]], 0.022, 0.006); } k.scalp('hair', 0.007, 0.0); scrapHelm(true); muff('plate2');
  const bz = c[2] - k.L.chestD - 0.09; k.mod('pack', 6500); k.add('cloth2', 'chest', blend(0.03, at(ell(0.12, 0.13, 0.08), [0, c[1] + 0.03, bz]), at(ell(0.08, 0.07, 0.06), [0.02, c[1] + 0.15, bz]))); k.add('leather', 'chest', at(tor(0.05, 0.011), [0.02, c[1] + 0.2, bz], 0.1)); k.add('cloth2', 'chest', at(ell(0.05, 0.03, 0.045), [0.02, c[1] + 0.225, bz])); k.add('plate2', 'chest', at(cyl(0.042, 0.042, 0.15, 0.02), [0, c[1] - 0.12, bz + 0.02], 0, 0, PI / 2)); k.add('steel', 'chest', at(cyl(0.036, 0.036, 0.068, 0.01), [-0.115, c[1] + 0.04, bz - 0.015], 0, 0, 0.22)); k.add('brass', 'chest', at(cyl(0.014, 0.014, 0.018), [-0.132, c[1] + 0.11, bz - 0.015], 0, 0, 0.22)); k.add('steel', 'chest', cap([0.1, c[1] - 0.06, bz], [0.15, c[1] + 0.34, bz - 0.02], 0.011));
  k.mod('cloak', 3500); k.drape('cloth', k.tail, { y0: p[1] + 0.05, y1: 0.3, r0: k.L.hipW + 0.015, r1: 0.23, sz: 0.88, folds: 7, amp: 0.016, from: 0.9, to: PI * 2 - 0.5, hem: (a) => 0.05 * Math.sin(a * 6) });
  k.mod('leader', 6000); k.add('leather', 'chest', cap([-0.09, c[1] - 0.05, bz], [-0.12, c[1] + 0.62, bz - 0.02], 0.012)); k.add('steel', 'chest', at(cap([-0.13, 0, 0], [0.13, 0, 0], 0.009), [-0.12, c[1] + 0.6, bz - 0.02], 0, 0, 0.1)); const bits = [[-0.11, 'plate2'], [-0.055, 'steel'], [0.02, 'brass'], [0.09, 'cloth']] as const; bits.forEach(([x, m], i) => { k.add('dark', 'chest', cap([-0.12 + x, c[1] + 0.6 + x * 0.1, bz - 0.02], [-0.12 + x, c[1] + 0.54, bz - 0.02], 0.004)); k.add(m, 'chest', at(i === 1 ? ell(0.026, 0.034, 0.01) : i === 2 ? cyl(0.018, 0.024, 0.024) : box(0.024, 0.045, 0.006, 0.003), [-0.12 + x, c[1] + 0.5, bz - 0.02], 0, 0, (i - 1.5) * 0.12)); });
  k.mod('champ', 4000); k.bracer(1, 'steel', { rim: 'brass' }).pauldron(1, 'plate', { r: 0.95, rivets: 'brass' }); k.chain('steel', 'pelvis', [[-0.15, p[1] + 0.03, 0.08], [-0.17, p[1] - 0.1, 0.05], [-0.13, p[1] + 0.03, -0.06]], 0.012);
  return k;
}

export const HOUSE_SCULPTS: Record<Exclude<SculptId, BruteSculptId>, () => Kit> = {
  escher: vialFencers, goliath: kilnWardens, vansaar: bellDivers, orlock: treadHaulers, cawdor: lanternPilgrims,
  delaque: hushBrokers, enforcers: bastionWardens, corpsegrinder: larderCult, nomads: sundialWalkers, squats: lampDelvers,
  spyrers: porcelainCourt, genestealer: deepveinKin, chaos_helot: nailChoir, venators: ledgerRiders, outcasts: patchworkStrays,
  venators_ogryn: () => ledgerRiders('venators_ogryn'), venators_beastman: () => ledgerRiders('venators_beastman'),
  venators_squat: () => ledgerRiders('venators_squat'), venators_ratling: () => ledgerRiders('venators_ratling'),
};
