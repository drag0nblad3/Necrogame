import * as THREE from 'three';
import {
  BionicId,
  BruteVariantId,
  DramatisPersonaeId,
  FighterVariantId,
  SkirmishFighter,
  WargearId,
} from '../types/game';
import { buildBakedBeastPart } from './bakedSculpts';
import type { ModelDetailTier } from './sculptedGeometry';

export type CustomRigKind =
  | 'hover_squid'
  | 'quadruped'
  | 'insectoid'
  | 'hoverboard'
  | 'jump_pack'
  | 'servo_arm'
  | 'warp_aura';

export interface CustomRigAnimData {
  primaryKind: CustomRigKind;
  isNonHumanoid: boolean;
  baseHoverY: number;
  hoverBody?: THREE.Object3D;
  headNode?: THREE.Object3D;
  tentacles: THREE.Object3D[];
  legs: THREE.Object3D[];
  tailSegments: THREE.Object3D[];
  mandibles: THREE.Object3D[];
  flames: THREE.Object3D[];
  hoverRings: THREE.Object3D[];
  servoArms: THREE.Object3D[];
  auraRings: THREE.Object3D[];
  orbitNodes: THREE.Object3D[];
}

export interface CustomMiniMaterialSet {
  armorMat: THREE.MeshStandardMaterial;
  clothMat: THREE.MeshStandardMaterial;
  flowingClothMat: THREE.MeshStandardMaterial;
  skinMat: THREE.MeshStandardMaterial;
  steelMat: THREE.MeshStandardMaterial;
  darkSteelMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
  leatherMat: THREE.MeshStandardMaterial;
  boneMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  cawdorFlameMat: THREE.MeshStandardMaterial;
  hoodGeo: THREE.BufferGeometry;
  tatteredStripGeo: THREE.BufferGeometry;
  respiratorGeo: THREE.BufferGeometry;
}

export interface CustomAttachContext {
  fighter: SkirmishFighter;
  bodyPivot: THREE.Group;
  hipsGroup: THREE.Group;
  spineGroup: THREE.Group;
  headMount: THREE.Group;
  leftElbowPivot: THREE.Group;
  rightElbowPivot: THREE.Group;
  leftShoulderPivot: THREE.Group;
  rightShoulderPivot: THREE.Group;
  shoulderSpan: number;
  hipSpan: number;
  torsoH: number;
  torsoDepth: number;
  legH: number;
  waistScale: number;
  shoulderScale: number;
  limbThickness: number;
  isHeadEnclosed: boolean;
  mats: CustomMiniMaterialSet;
  animatedPivots: THREE.Object3D[];
  customRig: CustomRigAnimData;
}

export function createEmptyCustomRig(
  primaryKind: CustomRigKind = 'warp_aura',
  isNonHumanoid = false
): CustomRigAnimData {
  return {
    primaryKind,
    isNonHumanoid,
    baseHoverY: 0,
    tentacles: [],
    legs: [],
    tailSegments: [],
    mandibles: [],
    flames: [],
    hoverRings: [],
    servoArms: [],
    auraRings: [],
    orbitNodes: [],
  };
}

export function hasCustomRigContent(rig: CustomRigAnimData): boolean {
  return (
    rig.isNonHumanoid ||
    rig.tentacles.length > 0 ||
    rig.legs.length > 0 ||
    rig.tailSegments.length > 0 ||
    rig.mandibles.length > 0 ||
    rig.flames.length > 0 ||
    rig.hoverRings.length > 0 ||
    rig.servoArms.length > 0 ||
    rig.auraRings.length > 0 ||
    rig.orbitNodes.length > 0
  );
}

// Shared emissive helper material factory (cached by hex + intensity to avoid GC churn)
const glowMatCache = new Map<string, THREE.MeshStandardMaterial>();
function getGlowMat(
  color: number,
  emissive: number = color,
  intensity = 2.0,
  opacity = 1.0
): THREE.MeshStandardMaterial {
  const key = `${color}_${emissive}_${intensity.toFixed(2)}_${opacity.toFixed(2)}`;
  const cached = glowMatCache.get(key);
  if (cached) return cached;
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity: intensity,
    roughness: 0.16,
    metalness: 0.15,
    transparent: opacity < 0.99,
    opacity,
  });
  mat.userData.shared = true;
  glowMatCache.set(key, mat);
  return mat;
}

// ---------------------------------------------------------------------------
// 1. TRUE NON-HUMANOID BRUTE SILHOUETTES
//    • Piscean Spektor (hovering cephalopod + articulated cyber-tentacles)
//    • Escher Khimerix (low-slung quadrupedal bio-chimera + barbed tail)
//    • Arthromite Duneskuttler (6-legged armored desert insectoid + mandibles)
// ---------------------------------------------------------------------------
export function isTrueNonHumanoidBrute(
  bruteVariant: BruteVariantId | null
): bruteVariant is 'piscean_spektor' | 'khimerix' | 'arthromite_duneskuttler' {
  return (
    bruteVariant === 'piscean_spektor' ||
    bruteVariant === 'khimerix' ||
    bruteVariant === 'arthromite_duneskuttler'
  );
}

/** The sculpted versions, hung on the same joints the animation code drives. Null when they are not loaded. */
function buildSculptedBeastBrute(
  variant: 'piscean_spektor' | 'khimerix' | 'arthromite_duneskuttler',
  bodyPivot: THREE.Group,
  tier: ModelDetailTier
): ReturnType<typeof buildNonHumanoidBruteBody> | null {
  const beast = variant === 'piscean_spektor' ? 'squid' : variant === 'khimerix' ? 'khim' : 'skut';
  const hull = buildBakedBeastPart(beast, beast === 'squid' ? 'squid_hull' : `${beast}_body`, tier);
  if (!hull) return null;
  const kind = { squid: 'hover_squid', khim: 'quadruped', skut: 'insectoid' } as const;
  const rig = createEmptyCustomRig(kind[beast], true);
  // Overall size against a 1.0 ganger; everything below is laid out at sculpt size
  const size = { squid: 0.88, khim: 1, skut: 0.85 }[beast];
  const frame = new THREE.Group();
  frame.scale.setScalar(size);
  bodyPivot.add(frame);
  const root = new THREE.Group();
  root.add(hull);
  frame.add(root);
  rig.hoverBody = root;
  const joint = (part: string, at: [number, number, number], parent: THREE.Object3D, mirror = false) => {
    const pivot = new THREE.Group();
    pivot.position.set(...at);
    pivot.add(buildBakedBeastPart(beast, part, tier, mirror)!);
    parent.add(pivot);
    return pivot;
  };
  const mount = (x: number, y: number, z: number) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    root.add(g);
    return g;
  };

  if (beast === 'squid') {
    rig.baseHoverY = 0.86;
    rig.headNode = joint('squid_head', [0, 0.12, 0.26], root);
    for (let t = 0; t < 6; t++) {
      const ang = (t / 6) * Math.PI * 2 + Math.PI / 6;
      const tentacle = joint('squid_tentacle', [Math.cos(ang) * 0.21, -0.18, Math.sin(ang) * 0.21], root);
      tentacle.rotation.y = -ang + Math.PI / 2;
      rig.tentacles.push(tentacle);
    }
    for (const [radius, tube, y] of [[0.36, 0.009, 0.16], [0.24, 0.007, 0.24]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, 40), getGlowMat(0x9a6cff, 0x6d3fe0, 1.6, 0.75));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = y;
      frame.add(ring);
      rig.hoverRings.push(ring);
    }
  } else if (beast === 'khim') {
    rig.baseHoverY = 0.56;
    rig.headNode = joint('khim_head', [0, 0.18, 0.48], root);
    for (const [x, y, z] of [[-0.2, 0.02, 0.26], [0.2, 0.02, 0.26], [-0.18, 0.02, -0.28], [0.18, 0.02, -0.28]]) {
      rig.legs.push(joint(z > 0 ? 'khim_legF' : 'khim_legR', [x, y, z], root, x < 0));
    }
    rig.tailSegments.push(joint('khim_tail', [0, 0.08, -0.4], root));
  } else {
    rig.baseHoverY = 0.48;
    rig.headNode = joint('skut_head', [0, 0.06, 0.42], root);
    for (const s of [-1, 1]) {
      rig.mandibles.push(joint('skut_mandible', [s * 0.1, -0.02, 0.12], rig.headNode, s < 0));
      for (const [i, z] of [0.22, -0.04, -0.3].entries()) {
        const leg = joint('skut_leg', [s * 0.24, 0, z], root, s < 0);
        leg.children[0].rotation.y = s * [-0.45, 0, 0.45][i];
        rig.legs.push(leg);
      }
    }
  }
  root.position.y = rig.baseHoverY;
  const [mx, my, mz] = { squid: [0.32, -0.02, 0.22], khim: [0.3, -0.12, 0.35], skut: [0.28, 0.02, 0.34] }[beast];
  return {
    weaponMountRight: mount(mx, my, mz),
    weaponMountLeft: mount(-mx, my, mz),
    customRig: rig,
    topHeight: { squid: 1.72, khim: 1.25, skut: 1.05 }[beast] * size,
  };
}

export function buildNonHumanoidBruteBody(params: {
  bruteVariant: 'piscean_spektor' | 'khimerix' | 'arthromite_duneskuttler';
  bodyPivot: THREE.Group;
  mats: CustomMiniMaterialSet;
  detailTier: ModelDetailTier;
}): {
  weaponMountRight: THREE.Group;
  weaponMountLeft: THREE.Group;
  customRig: CustomRigAnimData;
  topHeight: number;
} {
  const { bruteVariant, bodyPivot, mats, detailTier } = params;
  const sculpted = buildSculptedBeastBrute(bruteVariant, bodyPivot, detailTier);
  if (sculpted) return sculpted;
  const { armorMat, darkSteelMat, steelMat, trimMat, skinMat, boneMat, clothMat } = mats;

  const weaponMountRight = new THREE.Group();
  const weaponMountLeft = new THREE.Group();

  if (bruteVariant === 'piscean_spektor') {
    // --- DELAQUE PISCEAN SPEKTOR: Hovering Armored Cephalopod Cyborg ---
    const rig = createEmptyCustomRig('hover_squid', true);
    rig.baseHoverY = 0.86;

    const cyanGlow = getGlowMat(0x38bdf8, 0x0284c7, 2.3);
    const violetGlow = getGlowMat(0xc084fc, 0x7c3aed, 2.1);
    const fieldDiscMat = getGlowMat(0x22d3ee, 0x0891b2, 1.4, 0.36);

    // Anti-grav ground projection ring + translucent hover disc
    const gravBaseRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.018, 12, 32), cyanGlow);
    gravBaseRing.rotation.x = Math.PI / 2;
    gravBaseRing.position.set(0, 0.16, 0);
    const gravInnerRing = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.012, 10, 28), violetGlow);
    gravInnerRing.rotation.x = Math.PI / 2;
    gravInnerRing.position.set(0, 0.24, 0);
    const gravDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.018, 28), fieldDiscMat);
    gravDisc.position.set(0, 0.14, 0);
    bodyPivot.add(gravBaseRing, gravInnerRing, gravDisc);
    rig.hoverRings.push(gravBaseRing, gravInnerRing);

    // Hovering cephalopod hull assembly
    const hull = new THREE.Group();
    hull.position.set(0, rig.baseHoverY, 0);
    bodyPivot.add(hull);
    rig.hoverBody = hull;

    // Domed armored cephalopod mantle & ribbed carapace plates
    const mantle = new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 20), armorMat);
    mantle.scale.set(0.95, 1.28, 1.08);
    mantle.position.set(0, 0.22, -0.04);
    mantle.castShadow = true;
    hull.add(mantle);

    // Swept cranial dorsal fin & psychoteric spine ribs
    const dorsalFin = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.44, 0.42), darkSteelMat);
    dorsalFin.position.set(0, 0.44, -0.18);
    dorsalFin.rotation.x = -0.35;
    hull.add(dorsalFin);

    for (let r = 0; r < 4; r++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.31 - r * 0.032, 0.016, 10, 24, Math.PI * 1.15), trimMat);
      rib.position.set(0, 0.12 + r * 0.11, -0.04 - r * 0.03);
      rib.rotation.z = -Math.PI * 0.075;
      hull.add(rib);
    }

    // Lower armored chassis skirt & neural core
    const lowerChassis = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.21, 0.28, 18), darkSteelMat);
    lowerChassis.position.set(0, -0.1, 0);
    lowerChassis.castShadow = true;
    const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.022, 10, 26), steelMat);
    coreRing.rotation.x = Math.PI / 2;
    coreRing.position.set(0, -0.04, 0);
    const psyCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 1), violetGlow);
    psyCore.position.set(0, -0.25, 0);
    hull.add(lowerChassis, coreRing, psyCore);

    // Armored faceplate head with twin glowing optic lenses + central cyclops iris
    const headNode = new THREE.Group();
    headNode.position.set(0, 0.12, 0.26);
    hull.add(headNode);
    rig.headNode = headNode;

    const faceplate = new THREE.Mesh(new THREE.SphereGeometry(0.19, 18, 16), darkSteelMat);
    faceplate.scale.set(1.05, 0.92, 0.72);
    const mainIris = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.014, 10, 22), trimMat);
    mainIris.position.set(0, 0.02, 0.125);
    const mainLens = new THREE.Mesh(new THREE.SphereGeometry(0.056, 14, 12), cyanGlow);
    mainLens.scale.set(1, 1, 0.5);
    mainLens.position.set(0, 0.02, 0.13);
    headNode.add(faceplate, mainIris, mainLens);

    [-0.095, 0.095].forEach((ex) => {
      const sideOptic = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), violetGlow);
      sideOptic.position.set(ex, 0.055, 0.098);
      headNode.add(sideOptic);
    });

    // 6 Articulated curved TubeGeometry cyber-tentacles fanning around lower hull
    for (let t = 0; t < 6; t++) {
      const ang = (t / 6) * Math.PI * 2 + Math.PI / 6;
      const tentPivot = new THREE.Group();
      tentPivot.position.set(Math.cos(ang) * 0.21, -0.18, Math.sin(ang) * 0.21);
      tentPivot.rotation.y = -ang + Math.PI / 2;
      hull.add(tentPivot);

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, -0.22, 0.18),
        new THREE.Vector3(0, -0.46, 0.08),
        new THREE.Vector3(0, -0.62, 0.26),
      ]);
      const tentTube = new THREE.Mesh(new THREE.TubeGeometry(curve, 22, 0.028, 10, false), steelMat);
      tentTube.castShadow = true;
      tentPivot.add(tentTube);

      // Segmented brass rings along tentacle + glowing lash-blade tip
      [0.25, 0.52, 0.78].forEach((u) => {
        const pt = curve.getPoint(u);
        const seg = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.008, 8, 14), trimMat);
        seg.position.copy(pt);
        seg.rotation.x = Math.PI / 2;
        tentPivot.add(seg);
      });
      const lashTip = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.16, 8), cyanGlow);
      lashTip.position.set(0, -0.66, 0.31);
      lashTip.rotation.x = Math.PI * 0.72;
      tentPivot.add(lashTip);

      rig.tentacles.push(tentPivot);
    }

    // Twin forward manipulator cyber-claws & weapon mounts
    weaponMountRight.position.set(0.32, -0.02, 0.22);
    weaponMountLeft.position.set(-0.32, -0.02, 0.22);
    hull.add(weaponMountRight, weaponMountLeft);

    return { weaponMountRight, weaponMountLeft, customRig: rig, topHeight: 1.56 };
  }

  if (bruteVariant === 'khimerix') {
    // --- ESCHER KHIMERIX: Low-Slung Quadrupedal Bio-Chimera ---
    const rig = createEmptyCustomRig('quadruped', true);
    rig.baseHoverY = 0.56;

    const toxicGlow = getGlowMat(0x4ade80, 0x16a34a, 2.3);
    const bioFleshMat = new THREE.MeshStandardMaterial({
      color: 0x6b2f45,
      roughness: 0.62,
      metalness: 0.12,
    });
    const darkScaleMat = new THREE.MeshStandardMaterial({
      color: 0x261a24,
      roughness: 0.45,
      metalness: 0.25,
    });

    const bodyRoot = new THREE.Group();
    bodyRoot.position.set(0, rig.baseHoverY, 0);
    bodyPivot.add(bodyRoot);
    rig.hoverBody = bodyRoot;

    // Muscular crouched chimeric ribcage + narrowed hindquarters
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.28, 22, 18), bioFleshMat);
    chest.scale.set(1.12, 0.88, 1.32);
    chest.position.set(0, 0.08, 0.18);
    chest.castShadow = true;

    const abdomen = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.36, 14, 20), bioFleshMat);
    abdomen.rotation.x = Math.PI / 2 - 0.12;
    abdomen.position.set(0, 0.02, -0.18);
    abdomen.castShadow = true;

    // Armoured chitinous dorsal carapace saddle
    const backShell = new THREE.Mesh(new THREE.SphereGeometry(0.25, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), darkScaleMat);
    backShell.scale.set(1.05, 0.72, 1.85);
    backShell.position.set(0, 0.16, 0.06);
    bodyRoot.add(chest, abdomen, backShell);

    // Serrated dorsal bone crest spines running head-to-rump
    for (let s = 0; s < 5; s++) {
      const spine = new THREE.Mesh(new THREE.ConeGeometry(0.036 - s * 0.004, 0.24 - s * 0.026, 7), boneMat);
      spine.position.set(0, 0.34 - s * 0.028, 0.32 - s * 0.15);
      spine.rotation.x = -0.58 - s * 0.06;
      bodyRoot.add(spine);
    }

    // Glowing Escher chem-sacs + brass injector collars strapped along flanks
    [-0.22, 0.22].forEach((vx) => {
      const sac = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.16, 10, 14), toxicGlow);
      sac.rotation.x = Math.PI / 2;
      sac.position.set(vx, 0.17, 0.08);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.01, 8, 16), trimMat);
      collar.position.set(vx, 0.17, 0.08);
      bodyRoot.add(sac, collar);
    });

    // Predatory horned chimeric head + fanged maw
    const headNode = new THREE.Group();
    headNode.position.set(0, 0.18, 0.48);
    bodyRoot.add(headNode);
    rig.headNode = headNode;

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.175, 18, 14), bioFleshMat);
    skull.scale.set(0.95, 0.82, 1.32);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.22), bioFleshMat);
    snout.position.set(0, -0.025, 0.16);
    const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.06, 0.18), darkScaleMat);
    lowerJaw.position.set(0, -0.09, 0.15);
    lowerJaw.rotation.x = 0.22;
    headNode.add(skull, snout, lowerJaw);

    // Swept horns, fangs & glowing toxic eyes
    [-1, 1].forEach((side) => {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.28, 8), boneMat);
      horn.position.set(side * 0.12, 0.13, -0.04);
      horn.rotation.z = side * -0.52;
      horn.rotation.x = -0.62;
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.08, 6), boneMat);
      fang.rotation.x = Math.PI;
      fang.position.set(side * 0.056, -0.08, 0.24);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), toxicGlow);
      eye.position.set(side * 0.088, 0.036, 0.135);
      headNode.add(horn, fang, eye);
    });

    // 4 Splayed Muscular Quadruped Legs with Taloned Paws
    const legSpecs: [number, number, number, number][] = [
      [-0.27, 0.02, 0.26, 0], // Front-left
      [0.27, 0.02, 0.26, 1],  // Front-right
      [-0.24, -0.02, -0.28, 2], // Rear-left
      [0.24, -0.02, -0.28, 3],  // Rear-right
    ];
    legSpecs.forEach(([lx, ly, lz, idx]) => {
      const side = Math.sign(lx);
      const legPivot = new THREE.Group();
      legPivot.position.set(lx, ly, lz);
      bodyRoot.add(legPivot);

      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.24, 10, 14), bioFleshMat);
      upper.position.set(side * 0.04, -0.14, idx < 2 ? 0.03 : -0.04);
      upper.rotation.z = side * 0.26;
      upper.rotation.x = idx < 2 ? -0.18 : 0.24;
      upper.castShadow = true;

      const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.26, 10, 14), darkScaleMat);
      lower.position.set(side * 0.08, -0.38, idx < 2 ? 0.06 : -0.02);
      lower.rotation.x = idx < 2 ? 0.18 : -0.18;
      lower.castShadow = true;

      const paw = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.16), darkScaleMat);
      paw.position.set(side * 0.08, -0.52, idx < 2 ? 0.1 : 0.02);
      legPivot.add(upper, lower, paw);

      for (let c = -1; c <= 1; c++) {
        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.11, 6), boneMat);
        claw.rotation.x = Math.PI / 2 + 0.18;
        claw.position.set(side * 0.08 + c * 0.034, -0.52, (idx < 2 ? 0.18 : 0.1));
        legPivot.add(claw);
      }

      rig.legs.push(legPivot);
    });

    // Lashed Barbed Whip-Tail
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.04, -0.36);
    bodyRoot.add(tailPivot);
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.04, 0.12, -0.22),
      new THREE.Vector3(-0.04, 0.34, -0.38),
      new THREE.Vector3(0, 0.46, -0.22),
    ]);
    const tailMesh = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 22, 0.034, 10, false), darkScaleMat);
    const stinger = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.16, 6), toxicGlow);
    stinger.position.set(0, 0.48, -0.17);
    stinger.rotation.x = Math.PI * 0.42;
    tailPivot.add(tailMesh, stinger);
    rig.tailSegments.push(tailPivot);

    weaponMountRight.position.set(0.3, -0.12, 0.35);
    weaponMountLeft.position.set(-0.3, -0.12, 0.35);
    bodyRoot.add(weaponMountRight, weaponMountLeft);

    return { weaponMountRight, weaponMountLeft, customRig: rig, topHeight: 1.15 };
  }

  // --- NOMAD ARTHROMITE DUNESKUTTLER: 6-Legged Armored Desert Insectoid ---
  const rig = createEmptyCustomRig('insectoid', true);
  rig.baseHoverY = 0.48;

  const amberGlow = getGlowMat(0xf59e0b, 0xd97706, 2.2);
  const chitinMat = new THREE.MeshStandardMaterial({
    color: 0x6c5439,
    roughness: 0.42,
    metalness: 0.24,
  });
  const darkChitinMat = new THREE.MeshStandardMaterial({
    color: 0x35281c,
    roughness: 0.56,
    metalness: 0.28,
  });

  const bodyRoot = new THREE.Group();
  bodyRoot.position.set(0, rig.baseHoverY, 0);
  bodyPivot.add(bodyRoot);
  rig.hoverBody = bodyRoot;

  // Segmented armored thorax & plated bulbous abdomen
  const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.27, 18, 14), chitinMat);
  thorax.scale.set(1.18, 0.78, 1.15);
  thorax.position.set(0, 0.06, 0.12);
  thorax.castShadow = true;

  const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.31, 20, 16), chitinMat);
  abdomen.scale.set(1.08, 0.84, 1.38);
  abdomen.position.set(0, 0.12, -0.3);
  abdomen.castShadow = true;
  bodyRoot.add(thorax, abdomen);

  // Overlapping beveled dorsal carapace plates & sand vents
  for (let p = 0; p < 4; p++) {
    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.29 - p * 0.02, 0.31 - p * 0.02, 0.14, 10, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
      p % 2 === 0 ? armorMat : darkChitinMat
    );
    plate.rotation.x = Math.PI / 2;
    plate.rotation.z = Math.PI;
    plate.position.set(0, 0.24 - p * 0.01, 0.14 - p * 0.19);
    plate.castShadow = true;
    bodyRoot.add(plate);
  }
  // Nomad desert rag shroud & brass tether harness over carapace
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 0.24), clothMat);
  saddle.position.set(0, 0.31, 0.04);
  const harnessRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.016, 8, 20), trimMat);
  harnessRing.position.set(0, 0.14, 0.04);
  bodyRoot.add(saddle, harnessRing);

  // Insectoid armored head + compound amber eyes + twin snapping scythe-mandibles
  const headNode = new THREE.Group();
  headNode.position.set(0, 0.06, 0.42);
  bodyRoot.add(headNode);
  rig.headNode = headNode;

  const headShell = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.28, 8), darkChitinMat);
  headShell.rotation.x = Math.PI / 2;
  headShell.scale.set(1.15, 1.0, 0.72);
  headNode.add(headShell);

  // Compound sensor eye clusters
  [-1, 1].forEach((side) => {
    for (let e = 0; e < 3; e++) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), amberGlow);
      eye.position.set(side * (0.08 + e * 0.026), 0.04 - e * 0.015, 0.06 - e * 0.02);
      headNode.add(eye);
    }
    // Articulated Scythe Mandible
    const mandPivot = new THREE.Group();
    mandPivot.position.set(side * 0.11, -0.02, 0.08);
    headNode.add(mandPivot);

    const mandCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * 0.14, -0.02, 0.16),
      new THREE.Vector3(side * 0.05, -0.04, 0.34),
    ]);
    const mandBlade = new THREE.Mesh(new THREE.TubeGeometry(mandCurve, 16, 0.024, 8, false), boneMat);
    const mandTip = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.11, 6), steelMat);
    mandTip.position.set(side * 0.02, -0.04, 0.38);
    mandTip.rotation.x = Math.PI / 2;
    mandTip.rotation.z = side * 0.42;
    mandPivot.add(mandBlade, mandTip);
    rig.mandibles.push(mandPivot);
  });

  // 6 Jointed Scuttling Insectoid Legs (3 left, 3 right)
  const zOffsets = [0.22, -0.04, -0.3];
  [-1, 1].forEach((side) => {
    zOffsets.forEach((lz, i) => {
      const legPivot = new THREE.Group();
      legPivot.position.set(side * 0.26, 0.02, lz);
      bodyRoot.add(legPivot);

      const femur = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.028, 0.34, 10), darkChitinMat);
      femur.position.set(side * 0.14, 0.06, 0);
      femur.rotation.z = side * -1.18;
      femur.castShadow = true;

      const kneeJoint = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), chitinMat);
      kneeJoint.position.set(side * 0.28, 0.12, 0);

      const tibia = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.56, 8), chitinMat);
      tibia.rotation.x = Math.PI;
      tibia.position.set(side * 0.34, -0.18, i === 0 ? 0.06 : i === 2 ? -0.06 : 0);
      tibia.rotation.z = side * 0.18;
      tibia.castShadow = true;

      legPivot.add(femur, kneeJoint, tibia);
      rig.legs.push(legPivot);
    });
  });

  weaponMountRight.position.set(0.28, 0.02, 0.34);
  weaponMountLeft.position.set(-0.28, 0.02, 0.34);
  bodyRoot.add(weaponMountRight, weaponMountLeft);

  return { weaponMountRight, weaponMountLeft, customRig: rig, topHeight: 1.05 };
}

// ---------------------------------------------------------------------------
// 2. EXPANDED BRUTE CHASSIS UPGRADES (for Humanoid-Frame Brutes)
//    • Orlock Lugger, Corpse Harvester, Genestealer Aberrant,
//      Chaos Spawn Brute, Outcast Mutated Ogryn, Enhanced Sanctioner
// ---------------------------------------------------------------------------
export function applyExpandedBruteChassis(
  bruteVariant: BruteVariantId,
  ctx: CustomAttachContext
): void {
  const { spineGroup, hipsGroup, headMount, leftElbowPivot, rightElbowPivot, shoulderSpan, torsoH, torsoDepth, mats, animatedPivots, customRig } = ctx;
  const { armorMat, darkSteelMat, steelMat, trimMat, boneMat, leatherMat, skinMat, accentMat } = mats;

  const amberGlow = getGlowMat(0xfbbf24, 0xd97706, 2.2);
  const crimsonGlow = getGlowMat(0xef4444, 0xb91c1c, 2.1);
  const warpGlow = getGlowMat(0xc084fc, 0x9333ea, 2.3);
  const blueSiren = getGlowMat(0x3b82f6, 0x1d4ed8, 2.6);

  if (bruteVariant === 'orlock_lugger') {
    // Squat Heavy Industrial Cargo-Servitor: wide armored ammo hopper, roll-bar work-lamps & articulated overhead crane servo-arm!
    const hopper = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.24), armorMat);
    hopper.position.set(0, torsoH * 0.56, -(torsoDepth * 0.58 + 0.14));
    hopper.castShadow = true;
    const hopperLid = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.045, 0.26), darkSteelMat);
    hopperLid.position.set(0, torsoH * 0.74, -(torsoDepth * 0.58 + 0.14));
    // Linked brass shells peeking from hopper side
    for (let s = 0; s < 5; s++) {
      const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.075, 10), trimMat);
      shell.rotation.z = Math.PI / 2;
      shell.position.set(0.2, torsoH * (0.42 + s * 0.06), -(torsoDepth * 0.58 + 0.14));
      spineGroup.add(shell);
    }
    // Overhead roll-bar with twin amber industrial work-lamps
    const rollBar = new THREE.Mesh(new THREE.TorusGeometry(shoulderSpan * 0.88, 0.022, 10, 22, Math.PI), darkSteelMat);
    rollBar.position.set(0, torsoH * 0.94, -0.04);
    [-1, 1].forEach((side) => {
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 0.07, 14), darkSteelMat);
      lamp.rotation.x = Math.PI / 2;
      lamp.position.set(side * (shoulderSpan * 0.58), torsoH * 1.28, 0.02);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), amberGlow);
      bulb.position.set(side * (shoulderSpan * 0.58), torsoH * 1.28, 0.06);
      spineGroup.add(lamp, bulb);
    });
    // Articulated overhead crane servo-arm
    const cranePivot = new THREE.Group();
    cranePivot.position.set(-shoulderSpan * 0.55, torsoH * 0.92, -(torsoDepth * 0.52 + 0.08));
    const craneBoom = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.44, 0.065), trimMat);
    craneBoom.position.set(0, 0.22, 0.06);
    craneBoom.rotation.x = 0.34;
    const craneFore = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.32, 0.055), steelMat);
    craneFore.position.set(0, 0.42, 0.26);
    craneFore.rotation.x = 1.28;
    const clawL = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.13, 6), darkSteelMat);
    clawL.position.set(-0.04, 0.38, 0.42);
    clawL.rotation.x = Math.PI / 2;
    const clawR = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.13, 6), darkSteelMat);
    clawR.position.set(0.04, 0.38, 0.42);
    clawR.rotation.x = Math.PI / 2;
    cranePivot.add(craneBoom, craneFore, clawL, clawR);
    spineGroup.add(hopper, hopperLid, rollBar, cranePivot);
    animatedPivots.push(cranePivot);
    customRig.servoArms.push(cranePivot);
    // Industrial visor mask
    const mask = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.06), darkSteelMat);
    mask.position.set(0, 0.01, 0.12);
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.028, 0.024), amberGlow);
    lens.position.set(0, 0.02, 0.15);
    headMount.add(mask, lens);
  } else if (bruteVariant === 'sanctioner') {
    // Enhanced Enforcer Sanctioner Dreadnought: shoulder siren/floodlight bar & hydraulic chest core!
    const sirenBar = new THREE.Mesh(new THREE.BoxGeometry(shoulderSpan * 1.48, 0.045, 0.08), darkSteelMat);
    sirenBar.position.set(0, torsoH * 1.18, -0.02);
    const sirenRed = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.06, 12), crimsonGlow);
    sirenRed.position.set(-shoulderSpan * 0.56, torsoH * 1.24, -0.02);
    const sirenBlue = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.06, 12), blueSiren);
    sirenBlue.position.set(shoulderSpan * 0.56, torsoH * 1.24, -0.02);
    const pistonCore = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.18, 14), steelMat);
    pistonCore.position.set(0, torsoH * 0.36, torsoDepth * 0.56);
    spineGroup.add(sirenBar, sirenRed, sirenBlue, pistonCore);
  } else if (bruteVariant === 'corpse_harvester') {
    // Corpse Grinder Harvester: Twin back-mounted crimson gore-tanks, spiked butcher rack & hanging meat hooks!
    [-0.12, 0.12].forEach((tx) => {
      const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.24, 12, 16), crimsonGlow);
      tank.position.set(tx, torsoH * 0.62, -(torsoDepth * 0.58 + 0.1));
      const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.04, 14), darkSteelMat);
      capTop.position.set(tx, torsoH * 0.78, -(torsoDepth * 0.58 + 0.1));
      const capBot = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.04, 14), darkSteelMat);
      capBot.position.set(tx, torsoH * 0.46, -(torsoDepth * 0.58 + 0.1));
      spineGroup.add(tank, capTop, capBot);
    });
    // Overhead iron butcher trophy rack with hanging hooks
    const rackBar = new THREE.Mesh(new THREE.BoxGeometry(shoulderSpan * 1.55, 0.035, 0.04), darkSteelMat);
    rackBar.position.set(0, torsoH * 1.22, -(torsoDepth * 0.56 + 0.06));
    [-1, 0, 1].forEach((idx) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.34, 8), darkSteelMat);
      post.position.set(idx * shoulderSpan * 0.58, torsoH * 1.04, -(torsoDepth * 0.56 + 0.06));
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.008, 8, 14, Math.PI * 1.3), steelMat);
      hook.position.set(idx * shoulderSpan * 0.42, torsoH * 1.14, -(torsoDepth * 0.56 + 0.06));
      spineGroup.add(post, hook);
    });
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.03), leatherMat);
    apron.position.set(0, -0.06, 0.16);
    hipsGroup.add(apron);
    spineGroup.add(rackBar);
    // Horned butcher skull helm
    const helm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.16), darkSteelMat);
    helm.position.set(0, 0.02, 0.04);
    [-1, 1].forEach((side) => {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.22, 8), boneMat);
      horn.position.set(side * 0.11, 0.13, 0.02);
      horn.rotation.z = side * -0.46;
      headMount.add(horn);
    });
    headMount.add(helm);
  } else if (bruteVariant === 'genestealer_aberrant') {
    // Genestealer Aberrant: bulbous ridged xeno brow, chitin spine-plates & massive industrial power-pick mutation!
    for (let r = 0; r < 4; r++) {
      const ridge = new THREE.Mesh(new THREE.TorusGeometry(0.12 - r * 0.012, 0.018, 8, 16, Math.PI), boneMat);
      ridge.position.set(0, 0.06 + r * 0.022, 0.05 - r * 0.032);
      ridge.rotation.x = -0.35;
      headMount.add(ridge);
    }
    for (let s = 0; s < 4; s++) {
      const spinePlate = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.16, 6), boneMat);
      spinePlate.position.set(0, torsoH * (0.86 - s * 0.17), -(torsoDepth * 0.52 + 0.05));
      spinePlate.rotation.x = -0.95;
      spineGroup.add(spinePlate);
    }
    // Mining hazard backpack lamp
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.14), darkSteelMat);
    pack.position.set(0, torsoH * 0.58, -(torsoDepth * 0.54 + 0.07));
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 10), amberGlow);
    lamp.position.set(0.13, torsoH * 0.88, 0.02);
    spineGroup.add(pack, lamp);
  } else if (bruteVariant === 'chaos_spawn_brute') {
    // Chaos Spawn Brute: writhing curved warp tentacles, jagged chaos spines & eldritch eye-nodes!
    for (let t = 0; t < 4; t++) {
      const side = t % 2 === 0 ? -1 : 1;
      const tier = Math.floor(t / 2);
      const tentPivot = new THREE.Group();
      tentPivot.position.set(side * (shoulderSpan * 0.65), torsoH * (0.88 - tier * 0.22), -(torsoDepth * 0.48));
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * 0.2, 0.16, -0.14),
        new THREE.Vector3(side * 0.34, 0.24, 0.08),
        new THREE.Vector3(side * 0.24, 0.1, 0.26),
      ]);
      const tent = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.032 - tier * 0.005, 8, false), skinMat);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.12, 6), warpGlow);
      tip.position.set(side * 0.24, 0.1, 0.28);
      tip.rotation.x = Math.PI / 2;
      tentPivot.add(tent, tip);
      spineGroup.add(tentPivot);
      animatedPivots.push(tentPivot);
      customRig.tentacles.push(tentPivot);
    }
    // Glowing eldritch eyes & jagged dorsal warp spines
    for (let e = 0; e < 3; e++) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), warpGlow);
      eye.position.set((e - 1) * 0.11, torsoH * (0.64 + (e % 2) * 0.12), torsoDepth * 0.62);
      spineGroup.add(eye);
    }
    const warpCrown = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.24, 6), boneMat);
    warpCrown.position.set(0.06, 0.16, 0.02);
    warpCrown.rotation.z = -0.35;
    headMount.add(warpCrown);
    // Mutated pincer arm on left forearm
    const clawMass = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 1), skinMat);
    clawMass.position.set(0, -0.3, 0.02);
    const pincerA = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.24, 6), boneMat);
    pincerA.rotation.x = Math.PI;
    pincerA.position.set(-0.04, -0.44, 0.04);
    const pincerB = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.24, 6), boneMat);
    pincerB.rotation.x = Math.PI;
    pincerB.position.set(0.04, -0.44, 0.04);
    leftElbowPivot.add(clawMass, pincerA, pincerB);
  } else if (bruteVariant === 'outcast_mutated_ogryn') {
    // Outcast Mutated Ogryn: asymmetric oversized mutating claw-arm, jagged bone spurs, broken shackles & glowing warp veins!
    // Massive oversized mutated left claw-arm
    const bloatUpper = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 12), skinMat);
    bloatUpper.scale.set(1.1, 1.45, 1.1);
    bloatUpper.position.set(0, -0.18, 0);
    const megaClawHand = new THREE.Mesh(new THREE.DodecahedronGeometry(0.135, 1), skinMat);
    megaClawHand.position.set(0, -0.34, 0.03);
    leftElbowPivot.add(bloatUpper, megaClawHand);
    for (let c = -1; c <= 1; c++) {
      const talon = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.22, 6), boneMat);
      talon.rotation.x = Math.PI + 0.14;
      talon.position.set(c * 0.046, -0.48, 0.06);
      leftElbowPivot.add(talon);
    }
    // Broken iron wrist shackles + dangling chain links on right wrist
    const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.016, 8, 16), darkSteelMat);
    shackle.rotation.x = Math.PI / 2;
    shackle.position.set(0, -0.26, 0);
    rightElbowPivot.add(shackle);
    for (let k = 0; k < 3; k++) {
      const link = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.007, 6, 12), steelMat);
      link.position.set(0.07, -0.31 - k * 0.04, 0);
      link.rotation.y = k % 2 === 0 ? 0 : Math.PI / 2;
      rightElbowPivot.add(link);
    }
    // Jagged shoulder bone spurs & glowing warp veins across chest
    [-1, 1].forEach((side) => {
      for (let s = 0; s < 2; s++) {
        const spur = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.24 - s * 0.05, 7), boneMat);
        spur.position.set(side * (shoulderSpan * 0.88), torsoH * (0.95 - s * 0.16), 0);
        spur.rotation.z = side * -(0.45 + s * 0.32);
        spineGroup.add(spur);
      }
      const vein = new THREE.Mesh(new THREE.BoxGeometry(0.024, torsoH * 0.56, 0.024), warpGlow);
      vein.position.set(side * 0.08, torsoH * 0.56, torsoDepth * 0.56);
      vein.rotation.z = side * 0.28;
      spineGroup.add(vein);
    });
    const browHorn = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.16, 6), boneMat);
    browHorn.position.set(-0.07, 0.14, 0.04);
    browHorn.rotation.z = 0.42;
    headMount.add(browHorn);
    void accentMat;
  }
}

// ---------------------------------------------------------------------------
// 3. ALL 21 HOUSE FIGHTER VARIANT 3D VISUAL RIGS
// ---------------------------------------------------------------------------
export function applyFighterVariantVisuals(
  variantId: FighterVariantId,
  ctx: CustomAttachContext
): void {
  const {
    bodyPivot,
    spineGroup,
    headMount,
    leftElbowPivot,
    rightElbowPivot,
    shoulderSpan,
    hipSpan,
    torsoH,
    torsoDepth,
    shoulderScale,
    mats,
    animatedPivots,
    customRig,
  } = ctx;
  const { armorMat, darkSteelMat, steelMat, trimMat, clothMat, flowingClothMat, boneMat, accentMat, cawdorFlameMat, hoodGeo, tatteredStripGeo, respiratorGeo } = mats;

  const cyanGlow = getGlowMat(0x22d3ee, 0x0891b2, 2.2);
  const toxicGlow = getGlowMat(0x4ade80, 0x16a34a, 2.3);
  const amberGlow = getGlowMat(0xfbbf24, 0xd97706, 2.2);
  const violetGlow = getGlowMat(0xc084fc, 0x7c3aed, 2.3);
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    roughness: 0.22,
    metalness: 0.92,
  });

  if (variantId === 'vansaar_neotek') {
    // Van Saar Neotek: Sculpted floating Grav-Cutter hoverboard under boots!
    const boardGroup = new THREE.Group();
    boardGroup.position.set(0, 0.04, 0);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.044, 0.56), armorMat);
    deck.position.set(0, 0, 0.04);
    deck.castShadow = true;
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.28, 6), armorMat);
    nose.scale.set(1.15, 1.0, 0.24);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 0, 0.39);
    const underRing = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.02, 10, 28), cyanGlow);
    underRing.rotation.x = Math.PI / 2;
    underRing.position.set(0, -0.025, 0.04);
    boardGroup.add(deck, nose, underRing);
    [-1, 1].forEach((side) => {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.024, 0.32), darkSteelMat);
      fin.position.set(side * 0.26, 0.02, 0.14);
      fin.rotation.y = side * -0.34;
      fin.rotation.z = side * 0.22;
      const finGlow = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.014, 0.024), cyanGlow);
      finGlow.position.set(side * 0.26, 0.028, 0.28);
      finGlow.rotation.y = side * -0.34;
      const clamp = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.01, 8, 16, Math.PI), trimMat);
      clamp.position.set(side * hipSpan, 0.028, 0.02);
      const jet = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.14, 12), cyanGlow);
      jet.rotation.x = Math.PI;
      jet.position.set(side * 0.13, -0.06, -0.14);
      boardGroup.add(fin, finGlow, clamp, jet);
      customRig.flames.push(jet);
    });
    bodyPivot.add(boardGroup);
    animatedPivots.push(boardGroup);
    customRig.primaryKind = 'hoverboard';
    customRig.hoverRings.push(underRing);
  } else if (variantId === 'orlock_wrecker') {
    // Orlock Wrecker: Twin angled Jump Boosters with glowing amber exhaust cones!
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.1), darkSteelMat);
    frame.position.set(0, torsoH * 0.64, -(torsoDepth * 0.84 + 0.05));
    spineGroup.add(frame);
    [-1, 1].forEach((side) => {
      const tx = side * 0.145;
      const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.27, 10, 18), armorMat);
      tank.position.set(tx, torsoH * 0.68, -(torsoDepth * 0.86 + 0.1));
      tank.rotation.set(0.28, 0, side * -0.18);
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.056, 0.09, 14), steelMat);
      nozzle.position.set(tx * 1.12, torsoH * 0.32, -(torsoDepth * 0.86 + 0.15));
      nozzle.rotation.set(0.28, 0, side * -0.18);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.2, 14), amberGlow);
      flame.rotation.x = Math.PI + 0.28;
      flame.position.set(tx * 1.16, torsoH * 0.08, -(torsoDepth * 0.86 + 0.19));
      spineGroup.add(tank, nozzle, flame);
      animatedPivots.push(flame);
      customRig.flames.push(flame);
    });
    customRig.primaryKind = 'jump_pack';
  } else if (variantId === 'escher_death_maiden') {
    // Death Maiden: Alchemical skull half-mask, tattered funeral shroud & glowing emerald venom gauntlet claws!
    const skullMask = new THREE.Mesh(respiratorGeo, boneMat);
    skullMask.scale.set(1.08, 1.1, 1.08);
    skullMask.position.set(0, -0.044, 0.108);
    const deathCrown = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.012, 8, 18), boneMat);
    deathCrown.rotation.x = Math.PI / 2 - 0.15;
    deathCrown.position.set(0, 0.1, 0);
    headMount.add(skullMask, deathCrown);

    // Trailing funeral shroud ribbons behind shoulders
    [-0.12, 0, 0.12].forEach((rx) => {
      const shroud = new THREE.Mesh(tatteredStripGeo, flowingClothMat);
      shroud.scale.set(0.11, 0.56, 0.85);
      shroud.position.set(rx, torsoH * 0.86, -(torsoDepth * 0.84 + 0.05));
      spineGroup.add(shroud);
    });
    // Glowing venom vials on forearms
    [leftElbowPivot, rightElbowPivot].forEach((elbow) => {
      const vial = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.14, 10), toxicGlow);
      vial.position.set(0, -0.16, 0.052);
      elbow.add(vial);
    });
  } else if (variantId === 'escher_matriarch') {
    // Escher Matriarch: Towering feathered noble crest & ornate shoulder cape!
    for (let f = 0; f < 3; f++) {
      const feather = new THREE.Mesh(new THREE.ConeGeometry(0.032 - f * 0.005, 0.3 - f * 0.04, 7), f === 0 ? accentMat : goldMat);
      feather.position.set((f - 1) * 0.035, 0.22 - f * 0.02, -0.04 - f * 0.03);
      feather.rotation.x = -0.35 - f * 0.12;
      headMount.add(feather);
    }
    const mantle = new THREE.Mesh(new THREE.CylinderGeometry(shoulderSpan * 0.88, shoulderSpan * 1.15, 0.14, 14, 1, true, Math.PI * 0.55, Math.PI * 0.9), flowingClothMat);
    mantle.position.set(0, torsoH * 0.9, -0.02);
    spineGroup.add(mantle);
  } else if (variantId === 'goliath_stimmer') {
    // Goliath Stimmer: Oversized dual back chem-stimm tanks feeding glowing tubes into forearms + spiked jaw rebreather!
    [-0.12, 0.12].forEach((tx) => {
      const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.24, 10, 16), amberGlow);
      tank.position.set(tx, torsoH * 0.66, -(torsoDepth * 0.78 + 0.08));
      const frame = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.012, 8, 16), darkSteelMat);
      frame.rotation.x = Math.PI / 2;
      frame.position.set(tx, torsoH * 0.66, -(torsoDepth * 0.78 + 0.08));
      const hose = new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(tx, torsoH * 0.84, -(torsoDepth * 0.78 + 0.08)),
            new THREE.Vector3(tx * 1.65, torsoH * 0.98, 0),
            new THREE.Vector3(tx * 1.8, torsoH * 0.76, 0.06),
          ]),
          14,
          0.015,
          8,
          false
        ),
        darkSteelMat
      );
      spineGroup.add(tank, frame, hose);
    });
    const jawGuard = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.075, 0.07), darkSteelMat);
    jawGuard.position.set(0, -0.055, 0.108);
    headMount.add(jawGuard);
  } else if (variantId === 'vansaar_archeotek') {
    // Van Saar Archeotek: Spider-like dorsal servo-rig + holographic multi-lens ocular crown!
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.24, 14), armorMat);
    core.position.set(0, torsoH * 0.62, -(torsoDepth * 0.8 + 0.08));
    const coreGlow = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), cyanGlow);
    coreGlow.position.set(0, torsoH * 0.62, -(torsoDepth * 0.8 + 0.14));
    spineGroup.add(core, coreGlow);
    [-1, 1].forEach((side) => {
      const armPivot = new THREE.Group();
      armPivot.position.set(side * 0.12, torsoH * 0.86, -(torsoDepth * 0.78 + 0.08));
      const segA = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.28, 10), steelMat);
      segA.position.set(side * 0.1, 0.14, 0.02);
      segA.rotation.z = side * -0.58;
      const segB = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.26, 10), darkSteelMat);
      segB.position.set(side * 0.18, 0.24, 0.16);
      segB.rotation.x = 0.85;
      const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 1), cyanGlow);
      tip.position.set(side * 0.18, 0.2, 0.29);
      armPivot.add(segA, segB, tip);
      spineGroup.add(armPivot);
      animatedPivots.push(armPivot);
      customRig.servoArms.push(armPivot);
    });
    const occHalo = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.012, 8, 22), cyanGlow);
    occHalo.rotation.x = Math.PI / 2;
    occHalo.position.set(0, 0.085, 0.01);
    headMount.add(occHalo);
  } else if (variantId === 'orlock_arms_master') {
    // Orlock Arms Master: Heavy studded road-captain mantle + draped chest chain!
    const mantle = new THREE.Mesh(
      new THREE.CylinderGeometry(shoulderSpan * 0.96, shoulderSpan * 1.18, 0.16, 12, 1, true),
      darkSteelMat
    );
    mantle.position.set(0, torsoH * 0.88, 0);
    for (let s = 0; s < 6; s++) {
      const ang = (s / 6) * Math.PI * 2;
      const stud = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.045, 6), steelMat);
      stud.position.set(Math.cos(ang) * shoulderSpan * 1.05, torsoH * 0.92, Math.sin(ang) * shoulderSpan * 0.65);
      stud.rotation.z = -Math.cos(ang) * 0.7;
      spineGroup.add(stud);
    }
    const chestChain = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.015, 8, 20, Math.PI), steelMat);
    chestChain.position.set(0, torsoH * 0.72, torsoDepth * 0.76);
    chestChain.rotation.z = Math.PI;
    spineGroup.add(mantle, chestChain);
  } else if (variantId === 'delaque_nacht_ghul') {
    // Delaque Nacht-Ghul: Deep shadow assassin cowl, serpent crest & twin dorsal sheaths!
    const cowl = new THREE.Mesh(hoodGeo, clothMat);
    cowl.scale.set(1.1, 1.12, 1.14);
    cowl.position.set(0, 0.015, -0.01);
    const visorSlit = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.025), cyanGlow);
    visorSlit.position.set(0, 0.025, 0.125);
    headMount.add(cowl, visorSlit);
    [-1, 1].forEach((side) => {
      const sheath = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.48, 0.042), darkSteelMat);
      sheath.position.set(side * 0.06, torsoH * 0.74, -(torsoDepth * 0.82 + 0.05));
      sheath.rotation.z = side * -0.46;
      const wisp = new THREE.Mesh(tatteredStripGeo, flowingClothMat);
      wisp.scale.set(0.08, 0.42, 0.8);
      wisp.position.set(side * shoulderSpan * 0.65, torsoH * 0.86, -(torsoDepth * 0.82 + 0.07));
      spineGroup.add(sheath, wisp);
    });
  } else if (variantId === 'delaque_psy_gheist') {
    // Delaque Psy-Gheist: Floating psychoteric neural collar & glowing cyan/violet halo!
    const psyRing = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.014, 10, 32), violetGlow);
    psyRing.position.set(0, torsoH * 1.48, -0.06);
    spineGroup.add(psyRing);
    animatedPivots.push(psyRing);
    customRig.auraRings.push(psyRing);
    [-1, 1].forEach((side) => {
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.3, 10), trimMat);
      pylon.position.set(side * 0.13, torsoH * 1.2, -(torsoDepth * 0.66));
      pylon.rotation.z = side * -0.2;
      spineGroup.add(pylon);
    });
  } else if (variantId === 'cawdor_redemptionist_priest') {
    // Redemptionist Priest: Tall pointed executioner cowl & flaming iron overhead brazier!
    const pointedCowl = new THREE.Mesh(new THREE.ConeGeometry(0.135, 0.36, 12), clothMat);
    pointedCowl.position.set(0, 0.14, -0.01);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.056, 0.065, 12), darkSteelMat);
    cup.position.set(0, 0.34, -0.01);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.18, 12), cawdorFlameMat);
    flame.position.set(0, 0.45, -0.01);
    headMount.add(pointedCowl, cup, flame);
    animatedPivots.push(flame);
    customRig.flames.push(flame);
  } else if (variantId === 'cawdor_deacon') {
    // Cawdor Deacon: Heavy iron cathedral reliquary backpack with votive candles!
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.32, 0.14), darkSteelMat);
    box.position.set(0, torsoH * 0.66, -(torsoDepth * 0.8 + 0.08));
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.016, 8, 18, Math.PI), trimMat);
    arch.position.set(0, torsoH * 0.84, -(torsoDepth * 0.8 + 0.08));
    spineGroup.add(box, arch);
    [-0.08, 0, 0.08].forEach((cx) => {
      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.1, 8), boneMat);
      candle.position.set(cx, torsoH * 0.96, -(torsoDepth * 0.8 + 0.08));
      const wick = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.045, 6), cawdorFlameMat);
      wick.position.set(cx, torsoH * 1.04, -(torsoDepth * 0.8 + 0.08));
      spineGroup.add(candle, wick);
    });
  } else if (variantId === 'enforcer_subjugator_sergeant' || variantId === 'enforcer_subjugator_patrolman') {
    // Enforcer Subjugators: Double-layered slab riot pauldrons, armored gorget & crested precinct helmet!
    const isSgt = variantId === 'enforcer_subjugator_sergeant';
    const gorget = new THREE.Mesh(
      new THREE.CylinderGeometry(0.165 * shoulderScale, 0.195 * shoulderScale, 0.13, 14, 1, true, Math.PI * 0.2, Math.PI * 1.6),
      armorMat
    );
    gorget.position.set(0, torsoH * 1.06, -0.01);
    spineGroup.add(gorget);
    [-1, 1].forEach((side) => {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 0.22), armorMat);
      slab.position.set(side * (shoulderSpan * 1.04), torsoH * 0.86, 0);
      slab.rotation.z = side * -0.22;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.032, 0.23), trimMat);
      trim.position.set(side * (shoulderSpan * 1.04), torsoH * 0.94, 0);
      trim.rotation.z = side * -0.22;
      spineGroup.add(slab, trim);
    });
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.095, 0.2), isSgt ? goldMat : trimMat);
    crest.position.set(0, 0.155, -0.01);
    headMount.add(crest);
    if (isSgt) {
      const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.055, 10), cyanGlow);
      beacon.position.set(0.12, torsoH * 1.18, -0.08);
      spineGroup.add(beacon);
    }
  } else if (variantId === 'corpse_initiate') {
    // Corpse Grinder Initiate: Riveted compact skull-welding mask & bone-trimmed scout straps!
    const mask = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.04), boneMat);
    mask.position.set(0, 0.01, 0.12);
    const eyeSlit = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.02, 0.046), accentMat);
    eyeSlit.position.set(0, 0.02, 0.124);
    headMount.add(mask, eyeSlit);
  } else if (variantId === 'nomad_stormcaller') {
    // Ash Waste Nomad Stormcaller: Tall weather-vane storm staff & crackling storm crystal!
    const sz = -(torsoDepth * 0.84 + 0.09);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.82, 10), boneMat);
    pole.position.set(-0.1, torsoH * 1.54, sz);
    const vane = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.025, 0.045), trimMat);
    vane.position.set(-0.1, torsoH * 2.15, sz);
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 1), cyanGlow);
    crystal.position.set(-0.1, torsoH * 2.28, sz);
    spineGroup.add(pole, vane, crystal);
    animatedPivots.push(crystal);
    customRig.orbitNodes.push(crystal);
  } else if (variantId === 'squat_exo_master') {
    // Squat Exo-Master: Heavy domed Exo-Suit roll-cage hood & twin bright amber miner headlamps!
    const exoHood = new THREE.Mesh(
      new THREE.SphereGeometry(shoulderSpan * 0.92, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.55),
      armorMat
    );
    exoHood.position.set(0, torsoH * 0.96, -0.02);
    spineGroup.add(exoHood);
    [-1, 1].forEach((side) => {
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.065, 12), darkSteelMat);
      lamp.rotation.x = Math.PI / 2;
      lamp.position.set(side * (shoulderSpan * 0.62), torsoH * 1.24, 0.08);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 10), amberGlow);
      bulb.position.set(side * (shoulderSpan * 0.62), torsoH * 1.24, 0.115);
      spineGroup.add(lamp, bulb);
    });
  } else if (variantId === 'spyrer_sovereign') {
    // Spyrer Sovereign: Twin gilded back-vanes, royal crown crest & gilded high-gloss rig accents!
    [-1, 1].forEach((side) => {
      const vane = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.56, 0.16), goldMat);
      vane.position.set(side * 0.18, torsoH * 1.18, -(torsoDepth * 0.8 + 0.09));
      vane.rotation.z = side * -0.34;
      vane.rotation.y = side * 0.25;
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.52, 0.03), cyanGlow);
      edge.position.set(side * 0.24, torsoH * 1.22, -(torsoDepth * 0.8 + 0.14));
      edge.rotation.z = side * -0.34;
      spineGroup.add(vane, edge);
    });
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.015, 8, 20), goldMat);
    crown.rotation.x = Math.PI / 2;
    crown.position.set(0, 0.13, 0);
    const spireFin = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.16, 6), goldMat);
    spireFin.position.set(0, 0.22, 0.04);
    headMount.add(crown, spireFin);
  } else if (variantId === 'gsc_alpha' || variantId === 'gsc_adept') {
    // GSC Alpha & Adept: Prominent ridged xeno brow; psychic halo for Adept, armored alpha crest for Alpha
    for (let r = 0; r < 3; r++) {
      const ridge = new THREE.Mesh(new THREE.TorusGeometry(0.115 - r * 0.01, 0.014, 8, 16, Math.PI), boneMat);
      ridge.position.set(0, 0.06 + r * 0.02, 0.04 - r * 0.03);
      ridge.rotation.x = -0.3;
      headMount.add(ridge);
    }
    if (variantId === 'gsc_adept') {
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.016, 10, 28), violetGlow);
      halo.position.set(0, torsoH * 1.48, -0.07);
      spineGroup.add(halo);
      animatedPivots.push(halo);
      customRig.auraRings.push(halo);
    } else {
      const iconPole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.54, 10), darkSteelMat);
      iconPole.position.set(0, torsoH * 1.38, -(torsoDepth * 0.82 + 0.07));
      const iconRing = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.016, 8, 18, Math.PI * 1.4), trimMat);
      iconRing.position.set(0, torsoH * 1.88, -(torsoDepth * 0.82 + 0.07));
      spineGroup.add(iconPole, iconRing);
    }
  } else if (variantId === 'chaos_witch') {
    // Chaos Witch: Floating spiked iron warp-crown & hovering violet ritual foci!
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.016, 8, 22), darkSteelMat);
    crown.rotation.x = Math.PI / 2;
    crown.position.set(0, 0.16, 0);
    for (let s = 0; s < 6; s++) {
      const ang = (s / 6) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.09, 6), violetGlow);
      spike.position.set(Math.cos(ang) * 0.15, 0.21, Math.sin(ang) * 0.15);
      headMount.add(spike);
    }
    headMount.add(crown);
    [-1, 1].forEach((side) => {
      const focus = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 1), violetGlow);
      focus.position.set(side * (shoulderSpan * 1.25), torsoH * 1.12, 0.04);
      spineGroup.add(focus);
      animatedPivots.push(focus);
      customRig.orbitNodes.push(focus);
    });
  } else if (variantId === 'outcast_wyrd') {
    // Outcast Wyrd: Tattered psychic hood & crackling floating warp-orb!
    const hood = new THREE.Mesh(hoodGeo, clothMat);
    hood.scale.set(1.08, 1.1, 1.12);
    hood.position.set(0, 0.015, -0.01);
    headMount.add(hood);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 12), cyanGlow);
    orb.position.set(shoulderSpan * 1.18, torsoH * 1.18, 0.1);
    const orbRing = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.01, 8, 20), violetGlow);
    orbRing.position.copy(orb.position);
    spineGroup.add(orb, orbRing);
    animatedPivots.push(orb, orbRing);
    customRig.orbitNodes.push(orb);
    customRig.auraRings.push(orbRing);
  }
}

// ---------------------------------------------------------------------------
// 4. SIGNATURE 3D HERO FLAIR FOR ALL 12 DRAMATIS PERSONAE LEGENDS
// ---------------------------------------------------------------------------
export function applyDramatisLegendVisuals(
  dramatisId: DramatisPersonaeId,
  ctx: CustomAttachContext
): void {
  const { spineGroup, hipsGroup, headMount, shoulderSpan, torsoH, torsoDepth, mats, animatedPivots, customRig } = ctx;
  const { armorMat, darkSteelMat, steelMat, trimMat, leatherMat, clothMat, flowingClothMat, boneMat, accentMat } = mats;

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.22,
    metalness: 0.92,
  });
  const crimsonMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    roughness: 0.65,
    metalness: 0.12,
  });
  const tealGlow = getGlowMat(0x2dd4bf, 0x0d9488, 2.2);
  const redGlow = getGlowMat(0xef4444, 0xdc2626, 2.3);
  const violetGlow = getGlowMat(0xc084fc, 0x7c3aed, 2.3);
  const amberGlow = getGlowMat(0xfbbf24, 0xd97706, 2.2);

  if (dramatisId === 'kal_jerico') {
    // High-collared crimson spire coat lapels + ornate golden belt buckle (supplements hat/plume)
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.165, 0.185, 0.13, 14, 1, true, Math.PI * 0.25, Math.PI * 1.5),
      crimsonMat
    );
    collar.position.set(0, torsoH * 1.04, -0.01);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.035), goldMat);
    buckle.position.set(0, 0.02, torsoDepth * 0.88);
    spineGroup.add(collar);
    hipsGroup.add(buckle);
  } else if (dramatisId === 'mad_donna') {
    // Twin-crest noble mohawk trim + gilded corsetry pauldrons
    const crestSub = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.2, 0.22), goldMat);
    crestSub.position.set(0.034, 0.18, -0.02);
    crestSub.rotation.z = -0.18;
    headMount.add(crestSub);
    [-1, 1].forEach((side) => {
      const epaulette = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.032, 0.15), goldMat);
      epaulette.position.set(side * (shoulderSpan * 0.96), torsoH * 0.94, 0);
      epaulette.rotation.z = side * -0.18;
      spineGroup.add(epaulette);
    });
  } else if (dramatisId === 'krotos_hark') {
    // Heavy scorched iron collar + scarred faceplate + industrial shoulder chain
    const ironCollar = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.034, 10, 20), darkSteelMat);
    ironCollar.rotation.x = Math.PI / 2;
    ironCollar.position.set(0, torsoH * 0.98, 0);
    const faceplate = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.11, 0.05), steelMat);
    faceplate.position.set(0, -0.01, 0.118);
    const chain = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.016, 8, 18), steelMat);
    chain.position.set(shoulderSpan * 0.72, torsoH * 0.86, 0.02);
    chain.rotation.y = Math.PI / 2;
    spineGroup.add(ironCollar, chain);
    headMount.add(faceplate);
  } else if (dramatisId === 'yar_umbra') {
    // Twin crossed back-sheathed blades + crimson sniper monocular
    const redLens = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.045, 12), redGlow);
    redLens.rotation.x = Math.PI / 2;
    redLens.position.set(-0.042, 0.026, 0.13);
    headMount.add(redLens);
    [-1, 1].forEach((side) => {
      const bladeSheath = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.52, 0.044), darkSteelMat);
      bladeSheath.position.set(side * 0.05, torsoH * 0.72, -(torsoDepth * 0.82 + 0.06));
      bladeSheath.rotation.z = side * -0.42;
      spineGroup.add(bladeSheath);
    });
  } else if (dramatisId === 'gor_half_horn') {
    // Furred bounty-hunter mantle & spiked brass collar (supplements full + broken horn)
    const furMantle = new THREE.Mesh(new THREE.TorusGeometry(shoulderSpan * 0.92, 0.065, 10, 20), leatherMat);
    furMantle.rotation.x = Math.PI / 2;
    furMantle.scale.set(1.12, 0.78, 1);
    furMantle.position.set(0, torsoH * 0.92, -0.01);
    const brassCollar = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.022, 8, 18), goldMat);
    brassCollar.rotation.x = Math.PI / 2;
    brassCollar.position.set(0, torsoH * 1.0, 0);
    spineGroup.add(furMantle, brassCollar);
  } else if (dramatisId === 'eyros_slagmyst') {
    // Glass-domed dorsal chem-tank backpack + glowing teal vials + rebreather helm
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 14), tealGlow);
    dome.position.set(0, torsoH * 0.76, -(torsoDepth * 0.8 + 0.1));
    const cage = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.014, 8, 18), trimMat);
    cage.position.set(0, torsoH * 0.76, -(torsoDepth * 0.8 + 0.1));
    spineGroup.add(dome, cage);
    const rebreather = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.075, 14), darkSteelMat);
    rebreather.rotation.x = Math.PI / 2;
    rebreather.position.set(0, -0.04, 0.125);
    headMount.add(rebreather);
  } else if (dramatisId === 'scabs') {
    // Scabs: Ragged mutie hood, mismatched oversized brass goggles & scrap pouches!
    const raggedHood = new THREE.Mesh(mats.hoodGeo, clothMat);
    raggedHood.scale.set(1.08, 1.08, 1.1);
    raggedHood.position.set(0, 0.01, -0.01);
    const goggleL = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.038, 0.05, 14), trimMat);
    goggleL.rotation.x = Math.PI / 2;
    goggleL.position.set(-0.048, 0.032, 0.12);
    const goggleR = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.055, 14), steelMat);
    goggleR.rotation.x = Math.PI / 2;
    goggleR.position.set(0.046, 0.024, 0.124);
    const lensL = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), amberGlow);
    lensL.position.set(-0.048, 0.032, 0.146);
    const lensR = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), tealGlow);
    lensR.position.set(0.046, 0.024, 0.152);
    headMount.add(raggedHood, goggleL, goggleR, lensL, lensR);
    [-0.14, 0.14].forEach((px) => {
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.065), leatherMat);
      pouch.position.set(px, -0.04, 0.11);
      hipsGroup.add(pouch);
    });
  } else if (dramatisId === 'belladonna') {
    // Belladonna: Noble half-mask, gilded spear-crest hairpin & sweeping aristocratic cloak!
    const mask = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.065, 0.042), goldMat);
    mask.position.set(0, 0.028, 0.118);
    const crestPin = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.24, 6), goldMat);
    crestPin.position.set(0, 0.19, -0.02);
    crestPin.rotation.x = -0.35;
    headMount.add(mask, crestPin);
    const cape = new THREE.Mesh(mats.tatteredStripGeo, flowingClothMat);
    cape.scale.set(0.32, 0.68, 0.85);
    cape.position.set(0, torsoH * 0.9, -(torsoDepth * 0.82 + 0.06));
    spineGroup.add(cape);
  } else if (dramatisId === 'baertrum_arturos') {
    // Baertrum Arturos III: Ornate brass bounty-hunter helm visor, heavy capelet & trophy skull belt!
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.142, 18, 14), goldMat);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.036, 0.045), redGlow);
    visor.position.set(0, 0.02, 0.13);
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.12, 0.22), crimsonMat);
    crest.position.set(0, 0.16, -0.01);
    headMount.add(helm, visor, crest);
    const capelet = new THREE.Mesh(
      new THREE.CylinderGeometry(shoulderSpan * 0.94, shoulderSpan * 1.24, 0.22, 14, 1, true, Math.PI * 0.45, Math.PI * 1.1),
      armorMat
    );
    capelet.position.set(0, torsoH * 0.86, -0.02);
    const skullTrophy = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), boneMat);
    skullTrophy.position.set(0, 0.02, torsoDepth * 0.92);
    spineGroup.add(capelet);
    hipsGroup.add(skullTrophy);
  } else if (dramatisId === 'slate_merdena') {
    // Slate Merdena: Orlock road-captain studded mantle, high collar & glowing red bionic eye!
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.18, 0.12, 12, 1, true, Math.PI * 0.3, Math.PI * 1.4),
      leatherMat
    );
    collar.position.set(0, torsoH * 1.02, -0.01);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), redGlow);
    eye.position.set(0.042, 0.028, 0.128);
    headMount.add(eye);
    [-1, 1].forEach((side) => {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.1, 0.19), darkSteelMat);
      pad.position.set(side * (shoulderSpan * 0.98), torsoH * 0.9, 0);
      pad.rotation.z = side * -0.25;
      spineGroup.add(pad);
    });
    spineGroup.add(collar);
  } else if (dramatisId === 'thaetos_23_2') {
    // Thaetos 23-2: Glowing violet/cyan psychoteric skull-crown, void-cloak & floating psychic sigil ring!
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.015, 8, 22), violetGlow);
    crown.rotation.x = Math.PI / 2;
    crown.position.set(0, 0.12, 0);
    const skullGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 1), tealGlow);
    skullGem.position.set(0, 0.16, 0.11);
    headMount.add(crown, skullGem);

    const sigilRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.014, 10, 32), violetGlow);
    sigilRing.position.set(0, torsoH * 1.48, -0.09);
    const voidCloak = new THREE.Mesh(mats.tatteredStripGeo, flowingClothMat);
    voidCloak.scale.set(0.34, 0.72, 0.85);
    voidCloak.position.set(0, torsoH * 0.92, -(torsoDepth * 0.84 + 0.06));
    spineGroup.add(sigilRing, voidCloak);
    animatedPivots.push(sigilRing);
    customRig.auraRings.push(sigilRing);
  } else if (dramatisId === 'grendl_grendlsen') {
    // Grendl Grendlsen: Sculpted braided Squat beard with golden clasps, rune-trimmed Exo-pauldron & twin miner lamps!
    const beard = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 10), boneMat);
    beard.rotation.x = Math.PI;
    beard.position.set(0, -0.14, 0.095);
    [-0.042, 0.042].forEach((bx) => {
      const braidClasp = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.007, 6, 12), goldMat);
      braidClasp.rotation.x = Math.PI / 2;
      braidClasp.position.set(bx, -0.15, 0.115);
      headMount.add(braidClasp);
    });
    headMount.add(beard);
    // Ornate golden rune pauldron & twin miner headlamps
    const runePauldron = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), goldMat);
    runePauldron.position.set(-shoulderSpan * 0.95, torsoH * 0.88, 0);
    spineGroup.add(runePauldron);
    [-1, 1].forEach((side) => {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), amberGlow);
      bulb.position.set(side * (shoulderSpan * 0.56), torsoH * 1.14, 0.08);
      spineGroup.add(bulb);
    });
  }
  void accentMat;
}

// ---------------------------------------------------------------------------
// 5. EXPANDED ARMOR OVERLAYS, VISIBLE WARGEAR & BIONICS
// ---------------------------------------------------------------------------
export function applyExpandedArmorAndWargear(ctx: CustomAttachContext): void {
  const {
    fighter,
    spineGroup,
    hipsGroup,
    headMount,
    leftElbowPivot,
    rightElbowPivot,
    shoulderSpan,
    hipSpan,
    torsoH,
    torsoDepth,
    shoulderScale,
    isHeadEnclosed,
    mats,
    animatedPivots,
    customRig,
  } = ctx;
  const { armorMat, darkSteelMat, steelMat, trimMat, leatherMat, clothMat, flowingClothMat, boneMat } = mats;

  const armorId = fighter.armorId || 'flak';
  const wargear: WargearId[] = fighter.wargear || [];
  const bionics: BionicId[] = fighter.bionics || [];

  const cyanGlow = getGlowMat(0x38bdf8, 0x0284c7, 2.0);
  const goldGlow = getGlowMat(0xfacc15, 0xd97706, 2.1);
  const violetGlow = getGlowMat(0xc084fc, 0x7c3aed, 2.1);
  const redGlow = getGlowMat(0xef4444, 0xb91c1c, 2.0);
  const greenGlow = getGlowMat(0x4ade80, 0x16a34a, 2.0);

  // --- EXPANDED ARMOR OVERLAYS ---
  if (armorId === 'heavy_carapace') {
    // Fortress-grade Heavy Carapace: extra thick beveled breastplate + double-layered raised fortress pauldrons!
    const thickPlate = new THREE.Mesh(new THREE.BoxGeometry(0.28 * shoulderScale, torsoH * 0.54, 0.075), armorMat);
    thickPlate.position.set(0, torsoH * 0.62, torsoDepth * 0.86);
    const highGorget = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16 * shoulderScale, 0.19 * shoulderScale, 0.13, 14, 1, true, Math.PI * 0.2, Math.PI * 1.6),
      darkSteelMat
    );
    highGorget.position.set(0, torsoH * 1.05, 0);
    spineGroup.add(thickPlate, highGorget);
    [-1, 1].forEach((side) => {
      const upperPauldron = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.18, 0.24), armorMat);
      upperPauldron.position.set(side * (shoulderSpan * 1.08), torsoH * 0.92, 0);
      upperPauldron.rotation.z = side * -0.22;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.032, 0.25), trimMat);
      trim.position.set(side * (shoulderSpan * 1.08), torsoH * 1.0, 0);
      trim.rotation.z = side * -0.22;
      spineGroup.add(upperPauldron, trim);
    });
  } else if (armorId === 'ablative_overlay') {
    // Ablative Overlay: bolted reactive ceramic trauma tiles across chest & shoulders!
    const ceramicMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.42, metalness: 0.35 });
    for (let r = 0; r < 2; r++) {
      for (let c = -1; c <= 1; c++) {
        const tile = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.082, 0.028), ceramicMat);
        tile.position.set(c * 0.078 * shoulderScale, torsoH * (0.74 - r * 0.22), torsoDepth * 0.9);
        spineGroup.add(tile);
      }
    }
  } else if (armorId === 'ash_cloak') {
    // Wasteland Ash Cloak: layered desert storm-mantle scarf & trailing dust cape!
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.175 * shoulderScale, 0.048, 10, 22), clothMat);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.set(0, torsoH * 0.96, 0);
    const cape = new THREE.Mesh(mats.tatteredStripGeo, flowingClothMat);
    cape.scale.set(0.32, 0.64, 0.85);
    cape.position.set(0, torsoH * 0.88, -(torsoDepth * 0.82 + 0.05));
    spineGroup.add(scarf, cape);
  } else if (armorId === 'bounty_coat') {
    // Armored Bounty Duster: high reinforced collar lapels
    const lapels = new THREE.Mesh(
      new THREE.CylinderGeometry(0.155 * shoulderScale, 0.175 * shoulderScale, 0.11, 12, 1, true, Math.PI * 0.25, Math.PI * 1.5),
      leatherMat
    );
    lapels.position.set(0, torsoH * 1.02, -0.01);
    spineGroup.add(lapels);
  } else if (armorId === 'cult_robes') {
    // Ritual Hazard Vestments: hanging inscribed warding strips
    [-0.08, 0.08].forEach((rx) => {
      const strip = new THREE.Mesh(mats.tatteredStripGeo, flowingClothMat);
      strip.scale.set(0.065, 0.38, 0.7);
      strip.position.set(rx, -0.02, torsoDepth * 0.84);
      hipsGroup.add(strip);
    });
  }

  // --- VISIBLE ENERGY FIELDS ---
  if (wargear.includes('conversion_field')) {
    const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.06, 12), trimMat);
    emitter.position.set(0, 0.04, torsoDepth * 0.92);
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(shoulderSpan * 1.24, 0.013, 10, 40),
      getGlowMat(0xfacc15, 0xd97706, 1.9, 0.48)
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = torsoH * 0.62;
    hipsGroup.add(emitter);
    spineGroup.add(halo);
    animatedPivots.push(halo);
    customRig.auraRings.push(halo);
  }
  if (wargear.includes('displacer_field')) {
    const ringA = new THREE.Mesh(
      new THREE.TorusGeometry(shoulderSpan * 1.28, 0.012, 10, 40),
      getGlowMat(0xc084fc, 0x7c3aed, 2.0, 0.45)
    );
    ringA.rotation.set(Math.PI * 0.36, 0.25, 0);
    ringA.position.y = torsoH * 0.56;
    const ringB = new THREE.Mesh(
      new THREE.TorusGeometry(shoulderSpan * 1.22, 0.01, 10, 40),
      getGlowMat(0x22d3ee, 0x0891b2, 1.9, 0.4)
    );
    ringB.rotation.set(-Math.PI * 0.36, -0.25, 0);
    ringB.position.y = torsoH * 0.56;
    spineGroup.add(ringA, ringB);
    animatedPivots.push(ringA, ringB);
    customRig.auraRings.push(ringA, ringB);
  }

  // --- VISIBLE WARGEAR ---
  if (wargear.includes('grav_chute')) {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.1), darkSteelMat);
    pack.position.set(0, torsoH * 0.68, -(torsoDepth * 0.82 + 0.06));
    spineGroup.add(pack);
    [-1, 1].forEach((side) => {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.028), armorMat);
      wing.position.set(side * 0.2, torsoH * 0.78, -(torsoDepth * 0.82 + 0.09));
      wing.rotation.z = side * 0.28;
      wing.rotation.y = side * -0.24;
      const vent = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.11, 10), cyanGlow);
      vent.rotation.x = Math.PI;
      vent.position.set(side * 0.12, torsoH * 0.46, -(torsoDepth * 0.82 + 0.09));
      spineGroup.add(wing, vent);
      animatedPivots.push(vent);
      customRig.flames.push(vent);
    });
  }
  if (wargear.includes('drop_rig')) {
    const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.22, 14), darkSteelMat);
    spool.rotation.z = Math.PI / 2;
    spool.position.set(0, torsoH * 0.6, -(torsoDepth * 0.82 + 0.09));
    const cable = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.014, 8, 18), steelMat);
    cable.rotation.y = Math.PI / 2;
    cable.position.set(0, torsoH * 0.6, -(torsoDepth * 0.82 + 0.09));
    spineGroup.add(spool, cable);
  }
  if (wargear.includes('cameleoline_cloak')) {
    const stealthMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      emissive: 0x0f766e,
      emissiveIntensity: 0.25,
      roughness: 0.35,
      metalness: 0.42,
      transparent: true,
      opacity: 0.84,
      side: THREE.DoubleSide,
    });
    const cloak = new THREE.Mesh(mats.tatteredStripGeo, stealthMat);
    cloak.scale.set(0.36, 0.72, 0.9);
    cloak.position.set(0, torsoH * 0.92, -(torsoDepth * 0.84 + 0.06));
    spineGroup.add(cloak);
  }
  if (wargear.includes('frenzon_collar')) {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.022, 8, 18), darkSteelMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, torsoH * 1.0, 0.01);
    spineGroup.add(collar);
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const vial = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), redGlow);
      vial.position.set(Math.cos(ang) * 0.145, torsoH * 1.0, 0.01 + Math.sin(ang) * 0.145);
      spineGroup.add(vial);
    }
  }
  if (wargear.includes('bio_booster') || wargear.includes('medicae_kit')) {
    const medMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.2 });
    const kit = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.12, 0.07), medMat);
    kit.position.set(-hipSpan - 0.072, 0.05, 0.02);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.055, 0.02), redGlow);
    crossH.position.set(-hipSpan - 0.116, 0.05, 0.02);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.02, 0.055), redGlow);
    crossV.position.set(-hipSpan - 0.116, 0.05, 0.02);
    const statusLed = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), greenGlow);
    statusLed.position.set(-hipSpan - 0.072, 0.118, 0.02);
    hipsGroup.add(kit, crossH, crossV, statusLed);
  }
  if (wargear.includes('ammo_belt')) {
    // Diagonal brass linked cartridge bandolier across torso
    for (let c = 0; c < 7; c++) {
      const u = c / 6;
      const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.048, 8), trimMat);
      shell.position.set((-0.14 + u * 0.28) * shoulderScale, torsoH * (0.3 + u * 0.56), torsoDepth * 0.9);
      shell.rotation.z = -0.68;
      spineGroup.add(shell);
    }
  }
  if (wargear.includes('stimm_slug')) {
    const slug = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.085, 8, 12), goldGlow);
    slug.position.set(hipSpan + 0.068, 0.04, -0.05);
    hipsGroup.add(slug);
  }
  if (wargear.includes('filter_plugs') && !isHeadEnclosed) {
    [-0.026, 0.026].forEach((nx) => {
      const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.024, 10), steelMat);
      stud.rotation.x = Math.PI / 2;
      stud.position.set(nx, -0.028, 0.122);
      headMount.add(stud);
    });
  }
  if (wargear.includes('blindsnake_pouch') || wargear.includes('web_solvent')) {
    const flask = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.08, 10), wargear.includes('web_solvent') ? cyanGlow : boneMat);
    flask.position.set(-hipSpan - 0.055, 0.03, -0.07);
    hipsGroup.add(flask);
  }

  // --- VISIBLE EXPANDED BIONICS ---
  if (bionics.includes('servo_harness')) {
    // Backpack-mounted articulated Servo-Arm arching over right shoulder with gripping pincer!
    const harnessBase = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.13), darkSteelMat);
    harnessBase.position.set(0, torsoH * 0.64, -(torsoDepth * 0.8 + 0.08));
    spineGroup.add(harnessBase);

    const servoPivot = new THREE.Group();
    servoPivot.position.set(shoulderSpan * 0.54, torsoH * 0.84, -(torsoDepth * 0.8 + 0.1));
    const lowerArm = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.36, 0.052), trimMat);
    lowerArm.position.set(0.04, 0.18, 0.04);
    lowerArm.rotation.x = 0.25;
    const elbow = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.07, 12), darkSteelMat);
    elbow.rotation.z = Math.PI / 2;
    elbow.position.set(0.06, 0.36, 0.1);
    const upperArm = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.3, 0.044), steelMat);
    upperArm.position.set(0.06, 0.38, 0.26);
    upperArm.rotation.x = 1.38;
    const jawA = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.12, 6), steelMat);
    jawA.position.set(0.025, 0.34, 0.42);
    jawA.rotation.x = Math.PI / 2;
    const jawB = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.12, 6), steelMat);
    jawB.position.set(0.095, 0.34, 0.42);
    jawB.rotation.x = Math.PI / 2;
    servoPivot.add(lowerArm, elbow, upperArm, jawA, jawB);
    spineGroup.add(servoPivot);
    animatedPivots.push(servoPivot);
    customRig.servoArms.push(servoPivot);
  }
  if (bionics.includes('bionic_chest') || bionics.includes('bionic_heart')) {
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.034), steelMat);
    grille.position.set(0, torsoH * 0.62, torsoDepth * 0.91);
    const heartCore = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 10), bionics.includes('bionic_heart') ? redGlow : cyanGlow);
    heartCore.position.set(0.02, torsoH * 0.65, torsoDepth * 0.935);
    spineGroup.add(grille, heartCore);
  }
  if (bionics.includes('sub_dermal_armor')) {
    [leftElbowPivot, rightElbowPivot].forEach((elbow) => {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.14, 0.095), steelMat);
      seam.position.set(0, -0.14, 0);
      elbow.add(seam);
    });
  }
  if (bionics.includes('cranial_cyber') || bionics.includes('lobo_chip')) {
    const cranialBand = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.012, 8, 20), steelMat);
    cranialBand.rotation.x = Math.PI / 2;
    cranialBand.position.set(0, 0.068, 0);
    const node = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.04, 10), darkSteelMat);
    node.rotation.z = Math.PI / 2;
    node.position.set(0.122, 0.068, 0.02);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), bionics.includes('lobo_chip') ? goldGlow : cyanGlow);
    led.position.set(0.145, 0.068, 0.02);
    headMount.add(cranialBand, node, led);
  }
}

// ---------------------------------------------------------------------------
// 6. ALL 5 MISSING EXOTIC BEAST COMPANION SCULPTS
//    • Grapplehawk, Psyber-Eagle, Bomb Delivery Rat (giant_rat),
//      Millisaurs (swarm of 2 coiled wyrms), Escher Phelynx
// ---------------------------------------------------------------------------
export function buildExpandedExoticBeastMesh(petId: string, accentHex: number): THREE.Group | null {
  const darkSteel = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.34,
    metalness: 0.82,
  });
  const brass = new THREE.MeshStandardMaterial({
    color: 0xb45309,
    roughness: 0.28,
    metalness: 0.86,
  });
  const silver = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.9,
  });
  const glow = getGlowMat(accentHex, accentHex, 1.8);

  if (petId === 'grapplehawk') {
    // Orlock Grapplehawk: Swept industrial gunmetal & brass war-falcon hovering aloft with hooked claw talons!
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.2, 12, 18), darkSteel);
    body.rotation.x = Math.PI / 2 - 0.18;
    body.position.set(0, 0.94, 0);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.11, 8), brass);
    beak.rotation.x = Math.PI / 2 + 0.32;
    beak.position.set(0, 0.96, 0.22);
    const optic = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), getGlowMat(0xf59e0b, 0xd97706, 2.2));
    optic.position.set(0.032, 1.0, 0.15);
    g.add(body, beak, optic);
    [-1, 1].forEach((side) => {
      const wingIn = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.028, 0.14), darkSteel);
      wingIn.position.set(side * 0.18, 0.98, 0.02);
      wingIn.rotation.z = side * 0.28;
      const wingOut = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.022, 0.1), brass);
      wingOut.position.set(side * 0.38, 1.04, -0.03);
      wingOut.rotation.z = side * -0.18;
      const talon = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.11, 6), silver);
      talon.rotation.x = Math.PI - 0.35;
      talon.position.set(side * 0.05, 0.81, 0.05);
      g.add(wingIn, wingOut, talon);
    });
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.16), brass);
    tail.position.set(0, 0.9, -0.2);
    tail.rotation.x = -0.2;
    g.add(tail);
    return g;
  }

  if (petId === 'psyber_eagle') {
    // Enforcer Psyber-Eagle: Dark-blue & silver armored recon raptor with aquila crest & cyan scanner visor!
    const g = new THREE.Group();
    const navyMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.32, metalness: 0.72 });
    const cyanGlow = getGlowMat(0x22d3ee, 0x0891b2, 2.2);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.24, 12, 18), navyMat);
    body.rotation.x = Math.PI / 2 - 0.12;
    body.position.set(0, 1.0, 0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 12), silver);
    head.position.set(0, 1.07, 0.16);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.026, 0.04), cyanGlow);
    visor.position.set(0, 1.08, 0.22);
    const aquilaCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 1), brass);
    aquilaCrest.scale.set(1.4, 0.6, 0.5);
    aquilaCrest.position.set(0, 0.96, 0.12);
    g.add(body, head, visor, aquilaCrest);
    [-1, 1].forEach((side) => {
      for (let f = 0; f < 3; f++) {
        const featherPlate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.022, 0.13 - f * 0.022), f === 1 ? silver : navyMat);
        featherPlate.position.set(side * (0.14 + f * 0.13), 1.05 + f * 0.025, 0.02 - f * 0.035);
        featherPlate.rotation.z = side * (0.22 - f * 0.14);
        g.add(featherPlate);
      }
    });
    return g;
  }

  if (petId === 'giant_rat') {
    // Bomb Delivery Rat: Hunched sump-rat with curled tail, red eyes & strapped demolition charge!
    const g = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({ color: 0x574c44, roughness: 0.82, metalness: 0.05 });
    const tailMat = new THREE.MeshStandardMaterial({ color: 0x9c7b77, roughness: 0.72, metalness: 0.05 });
    const bombMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.42, metalness: 0.3 });
    const redGlow = getGlowMat(0xef4444, 0xdc2626, 2.2);
    const blinkGlow = getGlowMat(0xfbbf24, 0xd97706, 2.5);

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 14), furMat);
    body.scale.set(0.88, 0.78, 1.38);
    body.position.set(0, 0.15, 0);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.18, 10), furMat);
    snout.rotation.x = Math.PI / 2 + 0.15;
    snout.position.set(0, 0.15, 0.24);
    [-0.045, 0.045].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.012, 12), tailMat);
      ear.rotation.x = Math.PI / 2;
      ear.position.set(ex, 0.24, 0.14);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), redGlow);
      eye.position.set(ex * 0.85, 0.18, 0.22);
      g.add(ear, eye);
    });
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.1, -0.18),
      new THREE.Vector3(0.07, 0.08, -0.32),
      new THREE.Vector3(0.02, 0.18, -0.42),
    ]);
    const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 16, 0.016, 8, false), tailMat);
    // Strapped twin demolition sticks + blinking amber detonator!
    [-0.04, 0.04].forEach((bx) => {
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.18, 12), bombMat);
      stick.rotation.x = Math.PI / 2;
      stick.position.set(bx, 0.26, -0.01);
      g.add(stick);
    });
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.012, 8, 18), darkSteel);
    strap.position.set(0, 0.17, 0);
    const detonator = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), blinkGlow);
    detonator.position.set(0, 0.305, 0.02);
    g.add(body, snout, tail, strap, detonator);
    return g;
  }

  if (petId === 'millisaurs') {
    // Millisaurs: Swarm of two coiled segmented chitinous centipede-wyrms rearing from the base!
    const g = new THREE.Group();
    const chitinMat = new THREE.MeshStandardMaterial({ color: 0x2a2433, roughness: 0.32, metalness: 0.45 });
    const spotGlow = getGlowMat(0x84cc16, 0x4d7c0f, 1.9);

    [
      { ox: -0.09, oz: 0.04, ry: 0.35, scale: 1.0 },
      { ox: 0.1, oz: -0.08, ry: -0.65, scale: 0.86 },
    ].forEach((spec) => {
      const wyrm = new THREE.Group();
      wyrm.position.set(spec.ox, 0.04, spec.oz);
      wyrm.rotation.y = spec.ry;
      wyrm.scale.setScalar(spec.scale);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.08, 0.03, -0.16),
        new THREE.Vector3(0.06, 0.04, -0.04),
        new THREE.Vector3(0, 0.18, 0.08),
        new THREE.Vector3(0, 0.36, 0.12),
      ]);
      const body = new THREE.Mesh(new THREE.TubeGeometry(curve, 22, 0.036, 10, false), chitinMat);
      wyrm.add(body);
      for (let s = 1; s <= 6; s++) {
        const pt = curve.getPoint(s / 7);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.008, 8, 12), brass);
        ring.position.copy(pt);
        ring.rotation.x = Math.PI / 2;
        wyrm.add(ring);
        if (s % 2 === 0) {
          const spot = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), spotGlow);
          spot.position.set(pt.x, pt.y + 0.03, pt.z);
          wyrm.add(spot);
        }
      }
      [-0.025, 0.025].forEach((mx) => {
        const mand = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.075, 6), silver);
        mand.rotation.x = Math.PI / 2;
        mand.position.set(mx, 0.36, 0.18);
        wyrm.add(mand);
      });
      g.add(wyrm);
    });
    return g;
  }

  if (petId === 'phelynx') {
    // Escher Phelynx: Lithe crested reptilian-feline with horned snout, glowing toxic frill collar & arched tail!
    const g = new THREE.Group();
    const scaleMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.44, metalness: 0.22 });
    const frillGlow = getGlowMat(0xe879f9, 0xc026d3, 2.0);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.28, 14, 20), scaleMat);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 0.22, 0);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 10), scaleMat);
    head.rotation.x = Math.PI / 2;
    head.position.set(0, 0.32, 0.24);
    // Glowing toxic frill collar around neck
    const frill = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.022, 8, 16), frillGlow);
    frill.scale.set(1.25, 1.15, 0.55);
    frill.position.set(0, 0.3, 0.15);
    // Swept horns
    [-0.04, 0.04].forEach((hx) => {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.11, 6), glow);
      horn.position.set(hx, 0.4, 0.18);
      horn.rotation.x = -0.65;
      g.add(horn);
    });
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.23, -0.18),
      new THREE.Vector3(0, 0.36, -0.34),
      new THREE.Vector3(0, 0.46, -0.26),
    ]);
    const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 18, 0.018, 10, false), scaleMat);
    g.add(body, head, frill, tail);
    [-0.075, 0.075].forEach((lx) => {
      [-0.13, 0.13].forEach((lz) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.016, 0.22, 12), scaleMat);
        leg.position.set(lx, 0.11, lz);
        g.add(leg);
      });
    });
    return g;
  }

  return null;
}

// ---------------------------------------------------------------------------
// 7. ZERO-ALLOCATION PROCEDURAL ANIMATION FOR CUSTOM RIGS
// ---------------------------------------------------------------------------
export function animateCustomRig(
  rig: CustomRigAnimData,
  elapsed: number,
  _delta: number,
  isMoving: boolean,
  isStanding: boolean,
  bobPhase: number,
  combatKind: string,
  combatU: number,
  condition: SkirmishFighter['condition'] = isStanding ? 'standing' : 'pinned'
): void {
  const isPinned = condition === 'pinned';
  const isDowned = condition === 'seriously_injured' || condition === 'out_of_action';
  const isAttacking =
    !isDowned &&
    (combatKind === 'melee_slash' ||
      combatKind === 'melee_heavy' ||
      combatKind === 'melee_thrust' ||
      combatKind === 'shoot_rifle' ||
      combatKind === 'shoot_heavy' ||
      combatKind === 'shoot_pistol' ||
      combatKind === 'shoot_flamer');
  const attackWave = isAttacking ? Math.sin(combatU * Math.PI) : 0;

  if (rig.primaryKind === 'hover_squid' && rig.hoverBody) {
    if (isDowned) {
      // Unconscious / disabled anti-grav unit: slumped on deck, listing sideways, limp twitching tentacles
      rig.hoverBody.position.y = rig.baseHoverY - 0.54 + Math.sin(elapsed * 1.1 + bobPhase) * 0.012;
      rig.hoverBody.rotation.x = 0.36;
      rig.hoverBody.rotation.z = 0.64;
      for (let i = 0; i < rig.tentacles.length; i++) {
        const t = rig.tentacles[i];
        t.rotation.x = 0.32 + Math.sin(elapsed * 1.3 + bobPhase + i) * 0.04;
        t.rotation.z = Math.cos(elapsed * 0.9 + i) * 0.05;
      }
    } else if (isPinned) {
      // Pinned / suppressed: drops low toward deck, curling tentacles defensively around carapace
      rig.hoverBody.position.y = rig.baseHoverY - 0.28 + Math.sin(elapsed * 3.4 + bobPhase) * 0.025;
      rig.hoverBody.rotation.x = 0.16;
      rig.hoverBody.rotation.z = Math.sin(elapsed * 2.2 + bobPhase) * 0.05;
      for (let i = 0; i < rig.tentacles.length; i++) {
        const t = rig.tentacles[i];
        const phase = elapsed * 4.4 + bobPhase + i * 1.05;
        t.rotation.x = -0.34 + Math.sin(phase) * 0.14;
        t.rotation.z = Math.cos(phase) * 0.08;
      }
    } else {
      const hoverBob = Math.sin(elapsed * 2.6 + bobPhase) * 0.055;
      rig.hoverBody.position.y = rig.baseHoverY + hoverBob;
      rig.hoverBody.rotation.x = (isMoving ? 0.18 : 0.02) + attackWave * 0.24;
      rig.hoverBody.rotation.z = Math.sin(elapsed * 1.4 + bobPhase) * 0.06;
      for (let i = 0; i < rig.tentacles.length; i++) {
        const t = rig.tentacles[i];
        const phase = elapsed * (isMoving ? 6.0 : 3.1) + bobPhase + i * 1.05;
        t.rotation.x = Math.sin(phase) * (0.24 + attackWave * 0.35) - (isMoving ? 0.28 : 0);
        t.rotation.z = Math.cos(phase * 0.85) * 0.14;
      }
    }
  } else if (rig.primaryKind === 'quadruped' && rig.hoverBody) {
    if (isDowned) {
      // Unconscious / bleeding-out quadruped rolled limp onto its side
      rig.hoverBody.position.y = rig.baseHoverY - 0.24 + Math.sin(elapsed * 1.15 + bobPhase) * 0.014;
      rig.hoverBody.rotation.x = 0.08;
      rig.hoverBody.rotation.z = 1.24;
      if (rig.headNode) {
        rig.headNode.rotation.y = 0.34;
        rig.headNode.rotation.x = 0.42;
      }
      for (let i = 0; i < rig.legs.length; i++) {
        rig.legs[i].rotation.x = 0.28 + Math.sin(elapsed * 1.4 + bobPhase + i * 1.2) * 0.05;
      }
      for (let i = 0; i < rig.tailSegments.length; i++) {
        rig.tailSegments[i].rotation.y = Math.sin(elapsed * 1.1 + bobPhase) * 0.06;
        rig.tailSegments[i].rotation.x = -0.25;
      }
    } else if (isPinned) {
      // Pinned quadruped: hunkered belly-low to the floor, head ducked & darting side to side
      rig.hoverBody.position.y = rig.baseHoverY - 0.14 + Math.sin(elapsed * 3.1 + bobPhase) * 0.015;
      rig.hoverBody.rotation.x = 0.12;
      rig.hoverBody.rotation.z = 0;
      if (rig.headNode) {
        rig.headNode.rotation.y = Math.sin(elapsed * 2.4 + bobPhase) * 0.32;
        rig.headNode.rotation.x = 0.26;
      }
      for (let i = 0; i < rig.legs.length; i++) {
        rig.legs[i].rotation.x = i < 2 ? -0.35 : 0.35;
      }
      for (let i = 0; i < rig.tailSegments.length; i++) {
        rig.tailSegments[i].rotation.y = Math.sin(elapsed * 4.5 + bobPhase) * 0.18;
        rig.tailSegments[i].rotation.x = -0.18;
      }
    } else {
      const lopeFreq = isMoving ? 10.5 : 2.2;
      const stride = isMoving ? 0.52 : 0.03;
      const bodyBob = isMoving
        ? Math.abs(Math.sin(elapsed * lopeFreq + bobPhase)) * 0.06
        : Math.sin(elapsed * 2.2 + bobPhase) * 0.022;
      rig.hoverBody.position.y = rig.baseHoverY + bodyBob;
      rig.hoverBody.rotation.x = (isMoving ? -0.06 : 0) - attackWave * 0.26;
      rig.hoverBody.rotation.z = 0;
      if (rig.headNode) {
        rig.headNode.rotation.y = Math.sin(elapsed * 1.2 + bobPhase) * 0.14;
        rig.headNode.rotation.x = attackWave * 0.32;
      }
      for (let i = 0; i < rig.legs.length; i++) {
        const pairPhase = i < 2 ? 0 : Math.PI;
        const sidePhase = i % 2 === 0 ? 0 : 0.45;
        rig.legs[i].rotation.x = Math.sin(elapsed * lopeFreq + bobPhase + pairPhase + sidePhase) * stride;
      }
      for (let i = 0; i < rig.tailSegments.length; i++) {
        rig.tailSegments[i].rotation.y = Math.sin(elapsed * 3.8 + bobPhase) * 0.28;
        rig.tailSegments[i].rotation.x = Math.cos(elapsed * 2.4 + bobPhase) * 0.12 + attackWave * 0.4;
      }
    }
  } else if (rig.primaryKind === 'insectoid' && rig.hoverBody) {
    if (isDowned) {
      // Unconscious / gravely wounded insectoid rolled on side with twitching curled legs
      rig.hoverBody.position.y = rig.baseHoverY - 0.18;
      rig.hoverBody.rotation.z = 1.16;
      rig.hoverBody.rotation.x = 0.12;
      for (let i = 0; i < rig.legs.length; i++) {
        rig.legs[i].rotation.y = 0.18;
        rig.legs[i].rotation.z = 0.52 + Math.sin(elapsed * 2.0 + bobPhase + i) * 0.07;
      }
      for (let i = 0; i < rig.mandibles.length; i++) {
        const sign = i === 0 ? -1 : 1;
        rig.mandibles[i].rotation.y = sign * 0.18;
      }
    } else if (isPinned) {
      // Pinned insectoid: flattened carapace tight to the deck, defensive snapping mandibles
      rig.hoverBody.position.y = rig.baseHoverY - 0.11;
      rig.hoverBody.rotation.z = 0;
      rig.hoverBody.rotation.x = 0.1;
      for (let i = 0; i < rig.legs.length; i++) {
        rig.legs[i].rotation.y = 0;
        rig.legs[i].rotation.z = -0.22;
      }
      for (let i = 0; i < rig.mandibles.length; i++) {
        const sign = i === 0 ? -1 : 1;
        const snap = Math.sin(elapsed * 7.5 + bobPhase) * 0.18;
        rig.mandibles[i].rotation.y = sign * -snap;
      }
    } else {
      const scuttleFreq = isMoving ? 15.0 : 2.6;
      const legAmp = isMoving ? 0.36 : 0.03;
      rig.hoverBody.position.y =
        rig.baseHoverY + Math.sin(elapsed * scuttleFreq) * (isMoving ? 0.025 : 0.012);
      rig.hoverBody.rotation.z = isMoving ? Math.sin(elapsed * scuttleFreq * 0.5) * 0.05 : 0;
      rig.hoverBody.rotation.x = attackWave * 0.22;
      for (let i = 0; i < rig.legs.length; i++) {
        // Alternating insect tripod gait
        const tripod = i % 2 === 0 ? 0 : Math.PI;
        rig.legs[i].rotation.y = Math.sin(elapsed * scuttleFreq + bobPhase + tripod) * legAmp;
        rig.legs[i].rotation.z = Math.cos(elapsed * scuttleFreq + bobPhase + tripod) * (legAmp * 0.45);
      }
      for (let i = 0; i < rig.mandibles.length; i++) {
        const sign = i === 0 ? -1 : 1;
        const snap = Math.sin(elapsed * 4.5 + bobPhase) * 0.08 + attackWave * 0.38;
        rig.mandibles[i].rotation.y = sign * -snap;
      }
    }
  } else if (rig.tentacles.length > 0) {
    // Writhing warp tentacles on humanoid Chaos Spawn / mutated Brutes
    for (let i = 0; i < rig.tentacles.length; i++) {
      const t = rig.tentacles[i];
      const phase = elapsed * (isDowned ? 1.2 : isMoving ? 5.2 : 2.8) + bobPhase + i * 1.35;
      t.rotation.x = Math.sin(phase) * (isDowned ? 0.06 : 0.22 + attackWave * 0.34);
      t.rotation.z = Math.cos(phase * 0.8) * (isDowned ? 0.05 : 0.16);
    }
  }

  // Hover rings spin smoothly (stalled/dimmed when downed)
  for (let i = 0; i < rig.hoverRings.length; i++) {
    const dir = i % 2 === 0 ? 1 : -1;
    rig.hoverRings[i].rotation.z = elapsed * (isDowned ? 0.25 : 1.8) * dir;
    const pulse = isDowned
      ? 0.72 + Math.sin(elapsed * 14 + i) * 0.08
      : 1 + Math.sin(elapsed * 5.2 + i) * 0.04;
    rig.hoverRings[i].scale.set(pulse, pulse, 1);
  }

  // Thruster flames & brazier fire flicker (Wrecker / Neotek / Grav-Chute / Priest)
  for (let i = 0; i < rig.flames.length; i++) {
    const boost = isMoving ? 1.38 : isAttacking ? 1.25 : 1.0;
    const flicker = (0.86 + Math.sin(elapsed * 22.0 + bobPhase + i * 2.1) * 0.16) * boost;
    rig.flames[i].scale.set(1, flicker, 1);
  }

  // Articulated servo-arms & crane arms bob/scan subtly
  for (let i = 0; i < rig.servoArms.length; i++) {
    rig.servoArms[i].rotation.x = Math.sin(elapsed * 1.9 + bobPhase + i) * 0.1 + attackWave * 0.26;
    rig.servoArms[i].rotation.y = Math.cos(elapsed * 1.3 + bobPhase + i) * 0.14;
  }

  // Psychic halos, conversion/displacer energy field rings rotate smoothly
  for (let i = 0; i < rig.auraRings.length; i++) {
    const dir = i % 2 === 0 ? 1 : -1;
    rig.auraRings[i].rotation.z += 0.015 * dir;
  }

  // Floating psychic foci / storm crystals bob gently
  for (let i = 0; i < rig.orbitNodes.length; i++) {
    rig.orbitNodes[i].rotation.y = elapsed * 2.2 + i;
    rig.orbitNodes[i].rotation.x = elapsed * 1.4;
  }
}
