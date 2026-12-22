import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clapperboard,
  Cloud,
  Compass,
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
  Lock,
  LogOut,
  Package,
  Pause,
  Play,
  Radio,
  RotateCcw,
  RotateCw,
  ScrollText,
  Search,
  Shield,
  ShieldAlert,
  SkipForward,
  Skull,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Swords,
  Syringe,
  Tag,
  Trophy,
  Undo2,
  Unlock,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  Wand2,
  Waves,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { computeBattleAwards, getFighterStats } from '../game/battleAwards';
import { HOUSES } from '../data/houses';
import { BOOK_MISSIONS } from '../data/missions';
import { HOUSE_ACTIVE_RULES, SKILL_CATALOG, UNDERDOG_TACTICS_CARDS } from '../data/skills';
import { pickVoiceBark, VoiceBarkTrigger } from '../data/voiceBarks';
import {
  BIONICS_CATALOG,
  CAWDOR_FAITH_ACT_LIST,
  EXOTIC_BEASTS,
  LEGENDARY_NAMES,
  WARGEAR_CATALOG,
  WEAPON_ATTACHMENTS,
  getWyrdPowerCost,
  WYRD_DISCIPLINE_LABELS,
  WYRD_POWERS,
} from '../data/wargear';
import { formatWeaponStrength } from '../data/weapons';
import { soundFX } from '../engine/audio';
import { DiceTray } from './DiceTray';
import { TUTORIAL_STEPS, TutorialCoach } from './TutorialCoach';
import {
  AreaPreviewSpec,
  HighlightTileSpec,
  LosPreviewSpec,
  MovePathPreviewSpec,
  NecromundaEngine,
} from '../engine/NecromundaEngine';
import {
  loadModelDetailPref,
  ModelDetailPref,
  saveModelDetailPref,
} from '../engine/sculptedGeometry';
import {
  ABHUMAN_LINEAGES,
  BRUTE_VARIANTS,
  FIGHTER_VARIANTS,
  OUTCAST_ARCHETYPES,
  SUB_PLOTS,
} from '../data/expansionContent';
import {
  canAttackGenerator,
  canFreeCaptive,
  canSummonAshStorm,
  canThrowSmoke,
  canUseOverwatch,
  canDropAndRoll,
  canUseStimmSlug,
  canUseWyrdPower,
  confirmDeployment,
  evaluateDestinationTactics,
  evaluateShot,
  executeAim,
  executeAssistRecovery,
  executeAttackGenerator,
  executeBreachDoor,
  executeBrokenFlee,
  executeCawdorFaithAct,
  executeCharge,
  executeCoupDeGrace,
  executeDisarmTrap,
  executeBlazeRoll,
  executeConcentrate,
  executeEndActivation,
  executeFight,
  executeFreeCaptive,
  executeHeadbutt,
  executeHurl,
  executeOverseerOrder,
  executeTurn,
  executeHackDoor,
  executeInsanityCheck,
  executeInteractObjective,
  executeLockDoor,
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
  executeWebStruggle,
  executeWyrdPower,
  getAdjacentDisarmableTraps,
  getAdjacentDoors,
  getAssistRecoveryTargets,
  getAvailableTacticsCards,
  getBestMeleeWeapon,
  getBlazeRollBonus,
  getBreachableDoors,
  getChargeTargets,
  getCoupDeGraceTargets,
  getEffectiveWeapon,
  getEnemyThreatTiles,
  getFighterMeleeWeapons,
  getFighterWyrdPowers,
  getFightTargets,
  getGlobalEnemyThreatTiles,
  getGroupActivationAllies,
  getInteractableObjective,
  getMaxChargeBonus,
  getOverseerTargets,
  getReachableTiles,
  getRetreatTiles,
  getShootableBarrels,
  getShootApCost,
  getSpecialMeleeTargets,
  getTile,
  getValidDeployTilesForFighter,
  getWeaponMode,
  isEngaged,
  isWeaponProfileOutOfAmmo,
  isWeaponProfileSpent,
  placeBoobyTrap,
  playUnderdogCard,
  removeBoobyTrap,
  repositionDeployedFighter,
  runAiActivationStep,
  setFighterMeleeMode,
  setFighterMeleeWeapon,
  setFighterWeaponMode,
  startGroupActivation,
  swapDeployedFighter,
  tileDistance,
  coordKey,
  coordsMatch,
  formatInches,
} from '../game/skirmishLogic';
import { getIntelligence, getWillpower } from '../game/characteristics';
import { getCoverGuides } from '../game/tacticalGuides';
import {
  clearActiveSkirmish,
  saveActiveSkirmish,
  saveAiDifficultyPref,
} from '../game/skirmishPersistence';
import {
  AiDifficulty,
  BoobyTrapType,
  FaithActId,
  HouseId,
  SkirmishVfxEvent,
  SkirmishFighter,
  SkirmishState,
  TacticsCardId,
  WyrdDisciplineId,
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

interface AiReplayMoment {
  id: string;
  round: number;
  actorId: string;
  actorName: string;
  actorHouseId: HouseId;
  headline: string;
  detail?: string;
  rolls?: string;
  kind: 'move' | 'charge' | 'shoot' | 'melee' | 'explosion' | 'action';
  from: { x: number; z: number; elevation: number };
  to: { x: number; z: number; elevation: number };
  vfx?: SkirmishVfxEvent;
}

/** Sound of an attack leaving the weapon. Events nobody attacked for stay silent unless they name a weapon. */
function playAttackSound(ev: SkirmishVfxEvent, burst: { rounds: number; interval: number } | null) {
  if (!ev.attackerId && !ev.weaponVisual) return;
  const visual = ev.weaponVisual;
  const inMelee = ev.type === 'melee' || ev.isExecution;
  // A gun used as a club does not go bang
  soundFX.playWeapon(inMelee && visual !== 'blade' && visual !== 'heavyaxe' ? 'heavyaxe' : visual || 'bolter', burst);
}

const CINEMATIC_CAM_KEY = 'necromunda_cinematic_cam_v1';
const COVER_GUIDES_KEY = 'necromunda_cover_guides_v1';

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const list = window.matchMedia(query);
    const update = () => setMatches(list.matches);
    update();
    list.addEventListener('change', update);
    return () => list.removeEventListener('change', update);
  }, [query]);
  return matches;
}

const AMBIENT_AUDIO_KEY = 'necromunda_ambient_v1';
const VOX_BARKS_KEY = 'necromunda_vox_v1';
const SPOKEN_VOX_KEY = 'necromunda_spoken_vox_v1';

function loadBoolPref(key: string, fallback: boolean): boolean {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : raw === '1';
  } catch {
    return fallback;
  }
}

/** Spots the fighter can reach in the current movement mode: a normal Move (or crawl), or Take Cover. */
function getMoveReach(state: SkirmishState, fighter: SkirmishFighter) {
  return getReachableTiles(state, fighter, 0, {
    mode: state.actionMode === 'take_cover' ? 'cover' : 'move',
  });
}

const isMoveMode = (mode: SkirmishState['actionMode']) => mode === 'move' || mode === 'take_cover';

export function SkirmishView({
  initialState,
  isCampaignBattle,
  onFinishBattle,
  onExit,
  onOpenMenu,
}: SkirmishViewProps) {
  const { openReminder } = useRuleReminder();
  const [state, setState] = useState<SkirmishState>(initialState);
  const [moveUndoState, setMoveUndoState] = useState<{
    prevState: SkirmishState;
    fighterId: string;
  } | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showPlates, setShowPlates] = useState(true);
  const [soundOn, setSoundOn] = useState(true);
  const [ambientOn, setAmbientOn] = useState<boolean>(() => loadBoolPref(AMBIENT_AUDIO_KEY, true));
  const [voxBarksOn, setVoxBarksOn] = useState<boolean>(() => loadBoolPref(VOX_BARKS_KEY, true));
  const [spokenVoxOn, setSpokenVoxOn] = useState<boolean>(() =>
    loadBoolPref(SPOKEN_VOX_KEY, false)
  );
  const [activeVoxBark, setActiveVoxBark] = useState<{
    id: number;
    fighterName: string;
    houseId: HouseId;
    team: 'player' | 'enemy';
    line: string;
    trigger: VoiceBarkTrigger;
  } | null>(null);
  const [inspectMode, setInspectMode] = useState(false);
  const [showLightingPanel, setShowLightingPanel] = useState(false);
  const [lightingScale, setLightingScale] = useState(0.6);
  const [showGlobalThreat, setShowGlobalThreat] = useState(false);
  const [showCoverGuides, setShowCoverGuides] = useState<boolean>(() => loadBoolPref(COVER_GUIDES_KEY, true));
  const [aiSpeed, setAiSpeed] = useState<1 | 2>(1);
  const [modelDetail, setModelDetail] = useState<ModelDetailPref>(() => loadModelDetailPref());
  const [cinematicCam, setCinematicCam] = useState<boolean>(() =>
    loadBoolPref(CINEMATIC_CAM_KEY, true)
  );
  const [lastAiTurnReplay, setLastAiTurnReplay] = useState<AiReplayMoment[]>([]);
  const [replayActive, setReplayActive] = useState(false);
  const [replayIndex, setReplayIndex] = useState(0);
  const [replayPaused, setReplayPaused] = useState(false);
  const [activeAiSpotlight, setActiveAiSpotlight] = useState<{
    name: string;
    role: string;
    actionLabel: string;
  } | null>(null);
  const [pendingTargetId, setPendingTargetId] = useState<string | null>(null);
  const [hoveredFighterId, setHoveredFighterId] = useState<string | null>(null);
  const [pendingMoveTile, setPendingMoveTile] = useState<{ x: number; z: number } | null>(null);
  const [hoverTile, setHoverTile] = useState<{ x: number; z: number } | null>(null);
  const [tutorialVisible, setTutorialVisible] = useState<boolean>(() => {
    try {
      return localStorage.getItem('necromunda_tutorial_v1') !== 'dismissed';
    } catch {
      return false;
    }
  });
  const [tutorialStep, setTutorialStep] = useState<number>(() =>
    initialState.phase === 'deploy' ? 0 : 1
  );
  const [hasMovedInTutorial, setHasMovedInTutorial] = useState(false);
  const [handoffPending, setHandoffPending] = useState<boolean>(false);
  const [skipHandoffPopups, setSkipHandoffPopups] = useState<boolean>(false);
  type CinematicBannerTone = 'player' | 'enemy' | 'round' | 'bottle' | 'hazard' | 'gold' | 'wyrd';
  interface CinematicBannerItem {
    id: number;
    eyebrow: string;
    title: string;
    subtitle?: string;
    houseId: HouseId;
    secondaryHouseId?: HouseId;
    tone: CinematicBannerTone;
    wide?: boolean;
    durationMs: number;
  }
  const [activeBanner, setActiveBanner] = useState<CinematicBannerItem | null>(null);
  const bannerQueueRef = useRef<CinematicBannerItem[]>([]);
  const bannerTimerRef = useRef<number | null>(null);
  const bannerSeqRef = useRef<number>(1);
  const [cinemaImpact, setCinemaImpact] = useState<{
    id: number;
    tone: 'ooa' | 'crit';
    letterbox: boolean;
  } | null>(null);
  const cinemaTimerRef = useRef<number | null>(null);
  const [killCaption, setKillCaption] = useState<{
    id: number;
    killerName: string;
    victimName: string;
    weaponName: string;
    killerHouseId: HouseId;
    victimHouseId: HouseId;
    isFirstBlood?: boolean;
    isExecution?: boolean;
  } | null>(null);
  const killCaptionTimerRef = useRef<number | null>(null);
  const [endViewTab, setEndViewTab] = useState<'honours' | 'ledger'>('honours');
  const [wyrdDisciplineTab, setWyrdDisciplineTab] = useState<WyrdDisciplineId | 'all'>('all');
  const [deployTrapType, setDeployTrapType] = useState<BoobyTrapType | null>(null);
  const deployTrapTypeRef = useRef<BoobyTrapType | null>(null);
  deployTrapTypeRef.current = deployTrapType;
  const battleAwards = useMemo(
    () => (state.status !== 'active' ? computeBattleAwards(state) : []),
    [state]
  );

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<NecromundaEngine | null>(null);
  const stateRef = useRef<SkirmishState>(state);
  const pendingMoveTileRef = useRef<{ x: number; z: number } | null>(pendingMoveTile);
  const cinematicCamRef = useRef<boolean>(cinematicCam);
  const aiSpeedRef = useRef<1 | 2>(aiSpeed);
  const voxBarksOnRef = useRef<boolean>(voxBarksOn);
  const lastBarkTimeRef = useRef<number>(0);
  const lastBarkLineRef = useRef<string | undefined>(undefined);
  const voxToastTimerRef = useRef<number | null>(null);
  const prevPlayerBottledRef = useRef<boolean>(initialState.playerBottled);
  const prevEnemyBottledRef = useRef<boolean>(initialState.enemyBottled);
  const prevActiveTeamRef = useRef<'player' | 'enemy'>(initialState.activeTeam);
  const prevBannerKeyRef = useRef<string>(`${initialState.phase}:${initialState.round}:${initialState.activeTeam}`);
  const prevRoundAnnouncedRef = useRef<number>(initialState.phase === 'battle' ? initialState.round : 0);
  const prevSubPlotDoneRef = useRef<boolean>(Boolean(initialState.playerSubPlot?.completed));
  const prevAshStormRef = useRef<number>(initialState.ashStormRounds || 0);
  const aiLastActorIdRef = useRef<string | null>(null);
  const aiTurnRecordKeyRef = useRef<string>('');

  aiSpeedRef.current = aiSpeed;

  const pumpBannerQueue = useCallback(() => {
    if (bannerTimerRef.current !== null) return;
    const next = bannerQueueRef.current.shift();
    if (!next) {
      setActiveBanner(null);
      return;
    }
    setActiveBanner(next);
    bannerTimerRef.current = window.setTimeout(() => {
      bannerTimerRef.current = null;
      if (bannerQueueRef.current.length > 0) {
        pumpBannerQueue();
      } else {
        setActiveBanner(null);
      }
    }, next.durationMs);
  }, []);

  const enqueueBanner = useCallback(
    (item: Omit<CinematicBannerItem, 'id'>, priority = false) => {
      const full: CinematicBannerItem = {
        ...item,
        id: Date.now() * 100 + (bannerSeqRef.current++ % 100),
      };
      if (priority) {
        bannerQueueRef.current.unshift(full);
      } else {
        // Keep queue fresh & bounded so rapid events never pile up stale banners
        if (bannerQueueRef.current.length >= 3) {
          bannerQueueRef.current.shift();
        }
        bannerQueueRef.current.push(full);
      }
      pumpBannerQueue();
    },
    [pumpBannerQueue]
  );

  useEffect(() => {
    return () => {
      if (bannerTimerRef.current !== null) window.clearTimeout(bannerTimerRef.current);
      if (cinemaTimerRef.current !== null) window.clearTimeout(cinemaTimerRef.current);
      if (killCaptionTimerRef.current !== null) window.clearTimeout(killCaptionTimerRef.current);
    };
  }, []);

  const triggerVoxBark = useCallback(
    (
      fighter: { name: string; houseId: HouseId; team: 'player' | 'enemy' },
      trigger: VoiceBarkTrigger,
      force = false
    ) => {
      if (!voxBarksOnRef.current) return;
      const now = Date.now();
      const cooldownMs = trigger === 'activate' ? 4200 : 850;
      if (!force && now - lastBarkTimeRef.current < cooldownMs) return;
      lastBarkTimeRef.current = now;

      const line = pickVoiceBark(fighter.houseId, trigger, lastBarkLineRef.current);
      lastBarkLineRef.current = line;

      const mood: 'normal' | 'alert' | 'triumph' | 'danger' =
        trigger === 'ooa' || trigger === 'crit' || trigger === 'blast'
          ? 'triumph'
          : trigger === 'bottle' || trigger === 'jam'
          ? 'danger'
          : trigger === 'overwatch'
          ? 'alert'
          : 'normal';

      soundFX.playVoxBark(fighter.houseId, line, mood);
      const id = now;
      setActiveVoxBark({
        id,
        fighterName: fighter.name,
        houseId: fighter.houseId,
        team: fighter.team,
        line,
        trigger,
      });

      if (voxToastTimerRef.current !== null) {
        window.clearTimeout(voxToastTimerRef.current);
      }
      voxToastTimerRef.current = window.setTimeout(() => {
        setActiveVoxBark((curr) => (curr && curr.id === id ? null : curr));
      }, 3000);
    },
    []
  );

  // Sync audio layer toggles to localStorage & UnderhiveAudio engine
  useEffect(() => {
    soundFX.setAmbientEnabled(ambientOn);
    try {
      window.localStorage.setItem(AMBIENT_AUDIO_KEY, ambientOn ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }, [ambientOn]);

  useEffect(() => {
    voxBarksOnRef.current = voxBarksOn;
    soundFX.setVoxEnabled(voxBarksOn);
    if (!voxBarksOn) setActiveVoxBark(null);
    try {
      window.localStorage.setItem(VOX_BARKS_KEY, voxBarksOn ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }, [voxBarksOn]);

  useEffect(() => {
    soundFX.setSpokenVoxEnabled(spokenVoxOn);
    try {
      window.localStorage.setItem(SPOKEN_VOX_KEY, spokenVoxOn ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }, [spokenVoxOn]);

  // Dynamic battle ambient drone atmosphere (normal, Pitch Black, Ash Storm)
  useEffect(() => {
    soundFX.setBattleAtmosphere(
      state.status === 'active',
      Boolean(state.pitchBlack),
      (state.ashStormRounds || 0) > 0
    );
  }, [state.status, state.pitchBlack, state.ashStormRounds]);

  useEffect(() => {
    return () => {
      soundFX.setBattleAtmosphere(false, false, false);
      if (voxToastTimerRef.current !== null) {
        window.clearTimeout(voxToastTimerRef.current);
      }
    };
  }, []);
  const replaySnapRef = useRef<ReturnType<NecromundaEngine['getCameraSnapshot']> | null>(null);
  const lastPlayedReplayKeyRef = useRef<string>('');
  stateRef.current = state;
  cinematicCamRef.current = cinematicCam;

  // Auto-save active battle progress to localStorage so closing/refreshing/exiting can resume seamlessly
  useEffect(() => {
    if (state.status === 'active') {
      saveActiveSkirmish(state, isCampaignBattle);
    } else {
      clearActiveSkirmish();
    }
  }, [state, isCampaignBattle]);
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

  const effectiveSelectedWeapon = useMemo(() => {
    if (!selectedFighter || !selectedWeapon) return null;
    return getEffectiveWeapon(selectedFighter, selectedWeapon);
  }, [selectedFighter, selectedWeapon]);

  const fighterMeleeWeapons = useMemo(() => {
    if (!selectedFighter) return [];
    return getFighterMeleeWeapons(selectedFighter);
  }, [selectedFighter]);

  const activeMeleeWeapon = useMemo(() => {
    if (!selectedFighter) return null;
    return getBestMeleeWeapon(selectedFighter);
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

  // On a phone the full control dock hides the floor being chosen, so it shrinks while moving
  const isSmallScreen = useMediaQuery('(max-width: 640px), (max-height: 500px)');
  const compactMoveDock = isSmallScreen && isPlayerControl && isMoveMode(state.actionMode);

  const deployTiles = useMemo(() => {
    if (!isDeployPhase || !selectedFighter) return [];
    if (!isHotSeat && selectedFighter.team !== 'player') return [];
    return getValidDeployTilesForFighter(state, selectedFighter);
  }, [isDeployPhase, selectedFighter, isHotSeat, state]);

  const reachableTiles = useMemo(() => {
    if (!isPlayerControl || !selectedFighter || !isMoveMode(state.actionMode)) return [];
    if (selectedFighter.condition === 'out_of_action') return [];
    return getMoveReach(state, selectedFighter);
  }, [isPlayerControl, selectedFighter, state]);

  // Tiles a second Move action could get to, so longer routes can be planned
  const secondMoveTiles = useMemo(() => {
    if (reachableTiles.length === 0 || !selectedFighter) return [];
    if (selectedFighter.condition !== 'standing' || selectedFighter.actionsRemaining < 2) return [];
    if (state.actionMode !== 'move') return [];
    const slowed = (selectedFighter.carryingLoot ? 1 : 0) + (selectedFighter.chronoSlowed ? 1 : 0);
    return getReachableTiles(state, selectedFighter, Math.max(1, selectedFighter.stats.m - slowed));
  }, [reachableTiles, selectedFighter, state]);

  const coverGuides = useMemo(() => {
    if (!showCoverGuides || !selectedFighter) return [];
    const spots = isDeployPhase ? deployTiles : reachableTiles;
    const floor = new Map<string, { x: number; z: number }>();
    spots.forEach((t) => {
      const x = Math.round(t.x);
      const z = Math.round(t.z);
      floor.set(`${x},${z}`, { x, z });
    });
    return getCoverGuides(state, selectedFighter, [...floor.values()]);
  }, [showCoverGuides, selectedFighter, isDeployPhase, deployTiles, reachableTiles, state]);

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
    if (!isPlayerControl || !selectedFighter || !isMoveMode(state.actionMode)) return null;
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
    if (!showGlobalThreat && !(isMoveMode(state.actionMode) && hasEnemyOverwatch)) {
      return null;
    }
    const friendlyTeam = isHotSeat ? state.activeTeam : 'player';
    return getGlobalEnemyThreatTiles(state, friendlyTeam);
  }, [isDeployPhase, showGlobalThreat, state, isHotSeat]);

  const availableChargeTargets = useMemo(() => {
    if (!isPlayerControl || !selectedFighter || selectedFighter.condition !== 'standing') return [];
    if (selectedFighter.actionsRemaining < 2) return [];
    return getChargeTargets(state, selectedFighter);
  }, [isPlayerControl, selectedFighter, state]);

  const chargeTargets = useMemo(() => {
    if (state.actionMode !== 'charge') return [];
    return availableChargeTargets;
  }, [state.actionMode, availableChargeTargets]);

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

  const breachableDoors = useMemo(() => {
    if (!isPlayerControl || !selectedFighter) return [];
    return getBreachableDoors(state, selectedFighter, selectedWeapon || undefined);
  }, [isPlayerControl, selectedFighter, selectedWeapon, state]);

  const adjacentDisarmableTraps = useMemo(() => {
    if (!isPlayerControl || !selectedFighter) return [];
    return getAdjacentDisarmableTraps(state, selectedFighter);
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

  // Turning costs an action, or nothing straight after a Move
  const canTurnNow = Boolean(
    isPlayerControl &&
      selectedFighter &&
      selectedFighter.condition === 'standing' &&
      selectedFighter.actionsRemaining >= 1 &&
      !selectedFighter.onFire &&
      !selectedFighter.webbed &&
      (selectedFighter.freeTurn || !fighterEngaged)
  );

  const canTakeCoverNow = Boolean(
    isPlayerControl &&
      selectedFighter &&
      selectedFighter.condition === 'standing' &&
      selectedFighter.actionsRemaining >= 1 &&
      !selectedFighter.onFire &&
      !selectedFighter.webbed &&
      !fighterEngaged &&
      !selectedFighter.hipShotReady
  );

  const grappleTargets = useMemo(() => {
    if (!isPlayerControl || !selectedFighter) return [];
    if (!selectedFighter.skills.includes('headbutt') && !selectedFighter.skills.includes('hurl')) return [];
    return getSpecialMeleeTargets(state, selectedFighter);
  }, [isPlayerControl, selectedFighter, state]);

  const overseerTargets = useMemo(() => {
    if (!isPlayerControl || !selectedFighter) return [];
    return getOverseerTargets(state, selectedFighter);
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
    return getFighterWyrdPowers(selectedFighter, state);
  }, [isPlayerControl, selectedFighter, state]);

  const wyrdDisciplines = useMemo(() => {
    const seen = new Set<WyrdDisciplineId>();
    const list: WyrdDisciplineId[] = [];
    for (const pid of wyrdPowers) {
      const disc = WYRD_POWERS[pid]?.discipline;
      if (disc && !seen.has(disc)) {
        seen.add(disc);
        list.push(disc);
      }
    }
    return list;
  }, [wyrdPowers]);

  const activeWyrdDiscipline: WyrdDisciplineId | 'all' = useMemo(() => {
    if (wyrdPowers.length <= 6 || wyrdDisciplines.length <= 1) return 'all';
    if (wyrdDisciplineTab !== 'all' && wyrdDisciplines.includes(wyrdDisciplineTab)) {
      return wyrdDisciplineTab;
    }
    return wyrdDisciplines[0];
  }, [wyrdPowers.length, wyrdDisciplines, wyrdDisciplineTab]);

  const visibleWyrdPowers = useMemo(() => {
    if (activeWyrdDiscipline === 'all') return wyrdPowers;
    return wyrdPowers.filter((pid) => WYRD_POWERS[pid]?.discipline === activeWyrdDiscipline);
  }, [wyrdPowers, activeWyrdDiscipline]);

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

  // Current tactical footing (Cover, Elevation, Enemy LOS exposure) for selected fighter
  const selectedPositionTactics = useMemo(() => {
    if (isDeployPhase || !selectedFighter || selectedFighter.condition === 'out_of_action') return null;
    if (selectedFighter.team !== state.activeTeam) return null;
    return evaluateDestinationTactics(state, selectedFighter, selectedFighter.x, selectedFighter.z);
  }, [isDeployPhase, selectedFighter, state]);

  // Live shootable target counts per weapon (so players see LOS counts BEFORE entering shoot mode)
  const weaponShootTargetsMap = useMemo(() => {
    const map = new Map<
      string,
      { enemy: SkirmishFighter; evalShot: ReturnType<typeof evaluateShot> }[]
    >();
    const canAim = selectedFighter?.condition === 'standing' || selectedFighter?.condition === 'pinned';
    if (!isPlayerControl || !selectedFighter || !canAim || fighterEngaged) {
      return map;
    }
    const enemies = state.fighters.filter(
      (f) => f.team !== selectedFighter.team && f.condition !== 'out_of_action'
    );
    for (const w of selectedFighter.weapons) {
      if (
        w.category === 'Melee' ||
        w.traits.includes('Smoke') ||
        selectedFighter.outOfAmmoIds.includes(w.id)
      ) {
        map.set(w.id, []);
        continue;
      }
      const list = enemies
        .map((enemy) => ({
          enemy,
          evalShot: evaluateShot(state, selectedFighter, enemy, w),
        }))
        .filter((item) => item.evalShot.canShoot)
        .sort((a, b) => {
          const aScore = a.evalShot.isTemplate ? 100 : a.evalShot.hitChancePct;
          const bScore = b.evalShot.isTemplate ? 100 : b.evalShot.hitChancePct;
          return bScore - aScore;
        });
      map.set(w.id, list);
    }
    return map;
  }, [isPlayerControl, selectedFighter, fighterEngaged, state]);

  const currentWeaponShootTargets = useMemo(() => {
    if (!selectedWeapon) return [];
    return weaponShootTargetsMap.get(selectedWeapon.id) || [];
  }, [selectedWeapon, weaponShootTargetsMap]);

  const validShootTargets = useMemo(() => {
    if (state.actionMode !== 'shoot') return [];
    return currentWeaponShootTargets;
  }, [state.actionMode, currentWeaponShootTargets]);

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

  const liveHoverShotPreview = useMemo(() => {
    if (
      !hoveredFighterId ||
      !isPlayerControl ||
      isDeployPhase ||
      !selectedFighter ||
      !selectedWeapon ||
      selectedFighter.team !== state.activeTeam ||
      selectedFighter.activated ||
      (selectedFighter.condition !== 'standing' && state.actionMode !== 'shoot') ||
      selectedWeapon.category === 'Melee' ||
      (state.actionMode !== 'shoot' && state.actionMode !== 'select')
    ) {
      return null;
    }
    const enemy = state.fighters.find((f) => f.id === hoveredFighterId);
    if (!enemy || enemy.condition === 'out_of_action' || enemy.team === selectedFighter.team) {
      return null;
    }
    return {
      enemy,
      evalShot: evaluateShot(state, selectedFighter, enemy, selectedWeapon),
    };
  }, [hoveredFighterId, isPlayerControl, isDeployPhase, selectedFighter, selectedWeapon, state]);

  const activeShotPreview = pendingShotPreview || liveHoverShotPreview;
  const isShotPreviewLocked = Boolean(pendingShotPreview);

  const tutorialHighlight =
    tutorialVisible && tutorialStep < TUTORIAL_STEPS.length
      ? TUTORIAL_STEPS[tutorialStep].highlight
      : null;

  const dismissTutorial = useCallback(() => {
    setTutorialVisible(false);
    try {
      localStorage.setItem('necromunda_tutorial_v1', 'dismissed');
    } catch {
      // ignore storage errors
    }
  }, []);

  // Organic Tutorial Coach auto-progression reacting to live tabletop actions
  useEffect(() => {
    if (!tutorialVisible || tutorialStep >= TUTORIAL_STEPS.length) return;
    if (tutorialStep === 0 && state.phase === 'battle') {
      setTutorialStep(1);
      return;
    }
    if (tutorialStep === 1 && hasMovedInTutorial) {
      setTutorialStep(2);
      return;
    }
    if (tutorialStep === 2 && (activeShotPreview || state.actionMode === 'shoot')) {
      if (activeShotPreview) {
        setTutorialStep(3);
      }
      return;
    }
    if (
      tutorialStep === 3 &&
      state.lastDiceRoll &&
      state.lastDiceRoll.team === state.activeTeam
    ) {
      setTutorialStep(4);
      return;
    }
    if (
      tutorialStep === 4 &&
      (state.round >= 2 ||
        state.fighters.some((f) => f.team === 'player' && f.onOverwatch) ||
        state.lastDiceRoll?.title === 'Close Combat' ||
        state.lastDiceRoll?.title === 'Charge Clash')
    ) {
      setTutorialStep(5);
      return;
    }
    if (
      tutorialStep === 5 &&
      (state.fighters.some((f) => f.team === 'player' && f.activated) || state.round >= 2)
    ) {
      setTutorialStep(6);
    }
  }, [
    tutorialVisible,
    tutorialStep,
    state.phase,
    state.actionMode,
    state.lastDiceRoll,
    state.round,
    state.fighters,
    state.activeTeam,
    hasMovedInTutorial,
    activeShotPreview,
  ]);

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

  // Resolves the charge first, because it can fall short or be stopped, then animates where it really ended
  const runCharge = useCallback((attackerId: string, targetId: string, lx: number, lz: number) => {
    const before = stateRef.current;
    const charger = before.fighters.find((f) => f.id === attackerId);
    if (!charger) return;
    const next = executeCharge(before, attackerId, targetId, lx, lz);
    const arrived = next.fighters.find((f) => f.id === attackerId);
    if (arrived && (arrived.x !== charger.x || arrived.z !== charger.z)) {
      const route = getReachableTiles(before, charger, getMaxChargeBonus(charger), { mode: 'charge' }).find((r) =>
        coordsMatch(r.x, r.z, arrived.x, arrived.z)
      );
      if (route?.path && route.path.length >= 2) {
        engineRef.current?.enqueueFighterPath(
          attackerId,
          route.path.map((pt) => ({
            x: pt.x,
            z: pt.z,
            elevation: getTile(before.arena, pt.x, pt.z)?.elevation ?? charger.elevation,
          })),
          true
        );
        engineRef.current?.setCameraTrackFighter(attackerId);
      }
    }
    soundFX.playDiceClatter();
    setPendingTargetId(null);
    setMoveUndoState(null);
    setState(next);
  }, []);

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
        soundFX.playDiceClatter();
        setPendingTargetId(null);
        setMoveUndoState(null);
        setState((currState) =>
          executeWyrdPower(currState, current.id, currState.pendingWyrdPower!, tapped.id)
        );
        return;
      }
    }

    if (current && s.actionMode === 'turn' && tapped.id !== current.id) {
      soundFX.playClick();
      setMoveUndoState(null);
      setState((currState) => executeTurn(currState, current.id, tapped.x, tapped.z));
      return;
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
          runCharge(current.id, tapped.id, match.landingTile.x, match.landingTile.z);
          return;
        }
      }

      if (s.actionMode === 'fight') {
        const opts = getFightTargets(s, current);
        const match = opts.find((o) => o.target.id === tapped.id);
        if (match) {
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
    if (
      s.phase === 'battle' &&
      tapped.team === s.activeTeam &&
      !tapped.activated &&
      tapped.id !== s.selectedFighterId
    ) {
      triggerVoxBark(tapped, 'activate');
    }
    setPendingTargetId(null);
    setPendingMoveTile(null);
    setState((currState) => ({
      ...currState,
      selectedFighterId: tapped.id,
      actionMode: 'select',
      pendingCardId: null,
    }));
  }, [triggerVoxBark, runCharge]);

  const commitMoveTo = useCallback((x: number, z: number) => {
    const s = stateRef.current;
    const current = s.fighters.find((f) => f.id === s.selectedFighterId);
    if (!current || current.team !== s.activeTeam || current.activated) return;
    const reach = getMoveReach(s, current);
    const match = reach.find((r) => coordsMatch(r.x, r.z, x, z));
    if (!match) return;
    setHasMovedInTutorial(true);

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

    const nextState = executeMove(s, current.id, match.x, match.z, s.actionMode === 'take_cover');
    const movedAfter = nextState.fighters.find((f) => f.id === current.id);
    // Only permit Undo if the move was pure (no leap roll, no Overwatch fire, no catwalk collapse, no extraction/escape, and AP remains)
    const isPureUndoableMove =
      !match.isLeap &&
      nextState.status === 'active' &&
      nextState.activeTeam === s.activeTeam &&
      nextState.round === s.round &&
      Boolean(movedAfter) &&
      !movedAfter!.activated &&
      movedAfter!.actionsRemaining > 0 &&
      movedAfter!.condition === current.condition &&
      movedAfter!.currentWounds === current.currentWounds &&
      (nextState.collapsedTiles?.length ?? 0) === (s.collapsedTiles?.length ?? 0) &&
      nextState.lootExtracted.player === s.lootExtracted.player &&
      nextState.lootExtracted.enemy === s.lootExtracted.enemy &&
      nextState.escapedFighters.player === s.escapedFighters.player &&
      nextState.escapedFighters.enemy === s.escapedFighters.enemy &&
      nextState.logs.length === s.logs.length + 1;

    setMoveUndoState(isPureUndoableMove ? { prevState: s, fighterId: current.id } : null);
    setState(nextState);
  }, []);

  const handleTapTile = useCallback(
    (x: number, z: number) => {
      const s = stateRef.current;
      if (s.status !== 'active') return;

      // Pre-Battle Deployment repositioning or Booby Trap placement (integer tile zones)
      if (s.phase === 'deploy') {
        const ix = Math.round(x);
        const iz = Math.round(z);
        const trapMode = deployTrapTypeRef.current;
        if (trapMode) {
          const team: 'player' | 'enemy' =
            s.playMode === 'hotseat' && s.fighters.find((f) => f.id === s.selectedFighterId)?.team === 'enemy'
              ? 'enemy'
              : 'player';
          const existingTrap = (s.boobyTraps || []).find(
            (t) => t.ownerTeam === team && t.x === ix && t.z === iz && !t.triggered
          );
          if (existingTrap) {
            soundFX.playClick();
            setState((currState) => removeBoobyTrap(currState, team, existingTrap.id));
            return;
          }
          const rem = s.trapsRemainingToPlace?.[team] ?? 0;
          if (rem > 0) {
            soundFX.playClick();
            setState((currState) => {
              const next = placeBoobyTrap(currState, team, ix, iz, trapMode);
              if ((next.trapsRemainingToPlace?.[team] ?? 0) <= 0) {
                setDeployTrapType(null);
              }
              return next;
            });
          }
          return;
        }
        const current = s.fighters.find((f) => f.id === s.selectedFighterId);
        if (!current) return;
        if (s.playMode !== 'hotseat' && current.team !== 'player') return;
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
        isMoveMode(s.actionMode) &&
        current.condition !== 'out_of_action'
      ) {
        const reach = getMoveReach(s, current);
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

      if (s.actionMode === 'turn') {
        if (Math.hypot(x - current.x, z - current.z) < 0.4) return;
        soundFX.playClick();
        setMoveUndoState(null);
        setState((currState) => executeTurn(currState, current.id, x, z));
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

  const handleHoverFighter = useCallback((fighterId: string | null) => {
    setHoveredFighterId(fighterId);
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
      onHoverFighter: handleHoverFighter,
      onInspectFighter: handleInspectFighter,
      onInspectTile: handleInspectTile,
    });
    engine.setCinematicCam(cinematicCamRef.current);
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
    handleHoverFighter,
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

  useEffect(() => {
    try {
      window.localStorage.setItem(COVER_GUIDES_KEY, showCoverGuides ? '1' : '0');
    } catch {
      // ignore storage quota errors
    }
  }, [showCoverGuides]);

  useEffect(() => {
    engineRef.current?.setCinematicCam(cinematicCam);
    try {
      window.localStorage.setItem(CINEMATIC_CAM_KEY, cinematicCam ? '1' : '0');
    } catch {
      // ignore storage quota errors
    }
  }, [cinematicCam]);

  useEffect(() => {
    saveModelDetailPref(modelDetail);
    engineRef.current?.setModelDetail(modelDetail);
  }, [modelDetail]);

  // --- SYNC FIGHTERS, WORLD PROPS, HIGHLIGHTS, ENEMY THREAT & 3D LOS/BLAST PREVIEW ---
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.syncFighters(state.fighters, state.selectedFighterId);
    engine.syncWorldProps(state);
    engine.setEnvironmentLighting(
      Boolean(state.pitchBlack),
      (state.ashStormRounds || 0) > 0,
      Boolean(state.acidRainActive)
    );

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
    } else if (isMoveMode(state.actionMode)) {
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
      const farKeys = new Set<string>();
      secondMoveTiles.forEach((r) => {
        const x = Math.round(r.x);
        const z = Math.round(r.z);
        const key = `${x},${z}`;
        if (moveFloorKeys.has(key) || farKeys.has(key)) return;
        farKeys.add(key);
        highlights.push({ x, z, kind: 'move_far' });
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
      if (activeShotPreview && activeShotPreview.evalShot.splashVictimIds.length > 0) {
        activeShotPreview.evalShot.splashVictimIds.forEach((vid) => {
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
    engine.setCoverGuides(coverGuides);

    // 3D Line-of-Sight Laser, Blast/Template Footprint, Move Path Preview & Target Head Tracking
    let losSpec: LosPreviewSpec | null = null;
    let areaSpec: AreaPreviewSpec | null = null;
    let movePathSpec: MovePathPreviewSpec | null = null;

    if (
      (state.actionMode === 'shoot' || state.actionMode === 'select') &&
      isPlayerControl &&
      selectedFighter &&
      selectedWeapon &&
      activeShotPreview
    ) {
      const ev = activeShotPreview.evalShot;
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
          x: activeShotPreview.enemy.x,
          z: activeShotPreview.enemy.z,
          elevation: activeShotPreview.enemy.elevation,
        },
        status,
        blockerPoint: ev.blockerPoint,
        strayRiskPoint: ev.strayRiskPoint,
        isVendetta: Boolean(ev.vendettaRivalry),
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
      isMoveMode(state.actionMode) &&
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
    secondMoveTiles,
    coverGuides,
    smokeTiles,
    validShootTargets,
    chargeTargets,
    fightTargets,
    adjacentDoors,
    interactableObjective,
    canAttackCoreNow,
    inspectedEnemyThreat,
    activeShotPreview,
    isPlayerControl,
    selectedFighter,
    selectedWeapon,
    wyrdTargets,
    globalEnemyThreat,
    showGlobalThreat,
    activeMoveReachTile,
    movePreviewTactics,
  ]);

  // --- TRIGGER VFX, AUDIO & VOX BARKS ON COMBAT EVENTS ---
  const lastVfxIdRef = useRef<string | null>(null);
  const [landedVfxId, setLandedVfxId] = useState<string | null>(null);
  useEffect(() => {
    if (state.lastVfx && state.lastVfx.id !== lastVfxIdRef.current) {
      const ev = state.lastVfx;
      lastVfxIdRef.current = ev.id;
      const onImpact = () => {
        setLandedVfxId(ev.id);
        const attacker = ev.attackerId
          ? stateRef.current.fighters.find((f) => f.id === ev.attackerId)
          : undefined;

        if (ev.type === 'ooa') {
          soundFX.playHit(true);
          soundFX.playSlowMoKill();
          if (attacker) triggerVoxBark(attacker, 'ooa', true);

          const fast = aiSpeedRef.current === 2;
          const impactId = Date.now();
          setCinemaImpact({
            id: impactId,
            tone: 'ooa',
            letterbox: cinematicCamRef.current,
          });
          if (cinemaTimerRef.current !== null) window.clearTimeout(cinemaTimerRef.current);
          cinemaTimerRef.current = window.setTimeout(
            () => setCinemaImpact((curr) => (curr && curr.id === impactId ? null : curr)),
            fast ? 720 : 1380
          );

          const targetFighter = ev.targetId
            ? stateRef.current.fighters.find((f) => f.id === ev.targetId)
            : undefined;
          const killerLabel = ev.killerName || attacker?.name || 'Underhive Fighter';
          const victimLabel = ev.victimName || targetFighter?.name || 'Target';
          const wepLabel = ev.weaponName || 'Lethal Strike';
          const capId = impactId + 1;
          setKillCaption({
            id: capId,
            killerName: killerLabel,
            victimName: victimLabel,
            weaponName: wepLabel,
            killerHouseId: attacker?.houseId || stateRef.current.playerHouseId,
            victimHouseId: targetFighter?.houseId || stateRef.current.enemyHouseId,
            isFirstBlood: ev.isFirstBlood,
            isExecution: ev.isExecution,
          });
          if (killCaptionTimerRef.current !== null) window.clearTimeout(killCaptionTimerRef.current);
          killCaptionTimerRef.current = window.setTimeout(
            () => setKillCaption((curr) => (curr && curr.id === capId ? null : curr)),
            fast ? 1450 : 2000
          );

          if (ev.isFirstBlood) {
            enqueueBanner(
              {
                eyebrow: 'First Blood Drawn',
                title: `${killerLabel} Eliminated ${victimLabel}`,
                subtitle: `${wepLabel} · +2 XP Takedown`,
                houseId: attacker?.houseId || stateRef.current.playerHouseId,
                tone: 'gold',
                wide: true,
                durationMs: 2000,
              },
              true
            );
          }
        } else if (ev.isMiss || ev.type === 'miss') {
          soundFX.playRicochet();
          if (ev.isJammed && attacker) {
            triggerVoxBark(attacker, 'jam', true);
          }
        } else if (ev.type === 'explosion' || ev.isBlast) {
          soundFX.playHit(false);
          soundFX.playCritSting();
          const impactId = Date.now();
          setCinemaImpact({ id: impactId, tone: 'crit', letterbox: false });
          if (cinemaTimerRef.current !== null) window.clearTimeout(cinemaTimerRef.current);
          cinemaTimerRef.current = window.setTimeout(
            () => setCinemaImpact((curr) => (curr && curr.id === impactId ? null : curr)),
            540
          );
          if (attacker) triggerVoxBark(attacker, 'blast');
        } else if (ev.isCrit) {
          soundFX.playHit(false);
          soundFX.playCritSting();
          const impactId = Date.now();
          setCinemaImpact({ id: impactId, tone: 'crit', letterbox: false });
          if (cinemaTimerRef.current !== null) window.clearTimeout(cinemaTimerRef.current);
          cinemaTimerRef.current = window.setTimeout(
            () => setCinemaImpact((curr) => (curr && curr.id === impactId ? null : curr)),
            500
          );
          if (attacker) triggerVoxBark(attacker, 'crit');
        } else if (ev.isJammed && attacker) {
          triggerVoxBark(attacker, 'jam', true);
        }
      };
      // Sounds, screen flashes and captions wait for the shot to leave the barrel and to land
      const engine = engineRef.current;
      if (engine) engine.spawnVfx(ev, { onFire: (burst) => playAttackSound(ev, burst), onImpact });
      else {
        playAttackSound(ev, null);
        onImpact();
      }
    }
  }, [state.lastVfx, triggerVoxBark, enqueueBanner]);

  // Bottle-Out klaxon alarm, vox panic callout & dramatic crimson banner
  useEffect(() => {
    if (state.playerBottled && !prevPlayerBottledRef.current) {
      prevPlayerBottledRef.current = true;
      soundFX.playBottleAlarm();
      enqueueBanner(
        {
          eyebrow: 'Morale Shattered',
          title: `${state.playerGangName} Bottled Out`,
          subtitle: 'Fighters must pass Cool checks each round or flee the sector',
          houseId: state.playerHouseId,
          tone: 'bottle',
          wide: true,
          durationMs: 2050,
        },
        true
      );
      const speaker =
        stateRef.current.fighters.find(
          (f) => f.team === 'player' && f.condition !== 'out_of_action' && f.role === 'Leader'
        ) ||
        stateRef.current.fighters.find(
          (f) => f.team === 'player' && f.condition !== 'out_of_action'
        ) ||
        stateRef.current.fighters.find((f) => f.team === 'player');
      if (speaker) triggerVoxBark(speaker, 'bottle', true);
    }
    if (state.enemyBottled && !prevEnemyBottledRef.current) {
      prevEnemyBottledRef.current = true;
      soundFX.playBottleAlarm();
      enqueueBanner(
        {
          eyebrow: 'Enemy Morale Broken',
          title: `${state.enemyGangName} Bottled Out`,
          subtitle: 'Rival fighters are breaking ranks under Cool pressure',
          houseId: state.enemyHouseId,
          tone: 'bottle',
          wide: true,
          durationMs: 2050,
        },
        true
      );
      const speaker =
        stateRef.current.fighters.find(
          (f) => f.team === 'enemy' && f.condition !== 'out_of_action' && f.role === 'Leader'
        ) ||
        stateRef.current.fighters.find(
          (f) => f.team === 'enemy' && f.condition !== 'out_of_action'
        ) ||
        stateRef.current.fighters.find((f) => f.team === 'enemy');
      if (speaker) triggerVoxBark(speaker, 'bottle', true);
    }
  }, [
    state.playerBottled,
    state.enemyBottled,
    state.playerGangName,
    state.enemyGangName,
    state.playerHouseId,
    state.enemyHouseId,
    triggerVoxBark,
    enqueueBanner,
  ]);

  // Sub-Plot Completion & Ash Storm Hazard Banners
  useEffect(() => {
    const done = Boolean(state.playerSubPlot?.completed);
    if (done && !prevSubPlotDoneRef.current && state.playerSubPlot) {
      prevSubPlotDoneRef.current = true;
      const plotDef = SUB_PLOTS[state.playerSubPlot.id];
      enqueueBanner({
        eyebrow: 'Sub-Plot Achieved',
        title: plotDef?.name || 'Secret Agenda Complete',
        subtitle: plotDef ? `+${plotDef.rewardCredits} Cr · +${plotDef.rewardRep} Rep bonus unlocked` : undefined,
        houseId: state.playerHouseId,
        tone: 'gold',
        wide: true,
        durationMs: 2000,
      });
    }
  }, [state.playerSubPlot, state.playerHouseId, enqueueBanner]);

  useEffect(() => {
    const rounds = state.ashStormRounds || 0;
    if (rounds > 0 && prevAshStormRef.current === 0) {
      enqueueBanner({
        eyebrow: 'Sector Hazard Shift',
        title: 'Choking Ash Storm Engulfs Dome',
        subtitle: `${rounds} rounds · 12" visibility cap · -1 to Ranged Hit`,
        houseId: state.activeTeam === 'player' ? state.playerHouseId : state.enemyHouseId,
        tone: 'hazard',
        wide: true,
        durationMs: 2000,
      });
    }
    prevAshStormRef.current = rounds;
  }, [state.ashStormRounds, state.activeTeam, state.playerHouseId, state.enemyHouseId, enqueueBanner]);

  // When an attack ends the battle, let it be seen before the results cover the board
  const [resultsReady, setResultsReady] = useState(state.status !== 'active');
  const activeVfxIdRef = useRef<string | null>(null);
  const lastVfxId = state.lastVfx?.id ?? null;
  useEffect(() => {
    if (state.status === 'active') {
      activeVfxIdRef.current = lastVfxId;
      setResultsReady(false);
      return;
    }
    const fast = aiSpeedRef.current === 2;
    const wait = lastVfxId === activeVfxIdRef.current ? 0 : lastVfxId !== landedVfxId ? 8000 : fast ? 800 : 1500;
    const timer = window.setTimeout(() => setResultsReady(true), wait);
    return () => window.clearTimeout(timer);
  }, [state.status, lastVfxId, landedVfxId]);
  const showResults = state.status !== 'active' && resultsReady;

  // Victory / Defeat fanfare
  useEffect(() => {
    if (!showResults) return;
    if (state.status === 'victory') {
      soundFX.playVictory();
    } else if (state.status === 'defeat') {
      soundFX.playDefeat();
    }
  }, [showResults, state.status]);

  // Dramatic Round Start / Priority Banner + Turn Transition Stingers
  useEffect(() => {
    if (state.status !== 'active' || state.phase !== 'battle' || handoffPending) return;
    const key = `${state.phase}:${state.round}:${state.activeTeam}`;
    if (key === prevBannerKeyRef.current) return;
    prevBannerKeyRef.current = key;

    const isNewRound = state.round !== prevRoundAnnouncedRef.current;
    if (isNewRound) {
      prevRoundAnnouncedRef.current = state.round;
      const prioIsPlayer = state.priorityTeam === 'player';
      const prioGang = prioIsPlayer ? state.playerGangName : state.enemyGangName;
      const prioHouse = prioIsPlayer ? state.playerHouseId : state.enemyHouseId;
      const otherHouse = prioIsPlayer ? state.enemyHouseId : state.playerHouseId;
      const hazardBits = [
        state.pitchBlack ? 'Pitch Black (12" Vis)' : null,
        (state.ashStormRounds || 0) > 0 ? 'Ash Storm (-1 Hit)' : null,
        state.badzoneCondition ? `Badzone: ${state.badzoneCondition.replace(/_/g, ' ')}` : null,
      ].filter(Boolean);

      soundFX.playPriorityFanfare(prioIsPlayer);
      enqueueBanner({
        eyebrow: `Round ${state.round} · Priority Roll`,
        title: `${prioGang} Seizes Priority`,
        subtitle:
          hazardBits.length > 0
            ? hazardBits.join(' · ')
            : `${BOOK_MISSIONS[state.arena.missionId]?.name || 'Underhive Skirmish'} · ${state.territoryName}`,
        houseId: prioHouse,
        secondaryHouseId: otherHouse,
        tone: 'round',
        wide: true,
        durationMs: 2050,
      });
      return;
    }

    const isPlayer = state.activeTeam === 'player';
    const gangName = isPlayer ? state.playerGangName : state.enemyGangName;
    const houseId = isPlayer ? state.playerHouseId : state.enemyHouseId;
    const eyebrow = `Round ${state.round}`;
    const title = isHotSeat
      ? `${isPlayer ? 'Player 1' : 'Player 2'} · ${gangName}`
      : isPlayer
      ? `Your Activation · ${gangName}`
      : `Rival Activation · ${gangName}`;

    soundFX.playTurnHorn(isPlayer);
    enqueueBanner({
      eyebrow,
      title,
      houseId,
      tone: isPlayer ? 'player' : 'enemy',
      wide: false,
      durationMs: 1450,
    });
  }, [
    state.status,
    state.phase,
    state.round,
    state.activeTeam,
    state.priorityTeam,
    state.playerGangName,
    state.enemyGangName,
    state.playerHouseId,
    state.enemyHouseId,
    state.pitchBlack,
    state.ashStormRounds,
    state.badzoneCondition,
    state.arena.missionId,
    state.territoryName,
    isHotSeat,
    handoffPending,
    enqueueBanner,
  ]);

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
    let waitingForImpact = false;
    let attackStartedAt = 0;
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
      // On a slow device the shot can take longer than the pause that follows it
      if (engineRef.current?.isAttackPlaying() && Date.now() - attackStartedAt < 8000) {
        waitingForImpact = true;
        schedule(120, runDirectorStep);
        return;
      }
      if (waitingForImpact) {
        waitingForImpact = false;
        schedule(fast ? 300 : 800, runDirectorStep);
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
        triggerVoxBark(nextActor, 'activate');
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
            reach = getReachableTiles(curr, prevEnemy, getMaxChargeBonus(prevEnemy), { mode: 'charge' });
            pathTile = reach.find((r) => coordsMatch(r.x, r.z, movedEnemy.x, movedEnemy.z));
          }
          if (!pathTile) {
            reach = getReachableTiles(curr, prevEnemy, 0, { mode: 'cover' });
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
        // When Cinematic Action Cam is enabled, spawnVfx automatically frames the shot/blast
        if (!cinematicCamRef.current) {
          engineRef.current?.focusActionSpan(
            { x: newVfx.from.x, z: newVfx.from.z, elevation: newVfx.from.y },
            { x: newVfx.to.x, z: newVfx.to.z, elevation: newVfx.to.y }
          );
        }
      } else if (nextActor) {
        engineRef.current?.focusOnWorldTile(nextActor.x, nextActor.z, nextActor.elevation);
      }

      if (newVfx) {
        // The weapon and hit sounds play with the effect itself
        if (movedEnemy) soundFX.playMove();
      } else if (movedEnemy) {
        soundFX.playMove();
      } else {
        soundFX.playClick();
      }

      const newestLog = next.logs[0];
      const hasFreshLog = Boolean(newestLog && newestLog.id !== curr.logs[0]?.id);
      const headline = newestLog?.headline || 'Acting…';
      if (nextActor) {
        setActiveAiSpotlight({
          name: nextActor.name,
          role: nextActor.role,
          actionLabel: headline,
        });
      }

      // Record key AI turn moments so the player can replay the rival turn anytime
      const turnKey = `${curr.round}:${curr.logs.length === 0 ? 'start' : curr.activeTeam}`;
      const isNewTurnBatch = aiTurnRecordKeyRef.current !== `${curr.round}:enemy`;
      const actorForRecord = movedEnemy || nextActor;
      if (actorForRecord && (newVfx || movedEnemy || (hasFreshLog && !/ends activation/i.test(headline)))) {
        const prevActor = curr.fighters.find((pf) => pf.id === actorForRecord.id) || actorForRecord;
        const momentKind: AiReplayMoment['kind'] = isChargeMove
          ? 'charge'
          : newVfx
          ? newVfx.type === 'explosion' || newVfx.isBlast
            ? 'explosion'
            : newVfx.type === 'melee'
            ? 'melee'
            : 'shoot'
          : movedEnemy
          ? 'move'
          : 'action';
        const recordedMoment: AiReplayMoment = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          round: curr.round,
          actorId: actorForRecord.id,
          actorName: actorForRecord.name,
          actorHouseId: actorForRecord.houseId,
          headline,
          detail: hasFreshLog ? newestLog?.detail : undefined,
          rolls: hasFreshLog ? newestLog?.rolls : undefined,
          kind: momentKind,
          from: newVfx
            ? { x: newVfx.from.x, z: newVfx.from.z, elevation: newVfx.from.y }
            : { x: prevActor.x, z: prevActor.z, elevation: prevActor.elevation },
          to: newVfx
            ? { x: newVfx.to.x, z: newVfx.to.z, elevation: newVfx.to.y }
            : { x: actorForRecord.x, z: actorForRecord.z, elevation: actorForRecord.elevation },
          vfx: newVfx || undefined,
        };
        if (isNewTurnBatch) {
          aiTurnRecordKeyRef.current = `${curr.round}:enemy`;
          setLastAiTurnReplay([recordedMoment]);
        } else {
          setLastAiTurnReplay((prev) => [...prev.slice(-13), recordedMoment]);
        }
      } else if (isNewTurnBatch && turnKey) {
        aiTurnRecordKeyRef.current = `${curr.round}:enemy`;
        setLastAiTurnReplay([]);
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

      // Attacks take a moment to aim, fire and land before their result shows
      if (newVfx) {
        attackStartedAt = Date.now();
        nextDelay += fast ? 100 : 250;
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

  // --- TACTICAL REPLAY PLAYBACK CONTROLLER ---
  const stopAiReplay = useCallback((restoreCamera = true) => {
    setReplayActive(false);
    setReplayPaused(false);
    lastPlayedReplayKeyRef.current = '';
    if (restoreCamera && replaySnapRef.current) {
      const snap = replaySnapRef.current;
      engineRef.current?.restoreCameraSnapshot(snap.pos, snap.target);
    }
    replaySnapRef.current = null;
  }, []);

  const startAiReplay = useCallback(() => {
    if (lastAiTurnReplay.length === 0) return;
    soundFX.playClick();
    setShowLog(false);
    setShowLightingPanel(false);
    setInspectMode(false);
    setPendingTargetId(null);
    setPendingMoveTile(null);
    if (!replaySnapRef.current && engineRef.current) {
      replaySnapRef.current = engineRef.current.getCameraSnapshot();
    }
    lastPlayedReplayKeyRef.current = '';
    setReplayIndex(0);
    setReplayPaused(false);
    setReplayActive(true);
  }, [lastAiTurnReplay.length]);

  const stepAiReplay = useCallback(
    (delta: -1 | 1) => {
      if (lastAiTurnReplay.length === 0) return;
      soundFX.playClick();
      lastPlayedReplayKeyRef.current = '';
      setReplayIndex((idx) => {
        const next = idx + delta;
        if (next < 0) return 0;
        if (next >= lastAiTurnReplay.length) return lastAiTurnReplay.length - 1;
        return next;
      });
    },
    [lastAiTurnReplay.length]
  );

  // Stop replay automatically if rival turn resumes or battle concludes
  useEffect(() => {
    if (replayActive && (state.status !== 'active' || state.activeTeam !== 'player')) {
      stopAiReplay(false);
    }
  }, [replayActive, state.status, state.activeTeam, stopAiReplay]);

  // Drive camera choreography, 3D VFX replay & timed progression for each recorded AI moment
  useEffect(() => {
    if (!replayActive) return;
    const moment = lastAiTurnReplay[replayIndex];
    if (!moment) {
      stopAiReplay(true);
      return;
    }

    const playKey = `${moment.id}:${replayIndex}`;
    if (lastPlayedReplayKeyRef.current !== playKey) {
      lastPlayedReplayKeyRef.current = playKey;
      const engine = engineRef.current;
      if (engine) {
        if (moment.vfx) {
          const ev = moment.vfx;
          engine.spawnVfx(ev, {
            replay: true,
            onFire: (burst) => playAttackSound(ev, burst),
            onImpact: () => {
              if (ev.type === 'ooa') soundFX.playHit(true);
              else if (ev.isMiss || ev.type === 'miss') soundFX.playRicochet();
              else if (ev.type === 'explosion' || ev.isBlast || ev.isCrit) soundFX.playHit(false);
            },
          });
        } else if (moment.kind === 'move' || moment.kind === 'charge') {
          engine.focusActionSpan(moment.from, moment.to);
          engine.spawnReplayMoveArc(
            moment.from,
            moment.to,
            moment.kind === 'charge' ? 0xf97316 : 0xf87171,
            moment.kind === 'charge' ? 'CHARGE' : 'MOVED'
          );
          soundFX.playMove();
        } else {
          engine.focusOnWorldTile(moment.to.x, moment.to.z, moment.to.elevation);
          engine.spawnReplayMoveArc(moment.from, moment.to, 0xfbbf24);
          soundFX.playClick();
        }
      }
    }

    if (replayPaused) return;

    const holdMs = moment.vfx
      ? moment.vfx.type === 'ooa' || moment.vfx.isBlast || moment.vfx.type === 'explosion'
        ? 2500
        : 2050
      : 1650;

    const timer = window.setTimeout(() => {
      if (replayIndex + 1 < lastAiTurnReplay.length) {
        setReplayIndex((i) => i + 1);
      } else {
        stopAiReplay(true);
      }
    }, holdMs);

    return () => window.clearTimeout(timer);
  }, [replayActive, replayIndex, replayPaused, lastAiTurnReplay, stopAiReplay]);

  // --- ACTION HANDLERS ---
  const setMode = (mode: SkirmishState['actionMode']) => {
    if (replayActive) stopAiReplay(false);
    soundFX.playClick();
    setPendingMoveTile(null);
    const nextMode = stateRef.current.actionMode === mode ? 'select' : mode;
    if (nextMode === 'shoot' && currentWeaponShootTargets.length > 0) {
      // Auto-select the highest-hit-chance target so LOS laser + odds appear immediately
      const bestTarget = currentWeaponShootTargets[0].enemy;
      setPendingTargetId(bestTarget.id);
    } else {
      setPendingTargetId(null);
    }
    if (nextMode === 'move' && isSmallScreen && selectedFighter) {
      engineRef.current?.focusOnWorldTile(selectedFighter.x, selectedFighter.z, selectedFighter.elevation);
    }
    setState((s) => ({ ...s, actionMode: nextMode }));
  };

  const handleConfirmFire = (targetId: string) => {
    if (!selectedFighter || !selectedWeapon) return;
    soundFX.playDiceClatter();
    setPendingTargetId(null);
    setMoveUndoState(null);
    setState((s) => executeShoot(s, selectedFighter.id, targetId));
  };

  const handleConfirmCharge = (target: SkirmishFighter, lx: number, lz: number) => {
    if (!selectedFighter) return;
    runCharge(selectedFighter.id, target.id, lx, lz);
  };

  const handleConfirmFight = (target: SkirmishFighter) => {
    if (!selectedFighter) return;
    soundFX.playDiceClatter();
    setPendingTargetId(null);
    setMoveUndoState(null);
    setState((s) => executeFight(s, selectedFighter.id, target.id));
  };

  const handleStandUp = () => {
    if (!selectedFighter) return;
    soundFX.playStandUp();
    setMoveUndoState(null);
    setState((s) => executeStandUp(s, selectedFighter.id));
  };

  const handleReload = () => {
    if (!selectedFighter) return;
    soundFX.playReload();
    soundFX.playDiceClatter();
    setMoveUndoState(null);
    setState((s) => executeReload(s, selectedFighter.id));
  };

  const handleBlazeRoll = (dropAndRoll: boolean) => {
    if (!selectedFighter) return;
    soundFX.playClick();
    setMoveUndoState(null);
    setState((s) => executeBlazeRoll(s, selectedFighter.id, dropAndRoll));
  };

  /** Actions that only need the fighter, and at most one target. */
  const runSpecialAction = (run: (s: SkirmishState, fighterId: string) => SkirmishState) => {
    if (!selectedFighter) return;
    soundFX.playDiceClatter();
    setPendingTargetId(null);
    setMoveUndoState(null);
    setState((s) => run(s, selectedFighter.id));
  };

  const handleWebStruggle = () => {
    if (!selectedFighter) return;
    soundFX.playDiceClatter();
    setMoveUndoState(null);
    setState((s) => executeWebStruggle(s, selectedFighter.id));
  };

  const handleInsanityCheck = () => {
    if (!selectedFighter) return;
    soundFX.playDiceClatter();
    setMoveUndoState(null);
    setState((s) => executeInsanityCheck(s, selectedFighter.id));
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
    soundFX.playOverwatch();
    triggerVoxBark(selectedFighter, 'overwatch');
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
    setPendingTargetId(null);
    setMoveUndoState(null);
    setState((s) => executeCoupDeGrace(s, selectedFighter.id, targetId));
  };

  const handleToggleDoor = (dx: number, dz: number) => {
    if (!selectedFighter) return;
    soundFX.playDoorHydraulic();
    setPendingTargetId(null);
    setMoveUndoState(null);
    setState((s) => executeToggleDoor(s, selectedFighter.id, dx, dz));
  };

  const handleLockDoor = (dx: number, dz: number) => {
    if (!selectedFighter) return;
    soundFX.playDoorHydraulic();
    setPendingTargetId(null);
    setMoveUndoState(null);
    setState((s) => executeLockDoor(s, selectedFighter.id, dx, dz));
  };

  const handleHackDoor = (dx: number, dz: number) => {
    if (!selectedFighter) return;
    soundFX.playClick();
    soundFX.playDiceClatter();
    setPendingTargetId(null);
    setMoveUndoState(null);
    setState((s) => executeHackDoor(s, selectedFighter.id, dx, dz));
  };

  const handleBreachDoor = (dx: number, dz: number, viaMelee = false) => {
    if (!selectedFighter) return;
    soundFX.playDiceClatter();
    setPendingTargetId(null);
    setMoveUndoState(null);
    setState((s) => executeBreachDoor(s, selectedFighter.id, dx, dz, viaMelee));
  };

  const handleDisarmTrap = (trapId: string) => {
    if (!selectedFighter) return;
    soundFX.playClick();
    soundFX.playDiceClatter();
    setPendingTargetId(null);
    setMoveUndoState(null);
    setState((s) => executeDisarmTrap(s, selectedFighter.id, trapId));
  };

  const handleSetWeaponMode = (weaponId: string, mode: 'primary' | 'alt') => {
    if (!selectedFighter) return;
    soundFX.playClick();
    setPendingTargetId(null);
    setState((s) => setFighterWeaponMode(s, selectedFighter.id, weaponId, mode));
  };

  const handleSetMeleeWeapon = (weaponId: string) => {
    if (!selectedFighter) return;
    soundFX.playClick();
    setState((s) => setFighterMeleeWeapon(s, selectedFighter.id, weaponId));
  };

  const handleToggleMeleeSplit = () => {
    if (!selectedFighter) return;
    soundFX.playClick();
    const nextMode = selectedFighter.meleeAttackMode === 'split' ? 'single' : 'split';
    setState((s) => setFighterMeleeMode(s, selectedFighter.id, nextMode));
  };

  const handleInteractObjective = () => {
    if (!selectedFighter) return;
    soundFX.playClick();
    setPendingTargetId(null);
    setMoveUndoState(null);
    setState((s) => executeInteractObjective(s, selectedFighter.id));
  };

  const handleFreeCaptive = () => {
    if (!selectedFighter) return;
    soundFX.playClick();
    setPendingTargetId(null);
    setMoveUndoState(null);
    setState((s) => executeFreeCaptive(s, selectedFighter.id));
  };

  const handleAttackGenerator = () => {
    if (!selectedFighter) return;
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

  const canUndoMove = Boolean(
    moveUndoState &&
      isPlayerControl &&
      selectedFighter &&
      selectedFighter.id === moveUndoState.fighterId
  );

  const handleUndoMove = () => {
    if (!moveUndoState || !selectedFighter || selectedFighter.id !== moveUndoState.fighterId) {
      return;
    }
    soundFX.playClick();
    setPendingTargetId(null);
    setPendingMoveTile(null);
    engineRef.current?.clearFighterPath(moveUndoState.fighterId);
    setState(moveUndoState.prevState);
    setMoveUndoState(null);
  };

  const handleCycleReadyFighter = (delta: 1 | -1) => {
    if (readyActiveTeamFighters.length === 0) return;
    soundFX.playClick();
    setPendingTargetId(null);
    setPendingMoveTile(null);
    setMoveUndoState(null);
    const currIdx = readyActiveTeamFighters.findIndex((f) => f.id === state.selectedFighterId);
    const nextIdx =
      currIdx === -1
        ? 0
        : (currIdx + delta + readyActiveTeamFighters.length) % readyActiveTeamFighters.length;
    const nextF = readyActiveTeamFighters[nextIdx];
    if (state.phase === 'battle') {
      triggerVoxBark(nextF, 'activate');
    }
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
    soundFX.setEnabled(next);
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

  // Desktop Keyboard Shortcuts (ergonomic tactical flow, zero interference with inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (
        (e.metaKey || e.ctrlKey) &&
        !e.altKey &&
        !e.shiftKey &&
        e.key.toLowerCase() === 'z'
      ) {
        if (!showRules && !handoffPending && state.status === 'active' && canUndoMove) {
          e.preventDefault();
          handleUndoMove();
        }
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'Escape') {
        if (replayActive) {
          stopAiReplay(true);
          return;
        }
        if (showRules) {
          setShowRules(false);
          return;
        }
        if (showLog) {
          setShowLog(false);
          return;
        }
        if (showLightingPanel) {
          setShowLightingPanel(false);
          return;
        }
        if (inspectMode) {
          setInspectMode(false);
          return;
        }
        if (pendingMoveTile || pendingTargetId) {
          soundFX.playClick();
          setPendingMoveTile(null);
          setPendingTargetId(null);
          return;
        }
        if (state.actionMode !== 'select') {
          soundFX.playClick();
          setState((s) => ({ ...s, actionMode: 'select', pendingCardId: null, pendingWyrdPower: null }));
        }
        return;
      }

      if (showRules || handoffPending || state.status !== 'active') return;

      const key = e.key.toLowerCase();
      if (key === 'c') {
        soundFX.playClick();
        setCinematicCam((v) => !v);
        return;
      }
      if (key === 'p' && !isHotSeat && !isDeployPhase && isPlayerControl && lastAiTurnReplay.length > 0) {
        if (replayActive) {
          stopAiReplay(true);
        } else {
          startAiReplay();
        }
        return;
      }
      if (key === 'q') {
        engineRef.current?.rotateCameraStep(-1);
        return;
      }
      if (key === 'e') {
        engineRef.current?.rotateCameraStep(1);
        return;
      }
      if (key === 'h') {
        setDockCollapsed((c) => !c);
        return;
      }
      if (key === 't' && !isDeployPhase) {
        soundFX.playClick();
        setShowGlobalThreat((v) => !v);
        return;
      }
      if (key === 'f' && selectedFighter) {
        engineRef.current?.setCameraPreset('focus', {
          x: selectedFighter.x,
          z: selectedFighter.z,
          elevation: selectedFighter.elevation,
        });
        return;
      }
      if (key === 'v' && selectedFighter) {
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
        );
        return;
      }
      if (e.key === 'Tab' && isHumanTurn && readyActiveTeamFighters.length > 0) {
        e.preventDefault();
        handleCycleReadyFighter(e.shiftKey ? -1 : 1);
        return;
      }

      if (!isPlayerControl || !selectedFighter) return;

      if ((e.key === ' ' || e.key === 'Enter') && pendingMoveTile) {
        e.preventDefault();
        commitMoveTo(pendingMoveTile.x, pendingMoveTile.z);
        return;
      }
      if ((e.key === ' ' || e.key === 'Enter') && pendingShotPreview?.evalShot.canShoot) {
        e.preventDefault();
        handleConfirmFire(pendingShotPreview.enemy.id);
        return;
      }
      if (
        key === '1' &&
        selectedFighter.actionsRemaining >= 1 &&
        !fighterEngaged &&
        !selectedFighter.onFire
      ) {
        setMode('move');
      } else if (
        key === '2' &&
        selectedFighter.condition === 'standing' &&
        selectedWeapon &&
        selectedWeapon.category !== 'Melee' &&
        !fighterEngaged &&
        selectedFighter.actionsRemaining >= getShootApCost(selectedFighter, selectedWeapon)
      ) {
        setMode('shoot');
      } else if (key === '3' && selectedFighter.condition === 'standing') {
        if (fighterEngaged && selectedFighter.actionsRemaining >= 1) {
          setMode('fight');
        } else if (!fighterEngaged && selectedFighter.actionsRemaining >= 2) {
          setMode('charge');
        }
      } else if (
        key === '4' &&
        selectedFighter.condition === 'standing' &&
        !fighterEngaged &&
        !selectedFighter.aimed &&
        selectedFighter.actionsRemaining >= 1
      ) {
        handleAim();
      } else if (key === 'z' && canUndoMove) {
        e.preventDefault();
        handleUndoMove();
      } else if (key === 'o' && canOverwatchNow) {
        handleOverwatch();
      } else if (
        key === 'r' &&
        selectedFighter.condition === 'standing' &&
        selectedWeapon &&
        selectedFighter.outOfAmmoIds.includes(selectedWeapon.id) &&
        selectedFighter.actionsRemaining >= 1
      ) {
        handleReload();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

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
        <div className="flex items-center gap-2.5 min-w-0">
          {onOpenMenu && <AppNavMenuButton onOpen={onOpenMenu} compact />}
          <HouseCrest houseId={activeTeamHouseId} size={28} className="shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-display text-sm font-bold text-white truncate">
                {isHotSeat
                  ? `${activePlayerLabel}: ${activeTeamGangName}`
                  : `${state.territoryName} · ${BOOK_MISSIONS[state.arena.missionId]?.name || 'Skirmish'}`}
              </span>
              {state.generatorTarget && (
                <span className="hidden md:inline text-[11px] font-mono-tabular font-semibold text-[#fb923c] whitespace-nowrap shrink-0">
                  Core {state.generatorTarget.wounds}/{state.generatorTarget.maxWounds}W
                </span>
              )}
              {state.arena.missionId === 'looters' && (
                <span className="hidden md:inline text-[11px] font-mono-tabular font-semibold text-[#38bdf8] whitespace-nowrap shrink-0">
                  Loot {state.lootExtracted.player}/2 – {state.lootExtracted.enemy}/2
                </span>
              )}
              {state.arena.missionId === 'ambush' && (
                <span className="hidden md:inline text-[11px] font-mono-tabular font-semibold text-[#4ade80] whitespace-nowrap shrink-0">
                  Escaped {state.escapedFighters.player}/2
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-mono-tabular text-[#94a3b8] truncate">
              <span className="text-[#e89b2d] font-semibold">
                {isDeployPhase ? 'Deploy' : `Rd ${state.round}`}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-[#38bdf8] font-semibold">
                {HOUSES[state.playerHouseId].shortName} {playerAliveCount}
              </span>
              <span className="text-[#64748b]">vs</span>
              <span className="text-[#f87171] font-semibold">
                {enemyAliveCount} {HOUSES[state.enemyHouseId].shortName}
              </span>
              {!isDeployPhase && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className={state.activeTeam === 'player' ? 'text-[#cbd5e1]' : 'text-[#fca5a5]'}>
                    {readyActiveTeamFighters.length} ready
                  </span>
                </>
              )}
              {state.stealthMode && (
                <>
                  <span aria-hidden="true">·</span>
                  <LongPressRule
                    reminder={getStatusReminder('stealth_alarm')}
                    className={
                      state.alarmRaised
                        ? 'text-[#f87171] font-semibold underline decoration-dotted cursor-help'
                        : 'text-[#fbbf24] font-semibold underline decoration-dotted cursor-help'
                    }
                  >
                    {state.alarmRaised
                      ? 'ALARM RAISED'
                      : `Stealth · ${
                          state.fighters.filter(
                            (f) => f.team === 'enemy' && f.condition !== 'out_of_action' && f.isSentry
                          ).length
                        } Sentries`}
                  </LongPressRule>
                </>
              )}
              {state.pitchBlack && (
                <>
                  <span aria-hidden="true">·</span>
                  <LongPressRule
                    reminder={getStatusReminder('pitch_black')}
                    className="text-[#a5b4fc] underline decoration-dotted cursor-help"
                  >
                    Pitch Black 6&quot;
                  </LongPressRule>
                </>
              )}
              {(state.gravitonZones?.length || 0) > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <LongPressRule
                    reminder={getStatusReminder('graviton_well')}
                    className="text-[#a5b4fc] font-semibold underline decoration-dotted cursor-help"
                  >
                    Grav Well ({state.gravitonZones!.length})
                  </LongPressRule>
                </>
              )}
              {(state.ashStormRounds || 0) > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <LongPressRule
                    reminder={getStatusReminder('ash_storm')}
                    className="text-[#fcd34d] underline decoration-dotted cursor-help"
                  >
                    Ash Storm ({state.ashStormRounds}rd)
                  </LongPressRule>
                </>
              )}
              {state.acidRainActive && (
                <>
                  <span aria-hidden="true">·</span>
                  <LongPressRule
                    reminder={getStatusReminder('acid_rain')}
                    className="text-[#a3e635] underline decoration-dotted cursor-help"
                  >
                    Acid Rain (-1 Sv)
                  </LongPressRule>
                </>
              )}
              {state.arena.missionId === 'king_of_the_spire' && state.spirePoints && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#38bdf8] font-semibold">
                    Spire {state.spirePoints.player}–{state.spirePoints.enemy}/3
                  </span>
                </>
              )}
              {state.playerSubPlot && SUB_PLOTS[state.playerSubPlot.id] && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      state.playerSubPlot.completed
                        ? 'text-[#4ade80] font-semibold'
                        : 'text-[#fde68a]'
                    }
                    title={SUB_PLOTS[state.playerSubPlot.id].summary}
                  >
                    {SUB_PLOTS[state.playerSubPlot.id].name} (
                    {state.playerSubPlot.completed
                      ? 'Done'
                      : `${state.playerSubPlot.progress}/${state.playerSubPlot.target}`}
                    )
                  </span>
                </>
              )}
              {state.activeBadzoneEvent && state.activeBadzoneEvent.id !== 'calm' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className="text-[#fb923c]"
                    title={state.activeBadzoneEvent.summary}
                  >
                    2D6={state.activeBadzoneEvent.roll}: {state.activeBadzoneEvent.name}
                  </span>
                </>
              )}
              {activeTeamHouseId === 'cawdor' && state.cawdorFaithDice && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#fbbf24]">
                    Faith {state.cawdorFaithDice[state.activeTeam]}
                  </span>
                </>
              )}
              {state.groupActivationChain && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#c084fc] font-semibold">
                    Chain +{state.groupActivationChain.remaining}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {isHumanTurn &&
            state.round >= 2 &&
            !(state.activeTeam === 'player' ? state.playerBottled : state.enemyBottled) && (
              <button
                onClick={handleVoluntaryBottle}
                title="Voluntarily Bottle Out (Round 2+): triggers Cool checks to withdraw your gang and save fighters"
                className="min-h-[40px] px-2.5 flex items-center gap-1 rounded-lg bg-[#241618] hover:bg-[#3a1f22] border border-[#7f1d1d] text-xs font-semibold text-[#fca5a5] transition-colors whitespace-nowrap"
              >
                <Flag className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Bottle Out</span>
              </button>
            )}
          {!isHotSeat && !isDeployPhase && isPlayerControl && lastAiTurnReplay.length > 0 && (
            <button
              onClick={() => (replayActive ? stopAiReplay(true) : startAiReplay())}
              aria-label={replayActive ? 'Stop AI turn replay' : 'Replay last rival turn'}
              title={
                replayActive
                  ? 'Stop Replay (Esc / P)'
                  : `Replay Last Rival Turn (${lastAiTurnReplay.length} moments) (P)`
              }
              className={`min-h-[40px] min-w-[40px] sm:px-2.5 flex items-center justify-center gap-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                replayActive
                  ? 'bg-[#e89b2d] text-[#0e1114]'
                  : 'text-[#cbd5e1] hover:text-white hover:bg-[#1e2630]'
              }`}
            >
              <Clapperboard className="w-4 h-4" />
              <span className="hidden md:inline">Replay</span>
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
                  ? 'Hide Enemy Threat & Overwatch Zones (T)'
                  : 'Show All Enemy Threat & Overwatch Zones (T)'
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
            aria-label="Display and view settings"
            title="Display, lighting, plates, AI speed, and hotkeys"
            className={`min-h-[40px] min-w-[40px] sm:px-2.5 flex items-center justify-center gap-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              showLightingPanel
                ? 'bg-[#e89b2d] text-[#0e1114]'
                : 'text-[#cbd5e1] hover:text-white hover:bg-[#1e2630]'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span className="hidden md:inline">View</span>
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
            title="Combat log"
            className={`min-h-[40px] min-w-[40px] sm:px-2.5 flex items-center justify-center gap-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              showLog ? 'bg-[#e89b2d] text-[#0e1114]' : 'text-[#cbd5e1] hover:text-white hover:bg-[#1e2630]'
            }`}
          >
            <ScrollText className="w-4 h-4" />
            <span className="hidden lg:inline">Log</span>
          </button>
          <button
            onClick={() => {
              soundFX.playClick();
              setTutorialVisible((v) => {
                const next = !v;
                if (next && tutorialStep >= TUTORIAL_STEPS.length) {
                  setTutorialStep(state.phase === 'deploy' ? 0 : 1);
                }
                return next;
              });
            }}
            aria-label="Toggle guided tutorial coach"
            title="Guided Tactical Tutorial Coach"
            className={`min-h-[40px] min-w-[40px] sm:px-2.5 flex items-center justify-center gap-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              tutorialVisible
                ? 'bg-[#e89b2d] text-[#0e1114]'
                : 'text-[#cbd5e1] hover:text-white hover:bg-[#1e2630]'
            }`}
          >
            <Compass className="w-4 h-4" />
            <span className="hidden lg:inline">Coach</span>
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
            onClick={toggleSound}
            aria-label="Toggle sound"
            title={soundOn ? 'Mute sound' : 'Unmute sound'}
            className="hidden sm:flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#cbd5e1] hover:bg-[#1e2630] transition-colors"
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

      {/* Non-Blocking Widescreen Letterbox Framing & Impact Vignette During Slow-Mo Kills */}
      <div
        aria-hidden="true"
        className={`cinema-letterbox-bar pointer-events-none fixed top-0 left-0 right-0 z-[25] h-7 sm:h-9 bg-[#07090c] origin-top ${
          cinemaImpact?.letterbox ? 'scale-y-100 opacity-92' : 'scale-y-0 opacity-0'
        }`}
      />
      <div
        aria-hidden="true"
        className={`cinema-letterbox-bar pointer-events-none fixed bottom-0 left-0 right-0 z-[25] h-7 sm:h-9 bg-[#07090c] origin-bottom ${
          cinemaImpact?.letterbox ? 'scale-y-100 opacity-92' : 'scale-y-0 opacity-0'
        }`}
      />
      {cinemaImpact && (
        <div
          key={`vig-${cinemaImpact.id}`}
          aria-hidden="true"
          className="animate-impact-vignette pointer-events-none fixed inset-0 z-[24]"
          style={{
            background:
              cinemaImpact.tone === 'ooa'
                ? 'radial-gradient(circle at center, rgba(0,0,0,0) 48%, rgba(220,38,38,0.42) 100%)'
                : 'radial-gradient(circle at center, rgba(0,0,0,0) 56%, rgba(232,155,45,0.28) 100%)',
          }}
        />
      )}

      {/* Sleek Non-Blocking Bottom-Center Execution Caption During Slow-Mo Kills */}
      {killCaption && !handoffPending && (
        <div
          key={`killcap-${killCaption.id}`}
          className="animate-kill-caption pointer-events-none fixed bottom-[132px] sm:bottom-[142px] left-1/2 z-30 max-w-[92vw]"
        >
          <div className="px-4 py-2 rounded-xl bg-[#0c1015]/96 border border-[#ef4444]/80 flex items-center gap-3 shadow-2xl">
            <HouseCrest houseId={killCaption.killerHouseId} size={24} className="shrink-0" />
            <div className="min-w-0 text-center">
              <div className="text-[10px] font-mono-tabular font-bold uppercase tracking-[0.14em] text-[#fca5a5]">
                {killCaption.isFirstBlood
                  ? 'First Blood · Out of Action'
                  : killCaption.isExecution
                  ? 'Coup de Grâce · Out of Action'
                  : 'Fighter Eliminated'}
              </div>
              <div className="font-display text-xs sm:text-sm font-bold text-white whitespace-nowrap truncate">
                <span>{killCaption.killerName}</span>
                <span className="text-[#ef4444] mx-1.5">✕</span>
                <span className="text-[#cbd5e1]">{killCaption.victimName}</span>
                <span className="text-[#64748b] mx-1.5">·</span>
                <span className="text-[#e89b2d] font-mono-tabular text-[11px] font-semibold">
                  {killCaption.weaponName}
                </span>
              </div>
            </div>
            <HouseCrest houseId={killCaption.victimHouseId} size={24} className="shrink-0 opacity-75" />
          </div>
        </div>
      )}

      {/* Queued Non-Blocking Cinematic Round, Priority, Bottle & Event Banner */}
      {activeBanner && !handoffPending && (
        <div
          key={activeBanner.id}
          className={`${
            activeBanner.wide ? 'animate-round-banner' : 'animate-turn-banner'
          } pointer-events-none fixed top-[94px] sm:top-[102px] left-1/2 z-30 max-w-[92vw]`}
        >
          <div
            className={`${
              activeBanner.wide ? 'px-5 py-2.5 min-w-[min(420px,88vw)]' : 'px-4 py-2'
            } rounded-xl bg-[#0d1218]/96 border flex items-center justify-between gap-3.5 shadow-2xl ${
              activeBanner.tone === 'bottle'
                ? 'border-[#ef4444]'
                : activeBanner.tone === 'gold' || activeBanner.tone === 'round'
                ? 'border-[#e89b2d]'
                : activeBanner.tone === 'hazard'
                ? 'border-[#22d3ee]'
                : activeBanner.tone === 'wyrd'
                ? 'border-[#a855f7]'
                : activeBanner.tone === 'player'
                ? 'border-[#e89b2d]'
                : 'border-[#ef4444]'
            }`}
          >
            <HouseCrest houseId={activeBanner.houseId} size={activeBanner.wide ? 34 : 30} className="shrink-0" />
            <div className={`min-w-0 ${activeBanner.wide ? 'flex-1 text-center' : ''}`}>
              <div
                className={`text-[10px] font-mono-tabular font-bold uppercase tracking-[0.14em] ${
                  activeBanner.tone === 'bottle' || activeBanner.tone === 'enemy'
                    ? 'text-[#f87171]'
                    : activeBanner.tone === 'hazard'
                    ? 'text-[#22d3ee]'
                    : activeBanner.tone === 'wyrd'
                    ? 'text-[#c084fc]'
                    : 'text-[#e89b2d]'
                }`}
              >
                {activeBanner.eyebrow}
              </div>
              <div
                className={`font-display ${
                  activeBanner.wide ? 'text-base sm:text-lg' : 'text-sm sm:text-base'
                } font-bold text-white truncate`}
              >
                {activeBanner.title}
              </div>
              {activeBanner.subtitle && (
                <div className="text-[11px] text-[#94a3b8] truncate mt-0.5">
                  {activeBanner.subtitle}
                </div>
              )}
            </div>
            {activeBanner.secondaryHouseId && (
              <HouseCrest
                houseId={activeBanner.secondaryHouseId}
                size={30}
                className="shrink-0 opacity-80"
              />
            )}
          </div>
        </div>
      )}

      {/* Compact Non-Blocking Vox-Caster Fighter Callout */}
      {activeVoxBark && !handoffPending && !replayActive && (
        <div
          key={activeVoxBark.id}
          className="pointer-events-none fixed top-[62px] left-3 z-20 max-w-[min(320px,82vw)]"
        >
          <div
            className={`px-3 py-2 rounded-xl bg-[#0e1319]/95 border flex items-center gap-2.5 shadow-xl ${
              activeVoxBark.trigger === 'ooa' ||
              activeVoxBark.trigger === 'crit' ||
              activeVoxBark.trigger === 'blast'
                ? 'border-[#e89b2d]/75'
                : activeVoxBark.trigger === 'bottle' || activeVoxBark.trigger === 'jam'
                ? 'border-[#ef4444]/75'
                : activeVoxBark.trigger === 'overwatch'
                ? 'border-[#38bdf8]/65'
                : activeVoxBark.team === 'enemy'
                ? 'border-[#ef4444]/45'
                : 'border-[#2a3440]'
            }`}
          >
            <HouseCrest houseId={activeVoxBark.houseId} size={26} className="shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[10px] font-mono-tabular uppercase tracking-[0.12em]">
                <Radio
                  className={`w-3 h-3 shrink-0 ${
                    activeVoxBark.team === 'player' ? 'text-[#e89b2d]' : 'text-[#f87171]'
                  }`}
                />
                <span
                  className={`font-bold truncate ${
                    activeVoxBark.team === 'player' ? 'text-[#e89b2d]' : 'text-[#f87171]'
                  }`}
                >
                  {activeVoxBark.fighterName}
                </span>
                <span className="text-[#64748b]" aria-hidden="true">
                  ·
                </span>
                <span className="text-[#94a3b8] shrink-0">
                  {activeVoxBark.trigger === 'ooa'
                    ? 'Takedown'
                    : activeVoxBark.trigger === 'crit'
                    ? 'Critical'
                    : activeVoxBark.trigger === 'jam'
                    ? 'Weapon Jam'
                    : activeVoxBark.trigger === 'overwatch'
                    ? 'Overwatch'
                    : activeVoxBark.trigger === 'bottle'
                    ? 'Bottle Check'
                    : activeVoxBark.trigger === 'blast'
                    ? 'Ordnance'
                    : 'Vox'}
                </span>
              </div>
              <div className="text-xs font-medium text-[#f1f5f9] leading-snug">
                &ldquo;{activeVoxBark.line}&rdquo;
              </div>
            </div>
          </div>
        </div>
      )}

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

      {/* Unified Display, Lighting & Controls Popover (Solid surface, no backdrop-blur) */}
      {showLightingPanel && (
        <div className="absolute top-[58px] right-3 z-30 w-[min(320px,92vw)] rounded-xl bg-[#12171d]/96 border border-[#2a3440] p-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <SlidersHorizontal className="w-4 h-4 text-[#e89b2d]" />
              <span className="font-display text-xs font-bold text-white">Display &amp; Controls</span>
            </div>
            <button
              onClick={() => setShowLightingPanel(false)}
              className="text-xs text-[#94a3b8] hover:text-white px-2 py-0.5"
            >
              Close
            </button>
          </div>

          {/* Battlefield Lighting Scale */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 text-[#cbd5e1] font-medium">
                <Sun className="w-3.5 h-3.5 text-[#e89b2d]" />
                Map Lighting
              </span>
              <span className="font-mono-tabular text-[#e89b2d] font-semibold">
                {Math.round(lightingScale * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(lightingScale * 100)}
              onChange={(e) => setLightingScale(Number(e.target.value) / 100)}
              aria-label="Map lighting intensity"
              className="w-full h-7 accent-[#e89b2d] cursor-pointer"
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
                    className={`min-h-[36px] rounded-lg text-xs font-semibold border transition-colors ${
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
          </div>

          {/* Quick Display Toggles */}
          <div className="pt-2.5 border-t border-[#232c36] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs text-[#cbd5e1]">
                <Shield className="w-3.5 h-3.5 text-[#94a3b8]" />
                Cover Markers
              </span>
              <button
                onClick={() => {
                  soundFX.playClick();
                  setShowCoverGuides((v) => !v);
                }}
                aria-pressed={showCoverGuides}
                className={`min-h-[32px] px-3 rounded-md text-xs font-semibold border transition-colors whitespace-nowrap ${
                  showCoverGuides
                    ? 'bg-[#e89b2d] border-[#fde68a] text-[#0e1114]'
                    : 'bg-[#1a222c] border-[#2c3846] text-[#94a3b8]'
                }`}
              >
                {showCoverGuides ? 'On' : 'Off'}
              </button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs text-[#cbd5e1]">
                <Tag className="w-3.5 h-3.5 text-[#94a3b8]" />
                Fighter Nameplates
              </span>
              <button
                onClick={togglePlates}
                className={`min-h-[32px] px-3 rounded-md text-xs font-semibold border transition-colors whitespace-nowrap ${
                  showPlates
                    ? 'bg-[#e89b2d] border-[#fde68a] text-[#0e1114]'
                    : 'bg-[#1a222c] border-[#2c3846] text-[#94a3b8]'
                }`}
              >
                {showPlates ? 'Shown' : 'Hidden'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs text-[#cbd5e1] whitespace-nowrap">
                <Sparkles className="w-3.5 h-3.5 text-[#94a3b8]" />
                Model Detail
              </span>
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'auto', label: 'Auto' },
                    { id: 'low', label: 'Low' },
                    { id: 'standard', label: 'Std' },
                    { id: 'high', label: 'High' },
                  ] as { id: ModelDetailPref; label: string }[]
                ).map((opt) => {
                  const active = modelDetail === opt.id;
                  return (
                    <button
                      key={opt.id}
                      onClick={() => {
                        soundFX.playClick();
                        setModelDetail(opt.id);
                      }}
                      className={`min-h-[32px] px-2 rounded-md text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#e89b2d] border-[#fde68a] text-[#0e1114]'
                          : 'bg-[#1a222c] border-[#2c3846] text-[#cbd5e1] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs text-[#cbd5e1]">
                <Video className="w-3.5 h-3.5 text-[#94a3b8]" />
                Cinematic Action Cam
              </span>
              <button
                onClick={() => {
                  soundFX.playClick();
                  setCinematicCam((v) => !v);
                }}
                className={`min-h-[32px] px-3 rounded-md text-xs font-semibold border transition-colors whitespace-nowrap ${
                  cinematicCam
                    ? 'bg-[#e89b2d] border-[#fde68a] text-[#0e1114]'
                    : 'bg-[#1a222c] border-[#2c3846] text-[#94a3b8]'
                }`}
              >
                {cinematicCam ? 'On' : 'Off'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs text-[#cbd5e1]">
                <Waves className="w-3.5 h-3.5 text-[#94a3b8]" />
                Underhive Ambience
              </span>
              <button
                onClick={() => {
                  soundFX.playClick();
                  setAmbientOn((v) => !v);
                }}
                className={`min-h-[32px] px-3 rounded-md text-xs font-semibold border transition-colors whitespace-nowrap ${
                  ambientOn
                    ? 'bg-[#e89b2d] border-[#fde68a] text-[#0e1114]'
                    : 'bg-[#1a222c] border-[#2c3846] text-[#94a3b8]'
                }`}
              >
                {ambientOn ? 'On' : 'Off'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs text-[#cbd5e1]">
                <Radio className="w-3.5 h-3.5 text-[#94a3b8]" />
                Vox Radio Barks
              </span>
              <button
                onClick={() => {
                  soundFX.playClick();
                  setVoxBarksOn((v) => !v);
                }}
                className={`min-h-[32px] px-3 rounded-md text-xs font-semibold border transition-colors whitespace-nowrap ${
                  voxBarksOn
                    ? 'bg-[#e89b2d] border-[#fde68a] text-[#0e1114]'
                    : 'bg-[#1a222c] border-[#2c3846] text-[#94a3b8]'
                }`}
              >
                {voxBarksOn ? 'On' : 'Off'}
              </button>
            </div>

            {voxBarksOn && typeof window !== 'undefined' && 'speechSynthesis' in window && (
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs text-[#cbd5e1]">
                  <Volume2 className="w-3.5 h-3.5 text-[#94a3b8]" />
                  Spoken Vox (TTS)
                </span>
                <button
                  onClick={() => {
                    soundFX.playClick();
                    setSpokenVoxOn((v) => !v);
                  }}
                  className={`min-h-[32px] px-3 rounded-md text-xs font-semibold border transition-colors whitespace-nowrap ${
                    spokenVoxOn
                      ? 'bg-[#38bdf8] border-[#7dd3fc] text-[#0b1320]'
                      : 'bg-[#1a222c] border-[#2c3846] text-[#94a3b8]'
                  }`}
                >
                  {spokenVoxOn ? 'On' : 'Off'}
                </button>
              </div>
            )}

            {!isHotSeat && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[#cbd5e1]">AI Difficulty</span>
                  <div className="flex items-center gap-1">
                    {([
                      { id: 'recruit', label: 'Recruit' },
                      { id: 'ganger', label: 'Ganger' },
                      { id: 'veteran', label: 'Veteran' },
                    ] as { id: AiDifficulty; label: string }[]).map((tier) => {
                      const active = (state.aiDifficulty || 'ganger') === tier.id;
                      return (
                        <button
                          key={tier.id}
                          onClick={() => {
                            soundFX.playClick();
                            saveAiDifficultyPref(tier.id);
                            setState((s) => ({ ...s, aiDifficulty: tier.id }));
                          }}
                          className={`min-h-[32px] px-2 rounded-md text-[11px] font-semibold border transition-colors ${
                            active
                              ? 'bg-[#e89b2d] border-[#fde68a] text-[#0e1114]'
                              : 'bg-[#1a222c] border-[#2c3846] text-[#cbd5e1]'
                          }`}
                        >
                          {tier.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[#cbd5e1]">Rival Turn Speed</span>
                  <div className="flex items-center gap-1">
                    {([1, 2] as const).map((spd) => (
                      <button
                        key={spd}
                        onClick={() => {
                          soundFX.playClick();
                          setAiSpeed(spd);
                        }}
                        className={`min-h-[32px] px-2.5 rounded-md text-xs font-mono-tabular font-semibold border transition-colors ${
                          aiSpeed === spd
                            ? 'bg-[#38bdf8] border-[#7dd3fc] text-[#0b1320]'
                            : 'bg-[#1a222c] border-[#2c3846] text-[#cbd5e1]'
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            <div className="flex items-center justify-between gap-2 sm:hidden">
              <span className="flex items-center gap-1.5 text-xs text-[#cbd5e1]">
                {soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                Audio &amp; Haptics
              </span>
              <button
                onClick={toggleSound}
                className={`min-h-[32px] px-3 rounded-md text-xs font-semibold border transition-colors ${
                  soundOn
                    ? 'bg-[#e89b2d] border-[#fde68a] text-[#0e1114]'
                    : 'bg-[#1a222c] border-[#2c3846] text-[#94a3b8]'
                }`}
              >
                {soundOn ? 'On' : 'Muted'}
              </button>
            </div>
          </div>

          {/* Mission Goal Summary */}
          <div className="pt-2.5 border-t border-[#232c36] space-y-1">
            <div className="text-[11px] font-semibold text-white">
              Mission: {BOOK_MISSIONS[state.arena.missionId]?.name || 'Skirmish'}
            </div>
            <p className="text-[11px] text-[#cbd5e1] leading-snug">
              {BOOK_MISSIONS[state.arena.missionId]?.summary ||
                'Eliminate or bottle out the rival gang.'}
            </p>
            {BOOK_MISSIONS[state.arena.missionId]?.tacticalNote && (
              <p className="text-[11px] text-[#94a3b8] leading-snug">
                {BOOK_MISSIONS[state.arena.missionId].tacticalNote}
              </p>
            )}
          </div>

          {/* Desktop Keyboard Shortcut Guide */}
          <div className="hidden md:block pt-2.5 border-t border-[#232c36] space-y-1 text-[11px] text-[#94a3b8] font-mono-tabular">
            <div className="font-sans text-[11px] font-semibold text-[#cbd5e1]">Shortcuts</div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
              <span>Tab · Next Fighter</span>
              <span>1–4 · Move/Shoot/Chg/Aim</span>
              <span>Q/E · Orbit ±45°</span>
              <span>F/V · Focus / OTS</span>
              <span>Z · Undo Move</span>
              <span>R/O · Reload / Overwatch</span>
              <span>C · Action Cam</span>
              <span>P · Replay Rival Turn</span>
              <span className="col-span-2">Space · Confirm · Esc · Clear</span>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Tactical Replay Bar (Rival Turn Key Moments) */}
      {replayActive && lastAiTurnReplay[replayIndex] && !handoffPending && (() => {
        const moment = lastAiTurnReplay[replayIndex];
        return (
          <div className="absolute top-[58px] left-1/2 -translate-x-1/2 z-20 w-[min(580px,94vw)]">
            <div className="px-3.5 py-2 rounded-xl bg-[#12171d]/96 border border-[#e89b2d] space-y-1.5">
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <HouseCrest houseId={moment.actorHouseId} size={26} className="shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono-tabular text-[#e89b2d] font-semibold truncate">
                      Replay {replayIndex + 1}/{lastAiTurnReplay.length} · Round {moment.round} · {moment.actorName}
                    </div>
                    <div className="text-xs font-semibold text-white truncate">
                      {moment.headline}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => stepAiReplay(-1)}
                    disabled={replayIndex === 0}
                    aria-label="Previous replay moment"
                    className="min-h-[34px] min-w-[34px] rounded-lg bg-[#1a222c] hover:bg-[#24303e] disabled:opacity-35 text-[#cbd5e1] flex items-center justify-center"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => {
                      soundFX.playClick();
                      setReplayPaused((p) => !p);
                    }}
                    aria-label={replayPaused ? 'Resume replay' : 'Pause replay'}
                    className="min-h-[34px] px-2.5 rounded-lg bg-[#1a222c] hover:bg-[#24303e] text-white text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
                  >
                    {replayPaused ? <Play className="w-3.5 h-3.5 text-[#e89b2d]" /> : <Pause className="w-3.5 h-3.5 text-[#e89b2d]" />}
                    <span className="hidden sm:inline">{replayPaused ? 'Play' : 'Pause'}</span>
                  </button>
                  <button
                    onClick={() => stepAiReplay(1)}
                    disabled={replayIndex >= lastAiTurnReplay.length - 1}
                    aria-label="Next replay moment"
                    className="min-h-[34px] min-w-[34px] rounded-lg bg-[#1a222c] hover:bg-[#24303e] disabled:opacity-35 text-[#cbd5e1] flex items-center justify-center"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => stopAiReplay(true)}
                    aria-label="Close replay"
                    className="min-h-[34px] px-2.5 rounded-lg bg-[#e89b2d] hover:bg-[#f2a93f] text-[#0e1114] text-xs font-bold flex items-center gap-1 whitespace-nowrap"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Done</span>
                  </button>
                </div>
              </div>
              {moment.rolls && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {moment.rolls.split(' · ').map((seg, i) => {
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
        );
      })()}

      {/* Visual Dice Roll Breakdown & Rival Activation Spotlight Tray */}
      {(latestLog || activeAiSpotlight) && !replayActive && !showLog && !showLightingPanel && !inspectMode && !handoffPending && (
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

      {/* Guided Tactical Tutorial Coach (top-left subtle non-blocking ribbon) */}
      <div className="fixed top-[60px] left-3 z-20 pointer-events-none">
        <TutorialCoach
          visible={tutorialVisible && state.status === 'active'}
          stepIndex={tutorialStep}
          state={state}
          onSkipStep={() => setTutorialStep((s) => Math.min(TUTORIAL_STEPS.length, s + 1))}
          onDismiss={dismissTutorial}
        />
      </div>

      {/* Animated Tabletop Dice Tray (bottom-right tactical margin on desktop, top-right below bar on mobile) */}
      <div className="fixed top-[60px] right-3 md:top-auto md:bottom-4 md:right-4 z-20 pointer-events-none">
        <DiceTray
          roll={state.lastDiceRoll || state.lastVfx?.diceRoll || null}
          hidden={state.status !== 'active' || isDeployPhase}
        />
      </div>

      {/* Live 3D Shot Odds Preview & Confirmation Card (Hover or Locked Target) */}
      {activeShotPreview && isPlayerControl && selectedWeapon && (() => {
        const ev = activeShotPreview.evalShot;
        const splashFighters = ev.splashVictimIds
          .map((id) => state.fighters.find((f) => f.id === id))
          .filter((f): f is SkirmishFighter => Boolean(f));
        const friendlyInSplash = splashFighters.some((f) => f.team === selectedFighter?.team);
        const pct = ev.isTemplate ? 100 : ev.hitChancePct;
        const oddsTone =
          pct >= 65
            ? { text: 'text-[#4ade80]', bar: 'bg-[#22c55e]', label: ev.isTemplate ? 'Auto-Hit' : 'High Odds' }
            : pct >= 42
            ? { text: 'text-[#fbbf24]', bar: 'bg-[#f59e0b]', label: 'Fair Odds' }
            : { text: 'text-[#f87171]', bar: 'bg-[#ef4444]', label: 'Long Shot' };

        const targetIdx = validShootTargets.findIndex(
          (v) => v.enemy.id === activeShotPreview.enemy.id
        );
        const cycleTarget = (dir: -1 | 1) => {
          if (validShootTargets.length <= 1) return;
          soundFX.playClick();
          const nextIdx =
            targetIdx === -1
              ? 0
              : (targetIdx + dir + validShootTargets.length) % validShootTargets.length;
          const nextEnemy = validShootTargets[nextIdx].enemy;
          setPendingTargetId(nextEnemy.id);
        };

        return (
          <div
            className={`absolute bottom-[204px] sm:bottom-[190px] left-1/2 -translate-x-1/2 z-20 w-[min(510px,94vw)] ${
              isShotPreviewLocked ? '' : 'pointer-events-none'
            }`}
          >
            <div
              className={`p-3 rounded-xl bg-[#0d1117]/95 border space-y-2 ${
                ev.vendettaRivalry
                  ? 'border-[#ef4444]'
                  : ev.canShoot
                  ? 'border-[#e89b2d]'
                  : 'border-[#ef4444]'
              }`}
            >
              {/* Header: Target identity, wounds, range & prev/next target cycle */}
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex items-center gap-2">
                  {isShotPreviewLocked && validShootTargets.length > 1 && (
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => cycleTarget(-1)}
                        aria-label="Previous target"
                        className="w-7 h-7 rounded-md bg-[#1d2632] hover:bg-[#283546] text-[#cbd5e1] flex items-center justify-center"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => cycleTarget(1)}
                        aria-label="Next target"
                        className="w-7 h-7 rounded-md bg-[#1d2632] hover:bg-[#283546] text-[#cbd5e1] flex items-center justify-center"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                      <span className="truncate">{activeShotPreview.enemy.name}</span>
                      <span className="font-mono-tabular font-normal text-[#f87171] shrink-0">
                        ({activeShotPreview.enemy.currentWounds}/{activeShotPreview.enemy.stats.w}W)
                      </span>
                      {ev.vendettaRivalry && (
                        <span className="font-mono-tabular text-[10px] font-bold text-[#f87171] shrink-0">
                          · NEMESIS
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-mono-tabular text-[#94a3b8] truncate">
                      {!isShotPreviewLocked ? 'Live 3D Preview · ' : ''}
                      {ev.canShoot
                        ? `${ev.rangeBand} · ${Math.round(ev.distance * 2)}"`
                        : `${Math.round(ev.distance * 2)}"`}
                      {isShotPreviewLocked && validShootTargets.length > 1 && targetIdx >= 0
                        ? ` · Target ${targetIdx + 1}/${validShootTargets.length}`
                        : ''}
                    </div>
                  </div>
                </div>

                {isShotPreviewLocked ? (
                  ev.canShoot ? (
                    <button
                      onClick={() => handleConfirmFire(activeShotPreview.enemy.id)}
                      className="min-h-[42px] px-4 rounded-lg bg-[#dc2626] hover:bg-[#ef4444] text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
                    >
                      {ev.apCost === 2 ? 'Fire (2 AP)' : 'Fire Now'}
                    </button>
                  ) : ev.outOfArc && canTurnNow ? (
                    <button
                      onClick={() =>
                        runSpecialAction((s, id) =>
                          executeTurn(s, id, activeShotPreview.enemy.x, activeShotPreview.enemy.z)
                        )
                      }
                      className="min-h-[42px] px-4 rounded-lg bg-[#0369a1] hover:bg-[#0284c7] text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
                    >
                      {selectedFighter?.freeTurn ? 'Turn (Free)' : 'Turn (1 AP)'}
                    </button>
                  ) : (
                    <button
                      onClick={() => setPendingTargetId(null)}
                      className="min-h-[38px] px-3 rounded-lg bg-[#1e2630] hover:bg-[#2a3440] text-[#cbd5e1] text-xs font-medium whitespace-nowrap shrink-0"
                    >
                      Clear
                    </button>
                  )
                ) : (
                  <span className="text-[11px] font-mono-tabular text-[#94a3b8] whitespace-nowrap shrink-0">
                    {ev.canShoot ? 'Click to lock target' : 'Blocked'}
                  </span>
                )}
              </div>

              {ev.canShoot ? (
                <>
                  {/* Hit Probability Meter + 3-Step Roll Pipeline */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs font-mono-tabular">
                      <span className={`font-bold ${oddsTone.text}`}>
                        {ev.isTemplate ? 'AUTO-HIT' : `${ev.hitChancePct}%`} · {oddsTone.label}
                      </span>
                      <span className="text-[#cbd5e1]">
                        Hit{' '}
                        <strong className="text-white">
                          {ev.isTemplate ? 'Auto' : `${ev.neededRoll}+`}
                        </strong>{' '}
                        <span className="text-[#64748b]">→</span> Wound{' '}
                        <strong className="text-white">{ev.woundNeed}+</strong>{' '}
                        <span className="text-[#64748b]">→</span> Save{' '}
                        <strong className="text-white">
                          {ev.saveNeed <= 6 ? `${ev.saveNeed}+` : 'None'}
                        </strong>{' '}
                        <span className="text-[#64748b]">·</span> D{selectedWeapon.damage}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#1e2632] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${oddsTone.bar}`}
                        style={{ width: `${Math.max(8, Math.min(100, pct))}%` }}
                      />
                    </div>
                  </div>

                  {/* Clean Color-Coded Modifiers & Traits Line */}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono-tabular text-[#94a3b8]">
                    {ev.isTemplate ? (
                      <span className="text-[#fb923c]">Template ignores cover</span>
                    ) : (
                      <>
                        {ev.rangeMod !== 0 && (
                          <span className={ev.rangeMod > 0 ? 'text-[#4ade80]' : 'text-[#fca5a5]'}>
                            Range {ev.rangeMod > 0 ? `+${ev.rangeMod}` : ev.rangeMod}
                          </span>
                        )}
                        {ev.isBlindFire && <span className="text-[#f87171]">Blind Fire -2</span>}
                        {ev.aimBonus > 0 && (
                          <span className="text-[#4ade80]">Aim +{ev.aimBonus}</span>
                        )}
                        {ev.fullCover ? (
                          <span className="text-[#f87171]">Full Cover -2</span>
                        ) : ev.coverPenalty < 0 ? (
                          <span className="text-[#fbbf24]">Partial Cover -1</span>
                        ) : (
                          <span className="text-[#cbd5e1]">No Cover</span>
                        )}
                        {ev.apCost === 2 && !ev.isBlindFire && (
                          <span className="text-[#fbbf24]">2 AP Unwieldy</span>
                        )}
                      </>
                    )}
                    {selectedWeapon.traits.length > 0 && (
                      <span className="text-[#7c8c9e]">· {selectedWeapon.traits.join(', ')}</span>
                    )}
                  </div>

                  {ev.vendettaRivalry && (
                    <div className="text-[11px] font-semibold text-[#fca5a5] truncate">
                      Vendetta Hatred: Re-roll natural 1s to Hit · +1 XP Takedown ({ev.vendettaRivalry.summary})
                    </div>
                  )}

                  {(ev.targetPriorityWarn || ev.shootingIntoMelee || ev.strayRiskFighterName || splashFighters.length > 0) && (
                    <div className="text-[11px] font-semibold space-y-0.5">
                      {(ev.targetPriorityWarn || ev.shootingIntoMelee || ev.strayRiskFighterName) && (
                        <div className="text-[#fbbf24] truncate">
                          {[
                            ev.targetPriorityWarn
                              ? `Target Priority (Cool ${selectedFighter?.stats.cl}+ check)`
                              : null,
                            ev.shootingIntoMelee ? 'Into Melee (-1 Hit & Stray Risk)' : null,
                            ev.strayRiskFighterName
                              ? `Line-of-Fire Stray Risk: ${ev.strayRiskFighterName} (hit on 1–3 if you miss)`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      )}
                      {splashFighters.length > 0 && (
                        <div
                          className={`truncate ${
                            friendlyInSplash ? 'text-[#fb923c]' : 'text-[#facc15]'
                          }`}
                        >
                          Splash hits: {splashFighters.map((f) => f.name.split(' ')[0]).join(', ')}
                          {friendlyInSplash ? ' (Friendly Fire Risk!)' : ''}
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div className="text-xs font-semibold text-[#fca5a5]">
                  {ev.reason || 'Line of sight blocked or out of range'}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Two-Tap Move Confirmation + Live Cover / LOS / Overwatch Preview Strip */}
      {movePreviewTactics && !activeShotPreview && isPlayerControl && (
        <div
          className={`absolute bottom-[206px] sm:bottom-[192px] left-1/2 -translate-x-1/2 z-20 ${
            pendingMoveTile ? 'w-[min(510px,94vw)]' : 'pointer-events-none max-w-[94vw]'
          }`}
        >
          <div
            className={`px-3.5 py-2.5 rounded-xl bg-[#12171d]/96 border flex items-center justify-between gap-3 ${
              movePreviewTactics.rating === 'safe'
                ? 'border-[#22c55e]'
                : movePreviewTactics.rating === 'caution'
                ? 'border-[#f59e0b]'
                : 'border-[#ef4444]'
            }`}
          >
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono-tabular">
                <span
                  className={`font-bold ${
                    movePreviewTactics.overwatchThreats > 0 || movePreviewTactics.rating === 'danger'
                      ? 'text-[#f87171]'
                      : movePreviewTactics.rating === 'safe'
                      ? 'text-[#4ade80]'
                      : 'text-[#fbbf24]'
                  }`}
                >
                  {movePreviewTactics.overwatchThreats > 0
                    ? `OVERWATCH TRAP (${movePreviewTactics.overwatchThreats})`
                    : movePreviewTactics.rating === 'safe'
                    ? 'SAFE POSITION'
                    : movePreviewTactics.rating === 'caution'
                    ? 'CAUTION'
                    : 'HEAVY EXPOSURE'}
                </span>
                {activeMoveReachTile && (
                  <>
                    <span className="text-[#475569]">·</span>
                    <span className="font-bold text-[#38bdf8]">
                      {formatInches(activeMoveReachTile.cost)}
                    </span>
                  </>
                )}
                <span className="text-[#475569]">·</span>
                <span className="font-semibold text-white">
                  {movePreviewTactics.coverLabel}
                  {movePreviewTactics.elevation > 0 ? ` Lv${movePreviewTactics.elevation}` : ''}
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
              </div>
              <div className="text-[11px] font-mono-tabular text-[#cbd5e1] truncate">
                {movePreviewTactics.shootableTargets.length > 0 ? (
                  <>
                    Best shot here:{' '}
                    <span className="text-[#4ade80] font-semibold">
                      {movePreviewTactics.shootableTargets[0].isTemplate
                        ? 'Auto-Hit'
                        : `${movePreviewTactics.bestHitPct}%`}
                    </span>{' '}
                    vs {movePreviewTactics.shootableTargets[0].name}
                    {movePreviewTactics.shootableTargets.length > 1
                      ? ` (+${movePreviewTactics.shootableTargets.length - 1} more)`
                      : ''}
                  </>
                ) : (
                  <span className="text-[#94a3b8]">No ranged shots from this spot</span>
                )}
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
                          {selectedFighter.role === 'Brute' && selectedFighter.bruteVariantId && BRUTE_VARIANTS[selectedFighter.bruteVariantId]
                            ? BRUTE_VARIANTS[selectedFighter.bruteVariantId].shortName
                            : selectedFighter.fighterVariantId && FIGHTER_VARIANTS[selectedFighter.fighterVariantId]
                            ? FIGHTER_VARIANTS[selectedFighter.fighterVariantId].shortName
                            : (
                              <>
                                {selectedFighter.abhumanLineage && selectedFighter.abhumanLineage !== 'human'
                                  ? `${ABHUMAN_LINEAGES[selectedFighter.abhumanLineage].shortLabel} · `
                                  : ''}
                                {HOUSES[selectedFighter.houseId].roleTitles[selectedFighter.role]}
                                {selectedFighter.role === 'Leader' &&
                                selectedFighter.outcastArchetype &&
                                OUTCAST_ARCHETYPES[selectedFighter.outcastArchetype]
                                  ? ` · ${OUTCAST_ARCHETYPES[selectedFighter.outcastArchetype].shortLabel}`
                                  : ''}
                              </>
                            )}
                        </span>
                        {selectedFighter.team === state.activeTeam ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-mono-tabular whitespace-nowrap shrink-0">
                            <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                              {[0, 1].map((pip) => (
                                <span
                                  key={pip}
                                  className={`w-2 h-2 rounded-[2px] ${
                                    pip < selectedFighter.actionsRemaining
                                      ? 'bg-[#e89b2d]'
                                      : 'bg-[#2a3440]'
                                  }`}
                                />
                              ))}
                            </span>
                            <span className="text-[#e89b2d] font-bold">
                              {selectedFighter.actionsRemaining} AP
                            </span>
                          </span>
                        ) : (
                          <span
                            className={`text-[11px] font-mono-tabular whitespace-nowrap ${
                              selectedFighter.team === 'player' ? 'text-[#38bdf8]' : 'text-[#f87171]'
                            }`}
                          >
                            {isHotSeat
                              ? selectedFighter.team === 'player'
                                ? 'P1'
                                : 'P2'
                              : 'Inspecting Rival'}
                          </span>
                        )}
                        {selectedPositionTactics && (
                          <span
                            className={`hidden md:inline text-[11px] font-mono-tabular whitespace-nowrap ${
                              selectedPositionTactics.rating === 'safe'
                                ? 'text-[#4ade80]'
                                : selectedPositionTactics.rating === 'danger'
                                ? 'text-[#f87171]'
                                : 'text-[#fbbf24]'
                            }`}
                          >
                            · {selectedPositionTactics.coverLabel}
                            {selectedPositionTactics.elevation > 0
                              ? ` Lv${selectedPositionTactics.elevation}`
                              : ''}
                            {selectedPositionTactics.exposedToEnemies > 0
                              ? ` · ${selectedPositionTactics.exposedToEnemies} LOS`
                              : ' · Safe'}
                          </span>
                        )}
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
                        {selectedFighter.aimed && (
                          <span className="text-[#38bdf8] font-semibold ml-1.5">· AIMED</span>
                        )}
                        {selectedFighter.onFire && (
                          <LongPressRule
                            reminder={getStatusReminder('blaze')}
                            className="text-[#fb923c] font-semibold ml-1.5 cursor-help"
                          >
                            · FIRE
                          </LongPressRule>
                        )}
                        {selectedFighter.webbed && (
                          <LongPressRule
                            reminder={getStatusReminder('webbed')}
                            className="text-[#22d3ee] font-semibold ml-1.5 cursor-help"
                          >
                            · WEBBED
                          </LongPressRule>
                        )}
                        {selectedFighter.blind && (
                          <LongPressRule
                            reminder={getStatusReminder('blind')}
                            className="text-[#fef08a] font-semibold ml-1.5 cursor-help"
                          >
                            · BLIND
                          </LongPressRule>
                        )}
                        {selectedFighter.insane && (
                          <LongPressRule
                            reminder={getStatusReminder('insane')}
                            className="text-[#f472b6] font-semibold ml-1.5 cursor-help"
                          >
                            · INSANE
                          </LongPressRule>
                        )}
                        {selectedFighter.isSentry && (
                          <LongPressRule
                            reminder={getStatusReminder('sentry')}
                            className="text-[#fbbf24] font-semibold ml-1.5 cursor-help"
                          >
                            · SENTRY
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
                        {selectedFighter.darkShieldActive && (
                          <LongPressRule
                            reminder={getStatusReminder('dark_shield')}
                            className="text-[#a855f7] font-semibold ml-1.5 cursor-help"
                          >
                            · DOME
                          </LongPressRule>
                        )}
                        {selectedFighter.ironArmActive && (
                          <LongPressRule
                            reminder={getStatusReminder('iron_arm')}
                            className="text-[#4ade80] font-semibold ml-1.5 cursor-help"
                          >
                            · IRON ARM
                          </LongPressRule>
                        )}
                        {selectedFighter.quickenedActive && (
                          <LongPressRule
                            reminder={getStatusReminder('quickened')}
                            className="text-[#38bdf8] font-semibold ml-1.5 cursor-help"
                          >
                            · QUICKENED
                          </LongPressRule>
                        )}
                        {selectedFighter.arachnosisActive && (
                          <LongPressRule
                            reminder={getStatusReminder('arachnosis')}
                            className="text-[#4ade80] font-semibold ml-1.5 cursor-help"
                          >
                            · ARACHNOSIS
                          </LongPressRule>
                        )}
                        {selectedFighter.hammerhandActive && (
                          <LongPressRule
                            reminder={getStatusReminder('hammerhand')}
                            className="text-[#f472b6] font-semibold ml-1.5 cursor-help"
                          >
                            · HAMMERHAND
                          </LongPressRule>
                        )}
                        {selectedFighter.fireShieldActive && (
                          <LongPressRule
                            reminder={getStatusReminder('fire_shield')}
                            className="text-[#fb923c] font-semibold ml-1.5 cursor-help"
                          >
                            · FIRE SHIELD
                          </LongPressRule>
                        )}
                        {selectedFighter.levitatingActive && (
                          <LongPressRule
                            reminder={getStatusReminder('levitating')}
                            className="text-[#60a5fa] font-semibold ml-1.5 cursor-help"
                          >
                            · LEVITATING
                          </LongPressRule>
                        )}
                        {selectedFighter.overchargeActive && (
                          <LongPressRule
                            reminder={getStatusReminder('overcharge')}
                            className="text-[#22d3ee] font-semibold ml-1.5 cursor-help"
                          >
                            · OVERCHARGE
                          </LongPressRule>
                        )}
                        {selectedFighter.scramblerActive && (
                          <LongPressRule
                            reminder={getStatusReminder('scrambler')}
                            className="text-[#22d3ee] font-semibold ml-1.5 cursor-help"
                          >
                            · SCRAMBLER
                          </LongPressRule>
                        )}
                        {selectedFighter.telemetryActive && (
                          <LongPressRule
                            reminder={getStatusReminder('telemetry')}
                            className="text-[#22d3ee] font-semibold ml-1.5 cursor-help"
                          >
                            · TELEMETRY
                          </LongPressRule>
                        )}
                        {selectedFighter.unbreakableMirrorActive && (
                          <LongPressRule
                            reminder={getStatusReminder('unbreakable_mirror')}
                            className="text-[#c084fc] font-semibold ml-1.5 cursor-help"
                          >
                            · MIRROR
                          </LongPressRule>
                        )}
                        {selectedFighter.warpStrengthActive && (
                          <LongPressRule
                            reminder={getStatusReminder('warp_strength')}
                            className="text-[#e879f9] font-semibold ml-1.5 cursor-help"
                          >
                            · WARP STR
                          </LongPressRule>
                        )}
                        {selectedFighter.timeWarpActive && (
                          <LongPressRule
                            reminder={getStatusReminder('time_warp')}
                            className="text-[#38bdf8] font-semibold ml-1.5 cursor-help"
                          >
                            · TIME WARP
                          </LongPressRule>
                        )}
                        {selectedFighter.chronoSlowed && (
                          <LongPressRule
                            reminder={getStatusReminder('chrono_slowed')}
                            className="text-[#f59e0b] font-semibold ml-1.5 cursor-help"
                          >
                            · SLOWED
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
                {canUndoMove && (
                  <button
                    onClick={handleUndoMove}
                    title="Undo last move before committing (Z)"
                    className="min-h-[36px] px-2.5 text-[11px] font-semibold text-[#0e1114] bg-[#38bdf8] hover:bg-[#7dd3fc] rounded-md flex items-center gap-1 whitespace-nowrap"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    <span>
                      Undo<span className="hidden sm:inline"> Move</span>
                    </span>
                  </button>
                )}
                <button
                  onClick={() => {
                    soundFX.playClick();
                    setCinematicCam((v) => !v);
                  }}
                  aria-label="Toggle cinematic action camera"
                  title={
                    cinematicCam
                      ? 'Cinematic Action Cam ON — tracks shots, charges & blasts (C)'
                      : 'Cinematic Action Cam OFF — stays in manual tactical view (C)'
                  }
                  className={`min-h-[36px] px-2 text-[11px] font-semibold rounded-md inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
                    cinematicCam
                      ? 'bg-[#e89b2d] text-[#0e1114]'
                      : 'text-[#94a3b8] bg-[#1a222c] hover:bg-[#24303e] hover:text-white'
                  }`}
                >
                  {cinematicCam ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">Cam</span>
                </button>
                <button
                  onClick={() => engineRef.current?.rotateCameraStep(-1)}
                  aria-label="Rotate camera left"
                  title="Rotate camera left (Q)"
                  className="min-h-[36px] min-w-[32px] hidden md:inline-flex items-center justify-center text-[#cbd5e1] bg-[#1a222c] hover:bg-[#24303e] rounded-md"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => engineRef.current?.rotateCameraStep(1)}
                  aria-label="Rotate camera right"
                  title="Rotate camera right (E)"
                  className="min-h-[36px] min-w-[32px] hidden md:inline-flex items-center justify-center text-[#cbd5e1] bg-[#1a222c] hover:bg-[#24303e] rounded-md"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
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
            {!isDeployPhase && !compactMoveDock && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 -mx-0.5 px-0.5">
                <span className="text-[10px] font-mono-tabular font-semibold text-[#94a3b8] whitespace-nowrap shrink-0 pr-1">
                  Ready{' '}
                  <strong className="text-[#e89b2d]">
                    {readyActiveTeamFighters.length}
                  </strong>
                  /{state.activeTeam === 'player' ? playerAliveCount : enemyAliveCount}
                </span>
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
                        {w.name} ({w.category === 'Melee' ? `${formatWeaponStrength(w)} Melee` : `${w.longRange * 2}" S${w.strength}`})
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
                {/* Pre-Battle Concealed Booby Traps Selector */}
                {(() => {
                  const deployTeam: 'player' | 'enemy' =
                    isHotSeat && selectedFighter?.team === 'enemy' ? 'enemy' : 'player';
                  const trapsLeft = state.trapsRemainingToPlace?.[deployTeam] ?? 0;
                  const placedTraps = (state.boobyTraps || []).filter(
                    (t) => t.ownerTeam === deployTeam && !t.triggered
                  );
                  return (
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                      <span className="text-[10px] font-semibold text-[#fbbf24] whitespace-nowrap shrink-0">
                        Booby Traps ({trapsLeft} left):
                      </span>
                      {(['frag', 'gas', 'melta'] as BoobyTrapType[]).map((tType) => {
                        const armed = deployTrapType === tType;
                        const label =
                          tType === 'frag'
                            ? 'Frag (S3 Blast)'
                            : tType === 'gas'
                            ? 'Gas (Cloud)'
                            : 'Melta (S8 D3)';
                        return (
                          <button
                            key={tType}
                            type="button"
                            disabled={trapsLeft <= 0 && !armed}
                            onClick={() => {
                              soundFX.playClick();
                              setDeployTrapType(armed ? null : tType);
                            }}
                            className={`px-2 py-1 rounded-md text-[10px] font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                              armed
                                ? tType === 'melta'
                                  ? 'bg-[#7f1d1d] border-[#ef4444] text-white'
                                  : tType === 'gas'
                                  ? 'bg-[#14532d] border-[#22c55e] text-white'
                                  : 'bg-[#78350f] border-[#f59e0b] text-white'
                                : trapsLeft <= 0
                                ? 'bg-[#131820] border-[#252f3b] text-[#475569] cursor-not-allowed'
                                : 'bg-[#161c24] border-[#334155] text-[#cbd5e1] hover:text-white'
                            }`}
                          >
                            {armed ? `Placing ${label} (Tap Tile)` : `+ ${label}`}
                          </button>
                        );
                      })}
                      {placedTraps.map((pt) => (
                        <button
                          key={pt.id}
                          type="button"
                          onClick={() => {
                            soundFX.playClick();
                            setState((s) => removeBoobyTrap(s, deployTeam, pt.id));
                          }}
                          title="Click to pick up and refund this Booby Trap"
                          className="px-2 py-1 rounded-md bg-[#1e242d] hover:bg-[#2a1719] border border-[#475569] text-[10px] font-mono-tabular text-[#fde68a] whitespace-nowrap shrink-0"
                        >
                          {pt.type.toUpperCase()} ({pt.x},{pt.z}) ×
                        </button>
                      ))}
                    </div>
                  );
                })()}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="text-[11px] text-[#cbd5e1] min-w-0">
                    {deployTrapType ? (
                      <>
                        <span className="text-[#fbbf24] font-semibold">Booby Trap Mode: </span>
                        Tap any open tile outside the enemy zone to conceal a {deployTrapType.toUpperCase()} mine.
                      </>
                    ) : (
                      <>
                        <span className="text-[#4ade80] font-semibold">Deployment: </span>
                        Tap green tiles to reposition {selectedFighter?.name.split(' ')[0] || 'fighters'}
                        {selectedFighter?.skills.includes('infiltrate') ? ' (Infiltrate: anywhere enemies cannot see)' : ''}.
                      </>
                    )}
                    <LongPressRule
                      reminder={getHouseRuleReminder(activeTeamHouseId)}
                      className="text-[#8c9baa] hidden sm:inline cursor-help"
                    >
                      {' '}· House Rule ({HOUSE_ACTIVE_RULES[activeTeamHouseId].name}): {HOUSE_ACTIVE_RULES[activeTeamHouseId].battleEffect}
                    </LongPressRule>
                  </div>
                  <button
                    onClick={() => {
                      setDeployTrapType(null);
                      handleConfirmDeployment();
                    }}
                    className="min-h-[44px] px-5 rounded-lg bg-[#e89b2d] hover:bg-[#f2a93f] text-[#0e1114] text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Play className="w-4 h-4" />
                    <span>Start Battle</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* HOUSE SIGNATURE & UNDERDOG TACTICS CARDS STRIP */}
                {(() => {
                  const availableCards = isHumanTurn
                    ? getAvailableTacticsCards(state, state.activeTeam)
                    : [];
                  if (availableCards.length === 0 || compactMoveDock) return null;
                  const isUnderdog = state.underdogTeam === state.activeTeam && state.underdogCards.length > 0;
                  return (
                    <div className="px-2.5 py-1.5 rounded-lg bg-[#1d1810] border border-[#78350f] flex items-center gap-2 overflow-x-auto">
                      <span className="text-[10px] font-semibold text-[#fbbf24] whitespace-nowrap shrink-0 flex items-center gap-1">
                        <Sparkles className="w-3 h-3" />
                        <span>
                          {isUnderdog
                            ? `Tactics & Underdog (-${state.underdogRatingDiff} Cr):`
                            : 'House Tactics:'}
                        </span>
                      </span>
                      {availableCards.map((cid) => {
                        const card = UNDERDOG_TACTICS_CARDS[cid];
                        if (!card) return null;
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
                                  : card.houseId
                                  ? 'bg-[#212b38] hover:bg-[#2c3a4c] border-[#38bdf8] text-[#e0f2fe]'
                                  : 'bg-[#2a2114] hover:bg-[#3a2d1a] border-[#92400e] text-[#fde68a]'
                              }`}
                            >
                              {card.name}
                            </button>
                          </LongPressRule>
                        );
                      })}
                    </div>
                  );
                })()}

                {/* Row 2: Weapon Selector, Compact Firing/Melee Mode Toggles & Contextual Quick Targets */}
                {isPlayerControl && selectedFighter && !compactMoveDock && (
                  <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                    {selectedFighter.weapons.map((w, wIdx) => {
                      // A matched pair (e.g. dual autopistols) shares one button
                      if (selectedFighter.weapons.findIndex((o) => o.id === w.id) !== wIdx) return null;
                      const copies = selectedFighter.weapons.filter((o) => o.id === w.id).length;
                      const active = w.id === selectedFighter.selectedWeaponId;
                      const activeMode = getWeaponMode(selectedFighter, w.id);
                      const effW = getEffectiveWeapon(selectedFighter, w);
                      const spent = isWeaponProfileSpent(selectedFighter, w);
                      const jammed = isWeaponProfileOutOfAmmo(selectedFighter, w);
                      const altSpent = w.altProfile
                        ? isWeaponProfileSpent(selectedFighter, w, 'alt')
                        : false;
                      const altJammed = w.altProfile
                        ? isWeaponProfileOutOfAmmo(selectedFighter, w, 'alt')
                        : false;
                      const isSingleShot = effW.traits.includes('Single Shot');
                      const targetsForWeapon = weaponShootTargetsMap.get(w.id)?.length || 0;
                      const rangeLabel =
                        effW.category === 'Melee'
                          ? 'Melee'
                          : effW.traits.includes('Template')
                          ? 'Template'
                          : `${effW.longRange * 2}"`;
                      return (
                        <div key={w.id} className="inline-flex items-center gap-1 shrink-0">
                          <LongPressRule
                            reminder={getWeaponReminder(w, selectedFighter.attachments)}
                            className="shrink-0"
                          >
                            <button
                              onClick={() => handleSwitchWeapon(w.id)}
                              className={`px-2.5 py-1.5 rounded-md text-[11px] font-medium whitespace-nowrap border transition-colors ${
                                (jammed || spent) && active
                                  ? 'bg-[#2a1515] border-[#ef4444] text-[#fca5a5]'
                                  : jammed || spent
                                  ? 'bg-[#1a1818] border-[#3b2222] text-[#9b6b6b]'
                                  : active
                                  ? 'bg-[#222c38] border-[#e89b2d] text-white'
                                  : 'bg-[#161c24] border-[#252f3b] text-[#94a3b8] hover:text-white'
                              }`}
                            >
                              <span>{copies > 1 ? `${w.name} ×${copies}` : w.name}</span>
                              {spent ? (
                                <span className="text-[#f87171] font-mono-tabular ml-1">· SPENT</span>
                              ) : jammed ? (
                                <span className="text-[#f87171] font-mono-tabular ml-1">· JAMMED</span>
                              ) : (
                                <span className="font-mono-tabular text-[#94a3b8] ml-1">
                                  · {rangeLabel} · {formatWeaponStrength(effW)}
                                  {effW.ap < 0 ? ` AP${effW.ap}` : ''} D{effW.damage}
                                  {isSingleShot ? ' · 1-Shot' : ''}
                                </span>
                              )}
                              {!jammed && !spent && targetsForWeapon > 0 && (
                                <span className="font-mono-tabular font-bold text-[#4ade80] ml-1">
                                  · {targetsForWeapon} LOS
                                </span>
                              )}
                            </button>
                          </LongPressRule>
                          {active && w.altProfile && (
                            <div
                              className="inline-flex items-center rounded-md bg-[#10151d] border border-[#334155] p-0.5 shrink-0"
                              title={`Switch firing profile: ${w.primaryLabel || 'Low'} vs ${w.altProfile.label} (S${w.altProfile.strength} AP${w.altProfile.ap} D${w.altProfile.damage})`}
                            >
                              <button
                                type="button"
                                onClick={() => handleSetWeaponMode(w.id, 'primary')}
                                className={`min-h-[28px] px-2 rounded text-[10px] font-bold whitespace-nowrap transition-colors ${
                                  activeMode === 'primary'
                                    ? 'bg-[#2563eb] text-white'
                                    : 'text-[#94a3b8] hover:text-white'
                                }`}
                              >
                                {w.primaryLabel || 'Low'}
                              </button>
                              <button
                                type="button"
                                disabled={altSpent}
                                onClick={() => handleSetWeaponMode(w.id, 'alt')}
                                className={`min-h-[28px] px-2 rounded text-[10px] font-bold whitespace-nowrap transition-colors ${
                                  altSpent
                                    ? 'text-[#64748b] line-through cursor-not-allowed'
                                    : activeMode === 'alt'
                                    ? w.altProfile.traits.includes('Unstable')
                                      ? 'bg-[#b91c1c] text-white'
                                      : 'bg-[#d97706] text-[#0e1114]'
                                    : 'text-[#fbbf24] hover:text-white'
                                }`}
                              >
                                {w.altProfile.label}
                                {altSpent ? ' (Spent)' : altJammed ? ' (Jam)' : ''}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {/* Compact Inline Melee Weapon & Split-Attack Selector (when fighter has 2+ Melee/Sidearm weapons) */}
                    {fighterMeleeWeapons.length >= 2 && (
                      <div
                        className="inline-flex items-center gap-0.5 rounded-md bg-[#16131c] border border-[#4c1d95] p-0.5 shrink-0"
                        title="Choose active melee weapon or Split Attacks across 2 weapons (+1A Dual-Wield)"
                      >
                        <Swords className="w-3 h-3 text-[#c084fc] mx-1 shrink-0" />
                        {fighterMeleeWeapons.slice(0, 3).map((mw, mwIdx) => {
                          if (fighterMeleeWeapons.findIndex((o) => o.id === mw.id) !== mwIdx) return null;
                          const isSelectedMelee = activeMeleeWeapon?.id === mw.id;
                          return (
                            <button
                              key={mw.id}
                              type="button"
                              onClick={() => handleSetMeleeWeapon(mw.id)}
                              className={`min-h-[28px] px-2 rounded text-[10px] font-semibold whitespace-nowrap transition-colors ${
                                isSelectedMelee
                                  ? 'bg-[#7e22ce] text-white'
                                  : 'text-[#cbd5e1] hover:text-white'
                              }`}
                            >
                              {mw.name.split(' ')[0]}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={handleToggleMeleeSplit}
                          className={`min-h-[28px] px-2 rounded text-[10px] font-bold whitespace-nowrap transition-colors ${
                            selectedFighter.meleeAttackMode === 'split'
                              ? 'bg-[#e89b2d] text-[#0e1114]'
                              : 'text-[#d8b4fe] hover:text-white'
                          }`}
                        >
                          {selectedFighter.meleeAttackMode === 'split' ? 'Split ON' : 'Split'}
                        </button>
                      </div>
                    )}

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

                    {state.actionMode === 'shoot' &&
                      breachableDoors
                        .filter((d) => d.mode === 'shoot')
                        .slice(0, 2)
                        .map((d) => (
                          <button
                            key={`shoot_door_${d.x},${d.z}`}
                            onClick={() => handleBreachDoor(d.x, d.z, false)}
                            title="Shoot Sealed Bulkhead Door (T5, 4+ Save) to Breach it open permanently"
                            className="px-2.5 py-1.5 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 bg-[#431407] hover:bg-[#7c2d12] border border-[#f97316] text-[#fed7aa]"
                          >
                            Breach Door ({d.hp}/4W)
                          </button>
                        ))}

                    {state.actionMode === 'charge' &&
                      chargeTargets.map(({ target, landingTile, chancePct }) => (
                        <button
                          key={target.id}
                          onClick={() => handleConfirmCharge(target, landingTile.x, landingTile.z)}
                          className="px-2.5 py-1.5 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 bg-[#b45309] border border-[#f59e0b] text-white"
                        >
                          Charge {target.name} ({chancePct >= 100 ? '2 AP' : `${chancePct}% to reach`})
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

                {/* Contextual Tactical Actions Row (Retreat, Faith, Ash Storm, Barrels, Assist, Stimm, Wyrd, Overwatch, Group Act, Coup, Doors, Traps, Loot, Core, Smoke) */}
                {isPlayerControl &&
                  !compactMoveDock &&
                  selectedFighter &&
                  !selectedFighter.broken &&
                  (canRetreatNow ||
                    canTurnNow ||
                    canTakeCoverNow ||
                    grappleTargets.length > 0 ||
                    overseerTargets.length > 0 ||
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
                    adjacentDisarmableTraps.length > 0 ||
                    interactableObjective ||
                    canFreeCaptive(state, selectedFighter) ||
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
                      {canTakeCoverNow && (
                        <button
                          onClick={() => setMode('take_cover')}
                          title="Take Cover (1 AP): move up to half your Move, then go Pinned"
                          className={`min-h-[34px] px-2.5 rounded-md border text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 ${
                            state.actionMode === 'take_cover'
                              ? 'bg-[#38bdf8] border-white text-[#0e1114]'
                              : 'bg-[#1e2630] hover:bg-[#2a3440] border-[#64748b] text-[#cbd5e1]'
                          }`}
                        >
                          <Shield className="w-3.5 h-3.5" />
                          <span>Take Cover · 1</span>
                        </button>
                      )}
                      {canTurnNow && (
                        <button
                          onClick={() => setMode('turn')}
                          title="Turn to face another way. Free straight after a Move, otherwise 1 AP. Fighters only shoot at what is in front of them."
                          className={`min-h-[34px] px-2.5 rounded-md border text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 ${
                            state.actionMode === 'turn'
                              ? 'bg-[#38bdf8] border-white text-[#0e1114]'
                              : 'bg-[#1e2630] hover:bg-[#2a3440] border-[#64748b] text-[#cbd5e1]'
                          }`}
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                          <span>{selectedFighter.freeTurn ? 'Turn · Free' : 'Turn · 1'}</span>
                        </button>
                      )}
                      {(['headbutt', 'hurl'] as const)
                        .filter((skill) => selectedFighter.skills.includes(skill))
                        .flatMap((skill) =>
                          grappleTargets.map((t) => (
                            <LongPressRule key={`${skill}_${t.id}`} reminder={getSkillReminder(skill)} className="shrink-0">
                              <button
                                onClick={() =>
                                  runSpecialAction((s, id) =>
                                    skill === 'headbutt' ? executeHeadbutt(s, id, t.id) : executeHurl(s, id, t.id)
                                  )
                                }
                                className="min-h-[34px] px-2.5 rounded-md bg-[#7f1d1d] hover:bg-[#991b1b] border border-[#ef4444] text-white text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
                              >
                                <Swords className="w-3.5 h-3.5" />
                                <span>
                                  {skill === 'headbutt' ? 'Headbutt' : 'Hurl'} {t.name.split(' ')[0]} · 1
                                </span>
                              </button>
                            </LongPressRule>
                          ))
                        )}
                      {overseerTargets.map((ally) => (
                        <LongPressRule key={`order_${ally.id}`} reminder={getSkillReminder('overseer')} className="shrink-0">
                          <button
                            onClick={() => runSpecialAction((s, id) => executeOverseerOrder(s, id, ally.id))}
                            className="min-h-[34px] px-2.5 rounded-md bg-[#1f2937] hover:bg-[#374151] border border-[#a855f7] text-[#e9d5ff] text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
                          >
                            <Users className="w-3.5 h-3.5" />
                            <span>Order {ally.name.split(' ')[0]} · 2</span>
                          </button>
                        </LongPressRule>
                      ))}
                      {wyrdPowers.length > 0 && !selectedFighter.concentrating && selectedFighter.actionsRemaining >= 2 && (
                        <button
                          onClick={() => runSpecialAction(executeConcentrate)}
                          title="Concentrate (1 AP): +1 to the next Willpower test for a power"
                          className="min-h-[34px] px-2.5 rounded-md bg-[#2e1065] hover:bg-[#4c1d95] border border-[#a855f7] text-[#e9d5ff] text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Concentrate · 1</span>
                        </button>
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
                          title={`Retreat (1 AP): Pass Initiative ${selectedFighter.stats.i}+ to get away D6". Each enemy who passes Initiative strikes first. If you fail, you stay put`}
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
                      {wyrdPowers.length > 6 && wyrdDisciplines.length > 1 && (
                        <div className="inline-flex items-center gap-0.5 p-0.5 rounded-md bg-[#130a24] border border-[#6b21a8] shrink-0">
                          {wyrdDisciplines.map((discId) => {
                            const disc = WYRD_DISCIPLINE_LABELS[discId];
                            const selected = activeWyrdDiscipline === discId;
                            return (
                              <button
                                key={discId}
                                type="button"
                                onClick={() => setWyrdDisciplineTab(discId)}
                                title={disc.name}
                                className={`min-h-[28px] px-2 rounded text-[10px] font-bold whitespace-nowrap transition-colors ${
                                  selected
                                    ? 'bg-[#a855f7] text-white'
                                    : 'text-[#d8b4fe] hover:text-white'
                                }`}
                              >
                                {disc.name}
                              </button>
                            );
                          })}
                        </div>
                      )}
                      {visibleWyrdPowers.map((pid) => {
                        const power = WYRD_POWERS[pid];
                        const disc = WYRD_DISCIPLINE_LABELS[power.discipline];
                        const armed = state.actionMode === 'wyrd' && state.pendingWyrdPower === pid;
                        return (
                          <LongPressRule key={pid} reminder={getWyrdPowerReminder(pid)} className="shrink-0">
                            <button
                              onClick={() => handleWyrdPower(pid)}
                              disabled={!canUseWyrdPower(selectedFighter, pid)}
                              title={`${disc.name} · ${power.summary}`}
                              className={`min-h-[34px] px-2.5 rounded-md text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap border disabled:opacity-40 ${
                                armed
                                  ? 'bg-[#a855f7] border-white text-white'
                                  : 'bg-[#2e1065] hover:bg-[#4c1d95] border-[#a855f7] text-[#e9d5ff]'
                              }`}
                            >
                              <Wand2 className="w-3.5 h-3.5" style={{ color: armed ? '#ffffff' : disc.color }} />
                              <span>{power.name.replace(' (Wyrd)', '')} · {getWyrdPowerCost(pid)}</span>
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
                      {canFreeCaptive(state, selectedFighter) && (
                        <button
                          onClick={handleFreeCaptive}
                          className="min-h-[34px] px-2.5 rounded-md bg-[#14532d] hover:bg-[#166534] border border-[#4ade80] text-white text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Free Captive · 1</span>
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
                        <div key={`${d.x},${d.z}`} className="inline-flex items-center gap-1 shrink-0">
                          {d.isClosed && d.isLocked ? (
                            <button
                              onClick={() => handleHackDoor(d.x, d.z)}
                              title={`Hack Mag-Locked Bulkhead Terminal (Intelligence ${getIntelligence(selectedFighter)}+ on 2D6 · 1 AP)`}
                              className="min-h-[34px] px-2.5 rounded-md bg-[#3b0764] hover:bg-[#581c87] border border-[#c084fc] text-[#f3e8ff] text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
                            >
                              <Unlock className="w-3.5 h-3.5" />
                              <span>Hack Lock (Int {getIntelligence(selectedFighter)}+) · 1</span>
                            </button>
                          ) : (
                            <button
                              onClick={() => handleToggleDoor(d.x, d.z)}
                              className="min-h-[34px] px-2.5 rounded-md bg-[#1e293b] hover:bg-[#334155] border border-[#f59e0b] text-[#fde68a] text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
                            >
                              {d.isClosed ? (
                                <DoorOpen className="w-3.5 h-3.5" />
                              ) : (
                                <DoorClosed className="w-3.5 h-3.5" />
                              )}
                              <span>{d.isClosed ? 'Open Door · 1' : 'Seal Door · 1'}</span>
                            </button>
                          )}
                          {!d.isLocked && (
                            <button
                              onClick={() => handleLockDoor(d.x, d.z)}
                              title="Engage Mag-Lock Deadbolts (1 AP): enemies must Hack or Breach (T5 W4 4+ Sv)"
                              className="min-h-[34px] px-2 rounded-md bg-[#2a151c] hover:bg-[#4c1d2e] border border-[#f43f5e] text-[#fecdd3] text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
                            >
                              <Lock className="w-3 h-3" />
                              <span>Lock · 1</span>
                            </button>
                          )}
                          {d.isClosed && (
                            <button
                              onClick={() => handleBreachDoor(d.x, d.z, true)}
                              title="Force-Breach Bulkhead Door (T5, 4+ Save, 4W) — permanently blows door open at 0W"
                              className="min-h-[34px] px-2 rounded-md bg-[#431407] hover:bg-[#7c2d12] border border-[#f97316] text-[#fed7aa] text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
                            >
                              <Flame className="w-3 h-3" />
                              <span>Breach ({d.hp}/4W) · 1</span>
                            </button>
                          )}
                        </div>
                      ))}
                      {adjacentDisarmableTraps.map((tr) => (
                        <button
                          key={tr.id}
                          onClick={() => handleDisarmTrap(tr.id)}
                          title={`Disarm enemy ${tr.type.toUpperCase()} Booby Trap (Intelligence ${getIntelligence(selectedFighter)}+ on 2D6)`}
                          className="min-h-[34px] px-2.5 rounded-md bg-[#14532d] hover:bg-[#166534] border border-[#4ade80] text-[#dcfce7] text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                          <span>
                            Disarm {tr.type.toUpperCase()} Trap (Int {getIntelligence(selectedFighter)}+) · 1
                          </span>
                        </button>
                      ))}
                      {canOverwatchNow && (
                        <LongPressRule reminder={getSkillReminder('overwatch')} className="shrink-0">
                          <button
                            onClick={handleOverwatch}
                            className="min-h-[34px] px-2.5 rounded-md bg-[#172554] hover:bg-[#1e3a8a] border border-[#38bdf8] text-[#bae6fd] text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
                          >
                            <ShieldAlert className="w-3.5 h-3.5" />
                            <span>{selectedFighter.onOverwatch ? 'Overwatch ON' : 'Overwatch · Free'}</span>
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
                  const spentSelected = Boolean(
                    selectedWeapon && isWeaponProfileSpent(selectedFighter, selectedWeapon)
                  );
                  const jammedSelected = Boolean(
                    selectedWeapon && isWeaponProfileOutOfAmmo(selectedFighter, selectedWeapon)
                  );
                  const scarceJammed =
                    jammedSelected && Boolean(effectiveSelectedWeapon?.traits.includes('Scarce'));
                  const shootAp = effectiveSelectedWeapon
                    ? getShootApCost(selectedFighter, effectiveSelectedWeapon)
                    : 1;
                  let hint: string | null = null;
                  if (selectedFighter.webbed) {
                    hint = 'Webbed: cannot act. At the end of the round roll an Injury die: 1–2 breaks free, 6 is Out of Action. A friend who Assists adds a die.';
                  } else if (selectedFighter.insane) {
                    hint = 'Insane: Roll D6 Madness to determine this activation (1–2 Flee, 3–4 Attack Nearest, 5–6 Act Normally).';
                  } else if (selectedFighter.blind) {
                    hint = 'Blind (Photon Flash): Vision is dazzled until the End Phase.';
                  } else if (selectedFighter.broken) {
                    hint = 'Broken Morale: Fighter must Flee toward board edge and tests Cool in End Phase to Rally.';
                  } else if (state.actionMode === 'wyrd' && state.pendingWyrdPower) {
                    const p = WYRD_POWERS[state.pendingWyrdPower];
                    hint = `Tap a highlighted enemy within ${p.rangeTiles * 2}" to manifest ${p.name} (Willpower ${getWillpower(selectedFighter)}+ on 2D6).`;
                  } else if (state.actionMode === 'card_enemy' && state.pendingCardId) {
                    hint = `Tap any enemy fighter on the 3D board to trigger ${UNDERDOG_TACTICS_CARDS[state.pendingCardId].name}!`;
                  } else if (state.actionMode === 'smoke') {
                    hint = 'Tap any highlighted tile within 10" to deploy a 3D LOS-blocking Smoke Cloud (lasts 2 rounds).';
                  } else if (selectedFighter.onFire) {
                    hint = 'On Fire: roll 6+ to put it out before doing anything else. If it keeps burning they take a hit, run in a random direction and their turn ends. Friends next to them help.';
                  } else if (selectedFighter.condition === 'seriously_injured') {
                    hint = 'Seriously Injured: can only Crawl half their Move, once per turn. Friends beside them can Assist Recovery.';
                  } else if (selectedFighter.condition === 'pinned') {
                    hint = 'Pinned: Stand Up (1 AP), Crawl half your Move (1 AP), or Blind Fire where you lie (2 AP, -2 to hit).';
                  } else if (state.actionMode === 'turn') {
                    hint = 'Tap a spot or a fighter to face that way. Fighters only shoot at what is in front of them.';
                  } else if (state.actionMode === 'take_cover') {
                    hint = 'Take Cover: move up to half your distance, then go Pinned behind whatever is there.';
                  } else if (fighterEngaged) {
                    hint = 'Engaged in Melee: Cannot Move or Shoot normally. Fight (1 AP) or Retreat (1 AP Initiative check).';
                  } else if (spentSelected) {
                    hint = `${effectiveSelectedWeapon?.name} is Single Shot and has already been expended this battle — switch barrels or weapons.`;
                  } else if (scarceJammed) {
                    hint = `${effectiveSelectedWeapon?.name} is Out of Ammo and Scarce — cannot be reloaded this battle.`;
                  } else if (jammedSelected) {
                    hint = `${effectiveSelectedWeapon?.name} is Out of Ammo — spend 1 AP to Reload (${effectiveSelectedWeapon?.ammo}+ Ammo Check) or switch weapons.`;
                  } else if (shootAp === 2 && selectedFighter.actionsRemaining < 2) {
                    hint = `${effectiveSelectedWeapon?.name} is Unwieldy (2 AP Double Action) — equip Suspensors or switch weapons.`;
                  } else if (selectedFighter.actionsRemaining === 1) {
                    hint = '1 AP left: Charge is a Double Action (needs 2 AP). Use Move, Shoot, Aim, or Fight (1 AP).';
                  } else if (effectiveSelectedWeapon?.category === 'Melee') {
                    hint = `${effectiveSelectedWeapon.name} is Melee — switch to a gun to Shoot, or use Fight (1 AP) / Charge (2 AP).`;
                  } else if (state.actionMode === 'move') {
                    hint = isSmallScreen
                      ? 'White bar = Full Cover from that side · Half shield = Half Cover · Dashed = second Move'
                      : 'White bar = Full Cover from that side · Half shield = Half Cover · Cyan = Ground, Green = Lv1, Gold = Lv2 · Dashed = second Move · Can leap 1-tile gantry gaps (I check).';
                  } else if (
                    state.actionMode === 'shoot' &&
                    validShootTargets.length === 0 &&
                    canTurnNow &&
                    effectiveSelectedWeapon &&
                    state.fighters.some(
                      (f) =>
                        f.team !== selectedFighter.team &&
                        f.condition !== 'out_of_action' &&
                        evaluateShot(state, selectedFighter, f, effectiveSelectedWeapon).outOfArc
                    )
                  ) {
                    hint = 'Nobody to shoot in front of this fighter, but there are enemies behind. Use Turn (1 AP) to face them.';
                  } else if (state.actionMode === 'shoot' && validShootTargets.length === 0 && breachableDoors.length === 0) {
                    hint = `No clear targets in ${state.pitchBlack ? 'Pitch Black 6" / ' : ''}${effectiveSelectedWeapon ? effectiveSelectedWeapon.longRange * 2 : 0}" LOS — tap an enemy to inspect blocker.`;
                  }
                  return hint ? (
                    <div className="text-[11px] text-[#e89b2d] bg-[#1a1f28] border border-[#2c3644] rounded-md px-2.5 py-1 line-clamp-3 sm:line-clamp-2">
                      {hint}
                    </div>
                  ) : null;
                })()}

                {/* Row 3: Thumb-Friendly Primary Action Buttons (>= 44px height) with AP Costs */}
                {isPlayerControl && selectedFighter ? (() => {
                  const spentSelected = Boolean(
                    selectedWeapon && isWeaponProfileSpent(selectedFighter, selectedWeapon)
                  );
                  const jammedSelected = Boolean(
                    selectedWeapon && isWeaponProfileOutOfAmmo(selectedFighter, selectedWeapon)
                  );
                  const canReloadSelected =
                    jammedSelected &&
                    !spentSelected &&
                    Boolean(
                      effectiveSelectedWeapon &&
                        !effectiveSelectedWeapon.traits.includes('Scarce') &&
                        !effectiveSelectedWeapon.traits.includes('Single Shot')
                    );
                  const shootAp = effectiveSelectedWeapon
                    ? getShootApCost(selectedFighter, effectiveSelectedWeapon)
                    : 1;
                  const canBlindFire =
                    selectedFighter.condition === 'pinned' &&
                    effectiveSelectedWeapon?.category !== 'Melee' &&
                    !effectiveSelectedWeapon?.traits.includes('Smoke') &&
                    !jammedSelected &&
                    !spentSelected &&
                    selectedFighter.actionsRemaining >= 2;
                  const fireBonus = selectedFighter.onFire ? getBlazeRollBonus(state, selectedFighter) : 0;
                  const canShootNow =
                    selectedFighter.condition === 'standing' &&
                    !fighterEngaged &&
                    effectiveSelectedWeapon?.category !== 'Melee' &&
                    !effectiveSelectedWeapon?.traits.includes('Smoke') &&
                    !jammedSelected &&
                    !spentSelected &&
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
                      {selectedFighter.webbed ? (
                        <button
                          onClick={handleWebStruggle}
                          className="col-span-3 min-h-[44px] rounded-lg bg-[#0891b2] hover:bg-[#06b6d4] text-white font-semibold text-xs flex items-center justify-center gap-1.5"
                        >
                          <Zap className="w-4 h-4" />
                          <span>Struggle (ends turn)</span>
                        </button>
                      ) : selectedFighter.insane ? (
                        <button
                          onClick={handleInsanityCheck}
                          className="col-span-4 min-h-[44px] rounded-lg bg-[#a21caf] hover:bg-[#c026d3] text-white font-semibold text-xs flex items-center justify-center gap-1.5"
                        >
                          <Sparkles className="w-4 h-4" />
                          <span>Roll Insanity (D6)</span>
                        </button>
                      ) : selectedFighter.broken ? (
                        <button
                          onClick={handleBrokenFlee}
                          className="col-span-4 min-h-[44px] rounded-lg bg-[#b91c1c] hover:bg-[#dc2626] text-white font-semibold text-xs flex items-center justify-center gap-1.5"
                        >
                          <Footprints className="w-4 h-4" />
                          <span>Flee (Broken Morale)</span>
                        </button>
                      ) : selectedFighter.onFire ? (
                        <>
                          <button
                            onClick={() => handleBlazeRoll(false)}
                            className="col-span-2 min-h-[44px] rounded-lg bg-[#ea580c] hover:bg-[#f97316] text-white font-semibold text-xs flex items-center justify-center gap-1.5"
                          >
                            <Flame className="w-4 h-4" />
                            <span>Beat Flames ({Math.max(2, 6 - fireBonus)}+)</span>
                          </button>
                          <button
                            onClick={() => handleBlazeRoll(true)}
                            disabled={!canDropAndRoll(selectedFighter)}
                            title="Drop and Roll (2 AP): +4 to the roll, but they end up Pinned"
                            className="col-span-2 min-h-[44px] rounded-lg bg-[#9a3412] hover:bg-[#c2410c] disabled:opacity-40 text-white font-semibold text-xs flex items-center justify-center gap-1.5"
                          >
                            <RotateCw className="w-4 h-4" />
                            <span>Drop &amp; Roll ({Math.max(2, 2 - fireBonus)}+) · 2</span>
                          </button>
                        </>
                      ) : selectedFighter.condition === 'pinned' ? (
                        <>
                          <button
                            onClick={handleStandUp}
                            className="col-span-2 min-h-[44px] rounded-lg bg-[#e89b2d] hover:bg-[#f2a93f] text-[#0e1114] font-semibold text-xs flex items-center justify-center gap-1.5"
                          >
                            <ArrowUp className="w-4 h-4" />
                            <span>Stand Up · 1</span>
                          </button>
                          <button
                            onClick={() => setMode('move')}
                            title="Crawl up to half your Move, staying Pinned (1 AP)"
                            className={`min-h-[44px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1 ${
                              state.actionMode === 'move'
                                ? 'bg-[#38bdf8] text-[#0e1114]'
                                : 'bg-[#1c2530] hover:bg-[#253140] text-white'
                            }`}
                          >
                            <span>Crawl · 1</span>
                          </button>
                          <button
                            onClick={() => setMode('shoot')}
                            disabled={!canBlindFire}
                            title="Blind Fire (2 AP): shoot while Pinned at -2 to hit"
                            className={`min-h-[44px] rounded-lg text-[11px] leading-tight font-semibold flex items-center justify-center gap-1 ${
                              state.actionMode === 'shoot'
                                ? 'bg-[#dc2626] text-white'
                                : 'bg-[#1c2530] hover:bg-[#253140] text-white disabled:opacity-40'
                            }`}
                          >
                            <span>Blind Fire · 2</span>
                          </button>
                        </>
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
                            className={`min-h-[44px] rounded-lg text-[11px] sm:text-xs font-semibold flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition-colors ${
                              state.actionMode === 'move'
                                ? 'bg-[#38bdf8] text-[#0e1114]'
                                : 'bg-[#1c2530] hover:bg-[#253140] text-white disabled:opacity-40'
                            } ${tutorialHighlight === 'move' ? 'ring-2 ring-[#e89b2d]' : ''}`}
                          >
                            <Footprints className="w-3.5 h-3.5 shrink-0" />
                            <span>{isCrawling ? 'Crawl · 1' : 'Move · 1'}</span>
                          </button>

                          {canReloadSelected ? (
                            <button
                              onClick={handleReload}
                              className="min-h-[44px] rounded-lg bg-[#b45309] hover:bg-[#d97706] text-white text-[11px] sm:text-xs font-semibold flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition-colors"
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
                                  : `Shoot (${shootAp} AP) · ${currentWeaponShootTargets.length} targets in LOS (2)`
                              }
                              className={`min-h-[44px] rounded-lg text-[11px] sm:text-xs font-semibold flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition-colors ${
                                state.actionMode === 'shoot'
                                  ? 'bg-[#dc2626] text-white'
                                  : canShootNow && currentWeaponShootTargets.length > 0
                                  ? 'bg-[#261b1e] hover:bg-[#3a2328] border border-[#7f1d1d] text-white'
                                  : 'bg-[#1c2530] hover:bg-[#253140] text-white disabled:opacity-40'
                              } ${tutorialHighlight === 'shoot' ? 'ring-2 ring-[#e89b2d]' : ''}`}
                            >
                              <Crosshair className="w-3.5 h-3.5 shrink-0" />
                              <span className="whitespace-nowrap">
                                Shoot
                                {canShootNow && (
                                  <span
                                    className={`ml-1 font-mono-tabular ${
                                      state.actionMode === 'shoot'
                                        ? 'text-white'
                                        : currentWeaponShootTargets.length > 0
                                        ? 'text-[#4ade80]'
                                        : 'text-[#64748b]'
                                    }`}
                                  >
                                    ({currentWeaponShootTargets.length})
                                  </span>
                                )}
                              </span>
                            </button>
                          )}

                          <button
                            onClick={handleAim}
                            disabled={selectedFighter.condition !== 'standing' || selectedFighter.aimed || fighterEngaged}
                            title="Aim (1 AP): +1 to Hit on next ranged shot this activation (4)"
                            className={`min-h-[44px] rounded-lg bg-[#1c2530] hover:bg-[#253140] disabled:opacity-40 text-white text-[11px] sm:text-xs font-semibold flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition-colors ${
                              tutorialHighlight === 'aim' ? 'ring-2 ring-[#e89b2d]' : ''
                            }`}
                          >
                            <Eye className="w-3.5 h-3.5 shrink-0" />
                            <span>{selectedFighter.aimed ? 'Aimed' : 'Aim · 1'}</span>
                          </button>

                          {hasFightTargets ? (
                            <button
                              onClick={() => setMode('fight')}
                              title="Fight engaged enemy in melee (1 AP) (3)"
                              className={`min-h-[44px] rounded-lg text-[11px] sm:text-xs font-semibold flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition-colors ${
                                state.actionMode === 'fight'
                                  ? 'bg-[#dc2626] text-white'
                                  : 'bg-[#7f1d1d] hover:bg-[#991b1b] text-white'
                              }`}
                            >
                              <Swords className="w-3.5 h-3.5 shrink-0" />
                              <span>Fight ({fightTargets.length})</span>
                            </button>
                          ) : (
                            <button
                              onClick={() => setMode('charge')}
                              disabled={!canChargeNow}
                              title={
                                !canChargeNow
                                  ? 'Charge is a Double Action requiring 2 AP'
                                  : `Charge (2 AP Double) · ${availableChargeTargets.length} reachable (3)`
                              }
                              className={`min-h-[44px] rounded-lg text-[11px] sm:text-xs font-semibold flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition-colors ${
                                state.actionMode === 'charge'
                                  ? 'bg-[#e89b2d] text-[#0e1114]'
                                  : canChargeNow && availableChargeTargets.length > 0
                                  ? 'bg-[#2a2113] hover:bg-[#3b2d18] border border-[#92400e] text-[#fde68a]'
                                  : 'bg-[#1c2530] hover:bg-[#253140] text-white disabled:opacity-40'
                              }`}
                            >
                              <Swords className="w-3.5 h-3.5 shrink-0" />
                              <span className="whitespace-nowrap">
                                Charge
                                {canChargeNow && (
                                  <span
                                    className={`ml-1 font-mono-tabular ${
                                      state.actionMode === 'charge'
                                        ? 'text-[#0e1114]'
                                        : availableChargeTargets.length > 0
                                        ? 'text-[#fbbf24]'
                                        : 'text-[#64748b]'
                                    }`}
                                  >
                                    ({availableChargeTargets.length})
                                  </span>
                                )}
                              </span>
                            </button>
                          )}
                        </>
                      )}

                      <button
                        onClick={handleEndActivation}
                        className={`${
                          selectedFighter.webbed ? 'col-span-2'
                            : ''
                        } min-h-[44px] rounded-lg bg-[#182028] border border-[#2d3846] hover:bg-[#24303e] text-[#cbd5e1] text-[11px] sm:text-xs font-medium flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition-colors ${
                          tutorialHighlight === 'end' ? 'ring-2 ring-[#e89b2d]' : ''
                        }`}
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
      {showResults && (
        <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/82 p-0 sm:p-4">
          <div className="w-full max-w-xl max-h-[90vh] flex flex-col sm:rounded-2xl rounded-t-2xl bg-[#12171d] border border-[#2a3440] overflow-hidden">
            {/* Header */}
            <div className="px-5 pt-5 pb-4 border-b border-[#232c36] text-center space-y-1.5">
              <div className="text-xs font-mono-tabular text-[#94a3b8]">
                {state.territoryName} · Round {state.round}
              </div>
              <h2
                className={`font-display text-3xl font-bold leading-tight ${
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
              <p className="text-xs sm:text-sm text-[#cbd5e1]">{state.endReason}</p>
              <div className="grid grid-cols-2 gap-2.5 pt-2 text-xs font-mono-tabular">
                <div className="px-3 py-2 rounded-xl bg-[#161c24] border border-[#252f3b] flex items-center justify-between gap-2">
                  <span className="text-[#8c9baa] truncate">{state.playerGangName}</span>
                  <span className="font-bold text-[#38bdf8] whitespace-nowrap">
                    {playerAliveCount} left
                  </span>
                </div>
                <div className="px-3 py-2 rounded-xl bg-[#161c24] border border-[#252f3b] flex items-center justify-between gap-2">
                  <span className="text-[#8c9baa] truncate">{state.enemyGangName}</span>
                  <span className="font-bold text-[#f87171] whitespace-nowrap">
                    {enemyAliveCount} left
                  </span>
                </div>
              </div>
            </div>

            {/* Sub-view Switcher */}
            <div className="px-5 pt-3 flex items-center gap-2 border-b border-[#232c36]">
              <button
                onClick={() => setEndViewTab('honours')}
                className={`px-3 py-2 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors ${
                  endViewTab === 'honours'
                    ? 'border-[#e89b2d] text-white'
                    : 'border-transparent text-[#8c9baa] hover:text-white'
                }`}
              >
                Honours & Takedowns
              </button>
              <button
                onClick={() => setEndViewTab('ledger')}
                className={`px-3 py-2 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors ${
                  endViewTab === 'ledger'
                    ? 'border-[#e89b2d] text-white'
                    : 'border-transparent text-[#8c9baa] hover:text-white'
                }`}
              >
                Fighter Ledger
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {endViewTab === 'honours' ? (
                <>
                  {battleAwards.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#94a3b8]">
                          Battle Honours
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {battleAwards.map((award) => (
                          <div
                            key={`${award.id}-${award.fighterId}`}
                            className={`p-3 rounded-xl border flex items-center gap-2.5 text-left ${
                              award.id === 'mvp'
                                ? 'bg-[#1a1813] border-[#6b4f1d]'
                                : 'bg-[#161c24] border-[#252f3b]'
                            }`}
                          >
                            <HouseCrest houseId={award.houseId} size={26} className="shrink-0" />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                {award.id === 'mvp' && (
                                  <Trophy className="w-3.5 h-3.5 text-[#e89b2d] shrink-0" />
                                )}
                                {award.id === 'deadeye' && (
                                  <Crosshair className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
                                )}
                                {award.id === 'butcher' && (
                                  <Swords className="w-3.5 h-3.5 text-[#f87171] shrink-0" />
                                )}
                                {award.id === 'ironclad' && (
                                  <Shield className="w-3.5 h-3.5 text-[#93c5fd] shrink-0" />
                                )}
                                {award.id === 'demolitionist' && (
                                  <Flame className="w-3.5 h-3.5 text-[#fb923c] shrink-0" />
                                )}
                                {award.id === 'scavenger' && (
                                  <Package className="w-3.5 h-3.5 text-[#4ade80] shrink-0" />
                                )}
                                <span
                                  className={`text-xs font-bold truncate ${
                                    award.id === 'mvp' ? 'text-[#e89b2d]' : 'text-[#e2e8f0]'
                                  }`}
                                >
                                  {award.title}
                                </span>
                              </div>
                              <div className="text-sm font-semibold text-white truncate">
                                {award.fighterName}
                              </div>
                              <div className="text-[11px] font-mono-tabular text-[#8c9baa] truncate">
                                {award.statLine}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Battle Kill Feed */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#94a3b8]">
                        Takedown Log
                      </span>
                      <span className="text-[11px] font-mono-tabular text-[#7c8c9e]">
                        {(state.killFeed || []).length} Out of Action
                      </span>
                    </div>
                    {state.killFeed && state.killFeed.length > 0 ? (
                      <div className="divide-y divide-[#232c36] rounded-xl bg-[#161c24] border border-[#252f3b]">
                        {state.killFeed.map((ev) => (
                          <div
                            key={ev.id}
                            className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-left"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono-tabular text-[11px] text-[#64748b] shrink-0">
                                R{ev.round}
                              </span>
                              <Skull className="w-3.5 h-3.5 text-[#f87171] shrink-0" />
                              <div className="truncate">
                                <span
                                  className={`font-semibold ${
                                    ev.killerTeam === 'player'
                                      ? 'text-[#38bdf8]'
                                      : ev.killerTeam === 'enemy'
                                      ? 'text-[#f87171]'
                                      : 'text-[#fb923c]'
                                  }`}
                                >
                                  {ev.killerName}
                                </span>
                                <span className="text-[#7c8c9e]"> downed </span>
                                <span
                                  className={`font-semibold ${
                                    ev.victimTeam === 'player'
                                      ? 'text-[#7dd3fc]'
                                      : 'text-[#fca5a5]'
                                  }`}
                                >
                                  {ev.victimName}
                                </span>
                              </div>
                            </div>
                            <span className="text-[11px] font-mono-tabular text-[#94a3b8] shrink-0">
                              {ev.weaponName}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="px-4 py-3 rounded-xl bg-[#161c24] border border-[#252f3b] text-xs text-[#8c9baa] text-center">
                        No fighters were taken Out of Action before the skirmish ended.
                      </div>
                    )}
                  </div>
                </>
              ) : (
                /* Fighter Performance Ledger */
                <div className="rounded-xl bg-[#161c24] border border-[#252f3b] overflow-x-auto">
                  <table className="w-full text-xs font-mono-tabular border-collapse">
                    <thead>
                      <tr className="text-[#7c8c9e] border-b border-[#232c36] text-left">
                        <th className="py-2 px-3 font-medium">Fighter</th>
                        <th className="py-2 px-2 text-right font-medium">OOA</th>
                        <th className="py-2 px-2 text-right font-medium">Wds</th>
                        <th className="py-2 px-2 text-right font-medium">Acc</th>
                        <th className="py-2 px-3 text-right font-medium">Saves</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#232c36]">
                      {[...state.fighters]
                        .sort((a, b) => {
                          const sa = getFighterStats(a);
                          const sb = getFighterStats(b);
                          const scoreA = sa.kills * 10 + sa.woundsDealt * 3 + sa.savesMade;
                          const scoreB = sb.kills * 10 + sb.woundsDealt * 3 + sb.savesMade;
                          return scoreB - scoreA;
                        })
                        .map((f) => {
                          const st = getFighterStats(f);
                          const acc =
                            st.shotsFired > 0
                              ? `${Math.round((st.shotsHit / st.shotsFired) * 100)}%`
                              : '—';
                          return (
                            <tr
                              key={f.id}
                              className={f.condition === 'out_of_action' ? 'opacity-65' : ''}
                            >
                              <td className="py-2 px-3 font-sans">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className={`font-semibold truncate ${
                                      f.team === 'player' ? 'text-[#38bdf8]' : 'text-[#f87171]'
                                    }`}
                                  >
                                    {f.name}
                                  </span>
                                  {f.condition === 'out_of_action' && (
                                    <span className="text-[10px] font-mono-tabular text-[#f87171]">
                                      OOA
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-2 px-2 text-right font-bold text-[#e89b2d]">
                                {st.kills}
                              </td>
                              <td className="py-2 px-2 text-right text-white">{st.woundsDealt}</td>
                              <td className="py-2 px-2 text-right text-[#94a3b8]">{acc}</td>
                              <td className="py-2 px-3 text-right text-[#93c5fd]">{st.savesMade}</td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Footer CTA */}
            <div className="px-5 py-4 border-t border-[#232c36] bg-[#0e1114] pb-safe">
              <button
                onClick={() => onFinishBattle(state)}
                className="w-full min-h-[48px] rounded-xl bg-[#e89b2d] hover:bg-[#f2a93f] text-[#0e1114] font-semibold text-sm whitespace-nowrap transition-colors"
              >
                {isCampaignBattle ? 'Proceed to Post-Battle Sequence' : 'Return to Menu'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
