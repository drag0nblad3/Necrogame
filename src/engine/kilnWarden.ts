import * as THREE from 'three';
import type { ResolvedFighterSculptConfig } from './factionSculptProfiles';
import {
  matOnSurface,
  matTRS,
  SkinnedBoneName,
  SkinnedDetailHelpers,
  SkinnedMaterialBuckets,
  SkinnedSculptAnchors,
} from './skinnedFactionDetails';

type Tint = [number, number, number];

const GLAZE: Tint = [1, 1, 1];
const GLAZE_DARK: Tint = [0.72, 0.74, 0.76];
const CLAY: Tint = [1, 1, 1];

/**
 * "Kiln Warden": an original bespoke sculpt for the Goliath Leader slot.
 * A furnace keeper in fired-clay tile armour: porthole kiln helm under a curved heat hood,
 * one stacked bell shoulder, a split work apron and a bellows pack with a crooked flue.
 * This only changes the model. Names and rules shown in game come from the house data.
 */
export function appendKilnWardenSculpt(
  cfg: ResolvedFighterSculptConfig,
  headCenterY: number,
  headCenterZ: number,
  a: SkinnedSculptAnchors,
  buckets: SkinnedMaterialBuckets,
  helpers: SkinnedDetailHelpers
): void {
  const {
    makeWeights,
    blendWeights,
    skinStaticPart,
    buildConformalArmorShell,
    buildSculptedClothSheet,
    buildRibbedHoseGeo,
    makeBevelPlate,
  } = helpers;
  const hs = cfg.proportions.headScale;
  const round = a.isLow ? 14 : a.isHigh ? 32 : 24;
  const segs = (n: number) => (a.isLow ? Math.max(3, Math.round(n * 0.6)) : n);
  const torso = a.surfaces.torso;
  const headW = makeWeights([['head', 1]]);
  const chestW = makeWeights([['chest', 0.9], ['spine', 0.1]]);
  const pelvisW = makeWeights([['pelvis', 0.9], ['spine', 0.1]]);

  const lathe = (pts: Array<[number, number]>, start = 0, length = Math.PI * 2) =>
    new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), round, start, length);

  // --- Helm: squat fired-clay kiln with one off-centre porthole ---
  const hy = headCenterY - 0.004 * hs;
  const hz = headCenterZ + 0.006 * hs;
  buckets.trim.push(
    skinStaticPart(
      lathe([
        [0.118 * hs, -0.142 * hs],
        [0.136 * hs, -0.136 * hs],
        [0.140 * hs, -0.108 * hs],
        [0.132 * hs, -0.098 * hs],
        [0.140 * hs, 0.020 * hs],
        [0.134 * hs, 0.082 * hs],
        [0.112 * hs, 0.124 * hs],
        [0.066 * hs, 0.148 * hs],
        [0.0005, 0.154 * hs],
      ]),
      matTRS(0, hy, hz),
      headW,
      CLAY
    )
  );
  for (const y of [-0.052, 0.066]) {
    buckets.steel.push(
      skinStaticPart(
        new THREE.TorusGeometry(0.139 * hs, 0.0075 * hs, 6, round),
        matTRS(0, hy + y * hs, hz, Math.PI / 2, 0, 0),
        headW
      )
    );
  }
  const portX = 0.034 * hs;
  const portYaw = 0.25;
  const portZ = hz + 0.132 * hs;
  buckets.steel.push(
    skinStaticPart(
      new THREE.CylinderGeometry(0.05 * hs, 0.056 * hs, 0.04 * hs, round),
      matTRS(portX, hy + 0.012 * hs, portZ, Math.PI / 2, 0, -portYaw),
      headW
    ),
    skinStaticPart(
      new THREE.TorusGeometry(0.045 * hs, 0.009 * hs, 6, round),
      matTRS(portX + 0.005 * hs, hy + 0.012 * hs, portZ + 0.02 * hs, 0, portYaw, 0),
      headW
    )
  );
  buckets.accent.push(
    skinStaticPart(
      new THREE.CylinderGeometry(0.036 * hs, 0.036 * hs, 0.012 * hs, round),
      matTRS(portX + 0.005 * hs, hy + 0.012 * hs, portZ + 0.018 * hs, Math.PI / 2, 0, -portYaw),
      headW
    )
  );
  // Breather louvres on the other cheek
  for (let i = 0; i < 3; i++) {
    buckets.steel.push(
      skinStaticPart(
        makeBevelPlate(0.05 * hs, 0.01 * hs, 0.014 * hs, 0.002),
        matTRS(-0.062 * hs, hy - (0.004 + i * 0.022) * hs, hz + 0.124 * hs, 0, -0.46, 0),
        headW,
        GLAZE_DARK
      )
    );
  }

  // Curved heat hood standing behind the helm, open at the front
  const hood: Array<[number, number]> = [
    [0.206, -0.15],
    [0.214, -0.02],
    [0.204, 0.1],
    [0.168, 0.196],
    [0.156, 0.19],
    [0.19, 0.096],
    [0.2, -0.02],
    [0.192, -0.15],
    [0.206, -0.15],
  ];
  buckets.armor.push(
    skinStaticPart(
      lathe(hood.map(([r, y]) => [r * hs, y * hs]), Math.PI * 0.56, Math.PI * 0.88),
      matTRS(0, hy, hz - 0.004, -0.06, 0, 0),
      makeWeights([['head', 0.35], ['neck', 0.25], ['chest', 0.4]]),
      GLAZE
    )
  );

  // --- Torso: overlapping courses of glazed tiles, laid like brickwork ---
  const courses = 5;
  for (let row = 0; row < courses; row++) {
    const t = 0.36 + row * 0.092;
    const count = 5;
    for (let i = 0; i <= count; i++) {
      const u = (i + (row % 2) * 0.5) / count;
      if (u > 1) continue;
      const s = torso(t, THREE.MathUtils.lerp(Math.PI * 0.08, Math.PI * 0.92, u));
      const width = a.chestHalfW * (0.4 + row * 0.016);
      const shade = 0.86 + ((row * 5 + i * 3) % 4) * 0.07;
      buckets.armor.push(
        skinStaticPart(
          makeBevelPlate(width, a.torsoH * 0.118, 0.02, 0.006),
          matOnSurface(s, 0.014),
          s.weight,
          [shade, shade, shade]
        )
      );
    }
  }
  buckets.armor.push(
    buildConformalArmorShell(torso, {
      tMin: 0.34,
      tMax: 0.77,
      thetaMin: -Math.PI * 0.9,
      thetaMax: -Math.PI * 0.1,
      tSegs: segs(8),
      thetaSegs: segs(14),
      innerOffset: 0.004,
      thickness: 0.016,
      rgbTint: GLAZE_DARK,
    })
  );
  // Dark backing under the front tiles so the joints read as shadow
  buckets.leather.push(
    buildConformalArmorShell(torso, {
      tMin: 0.3,
      tMax: 0.79,
      thetaMin: Math.PI * 0.04,
      thetaMax: Math.PI * 0.96,
      tSegs: segs(10),
      thetaSegs: segs(16),
      innerOffset: 0.003,
      thickness: 0.009,
      rgbTint: [0.4, 0.38, 0.36],
    })
  );
  // Quilted neck gaiter joining the helm to the chest
  const gaiterTop = headCenterY - 0.09 * hs;
  const gaiterBot = a.neckPt.y - 0.035;
  const gaiterR0 = 0.118 * hs;
  const gaiterR1 = a.chestHalfW * 0.66;
  const gaiter: Array<[number, number]> = [];
  for (let i = 0; i <= 15; i++) {
    const v = i / 15;
    const puff = Math.abs(Math.sin(v * Math.PI * 3)) * 0.014;
    gaiter.push([
      THREE.MathUtils.lerp(gaiterR1, gaiterR0, Math.pow(v, 0.7)) + puff,
      THREE.MathUtils.lerp(gaiterBot, gaiterTop, v),
    ]);
  }
  buckets.leather.push(
    skinStaticPart(
      lathe(gaiter),
      matTRS(0, 0, THREE.MathUtils.lerp(a.neckPt.z, headCenterZ, 0.4), 0, 0, 0, 1, 1, 0.86),
      makeWeights([['neck', 0.5], ['chest', 0.5]]),
      [0.9, 0.86, 0.8]
    )
  );

  // --- Shoulders: three stacked bells on one side, a plain rolled pad on the other ---
  const armT = Math.pow(cfg.proportions.armThickness, 0.88) * Math.pow(cfg.widthScale, 0.2);
  const bellW = makeWeights([['clavicleL', 0.45], ['upperArmL', 0.4], ['chest', 0.15]]);
  for (let i = 0; i < 3; i++) {
    const r = (0.088 + i * 0.017) * armT;
    const top = a.shLPt.y + (0.076 - i * 0.056) * armT;
    const profile: Array<[number, number]> = [
      [0.02 * armT, 0.03 * armT],
      [r * 0.62, 0.022 * armT],
      [r * 0.9, -0.012 * armT],
      [r, -0.058 * armT],
      [r * 1.06, -0.074 * armT],
      [r * 0.97, -0.078 * armT],
      [r * 0.86, -0.03 * armT],
      [r * 0.5, 0.004 * armT],
    ];
    (i === 1 ? buckets.trim : buckets.armor).push(
      skinStaticPart(
        lathe(profile.reverse()),
        matTRS(a.shLPt.x - (0.012 + i * 0.012) * armT, top, a.shLPt.z, 0, 0, 0.2),
        i === 2 ? makeWeights([['clavicleL', 0.15], ['upperArmL', 0.85]]) : bellW,
        GLAZE
      )
    );
  }
  buckets.leather.push(
    skinStaticPart(
      new THREE.SphereGeometry(0.088 * armT, segs(20), segs(12), 0, Math.PI * 2, 0, Math.PI * 0.56),
      matTRS(a.shRPt.x + 0.006 * armT, a.shRPt.y - 0.004, a.shRPt.z, 0, 0, -0.34, 1.05, 1, 1.05),
      makeWeights([['clavicleR', 0.5], ['upperArmR', 0.5]]),
      [0.94, 0.9, 0.84]
    )
  );

  // Flared forge gauntlets
  for (const sampler of [a.surfaces.armL, a.surfaces.armR]) {
    buckets.leather.push(
      buildConformalArmorShell(sampler, {
        tMin: 0.7,
        tMax: 0.97,
        thetaMin: 0,
        thetaMax: Math.PI * 2,
        tSegs: segs(6),
        thetaSegs: segs(18),
        innerOffset: 0.004,
        thickness: 0.012,
        profileRidge: (_u, v) => (1 - v) * 0.02,
      })
    );
  }

  // --- Belt, clay flasks and split work apron ---
  buckets.leather.push(
    buildConformalArmorShell(torso, {
      tMin: 0.2,
      tMax: 0.265,
      thetaMin: 0,
      thetaMax: Math.PI * 2,
      tSegs: 3,
      thetaSegs: segs(28),
      innerOffset: 0.006,
      thickness: 0.018,
    })
  );
  const ring = torso(0.232, Math.PI * 0.5);
  buckets.steel.push(
    skinStaticPart(new THREE.TorusGeometry(0.04, 0.009, 8, round), matOnSurface(ring, 0.03), ring.weight)
  );
  [0.02, 0.11, 0.98].forEach((ang, i) => {
    const s = torso(0.19, Math.PI * ang);
    const at = s.position.clone().addScaledVector(s.normal, 0.045);
    buckets.trim.push(
      skinStaticPart(
        lathe([
          [0.0005, -0.056],
          [0.028, -0.05],
          [0.035, -0.012],
          [0.026, 0.022],
          [0.013, 0.036],
          [0.017, 0.05],
          [0.0005, 0.05],
        ]),
        matTRS(at.x, at.y, at.z, 0, 0, (i - 1) * 0.1),
        pelvisW,
        [0.8, 0.62, 0.48]
      )
    );
  });

  const apronTopW = makeWeights([['pelvis', 0.9], ['spine', 0.1]]);
  const addApron = (side: -1 | 1, back: boolean) => {
    const thigh: SkinnedBoneName = side < 0 ? 'thighL' : 'thighR';
    const tail: SkinnedBoneName = side < 0 ? 'coatTailL' : 'coatTailR';
    const hemW = makeWeights([[thigh, back ? 0.45 : 0.72], [tail, back ? 0.55 : 0.28]]);
    const dir = back ? -1 : 1;
    const drop = a.pelvisPt.y * (back ? 0.68 : 0.6);
    buckets.clothFlow.push(
      buildSculptedClothSheet({
        uSegs: segs(10),
        vSegs: segs(14),
        rgbTint: back ? [0.82, 0.8, 0.8] : GLAZE,
        evaluate: (u, v) => {
          const spread = THREE.MathUtils.lerp(1, 1.22, v);
          const x = side * (0.008 + u * a.hipHalfW * 1.02 * spread);
          const wrap = Math.sqrt(Math.max(0, 1 - Math.pow(u * 0.92, 2)));
          const fold = Math.sin(u * Math.PI * 3 + side) * 0.013 * v;
          const z =
            a.pelvisPt.z +
            dir * (a.chestDepth * 0.98 * (0.35 + 0.65 * wrap) + 0.03 + 0.045 * v) +
            fold;
          const y = a.pelvisPt.y + 0.03 - v * drop - u * 0.03 * v;
          return {
            pos: new THREE.Vector3(x, y, z),
            weight: blendWeights(apronTopW, hemW, Math.min(1, v * 1.5)),
            ao: THREE.MathUtils.clamp(0.95 + fold * 9 - v * 0.08, 0.7, 1.05),
          };
        },
      })
    );
  };
  addApron(-1, false);
  addApron(1, false);
  addApron(-1, true);
  addApron(1, true);

  // --- Legs: knee domes and two-course shin tiles ---
  for (const sampler of [a.surfaces.legL, a.surfaces.legR]) {
    const knee = sampler(0.54, Math.PI * 0.5);
    const kneeRadius = 0.078 * Math.sqrt(cfg.proportions.legThickness) * Math.pow(cfg.widthScale, 0.2);
    buckets.trim.push(
      skinStaticPart(
        new THREE.SphereGeometry(kneeRadius, round, segs(12)),
        matOnSurface(knee, -kneeRadius * 0.12, 1.02, 1.12, 0.62),
        knee.weight,
        CLAY
      )
    );
    for (const [tMin, tMax, lift] of [
      [0.61, 0.76, 0.006],
      [0.74, 0.92, 0.002],
    ]) {
      buckets.armor.push(
        buildConformalArmorShell(sampler, {
          tMin,
          tMax,
          thetaMin: Math.PI * 0.08,
          thetaMax: Math.PI * 0.92,
          tSegs: segs(5),
          thetaSegs: segs(12),
          innerOffset: 0.003 + lift,
          thickness: 0.012,
        })
      );
    }
  }

  // --- Pack: ribbed bellows and one crooked flue ---
  if (cfg.equipment.backPack) {
    const py = a.chestPt.y + a.torsoH * 0.12;
    const pz = a.chestPt.z - a.chestDepth * 1.05 - 0.07;
    const bellows: Array<[number, number]> = [[0.0005, -0.15]];
    for (let i = 0; i <= 10; i++) bellows.push([i % 2 ? 0.078 : 0.102, -0.15 + i * 0.03]);
    bellows.push([0.0005, 0.15]);
    buckets.leather.push(
      skinStaticPart(lathe(bellows), matTRS(0, py, pz, 0, 0, Math.PI / 2, 1, 1.15, 1), chestW)
    );
    for (const side of [-1, 1]) {
      buckets.trim.push(
        skinStaticPart(
          new THREE.CylinderGeometry(0.114, 0.114, 0.026, round),
          matTRS(side * 0.182, py, pz, 0, 0, Math.PI / 2),
          chestW
        )
      );
    }
    const flue = [
      new THREE.Vector3(0.13, py + 0.06, pz),
      new THREE.Vector3(0.15, py + 0.2, pz - 0.02),
      new THREE.Vector3(0.22, py + 0.3, pz - 0.03),
      new THREE.Vector3(0.22, py + 0.46, pz - 0.03),
    ];
    buckets.steel.push(buildRibbedHoseGeo(flue, 0.034, chestW, chestW, segs(26), 12));
    buckets.steel.push(
      skinStaticPart(
        new THREE.ConeGeometry(0.066, 0.05, round),
        matTRS(0.22, py + 0.49, pz - 0.03, 0, 0, 0.12),
        chestW,
        GLAZE_DARK
      )
    );
    buckets.leather.push(
      buildRibbedHoseGeo(
        [
          new THREE.Vector3(-0.17, py + 0.05, pz + 0.03),
          new THREE.Vector3(-a.chestHalfW * 0.95, a.neckPt.y + 0.02, a.chestPt.z - 0.02),
          new THREE.Vector3(-0.1 * hs, hy - 0.1 * hs, hz + 0.08 * hs),
        ],
        0.019,
        chestW,
        headW,
        segs(20),
        8
      )
    );
  }
}
