import { useMemo, useState } from 'react';
import { Moon, Plus, RefreshCw, Trash2, Users, Wrench, X } from 'lucide-react';
import { getDefaultGangName, HOUSE_LIST, HOUSES } from '../data/houses';
import { BOARD_SIZE_LIST, BOARD_SIZES, BOOK_MISSION_LIST, BOOK_MISSIONS } from '../data/missions';
import { CampaignPlayerSetup } from '../game/campaignLogic';
import { computeSavedGangTotalCost, loadSavedGangs } from '../game/customGangs';
import { generateProceduralArena } from '../game/mapGenerator';
import { loadAiDifficultyPref, saveAiDifficultyPref } from '../game/skirmishPersistence';
import { BADZONE_CONDITION_LIST, CAMPAIGN_MODE_LIST, CAMPAIGN_MODES } from '../data/expansionContent';
import {
  getBiomeProfile,
  LANDMARK_LABELS,
  LAYOUT_ARCHETYPE_LIST,
  LAYOUT_ARCHETYPES,
  SECTOR_BIOME_LIST,
} from '../data/biomes';
import {
  AiDifficulty,
  ArenaBlueprint,
  BadzoneConditionId,
  BoardSize,
  BoardStyle,
  CampaignMode,
  ChaosPatronId,
  Fighter,
  HouseId,
  LayoutArchetypeId,
  MissionId,
  PlayMode,
  SavedGang,
  SectorBiomeId,
  SquatAncestryId,
} from '../types/game';
import { HouseCrest } from './HouseCrest';

export interface HouseSelectResult {
  playMode: PlayMode;
  campaignMode?: CampaignMode;
  playerHouseId: HouseId;
  gangName: string;
  playerCustomRoster?: Fighter[];
  playerSquatAncestry?: SquatAncestryId;
  playerChaosPatron?: ChaosPatronId;
  playerVenatorLegacy?: HouseId;
  enemyHouseId?: HouseId;
  enemyGangName?: string;
  enemyCustomRoster?: Fighter[];
  enemySquatAncestry?: SquatAncestryId;
  enemyChaosPatron?: ChaosPatronId;
  enemyVenatorLegacy?: HouseId;
  hotseatPlayers?: CampaignPlayerSetup[];
  arena?: ArenaBlueprint;
  pitchBlack?: boolean;
  badzoneCondition?: BadzoneConditionId;
  badzoneEventsEnabled?: boolean;
  aiDifficulty?: AiDifficulty;
}

interface HouseSelectModalProps {
  mode: 'campaign' | 'skirmish';
  onClose: () => void;
  onOpenGangBuilder?: () => void;
  onConfirm: (config: HouseSelectResult) => void;
}

interface HotSeatSlotDraft {
  houseId: HouseId;
  gangName: string;
  savedGangId: string; // '' = starter roster
}

export function HouseSelectModal({
  mode,
  onClose,
  onOpenGangBuilder,
  onConfirm,
}: HouseSelectModalProps) {
  const [playMode, setPlayMode] = useState<PlayMode>('solo');
  const [campaignMode, setCampaignMode] = useState<CampaignMode>('dominion');
  const [savedGangs] = useState<SavedGang[]>(() => loadSavedGangs());

  // Solo / Player 1 state
  const [selectedHouse, setSelectedHouse] = useState<HouseId>('escher');
  const [gangName, setGangName] = useState<string>(getDefaultGangName('escher'));
  const [playerSavedId, setPlayerSavedId] = useState<string>('');

  // Skirmish Opponent / Player 2 state
  const [enemyHouse, setEnemyHouse] = useState<HouseId>('spyrers');
  const [enemyGangName, setEnemyGangName] = useState<string>(getDefaultGangName('spyrers'));
  const [enemySavedId, setEnemySavedId] = useState<string>('');

  // Hot-Seat Campaign 2-4 Players state
  const [hotseatSlots, setHotseatSlots] = useState<HotSeatSlotDraft[]>([
    { houseId: 'escher', gangName: getDefaultGangName('escher'), savedGangId: '' },
    { houseId: 'genestealer', gangName: getDefaultGangName('genestealer'), savedGangId: '' },
  ]);

  // Procedural Mission, Board Style, Size, Biome & Layout (Skirmish)
  const [missionId, setMissionId] = useState<MissionId>('stand_off');
  const [boardStyle, setBoardStyle] = useState<BoardStyle>(BOOK_MISSIONS.stand_off.defaultStyle);
  const [boardSize, setBoardSize] = useState<BoardSize>(BOOK_MISSIONS.stand_off.defaultSize);
  const [selectedBiome, setSelectedBiome] = useState<'auto' | SectorBiomeId>('auto');
  const [selectedLayout, setSelectedLayout] = useState<LayoutArchetypeId>('standard');
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficulty>(() => loadAiDifficultyPref());
  const [pitchBlack, setPitchBlack] = useState<boolean>(false);
  const [badzoneCondition, setBadzoneCondition] = useState<BadzoneConditionId>('standard');
  const [badzoneEventsEnabled, setBadzoneEventsEnabled] = useState<boolean>(true);
  const [mapSeed, setMapSeed] = useState<number>(() => Math.floor(Math.random() * 899999 + 100000));
  const [filter, setFilter] = useState<'all' | 'Clan House' | 'Hive Faction' | 'Outlaw Faction'>('all');

  const house = HOUSES[selectedHouse];
  const leaderStats = house.baseStats.Leader;
  const activeMission = BOOK_MISSIONS[missionId];
  const activeSizeSpec = BOARD_SIZES[boardSize];

  const previewArena = useMemo(
    () =>
      generateProceduralArena({
        missionId,
        boardStyle,
        boardSize,
        biomeId: selectedBiome === 'auto' ? undefined : selectedBiome,
        layoutArchetype: selectedLayout,
        seed: mapSeed,
      }),
    [missionId, boardStyle, boardSize, selectedBiome, selectedLayout, mapSeed]
  );

  const previewBiome = getBiomeProfile(previewArena.biomeId);
  const previewLayout = LAYOUT_ARCHETYPES[previewArena.layoutArchetype || 'standard'];

  const visibleHouses = HOUSE_LIST.filter(
    (h) => filter === 'all' || h.category === filter
  );

  const handleSelectHouse = (id: HouseId) => {
    setSelectedHouse(id);
    setPlayerSavedId('');
    setGangName(getDefaultGangName(id));
    if (enemyHouse === id) {
      const alt = HOUSE_LIST.find((h) => h.id !== id);
      if (alt) {
        setEnemyHouse(alt.id);
        setEnemyGangName(getDefaultGangName(alt.id));
        setEnemySavedId('');
      }
    }
  };

  const handlePickPlayerSavedGang = (savedId: string) => {
    setPlayerSavedId(savedId);
    if (!savedId) {
      setGangName(getDefaultGangName(selectedHouse));
      return;
    }
    const found = savedGangs.find((g) => g.id === savedId);
    if (found) {
      setSelectedHouse(found.houseId);
      setGangName(found.name);
    }
  };

  const handlePickEnemySavedGang = (savedId: string) => {
    setEnemySavedId(savedId);
    if (!savedId) {
      setEnemyGangName(getDefaultGangName(enemyHouse));
      return;
    }
    const found = savedGangs.find((g) => g.id === savedId);
    if (found) {
      setEnemyHouse(found.houseId);
      setEnemyGangName(found.name);
    }
  };

  const handleSelectMission = (id: MissionId) => {
    setMissionId(id);
    setBoardStyle(BOOK_MISSIONS[id].defaultStyle);
    setBoardSize(BOOK_MISSIONS[id].defaultSize);
    setMapSeed(Math.floor(Math.random() * 899999 + 100000));
  };

  const updateHotseatSlot = (idx: number, patch: Partial<HotSeatSlotDraft>) => {
    setHotseatSlots((prev) =>
      prev.map((slot, i) => (i === idx ? { ...slot, ...patch } : slot))
    );
  };

  const addHotseatSlot = () => {
    if (hotseatSlots.length >= 4) return;
    const used = new Set(hotseatSlots.map((s) => s.houseId));
    const nextHouse = HOUSE_LIST.find((h) => !used.has(h.id))?.id || 'spyrers';
    setHotseatSlots((prev) => [
      ...prev,
      { houseId: nextHouse, gangName: getDefaultGangName(nextHouse), savedGangId: '' },
    ]);
  };

  const removeHotseatSlot = (idx: number) => {
    if (hotseatSlots.length <= 2) return;
    setHotseatSlots((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = () => {
    if (mode === 'campaign' && playMode === 'hotseat') {
      const players: CampaignPlayerSetup[] = hotseatSlots.map((slot) => {
        const saved = slot.savedGangId
          ? savedGangs.find((g) => g.id === slot.savedGangId)
          : undefined;
        return {
          houseId: saved ? saved.houseId : slot.houseId,
          gangName: slot.gangName.trim() || saved?.name || getDefaultGangName(slot.houseId),
          customRoster: saved?.fighters,
          squatAncestry: saved?.squatAncestry,
          chaosPatron: saved?.chaosPatron,
          venatorLegacy: saved?.venatorLegacy,
        };
      });
      onConfirm({
        playMode: 'hotseat',
        campaignMode,
        playerHouseId: players[0].houseId,
        gangName: players[0].gangName || getDefaultGangName(players[0].houseId),
        hotseatPlayers: players,
      });
      return;
    }

    const playerSaved = playerSavedId ? savedGangs.find((g) => g.id === playerSavedId) : undefined;
    const enemySaved = enemySavedId ? savedGangs.find((g) => g.id === enemySavedId) : undefined;

    onConfirm({
      playMode,
      campaignMode: mode === 'campaign' ? campaignMode : undefined,
      playerHouseId: playerSaved ? playerSaved.houseId : selectedHouse,
      gangName: gangName.trim() || playerSaved?.name || getDefaultGangName(selectedHouse),
      playerCustomRoster: playerSaved?.fighters,
      playerSquatAncestry: playerSaved?.squatAncestry,
      playerChaosPatron: playerSaved?.chaosPatron,
      playerVenatorLegacy: playerSaved?.venatorLegacy,
      enemyHouseId: mode === 'skirmish' ? (enemySaved ? enemySaved.houseId : enemyHouse) : undefined,
      enemyGangName:
        mode === 'skirmish'
          ? enemyGangName.trim() || enemySaved?.name || getDefaultGangName(enemyHouse)
          : undefined,
      enemyCustomRoster: mode === 'skirmish' ? enemySaved?.fighters : undefined,
      enemySquatAncestry: mode === 'skirmish' ? enemySaved?.squatAncestry : undefined,
      enemyChaosPatron: mode === 'skirmish' ? enemySaved?.chaosPatron : undefined,
      enemyVenatorLegacy: mode === 'skirmish' ? enemySaved?.venatorLegacy : undefined,
      arena: mode === 'skirmish' ? previewArena : undefined,
      pitchBlack: mode === 'skirmish' ? (pitchBlack || badzoneCondition === 'pitch_black') : undefined,
      badzoneCondition: mode === 'skirmish' ? badzoneCondition : undefined,
      badzoneEventsEnabled: mode === 'skirmish' ? badzoneEventsEnabled : undefined,
      aiDifficulty: mode === 'skirmish' && playMode === 'solo' ? aiDifficulty : undefined,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-3">
      <div className="w-full max-w-5xl max-h-[94vh] flex flex-col bg-[#12171d] border border-[#2a3440] sm:rounded-2xl rounded-t-2xl overflow-hidden">
        {/* Compact Header + Mode Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-3 border-b border-[#232c36]">
          <div className="flex items-center gap-3 min-w-0">
            <h2 className="font-display text-lg font-bold tracking-tight text-white truncate">
              {mode === 'campaign' ? 'New Dominion Campaign' : 'Quick 3D Skirmish'}
            </h2>
            <div className="flex items-center gap-0.5 p-0.5 bg-[#0e1114] border border-[#252f3b] rounded-lg">
              <button
                onClick={() => setPlayMode('solo')}
                className={`h-8 px-2.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  playMode === 'solo'
                    ? 'bg-[#e89b2d] text-[#0e1114]'
                    : 'text-[#94a3b8] hover:text-white'
                }`}
              >
                Solo vs AI
              </button>
              <button
                onClick={() => setPlayMode('hotseat')}
                className={`h-8 px-2.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap flex items-center gap-1 ${
                  playMode === 'hotseat'
                    ? 'bg-[#e89b2d] text-[#0e1114]'
                    : 'text-[#94a3b8] hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Hot-Seat</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenGangBuilder && (
              <button
                onClick={onOpenGangBuilder}
                className="h-9 px-3 rounded-lg bg-[#1a222c] hover:bg-[#24303e] border border-[#2a3440] text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap"
              >
                <Wrench className="w-3.5 h-3.5 text-[#e89b2d]" />
                <span className="hidden sm:inline">Gang Forge ({savedGangs.length})</span>
                <span className="sm:hidden">Forge</span>
              </button>
            )}
            <button
              onClick={onClose}
              aria-label="Close"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#94a3b8] hover:text-white hover:bg-[#1e2630] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3">
          {mode === 'campaign' && (
            <div className="p-3 rounded-xl bg-[#161c24] border border-[#252f3b] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-white">
                  Indoor Campaign Mode
                </span>
                <div className="flex items-center gap-0.5 p-0.5 bg-[#0e1114] border border-[#252f3b] rounded-lg">
                  {CAMPAIGN_MODE_LIST.map((cm) => (
                    <button
                      key={cm.id}
                      onClick={() => setCampaignMode(cm.id)}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                        campaignMode === cm.id
                          ? 'bg-[#e89b2d] text-[#0e1114]'
                          : 'text-[#94a3b8] hover:text-white'
                      }`}
                    >
                      {cm.shortName}
                    </button>
                  ))}
                </div>
              </div>
              <div className="text-[11px] text-[#cbd5e1] leading-snug">
                <span className="font-semibold text-white">{CAMPAIGN_MODES[campaignMode].name}</span>
                {' · '}
                <span className="font-mono-tabular text-[#94a3b8]">{CAMPAIGN_MODES[campaignMode].bookRef}</span>
                {' — '}
                {CAMPAIGN_MODES[campaignMode].summary}
              </div>
            </div>
          )}

          {mode === 'campaign' && playMode === 'hotseat' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-white">
                    Hot-Seat Campaign Players ({hotseatSlots.length}/4)
                  </h3>
                  <p className="text-[11px] text-[#94a3b8]">
                    Pass the device between turns on the Sector Map, Trading Post, and 3D Battles.
                  </p>
                </div>
                {hotseatSlots.length < 4 && (
                  <button
                    onClick={addHotseatSlot}
                    className="min-h-[36px] px-3 rounded-lg bg-[#1c2530] hover:bg-[#263241] border border-[#2a3440] text-xs font-semibold text-white flex items-center gap-1 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#e89b2d]" />
                    <span>Add Player</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {hotseatSlots.map((slot, idx) => {
                  const slotHouse = HOUSES[slot.houseId];
                  return (
                    <div
                      key={idx}
                      className="p-3 rounded-xl bg-[#161c24] border border-[#252f3b] space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <HouseCrest houseId={slot.houseId} size={28} />
                          <div>
                            <div className="font-display text-sm font-bold text-white">
                              Player {idx + 1} · <span className="text-[#e89b2d] text-xs font-normal">{slotHouse.houseRuleName}</span>
                            </div>
                          </div>
                        </div>
                        {hotseatSlots.length > 2 && (
                          <button
                            onClick={() => removeHotseatSlot(idx)}
                            aria-label={`Remove Player ${idx + 1}`}
                            className="h-8 w-8 flex items-center justify-center rounded-lg text-[#94a3b8] hover:text-[#f87171] hover:bg-[#2a1719]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {savedGangs.length > 0 && (
                        <select
                          value={slot.savedGangId}
                          onChange={(e) => {
                            const sid = e.target.value;
                            const found = savedGangs.find((g) => g.id === sid);
                            if (found) {
                              updateHotseatSlot(idx, {
                                savedGangId: sid,
                                houseId: found.houseId,
                                gangName: found.name,
                              });
                            } else {
                              updateHotseatSlot(idx, { savedGangId: '' });
                            }
                          }}
                          className="w-full h-9 px-2.5 rounded-lg bg-[#0e1114] border border-[#2a3440] text-xs text-white focus:outline-none focus:border-[#e89b2d]"
                        >
                          <option value="">Use House Starter Roster</option>
                          {savedGangs.map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.name} ({HOUSES[g.houseId].shortName} · {computeSavedGangTotalCost(g)} Cr)
                            </option>
                          ))}
                        </select>
                      )}

                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={slot.houseId}
                          onChange={(e) => {
                            const hId = e.target.value as HouseId;
                            updateHotseatSlot(idx, {
                              houseId: hId,
                              gangName: getDefaultGangName(hId),
                              savedGangId: '',
                            });
                          }}
                          className="w-full h-9 px-2 rounded-lg bg-[#0e1114] border border-[#2a3440] text-xs text-white focus:outline-none focus:border-[#e89b2d]"
                        >
                          {HOUSE_LIST.map((h) => (
                            <option key={h.id} value={h.id}>
                              {h.shortName}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={slot.gangName}
                          onChange={(e) => updateHotseatSlot(idx, { gangName: e.target.value })}
                          maxLength={32}
                          className="w-full h-9 px-2.5 rounded-lg bg-[#0e1114] border border-[#2a3440] text-xs text-white focus:outline-none focus:border-[#e89b2d]"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
              {/* LEFT: Compact 12-Faction Picker */}
              <div className="lg:col-span-5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-0.5 p-0.5 bg-[#0e1114] border border-[#232c36] rounded-lg">
                    {(['all', 'Clan House', 'Hive Faction', 'Outlaw Faction'] as const).map((cat) => (
                      <button
                        key={cat}
                        onClick={() => setFilter(cat)}
                        className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                          filter === cat
                            ? 'bg-[#222b36] text-white'
                            : 'text-[#8c9baa] hover:text-white'
                        }`}
                      >
                        {cat === 'all'
                          ? `All ${HOUSE_LIST.length}`
                          : cat === 'Clan House'
                          ? 'Houses'
                          : cat === 'Hive Faction'
                          ? 'Hive'
                          : 'Outlaws'}
                      </button>
                    ))}
                  </div>
                  <span className="text-[11px] text-[#7c8c9e]">Pick Faction</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-1.5">
                  {visibleHouses.map((h) => {
                    const active = h.id === selectedHouse;
                    return (
                      <button
                        key={h.id}
                        onClick={() => handleSelectHouse(h.id)}
                        className={`text-left px-2.5 py-2 rounded-lg border transition-colors min-h-[48px] flex items-center gap-2 ${
                          active
                            ? 'bg-[#1c242e] border-[#e89b2d]'
                            : 'bg-[#161c24] border-[#252f3b] hover:border-[#3c4a5c]'
                        }`}
                      >
                        <HouseCrest houseId={h.id} size={26} className="shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="font-display font-bold text-xs text-white truncate">
                            {h.shortName}
                          </div>
                          <div className="text-[10px] text-[#8c9baa] truncate">
                            {h.houseRuleName}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* RIGHT: Selected House Dossier, Roster & Procedural Mission */}
              <div className="lg:col-span-7 p-3.5 rounded-xl bg-[#161c24] border border-[#252f3b] space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <HouseCrest houseId={house.id} size={36} className="shrink-0" />
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-bold text-white truncate">
                        {house.name}
                      </h3>
                      <p className="text-[11px] text-[#94a3b8] line-clamp-2">{house.summary}</p>
                    </div>
                  </div>
                  <div className="text-right font-mono-tabular text-[11px] text-[#cbd5e1] shrink-0 hidden sm:block">
                    <div className="text-[#e89b2d] font-semibold">{house.roleTitles.Leader}</div>
                    <div>
                      M{leaderStats.m * 2}" WS{leaderStats.ws}+ BS{leaderStats.bs}+ Sv{leaderStats.sv}+
                    </div>
                  </div>
                </div>

                {/* Gang Name, Saved Custom Gang & Rival */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-[#232c36]">
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-medium text-[#94a3b8]">
                      {playMode === 'hotseat' ? 'Player 1 Gang' : 'Your Gang'}
                    </label>
                    <input
                      type="text"
                      value={gangName}
                      onChange={(e) => setGangName(e.target.value)}
                      maxLength={32}
                      className="w-full h-9 px-2.5 rounded-lg bg-[#0e1114] border border-[#2a3440] text-xs text-white focus:outline-none focus:border-[#e89b2d]"
                    />
                    {savedGangs.length > 0 && (
                      <select
                        value={playerSavedId}
                        onChange={(e) => handlePickPlayerSavedGang(e.target.value)}
                        className="w-full h-9 px-2.5 rounded-lg bg-[#0e1114] border border-[#2a3440] text-[11px] text-[#cbd5e1] focus:outline-none focus:border-[#e89b2d]"
                      >
                        <option value="">Starter {house.shortName} Roster</option>
                        {savedGangs.map((g) => (
                          <option key={g.id} value={g.id}>
                            Saved: {g.name} ({g.fighters.length}f)
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {mode === 'skirmish' && (
                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-medium text-[#94a3b8]">
                        {playMode === 'hotseat' ? 'Player 2 Faction' : 'Rival House'}
                      </label>
                      <select
                        value={enemyHouse}
                        onChange={(e) => {
                          const hId = e.target.value as HouseId;
                          setEnemyHouse(hId);
                          setEnemySavedId('');
                          setEnemyGangName(getDefaultGangName(hId));
                        }}
                        className="w-full h-9 px-2.5 rounded-lg bg-[#0e1114] border border-[#2a3440] text-xs text-white focus:outline-none focus:border-[#e89b2d]"
                      >
                        {HOUSE_LIST.map((h) => (
                          <option key={h.id} value={h.id}>
                            {h.name}
                          </option>
                        ))}
                      </select>
                      {savedGangs.length > 0 && (
                        <select
                          value={enemySavedId}
                          onChange={(e) => handlePickEnemySavedGang(e.target.value)}
                          className="w-full h-9 px-2.5 rounded-lg bg-[#0e1114] border border-[#2a3440] text-[11px] text-[#cbd5e1] focus:outline-none focus:border-[#e89b2d]"
                        >
                          <option value="">Starter Rival Roster</option>
                          {savedGangs.map((g) => (
                            <option key={g.id} value={g.id}>
                              Saved: {g.name} ({g.fighters.length}f)
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  )}
                </div>

                {/* Procedural Mission & Board Style */}
                {mode === 'skirmish' && (
                  <div className="space-y-2 pt-2 border-t border-[#232c36]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-[#94a3b8]">
                        Mission & Terrain
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          onClick={() => setPitchBlack((v) => !v)}
                          title="Pitch Black: 6&quot; visibility cap unless revealed, burning, or wearing Photo-Goggles"
                          className={`px-2 py-1 text-[11px] font-semibold rounded-lg border flex items-center gap-1 transition-colors whitespace-nowrap ${
                            pitchBlack
                              ? 'bg-[#1e1b4b] border-[#818cf8] text-[#c7d2fe]'
                              : 'bg-[#0e1114] border-[#252f3b] text-[#94a3b8] hover:text-white'
                          }`}
                        >
                          <Moon className="w-3 h-3" />
                          <span>Pitch Black</span>
                        </button>
                        <div className="flex items-center gap-0.5 p-0.5 bg-[#0e1114] border border-[#252f3b] rounded-lg">
                          <button
                            onClick={() => {
                              setBoardStyle('sector_mechanicus');
                              setMapSeed(Math.floor(Math.random() * 899999 + 100000));
                            }}
                            className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors whitespace-nowrap ${
                              boardStyle === 'sector_mechanicus'
                                ? 'bg-[#e89b2d] text-[#0e1114]'
                                : 'text-[#94a3b8] hover:text-white'
                            }`}
                          >
                            Sector Mechanicus
                          </button>
                          <button
                            onClick={() => {
                              setBoardStyle('zone_mortalis');
                              setMapSeed(Math.floor(Math.random() * 899999 + 100000));
                            }}
                            className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors whitespace-nowrap ${
                              boardStyle === 'zone_mortalis'
                                ? 'bg-[#e89b2d] text-[#0e1114]'
                                : 'text-[#94a3b8] hover:text-white'
                            }`}
                          >
                            Zone Mortalis
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-[#8c9baa]">
                        Battlefield Size
                        {boardSize === activeMission.defaultSize && (
                          <span className="text-[#e89b2d]"> · Mission Recommended</span>
                        )}
                      </span>
                      <div className="flex items-center gap-0.5 p-0.5 bg-[#0e1114] border border-[#252f3b] rounded-lg">
                        {BOARD_SIZE_LIST.map((sz) => (
                          <button
                            key={sz.id}
                            onClick={() => {
                              setBoardSize(sz.id);
                              setMapSeed(Math.floor(Math.random() * 899999 + 100000));
                            }}
                            title={`${sz.description} (${sz.tiles}×${sz.tiles} tiles · ${sz.maxRounds} rounds)`}
                            className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors whitespace-nowrap ${
                              boardSize === sz.id
                                ? 'bg-[#e89b2d] text-[#0e1114]'
                                : 'text-[#94a3b8] hover:text-white'
                            }`}
                          >
                            {sz.label} {sz.shortLabel}
                          </button>
                        ))}
                      </div>
                    </div>

                    {playMode === 'solo' && (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-[#8c9baa]">
                          AI Difficulty
                          <span className="text-[#64748b]">
                            {' '}·{' '}
                            {aiDifficulty === 'recruit'
                              ? 'Relaxed · basic tactics'
                              : aiDifficulty === 'veteran'
                              ? 'Ruthless · House doctrines & combos'
                              : 'Balanced · House doctrines'}
                          </span>
                        </span>
                        <div className="flex items-center gap-0.5 p-0.5 bg-[#0e1114] border border-[#252f3b] rounded-lg">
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
                              className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors whitespace-nowrap ${
                                aiDifficulty === tier.id
                                  ? 'bg-[#e89b2d] text-[#0e1114]'
                                  : 'text-[#94a3b8] hover:text-white'
                              }`}
                            >
                              {tier.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-[#8c9baa]">Badzone Sector Hazard</span>
                      <div className="flex flex-wrap items-center gap-1">
                        <select
                          value={badzoneCondition}
                          onChange={(e) => setBadzoneCondition(e.target.value as BadzoneConditionId)}
                          className="h-7 px-2 rounded-lg bg-[#0e1114] border border-[#252f3b] text-[11px] text-white focus:outline-none focus:border-[#e89b2d]"
                        >
                          {BADZONE_CONDITION_LIST.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.shortTag} — {c.name}
                            </option>
                          ))}
                        </select>
                        <button
                          onClick={() => setBadzoneEventsEnabled((v) => !v)}
                          className={`h-7 px-2 rounded-lg border text-[11px] font-semibold transition-colors whitespace-nowrap ${
                            badzoneEventsEnabled
                              ? 'bg-[#10261b] border-[#22c55e] text-[#86efac]'
                              : 'bg-[#0e1114] border-[#252f3b] text-[#94a3b8]'
                          }`}
                        >
                          2D6 Events {badzoneEventsEnabled ? 'ON' : 'OFF'}
                        </button>
                      </div>
                    </div>

                    {/* Sector Biome Picker */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-[#8c9baa]">Sector Biome</span>
                        <span className="text-[#cbd5e1] truncate">
                          {previewBiome.name}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1 p-0.5 bg-[#0e1114] border border-[#252f3b] rounded-lg">
                        <button
                          onClick={() => setSelectedBiome('auto')}
                          title="Automatically match biome to the rolled seed"
                          className={`px-2 py-1 text-[11px] font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                            selectedBiome === 'auto'
                              ? 'bg-[#e89b2d] text-[#0e1114]'
                              : 'text-[#94a3b8] hover:text-white'
                          }`}
                        >
                          Auto
                        </button>
                        {SECTOR_BIOME_LIST.map((b) => (
                          <button
                            key={b.id}
                            onClick={() => setSelectedBiome(b.id)}
                            title={b.description}
                            className={`px-2 py-1 text-[11px] font-semibold rounded transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                              selectedBiome === b.id
                                ? 'bg-[#222c38] text-white border border-[#e89b2d]'
                                : 'text-[#94a3b8] hover:text-white border border-transparent'
                            }`}
                          >
                            <span
                              className="w-2 h-2 rounded-[1px] shrink-0"
                              style={{ backgroundColor: b.swatchHex }}
                            />
                            <span>{b.shortName}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Layout Archetype Picker */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-[#8c9baa]">Layout Archetype</span>
                      <div className="flex flex-wrap items-center gap-0.5 p-0.5 bg-[#0e1114] border border-[#252f3b] rounded-lg">
                        {LAYOUT_ARCHETYPE_LIST.map((arch) => (
                          <button
                            key={arch.id}
                            onClick={() => setSelectedLayout(arch.id)}
                            title={arch.summary}
                            className={`px-2 py-1 text-[11px] font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                              selectedLayout === arch.id
                                ? 'bg-[#e89b2d] text-[#0e1114]'
                                : 'text-[#94a3b8] hover:text-white'
                            }`}
                          >
                            {arch.shortName}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {BOOK_MISSION_LIST.map((m) => (
                        <button
                          key={m.id}
                          onClick={() => handleSelectMission(m.id)}
                          className={`px-2.5 py-1.5 rounded-lg border text-left transition-colors ${
                            missionId === m.id
                              ? 'bg-[#222c38] border-[#e89b2d] text-white'
                              : 'bg-[#0e1114] border-[#252f3b] text-[#94a3b8] hover:text-white'
                          }`}
                        >
                          <div className="text-[11px] font-semibold truncate">{m.name}</div>
                          <div className="text-[10px] text-[#7c8c9e] truncate">
                            {m.bookRef} · {BOARD_SIZES[m.defaultSize].shortLabel}
                          </div>
                        </button>
                      ))}
                    </div>

                    {/* Live 2D Tactical Blueprint Preview + Arena Metadata */}
                    <div className="px-2.5 py-2 rounded-lg bg-[#0e1114] border border-[#252f3b] flex items-center gap-3 text-[11px]">
                      <svg
                        viewBox={`0 0 ${previewArena.width} ${previewArena.depth}`}
                        className="w-16 h-16 shrink-0 rounded bg-[#090c10] border border-[#222c38]"
                        aria-label="Tactical arena blueprint preview"
                      >
                        {previewArena.tiles.map((t) => {
                          const fill =
                            t.type === 'sump'
                              ? `#${previewArena.sumpColor.toString(16).padStart(6, '0')}`
                              : t.type === 'blocked'
                              ? '#334155'
                              : t.elevation >= 2
                              ? '#64748b'
                              : t.elevation === 1
                              ? '#3f4f63'
                              : '#17202b';
                          return (
                            <rect
                              key={`${t.x}_${t.z}`}
                              x={t.x + 0.06}
                              y={t.z + 0.06}
                              width={0.88}
                              height={0.88}
                              fill={fill}
                              fillOpacity={t.type === 'sump' ? 0.62 : 1}
                            />
                          );
                        })}
                        {previewArena.tiles
                          .filter((t) => t.objective)
                          .map((t) => (
                            <circle
                              key={`obj_${t.x}_${t.z}`}
                              cx={t.x + 0.5}
                              cy={t.z + 0.5}
                              r={0.34}
                              fill="#eab308"
                            />
                          ))}
                        {previewArena.landmark && (
                          <g
                            transform={`translate(${previewArena.landmark.centerX + 0.5}, ${previewArena.landmark.centerZ + 0.5})`}
                          >
                            <circle
                              r={0.95}
                              fill="none"
                              stroke={previewBiome.swatchHex}
                              strokeWidth={0.18}
                            />
                            <polygon
                              points="0,-0.55 0.55,0 0,0.55 -0.55,0"
                              fill={previewBiome.swatchHex}
                            />
                          </g>
                        )}
                      </svg>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="text-white font-medium truncate">
                          {previewBiome.name} · {previewLayout.name}
                          {previewArena.landmark
                            ? ` · ${LANDMARK_LABELS[previewArena.landmark.type]}`
                            : ''}
                        </div>
                        <div className="text-[#94a3b8] text-[10px] truncate">{activeMission.summary}</div>
                        <div className="font-mono-tabular text-[10px] text-[#7c8c9e] truncate">
                          {activeSizeSpec.inches}"×{activeSizeSpec.inches}" ({previewArena.width}×{previewArena.depth}) · {activeSizeSpec.maxRounds} Rds · LOS{' '}
                          {pitchBlack ? '6"' : `${previewArena.maxSightlineInches}"`} · {previewArena.wallCount}W ·{' '}
                          {boardStyle === 'zone_mortalis'
                            ? 'Bulkheads'
                            : `${previewArena.stairCount} Stairs`} · #{previewArena.seed}
                        </div>
                      </div>
                      <button
                        onClick={() => setMapSeed(Math.floor(Math.random() * 899999 + 100000))}
                        className="h-8 px-2.5 rounded-md bg-[#1c2530] hover:bg-[#263241] text-white text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Reroll</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer CTA */}
        <div className="flex items-center justify-end gap-2.5 px-4 py-3 border-t border-[#232c36] bg-[#0e1114] pb-safe">
          <button
            onClick={onClose}
            className="min-h-[42px] px-4 text-xs sm:text-sm font-medium text-[#94a3b8] hover:text-white rounded-lg transition-colors whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            className="min-h-[42px] px-5 text-xs sm:text-sm font-semibold text-[#0e1114] bg-[#e89b2d] hover:bg-[#f2a93f] rounded-lg transition-colors whitespace-nowrap"
          >
            {mode === 'campaign'
              ? playMode === 'hotseat'
                ? 'Start Hot-Seat Campaign'
                : 'Start Campaign'
              : playMode === 'hotseat'
              ? 'Launch Hot-Seat 3D Arena'
              : 'Deploy to 3D Arena'}
          </button>
        </div>
      </div>
    </div>
  );
}
