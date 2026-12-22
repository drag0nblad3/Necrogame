import { mkdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { MeshoptEncoder } from 'meshoptimizer';
import { bake, type Baked } from './mesh';
import { HOUSE_SCULPTS } from './houses';
import { BRUTE_SCULPTS } from './brutes';
import { creatureSculpts } from './creatures';
import { weaponSculpts } from './weapons';
import type { Module } from './kit';

/** File layout: u32 header length, JSON header, then meshopt-encoded vertex and index buffers, all gzipped. */
function pack(entries: Array<{ name: string; lods: Baked[]; rigged: boolean }>): Buffer {
  const head: unknown[] = [], chunks: Buffer[] = [];
  let off = 0;
  for (const e of entries) {
    const all = e.lods.flatMap((l) => l.pos);
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    all.forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3], v); hi[i % 3] = Math.max(hi[i % 3], v); });
    const span = hi.map((v, i) => v - lo[i] || 1);
    const lods = e.lods.map((l) => {
      const n = l.pos.length / 3, stride = e.rigged ? 20 : 12, b = Buffer.alloc(n * stride);
      if (n > 65535) throw new Error(`${e.name}: too many vertices`);
      for (let v = 0; v < n; v++) {
        const o = v * stride;
        for (let c = 0; c < 3; c++) { b.writeUInt16LE(Math.round(((l.pos[v * 3 + c] - lo[c]) / span[c]) * 65535), o + c * 2); b.writeInt8(Math.round(l.nor[v * 3 + c] * 127), o + 6 + c); }
        b[o + 9] = l.slot[v]; b[o + 10] = Math.round(l.ao[v] * 255); b[o + 11] = Math.round(l.edge[v] * 255);
        if (e.rigged) {
          const w = [0, 1, 2, 3].map((q) => Math.round(l.bw[v * 4 + q] * 255)); w[0] += 255 - w.reduce((a, c) => a + c, 0);
          for (let q = 0; q < 4; q++) { b[o + 12 + q] = l.bi[v * 4 + q]; b[o + 16 + q] = w[q]; }
        }
      }
      // Reordering for the vertex cache also makes neighbouring data similar, so it packs far smaller
      const order = new Uint32Array(l.idx), [remap] = MeshoptEncoder.reorderMesh(order, true, true), sorted = new Uint8Array(b.length);
      for (let v = 0; v < n; v++) sorted.set(b.subarray(v * stride, (v + 1) * stride), remap[v] * stride);
      const vb = MeshoptEncoder.encodeVertexBuffer(sorted, n, stride);
      const ib = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(new Uint16Array(order).buffer), order.length, 2);
      const r = { off, n, i: order.length, vb: vb.length, ib: ib.length };
      off += vb.length + ib.length; chunks.push(Buffer.from(vb), Buffer.from(ib)); return r;
    });
    head.push({ name: e.name, lo, span, rigged: e.rigged, lods });
  }
  let json = JSON.stringify(head); while ((json.length + 4) % 4) json += ' ';
  const len = Buffer.alloc(4); len.writeUInt32LE(json.length);
  return gzipSync(Buffer.concat([len, Buffer.from(json), ...chunks]), { level: 9 });
}

await MeshoptEncoder.ready;
const out = new URL('../../src/engine/sculpts/', import.meta.url);
mkdirSync(out, { recursive: true });
const want = process.argv.slice(2);
const jobs: Record<string, () => { modules: Module[]; rigged: boolean }> = { weapons: () => ({ modules: weaponSculpts(), rigged: false }), creatures: () => ({ modules: creatureSculpts(), rigged: false }) };
for (const [k, f] of Object.entries({ ...HOUSE_SCULPTS, ...BRUTE_SCULPTS })) jobs[k] = () => ({ modules: f().modules, rigged: true });
for (const name of want.length ? want : Object.keys(jobs)) {
  const t = Date.now(), { modules, rigged } = jobs[name]();
  const entries = [];
  for (const m of modules) entries.push({ name: m.name, rigged, lods: await bake(m.parts, m.cell, m.tris, rigged) });
  const buf = pack(entries);
  writeFileSync(new URL(`${name}.sculpt`, out), buf);
  console.log(name, `${(buf.length / 1024) | 0} KB`, `${((Date.now() - t) / 1000).toFixed(1)}s`, entries.map((e) => `${e.name}:${e.lods[0].idx.length / 3}`).join(' '));
}
