import * as THREE from 'three';
import { Weapon } from '../types/game';
import { buildBakedProp, buildBakedWeapon } from './bakedSculpts';
import { getSurfaceTextureBank } from './textures';

/**
 * Ultra-high-polygon differentiated 3D weapons & shields with a unified, consistent scale ladder
 * plus procedural PBR metal/armor/wood micro-textures and dense composite gunsmith sub-elements:
 * - Pistols:        ~0.35–0.42u (crisp sidearms, chunky bolt/plasma variants)
 * - 1H Knives/Swords: ~0.46–0.82u (clear blades with fullers, crossguards, quillons & engine housings)
 * - Rifles/Shotguns:  ~0.76–0.88u (Combat Shotgun beefed up with side-saddle shells, heat shield, pump & drum!)
 * - Special Assault:  ~0.86–0.94u (Flamer, Melta, Grav, Grenade Launcher — hoses, gauges, cooling rails)
 * - Long Snipers:     ~1.02–1.08u (elongated fluted barrels, bipod feet, cheek rest, multi-lens scope)
 * - True Heavy:       ~0.98–1.08u (Heavy Stubber / Heavy Bolter / Plasma Cannon — optic pods, feed chutes, stabilizers)
 * - Polearms:         ~1.08–1.18u
 */

const bevelBoxCache = new Map<string, THREE.BufferGeometry>();

function getBevelBox(w: number, h: number, d: number, bevel = 0.008): THREE.BufferGeometry {
  const b = Math.min(bevel, w * 0.28, h * 0.28, d * 0.28);
  const key = `${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}|${b.toFixed(3)}`;
  const hit = bevelBoxCache.get(key);
  if (hit) return hit;

  const hw = Math.max(0.002, w * 0.5 - b);
  const hh = Math.max(0.002, h * 0.5 - b);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.004, d - b * 2),
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 4,
  });
  geo.center();
  geo.computeVertexNormals();
  bevelBoxCache.set(key, geo);
  return geo;
}

const cylCache = new Map<string, THREE.BufferGeometry>();
function getCyl(rt: number, rb: number, h: number, segs = 28): THREE.BufferGeometry {
  const key = `${rt.toFixed(3)}|${rb.toFixed(3)}|${h.toFixed(3)}|${segs}`;
  const hit = cylCache.get(key);
  if (hit) return hit;
  const g = new THREE.CylinderGeometry(rt, rb, h, segs);
  cylCache.set(key, g);
  return g;
}

const torusCache = new Map<string, THREE.BufferGeometry>();
function getTorus(
  r: number,
  tube: number,
  radSegs = 14,
  tubSegs = 28,
  arc = Math.PI * 2
): THREE.BufferGeometry {
  const key = `${r.toFixed(3)}|${tube.toFixed(3)}|${radSegs}|${tubSegs}|${arc.toFixed(3)}`;
  const hit = torusCache.get(key);
  if (hit) return hit;
  const g = new THREE.TorusGeometry(r, tube, radSegs, tubSegs, arc);
  torusCache.set(key, g);
  return g;
}

const sphereCache = new Map<string, THREE.BufferGeometry>();
function getSphere(r: number, ws = 14, hs = 12): THREE.BufferGeometry {
  const key = `${r.toFixed(3)}|${ws}|${hs}`;
  const hit = sphereCache.get(key);
  if (hit) return hit;
  const g = new THREE.SphereGeometry(r, ws, hs);
  sphereCache.set(key, g);
  return g;
}

export function buildWeaponMesh(
  weapon: Weapon | undefined,
  accentHex: number,
  attachments: string[] = [],
  cleanMetal = false
): THREE.Group {
  const root = new THREE.Group();
  const g = new THREE.Group();
  root.add(g);

  const surf = getSurfaceTextureBank();

  const gunMetal = new THREE.MeshStandardMaterial({
    color: cleanMetal ? 0x465264 : 0x383c42,
    map: surf.metalMap,
    bumpMap: surf.metalBump,
    bumpScale: cleanMetal ? 0.009 : 0.017,
    metalness: cleanMetal ? 0.86 : 0.58,
    roughness: cleanMetal ? 0.26 : 0.58,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: cleanMetal ? 0x1e2530 : 0x222021,
    map: surf.metalMap,
    bumpMap: surf.metalBump,
    bumpScale: cleanMetal ? 0.01 : 0.019,
    metalness: cleanMetal ? 0.78 : 0.44,
    roughness: cleanMetal ? 0.36 : 0.68,
  });
  const brightSteel = new THREE.MeshStandardMaterial({
    color: cleanMetal ? 0xe6eef8 : 0x9aa0a6,
    map: surf.metalMap,
    bumpMap: surf.metalBump,
    bumpScale: cleanMetal ? 0.005 : 0.014,
    metalness: cleanMetal ? 0.94 : 0.68,
    roughness: cleanMetal ? 0.16 : 0.44,
  });
  const brass = new THREE.MeshStandardMaterial({
    color: cleanMetal ? 0xd9ac54 : 0x9e7a42,
    map: surf.metalMap,
    bumpMap: surf.metalBump,
    bumpScale: cleanMetal ? 0.007 : 0.015,
    metalness: cleanMetal ? 0.88 : 0.62,
    roughness: cleanMetal ? 0.24 : 0.54,
  });
  const woodStock = new THREE.MeshStandardMaterial({
    color: 0x673c22,
    map: surf.woodMap,
    bumpMap: surf.woodBump,
    bumpScale: 0.016,
    metalness: 0.06,
    roughness: 0.74,
  });
  const leatherWrap = new THREE.MeshStandardMaterial({
    color: 0x3b2416,
    map: surf.leatherMap,
    bumpMap: surf.leatherBump,
    bumpScale: 0.016,
    metalness: 0.08,
    roughness: 0.8,
  });
  const crimsonHousing = new THREE.MeshStandardMaterial({
    color: cleanMetal ? 0x9e2424 : 0x7a221e,
    map: surf.armorMap,
    bumpMap: surf.armorBump,
    bumpScale: cleanMetal ? 0.011 : 0.018,
    metalness: cleanMetal ? 0.48 : 0.26,
    roughness: cleanMetal ? 0.36 : 0.62,
  });
  const glow = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.7,
    roughness: 0.18,
    metalness: 0.2,
  });

  const id = weapon?.id || 'lasgun';
  const hasScope =
    attachments.includes('telescopic_sight') ||
    attachments.includes('infra_sight') ||
    attachments.includes('mono_sight');
  const isInfra = attachments.includes('infra_sight');
  const isMonoSight = attachments.includes('mono_sight') && !attachments.includes('telescopic_sight') && !isInfra;
  const hasLasProjector = attachments.includes('las_projector');
  const hasGunshroud = attachments.includes('gunshroud');
  const hasSuspensorWeb = attachments.includes('suspensor_web');
  const hasInferno = attachments.includes('inferno_ammo');
  const hasRadRounds = attachments.includes('rad_rounds');
  const hasHotshot = attachments.includes('hotshot_las_pack');
  const hasExecutioner = attachments.includes('executioner_ammo');
  const magMat = hasRadRounds
    ? new THREE.MeshStandardMaterial({
        color: 0x4ade80,
        emissive: 0x16a34a,
        emissiveIntensity: 1.5,
        roughness: 0.25,
      })
    : hasHotshot
    ? new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 1.5,
        roughness: 0.22,
      })
    : hasInferno
    ? new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xea580c,
        emissiveIntensity: 1.35,
        roughness: 0.28,
      })
    : hasExecutioner
    ? crimsonHousing
    : darkMetal;

  const addTriggerGuard = (y: number, z: number) => {
    const guard = new THREE.Mesh(getTorus(0.028, 0.006, 10, 20), darkMetal);
    guard.rotation.y = Math.PI / 2;
    guard.position.set(0, y, z);
    const trigger = new THREE.Mesh(getBevelBox(0.008, 0.026, 0.012, 0.002), brightSteel);
    trigger.position.set(0, y + 0.004, z - 0.006);
    trigger.rotation.x = 0.25;
    g.add(guard, trigger);
  };

  const addGripFurniture = (y: number, z: number, useWood = false) => {
    [-0.024, 0.024].forEach((gx) => {
      const cheek = new THREE.Mesh(
        getBevelBox(0.012, 0.095, 0.044, 0.003),
        useWood ? woodStock : leatherWrap
      );
      cheek.position.set(gx, y, z);
      cheek.rotation.x = -0.24;
      g.add(cheek);
    });
    const pommel = new THREE.Mesh(getBevelBox(0.052, 0.018, 0.066, 0.004), brass);
    pommel.position.set(0, y - 0.066, z - 0.016);
    pommel.rotation.x = -0.24;
    const selector = new THREE.Mesh(getCyl(0.011, 0.011, 0.014, 12), brass);
    selector.rotation.z = Math.PI / 2;
    selector.position.set(-0.042, y + 0.066, z + 0.024);
    g.add(pommel, selector);
  };

  const addReceiverRivets = (halfW: number, yLow: number, yHigh: number, zPositions: number[]) => {
    zPositions.forEach((rz) => {
      [-halfW, halfW].forEach((rx) => {
        const b1 = new THREE.Mesh(getSphere(0.008, 8, 8), brightSteel);
        b1.position.set(rx, yHigh, rz);
        const b2 = new THREE.Mesh(getSphere(0.008, 8, 8), brightSteel);
        b2.position.set(rx, yLow, rz);
        g.add(b1, b2);
      });
    });
  };

  const addChargingHandle = (x: number, y: number, z: number) => {
    const stem = new THREE.Mesh(getCyl(0.007, 0.007, 0.036, 12), brightSteel);
    stem.rotation.z = Math.PI / 2;
    stem.position.set(x, y, z);
    const knob = new THREE.Mesh(getCyl(0.013, 0.013, 0.018, 14), darkMetal);
    knob.rotation.z = Math.PI / 2;
    knob.position.set(x + Math.sign(x) * 0.018, y, z);
    g.add(stem, knob);
  };

  const addSlingSwivel = (y: number, z: number) => {
    const stud = new THREE.Mesh(getCyl(0.008, 0.008, 0.018, 10), darkMetal);
    stud.position.set(0, y, z);
    const loop = new THREE.Mesh(getTorus(0.016, 0.004, 8, 16), steelOrBrass(brass));
    loop.rotation.y = Math.PI / 2;
    loop.position.set(0, y - 0.016, z);
    g.add(stud, loop);
  };
  const steelOrBrass = (m: THREE.Material) => m;

  const addPressureGauge = (x: number, y: number, z: number, sideSign = 1) => {
    const casing = new THREE.Mesh(getCyl(0.024, 0.024, 0.018, 18), brass);
    casing.rotation.z = Math.PI / 2;
    casing.position.set(x, y, z);
    const face = new THREE.Mesh(getCyl(0.018, 0.018, 0.006, 16), glow);
    face.rotation.z = Math.PI / 2;
    face.position.set(x + sideSign * 0.009, y, z);
    g.add(casing, face);
  };

  const addTopRail = (y: number, z: number, len: number) => {
    const rail = new THREE.Mesh(getBevelBox(0.032, 0.016, len, 0.003), darkMetal);
    rail.position.set(0, y, z);
    g.add(rail);
    const notches = Math.max(4, Math.floor(len / 0.036));
    for (let i = 0; i < notches; i++) {
      const slot = new THREE.Mesh(getBevelBox(0.036, 0.01, 0.011, 0.002), gunMetal);
      slot.position.set(0, y + 0.008, z - len * 0.44 + (i / Math.max(1, notches - 1)) * len * 0.88);
      g.add(slot);
    }
    // Rear aperture iron sight
    const rearSight = new THREE.Mesh(getBevelBox(0.034, 0.028, 0.024, 0.003), darkMetal);
    rearSight.position.set(0, y + 0.018, z - len * 0.44);
    g.add(rearSight);
  };

  const addAttachmentScope = (y: number, z: number, muzzleZ = 0.78, muzzleY = 0.1) => {
    if (hasScope) {
      if (isMonoSight) {
        // Compact armored mono-sight reflex block
        const housing = new THREE.Mesh(getBevelBox(0.052, 0.048, 0.095, 0.006), gunMetal);
        housing.position.set(0, y + 0.024, z);
        const lens = new THREE.Mesh(
          getBevelBox(0.038, 0.03, 0.014, 0.002),
          new THREE.MeshStandardMaterial({
            color: 0x22d3ee,
            emissive: 0x0891b2,
            emissiveIntensity: 2.0,
          })
        );
        lens.position.set(0, y + 0.026, z + 0.048);
        g.add(housing, lens);
      } else {
        const rail = new THREE.Mesh(getBevelBox(0.034, 0.024, 0.16, 0.004), darkMetal);
        rail.position.set(0, y, z);
        [-0.048, 0.048].forEach((rz) => {
          const ring = new THREE.Mesh(getTorus(0.026, 0.006, 10, 22), gunMetal);
          ring.position.set(0, y + 0.032, z + rz);
          const clamp = new THREE.Mesh(getBevelBox(0.044, 0.016, 0.018, 0.002), darkMetal);
          clamp.position.set(0, y + 0.012, z + rz);
          g.add(ring, clamp);
        });
        const tube = new THREE.Mesh(getCyl(0.022, 0.026, 0.23, 24), darkMetal);
        tube.rotation.x = Math.PI / 2;
        tube.position.set(0, y + 0.032, z + 0.015);
        const bell = new THREE.Mesh(getCyl(0.031, 0.022, 0.06, 24), gunMetal);
        bell.rotation.x = Math.PI / 2;
        bell.position.set(0, y + 0.032, z + 0.13);
        const ocular = new THREE.Mesh(getCyl(0.027, 0.024, 0.045, 22), gunMetal);
        ocular.rotation.x = Math.PI / 2;
        ocular.position.set(0, y + 0.032, z - 0.11);
        const turretTop = new THREE.Mesh(getCyl(0.01, 0.01, 0.022, 16), brass);
        turretTop.position.set(0, y + 0.056, z + 0.015);
        const turretSide = new THREE.Mesh(getCyl(0.009, 0.009, 0.022, 16), brass);
        turretSide.rotation.z = Math.PI / 2;
        turretSide.position.set(0.028, y + 0.032, z + 0.015);
        const lens = new THREE.Mesh(
          getCyl(0.025, 0.025, 0.014, 24),
          new THREE.MeshStandardMaterial({
            color: isInfra ? 0xef4444 : 0x38bdf8,
            emissive: isInfra ? 0xdc2626 : 0x0284c7,
            emissiveIntensity: 1.9,
          })
        );
        lens.rotation.x = Math.PI / 2;
        lens.position.set(0, y + 0.032, z + 0.162);
        g.add(rail, tube, bell, ocular, turretTop, turretSide, lens);
      }
    }
    if (hasLasProjector) {
      // Side-mounted laser dot sight module
      const pod = new THREE.Mesh(getCyl(0.014, 0.014, 0.11, 14), darkMetal);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(0.062, muzzleY - 0.02, z + 0.14);
      const emitter = new THREE.Mesh(
        getSphere(0.011, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 2.4 })
      );
      emitter.position.set(0.062, muzzleY - 0.02, z + 0.2);
      g.add(pod, emitter);
    }
    if (hasGunshroud) {
      // Baffled matte-black cylindrical suppressor attached to muzzle
      const suppressor = new THREE.Mesh(getCyl(0.029, 0.029, 0.2, 18), darkMetal);
      suppressor.rotation.x = Math.PI / 2;
      suppressor.position.set(0, muzzleY, muzzleZ + 0.08);
      const baffleRing = new THREE.Mesh(getTorus(0.031, 0.005, 8, 16), gunMetal);
      baffleRing.position.set(0, muzzleY, muzzleZ + 0.14);
      g.add(suppressor, baffleRing);
    }
    if (hasSuspensorWeb) {
      // Underslung glowing anti-grav stabilizer halo
      const gravRing = new THREE.Mesh(
        getTorus(0.048, 0.009, 8, 20),
        new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x0891b2, emissiveIntensity: 1.9 })
      );
      gravRing.rotation.x = Math.PI / 2;
      gravRing.position.set(0, muzzleY - 0.09, z + 0.18);
      g.add(gravRing);
    }
  };

  // --- SCULPTED WEAPONS (the generated versions below only run if the sculpts did not load) ---
  const sculpted = weapon && buildBakedWeapon(weapon, accentHex, cleanMetal);
  if (sculpted) {
    g.add(sculpted);
    root.userData.sculpted = true;
    if (weapon.category !== 'Melee' && weapon.category !== 'Grenade') {
      sculpted.geometry.computeBoundingBox();
      const top = sculpted.geometry.boundingBox!.max;
      const heavy = weapon.category === 'Heavy';
      // Fittings are placed in unscaled gun space, then thickened exactly like the sculpt they sit on
      // (GUN and HEAVY in tools/sculpt/weapons.ts)
      const before = g.children.length;
      addAttachmentScope(heavy ? 0.155 : 0.116, heavy ? 0.02 : 0.06, top.z - 0.02, heavy ? 0.11 : 0.08);
      if (hasRadRounds || hasHotshot || hasInferno || hasExecutioner) {
        const mag = new THREE.Mesh(getBevelBox(0.034, 0.05, 0.05, 0.006), magMat);
        mag.position.set(0, 0.02, 0.1);
        g.add(mag);
      }
      if (g.children.length > before) {
        const fittings = new THREE.Group();
        fittings.add(...g.children.slice(before));
        const [axis, sx, sy] = heavy ? [0.085, 1.85, 1.75] : [0.062, 2, 1.85];
        fittings.scale.set(sx, sy, 1);
        fittings.position.y = axis * (1 - sy);
        g.add(fittings);
      }
    }
    return root;
  }

  // --- 0. GRENADES, FLARES & MELTA BOMBS ---
  if (weapon?.category === 'Grenade') {
    const isMeltaBomb = id === 'melta_bomb';
    const isGasOrSmoke =
      id === 'smoke_grenade' ||
      id === 'choke_gas_grenade' ||
      id === 'scare_gas_grenade' ||
      id === 'photon_flash_grenade';
    const isIncendiary = id === 'incendiary_charge';
    const isKrak = id === 'krak_grenade';

    if (isMeltaBomb) {
      const base = new THREE.Mesh(getCyl(0.092, 0.1, 0.12, 22), gunMetal);
      base.position.set(0, 0.04, 0.04);
      const dome = new THREE.Mesh(getSphere(0.088, 16, 12), brass);
      dome.scale.set(1, 0.65, 1);
      dome.position.set(0, 0.1, 0.04);
      const handle = new THREE.Mesh(getTorus(0.055, 0.011, 8, 16, Math.PI), darkMetal);
      handle.position.set(0, 0.14, 0.04);
      const core = new THREE.Mesh(getCyl(0.032, 0.032, 0.025, 14), glow);
      core.position.set(0, 0.155, 0.04);
      g.add(base, dome, handle, core);
    } else if (isGasOrSmoke || isIncendiary) {
      const canisterMat = isIncendiary
        ? crimsonHousing
        : id === 'photon_flash_grenade'
        ? brightSteel
        : darkMetal;
      const body = new THREE.Mesh(getCyl(0.048, 0.048, 0.19, 18), canisterMat);
      body.position.set(0, 0.05, 0.03);
      const band = new THREE.Mesh(getCyl(0.052, 0.052, 0.038, 18), glow);
      band.position.set(0, 0.06, 0.03);
      const cap = new THREE.Mesh(getCyl(0.03, 0.042, 0.04, 14), brass);
      cap.position.set(0, 0.16, 0.03);
      const spoon = new THREE.Mesh(getBevelBox(0.018, 0.14, 0.016, 0.002), brightSteel);
      spoon.position.set(0.046, 0.1, 0.03);
      spoon.rotation.z = -0.15;
      const ring = new THREE.Mesh(getTorus(0.022, 0.005, 8, 14), brass);
      ring.position.set(-0.035, 0.16, 0.03);
      g.add(body, band, cap, spoon, ring);
    } else {
      // Frag / Krak Grenade
      const body = new THREE.Mesh(
        isKrak ? getCyl(0.046, 0.052, 0.16, 16) : getSphere(0.068, 14, 12),
        isKrak ? crimsonHousing : gunMetal
      );
      if (!isKrak) body.scale.set(0.92, 1.24, 0.92);
      body.position.set(0, 0.05, 0.03);
      const collar = new THREE.Mesh(getCyl(0.032, 0.038, 0.045, 14), brass);
      collar.position.set(0, 0.145, 0.03);
      const pinRing = new THREE.Mesh(getTorus(0.024, 0.005, 8, 14), brightSteel);
      pinRing.position.set(-0.035, 0.15, 0.03);
      const lever = new THREE.Mesh(getBevelBox(0.016, 0.12, 0.014, 0.002), darkMetal);
      lever.position.set(0.052, 0.09, 0.03);
      lever.rotation.z = -0.22;
      g.add(body, collar, pinRing, lever);
    }
    root.scale.setScalar(0.95);
    return root;
  }

  // --- 1. SPYRER INTEGRATED WEAPONRY ---
  if (id === 'orrus_power_fists' || id === 'orrus_bolt_launchers') {
    const cuff = new THREE.Mesh(getCyl(0.095, 0.11, 0.24, 32), darkMetal);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, 0.01, -0.02);
    const cuffTrim = new THREE.Mesh(getTorus(0.104, 0.014, 12, 30), brass);
    cuffTrim.position.set(0, 0.01, -0.11);
    const fist = new THREE.Mesh(getBevelBox(0.22, 0.21, 0.29, 0.022), gunMetal);
    fist.position.set(0, 0.01, 0.15);
    fist.castShadow = true;
    const knuckleBar = new THREE.Mesh(getBevelBox(0.235, 0.068, 0.072, 0.012), glow);
    knuckleBar.position.set(0, 0.01, 0.3);
    [-0.112, 0.112].forEach((px) => {
      const piston = new THREE.Mesh(getCyl(0.02, 0.02, 0.24, 18), brass);
      piston.rotation.x = Math.PI / 2;
      piston.position.set(px, 0.065, 0.1);
      const collar = new THREE.Mesh(getTorus(0.024, 0.006, 10, 18), darkMetal);
      collar.position.set(px, 0.065, 0.18);
      const lowerRod = new THREE.Mesh(getCyl(0.013, 0.013, 0.22, 14), brightSteel);
      lowerRod.rotation.x = Math.PI / 2;
      lowerRod.position.set(px * 0.94, -0.05, 0.1);
      g.add(piston, collar, lowerRod);
    });
    // Articulated segmented armor finger knuckles
    for (let k = -1.5; k <= 1.5; k += 1) {
      const knuckle = new THREE.Mesh(getBevelBox(0.044, 0.058, 0.055, 0.008), brightSteel);
      knuckle.position.set(k * 0.052, 0.01, 0.305);
      g.add(knuckle);
    }
    [-0.052, 0.052].forEach((bx) => {
      const shroud = new THREE.Mesh(getBevelBox(0.056, 0.066, 0.22, 0.008), darkMetal);
      shroud.position.set(bx, 0.132, 0.16);
      const barrel = new THREE.Mesh(getCyl(0.022, 0.024, 0.24, 22), brightSteel);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(bx, 0.132, 0.25);
      const muzzle = new THREE.Mesh(getTorus(0.023, 0.006, 10, 20), brass);
      muzzle.position.set(bx, 0.132, 0.368);
      g.add(shroud, barrel, muzzle);
    });
    g.add(cuff, cuffTrim, fist, knuckleBar);
    root.scale.setScalar(0.94);
    return root;
  }

  if (id === 'orrus_power_talons') {
    const housing = new THREE.Mesh(getBevelBox(0.19, 0.17, 0.26, 0.02), gunMetal);
    housing.position.set(0, 0.01, 0.12);
    housing.castShadow = true;
    const wristCollar = new THREE.Mesh(getTorus(0.098, 0.014, 12, 26), brass);
    wristCollar.position.set(0, 0.01, -0.02);
    const powerNode = new THREE.Mesh(getCyl(0.045, 0.045, 0.13, 24), glow);
    powerNode.rotation.z = Math.PI / 2;
    powerNode.position.set(0, 0.055, 0.08);
    [-0.095, 0.095].forEach((px) => {
      const actuator = new THREE.Mesh(getCyl(0.015, 0.015, 0.2, 16), brass);
      actuator.rotation.x = Math.PI / 2;
      actuator.position.set(px, 0.04, 0.12);
      g.add(actuator);
    });
    g.add(housing, wristCollar, powerNode);
    [-0.072, -0.024, 0.024, 0.072].forEach((cx, i) => {
      const len = 0.38 + (i === 1 || i === 2 ? 0.06 : 0);
      const talon = new THREE.Mesh(getBevelBox(0.018, 0.042, len, 0.005), brightSteel);
      talon.position.set(cx, 0.01, 0.24 + len * 0.44);
      const socket = new THREE.Mesh(getBevelBox(0.03, 0.055, 0.065, 0.005), darkMetal);
      socket.position.set(cx, 0.01, 0.25);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.08, 12), brightSteel);
      tip.scale.set(0.45, 1, 1);
      tip.rotation.x = Math.PI / 2;
      tip.position.set(cx, 0.01, 0.24 + len * 0.92);
      const edge = new THREE.Mesh(getBevelBox(0.01, 0.015, len * 0.92, 0.002), glow);
      edge.position.set(cx, -0.015, 0.25 + len * 0.44);
      g.add(talon, socket, tip, edge);
    });
    root.scale.setScalar(0.92);
    return root;
  }

  if (
    id === 'jakara_monomolecular_sword' ||
    id === 'jakara_monomolecular_blade' ||
    id === 'jakara_naga_blade'
  ) {
    const isNaga = id === 'jakara_naga_blade';
    const grip = new THREE.Mesh(getCyl(0.02, 0.024, 0.18, 22), darkMetal);
    const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.028, 18, 16), brass);
    pommel.position.set(0, -0.095, 0);
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.014, 14, 30, Math.PI), brass);
    guard.position.set(0, 0.085, 0.025);
    guard.rotation.y = Math.PI / 2;
    const bladeLen = isNaga ? 0.78 : 0.72;
    const blade = new THREE.Mesh(
      getBevelBox(0.018, bladeLen, isNaga ? 0.072 : 0.058, 0.005),
      brightSteel
    );
    blade.position.set(0, 0.095 + bladeLen * 0.48, 0.035);
    blade.castShadow = true;
    const fuller = new THREE.Mesh(getBevelBox(0.022, bladeLen * 0.75, 0.016, 0.003), gunMetal);
    fuller.position.set(0, 0.11 + bladeLen * 0.42, 0.028);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.11, 12), brightSteel);
    tip.scale.set(0.35, 1, 1.0);
    tip.position.set(0, 0.095 + bladeLen + 0.045, 0.035);
    const edge = new THREE.Mesh(getBevelBox(0.012, bladeLen * 0.94, 0.018, 0.002), glow);
    edge.position.set(0, 0.105 + bladeLen * 0.48, 0.066);
    g.add(grip, pommel, guard, blade, fuller, tip, edge);
    if (isNaga) {
      for (let i = 0; i < 5; i++) {
        const wave = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 2), glow);
        wave.position.set(0, 0.2 + i * 0.12, 0.056);
        g.add(wave);
      }
    }
    root.scale.setScalar(0.88);
    return root;
  }

  if (id === 'yeld_laser_gauntlets' || id === 'yeld_missile_gauntlets') {
    const isMissile = id === 'yeld_missile_gauntlets';
    const gauntlet = new THREE.Mesh(getBevelBox(0.135, 0.115, 0.3, 0.016), gunMetal);
    gauntlet.position.set(0, 0.02, 0.08);
    gauntlet.castShadow = true;
    const trim = new THREE.Mesh(getBevelBox(0.145, 0.026, 0.24, 0.006), brass);
    trim.position.set(0, 0.082, 0.06);
    g.add(gauntlet, trim);
    if (isMissile) {
      [-0.038, 0, 0.038].forEach((mx) => {
        const pod = new THREE.Mesh(getCyl(0.02, 0.022, 0.24, 22), darkMetal);
        pod.rotation.x = Math.PI / 2;
        pod.position.set(mx, 0.095, 0.18);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.06, 18), glow);
        tip.rotation.x = Math.PI / 2;
        tip.position.set(mx, 0.095, 0.33);
        g.add(pod, tip);
      });
    } else {
      [-0.034, 0, 0.034].forEach((lx) => {
        const emitter = new THREE.Mesh(getCyl(0.013, 0.016, 0.28, 20), brightSteel);
        emitter.rotation.x = Math.PI / 2;
        emitter.position.set(lx, 0.045, 0.26);
        const lens = new THREE.Mesh(new THREE.SphereGeometry(0.016, 16, 14), glow);
        lens.position.set(lx, 0.045, 0.4);
        g.add(emitter, lens);
      });
    }
    root.scale.setScalar(0.88);
    return root;
  }

  if (id === 'malcadon_web_spinner' || id === 'malcadon_toxin_spines') {
    const isWeb = id === 'malcadon_web_spinner';
    const bracer = new THREE.Mesh(getBevelBox(0.125, 0.115, 0.28, 0.016), darkMetal);
    bracer.position.set(0, 0.02, 0.08);
    g.add(bracer);
    if (isWeb) {
      const tank = new THREE.Mesh(new THREE.SphereGeometry(0.054, 26, 20), glow);
      tank.scale.set(0.85, 0.85, 1.5);
      tank.position.set(0, 0.095, 0.1);
      const cage = new THREE.Mesh(getTorus(0.052, 0.008, 10, 26), brass);
      cage.position.set(0, 0.095, 0.1);
      const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.15, 24), brightSteel);
      nozzle.rotation.x = -Math.PI / 2;
      nozzle.position.set(0, 0.03, 0.26);
      g.add(tank, cage, nozzle);
    } else {
      [-0.042, 0.042].forEach((sx) => {
        const spine = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.4, 18), brightSteel);
        spine.rotation.x = Math.PI / 2;
        spine.position.set(sx, 0.02, 0.34);
        const venom = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.15, 16), glow);
        venom.rotation.x = Math.PI / 2;
        venom.position.set(sx, 0.02, 0.5);
        g.add(spine, venom);
      });
    }
    root.scale.setScalar(0.88);
    return root;
  }

  // --- 2. SPECIAL ASSAULT WEAPONS (Flamer, Melta, Grav, Grenade Launcher, Concussion Carbine) ---
  // Separated from giant Heavy weapons so they feel muscular and distinct without dwarfing rifles!
  if (
    id === 'flamer' ||
    id === 'meltagun' ||
    id === 'grav_gun' ||
    id === 'graviton_gun' ||
    id === 'grenade_launcher' ||
    id === 'concussion_carbine'
  ) {
    const isFlamer = id === 'flamer';
    const isMelta = id === 'meltagun';
    const isLauncher = id === 'grenade_launcher' || id === 'concussion_carbine';

    const grip = new THREE.Mesh(getBevelBox(0.048, 0.135, 0.064, 0.008), darkMetal);
    grip.position.set(0, -0.015, 0);
    grip.rotation.x = -0.24;
    addTriggerGuard(0.018, 0.052);
    addGripFurniture(-0.015, 0, false);

    const stock = new THREE.Mesh(getBevelBox(0.056, 0.105, 0.2, 0.01), darkMetal);
    stock.position.set(0, 0.05, -0.11);
    const buttPad = new THREE.Mesh(getBevelBox(0.062, 0.112, 0.022, 0.005), leatherWrap);
    buttPad.position.set(0, 0.05, -0.215);
    addSlingSwivel(-0.008, -0.17);

    const chassis = new THREE.Mesh(
      getBevelBox(0.135, 0.165, 0.44, 0.014),
      isFlamer ? crimsonHousing : gunMetal
    );
    chassis.position.set(0, 0.095, 0.18);
    chassis.castShadow = true;
    addReceiverRivets(0.068, 0.045, 0.15, [0.04, 0.18, 0.32]);
    addChargingHandle(0.072, 0.125, 0.12);

    const topPlate = new THREE.Mesh(getBevelBox(0.115, 0.042, 0.38, 0.008), darkMetal);
    topPlate.position.set(0, 0.185, 0.19);
    addTopRail(0.21, 0.18, 0.28);

    g.add(grip, stock, buttPad, chassis, topPlate);

    if (isFlamer) {
      // Twin pressurized promethium canisters + braided fuel feed hose + pressure gauge + nozzle + igniter guard!
      [-0.062, 0.062].forEach((fx) => {
        const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.22, 16, 24), crimsonHousing);
        tank.rotation.x = Math.PI / 2;
        tank.position.set(fx, 0.0, 0.28);
        [-0.055, 0.055].forEach((tz) => {
          const strap = new THREE.Mesh(getTorus(0.047, 0.008, 10, 22), brass);
          strap.position.set(fx, 0.0, 0.28 + tz);
          g.add(strap);
        });
        const valve = new THREE.Mesh(getCyl(0.018, 0.022, 0.04, 16), brass);
        valve.rotation.x = Math.PI / 2;
        valve.position.set(fx, 0.0, 0.42);
        g.add(tank, valve);
      });
      const fuelHoseCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.062, 0.0, 0.43),
        new THREE.Vector3(0.088, 0.055, 0.48),
        new THREE.Vector3(0.042, 0.105, 0.52),
      ]);
      const fuelHose = new THREE.Mesh(new THREE.TubeGeometry(fuelHoseCurve, 18, 0.011, 10, false), darkMetal);
      addPressureGauge(-0.072, 0.11, 0.26, -1);

      const projector = new THREE.Mesh(getCyl(0.038, 0.046, 0.4, 24), brass);
      projector.rotation.x = Math.PI / 2;
      projector.position.set(0, 0.105, 0.56);
      const shroud = new THREE.Mesh(getCyl(0.05, 0.05, 0.24, 24), darkMetal);
      shroud.rotation.x = Math.PI / 2;
      shroud.position.set(0, 0.105, 0.48);
      for (let r = 0; r < 4; r++) {
        const ventRing = new THREE.Mesh(getTorus(0.053, 0.006, 8, 22), gunMetal);
        ventRing.position.set(0, 0.105, 0.4 + r * 0.055);
        g.add(ventRing);
      }
      const igniterArm = new THREE.Mesh(getBevelBox(0.016, 0.055, 0.14, 0.003), darkMetal);
      igniterArm.position.set(0, 0.068, 0.71);
      const pilot = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.1, 16), glow);
      pilot.rotation.x = Math.PI / 2;
      pilot.position.set(0, 0.065, 0.79);
      g.add(fuelHose, projector, shroud, igniterArm, pilot);
    } else if (isMelta) {
      // Melta thermal heat-sink barrel + side fuel canister + twin cooling rails + pressure gauge + glowing emitter!
      const sideBottle = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.18, 14, 22), brass);
      sideBottle.rotation.x = Math.PI / 2;
      sideBottle.position.set(-0.088, 0.08, 0.22);
      const bottleClamp = new THREE.Mesh(getTorus(0.046, 0.008, 8, 20), darkMetal);
      bottleClamp.position.set(-0.088, 0.08, 0.22);
      addPressureGauge(0.072, 0.11, 0.24, 1);

      const barrel = new THREE.Mesh(getCyl(0.046, 0.054, 0.4, 26), gunMetal);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.1, 0.54);
      [-0.054, 0.054].forEach((rx) => {
        const rail = new THREE.Mesh(getBevelBox(0.014, 0.026, 0.34, 0.003), darkMetal);
        rail.position.set(rx, 0.1, 0.56);
        g.add(rail);
      });
      for (let r = 0; r < 6; r++) {
        const fin = new THREE.Mesh(getTorus(0.056, 0.009, 10, 24), brass);
        fin.position.set(0, 0.1, 0.4 + r * 0.055);
        g.add(fin);
      }
      const nozzle = new THREE.Mesh(getCyl(0.054, 0.042, 0.11, 24), glow);
      nozzle.rotation.x = Math.PI / 2;
      nozzle.position.set(0, 0.1, 0.76);
      const muzzleGuard = new THREE.Mesh(getTorus(0.058, 0.008, 10, 24), darkMetal);
      muzzleGuard.position.set(0, 0.1, 0.78);
      g.add(sideBottle, bottleClamp, barrel, nozzle, muzzleGuard);
    } else if (isLauncher) {
      // Revolving 6-chamber drum + breach hinge + wide ribbed launch tube + folding leaf sight!
      const drum = new THREE.Mesh(getCyl(0.112, 0.112, 0.18, 28), brass);
      drum.rotation.x = Math.PI / 2;
      drum.position.set(0, 0.09, 0.22);
      const drumAxis = new THREE.Mesh(getCyl(0.026, 0.026, 0.22, 18), darkMetal);
      drumAxis.rotation.x = Math.PI / 2;
      drumAxis.position.set(0, 0.09, 0.22);
      for (let ch = 0; ch < 6; ch++) {
        const ang = (ch / 6) * Math.PI * 2;
        const tube = new THREE.Mesh(getCyl(0.028, 0.028, 0.19, 16), darkMetal);
        tube.rotation.x = Math.PI / 2;
        tube.position.set(Math.cos(ang) * 0.068, 0.09 + Math.sin(ang) * 0.068, 0.22);
        const warhead = new THREE.Mesh(getSphere(0.02, 10, 10), crimsonHousing);
        warhead.position.set(Math.cos(ang) * 0.068, 0.09 + Math.sin(ang) * 0.068, 0.315);
        g.add(tube, warhead);
      }
      const bore = new THREE.Mesh(getCyl(0.058, 0.062, 0.36, 26), darkMetal);
      bore.rotation.x = Math.PI / 2;
      bore.position.set(0, 0.115, 0.52);
      const foreHandguard = new THREE.Mesh(getBevelBox(0.092, 0.065, 0.18, 0.01), leatherWrap);
      foreHandguard.position.set(0, 0.05, 0.5);
      const leafSight = new THREE.Mesh(getBevelBox(0.044, 0.062, 0.014, 0.002), brass);
      leafSight.position.set(0, 0.195, 0.56);
      const muzzleRing = new THREE.Mesh(getTorus(0.06, 0.012, 12, 24), gunMetal);
      muzzleRing.position.set(0, 0.115, 0.7);
      g.add(drum, drumAxis, bore, foreHandguard, leafSight, muzzleRing);
    } else {
      // Grav-gun: magnetic accelerator rings + capacitor side fins + gravitic emitter dish
      const barrel = new THREE.Mesh(getCyl(0.048, 0.054, 0.42, 26), gunMetal);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.1, 0.52);
      [-0.072, 0.072].forEach((gx) => {
        const capFin = new THREE.Mesh(getBevelBox(0.02, 0.078, 0.28, 0.005), darkMetal);
        capFin.position.set(gx, 0.1, 0.46);
        g.add(capFin);
      });
      for (let c = 0; c < 5; c++) {
        const coil = new THREE.Mesh(getTorus(0.06, 0.013, 12, 24), glow);
        coil.position.set(0, 0.1, 0.36 + c * 0.072);
        g.add(coil);
      }
      const dish = new THREE.Mesh(new THREE.ConeGeometry(0.078, 0.12, 24), brass);
      dish.rotation.x = -Math.PI / 2;
      dish.position.set(0, 0.1, 0.76);
      const emitterCore = new THREE.Mesh(getSphere(0.032, 14, 12), glow);
      emitterCore.position.set(0, 0.1, 0.78);
      g.add(barrel, dish, emitterCore);
    }

    addAttachmentScope(0.22, 0.16);
    root.scale.setScalar(0.88);
    return root;
  }

  // --- 3. TRUE HEAVY WEAPONS (Missile Launcher, Lascannon, Autocannon, Multi-Melta, Harpoon, Heavy Crossbow, etc.) ---
  if (
    id === 'missile_launcher' ||
    id === 'heavy_crossbow' ||
    id === 'harpoon_launcher' ||
    id === 'power_fist'
  ) {
    if (id === 'power_fist') {
      // Oversized articulated Imperial Power Fist gauntlet with glowing disruption knuckles & power cable!
      const cuff = new THREE.Mesh(getCyl(0.095, 0.105, 0.24, 22), darkMetal);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.set(0, 0.01, -0.02);
      const gauntlet = new THREE.Mesh(getBevelBox(0.22, 0.21, 0.29, 0.022), crimsonHousing);
      gauntlet.position.set(0, 0.01, 0.15);
      gauntlet.castShadow = true;
      const knucklePlate = new THREE.Mesh(getBevelBox(0.23, 0.08, 0.075, 0.012), glow);
      knucklePlate.position.set(0, 0.01, 0.3);
      for (let f = -1.5; f <= 1.5; f += 1) {
        const finger = new THREE.Mesh(getBevelBox(0.044, 0.09, 0.075, 0.008), brightSteel);
        finger.position.set(f * 0.052, -0.05, 0.27);
        g.add(finger);
      }
      const thumb = new THREE.Mesh(getBevelBox(0.055, 0.085, 0.11, 0.008), brightSteel);
      thumb.position.set(-0.125, 0.02, 0.19);
      thumb.rotation.y = -0.45;
      const conduit = new THREE.Mesh(getTorus(0.08, 0.014, 8, 18, Math.PI), brass);
      conduit.position.set(0, 0.12, 0.06);
      g.add(cuff, gauntlet, knucklePlate, thumb, conduit);
      root.scale.setScalar(0.92);
      return root;
    }

    if (id === 'missile_launcher') {
      // Over-shoulder cylindrical launch tube + flared rear exhaust bell + crimson warhead tip + side targeter!
      const grip = new THREE.Mesh(getBevelBox(0.048, 0.135, 0.064, 0.008), darkMetal);
      grip.position.set(0, -0.02, 0);
      grip.rotation.x = -0.22;
      const tube = new THREE.Mesh(getCyl(0.092, 0.092, 1.02, 24), gunMetal);
      tube.rotation.x = Math.PI / 2;
      tube.position.set(0, 0.15, 0.2);
      tube.castShadow = true;
      const frontCollar = new THREE.Mesh(getTorus(0.096, 0.016, 10, 24), brass);
      frontCollar.position.set(0, 0.15, 0.7);
      const exhaustBell = new THREE.Mesh(getCyl(0.118, 0.086, 0.16, 22), darkMetal);
      exhaustBell.rotation.x = Math.PI / 2;
      exhaustBell.position.set(0, 0.15, -0.36);
      const warhead = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.18, 16), crimsonHousing);
      warhead.rotation.x = Math.PI / 2;
      warhead.position.set(0, 0.15, 0.77);
      const rangePod = new THREE.Mesh(getBevelBox(0.072, 0.088, 0.22, 0.008), darkMetal);
      rangePod.position.set(0.12, 0.18, 0.26);
      const lens = new THREE.Mesh(getCyl(0.028, 0.028, 0.02, 16), glow);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(0.12, 0.18, 0.375);
      const drumMag = new THREE.Mesh(getCyl(0.085, 0.085, 0.14, 18), magMat);
      drumMag.rotation.z = Math.PI / 2;
      drumMag.position.set(-0.09, 0.06, 0.15);
      g.add(grip, tube, frontCollar, exhaustBell, warhead, rangePod, lens, drumMag);
      addAttachmentScope(0.26, 0.18, 0.78, 0.15);
      root.scale.setScalar(0.94);
      return root;
    }

    if (id === 'heavy_crossbow') {
      // Cawdor Heavy Crossbow: wide horizontal bow prod arms, tensioned wire & loaded explosive quarrel!
      const grip = new THREE.Mesh(getBevelBox(0.046, 0.13, 0.062, 0.008), woodStock);
      grip.position.set(0, -0.02, 0);
      const stock = new THREE.Mesh(getBevelBox(0.078, 0.095, 0.76, 0.01), woodStock);
      stock.position.set(0, 0.09, 0.22);
      const prodCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.46, 0.1, 0.44),
        new THREE.Vector3(-0.24, 0.1, 0.62),
        new THREE.Vector3(0, 0.1, 0.66),
        new THREE.Vector3(0.24, 0.1, 0.62),
        new THREE.Vector3(0.46, 0.1, 0.44),
      ]);
      const prod = new THREE.Mesh(new THREE.TubeGeometry(prodCurve, 24, 0.024, 10, false), darkMetal);
      const stringCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.46, 0.1, 0.44),
        new THREE.Vector3(0, 0.1, 0.24),
        new THREE.Vector3(0.46, 0.1, 0.44),
      ]);
      const bowString = new THREE.Mesh(new THREE.TubeGeometry(stringCurve, 12, 0.007, 6, false), brightSteel);
      const boltShaft = new THREE.Mesh(getCyl(0.014, 0.014, 0.56, 12), brightSteel);
      boltShaft.rotation.x = Math.PI / 2;
      boltShaft.position.set(0, 0.145, 0.52);
      const fragTip = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.12, 10), crimsonHousing);
      fragTip.rotation.x = Math.PI / 2;
      fragTip.position.set(0, 0.145, 0.84);
      g.add(grip, stock, prod, bowString, boltShaft, fragTip);
      addAttachmentScope(0.18, 0.16, 0.8, 0.145);
      root.scale.setScalar(0.92);
      return root;
    }

    // Orlock Harpoon Launcher: slotted twin-rail frame, coiled winch drum & protruding barbed harpoon!
    const grip = new THREE.Mesh(getBevelBox(0.048, 0.135, 0.064, 0.008), darkMetal);
    grip.position.set(0, -0.02, 0);
    const frame = new THREE.Mesh(getBevelBox(0.12, 0.14, 0.52, 0.012), gunMetal);
    frame.position.set(0, 0.1, 0.2);
    const winch = new THREE.Mesh(getCyl(0.072, 0.072, 0.14, 20), brass);
    winch.rotation.z = Math.PI / 2;
    winch.position.set(0, 0.01, 0.34);
    const spearShaft = new THREE.Mesh(getCyl(0.018, 0.018, 0.84, 14), brightSteel);
    spearShaft.rotation.x = Math.PI / 2;
    spearShaft.position.set(0, 0.13, 0.58);
    const spearHead = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.22, 6), brightSteel);
    spearHead.rotation.x = Math.PI / 2;
    spearHead.position.set(0, 0.13, 1.04);
    [-1, 1].forEach((s) => {
      const barb = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.12, 6), brass);
      barb.position.set(s * 0.045, 0.13, 0.91);
      barb.rotation.z = s * 0.65;
      barb.rotation.x = -Math.PI * 0.65;
      g.add(barb);
    });
    g.add(grip, frame, winch, spearShaft, spearHead);
    addAttachmentScope(0.2, 0.18, 0.96, 0.13);
    root.scale.setScalar(0.92);
    return root;
  }

  if (
    weapon?.category === 'Heavy' ||
    id === 'heavy_stubber' ||
    id === 'ironhead_heavy_stubber' ||
    id === 'heavy_bolter' ||
    id === 'autocannon' ||
    id === 'lascannon' ||
    id === 'multi_melta' ||
    id === 'heavy_flamer' ||
    id === 'storm_welder' ||
    id === 'heavy_concussion_ram' ||
    id === 'mining_laser' ||
    id === 'seismic_cannon' ||
    id === 'plasma_cannon' ||
    id === 'rad_cannon' ||
    id === 'rivet_cannon' ||
    id === 'stub_cannon'
  ) {
    const isHeavyBolter = id === 'heavy_bolter';
    const isStubber = id === 'heavy_stubber' || id === 'ironhead_heavy_stubber' || id === 'stub_cannon';
    const isPlasmaCannon = id === 'plasma_cannon' || id === 'rad_cannon' || id === 'storm_welder';
    const isMining = id === 'mining_laser' || id === 'seismic_cannon';
    const isLascannon = id === 'lascannon';
    const isAutocannon = id === 'autocannon';
    const isMultiMelta = id === 'multi_melta';
    const isHeavyFlamer = id === 'heavy_flamer';
    const isConcussionRam = id === 'heavy_concussion_ram';

    const grip = new THREE.Mesh(getBevelBox(0.052, 0.14, 0.068, 0.008), darkMetal);
    grip.position.set(0, -0.02, 0);
    grip.rotation.x = -0.22;
    addTriggerGuard(0.016, 0.052);
    addGripFurniture(-0.02, 0, false);

    // Rear heavy stabilizer brace & padded recoil shoulder butt
    const rearBrace = new THREE.Mesh(getBevelBox(0.095, 0.12, 0.16, 0.012), darkMetal);
    rearBrace.position.set(0, 0.085, -0.14);
    const recoilPad = new THREE.Mesh(getBevelBox(0.11, 0.15, 0.028, 0.006), leatherWrap);
    recoilPad.position.set(0, 0.085, -0.225);

    // Muscular armored receiver chassis
    const bodyW = isHeavyBolter || isPlasmaCannon ? 0.18 : 0.155;
    const body = new THREE.Mesh(
      getBevelBox(bodyW, 0.195, 0.54, 0.016),
      isHeavyBolter ? crimsonHousing : gunMetal
    );
    body.position.set(0, 0.095, 0.18);
    body.castShadow = true;
    addReceiverRivets(bodyW * 0.5 + 0.002, 0.035, 0.165, [-0.02, 0.12, 0.26, 0.39]);
    addChargingHandle(bodyW * 0.5 + 0.008, 0.135, 0.06);
    addPressureGauge(bodyW * 0.5 + 0.006, 0.09, 0.28, 1);

    const topCasing = new THREE.Mesh(getBevelBox(0.165, 0.068, 0.44, 0.01), darkMetal);
    topCasing.position.set(0, 0.195, 0.2);

    // Heavy top targeting auspex optic housing
    const opticPod = new THREE.Mesh(getBevelBox(0.068, 0.058, 0.13, 0.008), gunMetal);
    opticPod.position.set(0.048, 0.242, 0.24);
    const opticLens = new THREE.Mesh(getCyl(0.022, 0.022, 0.018, 18), glow);
    opticLens.rotation.x = Math.PI / 2;
    opticLens.position.set(0.048, 0.242, 0.312);

    // Side ventilation ribs along receiver
    for (let v = 0; v < 5; v++) {
      const rib = new THREE.Mesh(getBevelBox(bodyW + 0.026, 0.016, 0.022, 0.003), darkMetal);
      rib.position.set(0, 0.11, 0.04 + v * 0.07);
      g.add(rib);
    }

    // Sculpted tubular top carry handle for left support hand
    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.04, 0.22, 0.12),
      new THREE.Vector3(-0.04, 0.295, 0.17),
      new THREE.Vector3(-0.04, 0.295, 0.35),
      new THREE.Vector3(-0.04, 0.22, 0.39),
    ]);
    const carryBar = new THREE.Mesh(
      new THREE.TubeGeometry(handleCurve, 24, 0.016, 14, false),
      darkMetal
    );
    const handleGrip = new THREE.Mesh(getCyl(0.021, 0.021, 0.12, 16), leatherWrap);
    handleGrip.rotation.x = Math.PI / 2;
    handleGrip.position.set(-0.04, 0.295, 0.26);

    // Side ammo box / drum + feed chute collar
    const ammoDrum = new THREE.Mesh(
      isHeavyBolter
        ? getBevelBox(0.14, 0.175, 0.19, 0.014)
        : getCyl(0.096, 0.096, 0.16, 28),
      magMat
    );
    if (!isHeavyBolter) ammoDrum.rotation.z = Math.PI / 2;
    ammoDrum.position.set(-0.1, 0.03, 0.22);
    const feedChute = new THREE.Mesh(getBevelBox(0.055, 0.075, 0.11, 0.006), brass);
    feedChute.position.set(-0.095, 0.095, 0.2);

    // Power / ammo feed conduit hose
    const cableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.045, 0.04, -0.06),
      new THREE.Vector3(0.11, -0.08, 0.15),
      new THREE.Vector3(0.055, 0.02, 0.36),
    ]);
    const cable = new THREE.Mesh(
      new THREE.TubeGeometry(cableCurve, 24, 0.018, 14, false),
      darkMetal
    );

    g.add(grip, rearBrace, recoilPad, body, topCasing, opticPod, opticLens, carryBar, handleGrip, ammoDrum, feedChute, cable);

    if (isStubber) {
      const jacket = new THREE.Mesh(getCyl(0.048, 0.052, 0.38, 28), darkMetal);
      jacket.rotation.x = Math.PI / 2;
      jacket.position.set(0, 0.11, 0.61);
      const innerBarrel = new THREE.Mesh(getCyl(0.023, 0.025, 0.5, 24), brightSteel);
      innerBarrel.rotation.x = Math.PI / 2;
      innerBarrel.position.set(0, 0.11, 0.68);
      const frontSight = new THREE.Mesh(getBevelBox(0.022, 0.048, 0.024, 0.003), brass);
      frontSight.position.set(0, 0.162, 0.85);
      const flashHider = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.075, 20), brass);
      flashHider.rotation.x = -Math.PI / 2;
      flashHider.position.set(0, 0.11, 0.94);
      for (let r = 0; r < 6; r++) {
        const ring = new THREE.Mesh(getTorus(0.052, 0.008, 12, 24), gunMetal);
        ring.position.set(0, 0.11, 0.46 + r * 0.064);
        g.add(ring);
      }
      for (let b = 0; b < 6; b++) {
        const shell = new THREE.Mesh(getCyl(0.012, 0.012, 0.052, 12), brass);
        shell.rotation.z = Math.PI / 2;
        shell.position.set(-0.095, -0.04 - b * 0.019, 0.14 + b * 0.024);
        g.add(shell);
      }
      const bipodCollar = new THREE.Mesh(getTorus(0.055, 0.01, 10, 22), brass);
      bipodCollar.position.set(0, 0.11, 0.72);
      g.add(bipodCollar);
      [-0.058, 0.058].forEach((bx) => {
        const leg = new THREE.Mesh(getCyl(0.012, 0.011, 0.28, 14), darkMetal);
        leg.rotation.x = Math.PI * 0.42;
        leg.position.set(bx, 0.01, 0.6);
        const foot = new THREE.Mesh(getBevelBox(0.028, 0.018, 0.034, 0.003), gunMetal);
        foot.position.set(bx, -0.025, 0.48);
        g.add(leg, foot);
      });
      g.add(jacket, innerBarrel, frontSight, flashHider);
    } else if (isHeavyBolter) {
      const muzzleBox = new THREE.Mesh(getBevelBox(0.125, 0.135, 0.28, 0.012), gunMetal);
      muzzleBox.position.set(0, 0.11, 0.56);
      const barrel = new THREE.Mesh(getCyl(0.044, 0.048, 0.24, 26), brightSteel);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.11, 0.75);
      const brake = new THREE.Mesh(getCyl(0.062, 0.056, 0.1, 24), brass);
      brake.rotation.x = Math.PI / 2;
      brake.position.set(0, 0.11, 0.89);
      const brakeRing = new THREE.Mesh(getTorus(0.06, 0.008, 10, 22), darkMetal);
      brakeRing.position.set(0, 0.11, 0.93);
      for (let b = 0; b < 6; b++) {
        const shell = new THREE.Mesh(getCyl(0.014, 0.014, 0.058, 12), brass);
        shell.rotation.z = Math.PI / 2;
        shell.position.set(-0.11, -0.05 - b * 0.02, 0.14 + b * 0.026);
        g.add(shell);
      }
      g.add(muzzleBox, barrel, brake, brakeRing);
    } else if (isPlasmaCannon || isMining) {
      const shroud = new THREE.Mesh(getCyl(0.068, 0.076, 0.44, 28), gunMetal);
      shroud.rotation.x = Math.PI / 2;
      shroud.position.set(0, 0.11, 0.62);
      [-0.082, 0.082].forEach((sx) => {
        const rail = new THREE.Mesh(getBevelBox(0.018, 0.036, 0.44, 0.004), darkMetal);
        rail.position.set(sx, 0.11, 0.62);
        g.add(rail);
      });
      g.add(shroud);
      for (let c = 0; c < 6; c++) {
        const coil = new THREE.Mesh(getTorus(0.074, 0.018, 14, 28), glow);
        coil.position.set(0, 0.12, 0.14 + c * 0.088);
        g.add(coil);
      }
      const emitter = new THREE.Mesh(
        isMining ? new THREE.ConeGeometry(0.095, 0.14, 24) : getCyl(0.072, 0.058, 0.13, 26),
        glow
      );
      emitter.rotation.x = isMining ? -Math.PI / 2 : Math.PI / 2;
      emitter.position.set(0, 0.11, 0.88);
      g.add(emitter);
    } else if (isLascannon) {
      // Lascannon: extra-long twin-rail barrel with 5 glowing focusing rings & heat-sink shroud!
      const mainBarrel = new THREE.Mesh(getCyl(0.044, 0.052, 0.72, 24), brightSteel);
      mainBarrel.rotation.x = Math.PI / 2;
      mainBarrel.position.set(0, 0.11, 0.76);
      [-0.062, 0.062].forEach((rx) => {
        const rail = new THREE.Mesh(getBevelBox(0.016, 0.042, 0.62, 0.004), darkMetal);
        rail.position.set(rx, 0.11, 0.72);
        g.add(rail);
      });
      for (let r = 0; r < 5; r++) {
        const ring = new THREE.Mesh(getTorus(0.058, 0.01, 10, 22), r === 4 ? glow : brass);
        ring.position.set(0, 0.11, 0.5 + r * 0.13);
        g.add(ring);
      }
      const emitter = new THREE.Mesh(getCyl(0.052, 0.042, 0.12, 20), glow);
      emitter.rotation.x = Math.PI / 2;
      emitter.position.set(0, 0.11, 1.14);
      g.add(mainBarrel, emitter);
    } else if (isAutocannon) {
      // Autocannon: heavy long fluted recoil barrel + giant slotted muzzle brake + twin recoil springs!
      const jacket = new THREE.Mesh(getCyl(0.056, 0.062, 0.36, 22), darkMetal);
      jacket.rotation.x = Math.PI / 2;
      jacket.position.set(0, 0.11, 0.6);
      const barrel = new THREE.Mesh(getCyl(0.032, 0.036, 0.64, 22), brightSteel);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.11, 0.8);
      const muzzleBrake = new THREE.Mesh(getBevelBox(0.095, 0.075, 0.14, 0.008), brass);
      muzzleBrake.position.set(0, 0.11, 1.14);
      g.add(jacket, barrel, muzzleBrake);
    } else if (isMultiMelta) {
      // Multi-Melta: twin-linked thermal barrels, double copper fin rows & twin glowing nozzles!
      [-0.058, 0.058].forEach((mx) => {
        const barrel = new THREE.Mesh(getCyl(0.038, 0.044, 0.44, 20), gunMetal);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(mx, 0.11, 0.62);
        for (let f = 0; f < 5; f++) {
          const fin = new THREE.Mesh(getTorus(0.046, 0.008, 8, 18), brass);
          fin.position.set(mx, 0.11, 0.46 + f * 0.072);
          g.add(fin);
        }
        const nozzle = new THREE.Mesh(getCyl(0.044, 0.036, 0.1, 18), glow);
        nozzle.rotation.x = Math.PI / 2;
        nozzle.position.set(mx, 0.11, 0.88);
        g.add(barrel, nozzle);
      });
    } else if (isHeavyFlamer) {
      // Heavy Flamer: twin oversized promethium nozzles & twin underslung crimson tanks!
      [-0.056, 0.056].forEach((fx) => {
        const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.24, 12, 18), crimsonHousing);
        tank.rotation.x = Math.PI / 2;
        tank.position.set(fx, -0.01, 0.36);
        const nozzle = new THREE.Mesh(getCyl(0.034, 0.042, 0.44, 18), brass);
        nozzle.rotation.x = Math.PI / 2;
        nozzle.position.set(fx, 0.11, 0.64);
        const pilot = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.1, 12), glow);
        pilot.rotation.x = Math.PI / 2;
        pilot.position.set(fx, 0.06, 0.88);
        g.add(tank, nozzle, pilot);
      });
    } else if (isConcussionRam) {
      // Subjugator Heavy Concussion Ram: thick pneumatic barrel & flared shock-dish muzzle!
      const ramTube = new THREE.Mesh(getCyl(0.068, 0.074, 0.42, 22), darkMetal);
      ramTube.rotation.x = Math.PI / 2;
      ramTube.position.set(0, 0.11, 0.6);
      const shockDish = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.14, 20), glow);
      shockDish.rotation.x = -Math.PI / 2;
      shockDish.position.set(0, 0.11, 0.86);
      const ramRim = new THREE.Mesh(getTorus(0.11, 0.014, 10, 22), brightSteel);
      ramRim.position.set(0, 0.11, 0.92);
      g.add(ramTube, shockDish, ramRim);
    } else {
      const barrel = new THREE.Mesh(getCyl(0.042, 0.05, 0.46, 26), brightSteel);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.11, 0.63);
      for (let r = 0; r < 4; r++) {
        const sleeve = new THREE.Mesh(getTorus(0.052, 0.009, 10, 22), darkMetal);
        sleeve.position.set(0, 0.11, 0.48 + r * 0.095);
        g.add(sleeve);
      }
      const muzzle = new THREE.Mesh(getCyl(0.064, 0.052, 0.11, 24), brass);
      muzzle.rotation.x = Math.PI / 2;
      muzzle.position.set(0, 0.11, 0.88);
      g.add(barrel, muzzle);
    }

    addAttachmentScope(0.24, 0.18, 0.9, 0.11);
    root.scale.setScalar(0.92);
    return root;
  }

  // --- 4. TWO-HANDED POLEARMS, CHAINSWORDS, POWER WEAPONS, AXES, HAMMERS, FLAILS & STAVES ---
  if (
    id === 'chainsword' ||
    id === 'power_sword' ||
    id === 'shock_stave' ||
    id === 'force_stave' ||
    id === 'power_pick' ||
    id === 'renderizer' ||
    id === 'chain_glaive' ||
    id === 'chainglaive' ||
    id === 'chain_cleaver' ||
    id === 'heavy_chain_cleaver' ||
    id === 'chainaxe' ||
    id === 'eviscerator' ||
    id === 'power_axe' ||
    id === 'power_maul' ||
    id === 'power_hammer' ||
    id === 'arc_hammer' ||
    id === 'flail' ||
    id === 'dueling_saber' ||
    id === 'chaos_ritual_blade' ||
    id === 'blunderpole' ||
    id === 'heavy_rock_cutter' ||
    id === 'boning_sword'
  ) {
    const isPolearm =
      id === 'shock_stave' ||
      id === 'force_stave' ||
      id === 'renderizer' ||
      id === 'chain_glaive' ||
      id === 'chainglaive' ||
      id === 'heavy_chain_cleaver' ||
      id === 'blunderpole' ||
      id === 'heavy_rock_cutter';
    const isHeavyMelee =
      id === 'renderizer' ||
      id === 'power_hammer' ||
      id === 'arc_hammer' ||
      id === 'eviscerator' ||
      id === 'heavy_chain_cleaver' ||
      id === 'heavy_rock_cutter';

    const handle = new THREE.Mesh(getCyl(0.022, 0.026, isPolearm ? 1.12 : 0.24, 24), leatherWrap);
    handle.position.set(0, isPolearm ? 0.16 : 0.0, 0);
    g.add(handle);

    const wrapCount = isPolearm ? 7 : 4;
    for (let w = 0; w < wrapCount; w++) {
      const wrap = new THREE.Mesh(getTorus(0.026, 0.005, 8, 20), w % 2 === 0 ? brass : darkMetal);
      wrap.rotation.x = Math.PI / 2;
      wrap.position.set(0, (isPolearm ? -0.2 : -0.06) + w * 0.042, 0);
      g.add(wrap);
    }

    const pommel = new THREE.Mesh(getSphere(0.036, 18, 14), brass);
    pommel.position.set(0, isPolearm ? -0.4 : -0.12, 0);
    const pommelSpike = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.055, 12), steelOrBrass(brightSteel));
    pommelSpike.rotation.x = Math.PI;
    pommelSpike.position.set(0, isPolearm ? -0.45 : -0.165, 0);
    g.add(pommel, pommelSpike);

    if (
      id === 'power_pick' ||
      id === 'power_hammer' ||
      id === 'arc_hammer' ||
      id === 'power_maul' ||
      id === 'heavy_rock_cutter'
    ) {
      const headY = isPolearm ? 0.68 : 0.44;
      const collar = new THREE.Mesh(getCyl(0.044, 0.036, 0.12, 20), brass);
      collar.position.set(0, headY - 0.11, 0);
      if (id === 'power_maul') {
        const maulCore = new THREE.Mesh(getCyl(0.056, 0.046, 0.28, 18), gunMetal);
        maulCore.position.set(0, headY, 0);
        for (let f = 0; f < 4; f++) {
          const ang = (f / 4) * Math.PI * 2;
          const flange = new THREE.Mesh(getBevelBox(0.02, 0.26, 0.055, 0.004), glow);
          flange.position.set(Math.cos(ang) * 0.055, headY, Math.sin(ang) * 0.055);
          flange.rotation.y = -ang;
          g.add(flange);
        }
        g.add(collar, maulCore);
      } else {
        const isHammer = id === 'power_hammer' || id === 'arc_hammer';
        const headBlock = new THREE.Mesh(
          getBevelBox(0.145, 0.155, isHammer ? 0.28 : 0.23, 0.016),
          id === 'arc_hammer' ? darkMetal : gunMetal
        );
        headBlock.position.set(0, headY, 0.04);
        headBlock.castShadow = true;
        const backCounter = new THREE.Mesh(getBevelBox(0.11, 0.11, 0.075, 0.01), darkMetal);
        backCounter.position.set(0, headY, -0.11);
        const powerCell = new THREE.Mesh(getCyl(0.04, 0.04, 0.175, 22), glow);
        powerCell.rotation.z = Math.PI / 2;
        powerCell.position.set(0, headY, -0.055);
        const pCable = new THREE.Mesh(
          new THREE.TubeGeometry(
            new THREE.CatmullRomCurve3([
              new THREE.Vector3(0.032, headY - 0.28, -0.02),
              new THREE.Vector3(0.068, headY - 0.14, -0.05),
              new THREE.Vector3(0.042, headY, -0.055),
            ]),
            16,
            0.01,
            10,
            false
          ),
          darkMetal
        );
        const tip = new THREE.Mesh(
          isHammer ? getBevelBox(0.165, 0.165, 0.065, 0.01) : new THREE.ConeGeometry(0.054, 0.27, 20),
          glow
        );
        tip.rotation.x = Math.PI / 2;
        tip.position.set(0, headY, 0.21);
        g.add(collar, headBlock, backCounter, powerCell, pCable, tip);
      }
    } else if (id === 'power_axe' || id === 'chainaxe') {
      const headY = 0.48;
      const shaft = new THREE.Mesh(getCyl(0.024, 0.024, 0.44, 16), darkMetal);
      shaft.position.set(0, 0.28, 0);
      const blade = new THREE.Mesh(
        getBevelBox(0.026, 0.26, 0.2, 0.008),
        id === 'chainaxe' ? crimsonHousing : brightSteel
      );
      blade.position.set(0, headY, 0.11);
      const backSpike = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.14, 8), darkMetal);
      backSpike.rotation.x = -Math.PI / 2;
      backSpike.position.set(0, headY, -0.07);
      g.add(shaft, blade, backSpike);
      if (id === 'power_axe') {
        const edge = new THREE.Mesh(getBevelBox(0.016, 0.27, 0.032, 0.003), glow);
        edge.position.set(0, headY, 0.21);
        const node = new THREE.Mesh(getSphere(0.036, 12, 10), glow);
        node.position.set(0, headY, 0.03);
        g.add(edge, node);
      } else {
        for (let t = 0; t < 6; t++) {
          const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.042, 6), brightSteel);
          tooth.rotation.x = Math.PI / 2;
          tooth.position.set(0, headY - 0.1 + t * 0.04, 0.22);
          g.add(tooth);
        }
      }
    } else if (id === 'flail') {
      // Underhive Spiked Flail: iron haft + curved chain + spiked morningstar ball!
      const haft = new THREE.Mesh(getCyl(0.024, 0.026, 0.36, 14), darkMetal);
      haft.position.set(0, 0.22, 0);
      const chainCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.4, 0),
        new THREE.Vector3(0.04, 0.54, 0.12),
        new THREE.Vector3(0.02, 0.46, 0.28),
      ]);
      const chain = new THREE.Mesh(new THREE.TubeGeometry(chainCurve, 14, 0.011, 8, false), brightSteel);
      const ball = new THREE.Mesh(getSphere(0.072, 14, 12), darkMetal);
      ball.position.set(0.02, 0.44, 0.32);
      g.add(haft, chain, ball);
      for (let s = 0; s < 6; s++) {
        const ang = (s / 6) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.065, 6), brightSteel);
        spike.position.set(0.02 + Math.cos(ang) * 0.08, 0.44 + Math.sin(ang) * 0.08, 0.32);
        spike.rotation.z = ang - Math.PI / 2;
        g.add(spike);
      }
    } else if (id === 'shock_stave' || id === 'force_stave' || id === 'blunderpole') {
      const headY = 0.72;
      const cage = new THREE.Mesh(getCyl(0.062, 0.046, 0.24, 24), brass);
      cage.position.set(0, headY, 0);
      [0.02, 0.09].forEach((ry) => {
        const ring = new THREE.Mesh(getTorus(0.068, 0.01, 12, 24), id === 'force_stave' ? glow : darkMetal);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(0, headY + ry, 0);
        g.add(ring);
      });
      [-1, 1].forEach((sx) => {
        const fin = new THREE.Mesh(getBevelBox(0.016, 0.2, 0.052, 0.003), brightSteel);
        fin.position.set(sx * 0.074, headY + 0.06, 0);
        g.add(fin);
      });
      const tip = new THREE.Mesh(
        id === 'blunderpole'
          ? new THREE.ConeGeometry(0.086, 0.22, 24)
          : new THREE.OctahedronGeometry(0.09, 2),
        id === 'blunderpole' ? gunMetal : glow
      );
      tip.position.set(0, headY + 0.16, 0);
      if (id === 'blunderpole') tip.rotation.x = Math.PI;
      g.add(cage, tip);
    } else {
      const guardY = isPolearm ? 0.44 : 0.11;
      const guard = new THREE.Mesh(getBevelBox(0.145, 0.038, 0.145, 0.008), brass);
      guard.position.set(0, guardY, 0.01);
      if (!isPolearm) {
        const bow = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.01, 10, 22, Math.PI), brass);
        bow.rotation.y = Math.PI / 2;
        bow.rotation.z = Math.PI * 0.5;
        bow.position.set(0, 0.01, 0.045);
        g.add(bow);
      }
      const isChain =
        id === 'chainsword' ||
        id === 'eviscerator' ||
        id === 'chain_glaive' ||
        id === 'chainglaive' ||
        id === 'chain_cleaver' ||
        id === 'heavy_chain_cleaver' ||
        id === 'renderizer';
      const bladeW =
        id === 'renderizer' || id === 'chain_cleaver' || id === 'heavy_chain_cleaver'
          ? 0.155
          : id === 'dueling_saber'
          ? 0.052
          : 0.088;
      const bladeH = id === 'eviscerator' ? 0.92 : isPolearm ? 0.58 : 0.66;

      const blade = new THREE.Mesh(
        getBevelBox(0.026, bladeH, bladeW, 0.006),
        isChain ? crimsonHousing : id === 'chaos_ritual_blade' ? darkMetal : brightSteel
      );
      blade.position.set(0, guardY + bladeH * 0.5, 0.02);
      blade.castShadow = true;
      const spineRib = new THREE.Mesh(getBevelBox(0.032, bladeH * 0.88, 0.022, 0.004), darkMetal);
      spineRib.position.set(0, guardY + bladeH * 0.48, -bladeW * 0.36 + 0.02);
      g.add(guard, blade, spineRib);

      if (id === 'power_sword' || id === 'chaos_ritual_blade') {
        const node = new THREE.Mesh(getCyl(0.028, 0.028, 0.056, 20), glow);
        node.rotation.z = Math.PI / 2;
        node.position.set(0, guardY + 0.08, 0.02);
        const edge = new THREE.Mesh(getBevelBox(0.014, bladeH * 0.94, 0.022, 0.003), glow);
        edge.position.set(0, guardY + bladeH * 0.5, 0.058);
        const point = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.12, 12), brightSteel);
        point.scale.set(0.35, 1, 1);
        point.position.set(0, guardY + bladeH + 0.055, 0.02);
        g.add(node, edge, point);
      } else if (isChain) {
        const motor = new THREE.Mesh(getBevelBox(0.068, 0.155, 0.135, 0.01), darkMetal);
        motor.position.set(0, guardY + 0.09, -0.02);
        const sprocket = new THREE.Mesh(getCyl(0.036, 0.036, 0.042, 18), brass);
        sprocket.rotation.z = Math.PI / 2;
        sprocket.position.set(0, guardY + bladeH - 0.03, 0.02);
        const pullRing = new THREE.Mesh(getTorus(0.02, 0.005, 8, 16), brightSteel);
        pullRing.position.set(0, guardY + 0.06, -0.098);
        g.add(motor, sprocket, pullRing);
        if (id === 'eviscerator') {
          // Underslung exterminator flame nozzle on Redemptionist Eviscerator!
          const flamNoz = new THREE.Mesh(getCyl(0.024, 0.028, 0.16, 14), brass);
          flamNoz.position.set(0, guardY + 0.24, -0.09);
          const pilot = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.09, 10), glow);
          pilot.position.set(0, guardY + 0.36, -0.09);
          g.add(flamNoz, pilot);
        }
        const toothCount = id === 'eviscerator' ? 14 : 11;
        for (let t = 0; t < toothCount; t++) {
          const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.042, 8), brightSteel);
          tooth.rotation.x = Math.PI / 2;
          tooth.position.set(0, guardY + 0.045 + t * 0.058, bladeW * 0.55 + 0.02);
          g.add(tooth);
        }
      }
    }
    root.scale.setScalar(isHeavyMelee ? 0.94 : 0.86);
    return root;
  }

  // --- 5. KNIVES, CLAWS, WHIPS, FLENSING SAWS ---
  if (
    id === 'stiletto_knife' ||
    id === 'fighting_knife' ||
    id === 'brute_cleaver' ||
    id === 'spud_jacker' ||
    id === 'servo_claw' ||
    id === 'rending_claws' ||
    id === 'mutated_claws' ||
    id === 'rotary_flensing_saw' ||
    id === 'malcadon_whips' ||
    id === 'malcadon_whip_claws' ||
    id === 'venom_claw' ||
    id === 'shock_whip' ||
    id === 'web_gauntlet'
  ) {
    if (id === 'malcadon_whips' || id === 'malcadon_whip_claws' || id === 'shock_whip') {
      const hilt = new THREE.Mesh(getCyl(0.022, 0.026, 0.18, 20), darkMetal);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.08, 0.02),
        new THREE.Vector3(0.1, 0.26, 0.25),
        new THREE.Vector3(-0.08, 0.2, 0.52),
        new THREE.Vector3(0.05, 0.08, 0.78),
      ]);
      const lash = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.014, 14, false), glow);
      g.add(hilt, lash);
      root.scale.setScalar(0.86);
      return root;
    }

    if (
      id === 'servo_claw' ||
      id === 'rending_claws' ||
      id === 'mutated_claws' ||
      id === 'venom_claw' ||
      id === 'web_gauntlet'
    ) {
      const housing = new THREE.Mesh(getBevelBox(0.145, 0.135, 0.23, 0.016), id === 'mutated_claws' ? crimsonHousing : gunMetal);
      housing.position.set(0, 0.01, 0.08);
      g.add(housing);
      [-0.05, 0, 0.05].forEach((cx) => {
        const prong = new THREE.Mesh(
          new THREE.ConeGeometry(0.02, id === 'mutated_claws' ? 0.42 : 0.34, 16),
          id === 'venom_claw' || id === 'web_gauntlet' || id === 'mutated_claws' ? glow : brightSteel
        );
        prong.rotation.x = Math.PI / 2 + 0.14;
        prong.position.set(cx, 0.02, 0.29);
        g.add(prong);
      });
      root.scale.setScalar(0.9);
      return root;
    }

    if (id === 'rotary_flensing_saw') {
      const housing = new THREE.Mesh(getBevelBox(0.135, 0.155, 0.32, 0.016), crimsonHousing);
      housing.position.set(0, 0.02, 0.12);
      const disc = new THREE.Mesh(getCyl(0.22, 0.22, 0.024, 40), brightSteel);
      disc.rotation.z = Math.PI / 2;
      disc.position.set(0, 0.04, 0.36);
      const hub = new THREE.Mesh(getCyl(0.068, 0.068, 0.048, 24), glow);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(0, 0.04, 0.36);
      // Machined perimeter saw teeth
      for (let t = 0; t < 12; t++) {
        const ang = (t / 12) * Math.PI * 2;
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.045, 6), brightSteel);
        tooth.position.set(0, 0.04 + Math.cos(ang) * 0.23, 0.36 + Math.sin(ang) * 0.23);
        tooth.rotation.x = ang;
        g.add(tooth);
      }
      g.add(housing, disc, hub);
      root.scale.setScalar(0.92);
      return root;
    }

    const grip = new THREE.Mesh(getCyl(0.02, 0.022, 0.15, 20), darkMetal);
    const guard = new THREE.Mesh(getBevelBox(0.088, 0.024, 0.056, 0.005), brass);
    guard.position.set(0, 0.075, 0.01);
    const isHeavyBlade = id === 'brute_cleaver' || id === 'spud_jacker';
    const blade = new THREE.Mesh(
      getBevelBox(0.02, isHeavyBlade ? 0.46 : 0.36, isHeavyBlade ? 0.125 : 0.048, 0.005),
      id === 'stiletto_knife' ? glow : brightSteel
    );
    blade.position.set(0, isHeavyBlade ? 0.31 : 0.255, 0.014);
    blade.castShadow = true;
    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(isHeavyBlade ? 0.052 : 0.026, 0.095, 12),
      id === 'stiletto_knife' ? glow : brightSteel
    );
    tip.scale.set(0.35, 1, 1);
    tip.position.set(0, isHeavyBlade ? 0.56 : 0.46, 0.014);
    g.add(grip, guard, blade, tip);
    root.scale.setScalar(0.84);
    return root;
  }

  // --- 6. PISTOLS (Unified crisp sidearm scale: ~0.35–0.42u!) ---
  if (weapon?.category === 'Pistol') {
    const isRevolver = id === 'stub_gun' || id === 'autopistol';
    const isPlasmaP = id === 'plasma_pistol' || id === 'grav_pistol';
    const isFlamerP = id === 'hand_flamer' || id === 'web_pistol';
    const isBoltP = id === 'bolt_pistol';
    const isNeedleP = id === 'needle_pistol' || id === 'flechette_pistol';

    const grip = new THREE.Mesh(
      getBevelBox(0.044, 0.135, 0.06, 0.008),
      isRevolver ? woodStock : darkMetal
    );
    grip.position.set(0, -0.01, 0);
    grip.rotation.x = -0.28;
    addTriggerGuard(0.02, 0.05);
    addGripFurniture(-0.01, 0, isRevolver);

    const slideW = isBoltP ? 0.084 : 0.062;
    const slide = new THREE.Mesh(
      getBevelBox(slideW, isBoltP ? 0.105 : 0.082, isBoltP ? 0.27 : 0.25, 0.01),
      isBoltP ? crimsonHousing : gunMetal
    );
    slide.position.set(0, 0.065, 0.09);
    slide.castShadow = true;

    const hammer = new THREE.Mesh(getBevelBox(0.016, 0.028, 0.024, 0.003), brightSteel);
    hammer.position.set(0, 0.094, -0.04);
    hammer.rotation.x = -0.45;
    for (let s = 0; s < 3; s++) {
      const serr = new THREE.Mesh(getBevelBox(slideW + 0.006, 0.044, 0.009, 0.002), darkMetal);
      serr.position.set(0, 0.07, 0.0 + s * 0.02);
      g.add(serr);
    }

    const barrel = new THREE.Mesh(
      getCyl(isNeedleP ? 0.012 : 0.019, isNeedleP ? 0.015 : 0.021, isNeedleP ? 0.24 : isRevolver ? 0.175 : 0.14, 22),
      brightSteel
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.074, isNeedleP ? 0.28 : 0.245);
    const muzzleCollar = new THREE.Mesh(getTorus(isNeedleP ? 0.016 : 0.021, 0.004, 8, 18), darkMetal);
    muzzleCollar.position.set(0, 0.074, isNeedleP ? 0.39 : 0.31);
    const sight = new THREE.Mesh(getBevelBox(0.014, 0.022, 0.018, 0.003), brass);
    sight.position.set(0, 0.118, 0.2);
    const rearSight = new THREE.Mesh(getBevelBox(0.028, 0.018, 0.016, 0.003), darkMetal);
    rearSight.position.set(0, 0.114, -0.01);
    g.add(grip, slide, hammer, barrel, muzzleCollar, sight, rearSight);

    if (isRevolver) {
      const cyl = new THREE.Mesh(getCyl(0.038, 0.038, 0.08, 24), brass);
      cyl.rotation.x = Math.PI / 2;
      cyl.position.set(0, 0.062, 0.1);
      const ejectorRod = new THREE.Mesh(getCyl(0.008, 0.008, 0.14, 12), gunMetal);
      ejectorRod.rotation.x = Math.PI / 2;
      ejectorRod.position.set(0, 0.044, 0.23);
      g.add(cyl, ejectorRod);
    } else if (isPlasmaP) {
      for (let c = 0; c < 4; c++) {
        const coil = new THREE.Mesh(getTorus(0.036, 0.01, 12, 22), glow);
        coil.position.set(0, 0.096, 0.06 + c * 0.042);
        g.add(coil);
      }
      if (id === 'grav_pistol') {
        const dish = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.07, 16), brass);
        dish.rotation.x = -Math.PI / 2;
        dish.position.set(0, 0.074, 0.33);
        g.add(dish);
      }
    } else if (isNeedleP) {
      const toxinVial = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.018, 0.09, 8, 12),
        new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x16a34a, emissiveIntensity: 1.9 })
      );
      toxinVial.rotation.x = Math.PI / 2;
      toxinVial.position.set(0, 0.025, 0.18);
      g.add(toxinVial);
    } else if (isFlamerP) {
      const canister = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.115, 12, 20), brass);
      canister.rotation.x = Math.PI / 2;
      canister.position.set(0, 0.01, 0.135);
      const emitter = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.085, 20), glow);
      emitter.rotation.x = -Math.PI / 2;
      emitter.position.set(0, 0.074, 0.32);
      g.add(canister, emitter);
    } else if (id === 'laspistol') {
      const powerCell = new THREE.Mesh(getBevelBox(0.04, 0.092, 0.056, 0.006), glow);
      powerCell.position.set(0, 0.0, 0.135);
      g.add(powerCell);
    } else if (isBoltP) {
      const mag = new THREE.Mesh(getBevelBox(0.048, 0.11, 0.068, 0.006), magMat);
      mag.position.set(0, -0.015, 0.15);
      mag.rotation.x = 0.22;
      const basePlate = new THREE.Mesh(getBevelBox(0.054, 0.014, 0.074, 0.003), brass);
      basePlate.position.set(0, -0.07, 0.162);
      basePlate.rotation.x = 0.22;
      g.add(mag, basePlate);
    }

    addAttachmentScope(0.12, 0.09, isNeedleP ? 0.39 : 0.31, 0.074);
    root.scale.setScalar(0.84);
    return root;
  }

  // --- 7. STANDARD RIFLES, BOLTGUNS, SHOTGUNS, PLASMA, WEB & SNIPER RIFLES ---
  const isLong =
    id === 'long_las' ||
    id === 'sniper_long_las' ||
    id === 'long_rifle' ||
    id === 'needle_rifle' ||
    id === 'enforcer_sniper_rifle' ||
    id === 'nomad_longblast';
  const isBolter =
    id === 'boltgun' ||
    id === 'enforcer_bolter' ||
    id === 'enforcer_boltgun' ||
    id === 'ironhead_boltgun' ||
    id === 'combi_bolter';
  const isPlasma =
    id === 'plasma_gun' || id === 'rad_gun' || id === 'suppression_laser' || id === 'blast_carbine';
  const isShotgun =
    id === 'combat_shotgun' ||
    id === 'enforcer_shotgun' ||
    id === 'scav_scattergun' ||
    id === 'shotgun' ||
    id === 'sawn_off';
  const isSawnOff = id === 'sawn_off';
  const isWeb = id === 'web_gun' || id === 'chem_thrower';
  const isAutogun =
    id === 'autogun' ||
    id === 'reclaimed_autogun' ||
    id === 'polearm_autogun' ||
    id === 'venator_carbine' ||
    id === 'ironhead_autogun';

  const grip = new THREE.Mesh(getBevelBox(0.046, 0.13, 0.062, 0.008), darkMetal);
  grip.position.set(0, -0.015, 0);
  grip.rotation.x = -0.24;
  addTriggerGuard(0.018, 0.052);
  addGripFurniture(-0.015, 0, isShotgun || isAutogun);

  const stock = new THREE.Mesh(
    getBevelBox(0.056, 0.1, isSawnOff ? 0.12 : 0.23, 0.012),
    isShotgun || isAutogun ? woodStock : darkMetal
  );
  stock.position.set(0, 0.045, isSawnOff ? -0.08 : -0.135);
  const buttPad = new THREE.Mesh(getBevelBox(0.062, 0.11, 0.024, 0.005), leatherWrap);
  buttPad.position.set(0, 0.045, isSawnOff ? -0.142 : -0.252);
  if (!isSawnOff) addSlingSwivel(-0.006, -0.2);

  const recW = isBolter ? 0.118 : isShotgun ? 0.1 : 0.078;
  const receiver = new THREE.Mesh(
    getBevelBox(
      recW,
      isBolter ? 0.15 : isShotgun ? 0.12 : 0.11,
      isBolter ? 0.38 : isShotgun ? 0.42 : 0.41,
      0.012
    ),
    isBolter ? crimsonHousing : gunMetal
  );
  receiver.position.set(0, 0.085, 0.165);
  receiver.castShadow = true;
  addReceiverRivets(recW * 0.5 + 0.002, 0.048, 0.124, [0.02, 0.16, 0.3]);
  addChargingHandle(recW * 0.5 + 0.006, 0.11, 0.11);

  const ejectionPort = new THREE.Mesh(getBevelBox(0.012, 0.036, 0.095, 0.003), brightSteel);
  ejectionPort.position.set(recW * 0.5, 0.102, 0.17);

  const foregrip = new THREE.Mesh(
    getBevelBox(isShotgun ? 0.084 : 0.072, isShotgun ? 0.078 : 0.07, 0.22, 0.012),
    isShotgun || isAutogun ? woodStock : darkMetal
  );
  foregrip.position.set(0, 0.055, 0.35);
  const magWell = new THREE.Mesh(getBevelBox(recW * 0.85, 0.038, 0.098, 0.005), darkMetal);
  magWell.position.set(0, 0.024, 0.21);

  g.add(grip, stock, buttPad, receiver, ejectionPort, foregrip, magWell);
  addTopRail(isBolter ? 0.165 : isShotgun ? 0.148 : 0.142, 0.17, 0.3);

  if (isBolter) {
    const mag = new THREE.Mesh(getBevelBox(0.056, 0.16, 0.088, 0.008), magMat);
    mag.position.set(0, -0.035, 0.215);
    mag.rotation.x = 0.26;
    const magFoot = new THREE.Mesh(getBevelBox(0.064, 0.016, 0.096, 0.003), brass);
    magFoot.position.set(0, -0.115, 0.236);
    magFoot.rotation.x = 0.26;
    const barrelHood = new THREE.Mesh(getBevelBox(0.105, 0.11, 0.13, 0.01), darkMetal);
    barrelHood.position.set(0, 0.095, 0.4);
    const muzzle = new THREE.Mesh(getCyl(0.044, 0.044, 0.14, 24), brightSteel);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, 0.098, 0.48);
    const muzzleCollar = new THREE.Mesh(getTorus(0.045, 0.007, 10, 22), brass);
    muzzleCollar.position.set(0, 0.098, 0.53);
    const ironSight = new THREE.Mesh(getBevelBox(0.032, 0.042, 0.042, 0.005), brass);
    ironSight.position.set(0, 0.175, 0.34);
    const skullPlate = new THREE.Mesh(getBevelBox(0.124, 0.046, 0.075, 0.004), brass);
    skullPlate.position.set(0, 0.09, 0.22);
    g.add(mag, magFoot, barrelHood, muzzle, muzzleCollar, ironSight, skullPlate);
  } else if (isShotgun) {
    const barrelLen = isSawnOff ? 0.3 : 0.48;
    const barrelZ = isSawnOff ? 0.46 : 0.56;

    if (!isSawnOff) {
      const drum = new THREE.Mesh(getCyl(0.088, 0.088, 0.09, 28), magMat);
      drum.rotation.x = Math.PI / 2;
      drum.position.set(0, -0.015, 0.19);
      const drumRim = new THREE.Mesh(getTorus(0.088, 0.011, 10, 28), gunMetal);
      drumRim.position.set(0, -0.015, 0.235);
      g.add(drum, drumRim);
    }

    // Side-saddle spare shell rack mounted on left side of receiver (4 visible red/brass shotgun shells!)
    const saddleRail = new THREE.Mesh(getBevelBox(0.014, 0.052, 0.15, 0.003), darkMetal);
    saddleRail.position.set(-0.056, 0.088, 0.16);
    g.add(saddleRail);
    for (let s = 0; s < 4; s++) {
      const sz = 0.108 + s * 0.034;
      const hull = new THREE.Mesh(getCyl(0.011, 0.011, 0.052, 12), crimsonHousing);
      hull.position.set(-0.066, 0.086, sz);
      const rim = new THREE.Mesh(getCyl(0.012, 0.012, 0.014, 12), brass);
      rim.position.set(-0.066, 0.114, sz);
      g.add(hull, rim);
    }

    const upperBarrel = new THREE.Mesh(getCyl(0.034, 0.036, barrelLen, 24), gunMetal);
    upperBarrel.rotation.x = Math.PI / 2;
    upperBarrel.position.set(0, 0.115, barrelZ);

    const heatShield = new THREE.Mesh(getCyl(0.042, 0.042, barrelLen * 0.72, 24), darkMetal);
    heatShield.rotation.x = Math.PI / 2;
    heatShield.position.set(0, 0.118, barrelZ - 0.03);
    for (let hr = 0; hr < 4; hr++) {
      const hRing = new THREE.Mesh(getTorus(0.044, 0.005, 8, 20), gunMetal);
      hRing.position.set(0, 0.118, barrelZ - barrelLen * 0.34 + hr * (barrelLen * 0.19));
      g.add(hRing);
    }

    const muzzleChoke = new THREE.Mesh(getCyl(0.041, 0.036, 0.065, 24), brass);
    muzzleChoke.rotation.x = Math.PI / 2;
    muzzleChoke.position.set(0, 0.115, barrelZ + barrelLen * 0.5 + 0.015);

    const underTube = new THREE.Mesh(getCyl(0.029, 0.029, barrelLen * 0.9, 22), darkMetal);
    underTube.rotation.x = Math.PI / 2;
    underTube.position.set(0, 0.056, barrelZ - 0.02);

    // Barrel-to-magazine clamp bracket
    const clamp = new THREE.Mesh(getBevelBox(0.064, 0.095, 0.034, 0.005), brass);
    clamp.position.set(0, 0.086, barrelZ + barrelLen * 0.32);

    const pump = new THREE.Mesh(getCyl(0.042, 0.042, 0.21, 22), woodStock);
    pump.rotation.x = Math.PI / 2;
    pump.position.set(0, 0.054, 0.48);
    for (let r = 0; r < 5; r++) {
      const groove = new THREE.Mesh(getTorus(0.043, 0.005, 8, 20), darkMetal);
      groove.position.set(0, 0.054, 0.41 + r * 0.034);
      g.add(groove);
    }
    const frontBead = new THREE.Mesh(getSphere(0.014, 12, 10), brass);
    frontBead.position.set(0, 0.156, barrelZ + barrelLen * 0.45);
    g.add(upperBarrel, heatShield, muzzleChoke, underTube, clamp, pump, frontBead);
  } else if (isPlasma) {
    const cell = new THREE.Mesh(getBevelBox(0.058, 0.115, 0.095, 0.008), darkMetal);
    cell.position.set(0, -0.02, 0.215);
    const cellTrim = new THREE.Mesh(getBevelBox(0.064, 0.022, 0.098, 0.004), brass);
    cellTrim.position.set(0, -0.065, 0.215);
    const barrel = new THREE.Mesh(getCyl(0.032, 0.036, 0.34, 24), brightSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.092, 0.52);
    [-0.042, 0.042].forEach((px) => {
      const sideRail = new THREE.Mesh(getBevelBox(0.012, 0.028, 0.32, 0.003), darkMetal);
      sideRail.position.set(px, 0.125, 0.24);
      g.add(sideRail);
    });
    const muzzle = new THREE.Mesh(getTorus(0.038, 0.009, 12, 22), brass);
    muzzle.position.set(0, 0.092, 0.68);
    g.add(cell, cellTrim, barrel, muzzle);
    for (let c = 0; c < 6; c++) {
      const coil = new THREE.Mesh(getTorus(0.046, 0.013, 12, 24), glow);
      coil.position.set(0, 0.142, 0.09 + c * 0.054);
      g.add(coil);
    }
  } else if (isWeb) {
    const sphere = new THREE.Mesh(getSphere(0.078, 22, 18), glow);
    sphere.position.set(0, 0.15, 0.21);
    const cage = new THREE.Mesh(getTorus(0.079, 0.009, 10, 26), brass);
    cage.position.set(0, 0.15, 0.21);
    const cage2 = new THREE.Mesh(getTorus(0.079, 0.009, 10, 26), brass);
    cage2.rotation.y = Math.PI / 2;
    cage2.position.set(0, 0.15, 0.21);
    const funnel = new THREE.Mesh(new THREE.ConeGeometry(0.076, 0.24, 26), brass);
    funnel.rotation.x = -Math.PI / 2;
    funnel.position.set(0, 0.095, 0.54);
    const tank = new THREE.Mesh(getCyl(0.04, 0.04, 0.25, 22), darkMetal);
    tank.rotation.x = Math.PI / 2;
    tank.position.set(0, 0.0, 0.29);
    addPressureGauge(-0.048, 0.09, 0.26, -1);
    g.add(sphere, cage, cage2, funnel, tank);
  } else if (isLong) {
    const cheekRest = new THREE.Mesh(getBevelBox(0.062, 0.042, 0.12, 0.008), leatherWrap);
    cheekRest.position.set(0, 0.105, -0.14);
    const mag = new THREE.Mesh(getBevelBox(0.044, 0.115, 0.076, 0.006), magMat);
    mag.position.set(0, -0.025, 0.2);
    const barrel = new THREE.Mesh(getCyl(0.02, 0.025, 0.62, 24), brightSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.098, 0.66);
    for (let fl = 0; fl < 3; fl++) {
      const collar = new THREE.Mesh(getTorus(0.026, 0.005, 8, 18), gunMetal);
      collar.position.set(0, 0.098, 0.52 + fl * 0.13);
      g.add(collar);
    }
    const suppressor = new THREE.Mesh(getCyl(0.03, 0.03, 0.18, 24), darkMetal);
    suppressor.rotation.x = Math.PI / 2;
    suppressor.position.set(0, 0.098, 0.96);
    const scopeTube = new THREE.Mesh(getCyl(0.025, 0.029, 0.34, 24), darkMetal);
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(0, 0.19, 0.22);
    [0.14, 0.28].forEach((sz) => {
      const ring = new THREE.Mesh(getTorus(0.031, 0.007, 10, 20), brass);
      ring.position.set(0, 0.19, sz);
      g.add(ring);
    });
    const scopeBell = new THREE.Mesh(getCyl(0.034, 0.025, 0.065, 24), gunMetal);
    scopeBell.rotation.x = Math.PI / 2;
    scopeBell.position.set(0, 0.19, 0.39);
    const lens = new THREE.Mesh(getCyl(0.026, 0.026, 0.02, 24), glow);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0.19, 0.425);
    [-0.044, 0.044].forEach((bx) => {
      const bipod = new THREE.Mesh(getCyl(0.009, 0.008, 0.22, 12), darkMetal);
      bipod.rotation.x = Math.PI * 0.45;
      bipod.position.set(bx, 0.04, 0.56);
      const foot = new THREE.Mesh(getBevelBox(0.024, 0.014, 0.028, 0.003), brass);
      foot.position.set(bx, 0.01, 0.46);
      g.add(bipod, foot);
    });
    g.add(cheekRest, mag, barrel, suppressor, scopeTube, scopeBell, lens);
  } else if (isAutogun) {
    const mag = new THREE.Mesh(getBevelBox(0.046, 0.165, 0.072, 0.007), magMat);
    mag.position.set(0, -0.045, 0.23);
    mag.rotation.x = 0.34;
    const magFoot = new THREE.Mesh(getBevelBox(0.052, 0.015, 0.078, 0.003), brass);
    magFoot.position.set(0, -0.125, 0.258);
    magFoot.rotation.x = 0.34;
    const shroud = new THREE.Mesh(getCyl(0.033, 0.035, 0.28, 24), darkMetal);
    shroud.rotation.x = Math.PI / 2;
    shroud.position.set(0, 0.096, 0.5);
    const gasTube = new THREE.Mesh(getCyl(0.012, 0.012, 0.26, 14), gunMetal);
    gasTube.rotation.x = Math.PI / 2;
    gasTube.position.set(0, 0.132, 0.52);
    const gasBlock = new THREE.Mesh(getBevelBox(0.028, 0.058, 0.032, 0.004), darkMetal);
    gasBlock.position.set(0, 0.114, 0.65);
    const barrel = new THREE.Mesh(getCyl(0.02, 0.022, 0.4, 22), brightSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.096, 0.58);
    const muzzleBrake = new THREE.Mesh(getCyl(0.028, 0.024, 0.06, 20), brass);
    muzzleBrake.rotation.x = Math.PI / 2;
    muzzleBrake.position.set(0, 0.096, 0.78);
    const frontPost = new THREE.Mesh(getBevelBox(0.015, 0.052, 0.022, 0.003), darkMetal);
    frontPost.position.set(0, 0.138, 0.72);
    const bayonetLug = new THREE.Mesh(getBevelBox(0.018, 0.024, 0.044, 0.003), gunMetal);
    bayonetLug.position.set(0, 0.068, 0.71);
    g.add(mag, magFoot, shroud, gasTube, gasBlock, barrel, muzzleBrake, frontPost, bayonetLug);
  } else {
    const powerPack = new THREE.Mesh(getBevelBox(0.05, 0.135, 0.078, 0.007), magMat);
    powerPack.position.set(0, -0.025, 0.225);
    powerPack.rotation.x = 0.18;
    const chargeBar = new THREE.Mesh(getBevelBox(0.054, 0.018, 0.045, 0.002), glow);
    chargeBar.position.set(0, -0.045, 0.225);
    const barrel = new THREE.Mesh(getCyl(0.024, 0.028, 0.4, 24), brightSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.096, 0.56);
    for (let f = 0; f < 5; f++) {
      const fin = new THREE.Mesh(getTorus(0.032, 0.006, 10, 20), gunMetal);
      fin.position.set(0, 0.096, 0.42 + f * 0.052);
      g.add(fin);
    }
    const emitter = new THREE.Mesh(getCyl(0.034, 0.025, 0.078, 22), brass);
    emitter.rotation.x = Math.PI / 2;
    emitter.position.set(0, 0.096, 0.77);
    const sightHood = new THREE.Mesh(getTorus(0.018, 0.004, 8, 16), darkMetal);
    sightHood.position.set(0, 0.134, 0.71);
    const lensGlow = new THREE.Mesh(getBevelBox(0.06, 0.038, 0.135, 0.006), glow);
    lensGlow.position.set(0, 0.145, 0.31);
    g.add(powerPack, chargeBar, barrel, emitter, sightHood, lensGlow);
  }

  if (id === 'polearm_autogun') {
    // Cawdor Polearm Autogun: elongated glaive spear-blade affixed under the barrel!
    const spearBlade = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.34, 6), brightSteel);
    spearBlade.scale.set(0.35, 1, 1);
    spearBlade.rotation.x = Math.PI / 2;
    spearBlade.position.set(0, 0.048, 0.92);
    g.add(spearBlade);
  }

  if (!isLong) {
    addAttachmentScope(0.155, 0.18, 0.78, 0.096);
  } else {
    // Still render non-scope muzzle/laser/suspensor attachments on sniper rifles
    if (hasLasProjector || hasGunshroud || hasSuspensorWeb) {
      addAttachmentScope(0.19, 0.24, 0.94, 0.096);
    }
  }

  root.scale.setScalar(isShotgun ? (isSawnOff ? 0.84 : 0.88) : isBolter ? 0.88 : isLong ? 0.86 : 0.85);
  return root;
}

// ---------------------------------------------------------------------------
// HIGH-POLY ASSAULT SHIELD & JAKARA MIRROR SHIELD
// ---------------------------------------------------------------------------
export function buildAssaultShieldMesh(accentHex: number, isSpyrer = false): THREE.Group {
  const g = new THREE.Group();
  const surf = getSurfaceTextureBank();

  if (isSpyrer) {
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0xe0b24c,
      map: surf.metalMap,
      bumpMap: surf.metalBump,
      bumpScale: 0.009,
      roughness: 0.2,
      metalness: 0.94,
    });
    const mirrorMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: accentHex,
      emissiveIntensity: 0.85,
      roughness: 0.06,
      metalness: 0.96,
      transparent: true,
      opacity: 0.84,
    });
    const emitter = new THREE.Mesh(getCyl(0.095, 0.115, 0.06, 28), frameMat);
    emitter.rotation.x = Math.PI / 2;
    emitter.position.set(-0.04, 0.02, 0.07);
    const disc = new THREE.Mesh(getCyl(0.32, 0.32, 0.025, 40), mirrorMat);
    disc.rotation.x = Math.PI / 2;
    disc.position.set(-0.04, 0.02, 0.11);
    const rim = new THREE.Mesh(getTorus(0.32, 0.018, 16, 44), frameMat);
    rim.position.set(-0.04, 0.02, 0.11);
    const innerRim = new THREE.Mesh(getTorus(0.21, 0.01, 12, 36), frameMat);
    innerRim.position.set(-0.04, 0.02, 0.12);
    // Radial emitter spokes & perimeter nodes
    for (let s = 0; s < 6; s++) {
      const ang = (s / 6) * Math.PI * 2;
      const spoke = new THREE.Mesh(getBevelBox(0.016, 0.22, 0.016, 0.003), frameMat);
      spoke.position.set(-0.04 + Math.cos(ang) * 0.2, 0.02 + Math.sin(ang) * 0.2, 0.122);
      spoke.rotation.z = ang - Math.PI / 2;
      g.add(spoke);
    }
    g.add(emitter, disc, rim, innerRim);
    return g;
  }

  const sculpted = buildBakedProp('shield', accentHex);
  if (sculpted) {
    g.add(sculpted);
    return g;
  }

  const plateMat = new THREE.MeshStandardMaterial({
    color: 0x223044,
    map: surf.armorMap,
    bumpMap: surf.armorBump,
    bumpScale: 0.015,
    roughness: 0.36,
    metalness: 0.78,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x9aa8ba,
    map: surf.metalMap,
    bumpMap: surf.metalBump,
    bumpScale: 0.011,
    roughness: 0.26,
    metalness: 0.88,
  });
  const strapMat = new THREE.MeshStandardMaterial({
    color: 0x382417,
    map: surf.leatherMap,
    bumpMap: surf.leatherBump,
    bumpScale: 0.016,
    roughness: 0.78,
    metalness: 0.1,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.45,
  });

  const shape = new THREE.Shape();
  shape.moveTo(-0.18, -0.36);
  shape.lineTo(0.18, -0.36);
  shape.lineTo(0.21, -0.18);
  shape.lineTo(0.21, 0.28);
  shape.lineTo(0.15, 0.38);
  shape.lineTo(-0.15, 0.38);
  shape.lineTo(-0.21, 0.28);
  shape.lineTo(-0.21, -0.18);
  shape.closePath();

  const plateGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.015,
    bevelSegments: 6,
  });
  plateGeo.translate(-0.04, 0.02, 0.07);
  plateGeo.computeVertexNormals();
  const body = new THREE.Mesh(plateGeo, plateMat);
  body.castShadow = true;

  const visorFrame = new THREE.Mesh(getBevelBox(0.28, 0.11, 0.065, 0.008), trimMat);
  visorFrame.position.set(-0.04, 0.21, 0.11);
  const visorBrow = new THREE.Mesh(getBevelBox(0.31, 0.032, 0.095, 0.005), trimMat);
  visorBrow.position.set(-0.04, 0.275, 0.125);
  const visor = new THREE.Mesh(getBevelBox(0.23, 0.052, 0.074, 0.005), glowMat);
  visor.position.set(-0.04, 0.21, 0.114);
  const boss = new THREE.Mesh(getBevelBox(0.065, 0.38, 0.065, 0.008), trimMat);
  boss.position.set(-0.04, -0.04, 0.11);
  // Flanking reinforcement ribs & bottom impact bumper
  [-0.175, 0.095].forEach((rx) => {
    const flankRib = new THREE.Mesh(getBevelBox(0.032, 0.44, 0.045, 0.005), trimMat);
    flankRib.position.set(rx, -0.02, 0.115);
    g.add(flankRib);
  });
  const lowerBumper = new THREE.Mesh(getBevelBox(0.34, 0.055, 0.058, 0.006), trimMat);
  lowerBumper.position.set(-0.04, -0.31, 0.115);
  // Rear forearm handle & leather arm straps
  const rearGrip = new THREE.Mesh(getCyl(0.016, 0.016, 0.14, 14), trimMat);
  rearGrip.position.set(-0.04, 0.02, 0.025);
  const armStrap = new THREE.Mesh(getBevelBox(0.14, 0.045, 0.04, 0.004), strapMat);
  armStrap.position.set(-0.04, -0.09, 0.042);

  // Corner & perimeter armor rivets
  [
    [-0.17, 0.29],
    [0.09, 0.29],
    [-0.17, 0.0],
    [0.09, 0.0],
    [-0.17, -0.27],
    [0.09, -0.27],
  ].forEach(([rx, ry]) => {
    const rivet = new THREE.Mesh(getSphere(0.014, 10, 8), trimMat);
    rivet.position.set(rx, ry, 0.128);
    g.add(rivet);
  });
  g.add(body, visorFrame, visorBrow, visor, boss, lowerBumper, rearGrip, armStrap);
  return g;
}
