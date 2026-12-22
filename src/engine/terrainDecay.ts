import * as THREE from 'three';
import { DECAL_CELLS, DECAL_GRID, DecalId } from './terrainGrime';

/**
 * Low-polygon ruin and refuse pieces for the battlefield. Everything here is static and
 * shares a handful of materials, so the terrain batcher folds it into existing draw calls.
 */

type Rng = () => number;
type Track = <T extends THREE.BufferGeometry | THREE.Material>(item: T) => T;

export interface DecayMaterials {
  masonry: THREE.Material;
  concrete: THREE.Material;
  bone: THREE.Material;
  iron: THREE.Material;
  rust: THREE.Material;
  cloth: THREE.Material;
  banner: THREE.Material;
  flame: THREE.Material;
  decals: THREE.CanvasTexture;
}

export interface WallSide {
  /** Direction of the standing wall, as a rotation about Y with +Z facing it. */
  rotY: number;
  high: boolean;
}

export type DecayKit = ReturnType<typeof createDecayKit>;

export function createDecayKit(track: Track, mats: DecayMaterials) {
  const { bone } = mats;
  const socket = track(new THREE.MeshStandardMaterial({ color: 0x0b0907, roughness: 1, metalness: 0 }));
  const decal = track(
    new THREE.MeshStandardMaterial({
      map: mats.decals,
      transparent: true,
      depthWrite: false,
      roughness: 0.9,
      metalness: 0,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );

  const box = track(new THREE.BoxGeometry(1, 1, 1));
  const chunk = track(new THREE.DodecahedronGeometry(0.5, 0));
  const rod = track(new THREE.CylinderGeometry(0.5, 0.5, 1, 5));
  const spike = track(new THREE.ConeGeometry(0.5, 1, 4));
  const cranium = track(new THREE.SphereGeometry(0.5, 8, 6));
  const pebble = track(new THREE.TetrahedronGeometry(0.5, 0));

  const put = (
    parent: THREE.Group,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pos: [number, number, number],
    scale: [number, number, number],
    rot: [number, number, number] = [0, 0, 0],
    shadow = false
  ): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos);
    m.scale.set(...scale);
    m.rotation.set(...rot);
    m.castShadow = shadow;
    m.receiveShadow = shadow;
    parent.add(m);
    return m;
  };

  const skull = (parent: THREE.Group, x: number, y: number, z: number, s: number, yaw: number, tilt = 0) => {
    const g = new THREE.Group();
    put(g, cranium, bone, [0, 0.11, 0], [0.2, 0.19, 0.24]);
    put(g, box, bone, [0, 0.035, 0.07], [0.12, 0.09, 0.1]);
    put(g, box, socket, [-0.045, 0.1, 0.105], [0.045, 0.045, 0.03]);
    put(g, box, socket, [0.045, 0.1, 0.105], [0.045, 0.045, 0.03]);
    g.position.set(x, y, z);
    g.scale.setScalar(s);
    g.rotation.set(tilt, yaw, 0);
    parent.add(g);
  };

  /** Walkable half-cover: a collapsed wall section, low in the middle and heaped at the sides. */
  const rubble = (rng: Rng, walls: WallSide[]): THREE.Group => {
    const g = new THREE.Group();
    for (let i = 0; i < 13; i++) {
      const a = rng() * Math.PI * 2;
      const r = 0.25 + rng() * 0.66;
      const s = 0.12 + r * 0.32 * rng() + 0.06;
      put(g, chunk, mats.concrete, [Math.cos(a) * r, s * 0.24, Math.sin(a) * r], [s * 1.3, s * 0.85, s], [rng() * 3, rng() * 3, rng()], true);
    }
    for (let i = 0; i < 9; i++) {
      const s = 0.06 + rng() * 0.07;
      put(g, pebble, mats.iron, [(rng() - 0.5) * 1.8, s * 0.3, (rng() - 0.5) * 1.8], [s, s, s], [rng() * 3, rng() * 3, 0]);
    }
    // Slabs that came down whole
    const slabs = walls.length > 0 ? 2 : 3;
    for (let i = 0; i < slabs; i++) {
      const a = rng() * Math.PI * 2;
      const lean = 0.35 + rng() * 0.5;
      put(
        g, box, mats.masonry,
        [Math.cos(a) * 0.62, 0.2 + lean * 0.12, Math.sin(a) * 0.62],
        [0.55 + rng() * 0.3, 0.12, 0.5 + rng() * 0.25],
        [lean * Math.sin(a), rng() * 3, lean * Math.cos(a)],
        true
      );
    }
    for (let i = 0; i < 5; i++) {
      const a = rng() * Math.PI * 2;
      put(g, rod, mats.rust, [Math.cos(a) * 0.6, 0.3, Math.sin(a) * 0.6], [0.035, 0.6 + rng() * 0.35, 0.035], [(rng() - 0.5) * 1.6, 0, (rng() - 0.5) * 1.6]);
    }
    // Jagged stump still attached to each neighbouring wall
    for (const side of walls) {
      const stump = new THREE.Group();
      stump.rotation.y = side.rotY;
      const tall = side.high ? 1.5 : 1;
      // Broken edge seen from the side: ragged steps falling away from the wall into the gap
      const edge = new THREE.Shape();
      edge.moveTo(1, 0);
      edge.lineTo(1, 1.7 * tall);
      edge.lineTo(0.9, (1.5 + rng() * 0.25) * tall);
      edge.lineTo(0.8, (1.15 + rng() * 0.3) * tall);
      edge.lineTo(0.68, (1.2 + rng() * 0.2) * tall);
      edge.lineTo(0.6, 0.62 + rng() * 0.3);
      edge.lineTo(0.46, 0.55 + rng() * 0.25);
      edge.lineTo(0.38, 0.16 + rng() * 0.12);
      edge.lineTo(0.22, 0);
      edge.closePath();
      // Two leaves torn at different heights, so the break never lines up
      [-0.54, 0.02].forEach((x, leaf) => {
        const slab = new THREE.Mesh(track(new THREE.ExtrudeGeometry(edge, { depth: 0.5, bevelEnabled: false })), mats.masonry);
        slab.rotation.y = -Math.PI / 2;
        slab.position.set(x + 0.5, 0, 0);
        slab.scale.set(leaf === 0 ? 1 : 0.8, leaf === 0 ? 1 : 0.72 + rng() * 0.16, 1);
        if (leaf === 1) slab.position.z = 0.2;
        slab.castShadow = true;
        slab.receiveShadow = true;
        stump.add(slab);
      });
      for (let k = 0; k < 6; k++) {
        const z = 0.45 + rng() * 0.5;
        put(stump, rod, mats.rust, [(rng() - 0.5) * 0.9, (0.3 + (z - 0.4) * 2) * tall, z - 0.1], [0.032, 0.5 + rng() * 0.25, 0.032], [-0.7 - rng() * 0.7, 0, (rng() - 0.5) * 0.7]);
      }
      g.add(stump);
    }
    return g;
  };

  /** Broken railing spikes along the top of a wall face. */
  const spikes = (parent: THREE.Group, rng: Rng, y: number, z: number) => {
    put(parent, box, mats.iron, [0, y + 0.05, z], [1.5, 0.05, 0.06]);
    for (let x = -0.68; x <= 0.7; x += 0.227) {
      if (rng() < 0.22) continue;
      const h = 0.3 + rng() * 0.1;
      put(parent, spike, mats.iron, [x, y + h * 0.5, z], [0.075, h, 0.075], [(rng() - 0.5) * 0.35, 0, (rng() - 0.5) * 0.35]);
    }
  };

  const chain = (parent: THREE.Group, x: number, top: number, z: number, length: number, hook: boolean) => {
    const links = Math.floor(length / 0.1);
    for (let i = 0; i < links; i++) {
      put(parent, box, mats.rust, [x, top - i * 0.1, z], i % 2 === 0 ? [0.055, 0.115, 0.018] : [0.018, 0.115, 0.055]);
    }
    if (hook) {
      put(parent, spike, mats.iron, [x, top - links * 0.1 - 0.06, z], [0.07, 0.2, 0.07], [2.4, 0, 0]);
    }
  };

  /** Slack cable strung across a wall face. */
  const cable = (parent: THREE.Group, rng: Rng, y: number, z: number) => {
    const sag = 0.2 + rng() * 0.35;
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-0.98, y, z),
      new THREE.Vector3((rng() - 0.5) * 0.6, y - sag * 2, z + 0.1),
      new THREE.Vector3(0.98, y - rng() * 0.25, z)
    );
    parent.add(new THREE.Mesh(track(new THREE.TubeGeometry(curve, 8, 0.024, 4)), mats.iron));
  };

  /** Rotting cloth hanging from a wall, torn along the bottom. */
  const rag = (parent: THREE.Group, rng: Rng, top: number, z: number, width: number, drop: number) => {
    const shape = new THREE.Shape();
    shape.moveTo(-width / 2, 0);
    shape.lineTo(width / 2, 0);
    const teeth = 6;
    for (let i = 0; i <= teeth; i++) {
      shape.lineTo(width / 2 - (i / teeth) * width, -drop * (i % 2 === 0 ? 0.62 + rng() * 0.2 : 0.85 + rng() * 0.25));
    }
    shape.closePath();
    const m = new THREE.Mesh(track(new THREE.ShapeGeometry(shape)), mats.banner);
    m.position.set(0, top, z);
    m.rotation.x = -0.04;
    parent.add(m);
    put(parent, rod, mats.iron, [0, top, z], [0.05, width + 0.16, 0.05], [0, 0, Math.PI / 2]);
  };

  const wallDecal = (parent: THREE.Group, id: DecalId, x: number, y: number, z: number, size: number, roll = 0) => {
    const cell = DECAL_CELLS[id];
    const u0 = (cell % DECAL_GRID) / DECAL_GRID;
    const v1 = 1 - Math.floor(cell / DECAL_GRID) / DECAL_GRID;
    const geo = track(new THREE.PlaneGeometry(size, size));
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, u0 + uv.getX(i) / DECAL_GRID, v1 - (1 - uv.getY(i)) / DECAL_GRID);
    }
    const m = new THREE.Mesh(geo, decal);
    m.position.set(x, y, z);
    m.rotation.z = roll;
    parent.add(m);
  };

  const candles = (parent: THREE.Group, rng: Rng, x: number, z: number) => {
    for (let i = 0; i < 4; i++) {
      const h = 0.08 + rng() * 0.16;
      const cx = x + (rng() - 0.5) * 0.3;
      const cz = z + (rng() - 0.5) * 0.24;
      put(parent, rod, bone, [cx, h * 0.5, cz], [0.055, h, 0.055]);
      if (i < 3) put(parent, spike, mats.flame, [cx, h + 0.035, cz], [0.03, 0.075, 0.03]);
    }
  };

  /** Refuse that settles in a tile corner, clear of the middle where fighters stand. */
  const cornerRefuse = (rng: Rng, kind: 'ossuary' | 'shrine' | 'shroud' | 'scrap'): THREE.Group => {
    const g = new THREE.Group();
    if (kind === 'ossuary' || kind === 'shrine') {
      const n = kind === 'ossuary' ? 5 : 2;
      for (let i = 0; i < n; i++) {
        const upper = i >= 3;
        skull(g, (rng() - 0.5) * (upper ? 0.16 : 0.46), upper ? 0.15 : 0, (rng() - 0.5) * (upper ? 0.14 : 0.36), 0.95 + rng() * 0.25, (rng() - 0.5) * 2, (rng() - 0.5) * 0.5);
      }
      for (let i = 0; i < 5; i++) {
        put(g, rod, bone, [(rng() - 0.5) * 0.7, 0.03, (rng() - 0.5) * 0.6], [0.035, 0.2 + rng() * 0.14, 0.035], [Math.PI / 2, 0, rng() * 3]);
      }
      if (kind === 'shrine') candles(g, rng, 0.05, 0.22);
    } else if (kind === 'shroud') {
      // A body wrapped for the corpse-carts
      const lie = new THREE.Group();
      put(lie, cranium, mats.cloth, [0, 0.12, 0], [0.38, 0.24, 1.05], [0, 0, 0], true);
      put(lie, cranium, mats.cloth, [0, 0.13, 0.5], [0.23, 0.22, 0.28]);
      put(lie, cranium, mats.cloth, [0, 0.1, -0.5], [0.2, 0.18, 0.3]);
      [-0.32, 0, 0.3].forEach((z) => put(lie, box, mats.iron, [0, 0.125, z], [0.36 - Math.abs(z) * 0.32, 0.23, 0.035]));
      lie.rotation.y = rng() * 0.5 - 0.25;
      g.add(lie);
    } else {
      for (let i = 0; i < 8; i++) {
        const s = 0.08 + rng() * 0.13;
        const flat = rng() < 0.5;
        put(g, flat ? box : pebble, rng() < 0.5 ? mats.rust : mats.iron, [(rng() - 0.5) * 0.8, s * 0.3, (rng() - 0.5) * 0.7], [s * 1.6, flat ? 0.03 : s, s], [rng() * 0.5, rng() * 3, rng() * 0.5]);
      }
      put(g, rod, mats.rust, [0, 0.07, 0.05], [0.09, 0.7, 0.09], [Math.PI / 2, 0, rng() * 3]);
    }
    return g;
  };

  /** Clutter on top of a wall section. */
  const roofDebris = (rng: Rng, kind: 'plate' | 'conduit' | 'silt'): THREE.Group => {
    const g = new THREE.Group();
    if (kind === 'plate') {
      // Cap torn open: buckled sheet, a dark hole and bent reinforcement
      put(g, box, socket, [0.1, 0.012, 0], [0.8, 0.02, 0.62], [0, rng() * 0.4, 0]);
      put(g, box, mats.rust, [-0.32, 0.13, 0.05], [0.62, 0.03, 0.6], [0.08, rng() * 0.5, 0.42], true);
      for (let i = 0; i < 5; i++) {
        put(g, rod, mats.rust, [(rng() - 0.4) * 0.8, 0.1, (rng() - 0.5) * 0.55], [0.03, 0.3 + rng() * 0.25, 0.03], [(rng() - 0.5) * 1.5, 0, (rng() - 0.5) * 1.5]);
      }
    } else if (kind === 'conduit') {
      const z = (rng() - 0.5) * 0.5;
      put(g, rod, mats.rust, [0, 0.07, z], [0.13, 1.96, 0.13], [0, 0, Math.PI / 2]);
      put(g, rod, mats.iron, [0, 0.05, z + 0.17], [0.08, 1.96, 0.08], [0, 0, Math.PI / 2]);
      [-0.6, 0.45].forEach((x) => put(g, box, mats.iron, [x, 0.07, z + 0.07], [0.07, 0.17, 0.42]));
    } else {
      for (let i = 0; i < 6; i++) {
        const s = 0.1 + rng() * 0.2;
        put(g, chunk, mats.concrete, [(rng() - 0.5) * 1.5, s * 0.12, (rng() - 0.5) * 0.9], [s * 1.5, s * 0.5, s], [0, rng() * 3, 0]);
      }
    }
    return g;
  };

  return { roofDebris, rubble, spikes, chain, cable, rag, wallDecal, candles, cornerRefuse };
}
