import * as THREE from 'three';
import { HouseId } from '../types/game';
import { ModelDetailTier } from './sculptedGeometry';

const portraitFaceCache = new Map<string, THREE.CanvasTexture>();

function hexToRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function rgbStr(r: number, g: number, b: number, a = 1): string {
  const cr = Math.max(0, Math.min(255, Math.round(r)));
  const cg = Math.max(0, Math.min(255, Math.round(g)));
  const cb = Math.max(0, Math.min(255, Math.round(b)));
  return a >= 0.999 ? `rgb(${cr},${cg},${cb})` : `rgba(${cr},${cg},${cb},${a.toFixed(3)})`;
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/**
 * Generates and caches a UV-aligned procedural tabletop portrait texture for unmasked craniums.
 * Matches buildSculptedCraniumGeo's exact LatheGeometry UV layout:
 * - u = 0.50 is dead-center front face (+Z)
 * - eye sockets sit at u = 0.50 ± 0.0573, y = 0.022 -> canvasY = 0.498 * H
 * - brow ridge at y = 0.047 -> canvasY = 0.402 * H
 * - nose tip/nostrils at y = -0.014 -> canvasY = 0.636 * H
 * - mouth parting at y = -0.049 -> canvasY = 0.770 * H
 * - chin at y = -0.084 -> canvasY = 0.904 * H
 */
export function getPortraitFaceTexture(
  houseId: HouseId,
  skinHex: number,
  hairHex: number,
  accentHex: number,
  variant: number,
  tier: ModelDetailTier,
  battleScarLevel: 0 | 1 | 2 = 0
): THREE.CanvasTexture {
  // Quantize inputs slightly so cache stays compact across large gangs
  const qSkin = skinHex & 0xf8f8f8;
  const qHair = hairHex & 0xf0f0f0;
  const qAccent = accentHex & 0xf0f0f0;
  const vKey = ((variant % 4) + 4) % 4;
  const size = tier === 'low' ? 256 : 512;
  const cacheKey = `${houseId}|${qSkin}|${qHair}|${qAccent}|${vKey}|${size}|s${battleScarLevel}`;
  const cached = portraitFaceCache.get(cacheKey);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const W = size;
    const H = size;
    const cx = W * 0.5;
    const skin = hexToRgb(skinHex);
    const hair = hexToRgb(hairHex);
    const accent = hexToRgb(accentHex);

    const warmShadow = mixRgb(skin, [64, 28, 22], 0.48);
    const deepCrease = mixRgb(skin, [32, 16, 14], 0.68);
    const cheekWarm = mixRgb(skin, [196, 86, 78], houseId === 'delaque' ? 0.08 : 0.24);
    const highlight = mixRgb(skin, [255, 244, 232], 0.28);
    const lipBase =
      houseId === 'escher'
        ? mixRgb(accent, [92, 18, 44], 0.45)
        : houseId === 'delaque'
        ? mixRgb(skin, [72, 66, 78], 0.45)
        : mixRgb(skin, [132, 58, 56], 0.42);

    // 1. Neutral skin base (kept bright enough so vertex AO + PBR shading stay crisp)
    ctx.fillStyle = rgbStr(skin[0], skin[1], skin[2]);
    ctx.fillRect(0, 0, W, H);

    // Subtle organic skin pore / painterly warmth variation
    let seed = (skinHex ^ (vKey * 9137) ^ houseId.charCodeAt(0) * 131) >>> 0;
    const nextR = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const mottleCount = tier === 'low' ? 140 : 320;
    for (let i = 0; i < mottleCount; i++) {
      const mx = nextR() * W;
      const my = nextR() * H;
      const mr = (0.008 + nextR() * 0.022) * W;
      ctx.fillStyle =
        i % 2 === 0
          ? rgbStr(highlight[0], highlight[1], highlight[2], 0.045)
          : rgbStr(warmShadow[0], warmShadow[1], warmShadow[2], 0.055);
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Sculpted facial planes: forehead/nose/cheekbone zenithal lift + temple/jaw/under-chin wash
    const drawSoftBlob = (
      x: number,
      y: number,
      rx: number,
      ry: number,
      color: [number, number, number],
      alpha: number
    ) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, ry / Math.max(0.001, rx));
      const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      grad.addColorStop(0, rgbStr(color[0], color[1], color[2], alpha));
      grad.addColorStop(1, rgbStr(color[0], color[1], color[2], 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    // Subtle warm neck / underside jaw shadow
    const chinGrad = ctx.createLinearGradient(0, H * 0.84, 0, H);
    chinGrad.addColorStop(0, rgbStr(warmShadow[0], warmShadow[1], warmShadow[2], 0));
    chinGrad.addColorStop(1, rgbStr(deepCrease[0], deepCrease[1], deepCrease[2], 0.45));
    ctx.fillStyle = chinGrad;
    ctx.fillRect(0, H * 0.84, W, H * 0.16);

    // Forehead & nasal bridge zenithal highlight
    drawSoftBlob(cx, H * 0.34, W * 0.08, H * 0.065, highlight, 0.28);
    drawSoftBlob(cx, H * 0.56, W * 0.018, H * 0.075, highlight, 0.34);
    drawSoftBlob(cx, H * 0.62, W * 0.02, H * 0.022, highlight, 0.32);
    drawSoftBlob(cx, H * 0.895, W * 0.032, H * 0.028, highlight, 0.24);

    // Cheekbone warmth & subtle cheek hollow contour
    [-1, 1].forEach((side) => {
      const ex = cx + side * W * 0.0573;
      const cheekX = cx + side * W * 0.082;
      drawSoftBlob(cheekX, H * 0.605, W * 0.044, H * 0.038, cheekWarm, houseId === 'squats' ? 0.36 : 0.22);
      drawSoftBlob(
        cx + side * W * 0.09,
        H * 0.72,
        W * 0.038,
        H * 0.058,
        warmShadow,
        houseId === 'delaque' || houseId === 'cawdor' ? 0.38 : 0.2
      );
      // Temple recess shadow
      drawSoftBlob(cx + side * W * 0.125, H * 0.44, W * 0.04, H * 0.055, warmShadow, 0.22);

      // Deep orbital eye-socket wash (frames the recessed eye socket cleanly at every zoom!)
      drawSoftBlob(ex, H * 0.498, W * 0.034, H * 0.032, warmShadow, 0.56);
      drawSoftBlob(ex, H * 0.492, W * 0.026, H * 0.02, deepCrease, 0.48);

      // Painted expressive eye (sclera, colored iris, pupil & crisp catchlight)
      const eyeW = W * 0.0185;
      const eyeH = H * 0.0105;
      ctx.fillStyle =
        houseId === 'chaos_helot' || houseId === 'corpsegrinder'
          ? 'rgba(225, 206, 198, 0.94)'
          : houseId === 'genestealer'
          ? 'rgba(224, 212, 232, 0.94)'
          : 'rgba(236, 232, 224, 0.95)';
      ctx.beginPath();
      ctx.ellipse(ex, H * 0.498, eyeW, eyeH, side * -0.05, 0, Math.PI * 2);
      ctx.fill();

      // Iris tuned to faction palette
      const irisColor =
        houseId === 'escher'
          ? 'rgb(44, 152, 134)'
          : houseId === 'vansaar' || houseId === 'spyrers'
          ? 'rgb(56, 168, 214)'
          : houseId === 'chaos_helot' || houseId === 'corpsegrinder'
          ? 'rgb(168, 42, 34)'
          : houseId === 'genestealer'
          ? 'rgb(142, 74, 186)'
          : houseId === 'delaque'
          ? 'rgb(64, 96, 108)'
          : vKey % 2 === 0
          ? 'rgb(74, 102, 118)'
          : 'rgb(104, 72, 46)';
      ctx.fillStyle = irisColor;
      ctx.beginPath();
      ctx.arc(ex, H * 0.498, W * 0.0086, 0, Math.PI * 2);
      ctx.fill();

      // Dark pupil + bright specular catchlight
      ctx.fillStyle = 'rgb(14, 14, 18)';
      ctx.beginPath();
      ctx.arc(ex, H * 0.498, W * 0.0044, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 252, 246, 0.88)';
      ctx.beginPath();
      ctx.arc(ex + W * 0.0032, H * 0.494, W * 0.0022, 0, Math.PI * 2);
      ctx.fill();

      // Upper lash line & lower lid crease
      ctx.strokeStyle = rgbStr(deepCrease[0], deepCrease[1], deepCrease[2], 0.88);
      ctx.lineWidth = Math.max(1.8, W * 0.0056);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - side * W * 0.023, H * 0.498);
      ctx.quadraticCurveTo(ex, H * 0.478, ex + side * W * 0.024, H * 0.496);
      ctx.stroke();

      ctx.strokeStyle = rgbStr(warmShadow[0], warmShadow[1], warmShadow[2], 0.52);
      ctx.lineWidth = Math.max(1.0, W * 0.0028);
      ctx.beginPath();
      ctx.moveTo(ex - side * W * 0.019, H * 0.506);
      ctx.quadraticCurveTo(ex, H * 0.514, ex + side * W * 0.020, H * 0.505);
      ctx.stroke();

      // Defined sculpted eyebrow hair stroke
      ctx.strokeStyle = rgbStr(hair[0], hair[1], hair[2], 0.84);
      ctx.lineWidth = Math.max(2.6, W * 0.0108);
      ctx.beginPath();
      ctx.moveTo(ex - side * W * 0.028, H * 0.422);
      ctx.quadraticCurveTo(ex + side * W * 0.004, H * 0.398, ex + side * W * 0.034, H * 0.415);
      ctx.stroke();
    });

    // 3. Sculpted nose underside shadow + crisp nostril accents + philtrum
    drawSoftBlob(cx, H * 0.665, W * 0.028, H * 0.016, warmShadow, 0.48);
    [-1, 1].forEach((side) => {
      drawSoftBlob(cx + side * W * 0.0155, H * 0.648, W * 0.0085, H * 0.0065, deepCrease, 0.72);
      // Nasolabial fold line
      ctx.strokeStyle = rgbStr(warmShadow[0], warmShadow[1], warmShadow[2], 0.26);
      ctx.lineWidth = Math.max(1.2, W * 0.004);
      ctx.beginPath();
      ctx.moveTo(cx + side * W * 0.024, H * 0.642);
      ctx.quadraticCurveTo(cx + side * W * 0.044, H * 0.705, cx + side * W * 0.042, H * 0.775);
      ctx.stroke();
    });

    // 4. Crisp sculpted lips & mouth parting shadow
    ctx.fillStyle = rgbStr(lipBase[0], lipBase[1], lipBase[2], houseId === 'escher' ? 0.82 : 0.48);
    ctx.beginPath();
    ctx.moveTo(cx - W * 0.036, H * 0.768);
    ctx.quadraticCurveTo(cx - W * 0.014, H * 0.728, cx, H * 0.744);
    ctx.quadraticCurveTo(cx + W * 0.014, H * 0.728, cx + W * 0.036, H * 0.768);
    ctx.closePath();
    ctx.fill();

    const lowerLipCol = mixRgb(lipBase, highlight, 0.22);
    ctx.fillStyle = rgbStr(lowerLipCol[0], lowerLipCol[1], lowerLipCol[2], houseId === 'escher' ? 0.84 : 0.46);
    ctx.beginPath();
    ctx.moveTo(cx - W * 0.032, H * 0.772);
    ctx.quadraticCurveTo(cx, H * 0.818, cx + W * 0.032, H * 0.772);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = rgbStr(deepCrease[0], deepCrease[1], deepCrease[2], 0.86);
    ctx.lineWidth = Math.max(1.5, W * 0.0048);
    ctx.beginPath();
    ctx.moveTo(cx - W * 0.037, H * 0.769);
    ctx.quadraticCurveTo(cx, H * 0.775, cx + W * 0.037, H * 0.769);
    ctx.stroke();
    drawSoftBlob(cx, H * 0.832, W * 0.028, H * 0.014, warmShadow, 0.42);

    // 5. HOUSE-SPECIFIC SIGNATURE PORTRAIT DETAILS ACROSS ALL 15 FACTIONS
    const paintStubble = (strength = 0.34, fullBeard = false) => {
      const stubbleColor = mixRgb(skin, hair, fullBeard ? 0.68 : 0.48);
      drawSoftBlob(cx, H * 0.862, W * 0.102, H * 0.092, stubbleColor, strength);
      [-1, 1].forEach((s) => {
        drawSoftBlob(cx + s * W * 0.084, H * 0.788, W * 0.062, H * 0.072, stubbleColor, strength * 0.9);
      });
      // Stippled stubble grain
      const dots = fullBeard ? 260 : 140;
      ctx.fillStyle = rgbStr(hair[0], hair[1], hair[2], fullBeard ? 0.56 : 0.34);
      for (let d = 0; d < dots; d++) {
        const dx = cx + (nextR() - 0.5) * W * 0.21;
        const dy = H * (0.72 + nextR() * 0.22);
        if (Math.abs(dx - cx) < W * 0.044 && dy > H * 0.73 && dy < H * 0.805) continue;
        ctx.fillRect(dx, dy, Math.max(1, W * 0.0028), Math.max(1, H * 0.0038));
      }
    };

    if (houseId === 'escher') {
      [-1, 1].forEach((side) => {
        const ex = cx + side * W * 0.0573;
        ctx.strokeStyle = 'rgba(18, 12, 24, 0.94)';
        ctx.lineWidth = Math.max(2.2, W * 0.0068);
        ctx.beginPath();
        ctx.moveTo(ex - side * W * 0.025, H * 0.495);
        ctx.quadraticCurveTo(ex + side * W * 0.005, H * 0.468, ex + side * W * 0.044, H * 0.474);
        ctx.stroke();

        ctx.strokeStyle = rgbStr(accent[0], accent[1], accent[2], 0.84);
        ctx.lineWidth = Math.max(2.2, W * 0.0075);
        ctx.beginPath();
        ctx.moveTo(ex + side * W * 0.004, H * 0.578);
        ctx.lineTo(ex + side * W * 0.056, H * 0.556);
        ctx.stroke();
        if (vKey % 2 === 0) {
          ctx.beginPath();
          ctx.moveTo(ex + side * W * 0.012, H * 0.606);
          ctx.lineTo(ex + side * W * 0.052, H * 0.588);
          ctx.stroke();
        }
      });
    } else if (houseId === 'goliath') {
      paintStubble(0.28, false);
      const scarSide = vKey % 2 === 0 ? 1 : -1;
      ctx.strokeStyle = 'rgba(128, 42, 38, 0.76)';
      ctx.lineWidth = Math.max(2.0, W * 0.0062);
      ctx.beginPath();
      ctx.moveTo(cx + scarSide * W * 0.036, H * 0.35);
      ctx.lineTo(cx + scarSide * W * 0.086, H * 0.62);
      ctx.stroke();
      ctx.strokeStyle = rgbStr(highlight[0], highlight[1], highlight[2], 0.48);
      ctx.lineWidth = Math.max(1.0, W * 0.003);
      ctx.beginPath();
      ctx.moveTo(cx + scarSide * W * 0.039, H * 0.35);
      ctx.lineTo(cx + scarSide * W * 0.089, H * 0.62);
      ctx.stroke();

      // Glabella scowl furrow & dermal forehead rivets
      ctx.strokeStyle = rgbStr(deepCrease[0], deepCrease[1], deepCrease[2], 0.68);
      ctx.lineWidth = Math.max(1.6, W * 0.0045);
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.moveTo(cx + s * W * 0.011, H * 0.39);
        ctx.lineTo(cx + s * W * 0.009, H * 0.445);
        ctx.stroke();
        ctx.fillStyle = 'rgba(176, 184, 194, 0.88)';
        ctx.beginPath();
        ctx.arc(cx + s * W * 0.032, H * 0.315, W * 0.007, 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (houseId === 'orlock' || houseId === 'squats') {
      paintStubble(houseId === 'squats' ? 0.52 : 0.38, houseId === 'squats');
      if (houseId === 'orlock' && vKey % 2 === 1) {
        drawSoftBlob(cx + W * 0.068, H * 0.62, W * 0.036, H * 0.02, [40, 36, 32], 0.38);
      }
      if (houseId === 'squats') {
        // Thick weathered brows + ruddy nose bridge
        drawSoftBlob(cx, H * 0.605, W * 0.032, H * 0.024, cheekWarm, 0.34);
      }
    } else if (houseId === 'delaque') {
      ctx.strokeStyle = rgbStr(accent[0], accent[1], accent[2], 0.58);
      ctx.lineWidth = Math.max(1.3, W * 0.0038);
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.moveTo(cx + s * W * 0.092, H * 0.46);
        ctx.lineTo(cx + s * W * 0.128, H * 0.43);
        ctx.lineTo(cx + s * W * 0.145, H * 0.48);
        ctx.stroke();
      });
    } else if (houseId === 'vansaar' || houseId === 'spyrers') {
      ctx.strokeStyle = rgbStr(accent[0], accent[1], accent[2], 0.82);
      ctx.lineWidth = Math.max(1.5, W * 0.0042);
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.moveTo(cx + s * W * 0.085, H * 0.48);
        ctx.lineTo(cx + s * W * 0.125, H * 0.455);
        ctx.lineTo(cx + s * W * 0.15, H * 0.455);
        ctx.stroke();
        ctx.fillStyle = rgbStr(accent[0], accent[1], accent[2], 0.94);
        ctx.beginPath();
        ctx.arc(cx + s * W * 0.125, H * 0.455, W * 0.0055, 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (houseId === 'cawdor') {
      paintStubble(0.28, false);
      drawSoftBlob(cx - W * 0.06, H * 0.66, W * 0.042, H * 0.028, [34, 28, 24], 0.44);
      drawSoftBlob(cx + W * 0.052, H * 0.72, W * 0.036, H * 0.024, [34, 28, 24], 0.36);
      ctx.strokeStyle = 'rgba(32, 26, 22, 0.68)';
      ctx.lineWidth = Math.max(2.0, W * 0.0065);
      ctx.beginPath();
      ctx.moveTo(cx, H * 0.285);
      ctx.lineTo(cx, H * 0.375);
      ctx.moveTo(cx - W * 0.024, H * 0.322);
      ctx.lineTo(cx + W * 0.024, H * 0.322);
      ctx.stroke();
    } else if (houseId === 'genestealer') {
      drawSoftBlob(cx, H * 0.31, W * 0.088, H * 0.068, [96, 56, 134], 0.38);
      [-1, 1].forEach((s) => {
        ctx.strokeStyle = 'rgba(88, 42, 128, 0.58)';
        ctx.lineWidth = Math.max(1.5, W * 0.0044);
        ctx.beginPath();
        ctx.moveTo(cx + s * W * 0.068, H * 0.36);
        ctx.quadraticCurveTo(cx + s * W * 0.095, H * 0.31, cx + s * W * 0.048, H * 0.25);
        ctx.stroke();
      });
    } else if (houseId === 'corpsegrinder' || houseId === 'chaos_helot') {
      // Ritual crimson warpaint bands across eyes/cheeks + forehead brand
      [-1, 1].forEach((s) => {
        drawSoftBlob(cx + s * W * 0.062, H * 0.515, W * 0.048, H * 0.028, [138, 18, 24], 0.56);
      });
      ctx.strokeStyle = 'rgba(148, 22, 28, 0.78)';
      ctx.lineWidth = Math.max(1.8, W * 0.0052);
      ctx.beginPath();
      ctx.moveTo(cx - W * 0.025, H * 0.30);
      ctx.lineTo(cx + W * 0.025, H * 0.36);
      ctx.moveTo(cx + W * 0.025, H * 0.30);
      ctx.lineTo(cx - W * 0.025, H * 0.36);
      ctx.moveTo(cx, H * 0.285);
      ctx.lineTo(cx, H * 0.375);
      ctx.stroke();
    } else if (houseId === 'enforcers' || houseId === 'venators') {
      paintStubble(0.32, false);
      // Crisp tactical brow scar or precinct barcode tattoo on temple
      ctx.strokeStyle = 'rgba(24, 30, 38, 0.56)';
      ctx.lineWidth = Math.max(1.2, W * 0.0034);
      for (let b = 0; b < 4; b++) {
        ctx.beginPath();
        ctx.moveTo(cx + W * (0.102 + b * 0.007), H * 0.42);
        ctx.lineTo(cx + W * (0.102 + b * 0.007), H * 0.465);
        ctx.stroke();
      }
    } else if (houseId === 'nomads') {
      // Sun-baked ash-dust cheek paint & ochre desert glare streaks below eyes
      [-1, 1].forEach((s) => {
        ctx.strokeStyle = 'rgba(182, 134, 62, 0.74)';
        ctx.lineWidth = Math.max(2.2, W * 0.007);
        ctx.beginPath();
        ctx.moveTo(cx + s * W * 0.032, H * 0.565);
        ctx.lineTo(cx + s * W * 0.095, H * 0.545);
        ctx.stroke();
      });
    } else if (houseId === 'outcasts') {
      paintStubble(0.34, false);
      drawSoftBlob(cx - W * 0.055, H * 0.62, W * 0.046, H * 0.032, [44, 38, 32], 0.36);
    }

    // 9. Veteran Scars & Lasting-Injury Facial Weathering (0 extra triangles / draw calls!)
    if (battleScarLevel >= 1) {
      const side = vKey % 2 === 0 ? 1 : -1;
      // Diagonal healed crimson-pale slash across brow & cheek
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(128, 36, 38, 0.78)';
      ctx.lineWidth = Math.max(2.2, W * 0.0068);
      ctx.beginPath();
      ctx.moveTo(cx + side * W * 0.032, H * 0.36);
      ctx.quadraticCurveTo(
        cx + side * W * 0.064,
        H * 0.51,
        cx + side * W * 0.088,
        H * 0.67
      );
      ctx.stroke();

      // Raised pale scar ridge highlight
      ctx.strokeStyle = 'rgba(235, 196, 186, 0.52)';
      ctx.lineWidth = Math.max(1.0, W * 0.0028);
      ctx.beginPath();
      ctx.moveTo(cx + side * W * 0.035, H * 0.365);
      ctx.quadraticCurveTo(
        cx + side * W * 0.067,
        H * 0.515,
        cx + side * W * 0.091,
        H * 0.672
      );
      ctx.stroke();

      // Fine surgical staple / stitch ticks along scar
      ctx.strokeStyle = 'rgba(42, 34, 34, 0.72)';
      ctx.lineWidth = Math.max(1.1, W * 0.0028);
      for (let st = 0; st < 4; st++) {
        const t = 0.2 + st * 0.2;
        const sx = cx + side * W * (0.032 + t * 0.056);
        const sy = H * (0.36 + t * 0.31);
        ctx.beginPath();
        ctx.moveTo(sx - W * 0.009, sy + H * 0.004);
        ctx.lineTo(sx + W * 0.009, sy - H * 0.004);
        ctx.stroke();
      }

      if (battleScarLevel >= 2) {
        // Lasting Injury: weathered leather tactical eyepatch & diagonal head strap
        const eyeX = cx - side * W * 0.057;
        const eyeY = H * 0.498;
        ctx.strokeStyle = 'rgba(26, 22, 20, 0.92)';
        ctx.lineWidth = Math.max(3.0, W * 0.011);
        ctx.beginPath();
        ctx.moveTo(cx - side * W * 0.24, H * 0.38);
        ctx.lineTo(eyeX, eyeY);
        ctx.lineTo(cx + side * W * 0.22, H * 0.62);
        ctx.stroke();

        ctx.fillStyle = '#1b1715';
        ctx.beginPath();
        ctx.ellipse(eyeX, eyeY, W * 0.036, H * 0.029, -side * 0.14, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(138, 114, 84, 0.65)';
        ctx.lineWidth = Math.max(1.2, W * 0.003);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = tier === 'high' ? 8 : 4;
  tex.needsUpdate = true;
  portraitFaceCache.set(cacheKey, tex);
  return tex;
}
