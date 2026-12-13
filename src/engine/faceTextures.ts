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
  tier: ModelDetailTier
): THREE.CanvasTexture {
  // Quantize inputs slightly so cache stays compact across large gangs
  const qSkin = skinHex & 0xf8f8f8;
  const qHair = hairHex & 0xf0f0f0;
  const qAccent = accentHex & 0xf0f0f0;
  const vKey = ((variant % 4) + 4) % 4;
  const size = tier === 'low' ? 256 : 512;
  const cacheKey = `${houseId}|${qSkin}|${qHair}|${qAccent}|${vKey}|${size}`;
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

      // Deep orbital eye-socket wash (frames the 3D eyeball cleanly at every zoom!)
      drawSoftBlob(ex, H * 0.498, W * 0.034, H * 0.032, warmShadow, 0.56);
      drawSoftBlob(ex, H * 0.492, W * 0.026, H * 0.02, deepCrease, 0.48);

      // Upper lash line & outer corner crease
      ctx.strokeStyle = rgbStr(deepCrease[0], deepCrease[1], deepCrease[2], 0.82);
      ctx.lineWidth = Math.max(1.6, W * 0.0052);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - side * W * 0.024, H * 0.496);
      ctx.quadraticCurveTo(ex, H * 0.474, ex + side * W * 0.026, H * 0.494);
      ctx.stroke();

      // Subtle painted eyebrow shadow beneath the 3D brow arch
      ctx.strokeStyle = rgbStr(hair[0], hair[1], hair[2], 0.62);
      ctx.lineWidth = Math.max(2.2, W * 0.0095);
      ctx.beginPath();
      ctx.moveTo(ex - side * W * 0.026, H * 0.415);
      ctx.quadraticCurveTo(ex + side * W * 0.004, H * 0.396, ex + side * W * 0.032, H * 0.412);
      ctx.stroke();
    });

    // 3. Sculpted nose underside shadow + crisp nostril accents + philtrum
    drawSoftBlob(cx, H * 0.665, W * 0.028, H * 0.016, warmShadow, 0.48);
    [-1, 1].forEach((side) => {
      drawSoftBlob(cx + side * W * 0.0155, H * 0.648, W * 0.0085, H * 0.0065, deepCrease, 0.72);
      // Nasolabial fold line
      ctx.strokeStyle = rgbStr(warmShadow[0], warmShadow[1], warmShadow[2], 0.24);
      ctx.lineWidth = Math.max(1.2, W * 0.004);
      ctx.beginPath();
      ctx.moveTo(cx + side * W * 0.024, H * 0.642);
      ctx.quadraticCurveTo(cx + side * W * 0.044, H * 0.705, cx + side * W * 0.042, H * 0.775);
      ctx.stroke();
    });

    // 4. Crisp sculpted lips & mouth parting shadow
    // Upper lip (cupid's bow)
    ctx.fillStyle = rgbStr(lipBase[0], lipBase[1], lipBase[2], houseId === 'escher' ? 0.78 : 0.46);
    ctx.beginPath();
    ctx.moveTo(cx - W * 0.036, H * 0.768);
    ctx.quadraticCurveTo(cx - W * 0.014, H * 0.728, cx, H * 0.744);
    ctx.quadraticCurveTo(cx + W * 0.014, H * 0.728, cx + W * 0.036, H * 0.768);
    ctx.closePath();
    ctx.fill();

    // Lower lip fullness + subtle lip highlight
    const lowerLipCol = mixRgb(lipBase, highlight, 0.22);
    ctx.fillStyle = rgbStr(lowerLipCol[0], lowerLipCol[1], lowerLipCol[2], houseId === 'escher' ? 0.82 : 0.44);
    ctx.beginPath();
    ctx.moveTo(cx - W * 0.032, H * 0.772);
    ctx.quadraticCurveTo(cx, H * 0.818, cx + W * 0.032, H * 0.772);
    ctx.closePath();
    ctx.fill();

    // Dark mouth parting crease + chin cleft shadow
    ctx.strokeStyle = rgbStr(deepCrease[0], deepCrease[1], deepCrease[2], 0.85);
    ctx.lineWidth = Math.max(1.5, W * 0.0048);
    ctx.beginPath();
    ctx.moveTo(cx - W * 0.037, H * 0.769);
    ctx.quadraticCurveTo(cx, H * 0.775, cx + W * 0.037, H * 0.769);
    ctx.stroke();
    drawSoftBlob(cx, H * 0.832, W * 0.028, H * 0.014, warmShadow, 0.42);

    // 5. HOUSE-SPECIFIC SIGNATURE PORTRAIT DETAILS (readable up close & at mid-zoom)
    if (houseId === 'escher') {
      // Sharp kohl winged eyeliner + vibrant hive-queen war-paint cheek streaks
      [-1, 1].forEach((side) => {
        const ex = cx + side * W * 0.0573;
        ctx.strokeStyle = 'rgba(18, 12, 24, 0.92)';
        ctx.lineWidth = Math.max(2.2, W * 0.0068);
        ctx.beginPath();
        ctx.moveTo(ex - side * W * 0.025, H * 0.495);
        ctx.quadraticCurveTo(ex + side * W * 0.005, H * 0.468, ex + side * W * 0.044, H * 0.474);
        ctx.stroke();

        // Twin war-paint stripes across upper cheek
        ctx.strokeStyle = rgbStr(accent[0], accent[1], accent[2], 0.82);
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
      // Weathered diagonal forge-scar across brow/cheek + heavy frown furrow + dermal forehead studs
      const scarSide = vKey % 2 === 0 ? 1 : -1;
      ctx.strokeStyle = 'rgba(128, 42, 38, 0.72)';
      ctx.lineWidth = Math.max(2.0, W * 0.006);
      ctx.beginPath();
      ctx.moveTo(cx + scarSide * W * 0.036, H * 0.35);
      ctx.lineTo(cx + scarSide * W * 0.086, H * 0.62);
      ctx.stroke();
      ctx.strokeStyle = rgbStr(highlight[0], highlight[1], highlight[2], 0.45);
      ctx.lineWidth = Math.max(1.0, W * 0.003);
      ctx.beginPath();
      ctx.moveTo(cx + scarSide * W * 0.039, H * 0.35);
      ctx.lineTo(cx + scarSide * W * 0.089, H * 0.62);
      ctx.stroke();

      // Glabella scowl furrow & dermal forehead rivets
      ctx.strokeStyle = rgbStr(deepCrease[0], deepCrease[1], deepCrease[2], 0.62);
      ctx.lineWidth = Math.max(1.6, W * 0.0045);
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.moveTo(cx + s * W * 0.011, H * 0.39);
        ctx.lineTo(cx + s * W * 0.009, H * 0.445);
        ctx.stroke();
        // Steel dermal stud
        ctx.fillStyle = 'rgba(165, 174, 184, 0.85)';
        ctx.beginPath();
        ctx.arc(cx + s * W * 0.032, H * 0.315, W * 0.0065, 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (houseId === 'orlock' || houseId === 'squats') {
      // Rugged jaw stubble & underhive oil/grime smudge across cheekbone
      const stubbleColor = mixRgb(skin, hair, 0.42);
      drawSoftBlob(cx, H * 0.855, W * 0.095, H * 0.088, stubbleColor, 0.32);
      [-1, 1].forEach((s) => {
        drawSoftBlob(cx + s * W * 0.082, H * 0.785, W * 0.058, H * 0.068, stubbleColor, 0.28);
      });
      if (houseId === 'orlock' && vKey % 2 === 1) {
        // Soot/grease smudge across right cheek
        drawSoftBlob(cx + W * 0.068, H * 0.62, W * 0.036, H * 0.02, [40, 36, 32], 0.36);
      }
    } else if (houseId === 'delaque') {
      // Gaunt shadowed temples + dark espionage cyber-circuit ink lines
      ctx.strokeStyle = rgbStr(accent[0], accent[1], accent[2], 0.55);
      ctx.lineWidth = Math.max(1.3, W * 0.0038);
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.moveTo(cx + s * W * 0.092, H * 0.46);
        ctx.lineTo(cx + s * W * 0.128, H * 0.43);
        ctx.lineTo(cx + s * W * 0.145, H * 0.48);
        ctx.stroke();
      });
    } else if (houseId === 'vansaar') {
      // Sleek luminous radiation-suit bio-circuit traces on temples
      ctx.strokeStyle = rgbStr(accent[0], accent[1], accent[2], 0.78);
      ctx.lineWidth = Math.max(1.5, W * 0.0042);
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.moveTo(cx + s * W * 0.085, H * 0.48);
        ctx.lineTo(cx + s * W * 0.125, H * 0.455);
        ctx.lineTo(cx + s * W * 0.15, H * 0.455);
        ctx.stroke();
        ctx.fillStyle = rgbStr(accent[0], accent[1], accent[2], 0.92);
        ctx.beginPath();
        ctx.arc(cx + s * W * 0.125, H * 0.455, W * 0.0055, 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (houseId === 'cawdor') {
      // Ash/soot smears + penitent ash cross on forehead
      drawSoftBlob(cx - W * 0.06, H * 0.66, W * 0.042, H * 0.028, [34, 28, 24], 0.42);
      drawSoftBlob(cx + W * 0.052, H * 0.72, W * 0.036, H * 0.024, [34, 28, 24], 0.34);
      ctx.strokeStyle = 'rgba(32, 26, 22, 0.62)';
      ctx.lineWidth = Math.max(2.0, W * 0.0065);
      ctx.beginPath();
      ctx.moveTo(cx, H * 0.285);
      ctx.lineTo(cx, H * 0.375);
      ctx.moveTo(cx - W * 0.024, H * 0.322);
      ctx.lineTo(cx + W * 0.024, H * 0.322);
      ctx.stroke();
    } else if (houseId === 'genestealer') {
      // Subtle xenos violet/indigo brow ridge mottling & cranial veins
      drawSoftBlob(cx, H * 0.31, W * 0.088, H * 0.068, [96, 56, 134], 0.34);
      [-1, 1].forEach((s) => {
        ctx.strokeStyle = 'rgba(88, 42, 128, 0.52)';
        ctx.lineWidth = Math.max(1.4, W * 0.004);
        ctx.beginPath();
        ctx.moveTo(cx + s * W * 0.068, H * 0.36);
        ctx.quadraticCurveTo(cx + s * W * 0.095, H * 0.31, cx + s * W * 0.048, H * 0.25);
        ctx.stroke();
      });
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = tier === 'high' ? 8 : 4;
  tex.needsUpdate = true;
  portraitFaceCache.set(cacheKey, tex);
  return tex;
}
