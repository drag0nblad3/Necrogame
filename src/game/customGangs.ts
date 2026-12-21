import { BRUTE_VARIANTS, FIGHTER_VARIANTS, getAbhumanLineageCostDelta } from '../data/expansionContent';
import { getGeneSmithCostDelta } from '../data/geneSmithing';
import { createStarterRoster, getDefaultGangName } from '../data/houses';
import {
  BIONICS_CATALOG,
  ESCHER_CHEMS,
  EXOTIC_BEASTS,
  LEGENDARY_NAMES,
  WARGEAR_CATALOG,
  WEAPON_ATTACHMENTS,
} from '../data/wargear';
import { ARMOR_CATALOG, WEAPON_CATALOG } from '../data/weapons';
import { Fighter, HouseId, SavedGang } from '../types/game';

const SAVED_GANGS_KEY = 'underhive_dominion_custom_gangs_v1';

export function computeFighterCost(fighter: Fighter, baseRoleCost: number): number {
  const wepCost = fighter.weapons.reduce((s, id) => s + (WEAPON_CATALOG[id]?.cost ?? 0), 0);
  const armorCost = ARMOR_CATALOG[fighter.armorId]?.cost ?? 0;
  const gearCost = (fighter.wargear || []).reduce((s, id) => s + (WARGEAR_CATALOG[id]?.cost ?? 0), 0);
  const attCost = (fighter.attachments || []).reduce((s, id) => s + (WEAPON_ATTACHMENTS[id]?.cost ?? 0), 0);
  const bionicCost = (fighter.bionics || []).reduce((s, id) => s + (BIONICS_CATALOG[id]?.cost ?? 0), 0);
  const beastCost = fighter.exoticBeast ? EXOTIC_BEASTS[fighter.exoticBeast]?.cost ?? 0 : 0;
  const nameCost = fighter.legendaryName ? LEGENDARY_NAMES[fighter.legendaryName]?.cost ?? 0 : 0;
  const armCost = fighter.thirdArm ? 20 : 0;
  const chemCost = fighter.chemElixir
    ? ESCHER_CHEMS.find((c) => c.id === fighter.chemElixir)?.cost ?? 0
    : 0;
  const geneSmithCost = fighter.geneSmith
    ? getGeneSmithCostDelta(fighter.geneSmith, fighter.geneSmithUpgrades)
    : 0;
  const effectiveBaseRoleCost =
    fighter.fighterVariantId && FIGHTER_VARIANTS[fighter.fighterVariantId]
      ? FIGHTER_VARIANTS[fighter.fighterVariantId].cost
      : fighter.role === 'Brute' && fighter.bruteVariantId && BRUTE_VARIANTS[fighter.bruteVariantId]
      ? BRUTE_VARIANTS[fighter.bruteVariantId].cost
      : baseRoleCost;
  const lineageCost = getAbhumanLineageCostDelta(fighter.abhumanLineage, fighter.role);
  return Math.max(
    15,
    effectiveBaseRoleCost +
      lineageCost +
      geneSmithCost +
      wepCost +
      armorCost +
      gearCost +
      attCost +
      bionicCost +
      beastCost +
      nameCost +
      armCost +
      chemCost
  );
}

export function computeSavedGangTotalCost(gang: { fighters: Fighter[] }): number {
  return gang.fighters.reduce((sum, f) => sum + f.cost, 0);
}

export function loadSavedGangs(): SavedGang[] {
  try {
    const raw = localStorage.getItem(SAVED_GANGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as SavedGang[];
  } catch {
    return [];
  }
}

function persistSavedGangs(gangs: SavedGang[]) {
  try {
    localStorage.setItem(SAVED_GANGS_KEY, JSON.stringify(gangs));
  } catch {
    // Ignore storage quota errors
  }
}

export function upsertSavedGang(gang: SavedGang): SavedGang[] {
  const existing = loadSavedGangs();
  const idx = existing.findIndex((g) => g.id === gang.id);
  const updatedGang: SavedGang = {
    ...gang,
    name: gang.name.trim() || getDefaultGangName(gang.houseId),
    updatedAt: Date.now(),
  };
  const next =
    idx >= 0
      ? existing.map((g, i) => (i === idx ? updatedGang : g))
      : [updatedGang, ...existing];
  persistSavedGangs(next);
  return next;
}

export function deleteSavedGang(gangId: string): SavedGang[] {
  const next = loadSavedGangs().filter((g) => g.id !== gangId);
  persistSavedGangs(next);
  return next;
}

export function duplicateSavedGang(gangId: string): SavedGang[] {
  const existing = loadSavedGangs();
  const src = existing.find((g) => g.id === gangId);
  if (!src) return existing;
  const now = Date.now();
  const copy: SavedGang = {
    ...src,
    id: `gang_${now}_${Math.random().toString(36).slice(2, 6)}`,
    name: `${src.name} (Copy)`,
    fighters: cloneRosterForBattle(src.fighters),
    createdAt: now,
    updatedAt: now,
  };
  const next = [copy, ...existing];
  persistSavedGangs(next);
  return next;
}

export function createDraftGang(houseId: HouseId, includeStarter = true): SavedGang {
  const now = Date.now();
  return {
    id: `gang_${now}_${Math.random().toString(36).slice(2, 6)}`,
    name: `${getDefaultGangName(houseId)} Custom`,
    houseId,
    fighters: includeStarter ? createStarterRoster(houseId) : [],
    budgetCredits: 1000,
    ...(houseId === 'squats' ? { squatAncestry: 'vartijan' as const } : {}),
    ...(houseId === 'chaos_helot' ? { chaosPatron: 'khorne' as const } : {}),
    ...(houseId === 'venators' ? { venatorLegacy: 'orlock' as const } : {}),
    createdAt: now,
    updatedAt: now,
  };
}

export function cloneRosterForBattle(roster: Fighter[]): Fighter[] {
  const salt = `${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
  return roster.map((f, idx) => ({
    ...f,
    id: `f_${f.houseId}_${salt}_${idx}`,
    stats: { ...f.stats },
    weapons: [...f.weapons],
    wargear: f.wargear ? [...f.wargear] : [],
    attachments: f.attachments ? [...f.attachments] : [],
    bionics: f.bionics ? [...f.bionics] : [],
    exoticBeast: f.exoticBeast,
    legendaryName: f.legendaryName,
    thirdArm: f.thirdArm,
    geneSmith: f.geneSmith,
    geneSmithUpgrades: f.geneSmithUpgrades ? [...f.geneSmithUpgrades] : undefined,
    chemElixir: f.chemElixir,
    rigUpgrades: f.rigUpgrades,
    abhumanLineage: f.abhumanLineage,
    bruteVariantId: f.bruteVariantId,
    fighterVariantId: f.fighterVariantId,
    wyrdPowers: f.wyrdPowers ? [...f.wyrdPowers] : undefined,
    outcastArchetype: f.outcastArchetype,
    injuries: f.injuries.map((inj) => ({ ...inj })),
    skills: [...f.skills],
  }));
}
