import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowRightLeft,
  Award,
  BookmarkPlus,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Dices,
  Flame,
  FlaskConical,
  HeartPulse,
  Lock,
  Map as MapIcon,
  Pencil,
  Play,
  Shield,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Swords,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  getBiomeProfile,
  LAYOUT_ARCHETYPES,
  resolveTerritoryBiome,
} from '../data/biomes';
import {
  EQUIPMENT_SOURCE_LABELS,
  fighterCanAccessMarketSource,
  getItemMarketSource,
  getRequiredTradeScore,
  getSpyrerRigForWeapon,
  inferFighterSpyrerRig,
  SPYRER_RIG_LIST,
} from '../data/equipmentLists';
import {
  ABHUMAN_LINEAGES,
  ABHUMAN_LINEAGE_LIST,
  ALLIANCE_CATEGORY_META,
  applyAbhumanLineageStats,
  BADZONE_CONDITIONS,
  BRUTE_VARIANTS,
  CAMPAIGN_MODES,
  CHAOS_PATRON_LIST,
  CHAOS_PATRONS,
  DRAMATIS_LIST,
  DRAMATIS_PERSONAE,
  FIGHTER_VARIANTS,
  getAbhumanLineageCostDelta,
  getAlliancesByCategory,
  getAvailableBrutesForHouse,
  getDefaultBruteForHouse,
  getFighterVariantsForHouse,
  GUILD_ALLIANCES,
  HOUSE_SIGNATURE_CARD,
  HouseFavourResult,
  OUTCAST_ARCHETYPE_LIST,
  VENATOR_LEGACIES,
} from '../data/expansionContent';
import { HOUSE_LIST, HOUSES } from '../data/houses';
import { BOARD_SIZE_LIST, BOOK_MISSIONS } from '../data/missions';
import { canRoleEquipWeapon, getRecruitLimitReason, ROLE_RESTRICTIONS } from '../data/rules';
import {
  getAvailableSkillsForHouse,
  getSkillXpCost,
  SKILL_CATALOG,
  SKILL_TREE_ORDER,
  UNDERDOG_TACTICS_CARDS,
} from '../data/skills';
import { getIntelligence, getWillpower } from '../game/characteristics';
import {
  applyGeneSmithStats,
  formatGeneSmithLabel,
  GENE_SMITH_UPGRADES,
} from '../data/geneSmithing';
import {
  BIONICS_CATALOG,
  BIONICS_LIST,
  CAWDOR_FAITH_ACTS,
  ESCHER_CHEMS,
  EXOTIC_BEASTS,
  EXOTIC_BEAST_LIST,
  getWyrdPowersForFighter,
  HANGERS_ON_CATALOG,
  HANGERS_ON_LIST,
  LEGENDARY_NAMES,
  LEGENDARY_NAME_LIST,
  SQUAT_ANCESTRY_LIST,
  WARGEAR_CATALOG,
  WARGEAR_LIST,
  WEAPON_ATTACHMENTS,
  WEAPON_ATTACHMENT_LIST,
} from '../data/wargear';
import {
  ARMOR_CATALOG,
  formatWeaponStrength,
  getWeaponSlots,
  hasWeaponSpace,
  MAX_WEAPON_SLOTS,
  TRADING_POST_WEAPONS,
  WEAPON_CATALOG,
} from '../data/weapons';
import {
  applyEscherChem,
  applyGoliathGeneSmith,
  assignOrlockLegendaryName,
  buyArmorForFighter,
  buyAttachmentForFighter,
  buyExoticBeastForFighter,
  buySkillWithXp,
  buyWargearForFighter,
  buyWeaponForFighter,
  canPromoteJuve,
  canSpyrerEvolve,
  claimDowntimeMilestone,
  claimSpyrerRigEvolution,
  computeChemPriceBreakdown,
  computeGangRating,
  computeItemPriceBreakdown,
  computeMedicalPriceBreakdown,
  computeRecruitPriceBreakdown,
  dissolveGuildAlliance,
  equipSpyrerRigSetInCampaign,
  equipWeaponFromStash,
  exportActiveCampaignGangToSaved,
  forgeGuildAlliance,
  getActiveCampaignPlayer,
  getCampaignPlayers,
  getPostBattleOfficerSlots,
  getStarterWeaponForRole,
  getTradingPostDiscount,
  grantGenestealerThirdArm,
  healAllInjuredFighters,
  healFighterAtDoc,
  ADVANCE_ORDER,
  buyRandomSkillWithXp,
  canAffordAdvance,
  findRareTrader,
  getAdvanceXpCost,
  getRareTradeModifiers,
  hasFreeTreatment,
  isAdvanceMaxed,
  NO_RARE_TRADE_SCORE,
  hireDramatisPersonae,
  hireHangerOnOrMerc,
  installBionicForFighter,
  isHotSeatCampaign,
  letCriticalFighterSuccumb,
  payMedicalEscortForFighter,
  payRansomForCapturedFighter,
  performDarkRitual,
  petitionHouseFavours,
  promoteJuveToSpecialist,
  recruitNewFighter,
  redeemDataCrystals,
  renameFighter,
  rollRareTradeAction,
  sellCaptiveToGuilders,
  sellWeaponFromStash,
  setActiveCampaignPlayer,
  setChaosPatron,
  setOutcastArchetype,
  setSquatAncestry,
  setVenatorLegacy,
  spendXpAdvancement,
  toggleGangAlignment,
  triggerCorpseGrinderFeast,
  unequipWeaponToStash,
  workTurfPostBattleAction,
} from '../game/campaignLogic';
import { getHumanOpponentsInTurnOrder } from '../game/battleOpponents';
import {
  loadAiDifficultyPref,
  saveAiDifficultyPref,
  SavedSkirmishSession,
} from '../game/skirmishPersistence';
import {
  AbhumanLineageId,
  AiDifficulty,
  AllianceCategory,
  BoardSize,
  BoardStyle,
  BruteVariantId,
  CampaignState,
  AdvanceStat,
  CapturedFighterRecord,
  EquipmentSource,
  FighterRole,
  GeneSmithOriginId,
  GeneSmithUpgradeId,
  LegendaryNameId,
  SkillId,
  SkillTreeId,
  Territory,
} from '../types/game';
import { AppNavMenuButton } from './AppNavMenu';
import { DiscountedPrice } from './DiscountedPrice';
import { GeneSmithEditor } from './GeneSmithEditor';
import { HouseCrest } from './HouseCrest';
import { LongPressRule } from './RuleReminderProvider';
import { RulesReferenceModal } from './RulesReferenceModal';
import {
  getArmorReminder,
  getAttachmentReminder,
  getBeastReminder,
  getBionicReminder,
  getChemReminder,
  getGeneSmithSummaryReminder,
  getGeneSmithUpgradeReminder,
  getHangerOnReminder,
  getHouseRuleReminder,
  getLegendaryNameReminder,
  getSkillReminder,
  getSpyrerRigReminder,
  getSquatAncestryReminder,
  getStatusReminder,
  getWargearReminder,
  getWeaponReminder,
} from '../data/ruleReminders';

const ADVANCE_LABELS: Record<AdvanceStat, string> = {
  ws: '+1 WS',
  bs: '+1 BS',
  s: '+1 S',
  t: '+1 T',
  w: '+1 W',
  a: '+1 A',
  i: '+1 I',
  m: '+2" M',
  ld: '+1 Ld',
  cl: '+1 Cl',
  wil: '+1 Wil',
  int: '+1 Int',
};

interface CampaignHubProps {
  campaign: CampaignState;
  onUpdateCampaign: (next: CampaignState) => void;
  onLaunchTerritoryBattle: (
    territory: Territory,
    options?: {
      boardStyle?: BoardStyle;
      boardSize?: BoardSize;
      defenderPlayerId?: string | null;
      aiDifficulty?: AiDifficulty;
    }
  ) => void;
  onLaunchRescueBattle?: (record: CapturedFighterRecord) => void;
  savedBattle?: SavedSkirmishSession | null;
  onResumeBattle?: () => void;
  onDiscardSavedBattle?: () => void;
  onStartNewCampaign: () => void;
  onReturnHome: () => void;
  onOpenMenu?: () => void;
  requestedTab?: { tab: HubTab; seq: number } | null;
  onActiveTabChange?: (tab: HubTab) => void;
}

type HubTab = 'map' | 'gang' | 'market' | 'houses';

export function CampaignHub({
  campaign,
  onUpdateCampaign,
  onLaunchTerritoryBattle,
  onLaunchRescueBattle,
  savedBattle,
  onResumeBattle,
  onDiscardSavedBattle,
  onStartNewCampaign,
  onReturnHome,
  onOpenMenu,
  requestedTab,
  onActiveTabChange,
}: CampaignHubProps) {
  const [activeTab, setActiveTab] = useState<HubTab>(requestedTab?.tab || 'map');
  useEffect(() => {
    if (requestedTab) {
      setActiveTab(requestedTab.tab);
    }
  }, [requestedTab]);
  useEffect(() => {
    onActiveTabChange?.(activeTab);
  }, [activeTab, onActiveTabChange]);
  const [selectedTerritoryId, setSelectedTerritoryId] = useState<string>('sump_crossing');
  const [hoveredTerritoryId, setHoveredTerritoryId] = useState<string | null>(null);
  const [rivalryFilter, setRivalryFilter] = useState<'active' | 'settled'>('active');
  const [boardStyleOverride, setBoardStyleOverride] = useState<BoardStyle | null>(null);
  const [boardSizeOverride, setBoardSizeOverride] = useState<BoardSize | null>(null);
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficulty>(() => loadAiDifficultyPref());
  const [hotseatOpponentOverride, setHotseatOpponentOverride] = useState<string>('auto');
  const [selectedFighterId, setSelectedFighterId] = useState<string>(campaign.roster[0]?.id || '');
  const [marketSubtab, setMarketSubtab] = useState<
    'weapons' | 'armor' | 'wargear' | 'extras' | 'bionics' | 'camp' | 'recruit'
  >('weapons');
  const [marketSource, setMarketSource] = useState<EquipmentSource>('house_list');
  const [weaponFilter, setWeaponFilter] = useState<
    'All' | 'Ranged' | 'Heavy' | 'Pistol' | 'Melee' | 'Grenade'
  >('All');
  const [weaponSearch, setWeaponSearch] = useState('');
  const [skillTreeTab, setSkillTreeTab] = useState<'All' | SkillTreeId>('All');
  const [recruitLineage, setRecruitLineage] = useState<AbhumanLineageId>('human');
  const [allianceCategoryTab, setAllianceCategoryTab] = useState<AllianceCategory>('merchant_guild');
  const [recruitBruteVariant, setRecruitBruteVariant] = useState<BruteVariantId>(() =>
    getDefaultBruteForHouse(campaign.houseId)
  );
  const [favourResult, setFavourResult] = useState<HouseFavourResult | null>(null);
  const [mapFilter, setMapFilter] = useState<'all' | 'owned' | 'rival' | 'contested'>('all');
  const [rosterSort, setRosterSort] = useState<'role' | 'rating' | 'xp' | 'injured'>('role');
  const [editingFighterName, setEditingFighterName] = useState(false);
  const [draftFighterName, setDraftFighterName] = useState('');
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [selectedOfficerId, setSelectedOfficerId] = useState<string | null>(null);
  const [rosterGeneOrigin, setRosterGeneOrigin] = useState<GeneSmithOriginId>('vatborn');
  const [rosterGeneUpgrades, setRosterGeneUpgrades] = useState<GeneSmithUpgradeId[]>([]);
  const [recruitGeneOrigin, setRecruitGeneOrigin] = useState<GeneSmithOriginId | undefined>(undefined);
  const [recruitGeneUpgrades, setRecruitGeneUpgrades] = useState<GeneSmithUpgradeId[]>([]);
  const [recruitThirdArm, setRecruitThirdArm] = useState(false);
  const [recruitLegendaryName, setRecruitLegendaryName] = useState<LegendaryNameId | ''>('');
  const [showRosterWyrdPowers, setShowRosterWyrdPowers] = useState(false);

  const hotSeat = isHotSeatCampaign(campaign);
  const players = useMemo(() => getCampaignPlayers(campaign), [campaign]);
  const activePlayer = useMemo(() => getActiveCampaignPlayer(campaign), [campaign]);
  const officerSlots = useMemo(() => getPostBattleOfficerSlots(activePlayer), [activePlayer]);
  const effectiveOfficerId =
    selectedOfficerId && officerSlots.readyOfficers.some((f) => f.id === selectedOfficerId)
      ? selectedOfficerId
      : officerSlots.readyOfficers[0]?.id;
  const rareTrader = findRareTrader(activePlayer, effectiveOfficerId);
  const rareTradeBonus = getRareTradeModifiers(campaign, activePlayer, rareTrader?.trader ?? null).reduce(
    (sum, m) => sum + m.bonus,
    0
  );
  const activePlayerIdx = campaign.activePlayerIndex ?? 0;
  const otherHumanPlayers = useMemo(
    () => getHumanOpponentsInTurnOrder(campaign),
    [campaign]
  );

  const modeDef = CAMPAIGN_MODES[campaign.campaignMode || 'dominion'];
  const availableBrutes = useMemo(
    () => getAvailableBrutesForHouse(activePlayer.houseId),
    [activePlayer.houseId]
  );
  const availableFighterVariants = useMemo(
    () => getFighterVariantsForHouse(activePlayer.houseId),
    [activePlayer.houseId]
  );
  const houseAvailableSkills = useMemo(
    () => getAvailableSkillsForHouse(activePlayer.houseId),
    [activePlayer.houseId]
  );
  const effectiveBruteVariant: BruteVariantId = availableBrutes.some(
    (b) => b.id === recruitBruteVariant
  )
    ? recruitBruteVariant
    : getDefaultBruteForHouse(activePlayer.houseId);

  const playerHouse = HOUSES[activePlayer.houseId];
  const gangRating = useMemo(() => computeGangRating(activePlayer.roster), [activePlayer.roster]);
  const ownedTerritories = useMemo(
    () => campaign.territories.filter((t) => t.ownerId === activePlayer.id),
    [campaign.territories, activePlayer.id]
  );
  const cycleIncome = useMemo(
    () => ownedTerritories.reduce((sum, t) => sum + t.incomeCredits, 0),
    [ownedTerritories]
  );

  const selectedTerritory =
    campaign.territories.find((t) => t.id === selectedTerritoryId) || campaign.territories[0];

  const selectedFighter =
    activePlayer.roster.find((f) => f.id === selectedFighterId) || activePlayer.roster[0];

  const tradingDiscount = useMemo(
    () => getTradingPostDiscount(campaign, activePlayer.id),
    [campaign, activePlayer.id]
  );
  const hasOwnDoc = useMemo(
    () => hasFreeTreatment(campaign, activePlayer.id),
    [campaign, activePlayer.id]
  );
  const capturedList = activePlayer.capturedFighters || [];
  const enemyCaptives = activePlayer.enemyCaptives || [];
  const stashWeapons = activePlayer.stashWeapons || [];
  const rareTradeScore = activePlayer.rareTradeRoll ?? NO_RARE_TRADE_SCORE;
  const campHangersOn = activePlayer.hangersOn || [];

  const ROLE_SORT_RANK: Record<FighterRole, number> = {
    Leader: 0,
    Champion: 1,
    Brute: 2,
    Specialist: 3,
    Ganger: 4,
    Prospect: 5,
    Juve: 6,
  };

  const sortedRoster = useMemo(() => {
    const list = [...activePlayer.roster];
    if (rosterSort === 'rating') {
      return list.sort((a, b) => b.cost - a.cost);
    }
    if (rosterSort === 'xp') {
      return list.sort((a, b) => b.xp - a.xp || b.kills - a.kills);
    }
    if (rosterSort === 'injured') {
      return list.sort(
        (a, b) =>
          (b.inRecovery ? 2 : 0) +
          (b.injuries.length > 0 ? 1 : 0) -
          ((a.inRecovery ? 2 : 0) + (a.injuries.length > 0 ? 1 : 0))
      );
    }
    return list.sort((a, b) => (ROLE_SORT_RANK[a.role] ?? 9) - (ROLE_SORT_RANK[b.role] ?? 9));
  }, [activePlayer.roster, rosterSort]);

  const xpReadyFighters = useMemo(
    () => activePlayer.roster.filter(canAffordAdvance),
    [activePlayer.roster]
  );
  const injuredFighters = useMemo(
    () => activePlayer.roster.filter((f) => f.inRecovery),
    [activePlayer.roster]
  );
  const favoursAvailable = (activePlayer.houseFavoursUsedCycle ?? 0) !== campaign.cycle;
  const crystalsAvailable =
    campaign.campaignMode === 'underhells' ? activePlayer.dataCrystals ?? 0 : 0;
  const hasReadinessItems =
    xpReadyFighters.length > 0 ||
    injuredFighters.length > 0 ||
    favoursAvailable ||
    crystalsAvailable > 0;

  const isTerritoryMatchingFilter = (t: Territory) => {
    if (mapFilter === 'all') return true;
    if (mapFilter === 'owned') return t.ownerId === activePlayer.id;
    if (mapFilter === 'rival') return t.ownerId !== null && t.ownerId !== activePlayer.id;
    return t.ownerId === null;
  };
  const matchingTerritoriesCount = campaign.territories.filter(isTerritoryMatchingFilter).length;

  useEffect(() => {
    setEditingFighterName(false);
  }, [selectedFighter?.id]);

  const stepSelectedFighter = (dir: -1 | 1) => {
    if (sortedRoster.length <= 1 || !selectedFighter) return;
    const idx = sortedRoster.findIndex((f) => f.id === selectedFighter.id);
    const nextIdx = (idx + dir + sortedRoster.length) % sortedRoster.length;
    setSelectedFighterId(sortedRoster[nextIdx].id);
  };

  const getOwnerInfo = (ownerId: string | null) => {
    const human = players.find((p) => p.id === ownerId);
    if (human) {
      return {
        label: human.name,
        color:
          human.id === activePlayer.id
            ? '#e89b2d'
            : HOUSES[human.houseId].primaryColor,
        houseId: human.houseId,
        isHuman: true,
        isActivePlayer: human.id === activePlayer.id,
      };
    }
    const rival = campaign.rivals.find((r) => r.id === ownerId);
    if (rival) {
      return {
        label: rival.name,
        color: HOUSES[rival.houseId].primaryColor,
        houseId: rival.houseId,
        isHuman: false,
        isActivePlayer: false,
      };
    }
    return {
      label: 'Unclaimed Turf',
      color: '#475569',
      houseId: null,
      isHuman: false,
      isActivePlayer: false,
    };
  };

  const recommendedTerritory = useMemo(() => {
    if (selectedTerritory && selectedTerritory.ownerId !== activePlayer.id) return selectedTerritory;
    return (
      campaign.territories.find((t) => t.ownerId !== activePlayer.id) || campaign.territories[0]
    );
  }, [campaign.territories, selectedTerritory, activePlayer.id]);

  const activeAlignment = activePlayer.alignment || 'law_abiding';

  const marketSourceAccess = useMemo(() => {
    if (!selectedFighter) return { allowed: true };
    return fighterCanAccessMarketSource(selectedFighter, marketSource, 'campaign');
  }, [selectedFighter, marketSource]);

  const filteredWeapons = useMemo(() => {
    const q = weaponSearch.trim().toLowerCase();
    return TRADING_POST_WEAPONS.filter((w) => {
      if (weaponFilter !== 'All' && w.category !== weaponFilter) return false;
      if (getItemMarketSource(activePlayer.houseId, 'weapon', w.id) !== marketSource) return false;
      if (q) {
        const hay = `${w.name} ${w.traits.join(' ')} ${w.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [weaponFilter, weaponSearch, activePlayer.houseId, marketSource]);

  const availableArmor = useMemo(() => {
    return Object.values(ARMOR_CATALOG).filter((a) => {
      if (a.cost <= 0 || a.id === 'hunting_rig') return false;
      return getItemMarketSource(activePlayer.houseId, 'armor', a.id) === marketSource;
    });
  }, [activePlayer.houseId, marketSource]);

  const filteredWargear = useMemo(() => {
    return WARGEAR_LIST.filter(
      (g) => getItemMarketSource(activePlayer.houseId, 'wargear', g.id) === marketSource
    );
  }, [activePlayer.houseId, marketSource]);

  const filteredAttachments = useMemo(() => {
    return WEAPON_ATTACHMENT_LIST.filter(
      (att) => getItemMarketSource(activePlayer.houseId, 'attachment', att.id) === marketSource
    );
  }, [activePlayer.houseId, marketSource]);

  const filteredBeasts = useMemo(() => {
    return EXOTIC_BEAST_LIST.filter(
      (b) => getItemMarketSource(activePlayer.houseId, 'beast', b.id) === marketSource
    );
  }, [activePlayer.houseId, marketSource]);

  const filteredBionics = useMemo(() => {
    return BIONICS_LIST.filter(
      (b) => getItemMarketSource(activePlayer.houseId, 'bionic', b.id) === marketSource
    );
  }, [activePlayer.houseId, marketSource]);

  const handleSwitchPlayer = (nextIdx: number) => {
    const next = setActiveCampaignPlayer(campaign, nextIdx);
    onUpdateCampaign(next);
    const nextGang = getActiveCampaignPlayer(next);
    setSelectedFighterId(nextGang.roster[0]?.id || '');
    setHotseatOpponentOverride('auto');
  };

  const handleSaveGangSnapshot = () => {
    const saved = exportActiveCampaignGangToSaved(campaign);
    setExportNotice(`Saved "${saved.name}" to Custom Gangs`);
    window.setTimeout(() => setExportNotice(null), 2600);
  };

  const resolveDefenderChoice = (territory: Territory): string | null | undefined => {
    if (!hotSeat) return undefined;
    // If another human owns this territory, always challenge them in Hot-Seat PvP!
    const humanOwner = players.find((p) => p.id === territory.ownerId && p.id !== activePlayer.id);
    if (humanOwner) return humanOwner.id;
    // If territory is unclaimed or active player's own, use explicit Hot-Seat opponent selector
    if (hotseatOpponentOverride === 'ai') return null;
    // Ignore a remembered pick once that player is the one attacking
    if (otherHumanPlayers.some((p) => p.id === hotseatOpponentOverride)) return hotseatOpponentOverride;
    // Default in hot-seat: face the next human player in turn order!
    return otherHumanPlayers[0]?.id ?? null;
  };

  const navItems: { id: HubTab; label: string; icon: typeof MapIcon }[] = [
    { id: 'map', label: 'Sector Map', icon: MapIcon },
    { id: 'gang', label: 'Gang Roster', icon: Users },
    { id: 'market', label: 'Trading Post', icon: ShoppingBag },
    { id: 'houses', label: 'Houses', icon: Shield },
  ];

  return (
    <div className="min-h-dvh flex flex-col bg-[#0e1114] text-[#e6eaee]">
      {/* Top Navigation Bar (Strict 3-zone contract) */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 sm:gap-6 px-3.5 sm:px-6 h-12 bg-[#0e1114]/95 border-b border-[#232c36]">
        <div className="flex items-center gap-2.5 min-w-0">
          {onOpenMenu && <AppNavMenuButton onOpen={onOpenMenu} />}
          <button
            onClick={onReturnHome}
            className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0 hover:text-[#e89b2d] transition-colors truncate"
          >
            Underhive Dominion
          </button>
        </div>

        <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-[#94a3b8]">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === item.id
                  ? 'border-[#e89b2d] text-white'
                  : 'border-transparent hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setShowRulesModal(true)}
            className="min-h-[36px] px-2.5 rounded-lg bg-[#161c24] hover:bg-[#1f2833] border border-[#252f3b] text-[#cbd5e1] hover:text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#e89b2d]" />
            <span className="hidden sm:inline">Rules</span>
          </button>
          <button
            onClick={() =>
              onLaunchTerritoryBattle(recommendedTerritory, {
                defenderPlayerId: resolveDefenderChoice(recommendedTerritory),
              })
            }
            className="min-h-[36px] px-3.5 rounded-lg bg-[#e89b2d] hover:bg-[#f2a93f] text-[#0e1114] text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            Fight Skirmish
          </button>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-3.5 sm:px-6 py-3 pb-20 md:pb-5 space-y-3.5">
        {/* HOT-SEAT CAMPAIGN PLAYER TURN SWITCHER BAR */}
        {hotSeat && (
          <section className="p-2 rounded-xl bg-[#131820] border border-[#252f3b] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {players.map((p, idx) => {
                const isCurrent = idx === activePlayerIdx;
                return (
                  <button
                    key={p.id}
                    onClick={() => handleSwitchPlayer(idx)}
                    className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                      isCurrent
                        ? 'bg-[#222c38] border-[#e89b2d] text-white'
                        : 'bg-[#0e1114] border-[#232c36] text-[#94a3b8] hover:text-white'
                    }`}
                  >
                    <HouseCrest houseId={p.houseId} size={18} className="shrink-0" />
                    <span>
                      P{idx + 1}: {p.name}
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              onClick={() => handleSwitchPlayer(activePlayerIdx + 1)}
              className="min-h-[34px] px-3 rounded-lg bg-[#1c2530] hover:bg-[#263241] border border-[#2a3440] text-xs font-semibold text-white flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <ArrowRightLeft className="w-3.5 h-3.5 text-[#e89b2d]" />
              <span>Pass to P{((activePlayerIdx + 1) % players.length) + 1}</span>
            </button>
          </section>
        )}

        {/* Compact Campaign Summary Strip */}
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-[#232c36]">
          <div className="flex items-center gap-3 min-w-0">
            <HouseCrest houseId={activePlayer.houseId} size={36} className="shrink-0" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-lg sm:text-xl font-bold text-white truncate leading-tight">
                  {activePlayer.name}
                </h1>
                <button
                  onClick={() => onUpdateCampaign(toggleGangAlignment(campaign))}
                  disabled={(activePlayer.alignment || 'law_abiding') === 'outlaw' && activePlayer.credits < 40}
                  title={
                    (activePlayer.alignment || 'law_abiding') === 'outlaw'
                      ? 'Outlaw (-15% Black Market). Click to pay 40 Cr for Guild Pardon.'
                      : 'Law-Abiding (+20 Cr victory bounty). Click to go Outlaw for free (-15% Black Market).'
                  }
                  className={`px-2 py-0.5 rounded text-[10px] font-semibold border transition-colors whitespace-nowrap disabled:opacity-40 ${
                    (activePlayer.alignment || 'law_abiding') === 'outlaw'
                      ? 'bg-[#2a1518] hover:bg-[#3a1f24] border-[#b91c1c] text-[#fca5a5]'
                      : 'bg-[#122634] hover:bg-[#193549] border-[#0284c7] text-[#7dd3fc]'
                  }`}
                >
                  {(activePlayer.alignment || 'law_abiding') === 'outlaw'
                    ? 'Outlaw · Pardon (40Cr)'
                    : 'Law-Abiding · Go Outlaw'}
                </button>
              </div>
              <p className="text-[11px] text-[#94a3b8] truncate">
                {hotSeat ? `Player ${activePlayerIdx + 1} · ` : ''}
                {playerHouse.name} · Cycle {campaign.cycle}/6 · {campaign.phase} Phase
              </p>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-3 sm:gap-5 text-left shrink-0">
            <div>
              <div className="text-[10px] text-[#7c8c9e]">Stash</div>
              <div className="font-mono-tabular text-sm sm:text-base font-bold text-[#e89b2d]">
                {activePlayer.credits} Cr
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#7c8c9e]">Rating</div>
              <div className="font-mono-tabular text-sm sm:text-base font-bold text-white">
                {gangRating}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#7c8c9e]">Turf</div>
              <div className="font-mono-tabular text-sm sm:text-base font-bold text-white">
                {ownedTerritories.length}/12
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#7c8c9e]">Rep</div>
              <div className="font-mono-tabular text-sm sm:text-base font-bold text-[#38bdf8]">
                {activePlayer.reputation}
              </div>
            </div>
          </div>
        </section>

        {/* Cycle 4 Downtime Milestone Banner (only visible when active) */}
        {campaign.phase === 'Downtime' && !campaign.downtimeClaimed && (
          <section className="px-3.5 py-2.5 rounded-xl bg-[#221a10] border border-[#b45309] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="text-xs text-[#fde68a]">
              <span className="font-display font-bold text-white mr-1.5">Cycle 4 Downtime Milestone:</span>
              Claim +100 Cr (+50 Cr trailing bonus), instant Recovery healing for all gangs, and free Settlement Juve before Takeover Phase.
            </div>
            <button
              onClick={() => onUpdateCampaign(claimDowntimeMilestone(campaign))}
              className="min-h-[38px] px-4 rounded-lg bg-[#e89b2d] hover:bg-[#f2a93f] text-[#0e1114] text-xs font-bold whitespace-nowrap shrink-0"
            >
              Claim Downtime & Enter Takeover
            </button>
          </section>
        )}

        {/* Captured Fighter Alert Strip (only visible when a gang member is held prisoner) */}
        {capturedList.length > 0 && (
          <section className="px-3.5 py-2 rounded-xl bg-[#241417] border border-[#7f1d1d] space-y-1.5">
            {capturedList.map((rec) => (
              <div
                key={rec.fighter.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2 text-[#fca5a5] min-w-0">
                  <ShieldAlert className="w-4 h-4 text-[#ef4444] shrink-0" />
                  <span className="truncate">
                    <span className="font-semibold text-white">{rec.fighter.name}</span> held captive by{' '}
                    <span className="text-white">{rec.capturedByName}</span>
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    disabled={activePlayer.credits < rec.ransomCost}
                    onClick={() =>
                      onUpdateCampaign(payRansomForCapturedFighter(campaign, rec.fighter.id))
                    }
                    className="min-h-[34px] px-3 rounded-lg bg-[#1c2530] hover:bg-[#2a3440] disabled:opacity-40 border border-[#3a4859] text-white text-[11px] font-semibold whitespace-nowrap"
                  >
                    Pay Ransom ({rec.ransomCost} Cr)
                  </button>
                  {onLaunchRescueBattle && (
                    <button
                      onClick={() => onLaunchRescueBattle(rec)}
                      className="min-h-[34px] px-3 rounded-lg bg-[#dc2626] hover:bg-[#ef4444] text-white text-[11px] font-semibold whitespace-nowrap"
                    >
                      Rescue Raid (3D)
                    </button>
                  )}
                </div>
              </div>
            ))}
          </section>
        )}

        {/* Enemy Captives Held in Detention (Sell to Guilders) */}
        {enemyCaptives.length > 0 && (
          <section className="px-3.5 py-2 rounded-xl bg-[#121e2b] border border-[#2563eb]/60 space-y-1.5">
            {enemyCaptives.map((rec) => {
              const saleValue = Math.max(25, Math.round(rec.fighter.cost * 0.5));
              return (
                <div
                  key={rec.fighter.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2 text-[#bae6fd] min-w-0">
                    <Lock className="w-4 h-4 text-[#38bdf8] shrink-0" />
                    <span className="truncate">
                      <span className="font-semibold text-white">{rec.fighter.name}</span> (
                      {HOUSES[rec.capturedByHouseId]?.shortName || rec.capturedByHouseId}) held in Detention
                    </span>
                  </div>
                  <button
                    disabled={officerSlots.remaining === 0}
                    onClick={() =>
                      onUpdateCampaign(
                        sellCaptiveToGuilders(campaign, rec.fighter.id, effectiveOfficerId)
                      )
                    }
                    className="min-h-[34px] px-3 rounded-lg bg-[#e89b2d] hover:bg-[#f2a93f] disabled:opacity-40 text-[#0e1114] text-[11px] font-bold whitespace-nowrap shrink-0"
                  >
                    {officerSlots.remaining === 0
                      ? 'Needs Ready Officer'
                      : `Sell to Guilders (+${saleValue} Cr)`}
                  </button>
                </div>
              );
            })}
          </section>
        )}

        {/* Strict Post-Battle Leader & Champion Action Slots */}
        {officerSlots.officers.length > 0 && (
          <section className="px-3.5 py-2.5 rounded-xl bg-[#131820] border border-[#252f3b] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-[#94a3b8]">
                <span className="font-semibold text-white">Post-Battle Officer Actions</span>
                <span className="mx-1.5 text-[#475569]">·</span>
                <span className="font-mono-tabular text-[#e89b2d]">
                  {officerSlots.remaining}/{officerSlots.totalEligible} Ready
                </span>
                <span className="hidden sm:inline text-[#64748b]">
                  {' '}
                  · 1 action per healthy Leader or Champion between battles
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  disabled={officerSlots.remaining === 0}
                  onClick={() =>
                    onUpdateCampaign(workTurfPostBattleAction(campaign, effectiveOfficerId))
                  }
                  className="min-h-[32px] px-2.5 rounded-lg bg-[#1c2530] hover:bg-[#e89b2d] hover:text-[#0e1114] disabled:opacity-40 border border-[#2a3440] text-white text-[11px] font-semibold whitespace-nowrap transition-colors"
                >
                  Work Turf (+D6×10 Cr)
                </button>
                <button
                  disabled={!rareTrader}
                  onClick={() =>
                    onUpdateCampaign(rollRareTradeAction(campaign, effectiveOfficerId))
                  }
                  className="min-h-[32px] px-2.5 rounded-lg bg-[#1c2530] hover:bg-[#e89b2d] hover:text-[#0e1114] disabled:opacity-40 border border-[#2a3440] text-white text-[11px] font-semibold whitespace-nowrap transition-colors"
                >
                  Seek Rare Trade (2D6)
                </button>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {officerSlots.officers.map((slot) => {
                const isSelected = slot.status === 'ready' && slot.fighter.id === effectiveOfficerId;
                return (
                  <button
                    key={slot.fighter.id}
                    type="button"
                    disabled={slot.status !== 'ready'}
                    onClick={() => setSelectedOfficerId(slot.fighter.id)}
                    className={`min-h-[28px] px-2.5 py-1 rounded-lg border text-[11px] text-left transition-colors ${
                      isSelected
                        ? 'bg-[#222c38] border-[#e89b2d] text-white'
                        : slot.status === 'ready'
                        ? 'bg-[#0e1114] border-[#2a3440] text-[#cbd5e1] hover:border-[#64748b]'
                        : 'bg-[#0e1114]/60 border-[#1e2630] text-[#64748b] cursor-default'
                    }`}
                  >
                    <span className="font-semibold text-white/90">{slot.fighter.name}</span>
                    <span className="text-[#64748b] mx-1">·</span>
                    <span className="text-[#94a3b8]">{slot.fighter.role}</span>
                    <span className="text-[#64748b] mx-1">·</span>
                    <span
                      className={
                        slot.status === 'ready'
                          ? 'text-[#4ade80] font-semibold'
                          : slot.status === 'used'
                          ? 'text-[#e89b2d]'
                          : 'text-[#f87171]'
                      }
                    >
                      {slot.status === 'ready'
                        ? 'Ready'
                        : slot.status === 'used'
                        ? slot.actionLabel
                        : slot.unavailableReason}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Auto-Saved Mid-Battle Resume Banner */}
        {savedBattle && onResumeBattle && (
          <section className="px-3.5 py-2.5 rounded-xl bg-[#0f1d29] border border-[#38bdf8]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex items-center -space-x-1.5 shrink-0">
                <HouseCrest houseId={savedBattle.state.playerHouseId} size={26} />
                <HouseCrest houseId={savedBattle.state.enemyHouseId} size={26} />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-display font-bold text-white truncate">
                  Battle in Progress · {savedBattle.state.territoryName}
                </div>
                <div className="text-[11px] text-[#94a3b8] font-mono-tabular truncate">
                  {savedBattle.state.playerGangName} vs {savedBattle.state.enemyGangName} ·{' '}
                  {savedBattle.state.phase === 'deploy'
                    ? 'Deployment'
                    : `Round ${savedBattle.state.round}`}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={onResumeBattle}
                className="min-h-[36px] px-3.5 rounded-lg bg-[#38bdf8] hover:bg-[#7dd3fc] text-[#0b1320] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Resume Battle</span>
              </button>
              {onDiscardSavedBattle && (
                <button
                  onClick={onDiscardSavedBattle}
                  title="Discard saved battle"
                  aria-label="Discard saved battle"
                  className="min-h-[36px] min-w-[36px] rounded-lg bg-[#162330] hover:bg-[#2a1719] border border-[#2c3b4c] hover:border-[#7f1d1d] text-[#94a3b8] hover:text-[#fca5a5] flex items-center justify-center transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </section>
        )}

        {/* Between-Battle Actionable Readiness Strip (Auto-Hides When Gang Is Battle-Ready) */}
        {hasReadinessItems && (
          <section className="px-3 py-2 rounded-xl bg-[#131820] border border-[#252f3b] flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[#94a3b8] whitespace-nowrap">
              Between-Battle Actions
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {xpReadyFighters.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('gang');
                    setSelectedFighterId(xpReadyFighters[0].id);
                  }}
                  className="h-8 px-2.5 rounded-lg bg-[#1d2733] hover:bg-[#e89b2d] hover:text-[#0e1114] border border-[#2f3e50] text-[#fbbf24] text-[11px] font-semibold transition-colors whitespace-nowrap"
                >
                  Level Up ({xpReadyFighters.length})
                </button>
              )}
              {injuredFighters.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('gang');
                    setSelectedFighterId(injuredFighters[0].id);
                  }}
                  className="h-8 px-2.5 rounded-lg bg-[#241618] hover:bg-[#3a1f22] border border-[#7f1d1d] text-[#fca5a5] text-[11px] font-semibold transition-colors whitespace-nowrap"
                >
                  Recovery ({injuredFighters.length})
                </button>
              )}
              {favoursAvailable && (
                <button
                  type="button"
                  onClick={() => {
                    const res = petitionHouseFavours(campaign);
                    if (res) {
                      setFavourResult(res.result);
                      onUpdateCampaign(res.campaign);
                      setActiveTab('gang');
                    }
                  }}
                  className="h-8 px-2.5 rounded-lg bg-[#1b2230] hover:bg-[#2a3444] border border-[#2f3d4f] text-[#e2e8f0] text-[11px] font-semibold transition-colors whitespace-nowrap"
                >
                  Petition House Favours (2D6)
                </button>
              )}
              {crystalsAvailable > 0 && (
                <button
                  type="button"
                  onClick={() => onUpdateCampaign(redeemDataCrystals(campaign, crystalsAvailable))}
                  className="h-8 px-2.5 rounded-lg bg-[#123344] hover:bg-[#0891b2] border border-[#1d546b] text-[#67e8f9] hover:text-white text-[11px] font-semibold transition-colors whitespace-nowrap"
                >
                  Redeem {crystalsAvailable} Crystal{crystalsAvailable > 1 ? 's' : ''} (+{crystalsAvailable * 35} Cr)
                </button>
              )}
            </div>
          </section>
        )}

        {/* TAB 1: DOMINION SECTOR MAP */}
        {activeTab === 'map' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Interactive Hive Primus Territory Network SVG */}
            <div className="lg:col-span-7 rounded-2xl bg-[#131820] border border-[#252f3b] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-sm sm:text-base font-bold text-white">
                    {modeDef.name} — {modeDef.mapEntityPlural} Map
                  </h2>
                  <p className="text-[11px] text-[#8c9baa]">
                    Tap a {modeDef.mapEntityLabel.toLowerCase()} node to inspect boons · {matchingTerritoriesCount}/{campaign.territories.length} shown
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <div className="inline-flex rounded-lg bg-[#0e1114] border border-[#252f3b] p-0.5 gap-0.5">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'owned', label: 'Owned' },
                        { id: 'rival', label: 'Rival' },
                        { id: 'contested', label: 'Open' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setMapFilter(opt.id)}
                        className={`h-7 px-2 rounded-md text-[10px] font-semibold transition-colors whitespace-nowrap ${
                          mapFilter === opt.id
                            ? 'bg-[#e89b2d] text-[#0e1114]'
                            : 'text-[#94a3b8] hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <div className="text-xs font-mono-tabular text-[#e89b2d] shrink-0">
                    +{cycleIncome} Cr/cycle
                  </div>
                </div>
              </div>

              {campaign.campaignMode === 'underhells' && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0e1922] border border-[#1d3b4d]">
                  <div className="flex items-center gap-3 text-[11px] font-mono-tabular">
                    <span className="text-[#22d3ee] font-semibold">
                      Abyss Threat Lv {campaign.underhellsThreat ?? 1}/6
                    </span>
                    <span className="text-[#cbd5e1]">
                      Data-Crystals: <strong className="text-white">{activePlayer.dataCrystals ?? 0}</strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={(activePlayer.dataCrystals ?? 0) <= 0}
                    onClick={() => onUpdateCampaign(redeemDataCrystals(campaign, 1))}
                    className="h-7 px-2.5 rounded-lg bg-[#164e63] hover:bg-[#0891b2] disabled:opacity-40 text-white text-[11px] font-semibold transition-colors whitespace-nowrap"
                  >
                    Redeem 1 Crystal (+35 Cr)
                  </button>
                </div>
              )}

              <div className="relative w-full aspect-[4/3] sm:aspect-[16/10] lg:max-h-[420px] rounded-xl bg-[#090d12] border border-[#1f2833] overflow-hidden">
                <svg
                  viewBox="0 0 100 100"
                  className="w-full h-full select-none"
                  role="img"
                  aria-label="Hive Primus Dominion Turf Map"
                >
                  <defs>
                    <radialGradient id="hiveSpireGlow" cx="50%" cy="50%" r="55%">
                      <stop offset="0%" stopColor="#1e293b" stopOpacity="0.45" />
                      <stop offset="65%" stopColor="#0f151d" stopOpacity="0.18" />
                      <stop offset="100%" stopColor="#070a0e" stopOpacity="0" />
                    </radialGradient>
                  </defs>

                  <rect x={0} y={0} width={100} height={100} fill="url(#hiveSpireGlow)" />

                  {/* Hive Spire Concentric Structural Rings & Sector Grid */}
                  {[18, 34, 48].map((r) => (
                    <circle
                      key={`ring_${r}`}
                      cx={50}
                      cy={50}
                      r={r}
                      fill="none"
                      stroke="#16202c"
                      strokeWidth="0.3"
                      strokeDasharray={r === 34 ? '1.6 1.4' : undefined}
                    />
                  ))}
                  {[20, 40, 60, 80].map((v) => (
                    <g key={v} stroke="#141c26" strokeWidth="0.24">
                      <line x1={v} y1={0} x2={v} y2={100} />
                      <line x1={0} y1={v} x2={100} y2={v} />
                    </g>
                  ))}

                  {/* Faceted Hexagonal Sector Turf Control Zones */}
                  {campaign.territories.map((t) => {
                    const owner = getOwnerInfo(t.ownerId);
                    const isFocused = t.id === selectedTerritory.id || t.id === hoveredTerritoryId;
                    const matchesFilter = isTerritoryMatchingFilter(t);
                    const r = isFocused ? 11.2 : 9.8;
                    const hexPts = Array.from({ length: 6 })
                      .map((_, i) => {
                        const a = (Math.PI / 3) * i - Math.PI / 6;
                        return `${(t.mapX + Math.cos(a) * r).toFixed(2)},${(
                          t.mapY +
                          Math.sin(a) * r
                        ).toFixed(2)}`;
                      })
                      .join(' ');
                    return (
                      <polygon
                        key={`zone_${t.id}`}
                        points={hexPts}
                        fill={owner.color}
                        fillOpacity={
                          !matchesFilter && !isFocused
                            ? 0.03
                            : owner.isActivePlayer
                            ? isFocused
                              ? 0.22
                              : 0.14
                            : t.ownerId
                            ? isFocused
                              ? 0.18
                              : 0.1
                            : 0.04
                        }
                        stroke={owner.color}
                        strokeOpacity={isFocused ? 0.65 : owner.isActivePlayer ? 0.35 : 0.18}
                        strokeWidth={isFocused ? '0.55' : '0.32'}
                        className="pointer-events-none"
                      />
                    );
                  })}

                  {/* Supply Conduits & Contested Raid Frontlines */}
                  {campaign.territories.map((t) =>
                    t.connections.map((targetId) => {
                      if (t.id > targetId) return null;
                      const other = campaign.territories.find((x) => x.id === targetId);
                      if (!other) return null;
                      const bothOwned =
                        t.ownerId === activePlayer.id && other.ownerId === activePlayer.id;
                      const isFrontline =
                        (t.ownerId === activePlayer.id && other.ownerId !== activePlayer.id) ||
                        (other.ownerId === activePlayer.id && t.ownerId !== activePlayer.id);
                      const isLinkedFocus =
                        t.id === selectedTerritory.id ||
                        other.id === selectedTerritory.id ||
                        t.id === hoveredTerritoryId ||
                        other.id === hoveredTerritoryId;

                      return (
                        <g key={`${t.id}-${other.id}`}>
                          {bothOwned && (
                            <line
                              x1={t.mapX}
                              y1={t.mapY}
                              x2={other.mapX}
                              y2={other.mapY}
                              stroke="#e89b2d"
                              strokeOpacity={0.28}
                              strokeWidth="2.1"
                            />
                          )}
                          <line
                            x1={t.mapX}
                            y1={t.mapY}
                            x2={other.mapX}
                            y2={other.mapY}
                            stroke={
                              bothOwned
                                ? '#e89b2d'
                                : isFrontline
                                ? isLinkedFocus
                                  ? '#f87171'
                                  : '#b91c1c'
                                : isLinkedFocus
                                ? '#64748b'
                                : '#263343'
                            }
                            strokeWidth={
                              bothOwned ? '0.85' : isFrontline ? (isLinkedFocus ? '0.85' : '0.55') : '0.45'
                            }
                            strokeDasharray={bothOwned ? undefined : isFrontline ? '1.8 1.0' : '1.2 1.2'}
                          />
                        </g>
                      );
                    })
                  )}

                  {/* Territory Stronghold Nodes */}
                  {campaign.territories.map((t) => {
                    const owner = getOwnerInfo(t.ownerId);
                    const isSelected = t.id === selectedTerritory.id;
                    const isHovered = t.id === hoveredTerritoryId;
                    const matchesFilter = isTerritoryMatchingFilter(t);
                    const hasRecentBattle = campaign.history.some((h) => h.territoryId === t.id);
                    const hasActiveVendettaHere =
                      Boolean(t.ownerId) &&
                      t.ownerId !== activePlayer.id &&
                      (campaign.rivalries || []).some(
                        (r) =>
                          r.status === 'active' &&
                          ((r.aggressorGangId === t.ownerId && r.victimGangId === activePlayer.id) ||
                            (r.victimGangId === t.ownerId && r.aggressorGangId === activePlayer.id))
                      );

                    return (
                      <g
                        key={t.id}
                        onClick={() => {
                          setSelectedTerritoryId(t.id);
                          setBoardStyleOverride(null);
                          setBoardSizeOverride(null);
                        }}
                        onMouseEnter={() => setHoveredTerritoryId(t.id)}
                        onMouseLeave={() => setHoveredTerritoryId((prev) => (prev === t.id ? null : prev))}
                        className="cursor-pointer"
                        opacity={matchesFilter || isSelected ? 1 : 0.24}
                      >
                        {(isSelected || isHovered) && (
                          <circle
                            cx={t.mapX}
                            cy={t.mapY}
                            r={isSelected ? 5.8 : 5.1}
                            fill="none"
                            stroke={isSelected ? '#ffffff' : '#94a3b8'}
                            strokeWidth={isSelected ? '0.7' : '0.45'}
                          />
                        )}
                        <circle
                          cx={t.mapX}
                          cy={t.mapY}
                          r="3.8"
                          fill="#0f141b"
                          stroke={owner.color}
                          strokeWidth={owner.isActivePlayer ? '1.35' : '0.95'}
                        />
                        <circle cx={t.mapX} cy={t.mapY} r="1.45" fill={owner.color} />

                        {/* Vendetta or Recent Battle Corner Marker */}
                        {hasActiveVendettaHere && (
                          <g transform={`translate(${t.mapX + 3.6}, ${t.mapY - 3.6})`}>
                            <circle r="1.75" fill="#7f1d1d" stroke="#ef4444" strokeWidth="0.4" />
                            <path
                              d="M-0.75,-0.75 L0.75,0.75 M0.75,-0.75 L-0.75,0.75"
                              stroke="#fecaca"
                              strokeWidth="0.45"
                            />
                          </g>
                        )}
                        {!hasActiveVendettaHere && hasRecentBattle && (
                          <circle
                            cx={t.mapX + 3.5}
                            cy={t.mapY - 3.5}
                            r="1.15"
                            fill="#e89b2d"
                            stroke="#090d12"
                            strokeWidth="0.35"
                          />
                        )}

                        <text
                          x={t.mapX}
                          y={t.mapY + 7.2}
                          textAnchor="middle"
                          fill={isSelected ? '#ffffff' : isHovered ? '#e2e8f0' : '#9fb0c2'}
                          fontSize="2.65"
                          fontWeight={isSelected ? '700' : '500'}
                          fontFamily="Plus Jakarta Sans, sans-serif"
                        >
                          {t.name.split(' ').slice(0, 2).join(' ')}
                        </text>
                        {(isSelected || isHovered) && (
                          <text
                            x={t.mapX}
                            y={t.mapY + 10.1}
                            textAnchor="middle"
                            fill="#e89b2d"
                            fontSize="2.1"
                            fontWeight="600"
                            fontFamily="monospace"
                          >
                            +{t.incomeCredits} Cr
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>

              {/* Turf Dominance Breakdown Bar */}
              {(() => {
                const total = Math.max(1, campaign.territories.length);
                const ownedCnt = campaign.territories.filter((t) => t.ownerId === activePlayer.id).length;
                const rivalCnt = campaign.territories.filter(
                  (t) => t.ownerId && t.ownerId !== activePlayer.id
                ).length;
                const openCnt = total - ownedCnt - rivalCnt;
                return (
                  <div className="space-y-1.5">
                    <div className="h-1.5 w-full rounded-full bg-[#1a222d] overflow-hidden flex">
                      <div
                        className="h-full bg-[#e89b2d]"
                        style={{ width: `${(ownedCnt / total) * 100}%` }}
                        title={`Your Turf: ${ownedCnt}`}
                      />
                      <div
                        className="h-full bg-[#ef4444]"
                        style={{ width: `${(rivalCnt / total) * 100}%` }}
                        title={`Rival Turf: ${rivalCnt}`}
                      />
                      <div
                        className="h-full bg-[#475569]"
                        style={{ width: `${(openCnt / total) * 100}%` }}
                        title={`Unclaimed: ${openCnt}`}
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#94a3b8]">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-tabular">
                        <span className="text-[#e89b2d] font-semibold">
                          {hotSeat ? activePlayer.name : 'Your Turf'}: {ownedCnt}
                        </span>
                        <span>·</span>
                        <span className="text-[#fca5a5]">Rivals: {rivalCnt}</span>
                        <span>·</span>
                        <span className="text-[#94a3b8]">Open: {openCnt}</span>
                      </div>
                      <span className="text-[10px] text-[#7c8c9e]">
                        Red × = Active Vendetta · Amber dot = Recent Clash
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* Persistent Fighter Rivalries & Vendettas Ledger */}
              {(() => {
                const allRivalries = campaign.rivalries || [];
                const activeRivalries = allRivalries.filter((r) => r.status === 'active');
                const settledRivalries = allRivalries.filter((r) => r.status === 'settled');
                const shownList = rivalryFilter === 'active' ? activeRivalries : settledRivalries;

                return (
                  <div className="pt-2.5 border-t border-[#202a36] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Flame className="w-3.5 h-3.5 text-[#ef4444]" />
                        <h3 className="font-display text-xs font-bold text-white">
                          Fighter Rivalries & Blood Feuds
                        </h3>
                        <span className="font-mono-tabular text-[10px] text-[#7c8c9e]">
                          Hatred: Re-roll 1s vs Nemesis · +1 XP Takedown
                        </span>
                      </div>
                      <div className="inline-flex rounded-lg bg-[#0e1114] border border-[#252f3b] p-0.5 gap-0.5">
                        <button
                          type="button"
                          onClick={() => setRivalryFilter('active')}
                          className={`h-6 px-2 rounded text-[10px] font-semibold transition-colors ${
                            rivalryFilter === 'active'
                              ? 'bg-[#dc2626] text-white'
                              : 'text-[#94a3b8] hover:text-white'
                          }`}
                        >
                          Active ({activeRivalries.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setRivalryFilter('settled')}
                          className={`h-6 px-2 rounded text-[10px] font-semibold transition-colors ${
                            rivalryFilter === 'settled'
                              ? 'bg-[#16a34a] text-white'
                              : 'text-[#94a3b8] hover:text-white'
                          }`}
                        >
                          Settled ({settledRivalries.length})
                        </button>
                      </div>
                    </div>

                    {shownList.length === 0 ? (
                      <div className="px-3 py-2.5 rounded-lg bg-[#0d1117] border border-[#1f2833] text-[11px] text-[#7c8c9e]">
                        {rivalryFilter === 'active'
                          ? 'No active vendettas yet. When fighters take each other Out of Action or inflict Lasting Injuries in battle, persistent blood feuds are forged here.'
                          : 'No settled grudges recorded yet. Put a sworn nemesis Out of Action in a skirmish to settle the score.'}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-0.5">
                        {shownList.map((riv) => (
                          <div
                            key={riv.id}
                            className={`px-2.5 py-2 rounded-lg border text-[11px] space-y-1 ${
                              riv.status === 'active'
                                ? 'bg-[#1a1114] border-[#5b1d24]'
                                : 'bg-[#0f1c15] border-[#1f4d32]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <HouseCrest houseId={riv.victimHouseId} size={18} className="shrink-0" />
                                <span className="font-semibold text-white truncate">{riv.victimName}</span>
                                <span className="text-[#ef4444] font-bold">vs</span>
                                <span className="font-semibold text-[#fca5a5] truncate">{riv.aggressorName}</span>
                                <HouseCrest houseId={riv.aggressorHouseId} size={18} className="shrink-0" />
                              </div>
                              <span className="font-mono-tabular text-[10px] text-[#7c8c9e] shrink-0">
                                C{riv.cycleCreated}
                              </span>
                            </div>
                            <div className="text-[10px] text-[#9fb0c2] leading-snug">
                              {riv.status === 'settled'
                                ? `Settled in Cycle ${riv.cycleSettled ?? riv.cycleCreated} by ${riv.settledByName || riv.victimName}`
                                : riv.summary}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Selected Territory Dossier & Launch Skirmish */}
            <div className="lg:col-span-5 space-y-3">
              {selectedTerritory && (() => {
                const mission = BOOK_MISSIONS[selectedTerritory.missionId || 'stand_off'];
                const activeStyle: BoardStyle =
                  boardStyleOverride || selectedTerritory.preferredStyle || mission.defaultStyle;
                const activeSize: BoardSize = boardSizeOverride || mission.defaultSize || 'standard';
                const ownerInfo = getOwnerInfo(selectedTerritory.ownerId);
                const ownedByOtherHuman = ownerInfo.isHuman && !ownerInfo.isActivePlayer;
                const chosenDefenderId = resolveDefenderChoice(selectedTerritory);

                return (
                  <div className="rounded-2xl bg-[#131820] border border-[#252f3b] p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0">
                        <div className="text-[11px] font-mono-tabular text-[#8c9baa] truncate">
                          {selectedTerritory.sector} · {mission.name} ({mission.bookRef})
                        </div>
                        <h3 className="font-display text-lg font-bold text-white leading-tight">
                          {selectedTerritory.name}
                        </h3>
                      </div>
                      {ownerInfo.houseId && (
                        <HouseCrest
                          houseId={ownerInfo.houseId}
                          size={32}
                          className="shrink-0"
                        />
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 py-2 border-y border-[#232c36] text-xs">
                      <div>
                        <div className="text-[10px] text-[#7c8c9e]">Controlled By</div>
                        <div className="font-semibold text-white truncate">{ownerInfo.label}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#7c8c9e]">Cycle Income</div>
                        <div className="font-mono-tabular font-semibold text-[#e89b2d]">
                          +{selectedTerritory.incomeCredits} Cr · +{selectedTerritory.reputationBonus} Rep
                        </div>
                      </div>
                    </div>

                    <div className="text-[11px] text-[#94a3b8] leading-snug">
                      <span className="font-semibold text-white">Boon ({selectedTerritory.boonTitle}): </span>
                      {selectedTerritory.boonDesc}
                    </div>

                    {(() => {
                      const bz = BADZONE_CONDITIONS[selectedTerritory.badzoneCondition || 'standard'];
                      const resolvedBiome = resolveTerritoryBiome(selectedTerritory);
                      const biomeProfile = getBiomeProfile(resolvedBiome.biomeId);
                      const layoutProfile = LAYOUT_ARCHETYPES[resolvedBiome.layoutArchetype];
                      return (
                        <div className="space-y-1.5">
                          <div className="text-[11px] text-[#94a3b8] leading-snug flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#0e1114] border border-[#232c36]">
                            <span className="flex items-center gap-1.5 min-w-0 truncate">
                              <span
                                className="w-2 h-2 rounded-[1px] shrink-0"
                                style={{ backgroundColor: biomeProfile.swatchHex }}
                              />
                              <span className="font-semibold text-[#cbd5e1] truncate">
                                {biomeProfile.name}
                              </span>
                            </span>
                            <span className="font-mono-tabular text-[10px] text-[#8c9baa] shrink-0">
                              {layoutProfile.name}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#94a3b8] leading-snug flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#0e1114] border border-[#232c36]">
                            <span className="truncate">
                              <span className="font-semibold text-[#cbd5e1]">Badzone: </span>
                              {bz.name}
                            </span>
                            <span
                              className="font-mono-tabular text-[10px] font-semibold shrink-0"
                              style={{ color: bz.accentColor }}
                            >
                              {bz.shortTag}
                            </span>
                          </div>
                        </div>
                      );
                    })()}

                    {(() => {
                      const defGangId = chosenDefenderId || selectedTerritory.ownerId;
                      const territoryVendettas =
                        defGangId && defGangId !== activePlayer.id
                          ? (campaign.rivalries || []).filter(
                              (r) =>
                                r.status === 'active' &&
                                ((r.aggressorGangId === defGangId && r.victimGangId === activePlayer.id) ||
                                  (r.victimGangId === defGangId && r.aggressorGangId === activePlayer.id))
                            )
                          : [];
                      if (territoryVendettas.length === 0) return null;
                      return (
                        <div className="px-2.5 py-2 rounded-lg bg-[#211115] border border-[#6e212b] text-[11px] space-y-0.5">
                          <div className="font-semibold text-[#fca5a5] flex items-center gap-1.5">
                            <Flame className="w-3.5 h-3.5 text-[#ef4444] shrink-0" />
                            <span>
                              {territoryVendettas.length} Active Blood Feud
                              {territoryVendettas.length > 1 ? 's' : ''} in this Sector
                            </span>
                          </div>
                          <div className="text-[10px] text-[#e2e8f0] truncate">
                            {territoryVendettas
                              .slice(0, 2)
                              .map((v) => `${v.victimName} vs ${v.aggressorName}`)
                              .join(' · ')}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Board Mode Toggle */}
                    <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#0e1114] border border-[#232c36]">
                      <button
                        onClick={() => setBoardStyleOverride('sector_mechanicus')}
                        className={`min-h-[34px] px-2 rounded-md text-xs font-semibold transition-colors ${
                          activeStyle === 'sector_mechanicus'
                            ? 'bg-[#222c38] text-white border border-[#e89b2d]'
                            : 'text-[#8c9baa] hover:text-white'
                        }`}
                      >
                        Sector Mechanicus
                      </button>
                      <button
                        onClick={() => setBoardStyleOverride('zone_mortalis')}
                        className={`min-h-[34px] px-2 rounded-md text-xs font-semibold transition-colors ${
                          activeStyle === 'zone_mortalis'
                            ? 'bg-[#222c38] text-white border border-[#e89b2d]'
                            : 'text-[#8c9baa] hover:text-white'
                        }`}
                      >
                        Zone Mortalis
                      </button>
                    </div>

                    {/* Board Size Selector */}
                    <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[#0e1114] border border-[#232c36]">
                      {BOARD_SIZE_LIST.map((sz) => (
                        <button
                          key={sz.id}
                          onClick={() => setBoardSizeOverride(sz.id)}
                          title={`${sz.description}${sz.id === mission.defaultSize ? ' · Mission Default' : ''}`}
                          className={`min-h-[32px] px-1.5 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                            activeSize === sz.id
                              ? 'bg-[#222c38] text-white border border-[#e89b2d]'
                              : 'text-[#8c9baa] hover:text-white'
                          }`}
                        >
                          {sz.label} {sz.shortLabel}
                        </button>
                      ))}
                    </div>

                    {/* Hot-Seat Opponent Selector when territory isn't owned by another human */}
                    {hotSeat && !ownedByOtherHuman && (
                      <select
                        value={chosenDefenderId ?? 'ai'}
                        onChange={(e) => setHotseatOpponentOverride(e.target.value)}
                        className="w-full h-9 px-2.5 rounded-lg bg-[#0e1114] border border-[#2a3440] text-xs text-white focus:outline-none focus:border-[#e89b2d]"
                      >
                        {otherHumanPlayers.map((p) => (
                          <option key={p.id} value={p.id}>
                            Hot-Seat PvP vs {p.name} ({HOUSES[p.houseId].shortName})
                          </option>
                        ))}
                        {campaign.rivals.length > 0 && (
                          <option value="ai">Solo vs AI Rival House</option>
                        )}
                      </select>
                    )}

                    {/* AI Difficulty Selector (when fighting AI rival) */}
                    {!ownedByOtherHuman && !(hotSeat && chosenDefenderId) && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10px] text-[#7c8c9e]">
                          <span>AI Difficulty</span>
                          <span className="text-[#94a3b8]">
                            {aiDifficulty === 'recruit'
                              ? 'Relaxed'
                              : aiDifficulty === 'veteran'
                              ? 'Ruthless · Combos'
                              : 'House Doctrines'}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[#0e1114] border border-[#232c36]">
                          {([
                            { id: 'recruit', label: 'Recruit' },
                            { id: 'ganger', label: 'Ganger' },
                            { id: 'veteran', label: 'Veteran' },
                          ] as { id: AiDifficulty; label: string }[]).map((tier) => (
                            <button
                              key={tier.id}
                              onClick={() => {
                                setAiDifficulty(tier.id);
                                saveAiDifficultyPref(tier.id);
                              }}
                              className={`min-h-[30px] px-1.5 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                                aiDifficulty === tier.id
                                  ? 'bg-[#222c38] text-white border border-[#e89b2d]'
                                  : 'text-[#8c9baa] hover:text-white'
                              }`}
                            >
                              {tier.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <button
                      onClick={() =>
                        onLaunchTerritoryBattle(selectedTerritory, {
                          boardStyle: activeStyle,
                          boardSize: activeSize,
                          defenderPlayerId: chosenDefenderId,
                          aiDifficulty,
                        })
                      }
                      className="w-full min-h-[42px] rounded-xl bg-[#e89b2d] hover:bg-[#f2a93f] text-[#0e1114] font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                    >
                      <Swords className="w-4 h-4" />
                      <span>
                        {ownedByOtherHuman
                          ? `Challenge ${ownerInfo.label} (Hot-Seat)`
                          : hotSeat && chosenDefenderId
                          ? 'Fight Hot-Seat 3D Skirmish'
                          : ownerInfo.isActivePlayer
                          ? 'Defend Territory in 3D'
                          : selectedTerritory.ownerId
                          ? 'Challenge Rival in 3D'
                          : 'Stake Claim in 3D'}
                      </span>
                    </button>
                  </div>
                );
              })()}

              {/* Compact Campaign Chronicle */}
              <div className="rounded-2xl bg-[#131820] border border-[#252f3b] p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-xs font-bold text-white">Campaign Log</h3>
                  <span className="text-[11px] font-mono-tabular text-[#7c8c9e]">
                    {activePlayer.battlesWon}W - {activePlayer.battlesFought - activePlayer.battlesWon}L
                  </span>
                </div>
                <div className="space-y-1.5 max-h-28 overflow-y-auto">
                  {campaign.history.map((h, i) => (
                    <div
                      key={i}
                      className="text-[11px] pb-1.5 border-b border-[#1d2530] last:border-0 text-[#cbd5e1]"
                    >
                      <span className="font-mono-tabular text-[#7c8c9e] mr-1.5">C{h.cycle}</span>
                      {h.summary}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: GANG ROSTER & XP ADVANCEMENTS */}
        {activeTab === 'gang' && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#94a3b8]">
                <span>
                  Managing <span className="text-white font-semibold">{activePlayer.name}</span> ({activePlayer.roster.length} fighters)
                </span>
                {campHangersOn.length > 0 && (
                  <span className="text-[11px] text-[#4ade80]">
                    · Camp: {campHangersOn.map((id) => HANGERS_ON_CATALOG[id]?.name || id).join(', ')}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {hasOwnDoc && injuredFighters.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onUpdateCampaign(healAllInjuredFighters(campaign))}
                    className="min-h-[34px] px-3 rounded-lg bg-[#241618] hover:bg-[#3a1f22] disabled:opacity-40 border border-[#7f1d1d] text-xs font-semibold text-[#fca5a5] flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <HeartPulse className="w-3.5 h-3.5 text-[#ef4444]" />
                    <span>
                      Treat All ({injuredFighters.length} · Free)
                    </span>
                  </button>
                )}
                {exportNotice && (
                  <span className="text-xs font-medium text-[#4ade80]">{exportNotice}</span>
                )}
                <button
                  onClick={handleSaveGangSnapshot}
                  className="min-h-[34px] px-3 rounded-lg bg-[#1c2530] hover:bg-[#263241] border border-[#2a3440] text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap"
                >
                  <BookmarkPlus className="w-3.5 h-3.5 text-[#e89b2d]" />
                  <span>Save to Custom Gangs</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Fighter List with Quick Sort Bar */}
              <div className="lg:col-span-5 rounded-2xl bg-[#131820] border border-[#252f3b] overflow-hidden">
                <div className="px-3 py-2 border-b border-[#232c36] flex items-center justify-between gap-2 bg-[#10151c]">
                  <span className="text-[11px] font-semibold text-[#94a3b8]">Sort Crew</span>
                  <div className="inline-flex rounded-lg bg-[#0b0f14] border border-[#232c36] p-0.5 gap-0.5">
                    {(
                      [
                        { id: 'role', label: 'Role' },
                        { id: 'rating', label: 'Rating' },
                        { id: 'xp', label: 'XP' },
                        { id: 'injured', label: 'Injured' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setRosterSort(opt.id)}
                        className={`h-7 px-2 rounded-md text-[10px] font-semibold transition-colors whitespace-nowrap ${
                          rosterSort === opt.id
                            ? 'bg-[#e89b2d] text-[#0e1114]'
                            : 'text-[#94a3b8] hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="divide-y divide-[#232c36] max-h-[480px] overflow-y-auto">
                  {sortedRoster.map((f) => {
                    const active = f.id === selectedFighter?.id;
                    const readyXp = canAffordAdvance(f);
                    return (
                      <button
                        key={f.id}
                        onClick={() => setSelectedFighterId(f.id)}
                        className={`w-full text-left px-3.5 py-2 flex items-center justify-between gap-2.5 transition-colors min-h-[48px] ${
                          active ? 'bg-[#1c2430]' : 'hover:bg-[#171e27]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-display font-bold text-xs sm:text-sm text-white truncate">
                              {f.name}
                            </span>
                            {(f.criticalInjury || f.inRecovery) && (
                              <span className="text-[10px] font-medium text-[#f87171] whitespace-nowrap">
                                {f.criticalInjury ? 'Critical' : 'Recovery'}
                              </span>
                            )}
                            {readyXp && (
                              <span className="text-[10px] font-mono-tabular font-semibold text-[#4ade80] whitespace-nowrap">
                                +XP
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#8c9baa] truncate">
                            {f.role === 'Brute' && f.bruteVariantId && BRUTE_VARIANTS[f.bruteVariantId]
                              ? `${BRUTE_VARIANTS[f.bruteVariantId].shortName} · `
                              : f.fighterVariantId && FIGHTER_VARIANTS[f.fighterVariantId]
                              ? `${FIGHTER_VARIANTS[f.fighterVariantId].shortName} · `
                              : f.abhumanLineage && f.abhumanLineage !== 'human'
                              ? `${ABHUMAN_LINEAGES[f.abhumanLineage].shortLabel} · `
                              : `${playerHouse.roleTitles[f.role]} · `}
                            {f.weapons.map((w) => WEAPON_CATALOG[w]?.name).filter(Boolean).join(', ')}
                          </div>
                        </div>
                        <div className="text-right font-mono-tabular shrink-0">
                          <div className="text-[11px] font-semibold text-[#e89b2d]">{f.xp} XP</div>
                          <div className="text-[10px] text-[#7c8c9e]">{f.cost} Cr</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Selected Fighter Profile Card */}
              {selectedFighter && (
                <div className="lg:col-span-7 rounded-2xl bg-[#131820] border border-[#252f3b] p-4 space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] text-[#94a3b8]">
                        {selectedFighter.role === 'Brute' &&
                        selectedFighter.bruteVariantId &&
                        BRUTE_VARIANTS[selectedFighter.bruteVariantId]
                          ? BRUTE_VARIANTS[selectedFighter.bruteVariantId].name
                          : selectedFighter.fighterVariantId &&
                            FIGHTER_VARIANTS[selectedFighter.fighterVariantId]
                          ? FIGHTER_VARIANTS[selectedFighter.fighterVariantId].name
                          : (
                            <>
                              {selectedFighter.abhumanLineage && selectedFighter.abhumanLineage !== 'human'
                                ? `${ABHUMAN_LINEAGES[selectedFighter.abhumanLineage].shortLabel} · `
                                : ''}
                              {playerHouse.roleTitles[selectedFighter.role]}
                            </>
                          )}{' '}
                        · {selectedFighter.kills} Takedowns · {selectedFighter.advances} Advances
                      </div>
                      {editingFighterName ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            onUpdateCampaign(
                              renameFighter(campaign, selectedFighter.id, draftFighterName)
                            );
                            setEditingFighterName(false);
                          }}
                          className="flex items-center gap-1.5 mt-1"
                        >
                          <input
                            type="text"
                            maxLength={28}
                            value={draftFighterName}
                            onChange={(e) => setDraftFighterName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') setEditingFighterName(false);
                            }}
                            autoFocus
                            aria-label="Fighter name"
                            className="h-8 px-2.5 rounded-lg bg-[#0b0f14] border border-[#e89b2d] text-sm font-display font-bold text-white w-full max-w-[240px]"
                          />
                          <button
                            type="submit"
                            aria-label="Save fighter name"
                            className="h-8 w-8 rounded-lg bg-[#e89b2d] text-[#0e1114] flex items-center justify-center shrink-0"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingFighterName(false)}
                            aria-label="Cancel rename"
                            className="h-8 w-8 rounded-lg bg-[#1a222c] text-[#94a3b8] hover:text-white flex items-center justify-center shrink-0"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </form>
                      ) : (
                        <div className="flex items-center gap-2">
                          <h2 className="font-display text-xl font-bold text-white leading-tight truncate">
                            {selectedFighter.name}
                          </h2>
                          <button
                            type="button"
                            onClick={() => {
                              setDraftFighterName(selectedFighter.name);
                              setEditingFighterName(true);
                            }}
                            title="Rename fighter"
                            aria-label={`Rename ${selectedFighter.name}`}
                            className="w-7 h-7 rounded-lg bg-[#18202a] hover:bg-[#232f3d] text-[#94a3b8] hover:text-white flex items-center justify-center shrink-0 transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                      {selectedFighter.abhumanLineage && selectedFighter.abhumanLineage !== 'human' && (
                        <div className="text-[11px] text-[#e89b2d] mt-0.5">
                          {ABHUMAN_LINEAGES[selectedFighter.abhumanLineage].traitName} ·{' '}
                          <span className="text-[#94a3b8]">
                            {ABHUMAN_LINEAGES[selectedFighter.abhumanLineage].traitSummary}
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {sortedRoster.length > 1 && (
                        <div className="inline-flex items-center rounded-lg bg-[#0e1114] border border-[#252f3b]">
                          <button
                            type="button"
                            onClick={() => stepSelectedFighter(-1)}
                            aria-label="Previous fighter"
                            title="Previous fighter"
                            className="w-8 h-8 flex items-center justify-center text-[#94a3b8] hover:text-white transition-colors"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => stepSelectedFighter(1)}
                            aria-label="Next fighter"
                            title="Next fighter"
                            className="w-8 h-8 flex items-center justify-center text-[#94a3b8] hover:text-white border-l border-[#252f3b] transition-colors"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                      <div className="text-right font-mono-tabular">
                        <div className="text-base font-bold text-[#e89b2d]">{selectedFighter.xp} XP</div>
                        <div className="text-[11px] text-[#8c9baa]">{selectedFighter.cost} Cr</div>
                      </div>
                    </div>
                  </div>

                  {/* Authentic Necromunda Statline Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-center font-mono-tabular text-xs border-collapse">
                      <thead>
                        <tr className="text-[#7c8c9e] border-b border-[#232c36]">
                          {['M', 'WS', 'BS', 'S', 'T', 'W', 'I', 'A', 'Ld', 'Cl', 'Wil', 'Int', 'Sv'].map((col) => (
                            <th key={col} className="py-1 px-0.5 font-medium text-[11px]">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="text-white font-bold text-xs sm:text-sm">
                          <td className="py-1.5">{selectedFighter.stats.m * 2}"</td>
                          <td className="py-1.5">{selectedFighter.stats.ws}+</td>
                          <td className="py-1.5">{selectedFighter.stats.bs}+</td>
                          <td className="py-1.5">{selectedFighter.stats.s}</td>
                          <td className="py-1.5">{selectedFighter.stats.t}</td>
                          <td className="py-1.5">{selectedFighter.stats.w}</td>
                          <td className="py-1.5">{selectedFighter.stats.i}+</td>
                          <td className="py-1.5">{selectedFighter.stats.a}</td>
                          <td className="py-1.5">{selectedFighter.stats.ld}+</td>
                          <td className="py-1.5">{selectedFighter.stats.cl}+</td>
                          <td className="py-1.5">{getWillpower(selectedFighter)}+</td>
                          <td className="py-1.5">{getIntelligence(selectedFighter)}+</td>
                          <td className="py-1.5">
                            {selectedFighter.stats.sv <= 6 ? `${selectedFighter.stats.sv}+` : '-'}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* Campaign Career Record */}
                  {selectedFighter.careerStats && selectedFighter.careerStats.battles > 0 && (() => {
                    const cs = selectedFighter.careerStats!;
                    const acc = cs.shotsFired > 0 ? Math.round((cs.shotsHit / cs.shotsFired) * 100) : null;
                    return (
                      <div className="pt-2 border-t border-[#232c36] space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-[#94a3b8]">Career Record</span>
                          <span className="font-mono-tabular text-[#cbd5e1]">
                            {cs.battles} {cs.battles === 1 ? 'Battle' : 'Battles'}
                            {' · '}
                            {cs.woundsDealt} Wounds
                            {acc !== null ? ` · ${acc}% Acc` : ''}
                            {cs.mvpAwards > 0 ? ` · ${cs.mvpAwards} MVP` : ''}
                            {cs.barrelsDetonated > 0 ? ` · ${cs.barrelsDetonated} Blasts` : ''}
                          </span>
                        </div>
                        {cs.awardHistory.length > 0 && (
                          <div className="text-[11px] text-[#e89b2d] truncate">
                            <span className="text-[#7c8c9e]">Honours: </span>
                            {cs.awardHistory.slice(-4).reverse().join(' · ')}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Equipped Loadout (with Unequip to Stash) */}
                  <div className="space-y-1.5 pt-2 border-t border-[#232c36]">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-[#94a3b8]">
                        Equipped Armory ({getWeaponSlots(selectedFighter.weapons)}/{MAX_WEAPON_SLOTS} slots, Unwieldy takes 2) · <span className="font-normal text-[#64748b]">Hold any item for rules</span>
                      </span>
                      {selectedFighter.skills.length > 0 && (
                        <span className="text-[#38bdf8] font-medium truncate ml-2">
                          Skills:{' '}
                          {selectedFighter.skills.map((sk, idx) => (
                            <span key={sk}>
                              {idx > 0 ? ', ' : ''}
                              <LongPressRule
                                reminder={getSkillReminder(sk)}
                                className="underline decoration-dotted decoration-[#38bdf8]/50 cursor-help"
                              >
                                {SKILL_CATALOG[sk as SkillId]?.name || sk}
                              </LongPressRule>
                            </span>
                          ))}
                        </span>
                      )}
                    </div>
                    <div className="divide-y divide-[#1d2530] rounded-xl bg-[#0f141a] border border-[#232c36]">
                      {selectedFighter.weapons.map((wid, wIdx) => {
                        const w = WEAPON_CATALOG[wid];
                        if (!w) return null;
                        return (
                          <LongPressRule
                            key={`${wid}_${wIdx}`}
                            as="div"
                            reminder={getWeaponReminder(w, selectedFighter.attachments)}
                            className="px-3 py-1.5 flex items-center justify-between gap-2 text-xs cursor-help"
                          >
                            <div className="min-w-0">
                              <span className="font-semibold text-white">{w.name}</span>
                              <span className="text-[11px] text-[#8c9baa] ml-2">
                                {w.traits.join(' · ') || w.category}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-mono-tabular text-[11px] text-[#cbd5e1] whitespace-nowrap">
                                {w.longRange * 2}" · {formatWeaponStrength(w)} · AP{w.ap} · D{w.damage}
                              </span>
                              {selectedFighter.weapons.length > 1 && (
                                <button
                                  onClick={() =>
                                    onUpdateCampaign(
                                      unequipWeaponToStash(campaign, selectedFighter.id, wid)
                                    )
                                  }
                                  className="px-2 py-0.5 rounded bg-[#1a222c] hover:bg-[#263241] border border-[#2a3440] text-[10px] font-medium text-[#cbd5e1]"
                                >
                                  Stash
                                </button>
                              )}
                            </div>
                          </LongPressRule>
                        );
                      })}
                      <LongPressRule
                        as="div"
                        reminder={getArmorReminder(selectedFighter.armorId)}
                        className="px-3 py-1.5 flex items-center justify-between text-xs cursor-help"
                      >
                        <span className="font-semibold text-white">
                          {ARMOR_CATALOG[selectedFighter.armorId]?.name || 'Flak Armor'}
                        </span>
                        <span className="font-mono-tabular text-[11px] text-[#94a3b8]">
                          Save {selectedFighter.stats.sv <= 6 ? `${selectedFighter.stats.sv}+` : 'None'}
                        </span>
                      </LongPressRule>
                      {((selectedFighter.wargear && selectedFighter.wargear.length > 0) ||
                        (selectedFighter.attachments && selectedFighter.attachments.length > 0) ||
                        (selectedFighter.bionics && selectedFighter.bionics.length > 0) ||
                        selectedFighter.exoticBeast ||
                        selectedFighter.legendaryName ||
                        selectedFighter.thirdArm ||
                        selectedFighter.chemElixir ||
                        selectedFighter.geneSmith) && (
                        <div className="px-3 py-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                          {(selectedFighter.wargear || []).map((gid) => (
                            <LongPressRule
                              key={gid}
                              reminder={getWargearReminder(gid)}
                              className="px-2 py-0.5 rounded bg-[#1a2430] border border-[#2d3e52] text-[#e89b2d] font-medium cursor-help"
                            >
                              {WARGEAR_CATALOG[gid]?.name || gid}
                            </LongPressRule>
                          ))}
                          {selectedFighter.exoticBeast && (
                            <LongPressRule
                              reminder={getBeastReminder(selectedFighter.exoticBeast)}
                              className="px-2 py-0.5 rounded bg-[#11271c] border border-[#15803d] text-[#86efac] font-medium cursor-help"
                            >
                              Pet: {EXOTIC_BEASTS[selectedFighter.exoticBeast]?.name}
                            </LongPressRule>
                          )}
                          {(selectedFighter.attachments || []).map((aid) => (
                            <LongPressRule
                              key={aid}
                              reminder={getAttachmentReminder(aid)}
                              className="px-2 py-0.5 rounded bg-[#2a1d11] border border-[#b45309] text-[#fed7aa] font-medium cursor-help"
                            >
                              {WEAPON_ATTACHMENTS[aid]?.name}
                            </LongPressRule>
                          ))}
                          {(selectedFighter.bionics || []).map((bid) => (
                            <LongPressRule
                              key={bid}
                              reminder={getBionicReminder(bid)}
                              className="px-2 py-0.5 rounded bg-[#0f2630] border border-[#0891b2] text-[#67e8f9] font-medium cursor-help"
                            >
                              {BIONICS_CATALOG[bid]?.name}
                            </LongPressRule>
                          ))}
                          {selectedFighter.legendaryName && (
                            <LongPressRule
                              reminder={getLegendaryNameReminder(selectedFighter.legendaryName)}
                              className="px-2 py-0.5 rounded bg-[#2b2010] border border-[#d97706] text-[#fde68a] font-medium cursor-help"
                            >
                              "{LEGENDARY_NAMES[selectedFighter.legendaryName]?.name}"
                            </LongPressRule>
                          )}
                          {selectedFighter.thirdArm && (
                            <LongPressRule
                              reminder={getStatusReminder('third_arm')}
                              className="px-2 py-0.5 rounded bg-[#27162e] border border-[#9333ea] text-[#e9d5ff] font-medium cursor-help"
                            >
                              Extra Third Arm (+1A, No Unwieldy)
                            </LongPressRule>
                          )}
                          {selectedFighter.chemElixir && (
                            <LongPressRule
                              reminder={getChemReminder(selectedFighter.chemElixir)}
                              className="px-2 py-0.5 rounded bg-[#27162e] border border-[#7e22ce] text-[#e9d5ff] font-medium cursor-help"
                            >
                              Chem: {ESCHER_CHEMS.find((c) => c.id === selectedFighter.chemElixir)?.name}
                            </LongPressRule>
                          )}
                          {selectedFighter.geneSmith && (
                            <>
                              <LongPressRule
                                reminder={getGeneSmithSummaryReminder(
                                  selectedFighter.geneSmith,
                                  selectedFighter.geneSmithUpgrades
                                )}
                                className="px-2 py-0.5 rounded bg-[#291714] border border-[#b91c1c] text-[#fca5a5] font-medium cursor-help"
                              >
                                Gene-Smith: {formatGeneSmithLabel(selectedFighter.geneSmith, selectedFighter.geneSmithUpgrades)}
                              </LongPressRule>
                              {(selectedFighter.geneSmithUpgrades || []).map((uid) => {
                                const u = GENE_SMITH_UPGRADES[uid];
                                if (!u) return null;
                                return (
                                  <LongPressRule
                                    key={uid}
                                    reminder={getGeneSmithUpgradeReminder(uid)}
                                    className="px-2 py-0.5 rounded bg-[#1d1417] border border-[#991b1b]/70 text-[#fecaca] font-medium cursor-help"
                                  >
                                    {u.name}
                                  </LongPressRule>
                                );
                              })}
                            </>
                          )}
                        </div>
                      )}
                      {selectedFighter.injuries.length > 0 && (
                        <div className="px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] bg-[#1e1214]">
                          <span className="text-[#fca5a5] truncate">
                            Injuries: {selectedFighter.injuries.map((i) => i.name).join(', ')}
                          </span>
                          <button
                            onClick={() => {
                              setActiveTab('market');
                              setMarketSubtab('bionics');
                            }}
                            className="text-[10px] font-semibold text-[#67e8f9] hover:underline whitespace-nowrap shrink-0"
                          >
                            Cure via Bionics →
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Collapsible Wyrd / Psychoterica Powers Preview for Psyker-Capable Fighters */}
                  {(() => {
                    const wyrdPowers = getWyrdPowersForFighter(
                      selectedFighter.houseId,
                      selectedFighter.role,
                      {
                        fighterVariantId: selectedFighter.fighterVariantId,
                        outcastArchetype: selectedFighter.outcastArchetype,
                        guildAlliance:
                          activePlayer.guildAlliance && !activePlayer.guildAlliance.brokePact
                            ? activePlayer.guildAlliance.guildId
                            : null,
                      }
                    );
                    if (wyrdPowers.length === 0) return null;
                    return (
                      <div className="rounded-xl bg-[#101420] border border-[#6366f1]/30 px-3 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-[#a5b4fc]">
                            Wyrd / Psychoterica Powers ({wyrdPowers.length} accessible in battle)
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowRosterWyrdPowers((v) => !v)}
                            className="h-7 px-2 rounded bg-[#182034] border border-[#4f46e5]/40 text-[10px] font-semibold text-[#c7d2fe] hover:text-white whitespace-nowrap"
                          >
                            {showRosterWyrdPowers ? 'Hide Powers' : 'Inspect Powers'}
                          </button>
                        </div>
                        {showRosterWyrdPowers && (
                          <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {wyrdPowers.map((p) => (
                              <div
                                key={p.id}
                                className="px-2.5 py-1.5 rounded-lg bg-[#0c1018] border border-[#232c3d] text-[10px]"
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-semibold text-white">{p.name}</span>
                                  <span className="text-[9px] text-[#818cf8] uppercase">
                                    {p.discipline}
                                  </span>
                                </div>
                                <p className="text-[#94a3b8] leading-snug mt-0.5">{p.summary}</p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* House Doctrine Summary for Cawdor / Enforcers / Nomads */}
                  {(activePlayer.houseId === 'cawdor' ||
                    activePlayer.houseId === 'enforcers' ||
                    activePlayer.houseId === 'nomads') && (
                    <div className="px-3 py-2 rounded-xl bg-[#11161d] border border-[#232c36] text-[11px] text-[#94a3b8] leading-snug">
                      {activePlayer.houseId === 'cawdor' && (
                        <>
                          <span className="text-[#fbbf24] font-semibold">Path of Faith: </span>
                          Channel Faith Dice each round in battle for{' '}
                          {Object.values(CAWDOR_FAITH_ACTS)
                            .map((a) => `${a.name} (${a.faithCost}F)`)
                            .join(' · ')}
                          .
                        </>
                      )}
                      {activePlayer.houseId === 'enforcers' && (
                        <>
                          <span className="text-[#7dd3fc] font-semibold">Precinct Discipline: </span>
                          Carapace & Subjugator Riot Shields hold lanes; Concussion and Photon Flash suppress enemy activations.
                        </>
                      )}
                      {activePlayer.houseId === 'nomads' && (
                        <>
                          <span className="text-[#d9b382] font-semibold">Ash Wastes Nomads: </span>
                          Sky Mantle conceals fighters in cover past 12"; Stormcallers summon Ash Storms that Nomads see through unhindered.
                        </>
                      )}
                    </div>
                  )}

                  {/* Juve -> Specialist Promotion Banner */}
                  {canPromoteJuve(selectedFighter) && (
                    <div className="p-2.5 rounded-xl bg-[#13251a] border border-[#15803d] flex items-center justify-between gap-2.5">
                      <div className="text-xs text-[#bbf7d0]">
                        <span className="font-semibold text-white">Veteran Juve Ready: </span>
                        Promote to Specialist for +1 BS/WS and Heavy weapon access.
                      </div>
                      <button
                        onClick={() =>
                          onUpdateCampaign(promoteJuveToSpecialist(campaign, selectedFighter.id))
                        }
                        className="min-h-[36px] px-3 rounded-lg bg-[#22c55e] hover:bg-[#4ade80] text-[#0e1114] text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
                      >
                        <Award className="w-3.5 h-3.5" />
                        <span>Promote (Free)</span>
                      </button>
                    </div>
                  )}

                  {/* Faction-Specific Campaign Upgrades (Escher Chem-Alchemy, Goliath Gene-Smithing, Spyrer Rig Evolution) */}
                  {activePlayer.houseId === 'escher' && (() => {
                    return (
                      <div className="pt-2 border-t border-[#232c36] space-y-1.5">
                        <div className="text-[11px] font-semibold text-[#e9d5ff] flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5">
                            <FlaskConical className="w-3.5 h-3.5 text-[#c084fc]" />
                            <span>House Escher Chem-Alchemy ({ESCHER_CHEMS.length} Elixirs)</span>
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                          {ESCHER_CHEMS.map((chem) => {
                            const equipped = selectedFighter.chemElixir === chem.id;
                            const priceBreakdown = computeChemPriceBreakdown(
                              campaign,
                              activePlayer.id,
                              chem.id
                            );
                            const canAfford = activePlayer.credits >= priceBreakdown.finalCost;
                            return (
                              <LongPressRule
                                key={chem.id}
                                as="div"
                                reminder={getChemReminder(chem.id)}
                                className={`p-2 rounded-lg border transition-colors flex flex-col justify-between gap-1.5 ${
                                  equipped
                                    ? 'bg-[#2a1835] border-[#c084fc] text-white'
                                    : 'bg-[#0f141a] border-[#252f3b] text-[#cbd5e1]'
                                }`}
                              >
                                <div>
                                  <div className="flex items-center justify-between gap-1.5">
                                    <span className="text-[11px] font-semibold truncate">
                                      {equipped ? '✓ ' : ''}
                                      {chem.name}
                                    </span>
                                    <DiscountedPrice breakdown={priceBreakdown} size="xs" />
                                  </div>
                                  <div className="text-[10px] text-[#94a3b8] line-clamp-1 mt-0.5">
                                    {chem.effect}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  disabled={equipped || !canAfford}
                                  onClick={() =>
                                    onUpdateCampaign(
                                      applyEscherChem(campaign, selectedFighter.id, chem.id)
                                    )
                                  }
                                  className="w-full h-7 rounded-md bg-[#1d2733] hover:bg-[#c084fc] hover:text-[#0e1114] disabled:opacity-40 text-[10px] font-semibold text-white transition-colors"
                                >
                                  {equipped ? 'Equipped' : canAfford ? 'Brew & Equip' : 'Need Credits'}
                                </button>
                              </LongPressRule>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  {activePlayer.houseId === 'goliath' && (
                    <div className="pt-2 border-t border-[#232c36]">
                      {selectedFighter.geneSmith ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#fca5a5]">
                          <div>
                            <span className="font-semibold text-white">Goliath Gene-Smithing: </span>
                            <span>
                              {formatGeneSmithLabel(
                                selectedFighter.geneSmith,
                                selectedFighter.geneSmithUpgrades
                              )}{' '}
                              applied permanently
                            </span>
                          </div>
                        </div>
                      ) : (
                        <GeneSmithEditor
                          mode="campaign_apply"
                          origin={rosterGeneOrigin}
                          upgrades={rosterGeneUpgrades}
                          onChange={(nextOrigin, nextUpgrades) => {
                            if (nextOrigin) setRosterGeneOrigin(nextOrigin);
                            setRosterGeneUpgrades(nextUpgrades);
                          }}
                          availableCredits={activePlayer.credits}
                          onApplyCampaign={() => {
                            onUpdateCampaign(
                              applyGoliathGeneSmith(
                                campaign,
                                selectedFighter.id,
                                rosterGeneOrigin,
                                rosterGeneUpgrades
                              )
                            );
                            setRosterGeneUpgrades([]);
                          }}
                          compact
                        />
                      )}
                    </div>
                  )}

                  {activePlayer.houseId === 'spyrers' && (
                    <div className="pt-2 border-t border-[#232c36] flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[11px] text-[#7dd3fc]">
                        <span className="font-semibold text-white">Spyrer Hunting Rig Evolution: </span>
                        {canSpyrerEvolve(selectedFighter)
                          ? 'Kill threshold met! Claim free suit evolution:'
                          : `${selectedFighter.kills % 2}/2 kills toward next free evolution (${selectedFighter.rigUpgrades || 0} claimed)`}
                      </div>
                      {canSpyrerEvolve(selectedFighter) && (
                        <div className="flex items-center gap-1.5">
                          {(['w', 'a', 'sv'] as const).map((upg) => (
                            <button
                              key={upg}
                              onClick={() =>
                                onUpdateCampaign(
                                  claimSpyrerRigEvolution(campaign, selectedFighter.id, upg)
                                )
                              }
                              className="min-h-[34px] px-2.5 rounded-lg bg-[#0f344c] hover:bg-[#0284c7] border border-[#38bdf8] text-white text-[11px] font-bold whitespace-nowrap"
                            >
                              +1 {upg.toUpperCase()}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {activePlayer.houseId === 'orlock' &&
                    (selectedFighter.role === 'Leader' || selectedFighter.role === 'Champion') && (
                      <div className="pt-2 border-t border-[#232c36] space-y-1.5">
                        <div className="text-[11px] font-semibold text-[#fde68a]">
                          House Orlock Legendary Names (Leader / Champion)
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                          {LEGENDARY_NAME_LIST.map((ln) => {
                            const equipped = selectedFighter.legendaryName === ln.id;
                            return (
                              <LongPressRule key={ln.id} as="div" reminder={getLegendaryNameReminder(ln.id)}>
                                <button
                                  disabled={equipped || activePlayer.credits < ln.cost}
                                  onClick={() =>
                                    onUpdateCampaign(
                                      assignOrlockLegendaryName(campaign, selectedFighter.id, ln.id)
                                    )
                                  }
                                  className={`w-full p-2 rounded-lg border text-left transition-colors disabled:pointer-events-none ${
                                    equipped
                                      ? 'bg-[#2b2010] border-[#f59e0b] text-white'
                                      : 'bg-[#0f141a] hover:bg-[#1b2230] disabled:opacity-40 border-[#252f3b] text-[#cbd5e1]'
                                  }`}
                                >
                                  <div className="text-[11px] font-semibold truncate">
                                    {equipped ? '✓ ' : ''}
                                    {ln.name} ({ln.cost}Cr)
                                  </div>
                                  <div className="text-[10px] text-[#94a3b8] line-clamp-1">{ln.perk}</div>
                                </button>
                              </LongPressRule>
                            );
                          })}
                        </div>
                      </div>
                    )}

                  {activePlayer.houseId === 'corpsegrinder' && (
                    <div className="pt-2 border-t border-[#232c36] flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[11px] text-[#fca5a5]">
                        <span className="font-semibold text-white">Corpse Grinder Meat Stash: </span>
                        {activePlayer.meatStash || 0} Meat harvested from kills
                        {activePlayer.bloodFeastReady
                          ? ' · BLOOD FEAST ACTIVE (+1 S / +1 A next battle!)'
                          : ' (Spend 2 Meat for Blood Feast)'}
                      </div>
                      <button
                        disabled={(activePlayer.meatStash || 0) < 2 || Boolean(activePlayer.bloodFeastReady)}
                        onClick={() => onUpdateCampaign(triggerCorpseGrinderFeast(campaign))}
                        className="min-h-[34px] px-3 rounded-lg bg-[#7f1d1d] hover:bg-[#b91c1c] disabled:opacity-40 border border-[#ef4444] text-white text-[11px] font-bold whitespace-nowrap"
                      >
                        {activePlayer.bloodFeastReady ? 'Feast Ready!' : 'Blood Feast (2 Meat)'}
                      </button>
                    </div>
                  )}

                  {activePlayer.houseId === 'squats' && (
                    <div className="pt-2 border-t border-[#232c36] space-y-1.5">
                      <div className="text-[11px] font-semibold text-[#fed7aa]">
                        Ironhead Squat Charter Ancestry (Active Gang Doctrine)
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                        {SQUAT_ANCESTRY_LIST.map((anc) => {
                          const active = (activePlayer.squatAncestry || 'vartijan') === anc.id;
                          return (
                            <LongPressRule key={anc.id} as="div" reminder={getSquatAncestryReminder(anc.id)}>
                              <button
                                onClick={() => onUpdateCampaign(setSquatAncestry(campaign, anc.id))}
                                className={`w-full p-2 rounded-lg border text-left transition-colors ${
                                  active
                                    ? 'bg-[#2a1f12] border-[#e89b2d] text-white'
                                    : 'bg-[#0f141a] hover:bg-[#1b2230] border-[#252f3b] text-[#cbd5e1]'
                                }`}
                              >
                                <div className="text-[11px] font-semibold truncate">
                                  {active ? '✓ ' : ''}
                                  {anc.name}
                                </div>
                                <div className="text-[10px] text-[#94a3b8] line-clamp-1">{anc.summary}</div>
                              </button>
                            </LongPressRule>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {activePlayer.houseId === 'chaos_helot' && (() => {
                    const activePatron = CHAOS_PATRONS[activePlayer.chaosPatron || 'khorne'];
                    return (
                      <div className="pt-2 border-t border-[#232c36] space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-[11px] text-[#fca5a5]">
                            <span className="font-semibold text-white">Dark Altar ({activePatron.name}): </span>
                            {activePlayer.darkRitualActive
                              ? `${activePatron.boonTitle} ACTIVE for next battle!`
                              : activePatron.boonDesc}
                          </div>
                          <button
                            disabled={Boolean(activePlayer.darkRitualActive)}
                            onClick={() => onUpdateCampaign(performDarkRitual(campaign))}
                            className="min-h-[34px] px-3 rounded-lg bg-[#7f1d1d] hover:bg-[#b91c1c] disabled:opacity-40 border border-[#ef4444] text-white text-[11px] font-bold whitespace-nowrap"
                          >
                            {activePlayer.darkRitualActive ? 'Dark Ritual Ready' : 'Perform Dark Ritual (2D6)'}
                          </button>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                          {CHAOS_PATRON_LIST.map((p) => {
                            const isSelected = (activePlayer.chaosPatron || 'khorne') === p.id;
                            return (
                              <button
                                key={p.id}
                                onClick={() => onUpdateCampaign(setChaosPatron(campaign, p.id))}
                                className={`p-2 rounded-lg border text-left transition-colors ${
                                  isSelected
                                    ? 'bg-[#2a1419] border-[#ef4444] text-white'
                                    : 'bg-[#0f141a] hover:bg-[#1b2230] border-[#252f3b] text-[#cbd5e1]'
                                }`}
                              >
                                <div className="text-[11px] font-semibold truncate">
                                  {isSelected ? '✓ ' : ''}
                                  {p.name}
                                </div>
                                <div className="text-[10px] text-[#94a3b8] truncate">{p.boonTitle}</div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  {activePlayer.houseId === 'venators' && (
                    <div className="pt-2 border-t border-[#232c36] space-y-1.5">
                      <div className="text-[11px] font-semibold text-[#fde68a]">
                        Venator House Legacy (Active Gang Heritage · +35 Cr Officer Bounties)
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                        {VENATOR_LEGACIES.map((leg) => {
                          const active = (activePlayer.venatorLegacy || 'orlock') === leg.houseId;
                          return (
                            <button
                              key={leg.houseId}
                              onClick={() => onUpdateCampaign(setVenatorLegacy(campaign, leg.houseId))}
                              className={`p-2 rounded-lg border text-left transition-colors ${
                                active
                                  ? 'bg-[#2a1f12] border-[#e89b2d] text-white'
                                  : 'bg-[#0f141a] hover:bg-[#1b2230] border-[#252f3b] text-[#cbd5e1]'
                              }`}
                            >
                              <div className="text-[11px] font-semibold truncate">
                                {active ? '✓ ' : ''}
                                {leg.shortTag} Legacy
                              </div>
                              <div className="text-[10px] text-[#94a3b8] line-clamp-1">{leg.bonusDesc}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {activePlayer.houseId === 'outcasts' && (
                    <div className="pt-2 border-t border-[#232c36] space-y-1.5">
                      <div className="text-[11px] font-semibold text-[#fbbf24]">
                        Outcast Elevated Leader Archetype (Book of the Outcast)
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        {OUTCAST_ARCHETYPE_LIST.map((arch) => {
                          const active = (activePlayer.outcastArchetype || 'survivor') === arch.id;
                          return (
                            <button
                              key={arch.id}
                              type="button"
                              onClick={() => onUpdateCampaign(setOutcastArchetype(campaign, arch.id))}
                              className={`p-2 rounded-lg border text-left transition-colors ${
                                active
                                  ? 'bg-[#2a1f12] border-[#e89b2d] text-white'
                                  : 'bg-[#0f141a] hover:bg-[#1b2230] border-[#252f3b] text-[#cbd5e1]'
                              }`}
                            >
                              <div className="text-[11px] font-semibold truncate">
                                {active ? '✓ ' : ''}
                                {arch.shortLabel}
                              </div>
                              <div className="text-[10px] text-[#94a3b8] line-clamp-1">
                                {arch.statNote}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* House Favours (2D6 Underdog Support · Once per Cycle) */}
                  <div className="pt-2 border-t border-[#232c36] space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[11px] text-[#cbd5e1]">
                        <span className="font-semibold text-white">House Favours (2D6): </span>
                        Petition House patrons once per cycle for stipends, surplus arms, or reinforcements.
                      </div>
                      <button
                        type="button"
                        disabled={(activePlayer.houseFavoursUsedCycle ?? 0) === campaign.cycle}
                        onClick={() => {
                          const res = petitionHouseFavours(campaign);
                          if (res) {
                            setFavourResult(res.result);
                            onUpdateCampaign(res.campaign);
                          }
                        }}
                        className="h-8 px-3 rounded-lg bg-[#1d2733] hover:bg-[#e89b2d] hover:text-[#0e1114] disabled:opacity-40 text-white text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0"
                      >
                        {(activePlayer.houseFavoursUsedCycle ?? 0) === campaign.cycle
                          ? `Petitioned (Cycle ${campaign.cycle})`
                          : 'Petition House Favours (2D6)'}
                      </button>
                    </div>
                    {favourResult && (
                      <div className="px-2.5 py-1.5 rounded-lg bg-[#111923] border border-[#2a394b] text-[11px] text-[#e2e8f0]">
                        <span className="font-semibold text-[#fbbf24]">{favourResult.title}: </span>
                        {favourResult.summary}
                      </div>
                    )}
                  </div>

                  {(() => {
                    const sigCard = UNDERDOG_TACTICS_CARDS[HOUSE_SIGNATURE_CARD[activePlayer.houseId]];
                    if (!sigCard) return null;
                    return (
                      <div className="pt-2 border-t border-[#232c36] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="text-[#cbd5e1]">
                          <span className="font-semibold text-[#e89b2d]">House Tactics Card ({sigCard.name}): </span>
                          {sigCard.summary}
                        </div>
                        {activePlayer.hiredDramatis && DRAMATIS_PERSONAE[activePlayer.hiredDramatis] && (
                          <span className="font-mono-tabular text-[11px] font-semibold text-[#fbbf24]">
                            Mercenary Ready: {DRAMATIS_PERSONAE[activePlayer.hiredDramatis].name}
                          </span>
                        )}
                      </div>
                    );
                  })()}

                  {activePlayer.houseId === 'genestealer' && (
                    <div className="pt-2 border-t border-[#232c36] flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[11px] text-[#e9d5ff]">
                        <span className="font-semibold text-white">Genestealer Mutation: </span>
                        {selectedFighter.thirdArm
                          ? 'Extra Third Arm active (+1 Melee Attack & ignores Unwieldy).'
                          : 'Mutate an Extra Third Arm (+1 A & fire Unwieldy weapons for 1 AP).'}
                      </div>
                      {!selectedFighter.thirdArm && (
                        <button
                          disabled={activePlayer.credits < 20}
                          onClick={() =>
                            onUpdateCampaign(grantGenestealerThirdArm(campaign, selectedFighter.id))
                          }
                          className="min-h-[34px] px-3 rounded-lg bg-[#3b0764] hover:bg-[#581c87] disabled:opacity-40 border border-[#a855f7] text-white text-[11px] font-bold whitespace-nowrap"
                        >
                          Mutate Third Arm (20 Cr)
                        </button>
                      )}
                    </div>
                  )}

                  {activePlayer.houseId === 'vansaar' && (
                    <div className="pt-2 border-t border-[#232c36] flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[11px] text-[#67e8f9]">
                        <span className="font-semibold text-white">Van Saar Cyberteknika: </span>
                        Install Ocular, Cranial, Motive, or Torsonic Cyberteknika & Rad-Phage gear.
                      </div>
                      <button
                        onClick={() => {
                          setActiveTab('market');
                          setMarketSubtab('bionics');
                        }}
                        className="min-h-[32px] px-2.5 rounded-lg bg-[#0f2630] hover:bg-[#164e63] border border-[#06b6d4] text-[#cffafe] text-[11px] font-semibold whitespace-nowrap"
                      >
                        Open Cyberteknika →
                      </button>
                    </div>
                  )}

                  {/* Gang Armory Stash (Equip onto selected fighter or Sell 50%) */}
                  {stashWeapons.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-[#232c36]">
                      <div className="text-[11px] font-semibold text-[#94a3b8] flex items-center gap-1.5">
                        <Archive className="w-3.5 h-3.5 text-[#e89b2d]" />
                        <span>Gang Armory Stash ({stashWeapons.length})</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {stashWeapons.map((wid, idx) => {
                          const w = WEAPON_CATALOG[wid];
                          if (!w) return null;
                          const roleAccess = canRoleEquipWeapon(
                            activePlayer.houseId,
                            selectedFighter.role,
                            w
                          );
                          const stashSrc = getItemMarketSource(activePlayer.houseId, 'weapon', wid);
                          const srcAccess =
                            stashSrc === 'restricted'
                              ? { allowed: false, reason: 'Exclusive to another House' }
                              : fighterCanAccessMarketSource(selectedFighter, stashSrc, 'campaign');
                          const canEquip =
                            roleAccess.allowed &&
                            srcAccess.allowed &&
                            hasWeaponSpace(selectedFighter.weapons, wid) &&
                            !selectedFighter.weapons.includes(wid);
                          const sellVal = Math.max(5, Math.floor(w.cost * 0.5));
                          return (
                            <LongPressRule
                              key={`${wid}_${idx}`}
                              as="div"
                              reminder={getWeaponReminder(w)}
                              className="px-2 py-1 rounded-lg bg-[#0f141a] border border-[#252f3b] flex items-center gap-2 text-[11px]"
                            >
                              <span className="text-white font-medium">{w.name}</span>
                              {stashSrc !== 'house_list' && stashSrc !== 'restricted' && (
                                <span className="text-[9px] font-semibold text-[#7dd3fc]">
                                  [{EQUIPMENT_SOURCE_LABELS[stashSrc].shortTag}]
                                </span>
                              )}
                              <button
                                disabled={!canEquip}
                                onClick={() =>
                                  onUpdateCampaign(
                                    equipWeaponFromStash(campaign, selectedFighter.id, idx)
                                  )
                                }
                                title={
                                  roleAccess.reason ||
                                  srcAccess.reason ||
                                  'Equip onto selected fighter'
                                }
                                className="px-1.5 py-0.5 rounded bg-[#222c38] hover:bg-[#e89b2d] hover:text-[#0e1114] disabled:opacity-35 text-[10px] font-semibold text-white"
                              >
                                Equip
                              </button>
                              <button
                                onClick={() => onUpdateCampaign(sellWeaponFromStash(campaign, idx))}
                                className="px-1.5 py-0.5 rounded bg-[#1a222c] hover:bg-[#2a3440] text-[10px] font-mono-tabular text-[#e89b2d]"
                              >
                                +{sellVal}Cr
                              </button>
                            </LongPressRule>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Critical Injury — Urgent Medical Escort (D66 61–65) */}
                  {selectedFighter.criticalInjury && (() => {
                    const baseEscort = selectedFighter.criticalMedicalCost ?? 70;
                    const escortBreakdown = computeMedicalPriceBreakdown(
                      campaign,
                      activePlayer.id,
                      baseEscort
                    );
                    return (
                      <div className="p-3 rounded-xl bg-[#2a1216] border border-[#dc2626] space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div>
                            <span className="font-semibold text-[#fca5a5]">
                              Critical Injury (D66 61–65):{' '}
                            </span>
                            <span className="text-[#fde68a]">
                              Dies after the next battle unless an officer takes them to the Doc first. The Doc rolls a D6: on a 1 they die, on 2–5 they live with another Lasting Injury, on a 6 they recover fully.
                            </span>
                          </div>
                          <DiscountedPrice breakdown={escortBreakdown} size="sm" showZeroAsFree />
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            onClick={() =>
                              onUpdateCampaign(
                                payMedicalEscortForFighter(
                                  campaign,
                                  selectedFighter.id,
                                  effectiveOfficerId
                                )
                              )
                            }
                            disabled={
                              officerSlots.remaining === 0 ||
                              activePlayer.credits < escortBreakdown.finalCost
                            }
                            className="min-h-[36px] px-3 rounded-lg bg-[#e89b2d] hover:bg-[#f2a93f] disabled:opacity-40 text-[#0e1114] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <HeartPulse className="w-3.5 h-3.5" />
                            <span>
                              {officerSlots.remaining === 0
                                ? 'Needs Ready Officer'
                                : escortBreakdown.finalCost === 0
                                ? 'Free Clinic Stabilize'
                                : `Medical Escort (${escortBreakdown.finalCost} Cr)`}
                            </span>
                          </button>
                          <button
                            onClick={() =>
                              onUpdateCampaign(
                                letCriticalFighterSuccumb(campaign, selectedFighter.id)
                              )
                            }
                            className="min-h-[36px] px-3 rounded-lg bg-[#1c2530] hover:bg-[#7f1d1d] border border-[#5c2228] text-[#fca5a5] hover:text-white text-xs font-semibold whitespace-nowrap"
                          >
                            Let Succumb (Salvage Gear)
                          </button>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Recovery Rogue Doc Action (Dynamic Territory Boon Pricing) */}
                  {selectedFighter.inRecovery && !selectedFighter.criticalInjury && (
                    <div className="p-2.5 rounded-xl bg-[#241416] border border-[#5c2228] flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs min-w-0 flex-1">
                        <span className="font-semibold text-[#fca5a5]">In Recovery: </span>
                        <span className="text-[#cbd5e1]">
                          {hasOwnDoc
                            ? 'Misses the next battle unless your own Doc treats them.'
                            : 'Misses the next battle and takes no Post-Battle Action. Only a Camp Rogue Doc, a clinic or a medical patron can speed this up.'}
                        </span>
                      </div>
                      {hasOwnDoc && (
                        <button
                          onClick={() => onUpdateCampaign(healFighterAtDoc(campaign, selectedFighter.id))}
                          className="min-h-[38px] px-3 rounded-lg bg-[#e89b2d] text-[#0e1114] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                        >
                          <HeartPulse className="w-3.5 h-3.5" />
                          <span>Free Treatment</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Spend XP on characteristics or skills */}
                  <div className="space-y-2 pt-2 border-t border-[#232c36]">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-white flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#e89b2d]" />
                        <span>Spend XP on Advances</span>
                      </span>
                      <span className="font-mono-tabular text-[11px] text-[#8c9baa]">
                        Available: {selectedFighter.xp} XP
                      </span>
                    </div>
                    <p className="text-[11px] text-[#8c9baa] leading-snug">
                      Every repeat of the same characteristic costs 2 XP more.
                    </p>
                    <div className="grid grid-cols-4 gap-1.5">
                      {ADVANCE_ORDER.map((stat) => {
                        const xpCost = getAdvanceXpCost(selectedFighter, stat);
                        const maxed = isAdvanceMaxed(selectedFighter, stat);
                        return (
                          <button
                            key={stat}
                            disabled={maxed || selectedFighter.xp < xpCost}
                            onClick={() =>
                              onUpdateCampaign(spendXpAdvancement(campaign, selectedFighter.id, stat))
                            }
                            className="min-h-[40px] px-1 rounded-lg bg-[#1a222c] hover:bg-[#24303e] disabled:opacity-35 border border-[#2a3440] text-xs font-semibold text-white transition-colors flex flex-col items-center justify-center leading-tight"
                          >
                            <span>{ADVANCE_LABELS[stat]}</span>
                            <span className="text-[10px] font-mono-tabular text-[#e89b2d]">
                              {maxed ? 'Max' : `${xpCost} XP`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11px] text-[#8c9baa] leading-snug">
                      Primary skills cost 9 XP, Secondary skills 12 XP. A random skill from a set costs 3 XP less.
                    </p>
                    <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                      {(['All', ...SKILL_TREE_ORDER] as const).map((tree) => {
                        const count =
                          tree === 'All'
                            ? houseAvailableSkills.length
                            : houseAvailableSkills.filter((s) => s.tree === tree).length;
                        if (tree !== 'All' && count === 0) return null;
                        return (
                          <button
                            key={tree}
                            type="button"
                            onClick={() => setSkillTreeTab(tree)}
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap transition-colors ${
                              skillTreeTab === tree
                                ? 'bg-[#38bdf8] text-[#091521]'
                                : 'bg-[#0f141a] border border-[#252f3b] text-[#94a3b8] hover:text-white'
                            }`}
                          >
                            {tree} ({count})
                          </button>
                        );
                      })}
                    </div>
                    {skillTreeTab !== 'All' && (() => {
                      const randomCost = getSkillXpCost(
                        activePlayer.houseId,
                        selectedFighter.role,
                        skillTreeTab,
                        'random'
                      );
                      const anyLeft = houseAvailableSkills.some(
                        (s) => s.tree === skillTreeTab && !selectedFighter.skills.includes(s.id)
                      );
                      return (
                        <button
                          type="button"
                          disabled={!anyLeft || selectedFighter.xp < randomCost}
                          onClick={() =>
                            onUpdateCampaign(buyRandomSkillWithXp(campaign, selectedFighter.id, skillTreeTab))
                          }
                          className="min-h-[36px] px-3 rounded-lg bg-[#1a222c] hover:bg-[#24303e] disabled:opacity-35 border border-[#2a3440] text-xs font-semibold text-white"
                        >
                          Random {skillTreeTab} skill ({randomCost} XP)
                        </button>
                      );
                    })()}
                    <div className="flex flex-wrap gap-1.5 max-h-[170px] overflow-y-auto pr-0.5">
                      {houseAvailableSkills
                        .filter((sk) => skillTreeTab === 'All' || sk.tree === skillTreeTab)
                        .map((sk) => {
                          const owned = selectedFighter.skills.includes(sk.id);
                          const skillCost = getSkillXpCost(
                            activePlayer.houseId,
                            selectedFighter.role,
                            sk.tree,
                            'chosen'
                          );
                          return (
                            <LongPressRule key={sk.id} reminder={getSkillReminder(sk.id)}>
                              <button
                                disabled={owned || selectedFighter.xp < skillCost}
                                onClick={() =>
                                  onUpdateCampaign(buySkillWithXp(campaign, selectedFighter.id, sk.id))
                                }
                                className={`px-2 py-1 rounded-md text-[11px] font-medium border transition-colors disabled:pointer-events-none ${
                                  owned
                                    ? 'bg-[#132535] border-[#38bdf8] text-[#7dd3fc]'
                                    : sk.tree === 'House'
                                    ? 'bg-[#1b1526] hover:bg-[#2a1f3d] disabled:opacity-35 border-[#6b21a8] text-[#e9d5ff]'
                                    : 'bg-[#0f141a] hover:bg-[#1c2633] disabled:opacity-35 border-[#252f3b] text-[#cbd5e1]'
                                }`}
                              >
                                {owned ? `✓ ${sk.name}` : `+ ${sk.name} (${skillCost})`}
                              </button>
                            </LongPressRule>
                          );
                        })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: HOUSE EQUIPMENT LIST, TRADING POST & BLACK MARKET */}
        {activeTab === 'market' && (
          <div className="space-y-3">
            {/* Compact Combined Market Source + Category + Fighter Selector Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {/* Separate Supply Source Switcher: House List vs Trading Post vs Black Market */}
                {marketSubtab !== 'camp' && marketSubtab !== 'recruit' && (
                  <div className="flex items-center gap-0.5 p-0.5 bg-[#0b0e12] border border-[#252f3b] rounded-lg">
                    {(['house_list', 'trading_post', 'black_market'] as EquipmentSource[]).map((src) => {
                      const active = marketSource === src;
                      const acc = selectedFighter
                        ? fighterCanAccessMarketSource(selectedFighter, src, 'campaign')
                        : { allowed: true };
                      return (
                        <button
                          key={src}
                          onClick={() => setMarketSource(src)}
                          title={acc.allowed ? EQUIPMENT_SOURCE_LABELS[src].desc : acc.reason}
                          className={`min-h-[32px] px-2.5 text-[11px] font-bold rounded-md flex items-center gap-1 transition-colors whitespace-nowrap ${
                            active
                              ? src === 'house_list'
                                ? 'bg-[#22c55e] text-[#0b130e]'
                                : src === 'trading_post'
                                ? 'bg-[#38bdf8] text-[#091521]'
                                : 'bg-[#f43f5e] text-white'
                              : 'text-[#94a3b8] hover:text-white'
                          }`}
                        >
                          {!acc.allowed && <Lock className="w-3 h-3 shrink-0" />}
                          <span>
                            {src === 'house_list'
                              ? `${playerHouse.shortName} List`
                              : EQUIPMENT_SOURCE_LABELS[src].label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="flex items-center gap-1 p-0.5 bg-[#131820] border border-[#252f3b] rounded-lg overflow-x-auto">
                  {(
                    [
                      { id: 'weapons', label: 'Weapons' },
                      { id: 'armor', label: 'Armor' },
                      { id: 'wargear', label: 'Wargear' },
                      { id: 'extras', label: 'Sights & Pets' },
                      { id: 'bionics', label: activePlayer.houseId === 'vansaar' ? 'Cyberteknika' : 'Bionics' },
                      { id: 'camp', label: 'Camp & Mercs' },
                      { id: 'recruit', label: 'Recruit' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setMarketSubtab(t.id)}
                      className={`min-h-[32px] px-2.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                        marketSubtab === t.id
                          ? 'bg-[#e89b2d] text-[#0e1114]'
                          : 'text-[#94a3b8] hover:text-white'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                {tradingDiscount > 0 && marketSubtab !== 'recruit' && marketSubtab !== 'camp' && (
                  <span className="text-[11px] font-semibold text-[#4ade80] whitespace-nowrap">
                    -{Math.round(tradingDiscount * 100)}% Charter
                  </span>
                )}
                {activeAlignment === 'outlaw' &&
                  marketSource === 'black_market' &&
                  marketSubtab !== 'recruit' &&
                  marketSubtab !== 'camp' && (
                    <span className="text-[11px] font-semibold text-[#fca5a5] whitespace-nowrap">
                      -15% Outlaw BM
                    </span>
                  )}

                {(marketSubtab === 'weapons' ||
                  marketSubtab === 'armor' ||
                  marketSubtab === 'wargear' ||
                  marketSubtab === 'extras' ||
                  marketSubtab === 'bionics') && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-[#8c9baa] whitespace-nowrap">Equip:</span>
                    <select
                      value={selectedFighter?.id || ''}
                      onChange={(e) => setSelectedFighterId(e.target.value)}
                      className="h-8 px-2.5 rounded-lg bg-[#131820] border border-[#2a3440] text-white text-xs focus:outline-none focus:border-[#e89b2d]"
                    >
                      {activePlayer.roster.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name} ({playerHouse.roleTitles[f.role]})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            {/* Supply Source Status Strip (House List = No Trade Roll; Trading Post / Black Market = Trade Roll + Role Access) */}
            {(marketSubtab === 'weapons' ||
              marketSubtab === 'armor' ||
              marketSubtab === 'wargear' ||
              marketSubtab === 'extras' ||
              marketSubtab === 'bionics') && (
              <div className="px-3 py-2 rounded-xl bg-[#131820] border border-[#252f3b] flex flex-wrap items-center justify-between gap-2 text-xs">
                {marketSource === 'house_list' ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                    <span className="text-[#cbd5e1]">
                      <span className="font-semibold text-[#86efac]">
                        {playerHouse.shortName} House Equipment List:
                      </span>{' '}
                      Always stocked · No Rare Trade Roll required · Usable by all permitted roles.
                    </span>
                    {marketSubtab === 'weapons' && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          type="text"
                          value={weaponSearch}
                          onChange={(e) => setWeaponSearch(e.target.value)}
                          placeholder="Search weapons..."
                          className="h-7 w-32 sm:w-40 px-2 rounded-md bg-[#0e1114] border border-[#2a3440] text-[11px] text-white placeholder:text-[#64748b] focus:outline-none focus:border-[#e89b2d]"
                        />
                        <div className="flex items-center gap-1 overflow-x-auto">
                          {(['All', 'Ranged', 'Heavy', 'Pistol', 'Melee', 'Grenade'] as const).map((cat) => (
                            <button
                              key={cat}
                              onClick={() => setWeaponFilter(cat)}
                              className={`min-h-[28px] px-2 rounded-md text-[11px] font-medium whitespace-nowrap border transition-colors ${
                                weaponFilter === cat
                                  ? 'bg-[#222c38] border-[#e89b2d] text-white'
                                  : 'bg-[#0e1114] border-[#252f3b] text-[#94a3b8] hover:text-white'
                              }`}
                            >
                              {cat}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2 min-w-0">
                      <Dices className="w-4 h-4 text-[#e89b2d] shrink-0" />
                      <span className="text-[#cbd5e1]">
                        <span className="font-semibold text-white">
                          {marketSource === 'black_market' ? 'Black Market' : 'Trading Post'} · Trade Score: {rareTradeScore}
                        </span>
                        {activeAlignment === 'outlaw' ? ' (+2 Outlaw)' : ''}
                        {' · '}
                        {rareTradeScore >= 10 ? (
                          <span className="text-[#4ade80]">Rare Stock Unlocked (≥ 10)</span>
                        ) : marketSource === 'black_market' && activeAlignment === 'outlaw' ? (
                          <span className="text-[#fbbf24]">Outlaws get Common contraband; need 10+ for Rare</span>
                        ) : (
                          <span className="text-[#fbbf24]">Need Trade 10+ for Rare items</span>
                        )}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {marketSubtab === 'weapons' && (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={weaponSearch}
                            onChange={(e) => setWeaponSearch(e.target.value)}
                            placeholder="Search..."
                            className="h-7 w-28 sm:w-36 px-2 rounded-md bg-[#0e1114] border border-[#2a3440] text-[11px] text-white placeholder:text-[#64748b] focus:outline-none focus:border-[#e89b2d]"
                          />
                          <div className="hidden sm:flex items-center gap-1">
                            {(['All', 'Ranged', 'Heavy', 'Pistol', 'Melee', 'Grenade'] as const).map((cat) => (
                              <button
                                key={cat}
                                onClick={() => setWeaponFilter(cat)}
                                className={`min-h-[28px] px-2 rounded-md text-[11px] font-medium whitespace-nowrap border transition-colors ${
                                  weaponFilter === cat
                                    ? 'bg-[#222c38] border-[#e89b2d] text-white'
                                    : 'bg-[#0e1114] border-[#252f3b] text-[#94a3b8] hover:text-white'
                                }`}
                              >
                                {cat}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      <button
                        disabled={!rareTrader}
                        onClick={() =>
                          onUpdateCampaign(rollRareTradeAction(campaign, effectiveOfficerId))
                        }
                        className="min-h-[32px] px-3 rounded-lg bg-[#1c2530] hover:bg-[#e89b2d] hover:text-[#0e1114] disabled:opacity-40 border border-[#2a3440] text-white text-[11px] font-semibold whitespace-nowrap transition-colors"
                      >
                        {rareTrader
                          ? `Scout Market (2D6${rareTradeBonus > 0 ? ` + ${rareTradeBonus}` : ''}, needs 10+)`
                          : 'No Ready Officer (Trade)'}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Fighter Market Access Restriction Banner (e.g., Ganger/Juve browsing Trading Post or Black Market) */}
            {marketSubtab !== 'camp' &&
              marketSubtab !== 'recruit' &&
              !marketSourceAccess.allowed && (
                <div className="px-3 py-2 rounded-xl bg-[#221a10] border border-[#78350f] text-xs text-[#fde68a] flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#f59e0b] shrink-0" />
                  <span>
                    <span className="font-semibold text-white">{selectedFighter?.name}:</span>{' '}
                    {marketSourceAccess.reason}
                  </span>
                </div>
              )}

            {/* SPYRER HUNTING RIG GEAR SETS (Campaign Refit Panel on House List Weapons / Armor) */}
            {activePlayer.houseId === 'spyrers' &&
              marketSource === 'house_list' &&
              (marketSubtab === 'weapons' || marketSubtab === 'armor') &&
              selectedFighter && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-display font-bold text-white">
                      Spyrer Hunting Rig Gear Sets — Choose Armor + Bundled Gear + Weapon Option
                    </span>
                    <span className="text-[11px] text-[#94a3b8]">
                      Refitting {selectedFighter.name} swaps rig armor, bundled wargear & chosen arm module
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {SPYRER_RIG_LIST.map((rig) => {
                      const activeRigId = inferFighterSpyrerRig(selectedFighter);
                      const isWorn =
                        selectedFighter.armorId === rig.armorId ||
                        (selectedFighter.armorId === 'hunting_rig' && activeRigId === rig.id);
                      return (
                        <div
                          key={rig.id}
                          className={`p-3 rounded-xl border flex flex-col justify-between gap-2 ${
                            isWorn
                              ? 'bg-[#1a222e] border-[#e89b2d]'
                              : 'bg-[#131820] border-[#252f3b]'
                          }`}
                        >
                          <LongPressRule
                            as="div"
                            reminder={getSpyrerRigReminder(rig.id)}
                            className="space-y-1.5 cursor-help"
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="font-display font-bold text-xs text-white flex items-center gap-1.5 truncate">
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: rig.accentColor }}
                                />
                                <span className="truncate">{rig.name}</span>
                              </span>
                              <span className="font-mono-tabular text-[10px] text-[#e89b2d] shrink-0">
                                {rig.saveLabel}
                              </span>
                            </div>
                            <div className="text-[10px] text-[#8c9baa]">{rig.roleTag}</div>
                            <div className="text-[10px] text-[#cbd5e1] bg-[#0e1114] px-2 py-1 rounded border border-[#1f2833]">
                              <span className="text-[#4ade80] font-semibold">Comes Together: </span>
                              {rig.bundledWeapons.map((wid) => WEAPON_CATALOG[wid]?.name).filter(Boolean).join(' + ')}
                              {rig.bundledWeapons.length > 0 && rig.bundledWargear.length > 0 ? ' + ' : ''}
                              {rig.bundledWargear
                                .map((gid) =>
                                  gid === 'assault_shield'
                                    ? 'Mirror Shield'
                                    : gid === 'photo_goggles'
                                    ? 'Chameleoline Optics'
                                    : WARGEAR_CATALOG[gid]?.name
                                )
                                .filter(Boolean)
                                .join(' + ')}
                            </div>
                          </LongPressRule>

                          <div className="space-y-1">
                            <div className="text-[9px] font-semibold uppercase tracking-wide text-[#94a3b8]">
                              {rig.choicePrompt}
                            </div>
                            <div className="grid grid-cols-1 gap-1">
                              {rig.choices.map((ch) => {
                                const alreadyActive =
                                  isWorn && selectedFighter.weapons.includes(ch.weaponId);
                                const swapCost = isWorn
                                  ? alreadyActive
                                    ? 0
                                    : Math.max(
                                        15,
                                        Math.round((WEAPON_CATALOG[ch.weaponId]?.cost ?? 50) * 0.5)
                                      )
                                  : Math.max(
                                      25,
                                      Math.round((ARMOR_CATALOG[rig.armorId]?.cost ?? 65) * 0.5)
                                    );
                                const canAfford = activePlayer.credits >= swapCost;
                                return (
                                  <LongPressRule
                                    key={ch.id}
                                    as="div"
                                    reminder={getWeaponReminder(ch.weaponId)}
                                  >
                                    <button
                                      disabled={alreadyActive || !canAfford}
                                      onClick={() =>
                                        onUpdateCampaign(
                                          equipSpyrerRigSetInCampaign(
                                            campaign,
                                            selectedFighter.id,
                                            rig.id,
                                            ch.weaponId
                                          )
                                        )
                                      }
                                      className={`w-full px-2 py-1.5 rounded-lg border text-left transition-colors disabled:opacity-45 disabled:pointer-events-none ${
                                        alreadyActive
                                          ? 'bg-[#2a2112] border-[#e89b2d] text-white'
                                          : 'bg-[#1a222c] hover:border-[#e89b2d] border-[#2a3440] text-white'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between gap-1 text-[11px] font-semibold">
                                        <span className="truncate">
                                          {alreadyActive ? '✓ ' : ''}
                                          {ch.label}
                                        </span>
                                        <span className="font-mono-tabular text-[10px] text-[#e89b2d] shrink-0">
                                          {alreadyActive ? 'Active' : `${swapCost} Cr`}
                                        </span>
                                      </div>
                                      <div className="text-[9px] text-[#94a3b8] truncate">
                                        {ch.note}
                                      </div>
                                    </button>
                                  </LongPressRule>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

            {marketSubtab === 'weapons' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {filteredWeapons.length === 0 ? (
                  <div className="col-span-full p-6 rounded-xl bg-[#131820] border border-[#252f3b] text-xs text-[#8c9baa] text-center">
                    No {weaponFilter === 'All' ? '' : `${weaponFilter} `}weapons stocked in{' '}
                    {marketSource === 'house_list'
                      ? `${playerHouse.shortName} List`
                      : EQUIPMENT_SOURCE_LABELS[marketSource].label}
                    .
                  </div>
                ) : (
                  filteredWeapons.map((w) => {
                    const alreadyOwned = selectedFighter?.weapons.includes(w.id);
                    const priceBreakdown = computeItemPriceBreakdown(
                      campaign,
                      activePlayer.id,
                      w.cost,
                      {
                        source: marketSource,
                        category: 'weapon',
                        itemId: w.id,
                        weaponTraits: w.traits,
                      }
                    );
                    const effCost = priceBreakdown.finalCost;
                    const canAfford = activePlayer.credits >= effCost;
                    const reqTrade = getRequiredTradeScore(
                      activePlayer.houseId,
                      'weapon',
                      w.id,
                      activeAlignment
                    );
                    const rareLocked = rareTradeScore < reqTrade;
                    const roleAccess = selectedFighter
                      ? canRoleEquipWeapon(activePlayer.houseId, selectedFighter.role, w)
                      : { allowed: true };
                    const wepRig =
                      activePlayer.houseId === 'spyrers' ? getSpyrerRigForWeapon(w.id) : null;
                    const locked = !marketSourceAccess.allowed || !roleAccess.allowed || rareLocked;
                    return (
                      <LongPressRule
                        key={w.id}
                        as="div"
                        reminder={getWeaponReminder(w)}
                        className={`p-3 rounded-xl bg-[#131820] border flex flex-col justify-between gap-2 ${
                          locked ? 'border-[#3a2226] opacity-80' : 'border-[#252f3b]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="font-display font-bold text-xs text-white flex items-center gap-1 truncate">
                              {locked && <Lock className="w-3 h-3 text-[#f87171] shrink-0" />}
                              <span className="truncate">{w.name}</span>
                            </span>
                            <DiscountedPrice breakdown={priceBreakdown} size="xs" />
                          </div>
                          <div className="text-[10px] font-mono-tabular text-[#94a3b8] mt-0.5 flex items-center justify-between gap-1">
                            <span>
                              Rng {w.longRange * 2}" · {formatWeaponStrength(w)} · AP{w.ap} · D{w.damage} · Am{w.ammo}+
                            </span>
                            {wepRig && (
                              <span
                                className="text-[9px] font-sans font-semibold px-1 rounded shrink-0"
                                style={{
                                  color: wepRig.accentColor,
                                  backgroundColor: `${wepRig.accentColor}20`,
                                }}
                              >
                                {wepRig.id.toUpperCase()}
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-[#7dd3fc] truncate mt-0.5">
                            {marketSource === 'house_list' ? 'House List' : w.rarity} ·{' '}
                            {w.traits.join(' · ') || w.category}
                          </div>
                          {!roleAccess.allowed && roleAccess.reason && (
                            <div className="text-[10px] text-[#fca5a5] mt-0.5 leading-tight">
                              {roleAccess.reason}
                            </div>
                          )}
                        </div>
                        <button
                          disabled={!selectedFighter || alreadyOwned || !canAfford || locked}
                          onClick={() =>
                            selectedFighter &&
                            onUpdateCampaign(buyWeaponForFighter(campaign, selectedFighter.id, w.id))
                          }
                          className="w-full min-h-[34px] rounded-lg bg-[#1d2733] hover:bg-[#e89b2d] hover:text-[#0e1114] disabled:opacity-40 text-white text-[11px] font-semibold transition-colors"
                        >
                          {alreadyOwned
                            ? 'Equipped'
                            : !marketSourceAccess.allowed
                            ? 'House List Only'
                            : rareLocked
                            ? `Need Trade ${reqTrade}+`
                            : !roleAccess.allowed
                            ? `Restricted (${selectedFighter?.role})`
                            : canAfford
                            ? `Buy for ${selectedFighter?.name.split(' ')[0]}`
                            : 'Need Credits'}
                        </button>
                      </LongPressRule>
                    );
                  })
                )}
              </div>
            )}

            {marketSubtab === 'armor' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {availableArmor.length === 0 ? (
                  <div className="col-span-full p-6 rounded-xl bg-[#131820] border border-[#252f3b] text-xs text-[#8c9baa] text-center">
                    No armor stocked in{' '}
                    {marketSource === 'house_list'
                      ? `${playerHouse.shortName} List`
                      : EQUIPMENT_SOURCE_LABELS[marketSource].label}
                    .
                  </div>
                ) : (
                  availableArmor.map((a) => {
                    const equipped = selectedFighter?.armorId === a.id;
                    const priceBreakdown = computeItemPriceBreakdown(
                      campaign,
                      activePlayer.id,
                      a.cost,
                      {
                        source: marketSource,
                        category: 'armor',
                        itemId: a.id,
                      }
                    );
                    const effCost = priceBreakdown.finalCost;
                    const canAfford = activePlayer.credits >= effCost;
                    const reqTrade = getRequiredTradeScore(
                      activePlayer.houseId,
                      'armor',
                      a.id,
                      activeAlignment
                    );
                    const rareLocked = rareTradeScore < reqTrade;
                    const locked = !marketSourceAccess.allowed || rareLocked;
                    return (
                      <LongPressRule
                        key={a.id}
                        as="div"
                        reminder={getArmorReminder(a.id)}
                        className={`p-3 rounded-xl bg-[#131820] border flex flex-col justify-between gap-2 ${
                          locked ? 'border-[#3a2226] opacity-80' : 'border-[#252f3b]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-display font-bold text-xs text-white flex items-center gap-1 truncate">
                              {locked && <Lock className="w-3 h-3 text-[#f87171] shrink-0" />}
                              <span className="truncate">{a.name}</span>
                            </span>
                            <DiscountedPrice breakdown={priceBreakdown} size="xs" />
                          </div>
                          <p className="text-[11px] text-[#94a3b8] mt-1 leading-snug">{a.description}</p>
                        </div>
                        <button
                          disabled={!selectedFighter || equipped || !canAfford || locked}
                          onClick={() =>
                            selectedFighter &&
                            onUpdateCampaign(buyArmorForFighter(campaign, selectedFighter.id, a.id))
                          }
                          className="w-full min-h-[36px] rounded-lg bg-[#1d2733] hover:bg-[#e89b2d] hover:text-[#0e1114] disabled:opacity-40 text-white text-[11px] font-semibold transition-colors"
                        >
                          {equipped
                            ? 'Equipped'
                            : !marketSourceAccess.allowed
                            ? 'House List Only'
                            : rareLocked
                            ? `Need Trade ${reqTrade}+`
                            : canAfford
                            ? 'Purchase & Equip'
                            : 'Need Credits'}
                        </button>
                      </LongPressRule>
                    );
                  })
                )}
              </div>
            )}

            {marketSubtab === 'wargear' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {filteredWargear.length === 0 ? (
                  <div className="col-span-full p-6 rounded-xl bg-[#131820] border border-[#252f3b] text-xs text-[#8c9baa] text-center">
                    No wargear stocked in{' '}
                    {marketSource === 'house_list'
                      ? `${playerHouse.shortName} List`
                      : EQUIPMENT_SOURCE_LABELS[marketSource].label}
                    .
                  </div>
                ) : (
                  filteredWargear.map((g) => {
                    const owned = Boolean(selectedFighter?.wargear?.includes(g.id));
                    const priceBreakdown = computeItemPriceBreakdown(
                      campaign,
                      activePlayer.id,
                      g.cost,
                      {
                        source: marketSource,
                        category: 'wargear',
                        itemId: g.id,
                      }
                    );
                    const effCost = priceBreakdown.finalCost;
                    const canAfford = activePlayer.credits >= effCost;
                    const reqTrade = getRequiredTradeScore(
                      activePlayer.houseId,
                      'wargear',
                      g.id,
                      activeAlignment
                    );
                    const rareLocked = rareTradeScore < reqTrade;
                    const locked = !marketSourceAccess.allowed || rareLocked;
                    return (
                      <LongPressRule
                        key={g.id}
                        as="div"
                        reminder={getWargearReminder(g.id)}
                        className={`p-3 rounded-xl bg-[#131820] border flex flex-col justify-between gap-2 ${
                          locked ? 'border-[#3a2226] opacity-80' : 'border-[#252f3b]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="font-display font-bold text-xs text-white flex items-center gap-1 truncate">
                              {locked && <Lock className="w-3 h-3 text-[#f87171] shrink-0" />}
                              <span className="truncate">{g.name}</span>
                            </span>
                            <DiscountedPrice breakdown={priceBreakdown} size="xs" />
                          </div>
                          <div className="text-[10px] text-[#7dd3fc] mt-0.5">
                            {marketSource === 'house_list' ? 'House List' : g.rarity} Wargear
                          </div>
                          <p className="text-[11px] text-[#94a3b8] mt-1 leading-snug">{g.description}</p>
                        </div>
                        <button
                          disabled={!selectedFighter || owned || !canAfford || locked}
                          onClick={() =>
                            selectedFighter &&
                            onUpdateCampaign(buyWargearForFighter(campaign, selectedFighter.id, g.id))
                          }
                          className="w-full min-h-[36px] rounded-lg bg-[#1d2733] hover:bg-[#e89b2d] hover:text-[#0e1114] disabled:opacity-40 text-white text-[11px] font-semibold transition-colors"
                        >
                          {owned
                            ? 'Equipped'
                            : !marketSourceAccess.allowed
                            ? 'House List Only'
                            : rareLocked
                            ? `Need Trade ${reqTrade}+`
                            : canAfford
                            ? `Buy for ${selectedFighter?.name.split(' ')[0]}`
                            : 'Need Credits'}
                        </button>
                      </LongPressRule>
                    );
                  })
                )}
              </div>
            )}

            {marketSubtab === 'extras' && (
              <div className="space-y-3">
                <div>
                  <div className="text-xs font-semibold text-[#fb923c] mb-1.5">
                    Weapon Sights & Special Ammunition (Max 2 per fighter)
                  </div>
                  {filteredAttachments.length === 0 ? (
                    <div className="p-4 rounded-xl bg-[#131820] border border-[#252f3b] text-xs text-[#8c9baa] text-center">
                      No sights or special ammo in{' '}
                      {marketSource === 'house_list'
                        ? `${playerHouse.shortName} List`
                        : EQUIPMENT_SOURCE_LABELS[marketSource].label}
                      .
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                      {filteredAttachments.map((att) => {
                        const owned = Boolean(selectedFighter?.attachments?.includes(att.id));
                        const maxed = (selectedFighter?.attachments?.length || 0) >= 2;
                        const priceBreakdown = computeItemPriceBreakdown(
                          campaign,
                          activePlayer.id,
                          att.cost,
                          {
                            source: marketSource,
                            category: 'attachment',
                            itemId: att.id,
                          }
                        );
                        const effCost = priceBreakdown.finalCost;
                        const canAfford = activePlayer.credits >= effCost;
                        const reqTrade = getRequiredTradeScore(
                          activePlayer.houseId,
                          'attachment',
                          att.id,
                          activeAlignment
                        );
                        const rareLocked = rareTradeScore < reqTrade;
                        const locked = !marketSourceAccess.allowed || rareLocked;
                        return (
                          <LongPressRule
                            key={att.id}
                            as="div"
                            reminder={getAttachmentReminder(att.id)}
                            className={`p-2.5 rounded-xl bg-[#131820] border flex flex-col justify-between gap-2 ${
                              locked ? 'border-[#3a2226] opacity-80' : 'border-[#252f3b]'
                            }`}
                          >
                            <div>
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-display font-bold text-xs text-white truncate flex items-center gap-1">
                                  {locked && <Lock className="w-3 h-3 text-[#f87171] shrink-0" />}
                                  <span className="truncate">{att.name}</span>
                                </span>
                                <DiscountedPrice breakdown={priceBreakdown} size="xs" />
                              </div>
                              <div className="text-[10px] text-[#7dd3fc]">
                                {att.shortTag} · {marketSource === 'house_list' ? 'House List' : att.rarity}
                              </div>
                              <p className="text-[10px] text-[#94a3b8] mt-1 leading-snug">{att.summary}</p>
                            </div>
                            <button
                              disabled={!selectedFighter || owned || maxed || !canAfford || locked}
                              onClick={() =>
                                selectedFighter &&
                                onUpdateCampaign(buyAttachmentForFighter(campaign, selectedFighter.id, att.id))
                              }
                              className="w-full min-h-[34px] rounded-lg bg-[#1d2733] hover:bg-[#e89b2d] hover:text-[#0e1114] disabled:opacity-40 text-white text-[11px] font-semibold transition-colors"
                            >
                              {owned
                                ? 'Fitted'
                                : maxed
                                ? 'Max 2 Fitted'
                                : !marketSourceAccess.allowed
                                ? 'House List Only'
                                : rareLocked
                                ? `Trade ${reqTrade}+`
                                : canAfford
                                ? 'Fit Gear'
                                : 'Need Cr'}
                            </button>
                          </LongPressRule>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div>
                  <div className="text-xs font-semibold text-[#4ade80] mb-1.5">
                    Exotic Beasts (3D Companion Miniatures · 1 per Fighter)
                  </div>
                  {filteredBeasts.length === 0 ? (
                    <div className="p-4 rounded-xl bg-[#131820] border border-[#252f3b] text-xs text-[#8c9baa] text-center">
                      No exotic beasts stocked in{' '}
                      {marketSource === 'house_list'
                        ? `${playerHouse.shortName} List`
                        : EQUIPMENT_SOURCE_LABELS[marketSource].label}{' '}
                      (check House List for your faction’s companion beast).
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {filteredBeasts.map((beast) => {
                        const owned = selectedFighter?.exoticBeast === beast.id;
                        const priceBreakdown = computeItemPriceBreakdown(
                          campaign,
                          activePlayer.id,
                          beast.cost,
                          {
                            source: marketSource,
                            category: 'beast',
                            itemId: beast.id,
                          }
                        );
                        const effCost = priceBreakdown.finalCost;
                        const canAfford = activePlayer.credits >= effCost;
                        const locked = !marketSourceAccess.allowed;
                        return (
                          <LongPressRule
                            key={beast.id}
                            as="div"
                            reminder={getBeastReminder(beast.id)}
                            className={`p-3 rounded-xl bg-[#131820] border flex flex-col justify-between gap-2 ${
                              locked ? 'border-[#3a2226] opacity-80' : 'border-[#252f3b]'
                            }`}
                          >
                            <div>
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="font-display font-bold text-xs text-white truncate">
                                  {beast.name}
                                </span>
                                <DiscountedPrice breakdown={priceBreakdown} size="xs" />
                              </div>
                              <div className="text-[10px] text-[#4ade80] mt-0.5">
                                {beast.houses.length > 0
                                  ? `${beast.houses.map((hid) => HOUSES[hid].shortName).join(' / ')} Companion`
                                  : 'Universal Companion'}
                              </div>
                              <p className="text-[11px] text-[#94a3b8] mt-1 leading-snug">{beast.summary}</p>
                            </div>
                            <button
                              disabled={!selectedFighter || owned || !canAfford || locked}
                              onClick={() =>
                                selectedFighter &&
                                onUpdateCampaign(buyExoticBeastForFighter(campaign, selectedFighter.id, beast.id))
                              }
                              className="w-full min-h-[36px] rounded-lg bg-[#1d2733] hover:bg-[#e89b2d] hover:text-[#0e1114] disabled:opacity-40 text-white text-[11px] font-semibold transition-colors"
                            >
                              {owned
                                ? 'Bonded'
                                : locked
                                ? 'House List Only'
                                : canAfford
                                ? `Bond to ${selectedFighter?.name.split(' ')[0]}`
                                : 'Need Credits'}
                            </button>
                          </LongPressRule>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {marketSubtab === 'bionics' && (
              <div className="space-y-2">
                <div className="text-xs text-[#94a3b8]">
                  Installing a Bionic or Cyberteknika implant grants permanent combat upgrades and{' '}
                  <span className="text-[#67e8f9] font-semibold">automatically cures a Lasting Injury</span>
                  {selectedFighter && selectedFighter.injuries.length > 0
                    ? ` (${selectedFighter.name} currently has: ${selectedFighter.injuries.map((i) => i.name).join(', ')})`
                    : ''}.
                </div>
                {filteredBionics.length === 0 ? (
                  <div className="p-5 rounded-xl bg-[#131820] border border-[#252f3b] text-xs text-[#8c9baa] text-center">
                    {marketSource === 'house_list'
                      ? 'Universal Bionics are stocked in the Trading Post (Van Saar Cyberteknika is on Van Saar’s House List).'
                      : `No bionics stocked in ${EQUIPMENT_SOURCE_LABELS[marketSource].label}.`}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {filteredBionics.map((b) => {
                      const owned = Boolean(selectedFighter?.bionics?.includes(b.id));
                      const priceBreakdown = computeItemPriceBreakdown(
                        campaign,
                        activePlayer.id,
                        b.cost,
                        {
                          source: marketSource,
                          category: 'bionic',
                          itemId: b.id,
                        }
                      );
                      const effCost = priceBreakdown.finalCost;
                      const canAfford = activePlayer.credits >= effCost;
                      const reqTrade = getRequiredTradeScore(
                        activePlayer.houseId,
                        'bionic',
                        b.id,
                        activeAlignment
                      );
                      const rareLocked = rareTradeScore < reqTrade;
                      const locked = !marketSourceAccess.allowed || rareLocked;
                      return (
                        <LongPressRule
                          key={b.id}
                          as="div"
                          reminder={getBionicReminder(b.id)}
                          className={`p-3 rounded-xl bg-[#131820] border flex flex-col justify-between gap-2 ${
                            locked ? 'border-[#3a2226] opacity-80' : 'border-[#252f3b]'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="font-display font-bold text-xs text-white truncate flex items-center gap-1">
                                {locked && <Lock className="w-3 h-3 text-[#f87171] shrink-0" />}
                                <span className="truncate">{b.name}</span>
                              </span>
                              <DiscountedPrice breakdown={priceBreakdown} size="xs" />
                            </div>
                            <div className="text-[10px] text-[#22d3ee] mt-0.5">
                              {b.houseExclusive ? 'Van Saar Cyberteknika' : 'Trading Post Bionic'} · {b.shortTag}
                            </div>
                            <p className="text-[11px] text-[#94a3b8] mt-1 leading-snug">{b.summary}</p>
                          </div>
                          <button
                            disabled={!selectedFighter || owned || !canAfford || locked}
                            onClick={() =>
                              selectedFighter &&
                              onUpdateCampaign(installBionicForFighter(campaign, selectedFighter.id, b.id))
                            }
                            className="w-full min-h-[36px] rounded-lg bg-[#1d2733] hover:bg-[#e89b2d] hover:text-[#0e1114] disabled:opacity-40 text-white text-[11px] font-semibold transition-colors"
                          >
                            {owned
                              ? 'Installed'
                              : !marketSourceAccess.allowed
                              ? 'House List Only'
                              : rareLocked
                              ? `Need Trade ${reqTrade}+`
                              : canAfford
                              ? `Install on ${selectedFighter?.name.split(' ')[0]}`
                              : 'Need Credits'}
                          </button>
                        </LongPressRule>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {marketSubtab === 'camp' && (
              <div className="space-y-5">
                {/* 1. Camp Hangers-On & Generic Hired Guns */}
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-[#94a3b8]">
                    Camp Hangers-On & Hired Guns
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {HANGERS_ON_LIST.map((h) => {
                      const alreadyHired = h.kind === 'Hanger-On' && campHangersOn.includes(h.id);
                      const rosterFull = h.kind === 'Hired Gun' && activePlayer.roster.length >= 10;
                      const canAfford = activePlayer.credits >= h.cost;
                      return (
                        <LongPressRule
                          key={h.id}
                          as="div"
                          reminder={getHangerOnReminder(h.id)}
                          className="p-3 rounded-xl bg-[#131820] border border-[#252f3b] flex flex-col justify-between gap-2.5"
                        >
                          <div>
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="font-display font-bold text-sm text-white">{h.name}</span>
                              <span className="font-mono-tabular text-xs font-bold text-[#e89b2d]">
                                {h.cost} Cr
                              </span>
                            </div>
                            <div className="text-[10px] font-semibold text-[#4ade80] mt-0.5">
                              {h.kind}
                            </div>
                            <p className="text-[11px] text-[#94a3b8] mt-1 leading-snug">{h.summary}</p>
                          </div>
                          <button
                            disabled={alreadyHired || rosterFull || !canAfford}
                            onClick={() => onUpdateCampaign(hireHangerOnOrMerc(campaign, h.id))}
                            className="w-full min-h-[38px] rounded-lg bg-[#1d2733] hover:bg-[#e89b2d] hover:text-[#0e1114] disabled:opacity-40 text-white text-xs font-semibold transition-colors"
                          >
                            {alreadyHired
                              ? 'In Gang Camp'
                              : rosterFull
                              ? 'Roster Full (10/10)'
                              : canAfford
                              ? `Hire ${h.name}`
                              : 'Need Credits'}
                          </button>
                        </LongPressRule>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Political Alliances (Merchant Guilds, Criminal Orgs & Noble Houses) */}
                <div className="space-y-2.5 pt-3 border-t border-[#232c36]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-semibold text-white">
                        Political Alliances — {ALLIANCE_CATEGORY_META[allianceCategoryTab].label}
                      </h3>
                      <p className="text-[11px] text-[#8c9baa]">
                        {ALLIANCE_CATEGORY_META[allianceCategoryTab].subtitle} Tested via 2D6 after every skirmish.
                      </p>
                    </div>
                    {activePlayer.guildAlliance && (
                      <button
                        onClick={() => onUpdateCampaign(dissolveGuildAlliance(campaign))}
                        className="h-8 px-2.5 rounded-lg bg-[#241618] hover:bg-[#3a1f22] border border-[#7f1d1d] text-[11px] font-semibold text-[#fca5a5]"
                      >
                        Dissolve {GUILD_ALLIANCES[activePlayer.guildAlliance.guildId].shortName} Pact
                      </button>
                    )}
                  </div>

                  <div className="inline-flex rounded-lg bg-[#0e1114] border border-[#252f3b] p-0.5 gap-0.5">
                    {(['merchant_guild', 'criminal_org', 'noble_house'] as AllianceCategory[]).map(
                      (cat) => {
                        const active = allianceCategoryTab === cat;
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setAllianceCategoryTab(cat)}
                            className={`h-8 px-3 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-[#e89b2d] text-[#0e1114]'
                                : 'text-[#94a3b8] hover:text-white'
                            }`}
                          >
                            {ALLIANCE_CATEGORY_META[cat].shortLabel}
                          </button>
                        );
                      }
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {getAlliancesByCategory(allianceCategoryTab).map((g) => {
                      const isAllied =
                        activePlayer.guildAlliance?.guildId === g.id &&
                        !activePlayer.guildAlliance.brokePact;
                      const alignWarn =
                        g.preferredAlignment !== 'any' && g.preferredAlignment !== activeAlignment;
                      return (
                        <div
                          key={g.id}
                          className={`p-3 rounded-xl border flex flex-col justify-between gap-2.5 ${
                            isAllied
                              ? 'bg-[#15212c] border-[#38bdf8]'
                              : 'bg-[#131820] border-[#252f3b]'
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="font-display font-bold text-sm text-white">
                                {g.shortName}
                              </span>
                              <span
                                className="text-[10px] font-mono-tabular font-semibold uppercase"
                                style={{ color: g.accentColor }}
                              >
                                {isAllied
                                  ? `${activePlayer.guildAlliance?.standing} · ${activePlayer.guildAlliance?.cyclesHeld}c`
                                  : g.preferredAlignment === 'any'
                                  ? 'Any Align'
                                  : g.preferredAlignment === 'outlaw'
                                  ? 'Outlaw Pref'
                                  : 'Law Pref'}
                              </span>
                            </div>
                            <div className="text-[10px] text-[#8c9baa]">{g.name}</div>
                            <p className="text-[11px] text-[#cbd5e1] leading-snug">
                              <span className="font-semibold text-white">Campaign: </span>
                              {g.campaignPerkDesc}
                            </p>
                            <p className="text-[11px] text-[#94a3b8] leading-snug">
                              <span className="font-semibold text-[#e89b2d]">Battle: </span>
                              {g.battleBoonDesc}
                            </p>
                            {alignWarn && (
                              <div className="text-[10px] text-[#fca5a5]">
                                Alignment clash (-2 on Testing the Alliance roll)
                              </div>
                            )}
                          </div>
                          <button
                            disabled={isAllied}
                            onClick={() => onUpdateCampaign(forgeGuildAlliance(campaign, g.id))}
                            className="w-full min-h-[36px] rounded-lg bg-[#1d2733] hover:bg-[#38bdf8] hover:text-[#0b1320] disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                          >
                            {isAllied ? 'Active Ally' : `Ally with ${g.shortName}`}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Dramatis Personae Legendary Mercenaries */}
                <div className="space-y-2 pt-3 border-t border-[#232c36]">
                  <div>
                    <h3 className="text-xs font-semibold text-white">
                      Dramatis Personae — Iconic Underhive Legends
                    </h3>
                    <p className="text-[11px] text-[#8c9baa]">
                      Contract a famous bounty hunter for your next skirmish with bespoke 3D sculpt & signature weapons.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {DRAMATIS_LIST.map((dp) => {
                      const isHired = activePlayer.hiredDramatis === dp.id;
                      const alignLocked = dp.alignment !== 'any' && dp.alignment !== activeAlignment;
                      const canAfford = activePlayer.credits >= dp.contractCost;
                      return (
                        <div
                          key={dp.id}
                          className={`p-3 rounded-xl border flex flex-col justify-between gap-2.5 ${
                            isHired
                              ? 'bg-[#1d1911] border-[#e89b2d]'
                              : alignLocked
                              ? 'bg-[#131820] border-[#3a2226] opacity-75'
                              : 'bg-[#131820] border-[#252f3b]'
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="font-display font-bold text-sm text-white">
                                {dp.name}
                              </span>
                              <span className="font-mono-tabular text-xs font-bold text-[#e89b2d]">
                                {dp.contractCost} Cr
                              </span>
                            </div>
                            <div className="text-[10px] font-medium text-[#cbd5e1] flex items-center justify-between gap-2">
                              <span className="truncate">{dp.epithet}</span>
                              <span className="font-mono-tabular text-[#8c9baa] shrink-0">
                                {dp.alignment === 'any'
                                  ? 'Any'
                                  : dp.alignment === 'outlaw'
                                  ? 'Outlaw'
                                  : 'Law-Abiding'}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#94a3b8] leading-snug">{dp.summary}</p>
                            <div className="text-[10px] font-mono-tabular text-[#cbd5e1]">
                              WS{dp.stats.ws}+ BS{dp.stats.bs}+ W{dp.stats.w} A{dp.stats.a} Sv{dp.stats.sv}+ ·{' '}
                              <span className="text-[#fbbf24]">{dp.specialRuleName}</span>
                            </div>
                          </div>
                          <button
                            disabled={isHired || alignLocked || !canAfford}
                            onClick={() => onUpdateCampaign(hireDramatisPersonae(campaign, dp.id))}
                            className="w-full min-h-[36px] rounded-lg bg-[#1d2733] hover:bg-[#e89b2d] hover:text-[#0e1114] disabled:opacity-40 text-white text-xs font-semibold transition-colors"
                          >
                            {isHired
                              ? 'Contracted for Next Battle'
                              : alignLocked
                              ? `Requires ${dp.alignment === 'outlaw' ? 'Outlaw' : 'Law-Abiding'}`
                              : canAfford
                              ? `Contract ${dp.name.split(' ')[0]} (${dp.contractCost} Cr)`
                              : 'Need Credits'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {marketSubtab === 'recruit' && (
              <div className="space-y-3">
                {activePlayer.houseId === 'venators' && (
                  <div className="p-3 rounded-xl bg-[#131820] border border-[#252f3b] space-y-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-display text-xs font-bold text-white">
                        Recruit Abhuman Lineage
                      </span>
                      <span className="text-[11px] text-[#e89b2d]">
                        {ABHUMAN_LINEAGES[recruitLineage].traitName} ·{' '}
                        <span className="text-[#94a3b8]">
                          {ABHUMAN_LINEAGES[recruitLineage].statSummary}
                        </span>
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {ABHUMAN_LINEAGE_LIST.map((lin) => {
                        const active = recruitLineage === lin.id;
                        return (
                          <button
                            key={lin.id}
                            type="button"
                            onClick={() => setRecruitLineage(lin.id)}
                            className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                              active
                                ? 'bg-[#e89b2d] text-[#0e1114]'
                                : 'bg-[#0e1114] border border-[#252f3b] text-[#cbd5e1] hover:border-[#475569]'
                            }`}
                          >
                            <span>{lin.shortLabel}</span>
                            <span
                              className={`font-mono-tabular text-[10px] ${
                                active ? 'text-[#0e1114]/80' : 'text-[#8c9baa]'
                              }`}
                            >
                              {lin.costDelta === 0
                                ? 'Base'
                                : lin.costDelta > 0
                                ? `+${lin.costDelta}Cr`
                                : `${lin.costDelta}Cr`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11px] text-[#94a3b8] leading-snug">
                      {ABHUMAN_LINEAGES[recruitLineage].traitSummary}
                    </p>
                  </div>
                )}

                {/* Goliath Gene-Smithing Template for New Recruits */}
                {activePlayer.houseId === 'goliath' && (
                  <GeneSmithEditor
                    mode="recruit"
                    origin={recruitGeneOrigin}
                    upgrades={recruitGeneUpgrades}
                    onChange={(nextOrigin, nextUpgrades) => {
                      setRecruitGeneOrigin(nextOrigin);
                      setRecruitGeneUpgrades(nextUpgrades);
                    }}
                  />
                )}

                {/* Genestealer Cult Recruit Option: Extra Third Arm */}
                {activePlayer.houseId === 'genestealer' && (
                  <div className="p-3 rounded-xl bg-[#131820] border border-[#a855f7]/35 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-[#e9d5ff]">
                        Genestealer Recruit Mutation: Extra Third Arm
                      </div>
                      <div className="text-[11px] text-[#94a3b8]">
                        Spawn new recruits with +1 Melee Attack & ignore Unwieldy (+20 Cr).
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRecruitThirdArm((v) => !v)}
                      className={`min-h-[36px] px-3 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                        recruitThirdArm
                          ? 'bg-[#2b1538] border-[#a855f7] text-[#e9d5ff]'
                          : 'bg-[#0e1114] border-[#252f3b] text-[#cbd5e1] hover:border-[#7e22ce]'
                      }`}
                    >
                      {recruitThirdArm ? '✓ Include Third Arm (+20 Cr)' : '+ Include Third Arm (20 Cr)'}
                    </button>
                  </div>
                )}

                {/* Orlock Recruit Option: Champion Legendary Name */}
                {activePlayer.houseId === 'orlock' && (
                  <div className="p-3 rounded-xl bg-[#131820] border border-[#f59e0b]/30 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#fde68a]">
                        Optional Orlock Legendary Name (Applies to Recruited Champions)
                      </span>
                      <span className="text-[11px] text-[#94a3b8]">
                        {recruitLegendaryName
                          ? `"${LEGENDARY_NAMES[recruitLegendaryName].name}" (+${LEGENDARY_NAMES[recruitLegendaryName].cost} Cr)`
                          : 'None selected'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setRecruitLegendaryName('')}
                        className={`min-h-[34px] px-2.5 rounded-lg border text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          recruitLegendaryName === ''
                            ? 'bg-[#2b2010] border-[#f59e0b] text-[#fde68a]'
                            : 'bg-[#0e1114] border-[#252f3b] text-[#94a3b8] hover:text-white'
                        }`}
                      >
                        No Name
                      </button>
                      {LEGENDARY_NAME_LIST.map((ln) => {
                        const active = recruitLegendaryName === ln.id;
                        return (
                          <LongPressRule key={ln.id} reminder={getLegendaryNameReminder(ln.id)}>
                            <button
                              type="button"
                              onClick={() => setRecruitLegendaryName(active ? '' : ln.id)}
                              className={`min-h-[34px] px-2.5 rounded-lg border text-[11px] font-semibold transition-colors whitespace-nowrap ${
                                active
                                  ? 'bg-[#2b2010] border-[#f59e0b] text-[#fde68a]'
                                  : 'bg-[#0e1114] border-[#252f3b] text-[#cbd5e1] hover:border-[#475569]'
                              }`}
                            >
                              "{ln.name}" (+{ln.cost} Cr)
                            </button>
                          </LongPressRule>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {(['Juve', 'Prospect', 'Ganger', 'Specialist', 'Champion', 'Brute'] as FighterRole[]).map(
                    (role) => {
                      const isBrute = role === 'Brute';
                      const bruteDef = isBrute ? BRUTE_VARIANTS[effectiveBruteVariant] : null;
                      const effectiveLin: AbhumanLineageId | undefined =
                        activePlayer.houseId === 'venators' && !isBrute
                          ? recruitLineage
                          : undefined;
                      const rawBase = bruteDef
                        ? bruteDef.stats
                        : effectiveLin
                        ? applyAbhumanLineageStats(playerHouse.baseStats[role], effectiveLin, role)
                        : playerHouse.baseStats[role];
                      const base =
                        activePlayer.houseId === 'goliath' && recruitGeneOrigin
                          ? applyGeneSmithStats(rawBase, recruitGeneOrigin, recruitGeneUpgrades)
                          : rawBase;
                      const starterWep = getStarterWeaponForRole(activePlayer.houseId, role);
                      const effectiveLegendaryForRole =
                        activePlayer.houseId === 'orlock' && role === 'Champion' && recruitLegendaryName
                          ? recruitLegendaryName
                          : undefined;
                      const priceBreakdown = computeRecruitPriceBreakdown(
                        campaign,
                        activePlayer.id,
                        role,
                        {
                          abhumanLineage: effectiveLin,
                          bruteVariantId: isBrute ? effectiveBruteVariant : undefined,
                          geneSmith: activePlayer.houseId === 'goliath' ? recruitGeneOrigin : undefined,
                          geneSmithUpgrades:
                            activePlayer.houseId === 'goliath' ? recruitGeneUpgrades : undefined,
                          thirdArm: activePlayer.houseId === 'genestealer' ? recruitThirdArm : false,
                          legendaryName: effectiveLegendaryForRole,
                        }
                      );
                      const cost = priceBreakdown.finalCost;
                      const bruteCount = activePlayer.roster.filter((f) => f.role === 'Brute').length;
                      const maxBrutes = Math.max(1, Math.floor((activePlayer.reputation + 4) / 5));
                      const bruteCapped = isBrute && bruteCount >= maxBrutes;
                      const rosterFull = activePlayer.roster.length >= 10;
                      const limitReason = getRecruitLimitReason(
                        activePlayer.houseId,
                        activePlayer.roster,
                        role,
                        activePlayer.reputation
                      );
                      const canRecruit =
                        activePlayer.credits >= cost && !rosterFull && !bruteCapped && !limitReason;
                      const roleInfo = ROLE_RESTRICTIONS[role];
                      const linPrefix =
                        effectiveLin && effectiveLin !== 'human'
                          ? `${ABHUMAN_LINEAGES[effectiveLin].shortLabel} `
                          : '';

                      return (
                        <div
                          key={role}
                          className="p-3 rounded-xl bg-[#131820] border border-[#252f3b] flex flex-col justify-between gap-2.5"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-display font-bold text-sm text-white truncate">
                                {bruteDef ? bruteDef.name : `${linPrefix}${playerHouse.roleTitles[role]}`}
                              </span>
                              <DiscountedPrice breakdown={priceBreakdown} size="sm" />
                            </div>
                            <div className="text-[10px] text-[#e89b2d] font-medium">
                              {role} · {roleInfo.category}
                              {isBrute ? ` (${bruteCount}/${maxBrutes} @ Rep ${activePlayer.reputation})` : ''}
                              {activePlayer.houseId === 'goliath' && recruitGeneOrigin
                                ? ` · ${formatGeneSmithLabel(recruitGeneOrigin, recruitGeneUpgrades)}`
                                : ''}
                            </div>

                            {isBrute && (
                              <div className="flex flex-wrap gap-1 mt-1.5">
                                {availableBrutes.map((bv) => {
                                  const selected = bv.id === effectiveBruteVariant;
                                  return (
                                    <button
                                      key={bv.id}
                                      type="button"
                                      onClick={() => setRecruitBruteVariant(bv.id)}
                                      className={`px-2 py-1 rounded text-[10px] font-semibold transition-colors whitespace-nowrap ${
                                        selected
                                          ? 'bg-[#e89b2d] text-[#0e1114]'
                                          : 'bg-[#0e1114] border border-[#252f3b] text-[#cbd5e1] hover:border-[#475569]'
                                      }`}
                                    >
                                      {bv.shortName}
                                      {bv.houseExclusive ? ' ★' : ''}
                                    </button>
                                  );
                                })}
                              </div>
                            )}

                            <div className="text-[11px] text-[#8c9baa] mt-1">
                              Starts with{' '}
                              {bruteDef
                                ? bruteDef.defaultWeapons
                                    .map((w) => WEAPON_CATALOG[w]?.name || w)
                                    .join(' + ')
                                : WEAPON_CATALOG[starterWep]?.name}
                            </div>
                            <div className="font-mono-tabular text-[11px] text-[#cbd5e1] mt-1">
                              M{base.m * 2}" · WS{base.ws}+ · BS{base.bs}+ · S{base.s} · T{base.t} · W{base.w}
                            </div>
                            <p className="text-[10px] text-[#7c8c9e] mt-1 leading-snug">
                              {bruteDef ? `${bruteDef.passiveName}: ${bruteDef.passiveDesc}` : roleInfo.summary}
                            </p>
                          </div>
                          <button
                            disabled={!canRecruit}
                            onClick={() =>
                              onUpdateCampaign(
                                recruitNewFighter(
                                  campaign,
                                  role,
                                  undefined,
                                  effectiveLin,
                                  isBrute ? effectiveBruteVariant : undefined,
                                  undefined,
                                  {
                                    geneSmith: activePlayer.houseId === 'goliath' ? recruitGeneOrigin : undefined,
                                    geneSmithUpgrades:
                                      activePlayer.houseId === 'goliath' ? recruitGeneUpgrades : undefined,
                                    thirdArm: activePlayer.houseId === 'genestealer' ? recruitThirdArm : false,
                                    legendaryName: effectiveLegendaryForRole,
                                  }
                                )
                              )
                            }
                            className="w-full min-h-[38px] rounded-lg bg-[#e89b2d] hover:bg-[#f2a93f] disabled:opacity-35 text-[#0e1114] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>
                              {rosterFull
                                ? 'Roster Full (10/10)'
                                : bruteCapped
                                ? `Brute Cap (${bruteCount}/${maxBrutes})`
                                : limitReason
                                ? limitReason
                                : activePlayer.credits < cost
                                ? 'Insufficient Credits'
                                : bruteDef
                                ? `Recruit ${bruteDef.shortName}`
                                : `Recruit ${linPrefix}${role}`}
                            </span>
                          </button>
                        </div>
                      );
                    }
                  )}
                </div>

                {/* Published House Fighter Variants (Death Maiden, Stimmer, Archeotek, Neotek, Nacht-Ghul, Subjugator, etc.) */}
                {availableFighterVariants.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-[#232c36]">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-display text-xs font-bold text-[#e89b2d]">
                        {playerHouse.shortName} Specialist Fighter Variants ({availableFighterVariants.length})
                      </span>
                      <span className="text-[10px] text-[#8c9baa]">
                        Iconic House Book archetypes (price includes default gear)
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {availableFighterVariants.map((variant) => {
                        const effectiveLegendaryForVariant =
                          activePlayer.houseId === 'orlock' &&
                          variant.role === 'Champion' &&
                          recruitLegendaryName
                            ? recruitLegendaryName
                            : undefined;
                        const variantPrice = computeRecruitPriceBreakdown(
                          campaign,
                          activePlayer.id,
                          variant.role,
                          {
                            fighterVariantId: variant.id,
                            geneSmith: activePlayer.houseId === 'goliath' ? recruitGeneOrigin : undefined,
                            geneSmithUpgrades:
                              activePlayer.houseId === 'goliath' ? recruitGeneUpgrades : undefined,
                            thirdArm: activePlayer.houseId === 'genestealer' ? recruitThirdArm : false,
                            legendaryName: effectiveLegendaryForVariant,
                          }
                        );
                        const variantStats =
                          activePlayer.houseId === 'goliath' && recruitGeneOrigin
                            ? applyGeneSmithStats(variant.stats, recruitGeneOrigin, recruitGeneUpgrades)
                            : variant.stats;
                        const rosterFull = activePlayer.roster.length >= 10;
                        const limitReason = getRecruitLimitReason(
                          activePlayer.houseId,
                          activePlayer.roster,
                          variant.role,
                          activePlayer.reputation
                        );
                        const canRecruit =
                          activePlayer.credits >= variantPrice.finalCost && !rosterFull && !limitReason;
                        return (
                          <div
                            key={variant.id}
                            className="p-3 rounded-xl bg-[#161923] border border-[#3a2f52] flex flex-col justify-between gap-2.5"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-display font-bold text-sm text-white truncate">
                                  {variant.name}
                                </span>
                                <DiscountedPrice breakdown={variantPrice} size="sm" />
                              </div>
                              <div className="text-[10px] text-[#c084fc] font-medium">
                                {variant.role} Variant
                                {activePlayer.houseId === 'goliath' && recruitGeneOrigin
                                  ? ` · ${formatGeneSmithLabel(recruitGeneOrigin, recruitGeneUpgrades)}`
                                  : ''}
                              </div>
                              <div className="text-[11px] text-[#cbd5e1] mt-1">
                                {variant.defaultWeapons
                                  .map((w) => WEAPON_CATALOG[w]?.name || w)
                                  .join(' + ')}
                                {' · '}
                                {ARMOR_CATALOG[variant.defaultArmor]?.name || variant.defaultArmor}
                              </div>
                              <div className="font-mono-tabular text-[11px] text-[#94a3b8] mt-1">
                                M{variantStats.m * 2}" · WS{variantStats.ws}+ · BS{variantStats.bs}+ · S{variantStats.s} · T{variantStats.t} · W{variantStats.w}
                              </div>
                              <p className="text-[10px] text-[#94a3b8] mt-1 leading-snug">
                                {variant.summary}
                              </p>
                            </div>
                            <button
                              disabled={!canRecruit}
                              onClick={() =>
                                onUpdateCampaign(
                                  recruitNewFighter(
                                    campaign,
                                    variant.role,
                                    undefined,
                                    undefined,
                                    undefined,
                                    variant.id,
                                    {
                                      geneSmith: activePlayer.houseId === 'goliath' ? recruitGeneOrigin : undefined,
                                      geneSmithUpgrades:
                                        activePlayer.houseId === 'goliath' ? recruitGeneUpgrades : undefined,
                                      thirdArm: activePlayer.houseId === 'genestealer' ? recruitThirdArm : false,
                                      legendaryName: effectiveLegendaryForVariant,
                                    }
                                  )
                                )
                              }
                              className="w-full min-h-[38px] rounded-lg bg-[#9333ea] hover:bg-[#a855f7] disabled:opacity-35 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              <span>
                                {rosterFull
                                  ? 'Roster Full (10/10)'
                                  : limitReason
                                  ? limitReason
                                  : activePlayer.credits < variantPrice.finalCost
                                  ? 'Insufficient Credits'
                                  : `Recruit ${variant.shortName}`}
                              </span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: DOMINION STANDINGS & ALL 12 HOUSES CODEX */}
        {activeTab === 'houses' && (
          <div className="space-y-4">
            {/* Active Campaign Standings */}
            <div className="rounded-2xl bg-[#131820] border border-[#252f3b] overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[#232c36] flex items-center justify-between">
                <h2 className="font-display text-sm font-bold text-white">
                  {modeDef.name} Standings {hotSeat ? '(Hot-Seat)' : ''}
                </h2>
                <button
                  onClick={onStartNewCampaign}
                  className="text-xs font-medium text-[#e89b2d] hover:underline"
                >
                  Start New Campaign
                </button>
              </div>
              <div className="divide-y divide-[#1f2833]">
                {[
                  ...players.map((p, idx) => ({
                    id: p.id,
                    name: p.name,
                    tag: hotSeat ? `P${idx + 1}` : 'You',
                    houseId: p.houseId,
                    turf: campaign.territories.filter((t) => t.ownerId === p.id).length,
                    rep: p.reputation,
                    rating: computeGangRating(p.roster),
                    record: `${p.battlesWon}W-${p.battlesFought - p.battlesWon}L`,
                  })),
                  ...campaign.rivals.map((r) => ({
                    id: r.id,
                    name: r.name,
                    tag: 'AI',
                    houseId: r.houseId,
                    turf: campaign.territories.filter((t) => t.ownerId === r.id).length,
                    rep: r.reputation,
                    rating: r.rating,
                    record: `${r.wins}W-${r.losses}L`,
                  })),
                ]
                  .sort((a, b) => b.turf - a.turf || b.rep - a.rep)
                  .map((row, idx) => (
                    <div
                      key={row.id}
                      className="px-4 py-2 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono-tabular text-xs text-[#7c8c9e] w-4">
                          0{idx + 1}
                        </span>
                        <HouseCrest houseId={row.houseId} size={24} className="shrink-0" />
                        <div className="min-w-0 flex items-baseline gap-2">
                          <span className="text-xs sm:text-sm font-semibold text-white truncate">
                            {row.name} ({row.tag})
                          </span>
                          <span className="hidden sm:inline text-[11px] text-[#8c9baa] truncate">
                            {HOUSES[row.houseId].name} · {row.record}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 font-mono-tabular text-xs shrink-0">
                        <span className="font-bold text-white">{row.turf} Turf</span>
                        <span className="text-[#8c9baa]">
                          Rep {row.rep} · Rtg {row.rating}
                        </span>
                      </div>
                    </div>
                  ))}
              </div>
            </div>

            {/* All Necromunda Houses & Factions Codex */}
            <div>
              <h3 className="font-display text-sm font-bold text-white mb-2">
                Houses & Factions of Hive Primus (All {HOUSE_LIST.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
                {HOUSE_LIST.map((h) => (
                  <LongPressRule
                    key={h.id}
                    as="div"
                    reminder={getHouseRuleReminder(h.id)}
                    className="p-2.5 rounded-xl bg-[#131820] border border-[#252f3b] space-y-1.5 cursor-help"
                  >
                    <div className="flex items-center gap-2">
                      <HouseCrest houseId={h.id} size={26} className="shrink-0" />
                      <div className="min-w-0">
                        <div className="font-display font-bold text-xs text-white truncate">
                          {h.name}
                        </div>
                        <div className="text-[10px] text-[#8c9baa] truncate">
                          {h.category} · {h.houseRuleName}
                        </div>
                      </div>
                    </div>
                    <p className="text-[11px] text-[#94a3b8] leading-snug line-clamp-2">
                      {h.summary}
                    </p>
                    <div className="text-[10px] font-mono-tabular text-[#cbd5e1] pt-1 border-t border-[#1e2630]">
                      Ldr: M{h.baseStats.Leader.m * 2}" WS{h.baseStats.Leader.ws}+ BS{h.baseStats.Leader.bs}+ T{h.baseStats.Leader.t} Sv{h.baseStats.Leader.sv}+
                    </div>
                  </LongPressRule>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Mobile Fixed Thumb-Zone Bottom Tab Bar (hidden on md+ desktop) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#0e1114]/96 border-t border-[#232c36] pb-safe">
        <div className="grid grid-cols-4 h-15">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 transition-colors ${
                  active ? 'text-[#e89b2d]' : 'text-[#8c9baa]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {showRulesModal && (
        <RulesReferenceModal
          initialTab="roster"
          onClose={() => setShowRulesModal(false)}
        />
      )}
    </div>
  );
}
