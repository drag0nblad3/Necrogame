import {
  Fighter,
  FighterStats,
  GeneSmithOriginId,
  GeneSmithUpgradeId,
  PriceBreakdown,
  PriceModifierReason,
} from '../types/game';
import { ABHUMAN_LINEAGES, getAbhumanLineageCostDelta } from './expansionContent';

export interface GeneSmithOriginDef {
  id: GeneSmithOriginId;
  name: string;
  shortLabel: string;
  baseCost: number;
  accentColor: string;
  tagline: string;
  summary: string;
  rulesNote: string;
}

export interface GeneSmithUpgradeDef {
  id: GeneSmithUpgradeId;
  origin: GeneSmithOriginId;
  name: string;
  costDelta: number; // negative for Vatborn flaw discounts
  isFlaw?: boolean;
  statTag: string;
  summary: string;
  battleEffect: string;
}

export const GENE_SMITH_ORIGINS: Record<GeneSmithOriginId, GeneSmithOriginDef> = {
  vatborn: {
    id: 'vatborn',
    name: 'Vatborn',
    shortLabel: 'Vatborn',
    baseCost: 0,
    accentColor: '#ef4444',
    tagline: 'Clone-vat labor stock & raw muscle',
    summary:
      'Grown in House Goliath flesh-vats. Base 0 Cr — take cost-reducing flaws for cheap chaff or stack raw Strength, Toughness, and armored hide.',
    rulesNote: 'Up to 2 upgrades (max 1 cost-reducing Vatborn flaw).',
  },
  natborn: {
    id: 'natborn',
    name: 'Natborn',
    shortLabel: 'Natborn',
    baseCost: 10,
    accentColor: '#f59e0b',
    tagline: 'Naturally born forge aristocracy',
    summary:
      'Rare naturally conceived Goliaths prized for sharper instincts, steel nerves, and elite Tyrant leadership (+10 Cr base).',
    rulesNote: 'Up to 2 Natborn upgrades.',
  },
  unborn: {
    id: 'unborn',
    name: 'Unborn',
    shortLabel: 'Unborn',
    baseCost: 5,
    accentColor: '#38bdf8',
    tagline: 'Outsiders assimilated into the Clan',
    summary:
      'Hive-drifters and exiles inducted through brutal gene-treatments. Unlocks speed, marksmanship, sump resilience, and Trading Post savvy (+5 Cr base).',
    rulesNote: 'Up to 2 Unborn upgrades.',
  },
};

export const GENE_SMITH_ORIGIN_LIST: GeneSmithOriginDef[] = [
  GENE_SMITH_ORIGINS.vatborn,
  GENE_SMITH_ORIGINS.natborn,
  GENE_SMITH_ORIGINS.unborn,
];

export const GENE_SMITH_UPGRADES: Record<GeneSmithUpgradeId, GeneSmithUpgradeDef> = {
  // === VATBORN (6: 2 flaws + 4 enhancements) ===
  terminal_biology: {
    id: 'terminal_biology',
    origin: 'vatborn',
    name: 'Terminal Biology',
    costDelta: -15,
    isFlaw: true,
    statTag: '-15 Cr · Fragile',
    summary: 'Accelerated vat degeneration cuts hire cost by 15 Cr, at the price of -1 Injury survival in battle.',
    battleEffect: 'Suffers -1 Injury resilience when wounded (easier to take Out of Action).',
  },
  proto_goliath: {
    id: 'proto_goliath',
    origin: 'vatborn',
    name: 'Proto-Goliath',
    costDelta: -10,
    isFlaw: true,
    statTag: '-10 Cr · -1 BS / -1 Cl',
    summary: 'Crude early-batch vat template cuts hire cost by 10 Cr, reducing Ballistic Skill and Cool by 1.',
    battleEffect: 'Lower BS (+1 worse) and Cool (+1 worse), ideal for inexpensive melee bruisers.',
  },
  muscle_bound: {
    id: 'muscle_bound',
    origin: 'vatborn',
    name: 'Muscle-Bound',
    costDelta: 15,
    statTag: '+1 S',
    summary: 'Hypertrophied vat-fibers permanently increase Strength by +1 (max 6).',
    battleEffect: '+1 Strength for devastating close-combat strikes and thrown grenades.',
  },
  dermal_hardening: {
    id: 'dermal_hardening',
    origin: 'vatborn',
    name: 'Dermal Hardening',
    costDelta: 15,
    statTag: '+1 T',
    summary: 'Ossified sub-dermal plates permanently increase Toughness by +1 (max 6).',
    battleEffect: '+1 Toughness against all ranged and melee attacks.',
  },
  over_developed_musculature: {
    id: 'over_developed_musculature',
    origin: 'vatborn',
    name: 'Over-Developed Musculature',
    costDelta: 20,
    statTag: '+1 A · No Unwieldy',
    summary: 'Monstrous upper-body frame grants +1 Attack and ignores Unwieldy (2 AP) recoil on Heavy weapons.',
    battleEffect: '+1 Melee Attack, ignores Unwieldy 2 AP penalty, and resists Knockback.',
  },
  corrupted_slough: {
    id: 'corrupted_slough',
    origin: 'vatborn',
    name: 'Corrupted Slough',
    costDelta: 15,
    statTag: '+1 Sv · Gas Resist',
    summary: 'Thick calcified hide permanently improves Armor Save by +1 (min 3+) and grants +2 T vs Gas & Toxin.',
    battleEffect: '+1 Armor Save and +2 Toughness against Gas/Toxin attacks.',
  },

  // === NATBORN (4) ===
  prime_specimen: {
    id: 'prime_specimen',
    origin: 'natborn',
    name: 'Prime Specimen',
    costDelta: 20,
    statTag: '+1 WS · +1 BS',
    summary: 'Peak genetic bloodline permanently improves both Weapon Skill and Ballistic Skill by +1 (min 2+).',
    battleEffect: 'Sharper combat accuracy in both shooting and close combat.',
  },
  iron_willed: {
    id: 'iron_willed',
    origin: 'natborn',
    name: 'Iron-Willed',
    costDelta: 15,
    statTag: '+1 Cl · +1 Ld · Nerve',
    summary: 'Unflinching Natborn resolve improves Cool and Leadership by +1 and resists Broken morale.',
    battleEffect: 'Auto-passes Nerve checks and bolsters gang Bottle resistance.',
  },
  tyrants_own: {
    id: 'tyrants_own',
    origin: 'natborn',
    name: "Tyrant's Own",
    costDelta: 20,
    statTag: '+1 W · +1 Cl',
    summary: 'Forged to lead the House — grants +1 Max Wound (max 5) and +1 Cool.',
    battleEffect: 'Extra Wound pool for frontline durability.',
  },
  scarred_veteran: {
    id: 'scarred_veteran',
    origin: 'natborn',
    name: 'Scarred Veteran',
    costDelta: 15,
    statTag: 'Grit · Injury Resist',
    summary: 'Hardened by furnace brawls — grants +1 Injury survival and reduces multi-damage hits by 1 (min 1).',
    battleEffect: 'Built-in True Grit damage reduction and +1 Injury survival in skirmishes.',
  },

  // === UNBORN (4) ===
  wasteland_cunning: {
    id: 'wasteland_cunning',
    origin: 'unborn',
    name: 'Wasteland Cunning',
    costDelta: 15,
    statTag: '+2" M · +1 I',
    summary: 'Lean outsider frame permanently increases Movement by +1 tile (+2") and Initiative by +1 (min 2+).',
    battleEffect: 'Faster flanking, longer charges, and safer climbs on elevated gantries.',
  },
  outsiders_eye: {
    id: 'outsiders_eye',
    origin: 'unborn',
    name: "Outsider's Eye",
    costDelta: 15,
    statTag: '+1 BS · Aim Pierce',
    summary: 'Trained beyond the furnaces — permanently improves Ballistic Skill by +1 and Aiming ignores Half Cover.',
    battleEffect: '+1 BS and Aimed ranged shots ignore Half Cover penalties.',
  },
  sump_survivor: {
    id: 'sump_survivor',
    origin: 'unborn',
    name: 'Sump Survivor',
    costDelta: 10,
    statTag: 'Hazard Immune · +1 Cl',
    summary: 'Raised in toxic badzones — immune to Toxic Sump Gas & Acid Rain and gains +1 Cool.',
    battleEffect: 'Complete immunity to Toxic Gas clouds and Acid Rain save penalties.',
  },
  guild_taught_savant: {
    id: 'guild_taught_savant',
    origin: 'unborn',
    name: 'Guild-Taught Savant',
    costDelta: 15,
    statTag: 'Trade Access · +1 Ld',
    summary: 'Former guild runner — grants Trading Post & Black Market access (even for Gangers) and +1 Leadership.',
    battleEffect: 'Unlocks Trading Post / Black Market equipment access and adds Savvy Trader discount support.',
  },
};

export const GENE_SMITH_UPGRADE_LIST: GeneSmithUpgradeDef[] = Object.values(GENE_SMITH_UPGRADES);

export function getGeneSmithUpgradesForOrigin(origin: GeneSmithOriginId): GeneSmithUpgradeDef[] {
  return GENE_SMITH_UPGRADE_LIST.filter((u) => u.origin === origin);
}

/**
 * Returns the total credit delta of a fighter's Gene-Smithing configuration.
 * Backward compatible with legacy saves that stored `geneSmith: 'natborn' | 'vatborn'`
 * without a `geneSmithUpgrades` array.
 */
export function getGeneSmithCostDelta(
  origin?: GeneSmithOriginId,
  upgrades?: GeneSmithUpgradeId[]
): number {
  if (!origin) return 0;
  // Legacy campaign fighters had flat Natborn (25) or Vatborn (20) with no upgrade list
  if (upgrades === undefined) {
    if (origin === 'natborn') return 25;
    if (origin === 'vatborn') return 20;
    return GENE_SMITH_ORIGINS[origin]?.baseCost ?? 0;
  }
  const originBase = GENE_SMITH_ORIGINS[origin]?.baseCost ?? 0;
  const upgradeSum = upgrades.reduce((sum, id) => {
    const def = GENE_SMITH_UPGRADES[id];
    return def && def.origin === origin ? sum + def.costDelta : sum;
  }, 0);
  return originBase + upgradeSum;
}

/**
 * Applies Gene-Smithing stat modifiers onto a clean base FighterStats object.
 * Does NOT mutate the input object.
 */
export function applyGeneSmithStats(
  baseStats: FighterStats,
  origin?: GeneSmithOriginId,
  upgrades?: GeneSmithUpgradeId[]
): FighterStats {
  const s: FighterStats = { ...baseStats };
  if (!origin) return s;

  // Legacy preset compatibility when no upgrade array was recorded
  if (upgrades === undefined) {
    if (origin === 'natborn') {
      s.cl = Math.max(3, s.cl - 1);
      s.ld = Math.max(3, s.ld - 1);
      s.ws = Math.max(2, s.ws - 1);
    } else if (origin === 'vatborn') {
      s.s = Math.min(6, s.s + 1);
      s.t = Math.min(6, s.t + 1);
    }
    return s;
  }

  for (const id of upgrades) {
    const def = GENE_SMITH_UPGRADES[id];
    if (!def || def.origin !== origin) continue;
    switch (id) {
      case 'proto_goliath':
        s.bs = Math.min(6, s.bs + 1);
        s.cl = Math.min(9, s.cl + 1);
        break;
      case 'muscle_bound':
        s.s = Math.min(6, s.s + 1);
        break;
      case 'dermal_hardening':
        s.t = Math.min(6, s.t + 1);
        break;
      case 'over_developed_musculature':
        s.a = Math.min(5, s.a + 1);
        break;
      case 'corrupted_slough':
        s.sv = Math.max(2, s.sv - 1);
        break;
      case 'prime_specimen':
        s.ws = Math.max(2, s.ws - 1);
        s.bs = Math.max(2, s.bs - 1);
        break;
      case 'iron_willed':
        s.cl = Math.max(3, s.cl - 1);
        s.ld = Math.max(3, s.ld - 1);
        break;
      case 'tyrants_own':
        s.w = Math.min(5, s.w + 1);
        s.cl = Math.max(3, s.cl - 1);
        break;
      case 'wasteland_cunning':
        s.m = Math.min(5, s.m + 1);
        s.i = Math.max(2, s.i - 1);
        break;
      case 'outsiders_eye':
        s.bs = Math.max(2, s.bs - 1);
        break;
      case 'sump_survivor':
        s.cl = Math.max(3, s.cl - 1);
        break;
      case 'guild_taught_savant':
        s.ld = Math.max(3, s.ld - 1);
        break;
      default:
        break;
    }
  }
  return s;
}

export function hasGeneSmithUpgrade(
  fighter: Pick<Fighter, 'geneSmith' | 'geneSmithUpgrades'>,
  upgradeId: GeneSmithUpgradeId
): boolean {
  return Boolean(fighter.geneSmith && fighter.geneSmithUpgrades?.includes(upgradeId));
}

export function formatGeneSmithLabel(
  origin?: GeneSmithOriginId,
  upgrades?: GeneSmithUpgradeId[]
): string {
  if (!origin) return 'Standard Goliath';
  const originName = GENE_SMITH_ORIGINS[origin]?.shortLabel || origin;
  if (upgrades === undefined) {
    return origin === 'natborn' ? 'Natborn (Legacy +WS/Cl/Ld)' : 'Vatborn (Legacy +S/T)';
  }
  if (upgrades.length === 0) return originName;
  const names = upgrades
    .map((id) => GENE_SMITH_UPGRADES[id]?.name)
    .filter(Boolean)
    .join(', ');
  return `${originName}: ${names}`;
}

export function canToggleGeneSmithUpgrade(
  origin: GeneSmithOriginId,
  currentUpgrades: GeneSmithUpgradeId[],
  targetId: GeneSmithUpgradeId
): { allowed: boolean; reason?: string } {
  const def = GENE_SMITH_UPGRADES[targetId];
  if (!def || def.origin !== origin) {
    return { allowed: false, reason: 'Belongs to another Gene-Smith origin' };
  }
  if (currentUpgrades.includes(targetId)) {
    return { allowed: true };
  }
  if (currentUpgrades.length >= 2) {
    return { allowed: false, reason: 'Maximum 2 Gene-Smith upgrades per fighter' };
  }
  if (def.isFlaw && currentUpgrades.some((id) => GENE_SMITH_UPGRADES[id]?.isFlaw)) {
    return { allowed: false, reason: 'Maximum 1 cost-reducing Vatborn flaw per fighter' };
  }
  return { allowed: true };
}

/**
 * Builds a PriceBreakdown for a fighter's negative cost-reducing creation traits
 * (such as Vatborn flaws or Venator Ratling lineage) so Gang Forge can highlight them.
 */
export function buildCreationDiscountBreakdown(
  fighter: Pick<Fighter, 'houseId' | 'role' | 'geneSmith' | 'geneSmithUpgrades' | 'abhumanLineage'>,
  finalCost: number
): PriceBreakdown {
  const reasons: PriceModifierReason[] = [];
  let totalDiscount = 0;

  if (fighter.houseId === 'goliath' && fighter.geneSmith && fighter.geneSmithUpgrades?.length) {
    for (const uid of fighter.geneSmithUpgrades) {
      const upg = GENE_SMITH_UPGRADES[uid];
      if (upg && upg.origin === fighter.geneSmith && upg.costDelta < 0) {
        totalDiscount += Math.abs(upg.costDelta);
        reasons.push({
          label: `Vatborn Flaw: ${upg.name}`,
          effect: `${upg.costDelta} Cr`,
          detail: `${upg.statTag} — lowers fighter founding/hire cost.`,
        });
      }
    }
  }

  if (fighter.houseId === 'venators' && fighter.abhumanLineage) {
    const lineageDelta = getAbhumanLineageCostDelta(fighter.abhumanLineage, fighter.role);
    if (lineageDelta < 0) {
      totalDiscount += Math.abs(lineageDelta);
      reasons.push({
        label: `${ABHUMAN_LINEAGES[fighter.abhumanLineage].name} Lineage`,
        effect: `${lineageDelta} Cr`,
        detail: 'Smaller abhuman physique lowers Venator founding/hire cost.',
      });
    }
  }

  const baseCost = finalCost + totalDiscount;
  const totalSaved = Math.max(0, baseCost - finalCost);
  const percentOff = baseCost > 0 && totalSaved > 0 ? Math.round((totalSaved / baseCost) * 100) : 0;
  return {
    baseCost,
    finalCost,
    totalSaved,
    hasDiscount: totalSaved > 0 && reasons.length > 0,
    percentOff,
    reasons,
  };
}
