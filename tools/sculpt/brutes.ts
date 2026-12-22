import { any, at, blend, both, box, cap, cyl, ell, grow, lathe, minus, mix, shell, tor, tube, type Prim } from './sdf';
import { Kit, type Side } from './kit';
import type { BruteSculptId, SculptBone, SculptSlot, V3 } from '../../src/engine/sculptLayout';

/**
 * The big ones: one body per brute, in four modules that are always worn together
 * (body, plate, headA, pack). Colours come from BRUTE_SCHEMES in src/engine/bakedSculpts.ts.
 */
const LR: Side[] = [-1, 1];
const PI = Math.PI;
const side = (s: Side) => (s < 0 ? 'L' : 'R');

/** Hydraulic ram: a thick dark sleeve with a bright rod sliding out of it. */
const ram = (k: Kit, bone: SculptBone, a: V3, b: V3, r = 0.016) => {
  const m = a.map((v, i) => mix(v, b[i], 0.55)) as V3;
  k.add('dark', bone, any(cap(a, m, r), at(ell(r * 1.35), a), at(ell(r * 1.25), m)), 0);
  k.add('steel', bone, any(cap(a, b, r * 0.62), at(ell(r * 1.2), b)), 0);
};
/** Exhaust stack with a capped, slotted top. */
const stack = (k: Kit, o: V3, h: number, r = 0.026, lean = 0) => {
  k.add('steel', 'chest', at(minus(cyl(r, r, h / 2, 0.004), at(cyl(r * 0.7, r * 0.7, 0.05), [0, h / 2, 0])), [o[0], o[1] + h / 2, o[2]], lean));
  for (const u of [0.3, 0.62, 0.92]) k.add('dark', 'chest', at(tor(r, 0.007), [o[0], o[1] + h * u, o[2] + lean * h * (u - 0.5)], lean));
};
const tank = (k: Kit, mat: SculptSlot, o: V3, r: number, h: number, rz = 0, bone: SculptBone = 'chest') => {
  k.add(mat, bone, at(blend(0.01, cyl(r, r, h, r * 0.6)), o, 0, 0, rz), 0);
  for (const u of [-0.55, 0.55]) k.add('steel', bone, at(at(tor(r, 0.007), [0, h * u, 0]), o, 0, 0, rz), 0);
};
const hose = (k: Kit, bone: SculptBone, pts: V3[], r = 0.012, mat: SculptSlot = 'dark') => k.add(mat, bone, tube(pts, r, r, 26, (t) => 1 + 0.16 * Math.sin(t * 120)), 0);
const spike = (o: V3, d: V3, r: number, bend = 0.25): Prim => {
  const e = o.map((v, i) => v + d[i]) as V3, m = o.map((v, i) => v + d[i] * 0.5) as V3;
  m[1] += Math.hypot(...d) * bend;
  return tube([o, m, e], r, r * 0.12, 10);
};
/** Ring of bolts on a disc facing sideways. */
const bolts = (k: Kit, bone: SculptBone, o: V3, r: number, n = 6, size = 0.008) => { for (let i = 0; i < n; i++) k.add('steel', bone, at(ell(size), [o[0], o[1] + Math.cos((i / n) * PI * 2) * r, o[2] + Math.sin((i / n) * PI * 2) * r]), 0); };
/** Cylindrical forearm housing with bands and bolts; the hand stays free to hold a weapon. */
const gauntlet = (k: Kit, s: Side, mat: SculptSlot, r = 0.085, band: SculptSlot = 'steel') => {
  const K = side(s), F = `forearm${K}` as SculptBone, e = k.w(F), h = k.w(`hand${K}` as SculptBone), y = (e[1] + h[1]) / 2 + 0.02, l = (e[1] - h[1]) / 2 - 0.02;
  k.add(mat, F, at(minus(cyl(r * 0.86, r, l, 0.012), cyl(r * 0.6, r * 0.7, l + 0.01)), [h[0], y, h[2]]), 0);
  for (const u of [-0.86, 0.1, 0.88]) k.add(band, F, at(tor(mix(r * 0.86, r, (u + 1) / 2), 0.0085), [h[0], y + l * u, h[2]]), 0);
  for (let i = 0; i < 6; i++) { const a = i * PI / 3 + 0.3; k.add('brass', F, at(ell(0.008), [h[0] + Math.sin(a) * r * 0.95, y + l * 0.5, h[2] + Math.cos(a) * r * 0.95]), 0); }
};
/** Boxy walker foot over the boot. */
const hoof = (k: Kit, s: Side, mat: SculptSlot, toe: SculptSlot) => {
  const K = side(s), f = k.w(`foot${K}` as SculptBone), F = `foot${K}` as SculptBone;
  k.add(mat, F, blend(0.012, at(box(0.078, 0.034, 0.12, 0.014), [f[0] + s * 0.008, 0.042, 0.032]), at(box(0.056, 0.05, 0.05, 0.014), [f[0], 0.082, -0.01])), 0.004);
  for (let i = -1; i < 2; i++) k.add(toe, F, at(box(0.022, 0.026, 0.032, 0.008), [f[0] + s * 0.008 + i * 0.05, 0.03, 0.155]), 0);
  for (const x of [-1, 1]) k.add('steel', F, at(ell(0.01), [f[0] + s * 0.008 + x * 0.08, 0.05, 0.03]), 0);
  k.add('dark', F, at(box(0.084, 0.012, 0.13, 0.004), [f[0] + s * 0.008, 0.013, 0.032]), 0);
};

const at3 = (k: Kit) => ({ n: k.w('neck'), c: k.w('chest'), p: k.w('pelvis'), W: k.L.chestW, D: k.L.chestD });
/** Bald head with a heavy jaw, the base for most of the giants. */
const lug = (k: Kit, brow = 1.6, mouth = 1.25) => k.face({ jaw: 1.32, brow, mouth }).brows('hair', 1.5);

function machineBody(k: Kit, boot: SculptSlot = 'plate') {
  k.mod('body', 12000).torsoBody('dark').arms('dark').legs('dark').hands('steel', 1.08).boots(boot, { shaft: 0.1, wide: 1.15, laces: false });
  for (const s of LR) {
    const K = side(s), a = k.w(`upperArm${K}` as SculptBone), e = k.w(`forearm${K}` as SculptBone), t = k.w(`thigh${K}` as SculptBone), q = k.w(`shin${K}` as SculptBone), f = k.w(`foot${K}` as SculptBone), r = 0.062 * k.L.build.arm;
    ram(k, `upperArm${K}` as SculptBone, [a[0] + s * r, a[1] - 0.05, a[2] + 0.03], [e[0] + s * r, e[1] + 0.03, e[2] + 0.02]);
    ram(k, `thigh${K}` as SculptBone, [t[0] + s * 0.1, t[1] - 0.03, 0.03], [q[0] + s * 0.085, q[1] + 0.03, 0.02], 0.018);
    ram(k, `shin${K}` as SculptBone, [q[0], q[1] - 0.05, -0.085], [f[0], f[1] + 0.03, -0.07], 0.015);
    k.add('steel', `forearm${K}` as SculptBone, at(cyl(0.05, 0.05, 0.062, 0.008), [e[0], e[1], e[2]], 0, 0, PI / 2), 0);
    k.add('steel', `shin${K}` as SculptBone, at(cyl(0.058, 0.058, 0.075, 0.008), [q[0], q[1], q[2]], 0, 0, PI / 2), 0);
  }
}

/**
 * Tunnelling automaton, built from the ground up as plant machinery: a beetle-backed hull with no neck or
 * waist, a wide sensor block slung under the front edge, squat piston legs and arms that end in tools.
 */
function ambot() {
  const k = new Kit('brute_ambot'), c = k.w('chest'), p = k.w('pelvis'), cy = c[1] + 0.16, cz = -0.07;
  const drum = (r: number, l: number) => at(cyl(r, r, l, 0.012), [0, 0, 0], 0, 0, PI / 2);
  k.mod('body', 15000, 0.0054);
  // Belly: ribbed bellows on a slew ring, so nothing reads as a waist
  k.add('steel', 'pelvis', any(at(cyl(0.17, 0.19, 0.035, 0.01), [0, p[1] + 0.05, 0]), at(tor(0.185, 0.016), [0, p[1] + 0.085, 0])), 0);
  k.add('dark', 'pelvis', blend(0.02, at(box(0.17, 0.065, 0.12, 0.03), [0, p[1] - 0.005, 0]), at(box(0.075, 0.08, 0.145, 0.025), [0, p[1] - 0.02, 0])), 0);
  for (let i = 0; i < 5; i++) k.add('dark', 'spine', at(tor(0.15 + i * 0.016, 0.028), [0, p[1] + 0.125 + i * 0.043, 0.005 * i]), 0.004);
  const core = blend(0.05, at(box(0.3, 0.17, 0.2, 0.07), [0, c[1] + 0.1, 0.03]), at(box(0.2, 0.09, 0.19, 0.05), [0, c[1] - 0.08, 0.05]));
  k.add('dark', 'chest', core);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2; k.add('brass', 'pelvis', at(ell(0.012), [Math.sin(a) * 0.186, p[1] + 0.05, Math.cos(a) * 0.186]), 0); }
  for (const s of LR) {
    const K = side(s), T = `thigh${K}` as SculptBone, Q = `shin${K}` as SculptBone, F = `foot${K}` as SculptBone, U = `upperArm${K}` as SculptBone, E = `forearm${K}` as SculptBone;
    const t = k.w(T), q = k.w(Q), f = k.w(F), u = k.w(U), e = k.w(E), x = t[0] + s * 0.035;
    // Legs: slab thighs on side axles, wide drum knees, flared shin blocks and three-toed feet
    k.add('steel', T, at(drum(0.095, 0.085), [x, t[1], 0]), 0); k.add('brass', T, at(drum(0.045, 0.1), [x, t[1], 0]), 0);
    k.add('dark', T, at(box(0.06, 0.12, 0.07, 0.02), [x, mix(t[1], q[1], 0.5), 0.0]), 0);
    ram(k, T, [x + s * 0.085, t[1] - 0.02, -0.06], [x + s * 0.085, q[1], -0.05], 0.022); ram(k, T, [x - s * 0.07, t[1] - 0.05, 0.07], [x - s * 0.06, q[1] + 0.01, 0.06], 0.018);
    k.add('steel', Q, at(drum(0.082, 0.1), [x, q[1], 0.01]), 0);
    k.add('dark', Q, at(cyl(0.06, 0.07, 0.09), [x, mix(q[1], f[1], 0.5), 0]), 0); ram(k, Q, [x, q[1] - 0.02, -0.1], [x, f[1] + 0.01, -0.12], 0.022);
    k.add('steel', F, at(ell(0.085, 0.06, 0.085), [x, 0.09, 0]), 0);
    for (const i of [-1, 0, 1]) { const a = i * 0.62 + s * 0.12, d: V3 = [Math.sin(a), 0, Math.cos(a)]; k.add('plate', F, at(blend(0.012, at(box(0.047, 0.03, 0.095, 0.014), [0, 0.045, 0.12]), at(box(0.036, 0.032, 0.05, 0.012), [0, 0.072, 0.07])), [x, 0, 0], 0, a), 0); k.add('steel', F, at(lathe([[0, 0], [0.04, 0], [0.012, 0.085], [0, 0.085]], 0.7), [x + d[0] * 0.205, 0.036, d[2] * 0.205], PI / 2 + 0.16, a), 0); k.add('dark', F, at(box(0.05, 0.012, 0.1, 0.004), [x + d[0] * 0.12, 0.012, d[2] * 0.12], 0, a), 0); }
    k.add('steel', F, at(box(0.04, 0.03, 0.06, 0.012), [x, 0.036, -0.1]), 0);
    // Arms: open lattice struts with twin rams rather than muscle
    k.add('steel', U, at(drum(0.15, 0.075), [u[0] + s * 0.03, u[1], 0]), 0); k.add('dark', U, at(drum(0.1, 0.105), [u[0] + s * 0.03, u[1], 0]), 0); k.add('brass', U, at(drum(0.045, 0.118), [u[0] + s * 0.03, u[1], 0]), 0); bolts(k, U, [u[0] + s * 0.106, u[1], 0], 0.125, 8, 0.013);
    for (const z of [-0.066, 0.066]) k.add('dark', U, at(box(0.05, (u[1] - e[1]) / 2, 0.03, 0.01), [mix(u[0], e[0], 0.5) + s * 0.02, mix(u[1], e[1], 0.5), z]), 0);
    ram(k, U, [u[0] + s * 0.085, u[1] - 0.09, 0], [e[0] + s * 0.075, e[1] + 0.02, 0], 0.038); ram(k, U, [u[0] - s * 0.03, u[1] - 0.1, 0], [e[0] - s * 0.03, e[1] + 0.02, 0], 0.032);
    k.add('steel', E, at(drum(0.115, 0.115), [e[0] + s * 0.02, e[1], 0]), 0); k.add('brass', E, at(drum(0.048, 0.128), [e[0] + s * 0.02, e[1], 0]), 0);
  }
  k.mod('plate', 21000, 0.0056);
  // The beetle back: overlapping lames over one huge shell, parted down the middle
  const shellP = blend(0.06, at(ell(0.47, 0.34, 0.42), [0, cy, cz]), at(ell(0.38, 0.27, 0.3), [0, cy + 0.03, cz - 0.17])), open = [at(box(0.7, 0.4, 0.5, 0.02), [0, cy - 0.47, 0.36], -0.22), at(box(0.7, 0.3, 0.6, 0.02), [0, cy - 0.46, 0])];
  const cowl = at(box(0.275, 0.13, 0.3, 0.06), [0, cy - 0.1, 0.42]), trunk = at(box(0.7, 0.6, 0.7, 0), [0, cy + 0.42, 0]), seam = at(box(0.012, 0.6, 0.42, 0.002), [0, cy + 0.3, -0.5]);
  // Lames step down toward the tail, each tucked under the one ahead of it
  const lames: Array<[number, number, number]> = [[0.62, 0.15, 0.078], [0.16, 0.0, 0.062], [0.01, -0.15, 0.046], [-0.14, -0.3, 0.032], [-0.29, -0.8, 0.018]];
  const surf = (ang: number, z: number, t: number): V3 => { let d = 0; for (let i = 0; i < 60; i++) d += (t - shellP.f(Math.sin(ang) * d, cy + Math.cos(ang) * d, z)) * 0.6; return [Math.sin(ang) * d, cy + Math.cos(ang) * d, z]; };
  const slab = (z0: number, z1: number) => at(box(0.7, 0.7, (z0 - z1) / 2, 0.003), [0, cy, (z0 + z1) / 2]);
  for (const [z0, z1, t] of lames) {
    k.add('plate', 'chest', minus(both(both(shell(shellP, t), trunk), slab(z0, z1)), cowl, seam, ...open), 0);
    if (z1 < -0.5) continue;
    k.add('plate2', 'chest', minus(both(both(shell(shellP, t + 0.009), trunk), slab(z1 + 0.034, z1 - 0.004)), cowl, seam, ...open), 0);
    for (const s of LR) for (const g of [0.16, 0.46, 0.76, 1.06]) k.add('brass', 'chest', at(ell(0.0125), surf(s * g, z1 + 0.055, t + 0.001)), 0);
  }
  // Rim, hooded brow over the cowl, painted warning bars and a round service hatch
  k.add('steel', 'chest', minus(both(shell(shellP, 0.092), at(box(0.7, 0.03, 0.7, 0.008), [0, cy - 0.155, 0])), cowl, ...open.map((o) => at(o, [0, -0.06, 0]))), 0);
  k.add('steel', 'chest', minus(both(shell(shellP, 0.1), at(box(0.315, 0.17, 0.3, 0.075), [0, cy - 0.1, 0.42])), cowl), 0);
  k.add('dark', 'chest', both(shell(shellP, 0.0815), any(...[-3, -2, -1, 0, 1, 2, 3].map((i) => at(box(0.017, 0.042, 0.3, 0.002), [i * 0.075, cy + 0.125, 0.4], 0, 0, -0.5)))), 0);
  k.add('steel', 'chest', both(shell(shellP, 0.086), any(at(box(0.3, 0.005, 0.3, 0.001), [0, cy + 0.175, 0.4]))), 0);
  for (const s of LR) { const o = surf(s * 1.12, 0.24, 0.07); k.add('plate2', 'chest', at(cyl(0.062, 0.062, 0.02, 0.006), o, 0.7, 0, s * -1.0), 0); k.add('dark', 'chest', at(tor(0.045, 0.006), [o[0] + s * 0.013, o[1] + 0.01, o[2] + 0.013], 0.7, 0, s * -1.0), 0); }
  // Front of the hull: a sloped plate with a cooling grille, set back under the shell
  k.add('plate', 'chest', at(minus(box(0.215, 0.085, 0.03, 0.016), ...[-2, -1, 0, 1, 2].map((i) => at(box(0.15, 0.007, 0.05, 0.002), [0, i * 0.026, 0.02]))), [0, c[1] - 0.11, 0.245], 0.2), 0);
  for (const x of [-0.185, 0.185]) for (const y of [-0.05, 0.05]) k.add('brass', 'chest', at(ell(0.013), [x, c[1] - 0.11 + y, 0.283 - y * 0.2]), 0);
  k.add('plate', 'pelvis', at(minus(box(0.11, 0.085, 0.022, 0.012), at(box(0.06, 0.012, 0.04, 0.002), [0, -0.02, 0.01])), [0, p[1] - 0.02, 0.155], -0.12), 0);
  for (const s of LR) {
    const K = side(s), T = `thigh${K}` as SculptBone, Q = `shin${K}` as SculptBone, E = `forearm${K}` as SculptBone, H = `hand${K}` as SculptBone, cl = `clavicle${K}` as SculptBone;
    const t = k.w(T), q = k.w(Q), f = k.w(`foot${K}` as SculptBone), u = k.w(`upperArm${K}` as SculptBone), e = k.w(E), h = k.w(H), x = t[0] + s * 0.035;
    k.add('plate', T, at(box(0.075, 0.09, 0.026, 0.016), [x + s * 0.005, mix(t[1], q[1], 0.42), 0.092], -0.1), 0); k.add('plate2', T, at(box(0.077, 0.012, 0.028, 0.004), [x + s * 0.005, mix(t[1], q[1], 0.42) - 0.045, 0.097], -0.1), 0);
    k.add('plate', Q, minus(at(lathe([[0, -0.115], [0.135, -0.115], [0.115, 0.03], [0.1, 0.09], [0, 0.09]], 1.05), [x, mix(q[1], f[1], 0.5), 0.012]), at(box(0.055, 0.2, 0.1, 0.01), [x, mix(q[1], f[1], 0.5), -0.13])), 0); k.add('plate2', Q, at(tor(0.136, 0.014), [x, mix(q[1], f[1], 0.5) - 0.1, 0.012]), 0);
    // Slab shoulder guards, square and offset, never rounded like pauldrons
    k.add('plate', cl, at(minus(box(0.115, 0.045, 0.19, 0.022), at(box(0.09, 0.05, 0.16, 0.012), [0, -0.035, 0])), [u[0] + s * 0.075, u[1] + 0.175, 0], 0, 0, s * -0.3), 0); k.add('plate2', cl, at(box(0.018, 0.075, 0.185, 0.008), [u[0] + s * 0.18, u[1] + 0.085, 0], 0, 0, s * 0.08), 0); for (const z of [-0.14, 0, 0.14]) k.add('brass', cl, at(ell(0.014), [u[0] + s * 0.2, u[1] + 0.09, z]), 0);
    for (let i = -2; i < 3; i++) k.add('dark', cl, at(box(0.006, 0.055, 0.017, 0.002), [u[0] + s * 0.2, u[1] + 0.085, i * 0.07 + 0.035], 0.6, 0, s * 0.08), 0);
    // Forearms swell toward the tool, like a digger's bucket arm
    const m = mix(e[1], h[1], 0.52), l = (e[1] - h[1]) / 2, X = h[0] + s * 0.012;
    const about = (S: number, o: V3) => (mat: SculptSlot, bone: SculptBone, q: Prim, _k = 0) => k.add(mat, bone, at(at(q, [-o[0], -o[1], -o[2]]), o, 0, 0, 0, S), 0);
    const fore = about(1.24, [X, m, 0]), tool = about(1.36, [X, h[1] + 0.02, 0]);
    fore('plate', E, at(minus(blend(0.02, box(0.088, l * 0.72, 0.098, 0.03), at(box(0.112, l * 0.42, 0.122, 0.032), [0, -l * 0.36, 0])), at(box(0.2, l * 0.3, 0.03, 0.01), [s * 0.12, l * 0.3, 0])), [X, m, 0]), 0);
    fore('plate2', E, at(box(0.117, 0.017, 0.127, 0.02), [X, m - l * 0.12, 0]), 0); fore('steel', E, at(cyl(0.1, 0.1, 0.03, 0.008), [X, h[1] + 0.012, 0]), 0); for (let i = 0; i < 8; i++) { const a = i * PI / 4; fore('brass', E, at(ell(0.012), [X + Math.sin(a) * 0.1, h[1] + 0.012, Math.cos(a) * 0.1]), 0); }
    ram(k, E, [X + s * 0.13, e[1] - 0.02, 0], [X + s * 0.15, h[1] + 0.05, 0], 0.032); hose(k, E, [[X, e[1] - 0.02, -0.1], [X, m, -0.16], [X, h[1] + 0.02, -0.1]], 0.016);
    if (s > 0) {
      // Digging claw: two broad hooked blades closing on a short thumb
      tool('steel', H, at(blend(0.01, cyl(0.075, 0.085, 0.035, 0.01), at(box(0.1, 0.035, 0.05, 0.012), [0, -0.03, 0])), [X, h[1] - 0.045, 0]), 0);
      for (const z of [-1, 1]) { tool('steel', H, at(both(tube([[0, -0.05, z * 0.05], [0, -0.16, z * 0.125], [0, -0.29, z * 0.11], [0, -0.39, z * 0.025]], 0.055, 0.008, 18), box(0.05, 0.5, 0.3, 0.004), 0.004), [X + s * 0.02, h[1], 0]), 0); tool('dark', H, at(drum(0.034, 0.066), [X + s * 0.02, h[1] - 0.07, z * 0.06]), 0); for (let i = 0; i < 3; i++) tool('steel', H, at(lathe([[0, 0], [0.018, 0], [0, 0.045]]), [X + s * 0.02, h[1] - 0.17 - i * 0.06, z * [0.098, 0.098, 0.09][i]], z * -PI / 2), 0); }
      tool('steel', H, tube([[X - 0.06, h[1] - 0.05, 0], [X - 0.13, h[1] - 0.14, 0], [X - 0.075, h[1] - 0.27, 0]], 0.036, 0.007), 0);
    } else {
      // Rock cutter: a toothed drum spinning between two forks
      const dy = h[1] - 0.2; tool('steel', H, at(box(0.115, 0.03, 0.055, 0.01), [X, h[1] - 0.045, 0]), 0); for (const w of [-1, 1]) { tool('plate2', H, at(box(0.016, 0.1, 0.045, 0.01), [X + w * 0.12, h[1] - 0.12, 0]), 0); tool('brass', H, at(drum(0.034, 0.024), [X + w * 0.125, dy, 0]), 0); }
      tool('dark', H, at(drum(0.105, 0.098), [X, dy, 0]), 0); for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2 + r * 0.24; tool('steel', H, at(lathe([[0, -0.01], [0.02, 0], [0.004, 0.052], [0, 0.052]]), [X - 0.072 + r * 0.048, dy + Math.cos(a) * 0.1, Math.sin(a) * 0.1], a), 0); }
    }
  }
  // Sensor block: a flat slab slung low under the shell, one big lamp among several small ones, with mandibles
  k.mod('headA', 9000, 0.0046); const hy = c[1] + 0.09, hz = 0.34, hs = 1.34, hb = (): Array<[SculptBone, number]> => [['chest', 0.7], ['head', 0.3]];
  const H = (mat: SculptSlot, q: Prim, o: V3 = [0, 0, 0], rx = 0, ry = 0, rz = 0) => k.add(mat, hb, at(at(q, o, rx, ry, rz), [0, hy, hz], 0, 0, 0, hs), 0);
  H('dark', box(0.115, 0.055, 0.09, 0.02), [0, 0, -0.06]); H('plate', minus(blend(0.02, box(0.175, 0.062, 0.075, 0.026), at(box(0.12, 0.03, 0.05, 0.016), [0, 0.055, -0.02])), at(box(0.15, 0.034, 0.06, 0.014), [0, -0.006, 0.07])), [0, 0, 0.035]);
  H('dark', box(0.148, 0.032, 0.02, 0.008), [0, -0.006, 0.075]); for (const [x, y, r] of [[-0.07, -0.006, 0.034], [0.012, 0.004, 0.016], [0.06, 0.006, 0.016], [0.106, 0.004, 0.016], [0.036, -0.02, 0.009], [0.084, -0.02, 0.009]]) { H('steel', at(tor(r * 1.12, r * 0.24), [0, 0, 0], PI / 2), [x, y, 0.1]); H('glow', ell(r, r, r * 0.55), [x, y, 0.098]); }
  H('plate2', box(0.182, 0.011, 0.08, 0.004), [0, 0.043, 0.035]);
  for (const s of LR) { H('steel', drum(0.036, 0.024), [s * 0.165, -0.045, 0.06]); H('steel', tube([[s * 0.17, -0.045, 0.06], [s * 0.21, -0.1, 0.16], [s * 0.13, -0.13, 0.25], [s * 0.035, -0.125, 0.265]], 0.034, 0.007, 18)); for (let i = 0; i < 3; i++) H('steel', cap([s * (0.17 - i * 0.03), -0.115 - i * 0.005, 0.2 + i * 0.022], [s * (0.13 - i * 0.03), -0.115 - i * 0.005, 0.175 + i * 0.022], 0.013, 0.003)); hose(k, 'chest', [[s * 0.1, hy - 0.03, hz - 0.03], [s * 0.2, hy - 0.11, hz - 0.03], [s * 0.24, c[1] - 0.05, 0.16]], 0.018); }
  // Engine bay, exhausts, cable winch and work lights
  k.mod('pack', 11000, 0.005); const bz = cz - 0.44; k.add('dark', 'chest', at(box(0.17, 0.11, 0.05, 0.02), [0, cy - 0.06, bz])); for (let i = 0; i < 6; i++) k.add('steel', 'chest', at(box(0.14, 0.008, 0.012, 0.002), [0, cy - 0.14 + i * 0.032, bz - 0.052]));
  for (const s of LR) { stack(k, [s * 0.2, cy + 0.17, cz - 0.27], 0.3, 0.042, -0.25); hose(k, 'chest', [[s * 0.15, cy - 0.12, bz], [s * 0.31, cy - 0.2, cz - 0.27], [s * 0.26, c[1] - 0.03, -0.05]], 0.024); }
  k.add('steel', 'pelvis', at(drum(0.06, 0.09), [0, p[1] + 0.0, -0.19])); for (const w of [-0.09, 0.09]) k.add('plate2', 'pelvis', at(drum(0.082, 0.01), [w, p[1] + 0.0, -0.19])); for (let i = -4; i < 5; i++) k.add('dark', 'pelvis', at(tor(0.064, 0.009), [i * 0.018, p[1] + 0.0, -0.19], 0, 0, PI / 2));
  k.add('plate2', 'chest', at(box(0.1, 0.034, 0.03, 0.01), [-0.25, cy + 0.35, cz + 0.14], -0.1, 0, 0.35)); for (const i of [-1, 0, 1]) k.add('glow', 'chest', at(cyl(0.022, 0.022, 0.012), [-0.25 + i * 0.058, cy + 0.35 + i * 0.021, cz + 0.172], PI / 2 - 0.1)); k.add('steel', 'chest', any(cap([0.2, cy + 0.28, cz], [0.215, cy + 0.6, cz - 0.05], 0.008, 0.005), at(ell(0.013), [0.215, cy + 0.6, cz - 0.05])));
  return k;
}

/** Labour ogryn wired into a furnace rig. */
function servitorOgryn() {
  const k = new Kit('brute_servitor_ogryn'), { n, c, p, D } = at3(k), bz = c[2] - D - 0.09;
  k.mod('body', 15000).torsoBody('skin', false, 0.06).arms('skin', 1, 1.15).legs('cloth').hands('skin').boots('dark', { shaft: 0.14, toe: 'steel', wide: 1.12 });
  k.belt('leather', 'steel', 0.05, 0.018, 0.034).pouch(-1.4, 0, 1.2).keys(1.4);
  k.mod('plate', 10000).chestPlate('plate', { y0: -0.02, y1: 0.24, w: 0.9, gap: 0.012, t: 0.02, back: false, trim: 'steel' });
  for (const s of LR) for (const y of [0.02, 0.2]) k.add('steel', 'chest', k.on(ell(0.013), s * 0.62, c[1] + y, 0.036));
  k.add('dark', 'chest', k.on(box(0.075, 0.055, 0.014, 0.008), 0, c[1] + 0.11, 0.038)); for (let i = -2; i < 3; i++) k.add('glow', 'chest', k.on(box(0.0075, 0.04, 0.012, 0.002), i * 0.09, c[1] + 0.11, 0.046));
  k.pauldron(-1, 'plate', { r: 1.28, rim: 'plate2', rivets: 'steel', lames: 2 }).pauldron(1, 'steel', { r: 1.2, rim: 'plate2', rivets: 'brass' });
  // Rebuilt right arm: plated sleeve over rams
  const a = k.w('upperArmR'), e = k.w('forearmR'); k.add('steel', 'upperArmR', at(cyl(0.085, 0.08, 0.075, 0.01), [a[0], mix(a[1], e[1], 0.6), a[2]]), 0); ram(k, 'upperArmR', [a[0] + 0.1, a[1] - 0.05, 0.03], [e[0] + 0.09, e[1] - 0.0, 0.03], 0.018); ram(k, 'upperArmR', [a[0] + 0.02, a[1] - 0.06, -0.09], [e[0] + 0.02, e[1], -0.075], 0.018);
  gauntlet(k, 1, 'plate', 0.096, 'steel'); k.bracer(-1, 'leather', { rim: 'steel', len: 0.15 }); k.knee(-1, 'plate').knee(1, 'plate').greave(1, 'plate', { trim: 'steel' });
  k.chain('steel', 'pelvis', [[-0.17, p[1] + 0.02, 0.12], [-0.05, p[1] - 0.08, 0.19], [0.1, p[1] + 0.0, 0.18]], 0.016);
  k.mod('headA', 7500, 0.0042); lug(k, 1.7, 1.2);
  k.h('steel', both(shell(ell(0.093, 0.103, 0.109), 0.012), at(box(0.2, 0.1, 0.3, 0), [0, 0.12, 0])), [0, 0.034, -0.014]); for (let i = 0; i < 8; i++) { const q = i * PI / 4; k.h('brass', ell(0.0085), [Math.sin(q) * 0.103, 0.066, -0.014 + Math.cos(q) * 0.117]); }
  k.h('steel', cyl(0.031, 0.034, 0.02, 0.005), [0.038, 0.01, 0.09], PI / 2, 0.25); k.h('glow', ell(0.024, 0.024, 0.011), [0.043, 0.01, 0.11], 0, 0.25);
  k.h('plate', minus(lathe([[0.17, -0.012], [0.2, -0.012], [0.2, 0.012], [0.17, 0.012]]), at(box(0.3, 0.1, 0.12, 0), [0, 0, 0.2])), [0, 0.12, -0.06], PI / 2.4); for (let i = 0; i < 5; i++) { const q = PI / 2 + (i - 2) * 0.55; k.h('glow', ell(0.013), [Math.cos(q) * 0.185, 0.12 + Math.sin(q) * 0.18, -0.02 - Math.sin(q) * 0.05]); }
  hose(k, 'head', [k.P(0.08, 0.06, -0.09), k.P(0.12, -0.05, -0.17), [0.1, c[1] + 0.2, bz + 0.02]], 0.014); hose(k, 'head', [k.P(-0.08, 0.06, -0.09), k.P(-0.12, -0.05, -0.17), [-0.1, c[1] + 0.2, bz + 0.02]], 0.014);
  k.mod('pack', 8000); k.add('plate', 'chest', at(minus(box(0.17, 0.16, 0.085, 0.024), at(box(0.09, 0.06, 0.05, 0.012), [0, -0.05, -0.085])), [0, c[1] + 0.08, bz])); k.add('glow', 'chest', at(box(0.085, 0.055, 0.02, 0.006), [0, c[1] + 0.03, bz - 0.055])); for (let i = -2; i < 3; i++) k.add('dark', 'chest', at(box(0.008, 0.062, 0.01, 0.002), [i * 0.036, c[1] + 0.03, bz - 0.08]));
  for (const s of LR) { stack(k, [s * 0.11, c[1] + 0.2, bz], 0.38, 0.034, -0.12); tank(k, 'brass', [s * 0.21, c[1] + 0.05, bz + 0.01], 0.048, 0.12); hose(k, 'chest', [[s * 0.21, c[1] + 0.17, bz], [s * 0.26, n[1] + 0.03, bz + 0.08], [s * 0.18, c[1] + 0.22, c[2] + D * 0.8]], 0.016); }
  return k;
}

/** Stimm-swollen giant splitting out of its own harness. */
function zerker() {
  const k = new Kit('brute_zerker'), { n, c, p, D } = at3(k), bz = c[2] - D - 0.04;
  k.mod('body', 17000).torsoBody('skin', false, 0.02).arms('skin', 1.08, 1.3).legs('cloth').hands('skin', 1.12).boots('leather', { shaft: 0.12, toe: 'steel', wide: 1.15, cuff: 'dark' });
  for (const s of LR) { const K = side(s), a = k.w(`upperArm${K}` as SculptBone), e = k.w(`forearm${K}` as SculptBone);
    // Veins, elbow spurs and shoulder spurs
    k.add('skin', `upperArm${K}` as SculptBone, tube([[a[0] + s * 0.02, a[1] - 0.05, a[2] + 0.1], [a[0] + s * 0.035, a[1] - 0.12, a[2] + 0.105], [a[0] + s * 0.01, a[1] - 0.18, a[2] + 0.092], [a[0] + s * 0.02, a[1] - 0.24, a[2] + 0.075]], 0.0085, 0.005), 0.012);
    k.add('pale', `forearm${K}` as SculptBone, any(spike([e[0], e[1] - 0.02, e[2] - 0.05], [s * 0.03, -0.02, -0.17], 0.028), spike([e[0] + s * 0.03, e[1] - 0.08, e[2] - 0.045], [s * 0.05, 0.01, -0.11], 0.02)), 0.006);
    k.add('pale', `upperArm${K}` as SculptBone, any(spike([a[0] - s * 0.03, a[1] + 0.05, a[2] - 0.03], [s * 0.05, 0.19, -0.06], 0.036, 0.1), spike([a[0] + s * 0.045, a[1] + 0.03, a[2] - 0.03], [s * 0.11, 0.12, -0.05], 0.03, 0.1)), 0.008); k.add('pale', `clavicle${K}` as SculptBone, any(spike([a[0] - s * 0.11, a[1] + 0.05, a[2] - 0.05], [s * 0.0, 0.14, -0.09], 0.028, 0.1)), 0.008); }
  for (let i = 0; i < 5; i++) k.add('pale', 'chest', spike([0, n[1] - 0.04 - i * 0.075, bz + 0.055 - (i === 0 ? -0.04 : 0)], [0, 0.05, -0.12 + i * 0.012], 0.028 - i * 0.002, 0.15), 0.008);
  k.belt('leather', 'steel', 0.05, 0.02, 0.04).trophy(0.7).trophy(-0.75, -0.05, 1.3);
  k.drape('leather', k.tail, { y0: p[1] + 0.03, y1: p[1] - 0.27, r0: k.L.hipW + 0.02, r1: 0.23, sz: 0.88, folds: 5, amp: 0.012, th: 0.012, from: -0.55, to: 0.55, hem: (a) => 0.04 * Math.sin(a * 9) });
  k.mod('plate', 8000);
  for (const s of LR) { k.strap('leather', s, 0.014, 0.028); k.bracer(s, 'plate', { rim: 'steel', len: 0.14, flare: 0.012 }).knee(s, 'plate'); }
  k.add('steel', 'chest', k.on(any(at(cyl(0.055, 0.055, 0.012), [0, 0, 0], PI / 2), at(tor(0.055, 0.01), [0, 0, 0.004], PI / 2)), 0, c[1] + 0.05, 0.036)); k.skull('chest', [0, c[1] + 0.055, c[2] + D + 0.055], 1.2);
  k.pauldron(1, 'plate', { r: 1.0, rim: 'steel', rivets: 'steel', cut: 0.1 }); k.greave(-1, 'plate', { trim: 'steel' });
  k.mod('headA', 7500, 0.0042); lug(k, 1.9, 0); k.h('steel', both(shell(ell(0.092, 0.075, 0.088), 0.014), at(box(0.09, 0.05, 0.1, 0.012), [0, -0.012, 0.08])), [0, -0.05, 0.03]); for (let i = -2; i < 3; i++) k.h('dark', box(0.006, 0.026, 0.012, 0.002), [i * 0.021, -0.058, 0.128 - Math.abs(i) * 0.006]);
  for (let i = 0; i < 7; i++) k.lock('hair', [[0, 0.12 - i * 0.004, 0.05 - i * 0.025], [0, 0.18 - i * 0.008, 0.03 - i * 0.032], [0, 0.23 - i * 0.02, -0.02 - i * 0.042]], 0.026, 0.006);
  for (const s of LR) hose(k, 'head', [k.P(s * 0.06, -0.06, 0.1), k.P(s * 0.13, -0.09, 0.03), [s * 0.12, c[1] + 0.2, bz + 0.01]], 0.013);
  k.mod('pack', 6500); for (const s of LR) { tank(k, 'glow', [s * 0.13, c[1] + 0.12, bz - 0.035], 0.05, 0.115); k.add('brass', 'chest', at(cyl(0.03, 0.04, 0.02), [s * 0.13, c[1] + 0.25, bz - 0.035])); k.add('brass', 'chest', at(cyl(0.045, 0.035, 0.018), [s * 0.13, c[1] - 0.0, bz - 0.035])); k.add('dark', 'chest', at(box(0.02, 0.1, 0.02, 0.005), [s * 0.065, c[1] + 0.12, bz - 0.015])); }
  return k;
}

/** Sealed white exo-suit with four extra tool arms unfolding from the back. */
function arachniRig() {
  const k = new Kit('brute_arachni_rig'), { n, c, p, W, D } = at3(k), bz = c[2] - D - 0.07;
  k.mod('body', 13000).torsoBody('cloth').arms('cloth').legs('cloth').hands('dark', 1.05).boots('plate', { shaft: 0.16, sole: 'plate2', wide: 1.12 }); k.belt('plate', 'glow', 0.045, 0.02, 0.03).pouch(-1.2, 0, 1.1, 'plate').pouch(1.2, 0, 1.1, 'plate');
  k.mod('plate', 11000);
  const hull = grow(k.torso, 0.014), cu = both(shell(hull, 0.022), at(ell(W * 1.18, 0.2, 0.36), [0, c[1] + 0.12, c[2]])); k.add('plate', 'chest', minus(cu, at(box(0.055, 0.05, 0.2, 0.012), [0, c[1] + 0.09, c[2] + 0.3])), 0); k.add('plate2', 'chest', both(shell(hull, 0.028), minus(at(box(0.068, 0.062, 0.2, 0.014), [0, c[1] + 0.09, c[2] + 0.3]), at(box(0.055, 0.05, 0.3, 0.012), [0, c[1] + 0.09, c[2] + 0.3]))), 0); for (let i = -1; i < 2; i++) k.add('glow', 'chest', k.on(box(0.011, 0.034, 0.01, 0.003), i * 0.15, c[1] + 0.09, 0.018));
  for (const s of LR) { k.add('plate2', 'chest', both(shell(hull, 0.028), at(box(0.009, 0.16, 0.3, 0.002), [s * W * 0.62, c[1] + 0.12, c[2] + 0.2], 0, 0, s * -0.12)), 0); k.pauldron(s, 'plate', { r: 1.18, rim: 'plate2', lames: 2, tilt: 0.3 }).greave(s, 'plate', { full: true, knee: 'plate', trim: 'plate2' }); gauntlet(k, s, 'plate', 0.084, 'plate2'); const T = `thigh${side(s)}` as SculptBone, t = k.w(T); k.plate('plate', T, k.legForm(s), at(ell(0.1, 0.13, 0.13), [t[0] + s * 0.03, t[1] - 0.12, 0.045]), 0.008, 0.016); }
  for (let i = 0; i < 3; i++) k.plate('plate', 'spine', k.torso, at(box(0.11, 0.018, 0.3, 0.008), [0, p[1] + 0.105 + i * 0.044, 0.3]), 0.006, 0.014);
  k.mod('headA', 6000, 0.0042); k.h('plate', blend(0.03, ell(0.112, 0.118, 0.124), at(ell(0.07, 0.05, 0.05), [0, -0.09, 0.04])), [0, 0.02, -0.004]); const f = ell(0.112, 0.118, 0.124); k.h('dark', both(shell(f, 0.007), at(ell(0.088, 0.062, 0.2), [0, 0.02, 0.1])), [0, 0.02, -0.004]);
  for (const [x, y, r] of [[0.036, 0.0, 0.021], [0.062, 0.034, 0.013], [0.026, 0.045, 0.014], [0.064, -0.012, 0.011]] as const) for (const s of LR) k.h('glow', ell(r, r, 0.011), [s * x, 0.032 + y, 0.12 - x * 0.45], 0, s * x * 7);
  for (const s of LR) { k.h('plate2', cyl(0.026, 0.03, 0.014, 0.004), [s * 0.112, 0.01, 0], 0, 0, PI / 2); k.h('steel', cyl(0.018, 0.022, 0.016), [s * 0.04, -0.085, 0.1], 1.3, 0, s * -0.4); }
  k.add('plate2', 'neck', at(tor(0.095, 0.03), [0, n[1] + 0.015, n[2]], 0.12));
  k.mod('pack', 11000); k.add('plate', 'chest', at(box(0.15, 0.17, 0.075, 0.03), [0, c[1] + 0.12, bz])); k.add('glow', 'chest', at(cyl(0.05, 0.05, 0.016, 0.006), [0, c[1] + 0.14, bz - 0.075], PI / 2)); k.add('plate2', 'chest', at(tor(0.06, 0.012), [0, c[1] + 0.14, bz - 0.076], PI / 2));
  for (const s of LR) for (const up of [0, 1]) {
    const o: V3 = [s * 0.13, c[1] + (up ? 0.24 : 0.02), bz - 0.02], e: V3 = up ? [s * 0.44, c[1] + 0.52, bz - 0.13] : [s * 0.47, c[1] + 0.12, bz - 0.17], w: V3 = up ? [s * 0.56, c[1] + 0.5, 0.2] : [s * 0.6, c[1] - 0.14, 0.12];
    k.add('steel', 'chest', any(at(ell(0.046), o), at(ell(0.042), e), at(ell(0.034), w)), 0); k.add('plate', 'chest', any(cap(o, e, 0.03, 0.026)), 0); k.add('dark', 'chest', cap(e, w, 0.021, 0.018), 0); k.add('plate2', 'chest', any(at(tor(0.034, 0.008), o, 0, 0, s * -0.9), at(cyl(0.02, 0.02, 0.047), e, PI / 2)), 0);
    hose(k, 'chest', [o, [mix(o[0], e[0], 0.5), mix(o[1], e[1], 0.5) - 0.05, bz - 0.12], e], 0.008);
    if (up) { k.add('plate', 'chest', cap([w[0], w[1], w[2] - 0.01], [w[0], w[1] - 0.01, w[2] + 0.09], 0.032, 0.024), 0); k.add('glow', 'chest', at(ell(0.017), [w[0], w[1] - 0.012, w[2] + 0.115])); }
    else for (const q of [-1, 0, 1]) k.add('steel', 'chest', tube([[w[0], w[1], w[2]], [w[0] + q * 0.05, w[1] - 0.03, w[2] + 0.07], [w[0] + q * 0.012, w[1] - 0.05, w[2] + 0.14]], 0.012, 0.004), 0);
  }
  return k;
}

/** Sewer giant in sacking and scrap, with a small gunner riding in a basket on its back. */
function stigShambler() {
  const k = new Kit('brute_stig_shambler'), { n, c, p, D } = at3(k), bz = c[2] - D - 0.13, rag = (a: number) => 0.045 * Math.abs(Math.sin(a * 5)) + 0.02 * Math.sin(a * 13);
  k.mod('body', 15000).torsoBody('skin', false, 0.08).arms('skin', 1.05, 1.1).legs('cloth').hands('skin', 1.08).boots('leather', { shaft: 0.1, wide: 1.15, straps: 'cloth2' });
  k.belt('leather', 'brass', 0.05, 0.02, 0.026).trophy(0.75).keys(1.5).pouch(-1.3, 0, 1.2);
  k.drape('cloth', k.tail, { y0: p[1] + 0.05, y1: 0.24, r0: k.L.hipW + 0.012, r1: 0.31, sz: 0.88, folds: 8, amp: 0.02, th: 0.01, from: 0.35, to: PI * 2 - 0.2, hem: rag }); k.drape('cloth2', k.tail, { y0: p[1] + 0.055, y1: 0.36, r0: k.L.hipW + 0.036, r1: 0.32, sz: 0.88, folds: 6, amp: 0.014, th: 0.01, from: -1.3, to: 0.5, hem: rag });
  for (const s of LR) { const h = k.w(`hand${side(s)}` as SculptBone); for (let i = 0; i < 5; i++) k.add('cloth2', k.arm(s), at(tor(0.04 * k.L.build.arm, 0.011), [h[0], h[1] + 0.05 + i * 0.02, h[2]], 0.2 * (i % 2 ? 1 : -1))); }
  k.mod('plate', 9000); k.chestPlate('plate', { y0: -0.06, y1: 0.16, w: 0.7, gap: 0.012, t: 0.016, back: false }); k.add('steel', 'chest', k.on(box(0.07, 0.055, 0.008, 0.004), 0.5, c[1] + 0.02, 0.036, 0.25)); for (const [a, y] of [[0.36, 0.06], [0.64, 0.06], [0.36, -0.02], [0.64, -0.02]]) k.add('brass', 'chest', k.on(ell(0.009), a, c[1] + y, 0.046));
  k.pauldron(-1, 'plate', { r: 1.2, rivets: 'brass', cut: -0.1 }).pauldron(1, 'steel', { r: 1.12, rivets: 'brass' }).knee(1, 'steel').knee(-1, 'plate'); for (const s of LR) k.strap('leather', s, 0.014, 0.024);
  k.mod('headA', 7000, 0.0042); k.h('cloth2', blend(0.03, ell(0.115, 0.125, 0.125), at(ell(0.08, 0.06, 0.07), [0, -0.09, 0.02])), [0, 0.015, 0]); k.h('leather', tor(0.085, 0.013), [0, -0.105, 0.01], 0.1); for (const [x, y, r] of [[-0.042, 0.03, 0.026], [0.045, 0.022, 0.02]] as const) { k.h('dark', ell(r, r, 0.014), [x, y, 0.116], 0, x * 4); k.h('glow', ell(0.0085), [x, y, 0.127]); } for (let i = 0; i < 6; i++) k.h('leather', cap([-0.05 + i * 0.02, -0.052, 0.116 - Math.abs(i - 2.5) * 0.006], [-0.046 + i * 0.02, -0.024, 0.122 - Math.abs(i - 2.5) * 0.006], 0.004)); k.h('leather', cap([-0.056, -0.04, 0.112], [0.056, -0.036, 0.112], 0.004)); k.h('plate2', box(0.026, 0.03, 0.006, 0.002), [0.05, 0.085, 0.092], -0.6, 0.4, 0.2);
  // Basket, gunner and twin gun on a swivel
  k.mod('pack', 14000, 0.005); const by = c[1] + 0.2; k.add('leather', 'chest', at(minus(lathe([[0, -0.17], [0.12, -0.17], [0.155, 0.12], [0, 0.12]]), lathe([[0, -0.14], [0.1, -0.14], [0.14, 0.2], [0, 0.2]])), [0, by, bz])); for (let i = 0; i < 6; i++) k.add('leather', 'chest', at(tor(0.124 + i * 0.006, 0.009), [0, by - 0.15 + i * 0.052, bz])); k.add('leather', 'chest', at(tor(0.156, 0.015), [0, by + 0.125, bz]));
  k.add('cloth', 'chest', blend(0.04, at(ell(0.08, 0.11, 0.075), [0, by + 0.17, bz]), at(ell(0.105, 0.045, 0.06), [0, by + 0.24, bz]))); const g: V3 = [0, by + 0.36, bz + 0.02]; k.add('cloth2', 'chest', at(minus(blend(0.03, ell(0.082, 0.09, 0.085), at(ell(0.035, 0.05, 0.05), [0, 0.07, -0.04], -0.5)), at(ell(0.05, 0.058, 0.07), [0, -0.008, 0.075])), g)); k.add('pale', 'chest', at(minus(ell(0.052, 0.062, 0.05), ...LR.map((s) => at(ell(0.013, 0.012, 0.03), [s * 0.02, 0.008, 0.045])), at(box(0.024, 0.005, 0.03, 0.001), [0, -0.03, 0.045])), [g[0], g[1] - 0.008, g[2] + 0.032]));
  for (const s of LR) { k.add('cloth', 'chest', tube([[s * 0.1, by + 0.24, bz], [s * 0.14, by + 0.18, bz + 0.08], [s * 0.05, by + 0.2, bz + 0.18]], 0.027, 0.02), 0.01); k.add('skin', 'chest', at(ell(0.024), [s * 0.05, by + 0.2, bz + 0.19])); }
  k.add('steel', 'chest', at(box(0.055, 0.045, 0.085, 0.012), [0, by + 0.21, bz + 0.27])); for (const s of LR) { const x = s * 0.03; k.add('steel', 'chest', cap([x, by + 0.215, bz + 0.32], [x, by + 0.215, bz + 0.62], 0.018)); k.add('dark', 'chest', at(cyl(0.027, 0.027, 0.04), [x, by + 0.215, bz + 0.6], PI / 2)); for (let i = 0; i < 5; i++) k.add('dark', 'chest', at(tor(0.022, 0.006), [x, by + 0.215, bz + 0.38 + i * 0.032], PI / 2)); } k.add('brass', 'chest', at(cyl(0.05, 0.05, 0.028), [0.085, by + 0.2, bz + 0.27], 0, 0, PI / 2)); k.add('dark', 'chest', cap([0, by + 0.17, bz + 0.27], [0, by + 0.08, bz + 0.15], 0.018));
  k.add('steel', 'chest', cap([-0.13, by + 0.1, bz], [-0.15, by + 0.62, bz - 0.02], 0.01)); k.add('brass', 'chest', at(lathe([[0, 0], [0.034, 0], [0.034, 0.06], [0.01, 0.085], [0, 0.085]]), [-0.12, by + 0.5, bz + 0.03])); k.add('glow', 'chest', at(ell(0.025, 0.028, 0.025), [-0.12, by + 0.53, bz + 0.03])); k.add('steel', 'chest', cap([-0.149, by + 0.61, bz - 0.02], [-0.12, by + 0.585, bz + 0.03], 0.006));
  return k;
}

/** Riot automaton: a precinct turret on legs. */
function sanctioner() {
  const k = new Kit('brute_sanctioner'), { n, c, p, W, D } = at3(k), hy = c[1] + 0.13;
  machineBody(k); k.mod('plate', 13000);
  const hull = blend(0.03, at(box(W * 1.1, 0.19, D * 1.42, 0.09), [0, hy, c[2] + 0.01]), at(box(W * 0.75, 0.08, D * 1.25, 0.05), [0, hy - 0.2, c[2] + 0.01])); k.add('plate', 'chest', hull, 0);
  const z = c[2] + D * 1.42 + 0.01; for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2 === 0) k.add('plate2', 'chest', at(box(0.021, 0.018, 0.006, 0.002), [(i - 3.5) * 0.043, hy - 0.02 + j * 0.037, z]), 0);
  k.add('steel', 'chest', at(box(0.15, 0.013, 0.01, 0.003), [0, hy - 0.065, z])); k.add('brass', 'chest', at(any(cyl(0.034, 0.034, 0.008, 0.003), at(box(0.021, 0.01, 0.021, 0.003), [0, 0.002, 0], 0, PI / 4)), [0.1, hy + 0.085, z - 0.012], PI / 2 - 0.25)); for (let i = 0; i < 4; i++) k.add('dark', 'chest', at(box(0.09, 0.006, 0.012, 0.002), [0, hy - 0.125 - i * 0.022, c[2] + D * 1.28]));
  k.belt('dark', 'steel', 0.03, 0.024, 0.036); k.add('plate', 'pelvis', both(shell(grow(k.torso, 0.02), 0.022), at(box(0.1, 0.1, 0.4, 0.02), [0, p[1] - 0.06, 0.25])), 0);
  for (const s of LR) {
    const K = side(s), a = k.w(`upperArm${K}` as SculptBone), cl = `clavicle${K}` as SculptBone, C: V3 = [a[0] + s * 0.05, a[1] + 0.035, a[2]];
    k.add('plate', cl, at(blend(0.01, minus(both(shell(ell(0.17, 0.17, 0.18), 0.028), at(box(0.2, 0.12, 0.15, 0.03), [s * 0.08, 0.06, 0])), box(0.05, 0.3, 0.3))), C), 0); k.add('plate2', cl, at(both(shell(ell(0.17, 0.17, 0.18), 0.034), at(box(0.2, 0.011, 0.16, 0.002), [s * 0.1, -0.015, 0])), C), 0);
    // Riot launchers ride on the shoulders
    const g: V3 = [s * (W * 0.78), hy + 0.25, c[2] - 0.02]; k.add('plate', 'chest', at(box(0.075, 0.07, 0.12, 0.018), g)); for (const x of [-0.032, 0.032]) for (const y of [-0.028, 0.028]) { k.add('steel', 'chest', at(minus(cyl(0.028, 0.028, 0.05), at(cyl(0.019, 0.019, 0.05), [0, 0.03, 0])), [g[0] + x, g[1] + y, g[2] + 0.14], PI / 2)); k.add('dark', 'chest', at(cyl(0.021, 0.021, 0.03), [g[0] + x, g[1] + y, g[2] + 0.13], PI / 2)); } k.add('plate2', 'chest', at(box(0.078, 0.008, 0.09, 0.002), [g[0], g[1] + 0.045, g[2]]));
    gauntlet(k, s, 'plate', 0.096, 'steel'); k.greave(s, 'plate', { full: true, knee: 'plate', trim: 'steel' }); hoof(k, s, 'plate', 'dark'); const T = `thigh${K}` as SculptBone, t = k.w(T); k.plate('plate', T, k.legForm(s), at(box(0.09, 0.09, 0.2, 0.02), [t[0] + s * 0.04, t[1] - 0.13, 0.1]), 0.01, 0.02);
  }
  k.mod('headA', 5500, 0.0044); k.h('plate', both(ell(0.15, 0.13, 0.15), at(box(0.3, 0.12, 0.3, 0), [0, 0.09, 0])), [0, -0.05, 0.02]); k.h('dark', ell(0.13, 0.05, 0.13), [0, -0.03, 0.025]); k.h('glow', both(shell(ell(0.15, 0.13, 0.15), 0.008), at(box(0.1, 0.015, 0.2, 0.005), [0, 0.015, 0.1])), [0, -0.05, 0.02]); k.h('plate2', both(shell(ell(0.15, 0.13, 0.15), 0.008), at(box(0.018, 0.12, 0.3, 0.002), [0, 0.15, 0])), [0, -0.05, 0.02]);
  for (const s of LR) k.h('glow', cyl(0.03, 0.026, 0.02, 0.01), [s * 0.055, 0.082, -0.05]); k.h('dark', box(0.1, 0.014, 0.04, 0.004), [0, 0.062, -0.05]); k.h('steel', any(cyl(0.004, 0.003, 0.12), at(ell(0.008), [0, 0.12, 0])), [0.13, 0.14, -0.06]);
  k.mod('pack', 5500); const bz = c[2] - D * 1.45; k.add('plate', 'chest', at(box(0.16, 0.13, 0.055, 0.02), [0, hy, bz])); for (let i = 0; i < 5; i++) k.add('dark', 'chest', at(box(0.12, 0.008, 0.012, 0.002), [0, hy - 0.08 + i * 0.034, bz - 0.055])); for (const s of LR) { tank(k, 'dark', [s * 0.12, hy + 0.0, bz - 0.07], 0.036, 0.1); hose(k, 'chest', [[s * 0.12, hy + 0.1, bz - 0.07], [s * 0.2, hy + 0.24, bz], [s * W * 0.78, hy + 0.24, c[2] - 0.13]], 0.013); }
  return k;
}

/** Mining frame with its pilot looking out through a lamp-lit cage. */
function exoDriller() {
  const k = new Kit('brute_exo_driller'), { c, p, W, D } = at3(k), hy = c[1] + 0.1;
  machineBody(k, 'dark'); k.mod('plate', 13000);
  const hull = blend(0.04, at(ell(W * 1.18, 0.25, D * 1.6), [0, hy, c[2]]), at(ell(W, 0.15, D * 1.5), [0, hy - 0.13, c[2] + 0.03])), port: V3 = [0, hy + 0.13, c[2] + D * 1.1];
  k.add('plate', 'chest', minus(hull, at(ell(0.15, 0.16, 0.24), [port[0], port[1] + 0.02, port[2] + 0.06]), at(box(0.13, 0.2, 0.16, 0.03), [0, hy + 0.26, c[2] + 0.04])), 0);
  k.add('brass', 'chest', both(shell(hull, 0.014), at(box(0.6, 0.013, 0.6, 0.002), [0, hy - 0.09, 0])), 0); for (let i = 0; i < 13; i++) { const a = (i - 6) * 0.42; k.add('brass', 'chest', at(ell(0.011), [Math.sin(a) * W * 1.17, hy - 0.05, c[2] + Math.cos(a) * D * 1.59]), 0); }
  k.add('brass', 'chest', at(any(cyl(0.045, 0.045, 0.014, 0.004), at(cyl(0.036, 0.036, 0.004), [0, 0.016, 0])), [0.13, hy - 0.13, c[2] + D * 1.52], PI / 2)); k.add('pale', 'chest', at(cyl(0.034, 0.034, 0.004), [0.13, hy - 0.13, c[2] + D * 1.52 + 0.019], PI / 2)); k.belt('leather', 'brass', 0.03, 0.026, 0.036).pouch(-1.2, 0, 1.3).pouch(1.2, 0, 1.3);
  k.drape('cloth2', k.tail, { y0: p[1] + 0.03, y1: 0.22, r0: k.L.hipW + 0.03, r1: 0.3, sz: 0.9, folds: 4, amp: 0.012, th: 0.011, from: -0.5, to: 0.5 });
  for (const s of LR) { k.pauldron(s, 'plate', { r: 1.2, rim: 'brass', rivets: 'brass', lames: 1 }).greave(s, 'plate', { full: true, knee: 'plate', trim: 'brass' }); gauntlet(k, s, 'plate', 0.094, 'brass'); hoof(k, s, 'plate', 'steel'); }
  // Drill mounted along the outside of the left forearm
  const e = k.w('forearmL'), h = k.w('handL'), dx = h[0] - 0.135; k.add('plate2', 'forearmL', at(cyl(0.056, 0.05, 0.07, 0.01), [dx, e[1] - 0.05, h[2]]), 0); k.add('steel', 'forearmL', at(lathe([[0, 0], [0.056, 0], [0.05, -0.05], [0, -0.3]]), [dx, e[1] - 0.12, h[2]]), 0); for (let i = 0; i < 26; i++) { const u = i / 26, r = 0.05 * (1 - u) + 0.005; k.add('steel', 'forearmL', at(ell(0.012 - u * 0.006), [dx + Math.cos(i * 1.05) * r, e[1] - 0.15 - u * 0.25, h[2] + Math.sin(i * 1.05) * r]), 0.004); }
  // The pilot and the cage
  k.mod('headA', 11000, 0.0042); k.face({ jaw: 1.1, brow: 1.35, mouth: 0 }).brows('hair', 1.7); for (let q = 0; q < 9; q++) { const u = (q - 4) / 4; k.lock('hair', [[u * 0.075, -0.045 + Math.abs(u) * 0.04, 0.078 - Math.abs(u) * 0.035], [u * 0.09, -0.11, 0.112 - Math.abs(u) * 0.04], [u * 0.05, -0.2 + Math.abs(u) * 0.05, 0.12]], 0.025, 0.008); }
  k.h('plate2', minus(ell(0.112, 0.105, 0.124), at(box(0.3, 0.2, 0.3, 0), [0, -0.18, 0])), [0, 0.05, -0.012]); k.h('plate2', lathe([[0.1, 0], [0.14, -0.006], [0.14, 0.006], [0.1, 0.012]], 1.1), [0, 0.07, -0.005]); k.h('brass', cyl(0.034, 0.03, 0.025), [0, 0.12, 0.1], PI / 2 - 0.2); k.h('glow', ell(0.027, 0.027, 0.012), [0, 0.125, 0.127]);
  for (let i = -2; i < 3; i++) k.h('steel', tube([[i * 0.06, -0.15, 0.17 - Math.abs(i) * 0.02], [i * 0.066, 0.02, 0.21 - Math.abs(i) * 0.024], [i * 0.06, 0.19, 0.12 - Math.abs(i) * 0.012], [i * 0.05, 0.23, -0.02]], 0.0095), [0, 0, 0]); for (const [y, z, w] of [[-0.06, 0.2, 0.15], [0.08, 0.2, 0.15], [0.23, -0.02, 0.13]]) k.h('steel', tube([[-w, y, z - 0.09], [0, y, z], [w, y, z - 0.09]], 0.0095), [0, 0, 0]);
  k.mod('pack', 7500); const bz = c[2] - D * 1.6; tank(k, 'plate2', [0, hy + 0.05, bz - 0.03], 0.1, 0.17, PI / 2); for (const s of LR) { k.add('brass', 'chest', at(cyl(0.03, 0.03, 0.02), [s * 0.185, hy + 0.05, bz - 0.03], 0, 0, PI / 2)); stack(k, [s * 0.17, hy + 0.14, bz + 0.02], 0.32, 0.03, -0.1); hose(k, 'chest', [[s * 0.18, hy + 0.05, bz - 0.03], [s * 0.3, hy - 0.05, bz + 0.05], [s * 0.26, hy - 0.12, c[2] + 0.04]], 0.017); } k.add('dark', 'chest', at(box(0.13, 0.06, 0.05, 0.012), [0, hy - 0.13, bz + 0.0]));
  return k;
}

/** Freight servitor: a dock hand bolted into a loader frame on tracked feet. */
function lugger() {
  const k = new Kit('brute_orlock_lugger'), { n, c, p, W, D } = at3(k), bz = c[2] - D - 0.09;
  k.mod('body', 14000).torsoBody('cloth2', false, 0.05).arms('skin', 1, 1.1).legs('cloth').hands('leather', 1.08).boots('dark', { shaft: 0.1, toe: 'steel', wide: 1.15 }); k.belt('leather', 'steel', 0.05, 0.02, 0.036).pouch(-1.3, 0, 1.2).pouch(1.3, 0, 1.2).keys(0.8);
  k.mod('plate', 14000);
  const vest = both(shell(grow(k.torso, 0.008), 0.022), at(box(W * 1.08, 0.2, 0.4, 0.03), [0, c[1] + 0.1, c[2]])); k.add('leather', k.body, minus(vest, at(box(0.04, 0.3, 0.2, 0), [0, c[1] + 0.1, c[2] + 0.2])));
  // Loader frame: roll bars, chest bar and hazard blocks
  for (const s of LR) { k.add('plate', 'chest', tube([[s * W * 0.95, c[1] - 0.1, c[2] + D + 0.03], [s * W * 1.0, c[1] + 0.16, c[2] + D + 0.05], [s * W * 0.92, n[1] + 0.12, c[2] + 0.04], [s * W * 0.85, c[1] + 0.2, bz], [s * W * 0.85, c[1] - 0.12, bz]], 0.024), 0); k.add('dark', 'chest', any(...[[c[1] - 0.02, c[2] + D + 0.038], [c[1] + 0.14, c[2] + D + 0.05]].map(([y, z]) => at(cyl(0.031, 0.031, 0.022), [s * W * 0.99, y, z]))), 0); }
  k.add('plate', 'chest', cap([-W, c[1] - 0.08, c[2] + D + 0.035], [W, c[1] - 0.08, c[2] + D + 0.035], 0.022)); for (let i = -2; i < 3; i++) k.add('dark', 'chest', at(cyl(0.0235, 0.0235, 0.014, 0.002), [i * 0.09, c[1] - 0.08, c[2] + D + 0.035], 0, 0, PI / 2 + 0.4)); k.add('plate', 'chest', cap([-W * 0.92, n[1] + 0.12, c[2] + 0.04], [-W * 0.4, n[1] + 0.25, c[2] - 0.05], 0.022)); k.add('plate', 'chest', cap([W * 0.92, n[1] + 0.12, c[2] + 0.04], [W * 0.4, n[1] + 0.25, c[2] - 0.05], 0.022)); k.add('plate', 'chest', cap([-W * 0.4, n[1] + 0.25, c[2] - 0.05], [W * 0.4, n[1] + 0.25, c[2] - 0.05], 0.022)); for (const s of LR) k.add('glow', 'chest', at(ell(0.03, 0.026, 0.016), [s * W * 0.4, n[1] + 0.255, c[2] - 0.022]));
  for (const s of LR) { const K = side(s), f = k.w(`foot${K}` as SculptBone), F = `foot${K}` as SculptBone, x = f[0] + s * 0.03; k.pauldron(s, 'dark', { r: 1.18, rim: 'plate', rivets: 'steel', tilt: 0.3 }); gauntlet(k, s, 'plate', 0.092, 'dark'); k.greave(s, 'plate', { trim: 'dark', knee: 'plate' });
    // Track units either side of each boot
    for (const q of [-1, 1]) { const X = x + q * 0.072; k.add('dark', F, at(any(at(box(0.026, 0.04, 0.09, 0.012), [0, 0, 0]), at(cyl(0.04, 0.04, 0.026), [0, 0, 0.09], 0, 0, PI / 2), at(cyl(0.04, 0.04, 0.026), [0, 0, -0.09], 0, 0, PI / 2)), [X, 0.045, 0.03]), 0); for (let i = 0; i < 6; i++) k.add('steel', F, at(box(0.03, 0.006, 0.01, 0.002), [X, 0.087, -0.05 + i * 0.033]), 0); for (const z of [-0.06, 0.03, 0.12]) k.add('steel', F, at(cyl(0.022, 0.022, 0.029), [X, 0.045, z], 0, 0, PI / 2), 0); }
    const kn = k.w(`thigh${K}` as SculptBone), q = k.w(`shin${K}` as SculptBone); ram(k, `thigh${K}` as SculptBone, [kn[0] + s * 0.11, kn[1] - 0.02, 0], [q[0] + s * 0.1, q[1] + 0.02, 0], 0.019); }
  k.mod('headA', 7500, 0.0042); lug(k, 1.4, 1.15); k.scalp('hair', 0.006, 0.05); k.add('plate2', 'neck', at(tor(0.125, 0.032), [0, n[1] + 0.01, n[2] + 0.02], 0.3)); k.add('plate2', 'chest', blend(0.01, at(ell(0.034, 0.028, 0.026), [0.05, n[1] - 0.04, c[2] + D * 0.92]), at(ell(0.03, 0.07, 0.013), [0.075, n[1] - 0.11, c[2] + D + 0.025], 0, 0, 0.3), at(ell(0.024, 0.06, 0.012), [0.035, n[1] - 0.105, c[2] + D + 0.03], 0, 0, -0.15))); for (let i = -3; i < 4; i++) k.lock('hair', [[i * 0.014, -0.04, 0.108 - Math.abs(i) * 0.004], [i * 0.021, -0.062, 0.112 - Math.abs(i) * 0.006], [i * 0.026, -0.1 + Math.abs(i) * 0.006, 0.09]], 0.012, 0.005); k.h('steel', cyl(0.03, 0.033, 0.018, 0.005), [-0.038, 0.01, 0.09], PI / 2, -0.25); k.h('glow', ell(0.023, 0.023, 0.01), [-0.042, 0.01, 0.108], 0, -0.25); k.h('steel', both(shell(ell(0.093, 0.102, 0.108), 0.011), at(box(0.06, 0.2, 0.2, 0.01), [-0.085, 0.07, -0.02])), [0, 0.034, -0.014]);
  k.mod('pack', 9000); for (const s of LR) { const o: V3 = [s * 0.13, c[1] + 0.16, bz - 0.05]; k.add('plate', 'chest', at(minus(box(0.105, 0.15, 0.09, 0.012), at(box(0.09, 0.1, 0.075, 0.006), [0, 0.12, 0])), o)); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) k.add('brass', 'chest', at(cap([0, 0, 0], [0, 0.05, 0], 0.016, 0.01), [o[0] - 0.057 + i * 0.038, o[1] + 0.1, o[2] - 0.045 + j * 0.044])); for (const y of [-0.08, 0.05]) k.add('dark', 'chest', at(box(0.108, 0.011, 0.093, 0.002), [o[0], o[1] + y, o[2]])); k.add('dark', 'chest', at(box(0.045, 0.03, 0.004, 0.002), [o[0], o[1] - 0.015, o[2] - 0.092])); }
  k.add('brass', 'chest', tube([[0.235, c[1] + 0.2, bz - 0.02], [0.36, c[1] + 0.1, bz + 0.1], [0.34, c[1] - 0.06, c[2] + 0.08]], 0.02, 0.018, 30, (t) => 1 + 0.25 * Math.sin(t * 140))); stack(k, [0, c[1] + 0.24, bz - 0.0], 0.34, 0.034);
  return k;
}

/** The largest butcher: horned oven mask, layered aprons and a rail of hooks. */
function harvester() {
  const k = new Kit('brute_corpse_harvester'), { n, c, p, W, D } = at3(k), bz = c[2] - D - 0.05;
  k.mod('body', 16000).torsoBody('skin', false, 0.1).arms('skin', 1.06, 1.15).legs('cloth').hands('leather', 1.1).boots('dark', { shaft: 0.16, wide: 1.15, cuff: 'leather', toe: 'steel' }); k.belt('leather', 'steel', 0.05, 0.02, 0.04).trophy(1.35, -0.05, 1.4).trophy(-1.35, -0.05, 1.4).trophy(2.6, -0.05, 1.3).trophy(-2.6, -0.05, 1.3);
  k.add('cloth2', k.body, k.creased(both(shell(grow(k.torso, 0.008), 0.014), at(box(0.17, 0.24, 0.3, 0.02), [0, c[1] - 0.02, c[2] + 0.3])), [c[1] - 0.1], 0.004)); k.drape('cloth2', k.tail, { y0: p[1] + 0.09, y1: 0.2, r0: k.L.hipW + 0.026, r1: 0.33, sz: 0.95, folds: 7, amp: 0.02, th: 0.012, from: -1.15, to: 1.15, hem: (a) => 0.035 * Math.sin(a * 7) }); k.drape('leather', k.tail, { y0: p[1] + 0.06, y1: 0.44, r0: k.L.hipW + 0.045, r1: 0.31, sz: 0.95, folds: 4, amp: 0.012, th: 0.012, from: -0.7, to: 0.75, hem: (a) => 0.03 * Math.sin(a * 11) });
  k.mod('plate', 11000); k.pauldron(-1, 'plate', { r: 1.3, rim: 'steel', rivets: 'steel', lames: 2 }).pauldron(1, 'plate', { r: 1.22, rim: 'steel', rivets: 'steel', lames: 1 }); for (const s of LR) { const a = k.w(`upperArm${side(s)}` as SculptBone); k.add('pale', `clavicle${side(s)}` as SculptBone, any(...[-1, 0, 1].map((i) => spike([a[0] + s * 0.03, a[1] + 0.13, a[2] + i * 0.07], [s * 0.07, 0.15 - Math.abs(i) * 0.04, i * 0.03], 0.026, 0.05))), 0); k.knee(s, 'plate').greave(s, 'plate', { trim: 'steel' }).bracer(s, 'plate', { rim: 'steel', len: 0.16, flare: 0.016 }); k.strap('leather', s, 0.014, 0.026); }
  k.chain('steel', 'chest', [[-W * 0.9, c[1] + 0.2, c[2] + 0.1], [-0.1, c[1] + 0.05, c[2] + D + 0.055], [0.1, c[1] + 0.06, c[2] + D + 0.055], [W * 0.9, c[1] + 0.22, c[2] + 0.1]], 0.02); k.skull('chest', [0, c[1] + 0.02, c[2] + D + 0.075], 1.7);
  k.mod('headA', 8000, 0.0042);
  // Menacing horned iron skull-cage butcher helm
  k.h('leather', ell(0.104, 0.118, 0.116), [0, 0.02, -0.01]);
  const helmDome = minus(blend(0.015, ell(0.106, 0.116, 0.118), at(box(0.088, 0.046, 0.068, 0.014), [0, 0.034, 0.068])), at(box(0.24, 0.12, 0.22, 0), [0, -0.088, 0.055]), ...LR.map((s) => at(box(0.028, 0.012, 0.09, 0.003), [s * 0.042, 0.026, 0.092], 0, 0, s * 0.28)));
  k.h('plate2', helmDome, [0, 0.022, 0.0]);
  k.h('glow', box(0.068, 0.024, 0.018, 0.006), [0, 0.024, 0.094]);
  // Heavy iron skull jaw-cage & cheek flanges
  k.h('dark', ell(0.068, 0.065, 0.062), [0, -0.052, 0.046]);
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.028, z = 0.112 - Math.abs(i) * 0.011;
    k.h('steel', cap([x, -0.002, z], [x * 0.88, -0.108, z - 0.012], 0.0085), [0, 0, 0]);
  }
  k.h('plate2', box(0.064, 0.014, 0.026, 0.004), [0, -0.098, 0.096]);
  for (const s of LR) {
    k.h('plate', box(0.022, 0.065, 0.038, 0.006), [s * 0.094, -0.036, 0.062], 0, s * -0.35, s * 0.12);
    k.add('pale', 'head', at(tube([[s * 0.08, 0.09, 0.02], [s * 0.18, 0.12, 0.02], [s * 0.24, 0.21, 0.05], [s * 0.2, 0.32, 0.09]], 0.036, 0.006, 16, (t) => 1 + 0.08 * Math.sin(t * 60)), k.C, 0, 0, 0, k.hs));
    k.h('steel', tor(0.036, 0.009), [s * 0.1, 0.095, 0.02], 0, 0, s * -1.3);
  }
  for (let i = -1; i <= 1; i++) k.h('steel', cap([i * 0.032, 0.09, 0.092], [i * 0.038, 0.145, 0.105], 0.011, 0.003), [0, 0, 0]);
  k.mod('pack', 9000); k.add('steel', 'chest', cap([-0.34, n[1] + 0.13, bz - 0.04], [0.34, n[1] + 0.13, bz - 0.04], 0.017)); for (const s of LR) k.add('steel', 'chest', cap([s * 0.12, c[1] - 0.02, bz], [s * 0.15, n[1] + 0.13, bz - 0.04], 0.018)); for (let i = 0; i < 6; i++) { const x = -0.3 + i * 0.12, y = n[1] + 0.1; k.add('steel', 'chest', any(at(tor(0.018, 0.005), [x, y, bz - 0.04], PI / 2), tube([[x, y - 0.02, bz - 0.04], [x, y - 0.11, bz - 0.04], [x + 0.02, y - 0.16, bz - 0.06], [x + 0.05, y - 0.14, bz - 0.07], [x + 0.055, y - 0.1, bz - 0.07]], 0.0095, 0.004))); if (i % 2) k.skull('chest', [x + 0.02, y - 0.16, bz - 0.075], 1.35, PI); } k.add('leather', 'chest', at(box(0.13, 0.12, 0.035, 0.014), [0, c[1] + 0.08, bz])); k.add('steel', 'chest', at(minus(box(0.075, 0.11, 0.008, 0.004), at(cyl(0.013, 0.013, 0.03), [0.05, 0.08, 0], PI / 2)), [-0.02, c[1] + 0.06, bz - 0.05], 0, 0, 0.3)); k.add('leather', 'chest', cap([-0.055, c[1] + 0.16, bz - 0.05], [-0.095, c[1] + 0.28, bz - 0.05], 0.016));
  return k;
}

/** Ridge-backed tunnel giant with a third arm. */
function aberrant() {
  const k = new Kit('brute_genestealer_aberrant'), { n, c, p, D } = at3(k), bz = c[2] - D;
  k.mod('body', 17000).torsoBody('skin', false, 0.03).arms('skin', 1.08, 1.25).legs('cloth').hands('skin', 1.12).boots('dark', { shaft: 0.13, toe: 'steel', wide: 1.15 }); k.belt('leather', 'brass', 0.05, 0.018, 0.034).pouch(-1.2, 0, 1.2).pocket(1, 'cloth').grenade(0.8).keys(-0.7);
  // Chitin ridge down the back and over the arms
  for (let i = 0; i < 7; i++) k.add('plate2', 'chest', at(ell(0.075 - i * 0.004, 0.045, 0.05), [0, n[1] + 0.0 - i * 0.062, bz + (i === 0 ? 0.075 : i === 1 ? 0.03 : 0.012)], 0.5), 0.008);
  for (const s of LR) { const K = side(s), a = k.w(`upperArm${K}` as SculptBone), e = k.w(`forearm${K}` as SculptBone); for (let i = 0; i < 4; i++) k.add('plate2', `upperArm${K}` as SculptBone, at(ell(0.03, 0.036, 0.055), [a[0] + s * (0.105 - i * 0.008), a[1] - 0.0 - i * 0.055, a[2] - 0.01], 0, 0, s * 0.25), 0.008); for (let i = 0; i < 3; i++) k.add('plate2', `forearm${K}` as SculptBone, at(ell(0.026, 0.034, 0.045), [e[0] + s * 0.07, e[1] - 0.04 - i * 0.05, e[2]], 0, 0, s * 0.2), 0.008); }
  // Third arm reaches forward from under the left shoulder, ending in talons
  const h: V3 = [-0.27, c[1] - 0.2, 0.3]; k.add('skin', 'chest', blend(0.03, cap([-0.2, c[1] + 0.02, c[2] + 0.02], [-0.42, c[1] - 0.06, 0.08], 0.062, 0.048), cap([-0.42, c[1] - 0.06, 0.08], h, 0.05, 0.036), at(ell(0.045, 0.05, 0.05), h)), 0.03); k.add('plate2', 'chest', at(ell(0.05, 0.05, 0.05), [-0.44, c[1] - 0.05, 0.06]), 0.01); for (let i = -1; i < 2; i++) k.add('plate2', 'chest', tube([[h[0] + i * 0.03, h[1], h[2] + 0.02], [h[0] + i * 0.055, h[1] - 0.0, h[2] + 0.1], [h[0] + i * 0.04, h[1] - 0.06, h[2] + 0.18]], 0.018, 0.003), 0.006);
  k.drape('cloth2', k.tail, { y0: p[1] + 0.04, y1: 0.3, r0: k.L.hipW + 0.024, r1: 0.3, sz: 0.9, folds: 6, amp: 0.018, th: 0.011, from: 1.2, to: PI * 2 - 1.2, hem: (a) => 0.045 * Math.sin(a * 7) });
  k.mod('plate', 8000); for (const s of LR) k.strap('leather', s, 0.014, 0.024); k.pauldron(1, 'plate', { r: 1.24, rim: 'steel', rivets: 'steel', lames: 1 }); for (const s of LR) k.knee(s, 'plate').greave(s, 'plate', { trim: 'steel' }).bracer(s, 'leather', { rim: 'steel', len: 0.11 }); k.add('steel', 'chest', k.on(any(at(cyl(0.045, 0.045, 0.012), [0, 0, 0], PI / 2), at(tor(0.045, 0.01), [0, 0, 0], PI / 2)), 0, c[1] + 0.06, 0.04)); k.add('glow', 'chest', k.on(ell(0.034, 0.034, 0.014), 0, c[1] + 0.06, 0.054));
  k.mod('headA', 8000, 0.0042); k.face({ jaw: 1.25, brow: 1.9, mouth: 1.3, ears: false }); for (let i = 0; i < 5; i++) k.h('skin', tube([[-0.06 + i * 0.004, 0.0, 0], [0, 0.028, 0.012], [0.06 - i * 0.004, 0.0, 0]], 0.0125), [0, 0.066 + i * 0.022, 0.086 - i * i * 0.0075], 0, 0, 0, 0.008); k.h('skin', ell(0.082, 0.085, 0.1), [0, 0.09, -0.06], 0, 0, 0, 0.03); for (const s of LR) { k.h('plate2', spike([s * 0.085, 0.0, -0.01], [s * 0.07, 0.05, -0.06], 0.022), [0, 0, 0], 0, 0, 0, 0.01); for (const x of [0.014, 0.03]) k.h('pale', cap([s * x, -0.066, 0.096], [s * x * 1.05, -0.038 - x * 0.2, 0.106], 0.006, 0.002)); }
  k.mod('pack', 5000); k.add('leather', 'chest', at(box(0.08, 0.1, 0.045, 0.018), [0.13, c[1] - 0.0, bz - 0.05])); for (let i = 0; i < 4; i++) { k.add('glow', 'chest', at(lathe([[0, -0.03], [0.02, -0.028], [0.023, 0.05], [0, 0.1]]), [0.08 + i * 0.034, c[1] + 0.1 + (i % 2) * 0.02, bz - 0.055], 0, 0, (i - 1.5) * -0.14)); } k.add('steel', 'chest', cap([0.2, c[1] - 0.12, bz - 0.06], [0.14, c[1] + 0.42, bz - 0.09], 0.014)); k.add('steel', 'chest', tube([[0.02, c[1] + 0.36, bz - 0.09], [0.14, c[1] + 0.43, bz - 0.09], [0.28, c[1] + 0.35, bz - 0.09]], 0.018, 0.005));
  return k;
}

/** Warp-ruined thing: mismatched limbs, a second mouth and too many eyes. */
function chaosSpawn() {
  const k = new Kit('brute_chaos_spawn'), { n, c, p, W, D } = at3(k), bz = c[2] - D;
  k.mod('body', 19000).torsoBody('skin', false, 0.09).legs('skin', 1.05).hands('skin', 1.15); k.add('skin', k.arm(-1), k.armForm(-1, 1.32, 1.2), 0.02).add('skin', k.arm(1), k.armForm(1, 0.92, 1.1), 0.02);
  for (const s of LR) { const f = k.w(`foot${side(s)}` as SculptBone), F = `foot${side(s)}` as SculptBone; k.add('skin', F, blend(0.02, at(ell(0.06, 0.05, 0.06), [f[0], 0.07, 0]), ...[-1, 0, 1].map((i) => cap([f[0] + i * 0.03, 0.045, 0.03], [f[0] + i * 0.058, 0.03, 0.13], 0.034, 0.022))), 0.02); for (const i of [-1, 0, 1]) k.add('pale', F, tube([[f[0] + i * 0.058, 0.04, 0.13], [f[0] + i * 0.066, 0.045, 0.17], [f[0] + i * 0.07, 0.008, 0.205]], 0.019, 0.003), 0.004); }
  // Bulbous growths, boils and eyes
  k.add('skin', 'chest', blend(0.03, at(ell(0.13, 0.12, 0.12), [-0.2, c[1] + 0.25, c[2] - 0.05]), at(ell(0.09), [-0.09, c[1] + 0.31, c[2] - 0.1]), at(ell(0.07), [0.17, c[1] + 0.02, c[2] - 0.13])), 0.05);
  for (const [a, y, r] of [[0.75, 0.18, 0.03], [1.0, 0.1, 0.02], [0.55, 0.09, 0.022], [-0.9, 0.05, 0.026], [-0.65, 0.17, 0.02], [0.85, -0.03, 0.018]] as const) { k.add('skin', 'chest', k.on(ell(r * 1.5), a, c[1] + y, 0.004), 0.02); k.add('pale', 'chest', k.on(ell(r), a, c[1] + y, 0.022)); k.add('glow', 'chest', k.on(ell(r * 0.55, r * 0.7, r * 0.4), a, c[1] + y, 0.02 + r * 0.85)); }
  // Belly maw
  const m: V3 = [0.01, c[1] - 0.11, c[2] + D * 0.95]; k.add('skin', 'spine', at(at(tor(0.095, 0.03), [0, 0, 0], PI / 2), m, -0.1, 0, 0.12), 0.025); k.add('cloth2', 'spine', at(ell(0.085, 0.08, 0.05), m)); for (let i = 0; i < 14; i++) { const a = (i / 14) * PI * 2; k.add('pale', 'spine', cap([m[0] + Math.cos(a) * 0.088, m[1] + Math.sin(a) * 0.088, m[2] + 0.04], [m[0] + Math.cos(a) * 0.04, m[1] + Math.sin(a) * 0.04, m[2] + 0.062], 0.013, 0.003)); } k.add('plate2', 'spine', tube([[m[0], m[1] - 0.02, m[2] + 0.03], [m[0] + 0.02, m[1] - 0.07, m[2] + 0.11], [m[0] - 0.04, m[1] - 0.16, m[2] + 0.12], [m[0] + 0.03, m[1] - 0.24, m[2] + 0.17]], 0.024, 0.006));
  k.drape('cloth', k.tail, { y0: p[1] + 0.05, y1: 0.28, r0: k.L.hipW + 0.034, r1: 0.33, sz: 0.94, folds: 8, amp: 0.018, th: 0.011, from: 0.12, to: PI * 2 - 0.06, hem: (a) => 0.09 * Math.abs(Math.sin(a * 4)) }); k.belt('leather', 'brass', 0.05, 0.018, 0.028).trophy(1.3, -0.02, 1.2);
  // Bone and horn
  k.mod('plate', 11000); const L = k.w('upperArmL'), E = k.w('forearmL'); for (const [o, d, r] of [[[L[0] - 0.03, L[1] + 0.1, L[2]], [-0.12, 0.2, -0.02], 0.038], [[L[0] - 0.09, L[1] + 0.03, L[2] - 0.02], [-0.19, 0.09, -0.04], 0.032], [[L[0] + 0.07, L[1] + 0.1, L[2] - 0.06], [-0.03, 0.22, -0.11], 0.034]] as Array<[V3, V3, number]>) k.add('pale', 'clavicleL', spike(o, d, r, 0.1), 0.01);
  for (let i = 0; i < 4; i++) k.add('pale', 'forearmL', spike([E[0] - 0.07, E[1] - 0.0 - i * 0.05, E[2] - 0.02], [-0.1 + i * 0.012, 0.03, -0.06], 0.022, 0.1), 0.006); for (let i = 0; i < 6; i++) k.add('pale', 'chest', spike([(i % 2 ? 1 : -1) * 0.035, n[1] - 0.02 - i * 0.065, bz + 0.05 - Math.min(i, 2) * 0.018], [(i % 2 ? 1 : -1) * 0.05, 0.07, -0.16 + i * 0.012], 0.028, 0.12), 0.008);
  k.add('brass', 'chest', at(any(at(tor(0.062, 0.009), [0, 0, 0], PI / 2), ...[0, 1, 2, 3, 4, 5].map((i) => cap([0, 0, 0], [Math.cos(i * PI / 3) * 0.095, Math.sin(i * PI / 3) * 0.095, 0], 0.007, 0.003))), [-0.12, c[1] + 0.17, c[2] + D * 1.0], -0.35, -0.35)); k.chain('steel', 'chest', [[-0.12, c[1] + 0.22, c[2] + D * 0.92], [0.02, c[1] + 0.13, c[2] + D + 0.03], [W * 0.8, c[1] + 0.2, c[2] + 0.1]], 0.015);
  k.mod('headA', 9000, 0.0042); k.face({ jaw: 1.2, brow: 1.8, mouth: 0, gaunt: 0.8, ears: false }); k.cut('skin', at(ell(0.04, 0.045, 0.05), k.P(0, -0.075, 0.1), 0, 0, 0, k.hs)); k.h('cloth2', ell(0.045, 0.045, 0.03), [0, -0.075, 0.06]); for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 0.013; k.h('pale', cap([x, -0.034, 0.1], [x, -0.062, 0.105], 0.006, 0.002)); k.h('pale', cap([x, -0.118, 0.09], [x, -0.088, 0.1], 0.006, 0.002)); } for (const s of LR) k.add('pale', 'head', at(tube(s < 0 ? [[-0.06, 0.09, 0.02], [-0.14, 0.16, -0.01], [-0.17, 0.27, 0.03], [-0.12, 0.36, 0.08]] : [[0.06, 0.09, 0.02], [0.15, 0.12, -0.02], [0.21, 0.06, 0.03], [0.17, -0.02, 0.09]], 0.034, 0.005, 16, (t) => 1 + 0.12 * Math.sin(t * 64)), k.C, 0, 0, 0, k.hs), 0.006); k.h('pale', spike([0, 0.09, 0.07], [0, 0.1, 0.03], 0.02), [0, 0, 0], 0, 0, 0, 0.008); k.h('glow', ell(0.013, 0.016, 0.009), [0.02, 0.066, 0.097]);
  k.mod('pack', 9000); for (const [o, a, b, e, r] of [[[0.12, c[1] + 0.18, bz + 0.02], [0.32, c[1] + 0.38, bz - 0.12], [0.5, c[1] + 0.3, bz + 0.05], [0.56, c[1] + 0.5, bz + 0.14], 0.045], [[0.15, c[1] + 0.02, bz + 0.03], [0.36, c[1] + 0.04, bz - 0.16], [0.5, c[1] - 0.12, bz - 0.04], [0.62, c[1] - 0.02, bz + 0.02], 0.038], [[-0.08, c[1] + 0.08, bz + 0.02], [-0.22, c[1] + 0.2, bz - 0.2], [-0.4, c[1] + 0.12, bz - 0.24], [-0.46, c[1] + 0.3, bz - 0.16], 0.04]] as Array<[V3, V3, V3, V3, number]>) { k.add('plate2', 'chest', tube([o, a, b, e], r, 0.008, 26, (t) => 1 + 0.07 * Math.sin(t * 90)), 0.012); for (let i = 1; i < 7; i++) { const t = i / 7, q = [0, 1, 2].map((j) => mix(mix(o[j], a[j], Math.min(1, t * 3)), mix(b[j], e[j], Math.max(0, t * 3 - 2)), Math.min(1, Math.max(0, t * 3 - 1)))) as V3; k.add('pale', 'chest', at(ell(0.014 * (1 - t * 0.5)), [q[0], q[1] - r * (1 - t) * 0.85, q[2] + 0.012])); } }
  return k;
}

/** Runaway pit giant still wearing the welded collar and half the scrapyard. */
function slaveOgryn() {
  const k = new Kit('brute_outcast_ogryn'), { n, c, p, W, D } = at3(k), bz = c[2] - D - 0.02;
  k.mod('body', 16000).torsoBody('skin', false, 0.09).arms('skin', 1.05, 1.15).legs('cloth').hands('skin', 1.1).boots('leather', { shaft: 0.1, straps: 'cloth2', wide: 1.15 }); k.belt('leather', 'steel', 0.05, 0.018, 0.03).pouch(-1.2, 0, 1.3).keys(0.9); k.drape('cloth2', k.tail, { y0: p[1] + 0.04, y1: 0.36, r0: k.L.hipW + 0.02, r1: 0.29, sz: 0.9, folds: 6, amp: 0.016, th: 0.011, from: -0.8, to: 1.7, hem: (a) => 0.05 * Math.abs(Math.sin(a * 5)) });
  for (const [a, y, r] of [[-0.35, 0.1, 0.5], [0.5, -0.06, -0.4], [0.2, 0.16, 0.9]] as const) { k.add('skin', 'chest', k.on(cap([-0.055, 0, 0], [0.055, 0, 0], 0.0075), a, c[1] + y, 0.004, r), 0.006); for (let i = -2; i < 3; i++) k.add('dark', 'chest', k.on(at(cap([0, -0.014, 0], [0, 0.014, 0], 0.0035), [i * 0.02, 0, 0.004]), a, c[1] + y, 0.004, r)); }
  k.mod('plate', 11000); k.pauldron(-1, 'plate', { r: 1.28, rivets: 'steel', cut: -0.1 }).pauldron(1, 'steel', { r: 1.16, rivets: 'brass', rim: 'plate2' }); const a = k.w('upperArmL'); for (const [y, z, r] of [[0.1, 0.05, 0.3], [0.05, -0.05, -0.2]]) k.add('plate2', 'clavicleL', at(box(0.055, 0.008, 0.05, 0.003), [a[0] - 0.07, a[1] + y, z], r, 0, 0.6), 0);
  for (const s of LR) { const h = k.w(`hand${side(s)}` as SculptBone), F = `forearm${side(s)}` as SculptBone; k.add('steel', F, at(minus(cyl(0.075, 0.075, 0.03, 0.006), cyl(0.055, 0.055, 0.05)), [h[0], h[1] + 0.055, h[2]]), 0); k.chain('steel', F, [[h[0] + s * 0.07, h[1] + 0.05, h[2]], [h[0] + s * 0.09, h[1] - 0.06, h[2] + 0.01], [h[0] + s * 0.085, h[1] - 0.17, h[2] + 0.02]], 0.017); k.knee(s, 'plate'); } k.greave(1, 'plate', { trim: 'steel' });
  k.strap('leather', 1, 0.014, 0.03); k.chestPlate('plate', { y0: -0.03, y1: 0.12, w: 0.5, gap: 0.014, t: 0.014, back: false }); k.chain('steel', 'chest', [[-W * 0.85, c[1] + 0.22, c[2] + 0.1], [0, c[1] + 0.05, c[2] + D + 0.055], [W * 0.85, c[1] + 0.2, c[2] + 0.1], [W * 0.8, c[1] + 0.05, bz + 0.04]], 0.021);
  k.mod('headA', 8000, 0.0042); lug(k, 1.8, 1.35); for (const s of LR) k.h('pale', cap([s * 0.028, -0.066, 0.096], [s * 0.031, -0.03, 0.108], 0.01, 0.004)); k.add('steel', 'neck', at(minus(cyl(0.13, 0.12, 0.034, 0.008), cyl(0.1, 0.095, 0.06)), [0, n[1] + 0.03, n[2]], 0.12)); for (let i = 0; i < 8; i++) { const q = i * PI / 4; k.add('steel', 'neck', at(lathe([[0, 0], [0.013, 0], [0, 0.035]]), [Math.sin(q) * 0.125, n[1] + 0.03 - Math.cos(q) * 0.015, n[2] + Math.cos(q) * 0.125], PI / 2, q, 0)); } k.h('steel', both(shell(ell(0.093, 0.103, 0.109), 0.01), at(box(0.055, 0.05, 0.055, 0.006), [0.04, 0.1, 0.05])), [0, 0.034, -0.014]); for (const [x, z] of [[0.0, 0.09], [0.08, 0.07], [0.0, 0.0], [0.085, 0.0]]) k.h('brass', ell(0.007), [x, 0.137 - x * 0.45 - z * 0.25, z]); k.h('leather', both(shell(ell(0.093, 0.1, 0.108), 0.008), box(0.2, 0.013, 0.2, 0)), [0, 0.012, -0.014], 0, 0, 0.5); k.h('dark', ell(0.026, 0.022, 0.012), [-0.037, 0.01, 0.094], 0, -0.3);
  k.mod('pack', 7000); k.add('cloth2', 'chest', at(cyl(0.075, 0.075, 0.19, 0.03), [0, c[1] + 0.2, bz - 0.05], 0, 0, PI / 2)); for (const s of LR) k.add('leather', 'chest', at(tor(0.077, 0.011), [s * 0.1, c[1] + 0.2, bz - 0.05], 0, 0, PI / 2)); k.add('plate2', 'chest', at(box(0.12, 0.1, 0.05, 0.012), [0, c[1] + 0.02, bz - 0.04])); k.add('steel', 'chest', at(minus(cyl(0.07, 0.075, 0.016), at(cyl(0.062, 0.068, 0.016), [0, 0.008, 0])), [0.02, c[1] + 0.02, bz - 0.1], -PI / 2)); k.add('leather', 'chest', cap([0.17, c[1] - 0.18, bz - 0.06], [-0.13, c[1] + 0.5, bz - 0.09], 0.019)); k.add('steel', 'chest', at(minus(at(box(0.055, 0.085, 0.014, 0.006), [0, 0, 0]), at(box(0.022, 0.06, 0.03, 0.004), [0, 0.05, 0])), [-0.155, c[1] + 0.555, bz - 0.092], 0, 0, 0.42));
  return k;
}

export const BRUTE_SCULPTS: Record<BruteSculptId, () => Kit> = {
  brute_ambot: ambot, brute_servitor_ogryn: servitorOgryn, brute_zerker: zerker, brute_arachni_rig: arachniRig,
  brute_stig_shambler: stigShambler, brute_sanctioner: sanctioner, brute_exo_driller: exoDriller, brute_orlock_lugger: lugger,
  brute_corpse_harvester: harvester, brute_genestealer_aberrant: aberrant, brute_chaos_spawn: chaosSpawn, brute_outcast_ogryn: slaveOgryn,
};
