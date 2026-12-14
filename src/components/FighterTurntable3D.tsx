import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Pause, Play, ZoomIn, ZoomOut } from 'lucide-react';
import { HOUSES } from '../data/houses';
import { ARMOR_CATALOG, WEAPON_CATALOG } from '../data/weapons';
import {
  animateMiniatureRig,
  CombatActionKind,
  createFighterMiniature,
  disposeMiniatureHandle,
  MiniatureHandle,
  MiniatureMotionInput,
  triggerMiniatureCombatAction,
} from '../engine/miniatures';
import { loadModelDetailPref, resolveStaticDetailTier } from '../engine/sculptedGeometry';
import { toSkirmishFighter } from '../game/skirmishLogic';
import { Fighter, HouseId, Weapon } from '../types/game';

type TurntablePoseMode = 'idle' | 'aim' | 'fire' | 'melee';

function pickTurntableCombatAction(
  mini: MiniatureHandle,
  mode: 'fire' | 'melee',
  weapon?: Weapon
): { kind: CombatActionKind; burstCount?: number } {
  const joints = mini.poseRig?.baseJoints;
  const visual = weapon?.visualType;
  if (mode === 'melee') {
    if (joints?.isPolearm) return { kind: 'melee_thrust' };
    if (visual === 'heavyaxe' || joints?.isTwoHanded) return { kind: 'melee_heavy' };
    return { kind: 'melee_slash' };
  }
  if (visual === 'flamer' || visual === 'web') return { kind: 'shoot_flamer' };
  if (
    joints?.isHeavy ||
    weapon?.category === 'Heavy' ||
    visual === 'plasma' ||
    visual === 'shotgun'
  ) {
    return { kind: 'shoot_heavy' };
  }
  const hasRapid = Boolean(weapon?.traits.includes('Rapid Fire'));
  if (!joints?.isTwoHanded || weapon?.category === 'Pistol') {
    return { kind: 'shoot_pistol', burstCount: hasRapid ? 2 : 1 };
  }
  return { kind: 'shoot_rifle', burstCount: hasRapid ? 2 : 1 };
}

interface FighterTurntable3DProps {
  fighter: Fighter;
  houseId: HouseId;
}

export function FighterTurntable3D({ fighter, houseId }: FighterTurntable3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [autoSpin, setAutoSpin] = useState(true);
  const [closeUp, setCloseUp] = useState(false);
  const [poseMode, setPoseMode] = useState<TurntablePoseMode>('idle');

  const primaryWeapon = WEAPON_CATALOG[fighter.weapons[0]];
  const autoSpinRef = useRef(autoSpin);
  const closeUpRef = useRef(closeUp);
  const poseModeRef = useRef<TurntablePoseMode>(poseMode);
  const primaryWeaponRef = useRef<Weapon | undefined>(primaryWeapon);
  const actionReplayTimerRef = useRef(0);
  autoSpinRef.current = autoSpin;
  closeUpRef.current = closeUp;
  poseModeRef.current = poseMode;
  primaryWeaponRef.current = primaryWeapon;

  const sceneRefs = useRef<{
    stageGroup: THREE.Group;
    miniHandle: MiniatureHandle | null;
    plinthGlowMat: THREE.MeshBasicMaterial | null;
  } | null>(null);

  const dragRef = useRef({
    active: false,
    pointerId: -1,
    lastX: 0,
    yaw: 0.42,
    velocity: 0,
  });

  // Deterministic gear fingerprint so turntable only rebuilds when visuals actually change
  const visualKey = useMemo(
    () =>
      JSON.stringify({
        id: fighter.id,
        houseId,
        role: fighter.role,
        armorId: fighter.armorId,
        weapons: fighter.weapons,
        wargear: fighter.wargear || [],
        bionics: fighter.bionics || [],
        attachments: fighter.attachments || [],
        exoticBeast: fighter.exoticBeast || '',
        thirdArm: Boolean(fighter.thirdArm),
        abhumanLineage: fighter.abhumanLineage || '',
        bruteVariantId: fighter.bruteVariantId || '',
        fighterVariantId: fighter.fighterVariantId || '',
        dramatisId: fighter.dramatisId || '',
        outcastArchetype: fighter.outcastArchetype || '',
      }),
    [fighter, houseId]
  );

  // Mount Three.js studio turntable once
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const width = Math.max(mount.clientWidth, 240);
    const height = Math.max(mount.clientHeight, 180);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'default',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090d12);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.68;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 40);
    camera.position.set(0, 1.48, 3.65);
    camera.lookAt(0, 0.92, 0);

    // Dramatic chiaroscuro miniature photography lighting (crisp shadows + strong warm/cool rim separation)
    const hemi = new THREE.HemisphereLight(0xa3c2e6, 0x1c1410, 0.52);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 3.15);
    keyLight.position.set(2.8, 5.2, 3.8);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(512, 512);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 14;
    keyLight.shadow.camera.left = -2.2;
    keyLight.shadow.camera.right = 2.2;
    keyLight.shadow.camera.top = 2.6;
    keyLight.shadow.camera.bottom = -1.2;
    keyLight.shadow.bias = -0.0006;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 2.25);
    rimLight.position.set(-3.6, 3.4, -3.2);
    scene.add(rimLight);

    const warmFill = new THREE.PointLight(0xe89b2d, 2.1, 9);
    warmFill.position.set(2.4, 1.25, -2.1);
    scene.add(warmFill);

    // Rotating stage group (plinth + miniature)
    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    const plinthTopGeo = new THREE.CylinderGeometry(0.86, 0.94, 0.14, 36);
    const plinthTopMat = new THREE.MeshStandardMaterial({
      color: 0x1e2631,
      metalness: 0.72,
      roughness: 0.36,
    });
    const plinthTop = new THREE.Mesh(plinthTopGeo, plinthTopMat);
    plinthTop.position.y = -0.07;
    plinthTop.receiveShadow = true;
    stageGroup.add(plinthTop);

    const plinthLipGeo = new THREE.TorusGeometry(0.88, 0.022, 12, 40);
    const plinthLipMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      metalness: 0.85,
      roughness: 0.25,
    });
    const plinthLip = new THREE.Mesh(plinthLipGeo, plinthLipMat);
    plinthLip.rotation.x = Math.PI / 2;
    plinthLip.position.y = 0.002;
    stageGroup.add(plinthLip);

    const plinthGlowGeo = new THREE.RingGeometry(0.9, 0.97, 36);
    const plinthGlowMat = new THREE.MeshBasicMaterial({
      color: 0xe89b2d,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    const plinthGlow = new THREE.Mesh(plinthGlowGeo, plinthGlowMat);
    plinthGlow.rotation.x = -Math.PI / 2;
    plinthGlow.position.y = -0.135;
    stageGroup.add(plinthGlow);

    sceneRefs.current = {
      stageGroup,
      miniHandle: null,
      plinthGlowMat,
    };

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(Math.floor(entry.contentRect.width), 200);
        const h = Math.max(Math.floor(entry.contentRect.height), 160);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(mount);

    const clock = new THREE.Clock();
    const targetCamPos = new THREE.Vector3(0, 1.48, 3.65);
    const currentLook = new THREE.Vector3(0, 0.92, 0);
    const targetLook = new THREE.Vector3(0, 0.92, 0);
    const turntableMotion: MiniatureMotionInput = {
      moveSpeed: 0,
      turnRate: 0,
      clothScale: 1,
      skipLimbs: false,
      isAimed: false,
    };

    let rafId = 0;
    let disposed = false;

    const animate = () => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(animate);
      const delta = Math.min(clock.getDelta(), 0.08);
      const elapsed = clock.getElapsedTime();

      const prevYaw = stageGroup.rotation.y;
      if (!dragRef.current.active) {
        if (Math.abs(dragRef.current.velocity) > 0.0005) {
          dragRef.current.yaw += dragRef.current.velocity;
          dragRef.current.velocity *= Math.exp(-6.5 * delta);
        } else if (autoSpinRef.current) {
          dragRef.current.yaw += delta * 0.58;
        }
      }
      stageGroup.rotation.y = dragRef.current.yaw;

      const isClose = closeUpRef.current;
      targetCamPos.set(0, isClose ? 1.32 : 1.48, isClose ? 2.25 : 3.65);
      targetLook.set(0, isClose ? 1.12 : 0.92, 0);
      const camBlend = 1 - Math.exp(-8 * delta);
      camera.position.lerp(targetCamPos, camBlend);
      currentLook.lerp(targetLook, camBlend);
      camera.lookAt(currentLook);

      const mini = sceneRefs.current?.miniHandle;
      if (mini) {
        const mode = poseModeRef.current;
        turntableMotion.isAimed = mode === 'aim';
        if (mode === 'fire' || mode === 'melee') {
          actionReplayTimerRef.current -= delta;
          if (actionReplayTimerRef.current <= 0 && mini.combatAction.kind === 'none') {
            const spec = pickTurntableCombatAction(mini, mode, primaryWeaponRef.current);
            triggerMiniatureCombatAction(mini, spec.kind, {
              intensity: 1.05,
              burstCount: spec.burstCount,
            });
            actionReplayTimerRef.current = 1.45;
          }
        }
        turntableMotion.turnRate = delta > 0.0001 ? (dragRef.current.yaw - prevYaw) / delta : 0;
        animateMiniatureRig(mini, elapsed, delta, false, true, 0, turntableMotion);
      }

      renderer.render(scene, camera);
    };
    rafId = window.requestAnimationFrame(animate);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      if (sceneRefs.current?.miniHandle) {
        const old = sceneRefs.current.miniHandle;
        stageGroup.remove(old.group);
        disposeMiniatureHandle(old);
        sceneRefs.current.miniHandle = null;
      }
      plinthTopGeo.dispose();
      plinthTopMat.dispose();
      plinthLipGeo.dispose();
      plinthLipMat.dispose();
      plinthGlowGeo.dispose();
      plinthGlowMat.dispose();
      envRT.dispose();
      renderer.dispose();
      sceneRefs.current = null;
    };
  }, []);

  // Rebuild miniature mesh live whenever armor, weapons, wargear, bionics, or house changes
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;

    if (refs.miniHandle) {
      refs.stageGroup.remove(refs.miniHandle.group);
      disposeMiniatureHandle(refs.miniHandle);
      refs.miniHandle = null;
    }

    const previewSkirmish = toSkirmishFighter(
      { ...fighter, houseId },
      'player',
      0,
      0,
      0,
      0
    );
    const handle = createFighterMiniature(
      previewSkirmish,
      undefined,
      resolveStaticDetailTier(loadModelDetailPref(), 'high')
    );
    handle.statusPlate.visible = false;
    handle.selectRing.visible = false;
    handle.aimRing.visible = false;
    handle.statusRing.visible = false;
    handle.woundPips.forEach((p) => {
      p.visible = false;
    });
    handle.group.position.set(0, 0.01, 0);
    refs.stageGroup.add(handle.group);
    refs.miniHandle = handle;

    if (refs.plinthGlowMat) {
      refs.plinthGlowMat.color.set(HOUSES[houseId]?.accentHex || '#e89b2d');
    }
    actionReplayTimerRef.current = 0.25;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visualKey]);

  const handleSelectPose = (mode: TurntablePoseMode) => {
    setPoseMode(mode);
    poseModeRef.current = mode;
    const mini = sceneRefs.current?.miniHandle;
    if (!mini) return;
    if (mode === 'fire' || mode === 'melee') {
      const spec = pickTurntableCombatAction(mini, mode, primaryWeapon);
      triggerMiniatureCombatAction(mini, spec.kind, {
        intensity: 1.05,
        burstCount: spec.burstCount,
      });
      actionReplayTimerRef.current = 1.45;
    } else {
      mini.combatAction.kind = 'none';
      mini.combatAction.elapsed = 0;
      actionReplayTimerRef.current = 0;
    }
  };

  const primaryWeaponName = primaryWeapon?.name || 'Unarmed';
  const armorName = ARMOR_CATALOG[fighter.armorId]?.name || 'No Armor';

  return (
    <div className="relative rounded-xl overflow-hidden bg-[#0b1016] border border-[#263140] select-none">
      <div
        ref={mountRef}
        onPointerDown={(e) => {
          dragRef.current.active = true;
          dragRef.current.pointerId = e.pointerId;
          dragRef.current.lastX = e.clientX;
          dragRef.current.velocity = 0;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
          const dx = e.clientX - dragRef.current.lastX;
          dragRef.current.lastX = e.clientX;
          const deltaYaw = dx * 0.013;
          dragRef.current.yaw += deltaYaw;
          dragRef.current.velocity = deltaYaw;
        }}
        onPointerUp={(e) => {
          if (dragRef.current.pointerId === e.pointerId) {
            dragRef.current.active = false;
            dragRef.current.pointerId = -1;
          }
        }}
        onPointerCancel={() => {
          dragRef.current.active = false;
          dragRef.current.pointerId = -1;
        }}
        className="w-full h-[200px] sm:h-[220px] touch-none cursor-grab active:cursor-grabbing"
      />

      {/* Top-Left Live Preview Caption */}
      <div className="pointer-events-none absolute top-2 left-2.5 px-2 py-1 rounded-md bg-[#0e131a]/88 border border-[#263140]">
        <div className="text-[10px] font-semibold text-white leading-tight">
          3D Live Model · Drag to Spin
        </div>
        <div className="text-[10px] font-mono-tabular text-[#94a3b8] leading-tight">
          {armorName} · {primaryWeaponName}
        </div>
      </div>

      {/* Top-Right Turntable Controls */}
      <div className="absolute top-2 right-2 flex items-center gap-1">
        <button
          type="button"
          onClick={() => setAutoSpin((s) => !s)}
          aria-label={autoSpin ? 'Pause turntable spin' : 'Start turntable spin'}
          title={autoSpin ? 'Pause auto-spin' : 'Auto-spin'}
          className={`min-h-[34px] px-2 rounded-md border text-[11px] font-semibold flex items-center gap-1 transition-colors ${
            autoSpin
              ? 'bg-[#e89b2d] border-[#fde68a] text-[#0e1114]'
              : 'bg-[#121821]/92 border-[#2a3440] text-[#cbd5e1] hover:text-white'
          }`}
        >
          {autoSpin ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">Spin</span>
        </button>
        <button
          type="button"
          onClick={() => setCloseUp((z) => !z)}
          aria-label={closeUp ? 'Zoom out to full miniature' : 'Zoom in on miniature'}
          title={closeUp ? 'Full View' : 'Close-Up'}
          className={`min-h-[34px] px-2 rounded-md border text-[11px] font-semibold flex items-center gap-1 transition-colors ${
            closeUp
              ? 'bg-[#38bdf8] border-[#7dd3fc] text-[#0b1320]'
              : 'bg-[#121821]/92 border-[#2a3440] text-[#cbd5e1] hover:text-white'
          }`}
        >
          {closeUp ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
          <span>{closeUp ? 'Full' : 'Close'}</span>
        </button>
      </div>

      {/* Bottom-Left Pose & Combat Choreography Preview */}
      <div
        role="group"
        aria-label="Miniature pose preview"
        className="absolute bottom-2 left-2 flex items-center gap-0.5 p-0.5 rounded-md bg-[#0e131a]/92 border border-[#263140]"
      >
        {(
          [
            { id: 'idle', label: 'Idle' },
            { id: 'aim', label: 'Aim' },
            { id: 'fire', label: 'Fire' },
            { id: 'melee', label: 'Melee' },
          ] as const
        ).map((item) => {
          const active = poseMode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectPose(item.id)}
              className={`min-h-[26px] px-2 rounded text-[10px] font-semibold whitespace-nowrap transition-colors ${
                active
                  ? 'bg-[#e89b2d] text-[#0e1114]'
                  : 'text-[#cbd5e1] hover:text-white hover:bg-[#1a2330]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
