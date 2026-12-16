import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  Grid3x3,
  RotateCw,
  Shuffle,
  Sun,
  X,
} from 'lucide-react';
import { createFighter, HOUSES } from '../data/houses';
import { WEAPON_CATALOG } from '../data/weapons';
import {
  DEFAULT_MODULAR_EQUIPMENT,
  FACTION_SCULPT_PROFILES,
  ModularEquipmentFlags,
  UNIVERSAL_HEAD_VARIANTS,
  UniversalHeadVariantId,
} from '../engine/factionSculptProfiles';
import {
  animateMiniatureRig,
  createFighterMiniature,
  disposeMiniatureHandle,
  MiniatureHandle,
  triggerMiniatureCombatAction,
} from '../engine/miniatures';
import { UniversalStudioPoseId } from '../engine/skinnedMiniatures';
import { HouseId, SkirmishFighter } from '../types/game';

interface SculptStudioViewProps {
  onClose: () => void;
}

type StudioViewMode = 'compare' | 'resculpt' | 'current';
type StudioCameraPreset = 'full' | 'shoulders' | 'face' | 'legs';
type StudioLightingPreset = 'studio' | 'underhive' | 'rim';
type StudioLoadoutId = 'pistol_blade' | 'rifle' | 'heavy' | 'melee';
type FighterRole = SkirmishFighter['role'];

const FACTION_ORDER: HouseId[] = [
  'escher',
  'goliath',
  'vansaar',
  'orlock',
  'cawdor',
  'delaque',
  'enforcers',
  'corpsegrinder',
  'nomads',
  'squats',
  'spyrers',
  'genestealer',
  'chaos_helot',
  'venators',
  'outcasts',
];

const ROLE_ORDER: FighterRole[] = [
  'Leader',
  'Champion',
  'Specialist',
  'Ganger',
  'Prospect',
  'Juve',
  'Brute',
];

const LOADOUT_LABELS: { id: StudioLoadoutId; label: string }[] = [
  { id: 'pistol_blade', label: 'Pistol + Blade' },
  { id: 'rifle', label: 'Rifle' },
  { id: 'heavy', label: 'Heavy' },
  { id: 'melee', label: 'Melee' },
];

interface FactionLoadoutSpec {
  pistol_blade: [string, string];
  rifle: [string, string];
  heavy: [string, string];
  melee: [string, string];
  armorId: string;
  shieldOnMelee?: boolean;
}

const FACTION_LOADOUTS: Record<HouseId, FactionLoadoutSpec> = {
  escher: {
    pistol_blade: ['plasma_pistol', 'stiletto_knife'],
    rifle: ['lasgun', 'stiletto_knife'],
    heavy: ['heavy_stubber', 'stiletto_knife'],
    melee: ['power_sword', 'stiletto_knife'],
    armorId: 'mesh',
  },
  goliath: {
    pistol_blade: ['stub_gun', 'fighting_knife'],
    rifle: ['combat_shotgun', 'fighting_knife'],
    heavy: ['rivet_cannon', 'fighting_knife'],
    melee: ['renderizer', 'fighting_knife'],
    armorId: 'furnace',
  },
  vansaar: {
    pistol_blade: ['plasma_pistol', 'power_sword'],
    rifle: ['plasma_gun', 'fighting_knife'],
    heavy: ['rad_cannon', 'fighting_knife'],
    melee: ['power_sword', 'plasma_pistol'],
    armorId: 'bodiglove',
  },
  orlock: {
    pistol_blade: ['autopistol', 'chainsword'],
    rifle: ['combat_shotgun', 'fighting_knife'],
    heavy: ['heavy_bolter', 'fighting_knife'],
    melee: ['chainsword', 'stub_gun'],
    armorId: 'mesh',
  },
  cawdor: {
    pistol_blade: ['hand_flamer', 'fighting_knife'],
    rifle: ['blunderpole', 'fighting_knife'],
    heavy: ['heavy_stubber', 'fighting_knife'],
    melee: ['chainglaive', 'fighting_knife'],
    armorId: 'flak',
  },
  delaque: {
    pistol_blade: ['web_pistol', 'stiletto_knife'],
    rifle: ['long_rifle', 'stiletto_knife'],
    heavy: ['heavy_stubber', 'stiletto_knife'],
    melee: ['stiletto_knife', 'web_pistol'],
    armorId: 'mesh',
  },
  enforcers: {
    pistol_blade: ['bolt_pistol', 'shock_stave'],
    rifle: ['enforcer_boltgun', 'shock_stave'],
    heavy: ['heavy_bolter', 'bolt_pistol'],
    melee: ['shock_stave', 'bolt_pistol'],
    armorId: 'carapace',
    shieldOnMelee: true,
  },
  corpsegrinder: {
    pistol_blade: ['autopistol', 'boning_sword'],
    rifle: ['autogun', 'boning_sword'],
    heavy: ['heavy_stubber', 'boning_sword'],
    melee: ['boning_sword', 'fighting_knife'],
    armorId: 'furnace',
  },
  nomads: {
    pistol_blade: ['laspistol', 'fighting_knife'],
    rifle: ['blast_carbine', 'fighting_knife'],
    heavy: ['heavy_stubber', 'fighting_knife'],
    melee: ['chainglaive', 'laspistol'],
    armorId: 'ash_cloak',
  },
  squats: {
    pistol_blade: ['bolt_pistol', 'power_pick'],
    rifle: ['ironhead_boltgun', 'power_pick'],
    heavy: ['mining_laser', 'bolt_pistol'],
    melee: ['power_pick', 'bolt_pistol'],
    armorId: 'squat_carapace',
  },
  spyrers: {
    pistol_blade: ['plasma_pistol', 'power_sword'],
    rifle: ['plasma_gun', 'power_sword'],
    heavy: ['rad_cannon', 'power_sword'],
    melee: ['power_sword', 'plasma_pistol'],
    armorId: 'jakara_rig',
    shieldOnMelee: true,
  },
  genestealer: {
    pistol_blade: ['autopistol', 'fighting_knife'],
    rifle: ['autogun', 'fighting_knife'],
    heavy: ['seismic_cannon', 'fighting_knife'],
    melee: ['power_pick', 'autopistol'],
    armorId: 'hazard_suit',
  },
  chaos_helot: {
    pistol_blade: ['autopistol', 'chainsword'],
    rifle: ['autogun', 'fighting_knife'],
    heavy: ['heavy_stubber', 'fighting_knife'],
    melee: ['chainsword', 'autopistol'],
    armorId: 'cult_robes',
  },
  venators: {
    pistol_blade: ['bolt_pistol', 'power_sword'],
    rifle: ['boltgun', 'fighting_knife'],
    heavy: ['heavy_bolter', 'bolt_pistol'],
    melee: ['power_sword', 'bolt_pistol'],
    armorId: 'bounty_coat',
  },
  outcasts: {
    pistol_blade: ['stub_gun', 'fighting_knife'],
    rifle: ['autogun', 'fighting_knife'],
    heavy: ['heavy_stubber', 'fighting_knife'],
    melee: ['chainsword', 'stub_gun'],
    armorId: 'flak',
  },
};

interface MeshMetrics {
  drawCalls: number;
  triangles: number;
  bones: number;
}

function measureHierarchyMetrics(root: THREE.Object3D, boneCount: number): MeshMetrics {
  let drawCalls = 0;
  let triangles = 0;
  root.traverse((obj) => {
    if (!obj.visible) return;
    if (obj instanceof THREE.Mesh && obj.geometry) {
      drawCalls += 1;
      const geo = obj.geometry;
      if (geo.index) {
        triangles += Math.floor(geo.index.count / 3);
      } else if (geo.attributes.position) {
        triangles += Math.floor(geo.attributes.position.count / 3);
      }
    }
  });
  return { drawCalls, triangles, bones: boneCount };
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.34)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStudioFixture(
  houseId: HouseId,
  role: FighterRole,
  loadout: StudioLoadoutId
): SkirmishFighter {
  const spec = FACTION_LOADOUTS[houseId];
  const [w1Id, w2Id] = spec[loadout];
  const w1 = WEAPON_CATALOG[w1Id] || WEAPON_CATALOG.lasgun;
  const w2 = WEAPON_CATALOG[w2Id] || WEAPON_CATALOG.fighting_knife;
  const house = HOUSES[houseId];
  const displayName = `${house.shortName} ${role}`;
  const baseFighter = createFighter(houseId, role, [w1.id, w2.id], displayName, spec.armorId);
  const useShield = loadout === 'melee' && Boolean(spec.shieldOnMelee);

  const fighter: SkirmishFighter = {
    id: `studio_${houseId}_${role}_${loadout}`,
    sourceFighterId: baseFighter.id,
    name: displayName,
    role,
    houseId,
    team: 'player',
    x: 0,
    z: 0,
    elevation: 0,
    facing: 0,
    stats: { ...baseFighter.stats },
    currentWounds: baseFighter.stats.w,
    fleshWounds: 0,
    weapons: [w1, w2],
    armorId: spec.armorId,
    selectedWeaponId: w1.id,
    selectedMeleeWeaponId: w2.category === 'Melee' ? w2.id : w1.category === 'Melee' ? w1.id : undefined,
    outOfAmmoIds: [],
    condition: 'standing',
    wargear: useShield ? ['assault_shield'] : [],
    bionics: role === 'Leader' || role === 'Champion' ? ['bionic_eye'] : [],
    skills: [],
    actionsRemaining: 2,
    activated: false,
    aimed: false,
    killsThisBattle: 0,
    xpEarnedThisBattle: 0,
    xp: 0,
    advances: role === 'Leader' ? 3 : role === 'Champion' ? 2 : 0,
    careerKills: role === 'Leader' ? 4 : 1,
    lastingInjuries: [],
    bruteVariantId:
      role === 'Brute'
        ? houseId === 'goliath'
          ? 'zerker'
          : 'servitor_ogryn'
        : undefined,
  };

  return fighter;
}

export function SculptStudioView({ onClose }: SculptStudioViewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [houseId, setHouseId] = useState<HouseId>('escher');
  const [role, setRole] = useState<FighterRole>('Leader');
  const [loadout, setLoadout] = useState<StudioLoadoutId>('pistol_blade');
  const [viewMode, setViewMode] = useState<StudioViewMode>('compare');
  const [pose, setPose] = useState<UniversalStudioPoseId>('idle');
  const [cameraPreset, setCameraPreset] = useState<StudioCameraPreset>('full');
  const [lighting, setLighting] = useState<StudioLightingPreset>('studio');
  const [spinEnabled, setSpinEnabled] = useState<boolean>(true);
  const [wireframe, setWireframe] = useState<boolean>(false);
  const [showBones, setShowBones] = useState<boolean>(false);
  const [headVariant, setHeadVariant] = useState<UniversalHeadVariantId>(
    FACTION_SCULPT_PROFILES.escher.headPool[0]
  );
  const [equipment, setEquipment] = useState<ModularEquipmentFlags>(() => ({
    ...DEFAULT_MODULAR_EQUIPMENT,
  }));
  const [variantSeed, setVariantSeed] = useState<number>(0);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [metrics, setMetrics] = useState<{
    current: MeshMetrics;
    resculpt: MeshMetrics;
  } | null>(null);
  const [contextLost, setContextLost] = useState<boolean>(false);

  const makeSubjectKey = (h: HouseId, r: FighterRole, l: StudioLoadoutId) => `${h}|${r}|${l}`;
  const makeDetailKey = (hv: UniversalHeadVariantId, eq: ModularEquipmentFlags, vSeed: number) =>
    `${hv}|${eq.backPack ? 1 : 0}|${eq.cloakOrMantle ? 1 : 0}|${eq.beltGear ? 1 : 0}|${eq.heavyCarapace ? 1 : 0}|${vSeed}`;

  const stateRef = useRef({
    houseId,
    role,
    loadout,
    viewMode,
    pose,
    lighting,
    spinEnabled,
    wireframe,
    showBones,
    headVariant,
    equipment,
    variantSeed,
    subjectKey: makeSubjectKey('escher', 'Leader', 'pistol_blade'),
    detailKey: makeDetailKey(FACTION_SCULPT_PROFILES.escher.headPool[0], DEFAULT_MODULAR_EQUIPMENT, 0),
    cameraTargetGoal: null as THREE.Vector3 | null,
    cameraPosGoal: null as THREE.Vector3 | null,
  });

  useEffect(() => {
    stateRef.current.viewMode = viewMode;
  }, [viewMode]);

  useEffect(() => {
    stateRef.current.pose = pose;
  }, [pose]);

  useEffect(() => {
    stateRef.current.lighting = lighting;
  }, [lighting]);

  useEffect(() => {
    stateRef.current.spinEnabled = spinEnabled;
  }, [spinEnabled]);

  useEffect(() => {
    stateRef.current.wireframe = wireframe;
  }, [wireframe]);

  useEffect(() => {
    stateRef.current.showBones = showBones;
  }, [showBones]);

  useEffect(() => {
    stateRef.current.houseId = houseId;
    stateRef.current.role = role;
    stateRef.current.loadout = loadout;
    stateRef.current.subjectKey = makeSubjectKey(houseId, role, loadout);
  }, [houseId, role, loadout]);

  useEffect(() => {
    stateRef.current.headVariant = headVariant;
    stateRef.current.equipment = equipment;
    stateRef.current.variantSeed = variantSeed;
    stateRef.current.detailKey = makeDetailKey(headVariant, equipment, variantSeed);
  }, [headVariant, equipment, variantSeed]);

  const handleSelectHouse = (nextHouse: HouseId) => {
    setHouseId(nextHouse);
    const prof = FACTION_SCULPT_PROFILES[nextHouse];
    setHeadVariant(prof.headPool[0]);
  };

  const stepHouse = (dir: -1 | 1) => {
    const idx = FACTION_ORDER.indexOf(houseId);
    const next = FACTION_ORDER[(idx + dir + FACTION_ORDER.length) % FACTION_ORDER.length];
    handleSelectHouse(next);
  };

  const stepHeadVariant = (dir: -1 | 1) => {
    const idx = UNIVERSAL_HEAD_VARIANTS.findIndex((h) => h.id === headVariant);
    const next =
      UNIVERSAL_HEAD_VARIANTS[
        (idx + dir + UNIVERSAL_HEAD_VARIANTS.length) % UNIVERSAL_HEAD_VARIANTS.length
      ];
    setHeadVariant(next.id);
  };

  const toggleEquipment = (key: keyof ModularEquipmentFlags) => {
    setEquipment((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const requestCameraPreset = (preset: StudioCameraPreset, nextView: StudioViewMode = viewMode) => {
    setCameraPreset(preset);
    const prof = FACTION_SCULPT_PROFILES[houseId];
    const hScale = role === 'Brute' ? Math.max(1.22, prof.proportions.heightScale * 1.16) : prof.proportions.heightScale;
    const wide = nextView === 'compare';
    const baseDist = (wide ? 3.2 : 2.4) * Math.max(0.92, Math.min(1.24, hScale));
    if (preset === 'full') {
      stateRef.current.cameraTargetGoal = new THREE.Vector3(0, 0.92 * hScale, 0);
      stateRef.current.cameraPosGoal = new THREE.Vector3(0, 1.24 * hScale, baseDist);
    } else if (preset === 'shoulders') {
      stateRef.current.cameraTargetGoal = new THREE.Vector3(0, 1.22 * hScale, 0);
      stateRef.current.cameraPosGoal = new THREE.Vector3(
        wide ? 0 : 0.28,
        1.30 * hScale,
        wide ? 1.85 : 1.22
      );
    } else if (preset === 'face') {
      stateRef.current.cameraTargetGoal = new THREE.Vector3(0, 1.52 * hScale, 0.04);
      stateRef.current.cameraPosGoal = new THREE.Vector3(
        wide ? 0 : 0.22,
        1.56 * hScale,
        wide ? 1.48 : 0.94
      );
    } else {
      stateRef.current.cameraTargetGoal = new THREE.Vector3(0, 0.48 * hScale, 0);
      stateRef.current.cameraPosGoal = new THREE.Vector3(
        wide ? 0 : -0.35,
        0.62 * hScale,
        wide ? 1.92 : 1.32
      );
    }
  };

  const handleSelectViewMode = (mode: StudioViewMode) => {
    setViewMode(mode);
    requestCameraPreset(cameraPreset, mode);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'h' || e.key === 'H') setDockCollapsed((v) => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    mount.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0d1117);
    scene.fog = new THREE.FogExp2(0x0d1117, 0.068);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      36,
      Math.max(1, mount.clientWidth) / Math.max(1, mount.clientHeight),
      0.08,
      40
    );
    camera.position.set(0, 1.24, 3.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.92, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.52;
    controls.maxDistance = 6.8;
    controls.maxPolarAngle = Math.PI * 0.54;
    controls.minPolarAngle = 0.12;
    controls.update();

    controls.addEventListener('start', () => {
      stateRef.current.cameraPosGoal = null;
      stateRef.current.cameraTargetGoal = null;
    });

    // --- 3-POINT STUDIO LIGHTING RIG ---
    const hemiLight = new THREE.HemisphereLight(0xcbd5e1, 0x1e2530, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.35);
    keyLight.position.set(2.8, 4.2, 3.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 12;
    keyLight.shadow.camera.left = -2.4;
    keyLight.shadow.camera.right = 2.4;
    keyLight.shadow.camera.top = 2.6;
    keyLight.shadow.camera.bottom = -1.2;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.018;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.95);
    fillLight.position.set(-3.2, 2.0, 2.2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xf59e0b, 1.45);
    rimLight.position.set(0.2, 2.8, -3.4);
    scene.add(rimLight);

    // --- MUSEUM STAGE FLOOR & DUAL DISPLAY PLINTHS ---
    const stageFloorMat = new THREE.MeshStandardMaterial({
      color: 0x11161e,
      roughness: 0.88,
      metalness: 0.12,
    });
    const stageFloor = new THREE.Mesh(new THREE.CircleGeometry(9, 48), stageFloorMat);
    stageFloor.rotation.x = -Math.PI / 2;
    stageFloor.position.y = -0.14;
    stageFloor.receiveShadow = true;
    scene.add(stageFloor);

    const contactTex = createContactShadowTexture();
    const buildPlinth = (accentColor: number): THREE.Group => {
      const g = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0x161d27,
        roughness: 0.55,
        metalness: 0.35,
      });
      const ringMat = new THREE.MeshStandardMaterial({
        color: accentColor,
        roughness: 0.32,
        metalness: 0.82,
      });
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.62, 0.14, 36), bodyMat);
      ped.position.y = -0.07;
      ped.receiveShadow = true;
      ped.castShadow = true;
      const trim = new THREE.Mesh(new THREE.TorusGeometry(0.565, 0.009, 8, 42), ringMat);
      trim.rotation.x = Math.PI / 2;
      trim.position.y = -0.002;
      const shadowPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(1.62, 1.62),
        new THREE.MeshBasicMaterial({
          map: contactTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.6,
        })
      );
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.position.y = -0.136;
      g.add(ped, trim, shadowPlane);
      return g;
    };

    const leftStage = new THREE.Group();
    leftStage.position.set(-0.72, 0, 0);
    leftStage.add(buildPlinth(0x475569));
    scene.add(leftStage);

    const rightStage = new THREE.Group();
    rightStage.position.set(0.72, 0, 0);
    rightStage.add(buildPlinth(0xe89b2d));
    scene.add(rightStage);

    const baselineTurn = new THREE.Group();
    leftStage.add(baselineTurn);

    const resculptTurn = new THREE.Group();
    rightStage.add(resculptTurn);

    let baselineHandle: MiniatureHandle | null = null;
    let resculptHandle: MiniatureHandle | null = null;
    let skeletonHelper: THREE.SkeletonHelper | null = null;
    let cachedBaselineMetrics: MeshMetrics = { drawCalls: 0, triangles: 0, bones: 14 };

    const applyWireframe = (rootObj: THREE.Object3D, enabled: boolean) => {
      rootObj.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m && 'wireframe' in m) {
              (m as THREE.MeshStandardMaterial).wireframe = enabled;
            }
          }
        }
      });
    };

    const stripBattleOverlay = (handle: MiniatureHandle) => {
      handle.statusRing.visible = false;
      handle.selectRing.visible = false;
      handle.aimRing.visible = false;
      handle.statusPlate.visible = false;
      handle.hitProxy.visible = false;
      handle.woundPips.forEach((p) => {
        p.visible = false;
      });
    };

    const buildLegacyPlinth = (fixture: SkirmishFighter, wire: boolean) => {
      if (baselineHandle) {
        baselineTurn.remove(baselineHandle.group);
        disposeMiniatureHandle(baselineHandle);
        baselineHandle = null;
      }
      const handle = createFighterMiniature(
        fixture,
        undefined,
        'high',
        'promethium_refinery',
        { forceLegacy: true }
      );
      stripBattleOverlay(handle);
      if (wire) applyWireframe(handle.group, true);
      baselineTurn.add(handle.group);
      baselineHandle = handle;
      cachedBaselineMetrics = measureHierarchyMetrics(handle.group, 14);
    };

    const buildResculptPlinth = (
      fixture: SkirmishFighter,
      hv: UniversalHeadVariantId,
      eq: ModularEquipmentFlags,
      vSeed: number,
      wire: boolean,
      showSkeleton: boolean,
      vm: StudioViewMode
    ) => {
      if (resculptHandle) {
        resculptTurn.remove(resculptHandle.group);
        disposeMiniatureHandle(resculptHandle);
        resculptHandle = null;
      }
      if (skeletonHelper) {
        scene.remove(skeletonHelper);
        skeletonHelper.dispose();
        skeletonHelper = null;
      }

      // Build the EXACT live 23-bone SkinnedMesh miniature with conformal armor, leg-clearing cloth,
      // tactical rubble step, individual variance, and 2-handed foregrip IK!
      const handle = createFighterMiniature(
        fixture,
        undefined,
        'high',
        'promethium_refinery',
        { headVariant: hv, equipment: eq, variantSeed: vSeed }
      );
      stripBattleOverlay(handle);
      if (wire) applyWireframe(handle.group, true);
      resculptTurn.add(handle.group);
      resculptHandle = handle;

      const helper = new THREE.SkeletonHelper(handle.bodyPivot);
      helper.visible = showSkeleton && vm !== 'current';
      scene.add(helper);
      skeletonHelper = helper;

      const boneCount = handle.skeleton ? handle.skeleton.bones.length : 23;
      const resculptMetrics = measureHierarchyMetrics(handle.group, boneCount);
      setMetrics({
        current: cachedBaselineMetrics,
        resculpt: resculptMetrics,
      });
    };

    // Initial build for default Escher Gang Queen (Pistol + Blade)
    const initFighter = makeStudioFixture(
      stateRef.current.houseId,
      stateRef.current.role,
      stateRef.current.loadout
    );
    buildLegacyPlinth(initFighter, false);
    buildResculptPlinth(
      initFighter,
      stateRef.current.headVariant,
      stateRef.current.equipment,
      stateRef.current.variantSeed,
      false,
      stateRef.current.showBones,
      stateRef.current.viewMode
    );

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const setHandleBindPose = (handle: MiniatureHandle, delta: number) => {
      const k = 1 - Math.exp(-9.5 * Math.min(delta, 0.05));
      const zero = (g: THREE.Object3D) => {
        g.rotation.x += (0 - g.rotation.x) * k;
        g.rotation.y += (0 - g.rotation.y) * k;
        g.rotation.z += (0 - g.rotation.z) * k;
      };
      if (handle.skeleton) {
        for (const bone of handle.skeleton.bones) {
          zero(bone);
        }
        if (handle.poseRig?.baseJoints) {
          handle.poseRig.hipsGroup.position.y +=
            (handle.poseRig.baseJoints.hipsY - handle.poseRig.hipsGroup.position.y) * k;
        }
        return;
      }
      const rig = handle.poseRig;
      if (!rig) return;
      zero(rig.hipsGroup);
      zero(rig.spineGroup);
      zero(rig.headPivot);
      zero(rig.leftHipPivot);
      zero(rig.leftKneePivot);
      zero(rig.leftAnklePivot);
      zero(rig.rightHipPivot);
      zero(rig.rightKneePivot);
      zero(rig.rightAnklePivot);
      zero(rig.leftShoulderPivot);
      zero(rig.leftElbowPivot);
      zero(rig.leftWristPivot);
      zero(rig.rightShoulderPivot);
      zero(rig.rightElbowPivot);
      zero(rig.rightWristPivot);
      if (rig.baseJoints) {
        rig.hipsGroup.position.y += (rig.baseJoints.hipsY - rig.hipsGroup.position.y) * k;
      }
    };

    const onResize = () => {
      if (!mount) return;
      const w = Math.max(1, mount.clientWidth);
      const h = Math.max(1, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let lastWire = false;
    let lastLighting: StudioLightingPreset = 'studio';
    let lastSubjectKey = stateRef.current.subjectKey;
    let lastDetailKey = stateRef.current.detailKey;
    let lastActionTrigger = -10;
    let lastPose: UniversalStudioPoseId = stateRef.current.pose;
    let spinAngle = 0.25;

    const updateLighting = (preset: StudioLightingPreset) => {
      if (preset === 'studio') {
        scene.background = new THREE.Color(0x0d1117);
        (scene.fog as THREE.FogExp2).color.setHex(0x0d1117);
        hemiLight.color.setHex(0xcbd5e1);
        hemiLight.groundColor.setHex(0x1e2530);
        hemiLight.intensity = 0.85;
        keyLight.color.setHex(0xfff1dc);
        keyLight.intensity = 2.35;
        fillLight.color.setHex(0x93c5fd);
        fillLight.intensity = 0.95;
        rimLight.color.setHex(0xf59e0b);
        rimLight.intensity = 1.45;
      } else if (preset === 'underhive') {
        scene.background = new THREE.Color(0x120d0a);
        (scene.fog as THREE.FogExp2).color.setHex(0x120d0a);
        hemiLight.color.setHex(0x645044);
        hemiLight.groundColor.setHex(0x1c120b);
        hemiLight.intensity = 0.72;
        keyLight.color.setHex(0xffa74f);
        keyLight.intensity = 2.55;
        fillLight.color.setHex(0x2dd4bf);
        fillLight.intensity = 0.75;
        rimLight.color.setHex(0xf97316);
        rimLight.intensity = 1.85;
      } else {
        scene.background = new THREE.Color(0x070a0f);
        (scene.fog as THREE.FogExp2).color.setHex(0x070a0f);
        hemiLight.color.setHex(0x334155);
        hemiLight.groundColor.setHex(0x090d14);
        hemiLight.intensity = 0.45;
        keyLight.color.setHex(0xe2e8f0);
        keyLight.intensity = 1.35;
        fillLight.color.setHex(0x38bdf8);
        fillLight.intensity = 1.25;
        rimLight.color.setHex(0xf59e0b);
        rimLight.intensity = 3.2;
      }
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();
      const st = stateRef.current;

      // Rebuild both plinths when faction / role / weapon loadout changes
      if (st.subjectKey !== lastSubjectKey) {
        lastSubjectKey = st.subjectKey;
        lastDetailKey = st.detailKey;
        const fighter = makeStudioFixture(st.houseId, st.role, st.loadout);
        buildLegacyPlinth(fighter, lastWire);
        buildResculptPlinth(
          fighter,
          st.headVariant,
          st.equipment,
          st.variantSeed,
          lastWire,
          st.showBones,
          st.viewMode
        );
      } else if (st.detailKey !== lastDetailKey) {
        // Rebuild only the SkinnedMesh plinth when head variant, variant seed, or modular gear toggles
        lastDetailKey = st.detailKey;
        const fighter = makeStudioFixture(st.houseId, st.role, st.loadout);
        buildResculptPlinth(
          fighter,
          st.headVariant,
          st.equipment,
          st.variantSeed,
          lastWire,
          st.showBones,
          st.viewMode
        );
      }

      if (st.wireframe !== lastWire) {
        lastWire = st.wireframe;
        if (baselineHandle) applyWireframe(baselineHandle.group, lastWire);
        if (resculptHandle) applyWireframe(resculptHandle.group, lastWire);
      }
      if (st.lighting !== lastLighting) {
        lastLighting = st.lighting;
        updateLighting(lastLighting);
      }
      if (skeletonHelper) {
        skeletonHelper.visible = st.showBones && st.viewMode !== 'current';
      }

      const targetLeftX = st.viewMode === 'compare' ? -0.72 : st.viewMode === 'current' ? 0 : -2.8;
      const targetRightX = st.viewMode === 'compare' ? 0.72 : st.viewMode === 'resculpt' ? 0 : 2.8;
      leftStage.visible = st.viewMode !== 'resculpt';
      rightStage.visible = st.viewMode !== 'current';
      leftStage.position.x = THREE.MathUtils.damp(leftStage.position.x, targetLeftX, 8, delta);
      rightStage.position.x = THREE.MathUtils.damp(rightStage.position.x, targetRightX, 8, delta);

      if (st.spinEnabled) {
        spinAngle += delta * 0.42;
      }
      baselineTurn.rotation.y = spinAngle;
      resculptTurn.rotation.y = spinAngle;

      if (st.pose !== lastPose) {
        lastPose = st.pose;
        lastActionTrigger = -10;
      }

      if (st.pose === 'slash' && elapsed - lastActionTrigger > 0.94) {
        lastActionTrigger = elapsed;
        if (baselineHandle) triggerMiniatureCombatAction(baselineHandle, 'melee_slash', { duration: 0.74 });
        if (resculptHandle) triggerMiniatureCombatAction(resculptHandle, 'melee_slash', { duration: 0.74 });
      } else if (st.pose === 'heavy' && elapsed - lastActionTrigger > 1.12) {
        lastActionTrigger = elapsed;
        if (baselineHandle) {
          triggerMiniatureCombatAction(baselineHandle, 'melee_heavy', { duration: 0.92, intensity: 1.08 });
        }
        if (resculptHandle) {
          triggerMiniatureCombatAction(resculptHandle, 'melee_heavy', { duration: 0.92, intensity: 1.08 });
        }
      } else if (st.pose === 'shoot' && elapsed - lastActionTrigger > 1.05) {
        lastActionTrigger = elapsed;
        const shootAction =
          st.loadout === 'heavy'
            ? 'shoot_heavy'
            : st.loadout === 'pistol_blade'
              ? 'shoot_pistol'
              : 'shoot_rifle';
        const shootOpts = {
          duration: 0.78,
          burstCount: 3,
          intensity: 1.0,
          dualWield: st.loadout === 'pistol_blade',
        };
        if (baselineHandle) triggerMiniatureCombatAction(baselineHandle, shootAction, shootOpts);
        if (resculptHandle) triggerMiniatureCombatAction(resculptHandle, shootAction, shootOpts);
      }

      const studioTurnRate = st.spinEnabled ? 0.42 : 0;
      const driveStudioHandle = (h: MiniatureHandle | null) => {
        if (!h) return;
        if (st.pose === 'bind') {
          setHandleBindPose(h, delta);
        } else {
          animateMiniatureRig(
            h,
            elapsed,
            delta,
            st.pose === 'stride',
            true,
            0,
            {
              isAimed: st.pose === 'aim' || st.pose === 'shoot',
              moveSpeed: st.pose === 'stride' ? 2.9 : 0,
              turnRate: studioTurnRate,
              clothScale: 1.18,
            }
          );
        }
      };

      driveStudioHandle(baselineHandle);
      driveStudioHandle(resculptHandle);

      if (st.cameraPosGoal && st.cameraTargetGoal) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, st.cameraPosGoal.x, 7, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, st.cameraPosGoal.y, 7, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, st.cameraPosGoal.z, 7, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, st.cameraTargetGoal.x, 7, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, st.cameraTargetGoal.y, 7, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, st.cameraTargetGoal.z, 7, delta);
        if (
          camera.position.distanceTo(st.cameraPosGoal) < 0.015 &&
          controls.target.distanceTo(st.cameraTargetGoal) < 0.015
        ) {
          st.cameraPosGoal = null;
          st.cameraTargetGoal = null;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      if (baselineHandle) disposeMiniatureHandle(baselineHandle);
      if (resculptHandle) disposeMiniatureHandle(resculptHandle);
      if (skeletonHelper) {
        scene.remove(skeletonHelper);
        skeletonHelper.dispose();
      }
      stageFloor.geometry.dispose();
      stageFloorMat.dispose();
      contactTex.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  const drawCallDeltaPct =
    metrics && metrics.current.drawCalls > 0
      ? Math.round(
          ((metrics.resculpt.drawCalls - metrics.current.drawCalls) / metrics.current.drawCalls) *
            100
        )
      : 0;

  const activeHouse = HOUSES[houseId];
  const activeProfile = FACTION_SCULPT_PROFILES[houseId];
  const activeHeadMeta =
    UNIVERSAL_HEAD_VARIANTS.find((h) => h.id === headVariant) || UNIVERSAL_HEAD_VARIANTS[0];

  return (
    <div className="fixed inset-0 z-[60] bg-[#0d1117] overflow-hidden select-none">
      {/* Isolated Full-Viewport WebGL Canvas */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {contextLost && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#0d1117]/95 text-center p-6">
          <div className="space-y-2 max-w-sm">
            <div className="font-display text-lg font-bold text-white">3D Viewport Paused</div>
            <p className="text-xs text-[#94a3b8]">
              WebGL context was interrupted. Close and reopen Sculpt Lab to restore the 3D showcase.
            </p>
          </div>
        </div>
      )}

      {/* Minimal Top Overlay Bar */}
      <header className="relative z-10 pointer-events-none flex flex-wrap items-start justify-between gap-4 px-4 sm:px-6 pt-4 pt-safe">
        <div className="pointer-events-auto flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            aria-label="Exit Sculpt Lab"
            className="min-h-[38px] px-3 rounded-lg bg-[#12171d]/95 hover:bg-[#1c242e] border border-[#25303f] text-xs font-semibold text-white flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <X className="w-4 h-4 text-[#e89b2d]" />
            <span>Back</span>
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-sm sm:text-base font-bold text-white tracking-tight whitespace-nowrap">
              Sculpt Lab · {activeHouse.name} {role}
            </h1>
            <p className="text-[11px] text-[#8c9baa] hidden sm:block">
              15-faction continuous SkinnedMesh browser · Drag to orbit, scroll to zoom
            </p>
          </div>
        </div>

        {/* Live Tabular Draw-Call & Triangle Readout */}
        {metrics && (
          <div className="pointer-events-auto text-right font-mono-tabular text-[11px] text-[#cbd5e1] bg-[#12171d]/92 border border-[#25303f] rounded-lg px-3 py-2 space-y-0.5">
            <div className="flex items-center justify-end gap-2 whitespace-nowrap">
              <span className="text-[#8c9baa]">Legacy Rigid</span>
              <span className="text-white">{metrics.current.drawCalls} calls</span>
              <span aria-hidden="true" className="text-[#475569]">·</span>
              <span className="text-[#94a3b8]">{metrics.current.triangles.toLocaleString()} tris</span>
            </div>
            <div className="flex items-center justify-end gap-2 whitespace-nowrap">
              <span className="text-[#e89b2d] font-semibold">Live SkinnedMesh</span>
              <span className="text-white font-semibold">{metrics.resculpt.drawCalls} calls</span>
              <span aria-hidden="true" className="text-[#475569]">·</span>
              <span className="text-[#cbd5e1]">{metrics.resculpt.triangles.toLocaleString()} tris</span>
              <span aria-hidden="true" className="text-[#475569]">·</span>
              <span className={drawCallDeltaPct <= 0 ? 'text-[#4ade80]' : 'text-[#fbbf24]'}>
                {drawCallDeltaPct > 0 ? `+${drawCallDeltaPct}%` : `${drawCallDeltaPct}%`} calls
              </span>
            </div>
          </div>
        )}
      </header>

      {/* Subtle Plinth Labels in Compare Mode */}
      {viewMode === 'compare' && (
        <div
          className={`pointer-events-none absolute inset-x-0 z-10 flex justify-center transition-all duration-200 ${
            dockCollapsed ? 'bottom-[54px]' : 'bottom-[198px] sm:bottom-[184px]'
          }`}
        >
          <div className="w-full max-w-xl px-8 flex items-center justify-between text-[11px] font-medium">
            <span className="text-[#94a3b8] bg-[#0d1117]/82 px-2.5 py-1 rounded border border-[#232c36] whitespace-nowrap">
              Legacy · Rigid Pivots
            </span>
            <span className="text-[#e89b2d] bg-[#0d1117]/82 px-2.5 py-1 rounded border border-[#e89b2d]/45 whitespace-nowrap">
              Live · 23-Bone SkinnedMesh
            </span>
          </div>
        </div>
      )}

      {/* Collapsible Unified Bottom Control Dock */}
      <div
        className={`fixed left-1/2 bottom-4 z-20 -translate-x-1/2 w-[min(1040px,96vw)] transition-transform duration-200 pb-safe ${
          dockCollapsed ? 'translate-y-[calc(100%-30px)]' : 'translate-y-0'
        }`}
      >
        <div className="flex justify-center mb-1">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="h-7 px-3 rounded-t-lg bg-[#12171d]/95 border border-b-0 border-[#25303f] text-[11px] font-medium text-[#94a3b8] hover:text-white flex items-center gap-1 whitespace-nowrap"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Show Controls</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Hide Controls</span>
              </>
            )}
          </button>
        </div>

        <div className="rounded-xl bg-[#12171d]/95 border border-[#25303f] px-3 py-2.5 flex flex-col gap-2">
          {/* Row 1: 15-Faction Picker, 7 Roles, & 4 Weapon Loadouts */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <span className="text-[10px] uppercase tracking-wider text-[#64748b] font-semibold pr-1 shrink-0">
                Faction
              </span>
              <button
                type="button"
                onClick={() => stepHouse(-1)}
                aria-label="Previous Faction"
                className="h-8 w-7 rounded-md bg-[#0b0f14] hover:bg-[#1a222d] border border-[#232c36] text-[#cbd5e1] flex items-center justify-center shrink-0"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <select
                value={houseId}
                onChange={(e) => handleSelectHouse(e.target.value as HouseId)}
                aria-label="Select Faction"
                className="h-8 px-2.5 rounded-md bg-[#0b0f14] border border-[#232c36] text-[11px] font-semibold text-white focus:outline-none focus:border-[#e89b2d] cursor-pointer"
              >
                {FACTION_ORDER.map((id) => (
                  <option key={id} value={id} className="bg-[#0d1117] text-white">
                    {HOUSES[id].name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => stepHouse(1)}
                aria-label="Next Faction"
                className="h-8 w-7 rounded-md bg-[#0b0f14] hover:bg-[#1a222d] border border-[#232c36] text-[#cbd5e1] flex items-center justify-center shrink-0"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-0.5 p-0.5 bg-[#0b0f14] border border-[#232c36] rounded-lg overflow-x-auto max-w-full">
              {ROLE_ORDER.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRole(r)}
                  className={`h-7 px-2 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    role === r
                      ? 'bg-[#222c38] text-white border border-[#e89b2d]'
                      : 'text-[#94a3b8] hover:text-white border border-transparent'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-0.5 p-0.5 bg-[#0b0f14] border border-[#232c36] rounded-lg">
              {LOADOUT_LABELS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setLoadout(item.id)}
                  className={`h-7 px-2 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    loadout === item.id
                      ? 'bg-[#e89b2d] text-[#0e1114]'
                      : 'text-[#94a3b8] hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Row 2: View Mode, Pose Presets, Camera & Inspection */}
          <div className="border-t border-[#1e2733] pt-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-0.5 p-0.5 bg-[#0b0f14] border border-[#232c36] rounded-lg">
              {(
                [
                  { id: 'compare', label: 'Compare' },
                  { id: 'resculpt', label: 'Skinned' },
                  { id: 'current', label: 'Legacy' },
                ] as { id: StudioViewMode; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectViewMode(opt.id)}
                  className={`h-7 px-2.5 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    viewMode === opt.id
                      ? 'bg-[#e89b2d] text-[#0e1114]'
                      : 'text-[#94a3b8] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-0.5 p-0.5 bg-[#0b0f14] border border-[#232c36] rounded-lg">
              {(
                [
                  { id: 'idle', label: 'Idle' },
                  { id: 'stride', label: 'Stride' },
                  { id: 'aim', label: 'Aim' },
                  { id: 'shoot', label: 'Shoot' },
                  { id: 'slash', label: 'Slash' },
                  { id: 'heavy', label: 'Heavy' },
                  { id: 'bind', label: 'A-Pose' },
                ] as { id: UniversalStudioPoseId; label: string }[]
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPose(p.id)}
                  className={`h-7 px-2 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    pose === p.id
                      ? 'bg-[#222c38] text-white border border-[#e89b2d]'
                      : 'text-[#94a3b8] hover:text-white border border-transparent'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-0.5 p-0.5 bg-[#0b0f14] border border-[#232c36] rounded-lg">
              <Eye className="w-3.5 h-3.5 text-[#64748b] mx-1.5 shrink-0" />
              {(
                [
                  { id: 'full', label: 'Full' },
                  { id: 'shoulders', label: 'Joints' },
                  { id: 'face', label: 'Face' },
                  { id: 'legs', label: 'Legs' },
                ] as { id: StudioCameraPreset; label: string }[]
              ).map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => requestCameraPreset(cam.id)}
                  className={`h-7 px-2 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    cameraPreset === cam.id
                      ? 'bg-[#1f2937] text-white'
                      : 'text-[#94a3b8] hover:text-white'
                  }`}
                >
                  {cam.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  setLighting((prev) =>
                    prev === 'studio' ? 'underhive' : prev === 'underhive' ? 'rim' : 'studio'
                  )
                }
                title="Cycle lighting preset (Studio / Underhive / Dramatic Rim)"
                className="h-7 px-2.5 rounded-lg bg-[#0b0f14] hover:bg-[#1a222d] border border-[#232c36] text-[11px] font-semibold text-[#cbd5e1] flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Sun className="w-3.5 h-3.5 text-[#e89b2d]" />
                <span>
                  {lighting === 'studio' ? 'Studio' : lighting === 'underhive' ? 'Underhive' : 'Rim'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSpinEnabled((v) => !v)}
                title="Toggle turntable rotation"
                className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                  spinEnabled
                    ? 'bg-[#1c2530] border-[#e89b2d]/65 text-white'
                    : 'bg-[#0b0f14] border-[#232c36] text-[#94a3b8] hover:text-white'
                }`}
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Spin</span>
              </button>

              <button
                type="button"
                onClick={() => setWireframe((v) => !v)}
                title="Toggle mesh wireframe topology"
                className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                  wireframe
                    ? 'bg-[#1c2530] border-[#e89b2d]/65 text-white'
                    : 'bg-[#0b0f14] border-[#232c36] text-[#94a3b8] hover:text-white'
                }`}
              >
                <Grid3x3 className="w-3.5 h-3.5" />
                <span>Wire</span>
              </button>

              <button
                type="button"
                onClick={() => setShowBones((v) => !v)}
                title="Toggle 23-bone skeleton overlay on SkinnedMesh"
                className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  showBones
                    ? 'bg-[#1c2530] border-[#e89b2d]/65 text-white'
                    : 'bg-[#0b0f14] border-[#232c36] text-[#94a3b8] hover:text-white'
                }`}
              >
                Bones
              </button>
            </div>
          </div>

          {/* Row 3: 22 Punk & Grimdark Head / Hair Variants & Modular Equipment Toggles */}
          <div className="border-t border-[#1e2733] pt-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <span className="text-[10px] uppercase tracking-wider text-[#64748b] font-semibold pr-1 shrink-0">
                Head ({UNIVERSAL_HEAD_VARIANTS.length})
              </span>
              <button
                type="button"
                onClick={() => stepHeadVariant(-1)}
                aria-label="Previous Head Variant"
                className="h-7 w-7 rounded-md bg-[#0b0f14] hover:bg-[#1a222d] border border-[#232c36] text-[#cbd5e1] flex items-center justify-center shrink-0"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <select
                value={headVariant}
                onChange={(e) => setHeadVariant(e.target.value as UniversalHeadVariantId)}
                aria-label="Select Head Variant"
                title={activeHeadMeta.summary}
                className="h-7 px-2.5 rounded-md bg-[#0b0f14] border border-[#232c36] text-[11px] font-semibold text-white focus:outline-none focus:border-[#e89b2d] cursor-pointer"
              >
                {UNIVERSAL_HEAD_VARIANTS.map((variant) => {
                  const isHousePick = activeProfile.headPool.includes(variant.id);
                  return (
                    <option key={variant.id} value={variant.id} className="bg-[#0d1117] text-white">
                      {isHousePick ? `★ ${variant.label}` : variant.label}
                    </option>
                  );
                })}
              </select>
              <button
                type="button"
                onClick={() => stepHeadVariant(1)}
                aria-label="Next Head Variant"
                className="h-7 w-7 rounded-md bg-[#0b0f14] hover:bg-[#1a222d] border border-[#232c36] text-[#cbd5e1] flex items-center justify-center shrink-0"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setVariantSeed((s) => (s + 1) % 24)}
                title="Cycle individual ganger variance (build, facial hair, scars, ear jewelry, purity seals, chem-vials, knife mount, armor asymmetry)"
                className="h-7 px-2.5 ml-1 rounded-md bg-[#1c2530] hover:bg-[#263241] border border-[#e89b2d]/60 text-[11px] font-semibold text-white flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Shuffle className="w-3.5 h-3.5 text-[#e89b2d]" />
                <span>Variant #{variantSeed + 1}</span>
              </button>
              <span className="text-[11px] text-[#8c9baa] hidden lg:inline truncate max-w-[190px] pl-1">
                {activeHeadMeta.summary}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[10px] uppercase tracking-wider text-[#64748b] font-semibold px-1 shrink-0">
                Gear
              </span>
              {(
                [
                  {
                    key: 'backPack',
                    label: 'Dorsal Pack',
                    title: 'Toggle faction chem-pack, power core, jump unit, or wasteland rig',
                  },
                  {
                    key: 'cloakOrMantle',
                    label: 'Cloak / Mantle',
                    title: 'Toggle layered cloaks, pelts, feathered mantles, or hanging chains',
                  },
                  {
                    key: 'beltGear',
                    label: 'Belt Gear',
                    title: 'Toggle pouches, grenades, holstered sidearms, trophies, and charms',
                  },
                  {
                    key: 'heavyCarapace',
                    label: 'Full Carapace',
                    title: 'Toggle heavy articulated breastplate, dual pauldrons, and armored cuisses',
                  },
                ] as {
                  key: keyof ModularEquipmentFlags;
                  label: string;
                  title: string;
                }[]
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => toggleEquipment(item.key)}
                  title={item.title}
                  className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    equipment[item.key]
                      ? 'bg-[#1c2530] border-[#e89b2d]/65 text-white'
                      : 'bg-[#0b0f14] border-[#232c36] text-[#94a3b8] hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
