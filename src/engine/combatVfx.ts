import * as THREE from 'three';
import type { Weapon } from '../types/game';
import { ParticleField, TILE, type ParticleSpec, type Tile } from './vfxParticles';

/** How a weapon looks when it fires. Purely cosmetic: rules live in the weapon data. */
export type ShotKind =
  | 'slug' | 'shot' | 'bolt' | 'las' | 'long' | 'needle' | 'dart' | 'plasma' | 'melta' | 'flame'
  | 'web' | 'lob' | 'rocket' | 'grav' | 'arc' | 'wave' | 'throw';

export interface ShotLook {
  kind: ShotKind;
  /** Visible shots in one attack and the seconds between them. */
  rounds: number;
  interval: number;
  /** Seconds spent bringing the weapon up before the first shot. */
  lead: number;
  /** Muzzle flash size in world units. */
  flash: number;
  /** Recoil strength passed to the fighter. */
  kick: number;
  color: number;
  heavy: boolean;
  casing: boolean;
}

const LOOKS: Record<ShotKind, Omit<ShotLook, 'kind' | 'heavy'>> = {
  slug: { rounds: 4, interval: 0.07, lead: 0.17, flash: 0.42, kick: 0.55, color: 0xffc25a, casing: true },
  shot: { rounds: 1, interval: 0.2, lead: 0.19, flash: 0.74, kick: 1.25, color: 0xffa640, casing: true },
  bolt: { rounds: 3, interval: 0.105, lead: 0.19, flash: 0.58, kick: 0.85, color: 0xffb04a, casing: true },
  las: { rounds: 2, interval: 0.12, lead: 0.17, flash: 0.26, kick: 0.22, color: 0xf43f5e, casing: false },
  long: { rounds: 1, interval: 0.2, lead: 0.26, flash: 0.62, kick: 0.85, color: 0xffd9a0, casing: true },
  needle: { rounds: 2, interval: 0.11, lead: 0.2, flash: 0.12, kick: 0.2, color: 0x7dffa0, casing: false },
  dart: { rounds: 1, interval: 0.2, lead: 0.22, flash: 0, kick: 0.5, color: 0xd8dde4, casing: false },
  plasma: { rounds: 1, interval: 0.2, lead: 0.34, flash: 0.66, kick: 1.05, color: 0x38bdf8, casing: false },
  melta: { rounds: 1, interval: 0.2, lead: 0.26, flash: 0.5, kick: 0.55, color: 0xff8a2a, casing: false },
  flame: { rounds: 1, interval: 0.2, lead: 0.2, flash: 0.2, kick: 0.18, color: 0xff8a1e, casing: false },
  web: { rounds: 1, interval: 0.2, lead: 0.2, flash: 0.16, kick: 0.35, color: 0xbff5ec, casing: false },
  lob: { rounds: 1, interval: 0.2, lead: 0.21, flash: 0.36, kick: 0.95, color: 0xffb35a, casing: false },
  rocket: { rounds: 1, interval: 0.2, lead: 0.27, flash: 0.62, kick: 0.9, color: 0xffa040, casing: false },
  grav: { rounds: 1, interval: 0.2, lead: 0.28, flash: 0.4, kick: 0.45, color: 0x9d8bff, casing: false },
  arc: { rounds: 1, interval: 0.2, lead: 0.25, flash: 0.42, kick: 0.4, color: 0x8fd8ff, casing: false },
  wave: { rounds: 1, interval: 0.2, lead: 0.24, flash: 0.5, kick: 1.3, color: 0xffd08a, casing: false },
  throw: { rounds: 1, interval: 0.2, lead: 0.27, flash: 0, kick: 0, color: 0xffb35a, casing: false },
};

const KIND_BY_ID: Record<string, ShotKind> = {
  meltagun: 'melta', multi_melta: 'melta', graviton_gun: 'grav', grav_pistol: 'grav', storm_welder: 'arc',
  grenade_launcher: 'lob', missile_launcher: 'rocket', yeld_missile_gauntlets: 'rocket',
  needle_rifle: 'needle', needle_pistol: 'needle', flechette_pistol: 'needle', malcadon_toxin_spines: 'needle',
  heavy_crossbow: 'dart', harpoon_launcher: 'dart', seismic_cannon: 'wave', heavy_concussion_ram: 'wave', concussion_carbine: 'wave',
  mining_laser: 'las', sniper_long_las: 'las', combi_bolter_melta: 'bolt',
};
const KIND_BY_VISUAL: Record<Weapon['visualType'], ShotKind> = {
  las: 'las', bolter: 'bolt', plasma: 'plasma', shotgun: 'shot', stub: 'slug', sniper: 'long', flamer: 'flame', web: 'web', blade: 'slug', heavyaxe: 'slug',
};
const TWEAKS: Record<string, Partial<ShotLook>> = {
  stub_gun: { rounds: 2, interval: 0.15 }, stub_cannon: { rounds: 1, flash: 0.6, kick: 1.2 }, autopistol: { rounds: 4, interval: 0.06 },
  heavy_stubber: { rounds: 9, interval: 0.055 }, ironhead_heavy_stubber: { rounds: 9, interval: 0.055 },
  heavy_bolter: { rounds: 5, interval: 0.085 }, autocannon: { rounds: 3, interval: 0.13, flash: 0.95, kick: 1.35 }, rivet_cannon: { rounds: 4, interval: 0.1 },
  bolt_pistol: { rounds: 2, interval: 0.13 }, laspistol: { rounds: 2 }, las_sub_carbine: { rounds: 4, interval: 0.07 }, suppression_laser: { rounds: 4, interval: 0.08 },
  lascannon: { rounds: 1, flash: 0.9, kick: 1.2, lead: 0.34 }, mining_laser: { rounds: 1, flash: 0.7, lead: 0.3, color: 0xff5a3c }, sniper_long_las: { rounds: 1, flash: 0.4, lead: 0.26, color: 0xf43f5e },
  plasma_cannon: { flash: 1, kick: 1.4 }, rad_cannon: { color: 0x9dff4a }, chem_thrower: { color: 0x86e03a }, multi_melta: { flash: 0.8 },
  harpoon_launcher: { kick: 1.1 },
};

/** Works out how an attack should look from the weapon used. */
export function shotLook(weapon: Weapon | undefined, visual: Weapon['visualType'], eventColor: number): ShotLook {
  const id = weapon?.id ?? '';
  const heavy = weapon?.category === 'Heavy';
  const kind: ShotKind = weapon?.category === 'Grenade' ? 'throw' : KIND_BY_ID[id] ?? KIND_BY_VISUAL[visual] ?? 'slug';
  const base = LOOKS[kind];
  const look: ShotLook = { kind, heavy, ...base };
  if (heavy) {
    look.flash *= 1.35;
    look.kick *= 1.2;
  } else if (weapon?.category === 'Pistol') {
    look.flash *= 0.8;
    look.rounds = Math.min(look.rounds, 2);
  }
  // Keep the colour the rules event picked for special results such as rad, chem or shock hits
  if ((kind === 'las' || kind === 'plasma') && eventColor !== 0xfacc15) look.color = eventColor;
  return Object.assign(look, TWEAKS[id]);
}

export interface FirePlan {
  look: ShotLook;
  /** Live position of the barrel's mouth for the given shot. */
  muzzle: (shot: number, out: THREE.Vector3) => THREE.Vector3;
  target: THREE.Vector3;
  /** Ground height under the target and under the shooter. */
  targetFloor: number;
  shooterFloor: number;
  /** Radius the target's body covers, for spreading hits. */
  miss: boolean;
  saved: boolean;
  /** Blast weapons leave the detonation to the caller. */
  detonates: boolean;
  onShot?: (shot: number, at: THREE.Vector3) => void;
  /** Called once per shot that arrives. */
  onArrive: (shot: number, at: THREE.Vector3) => void;
}

interface Projectile {
  kind: ShotKind;
  from: THREE.Vector3;
  to: THREE.Vector3;
  t: number;
  time: number;
  arc: number;
  width: number;
  length: number;
  color: number;
  trail: number;
  prop: THREE.Object3D | null;
  onArrive: (at: THREE.Vector3) => void;
}

interface Beam {
  from: (out: THREE.Vector3) => THREE.Vector3;
  to: THREE.Vector3;
  life: number;
  max: number;
  width: number;
  color: number;
  tile: Tile;
}

interface Trail {
  sample: (base: THREE.Vector3, tip: THREE.Vector3) => boolean;
  start: number;
  stop: number;
  age: number;
  color: number;
  points: number;
  ring: THREE.Vector3[];
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const TRAIL_POINTS = 22;
/** Curve steps drawn along a blade trail, which smooths the few frames a swing lasts. */
const TRAIL_STEPS = 48;
const CASINGS = 40;
const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();

/** Spreads a direction by up to `amount` radians or so. */
function scatter(dir: THREE.Vector3, amount: number): THREE.Vector3 {
  return new THREE.Vector3(dir.x + rand(-amount, amount), dir.y + rand(-amount, amount), dir.z + rand(-amount, amount)).normalize();
}

/** All combat effects on the board. Owned by the engine and advanced once per frame. */
/** Smooth curve through four points, between `b` and `c`. */
function catmull(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, t: number, out: THREE.Vector3) {
  const t2 = t * t, t3 = t2 * t;
  const wa = -t3 + 2 * t2 - t, wb = 3 * t3 - 5 * t2 + 2, wc = -3 * t3 + 4 * t2 + t, wd = t3 - t2;
  out.set(
    (a.x * wa + b.x * wb + c.x * wc + d.x * wd) / 2,
    (a.y * wa + b.y * wb + c.y * wc + d.y * wd) / 2,
    (a.z * wa + b.z * wb + c.z * wc + d.z * wd) / 2
  );
}

export class CombatVfx {
  readonly group = new THREE.Group();
  readonly field: ParticleField;
  private readonly light: THREE.PointLight;
  private lightLife = 0;
  private lightMax = 1;
  private lightPower = 0;
  private readonly queue: { t: number; ready?: () => boolean; fn: () => void }[] = [];
  private readonly shots: Projectile[] = [];
  private readonly beams: Beam[] = [];
  private readonly streams: { left: number; every: number; acc: number; fn: (k: number) => void; age: number; total: number }[] = [];
  private readonly trails: Trail[] = [];
  private readonly casings: { pos: THREE.Vector3; vel: THREE.Vector3; rot: THREE.Euler; spin: number; life: number; floor: number; size: number }[] = [];
  private readonly casingMesh: THREE.InstancedMesh;
  private readonly owned: (THREE.BufferGeometry | THREE.Material)[] = [];
  private readonly props = new Map<string, THREE.BufferGeometry>();
  private readonly propMat: THREE.MeshStandardMaterial;

  /** `density` thins out smoke, sparks and debris on weaker devices. */
  constructor(light: THREE.PointLight, private readonly density: number) {
    this.light = light;
    this.field = new ParticleField(density < 0.6 ? 420 : density < 1 ? 700 : 1100);
    this.group.add(this.field.mesh);

    const shell = new THREE.CylinderGeometry(0.5, 0.5, 2.4, 6);
    const brass = new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 0.75, roughness: 0.35 });
    this.casingMesh = new THREE.InstancedMesh(shell, brass, CASINGS);
    this.casingMesh.count = 0;
    this.casingMesh.frustumCulled = false;
    this.casingMesh.raycast = () => {};
    this.group.add(this.casingMesh);
    this.propMat = new THREE.MeshStandardMaterial({ color: 0x4c5148, metalness: 0.55, roughness: 0.5 });
    this.owned.push(shell, brass, this.propMat);
  }

  // --- Plumbing --------------------------------------------------------------------------------

  /** Runs `fn` after `delay` seconds of game time, and not before `ready` says so (for at most 4s more). */
  after(delay: number, fn: () => void, ready?: () => boolean) {
    this.queue.push({ t: delay, fn, ready });
  }

  emit(spec: ParticleSpec) {
    this.field.emit(spec);
  }

  private n(count: number): number {
    return Math.max(1, Math.round(count * this.density));
  }

  flashLight(at: THREE.Vector3, hex: number, power: number, life: number) {
    // One light serves every effect; a weaker flash never cuts a stronger one short
    const now = this.lightLife > 0 ? this.lightPower * Math.pow(this.lightLife / this.lightMax, 2) : 0;
    if (power < now * 0.8) return;
    this.light.color.setHex(hex);
    this.light.position.copy(at);
    this.lightPower = power;
    this.lightLife = this.lightMax = life;
  }

  /** Where to light a struck body from: the side it was hit on. A light inside the body would white it out. */
  private facing(at: THREE.Vector3, dir: THREE.Vector3): THREE.Vector3 {
    return _a.copy(at).addScaledVector(dir, -0.8).setY(at.y + 0.35);
  }

  update(dt: number, camera: THREE.Camera) {
    for (let i = 0; i < this.queue.length; ) {
      const q = this.queue[i];
      q.t -= dt;
      if (q.t <= 0 && (!q.ready || q.t < -4 || q.ready())) {
        this.queue.splice(i, 1);
        q.fn();
      } else i++;
    }
    for (let i = this.streams.length - 1; i >= 0; i--) {
      const s = this.streams[i];
      s.left -= dt;
      s.age += dt;
      s.acc += dt;
      while (s.acc >= s.every) {
        s.acc -= s.every;
        s.fn(Math.min(1, s.age / s.total));
      }
      if (s.left <= 0) this.streams.splice(i, 1);
    }

    this.lightLife = Math.max(0, this.lightLife - dt);
    const glow = this.lightLife > 0 ? this.lightPower * Math.pow(this.lightLife / this.lightMax, 2) : 0;
    this.light.intensity = glow;
    this.field.setFlash(this.light.position, this.light.color.getHex(), Math.min(0.9, glow * 0.045));

    this.field.step(dt, camera);
    this.stepShots(dt);
    this.stepBeams(dt);
    this.field.flush();
    this.stepTrails(dt);
    this.stepCasings(dt);
  }

  private prop(name: 'grenade' | 'rocket' | 'bolt', color: number): THREE.Mesh {
    let geo = this.props.get(name);
    if (!geo) {
      geo = name === 'grenade' ? new THREE.CapsuleGeometry(0.055, 0.06, 4, 10) : name === 'rocket' ? new THREE.CapsuleGeometry(0.045, 0.26, 4, 10) : new THREE.CylinderGeometry(0.004, 0.016, 0.62, 6);
      this.props.set(name, geo);
      this.owned.push(geo);
    }
    this.propMat.color.setHex(color);
    const mesh = new THREE.Mesh(geo, this.propMat);
    mesh.raycast = () => {};
    this.group.add(mesh);
    return mesh;
  }

  private stepShots(dt: number) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.t = Math.min(1, s.t + dt / s.time);
      const at = _a.lerpVectors(s.from, s.to, s.t);
      at.y += Math.sin(s.t * Math.PI) * s.arc;
      const dir = _b.subVectors(s.to, s.from);
      const dist = Math.max(0.01, dir.length());
      dir.y += Math.cos(s.t * Math.PI) * Math.PI * s.arc;
      dir.normalize();

      if (s.prop) {
        s.prop.position.copy(at);
        if (s.kind === 'throw' || s.kind === 'lob') s.prop.rotation.set(s.t * 15, s.t * 6, 0);
        else s.prop.quaternion.setFromUnitVectors(UP, dir);
      }
      if (s.width > 0) {
        const len = Math.min(s.length, dist * s.t + 0.05);
        const mid = _c.copy(at).addScaledVector(dir, -len / 2);
        this.field.quad(TILE.streak, mid, _s.copy(dir).multiplyScalar(len / 2), s.width, s.color, 1);
        this.field.quad(TILE.glow, at, null, s.width * 2.6, s.color, 0.75);
      }
      this.projectileTrail(s, at, dir, dt);

      if (s.t >= 1) {
        this.shots.splice(i, 1);
        if (s.prop) this.group.remove(s.prop);
        s.onArrive(s.to);
      }
    }
  }

  private projectileTrail(s: Projectile, at: THREE.Vector3, dir: THREE.Vector3, dt: number) {
    if (s.kind === 'plasma') {
      this.field.quad(TILE.glow, at, null, 0.95, s.color, 0.8);
      this.field.quad(TILE.flameA, at, null, 0.42, 0xe8faff, 1, s.t * 20);
      this.field.quad(TILE.arc, at, _s.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(0.26), 0.3, 0xd8f4ff, 0.8);
      this.flashLight(at, s.color, 9, 0.16);
    } else if (s.kind === 'rocket') {
      this.field.quad(TILE.jet, _c.copy(at).addScaledVector(dir, -0.38), _s.copy(dir).multiplyScalar(-0.24), 0.26, 0xffb45a, 1);
      this.field.quad(TILE.glow, _c, null, 0.7, 0xff8a2a, 0.6);
      this.flashLight(at, 0xff9a3a, 8, 0.12);
    }
    if (s.trail <= 0 || dt <= 0) return;
    const count = s.kind === 'rocket' ? 2 : 1;
    if (Math.random() > s.trail * this.density) return;
    for (let k = 0; k < count; k++) {
      const plasma = s.kind === 'plasma', grav = s.kind === 'grav';
      this.emit({
        tile: plasma || grav ? TILE.glow : TILE.smokeA,
        pos: _c.copy(at).addScaledVector(dir, -rand(0.1, 0.6)),
        vel: new THREE.Vector3(rand(-0.2, 0.2), rand(0, 0.35), rand(-0.2, 0.2)),
        life: plasma || grav ? rand(0.18, 0.34) : s.kind === 'rocket' ? rand(0.6, 1.1) : rand(0.3, 0.5),
        size: s.kind === 'rocket' ? 0.2 : plasma ? 0.3 : 0.1,
        sizeEnd: s.kind === 'rocket' ? 0.75 : plasma ? 0.05 : 0.3,
        color: plasma || grav ? s.color : 0xb9b4ab, alpha: plasma || grav ? 0.7 : 0.34, glow: plasma || grav ? 1 : 0, dissolve: plasma || grav ? 0 : 0.8,
      });
    }
  }

  private stepBeams(dt: number) {
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      const u = b.life / b.max;
      const from = b.from(_a);
      const half = _b.subVectors(b.to, from).multiplyScalar(0.5);
      const mid = _c.copy(from).add(half);
      if (b.tile === TILE.arc) {
        // Lightning: a few jagged links that jump every frame
        const links = Math.max(2, Math.round(half.length() * 1.3));
        const step = half.multiplyScalar(1 / links);
        for (let k = 0; k < links; k++) {
          const at = _c.copy(from).addScaledVector(step, k * 2 + 1);
          const flip = Math.random() < 0.5 ? -1 : 1;
          this.field.quad(TILE.arc, at, _s.copy(step).multiplyScalar(1.06), b.width * flip * rand(0.7, 1.3), b.color, u);
        }
      } else {
        this.field.quad(TILE.beam, mid, half, b.width * (0.4 + u * 0.6) * 3.4, b.color, 0.5 * u);
        this.field.quad(TILE.beam, mid, half, b.width * (0.3 + u * 0.7), b.color, Math.min(1, u * 1.6));
        this.field.quad(TILE.beam, mid, half, b.width * 0.42 * u, 0xffffff, Math.min(1, u * 1.4));
      }
      b.life -= dt;
      if (b.life <= 0) this.beams.splice(i, 1);
    }
  }

  // --- Shell casings ---------------------------------------------------------------------------

  private ejectCasing(at: THREE.Vector3, dir: THREE.Vector3, floor: number, size: number) {
    if (this.casings.length >= CASINGS) this.casings.shift();
    const right = _s.crossVectors(dir, UP).normalize();
    this.casings.push({
      pos: at.clone().addScaledVector(dir, -0.42),
      vel: new THREE.Vector3(right.x * rand(0.9, 1.7) - dir.x * 0.3, rand(1.5, 2.4), right.z * rand(0.9, 1.7) - dir.z * 0.3),
      rot: new THREE.Euler(rand(0, 6), rand(0, 6), rand(0, 6)), spin: rand(12, 26), life: rand(1.5, 2.1), floor, size,
    });
  }

  private stepCasings(dt: number) {
    let n = 0;
    for (let i = this.casings.length - 1; i >= 0; i--) {
      const c = this.casings[i];
      c.life -= dt;
      if (c.life <= 0) {
        this.casings.splice(i, 1);
        continue;
      }
      c.vel.y -= 9.8 * dt;
      c.pos.addScaledVector(c.vel, dt);
      if (c.pos.y < c.floor + 0.03) {
        c.pos.y = c.floor + 0.03;
        c.vel.set(c.vel.x * 0.55, c.vel.y < -0.7 ? c.vel.y * -0.38 : 0, c.vel.z * 0.55);
        c.spin *= 0.45;
        if (c.vel.y === 0) c.rot.x = Math.PI / 2;
      }
      c.rot.x += c.spin * dt;
      c.rot.z += c.spin * 0.6 * dt;
      _m.compose(c.pos, _q.setFromEuler(c.rot), _s.setScalar(c.size * Math.min(1, c.life * 4)));
      this.casingMesh.setMatrixAt(n++, _m);
    }
    this.casingMesh.count = n;
    this.casingMesh.visible = n > 0;
    if (n > 0) this.casingMesh.instanceMatrix.needsUpdate = true;
  }

  // --- Guns ------------------------------------------------------------------------------------

  /** Flash, smoke and sparks at the mouth of a barrel. */
  muzzleBlast(at: THREE.Vector3, dir: THREE.Vector3, look: ShotLook) {
    const s = look.flash;
    if (s <= 0) return;
    const hot = look.kind === 'las' || look.kind === 'plasma' || look.kind === 'grav' || look.kind === 'arc' ? look.color : 0xffd27a;
    const rim = look.kind === 'las' || look.kind === 'plasma' || look.kind === 'grav' || look.kind === 'arc' ? look.color : 0xff7a1e;
    const powder = look.kind === 'slug' || look.kind === 'shot' || look.kind === 'bolt' || look.kind === 'long';
    this.flashLight(at, rim, 5 + s * 11, 0.09 + s * 0.05);
    this.emit({ tile: TILE.glow, pos: at, size: s * 2.3, sizeEnd: s * 1.4, color: rim, alpha: 0.6, life: 0.085 });
    this.emit({ tile: TILE.star, pos: at, size: s * rand(1.05, 1.35), sizeEnd: s * 0.7, color: hot, colorEnd: rim, life: 0.06 });
    if (powder) {
      const len = s * rand(1.15, 1.5);
      this.emit({ tile: TILE.jet, pos: _c.copy(at).addScaledVector(dir, len * 0.46), axis: _b.copy(dir).multiplyScalar(len * 0.5), size: s * rand(0.5, 0.66), color: hot, colorEnd: rim, life: 0.07 });
      if (look.kind !== 'slug' || look.heavy) {
        // Gas vented sideways through the muzzle brake
        const side = new THREE.Vector3().crossVectors(dir, UP).normalize();
        for (const q of [-1, 1]) {
          const vent = side.clone().multiplyScalar(q).addScaledVector(dir, 0.35).normalize();
          this.emit({ tile: TILE.jet, pos: _c.copy(at).addScaledVector(vent, s * 0.3), axis: _b.copy(vent).multiplyScalar(s * 0.34), size: s * 0.34, color: hot, colorEnd: rim, life: 0.055 });
        }
      }
      for (let i = 0; i < this.n(look.kind === 'shot' ? 9 : 3); i++) {
        const v = scatter(dir, look.kind === 'shot' ? 0.34 : 0.22).multiplyScalar(rand(4, 10));
        this.emit({ tile: TILE.streak, pos: at, vel: v, stretch: 0.03, size: 0.035, color: 0xffd98a, colorEnd: 0xff5a14, life: rand(0.1, 0.24), drag: 5, gravity: 3 });
      }
    }
    const smoke = powder || look.kind === 'lob' || look.kind === 'rocket' || look.kind === 'wave';
    if (smoke) {
      for (let i = 0; i < this.n(look.kind === 'slug' ? 1 : look.heavy ? 4 : 3); i++) {
        this.emit({
          tile: Math.random() < 0.5 ? TILE.smokeA : TILE.wisp, pos: _c.copy(at).addScaledVector(dir, rand(0.05, 0.3)),
          vel: scatter(dir, 0.3).multiplyScalar(rand(0.7, 2.4)).add(_b.set(0, 0.25, 0)), drag: 4.2, gravity: -0.35,
          size: s * 0.34, sizeEnd: s * rand(1.2, 1.9), color: 0xc9c2b6, colorEnd: 0x8d8983, alpha: 0.42, glow: 0, life: rand(0.55, 1.05), fadeIn: 0.08, spin: rand(-1, 1), dissolve: 0.85,
        });
      }
    }
  }

  /** Plays a whole attack: every shot leaves the live muzzle and arrives when it should. */
  fire(plan: FirePlan) {
    const { look } = plan;
    if (look.kind === 'plasma' || look.kind === 'grav' || look.kind === 'arc' || look.kind === 'melta' || (look.kind === 'las' && look.heavy)) this.charge(plan);
    if (look.kind === 'flame') {
      this.after(look.lead, () => this.flameStream(plan));
      return;
    }
    for (let i = 0; i < look.rounds; i++) this.after(look.lead + i * look.interval, () => this.shoot(plan, i));
  }

  /** Energy gathering at the barrel while the weapon comes up. */
  private charge(plan: FirePlan) {
    const { look } = plan;
    this.stream(look.lead, 0.018 / this.density, (k) => {
      const at = plan.muzzle(0, new THREE.Vector3());
      const off = new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(0.2, 0.42));
      this.emit({ tile: TILE.streak, pos: _c.copy(at).add(off), vel: off.clone().multiplyScalar(-6), stretch: 0.03, size: 0.035, color: look.color, life: 0.13, alpha: 0.9 });
      this.emit({ tile: TILE.glow, pos: at, size: 0.12 + k * look.flash * 0.9, color: look.color, alpha: 0.2 + k * 0.35, life: 0.05 });
    });
  }

  private stream(seconds: number, every: number, fn: (k: number) => void) {
    this.streams.push({ left: seconds, every, acc: every, fn, age: 0, total: seconds });
  }

  /** Where one shot ends up: on the body for a hit, past it and into the floor for a miss. */
  private aimPoint(plan: FirePlan, from: THREE.Vector3, shot: number): { to: THREE.Vector3; hit: boolean } {
    const to = plan.target.clone();
    const dir = _b.subVectors(to, from).setY(0);
    const dist = Math.max(0.1, dir.length());
    dir.normalize();
    const right = _s.crossVectors(dir, UP);
    if (!plan.miss && !(shot > 0 && plan.look.rounds > 3 && shot % 3 === 1)) {
      const wide = plan.look.rounds > 1 || plan.look.kind === 'shot' ? 0.13 : 0.04;
      to.addScaledVector(right, rand(-wide, wide)).add(_c.set(0, rand(-wide, wide * 1.4), 0)).addScaledVector(dir, -0.14);
      return { to, hit: true };
    }
    const side = (shot % 2 === 0 ? 1 : -1) * rand(0.38, 0.7);
    const past = rand(1.1, 2.2) + Math.min(1.5, dist * 0.1);
    to.addScaledVector(right, side).addScaledVector(dir, past);
    to.y = plan.targetFloor + 0.05;
    return { to, hit: false };
  }

  private launch(kind: ShotKind, from: THREE.Vector3, to: THREE.Vector3, o: Partial<Projectile> & { speed: number }, onArrive: (at: THREE.Vector3) => void) {
    this.shots.push({
      kind, from: from.clone(), to: to.clone(), t: 0, time: Math.max(0.045, from.distanceTo(to) / o.speed), arc: 0, width: 0, length: 0, color: 0xffffff, trail: 0, prop: null, ...o, onArrive,
    });
  }

  private shoot(plan: FirePlan, shot: number) {
    const { look } = plan;
    const from = plan.muzzle(shot, new THREE.Vector3());
    const { to, hit } = this.aimPoint(plan, from, shot);
    const dir = new THREE.Vector3().subVectors(to, from).normalize();
    const arrive = (at: THREE.Vector3) => {
      if (!plan.detonates) {
        if (hit) this.hit(at, dir, look, plan.saved, plan.targetFloor);
        else this.groundHit(at, dir, look);
      }
      plan.onArrive(shot, at);
    };
    plan.onShot?.(shot, from);
    this.muzzleBlast(from, dir, look);
    if (look.casing) this.ejectCasing(from, dir, plan.shooterFloor, look.heavy || look.kind === 'bolt' ? 0.024 : look.kind === 'shot' ? 0.027 : 0.016);

    switch (look.kind) {
      case 'slug':
        this.launch('slug', from, to, { speed: 62, width: look.heavy ? 0.085 : 0.06, length: look.heavy ? 1.7 : 1.2, color: 0xffc860 }, arrive);
        break;
      case 'long':
        this.launch('long', from, to, { speed: 95, width: 0.075, length: 3.2, color: 0xffe2b0 }, arrive);
        // A thin line of disturbed air hangs along the path
        for (let i = 0, n = this.n(9); i < n; i++)
          this.emit({ tile: TILE.wisp, pos: _c.lerpVectors(from, to, (i + 0.5) / n), size: 0.1, sizeEnd: 0.32, color: 0xd6dbe0, alpha: 0.26, glow: 0, life: rand(0.5, 0.85), fadeIn: 0.1, vel: new THREE.Vector3(rand(-0.1, 0.1), rand(0.05, 0.25), rand(-0.1, 0.1)), dissolve: 0.7 });
        break;
      case 'bolt':
        this.launch('bolt', from, to, { speed: 40, width: look.heavy ? 0.13 : 0.1, length: 0.85, color: 0xffa63e, trail: 0.95 }, arrive);
        break;
      case 'shot':
        for (let p = 0; p < 8; p++) {
          const spread = scatter(dir, plan.miss ? 0.1 : 0.055);
          const end = from.clone().addScaledVector(spread, from.distanceTo(to));
          if (!hit) end.y = Math.max(end.y, plan.targetFloor + 0.05);
          this.launch('slug', from, end, { speed: rand(46, 58), width: 0.045, length: 0.65, color: 0xffc070 }, p === 0 ? arrive : (at) => { if (p % 2 === 0) this.sparks(at, dir, 3, 0xffc070, 3, plan.targetFloor); });
        }
        break;
      case 'las': {
        const width = look.heavy ? 0.17 : 0.062;
        this.beams.push({ from: (o) => plan.muzzle(shot, o), to, life: look.heavy ? 0.24 : 0.13, max: look.heavy ? 0.24 : 0.13, width, color: look.color, tile: TILE.beam });
        this.after(0.02, () => arrive(to));
        break;
      }
      case 'needle':
        this.launch('needle', from, to, { speed: 48, width: 0.035, length: 0.7, color: look.color }, arrive);
        break;
      case 'dart':
        this.launch('dart', from, to, { speed: 34, width: 0.03, length: 0.9, color: 0x9fb0bf, prop: this.prop('bolt', 0x8b9298) }, arrive);
        break;
      case 'plasma':
        this.launch('plasma', from, to, { speed: 23, width: 0.3, length: 1.3, color: look.color, trail: 1 }, arrive);
        break;
      case 'melta': {
        this.beams.push({ from: (o) => plan.muzzle(shot, o), to, life: 0.34, max: 0.34, width: look.heavy ? 0.34 : 0.22, color: 0xff8a2a, tile: TILE.beam });
        this.stream(0.24, 0.016 / this.density, () => {
          const m = plan.muzzle(shot, new THREE.Vector3());
          this.emit({ tile: TILE.flameA, pos: m, vel: _b.subVectors(to, m).multiplyScalar(rand(3.4, 4.6)), size: 0.14, sizeEnd: 0.5, color: 0xfff0b0, colorEnd: 0xff4a10, life: rand(0.18, 0.26), spin: rand(-6, 6), alpha: 0.7, dissolve: 0.6 });
          this.sparks(to, dir, 2, 0xffb040, 3.5, plan.targetFloor);
        });
        this.after(0.05, () => arrive(to));
        break;
      }
      case 'web':
        this.webStream(plan, shot, to, arrive);
        break;
      case 'lob':
      case 'throw': {
        const dist = from.distanceTo(to);
        const lob = look.kind === 'lob';
        this.launch(look.kind, from, plan.detonates || plan.miss ? _c.copy(to).setY(plan.targetFloor + 0.12).clone() : to, {
          speed: lob ? 17 : 12, arc: Math.min(2.2, dist * (lob ? 0.14 : 0.24)), trail: lob ? 0.9 : 0, prop: this.prop('grenade', lob ? 0x6a5a34 : 0x4c5148),
        }, arrive);
        break;
      }
      case 'rocket':
        this.launch('rocket', from, to, { speed: 19, trail: 1, prop: this.prop('rocket', 0x6b6f66) }, arrive);
        // Backblast
        for (let i = 0; i < this.n(7); i++)
          this.emit({ tile: TILE.smokeB, pos: _c.copy(from).addScaledVector(dir, -1.1), vel: scatter(dir, 0.35).multiplyScalar(-rand(2, 5)), drag: 4, size: 0.2, sizeEnd: rand(0.8, 1.3), color: 0xbdb5a8, alpha: 0.5, glow: 0, life: rand(0.6, 1.1), fadeIn: 0.05, dissolve: 0.9 });
        break;
      case 'grav':
        this.launch('grav', from, to, { speed: 20, width: 0.16, length: 1.1, color: look.color, trail: 1 }, arrive);
        for (let i = 0; i < 5; i++)
          this.after(i * 0.045, () => this.emit({ tile: TILE.ring, pos: _c.lerpVectors(from, to, 0.12 + i * 0.19), size: 0.2, sizeEnd: 0.85, color: look.color, alpha: 0.8, life: 0.34 }));
        break;
      case 'arc':
        for (let i = 0; i < 2; i++) this.beams.push({ from: (o) => plan.muzzle(shot, o), to, life: 0.38, max: 0.38, width: 0.5 - i * 0.2, color: i ? 0xffffff : look.color, tile: TILE.arc });
        this.stream(0.34, 0.05, () => this.flashLight(to, look.color, 10, 0.09));
        this.after(0.03, () => arrive(to));
        break;
      case 'wave': {
        const time = from.distanceTo(to) / 26;
        for (let i = 0; i < 6; i++) {
          this.after((time * i) / 6, () => {
            const at = new THREE.Vector3().lerpVectors(from, to, i / 6);
            this.emit({ tile: TILE.ring, pos: at, size: 0.25, sizeEnd: 0.9 + i * 0.12, color: 0xffe0b0, alpha: 0.6, life: 0.26 });
            this.dust(at.setY(plan.targetFloor), 2, 0.5);
          });
        }
        this.after(time, () => arrive(to));
        break;
      }
    }
  }

  private webStream(plan: FirePlan, shot: number, to: THREE.Vector3, arrive: (at: THREE.Vector3) => void) {
    const start = plan.muzzle(shot, new THREE.Vector3());
    const time = Math.max(0.1, start.distanceTo(to) / 26);
    this.stream(0.32, 0.007 / this.density, () => {
      const m = plan.muzzle(shot, new THREE.Vector3());
      const v = _b.subVectors(to, m).divideScalar(time);
      const side = v.length() * 0.05;
      const vel = new THREE.Vector3(v.x + rand(-side, side), v.y + rand(-side, side) + time * 2, v.z + rand(-side, side));
      this.emit({ tile: TILE.beam, pos: m, vel, gravity: 4, stretch: 0.05, size: 0.07, color: 0xf0fffb, colorEnd: 0xa8efe4, alpha: 0.95, glow: 0.25, life: time });
      this.emit({ tile: TILE.drop, pos: m, vel: vel.clone().multiplyScalar(rand(0.85, 1)), gravity: 4, size: rand(0.05, 0.11), color: 0xe4fff9, alpha: 0.9, glow: 0.2, life: time });
    });
    this.after(time, () => arrive(to));
  }

  private flameStream(plan: FirePlan) {
    const { look } = plan;
    const chem = look.color === 0x86e03a;
    const seconds = look.heavy ? 0.72 : 0.56;
    const reach = plan.muzzle(0, new THREE.Vector3()).distanceTo(plan.target) + 0.7;
    const flight = Math.min(0.42, 0.2 + reach * 0.022);
    plan.onShot?.(0, plan.muzzle(0, new THREE.Vector3()));
    this.stream(seconds, 0.0065 / this.density, () => {
      const m = plan.muzzle(0, new THREE.Vector3());
      const aim = new THREE.Vector3().subVectors(plan.target, m).normalize();
      const v = scatter(aim, 0.085).multiplyScalar((reach / flight) * rand(1.25, 1.75));
      this.flashLight(_c.copy(m).addScaledVector(aim, reach * 0.4), chem ? 0x8dff4a : 0xff8a2a, rand(13, 19), 0.16);
      this.emit({
        tile: Math.random() < 0.5 ? TILE.flameA : TILE.flameB, pos: _c.copy(m).addScaledVector(v, rand(0, 0.03)), vel: v, drag: 2.6, gravity: -1.7,
        size: 0.2, sizeEnd: rand(1, 1.7) * (look.heavy ? 1.25 : 1), color: chem ? 0xe2ff8a : 0xffe08a, colorEnd: chem ? 0x2f8a1e : 0xe03a08, alpha: 0.72,
        glow: chem ? 0.7 : 1, glowEnd: chem ? 0.25 : 0.75, life: flight * rand(1.1, 1.75), spin: rand(-4, 4), dissolve: 0.8,
      });
      if (Math.random() < 0.3)
        this.emit({
          tile: TILE.smokeB, pos: _c.copy(m).addScaledVector(aim, reach * rand(0.45, 1)), vel: new THREE.Vector3(aim.x * 1.4, rand(0.9, 1.7), aim.z * 1.4), drag: 1.2, delay: flight,
          size: 0.4, sizeEnd: rand(1.1, 1.8), color: chem ? 0x5f7a34 : 0x3a3431, alpha: 0.5, glow: 0, life: rand(0.9, 1.5), fadeIn: 0.25, spin: rand(-0.8, 0.8), dissolve: 0.9, floor: plan.targetFloor,
        });
      if (Math.random() < 0.28) this.emit({ tile: TILE.glow, pos: m, vel: v.clone().multiplyScalar(0.8).add(_b.set(0, rand(0.5, 2), 0)), drag: 2, gravity: -0.6, size: 0.06, sizeEnd: 0.02, color: chem ? 0xc8ff5a : 0xffc050, life: rand(0.6, 1.1) });
    });
    this.stream(seconds, 0.016, () => {
      const m = plan.muzzle(0, new THREE.Vector3());
      const aim = new THREE.Vector3().subVectors(plan.target, m).normalize();
      const len = Math.min(2, reach * 0.42) * rand(0.8, 1.1);
      this.emit({ tile: TILE.jet, pos: _c.copy(m).addScaledVector(aim, len / 2), axis: aim.multiplyScalar(len / 2), size: rand(0.3, 0.44), color: chem ? 0xe2ff8a : 0xffd27a, colorEnd: chem ? 0x7fd040 : 0xff7a1a, life: 0.05 });
    });
    this.after(flight * 0.75, () => {
      plan.onArrive(0, plan.target);
      this.burningGround(plan.target.clone().setY(plan.targetFloor), chem, 0.95);
    });
  }

  /** Low flames that lick the floor for a moment after fire has passed over it. */
  burningGround(at: THREE.Vector3, chem = false, radius = 0.8) {
    this.stream(1.1, 0.035 / this.density, (k) => {
      const a = rand(0, Math.PI * 2), r = Math.sqrt(Math.random()) * radius;
      this.emit({
        tile: Math.random() < 0.5 ? TILE.flameA : TILE.flameB, pos: _c.set(at.x + Math.cos(a) * r, at.y + 0.12, at.z + Math.sin(a) * r), vel: new THREE.Vector3(0, rand(0.7, 1.5), 0),
        size: 0.32 * (1.1 - k * 0.6), sizeEnd: 0.1, color: chem ? 0xc8ff6a : 0xffc458, colorEnd: chem ? 0x2f8a1e : 0xd83208, alpha: 0.8, life: rand(0.25, 0.5), spin: rand(-3, 3), dissolve: 0.7,
      });
    });
  }

  // --- Impacts ---------------------------------------------------------------------------------

  sparks(at: THREE.Vector3, dir: THREE.Vector3 | null, count: number, color: number, speed: number, floor: number) {
    for (let i = 0; i < this.n(count); i++) {
      const v = new THREE.Vector3(rand(-1, 1), rand(-0.3, 1.2), rand(-1, 1)).normalize();
      if (dir) v.addScaledVector(dir, -0.75).normalize();
      this.emit({
        tile: TILE.streak, pos: at, vel: v.multiplyScalar(speed * rand(0.45, 1.5)), stretch: 0.04, size: rand(0.022, 0.045), color: i % 3 ? color : 0xfff4d8, colorEnd: color,
        gravity: 9, drag: 1.4, life: rand(0.18, 0.5), floor, bounce: 0.42,
      });
    }
  }

  dust(at: THREE.Vector3, count: number, size: number, color = 0x9c8c76) {
    for (let i = 0; i < this.n(count); i++) {
      const a = rand(0, Math.PI * 2);
      this.emit({
        tile: i % 2 ? TILE.smokeA : TILE.smokeB, pos: _c.set(at.x + Math.cos(a) * size * 0.2, at.y + rand(0.08, 0.2), at.z + Math.sin(a) * size * 0.2),
        vel: new THREE.Vector3(Math.cos(a) * size * rand(0.8, 2.2), rand(0.3, 1), Math.sin(a) * size * rand(0.8, 2.2)), drag: 3.6, size: size * 0.4, sizeEnd: size * rand(1.1, 1.7),
        color, alpha: 0.46, glow: 0, life: rand(0.5, 0.95), fadeIn: 0.08, spin: rand(-1, 1), dissolve: 0.85, floor: at.y,
      });
    }
  }

  /** Flat expanding ring on the ground. */
  groundRing(at: THREE.Vector3, color: number, from: number, to: number, life: number, alpha = 0.85) {
    this.emit({ tile: TILE.ring, pos: _c.copy(at).setY(at.y + 0.05), flat: true, size: from * 2.5, sizeEnd: to * 2.5, color, alpha, life, rot: 0 });
  }

  /** A shot striking a body. */
  hit(at: THREE.Vector3, dir: THREE.Vector3, look: ShotLook, saved: boolean, floor: number) {
    const energy = look.kind === 'las' || look.kind === 'plasma' || look.kind === 'arc' || look.kind === 'grav';
    const hue = energy ? look.color : look.kind === 'needle' ? look.color : 0xffb04a;
    const big = look.heavy || look.kind === 'bolt' || look.kind === 'plasma' || look.kind === 'melta' ? 1.35 : 1;
    if (look.kind === 'web') {
      this.webSplat(at, dir, floor);
      return;
    }
    if (saved) {
      // Armour holds: a hard, cold glint and sparks thrown straight back
      this.flashLight(this.facing(at, dir), 0xbfdcff, 7, 0.12);
      this.emit({ tile: TILE.glint, pos: at, size: 0.75 * big, sizeEnd: 0.3, color: 0xcfe6ff, life: 0.16, rot: rand(-0.4, 0.4) });
      this.emit({ tile: TILE.ring, pos: at, size: 0.12, sizeEnd: 0.6 * big, color: 0x9cc8ff, alpha: 0.7, life: 0.2 });
      this.sparks(at, dir, 9, 0xcfe2ff, 5, floor);
      return;
    }
    this.flashLight(this.facing(at, dir), hue, 6 * big, 0.12);
    this.emit({ tile: TILE.star, pos: at, size: 0.5 * big, sizeEnd: 0.2, color: 0xfff0c8, colorEnd: hue, life: 0.09 });
    this.emit({ tile: TILE.glow, pos: at, size: 0.85 * big, sizeEnd: 0.35, color: hue, alpha: 0.65, life: 0.16 });
    this.sparks(at, dir, look.kind === 'needle' ? 3 : 6 * big, hue, 3.6, floor);
    if (look.kind === 'bolt') {
      // Bolts burst after they strike
      for (let i = 0; i < 3; i++) this.emit({ tile: TILE.flameA, pos: at, vel: new THREE.Vector3(rand(-1, 1), rand(0, 1), rand(-1, 1)), size: 0.2, sizeEnd: 0.6, color: 0xffd070, colorEnd: 0xe04008, life: 0.2, dissolve: 0.7 });
    } else if (look.kind === 'plasma' || look.kind === 'arc') {
      this.energyBurst(at, look.color, look.heavy ? 1.3 : 1);
    } else if (look.kind === 'grav') {
      this.implosion(at, look.color, floor);
    } else if (look.kind === 'melta') {
      for (let i = 0; i < this.n(10); i++) this.emit({ tile: TILE.drop, pos: at, vel: new THREE.Vector3(rand(-2, 2), rand(1, 3.4), rand(-2, 2)), gravity: 9, size: rand(0.04, 0.08), color: 0xffe08a, colorEnd: 0xd83208, life: rand(0.4, 0.8), floor, bounce: 0.25 });
    } else if (look.kind === 'las') {
      for (let i = 0; i < 2; i++) this.emit({ tile: TILE.glow, pos: at, size: 0.22, sizeEnd: 0.1, color: 0xff7a30, life: 0.4, alpha: 0.8 });
    }
    this.puff(at, dir, 0.34 * big, look.kind === 'las' || look.kind === 'melta' ? 0x6d6762 : 0xa39a8c, look.kind === 'needle' ? 1 : 2);
  }

  private puff(at: THREE.Vector3, dir: THREE.Vector3, size: number, color: number, count: number) {
    for (let i = 0; i < this.n(count); i++)
      this.emit({ tile: i % 2 ? TILE.smokeA : TILE.wisp, pos: at, vel: new THREE.Vector3(-dir.x * rand(0.2, 1), rand(0.4, 1.1), -dir.z * rand(0.2, 1)), drag: 2.6, size, sizeEnd: size * 2.4, color, alpha: 0.4, glow: 0, life: rand(0.45, 0.8), fadeIn: 0.1, spin: rand(-1, 1), dissolve: 0.85 });
  }

  /** A stray shot chewing up the floor. */
  groundHit(at: THREE.Vector3, dir: THREE.Vector3, look: ShotLook) {
    const energy = look.kind === 'las' || look.kind === 'plasma' || look.kind === 'arc' || look.kind === 'grav';
    if (look.kind === 'web') {
      this.emit({ tile: TILE.web, pos: at, flat: true, size: 0.3, sizeEnd: 1.2, color: 0xe4fff9, alpha: 0.85, glow: 0.1, life: 1.2 });
      return;
    }
    this.emit({ tile: TILE.star, pos: at, size: 0.36, sizeEnd: 0.15, color: 0xfff0c8, colorEnd: energy ? look.color : 0xff9a3a, life: 0.08 });
    this.sparks(at, null, 5, energy ? look.color : 0xffb860, 3.4, at.y - 0.05);
    this.dust(_a.copy(at).setY(at.y - 0.05), look.heavy ? 4 : 2, look.heavy ? 0.55 : 0.36);
    if (look.kind === 'plasma') this.energyBurst(at, look.color, 0.8);
    if (!energy && look.kind !== 'needle' && Math.random() < 0.6) {
      // Ricochet whining away
      const v = new THREE.Vector3(dir.x + rand(-0.5, 0.5), rand(0.3, 0.8), dir.z + rand(-0.5, 0.5)).normalize().multiplyScalar(rand(13, 20));
      this.emit({ tile: TILE.streak, pos: at, vel: v, stretch: 0.045, size: 0.035, color: 0xffd890, colorEnd: 0xff7a20, life: 0.2 });
    }
  }

  webSplat(at: THREE.Vector3, dir: THREE.Vector3, floor: number) {
    this.emit({ tile: TILE.web, pos: _c.copy(at).addScaledVector(dir, -0.18), size: 0.4, sizeEnd: 1.5, color: 0xeafffb, colorEnd: 0xb9efe6, alpha: 0.95, glow: 0.1, life: 0.95, spin: rand(-0.5, 0.5) });
    for (let i = 0; i < this.n(10); i++) this.emit({ tile: TILE.drop, pos: at, vel: new THREE.Vector3(rand(-2.2, 2.2), rand(0, 2.6), rand(-2.2, 2.2)), gravity: 8, size: rand(0.04, 0.09), color: 0xe4fff9, alpha: 0.95, glow: 0.1, life: rand(0.4, 0.7), floor, bounce: 0.1 });
    this.puff(at, dir, 0.3, 0xcdeee8, 2);
  }

  energyBurst(at: THREE.Vector3, color: number, scale: number) {
    this.flashLight(_a.copy(at).setY(at.y + 1.1), color, 13 * scale, 0.26);
    this.emit({ tile: TILE.glow, pos: at, size: 1.9 * scale, sizeEnd: 1, color, alpha: 0.75, life: 0.24 });
    this.emit({ tile: TILE.ring, pos: at, size: 0.3, sizeEnd: 1.9 * scale, color, alpha: 0.85, life: 0.3 });
    for (let i = 0; i < this.n(7); i++)
      this.emit({ tile: i % 2 ? TILE.flameA : TILE.flameB, pos: at, vel: new THREE.Vector3(rand(-1.7, 1.7), rand(-0.2, 1.9), rand(-1.7, 1.7)).multiplyScalar(scale), drag: 3, size: 0.3 * scale, sizeEnd: 1.05 * scale, color: 0xeaf9ff, colorEnd: color, alpha: 0.85, life: rand(0.22, 0.46), spin: rand(-4, 4), dissolve: 0.85 });
    for (let i = 0; i < 4; i++)
      this.emit({ tile: TILE.arc, pos: _c.copy(at).add(_b.set(rand(-0.25, 0.25), rand(-0.3, 0.35), rand(-0.25, 0.25))), axis: _s.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(0.38 * scale), size: 0.34, color: 0xe4f6ff, colorEnd: color, delay: i * 0.05, life: 0.09 });
  }

  /** Crackling bolt between two fixed points. */
  lightning(from: THREE.Vector3, to: THREE.Vector3, color: number, life: number) {
    const start = from.clone();
    this.beams.push({ from: (o) => o.copy(start), to: to.clone(), life, max: life, width: 0.45, color, tile: TILE.arc });
  }

  implosion(at: THREE.Vector3, color: number, floor: number) {
    for (let i = 0; i < this.n(18); i++) {
      const off = new THREE.Vector3(rand(-1, 1), rand(-0.6, 1), rand(-1, 1)).normalize().multiplyScalar(rand(0.8, 1.5));
      this.emit({ tile: TILE.streak, pos: _c.copy(at).add(off), vel: off.multiplyScalar(-3.6), stretch: 0.07, size: 0.05, color, life: 0.25, fadeIn: 0.3, delay: rand(0, 0.12) });
    }
    this.emit({ tile: TILE.ring, pos: at, size: 2.3, sizeEnd: 0.15, color, alpha: 0.9, life: 0.3, fadeIn: 0.25 });
    this.after(0.28, () => {
      this.flashLight(_a.copy(at).setY(at.y + 1.1), color, 11, 0.24);
      this.emit({ tile: TILE.glow, pos: at, size: 1.5, sizeEnd: 0.4, color, alpha: 0.8, life: 0.22 });
      this.groundRing(_a.copy(at).setY(floor), color, 0.2, 1.7, 0.42);
    });
  }

  /** Blast weapon detonation. `ground` is the point on the floor under the blast. */
  explosion(ground: THREE.Vector3, scale: number, mood: 'fire' | 'chem' | 'plasma' = 'fire') {
    const hot = mood === 'chem' ? 0xe6ff9a : mood === 'plasma' ? 0xe8f9ff : 0xffe9a8;
    const mid = mood === 'chem' ? 0x8ee03a : mood === 'plasma' ? 0x4cc4ff : 0xff9a2e;
    const cool = mood === 'chem' ? 0x2f7a1e : mood === 'plasma' ? 0x1460c8 : 0xc42a06;
    const soot = mood === 'chem' ? 0x5d7038 : 0x3b3531;
    const at = ground.clone().setY(ground.y + 0.4 * scale);
    this.flashLight(_a.copy(at).setY(at.y + 1.3), mid, 26 * scale, 0.42);
    this.emit({ tile: TILE.glow, pos: at, size: 4.6 * scale, sizeEnd: 2.6 * scale, color: mid, alpha: 0.6, life: 0.2, floor: ground.y });
    this.emit({ tile: TILE.star, pos: at, size: 2.7 * scale, sizeEnd: 1.5 * scale, color: hot, colorEnd: mid, life: 0.09, floor: ground.y });
    this.groundRing(ground, hot, 0.3, 2.3 * scale, 0.34);
    for (let i = 0; i < this.n(15); i++) {
      const a = (i / 15) * Math.PI * 2 + rand(-0.3, 0.3), out = rand(0.6, 3.2) * scale;
      this.emit({
        tile: i % 2 ? TILE.flameA : TILE.flameB, pos: at, vel: new THREE.Vector3(Math.cos(a) * out, rand(0.3, 3.6) * scale, Math.sin(a) * out), drag: 3.4, gravity: -1.4, delay: rand(0, 0.05),
        size: 0.45 * scale, sizeEnd: rand(1.2, 2) * scale, color: hot, colorEnd: cool, alpha: 0.95, glow: 0.9, glowEnd: 0.35, life: rand(0.32, 0.62), spin: rand(-3, 3), dissolve: 1, floor: ground.y,
      });
    }
    for (let i = 0; i < this.n(14); i++) {
      const a = (i / 14) * Math.PI * 2, stem = i % 3 === 0, out = (stem ? 0.3 : rand(0.8, 2.1)) * scale;
      this.emit({
        tile: i % 2 ? TILE.smokeA : TILE.smokeB, pos: at, vel: new THREE.Vector3(Math.cos(a) * out, (stem ? rand(2, 3.2) : rand(0.7, 1.7)) * scale, Math.sin(a) * out), drag: 1.9, gravity: -0.5, delay: rand(0.06, 0.2),
        size: 0.6 * scale, sizeEnd: rand(1.7, 2.6) * scale, color: soot, colorEnd: 0x6f6861, alpha: 0.68, glow: 0, life: rand(1, 1.9), fadeIn: 0.14, spin: rand(-0.9, 0.9), dissolve: 0.95, floor: ground.y,
      });
    }
    // Dust skirt rolling out along the floor
    for (let i = 0; i < this.n(12); i++) {
      const a = (i / 12) * Math.PI * 2 + rand(-0.2, 0.2);
      this.emit({ tile: TILE.smokeA, pos: _c.copy(ground).setY(ground.y + 0.15), vel: new THREE.Vector3(Math.cos(a) * 5.4 * scale, 0.25, Math.sin(a) * 5.4 * scale), drag: 4.4, size: 0.4 * scale, sizeEnd: 1.3 * scale, color: 0x9c8c76, alpha: 0.42, glow: 0, life: rand(0.6, 1), fadeIn: 0.08, dissolve: 0.9, floor: ground.y });
    }
    for (let i = 0; i < this.n(9); i++) {
      const a = rand(0, Math.PI * 2), out = rand(1.6, 4.6) * scale;
      this.emit({ tile: TILE.chunk, pos: at, vel: new THREE.Vector3(Math.cos(a) * out, rand(2.4, 5.6), Math.sin(a) * out), gravity: 11, size: rand(0.05, 0.13) * scale, color: 0x4a423a, glow: 0, life: rand(0.8, 1.3), spin: rand(-14, 14), floor: ground.y, bounce: 0.35 });
    }
    this.sparks(at, null, 20, mid, 7.5 * scale, ground.y);
    for (let i = 0; i < this.n(10); i++)
      this.emit({ tile: TILE.glow, pos: at, vel: new THREE.Vector3(rand(-2, 2), rand(1.5, 4.4), rand(-2, 2)), drag: 1.7, gravity: -0.3, size: 0.09, sizeEnd: 0.03, color: mid, colorEnd: cool, life: rand(0.8, 1.7), delay: 0.05 });
    if (mood !== 'plasma') this.after(0.18, () => this.burningGround(ground, mood === 'chem', 0.75 * scale));
    else this.energyBurst(at, mid, 1.3 * scale);
  }

  /** Smoke or gas canister opening. */
  canister(ground: THREE.Vector3, color: number) {
    this.dust(ground, 3, 0.4);
    this.stream(0.7, 0.035 / this.density, () => {
      const a = rand(0, Math.PI * 2);
      this.emit({ tile: Math.random() < 0.5 ? TILE.smokeA : TILE.smokeB, pos: _c.copy(ground).setY(ground.y + 0.12), vel: new THREE.Vector3(Math.cos(a) * rand(1, 2.8), rand(0.6, 2.2), Math.sin(a) * rand(1, 2.8)), drag: 2.2, size: 0.25, sizeEnd: rand(1.3, 2.1), color, alpha: 0.6, glow: 0, life: rand(0.9, 1.5), fadeIn: 0.06, spin: rand(-0.8, 0.8), dissolve: 0.8, floor: ground.y });
    });
  }

  // --- Melee -----------------------------------------------------------------------------------

  /** Follows a blade between `start` and `stop` seconds from now and leaves a fading arc behind it. */
  bladeTrail(sample: Trail['sample'], start: number, stop: number, color: number) {
    const geo = new THREE.BufferGeometry();
    const idx: number[] = [], shade = new Float32Array(TRAIL_STEPS * 6);
    for (let i = 0; i < TRAIL_STEPS - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geo.setIndex(idx);
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_STEPS * 6), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(shade, 3).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.MeshBasicMaterial({ color, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 11;
    mesh.visible = false;
    mesh.raycast = () => {};
    this.group.add(mesh);
    this.trails.push({ sample, start, stop, age: 0, color, points: 0, ring: Array.from({ length: TRAIL_POINTS * 2 }, () => new THREE.Vector3()), mesh });
  }

  private stepTrails(dt: number) {
    for (let i = this.trails.length - 1; i >= 0; i--) {
      const t = this.trails[i];
      t.age += dt;
      if (t.age < t.start) continue;
      const ring = t.ring;
      if (dt > 0 && t.age <= t.stop && t.sample(_a, _b)) {
        for (let k = Math.min(t.points, TRAIL_POINTS - 1); k > 0; k--) {
          ring[k * 2].copy(ring[k * 2 - 2]);
          ring[k * 2 + 1].copy(ring[k * 2 - 1]);
        }
        ring[0].copy(_a);
        ring[1].copy(_b);
        t.points = Math.min(TRAIL_POINTS, t.points + 1);
      }
      const fade = Math.max(0, 1 - Math.max(0, t.age - t.stop) / 0.16);
      if (fade <= 0) {
        this.group.remove(t.mesh);
        t.mesh.geometry.dispose();
        t.mesh.material.dispose();
        this.trails.splice(i, 1);
        continue;
      }
      if (t.points < 2) continue;
      const pos = t.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      const col = t.mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
      const last = t.points - 1;
      for (let k = 0; k < TRAIL_STEPS; k++) {
        const u = k / (TRAIL_STEPS - 1), along = u * last, s = Math.min(Math.floor(along), last - 1), f = along - s;
        for (let edge = 0; edge < 2; edge++) {
          const p = (n: number) => ring[Math.max(0, Math.min(last, n)) * 2 + edge];
          catmull(p(s - 1), p(s), p(s + 1), p(s + 2), f, edge ? _b : _a);
        }
        // Only the outer part of the blade leaves a streak
        _a.lerp(_b, 0.35);
        pos.setXYZ(k * 2, _a.x, _a.y, _a.z);
        pos.setXYZ(k * 2 + 1, _b.x, _b.y, _b.z);
        const g = Math.pow(1 - u, 1.8) * fade * 0.55;
        col.setXYZ(k * 2, 0, 0, 0);
        col.setXYZ(k * 2 + 1, g, g, g);
      }
      pos.needsUpdate = col.needsUpdate = true;
      t.mesh.visible = true;
    }
  }

  /** The moment a melee blow lands. */
  clash(at: THREE.Vector3, dir: THREE.Vector3, color: number, o: { heavy: boolean; saved: boolean; powered: boolean; chain: boolean; floor: number }) {
    const size = o.heavy ? 1.3 : 1;
    const hue = o.saved ? 0xcfe2ff : o.powered ? color : 0xffb45a;
    this.flashLight(this.facing(at, dir), hue, 8 * size, 0.16);
    this.emit({ tile: o.saved ? TILE.glint : TILE.star, pos: at, size: 0.95 * size, sizeEnd: 0.4, color: 0xfff4dc, colorEnd: hue, life: 0.11 });
    this.emit({ tile: TILE.glow, pos: at, size: 1.1 * size, sizeEnd: 0.5, color: hue, alpha: 0.6, life: 0.18 });
    this.sparks(at, dir, o.heavy ? 15 : 10, hue, 4.6, o.floor);
    this.puff(at, dir, 0.36 * size, 0xa39a8c, 2);
    if (o.powered) for (let i = 0; i < 4; i++) this.emit({ tile: TILE.arc, pos: _c.copy(at).add(_b.set(rand(-0.2, 0.2), rand(-0.3, 0.3), rand(-0.2, 0.2))), axis: _s.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(0.36), size: 0.32, color: 0xeaf7ff, colorEnd: color, delay: i * 0.045, life: 0.09 });
    if (o.chain) this.stream(0.26, 0.014 / this.density, () => this.sparks(at, dir, 2, 0xffa63e, 6, o.floor));
    if (o.heavy) {
      this.groundRing(_a.copy(at).setY(o.floor), 0xd9c4a0, 0.2, 1.15, 0.3, 0.45);
      this.dust(_a, 5, 0.6);
    }
  }

  /** A ring and rising motes in one colour, for powers and status changes. */
  pulse(feet: THREE.Vector3, color: number) {
    this.groundRing(feet, color, 0.35, 1.25, 0.6);
    for (let i = 0; i < this.n(14); i++) {
      const a = rand(0, Math.PI * 2);
      this.emit({ tile: i % 4 ? TILE.glow : TILE.glint, pos: _c.set(feet.x + Math.cos(a) * 0.45, feet.y + rand(0.05, 0.7), feet.z + Math.sin(a) * 0.45), vel: new THREE.Vector3(0, rand(0.7, 1.7), 0), size: i % 4 ? 0.09 : 0.22, sizeEnd: 0.03, color, life: rand(0.5, 0.95), fadeIn: 0.15, delay: rand(0, 0.2), rot: 0 });
    }
  }

  /** A body dropping onto the floor plates. */
  bodyFall(ground: THREE.Vector3) {
    this.dust(ground, 9, 0.85);
    this.groundRing(ground, 0xe0cfae, 0.3, 1.5, 0.36, 0.4);
  }

  /** Flames clinging to a burning fighter; call every frame while they burn. */
  burn(feet: THREE.Vector3, height: number, dt: number) {
    for (let i = Math.random() + dt * 58 * this.density; i >= 1; i--) {
      const a = rand(0, Math.PI * 2);
      this.emit({
        tile: Math.random() < 0.5 ? TILE.flameA : TILE.flameB, pos: _c.set(feet.x + Math.cos(a) * 0.34, feet.y + rand(0.15, height * 0.85), feet.z + Math.sin(a) * 0.34), vel: new THREE.Vector3(rand(-0.15, 0.15), rand(0.9, 1.7), rand(-0.15, 0.15)),
        size: rand(0.42, 0.66), sizeEnd: 0.14, color: 0xffcf66, colorEnd: 0xdc3408, alpha: 0.85, life: rand(0.32, 0.6), spin: rand(-3, 3), fadeIn: 0.15, dissolve: 0.75,
      });
    }
    if (Math.random() < dt * 5 * this.density)
      this.emit({ tile: TILE.smokeA, pos: _c.set(feet.x, feet.y + height, feet.z), vel: new THREE.Vector3(rand(-0.15, 0.15), rand(0.8, 1.2), rand(-0.15, 0.15)), size: 0.3, sizeEnd: 1, color: 0x3a3431, alpha: 0.42, glow: 0, life: rand(1, 1.6), fadeIn: 0.25, spin: rand(-0.6, 0.6), dissolve: 0.9 });
    if (Math.random() < dt * 6 * this.density)
      this.emit({ tile: TILE.glow, pos: _c.set(feet.x + rand(-0.2, 0.2), feet.y + rand(0.4, height), feet.z + rand(-0.2, 0.2)), vel: new THREE.Vector3(rand(-0.5, 0.5), rand(1, 2), rand(-0.5, 0.5)), size: 0.05, sizeEnd: 0.02, color: 0xffb040, life: rand(0.6, 1.1) });
  }

  dispose() {
    this.queue.length = this.streams.length = this.shots.length = this.beams.length = 0;
    for (const t of this.trails) {
      t.mesh.geometry.dispose();
      t.mesh.material.dispose();
    }
    this.trails.length = 0;
    this.casingMesh.dispose();
    this.owned.forEach((o) => o.dispose());
    this.field.dispose();
  }
}
