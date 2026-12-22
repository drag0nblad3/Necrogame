import type { SculptBone, SculptSlot, V3 } from '../../src/engine/sculptLayout';

export type Fn = (x: number, y: number, z: number) => number;
/** A solid described by signed distance (negative inside) and the box that contains it. */
export interface Prim { f: Fn; lo: V3; hi: V3 }
export type Weights = Array<[SculptBone, number]>;
export type BoneSpec = SculptBone | ((x: number, y: number, z: number) => Weights);
export interface Part { p: Prim; mat: SculptSlot; bone: BoneSpec; k: number; cut?: boolean; /** Loose cloth is meshed apart so it never fuses with the body. */ loose?: number }

const { min, max, abs, sqrt, hypot, cos, sin, atan2, PI } = Math;
export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const smin = (a: number, b: number, k: number) => {
  if (k <= 0) return min(a, b);
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - h * h * k * 0.25;
};

const sym = (x: number, y: number, z: number): Pick<Prim, 'lo' | 'hi'> => ({ lo: [-x, -y, -z], hi: [x, y, z] });

export const ell = (a: number, b = a, c = a): Prim => ({
  f: (x, y, z) => {
    const k0 = hypot(x / a, y / b, z / c);
    const k1 = hypot(x / (a * a), y / (b * b), z / (c * c));
    return k1 < 1e-6 ? -min(a, b, c) : (k0 * (k0 - 1)) / k1;
  }, ...sym(a, b, c),
});
/** Box from half sizes, with rounded edges. */
export const box = (a: number, b: number, c: number, r = 0.005): Prim => ({
  f: (x, y, z) => {
    const qx = abs(x) - a + r, qy = abs(y) - b + r, qz = abs(z) - c + r;
    return hypot(max(qx, 0), max(qy, 0), max(qz, 0)) + min(max(qx, qy, qz), 0) - r;
  }, ...sym(a, b, c),
});
/** Cylinder or cone on the Y axis; h is half the height. */
export const cyl = (r0: number, r1: number, h: number, r = 0.003): Prim => {
  const c = cos(atan2(abs(r0 - r1), 2 * h));
  return {
    f: (x, y, z) => {
      const R = mix(r0, r1, clamp((y + h) / (2 * h)));
      const dx = (hypot(x, z) - R) * c + r, dy = abs(y) - h + r;
      return min(max(dx, dy), 0) + hypot(max(dx, 0), max(dy, 0)) - r;
    }, ...sym(max(r0, r1), h, max(r0, r1)),
  };
};
export const tor = (R: number, r: number): Prim => ({ f: (x, y, z) => hypot(hypot(x, z) - R, y) - r, ...sym(R + r, r, R + r) });
export const cap = (a: V3, b: V3, ra: number, rb = ra): Prim => {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const L = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1e-9;
  const m = max(ra, rb);
  return {
    f: (x, y, z) => {
      const px = x - a[0], py = y - a[1], pz = z - a[2];
      const t = clamp((px * d[0] + py * d[1] + pz * d[2]) / L);
      return hypot(px - d[0] * t, py - d[1] * t, pz - d[2] * t) - mix(ra, rb, t);
    },
    lo: [0, 1, 2].map((i) => min(a[i], b[i]) - m) as V3,
    hi: [0, 1, 2].map((i) => max(a[i], b[i]) + m) as V3,
  };
};
/** Smooth tube through control points. */
export const tube = (pts: V3[], r0: number, r1 = r0, n = 14, bulge?: (t: number) => number): Prim => {
  const at = (t: number): V3 => {
    const s = clamp(t) * (pts.length - 1), i = min(pts.length - 2, s | 0), u = s - i;
    const P = (j: number) => pts[clamp(j, 0, pts.length - 1)];
    return [0, 1, 2].map((c) => {
      const p0 = P(i - 1)[c], p1 = P(i)[c], p2 = P(i + 1)[c], p3 = P(i + 2)[c];
      return 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u ** 3);
    }) as V3;
  };
  const rad = (t: number) => mix(r0, r1, t) * (bulge ? bulge(t) : 1);
  const segs: Prim[] = [];
  for (let i = 0; i < n; i++) segs.push(cap(at(i / n), at((i + 1) / n), rad(i / n), rad((i + 1) / n)));
  return any(...segs);
};
/** Solid of revolution from a closed profile of [radius, y] points. */
export const lathe = (pts: Array<[number, number]>, sz = 1): Prim => {
  const R = max(...pts.map((p) => p[0])), ys = pts.map((p) => p[1]);
  return {
    f: (x, y, z) => {
      const px = hypot(x, z / sz);
      let d = 1e9, s = 1;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [vx, vy] = pts[i], [wx, wy] = pts[j];
        const ex = wx - vx, ey = wy - vy, qx = px - vx, qy = y - vy;
        const t = clamp((qx * ex + qy * ey) / (ex * ex + ey * ey || 1e-9));
        d = min(d, (qx - ex * t) ** 2 + (qy - ey * t) ** 2);
        const c1 = y >= vy, c2 = y < wy, c3 = ex * qy > ey * qx;
        if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
      }
      return s * sqrt(d) * min(1, sz);
    }, lo: [-R, min(...ys), -R * sz], hi: [R, max(...ys), R * sz],
  };
};

export const any = (...ps: Prim[]): Prim => blend(0, ...ps);
export const blend = (k: number, ...ps: Prim[]): Prim => ({
  f: (x, y, z) => { let d = 1e9; for (const p of ps) d = smin(d, p.f(x, y, z), k); return d; },
  lo: [0, 1, 2].map((i) => min(...ps.map((p) => p.lo[i]))) as V3,
  hi: [0, 1, 2].map((i) => max(...ps.map((p) => p.hi[i]))) as V3,
});
export const both = (a: Prim, b: Prim, r = 0.006): Prim => ({
  f: (x, y, z) => -smin(-a.f(x, y, z), -b.f(x, y, z), r),
  lo: [0, 1, 2].map((i) => max(a.lo[i], b.lo[i])) as V3, hi: [0, 1, 2].map((i) => min(a.hi[i], b.hi[i])) as V3,
});
export const minus = (a: Prim, ...bs: Prim[]): Prim => ({
  f: (x, y, z) => { let d = a.f(x, y, z); for (const q of bs) d = -smin(-d, q.f(x, y, z), 0.003); return d; }, lo: a.lo, hi: a.hi,
});
export const grow = (a: Prim, r: number): Prim => ({
  f: (x, y, z) => a.f(x, y, z) - r, lo: a.lo.map((v) => v - r) as V3, hi: a.hi.map((v) => v + r) as V3,
});
/** Hollow skin between a surface and `t` outside it. */
export const shell = (a: Prim, t: number): Prim => { const g = grow(a, t / 2); return { ...grow(a, t), f: (x, y, z) => abs(g.f(x, y, z)) - t / 2 }; };
export const at = (p: Prim, o: V3, rx = 0, ry = 0, rz = 0, s = 1): Prim => {
  const [cx, sx, cy, sy, cz, sz] = [cos(rx), sin(rx), cos(ry), sin(ry), cos(rz), sin(rz)];
  // R = Ry * Rx * Rz
  const m = [
    cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx,
    cx * sz, cx * cz, -sx,
    -sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx,
  ];
  const lo: V3 = [1e9, 1e9, 1e9], hi: V3 = [-1e9, -1e9, -1e9];
  for (let i = 0; i < 8; i++) {
    const c = [i & 1 ? p.hi[0] : p.lo[0], i & 2 ? p.hi[1] : p.lo[1], i & 4 ? p.hi[2] : p.lo[2]];
    for (let r = 0; r < 3; r++) {
      const v = o[r] + s * (m[r * 3] * c[0] + m[r * 3 + 1] * c[1] + m[r * 3 + 2] * c[2]);
      lo[r] = min(lo[r], v); hi[r] = max(hi[r], v);
    }
  }
  return {
    f: (x, y, z) => {
      const a = (x - o[0]) / s, b = (y - o[1]) / s, c = (z - o[2]) / s;
      return s * p.f(m[0] * a + m[3] * b + m[6] * c, m[1] * a + m[4] * b + m[7] * c, m[2] * a + m[5] * b + m[8] * c);
    }, lo, hi,
  };
};

export interface DrapeOpts {
  c: V3; y0: number; y1: number; r0: number; r1: number; sz?: number; curve?: number;
  folds?: number; amp?: number; th?: number; from?: number; to?: number; hem?: (a: number) => number; phase?: number;
  /** Radius that the top 12 cm should follow, so skirts gather at the waist instead of standing off it. */
  hug?: (y: number, a: number) => number;
}
/** Hanging cloth: a flared sheet with folds. Angle 0 faces front (+Z), positive towards +X. */
export const drape = (o: DrapeOpts): Prim => {
  const { c, y0, y1, r0, r1, sz = 0.8, curve = 1, folds = 9, amp = 0.012, th = 0.008, from = -PI, to = PI, hem, phase = 0, hug } = o;
  const R = max(r0, r1) + amp + th + 0.01, low = min(y0, y1) - 0.08;
  const mid = (from + to) / 2, half = (to - from) / 2;
  return {
    f: (x, y, z) => {
      const px = x - c[0], pz = (z - c[2]) / sz, r = hypot(px, pz), a = atan2(px, pz);
      const t = clamp((y0 - y) / (y0 - y1));
      const fold = (sin(a * folds + phase) + 0.45 * sin(a * folds * 1.9 + 1.3 + phase)) * amp * t;
      let base = mix(r0, r1, t ** curve);
      if (hug) { const w = clamp((y - y0 + 0.12) / 0.12); base = mix(base, hug(y, a), w * w * (3 - 2 * w)); }
      const d = (abs(r - base - fold) - th * (1 - 0.35 * t)) * 0.7;
      const bot = y1 + (hem ? hem(a) : 0) - y, top = y - y0;
      let da = abs(((a - mid + PI * 3) % (PI * 2)) - PI) - half;
      da = half >= PI ? -1 : da * r;
      return max(d, bot * 0.8, top, da * 0.8);
    }, lo: [c[0] - R, low, c[2] - R * sz], hi: [c[0] + R, y0, c[2] + R * sz],
  };
};
