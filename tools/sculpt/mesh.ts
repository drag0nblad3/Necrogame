import { MeshoptSimplifier } from 'meshoptimizer';
import { SCULPT_BONES, SCULPT_SLOTS, type V3 } from '../../src/engine/sculptLayout';
import { clamp, smin, type Part } from './sdf';

export interface Baked { pos: number[]; nor: number[]; ao: number[]; edge: number[]; slot: number[]; bi: number[]; bw: number[]; idx: number[] }
const B = 8;
const FAR = 0.05;

/** Buckets parts into coarse cells so distance queries only touch nearby parts. */
class Field {
  cells = new Map<number, Part[]>();
  constructor(public parts: Part[], private s = 0.06) {
    for (const p of parts) {
      const a = p.p.lo.map((v) => Math.floor((v - FAR) / s)), b = p.p.hi.map((v) => Math.floor((v + FAR) / s));
      for (let i = a[0]; i <= b[0]; i++) for (let j = a[1]; j <= b[1]; j++) for (let k = a[2]; k <= b[2]; k++) {
        const key = this.key(i, j, k); const l = this.cells.get(key);
        if (l) l.push(p); else this.cells.set(key, [p]);
      }
    }
  }
  key(i: number, j: number, k: number) { return (i + 512) * 1048576 + (j + 512) * 1024 + (k + 512); }
  near(x: number, y: number, z: number) { return this.cells.get(this.key(Math.floor(x / this.s), Math.floor(y / this.s), Math.floor(z / this.s))) ?? []; }
  d(x: number, y: number, z: number) { return evalParts(this.near(x, y, z), x, y, z); }
}
function evalParts(l: Part[], x: number, y: number, z: number) {
  let d = FAR;
  for (const p of l) if (!p.cut) d = smin(d, p.p.f(x, y, z), p.k);
  for (const p of l) if (p.cut) d = -smin(-d, p.p.f(x, y, z), 0.003);
  return d;
}

function mergeWeights(parts: Part[], x: number, y: number, z: number): Array<[number, number]> {
  const acc = new Map<number, number>();
  let best = 1e9;
  const ds = parts.filter((p) => !p.cut).map((p) => { const d = p.p.f(x, y, z); if (d < best) best = d; return [p, d] as const; });
  for (const [p, d] of ds) {
    const w = Math.exp(-(d - best) / Math.max(0.002, p.k * 0.15));
    if (w < 0.02) continue;
    const spec = typeof p.bone === 'function' ? p.bone(x, y, z) : ([[p.bone, 1]] as const);
    for (const [b, bw] of spec) { const i = SCULPT_BONES.indexOf(b); acc.set(i, (acc.get(i) ?? 0) + bw * w); }
  }
  const l = [...acc].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const s = l.reduce((t, e) => t + e[1], 0) || 1;
  return l.map(([i, w]) => [i, w / s]);
}

/** Surface nets per paint slot, then hidden-surface removal, baked shading and decimation. */
export async function bake(parts: Part[], cell: number, target: number, rigged = true): Promise<Baked[]> {
  await MeshoptSimplifier.ready;
  const bySlot = new Map<string, Part[]>();
  for (const p of parts) { const key = p.mat + (p.loose ?? ''); bySlot.set(key, [...(bySlot.get(key) ?? []), p]); }
  const fields = new Map([...bySlot].map(([m, l]) => [m, new Field(l)]));
  const solid = (x: number, y: number, z: number) => { let d = FAR; for (const f of fields.values()) d = Math.min(d, f.d(x, y, z)); return d; };
  const full: Baked = { pos: [], nor: [], ao: [], edge: [], slot: [], bi: [], bw: [], idx: [] };

  for (const [key, list] of bySlot) {
    const own = fields.get(key)!, mat = list[0].mat;
    const solids = list.filter((p) => !p.cut);
    if (!solids.length) continue;
    const pad = cell * 3;
    const lo = [0, 1, 2].map((i) => Math.min(...solids.map((p) => p.p.lo[i])) - pad);
    const hi = [0, 1, 2].map((i) => Math.max(...solids.map((p) => p.p.hi[i])) + pad);
    const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / cell / B) * B + 1);
    const g = new Float32Array(n[0] * n[1] * n[2]).fill(FAR);
    const I = (i: number, j: number, k: number) => (k * n[1] + j) * n[0] + i;
    const size = B * cell;
    for (let bk = 0; bk < n[2] - 1; bk += B) for (let bj = 0; bj < n[1] - 1; bj += B) for (let bi = 0; bi < n[0] - 1; bi += B) {
      const a = [lo[0] + bi * cell, lo[1] + bj * cell, lo[2] + bk * cell];
      const l = list.filter((p) => { const m = p.k + cell * 2; for (let q = 0; q < 3; q++) if (p.p.hi[q] + m < a[q] || p.p.lo[q] - m > a[q] + size) return false; return true; });
      if (!l.some((p) => !p.cut)) continue;
      for (let k = 0; k <= B; k++) for (let j = 0; j <= B; j++) for (let i = 0; i <= B; i++)
        g[I(bi + i, bj + j, bk + k)] = evalParts(l, a[0] + i * cell, a[1] + j * cell, a[2] + k * cell);
    }
    const vid = new Map<number, number>();
    const P: number[] = [], T: number[] = [];
    const corner = new Float64Array(8);
    for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
      let mask = 0;
      for (let c = 0; c < 8; c++) { corner[c] = g[I(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]; if (corner[c] < 0) mask |= 1 << c; }
      if (mask === 0 || mask === 255) continue;
      let sx = 0, sy = 0, sz = 0, cnt = 0;
      for (let c = 0; c < 8; c++) for (const ax of [1, 2, 4]) {
        if (c & ax) continue;
        const a = corner[c], b = corner[c | ax];
        if (a < 0 === b < 0) continue;
        const t = a / (a - b);
        sx += (c & 1) + (ax === 1 ? t : 0); sy += ((c >> 1) & 1) + (ax === 2 ? t : 0); sz += (c >> 2) + (ax === 4 ? t : 0); cnt++;
      }
      vid.set(I(i, j, k), P.length / 3);
      P.push(lo[0] + (i + sx / cnt) * cell, lo[1] + (j + sy / cnt) * cell, lo[2] + (k + sz / cnt) * cell);
    }
    const step = [1, n[0], n[0] * n[1]];
    for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
      const o = I(i, j, k), a = g[o];
      for (let ax = 0; ax < 3; ax++) {
        const b = g[o + step[ax]];
        if (a < 0 === b < 0) continue;
        const u = step[(ax + 1) % 3], v = step[(ax + 2) % 3];
        const q = [vid.get(o - u - v), vid.get(o - v), vid.get(o), vid.get(o - u)];
        if (q.some((e) => e === undefined)) continue;
        const [p0, p1, p2, p3] = q as number[];
        if (a < 0) T.push(p0, p1, p2, p0, p2, p3); else T.push(p0, p2, p1, p0, p3, p2);
      }
    }
    const h = cell * 0.5, N = P.length / 3;
    // Relax the grid stair-steps along thin rims; the projection below pulls vertices back onto the surface
    for (let pass = 0; pass < 3; pass++) {
      const sum = new Float64Array(N * 3), num = new Uint16Array(N);
      for (let t = 0; t < T.length; t += 3) for (let c = 0; c < 3; c++) {
        const a = T[t + c], b = T[t + ((c + 1) % 3)];
        for (let q = 0; q < 3; q++) { sum[a * 3 + q] += P[b * 3 + q]; sum[b * 3 + q] += P[a * 3 + q]; }
        num[a]++; num[b]++;
      }
      for (let v = 0; v < N; v++) if (num[v]) for (let q = 0; q < 3; q++) P[v * 3 + q] += (sum[v * 3 + q] / num[v] - P[v * 3 + q]) * 0.5;
    }
    const nor = new Float32Array(N * 3), hidden = new Uint8Array(N);
    const others = [...fields].filter(([m]) => m !== key).map(([, f]) => f);
    for (let v = 0; v < N; v++) {
      let x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
      const l = own.near(x, y, z);
      const grad = () => {
        const gx = evalParts(l, x + h, y, z) - evalParts(l, x - h, y, z), gy = evalParts(l, x, y + h, z) - evalParts(l, x, y - h, z), gz = evalParts(l, x, y, z + h) - evalParts(l, x, y, z - h);
        const m = Math.hypot(gx, gy, gz) || 1; return [gx / m, gy / m, gz / m, m / (2 * h)];
      };
      const g0 = grad(), d = clamp(evalParts(l, x, y, z) / Math.max(0.5, g0[3]), -cell * 0.5, cell * 0.5);
      x -= g0[0] * d; y -= g0[1] * d; z -= g0[2] * d;
      const g1 = grad();
      P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z;
      nor.set(g1.slice(0, 3), v * 3);
      for (const f of others) if (f.d(x, y, z) < -cell * 0.9) { hidden[v] = 1; break; }
    }
    const keep: number[] = [];
    for (let t = 0; t < T.length; t += 3) if (!(hidden[T[t]] && hidden[T[t + 1]] && hidden[T[t + 2]])) keep.push(T[t], T[t + 1], T[t + 2]);
    const base = full.pos.length / 3, map = new Map<number, number>();
    for (const v of keep) {
      if (!map.has(v)) {
        map.set(v, base + map.size);
        const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], nx = nor[v * 3], ny = nor[v * 3 + 1], nz = nor[v * 3 + 2];
        let occ = 0;
        for (const [e, w] of [[0.008, 0.9], [0.018, 0.6], [0.036, 0.45]]) occ += w * clamp((e - solid(x + nx * e, y + ny * e, z + nz * e)) / e);
        const c = 0.007, l = own.near(x, y, z);
        const lap = (evalParts(l, x + c, y, z) + evalParts(l, x - c, y, z) + evalParts(l, x, y + c, z) + evalParts(l, x, y - c, z) + evalParts(l, x, y, z + c) + evalParts(l, x, y, z - c)) / c;
        full.pos.push(x, y, z); full.nor.push(nx, ny, nz);
        full.ao.push(clamp(1 - occ * 0.62)); full.edge.push(clamp((lap - 0.35) / 1.1)); full.slot.push(SCULPT_SLOTS.indexOf(mat));
        if (rigged) { const w = mergeWeights(l, x, y, z); for (let q = 0; q < 4; q++) { full.bi.push(w[q]?.[0] ?? 0); full.bw.push(w[q]?.[1] ?? 0); } }
      }
      full.idx.push(map.get(v)!);
    }
  }
  // Three levels of detail, each simplified from the full sculpt
  const nv = full.pos.length / 3, attr = new Float32Array(nv * 5);
  for (let v = 0; v < nv; v++) attr.set([full.nor[v * 3], full.nor[v * 3 + 1], full.nor[v * 3 + 2], full.ao[v], full.edge[v]], v * 5);
  const out: Baked[] = [];
  for (const f of [1, 0.45, 0.16]) {
    const want = Math.min(full.idx.length, Math.round(target * f) * 3);
    const [idx] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(full.idx), new Float32Array(full.pos), 3, attr, 5, [0.35, 0.35, 0.35, 0.25, 0.12], null, want, 1);
    const m = new Map<number, number>(), o: Baked = { pos: [], nor: [], ao: [], edge: [], slot: [], bi: [], bw: [], idx: [] };
    for (const v of idx) {
      if (!m.has(v)) {
        m.set(v, m.size);
        o.pos.push(...full.pos.slice(v * 3, v * 3 + 3)); o.nor.push(...full.nor.slice(v * 3, v * 3 + 3));
        o.ao.push(full.ao[v]); o.edge.push(full.edge[v]); o.slot.push(full.slot[v]);
        if (rigged) { o.bi.push(...full.bi.slice(v * 4, v * 4 + 4)); o.bw.push(...full.bw.slice(v * 4, v * 4 + 4)); }
      }
      o.idx.push(m.get(v)!);
    }
    out.push(o);
  }
  return out;
}

export type Lod = Baked;
export type Bounds = { lo: V3; hi: V3 };
