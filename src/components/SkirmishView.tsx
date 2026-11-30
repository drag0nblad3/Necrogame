import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Cloud,
  CornerUpLeft,
  Crosshair,
  DoorClosed,
  DoorOpen,
  Eye,
  Flag,
  Flame,
  Footprints,
  HeartHandshake,
  Info,
  LogOut,
  Moon,
  Package,
  Play,
  RotateCcw,
  ScrollText,
  Search,
  ShieldAlert,
  SkipForward,
  Skull,
  Sparkles,
  Sun,
  Swords,
  Syringe,
  Tag,
  Undo2,
  Users,
  Volume2,
  VolumeX,
  Wand2,
  Wind,
  Zap,
} from 'lucide-react';
import { HOUSES } from '../data/houses';
import { BOOK_MISSIONS } from '../data/missions';
import { HOUSE_ACTIVE_RULES, SKILL_CATALOG, UNDERDOG_TACTICS_CARDS } from '../data/skills';
import {
  BIONICS_CATALOG,
  CAWDOR_FAITH_ACT_LIST,
  EXOTIC_BEASTS,
  LEGENDARY_NAMES,
  WARGEAR_CATALOG,
  WEAPON_ATTACHMENTS,
  WYRD_POWERS,
} from '../data/wargear';
import { soundFX } from '../engine/audio';
import {
  AreaPreviewSpec,
  HighlightTileSpec,
  LosPreviewSpec,
  MovePathPreviewSpec,
  NecromundaEngine,
} from '../engine/NecromundaEngine';
import {
  canAttackGenerator,
  canSummonAshStorm,
  canThrowSmoke,
  canUseOverwatch,
  canUseStimmSlug,
  confirmDeployment,
  evaluateDestinationTactics,
  evaluateShot,
  executeAim,
  executeAssistRecovery,
  executeAttackGenerator,
  executeBrokenFlee,
  executeCawdorFaithAct,
  executeCharge,
  executeCoupDeGrace,
  executeDouseFire,
  executeEndActivation,
  executeFight,
  executeInteractObjective,
  executeMove,
  executeOverwatch,
  executeReload,
  executeRetreat,
  executeShoot,
  executeShootBarrel,
  executeStandUp,
  executeSummonAshStorm,
  executeThrowSmoke,
  executeToggleDoor,
  executeUseStimmSlug,
  executeVoluntaryBottle,
  executeWyrdPower,
  getAdjacentDoors,
  getAssistRecoveryTargets,
  getChargeTargets,
  getCoupDeGraceTargets,
  getEnemyThreatTiles,
  getFighterWyrdPowers,
  getFightTargets,
  getGlobalEnemyThreatTiles,
  getGroupActivationAllies,
  getInteractableObjective,
  getReachableTiles,
  getRetreatTiles,
  getShootableBarrels,
  getShootApCost,
  getTile,
  getValidDeployTilesForFighter,
  isEngaged,
  playUnderdogCard,
  repositionDeployedFighter,
  runAiActivationStep,
  startGroupActivation,
  swapDeployedFighter,
  tileDistance,
  coordKey,
  coordsMatch,
  formatInches,
} from '../game/skirmishLogic';
import {
  FaithActId,
  SkirmishFighter,
  SkirmishState,
  TacticsCardId,
  WyrdPowerId,
} from '../types/game';
import { AppNavMenuButton } from './AppNavMenu';
import { HouseCrest } from './HouseCrest';
import { LongPressRule, useRuleReminder } from './RuleReminderProvider';
import { RulesReferenceModal } from './RulesReferenceModal';
import {
  getArmorReminder,
  getAttachmentReminder,
  getBattlefieldTileReminder,
  getBeastReminder,
  getBionicReminder,
  getFaithActReminder,
  getFighterInspectionReminder,
  getHouseRuleReminder,
  getLegendaryNameReminder,
  getSkillReminder,
  getStatusReminder,
  getTacticsCardReminder,
  getTraitReminder,
  getWargearReminder,
  getWeaponReminder,
  getWyrdPowerReminder,
} from '../data/ruleReminders';

interface SkirmishViewProps {
  initialState: SkirmishState;
  isCampaignBattle: boolean;
  onFinishBattle: (finalState: SkirmishState) => void;
  onExit: () => void;
  onOpenMenu?: () => void;
}

const DIE_PIPS: Record<number, [number, number][]> = {
  1: [[8, 8]],
  2: [
    [4.5, 4.5],
    [11.5, 11.5],
  ],
  3: [
    [4.5, 4.5],
    [8, 8],
    [11.5, 11.5],
  ],
  4: [
    [4.5, 4.5],
    [11.5, 4.5],
    [4.5, 11.5],
    [11.5, 11.5],
  ],
  5: [
    [4.5, 4.5],
    [11.5, 4.5],
    [8, 8],
    [4.5, 11.5],
    [11.5, 11.5],
  ],
  6: [
    [4.5, 4],
    [11.5, 4],
    [4.5, 8],
    [11.5, 8],
    [4.5, 12],
    [11.5, 12],
  ],
};

function DieFaceSvg({ value, tone }: { value: number; tone: 'good' | 'bad' | 'save' | 'warn' | 'neutral' }) {
  const pips = DIE_PIPS[Math.max(1, Math.min(6, value))] || DIE_PIPS[1];
  const stroke =
    tone === 'good'
      ? '#4ade80'
      : tone === 'bad'
      ? '#f87171'
      : tone === 'save'
      ? '#38bdf8'
      : tone === 'warn'
      ? '#fbbf24'
      : '#e89b2d';
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 16 16"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="1" y="1" width="14" height="14" rx="3" fill="#0d131a" stroke={stroke} strokeWidth="1.4" />
      {pips.map(([cx, cy], idx) => (
        <circle key={idx} cx={cx} cy={cy} r="1.45" fill={stroke} />
      ))}
    </svg>
  );
}

function classifyRollSegment(seg: string): {
  tone: 'good' | 'bad' | 'save' | 'warn' | 'neutral';
  dieValue: number | null;
} {
  const lower = seg.toLowerCase();
  let tone: 'good' | 'bad' | 'save' | 'warn' | 'neutral' = 'neutral';
  if (/(ooa|out of action|serious|miss|fail|jam|out of ammo|fled|bottled|broken)/.test(lower)) {
    tone = 'bad';
  } else if (/(saved|save pass|refract|deflect|blocked)/.test(lower)) {
    tone = 'save';
  } else if (/(flesh|pinned|blaze|fire|concuss|overwatch|stray|warn)/.test(lower)) {
    tone = 'warn';
  } else if (/(hit|wound|crit|auto|pass|clear|kill|down|recovered)/.test(lower)) {
    tone = 'good';
  }

  // Extract primary d6 value if present (e.g., "Hit 5 vs 4+", "Wound 6", "D6: 4", "Save 3/5+")
  const match =
    seg.match(/(?:roll|hit|wound|save|ammo|cool|ld|d6|inj(?:ury)?|init|check|vs|[:=])\s*\[?([1-6])\]?(?!\d|\+)/i) ||
    seg.match(/\b([1-6])\s*(?:vs|\/)\s*[1-6]\+/i) ||
    seg.match(/\[([1-6])\]/);
  const dieValue = match ? Number(match[1]) : null;
  return { tone, dieValue };
}

export function SkirmishView({
  initialState,
  isCampaignBattle,
  onFinishBattle,
  onExit,
  onOpenMenu,
}: SkirmishViewProps) {
  const { openReminder } = useRuleReminder();
  const [state, setState] = useState<SkirmishState>(initialState);
  const [moveUndoState, setMoveUndoState] = useState<SkirmishState | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showPlates, setShowPlates] = useState(true);
  const [soundOn, setSoundOn] = useState(true);
  const [inspectMode, setInspectMode] = useState(false);
  const [showLightingPanel, setShowLightingPanel] = useState(false);
  const [lightingScale, setLightingScale] = useState(0.6);
  const [showGlobalThreat, setShowGlobalThreat] = useState(false);
  const [aiSpeed, setAiSpeed] = useState<1 | 2>(1);
  const [activeAiSpotlight, setActiveAiSpotlight] = useState<{
    name: string;
    role: string;
    actionLabel: string;
  } | null>(null);
  const [pendingTargetId, setPendingTargetId] = useState<string | null>(null);
  const [pendingMoveTile, setPendingMoveTile] = useState<{ x: number; z: number } | null>(null);
  const [hoverTile, setHoverTile] = useState<{ x: number; z: number } | null>(null);
  const [handoffPending, setHandoffPending] = useState<boolean>(false);
  const [skipHandoffPopups, setSkipHandoffPopups] = useState<boolean>(false);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<NecromundaEngine | null>(null);
  const stateRef = useRef<SkirmishState>(state);
  const pendingMoveTileRef = useRef<{ x: number; z: number } | null>(pendingMoveTile);
  const prevActiveTeamRef = useRef<'player' | 'enemy'>(initialState.activeTeam);
  const aiLastActorIdRef = useRef<string | null>(null);
  stateRef.current = state;
  pendingMoveTileRef.current = pendingMoveTile;

  const isHotSeat = state.playMode === 'hotseat';
  const isDeployPhase = state.phase === 'deploy';

  const selectedFighter = useMemo(
    () => state.fighters.find((f) => f.id === state.selectedFighterId) || null,
    [state.fighters, state.selectedFighterId]
  );

  const selectedWeapon = useMemo(() => {
    if (!selectedFighter) return null;
    return (
      selectedFighter.weapons.find((w) => w.id === selectedFighter.selectedWeaponId) ||
      selectedFighter.weapons[0] ||
      null
    );
  }, [selectedFighter]);

  const isHumanTurn =
    state.status === 'active' &&
    !isDeployPhase &&
    !handoffPending &&
    (isHotSeat || state.activeTeam === 'player');

  const isPlayerControl =
    isHumanTurn &&
    selectedFighter?.team === state.activeTeam &&
    !selectedFighter.activated &&
    selectedFighter.condition !== 'out_of_action';

  const deployTiles = useMemo(() => {
    if (!isDeployPhase || !selectedFighter) return [];
    if (!isHotSeat && selectedFighter.team !== 'player') return [];
    return getValidDeployTilesForFighter(state, selectedFighter);
  }, [isDeployPhase, selectedFighter, isHotSeat, state]);

  const reachableTiles = useMemo(() => {
    if (!isPlayerControl || !selectedFighter || state.actionMode !== 'move') return [];
    if (selectedFighter.condition !== 'standing' && selectedFighter.condition !== 'seriously_injured') {
      return [];
    }
    return getReachableTiles(state, selectedFighter);
  }, [isPlayerControl, selectedFighter, state]);

  const smokeTiles = useMemo(() => {
    if (!isPlayerControl || !selectedFighter || state.actionMode !== 'smoke') return [];
    return state.arena.tiles
      .filter(
        (t) =>
          t.type !== 'blocked' &&
          t.type !== 'sump' &&
          tileDistance(selectedFighter.x, selectedFighter.z, t.x, t.z) <= 5.2
      )
      .map((t) => ({ x: t.x, z: t.z }));
  }, [isPlayerControl, selectedFighter, state.actionMode, state.arena.tiles]);

  const reachableMap = useMemo(() => {
    const map = new Map<string, (typeof reachableTiles)[number]>();
    for (let i = 0; i < reachableTiles.length; i++) {
      const r = reachableTiles[i];
      map.set(coordKey(r.x, r.z), r);
    }
    return map;
  }, [reachableTiles]);

  const resolveReachablePoint = useCallback(
    (x: number, z: number) => {
      const exact = reachableMap.get(coordKey(x, z));
      if (exact) return exact;
      // Gentle 0.36" snap fallback so hovering right on a wall seam selects the flush quarter-inch cover spot
      let best: (typeof reachableTiles)[number] | null = null;
      let bestDist = 0.37;
      for (let gx = -1; gx <= 1; gx++) {
        for (let gz = -1; gz <= 1; gz++) {
          if (gx === 0 && gz === 0) continue;
          const cand = reachableMap.get(coordKey(x + gx * 0.25, z + gz * 0.25));
          if (!cand) continue;
          const d = Math.hypot(cand.x - x, cand.z - z);
          if (d < bestDist) {
            bestDist = d;
            best = cand;
          }
        }
      }
      return best;
    },
    [reachableMap]
  );

  const activeMoveReachTile = useMemo(() => {
    if (!isPlayerControl || !selectedFighter || state.actionMode !== 'move') return null;
    if (pendingMoveTile) {
      const match = resolveReachablePoint(pendingMoveTile.x, pendingMoveTile.z);
      if (match) return match;
    }
    if (hoverTile) {
      return resolveReachablePoint(hoverTile.x, hoverTile.z);
    }
    return null;
  }, [pendingMoveTile, hoverTile, isPlayerControl, selectedFighter, state.actionMode, resolveReachablePoint]);

  const activeMovePreviewCoord = useMemo(
    () => (activeMoveReachTile ? { x: activeMoveReachTile.x, z: activeMoveReachTile.z } : null),
    [activeMoveReachTile]
  );

  const movePreviewTactics = useMemo(() => {
    if (!activeMovePreviewCoord || !selectedFighter) return null;
    return evaluateDestinationTactics(
      state,
      selectedFighter,
      activeMovePreviewCoord.x,
      activeMovePreviewCoord.z
    );
  }, [activeMovePreviewCoord, selectedFighter, state]);

  const globalEnemyThreat = useMemo(() => {
    if (isDeployPhase) return null;
    const hasEnemyOverwatch = state.fighters.some(
      (f) => f.team !== state.activeTeam && f.condition === 'standing' && f.onOverwatch
    );
    if (!showGlobalThreat && !(state.actionMode === 'move' && hasEnemyOverwatch)) {
      return null;
    }
    const friendlyTeam = isHotSeat ? state.activeTeam : 'player';
    return getGlobalEnemyThreatTiles(state, friendlyTeam);
  }, [isDeployPhase, showGlobalThreat, state, isHotSeat]);

  const chargeTargets = useMemo(() => {
    if (!isPlayerControl || !selectedFighter || state.actionMode !== 'charge') return [];
    return getChargeTargets(state, selectedFighter);
  }, [isPlayerControl, selectedFighter, state]);

  const fightTargets = useMemo(() => {
    if (!isPlayerControl || !selectedFighter) return [];
    return getFightTargets(state, selectedFighter);
  }, [isPlayerControl, selectedFighter, state]);

  const coupTargets = useMemo(() => {
    if (!isPlayerControl || !selectedFighter) return [];
    return getCoupDeGraceTargets(state, selectedFighter);
  }, [isPlayerControl, selectedFighter, state]);

  const adjacentDoors = useMemo(() => {
    if (!isPlayerControl || !selectedFighter) return [];
    return getAdjacentDoors(state, selectedFighter);
  }, [isPlayerControl, selectedFighter, state]);

  const interactableObjective = useMemo(() => {
    if (!isPlayerControl || !selectedFighter) return null;
    return getInteractableObjective(state, selectedFighter);
  }, [isPlayerControl, selectedFighter, state]);

  const groupAllies = useMemo(() => {
    if (!isPlayerControl || !selectedFighter || state.groupActivationChain) return [];
    return getGroupActivationAllies(state, selectedFighter);
  }, [isPlayerControl, selectedFighter, state]);

  const canOverwatchNow = useMemo(() => {
    if (!isPlayerControl || !selectedFighter) return false;
    return canUseOverwatch(selectedFighter);
  }, [isPlayerControl, selectedFighter]);

  const canAttackCoreNow = useMemo(() => {
    if (!isPlayerControl || !selectedFighter) return false;
    return canAttackGenerator(state, selectedFighter);
  }, [isPlayerControl, selectedFighter, state]);

  const canSmokeNow = useMemo(() => {
    if (!isPlayerControl || !selectedFighter) return false;
    return canThrowSmoke(selectedFighter);
  }, [isPlayerControl, selectedFighter]);

  const fighterEngaged = useMemo(() => {
    if (!isPlayerControl || !selectedFighter) return false;
    return isEngaged(state, selectedFighter);
  }, [isPlayerControl, selectedFighter, state]);

  const canRetreatNow = useMemo(() => {
    if (!fighterEngaged || !selectedFighter) return false;
    return getRetreatTiles(state, selectedFighter).length > 0;
  }, [fighterEngaged, selectedFighter, state]);

  const assistTargets = useMemo(() => {
    if (!isPlayerControl || !selectedFighter) return [];
    return getAssistRecoveryTargets(state, selectedFighter);
  }, [isPlayerControl, selectedFighter, state]);

  const canStimmNow = useMemo(() => {
    if (!isPlayerControl || !selectedFighter) return false;
    return canUseStimmSlug(selectedFighter);
  }, [isPlayerControl, selectedFighter]);

  const wyrdPowers = useMemo(() => {
    if (!isPlayerControl || !selectedFighter || selectedFighter.condition !== 'standing' || selectedFighter.broken) {
      return [];
    }
    return getFighterWyrdPowers(selectedFighter);
  }, [isPlayerControl, selectedFighter]);

  const canAshStormNow = useMemo(() => {
    if (!isPlayerControl || !selectedFighter) return false;
    return canSummonAshStorm(state, selectedFighter);
  }, [isPlayerControl, selectedFighter, state]);

  const shootableBarrels = useMemo(() => {
    if (!isPlayerControl || !selectedFighter || fighterEngaged) return [];
    return getShootableBarrels(state, selectedFighter);
  }, [isPlayerControl, selectedFighter, fighterEngaged, state]);

  const cawdorFaithAvailable = useMemo(() => {
    if (!isPlayerControl || !selectedFighter || selectedFighter.houseId !== 'cawdor' || selectedFighter.broken) {
      return 0;
    }
    return state.cawdorFaithDice?.[selectedFighter.team] || 0;
  }, [isPlayerControl, selectedFighter, state.cawdorFaithDice]);

  const wyrdTargets = useMemo(() => {
    if (
      !isPlayerControl ||
      !selectedFighter ||
      state.actionMode !== 'wyrd' ||
      !state.pendingWyrdPower
    ) {
      return [];
    }
    const power = WYRD_POWERS[state.pendingWyrdPower];
    if (!power || power.targetMode !== 'enemy') return [];
    return state.fighters.filter(
      (f) =>
        f.team !== selectedFighter.team &&
        f.condition !== 'out_of_action' &&
        tileDistance(selectedFighter.x, selectedFighter.z, f.x, f.z) <= power.rangeTiles + 0.35
    );
  }, [isPlayerControl, selectedFighter, state]);

  const validShootTargets = useMemo(() => {
    if (!isPlayerControl || !selectedFighter || !selectedWeapon || state.actionMode !== 'shoot') {
      return [];
    }
    if (selectedFighter.condition !== 'standing') return [];
    return state.fighters
      .filter((f) => f.team !== selectedFighter.team && f.condition !== 'out_of_action')
      .map((enemy) => ({
        enemy,
        evalShot: evaluateShot(state, selectedFighter, enemy, selectedWeapon),
      }))
      .filter((item) => item.evalShot.canShoot);
  }, [isPlayerControl, selectedFighter, selectedWeapon, state]);

  const pendingShotPreview = useMemo(() => {
    if (!pendingTargetId || !selectedFighter || !selectedWeapon) return null;
    const enemy = state.fighters.find((f) => f.id === pendingTargetId);
    if (!enemy || enemy.condition === 'out_of_action' || enemy.team === selectedFighter.team) {
      return null;
    }
    return {
      enemy,
      evalShot: evaluateShot(state, selectedFighter, enemy, selectedWeapon),
    };
  }, [pendingTargetId, selectedFighter, selectedWeapon, state]);

  const inspectedEnemy = useMemo(() => {
    if (isDeployPhase || !selectedFighter || selectedFighter.team === state.activeTeam) return null;
    if (selectedFighter.condition === 'out_of_action') return null;
    return selectedFighter;
  }, [isDeployPhase, selectedFighter, state.activeTeam]);

  const inspectedEnemyThreat = useMemo(() => {
    if (!inspectedEnemy) return null;
    return getEnemyThreatTiles(state, inspectedEnemy);
  }, [inspectedEnemy, state]);

  // --- HOT-SEAT TURN HANDOFF DETECTION ---
  useEffect(() => {
    if (!isHotSeat || state.status !== 'active' || state.phase !== 'battle') return;
    if (state.activeTeam !== prevActiveTeamRef.current) {
      prevActiveTeamRef.current = state.activeTeam;
      setPendingTargetId(null);
      setMoveUndoState(null);
      if (!skipHandoffPopups) {
        setHandoffPending(true);
      }
      const focusTarget =
        state.fighters.find((f) => f.id === state.selectedFighterId) ||
        state.fighters.find(
          (f) => f.team === state.activeTeam && !f.activated && f.condition !== 'out_of_action'
        );
      if (focusTarget) {
        engineRef.current?.setCameraPreset('focus', {
          x: focusTarget.x,
          z: focusTarget.z,
          elevation: focusTarget.elevation,
        });
      }
    }
  }, [isHotSeat, state.phase, state.activeTeam, state.status, state.selectedFighterId, state.fighters, skipHandoffPopups]);

  // --- HANDLERS FROM 3D CANVAS ---
  const handleSelectFighter = useCallback((fighterId: string) => {
    const s = stateRef.current;
    if (s.status !== 'active') return;

    const tapped = s.fighters.find((f) => f.id === fighterId);
    if (!tapped || tapped.condition === 'out_of_action') return;

    // Pre-Battle Deployment Phase: select friendly fighters to reposition
    if (s.phase === 'deploy') {
      if (s.playMode !== 'hotseat' && tapped.team !== 'player') return;
      soundFX.playClick();
      setState((currState) => ({ ...currState, selectedFighterId: tapped.id }));
      return;
    }

    if (s.playMode !== 'hotseat' && s.activeTeam !== 'player') return;

    // Underdog Tactics Card targeting an enemy (Click!)
    if (s.actionMode === 'card_enemy' && s.pendingCardId && tapped.team !== s.activeTeam) {
      soundFX.playClick();
      soundFX.playDiceClatter();
      setPendingTargetId(null);
      setMoveUndoState(null);
      setState((currState) => playUnderdogCard(currState, currState.pendingCardId!, tapped.id));
      return;
    }

    const current = s.fighters.find((f) => f.id === s.selectedFighterId);

    // Wyrd Psychic Power targeting an enemy
    if (
      current &&
      current.team === s.activeTeam &&
      !current.activated &&
      s.actionMode === 'wyrd' &&
      s.pendingWyrdPower &&
      tapped.team !== s.activeTeam
    ) {
      const power = WYRD_POWERS[s.pendingWyrdPower];
      if (power && tileDistance(current.x, current.z, tapped.x, tapped.z) <= power.rangeTiles + 0.35) {
        soundFX.playWeapon('web');
        soundFX.playDiceClatter();
        setPendingTargetId(null);
        setMoveUndoState(null);
        setState((currState) =>
          executeWyrdPower(currState, current.id, currState.pendingWyrdPower!, tapped.id)
        );
        return;
      }
    }

    // If tapping an opposing fighter while active team's fighter is in Shoot, Charge, or Fight mode
    if (
      current &&
      current.team === s.activeTeam &&
      tapped.team !== current.team &&
      !current.activated
    ) {
      if (s.actionMode === 'shoot') {
        const w =
          current.weapons.find((wp) => wp.id === current.selectedWeaponId) ||
          current.weapons[0];
        const evalRes = evaluateShot(s, current, tapped, w);
        setPendingTargetId((prev) => {
          if (prev === tapped.id && evalRes.canShoot) {
            soundFX.playWeapon(w.visualType);
            soundFX.playDiceClatter();
            setMoveUndoState(null);
            setState((currState) => executeShoot(currState, current.id, tapped.id));
            return null;
          }
          soundFX.playClick();
          return tapped.id;
        });
        return;
      }

      if (s.actionMode === 'charge') {
        const opts = getChargeTargets(s, current);
        const match = opts.find((o) => o.target.id === tapped.id);
        if (match) {
          const chargeReach = getReachableTiles(s, current, 3);
          const chargePath = chargeReach.find((r) =>
            coordsMatch(r.x, r.z, match.landingTile.x, match.landingTile.z)
          );
          if (chargePath?.path && chargePath.path.length >= 2) {
            engineRef.current?.enqueueFighterPath(
              current.id,
              chargePath.path.map((pt) => ({
                x: pt.x,
                z: pt.z,
                elevation: getTile(s.arena, pt.x, pt.z)?.elevation ?? current.elevation,
              })),
              true
            );
            engineRef.current?.setCameraTrackFighter(current.id);
          }
          soundFX.playWeapon('heavyaxe');
          soundFX.playDiceClatter();
          setPendingTargetId(null);
          setMoveUndoState(null);
          setState((currState) =>
            executeCharge(currState, current.id, tapped.id, match.landingTile.x, match.landingTile.z)
          );
          return;
        }
      }

      if (s.actionMode === 'fight') {
        const opts = getFightTargets(s, current);
        const match = opts.find((o) => o.target.id === tapped.id);
        if (match) {
          soundFX.playWeapon('blade');
          soundFX.playDiceClatter();
          setPendingTargetId(null);
          setMoveUndoState(null);
          setState((currState) => executeFight(currState, current.id, tapped.id));
          return;
        }
      }
    }

    // Otherwise select tapped fighter (friendly or inspect enemy threat)
    soundFX.playClick();
    setPendingTargetId(null);
    setPendingMoveTile(null);
    setState((currState) => ({
      ...currState,
      selectedFighterId: tapped.id,
      actionMode: 'select',
      pendingCardId: null,
    }));
  }, []);

  const commitMoveTo = useCallback((x: number, z: number) => {
    const s = stateRef.current;
    const current = s.fighters.find((f) => f.id === s.selectedFighterId);
    if (!current || current.team !== s.activeTeam || current.activated) return;
    const reach = getReachableTiles(s, current);
    const match = reach.find((r) => coordsMatch(r.x, r.z, x, z));
    if (!match) return;

    if (match.path && match.path.length >= 2) {
      const waypoints = match.path.map((pt) => {
        const t = getTile(s.arena, pt.x, pt.z);
        return { x: pt.x, z: pt.z, elevation: t?.elevation ?? current.elevation };
      });
      engineRef.current?.enqueueFighterPath(current.id, waypoints);
    }

    soundFX.playMove();
    setPendingTargetId(null);
    setPendingMoveTile(null);
    setHoverTile(null);
    setMoveUndoState(s);
    setState((currState) => executeMove(currState, current.id, match.x, match.z));
  }, []);

  const handleTapTile = useCallback(
    (x: number, z: number) => {
      const s = stateRef.current;
      if (s.status !== 'active') return;

      // Pre-Battle Deployment repositioning (integer tile zones)
      if (s.phase === 'deploy') {
        const current = s.fighters.find((f) => f.id === s.selectedFighterId);
        if (!current) return;
        if (s.playMode !== 'hotseat' && current.team !== 'player') return;
        const ix = Math.round(x);
        const iz = Math.round(z);
        const valid = getValidDeployTilesForFighter(s, current);
        if (valid.some((v) => v.x === ix && v.z === iz)) {
          soundFX.playMove();
          setState((currState) => repositionDeployedFighter(currState, current.id, ix, iz));
        }
        return;
      }

      if (s.playMode !== 'hotseat' && s.activeTeam !== 'player') return;

      const current = s.fighters.find((f) => f.id === s.selectedFighterId);
      if (!current || current.team !== s.activeTeam || current.activated) return;

      if (
        s.actionMode === 'move' &&
        (current.condition === 'standing' || current.condition === 'seriously_injured')
      ) {
        const reach = getReachableTiles(s, current);
        let match = reach.find((r) => coordsMatch(r.x, r.z, x, z));
        if (!match) {
          let bestDist = 0.37;
          for (let i = 0; i < reach.length; i++) {
            const d = Math.hypot(reach[i].x - x, reach[i].z - z);
            if (d < bestDist) {
              bestDist = d;
              match = reach[i];
            }
          }
        }
        if (match) {
          const prevPending = pendingMoveTileRef.current;
          if (prevPending && coordsMatch(prevPending.x, prevPending.z, match.x, match.z)) {
            commitMoveTo(match.x, match.z);
          } else {
            soundFX.playClick();
            setPendingMoveTile({ x: match.x, z: match.z });
          }
        } else {
          setPendingMoveTile(null);
        }
        return;
      }

      if (s.actionMode === 'smoke' && current.condition === 'standing') {
        const ix = Math.round(x);
        const iz = Math.round(z);
        if (tileDistance(current.x, current.z, ix, iz) <= 5.2) {
          soundFX.playClick();
          setPendingTargetId(null);
          setPendingMoveTile(null);
          setMoveUndoState(null);
          setState((currState) => executeThrowSmoke(currState, current.id, ix, iz));
        }
      }
    },
    [commitMoveTo]
  );

  const handleHoverTile = useCallback((x: number | null, z: number | null) => {
    setHoverTile(x !== null && z !== null ? { x, z } : null);
  }, []);

  const handleInspectFighter = useCallback(
    (fighterId: string) => {
      const s = stateRef.current;
      const fighter = s.fighters.find((f) => f.id === fighterId);
      if (!fighter) return;
      soundFX.playClick();
      const tile = getTile(s.arena, fighter.x, fighter.z);
      openReminder(getFighterInspectionReminder(fighter, tile));
    },
    [openReminder]
  );

  const handleInspectTile = useCallback(
    (x: number, z: number) => {
      const s = stateRef.current;
      const tile = getTile(s.arena, x, z);
      if (!tile) return;
      soundFX.playClick();
      openReminder(getBattlefieldTileReminder(tile, s));
    },
    [openReminder]
  );

  // --- MOUNT THREE.JS ENGINE ONCE ---
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new NecromundaEngine(mount, initialState.arena, {
      onSelectFighter: handleSelectFighter,
      onTapTile: handleTapTile,
      onHoverTile: handleHoverTile,
      onInspectFighter: handleInspectFighter,
      onInspectTile: handleInspectTile,
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [
    initialState.arena,
    handleSelectFighter,
    handleTapTile,
    handleHoverTile,
    handleInspectFighter,
    handleInspectTile,
  ]);

  useEffect(() => {
    engineRef.current?.setInspectMode(inspectMode);
  }, [inspectMode]);

  useEffect(() => {
    engineRef.current?.setLightingScale(lightingScale);
  }, [lightingScale]);

  useEffect(() => {
    engineRef.current?.setAnimSpeed(aiSpeed);
  }, [aiSpeed]);

  // --- SYNC FIGHTERS, WORLD PROPS, HIGHLIGHTS, ENEMY THREAT & 3D LOS/BLAST PREVIEW ---
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.syncFighters(state.fighters, state.selectedFighterId);
    engine.syncWorldProps(state);
    engine.setEnvironmentLighting(Boolean(state.pitchBlack), (state.ashStormRounds || 0) > 0);

    const highlights: HighlightTileSpec[] = [];
    // Base layer: optional Global Enemy Threat & Overwatch killzones
    if (globalEnemyThreat) {
      if (showGlobalThreat) {
        globalEnemyThreat.threatTiles.forEach((t) =>
          highlights.push({ x: t.x, z: t.z, kind: 'threat' })
        );
      }
      globalEnemyThreat.overwatchTiles.forEach((t) =>
        highlights.push({ x: t.x, z: t.z, kind: 'overwatch' })
      );
    }

    if (isDeployPhase) {
      deployTiles.forEach((d) => highlights.push({ x: d.x, z: d.z, kind: 'deploy' }));
    } else if (state.actionMode === 'move') {
      // Deduplicate quarter-inch reachable points to their underlying floor tiles for clean highlighting
      const moveFloorKeys = new Set<string>();
      reachableTiles.forEach((r) => {
        const ix = Math.round(r.x);
        const iz = Math.round(r.z);
        const fKey = `${ix},${iz}`;
        if (moveFloorKeys.has(fKey)) return;
        moveFloorKeys.add(fKey);
        const tile = getTile(state.arena, ix, iz);
        const elev = tile?.elevation ?? 0;
        const kind: HighlightTileSpec['kind'] =
          elev >= 2 ? 'move_elev2' : elev === 1 ? 'move_elev1' : 'move';
        highlights.push({ x: ix, z: iz, kind });
      });
      // Re-emphasize Overwatch traps on top of move tiles so danger stays unmistakable
      if (globalEnemyThreat) {
        globalEnemyThreat.overwatchTiles.forEach((t) => {
          if (moveFloorKeys.has(`${t.x},${t.z}`)) {
            highlights.push({ x: t.x, z: t.z, kind: 'overwatch' });
          }
        });
      }
    } else if (state.actionMode === 'smoke') {
      smokeTiles.forEach((t) => highlights.push({ x: t.x, z: t.z, kind: 'smoke' }));
    } else if (state.actionMode === 'card_enemy') {
      state.fighters
        .filter((f) => f.team !== state.activeTeam && f.condition !== 'out_of_action')
        .forEach((e) => highlights.push({ x: e.x, z: e.z, kind: 'target' }));
    } else if (state.actionMode === 'wyrd') {
      wyrdTargets.forEach((e) => highlights.push({ x: e.x, z: e.z, kind: 'target' }));
    } else if (state.actionMode === 'shoot') {
      validShootTargets.forEach((v) =>
        highlights.push({ x: v.enemy.x, z: v.enemy.z, kind: 'target' })
      );
      if (pendingShotPreview && pendingShotPreview.evalShot.splashVictimIds.length > 0) {
        pendingShotPreview.evalShot.splashVictimIds.forEach((vid) => {
          const victim = state.fighters.find((f) => f.id === vid);
          if (victim) highlights.push({ x: victim.x, z: victim.z, kind: 'blast' });
        });
      }
    } else if (state.actionMode === 'charge') {
      chargeTargets.forEach((c) => {
        highlights.push({ x: c.landingTile.x, z: c.landingTile.z, kind: 'charge' });
        highlights.push({ x: c.target.x, z: c.target.z, kind: 'target' });
      });
    } else if (state.actionMode === 'fight') {
      fightTargets.forEach((f) => {
        highlights.push({ x: f.target.x, z: f.target.z, kind: 'target' });
      });
    } else if (inspectedEnemyThreat) {
      inspectedEnemyThreat.rangeTiles.forEach((t) =>
        highlights.push({ x: t.x, z: t.z, kind: 'threat' })
      );
      inspectedEnemyThreat.moveTiles.forEach((t) =>
        highlights.push({ x: t.x, z: t.z, kind: 'charge' })
      );
    } else if (isPlayerControl && state.actionMode === 'select') {
      adjacentDoors.forEach((d) => highlights.push({ x: d.x, z: d.z, kind: 'interact' }));
      if (interactableObjective) {
        highlights.push({ x: interactableObjective.x, z: interactableObjective.z, kind: 'interact' });
      }
      if (canAttackCoreNow && state.generatorTarget) {
        highlights.push({
          x: state.generatorTarget.x,
          z: state.generatorTarget.z,
          kind: 'target',
        });
      }
    }
    engine.setHighlights(highlights);

    // 3D Line-of-Sight Laser, Blast/Template Footprint, Move Path Preview & Target Head Tracking
    let losSpec: LosPreviewSpec | null = null;
    let areaSpec: AreaPreviewSpec | null = null;
    let movePathSpec: MovePathPreviewSpec | null = null;

    if (
      state.actionMode === 'shoot' &&
      isPlayerControl &&
      selectedFighter &&
      selectedWeapon &&
      pendingShotPreview
    ) {
      const ev = pendingShotPreview.evalShot;
      const status: LosPreviewSpec['status'] = !ev.canShoot
        ? 'blocked'
        : ev.coverPenalty < 0
        ? 'cover'
        : 'clear';
      losSpec = {
        from: {
          x: selectedFighter.x,
          z: selectedFighter.z,
          elevation: selectedFighter.elevation,
        },
        to: {
          x: pendingShotPreview.enemy.x,
          z: pendingShotPreview.enemy.z,
          elevation: pendingShotPreview.enemy.elevation,
        },
        status,
        blockerPoint: ev.blockerPoint,
      };
      if (ev.canShoot && (selectedWeapon.traits.includes('Blast') || ev.isTemplate)) {
        areaSpec = {
          kind: selectedWeapon.traits.includes('Blast') ? 'blast' : 'template',
          from: losSpec.from,
          to: losSpec.to,
          color: selectedWeapon.visualType === 'web' ? 0x2dd4bf : 0xf97316,
        };
      }
      engine.setLookTarget(selectedFighter.id, losSpec.to);
    } else {
      engine.setLookTarget(null, null);
    }

    if (
      state.actionMode === 'move' &&
      isPlayerControl &&
      selectedFighter &&
      activeMoveReachTile &&
      movePreviewTactics
    ) {
      if (activeMoveReachTile.path && activeMoveReachTile.path.length >= 2) {
        movePathSpec = {
          waypoints: activeMoveReachTile.path.map((pt) => {
            const tile = getTile(state.arena, pt.x, pt.z);
            return { x: pt.x, z: pt.z, elevation: tile?.elevation ?? selectedFighter.elevation };
          }),
          safety: movePreviewTactics.rating,
        };
      }
    }

    engine.setTacticalPreview(losSpec, areaSpec, movePathSpec);
  }, [
    state,
    isDeployPhase,
    deployTiles,
    reachableTiles,
    smokeTiles,
    validShootTargets,
    chargeTargets,
    fightTargets,
    adjacentDoors,
    interactableObjective,
    canAttackCoreNow,
    inspectedEnemyThreat,
    pendingShotPreview,
    isPlayerControl,
    selectedFighter,
    selectedWeapon,
    wyrdTargets,
    globalEnemyThreat,
    showGlobalThreat,
    activeMoveReachTile,
    movePreviewTactics,
  ]);

  // --- TRIGGER VFX & AUDIO ON COMBAT EVENTS ---
  const lastVfxIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (state.lastVfx && state.lastVfx.id !== lastVfxIdRef.current) {
      lastVfxIdRef.current = state.lastVfx.id;
      engineRef.current?.spawnVfx(state.lastVfx);
      if (state.lastVfx.type === 'ooa') soundFX.playHit(true);
    }
  }, [state.lastVfx]);

  // Victory chime
  useEffect(() => {
    if (state.status !== 'active') soundFX.playVictory();
  }, [state.status]);

  // --- WATCHABLE ACTION-AWARE RIVAL AI TURN DIRECTOR (SOLO MODE) ---
  useEffect(() => {
    if (
      isHotSeat ||
      state.status !== 'active' ||
      state.phase !== 'battle' ||
      state.activeTeam !== 'enemy'
    ) {
      aiLastActorIdRef.current = null;
      setActiveAiSpotlight(null);
      return;
    }

    let cancelled = false;
    let timerId = 0;
    let waitingForWalkFinish = false;
    const fast = aiSpeed === 2;

    const schedule = (ms: number, fn: () => void) => {
      window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        if (!cancelled) fn();
      }, ms);
    };

    const runDirectorStep = () => {
      if (cancelled) return;
      const curr = stateRef.current;
      if (curr.status !== 'active' || curr.phase !== 'battle' || curr.activeTeam !== 'enemy') {
        return;
      }

      // 1. Never cut off a miniature mid-walk — wait until spline movement finishes cleanly
      if (engineRef.current?.isAnyFighterMoving()) {
        waitingForWalkFinish = true;
        schedule(120, runDirectorStep);
        return;
      }
      if (waitingForWalkFinish) {
        waitingForWalkFinish = false;
        // Brief settle/aim beat after arriving before firing or ending activation
        schedule(fast ? 180 : 480, runDirectorStep);
        return;
      }

      // 2. Activation spotlight beat when a new enemy fighter takes the stage
      const readyEnemies = curr.fighters.filter(
        (f) => f.team === 'enemy' && f.condition !== 'out_of_action' && !f.activated
      );
      const nextActor =
        readyEnemies.find((f) => f.id === curr.selectedFighterId) || readyEnemies[0] || null;

      if (nextActor && aiLastActorIdRef.current !== nextActor.id) {
        aiLastActorIdRef.current = nextActor.id;
        setActiveAiSpotlight({
          name: nextActor.name,
          role: nextActor.role,
          actionLabel: 'Activating…',
        });
        engineRef.current?.focusOnWorldTile(nextActor.x, nextActor.z, nextActor.elevation);
        schedule(fast ? 300 : 800, runDirectorStep);
        return;
      }

      // 3. Execute exactly one AI action step and pace camera + audio + hold time around it
      const next = runAiActivationStep(curr);
      const newVfx = next.lastVfx && next.lastVfx.id !== curr.lastVfx?.id ? next.lastVfx : null;

      const movedEnemy = next.fighters.find((nf) => {
        if (nf.team !== 'enemy') return false;
        const prev = curr.fighters.find((pf) => pf.id === nf.id);
        return prev && (prev.x !== nf.x || prev.z !== nf.z);
      });

      const isChargeMove = Boolean(movedEnemy && newVfx && newVfx.type === 'melee');
      let pathCostInches = 2;

      if (movedEnemy) {
        const prevEnemy = curr.fighters.find((pf) => pf.id === movedEnemy.id);
        if (prevEnemy) {
          let reach = getReachableTiles(curr, prevEnemy);
          let pathTile = reach.find((r) => coordsMatch(r.x, r.z, movedEnemy.x, movedEnemy.z));
          if (!pathTile) {
            reach = getReachableTiles(curr, prevEnemy, 3);
            pathTile = reach.find((r) => coordsMatch(r.x, r.z, movedEnemy.x, movedEnemy.z));
          }
          if (pathTile?.path && pathTile.path.length >= 2) {
            pathCostInches = Math.max(1, pathTile.cost);
            engineRef.current?.enqueueFighterPath(
              movedEnemy.id,
              pathTile.path.map((pt) => ({
                x: pt.x,
                z: pt.z,
                elevation: getTile(curr.arena, pt.x, pt.z)?.elevation ?? prevEnemy.elevation,
              })),
              isChargeMove
            );
          } else {
            pathCostInches = Math.max(1, tileDistance(prevEnemy.x, prevEnemy.z, movedEnemy.x, movedEnemy.z));
            engineRef.current?.enqueueFighterPath(
              movedEnemy.id,
              [
                { x: prevEnemy.x, z: prevEnemy.z, elevation: prevEnemy.elevation },
                { x: movedEnemy.x, z: movedEnemy.z, elevation: movedEnemy.elevation },
              ],
              isChargeMove
            );
          }
          engineRef.current?.setCameraTrackFighter(movedEnemy.id);
        }
      } else if (newVfx) {
        engineRef.current?.focusActionSpan(
          { x: newVfx.from.x, z: newVfx.from.z, elevation: newVfx.from.y },
          { x: newVfx.to.x, z: newVfx.to.z, elevation: newVfx.to.y }
        );
      } else if (nextActor) {
        engineRef.current?.focusOnWorldTile(nextActor.x, nextActor.z, nextActor.elevation);
      }

      if (newVfx) {
        soundFX.playWeapon(
          newVfx.weaponVisual || (newVfx.type === 'melee' ? 'heavyaxe' : 'bolter')
        );
      } else if (movedEnemy) {
        soundFX.playMove();
      } else {
        soundFX.playClick();
      }

      const headline = next.logs[0]?.headline || 'Acting…';
      if (nextActor) {
        setActiveAiSpotlight({
          name: nextActor.name,
          role: nextActor.role,
          actionLabel: headline,
        });
      }

      setState(next);

      if (next.status !== 'active' || next.activeTeam !== 'enemy') {
        return;
      }

      // 4. Action-aware watch duration so every move, shot, blast, and callout reads clearly
      let nextDelay: number;
      if (newVfx) {
        const isBigSpectacle =
          newVfx.type === 'ooa' ||
          newVfx.type === 'explosion' ||
          Boolean(newVfx.isBlast) ||
          Boolean(newVfx.isTemplate) ||
          Boolean(newVfx.isBlaze);
        if (movedEnemy) {
          nextDelay = fast ? 720 : 1850;
        } else if (isBigSpectacle) {
          nextDelay = fast ? 760 : 1900;
        } else {
          nextDelay = fast ? 580 : 1480;
        }
      } else if (movedEnemy) {
        // Give the spline walk a head start; loop also waits until isAnyFighterMoving() clears
        nextDelay = fast
          ? Math.max(380, Math.round(pathCostInches * 150))
          : Math.max(850, Math.round(pathCostInches * 320));
        waitingForWalkFinish = true;
      } else {
        nextDelay = fast ? 360 : 940;
      }

      schedule(nextDelay, runDirectorStep);
    };

    // Initial breather when enemy turn starts so player notices handoff
    schedule(fast ? 260 : 540, runDirectorStep);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [isHotSeat, state.status, state.phase, state.activeTeam, aiSpeed]);

  // --- ACTION HANDLERS ---
  const setMode = (mode: SkirmishState['actionMode']) => {
    soundFX.playClick();
    setPendingTargetId(null);
    setPendingMoveTile(null);
    setState((s) => ({ ...s, actionMode: s.actionMode === mode ? 'select' : mode }));
  };

  const handleConfirmFire = (targetId: string) => {
    if (!selectedFighter || !selectedWeapon) return;
    soundFX.playWeapon(selectedWeapon.visualType);
    soundFX.playDiceClatter();
    setPendingTargetId(null);
    setMoveUndoState(null);
    setState((s) => executeShoot(s, selectedFighter.id, targetId));
  };

  const handleConfirmCharge = (target: SkirmishFighter, lx: number, lz: number) => {
    if (!selectedFighter) return;
    const curr = stateRef.current;
    const chargeReach = getReachableTiles(curr, selectedFighter, 3);
    const chargePath = chargeReach.find((r) => coordsMatch(r.x, r.z, lx, lz));
    if (chargePath?.path && chargePath.path.length >= 2) {
      engineRef.current?.enqueueFighterPath(
        selectedFighter.id,
        chargePath.path.map((pt) => ({
          x: pt.x,
          z: pt.z,
          elevation: getTile(curr.arena, pt.x, pt.z)?.elevation ?? selectedFighter.elevation,
        })),
        true
      );
      engineRef.current?.setCameraTrackFighter(selectedFighter.id);
    }
    soundFX.playWeapon('heavyaxe');
    soundFX.playDiceClatter();
    setPendingTargetId(null);
    setMoveUndoState(null);
    setState((s) => executeCharge(s, selectedFighter.id, target.id, lx, lz));
  };

  const handleConfirmFight = (target: SkirmishFighter) => {
    if (!selectedFighter) return;
    soundFX.playWeapon('blade');
    soundFX.playDiceClatter();
    setPendingTargetId(null);
    setMoveUndoState(null);
    setState((s) => executeFight(s, selectedFighter.id, target.id));
  };

  const handleStandUp = () => {
    if (!selectedFighter) return;
    soundFX.playClick();
    setMoveUndoState(null);
    setState((s) => executeStandUp(s, selectedFighter.id));
  };

  const handleReload = () => {
    if (!selectedFighter) return;
    soundFX.playClick();
    soundFX.playDiceClatter();
    setMoveUndoState(null);
    setState((s) => executeReload(s, selectedFighter.id));
  };

  const handleDouseFire = () => {
    if (!selectedFighter) return;
    soundFX.playClick();
    setMoveUndoState(null);
    setState((s) => executeDouseFire(s, selectedFighter.id));
  };

  const handleAim = () => {
    if (!selectedFighter) return;
    soundFX.playClick();
    setMoveUndoState(null);
    setState((s) => executeAim(s, selectedFighter.id));
  };

  const handleEndActivation = () => {
    if (!selectedFighter) return;
    soundFX.playClick();
    setPendingTargetId(null);
    setMoveUndoState(null);
    setState((s) => executeEndActivation(s, selectedFighter.id));
  };

  const handleOverwatch = () => {
    if (!selectedFighter) return;
    soundFX.playClick();
    setPendingTargetId(null);
    setMoveUndoState(null);
    setState((s) => executeOverwatch(s, selectedFighter.id));
  };

  const handleGroupActivation = () => {
    if (!selectedFighter) return;
    soundFX.playClick();
    setMoveUndoState(null);
    setState((s) => startGroupActivation(s, selectedFighter.id));
  };

  const handleCoupDeGrace = (targetId: string) => {
    if (!selectedFighter) return;
    soundFX.playWeapon('blade');
    soundFX.playHit(true);
    setPendingTargetId(null);
    setMoveUndoState(null);
    setState((s) => executeCoupDeGrace(s, selectedFighter.id, targetId));
  };

  const handleToggleDoor = (dx: number, dz: number) => {
    if (!selectedFighter) return;
    soundFX.playClick();
    setPendingTargetId(null);
    setMoveUndoState(null);
    setState((s) => executeToggleDoor(s, selectedFighter.id, dx, dz));
  };

  const handleInteractObjective = () => {
    if (!selectedFighter) return;
    soundFX.playClick();
    setPendingTargetId(null);
    setMoveUndoState(null);
    setState((s) => executeInteractObjective(s, selectedFighter.id));
  };

  const handleAttackGenerator = () => {
    if (!selectedFighter) return;
    soundFX.playWeapon(selectedWeapon?.visualType || 'bolter');
    soundFX.playDiceClatter();
    setPendingTargetId(null);
    setMoveUndoState(null);
    setState((s) => executeAttackGenerator(s, selectedFighter.id));
  };

  const handlePlayUnderdogCard = (cardId: TacticsCardId) => {
    const card = UNDERDOG_TACTICS_CARDS[cardId];
    if (!card) return;
    soundFX.playClick();
    if (card.targetMode === 'enemy') {
      setPendingTargetId(null);
      setState((s) => ({
        ...s,
        actionMode: s.actionMode === 'card_enemy' && s.pendingCardId === cardId ? 'select' : 'card_enemy',
        pendingCardId: s.actionMode === 'card_enemy' && s.pendingCardId === cardId ? null : cardId,
      }));
      return;
    }
    setMoveUndoState(null);
    setState((s) => playUnderdogCard(s, cardId));
  };

  const handleRetreat = () => {
    if (!selectedFighter) return;
    soundFX.playMove();
    soundFX.playDiceClatter();
    setPendingTargetId(null);
    setMoveUndoState(null);
    setState((s) => executeRetreat(s, selectedFighter.id));
  };

  const handleAssistRecovery = (allyId: string) => {
    if (!selectedFighter) return;
    soundFX.playClick();
    setPendingTargetId(null);
    setMoveUndoState(null);
    setState((s) => executeAssistRecovery(s, selectedFighter.id, allyId));
  };

  const handleStimmSlug = () => {
    if (!selectedFighter) return;
    soundFX.playClick();
    setMoveUndoState(null);
    setState((s) => executeUseStimmSlug(s, selectedFighter.id));
  };

  const handleWyrdPower = (powerId: WyrdPowerId) => {
    if (!selectedFighter) return;
    const power = WYRD_POWERS[powerId];
    if (!power) return;
    soundFX.playClick();
    if (power.targetMode === 'self') {
      soundFX.playDiceClatter();
      setPendingTargetId(null);
      setMoveUndoState(null);
      setState((s) => executeWyrdPower(s, selectedFighter.id, powerId));
      return;
    }
    setPendingTargetId(null);
    setState((s) => ({
      ...s,
      actionMode: s.actionMode === 'wyrd' && s.pendingWyrdPower === powerId ? 'select' : 'wyrd',
      pendingWyrdPower:
        s.actionMode === 'wyrd' && s.pendingWyrdPower === powerId ? null : powerId,
    }));
  };

  const handleCawdorFaithAct = (actId: FaithActId) => {
    if (!selectedFighter) return;
    soundFX.playClick();
    soundFX.playDiceClatter();
    setMoveUndoState(null);
    setState((s) => executeCawdorFaithAct(s, selectedFighter.id, actId));
  };

  const handleSummonAshStorm = () => {
    if (!selectedFighter) return;
    soundFX.playClick();
    soundFX.playDiceClatter();
    setMoveUndoState(null);
    setState((s) => executeSummonAshStorm(s, selectedFighter.id));
  };

  const handleShootBarrel = (bx: number, bz: number) => {
    if (!selectedFighter) return;
    soundFX.playWeapon('flamer');
    soundFX.playDiceClatter();
    setPendingTargetId(null);
    setMoveUndoState(null);
    setState((s) => executeShootBarrel(s, selectedFighter.id, bx, bz));
  };

  const handleBrokenFlee = () => {
    if (!selectedFighter) return;
    soundFX.playMove();
    setPendingTargetId(null);
    setMoveUndoState(null);
    setState((s) => executeBrokenFlee(s, selectedFighter.id));
  };

  const handleVoluntaryBottle = () => {
    soundFX.playDiceClatter();
    setPendingTargetId(null);
    setMoveUndoState(null);
    setState((s) => executeVoluntaryBottle(s, s.activeTeam));
  };

  const handleSwapReserve = (reserveSourceId: string) => {
    if (!selectedFighter || selectedFighter.team !== 'player') return;
    soundFX.playClick();
    setState((s) => swapDeployedFighter(s, selectedFighter.id, reserveSourceId));
  };

  const handleConfirmDeployment = () => {
    soundFX.playClick();
    setState((s) => confirmDeployment(s));
    if (isHotSeat && !skipHandoffPopups) {
      setHandoffPending(true);
    }
  };

  const handleUndoMove = () => {
    if (!moveUndoState) return;
    soundFX.playClick();
    setPendingTargetId(null);
    setPendingMoveTile(null);
    if (selectedFighter) {
      engineRef.current?.clearFighterPath(selectedFighter.id);
    }
    setState(moveUndoState);
    setMoveUndoState(null);
  };

  const handleCycleReadyFighter = (delta: 1 | -1) => {
    if (readyActiveTeamFighters.length === 0) return;
    soundFX.playClick();
    setPendingTargetId(null);
    setPendingMoveTile(null);
    const currIdx = readyActiveTeamFighters.findIndex((f) => f.id === state.selectedFighterId);
    const nextIdx =
      currIdx === -1
        ? 0
        : (currIdx + delta + readyActiveTeamFighters.length) % readyActiveTeamFighters.length;
    const nextF = readyActiveTeamFighters[nextIdx];
    setState((s) => ({ ...s, selectedFighterId: nextF.id, actionMode: 'select' }));
    engineRef.current?.focusOnWorldTile(nextF.x, nextF.z, nextF.elevation);
  };

  const handleSwitchWeapon = (weaponId: string) => {
    if (!selectedFighter) return;
    soundFX.playClick();
    setPendingTargetId(null);
    setState((s) => ({
      ...s,
      fighters: s.fighters.map((f) =>
        f.id === selectedFighter.id ? { ...f, selectedWeaponId: weaponId } : f
      ),
    }));
  };

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    soundFX.enabled = next;
  };

  const togglePlates = () => {
    const next = !showPlates;
    setShowPlates(next);
    engineRef.current?.setShowPlates(next);
  };

  const playerAliveCount = state.fighters.filter(
    (f) => f.team === 'player' && f.condition !== 'out_of_action'
  ).length;
  const enemyAliveCount = state.fighters.filter(
    (f) => f.team === 'enemy' && f.condition !== 'out_of_action'
  ).length;

  const readyActiveTeamFighters = state.fighters.filter(
    (f) => f.team === state.activeTeam && !f.activated && f.condition !== 'out_of_action'
  );

  const activeTeamHouseId =
    state.activeTeam === 'player' ? state.playerHouseId : state.enemyHouseId;
  const activeTeamGangName =
    state.activeTeam === 'player' ? state.playerGangName : state.enemyGangName;
  const activePlayerLabel = state.activeTeam === 'player' ? 'Player 1' : 'Player 2';

  const winnerName =
    state.status === 'victory' ? state.playerGangName : state.enemyGangName;

  const latestLog = state.logs[0];

  return (
    <div className="relative w-full h-dvh overflow-hidden bg-[#0e1114] select-none">
      {/* Dedicated Isolated 3D WebGL Canvas Mount */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {/* Compact Single-Row Top HUD Strip (No backdrop-blur over WebGL) */}
      <header className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between gap-2 px-3 py-2 bg-[#0e1114]/94 border-b border-[#252f3b] pt-safe">
        <div className="flex items-center gap-2 min-w-0">
          {onOpenMenu && <AppNavMenuButton onOpen={onOpenMenu} compact />}
          <HouseCrest houseId={activeTeamHouseId} size={28} className="shrink-0" />
          <div className="min-w-0">
            <div className="font-display text-sm font-bold text-white truncate">
              {isHotSeat
                ? `${activePlayerLabel}: ${activeTeamGangName}`
                : `${state.territoryName} · ${BOOK_MISSIONS[state.arena.missionId]?.name || 'Skirmish'}`}
            </div>
            <div className="text-[11px] font-mono-tabular text-[#94a3b8] truncate">
              {isDeployPhase ? 'Deploy' : `Rd ${state.round}/${state.maxRounds}`} ·{' '}
              {state.arena.boardStyle === 'zone_mortalis' ? 'Zone Mortalis' : 'Sector Mechanicus'}
              {state.pitchBlack ? ' · Pitch Black (6")' : ''}
              {(state.ashStormRounds || 0) > 0 ? ` · Ash Storm (${state.ashStormRounds}rd)` : ''}
              {activeTeamHouseId === 'cawdor' && state.cawdorFaithDice
                ? ` · Faith ${state.cawdorFaithDice[state.activeTeam]}`
                : ''}{' '}
              · {HOUSES[state.playerHouseId].shortName} {playerAliveCount} vs {enemyAliveCount} {HOUSES[state.enemyHouseId].shortName}
              {state.generatorTarget ? ` · Core ${state.generatorTarget.wounds}/${state.generatorTarget.maxWounds}W` : ''}
              {state.arena.missionId === 'looters' ? ` · Loot ${state.lootExtracted.player}/2 - ${state.lootExtracted.enemy}/2` : ''}
              {state.arena.missionId === 'ambush' ? ` · Esc ${state.escapedFighters.player}/2` : ''}
              {state.groupActivationChain ? ` · Chain +${state.groupActivationChain.remaining}` : ''}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {(state.ashStormRounds || 0) > 0 && (
            <LongPressRule
              reminder={getStatusReminder('ash_storm')}
              className="hidden md:inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#3a230b] border border-[#d97706] text-[10px] font-semibold text-[#fde68a] whitespace-nowrap cursor-help"
            >
              <Wind className="w-3 h-3" />
              <span>Ash Storm ({state.ashStormRounds}rd)</span>
            </LongPressRule>
          )}
          {state.pitchBlack && (
            <LongPressRule
              reminder={getStatusReminder('pitch_black')}
              className="hidden md:inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#1e1b4b] border border-[#6366f1] text-[10px] font-semibold text-[#c7d2fe] whitespace-nowrap cursor-help"
            >
              <Moon className="w-3 h-3" />
              <span>Pitch Black</span>
            </LongPressRule>
          )}
          {isHumanTurn &&
            state.round >= 2 &&
            !(state.activeTeam === 'player' ? state.playerBottled : state.enemyBottled) && (
              <button
                onClick={handleVoluntaryBottle}
                title="Voluntarily Bottle Out (Round 2+): triggers Cool checks to withdraw your gang and save fighters"
                className="min-h-[40px] px-2.5 flex items-center gap-1 rounded-lg bg-[#241618] hover:bg-[#3a1f22] border border-[#7f1d1d] text-xs font-semibold text-[#fca5a5] transition-colors whitespace-nowrap"
              >
                <Flag className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Bottle Out</span>
              </button>
            )}
          {!isDeployPhase && (
            <button
              onClick={() => {
                soundFX.playClick();
                setShowGlobalThreat((v) => !v);
              }}
              aria-label="Toggle enemy threat and overwatch zones"
              title={
                showGlobalThreat
                  ? 'Hide Enemy Threat & Overwatch Zones'
                  : 'Show All Enemy Threat & Overwatch Zones'
              }
              className={`min-h-[40px] min-w-[40px] sm:px-2.5 flex items-center justify-center gap-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                showGlobalThreat
                  ? 'bg-[#e11d48] text-white'
                  : 'text-[#cbd5e1] hover:text-white hover:bg-[#1e2630]'
              }`}
            >
              <ShieldAlert className="w-4 h-4" />
              <span className="hidden md:inline">Threat</span>
            </button>
          )}
          {!isHotSeat && !isDeployPhase && (
            <button
              onClick={() => {
                soundFX.playClick();
                setAiSpeed((s) => (s === 1 ? 2 : 1));
              }}
              aria-label="Toggle enemy AI turn speed"
              title={aiSpeed === 2 ? 'AI Speed: Fast (2x)' : 'AI Speed: Normal (1x)'}
              className={`min-h-[40px] px-2 flex items-center justify-center rounded-lg text-[11px] font-mono-tabular font-bold transition-colors whitespace-nowrap ${
                aiSpeed === 2
                  ? 'bg-[#38bdf8] text-[#0b1320]'
                  : 'text-[#cbd5e1] hover:text-white hover:bg-[#1e2630]'
              }`}
            >
              {aiSpeed}x
            </button>
          )}
          <button
            onClick={() => {
              soundFX.playClick();
              setInspectMode((v) => !v);
            }}
            aria-label="Toggle inspect mode"
            title={
              inspectMode
                ? 'Exit Inspect Mode'
                : 'Inspect Mode: tap any fighter or battlefield element (or long-press anytime)'
            }
            className={`min-h-[40px] min-w-[40px] sm:px-2.5 flex items-center justify-center gap-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              inspectMode
                ? 'bg-[#e89b2d] text-[#0e1114]'
                : 'text-[#cbd5e1] hover:text-white hover:bg-[#1e2630]'
            }`}
          >
            <Search className="w-4 h-4" />
            <span className="hidden md:inline">Inspect</span>
          </button>
          <button
            onClick={() => {
              soundFX.playClick();
              setShowLightingPanel((v) => {
                const next = !v;
                if (next) setShowLog(false);
                return next;
              });
            }}
            aria-label="Map lighting"
            title="Adjust battlefield lighting scale"
            className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg transition-colors ${
              showLightingPanel
                ? 'bg-[#e89b2d] text-[#0e1114]'
                : 'text-[#cbd5e1] hover:text-white hover:bg-[#1e2630]'
            }`}
          >
            <Sun className="w-4 h-4" />
          </button>
          <button
            onClick={() => setShowRules(true)}
            aria-label="Rules reference"
            className="min-h-[40px] px-2.5 flex items-center gap-1 rounded-lg text-xs font-medium text-[#cbd5e1] hover:text-white hover:bg-[#1e2630] transition-colors whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4 text-[#e89b2d]" />
            <span className="hidden sm:inline">Rules</span>
          </button>
          <button
            onClick={togglePlates}
            aria-label="Toggle overhead plates"
            title={showPlates ? 'Hide fighter plates' : 'Show fighter plates'}
            className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg transition-colors ${
              showPlates ? 'text-[#e89b2d] hover:bg-[#1e2630]' : 'text-[#64748b] hover:bg-[#1e2630]'
            }`}
          >
            <Tag className="w-4 h-4" />
          </button>
          <button
            onClick={() =>
              setShowLog((v) => {
                const next = !v;
                if (next) setShowLightingPanel(false);
                return next;
              })
            }
            aria-label="Combat log"
            className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg transition-colors ${
              showLog ? 'bg-[#e89b2d] text-[#0e1114]' : 'text-[#cbd5e1] hover:bg-[#1e2630]'
            }`}
          >
            <ScrollText className="w-4 h-4" />
          </button>
          <button
            onClick={toggleSound}
            aria-label="Toggle sound"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#cbd5e1] hover:bg-[#1e2630] transition-colors"
          >
            {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            onClick={onExit}
            aria-label="Leave skirmish"
            className="min-h-[40px] px-2.5 flex items-center gap-1.5 rounded-lg text-xs font-medium text-[#cbd5e1] hover:text-white hover:bg-[#1e2630] transition-colors whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Leave</span>
          </button>
        </div>
      </header>

      {/* Compact Non-Intrusive Inspect Mode Banner */}
      {inspectMode && !handoffPending && (
        <div className="absolute top-[58px] left-1/2 -translate-x-1/2 z-20 max-w-[94vw]">
          <div className="px-3 py-1.5 rounded-lg bg-[#1d1710]/96 border border-[#e89b2d] flex items-center gap-2.5">
            <Search className="w-3.5 h-3.5 text-[#e89b2d] shrink-0" />
            <span className="text-xs font-semibold text-[#fef3c7] truncate">
              Inspect Mode: tap any fighter, cover, or terrain
            </span>
            <button
              onClick={() => {
                soundFX.playClick();
                setInspectMode(false);
              }}
              className="min-h-[30px] px-2.5 rounded bg-[#e89b2d] hover:bg-[#f2a93f] text-[#0e1114] text-[11px] font-bold whitespace-nowrap shrink-0"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Compact Dynamic Map Lighting Scale Popover (Solid surface, no backdrop-blur) */}
      {showLightingPanel && (
        <div className="absolute top-[58px] right-3 z-30 w-[min(300px,92vw)] rounded-xl bg-[#12171d]/96 border border-[#2a3440] p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Sun className="w-4 h-4 text-[#e89b2d]" />
              <span className="font-display text-xs font-bold text-white">Map Lighting</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono-tabular text-[#e89b2d] font-semibold">
                {Math.round(lightingScale * 100)}%
              </span>
              <button
                onClick={() => setShowLightingPanel(false)}
                className="text-xs text-[#94a3b8] hover:text-white px-1.5 py-0.5"
              >
                Close
              </button>
            </div>
          </div>

          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(lightingScale * 100)}
            onChange={(e) => setLightingScale(Number(e.target.value) / 100)}
            aria-label="Map lighting intensity"
            className="w-full h-8 accent-[#e89b2d] cursor-pointer"
          />

          <div className="grid grid-cols-3 gap-1.5">
            {[
              { label: 'Dark', value: 0 },
              { label: 'Standard', value: 0.6 },
              { label: 'Bright', value: 1 },
            ].map((preset) => {
              const active = Math.abs(lightingScale - preset.value) < 0.06;
              return (
                <button
                  key={preset.label}
                  onClick={() => {
                    soundFX.playClick();
                    setLightingScale(preset.value);
                  }}
                  className={`min-h-[38px] rounded-lg text-xs font-semibold border transition-colors ${
                    active
                      ? 'bg-[#e89b2d] border-[#fde68a] text-[#0e1114]'
                      : 'bg-[#1a222c] hover:bg-[#24303e] border-[#2c3846] text-[#cbd5e1]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <p className="text-[11px] text-[#94a3b8] leading-snug">
            Full dark preserves silhouette rim lighting. Zooming out automatically lifts haze and fill so overview angles stay clear.
          </p>
        </div>
      )}

      {/* Visual Dice Roll Breakdown & Rival Activation Spotlight Tray */}
      {(latestLog || activeAiSpotlight) && !showLog && !showLightingPanel && !inspectMode && !handoffPending && (
        <div className="absolute top-[58px] left-1/2 -translate-x-1/2 z-10 max-w-[94vw] sm:max-w-xl pointer-events-none">
          <div
            className={`px-3.5 py-1.5 rounded-lg bg-[#12171d]/95 border text-center space-y-1 ${
              !isHotSeat && state.activeTeam === 'enemy'
                ? 'border-[#ef4444]/70'
                : 'border-[#2a3440]'
            }`}
          >
            {!isHotSeat && state.activeTeam === 'enemy' && activeAiSpotlight ? (
              <div className="text-xs font-semibold text-white truncate">
                <span className="text-[#f87171] uppercase tracking-wide mr-1.5">
                  Rival · {activeAiSpotlight.name}
                </span>
                <span className="text-[#e2e8f0]">{activeAiSpotlight.actionLabel}</span>
              </div>
            ) : (
              <div className="text-xs font-semibold text-white truncate">
                {latestLog?.headline}
              </div>
            )}
            {latestLog?.rolls && (
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {latestLog.rolls.split(' · ').map((seg, i) => {
                  const { tone, dieValue } = classifyRollSegment(seg);
                  const chipStyle =
                    tone === 'good'
                      ? 'bg-[#0c1f16] border-[#22c55e]/60 text-[#86efac]'
                      : tone === 'bad'
                      ? 'bg-[#261114] border-[#ef4444]/65 text-[#fca5a5]'
                      : tone === 'save'
                      ? 'bg-[#0e1d2b] border-[#38bdf8]/60 text-[#7dd3fc]'
                      : tone === 'warn'
                      ? 'bg-[#241a0d] border-[#f59e0b]/60 text-[#fde68a]'
                      : 'bg-[#0c1015] border-[#2b3746] text-[#facc15]';
                  return (
                    <span
                      key={i}
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-mono-tabular whitespace-nowrap ${chipStyle}`}
                    >
                      {dieValue !== null && <DieFaceSvg value={dieValue} tone={tone} />}
                      <span>{seg}</span>
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Optional Combat Log Drawer */}
      {showLog && (
        <div className="absolute top-[58px] right-3 z-30 w-[min(340px,92vw)] max-h-[50vh] overflow-y-auto rounded-xl bg-[#12171d]/96 border border-[#2a3440] p-3 space-y-2">
          <div className="flex items-center justify-between pb-1.5 border-b border-[#232c36]">
            <span className="font-display text-xs font-bold text-white">Combat Feed</span>
            <button
              onClick={() => setShowLog(false)}
              className="text-xs text-[#94a3b8] hover:text-white px-2 py-1"
            >
              Close
            </button>
          </div>
          {state.logs.map((entry) => (
            <div key={entry.id} className="text-xs pb-2 border-b border-[#1c232b] last:border-0">
              <div className="font-semibold text-white">
                <span className="font-mono-tabular text-[#7c8c9e] mr-1.5">R{entry.round}</span>
                {entry.headline}
              </div>
              <div className="text-[#94a3b8] mt-0.5">{entry.detail}</div>
              {entry.rolls && (
                <div className="font-mono-tabular text-[11px] text-[#e89b2d] mt-0.5">
                  {entry.rolls}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Target Fire Confirmation / Blocked LOS Preview Strip */}
      {pendingShotPreview && isPlayerControl && selectedWeapon && (() => {
        const ev = pendingShotPreview.evalShot;
        const splashFighters = ev.splashVictimIds
          .map((id) => state.fighters.find((f) => f.id === id))
          .filter((f): f is SkirmishFighter => Boolean(f));
        const friendlyInSplash = splashFighters.some((f) => f.team === selectedFighter?.team);

        return (
          <div className="absolute bottom-[198px] sm:bottom-[184px] left-1/2 -translate-x-1/2 z-20 w-[min(480px,94vw)]">
            <div
              className={`p-3 rounded-xl bg-[#161d26]/96 border flex items-center justify-between gap-3 ${
                ev.canShoot ? 'border-[#e89b2d]' : 'border-[#ef4444]'
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">
                  Target: {pendingShotPreview.enemy.name} ·{' '}
                  {ev.canShoot
                    ? `${ev.rangeBand} (${Math.round(ev.distance * 2)}")`
                    : `${Math.round(ev.distance * 2)}"`}
                </div>
                {ev.canShoot ? (
                  <>
                    <div className="text-[11px] font-mono-tabular text-[#cbd5e1] mt-0.5">
                      {ev.isTemplate ? (
                        <span className="text-[#f97316]">Template Auto-Hit (Ignores Cover)</span>
                      ) : (
                        <>
                          Hit {ev.neededRoll}+ ({ev.hitChancePct}%)
                          {ev.rangeMod !== 0 ? ` · Rng ${ev.rangeMod > 0 ? `+${ev.rangeMod}` : ev.rangeMod}` : ''}
                          {ev.fullCover ? ' · Full Cover -2' : ev.coverPenalty < 0 ? ' · Cover -1' : ''}
                          {ev.highGroundBonus > 0 ? ' · High +1' : ''}
                          {ev.aimBonus > 0 ? ` · Aim +${ev.aimBonus}` : ''}
                          {ev.apCost === 2 ? ' · 2 AP Unwieldy' : ''}
                        </>
                      )}
                    </div>
                    <div className="text-[10px] font-mono-tabular text-[#94a3b8] mt-0.5 truncate">
                      Wound {ev.woundNeed}+ · Target Save{' '}
                      {ev.saveNeed <= 6 ? `${ev.saveNeed}+` : 'None'}
                      {selectedWeapon.traits.length > 0
                        ? ` · ${selectedWeapon.traits.join(', ')}`
                        : ''}
                    </div>
                    {(ev.targetPriorityWarn || ev.shootingIntoMelee) && (
                      <div className="text-[10px] font-semibold text-[#fbbf24] mt-0.5 truncate">
                        {ev.targetPriorityWarn
                          ? `Target Priority (Cool ${selectedFighter?.stats.cl}+ check) `
                          : ''}
                        {ev.shootingIntoMelee ? '· Into Melee (-1 Hit & Stray Risk)' : ''}
                      </div>
                    )}
                    {splashFighters.length > 0 && (
                      <div
                        className={`text-[10px] font-semibold mt-0.5 truncate ${
                          friendlyInSplash ? 'text-[#fb923c]' : 'text-[#facc15]'
                        }`}
                      >
                        Splash Area catches: {splashFighters.map((f) => f.name.split(' ')[0]).join(', ')}
                        {friendlyInSplash ? ' (Friendly Fire!)' : ''}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-[11px] font-semibold text-[#fca5a5] mt-0.5">
                    {ev.reason || 'Cannot shoot target'}
                  </div>
                )}
              </div>
              {ev.canShoot ? (
                <button
                  onClick={() => handleConfirmFire(pendingShotPreview.enemy.id)}
                  className="min-h-[44px] px-4 rounded-lg bg-[#dc2626] hover:bg-[#ef4444] text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
                >
                  {ev.apCost === 2 ? 'Fire (2 AP)' : 'Fire Now'}
                </button>
              ) : (
                <button
                  onClick={() => setPendingTargetId(null)}
                  className="min-h-[40px] px-3 rounded-lg bg-[#1e2630] hover:bg-[#2a3440] text-[#cbd5e1] text-xs font-medium whitespace-nowrap shrink-0"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        );
      })()}

      {/* Two-Tap Move Confirmation + Live Cover / LOS / Overwatch Preview Strip */}
      {movePreviewTactics && !pendingShotPreview && isPlayerControl && (
        <div
          className={`absolute bottom-[206px] sm:bottom-[192px] left-1/2 -translate-x-1/2 z-20 ${
            pendingMoveTile ? 'w-[min(500px,94vw)]' : 'pointer-events-none max-w-[94vw]'
          }`}
        >
          <div
            className={`px-3 py-2 rounded-xl bg-[#12171d]/96 border flex items-center justify-between gap-2.5 ${
              movePreviewTactics.rating === 'safe'
                ? 'border-[#22c55e]'
                : movePreviewTactics.rating === 'caution'
                ? 'border-[#f59e0b]'
                : 'border-[#ef4444]'
            }`}
          >
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-mono-tabular">
                {activeMoveReachTile && (
                  <>
                    <span className="font-bold text-[#38bdf8]">
                      {formatInches(activeMoveReachTile.cost)}
                    </span>
                    <span className="text-[#475569]">·</span>
                  </>
                )}
                <span className="font-semibold text-white">
                  {movePreviewTactics.coverLabel}
                  {movePreviewTactics.elevation > 0 ? ` (Lv${movePreviewTactics.elevation})` : ''}
                </span>
                <span className="text-[#475569]">·</span>
                <span
                  className={
                    movePreviewTactics.exposedToEnemies === 0
                      ? 'text-[#86efac]'
                      : movePreviewTactics.rating === 'danger'
                      ? 'text-[#fca5a5]'
                      : 'text-[#fde68a]'
                  }
                >
                  {movePreviewTactics.exposedToEnemies === 0
                    ? '0 Enemy LOS'
                    : `${movePreviewTactics.exposedToEnemies} Enemy LOS`}
                </span>
                {movePreviewTactics.overwatchThreats > 0 && (
                  <>
                    <span className="text-[#475569]">·</span>
                    <span className="text-[#fb7185] font-bold">
                      OVERWATCH ({movePreviewTactics.overwatchThreats})
                    </span>
                  </>
                )}
              </div>
              <div className="text-[10px] font-mono-tabular text-[#cbd5e1] truncate">
                {movePreviewTactics.shootableTargets.length > 0 ? (
                  <>
                    Shots from tile: {movePreviewTactics.shootableTargets.length} target
                    {movePreviewTactics.shootableTargets.length > 1 ? 's' : ''} · Best{' '}
                    <span className="text-[#38bdf8] font-semibold">
                      {movePreviewTactics.shootableTargets[0].isTemplate
                        ? 'Auto-Hit'
                        : `${movePreviewTactics.bestHitPct}%`}
                    </span>{' '}
                    ({movePreviewTactics.shootableTargets[0].name})
                  </>
                ) : (
                  <span className="text-[#94a3b8]">No ranged shots from this tile</span>
                )}
                {pendingMoveTile ? ' · Tap tile again or Confirm' : ''}
              </div>
            </div>

            {pendingMoveTile && (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => {
                    soundFX.playClick();
                    setPendingMoveTile(null);
                  }}
                  className="min-h-[40px] px-2.5 rounded-lg bg-[#1e2630] hover:bg-[#2a3440] text-[#cbd5e1] text-xs font-medium whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  onClick={() => commitMoveTo(pendingMoveTile.x, pendingMoveTile.z)}
                  className={`min-h-[40px] px-3.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                    movePreviewTactics.rating === 'danger'
                      ? 'bg-[#e11d48] hover:bg-[#f43f5e] text-white'
                      : 'bg-[#22c55e] hover:bg-[#4ade80] text-[#0b130e]'
                  }`}
                >
                  Confirm Move
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Unified Collapsible Bottom Tactical Dock (Zero mid-screen occlusion) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 w-[min(780px,96vw)] flex flex-col items-center">
        {/* Collapse Toggle Tab */}
        <button
          onClick={() => setDockCollapsed((c) => !c)}
          className="px-3.5 py-1 rounded-t-lg bg-[#12171d]/95 border border-b-0 border-[#2a3440] text-[11px] font-medium text-[#cbd5e1] hover:text-white flex items-center gap-1"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Show Tactical Controls</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Hide Controls</span>
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="w-full rounded-xl bg-[#12171d]/96 border border-[#2a3440] p-3 space-y-2.5 pb-safe">
            {/* Row 1: Fighter Identity + Ready Cycling + Camera Presets */}
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex items-center gap-1.5">
                {isHumanTurn && readyActiveTeamFighters.length > 1 && (
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      onClick={() => handleCycleReadyFighter(-1)}
                      aria-label="Previous ready fighter"
                      title="Previous Ready Fighter"
                      className="min-h-[36px] min-w-[30px] flex items-center justify-center rounded-md bg-[#1a222c] hover:bg-[#24303e] text-[#cbd5e1]"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleCycleReadyFighter(1)}
                      aria-label="Next ready fighter"
                      title="Next Ready Fighter"
                      className="min-h-[36px] min-w-[30px] flex items-center justify-center rounded-md bg-[#1a222c] hover:bg-[#24303e] text-[#cbd5e1]"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {selectedFighter ? (
                  <div className="min-w-0 flex items-center gap-2">
                    <HouseCrest houseId={selectedFighter.houseId} size={28} className="shrink-0" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <LongPressRule
                          reminder={getFighterInspectionReminder(
                            selectedFighter,
                            getTile(state.arena, selectedFighter.x, selectedFighter.z)
                          )}
                          className="font-display text-sm font-bold text-white truncate cursor-help"
                        >
                          {selectedFighter.name}
                        </LongPressRule>
                        <button
                          type="button"
                          onClick={() => handleInspectFighter(selectedFighter.id)}
                          aria-label={`Inspect ${selectedFighter.name}`}
                          title="Inspect full fighter profile & gear"
                          className="w-6 h-6 rounded-md bg-[#1a222c] hover:bg-[#24303e] text-[#94a3b8] hover:text-[#e89b2d] flex items-center justify-center shrink-0 transition-colors"
                        >
                          <Info className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-[11px] text-[#94a3b8] truncate hidden sm:inline">
                          {HOUSES[selectedFighter.houseId].roleTitles[selectedFighter.role]}
                        </span>
                        <span
                          className={`text-[11px] font-mono-tabular whitespace-nowrap ${
                            selectedFighter.team === 'player' ? 'text-[#38bdf8]' : 'text-[#f87171]'
                          }`}
                        >
                          {selectedFighter.team === state.activeTeam
                            ? `${selectedFighter.actionsRemaining} AP`
                            : isHotSeat
                            ? selectedFighter.team === 'player'
                              ? 'P1'
                              : 'P2'
                            : 'Inspecting Rival'}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono-tabular text-[#94a3b8] truncate">
                        W {selectedFighter.currentWounds}/{selectedFighter.stats.w} · M{selectedFighter.stats.m * 2}" · BS{selectedFighter.stats.bs}+ · WS{selectedFighter.stats.ws}+ ·{' '}
                        <LongPressRule
                          reminder={selectedFighter.armorId ? getArmorReminder(selectedFighter.armorId) : null}
                          className="underline decoration-dotted decoration-[#475569] underline-offset-2 cursor-help"
                        >
                          Sv{selectedFighter.stats.sv <= 6 ? `${selectedFighter.stats.sv}+` : '-'}
                        </LongPressRule>{' '}
                        ·{' '}
                        <LongPressRule
                          reminder={
                            selectedFighter.condition === 'pinned'
                              ? getStatusReminder('pinned')
                              : selectedFighter.condition === 'seriously_injured'
                              ? getStatusReminder('seriously_injured')
                              : null
                          }
                          className={
                            selectedFighter.condition === 'standing'
                              ? 'text-[#4ade80]'
                              : selectedFighter.condition === 'pinned'
                              ? 'text-[#facc15] underline decoration-dotted cursor-help'
                              : 'text-[#f87171] underline decoration-dotted cursor-help'
                          }
                        >
                          {selectedFighter.condition === 'standing'
                            ? 'Standing'
                            : selectedFighter.condition === 'pinned'
                            ? 'Pinned'
                            : 'Injured'}
                        </LongPressRule>
                        {selectedFighter.onFire && (
                          <LongPressRule
                            reminder={getStatusReminder('blaze')}
                            className="text-[#fb923c] font-semibold ml-1.5 cursor-help"
                          >
                            · FIRE
                          </LongPressRule>
                        )}
                        {selectedFighter.concussed && (
                          <LongPressRule
                            reminder={getStatusReminder('concussed')}
                            className="text-[#fde047] font-semibold ml-1.5 cursor-help"
                          >
                            · CONC
                          </LongPressRule>
                        )}
                        {selectedFighter.broken && (
                          <LongPressRule
                            reminder={getStatusReminder('broken')}
                            className="text-[#f87171] font-semibold ml-1.5 cursor-help"
                          >
                            · BROKEN
                          </LongPressRule>
                        )}
                        {selectedFighter.psychicShroud && (
                          <LongPressRule
                            reminder={getStatusReminder('psychic_shroud')}
                            className="text-[#c084fc] font-semibold ml-1.5 cursor-help"
                          >
                            · SHROUD
                          </LongPressRule>
                        )}
                        {selectedFighter.disarmed && (
                          <LongPressRule
                            reminder={getStatusReminder('disarmed')}
                            className="text-[#fb923c] font-semibold ml-1.5 cursor-help"
                          >
                            · DISARMED
                          </LongPressRule>
                        )}
                        {selectedFighter.skills.map((sk) => (
                          <LongPressRule
                            key={sk}
                            reminder={getSkillReminder(sk)}
                            className="text-[#38bdf8] ml-1.5 underline decoration-dotted decoration-[#38bdf8]/40 cursor-help"
                          >
                            · {SKILL_CATALOG[sk]?.shortTag || sk}
                          </LongPressRule>
                        ))}
                        {(selectedFighter.wargear || []).map((g) => (
                          <LongPressRule
                            key={g}
                            reminder={getWargearReminder(g)}
                            className="text-[#e89b2d] ml-1.5 underline decoration-dotted decoration-[#e89b2d]/40 cursor-help"
                          >
                            · {WARGEAR_CATALOG[g]?.shortTag || g}
                          </LongPressRule>
                        ))}
                        {selectedFighter.exoticBeast && (
                          <LongPressRule
                            reminder={getBeastReminder(selectedFighter.exoticBeast)}
                            className="text-[#4ade80] ml-1.5 underline decoration-dotted decoration-[#4ade80]/40 cursor-help"
                          >
                            · {EXOTIC_BEASTS[selectedFighter.exoticBeast]?.shortTag}
                          </LongPressRule>
                        )}
                        {selectedFighter.legendaryName && (
                          <LongPressRule
                            reminder={getLegendaryNameReminder(selectedFighter.legendaryName)}
                            className="text-[#fbbf24] ml-1.5 cursor-help"
                          >
                            · "{LEGENDARY_NAMES[selectedFighter.legendaryName]?.name}"
                          </LongPressRule>
                        )}
                        {(selectedFighter.bionics || []).map((b) => (
                          <LongPressRule
                            key={b}
                            reminder={getBionicReminder(b)}
                            className="text-[#22d3ee] ml-1.5 underline decoration-dotted decoration-[#22d3ee]/40 cursor-help"
                          >
                            · {BIONICS_CATALOG[b]?.shortTag || b}
                          </LongPressRule>
                        ))}
                        {(selectedFighter.attachments || []).map((a) => (
                          <LongPressRule
                            key={a}
                            reminder={getAttachmentReminder(a)}
                            className="text-[#fb923c] ml-1.5 underline decoration-dotted decoration-[#fb923c]/40 cursor-help"
                          >
                            · {WEAPON_ATTACHMENTS[a]?.shortTag || a}
                          </LongPressRule>
                        ))}
                        {selectedFighter.thirdArm && (
                          <LongPressRule
                            reminder={getStatusReminder('third_arm')}
                            className="text-[#c084fc] ml-1.5 cursor-help"
                          >
                            · 3rd Arm
                          </LongPressRule>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-[#94a3b8]">Tap any fighter on the 3D board</div>
                )}
              </div>

              {/* Quick Camera Presets + Move Undo */}
              <div className="flex items-center gap-1 shrink-0">
                {moveUndoState && isPlayerControl && (
                  <button
                    onClick={handleUndoMove}
                    title="Undo last move (before attacking)"
                    className="min-h-[36px] px-2 text-[11px] font-semibold text-[#0e1114] bg-[#38bdf8] hover:bg-[#7dd3fc] rounded-md flex items-center gap-1 whitespace-nowrap"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Undo</span>
                  </button>
                )}
                <button
                  onClick={() => engineRef.current?.setCameraPreset('iso')}
                  className="min-h-[36px] px-2 text-[11px] font-medium text-[#cbd5e1] bg-[#1a222c] hover:bg-[#24303e] rounded-md whitespace-nowrap"
                >
                  Iso
                </button>
                <button
                  onClick={() => engineRef.current?.setCameraPreset('top')}
                  className="min-h-[36px] px-2 text-[11px] font-medium text-[#cbd5e1] bg-[#1a222c] hover:bg-[#24303e] rounded-md whitespace-nowrap"
                >
                  Top
                </button>
                {selectedFighter && (
                  <>
                    <button
                      onClick={() =>
                        engineRef.current?.setCameraPreset(
                          'ots',
                          {
                            x: selectedFighter.x,
                            z: selectedFighter.z,
                            elevation: selectedFighter.elevation,
                            facing: selectedFighter.facing,
                          },
                          pendingShotPreview
                            ? {
                                x: pendingShotPreview.enemy.x,
                                z: pendingShotPreview.enemy.z,
                                elevation: pendingShotPreview.enemy.elevation,
                              }
                            : undefined
                        )
                      }
                      title="Over-the-shoulder view"
                      className="min-h-[36px] px-2 text-[11px] font-medium text-[#cbd5e1] bg-[#1a222c] hover:bg-[#24303e] rounded-md whitespace-nowrap"
                    >
                      OTS
                    </button>
                    <button
                      onClick={() =>
                        engineRef.current?.setCameraPreset('focus', {
                          x: selectedFighter.x,
                          z: selectedFighter.z,
                          elevation: selectedFighter.elevation,
                        })
                      }
                      className="min-h-[36px] px-2 text-[11px] font-medium text-[#cbd5e1] bg-[#1a222c] hover:bg-[#24303e] rounded-md whitespace-nowrap hidden sm:inline-flex items-center"
                    >
                      Focus
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Compact Mobile-First Quick Fighter Squad Strip */}
            {!isDeployPhase && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 -mx-0.5 px-0.5">
                {state.fighters
                  .filter(
                    (f) =>
                      f.team === (isHotSeat ? state.activeTeam : 'player') &&
                      f.condition !== 'out_of_action'
                  )
                  .map((f) => {
                    const isSel = f.id === selectedFighter?.id;
                    const shortName = f.name.split(' ')[0].slice(0, 9);
                    const statusLabel = f.broken
                      ? 'BRK'
                      : f.onFire
                      ? 'FIRE'
                      : f.condition === 'seriously_injured'
                      ? 'INJ'
                      : f.onOverwatch
                      ? 'OW'
                      : f.activated
                      ? 'Done'
                      : f.condition === 'pinned'
                      ? 'PIN'
                      : `${f.actionsRemaining}AP`;
                    const statusColor = f.broken || f.condition === 'seriously_injured'
                      ? 'text-[#f87171]'
                      : f.onFire
                      ? 'text-[#fb923c]'
                      : f.onOverwatch
                      ? 'text-[#22d3ee]'
                      : f.activated
                      ? 'text-[#64748b]'
                      : f.condition === 'pinned'
                      ? 'text-[#facc15]'
                      : 'text-[#e89b2d]';

                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          soundFX.playClick();
                          setPendingTargetId(null);
                          setPendingMoveTile(null);
                          setState((s) => ({
                            ...s,
                            selectedFighterId: f.id,
                            actionMode: 'select',
                            pendingCardId: null,
                          }));
                          engineRef.current?.focusOnWorldTile(f.x, f.z, f.elevation);
                        }}
                        className={`min-h-[34px] px-2 py-1 rounded-md border flex items-center gap-1.5 shrink-0 transition-colors ${
                          isSel
                            ? 'bg-[#222b36] border-[#e89b2d] text-white'
                            : f.activated
                            ? 'bg-[#10151b] border-[#1f2833] text-[#7c8c9e] hover:border-[#334155]'
                            : 'bg-[#171e27] border-[#283443] text-[#e2e8f0] hover:border-[#475569]'
                        }`}
                      >
                        <span className="text-[11px] font-semibold whitespace-nowrap">
                          {shortName}
                        </span>
                        <span className={`text-[10px] font-mono-tabular font-bold ${statusColor}`}>
                          {statusLabel}
                        </span>
                        <span className="flex items-center gap-0.5">
                          {Array.from({ length: Math.max(1, f.stats.w) }).map((_, wi) => (
                            <span
                              key={wi}
                              className={`w-1.5 h-1.5 rounded-full ${
                                wi < f.currentWounds
                                  ? f.team === 'player'
                                    ? 'bg-[#38bdf8]'
                                    : 'bg-[#f87171]'
                                  : 'bg-[#334155]'
                              }`}
                            />
                          ))}
                        </span>
                      </button>
                    );
                  })}
              </div>
            )}

            {/* Enemy Threat & Loadout Inspection Strip (when tapping any rival) */}
            {inspectedEnemy && (
              <div className="px-2.5 py-1.5 rounded-lg bg-[#241417] border border-[#6b212a] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="text-[#fca5a5] truncate">
                  <span className="font-semibold text-white">Threat Preview:</span>{' '}
                  Move {inspectedEnemy.stats.m * 2}" (amber) · Weapons:{' '}
                  {inspectedEnemy.weapons.map((w, idx) => (
                    <span key={w.id}>
                      {idx > 0 ? ' · ' : ''}
                      <LongPressRule
                        reminder={getWeaponReminder(w, inspectedEnemy.attachments)}
                        className="underline decoration-dotted decoration-[#fca5a5]/50 cursor-help"
                      >
                        {w.name} ({w.category === 'Melee' ? `S${w.strength} Melee` : `${w.longRange * 2}" S${w.strength}`})
                      </LongPressRule>
                    </span>
                  ))}
                </div>
                {isHumanTurn && readyActiveTeamFighters.length > 0 && (
                  <button
                    onClick={() => handleCycleReadyFighter(1)}
                    className="px-2.5 py-1 rounded bg-[#e89b2d] text-[#0e1114] font-semibold text-[11px] whitespace-nowrap shrink-0"
                  >
                    Back to Ready Fighter
                  </button>
                )}
              </div>
            )}

            {/* PRE-BATTLE DEPLOYMENT BAR (when phase === 'deploy') */}
            {isDeployPhase ? (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {state.fighters
                    .filter((f) => isHotSeat || f.team === 'player')
                    .map((f) => {
                      const active = f.id === selectedFighter?.id;
                      const hasInfil = f.skills.includes('infiltrate');
                      return (
                        <button
                          key={f.id}
                          onClick={() => {
                            soundFX.playClick();
                            setState((s) => ({ ...s, selectedFighterId: f.id }));
                            engineRef.current?.setCameraPreset('focus', {
                              x: f.x,
                              z: f.z,
                              elevation: f.elevation,
                            });
                          }}
                          className={`px-2.5 py-1.5 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 border transition-colors ${
                            active
                              ? 'bg-[#222c38] border-[#22c55e] text-white'
                              : 'bg-[#161c24] border-[#252f3b] text-[#94a3b8] hover:text-white'
                          }`}
                        >
                          {f.name.split(' ')[0]}
                          {hasInfil ? ' · Infil' : ''}
                        </button>
                      );
                    })}
                </div>
                {selectedFighter?.team === 'player' &&
                  (state.reinforcements?.player?.length || 0) > 0 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                      <span className="text-[10px] font-semibold text-[#e89b2d] whitespace-nowrap shrink-0">
                        Swap {selectedFighter.name.split(' ')[0]} with Reserve (Rd 2-3):
                      </span>
                      {(state.reinforcements?.player || []).map((res) => (
                        <button
                          key={res.id}
                          onClick={() => handleSwapReserve(res.id)}
                          className="px-2 py-1 rounded-md bg-[#1a222c] hover:bg-[#24303e] border border-[#3a4859] text-[10px] font-semibold text-[#cbd5e1] whitespace-nowrap shrink-0"
                        >
                          ⇄ {res.name} ({res.role})
                        </button>
                      ))}
                    </div>
                  )}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="text-[11px] text-[#cbd5e1] min-w-0">
                    <span className="text-[#4ade80] font-semibold">Deployment: </span>
                    Tap green tiles to reposition {selectedFighter?.name.split(' ')[0] || 'fighters'}
                    {selectedFighter?.skills.includes('infiltrate') ? ' (+2 tiles forward via Infiltrate)' : ''}.
                    <LongPressRule
                      reminder={getHouseRuleReminder(activeTeamHouseId)}
                      className="text-[#8c9baa] hidden sm:inline cursor-help"
                    >
                      {' '}· House Rule ({HOUSE_ACTIVE_RULES[activeTeamHouseId].name}): {HOUSE_ACTIVE_RULES[activeTeamHouseId].battleEffect}
                    </LongPressRule>
                  </div>
                  <button
                    onClick={handleConfirmDeployment}
                    className="min-h-[44px] px-5 rounded-lg bg-[#e89b2d] hover:bg-[#f2a93f] text-[#0e1114] text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Play className="w-4 h-4" />
                    <span>Start Battle</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* STRICT UNDERDOG-ONLY TACTICS CARDS STRIP (ONLY shown to lower-rated underdog gang!) */}
                {isHumanTurn &&
                  state.underdogTeam === state.activeTeam &&
                  state.underdogCards.length > 0 && (
                    <div className="px-2.5 py-1.5 rounded-lg bg-[#1d1810] border border-[#78350f] flex items-center gap-2 overflow-x-auto">
                      <span className="text-[10px] font-semibold text-[#fbbf24] whitespace-nowrap shrink-0 flex items-center gap-1">
                        <Sparkles className="w-3 h-3" />
                        <span>Underdog Cards (-{state.underdogRatingDiff} Cr):</span>
                      </span>
                      {state.underdogCards.map((cid) => {
                        const card = UNDERDOG_TACTICS_CARDS[cid];
                        const armed = state.actionMode === 'card_enemy' && state.pendingCardId === cid;
                        return (
                          <LongPressRule
                            key={cid}
                            reminder={getTacticsCardReminder(cid)}
                            className="shrink-0"
                          >
                            <button
                              onClick={() => handlePlayUnderdogCard(cid)}
                              className={`px-2.5 py-1 rounded text-[11px] font-semibold whitespace-nowrap border transition-colors ${
                                armed
                                  ? 'bg-[#e89b2d] border-[#fde68a] text-[#0e1114]'
                                  : 'bg-[#2a2114] hover:bg-[#3a2d1a] border-[#92400e] text-[#fde68a]'
                              }`}
                            >
                              {card.name}
                            </button>
                          </LongPressRule>
                        );
                      })}
                    </div>
                  )}

                {/* Row 2: Weapon Selector & Contextual Quick Targets */}
                {isPlayerControl && selectedFighter && (
                  <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                    {selectedFighter.weapons.map((w) => {
                      const active = w.id === selectedFighter.selectedWeaponId;
                      const jammed = selectedFighter.outOfAmmoIds.includes(w.id);
                      return (
                        <LongPressRule
                          key={w.id}
                          reminder={getWeaponReminder(w, selectedFighter.attachments)}
                          className="shrink-0"
                        >
                          <button
                            onClick={() => handleSwitchWeapon(w.id)}
                            className={`px-2.5 py-1.5 rounded-md text-[11px] font-medium whitespace-nowrap border transition-colors ${
                              jammed && active
                                ? 'bg-[#2a1515] border-[#ef4444] text-[#fca5a5]'
                                : jammed
                                ? 'bg-[#1a1818] border-[#3b2222] text-[#9b6b6b]'
                                : active
                                ? 'bg-[#222c38] border-[#e89b2d] text-white'
                                : 'bg-[#161c24] border-[#252f3b] text-[#94a3b8] hover:text-white'
                            }`}
                          >
                            {w.name} {jammed ? '(JAMMED)' : `· S${w.strength} ${w.ap < 0 ? `AP${w.ap}` : ''} D${w.damage}`}
                            {!jammed && w.traits.length > 0 ? ` · ${w.traits.slice(0, 2).join(', ')}` : ''}
                          </button>
                        </LongPressRule>
                      );
                    })}

                    {state.actionMode === 'shoot' &&
                      validShootTargets.map(({ enemy, evalShot }) => (
                        <button
                          key={enemy.id}
                          onClick={() => setPendingTargetId(enemy.id)}
                          className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 border ${
                            pendingTargetId === enemy.id
                              ? 'bg-[#dc2626] border-[#f87171] text-white'
                              : 'bg-[#2a1719] border-[#7f1d1d] text-[#fca5a5]'
                          }`}
                        >
                          {enemy.name} ({evalShot.isTemplate ? 'AUTO' : `${evalShot.hitChancePct}%`})
                        </button>
                      ))}

                    {state.actionMode === 'charge' &&
                      chargeTargets.map(({ target, landingTile }) => (
                        <button
                          key={target.id}
                          onClick={() => handleConfirmCharge(target, landingTile.x, landingTile.z)}
                          className="px-2.5 py-1.5 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 bg-[#b45309] border border-[#f59e0b] text-white"
                        >
                          Charge {target.name} (2 AP)
                        </button>
                      ))}

                    {state.actionMode === 'fight' &&
                      fightTargets.map(({ target, isVersatileReach }) => (
                        <button
                          key={target.id}
                          onClick={() => handleConfirmFight(target)}
                          className="px-2.5 py-1.5 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 bg-[#991b1b] border border-[#ef4444] text-white"
                        >
                          Fight {target.name} {isVersatileReach ? '(Versatile 2")' : '(1 AP)'}
                        </button>
                      ))}
                  </div>
                )}

                {/* Contextual Tactical Actions Row (Retreat, Faith, Ash Storm, Barrels, Assist, Stimm, Wyrd, Overwatch, Group Act, Coup, Doors, Loot, Core, Smoke) */}
                {isPlayerControl &&
                  selectedFighter &&
                  !selectedFighter.broken &&
                  (canRetreatNow ||
                    cawdorFaithAvailable > 0 ||
                    canAshStormNow ||
                    shootableBarrels.length > 0 ||
                    assistTargets.length > 0 ||
                    canStimmNow ||
                    wyrdPowers.length > 0 ||
                    canOverwatchNow ||
                    groupAllies.length > 0 ||
                    coupTargets.length > 0 ||
                    adjacentDoors.length > 0 ||
                    interactableObjective ||
                    canAttackCoreNow ||
                    canSmokeNow) && (
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                      {cawdorFaithAvailable > 0 &&
                        CAWDOR_FAITH_ACT_LIST.filter((act) => cawdorFaithAvailable >= act.faithCost).map((act) => (
                          <LongPressRule key={act.id} reminder={getFaithActReminder(act.id)} className="shrink-0">
                            <button
                              onClick={() => handleCawdorFaithAct(act.id)}
                              className="min-h-[34px] px-2.5 rounded-md bg-[#451a03] hover:bg-[#78350f] border border-[#f59e0b] text-[#fef3c7] text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
                            >
                              <Sparkles className="w-3.5 h-3.5 text-[#fbbf24]" />
                              <span>
                                {act.name} ({act.faithCost}F · 0 AP)
                              </span>
                            </button>
                          </LongPressRule>
                        ))}
                      {canAshStormNow && (
                        <LongPressRule reminder={getStatusReminder('ash_storm')} className="shrink-0">
                          <button
                            onClick={handleSummonAshStorm}
                            className="min-h-[34px] px-2.5 rounded-md bg-[#431407] hover:bg-[#7c2d12] border border-[#f97316] text-[#ffedd5] text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
                          >
                            <Wind className="w-3.5 h-3.5 text-[#fb923c]" />
                            <span>Ash Storm · 1</span>
                          </button>
                        </LongPressRule>
                      )}
                      {shootableBarrels.slice(0, 2).map((b) => (
                        <button
                          key={`${b.x},${b.z}`}
                          onClick={() => handleShootBarrel(b.x, b.z)}
                          title={`Shoot Explosive Promethium Barrel (1 AP): S5 AP-1 D2 Blaze 4&quot; Blast`}
                          className="min-h-[34px] px-2.5 rounded-md bg-[#7f1d1d] hover:bg-[#b91c1c] border border-[#f97316] text-[#ffedd5] text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
                        >
                          <Flame className="w-3.5 h-3.5 text-[#fb923c]" />
                          <span>
                            Blast Barrel{b.nearbyEnemies > 0 ? ` (${b.nearbyEnemies} near)` : ''} · 1
                          </span>
                        </button>
                      ))}
                      {canRetreatNow && (
                        <button
                          onClick={handleRetreat}
                          title={`Retreat (1 AP): Pass Initiative ${selectedFighter.stats.i}+ to disengage cleanly; fail suffers a free reaction strike`}
                          className="min-h-[34px] px-2.5 rounded-md bg-[#7c2d12] hover:bg-[#9a3412] border border-[#fb923c] text-[#ffedd5] text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
                        >
                          <CornerUpLeft className="w-3.5 h-3.5" />
                          <span>Retreat (I{selectedFighter.stats.i}+) · 1</span>
                        </button>
                      )}
                      {assistTargets.map((ally) => (
                        <button
                          key={ally.id}
                          onClick={() => handleAssistRecovery(ally.id)}
                          className="min-h-[34px] px-2.5 rounded-md bg-[#14532d] hover:bg-[#166534] border border-[#4ade80] text-[#dcfce7] text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
                        >
                          <HeartHandshake className="w-3.5 h-3.5" />
                          <span>Assist {ally.name.split(' ')[0]} · 1</span>
                        </button>
                      ))}
                      {canStimmNow && (
                        <LongPressRule reminder={getWargearReminder('stimm_slug')} className="shrink-0">
                          <button
                            onClick={handleStimmSlug}
                            className="min-h-[34px] px-2.5 rounded-md bg-[#4c1d95] hover:bg-[#5b21b6] border border-[#c084fc] text-[#f3e8ff] text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
                          >
                            <Syringe className="w-3.5 h-3.5" />
                            <span>Stimm-Slug · 0 AP</span>
                          </button>
                        </LongPressRule>
                      )}
                      {wyrdPowers.map((pid) => {
                        const power = WYRD_POWERS[pid];
                        const armed = state.actionMode === 'wyrd' && state.pendingWyrdPower === pid;
                        return (
                          <LongPressRule key={pid} reminder={getWyrdPowerReminder(pid)} className="shrink-0">
                            <button
                              onClick={() => handleWyrdPower(pid)}
                              className={`min-h-[34px] px-2.5 rounded-md text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap border ${
                                armed
                                  ? 'bg-[#a855f7] border-white text-white'
                                  : 'bg-[#2e1065] hover:bg-[#4c1d95] border-[#a855f7] text-[#e9d5ff]'
                              }`}
                            >
                              <Wand2 className="w-3.5 h-3.5" />
                              <span>{power.name.replace(' (Wyrd)', '')} · 1</span>
                            </button>
                          </LongPressRule>
                        );
                      })}
                      {coupTargets.map((t) => (
                        <button
                          key={t.id}
                          onClick={() => handleCoupDeGrace(t.id)}
                          className="min-h-[34px] px-2.5 rounded-md bg-[#7f1d1d] hover:bg-[#991b1b] border border-[#ef4444] text-white text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
                        >
                          <Skull className="w-3.5 h-3.5" />
                          <span>Coup de Grâce {t.name.split(' ')[0]} · 1</span>
                        </button>
                      ))}
                      {canAttackCoreNow && (
                        <button
                          onClick={handleAttackGenerator}
                          className="min-h-[34px] px-2.5 rounded-md bg-[#9a3412] hover:bg-[#c2410c] border border-[#fb923c] text-white text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
                        >
                          <Zap className="w-3.5 h-3.5" />
                          <span>Attack Core · 1</span>
                        </button>
                      )}
                      {interactableObjective && (
                        <button
                          onClick={handleInteractObjective}
                          className="min-h-[34px] px-2.5 rounded-md bg-[#0f4c5c] hover:bg-[#155e75] border border-[#38bdf8] text-white text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
                        >
                          <Package className="w-3.5 h-3.5" />
                          <span>
                            {interactableObjective.kind === 'loot_casket'
                              ? 'Hoist Loot Casket · 1'
                              : 'Raid Supply (+25 Cr) · 1'}
                          </span>
                        </button>
                      )}
                      {adjacentDoors.map((d) => (
                        <button
                          key={`${d.x},${d.z}`}
                          onClick={() => handleToggleDoor(d.x, d.z)}
                          className="min-h-[34px] px-2.5 rounded-md bg-[#1e293b] hover:bg-[#334155] border border-[#f59e0b] text-[#fde68a] text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
                        >
                          {d.isClosed ? (
                            <DoorOpen className="w-3.5 h-3.5" />
                          ) : (
                            <DoorClosed className="w-3.5 h-3.5" />
                          )}
                          <span>{d.isClosed ? 'Open Door · 1' : 'Seal Door · 1'}</span>
                        </button>
                      ))}
                      {canOverwatchNow && (
                        <LongPressRule reminder={getSkillReminder('overwatch')} className="shrink-0">
                          <button
                            onClick={handleOverwatch}
                            className="min-h-[34px] px-2.5 rounded-md bg-[#172554] hover:bg-[#1e3a8a] border border-[#38bdf8] text-[#bae6fd] text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
                          >
                            <ShieldAlert className="w-3.5 h-3.5" />
                            <span>Overwatch · 1</span>
                          </button>
                        </LongPressRule>
                      )}
                      {groupAllies.length > 0 && (
                        <button
                          onClick={handleGroupActivation}
                          className="min-h-[34px] px-2.5 rounded-md bg-[#1f2937] hover:bg-[#374151] border border-[#a855f7] text-[#e9d5ff] text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
                        >
                          <Users className="w-3.5 h-3.5" />
                          <span>
                            Group Act (+{Math.min(selectedFighter.role === 'Leader' ? 2 : 1, groupAllies.length)})
                          </span>
                        </button>
                      )}
                      {canSmokeNow && (
                        <LongPressRule reminder={getTraitReminder('Smoke')} className="shrink-0">
                          <button
                            onClick={() => setMode('smoke')}
                            className={`min-h-[34px] px-2.5 rounded-md text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap border ${
                              state.actionMode === 'smoke'
                                ? 'bg-[#64748b] border-white text-white'
                                : 'bg-[#1e2630] hover:bg-[#2a3440] border-[#64748b] text-[#cbd5e1]'
                            }`}
                          >
                            <Cloud className="w-3.5 h-3.5" />
                            <span>Smoke · 1</span>
                          </button>
                        </LongPressRule>
                      )}
                    </div>
                  )}

                {/* Concise Plain-Language Rule / Restriction Hint Strip */}
                {isPlayerControl && selectedFighter && (() => {
                  const jammedSelected =
                    selectedWeapon && selectedFighter.outOfAmmoIds.includes(selectedWeapon.id);
                  const scarceJammed =
                    jammedSelected && selectedWeapon?.traits.includes('Scarce');
                  const shootAp = selectedWeapon ? getShootApCost(selectedFighter, selectedWeapon) : 1;
                  let hint: string | null = null;
                  if (selectedFighter.broken) {
                    hint = 'Broken Morale: Fighter must Flee toward board edge and tests Cool in End Phase to Rally.';
                  } else if (state.actionMode === 'wyrd' && state.pendingWyrdPower) {
                    const p = WYRD_POWERS[state.pendingWyrdPower];
                    hint = `Tap a highlighted enemy within ${p.rangeTiles * 2}" to manifest ${p.name} (Willpower ${selectedFighter.stats.ld}+).`;
                  } else if (state.actionMode === 'card_enemy' && state.pendingCardId) {
                    hint = `Tap any enemy fighter on the 3D board to trigger ${UNDERDOG_TACTICS_CARDS[state.pendingCardId].name}!`;
                  } else if (state.actionMode === 'smoke') {
                    hint = 'Tap any highlighted tile within 10" to deploy a 3D LOS-blocking Smoke Cloud (lasts 2 rounds).';
                  } else if (selectedFighter.onFire) {
                    hint = 'On Fire (Blaze): Spend 1 AP to Douse Fire, or suffer an S3 burn check at end of round.';
                  } else if (selectedFighter.condition === 'seriously_injured') {
                    hint = 'Seriously Injured: Can Crawl up to half-Move (1 AP) toward cover or an ally to Assist Recovery.';
                  } else if (selectedFighter.condition === 'pinned') {
                    hint = 'Pinned: Spend 1 AP to Stand Up before moving, shooting, or fighting.';
                  } else if (fighterEngaged) {
                    hint = 'Engaged in Melee: Cannot Move or Shoot normally. Fight (1 AP) or Retreat (1 AP Initiative check).';
                  } else if (scarceJammed) {
                    hint = `${selectedWeapon?.name} is Out of Ammo and Scarce — cannot be reloaded this battle.`;
                  } else if (jammedSelected) {
                    hint = `${selectedWeapon?.name} is Out of Ammo — spend 1 AP to Reload (${selectedWeapon?.ammo}+ Ammo Check) or switch weapons.`;
                  } else if (shootAp === 2 && selectedFighter.actionsRemaining < 2) {
                    hint = `${selectedWeapon?.name} is Unwieldy (2 AP Double Action) — equip Suspensors or switch weapons.`;
                  } else if (selectedFighter.actionsRemaining === 1) {
                    hint = '1 AP left: Charge is a Double Action (needs 2 AP). Use Move, Shoot, Aim, or Fight (1 AP).';
                  } else if (selectedWeapon?.category === 'Melee') {
                    hint = `${selectedWeapon.name} is Melee — switch to a gun to Shoot, or use Fight (1 AP) / Charge (2 AP).`;
                  } else if (state.actionMode === 'move') {
                    hint = 'Hover tiles for cover safety. Cyan = Ground · Green = Lv1 · Gold = Lv2 · Can leap 1-tile gantry gaps (I check).';
                  } else if (state.actionMode === 'shoot' && validShootTargets.length === 0) {
                    hint = `No clear targets in ${state.pitchBlack ? 'Pitch Black 6" / ' : ''}${selectedWeapon ? selectedWeapon.longRange * 2 : 0}" LOS — tap an enemy to inspect blocker.`;
                  }
                  return hint ? (
                    <div className="text-[11px] text-[#e89b2d] bg-[#1a1f28] border border-[#2c3644] rounded-md px-2.5 py-1 truncate">
                      {hint}
                    </div>
                  ) : null;
                })()}

                {/* Row 3: Thumb-Friendly Primary Action Buttons (>= 44px height) with AP Costs */}
                {isPlayerControl && selectedFighter ? (() => {
                  const jammedSelected =
                    Boolean(selectedWeapon && selectedFighter.outOfAmmoIds.includes(selectedWeapon.id));
                  const canReloadSelected =
                    jammedSelected && Boolean(selectedWeapon && !selectedWeapon.traits.includes('Scarce'));
                  const shootAp = selectedWeapon ? getShootApCost(selectedFighter, selectedWeapon) : 1;
                  const canShootNow =
                    selectedFighter.condition === 'standing' &&
                    !fighterEngaged &&
                    selectedWeapon?.category !== 'Melee' &&
                    !selectedWeapon?.traits.includes('Smoke') &&
                    !jammedSelected &&
                    selectedFighter.actionsRemaining >= shootAp;
                  const canChargeNow =
                    selectedFighter.condition === 'standing' &&
                    !fighterEngaged &&
                    selectedFighter.actionsRemaining >= 2;
                  const hasFightTargets = fightTargets.length > 0;
                  const isCrawling = selectedFighter.condition === 'seriously_injured';
                  const canMoveOrCrawl =
                    (selectedFighter.condition === 'standing' && !fighterEngaged) || isCrawling;

                  return (
                    <div className="grid grid-cols-5 gap-1.5">
                      {selectedFighter.broken ? (
                        <button
                          onClick={handleBrokenFlee}
                          className="col-span-4 min-h-[44px] rounded-lg bg-[#b91c1c] hover:bg-[#dc2626] text-white font-semibold text-xs flex items-center justify-center gap-1.5"
                        >
                          <Footprints className="w-4 h-4" />
                          <span>Flee (Broken Morale)</span>
                        </button>
                      ) : selectedFighter.onFire ? (
                        <button
                          onClick={handleDouseFire}
                          className="col-span-3 min-h-[44px] rounded-lg bg-[#ea580c] hover:bg-[#f97316] text-white font-semibold text-xs flex items-center justify-center gap-1.5"
                        >
                          <Flame className="w-4 h-4" />
                          <span>Douse Fire (1 AP)</span>
                        </button>
                      ) : selectedFighter.condition === 'pinned' ? (
                        <button
                          onClick={handleStandUp}
                          className="col-span-3 min-h-[44px] rounded-lg bg-[#e89b2d] hover:bg-[#f2a93f] text-[#0e1114] font-semibold text-xs flex items-center justify-center gap-1.5"
                        >
                          <ArrowUp className="w-4 h-4" />
                          <span>Stand Up (1 AP)</span>
                        </button>
                      ) : (
                        <>
                          <button
                            onClick={() => setMode('move')}
                            disabled={!canMoveOrCrawl}
                            title={
                              fighterEngaged
                                ? 'Engaged in melee — use Retreat (1 AP) to disengage'
                                : isCrawling
                                ? 'Crawl up to half-Move (1 AP)'
                                : 'Move (1 AP)'
                            }
                            className={`min-h-[44px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors ${
                              state.actionMode === 'move'
                                ? 'bg-[#38bdf8] text-[#0e1114]'
                                : 'bg-[#1c2530] hover:bg-[#253140] text-white disabled:opacity-40'
                            }`}
                          >
                            <Footprints className="w-3.5 h-3.5 shrink-0" />
                            <span>{isCrawling ? 'Crawl · 1' : 'Move · 1'}</span>
                          </button>

                          {canReloadSelected ? (
                            <button
                              onClick={handleReload}
                              className="min-h-[44px] rounded-lg bg-[#b45309] hover:bg-[#d97706] text-white text-xs font-semibold flex items-center justify-center gap-1 transition-colors"
                            >
                              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                              <span>Reload · 1</span>
                            </button>
                          ) : (
                            <button
                              onClick={() => setMode('shoot')}
                              disabled={!canShootNow}
                              title={
                                fighterEngaged
                                  ? 'Engaged in melee — use Fight or Retreat'
                                  : shootAp === 2
                                  ? 'Unwieldy Heavy weapon requires 2 AP (unless wearing Suspensors)'
                                  : 'Shoot (1 AP)'
                              }
                              className={`min-h-[44px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors ${
                                state.actionMode === 'shoot'
                                  ? 'bg-[#dc2626] text-white'
                                  : 'bg-[#1c2530] hover:bg-[#253140] text-white disabled:opacity-40'
                              }`}
                            >
                              <Crosshair className="w-3.5 h-3.5 shrink-0" />
                              <span>Shoot · {shootAp}</span>
                            </button>
                          )}

                          <button
                            onClick={handleAim}
                            disabled={selectedFighter.condition !== 'standing' || selectedFighter.aimed || fighterEngaged}
                            className="min-h-[44px] rounded-lg bg-[#1c2530] hover:bg-[#253140] disabled:opacity-40 text-white text-xs font-semibold flex items-center justify-center gap-1 transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5 shrink-0" />
                            <span>{selectedFighter.aimed ? 'Aimed' : 'Aim · 1'}</span>
                          </button>

                          {hasFightTargets ? (
                            <button
                              onClick={() => setMode('fight')}
                              className={`min-h-[44px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors ${
                                state.actionMode === 'fight'
                                  ? 'bg-[#dc2626] text-white'
                                  : 'bg-[#7f1d1d] hover:bg-[#991b1b] text-white'
                              }`}
                            >
                              <Swords className="w-3.5 h-3.5 shrink-0" />
                              <span>Fight · 1</span>
                            </button>
                          ) : (
                            <button
                              onClick={() => setMode('charge')}
                              disabled={!canChargeNow}
                              title={!canChargeNow ? 'Charge is a Double Action requiring 2 AP' : 'Charge (2 AP Double)'}
                              className={`min-h-[44px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors ${
                                state.actionMode === 'charge'
                                  ? 'bg-[#e89b2d] text-[#0e1114]'
                                  : 'bg-[#1c2530] hover:bg-[#253140] text-white disabled:opacity-40'
                              }`}
                            >
                              <Swords className="w-3.5 h-3.5 shrink-0" />
                              <span>Charge · 2</span>
                            </button>
                          )}
                        </>
                      )}

                      <button
                        onClick={handleEndActivation}
                        className={`${
                          !selectedFighter.broken && (selectedFighter.condition === 'pinned' || selectedFighter.onFire)
                            ? 'col-span-2'
                            : ''
                        } min-h-[44px] rounded-lg bg-[#182028] border border-[#2d3846] hover:bg-[#24303e] text-[#cbd5e1] text-xs font-medium flex items-center justify-center gap-1 transition-colors`}
                      >
                        <SkipForward className="w-3.5 h-3.5 shrink-0" />
                        <span>Done</span>
                      </button>
                    </div>
                  );
                })() : (
                  <div className="flex items-center justify-between gap-3 py-1">
                    <span className="text-xs text-[#94a3b8]">
                      {!isHotSeat && state.activeTeam === 'enemy'
                        ? `${state.enemyGangName} is executing their activation...`
                        : readyActiveTeamFighters.length > 0
                        ? `Select a ready fighter for ${activeTeamGangName}.`
                        : 'Resolving end of round...'}
                    </span>
                    {isHumanTurn && readyActiveTeamFighters.length > 0 && (
                      <button
                        onClick={() => {
                          const nextReady = readyActiveTeamFighters[0];
                          setState((s) => ({ ...s, selectedFighterId: nextReady.id, actionMode: 'select' }));
                          engineRef.current?.setCameraPreset('focus', {
                            x: nextReady.x,
                            z: nextReady.z,
                            elevation: nextReady.elevation,
                          });
                        }}
                        className="min-h-[40px] px-3.5 rounded-lg bg-[#e89b2d] text-[#0e1114] text-xs font-semibold whitespace-nowrap shrink-0"
                      >
                        Next Ready Fighter
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Rules & Traits Reference Modal */}
      {showRules && <RulesReferenceModal onClose={() => setShowRules(false)} initialTab="actions" />}

      {/* Hot-Seat Pass-Device Handoff Overlay */}
      {isHotSeat && handoffPending && state.status === 'active' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#12171d] border border-[#2a3440] p-6 text-center space-y-4">
            <div className="flex items-center justify-center gap-2 text-xs font-mono-tabular text-[#94a3b8]">
              <Users className="w-4 h-4 text-[#e89b2d]" />
              <span>Hot-Seat Handoff · Round {state.round}</span>
            </div>
            <div className="flex justify-center">
              <HouseCrest houseId={activeTeamHouseId} size={56} />
            </div>
            <div>
              <div
                className={`text-xs font-semibold ${
                  state.activeTeam === 'player' ? 'text-[#38bdf8]' : 'text-[#f87171]'
                }`}
              >
                {activePlayerLabel} Activation ({HOUSES[activeTeamHouseId].shortName})
              </div>
              <h2 className="font-display text-2xl font-bold text-white mt-0.5">
                {activeTeamGangName}
              </h2>
              <p className="text-xs text-[#94a3b8] mt-1">
                Pass the device to {activePlayerLabel}. {readyActiveTeamFighters.length} ready fighter
                {readyActiveTeamFighters.length === 1 ? '' : 's'} remaining this round.
              </p>
            </div>
            <button
              onClick={() => {
                soundFX.playClick();
                setHandoffPending(false);
              }}
              className="w-full min-h-[48px] rounded-xl bg-[#e89b2d] hover:bg-[#f2a93f] text-[#0e1114] font-semibold text-sm transition-colors"
            >
              Start Activation
            </button>
            <label className="flex items-center justify-center gap-2 text-xs text-[#94a3b8] cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={skipHandoffPopups}
                onChange={(e) => setSkipHandoffPopups(e.target.checked)}
                className="rounded accent-[#e89b2d]"
              />
              <span>Skip handoff popups for fast play</span>
            </label>
          </div>
        </div>
      )}

      {/* Battle Conclusion Overlay */}
      {state.status !== 'active' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#12171d] border border-[#2a3440] p-6 text-center space-y-4">
            <div className="text-xs font-mono-tabular text-[#94a3b8]">
              {state.territoryName} · Round {state.round}
            </div>
            <h2
              className={`font-display text-3xl font-bold ${
                isHotSeat
                  ? 'text-[#e89b2d]'
                  : state.status === 'victory'
                  ? 'text-[#e89b2d]'
                  : 'text-[#f87171]'
              }`}
            >
              {isHotSeat
                ? `${winnerName} Wins`
                : state.status === 'victory'
                ? 'Victory'
                : 'Defeat'}
            </h2>
            <p className="text-sm text-[#cbd5e1]">{state.endReason}</p>
            <div className="grid grid-cols-2 gap-3 pt-2 text-xs font-mono-tabular">
              <div className="p-3 rounded-xl bg-[#161c24] border border-[#252f3b]">
                <div className="text-[#8c9baa] truncate">{state.playerGangName}</div>
                <div className="text-lg font-bold text-[#38bdf8] mt-0.5">{playerAliveCount} left</div>
              </div>
              <div className="p-3 rounded-xl bg-[#161c24] border border-[#252f3b]">
                <div className="text-[#8c9baa] truncate">{state.enemyGangName}</div>
                <div className="text-lg font-bold text-[#f87171] mt-0.5">{enemyAliveCount} left</div>
              </div>
            </div>
            <button
              onClick={() => onFinishBattle(state)}
              className="w-full min-h-[48px] rounded-xl bg-[#e89b2d] hover:bg-[#f2a93f] text-[#0e1114] font-semibold text-sm transition-colors"
            >
              {isCampaignBattle ? 'Proceed to Post-Battle Sequence' : 'Return to Menu'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
