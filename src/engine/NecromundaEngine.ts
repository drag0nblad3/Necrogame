import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { getBiomeProfile } from '../data/biomes';
import { ArenaBlueprint, SkirmishFighter, SkirmishState, SkirmishVfxEvent } from '../types/game';
import {
  animateConditionVisuals,
  animateMiniatureRig,
  applyMiniatureLodVisuals,
  createFighterMiniature,
  disposeMiniatureHandle,
  MiniatureHandle,
  MiniatureMotionInput,
  refreshMiniatureEquipment,
  triggerMiniatureCombatAction,
  updateMiniatureStatusPlate,
} from './miniatures';
import {
  loadModelDetailPref,
  ModelDetailPref,
  ModelDetailTier,
  resolveStaticDetailTier,
} from './sculptedGeometry';
import {
  buildArenaTerrain,
  ELEVATION_STEP,
  snapQuarterCoord,
  TerrainBuildResult,
  TILE_SIZE,
  tileToWorld,
  worldToTileCoord,
} from './terrain';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import { CoverOverlay } from './tacticalOverlay';
import type { CoverGuide } from '../game/tacticalGuides';

export interface HighlightTileSpec {
  x: number;
  z: number;
  kind:
    | 'move'
    | 'move_elev1'
    | 'move_elev2'
    | 'move_far'
    | 'charge'
    | 'target'
    | 'threat'
    | 'overwatch'
    | 'blast'
    | 'deploy'
    | 'interact'
    | 'smoke';
}

export interface MovePathPreviewSpec {
  waypoints: { x: number; z: number; elevation: number }[];
  safety: 'safe' | 'caution' | 'danger';
}

export interface LosPreviewSpec {
  from: { x: number; z: number; elevation: number };
  to: { x: number; z: number; elevation: number };
  status: 'clear' | 'cover' | 'blocked';
  blockerPoint?: { x: number; z: number; elevation: number };
  strayRiskPoint?: { x: number; z: number; elevation: number };
  isVendetta?: boolean;
}

export interface AreaPreviewSpec {
  kind: 'blast' | 'template';
  from: { x: number; z: number; elevation: number };
  to: { x: number; z: number; elevation: number };
  color: number;
}

export interface EngineCallbacks {
  onSelectFighter: (fighterId: string) => void;
  onTapTile: (x: number, z: number) => void;
  onHoverTile?: (x: number | null, z: number | null) => void;
  onHoverFighter?: (fighterId: string | null) => void;
  onInspectFighter?: (fighterId: string) => void;
  onInspectTile?: (x: number, z: number) => void;
}

interface ActiveVfxItem {
  obj: THREE.Object3D;
  life: number;
  maxLife: number;
  delay?: number;
  velocity?: THREE.Vector3;
  gravity?: number;
  drag?: number;
  expandRate?: number;
  spinSpeed?: number;
  spinAxis?: 'x' | 'y' | 'z';
  spinRate?: number;
  targetOpacity?: number;
  maxOpacity?: number;
  fadeInFrac?: number;
  isSprite?: boolean;
  isCallout?: boolean;
  isVolumetric?: boolean;
  sharedTex?: boolean;
  baseScale?: number;
  baseWidth?: number;
  baseHeight?: number;
  startScale?: number;
}

interface ActiveMovePath {
  points: THREE.Vector3[];
  cumLengths: number[];
  totalLength: number;
  distance: number;
  bankAngle: number;
  isSprint: boolean;
}

// Reusable scratch objects outside animation loop (Zero GC)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _vec3Dir = new THREE.Vector3();
const _vec3Mid = new THREE.Vector3();
const _pointerNdc = new THREE.Vector2();
const _upVec = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();

function createFloatingCalloutTexture(
  headline: string,
  subLine: string | undefined,
  accentHex: number,
  isBig: boolean
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const hexStr = `#${accentHex.toString(16).padStart(6, '0')}`;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const mainFont = `900 ${isBig ? 50 : 40}px "Barlow Condensed", "Oswald", sans-serif`;
    const subFont = '800 24px "JetBrains Mono", monospace';
    ctx.font = mainFont;
    const headWidth = ctx.measureText(headline).width;
    let subWidth = 0;
    if (subLine) {
      ctx.font = subFont;
      subWidth = ctx.measureText(subLine).width;
    }

    const contentW = Math.max(headWidth, subWidth);
    const padX = isBig ? 44 : 34;
    const plaqueW = Math.min(488, Math.max(180, contentW + padX * 2));
    const plaqueH = subLine ? (isBig ? 132 : 118) : (isBig ? 90 : 78);
    const x0 = (canvas.width - plaqueW) / 2;
    const y0 = (canvas.height - plaqueH) / 2;
    const cut = 14;

    // Chamfered industrial dark-slate tactical plaque
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x0 + cut, y0);
    ctx.lineTo(x0 + plaqueW - cut, y0);
    ctx.lineTo(x0 + plaqueW, y0 + cut);
    ctx.lineTo(x0 + plaqueW, y0 + plaqueH - cut);
    ctx.lineTo(x0 + plaqueW - cut, y0 + plaqueH);
    ctx.lineTo(x0 + cut, y0 + plaqueH);
    ctx.lineTo(x0, y0 + plaqueH - cut);
    ctx.lineTo(x0, y0 + cut);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, y0, 0, y0 + plaqueH);
    grad.addColorStop(0, 'rgba(13, 18, 28, 0.95)');
    grad.addColorStop(1, 'rgba(6, 9, 15, 0.93)');
    ctx.fillStyle = grad;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 5;
    ctx.fill();

    // Crisp rim highlight & top accent bar
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.lineWidth = isBig ? 3.5 : 2.5;
    ctx.strokeStyle = hexStr;
    ctx.stroke();

    ctx.fillStyle = hexStr;
    ctx.fillRect(x0 + cut + 4, y0 + 2, plaqueW - (cut + 4) * 2, isBig ? 5 : 4);
    ctx.restore();

    const mainY = subLine ? y0 + plaqueH * 0.39 : y0 + plaqueH * 0.53;
    ctx.font = mainFont;
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(4, 6, 10, 0.96)';
    ctx.lineJoin = 'round';
    ctx.strokeText(headline, 256, mainY);

    ctx.fillStyle = isBig ? '#fef08a' : hexStr;
    ctx.fillText(headline, 256, mainY);

    if (subLine) {
      ctx.font = subFont;
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(4, 6, 10, 0.92)';
      ctx.strokeText(subLine, 256, y0 + plaqueH * 0.75);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(subLine, 256, y0 + plaqueH * 0.75);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createScorchCraterTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    ctx.clearRect(0, 0, size, size);

    // Outer irregular soot halo
    const sootGrad = ctx.createRadialGradient(cx, cy, 12, cx, cy, 122);
    sootGrad.addColorStop(0, 'rgba(5, 6, 9, 0.94)');
    sootGrad.addColorStop(0.42, 'rgba(12, 14, 19, 0.82)');
    sootGrad.addColorStop(0.72, 'rgba(18, 20, 26, 0.36)');
    sootGrad.addColorStop(1, 'rgba(18, 20, 26, 0)');
    ctx.fillStyle = sootGrad;
    ctx.fillRect(0, 0, size, size);

    // Radiating blast streaks (deterministic seeded look)
    for (let i = 0; i < 28; i++) {
      const ang = (i / 28) * Math.PI * 2 + (i % 3) * 0.08;
      const len = 72 + ((i * 37) % 48);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ang);
      const streak = ctx.createLinearGradient(16, 0, len, 0);
      streak.addColorStop(0, 'rgba(6, 7, 10, 0.75)');
      streak.addColorStop(0.65, 'rgba(18, 20, 24, 0.35)');
      streak.addColorStop(1, 'rgba(18, 20, 24, 0)');
      ctx.fillStyle = streak;
      ctx.beginPath();
      ctx.moveTo(14, -4 - (i % 3));
      ctx.lineTo(len, -1);
      ctx.lineTo(len, 1);
      ctx.lineTo(14, 4 + (i % 3));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Inner blasted crater depression + glowing cooling ember cracks
    const craterGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, 44);
    craterGrad.addColorStop(0, 'rgba(2, 3, 5, 0.98)');
    craterGrad.addColorStop(0.75, 'rgba(22, 16, 14, 0.9)');
    craterGrad.addColorStop(1, 'rgba(22, 16, 14, 0)');
    ctx.fillStyle = craterGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, 44, 0, Math.PI * 2);
    ctx.fill();

    // Glowing cooling ember fissures near rim
    for (let e = 0; e < 14; e++) {
      const ang = (e / 14) * Math.PI * 2 + 0.2;
      const r0 = 18 + (e % 4) * 5;
      const r1 = r0 + 18 + (e % 3) * 8;
      ctx.strokeStyle = e % 2 === 0 ? 'rgba(249, 115, 22, 0.62)' : 'rgba(234, 88, 12, 0.45)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
      ctx.lineTo(cx + Math.cos(ang + 0.08) * r1, cy + Math.sin(ang + 0.08) * r1);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function createPlasmaBurnTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    ctx.clearRect(0, 0, size, size);

    // Dark vitrified slag perimeter
    const base = ctx.createRadialGradient(cx, cy, 8, cx, cy, 116);
    base.addColorStop(0, 'rgba(8, 28, 46, 0.94)');
    base.addColorStop(0.42, 'rgba(6, 14, 24, 0.85)');
    base.addColorStop(0.75, 'rgba(8, 14, 22, 0.38)');
    base.addColorStop(1, 'rgba(8, 14, 22, 0)');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);

    // Superheated cyan plasma core glow
    const core = ctx.createRadialGradient(cx, cy, 2, cx, cy, 52);
    core.addColorStop(0, 'rgba(224, 242, 254, 0.92)');
    core.addColorStop(0.35, 'rgba(56, 189, 248, 0.72)');
    core.addColorStop(0.75, 'rgba(2, 132, 199, 0.25)');
    core.addColorStop(1, 'rgba(2, 132, 199, 0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(cx, cy, 52, 0, Math.PI * 2);
    ctx.fill();

    // Molten plasma veins
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + (i % 2) * 0.14;
      const len = 48 + ((i * 23) % 44);
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(186, 230, 253, 0.78)' : 'rgba(56, 189, 248, 0.56)';
      ctx.lineWidth = i % 2 === 0 ? 2.6 : 1.6;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * 10, cy + Math.sin(ang) * 10);
      ctx.quadraticCurveTo(
        cx + Math.cos(ang + 0.18) * (len * 0.55),
        cy + Math.sin(ang + 0.18) * (len * 0.55),
        cx + Math.cos(ang - 0.05) * len,
        cy + Math.sin(ang - 0.05) * len
      );
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function createChemPoolTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    ctx.clearRect(0, 0, size, size);

    // Organic splattered chem puddle lobes
    const lobes = [
      { x: 0, y: 0, r: 78 },
      { x: 34, y: -18, r: 48 },
      { x: -32, y: 24, r: 52 },
      { x: 22, y: 36, r: 40 },
      { x: -28, y: -26, r: 44 },
      { x: 56, y: 12, r: 24 },
      { x: -54, y: -4, r: 22 },
    ];
    for (const l of lobes) {
      const g = ctx.createRadialGradient(cx + l.x, cy + l.y, 4, cx + l.x, cy + l.y, l.r);
      g.addColorStop(0, 'rgba(74, 222, 128, 0.68)');
      g.addColorStop(0.55, 'rgba(21, 128, 61, 0.58)');
      g.addColorStop(0.85, 'rgba(20, 83, 45, 0.36)');
      g.addColorStop(1, 'rgba(20, 83, 45, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx + l.x, cy + l.y, l.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bright acidic bubbles & corrosive sheen speckles
    for (let b = 0; b < 14; b++) {
      const ang = (b / 14) * Math.PI * 2 + 0.4;
      const dist = 12 + ((b * 19) % 52);
      const rad = 2.5 + (b % 4) * 1.4;
      ctx.fillStyle = 'rgba(217, 249, 157, 0.72)';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function createVolumetricCloudTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    // Layered off-center soft radial lobes for organic turbulent volumetric cloud wisps
    const lobes = [
      [64, 64, 52, 0.34],
      [48, 56, 38, 0.28],
      [80, 58, 36, 0.26],
      [62, 46, 34, 0.25],
      [52, 76, 36, 0.25],
      [78, 74, 34, 0.24],
      [40, 66, 28, 0.2],
      [88, 66, 26, 0.19],
      [64, 84, 30, 0.2],
      [66, 62, 24, 0.28],
    ];
    for (const [x, y, r, alpha] of lobes) {
      const grad = ctx.createRadialGradient(x, y, r * 0.08, x, y, r);
      grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
      grad.addColorStop(0.45, `rgba(240, 244, 248, ${alpha * 0.62})`);
      grad.addColorStop(0.78, `rgba(215, 224, 234, ${alpha * 0.22})`);
      grad.addColorStop(1, 'rgba(200, 212, 224, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createVolumetricFireTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    // Turbulent outer flame corona lobes
    const lobes = [
      [64, 64, 56, 0.42],
      [52, 54, 36, 0.32],
      [78, 56, 34, 0.3],
      [62, 44, 32, 0.34],
      [56, 76, 32, 0.26],
      [74, 74, 30, 0.25],
      [64, 60, 26, 0.55],
    ];
    for (const [x, y, r, alpha] of lobes) {
      const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
      grad.addColorStop(0.32, `rgba(255, 246, 220, ${alpha * 0.78})`);
      grad.addColorStop(0.68, `rgba(255, 210, 160, ${alpha * 0.32})`);
      grad.addColorStop(1, 'rgba(255, 160, 100, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createVolumetricEmberTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.28, 'rgba(255, 236, 170, 0.85)');
    grad.addColorStop(0.62, 'rgba(255, 145, 50, 0.35)');
    grad.addColorStop(1, 'rgba(255, 90, 20, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class NecromundaEngine {
  private container: HTMLElement;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private envTexture: THREE.Texture;
  private textures: ProceduralTextureSet;
  private terrain: TerrainBuildResult;
  private miniatures = new Map<string, MiniatureHandle>();
  private modelDetail: ModelDetailPref = loadModelDetailPref();
  private lastSyncedFighters: SkirmishFighter[] = [];
  private lastSyncedFighterMap = new Map<string, SkirmishFighter>();
  private readonly lodPosScratch = new THREE.Vector3();
  private readonly motionInputScratch: MiniatureMotionInput = {
    moveSpeed: 0,
    turnRate: 0,
    clothScale: 1,
    skipLimbs: false,
    isAimed: false,
  };
  private readonly pendingLodSwapIds: [string | null, string | null] = [null, null];
  private readonly pendingLodSwapTiers: [ModelDetailTier, ModelDetailTier] = ['standard', 'standard'];
  private readonly pendingLodSwapVisuals: [0 | 1 | 2, 0 | 1 | 2] = [0, 0];
  private fightersGroup = new THREE.Group();
  private vfxGroup = new THREE.Group();
  private previewGroup = new THREE.Group();
  private coverOverlay!: CoverOverlay;
  private scarsGroup = new THREE.Group();
  private smokeGroup = new THREE.Group();
  private smokeMeshes = new Map<string, THREE.Group>();
  private smokeInspectProxies = new Map<string, THREE.Mesh>();
  private hazardsGroup = new THREE.Group();
  private toxicGasMeshes = new Map<string, THREE.Group>();
  private swarmMeshes = new Map<string, THREE.Group>();
  private gravitonMeshes = new Map<string, THREE.Group>();
  private boobyTrapMeshes = new Map<string, THREE.Group>();
  private rescueCageGroup: THREE.Group | null = null;
  private rescueCageBars: THREE.Mesh[] = [];
  private rescueCageFreed = false;
  private acidRainPoints: THREE.Points | null = null;
  private acidRainActive = false;
  private lastQuakeSeq = 0;
  private scarsList: THREE.Object3D[] = [];
  private showPlates = true;
  private activeVfx: ActiveVfxItem[] = [];
  private vfxFlashLight: THREE.PointLight;
  private vfxFlashLife = 0;
  private vfxFlashMax = 0.28;
  private vfxFlashIntensity = 0;
  private shakeIntensity = 0;
  private hitStopTimer = 0;
  private slowMoTimer = 0;
  private slowMoDuration = 0.85;
  private slowMoMinScale = 0.24;
  private killCamOrbitTimer = 0;
  private killCamOrbitSpeed = 0.42;
  private reducedMotion =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  private calloutStackMap = new Map<string, { lastAt: number; count: number }>();
  private impactFlashTargets = new Map<
    string,
    { timer: number; maxTimer: number; saved: { mat: THREE.MeshStandardMaterial; colorHex: number; intensity: number }[] }
  >();
  private fovPunch = 0;
  private readonly baseFov = 44;
  private ashMotes: THREE.Points | null = null;
  private raycaster = new THREE.Raycaster();
  private callbacks: EngineCallbacks;
  private arena: ArenaBlueprint;
  private readonly boardScale: number;
  private hemiLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private sumpGlow!: THREE.PointLight;
  private forgeGlowWest!: THREE.PointLight;
  private forgeGlowEast!: THREE.PointLight;
  private tacticalFocusLight!: THREE.PointLight;
  private volumetricBeamsGroup = new THREE.Group();
  private volumetricBeamUniforms: {
    uTime: { value: number };
    uOpacity: { value: number };
    baseOpacity: number;
  }[] = [];
  private spotPools: { light: THREE.SpotLight; baseIntensity: number }[] = [];
  private pitchBlackActive = false;
  private lightingScale = 0.6;
  private fogColorTarget = new THREE.Color();
  private bgColorTarget = new THREE.Color();
  private inspectMode = false;
  private selectedFighterId: string | null = null;
  private moveQueues = new Map<string, ActiveMovePath>();
  private animSpeed: 1 | 2 = 1;
  private cameraTrackFighterId: string | null = null;
  private lookTarget: { fighterId: string; worldPos: THREE.Vector3 } | null = null;
  private overwatchPulseMats: THREE.MeshBasicMaterial[] = [];
  private volSmokeTex!: THREE.CanvasTexture;
  private volFireTex!: THREE.CanvasTexture;
  private volEmberTex!: THREE.CanvasTexture;
  private scorchDecalTex!: THREE.CanvasTexture;
  private plasmaScarTex!: THREE.CanvasTexture;
  private chemPoolTex!: THREE.CanvasTexture;
  private scarSmokePuffs: {
    sprite: THREE.Sprite;
    baseX: number;
    baseY: number;
    baseZ: number;
    phase: number;
    speed: number;
    spinRate: number;
    owner: THREE.Object3D;
  }[] = [];

  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private dioramaMode = false;

  // Smooth camera transition & Cinematic Action Cam state
  private cameraLerpPos: THREE.Vector3 | null = null;
  private cameraLerpTarget: THREE.Vector3 | null = null;
  private cameraLerpSpeed = 5.2;
  private cinematicCamEnabled = true;
  private preActionCamPos: THREE.Vector3 | null = null;
  private preActionCamTarget: THREE.Vector3 | null = null;
  private cinematicReturnTimer = 0;

  // Tap vs drag detection, multi-touch guard, long-press inspect & hover throttle
  private pointerDownPos = { x: 0, y: 0, time: 0 };
  private activePointers = new Set<number>();
  private longPressTimer: number | null = null;
  private longPressFired = false;
  private lastHoverTime = 0;
  private lastHoverKey = '';
  private lastHoverFighterId: string | null = null;
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    arena: ArenaBlueprint,
    callbacks: EngineCallbacks,
    options?: { dioramaMode?: boolean }
  ) {
    this.container = container;
    this.arena = arena;
    this.callbacks = callbacks;
    this.dioramaMode = Boolean(options?.dioramaMode);
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    // 1. WebGL Renderer with Software-WebGL guard & ACES Filmic tone mapping
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // 2. Scene, Horizon-Matched Fog, and Mandatory Studio Environment Map
    this.scene = new THREE.Scene();
    this.bgColorTarget.set(arena.fogColor);
    this.fogColorTarget.set(arena.fogColor);
    this.scene.background = new THREE.Color(arena.fogColor);
    this.scene.fog = new THREE.FogExp2(arena.fogColor, 0.0085);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTexture;
    this.scene.environmentIntensity = 1.08;
    pmrem.dispose();

    // 3. Camera (raised near plane to 0.5 for crisp mobile depth buffer precision)
    const boardW = arena.width * TILE_SIZE;
    const boardD = arena.depth * TILE_SIZE;
    const boardSpan = Math.max(boardW, boardD);
    this.boardScale = boardSpan / 24;
    const isoScale = 1 + (this.boardScale - 1) * 0.68;

    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.5, Math.max(220, boardSpan * 6.5));
    this.camera.position.set(0, 17.5 * isoScale, 20.5 * isoScale);

    // 4. Touch-friendly OrbitControls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 8;
    this.controls.maxDistance = Math.max(58, Math.hypot(arena.width, arena.depth) * TILE_SIZE * 1.6);
    this.controls.maxPolarAngle = Math.PI * 0.44;
    this.controls.minPolarAngle = 0.18;
    this.controls.screenSpacePanning = false;
    this.controls.target.set(0, 0.6, 0);
    this.controls.autoRotate = this.dioramaMode && !this.isSoftwareGl;
    this.controls.autoRotateSpeed = 0.85;
    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    this.controls.addEventListener('start', () => {
      // Cancel scripted camera move/tracking immediately if user touches/drags
      this.cameraLerpPos = null;
      this.cameraLerpTarget = null;
      this.cameraTrackFighterId = null;
      this.preActionCamPos = null;
      this.preActionCamTarget = null;
      this.cinematicReturnTimer = 0;
      this.killCamOrbitTimer = 0;
    });

    // 5. High-Contrast Underhive Chiaroscuro Lighting Rig + Biome Atmosphere + Volumetric God-Ray Pools
    const biome = getBiomeProfile(arena.biomeId);
    this.hemiLight = new THREE.HemisphereLight(biome.hemiSkyColor, biome.hemiGroundColor, 0.56);
    this.scene.add(this.hemiLight);

    const lightScaleSqrt = Math.sqrt(this.boardScale);
    this.keyLight = new THREE.DirectionalLight(arena.keyLightColor, 2.35);
    this.keyLight.position.set(12 * this.boardScale, 16.5 * lightScaleSqrt, 9.5 * this.boardScale);
    this.keyLight.castShadow = !this.isSoftwareGl;
    const shadowRes = this.isSoftwareGl ? 512 : 2048;
    this.keyLight.shadow.mapSize.width = shadowRes;
    this.keyLight.shadow.mapSize.height = shadowRes;
    this.keyLight.shadow.radius = 2.5;
    const d = Math.ceil(boardSpan * 0.78);
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = Math.ceil(boardSpan * 2.8);
    this.keyLight.shadow.bias = -0.00045;
    this.keyLight.shadow.normalBias = 0.022;
    this.scene.add(this.keyLight);

    // Biome-keyed rim backlight for crisp miniature silhouette separation against deep shadows
    const rimTint = new THREE.Color(0x5eead4).lerp(new THREE.Color(biome.accentColor), 0.42);
    this.rimLight = new THREE.DirectionalLight(rimTint, 1.55);
    this.rimLight.position.set(-16 * this.boardScale, 10.5 * lightScaleSqrt, -14 * this.boardScale);
    this.scene.add(this.rimLight);

    // Center toxic sump underglow + restrained warm furnace perimeter accents
    this.sumpGlow = new THREE.PointLight(arena.sumpColor, 3.2, 20 * this.boardScale, 1.75);
    this.sumpGlow.position.set(0, 1.5, 0);
    this.scene.add(this.sumpGlow);

    this.forgeGlowWest = new THREE.PointLight(biome.accentColor, 1.4, 18 * this.boardScale, 1.85);
    this.forgeGlowWest.position.set(-(boardW * 0.5 + 1.5), 4.0, -(boardD * 0.4));
    this.scene.add(this.forgeGlowWest);

    this.forgeGlowEast = new THREE.PointLight(arena.keyLightColor, 1.2, 18 * this.boardScale, 1.85);
    this.forgeGlowEast.position.set(boardW * 0.5 + 1.5, 3.8, boardD * 0.4);
    this.scene.add(this.forgeGlowEast);

    // Non-shadow tactical focus pool tracking selected fighter or camera target
    this.tacticalFocusLight = new THREE.PointLight(0xffe7c2, 1.8, 14, 1.65);
    this.tacticalFocusLight.position.set(0, 4.0, 0);
    this.scene.add(this.tacticalFocusLight);

    // Prominent overhead volumetric god-ray light shafts & focused spotlight pools
    this.buildVolumetricLighting(arena);

    // Pooled dynamic combat flash light (zero shader recompile during combat)
    this.vfxFlashLight = new THREE.PointLight(0xffaa33, 0, 14, 1.5);
    this.vfxFlashLight.position.set(0, 2, 0);
    this.scene.add(this.vfxFlashLight);

    // 6. Procedural Textures, Volumetric VFX Maps & Terrain
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso, arena.sumpColor, {
      top: biome.signTop,
      bottom: biome.signBottom,
      borderHex: biome.swatchHex,
    });
    this.volSmokeTex = createVolumetricCloudTexture();
    this.volFireTex = createVolumetricFireTexture();
    this.volEmberTex = createVolumetricEmberTexture();
    this.scorchDecalTex = createScorchCraterTexture(maxAniso);
    this.plasmaScarTex = createPlasmaBurnTexture(maxAniso);
    this.chemPoolTex = createChemPoolTexture(maxAniso);

    // Floating Underhive ash embers / fungal spores / furnace sparks (soft circular additive sprites)
    const baseMoteCount = this.isSoftwareGl ? 90 : 185;
    const moteCount = Math.min(300, Math.round(baseMoteCount * lightScaleSqrt));
    const moteSpread = boardSpan + 10;
    const motePositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePositions[i * 3] = (Math.random() - 0.5) * moteSpread;
      motePositions[i * 3 + 1] = 0.5 + Math.random() * 11;
      motePositions[i * 3 + 2] = (Math.random() - 0.5) * moteSpread;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    const moteMat = new THREE.PointsMaterial({
      color: arena.biomeId === 'fungal_warren' ? 0x67e8f9 : arena.biomeId === 'archeotech_vault' ? 0x93c5fd : biome.accentColor,
      map: this.volEmberTex,
      size: 0.36,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.ashMotes = new THREE.Points(moteGeo, moteMat);
    this.scene.add(this.ashMotes);

    this.terrain = buildArenaTerrain(arena, this.textures);
    this.scene.add(this.terrain.terrainGroup);
    this.scene.add(this.scarsGroup);
    this.scene.add(this.previewGroup);
    this.coverOverlay = new CoverOverlay(arena);
    this.scene.add(this.coverOverlay.group);
    this.scene.add(this.fightersGroup);
    this.scene.add(this.smokeGroup);
    this.scene.add(this.hazardsGroup);
    this.scene.add(this.volumetricBeamsGroup);
    this.scene.add(this.vfxGroup);

    // Pooled corrosive Acid Rain streak particle system (hidden unless acidRainActive)
    const rainCount = this.isSoftwareGl ? 180 : 420;
    const rainPositions = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      rainPositions[i * 3] = (Math.random() - 0.5) * (boardSpan + 12);
      rainPositions[i * 3 + 1] = Math.random() * 14;
      rainPositions[i * 3 + 2] = (Math.random() - 0.5) * (boardSpan + 12);
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
    const rainMat = new THREE.PointsMaterial({
      color: 0xa3e635,
      size: 0.22,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.acidRainPoints = new THREE.Points(rainGeo, rainMat);
    this.acidRainPoints.visible = false;
    this.scene.add(this.acidRainPoints);

    // Pre-warm shaders on GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // 7. Pointer/Touch Event Listeners
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('pointercancel', this.onPointerCancel);
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('contextmenu', this.onContextMenu);
    dom.addEventListener('webglcontextlost', this.onContextLost);
    dom.addEventListener('webglcontextrestored', this.onContextRestored);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // 8. Start Game Loop
    this.clock.start();
    this.tick();
  }

  private ashStormActive = false;

  private buildVolumetricLighting(arena: ArenaBlueprint) {
    const beamVert = /* glsl */ `
      varying vec2 vUv;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vViewNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
      }
    `;

    const beamFrag = /* glsl */ `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uOpacity;
      uniform float uPhase;
      varying vec2 vUv;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;
      void main() {
        float fresnel = pow(clamp(abs(dot(normalize(vViewNormal), normalize(vViewDir))), 0.0, 1.0), 1.85);
        float bottomFade = smoothstep(0.0, 0.26, vUv.y);
        float topFade = smoothstep(1.0, 0.72, vUv.y);
        float verticalGrad = mix(0.45, 1.15, vUv.y) * bottomFade * topFade;

        // Animated light-ray striations & drifting atmospheric dust ribbons
        float rayA = 0.78 + 0.22 * sin(vUv.x * 25.1327 + uPhase + uTime * 0.24);
        float rayB = 0.84 + 0.16 * sin(vUv.x * 50.2654 - uTime * 0.35 + uPhase * 1.7);
        float dust = 0.85 + 0.15 * sin(vUv.y * 14.0 - uTime * 0.85 + vUv.x * 12.56 + uPhase);

        float alpha = fresnel * verticalGrad * rayA * rayB * dust * uOpacity;
        if (alpha < 0.002) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `;

    interface ShaftSpec {
      origin: [number, number, number];
      target: [number, number, number];
      topR: number;
      botR: number;
      color: number;
      opacity: number;
      spotIntensity?: number;
      spotAngle?: number;
      phase: number;
    }

    const bs = this.boardScale;
    const rs = Math.sqrt(bs);
    const shafts: ShaftSpec[] = [
      // 1. Primary warm sodium-amber high-bay shaft cutting diagonally across central arena
      {
        origin: [5.4 * bs, 15.2 * rs, 4.2 * bs],
        target: [1.1 * bs, 0.0, 0.8 * bs],
        topR: 1.05 * rs,
        botR: 4.35 * rs,
        color: 0xffb35c,
        opacity: 0.17,
        spotIntensity: 34 * rs,
        spotAngle: 0.50,
        phase: 0.4,
      },
      // 2. Cool cyan plasma-conduit skylight shaft over NW gantry sector
      {
        origin: [-9.2 * bs, 14.8 * rs, -8.4 * bs],
        target: [-5.2 * bs, 0.0, -4.4 * bs],
        topR: 0.9 * rs,
        botR: 3.7 * rs,
        color: 0x5eead4,
        opacity: 0.145,
        spotIntensity: 26 * rs,
        spotAngle: 0.48,
        phase: 2.1,
      },
      // 3. Warm forge-amber shaft cutting into SE chokepoint
      {
        origin: [9.8 * bs, 14.4 * rs, 7.6 * bs],
        target: [5.6 * bs, 0.0, 3.8 * bs],
        topR: 0.88 * rs,
        botR: 3.6 * rs,
        color: 0xff8c3a,
        opacity: 0.15,
        spotIntensity: 28 * rs,
        spotAngle: 0.48,
        phase: 4.3,
      },
      // 4. Secondary amber high-bay vent beam over northern catwalk
      {
        origin: [2.8 * bs, 14.6 * rs, -9.2 * bs],
        target: [0.4 * bs, 0.0, -5.2 * bs],
        topR: 0.72 * rs,
        botR: 2.95 * rs,
        color: 0xffcc7a,
        opacity: 0.125,
        phase: 1.3,
      },
      // 5. Rising toxic sump vapor glow column from central sump pit
      {
        origin: [0.0, 0.2, 0.0],
        target: [0.0, 7.2 * rs, 0.0],
        topR: 3.1 * rs,
        botR: 1.65 * rs,
        color: arena.sumpColor,
        opacity: 0.11,
        phase: 3.5,
      },
    ];

    shafts.forEach((spec) => {
      const p0 = new THREE.Vector3(...spec.origin);
      const p1 = new THREE.Vector3(...spec.target);
      const dir = p1.clone().sub(p0);
      const len = dir.length();
      const mid = p0.clone().add(p1).multiplyScalar(0.5);

      const geo = new THREE.CylinderGeometry(spec.topR, spec.botR, len, 24, 1, true);
      const uTime = { value: 0 };
      const uOpacity = { value: spec.opacity };
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(spec.color) },
          uTime,
          uOpacity,
          uPhase: { value: spec.phase },
        },
        vertexShader: beamVert,
        fragmentShader: beamFrag,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });

      const beam = new THREE.Mesh(geo, mat);
      beam.position.copy(mid);
      // Cylinder +Y points from p1 (bottom) toward p0 (top) so UV.y = 1 is at light source
      const axisUp = p0.clone().sub(p1).normalize();
      beam.quaternion.setFromUnitVectors(_upVec, axisUp);
      beam.renderOrder = 3;
      this.volumetricBeamsGroup.add(beam);
      this.volumetricBeamUniforms.push({ uTime, uOpacity, baseOpacity: spec.opacity });

      if (spec.spotIntensity && !this.isSoftwareGl) {
        const spot = new THREE.SpotLight(
          spec.color,
          spec.spotIntensity,
          28,
          spec.spotAngle ?? 0.48,
          0.68,
          1.45
        );
        spot.position.copy(p0);
        spot.target.position.copy(p1);
        spot.castShadow = false;
        this.scene.add(spot);
        this.scene.add(spot.target);
        this.spotPools.push({ light: spot, baseIntensity: spec.spotIntensity });
      }
    });
  }

  public setAnimSpeed(speed: 1 | 2) {
    this.animSpeed = speed;
  }

  public setCinematicCam(enabled: boolean) {
    this.cinematicCamEnabled = enabled;
    if (!enabled) {
      this.preActionCamPos = null;
      this.preActionCamTarget = null;
      this.cinematicReturnTimer = 0;
    }
  }

  public getCameraSnapshot(): { pos: THREE.Vector3; target: THREE.Vector3 } {
    return {
      pos: (this.preActionCamPos ?? this.cameraLerpPos ?? this.camera.position).clone(),
      target: (this.preActionCamTarget ?? this.cameraLerpTarget ?? this.controls.target).clone(),
    };
  }

  public restoreCameraSnapshot(pos: THREE.Vector3, target: THREE.Vector3) {
    this.cameraTrackFighterId = null;
    this.preActionCamPos = null;
    this.preActionCamTarget = null;
    this.cinematicReturnTimer = 0;
    this.cameraLerpSpeed = 4.6;
    this.cameraLerpPos = pos.clone();
    this.cameraLerpTarget = target.clone();
  }

  public isAnyFighterMoving(): boolean {
    return this.moveQueues.size > 0;
  }

  public hasActiveCombatVfx(): boolean {
    return this.activeVfx.length > 0;
  }

  public setCameraTrackFighter(fighterId: string | null) {
    this.cameraTrackFighterId = fighterId;
    if (fighterId) {
      this.cameraLerpPos = null;
      this.cameraLerpTarget = null;
      this.cinematicReturnTimer = 0;
    }
  }

  public setLightingScale(scale: number) {
    this.lightingScale = THREE.MathUtils.clamp(scale, 0, 1);
    this.refreshTargetAtmosphereColors();
  }

  public setInspectMode(enabled: boolean) {
    this.inspectMode = enabled;
    this.renderer.domElement.style.cursor = enabled ? 'help' : '';
  }

  public setPitchBlack(enabled: boolean) {
    this.setEnvironmentLighting(enabled, this.ashStormActive, this.acidRainActive);
  }

  public setEnvironmentLighting(pitchBlack: boolean, ashStorm: boolean, acidRain = false) {
    if (
      this.pitchBlackActive === pitchBlack &&
      this.ashStormActive === ashStorm &&
      this.acidRainActive === acidRain
    ) {
      return;
    }
    this.pitchBlackActive = pitchBlack;
    this.ashStormActive = ashStorm;
    this.acidRainActive = acidRain;
    if (this.acidRainPoints) {
      this.acidRainPoints.visible = acidRain;
    }
    this.refreshTargetAtmosphereColors();
  }

  private refreshTargetAtmosphereColors() {
    if (this.ashStormActive) {
      this.bgColorTarget.setHex(0x422b16);
      this.fogColorTarget.setHex(0x52361c);
    } else if (this.acidRainActive) {
      this.bgColorTarget.setHex(0x162619);
      this.fogColorTarget.setHex(0x1e3521);
    } else if (this.pitchBlackActive) {
      // Deep slate-indigo rather than dead black so silhouettes stay readable
      this.bgColorTarget.setHex(0x0b101b);
      this.fogColorTarget.setHex(0x0e1524);
    } else {
      const base = new THREE.Color(this.arena.fogColor);
      const brightLift = new THREE.Color(0x283546);
      this.bgColorTarget.copy(base).lerp(brightLift, this.lightingScale * 0.45);
      this.fogColorTarget.copy(this.bgColorTarget);
    }
  }

  public updateCallbacks(callbacks: EngineCallbacks) {
    this.callbacks = callbacks;
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private onContextRestored = () => {
    if (this.disposed) return;
    this.handleResize();
    this.renderer.render(this.scene, this.camera);
  };

  private handleResize() {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private clearLongPressTimer() {
    if (this.longPressTimer !== null) {
      window.clearTimeout(this.longPressTimer);
      this.longPressTimer = null;
    }
  }

  private runInspectRaycast(clientX: number, clientY: number) {
    if (this.dioramaMode) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_pointerNdc, this.camera);

    // 1. Check visible fighters first
    const fighterProxies: THREE.Object3D[] = [];
    this.miniatures.forEach((m) => {
      if (m.group.visible) fighterProxies.push(m.hitProxy);
    });
    const fighterHits = this.raycaster.intersectObjects(fighterProxies, false);
    if (fighterHits.length > 0) {
      const fId = fighterHits[0].object.userData.fighterId as string;
      if (fId) {
        this.callbacks.onInspectFighter?.(fId);
        return;
      }
    }

    // 2. Check active volumetric smoke cloud proxies
    if (this.smokeInspectProxies.size > 0) {
      const smokeProxies = Array.from(this.smokeInspectProxies.values());
      const smokeHits = this.raycaster.intersectObjects(smokeProxies, false);
      if (smokeHits.length > 0) {
        const { tileX, tileZ } = smokeHits[0].object.userData;
        if (typeof tileX === 'number' && typeof tileZ === 'number') {
          this.callbacks.onInspectTile?.(tileX, tileZ);
          return;
        }
      }
    }

    // 3. Check full-coverage terrain & prop inspection proxies
    const tileHits = this.raycaster.intersectObjects(this.terrain.inspectProxies, false);
    if (tileHits.length > 0) {
      const { tileX, tileZ } = tileHits[0].object.userData;
      if (typeof tileX === 'number' && typeof tileZ === 'number') {
        this.callbacks.onInspectTile?.(tileX, tileZ);
      }
    }
  }

  private onPointerDown = (e: PointerEvent) => {
    this.activePointers.add(e.pointerId);
    // Multi-touch (pinch-zoom / two-finger pan) immediately cancels long-press inspect
    if (this.activePointers.size > 1) {
      this.clearLongPressTimer();
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    this.pointerDownPos = { x: e.clientX, y: e.clientY, time: performance.now() };
    this.longPressFired = false;
    this.clearLongPressTimer();

    if (!this.dioramaMode && !this.inspectMode) {
      const cx = e.clientX;
      const cy = e.clientY;
      this.longPressTimer = window.setTimeout(() => {
        this.longPressTimer = null;
        if (this.disposed || this.activePointers.size !== 1) return;
        this.longPressFired = true;
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try {
            navigator.vibrate(14);
          } catch {
            // ignore
          }
        }
        this.runInspectRaycast(cx, cy);
      }, 650);
    }
  };

  private pickQuarterCoord(hit: THREE.Intersection): { x: number; z: number } {
    const { tileX, tileZ } = hit.object.userData as { tileX: number; tileZ: number };
    const raw = worldToTileCoord(hit.point.x, hit.point.z, this.arena);
    const clampedX = Math.max(tileX - 0.5, Math.min(tileX + 0.5, raw.x));
    const clampedZ = Math.max(tileZ - 0.5, Math.min(tileZ + 0.5, raw.z));
    return {
      x: Math.max(0, Math.min(this.arena.width - 1, snapQuarterCoord(clampedX))),
      z: Math.max(0, Math.min(this.arena.depth - 1, snapQuarterCoord(clampedZ))),
    };
  }

  private onPointerMove = (e: PointerEvent) => {
    if (this.longPressTimer !== null) {
      const dx = e.clientX - this.pointerDownPos.x;
      const dy = e.clientY - this.pointerDownPos.y;
      if (Math.hypot(dx, dy) > 12) {
        this.clearLongPressTimer();
      }
    }

    if (
      this.dioramaMode ||
      (!this.callbacks.onHoverTile && !this.callbacks.onHoverFighter) ||
      e.pointerType === 'touch'
    ) {
      return;
    }
    const now = performance.now();
    if (now - this.lastHoverTime < 22) return;
    this.lastHoverTime = now;

    const rect = this.renderer.domElement.getBoundingClientRect();
    _pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_pointerNdc, this.camera);

    if (this.callbacks.onHoverFighter) {
      const fighterProxies: THREE.Object3D[] = [];
      this.miniatures.forEach((m) => {
        if (m.group.visible) fighterProxies.push(m.hitProxy);
      });
      const fHits = this.raycaster.intersectObjects(fighterProxies, false);
      const hitFId = fHits.length > 0 ? (fHits[0].object.userData.fighterId as string) || null : null;
      if (hitFId !== this.lastHoverFighterId) {
        this.lastHoverFighterId = hitFId;
        this.callbacks.onHoverFighter(hitFId);
      }
    }

    if (this.callbacks.onHoverTile) {
      const tileHits = this.raycaster.intersectObjects(this.terrain.tileProxies, false);
      if (tileHits.length > 0) {
        const { x, z } = this.pickQuarterCoord(tileHits[0]);
        const key = `${Math.round(x * 4)},${Math.round(z * 4)}`;
        if (key !== this.lastHoverKey) {
          this.lastHoverKey = key;
          this.callbacks.onHoverTile(x, z);
        }
      } else if (this.lastHoverKey !== '') {
        this.lastHoverKey = '';
        this.callbacks.onHoverTile(null, null);
      }
    }
  };

  private onPointerCancel = (e: PointerEvent) => {
    this.activePointers.delete(e.pointerId);
    this.clearLongPressTimer();
  };

  private onContextMenu = (e: MouseEvent) => {
    if (this.dioramaMode) return;
    e.preventDefault();
    this.clearLongPressTimer();
    this.runInspectRaycast(e.clientX, e.clientY);
  };

  private onPointerUp = (e: PointerEvent) => {
    this.activePointers.delete(e.pointerId);
    this.clearLongPressTimer();

    if (this.dioramaMode) return;
    if (this.longPressFired) {
      this.longPressFired = false;
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    const elapsed = performance.now() - this.pointerDownPos.time;
    // Ignore drags / orbits — only crisp taps trigger picking
    if (Math.hypot(dx, dy) > 14 || elapsed > 450) return;

    if (this.inspectMode) {
      this.runInspectRaycast(e.clientX, e.clientY);
      return;
    }

    const rect = this.renderer.domElement.getBoundingClientRect();
    _pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(_pointerNdc, this.camera);

    // 1. Check fighter hit proxies first
    const fighterProxies: THREE.Object3D[] = [];
    this.miniatures.forEach((m) => {
      if (m.group.visible) fighterProxies.push(m.hitProxy);
    });
    const fighterHits = this.raycaster.intersectObjects(fighterProxies, false);
    if (fighterHits.length > 0) {
      const fId = fighterHits[0].object.userData.fighterId as string;
      if (fId) {
        this.callbacks.onSelectFighter(fId);
        return;
      }
    }

    // 2. Check walkable tiles (snapped to 0.25 quarter-inch sub-grid)
    const tileHits = this.raycaster.intersectObjects(this.terrain.tileProxies, false);
    if (tileHits.length > 0) {
      const { tileX, tileZ } = tileHits[0].object.userData;
      if (typeof tileX === 'number' && typeof tileZ === 'number') {
        const snapped = this.pickQuarterCoord(tileHits[0]);
        this.callbacks.onTapTile(snapped.x, snapped.z);
      }
    }
  };

  public syncWorldProps(state: SkirmishState) {
    // 1. Sync Zone Mortalis Blast Door states (crimson = mag-locked, red = sealed, green = open, hidden = breached)
    this.terrain.doorMeshes.forEach((rig, key) => {
      const isBreached = Boolean(state.doorBreached?.[key]);
      const isClosed = !isBreached && Boolean(state.doorStates[key]);
      const isLocked = !isBreached && Boolean(state.doorLocked?.[key]);
      rig.targetClosed = isClosed;
      rig.slab.visible = !isBreached;
      const lampHex = isBreached
        ? 0x334155
        : isLocked
        ? 0xf43f5e
        : isClosed
        ? 0xef4444
        : 0x22c55e;
      rig.lampMat.color.setHex(lampHex);
      rig.lampMat.emissive.setHex(lampHex);
      rig.lampMat.emissiveIntensity = isBreached ? 0.1 : isLocked ? 2.4 : 1.3;
    });

    // 2. Sync Looted Caskets (hide picked-up objective beacons)
    this.terrain.objectiveMeshes.forEach((obj, key) => {
      obj.visible = !state.lootedTiles.includes(key);
    });

    // 3. Sync Sabotage Promethium Generator Core
    if (this.terrain.generatorRig && state.generatorTarget) {
      const alive = state.generatorTarget.wounds > 0;
      this.terrain.generatorRig.group.visible = alive;
      if (alive) {
        const dmgRatio = 1 - state.generatorTarget.wounds / state.generatorTarget.maxWounds;
        this.terrain.generatorRig.coreMat.emissive.setHex(dmgRatio >= 0.5 ? 0xef4444 : 0xea580c);
        this.terrain.generatorRig.coreMat.emissiveIntensity = 1.4 + dmgRatio * 1.4;
      }
    }

    // 3b. Sync Explosive Promethium Barrels & Collapsed Fragile Catwalks
    const detonated = state.detonatedBarrels || [];
    this.terrain.barrelMeshes.forEach((obj, key) => {
      obj.visible = !detonated.includes(key);
    });
    const collapsed = state.collapsedTiles || [];
    this.terrain.fragileTileMeshes.forEach((obj, key) => {
      obj.visible = !collapsed.includes(key);
    });

    // 4. Sync 3D Volumetric Smoke Clouds (layered billowing billboard sprites)
    const activeSmokeIds = new Set(state.smokeClouds.map((c) => c.id));
    this.smokeMeshes.forEach((grp, id) => {
      if (!activeSmokeIds.has(id)) {
        this.smokeGroup.remove(grp);
        grp.traverse((o) => {
          if (o instanceof THREE.Sprite) {
            // Dispose material only — volSmokeTex is shared across engine
            o.material.dispose();
          } else if (o instanceof THREE.Mesh) {
            o.geometry.dispose();
            if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
            else o.material.dispose();
          }
        });
        this.smokeMeshes.delete(id);
        this.smokeInspectProxies.delete(id);
      }
    });

    const smokeTints = [0xdbe4ee, 0xb8c5d6, 0x94a3b8, 0x64748b, 0xcbd5e1];
    state.smokeClouds.forEach((cloud) => {
      if (this.smokeMeshes.has(cloud.id)) return;
      const grp = new THREE.Group();
      const center = tileToWorld(cloud.x, cloud.z, cloud.elevation, this.arena);
      grp.position.copy(center);

      // 14 staggered soft volumetric cloud sprites forming a dense swirling smoke bank
      const puffSpecs: [number, number, number, number, number][] = [
        [0, 0.92, 0, 2.35, 0.56],
        [-0.78, 0.78, 0.52, 1.95, 0.52],
        [0.82, 0.86, -0.45, 2.02, 0.5],
        [0.52, 1.38, 0.64, 1.88, 0.48],
        [-0.58, 1.32, -0.58, 1.82, 0.48],
        [0.05, 1.82, 0.12, 1.72, 0.44],
        [-0.95, 0.62, -0.32, 1.65, 0.45],
        [0.92, 0.66, 0.42, 1.7, 0.46],
        [0.12, 0.6, 0.85, 1.68, 0.46],
        [-0.18, 0.64, -0.84, 1.64, 0.45],
        [0.45, 1.65, -0.42, 1.56, 0.4],
        [-0.48, 1.62, 0.46, 1.54, 0.4],
        [0, 1.25, 0.04, 2.15, 0.54],
        [0.18, 2.12, -0.1, 1.38, 0.34],
      ];
      puffSpecs.forEach(([px, py, pz, scale, op], idx) => {
        const sprMat = new THREE.SpriteMaterial({
          map: this.volSmokeTex,
          color: smokeTints[idx % smokeTints.length],
          transparent: true,
          opacity: op,
          depthWrite: false,
          rotation: (idx * 1.37) % (Math.PI * 2),
        });
        const puff = new THREE.Sprite(sprMat);
        puff.position.set(px, py, pz);
        puff.scale.set(scale, scale, 1);
        puff.userData = {
          baseY: py,
          spinRate: (idx % 2 === 0 ? 1 : -1) * (0.14 + (idx % 4) * 0.055),
          bobPhase: idx * 0.85,
        };
        grp.add(puff);
      });

      // Invisible inspect proxy so tapping/long-pressing smoke cloud inspects the cloud rules
      const smokeProxy = new THREE.Mesh(
        new THREE.SphereGeometry(1.4, 8, 6),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      smokeProxy.position.set(0, 1.15, 0);
      smokeProxy.userData = { kind: 'inspect_tile', tileX: cloud.x, tileZ: cloud.z };
      grp.add(smokeProxy);
      this.smokeInspectProxies.set(cloud.id, smokeProxy);

      this.smokeGroup.add(grp);
      this.smokeMeshes.set(cloud.id, grp);
    });

    // 5. Sync Badzone 3D Toxic Sump Gas Clouds
    const gasList = state.toxicGasClouds || [];
    const activeGasIds = new Set(gasList.map((g) => g.id));
    this.toxicGasMeshes.forEach((grp, id) => {
      if (!activeGasIds.has(id)) {
        this.hazardsGroup.remove(grp);
        grp.traverse((o) => {
          if (o instanceof THREE.Sprite) o.material.dispose();
          else if (o instanceof THREE.Mesh) {
            o.geometry.dispose();
            if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
            else o.material.dispose();
          }
        });
        this.toxicGasMeshes.delete(id);
      }
    });
    gasList.forEach((gas) => {
      const targetPos = tileToWorld(gas.x, gas.z, gas.elevation, this.arena);
      const existing = this.toxicGasMeshes.get(gas.id);
      if (existing) {
        existing.userData.targetPos = targetPos;
        return;
      }
      const grp = new THREE.Group();
      grp.position.copy(targetPos);
      grp.userData.targetPos = targetPos;

      const gasTints = [0x4ade80, 0x22c55e, 0x84cc16, 0x16a34a];
      const specs: [number, number, number, number][] = [
        [0, 0.72, 0, 2.25],
        [-0.7, 0.62, 0.55, 1.85],
        [0.75, 0.68, -0.45, 1.9],
        [0.35, 1.25, 0.4, 1.65],
        [-0.45, 1.15, -0.48, 1.7],
        [0, 0.36, 0.68, 1.55],
      ];
      specs.forEach(([px, py, pz, sc], i) => {
        const mat = new THREE.SpriteMaterial({
          map: this.volSmokeTex,
          color: gasTints[i % gasTints.length],
          transparent: true,
          opacity: 0.52,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const sp = new THREE.Sprite(mat);
        sp.position.set(px, py, pz);
        sp.scale.set(sc, sc, 1);
        sp.userData = { baseY: py, phase: i * 1.1 };
        grp.add(sp);
      });

      const floorRing = new THREE.Mesh(
        new THREE.RingGeometry(0.85, 1.35, 24),
        new THREE.MeshBasicMaterial({
          color: 0x4ade80,
          transparent: true,
          opacity: 0.35,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      floorRing.rotation.x = -Math.PI / 2;
      floorRing.position.y = 0.06;
      grp.add(floorRing);

      this.hazardsGroup.add(grp);
      this.toxicGasMeshes.set(gas.id, grp);
    });

    // 5b. Sync 3D Graviton Pulse Gravity Wells (2x Move Difficult Terrain)
    const gravList = state.gravitonZones || [];
    const activeGravIds = new Set(gravList.map((g) => g.id));
    this.gravitonMeshes.forEach((grp, id) => {
      if (!activeGravIds.has(id)) {
        this.hazardsGroup.remove(grp);
        grp.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.geometry.dispose();
            if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
            else o.material.dispose();
          }
        });
        this.gravitonMeshes.delete(id);
      }
    });
    gravList.forEach((zone) => {
      if (this.gravitonMeshes.has(zone.id)) return;
      const grp = new THREE.Group();
      const pos = tileToWorld(zone.x, zone.z, zone.elevation, this.arena);
      grp.position.copy(pos);

      const outerRing = new THREE.Mesh(
        new THREE.RingGeometry(1.38, 1.98, 32),
        new THREE.MeshBasicMaterial({
          color: 0x6366f1,
          transparent: true,
          opacity: 0.48,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        })
      );
      outerRing.rotation.x = -Math.PI / 2;
      outerRing.position.y = 0.05;
      outerRing.userData = { gravSpin: 0.85 };
      grp.add(outerRing);

      const innerRing = new THREE.Mesh(
        new THREE.RingGeometry(0.68, 1.08, 24),
        new THREE.MeshBasicMaterial({
          color: 0xa855f7,
          transparent: true,
          opacity: 0.56,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        })
      );
      innerRing.rotation.x = -Math.PI / 2;
      innerRing.position.y = 0.07;
      innerRing.userData = { gravSpin: -1.45 };
      grp.add(innerRing);

      const coreDisc = new THREE.Mesh(
        new THREE.CircleGeometry(0.65, 24),
        new THREE.MeshBasicMaterial({
          color: 0x312e81,
          transparent: true,
          opacity: 0.44,
          side: THREE.DoubleSide,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        })
      );
      coreDisc.rotation.x = -Math.PI / 2;
      coreDisc.position.y = 0.04;
      grp.add(coreDisc);

      const gravHalo = new THREE.Mesh(
        new THREE.TorusGeometry(0.95, 0.032, 8, 28),
        new THREE.MeshBasicMaterial({
          color: 0x818cf8,
          transparent: true,
          opacity: 0.65,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      gravHalo.rotation.x = Math.PI / 2;
      gravHalo.position.y = 0.28;
      gravHalo.userData = { gravPulse: true };
      grp.add(gravHalo);

      this.hazardsGroup.add(grp);
      this.gravitonMeshes.set(zone.id, grp);
    });

    // 5c. Sync 3D Booby Trap Mines (friendly traps always visible; enemy traps appear when revealed)
    const visibleTraps = (state.boobyTraps || []).filter(
      (t) => !t.triggered && (t.ownerTeam === 'player' || t.revealed)
    );
    const activeTrapIds = new Set(visibleTraps.map((t) => t.id));
    this.boobyTrapMeshes.forEach((grp, id) => {
      if (!activeTrapIds.has(id)) {
        this.hazardsGroup.remove(grp);
        grp.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.geometry.dispose();
            if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
            else o.material.dispose();
          }
        });
        this.boobyTrapMeshes.delete(id);
      }
    });
    visibleTraps.forEach((trap) => {
      if (this.boobyTrapMeshes.has(trap.id)) return;
      const grp = new THREE.Group();
      const pos = tileToWorld(trap.x, trap.z, trap.elevation, this.arena);
      grp.position.copy(pos);

      const payloadColor =
        trap.type === 'melta' ? 0xef4444 : trap.type === 'gas' ? 0x22c55e : 0xf59e0b;
      const ringColor = trap.ownerTeam === 'player' ? payloadColor : 0xf43f5e;

      // Industrial octagonal mine casing
      const casing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.26, 0.33, 0.1, 8),
        new THREE.MeshStandardMaterial({
          color: 0x27272a,
          metalness: 0.72,
          roughness: 0.36,
        })
      );
      casing.position.y = 0.05;
      casing.castShadow = true;
      casing.receiveShadow = true;
      grp.add(casing);

      // Central stepped pressure plate
      const plate = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.17, 0.05, 8),
        new THREE.MeshStandardMaterial({
          color: 0x52525b,
          metalness: 0.65,
          roughness: 0.4,
        })
      );
      plate.position.y = 0.115;
      grp.add(plate);

      // Color-coded payload charge collar
      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(0.21, 0.024, 8, 16),
        new THREE.MeshStandardMaterial({
          color: payloadColor,
          emissive: payloadColor,
          emissiveIntensity: 1.15,
          metalness: 0.3,
          roughness: 0.4,
        })
      );
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.095;
      grp.add(collar);

      // Center arming LED diode
      const diode = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 8, 6),
        new THREE.MeshStandardMaterial({
          color: payloadColor,
          emissive: payloadColor,
          emissiveIntensity: 1.8,
          roughness: 0.2,
        })
      );
      diode.position.y = 0.145;
      diode.userData = { trapBlink: true };
      grp.add(diode);

      // Ground perimeter ring (polygonOffset prevents z-fighting)
      const floorRing = new THREE.Mesh(
        new THREE.RingGeometry(0.36, 0.45, 24),
        new THREE.MeshBasicMaterial({
          color: ringColor,
          transparent: true,
          opacity: trap.ownerTeam === 'player' ? 0.52 : 0.75,
          side: THREE.DoubleSide,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        })
      );
      floorRing.rotation.x = -Math.PI / 2;
      floorRing.position.y = 0.03;
      grp.add(floorRing);

      this.hazardsGroup.add(grp);
      this.boobyTrapMeshes.set(trap.id, grp);
    });

    // 6. Sync Badzone 3D Ripperjack Swarms
    const swarmList = state.swarmHazards || [];
    const activeSwarmIds = new Set(swarmList.map((s) => s.id));
    this.swarmMeshes.forEach((grp, id) => {
      if (!activeSwarmIds.has(id)) {
        this.hazardsGroup.remove(grp);
        grp.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.geometry.dispose();
            if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
            else o.material.dispose();
          }
        });
        this.swarmMeshes.delete(id);
      }
    });
    swarmList.forEach((sw) => {
      const targetPos = tileToWorld(sw.x, sw.z, sw.elevation, this.arena);
      const existing = this.swarmMeshes.get(sw.id);
      if (existing) {
        existing.userData.targetPos = targetPos;
        return;
      }
      const grp = new THREE.Group();
      grp.position.copy(targetPos);
      grp.userData.targetPos = targetPos;

      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0x2e1018,
        roughness: 0.5,
        metalness: 0.2,
      });
      const eyeMat = new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xdc2626,
        emissiveIntensity: 2.0,
      });
      for (let i = 0; i < 6; i++) {
        const bat = new THREE.Group();
        const wingL = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 4), bodyMat);
        wingL.rotation.z = Math.PI / 2;
        wingL.position.x = -0.14;
        const wingR = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 4), bodyMat);
        wingR.rotation.z = -Math.PI / 2;
        wingR.position.x = 0.14;
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), eyeMat);
        bat.add(wingL, wingR, core);
        bat.userData = {
          orbitRadius: 0.38 + (i % 3) * 0.22,
          orbitHeight: 0.85 + (i % 4) * 0.28,
          phase: (i / 6) * Math.PI * 2,
          speed: 3.4 + (i % 3) * 0.9,
        };
        grp.add(bat);
      }
      this.hazardsGroup.add(grp);
      this.swarmMeshes.set(sw.id, grp);
    });

    // 7. Sync Rescue Mission 3D Holding Cage
    if (state.rescueCagePos) {
      if (!this.rescueCageGroup) {
        const cage = new THREE.Group();
        const pos = tileToWorld(
          state.rescueCagePos.x,
          state.rescueCagePos.z,
          state.rescueCagePos.elevation,
          this.arena
        );
        cage.position.copy(pos);
        const barMat = new THREE.MeshStandardMaterial({
          color: 0x334155,
          metalness: 0.82,
          roughness: 0.35,
        });
        const frameMat = new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0xd97706,
          emissiveIntensity: 0.65,
          metalness: 0.6,
          roughness: 0.4,
        });
        const baseRing = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.05, 8, 24), frameMat);
        baseRing.rotation.x = Math.PI / 2;
        baseRing.position.y = 0.08;
        const topRing = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.05, 8, 24), frameMat);
        topRing.rotation.x = Math.PI / 2;
        topRing.position.y = 1.65;
        cage.add(baseRing, topRing);

        this.rescueCageBars = [];
        for (let b = 0; b < 8; b++) {
          const ang = (b / 8) * Math.PI * 2;
          const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.58, 8), barMat);
          bar.position.set(Math.cos(ang) * 0.74, 0.86, Math.sin(ang) * 0.74);
          cage.add(bar);
          this.rescueCageBars.push(bar);
        }
        this.hazardsGroup.add(cage);
        this.rescueCageGroup = cage;
      }
      this.rescueCageFreed = Boolean(state.captiveFreed);
    }

    // 8. Trigger Hive Quake camera trauma on new quake sequence
    const quakeSeq = state.quakeTriggerSeq || 0;
    if (quakeSeq > this.lastQuakeSeq) {
      this.lastQuakeSeq = quakeSeq;
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.58);
      this.fovPunch = 1.65;
    }
  }

  private fighterWorldPos(
    x: number,
    z: number,
    elevation: number,
    out = new THREE.Vector3(),
    _fighterId?: string
  ): THREE.Vector3 {
    tileToWorld(x, z, elevation, this.arena, out);
    const ix = Math.round(x);
    const iz = Math.round(z);
    const tile = this.arena.tiles.find((t) => t.x === ix && t.z === iz);
    if (tile?.hasStairs) {
      out.y += ELEVATION_STEP * 0.48;
    }
    return out;
  }

  private computeVisualLod(camDist: number, isHero: boolean): 0 | 1 | 2 {
    if (this.modelDetail === 'low') return 2;
    if (this.modelDetail === 'high') return 0;
    if (this.modelDetail === 'standard') {
      return !isHero && camDist > 23.0 ? 1 : 0;
    }
    // Auto distance-based LOD
    if (isHero) return 0;
    const nearDist = this.isSoftwareGl ? 8.5 : 11.5;
    const farDist = this.isSoftwareGl ? 19.5 : 24.5;
    if (camDist < nearDist) return 0;
    if (camDist < farDist) return 1;
    return 2;
  }

  private computeTargetDetailTier(
    camDist: number,
    isHero: boolean,
    currentTier?: ModelDetailTier
  ): ModelDetailTier {
    if (this.modelDetail !== 'auto') {
      return this.modelDetail;
    }
    if (isHero) return 'high';
    const nearDist = this.isSoftwareGl ? 8.5 : 11.5;
    const farDist = this.isSoftwareGl ? 19.5 : 24.5;
    const hyst = 2.5;

    if (!currentTier) {
      if (camDist < nearDist) return 'high';
      if (camDist < farDist) return 'standard';
      return 'low';
    }
    if (currentTier === 'high') {
      if (camDist > farDist + hyst) return 'low';
      if (camDist > nearDist + hyst) return 'standard';
      return 'high';
    }
    if (currentTier === 'standard') {
      if (camDist < nearDist - hyst) return 'high';
      if (camDist > farDist + hyst) return 'low';
      return 'standard';
    }
    // currentTier === 'low'
    if (camDist < nearDist - hyst) return 'high';
    if (camDist < farDist - hyst) return 'standard';
    return 'low';
  }

  private applyFighterSyncVisuals(
    handle: MiniatureHandle,
    f: SkirmishFighter,
    selectedFighterId: string | null
  ) {
    // Live swap 3D weapon & offhand equipment when player switches weapons
    refreshMiniatureEquipment(handle, f);

    this.fighterWorldPos(f.x, f.z, f.elevation, handle.targetPos, f.id);
    handle.targetFacing = f.facing;

    // Selection ring, Aim reticle, persistent Blaze flames & 3D condition indicators
    handle.selectRing.visible = f.id === selectedFighterId;
    handle.aimRing.visible = Boolean(f.aimed && f.condition === 'standing');
    handle.fireGroup.visible = Boolean(f.onFire);
    handle.conditionVisuals.pinnedGroup.visible = f.condition === 'pinned' && !f.webbed;
    handle.conditionVisuals.injuredGroup.visible = f.condition === 'seriously_injured';
    handle.conditionVisuals.stunGroup.visible = Boolean(
      f.concussed && f.condition !== 'seriously_injured' && !f.blind && !f.insane
    );
    handle.conditionVisuals.webbedGroup.visible = Boolean(f.webbed);
    handle.conditionVisuals.blindGroup.visible = Boolean(f.blind && f.condition !== 'seriously_injured');
    handle.conditionVisuals.insaneGroup.visible = Boolean(f.insane && f.condition !== 'seriously_injured');
    handle.conditionVisuals.sentryCone.visible = Boolean(
      f.isSentry && f.condition === 'standing' && !f.blind && !f.webbed && !this.dioramaMode
    );

    // Status ring color: Webbed vs Seriously Injured vs Insane vs Blind vs Pinned vs On Fire vs Activated vs Ready
    if (f.webbed) {
      handle.statusRingMat.color.setHex(0x67e8f9);
      handle.statusRingMat.opacity = 0.94;
    } else if (f.condition === 'seriously_injured') {
      handle.statusRingMat.color.setHex(0xef4444);
      handle.statusRingMat.opacity = 0.92;
    } else if (f.insane) {
      handle.statusRingMat.color.setHex(0xd946ef);
      handle.statusRingMat.opacity = 0.94;
    } else if (f.blind) {
      handle.statusRingMat.color.setHex(0xfef08a);
      handle.statusRingMat.opacity = 0.94;
    } else if (f.condition === 'pinned') {
      handle.statusRingMat.color.setHex(0xfacc15);
      handle.statusRingMat.opacity = 0.92;
    } else if (f.onFire) {
      handle.statusRingMat.color.setHex(0xf97316);
      handle.statusRingMat.opacity = 0.95;
    } else if (f.activated) {
      handle.statusRingMat.color.setHex(0x475569);
      handle.statusRingMat.opacity = 0.45;
    } else if (f.team === 'player') {
      handle.statusRingMat.color.setHex(0xe89b2d);
      handle.statusRingMat.opacity = 0.9;
    } else {
      handle.statusRingMat.color.setHex(0xef4444);
      handle.statusRingMat.opacity = 0.85;
    }

    // Distinct grounded postures: Pinned = low face-down cover dive; Seriously Injured = flat supine unconscious sprawl
    // Non-humanoid Brutes drive their bespoke creature hunker/collapse inside animateCustomRig instead of bipedal X-pitch.
    const isNonHumanoid = Boolean(handle.customRig?.isNonHumanoid);
    if (isNonHumanoid) {
      handle.targetTilt = 0;
      handle.targetPivotY = 0.11;
      handle.targetPivotZ = 0;
      handle.targetRoll = 0;
    } else if (f.condition === 'seriously_injured') {
      handle.targetTilt = -Math.PI * 0.47;
      handle.targetPivotY = 0.21;
      handle.targetPivotZ = 0.48;
      handle.targetRoll = 0.22;
    } else if (f.condition === 'pinned') {
      handle.targetTilt = Math.PI * 0.32;
      handle.targetPivotY = 0.26;
      handle.targetPivotZ = -0.3;
      handle.targetRoll = 0;
    } else {
      handle.targetTilt = 0;
      handle.targetPivotY = 0.11;
      handle.targetPivotZ = 0;
      handle.targetRoll = 0;
    }

    // Update wound pips & cached world-space overhead plate
    handle.woundPips.forEach((pip, idx) => {
      pip.visible = !this.showPlates && idx < f.currentWounds;
    });
    handle.statusPlate.visible = this.showPlates && !this.dioramaMode;
    if (this.showPlates && !this.dioramaMode) {
      updateMiniatureStatusPlate(handle, f, f.id === selectedFighterId);
    }
  }

  private swapFighterMiniatureTier(
    fighterId: string,
    desiredTier: ModelDetailTier,
    visualLod: 0 | 1 | 2
  ) {
    const f = this.lastSyncedFighterMap.get(fighterId);
    const old = this.miniatures.get(fighterId);
    if (!f || !old || old.detailTier === desiredTier) return;

    const next = createFighterMiniature(f, this.textures.baseAlbedo, desiredTier, this.arena.biomeId);
    next.group.position.copy(old.group.position);
    next.group.rotation.y = old.group.rotation.y;
    next.group.visible = old.group.visible;
    next.targetPos.copy(old.targetPos);
    next.targetFacing = old.targetFacing;
    next.targetTilt = old.targetTilt;
    next.targetPivotY = old.targetPivotY;
    next.targetPivotZ = old.targetPivotZ;
    next.targetRoll = old.targetRoll;
    next.currentPivotZ = old.currentPivotZ;
    next.currentRoll = old.currentRoll;
    next.bobPhase = old.bobPhase;
    next.recoilTimer = old.recoilTimer;
    next.lungeTimer = old.lungeTimer;
    next.flinchTimer = old.flinchTimer;
    next.stepDustAccum = old.stepDustAccum;
    next.combatAction.kind = old.combatAction.kind;
    next.combatAction.elapsed = old.combatAction.elapsed;
    next.combatAction.duration = old.combatAction.duration;
    next.combatAction.intensity = old.combatAction.intensity;
    next.combatAction.localHitX = old.combatAction.localHitX;
    next.combatAction.localHitZ = old.combatAction.localHitZ;
    next.combatAction.burstCount = old.combatAction.burstCount;
    next.aimWeight = old.aimWeight;
    next.ooaCollapseTimer = old.ooaCollapseTimer;
    next.lastCondition = old.lastCondition;
    next.bodyPivot.position.copy(old.bodyPivot.position);
    next.bodyPivot.rotation.copy(old.bodyPivot.rotation);
    const oldClothRig = old.poseRig?.clothRig;
    const nextClothRig = next.poseRig?.clothRig;
    if (oldClothRig && nextClothRig) {
      const ou = oldClothRig.uniforms;
      const nu = nextClothRig.uniforms;
      nu.uClothTime.value = ou.uClothTime.value;
      nu.uClothWind.value = ou.uClothWind.value;
      nu.uClothStride.value = ou.uClothStride.value;
      nu.uClothTurn.value = ou.uClothTurn.value;
      nu.uClothPhase.value = ou.uClothPhase.value;
    }

    if (f.condition !== 'out_of_action') {
      this.applyFighterSyncVisuals(next, f, this.selectedFighterId);
    } else {
      next.selectRing.visible = false;
      next.aimRing.visible = false;
      next.statusRing.visible = false;
      next.statusPlate.visible = false;
      next.conditionVisuals.pinnedGroup.visible = false;
      next.conditionVisuals.injuredGroup.visible = false;
      next.conditionVisuals.stunGroup.visible = false;
      next.conditionVisuals.webbedGroup.visible = false;
      next.conditionVisuals.blindGroup.visible = false;
      next.conditionVisuals.insaneGroup.visible = false;
      next.conditionVisuals.sentryCone.visible = false;
      next.woundPips.forEach((pip) => {
        pip.visible = false;
      });
    }
    applyMiniatureLodVisuals(next, visualLod);
    next.lodHysteresisTimer = 0;

    this.fightersGroup.remove(old.group);
    this.fightersGroup.add(next.group);
    this.miniatures.set(fighterId, next);
    disposeMiniatureHandle(old);
  }

  public syncFighters(fighters: SkirmishFighter[], selectedFighterId: string | null) {
    this.selectedFighterId = selectedFighterId;
    this.lastSyncedFighters = fighters;
    this.lastSyncedFighterMap.clear();
    const activeIds = new Set<string>();

    fighters.forEach((f) => {
      activeIds.add(f.id);
      this.lastSyncedFighterMap.set(f.id, f);
      let handle = this.miniatures.get(f.id);
      if (!handle) {
        this.fighterWorldPos(f.x, f.z, f.elevation, this.lodPosScratch, f.id);
        const camDist = this.camera.position.distanceTo(this.lodPosScratch);
        const isHero = f.id === selectedFighterId || f.id === this.cameraTrackFighterId;
        const initTier =
          this.modelDetail === 'auto'
            ? this.computeTargetDetailTier(camDist, isHero)
            : resolveStaticDetailTier(this.modelDetail, 'standard');
        handle = createFighterMiniature(f, this.textures.baseAlbedo, initTier, this.arena.biomeId);
        handle.targetPos.copy(this.lodPosScratch);
        handle.group.position.copy(this.lodPosScratch);
        handle.group.rotation.y = f.facing;
        handle.lastCondition = f.condition;
        applyMiniatureLodVisuals(handle, this.computeVisualLod(camDist, isHero));
        this.fightersGroup.add(handle.group);
        this.miniatures.set(f.id, handle);
      }

      const prevCond = handle.lastCondition;
      const isOoa = f.condition === 'out_of_action';
      if (isOoa) {
        if (prevCond && prevCond !== 'out_of_action') {
          // Dramatic 0.65s tabletop collapse before removing miniature from the board
          handle.ooaCollapseTimer = Math.max(handle.ooaCollapseTimer, 0.65);
          if (handle.combatAction.kind !== 'ooa_collapse') {
            triggerMiniatureCombatAction(handle, 'ooa_collapse', { intensity: 1.15 });
          }
          handle.targetTilt = handle.customRig?.isNonHumanoid ? 0 : -Math.PI * 0.48;
          handle.targetPivotY = handle.customRig?.isNonHumanoid ? 0.11 : 0.22;
          handle.targetPivotZ = handle.customRig?.isNonHumanoid ? 0 : 0.48;
          handle.targetRoll = handle.customRig?.isNonHumanoid ? 0 : 0.25;
          handle.selectRing.visible = false;
          handle.aimRing.visible = false;
          handle.statusRing.visible = false;
          handle.statusPlate.visible = false;
          handle.conditionVisuals.pinnedGroup.visible = false;
          handle.conditionVisuals.injuredGroup.visible = false;
          handle.conditionVisuals.stunGroup.visible = false;
          handle.conditionVisuals.webbedGroup.visible = false;
          handle.conditionVisuals.blindGroup.visible = false;
          handle.conditionVisuals.insaneGroup.visible = false;
          handle.conditionVisuals.sentryCone.visible = false;
          handle.woundPips.forEach((pip) => {
            pip.visible = false;
          });
        }
        handle.lastCondition = 'out_of_action';
        handle.group.visible = handle.ooaCollapseTimer > 0;
        return;
      }

      if (prevCond && prevCond !== f.condition) {
        if (
          prevCond === 'standing' &&
          (f.condition === 'pinned' || f.condition === 'seriously_injured')
        ) {
          triggerMiniatureCombatAction(handle, 'knockdown', {
            intensity: f.condition === 'seriously_injured' ? 1.25 : 0.95,
          });
        } else if (
          (prevCond === 'pinned' || prevCond === 'seriously_injured') &&
          f.condition === 'standing'
        ) {
          triggerMiniatureCombatAction(handle, 'stand_up', { intensity: 1.0 });
        }
      }

      handle.ooaCollapseTimer = 0;
      handle.lastCondition = f.condition;
      handle.group.visible = true;
      this.applyFighterSyncVisuals(handle, f, selectedFighterId);
    });

    // Remove stale fighters if arena reset
    this.miniatures.forEach((handle, id) => {
      if (!activeIds.has(id)) {
        this.fightersGroup.remove(handle.group);
        disposeMiniatureHandle(handle);
        this.miniatures.delete(id);
      }
    });
  }

  public setModelDetail(pref: ModelDetailPref) {
    if (pref === this.modelDetail) return;
    this.modelDetail = pref;

    const camX = this.camera.position.x;
    const camY = this.camera.position.y;
    const camZ = this.camera.position.z;
    const ids = Array.from(this.miniatures.keys());

    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      const handle = this.miniatures.get(id);
      if (!handle) continue;
      const camDist = Math.hypot(
        camX - handle.group.position.x,
        camY - handle.group.position.y,
        camZ - handle.group.position.z
      );
      const isHero = id === this.selectedFighterId || id === this.cameraTrackFighterId;
      const visualLod = this.computeVisualLod(camDist, isHero);
      const targetTier = this.computeTargetDetailTier(camDist, isHero);
      if (handle.detailTier !== targetTier) {
        this.swapFighterMiniatureTier(id, targetTier, visualLod);
      } else {
        applyMiniatureLodVisuals(handle, visualLod);
        handle.lodHysteresisTimer = 0;
      }
    }
  }

  public setShowPlates(show: boolean) {
    this.showPlates = show;
    this.miniatures.forEach((handle) => {
      handle.statusPlate.visible = show && !this.dioramaMode;
      handle.woundPips.forEach((pip) => {
        if (show) pip.visible = false;
      });
    });
  }

  public enqueueFighterPath(
    fighterId: string,
    tiles: { x: number; z: number; elevation: number }[],
    isSprint = false
  ) {
    if (tiles.length < 2) {
      this.moveQueues.delete(fighterId);
      return;
    }

    const handle = this.miniatures.get(fighterId);
    const ctrlPts: THREE.Vector3[] = [];
    if (handle) {
      ctrlPts.push(handle.group.position.clone());
    } else {
      ctrlPts.push(
        this.fighterWorldPos(tiles[0].x, tiles[0].z, tiles[0].elevation, new THREE.Vector3(), fighterId)
      );
    }

    for (let i = 1; i < tiles.length; i++) {
      const prev = tiles[i - 1];
      const wp = tiles[i];
      const nextWorld = this.fighterWorldPos(
        wp.x,
        wp.z,
        wp.elevation,
        new THREE.Vector3(),
        fighterId
      );
      // Detect 2-tile gantry gap leap and inject a smooth parabolic mid-air arc waypoint
      const gridStepDist = Math.hypot(wp.x - prev.x, wp.z - prev.z);
      if (gridStepDist >= 1.85) {
        const lastPt = ctrlPts[ctrlPts.length - 1];
        const midLeap = lastPt.clone().lerp(nextWorld, 0.5);
        midLeap.y = Math.max(lastPt.y, nextWorld.y) + 0.72;
        ctrlPts.push(midLeap);
      }
      ctrlPts.push(nextWorld);
    }

    // Deduplicate near-identical consecutive control points so CatmullRomCurve3 never divides by 0
    const cleanCtrl: THREE.Vector3[] = [ctrlPts[0]];
    for (let i = 1; i < ctrlPts.length; i++) {
      if (ctrlPts[i].distanceToSquared(cleanCtrl[cleanCtrl.length - 1]) > 0.0025) {
        cleanCtrl.push(ctrlPts[i]);
      }
    }
    if (cleanCtrl.length < 2) {
      this.moveQueues.delete(fighterId);
      return;
    }

    // Sample smooth Catmull-Rom spline (~8 sub-samples per segment) for organic non-blocky movement
    let sampled: THREE.Vector3[];
    if (cleanCtrl.length === 2) {
      sampled = [];
      const steps = 10;
      for (let i = 0; i <= steps; i++) {
        sampled.push(cleanCtrl[0].clone().lerp(cleanCtrl[1], i / steps));
      }
    } else {
      const curve = new THREE.CatmullRomCurve3(cleanCtrl, false, 'centripetal', 0.45);
      const divisions = Math.min(72, Math.max(14, (cleanCtrl.length - 1) * 9));
      sampled = curve.getPoints(divisions);
    }

    const cumLengths: number[] = [0];
    let totalLength = 0;
    for (let i = 1; i < sampled.length; i++) {
      totalLength += sampled[i].distanceTo(sampled[i - 1]);
      cumLengths.push(totalLength);
    }
    if (totalLength < 0.05) {
      this.moveQueues.delete(fighterId);
      return;
    }

    this.moveQueues.set(fighterId, {
      points: sampled,
      cumLengths,
      totalLength,
      distance: 0,
      bankAngle: 0,
      isSprint,
    });
  }

  public clearFighterPath(fighterId: string) {
    this.moveQueues.delete(fighterId);
  }

  public setLookTarget(
    fighterId: string | null,
    targetTile: { x: number; z: number; elevation: number } | null
  ) {
    if (!fighterId || !targetTile) {
      this.lookTarget = null;
      return;
    }
    const worldPos = this.fighterWorldPos(targetTile.x, targetTile.z, targetTile.elevation);
    this.lookTarget = { fighterId, worldPos };
  }

  /** Shows which tiles give cover, and from which side. Pass an empty list to hide the markers. */
  public setCoverGuides(guides: CoverGuide[]) {
    this.coverOverlay.set(guides);
  }

  public setHighlights(highlights: HighlightTileSpec[]) {
    this.overwatchPulseMats = [];
    this.terrain.highlightMeshes.forEach((mesh) => {
      mesh.visible = false;
    });

    highlights.forEach((h) => {
      const mesh = this.terrain.highlightMeshes.get(`${Math.round(h.x)},${Math.round(h.z)}`);
      if (!mesh) return;
      mesh.visible = true;
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.map = h.kind === 'move_far' ? this.terrain.highlightFarTexture : this.terrain.highlightTexture;
      if (h.kind === 'move_far') {
        mat.color.setHex(0xcbd5e1); // Reachable with a second Move action
        mat.opacity = 0.62;
      } else if (h.kind === 'move') {
        mat.color.setHex(0x38bdf8); // Ground level sky cyan
        mat.opacity = 0.9;
      } else if (h.kind === 'move_elev1') {
        mat.color.setHex(0x34d399); // Level 1 gantry emerald
        mat.opacity = 0.92;
      } else if (h.kind === 'move_elev2') {
        mat.color.setHex(0xfbbf24); // Level 2 catwalk gold
        mat.opacity = 0.92;
      } else if (h.kind === 'deploy') {
        mat.color.setHex(0x22c55e); // Pre-battle deployment emerald
        mat.opacity = 0.65;
      } else if (h.kind === 'interact') {
        mat.color.setHex(0xfbbf24); // Door / Loot interaction gold
        mat.opacity = 0.86;
      } else if (h.kind === 'smoke') {
        mat.color.setHex(0x94a3b8); // Smoke grenade drop zone slate
        mat.opacity = 0.74;
      } else if (h.kind === 'charge') {
        mat.color.setHex(0xe89b2d);
        mat.opacity = 0.82;
      } else if (h.kind === 'overwatch') {
        mat.color.setHex(0xff2a55);
        mat.opacity = 0.72;
        this.overwatchPulseMats.push(mat);
      } else if (h.kind === 'threat') {
        mat.color.setHex(0xe11d48);
        mat.opacity = 0.36;
      } else if (h.kind === 'blast') {
        mat.color.setHex(0xf97316);
        mat.opacity = 0.76;
      } else {
        mat.color.setHex(0xef4444);
        mat.opacity = 0.88;
      }
    });
  }

  private clearPreviewGroup() {
    while (this.previewGroup.children.length > 0) {
      const child = this.previewGroup.children[0];
      this.previewGroup.remove(child);
      child.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    }
  }

  public setTacticalPreview(
    los: LosPreviewSpec | null,
    area: AreaPreviewSpec | null,
    movePath: MovePathPreviewSpec | null = null
  ) {
    this.clearPreviewGroup();

    // 1. 3D Line-of-Sight & Cover Laser Preview
    if (los) {
      tileToWorld(los.from.x, los.from.z, los.from.elevation, this.arena, _vec3A);
      _vec3A.y += 1.08;
      const endSpec = los.status === 'blocked' && los.blockerPoint ? los.blockerPoint : los.to;
      tileToWorld(endSpec.x, endSpec.z, endSpec.elevation, this.arena, _vec3B);
      _vec3B.y += los.status === 'blocked' ? 1.02 : 0.98;

      _vec3Dir.subVectors(_vec3B, _vec3A);
      const len = Math.max(0.2, _vec3Dir.length());
      _vec3Dir.normalize();

      const laserColor =
        los.status === 'clear' ? 0x4ade80 : los.status === 'cover' ? 0xf59e0b : 0xef4444;

      if (los.status === 'cover') {
        // Segmented amber laser dashes to signify partial cover
        const segCount = Math.max(4, Math.min(14, Math.floor(len * 2.2)));
        const segLen = (len / segCount) * 0.56;
        for (let i = 0; i < segCount; i++) {
          const frac = (i + 0.5) / segCount;
          const seg = new THREE.Mesh(
            new THREE.CylinderGeometry(0.026, 0.026, segLen, 6),
            new THREE.MeshBasicMaterial({
              color: laserColor,
              transparent: true,
              opacity: 0.9,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          );
          seg.position.lerpVectors(_vec3A, _vec3B, frac);
          _quat.setFromUnitVectors(_upVec, _vec3Dir);
          seg.quaternion.copy(_quat);
          this.previewGroup.add(seg);
        }
      } else {
        const beam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.026, 0.026, len, 6),
          new THREE.MeshBasicMaterial({
            color: laserColor,
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        _vec3Mid.addVectors(_vec3A, _vec3B).multiplyScalar(0.5);
        beam.position.copy(_vec3Mid);
        _quat.setFromUnitVectors(_upVec, _vec3Dir);
        beam.quaternion.copy(_quat);
        this.previewGroup.add(beam);
      }

      // Impact or Blocker reticle at end of sightline
      if (los.status === 'blocked') {
        const crossGroup = new THREE.Group();
        crossGroup.position.copy(_vec3B);
        const barGeo = new THREE.BoxGeometry(0.62, 0.09, 0.09);
        const barMat = new THREE.MeshBasicMaterial({
          color: 0xef4444,
          transparent: true,
          opacity: 0.95,
          depthTest: false,
        });
        const b1 = new THREE.Mesh(barGeo, barMat);
        b1.rotation.z = Math.PI / 4;
        const b2 = new THREE.Mesh(barGeo, barMat);
        b2.rotation.z = -Math.PI / 4;
        crossGroup.add(b1, b2);
        crossGroup.userData.spinY = true;
        this.previewGroup.add(crossGroup);
      } else {
        const reticle = new THREE.Mesh(
          new THREE.RingGeometry(0.42, 0.52, 20),
          new THREE.MeshBasicMaterial({
            color: laserColor,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.85,
            depthWrite: false,
          })
        );
        reticle.rotation.x = -Math.PI / 2;
        reticle.position.set(_vec3B.x, _vec3B.y - 0.88, _vec3B.z);
        this.previewGroup.add(reticle);

        if (los.isVendetta) {
          const vendettaRing = new THREE.Mesh(
            new THREE.RingGeometry(0.56, 0.68, 24),
            new THREE.MeshBasicMaterial({
              color: 0xef4444,
              side: THREE.DoubleSide,
              transparent: true,
              opacity: 0.92,
              depthWrite: false,
            })
          );
          vendettaRing.rotation.x = -Math.PI / 2;
          vendettaRing.position.set(_vec3B.x, _vec3B.y - 0.86, _vec3B.z);
          this.previewGroup.add(vendettaRing);
        }
      }

      // Stray Shot risk halo on intervening fighter along line of fire
      if (los.strayRiskPoint && los.status !== 'blocked') {
        tileToWorld(
          los.strayRiskPoint.x,
          los.strayRiskPoint.z,
          los.strayRiskPoint.elevation,
          this.arena,
          _vec3C
        );
        const strayRing = new THREE.Mesh(
          new THREE.RingGeometry(0.46, 0.58, 20),
          new THREE.MeshBasicMaterial({
            color: 0xf59e0b,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.88,
            depthWrite: false,
          })
        );
        strayRing.rotation.x = -Math.PI / 2;
        strayRing.position.set(_vec3C.x, _vec3C.y + 0.08, _vec3C.z);
        this.previewGroup.add(strayRing);
      }
    }

    // 2. 3D Blast (3" Ring) or Template (Flame/Web Cone) Footprint Preview
    if (area) {
      tileToWorld(area.from.x, area.from.z, area.from.elevation, this.arena, _vec3A);
      tileToWorld(area.to.x, area.to.z, area.to.elevation, this.arena, _vec3B);

      if (area.kind === 'blast') {
        const disc = new THREE.Mesh(
          new THREE.CircleGeometry(2.85, 28),
          new THREE.MeshBasicMaterial({
            color: area.color,
            transparent: true,
            opacity: 0.22,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        disc.rotation.x = -Math.PI / 2;
        disc.position.set(_vec3B.x, _vec3B.y + 0.08, _vec3B.z);

        const rim = new THREE.Mesh(
          new THREE.RingGeometry(2.72, 2.9, 32),
          new THREE.MeshBasicMaterial({
            color: area.color,
            transparent: true,
            opacity: 0.88,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        rim.rotation.x = -Math.PI / 2;
        rim.position.set(_vec3B.x, _vec3B.y + 0.09, _vec3B.z);
        this.previewGroup.add(disc, rim);
      } else {
        // Template cone wedge projected along floor from attacker toward target
        const dx = _vec3B.x - _vec3A.x;
        const dz = _vec3B.z - _vec3A.z;
        const coneLen = Math.min(7.2, Math.max(3.4, Math.hypot(dx, dz) + 1.2));
        const angle = Math.atan2(dx, dz);
        const coneShape = new THREE.Shape();
        coneShape.moveTo(0, 0);
        coneShape.lineTo(-coneLen * 0.34, coneLen);
        coneShape.lineTo(coneLen * 0.34, coneLen);
        coneShape.closePath();

        const wedge = new THREE.Mesh(
          new THREE.ShapeGeometry(coneShape),
          new THREE.MeshBasicMaterial({
            color: area.color,
            transparent: true,
            opacity: 0.28,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        wedge.rotation.x = Math.PI / 2;
        wedge.rotation.z = -angle;
        wedge.position.set(_vec3A.x, _vec3A.y + 0.09, _vec3A.z);
        this.previewGroup.add(wedge);
      }
    }

    // 3. Smooth Curved 3D Spline Move Path Preview Ribbon & Destination Beacon
    if (movePath && movePath.waypoints.length >= 2) {
      const pathColor =
        movePath.safety === 'safe'
          ? 0x34d399
          : movePath.safety === 'caution'
          ? 0xfbbf24
          : 0xf43f5e;

      const fId = this.selectedFighterId ?? undefined;
      const worldPts: THREE.Vector3[] = [];
      for (let i = 0; i < movePath.waypoints.length; i++) {
        const wp = movePath.waypoints[i];
        const p = this.fighterWorldPos(wp.x, wp.z, wp.elevation, new THREE.Vector3(), fId);
        p.y += 0.14;
        if (i > 0) {
          const prev = movePath.waypoints[i - 1];
          if (Math.hypot(wp.x - prev.x, wp.z - prev.z) >= 1.85) {
            const mid = worldPts[worldPts.length - 1].clone().lerp(p, 0.5);
            mid.y = Math.max(worldPts[worldPts.length - 1].y, p.y) + 0.72;
            worldPts.push(mid);
          }
        }
        worldPts.push(p);
      }

      if (worldPts.length >= 2) {
        const curve = new THREE.CatmullRomCurve3(worldPts, false, 'centripetal', 0.45);
        const tubularSegments = Math.min(64, Math.max(14, worldPts.length * 9));
        const ribbon = new THREE.Mesh(
          new THREE.TubeGeometry(curve, tubularSegments, 0.085, 8, false),
          new THREE.MeshBasicMaterial({ color: pathColor, toneMapped: false })
        );
        // Dark casing drawn from its inner faces, so the route keeps an outline over any floor
        const casing = new THREE.Mesh(
          new THREE.TubeGeometry(curve, tubularSegments, 0.135, 8, false),
          new THREE.MeshBasicMaterial({ color: 0x080808, side: THREE.BackSide })
        );
        this.previewGroup.add(casing, ribbon);
      }

      // Pulsing destination halo + subtle beacon column
      const dest = worldPts[worldPts.length - 1];
      const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.46, 0.64, 24),
        new THREE.MeshBasicMaterial({
          color: pathColor,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.92,
          depthWrite: false,
        })
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.set(dest.x, dest.y - 0.05, dest.z);
      halo.userData.pulseScale = true;
      this.previewGroup.add(halo);

      const innerDisc = new THREE.Mesh(
        new THREE.CircleGeometry(0.42, 20),
        new THREE.MeshBasicMaterial({
          color: pathColor,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
        })
      );
      innerDisc.rotation.x = -Math.PI / 2;
      innerDisc.position.set(dest.x, dest.y - 0.06, dest.z);
      this.previewGroup.add(innerDisc);

      const pin = new THREE.Mesh(
        new THREE.ConeGeometry(0.16, 0.36, 4),
        new THREE.MeshBasicMaterial({
          color: pathColor,
          transparent: true,
          opacity: 0.92,
          depthWrite: false,
        })
      );
      pin.rotation.x = Math.PI;
      pin.position.set(dest.x, dest.y + 1.05, dest.z);
      pin.userData.spinY = true;
      this.previewGroup.add(pin);

      // Local quarter-inch (0.25") snap tick dots around destination so sub-grid precision reads cleanly
      const subStepWorld = TILE_SIZE * 0.25;
      const tickGeo = new THREE.CircleGeometry(0.045, 8);
      const tickMat = new THREE.MeshBasicMaterial({
        color: pathColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      });
      for (let gx = -2; gx <= 2; gx++) {
        for (let gz = -2; gz <= 2; gz++) {
          if (gx === 0 && gz === 0) continue;
          if (Math.abs(gx) + Math.abs(gz) > 3) continue;
          const tick = new THREE.Mesh(tickGeo, tickMat);
          tick.rotation.x = -Math.PI / 2;
          tick.position.set(dest.x + gx * subStepWorld, dest.y - 0.055, dest.z + gz * subStepWorld);
          this.previewGroup.add(tick);
        }
      }
    }
  }

  private addPersistentBattleScar(
    pos: THREE.Vector3,
    kind: 'scorch' | 'plasma_burn' | 'chem_pool' | 'casualty' | 'shells'
  ) {
    const scarGroup = new THREE.Group();
    if (kind === 'shells') {
      // Scattered glinting brass shell casings near ballistic firing positions
      const casingCount = 5 + Math.floor(Math.random() * 3);
      const brassMat = new THREE.MeshStandardMaterial({
        color: 0xd9a036,
        metalness: 0.88,
        roughness: 0.24,
      });
      const casingGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.075, 6);
      for (let i = 0; i < casingCount; i++) {
        const shell = new THREE.Mesh(casingGeo, brassMat);
        const ang = Math.random() * Math.PI * 2;
        const rad = 0.22 + Math.random() * 0.42;
        shell.position.set(pos.x + Math.cos(ang) * rad, pos.y + 0.025, pos.z + Math.sin(ang) * rad);
        shell.rotation.set(Math.PI / 2, Math.random() * Math.PI, Math.random() * Math.PI);
        scarGroup.add(shell);
      }
    } else if (kind === 'scorch') {
      // Procedural blast crater decal + scattered charred rubble chunks + rising smoldering wisp
      const diameter = 2.05 + Math.random() * 0.65;
      const decal = new THREE.Mesh(
        new THREE.PlaneGeometry(diameter, diameter),
        new THREE.MeshBasicMaterial({
          map: this.scorchDecalTex,
          transparent: true,
          opacity: 0.92,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        })
      );
      decal.rotation.x = -Math.PI / 2;
      decal.rotation.z = Math.random() * Math.PI * 2;
      decal.position.set(pos.x, pos.y + 0.028, pos.z);
      scarGroup.add(decal);

      // Scattered charred masonry / metal debris chunks around the blast lip
      const debrisMat = new THREE.MeshStandardMaterial({
        color: 0x1e2028,
        roughness: 0.9,
        metalness: 0.28,
      });
      const chunkGeo = new THREE.DodecahedronGeometry(0.075, 0);
      const chunkCount = 4 + Math.floor(Math.random() * 3);
      for (let c = 0; c < chunkCount; c++) {
        const ang = (c / chunkCount) * Math.PI * 2 + Math.random() * 0.6;
        const dist = diameter * (0.24 + Math.random() * 0.2);
        const chunk = new THREE.Mesh(chunkGeo, debrisMat);
        chunk.position.set(pos.x + Math.cos(ang) * dist, pos.y + 0.04, pos.z + Math.sin(ang) * dist);
        chunk.scale.set(
          0.7 + Math.random() * 0.9,
          0.45 + Math.random() * 0.45,
          0.7 + Math.random() * 0.85
        );
        chunk.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
        scarGroup.add(chunk);
      }

      // Faint smoldering smoke wisp rising from the blast crater
      const wispMat = new THREE.SpriteMaterial({
        map: this.volSmokeTex,
        color: 0x475569,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
        rotation: Math.random() * Math.PI * 2,
      });
      const wisp = new THREE.Sprite(wispMat);
      wisp.position.set(pos.x, pos.y + 0.14, pos.z);
      wisp.scale.set(0.55, 0.55, 1);
      scarGroup.add(wisp);
      this.scarSmokePuffs.push({
        sprite: wisp,
        baseX: pos.x,
        baseY: pos.y + 0.12,
        baseZ: pos.z,
        phase: Math.random(),
        speed: 0.2 + Math.random() * 0.08,
        spinRate: 0.38,
        owner: scarGroup,
      });
    } else if (kind === 'plasma_burn') {
      // Vitrified molten plasma slag crater with glowing cyan veins + superheated vapor wisp
      const diameter = 1.65 + Math.random() * 0.45;
      const decal = new THREE.Mesh(
        new THREE.PlaneGeometry(diameter, diameter),
        new THREE.MeshBasicMaterial({
          map: this.plasmaScarTex,
          transparent: true,
          opacity: 0.95,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        })
      );
      decal.rotation.x = -Math.PI / 2;
      decal.rotation.z = Math.random() * Math.PI * 2;
      decal.position.set(pos.x, pos.y + 0.03, pos.z);
      scarGroup.add(decal);

      const wispMat = new THREE.SpriteMaterial({
        map: this.volSmokeTex,
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        rotation: Math.random() * Math.PI * 2,
      });
      const wisp = new THREE.Sprite(wispMat);
      wisp.position.set(pos.x, pos.y + 0.14, pos.z);
      wisp.scale.set(0.45, 0.45, 1);
      scarGroup.add(wisp);
      this.scarSmokePuffs.push({
        sprite: wisp,
        baseX: pos.x,
        baseY: pos.y + 0.14,
        baseZ: pos.z,
        phase: Math.random(),
        speed: 0.28,
        spinRate: -0.5,
        owner: scarGroup,
      });
    } else if (kind === 'chem_pool') {
      // Corrosive chem-toxin puddle + rising acidic vapor wisp
      const diameter = 1.8 + Math.random() * 0.5;
      const decal = new THREE.Mesh(
        new THREE.PlaneGeometry(diameter, diameter),
        new THREE.MeshBasicMaterial({
          map: this.chemPoolTex,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        })
      );
      decal.rotation.x = -Math.PI / 2;
      decal.rotation.z = Math.random() * Math.PI * 2;
      decal.position.set(pos.x, pos.y + 0.027, pos.z);
      scarGroup.add(decal);

      const wispMat = new THREE.SpriteMaterial({
        map: this.volSmokeTex,
        color: 0x4ade80,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        rotation: Math.random() * Math.PI * 2,
      });
      const wisp = new THREE.Sprite(wispMat);
      wisp.position.set(pos.x, pos.y + 0.12, pos.z);
      wisp.scale.set(0.5, 0.5, 1);
      scarGroup.add(wisp);
      this.scarSmokePuffs.push({
        sprite: wisp,
        baseX: pos.x,
        baseY: pos.y + 0.12,
        baseZ: pos.z,
        phase: Math.random(),
        speed: 0.18,
        spinRate: 0.3,
        owner: scarGroup,
      });
    } else {
      // Dropped gear / casualty marker on Out-of-Action tile + rising smoke wisps
      const plate = new THREE.Mesh(
        new THREE.RingGeometry(0.32, 0.46, 6),
        new THREE.MeshBasicMaterial({
          color: 0x991b1b,
          transparent: true,
          opacity: 0.68,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      plate.rotation.x = -Math.PI / 2;
      plate.position.set(pos.x, pos.y + 0.03, pos.z);

      const stain = new THREE.Mesh(
        new THREE.CircleGeometry(0.34, 12),
        new THREE.MeshBasicMaterial({
          color: 0x450a0a,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      );
      stain.rotation.x = -Math.PI / 2;
      stain.position.set(pos.x, pos.y + 0.025, pos.z);

      const droppedGun = new THREE.Mesh(
        new THREE.BoxGeometry(0.48, 0.08, 0.14),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.72, roughness: 0.38 })
      );
      droppedGun.position.set(pos.x + 0.08, pos.y + 0.06, pos.z - 0.05);
      droppedGun.rotation.y = Math.random() * Math.PI;
      scarGroup.add(stain, plate, droppedGun);

      // Add 2 soft volumetric rising smoke wisps over the casualty marker
      for (let w = 0; w < 2; w++) {
        const wispMat = new THREE.SpriteMaterial({
          map: this.volSmokeTex,
          color: 0x64748b,
          transparent: true,
          opacity: 0.34,
          depthWrite: false,
          rotation: Math.random() * Math.PI * 2,
        });
        const wisp = new THREE.Sprite(wispMat);
        wisp.position.set(pos.x, pos.y + 0.15, pos.z);
        wisp.scale.set(0.42, 0.42, 1);
        scarGroup.add(wisp);
        this.scarSmokePuffs.push({
          sprite: wisp,
          baseX: pos.x + (w - 0.5) * 0.12,
          baseY: pos.y + 0.14,
          baseZ: pos.z + (w - 0.5) * 0.1,
          phase: Math.random(),
          speed: 0.22 + Math.random() * 0.08,
          spinRate: (w === 0 ? 1 : -1) * 0.45,
          owner: scarGroup,
        });
      }
    }

    this.scarsGroup.add(scarGroup);
    this.scarsList.push(scarGroup);

    // Cap persistent battle scars at 38 to stay fast on mobile GPUs
    if (this.scarsList.length > 38) {
      const oldest = this.scarsList.shift()!;
      this.scarSmokePuffs = this.scarSmokePuffs.filter((p) => p.owner !== oldest);
      this.scarsGroup.remove(oldest);
      const disposedGeos = new Set<THREE.BufferGeometry>();
      const disposedMats = new Set<THREE.Material>();
      oldest.traverse((o) => {
        if (o instanceof THREE.Sprite) {
          // Do not dispose shared volSmokeTex
          if (!disposedMats.has(o.material)) {
            disposedMats.add(o.material);
            o.material.dispose();
          }
        } else if (o instanceof THREE.Mesh) {
          if (!disposedGeos.has(o.geometry)) {
            disposedGeos.add(o.geometry);
            o.geometry.dispose();
          }
          // Do not dispose shared decal textures (scorchDecalTex / plasmaScarTex / chemPoolTex)
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => {
            if (!disposedMats.has(m)) {
              disposedMats.add(m);
              m.dispose();
            }
          });
        }
      });
    }
  }

  private addVfxMesh(
    mesh: THREE.Object3D,
    opts: Omit<ActiveVfxItem, 'obj'>
  ) {
    if (opts.delay && opts.delay > 0) {
      mesh.visible = false;
    }
    this.vfxGroup.add(mesh);
    this.activeVfx.push({ obj: mesh, ...opts });
  }

  private spawnVolumetricPuff(opts: {
    pos: THREE.Vector3;
    kind: 'fire' | 'smoke' | 'ember';
    color: number;
    baseScale: number;
    expandRate: number;
    life: number;
    delay?: number;
    velocity?: THREE.Vector3;
    gravity?: number;
    drag?: number;
    maxOpacity?: number;
    fadeInFrac?: number;
    spinRate?: number;
    additive?: boolean;
  }) {
    const tex =
      opts.kind === 'fire'
        ? this.volFireTex
        : opts.kind === 'ember'
        ? this.volEmberTex
        : this.volSmokeTex;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      color: opts.color,
      transparent: true,
      opacity: 0,
      blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      depthWrite: false,
      rotation: Math.random() * Math.PI * 2,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(opts.pos);
    sprite.scale.set(opts.baseScale, opts.baseScale, 1);
    this.addVfxMesh(sprite, {
      life: opts.life,
      maxLife: opts.life,
      delay: opts.delay,
      velocity: opts.velocity,
      gravity: opts.gravity,
      drag: opts.drag,
      expandRate: opts.expandRate,
      spinRate: opts.spinRate ?? (Math.random() - 0.5) * 2.4,
      maxOpacity: opts.maxOpacity ?? (opts.additive ? 0.92 : 0.62),
      fadeInFrac: opts.fadeInFrac ?? 0.14,
      isVolumetric: true,
      sharedTex: true,
      baseScale: opts.baseScale,
    });
  }

  private spawnSparkShower(
    origin: THREE.Vector3,
    count: number,
    color: number,
    speed: number,
    upwardBias = 2.4,
    size = 0.08
  ) {
    for (let i = 0; i < count; i++) {
      const geo = new THREE.BoxGeometry(size, size * 0.55, size * 2.2);
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xffffff : color,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const spark = new THREE.Mesh(geo, mat);
      spark.position.copy(origin);
      const theta = Math.random() * Math.PI * 2;
      const spread = (0.4 + Math.random() * 0.9) * speed;
      const vel = new THREE.Vector3(
        Math.cos(theta) * spread,
        upwardBias * (0.5 + Math.random() * 0.9),
        Math.sin(theta) * spread
      );
      spark.lookAt(origin.clone().add(vel));
      this.addVfxMesh(spark, {
        life: 0.42 + Math.random() * 0.28,
        maxLife: 0.65,
        velocity: vel,
        gravity: 9.5,
      });
    }
  }

  private spawnShockwaveRing(
    center: THREE.Vector3,
    color: number,
    baseRadius: number,
    expandRate: number,
    duration = 0.55,
    tiltX = Math.PI / 2
  ) {
    const ringGeo = new THREE.TorusGeometry(baseRadius, baseRadius * 0.14, 8, 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.copy(center);
    ring.rotation.x = tiltX;
    this.addVfxMesh(ring, {
      life: duration,
      maxLife: duration,
      expandRate,
    });
  }

  private spawnFloatingCallout(
    pos: THREE.Vector3,
    label: string,
    subLabel: string | undefined,
    color: number,
    isBig: boolean,
    opts?: {
      delay?: number;
      offsetX?: number;
      offsetY?: number;
      offsetZ?: number;
      compact?: boolean;
    }
  ) {
    // Anti-overlap per-cell vertical stacking so simultaneous tabletop callouts never collide
    const stackKey = `${Math.round(pos.x * 0.7)},${Math.round(pos.z * 0.7)}`;
    const nowSec = this.clock.getElapsedTime();
    const prevStack = this.calloutStackMap.get(stackKey);
    let stackSlot = 0;
    if (prevStack && nowSec - prevStack.lastAt < 1.15) {
      stackSlot = Math.min(4, prevStack.count);
      this.calloutStackMap.set(stackKey, { lastAt: nowSec, count: stackSlot + 1 });
    } else {
      this.calloutStackMap.set(stackKey, { lastAt: nowSec, count: 1 });
    }
    const autoStackY = stackSlot * 0.44;
    const autoStackX = stackSlot === 0 ? 0 : (stackSlot % 2 === 1 ? 0.28 : -0.28);

    const tex = createFloatingCalloutTexture(label, subLabel, color, isBig);
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 1,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(
      pos.x + (opts?.offsetX ?? autoStackX),
      pos.y + 1.32 + (opts?.offsetY ?? 0) + autoStackY,
      pos.z + (opts?.offsetZ ?? 0)
    );
    const scaleW = opts?.compact ? 1.9 : isBig ? 3.1 : 2.4;
    const scaleH = scaleW * (192 / 512);
    sprite.scale.set(scaleW * 0.36, scaleH * 0.36, 1);
    sprite.renderOrder = (opts?.compact ? 52 : 50) + stackSlot;
    const dur = opts?.compact ? 1.25 : isBig ? 1.75 : 1.35;
    this.addVfxMesh(sprite, {
      life: dur,
      maxLife: dur,
      delay: opts?.delay,
      velocity: new THREE.Vector3(0, isBig ? 1.85 : 1.52, 0),
      drag: 2.0,
      isSprite: true,
      isCallout: true,
      baseWidth: scaleW,
      baseHeight: scaleH,
    });
  }

  private triggerImpactRimFlash(fighterId: string, colorHex: number, duration: number) {
    const mini = this.miniatures.get(fighterId);
    if (!mini) return;
    // Restore any active flash first so original emissive values are never corrupted
    const existing = this.impactFlashTargets.get(fighterId);
    if (existing) {
      for (const s of existing.saved) {
        s.mat.emissive.setHex(s.colorHex);
        s.mat.emissiveIntensity = s.intensity;
      }
      this.impactFlashTargets.delete(fighterId);
    }
    const saved: { mat: THREE.MeshStandardMaterial; colorHex: number; intensity: number }[] = [];
    const seen = new Set<THREE.MeshStandardMaterial>();
    mini.group.traverse((obj) => {
      const m = (obj as THREE.Mesh).material;
      if (!m) return;
      const mats = Array.isArray(m) ? m : [m];
      for (const mat of mats) {
        if (mat instanceof THREE.MeshStandardMaterial && !seen.has(mat)) {
          seen.add(mat);
          saved.push({
            mat,
            colorHex: mat.emissive.getHex(),
            intensity: mat.emissiveIntensity,
          });
          mat.emissive.setHex(colorHex);
          mat.emissiveIntensity = 1.65;
        }
      }
    });
    if (saved.length > 0) {
      this.impactFlashTargets.set(fighterId, { timer: duration, maxTimer: duration, saved });
    }
  }

  public spawnVfx(
    ev: SkirmishVfxEvent,
    opts?: { replay?: boolean; skipCamera?: boolean }
  ) {
    tileToWorld(ev.from.x, ev.from.z, ev.from.y, this.arena, _vec3A);
    tileToWorld(ev.to.x, ev.to.z, ev.to.y, this.arena, _vec3B);
    _vec3A.y += 1.08;
    _vec3B.y += 0.96;

    _vec3Dir.subVectors(_vec3B, _vec3A);
    const dist = Math.max(0.25, _vec3Dir.length());
    _vec3Dir.normalize();

    const visual = ev.weaponVisual || 'bolter';
    const isMelee = ev.type === 'melee' || visual === 'blade' || visual === 'heavyaxe';
    const isOoa = ev.type === 'ooa';
    const isMiss = Boolean(ev.isMiss || ev.type === 'miss');
    const isBlast = Boolean(ev.isBlast || ev.type === 'explosion');
    const isTemplate = Boolean(ev.isTemplate || visual === 'flamer');

    // Trigger articulated weapon-class combat choreography + directional defender reactions
    if (ev.attackerId) {
      const atk = this.miniatures.get(ev.attackerId);
      if (atk) {
        const atkFighter = this.lastSyncedFighterMap.get(ev.attackerId);
        const atkWeapon =
          atkFighter?.weapons.find((w) => w.id === atkFighter.selectedWeaponId) ||
          atkFighter?.weapons[0];
        const baseJoints = atk.poseRig?.baseJoints;
        const burstCount = Math.max(1, Math.min(3, ev.hitCount ?? 1));

        if (ev.isJammed) {
          atk.recoilTimer = 0.14;
          triggerMiniatureCombatAction(atk, 'jam_clear', { intensity: 1.0 });
        } else if (ev.type === 'smoke' || (isBlast && atkWeapon?.category === 'Grenade')) {
          atk.lungeDir.copy(_vec3Dir);
          atk.lungeTimer = 0.22;
          triggerMiniatureCombatAction(atk, 'throw_grenade', { intensity: 1.0 });
        } else if (isMelee) {
          atk.lungeDir.copy(_vec3Dir);
          atk.lungeTimer = 0.28;
          const meleeKind = baseJoints?.isPolearm
            ? 'melee_thrust'
            : visual === 'heavyaxe' || baseJoints?.isTwoHanded
            ? 'melee_heavy'
            : 'melee_slash';
          triggerMiniatureCombatAction(atk, meleeKind, {
            intensity: ev.isCrit || isOoa ? 1.25 : 1.0,
          });
        } else if (isTemplate || visual === 'flamer' || visual === 'web') {
          atk.recoilTimer = 0.16;
          triggerMiniatureCombatAction(atk, 'shoot_flamer', {
            intensity: ev.isCrit ? 1.18 : 1.0,
          });
        } else if (
          baseJoints?.isHeavy ||
          atkWeapon?.category === 'Heavy' ||
          visual === 'plasma' ||
          visual === 'shotgun'
        ) {
          atk.recoilTimer = 0.22;
          triggerMiniatureCombatAction(atk, 'shoot_heavy', {
            intensity: ev.isCrit || isBlast ? 1.22 : 1.0,
          });
        } else if (!baseJoints?.isTwoHanded || atkWeapon?.category === 'Pistol') {
          atk.recoilTimer = 0.14;
          triggerMiniatureCombatAction(atk, 'shoot_pistol', {
            burstCount,
            intensity: ev.isCrit ? 1.15 : 1.0,
          });
        } else {
          atk.recoilTimer = 0.17;
          triggerMiniatureCombatAction(atk, 'shoot_rifle', {
            burstCount,
            intensity: ev.isCrit ? 1.18 : 1.0,
          });
        }
      }
    }
    if (ev.targetId) {
      const tgt = this.miniatures.get(ev.targetId);
      if (tgt) {
        // Transform incoming world impact vector into defender's local XZ frame (zero GC)
        const cosY = Math.cos(tgt.group.rotation.y);
        const sinY = Math.sin(tgt.group.rotation.y);
        const localHitX = _vec3Dir.x * cosY - _vec3Dir.z * sinY;
        const localHitZ = _vec3Dir.x * sinY + _vec3Dir.z * cosY;

        if (isOoa) {
          tgt.flinchDir.copy(_vec3Dir);
          tgt.flinchTimer = 0.28;
          tgt.ooaCollapseTimer = Math.max(tgt.ooaCollapseTimer, 0.65);
          tgt.targetTilt = tgt.customRig?.isNonHumanoid ? 0 : -Math.PI * 0.48;
          tgt.targetPivotY = tgt.customRig?.isNonHumanoid ? 0.11 : 0.22;
          tgt.targetPivotZ = tgt.customRig?.isNonHumanoid ? 0 : 0.48;
          tgt.targetRoll = tgt.customRig?.isNonHumanoid ? 0 : 0.25;
          triggerMiniatureCombatAction(tgt, 'ooa_collapse', {
            intensity: 1.2,
            localHitX,
            localHitZ,
          });
        } else if (ev.isSaved || isMiss) {
          triggerMiniatureCombatAction(tgt, 'brace_save', {
            intensity: ev.isSaved ? 1.1 : 0.72,
            localHitX,
            localHitZ,
          });
        } else {
          tgt.flinchDir.copy(_vec3Dir);
          tgt.flinchTimer = 0.26;
          triggerMiniatureCombatAction(tgt, 'flinch', {
            intensity: isBlast || ev.isCrit || ev.isKnockback ? 1.35 : 1.0,
            localHitX,
            localHitZ,
          });
        }
      }
    }

    // Dynamic Flash Light & Camera Micro-Shake
    this.vfxFlashLight.color.setHex(isOoa ? 0xff4500 : ev.color);
    this.vfxFlashLight.position.copy(isMelee || isOoa || isBlast ? _vec3B : _vec3A);
    this.vfxFlashLight.position.y += 0.4;
    this.vfxFlashIntensity = isOoa ? 12 : isBlast ? 10 : ev.isCrit ? 8.5 : 6;
    this.vfxFlashMax = isOoa || isBlast ? 0.42 : 0.26;
    this.vfxFlashLife = this.vfxFlashMax;

    const fast = this.animSpeed === 2;
    const dramaOk = !this.reducedMotion;
    if (isOoa) {
      this.shakeIntensity = Math.max(this.shakeIntensity, dramaOk ? 0.46 : 0.16);
      if (dramaOk) {
        this.hitStopTimer = Math.max(this.hitStopTimer, fast ? 0.065 : 0.115);
        this.slowMoDuration = fast ? 0.38 : 0.85;
        this.slowMoTimer = Math.max(this.slowMoTimer, this.slowMoDuration);
        this.slowMoMinScale = fast ? 0.42 : 0.24;
        this.fovPunch = Math.min(this.fovPunch, fast ? -2.1 : -3.2);
        if (this.cinematicCamEnabled && !opts?.skipCamera) {
          this.killCamOrbitTimer = fast ? 0.72 : 1.55;
          this.killCamOrbitSpeed = (Math.random() < 0.5 ? 1 : -1) * (fast ? 0.34 : 0.46);
        }
      }
      if (ev.targetId) {
        this.triggerImpactRimFlash(ev.targetId, 0xffedd5, 0.26);
      }
      this.spawnShockwaveRing(_vec3B, 0xfef08a, 0.25, 4.4, 0.55);
    } else if (isBlast || ev.isCrit) {
      this.shakeIntensity = Math.max(this.shakeIntensity, dramaOk ? 0.28 : 0.12);
      if (dramaOk) {
        this.hitStopTimer = Math.max(this.hitStopTimer, fast ? 0.035 : 0.065);
        this.slowMoDuration = fast ? 0.2 : 0.42;
        this.slowMoTimer = Math.max(this.slowMoTimer, this.slowMoDuration);
        this.slowMoMinScale = fast ? 0.55 : 0.38;
        this.fovPunch = Math.min(this.fovPunch, -1.85);
      }
      if (ev.targetId && !isMiss) {
        this.triggerImpactRimFlash(ev.targetId, ev.color, 0.18);
      }
    } else if (!isMiss) {
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.11);
      this.fovPunch = Math.min(this.fovPunch, -0.5);
      if (ev.targetId && !ev.isSaved) {
        this.triggerImpactRimFlash(ev.targetId, 0xffffff, 0.12);
      }
    }

    // --- 1. WEAPON-SPECIFIC PROJECTILE / BEAM / CONE / MELEE ARC ---
    if (isMelee) {
      // Sweeping glowing melee slash crescent + second cross-slash on crit/OOA!
      const slashCount = ev.isCrit || isOoa ? 2 : 1;
      for (let s = 0; s < slashCount; s++) {
        const arcGeo = new THREE.TorusGeometry(0.72, 0.065, 6, 18, Math.PI * 0.92);
        const arcMat = new THREE.MeshBasicMaterial({
          color: s === 0 ? ev.color : 0xffffff,
          transparent: true,
          opacity: 0.98,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const arc = new THREE.Mesh(arcGeo, arcMat);
        arc.position.copy(_vec3B);
        arc.rotation.set(
          Math.PI * 0.35 * (s === 0 ? 1 : -1),
          Math.atan2(_vec3Dir.x, _vec3Dir.z) - Math.PI * 0.45,
          s === 0 ? 0.35 : -0.45
        );
        this.addVfxMesh(arc, {
          life: 0.34,
          maxLife: 0.34,
          delay: s * 0.07,
          expandRate: 1.4,
          spinSpeed: 8.5 * (s === 0 ? 1 : -1),
          spinAxis: 'y',
        });
      }
      this.spawnSparkShower(_vec3B, isOoa ? 16 : 9, ev.color, 4.5, 2.2, 0.08);
    } else if (isTemplate && visual === 'flamer') {
      // Volumetric Flamer / Chem-Thrower Cone: surging billowing fire/chem plumes + curling soot/vapor clouds + rising embers!
      const isChem = ev.color === 0x2dd4bf || ev.color === 0x4ade80;
      const fireColors = isChem
        ? [0xd9f99d, 0x4ade80, 0x2dd4bf, 0x22c55e]
        : [0xffffff, 0xfef08a, 0xf97316, 0xea580c, 0xdc2626];
      const smokeColors = isChem
        ? [0x14532d, 0x115e59, 0x166534]
        : [0x1e293b, 0x334155, 0x27272a];

      // Blazing volumetric nozzle ignition flare
      this.spawnVolumetricPuff({
        pos: _vec3A.clone(),
        kind: 'fire',
        color: isChem ? 0xd9f99d : 0xffffff,
        baseScale: 0.72,
        expandRate: 1.5,
        life: 0.34,
        maxOpacity: 0.96,
        fadeInFrac: 0.08,
        additive: true,
      });

      // 22 layered additive volumetric flame/chem billows racing along the cone
      for (let i = 0; i < 22; i++) {
        const frac = i / 21;
        const scatter = 0.12 + frac * 0.68;
        const targetPt = _vec3A
          .clone()
          .addScaledVector(_vec3Dir, dist * (0.35 + frac * 0.78))
          .add(
            new THREE.Vector3(
              (Math.random() - 0.5) * scatter * 2.1,
              (Math.random() - 0.25) * scatter,
              (Math.random() - 0.5) * scatter * 2.1
            )
          );
        const speed = 11.5 + Math.random() * 6.5;
        const vel = targetPt.sub(_vec3A).normalize().multiplyScalar(speed);
        const colorIdx = Math.min(fireColors.length - 1, Math.floor(frac * fireColors.length));
        this.spawnVolumetricPuff({
          pos: _vec3A.clone().addScaledVector(_vec3Dir, 0.14),
          kind: 'fire',
          color: fireColors[colorIdx],
          baseScale: 0.42 + frac * 0.44,
          expandRate: 2.35 + Math.random() * 0.9,
          life: 0.46 + Math.random() * 0.34,
          delay: i * 0.013,
          velocity: vel,
          gravity: -2.4, // buoyant fire curls upward
          drag: 2.8,
          maxOpacity: 0.88 - frac * 0.16,
          fadeInFrac: 0.12,
          spinRate: (Math.random() - 0.5) * 4.2,
          additive: true,
        });
      }

      // 12 curling volumetric dark soot / toxic vapor smoke clouds trailing above the fire
      for (let s = 0; s < 12; s++) {
        const frac = s / 11;
        const spawnPt = _vec3A
          .clone()
          .addScaledVector(_vec3Dir, dist * (0.28 + frac * 0.78))
          .add(
            new THREE.Vector3(
              (Math.random() - 0.5) * (0.28 + frac * 0.65),
              0.12 + Math.random() * 0.28,
              (Math.random() - 0.5) * (0.28 + frac * 0.65)
            )
          );
        const vel = _vec3Dir
          .clone()
          .multiplyScalar(2.2 + Math.random() * 2.4)
          .add(new THREE.Vector3((Math.random() - 0.5) * 1.1, 1.3 + Math.random() * 1.0, (Math.random() - 0.5) * 1.1));
        this.spawnVolumetricPuff({
          pos: spawnPt,
          kind: 'smoke',
          color: smokeColors[s % smokeColors.length],
          baseScale: 0.65 + frac * 0.52,
          expandRate: 1.9 + Math.random() * 0.6,
          life: 0.88 + Math.random() * 0.48,
          delay: 0.08 + s * 0.022,
          velocity: vel,
          gravity: -1.15,
          drag: 2.1,
          maxOpacity: isChem ? 0.52 : 0.62,
          fadeInFrac: 0.2,
          spinRate: (Math.random() - 0.5) * 1.8,
          additive: false,
        });
      }

      // 10 buoyant incandescent embers drifting upward from the scorched cone
      for (let e = 0; e < 10; e++) {
        const frac = 0.25 + Math.random() * 0.78;
        const emberPt = _vec3A
          .clone()
          .addScaledVector(_vec3Dir, dist * frac)
          .add(
            new THREE.Vector3(
              (Math.random() - 0.5) * 0.9,
              (Math.random() - 0.2) * 0.4,
              (Math.random() - 0.5) * 0.9
            )
          );
        this.spawnVolumetricPuff({
          pos: emberPt,
          kind: 'ember',
          color: isChem ? 0xa3e635 : 0xfde047,
          baseScale: 0.18 + Math.random() * 0.14,
          expandRate: -0.35,
          life: 0.65 + Math.random() * 0.45,
          delay: 0.06 + Math.random() * 0.18,
          velocity: new THREE.Vector3(
            (Math.random() - 0.5) * 1.8,
            1.8 + Math.random() * 2.2,
            (Math.random() - 0.5) * 1.8
          ),
          gravity: -0.5,
          drag: 1.4,
          maxOpacity: 0.95,
          fadeInFrac: 0.1,
          additive: true,
        });
      }
    } else if (visual === 'web') {
      // Crackling luminous web filaments + volumetric teal chemical mist + constricting snare rings!
      for (let s = 0; s < 4; s++) {
        const strandGeo = new THREE.CylinderGeometry(0.028, 0.042, dist, 5);
        const strandMat = new THREE.MeshBasicMaterial({
          color: s % 2 === 0 ? 0x2dd4bf : 0xa5f3fc,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const strand = new THREE.Mesh(strandGeo, strandMat);
        _vec3Mid.addVectors(_vec3A, _vec3B).multiplyScalar(0.5);
        strand.position.copy(_vec3Mid);
        strand.position.x += (Math.random() - 0.5) * 0.24;
        strand.position.y += (Math.random() - 0.5) * 0.22;
        strand.position.z += (Math.random() - 0.5) * 0.24;
        _quat.setFromUnitVectors(_upVec, _vec3Dir);
        strand.quaternion.copy(_quat);
        this.addVfxMesh(strand, {
          life: 0.52,
          maxLife: 0.52,
          delay: s * 0.025,
        });
      }
      // Volumetric chemical mist puffs enveloping target
      for (let m = 0; m < 6; m++) {
        const theta = (m / 6) * Math.PI * 2;
        const mistPt = _vec3B.clone().add(
          new THREE.Vector3(Math.cos(theta) * 0.28, (Math.random() - 0.4) * 0.45, Math.sin(theta) * 0.28)
        );
        this.spawnVolumetricPuff({
          pos: mistPt,
          kind: 'smoke',
          color: m % 2 === 0 ? 0x5eead4 : 0xa5f3fc,
          baseScale: 0.65,
          expandRate: 1.45,
          life: 0.85 + Math.random() * 0.25,
          velocity: new THREE.Vector3(Math.cos(theta) * 0.8, 0.55, Math.sin(theta) * 0.8),
          drag: 2.2,
          maxOpacity: 0.46,
          fadeInFrac: 0.16,
          additive: false,
        });
      }
      if (!isMiss) {
        [0.35, 0.72, 1.08].forEach((ry, idx) => {
          const wrapCenter = _vec3B.clone();
          wrapCenter.y = _vec3B.y - 0.5 + ry;
          this.spawnShockwaveRing(wrapCenter, 0x2dd4bf, 0.36, 0.5, 0.65 + idx * 0.08);
        });
      }
    } else if (visual === 'plasma') {
      // Superheated Plasma Bolt + Volumetric Plasma Halo + Ionization Shockwave!
      const core = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 10, 8),
        new THREE.MeshBasicMaterial({
          color: 0xe0f2fe,
          transparent: true,
          opacity: 1,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      core.position.copy(_vec3A);
      const travelTime = Math.min(0.24, Math.max(0.12, dist / 28));
      const vel = _vec3Dir.clone().multiplyScalar(dist / travelTime);
      this.addVfxMesh(core, {
        life: travelTime,
        maxLife: travelTime,
        velocity: vel,
        expandRate: 0.6,
      });

      // Volumetric incandescent plasma halo riding with bolt
      this.spawnVolumetricPuff({
        pos: _vec3A.clone(),
        kind: 'fire',
        color: ev.color,
        baseScale: 0.95,
        expandRate: 0.9,
        life: travelTime + 0.08,
        velocity: vel.clone(),
        maxOpacity: 0.85,
        fadeInFrac: 0.1,
        additive: true,
      });

      // Trailing superheated beam
      const glowBeam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.14, dist, 8),
        new THREE.MeshBasicMaterial({
          color: ev.color,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      _vec3Mid.addVectors(_vec3A, _vec3B).multiplyScalar(0.5);
      glowBeam.position.copy(_vec3Mid);
      _quat.setFromUnitVectors(_upVec, _vec3Dir);
      glowBeam.quaternion.copy(_quat);
      this.addVfxMesh(glowBeam, { life: 0.42, maxLife: 0.42 });

      // Volumetric plasma ionization bloom on impact
      for (let p = 0; p < 5; p++) {
        const theta = (p / 5) * Math.PI * 2;
        this.spawnVolumetricPuff({
          pos: _vec3B.clone(),
          kind: 'fire',
          color: p === 0 ? 0xffffff : ev.color,
          baseScale: p === 0 ? 1.15 : 0.72,
          expandRate: 2.2,
          life: 0.45 + Math.random() * 0.22,
          delay: travelTime * 0.75,
          velocity: new THREE.Vector3(Math.cos(theta) * 1.4, 0.7 + Math.random() * 0.9, Math.sin(theta) * 1.4),
          drag: 3.0,
          maxOpacity: 0.88,
          fadeInFrac: 0.1,
          additive: true,
        });
      }

      // Impact plasma ring
      this.spawnShockwaveRing(_vec3B, ev.color, 0.28, 4.2, 0.52);
      this.spawnSparkShower(_vec3B, 10, 0x7dd3fc, 4.4, 2.0, 0.08);
    } else if (visual === 'sniper') {
      // Sniper / Long-Las: crimson target-lock beam + high-velocity supersonic crack shock ring + vapor trail!
      _vec3Mid.addVectors(_vec3A, _vec3B).multiplyScalar(0.5);
      _quat.setFromUnitVectors(_upVec, _vec3Dir);

      // Thin razor white core + crimson outer halo
      const core = new THREE.Mesh(
        new THREE.CylinderGeometry(0.024, 0.024, dist, 6),
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 1,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const sheath = new THREE.Mesh(
        new THREE.CylinderGeometry(0.072, 0.072, dist, 8),
        new THREE.MeshBasicMaterial({
          color: 0xf43f5e,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      core.position.copy(_vec3Mid);
      core.quaternion.copy(_quat);
      sheath.position.copy(_vec3Mid);
      sheath.quaternion.copy(_quat);
      this.addVfxMesh(core, { life: 0.32, maxLife: 0.32 });
      this.addVfxMesh(sheath, { life: 0.44, maxLife: 0.44 });

      // Supersonic Mach shock ring pulsing forward from barrel
      const machRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.2, 0.032, 6, 20),
        new THREE.MeshBasicMaterial({
          color: 0xfecdd3,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      machRing.position.copy(_vec3A).addScaledVector(_vec3Dir, 0.45);
      machRing.lookAt(_vec3B);
      this.addVfxMesh(machRing, {
        life: 0.28,
        maxLife: 0.28,
        expandRate: 3.4,
        velocity: _vec3Dir.clone().multiplyScalar(2.4),
      });

      // Lingering supersonic vapor puffs along the shot path
      const puffSteps = Math.min(5, Math.max(2, Math.floor(dist / 2.2)));
      for (let p = 1; p <= puffSteps; p++) {
        const pt = _vec3A.clone().lerp(_vec3B, p / (puffSteps + 1));
        this.spawnVolumetricPuff({
          pos: pt,
          kind: 'smoke',
          color: 0xcbd5e1,
          baseScale: 0.28,
          expandRate: 1.5,
          life: 0.65,
          delay: p * 0.025,
          velocity: new THREE.Vector3(0, 0.35, 0),
          maxOpacity: 0.34,
          fadeInFrac: 0.12,
          additive: false,
        });
      }
    } else if (visual === 'las') {
      // Twin-layer Las Beam: razor white-hot inner core + wide glowing outer beam!
      const shots = Math.max(1, ev.hitCount || 1);
      for (let s = 0; s < shots; s++) {
        const inner = new THREE.Mesh(
          new THREE.CylinderGeometry(0.032, 0.032, dist, 6),
          new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 1,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        const outer = new THREE.Mesh(
          new THREE.CylinderGeometry(0.095, 0.095, dist, 8),
          new THREE.MeshBasicMaterial({
            color: ev.color,
            transparent: true,
            opacity: 0.78,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        _vec3Mid.addVectors(_vec3A, _vec3B).multiplyScalar(0.5);
        _quat.setFromUnitVectors(_upVec, _vec3Dir);
        inner.position.copy(_vec3Mid);
        inner.quaternion.copy(_quat);
        outer.position.copy(_vec3Mid);
        outer.quaternion.copy(_quat);
        this.addVfxMesh(inner, { life: 0.3, maxLife: 0.3, delay: s * 0.09 });
        this.addVfxMesh(outer, { life: 0.38, maxLife: 0.38, delay: s * 0.09 });
      }
      // Blazing muzzle star flash
      const muzzle = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24, 0),
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.98,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      muzzle.position.copy(_vec3A);
      this.addVfxMesh(muzzle, { life: 0.16, maxLife: 0.16, expandRate: 2.2 });
    } else {
      // Bolter / Stub / Shotgun / Seismic — Distinct Ballistic Volley Signatures!
      const isShotgun = visual === 'shotgun';
      const isBolter = visual === 'bolter';
      const volleyCount = isShotgun ? 6 : Math.max(2, (ev.hitCount || 1) + 1);
      for (let v = 0; v < volleyCount; v++) {
        const slugLen = isBolter ? 1.05 : isShotgun ? 0.52 : 0.72;
        const slugRadius = isBolter ? 0.056 : isShotgun ? 0.028 : 0.04;
        const slug = new THREE.Mesh(
          new THREE.CylinderGeometry(slugRadius * 0.85, slugRadius * 1.15, slugLen, 6),
          new THREE.MeshBasicMaterial({
            color: v === 0 ? 0xffffff : ev.color,
            transparent: true,
            opacity: 0.98,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        slug.position.copy(_vec3A);
        const spreadDir = _vec3Dir.clone();
        if (isShotgun || isMiss) {
          const spreadAmp = isShotgun ? 0.22 : 0.16;
          spreadDir.x += (Math.random() - 0.5) * spreadAmp;
          spreadDir.y += (Math.random() - 0.5) * (spreadAmp * 0.65);
          spreadDir.z += (Math.random() - 0.5) * spreadAmp;
          spreadDir.normalize();
        }
        _quat.setFromUnitVectors(_upVec, spreadDir);
        slug.quaternion.copy(_quat);
        const travel = Math.min(0.24, Math.max(0.1, dist / (isBolter ? 30 : 35)));
        this.addVfxMesh(slug, {
          life: travel,
          maxLife: travel,
          delay: isShotgun ? 0 : v * 0.06,
          velocity: spreadDir.multiplyScalar(dist / travel),
        });
      }

      // Bolter gyrojet rocket smoke trail + mass-reactive micro-detonation on hit!
      if (isBolter) {
        const trailPts = Math.min(4, Math.max(2, Math.floor(dist / 2.4)));
        for (let t = 1; t <= trailPts; t++) {
          const pt = _vec3A.clone().lerp(_vec3B, t / (trailPts + 1));
          this.spawnVolumetricPuff({
            pos: pt,
            kind: 'smoke',
            color: 0x64748b,
            baseScale: 0.34,
            expandRate: 1.6,
            life: 0.55,
            delay: t * 0.03,
            velocity: new THREE.Vector3(0, 0.45, 0),
            maxOpacity: 0.4,
            fadeInFrac: 0.12,
            additive: false,
          });
        }
        if (!isMiss) {
          this.spawnVolumetricPuff({
            pos: _vec3B.clone(),
            kind: 'fire',
            color: 0xf97316,
            baseScale: 0.92,
            expandRate: 2.3,
            life: 0.34,
            delay: 0.1,
            maxOpacity: 0.95,
            fadeInFrac: 0.08,
            additive: true,
          });
        }
      }

      // Shotgun wide fiery muzzle cone + scatter embers
      if (isShotgun) {
        this.spawnVolumetricPuff({
          pos: _vec3A.clone().addScaledVector(_vec3Dir, 0.25),
          kind: 'fire',
          color: 0xfb923c,
          baseScale: 0.85,
          expandRate: 2.0,
          life: 0.22,
          velocity: _vec3Dir.clone().multiplyScalar(4.2),
          maxOpacity: 0.94,
          fadeInFrac: 0.08,
          additive: true,
        });
      }

      // Muzzle star burst
      const muzzleFlash = new THREE.Mesh(
        new THREE.OctahedronGeometry(isShotgun ? 0.36 : isBolter ? 0.32 : 0.26, 0),
        new THREE.MeshBasicMaterial({
          color: 0xfef08a,
          transparent: true,
          opacity: 0.96,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      muzzleFlash.position.copy(_vec3A);
      this.addVfxMesh(muzzleFlash, {
        life: 0.18,
        maxLife: 0.18,
        expandRate: 2.5,
        spinSpeed: 10,
        spinAxis: 'z',
      });
    }

    // --- 2. IMPACT / EXPLOSION / OUT-OF-ACTION SPECTACLE ---
    if (isOoa) {
      // Dramatic Out-Of-Action takedown shockwave + volumetric fire burst + rising dark smoke column + ember fountain!
      const groundPt = _vec3B.clone();
      groundPt.y -= 0.72;
      this.spawnShockwaveRing(groundPt, 0xef4444, 0.35, 5.2, 0.65);
      this.spawnShockwaveRing(groundPt, 0xfacc15, 0.22, 3.8, 0.48);

      const ooaFireColors = [0xfef08a, 0xf97316, 0xef4444, 0xdc2626];
      for (let f = 0; f < 8; f++) {
        const theta = (f / 8) * Math.PI * 2 + Math.random() * 0.4;
        this.spawnVolumetricPuff({
          pos: _vec3B.clone().add(new THREE.Vector3(0, -0.15 + f * 0.08, 0)),
          kind: 'fire',
          color: ooaFireColors[f % ooaFireColors.length],
          baseScale: 0.78 + Math.random() * 0.36,
          expandRate: 2.2,
          life: 0.55 + Math.random() * 0.28,
          delay: f * 0.018,
          velocity: new THREE.Vector3(
            Math.cos(theta) * (1.2 + Math.random() * 1.4),
            1.6 + Math.random() * 2.2,
            Math.sin(theta) * (1.2 + Math.random() * 1.4)
          ),
          gravity: -1.4,
          drag: 2.8,
          maxOpacity: 0.9,
          fadeInFrac: 0.1,
          additive: true,
        });
      }
      for (let s = 0; s < 8; s++) {
        const theta = (s / 8) * Math.PI * 2;
        this.spawnVolumetricPuff({
          pos: _vec3B.clone().add(new THREE.Vector3(Math.cos(theta) * 0.22, 0.05, Math.sin(theta) * 0.22)),
          kind: 'smoke',
          color: s % 2 === 0 ? 0x1e293b : 0x334155,
          baseScale: 0.72 + Math.random() * 0.3,
          expandRate: 2.1,
          life: 1.15 + Math.random() * 0.45,
          delay: 0.06 + s * 0.025,
          velocity: new THREE.Vector3(
            Math.cos(theta) * (0.9 + Math.random() * 0.8),
            1.4 + Math.random() * 1.3,
            Math.sin(theta) * (0.9 + Math.random() * 0.8)
          ),
          gravity: -0.9,
          drag: 2.0,
          maxOpacity: 0.66,
          fadeInFrac: 0.2,
          additive: false,
        });
      }

      this.spawnSparkShower(_vec3B, 16, 0xf97316, 5.2, 4.2, 0.095);
    } else if (isBlast) {
      // Multi-stage Volumetric Grenade / Blast Detonation: blinding flash + 14 fireball plumes + 14 billowing mushroom smoke clouds!
      const isGasOrAcid = ev.color === 0x2dd4bf || ev.color === 0x4ade80 || ev.color === 0xa3e635;
      const isPlasmaBlast = ev.color === 0x38bdf8 || ev.color === 0x0ea5e9 || ev.color === 0x22d3ee;
      const blastFireColors = isGasOrAcid
        ? [0xd9f99d, 0x4ade80, 0x22c55e, 0x16a34a]
        : isPlasmaBlast
        ? [0xffffff, 0xe0f2fe, 0x38bdf8, 0x0284c7]
        : [0xffffff, 0xfef08a, 0xf97316, 0xea580c, 0xdc2626];
      const blastSmokeColors = isGasOrAcid
        ? [0x14532d, 0x166534, 0x365314]
        : [0x1e293b, 0x334155, 0x475569, 0x27272a];

      // Blinding core detonation flash
      this.spawnVolumetricPuff({
        pos: _vec3B.clone(),
        kind: 'fire',
        color: 0xffffff,
        baseScale: 1.55,
        expandRate: 1.9,
        life: 0.28,
        maxOpacity: 1.0,
        fadeInFrac: 0.06,
        additive: true,
      });

      // 14 expanding volumetric fireball plumes bursting radially and curling upward
      for (let f = 0; f < 14; f++) {
        const theta = (f / 14) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
        const speed = 2.4 + Math.random() * 4.4;
        const vel = new THREE.Vector3(
          Math.cos(theta) * speed,
          1.4 + Math.random() * 3.8,
          Math.sin(theta) * speed
        );
        this.spawnVolumetricPuff({
          pos: _vec3B.clone().add(
            new THREE.Vector3((Math.random() - 0.5) * 0.35, (Math.random() - 0.3) * 0.25, (Math.random() - 0.5) * 0.35)
          ),
          kind: 'fire',
          color: blastFireColors[f % blastFireColors.length],
          baseScale: 0.78 + Math.random() * 0.55,
          expandRate: 2.4 + Math.random() * 1.1,
          life: 0.52 + Math.random() * 0.34,
          delay: (f % 4) * 0.018,
          velocity: vel,
          gravity: -1.8,
          drag: 3.1,
          maxOpacity: 0.92,
          fadeInFrac: 0.1,
          spinRate: (Math.random() - 0.5) * 3.6,
          additive: true,
        });
      }

      // 14 thick billowing dark volumetric mushroom smoke clouds lingering above the blast
      for (let s = 0; s < 14; s++) {
        const theta = (s / 14) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
        const radial = 1.6 + Math.random() * 3.2;
        const isStem = s < 4;
        const vel = new THREE.Vector3(
          Math.cos(theta) * (isStem ? 0.6 : radial),
          isStem ? 2.6 + Math.random() * 1.6 : 1.5 + Math.random() * 2.2,
          Math.sin(theta) * (isStem ? 0.6 : radial)
        );
        this.spawnVolumetricPuff({
          pos: _vec3B.clone().add(
            new THREE.Vector3((Math.random() - 0.5) * 0.4, (Math.random() - 0.2) * 0.3, (Math.random() - 0.5) * 0.4)
          ),
          kind: 'smoke',
          color: blastSmokeColors[s % blastSmokeColors.length],
          baseScale: 0.92 + Math.random() * 0.55,
          expandRate: 2.15 + Math.random() * 0.75,
          life: 1.28 + Math.random() * 0.52,
          delay: 0.05 + (s % 5) * 0.025,
          velocity: vel,
          gravity: -1.2,
          drag: 2.4,
          maxOpacity: isGasOrAcid ? 0.6 : 0.72,
          fadeInFrac: 0.18,
          spinRate: (Math.random() - 0.5) * 1.6,
          additive: false,
        });
      }

      // Floating hot embers & shrapnel sparks
      for (let e = 0; e < 10; e++) {
        const theta = Math.random() * Math.PI * 2;
        const spd = 2.5 + Math.random() * 3.8;
        this.spawnVolumetricPuff({
          pos: _vec3B.clone(),
          kind: 'ember',
          color: isGasOrAcid ? 0xa3e635 : isPlasmaBlast ? 0x7dd3fc : 0xfde047,
          baseScale: 0.22 + Math.random() * 0.16,
          expandRate: -0.4,
          life: 0.68 + Math.random() * 0.42,
          velocity: new THREE.Vector3(Math.cos(theta) * spd, 2.8 + Math.random() * 3.4, Math.sin(theta) * spd),
          gravity: 4.5,
          drag: 1.1,
          maxOpacity: 0.96,
          fadeInFrac: 0.08,
          additive: true,
        });
      }

      const groundPt = _vec3B.clone();
      groundPt.y -= 0.72;
      this.spawnShockwaveRing(groundPt, isPlasmaBlast ? 0x38bdf8 : 0xfacc15, 0.35, 6.2, 0.62);
      this.spawnSparkShower(_vec3B, 14, isPlasmaBlast ? 0x7dd3fc : 0xf97316, 5.5, 3.4, 0.09);
    } else if (!isMiss) {
      // Standard Hit Volumetric Impact Flash + Dust/Smoke Puff + Spark Burst (Blue/Silver shimmer if Armor Saved!)
      const hitColor = ev.isSaved ? 0x93c5fd : ev.isBlaze ? 0xf97316 : ev.color;
      this.spawnVolumetricPuff({
        pos: _vec3B.clone(),
        kind: 'fire',
        color: hitColor,
        baseScale: ev.isCrit ? 1.1 : 0.72,
        expandRate: 2.1,
        life: 0.36,
        maxOpacity: 0.92,
        fadeInFrac: 0.08,
        additive: true,
      });
      for (let d = 0; d < 2; d++) {
        this.spawnVolumetricPuff({
          pos: _vec3B.clone().add(new THREE.Vector3((d - 0.5) * 0.18, 0.05, (d - 0.5) * 0.14)),
          kind: 'smoke',
          color: ev.isBlaze ? 0x334155 : 0x64748b,
          baseScale: 0.48,
          expandRate: 1.65,
          life: 0.62 + d * 0.15,
          velocity: new THREE.Vector3((d - 0.5) * 0.9, 0.9 + d * 0.3, (0.5 - d) * 0.8),
          drag: 2.2,
          maxOpacity: 0.45,
          fadeInFrac: 0.16,
          additive: false,
        });
      }
      this.spawnShockwaveRing(_vec3B, hitColor, 0.22, 3.0, 0.4);
      this.spawnSparkShower(_vec3B, ev.isCrit ? 12 : 7, hitColor, 3.8, 2.2, 0.075);
    } else {
      // Soft volumetric dust/ricochet puff on miss
      for (let m = 0; m < 2; m++) {
        this.spawnVolumetricPuff({
          pos: _vec3B.clone().add(new THREE.Vector3((m - 0.5) * 0.16, 0, (0.5 - m) * 0.16)),
          kind: 'smoke',
          color: 0x94a3b8,
          baseScale: 0.46,
          expandRate: 1.75,
          life: 0.52,
          velocity: new THREE.Vector3((m - 0.5) * 1.1, 0.65, (0.5 - m) * 0.9),
          drag: 2.4,
          maxOpacity: 0.42,
          fadeInFrac: 0.14,
          additive: false,
        });
      }
    }

    // Secondary Blast / Template splash bursts (volumetric fire + billowing smoke at every affected tile)
    if (ev.secondaryPoints && ev.secondaryPoints.length > 0) {
      ev.secondaryPoints.forEach((pt) => {
        tileToWorld(pt.x, pt.z, pt.y, this.arena, _vec3C);
        _vec3C.y += 0.95;
        this.spawnVolumetricPuff({
          pos: _vec3C.clone(),
          kind: 'fire',
          color: ev.color,
          baseScale: 0.88,
          expandRate: 2.1,
          life: 0.48,
          velocity: new THREE.Vector3(0, 1.2, 0),
          drag: 2.6,
          maxOpacity: 0.86,
          fadeInFrac: 0.1,
          additive: true,
        });
        this.spawnVolumetricPuff({
          pos: _vec3C.clone().add(new THREE.Vector3(0, 0.18, 0)),
          kind: 'smoke',
          color: 0x334155,
          baseScale: 0.82,
          expandRate: 1.85,
          life: 1.05,
          delay: 0.06,
          velocity: new THREE.Vector3((Math.random() - 0.5) * 0.8, 1.4, (Math.random() - 0.5) * 0.8),
          drag: 2.1,
          maxOpacity: 0.56,
          fadeInFrac: 0.18,
          additive: false,
        });
        this.spawnShockwaveRing(_vec3C, ev.color, 0.22, 3.2, 0.45);
        this.spawnSparkShower(_vec3C, 6, ev.color, 3.4, 2.0, 0.07);
      });
    }

    // --- 3. FLOATING 3D COMBAT CALLOUT SPRITES (Primary + Staggered Status Plaques) ---
    if (ev.label) {
      const textColor = isOoa
        ? 0xfef08a
        : isMiss
        ? 0x94a3b8
        : ev.isSaved
        ? 0x93c5fd
        : ev.isBlaze
        ? 0xfb923c
        : ev.damage && ev.damage > 0
        ? 0xf87171
        : 0xfacc15;
      this.spawnFloatingCallout(
        _vec3B,
        ev.label,
        ev.subLabel,
        textColor,
        Boolean(isOoa || ev.isCrit)
      );
    }

    // Staggered secondary status & reward callouts so key tabletop rules pop clearly in 3D space
    let secondaryDelay = 0.2;
    if (ev.isFirstBlood) {
      this.spawnFloatingCallout(_vec3B, 'FIRST BLOOD!', 'OPENING KILL', 0xfbbf24, true, {
        delay: 0.14,
        offsetY: 0.42,
      });
      secondaryDelay += 0.16;
    }
    if (isOoa && ev.attackerId && ev.attackerId !== ev.targetId) {
      this.spawnFloatingCallout(_vec3A, '+2 XP', 'TAKEDOWN', 0xfbbf24, false, {
        delay: 0.24,
        offsetY: 0.22,
        compact: true,
      });
    }
    if (ev.isOverwatch && ev.attackerId) {
      this.spawnFloatingCallout(_vec3A, 'OVERWATCH!', 'SNAP-FIRE', 0x38bdf8, false, {
        delay: 0.05,
        offsetY: 0.32,
        compact: true,
      });
    }
    if (ev.isWyrd && ev.attackerId) {
      this.spawnFloatingCallout(_vec3A, 'WYRD SURGE!', ev.weaponName?.toUpperCase(), 0xc084fc, false, {
        delay: 0.06,
        offsetY: 0.32,
        compact: true,
      });
    }
    if (ev.isHighGround && !isMiss && !isOoa) {
      this.spawnFloatingCallout(_vec3A, 'HIGH GROUND', '+1 TO HIT', 0x7dd3fc, false, {
        delay: 0.16,
        offsetY: 0.25,
        compact: true,
      });
    }
    if (ev.isSeriouslyInjured && !isOoa) {
      this.spawnFloatingCallout(_vec3B, 'SERIOUSLY INJURED', 'CRAWL ONLY', 0xef4444, false, {
        delay: secondaryDelay,
        compact: true,
      });
      secondaryDelay += 0.16;
    } else if (ev.isFleshWound && !isOoa) {
      this.spawnFloatingCallout(_vec3B, 'FLESH WOUND', '-1 TOUGHNESS', 0xfb7185, false, {
        delay: secondaryDelay,
        compact: true,
      });
      secondaryDelay += 0.16;
    }
    if (ev.isPinned && (!ev.label || !ev.label.toUpperCase().includes('PIN'))) {
      this.spawnFloatingCallout(_vec3B, 'PINNED!', 'STAND UP 1 AP', 0xf59e0b, false, {
        delay: secondaryDelay,
        compact: true,
      });
      secondaryDelay += 0.16;
    }
    if (ev.isSaved && (!ev.label || !ev.label.toUpperCase().includes('SAVED'))) {
      this.spawnFloatingCallout(_vec3B, 'ARMOR SAVED!', 'DEFLECTED', 0x38bdf8, false, {
        delay: secondaryDelay,
        compact: true,
      });
      secondaryDelay += 0.16;
    }
    if (ev.isBlaze && (!ev.label || !ev.label.toUpperCase().includes('BLAZE'))) {
      this.spawnFloatingCallout(_vec3B, 'BLAZE!', 'ON FIRE', 0xf97316, false, {
        delay: secondaryDelay,
        compact: true,
      });
      secondaryDelay += 0.16;
    }
    if (ev.isKnockback && (!ev.label || !ev.label.toUpperCase().includes('KNOCK'))) {
      this.spawnFloatingCallout(_vec3B, 'KNOCKBACK!', 'PUSHED 1"', 0x38bdf8, false, {
        delay: secondaryDelay,
        compact: true,
      });
      secondaryDelay += 0.16;
    }
    if (ev.isDrag) {
      // Gleaming taut Harpoon Drag steel cable connecting shooter and pulled target
      const cableGeo = new THREE.CylinderGeometry(0.032, 0.032, dist, 8);
      cableGeo.rotateX(Math.PI / 2);
      const cableMat = new THREE.MeshBasicMaterial({
        color: 0xe2e8f0,
        transparent: true,
        opacity: 0.92,
      });
      const cable = new THREE.Mesh(cableGeo, cableMat);
      cable.position.lerpVectors(_vec3A, _vec3B, 0.5);
      cable.lookAt(_vec3B);
      this.addVfxMesh(cable, { life: 0.55, maxLife: 0.55 });
      this.spawnFloatingCallout(_vec3B, 'HARPOON DRAG!', 'PULLED CLOSER', 0x38bdf8, false, {
        delay: secondaryDelay,
        compact: true,
      });
      secondaryDelay += 0.16;
    }
    if (ev.isScatter && ev.scatterFrom) {
      // Blast Scatter deviation arc + glowing amber blast landing ring
      const scStart = tileToWorld(ev.scatterFrom.x, ev.scatterFrom.z, ev.scatterFrom.y, this.arena);
      scStart.y += 0.35;
      const scEnd = _vec3B.clone();
      scEnd.y = Math.max(0.25, scEnd.y - 0.65);
      const scMid = scStart.clone().lerp(scEnd, 0.5);
      scMid.y += 1.05;
      const scatterCurve = new THREE.QuadraticBezierCurve3(scStart, scMid, scEnd);
      const scatterTube = new THREE.Mesh(
        new THREE.TubeGeometry(scatterCurve, 18, 0.045, 6, false),
        new THREE.MeshBasicMaterial({
          color: 0xfbbf24,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      this.addVfxMesh(scatterTube, { life: 0.95, maxLife: 0.95 });
      this.spawnShockwaveRing(scEnd, 0xf59e0b, 0.35, 3.8, 0.65);
    }
    if (ev.isFlash) {
      // Radiant Photon Flash expanding white-gold strobe dome
      const flashDome = new THREE.Mesh(
        new THREE.SphereGeometry(0.45, 16, 12),
        new THREE.MeshBasicMaterial({
          color: 0xfef9c3,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      flashDome.position.copy(_vec3B);
      this.addVfxMesh(flashDome, { life: 0.48, maxLife: 0.48, expandRate: 6.2 });
      this.spawnShockwaveRing(_vec3B, 0xfef08a, 0.25, 4.5, 0.52);
    }
    if (ev.isWeb) {
      this.spawnShockwaveRing(_vec3B, 0x67e8f9, 0.22, 3.1, 0.55);
    }
    if (ev.isInsane && (!ev.label || !ev.label.toUpperCase().includes('INSANE'))) {
      this.spawnShockwaveRing(_vec3B, 0xd946ef, 0.22, 3.4, 0.55);
      this.spawnFloatingCallout(_vec3B, 'INSANE!', 'D6 MADNESS', 0xe879f9, false, {
        delay: secondaryDelay,
        compact: true,
      });
      secondaryDelay += 0.16;
    }
    if (ev.isNerveFail) {
      this.spawnFloatingCallout(_vec3B, 'NERVE FAILED!', 'ALLY BROKEN', 0xc084fc, false, {
        delay: secondaryDelay,
        compact: true,
      });
      secondaryDelay += 0.16;
    }
    if (ev.isGraviton) {
      this.spawnShockwaveRing(_vec3B, 0x818cf8, 0.3, 4.2, 0.62);
      this.spawnShockwaveRing(_vec3B, 0xa855f7, 0.18, 2.8, 0.48);
      this.spawnFloatingCallout(_vec3B, 'GRAV WELL!', '2x MOVE TERRAIN', 0x818cf8, false, {
        delay: secondaryDelay,
        compact: true,
      });
      secondaryDelay += 0.16;
    }
    if (ev.isStrayShot) {
      this.spawnShockwaveRing(_vec3B, 0xf59e0b, 0.16, 2.4, 0.45);
    }
    if (ev.isWallSlam) {
      this.spawnShockwaveRing(_vec3B, 0xf59e0b, 0.2, 3.2, 0.5);
      for (let s = 0; s < 5; s++) {
        this.spawnVolumetricPuff({
          pos: _vec3B.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.25, (Math.random() - 0.5) * 0.3)),
          kind: 'ember',
          color: 0xfde047,
          baseScale: 0.22,
          expandRate: -0.3,
          life: 0.5,
          velocity: new THREE.Vector3((Math.random() - 0.5) * 2.6, 1.5 + Math.random() * 1.4, (Math.random() - 0.5) * 2.6),
          gravity: -1.8,
          drag: 1.5,
          maxOpacity: 0.95,
          fadeInFrac: 0.1,
          additive: true,
        });
      }
      this.spawnFloatingCallout(_vec3B, 'WALL SLAM!', '+1 BONUS DMG', 0xfbbf24, false, {
        delay: secondaryDelay,
        compact: true,
      });
      secondaryDelay += 0.16;
    }
    if (ev.isDoorBreach) {
      const breachDome = new THREE.Mesh(
        new THREE.SphereGeometry(0.45, 14, 10),
        new THREE.MeshBasicMaterial({
          color: 0xf97316,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      breachDome.position.copy(_vec3B);
      this.addVfxMesh(breachDome, { life: 0.52, maxLife: 0.52, expandRate: 5.5 });
      this.spawnShockwaveRing(_vec3B, 0xf97316, 0.3, 4.4, 0.58);
      this.spawnShockwaveRing(_vec3B, 0xfde047, 0.18, 2.8, 0.44);
    }
    if (ev.isTrapBlast) {
      const trapDome = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 16, 12),
        new THREE.MeshBasicMaterial({
          color: ev.color,
          transparent: true,
          opacity: 0.76,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      trapDome.position.copy(_vec3B);
      this.addVfxMesh(trapDome, { life: 0.5, maxLife: 0.5, expandRate: 6.0 });
      this.spawnShockwaveRing(_vec3B, ev.color, 0.25, 4.8, 0.6);
      this.spawnShockwaveRing(_vec3B, 0xfef08a, 0.15, 2.9, 0.45);
    }
    if (ev.isWallSlam) {
      this.spawnShockwaveRing(_vec3B, 0xf59e0b, 0.2, 3.2, 0.5);
      for (let s = 0; s < 5; s++) {
        this.spawnVolumetricPuff({
          pos: _vec3B.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.25, (Math.random() - 0.5) * 0.3)),
          kind: 'ember',
          color: 0xfde047,
          baseScale: 0.22,
          expandRate: -0.3,
          life: 0.5,
          velocity: new THREE.Vector3((Math.random() - 0.5) * 2.6, 1.5 + Math.random() * 1.4, (Math.random() - 0.5) * 2.6),
          gravity: -1.8,
          drag: 1.5,
          maxOpacity: 0.95,
          fadeInFrac: 0.1,
          additive: true,
        });
      }
      this.spawnFloatingCallout(_vec3B, 'WALL SLAM!', '+1 BONUS DMG', 0xfbbf24, false, {
        delay: secondaryDelay,
        compact: true,
      });
      secondaryDelay += 0.16;
    }
    if (ev.isDoorBreach) {
      const breachDome = new THREE.Mesh(
        new THREE.SphereGeometry(0.45, 14, 10),
        new THREE.MeshBasicMaterial({
          color: 0xf97316,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      breachDome.position.copy(_vec3B);
      this.addVfxMesh(breachDome, { life: 0.52, maxLife: 0.52, expandRate: 5.5 });
      this.spawnShockwaveRing(_vec3B, 0xf97316, 0.3, 4.4, 0.58);
      this.spawnShockwaveRing(_vec3B, 0xfde047, 0.18, 2.8, 0.44);
    }
    if (ev.isTrapBlast) {
      const trapDome = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 16, 12),
        new THREE.MeshBasicMaterial({
          color: ev.color,
          transparent: true,
          opacity: 0.76,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      trapDome.position.copy(_vec3B);
      this.addVfxMesh(trapDome, { life: 0.5, maxLife: 0.5, expandRate: 6.0 });
      this.spawnShockwaveRing(_vec3B, ev.color, 0.25, 4.8, 0.6);
      this.spawnShockwaveRing(_vec3B, 0xfef08a, 0.15, 2.9, 0.45);
    }
    if (ev.isPerils) {
      const perilsSphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 16, 12),
        new THREE.MeshBasicMaterial({
          color: 0xe11d48,
          transparent: true,
          opacity: 0.68,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      perilsSphere.position.copy(_vec3A);
      this.addVfxMesh(perilsSphere, { life: 0.56, maxLife: 0.56, expandRate: 5.2 });
      this.spawnShockwaveRing(_vec3A, 0xe11d48, 0.25, 4.6, 0.65);
      this.spawnShockwaveRing(_vec3A, 0xc084fc, 0.18, 3.2, 0.52);
    }
    if (ev.isPsychicDeny && ev.denyFrom) {
      const denyStart = tileToWorld(ev.denyFrom.x, ev.denyFrom.z, ev.denyFrom.y, this.arena);
      denyStart.y += 1.05;
      const denyDist = Math.max(0.25, denyStart.distanceTo(_vec3B));
      const beamGeo = new THREE.CylinderGeometry(0.055, 0.055, denyDist, 8);
      beamGeo.rotateX(Math.PI / 2);
      const beam = new THREE.Mesh(
        beamGeo,
        new THREE.MeshBasicMaterial({
          color: 0x22d3ee,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      beam.position.lerpVectors(denyStart, _vec3B, 0.5);
      beam.lookAt(_vec3B);
      this.addVfxMesh(beam, { life: 0.62, maxLife: 0.62 });
      this.spawnShockwaveRing(_vec3B, 0x22d3ee, 0.22, 4.0, 0.58);
      this.spawnShockwaveRing(denyStart, 0x818cf8, 0.18, 2.4, 0.45);
    }
    if (ev.isAlarm) {
      this.spawnShockwaveRing(_vec3B, 0xef4444, 0.45, 8.5, 0.85);
      this.spawnFloatingCallout(_vec3B, 'ALARM RAISED!', 'SENTRIES ALERTED', 0xef4444, true, {
        delay: 0.12,
        offsetY: 0.55,
      });
    }
    if (ev.isJammed) {
      this.spawnFloatingCallout(_vec3A, 'OUT OF AMMO!', 'RELOAD', 0xef4444, false, {
        delay: 0.28,
        offsetY: 0.35,
        compact: true,
      });
    }

    // --- 4. PERSISTENT BATTLE SCARS & CINEMATIC ACTION CAMERA ---
    const groundImpact = tileToWorld(ev.to.x, ev.to.z, ev.to.y, this.arena);
    const isChemHit =
      ev.color === 0x2dd4bf || ev.color === 0x4ade80 || ev.color === 0xa3e635;
    const isPlasmaHit =
      visual === 'plasma' ||
      ev.color === 0x38bdf8 ||
      ev.color === 0x0ea5e9 ||
      ev.color === 0x22d3ee;

    // Never duplicate persistent scars when replaying a recorded AI turn moment
    if (!opts?.replay) {
      if (
        !isMelee &&
        (visual === 'bolter' || visual === 'stub' || visual === 'shotgun')
      ) {
        const shooterGround = this.fighterWorldPos(ev.from.x, ev.from.z, ev.from.y);
        this.addPersistentBattleScar(shooterGround, 'shells');
      }

      const impactScarKind: 'scorch' | 'plasma_burn' | 'chem_pool' = isChemHit
        ? 'chem_pool'
        : isPlasmaHit
        ? 'plasma_burn'
        : 'scorch';

      if (isOoa) {
        if (isBlast || isTemplate || isPlasmaHit || isChemHit) {
          this.addPersistentBattleScar(groundImpact, impactScarKind);
        }
        this.addPersistentBattleScar(groundImpact, 'casualty');
      } else if (isBlast || isTemplate) {
        this.addPersistentBattleScar(groundImpact, impactScarKind);
      } else if (!isMiss && (isPlasmaHit || isChemHit)) {
        this.addPersistentBattleScar(groundImpact, impactScarKind);
      }

      // Also scar up to 3 secondary tiles hit by blast / template weapons
      if ((isBlast || isTemplate) && ev.secondaryPoints && ev.secondaryPoints.length > 0) {
        const maxSecondaryScars = Math.min(3, ev.secondaryPoints.length);
        for (let s = 0; s < maxSecondaryScars; s++) {
          const pt = ev.secondaryPoints[s];
          const secGround = tileToWorld(pt.x, pt.z, pt.y, this.arena);
          this.addPersistentBattleScar(secGround, impactScarKind);
        }
      }
    }

    // Dynamic Cinematic Action Camera framing for shots, melee clashes, explosions & takedowns
    if (!opts?.skipCamera) {
      this.playCinematicAction(ev, {
        force: Boolean(opts?.replay),
        returnAfter: !opts?.replay,
      });
    }
  }

  /** Smoothly choreographs an action camera angle tailored to the shot, melee clash, or blast */
  public playCinematicAction(
    ev: SkirmishVfxEvent,
    opts?: { force?: boolean; returnAfter?: boolean }
  ) {
    if (!this.cinematicCamEnabled && !opts?.force) return;

    const fromPt = tileToWorld(ev.from.x, ev.from.z, ev.from.y, this.arena);
    const toPt = tileToWorld(ev.to.x, ev.to.z, ev.to.y, this.arena);
    fromPt.y += 0.9;
    toPt.y += 0.85;

    const dx = toPt.x - fromPt.x;
    const dz = toPt.z - fromPt.z;
    const horizDist = Math.hypot(dx, dz);

    // Save tactical overview angle once before diving in, so we can glide back cleanly
    if (opts?.returnAfter !== false && !this.preActionCamPos && !this.preActionCamTarget) {
      this.preActionCamPos = (this.cameraLerpPos ?? this.camera.position).clone();
      this.preActionCamTarget = (this.cameraLerpTarget ?? this.controls.target).clone();
    }

    const visual = ev.weaponVisual || 'bolter';
    const isMelee = ev.type === 'melee' || visual === 'blade' || visual === 'heavyaxe';
    const isOoa = ev.type === 'ooa';
    const isBlast = Boolean(ev.isBlast || ev.type === 'explosion' || ev.isTemplate || visual === 'flamer');

    // Choose a deterministic side sign based on current camera position so the camera never whips 180°
    const dirX = horizDist > 0.15 ? dx / horizDist : 0;
    const dirZ = horizDist > 0.15 ? dz / horizDist : 1;
    const perpX = -dirZ;
    const perpZ = dirX;
    const toCamX = this.camera.position.x - toPt.x;
    const toCamZ = this.camera.position.z - toPt.z;
    const sideSign = toCamX * perpX + toCamZ * perpZ >= 0 ? 1 : -1;

    let camTarget: THREE.Vector3;
    let camPos: THREE.Vector3;
    let holdSeconds = 1.25;

    if (isBlast) {
      // Wide-angle dramatic blast framing centered on detonation zone
      camTarget = toPt.clone();
      camPos = new THREE.Vector3(
        toPt.x + (perpX * sideSign * 6.8 - dirX * 6.2),
        Math.max(toPt.y + 6.4, 7.2),
        toPt.z + (perpZ * sideSign * 6.8 - dirZ * 6.2)
      );
      holdSeconds = isOoa ? 1.85 : 1.5;
    } else if (isOoa) {
      // Tight dramatic kill-cam framing the fallen fighter and strike vector
      camTarget = toPt.clone();
      camPos = new THREE.Vector3(
        toPt.x + (perpX * sideSign * 4.4 - dirX * 5.2),
        Math.max(toPt.y + 4.4, 5.0),
        toPt.z + (perpZ * sideSign * 4.4 - dirZ * 5.2)
      );
      holdSeconds = 1.75;
    } else if (isMelee || horizDist < 2.2) {
      // Low 3/4 flanking duel cam right beside the melee clash
      camTarget = fromPt.clone().lerp(toPt, 0.52);
      camPos = new THREE.Vector3(
        camTarget.x + perpX * sideSign * 6.2 - dirX * 2.8,
        Math.max(camTarget.y + 4.0, 4.6),
        camTarget.z + perpZ * sideSign * 6.2 - dirZ * 2.8
      );
      holdSeconds = 1.35;
    } else {
      // Dynamic over-the-shoulder gun-cam looking past the shooter toward the target
      camTarget = fromPt.clone().lerp(toPt, 0.62);
      const backPull = THREE.MathUtils.clamp(4.4 + horizDist * 0.14, 4.4, 6.8);
      const sidePull = 3.2 * sideSign;
      camPos = new THREE.Vector3(
        fromPt.x - dirX * backPull + perpX * sidePull,
        Math.max(fromPt.y + 3.4, toPt.y + 2.8, 3.8),
        fromPt.z - dirZ * backPull + perpZ * sidePull
      );
      holdSeconds = ev.isCrit ? 1.55 : 1.2;
    }

    // Clamp camera height & horizontal reach within safe arena bounds
    const maxBound = Math.max(this.arena.width, this.arena.depth) * TILE_SIZE * 0.95;
    camPos.x = THREE.MathUtils.clamp(camPos.x, -maxBound, maxBound);
    camPos.z = THREE.MathUtils.clamp(camPos.z, -maxBound, maxBound);
    camPos.y = THREE.MathUtils.clamp(camPos.y, 3.2, 24);

    this.cameraTrackFighterId = null;
    this.cameraLerpSpeed = 6.6;
    this.cameraLerpTarget = camTarget;
    this.cameraLerpPos = camPos;
    this.cinematicReturnTimer =
      opts?.returnAfter === false ? 0 : holdSeconds / (this.animSpeed === 2 ? 1.4 : 1);
  }

  /** Spawns a temporary glowing movement/charge arc & landing ring during AI Turn Replay */
  public spawnReplayMoveArc(
    from: { x: number; z: number; elevation: number },
    to: { x: number; z: number; elevation: number },
    color = 0xf87171,
    label?: string
  ) {
    const pA = tileToWorld(from.x, from.z, from.elevation, this.arena);
    const pB = tileToWorld(to.x, to.z, to.elevation, this.arena);
    pA.y += 0.18;
    pB.y += 0.18;

    const mid = pA.clone().lerp(pB, 0.5);
    mid.y = Math.max(pA.y, pB.y) + Math.min(1.6, 0.45 + pA.distanceTo(pB) * 0.14);

    if (pA.distanceTo(pB) > 0.25) {
      const curve = new THREE.QuadraticBezierCurve3(pA, mid, pB);
      const tubeGeo = new THREE.TubeGeometry(curve, 18, 0.055, 6, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const arcMesh = new THREE.Mesh(tubeGeo, tubeMat);
      this.addVfxMesh(arcMesh, { life: 1.45, maxLife: 1.45 });
    }

    this.spawnShockwaveRing(pB.clone().add(new THREE.Vector3(0, 0.08, 0)), color, 0.28, 2.2, 0.9);
    if (label) {
      this.spawnFloatingCallout(pB.clone().add(new THREE.Vector3(0, 0.95, 0)), label, undefined, color, false, {
        compact: true,
      });
    }
  }

  public focusOnWorldTile(x: number, z: number, elevation: number) {
    this.cameraTrackFighterId = null;
    const target = this.fighterWorldPos(x, z, elevation);
    target.y += 0.65;
    // Preserve current camera viewing angle while gently centering on the acting fighter
    const offset = this.camera.position.clone().sub(this.controls.target);
    const dist = offset.length();
    if (dist > 22) {
      offset.multiplyScalar(16.5 / dist);
    } else if (dist < 8.5) {
      offset.multiplyScalar(11.5 / Math.max(0.1, dist));
    }
    this.cameraLerpTarget = target;
    this.cameraLerpPos = target.clone().add(offset);
  }

  public focusActionSpan(
    from: { x: number; z: number; elevation: number },
    to: { x: number; z: number; elevation: number }
  ) {
    this.cameraTrackFighterId = null;
    const pA = this.fighterWorldPos(from.x, from.z, from.elevation, new THREE.Vector3());
    const pB = this.fighterWorldPos(to.x, to.z, to.elevation, new THREE.Vector3());
    const mid = pA.clone().lerp(pB, 0.55);
    mid.y += 0.65;
    const span = pA.distanceTo(pB);
    const offset = this.camera.position.clone().sub(this.controls.target);
    const desiredDist = THREE.MathUtils.clamp(11.5 + span * 0.72, 12.5, 22.5);
    const currDist = Math.max(0.1, offset.length());
    offset.multiplyScalar(desiredDist / currDist);
    this.cameraLerpTarget = mid;
    this.cameraLerpPos = mid.clone().add(offset);
  }

  public setCameraPreset(
    preset: 'iso' | 'top' | 'focus' | 'ots',
    focusTile?: { x: number; z: number; elevation: number; facing?: number },
    lookAtTile?: { x: number; z: number; elevation: number }
  ) {
    this.cameraTrackFighterId = null;
    this.preActionCamPos = null;
    this.preActionCamTarget = null;
    this.cinematicReturnTimer = 0;
    this.cameraLerpSpeed = 5.2;
    if (preset === 'iso') {
      const isoScale = 1 + (this.boardScale - 1) * 0.68;
      this.cameraLerpPos = new THREE.Vector3(0, 17.5 * isoScale, 20.5 * isoScale);
      this.cameraLerpTarget = new THREE.Vector3(0, 0.6, 0);
    } else if (preset === 'top') {
      const topScale = this.boardScale * 0.94;
      this.cameraLerpPos = new THREE.Vector3(0, 32 * topScale, 5.0 * topScale);
      this.cameraLerpTarget = new THREE.Vector3(0, 0, 0);
    } else if (preset === 'ots' && focusTile) {
      // Low Over-the-Shoulder tactical camera behind the fighter looking toward target or facing!
      const origin = tileToWorld(focusTile.x, focusTile.z, focusTile.elevation, this.arena);
      let dirX = Math.sin(focusTile.facing ?? Math.PI);
      let dirZ = Math.cos(focusTile.facing ?? Math.PI);
      let targetPt = origin.clone().add(new THREE.Vector3(dirX * 6, 1.0, dirZ * 6));
      if (lookAtTile) {
        targetPt = tileToWorld(lookAtTile.x, lookAtTile.z, lookAtTile.elevation, this.arena);
        targetPt.y += 0.95;
        const dx = targetPt.x - origin.x;
        const dz = targetPt.z - origin.z;
        const len = Math.max(0.1, Math.hypot(dx, dz));
        dirX = dx / len;
        dirZ = dz / len;
      }
      this.cameraLerpPos = new THREE.Vector3(
        origin.x - dirX * 4.4 - dirZ * 1.1,
        origin.y + 3.1,
        origin.z - dirZ * 4.4 + dirX * 1.1
      );
      this.cameraLerpTarget = targetPt;
    } else if (preset === 'focus' && focusTile) {
      const target = tileToWorld(focusTile.x, focusTile.z, focusTile.elevation, this.arena);
      target.y += 0.6;
      this.cameraLerpTarget = target.clone();
      this.cameraLerpPos = new THREE.Vector3(target.x + 5.5, target.y + 8.5, target.z + 9.2);
    }
  }

  /** Smoothly orbits the tactical camera ±45° around the current look target */
  public rotateCameraStep(direction: -1 | 1) {
    this.cameraTrackFighterId = null;
    this.preActionCamPos = null;
    this.preActionCamTarget = null;
    this.cinematicReturnTimer = 0;
    this.cameraLerpSpeed = 5.6;
    const target = (this.cameraLerpTarget ?? this.controls.target).clone();
    const pos = (this.cameraLerpPos ?? this.camera.position).clone();
    const offset = pos.sub(target);
    const angle = direction * (Math.PI / 4);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const nextX = offset.x * cos - offset.z * sin;
    const nextZ = offset.x * sin + offset.z * cos;
    offset.x = nextX;
    offset.z = nextZ;
    this.cameraLerpTarget = target;
    this.cameraLerpPos = target.clone().add(offset);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;

    const delta = Math.min(this.clock.getDelta(), 0.1);
    const elapsed = this.clock.getElapsedTime();

    // Smooth camera preset damping, Cinematic Action return-to-overview & live moving-fighter follow
    if (this.cinematicReturnTimer > 0) {
      this.cinematicReturnTimer -= delta;
      if (this.cinematicReturnTimer <= 0 && this.preActionCamPos && this.preActionCamTarget) {
        this.cameraLerpSpeed = 3.8;
        this.cameraLerpPos = this.preActionCamPos.clone();
        this.cameraLerpTarget = this.preActionCamTarget.clone();
        this.preActionCamPos = null;
        this.preActionCamTarget = null;
      }
    }

    if (this.cameraLerpPos && this.cameraLerpTarget) {
      const factor = 1 - Math.exp(-this.cameraLerpSpeed * delta);
      this.camera.position.lerp(this.cameraLerpPos, factor);
      this.controls.target.lerp(this.cameraLerpTarget, factor);
      if (
        this.camera.position.distanceTo(this.cameraLerpPos) < 0.08 &&
        this.controls.target.distanceTo(this.cameraLerpTarget) < 0.08
      ) {
        this.cameraLerpPos = null;
        this.cameraLerpTarget = null;
      }
    } else if (this.cameraTrackFighterId) {
      const tracked = this.miniatures.get(this.cameraTrackFighterId);
      if (tracked && tracked.group.visible) {
        _vec3A.set(tracked.group.position.x, tracked.group.position.y + 0.65, tracked.group.position.z);
        _vec3B.subVectors(this.camera.position, this.controls.target);
        const trackFactor = 1 - Math.exp(-5.0 * delta);
        this.controls.target.lerp(_vec3A, trackFactor);
        this.camera.position.copy(this.controls.target).add(_vec3B);
        if (!this.moveQueues.has(this.cameraTrackFighterId) && this.controls.target.distanceTo(_vec3A) < 0.25) {
          this.cameraTrackFighterId = null;
        }
      } else {
        this.cameraTrackFighterId = null;
      }
    }

    // Smooth orbiting kill-cam sweep during slow-mo OOA drama (uses real delta, zero GC)
    if (this.killCamOrbitTimer > 0) {
      this.killCamOrbitTimer = Math.max(0, this.killCamOrbitTimer - delta);
      if (!this.cameraLerpPos) {
        const angle = this.killCamOrbitSpeed * delta;
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        const ox = this.camera.position.x - this.controls.target.x;
        const oz = this.camera.position.z - this.controls.target.z;
        this.camera.position.x = this.controls.target.x + ox * cosA - oz * sinA;
        this.camera.position.z = this.controls.target.z + ox * sinA + oz * cosA;
      }
    }

    this.controls.update();

    // Subtle camera impact shake & micro FOV punch on blasts, crits, and Out-Of-Action hits
    let shakeOffX = 0;
    let shakeOffY = 0;
    if (this.shakeIntensity > 0.004) {
      shakeOffX = (Math.random() - 0.5) * this.shakeIntensity;
      shakeOffY = (Math.random() - 0.5) * this.shakeIntensity * 0.7;
      this.camera.position.x += shakeOffX;
      this.camera.position.y += shakeOffY;
      this.shakeIntensity *= Math.exp(-9.5 * delta);
    } else {
      this.shakeIntensity = 0;
    }

    if (Math.abs(this.fovPunch) > 0.012) {
      this.fovPunch *= Math.exp(-6.8 * delta);
      this.camera.fov = this.baseFov + this.fovPunch;
      this.camera.updateProjectionMatrix();
    } else if (this.camera.fov !== this.baseFov) {
      this.fovPunch = 0;
      this.camera.fov = this.baseFov;
      this.camera.updateProjectionMatrix();
    }

    // Two-stage cinematic time dilation: Stage 1 crisp Hit-Stop -> Stage 2 Slow-Mo ease-out
    let simDelta = delta;
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - delta);
      simDelta = delta * 0.04;
    } else if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - delta);
      const progress = 1 - this.slowMoTimer / Math.max(0.01, this.slowMoDuration);
      const smoothEase = progress * progress * (3 - 2 * progress);
      const timeScale = this.slowMoMinScale + (1 - this.slowMoMinScale) * smoothEase;
      simDelta = delta * timeScale;
    }

    // Update impact rim-flash decay on struck miniatures
    if (this.impactFlashTargets.size > 0) {
      this.impactFlashTargets.forEach((entry, fId) => {
        entry.timer -= delta;
        if (entry.timer <= 0) {
          for (const s of entry.saved) {
            s.mat.emissive.setHex(s.colorHex);
            s.mat.emissiveIntensity = s.intensity;
          }
          this.impactFlashTargets.delete(fId);
        } else {
          const frac = entry.timer / Math.max(0.01, entry.maxTimer);
          for (const s of entry.saved) {
            s.mat.emissiveIntensity = s.intensity + (1.65 - s.intensity) * frac;
          }
        }
      });
    }

    // Dynamic pooled muzzle/impact flash light decay
    if (this.vfxFlashLife > 0) {
      this.vfxFlashLife = Math.max(0, this.vfxFlashLife - delta);
      const t = this.vfxFlashLife / Math.max(0.01, this.vfxFlashMax);
      this.vfxFlashLight.intensity = this.vfxFlashIntensity * t * t;
    } else {
      this.vfxFlashLight.intensity = 0;
    }

    // Dramatic High-Contrast Chiaroscuro Lighting + Volumetric God-Ray Scaling
    // Cuts flat ambient wash so spotlight pools & volumetric beams carve deep shadow contrast
    const camDist = this.camera.position.distanceTo(this.controls.target);
    const zoomFactor = THREE.MathUtils.clamp((camDist - 13) / (34 * this.boardScale), 0, 1);
    const effectiveScale = this.pitchBlackActive
      ? this.lightingScale * 0.32
      : this.ashStormActive
      ? this.lightingScale * 0.62
      : this.lightingScale;

    const zoomHemiBoost = 1 + zoomFactor * 0.42;
    const zoomKeyBoost = 1 + zoomFactor * 0.22;
    const zoomRimBoost = 1 + zoomFactor * 0.28;
    const zoomEnvBoost = 1 + zoomFactor * 0.28;
    const zoomExpBoost = zoomFactor * 0.09;

    const hemiTarget = THREE.MathUtils.lerp(0.22, 0.66, effectiveScale) * zoomHemiBoost;
    const keyTarget = THREE.MathUtils.lerp(1.45, 2.95, effectiveScale) * zoomKeyBoost;
    const rimTarget = THREE.MathUtils.lerp(1.85, 1.38, effectiveScale) * zoomRimBoost;
    const envTarget = THREE.MathUtils.lerp(0.32, 0.76, effectiveScale) * zoomEnvBoost;
    const expTarget = Math.min(
      1.32,
      THREE.MathUtils.lerp(1.06, 1.24, effectiveScale) + zoomExpBoost
    );

    const sumpTarget = THREE.MathUtils.lerp(4.6, 2.2, effectiveScale);
    const forgeTarget = THREE.MathUtils.lerp(1.85, 0.85, effectiveScale);
    const focusTarget = THREE.MathUtils.lerp(3.4, 1.35, effectiveScale);

    const sizeFogScale = 1 / Math.pow(this.boardScale, 0.42);
    const baseFog =
      (this.ashStormActive
        ? 0.0155
        : this.pitchBlackActive
        ? 0.013
        : 0.0092) * sizeFogScale;
    const lightFogMult = THREE.MathUtils.lerp(1.12, 0.56, this.lightingScale);
    const zoomFogMult = 1 - zoomFactor * 0.78;
    const fogDensityTarget = baseFog * lightFogMult * zoomFogMult;

    const lightAlpha = 1 - Math.exp(-6.0 * delta);
    this.hemiLight.intensity += (hemiTarget - this.hemiLight.intensity) * lightAlpha;
    this.keyLight.intensity += (keyTarget - this.keyLight.intensity) * lightAlpha;
    this.rimLight.intensity += (rimTarget - this.rimLight.intensity) * lightAlpha;
    this.scene.environmentIntensity += (envTarget - this.scene.environmentIntensity) * lightAlpha;
    this.renderer.toneMappingExposure += (expTarget - this.renderer.toneMappingExposure) * lightAlpha;

    const sumpFlicker = 1 + Math.sin(elapsed * 2.6) * 0.06;
    this.sumpGlow.intensity += (sumpTarget * sumpFlicker - this.sumpGlow.intensity) * lightAlpha;
    this.forgeGlowWest.intensity += (forgeTarget - this.forgeGlowWest.intensity) * lightAlpha;
    this.forgeGlowEast.intensity += (forgeTarget * 0.88 - this.forgeGlowEast.intensity) * lightAlpha;
    this.tacticalFocusLight.intensity +=
      (focusTarget - this.tacticalFocusLight.intensity) * lightAlpha;

    // Focused overhead spotlight pools & animated Fresnel volumetric god-ray light shafts
    const spotScale = THREE.MathUtils.lerp(1.32, 0.88, effectiveScale);
    for (let i = 0; i < this.spotPools.length; i++) {
      const sp = this.spotPools[i];
      const hum = 1 + Math.sin(elapsed * (1.8 + i * 0.7) + i * 2.1) * 0.035;
      const targetInt = sp.baseIntensity * spotScale * hum;
      sp.light.intensity += (targetInt - sp.light.intensity) * lightAlpha;
    }

    const shaftMoodMult =
      THREE.MathUtils.lerp(1.52, 0.86, effectiveScale) *
      (this.ashStormActive ? 1.25 : this.pitchBlackActive ? 1.32 : 1.0);
    for (let i = 0; i < this.volumetricBeamUniforms.length; i++) {
      const u = this.volumetricBeamUniforms[i];
      u.uTime.value = elapsed;
      const targetOp = u.baseOpacity * shaftMoodMult;
      u.uOpacity.value += (targetOp - u.uOpacity.value) * lightAlpha;
    }

    // Smoothly track selected or camera-tracked fighter with tactical focus light
    const focusMini =
      (this.cameraTrackFighterId ? this.miniatures.get(this.cameraTrackFighterId) : null) ||
      (this.selectedFighterId ? this.miniatures.get(this.selectedFighterId) : null);
    if (focusMini && focusMini.group.visible) {
      _vec3C.set(focusMini.group.position.x, focusMini.group.position.y + 3.6, focusMini.group.position.z);
    } else {
      _vec3C.set(this.controls.target.x, this.controls.target.y + 4.2, this.controls.target.z);
    }
    this.tacticalFocusLight.position.lerp(_vec3C, lightAlpha);

    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.lerp(this.bgColorTarget, lightAlpha);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.lerp(this.fogColorTarget, lightAlpha);
      this.scene.fog.density += (fogDensityTarget - this.scene.fog.density) * lightAlpha;
    }

    // Animate miniatures along smooth curved Catmull-Rom splines with ease-in/out, turn banking,
    // reactive cloth physics, and distance-based LOD (zero per-frame GC allocations)
    const moveAlpha = 1 - Math.exp(-8.0 * delta);
    const speedMult = this.animSpeed === 2 ? 1.78 : 1.0;
    const camX = this.camera.position.x;
    const camY = this.camera.position.y;
    const camZ = this.camera.position.z;
    let pendingSwapCount = 0;
    this.pendingLodSwapIds[0] = null;
    this.pendingLodSwapIds[1] = null;

    this.miniatures.forEach((m, fighterId) => {
      if (!m.group.visible) return;
      const path = this.moveQueues.get(fighterId);
      let isMoving = false;
      let moveSpeed = 0;
      let elevDelta = m.targetPos.y - m.group.position.y;
      let turnBank = 0;

      if (path) {
        const baseSpeed = (path.isSprint ? 5.6 : 4.15) * speedMult;
        const accelEase = THREE.MathUtils.smoothstep(path.distance, 0, Math.min(0.65, path.totalLength * 0.35));
        const decelEase = THREE.MathUtils.smoothstep(
          path.totalLength - path.distance,
          0,
          Math.min(0.75, path.totalLength * 0.35)
        );
        const paceFactor = 0.54 + 0.46 * Math.min(accelEase, decelEase);
        moveSpeed = baseSpeed * paceFactor;
        path.distance = Math.min(path.totalLength, path.distance + moveSpeed * delta);

        // Locate segment along precomputed arc-length table (Zero GC)
        let segIdx = 0;
        const lens = path.cumLengths;
        while (segIdx < lens.length - 2 && lens[segIdx + 1] < path.distance) {
          segIdx++;
        }
        const segStart = lens[segIdx];
        const segEnd = lens[segIdx + 1];
        const segT = segEnd > segStart ? (path.distance - segStart) / (segEnd - segStart) : 1;

        _vec3A.copy(path.points[segIdx]).lerp(path.points[segIdx + 1], segT);
        _vec3Dir.subVectors(_vec3A, m.group.position);
        elevDelta = _vec3Dir.y;

        // Look slightly ahead on the spline for smooth cornering yaw & banking
        const lookIdx = Math.min(path.points.length - 1, segIdx + 2);
        _vec3B.subVectors(path.points[lookIdx], _vec3A);
        const horizAhead = Math.hypot(_vec3B.x, _vec3B.z);
        if (horizAhead > 0.04) {
          const desiredYaw = Math.atan2(_vec3B.x, _vec3B.z);
          let yawErr = desiredYaw - m.group.rotation.y;
          while (yawErr > Math.PI) yawErr -= Math.PI * 2;
          while (yawErr < -Math.PI) yawErr += Math.PI * 2;
          const targetBank = THREE.MathUtils.clamp(-yawErr * 0.18, -0.14, 0.14);
          path.bankAngle += (targetBank - path.bankAngle) * Math.min(1, delta * 9);
          turnBank = path.bankAngle;
          m.targetFacing = desiredYaw;
        }

        m.group.position.copy(_vec3A);
        isMoving = true;

        // Grounded bootstep dust puffs along walking/charging paths (GPU only)
        if (!this.isSoftwareGl) {
          m.stepDustAccum += moveSpeed * delta;
          if (m.stepDustAccum >= (path.isSprint ? 0.65 : 1.0)) {
            m.stepDustAccum = 0;
            this.spawnVolumetricPuff({
              pos: new THREE.Vector3(_vec3A.x, _vec3A.y + 0.12, _vec3A.z),
              kind: 'smoke',
              color: 0x94a3b8,
              baseScale: path.isSprint ? 0.42 : 0.3,
              expandRate: 1.5,
              life: 0.42,
              velocity: new THREE.Vector3(
                (Math.random() - 0.5) * 0.35,
                0.28 + Math.random() * 0.18,
                (Math.random() - 0.5) * 0.35
              ),
              drag: 2.5,
              maxOpacity: path.isSprint ? 0.32 : 0.22,
              fadeInFrac: 0.15,
              additive: false,
            });
          }
        }

        if (path.distance >= path.totalLength - 0.01) {
          m.group.position.copy(path.points[path.points.length - 1]);
          this.moveQueues.delete(fighterId);
        }
      } else {
        const horizDist = Math.hypot(
          m.targetPos.x - m.group.position.x,
          m.targetPos.z - m.group.position.z
        );
        m.group.position.lerp(m.targetPos, moveAlpha);
        isMoving = horizDist > 0.06;
        if (isMoving) {
          moveSpeed = Math.min(5.2, horizDist * 6.0);
        }
      }

      // Walk-stride bob & torso sway while moving across tiles; dramatic tumble arc when knocked off a gantry!
      let strideBobY = 0;
      let strideRollZ = turnBank;
      if (elevDelta < -0.35 && !path) {
        strideBobY = Math.sin(Math.min(1, Math.abs(elevDelta) / ELEVATION_STEP) * Math.PI) * 0.45;
        strideRollZ = Math.sin(elapsed * 26) * 0.35;
      } else if (isMoving) {
        const strideFreq = (path?.isSprint ? 15.5 : 11.5) * (this.animSpeed === 2 ? 1.35 : 1.0);
        const stride = Math.sin(elapsed * strideFreq + m.bobPhase);
        strideBobY = Math.abs(stride) * 0.105;
        strideRollZ += stride * 0.052;
      }

      // Dramatic OOA collapse lifecycle: stay visible during 0.65s fall, then clear from tabletop
      if (m.ooaCollapseTimer > 0) {
        m.ooaCollapseTimer = Math.max(0, m.ooaCollapseTimer - simDelta);
        if (m.ooaCollapseTimer <= 0 && m.lastCondition === 'out_of_action') {
          m.group.visible = false;
          m.combatAction.kind = 'none';
          return;
        }
      }

      // Combat lunge / recoil / flinch transient offsets on bodyPivot (paused during hit-stop)
      let pivotOffsetX = 0;
      let pivotOffsetZ = 0;
      if (m.lungeTimer > 0) {
        m.lungeTimer = Math.max(0, m.lungeTimer - simDelta);
        const arc = Math.sin((m.lungeTimer / 0.28) * Math.PI);
        pivotOffsetZ += arc * 0.42;
      }
      if (m.recoilTimer > 0) {
        m.recoilTimer = Math.max(0, m.recoilTimer - simDelta);
        const kick = Math.sin((m.recoilTimer / 0.22) * Math.PI);
        pivotOffsetZ -= kick * 0.11;
      }
      if (m.flinchTimer > 0) {
        m.flinchTimer = Math.max(0, m.flinchTimer - simDelta);
        const jolt = Math.sin((m.flinchTimer / 0.26) * Math.PI);
        pivotOffsetX += Math.sin(elapsed * 48) * 0.065 * jolt;
        pivotOffsetZ -= jolt * 0.14;
      }
      // Smoothly damp prone / supine unconscious / standing posture transition
      const postureAlpha = 1 - Math.exp(-10.5 * simDelta);
      m.bodyPivot.rotation.x += (m.targetTilt - m.bodyPivot.rotation.x) * postureAlpha;
      m.currentPivotZ += (m.targetPivotZ - m.currentPivotZ) * postureAlpha;
      m.currentRoll += (m.targetRoll - m.currentRoll) * postureAlpha;
      const isStanding = m.lastCondition === 'standing';
      const desiredPivotY = m.targetPivotY + (isStanding ? strideBobY : 0);
      m.bodyPivot.position.x = pivotOffsetX;
      m.bodyPivot.position.y += (desiredPivotY - m.bodyPivot.position.y) * Math.min(1, postureAlpha * 1.4);
      m.bodyPivot.position.z = m.currentPivotZ + pivotOffsetZ;
      m.bodyPivot.rotation.z = m.currentRoll + (isStanding ? strideRollZ : 0);

      // Smooth angular facing + angular velocity for reactive cape/coat sweep
      let diff = m.targetFacing - m.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const yawStep = diff * Math.min(1, simDelta * (isMoving ? 11 : 9));
      const turnRate = simDelta > 0.0001 ? yawStep / simDelta : 0;
      m.group.rotation.y += yawStep;

      // Distance-based LOD evaluation (instant micro-detail culling + hysteresis-guarded geometry tier swaps)
      const camDist = Math.hypot(
        camX - m.group.position.x,
        camY - m.group.position.y,
        camZ - m.group.position.z
      );
      const isHero =
        fighterId === this.selectedFighterId ||
        fighterId === this.cameraTrackFighterId ||
        (this.cinematicReturnTimer > 0 && camDist < 16);
      const visualLod = this.computeVisualLod(camDist, isHero);
      applyMiniatureLodVisuals(m, visualLod);

      const inCombatAction = m.combatAction.kind !== 'none' || m.ooaCollapseTimer > 0;
      if (this.modelDetail === 'auto') {
        const desiredTier = this.computeTargetDetailTier(camDist, isHero, m.detailTier);
        if (desiredTier !== m.detailTier) {
          m.lodHysteresisTimer += delta;
          if (m.lodHysteresisTimer >= 0.45 && pendingSwapCount < 2 && !path && !inCombatAction) {
            this.pendingLodSwapIds[pendingSwapCount] = fighterId;
            this.pendingLodSwapTiers[pendingSwapCount] = desiredTier;
            this.pendingLodSwapVisuals[pendingSwapCount] = visualLod;
            pendingSwapCount++;
          }
        } else {
          m.lodHysteresisTimer = 0;
        }
      }

      // Compute head/spine look offset toward previewed shot target
      let lookYawOffset = 0;
      const isTargetingLook = Boolean(this.lookTarget && this.lookTarget.fighterId === fighterId && !isMoving);
      if (isTargetingLook && this.lookTarget) {
        const dx = this.lookTarget.worldPos.x - m.group.position.x;
        const dz = this.lookTarget.worldPos.z - m.group.position.z;
        if (dx * dx + dz * dz > 0.04) {
          const desiredYaw = Math.atan2(dx, dz);
          let rel = desiredYaw - m.group.rotation.y;
          while (rel > Math.PI) rel -= Math.PI * 2;
          while (rel < -Math.PI) rel += Math.PI * 2;
          lookYawOffset = rel;
        }
      }

      // Far-LOD idle animation throttling (full rate during movement, combat, or close/mid range)
      let skipLimbs = false;
      if (
        m.lodLevel === 2 &&
        !isMoving &&
        isStanding &&
        !inCombatAction &&
        m.recoilTimer <= 0 &&
        m.lungeTimer <= 0 &&
        m.flinchTimer <= 0
      ) {
        m.animFrameCounter = (m.animFrameCounter + 1) % 3;
        skipLimbs = m.animFrameCounter !== 0;
      }

      const fighterData = this.lastSyncedFighterMap.get(fighterId);
      const isAimedStance = Boolean(
        isStanding &&
          !isMoving &&
          m.ooaCollapseTimer <= 0 &&
          ((fighterData && (fighterData.aimed || fighterData.onOverwatch)) || isTargetingLook)
      );

      this.motionInputScratch.moveSpeed = moveSpeed;
      this.motionInputScratch.turnRate = turnRate;
      this.motionInputScratch.clothScale = m.lodLevel === 0 ? 1.0 : m.lodLevel === 1 ? 0.68 : 0.28;
      this.motionInputScratch.skipLimbs = skipLimbs;
      this.motionInputScratch.isAimed = isAimedStance;

      // Articulated walk stride, idle breathing, aim stance, combat choreography & flowing cloth dynamics
      animateMiniatureRig(m, elapsed, simDelta, isMoving, isStanding, lookYawOffset, this.motionInputScratch);

      // Animate 3D Pinned / Seriously Injured / Concussed indicators
      animateConditionVisuals(m, elapsed);

      // Selection ring spin + gentle breathing scale & Aim reticle spin
      if (m.selectRing.visible) {
        m.selectRing.rotation.z = elapsed * 1.6;
        const haloPulse = 1 + Math.sin(elapsed * 3.8) * 0.045;
        m.selectRing.scale.setScalar(haloPulse);
      }
      if (m.aimRing.visible) {
        m.aimRing.rotation.z = -elapsed * 2.4;
      }
      // Flickering Blaze flames
      if (m.fireGroup.visible) {
        m.fireGroup.rotation.y = elapsed * 6.2;
        const flicker = 0.85 + Math.sin(elapsed * 22 + m.bobPhase) * 0.22;
        m.fireGroup.scale.set(1, flicker, 1);
      }
    });

    // Execute up to 2 budgeted distance-LOD geometry tier swaps outside the iteration loop
    for (let i = 0; i < pendingSwapCount; i++) {
      const swapId = this.pendingLodSwapIds[i];
      if (swapId) {
        this.swapFighterMiniatureTier(
          swapId,
          this.pendingLodSwapTiers[i],
          this.pendingLodSwapVisuals[i]
        );
      }
    }

    // Smoothly slide Zone Mortalis Blast Door slabs up/down
    const doorAlpha = 1 - Math.exp(-8 * delta);
    this.terrain.doorMeshes.forEach((rig) => {
      const targetY = rig.targetClosed ? rig.closedY : rig.openY;
      const targetScaleY = rig.targetClosed ? 1 : 0.08;
      rig.slab.position.y += (targetY - rig.slab.position.y) * doorAlpha;
      rig.slab.scale.y += (targetScaleY - rig.slab.scale.y) * doorAlpha;
    });

    // Spin Sabotage Generator containment ring
    if (this.terrain.generatorRig && this.terrain.generatorRig.group.visible) {
      this.terrain.generatorRig.ringMesh.rotation.z = elapsed * 1.8;
      this.terrain.generatorRig.ringMesh.position.y = 1.06 + Math.sin(elapsed * 3.1) * 0.08;
    }

    // Gently swirl & billow volumetric 3D Smoke Clouds
    this.smokeMeshes.forEach((grp) => {
      grp.rotation.y += delta * 0.22;
      for (let c = 0; c < grp.children.length; c++) {
        const child = grp.children[c];
        if (child instanceof THREE.Sprite) {
          const spinRate = child.userData.spinRate as number | undefined;
          if (spinRate) {
            (child.material as THREE.SpriteMaterial).rotation += spinRate * delta;
          }
          const baseY = child.userData.baseY as number | undefined;
          const bobPhase = child.userData.bobPhase as number | undefined;
          if (baseY !== undefined && bobPhase !== undefined) {
            child.position.y = baseY + Math.sin(elapsed * 0.95 + bobPhase) * 0.08;
          }
        }
      }
    });

    // Animate Badzone 3D Toxic Sump Gas Clouds, Ripperjack Swarms, Acid Rain & Rescue Cage
    const driftAlpha = 1 - Math.exp(-4.5 * delta);
    this.toxicGasMeshes.forEach((grp) => {
      const target = grp.userData.targetPos as THREE.Vector3 | undefined;
      if (target) grp.position.lerp(target, driftAlpha);
      grp.rotation.y += delta * 0.35;
      for (let i = 0; i < grp.children.length; i++) {
        const ch = grp.children[i];
        if (ch instanceof THREE.Sprite) {
          const by = ch.userData.baseY as number | undefined;
          const ph = ch.userData.phase as number | undefined;
          if (by !== undefined && ph !== undefined) {
            ch.position.y = by + Math.sin(elapsed * 1.4 + ph) * 0.12;
          }
        }
      }
    });

    this.swarmMeshes.forEach((grp) => {
      const target = grp.userData.targetPos as THREE.Vector3 | undefined;
      if (target) grp.position.lerp(target, driftAlpha);
      for (let i = 0; i < grp.children.length; i++) {
        const bat = grp.children[i];
        const r = (bat.userData.orbitRadius as number) || 0.5;
        const h = (bat.userData.orbitHeight as number) || 1.0;
        const ph = (bat.userData.phase as number) || 0;
        const sp = (bat.userData.speed as number) || 3.5;
        const a = elapsed * sp + ph;
        bat.position.set(Math.cos(a) * r, h + Math.sin(a * 2.1) * 0.16, Math.sin(a) * r);
        bat.rotation.y = -a;
      }
    });

    this.gravitonMeshes.forEach((grp) => {
      for (let i = 0; i < grp.children.length; i++) {
        const ch = grp.children[i];
        const spin = ch.userData.gravSpin as number | undefined;
        if (spin) {
          ch.rotation.z += spin * delta;
        }
        if (ch.userData.gravPulse) {
          const pulse = 1 + Math.sin(elapsed * 3.6) * 0.14;
          ch.scale.set(pulse, pulse, 1);
          ch.position.y = 0.26 + Math.sin(elapsed * 2.8) * 0.08;
        }
      }
    });

    this.boobyTrapMeshes.forEach((grp) => {
      for (let i = 0; i < grp.children.length; i++) {
        const ch = grp.children[i];
        if (ch.userData.trapBlink && ch instanceof THREE.Mesh) {
          const mat = ch.material as THREE.MeshStandardMaterial;
          mat.emissiveIntensity = 1.1 + Math.sin(elapsed * 5.2) * 0.85;
        }
      }
    });

    if (this.rescueCageGroup && this.rescueCageBars.length > 0) {
      const targetScaleY = this.rescueCageFreed ? 0.05 : 1;
      const targetY = this.rescueCageFreed ? 1.62 : 0.86;
      const cageAlpha = 1 - Math.exp(-6 * delta);
      for (let i = 0; i < this.rescueCageBars.length; i++) {
        const bar = this.rescueCageBars[i];
        bar.scale.y += (targetScaleY - bar.scale.y) * cageAlpha;
        bar.position.y += (targetY - bar.position.y) * cageAlpha;
      }
    }

    if (this.acidRainPoints && this.acidRainPoints.visible) {
      const posAttr = this.acidRainPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] -= delta * 14.5;
        arr[i] += delta * 1.6;
        if (arr[i + 1] < 0.2) {
          arr[i + 1] = 13.5 + Math.random() * 2.5;
          arr[i] -= 1.6 * (13.5 / 14.5);
        }
      }
      posAttr.needsUpdate = true;
    }

    // Objective beacon hover & rotate
    this.terrain.objectiveBeacons.forEach((b, idx) => {
      b.rotation.y = elapsed * 1.4 + idx;
      b.position.y = (b.userData.baseY as number) + Math.sin(elapsed * 2.4 + idx) * 0.1;
    });

    // Subtle toxic sump texture drift
    if (this.textures.sumpAlbedo) {
      this.textures.sumpAlbedo.offset.x = (elapsed * 0.03) % 1;
      this.textures.sumpAlbedo.offset.y = (elapsed * 0.02) % 1;
    }

    // Rotate Underhive exhaust ventilation fans
    for (let i = 0; i < this.terrain.spinningFans.length; i++) {
      this.terrain.spinningFans[i].rotation.z -= delta * 2.1;
    }

    // Animate rising steam & toxic vapor plumes
    for (let i = 0; i < this.terrain.steamPuffs.length; i++) {
      const sp = this.terrain.steamPuffs[i];
      const t = (elapsed * sp.speed + sp.phase) % 1;
      sp.mesh.position.set(
        sp.baseX + Math.sin(elapsed * 0.9 + i) * 0.25,
        sp.baseY + t * 3.8,
        sp.baseZ + Math.cos(elapsed * 0.7 + i) * 0.2
      );
      const scale = 0.55 + t * 1.45;
      sp.mesh.scale.setScalar(scale);
    }

    // Gentle upward drift on floating ash motes
    if (this.ashMotes) {
      this.ashMotes.rotation.y = elapsed * 0.025;
      this.ashMotes.position.y = Math.sin(elapsed * 0.4) * 0.35;
    }

    // Flickering industrial hazard work-lights & rotating blocked-LOS markers
    for (let i = 0; i < this.terrain.beaconLights.length; i++) {
      const lamp = this.terrain.beaconLights[i];
      const pulse = 0.65 + 0.35 * Math.sin(elapsed * 4.2 + i * 1.9);
      lamp.scale.setScalar(0.92 + pulse * 0.14);
    }
    for (let i = 0; i < this.previewGroup.children.length; i++) {
      const obj = this.previewGroup.children[i];
      if (obj.userData.spinY) {
        obj.rotation.y = elapsed * 2.8;
      }
      if (obj.userData.pulseScale) {
        const s = 0.94 + Math.sin(elapsed * 4.5) * 0.08;
        obj.scale.setScalar(s);
      }
    }

    // Subtle danger pulse on active Enemy Overwatch killzones
    if (this.overwatchPulseMats.length > 0) {
      const owOpacity = 0.54 + Math.sin(elapsed * 4.2) * 0.18;
      for (let i = 0; i < this.overwatchPulseMats.length; i++) {
        this.overwatchPulseMats[i].opacity = owOpacity;
      }
    }

    // Rising volumetric smoke wisps over persistent casualty battle scars
    for (let i = 0; i < this.scarSmokePuffs.length; i++) {
      const sp = this.scarSmokePuffs[i];
      const t = (elapsed * sp.speed + sp.phase) % 1;
      sp.sprite.position.set(
        sp.baseX + Math.sin(elapsed * 1.3 + i * 2.1) * 0.16,
        sp.baseY + t * 1.55,
        sp.baseZ + Math.cos(elapsed * 1.05 + i * 1.7) * 0.14
      );
      const s = 0.38 + t * 0.92;
      sp.sprite.scale.set(s, s, 1);
      const sm = sp.sprite.material as THREE.SpriteMaterial;
      sm.rotation += sp.spinRate * delta;
      const fadeIn = t < 0.18 ? t / 0.18 : 1;
      sm.opacity = fadeIn * (1 - t) * 0.36;
    }

    // Update all active 3D combat VFX (particles & shockwaves obey slow-mo simDelta; callouts stay snappy)
    for (let i = this.activeVfx.length - 1; i >= 0; i--) {
      const fx = this.activeVfx[i];
      const fxDelta = fx.isCallout ? Math.max(simDelta, delta * 0.85) : simDelta;
      if (fx.delay && fx.delay > 0) {
        fx.delay -= fxDelta;
        if (fx.delay <= 0) {
          fx.obj.visible = true;
        }
        continue;
      }

      fx.life -= fxDelta;
      if (fx.life <= 0) {
        this.vfxGroup.remove(fx.obj);
        this.disposeVfxObject(fx.obj, Boolean(fx.sharedTex));
        this.activeVfx.splice(i, 1);
      } else {
        const t = fx.life / fx.maxLife;
        const ageFrac = 1 - t;
        if (fx.velocity) {
          fx.obj.position.addScaledVector(fx.velocity, fxDelta);
          if (fx.drag) {
            fx.velocity.multiplyScalar(Math.exp(-fx.drag * fxDelta));
          }
          if (fx.gravity) {
            fx.velocity.y -= fx.gravity * fxDelta;
          }
        }
        if (fx.isVolumetric) {
          const base = fx.baseScale ?? 1;
          const s = Math.max(0.04, base * (1 + ageFrac * (fx.expandRate ?? 1.4)));
          fx.obj.scale.set(s, s, 1);
          const sprMat = (fx.obj as THREE.Sprite).material as THREE.SpriteMaterial;
          if (fx.spinRate) {
            sprMat.rotation += fx.spinRate * fxDelta;
          }
          const fi = fx.fadeInFrac ?? 0.14;
          const fadeIn = ageFrac < fi ? ageFrac / fi : 1;
          const fadeOut = Math.pow(t, 1.35);
          sprMat.opacity = (fx.maxOpacity ?? 0.85) * fadeIn * fadeOut;
        } else {
          if (fx.expandRate) {
            const s = 1 + ageFrac * fx.expandRate;
            fx.obj.scale.setScalar(s);
          }
          if (fx.spinSpeed && fx.spinAxis) {
            fx.obj.rotation[fx.spinAxis] += fx.spinSpeed * fxDelta;
          }
          if (fx.isSprite) {
            const sprMat = (fx.obj as THREE.Sprite).material as THREE.SpriteMaterial;
            if (fx.isCallout && fx.baseWidth && fx.baseHeight) {
              // Spring-elastic pop-in overshoot (0.36 -> 1.22 -> 0.96 -> 1.0) over first 18%
              let pop = 1;
              if (ageFrac < 0.08) {
                pop = 0.36 + (ageFrac / 0.08) * 0.86;
              } else if (ageFrac < 0.14) {
                pop = 1.22 - ((ageFrac - 0.08) / 0.06) * 0.26;
              } else if (ageFrac < 0.19) {
                pop = 0.96 + ((ageFrac - 0.14) / 0.05) * 0.04;
              }
              fx.obj.scale.set(fx.baseWidth * pop, fx.baseHeight * pop, 1);
            }
            // Hold crisp opacity then fade cleanly on last 32%
            sprMat.opacity = t < 0.32 ? t / 0.32 : 1;
          } else {
            const meshMat = (fx.obj as THREE.Mesh).material as THREE.MeshBasicMaterial;
            if (meshMat && typeof meshMat.opacity === 'number') {
              meshMat.opacity = Math.min(1, t * 1.15);
            }
          }
        }
      }
    }

    this.renderer.render(this.scene, this.camera);

    // Undo transient shake offset after render so OrbitControls target never drifts
    if (shakeOffX !== 0 || shakeOffY !== 0) {
      this.camera.position.x -= shakeOffX;
      this.camera.position.y -= shakeOffY;
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private disposeVfxObject(obj: THREE.Object3D, sharedTex = false) {
    if (obj instanceof THREE.Sprite) {
      const mat = obj.material as THREE.SpriteMaterial;
      if (!sharedTex) {
        mat.map?.dispose();
      }
      mat.dispose();
    } else if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      const mat = obj.material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat.dispose();
    }
  }

  public dispose() {
    this.disposed = true;
    this.clearLongPressTimer();
    this.activePointers.clear();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('pointercancel', this.onPointerCancel);
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    dom.removeEventListener('webglcontextlost', this.onContextLost);
    dom.removeEventListener('webglcontextrestored', this.onContextRestored);

    this.clearPreviewGroup();
    this.coverOverlay.dispose();
    this.smokeMeshes.forEach((grp) => {
      grp.traverse((o) => {
        if (o instanceof THREE.Sprite) {
          o.material.dispose();
        } else if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
          else o.material.dispose();
        }
      });
    });
    this.smokeMeshes.clear();
    this.smokeInspectProxies.clear();

    this.hazardsGroup.traverse((o) => {
      if (o instanceof THREE.Sprite) {
        o.material.dispose();
      } else if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else o.material.dispose();
      }
    });
    this.hazardsGroup.clear();
    this.toxicGasMeshes.clear();
    this.swarmMeshes.clear();
    this.gravitonMeshes.clear();
    this.boobyTrapMeshes.clear();
    this.rescueCageGroup = null;
    this.rescueCageBars = [];

    if (this.acidRainPoints) {
      this.acidRainPoints.geometry.dispose();
      (this.acidRainPoints.material as THREE.Material).dispose();
      this.scene.remove(this.acidRainPoints);
      this.acidRainPoints = null;
    }

    this.scarsList.forEach((scar) => {
      scar.traverse((o) => {
        if (o instanceof THREE.Sprite) {
          o.material.dispose();
        } else if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
          else o.material.dispose();
        }
      });
    });
    this.scarsList = [];
    this.scarSmokePuffs = [];

    this.miniatures.forEach((handle) => {
      this.fightersGroup.remove(handle.group);
      disposeMiniatureHandle(handle);
    });
    this.miniatures.clear();

    this.activeVfx.forEach((fx) => {
      this.disposeVfxObject(fx.obj, Boolean(fx.sharedTex));
    });
    this.activeVfx = [];

    this.volumetricBeamsGroup.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else o.material.dispose();
      }
    });
    this.volumetricBeamsGroup.clear();
    this.volumetricBeamUniforms = [];
    this.spotPools = [];

    if (this.ashMotes) {
      this.ashMotes.geometry.dispose();
      (this.ashMotes.material as THREE.Material).dispose();
    }

    this.volSmokeTex?.dispose();
    this.volFireTex?.dispose();
    this.volEmberTex?.dispose();
    this.scorchDecalTex?.dispose();
    this.plasmaScarTex?.dispose();
    this.chemPoolTex?.dispose();

    this.controls.dispose();
    this.terrain.dispose();
    this.textures.dispose();
    this.envTexture.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}

export { ELEVATION_STEP };
