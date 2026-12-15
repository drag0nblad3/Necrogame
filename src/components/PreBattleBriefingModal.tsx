import { useMemo, useState } from 'react';
import {
  Check,
  Dices,
  EyeOff,
  Flame,
  Handshake,
  Shield,
  Skull,
  Sparkles,
  Target,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  BADZONE_CONDITION_LIST,
  BADZONE_CONDITIONS,
  CHAOS_PATRONS,
  DRAMATIS_PERSONAE,
  drawSubPlotOptions,
  GUILD_ALLIANCES,
  HOUSE_SIGNATURE_CARD,
  OUTCAST_ARCHETYPES,
  VENATOR_LEGACIES,
} from '../data/expansionContent';
import { HOUSES } from '../data/houses';
import { UNDERDOG_CARD_LIST, UNDERDOG_TACTICS_CARDS } from '../data/skills';
import {
  BadzoneConditionId,
  ChaosPatronId,
  DramatisPersonaeId,
  Fighter,
  GuildAllianceId,
  HouseId,
  MissionId,
  OutcastArchetypeId,
  SubPlotId,
  TacticsCardId,
} from '../types/game';
import { HouseCrest } from './HouseCrest';

export interface PreBattleBriefingResult {
  subPlotId: SubPlotId;
  badzoneCondition: BadzoneConditionId;
  badzoneEventsEnabled: boolean;
  selectedCrewIds?: string[];
  draftedTacticsIds?: TacticsCardId[];
  stealthMode?: boolean;
}

interface PreBattleBriefingModalProps {
  territoryName: string;
  missionId?: MissionId;
  missionName: string;
  missionSummary: string;
  playerHouseId: HouseId;
  playerGangName: string;
  enemyHouseId: HouseId;
  enemyGangName: string;
  defaultBadzone: BadzoneConditionId;
  roster?: Fighter[];
  deployCap?: number;
  isHotseat?: boolean;
  guildAlliance?: GuildAllianceId | null;
  hiredDramatis?: DramatisPersonaeId | null;
  chaosPatron?: ChaosPatronId | null;
  darkRitualActive?: boolean;
  venatorLegacy?: HouseId | null;
  outcastArchetype?: OutcastArchetypeId | null;
  onCancel: () => void;
  onLaunch: (result: PreBattleBriefingResult) => void;
}

function getDefaultCrewIds(roster: Fighter[], cap: number): string[] {
  const roleOrder: Record<Fighter['role'], number> = {
    Leader: 0,
    Champion: 1,
    Brute: 2,
    Specialist: 3,
    Ganger: 4,
    Prospect: 5,
    Juve: 6,
  };
  const eligible = roster.filter((f) => !f.inRecovery && !f.criticalInjury);
  const pool = eligible.length > 0 ? eligible : roster;
  return [...pool]
    .sort((a, b) => roleOrder[a.role] - roleOrder[b.role] || b.cost - a.cost)
    .slice(0, cap)
    .map((f) => f.id);
}

export function PreBattleBriefingModal({
  territoryName,
  missionId,
  missionName,
  missionSummary,
  playerHouseId,
  playerGangName,
  enemyHouseId,
  enemyGangName,
  defaultBadzone,
  roster,
  deployCap = 7,
  isHotseat = false,
  guildAlliance,
  hiredDramatis,
  chaosPatron,
  darkRitualActive,
  venatorLegacy,
  outcastArchetype,
  onCancel,
  onLaunch,
}: PreBattleBriefingModalProps) {
  const subPlotChoices = useMemo(() => drawSubPlotOptions(Date.now(), 3), []);
  const [selectedSubPlot, setSelectedSubPlot] = useState<SubPlotId>(subPlotChoices[0].id);
  const [badzoneCondition, setBadzoneCondition] = useState<BadzoneConditionId>(defaultBadzone);
  const [badzoneEventsEnabled, setBadzoneEventsEnabled] = useState<boolean>(true);

  const defaultStealth =
    !isHotseat &&
    (missionId === 'sneak_attack' || missionId === 'rescue_mission' || missionId === 'sabotage');
  const [stealthMode, setStealthMode] = useState<boolean>(defaultStealth);

  const houseCardId = HOUSE_SIGNATURE_CARD[playerHouseId];
  const houseCard = UNDERDOG_TACTICS_CARDS[houseCardId];

  // Draw 3 universal tactics cards for the player to draft 1 bonus pre-battle card
  const bonusTacticsOptions = useMemo(() => {
    const pool = UNDERDOG_CARD_LIST.filter((c) => c.id !== houseCardId);
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, 3);
  }, [houseCardId]);
  const [selectedBonusCard, setSelectedBonusCard] = useState<TacticsCardId>(
    bonusTacticsOptions[0]?.id || 'click'
  );

  // Active Crew Selection
  const eligibleRoster = useMemo(
    () => (roster ? roster.filter((f) => !f.inRecovery && !f.criticalInjury) : []),
    [roster]
  );
  const effectiveCap = Math.min(deployCap, Math.max(1, eligibleRoster.length || roster?.length || deployCap));
  const [selectedCrewIds, setSelectedCrewIds] = useState<string[]>(() =>
    roster && roster.length > 0 ? getDefaultCrewIds(roster, deployCap) : []
  );

  const selectedCrewRating = useMemo(() => {
    if (!roster) return 0;
    const picked = new Set(selectedCrewIds);
    return roster.filter((f) => picked.has(f.id)).reduce((sum, f) => sum + f.cost, 0);
  }, [roster, selectedCrewIds]);

  const toggleCrewMember = (fighter: Fighter) => {
    if (fighter.inRecovery || fighter.criticalInjury) return;
    setSelectedCrewIds((prev) => {
      if (prev.includes(fighter.id)) {
        if (prev.length <= 1) return prev;
        return prev.filter((id) => id !== fighter.id);
      }
      if (prev.length >= deployCap) return prev;
      return [...prev, fighter.id];
    });
  };

  const handleRandomizeCrew = () => {
    if (!roster || roster.length === 0) return;
    const pool = eligibleRoster.length > 0 ? eligibleRoster : roster;
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    setSelectedCrewIds(shuffled.slice(0, effectiveCap).map((f) => f.id));
  };

  const handleSelectTopCrew = () => {
    if (!roster || roster.length === 0) return;
    setSelectedCrewIds(getDefaultCrewIds(roster, deployCap));
  };

  const guildDef = guildAlliance ? GUILD_ALLIANCES[guildAlliance] : null;
  const dramatisDef = hiredDramatis ? DRAMATIS_PERSONAE[hiredDramatis] : null;
  const patronDef = chaosPatron ? CHAOS_PATRONS[chaosPatron] : null;
  const legacyDef = venatorLegacy
    ? VENATOR_LEGACIES.find((l) => l.houseId === venatorLegacy) || null
    : null;
  const outcastDef = outcastArchetype ? OUTCAST_ARCHETYPES[outcastArchetype] : null;
  const activeBadzone = BADZONE_CONDITIONS[badzoneCondition];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/85 p-0 sm:p-4">
      <div className="w-full max-w-3xl max-h-[92vh] flex flex-col bg-[#12171d] border border-[#2a3440] sm:rounded-2xl rounded-t-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#232c36] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-mono-tabular text-[#94a3b8]">
              Pre-Battle Briefing · {territoryName}
            </div>
            <h2 className="font-display text-xl font-bold text-white truncate">
              {missionName}
            </h2>
          </div>
          <button
            onClick={onCancel}
            aria-label="Close briefing"
            className="min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center text-[#94a3b8] hover:text-white hover:bg-[#1e2630]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Matchup & Scenario */}
          <div className="p-3.5 rounded-xl bg-[#161c24] border border-[#252f3b] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <HouseCrest houseId={playerHouseId} size={26} className="shrink-0" />
                <span className="font-display text-sm font-bold text-white truncate">
                  {playerGangName}
                </span>
                <span className="text-xs text-[#64748b] font-semibold">vs</span>
                <HouseCrest houseId={enemyHouseId} size={26} className="shrink-0" />
                <span className="font-display text-sm font-bold text-[#fca5a5] truncate">
                  {enemyGangName}
                </span>
              </div>
              <span className="text-[11px] font-mono-tabular text-[#94a3b8]">
                {HOUSES[playerHouseId].shortName} vs {HOUSES[enemyHouseId].shortName}
              </span>
            </div>
            <p className="text-xs text-[#cbd5e1] leading-snug">{missionSummary}</p>
          </div>

          {/* 1. Active Crew Selection */}
          {roster && roster.length > 0 && (
            <div className="p-3.5 rounded-xl bg-[#161c24] border border-[#252f3b] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  <Users className="w-3.5 h-3.5 text-[#38bdf8]" />
                  <span>Active Crew Selection</span>
                  <span className="text-[11px] font-mono-tabular text-[#94a3b8] font-normal ml-1">
                    {selectedCrewIds.length}/{effectiveCap} · {selectedCrewRating} Cr
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={handleSelectTopCrew}
                    className="px-2.5 py-1 rounded-lg bg-[#0e1114] hover:bg-[#1e2630] border border-[#2a3440] text-[11px] font-medium text-[#cbd5e1]"
                  >
                    Select Top
                  </button>
                  <button
                    onClick={handleRandomizeCrew}
                    className="px-2.5 py-1 rounded-lg bg-[#0e1114] hover:bg-[#1e2630] border border-[#2a3440] text-[11px] font-medium text-[#cbd5e1] flex items-center gap-1"
                  >
                    <Dices className="w-3 h-3 text-[#e89b2d]" />
                    <span>Randomize</span>
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-0.5">
                {roster.map((f) => {
                  const unavailable = Boolean(f.inRecovery || f.criticalInjury);
                  const selected = selectedCrewIds.includes(f.id);
                  const atCap = !selected && selectedCrewIds.length >= deployCap;
                  return (
                    <button
                      key={f.id}
                      disabled={unavailable || atCap}
                      onClick={() => toggleCrewMember(f)}
                      className={`px-2.5 py-2 rounded-lg border text-left transition-colors flex items-center justify-between gap-2 ${
                        unavailable
                          ? 'bg-[#1a1316] border-[#451d24] opacity-60 cursor-not-allowed'
                          : selected
                          ? 'bg-[#1a2634] border-[#38bdf8] text-white'
                          : 'bg-[#0e1114] border-[#252f3b] text-[#94a3b8] hover:border-[#3c4a5c] disabled:opacity-40'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate text-white">{f.name}</div>
                        <div className="text-[10px] font-mono-tabular text-[#8c9baa] truncate">
                          {HOUSES[playerHouseId].roleTitles[f.role] || f.role} · {f.cost} Cr · W{f.stats.w} BS{f.stats.bs}+
                          {f.criticalInjury
                            ? ' · CRITICAL'
                            : f.inRecovery
                            ? ' · RECOVERY'
                            : ''}
                        </div>
                      </div>
                      <div
                        className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                          selected
                            ? 'bg-[#38bdf8] border-[#38bdf8] text-[#0b1320]'
                            : 'border-[#3a4756] text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 2. Choose Secret Pre-Battle Sub-Plot */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                <Target className="w-3.5 h-3.5 text-[#e89b2d]" />
                <span>Select Secret Pre-Battle Sub-Plot</span>
              </div>
              <span className="text-[11px] font-mono-tabular text-[#8c9baa]">
                Tracked live in battle
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {subPlotChoices.map((sp) => {
                const active = selectedSubPlot === sp.id;
                return (
                  <button
                    key={sp.id}
                    onClick={() => setSelectedSubPlot(sp.id)}
                    className={`p-3 rounded-xl border text-left transition-colors flex flex-col justify-between gap-2 ${
                      active
                        ? 'bg-[#1f2630] border-[#e89b2d]'
                        : 'bg-[#161c24] border-[#252f3b] hover:border-[#3c4a5c]'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-display text-xs font-bold text-white leading-tight">
                          {sp.name}
                        </span>
                        <span className="text-[10px] font-mono-tabular text-[#94a3b8] shrink-0">
                          {sp.category}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#94a3b8] leading-snug">{sp.summary}</p>
                    </div>
                    <div className="text-[11px] font-mono-tabular font-semibold text-[#e89b2d]">
                      {sp.rewardSummary}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Draft Bonus Tactics Card */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                <Zap className="w-3.5 h-3.5 text-[#e89b2d]" />
                <span>Draft 1 Bonus Gang Tactics Card</span>
              </div>
              <span className="text-[11px] font-mono-tabular text-[#8c9baa]">
                Paired with House Signature Card
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {bonusTacticsOptions.map((card) => {
                const active = selectedBonusCard === card.id;
                return (
                  <button
                    key={card.id}
                    onClick={() => setSelectedBonusCard(card.id)}
                    className={`p-2.5 rounded-xl border text-left transition-colors space-y-1 ${
                      active
                        ? 'bg-[#1f2630] border-[#e89b2d]'
                        : 'bg-[#161c24] border-[#252f3b] hover:border-[#3c4a5c]'
                    }`}
                  >
                    <div className="font-display text-xs font-bold text-white leading-tight">
                      {card.name}
                    </div>
                    <p className="text-[11px] text-[#94a3b8] leading-snug">{card.summary}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Active House Tactics, Stealth Option & Campaign Assets */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {houseCard && (
              <div className="p-3 rounded-xl bg-[#161c24] border border-[#252f3b] space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#e89b2d]">
                  <Zap className="w-3.5 h-3.5 shrink-0" />
                  <span>House Tactics: {houseCard.name}</span>
                </div>
                <p className="text-[11px] text-[#cbd5e1] leading-snug">{houseCard.summary}</p>
              </div>
            )}

            {!isHotseat && (
              <div className="p-3 rounded-xl bg-[#161c24] border border-[#252f3b] flex items-start justify-between gap-2.5">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#fbbf24]">
                    <EyeOff className="w-3.5 h-3.5 shrink-0" />
                    <span>Stealth Sentries & Alarm</span>
                  </div>
                  <p className="text-[11px] text-[#cbd5e1] leading-snug">
                    Defenders start patrolling with 3D vision cones until spotting you or hearing loud fire.
                  </p>
                </div>
                <button
                  onClick={() => setStealthMode((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold shrink-0 transition-colors ${
                    stealthMode
                      ? 'bg-[#2a2112] border-[#f59e0b] text-[#fde68a]'
                      : 'bg-[#0e1114] border-[#252f3b] text-[#94a3b8]'
                  }`}
                >
                  {stealthMode ? 'ON' : 'OFF'}
                </button>
              </div>
            )}

            {guildDef && (
              <div className="p-3 rounded-xl bg-[#161c24] border border-[#252f3b] space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#38bdf8]">
                  <Handshake className="w-3.5 h-3.5 shrink-0" />
                  <span>{guildDef.shortName}: {guildDef.battleBoonTitle}</span>
                </div>
                <p className="text-[11px] text-[#cbd5e1] leading-snug">{guildDef.battleBoonDesc}</p>
              </div>
            )}

            {dramatisDef && (
              <div className="p-3 rounded-xl bg-[#1a1813] border border-[#6b4f1d] space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#fbbf24]">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>Mercenary Deploying: {dramatisDef.name}</span>
                </div>
                <p className="text-[11px] text-[#cbd5e1] leading-snug">
                  {dramatisDef.specialRuleName} — {dramatisDef.specialRuleDesc}
                </p>
              </div>
            )}

            {playerHouseId === 'chaos_helot' && patronDef && (
              <div className="p-3 rounded-xl bg-[#1d1418] border border-[#7f1d1d] space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f87171]">
                  <Skull className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Patron: {patronDef.name} ({darkRitualActive ? 'Dark Ritual Active' : 'No Ritual'})
                  </span>
                </div>
                <p className="text-[11px] text-[#cbd5e1] leading-snug">{patronDef.boonDesc}</p>
              </div>
            )}

            {playerHouseId === 'venators' && legacyDef && (
              <div className="p-3 rounded-xl bg-[#161c24] border border-[#252f3b] space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#fbbf24]">
                  <Shield className="w-3.5 h-3.5 shrink-0" />
                  <span>{legacyDef.name}</span>
                </div>
                <p className="text-[11px] text-[#cbd5e1] leading-snug">{legacyDef.bonusDesc}</p>
              </div>
            )}

            {playerHouseId === 'outcasts' && outcastDef && (
              <div className="p-3 rounded-xl bg-[#161c24] border border-[#252f3b] space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f59e0b]">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>Leader Archetype: {outcastDef.name}</span>
                </div>
                <p className="text-[11px] text-[#cbd5e1] leading-snug">{outcastDef.battleEffect}</p>
              </div>
            )}
          </div>

          {/* 5. Badzone Sector Conditions & 2D6 Round Events */}
          <div className="p-3.5 rounded-xl bg-[#161c24] border border-[#252f3b] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                <Flame className="w-3.5 h-3.5 text-[#4ade80]" />
                <span>Sector Badzone Condition</span>
              </div>
              <button
                onClick={() => setBadzoneEventsEnabled((v) => !v)}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                  badzoneEventsEnabled
                    ? 'bg-[#10261b] border-[#22c55e] text-[#86efac]'
                    : 'bg-[#0e1114] border-[#252f3b] text-[#94a3b8]'
                }`}
              >
                2D6 Round Events: {badzoneEventsEnabled ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {BADZONE_CONDITION_LIST.map((cond) => {
                const active = badzoneCondition === cond.id;
                return (
                  <button
                    key={cond.id}
                    onClick={() => setBadzoneCondition(cond.id)}
                    className={`px-2.5 py-1.5 rounded-lg border text-left transition-colors ${
                      active
                        ? 'bg-[#212b37] border-[#e89b2d] text-white'
                        : 'bg-[#0e1114] border-[#252f3b] text-[#94a3b8] hover:text-white'
                    }`}
                  >
                    <div className="text-[11px] font-semibold truncate">{cond.shortTag}</div>
                    <div className="text-[10px] text-[#7c8c9e] truncate">{cond.name}</div>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[#cbd5e1] leading-snug">
              <span className="font-semibold text-white">{activeBadzone.name}: </span>
              {activeBadzone.tabletopRule}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#232c36] bg-[#0e1114] flex items-center justify-end gap-2.5 pb-safe">
          <button
            onClick={onCancel}
            className="min-h-[42px] px-4 rounded-lg text-xs sm:text-sm font-medium text-[#94a3b8] hover:text-white"
          >
            Back
          </button>
          <button
            onClick={() =>
              onLaunch({
                subPlotId: selectedSubPlot,
                badzoneCondition,
                badzoneEventsEnabled,
                selectedCrewIds: selectedCrewIds.length > 0 ? selectedCrewIds : undefined,
                draftedTacticsIds: [
                  ...(houseCardId ? [houseCardId] : []),
                  ...(selectedBonusCard && selectedBonusCard !== houseCardId ? [selectedBonusCard] : []),
                ],
                stealthMode: isHotseat ? false : stealthMode,
              })
            }
            className="min-h-[42px] px-5 rounded-lg bg-[#e89b2d] hover:bg-[#f2a93f] text-[#0e1114] font-semibold text-xs sm:text-sm transition-colors"
          >
            Deploy to Sector
          </button>
        </div>
      </div>
    </div>
  );
}
