import {
  fighterCanAccessMarketSource,
  getItemMarketSource,
  getRequiredTradeScore,
  SPYRER_RIG_SETS,
  SpyrerRigId,
} from '../data/equipmentLists';
import { createFighter, createStarterRoster, getDefaultGangName, HOUSE_LIST, HOUSES } from '../data/houses';
import { canRoleEquipWeapon } from '../data/rules';
import { SKILL_CATALOG } from '../data/skills';
import { createInitialTerritories } from '../data/territories';
import {
  BIONICS_CATALOG,
  ESCHER_CHEMS,
  EXOTIC_BEASTS,
  HANGERS_ON_CATALOG,
  LEGENDARY_NAMES,
  SQUAT_ANCESTRIES,
  WARGEAR_CATALOG,
  WEAPON_ATTACHMENTS,
} from '../data/wargear';
import { ARMOR_CATALOG, WEAPON_CATALOG } from '../data/weapons';
import { computeBattleAwards, getFighterStats } from './battleAwards';
import {
  BattleAward,
  BionicId,
  CampaignPlayerGang,
  CampaignState,
  CapturedFighterRecord,
  ExoticBeastId,
  Fighter,
  FighterRole,
  HangerOnId,
  HouseId,
  LastingInjury,
  LegendaryNameId,
  PlayMode,
  PostBattleGangSummary,
  PostBattleReport,
  RivalGang,
  SavedGang,
  SkillId,
  SkirmishState,
  SquatAncestryId,
  Territory,
  WargearId,
  WeaponAttachmentId,
} from '../types/game';
import { cloneRosterForBattle, upsertSavedGang } from './customGangs';

const STORAGE_KEY = 'underhive_dominion_campaign_v1';

const LASTING_INJURY_TABLE: LastingInjury[] = [
  { id: 'out_cold', name: 'Out Cold', effect: 'Full recovery — no lasting harm.' },
  { id: 'recovery', name: 'Battered & Bruised', effect: 'Misses next skirmish in Recovery.', inRecovery: true },
  { id: 'flesh_scar', name: 'Impressive Scars', effect: 'Survived a brutal blow (+1 Cool).', statPenalty: { cl: -1 } },
  { id: 'hand_injury', name: 'Mangled Hand', effect: '-1 Weapon Skill penalty.', statPenalty: { ws: 1 }, inRecovery: true },
  { id: 'eye_injury', name: 'Eye Injury', effect: '-1 Ballistic Skill penalty.', statPenalty: { bs: 1 }, inRecovery: true },
  { id: 'hobbled', name: 'Hobbled Leg', effect: 'In Recovery — slow stride next battle.', inRecovery: true },
];

export function computeGangRating(roster: Fighter[]): number {
  return roster.reduce((sum, f) => sum + f.cost + f.advances * 20, 0);
}

// --- MULTI-PLAYER / LEGACY COMPATIBILITY HELPERS ---

export function getCampaignPlayers(campaign: CampaignState): CampaignPlayerGang[] {
  if (campaign.players && campaign.players.length > 0) {
    return campaign.players;
  }
  return [
    {
      id: 'player',
      name: campaign.gangName,
      houseId: campaign.houseId,
      credits: campaign.credits,
      reputation: campaign.reputation,
      battlesFought: campaign.battlesFought,
      battlesWon: campaign.battlesWon,
      roster: campaign.roster,
      stashWeapons: campaign.stashWeapons || [],
      alignment: campaign.alignment || 'law_abiding',
      meatStash: campaign.meatStash ?? 0,
      bloodFeastReady: campaign.bloodFeastReady ?? false,
      squatAncestry: campaign.squatAncestry ?? (campaign.houseId === 'squats' ? 'vartijan' : undefined),
    },
  ];
}

export function getActiveCampaignPlayer(campaign: CampaignState): CampaignPlayerGang {
  const players = getCampaignPlayers(campaign);
  const idx = Math.min(Math.max(0, campaign.activePlayerIndex ?? 0), players.length - 1);
  return players[idx];
}

export function isHotSeatCampaign(campaign: CampaignState): boolean {
  return campaign.mode === 'hotseat' && getCampaignPlayers(campaign).length > 1;
}

function syncActivePlayerToRoot(campaign: CampaignState): CampaignState {
  const players = getCampaignPlayers(campaign);
  const idx = Math.min(Math.max(0, campaign.activePlayerIndex ?? 0), players.length - 1);
  const active = players[idx];
  return {
    ...campaign,
    players,
    activePlayerIndex: idx,
    gangName: active.name,
    houseId: active.houseId,
    credits: active.credits,
    reputation: active.reputation,
    battlesFought: active.battlesFought,
    battlesWon: active.battlesWon,
    roster: active.roster,
    stashWeapons: active.stashWeapons || [],
    capturedFighters: active.capturedFighters || [],
    rareTradeRoll: active.rareTradeRoll ?? campaign.rareTradeRoll ?? 9,
    hangersOn: active.hangersOn || campaign.hangersOn || [],
    alignment: active.alignment || 'law_abiding',
    meatStash: active.meatStash ?? 0,
    bloodFeastReady: active.bloodFeastReady ?? false,
    squatAncestry: active.squatAncestry ?? (active.houseId === 'squats' ? 'vartijan' : undefined),
  };
}

// --- ACTIVE TERRITORY BOON & HANGER-ON QUERIES ---

export function getGangOwnedTerritoryIds(campaign: CampaignState, gangId: string): string[] {
  return campaign.territories.filter((t) => t.ownerId === gangId).map((t) => t.id);
}

export function getTradingPostDiscount(campaign: CampaignState, gangId: string): number {
  const owned = getGangOwnedTerritoryIds(campaign, gangId);
  return owned.includes('guilder_toll') ? 0.15 : 0;
}

export function getEffectiveItemCost(
  campaign: CampaignState,
  gangId: string,
  baseCost: number,
  isRareOrBlackMarket = false
): number {
  const gang = getCampaignPlayers(campaign).find((p) => p.id === gangId);
  let disc = getTradingPostDiscount(campaign, gangId);
  if (isRareOrBlackMarket && gang?.alignment === 'outlaw') {
    disc = Math.min(0.25, disc + 0.15);
  }
  return Math.max(5, Math.round(baseCost * (1 - disc)));
}

export function getRogueDocCost(campaign: CampaignState, gangId: string): number {
  const gang = getCampaignPlayers(campaign).find((p) => p.id === gangId);
  const owned = getGangOwnedTerritoryIds(campaign, gangId);
  if (owned.includes('rogue_doc') || gang?.hangersOn?.includes('rogue_doc')) return 0;
  if (owned.includes('chem_pit')) return 15;
  return 30;
}

export function getJuveDiscount(campaign: CampaignState, gangId: string): number {
  const owned = getGangOwnedTerritoryIds(campaign, gangId);
  return owned.includes('settlement_alpha') ? 10 : 0;
}

export function computeRareTradeRoll(gang: CampaignPlayerGang): number {
  const officers = gang.roster.filter((f) => f.role === 'Leader' || f.role === 'Champion').length;
  const roll = Math.floor(Math.random() * 6) + 1 + Math.floor(Math.random() * 6) + 1;
  const outlawBonus = gang.alignment === 'outlaw' ? 2 : 0;
  return roll + gang.reputation + officers + outlawBonus;
}

function updatePlayerGang(
  campaign: CampaignState,
  playerId: string,
  updater: (gang: CampaignPlayerGang) => CampaignPlayerGang
): CampaignState {
  const players = getCampaignPlayers(campaign).map((p) => (p.id === playerId ? updater(p) : p));
  return syncActivePlayerToRoot({ ...campaign, players });
}

export function setActiveCampaignPlayer(campaign: CampaignState, playerIndex: number): CampaignState {
  const players = getCampaignPlayers(campaign);
  const safeIdx = ((playerIndex % players.length) + players.length) % players.length;
  const next = syncActivePlayerToRoot({ ...campaign, activePlayerIndex: safeIdx });
  saveCampaign(next);
  return next;
}

export interface CampaignPlayerSetup {
  houseId: HouseId;
  gangName?: string;
  customRoster?: Fighter[];
}

export function createNewCampaign(
  houseId: HouseId,
  gangName?: string,
  options?: {
    mode?: PlayMode;
    customRoster?: Fighter[];
    hotseatPlayers?: CampaignPlayerSetup[];
  }
): CampaignState {
  const mode: PlayMode = options?.mode === 'hotseat' && (options.hotseatPlayers?.length || 0) >= 2 ? 'hotseat' : 'solo';

  const humanSetups: CampaignPlayerSetup[] =
    mode === 'hotseat' && options?.hotseatPlayers && options.hotseatPlayers.length >= 2
      ? options.hotseatPlayers
      : [{ houseId, gangName, customRoster: options?.customRoster }];

  const players: CampaignPlayerGang[] = humanSetups.map((setup, idx) => {
    const roster =
      setup.customRoster && setup.customRoster.length > 0
        ? cloneRosterForBattle(setup.customRoster)
        : createStarterRoster(setup.houseId);
    return {
      id: idx === 0 ? 'player' : `player_${idx + 1}`,
      name: setup.gangName?.trim() || getDefaultGangName(setup.houseId),
      houseId: setup.houseId,
      credits: 165,
      reputation: 3,
      battlesFought: 0,
      battlesWon: 0,
      roster,
      stashWeapons: [],
      rareTradeRoll: 9,
      hangersOn: [],
      alignment: 'law_abiding',
      meatStash: 0,
      bloodFeastReady: false,
      squatAncestry: setup.houseId === 'squats' ? 'vartijan' : undefined,
    };
  });

  // Pick AI rivals from unused houses (up to 3 in solo, or enough to reach 4 total gangs in hot-seat)
  const usedHouses = new Set<HouseId>(players.map((p) => p.houseId));
  const otherHouses = HOUSE_LIST.filter((h) => !usedHouses.has(h.id));
  const rivalCount = mode === 'hotseat' ? Math.max(0, 4 - players.length) : 3;
  const shuffled = [...otherHouses].sort(() => Math.random() - 0.5).slice(0, rivalCount);

  const rivals: RivalGang[] = shuffled.map((h, i) => {
    const rivalRoster = createStarterRoster(h.id);
    return {
      id: `rival_${i}`,
      name: getDefaultGangName(h.id),
      houseId: h.id,
      rating: computeGangRating(rivalRoster),
      reputation: 2 + i,
      wins: 0,
      losses: 0,
      fighters: rivalRoster,
    };
  });

  // Distribute starting home territories cleanly across human players & AI rivals
  const territories = createInitialTerritories();
  const homeSlots = ['settlement_alpha', 'chem_pit', 'mine_workings', 'slag_furnace'];
  territories.forEach((t) => {
    t.ownerId = null;
  });

  players.forEach((p, idx) => {
    const slotId = homeSlots[idx];
    const terr = territories.find((t) => t.id === slotId);
    if (terr) terr.ownerId = p.id;
  });

  rivals.forEach((r, idx) => {
    const slotId = homeSlots[players.length + idx];
    const terr = territories.find((t) => t.id === slotId);
    if (terr) terr.ownerId = r.id;
  });

  const lead = players[0];
  const initialSummary =
    mode === 'hotseat'
      ? `Hot-Seat Dominion begun with ${players.map((p) => p.name).join(', ')}.`
      : `${lead.name} staked their home claim at Rusthook Settlement.`;

  const base: CampaignState = {
    id: `camp_${Date.now()}`,
    mode,
    players,
    activePlayerIndex: 0,
    gangName: lead.name,
    houseId: lead.houseId,
    credits: lead.credits,
    reputation: lead.reputation,
    cycle: 1,
    phase: 'Occupation',
    battlesFought: 0,
    battlesWon: 0,
    roster: lead.roster,
    stashWeapons: [],
    territories,
    rivals,
    history: [
      {
        cycle: 1,
        summary: initialSummary,
        outcome: 'event',
      },
    ],
  };

  return syncActivePlayerToRoot(base);
}

export function saveCampaign(campaign: CampaignState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(campaign));
  } catch {
    // Ignore quota errors
  }
}

export function loadCampaign(): CampaignState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CampaignState;
    return syncActivePlayerToRoot(parsed);
  } catch {
    return null;
  }
}

export function clearSavedCampaign() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}

// Helper to resolve post-battle XP, Injuries, and Income for a single human gang
function resolveSingleHumanGangPostBattle(params: {
  gang: CampaignPlayerGang;
  team: 'player' | 'enemy';
  won: boolean;
  territoryClaimedByThisGang: boolean;
  territories: Territory[];
  skirmish: SkirmishState;
  awards: BattleAward[];
  opponentId: string;
  opponentName: string;
  opponentHouseId: HouseId;
}): { updatedGang: CampaignPlayerGang; summary: PostBattleGangSummary } {
  const { gang, team, won, territoryClaimedByThisGang, territories, skirmish, awards, opponentId, opponentName, opponentHouseId } = params;
  const ownedIds = territories.filter((t) => t.ownerId === gang.id).map((t) => t.id);
  const hasFreeDoc = ownedIds.includes('rogue_doc') || Boolean(gang.hangersOn?.includes('rogue_doc'));
  const hasSlopper = Boolean(gang.hangersOn?.includes('slopper'));

  const territoryIncome = territories
    .filter((t) => t.ownerId === gang.id)
    .reduce((sum, t) => sum + t.incomeCredits, 0);
  const skirmishBounty = won ? 55 : 25;
  const lootBonus = skirmish.lootBonusCredits ? skirmish.lootBonusCredits[team] : 0;
  const enemyOoaCount = skirmish.fighters.filter(
    (sf) => sf.team !== team && sf.condition === 'out_of_action'
  ).length;
  // Faction & Alignment income bonuses
  const squatProspectorBonus =
    gang.houseId === 'squats' && gang.squatAncestry === 'prospectors' ? ownedIds.length * 25 : 0;
  const enforcerRestraintBonus =
    gang.houseId === 'enforcers' && won && enemyOoaCount > 0 ? 25 : 0;
  const lawAbidingBounty =
    (gang.alignment || 'law_abiding') === 'law_abiding' && won ? 20 : 0;

  const salvageBonus =
    (ownedIds.includes('mine_workings') ? 20 : 0) +
    (ownedIds.includes('tunnels') ? 10 : 0) +
    (hasSlopper ? 15 : 0) +
    squatProspectorBonus +
    enforcerRestraintBonus +
    lawAbidingBounty;
  const creditsEarned = territoryIncome + skirmishBounty + lootBonus + salvageBonus;
  const repDelta = won ? (territoryClaimedByThisGang ? 3 : 2) : -1;

  const fighterReports: PostBattleGangSummary['fighterReports'] = [];
  let capturedRecord: CapturedFighterRecord | null = null;
  let capturedFighterName: string | undefined;
  let rescuedFighterName: string | undefined;
  let meatHarvested = 0;

  let nextCapturedList = [...(gang.capturedFighters || [])];
  let rescuedFighter: Fighter | null = null;

  // Check if this battle was a Rescue Skirmish and we WON!
  if (won && team === 'player' && skirmish.rescueFighterId) {
    const idx = nextCapturedList.findIndex((c) => c.fighter.id === skirmish.rescueFighterId);
    if (idx >= 0) {
      rescuedFighter = { ...nextCapturedList[idx].fighter, inRecovery: false };
      rescuedFighterName = rescuedFighter.name;
      nextCapturedList.splice(idx, 1);
    }
  }

  // Palanite Enforcers Restraint Protocols boost enemy capture chance by +20%
  const captureChance = opponentHouseId === 'enforcers' ? 0.48 : 0.28;

  const updatedRoster: Fighter[] = [];
  for (const fighter of gang.roster) {
    if (fighter.inRecovery) {
      fighterReports.push({
        fighterId: fighter.id,
        name: fighter.name,
        xpGained: 0,
        kills: 0,
        recoveredFromPrior: true,
      });
      updatedRoster.push({ ...fighter, inRecovery: false });
      continue;
    }

    const battleUnit = skirmish.fighters.find(
      (sf) => sf.team === team && sf.sourceFighterId === fighter.id
    );
    if (!battleUnit) {
      updatedRoster.push(fighter);
      continue;
    }

    if (gang.houseId === 'corpsegrinder') {
      meatHarvested += battleUnit.killsThisBattle;
    }

    const fAwards = awards.filter(
      (a) => a.team === team && a.sourceFighterId === fighter.id
    );
    const earnedMvp = fAwards.some((a) => a.id === 'mvp');
    const bStats = getFighterStats(battleUnit);
    const prevCareer = fighter.careerStats || {
      battles: 0,
      woundsDealt: 0,
      shotsFired: 0,
      shotsHit: 0,
      barrelsDetonated: 0,
      mvpAwards: 0,
      awardHistory: [],
    };
    const nextCareer = {
      battles: prevCareer.battles + 1,
      woundsDealt: prevCareer.woundsDealt + bStats.woundsDealt,
      shotsFired: prevCareer.shotsFired + bStats.shotsFired,
      shotsHit: prevCareer.shotsHit + bStats.shotsHit,
      barrelsDetonated: prevCareer.barrelsDetonated + bStats.barrelsDetonated,
      mvpAwards: prevCareer.mvpAwards + (earnedMvp ? 1 : 0),
      awardHistory: [
        ...fAwards.map((a) => a.title),
        ...prevCareer.awardHistory,
      ].slice(0, 8),
    };

    const xpGained = 1 + battleUnit.xpEarnedThisBattle + (won ? 1 : 0) + (earnedMvp ? 1 : 0);
    let injuryRolled: LastingInjury | undefined;
    let nextStats = { ...fighter.stats };
    let nextInRecovery = false;
    const nextInjuries = [...fighter.injuries];

    if (battleUnit.condition === 'out_of_action') {
      // Chance of enemy capturing a non-Leader OOA fighter on defeat (max 2 captured at once)
      if (
        !won &&
        !capturedRecord &&
        fighter.role !== 'Leader' &&
        nextCapturedList.length < 2 &&
        gang.roster.length > 3 &&
        Math.random() < captureChance
      ) {
        capturedRecord = {
          fighter: {
            ...fighter,
            xp: fighter.xp + xpGained,
            kills: fighter.kills + battleUnit.killsThisBattle,
            careerStats: nextCareer,
          },
          capturedById: opponentId,
          capturedByName: opponentName,
          capturedByHouseId: opponentHouseId,
          ransomCost: 60,
        };
        capturedFighterName = fighter.name;
        nextCapturedList.push(capturedRecord);
        fighterReports.push({
          fighterId: fighter.id,
          name: fighter.name,
          xpGained,
          kills: battleUnit.killsThisBattle,
          injuryRolled: {
            id: 'captured',
            name: 'CAPTURED!',
            effect: `Held by ${opponentName} — pay 60 Cr ransom or launch a Rescue raid!`,
          },
        });
        continue; // Removed from active roster until rescued or ransomed
      }

      const idx = Math.floor(Math.random() * LASTING_INJURY_TABLE.length);
      const rolled = LASTING_INJURY_TABLE[idx];
      injuryRolled =
        hasFreeDoc && rolled.inRecovery
          ? { ...rolled, inRecovery: false, effect: `${rolled.effect} (Patched up at Clinic!)` }
          : rolled;

      if (injuryRolled.inRecovery) nextInRecovery = true;
      if (injuryRolled.statPenalty) {
        if (injuryRolled.statPenalty.ws) nextStats.ws = Math.min(6, nextStats.ws + injuryRolled.statPenalty.ws);
        if (injuryRolled.statPenalty.bs) nextStats.bs = Math.min(6, nextStats.bs + injuryRolled.statPenalty.bs);
        if (injuryRolled.statPenalty.cl) nextStats.cl = Math.max(3, nextStats.cl + injuryRolled.statPenalty.cl);
      }
      if (injuryRolled.id !== 'out_cold') {
        nextInjuries.push(injuryRolled);
      }
    }

    fighterReports.push({
      fighterId: fighter.id,
      name: fighter.name,
      xpGained,
      kills: battleUnit.killsThisBattle,
      injuryRolled,
    });

    updatedRoster.push({
      ...fighter,
      xp: fighter.xp + xpGained,
      kills: fighter.kills + battleUnit.killsThisBattle,
      stats: nextStats,
      injuries: nextInjuries,
      inRecovery: nextInRecovery,
      chemElixir: undefined, // Single-battle Escher elixirs expire after the skirmish
      careerStats: nextCareer,
    });
  }

  if (rescuedFighter) {
    updatedRoster.push(rescuedFighter);
  }

  // Palanite Enforcers Precinct Replacement: free Rookie Patrolman if roster < 5 after defeat
  if (gang.houseId === 'enforcers' && !won && updatedRoster.length < 5) {
    const rookie = createFighter('enforcers', 'Ganger', ['enforcer_boltgun', 'shock_stave'], 'Precinct Rookie');
    updatedRoster.push(rookie);
    fighterReports.push({
      fighterId: rookie.id,
      name: `${rookie.name} (Precinct Draft)`,
      xpGained: 0,
      kills: 0,
      recoveredFromPrior: true,
    });
  }

  const nextGangDraft: CampaignPlayerGang = {
    ...gang,
    credits: gang.credits + creditsEarned,
    reputation: Math.max(1, gang.reputation + repDelta),
    battlesFought: gang.battlesFought + 1,
    battlesWon: gang.battlesWon + (won ? 1 : 0),
    roster: updatedRoster,
    capturedFighters: nextCapturedList,
    meatStash: (gang.meatStash || 0) + meatHarvested,
    bloodFeastReady: false, // Consumed after the skirmish
  };
  const updatedGang: CampaignPlayerGang = {
    ...nextGangDraft,
    rareTradeRoll: computeRareTradeRoll(nextGangDraft),
  };

  return {
    updatedGang,
    summary: {
      gangName: gang.name,
      houseId: gang.houseId,
      won,
      creditsEarned,
      reputationDelta: repDelta,
      capturedFighterName,
      rescuedFighterName,
      fighterReports,
    },
  };
}

export function resolvePostBattle(
  campaign: CampaignState,
  skirmish: SkirmishState
): { updatedCampaign: CampaignState; report: PostBattleReport } {
  const players = getCampaignPlayers(campaign);
  const attackerId = skirmish.playerGangId || getActiveCampaignPlayer(campaign).id;
  const defenderId = skirmish.enemyGangId;

  const attackerGang = players.find((p) => p.id === attackerId) || players[0];
  const defenderHumanGang = defenderId ? players.find((p) => p.id === defenderId) : undefined;

  const attackerWon = skirmish.status === 'victory';
  const winnerId = attackerWon ? attackerGang.id : defenderHumanGang ? defenderHumanGang.id : defenderId;
  const winnerName = attackerWon ? skirmish.playerGangName : skirmish.enemyGangName;
  const loserName = attackerWon ? skirmish.enemyGangName : skirmish.playerGangName;

  // 1. Update Territories (winner takes contested territory if they didn't already own it!)
  let territoryClaimed = false;
  let claimedByName: string | undefined;
  const territories = campaign.territories.map((t) => {
    if (skirmish.territoryId && t.id === skirmish.territoryId && winnerId && t.ownerId !== winnerId) {
      // Only claim if winner is a human player OR an AI rival
      territoryClaimed = true;
      claimedByName = winnerName;
      return { ...t, ownerId: winnerId };
    }
    return t;
  });

  // 2. Rival AI expansion on unclaimed territory between cycles (if AI rivals exist)
  let rivalEvent: string | undefined;
  const unclaimed = territories.filter((t) => t.ownerId === null);
  if (unclaimed.length > 0 && campaign.rivals.length > 0) {
    const expandingRival = campaign.rivals[campaign.battlesFought % campaign.rivals.length];
    const targetTerr = unclaimed[Math.floor(Math.random() * unclaimed.length)];
    targetTerr.ownerId = expandingRival.id;
    rivalEvent = `${expandingRival.name} (${HOUSES[expandingRival.houseId].shortName}) claimed ${targetTerr.name}.`;
  }

  const battleAwards = computeBattleAwards(skirmish);

  // 3. Resolve Attacker Human Gang
  const attackerRes = resolveSingleHumanGangPostBattle({
    gang: attackerGang,
    team: 'player',
    won: attackerWon,
    territoryClaimedByThisGang: territoryClaimed && attackerWon,
    territories,
    skirmish,
    awards: battleAwards,
    opponentId: defenderId || 'rival_0',
    opponentName: skirmish.enemyGangName,
    opponentHouseId: skirmish.enemyHouseId,
  });

  // 4. Resolve Defender Human Gang (if Hot-Seat PvP battle!)
  let defenderSummary: PostBattleGangSummary | undefined;
  let updatedPlayers = players.map((p) => (p.id === attackerGang.id ? attackerRes.updatedGang : p));

  if (defenderHumanGang) {
    const defenderRes = resolveSingleHumanGangPostBattle({
      gang: defenderHumanGang,
      team: 'enemy',
      won: !attackerWon,
      territoryClaimedByThisGang: territoryClaimed && !attackerWon,
      territories,
      skirmish,
      awards: battleAwards,
      opponentId: attackerGang.id,
      opponentName: skirmish.playerGangName,
      opponentHouseId: skirmish.playerHouseId,
    });
    defenderSummary = defenderRes.summary;
    updatedPlayers = updatedPlayers.map((p) =>
      p.id === defenderHumanGang.id ? defenderRes.updatedGang : p
    );
  }

  // 5. Update AI Rival records (if opponent was AI)
  const updatedRivals = campaign.rivals.map((r) => {
    if (!defenderHumanGang && (r.id === defenderId || (r.houseId === skirmish.enemyHouseId && r.name === skirmish.enemyGangName))) {
      return {
        ...r,
        wins: r.wins + (attackerWon ? 0 : 1),
        losses: r.losses + (attackerWon ? 1 : 0),
        reputation: Math.max(1, r.reputation + (attackerWon ? -1 : 2)),
      };
    }
    return r;
  });

  // 6. Advance Campaign Cycle & Phase + Rotate Hot-Seat Active Player
  const totalBattles = campaign.battlesFought + 1;
  const battlesPerCycle = Math.max(2, updatedPlayers.length);
  const nextCycle = Math.min(6, Math.floor(totalBattles / battlesPerCycle) + 1);
  const maxHumanTurf = Math.max(
    ...updatedPlayers.map((p) => territories.filter((t) => t.ownerId === p.id).length)
  );
  let nextPhase: CampaignState['phase'] = 'Occupation';
  if (maxHumanTurf >= 7 || totalBattles >= battlesPerCycle * 6) {
    nextPhase = 'Dominion Complete';
  } else if (nextCycle === 4 && campaign.cycle < 4) {
    nextPhase = 'Downtime';
  } else if (nextCycle >= 4) {
    nextPhase = 'Takeover';
  }

  const nextActivePlayerIndex =
    campaign.mode === 'hotseat' && updatedPlayers.length > 1
      ? ((campaign.activePlayerIndex ?? 0) + 1) % updatedPlayers.length
      : 0;

  const historySummary = defenderHumanGang
    ? `${winnerName} defeated ${loserName} at ${skirmish.territoryName}${territoryClaimed ? ` and claimed the sector` : ''}.`
    : attackerWon
    ? `${attackerGang.name} won at ${skirmish.territoryName} (+${attackerRes.summary.creditsEarned} Cr${territoryClaimed ? ', Claimed Turf' : ''}).`
    : `${attackerGang.name} pushed back at ${skirmish.territoryName} (+${attackerRes.summary.creditsEarned} Cr salvage).`;

  const updatedCampaign = syncActivePlayerToRoot({
    ...campaign,
    players: updatedPlayers,
    activePlayerIndex: nextActivePlayerIndex,
    cycle: nextCycle,
    phase: nextPhase,
    battlesFought: totalBattles,
    battlesWon: campaign.battlesWon + (attackerWon ? 1 : 0),
    territories,
    rivals: updatedRivals,
    history: [
      {
        cycle: campaign.cycle,
        summary: historySummary,
        outcome: (attackerWon ? 'win' : 'loss') as 'win' | 'loss' | 'event',
      },
      ...campaign.history,
    ].slice(0, 24),
  });

  saveCampaign(updatedCampaign);

  return {
    updatedCampaign,
    report: {
      outcome: attackerWon ? 'victory' : 'defeat',
      playMode: skirmish.playMode,
      winnerName,
      loserName,
      territoryId: skirmish.territoryId,
      territoryName: skirmish.territoryName,
      territoryClaimed,
      claimedByName,
      creditsEarned: attackerRes.summary.creditsEarned,
      reputationDelta: attackerRes.summary.reputationDelta,
      fighterReports: attackerRes.summary.fighterReports,
      attackerSummary: attackerRes.summary,
      defenderSummary,
      awards: battleAwards,
      killFeed: skirmish.killFeed || [],
      rivalEvent,
    },
  };
}

// --- CAMPAIGN MANAGEMENT ACTIONS (ALWAYS TARGET ACTIVE HUMAN GANG) ---

export function getDefaultSpyrerRigForRole(role: FighterRole): SpyrerRigId {
  switch (role) {
    case 'Leader':
    case 'Brute':
      return 'orrus';
    case 'Champion':
      return 'jakara';
    case 'Specialist':
    case 'Prospect':
      return 'yeld';
    case 'Ganger':
    case 'Juve':
    default:
      return 'malcadon';
  }
}

export function getStarterWeaponForRole(houseId: HouseId, role: FighterRole): string {
  const house = HOUSES[houseId];
  if (houseId === 'spyrers') {
    const rig = SPYRER_RIG_SETS[getDefaultSpyrerRigForRole(role)];
    return rig.bundledWeapons[0] || rig.choices[0].weaponId;
  }
  if (role === 'Juve') {
    const legalSig = house.signatureWeapons.find((id) => {
      const w = WEAPON_CATALOG[id];
      return w && canRoleEquipWeapon(houseId, role, w).allowed;
    });
    return legalSig || 'stub_gun';
  }
  if (role === 'Brute') {
    const heavyOrMelee = house.signatureWeapons.find((id) => {
      const w = WEAPON_CATALOG[id];
      return w && (w.category === 'Heavy' || w.category === 'Melee');
    });
    return heavyOrMelee || 'heavy_stubber';
  }
  if (role === 'Champion' || role === 'Specialist') {
    const idx = role === 'Champion' ? 1 : 2;
    const pick = house.signatureWeapons[idx] || house.signatureWeapons[0];
    if (pick && WEAPON_CATALOG[pick] && canRoleEquipWeapon(houseId, role, WEAPON_CATALOG[pick]).allowed) {
      return pick;
    }
  }
  const legalSig = house.signatureWeapons.find((id) => {
    const w = WEAPON_CATALOG[id];
    return w && canRoleEquipWeapon(houseId, role, w).allowed;
  });
  return legalSig || 'lasgun';
}

export function buyWeaponForFighter(
  campaign: CampaignState,
  fighterId: string,
  weaponId: string
): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  const weapon = WEAPON_CATALOG[weaponId];
  const targetFighter = active.roster.find((f) => f.id === fighterId);
  if (!weapon || !targetFighter) return campaign;
  const source = getItemMarketSource(active.houseId, 'weapon', weaponId);
  if (source === 'restricted') return campaign;
  if (!fighterCanAccessMarketSource(targetFighter, source, 'campaign').allowed) return campaign;
  const reqTrade = getRequiredTradeScore(
    active.houseId,
    'weapon',
    weaponId,
    active.alignment || 'law_abiding'
  );
  if ((active.rareTradeRoll ?? 9) < reqTrade) return campaign;

  const isBlackMarketDiscountable = source === 'black_market';
  const price = getEffectiveItemCost(campaign, active.id, weapon.cost, isBlackMarketDiscountable);
  if (active.credits < price) return campaign;
  if (targetFighter.weapons.includes(weaponId)) return campaign;
  if (!canRoleEquipWeapon(active.houseId, targetFighter.role, weapon).allowed) return campaign;

  const next = updatePlayerGang(campaign, active.id, (g) => {
    let displacedWeapon: string | null = null;
    const roster = g.roster.map((f) => {
      if (f.id !== fighterId || f.weapons.includes(weaponId)) return f;
      const nextWeapons = [weaponId, ...f.weapons];
      if (nextWeapons.length > 3) {
        displacedWeapon = nextWeapons.pop() || null;
      }
      return {
        ...f,
        weapons: nextWeapons,
        cost: f.cost + weapon.cost - (displacedWeapon ? WEAPON_CATALOG[displacedWeapon]?.cost ?? 0 : 0),
      };
    });
    return {
      ...g,
      credits: g.credits - price,
      roster,
      stashWeapons: displacedWeapon ? [...(g.stashWeapons || []), displacedWeapon] : g.stashWeapons || [],
    };
  });

  saveCampaign(next);
  return next;
}

export function buyArmorForFighter(
  campaign: CampaignState,
  fighterId: string,
  armorId: string
): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  const armor = ARMOR_CATALOG[armorId];
  const fighter = active.roster.find((f) => f.id === fighterId);
  if (!armor || !fighter) return campaign;
  const source = getItemMarketSource(active.houseId, 'armor', armorId);
  if (source === 'restricted') return campaign;
  if (!fighterCanAccessMarketSource(fighter, source, 'campaign').allowed) return campaign;
  const reqTrade = getRequiredTradeScore(
    active.houseId,
    'armor',
    armorId,
    active.alignment || 'law_abiding'
  );
  if ((active.rareTradeRoll ?? 9) < reqTrade) return campaign;

  const price = getEffectiveItemCost(campaign, active.id, armor.cost, source === 'black_market');
  if (active.credits < price) return campaign;

  const next = updatePlayerGang(campaign, active.id, (g) => {
    const roster = g.roster.map((f) => {
      if (f.id !== fighterId) return f;
      return {
        ...f,
        armorId,
        stats: { ...f.stats, sv: Math.min(f.stats.sv, armor.save) },
        cost: f.cost + armor.cost,
      };
    });
    return { ...g, credits: g.credits - price, roster };
  });

  saveCampaign(next);
  return next;
}

export function equipSpyrerRigSetInCampaign(
  campaign: CampaignState,
  fighterId: string,
  rigId: SpyrerRigId,
  choiceWeaponId: string
): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  if (active.houseId !== 'spyrers') return campaign;
  const fighter = active.roster.find((f) => f.id === fighterId);
  const rig = SPYRER_RIG_SETS[rigId];
  if (!fighter || !rig) return campaign;
  const choice = rig.choices.find((c) => c.weaponId === choiceWeaponId) || rig.choices[0];
  const desiredWeapons = [...rig.bundledWeapons, choice.weaponId];
  const desiredWargear = rig.bundledWargear;

  const swapCost =
    fighter.armorId === rig.armorId
      ? fighter.weapons.includes(choice.weaponId)
        ? 0
        : Math.max(15, Math.round((WEAPON_CATALOG[choice.weaponId]?.cost ?? 50) * 0.5))
      : Math.max(25, Math.round((ARMOR_CATALOG[rig.armorId]?.cost ?? 65) * 0.5));
  if (swapCost === 0 || active.credits < swapCost) return campaign;

  const armorSave = ARMOR_CATALOG[rig.armorId]?.save ?? 3;
  const baseRoleSv = HOUSES.spyrers.baseStats[fighter.role].sv;

  const updated = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    credits: g.credits - swapCost,
    roster: g.roster.map((f) => {
      if (f.id !== fighterId) return f;
      const mergedWargear = Array.from(
        new Set([...(f.wargear || []).filter((id) => !['assault_shield', 'photo_goggles', 'grapple_launcher'].includes(id)), ...desiredWargear])
      );
      const hasUndersuit = mergedWargear.includes('armored_undersuit');
      return {
        ...f,
        armorId: rig.armorId,
        weapons: desiredWeapons,
        wargear: mergedWargear,
        stats: {
          ...f.stats,
          sv: Math.max(2, Math.min(baseRoleSv, armorSave) - (hasUndersuit ? 1 : 0)),
        },
        cost: f.cost + swapCost,
      };
    }),
  }));

  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary: `${fighter.name} refitted into ${rig.name} (${choice.label}) for ${swapCost} Cr.`,
        outcome: 'event' as const,
      },
      ...campaign.history,
    ].slice(0, 24),
  };
  saveCampaign(next);
  return next;
}

export function unequipWeaponToStash(
  campaign: CampaignState,
  fighterId: string,
  weaponId: string
): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  const fighter = active.roster.find((f) => f.id === fighterId);
  if (!fighter || fighter.weapons.length <= 1 || !fighter.weapons.includes(weaponId)) return campaign;
  const wCost = WEAPON_CATALOG[weaponId]?.cost ?? 0;

  const next = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    roster: g.roster.map((f) =>
      f.id === fighterId
        ? {
            ...f,
            weapons: f.weapons.filter((w) => w !== weaponId),
            cost: Math.max(20, f.cost - wCost),
          }
        : f
    ),
    stashWeapons: [...(g.stashWeapons || []), weaponId],
  }));

  saveCampaign(next);
  return next;
}

export function equipWeaponFromStash(
  campaign: CampaignState,
  fighterId: string,
  stashIndex: number
): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  const stash = active.stashWeapons || [];
  const weaponId = stash[stashIndex];
  const weapon = weaponId ? WEAPON_CATALOG[weaponId] : undefined;
  const fighter = active.roster.find((f) => f.id === fighterId);
  if (!weapon || !fighter || fighter.weapons.length >= 3) return campaign;
  if (fighter.weapons.includes(weaponId)) return campaign;
  if (!canRoleEquipWeapon(active.houseId, fighter.role, weapon).allowed) return campaign;
  const stashSrc = getItemMarketSource(active.houseId, 'weapon', weaponId);
  if (stashSrc === 'restricted') return campaign;
  if (!fighterCanAccessMarketSource(fighter, stashSrc, 'campaign').allowed) return campaign;

  const next = updatePlayerGang(campaign, active.id, (g) => {
    const nextStash = [...(g.stashWeapons || [])];
    nextStash.splice(stashIndex, 1);
    return {
      ...g,
      stashWeapons: nextStash,
      roster: g.roster.map((f) =>
        f.id === fighterId
          ? { ...f, weapons: [...f.weapons, weaponId], cost: f.cost + weapon.cost }
          : f
      ),
    };
  });

  saveCampaign(next);
  return next;
}

export function sellWeaponFromStash(campaign: CampaignState, stashIndex: number): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  const stash = active.stashWeapons || [];
  const weaponId = stash[stashIndex];
  const weapon = weaponId ? WEAPON_CATALOG[weaponId] : undefined;
  if (!weapon) return campaign;
  const refund = Math.max(5, Math.floor(weapon.cost * 0.5));

  const next = updatePlayerGang(campaign, active.id, (g) => {
    const nextStash = [...(g.stashWeapons || [])];
    nextStash.splice(stashIndex, 1);
    return {
      ...g,
      credits: g.credits + refund,
      stashWeapons: nextStash,
    };
  });

  saveCampaign(next);
  return next;
}

export function recruitNewFighter(
  campaign: CampaignState,
  role: FighterRole,
  customName?: string
): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  const house = HOUSES[active.houseId];
  if (active.roster.length >= 10) return campaign;
  if (role === 'Brute') {
    const currentBrutes = active.roster.filter((f) => f.role === 'Brute').length;
    const maxBrutes = Math.max(1, Math.floor((active.reputation + 4) / 5));
    if (currentBrutes >= maxBrutes) return campaign;
  }

  const discount = role === 'Juve' ? getJuveDiscount(campaign, active.id) : 0;
  const starterWeapon = getStarterWeaponForRole(active.houseId, role);
  const weaponCost = WEAPON_CATALOG[starterWeapon]?.cost ?? 15;
  const totalCost = Math.max(15, house.roleCosts[role] + weaponCost - discount);

  if (active.credits < totalCost) return campaign;

  let newFighter: Fighter;
  if (active.houseId === 'spyrers') {
    const rig = SPYRER_RIG_SETS[getDefaultSpyrerRigForRole(role)];
    const rigWeapons = [...rig.bundledWeapons, rig.choices[0].weaponId];
    newFighter = createFighter(active.houseId, role, rigWeapons, customName, rig.armorId);
    if (rig.bundledWargear.length > 0) {
      newFighter.wargear = [...rig.bundledWargear];
    }
  } else {
    const secondaryWeapon =
      role === 'Brute'
        ? 'servo_claw'
        : starterWeapon === 'fighting_knife'
        ? 'stub_gun'
        : 'fighting_knife';
    const weaponList =
      starterWeapon === secondaryWeapon ? [starterWeapon] : [starterWeapon, secondaryWeapon];
    newFighter = createFighter(active.houseId, role, weaponList, customName);
  }

  const updated = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    credits: g.credits - totalCost,
    roster: [...g.roster, newFighter],
  }));

  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary: `${active.name} recruited ${newFighter.name} (${house.roleTitles[role]}) for ${totalCost} Cr.`,
        outcome: 'event' as const,
      },
      ...campaign.history,
    ].slice(0, 24),
  };

  saveCampaign(next);
  return next;
}

export function spendXpAdvancement(
  campaign: CampaignState,
  fighterId: string,
  stat: 'bs' | 'ws' | 'w' | 'm' | 't'
): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  const xpCost = 6;

  const next = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    roster: g.roster.map((f) => {
      if (f.id !== fighterId || f.xp < xpCost) return f;
      const s = { ...f.stats };
      if (stat === 'bs') s.bs = Math.max(2, s.bs - 1);
      if (stat === 'ws') s.ws = Math.max(2, s.ws - 1);
      if (stat === 'w') s.w = Math.min(4, s.w + 1);
      if (stat === 'm') s.m = Math.min(5, s.m + 1);
      if (stat === 't') s.t = Math.min(5, s.t + 1);
      return {
        ...f,
        xp: f.xp - xpCost,
        advances: f.advances + 1,
        stats: s,
      };
    }),
  }));

  saveCampaign(next);
  return next;
}

export function buySkillWithXp(
  campaign: CampaignState,
  fighterId: string,
  skillId: SkillId
): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  const xpCost = 6;
  const fighter = active.roster.find((f) => f.id === fighterId);
  if (!fighter || fighter.xp < xpCost || fighter.skills.includes(skillId) || !(skillId in SKILL_CATALOG)) {
    return campaign;
  }

  const next = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    roster: g.roster.map((f) =>
      f.id === fighterId
        ? {
            ...f,
            xp: f.xp - xpCost,
            advances: f.advances + 1,
            skills: [...f.skills, skillId],
          }
        : f
    ),
  }));

  saveCampaign(next);
  return next;
}

export function healFighterAtDoc(campaign: CampaignState, fighterId: string): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  const fighter = active.roster.find((f) => f.id === fighterId);
  if (!fighter) return campaign;
  const docCost = getRogueDocCost(campaign, active.id);
  if (active.credits < docCost) return campaign;

  // Back-alley Doc Malpractice: 1-in-6 chance when paying a street Doc (free Camp Rogue Doc / Clinic is safe)
  const malpractice = docCost > 0 && Math.random() < 1 / 6;
  const scar: LastingInjury = {
    id: 'doc_malpractice',
    name: 'Botched Stitch',
    effect: 'Doc Malpractice: -1 Cool from shady back-alley surgery.',
    statPenalty: { cl: 1 },
  };

  const updated = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    credits: g.credits - docCost,
    roster: g.roster.map((f) => {
      if (f.id !== fighterId) return f;
      if (!malpractice) return { ...f, inRecovery: false };
      return {
        ...f,
        inRecovery: false,
        stats: { ...f.stats, cl: Math.min(9, f.stats.cl + 1) },
        injuries: [...f.injuries, scar],
      };
    }),
  }));

  const next: CampaignState = malpractice
    ? {
        ...updated,
        history: [
          {
            cycle: campaign.cycle,
            summary: `DOC MALPRACTICE! Shady sawbones botched ${fighter.name}'s surgery (+Botched Stitch, -1 Cool). Hire a Camp Rogue Doc to avoid risk.`,
            outcome: 'loss' as const,
          },
          ...campaign.history,
        ].slice(0, 24),
      }
    : updated;

  saveCampaign(next);
  return next;
}

export function claimDowntimeMilestone(campaign: CampaignState): CampaignState {
  if (campaign.phase !== 'Downtime' || campaign.downtimeClaimed) return campaign;
  const players = getCampaignPlayers(campaign);
  const maxTurf = Math.max(
    ...players.map((p) => campaign.territories.filter((t) => t.ownerId === p.id).length),
    ...campaign.rivals.map((r) => campaign.territories.filter((t) => t.ownerId === r.id).length)
  );

  const updatedPlayers = players.map((p) => {
    const ownedIds = getGangOwnedTerritoryIds(campaign, p.id);
    const trailingBonus = ownedIds.length < maxTurf ? 50 : 0;
    const payout = 100 + trailingBonus;
    const healedRoster = p.roster.map((f) => ({ ...f, inRecovery: false }));
    // Settlement Alpha bonus: free Juve recruit during Downtime if roster < 10!
    if (ownedIds.includes('settlement_alpha') && healedRoster.length < 10) {
      if (p.houseId === 'spyrers') {
        const rig = SPYRER_RIG_SETS.malcadon;
        const f = createFighter(p.houseId, 'Juve', [...rig.bundledWeapons, rig.choices[0].weaponId], undefined, rig.armorId);
        f.wargear = [...rig.bundledWargear];
        healedRoster.push(f);
      } else {
        healedRoster.push(createFighter(p.houseId, 'Juve', ['stub_gun', 'fighting_knife']));
      }
    }
    return {
      ...p,
      credits: p.credits + payout,
      roster: healedRoster,
    };
  });

  const next = syncActivePlayerToRoot({
    ...campaign,
    players: updatedPlayers,
    phase: 'Takeover',
    downtimeClaimed: true,
    history: [
      {
        cycle: campaign.cycle,
        summary: 'Cycle 4 Downtime completed — All fighters recovered, +100 Cr payout (+50 Cr underdog bonus if trailing), entering Takeover Phase!',
        outcome: 'event' as const,
      },
      ...campaign.history,
    ].slice(0, 24),
  });

  saveCampaign(next);
  return next;
}

export function payRansomForCapturedFighter(
  campaign: CampaignState,
  fighterId: string
): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  const capturedList = active.capturedFighters || [];
  const rec = capturedList.find((c) => c.fighter.id === fighterId);
  if (!rec || active.credits < rec.ransomCost) return campaign;

  const updated = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    credits: g.credits - rec.ransomCost,
    roster: [...g.roster, { ...rec.fighter, inRecovery: false }],
    capturedFighters: (g.capturedFighters || []).filter((c) => c.fighter.id !== fighterId),
  }));

  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary: `${active.name} paid ${rec.ransomCost} Cr ransom to recover ${rec.fighter.name} from ${rec.capturedByName}.`,
        outcome: 'event' as const,
      },
      ...campaign.history,
    ].slice(0, 24),
  };

  saveCampaign(next);
  return next;
}

export function rollRareTradeAction(campaign: CampaignState): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  const scoutCost = 10;
  if (active.credits < scoutCost) return campaign;
  const roll = computeRareTradeRoll(active);

  const updated = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    credits: g.credits - scoutCost,
    rareTradeRoll: roll,
  }));

  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary: `${active.name} sent scouts to the Black Market (Rare Trade ${roll} — unlocks Rare gear up to ${roll}).`,
        outcome: 'event' as const,
      },
      ...campaign.history,
    ].slice(0, 24),
  };
  saveCampaign(next);
  return next;
}

export function buyWargearForFighter(
  campaign: CampaignState,
  fighterId: string,
  wargearId: WargearId
): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  const item = WARGEAR_CATALOG[wargearId];
  const fighter = active.roster.find((f) => f.id === fighterId);
  if (!item || !fighter) return campaign;
  const source = getItemMarketSource(active.houseId, 'wargear', wargearId);
  if (source === 'restricted') return campaign;
  if (!fighterCanAccessMarketSource(fighter, source, 'campaign').allowed) return campaign;
  const reqTrade = getRequiredTradeScore(
    active.houseId,
    'wargear',
    wargearId,
    active.alignment || 'law_abiding'
  );
  if ((active.rareTradeRoll ?? 9) < reqTrade) return campaign;
  if (fighter.wargear?.includes(wargearId)) return campaign;
  const price = getEffectiveItemCost(campaign, active.id, item.cost, source === 'black_market');
  if (active.credits < price) return campaign;

  const next = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    credits: g.credits - price,
    roster: g.roster.map((f) => {
      if (f.id !== fighterId) return f;
      const nextStats = { ...f.stats };
      if (wargearId === 'armored_undersuit') {
        nextStats.sv = Math.max(2, nextStats.sv - 1);
      }
      return {
        ...f,
        wargear: [...(f.wargear || []), wargearId],
        stats: nextStats,
        cost: f.cost + item.cost,
      };
    }),
  }));

  saveCampaign(next);
  return next;
}

export function hireHangerOnOrMerc(campaign: CampaignState, hangerId: HangerOnId): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  const def = HANGERS_ON_CATALOG[hangerId];
  if (!def || active.credits < def.cost) return campaign;

  if (def.kind === 'Hired Gun') {
    if (active.roster.length >= 10) return campaign;
    const isBounty = hangerId === 'bounty_hunter';
    const merc = createFighter(
      active.houseId,
      isBounty ? 'Champion' : 'Ganger',
      isBounty ? ['boltgun', 'power_sword'] : ['autogun', 'stub_gun'],
      isBounty ? 'Bounty Hunter' : 'Hive Scum'
    );
    merc.isMercenary = true;
    merc.cost = def.cost;
    if (isBounty) {
      merc.wargear = ['photo_goggles'];
    }
    const updated = updatePlayerGang(campaign, active.id, (g) => ({
      ...g,
      credits: g.credits - def.cost,
      roster: [...g.roster, merc],
    }));
    const next: CampaignState = {
      ...updated,
      history: [
        {
          cycle: campaign.cycle,
          summary: `${active.name} hired ${def.name} for ${def.cost} Cr.`,
          outcome: 'event' as const,
        },
        ...campaign.history,
      ].slice(0, 24),
    };
    saveCampaign(next);
    return next;
  }

  // Camp Hanger-On (Ammo-Jack, Rogue Doc, Slopper)
  if (active.hangersOn?.includes(hangerId)) return campaign;
  const updated = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    credits: g.credits - def.cost,
    hangersOn: [...(g.hangersOn || []), hangerId],
  }));
  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary: `${active.name} recruited ${def.name} to their camp (${def.summary}).`,
        outcome: 'event' as const,
      },
      ...campaign.history,
    ].slice(0, 24),
  };
  saveCampaign(next);
  return next;
}

export function canPromoteJuve(fighter: Fighter): boolean {
  return fighter.role === 'Juve' && (fighter.advances >= 2 || fighter.xp >= 12);
}

export function promoteJuveToSpecialist(campaign: CampaignState, fighterId: string): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  const fighter = active.roster.find((f) => f.id === fighterId);
  if (!fighter || !canPromoteJuve(fighter)) return campaign;

  const updated = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    roster: g.roster.map((f) =>
      f.id === fighterId
        ? {
            ...f,
            role: 'Specialist' as const,
            stats: {
              ...f.stats,
              bs: Math.max(2, f.stats.bs - 1),
              ws: Math.max(2, f.stats.ws - 1),
            },
            cost: f.cost + 20,
          }
        : f
    ),
  }));

  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary: `${fighter.name} was promoted from Juve to Specialist (+1 BS/WS & Heavy weapon access)!`,
        outcome: 'event' as const,
      },
      ...campaign.history,
    ].slice(0, 24),
  };
  saveCampaign(next);
  return next;
}

export function applyEscherChem(
  campaign: CampaignState,
  fighterId: string,
  chemId: 'night_night' | 'frenzon_mix' | 'bane_venom'
): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  if (active.houseId !== 'escher') return campaign;
  const chem = ESCHER_CHEMS.find((c) => c.id === chemId);
  if (!chem || active.credits < chem.cost) return campaign;

  const next = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    credits: g.credits - chem.cost,
    roster: g.roster.map((f) => (f.id === fighterId ? { ...f, chemElixir: chemId } : f)),
  }));
  saveCampaign(next);
  return next;
}

export function applyGoliathGeneSmith(
  campaign: CampaignState,
  fighterId: string,
  mode: 'natborn' | 'vatborn'
): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  if (active.houseId !== 'goliath') return campaign;
  const fighter = active.roster.find((f) => f.id === fighterId);
  if (!fighter || fighter.geneSmith) return campaign;
  const cost = mode === 'natborn' ? 25 : 20;
  if (active.credits < cost) return campaign;

  const next = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    credits: g.credits - cost,
    roster: g.roster.map((f) => {
      if (f.id !== fighterId) return f;
      const stats = { ...f.stats };
      if (mode === 'natborn') {
        stats.cl = Math.max(3, stats.cl - 1);
        stats.ld = Math.max(3, stats.ld - 1);
        stats.ws = Math.max(2, stats.ws - 1);
      } else {
        stats.t = Math.min(6, stats.t + 1);
        stats.s = Math.min(6, stats.s + 1);
      }
      return { ...f, geneSmith: mode, stats, cost: f.cost + cost };
    }),
  }));
  saveCampaign(next);
  return next;
}

export function canSpyrerEvolve(fighter: Fighter): boolean {
  if (fighter.houseId !== 'spyrers') return false;
  return Math.floor(fighter.kills / 2) > (fighter.rigUpgrades || 0);
}

export function claimSpyrerRigEvolution(
  campaign: CampaignState,
  fighterId: string,
  upgrade: 'w' | 'a' | 'sv'
): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  const fighter = active.roster.find((f) => f.id === fighterId);
  if (!fighter || !canSpyrerEvolve(fighter)) return campaign;

  const updated = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    roster: g.roster.map((f) => {
      if (f.id !== fighterId) return f;
      const stats = { ...f.stats };
      if (upgrade === 'w') stats.w = Math.min(5, stats.w + 1);
      if (upgrade === 'a') stats.a = Math.min(5, stats.a + 1);
      if (upgrade === 'sv') stats.sv = Math.max(2, stats.sv - 1);
      return { ...f, stats, rigUpgrades: (f.rigUpgrades || 0) + 1, cost: f.cost + 25 };
    }),
  }));

  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary: `${fighter.name}'s Spyrer Hunting Rig evolved (+1 ${upgrade.toUpperCase()}) from ${fighter.kills} underhive kills!`,
        outcome: 'event' as const,
      },
      ...campaign.history,
    ].slice(0, 24),
  };
  saveCampaign(next);
  return next;
}

export function toggleGangAlignment(campaign: CampaignState): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  const current = active.alignment || 'law_abiding';
  const goingOutlaw = current === 'law_abiding';
  const pardonCost = goingOutlaw ? 0 : 40;
  if (active.credits < pardonCost) return campaign;

  const updated = updatePlayerGang(campaign, active.id, (g) => {
    const nextGang: CampaignPlayerGang = {
      ...g,
      credits: g.credits - pardonCost,
      alignment: goingOutlaw ? 'outlaw' : 'law_abiding',
    };
    return { ...nextGang, rareTradeRoll: computeRareTradeRoll(nextGang) };
  });

  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary: goingOutlaw
          ? `${active.name} declared OUTLAW! (-15% Rare/Black Market discount & +2 Rare Trade, forfeited Law-Abiding bounties).`
          : `${active.name} paid 40 Cr to petition for Guild Pardon — restored to LAW-ABIDING (+20 Cr victory bounty).`,
        outcome: 'event' as const,
      },
      ...campaign.history,
    ].slice(0, 24),
  };
  saveCampaign(next);
  return next;
}

export function buyExoticBeastForFighter(
  campaign: CampaignState,
  fighterId: string,
  beastId: ExoticBeastId
): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  const beast = EXOTIC_BEASTS[beastId];
  const fighter = active.roster.find((f) => f.id === fighterId);
  if (!beast || !fighter) return campaign;
  if (beast.houses.length > 0 && !beast.houses.includes(active.houseId)) return campaign;
  const source = getItemMarketSource(active.houseId, 'beast', beastId);
  if (source === 'restricted') return campaign;
  if (!fighterCanAccessMarketSource(fighter, source, 'campaign').allowed) return campaign;
  if (fighter.exoticBeast === beastId) return campaign;
  const price = getEffectiveItemCost(campaign, active.id, beast.cost, source === 'black_market');
  if (active.credits < price) return campaign;

  const updated = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    credits: g.credits - price,
    roster: g.roster.map((f) => {
      if (f.id !== fighterId) return f;
      const oldBeastCost = f.exoticBeast ? EXOTIC_BEASTS[f.exoticBeast]?.cost ?? 0 : 0;
      return {
        ...f,
        exoticBeast: beastId,
        cost: f.cost - oldBeastCost + beast.cost,
      };
    }),
  }));

  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary: `${fighter.name} bonded with an Exotic Beast: ${beast.name} (${beast.summary}).`,
        outcome: 'event' as const,
      },
      ...campaign.history,
    ].slice(0, 24),
  };
  saveCampaign(next);
  return next;
}

export function buyAttachmentForFighter(
  campaign: CampaignState,
  fighterId: string,
  attachmentId: WeaponAttachmentId
): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  const att = WEAPON_ATTACHMENTS[attachmentId];
  const fighter = active.roster.find((f) => f.id === fighterId);
  if (!att || !fighter) return campaign;
  if (fighter.attachments?.includes(attachmentId)) return campaign;
  if ((fighter.attachments?.length || 0) >= 2) return campaign;
  const source = getItemMarketSource(active.houseId, 'attachment', attachmentId);
  if (source === 'restricted') return campaign;
  if (!fighterCanAccessMarketSource(fighter, source, 'campaign').allowed) return campaign;
  const reqTrade = getRequiredTradeScore(
    active.houseId,
    'attachment',
    attachmentId,
    active.alignment || 'law_abiding'
  );
  if ((active.rareTradeRoll ?? 9) < reqTrade) return campaign;
  const price = getEffectiveItemCost(campaign, active.id, att.cost, source === 'black_market');
  if (active.credits < price) return campaign;

  const next = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    credits: g.credits - price,
    roster: g.roster.map((f) =>
      f.id === fighterId
        ? {
            ...f,
            attachments: [...(f.attachments || []), attachmentId],
            cost: f.cost + att.cost,
          }
        : f
    ),
  }));
  saveCampaign(next);
  return next;
}

export function installBionicForFighter(
  campaign: CampaignState,
  fighterId: string,
  bionicId: BionicId
): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  const bionic = BIONICS_CATALOG[bionicId];
  const fighter = active.roster.find((f) => f.id === fighterId);
  if (!bionic || !fighter) return campaign;
  if (bionic.houseExclusive && !bionic.houseExclusive.includes(active.houseId)) return campaign;
  const source = getItemMarketSource(active.houseId, 'bionic', bionicId);
  if (source === 'restricted') return campaign;
  if (!fighterCanAccessMarketSource(fighter, source, 'campaign').allowed) return campaign;
  const reqTrade = getRequiredTradeScore(
    active.houseId,
    'bionic',
    bionicId,
    active.alignment || 'law_abiding'
  );
  if ((active.rareTradeRoll ?? 9) < reqTrade) return campaign;
  if (fighter.bionics?.includes(bionicId)) return campaign;
  const price = getEffectiveItemCost(campaign, active.id, bionic.cost, source === 'black_market');
  if (active.credits < price) return campaign;

  let curedInjuryName: string | null = null;
  const updated = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    credits: g.credits - price,
    roster: g.roster.map((f) => {
      if (f.id !== fighterId) return f;
      const nextStats = { ...f.stats };
      const nextInjuries = [...f.injuries];

      // Cure matching lasting injury (or first lasting injury if keyword matches / general cyber)
      let cureIdx = -1;
      if (bionic.curesKeyword) {
        const kw = bionic.curesKeyword.toLowerCase();
        cureIdx = nextInjuries.findIndex(
          (inj) => inj.name.toLowerCase().includes(kw) || inj.id.toLowerCase().includes(kw)
        );
      }
      if (cureIdx < 0 && nextInjuries.length > 0) {
        cureIdx = nextInjuries.findIndex((inj) => inj.id !== 'out_cold');
      }
      if (cureIdx >= 0) {
        const cured = nextInjuries[cureIdx];
        curedInjuryName = cured.name;
        if (cured.statPenalty) {
          if (cured.statPenalty.ws) nextStats.ws = Math.max(2, nextStats.ws - cured.statPenalty.ws);
          if (cured.statPenalty.bs) nextStats.bs = Math.max(2, nextStats.bs - cured.statPenalty.bs);
          if (cured.statPenalty.cl) nextStats.cl = Math.max(3, nextStats.cl - cured.statPenalty.cl);
        }
        nextInjuries.splice(cureIdx, 1);
      }

      return {
        ...f,
        bionics: [...(f.bionics || []), bionicId],
        injuries: nextInjuries,
        inRecovery: false,
        stats: nextStats,
        cost: f.cost + bionic.cost,
      };
    }),
  }));

  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary: `${fighter.name} installed ${bionic.name}${curedInjuryName ? ` (cured ${curedInjuryName}!)` : ''}.`,
        outcome: 'event' as const,
      },
      ...campaign.history,
    ].slice(0, 24),
  };
  saveCampaign(next);
  return next;
}

export function assignOrlockLegendaryName(
  campaign: CampaignState,
  fighterId: string,
  nameId: LegendaryNameId
): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  if (active.houseId !== 'orlock') return campaign;
  const fighter = active.roster.find((f) => f.id === fighterId);
  const def = LEGENDARY_NAMES[nameId];
  if (!fighter || !def) return campaign;
  if (fighter.role !== 'Leader' && fighter.role !== 'Champion') return campaign;
  if (fighter.legendaryName === nameId) return campaign;
  if (active.credits < def.cost) return campaign;

  const updated = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    credits: g.credits - def.cost,
    roster: g.roster.map((f) =>
      f.id === fighterId
        ? {
            ...f,
            legendaryName: nameId,
            cost: f.cost + def.cost,
          }
        : f
    ),
  }));

  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary: `${fighter.name} earned the Orlock Legendary Name "${def.name}" (${def.perk}).`,
        outcome: 'event' as const,
      },
      ...campaign.history,
    ].slice(0, 24),
  };
  saveCampaign(next);
  return next;
}

export function grantGenestealerThirdArm(campaign: CampaignState, fighterId: string): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  if (active.houseId !== 'genestealer') return campaign;
  const fighter = active.roster.find((f) => f.id === fighterId);
  const cost = 20;
  if (!fighter || fighter.thirdArm || active.credits < cost) return campaign;

  const updated = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    credits: g.credits - cost,
    roster: g.roster.map((f) =>
      f.id === fighterId ? { ...f, thirdArm: true, cost: f.cost + cost } : f
    ),
  }));

  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary: `${fighter.name} mutated an Extra Third Arm (+1 Melee Attack & ignores Unwieldy)!`,
        outcome: 'event' as const,
      },
      ...campaign.history,
    ].slice(0, 24),
  };
  saveCampaign(next);
  return next;
}

export function setSquatAncestry(campaign: CampaignState, ancestryId: SquatAncestryId): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  if (active.houseId !== 'squats' || !(ancestryId in SQUAT_ANCESTRIES)) return campaign;
  const def = SQUAT_ANCESTRIES[ancestryId];

  const updated = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    squatAncestry: ancestryId,
  }));
  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary: `${active.name} pledged to Squat Charter: ${def.name} (${def.summary}).`,
        outcome: 'event' as const,
      },
      ...campaign.history,
    ].slice(0, 24),
  };
  saveCampaign(next);
  return next;
}

export function triggerCorpseGrinderFeast(campaign: CampaignState): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  if (active.houseId !== 'corpsegrinder') return campaign;
  if ((active.meatStash || 0) < 2 || active.bloodFeastReady) return campaign;

  const updated = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    meatStash: Math.max(0, (g.meatStash || 0) - 2),
    bloodFeastReady: true,
  }));

  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary: `${active.name} held a BLOOD FEAST! All fighters gain +1 S and +1 Melee Attack in the next battle!`,
        outcome: 'event' as const,
      },
      ...campaign.history,
    ].slice(0, 24),
  };
  saveCampaign(next);
  return next;
}

export function exportActiveCampaignGangToSaved(campaign: CampaignState): SavedGang {
  const active = getActiveCampaignPlayer(campaign);
  const now = Date.now();
  const saved: SavedGang = {
    id: `gang_camp_${active.id}_${now}`,
    name: `${active.name} (Cycle ${campaign.cycle})`,
    houseId: active.houseId,
    fighters: cloneRosterForBattle(active.roster),
    budgetCredits: 0,
    createdAt: now,
    updatedAt: now,
  };
  upsertSavedGang(saved);
  return saved;
}
