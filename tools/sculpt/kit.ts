import { SCULPT_ARM_SPREAD, sculptLayout, type SculptBone, type SculptId, type SculptLayout, type SculptSlot, type V3 } from '../../src/engine/sculptLayout';
import { any, at, blend, both, box, cap, cyl, drape, ell, grow, lathe, minus, mix, shell, smooth, tor, tube, type BoneSpec, type DrapeOpts, type Part, type Prim, type Weights } from './sdf';

export interface Module { name: string; cell: number; tris: number; parts: Part[] }
export type Side = -1 | 1;
const K = (s: Side) => (s < 0 ? 'L' : 'R');

/** Sculpting bench for one house: anatomy, clothing and armour helpers that write into named modules. */
export class Kit {
  L: SculptLayout;
  modules: Module[] = [];
  cur!: Module;
  torso!: Prim;
  hs: number;
  C: V3;
  constructor(public house: SculptId) {
    this.L = sculptLayout(house);
    this.hs = this.L.build.head;
    const h = this.L.world.head;
    this.C = [0, h[1] + 0.05 * this.hs, h[2] + 0.01];
  }
  w(b: SculptBone) { return this.L.world[b]; }
  mod(name: string, tris: number, cell = 0.0054) { this.cur = { name, cell: cell * 0.82, tris: Math.round(tris * 1.8), parts: [] }; this.modules.push(this.cur); return this; }
  add(mat: SculptSlot, bone: BoneSpec, p: Prim, k = 0.004, loose?: number) { this.cur.parts.push({ ...this.spread(bone, p), mat, k, loose }); return this; }
  /** Designs are written with the arms hanging straight; this swings arm parts out to the baked pose. */
  private spread(bone: BoneSpec, p: Prim): { bone: BoneSpec; p: Prim } {
    const mid = p.lo.map((v, i) => (v + p.hi[i]) / 2) as V3;
    const w = typeof bone === 'function' ? bone(...mid) : ([[bone, 1]] as Weights);
    let turn = 0;
    for (const [b, q] of w) if (/^(upperArm|forearm|hand)/.test(b)) turn += b.endsWith('L') ? -q : q;
    if (Math.abs(turn) < 0.05) return { bone, p };
    const a = turn * SCULPT_ARM_SPREAD, o = this.w(turn < 0 ? 'upperArmL' : 'upperArmR'), c = Math.cos(a), s = Math.sin(a);
    const back = (x: number, y: number): [number, number] => [o[0] + (x - o[0]) * c + (y - o[1]) * s, o[1] - (x - o[0]) * s + (y - o[1]) * c];
    return {
      p: at({ lo: p.lo.map((v, i) => v - o[i]) as V3, hi: p.hi.map((v, i) => v - o[i]) as V3, f: (x, y, z) => p.f(x + o[0], y + o[1], z + o[2]) }, o, 0, 0, a),
      bone: typeof bone === 'function' ? (x, y, z) => bone(...back(x, y), z) : bone,
    };
  }
  cut(mat: SculptSlot, p: Prim) { this.cur.parts.push({ p, mat, bone: 'chest', k: 0, cut: true }); return this; }

  // ---- skin weights that follow the joints ----
  body: BoneSpec = (_x, y) => {
    const s = this.w('spine')[1], c = this.w('chest')[1], n = this.w('neck')[1], h = this.w('head')[1];
    const a = smooth(s - 0.05, s + 0.05, y), b = smooth(c - 0.08, c + 0.04, y), d = smooth(n - 0.03, n + 0.04, y), e = smooth(h - 0.02, h + 0.03, y);
    return ([['pelvis', 1 - a], ['spine', a * (1 - b)], ['chest', b * (1 - d)], ['neck', d * (1 - e)], ['head', e]] as Weights).filter((q) => q[1] > 0.01);
  };
  arm(s: Side): BoneSpec {
    const k = K(s), sh = this.w(`upperArm${k}`), e = this.w(`forearm${k}`)[1], h = this.w(`hand${k}`)[1];
    return (x, y) => {
      const out = Math.max(smooth(Math.abs(sh[0]) - 0.07, Math.abs(sh[0]) - 0.01, x * s), smooth(sh[1] - 0.04, sh[1] - 0.12, y));
      const a = smooth(e + 0.035, e - 0.035, y), b = smooth(h + 0.03, h - 0.01, y);
      return ([['chest', (1 - out) * 0.5], [`clavicle${k}`, (1 - out) * 0.5], [`upperArm${k}`, out * (1 - a)], [`forearm${k}`, out * a * (1 - b)], [`hand${k}`, out * b]] as Weights).filter((q) => q[1] > 0.01);
    };
  }
  leg(s: Side): BoneSpec {
    const k = K(s), hip = this.w(`thigh${k}`)[1], kn = this.w(`shin${k}`)[1], f = this.w(`foot${k}`)[1];
    return (_x, y) => {
      const a = smooth(hip + 0.06, hip - 0.05, y), b = smooth(kn + 0.045, kn - 0.045, y), c = smooth(f + 0.035, f - 0.01, y);
      return ([['pelvis', 1 - a], [`thigh${k}`, a * (1 - b)], [`shin${k}`, a * b * (1 - c)], [`foot${k}`, a * b * c]] as Weights).filter((q) => q[1] > 0.01);
    };
  }
  /** Skirts and coat tails: held at the hips, then shared between thighs and tail bones. */
  tail: BoneSpec = (x, y, z) => {
    const top = this.w('pelvis')[1], t = smooth(top + 0.02, top - 0.12, y), r = smooth(-0.07, 0.07, x), front = smooth(-0.05, 0.08, z);
    const leg = t * (0.4 + 0.45 * front);
    return [['pelvis', 1 - leg - t * 0.4 * (1 - front)], ['thighL', leg * (1 - r)], ['thighR', leg * r], [r > 0.5 ? 'coatTailR' : 'coatTailL', t * 0.4 * (1 - front)]];
  };
  cape: BoneSpec = (_x, y) => {
    const top = this.w('neck')[1], a = smooth(top - 0.02, top - 0.2, y), b = smooth(top - 0.3, top - 0.65, y);
    return ([['chest', 1 - a], ['capeUpper', a * (1 - b)], ['capeLower', a * b]] as Weights).filter((q) => q[1] > 0.01);
  };

  // ---- anatomy ----
  torsoForm(fem = false, belly = 0): Prim {
    const { chestW: W, chestD: D, waistW, hipW, torsoH: H, neckR } = this.L;
    const c = this.w('chest'), sp = this.w('spine'), pv = this.w('pelvis'), n = this.w('neck'), h = this.w('head');
    const shy = this.w('upperArmL')[1], shx = Math.abs(this.w('upperArmL')[0]);
    const pec = (s: Side) => fem
      ? at(ell(W * 0.36, W * 0.34, D * 0.42), [s * W * 0.4, c[1] + H * 0.13, c[2] + D * 0.7])
      : at(ell(W * 0.52, H * 0.14, D * 0.34), [s * W * 0.43, c[1] + H * 0.2, c[2] + D * 0.64], 0.25, 0, s * -0.12);
    return this.torso = blend(0.05,
      at(ell(W * 0.96, H * 0.42, D * 0.98), [0, c[1] + H * 0.13, c[2]]),
      cap([-shx * 0.66, shy + 0.004, c[2] - 0.012], [shx * 0.66, shy + 0.004, c[2] - 0.012], D * 0.44),
      at(ell(waistW, H * 0.36, D * 0.84), [0, sp[1] + 0.02, 0.006 + belly * 0.4]),
      ...(belly ? [at(ell(waistW * 0.95, H * 0.28, D * 0.8), [0, sp[1] - 0.005, belly])] : []),
      at(ell(hipW, 0.105, D * 0.94), [0, pv[1] - 0.012, -0.004]),
      pec(-1), pec(1),
      cap([-shx * 0.42, shy + 0.03, c[2] - 0.02], [-neckR * 0.4, n[1] + 0.02, n[2] - 0.01], 0.036 * this.L.build.neck),
      cap([shx * 0.42, shy + 0.03, c[2] - 0.02], [neckR * 0.4, n[1] + 0.02, n[2] - 0.01], 0.036 * this.L.build.neck),
      cap([0, n[1] - 0.03, n[2]], [0, h[1] + 0.02, h[2]], neckR, neckR * 0.92));
  }
  private torsoMat?: SculptSlot;
  torsoBody(mat: SculptSlot, fem = false, belly = 0) {
    this.torsoMat = mat;
    const form = this.torsoForm(fem, belly);
    return this.add(mat, this.body, mat === 'skin' ? this.muscled(form, fem ? 0.55 : 1) : this.creased(form, [this.w('spine')[1] + 0.02], 0.0032), 0.02);
  }
  /** Cloth bunching: slanted folds that gather around the given heights (joints and waist). */
  creased(p: Prim, ys: number[], amp = 0.0042): Prim {
    return { ...p, lo: p.lo.map((v) => v - amp) as V3, hi: p.hi.map((v) => v + amp) as V3, f: (x, y, z) => {
      const d = p.f(x, y, z);
      if (d > 0.03 || d < -0.03) return d;
      let e = 0; for (const q of ys) e = Math.max(e, Math.exp(-(((y - q) / 0.055) ** 2)));
      // Two sets of broken, crossing folds; each fades in and out so they never read as stripes
      const wx = x + 0.018 * Math.sin(y * 41 + z * 33), wz = z + 0.018 * Math.sin(y * 37 - x * 29);
      const fold = (u: number, m: number) => (Math.max(0, Math.cos(u)) ** 2.2 - 0.3) * Math.max(0, 0.35 + 0.8 * Math.sin(m));
      const A = fold(y * 92 + wx * 62 + wz * 34, wx * 47 - y * 23 + wz * 39), B = fold(y * 78 - wx * 71 + wz * 48 + 2, wz * 52 + y * 31 - wx * 28 + 1.3);
      return d - amp * (0.3 + 1.25 * e) * (A + B);
    } };
  }
  /** Carves stomach muscles, chest, spine and shoulder blades into bare skin. */
  muscled(p: Prim, m = 1): Prim {
    const c = this.w('chest'), pv = this.w('pelvis')[1], W = this.L.chestW, H = this.L.torsoH, g = (v: number, s: number) => Math.exp(-((v / s) ** 2));
    const under = c[1] + H * 0.06, row = (under - pv - 0.05) / 3;
    return { ...p, f: (x, y, z) => {
      const d = p.f(x, y, z);
      if (d > 0.03 || d < -0.03) return d;
      const ax = Math.abs(x); let k = 0;
      if (z > 0) {
        const belly = smooth(pv + 0.02, pv + 0.06, y) * smooth(under + 0.02, under - 0.01, y);
        k += belly * (0.0065 * g(x, 0.009) + 0.0055 * g(ax - W * 0.42, 0.012));
        if (ax < W * 0.42) for (let i = 1; i < 4; i++) k += belly * 0.0048 * g(y - under + i * row, 0.0075);
        k += 0.006 * g(x, 0.01) * smooth(under - 0.01, under + 0.03, y);
        k += smooth(W * 0.45, W * 0.7, ax) * smooth(pv + 0.06, pv + 0.1, y) * 0.0035 * Math.max(0, Math.sin(y * 130 + ax * 60)) * smooth(c[1] + H * 0.16, c[1], y);
      } else {
        k += 0.0085 * g(x, 0.013) * smooth(pv + 0.02, pv + 0.06, y);
        k += 0.005 * g(ax - W * 0.42 + (y - c[1] - H * 0.2) * 0.5, 0.013) * smooth(c[1] - 0.02, c[1] + 0.05, y);
      }
      return d + k * m;
    } };
  }
  armForm(s: Side, m = 1, muscle = 1): Prim {
    const k = K(s), a = this.w(`upperArm${k}`), e = this.w(`forearm${k}`), h = this.w(`hand${k}`), t = this.L.build.arm * m;
    return blend(0.022,
      at(ell(0.062 * t, 0.078 * t, 0.066 * t), [a[0] + s * 0.006, a[1] - 0.014, a[2]]),
      cap([a[0], a[1] - 0.02, a[2]], e, 0.045 * t, 0.037 * t),
      at(ell(0.036 * t, 0.075, 0.034 * t * muscle), [a[0] - s * 0.004, mix(a[1], e[1], 0.52), a[2] + 0.021 * t]),
      at(ell(0.036 * t, 0.08, 0.032 * t * muscle), [a[0] + s * 0.006, mix(a[1], e[1], 0.46), a[2] - 0.022 * t]),
      cap(e, [h[0], h[1] + 0.02, h[2]], 0.037 * t, 0.027 * t),
      at(ell(0.042 * t, 0.075, 0.041 * t * muscle), [e[0] + s * 0.006, e[1] - 0.05, e[2] + 0.004]));
  }
  arms(mat: SculptSlot, m = 1, muscle = 1) { for (const s of [-1, 1] as Side[]) this.add(mat, this.arm(s), this.sleeve(mat, this.armForm(s, m, muscle), this.w('forearmL')[1]), 0.02); return this; }
  sleeve(mat: SculptSlot, p: Prim, joint: number) { return mat === 'cloth' || mat === 'cloth2' || mat === 'dark' ? this.creased(p, [joint, joint - 0.17], mat === 'dark' ? 0.0022 : 0.0042) : p; }
  legForm(s: Side, m = 1): Prim {
    const k = K(s), a = this.w(`thigh${k}`), e = this.w(`shin${k}`), f = this.w(`foot${k}`), t = this.L.build.legT * m;
    return blend(0.028,
      cap([a[0] - s * 0.004, a[1] + 0.02, a[2]], [e[0], e[1] + 0.02, e[2]], 0.081 * t, 0.05 * t),
      at(ell(0.056 * t, 0.12, 0.052 * t), [a[0] + s * 0.012, mix(a[1], e[1], 0.42), a[2] + 0.03 * t]),
      at(ell(0.047 * t, 0.046, 0.046 * t), [e[0], e[1], e[2] + 0.012]),
      cap(e, f, 0.046 * t, 0.036 * t),
      at(ell(0.05 * t, 0.085, 0.05 * t), [e[0] + s * 0.004, e[1] - 0.085, e[2] - 0.018 * t]));
  }
  legs(mat: SculptSlot, m = 1) {
    // The seat of the trousers covers whatever the torso wears below the belt
    if (mat !== this.torsoMat) this.plate(mat, 'pelvis', this.torso, at(box(0.5, 0.15, 0.5, 0), [0, this.w('pelvis')[1] - 0.135, 0]), 0, 0.006);
    for (const s of [-1, 1] as Side[]) this.add(mat, this.leg(s), this.sleeve(mat, this.legForm(s, m), this.w('shinL')[1]), 0.02); return this; }
  /** Closed fist shaped to hold a weapon grip that runs front to back through the hand. */
  hands(mat: SculptSlot, m = 1) {
    for (const s of [-1, 1] as Side[]) {
      const k = K(s), h = this.w(`hand${k}`), t = Math.max(1.12, this.L.build.arm ** 0.7 * 1.14) * m;
      const P = (x: number, y: number, z: number): V3 => [h[0] + s * x * t, h[1] + y * t, h[2] + z * t];
      this.add(mat, `hand${k}`, at(box(0.017 * t, 0.034 * t, 0.038 * t, 0.012 * t), P(0.021, -0.022, 0.016)), 0.012);
      this.add(mat, `hand${k}`, cap(P(0.004, 0.028, 0), P(0.016, -0.004, 0.01), 0.027 * t, 0.024 * t), 0.012);
      for (let i = 0; i < 4; i++) {
        const z = -0.014 + i * 0.0195, r = (i === 3 ? 0.0095 : 0.0108) * t;
        this.add(mat, `hand${k}`, any(cap(P(0.024, -0.044, z), P(0.008, -0.064, z), r), cap(P(0.008, -0.064, z), P(-0.016, -0.05, z), r), cap(P(-0.016, -0.05, z), P(-0.018, -0.03, z), r * 0.92)), 0.003);
      }
      this.add(mat, `hand${k}`, any(cap(P(0.012, -0.004, 0.044), P(-0.012, -0.012, 0.05), 0.012 * t), cap(P(-0.012, -0.012, 0.05), P(-0.023, -0.03, 0.036), 0.011 * t)), 0.004);
    }
    return this;
  }
  boots(mat: SculptSlot, o: { sole?: SculptSlot; toe?: SculptSlot; shaft?: number; wide?: number; heel?: number; cuff?: SculptSlot; straps?: SculptSlot; laces?: boolean } = {}) {
    const { laces = mat !== 'plate', sole = 'dark', toe, shaft = 0.14, wide = 1, heel = 0, cuff, straps } = o;
    for (const s of [-1, 1] as Side[]) {
      const k = K(s), f = this.w(`foot${k}`), w = Math.sqrt(this.L.build.legT) * wide * 1.08, F = `foot${k}` as SculptBone, x = f[0];
      const X = (u: number) => x + s * u;
      this.add(mat, F, blend(0.03,
        at(ell(0.042 * w, 0.045, 0.045), [x, 0.05 + heel, -0.018]),
        at(ell(0.048 * w, 0.036, 0.066), [X(0.006), 0.036 + heel * 0.2, 0.074]),
        cap([x, 0.062 + heel, 0.004], [X(0.004), 0.05 + heel * 0.5, 0.06], 0.036 * w, 0.03 * w)), 0.012);
      this.add(mat, this.leg(s), blend(0.02, cap([x, 0.06 + heel, -0.004], [x, 0.105 + shaft, f[2]], 0.041 * w, 0.052 * w)), 0.02);
      this.add(sole, F, both(blend(0.02, at(cyl(0.047 * w, 0.045 * w, 0.013), [x, 0.013, -0.014]), at(cyl(0.056 * w, 0.053 * w, 0.013), [X(0.007), 0.013, 0.078]), at(box(0.036 * w, 0.013, 0.05), [X(0.003), 0.013, 0.03])), at(box(1, 0.1, 1, 0), [0, 0.1, 0])), 0.004);
      if (heel) this.add(sole, F, at(cyl(0.016, 0.03 * w, 0.02 + heel / 2), [x, 0.018 + heel / 2, -0.03]));
      // Laced front, stitched toecap, ankle strap and buckle, cleated sole
      if (laces) for (let i = 0; i < 5; i++) { const y = 0.098 + heel + i * (shaft - 0.01) / 5, z = f[2] + (0.047 + i * 0.001) * w; this.add(sole, this.leg(s), at(any(...[-1, 1].map((q) => cap([q * 0.015, 0, 0], [-q * 0.013, 0.013, 0.001], 0.0036))), [x, y, z - 0.002]), 0); for (const q of [-1, 1]) this.add('brass', this.leg(s), at(ell(0.0042), [x + q * 0.018, y, z - 0.004]), 0); }
      this.add(mat, F, both(shell(at(ell(0.048 * w, 0.036, 0.066), [X(0.006), 0.036 + heel * 0.2, 0.074]), 0.006), at(box(0.2, 0.2, 0.0045, 0.002), [x, 0.05, 0.098])), 0);
      if (laces) this.add(sole, this.leg(s), at(tor(0.047 * w, 0.0085), [x, 0.078 + heel, 0.004], 0.35), 0); this.add('steel', this.leg(s), at(minus(box(0.004, 0.013, 0.014, 0.002), box(0.01, 0.007, 0.008, 0.001)), [X(0.052 * w), 0.078 + heel, 0.006]), 0);
      for (let i = 0; i < 5; i++) for (const q of [-1, 1]) this.add(sole, F, at(box(0.007, 0.007, 0.0065, 0.002), [X(0.007) + q * 0.052 * w * (i === 4 ? 0.72 : 1), 0.012, 0.03 + i * 0.022]), 0);
      if (toe) this.add(toe, F, both(at(ell(0.054 * w, 0.044, 0.07), [X(0.006), 0.036, 0.076]), at(box(0.2, 0.2, 0.05, 0.002), [x, 0.1, 0.136])));
      if (cuff) this.add(cuff, this.leg(s), at(tor(0.053 * w, 0.013), [x, 0.105 + shaft, f[2]]));
      if (straps) for (const y of [0.075, 0.13]) { this.add(straps, this.leg(s), at(tor(0.046 * w, 0.008), [x, y + heel, y < 0.1 ? 0.012 : 0], y < 0.1 ? 0.5 : 0)); this.add('brass', this.leg(s), at(box(0.009, 0.011, 0.005, 0.002), [X(0.046 * w), y + heel, 0.012])); }
    }
    return this;
  }

  // ---- armour and gear ----
  /** Plate that hugs a form, limited to a region. */
  plate(mat: SculptSlot, bone: BoneSpec, form: Prim, region: Prim, gap = 0.008, t = 0.013) { return this.add(mat, bone, both(shell(grow(form, gap), t), region, 0.004), 0); }
  chestPlate(mat: SculptSlot, o: { y0?: number; y1?: number; w?: number; gap?: number; t?: number; back?: boolean; front?: boolean; trim?: SculptSlot } = {}) {
    const { y0 = 0.02, y1 = 0.33, w = 1.0, gap = 0.008, t = 0.014, back = true, front = true } = o, c = this.w('chest'), H = this.L.torsoH / 0.455;
    const m = c[1] + ((y0 + y1) / 2) * H, h = ((y1 - y0) / 2) * H, W = this.L.chestW * w;
    if (front) this.plate(mat, 'chest', this.torso, at(box(W, h, 0.2, 0.05), [0, m, c[2] + 0.215]), gap, t);
    if (front) this.add(o.trim ?? mat, 'chest', both(shell(grow(this.torso, gap + t - 0.003), 0.009), minus(at(box(W, h, 0.2, 0.05), [0, m, c[2] + 0.215]), at(box(W - 0.014, h - 0.014, 0.4, 0.04), [0, m, c[2] + 0.215])), 0.003), 0);
    if (back) this.plate(mat, 'chest', this.torso, at(box(W, h, 0.2, 0.05), [0, m, c[2] - 0.215]), gap, t);
    return this;
  }
  belt(mat: SculptSlot, buckle?: SculptSlot, y = 0.045, t = 0.014, h = 0.022) {
    const p = this.w('pelvis')[1] + y;
    this.plate(mat, 'pelvis', this.torso, at(box(0.5, h, 0.5, 0), [0, p, 0]), 0.012, t);
    if (buckle) this.add(buckle, 'pelvis', minus(this.on(box(0.036, 0.028, 0.009, 0.006), 0, p, 0.03), this.on(box(0.02, 0.012, 0.03, 0.002), 0, p, 0.04)));
    return this;
  }
  /** Places a solid on the torso surface at an angle (0 front, positive towards +X) and height. */
  on(p: Prim, ang: number, y: number, out = 0.02, rz = 0, form = this.torso): Prim {
    const dx = Math.sin(ang), dz = Math.cos(ang); let r = 0.45;
    const zc = mix(0, this.w('chest')[2], smooth(this.w('spine')[1], this.w('chest')[1], y));
    for (let i = 0; i < 40; i++) { const d = form.f(dx * r, y, zc + dz * r); if (d < 0.001) break; r -= d * 0.8; }
    return at(p, [dx * (r + out), y, zc + dz * (r + out)], 0, ang, rz);
  }
  pouch(ang: number, y = 0, s = 1, mat: SculptSlot = 'leather') {
    const Y = this.w('pelvis')[1] + y;
    this.add(mat, 'pelvis', this.on(box(0.03 * s, 0.034 * s, 0.019 * s, 0.009), ang, Y, 0.028 * s + 0.01));
    this.add(mat, 'pelvis', this.on(box(0.033 * s, 0.013 * s, 0.022 * s, 0.006), ang, Y + 0.024 * s, 0.03 * s + 0.01), 0);
    return this.add('brass', 'pelvis', this.on(ell(0.006), ang, Y + 0.014 * s, 0.053 * s + 0.01), 0);
  }
  /** Domed shoulder plate with a rolled rim and optional stacked lames. */
  pauldron(s: Side, mat: SculptSlot, o: { r?: number; rim?: SculptSlot; lames?: number; tilt?: number; flat?: number; cut?: number; rivets?: SculptSlot } = {}) {
    const { r = 1, rim, lames = 0, tilt = 0.35, flat = 1, cut = -0.1, rivets } = o;
    const k = K(s), a = this.w(`upperArm${k}`), R = 0.108 * r * Math.sqrt(this.L.build.arm);
    const bone: BoneSpec = () => [[`clavicle${k}`, 0.55], [`upperArm${k}`, 0.45]];
    const o3: V3 = [a[0] + s * 0.02, a[1] + 0.008, a[2]];
    const dome = minus(ell(R, R * 0.94 * flat, R * 1.06), at(ell(R - 0.013, R * 0.94 * flat - 0.013, R * 1.06 - 0.013), [0, 0, 0]), at(box(1, 0.5, 1, 0), [0, -0.5 + cut * R, 0]));
    this.add(mat, bone, at(dome, o3, 0, 0, s * -tilt), 0);
    const rr = R * Math.sqrt(1 - (cut / 0.94 / flat) ** 2);
    // Raised band and centre ridge, so the plate reads as built armour rather than a plain dome
    const band = both(shell(ell(R, R * 0.94 * flat, R * 1.06), 0.006), at(box(1, 0.007, 1, 0.002), [0, R * 0.36, 0]));
    this.add(rim ?? mat, bone, at(band, o3, 0, 0, s * -tilt), 0);
    this.add(mat, bone, at(both(shell(ell(R, R * 0.94 * flat, R * 1.06), 0.009), at(box(1, R, 0.016, 0.004), [s * R * 0.5, R * (0.36 + cut) * 0.5 + 0.006, 0]), 0.004), o3, 0, 0, s * -tilt), 0);
    if (rim) this.add(rim, bone, at(at(tor(rr, 0.0115), [0, cut * R, 0]), o3, 0, 0, s * -tilt), 0);
    for (let i = 0; i < lames; i++) {
      const q = 0.96 - i * 0.05;
      const l = minus(ell(R * q, R * 0.8, R * q * 1.05), ell(R * q - 0.012, R * 0.8 - 0.004, R * q * 1.05 - 0.012), at(box(1, 0.5, 1, 0), [0, 0.5 + 0.02, 0]), at(box(1, 0.5, 1, 0), [0, -0.5 - R * 0.42, 0]));
      this.add(mat, `upperArm${k}`, at(l, [o3[0] - s * 0.004, o3[1] - R * (0.12 + i * 0.36), o3[2]], 0, 0, s * -tilt * 0.6), 0);
    }
    if (rivets) for (let i = 0; i < 9; i++) { const g = s * (Math.PI / 2 + (i - 4) * 0.34); this.add(rivets, bone, at(at(ell(0.0095), [Math.sin(g) * R * 0.99, R * 0.14, Math.cos(g) * R * 1.05]), o3, 0, 0, s * -tilt), 0); }
    return this;
  }
  bracer(s: Side, mat: SculptSlot, o: { flare?: number; len?: number; rim?: SculptSlot } = {}) {
    const { flare = 0.012, len = 0.13, rim } = o, k = K(s), h = this.w(`hand${k}`), t = this.L.build.arm;
    const r0 = 0.036 * t + 0.008, r1 = 0.046 * t + flare, m = h[1] + 0.03 + len / 2;
    this.add(mat, `forearm${k}`, at(minus(cyl(r0, r1, len / 2, 0.005), cyl(r0 - 0.012, r1 - 0.012, len / 2 + 0.01)), [h[0], m, h[2] - 0.004]), 0);
    const mid = (u: number) => r0 + (r1 - r0) * u, C = (u: number): V3 => [h[0], m + (u - 0.5) * len, h[2] - 0.004];
    this.add(rim ?? mat, `forearm${k}`, any(at(tor(mid(0.06) - 0.002, 0.0055), C(0.06)), at(tor(mid(0.94) - 0.002, 0.0055), C(0.94))), 0);
    this.add('leather', `forearm${k}`, at(cyl(mid(0.4) + 0.0035, mid(0.4) + 0.004, 0.009, 0.002), C(0.4)), 0); this.add('steel', `forearm${k}`, at(minus(box(0.005, 0.015, 0.014, 0.002), box(0.02, 0.008, 0.008, 0.001)), [h[0] + s * (mid(0.4) + 0.004), C(0.4)[1], h[2] - 0.004]), 0);
    for (let i = 0; i < 5; i++) { const a = s * (0.4 + i * 0.6); this.add('brass', `forearm${k}`, at(ell(0.0055), [h[0] + Math.sin(a) * mid(0.76), C(0.76)[1], h[2] - 0.004 + Math.cos(a) * mid(0.76)]), 0); }
    if (rim) this.add(rim, `forearm${k}`, at(tor(r1 - 0.003, 0.0075), [h[0], m + len / 2, h[2] - 0.004]), 0);
    return this;
  }
  greave(s: Side, mat: SculptSlot, o: { knee?: SculptSlot; full?: boolean; gap?: number; t?: number; trim?: SculptSlot } = {}) {
    const k = K(s), e = this.w(`shin${k}`), f = this.w(`foot${k}`), form = this.legForm(s), top = e[1] - 0.045, bot = f[1] + 0.02;
    this.plate(mat, `shin${k}`, form, at(box(0.12, (top - bot) / 2, o.full ? 0.16 : 0.09, 0.02), [e[0], (top + bot) / 2, e[2] + (o.full ? 0 : 0.085)]), o.gap ?? 0.009, o.t ?? 0.012);
    for (const [y, q] of [[top - 0.012, 0.006], [bot + 0.014, 0.005]]) this.plate(o.trim ?? mat, `shin${k}`, form, at(box(0.12, 0.0075, o.full ? 0.16 : 0.09, 0.002), [e[0], y, e[2] + (o.full ? 0 : 0.085)]), (o.gap ?? 0.009) + (o.t ?? 0.012) - 0.003, q + 0.003);
    this.plate(mat, `shin${k}`, form, at(box(0.009, (top - bot) / 2 - 0.02, 0.1, 0.002), [e[0], (top + bot) / 2, e[2] + 0.1]), (o.gap ?? 0.009) + (o.t ?? 0.012) - 0.003, 0.008);
    if (o.knee) this.knee(s, o.knee);
    return this;
  }
  knee(s: Side, mat: SculptSlot, r = 1) {
    const k = K(s), e = this.w(`shin${k}`), t = Math.sqrt(this.L.build.legT) * r * 1.14;
    const bone: BoneSpec = () => [[`shin${k}`, 0.8], [`thigh${k}`, 0.2]];
    this.add(mat, bone, at(blend(0.012, ell(0.05 * t, 0.056 * t, 0.026 * t), at(ell(0.018 * t, 0.034 * t, 0.016), [0, 0, 0.018])), [e[0], e[1] + 0.004, e[2] + 0.05 * t]), 0);
    const o: V3 = [e[0], e[1] + 0.004, e[2] + 0.05 * t];
    // Rolled edge, raised centre plate and bolts
    this.add(mat, bone, at(both(ell(0.056 * t, 0.063 * t, 0.027 * t), minus(at(box(0.2, 0.2, 0.0065, 0.002), [0, 0, 0.006]), ell(0.047 * t, 0.053 * t, 0.2))), o), 0);
    this.add(mat, bone, at(both(ell(0.055 * t, 0.061 * t, 0.031 * t), blend(0.004, at(box(0.02 * t, 0.026 * t, 0.2, 0.006), [0, 0.004, 0]), at(box(0.0045, 0.05 * t, 0.2, 0.001), [0, 0, 0]))), [o[0], o[1], o[2] + 0.009]), 0);
    for (const q of [-1, 1]) for (const y of [-1, 1]) this.add('steel', bone, at(ell(0.0065), [o[0] + q * 0.034 * t, o[1] + y * 0.028 * t, o[2] + 0.017 * t]), 0);
    return this.add('leather', bone, at(any(at(tor(0.054 * t, 0.007), [0, 0.012, 0]), at(tor(0.053 * t, 0.007), [0, -0.018, 0])), [e[0], e[1], e[2] + 0.004]), 0);
  }
  drape(mat: SculptSlot, bone: BoneSpec, o: Partial<DrapeOpts> & { y0: number; y1: number; r0: number; r1: number }) {
    if (bone !== this.tail) return this.add(mat, bone, drape({ c: [0, 0, 0], ...o }), 0, 1);
    const { hipW, waistW } = this.L, off = Math.min(0.045, Math.max(0.006, o.r0 - (o.r0 >= hipW ? hipW : waistW))), sz = o.sz ?? 0.8;
    // Measure the body from outside, all the way round, at a few heights below the waistband
    const N = 8, M = 32, fit: number[][] = [];
    for (let i = 0; i <= N; i++) {
      const y = o.y0 - 0.12 + (i / N) * 0.12;
      fit.push(Array.from({ length: M }, (_, q) => { const a = (q / M) * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a) * sz; let r = 0.45; for (let n = 0; n < 40; n++) r -= this.torso.f(dx * r, y, dz * r) * 0.9; return Math.max(0, r) + off; }));
    }
    const hug = (y: number, a: number) => {
      const u = Math.min(N - 1e-6, Math.max(0, ((y - o.y0 + 0.12) / 0.12) * N)), n = u | 0, v = (((a / (Math.PI * 2)) % 1) + 1) % 1 * M, q = Math.floor(v) % M, w = (q + 1) % M, e = v - Math.floor(v);
      return mix(mix(fit[n][q], fit[n][w], e), mix(fit[n + 1][q], fit[n + 1][w], e), u - n);
    };
    return this.add(mat, bone, drape({ c: [0, 0, 0], ...o, r0: o.r0 + 0.014, r1: o.r1 + 0.014, hug }), 0, 1);
  }
  strap(mat: SculptSlot, s: Side, t = 0.011, w = 0.018) {
    const c = this.w('chest'), H = this.L.torsoH;
    return this.plate(mat, this.body, this.torso, at(box(w, 0.42 * H + 0.12, 0.5, 0), [0, c[1] + 0.02, 0], 0, 0, s * 0.72), 0.018, t);
  }
  rivets(mat: SculptSlot, bone: BoneSpec, pts: V3[], r = 0.007) { for (const p of pts) this.add(mat, bone, at(ell(r), p), 0); return this; }
  chain(mat: SculptSlot, bone: BoneSpec, pts: V3[], r = 0.011) {
    let n = 0; for (let i = 1; i < pts.length; i++) n += Math.hypot(...pts[i].map((v, q) => v - pts[i - 1][q]));
    const c = Math.max(3, Math.round(n / (r * 1.55)));
    for (let i = 0; i <= c; i++) {
      const u = (i / c) * (pts.length - 1), j = Math.min(pts.length - 2, u | 0), a = pts[j], b = pts[j + 1];
      const d = b.map((v, q) => v - a[q]);
      this.add(mat, bone, at(at(tor(r, r * 0.34), [0, 0, 0], i % 2 ? Math.PI / 2 : 0, 0, 0), a.map((v, q) => mix(v, b[q], u - j)) as V3, 0, Math.atan2(-d[2], d[0]), Math.atan2(d[1], Math.hypot(d[0], d[2]))), 0);
    }
    return this;
  }
  bottle(mat: SculptSlot, bone: BoneSpec, o: V3, s = 1, rz = 0) {
    this.add(mat, bone, at(lathe([[0, -0.04], [0.018, -0.038], [0.021, 0.008], [0.009, 0.022], [0.009, 0.034], [0, 0.034]]), o, 0, 0, rz, s), 0);
    return this.add('brass', bone, at(at(cyl(0.011, 0.011, 0.007), [0, 0.037, 0]), o, 0, 0, rz, s), 0);
  }

  /** Smaller kit that hangs from the belt or straps to a leg. */
  grenade(ang: number, y = -0.02, mat: SculptSlot = 'plate2', s = 1.15) {
    const Y = this.w('pelvis')[1] + y, o = 0.045 * s;
    this.add(mat, 'pelvis', this.on(minus(ell(0.026 * s, 0.031 * s, 0.026 * s), ...[-1, 0, 1].map((i) => at(tor(0.027 * s, 0.003), [0, i * 0.013 * s, 0]))), ang, Y, o), 0);
    this.add('steel', 'pelvis', this.on(any(at(cyl(0.01 * s, 0.01 * s, 0.012 * s), [0, 0.036 * s, 0]), at(box(0.006, 0.022 * s, 0.004, 0.002), [0.013 * s, 0.026 * s, 0.018 * s], 0.2)), ang, Y, o), 0);
    return this.add('brass', 'pelvis', this.on(at(tor(0.011 * s, 0.003), [-0.018 * s, 0.04 * s, 0], Math.PI / 2), ang, Y, o), 0);
  }
  skull(bone: BoneSpec, o: V3, s = 1, ry = 0) {
    this.add('pale', bone, at(minus(blend(0.008, ell(0.026, 0.026, 0.03), at(box(0.014, 0.014, 0.014, 0.005), [0, -0.024, 0.012])), ...[-1, 1].map((q) => at(ell(0.0085, 0.009, 0.012), [q * 0.011, -0.003, 0.028])), at(ell(0.004, 0.006, 0.01), [0, -0.013, 0.028]), ...[-1, 0, 1].map((q) => at(box(0.0014, 0.007, 0.01, 0.0005), [q * 0.007, -0.031, 0.026]))), o, 0, ry, 0, s), 0);
    return this;
  }
  /** Trophy skull hung on the belt. */
  trophy(ang: number, y = -0.04, s = 1.2) {
    const q = this.on(ell(0.001), ang, this.w('pelvis')[1] + y, 0.055), m = q.lo.map((v, i) => (v + q.hi[i]) / 2) as V3;
    this.add('leather', 'pelvis', cap([m[0], m[1] + 0.02, m[2]], [m[0], m[1] + 0.07, m[2]], 0.004), 0);
    return this.skull('pelvis', m, s, ang);
  }
  /** Pocket on the outside of a thigh. */
  pocket(s: Side, mat: SculptSlot, dy = -0.15, q = 1) {
    const k = K(s), T = `thigh${k}` as SculptBone, a = this.w(T), f = this.legForm(s);
    this.plate(mat, T, f, at(box(0.08, 0.042 * q, 0.036 * q, 0.008), [a[0] + s * 0.09, a[1] + dy, 0.012]), 0.004, 0.017);
    this.plate(mat, T, f, at(box(0.08, 0.013 * q, 0.04 * q, 0.004), [a[0] + s * 0.09, a[1] + dy + 0.034 * q, 0.012]), 0.004, 0.023);
    return this.plate('leather', T, f, at(box(0.2, 0.007, 0.2, 0), [a[0], a[1] + dy + 0.004, 0]), 0.002, 0.011);
  }
  /** Knife sheathed against the calf. */
  bootKnife(s: Side) {
    const k = K(s), e = this.w(`shin${k}`), x = e[0] + s * (0.052 * this.L.build.legT + 0.012), S = `shin${k}` as SculptBone;
    this.add('leather', S, at(box(0.009, 0.05, 0.017, 0.005), [x, e[1] - 0.13, 0]), 0);
    this.add('dark', S, at(cap([0, 0, 0], [0, 0.05, 0], 0.0095), [x, e[1] - 0.072, 0]), 0);
    return this.add('steel', S, at(any(box(0.01, 0.005, 0.02, 0.002), at(ell(0.011), [0, 0.056, 0])), [x, e[1] - 0.077, 0]), 0);
  }
  keys(ang: number) {
    const Y = this.w('pelvis')[1];
    this.add('steel', 'pelvis', this.on(at(tor(0.021, 0.004), [0, 0, 0], Math.PI / 2), ang, Y + 0.006, 0.05), 0);
    for (let i = -1; i < 2; i++) this.add('brass', 'pelvis', this.on(at(any(at(tor(0.008, 0.003), [0, 0, 0], Math.PI / 2), at(box(0.003, 0.016, 0.003, 0.001), [0, -0.021, 0]), at(box(0.007, 0.003, 0.003, 0.001), [0.004, -0.033, 0])), [i * 0.014, -0.027, 0], 0, 0, i * 0.25), ang, Y + 0.006, 0.052), 0);
    return this;
  }

  // ---- heads ----
  P(x: number, y: number, z: number): V3 { return [this.C[0] + x * this.hs, this.C[1] + y * this.hs, this.C[2] + z * this.hs]; }
  h(mat: SculptSlot, p: Prim, o: V3 = [0, 0, 0], rx = 0, ry = 0, rz = 0, k = 0) { return this.add(mat, 'head', at(p, this.P(...o), rx, ry, rz, this.hs), k); }
  face(o: { fem?: boolean; jaw?: number; brow?: number; gaunt?: number; ears?: boolean; eyes?: boolean; mouth?: number } = {}) {
    const { fem = false, jaw = 1, brow = 1, gaunt = 0, ears = true, eyes = true, mouth = 1 } = o, S = 'skin' as const;
    const hd = (p: Prim, c: V3, k = 0.03, rx = 0, ry = 0, rz = 0) => this.h(S, p, c, rx, ry, rz, k * this.hs);
    hd(ell(0.091, 0.1, 0.106), [0, 0.034, -0.014]);
    hd(ell(0.07 * jaw, 0.066, 0.066), [0, -0.046, 0.026], 0.04);
    hd(ell(0.034 * jaw, 0.024, 0.026), [0, fem ? -0.094 : -0.096, 0.07], 0.034);
    if (!fem) for (const s of [-1, 1]) hd(ell(0.024 * jaw, 0.032, 0.036), [s * 0.054 * jaw, -0.062, 0.02], 0.03);
    for (const s of [-1, 1]) hd(ell(0.026, 0.017 + gaunt * 0.002, 0.026), [s * 0.054, -0.014, 0.066], 0.026);
    hd(cap([-0.052, 0.034, 0.074], [0, 0.028, 0.095], 0.013 * brow), [0, 0, 0], 0.022);
    hd(cap([0.052, 0.034, 0.074], [0, 0.028, 0.095], 0.013 * brow), [0, 0, 0], 0.022);
    if (gaunt) for (const s of [-1, 1]) this.cut(S, at(ell(0.018, 0.03, 0.02), this.P(s * 0.078, -0.052, 0.062), 0, 0, 0, this.hs * gaunt));
    if (eyes) for (const s of [-1, 1]) {
      this.cut(S, at(ell(0.0195, 0.0098, 0.02), this.P(s * 0.036, 0.008, 0.096), 0, s * 0.25, s * 0.1, this.hs));
      this.h('pale', ell(0.0165, 0.0145, 0.014), [s * 0.036, 0.007, 0.0765]);
      this.h('dark', ell(0.0078, 0.0088, 0.0048), [s * 0.0345, 0.007, 0.0895]);
      this.add(S, 'head', at(cap([-0.02, -0.003, 0], [0.02, 0.001, 0], 0.0076), this.P(s * 0.036, 0.0148, 0.0892), 0, s * 0.32, s * 0.12, this.hs), 0.004);
      this.add(S, 'head', at(cap([-0.017, 0, 0], [0.017, 0, 0], 0.0045), this.P(s * 0.036, -0.0055, 0.0875), 0, s * 0.32, s * -0.08, this.hs), 0.004);
    }
    hd(cap([0, 0.022, 0.092], [0, -0.022, 0.116], fem ? 0.0075 : 0.0095, fem ? 0.0105 : 0.0145), [0, 0, 0], 0.014);
    for (const s of [-1, 1]) hd(ell(0.0085, 0.0075, 0.009), [s * 0.0125, -0.0265, 0.1], 0.007);
    if (mouth) {
      hd(cap([-0.022 * mouth, -0.055, 0.086], [0.022 * mouth, -0.055, 0.086], fem ? 0.0088 : 0.0075), [0, 0, 0], 0.01);
      hd(cap([-0.018 * mouth, -0.068, 0.085], [0.018 * mouth, -0.068, 0.085], fem ? 0.0095 : 0.008), [0, 0, 0], 0.01);
      for (const s of [-1, 1]) this.cut(S, at(cap([0, -0.0605, 0.106], [s * 0.021 * mouth, -0.063, 0.096], 0.0027, 0.0016), this.C, 0, 0, 0, this.hs));
    }
    if (!fem && mouth) for (const s of [-1, 1]) this.cut(S, at(cap([s * 0.02, -0.03, 0.1], [s * 0.034, -0.062, 0.084], 0.0022, 0.0016), this.C, 0, 0, 0, this.hs));
    if (!fem) for (const y of [0.056, 0.068]) this.cut(S, at(cap([-0.03, y, 0.0935 - (y - 0.056) * 0.35], [0.03, y, 0.0935 - (y - 0.056) * 0.35], 0.0019), this.C, 0, 0, 0, this.hs));
    if (ears) for (const s of [-1, 1]) {
      hd(blend(0.006, at(tor(0.018, 0.006), [0, 0, 0], 0, 0, 1.45), ell(0.005, 0.017, 0.012), at(ell(0.007, 0.01, 0.008), [0, -0.018, 0.004])), [s * 0.093, 0.002, -0.004], 0.006, 0, s * 0.35);
    }
    return this;
  }
  brows(mat: SculptSlot = 'hair', t = 1) { for (const s of [-1, 1]) this.h(mat, cap([s * 0.018, 0.034, 0.098], [s * 0.058, 0.044, 0.08], 0.0065 * t, 0.0045 * t)); return this; }
  /** Overlapping tapered locks. Points are in head units around the skull centre. */
  lock(mat: SculptSlot, pts: V3[], r0 = 0.02, r1 = 0.004) { return this.add(mat, 'head', at(tube(pts, r0, r1, 12, (t) => 1 + 0.25 * Math.sin(t * Math.PI)), this.C, 0, 0, 0, this.hs), 0.004 * this.hs); }
  scalp(mat: SculptSlot, o = 0.008, line = 0.05) { return this.add(mat, 'head', at(both(ell(0.091 + o, 0.1 + o, 0.106 + o), at(box(0.3, 0.2, 0.3, 0), [0, 0.2 + line, -0.03], -0.55)), this.P(0, 0.034, -0.014), 0, 0, 0, this.hs), 0.006); }
}
