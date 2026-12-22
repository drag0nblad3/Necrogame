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
  ABHUMAN_LINEAGES,
  ALLIANCE_CATEGORY_META,
  BRUTE_VARIANTS,
  CAMPAIGN_MODES,
  CHAOS_PATRONS,
  DRAMATIS_PERSONAE,
  FIGHTER_VARIANTS,
  getAbhumanLineageCostDelta,
  getDefaultBruteForHouse,
  GUILD_ALLIANCES,
  HouseFavourResult,
  OUTCAST_ARCHETYPES,
  rollHouseFavoursTable,
  SUB_PLOTS,
  VENATOR_LEGACIES,
} from '../data/expansionContent';
import {
  applyGeneSmithStats,
  formatGeneSmithLabel,
  GENE_SMITH_ORIGINS,
  GENE_SMITH_UPGRADES,
  getGeneSmithCostDelta,
  hasGeneSmithUpgrade,
} from '../data/geneSmithing';
import {
  AbhumanLineageId,
  BattleAward,
  BionicId,
  BruteVariantId,
  CampaignMode,
  CampaignPlayerGang,
  CampaignState,
  CapturedFighterRecord,
  ChaosPatronId,
  DramatisPersonaeId,
  EquipmentSource,
  ExoticBeastId,
  Fighter,
  FighterRivalry,
  FighterRole,
  FighterVariantId,
  GeneSmithOriginId,
  GeneSmithUpgradeId,
  GuildAllianceId,
  HangerOnId,
  HouseId,
  LastingInjury,
  LegendaryNameId,
  OutcastArchetypeId,
  PlayMode,
  PostBattleGangSummary,
  PostBattleReport,
  PriceBreakdown,
  PriceModifierReason,
  RivalGang,
  SavedGang,
  SkillId,
  SkirmishState,
  SquatAncestryId,
  Territory,
  WargearId,
  WeaponAttachmentId,
  WeaponTrait,
} from '../types/game';
import { cloneRosterForBattle, upsertSavedGang } from './customGangs';

const STORAGE_KEY = 'underhive_dominion_campaign_v1';

interface D66InjuryEntry {
  min: number;
  max: number;
  injury: LastingInjury;
}

export const D66_LASTING_INJURY_TABLE: D66InjuryEntry[] = [
  {
    min: 11,
    max: 11,
    injury: {
      id: 'lesson_learned',
      name: 'Lesson Learned',
      d66Range: '11',
      effect: 'Survived and learned from the ordeal (+2 XP, full recovery).',
      xpBonus: 2,
    },
  },
  {
    min: 12,
    max: 26,
    injury: {
      id: 'out_cold',
      name: 'Out Cold',
      d66Range: '12–26',
      effect: 'Full recovery — no lasting harm.',
    },
  },
  {
    min: 31,
    max: 42,
    injury: {
      id: 'convalescence',
      name: 'Convalescence',
      d66Range: '31–42',
      effect: 'Battered & bruised — misses next skirmish in Recovery.',
      inRecovery: true,
    },
  },
  {
    min: 43,
    max: 45,
    injury: {
      id: 'old_battle_wound',
      name: 'Old Battle Wound',
      d66Range: '43–45',
      effect: 'Nagging trauma — enters Recovery before next battle.',
      inRecovery: true,
    },
  },
  {
    min: 46,
    max: 46,
    injury: {
      id: 'impressive_scars',
      name: 'Impressive Scars',
      d66Range: '46',
      effect: 'Survived a brutal blow (+1 Cool bonus, full recovery).',
      statPenalty: { cl: -1 },
    },
  },
  {
    min: 51,
    max: 51,
    injury: {
      id: 'partially_deafened',
      name: 'Partially Deafened',
      d66Range: '51',
      effect: 'Ringing ears — -1 Leadership penalty & enters Recovery.',
      statPenalty: { ld: 1 },
      inRecovery: true,
    },
  },
  {
    min: 52,
    max: 52,
    injury: {
      id: 'humiliated',
      name: 'Humiliated',
      d66Range: '52',
      effect: 'Shaken pride — -1 Cool penalty & enters Recovery.',
      statPenalty: { cl: 1 },
      inRecovery: true,
    },
  },
  {
    min: 53,
    max: 53,
    injury: {
      id: 'eye_injury',
      name: 'Eye Injury',
      d66Range: '53',
      effect: 'Damaged optic — -1 Ballistic Skill & enters Recovery.',
      statPenalty: { bs: 1 },
      inRecovery: true,
    },
  },
  {
    min: 54,
    max: 54,
    injury: {
      id: 'hand_injury',
      name: 'Hand Injury',
      d66Range: '54',
      effect: 'Mangled grip — -1 Weapon Skill & enters Recovery.',
      statPenalty: { ws: 1 },
      inRecovery: true,
    },
  },
  {
    min: 55,
    max: 55,
    injury: {
      id: 'hobbled',
      name: 'Hobbled',
      d66Range: '55',
      effect: 'Shattered knee — -1 Movement & enters Recovery.',
      statPenalty: { m: -1 },
      inRecovery: true,
    },
  },
  {
    min: 56,
    max: 56,
    injury: {
      id: 'spinal_injury',
      name: 'Spinal Injury',
      d66Range: '56',
      effect: 'Cracked vertebrae — -1 Strength & enters Recovery.',
      statPenalty: { s: -1 },
      inRecovery: true,
    },
  },
  {
    min: 61,
    max: 61,
    injury: {
      id: 'enfeebled',
      name: 'Enfeebled',
      d66Range: '61',
      effect: 'Weakened frame — -1 Toughness & enters Recovery.',
      statPenalty: { t: -1 },
      inRecovery: true,
    },
  },
  {
    min: 62,
    max: 62,
    injury: {
      id: 'head_injury',
      name: 'Head Injury',
      d66Range: '62',
      effect: 'Severe concussion — -1 Initiative & enters Recovery.',
      statPenalty: { i: 1 },
      inRecovery: true,
    },
  },
  {
    min: 63,
    max: 63,
    injury: {
      id: 'bitter_enmity',
      name: 'Bitter Enmity',
      d66Range: '63',
      effect: 'Swore vengeance against the rival gang (+1 Cool, full recovery).',
      statPenalty: { cl: -1 },
      bitterEnmity: true,
    },
  },
  {
    min: 64,
    max: 65,
    injury: {
      id: 'critical_injury',
      name: 'Critical Injury',
      d66Range: '64–65',
      effect: 'Life-threatening trauma — pay Medical Escort to stabilize or fighter will succumb!',
      inRecovery: true,
      criticalInjury: true,
    },
  },
  {
    min: 66,
    max: 66,
    injury: {
      id: 'memorable_death',
      name: 'Memorable Death',
      d66Range: '66',
      effect: 'Slain outright in the underhive — gear salvaged to Gang Stash.',
      memorableDeath: true,
    },
  },
];

function rollD66LastingInjury(): LastingInjury {
  const tens = Math.floor(Math.random() * 6) + 1;
  const ones = Math.floor(Math.random() * 6) + 1;
  const roll = tens * 10 + ones;
  const entry =
    D66_LASTING_INJURY_TABLE.find((e) => roll >= e.min && roll <= e.max) ||
    D66_LASTING_INJURY_TABLE[1];
  return {
    ...entry.injury,
    d66Roll: roll,
  };
}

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
      capturedFighters: campaign.capturedFighters || [],
      enemyCaptives: campaign.enemyCaptives || [],
      alignment: campaign.alignment || 'law_abiding',
      meatStash: campaign.meatStash ?? 0,
      bloodFeastReady: campaign.bloodFeastReady ?? false,
      squatAncestry: campaign.squatAncestry ?? (campaign.houseId === 'squats' ? 'vartijan' : undefined),
      guildAlliance: campaign.guildAlliance ?? null,
      hiredDramatis: campaign.hiredDramatis ?? null,
      chaosPatron: campaign.chaosPatron ?? (campaign.houseId === 'chaos_helot' ? 'khorne' : null),
      darkRitualActive: campaign.darkRitualActive ?? false,
      venatorLegacy: campaign.venatorLegacy ?? (campaign.houseId === 'venators' ? 'orlock' : null),
      outcastArchetype: campaign.outcastArchetype ?? (campaign.houseId === 'outcasts' ? 'survivor' : null),
      houseFavoursUsedCycle: campaign.houseFavoursUsedCycle ?? 0,
      dataCrystals: campaign.dataCrystals ?? 0,
      postBattleActionsUsed: campaign.postBattleActionsUsed || {},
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
    enemyCaptives: active.enemyCaptives || [],
    rareTradeRoll: active.rareTradeRoll ?? campaign.rareTradeRoll ?? 9,
    hangersOn: active.hangersOn || campaign.hangersOn || [],
    campaignMode: campaign.campaignMode || 'dominion',
    underhellsThreat: campaign.underhellsThreat ?? (campaign.campaignMode === 'underhells' ? 1 : 0),
    alignment:
      active.alignment ||
      (active.houseId === 'chaos_helot' || active.houseId === 'outcasts' ? 'outlaw' : 'law_abiding'),
    meatStash: active.meatStash ?? 0,
    bloodFeastReady: active.bloodFeastReady ?? false,
    squatAncestry: active.squatAncestry ?? (active.houseId === 'squats' ? 'vartijan' : undefined),
    guildAlliance: active.guildAlliance ?? null,
    hiredDramatis: active.hiredDramatis ?? null,
    chaosPatron: active.chaosPatron ?? (active.houseId === 'chaos_helot' ? 'khorne' : null),
    darkRitualActive: active.darkRitualActive ?? false,
    venatorLegacy: active.venatorLegacy ?? (active.houseId === 'venators' ? 'orlock' : null),
    outcastArchetype: active.outcastArchetype ?? (active.houseId === 'outcasts' ? 'survivor' : null),
    houseFavoursUsedCycle: active.houseFavoursUsedCycle ?? 0,
    dataCrystals: active.dataCrystals ?? 0,
    postBattleActionsUsed: active.postBattleActionsUsed || {},
  };
}

export interface PostBattleOfficerSlot {
  fighter: Fighter;
  status: 'ready' | 'used' | 'unavailable';
  actionLabel?: string;
  unavailableReason?: string;
}

export function getPostBattleOfficerSlots(gang: CampaignPlayerGang): {
  officers: PostBattleOfficerSlot[];
  readyOfficers: Fighter[];
  totalEligible: number;
  remaining: number;
} {
  const usedMap = gang.postBattleActionsUsed || {};
  const officers: PostBattleOfficerSlot[] = gang.roster
    .filter((f) => f.role === 'Leader' || f.role === 'Champion')
    .sort((a, b) => (a.role === 'Leader' ? -1 : b.role === 'Leader' ? 1 : 0))
    .map((fighter) => {
      if (fighter.criticalInjury) {
        return { fighter, status: 'unavailable', unavailableReason: 'Critical Injury' };
      }
      if (fighter.inRecovery) {
        return { fighter, status: 'unavailable', unavailableReason: 'In Recovery' };
      }
      const actionLabel = usedMap[fighter.id];
      if (actionLabel) {
        return { fighter, status: 'used', actionLabel };
      }
      return { fighter, status: 'ready' };
    });

  const readyOfficers = officers
    .filter((o) => o.status === 'ready')
    .map((o) => o.fighter)
    .sort((a, b) => (a.role === 'Champion' && b.role === 'Leader' ? -1 : a.role === 'Leader' && b.role === 'Champion' ? 1 : 0));

  const totalEligible = officers.filter((o) => o.status !== 'unavailable').length;
  return {
    officers,
    readyOfficers,
    totalEligible,
    remaining: readyOfficers.length,
  };
}

function resolveOfficerForPostBattleAction(
  gang: CampaignPlayerGang,
  officerId?: string
): Fighter | null {
  const { readyOfficers } = getPostBattleOfficerSlots(gang);
  if (readyOfficers.length === 0) return null;
  if (officerId) {
    const chosen = readyOfficers.find((f) => f.id === officerId);
    if (chosen) return chosen;
  }
  return readyOfficers[0];
}

// --- ACTIVE TERRITORY BOON & HANGER-ON QUERIES ---

export function getGangOwnedTerritoryIds(campaign: CampaignState, gangId: string): string[] {
  return campaign.territories.filter((t) => t.ownerId === gangId).map((t) => t.id);
}

export interface ItemPriceContext {
  source: EquipmentSource;
  category: 'weapon' | 'armor' | 'wargear' | 'attachment' | 'beast' | 'bionic';
  itemId?: string;
  weaponTraits?: WeaponTrait[];
}

export interface RecruitPriceOptions {
  abhumanLineage?: AbhumanLineageId;
  bruteVariantId?: BruteVariantId;
  fighterVariantId?: FighterVariantId;
  geneSmith?: GeneSmithOriginId;
  geneSmithUpgrades?: GeneSmithUpgradeId[];
  thirdArm?: boolean;
  legendaryName?: LegendaryNameId;
}

export function getTradingPostDiscount(campaign: CampaignState, gangId: string): number {
  const owned = getGangOwnedTerritoryIds(campaign, gangId);
  const gang = getCampaignPlayers(campaign).find((p) => p.id === gangId);
  let disc = owned.includes('guilder_toll') ? 0.15 : 0;
  if (gang?.guildAlliance && !gang.guildAlliance.brokePact && gang.guildAlliance.guildId === 'coin_guild') {
    disc = Math.min(0.35, disc + 0.15);
  }
  if (
    gang?.roster.some(
      (f) => !f.inRecovery && (f.skills.includes('savvy_trader') || hasGeneSmithUpgrade(f, 'guild_taught_savant'))
    )
  ) {
    disc = Math.min(0.35, disc + 0.15);
  }
  if (gang?.hangersOn?.includes('bullet_merchant')) {
    disc = Math.min(0.35, disc + 0.1);
  }
  if (gang?.hangersOn?.includes('heretek')) {
    disc = Math.min(0.35, disc + 0.05);
  }
  return disc;
}

export function computeItemPriceBreakdown(
  campaign: CampaignState,
  gangId: string,
  baseCost: number,
  context: ItemPriceContext
): PriceBreakdown {
  if (baseCost <= 0) {
    return {
      baseCost: 0,
      finalCost: 0,
      totalSaved: 0,
      percentOff: 0,
      hasDiscount: false,
      reasons: [],
    };
  }

  const gang = getCampaignPlayers(campaign).find((p) => p.id === gangId);
  const owned = getGangOwnedTerritoryIds(campaign, gangId);
  const activeGuild = gang?.guildAlliance && !gang.guildAlliance.brokePact ? gang.guildAlliance.guildId : null;
  const isBlackMarket = context.source === 'black_market';

  const reasons: PriceModifierReason[] = [];
  let rawPoolPct = 0;

  if (owned.includes('guilder_toll')) {
    rawPoolPct += 0.15;
    reasons.push({
      label: 'Guilder Toll Crossing',
      effect: '-15%',
      detail: 'Controlled territory lowers market equipment prices.',
    });
  }

  if (activeGuild === 'coin_guild') {
    rawPoolPct += 0.15;
    reasons.push({
      label: 'Mercator Gelt (Coin Guild)',
      effect: '-15%',
      detail: 'Active Guild Alliance grants merchant-tier discounts.',
    });
  }

  const savvyFighter = gang?.roster.find(
    (f) => !f.inRecovery && (f.skills.includes('savvy_trader') || hasGeneSmithUpgrade(f, 'guild_taught_savant'))
  );
  if (savvyFighter) {
    const isSavant = !savvyFighter.skills.includes('savvy_trader');
    rawPoolPct += 0.15;
    reasons.push({
      label: isSavant ? `Guild-Taught Savant (${savvyFighter.name})` : `Savvy Trader (${savvyFighter.name})`,
      effect: '-15%',
      detail: 'Standing fighter haggles down equipment purchase costs.',
    });
  }

  if (gang?.hangersOn?.includes('bullet_merchant')) {
    if (context.category === 'attachment') {
      rawPoolPct += 0.2;
      reasons.push({
        label: 'Bullet Merchant',
        effect: '-20%',
        detail: 'Hanger-on discounts Weapon Attachments & Special Ammo by 20%.',
      });
    } else {
      rawPoolPct += 0.1;
      reasons.push({
        label: 'Bullet Merchant',
        effect: '-10%',
        detail: 'Hanger-on ordnance broker reduces general gear by 10%.',
      });
    }
  }

  if (gang?.hangersOn?.includes('heretek')) {
    if (context.category === 'bionic') {
      rawPoolPct += 0.15;
      reasons.push({
        label: 'Rogue Heretek',
        effect: '-15%',
        detail: 'Hanger-on cuts Bionics & Cyberteknika installation by 15%.',
      });
    } else {
      rawPoolPct += 0.05;
      reasons.push({
        label: 'Rogue Heretek',
        effect: '-5%',
        detail: 'Hanger-on archeotech salvage lowers general market cost.',
      });
    }
  }

  if (isBlackMarket && gang?.alignment === 'outlaw') {
    rawPoolPct += 0.15;
    reasons.push({
      label: 'Outlaw Alignment',
      effect: '-15%',
      detail: 'Outlaw gangs buy Black Market contraband at 15% off.',
    });
  }

  if (isBlackMarket && gang?.hangersOn?.includes('scabber')) {
    rawPoolPct += 0.15;
    reasons.push({
      label: 'Scabber Hanger-on',
      effect: '-15%',
      detail: 'Black Market fence lowers contraband pricing.',
    });
  }

  if (isBlackMarket && activeGuild === 'cold_traders') {
    rawPoolPct += 0.2;
    reasons.push({
      label: 'Cold Traders Alliance',
      effect: '-20%',
      detail: 'Smuggler cabal discounts Black Market goods.',
    });
  }

  if (isBlackMarket && campaign.campaignMode === 'law_and_misrule') {
    rawPoolPct += 0.1;
    reasons.push({
      label: 'Law & Misrule Black Market',
      effect: '-10%',
      detail: 'Campaign rule lowers Black Market contraband costs.',
    });
  }

  const poolCap = isBlackMarket ? 0.4 : 0.35;
  const effectivePoolPct = Math.min(poolCap, rawPoolPct);
  const capApplied =
    rawPoolPct > poolCap + 0.001
      ? `General market discount capped at ${Math.round(poolCap * 100)}% (combined ${Math.round(rawPoolPct * 100)}%)`
      : undefined;

  let price = Math.max(5, Math.round(baseCost * (1 - effectivePoolPct)));

  // Specialized Guild / Noble House category pacts
  if (
    activeGuild === 'promethium_guild' &&
    context.category === 'weapon' &&
    context.weaponTraits?.includes('Blaze')
  ) {
    price = Math.max(5, Math.round(price * 0.75));
    reasons.push({
      label: 'Promethium Guild',
      effect: '-25%',
      detail: 'Allied fuel guild cuts Blaze & flamer weapon prices.',
    });
  }

  const isCarapaceArmor =
    context.category === 'armor' && Boolean(context.itemId?.toLowerCase().includes('carapace'));
  const isBoltWeapon =
    context.category === 'weapon' &&
    Boolean(
      context.itemId?.toLowerCase().includes('bolt') ||
        (context.itemId && WEAPON_CATALOG[context.itemId]?.name.toLowerCase().includes('bolt'))
    );
  if (activeGuild === 'house_greim' && (isCarapaceArmor || isBoltWeapon)) {
    price = Math.max(5, Math.round(price * 0.85));
    reasons.push({
      label: 'House Greim Pact',
      effect: '-15%',
      detail: 'Noble military patronage discounts Carapace Armor & Bolt weapons.',
    });
  }

  if (
    activeGuild === 'narco_lords' &&
    context.category === 'wargear' &&
    context.itemId === 'stimm_slug'
  ) {
    price = Math.max(5, Math.round(price * 0.5));
    reasons.push({
      label: 'Narco Lords Pact',
      effect: '-50%',
      detail: 'Chems syndicate supplies Stimm-Slugs at half price.',
    });
  }

  if (activeGuild === 'water_guild' && context.category === 'bionic') {
    price = Math.max(5, price - 15);
    reasons.push({
      label: 'Water Guild Alliance',
      effect: '-15 Cr',
      detail: 'Nautican med-techs discount Bionics & Cyberteknika by 15 Cr.',
    });
  }

  const finalCost = Math.min(baseCost, Math.max(5, price));
  const totalSaved = Math.max(0, baseCost - finalCost);
  const percentOff = baseCost > 0 && totalSaved > 0 ? Math.round((totalSaved / baseCost) * 100) : 0;

  return {
    baseCost,
    finalCost,
    totalSaved,
    percentOff,
    hasDiscount: totalSaved > 0,
    reasons,
    ...(capApplied ? { capApplied } : {}),
  };
}

export function getEffectiveItemCost(
  campaign: CampaignState,
  gangId: string,
  baseCost: number,
  isRareOrBlackMarket = false
): number {
  return computeItemPriceBreakdown(campaign, gangId, baseCost, {
    source: isRareOrBlackMarket ? 'black_market' : 'trading_post',
    category: 'weapon',
  }).finalCost;
}

export function computeChemPriceBreakdown(
  campaign: CampaignState,
  gangId: string,
  chemId: 'night_night' | 'frenzon_mix' | 'bane_venom' | 'acidic_blood' | 'icrotic_slime'
): PriceBreakdown {
  const chem = ESCHER_CHEMS.find((c) => c.id === chemId);
  if (!chem) {
    return { baseCost: 0, finalCost: 0, totalSaved: 0, percentOff: 0, hasDiscount: false, reasons: [] };
  }
  const gang = getCampaignPlayers(campaign).find((p) => p.id === gangId);
  if (gang?.hangersOn?.includes('chymist')) {
    const finalCost = Math.max(5, Math.round(chem.cost * 0.5));
    const totalSaved = Math.max(0, chem.cost - finalCost);
    return {
      baseCost: chem.cost,
      finalCost,
      totalSaved,
      percentOff: chem.cost > 0 ? Math.round((totalSaved / chem.cost) * 100) : 0,
      hasDiscount: finalCost < chem.cost,
      reasons: [
        {
          label: 'Clan Chymist',
          effect: '-50%',
          detail: 'Escher Hanger-on halves Chem-Alchemy Elixir synthesis cost.',
        },
      ],
    };
  }
  return {
    baseCost: chem.cost,
    finalCost: chem.cost,
    totalSaved: 0,
    percentOff: 0,
    hasDiscount: false,
    reasons: [],
  };
}

export function computeMedicalPriceBreakdown(
  campaign: CampaignState,
  gangId: string,
  baseCost = 30
): PriceBreakdown {
  const gang = getCampaignPlayers(campaign).find((p) => p.id === gangId);
  const owned = getGangOwnedTerritoryIds(campaign, gangId);
  const activeGuild = gang?.guildAlliance && !gang.guildAlliance.brokePact ? gang.guildAlliance.guildId : null;
  const reasons: PriceModifierReason[] = [];

  if (owned.includes('rogue_doc')) {
    reasons.push({
      label: 'Rogue Doc Clinic (Territory)',
      effect: 'Free',
      detail: 'Controlled clinic treats recovering fighters at no cost.',
    });
  }
  if (gang?.hangersOn?.includes('rogue_doc')) {
    reasons.push({
      label: 'Camp Rogue Doc (Hanger-on)',
      effect: 'Free',
      detail: 'Attached gang sawbones treats injured fighters for free.',
    });
  }
  if (activeGuild === 'water_guild') {
    reasons.push({
      label: 'Water Guild Alliance',
      effect: 'Free',
      detail: 'Allied guild med-bay waives Rogue Doc treatment fees.',
    });
  }
  if (activeGuild === 'house_koiron') {
    reasons.push({
      label: "House Ko'iron Pact",
      effect: 'Free',
      detail: 'Noble House chirurgeons provide free medical treatment.',
    });
  }
  if (reasons.length > 0) {
    return {
      baseCost,
      finalCost: 0,
      totalSaved: baseCost,
      percentOff: baseCost > 0 ? 100 : 0,
      hasDiscount: baseCost > 0,
      reasons,
    };
  }

  let flatOff = 0;
  if (owned.includes('chem_pit')) {
    flatOff += 15;
    reasons.push({
      label: 'Chem Pit Territory',
      effect: '-15 Cr',
      detail: 'Local stimms and chems halve street Doc fees.',
    });
  }

  const medFighter = gang?.roster.find(
    (f) => !f.inRecovery && (f.skills.includes('medicae') || f.wargear?.includes('medicae_kit'))
  );
  if (medFighter) {
    flatOff += 15;
    reasons.push({
      label: medFighter.skills.includes('medicae')
        ? `Medicae Skill (${medFighter.name})`
        : `Medicae Kit (${medFighter.name})`,
      effect: '-15 Cr',
      detail: 'Field triage cuts medical treatment costs by 15 Cr.',
    });
  }

  const finalCost = Math.max(0, baseCost - flatOff);
  const totalSaved = Math.max(0, baseCost - finalCost);
  return {
    baseCost,
    finalCost,
    totalSaved,
    percentOff: baseCost > 0 && totalSaved > 0 ? Math.round((totalSaved / baseCost) * 100) : 0,
    hasDiscount: finalCost < baseCost,
    reasons,
  };
}

export function getRogueDocCost(campaign: CampaignState, gangId: string): number {
  return computeMedicalPriceBreakdown(campaign, gangId).finalCost;
}

export function getJuveDiscount(campaign: CampaignState, gangId: string): number {
  const owned = getGangOwnedTerritoryIds(campaign, gangId);
  const gang = getCampaignPlayers(campaign).find((p) => p.id === gangId);
  let disc = owned.includes('settlement_alpha') ? 10 : 0;
  if (gang?.hangersOn?.includes('agitator')) disc += 10;
  return disc;
}

export function computeRecruitPriceBreakdown(
  campaign: CampaignState,
  gangId: string,
  role: FighterRole,
  options?: RecruitPriceOptions
): PriceBreakdown {
  const gang = getCampaignPlayers(campaign).find((p) => p.id === gangId);
  if (!gang) {
    return { baseCost: 0, finalCost: 0, totalSaved: 0, percentOff: 0, hasDiscount: false, reasons: [] };
  }
  const house = HOUSES[gang.houseId];
  const variantDef = options?.fighterVariantId ? FIGHTER_VARIANTS[options.fighterVariantId] : null;
  const effectiveRole: FighterRole = variantDef ? variantDef.role : role;
  const effectiveBruteVariant: BruteVariantId | undefined =
    effectiveRole === 'Brute'
      ? options?.bruteVariantId || getDefaultBruteForHouse(gang.houseId)
      : undefined;
  const bruteDef = effectiveBruteVariant ? BRUTE_VARIANTS[effectiveBruteVariant] : null;
  const effectiveLineage: AbhumanLineageId | undefined =
    gang.houseId === 'venators'
      ? options?.abhumanLineage || (effectiveRole === 'Brute' ? 'ogryn' : 'human')
      : undefined;

  const baseBodyCost = variantDef
    ? variantDef.cost
    : bruteDef
    ? bruteDef.cost
    : house.roleCosts[effectiveRole];

  const starterWeapon = getStarterWeaponForRole(gang.houseId, effectiveRole);
  const weaponCost = variantDef
    ? variantDef.defaultWeapons.reduce((s, id) => s + (WEAPON_CATALOG[id]?.cost ?? 0), 0)
    : bruteDef
    ? bruteDef.defaultWeapons.reduce((s, id) => s + (WEAPON_CATALOG[id]?.cost ?? 0), 0)
    : WEAPON_CATALOG[starterWeapon]?.cost ?? 15;

  const reasons: PriceModifierReason[] = [];
  let additions = 0;
  let discounts = 0;

  const lineageDelta = effectiveLineage
    ? getAbhumanLineageCostDelta(effectiveLineage, effectiveRole)
    : 0;
  if (lineageDelta > 0) {
    additions += lineageDelta;
  } else if (lineageDelta < 0 && effectiveLineage) {
    discounts += Math.abs(lineageDelta);
    reasons.push({
      label: `${ABHUMAN_LINEAGES[effectiveLineage].name} Lineage`,
      effect: `${lineageDelta} Cr`,
      detail: 'Smaller abhuman physique reduces base Venator hire cost.',
    });
  }

  if (gang.houseId === 'goliath' && options?.geneSmith) {
    const origin = GENE_SMITH_ORIGINS[options.geneSmith];
    if (origin.baseCost > 0) additions += origin.baseCost;
    for (const uid of options.geneSmithUpgrades || []) {
      const upg = GENE_SMITH_UPGRADES[uid];
      if (!upg || upg.origin !== options.geneSmith) continue;
      if (upg.costDelta > 0) {
        additions += upg.costDelta;
      } else if (upg.costDelta < 0) {
        discounts += Math.abs(upg.costDelta);
        reasons.push({
          label: `Vatborn Flaw: ${upg.name}`,
          effect: `${upg.costDelta} Cr`,
          detail: `${upg.statTag} — lowers fighter hire cost.`,
        });
      }
    }
  }

  if (gang.houseId === 'genestealer' && options?.thirdArm) {
    additions += 20;
  }

  if (
    gang.houseId === 'orlock' &&
    (effectiveRole === 'Champion' || effectiveRole === 'Leader') &&
    options?.legendaryName &&
    LEGENDARY_NAMES[options.legendaryName]
  ) {
    additions += LEGENDARY_NAMES[options.legendaryName].cost;
  }

  const eligibleForJuveDiscount =
    effectiveRole === 'Juve' || (gang.houseId === 'outcasts' && effectiveRole === 'Ganger');
  if (eligibleForJuveDiscount) {
    const owned = getGangOwnedTerritoryIds(campaign, gangId);
    if (owned.includes('settlement_alpha')) {
      discounts += 10;
      reasons.push({
        label: 'Settlement Alpha Territory',
        effect: '-10 Cr',
        detail: 'Controlled settlement draws cheap Juve & Scum recruits.',
      });
    }
    if (gang.hangersOn?.includes('agitator')) {
      discounts += 10;
      reasons.push({
        label: 'Agitator Hanger-on',
        effect: '-10 Cr',
        detail: 'Rabble-rouser reduces Juve & Scum hiring cost by 10 Cr.',
      });
    }
  }

  const grossBaseCost = baseBodyCost + weaponCost + additions;
  const finalCost = Math.max(15, grossBaseCost - discounts);
  const totalSaved = Math.max(0, grossBaseCost - finalCost);
  const percentOff =
    grossBaseCost > 0 && totalSaved > 0 ? Math.round((totalSaved / grossBaseCost) * 100) : 0;

  return {
    baseCost: grossBaseCost,
    finalCost,
    totalSaved,
    percentOff,
    hasDiscount: totalSaved > 0,
    reasons,
  };
}

export function computeRareTradeRoll(gang: CampaignPlayerGang, campaignMode: CampaignMode = 'dominion'): number {
  const officers = gang.roster.filter((f) => f.role === 'Leader' || f.role === 'Champion').length;
  const roll = Math.floor(Math.random() * 6) + 1 + Math.floor(Math.random() * 6) + 1;
  const outlawBonus = gang.alignment === 'outlaw' ? 2 : 0;
  const coinGuildBonus =
    gang.guildAlliance && !gang.guildAlliance.brokePact && gang.guildAlliance.guildId === 'coin_guild' ? 2 : 0;
  const coldTradersBonus =
    gang.guildAlliance && !gang.guildAlliance.brokePact && gang.guildAlliance.guildId === 'cold_traders' ? 3 : 0;
  const agitatorBonus = gang.hangersOn?.includes('agitator') ? 1 : 0;
  const scabberBonus = gang.hangersOn?.includes('scabber') ? 2 : 0;
  const whisperBonus = gang.hangersOn?.includes('whisper_merchant') ? 1 : 0;
  const watcherBonus = gang.hangersOn?.includes('hive_watcher') ? 1 : 0;
  const connectedBonus = gang.roster.filter((f) => !f.inRecovery && f.skills.includes('connected')).length * 2;
  const lawMisruleBonus = campaignMode === 'law_and_misrule' ? 1 : 0;
  return (
    roll +
    gang.reputation +
    officers +
    outlawBonus +
    coinGuildBonus +
    coldTradersBonus +
    agitatorBonus +
    scabberBonus +
    whisperBonus +
    watcherBonus +
    connectedBonus +
    lawMisruleBonus
  );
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
  squatAncestry?: SquatAncestryId;
  chaosPatron?: ChaosPatronId;
  venatorLegacy?: HouseId;
}

export function createNewCampaign(
  houseId: HouseId,
  gangName?: string,
  options?: {
    mode?: PlayMode;
    campaignMode?: CampaignMode;
    customRoster?: Fighter[];
    squatAncestry?: SquatAncestryId;
    chaosPatron?: ChaosPatronId;
    venatorLegacy?: HouseId;
    hotseatPlayers?: CampaignPlayerSetup[];
  }
): CampaignState {
  const mode: PlayMode = options?.mode === 'hotseat' && (options.hotseatPlayers?.length || 0) >= 2 ? 'hotseat' : 'solo';
  const campaignMode: CampaignMode = options?.campaignMode || 'dominion';

  const humanSetups: CampaignPlayerSetup[] =
    mode === 'hotseat' && options?.hotseatPlayers && options.hotseatPlayers.length >= 2
      ? options.hotseatPlayers
      : [
          {
            houseId,
            gangName,
            customRoster: options?.customRoster,
            squatAncestry: options?.squatAncestry,
            chaosPatron: options?.chaosPatron,
            venatorLegacy: options?.venatorLegacy,
          },
        ];

  const players: CampaignPlayerGang[] = humanSetups.map((setup, idx) => {
    const roster =
      setup.customRoster && setup.customRoster.length > 0
        ? cloneRosterForBattle(setup.customRoster)
        : createStarterRoster(setup.houseId);
    const leaderArch =
      setup.houseId === 'outcasts'
        ? roster.find((f) => f.role === 'Leader')?.outcastArchetype || 'survivor'
        : null;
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
      rareTradeRoll: campaignMode === 'law_and_misrule' ? 10 : 9,
      hangersOn: [],
      alignment: setup.houseId === 'chaos_helot' || setup.houseId === 'outcasts' ? 'outlaw' : 'law_abiding',
      meatStash: 0,
      bloodFeastReady: false,
      squatAncestry: setup.houseId === 'squats' ? setup.squatAncestry || 'vartijan' : undefined,
      guildAlliance: null,
      hiredDramatis: null,
      chaosPatron: setup.houseId === 'chaos_helot' ? setup.chaosPatron || 'khorne' : null,
      darkRitualActive: false,
      venatorLegacy: setup.houseId === 'venators' ? setup.venatorLegacy || 'orlock' : null,
      outcastArchetype: leaderArch,
      houseFavoursUsedCycle: 0,
      dataCrystals: 0,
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
  const territories = createInitialTerritories(campaignMode);
  const homeSlots =
    campaignMode === 'dominion'
      ? ['settlement_alpha', 'chem_pit', 'mine_workings', 'slag_furnace']
      : territories.slice(0, 4).map((t) => t.id);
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
  const modeDef = CAMPAIGN_MODES[campaignMode];
  const leadHomeName = territories.find((t) => t.ownerId === lead.id)?.name || 'Sector Alpha';
  const initialSummary =
    mode === 'hotseat'
      ? `Hot-Seat ${modeDef.name} begun with ${players.map((p) => p.name).join(', ')}.`
      : `${lead.name} entered ${modeDef.name} and staked their home claim at ${leadHomeName}.`;

  const base: CampaignState = {
    id: `camp_${Date.now()}`,
    mode,
    campaignMode,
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
    underhellsThreat: campaignMode === 'underhells' ? 1 : 0,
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
  campaignMode: CampaignMode;
}): { updatedGang: CampaignPlayerGang; summary: PostBattleGangSummary } {
  const { gang, team, won, territoryClaimedByThisGang, territories, skirmish, awards, opponentId, opponentName, opponentHouseId, campaignMode } = params;
  const ownedIds = territories.filter((t) => t.ownerId === gang.id).map((t) => t.id);
  const hasFreeDoc = ownedIds.includes('rogue_doc') || Boolean(gang.hangersOn?.includes('rogue_doc'));
  const hasSlopper = Boolean(gang.hangersOn?.includes('slopper'));
  const hasDomeRunner = Boolean(gang.hangersOn?.includes('dome_runner'));
  const hasPropagandist = Boolean(gang.hangersOn?.includes('propagandist'));
  const hasWhisperMerchant = Boolean(gang.hangersOn?.includes('whisper_merchant'));
  const hasCadaverMerchant = Boolean(gang.hangersOn?.includes('cadaver_merchant'));
  const hasBulletMerchant = Boolean(gang.hangersOn?.includes('bullet_merchant'));
  const hasHiveWatcher = Boolean(gang.hangersOn?.includes('hive_watcher'));
  const hasChymist = Boolean(gang.hangersOn?.includes('chymist'));
  const hasHeretek = Boolean(gang.hangersOn?.includes('heretek'));

  const territoryIncome = territories
    .filter((t) => t.ownerId === gang.id)
    .reduce((sum, t) => sum + t.incomeCredits, 0);
  const skirmishBounty = won ? 55 : 25;
  const lootBonus = skirmish.lootBonusCredits ? skirmish.lootBonusCredits[team] : 0;
  const enemyOoaCount = skirmish.fighters.filter(
    (sf) => sf.team !== team && sf.condition === 'out_of_action'
  ).length;
  const totalOoaCount = skirmish.fighters.filter((sf) => sf.condition === 'out_of_action').length;
  const survivingFixers = skirmish.fighters.filter(
    (sf) => sf.team === team && sf.condition !== 'out_of_action' && sf.skills.includes('fixer')
  ).length;
  const fixerCredits = survivingFixers * 25;
  const cadaverCredits = hasCadaverMerchant ? totalOoaCount * 15 : 0;
  const whisperCredits = hasWhisperMerchant ? 15 : 0;
  const watcherCredits = hasHiveWatcher ? 15 : 0;
  const heretekCredits = hasHeretek ? 20 : 0;
  const chymistCredits = hasChymist ? 15 : 0;
  const bulletCredits = hasBulletMerchant ? 15 : 0;
  // Faction & Alignment income bonuses
  const squatProspectorBonus =
    gang.houseId === 'squats' && gang.squatAncestry === 'prospectors' ? ownedIds.length * 25 : 0;
  const enforcerRestraintBonus =
    gang.houseId === 'enforcers' && won && enemyOoaCount > 0 ? 25 : 0;
  const lawAbidingBounty =
    (gang.alignment || 'law_abiding') === 'law_abiding' && won ? 20 : 0;
  const venatorBountyCount =
    gang.houseId === 'venators' ? skirmish.bountyKills?.[team] ?? 0 : 0;
  const venatorBountyBonus = venatorBountyCount * 35;
  const outcastMastermindBonus =
    gang.houseId === 'outcasts' && gang.outcastArchetype === 'mastermind' ? 20 : 0;

  // Sub-Plot resolution
  const activeSubPlot = team === 'player' ? skirmish.playerSubPlot : skirmish.enemySubPlot;
  let subPlotCredits = 0;
  let subPlotRep = 0;
  let subPlotXpBonus = 0;
  let subPlotSummary: string | undefined;
  if (activeSubPlot && SUB_PLOTS[activeSubPlot.id]) {
    const spDef = SUB_PLOTS[activeSubPlot.id];
    if (activeSubPlot.completed) {
      subPlotCredits = spDef.rewardCredits;
      subPlotRep = spDef.rewardRep;
      subPlotXpBonus = spDef.rewardXp;
      subPlotSummary = `Sub-Plot Complete: ${spDef.name} (+${spDef.rewardCredits} Cr, +${spDef.rewardRep} Rep${spDef.rewardXp > 0 ? `, +${spDef.rewardXp} XP` : ''})`;
    } else {
      subPlotSummary = `Sub-Plot Failed: ${spDef.name} (${activeSubPlot.progress}/${activeSubPlot.target})`;
    }
  }

  // Political Alliance campaign perks (Merchant Guilds, Criminal Orgs, Noble Houses) + Testing the Alliance roll
  let nextGuildAlliance = gang.guildAlliance ? { ...gang.guildAlliance } : null;
  let guildCreditsDelta = 0;
  let allianceRepBonus = 0;
  let allianceSurvivingXpBonus = 0;
  let guildTestSummary: string | undefined;
  let allianceFreeHeal = skirmish.fighters.some(
    (sf) =>
      sf.team === team &&
      sf.condition !== 'out_of_action' &&
      (sf.skills.includes('medicae') || sf.wargear?.includes('medicae_kit'))
  );

  if (nextGuildAlliance && !nextGuildAlliance.brokePact) {
    const gDef = GUILD_ALLIANCES[nextGuildAlliance.guildId];
    if (nextGuildAlliance.guildId === 'promethium_guild') guildCreditsDelta += 20;
    if (nextGuildAlliance.guildId === 'corpse_guild') guildCreditsDelta += enemyOoaCount * 15;
    if (nextGuildAlliance.guildId === 'slave_guild' && won && enemyOoaCount > 0) guildCreditsDelta += 40;
    if (nextGuildAlliance.guildId === 'coin_guild' && (lootBonus > 0 || territoryClaimedByThisGang)) guildCreditsDelta += 20;
    if (nextGuildAlliance.guildId === 'water_guild') allianceFreeHeal = true;
    // Criminal Organizations
    if (nextGuildAlliance.guildId === 'psi_syndica' && won) guildCreditsDelta += 15;
    if (nextGuildAlliance.guildId === 'narco_lords') guildCreditsDelta += 30;
    if (nextGuildAlliance.guildId === 'imperial_imposters') {
      guildCreditsDelta += 20;
      if (won) allianceRepBonus += 1;
    }
    // Noble Houses
    if (nextGuildAlliance.guildId === 'house_greim') allianceSurvivingXpBonus += 1;
    if (nextGuildAlliance.guildId === 'house_ulanti' && won) {
      guildCreditsDelta += 35;
      allianceRepBonus += 1;
    }
    if (nextGuildAlliance.guildId === 'house_koiron') {
      guildCreditsDelta += 20;
      allianceFreeHeal = true;
    }
    if (nextGuildAlliance.guildId === 'house_ran_lo') {
      guildCreditsDelta += 25 + ownedIds.length * 15;
    }

    const d1 = Math.floor(Math.random() * 6) + 1;
    const d2 = Math.floor(Math.random() * 6) + 1;
    const alignmentClash =
      gDef.preferredAlignment !== 'any' && gDef.preferredAlignment !== (gang.alignment || 'law_abiding');
    const testTotal = d1 + d2 - (alignmentClash ? 2 : 0);

    if (testTotal <= 4) {
      const tithe = 30;
      const estimatedFunds = gang.credits + territoryIncome + skirmishBounty + lootBonus + subPlotCredits + guildCreditsDelta;
      if (estimatedFunds >= tithe) {
        guildCreditsDelta -= tithe;
        nextGuildAlliance.standing = 'strained';
        guildTestSummary = `${gDef.shortName} Test (${testTotal}): Strained — paid ${tithe} Cr patronage tithe to keep alliance intact.`;
      } else {
        nextGuildAlliance.brokePact = true;
        nextGuildAlliance.standing = 'strained';
        guildTestSummary = `${gDef.shortName} Test (${testTotal}): Pact broken! Patron withdrew their delegation.`;
      }
    } else {
      nextGuildAlliance.cyclesHeld += 1;
      nextGuildAlliance.standing = testTotal >= 10 ? 'favored' : 'loyal';
      const perkNote =
        guildCreditsDelta > 0
          ? ` (+${guildCreditsDelta} Cr perk)`
          : allianceFreeHeal
          ? ' (Free field-med recovery)'
          : allianceSurvivingXpBonus > 0
          ? ' (+1 XP military attaché)'
          : '';
      guildTestSummary = `${gDef.shortName} Test (${testTotal}): Alliance holds (${nextGuildAlliance.standing})${perkNote}.`;
    }
  }

  const dataCrystalsFound = campaignMode === 'underhells' ? (won ? 2 : 1) : 0;

  const factionNotes: string[] = [];
  if (fixerCredits > 0) factionNotes.push(`Fixer Hustle: +${fixerCredits} Cr`);
  if (cadaverCredits > 0) factionNotes.push(`Cadaver Merchant: +${cadaverCredits} Cr`);
  if (heretekCredits > 0) factionNotes.push(`Heretek Salvage: +${heretekCredits} Cr`);
  if (whisperCredits > 0) factionNotes.push(`Whisper Merchant: +${whisperCredits} Cr${won ? ', +1 Rep' : ''}`);
  if (watcherCredits > 0) factionNotes.push(`Hive Watcher: +${watcherCredits} Cr, +1 Rep`);
  if (venatorBountyBonus > 0) {
    factionNotes.push(`Venator Bounty Claim: +${venatorBountyBonus} Cr for ${venatorBountyCount} officer takedown${venatorBountyCount > 1 ? 's' : ''}`);
  }
  if (outcastMastermindBonus > 0) {
    factionNotes.push(`Mastermind Skim: +${outcastMastermindBonus} Cr`);
  }
  if (hasDomeRunner) {
    factionNotes.push(`Dome Runner Salvage: +20 Cr`);
  }
  if (hasPropagandist) {
    factionNotes.push(`Propagandist Broadcast: +1 Rep`);
  }
  if (dataCrystalsFound > 0) {
    factionNotes.push(`Underhells Salvage: +${dataCrystalsFound} Archeotech Data-Crystal${dataCrystalsFound > 1 ? 's' : ''}`);
  }
  if (gang.hiredDramatis && DRAMATIS_PERSONAE[gang.hiredDramatis]) {
    factionNotes.push(`${DRAMATIS_PERSONAE[gang.hiredDramatis].name}'s 1-battle mercenary contract concluded`);
  }
  if (gang.darkRitualActive && gang.chaosPatron) {
    factionNotes.push(`${CHAOS_PATRONS[gang.chaosPatron].name}'s Dark Ritual blessing faded after battle`);
  }
  const factionNote = factionNotes.length > 0 ? factionNotes.join(' · ') : undefined;

  const salvageBonus =
    (ownedIds.includes('mine_workings') ? 20 : 0) +
    (ownedIds.includes('tunnels') ? 10 : 0) +
    (hasSlopper ? 15 : 0) +
    (hasDomeRunner ? 20 : 0) +
    fixerCredits +
    cadaverCredits +
    whisperCredits +
    watcherCredits +
    heretekCredits +
    chymistCredits +
    bulletCredits +
    squatProspectorBonus +
    enforcerRestraintBonus +
    lawAbidingBounty +
    venatorBountyBonus +
    outcastMastermindBonus +
    subPlotCredits +
    guildCreditsDelta;
  const creditsEarned = Math.max(0, territoryIncome + skirmishBounty + lootBonus + salvageBonus);
  const repDelta =
    (won ? (territoryClaimedByThisGang ? 3 : 2) : -1) +
    subPlotRep +
    allianceRepBonus +
    (hasPropagandist ? 1 : 0) +
    (hasWhisperMerchant && won ? 1 : 0) +
    (hasHiveWatcher ? 1 : 0);

  const fighterReports: PostBattleGangSummary['fighterReports'] = [];
  let capturedRecord: CapturedFighterRecord | null = null;
  let capturedFighterName: string | undefined;
  let rescuedFighterName: string | undefined;
  let enemyCapturedName: string | undefined;
  let promotedLeaderName: string | undefined;
  let meatHarvested = 0;

  let nextCapturedList = [...(gang.capturedFighters || [])];
  let nextEnemyCaptives = [...(gang.enemyCaptives || [])];
  let nextStashWeapons = [...(gang.stashWeapons || [])];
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

  // Victory Enemy Capture: chance to take an enemy OOA non-Leader fighter captive to sell to Guilders!
  if (won && nextEnemyCaptives.length < 3) {
    const enemyOoaCandidates = skirmish.fighters.filter(
      (sf) => sf.team !== team && sf.condition === 'out_of_action' && sf.role !== 'Leader'
    );
    const playerCaptureChance = gang.houseId === 'enforcers' ? 0.55 : 0.35;
    if (enemyOoaCandidates.length > 0 && Math.random() < playerCaptureChance) {
      const taken = enemyOoaCandidates[Math.floor(Math.random() * enemyOoaCandidates.length)];
      const baseRoleCost =
        taken.role === 'Champion' || taken.role === 'Brute'
          ? 110
          : taken.role === 'Specialist'
          ? 80
          : taken.role === 'Juve'
          ? 35
          : 55;
      const captiveCost =
        baseRoleCost + taken.weapons.reduce((sum, w) => sum + (w.cost || 0), 0);
      const captiveFighter: Fighter = {
        id: `captive_${taken.id}_${Date.now()}`,
        name: taken.name,
        houseId: taken.houseId,
        role: taken.role,
        cost: captiveCost,
        xp: 0,
        advances: 0,
        kills: 0,
        stats: { ...taken.stats },
        weapons: taken.weapons.map((w) => w.id),
        armorId: taken.armorId || 'flak',
        skills: [...taken.skills],
        injuries: [],
        inRecovery: false,
      };
      nextEnemyCaptives.push({
        fighter: captiveFighter,
        capturedById: gang.id,
        capturedByName: opponentName,
        capturedByHouseId: opponentHouseId,
        ransomCost: Math.max(30, Math.round(captiveCost * 0.5)),
      });
      enemyCapturedName = taken.name;
    }
  }

  // Palanite Enforcers Restraint Protocols boost enemy capture chance by +20%
  const captureChance = opponentHouseId === 'enforcers' ? 0.48 : 0.28;

  const updatedRoster: Fighter[] = [];
  let leaderDied = false;
  for (const fighter of gang.roster) {
    if (fighter.inRecovery) {
      // Critical Injury fighters stay in Recovery until Medical Escort is paid!
      if (fighter.criticalInjury) {
        fighterReports.push({
          fighterId: fighter.id,
          name: fighter.name,
          xpGained: 0,
          kills: 0,
          criticalInjury: true,
          medicalCost: fighter.criticalMedicalCost,
        });
        updatedRoster.push(fighter);
        continue;
      }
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

    const survivingBonus = battleUnit.condition !== 'out_of_action' ? allianceSurvivingXpBonus : 0;
    let xpGained = 1 + battleUnit.xpEarnedThisBattle + (won ? 1 : 0) + (earnedMvp ? 1 : 0) + survivingBonus;
    let injuryRolled: LastingInjury | undefined;
    let nextStats = { ...fighter.stats };
    let nextInRecovery = false;
    let nextCriticalInjury = false;
    let nextMedicalCost: number | undefined = undefined;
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

      const rolled = rollD66LastingInjury();

      // Memorable Death (D66 66): only kills if roster has >= 3 remaining fighters (prevents empty-gang soft-lock)
      if (rolled.memorableDeath && gang.roster.length > 3) {
        nextStashWeapons.push(...fighter.weapons);
        if (fighter.role === 'Leader') leaderDied = true;
        fighterReports.push({
          fighterId: fighter.id,
          name: fighter.name,
          xpGained,
          kills: battleUnit.killsThisBattle,
          injuryRolled: rolled,
          died: true,
        });
        continue; // Removed permanently from roster; gear salvaged to Stash!
      }

      // Critical Injury (D66 64-65): requires Medical Escort payment (discounted by Doc/Clinic)
      if (rolled.criticalInjury) {
        const rawEscortCost = (Math.floor(Math.random() * 6) + 1 + Math.floor(Math.random() * 6) + 1) * 10;
        const escortCost = hasFreeDoc || allianceFreeHeal ? 0 : Math.min(80, Math.max(20, rawEscortCost));
        if (escortCost === 0) {
          injuryRolled = {
            ...rolled,
            criticalInjury: false,
            inRecovery: true,
            effect: 'Stabilized immediately at Gang Clinic / Rogue Doc — recovering for 1 battle.',
          };
          nextInRecovery = true;
        } else {
          nextCriticalInjury = true;
          nextMedicalCost = escortCost;
          nextInRecovery = true;
          injuryRolled = {
            ...rolled,
            recoveryCost: escortCost,
            effect: `Critical Trauma (D66 ${rolled.d66Roll}) — pay ${escortCost} Cr Medical Escort in Med-Bay to stabilize!`,
          };
        }
      } else {
        injuryRolled =
          hasFreeDoc && rolled.inRecovery
            ? { ...rolled, inRecovery: false, effect: `${rolled.effect} (Patched up at Clinic!)` }
            : rolled;
        if (injuryRolled.inRecovery) nextInRecovery = true;
      }

      if (injuryRolled.xpBonus) {
        xpGained += injuryRolled.xpBonus;
      }
      if (injuryRolled.statPenalty) {
        if (injuryRolled.statPenalty.ws) nextStats.ws = Math.min(6, nextStats.ws + injuryRolled.statPenalty.ws);
        if (injuryRolled.statPenalty.bs) nextStats.bs = Math.min(6, nextStats.bs + injuryRolled.statPenalty.bs);
        if (injuryRolled.statPenalty.cl) nextStats.cl = Math.min(10, Math.max(3, nextStats.cl + injuryRolled.statPenalty.cl));
        if (injuryRolled.statPenalty.ld) nextStats.ld = Math.min(10, Math.max(3, nextStats.ld + injuryRolled.statPenalty.ld));
        if (injuryRolled.statPenalty.i) nextStats.i = Math.min(6, Math.max(2, nextStats.i + injuryRolled.statPenalty.i));
        if (injuryRolled.statPenalty.m) nextStats.m = Math.max(2, nextStats.m + injuryRolled.statPenalty.m);
        if (injuryRolled.statPenalty.s) nextStats.s = Math.max(2, nextStats.s + injuryRolled.statPenalty.s);
        if (injuryRolled.statPenalty.t) nextStats.t = Math.max(2, nextStats.t + injuryRolled.statPenalty.t);
      }
      if (injuryRolled.id !== 'out_cold' && injuryRolled.id !== 'lesson_learned') {
        nextInjuries.push(injuryRolled);
      }
    }

    if (allianceFreeHeal && nextInRecovery && !nextCriticalInjury) {
      nextInRecovery = false;
      allianceFreeHeal = false;
      if (injuryRolled) {
        injuryRolled = { ...injuryRolled, inRecovery: false, effect: `${injuryRolled.effect} (Alliance Field-Med Aid)` };
      }
    }

    const subPlotLeaderBonus = subPlotXpBonus > 0 && fighter.role === 'Leader' ? subPlotXpBonus : 0;

    fighterReports.push({
      fighterId: fighter.id,
      name: fighter.name,
      xpGained: xpGained + subPlotLeaderBonus,
      kills: battleUnit.killsThisBattle,
      injuryRolled,
      criticalInjury: nextCriticalInjury || undefined,
      medicalCost: nextMedicalCost,
    });

    const depletedIds = battleUnit.depletedLimitedAttachments || [];
    const remainingAttachments =
      depletedIds.length > 0 && fighter.attachments
        ? fighter.attachments.filter((a) => !depletedIds.includes(a))
        : fighter.attachments;

    updatedRoster.push({
      ...fighter,
      xp: fighter.xp + xpGained + subPlotLeaderBonus,
      kills: fighter.kills + battleUnit.killsThisBattle,
      stats: nextStats,
      injuries: nextInjuries,
      inRecovery: nextInRecovery,
      criticalInjury: nextCriticalInjury || undefined,
      criticalMedicalCost: nextMedicalCost,
      attachments: remainingAttachments,
      chemElixir: undefined, // Single-battle Escher elixirs expire after the skirmish
      careerStats: nextCareer,
    });
  }

  if (rescuedFighter) {
    updatedRoster.push(rescuedFighter);
  }

  // Automatic Leader Succession if Leader died on a D66 66 Memorable Death!
  if (leaderDied && !updatedRoster.some((f) => f.role === 'Leader') && updatedRoster.length > 0) {
    const roleRank = (r: FighterRole) =>
      r === 'Champion' ? 4 : r === 'Specialist' ? 3 : r === 'Ganger' ? 2 : 1;
    const successor = [...updatedRoster].sort(
      (a, b) => roleRank(b.role) - roleRank(a.role) || b.xp - a.xp
    )[0];
    if (successor) {
      const sIdx = updatedRoster.findIndex((f) => f.id === successor.id);
      if (sIdx >= 0) {
        updatedRoster[sIdx] = {
          ...successor,
          role: 'Leader',
          stats: { ...successor.stats, ld: Math.max(4, successor.stats.ld - 1) },
        };
        promotedLeaderName = successor.name;
      }
    }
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
    stashWeapons: nextStashWeapons,
    capturedFighters: nextCapturedList,
    enemyCaptives: nextEnemyCaptives,
    meatStash: (gang.meatStash || 0) + meatHarvested,
    bloodFeastReady: false, // Consumed after the skirmish
    guildAlliance: nextGuildAlliance,
    hiredDramatis: null, // 1-battle mercenary contract expires after the skirmish
    darkRitualActive: false, // Dark Ritual blessing expires after the skirmish
    dataCrystals: (gang.dataCrystals || 0) + dataCrystalsFound,
  };
  const updatedGang: CampaignPlayerGang = {
    ...nextGangDraft,
    rareTradeRoll: computeRareTradeRoll(nextGangDraft, campaignMode),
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
      enemyCapturedName,
      promotedLeaderName,
      subPlotSummary,
      guildTestSummary,
      factionNote,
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

  const cMode: CampaignMode = campaign.campaignMode || 'dominion';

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
    campaignMode: cMode,
  });

  // 4. Resolve Defender Human Gang (if Hot-Seat PvP battle!) & reset Post-Battle Officer Actions
  let defenderSummary: PostBattleGangSummary | undefined;
  let updatedPlayers = players.map((p) =>
    p.id === attackerGang.id ? { ...attackerRes.updatedGang, postBattleActionsUsed: {} } : p
  );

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
      campaignMode: cMode,
    });
    defenderSummary = defenderRes.summary;
    updatedPlayers = updatedPlayers.map((p) =>
      p.id === defenderHumanGang.id ? { ...defenderRes.updatedGang, postBattleActionsUsed: {} } : p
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

  const nextUnderhellsThreat =
    cMode === 'underhells'
      ? Math.min(6, (campaign.underhellsThreat ?? 1) + (nextCycle > campaign.cycle ? 1 : 0))
      : campaign.underhellsThreat ?? 0;

  const nextActivePlayerIndex =
    campaign.mode === 'hotseat' && updatedPlayers.length > 1
      ? ((campaign.activePlayerIndex ?? 0) + 1) % updatedPlayers.length
      : 0;

  const historySummary = defenderHumanGang
    ? `${winnerName} defeated ${loserName} at ${skirmish.territoryName}${territoryClaimed ? ` and claimed the sector` : ''}.`
    : attackerWon
    ? `${attackerGang.name} won at ${skirmish.territoryName} (+${attackerRes.summary.creditsEarned} Cr${territoryClaimed ? ', Claimed Turf' : ''}).`
    : `${attackerGang.name} pushed back at ${skirmish.territoryName} (+${attackerRes.summary.creditsEarned} Cr salvage).`;

  // 6b. Resolve Persistent Fighter Rivalries & Vendettas from Takedowns & Injuries
  const existingRivalries: FighterRivalry[] = (campaign.rivalries || []).map((r) => ({ ...r }));
  const settledRivalries: FighterRivalry[] = [];
  const newRivalries: FighterRivalry[] = [];

  const skirmishById = new Map(skirmish.fighters.map((f) => [f.id, f]));
  const allFighterReports = [
    ...attackerRes.summary.fighterReports,
    ...(defenderSummary?.fighterReports || []),
  ];
  const reportByFighterId = new Map(allFighterReports.map((fr) => [fr.fighterId, fr]));

  const playerGangId = attackerGang.id;
  const enemyGangId = defenderId || 'rival_0';

  for (const ev of skirmish.killFeed || []) {
    if (ev.killerTeam === 'hazard' || !ev.killerId) continue;
    const killerSf = skirmishById.get(ev.killerId);
    const victimSf = skirmishById.get(ev.victimId);
    if (!killerSf || !victimSf) continue;

    const killerSrcId = killerSf.sourceFighterId;
    const victimSrcId = victimSf.sourceFighterId;
    const killerGangId = killerSf.team === 'player' ? playerGangId : enemyGangId;
    const victimGangId = victimSf.team === 'player' ? playerGangId : enemyGangId;

    // Check if this takedown settles an active vendetta!
    let settledAny = false;
    for (const riv of existingRivalries) {
      if (riv.status !== 'active') continue;
      const directRevenge =
        (riv.victimFighterId === killerSrcId && riv.aggressorFighterId === victimSrcId) ||
        (riv.aggressorFighterId === killerSrcId && riv.victimFighterId === victimSrcId);
      const gangAvenged =
        (riv.reason === 'killed' || riv.reason === 'captured') &&
        riv.victimGangId === killerGangId &&
        riv.aggressorFighterId === victimSrcId;
      if (directRevenge || gangAvenged) {
        riv.status = 'settled';
        riv.cycleSettled = campaign.cycle;
        riv.settledByName = killerSf.name;
        settledRivalries.push({ ...riv });
        settledAny = true;
      }
    }

    if (settledAny) continue;

    // Forge a new rivalry if not already active between this pair
    const alreadyActive =
      existingRivalries.some(
        (r) =>
          r.status === 'active' &&
          ((r.aggressorFighterId === killerSrcId && r.victimFighterId === victimSrcId) ||
            (r.aggressorFighterId === victimSrcId && r.victimFighterId === killerSrcId))
      ) ||
      newRivalries.some(
        (r) =>
          (r.aggressorFighterId === killerSrcId && r.victimFighterId === victimSrcId) ||
          (r.aggressorFighterId === victimSrcId && r.victimFighterId === killerSrcId)
      );
    if (alreadyActive) continue;

    const victimReport = reportByFighterId.get(victimSrcId);
    const reason: FighterRivalry['reason'] = victimReport?.died
      ? 'killed'
      : victimReport?.injuryRolled?.bitterEnmity
      ? 'bitter_enmity'
      : victimReport?.injuryRolled
      ? 'lasting_injury'
      : 'ooa';

    const summary =
      reason === 'killed'
        ? `${killerSf.name} slew ${victimSf.name} with ${ev.weaponName} at ${skirmish.territoryName}`
        : reason === 'bitter_enmity'
        ? `${killerSf.name} left ${victimSf.name} scarred with Bitter Enmity (${ev.weaponName})`
        : reason === 'lasting_injury'
        ? `${killerSf.name} inflicted ${victimReport?.injuryRolled?.name || 'Lasting Injury'} on ${victimSf.name}`
        : `${killerSf.name} put ${victimSf.name} Out of Action (${ev.weaponName}) at ${skirmish.territoryName}`;

    const forged: FighterRivalry = {
      id: `riv_${campaign.cycle}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      cycleCreated: campaign.cycle,
      aggressorFighterId: killerSrcId,
      aggressorName: killerSf.name,
      aggressorGangId: killerGangId,
      aggressorHouseId: killerSf.houseId,
      victimFighterId: victimSrcId,
      victimName: victimSf.name,
      victimGangId: victimGangId,
      victimHouseId: victimSf.houseId,
      reason,
      summary,
      status: 'active',
    };
    newRivalries.push(forged);
  }

  const nextRivalries = [...newRivalries, ...existingRivalries].slice(0, 32);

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
    rivalries: nextRivalries,
    underhellsThreat: nextUnderhellsThreat,
    history: [
      {
        cycle: campaign.cycle,
        summary: historySummary,
        outcome: (attackerWon ? 'win' : 'loss') as 'win' | 'loss' | 'event',
        territoryId: skirmish.territoryId,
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
      subPlotSummary: attackerRes.summary.subPlotSummary,
      guildTestSummary: attackerRes.summary.guildTestSummary,
      factionNote: attackerRes.summary.factionNote,
      enemyCapturedName: attackerRes.summary.enemyCapturedName,
      promotedLeaderName: attackerRes.summary.promotedLeaderName,
      fighterReports: attackerRes.summary.fighterReports,
      attackerSummary: attackerRes.summary,
      defenderSummary,
      awards: battleAwards,
      killFeed: skirmish.killFeed || [],
      rivalEvent,
      newRivalries: newRivalries.length > 0 ? newRivalries : undefined,
      settledRivalries: settledRivalries.length > 0 ? settledRivalries : undefined,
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

  const price = computeItemPriceBreakdown(campaign, active.id, weapon.cost, {
    source,
    category: 'weapon',
    itemId: weaponId,
    weaponTraits: weapon.traits,
  }).finalCost;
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

  const price = computeItemPriceBreakdown(campaign, active.id, armor.cost, {
    source,
    category: 'armor',
    itemId: armorId,
  }).finalCost;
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
            // Remove a single copy: a fighter can carry a matched pair
            weapons: f.weapons.filter((_, i) => i !== f.weapons.indexOf(weaponId)),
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
  customName?: string,
  abhumanLineage?: AbhumanLineageId,
  bruteVariantId?: BruteVariantId,
  fighterVariantId?: FighterVariantId,
  recruitExtras?: {
    geneSmith?: GeneSmithOriginId;
    geneSmithUpgrades?: GeneSmithUpgradeId[];
    thirdArm?: boolean;
    legendaryName?: LegendaryNameId;
  }
): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  const house = HOUSES[active.houseId];
  if (active.roster.length >= 10) return campaign;

  const variantDef = fighterVariantId ? FIGHTER_VARIANTS[fighterVariantId] : null;
  const effectiveRole: FighterRole = variantDef ? variantDef.role : role;

  if (effectiveRole === 'Brute') {
    const currentBrutes = active.roster.filter((f) => f.role === 'Brute').length;
    const maxBrutes = Math.max(1, Math.floor((active.reputation + 4) / 5));
    if (currentBrutes >= maxBrutes) return campaign;
  }

  const effectiveBruteVariant: BruteVariantId | undefined =
    effectiveRole === 'Brute' ? bruteVariantId || getDefaultBruteForHouse(active.houseId) : undefined;
  const bruteDef = effectiveBruteVariant ? BRUTE_VARIANTS[effectiveBruteVariant] : null;

  const effectiveLineage: AbhumanLineageId | undefined =
    active.houseId === 'venators'
      ? abhumanLineage || (effectiveRole === 'Brute' ? 'ogryn' : 'human')
      : undefined;

  const effectiveGeneSmith: GeneSmithOriginId | undefined =
    active.houseId === 'goliath' ? recruitExtras?.geneSmith : undefined;
  const effectiveGeneUpgrades: GeneSmithUpgradeId[] | undefined =
    effectiveGeneSmith && recruitExtras?.geneSmithUpgrades
      ? recruitExtras.geneSmithUpgrades
          .filter((uid) => GENE_SMITH_UPGRADES[uid]?.origin === effectiveGeneSmith)
          .slice(0, 2)
      : undefined;
  const effectiveThirdArm = active.houseId === 'genestealer' && Boolean(recruitExtras?.thirdArm);
  const effectiveLegendaryName: LegendaryNameId | undefined =
    active.houseId === 'orlock' &&
    (effectiveRole === 'Champion' || effectiveRole === 'Leader') &&
    recruitExtras?.legendaryName &&
    LEGENDARY_NAMES[recruitExtras.legendaryName]
      ? recruitExtras.legendaryName
      : undefined;

  const priceBreakdown = computeRecruitPriceBreakdown(campaign, active.id, role, {
    abhumanLineage: effectiveLineage,
    bruteVariantId: effectiveBruteVariant,
    fighterVariantId,
    geneSmith: effectiveGeneSmith,
    geneSmithUpgrades: effectiveGeneUpgrades,
    thirdArm: effectiveThirdArm,
    legendaryName: effectiveLegendaryName,
  });
  const totalCost = priceBreakdown.finalCost;

  if (active.credits < totalCost) return campaign;

  const starterWeapon = getStarterWeaponForRole(active.houseId, effectiveRole);
  let newFighter: Fighter;
  if (variantDef) {
    newFighter = createFighter(
      active.houseId,
      variantDef.role,
      [...variantDef.defaultWeapons],
      customName,
      variantDef.defaultArmor,
      effectiveLineage,
      undefined,
      undefined,
      variantDef.id,
      effectiveGeneSmith,
      effectiveGeneUpgrades
    );
  } else if (active.houseId === 'spyrers' && effectiveRole !== 'Brute') {
    const rig = SPYRER_RIG_SETS[getDefaultSpyrerRigForRole(effectiveRole)];
    const rigWeapons = [...rig.bundledWeapons, rig.choices[0].weaponId];
    newFighter = createFighter(active.houseId, effectiveRole, rigWeapons, customName, rig.armorId);
    if (rig.bundledWargear.length > 0) {
      newFighter.wargear = [...rig.bundledWargear];
    }
  } else if (bruteDef) {
    newFighter = createFighter(
      active.houseId,
      'Brute',
      [...bruteDef.defaultWeapons],
      customName,
      bruteDef.defaultArmor,
      effectiveLineage,
      effectiveBruteVariant,
      undefined,
      undefined,
      effectiveGeneSmith,
      effectiveGeneUpgrades
    );
  } else {
    const secondaryWeapon =
      starterWeapon === 'fighting_knife'
        ? 'stub_gun'
        : 'fighting_knife';
    const weaponList =
      starterWeapon === secondaryWeapon ? [starterWeapon] : [starterWeapon, secondaryWeapon];
    newFighter = createFighter(
      active.houseId,
      effectiveRole,
      weaponList,
      customName,
      undefined,
      effectiveLineage,
      undefined,
      undefined,
      undefined,
      effectiveGeneSmith,
      effectiveGeneUpgrades
    );
  }

  if (effectiveThirdArm) {
    newFighter = { ...newFighter, thirdArm: true, cost: newFighter.cost + 20 };
  }
  if (effectiveLegendaryName) {
    const lnCost = LEGENDARY_NAMES[effectiveLegendaryName].cost;
    newFighter = { ...newFighter, legendaryName: effectiveLegendaryName, cost: newFighter.cost + lnCost };
  }

  const updated = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    credits: g.credits - totalCost,
    roster: [...g.roster, newFighter],
  }));

  const lineageTag =
    effectiveLineage && effectiveLineage !== 'human'
      ? `${ABHUMAN_LINEAGES[effectiveLineage].shortLabel} `
      : '';
  const roleLabel = variantDef
    ? variantDef.name
    : bruteDef
    ? bruteDef.name
    : `${lineageTag}${house.roleTitles[effectiveRole]}`;
  const extrasSummaryParts: string[] = [];
  if (effectiveGeneSmith) {
    extrasSummaryParts.push(formatGeneSmithLabel(effectiveGeneSmith, effectiveGeneUpgrades));
  }
  if (effectiveThirdArm) extrasSummaryParts.push('Third Arm');
  if (effectiveLegendaryName) extrasSummaryParts.push(`"${LEGENDARY_NAMES[effectiveLegendaryName].name}"`);
  const extrasNote = extrasSummaryParts.length > 0 ? ` [${extrasSummaryParts.join(', ')}]` : '';

  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary: `${active.name} recruited ${newFighter.name} (${roleLabel}${extrasNote}) for ${totalCost} Cr.`,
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

export function renameFighter(
  campaign: CampaignState,
  fighterId: string,
  rawName: string
): CampaignState {
  const trimmed = rawName.trim().slice(0, 28);
  if (!trimmed) return campaign;
  const active = getActiveCampaignPlayer(campaign);
  const fighter = active.roster.find((f) => f.id === fighterId);
  if (!fighter || fighter.name === trimmed) return campaign;

  const updated = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    roster: g.roster.map((f) => (f.id === fighterId ? { ...f, name: trimmed } : f)),
  }));
  saveCampaign(updated);
  return updated;
}

export function healAllInjuredFighters(campaign: CampaignState): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  const injured = active.roster.filter((f) => f.inRecovery);
  if (injured.length === 0) return campaign;

  const docCost = getRogueDocCost(campaign, active.id);
  let remainingCredits = active.credits;
  const healedNames: string[] = [];
  const malpracticeNames: string[] = [];

  const healedIds = new Set<string>();
  const malpracticeIds = new Set<string>();
  for (const f of injured) {
    if (remainingCredits < docCost) break;
    remainingCredits -= docCost;
    healedIds.add(f.id);
    healedNames.push(f.name);
    if (docCost > 0 && Math.random() < 1 / 6) {
      malpracticeIds.add(f.id);
      malpracticeNames.push(f.name);
    }
  }
  if (healedIds.size === 0) return campaign;

  const scar: LastingInjury = {
    id: 'doc_malpractice',
    name: 'Botched Stitch',
    effect: 'Doc Malpractice: -1 Cool from shady back-alley surgery.',
    statPenalty: { cl: 1 },
  };

  const totalSpent = healedIds.size * docCost;
  const updated = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    credits: g.credits - totalSpent,
    roster: g.roster.map((f) => {
      if (!healedIds.has(f.id)) return f;
      if (!malpracticeIds.has(f.id)) return { ...f, inRecovery: false };
      return {
        ...f,
        inRecovery: false,
        stats: { ...f.stats, cl: Math.min(9, f.stats.cl + 1) },
        injuries: [...f.injuries, scar],
      };
    }),
  }));

  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary:
          malpracticeNames.length > 0
            ? `Rogue Doc patched ${healedNames.length} fighter${healedNames.length > 1 ? 's' : ''} (${totalSpent} Cr) — botched stitches on ${malpracticeNames.join(', ')}.`
            : `Rogue Doc cleared ${healedNames.length} fighter${healedNames.length > 1 ? 's' : ''} for battle (${totalSpent} Cr).`,
        outcome: malpracticeNames.length > 0 ? ('loss' as const) : ('event' as const),
      },
      ...campaign.history,
    ].slice(0, 24),
  };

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
      postBattleActionsUsed: {},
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

export function payMedicalEscortForFighter(
  campaign: CampaignState,
  fighterId: string,
  officerId?: string
): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  const fighter = active.roster.find((f) => f.id === fighterId && f.criticalInjury);
  if (!fighter) return campaign;
  const officer = resolveOfficerForPostBattleAction(active, officerId);
  if (!officer) return campaign;
  const escortBase = fighter.criticalMedicalCost ?? 30;
  const cost = computeMedicalPriceBreakdown(campaign, active.id, escortBase).finalCost;
  if (active.credits < cost) return campaign;

  const updated = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    credits: g.credits - cost,
    postBattleActionsUsed: {
      ...(g.postBattleActionsUsed || {}),
      [officer.id]: `Medical Escort (${fighter.name})`,
    },
    roster: g.roster.map((f) =>
      f.id === fighterId
        ? { ...f, criticalInjury: false, criticalMedicalCost: undefined, inRecovery: false }
        : f
    ),
  }));
  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary: `${officer.name} led a Medical Escort (${cost} Cr) to stabilize ${fighter.name} from Critical Injury!`,
        outcome: 'event' as const,
      },
      ...campaign.history,
    ].slice(0, 24),
  };
  saveCampaign(next);
  return next;
}

export function letCriticalFighterSuccumb(
  campaign: CampaignState,
  fighterId: string
): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  const fighter = active.roster.find((f) => f.id === fighterId && f.criticalInjury);
  if (!fighter || active.roster.length <= 2) return campaign;

  const updated = updatePlayerGang(campaign, active.id, (g) => {
    const remaining = g.roster.filter((f) => f.id !== fighterId);
    if (fighter.role === 'Leader' && !remaining.some((f) => f.role === 'Leader') && remaining.length > 0) {
      const successor = [...remaining].sort((a, b) => b.xp - a.xp)[0];
      const idx = remaining.findIndex((f) => f.id === successor.id);
      if (idx >= 0) {
        remaining[idx] = { ...successor, role: 'Leader' };
      }
    }
    return {
      ...g,
      roster: remaining,
      stashWeapons: [...(g.stashWeapons || []), ...fighter.weapons],
    };
  });
  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary: `${fighter.name} succumbed to Critical Injury — weapons salvaged to Gang Stash.`,
        outcome: 'loss' as const,
      },
      ...campaign.history,
    ].slice(0, 24),
  };
  saveCampaign(next);
  return next;
}

export function sellCaptiveToGuilders(
  campaign: CampaignState,
  captiveFighterId: string,
  officerId?: string
): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  const captives = active.enemyCaptives || [];
  const rec = captives.find((c) => c.fighter.id === captiveFighterId);
  if (!rec) return campaign;
  const officer = resolveOfficerForPostBattleAction(active, officerId);
  if (!officer) return campaign;

  const salePrice = Math.max(25, rec.ransomCost);
  const updated = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    credits: g.credits + salePrice,
    postBattleActionsUsed: {
      ...(g.postBattleActionsUsed || {}),
      [officer.id]: `Sell Captive (${rec.fighter.name})`,
    },
    enemyCaptives: (g.enemyCaptives || []).filter((c) => c.fighter.id !== captiveFighterId),
  }));
  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary: `${officer.name} sold captive ${rec.fighter.name} (${rec.capturedByName}) to the Guilders for +${salePrice} Cr!`,
        outcome: 'win' as const,
      },
      ...campaign.history,
    ].slice(0, 24),
  };
  saveCampaign(next);
  return next;
}

export function rollRareTradeAction(
  campaign: CampaignState,
  officerId?: string
): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  const officer = resolveOfficerForPostBattleAction(active, officerId);
  if (!officer) return campaign;
  const scoutCost = 10;
  if (active.credits < scoutCost) return campaign;
  const roll = computeRareTradeRoll(active, campaign.campaignMode || 'dominion');

  const updated = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    credits: g.credits - scoutCost,
    rareTradeRoll: roll,
    postBattleActionsUsed: {
      ...(g.postBattleActionsUsed || {}),
      [officer.id]: `Seek Rare Trade (${roll})`,
    },
  }));

  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary: `${officer.name} sought Rare Trade at the Market (Roll ${roll} — unlocks Rare gear up to ${roll}).`,
        outcome: 'event' as const,
      },
      ...campaign.history,
    ].slice(0, 24),
  };
  saveCampaign(next);
  return next;
}

export function workTurfPostBattleAction(
  campaign: CampaignState,
  officerId?: string
): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  const officer = resolveOfficerForPostBattleAction(active, officerId);
  if (!officer) return campaign;

  const ownedCount = getGangOwnedTerritoryIds(campaign, active.id).length;
  const die = Math.floor(Math.random() * 6) + 1;
  const turfBonus = ownedCount >= 3 ? 10 : 0;
  const earned = die * 10 + turfBonus;

  const updated = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    credits: g.credits + earned,
    postBattleActionsUsed: {
      ...(g.postBattleActionsUsed || {}),
      [officer.id]: `Work Turf (+${earned} Cr)`,
    },
  }));

  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary: `${officer.name} worked the gang's turf (D6=${die}${turfBonus > 0 ? ' +10 Cr Turf Bonus' : ''}) and collected +${earned} Cr!`,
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
  const price = computeItemPriceBreakdown(campaign, active.id, item.cost, {
    source,
    category: 'wargear',
    itemId: wargearId,
  }).finalCost;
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
    const isPitSlave = hangerId === 'pit_slave_merc';
    const merc = createFighter(
      active.houseId,
      isBounty || isPitSlave ? 'Champion' : 'Ganger',
      isPitSlave
        ? ['power_fist', 'chainaxe']
        : isBounty
        ? ['boltgun', 'power_sword']
        : ['autopistol', 'autopistol'],
      isPitSlave ? 'Pit Slave Gladiator' : isBounty ? 'Bounty Hunter' : 'Hive Scum',
      isPitSlave ? 'mesh_armor' : undefined
    );
    merc.isMercenary = true;
    merc.cost = def.cost;
    if (isBounty) {
      merc.wargear = ['photo_goggles'];
    } else if (isPitSlave) {
      merc.bionics = ['servo_harness'];
      merc.skills = ['true_grit', 'berserker'];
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
  chemId: 'night_night' | 'frenzon_mix' | 'bane_venom' | 'acidic_blood' | 'icrotic_slime'
): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  if (active.houseId !== 'escher') return campaign;
  const chem = ESCHER_CHEMS.find((c) => c.id === chemId);
  const effectiveCost = computeChemPriceBreakdown(campaign, active.id, chemId).finalCost;
  if (!chem || active.credits < effectiveCost) return campaign;

  const next = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    credits: g.credits - effectiveCost,
    roster: g.roster.map((f) => (f.id === fighterId ? { ...f, chemElixir: chemId } : f)),
  }));
  saveCampaign(next);
  return next;
}

export function applyGoliathGeneSmith(
  campaign: CampaignState,
  fighterId: string,
  origin: GeneSmithOriginId,
  upgrades?: GeneSmithUpgradeId[]
): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  if (active.houseId !== 'goliath') return campaign;
  const fighter = active.roster.find((f) => f.id === fighterId);
  if (!fighter || fighter.geneSmith) return campaign;
  const validUpgrades: GeneSmithUpgradeId[] = (upgrades || [])
    .filter((uid) => GENE_SMITH_UPGRADES[uid]?.origin === origin)
    .slice(0, 2);
  const netDelta = getGeneSmithCostDelta(origin, validUpgrades);
  // Post-founding Gene-Smithing cannot generate free credits; flaws can offset upgrade costs down to 0 Cr
  const cost = Math.max(0, netDelta);
  if (active.credits < cost) return campaign;

  const updated = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    credits: g.credits - cost,
    roster: g.roster.map((f) => {
      if (f.id !== fighterId) return f;
      const nextStats = applyGeneSmithStats(f.stats, origin, validUpgrades);
      return {
        ...f,
        geneSmith: origin,
        ...(validUpgrades.length > 0 ? { geneSmithUpgrades: validUpgrades } : {}),
        stats: nextStats,
        cost: Math.max(15, f.cost + netDelta),
      };
    }),
  }));

  const label = formatGeneSmithLabel(origin, validUpgrades);
  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary: `${fighter.name} underwent Goliath Gene-Smithing: ${label} (${cost} Cr).`,
        outcome: 'event' as const,
      },
      ...campaign.history,
    ].slice(0, 24),
  };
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
    return { ...nextGang, rareTradeRoll: computeRareTradeRoll(nextGang, campaign.campaignMode || 'dominion') };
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
  const price = computeItemPriceBreakdown(campaign, active.id, beast.cost, {
    source,
    category: 'beast',
    itemId: beastId,
  }).finalCost;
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
  const price = computeItemPriceBreakdown(campaign, active.id, att.cost, {
    source,
    category: 'attachment',
    itemId: attachmentId,
  }).finalCost;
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
  const price = computeItemPriceBreakdown(campaign, active.id, bionic.cost, {
    source,
    category: 'bionic',
    itemId: bionicId,
  }).finalCost;
  if (active.credits < price) return campaign;

  let curedInjuryName: string | null = null;
  const updated = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    credits: g.credits - price,
    roster: g.roster.map((f) => {
      if (f.id !== fighterId) return f;
      const nextStats = { ...f.stats };
      const nextInjuries = [...f.injuries];

      // Cure matching lasting injury (or first negative lasting injury if keyword matches / general cyber)
      let cureIdx = -1;
      if (bionic.curesKeyword) {
        const kw = bionic.curesKeyword.toLowerCase();
        cureIdx = nextInjuries.findIndex(
          (inj) => inj.name.toLowerCase().includes(kw) || inj.id.toLowerCase().includes(kw)
        );
      }
      if (cureIdx < 0 && nextInjuries.length > 0) {
        cureIdx = nextInjuries.findIndex(
          (inj) => inj.id !== 'out_cold' && inj.id !== 'impressive_scars'
        );
      }
      if (cureIdx < 0 && nextInjuries.length > 0) {
        cureIdx = nextInjuries.findIndex((inj) => inj.id !== 'out_cold');
      }
      if (cureIdx >= 0) {
        const cured = nextInjuries[cureIdx];
        curedInjuryName = cured.name;
        if (cured.statPenalty) {
          if (cured.statPenalty.ws) {
            nextStats.ws = Math.min(6, Math.max(2, nextStats.ws - cured.statPenalty.ws));
          }
          if (cured.statPenalty.bs) {
            nextStats.bs = Math.min(6, Math.max(2, nextStats.bs - cured.statPenalty.bs));
          }
          if (cured.statPenalty.cl) {
            nextStats.cl = Math.min(10, Math.max(3, nextStats.cl - cured.statPenalty.cl));
          }
          if (cured.statPenalty.ld) {
            nextStats.ld = Math.min(10, Math.max(3, nextStats.ld - cured.statPenalty.ld));
          }
          if (cured.statPenalty.i) {
            nextStats.i = Math.min(6, Math.max(2, nextStats.i - cured.statPenalty.i));
          }
          if (cured.statPenalty.m) {
            nextStats.m = Math.min(5, Math.max(2, nextStats.m - cured.statPenalty.m));
          }
          if (cured.statPenalty.s) {
            nextStats.s = Math.min(6, Math.max(1, nextStats.s - cured.statPenalty.s));
          }
          if (cured.statPenalty.t) {
            nextStats.t = Math.min(6, Math.max(1, nextStats.t - cured.statPenalty.t));
          }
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
    roster: g.roster.map((f) => {
      if (f.id !== fighterId) return f;
      const oldNameCost = f.legendaryName ? LEGENDARY_NAMES[f.legendaryName]?.cost ?? 0 : 0;
      return {
        ...f,
        legendaryName: nameId,
        cost: Math.max(20, f.cost - oldNameCost + def.cost),
      };
    }),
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

export function forgeGuildAlliance(
  campaign: CampaignState,
  guildId: GuildAllianceId
): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  const def = GUILD_ALLIANCES[guildId];
  if (!def) return campaign;
  if (active.guildAlliance && !active.guildAlliance.brokePact && active.guildAlliance.guildId === guildId) {
    return campaign;
  }

  const updated = updatePlayerGang(campaign, active.id, (g) => {
    const nextGang: CampaignPlayerGang = {
      ...g,
      guildAlliance: {
        guildId,
        standing: 'loyal',
        cyclesHeld: 0,
        brokePact: false,
      },
    };
    return { ...nextGang, rareTradeRoll: computeRareTradeRoll(nextGang, campaign.campaignMode || 'dominion') };
  });

  const catLabel = ALLIANCE_CATEGORY_META[def.category]?.label || 'Faction';

  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary: `${active.name} forged a ${catLabel} Alliance with ${def.name} (${def.campaignPerkTitle}).`,
        outcome: 'event' as const,
      },
      ...campaign.history,
    ].slice(0, 24),
  };
  saveCampaign(next);
  return next;
}

export function dissolveGuildAlliance(campaign: CampaignState): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  if (!active.guildAlliance) return campaign;
  const oldDef = GUILD_ALLIANCES[active.guildAlliance.guildId];

  const updated = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    guildAlliance: null,
  }));

  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary: `${active.name} dissolved their alliance with ${oldDef?.shortName || 'their patron'}.`,
        outcome: 'event' as const,
      },
      ...campaign.history,
    ].slice(0, 24),
  };
  saveCampaign(next);
  return next;
}

export function hireDramatisPersonae(
  campaign: CampaignState,
  dramatisId: DramatisPersonaeId
): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  const def = DRAMATIS_PERSONAE[dramatisId];
  if (!def) return campaign;
  if (active.hiredDramatis === dramatisId) return campaign;
  const alignment = active.alignment || (active.houseId === 'chaos_helot' ? 'outlaw' : 'law_abiding');
  if (def.alignment !== 'any' && def.alignment !== alignment) return campaign;
  if (active.credits < def.contractCost) return campaign;

  const updated = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    credits: g.credits - def.contractCost,
    hiredDramatis: dramatisId,
  }));

  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary: `${active.name} hired Dramatis Personae ${def.name} (${def.epithet}) for ${def.contractCost} Cr for the next battle!`,
        outcome: 'event' as const,
      },
      ...campaign.history,
    ].slice(0, 24),
  };
  saveCampaign(next);
  return next;
}

export function setChaosPatron(
  campaign: CampaignState,
  patronId: ChaosPatronId
): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  if (active.houseId !== 'chaos_helot' || !(patronId in CHAOS_PATRONS)) return campaign;
  const def = CHAOS_PATRONS[patronId];

  const updated = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    chaosPatron: patronId,
  }));

  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary: `${active.name} dedicated their Dark Altar to ${def.name} (${def.boonTitle}).`,
        outcome: 'event' as const,
      },
      ...campaign.history,
    ].slice(0, 24),
  };
  saveCampaign(next);
  return next;
}

export function performDarkRitual(campaign: CampaignState): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  if (active.houseId !== 'chaos_helot' || active.darkRitualActive) return campaign;
  const patronId: ChaosPatronId = active.chaosPatron || 'khorne';
  const patron = CHAOS_PATRONS[patronId];

  const d1 = Math.floor(Math.random() * 6) + 1;
  const d2 = Math.floor(Math.random() * 6) + 1;
  const roll = d1 + d2;

  let summary: string;
  let outcome: 'win' | 'loss' | 'event' = 'event';
  let ritualSucceeded = false;
  let spawnMutatedId: string | null = null;
  let spawnVictimName: string | null = null;

  if (roll === 2) {
    // Double 1s: Catastrophic Warp Surge — lowest-cost non-Leader Cultist mutates into a Chaos Spawn!
    const candidates = active.roster
      .filter((f) => f.role !== 'Leader' && !f.chaosSpawn)
      .sort((a, b) => a.cost - b.cost);
    if (candidates.length > 0) {
      spawnMutatedId = candidates[0].id;
      spawnVictimName = candidates[0].name;
      summary = `DARK RITUAL DOUBLE-1 (${d1}+${d2})! Warp energy tore through ${spawnVictimName}, mutating them into a rampaging Chaos Spawn Brute!`;
      outcome = 'loss';
    } else {
      summary = `DARK RITUAL FAILED (${d1}+${d2})! ${patron.name} ignored the cult's blood offerings.`;
      outcome = 'loss';
    }
  } else if (roll >= 7) {
    ritualSucceeded = true;
    summary = `DARK RITUAL ANSWERED (${d1}+${d2}=${roll})! ${patron.name} blessed ${active.name} with ${patron.boonTitle} for the next battle!`;
    outcome = 'win';
  } else {
    summary = `DARK RITUAL FALTERED (${d1}+${d2}=${roll}). ${patron.name} withheld favor (needed 7+).`;
    outcome = 'event';
  }

  const updated = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    darkRitualActive: ritualSucceeded,
    roster: spawnMutatedId
      ? g.roster.map((f) =>
          f.id === spawnMutatedId
            ? {
                ...f,
                name: `${f.name} (Chaos Spawn)`,
                role: 'Brute' as const,
                chaosSpawn: true,
                weapons: ['mutated_claws'],
                armorId: 'cult_robes',
                stats: { m: 4, ws: 3, bs: 6, s: 5, t: 5, w: 3, i: 3, a: 4, ld: 9, cl: 4, sv: 5 },
                cost: Math.max(f.cost, 130),
              }
            : f
        )
      : g.roster,
  }));

  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary,
        outcome,
      },
      ...campaign.history,
    ].slice(0, 24),
  };
  saveCampaign(next);
  return next;
}

export function setVenatorLegacy(
  campaign: CampaignState,
  legacyHouseId: HouseId
): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  if (active.houseId !== 'venators') return campaign;
  const def = VENATOR_LEGACIES.find((l) => l.houseId === legacyHouseId);
  if (!def) return campaign;

  const updated = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    venatorLegacy: legacyHouseId,
  }));

  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary: `${active.name} adopted ${def.name} (${def.bonusDesc}).`,
        outcome: 'event' as const,
      },
      ...campaign.history,
    ].slice(0, 24),
  };
  saveCampaign(next);
  return next;
}

export function setOutcastArchetype(
  campaign: CampaignState,
  archetype: OutcastArchetypeId
): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  if (active.houseId !== 'outcasts' || !(archetype in OUTCAST_ARCHETYPES)) return campaign;
  const def = OUTCAST_ARCHETYPES[archetype];

  const updated = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    outcastArchetype: archetype,
    roster: g.roster.map((f) => {
      if (f.role !== 'Leader') return f;
      const prevWasSurvivor = f.outcastArchetype === 'survivor';
      const nextIsSurvivor = archetype === 'survivor';
      let nextW = f.stats.w;
      if (!prevWasSurvivor && nextIsSurvivor) nextW = Math.min(5, nextW + 1);
      if (prevWasSurvivor && !nextIsSurvivor) nextW = Math.max(3, nextW - 1);
      return {
        ...f,
        outcastArchetype: archetype,
        stats: { ...f.stats, w: nextW },
      };
    }),
  }));

  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary: `${active.name}'s Leader embraced the ${def.name} archetype (${def.statNote}).`,
        outcome: 'event' as const,
      },
      ...campaign.history,
    ].slice(0, 24),
  };
  saveCampaign(next);
  return next;
}

export function petitionHouseFavours(
  campaign: CampaignState
): { campaign: CampaignState; result: HouseFavourResult } | null {
  const active = getActiveCampaignPlayer(campaign);
  if ((active.houseFavoursUsedCycle ?? 0) === campaign.cycle) return null;

  const myRating = computeGangRating(active.roster);
  const allRatings = [
    ...getCampaignPlayers(campaign)
      .filter((p) => p.id !== active.id)
      .map((p) => computeGangRating(p.roster)),
    ...campaign.rivals.map((r) => r.rating),
  ];
  const highestOther = allRatings.length > 0 ? Math.max(...allRatings) : myRating;
  const ratingDeficit = Math.max(0, highestOther - myRating);
  const underdogBonus = Math.min(3, Math.floor(ratingDeficit / 150));

  const result = rollHouseFavoursTable(underdogBonus);

  const updated = updatePlayerGang(campaign, active.id, (g) => {
    const nextRoster = [...g.roster];
    if (result.freeJuve && nextRoster.length < 10) {
      if (g.houseId === 'spyrers') {
        const rig = SPYRER_RIG_SETS.malcadon;
        const f = createFighter(g.houseId, 'Juve', [...rig.bundledWeapons, rig.choices[0].weaponId], undefined, rig.armorId);
        f.wargear = [...rig.bundledWargear];
        nextRoster.push(f);
      } else {
        nextRoster.push(createFighter(g.houseId, 'Juve', ['stub_gun', 'fighting_knife']));
      }
    }
    const nextStash = result.freeWeaponId
      ? [...(g.stashWeapons || []), result.freeWeaponId]
      : [...(g.stashWeapons || [])];
    return {
      ...g,
      credits: g.credits + result.creditsDelta,
      reputation: Math.max(1, g.reputation + result.reputationDelta),
      roster: nextRoster,
      stashWeapons: nextStash,
      houseFavoursUsedCycle: campaign.cycle,
    };
  });

  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary: `House Favours (${result.title}): ${result.summary}`,
        outcome: (result.roll >= 7 ? 'win' : 'event') as 'win' | 'event',
      },
      ...campaign.history,
    ].slice(0, 24),
  };
  saveCampaign(next);
  return { campaign: next, result };
}

export function redeemDataCrystals(campaign: CampaignState, count = 1): CampaignState {
  const active = getActiveCampaignPlayer(campaign);
  const held = active.dataCrystals || 0;
  const toRedeem = Math.min(held, Math.max(1, count));
  if (toRedeem <= 0) return campaign;
  const payout = toRedeem * 35;

  const updated = updatePlayerGang(campaign, active.id, (g) => ({
    ...g,
    credits: g.credits + payout,
    dataCrystals: Math.max(0, (g.dataCrystals || 0) - toRedeem),
  }));

  const next: CampaignState = {
    ...updated,
    history: [
      {
        cycle: campaign.cycle,
        summary: `${active.name} sold ${toRedeem} Underhells Data-Crystal${toRedeem > 1 ? 's' : ''} to Archeotek brokers for +${payout} Cr.`,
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
    ...(active.squatAncestry ? { squatAncestry: active.squatAncestry } : {}),
    ...(active.chaosPatron ? { chaosPatron: active.chaosPatron } : {}),
    ...(active.venatorLegacy ? { venatorLegacy: active.venatorLegacy } : {}),
    createdAt: now,
    updatedAt: now,
  };
  upsertSavedGang(saved);
  return saved;
}
