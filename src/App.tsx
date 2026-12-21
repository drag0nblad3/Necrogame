import { useEffect, useRef, useState } from 'react';
import { Layers, Map, Play, Swords, Wrench, X } from 'lucide-react';
import { AppNavDrawer, AppNavMenuButton, CampaignNavTab } from './components/AppNavMenu';
import { CampaignHub } from './components/CampaignHub';
import { GangBuilderModal } from './components/GangBuilderModal';
import { HouseCrest } from './components/HouseCrest';
import { HouseSelectModal, HouseSelectResult } from './components/HouseSelectModal';
import { PostBattleModal } from './components/PostBattleModal';
import { PreBattleBriefingModal, PreBattleBriefingResult } from './components/PreBattleBriefingModal';
import { LongPressRule, RuleReminderProvider } from './components/RuleReminderProvider';
import { RulesReferenceModal } from './components/RulesReferenceModal';
import { SculptStudioView } from './components/SculptStudioView';
import { SkirmishView } from './components/SkirmishView';
import { resolveTerritoryBiome } from './data/biomes';
import { createDramatisFighter } from './data/expansionContent';
import { createStarterRoster, getDefaultGangName, HOUSE_LIST, HOUSES } from './data/houses';
import { BOOK_MISSIONS } from './data/missions';
import { getHouseRuleReminder } from './data/ruleReminders';
import { ARENAS } from './data/territories';
import { NecromundaEngine } from './engine/NecromundaEngine';
import {
  createNewCampaign,
  getActiveCampaignPlayer,
  getCampaignPlayers,
  getGangOwnedTerritoryIds,
  getPostBattleOfficerSlots,
  isHotSeatCampaign,
  loadCampaign,
  payMedicalEscortForFighter,
  resolvePostBattle,
  saveCampaign,
} from './game/campaignLogic';
import { cloneRosterForBattle, loadSavedGangs } from './game/customGangs';
import { generateProceduralArena } from './game/mapGenerator';
import { createSkirmishState } from './game/skirmishLogic';
import {
  clearActiveSkirmish,
  loadActiveSkirmish,
  loadAiDifficultyPref,
  SavedSkirmishSession,
} from './game/skirmishPersistence';
import {
  AiDifficulty,
  BoardSize,
  BoardStyle,
  CampaignState,
  CapturedFighterRecord,
  PostBattleReport,
  SkirmishState,
  Territory,
} from './types/game';

type Screen = 'home' | 'campaign' | 'skirmish';

export default function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [campaign, setCampaign] = useState<CampaignState | null>(() => loadCampaign());
  const [activeSkirmish, setActiveSkirmish] = useState<SkirmishState | null>(null);
  const [savedSkirmish, setSavedSkirmish] = useState<SavedSkirmishSession | null>(() =>
    loadActiveSkirmish()
  );
  const [isCampaignBattle, setIsCampaignBattle] = useState(false);
  const [selectModalMode, setSelectModalMode] = useState<'campaign' | 'skirmish' | null>(null);
  const [showGangBuilder, setShowGangBuilder] = useState(false);
  const [showSculptStudio, setShowSculptStudio] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [navMenuOpen, setNavMenuOpen] = useState(false);
  const [activeCampaignTab, setActiveCampaignTab] = useState<CampaignNavTab>('map');
  const [campaignTabRequest, setCampaignTabRequest] = useState<{
    tab: CampaignNavTab;
    seq: number;
  } | null>(null);
  const [savedGangCount, setSavedGangCount] = useState<number>(() => loadSavedGangs().length);
  const [postBattleReport, setPostBattleReport] = useState<PostBattleReport | null>(null);
  const [pendingBriefing, setPendingBriefing] = useState<{
    territory: Territory;
    options?: {
      boardStyle?: BoardStyle;
      boardSize?: BoardSize;
      defenderPlayerId?: string | null;
      aiDifficulty?: AiDifficulty;
    };
  } | null>(null);

  // Live 3D Underhive turntable diorama on Home screen
  const dioramaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (screen !== 'home' || showSculptStudio) return;
    const mount = dioramaRef.current;
    if (!mount) return;

    const previewArena = ARENAS.promethium_refinery;
    const engine = new NecromundaEngine(
      mount,
      previewArena,
      { onSelectFighter: () => {}, onTapTile: () => {} },
      { dioramaMode: true }
    );

    // Showcase Spyre Hunting Party vs Genestealer Cult miniatures on the turntable board
    const demoState = createSkirmishState({
      arena: previewArena,
      playerRoster: createStarterRoster('spyrers'),
      enemyRoster: createStarterRoster('genestealer'),
      playerHouseId: 'spyrers',
      enemyHouseId: 'genestealer',
      playerGangName: getDefaultGangName('spyrers'),
      enemyGangName: getDefaultGangName('genestealer'),
      territoryName: 'Promethium Refinery 7-B',
    });
    engine.syncFighters(demoState.fighters, null);

    return () => {
      engine.dispose();
    };
  }, [screen, showSculptStudio]);

  const handleConfirmHouseSelect = (config: HouseSelectResult) => {
    setSelectModalMode(null);

    if (config.enemyHouseId) {
      // Quick 3D Procedural Skirmish (Solo or Hot-Seat, Starter or Custom Saved Gangs)
      const arena =
        config.arena ||
        generateProceduralArena({
          missionId: 'stand_off',
          boardStyle: 'sector_mechanicus',
        });

      const playerRoster = config.playerCustomRoster
        ? cloneRosterForBattle(config.playerCustomRoster)
        : createStarterRoster(config.playerHouseId);
      const enemyRoster = config.enemyCustomRoster
        ? cloneRosterForBattle(config.enemyCustomRoster)
        : createStarterRoster(config.enemyHouseId);

      const skirmish = createSkirmishState({
        arena,
        playMode: config.playMode,
        aiDifficulty: config.aiDifficulty || loadAiDifficultyPref(),
        playerRoster,
        enemyRoster,
        playerHouseId: config.playerHouseId,
        enemyHouseId: config.enemyHouseId,
        playerGangName: config.gangName,
        enemyGangName: config.enemyGangName || getDefaultGangName(config.enemyHouseId),
        territoryName: arena.name,
        pitchBlack: config.pitchBlack,
        badzoneCondition: config.badzoneCondition || (config.pitchBlack ? 'pitch_black' : 'standard'),
        badzoneEventsEnabled: config.badzoneEventsEnabled ?? true,
        playerAncestry:
          config.playerHouseId === 'squats' ? config.playerSquatAncestry || 'vartijan' : undefined,
        enemyAncestry:
          config.enemyHouseId === 'squats' ? config.enemySquatAncestry || 'vartijan' : undefined,
        playerChaosPatron:
          config.playerHouseId === 'chaos_helot' ? config.playerChaosPatron || 'khorne' : null,
        enemyChaosPatron:
          config.enemyHouseId === 'chaos_helot' ? config.enemyChaosPatron || 'khorne' : null,
        playerVenatorLegacy:
          config.playerHouseId === 'venators' ? config.playerVenatorLegacy || 'orlock' : null,
        enemyVenatorLegacy:
          config.enemyHouseId === 'venators' ? config.enemyVenatorLegacy || 'orlock' : null,
        playerOutcastArchetype:
          config.playerHouseId === 'outcasts'
            ? playerRoster.find((f) => f.role === 'Leader')?.outcastArchetype || 'survivor'
            : null,
        enemyOutcastArchetype:
          config.enemyHouseId === 'outcasts'
            ? enemyRoster.find((f) => f.role === 'Leader')?.outcastArchetype || 'survivor'
            : null,
      });
      setIsCampaignBattle(false);
      setActiveSkirmish(skirmish);
      setScreen('skirmish');
    } else {
      // New Indoor Campaign (Dominion, Law & Misrule, or Underhells)
      const nextCampaign = createNewCampaign(config.playerHouseId, config.gangName, {
        mode: config.playMode,
        campaignMode: config.campaignMode || 'dominion',
        customRoster: config.playerCustomRoster,
        squatAncestry: config.playerSquatAncestry,
        chaosPatron: config.playerChaosPatron,
        venatorLegacy: config.playerVenatorLegacy,
        hotseatPlayers: config.hotseatPlayers,
      });
      saveCampaign(nextCampaign);
      setCampaign(nextCampaign);
      if (savedSkirmish?.isCampaignBattle) {
        clearActiveSkirmish();
        setSavedSkirmish(null);
      }
      setActiveSkirmish(null);
      setScreen('campaign');
    }
  };

  const handleLaunchTerritoryBattle = (
    territory: Territory,
    options?: {
      boardStyle?: BoardStyle;
      boardSize?: BoardSize;
      defenderPlayerId?: string | null;
      aiDifficulty?: AiDifficulty;
    }
  ) => {
    if (!campaign) return;
    setPendingBriefing({ territory, options });
  };

  const handleConfirmBriefingLaunch = (briefing: PreBattleBriefingResult) => {
    if (!campaign || !pendingBriefing) return;
    const { territory, options } = pendingBriefing;
    setPendingBriefing(null);

    const { biomeId, layoutArchetype } = resolveTerritoryBiome(territory);
    const arena = generateProceduralArena({
      missionId: territory.missionId || 'stand_off',
      boardStyle: options?.boardStyle || territory.preferredStyle || 'sector_mechanicus',
      boardSize: options?.boardSize,
      biomeId,
      layoutArchetype,
      sectorName: territory.name,
    });

    const players = getCampaignPlayers(campaign);
    const activePlayer = getActiveCampaignPlayer(campaign);

    // Inject 1-battle hired Dramatis Personae mercenary into player deployment roster
    const dramatisFighter = activePlayer.hiredDramatis
      ? createDramatisFighter(activePlayer.hiredDramatis)
      : null;
    const deployedPlayerRoster = dramatisFighter
      ? [...activePlayer.roster, dramatisFighter]
      : activePlayer.roster;
    const selectedCrewIds =
      briefing.selectedCrewIds && briefing.selectedCrewIds.length > 0
        ? dramatisFighter
          ? [...briefing.selectedCrewIds, dramatisFighter.id]
          : briefing.selectedCrewIds
        : undefined;
    const draftedTactics =
      briefing.draftedTacticsIds && briefing.draftedTacticsIds.length > 0
        ? briefing.draftedTacticsIds
        : undefined;

    // Determine defender: another human player (Hot-Seat PvP) OR an AI rival
    const defenderHuman = options?.defenderPlayerId
      ? players.find((p) => p.id === options.defenderPlayerId && p.id !== activePlayer.id)
      : players.find((p) => p.id === territory.ownerId && p.id !== activePlayer.id);

    const activeGuildId =
      activePlayer.guildAlliance && !activePlayer.guildAlliance.brokePact
        ? activePlayer.guildAlliance.guildId
        : null;

    if (defenderHuman) {
      const deployedDefenderRoster = defenderHuman.hiredDramatis
        ? [...defenderHuman.roster, createDramatisFighter(defenderHuman.hiredDramatis)]
        : defenderHuman.roster;
      const defenderGuildId =
        defenderHuman.guildAlliance && !defenderHuman.guildAlliance.brokePact
          ? defenderHuman.guildAlliance.guildId
          : null;

      const skirmish = createSkirmishState({
        arena,
        playMode: 'hotseat',
        playerGangId: activePlayer.id,
        enemyGangId: defenderHuman.id,
        playerRoster: deployedPlayerRoster,
        enemyRoster: deployedDefenderRoster,
        playerHouseId: activePlayer.houseId,
        enemyHouseId: defenderHuman.houseId,
        playerGangName: activePlayer.name,
        enemyGangName: defenderHuman.name,
        territoryId: territory.id,
        territoryName: territory.name,
        playerTerritoryBoons: getGangOwnedTerritoryIds(campaign, activePlayer.id),
        enemyTerritoryBoons: getGangOwnedTerritoryIds(campaign, defenderHuman.id),
        pitchBlack:
          briefing.badzoneCondition === 'pitch_black' ||
          territory.missionId === 'sneak_attack' ||
          territory.id === 'sump_crossing',
        badzoneCondition: briefing.badzoneCondition,
        badzoneEventsEnabled: briefing.badzoneEventsEnabled,
        playerSubPlotId: briefing.subPlotId,
        playerHouseCards: draftedTactics,
        selectedCrewIds,
        stealthMode: false,
        playerGuildAlliance: activeGuildId,
        enemyGuildAlliance: defenderGuildId,
        playerChaosPatron: activePlayer.chaosPatron ?? null,
        enemyChaosPatron: defenderHuman.chaosPatron ?? null,
        playerDarkRitualActive: Boolean(activePlayer.darkRitualActive),
        enemyDarkRitualActive: Boolean(defenderHuman.darkRitualActive),
        playerVenatorLegacy: activePlayer.venatorLegacy ?? null,
        enemyVenatorLegacy: defenderHuman.venatorLegacy ?? null,
        playerOutcastArchetype: activePlayer.outcastArchetype ?? null,
        enemyOutcastArchetype: defenderHuman.outcastArchetype ?? null,
        campaignMode: campaign.campaignMode || 'dominion',
        playerDomeRunner: activePlayer.hangersOn?.includes('dome_runner'),
        enemyDomeRunner: defenderHuman.hangersOn?.includes('dome_runner'),
        playerAmmoJack: activePlayer.hangersOn?.includes('ammo_jack'),
        enemyAmmoJack: defenderHuman.hangersOn?.includes('ammo_jack'),
        playerSlopper: activePlayer.hangersOn?.includes('slopper'),
        enemySlopper: defenderHuman.hangersOn?.includes('slopper'),
        playerAncestry: activePlayer.squatAncestry,
        enemyAncestry: defenderHuman.squatAncestry,
        playerBloodFeast: activePlayer.bloodFeastReady,
        enemyBloodFeast: defenderHuman.bloodFeastReady,
        activeRivalries: (campaign.rivalries || []).filter((r) => r.status === 'active'),
      });
      setIsCampaignBattle(true);
      setActiveSkirmish(skirmish);
      setScreen('skirmish');
      return;
    }

    const rival =
      campaign.rivals.find((r) => r.id === territory.ownerId) ||
      campaign.rivals[Math.floor(Math.random() * campaign.rivals.length)];

    if (!rival) {
      const fallbackHuman = players.find((p) => p.id !== activePlayer.id);
      if (!fallbackHuman) return;
      const skirmish = createSkirmishState({
        arena,
        playMode: 'hotseat',
        playerGangId: activePlayer.id,
        enemyGangId: fallbackHuman.id,
        playerRoster: deployedPlayerRoster,
        enemyRoster: fallbackHuman.roster,
        playerHouseId: activePlayer.houseId,
        enemyHouseId: fallbackHuman.houseId,
        playerGangName: activePlayer.name,
        enemyGangName: fallbackHuman.name,
        territoryId: territory.id,
        territoryName: territory.name,
        playerTerritoryBoons: getGangOwnedTerritoryIds(campaign, activePlayer.id),
        enemyTerritoryBoons: getGangOwnedTerritoryIds(campaign, fallbackHuman.id),
        pitchBlack:
          briefing.badzoneCondition === 'pitch_black' ||
          territory.missionId === 'sneak_attack' ||
          territory.id === 'sump_crossing',
        badzoneCondition: briefing.badzoneCondition,
        badzoneEventsEnabled: briefing.badzoneEventsEnabled,
        playerSubPlotId: briefing.subPlotId,
        playerHouseCards: draftedTactics,
        selectedCrewIds,
        stealthMode: false,
        playerGuildAlliance: activeGuildId,
        playerChaosPatron: activePlayer.chaosPatron ?? null,
        playerDarkRitualActive: Boolean(activePlayer.darkRitualActive),
        playerVenatorLegacy: activePlayer.venatorLegacy ?? null,
        playerOutcastArchetype: activePlayer.outcastArchetype ?? null,
        enemyOutcastArchetype: fallbackHuman.outcastArchetype ?? null,
        campaignMode: campaign.campaignMode || 'dominion',
        playerDomeRunner: activePlayer.hangersOn?.includes('dome_runner'),
        enemyDomeRunner: fallbackHuman.hangersOn?.includes('dome_runner'),
        playerAmmoJack: activePlayer.hangersOn?.includes('ammo_jack'),
        enemyAmmoJack: fallbackHuman.hangersOn?.includes('ammo_jack'),
        playerSlopper: activePlayer.hangersOn?.includes('slopper'),
        enemySlopper: fallbackHuman.hangersOn?.includes('slopper'),
        playerAncestry: activePlayer.squatAncestry,
        enemyAncestry: fallbackHuman.squatAncestry,
        playerBloodFeast: activePlayer.bloodFeastReady,
        enemyBloodFeast: fallbackHuman.bloodFeastReady,
        activeRivalries: (campaign.rivalries || []).filter((r) => r.status === 'active'),
      });
      setIsCampaignBattle(true);
      setActiveSkirmish(skirmish);
      setScreen('skirmish');
      return;
    }

    const skirmish = createSkirmishState({
      arena,
      playMode: 'solo',
      aiDifficulty: options?.aiDifficulty || loadAiDifficultyPref(),
      playerGangId: activePlayer.id,
      enemyGangId: rival.id,
      playerRoster: deployedPlayerRoster,
      enemyRoster: rival.fighters,
      playerHouseId: activePlayer.houseId,
      enemyHouseId: rival.houseId,
      playerGangName: activePlayer.name,
      enemyGangName: rival.name,
      territoryId: territory.id,
      territoryName: territory.name,
      playerTerritoryBoons: getGangOwnedTerritoryIds(campaign, activePlayer.id),
      enemyTerritoryBoons: getGangOwnedTerritoryIds(campaign, rival.id),
      pitchBlack:
        briefing.badzoneCondition === 'pitch_black' ||
        territory.missionId === 'sneak_attack' ||
        territory.id === 'sump_crossing',
      badzoneCondition: briefing.badzoneCondition,
      badzoneEventsEnabled: briefing.badzoneEventsEnabled,
      playerSubPlotId: briefing.subPlotId,
      playerHouseCards: draftedTactics,
      selectedCrewIds,
      stealthMode: briefing.stealthMode,
      playerGuildAlliance: activeGuildId,
      playerChaosPatron: activePlayer.chaosPatron ?? null,
      playerDarkRitualActive: Boolean(activePlayer.darkRitualActive),
      playerVenatorLegacy: activePlayer.venatorLegacy ?? null,
      playerOutcastArchetype: activePlayer.outcastArchetype ?? null,
      enemyOutcastArchetype:
        rival.houseId === 'outcasts'
          ? rival.fighters.find((f) => f.role === 'Leader')?.outcastArchetype || 'survivor'
          : null,
      campaignMode: campaign.campaignMode || 'dominion',
      playerDomeRunner: activePlayer.hangersOn?.includes('dome_runner'),
      playerAmmoJack: activePlayer.hangersOn?.includes('ammo_jack'),
      playerSlopper: activePlayer.hangersOn?.includes('slopper'),
      playerAncestry: activePlayer.squatAncestry,
      playerBloodFeast: activePlayer.bloodFeastReady,
      activeRivalries: (campaign.rivalries || []).filter((r) => r.status === 'active'),
    });

    setIsCampaignBattle(true);
    setActiveSkirmish(skirmish);
    setScreen('skirmish');
  };

  const handleLaunchRescueBattle = (record: CapturedFighterRecord) => {
    if (!campaign) return;
    const activePlayer = getActiveCampaignPlayer(campaign);
    const players = getCampaignPlayers(campaign);
    const arena = generateProceduralArena({
      missionId: 'rescue_mission',
      boardStyle: 'zone_mortalis',
      biomeId: 'archeotech_vault',
      layoutArchetype: 'standard',
      sectorName: `Rescue Raid: ${record.fighter.name}`,
    });

    const captorHuman = players.find((p) => p.id === record.capturedById);
    const captorRival = campaign.rivals.find((r) => r.id === record.capturedById);

    const enemyRoster = captorHuman
      ? captorHuman.roster
      : captorRival
      ? captorRival.fighters
      : createStarterRoster(record.capturedByHouseId);

    const deployedPlayerRoster = activePlayer.hiredDramatis
      ? [...activePlayer.roster, createDramatisFighter(activePlayer.hiredDramatis)]
      : activePlayer.roster;
    const activeGuildId =
      activePlayer.guildAlliance && !activePlayer.guildAlliance.brokePact
        ? activePlayer.guildAlliance.guildId
        : null;

    const skirmish = createSkirmishState({
      arena,
      playMode: captorHuman ? 'hotseat' : 'solo',
      aiDifficulty: loadAiDifficultyPref(),
      playerGangId: activePlayer.id,
      enemyGangId: record.capturedById,
      playerRoster: deployedPlayerRoster,
      enemyRoster,
      playerHouseId: activePlayer.houseId,
      enemyHouseId: record.capturedByHouseId,
      playerGangName: activePlayer.name,
      enemyGangName: record.capturedByName,
      territoryName: `Rescue ${record.fighter.name}`,
      playerTerritoryBoons: getGangOwnedTerritoryIds(campaign, activePlayer.id),
      enemyTerritoryBoons: getGangOwnedTerritoryIds(campaign, record.capturedById),
      rescueFighterId: record.fighter.id,
      rescueFighter: record.fighter,
      pitchBlack: true,
      badzoneCondition: 'pitch_black',
      badzoneEventsEnabled: true,
      playerGuildAlliance: activeGuildId,
      playerChaosPatron: activePlayer.chaosPatron ?? null,
      playerDarkRitualActive: Boolean(activePlayer.darkRitualActive),
      playerVenatorLegacy: activePlayer.venatorLegacy ?? null,
      playerOutcastArchetype: activePlayer.outcastArchetype ?? null,
      enemyOutcastArchetype: captorHuman?.outcastArchetype ?? null,
      campaignMode: campaign.campaignMode || 'dominion',
      playerDomeRunner: activePlayer.hangersOn?.includes('dome_runner'),
      enemyDomeRunner: captorHuman?.hangersOn?.includes('dome_runner'),
      playerAmmoJack: activePlayer.hangersOn?.includes('ammo_jack'),
      enemyAmmoJack: captorHuman?.hangersOn?.includes('ammo_jack'),
      playerSlopper: activePlayer.hangersOn?.includes('slopper'),
      enemySlopper: captorHuman?.hangersOn?.includes('slopper'),
      playerAncestry: activePlayer.squatAncestry,
      enemyAncestry: captorHuman?.squatAncestry,
      playerBloodFeast: activePlayer.bloodFeastReady,
      enemyBloodFeast: captorHuman?.bloodFeastReady,
      activeRivalries: (campaign.rivalries || []).filter((r) => r.status === 'active'),
    });

    setIsCampaignBattle(true);
    setActiveSkirmish(skirmish);
    setScreen('skirmish');
  };

  const handleResumeSavedBattle = () => {
    const latest = loadActiveSkirmish() || savedSkirmish;
    if (!latest) return;
    setIsCampaignBattle(Boolean(latest.isCampaignBattle && campaign));
    setActiveSkirmish(latest.state);
    setScreen('skirmish');
  };

  const handleDiscardSavedBattle = () => {
    clearActiveSkirmish();
    setSavedSkirmish(null);
  };

  const handleFinishBattle = (finalSkirmish: SkirmishState) => {
    clearActiveSkirmish();
    setSavedSkirmish(null);
    if (isCampaignBattle && campaign) {
      const { updatedCampaign, report } = resolvePostBattle(campaign, finalSkirmish);
      setCampaign(updatedCampaign);
      setActiveSkirmish(null);
      setScreen('campaign');
      setPostBattleReport(report);
    } else {
      setActiveSkirmish(null);
      setScreen(campaign ? 'campaign' : 'home');
    }
  };

  const handleExitSkirmish = () => {
    setSavedSkirmish(loadActiveSkirmish());
    setActiveSkirmish(null);
    setScreen(isCampaignBattle && campaign ? 'campaign' : 'home');
  };

  const handleGoCampaign = (tab?: CampaignNavTab) => {
    if (!campaign) {
      setSelectModalMode('campaign');
      return;
    }
    if (tab) {
      setActiveCampaignTab(tab);
      setCampaignTabRequest({ tab, seq: Date.now() });
    }
    setSavedSkirmish(loadActiveSkirmish());
    setActiveSkirmish(null);
    setScreen('campaign');
  };

  return (
    <RuleReminderProvider onOpenFullRules={() => setShowRulesModal(true)}>
      {screen === 'skirmish' && activeSkirmish ? (
        <SkirmishView
          initialState={activeSkirmish}
          isCampaignBattle={isCampaignBattle}
          onFinishBattle={handleFinishBattle}
          onExit={handleExitSkirmish}
          onOpenMenu={() => setNavMenuOpen(true)}
        />
      ) : screen === 'campaign' && campaign ? (
        <CampaignHub
          campaign={campaign}
          onUpdateCampaign={setCampaign}
          onLaunchTerritoryBattle={handleLaunchTerritoryBattle}
          onLaunchRescueBattle={handleLaunchRescueBattle}
          savedBattle={savedSkirmish}
          onResumeBattle={handleResumeSavedBattle}
          onDiscardSavedBattle={handleDiscardSavedBattle}
          onStartNewCampaign={() => setSelectModalMode('campaign')}
          onReturnHome={() => {
            setSavedSkirmish(loadActiveSkirmish());
            setScreen('home');
          }}
          onOpenMenu={() => setNavMenuOpen(true)}
          requestedTab={campaignTabRequest}
          onActiveTabChange={setActiveCampaignTab}
        />
      ) : (
        /* --- HOME SCREEN WITH LIVE 3D UNDERHIVE DIORAMA (ZERO-SCROLL VIEWPORT FIT) --- */
        <div className="relative h-dvh w-full overflow-hidden bg-[#0e1114] flex flex-col justify-between">
          {/* Live 3D Underhive Turntable Canvas */}
          <div ref={dioramaRef} className="absolute inset-0 w-full h-full" />

          {/* Measured contrast scrim so typography is crisp over the 3D scene */}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0e1114] via-[#0e1114]/60 to-[#0e1114]/30 pointer-events-none" />

          {/* Minimal Top Bar with Menu Button */}
          <header className="relative z-10 flex items-center justify-between gap-4 px-4 sm:px-7 py-3 pt-safe">
            <div className="flex items-center gap-2.5 min-w-0">
              <AppNavMenuButton onOpen={() => setNavMenuOpen(true)} />
              <span className="font-display text-base sm:text-lg font-bold tracking-tight text-white whitespace-nowrap truncate">
                Underhive Dominion
              </span>
            </div>
            <span className="text-[11px] font-mono-tabular text-[#94a3b8] whitespace-nowrap hidden sm:inline">
              {HOUSE_LIST.length} Factions · Solo & Hot-Seat
            </span>
          </header>

          {/* Bottom-Anchored Compact Hero Overlay */}
          <main className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-7 pb-5 sm:pb-7 pt-4 pb-safe">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-end">
              <div className="lg:col-span-6 space-y-2.5">
                <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white leading-[1.04] text-balance">
                  Necromunda in 3D, built for your thumb.
                </h1>
                <p className="text-xs sm:text-sm text-[#cbd5e1] max-w-lg leading-snug">
                  All {HOUSE_LIST.length} Houses, Hive & Outlaw Factions across procedural Zone Mortalis and Sector Mechanicus boards — with Guild Alliances, Dramatis Personae, Badzone hazards, and Hot-Seat campaigns.
                </p>

                {/* Auto-Saved Mid-Battle Resume Bar */}
                {savedSkirmish && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0f1d29]/95 border border-[#38bdf8]/65 max-w-lg">
                    <div className="flex items-center gap-2 min-w-0">
                      <HouseCrest
                        houseId={savedSkirmish.state.playerHouseId}
                        size={24}
                        className="shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-display font-bold text-white truncate">
                          Resume: {savedSkirmish.state.territoryName}
                        </div>
                        <div className="text-[10px] font-mono-tabular text-[#94a3b8] truncate">
                          {savedSkirmish.state.playerGangName} vs {savedSkirmish.state.enemyGangName} ·{' '}
                          {savedSkirmish.state.phase === 'deploy'
                            ? 'Deploy'
                            : `R${savedSkirmish.state.round}/${savedSkirmish.state.maxRounds}`}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={handleResumeSavedBattle}
                        className="min-h-[34px] px-3 rounded-lg bg-[#38bdf8] hover:bg-[#7dd3fc] text-[#0b1320] text-xs font-bold flex items-center gap-1 whitespace-nowrap"
                      >
                        <Play className="w-3 h-3" />
                        <span>Resume</span>
                      </button>
                      <button
                        onClick={handleDiscardSavedBattle}
                        title="Discard saved battle"
                        aria-label="Discard saved battle"
                        className="min-h-[34px] min-w-[34px] rounded-lg bg-[#162330] hover:bg-[#2a1719] text-[#94a3b8] hover:text-[#fca5a5] flex items-center justify-center transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Primary Actions */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {campaign && (
                    <button
                      onClick={() => setScreen('campaign')}
                      className="min-h-[44px] px-4 rounded-xl bg-[#e89b2d] hover:bg-[#f2a93f] text-[#0e1114] font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Play className="w-4 h-4" />
                      <span>
                        Continue {isHotSeatCampaign(campaign) ? 'Hot-Seat' : campaign.gangName}
                      </span>
                    </button>
                  )}

                  <button
                    onClick={() => setSelectModalMode('campaign')}
                    className={`min-h-[44px] px-4 rounded-xl font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                      campaign
                        ? 'bg-[#171f29] hover:bg-[#222d3b] border border-[#2f3c4c] text-white'
                        : 'bg-[#e89b2d] hover:bg-[#f2a93f] text-[#0e1114]'
                    }`}
                  >
                    <Map className="w-4 h-4" />
                    <span>New Campaign</span>
                  </button>

                  <button
                    onClick={() => setSelectModalMode('skirmish')}
                    className="min-h-[44px] px-4 rounded-xl bg-[#171f29] hover:bg-[#222d3b] border border-[#2f3c4c] text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Swords className="w-4 h-4" />
                    <span>3D Skirmish</span>
                  </button>

                  <button
                    onClick={() => setShowGangBuilder(true)}
                    className="min-h-[44px] px-3.5 rounded-xl bg-[#171f29] hover:bg-[#222d3b] border border-[#2f3c4c] text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Wrench className="w-3.5 h-3.5 text-[#e89b2d]" />
                    <span>Gangs{savedGangCount > 0 ? ` (${savedGangCount})` : ''}</span>
                  </button>

                  <button
                    onClick={() => setShowSculptStudio(true)}
                    className="min-h-[44px] px-3.5 rounded-xl bg-[#171f29] hover:bg-[#222d3b] border border-[#2f3c4c] text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Layers className="w-3.5 h-3.5 text-[#e89b2d]" />
                    <span>Sculpt Lab</span>
                  </button>
                </div>
              </div>

              {/* All 12 Houses Compact Quick-Launch Matrix (3x4 grid fits with zero scroll) */}
              <div className="lg:col-span-6 rounded-2xl bg-[#12171d]/92 border border-[#252f3b] p-3 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-display font-bold text-white">Quick-Start Campaign by Faction</span>
                  {campaign ? (
                    <span className="font-mono-tabular text-[#94a3b8] truncate ml-2">
                      Active: {isHotSeatCampaign(campaign) ? `${getCampaignPlayers(campaign).length}P Hot-Seat` : HOUSES[campaign.houseId].shortName} · C{campaign.cycle}
                    </span>
                  ) : (
                    <span className="font-mono-tabular text-[#8c9baa]">Hold faction for rules</span>
                  )}
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                  {HOUSE_LIST.map((h) => (
                    <LongPressRule
                      key={h.id}
                      as="div"
                      reminder={getHouseRuleReminder(h.id)}
                      className="min-w-0"
                    >
                      <button
                        onClick={() => {
                          const nextCamp = createNewCampaign(h.id);
                          saveCampaign(nextCamp);
                          setCampaign(nextCamp);
                          if (savedSkirmish?.isCampaignBattle) {
                            clearActiveSkirmish();
                            setSavedSkirmish(null);
                          }
                          setScreen('campaign');
                        }}
                        className="w-full px-2 py-1.5 rounded-lg bg-[#171e27] hover:bg-[#212b38] border border-[#242f3d] flex items-center gap-1.5 text-left transition-colors min-h-[38px]"
                      >
                        <HouseCrest houseId={h.id} size={20} className="shrink-0" />
                        <span className="text-[11px] font-medium text-[#e2e8f0] truncate">
                          {h.shortName}
                        </span>
                      </button>
                    </LongPressRule>
                  ))}
                </div>
              </div>
            </div>
          </main>
        </div>
      )}

      {/* Global Slide-Over Navigation Drawer */}
      <AppNavDrawer
        open={navMenuOpen}
        onClose={() => setNavMenuOpen(false)}
        currentScreen={screen}
        campaign={campaign}
        activeCampaignTab={activeCampaignTab}
        savedGangCount={savedGangCount}
        onGoHome={() => {
          setSavedSkirmish(loadActiveSkirmish());
          setActiveSkirmish(null);
          setScreen('home');
        }}
        onGoCampaign={handleGoCampaign}
        onNewCampaign={() => setSelectModalMode('campaign')}
        onQuickSkirmish={() => setSelectModalMode('skirmish')}
        onOpenGangBuilder={() => setShowGangBuilder(true)}
        onOpenSculptStudio={() => setShowSculptStudio(true)}
        onOpenRules={() => setShowRulesModal(true)}
        onExitSkirmish={screen === 'skirmish' ? handleExitSkirmish : undefined}
      />

      {selectModalMode && (
        <HouseSelectModal
          mode={selectModalMode}
          onClose={() => setSelectModalMode(null)}
          onOpenGangBuilder={() => {
            setSelectModalMode(null);
            setShowGangBuilder(true);
          }}
          onConfirm={handleConfirmHouseSelect}
        />
      )}

      {showGangBuilder && (
        <GangBuilderModal
          onClose={() => setShowGangBuilder(false)}
          onGangsChanged={(list) => setSavedGangCount(list.length)}
        />
      )}

      {pendingBriefing && campaign && (() => {
        const activePlayer = getActiveCampaignPlayer(campaign);
        const players = getCampaignPlayers(campaign);
        const terr = pendingBriefing.territory;
        const defenderHuman = pendingBriefing.options?.defenderPlayerId
          ? players.find((p) => p.id === pendingBriefing.options?.defenderPlayerId && p.id !== activePlayer.id)
          : players.find((p) => p.id === terr.ownerId && p.id !== activePlayer.id);
        const rival =
          campaign.rivals.find((r) => r.id === terr.ownerId) || campaign.rivals[0];
        const enemyHouseId = defenderHuman?.houseId || rival?.houseId || 'orlock';
        const enemyGangName = defenderHuman?.name || rival?.name || 'Underhive Rivals';
        const missionDef = BOOK_MISSIONS[terr.missionId || 'stand_off'];
        return (
          <PreBattleBriefingModal
            territoryName={terr.name}
            missionId={terr.missionId || 'stand_off'}
            missionName={missionDef.name}
            missionSummary={missionDef.summary}
            playerHouseId={activePlayer.houseId}
            playerGangName={activePlayer.name}
            enemyHouseId={enemyHouseId}
            enemyGangName={enemyGangName}
            defaultBadzone={terr.badzoneCondition || 'standard'}
            roster={activePlayer.roster}
            deployCap={
              pendingBriefing.options?.boardSize === 'compact'
                ? 5
                : pendingBriefing.options?.boardSize === 'large'
                ? 9
                : 7
            }
            isHotseat={Boolean(defenderHuman)}
            guildAlliance={
              activePlayer.guildAlliance && !activePlayer.guildAlliance.brokePact
                ? activePlayer.guildAlliance.guildId
                : null
            }
            hiredDramatis={activePlayer.hiredDramatis ?? null}
            chaosPatron={activePlayer.chaosPatron ?? null}
            darkRitualActive={Boolean(activePlayer.darkRitualActive)}
            venatorLegacy={activePlayer.venatorLegacy ?? null}
            outcastArchetype={activePlayer.outcastArchetype ?? null}
            onCancel={() => setPendingBriefing(null)}
            onLaunch={handleConfirmBriefingLaunch}
          />
        );
      })()}

      {postBattleReport && (
        <PostBattleModal
          report={postBattleReport}
          credits={campaign ? getActiveCampaignPlayer(campaign).credits : undefined}
          readyOfficerCount={
            campaign ? getPostBattleOfficerSlots(getActiveCampaignPlayer(campaign)).remaining : undefined
          }
          onPayMedicalEscort={(fighterId) => {
            if (!campaign) return;
            const updated = payMedicalEscortForFighter(campaign, fighterId);
            saveCampaign(updated);
            setCampaign(updated);
          }}
          onContinue={() => setPostBattleReport(null)}
        />
      )}

      {showSculptStudio && (
        <SculptStudioView onClose={() => setShowSculptStudio(false)} />
      )}

      {showRulesModal && (
        <RulesReferenceModal onClose={() => setShowRulesModal(false)} />
      )}
    </RuleReminderProvider>
  );
}

