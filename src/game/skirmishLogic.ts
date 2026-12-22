import {
  CHAOS_PATRONS,
  HOUSE_SIGNATURE_CARD,
  SUB_PLOTS,
  createActiveSubPlot,
  rollBadzoneRoundEvent,
} from '../data/expansionContent';
import { hasGeneSmithUpgrade } from '../data/geneSmithing';
import { HOUSES, createFighter } from '../data/houses';
import { BOARD_SIZES } from '../data/missions';
import {
  HOUSE_ACTIVE_RULES,
  SKILL_CATALOG,
  UNDERDOG_CARD_LIST,
  UNDERDOG_TACTICS_CARDS,
  getDefaultSkillsForRole,
} from '../data/skills';
import { CAWDOR_FAITH_ACTS, WARGEAR_CATALOG, WYRD_POWERS, getWyrdPowersForFighter } from '../data/wargear';
import { WEAPON_CATALOG } from '../data/weapons';
import { createEmptyBattleStats } from './battleAwards';
import {
  ActiveBadzoneEvent,
  ActiveSubPlotState,
  AiDifficulty,
  ArenaBlueprint,
  ArenaTile,
  BadzoneConditionId,
  BattleKillEvent,
  BionicId,
  BoobyTrap,
  BoobyTrapType,
  CampaignMode,
  ChaosPatronId,
  CombatLogEntry,
  DiceDieResult,
  DiceRollBreakdown,
  DiceRollStage,
  FaithActId,
  Fighter,
  FighterBattleStats,
  FighterRivalry,
  GravitonZone,
  GuildAllianceId,
  HouseId,
  OutcastArchetypeId,
  SkillId,
  SkirmishFighter,
  SkirmishState,
  SkirmishVfxEvent,
  SmokeCloud,
  SquatAncestryId,
  SubPlotId,
  SwarmHazard,
  TacticsCardId,
  ToxicGasCloud,
  WargearId,
  Weapon,
  WeaponAttachmentId,
  WyrdPowerId,
} from '../types/game';

function addBattleStats(
  f: SkirmishFighter,
  delta: Partial<FighterBattleStats>
): FighterBattleStats {
  const prev = f.battleStats || createEmptyBattleStats();
  return {
    shotsFired: prev.shotsFired + (delta.shotsFired || 0),
    shotsHit: prev.shotsHit + (delta.shotsHit || 0),
    meleeSwings: prev.meleeSwings + (delta.meleeSwings || 0),
    meleeHits: prev.meleeHits + (delta.meleeHits || 0),
    woundsDealt: prev.woundsDealt + (delta.woundsDealt || 0),
    rangedWounds: prev.rangedWounds + (delta.rangedWounds || 0),
    meleeWounds: prev.meleeWounds + (delta.meleeWounds || 0),
    kills: prev.kills + (delta.kills || 0),
    meleeKills: prev.meleeKills + (delta.meleeKills || 0),
    savesMade: prev.savesMade + (delta.savesMade || 0),
    barrelsDetonated: prev.barrelsDetonated + (delta.barrelsDetonated || 0),
    objectivesSecured: prev.objectivesSecured + (delta.objectivesSecured || 0),
    damageTaken: prev.damageTaken + (delta.damageTaken || 0),
  };
}

function appendKillEvents(
  state: SkirmishState,
  events: Omit<BattleKillEvent, 'id'>[]
): BattleKillEvent[] {
  if (events.length === 0) return state.killFeed || [];
  const base = state.killFeed || [];
  const stamped = events.map((ev, idx) => ({
    ...ev,
    id: `kill_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
  }));
  return [...base, ...stamped];
}

function d6(): number {
  return Math.floor(Math.random() * 6) + 1;
}

function twoD6(): number {
  return d6() + d6();
}

export const MOVE_GRID_STEP = 0.25;
export const BASE_CLEARANCE_RADIUS = 0.68;
export const MELEE_ENGAGE_RANGE = 1.25;
export const VERSATILE_MELEE_RANGE = 2.25;
export const INTERACT_RANGE = 1.35;

export function snapQuarterCoord(v: number): number {
  return Math.round(v * 4) / 4;
}

export function coordKey(x: number, z: number): string {
  return `${Math.round(x * 4)},${Math.round(z * 4)}`;
}

export function coordsMatch(ax: number, az: number, bx: number, bz: number): boolean {
  return Math.abs(ax - bx) < 0.02 && Math.abs(az - bz) < 0.02;
}

export function formatInches(dist: number): string {
  const rounded = Math.round(dist * 4) / 4;
  return `${Number.isInteger(rounded) ? rounded.toString() : rounded.toFixed(2).replace(/0$/, '')}"`;
}

export function getTile(arena: ArenaBlueprint, x: number, z: number): ArenaTile | undefined {
  const ix = Math.round(x);
  const iz = Math.round(z);
  if (ix < 0 || iz < 0 || ix >= arena.width || iz >= arena.depth) return undefined;
  return arena.tiles[iz * arena.width + ix];
}

export function tileDistance(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(ax - bx, az - bz);
}

export function gridSteps(ax: number, az: number, bx: number, bz: number): number {
  return Math.abs(ax - bx) + Math.abs(az - bz);
}

export function isTileOccupied(
  fighters: SkirmishFighter[],
  x: number,
  z: number,
  ignoreId?: string,
  elevation?: number
): boolean {
  return fighters.some(
    (f) =>
      f.id !== ignoreId &&
      f.condition !== 'out_of_action' &&
      (elevation === undefined || f.elevation === elevation) &&
      tileDistance(f.x, f.z, x, z) < BASE_CLEARANCE_RADIUS
  );
}

export function isDoorClosed(state: SkirmishState, x: number, z: number): boolean {
  return Boolean(state.doorStates[`${Math.round(x)},${Math.round(z)}`]);
}

function hasSkill(fighter: SkirmishFighter, skill: SkillId): boolean {
  return fighter.skills.includes(skill);
}

export function hasWargear(fighter: SkirmishFighter, id: WargearId): boolean {
  return Boolean(fighter.wargear && fighter.wargear.includes(id));
}

export function hasAttachment(fighter: SkirmishFighter, id: WeaponAttachmentId): boolean {
  if (fighter.depletedLimitedAttachments?.includes(id)) return false;
  return Boolean(fighter.attachments && fighter.attachments.includes(id));
}

export const LIMITED_AMMO_ATTACHMENTS: WeaponAttachmentId[] = [
  'dumdum_rounds',
  'hotshot_las_pack',
  'executioner_ammo',
  'inferno_ammo',
  'rad_rounds',
];

export function getWeaponMode(fighter: SkirmishFighter, weaponId: string): 'primary' | 'alt' {
  return fighter.weaponModes?.[weaponId] === 'alt' ? 'alt' : 'primary';
}

export function getEffectiveWeapon(fighter: SkirmishFighter, weapon: Weapon): Weapon {
  if (weapon.altProfile && fighter.weaponModes?.[weapon.id] === 'alt') {
    const alt = weapon.altProfile;
    return {
      ...weapon,
      name: `${weapon.name} (${alt.label})`,
      shortRange: alt.shortRange,
      longRange: alt.longRange,
      accShort: alt.accShort,
      accLong: alt.accLong,
      strength: alt.strength,
      ap: alt.ap,
      damage: alt.damage,
      ammo: alt.ammo,
      traits: alt.traits,
      visualType: alt.visualType ?? weapon.visualType,
    };
  }
  return weapon;
}

export function getWeaponProfileKey(weapon: Weapon, mode: 'primary' | 'alt'): string {
  return weapon.traits.includes('Combi') && mode === 'alt' ? `${weapon.id}::alt` : weapon.id;
}

export function isWeaponProfileSpent(
  fighter: SkirmishFighter,
  weapon: Weapon,
  modeOverride?: 'primary' | 'alt'
): boolean {
  const mode = modeOverride ?? getWeaponMode(fighter, weapon.id);
  const key = mode === 'alt' ? `${weapon.id}::alt` : weapon.id;
  return Boolean(fighter.spentSingleShotIds?.includes(key));
}

export function isWeaponProfileOutOfAmmo(
  fighter: SkirmishFighter,
  weapon: Weapon,
  modeOverride?: 'primary' | 'alt'
): boolean {
  const mode = modeOverride ?? getWeaponMode(fighter, weapon.id);
  const key = getWeaponProfileKey(weapon, mode);
  return fighter.outOfAmmoIds.includes(key);
}

export function getFighterMeleeWeapons(fighter: SkirmishFighter): Weapon[] {
  return fighter.weapons.filter((w) => {
    if (w.category === 'Melee') return true;
    if (w.traits.includes('Sidearm')) {
      return !isWeaponProfileSpent(fighter, w, 'primary') && !isWeaponProfileOutOfAmmo(fighter, w, 'primary');
    }
    return false;
  });
}

export function setFighterWeaponMode(
  state: SkirmishState,
  fighterId: string,
  weaponId: string,
  mode: 'primary' | 'alt'
): SkirmishState {
  return {
    ...state,
    fighters: state.fighters.map((f) =>
      f.id === fighterId
        ? {
            ...f,
            selectedWeaponId: weaponId,
            weaponModes: { ...(f.weaponModes || {}), [weaponId]: mode },
          }
        : f
    ),
  };
}

export function setFighterMeleeWeapon(
  state: SkirmishState,
  fighterId: string,
  weaponId: string
): SkirmishState {
  return {
    ...state,
    fighters: state.fighters.map((f) =>
      f.id === fighterId
        ? {
            ...f,
            selectedMeleeWeaponId: weaponId,
          }
        : f
    ),
  };
}

export function setFighterMeleeMode(
  state: SkirmishState,
  fighterId: string,
  mode: 'single' | 'split'
): SkirmishState {
  return {
    ...state,
    fighters: state.fighters.map((f) =>
      f.id === fighterId
        ? {
            ...f,
            meleeAttackMode: mode,
          }
        : f
    ),
  };
}

export function hasBionic(fighter: SkirmishFighter, id: BionicId): boolean {
  return Boolean(fighter.bionics && fighter.bionics.includes(id));
}

export function getEffectiveTileElevation(state: SkirmishState, tile: ArenaTile): number {
  if (tile.fragile && state.collapsedTiles?.includes(`${tile.x},${tile.z}`)) {
    return 0;
  }
  return tile.elevation;
}

export function getShootApCost(fighter: SkirmishFighter, weapon: Weapon): number {
  if (
    weapon.traits.includes('Unwieldy') &&
    !hasWargear(fighter, 'suspensors') &&
    !hasAttachment(fighter, 'suspensor_web') &&
    !hasSkill(fighter, 'bulging_biceps') &&
    !hasBionic(fighter, 'servo_harness') &&
    !fighter.thirdArm &&
    !hasGeneSmithUpgrade(fighter, 'over_developed_musculature') &&
    fighter.abhumanLineage !== 'ogryn' &&
    fighter.bruteVariantId !== 'servitor_ogryn' &&
    fighter.bruteVariantId !== 'stig_shambler' &&
    fighter.bruteVariantId !== 'orlock_lugger' &&
    fighter.bruteVariantId !== 'outcast_mutated_ogryn'
  ) {
    return 2;
  }
  return 1;
}

export function getEngagedEnemies(state: SkirmishState, fighter: SkirmishFighter): SkirmishFighter[] {
  if (fighter.condition !== 'standing') return [];
  return state.fighters.filter(
    (e) =>
      e.team !== fighter.team &&
      e.condition === 'standing' &&
      e.elevation === fighter.elevation &&
      tileDistance(e.x, e.z, fighter.x, fighter.z) <= MELEE_ENGAGE_RANGE
  );
}

export function isEngaged(state: SkirmishState, fighter: SkirmishFighter): boolean {
  return getEngagedEnemies(state, fighter).length > 0;
}

export function isInFrontArc(watcher: SkirmishFighter, targetX: number, targetZ: number): boolean {
  const dx = targetX - watcher.x;
  const dz = targetZ - watcher.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.01) return true;
  const fx = Math.sin(watcher.facing);
  const fz = Math.cos(watcher.facing);
  const dot = (dx * fx + dz * fz) / len;
  return dot >= -0.05; // ~180° front arc
}

function hasBoon(state: SkirmishState, team: 'player' | 'enemy', boonId: string): boolean {
  const list = team === 'player' ? state.playerTerritoryBoons : state.enemyTerritoryBoons;
  return list.includes(boonId);
}

function normalizeFighterSkills(source: Fighter): SkillId[] {
  const valid = (source.skills || []).filter((s): s is SkillId => s in SKILL_CATALOG);
  if (valid.length > 0) return valid;
  return getDefaultSkillsForRole(source.houseId, source.role);
}

export function toSkirmishFighter(
  source: Fighter,
  team: 'player' | 'enemy',
  x: number,
  z: number,
  elevation: number,
  idx: number,
  options?: {
    bloodFeast?: boolean;
    ancestry?: SquatAncestryId;
    chaosPatron?: ChaosPatronId | null;
    darkRitualActive?: boolean;
    venatorLegacy?: HouseId | null;
    outcastArchetype?: OutcastArchetypeId | null;
    guildAlliance?: GuildAllianceId | null;
  }
): SkirmishFighter {
  const weapons: Weapon[] = source.weapons
    .map((id) => WEAPON_CATALOG[id])
    .filter((w): w is Weapon => Boolean(w));
  if (weapons.length === 0) {
    weapons.push(WEAPON_CATALOG.fighting_knife);
  }
  const preferredRanged =
    weapons.find((w) => w.category !== 'Melee' && !w.traits.includes('Smoke')) ||
    weapons.find((w) => w.category !== 'Melee') ||
    weapons[0];

  const wargear: WargearId[] = (source.wargear || []).filter((g): g is WargearId => g in WARGEAR_CATALOG);
  const bionics: BionicId[] = [...(source.bionics || [])];
  const attachments: WeaponAttachmentId[] = [...(source.attachments || [])];

  const stats = { ...source.stats };
  if (source.exoticBeast === 'sumpkroc') stats.w += 1;
  if (source.exoticBeast === 'phyrr_cat') stats.i = Math.max(2, stats.i - 1);
  if (bionics.includes('motive_cyber')) stats.m += 1;
  if (bionics.includes('cranial_cyber')) stats.cl = Math.max(3, stats.cl - 2);
  if (bionics.includes('torsonic_cyber')) stats.s += 1;
  if (bionics.includes('bionic_chest')) stats.sv = Math.max(2, stats.sv - 1);
  if (bionics.includes('sub_dermal_armor')) stats.sv = Math.max(2, stats.sv - 1);
  if (bionics.includes('servo_harness')) {
    stats.s += 1;
    stats.a += 1;
  }
  if (source.armorId === 'heavy_carapace') stats.m = Math.max(2, stats.m - 1);
  if (wargear.includes('frenzon_collar')) stats.a += 1;
  if (source.chemElixir === 'icrotic_slime') {
    stats.m += 1;
    stats.t += 1;
  }
  if (source.legendaryName === 'too_pretty') stats.cl = Math.max(3, stats.cl - 2);
  if (source.legendaryName === 'blade_breaker') stats.m = Math.max(2, stats.m - 1);
  if (options?.bloodFeast && source.houseId === 'corpsegrinder') {
    stats.s += 1;
    stats.a += 1;
  }
  if (options?.ancestry === 'vartijan' && source.houseId === 'squats') {
    stats.cl = Math.max(3, stats.cl - 1);
  }
  if (options?.darkRitualActive && source.houseId === 'chaos_helot') {
    if (options.chaosPatron === 'khorne') {
      stats.s += 1;
      stats.a += 1;
    } else if (options.chaosPatron === 'slaanesh') {
      stats.m += 1;
    }
  }
  const resolvedLegacy = source.venatorLegacy || (source.houseId === 'venators' ? options?.venatorLegacy || undefined : undefined);
  if (resolvedLegacy === 'escher') {
    stats.i = Math.max(2, stats.i - 1);
  }
  const resolvedOutcastArchetype =
    source.houseId === 'outcasts' && source.role === 'Leader'
      ? source.outcastArchetype || options?.outcastArchetype || 'survivor'
      : undefined;
  if (resolvedOutcastArchetype === 'survivor') {
    stats.w = Math.max(stats.w, 4);
  }
  const narcoStartStimmed =
    options?.guildAlliance === 'narco_lords' &&
    (source.role === 'Leader' || source.role === 'Champion');

  return {
    id: `${team}_${source.id}_${idx}`,
    sourceFighterId: source.id,
    name: source.name,
    role: source.role,
    houseId: source.houseId,
    team,
    x,
    z,
    elevation,
    facing: team === 'player' ? Math.PI : 0,
    stats,
    currentWounds: stats.w,
    fleshWounds: 0,
    weapons,
    armorId: source.armorId,
    selectedWeaponId: preferredRanged.id,
    outOfAmmoIds: [],
    condition: 'standing',
    onFire: false,
    concussed: false,
    onOverwatch: false,
    carryingLoot: false,
    stimmed: source.chemElixir === 'frenzon_mix' || narcoStartStimmed,
    stimmUsed: false,
    broken: false,
    assistedRecovery: false,
    disarmed: false,
    revealedThisRound: false,
    psychicShroud: false,
    wargear,
    exoticBeast: source.exoticBeast,
    attachments,
    bionics,
    legendaryName: source.legendaryName,
    thirdArm: source.thirdArm,
    familiarUsedThisRound: false,
    arachnidUsed: false,
    luckyUsed: false,
    blessedWrath: false,
    blessedDevotion: false,
    chemElixir: source.chemElixir,
    geneSmith: source.geneSmith,
    geneSmithUpgrades: source.geneSmithUpgrades ? [...source.geneSmithUpgrades] : undefined,
    dramatisId: source.dramatisId,
    venatorLegacy: resolvedLegacy,
    abhumanLineage: source.abhumanLineage,
    outcastArchetype: resolvedOutcastArchetype,
    bruteVariantId: source.bruteVariantId,
    fighterVariantId: source.fighterVariantId,
    wyrdPowers: source.wyrdPowers ? [...source.wyrdPowers] : undefined,
    chaosSpawn: source.chaosSpawn,
    isCaptive: false,
    captiveFreed: false,
    darkShieldActive: false,
    ironArmActive: false,
    quickenedActive: false,
    arachnosisActive: false,
    hammerhandActive: false,
    fireShieldActive: false,
    levitatingActive: false,
    overchargeActive: false,
    scramblerActive: false,
    telemetryActive: false,
    unbreakableMirrorActive: false,
    warpStrengthActive: false,
    timeWarpActive: false,
    chronoSlowed: false,
    bioBoosterUsed: false,
    ablativeUsed: false,
    bombRatUsed: false,
    overseerUsedThisRound: false,
    spireKillApUsed: false,
    slaughterbornStacks: 0,
    skills: normalizeFighterSkills(source),
    actionsRemaining: 2,
    activated: false,
    aimed: false,
    killsThisBattle: 0,
    xpEarnedThisBattle: 0,
    xp: source.xp,
    advances: source.advances ?? 0,
    careerKills: source.kills ?? 0,
    lastingInjuries: (source.injuries || []).map((inj) => inj.name),
    battleStats: createEmptyBattleStats(),
  };
}

function getDeployZoneCandidates(
  arena: ArenaBlueprint,
  side: 'player' | 'enemy',
  infiltrate = false
): ArenaTile[] {
  const candidates: ArenaTile[] = [];
  const fallback: ArenaTile[] = [];

  const considerTile = (tile: ArenaTile | undefined) => {
    if (!tile || tile.type === 'blocked' || tile.type === 'sump' || tile.propType === 'doorway') {
      return;
    }
    if (!tile.hasStairs && !tile.hasLadder) {
      candidates.push(tile);
    } else {
      fallback.push(tile);
    }
  };

  if (arena.missionId === 'ambush') {
    if (side === 'enemy') {
      const midZ = Math.floor(arena.depth / 2);
      const halfSpan = Math.max(2, Math.round(arena.depth * (infiltrate ? 0.25 : 0.16)));
      const zMin = Math.max(2, midZ - halfSpan);
      const zMax = Math.min(arena.depth - 3, midZ + halfSpan - 1);
      for (let z = zMin; z <= zMax; z++) {
        for (let x = 2; x <= arena.width - 3; x++) {
          considerTile(getTile(arena, x, z));
        }
      }
    } else {
      const baseEdgeRows = arena.depth >= 24 ? 4 : arena.depth >= 18 ? 3 : 2;
      const edgeRows = infiltrate ? baseEdgeRows + 2 : baseEdgeRows;
      for (let i = 0; i < edgeRows; i++) {
        const z = arena.depth - 1 - i;
        for (let x = 1; x < arena.width - 1; x++) {
          considerTile(getTile(arena, x, z));
        }
      }
    }
  } else {
    const normalDepth = arena.depth >= 24 ? 6 : arena.depth >= 18 ? 4 : 3;
    const baseDepth = infiltrate ? normalDepth + 2 : normalDepth;
    const zRows: number[] = [];
    for (let i = 0; i < baseDepth; i++) {
      zRows.push(side === 'player' ? arena.depth - 1 - i : i);
    }
    for (const z of zRows) {
      for (let x = 1; x < arena.width - 1; x++) {
        considerTile(getTile(arena, x, z));
      }
    }
  }
  return candidates.length > 0 ? candidates : fallback;
}

function findDeploymentSlots(arena: ArenaBlueprint, side: 'player' | 'enemy', count: number): ArenaTile[] {
  const candidates = getDeployZoneCandidates(arena, side, false);
  const step = Math.max(1, Math.floor(candidates.length / Math.max(1, count)));
  const chosen: ArenaTile[] = [];
  for (let i = 0; i < count && i * step < candidates.length; i++) {
    chosen.push(candidates[i * step]);
  }
  for (const c of candidates) {
    if (chosen.length >= count) break;
    if (!chosen.includes(c)) chosen.push(c);
  }
  return chosen;
}

function drawUnderdogCards(count: number): TacticsCardId[] {
  const pool = [...UNDERDOG_CARD_LIST.map((c) => c.id)];
  const picked: TacticsCardId[] = [];
  for (let i = 0; i < count && pool.length > 0; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    picked.push(pool.splice(idx, 1)[0]);
  }
  return picked;
}

export function createSkirmishState(params: {
  arena: ArenaBlueprint;
  playMode?: 'solo' | 'hotseat';
  aiDifficulty?: AiDifficulty;
  playerRoster: Fighter[];
  enemyRoster: Fighter[];
  playerGangId?: string;
  enemyGangId?: string;
  playerHouseId: HouseId;
  enemyHouseId: HouseId;
  playerGangName: string;
  enemyGangName: string;
  territoryId?: string;
  territoryName: string;
  playerTerritoryBoons?: string[];
  enemyTerritoryBoons?: string[];
  rescueFighterId?: string;
  rescueFighter?: Fighter;
  pitchBlack?: boolean;
  playerAmmoJack?: boolean;
  enemyAmmoJack?: boolean;
  playerSlopper?: boolean;
  enemySlopper?: boolean;
  playerAncestry?: SquatAncestryId;
  enemyAncestry?: SquatAncestryId;
  playerBloodFeast?: boolean;
  enemyBloodFeast?: boolean;
  badzoneCondition?: BadzoneConditionId;
  badzoneEventsEnabled?: boolean;
  playerSubPlotId?: SubPlotId | null;
  enemySubPlotId?: SubPlotId | null;
  playerHouseCards?: TacticsCardId[];
  enemyHouseCards?: TacticsCardId[];
  playerGuildAlliance?: GuildAllianceId | null;
  enemyGuildAlliance?: GuildAllianceId | null;
  playerChaosPatron?: ChaosPatronId | null;
  enemyChaosPatron?: ChaosPatronId | null;
  playerDarkRitualActive?: boolean;
  enemyDarkRitualActive?: boolean;
  playerVenatorLegacy?: HouseId | null;
  enemyVenatorLegacy?: HouseId | null;
  playerOutcastArchetype?: OutcastArchetypeId | null;
  enemyOutcastArchetype?: OutcastArchetypeId | null;
  campaignMode?: CampaignMode;
  playerDomeRunner?: boolean;
  enemyDomeRunner?: boolean;
  selectedCrewIds?: string[];
  stealthMode?: boolean;
  activeRivalries?: FighterRivalry[];
}): SkirmishState {
  const playMode = params.playMode || 'solo';
  const inferredSize =
    params.arena.boardSize ||
    (params.arena.width >= 24 ? 'large' : params.arena.width >= 18 ? 'standard' : 'compact');
  const sizeSpec = BOARD_SIZES[inferredSize];
  const deployCap = sizeSpec.deployCap;

  const eligiblePlayer = params.playerRoster.filter((f) => !f.inRecovery);
  const fullPlayerPool = eligiblePlayer.length > 0 ? eligiblePlayer : params.playerRoster;
  let deployPlayer: Fighter[];
  let playerReinforcements: Fighter[];
  if (params.selectedCrewIds && params.selectedCrewIds.length > 0) {
    const pickedSet = new Set(params.selectedCrewIds);
    const chosen = fullPlayerPool.filter((f) => pickedSet.has(f.id)).slice(0, deployCap);
    const rest = fullPlayerPool.filter((f) => !chosen.some((c) => c.id === f.id));
    deployPlayer = chosen.length > 0 ? chosen : fullPlayerPool.slice(0, deployCap);
    playerReinforcements = rest.slice(0, 2);
  } else {
    deployPlayer = fullPlayerPool.slice(0, deployCap);
    playerReinforcements = fullPlayerPool.slice(deployCap, deployCap + 2);
  }

  const eligibleEnemy = params.enemyRoster.filter((f) => !f.inRecovery);
  const fullEnemyPool = eligibleEnemy.length > 0 ? eligibleEnemy : params.enemyRoster;
  const enemyInitialCap =
    playMode === 'hotseat' ? deployCap : Math.min(deployCap, Math.max(4, deployPlayer.length));
  const deployEnemy = fullEnemyPool.slice(0, enemyInitialCap);
  const enemyReinforcements = fullEnemyPool.slice(enemyInitialCap, enemyInitialCap + 2);

  const isInfiltrationMission =
    params.arena.missionId === 'sneak_attack' ||
    params.arena.missionId === 'rescue_mission' ||
    params.arena.missionId === 'sabotage';
  const stealthMode =
    playMode === 'solo' &&
    (params.stealthMode !== undefined ? params.stealthMode : isInfiltrationMission);

  const playerSlots = findDeploymentSlots(params.arena, 'player', deployPlayer.length);
  const enemySlots = findDeploymentSlots(params.arena, 'enemy', deployEnemy.length);

  const fighters: SkirmishFighter[] = [
    ...deployPlayer.map((f, i) =>
      toSkirmishFighter(f, 'player', playerSlots[i].x, playerSlots[i].z, playerSlots[i].elevation, i, {
        bloodFeast: params.playerBloodFeast,
        ancestry: params.playerAncestry,
        chaosPatron: params.playerChaosPatron,
        darkRitualActive: params.playerDarkRitualActive,
        venatorLegacy: params.playerVenatorLegacy,
        outcastArchetype: params.playerOutcastArchetype,
        guildAlliance: params.playerGuildAlliance,
      })
    ),
    ...deployEnemy.map((f, i) => {
      const unit = toSkirmishFighter(f, 'enemy', enemySlots[i].x, enemySlots[i].z, enemySlots[i].elevation, i, {
        bloodFeast: params.enemyBloodFeast,
        ancestry: params.enemyAncestry,
        chaosPatron: params.enemyChaosPatron,
        darkRitualActive: params.enemyDarkRitualActive,
        venatorLegacy: params.enemyVenatorLegacy,
        outcastArchetype: params.enemyOutcastArchetype,
        guildAlliance: params.enemyGuildAlliance,
      });
      if (stealthMode) {
        unit.isSentry = true;
        // Sentries patrol with varied directional arcs facing toward the sector interior
        const sentryAngles = [0, 0.55, -0.55, Math.PI * 0.45, -Math.PI * 0.45];
        unit.facing = sentryAngles[i % sentryAngles.length];
      }
      return unit;
    }),
  ];

  // Interactive Zone Mortalis Blast Doors: start CLOSED in Zone Mortalis (T5, W4, 4+ Save), OPEN in Sector Mechanicus
  const doorStates: Record<string, boolean> = {};
  const doorHp: Record<string, number> = {};
  const doorLocked: Record<string, boolean> = {};
  const doorBreached: Record<string, boolean> = {};
  for (const t of params.arena.tiles) {
    if (t.propType === 'doorway') {
      const key = `${t.x},${t.z}`;
      doorStates[key] = params.arena.boardStyle === 'zone_mortalis';
      doorHp[key] = 4;
    }
  }

  // Sabotage Mission: place destructible Promethium Generator Core on central objective tile
  let generatorTarget: SkirmishState['generatorTarget'] = undefined;
  if (params.arena.missionId === 'sabotage') {
    const objTile =
      params.arena.tiles.find((t) => t.objective) ||
      getTile(params.arena, Math.floor(params.arena.width / 2), Math.floor(params.arena.depth / 2));
    if (objTile) {
      generatorTarget = {
        x: objTile.x,
        z: objTile.z,
        elevation: objTile.elevation,
        wounds: 4,
        maxWounds: 4,
        toughness: 5,
      };
    }
  }

  // Rescue Mission: place 3D Holding Cage & bound captive fighter!
  let rescueCagePos: SkirmishState['rescueCagePos'] = null;
  if (params.arena.missionId === 'rescue_mission') {
    const cageTile =
      params.arena.tiles.find((t) => t.objective) ||
      getTile(params.arena, Math.floor(params.arena.width / 2), Math.max(2, Math.floor(params.arena.depth * 0.3)));
    if (cageTile) {
      rescueCagePos = { x: cageTile.x, z: cageTile.z, elevation: cageTile.elevation };
      const captiveSource =
        params.rescueFighter ||
        createFighter(params.playerHouseId, 'Ganger', ['fighting_knife'], 'Bound Captive', 'flak');
      const captiveUnit = toSkirmishFighter(
        captiveSource,
        'player',
        cageTile.x,
        cageTile.z,
        cageTile.elevation,
        999
      );
      captiveUnit.isCaptive = true;
      captiveUnit.captiveFreed = false;
      captiveUnit.activated = true;
      captiveUnit.actionsRemaining = 0;
      captiveUnit.condition = 'pinned';
      fighters.push(captiveUnit);
    }
  }

  // STRICT UNDERDOG-ONLY TACTICS CARDS + Signature House Tactics Cards
  const playerRating = deployPlayer.reduce((sum, f) => sum + f.cost, 0);
  const enemyRating = deployEnemy.reduce((sum, f) => sum + f.cost, 0);
  const ratingDiff = Math.abs(playerRating - enemyRating);
  let underdogTeam: 'player' | 'enemy' | null = null;
  let underdogCards: TacticsCardId[] = [];
  if (ratingDiff >= 50) {
    underdogTeam = playerRating < enemyRating ? 'player' : 'enemy';
    const cardCount = Math.min(3, Math.max(1, Math.floor((ratingDiff + 50) / 100)));
    underdogCards = drawUnderdogCards(cardCount);
  }

  const playerHouseCards: TacticsCardId[] =
    params.playerHouseCards && params.playerHouseCards.length > 0
      ? [...params.playerHouseCards]
      : [HOUSE_SIGNATURE_CARD[params.playerHouseId]];
  const enemyHouseCards: TacticsCardId[] =
    params.enemyHouseCards && params.enemyHouseCards.length > 0
      ? [...params.enemyHouseCards]
      : [HOUSE_SIGNATURE_CARD[params.enemyHouseId]];

  // Badzone Initial Sector Condition & 3D Hazards
  const badzoneCondition: BadzoneConditionId =
    params.badzoneCondition || (params.pitchBlack ? 'pitch_black' : 'standard');
  const badzoneEventsEnabled = params.badzoneEventsEnabled ?? true;
  const isPitchBlack = Boolean(params.pitchBlack) || badzoneCondition === 'pitch_black';
  const toxicGasClouds: ToxicGasCloud[] = [];
  const swarmHazards: SwarmHazard[] = [];
  if (badzoneCondition === 'toxic_sump') {
    const midX = Math.floor(params.arena.width / 2);
    const midZ = Math.floor(params.arena.depth / 2);
    toxicGasClouds.push(
      { id: 'gas_init_1', x: Math.max(2, midX - 2), z: midZ, elevation: 0, roundsLeft: 3 },
      { id: 'gas_init_2', x: Math.min(params.arena.width - 3, midX + 2), z: Math.max(2, midZ - 1), elevation: 0, roundsLeft: 3 }
    );
  }
  if (badzoneCondition === 'ripperjack_nest') {
    swarmHazards.push({
      id: 'swarm_init_1',
      x: Math.floor(params.arena.width / 2),
      z: Math.floor(params.arena.depth / 2),
      elevation: 0,
      roundsLeft: 4,
    });
  }

  const playerTerritoryBoons = params.playerTerritoryBoons || [];
  const enemyTerritoryBoons = params.enemyTerritoryBoons || [];

  const pPriorityMod =
    (params.playerHouseId === 'genestealer' ? 1 : 0) +
    (params.playerGuildAlliance === 'coin_guild' || params.playerGuildAlliance === 'imperial_imposters' ? 1 : 0) +
    (params.playerHouseId === 'outcasts' && params.playerOutcastArchetype === 'mastermind' ? 1 : 0) +
    (params.playerDomeRunner ? 1 : 0) +
    (params.playerDarkRitualActive && params.playerChaosPatron === 'slaanesh' ? 1 : 0) +
    (playerTerritoryBoons.includes('spire_access') ? 1 : 0) +
    (playerTerritoryBoons.includes('tunnels') ? 1 : 0);
  const ePriorityMod =
    (params.enemyHouseId === 'genestealer' ? 1 : 0) +
    (params.enemyGuildAlliance === 'coin_guild' || params.enemyGuildAlliance === 'imperial_imposters' ? 1 : 0) +
    (params.enemyHouseId === 'outcasts' && params.enemyOutcastArchetype === 'mastermind' ? 1 : 0) +
    (params.enemyDomeRunner ? 1 : 0) +
    (params.enemyDarkRitualActive && params.enemyChaosPatron === 'slaanesh' ? 1 : 0) +
    (enemyTerritoryBoons.includes('spire_access') ? 1 : 0) +
    (enemyTerritoryBoons.includes('tunnels') ? 1 : 0);

  const playerFirst = d6() + pPriorityMod >= d6() + ePriorityMod;
  const priorityTeam: 'player' | 'enemy' = playerFirst ? 'player' : 'enemy';
  const openingTeam: 'player' | 'enemy' = playMode === 'hotseat' ? priorityTeam : 'player';
  const firstFighter = fighters.find((f) => f.team === 'player' && !f.isCaptive) || fighters[0];

  const deployZones = {
    player: getDeployZoneCandidates(params.arena, 'player', false).map((t) => ({ x: t.x, z: t.z })),
    enemy: getDeployZoneCandidates(params.arena, 'enemy', false).map((t) => ({ x: t.x, z: t.z })),
  };

  const initLogs: CombatLogEntry[] = [
    {
      id: 'log_init',
      round: 1,
      team: 'system',
      headline: `Deployment Phase — ${params.territoryName}`,
      detail: `${params.playerGangName} (${playerRating} Cr) vs ${params.enemyGangName} (${enemyRating} Cr). Reposition fighters or tap Start Battle.`,
    },
  ];

  if (params.playerSubPlotId && SUB_PLOTS[params.playerSubPlotId]) {
    const sp = SUB_PLOTS[params.playerSubPlotId];
    initLogs.unshift({
      id: 'log_subplot',
      round: 1,
      team: 'player',
      headline: `Secret Sub-Plot: ${sp.name}`,
      detail: `${sp.summary} (${sp.rewardSummary})`,
    });
  }

  if (badzoneCondition !== 'standard') {
    initLogs.unshift({
      id: 'log_badzone_init',
      round: 1,
      team: 'system',
      headline: `Badzone Condition Active: ${badzoneCondition.replace('_', ' ').toUpperCase()}`,
      detail: 'Sector environmental hazards are live — watch round transitions for 2D6 Badzone Events.',
    });
  }

  if (underdogTeam && underdogCards.length > 0) {
    const uName = underdogTeam === 'player' ? params.playerGangName : params.enemyGangName;
    initLogs.unshift({
      id: 'log_underdog',
      round: 1,
      team: underdogTeam,
      headline: `Underdog Boon: ${uName} (+${underdogCards.length} Tactics Card${underdogCards.length > 1 ? 's' : ''})`,
      detail: `Trailing by ${ratingDiff} Cr Gang Rating — granted underdog tactics cards to level the underhive odds.`,
    });
  }

  if (stealthMode) {
    initLogs.unshift({
      id: 'log_stealth_init',
      round: 1,
      team: 'system',
      headline: `Stealth Infiltration Active — ${deployEnemy.length} Enemy Sentries on Patrol`,
      detail: 'Avoid amber Sentry Vision Cones and loud weapons (unless fitted with a Gunshroud). Raising the Alarm wakes all defenders!',
    });
  }

  return {
    arena: params.arena,
    playMode,
    aiDifficulty: params.aiDifficulty || 'ganger',
    phase: 'deploy',
    deployZones,
    territoryId: params.territoryId,
    territoryName: params.territoryName,
    rescueFighterId: params.rescueFighterId,
    round: 1,
    maxRounds: sizeSpec.maxRounds,
    priorityTeam,
    activeTeam: openingTeam,
    selectedFighterId: firstFighter?.id ?? null,
    actionMode: 'select',
    fighters,
    playerGangId: params.playerGangId,
    enemyGangId: params.enemyGangId,
    playerHouseId: params.playerHouseId,
    enemyHouseId: params.enemyHouseId,
    playerGangName: params.playerGangName,
    enemyGangName: params.enemyGangName,
    playerBottled: false,
    enemyBottled: false,
    playerObjectivesHeld: 0,
    enemyObjectivesHeld: 0,
    doorStates,
    doorHp,
    doorLocked,
    doorBreached,
    boobyTraps: [],
    trapsRemainingToPlace: { player: 2, enemy: 2 },
    lootedTiles: [],
    lootExtracted: { player: 0, enemy: 0 },
    escapedFighters: { player: 0, enemy: 0 },
    generatorTarget,
    smokeClouds: [],
    groupActivationChain: null,
    underdogTeam,
    underdogRatingDiff: ratingDiff,
    underdogCards,
    ironWillActive: { player: false, enemy: false },
    pendingCardId: null,
    playerTerritoryBoons,
    enemyTerritoryBoons,
    lootBonusCredits: { player: 0, enemy: 0 },
    pitchBlack: isPitchBlack,
    pendingWyrdPower: null,
    reinforcements: { player: playerReinforcements, enemy: enemyReinforcements },
    fullPlayerRoster: fullPlayerPool,
    playerAmmoJack: Boolean(params.playerAmmoJack),
    enemyAmmoJack: Boolean(params.enemyAmmoJack),
    playerSlopper: Boolean(params.playerSlopper),
    enemySlopper: Boolean(params.enemySlopper),
    detonatedBarrels: [],
    collapsedTiles: [],
    cawdorFaithDice: {
      player:
        params.playerHouseId === 'cawdor'
          ? Math.min(6, fighters.filter((f) => f.team === 'player').length)
          : 0,
      enemy:
        params.enemyHouseId === 'cawdor'
          ? Math.min(6, fighters.filter((f) => f.team === 'enemy').length)
          : 0,
    },
    ashStormRounds: 0,
    ashStormUsed: { player: false, enemy: false },
    playerAncestry: params.playerAncestry,
    enemyAncestry: params.enemyAncestry,
    playerBloodFeast: Boolean(params.playerBloodFeast),
    enemyBloodFeast: Boolean(params.enemyBloodFeast),
    playerHouseCards,
    enemyHouseCards,
    playerSubPlot: params.playerSubPlotId ? createActiveSubPlot(params.playerSubPlotId) : null,
    enemySubPlot: params.enemySubPlotId ? createActiveSubPlot(params.enemySubPlotId) : null,
    playerGuildAlliance: params.playerGuildAlliance || null,
    enemyGuildAlliance: params.enemyGuildAlliance || null,
    playerChaosPatron: params.playerChaosPatron || null,
    enemyChaosPatron: params.enemyChaosPatron || null,
    playerDarkRitualActive: Boolean(params.playerDarkRitualActive),
    enemyDarkRitualActive: Boolean(params.enemyDarkRitualActive),
    playerVenatorLegacy: params.playerVenatorLegacy || null,
    enemyVenatorLegacy: params.enemyVenatorLegacy || null,
    playerOutcastArchetype: params.playerOutcastArchetype || null,
    enemyOutcastArchetype: params.enemyOutcastArchetype || null,
    campaignMode: params.campaignMode || 'dominion',
    badzoneCondition,
    badzoneEventsEnabled,
    activeBadzoneEvent: null,
    toxicGasClouds,
    swarmHazards,
    acidRainActive: badzoneCondition === 'acid_rain',
    quakeTriggerSeq: badzoneCondition === 'hive_quake' ? 1 : 0,
    rescueCagePos,
    captiveFreed: false,
    captiveExtracted: false,
    spirePoints: { player: 0, enemy: 0 },
    bountyKills: { player: 0, enemy: 0 },
    stealthMode,
    alarmRaised: false,
    status: 'active',
    logs: initLogs,
    killFeed: [],
    lastVfx: null,
    lastDiceRoll: null,
    activeRivalries: params.activeRivalries ? params.activeRivalries.filter((r) => r.status === 'active') : [],
    aiThinking: false,
  };
}

export function findActiveNemesisRivalry(
  state: SkirmishState,
  attacker: SkirmishFighter,
  target: SkirmishFighter
): FighterRivalry | null {
  const list = state.activeRivalries;
  if (!list || list.length === 0) return null;
  const attackerGangId = attacker.team === 'player' ? state.playerGangId : state.enemyGangId;
  // Direct personal vendetta: target harmed attacker (or mutual grudge)
  const personal = list.find(
    (r) =>
      r.status === 'active' &&
      ((r.victimFighterId === attacker.sourceFighterId && r.aggressorFighterId === target.sourceFighterId) ||
        (r.aggressorFighterId === attacker.sourceFighterId && r.victimFighterId === target.sourceFighterId))
  );
  if (personal) return personal;
  // Gang blood feud: target killed or captured one of attacker's gangmates
  if (attackerGangId) {
    const gangFeud = list.find(
      (r) =>
        r.status === 'active' &&
        (r.reason === 'killed' || r.reason === 'captured') &&
        r.victimGangId === attackerGangId &&
        r.aggressorFighterId === target.sourceFighterId
    );
    if (gangFeud) return gangFeud;
  }
  return null;
}

export function swapDeployedFighter(
  state: SkirmishState,
  outSkirmishId: string,
  inSourceFighterId: string
): SkirmishState {
  if (state.phase !== 'deploy') return state;
  const outUnit = state.fighters.find((f) => f.id === outSkirmishId && f.team === 'player');
  const bench = state.reinforcements?.player || [];
  const inSource = bench.find((b) => b.id === inSourceFighterId);
  const outSource = state.fullPlayerRoster?.find((r) => r.id === outUnit?.sourceFighterId);
  if (!outUnit || !inSource || !outSource) return state;

  const replacement = toSkirmishFighter(
    inSource,
    'player',
    outUnit.x,
    outUnit.z,
    outUnit.elevation,
    Math.floor(Math.random() * 900) + 100
  );

  const nextBench = [...bench.filter((b) => b.id !== inSourceFighterId), outSource];
  const nextFighters = state.fighters.map((f) => (f.id === outSkirmishId ? replacement : f));

  return {
    ...state,
    fighters: nextFighters,
    selectedFighterId: replacement.id,
    reinforcements: {
      player: nextBench,
      enemy: state.reinforcements?.enemy || [],
    },
    logs: appendLog(state, {
      round: 1,
      team: 'player',
      headline: `Crew Swap: ${inSource.name} deployed`,
      detail: `${outUnit.name} moved to Reinforcements reserve (arrives Round 2–3).`,
    }),
  };
}

// --- PRE-BATTLE DEPLOYMENT HELPERS ---

export function getValidDeployTilesForFighter(
  state: SkirmishState,
  fighter: SkirmishFighter
): { x: number; z: number }[] {
  const canInfiltrate =
    hasSkill(fighter, 'infiltrate') ||
    fighter.bruteVariantId === 'ambot' ||
    fighter.bruteVariantId === 'arthromite_duneskuttler';
  const candidates = getDeployZoneCandidates(state.arena, fighter.team, canInfiltrate);
  return candidates
    .filter((t) => !isTileOccupied(state.fighters, t.x, t.z, fighter.id))
    .map((t) => ({ x: t.x, z: t.z }));
}

export function repositionDeployedFighter(
  state: SkirmishState,
  fighterId: string,
  toX: number,
  toZ: number
): SkirmishState {
  if (state.phase !== 'deploy') return state;
  const fighter = state.fighters.find((f) => f.id === fighterId);
  const tile = getTile(state.arena, toX, toZ);
  if (!fighter || !tile) return state;

  const valid = getValidDeployTilesForFighter(state, fighter);
  if (!valid.some((v) => v.x === toX && v.z === toZ)) return state;

  return {
    ...state,
    fighters: state.fighters.map((f) =>
      f.id === fighterId ? { ...f, x: toX, z: toZ, elevation: tile.elevation } : f
    ),
  };
}

export function confirmDeployment(state: SkirmishState): SkirmishState {
  if (state.phase !== 'deploy') return state;
  const firstActive = state.fighters.find(
    (f) => f.team === state.activeTeam && f.condition !== 'out_of_action'
  );
  const activeHouse =
    state.activeTeam === 'player'
      ? HOUSE_ACTIVE_RULES[state.playerHouseId]
      : HOUSE_ACTIVE_RULES[state.enemyHouseId];

  // Auto-place remaining AI defender Booby Traps on mid-board choke points
  const nextTraps: BoobyTrap[] = [...(state.boobyTraps || [])];
  let enemyTrapsLeft = state.trapsRemainingToPlace?.enemy ?? 0;
  if (enemyTrapsLeft > 0) {
    const midMinZ = Math.floor(state.arena.depth * 0.25);
    const midMaxZ = Math.floor(state.arena.depth * 0.72);
    const candidates = state.arena.tiles.filter((t) => {
      if (t.type === 'blocked' || t.type === 'sump' || t.propType === 'doorway' || t.objective) return false;
      if (t.z <= 1 || t.z >= state.arena.depth - 2) return false;
      if (t.z < midMinZ || t.z > midMaxZ) return false;
      if (isTileOccupied(state.fighters, t.x, t.z)) return false;
      if (nextTraps.some((tr) => tr.x === t.x && tr.z === t.z)) return false;
      return true;
    });
    // Prefer chokepoint tiles near walls or doorways
    candidates.sort((a, b) => {
      const score = (tile: ArenaTile) => {
        let s = 0;
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (const [dx, dz] of dirs) {
          const nb = getTile(state.arena, tile.x + dx, tile.z + dz);
          if (!nb || nb.type === 'blocked') s += 2;
          if (nb?.propType === 'doorway') s += 4;
        }
        return s + Math.random() * 1.5;
      };
      return score(b) - score(a);
    });
    const trapTypes: BoobyTrapType[] = ['frag', 'gas', 'melta'];
    for (const tile of candidates) {
      if (enemyTrapsLeft <= 0) break;
      if (nextTraps.some((tr) => tr.ownerTeam === 'enemy' && tileDistance(tr.x, tr.z, tile.x, tile.z) < 2.5)) {
        continue;
      }
      const chosenType = trapTypes[Math.floor(Math.random() * trapTypes.length)];
      nextTraps.push({
        id: `trap_enemy_${tile.x}_${tile.z}_${enemyTrapsLeft}`,
        ownerTeam: 'enemy',
        type: chosenType,
        x: tile.x,
        z: tile.z,
        elevation: getEffectiveTileElevation(state, tile),
        revealed: false,
        triggered: false,
      });
      enemyTrapsLeft--;
    }
  }

  return {
    ...state,
    phase: 'battle',
    boobyTraps: nextTraps,
    trapsRemainingToPlace: {
      player: state.trapsRemainingToPlace?.player ?? 0,
      enemy: 0,
    },
    selectedFighterId: firstActive?.id ?? state.selectedFighterId,
    actionMode: 'select',
    logs: appendLog(state, {
      round: 1,
      team: 'system',
      headline: `Battle Commenced — ${state.activeTeam === 'player' ? state.playerGangName : state.enemyGangName} First`,
      detail: `Active House Rule: ${activeHouse.name} — ${activeHouse.battleEffect}`,
    }),
  };
}

// --- MOVEMENT, CRAWL, GRAPPLE LAUNCHER & GAP LEAP BFS ---

export interface ReachableTile {
  x: number;
  z: number;
  cost: number;
  isLeap?: boolean;
  gapX?: number;
  gapZ?: number;
  path?: { x: number; z: number }[];
}

function isSubPointClearOfWalls(
  state: SkirmishState,
  nx: number,
  nz: number,
  baseTile: ArenaTile,
  baseElev: number
): boolean {
  // Base radius clearance check (0.24 tile units): prevents bases from clipping into blocked walls,
  // closed doors, sump edges, active generators, or sheer ledges on exact ±0.5 tile seams.
  const margin = 0.24;
  const offsets: [number, number][] = [
    [margin, 0],
    [-margin, 0],
    [0, margin],
    [0, -margin],
    [margin, margin],
    [margin, -margin],
    [-margin, margin],
    [-margin, -margin],
  ];
  const gen = state.generatorTarget && state.generatorTarget.wounds > 0 ? state.generatorTarget : null;

  for (let i = 0; i < offsets.length; i++) {
    const ox = Math.round(nx + offsets[i][0]);
    const oz = Math.round(nz + offsets[i][1]);
    if (ox === baseTile.x && oz === baseTile.z) continue;
    const nb = getTile(state.arena, ox, oz);
    if (!nb || nb.type === 'blocked' || nb.type === 'sump') return false;
    if (nb.propType === 'doorway' && isDoorClosed(state, ox, oz)) return false;
    if (gen && gen.x === ox && gen.z === oz) return false;
    const nbElev = getEffectiveTileElevation(state, nb);
    if (nbElev !== baseElev && !baseTile.hasStairs && !nb.hasStairs && !baseTile.hasLadder && !nb.hasLadder) {
      return false;
    }
  }
  return true;
}

export function getReachableTiles(
  state: SkirmishState,
  fighter: SkirmishFighter,
  extraSteps = 0
): ReachableTile[] {
  // Webbed fighters are cocooned in monofilament silk and cannot move until they break free
  if (fighter.webbed) {
    return [];
  }
  // Engaged fighters cannot perform a normal Move — must Fight, Coup de Grâce, or Retreat!
  if (fighter.condition === 'standing' && isEngaged(state, fighter)) {
    return [];
  }

  const isCrawl = fighter.condition === 'seriously_injured';
  const hipBonus = !isCrawl && hasSkill(fighter, 'hip_shooting') ? 1 : 0;
  const sprintBonus = !isCrawl && hasSkill(fighter, 'sprint') ? 1 : 0;
  const stimBonus = !isCrawl && fighter.stimmed ? 1 : 0;
  const quickenBonus = !isCrawl && (fighter.quickenedActive || fighter.timeWarpActive) ? 2 : 0;
  const levitateBonus = !isCrawl && fighter.levitatingActive ? 2 : 0;
  const slaughterBonus = !isCrawl ? Math.min(3, fighter.slaughterbornStacks || 0) : 0;
  const gravGlideBonus = !isCrawl && hasWargear(fighter, 'grav_chute') && fighter.elevation > 0 ? 1 : 0;
  const chronoPenalty = fighter.chronoSlowed ? -1 : 0;
  const sumpCrossingBonus =
    !isCrawl && state.round === 1 && hasBoon(state, fighter.team, 'sump_crossing') ? 1 : 0;
  const lootPenalty = fighter.carryingLoot ? -1 : 0;
  const baseMove = isCrawl ? Math.max(1, Math.floor(fighter.stats.m / 2)) : fighter.stats.m;
  const maxSteps = Math.max(
    1,
    baseMove +
      extraSteps +
      hipBonus +
      sprintBonus +
      stimBonus +
      quickenBonus +
      levitateBonus +
      slaughterBonus +
      gravGlideBonus +
      sumpCrossingBonus +
      lootPenalty +
      chronoPenalty
  );
  const hasGrapple =
    !isCrawl &&
    (hasWargear(fighter, 'grapple_launcher') ||
      hasWargear(fighter, 'drop_rig') ||
      hasWargear(fighter, 'grav_chute') ||
      hasSkill(fighter, 'clamber') ||
      Boolean(fighter.arachnosisActive) ||
      Boolean(fighter.levitatingActive) ||
      fighter.bruteVariantId === 'piscean_spektor');

  const maxGx = (state.arena.width - 1) * 4;
  const maxGz = (state.arena.depth - 1) * 4;
  const stride = maxGx + 1;
  const totalNodes = stride * (maxGz + 1);

  const startGx = Math.max(0, Math.min(maxGx, Math.round(fighter.x * 4)));
  const startGz = Math.max(0, Math.min(maxGz, Math.round(fighter.z * 4)));
  const startIdx = startGz * stride + startGx;

  const bestCost = new Float32Array(totalNodes);
  bestCost.fill(1e9);
  const parentIdx = new Int32Array(totalNodes);
  parentIdx.fill(-1);
  const leapFlag = new Uint8Array(totalNodes);
  const leapGapX = new Int16Array(totalNodes);
  const leapGapZ = new Int16Array(totalNodes);

  // Compact binary min-heap for fast 0.25-grid Dijkstra
  const heapIdx: number[] = [startIdx];
  const heapCost: number[] = [0];
  bestCost[startIdx] = 0;

  const heapPush = (idx: number, cost: number) => {
    let i = heapIdx.length;
    heapIdx.push(idx);
    heapCost.push(cost);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heapCost[p] <= cost) break;
      heapIdx[i] = heapIdx[p];
      heapCost[i] = heapCost[p];
      i = p;
    }
    heapIdx[i] = idx;
    heapCost[i] = cost;
  };

  const heapPop = (): { idx: number; cost: number } => {
    const outIdx = heapIdx[0];
    const outCost = heapCost[0];
    const lastIdx = heapIdx.pop()!;
    const lastCost = heapCost.pop()!;
    if (heapIdx.length > 0) {
      let i = 0;
      const len = heapIdx.length;
      while (true) {
        const l = (i << 1) + 1;
        const r = l + 1;
        let smallest = i;
        if (l < len && heapCost[l] < (smallest === i ? lastCost : heapCost[smallest])) smallest = l;
        if (r < len && heapCost[r] < (smallest === i ? lastCost : heapCost[smallest])) smallest = r;
        if (smallest === i) break;
        heapIdx[i] = heapIdx[smallest];
        heapCost[i] = heapCost[smallest];
        i = smallest;
      }
      heapIdx[i] = lastIdx;
      heapCost[i] = lastCost;
    }
    return { idx: outIdx, cost: outCost };
  };

  const stepDirs: [number, number, boolean][] = [
    [1, 0, false],
    [-1, 0, false],
    [0, 1, false],
    [0, -1, false],
    [1, 1, true],
    [1, -1, true],
    [-1, 1, true],
    [-1, -1, true],
  ];
  const leapDirs: [number, number][] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  const gen = state.generatorTarget && state.generatorTarget.wounds > 0 ? state.generatorTarget : null;
  const activeBlockers = state.fighters.filter(
    (f) => f.id !== fighter.id && f.condition !== 'out_of_action'
  );

  const isOccupiedFast = (x: number, z: number, elev: number): boolean => {
    for (let i = 0; i < activeBlockers.length; i++) {
      const f = activeBlockers[i];
      if (f.elevation !== elev) continue;
      const dx = f.x - x;
      const dz = f.z - z;
      if (dx * dx + dz * dz < BASE_CLEARANCE_RADIUS * BASE_CLEARANCE_RADIUS) return true;
    }
    return false;
  };

  const orthoCost = MOVE_GRID_STEP;
  const diagCost = MOVE_GRID_STEP * Math.SQRT2;
  const reachedNodes: number[] = [];
  const inReached = new Uint8Array(totalNodes);

  while (heapIdx.length > 0) {
    const { idx: currIdx, cost: currCost } = heapPop();
    if (currCost > bestCost[currIdx] + 0.0005) continue;

    const cgx = currIdx % stride;
    const cgz = (currIdx - cgx) / stride;
    const cx = cgx * 0.25;
    const cz = cgz * 0.25;
    const currTile = getTile(state.arena, cx, cz);
    if (!currTile) continue;
    const currElev = getEffectiveTileElevation(state, currTile);

    // 1-tile Gantry Gap Leap (orthogonal only, from elevated platform tile center/edge)
    if (!isCrawl && currElev > 0 && cgx % 4 === 0 && cgz % 4 === 0) {
      for (let li = 0; li < leapDirs.length; li++) {
        const [ldx, ldz] = leapDirs[li];
        const gapTile = getTile(state.arena, currTile.x + ldx, currTile.z + ldz);
        if (!gapTile) continue;
        const gapElev = getEffectiveTileElevation(state, gapTile);
        if (gapElev >= currElev && gapTile.type !== 'sump') continue;

        const farX = currTile.x + ldx * 2;
        const farZ = currTile.z + ldz * 2;
        const farTile = getTile(state.arena, farX, farZ);
        const leapCost = currCost + 2.0;
        if (
          farTile &&
          getEffectiveTileElevation(state, farTile) === currElev &&
          farTile.type !== 'blocked' &&
          farTile.type !== 'sump' &&
          !(farTile.propType === 'doorway' && isDoorClosed(state, farX, farZ)) &&
          !(gen && gen.x === farX && gen.z === farZ) &&
          !isOccupiedFast(farX, farZ, currElev) &&
          leapCost <= maxSteps + 0.04
        ) {
          const lgx = farX * 4;
          const lgz = farZ * 4;
          if (lgx >= 0 && lgx <= maxGx && lgz >= 0 && lgz <= maxGz) {
            const lIdx = lgz * stride + lgx;
            if (leapCost < bestCost[lIdx] - 0.0005) {
              bestCost[lIdx] = leapCost;
              parentIdx[lIdx] = currIdx;
              leapFlag[lIdx] = 1;
              leapGapX[lIdx] = gapTile.x;
              leapGapZ[lIdx] = gapTile.z;
              heapPush(lIdx, leapCost);
              if (!inReached[lIdx]) {
                inReached[lIdx] = 1;
                reachedNodes.push(lIdx);
              }
            }
          }
        }
      }
    }

    for (let di = 0; di < stepDirs.length; di++) {
      const [dgx, dgz, isDiag] = stepDirs[di];
      const ngx = cgx + dgx;
      const ngz = cgz + dgz;
      if (ngx < 0 || ngx > maxGx || ngz < 0 || ngz > maxGz) continue;

      const nx = ngx * 0.25;
      const nz = ngz * 0.25;
      const nextTile = getTile(state.arena, nx, nz);
      if (!nextTile || nextTile.type === 'blocked' || nextTile.type === 'sump') continue;
      if (nextTile.propType === 'doorway' && isDoorClosed(state, nx, nz)) continue;
      if (gen && gen.x === nextTile.x && gen.z === nextTile.z) continue;

      const nextElev = getEffectiveTileElevation(state, nextTile);
      const elevDiff = Math.abs(nextElev - currElev);
      if (isCrawl && nextElev > currElev) continue;
      if (elevDiff > (hasGrapple ? 2 : 1)) continue;

      const viaStairs = Boolean(currTile.hasStairs || nextTile.hasStairs);
      const viaLadder = Boolean(currTile.hasLadder || nextTile.hasLadder);
      if (nextElev > currElev && !viaStairs && !viaLadder && !hasGrapple) continue;
      if (isDiag && elevDiff > 0 && !viaStairs) continue;

      if (!isSubPointClearOfWalls(state, nx, nz, nextTile, nextElev)) continue;
      if (isOccupiedFast(nx, nz, nextElev)) continue;

      // Prevent diagonal corner-cutting across blocked flanks
      if (isDiag) {
        const fxTile = getTile(state.arena, nx, cz);
        const fzTile = getTile(state.arena, cx, nz);
        if (
          !fxTile ||
          fxTile.type === 'blocked' ||
          fxTile.type === 'sump' ||
          !fzTile ||
          fzTile.type === 'blocked' ||
          fzTile.type === 'sump'
        ) {
          continue;
        }
      }

      const baseStep = isDiag ? diagCost : orthoCost;
      const inGravitonWell = (state.gravitonZones || []).some(
        (g) => Math.hypot(g.x - nx, g.z - nz) <= 1.25 && Math.abs(g.elevation - nextElev) <= 1
      );
      const stepCost =
        (elevDiff >= 1 && !viaStairs && !hasGrapple ? baseStep + 1.0 : baseStep) *
        (inGravitonWell ? 2.0 : 1.0);
      const newCost = currCost + stepCost;
      if (newCost > maxSteps + 0.04) continue;

      const nIdx = ngz * stride + ngx;
      if (newCost < bestCost[nIdx] - 0.0005) {
        bestCost[nIdx] = newCost;
        parentIdx[nIdx] = currIdx;
        leapFlag[nIdx] = leapFlag[currIdx];
        leapGapX[nIdx] = leapGapX[currIdx];
        leapGapZ[nIdx] = leapGapZ[currIdx];
        heapPush(nIdx, newCost);
        if (!inReached[nIdx]) {
          inReached[nIdx] = 1;
          reachedNodes.push(nIdx);
        }
      }
    }
  }

  // Reconstruct collinear-simplified smooth paths so splines glide cleanly without jitter
  const buildSimplifiedPath = (endIdx: number): { x: number; z: number }[] => {
    const raw: { x: number; z: number }[] = [];
    let cur = endIdx;
    while (cur !== -1) {
      const gx = cur % stride;
      const gz = (cur - gx) / stride;
      raw.push({ x: gx * 0.25, z: gz * 0.25 });
      if (cur === startIdx) break;
      cur = parentIdx[cur];
    }
    raw.reverse();
    if (raw.length <= 2) return raw;

    const simplified: { x: number; z: number }[] = [raw[0]];
    for (let i = 1; i < raw.length - 1; i++) {
      const prev = simplified[simplified.length - 1];
      const curr = raw[i];
      const next = raw[i + 1];
      const d1x = curr.x - prev.x;
      const d1z = curr.z - prev.z;
      const d2x = next.x - curr.x;
      const d2z = next.z - curr.z;
      const cross = Math.abs(d1x * d2z - d1z * d2x);
      const prevElev = getTile(state.arena, prev.x, prev.z)?.elevation ?? 0;
      const currElev = getTile(state.arena, curr.x, curr.z)?.elevation ?? 0;
      const nextElev = getTile(state.arena, next.x, next.z)?.elevation ?? 0;
      const isJump = Math.hypot(d1x, d1z) >= 1.5 || Math.hypot(d2x, d2z) >= 1.5;
      if (cross > 0.001 || currElev !== prevElev || currElev !== nextElev || isJump) {
        simplified.push(curr);
      }
    }
    simplified.push(raw[raw.length - 1]);
    return simplified;
  };

  const results: ReachableTile[] = new Array(reachedNodes.length);
  for (let i = 0; i < reachedNodes.length; i++) {
    const idx = reachedNodes[i];
    const gx = idx % stride;
    const gz = (idx - gx) / stride;
    const isLeap = leapFlag[idx] === 1;
    results[i] = {
      x: gx * 0.25,
      z: gz * 0.25,
      cost: Math.round(bestCost[idx] * 100) / 100,
      isLeap: isLeap || undefined,
      gapX: isLeap ? leapGapX[idx] : undefined,
      gapZ: isLeap ? leapGapZ[idx] : undefined,
      path: buildSimplifiedPath(idx),
    };
  }
  return results;
}

// --- 3D LINE OF SIGHT, SMOKE CLOUDS & SHOT CALCULATION ---

export interface ShotEvaluation {
  canShoot: boolean;
  reason?: string;
  distance: number;
  rangeBand: 'Short' | 'Long' | 'Out';
  isTemplate: boolean;
  coverPenalty: number; // 0, -1 (Half), -2 (Full)
  fullCover?: boolean;
  shootingIntoMelee?: boolean;
  targetPriorityWarn?: boolean;
  apCost: number;
  highGroundBonus: number; // 0 or +1
  aimBonus: number; // 0, +1, or +2 (Van Saar)
  rangeMod: number;
  houseMod: number;
  neededRoll: number; // 1 (auto-hit) or 2..6
  hitChancePct: number;
  woundNeed: number;
  saveNeed: number;
  blockerPoint?: { x: number; z: number; elevation: number };
  splashVictimIds: string[];
  activeBonuses: string[];
  strayRiskFighterName?: string;
  strayRiskPoint?: { x: number; z: number; elevation: number };
  vendettaRivalry?: FighterRivalry;
  isGraviton?: boolean;
}

function findLineOfFireStrayCandidate(
  state: SkirmishState,
  attacker: SkirmishFighter,
  target: SkirmishFighter
): SkirmishFighter | null {
  const dx = target.x - attacker.x;
  const dz = target.z - attacker.z;
  const segLenSq = dx * dx + dz * dz;
  if (segLenSq < 1.5) return null;

  let best: SkirmishFighter | null = null;
  let bestT = 2;
  for (const f of state.fighters) {
    if (f.id === attacker.id || f.id === target.id || f.condition === 'out_of_action') continue;
    const t = ((f.x - attacker.x) * dx + (f.z - attacker.z) * dz) / segLenSq;
    if (t <= 0.12 || t >= 0.94) continue;
    if (tileDistance(attacker.x, attacker.z, f.x, f.z) <= 1.15) continue;
    if (tileDistance(target.x, target.z, f.x, f.z) <= 0.45) continue;
    const projX = attacker.x + t * dx;
    const projZ = attacker.z + t * dz;
    const perpDist = Math.hypot(f.x - projX, f.z - projZ);
    if (perpDist > 0.65) continue;
    const rayElev = attacker.elevation + t * (target.elevation - attacker.elevation);
    if (Math.abs(f.elevation - rayElev) > 1.05) continue;
    if (t < bestT) {
      bestT = t;
      best = f;
    }
  }
  return best;
}

function isRayBlocked(
  state: SkirmishState,
  fromX: number,
  fromZ: number,
  fromElev: number,
  toX: number,
  toZ: number,
  toElev: number,
  seesThroughSmoke: boolean
): {
  blocked: boolean;
  reason?: string;
  blockerPoint?: { x: number; z: number; elevation: number };
  interveningHalfCover: boolean;
} {
  const dist = tileDistance(fromX, fromZ, toX, toZ);
  const steps = Math.max(6, Math.ceil(dist * 6));
  const fromIx = Math.round(fromX);
  const fromIz = Math.round(fromZ);
  const toIx = Math.round(toX);
  const toIz = Math.round(toZ);
  let interveningHalfCover = false;

  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const fx = fromX + (toX - fromX) * t;
    const fz = fromZ + (toZ - fromZ) * t;
    const sx = Math.round(fx);
    const sz = Math.round(fz);
    if ((sx === fromIx && sz === fromIz) || (sx === toIx && sz === toIz)) continue;
    const rayElev = fromElev + (toElev - fromElev) * t;

    // Active 3D Smoke Clouds block Line of Sight (Ash Waste Nomads see cleanly through smoke!)
    if (!seesThroughSmoke && state.smokeClouds.length > 0) {
      for (const cloud of state.smokeClouds) {
        if (Math.hypot(fx - cloud.x, fz - cloud.z) <= 1.15 && Math.abs(rayElev - cloud.elevation) <= 1.2) {
          return {
            blocked: true,
            reason: 'Blocked by Smoke Cloud',
            blockerPoint: { x: cloud.x, z: cloud.z, elevation: cloud.elevation },
            interveningHalfCover,
          };
        }
      }
    }

    const tile = getTile(state.arena, sx, sz);
    if (!tile) continue;

    // Closed Zone Mortalis Blast Door blocks LOS completely!
    if (tile.propType === 'doorway' && isDoorClosed(state, sx, sz) && tile.elevation + 1.5 > rayElev) {
      return {
        blocked: true,
        reason: 'Blocked by Sealed Blast Door',
        blockerPoint: { x: sx, z: sz, elevation: tile.elevation },
        interveningHalfCover,
      };
    }

    const blockerHeight =
      tile.propType === 'high_wall'
        ? 2.25
        : tile.propType === 'pillar'
        ? 1.6
        : 1.25;
    if (tile.type === 'blocked' && tile.elevation + blockerHeight > rayElev) {
      return {
        blocked: true,
        reason: 'Blocked — No Line of Sight',
        blockerPoint: { x: sx, z: sz, elevation: Math.max(tile.elevation, Math.round(rayElev)) },
        interveningHalfCover,
      };
    }
    if ((tile.cover === 'half' || tile.propType === 'doorway') && Math.abs(tile.elevation - rayElev) < 0.85) {
      interveningHalfCover = true;
    }
  }

  return { blocked: false, interveningHalfCover };
}

export function getEnemyThreatTiles(
  state: SkirmishState,
  fighter: SkirmishFighter
): { moveTiles: { x: number; z: number }[]; rangeTiles: { x: number; z: number }[] } {
  const moveSet = new Set<string>();
  const moveTiles: { x: number; z: number }[] = [];
  if (fighter.condition === 'standing') {
    for (const t of getReachableTiles(state, fighter)) {
      const ix = Math.round(t.x);
      const iz = Math.round(t.z);
      const k = `${ix},${iz}`;
      if (!moveSet.has(k)) {
        moveSet.add(k);
        moveTiles.push({ x: ix, z: iz });
      }
    }
  }

  const bestRanged = fighter.weapons.reduce<Weapon | null>((best, w) => {
    if (w.category === 'Melee' || w.traits.includes('Smoke') || fighter.outOfAmmoIds.includes(w.id)) return best;
    if (!best || w.longRange > best.longRange) return w;
    return best;
  }, null);

  const rangeTiles: { x: number; z: number }[] = [];
  if (bestRanged) {
    const maxR = Math.min(8, bestRanged.longRange);
    for (let z = 0; z < state.arena.depth; z++) {
      for (let x = 0; x < state.arena.width; x++) {
        if (x === fighter.x && z === fighter.z) continue;
        if (moveSet.has(`${x},${z}`)) continue;
        const tile = getTile(state.arena, x, z);
        if (!tile || tile.type === 'blocked' || tile.type === 'sump') continue;
        const d = tileDistance(fighter.x, fighter.z, x, z);
        if (d <= maxR + 0.25) {
          rangeTiles.push({ x, z });
        }
      }
    }
  }
  return { moveTiles, rangeTiles };
}

export interface TileSafetyReport {
  x: number;
  z: number;
  elevation: number;
  coverLabel: 'High Ground + Cover' | 'High Ground' | 'Half Cover' | 'Smoke Cover' | 'Exposed';
  exposedToEnemies: number;
  overwatchThreats: number;
  rating: 'safe' | 'caution' | 'danger';
}

export function evaluateTileSafety(
  state: SkirmishState,
  fighter: SkirmishFighter,
  x: number,
  z: number
): TileSafetyReport {
  const tile = getTile(state.arena, x, z);
  const elev = tile?.elevation ?? 0;
  const inSmoke = state.smokeClouds.some(
    (c) => Math.hypot(x - c.x, z - c.z) <= 1.15 && Math.abs(elev - c.elevation) <= 1
  );
  const hasHalfCover = tile?.cover === 'half';

  const enemies = state.fighters.filter(
    (e) => e.team !== fighter.team && e.condition !== 'out_of_action' && e.condition !== 'seriously_injured'
  );
  let exposedToEnemies = 0;
  let overwatchThreats = 0;
  const ghost: SkirmishFighter = { ...fighter, x, z, elevation: elev };
  for (const enemy of enemies) {
    const ranged = enemy.weapons.find(
      (w) => w.category !== 'Melee' && !w.traits.includes('Smoke') && !enemy.outOfAmmoIds.includes(w.id)
    );
    if (!ranged) continue;
    const ev = evaluateShot(state, enemy, ghost, ranged);
    if (ev.canShoot) {
      exposedToEnemies++;
      if (enemy.onOverwatch) overwatchThreats++;
    }
  }

  let coverLabel: TileSafetyReport['coverLabel'] = 'Exposed';
  if (inSmoke) coverLabel = 'Smoke Cover';
  else if (elev > 0 && hasHalfCover) coverLabel = 'High Ground + Cover';
  else if (elev > 0) coverLabel = 'High Ground';
  else if (hasHalfCover) coverLabel = 'Half Cover';

  const rating: TileSafetyReport['rating'] =
    exposedToEnemies === 0
      ? 'safe'
      : exposedToEnemies === 1 && (hasHalfCover || inSmoke || elev > 0)
      ? 'caution'
      : exposedToEnemies >= 2
      ? 'danger'
      : 'caution';

  return { x, z, elevation: elev, coverLabel, exposedToEnemies, overwatchThreats, rating };
}

export interface DestinationTacticsPreview {
  x: number;
  z: number;
  elevation: number;
  coverLabel: 'Full Cover' | 'High Ground + Cover' | 'High Ground' | 'Half Cover' | 'Smoke Cover' | 'Exposed';
  exposedToEnemies: number;
  overwatchThreats: number;
  rating: 'safe' | 'caution' | 'danger';
  shootableTargets: { id: string; name: string; hitChancePct: number; isTemplate: boolean }[];
  bestHitPct: number;
}

export function evaluateDestinationTactics(
  state: SkirmishState,
  fighter: SkirmishFighter,
  destX: number,
  destZ: number
): DestinationTacticsPreview {
  const base = evaluateTileSafety(state, fighter, destX, destZ);
  const tile = getTile(state.arena, destX, destZ);
  const elev = tile?.elevation ?? 0;
  const ghost: SkirmishFighter = { ...fighter, x: destX, z: destZ, elevation: elev };

  const activeEnemies = state.fighters.filter(
    (e) => e.team !== fighter.team && e.condition !== 'out_of_action'
  );

  // Check Full Cover adjacency against nearest enemy (quarter-inch edge aware)
  let hasFullCover = tile?.cover === 'full';
  if (!hasFullCover && activeEnemies.length > 0) {
    const nearest = activeEnemies.reduce((best, e) =>
      tileDistance(destX, destZ, e.x, e.z) < tileDistance(destX, destZ, best.x, best.z) ? e : best
    );
    const sx = Math.sign(nearest.x - destX);
    const sz = Math.sign(nearest.z - destZ);
    const dLen = Math.max(0.01, Math.hypot(nearest.x - destX, nearest.z - destZ));
    const adj = [
      sx !== 0 ? getTile(state.arena, destX + sx * 0.78, destZ) : undefined,
      sz !== 0 ? getTile(state.arena, destX, destZ + sz * 0.78) : undefined,
      getTile(state.arena, destX + ((nearest.x - destX) / dLen) * 0.7, destZ + ((nearest.z - destZ) / dLen) * 0.7),
    ];
    hasFullCover = adj.some(
      (ct) =>
        ct &&
        getEffectiveTileElevation(state, ct) >= elev &&
        (ct.type === 'blocked' ||
          ct.propType === 'bulkhead' ||
          ct.propType === 'high_wall' ||
          ct.propType === 'container')
    );
  }

  // Count Overwatch traps watching this destination
  let overwatchThreats = 0;
  for (const enemy of activeEnemies) {
    if (!enemy.onOverwatch || enemy.condition !== 'standing') continue;
    const owWeapon =
      enemy.weapons.find(
        (w) =>
          w.id === enemy.selectedWeaponId &&
          w.category !== 'Melee' &&
          !w.traits.includes('Smoke') &&
          !enemy.outOfAmmoIds.includes(w.id)
      ) ||
      enemy.weapons.find(
        (w) => w.category !== 'Melee' && !w.traits.includes('Smoke') && !enemy.outOfAmmoIds.includes(w.id)
      );
    if (!owWeapon) continue;
    const ev = evaluateShot(state, enemy, ghost, owWeapon);
    if (ev.canShoot) overwatchThreats++;
  }

  // Evaluate shootable targets from this destination with fighter's selected (or best ranged) weapon
  const selectedRanged = fighter.weapons.find(
    (w) =>
      w.id === fighter.selectedWeaponId &&
      w.category !== 'Melee' &&
      !w.traits.includes('Smoke') &&
      !fighter.outOfAmmoIds.includes(w.id)
  );
  const previewWeapon =
    selectedRanged ||
    fighter.weapons.find(
      (w) => w.category !== 'Melee' && !w.traits.includes('Smoke') && !fighter.outOfAmmoIds.includes(w.id)
    ) ||
    null;

  const shootableTargets: { id: string; name: string; hitChancePct: number; isTemplate: boolean }[] = [];
  if (previewWeapon && fighter.condition === 'standing') {
    for (const enemy of activeEnemies) {
      const ev = evaluateShot(state, ghost, enemy, previewWeapon);
      if (ev.canShoot) {
        shootableTargets.push({
          id: enemy.id,
          name: enemy.name.split(' ')[0],
          hitChancePct: ev.hitChancePct,
          isTemplate: ev.isTemplate,
        });
      }
    }
    shootableTargets.sort((a, b) => b.hitChancePct - a.hitChancePct);
  }

  const coverLabel: DestinationTacticsPreview['coverLabel'] =
    hasFullCover && base.coverLabel !== 'Smoke Cover' ? 'Full Cover' : base.coverLabel;

  const rating: DestinationTacticsPreview['rating'] =
    overwatchThreats > 0
      ? 'danger'
      : base.exposedToEnemies === 0
      ? 'safe'
      : base.rating === 'danger' && hasFullCover
      ? 'caution'
      : base.rating;

  return {
    x: destX,
    z: destZ,
    elevation: elev,
    coverLabel,
    exposedToEnemies: base.exposedToEnemies,
    overwatchThreats,
    rating,
    shootableTargets,
    bestHitPct: shootableTargets.length > 0 ? shootableTargets[0].hitChancePct : 0,
  };
}

export function getGlobalEnemyThreatTiles(
  state: SkirmishState,
  friendlyTeam: 'player' | 'enemy'
): { overwatchTiles: { x: number; z: number }[]; threatTiles: { x: number; z: number }[] } {
  const overwatchSet = new Set<string>();
  const threatSet = new Set<string>();
  const overwatchTiles: { x: number; z: number }[] = [];
  const threatTiles: { x: number; z: number }[] = [];

  const rivals = state.fighters.filter(
    (f) => f.team !== friendlyTeam && f.condition !== 'out_of_action' && f.condition !== 'seriously_injured'
  );

  for (const enemy of rivals) {
    const bestRanged = enemy.weapons.reduce<Weapon | null>((best, w) => {
      if (w.category === 'Melee' || w.traits.includes('Smoke') || enemy.outOfAmmoIds.includes(w.id)) {
        return best;
      }
      if (!best || w.longRange > best.longRange) return w;
      return best;
    }, null);

    if (!bestRanged) continue;
    const isOw = Boolean(enemy.onOverwatch && enemy.condition === 'standing');
    const maxR = Math.min(isOw ? 10 : 7, bestRanged.longRange);
    const seesThroughSmoke = hasWargear(enemy, 'photo_goggles') || hasAttachment(enemy, 'infra_sight');

    for (let z = 0; z < state.arena.depth; z++) {
      for (let x = 0; x < state.arena.width; x++) {
        if (x === enemy.x && z === enemy.z) continue;
        const tile = getTile(state.arena, x, z);
        if (!tile || tile.type === 'blocked' || tile.type === 'sump') continue;
        const d = tileDistance(enemy.x, enemy.z, x, z);
        if (d > maxR + 0.25) continue;
        const key = `${x},${z}`;
        if (overwatchSet.has(key)) continue;
        if (!isOw && threatSet.has(key)) continue;

        const ray = isRayBlocked(
          state,
          enemy.x,
          enemy.z,
          enemy.elevation,
          x,
          z,
          tile.elevation,
          seesThroughSmoke
        );
        if (ray.blocked) continue;

        if (isOw) {
          overwatchSet.add(key);
          overwatchTiles.push({ x, z });
        } else {
          threatSet.add(key);
          threatTiles.push({ x, z });
        }
      }
    }
  }

  return {
    overwatchTiles,
    threatTiles: threatTiles.filter((t) => !overwatchSet.has(`${t.x},${t.z}`)),
  };
}

export function evaluateShot(
  state: SkirmishState,
  attacker: SkirmishFighter,
  target: SkirmishFighter,
  rawWeapon: Weapon
): ShotEvaluation {
  const weapon = getEffectiveWeapon(attacker, rawWeapon);
  const isGas = weapon.traits.includes('Gas');
  const isToxin = weapon.traits.includes('Toxin');
  const isGraviton = weapon.traits.includes('Graviton Pulse');
  const isTemplate = weapon.traits.includes('Template');
  const isBlast = weapon.traits.includes('Blast');
  const targetAncestry = target.team === 'player' ? state.playerAncestry : state.enemyAncestry;
  const vartijanBonus =
    target.houseId === 'squats' && targetAncestry === 'vartijan' && (isBlast || isTemplate) ? 1 : 0;
  const respiratorBonus =
    (isGas && hasWargear(target, 'respirator') ? 2 : 0) +
    (isGas && hasWargear(target, 'filter_plugs') ? 1 : 0) +
    (isGas && hasBionic(target, 'bionic_heart') ? 1 : 0) +
    ((isGas || isToxin) && target.exoticBeast === 'phelynx' ? 2 : 0) +
    ((isGas || isToxin) && hasGeneSmithUpgrade(target, 'corrupted_slough') ? 2 : 0) +
    (isGas && hasSkill(target, 'wastes_born_in_the_saddle') ? 2 : 0);
  const effectiveFleshWounds = hasSkill(target, 'muscle_ironman')
    ? Math.max(0, target.fleshWounds - 2)
    : target.fleshWounds;
  const effectiveT = Math.max(1, target.stats.t - effectiveFleshWounds + respiratorBonus + vartijanBonus);

  // Special Ammo & Wyrd Weapon Buffs
  const dumDumBonus =
    hasAttachment(attacker, 'dumdum_rounds') &&
    (weapon.category === 'Pistol' || weapon.visualType === 'stub')
      ? 1
      : 0;
  const hotshotActive =
    hasAttachment(attacker, 'hotshot_las_pack') && weapon.visualType === 'las';
  const executionerActive =
    hasAttachment(attacker, 'executioner_ammo') &&
    (weapon.id.includes('shotgun') || weapon.id.includes('bolt'));
  const overchargeBonus = attacker.overchargeActive ? 1 : 0;
  const manstopperActive = hasAttachment(attacker, 'manstopper_shells') && weapon.category !== 'Melee';
  const attackerGuild = attacker.team === 'player' ? state.playerGuildAlliance : state.enemyGuildAlliance;
  const promethiumGuildBonus =
    attackerGuild === 'promethium_guild' && (weapon.traits.includes('Blaze') || weapon.traits.includes('Template'))
      ? 1
      : 0;
  const effectiveStr =
    weapon.strength + dumDumBonus + (hotshotActive ? 1 : 0) + overchargeBonus + promethiumGuildBonus;
  const effectiveAp =
    weapon.ap -
    (manstopperActive ? 1 : 0) -
    (hotshotActive ? 1 : 0) -
    (executionerActive ? 1 : 0) -
    overchargeBonus;
  const effectiveShortRange =
    weapon.shortRange +
    (manstopperActive ? 1 : 0) +
    (hasAttachment(attacker, 'las_projector') ? 1 : 0);

  const escherToxinBonus =
    (attacker.houseId === 'escher' || attacker.venatorLegacy === 'escher') && isToxin ? 1 : 0;
  const cawdorWrathBonus = attacker.blessedWrath ? 1 : 0;
  const ironArmTBonus = target.ironArmActive ? 1 : 0;
  const effectiveTWithBuff = effectiveT + ironArmTBonus;
  const woundNeed = isGraviton
    ? Math.max(2, Math.min(6, target.stats.s))
    : isToxin || isGas
    ? Math.max(2, Math.max(3, effectiveTWithBuff) - escherToxinBonus - cawdorWrathBonus)
    : Math.max(2, woundTargetRoll(effectiveStr, effectiveTWithBuff) - cawdorWrathBonus);

  const targetTile = getTile(state.arena, target.x, target.z);
  const inCoverTile = targetTile?.cover === 'half' || targetTile?.cover === 'full';
  const nomadCoverSaveBonus =
    (target.houseId === 'nomads' ||
      target.armorId === 'ash_cloak' ||
      hasSkill(target, 'wastes_born_in_the_saddle')) &&
    inCoverTile
      ? 1
      : 0;
  const ratlingCoverSaveBonus = target.abhumanLineage === 'ratling' && inCoverTile ? 1 : 0;
  const ironmanBlastSaveBonus = hasSkill(target, 'muscle_ironman') && isBlast ? 1 : 0;
  const frontalShieldBonus =
    hasWargear(target, 'assault_shield') && isInFrontArc(target, attacker.x, attacker.z) ? 2 : 0;
  const darkShieldBonus = target.darkShieldActive ? 2 : 0;
  const fireShieldBonus = target.fireShieldActive ? 1 : 0;
  const mirrorSaveBonus = target.unbreakableMirrorActive ? 2 : 0;
  const ablativeBonus = target.armorId === 'ablative_overlay' && !target.ablativeUsed ? 2 : 0;
  const targetRitual = target.team === 'player' ? state.playerDarkRitualActive : state.enemyDarkRitualActive;
  const targetPatron = target.team === 'player' ? state.playerChaosPatron : state.enemyChaosPatron;
  const tzeentchWardBonus =
    targetRitual && targetPatron === 'tzeentch' && target.houseId === 'chaos_helot' ? 1 : 0;
  const acidRainPenalty =
    state.acidRainActive &&
    targetTile?.cover !== 'full' &&
    target.dramatisId !== 'eyros_slagmyst' &&
    target.armorId !== 'ash_cloak' &&
    !hasSkill(target, 'wastes_born_in_the_saddle') &&
    !hasGeneSmithUpgrade(target, 'sump_survivor')
      ? 1
      : 0;
  let saveNeed =
    isGas || isGraviton
      ? 7
      : Math.max(
          2,
          target.stats.sv -
            effectiveAp -
            nomadCoverSaveBonus -
            ratlingCoverSaveBonus -
            ironmanBlastSaveBonus -
            frontalShieldBonus -
            darkShieldBonus -
            fireShieldBonus -
            mirrorSaveBonus -
            ablativeBonus -
            tzeentchWardBonus +
            acidRainPenalty
        );
  if (!isGas && (hasWargear(target, 'conversion_field') || hasWargear(target, 'displacer_field'))) {
    saveNeed = Math.min(saveNeed, 4);
  } else if (!isGas && (hasWargear(target, 'refractor_field') || target.bruteVariantId === 'arachni_rig')) {
    saveNeed = Math.min(saveNeed, 5);
  } else if (!isGas && (hasSkill(target, 'dodge') || hasWargear(target, 'blindsnake_pouch'))) {
    saveNeed = Math.min(saveNeed, 6);
  }

  const apCost = getShootApCost(attacker, weapon);

  const computeSplashVictims = (): string[] => {
    if (!isBlast && !isTemplate) return [];
    const radius = isBlast ? 1.5 : 1.35;
    return state.fighters
      .filter(
        (f) =>
          f.id !== attacker.id &&
          f.id !== target.id &&
          f.condition !== 'out_of_action' &&
          tileDistance(f.x, f.z, target.x, target.z) <= radius &&
          Math.abs(f.elevation - target.elevation) <= 1
      )
      .map((f) => f.id);
  };

  const emptyFailure = (reason: string, dist: number, blockerPoint?: ShotEvaluation['blockerPoint']): ShotEvaluation => ({
    canShoot: false,
    reason,
    distance: dist,
    rangeBand: dist <= effectiveShortRange ? 'Short' : 'Out',
    isTemplate,
    coverPenalty: 0,
    apCost,
    highGroundBonus: 0,
    aimBonus: 0,
    rangeMod: 0,
    houseMod: 0,
    neededRoll: 7,
    hitChancePct: 0,
    woundNeed,
    saveNeed,
    blockerPoint,
    splashVictimIds: [],
    activeBonuses: [],
  });

  const dist = tileDistance(attacker.x, attacker.z, target.x, target.z);

  if (isEngaged(state, attacker)) {
    return emptyFailure('Engaged in melee — Fight or Retreat first', dist);
  }
  if (weapon.category === 'Melee') {
    return emptyFailure('Melee weapon — use Fight (1 AP) or Charge (2 AP)', dist);
  }
  if (weapon.traits.includes('Smoke')) {
    return emptyFailure('Smoke Grenade — use Throw Smoke action', dist);
  }
  if (isWeaponProfileSpent(attacker, rawWeapon)) {
    return emptyFailure('Single Shot expended for this skirmish', dist);
  }
  if (isWeaponProfileOutOfAmmo(attacker, rawWeapon)) {
    return emptyFailure(
      weapon.traits.includes('Scarce')
        ? 'Out of ammo (Scarce — cannot reload)'
        : 'Out of ammo — use Reload (1 AP)',
      dist
    );
  }
  if (attacker.actionsRemaining < apCost) {
    return emptyFailure(`Unwieldy weapon requires ${apCost} AP (equip Suspensors or Third Arm)`, dist);
  }
  if (dist > weapon.longRange + 0.35) {
    return emptyFailure(`Out of range (max ${weapon.longRange * 2}")`, dist);
  }

  const hasThermalOptic =
    hasWargear(attacker, 'photo_goggles') ||
    hasAttachment(attacker, 'infra_sight') ||
    hasBionic(attacker, 'ocular_cyber') ||
    Boolean(attacker.telemetryActive);

  // Pitch Black darkness visibility cap: 3 tiles (6") unless Revealed, Burning, Thermal Optic, or Cyber-Mastiff within 4 tiles
  const mastiffSpot =
    (attacker.exoticBeast === 'cyber_mastiff' || attacker.exoticBeast === 'grapplehawk') && dist <= 4.25;
  if (
    state.pitchBlack &&
    dist > 3.25 &&
    !target.revealedThisRound &&
    !target.onFire &&
    !hasThermalOptic &&
    !mastiffSpot
  ) {
    return emptyFailure('Pitch Black — Target hidden beyond 6" (needs Photo-Goggles/Infra-Sight/Mastiff)', dist);
  }

  // Ash Waste Nomad Sky Mantle: Nomads in Cover cannot be targeted beyond 6 tiles (12")!
  if (
    target.houseId === 'nomads' &&
    (targetTile?.cover === 'half' || targetTile?.cover === 'full') &&
    dist > 6.25 &&
    !hasThermalOptic
  ) {
    return emptyFailure('Nomad Sky Mantle — Target cloaked in cover beyond 12"', dist);
  }

  // Active Nomad Ash Storm: cuts visibility to 6 tiles for non-Nomads without thermal optics!
  const ashStormActive = (state.ashStormRounds || 0) > 0;
  if (
    ashStormActive &&
    dist > 6.25 &&
    attacker.houseId !== 'nomads' &&
    !hasThermalOptic &&
    !mastiffSpot
  ) {
    return emptyFailure('Ash Storm — Swirling dust blocks sight beyond 12"', dist);
  }

  const seesThroughSmoke =
    attacker.houseId === 'nomads' ||
    hasWargear(attacker, 'photo_goggles') ||
    hasAttachment(attacker, 'infra_sight');
  const ray = isRayBlocked(
    state,
    attacker.x,
    attacker.z,
    attacker.elevation,
    target.x,
    target.z,
    target.elevation,
    seesThroughSmoke
  );

  if (ray.blocked) {
    return emptyFailure(ray.reason || 'Blocked — No Line of Sight', dist, ray.blockerPoint);
  }

  // Also check if target itself is sitting inside a smoke cloud (unless Nomad, Photo-Goggles, or Infra-Sight)
  if (!seesThroughSmoke) {
    const targetInSmoke = state.smokeClouds.some(
      (c) => Math.hypot(target.x - c.x, target.z - c.z) <= 1.05 && Math.abs(target.elevation - c.elevation) <= 1
    );
    if (targetInSmoke) {
      return emptyFailure('Target concealed inside Smoke Cloud', dist, {
        x: target.x,
        z: target.z,
        elevation: target.elevation,
      });
    }
  }

  const rangeBand: 'Short' | 'Long' = dist <= effectiveShortRange + 0.25 ? 'Short' : 'Long';
  const splashVictimIds = computeSplashVictims();

  if (isTemplate) {
    return {
      canShoot: true,
      distance: dist,
      rangeBand,
      isTemplate: true,
      coverPenalty: 0,
      apCost,
      highGroundBonus: 0,
      aimBonus: 0,
      rangeMod: 0,
      houseMod: 0,
      neededRoll: 1,
      hitChancePct: 100,
      woundNeed,
      saveNeed,
      splashVictimIds,
      activeBonuses: ['Template Auto-Hit'],
    };
  }

  const activeBonuses: string[] = [];
  let coverPenalty = 0;
  let fullCover = false;

  // Check Full Cover (-2) vs Half Cover (-1): leaning out from solid wall/bulkhead/container facing shooter
  const stepToShooterX = Math.sign(attacker.x - target.x);
  const stepToShooterZ = Math.sign(attacker.z - target.z);
  const dLen = Math.max(0.01, dist);
  const coverAdjTiles = [
    stepToShooterX !== 0 ? getTile(state.arena, target.x + stepToShooterX * 0.78, target.z) : undefined,
    stepToShooterZ !== 0 ? getTile(state.arena, target.x, target.z + stepToShooterZ * 0.78) : undefined,
    getTile(
      state.arena,
      target.x + ((attacker.x - target.x) / dLen) * 0.7,
      target.z + ((attacker.z - target.z) / dLen) * 0.7
    ),
  ];
  const leaningOnHeavyWall = coverAdjTiles.some(
    (ct) =>
      ct &&
      getEffectiveTileElevation(state, ct) >= target.elevation &&
      (ct.type === 'blocked' || ct.propType === 'bulkhead' || ct.propType === 'high_wall' || ct.propType === 'container')
  );

  if (targetTile?.cover === 'full' || (leaningOnHeavyWall && dist >= 2.2)) {
    coverPenalty = -2;
    fullCover = true;
    activeBonuses.push('Full Cover (-2)');
  } else if (targetTile?.cover === 'half' || ray.interveningHalfCover) {
    coverPenalty = -1;
  }
  if (target.condition === 'pinned') coverPenalty = Math.min(coverPenalty, -1);

  // Sheen Bird, Telemetry, Trick Shot, Marksman, Mono-Sight, Grapplehawk, Infra-Sight & Bionic Eye reduce Cover penalty!
  if (attacker.telemetryActive && coverPenalty < 0) {
    coverPenalty = 0;
    activeBonuses.push('Telemetry Link (Ignores Cover)');
  } else if (hasSkill(attacker, 'trick_shot') && coverPenalty < 0) {
    coverPenalty = Math.min(0, coverPenalty + 1);
    activeBonuses.push('Trick Shot (+1 vs Cover)');
  } else if (
    (attacker.exoticBeast === 'sheen_bird' ||
      (attacker.exoticBeast === 'grapplehawk' && dist <= 6.25) ||
      hasSkill(attacker, 'marksman') ||
      hasAttachment(attacker, 'mono_sight')) &&
    coverPenalty === -1
  ) {
    coverPenalty = 0;
    activeBonuses.push(
      hasSkill(attacker, 'marksman')
        ? 'Marksman (Ignores Half Cover)'
        : hasAttachment(attacker, 'mono_sight')
        ? 'Mono-Sight (Ignores Half Cover)'
        : 'Companion Spotter (Ignores Cover)'
    );
  } else if (
    (attacker.abhumanLineage === 'ratling' || hasGeneSmithUpgrade(attacker, 'outsiders_eye')) &&
    attacker.aimed &&
    coverPenalty === -1
  ) {
    coverPenalty = 0;
    activeBonuses.push(
      hasGeneSmithUpgrade(attacker, 'outsiders_eye')
        ? "Outsider's Eye Aim (Ignores Half Cover)"
        : "Ratling Sniper's Nest (Ignores Half Cover)"
    );
  } else if (
    coverPenalty < 0 &&
    (hasAttachment(attacker, 'infra_sight') ||
      hasBionic(attacker, 'bionic_eye') ||
      hasBionic(attacker, 'ocular_cyber'))
  ) {
    coverPenalty = Math.min(0, coverPenalty + 1);
    activeBonuses.push('Optic Targeting (+1 vs Cover)');
  }

  // Delaque Shadow Stalkers, Delaque Venator Legacy & Cameleoline Cloak: extra -1 Hit when target is in cover or Pitch Black
  if ((target.houseId === 'delaque' || target.venatorLegacy === 'delaque') && coverPenalty < 0) {
    coverPenalty -= 1;
    activeBonuses.push(target.houseId === 'delaque' ? 'Delaque Shadow (-1)' : 'Shadow-Spy Legacy (-1)');
  }
  if (hasWargear(target, 'cameleoline_cloak') && (inCoverTile || state.pitchBlack)) {
    coverPenalty -= 1;
    activeBonuses.push('Cameleoline Cloak (-1)');
  }

  // Stealth & Defensive Skills / Wyrd Shrouds
  if (target.psychicShroud) {
    coverPenalty -= 2;
    activeBonuses.push('Psychic Shroud (-2)');
  }
  if (target.fireShieldActive) {
    coverPenalty -= 1;
    activeBonuses.push('Fire Shield (-1)');
  }
  if (target.scramblerActive) {
    coverPenalty -= 1;
    activeBonuses.push('Scrambler Field (-1)');
  }
  if (hasSkill(target, 'evade') && target.condition === 'standing') {
    const evadePen = rangeBand === 'Long' ? -2 : -1;
    coverPenalty += evadePen;
    activeBonuses.push(`Evade (${evadePen})`);
  }
  if (hasSkill(target, 'lie_low') && target.condition === 'pinned' && dist > 5.1) {
    coverPenalty -= 2;
    activeBonuses.push('Lie Low (-2)');
  }
  if (hasSkill(target, 'obfuscation_faceless') && dist > 5.1) {
    coverPenalty -= 2;
    activeBonuses.push('Faceless (-2)');
  }

  // Shooting into Melee: -1 Hit & Stray Shot risk if target is engaged with an ally of the attacker
  const engagedWithAttackerAlly = state.fighters.some(
    (ally) =>
      ally.team === attacker.team &&
      ally.id !== attacker.id &&
      ally.condition === 'standing' &&
      ally.elevation === target.elevation &&
      tileDistance(ally.x, ally.z, target.x, target.z) <= MELEE_ENGAGE_RANGE
  );
  let shootingIntoMelee = false;
  if (engagedWithAttackerAlly) {
    coverPenalty -= 1;
    shootingIntoMelee = true;
    activeBonuses.push('Into Melee (-1 · Stray Risk)');
  }

  // Target Priority: warn if a standing unengaged enemy with clear LOS is strictly closer (Marksman waives!)
  const targetPriorityWarn =
    !hasSkill(attacker, 'marksman') &&
    state.fighters.some((other) => {
      if (
        other.id === target.id ||
        other.team === attacker.team ||
        other.condition !== 'standing'
      ) {
        return false;
      }
      const oDist = tileDistance(attacker.x, attacker.z, other.x, other.z);
      if (oDist + 0.5 >= dist || oDist > weapon.longRange) return false;
      const oRay = isRayBlocked(
        state,
        attacker.x,
        attacker.z,
        attacker.elevation,
        other.x,
        other.z,
        other.elevation,
        seesThroughSmoke
      );
      return !oRay.blocked;
    });
  if (targetPriorityWarn) {
    activeBonuses.push(`Target Priority (Cl ${attacker.stats.cl}+)`);
  }

  const rangeMod = rangeBand === 'Short' ? weapon.accShort : weapon.accLong;
  const highGroundBonus = attacker.elevation > target.elevation ? 1 : 0;

  // Van Saar Archeotek Precision & Van Saar Venator Legacy: Aim grants +2; Telescopic/Mono-Sight/Psyber-Eagle/Fast Shot bonuses
  let aimBonus = 0;
  if (attacker.aimed) {
    const hasArcheotekAim = attacker.houseId === 'vansaar' || attacker.venatorLegacy === 'vansaar';
    aimBonus = hasArcheotekAim ? 2 : 1;
    if (hasAttachment(attacker, 'telescopic_sight') && rangeBand === 'Long') {
      aimBonus += 1;
      activeBonuses.push('Telescopic Scope (+1 Long)');
    }
    if (hasAttachment(attacker, 'mono_sight')) {
      aimBonus += 1;
      activeBonuses.push('Mono-Sight (+1 Aim)');
    }
    if (attacker.exoticBeast === 'psyber_eagle') {
      aimBonus += 1;
      activeBonuses.push('Psyber-Eagle (+1 Aim)');
    }
    if (hasSkill(attacker, 'fast_shot')) {
      aimBonus += 1;
      activeBonuses.push('Fast Shot Aim');
    } else if (hasArcheotekAim) {
      activeBonuses.push(attacker.houseId === 'vansaar' ? 'Van Saar +2 Aim' : 'Archeotek Legacy +2 Aim');
    }
  }

  let houseMod = 0;
  if (attacker.telemetryActive) {
    houseMod += 2;
    activeBonuses.push('Telemetry Link (+2)');
  }
  if (attacker.chronoSlowed) {
    houseMod -= 2;
    activeBonuses.push('Chrono-Slowed (-2)');
  }
  if (executionerActive) {
    houseMod += 1;
    activeBonuses.push('Executioner Ammo (+1 Hit, -1 AP)');
  }
  if (hotshotActive) activeBonuses.push('Hotshot Las (+1S, -1 AP)');
  if (overchargeBonus > 0) activeBonuses.push('Overcharged (+1S, -1 AP)');
  if (hasSkill(attacker, 'gunfighter') && (weapon.category === 'Pistol' || weapon.traits.includes('Sidearm'))) {
    houseMod += 1;
    activeBonuses.push('Gunfighter (+1 Pistol)');
  }
  if (hasSkill(attacker, 'ballistics_expert') && rangeBand === 'Long') {
    houseMod += 1;
    activeBonuses.push('Ballistics Expert (+1 Long)');
  }
  if (ashStormActive && attacker.houseId !== 'nomads' && !hasThermalOptic) {
    houseMod -= 1;
    activeBonuses.push('Ash Storm (-1)');
  }
  if (attacker.exoticBeast === 'sheen_bird' && dist <= 6.25) {
    houseMod += 1;
    activeBonuses.push('Sheen Bird (+1)');
  }
  if (attacker.legendaryName === 'bullet_lord' && weapon.traits.includes('Rapid Fire')) {
    houseMod += 1;
    activeBonuses.push('Bullet Lord (+1 RF)');
  }
  if (attacker.legendaryName === 'too_pretty' && attacker.condition === 'pinned') {
    houseMod -= 1;
    activeBonuses.push('Too Pretty Pinned (-1)');
  }
  if (hasSkill(attacker, 'hip_shooting') && rangeBand === 'Short') {
    houseMod += 1;
    activeBonuses.push('Hip Shooting (+1)');
  }
  // Leadership / Faction Auras within 3 tiles: Overseer & Big Brother
  const overseerAura = state.fighters.some(
    (a) =>
      a.id !== attacker.id &&
      a.team === attacker.team &&
      a.condition === 'standing' &&
      hasSkill(a, 'overseer') &&
      tileDistance(a.x, a.z, attacker.x, attacker.z) <= 3.15
  );
  if (overseerAura) {
    houseMod += 1;
    activeBonuses.push('Overseer Aura (+1)');
  }
  if (target.stats.t >= 4) {
    const bigBroAura = state.fighters.some(
      (a) =>
        a.team === attacker.team &&
        a.condition === 'standing' &&
        hasSkill(a, 'bravado_big_brother') &&
        tileDistance(a.x, a.z, attacker.x, attacker.z) <= 3.15
    );
    if (bigBroAura) {
      houseMod += 1;
      activeBonuses.push('Big Brother (+1 vs T4+)');
    }
  }
  if (hasSkill(attacker, 'underhive_scavenger_king')) {
    const nearObj = state.arena.tiles.some(
      (t) => t.objective && tileDistance(t.x, t.z, attacker.x, attacker.z) <= 3.15
    );
    if (nearObj || attacker.carryingLoot) {
      houseMod += 1;
      activeBonuses.push('Scavenger King (+1)');
    }
  }
  if (attacker.houseId === 'cawdor') {
    const nearbyAlly = state.fighters.some(
      (a) =>
        a.id !== attacker.id &&
        a.team === attacker.team &&
        a.condition === 'standing' &&
        tileDistance(a.x, a.z, attacker.x, attacker.z) <= 2.2
    );
    if (nearbyAlly) {
      houseMod += 1;
      activeBonuses.push('Cawdor Faith (+1)');
    }
  }
  if (
    attacker.houseId === 'enforcers' &&
    (weapon.traits.includes('Concussion') || weapon.traits.includes('Blast'))
  ) {
    houseMod += 1;
    activeBonuses.push('Precinct Drill (+1)');
  }
  if (target.houseId === 'corpsegrinder' && dist <= 4.1) {
    houseMod -= 1;
    activeBonuses.push('Butcher Mask (-1 · Ld Check)');
  }
  if (attacker.role === 'Leader' && hasBoon(state, attacker.team, 'archeotech_device')) {
    houseMod += 1;
    activeBonuses.push('Archeotech (+1)');
  }
  if (frontalShieldBonus > 0) activeBonuses.push('Vigilance Shield (+2 Sv)');
  if (ablativeBonus > 0) activeBonuses.push('Ablative Overlay (+2 Sv)');
  if (dumDumBonus > 0) activeBonuses.push('Dum-Dum (+1S)');
  if (manstopperActive) activeBonuses.push('Manstopper (-1 AP)');
  if (hasAttachment(attacker, 'inferno_ammo')) activeBonuses.push('Inferno Blaze');
  if (hasAttachment(attacker, 'rad_rounds')) activeBonuses.push('Rad Rounds');
  if (attacker.blessedWrath) activeBonuses.push("Emperor's Wrath (+1 Wnd/Blaze)");
  if (isGas && respiratorBonus > 0) activeBonuses.push(`Gas Filter (+${respiratorBonus}T)`);
  if (!isGas && (hasWargear(target, 'conversion_field') || hasWargear(target, 'displacer_field'))) {
    activeBonuses.push('Field Save 4++');
  } else if (!isGas && hasWargear(target, 'refractor_field')) {
    activeBonuses.push('Refractor 5++');
  }
  if (attacker.abhumanLineage === 'ratling' && rangeBand === 'Long') {
    houseMod += 1;
    activeBonuses.push('Ratling Long Range (+1)');
  }
  if (ratlingCoverSaveBonus > 0) {
    activeBonuses.push('Ratling Slippery (+1 Cover Sv)');
  }
  if (attacker.abhumanLineage === 'squat' && weapon.traits.includes('Rapid Fire')) {
    houseMod += 1;
    activeBonuses.push('Squat Steadfast (+1 RF)');
  }
  if (attacker.houseId === 'outcasts') {
    const mobAllies = state.fighters.filter(
      (a) =>
        a.id !== attacker.id &&
        a.team === attacker.team &&
        a.condition === 'standing' &&
        tileDistance(a.x, a.z, attacker.x, attacker.z) <= 3.1
    ).length;
    if (mobAllies >= 2) {
      houseMod += 1;
      activeBonuses.push('Outcast Scum Mob (+1)');
    }
    if (
      attacker.outcastArchetype === 'gunslinger' &&
      (weapon.category === 'Pistol' || weapon.traits.includes('Sidearm'))
    ) {
      houseMod += 1;
      activeBonuses.push('Gunslinger Quick-Draw (+1)');
    }
  }
  if (attackerGuild === 'house_greim' && attacker.aimed) {
    houseMod += 1;
    activeBonuses.push('House Greim Drill (+1 Aim)');
  }
  if (target.bruteVariantId === 'piscean_spektor') {
    houseMod -= 1;
    activeBonuses.push('Piscean Spektor Hover (-1)');
  }
  if (weapon.traits.includes('Melta') && rangeBand === 'Short') {
    activeBonuses.push('Melta Auto-OOA');
  }
  if (isGraviton) {
    activeBonuses.push(`Graviton Pulse (vs S${target.stats.s} · Grav Well)`);
  }
  if (weapon.traits.includes('Silent')) {
    activeBonuses.push('Silent (No Alarm)');
  }
  const strayCandidate = findLineOfFireStrayCandidate(state, attacker, target);
  if (strayCandidate) {
    activeBonuses.push(`Stray Risk: ${strayCandidate.name}`);
  }
  const vendettaRivalry = findActiveNemesisRivalry(state, attacker, target) || undefined;
  if (vendettaRivalry) {
    activeBonuses.push('Vendetta Hatred (Re-roll 1s)');
  }

  const totalMod = rangeMod + coverPenalty + highGroundBonus + aimBonus + houseMod;
  const needed = Math.min(6, Math.max(2, attacker.stats.bs - totalMod));
  const baseHitProb = (7 - needed) / 6;
  const effectiveHitProb = vendettaRivalry ? baseHitProb + (1 / 6) * baseHitProb : baseHitProb;
  const hitChancePct = Math.min(99, Math.round(effectiveHitProb * 100));

  return {
    canShoot: true,
    distance: dist,
    rangeBand,
    isTemplate: false,
    coverPenalty,
    fullCover,
    shootingIntoMelee,
    targetPriorityWarn,
    apCost,
    highGroundBonus,
    aimBonus,
    rangeMod,
    houseMod,
    neededRoll: needed,
    hitChancePct,
    woundNeed,
    saveNeed,
    splashVictimIds,
    activeBonuses,
    strayRiskFighterName: strayCandidate?.name,
    strayRiskPoint: strayCandidate
      ? { x: strayCandidate.x, z: strayCandidate.z, elevation: strayCandidate.elevation }
      : undefined,
    vendettaRivalry,
    isGraviton: isGraviton || undefined,
  };
}

function woundTargetRoll(strength: number, toughness: number): number {
  if (strength >= toughness * 2) return 2;
  if (strength > toughness) return 3;
  if (strength === toughness) return 4;
  if (strength * 2 <= toughness) return 6;
  return 5;
}

function vfxColorForWeapon(weapon: Weapon): number {
  switch (weapon.visualType) {
    case 'las':
      return 0xf43f5e;
    case 'plasma':
      return 0x38bdf8;
    case 'flamer':
      return 0xf97316;
    case 'web':
      return 0x2dd4bf;
    default:
      return 0xfacc15;
  }
}

function appendLog(state: SkirmishState, entry: Omit<CombatLogEntry, 'id'>): CombatLogEntry[] {
  return [{ ...entry, id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` }, ...state.logs].slice(0, 35);
}

// --- CHECK VICTORY / ROUND END ---

function recomputeObjectives(state: SkirmishState): { player: number; enemy: number } {
  let player = 0;
  let enemy = 0;
  state.arena.tiles.forEach((t) => {
    if (!t.objective) return;
    const holder = state.fighters.find(
      (f) =>
        f.condition !== 'out_of_action' &&
        f.condition !== 'seriously_injured' &&
        tileDistance(f.x, f.z, t.x, t.z) <= INTERACT_RANGE
    );
    if (holder?.team === 'player') player++;
    else if (holder?.team === 'enemy') enemy++;
  });
  return { player, enemy };
}

function evaluateSingleSubPlot(
  state: SkirmishState,
  team: 'player' | 'enemy',
  subPlot: ActiveSubPlotState | null | undefined,
  isRoundEnd: boolean
): ActiveSubPlotState | null {
  if (!subPlot) return null;
  if (subPlot.completed) return subPlot;
  const teamFighters = state.fighters.filter((f) => f.team === team);
  const enemyFighters = state.fighters.filter((f) => f.team !== team);
  const kills = (state.killFeed || []).filter((k) => k.killerTeam === team);
  let progress = subPlot.progress;

  switch (subPlot.id) {
    case 'assassinate_officer': {
      const officerDown = enemyFighters.some(
        (f) => (f.role === 'Leader' || f.role === 'Champion') && f.condition === 'out_of_action'
      );
      if (officerDown) progress = subPlot.target;
      break;
    }
    case 'hold_high_ground': {
      if (isRoundEnd) {
        const hasElevated = teamFighters.some(
          (f) => f.condition === 'standing' && f.elevation >= 1
        );
        if (hasElevated) progress = Math.min(subPlot.target, progress + 1);
      }
      break;
    }
    case 'loot_and_pillage': {
      const secured = teamFighters.reduce((s, f) => s + (f.battleStats?.objectivesSecured || 0), 0);
      progress = Math.min(subPlot.target, secured);
      break;
    }
    case 'no_mercy': {
      progress = Math.min(subPlot.target, kills.length);
      break;
    }
    case 'blood_feud': {
      const meleeKills = kills.filter((k) => k.method === 'melee' || k.method === 'coup_de_grace').length;
      progress = Math.min(subPlot.target, meleeKills);
      break;
    }
    case 'sabotage_supply': {
      const barrels = teamFighters.reduce((s, f) => s + (f.battleStats?.barrelsDetonated || 0), 0);
      const genDamaged =
        state.generatorTarget && state.generatorTarget.wounds < state.generatorTarget.maxWounds ? 1 : 0;
      progress = Math.min(subPlot.target, barrels + genDamaged);
      break;
    }
    case 'first_blood': {
      const feed = state.killFeed || [];
      if (feed.length > 0 && feed[0].killerTeam === team) {
        progress = subPlot.target;
      }
      break;
    }
    case 'stealth_strike': {
      const hits = teamFighters.reduce((s, f) => s + (f.battleStats?.shotsHit || 0), 0);
      progress = Math.min(subPlot.target, hits);
      break;
    }
    case 'trial_by_fire': {
      const rookieDmg = teamFighters
        .filter((f) => f.role === 'Juve' || f.role === 'Prospect' || f.role === 'Ganger')
        .reduce((s, f) => s + (f.battleStats?.woundsDealt || 0), 0);
      progress = Math.min(subPlot.target, rookieDmg);
      break;
    }
    case 'stand_your_ground': {
      const bottled = team === 'player' ? state.playerBottled : state.enemyBottled;
      if (!bottled) progress = Math.min(subPlot.target, state.round);
      break;
    }
    case 'bounty_hunt': {
      const dmg = teamFighters.reduce((s, f) => s + (f.battleStats?.woundsDealt || 0), 0);
      progress = Math.min(subPlot.target, dmg);
      break;
    }
    case 'relic_recovery': {
      if (state.round >= 3 || (state.playerHouseCards && team === 'player' && state.playerHouseCards.length === 0)) {
        progress = subPlot.target;
      }
      break;
    }
  }
  return {
    ...subPlot,
    progress,
    completed: progress >= subPlot.target,
  };
}

export function advanceTurnIfNeeded(state: SkirmishState): SkirmishState {
  if (state.status !== 'active') return state;

  const obj = recomputeObjectives(state);
  const nextPlayerSubPlot = evaluateSingleSubPlot(state, 'player', state.playerSubPlot, false);
  const nextEnemySubPlot = evaluateSingleSubPlot(state, 'enemy', state.enemySubPlot, false);
  let subPlotLogs = state.logs;
  if (nextPlayerSubPlot?.completed && !state.playerSubPlot?.completed) {
    const def = SUB_PLOTS[nextPlayerSubPlot.id];
    subPlotLogs = appendLog(
      { ...state, logs: subPlotLogs },
      {
        round: state.round,
        team: 'player',
        headline: `Sub-Plot Completed: ${def.name}!`,
        detail: `${def.rewardSummary} will be awarded at battle resolution.`,
      }
    );
  }

  // Track Venator Bounty Claim officer kills
  const playerBountyKills = (state.killFeed || []).filter((k) => {
    if (k.killerTeam !== 'player') return false;
    const victim = state.fighters.find((f) => f.id === k.victimId);
    return victim && (victim.role === 'Leader' || victim.role === 'Champion');
  }).length;
  const enemyBountyKills = (state.killFeed || []).filter((k) => {
    if (k.killerTeam !== 'enemy') return false;
    const victim = state.fighters.find((f) => f.id === k.victimId);
    return victim && (victim.role === 'Leader' || victim.role === 'Champion');
  }).length;

  let next: SkirmishState = {
    ...state,
    logs: subPlotLogs,
    playerObjectivesHeld: obj.player,
    enemyObjectivesHeld: obj.enemy,
    playerSubPlot: nextPlayerSubPlot,
    enemySubPlot: nextEnemySubPlot,
    bountyKills: { player: playerBountyKills, enemy: enemyBountyKills },
  };

  // Mission-Specific Win Conditions:
  // 1. Sabotage: Promethium Generator Core destroyed -> immediate victory!
  if (next.arena.missionId === 'sabotage' && next.generatorTarget && next.generatorTarget.wounds <= 0) {
    return {
      ...next,
      status: 'victory',
      endReason: `${next.playerGangName} detonated the Promethium Generator Core!`,
    };
  }
  // 2. Looters & Caravan Heist: First gang to extract 2 Caskets/Cargo Crates wins immediately!
  if (next.arena.missionId === 'looters' || next.arena.missionId === 'caravan_heist') {
    const label = next.arena.missionId === 'caravan_heist' ? 'Guild Cargo Crates' : 'Loot Caskets';
    if (next.lootExtracted.player >= 2) {
      return {
        ...next,
        status: 'victory',
        endReason: `${next.playerGangName} extracted 2 ${label}!`,
      };
    }
    if (next.lootExtracted.enemy >= 2) {
      return {
        ...next,
        status: 'defeat',
        endReason: `${next.enemyGangName} escaped with 2 ${label}!`,
      };
    }
  }
  // 3. Ambush: 2+ player fighters breaking out across the far edge wins!
  if (next.arena.missionId === 'ambush' && next.escapedFighters.player >= 2) {
    return {
      ...next,
      status: 'victory',
      endReason: `${next.playerGangName} broke through the ambush (${next.escapedFighters.player} escaped)!`,
    };
  }
  // 4. Rescue Mission: Captive extracted wins! Captive killed loses!
  if (next.arena.missionId === 'rescue_mission') {
    if (next.captiveExtracted) {
      return {
        ...next,
        status: 'victory',
        endReason: `${next.playerGangName} freed and extracted their captive safely!`,
      };
    }
    const captive = next.fighters.find((f) => f.isCaptive);
    if (captive && captive.condition === 'out_of_action') {
      return {
        ...next,
        status: 'defeat',
        endReason: `The captive ${captive.name} was taken Out of Action before extraction!`,
      };
    }
  }
  // 5. King of the Spire: First gang to 3 Spire Control Points wins!
  if (next.arena.missionId === 'king_of_the_spire' && next.spirePoints) {
    if (next.spirePoints.player >= 3) {
      return {
        ...next,
        status: 'victory',
        endReason: `${next.playerGangName} claimed the Spire Summit (3 Spire Points)!`,
      };
    }
    if (next.spirePoints.enemy >= 3) {
      return {
        ...next,
        status: 'defeat',
        endReason: `${next.enemyGangName} held the Spire Summit (3 Spire Points)!`,
      };
    }
  }

  // Check total wipeout
  const playerAlive = next.fighters.filter((f) => f.team === 'player' && f.condition !== 'out_of_action');
  const enemyAlive = next.fighters.filter((f) => f.team === 'enemy' && f.condition !== 'out_of_action');

  if (enemyAlive.length === 0) {
    return {
      ...next,
      status: 'victory',
      endReason: `${next.enemyGangName} wiped out!`,
      logs: appendLog(next, {
        round: next.round,
        team: 'system',
        headline: `${next.playerGangName} Secured the Sector`,
        detail: `All fighters from ${next.enemyGangName} were taken Out of Action.`,
      }),
    };
  }
  if (playerAlive.length === 0) {
    return {
      ...next,
      status: 'defeat',
      endReason: `${next.playerGangName} was forced out of the sector.`,
      logs: appendLog(next, {
        round: next.round,
        team: 'system',
        headline: `${next.enemyGangName} Secured the Sector`,
        detail: `All fighters from ${next.playerGangName} were taken Out of Action.`,
      }),
    };
  }

  // If current active fighter still has actions, stay on same team
  const selected = next.fighters.find((f) => f.id === next.selectedFighterId);
  if (selected && !selected.activated && selected.actionsRemaining > 0 && selected.condition !== 'out_of_action') {
    return next;
  }

  // Group Activation Chain: keep active team going if chained allies remain within range!
  if (next.groupActivationChain && next.groupActivationChain.remaining > 0) {
    const chain = next.groupActivationChain;
    const chainedAlly = next.fighters.find(
      (f) =>
        f.team === chain.team &&
        f.condition !== 'out_of_action' &&
        !f.activated &&
        tileDistance(f.x, f.z, chain.originX, chain.originZ) <= chain.maxRange + 0.25
    );
    if (chainedAlly) {
      const nextRem = chain.remaining - 1;
      return {
        ...next,
        activeTeam: chain.team,
        selectedFighterId: chainedAlly.id,
        actionMode: 'select',
        groupActivationChain: nextRem > 0 ? { ...chain, remaining: nextRem } : null,
        logs: appendLog(next, {
          round: next.round,
          team: chain.team,
          headline: `Group Activation -> ${chainedAlly.name}`,
          detail: 'Chained activation triggers before the rival gang can respond!',
        }),
      };
    } else {
      next = { ...next, groupActivationChain: null };
    }
  }

  const playerReady = next.fighters.filter(
    (f) => f.team === 'player' && f.condition !== 'out_of_action' && !f.activated
  );
  const enemyReady = next.fighters.filter(
    (f) => f.team === 'enemy' && f.condition !== 'out_of_action' && !f.activated
  );

  // Switch to other team if they have ready fighters
  if (next.activeTeam === 'player' && enemyReady.length > 0) {
    return {
      ...next,
      activeTeam: 'enemy',
      selectedFighterId: enemyReady[0].id,
      actionMode: 'select',
    };
  }
  if (next.activeTeam === 'enemy' && playerReady.length > 0) {
    return {
      ...next,
      activeTeam: 'player',
      selectedFighterId: playerReady[0].id,
      actionMode: 'select',
    };
  }
  if (playerReady.length > 0) {
    return {
      ...next,
      activeTeam: 'player',
      selectedFighterId: playerReady[0].id,
      actionMode: 'select',
    };
  }
  if (enemyReady.length > 0) {
    return {
      ...next,
      activeTeam: 'enemy',
      selectedFighterId: enemyReady[0].id,
      actionMode: 'select',
    };
  }

  // --- END OF ROUND: BOTTLE TESTS, SMOKE DISSIPATION & RECOVERY ---
  const nextRound = next.round + 1;
  if (nextRound > next.maxRounds) {
    const playerScore =
      obj.player * 2 + playerAlive.length + next.lootExtracted.player * 3 + next.escapedFighters.player * 2;
    const enemyScore =
      obj.enemy * 2 + enemyAlive.length + next.lootExtracted.enemy * 3 + next.escapedFighters.enemy * 2;
    const won = playerScore >= enemyScore;
    return {
      ...next,
      status: won ? 'victory' : 'defeat',
      endReason: won
        ? `${next.playerGangName} dominated at Round ${next.maxRounds} (${obj.player} objectives held).`
        : `${next.enemyGangName} dominated at Round ${next.maxRounds} (${obj.enemy} objectives held).`,
      logs: appendLog(next, {
        round: next.round,
        team: 'system',
        headline: won ? `${next.playerGangName} Hold the Sector` : `${next.enemyGangName} Hold the Sector`,
        detail: `Final standing: ${playerAlive.length} vs ${enemyAlive.length} fighters, ${obj.player} vs ${obj.enemy} objectives.`,
      }),
    };
  }

  let enemyBottled = next.enemyBottled;
  let playerBottled = next.playerBottled;
  let ironWillActive = { ...next.ironWillActive };
  let logs = next.logs;

  // Individual Bottle Tests (both teams): failing marks the gang Bottled and triggers Cool checks -> Broken fighters!
  for (const team of ['enemy', 'player'] as const) {
    const alreadyBottled = team === 'enemy' ? enemyBottled : playerBottled;
    const teamFighters = next.fighters.filter((f) => f.team === team);
    const totalTeam = teamFighters.length;
    const teamDown = teamFighters.filter(
      (f) => f.condition === 'out_of_action' || f.condition === 'seriously_injured'
    ).length;
    const gangName = team === 'enemy' ? next.enemyGangName : next.playerGangName;
    const houseId = team === 'enemy' ? next.enemyHouseId : next.playerHouseId;

    if (!alreadyBottled && teamDown >= Math.max(2, Math.ceil(totalTeam * 0.45))) {
      if (ironWillActive[team]) {
        ironWillActive[team] = false;
        logs = appendLog(
          { ...next, logs },
          {
            round: next.round,
            team,
            headline: `${gangName} — Never Say Die!`,
            detail: 'Underdog grit auto-passed the Bottle Test.',
          }
        );
      } else {
        const hasIronWill = teamFighters.some(
          (f) => f.condition === 'standing' && !f.broken && hasSkill(f, 'iron_will_skill')
        );
        const teamAlliance = team === 'player' ? next.playerGuildAlliance : next.enemyGuildAlliance;
        const enemyAlliance = team === 'player' ? next.enemyGuildAlliance : next.playerGuildAlliance;
        const hasOrlockLegacy =
          houseId === 'venators' && teamFighters.some((f) => f.venatorLegacy === 'orlock');
        const bottleBonus =
          (houseId === 'orlock' || hasOrlockLegacy ? 2 : 0) +
          (hasBoon(next, team, 'drinking_hole') ? 2 : 0) +
          (hasIronWill ? 2 : 0) +
          (teamAlliance === 'house_koiron' ? 2 : 0) +
          (teamAlliance === 'house_greim' ? 1 : 0) -
          (enemyAlliance === 'imperial_imposters' ? 1 : 0);
        const roll = d6() + teamDown - bottleBonus;
        if (roll > totalTeam) {
          if (team === 'enemy') enemyBottled = true;
          else playerBottled = true;
          logs = appendLog(
            { ...next, logs },
            {
              round: next.round,
              team: 'system',
              headline: `${gangName} Bottled Out! (Roll ${roll} > ${totalTeam})`,
              detail: `Fighters must now pass Cool tests each round or become Broken and flee the sector.`,
            }
          );
        }
      }
    }
  }

  // Dissipate Smoke Clouds
  const remainingSmoke: SmokeCloud[] = next.smokeClouds
    .map((c) => ({ ...c, roundsLeft: c.roundsLeft - 1 }))
    .filter((c) => c.roundsLeft > 0);

  // Reset activations, roll recovery for Seriously Injured (with Assist + Slopper), resolve Blaze burns, Broken Cool & Rally checks!
  const blazeNotes: string[] = [];
  const moraleNotes: string[] = [];
  let refreshedFighters: SkirmishFighter[] = next.fighters.map((f) => {
    if (f.condition === 'out_of_action') return f;
    let condition: SkirmishFighter['condition'] = f.condition;
    let fleshWounds = f.fleshWounds;
    let currentWounds = f.currentWounds;
    let onFire = Boolean(f.onFire);
    let broken = Boolean(f.broken);
    let webbed = Boolean(f.webbed);
    let blind = Boolean(f.blind);
    let insane = Boolean(f.insane);
    const wasConcussed = Boolean(f.concussed) && f.houseId !== 'goliath';

    if (blind) {
      blind = false;
      blazeNotes.push(`${f.name}'s vision cleared from Flash`);
    }

    if (webbed) {
      const solventBonus = hasWargear(f, 'web_solvent') ? 2 : 0;
      const strBonus = f.stats.s >= 4 ? 1 : 0;
      const webRoll = d6() + solventBonus + strBonus;
      if (webRoll >= 6) {
        webbed = false;
        condition = 'pinned';
        blazeNotes.push(`${f.name} tore free from Webbing!`);
      } else if (webRoll <= 1 && solventBonus === 0) {
        webbed = false;
        condition = 'out_of_action';
        currentWounds = 0;
        blazeNotes.push(`${f.name} suffocated in Web cocoon (OOA)!`);
      } else {
        blazeNotes.push(`${f.name} remained trapped in Webbing (${webRoll}/6+)`);
      }
    }

    const fighterAlliance = f.team === 'player' ? next.playerGuildAlliance : next.enemyGuildAlliance;
    const oppAlliance = f.team === 'player' ? next.enemyGuildAlliance : next.playerGuildAlliance;
    const fighterPatron = f.team === 'player' ? next.playerChaosPatron : next.enemyChaosPatron;
    const fighterRitual = f.team === 'player' ? next.playerDarkRitualActive : next.enemyDarkRitualActive;
    const enemyCorpseGuildNear =
      oppAlliance === 'corpse_guild' &&
      next.fighters.some(
        (e) =>
          e.team !== f.team &&
          e.condition === 'standing' &&
          tileDistance(e.x, e.z, f.x, f.z) <= 3.15
      );

    if (insane && condition !== 'out_of_action') {
      const coolBonus =
        (f.houseId === 'orlock' || f.venatorLegacy === 'orlock' ? 2 : 0) +
        (fighterAlliance === 'house_koiron' ? 2 : 0) -
        (enemyCorpseGuildNear ? 1 : 0);
      if (twoD6() + coolBonus >= f.stats.cl) {
        insane = false;
        moraleNotes.push(`${f.name} recovered from Insanity!`);
      } else {
        moraleNotes.push(`${f.name} remained Insane`);
      }
    }

    if (onFire) {
      const extRoll = d6() + (fighterAlliance === 'water_guild' ? 1 : 0);
      if (extRoll >= 4) {
        onFire = false;
        blazeNotes.push(`${f.name} extinguished flames`);
      } else {
        const effT = Math.max(1, f.stats.t - fleshWounds);
        if (d6() >= woundTargetRoll(3, effT)) {
          if (f.stats.sv > 6 || d6() < f.stats.sv) {
            currentWounds = Math.max(0, currentWounds - 1);
            if (currentWounds === 0) {
              const nurgleResil =
                fighterRitual && fighterPatron === 'nurgle' && f.houseId === 'chaos_helot' ? -1 : 0;
              const injMod =
                (f.houseId === 'goliath' || f.venatorLegacy === 'goliath' ? -1 : 0) +
                (hasSkill(f, 'true_grit') || hasGeneSmithUpgrade(f, 'scarred_veteran') ? -1 : 0) +
                (hasGeneSmithUpgrade(f, 'terminal_biology') ? 1 : 0) +
                (f.chemElixir === 'night_night' ? -1 : 0) +
                nurgleResil;
              const inj = Math.max(1, d6() + injMod);
              if (inj >= 5 || condition === 'seriously_injured') {
                condition = 'out_of_action';
                onFire = false;
              } else if (inj >= 3) {
                condition = 'seriously_injured';
              } else {
                fleshWounds += 1;
                currentWounds = 1;
              }
            }
            blazeNotes.push(`${f.name} burned by Blaze`);
          }
        }
      }
    }

    if (condition === 'seriously_injured') {
      const slopperBonus = (f.team === 'player' ? next.playerSlopper : next.enemySlopper) ? 1 : 0;
      const assistBonus = f.assistedRecovery ? 1 : 0;
      const unstoppableBonus =
        hasSkill(f, 'unstoppable') || f.bruteVariantId === 'outcast_mutated_ogryn' ? 1 : 0;
      const nearbyMedicae = next.fighters.some(
        (m) =>
          m.team === f.team &&
          m.condition === 'standing' &&
          (hasSkill(m, 'medicae') || hasWargear(m, 'medicae_kit')) &&
          tileDistance(m.x, m.z, f.x, f.z) <= 2.25
      );
      const rec = d6() + slopperBonus + assistBonus + unstoppableBonus + (nearbyMedicae ? 1 : 0);
      if (rec >= 5) {
        condition = 'pinned';
        fleshWounds += 1;
      } else if (rec <= 1 && f.houseId !== 'goliath' && f.venatorLegacy !== 'goliath' && !nearbyMedicae) {
        condition = 'out_of_action';
      }
    } else if (
      (hasSkill(f, 'unstoppable') || f.bruteVariantId === 'outcast_mutated_ogryn') &&
      fleshWounds > 0 &&
      d6() >= 4
    ) {
      fleshWounds = Math.max(0, fleshWounds - 1);
      blazeNotes.push(`${f.name} shrugged off a Flesh Wound (Unstoppable)`);
    }

    // Flesh Wound Death check: if Toughness reduced to 0, immediately Out of Action!
    if (condition !== 'out_of_action' && f.stats.t - fleshWounds <= 0) {
      condition = 'out_of_action';
      blazeNotes.push(`${f.name} succumbed to Flesh Wounds (T0 -> OOA)`);
    }

    // Bottled Cool / Rally checks
    if (condition !== 'out_of_action' && condition !== 'seriously_injured') {
      const teamBottled = f.team === 'player' ? playerBottled : enemyBottled;
      const leaderNearby = next.fighters.some(
        (l) =>
          l.team === f.team &&
          l.role === 'Leader' &&
          l.condition === 'standing' &&
          !l.broken &&
          tileDistance(l.x, l.z, f.x, f.z) <= 2.5
      );
      const inspirationalNearby = next.fighters.some(
        (l) =>
          l.team === f.team &&
          l.condition === 'standing' &&
          !l.broken &&
          hasSkill(l, 'inspirational') &&
          tileDistance(l.x, l.z, f.x, f.z) <= 3.15
      );
      const regroupNearby = next.fighters.some(
        (l) =>
          l.team === f.team &&
          l.condition === 'standing' &&
          !l.broken &&
          hasSkill(l, 'regroup') &&
          tileDistance(l.x, l.z, f.x, f.z) <= 4.15
      );
      const coolBonus =
        (f.houseId === 'orlock' || f.venatorLegacy === 'orlock' ? 2 : 0) +
        (fighterAlliance === 'house_koiron' ? 2 : 0) +
        (leaderNearby ? 1 : 0) +
        (inspirationalNearby ? 2 : 0) -
        (enemyCorpseGuildNear ? 1 : 0);

      if (broken) {
        // Test Rally (Regroup auto-rallies within 4 tiles!)
        if (regroupNearby || twoD6() + coolBonus >= f.stats.cl) {
          broken = false;
          moraleNotes.push(`${f.name} Rallied${regroupNearby ? ' (Regroup)' : ''}!`);
        }
      } else if (teamBottled) {
        // Bottled gang Cool check (Frenzon, Lobo-Chip, Spawn, Mutated Ogryn, Icrotic Slime, Too Pretty, Devotion auto-pass!)
        const autoPassMorale =
          f.legendaryName === 'too_pretty' ||
          Boolean(f.blessedDevotion) ||
          hasWargear(f, 'frenzon_collar') ||
          hasBionic(f, 'lobo_chip') ||
          hasGeneSmithUpgrade(f, 'iron_willed') ||
          f.bruteVariantId === 'chaos_spawn_brute' ||
          f.bruteVariantId === 'outcast_mutated_ogryn' ||
          f.chemElixir === 'icrotic_slime';
        if (!autoPassMorale && twoD6() + coolBonus < f.stats.cl) {
          broken = true;
          moraleNotes.push(`${f.name} BROKE (fleeing)!`);
        }
      }
    }

    const baseAp =
      condition === 'seriously_injured' || webbed
        ? 1
        : wasConcussed && !hasBionic(f, 'cranial_cyber') && !hasSkill(f, 'iron_jaw') && !hasWargear(f, 'web_solvent')
        ? 1
        : 2;
    return {
      ...f,
      currentWounds,
      condition,
      fleshWounds,
      onFire,
      broken,
      webbed,
      blind,
      insane,
      assistedRecovery: false,
      disarmed: false,
      revealedThisRound: false,
      psychicShroud: false,
      darkShieldActive: false,
      ironArmActive: false,
      quickenedActive: false,
      arachnosisActive: false,
      hammerhandActive: false,
      fireShieldActive: false,
      levitatingActive: false,
      overchargeActive: false,
      scramblerActive: false,
      telemetryActive: false,
      unbreakableMirrorActive: false,
      warpStrengthActive: false,
      timeWarpActive: false,
      chronoSlowed: false,
      overseerUsedThisRound: false,
      spireKillApUsed: false,
      familiarUsedThisRound: false,
      blessedWrath: false,
      blessedDevotion: false,
      concussed: false,
      onOverwatch: false,
      stimmed: false,
      activated: f.isCaptive && !f.captiveFreed ? true : false,
      actionsRemaining: f.isCaptive && !f.captiveFreed ? 0 : baseAp,
      aimed: false,
    };
  });

  // Scenario End-Phase Scoring: King of the Spire & Border Dispute!
  let nextSpirePoints = next.spirePoints ? { ...next.spirePoints } : { player: 0, enemy: 0 };
  if (next.arena.missionId === 'king_of_the_spire') {
    if (obj.player > obj.enemy) {
      nextSpirePoints.player += 1;
      logs = appendLog(
        { ...next, logs },
        {
          round: next.round,
          team: 'player',
          headline: `${next.playerGangName} held the Spire Summit (+1 pt · ${nextSpirePoints.player}/3)`,
          detail: 'Controlling the elevated Command Gantry advances Dominion over the dome.',
        }
      );
    } else if (obj.enemy > obj.player) {
      nextSpirePoints.enemy += 1;
      logs = appendLog(
        { ...next, logs },
        {
          round: next.round,
          team: 'enemy',
          headline: `${next.enemyGangName} held the Spire Summit (+1 pt · ${nextSpirePoints.enemy}/3)`,
          detail: 'Enemy fighters control the elevated summit — dislodge them!',
        }
      );
    }
    if (nextSpirePoints.player >= 3 || nextSpirePoints.enemy >= 3) {
      const won = nextSpirePoints.player >= 3;
      return {
        ...next,
        spirePoints: nextSpirePoints,
        status: won ? 'victory' : 'defeat',
        endReason: won
          ? `${next.playerGangName} crowned King of the Spire (3/3 Spire Points)!`
          : `${next.enemyGangName} claimed the Spire Summit (3/3 Spire Points)!`,
        logs,
      };
    }
  }
  if (next.arena.missionId === 'border_dispute' && next.round >= 4) {
    if (obj.player >= 2 && obj.player > obj.enemy) {
      return {
        ...next,
        status: 'victory',
        endReason: `${next.playerGangName} secured the Border Dispute (${obj.player}/3 beacons held at Round ${next.round})!`,
        logs,
      };
    }
    if (obj.enemy >= 2 && obj.enemy > obj.player) {
      return {
        ...next,
        status: 'defeat',
        endReason: `${next.enemyGangName} won the Border Dispute (${obj.enemy}/3 beacons held at Round ${next.round})!`,
        logs,
      };
    }
  }

  // Round-End Sub-Plot Evaluation (e.g. Hold the High Ground, Stand Your Ground)
  const roundEndPlayerSub = evaluateSingleSubPlot(
    { ...next, fighters: refreshedFighters, playerBottled, enemyBottled, round: nextRound },
    'player',
    next.playerSubPlot,
    true
  );
  const roundEndEnemySub = evaluateSingleSubPlot(
    { ...next, fighters: refreshedFighters, playerBottled, enemyBottled, round: nextRound },
    'enemy',
    next.enemySubPlot,
    true
  );

  // Round 2 & Round 3 Reinforcements arrival!
  let nextReinforcements = next.reinforcements
    ? { player: [...next.reinforcements.player], enemy: [...next.reinforcements.enemy] }
    : { player: [], enemy: [] };

  if (nextRound === 2 || nextRound === 3) {
    for (const side of ['player', 'enemy'] as const) {
      if (nextReinforcements[side].length > 0) {
        const reserve = nextReinforcements[side].shift()!;
        const edgeCandidates = getDeployZoneCandidates(next.arena, side, false).filter(
          (t) => !isTileOccupied(refreshedFighters, t.x, t.z)
        );
        if (edgeCandidates.length > 0) {
          const spawnTile = edgeCandidates[Math.floor(Math.random() * edgeCandidates.length)];
          const arrived = toSkirmishFighter(
            reserve,
            side,
            spawnTile.x,
            spawnTile.z,
            spawnTile.elevation,
            nextRound * 100 + refreshedFighters.length
          );
          refreshedFighters = [...refreshedFighters, arrived];
          logs = appendLog(
            { ...next, logs },
            {
              round: nextRound,
              team: side,
              headline: `Reinforcement Arrived: ${arrived.name}!`,
              detail: `Entered the sector along the ${side === 'player' ? 'south' : 'north'} edge at (${spawnTile.x}, ${spawnTile.z}).`,
            }
          );
        }
      }
    }
  }

  // --- 2D6 BADZONE ROUND EVENTS & LIVE 3D HAZARDS ---
  let nextPitchBlack = Boolean(next.pitchBlack);
  let nextAcidRain = Boolean(next.acidRainActive);
  let nextQuakeSeq = next.quakeTriggerSeq || 0;
  let nextCollapsedTiles = [...(next.collapsedTiles || [])];
  let nextToxicClouds: ToxicGasCloud[] = (next.toxicGasClouds || [])
    .map((c) => {
      const dx = Math.floor(Math.random() * 3) - 1;
      const dz = Math.floor(Math.random() * 3) - 1;
      return {
        ...c,
        x: Math.max(1, Math.min(next.arena.width - 2, c.x + dx)),
        z: Math.max(1, Math.min(next.arena.depth - 2, c.z + dz)),
        roundsLeft: c.roundsLeft - 1,
      };
    })
    .filter((c) => c.roundsLeft > 0);
  let nextSwarms: SwarmHazard[] = (next.swarmHazards || [])
    .map((s) => ({ ...s, roundsLeft: s.roundsLeft - 1 }))
    .filter((s) => s.roundsLeft > 0);
  let nextBadzoneEvent: ActiveBadzoneEvent | null = next.activeBadzoneEvent || null;

  if (next.badzoneEventsEnabled !== false) {
    const ev = rollBadzoneRoundEvent(nextRound, next.badzoneCondition || 'standard');
    nextBadzoneEvent = ev;
    if (ev.id === 'power_outage') {
      nextPitchBlack = true;
    } else if (ev.id === 'sump_gas_drift') {
      nextToxicClouds.push({
        id: `gas_r${nextRound}_${Date.now()}`,
        x: Math.max(2, Math.min(next.arena.width - 3, Math.floor(next.arena.width * (0.25 + Math.random() * 0.5)))),
        z: Math.max(2, Math.min(next.arena.depth - 3, Math.floor(next.arena.depth * (0.25 + Math.random() * 0.5)))),
        elevation: 0,
        roundsLeft: 3,
      });
    } else if (ev.id === 'hive_quake') {
      nextQuakeSeq += 1;
      const quakeVictims: string[] = [];
      refreshedFighters = refreshedFighters.map((f) => {
        if (f.condition === 'standing' && f.elevation >= 1 && d6() < f.stats.i) {
          quakeVictims.push(f.name);
          return { ...f, condition: 'pinned' };
        }
        return f;
      });
      const fragileCand = next.arena.tiles.find(
        (t) => t.fragile && t.elevation > 0 && !nextCollapsedTiles.includes(`${t.x},${t.z}`)
      );
      if (fragileCand) {
        nextCollapsedTiles.push(`${fragileCand.x},${fragileCand.z}`);
      }
      if (quakeVictims.length > 0) {
        ev.summary += ` Pinned on high ground: ${quakeVictims.join(', ')}.`;
      }
    } else if (ev.id === 'acid_rain') {
      nextAcidRain = true;
    } else if (ev.id === 'ripperjack_swarm') {
      const targetF = refreshedFighters.find((f) => f.condition === 'standing' && !f.isCaptive);
      const sx = targetF ? Math.round(targetF.x) : Math.floor(next.arena.width / 2);
      const sz = targetF ? Math.round(targetF.z) : Math.floor(next.arena.depth / 2);
      nextSwarms.push({
        id: `swarm_r${nextRound}_${Date.now()}`,
        x: sx,
        z: sz,
        elevation: targetF?.elevation || 0,
        roundsLeft: 2,
      });
    } else if (ev.id === 'promethium_leak') {
      const midX = next.arena.width / 2;
      const midZ = next.arena.depth / 2;
      refreshedFighters = refreshedFighters.map((f) => {
        if (f.condition !== 'out_of_action' && tileDistance(f.x, f.z, midX, midZ) <= 2.6 && d6() >= 4) {
          return { ...f, onFire: true };
        }
        return f;
      });
    } else if (ev.id === 'calm') {
      if (next.badzoneCondition !== 'acid_rain') nextAcidRain = false;
    }

    if (ev.id !== 'calm') {
      logs = appendLog(
        { ...next, logs },
        {
          round: nextRound,
          team: 'system',
          headline: `Badzone Event (2D6: ${ev.roll}) — ${ev.name}`,
          detail: ev.summary,
        }
      );
    }
  }

  // Resolve Toxic Sump Gas & Ripperjack Swarm hazard checks on fighters!
  const hazardHits: string[] = [];
  if (nextToxicClouds.length > 0 || nextSwarms.length > 0) {
    refreshedFighters = refreshedFighters.map((f) => {
      if (f.condition === 'out_of_action' || f.isCaptive) return f;
      let nextF = f;
      // Toxic Gas check
      const inGas = nextToxicClouds.some((g) => tileDistance(g.x, g.z, f.x, f.z) <= 1.65);
      const guild = f.team === 'player' ? next.playerGuildAlliance : next.enemyGuildAlliance;
      const ritual = f.team === 'player' ? next.playerDarkRitualActive : next.enemyDarkRitualActive;
      const patron = f.team === 'player' ? next.playerChaosPatron : next.enemyChaosPatron;
      const gasImmune =
        hasWargear(f, 'respirator') ||
        guild === 'water_guild' ||
        (ritual && patron === 'nurgle' && f.houseId === 'chaos_helot') ||
        f.dramatisId === 'eyros_slagmyst' ||
        hasGeneSmithUpgrade(f, 'sump_survivor');
      if (inGas && !gasImmune && d6() > Math.max(1, f.stats.t - f.fleshWounds)) {
        const fw = f.fleshWounds + 1;
        hazardHits.push(`${f.name} choked in Toxic Sump Gas (+1 Flesh Wound)`);
        nextF = {
          ...nextF,
          fleshWounds: fw,
          condition: f.stats.t - fw <= 0 ? 'out_of_action' : nextF.condition,
        };
      }
      // Ripperjack Swarm check
      const inSwarm = nextSwarms.some((s) => tileDistance(s.x, s.z, f.x, f.z) <= 1.5);
      if (inSwarm && nextF.condition === 'standing') {
        hazardHits.push(`${f.name} ambushed by Ripperjack Swarm (Pinned!)`);
        nextF = { ...nextF, condition: 'pinned' };
      }
      return nextF;
    });
  }
  if (hazardHits.length > 0) {
    logs = appendLog(
      { ...next, logs },
      {
        round: nextRound,
        team: 'system',
        headline: 'Badzone Hazard Casualties',
        detail: hazardHits.join(' · '),
      }
    );
  }

  if (blazeNotes.length > 0) {
    logs = appendLog(
      { ...next, logs },
      {
        round: next.round,
        team: 'system',
        headline: 'End Phase: Blaze & Injury Checks',
        detail: blazeNotes.join(' · '),
      }
    );
  }
  if (moraleNotes.length > 0) {
    logs = appendLog(
      { ...next, logs },
      {
        round: next.round,
        team: 'system',
        headline: 'Morale & Broken Checks',
        detail: moraleNotes.join(' · '),
      }
    );
  }

  const pPriorityMod =
    (next.playerHouseId === 'genestealer' ? 1 : 0) +
    (next.playerGuildAlliance === 'coin_guild' || next.playerGuildAlliance === 'imperial_imposters' ? 1 : 0) +
    (next.playerHouseId === 'outcasts' && next.playerOutcastArchetype === 'mastermind' ? 1 : 0) +
    (next.playerDarkRitualActive && next.playerChaosPatron === 'slaanesh' ? 1 : 0) +
    (hasBoon(next, 'player', 'spire_access') ? 1 : 0);
  const ePriorityMod =
    (next.enemyHouseId === 'genestealer' ? 1 : 0) +
    (next.enemyGuildAlliance === 'coin_guild' || next.enemyGuildAlliance === 'imperial_imposters' ? 1 : 0) +
    (next.enemyHouseId === 'outcasts' && next.enemyOutcastArchetype === 'mastermind' ? 1 : 0) +
    (next.enemyDarkRitualActive && next.enemyChaosPatron === 'slaanesh' ? 1 : 0) +
    (hasBoon(next, 'enemy', 'spire_access') ? 1 : 0);
  const pPriority = d6() + pPriorityMod;
  const ePriority = d6() + ePriorityMod;
  const priorityTeam: 'player' | 'enemy' = pPriority >= ePriority ? 'player' : 'enemy';
  const firstActive = refreshedFighters.find(
    (f) => f.team === priorityTeam && f.condition !== 'out_of_action' && (!f.isCaptive || f.captiveFreed)
  );

  logs = appendLog(
    { ...next, logs },
    {
      round: nextRound,
      team: 'system',
      headline: `Round ${nextRound} — ${priorityTeam === 'player' ? next.playerGangName : next.enemyGangName} hold Priority`,
      detail: `Priority roll: ${pPriority} vs ${ePriority}. Alternating activations reset.`,
    }
  );

  const nextAshStormRounds = Math.max(0, (next.ashStormRounds || 0) - 1);
  const pStigBonus = refreshedFighters.some(
    (f) => f.team === 'player' && f.condition !== 'out_of_action' && f.bruteVariantId === 'stig_shambler'
  )
    ? 1
    : 0;
  const eStigBonus = refreshedFighters.some(
    (f) => f.team === 'enemy' && f.condition !== 'out_of_action' && f.bruteVariantId === 'stig_shambler'
  )
    ? 1
    : 0;
  const nextCawdorFaithDice = {
    player:
      next.playerHouseId === 'cawdor'
        ? Math.min(
            7,
            refreshedFighters.filter((f) => f.team === 'player' && f.condition !== 'out_of_action').length +
              pStigBonus
          )
        : 0,
    enemy:
      next.enemyHouseId === 'cawdor'
        ? Math.min(
            7,
            refreshedFighters.filter((f) => f.team === 'enemy' && f.condition !== 'out_of_action').length +
              eStigBonus
          )
        : 0,
  };

  const remainingGraviton: GravitonZone[] = (next.gravitonZones || [])
    .map((g) => ({ ...g, roundsLeft: g.roundsLeft - 1 }))
    .filter((g) => g.roundsLeft > 0);

  return {
    ...next,
    round: nextRound,
    priorityTeam,
    pitchBlack: nextPitchBlack,
    acidRainActive: nextAcidRain,
    quakeTriggerSeq: nextQuakeSeq,
    collapsedTiles: nextCollapsedTiles,
    toxicGasClouds: nextToxicClouds,
    swarmHazards: nextSwarms,
    activeBadzoneEvent: nextBadzoneEvent,
    spirePoints: nextSpirePoints,
    playerSubPlot: roundEndPlayerSub,
    enemySubPlot: roundEndEnemySub,
    activeTeam: priorityTeam,
    selectedFighterId: firstActive?.id ?? null,
    actionMode: 'select',
    fighters: refreshedFighters,
    reinforcements: nextReinforcements,
    smokeClouds: remainingSmoke,
    gravitonZones: remainingGraviton,
    cawdorFaithDice: nextCawdorFaithDice,
    ashStormRounds: nextAshStormRounds,
    groupActivationChain: null,
    playerBottled,
    enemyBottled,
    ironWillActive,
    logs,
  };
}

// --- OVERWATCH INTERRUPT REACTION ---

function triggerOverwatchReactions(state: SkirmishState, moverId: string): SkirmishState {
  let curr = state;
  const mover = curr.fighters.find((f) => f.id === moverId);
  if (!mover || mover.condition === 'out_of_action') return curr;

  const watchers = curr.fighters.filter(
    (w) => w.team !== mover.team && w.onOverwatch && w.condition === 'standing'
  );

  for (const watcher of watchers) {
    const liveMover = curr.fighters.find((f) => f.id === moverId);
    if (!liveMover || liveMover.condition === 'out_of_action') break;

    // Vision Arc: enemy Overwatch only triggers inside watcher's 180° front arc (or within 2 tiles close-quarters)
    if (
      !isInFrontArc(watcher, liveMover.x, liveMover.z) &&
      tileDistance(watcher.x, watcher.z, liveMover.x, liveMover.z) > 2.1
    ) {
      continue;
    }

    const weapon =
      watcher.weapons.find(
        (w) => w.id === watcher.selectedWeaponId && w.category !== 'Melee' && !w.traits.includes('Smoke')
      ) ||
      watcher.weapons.find(
        (w) => w.category !== 'Melee' && !w.traits.includes('Smoke') && !watcher.outOfAmmoIds.includes(w.id)
      );
    if (!weapon) continue;

    const ev = evaluateShot(curr, watcher, liveMover, weapon);
    if (!ev.canShoot) continue;

    // Resolve Overwatch snap-shot without ending mover's turn prematurely unless mover is Pinned/OOA!
    const prepared: SkirmishState = {
      ...curr,
      fighters: curr.fighters.map((f) =>
        f.id === watcher.id
          ? { ...f, onOverwatch: false, selectedWeaponId: weapon.id, actionsRemaining: 2, activated: false }
          : f
      ),
    };
    const shotState = resolveShootCore(prepared, watcher.id, moverId, true);
    const updatedMover = shotState.fighters.find((f) => f.id === moverId);
    const moverPinned = updatedMover && updatedMover.condition !== 'standing';
    curr = {
      ...shotState,
      fighters: shotState.fighters.map((f) => {
        if (f.id === watcher.id) return { ...f, onOverwatch: false, actionsRemaining: 0, activated: true };
        if (f.id === moverId && moverPinned) return { ...f, actionsRemaining: 0, activated: true };
        return f;
      }),
    };
  }
  return curr;
}

// --- PLAYER / AI ACTIONS ---

export function executeMove(state: SkirmishState, fighterId: string, toX: number, toZ: number): SkirmishState {
  const destX = snapQuarterCoord(toX);
  const destZ = snapQuarterCoord(toZ);
  const fighter = state.fighters.find((f) => f.id === fighterId);
  const destTile = getTile(state.arena, destX, destZ);
  if (!fighter || !destTile || fighter.actionsRemaining <= 0 || fighter.activated) return state;

  const reachable = getReachableTiles(state, fighter);
  const chosenReach = reachable.find((r) => coordsMatch(r.x, r.z, destX, destZ));
  const isCrawl = fighter.condition === 'seriously_injured';

  // Gap Leap Initiative check!
  if (chosenReach?.isLeap && chosenReach.gapX !== undefined && chosenReach.gapZ !== undefined) {
    const leapRoll = d6();
    if (leapRoll < fighter.stats.i) {
      const gapTile = getTile(state.arena, chosenReach.gapX, chosenReach.gapZ);
      const fallTile =
        gapTile && gapTile.type !== 'blocked' && gapTile.type !== 'sump' && !isTileOccupied(state.fighters, gapTile.x, gapTile.z, fighter.id)
          ? gapTile
          : getTile(state.arena, fighter.x, fighter.z)!;
      const drop = Math.max(1, fighter.elevation - fallTile.elevation);
      const fallStr = 3 + drop * 2;
      const effT = Math.max(1, fighter.stats.t - fighter.fleshWounds);
      let newWounds = fighter.currentWounds;
      let newCond: SkirmishFighter['condition'] = 'pinned';
      if (d6() >= woundTargetRoll(fallStr, effT) && (fighter.stats.sv > 6 || d6() < fighter.stats.sv)) {
        newWounds = Math.max(0, newWounds - 1);
        if (newWounds === 0) {
          newCond = d6() >= 5 ? 'out_of_action' : 'seriously_injured';
        }
      }
      const fighters = state.fighters.map((f) =>
        f.id === fighterId
          ? {
              ...f,
              x: fallTile.x,
              z: fallTile.z,
              elevation: fallTile.elevation,
              currentWounds: newWounds,
              condition: newCond,
              actionsRemaining: 0,
              activated: true,
            }
          : f
      );
      return advanceTurnIfNeeded({
        ...state,
        fighters,
        actionMode: 'select',
        lastVfx: {
          id: `vfx_fall_${Date.now()}`,
          type: newCond === 'out_of_action' ? 'ooa' : 'hit',
          from: { x: fighter.x, y: fighter.elevation, z: fighter.z },
          to: { x: fallTile.x, y: fallTile.elevation, z: fallTile.z },
          color: 0xf97316,
          label: 'LEAP FAILED!',
          subLabel: `FELL L${drop} (S${fallStr})`,
        },
        logs: appendLog(state, {
          round: state.round,
          team: fighter.team,
          headline: `${fighter.name} botched the Gantry Leap!`,
          detail: `Rolled ${leapRoll} vs I${fighter.stats.i}+ and tumbled ${drop} level${drop > 1 ? 's' : ''} (S${fallStr} impact).`,
        }),
      });
    }
  }

  // Check enemy Booby Traps along movement path (reveal within 2 tiles, trigger within 1 tile!)
  let actualDestX = destX;
  let actualDestZ = destZ;
  let triggeredTrap: BoobyTrap | null = null;
  let nextTraps = state.boobyTraps ? state.boobyTraps.map((t) => ({ ...t })) : [];
  const newlySpottedTrapNames: string[] = [];

  if (nextTraps.length > 0 && !isCrawl) {
    const waypoints: { x: number; z: number }[] =
      chosenReach?.path && chosenReach.path.length > 0
        ? chosenReach.path
        : [
            { x: fighter.x, z: fighter.z },
            { x: (fighter.x + destX) * 0.5, z: (fighter.z + destZ) * 0.5 },
            { x: destX, z: destZ },
          ];
    for (const wp of waypoints) {
      const wpTile = getTile(state.arena, wp.x, wp.z);
      const wpElev = wpTile ? getEffectiveTileElevation(state, wpTile) : fighter.elevation;
      for (const tr of nextTraps) {
        if (tr.triggered || tr.ownerTeam === fighter.team) continue;
        if (Math.abs(tr.elevation - wpElev) > 0) continue;
        const distToTrap = tileDistance(wp.x, wp.z, tr.x, tr.z);
        if (distToTrap <= 2.15 && !tr.revealed) {
          tr.revealed = true;
          newlySpottedTrapNames.push(`${tr.type.toUpperCase()} Trap at (${tr.x},${tr.z})`);
        }
        if (distToTrap <= 1.05 && !triggeredTrap) {
          triggeredTrap = tr;
          actualDestX = wp.x;
          actualDestZ = wp.z;
          break;
        }
      }
      if (triggeredTrap) break;
    }
  }

  const finalDestTile = getTile(state.arena, actualDestX, actualDestZ) || destTile;
  const facing = Math.atan2(actualDestX - fighter.x, actualDestZ - fighter.z);
  const remaining = triggeredTrap ? 0 : fighter.actionsRemaining - 1;

  // Check Looters & Caravan Heist extraction at home edge
  let extractedLoot = false;
  let extractedCaptive = false;
  let lootExtracted = { ...state.lootExtracted };
  let lootBonusCredits = { ...state.lootBonusCredits };
  const reachedHomeEdge =
    fighter.team === 'player' ? actualDestZ >= state.arena.depth - 2.25 : actualDestZ <= 1.25;
  const moverAlliance = fighter.team === 'player' ? state.playerGuildAlliance : state.enemyGuildAlliance;
  const moverAncestry = fighter.team === 'player' ? state.playerAncestry : state.enemyAncestry;
  const isProspectorsExtract = fighter.houseId === 'squats' && moverAncestry === 'prospectors';
  let extractBonusCr = 0;
  if (
    !triggeredTrap &&
    (state.arena.missionId === 'looters' || state.arena.missionId === 'caravan_heist') &&
    fighter.carryingLoot &&
    reachedHomeEdge
  ) {
    extractedLoot = true;
    lootExtracted[fighter.team] += 1;
    const baseExtractCr = state.arena.missionId === 'caravan_heist' ? 45 : 40;
    extractBonusCr =
      (moverAlliance === 'cold_traders' ? 25 : 0) +
      (moverAlliance === 'house_ran_lo' ? 15 : 0) +
      (isProspectorsExtract ? 15 : 0);
    lootBonusCredits[fighter.team] += baseExtractCr + extractBonusCr;
  }
  // Check Rescue Mission captive extraction at player home edge!
  if (
    !triggeredTrap &&
    state.arena.missionId === 'rescue_mission' &&
    fighter.isCaptive &&
    fighter.captiveFreed &&
    reachedHomeEdge
  ) {
    extractedCaptive = true;
    lootBonusCredits.player += 35;
  }

  // Check Ambush breakout across far north edge (row 0) for player
  let escapedAmbush = false;
  let escapedFighters = { ...state.escapedFighters };
  if (!triggeredTrap && state.arena.missionId === 'ambush' && fighter.team === 'player' && actualDestZ <= 0.35) {
    escapedAmbush = true;
    escapedFighters.player += 1;
    lootBonusCredits.player += 25;
  }

  // Check Fragile Rusted Catwalk collapse when stepping onto a fragile elevated gantry tile!
  let nextCollapsed = state.collapsedTiles || [];
  let destElev = getEffectiveTileElevation(state, finalDestTile);
  let collapsedNote = '';
  let collapseWounds = fighter.currentWounds;
  let collapseCond = escapedAmbush ? ('out_of_action' as const) : fighter.condition;
  let collapseVfx: SkirmishVfxEvent | null = null;
  const tileKey = `${finalDestTile.x},${finalDestTile.z}`;
  if (
    !escapedAmbush &&
    !triggeredTrap &&
    finalDestTile.fragile &&
    destElev > 0 &&
    !nextCollapsed.includes(tileKey) &&
    d6() === 1
  ) {
    nextCollapsed = [...nextCollapsed, tileKey];
    const drop = destElev;
    destElev = 0;
    const initSave = d6() >= fighter.stats.i;
    if (!initSave) {
      collapseWounds = Math.max(0, collapseWounds - 1);
      collapseCond = collapseWounds === 0 ? (d6() >= 5 ? 'out_of_action' : 'seriously_injured') : 'pinned';
    } else {
      collapseCond = 'pinned';
    }
    collapsedNote = ` — FRAGILE CATWALK COLLAPSED! Dropped L${drop}${initSave ? ' (rolled onto feet, Pinned)' : ' (-1W fall damage)'}!`;
    collapseVfx = {
      id: `vfx_collapse_${Date.now()}`,
      type: collapseCond === 'out_of_action' ? 'ooa' : 'explosion',
      from: { x: actualDestX, y: drop, z: actualDestZ },
      to: { x: actualDestX, y: 0, z: actualDestZ },
      color: 0xf97316,
      label: 'CATWALK COLLAPSED!',
      subLabel: initSave ? 'PINNED AT L0' : '-1W FALL DMG',
    };
  }

  const fighters = state.fighters.map((f) =>
    f.id === fighterId
      ? {
          ...f,
          x: actualDestX,
          z: actualDestZ,
          elevation: destElev,
          facing,
          currentWounds: collapseWounds,
          carryingLoot: extractedLoot ? false : f.carryingLoot,
          condition: collapseCond,
          actionsRemaining: escapedAmbush || collapsedNote || triggeredTrap ? 0 : remaining,
          activated: escapedAmbush || Boolean(collapsedNote) || Boolean(triggeredTrap) || remaining <= 0,
          xpEarnedThisBattle:
            f.xpEarnedThisBattle +
            (extractedLoot || escapedAmbush ? 2 : 0) +
            (extractedLoot && isProspectorsExtract ? 1 : 0),
        }
      : f
  );

  const elevNote = chosenReach?.isLeap
    ? ' (leapt gantry gap!)'
    : hasWargear(fighter, 'grapple_launcher') && Math.abs(destElev - fighter.elevation) > 0
    ? ' (Grapple Launcher)'
    : destElev > fighter.elevation
    ? ' (climbed high ground)'
    : '';
  const missionNote = extractedCaptive
    ? ' — CAPTIVE EXTRACTED SAFELY (+35 Cr)!'
    : extractedLoot
    ? ` — EXTRACTED ${state.arena.missionId === 'caravan_heist' ? 'GUILD CARGO' : 'LOOT CASKET'} (+${(state.arena.missionId === 'caravan_heist' ? 45 : 40) + extractBonusCr} Cr${isProspectorsExtract ? ', Prospectors +1 XP' : ''})!`
    : escapedAmbush
    ? ' — BROKE OUT OF AMBUSH (+25 Cr)!'
    : '';
  const trapSpotNote =
    newlySpottedTrapNames.length > 0 && !triggeredTrap
      ? ` Spotted hidden enemy ${newlySpottedTrapNames.join(', ')}!`
      : '';

  let next: SkirmishState = {
    ...state,
    fighters,
    boobyTraps: nextTraps,
    collapsedTiles: nextCollapsed,
    lootExtracted,
    escapedFighters,
    lootBonusCredits,
    captiveExtracted: state.captiveExtracted || extractedCaptive,
    lastVfx: collapseVfx || state.lastVfx,
    actionMode: 'select',
    logs: appendLog(state, {
      round: state.round,
      team: fighter.team,
      headline: `${fighter.name} ${isCrawl ? 'crawled' : 'moved'}${elevNote}${collapsedNote ? ' · CATWALK COLLAPSED!' : extractedCaptive ? ' · CAPTIVE RESCUED!' : extractedLoot ? ' · LOOT EXTRACTED!' : escapedAmbush ? ' · ESCAPED!' : trapSpotNote ? ' · TRAP SPOTTED!' : ''}`,
      detail: `Repositioned to sector (${actualDestX}, ${actualDestZ}) at elevation L${destElev}.${missionNote}${collapsedNote}${trapSpotNote}`,
    }),
  };

  if (triggeredTrap) {
    next = detonateBoobyTrap(next, triggeredTrap.id, fighterId);
  }
  if (!escapedAmbush && !isCrawl && !collapsedNote && !triggeredTrap) {
    next = triggerOverwatchReactions(next, fighterId);
  }
  if (next.stealthMode && !next.alarmRaised && fighter.team === 'player') {
    next = checkSentrySpotting(next, fighterId);
  }

  return advanceTurnIfNeeded(next);
}

export function executeStandUp(state: SkirmishState, fighterId: string): SkirmishState {
  const fighter = state.fighters.find((f) => f.id === fighterId);
  if (!fighter || fighter.condition !== 'pinned' || fighter.actionsRemaining <= 0) return state;

  // Spring Up skill: pass Initiative check (Escher & House Ulanti get +1) to stand up for 0 AP!
  let freeStand = false;
  let rollNote = '';
  if (hasSkill(fighter, 'spring_up')) {
    const teamAlliance = fighter.team === 'player' ? state.playerGuildAlliance : state.enemyGuildAlliance;
    const mod = (fighter.houseId === 'escher' ? 1 : 0) + (teamAlliance === 'house_ulanti' ? 1 : 0);
    const roll = d6() + mod;
    if (roll >= fighter.stats.i) {
      freeStand = true;
      rollNote = `Spring Up passed (${roll} vs I${fighter.stats.i}+) — 0 AP spent!`;
    } else {
      rollNote = `Spring Up missed (${roll} vs I${fighter.stats.i}+) — spent 1 AP.`;
    }
  }

  const remaining = freeStand ? fighter.actionsRemaining : fighter.actionsRemaining - 1;
  const fighters = state.fighters.map((f) =>
    f.id === fighterId
      ? {
          ...f,
          condition: 'standing' as const,
          actionsRemaining: remaining,
          activated: remaining <= 0,
        }
      : f
  );

  return advanceTurnIfNeeded({
    ...state,
    fighters,
    actionMode: 'select',
    logs: appendLog(state, {
      round: state.round,
      team: fighter.team,
      headline: freeStand ? `${fighter.name} Sprang Up (0 AP)!` : `${fighter.name} stood up`,
      detail: rollNote || 'Shook off pinning fire and regained footing.',
    }),
  });
}

export function executeAim(state: SkirmishState, fighterId: string): SkirmishState {
  const fighter = state.fighters.find((f) => f.id === fighterId);
  if (!fighter || fighter.condition !== 'standing' || fighter.actionsRemaining <= 0) return state;

  const remaining = fighter.actionsRemaining - 1;
  const fighters = state.fighters.map((f) =>
    f.id === fighterId
      ? {
          ...f,
          aimed: true,
          actionsRemaining: remaining,
          activated: remaining <= 0,
        }
      : f
  );

  const bonusTxt = fighter.houseId === 'vansaar' ? '+2 Hit (Archeotek Precision)' : '+1 Hit';
  return advanceTurnIfNeeded({
    ...state,
    fighters,
    actionMode: 'select',
    logs: appendLog(state, {
      round: state.round,
      team: fighter.team,
      headline: `${fighter.name} takes Aim`,
      detail: `${bonusTxt} locked for the next shot this activation.`,
    }),
  });
}

export function canUseOverwatch(fighter: SkirmishFighter): boolean {
  if (fighter.condition !== 'standing' || fighter.actionsRemaining <= 0 || fighter.activated) return false;
  const hasRanged = fighter.weapons.some(
    (w) => w.category !== 'Melee' && !w.traits.includes('Smoke') && !fighter.outOfAmmoIds.includes(w.id)
  );
  if (!hasRanged) return false;
  if (hasSkill(fighter, 'overwatch') || hasSkill(fighter, 'drill_got_your_six')) return true;
  // Enforcers Precinct Discipline: Leaders & Champions can always set Overwatch
  if (fighter.houseId === 'enforcers' && (fighter.role === 'Leader' || fighter.role === 'Champion')) {
    return true;
  }
  return false;
}

export function executeOverwatch(state: SkirmishState, fighterId: string): SkirmishState {
  const fighter = state.fighters.find((f) => f.id === fighterId);
  if (!fighter || !canUseOverwatch(fighter)) return state;

  const fighters = state.fighters.map((f) =>
    f.id === fighterId
      ? { ...f, onOverwatch: true, aimed: false, actionsRemaining: 0, activated: true }
      : f
  );

  return advanceTurnIfNeeded({
    ...state,
    fighters,
    actionMode: 'select',
    logs: appendLog(state, {
      round: state.round,
      team: fighter.team,
      headline: `${fighter.name} set Overwatch`,
      detail: 'Covering firing lane — will automatically interrupt & shoot the first moving enemy in LOS.',
    }),
  });
}

// --- GROUP ACTIVATION ---

export function getGroupActivationAllies(
  state: SkirmishState,
  leader: SkirmishFighter
): SkirmishFighter[] {
  if (leader.condition !== 'standing' || leader.activated) return [];
  const baseMax = leader.role === 'Leader' ? 2 : leader.role === 'Champion' ? 1 : 0;
  const maxAllies = baseMax + (hasSkill(leader, 'commanding_presence') ? 1 : 0);
  if (maxAllies === 0) return [];
  const range = leader.houseId === 'genestealer' ? 4 : 2;
  return state.fighters.filter(
    (f) =>
      f.id !== leader.id &&
      f.team === leader.team &&
      f.condition !== 'out_of_action' &&
      !f.activated &&
      tileDistance(f.x, f.z, leader.x, leader.z) <= range + 0.25
  );
}

export function startGroupActivation(state: SkirmishState, leaderId: string): SkirmishState {
  const leader = state.fighters.find((f) => f.id === leaderId);
  if (!leader || state.groupActivationChain) return state;
  const allies = getGroupActivationAllies(state, leader);
  if (allies.length === 0) return state;

  const maxAllies = leader.role === 'Leader' ? 2 : 1;
  const chainCount = Math.min(maxAllies, allies.length);
  const maxRange = leader.houseId === 'genestealer' ? 4 : 2;

  return {
    ...state,
    groupActivationChain: {
      team: leader.team,
      remaining: chainCount,
      originX: leader.x,
      originZ: leader.z,
      maxRange,
    },
    logs: appendLog(state, {
      round: state.round,
      team: leader.team,
      headline: `${leader.name} called Group Activation (+${chainCount})!`,
      detail: `Up to ${chainCount} nearby Ready allies within ${maxRange * 2}" will chain immediately after ${leader.name}.`,
    }),
  };
}

// --- COUP DE GRACE ---

export function getCoupDeGraceTargets(
  state: SkirmishState,
  attacker: SkirmishFighter
): SkirmishFighter[] {
  if (attacker.condition !== 'standing' || attacker.actionsRemaining < 1 || attacker.webbed) return [];
  return state.fighters.filter(
    (f) =>
      f.team !== attacker.team &&
      (f.condition === 'seriously_injured' || (Boolean(f.webbed) && f.condition !== 'out_of_action')) &&
      Math.abs(f.elevation - attacker.elevation) === 0 &&
      tileDistance(f.x, f.z, attacker.x, attacker.z) <= INTERACT_RANGE
  );
}

export function executeCoupDeGrace(
  state: SkirmishState,
  attackerId: string,
  targetId: string
): SkirmishState {
  const attacker = state.fighters.find((f) => f.id === attackerId);
  const target = state.fighters.find((f) => f.id === targetId);
  if (
    !attacker ||
    !target ||
    (target.condition !== 'seriously_injured' && !target.webbed) ||
    target.condition === 'out_of_action' ||
    attacker.actionsRemaining < 1
  ) {
    return state;
  }

  const remaining = attacker.actionsRemaining - 1;
  const spyrerHeal = attacker.houseId === 'spyrers' ? 1 : 0;
  const attackerAlliance = attacker.team === 'player' ? state.playerGuildAlliance : state.enemyGuildAlliance;
  const corpseGuildXpBonus = attackerAlliance === 'corpse_guild' ? 1 : 0;
  const cdgXp = 2 + corpseGuildXpBonus;

  const baseFighters = state.fighters.map((f) => {
    if (f.id === attackerId) {
      return {
        ...f,
        facing: Math.atan2(target.x - attacker.x, target.z - attacker.z),
        currentWounds: Math.min(f.stats.w, f.currentWounds + spyrerHeal),
        actionsRemaining: remaining,
        activated: remaining <= 0,
        killsThisBattle: f.killsThisBattle + 1,
        xpEarnedThisBattle: f.xpEarnedThisBattle + cdgXp,
        battleStats: addBattleStats(f, { kills: 1, meleeKills: 1 }),
      };
    }
    if (f.id === targetId) {
      return {
        ...f,
        currentWounds: 0,
        condition: 'out_of_action' as const,
        onFire: false,
        webbed: false,
      };
    }
    return f;
  });

  const baseLogs = appendLog(state, {
    round: state.round,
    team: attacker.team,
    headline: `${attacker.name} delivered Coup de Grâce to ${target.name}!`,
    detail: `${target.name} ${target.webbed ? '(Webbed) ' : ''}taken Out of Action (+${cdgXp} XP${corpseGuildXpBonus ? ' · Corpse Guild' : ''}).${spyrerHeal ? ' Hunting Rig regenerated +1W!' : ''}`,
  });
  const nerveRes = applyNerveTests(state, baseFighters, [target], baseLogs);

  const vfx: SkirmishVfxEvent = {
    id: `vfx_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    type: 'ooa',
    attackerId: attacker.id,
    targetId: target.id,
    from: { x: attacker.x, y: attacker.elevation, z: attacker.z },
    to: { x: target.x, y: target.elevation, z: target.z },
    color: 0xf43f5e,
    label: 'COUP DE GRÂCE!',
    subLabel: spyrerHeal ? 'RIG REGEN +1W' : nerveRes.anyFailed ? 'OOA · NERVE FAILED!' : 'OUT OF ACTION',
    isCrit: true,
    isExecution: true,
    isNerveFail: nerveRes.anyFailed || undefined,
    isFirstBlood: (state.killFeed?.length || 0) === 0,
    weaponName: 'Coup de Grâce',
    killerName: attacker.name,
    victimName: target.name,
  };

  return advanceTurnIfNeeded({
    ...state,
    fighters: nerveRes.fighters,
    actionMode: 'select',
    lastVfx: vfx,
    killFeed: appendKillEvents(state, [
      {
        round: state.round,
        killerId: attacker.id,
        killerName: attacker.name,
        killerTeam: attacker.team,
        killerHouseId: attacker.houseId,
        victimId: target.id,
        victimName: target.name,
        victimTeam: target.team,
        victimHouseId: target.houseId,
        weaponName: 'Coup de Grâce',
        method: 'coup_de_grace',
      },
    ]),
    logs: nerveRes.logs,
  });
}

// --- NERVE TESTS, STEALTH SENTRY ALARM, WEB STRUGGLE & INSANITY ---

function applyNerveTests(
  state: SkirmishState,
  fighters: SkirmishFighter[],
  fallenFighters: SkirmishFighter[],
  logs: CombatLogEntry[]
): { fighters: SkirmishFighter[]; logs: CombatLogEntry[]; anyFailed: boolean } {
  if (fallenFighters.length === 0) return { fighters, logs, anyFailed: false };
  const brokenIds = new Set<string>();
  const failedNames: string[] = [];
  let workingLogs = logs;

  for (const fallen of fallenFighters) {
    for (const ally of fighters) {
      if (
        ally.id === fallen.id ||
        ally.team !== fallen.team ||
        ally.condition !== 'standing' ||
        ally.broken ||
        brokenIds.has(ally.id) ||
        ally.isSentry
      ) {
        continue;
      }
      if (tileDistance(ally.x, ally.z, fallen.x, fallen.z) > 1.55) continue;

      const moraleImmune =
        ally.legendaryName === 'too_pretty' ||
        Boolean(ally.blessedDevotion) ||
        hasWargear(ally, 'frenzon_collar') ||
        hasBionic(ally, 'lobo_chip') ||
        hasGeneSmithUpgrade(ally, 'iron_willed') ||
        ally.bruteVariantId === 'chaos_spawn_brute' ||
        ally.bruteVariantId === 'outcast_mutated_ogryn' ||
        ally.chemElixir === 'icrotic_slime';
      if (moraleImmune) continue;

      const leaderNearby = fighters.some(
        (l) =>
          l.team === ally.team &&
          l.role === 'Leader' &&
          l.condition === 'standing' &&
          !l.broken &&
          tileDistance(l.x, l.z, ally.x, ally.z) <= 2.5
      );
      const inspNearby = fighters.some(
        (l) =>
          l.team === ally.team &&
          l.condition === 'standing' &&
          !l.broken &&
          hasSkill(l, 'inspirational') &&
          tileDistance(l.x, l.z, ally.x, ally.z) <= 3.15
      );
      const allyAlliance = ally.team === 'player' ? state.playerGuildAlliance : state.enemyGuildAlliance;
      const oppAlliance = ally.team === 'player' ? state.enemyGuildAlliance : state.playerGuildAlliance;
      const corpseGuildNear =
        oppAlliance === 'corpse_guild' &&
        fighters.some(
          (e) =>
            e.team !== ally.team &&
            e.condition === 'standing' &&
            tileDistance(e.x, e.z, ally.x, ally.z) <= 3.15
        );
      const coolBonus =
        (ally.houseId === 'orlock' || ally.venatorLegacy === 'orlock' ? 2 : 0) +
        (allyAlliance === 'house_koiron' ? 2 : 0) +
        (leaderNearby ? 1 : 0) +
        (inspNearby ? 2 : 0) -
        (corpseGuildNear ? 1 : 0);
      const roll = twoD6() + coolBonus;
      if (roll < ally.stats.cl) {
        brokenIds.add(ally.id);
        failedNames.push(`${ally.name} (Cl ${roll}/${ally.stats.cl}+)`);
      }
    }
  }

  if (brokenIds.size === 0) {
    return { fighters, logs, anyFailed: false };
  }

  const nextFighters = fighters.map((f) =>
    brokenIds.has(f.id) ? { ...f, broken: true, onOverwatch: false } : f
  );
  workingLogs = [
    {
      id: `log_nerve_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      round: state.round,
      team: 'system' as const,
      headline: `Nerve Test Failed — ${brokenIds.size} Fighter${brokenIds.size > 1 ? 's' : ''} Broken!`,
      detail: `Witnessing an ally fall within 3" broke morale: ${failedNames.join(', ')}.`,
    },
    ...workingLogs,
  ].slice(0, 60);

  return { fighters: nextFighters, logs: workingLogs, anyFailed: true };
}

function raiseStealthAlarm(
  state: SkirmishState,
  reason: string,
  origin?: { x: number; y: number; z: number }
): SkirmishState {
  if (!state.stealthMode || state.alarmRaised) return state;
  const wokenFighters = state.fighters.map((f) =>
    f.isSentry ? { ...f, isSentry: false } : f
  );
  const alarmVfx: SkirmishVfxEvent = state.lastVfx
    ? {
        ...state.lastVfx,
        isAlarm: true,
        subLabel: [state.lastVfx.subLabel, 'ALARM RAISED!'].filter(Boolean).join(' · '),
      }
    : {
        id: `vfx_alarm_${Date.now()}`,
        type: 'explosion',
        from: origin || { x: state.arena.width / 2, y: 0, z: state.arena.depth / 2 },
        to: origin || { x: state.arena.width / 2, y: 0, z: state.arena.depth / 2 },
        color: 0xef4444,
        label: 'ALARM RAISED!',
        subLabel: reason.toUpperCase(),
        isAlarm: true,
      };
  return {
    ...state,
    alarmRaised: true,
    alarmRound: state.round,
    alarmReason: reason,
    fighters: wokenFighters,
    lastVfx: alarmVfx,
    logs: appendLog(state, {
      round: state.round,
      team: 'system',
      headline: `ALARM RAISED! (${reason})`,
      detail: 'Klaxons scream across the sector — all enemy Sentries are alerted and entering full combat!',
    }),
  };
}

function checkSentrySpotting(state: SkirmishState, focusFighterId?: string): SkirmishState {
  if (!state.stealthMode || state.alarmRaised) return state;
  const sentries = state.fighters.filter(
    (f) => f.team === 'enemy' && f.isSentry && f.condition === 'standing' && !f.blind && !f.webbed
  );
  if (sentries.length === 0) return state;

  const targets = state.fighters.filter(
    (f) =>
      f.team === 'player' &&
      f.condition !== 'out_of_action' &&
      !f.isCaptive &&
      (!focusFighterId || f.id === focusFighterId)
  );

  for (const sentry of sentries) {
    for (const intruder of targets) {
      const dist = tileDistance(sentry.x, sentry.z, intruder.x, intruder.z);
      const maxSpotRange =
        state.pitchBlack || hasWargear(intruder, 'cameleoline_cloak') ? 2.6 : 4.2;
      if (dist > maxSpotRange) continue;
      const seesThroughSmoke =
        sentry.houseId === 'nomads' ||
        hasWargear(sentry, 'photo_goggles') ||
        hasAttachment(sentry, 'infra_sight');
      if (
        isRayBlocked(
          state,
          sentry.x,
          sentry.z,
          sentry.elevation,
          intruder.x,
          intruder.z,
          intruder.elevation,
          seesThroughSmoke
        ).blocked
      ) {
        continue;
      }

      // Within 1.55 tiles (3") = automatic proximity hearing/spotting; otherwise must be within 90° vision cone!
      const inCloseProximity = dist <= 1.55;
      const angleToIntruder = Math.atan2(intruder.x - sentry.x, intruder.z - sentry.z);
      let diff = angleToIntruder - sentry.facing;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const inVisionCone = Math.abs(diff) <= Math.PI * 0.30; // ~108° generous tabletop front cone

      if (inCloseProximity || inVisionCone) {
        return raiseStealthAlarm(
          state,
          `${sentry.name} spotted ${intruder.name}!`,
          { x: sentry.x, y: sentry.elevation, z: sentry.z }
        );
      }
    }
  }
  return state;
}

export function executeWebStruggle(state: SkirmishState, fighterId: string): SkirmishState {
  const fighter = state.fighters.find((f) => f.id === fighterId);
  if (!fighter || !fighter.webbed || fighter.actionsRemaining <= 0 || fighter.activated) return state;

  const solventBonus = hasWargear(fighter, 'web_solvent') ? 2 : 0;
  const strBonus = fighter.stats.s >= 4 ? 1 : 0;
  const roll = d6() + solventBonus + strBonus;
  const freed = roll >= 5;

  const fighters = state.fighters.map((f) =>
    f.id === fighterId
      ? {
          ...f,
          webbed: !freed,
          condition: freed ? ('pinned' as const) : f.condition,
          actionsRemaining: 0,
          activated: true,
        }
      : f
  );

  return advanceTurnIfNeeded({
    ...state,
    fighters,
    actionMode: 'select',
    lastVfx: {
      id: `vfx_web_esc_${Date.now()}`,
      type: 'shot',
      attackerId: fighter.id,
      targetId: fighter.id,
      from: { x: fighter.x, y: fighter.elevation, z: fighter.z },
      to: { x: fighter.x, y: fighter.elevation, z: fighter.z },
      color: freed ? 0x38bdf8 : 0x94a3b8,
      label: freed ? 'WEB BROKEN!' : 'STILL WEBBED',
      subLabel: `ROLL ${roll}/5+${solventBonus ? ' (SOLVENT +2)' : ''}`,
      isWeb: !freed,
    },
    logs: appendLog(state, {
      round: state.round,
      team: fighter.team,
      headline: freed
        ? `${fighter.name} tore free from Webbing!`
        : `${fighter.name} struggled against Webbing`,
      detail: freed
        ? `Rolled ${roll} (need 5+)${solventBonus ? ' using Web Solvent' : ''} — freed from silk cocoon (now Pinned).`
        : `Rolled ${roll} (need 5+) — still ensnared in monofilament silk.`,
    }),
  });
}

export function executeInsanityCheck(state: SkirmishState, fighterId: string): SkirmishState {
  const fighter = state.fighters.find((f) => f.id === fighterId);
  if (!fighter || !fighter.insane || fighter.activated || fighter.condition === 'out_of_action') return state;

  const roll = d6();
  // 1-2: Moment of Clarity — overcomes Insanity and takes turn normally!
  if (roll <= 2) {
    const fighters = state.fighters.map((f) =>
      f.id === fighterId ? { ...f, insane: false } : f
    );
    return {
      ...state,
      fighters,
      lastVfx: {
        id: `vfx_insane_lucid_${Date.now()}`,
        type: 'shot',
        attackerId: fighter.id,
        targetId: fighter.id,
        from: { x: fighter.x, y: fighter.elevation, z: fighter.z },
        to: { x: fighter.x, y: fighter.elevation, z: fighter.z },
        color: 0xa855f7,
        label: 'LUCID MOMENT',
        subLabel: `INSANITY D6=${roll} · ACTS NORMALLY`,
      },
      logs: appendLog(state, {
        round: state.round,
        team: fighter.team,
        headline: `${fighter.name} snapped out of Insanity! (D6: ${roll})`,
        detail: 'Moment of lucidity — fighter clears Insanity and may act normally this activation.',
      }),
    };
  }

  // 3-4: Violent Frenzy — shoots or swings blindly at the nearest visible fighter (friend or foe!)
  if (roll <= 4) {
    const everyone = state.fighters
      .filter((other) => other.id !== fighter.id && other.condition !== 'out_of_action')
      .sort(
        (a, b) =>
          tileDistance(fighter.x, fighter.z, a.x, a.z) - tileDistance(fighter.x, fighter.z, b.x, b.z)
      );
    const victim = everyone.find(
      (other) =>
        !isRayBlocked(
          state,
          fighter.x,
          fighter.z,
          fighter.elevation,
          other.x,
          other.z,
          other.elevation,
          false
        ).blocked
    );
    if (victim) {
      const dist = tileDistance(fighter.x, fighter.z, victim.x, victim.z);
      const effT = Math.max(1, victim.stats.t - victim.fleshWounds);
      const hit = d6() >= 4;
      let vWounds = victim.currentWounds;
      let vCond = victim.condition;
      if (hit) {
        if (vCond === 'standing') vCond = 'pinned';
        if (d6() >= woundTargetRoll(Math.max(3, fighter.stats.s), effT) && (victim.stats.sv > 6 || d6() < victim.stats.sv)) {
          vWounds = Math.max(0, vWounds - 1);
          if (vWounds === 0) vCond = d6() >= 5 ? 'out_of_action' : 'seriously_injured';
        }
      }
      const fighters = state.fighters.map((f) => {
        if (f.id === fighterId) {
          return {
            ...f,
            facing: Math.atan2(victim.x - fighter.x, victim.z - fighter.z),
            actionsRemaining: 0,
            activated: true,
          };
        }
        if (f.id === victim.id) {
          return { ...f, currentWounds: vWounds, condition: vCond };
        }
        return f;
      });
      return advanceTurnIfNeeded({
        ...state,
        fighters,
        actionMode: 'select',
        lastVfx: {
          id: `vfx_insane_frenzy_${Date.now()}`,
          type: dist <= 1.6 ? 'melee' : 'shot',
          attackerId: fighter.id,
          targetId: victim.id,
          from: { x: fighter.x, y: fighter.elevation, z: fighter.z },
          to: { x: victim.x, y: victim.elevation, z: victim.z },
          color: 0xd946ef,
          label: hit ? 'MAD FRENZY HIT!' : 'MAD FRENZY!',
          subLabel: `INSANITY D6=${roll} · STRUCK ${victim.name.toUpperCase()}`,
          isInsane: true,
        },
        logs: appendLog(state, {
          round: state.round,
          team: fighter.team,
          headline: `${fighter.name} lashed out in Insane Frenzy! (D6: ${roll})`,
          detail: `Attacked nearest fighter ${victim.name} (${victim.team === fighter.team ? 'FRIENDLY FIRE!' : 'enemy'}) — ${hit ? 'hit landed!' : 'wild attack missed.'}`,
        }),
      });
    }
  }

  // 5-6 (or no target in frenzy): Babbling Retreat — stumbles up to 2 tiles away randomly
  const tiles = getReachableTiles(state, fighter).filter((t) => {
    const destTile = getTile(state.arena, t.x, t.z);
    const destElev = destTile ? getEffectiveTileElevation(state, destTile) : fighter.elevation;
    return tileDistance(fighter.x, fighter.z, t.x, t.z) <= 2.3 && destElev === fighter.elevation;
  });
  const chosen = tiles.length > 0 ? tiles[Math.floor(Math.random() * tiles.length)] : null;
  const fighters = state.fighters.map((f) =>
    f.id === fighterId
      ? {
          ...f,
          x: chosen ? chosen.x : f.x,
          z: chosen ? chosen.z : f.z,
          facing: chosen ? Math.atan2(chosen.x - f.x, chosen.z - f.z) : f.facing,
          actionsRemaining: 0,
          activated: true,
        }
      : f
  );
  return advanceTurnIfNeeded({
    ...state,
    fighters,
    actionMode: 'select',
    lastVfx: {
      id: `vfx_insane_retreat_${Date.now()}`,
      type: 'miss',
      attackerId: fighter.id,
      targetId: fighter.id,
      from: { x: fighter.x, y: fighter.elevation, z: fighter.z },
      to: { x: chosen ? chosen.x : fighter.x, y: fighter.elevation, z: chosen ? chosen.z : fighter.z },
      color: 0xc026d3,
      label: 'INSANE!',
      subLabel: `D6=${roll} · BABBLING RETREAT`,
      isInsane: true,
    },
    logs: appendLog(state, {
      round: state.round,
      team: fighter.team,
      headline: `${fighter.name} stumbled away babbling! (Insanity D6: ${roll})`,
      detail: 'Overwhelmed by hallucinations — wandered randomly and lost the rest of the activation.',
    }),
  });
}

// --- INTERACTIVE DOORS, LOOT CASKETS, SABOTAGE CORE & SMOKE GRENADES ---

export function getAdjacentDoors(
  state: SkirmishState,
  fighter: SkirmishFighter
): { x: number; z: number; isClosed: boolean; isLocked: boolean; isBreached: boolean; hp: number }[] {
  if (fighter.condition !== 'standing' || fighter.actionsRemaining < 1) return [];
  const doors: { x: number; z: number; isClosed: boolean; isLocked: boolean; isBreached: boolean; hp: number }[] = [];
  for (const t of state.arena.tiles) {
    if (
      t.propType === 'doorway' &&
      t.elevation === fighter.elevation &&
      tileDistance(t.x, t.z, fighter.x, fighter.z) <= INTERACT_RANGE
    ) {
      const key = `${t.x},${t.z}`;
      const isBreached = Boolean(state.doorBreached?.[key]);
      if (isBreached) continue;
      doors.push({
        x: t.x,
        z: t.z,
        isClosed: isDoorClosed(state, t.x, t.z),
        isLocked: Boolean(state.doorLocked?.[key]),
        isBreached,
        hp: state.doorHp?.[key] ?? 4,
      });
    }
  }
  return doors;
}

export function executeToggleDoor(
  state: SkirmishState,
  fighterId: string,
  doorX: number,
  doorZ: number
): SkirmishState {
  const fighter = state.fighters.find((f) => f.id === fighterId);
  if (!fighter || fighter.actionsRemaining < 1 || fighter.activated) return state;
  const ix = Math.round(doorX);
  const iz = Math.round(doorZ);
  const key = `${ix},${iz}`;
  if (state.doorBreached?.[key]) return state;
  const wasClosed = Boolean(state.doorStates[key]);
  // Mag-locked doors cannot be opened normally — must Hack or Breach!
  if (wasClosed && state.doorLocked?.[key]) return state;
  // Cannot seal a door if someone is standing inside the doorway
  if (!wasClosed && isTileOccupied(state.fighters, ix, iz)) return state;

  const remaining = fighter.actionsRemaining - 1;
  const fighters = state.fighters.map((f) =>
    f.id === fighterId
      ? {
          ...f,
          facing: Math.atan2(ix - fighter.x, iz - fighter.z),
          actionsRemaining: remaining,
          activated: remaining <= 0,
        }
      : f
  );

  return advanceTurnIfNeeded({
    ...state,
    doorStates: { ...state.doorStates, [key]: !wasClosed },
    fighters,
    actionMode: 'select',
    logs: appendLog(state, {
      round: state.round,
      team: fighter.team,
      headline: `${fighter.name} ${wasClosed ? 'opened' : 'sealed'} Blast Door`,
      detail: wasClosed
        ? 'Hydraulic bulkhead unsealed — corridor & sightline open.'
        : 'Bulkhead sealed — blocks movement and Line of Sight.',
    }),
  });
}

export function executeLockDoor(
  state: SkirmishState,
  fighterId: string,
  doorX: number,
  doorZ: number
): SkirmishState {
  const fighter = state.fighters.find((f) => f.id === fighterId);
  if (!fighter || fighter.actionsRemaining < 1 || fighter.activated) return state;
  const ix = Math.round(doorX);
  const iz = Math.round(doorZ);
  const key = `${ix},${iz}`;
  if (state.doorBreached?.[key]) return state;
  if (!state.doorStates[key] && isTileOccupied(state.fighters, ix, iz)) return state;

  const remaining = fighter.actionsRemaining - 1;
  const fighters = state.fighters.map((f) =>
    f.id === fighterId
      ? {
          ...f,
          facing: Math.atan2(ix - fighter.x, iz - fighter.z),
          actionsRemaining: remaining,
          activated: remaining <= 0,
        }
      : f
  );

  return advanceTurnIfNeeded({
    ...state,
    doorStates: { ...state.doorStates, [key]: true },
    doorLocked: { ...(state.doorLocked || {}), [key]: true },
    fighters,
    actionMode: 'select',
    logs: appendLog(state, {
      round: state.round,
      team: fighter.team,
      headline: `${fighter.name} Mag-Locked Blast Door`,
      detail: 'Terminal deadbolts engaged — enemies must Hack (Intelligence) or Breach (T5 W4 4+ Sv) to pass.',
    }),
  });
}

export function executeHackDoor(
  state: SkirmishState,
  fighterId: string,
  doorX: number,
  doorZ: number
): SkirmishState {
  const fighter = state.fighters.find((f) => f.id === fighterId);
  if (!fighter || fighter.actionsRemaining < 1 || fighter.activated) return state;
  const ix = Math.round(doorX);
  const iz = Math.round(doorZ);
  const key = `${ix},${iz}`;
  if (state.doorBreached?.[key] || !state.doorLocked?.[key]) return state;

  const bonus =
    (fighter.houseId === 'vansaar' ? 1 : 0) +
    (hasSkill(fighter, 'tech_weaponsmith') || hasSkill(fighter, 'munitioneer') ? 1 : 0) +
    (fighter.exoticBeast === 'cyber_arachnid' ? 1 : 0);
  const roll = d6();
  const success = roll + bonus >= fighter.stats.i;
  const remaining = fighter.actionsRemaining - 1;

  const fighters = state.fighters.map((f) =>
    f.id === fighterId
      ? {
          ...f,
          facing: Math.atan2(ix - fighter.x, iz - fighter.z),
          actionsRemaining: remaining,
          activated: remaining <= 0,
          xpEarnedThisBattle: f.xpEarnedThisBattle + (success ? 1 : 0),
        }
      : f
  );

  return advanceTurnIfNeeded({
    ...state,
    doorStates: success ? { ...state.doorStates, [key]: false } : state.doorStates,
    doorLocked: success ? { ...(state.doorLocked || {}), [key]: false } : state.doorLocked,
    fighters,
    actionMode: 'select',
    logs: appendLog(state, {
      round: state.round,
      team: fighter.team,
      headline: success
        ? `${fighter.name} hacked open the Mag-Locked Door!`
        : `${fighter.name} failed to hack the Bulkhead Terminal`,
      detail: success
        ? `Intelligence test passed (${roll}${bonus > 0 ? `+${bonus}` : ''} vs I${fighter.stats.i}+) — bulkhead unlocked and unsealed (+1 XP)!`
        : `Intelligence test failed (${roll}${bonus > 0 ? `+${bonus}` : ''} vs I${fighter.stats.i}+) — terminal sparked, deadbolts held.`,
    }),
  });
}

export function getBreachableDoors(
  state: SkirmishState,
  fighter: SkirmishFighter,
  rawWeapon?: Weapon
): { x: number; z: number; hp: number; isLocked: boolean; dist: number; mode: 'shoot' | 'melee' }[] {
  if (fighter.condition !== 'standing' || fighter.actionsRemaining < 1 || fighter.activated) return [];
  const baseWeapon =
    rawWeapon || fighter.weapons.find((w) => w.id === fighter.selectedWeaponId) || fighter.weapons[0];
  const effWeapon = baseWeapon ? getEffectiveWeapon(fighter, baseWeapon) : null;
  const canShootWeapon =
    Boolean(baseWeapon && effWeapon) &&
    effWeapon!.category !== 'Melee' &&
    !effWeapon!.traits.includes('Smoke') &&
    !isWeaponProfileSpent(fighter, baseWeapon!) &&
    !isWeaponProfileOutOfAmmo(fighter, baseWeapon!) &&
    fighter.actionsRemaining >= getShootApCost(fighter, effWeapon!) &&
    !isEngaged(state, fighter);

  const results: { x: number; z: number; hp: number; isLocked: boolean; dist: number; mode: 'shoot' | 'melee' }[] = [];
  for (const t of state.arena.tiles) {
    if (t.propType !== 'doorway') continue;
    const key = `${t.x},${t.z}`;
    if (!isDoorClosed(state, t.x, t.z) || state.doorBreached?.[key]) continue;
    const dist = tileDistance(fighter.x, fighter.z, t.x, t.z);
    const hp = state.doorHp?.[key] ?? 4;
    const isLocked = Boolean(state.doorLocked?.[key]);
    if (dist <= INTERACT_RANGE && t.elevation === fighter.elevation) {
      results.push({ x: t.x, z: t.z, hp, isLocked, dist, mode: canShootWeapon ? 'shoot' : 'melee' });
    } else if (canShootWeapon && effWeapon && dist <= effWeapon.longRange + 0.35) {
      // Check LOS up to 0.55 tiles before the door itself
      const dx = t.x - fighter.x;
      const dz = t.z - fighter.z;
      const len = Math.max(0.01, Math.hypot(dx, dz));
      const probeX = t.x - (dx / len) * 0.55;
      const probeZ = t.z - (dz / len) * 0.55;
      const ray = isRayBlocked(state, fighter.x, fighter.z, fighter.elevation, probeX, probeZ, t.elevation, true);
      if (!ray.blocked) {
        results.push({ x: t.x, z: t.z, hp, isLocked, dist, mode: 'shoot' });
      }
    }
  }
  return results.sort((a, b) => a.dist - b.dist);
}

export function executeBreachDoor(
  state: SkirmishState,
  attackerId: string,
  doorX: number,
  doorZ: number,
  viaMelee = false
): SkirmishState {
  const attacker = state.fighters.find((f) => f.id === attackerId);
  if (!attacker || attacker.condition !== 'standing' || attacker.actionsRemaining < 1 || attacker.activated) {
    return state;
  }
  const ix = Math.round(doorX);
  const iz = Math.round(doorZ);
  const key = `${ix},${iz}`;
  const doorTile = getTile(state.arena, ix, iz);
  if (!doorTile || doorTile.propType !== 'doorway' || !isDoorClosed(state, ix, iz) || state.doorBreached?.[key]) {
    return state;
  }

  const rawWeapon =
    attacker.weapons.find((w) => w.id === attacker.selectedWeaponId) || attacker.weapons[0];
  const activeMode = rawWeapon ? getWeaponMode(attacker, rawWeapon.id) : 'primary';
  const effWeapon = viaMelee
    ? getBestMeleeWeapon(attacker)
    : rawWeapon
    ? getEffectiveWeapon(attacker, rawWeapon)
    : getBestMeleeWeapon(attacker);
  const apCost = viaMelee ? 1 : getShootApCost(attacker, effWeapon);
  if (attacker.actionsRemaining < apCost) return state;

  const dist = tileDistance(attacker.x, attacker.z, ix, iz);
  const isAdjacent = dist <= INTERACT_RANGE;
  const isTemplate = !viaMelee && effWeapon.traits.includes('Template');
  const isSingleShot = !viaMelee && effWeapon.traits.includes('Single Shot');
  const singleShotKey = activeMode === 'alt' ? `${rawWeapon.id}::alt` : rawWeapon.id;

  // Bulkheads are stationary targets: auto-hit adjacent/Template, otherwise 3+ to hit
  const hitRoll = isAdjacent || isTemplate ? 6 : d6();
  const scoredHit = isAdjacent || isTemplate || hitRoll >= 3;
  const curHp = state.doorHp?.[key] ?? 4;
  let newHp = curHp;
  let dmgDealt = 0;
  let breached = false;

  if (scoredHit) {
    const str = viaMelee ? Math.max(attacker.stats.s, effWeapon.strength) : effWeapon.strength;
    const woundNeed = woundTargetRoll(str, 5); // Bulkhead Toughness 5
    if (d6() >= woundNeed) {
      const svNeed = Math.max(2, 4 - effWeapon.ap); // Bulkhead 4+ Armor Save
      if (svNeed > 6 || d6() < svNeed) {
        const meltaBonus = effWeapon.traits.includes('Melta') && dist <= effWeapon.shortRange + 0.5 ? 2 : 0;
        dmgDealt = Math.max(1, effWeapon.damage) + meltaBonus;
        newHp = Math.max(0, curHp - dmgDealt);
        if (newHp <= 0) breached = true;
      }
    }
  }

  const remaining = Math.max(0, attacker.actionsRemaining - apCost);
  const facing = Math.atan2(ix - attacker.x, iz - attacker.z);
  const fighters = state.fighters.map((f) =>
    f.id === attackerId
      ? {
          ...f,
          facing,
          aimed: false,
          actionsRemaining: remaining,
          activated: remaining <= 0,
          spentSingleShotIds: isSingleShot
            ? Array.from(new Set([...(f.spentSingleShotIds || []), singleShotKey]))
            : f.spentSingleShotIds,
          xpEarnedThisBattle: f.xpEarnedThisBattle + (breached ? 1 : 0),
        }
      : f
  );

  let nextState: SkirmishState = {
    ...state,
    doorHp: { ...(state.doorHp || {}), [key]: newHp },
    doorStates: breached ? { ...state.doorStates, [key]: false } : state.doorStates,
    doorLocked: breached ? { ...(state.doorLocked || {}), [key]: false } : state.doorLocked,
    doorBreached: breached ? { ...(state.doorBreached || {}), [key]: true } : state.doorBreached,
    fighters,
    actionMode: 'select',
    lastVfx: {
      id: `vfx_breach_${Date.now()}`,
      type: breached ? 'explosion' : scoredHit ? 'shot' : 'miss',
      weaponVisual: effWeapon.visualType,
      attackerId: attacker.id,
      from: { x: attacker.x, y: attacker.elevation, z: attacker.z },
      to: { x: ix, y: doorTile.elevation, z: iz },
      color: breached ? 0xf97316 : 0xfbbf24,
      label: breached ? 'DOOR BREACHED!' : dmgDealt > 0 ? `DOOR -${dmgDealt}W` : scoredHit ? 'GLANCED' : 'MISS',
      subLabel: breached ? 'BULKHEAD DESTROYED' : `${newHp}/4 W REMAINING`,
      isBlast: breached,
      isDoorBreach: breached || undefined,
      isMiss: !scoredHit,
    },
    logs: appendLog(state, {
      round: state.round,
      team: attacker.team,
      headline: breached
        ? `${attacker.name} BREACHED the Blast Door with ${effWeapon.name}!`
        : `${attacker.name} attacked Blast Door (${effWeapon.name})`,
      detail: breached
        ? `Bulkhead blown off its hinges (0/4 W) — corridor permanently open (+1 XP)!`
        : dmgDealt > 0
        ? `Dealt ${dmgDealt} structural damage to bulkhead (${newHp}/4 W remaining).`
        : scoredHit
        ? `Hit deflected off armored bulkhead (T5 / 4+ Save, ${newHp}/4 W left).`
        : `Shot missed the bulkhead lock assembly.`,
    }),
  };

  if (nextState.stealthMode && !nextState.alarmRaised && !effWeapon.traits.includes('Silent')) {
    nextState = raiseStealthAlarm(nextState, `Loud breach attempt on Blast Door by ${attacker.name}!`, {
      x: ix,
      y: doorTile.elevation,
      z: iz,
    });
  }

  return advanceTurnIfNeeded(nextState);
}

// --- PRE-BATTLE BOOBY TRAPS (FRAG / GAS / MELTA) ---

export function placeBoobyTrap(
  state: SkirmishState,
  team: 'player' | 'enemy',
  x: number,
  z: number,
  type: BoobyTrapType
): SkirmishState {
  if (state.phase !== 'deploy') return state;
  const rem = state.trapsRemainingToPlace?.[team] ?? 0;
  if (rem <= 0) return state;
  const ix = Math.round(x);
  const iz = Math.round(z);
  const tile = getTile(state.arena, ix, iz);
  if (!tile || tile.type === 'blocked' || tile.type === 'sump' || tile.propType === 'doorway') return state;
  if (team === 'player' && tile.z <= 1) return state;
  if (team === 'enemy' && tile.z >= state.arena.depth - 2) return state;
  if (isTileOccupied(state.fighters, ix, iz)) return state;
  if ((state.boobyTraps || []).some((t) => t.x === ix && t.z === iz && !t.triggered)) return state;

  const trap: BoobyTrap = {
    id: `trap_${team}_${ix}_${iz}_${Date.now()}`,
    ownerTeam: team,
    type,
    x: ix,
    z: iz,
    elevation: getEffectiveTileElevation(state, tile),
    revealed: false,
    triggered: false,
  };

  return {
    ...state,
    boobyTraps: [...(state.boobyTraps || []), trap],
    trapsRemainingToPlace: {
      player: state.trapsRemainingToPlace?.player ?? 0,
      enemy: state.trapsRemainingToPlace?.enemy ?? 0,
      [team]: rem - 1,
    },
    logs: appendLog(state, {
      round: 0,
      team,
      headline: `Placed concealed ${type.toUpperCase()} Booby Trap at (${ix}, ${iz})`,
      detail: 'Hidden from enemies until spotted within 4" or triggered within 2".',
    }),
  };
}

export function removeBoobyTrap(
  state: SkirmishState,
  team: 'player' | 'enemy',
  trapId: string
): SkirmishState {
  if (state.phase !== 'deploy') return state;
  const existing = (state.boobyTraps || []).find((t) => t.id === trapId && t.ownerTeam === team);
  if (!existing) return state;
  return {
    ...state,
    boobyTraps: (state.boobyTraps || []).filter((t) => t.id !== trapId),
    trapsRemainingToPlace: {
      player: state.trapsRemainingToPlace?.player ?? 0,
      enemy: state.trapsRemainingToPlace?.enemy ?? 0,
      [team]: (state.trapsRemainingToPlace?.[team] ?? 0) + 1,
    },
  };
}

export function getAdjacentDisarmableTraps(
  state: SkirmishState,
  fighter: SkirmishFighter
): BoobyTrap[] {
  if (fighter.condition !== 'standing' || fighter.actionsRemaining < 1 || fighter.activated) return [];
  return (state.boobyTraps || []).filter(
    (t) =>
      !t.triggered &&
      t.revealed &&
      t.ownerTeam !== fighter.team &&
      t.elevation === fighter.elevation &&
      tileDistance(t.x, t.z, fighter.x, fighter.z) <= INTERACT_RANGE
  );
}

function detonateBoobyTrap(
  state: SkirmishState,
  trapId: string,
  triggerFighterId: string
): SkirmishState {
  const trap = (state.boobyTraps || []).find((t) => t.id === trapId);
  if (!trap || trap.triggered) return state;

  const radius = trap.type === 'frag' ? 1.65 : trap.type === 'gas' ? 1.55 : 1.15;
  const victims = state.fighters.filter(
    (f) =>
      f.condition !== 'out_of_action' &&
      Math.abs(f.elevation - trap.elevation) <= 1 &&
      (f.id === triggerFighterId || tileDistance(f.x, f.z, trap.x, trap.z) <= radius)
  );

  const newlyFallen: SkirmishFighter[] = [];
  const hitSummaries: string[] = [];
  const trapKillEvents: Omit<BattleKillEvent, 'id'>[] = [];

  const fighters = state.fighters.map((f) => {
    if (!victims.some((v) => v.id === f.id)) return f;
    let newWounds = f.currentWounds;
    let newCond = f.condition === 'standing' ? ('pinned' as const) : f.condition;
    let dmg = 0;

    if (trap.type === 'frag') {
      const effT = Math.max(1, f.stats.t - f.fleshWounds);
      if (d6() >= woundTargetRoll(3, effT) && (f.stats.sv > 6 || d6() < f.stats.sv)) {
        dmg = 1;
      }
    } else if (trap.type === 'gas') {
      const resp =
        (hasWargear(f, 'respirator') ? 2 : 0) +
        (hasWargear(f, 'filter_plugs') ? 1 : 0) +
        (hasBionic(f, 'bionic_heart') ? 1 : 0);
      const effT = Math.max(1, f.stats.t - f.fleshWounds + resp);
      if (d6() >= Math.max(2, Math.max(3, effT))) {
        dmg = 1;
      }
    } else {
      // Melta Trap: S8 AP-4 D3 Melta!
      const effT = Math.max(1, f.stats.t - f.fleshWounds);
      if (d6() >= woundTargetRoll(8, effT)) {
        const svNeed = Math.max(2, f.stats.sv + 4);
        if (svNeed > 6 || d6() < svNeed) {
          dmg = 3;
        }
      }
    }

    if (dmg > 0) {
      newWounds = Math.max(0, newWounds - dmg);
      if (newWounds === 0) {
        if (trap.type === 'melta' || d6() >= 5 || f.condition === 'seriously_injured') {
          newCond = 'out_of_action';
          trapKillEvents.push({
            round: state.round,
            killerId: trap.id,
            killerName: `${trap.type.toUpperCase()} Booby Trap`,
            killerTeam: trap.ownerTeam,
            killerHouseId: trap.ownerTeam === 'player' ? state.playerHouseId : state.enemyHouseId,
            victimId: f.id,
            victimName: f.name,
            victimTeam: f.team,
            victimHouseId: f.houseId,
            weaponName: `${trap.type.toUpperCase()} Booby Trap`,
            method: 'blast',
          });
        } else {
          newCond = 'seriously_injured';
        }
      }
    }

    if (
      (newCond === 'seriously_injured' || newCond === 'out_of_action') &&
      f.condition !== 'seriously_injured' &&
      f.condition !== 'out_of_action'
    ) {
      newlyFallen.push(f);
    }

    hitSummaries.push(
      `${f.name}: ${
        newCond === 'out_of_action'
          ? 'OOA!'
          : newCond === 'seriously_injured'
          ? 'Seriously Injured!'
          : dmg > 0
          ? `-${dmg}W & Pinned`
          : 'Pinned'
      }`
    );

    return {
      ...f,
      currentWounds: newWounds,
      condition: newCond,
      actionsRemaining: f.id === triggerFighterId ? 0 : f.actionsRemaining,
      activated: f.id === triggerFighterId ? true : f.activated,
    };
  });

  const nextTraps = (state.boobyTraps || []).map((t) =>
    t.id === trapId ? { ...t, triggered: true, revealed: true } : t
  );
  const nextGasClouds: ToxicGasCloud[] =
    trap.type === 'gas'
      ? [
          ...(state.toxicGasClouds || []),
          {
            id: `gas_trap_${Date.now()}`,
            x: trap.x,
            z: trap.z,
            elevation: trap.elevation,
            roundsLeft: 2,
          },
        ]
      : state.toxicGasClouds || [];

  const baseLogs = appendLog(state, {
    round: state.round,
    team: trap.ownerTeam,
    headline: `${trap.type.toUpperCase()} BOOBY TRAP DETONATED!`,
    detail:
      hitSummaries.length > 0
        ? `${hitSummaries.join(' · ')}${trap.type === 'gas' ? ' · Toxic Gas Cloud deployed!' : ''}`
        : 'Detonated harmlessly.',
  });
  const nerveRes = applyNerveTests(state, fighters, newlyFallen, baseLogs);

  const trapColor =
    trap.type === 'melta' ? 0xef4444 : trap.type === 'gas' ? 0x22c55e : 0xf59e0b;

  let nextState: SkirmishState = {
    ...state,
    fighters: nerveRes.fighters,
    boobyTraps: nextTraps,
    toxicGasClouds: nextGasClouds,
    killFeed: appendKillEvents(state, trapKillEvents),
    lastVfx: {
      id: `vfx_trap_${Date.now()}`,
      type: trapKillEvents.length > 0 ? 'ooa' : 'explosion',
      from: { x: trap.x, y: trap.elevation, z: trap.z },
      to: { x: trap.x, y: trap.elevation, z: trap.z },
      color: trapColor,
      label: `${trap.type.toUpperCase()} TRAP!`,
      subLabel: hitSummaries[0] || 'DETONATED',
      isBlast: true,
      isTrapBlast: true,
    },
    logs: nerveRes.logs,
  };

  if (nextState.stealthMode && !nextState.alarmRaised) {
    nextState = raiseStealthAlarm(nextState, `${trap.type.toUpperCase()} Booby Trap blast echoed through the sector!`, {
      x: trap.x,
      y: trap.elevation,
      z: trap.z,
    });
  }

  return nextState;
}

export function executeDisarmTrap(
  state: SkirmishState,
  fighterId: string,
  trapId: string
): SkirmishState {
  const fighter = state.fighters.find((f) => f.id === fighterId);
  const trap = (state.boobyTraps || []).find((t) => t.id === trapId && !t.triggered && t.revealed);
  if (!fighter || !trap || fighter.actionsRemaining < 1 || fighter.activated) return state;

  const bonus =
    (fighter.houseId === 'vansaar' ? 1 : 0) +
    (hasSkill(fighter, 'tech_weaponsmith') ? 1 : 0) +
    (fighter.exoticBeast === 'cyber_arachnid' ? 1 : 0);
  const roll = d6();
  const remaining = fighter.actionsRemaining - 1;

  // Natural 1 triggers the trap in their face!
  if (roll === 1) {
    const preState: SkirmishState = {
      ...state,
      fighters: state.fighters.map((f) =>
        f.id === fighterId ? { ...f, actionsRemaining: 0, activated: true } : f
      ),
      actionMode: 'select',
    };
    return advanceTurnIfNeeded(detonateBoobyTrap(preState, trap.id, fighterId));
  }

  const success = roll + bonus >= fighter.stats.i;
  const fighters = state.fighters.map((f) =>
    f.id === fighterId
      ? {
          ...f,
          facing: Math.atan2(trap.x - fighter.x, trap.z - fighter.z),
          actionsRemaining: remaining,
          activated: remaining <= 0,
          xpEarnedThisBattle: f.xpEarnedThisBattle + (success ? 1 : 0),
        }
      : f
  );

  return advanceTurnIfNeeded({
    ...state,
    boobyTraps: success
      ? (state.boobyTraps || []).map((t) => (t.id === trap.id ? { ...t, triggered: true } : t))
      : state.boobyTraps,
    fighters,
    actionMode: 'select',
    logs: appendLog(state, {
      round: state.round,
      team: fighter.team,
      headline: success
        ? `${fighter.name} disarmed enemy ${trap.type.toUpperCase()} Trap!`
        : `${fighter.name} failed to disarm ${trap.type.toUpperCase()} Trap`,
      detail: success
        ? `Intelligence test passed (${roll}${bonus > 0 ? `+${bonus}` : ''} vs I${fighter.stats.i}+) — mine rendered inert (+1 XP).`
        : `Intelligence test failed (${roll}${bonus > 0 ? `+${bonus}` : ''} vs I${fighter.stats.i}+) — trap remains live.`,
    }),
  });
}

export function getInteractableObjective(
  state: SkirmishState,
  fighter: SkirmishFighter
): { x: number; z: number; kind: 'loot_casket' | 'supply_crate' } | null {
  if (fighter.condition !== 'standing' || fighter.actionsRemaining < 1 || fighter.activated) return null;
  if (
    state.arena.missionId === 'sabotage' ||
    state.arena.missionId === 'rescue_mission' ||
    state.arena.missionId === 'king_of_the_spire'
  ) {
    return null;
  }
  const isCarryScenario = state.arena.missionId === 'looters' || state.arena.missionId === 'caravan_heist';
  if (isCarryScenario && fighter.carryingLoot) return null;

  for (const t of state.arena.tiles) {
    if (!t.objective) continue;
    const key = `${t.x},${t.z}`;
    if (state.lootedTiles.includes(key)) continue;
    if (tileDistance(t.x, t.z, fighter.x, fighter.z) <= INTERACT_RANGE && t.elevation === fighter.elevation) {
      return {
        x: t.x,
        z: t.z,
        kind: isCarryScenario ? 'loot_casket' : 'supply_crate',
      };
    }
  }
  return null;
}

export function canFreeCaptive(state: SkirmishState, fighter: SkirmishFighter): boolean {
  if (state.arena.missionId !== 'rescue_mission') return false;
  if (state.captiveFreed || !state.rescueCagePos) return false;
  if (fighter.team !== 'player' || fighter.isCaptive) return false;
  if (fighter.condition !== 'standing' || fighter.actionsRemaining < 1 || fighter.activated) return false;
  return (
    tileDistance(fighter.x, fighter.z, state.rescueCagePos.x, state.rescueCagePos.z) <= INTERACT_RANGE + 0.35 &&
    fighter.elevation === state.rescueCagePos.elevation
  );
}

export function executeFreeCaptive(state: SkirmishState, rescuerId: string): SkirmishState {
  const rescuer = state.fighters.find((f) => f.id === rescuerId);
  if (!rescuer || !canFreeCaptive(state, rescuer) || !state.rescueCagePos) return state;

  const remaining = rescuer.actionsRemaining - 1;
  const fighters = state.fighters.map((f) => {
    if (f.id === rescuerId) {
      return {
        ...f,
        actionsRemaining: remaining,
        activated: remaining <= 0,
        xpEarnedThisBattle: f.xpEarnedThisBattle + 2,
        battleStats: addBattleStats(f, { objectivesSecured: 1 }),
      };
    }
    if (f.isCaptive) {
      return {
        ...f,
        captiveFreed: true,
        condition: 'standing' as const,
        activated: false,
        actionsRemaining: 2,
      };
    }
    return f;
  });

  return advanceTurnIfNeeded({
    ...state,
    captiveFreed: true,
    fighters,
    actionMode: 'select',
    lastVfx: {
      id: `vfx_rescue_${Date.now()}`,
      type: 'smoke',
      from: { x: state.rescueCagePos.x, y: state.rescueCagePos.elevation, z: state.rescueCagePos.z },
      to: { x: state.rescueCagePos.x, y: state.rescueCagePos.elevation, z: state.rescueCagePos.z },
      color: 0xf59e0b,
      label: 'CAGE UNLOCKED!',
      subLabel: 'ESCORT CAPTIVE TO EDGE',
    },
    logs: appendLog(state, {
      round: state.round,
      team: 'player',
      headline: `${rescuer.name} unlocked the Holding Cage!`,
      detail: 'Captive is FREE and ready to move! Escort them back to the south deployment edge to win.',
    }),
  });
}

export function executeInteractObjective(state: SkirmishState, fighterId: string): SkirmishState {
  const fighter = state.fighters.find((f) => f.id === fighterId);
  if (!fighter) return state;
  const obj = getInteractableObjective(state, fighter);
  if (!obj) return state;

  const key = `${obj.x},${obj.z}`;
  const remaining = fighter.actionsRemaining - 1;
  const isLooters = obj.kind === 'loot_casket';
  const objAlliance = fighter.team === 'player' ? state.playerGuildAlliance : state.enemyGuildAlliance;
  const objAncestry = fighter.team === 'player' ? state.playerAncestry : state.enemyAncestry;
  const isProspectorsObj = fighter.houseId === 'squats' && objAncestry === 'prospectors';
  const cacheCr = isLooters
    ? 0
    : 25 +
      (objAlliance === 'cold_traders' ? 25 : 0) +
      (objAlliance === 'house_ran_lo' ? 15 : 0) +
      (isProspectorsObj ? 15 : 0);
  const lootBonusCredits = {
    ...state.lootBonusCredits,
    [fighter.team]: state.lootBonusCredits[fighter.team] + cacheCr,
  };
  const objXp = 1 + (isProspectorsObj ? 1 : 0);

  const fighters = state.fighters.map((f) =>
    f.id === fighterId
      ? {
          ...f,
          carryingLoot: isLooters ? true : f.carryingLoot,
          outOfAmmoIds: isLooters ? f.outOfAmmoIds : [],
          actionsRemaining: remaining,
          activated: remaining <= 0,
          xpEarnedThisBattle: f.xpEarnedThisBattle + objXp,
          battleStats: addBattleStats(f, { objectivesSecured: 1 }),
        }
      : f
  );

  return advanceTurnIfNeeded({
    ...state,
    lootedTiles: [...state.lootedTiles, key],
    lootBonusCredits,
    fighters,
    actionMode: 'select',
    logs: appendLog(state, {
      round: state.round,
      team: fighter.team,
      headline: isLooters
        ? `${fighter.name} hoisted a Loot Casket!`
        : `${fighter.name} raided Supply Cache (+${cacheCr} Cr)!`,
      detail: isLooters
        ? `Carrying heavy casket (-1 Move). Reach your home deployment edge to extract (+40 Cr, 2 wins!).${isProspectorsObj ? ' Claim-Stake Prospectors +1 XP!' : ''}`
        : `Secured +${cacheCr} Cr salvage and reloaded all jammed weapons.${isProspectorsObj ? ' Claim-Stake Prospectors bonus!' : ''}`,
    }),
  });
}

export function canAttackGenerator(state: SkirmishState, fighter: SkirmishFighter): boolean {
  const gen = state.generatorTarget;
  if (!gen || gen.wounds <= 0) return false;
  if (fighter.condition !== 'standing' || fighter.actionsRemaining < 1 || fighter.activated) return false;
  const dist = tileDistance(fighter.x, fighter.z, gen.x, gen.z);
  if (dist <= 1.5 && fighter.elevation === gen.elevation) return true; // Melee strike
  const weapon = fighter.weapons.find((w) => w.id === fighter.selectedWeaponId) || fighter.weapons[0];
  if (!weapon || weapon.category === 'Melee' || weapon.traits.includes('Smoke')) return false;
  if (fighter.outOfAmmoIds.includes(weapon.id)) return false;
  if (dist > weapon.longRange + 0.35) return false;
  const ray = isRayBlocked(
    state,
    fighter.x,
    fighter.z,
    fighter.elevation,
    gen.x,
    gen.z,
    gen.elevation,
    fighter.houseId === 'nomads'
  );
  return !ray.blocked;
}

export function executeAttackGenerator(state: SkirmishState, fighterId: string): SkirmishState {
  const fighter = state.fighters.find((f) => f.id === fighterId);
  const gen = state.generatorTarget;
  if (!fighter || !gen || !canAttackGenerator(state, fighter)) return state;

  const dist = tileDistance(fighter.x, fighter.z, gen.x, gen.z);
  const isMelee = dist <= 1.5 && fighter.elevation === gen.elevation;
  const weapon = isMelee
    ? getBestMeleeWeapon(fighter)
    : fighter.weapons.find((w) => w.id === fighter.selectedWeaponId) || fighter.weapons[0];

  const atkStrength = isMelee ? Math.max(fighter.stats.s, weapon.strength) : weapon.strength;
  const woundNeed = woundTargetRoll(atkStrength, gen.toughness);
  const strikes = isMelee ? fighter.stats.a : 1;
  let dmg = 0;
  for (let i = 0; i < strikes; i++) {
    if (d6() >= woundNeed) dmg += weapon.damage;
  }

  const newWounds = Math.max(0, gen.wounds - dmg);
  const destroyed = newWounds === 0;
  const remaining = fighter.actionsRemaining - 1;

  const fighters = state.fighters.map((f) =>
    f.id === fighterId
      ? {
          ...f,
          facing: Math.atan2(gen.x - fighter.x, gen.z - fighter.z),
          actionsRemaining: remaining,
          activated: remaining <= 0,
          xpEarnedThisBattle: f.xpEarnedThisBattle + (destroyed ? 3 : dmg > 0 ? 1 : 0),
          battleStats: addBattleStats(f, {
            woundsDealt: dmg,
            objectivesSecured: destroyed ? 1 : 0,
          }),
        }
      : f
  );

  const vfx: SkirmishVfxEvent = {
    id: `vfx_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    type: destroyed ? 'explosion' : isMelee ? 'melee' : 'shot',
    weaponVisual: weapon.visualType,
    attackerId: fighter.id,
    from: { x: fighter.x, y: fighter.elevation, z: fighter.z },
    to: { x: gen.x, y: gen.elevation, z: gen.z },
    color: destroyed ? 0xf97316 : vfxColorForWeapon(weapon),
    label: destroyed ? 'CORE DETONATED!' : dmg > 0 ? `CORE -${dmg}W` : 'ARMOR DEFLECTED',
    subLabel: destroyed ? 'SABOTAGE COMPLETE' : `${newWounds}/${gen.maxWounds}W LEFT`,
    isCrit: destroyed,
    isBlast: destroyed,
  };

  return advanceTurnIfNeeded({
    ...state,
    generatorTarget: { ...gen, wounds: newWounds },
    fighters,
    actionMode: 'select',
    lastVfx: vfx,
    logs: appendLog(state, {
      round: state.round,
      team: fighter.team,
      headline: destroyed
        ? `${fighter.name} DETONATED the Promethium Core!`
        : `${fighter.name} struck Generator Core (${dmg} dmg)`,
      detail: destroyed
        ? 'Catastrophic meltdown — sabotage objective achieved!'
        : `Generator Integrity: ${newWounds}/${gen.maxWounds} Wounds remaining (T${gen.toughness}).`,
    }),
  });
}

export function canThrowSmoke(fighter: SkirmishFighter): boolean {
  if (fighter.condition !== 'standing' || fighter.actionsRemaining < 1 || fighter.activated) return false;
  return fighter.weapons.some(
    (w) => w.traits.includes('Smoke') && !fighter.outOfAmmoIds.includes(w.id)
  );
}

export function executeThrowSmoke(
  state: SkirmishState,
  fighterId: string,
  targetX: number,
  targetZ: number
): SkirmishState {
  const fighter = state.fighters.find((f) => f.id === fighterId);
  const tile = getTile(state.arena, targetX, targetZ);
  if (!fighter || !tile || !canThrowSmoke(fighter)) return state;
  if (tileDistance(fighter.x, fighter.z, targetX, targetZ) > 5.3) return state;

  const smokeWeapon = fighter.weapons.find(
    (w) => w.traits.includes('Smoke') && !fighter.outOfAmmoIds.includes(w.id)
  );
  if (!smokeWeapon) return state;

  const remaining = fighter.actionsRemaining - 1;
  const cloud: SmokeCloud = {
    id: `smoke_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    x: targetX,
    z: targetZ,
    elevation: tile.elevation,
    roundsLeft: 2,
  };

  const fighters = state.fighters.map((f) =>
    f.id === fighterId
      ? {
          ...f,
          facing: Math.atan2(targetX - fighter.x, targetZ - fighter.z),
          outOfAmmoIds: [...f.outOfAmmoIds, smokeWeapon.id],
          actionsRemaining: remaining,
          activated: remaining <= 0,
        }
      : f
  );

  const vfx: SkirmishVfxEvent = {
    id: `vfx_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    type: 'smoke',
    attackerId: fighter.id,
    from: { x: fighter.x, y: fighter.elevation, z: fighter.z },
    to: { x: targetX, y: tile.elevation, z: targetZ },
    color: 0x94a3b8,
    label: 'SMOKE SCREEN',
    subLabel: 'BLOCKS LOS (2 RDS)',
  };

  return advanceTurnIfNeeded({
    ...state,
    fighters,
    smokeClouds: [...state.smokeClouds, cloud],
    actionMode: 'select',
    lastVfx: vfx,
    logs: appendLog(state, {
      round: state.round,
      team: fighter.team,
      headline: `${fighter.name} deployed Smoke Grenade`,
      detail: `Dense 3D smoke cloud blocks Line of Sight at (${targetX}, ${targetZ}) for 2 rounds.`,
    }),
  });
}

// --- UNDERDOG & HOUSE TACTICS CARDS ---

export function getAvailableTacticsCards(
  state: SkirmishState,
  team: 'player' | 'enemy'
): TacticsCardId[] {
  const houseCards = (team === 'player' ? state.playerHouseCards : state.enemyHouseCards) || [];
  const underdog = state.underdogTeam === team ? state.underdogCards : [];
  return [...houseCards, ...underdog];
}

export function playUnderdogCard(
  state: SkirmishState,
  cardId: TacticsCardId,
  targetFighterId?: string
): SkirmishState {
  if (state.phase !== 'battle' || state.status !== 'active') return state;
  const team = state.activeTeam;
  const teamHouseCards = (team === 'player' ? state.playerHouseCards : state.enemyHouseCards) || [];
  const isHouseCard = teamHouseCards.includes(cardId);
  const isUnderdogCard = state.underdogTeam === team && state.underdogCards.includes(cardId);
  if (!isHouseCard && !isUnderdogCard) return state;

  const card = UNDERDOG_TACTICS_CARDS[cardId];
  const cardLabel = isHouseCard ? 'House Card' : 'Underdog Card';
  const remainingUnderdog = isUnderdogCard
    ? state.underdogCards.filter((c) => c !== cardId)
    : state.underdogCards;
  const nextPlayerHouseCards =
    isHouseCard && team === 'player'
      ? teamHouseCards.filter((c) => c !== cardId)
      : state.playerHouseCards;
  const nextEnemyHouseCards =
    isHouseCard && team === 'enemy'
      ? teamHouseCards.filter((c) => c !== cardId)
      : state.enemyHouseCards;

  const basePatch = {
    underdogCards: remainingUnderdog,
    playerHouseCards: nextPlayerHouseCards,
    enemyHouseCards: nextEnemyHouseCards,
    pendingCardId: null,
    actionMode: 'select' as const,
  };
  const selected = state.fighters.find((f) => f.id === state.selectedFighterId);

  if (cardId === 'click' || cardId === 'squats_grudge_settled' || cardId === 'venators_dead_or_alive') {
    const enemy = state.fighters.find(
      (f) => f.id === targetFighterId && f.team !== team && f.condition !== 'out_of_action'
    );
    if (!enemy) return state;

    if (cardId === 'squats_grudge_settled') {
      return {
        ...state,
        ...basePatch,
        fighters: state.fighters.map((f) =>
          f.id === enemy.id ? { ...f, onOverwatch: false, concussed: true } : f
        ),
        lastVfx: {
          id: `vfx_${Date.now()}`,
          type: 'hit',
          from: { x: enemy.x, y: enemy.elevation, z: enemy.z },
          to: { x: enemy.x, y: enemy.elevation, z: enemy.z },
          color: 0xeab308,
          label: 'GRUDGE SETTLED!',
          subLabel: 'CONCUSSED · NO OW',
        },
        logs: appendLog(state, {
          round: state.round,
          team,
          headline: `${cardLabel}: ${card.name} -> ${enemy.name}`,
          detail: `${enemy.name} lost Overwatch and was staggered (Concussed -1 AP)!`,
        }),
      };
    }

    if (cardId === 'venators_dead_or_alive') {
      return {
        ...state,
        ...basePatch,
        lootBonusCredits: {
          ...state.lootBonusCredits,
          [team]: state.lootBonusCredits[team] + 30,
        },
        fighters: state.fighters.map((f) =>
          f.id === enemy.id
            ? { ...f, condition: f.condition === 'standing' ? ('pinned' as const) : f.condition, revealedThisRound: true }
            : f
        ),
        lastVfx: {
          id: `vfx_${Date.now()}`,
          type: 'hit',
          from: { x: enemy.x, y: enemy.elevation, z: enemy.z },
          to: { x: enemy.x, y: enemy.elevation, z: enemy.z },
          color: 0xf59e0b,
          label: 'WARRANT MARKED!',
          subLabel: 'PINNED · +30 CR',
        },
        logs: appendLog(state, {
          round: state.round,
          team,
          headline: `${cardLabel}: ${card.name} -> ${enemy.name}`,
          detail: `Guild Warrant served on ${enemy.name} — Pinned, Revealed & +30 Cr bounty secured!`,
        }),
      };
    }

    const targetWeapon =
      enemy.weapons.find((w) => w.id === enemy.selectedWeaponId && w.category !== 'Melee') ||
      enemy.weapons.find((w) => w.category !== 'Melee' && !enemy.outOfAmmoIds.includes(w.id));
    if (!targetWeapon) return state;

    return {
      ...state,
      ...basePatch,
      fighters: state.fighters.map((f) =>
        f.id === enemy.id && !f.outOfAmmoIds.includes(targetWeapon.id)
          ? { ...f, outOfAmmoIds: [...f.outOfAmmoIds, targetWeapon.id] }
          : f
      ),
      lastVfx: {
        id: `vfx_${Date.now()}`,
        type: 'miss',
        from: { x: enemy.x, y: enemy.elevation, z: enemy.z },
        to: { x: enemy.x, y: enemy.elevation, z: enemy.z },
        color: 0xf59e0b,
        label: 'CLICK! JAMMED',
        subLabel: targetWeapon.name.toUpperCase(),
        isJammed: true,
      },
      logs: appendLog(state, {
        round: state.round,
        team,
        headline: `${cardLabel}: ${card.name} -> ${enemy.name}`,
        detail: `${enemy.name}'s ${targetWeapon.name} immediately jammed (Out of Ammo)!`,
      }),
    };
  }

  if (!selected || selected.team !== team) return state;

  if (cardId === 'lucky_find' || cardId === 'vansaar_overcharged_capacitors') {
    const isVanSaar = cardId === 'vansaar_overcharged_capacitors';
    return {
      ...state,
      ...basePatch,
      fighters: state.fighters.map((f) =>
        f.id === selected.id ? { ...f, outOfAmmoIds: [], aimed: isVanSaar ? true : f.aimed } : f
      ),
      logs: appendLog(state, {
        round: state.round,
        team,
        headline: `${cardLabel}: ${card.name} (${selected.name})`,
        detail: isVanSaar
          ? 'Capacitors surged — cleared all jams and locked Archeotek Aim (+2 Hit) for 0 AP!'
          : 'All jammed and Scarce weapons immediately cleared & reloaded (0 AP)!',
      }),
    };
  }

  if (
    cardId === 'combat_stimms' ||
    cardId === 'escher_chems_of_war' ||
    cardId === 'corpsegrinder_bloodlust_frenzy'
  ) {
    const isButcher = cardId === 'corpsegrinder_bloodlust_frenzy';
    return {
      ...state,
      ...basePatch,
      fighters: state.fighters.map((f) =>
        f.id === selected.id
          ? {
              ...f,
              stimmed: true,
              fleshWounds: isButcher ? Math.max(0, f.fleshWounds - 1) : f.fleshWounds,
            }
          : f
      ),
      logs: appendLog(state, {
        round: state.round,
        team,
        headline: `${cardLabel}: ${card.name} (${selected.name})`,
        detail: '+1 Move, +1 Strength, +1 Melee Attack & ignores Pinning for this round!',
      }),
    };
  }

  if (
    cardId === 'goliath_adrenaline_surge' ||
    cardId === 'enforcers_breach_and_clear' ||
    cardId === 'spyrers_apex_ambush'
  ) {
    const isSpyrer = cardId === 'spyrers_apex_ambush';
    const isEnforcer = cardId === 'enforcers_breach_and_clear';
    return {
      ...state,
      ...basePatch,
      fighters: state.fighters.map((f) =>
        f.id === selected.id
          ? {
              ...f,
              actionsRemaining: f.actionsRemaining + 1,
              activated: false,
              condition: f.condition === 'pinned' ? ('standing' as const) : f.condition,
              currentWounds: isSpyrer ? Math.min(f.stats.w, f.currentWounds + 1) : f.currentWounds,
              onOverwatch: isEnforcer ? true : f.onOverwatch,
            }
          : f
      ),
      logs: appendLog(state, {
        round: state.round,
        team,
        headline: `${cardLabel}: ${card.name} (${selected.name})`,
        detail: `+1 bonus Action Point granted${isSpyrer ? ' & +1 Wound regenerated' : isEnforcer ? ' & Overwatch primed' : ' & shook off Pinning'}!`,
      }),
    };
  }

  if (cardId === 'cawdor_path_of_the_doomed') {
    const prevFaith = state.cawdorFaithDice || { player: 0, enemy: 0 };
    return {
      ...state,
      ...basePatch,
      cawdorFaithDice: { ...prevFaith, [team]: Math.min(9, prevFaith[team] + 3) },
      fighters: state.fighters.map((f) =>
        f.id === selected.id ? { ...f, blessedWrath: true, stimmed: true } : f
      ),
      logs: appendLog(state, {
        round: state.round,
        team,
        headline: `${cardLabel}: ${card.name} (${selected.name})`,
        detail: '+3 Cawdor Faith Dice gained and zealot blessed with fiery Wrath!',
      }),
    };
  }

  if (
    cardId === 'chain_activation' ||
    cardId === 'genestealer_lurking_horror' ||
    cardId === 'outcasts_scum_swarm'
  ) {
    const isGsc = cardId === 'genestealer_lurking_horror';
    const isOutcasts = cardId === 'outcasts_scum_swarm';
    return {
      ...state,
      ...basePatch,
      fighters: isGsc
        ? state.fighters.map((f) => (f.id === selected.id ? { ...f, psychicShroud: true } : f))
        : isOutcasts
        ? state.fighters.map((f) => {
            if (f.team === team && tileDistance(f.x, f.z, selected.x, selected.z) <= 4.2) {
              return {
                ...f,
                broken: false,
                condition: f.condition === 'pinned' ? ('standing' as const) : f.condition,
                aimed: f.id === selected.id ? true : f.aimed,
              };
            }
            return f;
          })
        : state.fighters,
      groupActivationChain: {
        team,
        remaining: (state.groupActivationChain?.remaining ?? 0) + 1,
        originX: selected.x,
        originZ: selected.z,
        maxRange: 99,
      },
      logs: appendLog(state, {
        round: state.round,
        team,
        headline: `${cardLabel}: ${card.name}`,
        detail: isOutcasts
          ? `Nearby Outcast Scum rallied to their feet, locked Aim, and chained an extra Ready ally activation!`
          : isGsc
          ? `${selected.name} shrouded in Psychic Veil & chains an extra Ready ally activation!`
          : 'Another Ready ally will immediately chain after this activation!',
      }),
    };
  }

  if (cardId === 'smoke_screen' || cardId === 'delaque_lights_out' || cardId === 'nomads_dust_veil') {
    const cloud: SmokeCloud = {
      id: `smoke_card_${Date.now()}`,
      x: selected.x,
      z: selected.z,
      elevation: selected.elevation,
      roundsLeft: 2,
    };
    const triggerPitchBlack = cardId === 'delaque_lights_out';
    const triggerAshStorm = cardId === 'nomads_dust_veil';
    return {
      ...state,
      ...basePatch,
      pitchBlack: triggerPitchBlack ? true : state.pitchBlack,
      ashStormRounds: triggerAshStorm ? Math.max(state.ashStormRounds || 0, 2) : state.ashStormRounds,
      smokeClouds: [...state.smokeClouds, cloud],
      lastVfx: {
        id: `vfx_${Date.now()}`,
        type: 'smoke',
        from: { x: selected.x, y: selected.elevation, z: selected.z },
        to: { x: selected.x, y: selected.elevation, z: selected.z },
        color: triggerPitchBlack ? 0x6366f1 : 0x94a3b8,
        label: triggerPitchBlack ? 'LIGHTS OUT!' : triggerAshStorm ? 'ASH STORM!' : 'EMERGENCY SMOKE',
        subLabel: triggerPitchBlack ? 'PITCH BLACK 6" LOS' : '0 AP COVER',
      },
      logs: appendLog(state, {
        round: state.round,
        team,
        headline: `${cardLabel}: ${card.name} (${selected.name})`,
        detail: triggerPitchBlack
          ? 'Dome lumens cut — Pitch Black darkness engaged & 3D Smoke Cloud deployed!'
          : triggerAshStorm
          ? 'Ash Storm summoned for 2 rounds & 3D Smoke Cloud deployed!'
          : 'Instant LOS-blocking Smoke Cloud deployed around fighter (0 AP)!',
      }),
    };
  }

  if (
    cardId === 'iron_will' ||
    cardId === 'orlock_grit_and_iron' ||
    cardId === 'chaos_dark_benediction'
  ) {
    const isOrlock = cardId === 'orlock_grit_and_iron';
    const isChaos = cardId === 'chaos_dark_benediction';
    return {
      ...state,
      ...basePatch,
      ironWillActive: { ...state.ironWillActive, [team]: true },
      fighters: state.fighters.map((f) => {
        if (isOrlock && f.team === team && tileDistance(f.x, f.z, selected.x, selected.z) <= 4.2) {
          return {
            ...f,
            broken: false,
            condition: f.condition === 'pinned' ? ('standing' as const) : f.condition,
          };
        }
        if (f.id === selected.id) {
          return {
            ...f,
            currentWounds: Math.min(f.stats.w, f.currentWounds + 1),
            condition: f.condition === 'seriously_injured' ? 'pinned' : f.condition,
            darkShieldActive: isChaos ? true : f.darkShieldActive,
            stimmed: isChaos ? true : f.stimmed,
          };
        }
        return f;
      }),
      logs: appendLog(state, {
        round: state.round,
        team,
        headline: `${cardLabel}: ${card.name} (${selected.name})`,
        detail: isOrlock
          ? 'Nearby Orlock allies rallied to their feet & next Bottle Test auto-passed!'
          : isChaos
          ? 'Chaos Patron answered — +1 Wound, Dark Shield (+2 Save) & battle frenzy!'
          : '+1 Wound restored and your next Bottle Test will automatically pass!',
      }),
    };
  }

  return state;
}

export function executeEndActivation(state: SkirmishState, fighterId: string): SkirmishState {
  const fighter = state.fighters.find((f) => f.id === fighterId);
  if (!fighter) return state;

  const fighters = state.fighters.map((f) =>
    f.id === fighterId ? { ...f, actionsRemaining: 0, activated: true, aimed: false } : f
  );

  return advanceTurnIfNeeded({
    ...state,
    fighters,
    actionMode: 'select',
  });
}

export function executeReload(state: SkirmishState, fighterId: string): SkirmishState {
  const fighter = state.fighters.find((f) => f.id === fighterId);
  if (!fighter || fighter.actionsRemaining <= 0 || fighter.activated) return state;
  const rawWeapon = fighter.weapons.find((w) => w.id === fighter.selectedWeaponId);
  if (!rawWeapon) return state;
  const mode = getWeaponMode(fighter, rawWeapon.id);
  const weapon = getEffectiveWeapon(fighter, rawWeapon);
  const ammoKey = getWeaponProfileKey(rawWeapon, mode);
  if (!fighter.outOfAmmoIds.includes(ammoKey)) return state;
  if (weapon.traits.includes('Single Shot')) return state;
  if (weapon.traits.includes('Scarce') && !hasSkill(fighter, 'tech_weaponsmith')) return state;

  const ammoJackBonus = (fighter.team === 'player' ? state.playerAmmoJack : state.enemyAmmoJack) ? 1 : 0;
  const munitioneerAura = state.fighters.some(
    (a) =>
      a.team === fighter.team &&
      a.condition === 'standing' &&
      (hasSkill(a, 'munitioneer') || a.bruteVariantId === 'orlock_lugger') &&
      tileDistance(a.x, a.z, fighter.x, fighter.z) <= 3.15
  );
  const bonus =
    (fighter.houseId === 'vansaar' ? 1 : 0) +
    (hasBoon(state, fighter.team, 'promethium_cache') ? 1 : 0) +
    (hasWargear(fighter, 'ammo_belt') ? 1 : 0) +
    (hasSkill(fighter, 'wisdom_dependable_like_kin') && weapon.traits.includes('Rapid Fire') ? 2 : 0) +
    (munitioneerAura ? 1 : 0) +
    ammoJackBonus;
  const roll = d6();
  const success = roll + bonus >= weapon.ammo;
  const remaining = fighter.actionsRemaining - 1;

  const fighters = state.fighters.map((f) =>
    f.id === fighterId
      ? {
          ...f,
          outOfAmmoIds: success
            ? f.outOfAmmoIds.filter((id) => id !== ammoKey)
            : f.outOfAmmoIds,
          actionsRemaining: remaining,
          activated: remaining <= 0,
        }
      : f
  );

  const reloadDice: DiceRollBreakdown = {
    id: `dice_reload_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: 'Ammo Reload Check',
    subtitle: weapon.name,
    team: fighter.team,
    attackerName: fighter.name,
    weaponName: weapon.name,
    outcomeLabel: success ? 'Weapon Reloaded' : 'Jam Persists',
    outcomeTone: success ? 'success' : 'jam',
    stages: [
      {
        id: 'ammo',
        label: 'Ammo Check',
        targetLabel: `${weapon.ammo}+${bonus ? ` (+${bonus})` : ''}`,
        dice: [
          {
            kind: 'ammo',
            value: roll,
            target: weapon.ammo,
            outcome: success ? 'success' : 'jam',
            symbol: success ? undefined : 'ammo',
          },
        ],
      },
    ],
  };

  return advanceTurnIfNeeded({
    ...state,
    fighters,
    actionMode: 'select',
    lastDiceRoll: reloadDice,
    logs: appendLog(state, {
      round: state.round,
      team: fighter.team,
      headline: success
        ? `${fighter.name} reloaded ${weapon.name}`
        : `${fighter.name} failed to reload ${weapon.name}`,
      detail: success
        ? 'Fresh magazine seated — weapon ready to fire.'
        : 'Jam persists — weapon remains Out of Ammo.',
      rolls: `Ammo Check ${roll}${bonus ? `+${bonus}` : ''} (need ${weapon.ammo}+)`,
    }),
  });
}

export function executeDouseFire(state: SkirmishState, fighterId: string): SkirmishState {
  const fighter = state.fighters.find((f) => f.id === fighterId);
  if (!fighter || !fighter.onFire || fighter.actionsRemaining <= 0 || fighter.activated) return state;

  const remaining = fighter.actionsRemaining - 1;
  const fighters = state.fighters.map((f) =>
    f.id === fighterId
      ? {
          ...f,
          onFire: false,
          condition: f.condition === 'standing' ? ('pinned' as const) : f.condition,
          actionsRemaining: remaining,
          activated: remaining <= 0,
        }
      : f
  );

  return advanceTurnIfNeeded({
    ...state,
    fighters,
    actionMode: 'select',
    logs: appendLog(state, {
      round: state.round,
      team: fighter.team,
      headline: `${fighter.name} doused the flames`,
      detail: 'Dropped and rolled to extinguish Blaze (now Pinned).',
    }),
  });
}

function resolveShootCore(
  state: SkirmishState,
  attackerId: string,
  targetId: string,
  isOverwatchShot = false
): SkirmishState {
  const attacker = state.fighters.find((f) => f.id === attackerId);
  const initialTarget = state.fighters.find((f) => f.id === targetId);
  if (!attacker || !initialTarget || attacker.actionsRemaining <= 0 || attacker.activated) return state;

  const rawWeapon =
    attacker.weapons.find((w) => w.id === attacker.selectedWeaponId) || attacker.weapons[0];
  const activeMode = getWeaponMode(attacker, rawWeapon.id);
  const weapon = getEffectiveWeapon(attacker, rawWeapon);
  const ammoKey = getWeaponProfileKey(rawWeapon, activeMode);
  const singleShotKey = activeMode === 'alt' ? `${rawWeapon.id}::alt` : rawWeapon.id;
  const isSingleShot = weapon.traits.includes('Single Shot');
  const initialShot = evaluateShot(state, attacker, initialTarget, rawWeapon);
  if (!initialShot.canShoot) return state;

  let target = initialTarget;
  let shot = initialShot;
  const preNotes: string[] = [];

  // Reckless trait: randomly picks a valid visible target within range!
  if (weapon.traits.includes('Reckless')) {
    const validTargets = state.fighters.filter(
      (f) =>
        f.team !== attacker.team &&
        f.condition !== 'out_of_action' &&
        evaluateShot(state, attacker, f, rawWeapon).canShoot
    );
    if (validTargets.length > 1) {
      const picked = validTargets[Math.floor(Math.random() * validTargets.length)];
      if (picked.id !== target.id) {
        target = picked;
        shot = evaluateShot(state, attacker, target, rawWeapon);
        preNotes.push(`Reckless scatter veered onto ${target.name}`);
      }
    }
  }

  // Target Priority Cool test: shooting past a closer standing enemy with LOS
  if (!isOverwatchShot && shot.targetPriorityWarn) {
    const coolBonus = attacker.houseId === 'orlock' ? 2 : 0;
    const tpRoll = twoD6() + coolBonus;
    if (tpRoll < attacker.stats.cl) {
      const closerEnemies = state.fighters
        .filter((other) => {
          if (other.id === target.id || other.team === attacker.team || other.condition !== 'standing') {
            return false;
          }
          const ev = evaluateShot(state, attacker, other, rawWeapon);
          return ev.canShoot && ev.distance + 0.5 < shot.distance;
        })
        .sort(
          (a, b) =>
            tileDistance(attacker.x, attacker.z, a.x, a.z) -
            tileDistance(attacker.x, attacker.z, b.x, b.z)
        );
      if (closerEnemies.length > 0) {
        target = closerEnemies[0];
        shot = evaluateShot(state, attacker, target, rawWeapon);
        preNotes.push(`Target Priority failed (Cl ${tpRoll}/${attacker.stats.cl}+) — diverted to closer ${target.name}`);
      }
    } else {
      preNotes.push(`Target Priority passed (Cl ${tpRoll}/${attacker.stats.cl}+)`);
    }
  }

  // Corpse Grinder Butcher Mask: shooting a masked Butcher/Cutter/Skinner within 4 tiles requires a Leadership Willpower check!
  if (
    !isOverwatchShot &&
    target.houseId === 'corpsegrinder' &&
    target.role !== 'Juve' &&
    target.role !== 'Prospect' &&
    shot.distance <= 4.1
  ) {
    const maskRoll = twoD6();
    if (maskRoll < attacker.stats.ld) {
      const rem = Math.max(0, attacker.actionsRemaining - 1);
      return {
        ...state,
        fighters: state.fighters.map((f) =>
          f.id === attackerId ? { ...f, actionsRemaining: rem, activated: rem <= 0, aimed: false } : f
        ),
        actionMode: 'select',
        lastVfx: {
          id: `vfx_mask_${Date.now()}`,
          type: 'miss',
          from: { x: attacker.x, y: attacker.elevation, z: attacker.z },
          to: { x: target.x, y: target.elevation, z: target.z },
          color: 0xdc2626,
          label: 'TERRIFYING MASK!',
          subLabel: `LD ${maskRoll}/${attacker.stats.ld}+ FAILED`,
          isMiss: true,
        },
        logs: appendLog(state, {
          round: state.round,
          team: attacker.team,
          headline: `${attacker.name} recoiled from ${target.name}'s Butcher Mask!`,
          detail: `Willpower test failed (${maskRoll} vs Ld ${attacker.stats.ld}+) — unable to pull the trigger!`,
        }),
      };
    }
    preNotes.push(`Passed Butcher Mask check (Ld ${maskRoll}/${attacker.stats.ld}+)`);
  }

  const facing = Math.atan2(target.x - attacker.x, target.z - attacker.z);
  const isTemplate = weapon.traits.includes('Template');
  const isBlast = weapon.traits.includes('Blast');
  const isRapidFire = weapon.traits.includes('Rapid Fire');
  const isShock = weapon.traits.includes('Shock');
  const isBlaze =
    weapon.traits.includes('Blaze') ||
    hasAttachment(attacker, 'inferno_ammo') ||
    Boolean(attacker.blessedWrath);
  const isRadPhage = weapon.traits.includes('Rad-Phage') || hasAttachment(attacker, 'rad_rounds');
  const isKnockback = weapon.traits.includes('Knockback');
  const isConcussion = weapon.traits.includes('Concussion');
  const isMelta = weapon.traits.includes('Melta');
  const isUnstable = weapon.traits.includes('Unstable') && !hasSkill(attacker, 'tech_weaponsmith');
  const isGas = weapon.traits.includes('Gas');
  const isWeb = weapon.traits.includes('Web');
  const isFlash = weapon.traits.includes('Flash');
  const isInsane = weapon.traits.includes('Insane');
  const isSeismic = weapon.traits.includes('Seismic');
  const isDrag = weapon.traits.includes('Drag');
  const isPulverise = weapon.traits.includes('Pulverise');
  const isImpale = weapon.traits.includes('Impale');
  const isGraviton = weapon.traits.includes('Graviton Pulse');
  const isSilent = weapon.traits.includes('Silent');

  const atkAncestry = attacker.team === 'player' ? state.playerAncestry : state.enemyAncestry;
  const activeVendetta = shot.vendettaRivalry || findActiveNemesisRivalry(state, attacker, target);
  let hitRoll = isTemplate ? 6 : d6();
  let hitRerolledFrom: number | undefined = undefined;
  // Ironhead Gunnery Clan Ancestry, Ballistics Expert & Vendetta Hatred: re-roll natural 1s to Hit!
  if (
    !isTemplate &&
    hitRoll === 1 &&
    (Boolean(activeVendetta) ||
      (isRapidFire && attacker.houseId === 'squats' && atkAncestry === 'gunnery') ||
      (attacker.aimed && hasSkill(attacker, 'ballistics_expert')))
  ) {
    hitRerolledFrom = 1;
    hitRoll = d6();
    preNotes.push(
      activeVendetta
        ? `Vendetta Hatred re-rolled natural 1 -> ${hitRoll}`
        : hasSkill(attacker, 'ballistics_expert')
        ? `Ballistics Expert re-rolled 1 -> ${hitRoll}`
        : `Gunnery Clan re-rolled natural 1 -> ${hitRoll}`
    );
  }
  const overwatchDrillBonus = isOverwatchShot && hasSkill(attacker, 'drill_got_your_six') ? 1 : 0;
  const effectiveNeededRoll = Math.max(2, shot.neededRoll - overwatchDrillBonus);
  const scoredHit = isTemplate || hitRoll >= effectiveNeededRoll;

  // Rapid Fire, Fast Shot, and Gunfighter bonus hits
  let numHits = 0;
  let rfRollVal: number | null = null;
  let rfNeedVal: number | null = null;
  if (scoredHit) {
    numHits = 1;
    if (isRapidFire) {
      const rfNeed =
        attacker.houseId === 'squats' ||
        attacker.abhumanLineage === 'squat' ||
        attacker.venatorLegacy === 'squats' ||
        attacker.outcastArchetype === 'gunslinger'
          ? 3
          : 4;
      rfNeedVal = rfNeed;
      rfRollVal = d6();
      if (rfRollVal >= rfNeed) numHits = 2;
    } else if (hasSkill(attacker, 'fast_shot') && !isTemplate && d6() >= 5) {
      numHits = 2;
    } else if (
      hasSkill(attacker, 'gunfighter') &&
      (weapon.category === 'Pistol' || weapon.traits.includes('Sidearm')) &&
      d6() >= 4
    ) {
      numHits = 2;
      preNotes.push('Gunfighter Twin-Pistol volley!');
    }
  }

  // Psychic Familiar & Unbreakable Mirror: cancel first incoming hit!
  let familiarTriggered = false;
  let mirrorConsumed = false;
  if (numHits > 0 && target.unbreakableMirrorActive) {
    mirrorConsumed = true;
    numHits = Math.max(0, numHits - 1);
    preNotes.push('Unbreakable Mirror shattered & negated incoming hit!');
  }
  if (numHits > 0 && target.exoticBeast === 'psychic_familiar' && !target.familiarUsedThisRound) {
    familiarTriggered = true;
    const fRoll = d6();
    if (fRoll >= 3) {
      numHits = Math.max(0, numHits - 1);
      preNotes.push(`Psychic Familiar foresaw & cancelled hit (${fRoll}/3+)!`);
    }
  }

  let ammoFailed = false;
  let arachnidClearedJam = false;
  let ammoRawRoll: number | null = null;
  let ammoEffTarget = weapon.ammo;
  if ((hitRoll === 1 || (isTemplate && d6() === 1)) && !weapon.traits.includes('Plentiful')) {
    const ammoJackBonus = (attacker.team === 'player' ? state.playerAmmoJack : state.enemyAmmoJack) ? 1 : 0;
    const attackerAlliance = attacker.team === 'player' ? state.playerGuildAlliance : state.enemyGuildAlliance;
    const ranLoAmmoBonus = attackerAlliance === 'house_ran_lo' ? 1 : 0;
    const gunneryAmmoBonus =
      (attacker.houseId === 'squats' && atkAncestry === 'gunnery') ||
      attacker.abhumanLineage === 'squat'
        ? 1
        : 0;
    const munitioneerAura = state.fighters.some(
      (a) =>
        a.team === attacker.team &&
        a.condition === 'standing' &&
        (hasSkill(a, 'munitioneer') || a.bruteVariantId === 'orlock_lugger') &&
        tileDistance(a.x, a.z, attacker.x, attacker.z) <= 3.15
    );
    const ammoBonus =
      (attacker.houseId === 'vansaar' || attacker.venatorLegacy === 'vansaar' ? 1 : 0) +
      (hasBoon(state, attacker.team, 'promethium_cache') ? 1 : 0) +
      (hasWargear(attacker, 'ammo_belt') ? 1 : 0) +
      (hasSkill(attacker, 'wisdom_dependable_like_kin') && isRapidFire ? 2 : 0) +
      (munitioneerAura ? 1 : 0) +
      ammoJackBonus +
      ranLoAmmoBonus +
      gunneryAmmoBonus;
    ammoRawRoll = d6();
    let ammoCheck = ammoRawRoll + ammoBonus;
    if (ammoCheck < weapon.ammo && attacker.legendaryName === 'bullet_lord') {
      ammoRawRoll = d6();
      ammoCheck = ammoRawRoll + ammoBonus;
    }
    ammoEffTarget = Math.max(2, weapon.ammo - ammoBonus);
    if (ammoCheck < weapon.ammo) {
      if (attacker.exoticBeast === 'cyber_arachnid' && !attacker.arachnidUsed) {
        arachnidClearedJam = true;
        preNotes.push('Cyber-Arachnid instantly cleared weapon jam!');
      } else {
        ammoFailed = true;
      }
    }
  }

  const shootWoundDice: DiceDieResult[] = [];
  const shootSaveDice: DiceDieResult[] = [];
  const shootInjuryDice: DiceDieResult[] = [];

  // Unstable weapon overheat on natural 1 to Hit (1-3 on D6 = S5 AP-2 self-hit!)
  let attackerSelfWounds = attacker.currentWounds;
  let attackerSelfCond: SkirmishFighter['condition'] = attacker.condition;
  let attackerSelfConcussed = Boolean(attacker.concussed);
  let unstableBackfire = false;
  if (isUnstable && hitRoll === 1 && !isTemplate) {
    if (d6() <= 3) {
      unstableBackfire = true;
      const effAtkT = Math.max(1, attacker.stats.t - attacker.fleshWounds);
      if (d6() >= woundTargetRoll(5, effAtkT)) {
        const atkSv = hasWargear(attacker, 'refractor_field')
          ? Math.min(5, Math.max(2, attacker.stats.sv + 2))
          : Math.max(2, attacker.stats.sv + 2);
        if (atkSv > 6 || d6() < atkSv) {
          attackerSelfWounds = Math.max(0, attackerSelfWounds - 1);
          if (attackerSelfWounds === 0) {
            attackerSelfCond = d6() >= 5 ? 'out_of_action' : 'seriously_injured';
          }
        }
      }
      preNotes.push('UNSTABLE OVERHEAT! Plasma backfired on shooter');
    }
  }

  // Stray Shot when Shooting into Melee and rolling natural 1!
  let strayVictimId: string | null = null;
  let strayVictimName: string | null = null;
  let strayWounds = 0;
  let strayCond: SkirmishFighter['condition'] = 'standing';
  let strayPoint: { x: number; y: number; z: number } | undefined = undefined;
  let isStrayDeflect = false;
  if (shot.shootingIntoMelee && hitRoll === 1 && !isTemplate) {
    if (d6() >= 4) {
      const engagedAlly = state.fighters.find(
        (ally) =>
          ally.team === attacker.team &&
          ally.id !== attacker.id &&
          ally.condition === 'standing' &&
          ally.elevation === target.elevation &&
          tileDistance(ally.x, ally.z, target.x, target.z) <= MELEE_ENGAGE_RANGE
      );
      if (engagedAlly) {
        strayVictimId = engagedAlly.id;
        strayVictimName = engagedAlly.name;
        strayPoint = { x: engagedAlly.x, y: engagedAlly.elevation, z: engagedAlly.z };
        isStrayDeflect = true;
        strayWounds = engagedAlly.currentWounds;
        strayCond = 'pinned';
        const effAllyT = Math.max(1, engagedAlly.stats.t - engagedAlly.fleshWounds);
        const strayWndNeed = isGraviton
          ? Math.max(2, Math.min(6, engagedAlly.stats.s))
          : woundTargetRoll(weapon.strength, effAllyT);
        if (d6() >= strayWndNeed) {
          const svNeed = isGas || isGraviton ? 7 : Math.max(2, engagedAlly.stats.sv - weapon.ap);
          if (svNeed > 6 || d6() < svNeed) {
            strayWounds = Math.max(0, strayWounds - 1);
            if (strayWounds === 0) {
              strayCond = d6() >= 5 ? 'out_of_action' : 'seriously_injured';
            }
          }
        }
        preNotes.push(`STRAY SHOT struck engaged ally ${engagedAlly.name}!`);
      }
    }
  }

  let newCondition = target.condition;
  let newWounds = target.currentWounds;
  let newFleshWounds = target.fleshWounds;
  let newOnFire = Boolean(target.onFire);
  let newConcussed = Boolean(target.concussed);
  let newWebbed = Boolean(target.webbed);
  let newBlind = Boolean(target.blind);
  let newInsane = Boolean(target.insane);
  let targetBlindLostReady = false;
  let newX = target.x;
  let newZ = target.z;
  let newElev = target.elevation;
  let killed = false;
  let totalUnsaved = 0;
  let savedAny = false;
  let savesMadeCount = 0;
  let blazeTriggered = false;
  let knockbackTriggered = false;
  let wallSlamTriggered = false;
  let dragTriggered = false;
  let webTriggered = false;
  let flashTriggered = false;
  let insaneTriggered = false;
  let blastScattered = false;
  let scatterFrom: { x: number; y: number; z: number } | undefined = undefined;
  let blastCenterX = target.x;
  let blastCenterZ = target.z;
  let blastCenterElev = target.elevation;
  let resistedPin = false;
  let meltaAutoOoa = false;
  let ablativeUsedNow = false;
  let bioBoosterUsedNow = false;
  let strippedOverwatch = false;
  let rollSummary = isTemplate ? 'Template Auto-Hit' : `Hit ${hitRoll} (need ${effectiveNeededRoll}+)`;
  let outcomeText = 'Missed target.';
  const traitNotes: string[] = [...preNotes];

  // Blast Scatter: missed Blast weapons deviate 1-2 tiles in a random compass direction instead of vanishing!
  if (isBlast && numHits === 0) {
    const dirs = [
      [1, 0], [-1, 0], [0, 1], [0, -1],
      [1, 1], [1, -1], [-1, 1], [-1, -1],
    ];
    const [sdx, sdz] = dirs[Math.floor(Math.random() * dirs.length)];
    const scatterDist = d6() >= 4 ? 2 : 1;
    let sx = target.x;
    let sz = target.z;
    for (let step = 1; step <= scatterDist; step++) {
      const cx = Math.max(0, Math.min(state.arena.width - 1, Math.round(target.x + sdx * step)));
      const cz = Math.max(0, Math.min(state.arena.depth - 1, Math.round(target.z + sdz * step)));
      const ct = getTile(state.arena, cx, cz);
      if (!ct || ct.type === 'blocked') break;
      sx = cx;
      sz = cz;
    }
    const scatterTile = getTile(state.arena, sx, sz);
    blastScattered = true;
    scatterFrom = { x: target.x, y: target.elevation, z: target.z };
    blastCenterX = sx;
    blastCenterZ = sz;
    blastCenterElev = scatterTile ? getEffectiveTileElevation(state, scatterTile) : target.elevation;
    outcomeText = `Blast scattered ${scatterDist}" to (${sx}, ${sz})!`;
    traitNotes.push(`SCATTERED ${scatterDist}"`);
  }

  // Line-of-Fire Stray Shots: missed non-Template shots can hit an intervening fighter along the firing line on 4+!
  if (numHits === 0 && !isTemplate && !blastScattered && !strayVictimId) {
    const lineCandidate = findLineOfFireStrayCandidate(state, attacker, target);
    if (lineCandidate) {
      const strayRoll = d6();
      if (strayRoll >= 4) {
        strayVictimId = lineCandidate.id;
        strayVictimName = lineCandidate.name;
        strayPoint = { x: lineCandidate.x, y: lineCandidate.elevation, z: lineCandidate.z };
        isStrayDeflect = true;
        strayWounds = lineCandidate.currentWounds;
        strayCond = lineCandidate.condition === 'standing' ? 'pinned' : lineCandidate.condition;
        const effCandT = Math.max(1, lineCandidate.stats.t - lineCandidate.fleshWounds);
        const strayWndNeed = isGraviton
          ? Math.max(2, Math.min(6, lineCandidate.stats.s))
          : woundTargetRoll(weapon.strength, effCandT);
        let strayDamaged = false;
        if (d6() >= strayWndNeed) {
          let svNeed = isGas || isGraviton ? 7 : Math.max(2, lineCandidate.stats.sv - weapon.ap);
          if (!isGas && (hasWargear(lineCandidate, 'conversion_field') || hasWargear(lineCandidate, 'displacer_field'))) {
            svNeed = Math.min(svNeed, 4);
          } else if (!isGas && (hasWargear(lineCandidate, 'refractor_field') || lineCandidate.bruteVariantId === 'arachni_rig')) {
            svNeed = Math.min(svNeed, 5);
          }
          if (svNeed > 6 || d6() < svNeed) {
            strayDamaged = true;
            strayWounds = Math.max(0, strayWounds - Math.max(1, weapon.damage));
            if (strayWounds === 0) {
              strayCond = d6() >= 5 ? 'out_of_action' : 'seriously_injured';
            }
          }
        }
        outcomeText = `STRAY SHOT (${strayRoll}/4+) deflected into ${lineCandidate.name}${
          strayCond === 'out_of_action'
            ? ' — OUT OF ACTION!'
            : strayDamaged
            ? ` (-${Math.max(1, weapon.damage)}W)!`
            : ' (Pinned)!'
        }`;
        traitNotes.push(`STRAY SHOT -> ${lineCandidate.name}`);
      }
    }
  }

  let gravitonZoneCreated: GravitonZone | null = null;
  if (isGraviton && (numHits > 0 || blastScattered || isBlast)) {
    gravitonZoneCreated = {
      id: `grav_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      x: blastCenterX,
      z: blastCenterZ,
      elevation: blastCenterElev,
      roundsLeft: 1,
    };
    traitNotes.push('GRAVITON WELL (2x Move Terrain · 1 Round)');
  }

  if (numHits > 0) {
    if (target.armorId === 'ablative_overlay' && !target.ablativeUsed) {
      ablativeUsedNow = true;
    }
    if (attacker.exoticBeast === 'grapplehawk' && target.onOverwatch) {
      strippedOverwatch = true;
      traitNotes.push('Grapplehawk stripped Overwatch!');
    }
    if (newCondition === 'standing') {
      if (isSeismic) {
        resistedPin = false;
        newCondition = 'pinned';
        traitNotes.push('Seismic Shockwave (Auto-Pinned!)');
      } else if (
        target.bruteVariantId === 'ambot' ||
        target.bruteVariantId === 'zerker' ||
        target.bruteVariantId === 'sanctioner' ||
        target.bruteVariantId === 'exo_driller' ||
        target.bruteVariantId === 'genestealer_aberrant' ||
        target.bruteVariantId === 'chaos_spawn_brute'
      ) {
        resistedPin = true;
        traitNotes.push('Brute Resilience (Pin Immune)');
      } else if (
        target.stimmed ||
        hasWargear(target, 'frenzon_collar') ||
        target.warpStrengthActive ||
        target.timeWarpActive
      ) {
        resistedPin = true;
        traitNotes.push(
          target.warpStrengthActive
            ? 'Warp Strength (Pin Immune)'
            : target.timeWarpActive
            ? 'Time Warp (Pin Immune)'
            : 'Frenzon/Stimmed (Pin Immune)'
        );
      } else if (hasBionic(target, 'lobo_chip') && d6() >= 5) {
        resistedPin = true;
        traitNotes.push('Lobo-Chip resisted Pin!');
      } else if (hasSkill(target, 'nerves_of_steel')) {
        const inspAura = state.fighters.some(
          (l) =>
            l.team === target.team &&
            l.condition === 'standing' &&
            hasSkill(l, 'inspirational') &&
            tileDistance(l.x, l.z, target.x, target.z) <= 3.15
        );
        const targetAlliancePin = target.team === 'player' ? state.playerGuildAlliance : state.enemyGuildAlliance;
        const attackerAlliancePin = attacker.team === 'player' ? state.playerGuildAlliance : state.enemyGuildAlliance;
        const corpseGuildNearPin =
          attackerAlliancePin === 'corpse_guild' &&
          state.fighters.some(
            (e) =>
              e.team !== target.team &&
              e.condition === 'standing' &&
              tileDistance(e.x, e.z, target.x, target.z) <= 3.15
          );
        const coolBonus =
          (target.houseId === 'orlock' || target.venatorLegacy === 'orlock' ? 2 : 0) +
          (targetAlliancePin === 'house_koiron' ? 2 : 0) +
          (inspAura ? 2 : 0) -
          (corpseGuildNearPin ? 1 : 0);
        if (twoD6() + coolBonus >= target.stats.cl) {
          resistedPin = true;
          traitNotes.push('Nerves of Steel (stayed Standing!)');
        }
      } else if (target.houseId === 'spyrers' && d6() >= 4) {
        resistedPin = true;
        traitNotes.push('Hunting Rig resisted Pin');
      }
      if (!resistedPin) {
        newCondition = 'pinned';
      }
    }
    if (
      attacker.bruteVariantId === 'sanctioner' &&
      target.houseId !== 'goliath' &&
      target.venatorLegacy !== 'goliath' &&
      !hasSkill(target, 'iron_jaw') &&
      !hasWargear(target, 'web_solvent')
    ) {
      newConcussed = true;
      traitNotes.push('Sanctioner Riot Protocol (Concussed -1 AP)');
    }

    const critBonusDmg = !isTemplate && hitRoll === 6 && hasSkill(attacker, 'marksman') ? 1 : 0;
    const precisionBypass = !isTemplate && hitRoll === 6 && hasSkill(attacker, 'precision_shot');
    if (critBonusDmg > 0) traitNotes.push('Marksman Crit (+1 Dmg)');
    if (precisionBypass) traitNotes.push('Precision Shot (Bypassed Armor!)');

    const baseDmg = weapon.damage + critBonusDmg;
    const perHitDamage =
      hasSkill(target, 'true_grit') ||
      target.bruteVariantId === 'genestealer_aberrant' ||
      hasGeneSmithUpgrade(target, 'scarred_veteran')
        ? Math.max(1, baseDmg - 1)
        : baseDmg;

    if (isWeb) {
      // Web bypasses armor saves & wounds: wound roll cocoons target in Webbed silk!
      const wRoll = d6();
      const webHit = wRoll >= shot.woundNeed;
      shootWoundDice.push({
        kind: 'd6',
        value: wRoll,
        target: shot.woundNeed,
        outcome: webHit ? 'success' : 'fail',
        note: 'Web',
      });
      rollSummary += ` · Web ${wRoll}/${shot.woundNeed}+`;
      if (webHit) {
        if (target.webbed || target.condition === 'seriously_injured') {
          newWounds = 0;
          newCondition = 'out_of_action';
          newWebbed = false;
          killed = true;
          traitNotes.push('Web Suffocation (OOA!)');
        } else {
          newWebbed = true;
          webTriggered = true;
          newCondition = 'pinned';
          traitNotes.push('WEBBED (Immobilized in silk cocoon!)');
        }
      } else {
        traitNotes.push('Shrugged off Webbing');
      }
    } else if (!isFlash && !(isInsane && weapon.strength === 0)) {
      for (let h = 0; h < numHits; h++) {
        const autoWound = isShock && !isTemplate && hitRoll === 6 && h === 0;
        const wRoll = autoWound ? 6 : d6();
        const wounded = autoWound || wRoll >= shot.woundNeed;
        shootWoundDice.push({
          kind: 'd6',
          value: wRoll,
          target: shot.woundNeed,
          outcome: autoWound ? 'crit' : wounded ? 'success' : 'fail',
          symbol: autoWound ? 'auto' : undefined,
        });
        rollSummary += autoWound ? ' · Shock Auto-Wnd' : ` · Wnd ${wRoll}/${shot.woundNeed}+`;
        if (wounded) {
          const attackerAllianceShot =
            attacker.team === 'player' ? state.playerGuildAlliance : state.enemyGuildAlliance;
          const coldTradersNat6Ap =
            !isTemplate && hitRoll === 6 && attackerAllianceShot === 'cold_traders' ? 1 : 0;
          if (coldTradersNat6Ap > 0 && h === 0) {
            traitNotes.push('Cold Traders Archeotech (-1 AP on Nat 6!)');
          }
          const effSaveNeed =
            precisionBypass && h === 0 ? 7 : Math.min(7, shot.saveNeed + coldTradersNat6Ap);
          if (effSaveNeed <= 6) {
            const svRoll = d6();
            const saved = svRoll >= effSaveNeed;
            shootSaveDice.push({
              kind: 'd6',
              value: svRoll,
              target: effSaveNeed,
              outcome: saved ? 'success' : 'fail',
            });
            rollSummary += ` · Sv ${svRoll}/${effSaveNeed}+`;
            if (!saved) {
              totalUnsaved += perHitDamage;
            } else {
              savedAny = true;
              savesMadeCount++;
              if (
                hasWargear(target, 'conversion_field') &&
                shot.distance <= 3.2 &&
                attacker.houseId !== 'goliath' &&
                attacker.venatorLegacy !== 'goliath'
              ) {
                attackerSelfConcussed = true;
                traitNotes.push('Conversion Field flash Concussed shooter!');
              } else if (hasWargear(target, 'displacer_field') && !knockbackTriggered) {
                const shiftDirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
                for (const [dx, dz] of shiftDirs) {
                  const st = getTile(state.arena, newX + dx, newZ + dz);
                  if (
                    st &&
                    st.type !== 'blocked' &&
                    st.type !== 'sump' &&
                    getEffectiveTileElevation(state, st) === newElev &&
                    !isTileOccupied(state.fighters, st.x, st.z, target.id, newElev)
                  ) {
                    newX = st.x;
                    newZ = st.z;
                    traitNotes.push('Displacer Field teleported target 1 tile!');
                    break;
                  }
                }
              }
            }
          } else {
            totalUnsaved += perHitDamage;
          }
        }
      }
    }

    // Flash trait: Initiative test or Blinded & loses Ready marker (Photo-Goggles immune!)
    if (isFlash && newCondition !== 'out_of_action') {
      if (hasWargear(target, 'photo_goggles')) {
        traitNotes.push('Photo-Goggles blocked Flash!');
      } else {
        const iRoll = d6();
        rollSummary += ` · Flash I ${iRoll}/${target.stats.i}+`;
        if (iRoll < target.stats.i) {
          newBlind = true;
          flashTriggered = true;
          targetBlindLostReady = true;
          strippedOverwatch = true;
          traitNotes.push('BLINDED (Lost Ready marker!)');
        } else {
          traitNotes.push('Resisted Flash');
        }
      }
    }

    // Insane trait: Cool test or afflicted with Insanity!
    if (isInsane && newCondition !== 'out_of_action') {
      const targetAllianceIns = target.team === 'player' ? state.playerGuildAlliance : state.enemyGuildAlliance;
      const coolBonus =
        (target.houseId === 'orlock' || target.venatorLegacy === 'orlock' ? 2 : 0) +
        (targetAllianceIns === 'house_koiron' ? 2 : 0);
      const clRoll = twoD6() + coolBonus;
      rollSummary += ` · Insanity Cl ${clRoll}/${target.stats.cl}+`;
      if (clRoll < target.stats.cl) {
        newInsane = true;
        insaneTriggered = true;
        traitNotes.push('INSANE (D6 Madness next turn!)');
      } else {
        traitNotes.push('Resisted Scare Gas');
      }
    }

    // Orlock One-in-a-Million Lucky: negates 1 unsaved hit once per battle on 4+!
    let luckyTriggered = false;
    if (totalUnsaved > 0 && target.legendaryName === 'lucky' && !target.luckyUsed) {
      luckyTriggered = true;
      if (d6() >= 4) {
        totalUnsaved = Math.max(0, totalUnsaved - perHitDamage);
        savedAny = true;
        savesMadeCount++;
        traitNotes.push('One-in-a-Million Lucky negated wound!');
      }
    }

    // Van Saar Rad-Phage & Rad Rounds: on 4+ after any hit, inflicts an extra Flesh Wound (-1 Toughness)!
    if (isRadPhage && d6() >= 4) {
      newFleshWounds += 1;
      traitNotes.push('Rad-Phage (+1 Flesh Wound!)');
      if (target.stats.t - newFleshWounds <= 0) {
        newWounds = 0;
        newCondition = 'out_of_action';
        killed = true;
      }
    }

    if (isMelta && shot.rangeBand === 'Short' && totalUnsaved > 0) {
      meltaAutoOoa = true;
      traitNotes.push('MELTA Short Range — Instant OOA!');
    }

    // Knockback (Squats, Ogryns, Heavy Brutes are immune to Knockback!) — including TOXIC SUMP HAZARD!
    const targetKnockbackImmune =
      target.houseId === 'squats' ||
      target.venatorLegacy === 'squats' ||
      target.abhumanLineage === 'squat' ||
      target.abhumanLineage === 'ogryn' ||
      target.bruteVariantId === 'ambot' ||
      target.bruteVariantId === 'servitor_ogryn' ||
      target.bruteVariantId === 'zerker' ||
      target.bruteVariantId === 'exo_driller' ||
      target.bruteVariantId === 'orlock_lugger' ||
      target.bruteVariantId === 'outcast_mutated_ogryn' ||
      hasGeneSmithUpgrade(target, 'over_developed_musculature');
    const hasFallSafety =
      hasSkill(target, 'catfall') || hasWargear(target, 'drop_rig') || hasWargear(target, 'grav_chute');
    if (isKnockback && newCondition !== 'out_of_action' && !targetKnockbackImmune) {
      const kLen = Math.max(0.01, tileDistance(attacker.x, attacker.z, target.x, target.z));
      const kx = Math.max(0, Math.min(state.arena.width - 1, snapQuarterCoord(target.x + (target.x - attacker.x) / kLen)));
      const kz = Math.max(0, Math.min(state.arena.depth - 1, snapQuarterCoord(target.z + (target.z - attacker.z) / kLen)));
      const kTile = getTile(state.arena, kx, kz);
      if (kTile && kTile.type === 'sump') {
        knockbackTriggered = true;
        const sumpRoll = d6();
        if (sumpRoll === 6) {
          newWounds = 0;
          newCondition = 'out_of_action';
          killed = true;
          traitNotes.push('KNOCKED INTO TOXIC SUMP — Dissolved OOA!');
        } else {
          if (d6() >= woundTargetRoll(4, Math.max(1, target.stats.t - newFleshWounds))) {
            totalUnsaved += 1;
          }
          traitNotes.push('Knocked into Toxic Sump (S4 acid burn, scrambled back to edge!)');
        }
      } else if (
        kTile &&
        kTile.type !== 'blocked' &&
        !(kTile.propType === 'doorway' && isDoorClosed(state, kx, kz)) &&
        !isTileOccupied(state.fighters, kx, kz, target.id, getEffectiveTileElevation(state, kTile)) &&
        getEffectiveTileElevation(state, kTile) <= target.elevation &&
        isSubPointClearOfWalls(state, kx, kz, kTile, getEffectiveTileElevation(state, kTile))
      ) {
        const kElev = getEffectiveTileElevation(state, kTile);
        newX = kx;
        newZ = kz;
        knockbackTriggered = true;
        if (kElev < target.elevation) {
          const drop = target.elevation - kElev;
          newElev = kElev;
          const fallDmg = hasFallSafety ? 0 : drop;
          totalUnsaved += fallDmg;
          traitNotes.push(
            hasFallSafety
              ? `Dropped safely (-${drop}L, Catfall/Chute!)`
              : `Knocked off ledge (-${drop}L, +${drop} fall dmg)`
          );
        } else {
          traitNotes.push('Knocked back 1"');
        }
      } else if (
        !kTile ||
        kTile.type === 'blocked' ||
        (kTile.propType === 'doorway' && isDoorClosed(state, kx, kz)) ||
        !isSubPointClearOfWalls(state, kx, kz, kTile, getEffectiveTileElevation(state, kTile))
      ) {
        knockbackTriggered = true;
        wallSlamTriggered = true;
        if (newCondition === 'standing') newCondition = 'pinned';
        if (target.stats.sv <= 6 && d6() >= target.stats.sv) {
          savedAny = true;
          savesMadeCount++;
          traitNotes.push('WALL SLAM! (Armor saved impact)');
        } else {
          totalUnsaved += 1;
          traitNotes.push('WALL SLAM! (+1 Bonus Damage)');
        }
      }
    }

    // Drag trait (Harpoon Launcher): pulls hooked target 1-2 tiles directly toward the shooter!
    if (isDrag && newCondition !== 'out_of_action' && !targetKnockbackImmune) {
      const dLen = Math.max(0.01, tileDistance(attacker.x, attacker.z, newX, newZ));
      if (dLen > 1.35) {
        const pullSteps = dLen > 2.4 ? 2 : 1;
        for (let ps = 1; ps <= pullSteps; ps++) {
          const px = Math.max(0, Math.min(state.arena.width - 1, snapQuarterCoord(newX + (attacker.x - newX) / dLen)));
          const pz = Math.max(0, Math.min(state.arena.depth - 1, snapQuarterCoord(newZ + (attacker.z - newZ) / dLen)));
          const pTile = getTile(state.arena, px, pz);
          if (
            pTile &&
            pTile.type !== 'blocked' &&
            pTile.type !== 'sump' &&
            !(pTile.propType === 'doorway' && isDoorClosed(state, px, pz)) &&
            !isTileOccupied(state.fighters, px, pz, target.id, getEffectiveTileElevation(state, pTile)) &&
            isSubPointClearOfWalls(state, px, pz, pTile, getEffectiveTileElevation(state, pTile))
          ) {
            newX = px;
            newZ = pz;
            newElev = getEffectiveTileElevation(state, pTile);
            dragTriggered = true;
          } else {
            break;
          }
        }
        if (dragTriggered) {
          traitNotes.push('DRAGGED closer by Harpoon!');
        }
      }
    }

    // Falling Off Ledges when Pinned on elevated platform adjacent to a drop edge!
    if (
      !knockbackTriggered &&
      newElev > 0 &&
      newCondition === 'pinned' &&
      target.condition === 'standing'
    ) {
      const dropDirs = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
      const dropTile = dropDirs
        .map(([dx, dz]) => getTile(state.arena, newX + dx, newZ + dz))
        .find(
          (dt) =>
            dt &&
            getEffectiveTileElevation(state, dt) < newElev &&
            dt.type !== 'blocked' &&
            dt.type !== 'sump' &&
            !isTileOccupied(state.fighters, dt.x, dt.z, target.id)
        );
      if (dropTile) {
        const initRoll = d6();
        if (initRoll < target.stats.i) {
          const dElev = getEffectiveTileElevation(state, dropTile);
          const drop = newElev - dElev;
          newX = dropTile.x;
          newZ = dropTile.z;
          newElev = dElev;
          const fallDmg = hasFallSafety ? 0 : drop;
          totalUnsaved += fallDmg;
          traitNotes.push(
            hasFallSafety
              ? `Slipped off ledge — landed safely (Catfall/Chute!)`
              : `Fell off ledge (I ${initRoll}/${target.stats.i}+ · +${drop} fall dmg)`
          );
        }
      }
    }

    // Blaze ignite check (Cawdor Articles of Faith & House Ko'iron ignite on 3+!)
    const attackerAllianceBlaze =
      attacker.team === 'player' ? state.playerGuildAlliance : state.enemyGuildAlliance;
    if (isBlaze && !newOnFire) {
      const blazeNeed = attacker.houseId === 'cawdor' || attackerAllianceBlaze === 'house_koiron' ? 3 : 4;
      if (d6() >= blazeNeed) {
        newOnFire = true;
        blazeTriggered = true;
        traitNotes.push('IGNITED (Blaze)');
      }
    }

    // Concussion (Goliath, Goliath Venator Legacy, Cranial Cyber, Iron Jaw & Web Solvent ignore Concussion!)
    if (
      isConcussion &&
      target.houseId !== 'goliath' &&
      target.venatorLegacy !== 'goliath' &&
      !hasBionic(target, 'cranial_cyber') &&
      !hasSkill(target, 'iron_jaw') &&
      !hasWargear(target, 'web_solvent')
    ) {
      newConcussed = true;
      traitNotes.push('Concussed (-1 AP next turn)');
    }
    if (luckyTriggered) {
      // flag handled in target state update below
    }

    if (meltaAutoOoa) {
      newWounds = 0;
      newCondition = 'out_of_action';
      newOnFire = false;
      killed = true;
      outcomeText = `MELTA VAPORIZED! ${target.name} taken Out of Action!`;
    } else if (totalUnsaved > 0) {
      newWounds = Math.max(0, newWounds - totalUnsaved);
      if (newWounds === 0 && hasWargear(target, 'bio_booster') && !target.bioBoosterUsed) {
        bioBoosterUsedNow = true;
        newWounds = 1;
        traitNotes.push('Bio-Booster triggered! Stabilized at 1W!');
        outcomeText = `Bio-Booster saved ${target.name} from collapse (1W left)!`;
      } else if (newWounds === 0) {
        const nearbyMedicae = state.fighters.some(
          (m) =>
            m.team === target.team &&
            m.condition === 'standing' &&
            (hasSkill(m, 'medicae') || hasWargear(m, 'medicae_kit')) &&
            tileDistance(m.x, m.z, target.x, target.z) <= 2.25
        );
        const targetPatronShoot = target.team === 'player' ? state.playerChaosPatron : state.enemyChaosPatron;
        const targetRitualShoot =
          target.team === 'player' ? state.playerDarkRitualActive : state.enemyDarkRitualActive;
        const nurgleShootResil =
          targetRitualShoot && targetPatronShoot === 'nurgle' && target.houseId === 'chaos_helot' ? 1 : 0;
        const injMod =
          (weapon.traits.includes('Sever') ? 1 : 0) -
          (target.houseId === 'goliath' || target.venatorLegacy === 'goliath' ? 1 : 0) -
          (hasSkill(target, 'true_grit') ||
          target.bruteVariantId === 'genestealer_aberrant' ||
          hasGeneSmithUpgrade(target, 'scarred_veteran')
            ? 1
            : 0) +
          (hasGeneSmithUpgrade(target, 'terminal_biology') ? 1 : 0) -
          (hasBionic(target, 'bionic_heart') ? 1 : 0) -
          (nearbyMedicae ? 1 : 0) -
          (target.chemElixir === 'night_night' ? 1 : 0) -
          nurgleShootResil;
        const injRoll = Math.max(1, d6() + injMod);
        if (injRoll >= 5 || target.condition === 'seriously_injured') {
          newCondition = 'out_of_action';
          newOnFire = false;
          killed = true;
          shootInjuryDice.push({ kind: 'injury', value: Math.min(6, injRoll), outcome: 'crit', symbol: 'ooa' });
          outcomeText = `OUT OF ACTION! (${weapon.name} dealt ${totalUnsaved} damage)`;
        } else if (injRoll >= 3) {
          newCondition = 'seriously_injured';
          shootInjuryDice.push({ kind: 'injury', value: Math.min(6, injRoll), outcome: 'success', symbol: 'serious' });
          outcomeText = `Seriously Injured! (${weapon.name})`;
        } else if (isPulverise && d6() >= 4) {
          newCondition = 'seriously_injured';
          shootInjuryDice.push({ kind: 'injury', value: Math.min(6, injRoll), outcome: 'success', symbol: 'serious', note: 'Pulverise' });
          traitNotes.push('Pulverise upgraded Flesh Wound -> Serious Injury!');
          outcomeText = `Pulverised into Serious Injury! (${weapon.name})`;
        } else {
          newFleshWounds += 1;
          shootInjuryDice.push({ kind: 'injury', value: Math.min(6, injRoll), outcome: 'neutral', symbol: 'flesh' });
          if (target.stats.t - newFleshWounds <= 0) {
            newCondition = 'out_of_action';
            newOnFire = false;
            killed = true;
            outcomeText = `Flesh Wound reduced Toughness to 0 — OUT OF ACTION!`;
          } else {
            newWounds = 1;
            outcomeText = `Flesh Wound (-1 Toughness)${resistedPin ? '' : ' and Pinned'}!`;
          }
        }
        rollSummary += ` · Inj ${injRoll}`;
      } else {
        outcomeText = `Dealt ${totalUnsaved} damage${resistedPin ? '' : ' & Pinned'} (${newWounds}W left).`;
      }
    } else if (webTriggered) {
      outcomeText = `${target.name} was ensnared in Webbing!`;
    } else if (flashTriggered) {
      outcomeText = `${target.name} was Blinded by Photon Flash!`;
    } else if (insaneTriggered) {
      outcomeText = `${target.name} succumbed to Insanity!`;
    } else {
      outcomeText = savedAny
        ? `${resistedPin ? 'Hit' : 'Pinned'} ${target.name} (Armor saved the hit).`
        : `${resistedPin ? 'Hit' : 'Pinned'} ${target.name} (shot glanced off).`;
    }
  }

  // Blast (including scattered Blasts!), Template splash, and Impale piercing hits
  const splashAffected = new Map<
    string,
    {
      wounds: number;
      cond: SkirmishFighter['condition'];
      onFire: boolean;
      concussed: boolean;
      webbed: boolean;
      blind: boolean;
      insane: boolean;
      lostReady: boolean;
      killed: boolean;
      dmgDealt: number;
      saved: number;
    }
  >();
  const secondaryPoints: { x: number; y: number; z: number }[] = [];
  let extraKills = 0;
  let splashTotalWounds = 0;

  if ((numHits > 0 && (isBlast || isTemplate)) || blastScattered) {
    const splashCandidates = state.fighters.filter(
      (f) =>
        (blastScattered || f.id !== target.id) &&
        f.id !== attacker.id &&
        f.condition !== 'out_of_action' &&
        tileDistance(f.x, f.z, blastCenterX, blastCenterZ) <= 1.55 &&
        Math.abs(f.elevation - blastCenterElev) <= 1 &&
        (!isTemplate || f.team !== attacker.team)
    );
    const splashed = isTemplate ? splashCandidates.slice(0, 2) : splashCandidates;
    for (const sf of splashed) {
      secondaryPoints.push({ x: sf.x, y: sf.elevation, z: sf.z });
      let sCond = sf.condition === 'standing' ? ('pinned' as const) : sf.condition;
      let sWounds = sf.currentWounds;
      const splashAlliance = attacker.team === 'player' ? state.playerGuildAlliance : state.enemyGuildAlliance;
      const blazeNeed = attacker.houseId === 'cawdor' || splashAlliance === 'house_koiron' ? 3 : 4;
      let sFire = Boolean(sf.onFire) || (isBlaze && d6() >= blazeNeed);
      const sConc =
        Boolean(sf.concussed) ||
        (isConcussion &&
          sf.houseId !== 'goliath' &&
          sf.venatorLegacy !== 'goliath' &&
          !hasSkill(sf, 'iron_jaw') &&
          !hasWargear(sf, 'web_solvent'));
      let sWeb = Boolean(sf.webbed);
      let sBlind = Boolean(sf.blind);
      let sInsane = Boolean(sf.insane);
      let sLostReady = false;
      let sKilled = false;
      let sDmgDealt = 0;
      let sSaved = 0;

      if (isWeb) {
        const sEffT = Math.max(1, sf.stats.t - sf.fleshWounds);
        if (d6() >= woundTargetRoll(weapon.strength, sEffT)) {
          sWeb = true;
          sCond = 'pinned';
          webTriggered = true;
        }
      } else if (isFlash) {
        if (!hasWargear(sf, 'photo_goggles') && d6() < sf.stats.i) {
          sBlind = true;
          sLostReady = true;
          flashTriggered = true;
        }
      } else if (isInsane) {
        const cBonus = sf.houseId === 'orlock' ? 2 : 0;
        if (twoD6() + cBonus < sf.stats.cl) {
          sInsane = true;
          insaneTriggered = true;
        }
      } else {
        const sRespBonus =
          (isGas && hasWargear(sf, 'respirator') ? 2 : 0) +
          (isGas && hasWargear(sf, 'filter_plugs') ? 1 : 0);
        const sEffT = Math.max(1, sf.stats.t - sf.fleshWounds + sRespBonus);
        const sWndNeed =
          weapon.traits.includes('Toxin') || isGas
            ? Math.max(2, Math.max(3, sEffT) - (attacker.houseId === 'escher' ? 1 : 0))
            : woundTargetRoll(weapon.strength, sEffT);
        if (d6() >= sWndNeed) {
          let sSvNeed = isGas ? 7 : sf.stats.sv - weapon.ap - (hasSkill(sf, 'muscle_ironman') && isBlast ? 1 : 0);
          if (!isGas && (hasWargear(sf, 'conversion_field') || hasWargear(sf, 'displacer_field'))) {
            sSvNeed = Math.min(sSvNeed, 4);
          } else if (!isGas && hasWargear(sf, 'refractor_field')) {
            sSvNeed = Math.min(sSvNeed, 5);
          }
          if (sSvNeed > 6 || d6() < sSvNeed) {
            const sDmg =
              hasSkill(sf, 'true_grit') || hasGeneSmithUpgrade(sf, 'scarred_veteran')
                ? Math.max(1, weapon.damage - 1)
                : weapon.damage;
            sDmgDealt = sDmg;
            if (sf.team !== attacker.team) splashTotalWounds += sDmg;
            sWounds = Math.max(0, sWounds - sDmg);
            if (sWounds === 0) {
              if (d6() >= 5 || sf.condition === 'seriously_injured') {
                sCond = 'out_of_action';
                sFire = false;
                sKilled = true;
                if (sf.team !== attacker.team) extraKills++;
              } else {
                sCond = 'seriously_injured';
              }
            }
          } else {
            sSaved = 1;
          }
        }
      }
      splashAffected.set(sf.id, {
        wounds: sWounds,
        cond: sCond,
        onFire: sFire,
        concussed: sConc,
        webbed: sWeb,
        blind: sBlind,
        insane: sInsane,
        lostReady: sLostReady,
        killed: sKilled,
        dmgDealt: sDmgDealt,
        saved: sSaved,
      });
    }
    if (splashed.length > 0) {
      traitNotes.push(
        blastScattered
          ? `Scattered blast caught ${splashed.length} fighter${splashed.length > 1 ? 's' : ''}!`
          : `Splash hit ${splashed.length} nearby fighter${splashed.length > 1 ? 's' : ''}`
      );
    }
  }

  // Impale trait: unsaved hit pierces straight through target into a fighter standing behind them on the shot line!
  if (isImpale && totalUnsaved > 0) {
    const dirLen = Math.max(0.01, tileDistance(attacker.x, attacker.z, target.x, target.z));
    const ux = (target.x - attacker.x) / dirLen;
    const uz = (target.z - attacker.z) / dirLen;
    const behind = state.fighters
      .filter((f) => {
        if (f.id === target.id || f.id === attacker.id || f.condition === 'out_of_action') return false;
        if (Math.abs(f.elevation - target.elevation) > 0.5) return false;
        const bx = f.x - target.x;
        const bz = f.z - target.z;
        const bDist = Math.hypot(bx, bz);
        if (bDist < 0.4 || bDist > 3.2) return false;
        const dot = (bx * ux + bz * uz) / bDist;
        return dot >= 0.85;
      })
      .sort((a, b) => tileDistance(target.x, target.z, a.x, a.z) - tileDistance(target.x, target.z, b.x, b.z))[0];

    if (behind) {
      secondaryPoints.push({ x: behind.x, y: behind.elevation, z: behind.z });
      let bCond = behind.condition === 'standing' ? ('pinned' as const) : behind.condition;
      let bWounds = behind.currentWounds;
      let bKilled = false;
      let bDmg = 0;
      let bSaved = 0;
      const bEffT = Math.max(1, behind.stats.t - behind.fleshWounds);
      if (d6() >= woundTargetRoll(weapon.strength, bEffT)) {
        const bSvNeed = Math.max(2, behind.stats.sv - weapon.ap);
        if (bSvNeed > 6 || d6() < bSvNeed) {
          bDmg = weapon.damage;
          if (behind.team !== attacker.team) splashTotalWounds += bDmg;
          bWounds = Math.max(0, bWounds - bDmg);
          if (bWounds === 0) {
            if (d6() >= 5 || behind.condition === 'seriously_injured') {
              bCond = 'out_of_action';
              bKilled = true;
              if (behind.team !== attacker.team) extraKills++;
            } else {
              bCond = 'seriously_injured';
            }
          }
        } else {
          bSaved = 1;
        }
      }
      splashAffected.set(behind.id, {
        wounds: bWounds,
        cond: bCond,
        onFire: Boolean(behind.onFire),
        concussed: Boolean(behind.concussed),
        webbed: Boolean(behind.webbed),
        blind: Boolean(behind.blind),
        insane: Boolean(behind.insane),
        lostReady: false,
        killed: bKilled,
        dmgDealt: bDmg,
        saved: bSaved,
      });
      traitNotes.push(`IMPALE pierced through into ${behind.name}!`);
    }
  }

  const usedLimitedAttachments: WeaponAttachmentId[] = [];
  if (hasAttachment(attacker, 'dumdum_rounds') && (weapon.category === 'Pistol' || weapon.visualType === 'stub')) {
    usedLimitedAttachments.push('dumdum_rounds');
  }
  if (hasAttachment(attacker, 'hotshot_las_pack') && weapon.visualType === 'las') {
    usedLimitedAttachments.push('hotshot_las_pack');
  }
  if (hasAttachment(attacker, 'executioner_ammo') && (weapon.id.includes('shotgun') || weapon.id.includes('bolt'))) {
    usedLimitedAttachments.push('executioner_ammo');
  }
  if (hasAttachment(attacker, 'inferno_ammo')) {
    usedLimitedAttachments.push('inferno_ammo');
  }
  if (hasAttachment(attacker, 'rad_rounds')) {
    usedLimitedAttachments.push('rad_rounds');
  }
  const newlyDepletedLimited = ammoFailed ? usedLimitedAttachments : [];

  if (traitNotes.length > 0) {
    outcomeText += ` ${traitNotes.join(' · ')}.`;
  }
  if (isSingleShot) {
    outcomeText += ` ${weapon.name} expended (Single Shot)!`;
  } else if (ammoFailed) {
    outcomeText += ` ${weapon.name} jammed (Out of Ammo)!`;
  }
  if (newlyDepletedLimited.length > 0) {
    outcomeText += ` Limited special ammo depleted!`;
  }

  // Blast hitting a Fragile Catwalk has a 1-2/6 chance to collapse it immediately!
  let nextCollapsedTiles = state.collapsedTiles || [];
  const landedTile = getTile(state.arena, newX, newZ);
  if (
    numHits > 0 &&
    isBlast &&
    landedTile?.fragile &&
    newElev > 0 &&
    !nextCollapsedTiles.includes(`${newX},${newZ}`) &&
    d6() <= 2
  ) {
    nextCollapsedTiles = [...nextCollapsedTiles, `${newX},${newZ}`];
    newElev = 0;
    if (newCondition === 'standing') newCondition = 'pinned';
    outcomeText += ' Blast collapsed the fragile catwalk!';
  }

  const totalKillCount = (killed ? 1 : 0) + extraKills;
  const spyrerHeal = attacker.houseId === 'spyrers' && totalKillCount > 0 ? 1 : 0;
  const spireRefundAp =
    totalKillCount > 0 &&
    hasSkill(attacker, 'spire_hunting_instinct') &&
    !attacker.spireKillApUsed &&
    !isOverwatchShot
      ? 1
      : 0;
  const mentorAura = state.fighters.some(
    (m) =>
      m.id !== attacker.id &&
      m.team === attacker.team &&
      m.condition === 'standing' &&
      hasSkill(m, 'mentor') &&
      tileDistance(m.x, m.z, attacker.x, attacker.z) <= 4.15
  );
  const apSpent = isOverwatchShot ? 1 : shot.apCost;
  const remaining = Math.max(0, attacker.actionsRemaining - apSpent + spireRefundAp);
  const scavBonusCr =
    totalKillCount > 0 && hasSkill(attacker, 'underhive_scavenger_king') ? totalKillCount * 15 : 0;

  const totalShotWounds = (meltaAutoOoa ? Math.max(1, target.currentWounds) : totalUnsaved) + splashTotalWounds;
  const shootKillEvents: Omit<BattleKillEvent, 'id'>[] = [];
  if (killed) {
    shootKillEvents.push({
      round: state.round,
      killerId: attacker.id,
      killerName: attacker.name,
      killerTeam: attacker.team,
      killerHouseId: attacker.houseId,
      victimId: target.id,
      victimName: target.name,
      victimTeam: target.team,
      victimHouseId: target.houseId,
      weaponName: weapon.name,
      method: isBlast ? 'blast' : 'ranged',
    });
  }
  for (const [sfId, sp] of splashAffected.entries()) {
    if (sp.killed) {
      const vf = state.fighters.find((x) => x.id === sfId);
      if (vf) {
        shootKillEvents.push({
          round: state.round,
          killerId: attacker.id,
          killerName: attacker.name,
          killerTeam: attacker.team,
          killerHouseId: attacker.houseId,
          victimId: vf.id,
          victimName: vf.name,
          victimTeam: vf.team,
          victimHouseId: vf.houseId,
          weaponName: weapon.name,
          method: isBlast ? 'blast' : 'ranged',
        });
      }
    }
  }

  const vendettaKillXp = killed && activeVendetta ? 1 : 0;
  if (vendettaKillXp > 0) {
    traitNotes.push('Vendetta Settled (+1 XP!)');
  }

  const fighters = state.fighters.map((f) => {
    if (f.id === attackerId) {
      const baseXpGain = (killed ? 2 : numHits > 0 ? 1 : 0) + extraKills * 2;
      const bonusXp = (baseXpGain > 0 && mentorAura ? 1 : 0) + vendettaKillXp;
      return {
        ...f,
        facing,
        aimed: false,
        blessedWrath: false,
        concussed: attackerSelfConcussed,
        arachnidUsed: f.arachnidUsed || arachnidClearedJam,
        spireKillApUsed: f.spireKillApUsed || spireRefundAp > 0,
        slaughterbornStacks:
          hasSkill(f, 'savagery_slaughterborn') && totalKillCount > 0
            ? Math.min(3, (f.slaughterbornStacks || 0) + totalKillCount)
            : f.slaughterbornStacks || 0,
        revealedThisRound: hasAttachment(f, 'gunshroud') ? f.revealedThisRound : true,
        currentWounds: Math.min(f.stats.w, attackerSelfWounds + spyrerHeal),
        condition: attackerSelfCond,
        actionsRemaining: attackerSelfCond === 'standing' ? remaining : 0,
        activated: attackerSelfCond !== 'standing' || remaining <= 0,
        outOfAmmoIds:
          ammoFailed && !isSingleShot
            ? Array.from(new Set([...f.outOfAmmoIds, ammoKey]))
            : f.outOfAmmoIds,
        spentSingleShotIds: isSingleShot
          ? Array.from(new Set([...(f.spentSingleShotIds || []), singleShotKey]))
          : f.spentSingleShotIds,
        depletedLimitedAttachments:
          newlyDepletedLimited.length > 0
            ? Array.from(new Set([...(f.depletedLimitedAttachments || []), ...newlyDepletedLimited]))
            : f.depletedLimitedAttachments,
        killsThisBattle: f.killsThisBattle + totalKillCount,
        xpEarnedThisBattle: f.xpEarnedThisBattle + baseXpGain + bonusXp,
        battleStats: addBattleStats(f, {
          shotsFired: 1,
          shotsHit: numHits > 0 ? 1 : 0,
          woundsDealt: totalShotWounds,
          rangedWounds: totalShotWounds,
          kills: totalKillCount,
        }),
      };
    }
    if (f.id === target.id && !blastScattered) {
      return {
        ...f,
        x: newX,
        z: newZ,
        elevation: newElev,
        currentWounds: newWounds,
        fleshWounds: newFleshWounds,
        condition: newCondition,
        onFire: newOnFire,
        concussed: newConcussed,
        webbed: newWebbed,
        blind: newBlind,
        insane: newInsane,
        activated: targetBlindLostReady ? true : f.activated,
        actionsRemaining: targetBlindLostReady ? 0 : f.actionsRemaining,
        onOverwatch: strippedOverwatch ? false : f.onOverwatch,
        unbreakableMirrorActive: mirrorConsumed ? false : f.unbreakableMirrorActive,
        ablativeUsed: f.ablativeUsed || ablativeUsedNow,
        bioBoosterUsed: f.bioBoosterUsed || bioBoosterUsedNow,
        familiarUsedThisRound: f.familiarUsedThisRound || familiarTriggered,
        luckyUsed:
          f.luckyUsed || (target.legendaryName === 'lucky' && traitNotes.some((n) => n.includes('Lucky'))),
        battleStats: addBattleStats(f, {
          savesMade: savesMadeCount,
          damageTaken: meltaAutoOoa ? Math.max(1, target.currentWounds) : totalUnsaved,
        }),
      };
    }
    if (strayVictimId && f.id === strayVictimId) {
      return {
        ...f,
        currentWounds: strayWounds,
        condition: strayCond,
      };
    }
    const sp = splashAffected.get(f.id);
    if (sp) {
      return {
        ...f,
        currentWounds: sp.wounds,
        condition: sp.cond,
        onFire: sp.onFire,
        concussed: sp.concussed,
        webbed: sp.webbed,
        blind: sp.blind,
        insane: sp.insane,
        activated: sp.lostReady ? true : f.activated,
        actionsRemaining: sp.lostReady ? 0 : f.actionsRemaining,
        onOverwatch: sp.lostReady ? false : f.onOverwatch,
        battleStats: addBattleStats(f, {
          savesMade: sp.saved,
          damageTaken: sp.dmgDealt,
        }),
      };
    }
    return f;
  });
  if (scavBonusCr > 0 && state.lootBonusCredits) {
    state.lootBonusCredits[attacker.team] = (state.lootBonusCredits[attacker.team] || 0) + scavBonusCr;
  }

  // Nerve Tests for friendly fighters within 3" of any fighter who just went Seriously Injured or Out of Action!
  const newlyFallen: SkirmishFighter[] = [];
  if (
    !blastScattered &&
    (newCondition === 'seriously_injured' || newCondition === 'out_of_action') &&
    target.condition !== 'seriously_injured' &&
    target.condition !== 'out_of_action'
  ) {
    newlyFallen.push(target);
  }
  for (const [sfId, sp] of splashAffected.entries()) {
    if (sp.cond === 'seriously_injured' || sp.cond === 'out_of_action') {
      const orig = state.fighters.find((x) => x.id === sfId);
      if (orig && orig.condition !== 'seriously_injured' && orig.condition !== 'out_of_action') {
        newlyFallen.push(orig);
      }
    }
  }
  const baseShootLogs = appendLog(state, {
    round: state.round,
    team: attacker.team,
    headline: `${isOverwatchShot ? 'OVERWATCH: ' : ''}${attacker.name} fired ${weapon.name} at ${target.name}`,
    detail: outcomeText,
    rolls: rollSummary,
  });
  const nerveRes = applyNerveTests(state, fighters, newlyFallen, baseShootLogs);

  const vfxLabel = killed
    ? meltaAutoOoa
      ? 'MELTA OOA!'
      : 'OUT OF ACTION!'
    : webTriggered
    ? 'WEBBED!'
    : flashTriggered
    ? 'BLINDED!'
    : insaneTriggered
    ? 'INSANE!'
    : blastScattered
    ? 'BLAST SCATTER!'
    : unstableBackfire
    ? 'OVERHEAT!'
    : numHits === 0
    ? strayVictimId
      ? 'STRAY SHOT!'
      : 'MISS'
    : totalUnsaved > 0
    ? `${isShock && hitRoll === 6 ? 'SHOCK ' : ''}-${totalUnsaved}W`
    : savedAny
    ? resistedPin
      ? 'SAVED'
      : 'SAVED · PINNED'
    : resistedPin
    ? 'STOOD FIRM'
    : 'PINNED';

  const vfxSubLabel = [
    isOverwatchShot ? 'OVERWATCH!' : null,
    isStrayDeflect && strayVictimName ? `HIT ${strayVictimName.toUpperCase()}` : null,
    gravitonZoneCreated ? 'GRAVITON WELL (2x MOVE)' : null,
    isGas ? 'GAS CLOUD' : null,
    isSeismic && numHits > 0 ? 'SEISMIC PIN!' : null,
    dragTriggered ? 'DRAGGED!' : null,
    blazeTriggered ? 'BLAZE!' : null,
    wallSlamTriggered ? 'WALL SLAM! +1D' : knockbackTriggered ? 'KNOCKBACK' : null,
    isConcussion && numHits > 0 && target.houseId !== 'goliath' && target.venatorLegacy !== 'goliath' ? 'CONCUSSED' : null,
    nerveRes.anyFailed ? 'NERVE FAILED!' : null,
    isSingleShot ? 'SINGLE SHOT SPENT' : ammoFailed ? 'JAMMED!' : null,
    numHits > 1 ? 'RAPID VOLLEY x2' : null,
    spyrerHeal ? 'RIG REGEN +1W' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const isFirstBloodShot =
    (state.killFeed?.length || 0) === 0 && (killed || extraKills > 0);
  const vfx: SkirmishVfxEvent = {
    id: `vfx_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    type: killed ? 'ooa' : isBlast || blastScattered ? 'explosion' : numHits === 0 && !isStrayDeflect ? 'miss' : 'shot',
    weaponVisual: weapon.visualType,
    attackerId: attacker.id,
    targetId: strayVictimId || target.id,
    from: { x: attacker.x, y: attacker.elevation, z: attacker.z },
    to: strayPoint
      ? strayPoint
      : blastScattered
      ? { x: blastCenterX, y: blastCenterElev, z: blastCenterZ }
      : { x: newX, y: newElev, z: newZ },
    color: isGraviton
      ? 0x818cf8
      : isStrayDeflect
      ? 0xf59e0b
      : isWeb
      ? 0x67e8f9
      : isFlash
      ? 0xfef08a
      : isInsane
      ? 0xd946ef
      : vfxColorForWeapon(weapon),
    label: vfxLabel,
    subLabel: vfxSubLabel || undefined,
    hitCount: numHits,
    damage: totalUnsaved,
    isCrit: killed || totalUnsaved >= 2 || (isShock && hitRoll === 6),
    isMiss: numHits === 0 && !blastScattered && !isStrayDeflect,
    isSaved: numHits > 0 && totalUnsaved === 0 && savedAny,
    isBlaze: blazeTriggered || isBlaze,
    isKnockback: knockbackTriggered,
    isBlast,
    isTemplate,
    isJammed: ammoFailed,
    isPinned: !killed && newCondition === 'pinned' && target.condition === 'standing',
    isFleshWound: !killed && newFleshWounds > target.fleshWounds,
    isSeriouslyInjured:
      !killed && newCondition === 'seriously_injured' && target.condition !== 'seriously_injured',
    isOverwatch: isOverwatchShot,
    isFirstBlood: isFirstBloodShot,
    isHighGround: numHits > 0 && attacker.elevation > target.elevation,
    isWeb: webTriggered || undefined,
    isFlash: flashTriggered || (isFlash && (numHits > 0 || blastScattered)) || undefined,
    isInsane: insaneTriggered || undefined,
    isDrag: dragTriggered || undefined,
    isScatter: blastScattered || undefined,
    scatterFrom,
    isNerveFail: nerveRes.anyFailed || undefined,
    isGraviton: Boolean(gravitonZoneCreated) || undefined,
    isStrayShot: isStrayDeflect || undefined,
    isWallSlam: wallSlamTriggered || undefined,
    weaponName: weapon.name,
    killerName: attacker.name,
    victimName: strayVictimName || target.name,
    secondaryPoints: secondaryPoints.length > 0 ? secondaryPoints : undefined,
  };

  const shootStages: DiceRollStage[] = [
    {
      id: 'hit',
      label: isTemplate ? 'Template' : 'To Hit',
      targetLabel: isTemplate ? 'Auto' : `${effectiveNeededRoll}+`,
      dice: [
        {
          kind: 'd6',
          value: hitRoll,
          target: effectiveNeededRoll,
          outcome: isTemplate
            ? 'success'
            : hitRoll === 6 && scoredHit
            ? 'crit'
            : scoredHit
            ? 'success'
            : 'fail',
          rerolledFrom: hitRerolledFrom,
          symbol: isTemplate ? 'auto' : undefined,
        },
      ],
    },
  ];
  if (rfRollVal !== null && rfNeedVal !== null) {
    const extraHit = rfRollVal >= rfNeedVal;
    shootStages.push({
      id: 'firepower',
      label: 'Rapid Fire',
      targetLabel: `${rfNeedVal}+`,
      dice: [
        {
          kind: 'firepower',
          value: rfRollVal,
          target: rfNeedVal,
          outcome: extraHit ? 'crit' : 'neutral',
          symbol: extraHit ? 'rf2' : undefined,
        },
      ],
    });
  }
  if (ammoRawRoll !== null) {
    shootStages.push({
      id: 'ammo',
      label: 'Ammo Check',
      targetLabel: `${ammoEffTarget}+`,
      dice: [
        {
          kind: 'ammo',
          value: ammoRawRoll,
          target: ammoEffTarget,
          outcome: ammoFailed ? 'jam' : 'success',
          symbol: ammoFailed ? 'ammo' : undefined,
        },
      ],
    });
  }
  if (shootWoundDice.length > 0) {
    shootStages.push({
      id: 'wound',
      label: isWeb ? 'Web' : 'To Wound',
      targetLabel: `${shot.woundNeed}+`,
      dice: shootWoundDice,
    });
  }
  if (shootSaveDice.length > 0) {
    shootStages.push({
      id: 'save',
      label: 'Armor Save',
      targetLabel: `${shot.saveNeed}+`,
      dice: shootSaveDice,
    });
  }
  if (shootInjuryDice.length > 0) {
    shootStages.push({
      id: 'injury',
      label: 'Injury',
      dice: shootInjuryDice,
    });
  }

  const shootDiceRoll: DiceRollBreakdown = {
    id: `dice_shot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: isOverwatchShot ? 'Overwatch Shot' : 'Ranged Attack',
    subtitle: `${weapon.name}${activeVendetta ? ' · Vendetta' : ''}`,
    team: attacker.team,
    attackerName: attacker.name,
    targetName: strayVictimName || target.name,
    weaponName: weapon.name,
    outcomeLabel: vfxLabel,
    outcomeTone: killed
      ? 'crit'
      : ammoFailed
      ? 'jam'
      : totalUnsaved > 0 || webTriggered || flashTriggered
      ? 'success'
      : numHits === 0
      ? 'fail'
      : 'neutral',
    stages: shootStages,
  };

  vfx.diceRoll = shootDiceRoll;

  const nextGravitonZones = gravitonZoneCreated
    ? [...(state.gravitonZones || []), gravitonZoneCreated]
    : state.gravitonZones || [];

  let nextState: SkirmishState = {
    ...state,
    fighters: nerveRes.fighters,
    collapsedTiles: nextCollapsedTiles,
    gravitonZones: nextGravitonZones,
    actionMode: 'select',
    lastVfx: vfx,
    lastDiceRoll: shootDiceRoll,
    killFeed: appendKillEvents(state, shootKillEvents),
    logs: nerveRes.logs,
  };

  // Stealth Alarm trigger: loud weapons (non-Silent / non-Gunshroud) or surviving target wakes all Sentries!
  if (nextState.stealthMode && !nextState.alarmRaised) {
    const isSilenced = isSilent || (hasAttachment(attacker, 'gunshroud') && !isBlast && !isTemplate);
    if (!isSilenced) {
      nextState = raiseStealthAlarm(nextState, `Gunfire (${weapon.name})`, {
        x: attacker.x,
        y: attacker.elevation,
        z: attacker.z,
      });
    } else if (!killed && !webTriggered && target.isSentry) {
      nextState = raiseStealthAlarm(nextState, `${target.name} survived silenced shot!`, {
        x: target.x,
        y: target.elevation,
        z: target.z,
      });
    }
  }

  return nextState;
}

export function executeShoot(
  state: SkirmishState,
  attackerId: string,
  targetId: string
): SkirmishState {
  const after = resolveShootCore(state, attackerId, targetId, false);
  return advanceTurnIfNeeded(after);
}

// --- MELEE: FIGHT (1 AP BASIC) & CHARGE (2 AP DOUBLE) ---

export function getBestMeleeWeapon(fighter: SkirmishFighter): Weapon {
  const usable = getFighterMeleeWeapons(fighter);
  if (fighter.selectedMeleeWeaponId) {
    const picked = usable.find((w) => w.id === fighter.selectedMeleeWeaponId);
    if (picked) return picked;
  }
  const selected = fighter.weapons.find((w) => w.id === fighter.selectedWeaponId);
  if (selected && (selected.category === 'Melee' || selected.traits.includes('Versatile'))) {
    return selected;
  }
  return (
    usable.find((w) => w.category === 'Melee') ||
    usable[0] ||
    WEAPON_CATALOG.fighting_knife
  );
}

export function getFightTargets(
  state: SkirmishState,
  attacker: SkirmishFighter
): { target: SkirmishFighter; isVersatileReach: boolean }[] {
  if (attacker.condition !== 'standing' || attacker.actionsRemaining < 1) return [];
  const meleeWeapon = getBestMeleeWeapon(attacker);
  const maxReach = meleeWeapon.traits.includes('Versatile') ? VERSATILE_MELEE_RANGE : MELEE_ENGAGE_RANGE;

  return state.fighters
    .filter((f) => {
      if (f.team === attacker.team || f.condition === 'out_of_action') return false;
      if (Math.abs(f.elevation - attacker.elevation) > 0) return false;
      const dist = tileDistance(f.x, f.z, attacker.x, attacker.z);
      return dist <= maxReach;
    })
    .map((target) => {
      const dist = tileDistance(target.x, target.z, attacker.x, attacker.z);
      return { target, isVersatileReach: dist > MELEE_ENGAGE_RANGE };
    });
}

export function getChargeTargets(state: SkirmishState, attacker: SkirmishFighter): {
  target: SkirmishFighter;
  landingTile: { x: number; z: number };
}[] {
  if (attacker.condition !== 'standing' || attacker.actionsRemaining < 2) return [];
  const extraCharge =
    2 +
    (attacker.houseId === 'corpsegrinder' ? 1 : 0) +
    (hasSkill(attacker, 'mighty_leap') ? 1 : 0) +
    (hasSkill(attacker, 'impetuous') ? 1 : 0) +
    (hasBionic(attacker, 'bionic_leg') ? 1 : 0);
  const reachable = getReachableTiles(state, attacker, extraCharge);
  const candidates: { x: number; z: number; cost: number }[] = [
    { x: attacker.x, z: attacker.z, cost: 0 },
    ...reachable.map((r) => ({ x: r.x, z: r.z, cost: r.cost })),
  ];

  const enemies = state.fighters.filter(
    (f) => f.team !== attacker.team && f.condition !== 'out_of_action'
  );

  const valid: { target: SkirmishFighter; landingTile: { x: number; z: number } }[] = [];

  for (const enemy of enemies) {
    let bestLanding: { x: number; z: number } | null = null;
    let bestScore = Infinity;
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      const distToEnemy = tileDistance(c.x, c.z, enemy.x, enemy.z);
      if (distToEnemy > MELEE_ENGAGE_RANGE || distToEnemy < BASE_CLEARANCE_RADIUS) continue;
      const landingTile = getTile(state.arena, c.x, c.z);
      if (!landingTile || getEffectiveTileElevation(state, landingTile) !== enemy.elevation) continue;
      // Prefer shortest charge path while landing tightly base-to-base
      const score = c.cost + distToEnemy * 0.25;
      if (score < bestScore) {
        bestScore = score;
        bestLanding = { x: c.x, z: c.z };
      }
    }
    if (bestLanding) {
      valid.push({ target: enemy, landingTile: bestLanding });
    }
  }

  return valid;
}

function resolveMeleeExchange(
  state: SkirmishState,
  attackerId: string,
  targetId: string,
  landingX: number,
  landingZ: number,
  isCharge: boolean,
  isVersatileReach: boolean
): SkirmishState {
  const attacker = state.fighters.find((f) => f.id === attackerId);
  const target = state.fighters.find((f) => f.id === targetId);
  const landTile = getTile(state.arena, landingX, landingZ);
  if (!attacker || !target || !landTile) return state;

  const isDisarmed = Boolean(attacker.disarmed);
  const meleeWeapon = getBestMeleeWeapon(attacker);
  const facing = Math.atan2(target.x - landingX, target.z - landingZ);

  // Dual-Wielding: +1 Attack if holding >= 2 usable Melee or Sidearm weapons (and not Disarmed)
  const closeCombatWeapons = getFighterMeleeWeapons(attacker);
  const dualWieldBonus = !isDisarmed && closeCombatWeapons.length >= 2 ? 1 : 0;
  const isSplitMelee =
    !isDisarmed &&
    !isVersatileReach &&
    attacker.meleeAttackMode === 'split' &&
    closeCombatWeapons.length >= 2;
  const secondaryMeleeWeapon = isSplitMelee
    ? closeCombatWeapons.find((w) => w.id !== meleeWeapon.id) || meleeWeapon
    : meleeWeapon;

  // Assists (+1 Hit per extra standing ally adjacent to target) & Interference (-1 Hit per extra standing enemy adjacent to attacker)
  const assistAllies = state.fighters.filter(
    (a) =>
      a.team === attacker.team &&
      a.id !== attacker.id &&
      a.condition === 'standing' &&
      a.elevation === target.elevation &&
      tileDistance(a.x, a.z, target.x, target.z) <= MELEE_ENGAGE_RANGE
  ).length;
  const interferenceEnemies = hasSkill(attacker, 'combat_master')
    ? 0
    : state.fighters.filter(
        (e) =>
          e.team !== attacker.team &&
          e.id !== target.id &&
          e.condition === 'standing' &&
          e.elevation === landTile.elevation &&
          tileDistance(e.x, e.z, landingX, landingZ) <= MELEE_ENGAGE_RANGE
      ).length;
  // Delaque From the Shadows (Round 1 Officers/Champions/Leaders: +1 Hit & Backstab!)
  const delaqueAmbush =
    state.round === 1 &&
    attacker.houseId === 'delaque' &&
    (attacker.role === 'Leader' || attacker.role === 'Champion' || attacker.role === 'Prospect');
  const attackerAllianceMelee = attacker.team === 'player' ? state.playerGuildAlliance : state.enemyGuildAlliance;
  const ulantiChargeBonus = isCharge && attackerAllianceMelee === 'house_ulanti' ? 1 : 0;
  const slaveChargeBonus = isCharge && attackerAllianceMelee === 'slave_guild' ? 1 : 0;
  const impetuousHitBonus = isCharge && hasSkill(attacker, 'impetuous') ? 1 : 0;
  const virtuosoHitBonus = hasSkill(attacker, 'finesse_combat_virtuoso') ? 1 : 0;
  const millisaurPenalty = target.exoticBeast === 'millisaurs' ? -1 : 0;

  // Fearsome / Corpse Harvester / Chaos Spawn Charge Terror check
  let fearsomePenalty = 0;
  if (
    isCharge &&
    (hasSkill(target, 'fearsome') ||
      target.bruteVariantId === 'corpse_harvester' ||
      target.bruteVariantId === 'chaos_spawn_brute')
  ) {
    if (twoD6() < attacker.stats.ld) {
      fearsomePenalty = -1;
    }
  }

  const wsMod = Math.max(
    -2,
    Math.min(
      2,
      assistAllies -
        interferenceEnemies +
        (delaqueAmbush ? 1 : 0) +
        ulantiChargeBonus +
        slaveChargeBonus +
        impetuousHitBonus +
        virtuosoHitBonus +
        millisaurPenalty +
        fearsomePenalty
    )
  );
  const neededWs = Math.min(6, Math.max(2, attacker.stats.ws - wsMod));

  const chargeBonus = isCharge ? (attacker.houseId === 'corpsegrinder' ? 2 : 1) : 0;
  const beastmanChargeBonus = isCharge && attacker.abhumanLineage === 'beastman' ? 1 : 0;
  const zerkerChargeBonus = isCharge && attacker.bruteVariantId === 'zerker' ? 1 : 0;
  const harvesterChargeBonus = isCharge && attacker.bruteVariantId === 'corpse_harvester' ? 1 : 0;
  const berserkerChargeBonus = isCharge && hasSkill(attacker, 'berserker') ? 1 : 0;
  const rainOfBlowsBonus = hasSkill(attacker, 'rain_of_blows') ? 1 : 0;
  const headbuttBonus = hasSkill(attacker, 'headbutt') ? 1 : 0;
  const arachniArmBonus = attacker.bruteVariantId === 'arachni_rig' ? 1 : 0;
  const quickenAtkBonus = attacker.quickenedActive || attacker.timeWarpActive ? 1 : 0;
  const warpStrAtkBonus = attacker.warpStrengthActive ? 1 : 0;
  const combatMasterBonus = hasSkill(attacker, 'combat_master') ? 1 : 0;
  const stimAtkBonus = attacker.stimmed ? 1 : 0;
  const petMeleeBonus =
    attacker.exoticBeast === 'phyrr_cat' ||
    attacker.exoticBeast === 'sumpkroc' ||
    attacker.exoticBeast === 'cyber_mastiff' ||
    attacker.exoticBeast === 'cyber_arachnid' ||
    attacker.exoticBeast === 'phelynx' ||
    attacker.exoticBeast === 'millisaurs' ||
    attacker.exoticBeast === 'giant_rat'
      ? 1
      : 0;
  const isPower = !isDisarmed && meleeWeapon.traits.includes('Power');
  const isPaired = !isDisarmed && meleeWeapon.traits.includes('Paired');
  const isEntangle = !isDisarmed && meleeWeapon.traits.includes('Entangle');
  const pairedChargeBonus = isCharge && isPaired ? attacker.stats.a : 0;
  const thirdArmBonus = attacker.thirdArm ? 1 : 0;
  const attacks = Math.max(
    1,
    attacker.stats.a +
      pairedChargeBonus +
      chargeBonus +
      beastmanChargeBonus +
      zerkerChargeBonus +
      harvesterChargeBonus +
      berserkerChargeBonus +
      rainOfBlowsBonus +
      headbuttBonus +
      arachniArmBonus +
      quickenAtkBonus +
      warpStrAtkBonus +
      combatMasterBonus +
      stimAtkBonus +
      dualWieldBonus +
      petMeleeBonus +
      thirdArmBonus +
      fearsomePenalty
  );

  const effectiveFleshWounds = hasSkill(target, 'muscle_ironman')
    ? Math.max(0, target.fleshWounds - 2)
    : target.fleshWounds;
  const ironJawBonus = hasSkill(target, 'iron_jaw') ? 1 : 0;
  const effectiveT =
    Math.max(1, target.stats.t - effectiveFleshWounds) + (target.ironArmActive ? 1 : 0) + ironJawBonus;
  const slagStrBonus =
    (attacker.role === 'Leader' || attacker.role === 'Champion') &&
    hasBoon(state, attacker.team, 'slag_furnace')
      ? 1
      : 0;
  const backstabSkillFlank =
    hasSkill(attacker, 'backstab') && (!isInFrontArc(target, landingX, landingZ) || assistAllies > 0);
  const isBackstab =
    (!isDisarmed && meleeWeapon.traits.includes('Backstab') && !isInFrontArc(target, landingX, landingZ)) ||
    backstabSkillFlank ||
    delaqueAmbush;
  const baseWeaponStr = isDisarmed ? attacker.stats.s : Math.max(attacker.stats.s, meleeWeapon.strength);
  const sumpkrocMinStr = attacker.exoticBeast === 'sumpkroc' ? Math.max(5, baseWeaponStr) : baseWeaponStr;
  const bionicArmBonus = hasBionic(attacker, 'bionic_arm') ? 1 : 0;
  const ironArmStrBonus = attacker.ironArmActive ? 2 : 0;
  const hammerhandStrBonus = attacker.hammerhandActive ? 2 : 0;
  const warpStrBonus = attacker.warpStrengthActive ? 2 : 0;
  const overchargeStrBonus = attacker.overchargeActive ? 1 : 0;
  const bullChargeStrBonus = isCharge && hasSkill(attacker, 'bull_charge') ? 1 : 0;
  const crushingBlowStrBonus = hasSkill(attacker, 'crushing_blow') ? 1 : 0;
  const mutatedOgrynChargeStr = isCharge && attacker.bruteVariantId === 'outcast_mutated_ogryn' ? 1 : 0;
  const attackerFaith = state.cawdorFaithDice?.[attacker.team] || 0;
  const devotionalFrenzyActive = hasSkill(attacker, 'piety_devotional_frenzy') && attackerFaith > 0;
  const slaughterStrBonus = Math.min(3, attacker.slaughterbornStacks || 0);
  const exoDrillerArmorStr = attacker.bruteVariantId === 'exo_driller' && target.stats.sv <= 4 ? 1 : 0;
  const atkStrength =
    sumpkrocMinStr +
    (attacker.stimmed ? 1 : 0) +
    slagStrBonus +
    bionicArmBonus +
    ironArmStrBonus +
    hammerhandStrBonus +
    warpStrBonus +
    overchargeStrBonus +
    bullChargeStrBonus +
    crushingBlowStrBonus +
    mutatedOgrynChargeStr +
    (devotionalFrenzyActive ? 1 : 0) +
    slaughterStrBonus +
    exoDrillerArmorStr +
    (isBackstab ? 1 : 0);

  const escherToxinBonus =
    !isDisarmed && attacker.houseId === 'escher' && meleeWeapon.traits.includes('Toxin') ? 1 : 0;
  const khimerixToxin =
    attacker.bruteVariantId === 'khimerix' ||
    Boolean(attacker.arachnosisActive) ||
    attacker.exoticBeast === 'phelynx';
  const chemVenomBonus = attacker.chemElixir === 'bane_venom' ? 1 : 0;
  const cawdorWrathBonus = attacker.blessedWrath ? 1 : 0;
  const phelynxGasDefense =
    (target.exoticBeast === 'phelynx' ? 2 : 0) +
    (hasGeneSmithUpgrade(target, 'corrupted_slough') ? 2 : 0);
  const woundNeed =
    (!isDisarmed && meleeWeapon.traits.includes('Toxin')) || khimerixToxin
      ? Math.max(2, Math.max(3, effectiveT + phelynxGasDefense) - escherToxinBonus - chemVenomBonus - cawdorWrathBonus)
      : Math.max(2, woundTargetRoll(atkStrength, effectiveT) - chemVenomBonus - cawdorWrathBonus);

  const isShock = (!isDisarmed && meleeWeapon.traits.includes('Shock')) || attacker.exoticBeast === 'cyber_arachnid';
  const isRending = (!isDisarmed && meleeWeapon.traits.includes('Rending')) || attacker.exoticBeast === 'phyrr_cat';
  const isDisarmTrait = (!isDisarmed && meleeWeapon.traits.includes('Disarm')) || hasSkill(attacker, 'disarm');
  const isMeleeRadPhage = hasBionic(attacker, 'torsonic_cyber');
  const ambotChargeAp = isCharge && attacker.bruteVariantId === 'ambot' ? -1 : 0;
  const weaponAp =
    (isDisarmed ? 0 : meleeWeapon.ap) +
    ambotChargeAp -
    (backstabSkillFlank ? 1 : 0) -
    (attacker.overchargeActive ? 1 : 0);
  const ogrynChargeDmg =
    isCharge && (attacker.abhumanLineage === 'ogryn' || attacker.bruteVariantId === 'servitor_ogryn') ? 1 : 0;
  const crushingDmgBonus = hasSkill(attacker, 'crushing_blow') ? 1 : 0;
  const aberrantDmgBonus = attacker.bruteVariantId === 'genestealer_aberrant' ? 1 : 0;
  const weaponDmg = (isDisarmed ? 1 : meleeWeapon.damage) + ogrynChargeDmg + crushingDmgBonus + aberrantDmgBonus;

  const targetSlagSaveBonus = hasBoon(state, target.team, 'slag_furnace') ? 1 : 0;
  const bladeBreakerSaveBonus = target.legendaryName === 'blade_breaker' ? 1 : 0;
  const frontalShieldBonus =
    hasWargear(target, 'assault_shield') && isInFrontArc(target, landingX, landingZ) ? 2 : 0;
  const darkShieldBonus = target.darkShieldActive ? 2 : 0;
  const fireShieldBonus = target.fireShieldActive ? 1 : 0;
  const mirrorSaveBonus = target.unbreakableMirrorActive ? 2 : 0;
  const ablativeBonus = target.armorId === 'ablative_overlay' && !target.ablativeUsed ? 2 : 0;
  const perHitDamage =
    hasSkill(target, 'true_grit') ||
    target.bruteVariantId === 'genestealer_aberrant' ||
    hasGeneSmithUpgrade(target, 'scarred_veteran')
      ? Math.max(1, weaponDmg - 1)
      : weaponDmg;

  // Defender Parry & Step Aside checks (Entangle cannot be Parried; Power only Parried by Power or Shield)
  const defenderHasPowerOrShield =
    target.weapons.some((w) => w.traits.includes('Power')) ||
    hasWargear(target, 'assault_shield');
  const parryBlockedByTrait = isEntangle || (isPower && !defenderHasPowerOrShield);
  const defenderHadParryGear =
    target.weapons.some((w) => w.traits.includes('Parry')) ||
    target.legendaryName === 'blade_breaker' ||
    hasSkill(target, 'parry') ||
    hasSkill(target, 'finesse_combat_virtuoso');
  const defenderCanParry =
    !parryBlockedByTrait &&
    target.condition === 'standing' &&
    !target.disarmed &&
    defenderHadParryGear;
  let parryUsed = false;
  let parryBlocked = false;
  let stepAsideUsed = false;
  let stepAsideBlocked = false;
  let familiarUsedNow = false;
  let mirrorConsumedNow = false;
  let luckyUsedNow = false;
  let ablativeUsedNow = false;
  let bioBoosterUsedNow = false;
  let radPhageBonusFw = 0;

  const meleeVendetta = findActiveNemesisRivalry(state, attacker, target);
  const meleeHitDice: DiceDieResult[] = [];
  const meleeWoundDice: DiceDieResult[] = [];
  const meleeSaveDice: DiceDieResult[] = [];
  const meleeInjuryDice: DiceDieResult[] = [];

  let hits = 0;
  let unsaved = 0;
  let targetSavesMade = 0;
  let shockAuto = false;
  let rendingTriggered = false;
  let powerCritTriggered = false;
  let entangleSelfHits = 0;
  let disarmedTarget = false;
  const sidearmJammedIds: string[] = [];

  const primaryAttackCount = isSplitMelee ? Math.ceil(attacks / 2) : attacks;
  const secondaryAttackCount = isSplitMelee ? attacks - primaryAttackCount : 0;

  const flatStrBonus =
    (attacker.stimmed ? 1 : 0) +
    slagStrBonus +
    bionicArmBonus +
    ironArmStrBonus +
    hammerhandStrBonus +
    warpStrBonus +
    overchargeStrBonus +
    bullChargeStrBonus +
    crushingBlowStrBonus +
    mutatedOgrynChargeStr +
    (devotionalFrenzyActive ? 1 : 0) +
    slaughterStrBonus +
    exoDrillerArmorStr;

  for (let i = 0; i < attacks; i++) {
    const sw = i < primaryAttackCount ? meleeWeapon : secondaryMeleeWeapon;
    const swIsPower = !isDisarmed && sw.traits.includes('Power');
    const swIsEntangle = !isDisarmed && sw.traits.includes('Entangle');
    const swIsShock = (!isDisarmed && sw.traits.includes('Shock')) || attacker.exoticBeast === 'cyber_arachnid';
    const swIsRending = (!isDisarmed && sw.traits.includes('Rending')) || attacker.exoticBeast === 'phyrr_cat';
    const swIsDisarm = (!isDisarmed && sw.traits.includes('Disarm')) || hasSkill(attacker, 'disarm');
    const swIsBackstab =
      (!isDisarmed && sw.traits.includes('Backstab') && !isInFrontArc(target, landingX, landingZ)) ||
      backstabSkillFlank ||
      delaqueAmbush;
    const swBaseStr = isDisarmed
      ? attacker.stats.s
      : sw.traits.includes('Sidearm') && sw.category !== 'Melee'
      ? sw.strength
      : Math.max(attacker.stats.s, sw.strength);
    const swStr =
      (attacker.exoticBeast === 'sumpkroc' ? Math.max(5, swBaseStr) : swBaseStr) +
      flatStrBonus +
      (swIsBackstab ? 1 : 0);
    const swEscherToxin = !isDisarmed && attacker.houseId === 'escher' && sw.traits.includes('Toxin') ? 1 : 0;
    const swWoundNeed =
      (!isDisarmed && sw.traits.includes('Toxin')) || khimerixToxin
        ? Math.max(2, Math.max(3, effectiveT + phelynxGasDefense) - swEscherToxin - chemVenomBonus - cawdorWrathBonus)
        : Math.max(2, woundTargetRoll(swStr, effectiveT) - chemVenomBonus - cawdorWrathBonus);
    const swAp =
      (isDisarmed ? 0 : sw.ap) +
      ambotChargeAp -
      (backstabSkillFlank ? 1 : 0) -
      (attacker.overchargeActive ? 1 : 0);
    const swRawDmg = (isDisarmed ? 1 : sw.damage) + ogrynChargeDmg + crushingDmgBonus + aberrantDmgBonus;
    const swDmg =
      hasSkill(target, 'true_grit') ||
      target.bruteVariantId === 'genestealer_aberrant' ||
      hasGeneSmithUpgrade(target, 'scarred_veteran')
        ? Math.max(1, swRawDmg - 1)
        : swRawDmg;
    const swParryBlocked = swIsEntangle || (swIsPower && !defenderHasPowerOrShield);
    const swDefenderCanParry =
      !swParryBlocked && target.condition === 'standing' && !target.disarmed && defenderHadParryGear;

    let hRoll = d6();
    let hRerollFrom: number | undefined = undefined;
    if (hRoll === 1 && meleeVendetta) {
      hRerollFrom = 1;
      hRoll = d6();
    }
    // Sidearm melee ammo check on natural 1
    if (
      !isDisarmed &&
      sw.traits.includes('Sidearm') &&
      hRoll === 1 &&
      !sw.traits.includes('Plentiful') &&
      !sidearmJammedIds.includes(sw.id)
    ) {
      if (d6() < sw.ammo) {
        sidearmJammedIds.push(sw.id);
      }
    }
    if (swIsEntangle && hRoll === 1) {
      entangleSelfHits++;
      meleeHitDice.push({ kind: 'd6', value: hRoll, target: neededWs, outcome: 'jam', note: 'Entangle' });
      continue;
    }
    if (hRoll >= neededWs && swDefenderCanParry && !parryUsed) {
      parryUsed = true;
      const reroll = d6();
      if (reroll < neededWs) {
        parryBlocked = true;
        meleeHitDice.push({ kind: 'd6', value: reroll, target: neededWs, outcome: 'fail', rerolledFrom: hRoll, note: 'Parried' });
        continue;
      }
      hRerollFrom = hRoll;
      hRoll = reroll;
    }
    const meleeHitOk = hRoll >= neededWs;
    meleeHitDice.push({
      kind: 'd6',
      value: hRoll,
      target: neededWs,
      outcome: meleeHitOk ? (hRoll === 6 ? 'crit' : 'success') : 'fail',
      rerolledFrom: hRerollFrom,
    });
    if (meleeHitOk) {
      if (target.unbreakableMirrorActive && !mirrorConsumedNow) {
        mirrorConsumedNow = true;
        continue;
      }
      if (hasSkill(target, 'step_aside') && !stepAsideUsed && target.condition === 'standing') {
        stepAsideUsed = true;
        if (d6() >= target.stats.i) {
          stepAsideBlocked = true;
          continue;
        }
      }
      if (target.exoticBeast === 'psychic_familiar' && !target.familiarUsedThisRound && !familiarUsedNow) {
        familiarUsedNow = true;
        if (d6() >= 3) {
          continue;
        }
      }
      hits++;
      if (target.armorId === 'ablative_overlay' && !target.ablativeUsed) {
        ablativeUsedNow = true;
      }
      if (swIsDisarm && (hRoll === 6 || (hasSkill(attacker, 'disarm') && hRoll >= 5))) {
        disarmedTarget = true;
      }
      const autoWound = swIsShock && hRoll === 6;
      if (autoWound) shockAuto = true;
      const wRoll = autoWound ? 6 : d6();
      const wounded = autoWound || wRoll >= swWoundNeed;
      meleeWoundDice.push({
        kind: 'd6',
        value: wRoll,
        target: swWoundNeed,
        outcome: autoWound ? 'crit' : wounded ? 'success' : 'fail',
        symbol: autoWound ? 'auto' : undefined,
      });
      if (wounded) {
        let svNeed = Math.max(
          2,
          target.stats.sv -
            swAp -
            targetSlagSaveBonus -
            bladeBreakerSaveBonus -
            frontalShieldBonus -
            darkShieldBonus -
            fireShieldBonus -
            mirrorSaveBonus -
            ablativeBonus
        );
        if (hasWargear(target, 'conversion_field') || hasWargear(target, 'displacer_field')) {
          svNeed = Math.min(svNeed, 4);
        } else if (hasWargear(target, 'refractor_field') || target.bruteVariantId === 'arachni_rig') {
          svNeed = Math.min(svNeed, 5);
        } else if (hasSkill(target, 'dodge') || hasWargear(target, 'blindsnake_pouch')) {
          svNeed = Math.min(svNeed, 6);
        }
        const svRoll = svNeed <= 6 ? d6() : 0;
        const saved = svNeed <= 6 && svRoll >= svNeed;
        if (svNeed <= 6) {
          meleeSaveDice.push({
            kind: 'd6',
            value: svRoll,
            target: svNeed,
            outcome: saved ? 'success' : 'fail',
          });
        }
        if (!saved) {
          if (target.legendaryName === 'lucky' && !target.luckyUsed && !luckyUsedNow) {
            luckyUsedNow = true;
            if (d6() >= 4) {
              targetSavesMade++;
              continue;
            }
          }
          let hitDmg = swDmg;
          if (swIsRending && wRoll === 6) {
            hitDmg += 1;
            rendingTriggered = true;
          }
          if (swIsPower && !autoWound && wRoll === 6) {
            hitDmg += 1;
            powerCritTriggered = true;
          }
          unsaved += hitDmg;
        } else {
          targetSavesMade++;
        }
      }
    }
  }
  if (hits > 0 && isMeleeRadPhage && d6() >= 4) {
    radPhageBonusFw = 1;
  }

  let targetWounds = Math.max(0, target.currentWounds - unsaved);
  let targetFleshWounds = target.fleshWounds + radPhageBonusFw;
  let targetCond = target.condition;
  let targetKilled = false;
  let meleeWebbed = false;
  let meleePulverised = false;
  const isMeleeWeb = !isDisarmed && meleeWeapon.traits.includes('Web');
  const isMeleePulverise = !isDisarmed && meleeWeapon.traits.includes('Pulverise');
  const isMeleeSeismic = !isDisarmed && meleeWeapon.traits.includes('Seismic');

  if (isMeleeWeb && hits > 0 && !targetKilled) {
    if (d6() >= woundNeed) {
      meleeWebbed = true;
      targetCond = target.webbed || target.condition === 'seriously_injured' ? 'out_of_action' : 'pinned';
      if (targetCond === 'out_of_action') {
        targetKilled = true;
        targetWounds = 0;
      }
    }
  }

  if (target.stats.t - targetFleshWounds <= 0) {
    targetWounds = 0;
    targetCond = 'out_of_action';
    targetKilled = true;
  }

  if (unsaved > 0 && targetWounds === 0 && !meleeWebbed) {
    if (hasWargear(target, 'bio_booster') && !target.bioBoosterUsed) {
      bioBoosterUsedNow = true;
      targetWounds = 1;
    } else {
      const nearbyMedicae = state.fighters.some(
        (m) =>
          m.team === target.team &&
          m.condition === 'standing' &&
          (hasSkill(m, 'medicae') || hasWargear(m, 'medicae_kit')) &&
          tileDistance(m.x, m.z, target.x, target.z) <= 2.25
      );
      const targetPatronMelee = target.team === 'player' ? state.playerChaosPatron : state.enemyChaosPatron;
      const targetRitualMelee =
        target.team === 'player' ? state.playerDarkRitualActive : state.enemyDarkRitualActive;
      const nurgleMeleeResil =
        targetRitualMelee && targetPatronMelee === 'nurgle' && target.houseId === 'chaos_helot' ? 1 : 0;
      const injMod =
        (!isDisarmed && meleeWeapon.traits.includes('Sever') ? 1 : 0) -
        (target.houseId === 'goliath' || target.venatorLegacy === 'goliath' ? 1 : 0) -
        (hasSkill(target, 'true_grit') ||
        target.bruteVariantId === 'genestealer_aberrant' ||
        hasGeneSmithUpgrade(target, 'scarred_veteran')
          ? 1
          : 0) +
        (hasGeneSmithUpgrade(target, 'terminal_biology') ? 1 : 0) -
        (hasBionic(target, 'bionic_heart') ? 1 : 0) -
        (nearbyMedicae ? 1 : 0) -
        (target.chemElixir === 'night_night' ? 1 : 0) -
        nurgleMeleeResil;
      const inj = Math.max(1, d6() + injMod);
      if (inj >= 4 || target.condition === 'seriously_injured') {
        targetCond = 'out_of_action';
        targetKilled = true;
        meleeInjuryDice.push({ kind: 'injury', value: Math.min(6, inj), outcome: 'crit', symbol: 'ooa' });
      } else if (inj >= 2) {
        targetCond = 'seriously_injured';
        meleeInjuryDice.push({ kind: 'injury', value: Math.min(6, inj), outcome: 'success', symbol: 'serious' });
      } else if (isMeleePulverise && d6() >= 4) {
        meleeInjuryDice.push({ kind: 'injury', value: Math.min(6, inj), outcome: 'success', symbol: 'serious', note: 'Pulverise' });
        targetCond = 'seriously_injured';
        meleePulverised = true;
      } else {
        targetFleshWounds += 1;
        if (target.stats.t - targetFleshWounds <= 0) {
          targetCond = 'out_of_action';
          targetKilled = true;
        } else {
          targetWounds = 1;
        }
      }
    }
  }

  // Reaction counter-attack (Counter-Attack skill grants 2 swings at +1 WS; Fire Shield & Acidic Blood splash!)
  let attackerWounds = attacker.currentWounds;
  let attackerCond: SkirmishFighter['condition'] = attacker.condition;
  let attackerIgnited = Boolean(attacker.onFire);
  let counterNote = '';
  let counterDamage = 0;
  let counterSaved = 0;
  let counterKilled = false;

  if (entangleSelfHits > 0 && attackerCond === 'standing') {
    const effAtkT = Math.max(1, attacker.stats.t - attacker.fleshWounds);
    const selfStr = Math.max(attacker.stats.s, meleeWeapon.strength);
    let selfWoundCount = 0;
    for (let es = 0; es < entangleSelfHits; es++) {
      if (attackerCond !== 'standing') break;
      if (d6() >= woundTargetRoll(selfStr, effAtkT)) {
        const atkSv = Math.max(2, attacker.stats.sv - meleeWeapon.ap);
        if (atkSv > 6 || d6() < atkSv) {
          attackerWounds = Math.max(0, attackerWounds - 1);
          selfWoundCount += 1;
          counterDamage += 1;
          if (attackerWounds === 0) {
            attackerCond = d6() >= 5 ? 'out_of_action' : 'seriously_injured';
          }
        }
      }
    }
    counterNote +=
      selfWoundCount > 0
        ? ` Entangle tangled ${attacker.name} (-${selfWoundCount}W self-hit)!`
        : ` Entangle tangled ${attacker.name} (saved)!`;
  }

  if (!isVersatileReach && target.fireShieldActive && d6() >= 4) {
    attackerIgnited = true;
    counterNote += ` ${target.name}'s Fire Shield ignited ${attacker.name}!`;
  }
  if (!isVersatileReach && unsaved > 0 && target.chemElixir === 'acidic_blood') {
    if (d6() >= woundTargetRoll(3, Math.max(1, attacker.stats.t - attacker.fleshWounds))) {
      const aSv = Math.max(2, attacker.stats.sv + 1);
      if (aSv > 6 || d6() < aSv) {
        attackerWounds = Math.max(0, attackerWounds - 1);
        counterDamage += 1;
        counterNote += ` Acidic Blood splashed ${attacker.name} (-1W)!`;
        if (attackerWounds === 0) {
          attackerCond = d6() >= 5 ? 'out_of_action' : 'seriously_injured';
          if (attackerCond === 'out_of_action') counterKilled = true;
        }
      }
    }
  }

  const immuneToCounter = isVersatileReach || hasSkill(attacker, 'combat_master');
  if (!targetKilled && targetCond === 'standing' && !immuneToCounter && attackerCond === 'standing') {
    const counterSwings = hasSkill(target, 'counter_attack') ? 2 : 1;
    const counterWs = Math.max(2, target.stats.ws - (hasSkill(target, 'counter_attack') ? 1 : 0));
    const targetStr = disarmedTarget || target.disarmed ? target.stats.s : Math.max(target.stats.s, getBestMeleeWeapon(target).strength);
    for (let cs = 0; cs < counterSwings; cs++) {
      if (attackerCond !== 'standing') break;
      const cRoll = d6();
      if (cRoll >= counterWs) {
        const cwRoll = d6();
        if (cwRoll >= woundTargetRoll(targetStr, attacker.stats.t)) {
          let atkSv = Math.max(
            2,
            attacker.stats.sv -
              (hasBoon(state, attacker.team, 'slag_furnace') ? 1 : 0) -
              (attacker.darkShieldActive ? 2 : 0)
          );
          if (hasWargear(attacker, 'conversion_field') || hasWargear(attacker, 'displacer_field')) {
            atkSv = Math.min(atkSv, 4);
          } else if (hasWargear(attacker, 'refractor_field')) {
            atkSv = Math.min(atkSv, 5);
          }
          if (d6() < atkSv) {
            attackerWounds = Math.max(0, attackerWounds - 1);
            counterDamage += 1;
            counterNote += ` ${target.name} landed a reaction blow!`;
            if (attackerWounds === 0) {
              attackerCond = d6() >= 5 ? 'out_of_action' : 'seriously_injured';
              if (attackerCond === 'out_of_action') counterKilled = true;
            }
          } else {
            counterSaved += 1;
          }
        }
      }
    }
  }

  // Consolidate: step forward onto target's cleared tile on a melee takedown (non-Versatile)!
  let finalX = landingX;
  let finalZ = landingZ;
  let finalElev = landTile.elevation;
  let consolidated = false;
  if (targetKilled && !isVersatileReach && attackerCond === 'standing') {
    const tTile = getTile(state.arena, target.x, target.z);
    if (tTile && tTile.type !== 'blocked' && tTile.type !== 'sump') {
      finalX = target.x;
      finalZ = target.z;
      finalElev = tTile.elevation;
      consolidated = true;
    }
  }

  const spyrerHeal =
    (attacker.houseId === 'spyrers' ||
      attacker.bruteVariantId === 'khimerix' ||
      attacker.bruteVariantId === 'corpse_harvester' ||
      attacker.bruteVariantId === 'chaos_spawn_brute') &&
    targetKilled
      ? 1
      : 0;
  const spireRefundAp =
    targetKilled && hasSkill(attacker, 'spire_hunting_instinct') && !attacker.spireKillApUsed ? 1 : 0;
  const remaining = Math.max(0, (isCharge ? 0 : attacker.actionsRemaining - 1) + spireRefundAp);

  const meleeKillEvents: Omit<BattleKillEvent, 'id'>[] = [];
  if (targetKilled) {
    meleeKillEvents.push({
      round: state.round,
      killerId: attacker.id,
      killerName: attacker.name,
      killerTeam: attacker.team,
      killerHouseId: attacker.houseId,
      victimId: target.id,
      victimName: target.name,
      victimTeam: target.team,
      victimHouseId: target.houseId,
      weaponName: isDisarmed ? 'Unarmed Strike' : meleeWeapon.name,
      method: 'melee',
    });
  }
  if (counterKilled) {
    meleeKillEvents.push({
      round: state.round,
      killerId: target.id,
      killerName: target.name,
      killerTeam: target.team,
      killerHouseId: target.houseId,
      victimId: attacker.id,
      victimName: attacker.name,
      victimTeam: attacker.team,
      victimHouseId: attacker.houseId,
      weaponName: getBestMeleeWeapon(target).name,
      method: 'melee',
    });
  }

  // Knockback in melee: Knockback weapons, Beastman Horns, Exo-Driller, Bull Charge, Hurl, Hammerhand, Chaos Spawn!
  let targetKnockX = target.x;
  let targetKnockZ = target.z;
  let targetKnockElev = target.elevation;
  let beastmanKnockback = false;
  let meleeWallSlam = false;
  let meleeWallSlamSaved = false;
  const meleeTargetKbImmune =
    target.houseId === 'squats' ||
    target.venatorLegacy === 'squats' ||
    target.abhumanLineage === 'squat' ||
    target.abhumanLineage === 'ogryn' ||
    target.bruteVariantId === 'ambot' ||
    target.bruteVariantId === 'servitor_ogryn' ||
    target.bruteVariantId === 'zerker' ||
    target.bruteVariantId === 'exo_driller' ||
    target.bruteVariantId === 'orlock_lugger' ||
    target.bruteVariantId === 'outcast_mutated_ogryn';
  const triggersMeleeKb =
    (!isDisarmed && meleeWeapon.traits.includes('Knockback')) ||
    (isSplitMelee && secondaryMeleeWeapon.traits.includes('Knockback')) ||
    (isCharge && (attacker.abhumanLineage === 'beastman' || hasSkill(attacker, 'bull_charge'))) ||
    attacker.bruteVariantId === 'exo_driller' ||
    attacker.bruteVariantId === 'chaos_spawn_brute' ||
    hasSkill(attacker, 'hurl') ||
    Boolean(attacker.hammerhandActive);
  if (triggersMeleeKb && hits > 0 && !targetKilled && !meleeTargetKbImmune) {
    const kLen = Math.max(0.01, tileDistance(landingX, landingZ, target.x, target.z));
    const kx = Math.max(0, Math.min(state.arena.width - 1, snapQuarterCoord(target.x + (target.x - landingX) / kLen)));
    const kz = Math.max(0, Math.min(state.arena.depth - 1, snapQuarterCoord(target.z + (target.z - landingZ) / kLen)));
    const kTile = getTile(state.arena, kx, kz);
    if (
      kTile &&
      kTile.type !== 'blocked' &&
      kTile.type !== 'sump' &&
      !(kTile.propType === 'doorway' && isDoorClosed(state, kx, kz)) &&
      !isTileOccupied(state.fighters, kx, kz, target.id, getEffectiveTileElevation(state, kTile)) &&
      getEffectiveTileElevation(state, kTile) <= target.elevation &&
      isSubPointClearOfWalls(state, kx, kz, kTile, getEffectiveTileElevation(state, kTile))
    ) {
      targetKnockX = kx;
      targetKnockZ = kz;
      targetKnockElev = getEffectiveTileElevation(state, kTile);
      beastmanKnockback = true;
    } else if (
      !kTile ||
      kTile.type === 'blocked' ||
      (kTile.propType === 'doorway' && isDoorClosed(state, kx, kz)) ||
      !isSubPointClearOfWalls(state, kx, kz, kTile, getEffectiveTileElevation(state, kTile))
    ) {
      meleeWallSlam = true;
      beastmanKnockback = true;
      if (targetCond === 'standing') targetCond = 'pinned';
      if (target.stats.sv <= 6 && d6() >= target.stats.sv) {
        meleeWallSlamSaved = true;
        targetSavesMade++;
      } else {
        unsaved += 1;
        targetWounds = Math.max(0, targetWounds - 1);
        if (targetWounds === 0) {
          if (d6() >= 4 || targetCond === 'seriously_injured') {
            targetCond = 'out_of_action';
            targetKilled = true;
          } else {
            targetCond = 'seriously_injured';
          }
        }
      }
    }
  }

  const meleeBlazeIgnite =
    !targetKilled &&
    hits > 0 &&
    (Boolean(attacker.blessedWrath) || devotionalFrenzyActive) &&
    d6() >= 3;
  const headbuttConcuss =
    !targetKilled &&
    hits > 0 &&
    hasSkill(attacker, 'headbutt') &&
    target.houseId !== 'goliath' &&
    target.venatorLegacy !== 'goliath' &&
    !hasSkill(target, 'iron_jaw') &&
    !hasWargear(target, 'web_solvent');
  const mentorAura = state.fighters.some(
    (m) =>
      m.id !== attacker.id &&
      m.team === attacker.team &&
      m.condition === 'standing' &&
      hasSkill(m, 'mentor') &&
      tileDistance(m.x, m.z, attacker.x, attacker.z) <= 4.15
  );
  if (targetKilled && hasSkill(attacker, 'underhive_scavenger_king') && state.lootBonusCredits) {
    state.lootBonusCredits[attacker.team] = (state.lootBonusCredits[attacker.team] || 0) + 15;
  }

  const fighters = state.fighters.map((f) => {
    if (f.id === attackerId) {
      const baseXp = targetKilled ? 2 : unsaved > 0 ? 1 : 0;
      return {
        ...f,
        x: finalX,
        z: finalZ,
        elevation: finalElev,
        facing,
        blessedWrath: false,
        onFire: attackerIgnited,
        spireKillApUsed: f.spireKillApUsed || spireRefundAp > 0,
        slaughterbornStacks:
          hasSkill(f, 'savagery_slaughterborn') && targetKilled
            ? Math.min(3, (f.slaughterbornStacks || 0) + 1)
            : f.slaughterbornStacks || 0,
        currentWounds: Math.min(f.stats.w, attackerWounds + spyrerHeal),
        condition: attackerCond,
        actionsRemaining: attackerCond === 'standing' ? remaining : 0,
        activated: attackerCond !== 'standing' || remaining <= 0,
        outOfAmmoIds:
          sidearmJammedIds.length > 0
            ? Array.from(new Set([...f.outOfAmmoIds, ...sidearmJammedIds]))
            : f.outOfAmmoIds,
        aimed: false,
        killsThisBattle: f.killsThisBattle + (targetKilled ? 1 : 0),
        xpEarnedThisBattle:
          f.xpEarnedThisBattle +
          baseXp +
          (baseXp > 0 && mentorAura ? 1 : 0) +
          (targetKilled && meleeVendetta ? 1 : 0),
        battleStats: addBattleStats(f, {
          meleeSwings: attacks,
          meleeHits: hits,
          woundsDealt: unsaved,
          meleeWounds: unsaved,
          kills: targetKilled ? 1 : 0,
          meleeKills: targetKilled ? 1 : 0,
          savesMade: counterSaved,
          damageTaken: counterDamage,
        }),
      };
    }
    if (f.id === targetId) {
      return {
        ...f,
        x: targetKnockX,
        z: targetKnockZ,
        elevation: targetKnockElev,
        currentWounds: targetWounds,
        fleshWounds: targetFleshWounds,
        condition: targetCond,
        concussed: f.concussed || headbuttConcuss || (isMeleeSeismic && hits > 0),
        webbed: targetKilled ? false : f.webbed || meleeWebbed,
        disarmed: f.disarmed || disarmedTarget,
        unbreakableMirrorActive: mirrorConsumedNow ? false : f.unbreakableMirrorActive,
        ablativeUsed: f.ablativeUsed || ablativeUsedNow,
        bioBoosterUsed: f.bioBoosterUsed || bioBoosterUsedNow,
        familiarUsedThisRound: f.familiarUsedThisRound || familiarUsedNow,
        luckyUsed: f.luckyUsed || luckyUsedNow,
        onFire: targetKilled ? false : f.onFire || meleeBlazeIgnite,
        killsThisBattle: f.killsThisBattle + (counterKilled ? 1 : 0),
        xpEarnedThisBattle: f.xpEarnedThisBattle + (counterKilled ? 2 : 0),
        battleStats: addBattleStats(f, {
          savesMade: targetSavesMade,
          damageTaken: unsaved,
          woundsDealt: counterDamage,
          meleeWounds: counterDamage,
          kills: counterKilled ? 1 : 0,
          meleeKills: counterKilled ? 1 : 0,
        }),
      };
    }
    return f;
  });

  const meleeMods: string[] = [];
  if (isSplitMelee) {
    meleeMods.push(`Split: ${primaryAttackCount}x ${meleeWeapon.name} + ${secondaryAttackCount}x ${secondaryMeleeWeapon.name}`);
  }
  if (dualWieldBonus > 0) meleeMods.push('Dual-Wield +1A');
  if (sidearmJammedIds.length > 0) meleeMods.push('Sidearm Jammed!');
  if (pairedChargeBonus > 0) meleeMods.push(`Paired Charge (+${pairedChargeBonus}A)`);
  if (powerCritTriggered) meleeMods.push('Power Field Crit (+1D)');
  if (parryBlockedByTrait && defenderHadParryGear) {
    meleeMods.push(isEntangle ? 'Entangle (Bypassed Parry)' : 'Power (Bypassed Parry)');
  }
  if (entangleSelfHits > 0) meleeMods.push(`Entangle Self-Hit x${entangleSelfHits}`);
  if (beastmanChargeBonus > 0) meleeMods.push('Beastman Horns +1A');
  if (ogrynChargeDmg > 0) meleeMods.push('Ogryn Giant +1D');
  if (crushingDmgBonus > 0) meleeMods.push('Crushing Blow +1S/+1D');
  if (meleeWallSlam) {
    meleeMods.push(meleeWallSlamSaved ? 'Wall-Slam (Saved)' : 'Wall-Slam (+1D)');
  } else if (beastmanKnockback) {
    meleeMods.push('Knockback');
  }
  if (headbuttConcuss || (isMeleeSeismic && hits > 0)) meleeMods.push(isMeleeSeismic ? 'Seismic Concuss' : 'Headbutt Concuss');
  if (meleeWebbed) meleeMods.push('WEBBED!');
  if (meleePulverised) meleeMods.push('Pulverise -> Serious Injury!');
  if (fearsomePenalty < 0) meleeMods.push('Fearsome (-1)');
  if (assistAllies > 0) meleeMods.push(`Assist +${assistAllies}`);
  if (interferenceEnemies > 0) meleeMods.push(`Interference -${interferenceEnemies}`);
  if (isBackstab) meleeMods.push('Backstab +1S');
  if (parryBlocked) meleeMods.push('Parried 1 hit');
  if (stepAsideBlocked) meleeMods.push('Step Aside dodged 1 hit');
  if (mirrorConsumedNow) meleeMods.push('Mirror negated 1 hit');
  if (bioBoosterUsedNow) meleeMods.push('Bio-Booster saved 1W');
  if (rendingTriggered) meleeMods.push('Rending +1D');
  if (disarmedTarget) meleeMods.push('Disarmed foe!');
  if (consolidated) meleeMods.push('Consolidated');

  const verb = isCharge ? 'Charged' : isVersatileReach ? 'Versatile Strike' : 'Fought';
  const weaponLabel = isDisarmed
    ? 'Unarmed (Disarmed)'
    : isSplitMelee
    ? `${meleeWeapon.name} + ${secondaryMeleeWeapon.name}`
    : meleeWeapon.name;
  const modsTxt = meleeMods.length > 0 ? ` [${meleeMods.join(' · ')}]` : '';
  const detail = targetKilled
    ? `${verb} with ${weaponLabel}: ${hits}/${attacks} hits — ${target.name} OUT OF ACTION!${modsTxt}${spyrerHeal ? ' Regenerated +1W!' : ''}`
    : `${verb} with ${weaponLabel}: ${hits}/${attacks} hits, ${unsaved} damage.${modsTxt}${isVersatileReach ? ' (No reaction — Versatile)' : hasSkill(attacker, 'combat_master') ? ' (Combat Master — no counter)' : ''}${counterNote}`;

  const meleeFallen: SkirmishFighter[] = [];
  if (
    (targetCond === 'seriously_injured' || targetCond === 'out_of_action') &&
    target.condition !== 'seriously_injured' &&
    target.condition !== 'out_of_action'
  ) {
    meleeFallen.push(target);
  }
  if (
    (attackerCond === 'seriously_injured' || attackerCond === 'out_of_action') &&
    attacker.condition !== 'seriously_injured' &&
    attacker.condition !== 'out_of_action'
  ) {
    meleeFallen.push(attacker);
  }
  const baseMeleeLogs = appendLog(state, {
    round: state.round,
    team: attacker.team,
    headline: `${attacker.name} ${isCharge ? 'charged' : 'fought'} ${target.name}!`,
    detail,
    rolls: `${attacks} Atk · WS ${neededWs}+ · S${atkStrength} vs T${effectiveT}`,
  });
  const meleeNerve = applyNerveTests(state, fighters, meleeFallen, baseMeleeLogs);

  const vfx: SkirmishVfxEvent = {
    id: `vfx_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    type: targetKilled ? 'ooa' : 'melee',
    weaponVisual: meleeWeapon.visualType,
    attackerId: attacker.id,
    targetId: target.id,
    from: { x: landingX, y: landTile.elevation, z: landingZ },
    to: { x: target.x, y: target.elevation, z: target.z },
    color: meleeWebbed
      ? 0x67e8f9
      : meleeWeapon.traits.includes('Toxin')
      ? 0x4ade80
      : meleeWeapon.traits.includes('Shock')
      ? 0x38bdf8
      : 0xe89b2d,
    label: targetKilled
      ? 'OUT OF ACTION!'
      : meleeWebbed
      ? 'WEBBED!'
      : unsaved > 0
      ? `-${unsaved}W`
      : hits > 0
      ? 'PARRIED / SAVED'
      : 'MISS',
    subLabel:
      [
        isCharge ? `CHARGE +${chargeBonus} ATK` : isVersatileReach ? 'VERSATILE REACH' : null,
        isBackstab ? 'BACKSTAB!' : null,
        rendingTriggered ? 'RENDING!' : null,
        meleePulverised ? 'PULVERISE!' : null,
        disarmedTarget ? 'DISARMED!' : null,
        shockAuto ? 'SHOCK!' : null,
        meleeWallSlam ? 'WALL SLAM! +1D' : null,
        isSplitMelee ? 'SPLIT ATTACKS' : null,
        counterNote ? 'COUNTER HIT!' : null,
        meleeNerve.anyFailed ? 'NERVE FAILED!' : null,
        consolidated ? 'CONSOLIDATE' : null,
        spyrerHeal ? 'RIG REGEN +1W' : null,
      ]
        .filter(Boolean)
        .join(' · ') || undefined,
    hitCount: hits,
    damage: unsaved,
    isCrit: targetKilled || unsaved >= 2,
    isMiss: hits === 0,
    isSaved: hits > 0 && unsaved === 0 && targetSavesMade > 0,
    isBlaze: meleeBlazeIgnite,
    isKnockback: beastmanKnockback || undefined,
    isWallSlam: meleeWallSlam || undefined,
    isWeb: meleeWebbed || undefined,
    isNerveFail: meleeNerve.anyFailed || undefined,
    isFleshWound: !targetKilled && targetFleshWounds > target.fleshWounds,
    isSeriouslyInjured:
      !targetKilled && targetCond === 'seriously_injured' && target.condition !== 'seriously_injured',
    isFirstBlood: (state.killFeed?.length || 0) === 0 && targetKilled,
    weaponName: weaponLabel,
    killerName: attacker.name,
    victimName: target.name,
  };

  const meleeStages: DiceRollStage[] = [
    {
      id: 'hit',
      label: isCharge ? 'Charge WS' : 'Melee WS',
      targetLabel: `${neededWs}+`,
      dice: meleeHitDice,
    },
  ];
  if (meleeWoundDice.length > 0) {
    meleeStages.push({
      id: 'wound',
      label: 'To Wound',
      targetLabel: `${woundNeed}+`,
      dice: meleeWoundDice,
    });
  }
  if (meleeSaveDice.length > 0) {
    meleeStages.push({
      id: 'save',
      label: 'Save',
      dice: meleeSaveDice,
    });
  }
  if (meleeInjuryDice.length > 0) {
    meleeStages.push({
      id: 'injury',
      label: 'Injury',
      dice: meleeInjuryDice,
    });
  }
  const meleeDiceRoll: DiceRollBreakdown = {
    id: `dice_melee_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: isCharge ? 'Charge Clash' : 'Close Combat',
    subtitle: `${weaponLabel}${meleeVendetta ? ' · Vendetta' : ''}`,
    team: attacker.team,
    attackerName: attacker.name,
    targetName: target.name,
    weaponName: weaponLabel,
    outcomeLabel: vfx.label || 'CLASH',
    outcomeTone: targetKilled
      ? 'crit'
      : unsaved > 0 || meleeWebbed
      ? 'success'
      : hits === 0
      ? 'fail'
      : 'neutral',
    stages: meleeStages,
  };
  vfx.diceRoll = meleeDiceRoll;

  let nextMeleeState: SkirmishState = {
    ...state,
    fighters: meleeNerve.fighters,
    actionMode: 'select',
    lastVfx: vfx,
    lastDiceRoll: meleeDiceRoll,
    killFeed: appendKillEvents(state, meleeKillEvents),
    logs: meleeNerve.logs,
  };

  // Stealth Takedown check: silent melee kills or Webs keep Stealth intact; if Sentry survives, Alarm sounds!
  if (nextMeleeState.stealthMode && !nextMeleeState.alarmRaised && target.isSentry && !targetKilled && !meleeWebbed) {
    nextMeleeState = raiseStealthAlarm(nextMeleeState, `${target.name} shouted during melee!`, {
      x: target.x,
      y: target.elevation,
      z: target.z,
    });
  }

  return advanceTurnIfNeeded(nextMeleeState);
}

export function executeCharge(
  state: SkirmishState,
  attackerId: string,
  targetId: string,
  landingX: number,
  landingZ: number
): SkirmishState {
  const attacker = state.fighters.find((f) => f.id === attackerId);
  if (!attacker || attacker.actionsRemaining < 2) return state;

  const midMove: SkirmishState = {
    ...state,
    fighters: state.fighters.map((f) =>
      f.id === attackerId ? { ...f, x: landingX, z: landingZ } : f
    ),
  };
  const afterOw = triggerOverwatchReactions(midMove, attackerId);
  const liveAttacker = afterOw.fighters.find((f) => f.id === attackerId);
  if (!liveAttacker || liveAttacker.condition !== 'standing') {
    return advanceTurnIfNeeded(afterOw);
  }
  return resolveMeleeExchange(afterOw, attackerId, targetId, landingX, landingZ, true, false);
}

export function executeFight(
  state: SkirmishState,
  attackerId: string,
  targetId: string
): SkirmishState {
  const attacker = state.fighters.find((f) => f.id === attackerId);
  const target = state.fighters.find((f) => f.id === targetId);
  if (!attacker || !target || attacker.actionsRemaining < 1) return state;
  const dist = tileDistance(target.x, target.z, attacker.x, attacker.z);
  return resolveMeleeExchange(state, attackerId, targetId, attacker.x, attacker.z, false, dist > MELEE_ENGAGE_RANGE);
}

// --- RETREAT (ENGAGEMENT DISENGAGE), ASSIST RECOVERY, STIMM-SLUG, WYRD POWERS & BROKEN MORALE ---

export function getRetreatTiles(
  state: SkirmishState,
  fighter: SkirmishFighter
): { x: number; z: number; elevation: number }[] {
  const candidates: { x: number; z: number; elevation: number }[] = [];
  for (let gx = -6; gx <= 6; gx++) {
    for (let gz = -6; gz <= 6; gz++) {
      const dx = gx * 0.25;
      const dz = gz * 0.25;
      const d = Math.hypot(dx, dz);
      if (d < 0.75 || d > 1.55) continue;
      const nx = snapQuarterCoord(fighter.x + dx);
      const nz = snapQuarterCoord(fighter.z + dz);
      if (nx < 0 || nz < 0 || nx > state.arena.width - 1 || nz > state.arena.depth - 1) continue;
      const tile = getTile(state.arena, nx, nz);
      if (!tile || tile.type === 'blocked' || tile.type === 'sump') continue;
      if (tile.propType === 'doorway' && isDoorClosed(state, nx, nz)) continue;
      const elev = getEffectiveTileElevation(state, tile);
      if (elev > fighter.elevation) continue;
      if (!isSubPointClearOfWalls(state, nx, nz, tile, elev)) continue;
      if (isTileOccupied(state.fighters, nx, nz, fighter.id, elev)) continue;
      candidates.push({ x: nx, z: nz, elevation: elev });
    }
  }
  // Prefer spots cleanly outside melee engagement range of any standing enemy
  const safe = candidates.filter(
    (t) =>
      !state.fighters.some(
        (e) =>
          e.team !== fighter.team &&
          e.condition === 'standing' &&
          e.elevation === t.elevation &&
          tileDistance(e.x, e.z, t.x, t.z) <= MELEE_ENGAGE_RANGE
      )
  );
  if (safe.length > 0) {
    safe.sort((a, b) => tileDistance(b.x, b.z, fighter.x, fighter.z) - tileDistance(a.x, a.z, fighter.x, fighter.z));
    return safe;
  }
  return candidates;
}

export function executeRetreat(state: SkirmishState, fighterId: string): SkirmishState {
  const fighter = state.fighters.find((f) => f.id === fighterId);
  if (!fighter || !isEngaged(state, fighter) || fighter.actionsRemaining < 1 || fighter.activated) {
    return state;
  }
  const retreatTiles = getRetreatTiles(state, fighter);
  if (retreatTiles.length === 0) return state;

  const enemies = getEngagedEnemies(state, fighter);
  const autoEscape = hasSkill(fighter, 'escape_artist');
  const initRoll = autoEscape ? 6 : d6();
  let newWounds = fighter.currentWounds;
  let newCond: SkirmishFighter['condition'] = fighter.condition;
  let reactionNote = autoEscape
    ? 'Escape Artist — auto-disengaged cleanly with zero reaction strike!'
    : `Initiative passed (${initRoll} vs I${fighter.stats.i}+) — clean disengage!`;

  if (!autoEscape && initRoll < fighter.stats.i && enemies.length > 0) {
    const striker = enemies[0];
    reactionNote = `Initiative failed (${initRoll} vs I${fighter.stats.i}+) — ${striker.name} struck a parting blow!`;
    if (d6() >= striker.stats.ws) {
      const s = Math.max(striker.stats.s, getBestMeleeWeapon(striker).strength);
      if (d6() >= woundTargetRoll(s, Math.max(1, fighter.stats.t - fighter.fleshWounds))) {
        let sv = Math.max(2, fighter.stats.sv);
        if (hasWargear(fighter, 'refractor_field')) sv = Math.min(sv, 5);
        if (sv > 6 || d6() < sv) {
          newWounds = Math.max(0, newWounds - 1);
          if (newWounds === 0) {
            newCond = d6() >= 5 ? 'out_of_action' : 'seriously_injured';
          }
        }
      }
    }
  }

  // Slave Guild Shock-Stave Enforcers: chance to pin foes retreating from engaged slavers
  const oppRetreatAlliance =
    fighter.team === 'player' ? state.enemyGuildAlliance : state.playerGuildAlliance;
  if (oppRetreatAlliance === 'slave_guild' && enemies.length > 0 && newCond === 'standing' && d6() === 6) {
    newCond = 'pinned';
    reactionNote += ' Slave Guild shock-stave snared & Pinned the retreating fighter!';
  }

  const dest = retreatTiles[0];
  const remaining = fighter.actionsRemaining - 1;
  const survivedMove = newCond === 'standing' || newCond === 'pinned';

  const fighters = state.fighters.map((f) =>
    f.id === fighterId
      ? {
          ...f,
          x: survivedMove ? dest.x : f.x,
          z: survivedMove ? dest.z : f.z,
          elevation: survivedMove ? dest.elevation : f.elevation,
          currentWounds: newWounds,
          condition: newCond,
          actionsRemaining: survivedMove ? remaining : 0,
          activated: !survivedMove || remaining <= 0,
        }
      : f
  );

  return advanceTurnIfNeeded({
    ...state,
    fighters,
    actionMode: 'select',
    logs: appendLog(state, {
      round: state.round,
      team: fighter.team,
      headline: `${fighter.name} Retreated from melee`,
      detail: reactionNote,
    }),
  });
}

export function getAssistRecoveryTargets(
  state: SkirmishState,
  helper: SkirmishFighter
): SkirmishFighter[] {
  if (helper.condition !== 'standing' || helper.actionsRemaining < 1 || helper.activated) return [];
  return state.fighters.filter(
    (ally) =>
      ally.team === helper.team &&
      ally.id !== helper.id &&
      ally.condition === 'seriously_injured' &&
      !ally.assistedRecovery &&
      ally.elevation === helper.elevation &&
      tileDistance(ally.x, ally.z, helper.x, helper.z) <= INTERACT_RANGE
  );
}

export function executeAssistRecovery(
  state: SkirmishState,
  helperId: string,
  allyId: string
): SkirmishState {
  const helper = state.fighters.find((f) => f.id === helperId);
  const ally = state.fighters.find((f) => f.id === allyId);
  if (!helper || !ally || ally.condition !== 'seriously_injured' || helper.actionsRemaining < 1) {
    return state;
  }
  const remaining = helper.actionsRemaining - 1;
  const fighters = state.fighters.map((f) => {
    if (f.id === helperId) {
      return {
        ...f,
        actionsRemaining: remaining,
        activated: remaining <= 0,
        xpEarnedThisBattle: f.xpEarnedThisBattle + 1,
      };
    }
    if (f.id === allyId) {
      return { ...f, assistedRecovery: true };
    }
    return f;
  });

  return advanceTurnIfNeeded({
    ...state,
    fighters,
    actionMode: 'select',
    logs: appendLog(state, {
      round: state.round,
      team: helper.team,
      headline: `${helper.name} assisted ${ally.name}'s recovery (+1 XP)`,
      detail: `Applied field med-patch — ${ally.name} receives +1 on their End Phase Recovery roll.`,
    }),
  });
}

export function canUseStimmSlug(fighter: SkirmishFighter): boolean {
  return (
    fighter.condition === 'standing' &&
    !fighter.activated &&
    hasWargear(fighter, 'stimm_slug') &&
    !fighter.stimmUsed
  );
}

export function executeUseStimmSlug(state: SkirmishState, fighterId: string): SkirmishState {
  const fighter = state.fighters.find((f) => f.id === fighterId);
  if (!fighter || !canUseStimmSlug(fighter)) return state;
  return {
    ...state,
    fighters: state.fighters.map((f) =>
      f.id === fighterId ? { ...f, stimmed: true, stimmUsed: true } : f
    ),
    logs: appendLog(state, {
      round: state.round,
      team: fighter.team,
      headline: `${fighter.name} injected Stimm-Slug Stash (0 AP)!`,
      detail: 'Combat frenzy: +1 Move, +1 S, +1 Melee Attack & ignores Pinning for this round!',
    }),
  };
}

export function getFighterWyrdPowers(
  fighter: SkirmishFighter,
  state?: Pick<SkirmishState, 'playerGuildAlliance' | 'enemyGuildAlliance'>
): WyrdPowerId[] {
  const guildAlliance = state
    ? fighter.team === 'player'
      ? state.playerGuildAlliance
      : state.enemyGuildAlliance
    : undefined;
  return getWyrdPowersForFighter(fighter.houseId, fighter.role, {
    outcastArchetype: fighter.outcastArchetype,
    guildAlliance,
    fighterVariantId: fighter.fighterVariantId,
    dramatisId: fighter.dramatisId,
    customPowers: fighter.wyrdPowers,
  }).map((p) => p.id);
}

export function executeWyrdPower(
  state: SkirmishState,
  casterId: string,
  powerId: WyrdPowerId,
  targetId?: string
): SkirmishState {
  const caster = state.fighters.find((f) => f.id === casterId);
  const power = WYRD_POWERS[powerId];
  if (!caster || !power || caster.condition !== 'standing' || caster.actionsRemaining < 1 || caster.activated) {
    return state;
  }

  const casterAlliance = caster.team === 'player' ? state.playerGuildAlliance : state.enemyGuildAlliance;
  const casterPatron = caster.team === 'player' ? state.playerChaosPatron : state.enemyChaosPatron;
  const casterRitual = caster.team === 'player' ? state.playerDarkRitualActive : state.enemyDarkRitualActive;
  const wyrdMasterBonus =
    (caster.houseId === 'outcasts' && caster.outcastArchetype === 'wyrd' ? 1 : 0) +
    (caster.fighterVariantId === 'outcast_wyrd' ? 1 : 0) +
    (caster.dramatisId === 'thaetos_23_2' ? 1 : 0) +
    (casterAlliance === 'psi_syndica' ? 1 : 0) +
    (casterRitual && casterPatron === 'tzeentch' && caster.houseId === 'chaos_helot' ? 1 : 0);

  // Delaque Psychoteric Choir: +1 Willpower per friendly Delaque within 3 tiles (max +3) & +2" (+1 tile) Wyrd range!
  const choirCount =
    caster.houseId === 'delaque'
      ? Math.min(
          3,
          state.fighters.filter(
            (a) =>
              a.id !== caster.id &&
              a.team === caster.team &&
              a.houseId === 'delaque' &&
              a.condition === 'standing' &&
              tileDistance(a.x, a.z, caster.x, caster.z) <= 3.15
          ).length
        )
      : 0;
  const remaining = caster.actionsRemaining - 1;
  const d1 = d6();
  const d2 = d6();
  const isPerilsDouble1 = d1 === 1 && d2 === 1;
  const isPerilsDouble6 = d1 === 6 && d2 === 6;
  const wpRoll = d1 + d2 + choirCount + wyrdMasterBonus;

  // Perils of the Warp on Double 1s: Power fails + S4 AP-1 Warp Backlash + Insanity check!
  if (isPerilsDouble1) {
    let casterW = caster.currentWounds;
    let casterCond: SkirmishFighter['condition'] = caster.condition;
    let casterInsane = Boolean(caster.insane);
    const effCasterT = Math.max(1, caster.stats.t - caster.fleshWounds);
    let tookBacklash = false;
    if (d6() >= woundTargetRoll(4, effCasterT)) {
      const svNeed = Math.max(2, caster.stats.sv + 1);
      if (svNeed > 6 || d6() < svNeed) {
        tookBacklash = true;
        casterW = Math.max(0, casterW - 1);
        if (casterW === 0) {
          casterCond = d6() >= 5 ? 'out_of_action' : 'seriously_injured';
        }
      }
    }
    if (casterCond !== 'out_of_action' && twoD6() < caster.stats.ld) {
      casterInsane = true;
    }
    const fighters = state.fighters.map((f) =>
      f.id === casterId
        ? {
            ...f,
            currentWounds: casterW,
            condition: casterCond,
            insane: casterInsane,
            actionsRemaining: casterCond === 'standing' ? remaining : 0,
            activated: casterCond !== 'standing' || remaining <= 0,
          }
        : f
    );
    return advanceTurnIfNeeded({
      ...state,
      fighters,
      pendingWyrdPower: null,
      actionMode: 'select',
      lastVfx: {
        id: `vfx_perils_${Date.now()}`,
        type: 'explosion',
        from: { x: caster.x, y: caster.elevation, z: caster.z },
        to: { x: caster.x, y: caster.elevation, z: caster.z },
        color: 0xe11d48,
        label: 'PERILS OF THE WARP!',
        subLabel: [
          'DOUBLE 1s',
          tookBacklash ? '-1W BACKLASH' : 'BACKLASH SAVED',
          casterInsane ? 'INSANE!' : null,
        ]
          .filter(Boolean)
          .join(' · '),
        isWyrd: true,
        isPerils: true,
        isInsane: casterInsane || undefined,
      },
      logs: appendLog(state, {
        round: state.round,
        team: caster.team,
        headline: `PERILS OF THE WARP! ${caster.name} miscast ${power.name} (1+1)`,
        detail: `Warp Backlash ${tookBacklash ? 'inflicted -1 Wound' : 'was resisted'}${
          casterInsane ? ' and drove the psyker INSANE' : ''
        }${casterCond === 'out_of_action' ? ' — OUT OF ACTION!' : '.'}`,
      }),
    });
  }

  if (wpRoll < caster.stats.ld && !isPerilsDouble6) {
    const fighters = state.fighters.map((f) =>
      f.id === casterId ? { ...f, actionsRemaining: remaining, activated: remaining <= 0 } : f
    );
    return advanceTurnIfNeeded({
      ...state,
      fighters,
      pendingWyrdPower: null,
      actionMode: 'select',
      logs: appendLog(state, {
        round: state.round,
        team: caster.team,
        headline: `${caster.name}'s ${power.name} fizzled`,
        detail: `Willpower test failed (${d1}+${d2}=${wpRoll}${choirCount > 0 ? ` incl. +${choirCount} Choir` : ''} vs Ld ${caster.stats.ld}+).`,
      }),
    });
  }

  // Psychic Deny: nearest standing rival Psyker within 18" (9 tiles) contests with a 2D6 Willpower roll-off!
  const rivalPsyker = state.fighters
    .filter(
      (e) =>
        e.team !== caster.team &&
        e.condition === 'standing' &&
        !e.blind &&
        !e.webbed &&
        getWyrdPowersForFighter(e.houseId, e.role, {
          outcastArchetype: e.outcastArchetype,
          guildAlliance: e.team === 'player' ? state.playerGuildAlliance : state.enemyGuildAlliance,
          fighterVariantId: e.fighterVariantId,
          dramatisId: e.dramatisId,
          customPowers: e.wyrdPowers,
        }).length > 0 &&
        tileDistance(e.x, e.z, caster.x, caster.z) <= 9.25
    )
    .sort((a, b) => tileDistance(a.x, a.z, caster.x, caster.z) - tileDistance(b.x, b.z, caster.x, caster.z))[0];
  if (rivalPsyker && !isPerilsDouble6) {
    const denyRoll = twoD6();
    if (denyRoll > wpRoll) {
      const fighters = state.fighters.map((f) =>
        f.id === casterId ? { ...f, actionsRemaining: remaining, activated: remaining <= 0 } : f
      );
      return advanceTurnIfNeeded({
        ...state,
        fighters,
        pendingWyrdPower: null,
        actionMode: 'select',
        lastVfx: {
          id: `vfx_deny_${Date.now()}`,
          type: 'shot',
          from: { x: rivalPsyker.x, y: rivalPsyker.elevation, z: rivalPsyker.z },
          to: { x: caster.x, y: caster.elevation, z: caster.z },
          denyFrom: { x: rivalPsyker.x, y: rivalPsyker.elevation, z: rivalPsyker.z },
          color: 0x22d3ee,
          label: 'PSYCHIC DENY!',
          subLabel: `${rivalPsyker.name.toUpperCase()} (${denyRoll} vs ${wpRoll})`,
          isWyrd: true,
          isPsychicDeny: true,
        },
        logs: appendLog(state, {
          round: state.round,
          team: rivalPsyker.team,
          headline: `${rivalPsyker.name} DENIED ${caster.name}'s ${power.name}!`,
          detail: `Psychic Deny roll-off succeeded (${denyRoll} vs ${wpRoll}) within 18" — warp power cancelled!`,
        }),
      });
    }
  }

  // Double 6s Supercharge + Warp Backlash helper (applied if Double 6s was rolled)
  const applyDouble6Perils = (resState: SkirmishState): SkirmishState => {
    if (!isPerilsDouble6) return resState;
    const backlashHit = d6() <= 3;
    const updatedFighters = resState.fighters.map((f) => {
      if (f.id !== casterId) return f;
      let nextW = f.currentWounds;
      let nextCond = f.condition;
      if (backlashHit) {
        nextW = Math.max(0, nextW - 1);
        if (nextW === 0) {
          nextCond = d6() >= 5 ? 'out_of_action' : 'seriously_injured';
        }
      }
      return {
        ...f,
        currentWounds: nextW,
        condition: nextCond,
        actionsRemaining: nextCond === 'standing' ? Math.min(2, f.actionsRemaining + 1) : 0,
        activated: nextCond !== 'standing',
      };
    });
    const lastVfx = resState.lastVfx
      ? {
          ...resState.lastVfx,
          isPerils: true,
          subLabel: [
            'DOUBLE 6s SUPERCHARGE!',
            backlashHit ? 'CASTER -1W BACKLASH' : 'BACKLASH RESISTED',
            resState.lastVfx.subLabel || null,
          ]
            .filter(Boolean)
            .join(' · '),
        }
      : resState.lastVfx;
    return {
      ...resState,
      fighters: updatedFighters,
      lastVfx,
      logs: appendLog(resState, {
        round: resState.round,
        team: caster.team,
        headline: `SUPERCHARGED PERILS (6+6)! ${caster.name} overchanneled ${power.name}`,
        detail: `Power surged (+1 bonus AP/Dmg)${
          backlashHit ? ', but Warp Backlash inflicted -1W on the caster!' : ' and caster resisted Warp Backlash!'
        }`,
      }),
    };
  };

  // --- SELF POWERS (Buffs, Heals, Teleports, Self-Centered AoEs) ---
  if (power.targetMode === 'self') {
    // 1) Self Heals / Action / Reload Utility Powers
    if (
      powerId === 'flesh_mend' ||
      powerId === 'snap_back' ||
      powerId === 'echoes_of_the_past' ||
      powerId === 'warp_speed' ||
      powerId === 'repair_automaton'
    ) {
      let extraAp = 0;
      let detail = '';
      let vfxLabel = power.name.toUpperCase();
      let vfxSub = 'WYRD SURGE';
      let vfxColor = 0x38bdf8;
      let healTargetId = casterId;

      if (powerId === 'flesh_mend') {
        vfxColor = 0x22c55e;
        vfxSub = '+1 WOUND · CLEAR FW';
        detail = `Willpower ${wpRoll}/${caster.stats.ld}+ — restored +1 Wound & cleared 1 Flesh Wound.`;
      } else if (powerId === 'snap_back') {
        vfxColor = 0x38bdf8;
        vfxSub = 'TIME REWOUND · +1W · CLEANSED';
        detail = `Willpower ${wpRoll}/${caster.stats.ld}+ — rewound trauma (+1W, cleared Blaze/Concussion/Broken).`;
      } else if (powerId === 'echoes_of_the_past') {
        vfxColor = 0x60a5fa;
        vfxSub = 'ALL WEAPONS RELOADED';
        detail = `Willpower ${wpRoll}/${caster.stats.ld}+ — restored all dry/jammed weapons & gained Aim.`;
      } else if (powerId === 'warp_speed') {
        extraAp = 2;
        vfxColor = 0x0ea5e9;
        vfxSub = '+1 NET AP · QUICKENED';
        detail = `Willpower ${wpRoll}/${caster.stats.ld}+ — accelerated time (+1 net Action Point & +2 Move).`;
      } else {
        const woundedAlly = state.fighters
          .filter(
            (a) =>
              a.team === caster.team &&
              a.condition !== 'out_of_action' &&
              (a.currentWounds < a.stats.w || a.outOfAmmoIds.length > 0) &&
              tileDistance(a.x, a.z, caster.x, caster.z) <= 4.25
          )
          .sort((a, b) => a.currentWounds - b.currentWounds)[0];
        if (woundedAlly) healTargetId = woundedAlly.id;
        vfxColor = 0xf59e0b;
        vfxSub = 'REPAIRED +1W · RELOADED';
        detail = `Willpower ${wpRoll}/${caster.stats.ld}+ — repaired ${woundedAlly ? woundedAlly.name : caster.name} (+1W & reloaded weapons).`;
      }

      const fighters = state.fighters.map((f) => {
        if (f.id === casterId) {
          const nextAp = Math.min(3, remaining + extraAp);
          return {
            ...f,
            currentWounds:
              powerId === 'flesh_mend' || powerId === 'snap_back' || (powerId === 'repair_automaton' && healTargetId === casterId)
                ? Math.min(f.stats.w, f.currentWounds + 1)
                : f.currentWounds,
            fleshWounds:
              powerId === 'flesh_mend' || powerId === 'snap_back' ? Math.max(0, f.fleshWounds - 1) : f.fleshWounds,
            onFire: powerId === 'snap_back' ? false : f.onFire,
            concussed: powerId === 'snap_back' ? false : f.concussed,
            broken: powerId === 'snap_back' ? false : f.broken,
            outOfAmmoIds:
              powerId === 'echoes_of_the_past' || (powerId === 'repair_automaton' && healTargetId === casterId)
                ? []
                : f.outOfAmmoIds,
            aimed: powerId === 'echoes_of_the_past' ? true : f.aimed,
            quickenedActive: powerId === 'warp_speed' ? true : f.quickenedActive,
            actionsRemaining: nextAp,
            activated: nextAp <= 0,
          };
        }
        if (powerId === 'repair_automaton' && f.id === healTargetId) {
          return {
            ...f,
            currentWounds: Math.min(f.stats.w, f.currentWounds + 1),
            outOfAmmoIds: [],
          };
        }
        return f;
      });

      return advanceTurnIfNeeded(
        applyDouble6Perils({
          ...state,
          fighters,
          pendingWyrdPower: null,
          actionMode: 'select',
          lastVfx: {
            id: `vfx_wyrd_${Date.now()}`,
            type: 'smoke',
            from: { x: caster.x, y: caster.elevation, z: caster.z },
            to: { x: caster.x, y: caster.elevation, z: caster.z },
            color: vfxColor,
            label: vfxLabel,
            subLabel: vfxSub,
            isWyrd: true,
          },
          logs: appendLog(state, {
            round: state.round,
            team: caster.team,
            headline: `${caster.name} manifested ${power.name}`,
            detail,
          }),
        })
      );
    }

    // 2) Self-Centered AoE / Disruption Powers (shockwave, terrifying_scream, spatial_psychosis, shadow_step, penumbral_mirror)
    if (
      powerId === 'shockwave' ||
      powerId === 'terrifying_scream' ||
      powerId === 'spatial_psychosis' ||
      powerId === 'shadow_step' ||
      powerId === 'penumbral_mirror'
    ) {
      const aoeRadius = powerId === 'terrifying_scream' || powerId === 'spatial_psychosis' ? 4.25 : 3.25;
      const nearbyEnemies = state.fighters.filter(
        (e) =>
          e.team !== caster.team &&
          e.condition !== 'out_of_action' &&
          tileDistance(e.x, e.z, caster.x, caster.z) <= aoeRadius
      );
      const affectedIds = new Set(nearbyEnemies.map((e) => e.id));

      // shadow_step / penumbral_mirror also spawns a protective Smoke Cloud on caster's tile!
      const extraSmoke: SmokeCloud[] =
        powerId === 'shadow_step' || powerId === 'penumbral_mirror'
          ? [...state.smokeClouds, { id: `smoke_wyrd_${Date.now()}`, x: caster.x, z: caster.z, elevation: caster.elevation, roundsLeft: 2 }]
          : state.smokeClouds;

      const fighters = state.fighters.map((f) => {
        if (f.id === casterId) {
          return {
            ...f,
            psychicShroud: powerId === 'shadow_step' || powerId === 'penumbral_mirror' ? true : f.psychicShroud,
            darkShieldActive: powerId === 'penumbral_mirror' ? true : f.darkShieldActive,
            actionsRemaining: remaining,
            activated: remaining <= 0,
          };
        }
        if (affectedIds.has(f.id)) {
          if (powerId === 'shockwave') {
            const effT = Math.max(1, f.stats.t - f.fleshWounds);
            const tookDmg = d6() >= woundTargetRoll(4, effT) && (f.stats.sv + 1 > 6 || d6() < f.stats.sv + 1) ? 1 : 0;
            const nW = Math.max(0, f.currentWounds - tookDmg);
            const nCond: SkirmishFighter['condition'] =
              nW === 0 ? 'seriously_injured' : f.condition === 'standing' ? 'pinned' : f.condition;
            return { ...f, currentWounds: nW, condition: nCond, concussed: true };
          }
          if (powerId === 'terrifying_scream') {
            return {
              ...f,
              condition: f.condition === 'standing' ? ('pinned' as const) : f.condition,
              broken: twoD6() < f.stats.cl ? true : f.broken,
              concussed: true,
            };
          }
          if (powerId === 'spatial_psychosis') {
            return {
              ...f,
              condition: f.condition === 'standing' ? ('pinned' as const) : f.condition,
              concussed: true,
              onOverwatch: false,
            };
          }
        }
        return f;
      });

      const vfxColor =
        powerId === 'shockwave'
          ? 0x38bdf8
          : powerId === 'terrifying_scream'
          ? 0xe11d48
          : powerId === 'spatial_psychosis'
          ? 0xa855f7
          : 0x6366f1;
      const vfxSub =
        powerId === 'shadow_step' || powerId === 'penumbral_mirror'
          ? 'SHADOW VEIL + SMOKE CLOUD'
          : `${nearbyEnemies.length} FOE${nearbyEnemies.length === 1 ? '' : 'S'} DISRUPTED`;

      return advanceTurnIfNeeded(
        applyDouble6Perils({
          ...state,
          fighters,
          smokeClouds: extraSmoke,
          pendingWyrdPower: null,
          actionMode: 'select',
          lastVfx: {
            id: `vfx_wyrd_${Date.now()}`,
            type: powerId === 'shockwave' ? 'explosion' : 'smoke',
            from: { x: caster.x, y: caster.elevation, z: caster.z },
            to: { x: caster.x, y: caster.elevation, z: caster.z },
            color: vfxColor,
            label: power.name.toUpperCase(),
            subLabel: vfxSub,
            isWyrd: true,
          },
          logs: appendLog(state, {
            round: state.round,
            team: caster.team,
            headline: `${caster.name} unleashed ${power.name}`,
            detail: `Willpower ${wpRoll}/${caster.stats.ld}+ — ${vfxSub}.`,
          }),
        })
      );
    }

    // 3) Self Buffs (psychic_shroud, dark_shield, iron_arm, quickening, arachnosis, hammerhand, fire_shield, levitation, overcharge_weapon, scrambler_field, telemetry_link, unbreakable_mirror, warp_strength, time_warp, precognition, psychic_assault_aura)
    const fighters = state.fighters.map((f) => {
      if (f.id !== casterId) return f;
      return {
        ...f,
        psychicShroud: powerId === 'psychic_shroud' ? true : f.psychicShroud,
        darkShieldActive: powerId === 'dark_shield' ? true : f.darkShieldActive,
        ironArmActive: powerId === 'iron_arm' ? true : f.ironArmActive,
        quickenedActive: powerId === 'quickening' ? true : f.quickenedActive,
        arachnosisActive: powerId === 'arachnosis' ? true : f.arachnosisActive,
        hammerhandActive: powerId === 'hammerhand' ? true : f.hammerhandActive,
        fireShieldActive: powerId === 'fire_shield' ? true : f.fireShieldActive,
        levitatingActive: powerId === 'levitation' ? true : f.levitatingActive,
        overchargeActive: powerId === 'overcharge_weapon' ? true : f.overchargeActive,
        scramblerActive: powerId === 'scrambler_field' ? true : f.scramblerActive,
        telemetryActive: powerId === 'telemetry_link' ? true : f.telemetryActive,
        unbreakableMirrorActive: powerId === 'unbreakable_mirror' ? true : f.unbreakableMirrorActive,
        warpStrengthActive: powerId === 'warp_strength' ? true : f.warpStrengthActive,
        timeWarpActive: powerId === 'time_warp' ? true : f.timeWarpActive,
        aimed: powerId === 'telemetry_link' ? true : f.aimed,
        actionsRemaining: remaining,
        activated: remaining <= 0,
      };
    });

    const buffMeta: Record<string, { color: number; sub: string }> = {
      iron_arm: { color: 0x22c55e, sub: '+2 S · +1 T' },
      quickening: { color: 0x38bdf8, sub: '+2 MOVE · +1 ATK' },
      arachnosis: { color: 0x4ade80, sub: 'CLIMB · TOXIN MELEE' },
      hammerhand: { color: 0x22c55e, sub: '+2 S · MELEE KNOCKBACK' },
      dark_shield: { color: 0x60a5fa, sub: '+2 ARMOR SAVE' },
      levitation: { color: 0x38bdf8, sub: 'FLY · +2 MOVE' },
      fire_shield: { color: 0xf97316, sub: '+1 SAVE · -1 HIT · BLAZE AURA' },
      overcharge_weapon: { color: 0xeab308, sub: '+1 S · -1 AP WEAPONS' },
      scrambler_field: { color: 0xfacc15, sub: '-1 INCOMING HIT' },
      telemetry_link: { color: 0x38bdf8, sub: '+2 HIT · IGNORES COVER/DARK' },
      unbreakable_mirror: { color: 0x818cf8, sub: 'BLOCKS 1ST HIT · +2 SAVE' },
      warp_strength: { color: 0xdc2626, sub: '+2 S · +1 ATK · PIN IMMUNE' },
      time_warp: { color: 0x38bdf8, sub: '+2 MOVE · +1 ATK · PIN IMMUNE' },
      precognition: { color: 0x60a5fa, sub: '+2 SAVE · -2 HIT · AIMED' },
      psychic_shroud: { color: 0x818cf8, sub: choirCount > 0 ? `CHOIR +${choirCount} · -2 HIT` : '-2 TO BE HIT' },
    };
    const meta = buffMeta[powerId] || { color: 0x818cf8, sub: 'WYRD BUFF ACTIVE' };

    return advanceTurnIfNeeded(
      applyDouble6Perils({
        ...state,
        fighters,
        pendingWyrdPower: null,
        actionMode: 'select',
        lastVfx: {
          id: `vfx_wyrd_${Date.now()}`,
          type: 'smoke',
          from: { x: caster.x, y: caster.elevation, z: caster.z },
          to: { x: caster.x, y: caster.elevation, z: caster.z },
          color: meta.color,
          label: power.name.toUpperCase(),
          subLabel: meta.sub,
          isWyrd: true,
        },
        logs: appendLog(state, {
          round: state.round,
          team: caster.team,
          headline: `${caster.name} manifested ${power.name}`,
          detail: `Willpower ${wpRoll}/${caster.stats.ld}+ passed — ${meta.sub} active until next round.`,
        }),
      })
    );
  }

  // --- TARGETED ENEMY WYRD POWERS ---
  const target = state.fighters.find(
    (f) => f.id === targetId && f.team !== caster.team && f.condition !== 'out_of_action'
  );
  if (!target) return state;
  const dist = tileDistance(caster.x, caster.z, target.x, target.z);
  const effectiveRange = power.rangeTiles + (choirCount >= 1 ? 1 : 0);
  if (dist > effectiveRange + 0.35) return state;

  // 4) Control / Debuff / Stasis / Madness Powers
  if (
    powerId === 'hypnosis' ||
    powerId === 'hallucinations' ||
    powerId === 'freeze_time' ||
    powerId === 'chrono_crystal' ||
    powerId === 'maddening_visions' ||
    powerId === 'eternal_slumber' ||
    powerId === 'phantom_whisper' ||
    powerId === 'false_orders' ||
    powerId === 'mass_hypnosis'
  ) {
    const isMass = powerId === 'mass_hypnosis';
    const isBrokenEffect =
      powerId === 'hallucinations' || powerId === 'maddening_visions' || powerId === 'phantom_whisper';
    const isChronoSlow = powerId === 'chrono_crystal' || powerId === 'freeze_time';
    const isStunEnd = powerId === 'eternal_slumber' || powerId === 'false_orders';

    const secondaryIds = isMass
      ? state.fighters
          .filter(
            (e) =>
              e.id !== target.id &&
              e.team !== caster.team &&
              e.condition !== 'out_of_action' &&
              tileDistance(e.x, e.z, target.x, target.z) <= 2.15
          )
          .map((e) => e.id)
      : [];

    const fighters = state.fighters.map((f) => {
      if (f.id === casterId) {
        return { ...f, actionsRemaining: remaining, activated: remaining <= 0 };
      }
      if (f.id === target.id || secondaryIds.includes(f.id)) {
        return {
          ...f,
          condition: f.condition === 'standing' ? ('pinned' as const) : f.condition,
          concussed: true,
          broken: isBrokenEffect ? true : f.broken,
          chronoSlowed: isChronoSlow ? true : f.chronoSlowed,
          onOverwatch: false,
          disarmed: powerId === 'false_orders' ? true : f.disarmed,
          actionsRemaining: isStunEnd ? 0 : f.actionsRemaining,
          activated: isStunEnd ? true : f.activated,
        };
      }
      return f;
    });

    const vfxColor = isChronoSlow ? 0x38bdf8 : isBrokenEffect ? 0xe11d48 : 0xa855f7;
    const subTxt = isMass
      ? `HYPNOTIZED ${1 + secondaryIds.length} TARGETS`
      : isStunEnd
      ? 'ACTIVATION LOST · PINNED'
      : isChronoSlow
      ? 'CHRONO-SLOW (-1M/-2 HIT) · NO OW'
      : isBrokenEffect
      ? 'BROKEN · PINNED · -1 AP'
      : 'PINNED · CONCUSSED';

    return advanceTurnIfNeeded(
      applyDouble6Perils({
        ...state,
        fighters,
        pendingWyrdPower: null,
        actionMode: 'select',
        lastVfx: {
          id: `vfx_wyrd_${Date.now()}`,
          type: 'shot',
          weaponVisual: 'web',
          attackerId: caster.id,
          targetId: target.id,
          from: { x: caster.x, y: caster.elevation, z: caster.z },
          to: { x: target.x, y: target.elevation, z: target.z },
          color: vfxColor,
          label: `${power.name.toUpperCase()}!`,
          subLabel: subTxt,
          isWyrd: true,
        },
        logs: appendLog(state, {
          round: state.round,
          team: caster.team,
          headline: `${caster.name} cast ${power.name} on ${target.name}`,
          detail: `Willpower ${wpRoll}/${caster.stats.ld}+ — ${subTxt}.`,
        }),
      })
    );
  }

  // 5) Jam / Technomancy Sabotage Powers (sabotage_weapon, machine_curse)
  if (powerId === 'sabotage_weapon' || powerId === 'machine_curse') {
    const jamWeps =
      powerId === 'machine_curse'
        ? target.weapons.filter((w) => w.category !== 'Melee' && !target.outOfAmmoIds.includes(w.id))
        : [
            target.weapons.find((w) => w.id === target.selectedWeaponId && w.category !== 'Melee') ||
              target.weapons.find((w) => w.category !== 'Melee' && !target.outOfAmmoIds.includes(w.id)),
          ].filter((w): w is Weapon => Boolean(w));

    let newWounds = target.currentWounds;
    let newCond = target.condition;
    let killed = false;
    const hitStr = powerId === 'machine_curse' ? 4 : 3;
    if (d6() >= woundTargetRoll(hitStr, Math.max(1, target.stats.t - target.fleshWounds))) {
      newWounds = Math.max(0, newWounds - 1);
      if (newWounds === 0) {
        newCond = d6() >= 5 ? 'out_of_action' : 'seriously_injured';
        killed = newCond === 'out_of_action';
      }
    }
    const jamIds = jamWeps.map((w) => w.id);
    const fighters = state.fighters.map((f) => {
      if (f.id === casterId) {
        return { ...f, actionsRemaining: remaining, activated: remaining <= 0 };
      }
      if (f.id === target.id) {
        return {
          ...f,
          currentWounds: newWounds,
          condition: newCond,
          concussed: powerId === 'machine_curse' ? true : f.concussed,
          outOfAmmoIds: Array.from(new Set([...f.outOfAmmoIds, ...jamIds])),
        };
      }
      return f;
    });
    return advanceTurnIfNeeded(
      applyDouble6Perils({
        ...state,
        fighters,
        pendingWyrdPower: null,
        actionMode: 'select',
        lastVfx: {
          id: `vfx_wyrd_${Date.now()}`,
          type: 'shot',
          weaponVisual: 'las',
          attackerId: caster.id,
          targetId: target.id,
          from: { x: caster.x, y: caster.elevation, z: caster.z },
          to: { x: target.x, y: target.elevation, z: target.z },
          color: 0xeab308,
          label: power.name.toUpperCase(),
          subLabel: jamWeps.length > 0 ? `${jamWeps.map((w) => w.name).join(', ').toUpperCase()} JAMMED` : 'SYSTEM SHORTED',
          isJammed: jamWeps.length > 0,
          isWyrd: true,
        },
        logs: appendLog(state, {
          round: state.round,
          team: caster.team,
          headline: `${caster.name} cast ${power.name} on ${target.name}`,
          detail: `Willpower ${wpRoll}/${caster.stats.ld}+ — ${jamWeps.length > 0 ? `jammed ${jamWeps.map((w) => w.name).join(', ')}` : 'shorted gear'}${newWounds < target.currentWounds ? ` & dealt 1W` : ''}${killed ? ' (OOA!)' : ''}!`,
        }),
      })
    );
  }

  // 6) Offensive / Damage / Blast / Drain Powers
  const isFirePower =
    powerId === 'scouring' ||
    powerId === 'flame_blast' ||
    powerId === 'molten_beam' ||
    powerId === 'spontaneous_combustion' ||
    powerId === 'wall_of_flame' ||
    powerId === 'warp_flame_storm';
  const isBlastPower =
    powerId === 'flame_blast' ||
    powerId === 'force_blast' ||
    powerId === 'wall_of_flame' ||
    powerId === 'warp_flame_storm' ||
    powerId === 'bio_lightning';
  const isKnockbackPower = powerId === 'assail' || powerId === 'force_blast';
  const isDrainPower = powerId === 'void_siphon';
  const ignoresArmor = powerId === 'crush' || powerId === 'void_siphon' || powerId === 'suicidal_embrace';

  const powerStr =
    powerId === 'molten_beam'
      ? 7
      : powerId === 'crush' || powerId === 'spontaneous_combustion'
      ? 6
      : powerId === 'mind_control' || powerId === 'bio_lightning' || powerId === 'warp_flame_storm' || powerId === 'suicidal_embrace'
      ? 5
      : 4;
  const powerApPen =
    (ignoresArmor
      ? 6
      : powerId === 'molten_beam'
      ? 3
      : powerId === 'mind_control' || powerId === 'spontaneous_combustion' || powerId === 'warp_flame_storm'
      ? 2
      : 1) + (isPerilsDouble6 ? 1 : 0);
  const powerDmg = (powerId === 'molten_beam' || powerId === 'crush' ? 2 : 1) + (isPerilsDouble6 ? 1 : 0);

  const splashIds = isBlastPower
    ? state.fighters
        .filter(
          (f) =>
            f.id !== target.id &&
            f.id !== caster.id &&
            f.team !== caster.team &&
            f.condition !== 'out_of_action' &&
            tileDistance(f.x, f.z, target.x, target.z) <= (powerId === 'warp_flame_storm' ? 2.15 : 1.65)
        )
        .map((f) => f.id)
    : [];

  let newWounds = target.currentWounds;
  let newCond: SkirmishFighter['condition'] =
    target.condition === 'standing' ? 'pinned' : target.condition;
  let killed = false;
  const effT = Math.max(1, target.stats.t - target.fleshWounds);
  if (d6() >= woundTargetRoll(powerStr, effT)) {
    let sv = ignoresArmor ? 7 : Math.max(2, target.stats.sv + powerApPen);
    if (!ignoresArmor && (hasWargear(target, 'conversion_field') || hasWargear(target, 'displacer_field'))) {
      sv = Math.min(sv, 4);
    } else if (!ignoresArmor && (hasWargear(target, 'refractor_field') || target.bruteVariantId === 'arachni_rig')) {
      sv = Math.min(sv, 5);
    }
    if (sv > 6 || d6() < sv) {
      newWounds = Math.max(0, newWounds - powerDmg);
      if (newWounds === 0) {
        if (d6() >= 5 || target.condition === 'seriously_injured' || powerId === 'molten_beam') {
          newCond = 'out_of_action';
          killed = true;
        } else {
          newCond = 'seriously_injured';
        }
      }
    }
  }

  let assailX = target.x;
  let assailZ = target.z;
  let assailElev = target.elevation;
  if (isKnockbackPower && !killed) {
    const kLen = Math.max(0.01, tileDistance(caster.x, caster.z, target.x, target.z));
    const kx = Math.max(0, Math.min(state.arena.width - 1, snapQuarterCoord(target.x + (target.x - caster.x) / kLen)));
    const kz = Math.max(0, Math.min(state.arena.depth - 1, snapQuarterCoord(target.z + (target.z - caster.z) / kLen)));
    const kTile = getTile(state.arena, kx, kz);
    if (
      kTile &&
      kTile.type !== 'blocked' &&
      kTile.type !== 'sump' &&
      !isTileOccupied(state.fighters, kx, kz, target.id, getEffectiveTileElevation(state, kTile))
    ) {
      assailX = kx;
      assailZ = kz;
      assailElev = getEffectiveTileElevation(state, kTile);
    }
  }

  const wyrdDmg = Math.max(0, target.currentWounds - newWounds);
  const drainHeal = isDrainPower && wyrdDmg > 0 ? 1 : 0;
  const fighters = state.fighters.map((f) => {
    if (f.id === casterId) {
      return {
        ...f,
        currentWounds: Math.min(f.stats.w, f.currentWounds + drainHeal),
        actionsRemaining: remaining,
        activated: remaining <= 0,
        killsThisBattle: f.killsThisBattle + (killed ? 1 : 0),
        xpEarnedThisBattle: f.xpEarnedThisBattle + (killed ? 2 : 1),
        battleStats: addBattleStats(f, {
          woundsDealt: wyrdDmg,
          rangedWounds: wyrdDmg,
          kills: killed ? 1 : 0,
        }),
      };
    }
    if (f.id === target.id) {
      return {
        ...f,
        x: assailX,
        z: assailZ,
        elevation: assailElev,
        currentWounds: newWounds,
        condition: newCond,
        concussed: powerId === 'bio_lightning' || powerId === 'suicidal_embrace' ? true : f.concussed,
        onFire: isFirePower && newCond !== 'out_of_action' && d6() >= 3 ? true : f.onFire,
        battleStats: addBattleStats(f, { damageTaken: wyrdDmg }),
      };
    }
    if (splashIds.includes(f.id)) {
      const sW = d6() >= 4 ? Math.max(0, f.currentWounds - 1) : f.currentWounds;
      const sCond: SkirmishFighter['condition'] =
        sW === 0 ? 'seriously_injured' : f.condition === 'standing' ? 'pinned' : f.condition;
      return {
        ...f,
        currentWounds: sW,
        condition: sCond,
        onFire: isFirePower && d6() >= 4 ? true : f.onFire,
        concussed: powerId === 'bio_lightning' ? true : f.concussed,
      };
    }
    return f;
  });

  const vfxColor = isFirePower ? 0xf97316 : isKnockbackPower ? 0x60a5fa : powerId === 'bio_lightning' ? 0x38bdf8 : 0xc084fc;
  const vfxLabel = killed
    ? `${power.name.toUpperCase()} OOA!`
    : wyrdDmg > 0
    ? `${power.name.toUpperCase()} -${wyrdDmg}W`
    : `${power.name.toUpperCase()} PIN!`;

  return advanceTurnIfNeeded(
    applyDouble6Perils({
      ...state,
      fighters,
      pendingWyrdPower: null,
      actionMode: 'select',
      killFeed: killed
        ? appendKillEvents(state, [
          {
            round: state.round,
            killerId: caster.id,
            killerName: caster.name,
            killerTeam: caster.team,
            killerHouseId: caster.houseId,
            victimId: target.id,
            victimName: target.name,
            victimTeam: target.team,
            victimHouseId: target.houseId,
            weaponName: power.name,
            method: 'wyrd',
          },
        ])
      : state.killFeed,
    lastVfx: {
      id: `vfx_wyrd_${Date.now()}`,
      type: killed ? 'ooa' : isBlastPower ? 'explosion' : 'shot',
      weaponVisual: isFirePower ? 'flamer' : 'plasma',
      attackerId: caster.id,
      targetId: target.id,
      from: { x: caster.x, y: caster.elevation, z: caster.z },
      to: { x: target.x, y: target.elevation, z: target.z },
      color: vfxColor,
      label: vfxLabel,
      subLabel: drainHeal > 0 ? 'DRAINED +1W' : power.name.toUpperCase(),
      isCrit: killed || wyrdDmg >= 2,
      isBlast: isBlastPower,
      isBlaze: isFirePower,
      isKnockback: isKnockbackPower,
      isWyrd: true,
      isFirstBlood: (state.killFeed?.length || 0) === 0 && killed,
      weaponName: power.name,
      killerName: caster.name,
      victimName: target.name,
    },
    logs: appendLog(state, {
      round: state.round,
      team: caster.team,
      headline: `${caster.name} unleashed ${power.name} on ${target.name}`,
      detail: killed
        ? `Willpower ${wpRoll}/${caster.stats.ld}+ — ${target.name} collapsed Out of Action!`
        : `Willpower ${wpRoll}/${caster.stats.ld}+ — ${power.name} struck ${target.name}${splashIds.length > 0 ? ` (+${splashIds.length} blast splash)` : ''}${drainHeal > 0 ? ' & drained +1W' : ''} (${newWounds}W left).`,
      }),
    })
  );
}

export function executeVoluntaryBottle(
  state: SkirmishState,
  team: 'player' | 'enemy'
): SkirmishState {
  if (state.phase !== 'battle' || state.status !== 'active' || state.round < 2) return state;
  if ((team === 'player' && state.playerBottled) || (team === 'enemy' && state.enemyBottled)) {
    return state;
  }

  const brokenNames: string[] = [];
  const fighters = state.fighters.map((f) => {
    if (f.team !== team || f.condition === 'out_of_action' || f.condition === 'seriously_injured') {
      return f;
    }
    const coolBonus = f.houseId === 'orlock' ? 2 : 0;
    if (twoD6() + coolBonus < f.stats.cl) {
      brokenNames.push(f.name);
      return { ...f, broken: true };
    }
    return f;
  });

  const gangName = team === 'player' ? state.playerGangName : state.enemyGangName;
  return {
    ...state,
    playerBottled: team === 'player' ? true : state.playerBottled,
    enemyBottled: team === 'enemy' ? true : state.enemyBottled,
    fighters,
    logs: appendLog(state, {
      round: state.round,
      team,
      headline: `${gangName} Voluntarily Bottled Out!`,
      detail:
        brokenNames.length > 0
          ? `Tactical withdrawal called — Broken & fleeing: ${brokenNames.join(', ')}.`
          : `Tactical withdrawal called — all remaining fighters held Cool for now.`,
    }),
  };
}

export function executeBrokenFlee(state: SkirmishState, fighterId: string): SkirmishState {
  const fighter = state.fighters.find((f) => f.id === fighterId);
  if (!fighter || !fighter.broken || fighter.activated) return state;

  const homeEdgeZ = fighter.team === 'player' ? state.arena.depth - 1 : 0;
  // Already on home edge -> flees off the sector!
  if (Math.abs(fighter.z - homeEdgeZ) <= 1) {
    const fighters = state.fighters.map((f) =>
      f.id === fighterId
        ? { ...f, condition: 'out_of_action' as const, actionsRemaining: 0, activated: true }
        : f
    );
    return advanceTurnIfNeeded({
      ...state,
      fighters,
      actionMode: 'select',
      logs: appendLog(state, {
        round: state.round,
        team: fighter.team,
        headline: `${fighter.name} fled the sector!`,
        detail: 'Broken fighter withdrew safely past their deployment edge.',
      }),
    });
  }

  // Sprint toward home edge
  const reachable = getReachableTiles(state, fighter, 1);
  if (reachable.length === 0) {
    return executeEndActivation(state, fighterId);
  }
  const best = reachable.reduce((acc, curr) =>
    Math.abs(curr.z - homeEdgeZ) < Math.abs(acc.z - homeEdgeZ) ? curr : acc
  );
  const destTile = getTile(state.arena, best.x, best.z)!;
  const escaped = Math.abs(best.z - homeEdgeZ) <= 0.35;
  const fighters = state.fighters.map((f) =>
    f.id === fighterId
      ? {
          ...f,
          x: best.x,
          z: best.z,
          elevation: destTile.elevation,
          facing: Math.atan2(best.x - fighter.x, best.z - fighter.z),
          condition: escaped ? ('out_of_action' as const) : ('standing' as const),
          actionsRemaining: 0,
          activated: true,
        }
      : f
  );

  return advanceTurnIfNeeded({
    ...state,
    fighters,
    actionMode: 'select',
    logs: appendLog(state, {
      round: state.round,
      team: fighter.team,
      headline: escaped ? `${fighter.name} fled off-board!` : `${fighter.name} fell back (Broken)`,
      detail: escaped
        ? 'Broken fighter escaped past the deployment edge.'
        : `Fled toward home edge (${best.x}, ${best.z}). Tests Rally at end of round.`,
    }),
  });
}

// --- CAWDOR FAITH ACTS, ASH WASTE NOMAD ASH STORM & SHOOTABLE PROMETHIUM BARRELS ---

export function executeCawdorFaithAct(
  state: SkirmishState,
  fighterId: string,
  actId: FaithActId
): SkirmishState {
  const fighter = state.fighters.find((f) => f.id === fighterId);
  const act = CAWDOR_FAITH_ACTS[actId];
  if (!fighter || !act || fighter.houseId !== 'cawdor' || fighter.condition === 'out_of_action') {
    return state;
  }
  const pool = state.cawdorFaithDice?.[fighter.team] ?? 0;
  if (pool < act.faithCost) return state;

  const nextFaith = {
    player: state.cawdorFaithDice?.player ?? 0,
    enemy: state.cawdorFaithDice?.enemy ?? 0,
    [fighter.team]: pool - act.faithCost,
  };

  let detail = '';
  let vfxLabel = act.name.toUpperCase();
  const fighters = state.fighters.map((f) => {
    if (f.id !== fighterId) return f;
    if (actId === 'emperors_wrath') {
      detail = 'Next attack this activation gains Blaze and +1 to Wound rolls!';
      return { ...f, blessedWrath: true };
    }
    if (actId === 'path_of_fanatic') {
      detail = 'Miraculous zeal: stood up, cleared Broken, and gained +1 Move (Stimmed)!';
      return {
        ...f,
        condition: f.condition === 'pinned' ? ('standing' as const) : f.condition,
        broken: false,
        stimmed: true,
      };
    }
    // sacred_devotion
    detail = 'Restored +1 Wound / cleared 1 Flesh Wound & auto-passes Cool/Bottle this round!';
    return {
      ...f,
      currentWounds: Math.min(f.stats.w, f.currentWounds + 1),
      fleshWounds: Math.max(0, f.fleshWounds - 1),
      blessedDevotion: true,
    };
  });

  return {
    ...state,
    cawdorFaithDice: nextFaith,
    fighters,
    lastVfx: {
      id: `vfx_faith_${Date.now()}`,
      type: 'blaze',
      from: { x: fighter.x, y: fighter.elevation, z: fighter.z },
      to: { x: fighter.x, y: fighter.elevation, z: fighter.z },
      color: 0xf59e0b,
      label: vfxLabel,
      subLabel: `-${act.faithCost} FAITH DICE`,
    },
    logs: appendLog(state, {
      round: state.round,
      team: fighter.team,
      headline: `Act of Faith: ${fighter.name} invoked ${act.name} (0 AP)!`,
      detail,
    }),
  };
}

export function canSummonAshStorm(state: SkirmishState, fighter: SkirmishFighter): boolean {
  if (fighter.houseId !== 'nomads') return false;
  if (fighter.role !== 'Leader' && fighter.role !== 'Champion') return false;
  if (fighter.condition !== 'standing' || fighter.actionsRemaining < 1 || fighter.activated) return false;
  if (state.ashStormUsed?.[fighter.team]) return false;
  return true;
}

export function executeSummonAshStorm(state: SkirmishState, fighterId: string): SkirmishState {
  const fighter = state.fighters.find((f) => f.id === fighterId);
  if (!fighter || !canSummonAshStorm(state, fighter)) return state;
  const remaining = fighter.actionsRemaining - 1;
  const fighters = state.fighters.map((f) =>
    f.id === fighterId ? { ...f, actionsRemaining: remaining, activated: remaining <= 0 } : f
  );

  return advanceTurnIfNeeded({
    ...state,
    fighters,
    ashStormRounds: 2,
    ashStormUsed: {
      player: state.ashStormUsed?.player || fighter.team === 'player',
      enemy: state.ashStormUsed?.enemy || fighter.team === 'enemy',
    },
    actionMode: 'select',
    lastVfx: {
      id: `vfx_storm_${Date.now()}`,
      type: 'smoke',
      from: { x: fighter.x, y: fighter.elevation, z: fighter.z },
      to: { x: fighter.x, y: fighter.elevation, z: fighter.z },
      color: 0xd97706,
      label: 'ASH STORM!',
      subLabel: '2 RDS · 12" VIS · -1 HIT',
    },
    logs: appendLog(state, {
      round: state.round,
      team: fighter.team,
      headline: `${fighter.name} summoned a howling Ash Storm!`,
      detail: 'Choking dust engulfs the sector for 2 rounds: visibility cut to 12" and -1 Hit for non-Nomads.',
    }),
  });
}

export function getShootableBarrels(
  state: SkirmishState,
  fighter: SkirmishFighter
): { x: number; z: number; dist: number; nearbyEnemies: number }[] {
  if (fighter.condition !== 'standing' || fighter.actionsRemaining < 1 || fighter.activated) return [];
  if (isEngaged(state, fighter)) return [];
  const weapon = fighter.weapons.find((w) => w.id === fighter.selectedWeaponId) || fighter.weapons[0];
  if (!weapon || weapon.category === 'Melee' || weapon.traits.includes('Smoke')) return [];
  if (fighter.outOfAmmoIds.includes(weapon.id)) return [];
  const detonated = state.detonatedBarrels || [];
  const seesSmoke =
    fighter.houseId === 'nomads' ||
    hasWargear(fighter, 'photo_goggles') ||
    hasAttachment(fighter, 'infra_sight');

  const out: { x: number; z: number; dist: number; nearbyEnemies: number }[] = [];
  for (const t of state.arena.tiles) {
    if (t.propType !== 'fuel_barrel') continue;
    const key = `${t.x},${t.z}`;
    if (detonated.includes(key)) continue;
    const dist = tileDistance(fighter.x, fighter.z, t.x, t.z);
    if (dist > weapon.longRange + 0.35 || dist < 1.2) continue;
    const ray = isRayBlocked(state, fighter.x, fighter.z, fighter.elevation, t.x, t.z, t.elevation, seesSmoke);
    if (ray.blocked) continue;
    const nearbyEnemies = state.fighters.filter(
      (f) =>
        f.team !== fighter.team &&
        f.condition !== 'out_of_action' &&
        tileDistance(f.x, f.z, t.x, t.z) <= 2.25
    ).length;
    out.push({ x: t.x, z: t.z, dist, nearbyEnemies });
  }
  return out.sort((a, b) => b.nearbyEnemies - a.nearbyEnemies || a.dist - b.dist);
}

export function executeShootBarrel(
  state: SkirmishState,
  fighterId: string,
  bx: number,
  bz: number
): SkirmishState {
  const fighter = state.fighters.find((f) => f.id === fighterId);
  const barrelTile = getTile(state.arena, bx, bz);
  if (!fighter || !barrelTile || barrelTile.propType !== 'fuel_barrel') return state;
  const key = `${bx},${bz}`;
  if ((state.detonatedBarrels || []).includes(key)) return state;
  if (fighter.actionsRemaining < 1 || fighter.activated) return state;

  const remaining = fighter.actionsRemaining - 1;
  const hitRoll = d6();
  if (hitRoll < 3) {
    const fighters = state.fighters.map((f) =>
      f.id === fighterId
        ? {
            ...f,
            facing: Math.atan2(bx - fighter.x, bz - fighter.z),
            actionsRemaining: remaining,
            activated: remaining <= 0,
            aimed: false,
          }
        : f
    );
    return advanceTurnIfNeeded({
      ...state,
      fighters,
      actionMode: 'select',
      lastVfx: {
        id: `vfx_bmiss_${Date.now()}`,
        type: 'miss',
        attackerId: fighter.id,
        from: { x: fighter.x, y: fighter.elevation, z: fighter.z },
        to: { x: bx, y: barrelTile.elevation, z: bz },
        color: 0xf97316,
        label: 'BARREL GLANCED',
        subLabel: `ROLLED ${hitRoll}/3+`,
        isMiss: true,
      },
      logs: appendLog(state, {
        round: state.round,
        team: fighter.team,
        headline: `${fighter.name} fired at Promethium Barrel — sparked off (${hitRoll}/3+)`,
        detail: 'Shot grazed the drum without rupturing the fuel core.',
      }),
    });
  }

  // DETONATE! 2-tile radius S5 AP-1 D2 + Blaze blast!
  const victims = state.fighters.filter(
    (f) => f.condition !== 'out_of_action' && tileDistance(f.x, f.z, bx, bz) <= 2.25
  );
  const victimUpdates = new Map<
    string,
    {
      wounds: number;
      cond: SkirmishFighter['condition'];
      onFire: boolean;
      killed: boolean;
      dmg: number;
      saved: number;
    }
  >();
  let killsByBlast = 0;
  let blastWoundsDealt = 0;
  const barrelKillEvents: Omit<BattleKillEvent, 'id'>[] = [];
  const hitNames: string[] = [];

  for (const v of victims) {
    hitNames.push(v.name);
    let w = v.currentWounds;
    let cond: SkirmishFighter['condition'] = v.condition === 'standing' ? 'pinned' : v.condition;
    let fire = Boolean(v.onFire) || d6() >= 4;
    let killed = false;
    let dmg = 0;
    let saved = 0;
    const effT = Math.max(1, v.stats.t - v.fleshWounds);
    if (d6() >= woundTargetRoll(5, effT)) {
      let sv = Math.max(2, v.stats.sv + 1);
      if (hasWargear(v, 'refractor_field')) sv = Math.min(sv, 5);
      if (sv > 6 || d6() < sv) {
        dmg = Math.min(w, 2);
        if (v.team !== fighter.team) blastWoundsDealt += dmg;
        w = Math.max(0, w - 2);
        if (w === 0) {
          if (d6() >= 5 || v.condition === 'seriously_injured') {
            cond = 'out_of_action';
            fire = false;
            killed = true;
            if (v.team !== fighter.team) killsByBlast++;
            barrelKillEvents.push({
              round: state.round,
              killerId: fighter.id,
              killerName: fighter.name,
              killerTeam: fighter.team,
              killerHouseId: fighter.houseId,
              victimId: v.id,
              victimName: v.name,
              victimTeam: v.team,
              victimHouseId: v.houseId,
              weaponName: 'Promethium Barrel',
              method: 'blast',
            });
          } else {
            cond = 'seriously_injured';
          }
        }
      } else {
        saved = 1;
      }
    }
    victimUpdates.set(v.id, { wounds: w, cond, onFire: fire, killed, dmg, saved });
  }

  const fighters = state.fighters.map((f) => {
    const u = victimUpdates.get(f.id);
    const isShooter = f.id === fighterId;
    if (isShooter && u) {
      return {
        ...f,
        facing: Math.atan2(bx - fighter.x, bz - fighter.z),
        currentWounds: u.wounds,
        condition: u.cond,
        onFire: u.onFire,
        actionsRemaining: u.cond === 'standing' ? remaining : 0,
        activated: u.cond !== 'standing' || remaining <= 0,
        aimed: false,
        killsThisBattle: f.killsThisBattle + killsByBlast,
        xpEarnedThisBattle: f.xpEarnedThisBattle + 1 + killsByBlast * 2,
        battleStats: addBattleStats(f, {
          shotsFired: 1,
          shotsHit: 1,
          barrelsDetonated: 1,
          woundsDealt: blastWoundsDealt,
          rangedWounds: blastWoundsDealt,
          kills: killsByBlast,
          savesMade: u.saved,
          damageTaken: u.dmg,
        }),
      };
    }
    if (isShooter) {
      return {
        ...f,
        facing: Math.atan2(bx - fighter.x, bz - fighter.z),
        actionsRemaining: remaining,
        activated: remaining <= 0,
        aimed: false,
        killsThisBattle: f.killsThisBattle + killsByBlast,
        xpEarnedThisBattle: f.xpEarnedThisBattle + 1 + killsByBlast * 2,
        battleStats: addBattleStats(f, {
          shotsFired: 1,
          shotsHit: 1,
          barrelsDetonated: 1,
          woundsDealt: blastWoundsDealt,
          rangedWounds: blastWoundsDealt,
          kills: killsByBlast,
        }),
      };
    }
    if (u) {
      return {
        ...f,
        currentWounds: u.wounds,
        condition: u.cond,
        onFire: u.onFire,
        battleStats: addBattleStats(f, { savesMade: u.saved, damageTaken: u.dmg }),
      };
    }
    return f;
  });

  return advanceTurnIfNeeded({
    ...state,
    fighters,
    detonatedBarrels: [...(state.detonatedBarrels || []), key],
    actionMode: 'select',
    killFeed: appendKillEvents(state, barrelKillEvents),
    lastVfx: {
      id: `vfx_barrel_${Date.now()}`,
      type: barrelKillEvents.length > 0 ? 'ooa' : 'explosion',
      attackerId: fighter.id,
      targetId: barrelKillEvents[0]?.victimId,
      from: { x: fighter.x, y: fighter.elevation, z: fighter.z },
      to: { x: bx, y: barrelTile.elevation, z: bz },
      color: 0xf97316,
      label: barrelKillEvents.length > 0 ? 'PROMETHIUM OOA!' : 'PROMETHIUM BLAST!',
      subLabel: victims.length > 0 ? `HIT ${victims.length} · S5 BLAZE` : 'BARREL DETONATED',
      isBlast: true,
      isBlaze: true,
      isCrit: true,
      isFirstBlood: (state.killFeed?.length || 0) === 0 && barrelKillEvents.length > 0,
      weaponName: 'Promethium Barrel',
      killerName: fighter.name,
      victimName: barrelKillEvents[0]?.victimName,
      secondaryPoints: victims.map((v) => ({ x: v.x, y: v.elevation, z: v.z })),
    },
    logs: appendLog(state, {
      round: state.round,
      team: fighter.team,
      headline: `${fighter.name} DETONATED a Promethium Fuel Barrel!`,
      detail:
        hitNames.length > 0
          ? `2-tile S5 AP-1 D2 Blaze explosion engulfed: ${hitNames.join(', ')}!`
          : 'Violent fireball cleared the barrel hazard.',
    }),
  });
}

// --- SMARTER HOUSE-AWARE TACTICAL RIVAL AI ---

const AIM_PREFERRED_WEAPONS = new Set([
  'long_rifle',
  'plasma_gun',
  'heavy_stubber',
  'heavy_bolter',
  'mining_laser',
  'seismic_cannon',
  'suppression_laser',
  'needle_rifle',
]);

interface HouseAiDoctrine {
  idealDist: number;
  prefersMelee: boolean;
  coverWeight: number;
  elevationWeight: number;
  objectiveWeight: number;
  flankWeight: number;
  cohesionWeight: number;
  isolatedTargetBonus: number;
  aimBias: boolean;
  overwatchBias: number;
  smokeBias: number;
  barrelBias: number;
}

function getHouseAiDoctrine(fighter: SkirmishFighter): HouseAiDoctrine {
  const onlyMelee = fighter.weapons.every(
    (w) => w.category === 'Melee' || w.traits.includes('Smoke')
  );
  const hasLongRifle = fighter.weapons.some((w) => w.longRange >= 9);
  const base: HouseAiDoctrine = {
    idealDist: hasLongRifle ? 5.8 : 4.4,
    prefersMelee: onlyMelee || fighter.role === 'Brute',
    coverWeight: 1.0,
    elevationWeight: 1.0,
    objectiveWeight: 1.0,
    flankWeight: 0.4,
    cohesionWeight: 0.35,
    isolatedTargetBonus: 8,
    aimBias: false,
    overwatchBias: 0.5,
    smokeBias: 0.5,
    barrelBias: 1.0,
  };

  switch (fighter.houseId) {
    case 'vansaar':
      return {
        ...base,
        idealDist: onlyMelee ? 1.0 : 6.6,
        coverWeight: 1.25,
        elevationWeight: 1.9,
        objectiveWeight: 0.85,
        aimBias: true,
        overwatchBias: 1.4,
        barrelBias: 1.2,
      };
    case 'goliath':
      return {
        ...base,
        idealDist: 1.2,
        prefersMelee: true,
        coverWeight: 1.2,
        elevationWeight: 0.45,
        cohesionWeight: 0.7,
        overwatchBias: 0.3,
        smokeBias: 0.85,
      };
    case 'corpsegrinder':
      return {
        ...base,
        idealDist: 1.0,
        prefersMelee: true,
        coverWeight: 1.3,
        elevationWeight: 0.3,
        flankWeight: 1.2,
        isolatedTargetBonus: 20,
        overwatchBias: 0.15,
        smokeBias: 1.1,
      };
    case 'escher':
      return {
        ...base,
        idealDist: onlyMelee ? 1.0 : 3.6,
        coverWeight: 1.1,
        elevationWeight: 1.15,
        flankWeight: 1.5,
        isolatedTargetBonus: 18,
        smokeBias: 1.5,
      };
    case 'delaque':
      return {
        ...base,
        idealDist: onlyMelee ? 1.0 : 4.8,
        coverWeight: 1.65,
        elevationWeight: 1.35,
        flankWeight: 1.35,
        isolatedTargetBonus: 26,
        aimBias: true,
        overwatchBias: 1.1,
        smokeBias: 1.6,
      };
    case 'orlock':
      return {
        ...base,
        idealDist: onlyMelee ? 1.0 : 4.2,
        coverWeight: 1.15,
        objectiveWeight: 1.7,
        cohesionWeight: 1.1,
        overwatchBias: 0.9,
      };
    case 'squats':
      return {
        ...base,
        idealDist: onlyMelee ? 1.0 : 4.6,
        coverWeight: 1.25,
        objectiveWeight: 1.65,
        cohesionWeight: 1.2,
        aimBias: true,
        overwatchBias: 1.15,
      };
    case 'cawdor':
      return {
        ...base,
        idealDist: onlyMelee ? 1.0 : 2.6,
        prefersMelee: onlyMelee || fighter.role === 'Juve',
        objectiveWeight: 1.55,
        cohesionWeight: 1.35,
        overwatchBias: 0.35,
      };
    case 'enforcers':
      return {
        ...base,
        idealDist: onlyMelee ? 1.0 : 4.8,
        coverWeight: 1.45,
        elevationWeight: 1.25,
        objectiveWeight: 1.3,
        cohesionWeight: 1.0,
        aimBias: true,
        overwatchBias: 1.45,
        barrelBias: 1.5,
      };
    case 'genestealer':
      return {
        ...base,
        idealDist: fighter.role === 'Ganger' && !onlyMelee ? 3.8 : 1.0,
        prefersMelee: onlyMelee || fighter.role !== 'Ganger',
        coverWeight: 1.2,
        flankWeight: 1.3,
        isolatedTargetBonus: 20,
      };
    case 'spyrers':
      return {
        ...base,
        idealDist: 1.4,
        prefersMelee: true,
        coverWeight: 1.1,
        elevationWeight: 1.45,
        flankWeight: 1.6,
        isolatedTargetBonus: 28,
      };
    case 'nomads':
      return {
        ...base,
        idealDist: onlyMelee ? 1.0 : 6.0,
        coverWeight: 1.3,
        elevationWeight: 1.55,
        flankWeight: 1.25,
        aimBias: true,
        overwatchBias: 1.2,
      };
    case 'chaos_helot':
      return {
        ...base,
        idealDist: onlyMelee || fighter.role === 'Brute' ? 1.0 : 3.2,
        prefersMelee: onlyMelee || fighter.role === 'Brute' || fighter.role === 'Leader',
        coverWeight: 1.05,
        objectiveWeight: 1.4,
        cohesionWeight: 1.25,
        overwatchBias: 0.65,
      };
    case 'venators':
      return {
        ...base,
        idealDist: onlyMelee ? 1.0 : 5.4,
        coverWeight: 1.4,
        elevationWeight: 1.4,
        objectiveWeight: 1.35,
        aimBias: true,
        overwatchBias: 1.25,
        isolatedTargetBonus: 24,
      };
    case 'outcasts':
      return {
        ...base,
        idealDist: onlyMelee ? 1.0 : 3.6,
        prefersMelee: onlyMelee || fighter.role === 'Brute',
        coverWeight: 1.15,
        cohesionWeight: 1.45,
        objectiveWeight: 1.4,
        flankWeight: 1.25,
        overwatchBias: 0.75,
      };
    default:
      return base;
  }
}

function getAiDifficultyConfig(difficulty: AiDifficulty) {
  if (difficulty === 'recruit') {
    return {
      smartActivationOrder: false,
      useBarrels: false,
      useSmoke: false,
      focusFireBonus: 12,
      safetySafeBonus: 5,
      safetyDangerPenalty: 4,
      overwatchTrapPenalty: 8,
      lookaheadFinalists: 14,
      shootThreshold: 22,
      doctrineScale: 0.45,
      useSmartOverwatch: false,
    };
  }
  if (difficulty === 'veteran') {
    return {
      smartActivationOrder: true,
      useBarrels: true,
      useSmoke: true,
      focusFireBonus: 42,
      safetySafeBonus: 14,
      safetyDangerPenalty: 22,
      overwatchTrapPenalty: 34,
      lookaheadFinalists: 38,
      shootThreshold: 34,
      doctrineScale: 1.25,
      useSmartOverwatch: true,
    };
  }
  // 'ganger' (default balanced)
  return {
    smartActivationOrder: true,
    useBarrels: true,
    useSmoke: true,
    focusFireBonus: 28,
    safetySafeBonus: 10,
    safetyDangerPenalty: 13,
    overwatchTrapPenalty: 22,
    lookaheadFinalists: 28,
    shootThreshold: 28,
    doctrineScale: 1.0,
    useSmartOverwatch: true,
  };
}

function pickBestAiFighter(
  state: SkirmishState,
  readyEnemies: SkirmishFighter[],
  playerTargets: SkirmishFighter[],
  difficulty: AiDifficulty
): SkirmishFighter {
  // Always continue an already-started activation (actionsRemaining < 2)
  const midActivation = readyEnemies.find(
    (f) => f.id === state.selectedFighterId && f.actionsRemaining < 2
  );
  if (midActivation) return midActivation;

  if (difficulty === 'recruit' || readyEnemies.length <= 1) {
    return readyEnemies.find((f) => f.id === state.selectedFighterId) || readyEnemies[0];
  }

  let best = readyEnemies[0];
  let bestPriority = -9999;

  for (const f of readyEnemies) {
    let p = 0;
    if (f.onFire) p += 95;
    if (f.broken) p += 60;
    if (f.condition === 'pinned') p += f.role === 'Leader' || f.role === 'Champion' ? 42 : 24;
    if (getCoupDeGraceTargets(state, f).length > 0) p += 110;
    if (getFightTargets(state, f).length > 0) p += 85;
    if (getChargeTargets(state, f).length > 0 && getHouseAiDoctrine(f).prefersMelee) p += 78;

    // Quick check if fighter currently has a strong shot
    const ranged = f.weapons.filter(
      (w) => w.category !== 'Melee' && !w.traits.includes('Smoke') && !f.outOfAmmoIds.includes(w.id)
    );
    let maxHit = 0;
    for (const w of ranged) {
      for (const t of playerTargets) {
        const ev = evaluateShot(state, f, t, w);
        if (ev.canShoot) {
          const hitScore = ev.hitChancePct + (t.currentWounds === 1 ? 25 : 0);
          if (hitScore > maxHit) maxHit = hitScore;
        }
      }
    }
    p += maxHit * 0.65;

    // Threatened fighters (in player LOS) prefer to act before getting shot
    const safety = evaluateTileSafety(state, f, f.x, f.z);
    if (safety.rating === 'danger') p += 26;
    if (f.carryingLoot) p += 32;
    if (f.role === 'Leader' || f.role === 'Champion') p += 10;

    if (p > bestPriority) {
      bestPriority = p;
      best = f;
    }
  }

  return best;
}

export function runAiActivationStep(state: SkirmishState): SkirmishState {
  if (state.status !== 'active' || state.phase !== 'battle' || state.activeTeam !== 'enemy') return state;

  const readyEnemies = state.fighters.filter(
    (f) => f.team === 'enemy' && f.condition !== 'out_of_action' && !f.activated
  );
  if (readyEnemies.length === 0) return advanceTurnIfNeeded(state);

  const difficulty: AiDifficulty = state.aiDifficulty || 'ganger';
  const diffCfg = getAiDifficultyConfig(difficulty);

  const playerTargetsInitial = state.fighters.filter(
    (f) => f.team === 'player' && f.condition !== 'out_of_action'
  );
  if (playerTargetsInitial.length === 0) return advanceTurnIfNeeded(state);

  const aiFighter = pickBestAiFighter(state, readyEnemies, playerTargetsInitial, difficulty);
  const doctrine = getHouseAiDoctrine(aiFighter);

  // 0. Stealth Sentry Patrol: Sentries walk short patrol steps & scan their 90° vision cones until Alarm is raised!
  if (state.stealthMode && !state.alarmRaised && aiFighter.isSentry) {
    if (aiFighter.webbed) {
      return executeWebStruggle(state, aiFighter.id);
    }
    const patrolTiles = getReachableTiles(state, aiFighter).filter(
      (t) => tileDistance(aiFighter.x, aiFighter.z, t.x, t.z) >= 1 && tileDistance(aiFighter.x, aiFighter.z, t.x, t.z) <= 2.3
    );
    const chosen = patrolTiles.length > 0 ? patrolTiles[Math.floor(Math.random() * patrolTiles.length)] : null;
    const newFacing = chosen
      ? Math.atan2(chosen.x - aiFighter.x, chosen.z - aiFighter.z)
      : aiFighter.facing + (d6() >= 4 ? 0.85 : -0.85);
    const chosenTile = chosen ? getTile(state.arena, chosen.x, chosen.z) : null;
    const chosenElevation = chosenTile
      ? getEffectiveTileElevation(state, chosenTile)
      : aiFighter.elevation;
    const patrolledFighters = state.fighters.map((f) =>
      f.id === aiFighter.id
        ? {
            ...f,
            x: chosen ? chosen.x : f.x,
            z: chosen ? chosen.z : f.z,
            elevation: chosenElevation,
            facing: newFacing,
            actionsRemaining: 0,
            activated: true,
          }
        : f
    );
    let nextPatrol: SkirmishState = {
      ...state,
      fighters: patrolledFighters,
      logs: appendLog(state, {
        round: state.round,
        team: 'enemy',
        headline: `Sentry ${aiFighter.name} patrolled sector`,
        detail: 'Sweeping firing lanes — alarm remains silent.',
      }),
    };
    nextPatrol = checkSentrySpotting(nextPatrol);
    return advanceTurnIfNeeded(nextPatrol);
  }

  // 0a. Webbed AI struggles free; Insane AI rolls D6 madness; Broken AI flees!
  if (aiFighter.webbed) {
    return executeWebStruggle(state, aiFighter.id);
  }
  if (aiFighter.insane) {
    return executeInsanityCheck(state, aiFighter.id);
  }
  if (aiFighter.broken) {
    return executeBrokenFlee(state, aiFighter.id);
  }

  // 0b. Use Stimm-Slug Stash (0 AP) if equipped and healthy
  let workState = state;
  if (canUseStimmSlug(aiFighter) && aiFighter.actionsRemaining === 2) {
    workState = executeUseStimmSlug(workState, aiFighter.id);
  }

  // 0c. If AI is the Underdog and holds a Tactics Card, use it tactically!
  if (workState.underdogTeam === 'enemy' && workState.underdogCards.length > 0) {
    if (workState.underdogCards.includes('lucky_find') && aiFighter.outOfAmmoIds.length > 0) {
      workState = playUnderdogCard(workState, 'lucky_find');
    } else if (
      workState.underdogCards.includes('iron_will') &&
      aiFighter.currentWounds < aiFighter.stats.w
    ) {
      workState = playUnderdogCard(workState, 'iron_will');
    } else if (workState.underdogCards.includes('click')) {
      const dangerousPlayer = workState.fighters.find(
        (f) =>
          f.team === 'player' &&
          f.condition === 'standing' &&
          f.weapons.some((w) => w.category !== 'Melee' && !f.outOfAmmoIds.includes(w.id))
      );
      if (dangerousPlayer) {
        workState = playUnderdogCard(workState, 'click', dangerousPlayer.id);
      }
    } else if (workState.underdogCards.includes('combat_stimms') && aiFighter.actionsRemaining === 2) {
      workState = playUnderdogCard(workState, 'combat_stimms');
    }
  }

  // 0d. AI Cawdor uses Faith Dice & AI Nomad Officer summons Ash Storm!
  if (aiFighter.houseId === 'cawdor' && (workState.cawdorFaithDice?.enemy ?? 0) >= 2) {
    if (aiFighter.condition === 'pinned' || aiFighter.broken) {
      workState = executeCawdorFaithAct(workState, aiFighter.id, 'path_of_fanatic');
    } else if (!aiFighter.blessedWrath) {
      workState = executeCawdorFaithAct(workState, aiFighter.id, 'emperors_wrath');
    }
  }
  if (canSummonAshStorm(workState, aiFighter) && workState.round <= 2) {
    return executeSummonAshStorm(workState, aiFighter.id);
  }

  const activeAi = workState.fighters.find((f) => f.id === aiFighter.id) || aiFighter;

  // 1. Seriously Injured -> Crawl toward safety if possible, else end activation
  if (activeAi.condition === 'seriously_injured') {
    const crawlTiles = getReachableTiles(workState, activeAi);
    if (crawlTiles.length > 0) {
      const backTile = crawlTiles.reduce((b, c) => (c.z < b.z ? c : b));
      return executeMove(workState, activeAi.id, backTile.x, backTile.z);
    }
    return executeEndActivation(workState, activeAi.id);
  }
  // 2. Blaze -> douse fire
  if (activeAi.onFire) {
    return executeDouseFire(workState, activeAi.id);
  }
  // 3. Pinned -> Stand Up (may auto-trigger Spring Up for 0 AP!)
  if (activeAi.condition === 'pinned') {
    return executeStandUp(workState, activeAi.id);
  }

  const playerTargets = workState.fighters.filter(
    (f) => f.team === 'player' && f.condition !== 'out_of_action'
  );
  if (playerTargets.length === 0) return advanceTurnIfNeeded(workState);

  const alliedEnemies = workState.fighters.filter(
    (f) => f.team === 'enemy' && f.id !== activeAi.id && f.condition !== 'out_of_action'
  );

  // 4. Coup de Grâce on adjacent Seriously Injured player fighter!
  const cdgTargets = getCoupDeGraceTargets(workState, activeAi);
  if (cdgTargets.length > 0) {
    return executeCoupDeGrace(workState, activeAi.id, cdgTargets[0].id);
  }

  // 4b. Assist adjacent Seriously Injured ally if not engaged
  if (!isEngaged(workState, activeAi)) {
    const assistTargets = getAssistRecoveryTargets(workState, activeAi);
    if (assistTargets.length > 0) {
      return executeAssistRecovery(workState, activeAi.id, assistTargets[0].id);
    }
  }

  // 5. Loot Casket / Supply Cache interaction if adjacent & not engaged
  if (!isEngaged(workState, activeAi)) {
    const adjObj = getInteractableObjective(workState, activeAi);
    if (adjObj && (adjObj.kind === 'loot_casket' || activeAi.outOfAmmoIds.length > 0)) {
      return executeInteractObjective(workState, activeAi.id);
    }
  }

  // 6. Fight if already in melee reach (or Retreat if weak shooter engaged!)
  const fightOptions = getFightTargets(workState, activeAi);
  if (fightOptions.length > 0) {
    const isWeakShooter =
      isEngaged(workState, activeAi) &&
      !doctrine.prefersMelee &&
      activeAi.stats.ws >= 4 &&
      activeAi.stats.s <= 3 &&
      (activeAi.currentWounds === 1 || difficulty === 'veteran') &&
      getRetreatTiles(workState, activeAi).length > 0;
    if (isWeakShooter) {
      return executeRetreat(workState, activeAi.id);
    }
    // Pick best melee target (lowest wounds / carrying loot)
    const bestMelee = [...fightOptions].sort(
      (a, b) =>
        (a.target.currentWounds - b.target.currentWounds) * 20 +
        (b.target.carryingLoot ? 15 : 0) -
        (a.target.carryingLoot ? 15 : 0)
    )[0];
    return executeFight(workState, activeAi.id, bestMelee.target.id);
  }

  // 6b. Wyrd Powers for Psykers (All 10 Disciplines — Heals, AoEs, Heavy Nukes, Control & Buffs)
  const wyrdPowers = getFighterWyrdPowers(activeAi, workState);
  if (wyrdPowers.length > 0 && !isEngaged(workState, activeAi)) {
    const nearest = playerTargets.reduce((b, c) =>
      tileDistance(activeAi.x, activeAi.z, c.x, c.z) < tileDistance(activeAi.x, activeAi.z, b.x, b.z) ? c : b
    );
    const nDist = tileDistance(activeAi.x, activeAi.z, nearest.x, nearest.z);
    // Priority 1: Emergency Heal if wounded
    if (activeAi.currentWounds < activeAi.stats.w) {
      if (wyrdPowers.includes('snap_back')) return executeWyrdPower(workState, activeAi.id, 'snap_back');
      if (wyrdPowers.includes('flesh_mend')) return executeWyrdPower(workState, activeAi.id, 'flesh_mend');
      if (wyrdPowers.includes('repair_automaton')) return executeWyrdPower(workState, activeAi.id, 'repair_automaton');
    }
    // Priority 2: High-impact offensive blasts & nukes in range
    const nukeOrder: WyrdPowerId[] = [
      'warp_flame_storm',
      'molten_beam',
      'flame_blast',
      'crush',
      'spontaneous_combustion',
      'force_blast',
      'bio_lightning',
      'void_siphon',
      'mind_control',
      'scouring',
      'assail',
    ];
    for (const pid of nukeOrder) {
      if (wyrdPowers.includes(pid) && nDist <= WYRD_POWERS[pid].rangeTiles) {
        return executeWyrdPower(workState, activeAi.id, pid, nearest.id);
      }
    }
    // Priority 3: Control / Stasis / Jam
    const ctrlOrder: WyrdPowerId[] = [
      'mass_hypnosis',
      'eternal_slumber',
      'machine_curse',
      'freeze_time',
      'hallucinations',
      'maddening_visions',
      'hypnosis',
      'sabotage_weapon',
      'chrono_crystal',
    ];
    for (const pid of ctrlOrder) {
      if (wyrdPowers.includes(pid) && nDist <= WYRD_POWERS[pid].rangeTiles && nearest.condition === 'standing') {
        return executeWyrdPower(workState, activeAi.id, pid, nearest.id);
      }
    }
    if (wyrdPowers.includes('shockwave') && nDist <= 3.15) {
      return executeWyrdPower(workState, activeAi.id, 'shockwave');
    }
  }

  // 7. Melee specialists check Charge (2 AP) — target wounded/isolated/loot carriers first
  const prefersMelee = doctrine.prefersMelee;
  const chargeOptions = getChargeTargets(workState, activeAi);
  if (chargeOptions.length > 0 && (prefersMelee || chargeOptions.some((c) => c.target.condition === 'pinned' && activeAi.stats.ws <= 3))) {
    const pick = [...chargeOptions].sort((a, b) => {
      const scoreA =
        (a.target.condition === 'pinned' ? 25 : 0) +
        (a.target.currentWounds === 1 ? 22 : 0) +
        (a.target.carryingLoot ? 30 : 0);
      const scoreB =
        (b.target.condition === 'pinned' ? 25 : 0) +
        (b.target.currentWounds === 1 ? 22 : 0) +
        (b.target.carryingLoot ? 30 : 0);
      return scoreB - scoreA;
    })[0];
    return executeCharge(workState, activeAi.id, pick.target.id, pick.landingTile.x, pick.landingTile.z);
  }

  // 7b. Tactical Promethium Barrel Detonation (Ganger / Veteran)
  const rangedWeapons = activeAi.weapons.filter(
    (w) => w.category !== 'Melee' && !w.traits.includes('Smoke') && !activeAi.outOfAmmoIds.includes(w.id)
  );
  if (diffCfg.useBarrels && rangedWeapons.length > 0 && !isEngaged(workState, activeAi)) {
    const barrelShooter = { ...activeAi, selectedWeaponId: rangedWeapons[0].id };
    const barrels = getShootableBarrels(workState, barrelShooter);
    const safeBarrel = barrels.find((b) => {
      if (b.nearbyEnemies < 1) return false;
      const friendlyInBlast = workState.fighters.some(
        (f) =>
          f.team === 'enemy' &&
          f.condition !== 'out_of_action' &&
          tileDistance(f.x, f.z, b.x, b.z) <= 2.35
      );
      return !friendlyInBlast && (b.nearbyEnemies >= 2 || doctrine.barrelBias >= 1.2 || difficulty === 'veteran');
    });
    if (safeBarrel) {
      const withWeapon: SkirmishState = {
        ...workState,
        fighters: workState.fighters.map((f) =>
          f.id === activeAi.id ? { ...f, selectedWeaponId: rangedWeapons[0].id } : f
        ),
      };
      return executeShootBarrel(withWeapon, activeAi.id, safeBarrel.x, safeBarrel.z);
    }
  }

  // 7c. Tactical Smoke Grenade Screening (Escher / Delaque / advancing melee gangs on Ganger+)
  if (diffCfg.useSmoke && canThrowSmoke(activeAi) && !isEngaged(workState, activeAi)) {
    const currentSafety = evaluateTileSafety(workState, activeAi, activeAi.x, activeAi.z);
    const alreadyInSmoke = workState.smokeClouds.some(
      (sc) => tileDistance(activeAi.x, activeAi.z, sc.x, sc.z) <= 1.6
    );
    const shouldSmokeSelf =
      !alreadyInSmoke &&
      currentSafety.exposedToEnemies >= (doctrine.smokeBias >= 1.2 ? 1 : 2) &&
      (currentSafety.rating === 'danger' || (doctrine.smokeBias >= 1.3 && currentSafety.overwatchThreats > 0));
    if (shouldSmokeSelf) {
      const tile = getTile(workState.arena, activeAi.x, activeAi.z);
      if (tile) {
        return executeThrowSmoke(workState, activeAi.id, tile.x, tile.z);
      }
    }
  }

  // 8. Evaluate best current shot with Faction target priorities & focus-fire
  let bestShot: { target: SkirmishFighter; weapon: Weapon; score: number; apCost: number } | null = null;

  for (const w of rangedWeapons) {
    const apCost = getShootApCost(activeAi, w);
    if (activeAi.actionsRemaining < apCost) continue;
    for (const t of playerTargets) {
      const ev = evaluateShot(workState, activeAi, t, w);
      if (ev.canShoot) {
        const targetIsolated = !playerTargets.some(
          (other) => other.id !== t.id && tileDistance(t.x, t.z, other.x, other.z) <= 3.0
        );
        const woundBonus =
          t.currentWounds === 1
            ? diffCfg.focusFireBonus
            : t.currentWounds < t.stats.w
            ? Math.round(diffCfg.focusFireBonus * 0.55)
            : 0;
        const chemVsToughBonus =
          (w.traits.includes('Gas') || w.traits.includes('Toxin')) && t.stats.t >= 4 ? 18 : 0;
        const standingThreatBonus = t.condition === 'standing' && !t.activated ? 12 : 0;
        const score =
          ev.hitChancePct * w.damage +
          woundBonus +
          chemVsToughBonus +
          standingThreatBonus +
          (targetIsolated ? doctrine.isolatedTargetBonus * diffCfg.doctrineScale : 0) +
          (t.carryingLoot ? 38 : 0) +
          (t.role === 'Leader' || t.role === 'Champion' ? 10 : 0) +
          ev.splashVictimIds.length * 26 -
          (ev.shootingIntoMelee ? 22 : 0);
        if (!bestShot || score > bestShot.score) {
          bestShot = { target: t, weapon: w, score, apCost };
        }
      }
    }
  }

  // Smart Aim: only if weapon costs 1 AP (not Unwieldy 2-AP!) and at 2 AP
  if (
    bestShot &&
    bestShot.apCost === 1 &&
    activeAi.actionsRemaining >= 2 &&
    !activeAi.aimed &&
    difficulty !== 'recruit' &&
    (doctrine.aimBias || AIM_PREFERRED_WEAPONS.has(bestShot.weapon.id) || (difficulty === 'veteran' && bestShot.score < 70))
  ) {
    return executeAim(workState, activeAi.id);
  }

  if (bestShot && bestShot.score >= diffCfg.shootThreshold) {
    const withWeapon: SkirmishState = {
      ...workState,
      fighters: workState.fighters.map((f) =>
        f.id === activeAi.id ? { ...f, selectedWeaponId: bestShot!.weapon.id } : f
      ),
    };
    return executeShoot(withWeapon, activeAi.id, bestShot.target.id);
  }

  // 9. Reload jammed weapon if no active ranged weapon
  const reloadable = activeAi.weapons.find(
    (w) =>
      w.category !== 'Melee' &&
      !w.traits.includes('Smoke') &&
      activeAi.outOfAmmoIds.includes(w.id) &&
      !w.traits.includes('Scarce')
  );
  if (reloadable && rangedWeapons.length === 0) {
    const withWeapon: SkirmishState = {
      ...workState,
      fighters: workState.fighters.map((f) =>
        f.id === activeAi.id ? { ...f, selectedWeaponId: reloadable.id } : f
      ),
    };
    return executeReload(withWeapon, activeAi.id);
  }

  // 10. Open an adjacent CLOSED Zone Mortalis Blast Door if no direct shot exists
  const closedDoors = getAdjacentDoors(workState, activeAi).filter((d) => d.isClosed);
  if (closedDoors.length > 0 && !bestShot) {
    return executeToggleDoor(workState, activeAi.id, closedDoors[0].x, closedDoors[0].z);
  }

  // 11. Faction-Aware Move-then-Shoot Lookahead & Threat-Aware Positioning
  const reachable = getReachableTiles(workState, activeAi);
  if (reachable.length > 0) {
    const nearestPlayer = playerTargets.reduce((best, curr) =>
      tileDistance(activeAi.x, activeAi.z, curr.x, curr.z) <
      tileDistance(activeAi.x, activeAi.z, best.x, best.z)
        ? curr
        : best
    );

    const idealDist =
      workState.pitchBlack && !hasWargear(activeAi, 'photo_goggles')
        ? Math.min(3.0, doctrine.idealDist)
        : doctrine.idealDist;
    const ds = diffCfg.doctrineScale;

    // Stage 1: Fast faction-weighted heuristic across all quarter-inch reachable points
    const preScored: { r: ReachableTile; tile: ArenaTile; baseScore: number }[] = [];
    const boardMidX = (workState.arena.width - 1) * 0.5;
    for (let i = 0; i < reachable.length; i++) {
      const r = reachable[i];
      const tile = getTile(workState.arena, r.x, r.z);
      if (!tile) continue;
      let baseScore = 0;
      if (activeAi.carryingLoot && workState.arena.missionId === 'looters') {
        baseScore += (workState.arena.depth - r.z) * 30;
      } else {
        const distAfter = tileDistance(r.x, r.z, nearestPlayer.x, nearestPlayer.z);
        baseScore += -Math.abs(distAfter - idealDist) * 9;
      }
      if (tile.cover === 'half') baseScore += 12 * doctrine.coverWeight * ds;
      if (tile.cover === 'full') baseScore += 17 * doctrine.coverWeight * ds;
      if (tile.elevation > 0) {
        baseScore += tile.elevation * 14 * doctrine.elevationWeight * ds;
      }
      if (tile.objective) {
        baseScore += 16 * doctrine.objectiveWeight * ds;
      }
      // Flank preference (Escher, Delaque, Spyrer, Corpse Grinder): reward lateral angles off center
      if (doctrine.flankWeight > 0.5) {
        const lateralDelta = Math.abs(r.x - nearestPlayer.x) / Math.max(1, boardMidX);
        baseScore += lateralDelta * 10 * doctrine.flankWeight * ds;
      }
      // Squad cohesion (Orlock, Squats, Cawdor, Enforcers): reward mutual-support spacing (1.5-4 tiles)
      if (doctrine.cohesionWeight > 0.6 && alliedEnemies.length > 0) {
        const hasNearbyAlly = alliedEnemies.some((a) => {
          const d = tileDistance(r.x, r.z, a.x, a.z);
          return d >= 1.3 && d <= 4.0;
        });
        if (hasNearbyAlly) baseScore += 7 * doctrine.cohesionWeight * ds;
      }
      if (r.isLeap) baseScore -= 8;
      if (tile.fragile && !(workState.collapsedTiles || []).includes(`${tile.x},${tile.z}`)) {
        baseScore -= difficulty === 'veteran' ? 10 : 5;
      }
      preScored.push({ r, tile, baseScore });
    }

    // Pick diverse top candidates (best quarter-grid point per integer tile + top overall)
    preScored.sort((a, b) => b.baseScore - a.baseScore);
    const finalists: { r: ReachableTile; tile: ArenaTile; baseScore: number }[] = [];
    const seenTile = new Set<string>();
    for (let i = 0; i < preScored.length && finalists.length < diffCfg.lookaheadFinalists; i++) {
      const cand = preScored[i];
      const tKey = `${cand.tile.x},${cand.tile.z}`;
      if (finalists.length < 10 || !seenTile.has(tKey)) {
        seenTile.add(tKey);
        finalists.push(cand);
      }
    }

    let bestTile = finalists[0]?.r ?? reachable[0];
    let bestTileScore = -9999;

    // Stage 2: Full LOS, shot lookahead & enemy-threat safety check on top quarter-inch spots
    for (let i = 0; i < finalists.length; i++) {
      const { r, tile, baseScore } = finalists[i];
      let score = baseScore;

      if (activeAi.actionsRemaining >= 2 && rangedWeapons.length > 0) {
        const ghost: SkirmishFighter = {
          ...activeAi,
          x: r.x,
          z: r.z,
          elevation: getEffectiveTileElevation(workState, tile),
          actionsRemaining: 1,
        };
        let bestFutureHit = 0;
        for (const w of rangedWeapons) {
          if (getShootApCost(ghost, w) > 1) continue;
          for (const t of playerTargets) {
            const ev = evaluateShot(workState, ghost, t, w);
            if (ev.canShoot) {
              const adjHit = ev.hitChancePct + (t.currentWounds === 1 ? 18 : 0);
              if (adjHit > bestFutureHit) bestFutureHit = adjHit;
            }
          }
        }
        if (bestFutureHit > 0) {
          score += 24 + bestFutureHit * 0.34;
        }
      }

      const safety = evaluateTileSafety(workState, activeAi, r.x, r.z);
      if (safety.rating === 'safe') score += diffCfg.safetySafeBonus * doctrine.coverWeight;
      if (safety.rating === 'danger') score -= diffCfg.safetyDangerPenalty * doctrine.coverWeight;
      if (safety.overwatchThreats > 0) {
        score -= diffCfg.overwatchTrapPenalty * safety.overwatchThreats;
      }

      if (score > bestTileScore) {
        bestTileScore = score;
        bestTile = r;
      }
    }

    // Strategic Overwatch if already well-positioned (e.g. Van Saar / Enforcers on high ground/cover)
    const currentSafety = evaluateTileSafety(workState, activeAi, activeAi.x, activeAi.z);
    const holdForOverwatch =
      diffCfg.useSmartOverwatch &&
      canUseOverwatch(activeAi) &&
      activeAi.actionsRemaining === 1 &&
      !prefersMelee &&
      (bestTileScore < 18 + doctrine.overwatchBias * 10 ||
        (activeAi.elevation > 0 && currentSafety.rating !== 'danger' && doctrine.overwatchBias >= 1.1));
    if (holdForOverwatch) {
      return executeOverwatch(workState, activeAi.id);
    }

    return executeMove(workState, activeAi.id, bestTile.x, bestTile.z);
  }

  // 12. Fallback Overwatch or Self-Buff Wyrd Power if available
  if (wyrdPowers.includes('unbreakable_mirror') && !activeAi.unbreakableMirrorActive) {
    return executeWyrdPower(workState, activeAi.id, 'unbreakable_mirror');
  }
  if (wyrdPowers.includes('dark_shield') && !activeAi.darkShieldActive) {
    return executeWyrdPower(workState, activeAi.id, 'dark_shield');
  }
  if (wyrdPowers.includes('fire_shield') && !activeAi.fireShieldActive) {
    return executeWyrdPower(workState, activeAi.id, 'fire_shield');
  }
  if (wyrdPowers.includes('telemetry_link') && !activeAi.telemetryActive) {
    return executeWyrdPower(workState, activeAi.id, 'telemetry_link');
  }
  if (wyrdPowers.includes('overcharge_weapon') && !activeAi.overchargeActive) {
    return executeWyrdPower(workState, activeAi.id, 'overcharge_weapon');
  }
  if (wyrdPowers.includes('iron_arm') && !activeAi.ironArmActive) {
    return executeWyrdPower(workState, activeAi.id, 'iron_arm');
  }
  if (wyrdPowers.includes('psychic_shroud') && !activeAi.psychicShroud) {
    return executeWyrdPower(workState, activeAi.id, 'psychic_shroud');
  }
  if (canUseOverwatch(activeAi)) {
    return executeOverwatch(workState, activeAi.id);
  }

  if (bestShot) {
    const withWeapon: SkirmishState = {
      ...workState,
      fighters: workState.fighters.map((f) =>
        f.id === activeAi.id ? { ...f, selectedWeaponId: bestShot!.weapon.id } : f
      ),
    };
    return executeShoot(withWeapon, activeAi.id, bestShot.target.id);
  }

  return executeEndActivation(workState, activeAi.id);
}
