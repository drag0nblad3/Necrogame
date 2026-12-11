import { HOUSES } from '../data/houses';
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
  AiDifficulty,
  ArenaBlueprint,
  ArenaTile,
  BattleKillEvent,
  BionicId,
  CombatLogEntry,
  FaithActId,
  Fighter,
  FighterBattleStats,
  HouseId,
  SkillId,
  SkirmishFighter,
  SkirmishState,
  SkirmishVfxEvent,
  SmokeCloud,
  SquatAncestryId,
  TacticsCardId,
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
  return Boolean(fighter.attachments && fighter.attachments.includes(id));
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
  if (weapon.traits.includes('Unwieldy') && !hasWargear(fighter, 'suspensors') && !fighter.thirdArm) {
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
  options?: { bloodFeast?: boolean; ancestry?: SquatAncestryId }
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
  if (source.legendaryName === 'too_pretty') stats.cl = Math.max(3, stats.cl - 2);
  if (source.legendaryName === 'blade_breaker') stats.m = Math.max(2, stats.m - 1);
  if (options?.bloodFeast && source.houseId === 'corpsegrinder') {
    stats.s += 1;
    stats.a += 1;
  }
  if (options?.ancestry === 'vartijan' && source.houseId === 'squats') {
    stats.cl = Math.max(3, stats.cl - 1);
  }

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
    stimmed: source.chemElixir === 'frenzon_mix',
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
    skills: normalizeFighterSkills(source),
    actionsRemaining: 2,
    activated: false,
    aimed: false,
    killsThisBattle: 0,
    xpEarnedThisBattle: 0,
    xp: source.xp,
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
  pitchBlack?: boolean;
  playerAmmoJack?: boolean;
  enemyAmmoJack?: boolean;
  playerSlopper?: boolean;
  enemySlopper?: boolean;
  playerAncestry?: SquatAncestryId;
  enemyAncestry?: SquatAncestryId;
  playerBloodFeast?: boolean;
  enemyBloodFeast?: boolean;
}): SkirmishState {
  const playMode = params.playMode || 'solo';
  const inferredSize =
    params.arena.boardSize ||
    (params.arena.width >= 24 ? 'large' : params.arena.width >= 18 ? 'standard' : 'compact');
  const sizeSpec = BOARD_SIZES[inferredSize];
  const deployCap = sizeSpec.deployCap;

  const eligiblePlayer = params.playerRoster.filter((f) => !f.inRecovery);
  const fullPlayerPool = eligiblePlayer.length > 0 ? eligiblePlayer : params.playerRoster;
  const deployPlayer = fullPlayerPool.slice(0, deployCap);
  const playerReinforcements = fullPlayerPool.slice(deployCap, deployCap + 2);

  const eligibleEnemy = params.enemyRoster.filter((f) => !f.inRecovery);
  const fullEnemyPool = eligibleEnemy.length > 0 ? eligibleEnemy : params.enemyRoster;
  const enemyInitialCap =
    playMode === 'hotseat' ? deployCap : Math.min(deployCap, Math.max(4, deployPlayer.length));
  const deployEnemy = fullEnemyPool.slice(0, enemyInitialCap);
  const enemyReinforcements = fullEnemyPool.slice(enemyInitialCap, enemyInitialCap + 2);

  const playerSlots = findDeploymentSlots(params.arena, 'player', deployPlayer.length);
  const enemySlots = findDeploymentSlots(params.arena, 'enemy', deployEnemy.length);

  const fighters: SkirmishFighter[] = [
    ...deployPlayer.map((f, i) =>
      toSkirmishFighter(f, 'player', playerSlots[i].x, playerSlots[i].z, playerSlots[i].elevation, i, {
        bloodFeast: params.playerBloodFeast,
        ancestry: params.playerAncestry,
      })
    ),
    ...deployEnemy.map((f, i) =>
      toSkirmishFighter(f, 'enemy', enemySlots[i].x, enemySlots[i].z, enemySlots[i].elevation, i, {
        bloodFeast: params.enemyBloodFeast,
        ancestry: params.enemyAncestry,
      })
    ),
  ];

  // Interactive Zone Mortalis Blast Doors: start CLOSED in Zone Mortalis, OPEN in Sector Mechanicus
  const doorStates: Record<string, boolean> = {};
  for (const t of params.arena.tiles) {
    if (t.propType === 'doorway') {
      doorStates[`${t.x},${t.z}`] = params.arena.boardStyle === 'zone_mortalis';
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

  // STRICT UNDERDOG-ONLY TACTICS CARDS:
  // Only awarded when one gang's deployed rating is at least 50 Cr lower than the opponent's.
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

  const playerTerritoryBoons = params.playerTerritoryBoons || [];
  const enemyTerritoryBoons = params.enemyTerritoryBoons || [];

  const pPriorityMod =
    (params.playerHouseId === 'genestealer' ? 1 : 0) +
    (playerTerritoryBoons.includes('spire_access') ? 1 : 0) +
    (playerTerritoryBoons.includes('tunnels') ? 1 : 0);
  const ePriorityMod =
    (params.enemyHouseId === 'genestealer' ? 1 : 0) +
    (enemyTerritoryBoons.includes('spire_access') ? 1 : 0) +
    (enemyTerritoryBoons.includes('tunnels') ? 1 : 0);

  const playerFirst = d6() + pPriorityMod >= d6() + ePriorityMod;
  const priorityTeam: 'player' | 'enemy' = playerFirst ? 'player' : 'enemy';
  const openingTeam: 'player' | 'enemy' = playMode === 'hotseat' ? priorityTeam : 'player';
  const firstFighter = fighters.find((f) => f.team === 'player') || fighters[0];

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
    pitchBlack: Boolean(params.pitchBlack),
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
    status: 'active',
    logs: initLogs,
    killFeed: [],
    lastVfx: null,
    aiThinking: false,
  };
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
  const canInfiltrate = hasSkill(fighter, 'infiltrate');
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

  return {
    ...state,
    phase: 'battle',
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
  // Engaged fighters cannot perform a normal Move — must Fight, Coup de Grâce, or Retreat!
  if (fighter.condition === 'standing' && isEngaged(state, fighter)) {
    return [];
  }

  const isCrawl = fighter.condition === 'seriously_injured';
  const hipBonus = !isCrawl && hasSkill(fighter, 'hip_shooting') ? 1 : 0;
  const stimBonus = !isCrawl && fighter.stimmed ? 1 : 0;
  const sumpCrossingBonus =
    !isCrawl && state.round === 1 && hasBoon(state, fighter.team, 'sump_crossing') ? 1 : 0;
  const lootPenalty = fighter.carryingLoot ? -1 : 0;
  const baseMove = isCrawl ? Math.max(1, Math.floor(fighter.stats.m / 2)) : fighter.stats.m;
  const maxSteps = Math.max(1, baseMove + extraSteps + hipBonus + stimBonus + sumpCrossingBonus + lootPenalty);
  const hasGrapple = !isCrawl && hasWargear(fighter, 'grapple_launcher');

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
      const stepCost = elevDiff >= 1 && !viaStairs && !hasGrapple ? baseStep + 1.0 : baseStep;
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
  weapon: Weapon
): ShotEvaluation {
  const isGas = weapon.traits.includes('Gas');
  const isTemplate = weapon.traits.includes('Template');
  const isBlast = weapon.traits.includes('Blast');
  const targetAncestry = target.team === 'player' ? state.playerAncestry : state.enemyAncestry;
  const vartijanBonus =
    target.houseId === 'squats' && targetAncestry === 'vartijan' && (isBlast || isTemplate) ? 1 : 0;
  const respiratorBonus = isGas && hasWargear(target, 'respirator') ? 2 : 0;
  const effectiveT = Math.max(1, target.stats.t - target.fleshWounds + respiratorBonus + vartijanBonus);

  // Special Ammo: Dum-Dum Rounds (+1 S on Stub/Pistol/Autogun) & Manstopper Shells (-1 AP, +1 Short Range)
  const dumDumBonus =
    hasAttachment(attacker, 'dumdum_rounds') &&
    (weapon.category === 'Pistol' || weapon.visualType === 'stub')
      ? 1
      : 0;
  const manstopperActive = hasAttachment(attacker, 'manstopper_shells') && weapon.category !== 'Melee';
  const effectiveStr = weapon.strength + dumDumBonus;
  const effectiveAp = weapon.ap - (manstopperActive ? 1 : 0);
  const effectiveShortRange = weapon.shortRange + (manstopperActive ? 1 : 0);

  const escherToxinBonus = attacker.houseId === 'escher' && weapon.traits.includes('Toxin') ? 1 : 0;
  const cawdorWrathBonus = attacker.blessedWrath ? 1 : 0;
  const woundNeed =
    weapon.traits.includes('Toxin') || isGas
      ? Math.max(2, Math.max(3, effectiveT) - escherToxinBonus - cawdorWrathBonus)
      : Math.max(2, woundTargetRoll(effectiveStr, effectiveT) - cawdorWrathBonus);

  const targetTile = getTile(state.arena, target.x, target.z);
  const nomadCoverSaveBonus =
    target.houseId === 'nomads' && (targetTile?.cover === 'half' || targetTile?.cover === 'full') ? 1 : 0;
  const frontalShieldBonus =
    hasWargear(target, 'assault_shield') && isInFrontArc(target, attacker.x, attacker.z) ? 2 : 0;
  let saveNeed = isGas
    ? 7
    : Math.max(2, target.stats.sv - effectiveAp - nomadCoverSaveBonus - frontalShieldBonus);
  if (!isGas && hasWargear(target, 'refractor_field')) {
    saveNeed = Math.min(saveNeed, 5);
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
  if (attacker.outOfAmmoIds.includes(weapon.id)) {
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
    hasBionic(attacker, 'ocular_cyber');

  // Pitch Black darkness visibility cap: 3 tiles (6") unless Revealed, Burning, Thermal Optic, or Cyber-Mastiff within 4 tiles
  const mastiffSpot = attacker.exoticBeast === 'cyber_mastiff' && dist <= 4.25;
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

  // Sheen Bird ignores Partial Cover; Infra-Sight & Bionic/Ocular Eye reduce Cover penalty by 1!
  if (attacker.exoticBeast === 'sheen_bird' && coverPenalty === -1) {
    coverPenalty = 0;
    activeBonuses.push('Sheen Bird (Ignores Cover)');
  } else if (
    coverPenalty < 0 &&
    (hasAttachment(attacker, 'infra_sight') ||
      hasBionic(attacker, 'bionic_eye') ||
      hasBionic(attacker, 'ocular_cyber'))
  ) {
    coverPenalty = Math.min(0, coverPenalty + 1);
    activeBonuses.push('Optic Targeting (+1 vs Cover)');
  }

  // Delaque Shadow Stalkers: extra -1 Hit when target is in cover
  if (target.houseId === 'delaque' && coverPenalty < 0) {
    coverPenalty -= 1;
    activeBonuses.push('Delaque Shadow (-1)');
  }

  // Psychic Shroud Wyrd buff (-2 to be hit)
  if (target.psychicShroud) {
    coverPenalty -= 2;
    activeBonuses.push('Psychic Shroud (-2)');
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

  // Target Priority: warn if a standing unengaged enemy with clear LOS is strictly closer!
  const targetPriorityWarn = state.fighters.some((other) => {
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

  // Van Saar Archeotek Precision: Aim grants +2; Telescopic Sight grants +1 extra at Long Range; Fast Shot +1
  let aimBonus = 0;
  if (attacker.aimed) {
    aimBonus = attacker.houseId === 'vansaar' ? 2 : 1;
    if (hasAttachment(attacker, 'telescopic_sight') && rangeBand === 'Long') {
      aimBonus += 1;
      activeBonuses.push('Telescopic Scope (+1 Long)');
    }
    if (hasSkill(attacker, 'fast_shot')) {
      aimBonus += 1;
      activeBonuses.push('Fast Shot Aim');
    } else if (attacker.houseId === 'vansaar') {
      activeBonuses.push('Van Saar +2 Aim');
    }
  }

  let houseMod = 0;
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
  if (frontalShieldBonus > 0) {
    activeBonuses.push('Vigilance Shield (+2 Sv)');
  }
  if (dumDumBonus > 0) activeBonuses.push('Dum-Dum (+1S)');
  if (manstopperActive) activeBonuses.push('Manstopper (-1 AP)');
  if (hasAttachment(attacker, 'inferno_ammo')) activeBonuses.push('Inferno Blaze');
  if (attacker.blessedWrath) activeBonuses.push("Emperor's Wrath (+1 Wnd/Blaze)");
  if (isGas && respiratorBonus > 0) {
    activeBonuses.push('Respirator (+2T vs Gas)');
  }
  if (!isGas && hasWargear(target, 'refractor_field')) {
    activeBonuses.push('Refractor 5++');
  }
  if (weapon.traits.includes('Melta') && rangeBand === 'Short') {
    activeBonuses.push('Melta Auto-OOA');
  }

  const totalMod = rangeMod + coverPenalty + highGroundBonus + aimBonus + houseMod;
  const needed = Math.min(6, Math.max(2, attacker.stats.bs - totalMod));
  const hitChancePct = Math.round(((7 - needed) / 6) * 100);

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

export function advanceTurnIfNeeded(state: SkirmishState): SkirmishState {
  if (state.status !== 'active') return state;

  const obj = recomputeObjectives(state);
  let next: SkirmishState = {
    ...state,
    playerObjectivesHeld: obj.player,
    enemyObjectivesHeld: obj.enemy,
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
  // 2. Looters: First gang to extract 2 Loot Caskets wins immediately!
  if (next.arena.missionId === 'looters') {
    if (next.lootExtracted.player >= 2) {
      return {
        ...next,
        status: 'victory',
        endReason: `${next.playerGangName} extracted 2 Loot Caskets from the vault!`,
      };
    }
    if (next.lootExtracted.enemy >= 2) {
      return {
        ...next,
        status: 'defeat',
        endReason: `${next.enemyGangName} escaped with 2 Loot Caskets!`,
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
        const bottleBonus =
          (houseId === 'orlock' ? 2 : 0) + (hasBoon(next, team, 'drinking_hole') ? 2 : 0);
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
    const wasConcussed = Boolean(f.concussed) && f.houseId !== 'goliath';

    if (onFire) {
      const extRoll = d6();
      if (extRoll >= 4) {
        onFire = false;
        blazeNotes.push(`${f.name} extinguished flames`);
      } else {
        const effT = Math.max(1, f.stats.t - fleshWounds);
        if (d6() >= woundTargetRoll(3, effT)) {
          if (f.stats.sv > 6 || d6() < f.stats.sv) {
            currentWounds = Math.max(0, currentWounds - 1);
            if (currentWounds === 0) {
              const injMod =
                (f.houseId === 'goliath' ? -1 : 0) +
                (hasSkill(f, 'true_grit') ? -1 : 0) +
                (f.chemElixir === 'night_night' ? -1 : 0);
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
      const rec = d6() + slopperBonus + assistBonus;
      if (rec >= 5) {
        condition = 'pinned';
        fleshWounds += 1;
      } else if (rec <= 1 && f.houseId !== 'goliath') {
        condition = 'out_of_action';
      }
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
      const coolBonus = (f.houseId === 'orlock' ? 2 : 0) + (leaderNearby ? 1 : 0);

      if (broken) {
        // Test Rally
        if (twoD6() + coolBonus >= f.stats.cl) {
          broken = false;
          moraleNotes.push(`${f.name} Rallied!`);
        }
      } else if (teamBottled) {
        // Bottled gang Cool check (Too Pretty for Primus & Sacred Devotion auto-pass!)
        const autoPassMorale = f.legendaryName === 'too_pretty' || Boolean(f.blessedDevotion);
        if (!autoPassMorale && twoD6() + coolBonus < f.stats.cl) {
          broken = true;
          moraleNotes.push(`${f.name} BROKE (fleeing)!`);
        }
      }
    }

    const baseAp =
      condition === 'seriously_injured'
        ? 1
        : wasConcussed && !hasBionic(f, 'cranial_cyber')
        ? 1
        : 2;
    return {
      ...f,
      currentWounds,
      condition,
      fleshWounds,
      onFire,
      broken,
      assistedRecovery: false,
      disarmed: false,
      revealedThisRound: false,
      psychicShroud: false,
      familiarUsedThisRound: false,
      blessedWrath: false,
      blessedDevotion: false,
      concussed: false,
      onOverwatch: false,
      stimmed: false,
      activated: false,
      actionsRemaining: baseAp,
      aimed: false,
    };
  });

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
    (next.playerHouseId === 'genestealer' ? 1 : 0) + (hasBoon(next, 'player', 'spire_access') ? 1 : 0);
  const ePriorityMod =
    (next.enemyHouseId === 'genestealer' ? 1 : 0) + (hasBoon(next, 'enemy', 'spire_access') ? 1 : 0);
  const pPriority = d6() + pPriorityMod;
  const ePriority = d6() + ePriorityMod;
  const priorityTeam: 'player' | 'enemy' = pPriority >= ePriority ? 'player' : 'enemy';
  const firstActive = refreshedFighters.find(
    (f) => f.team === priorityTeam && f.condition !== 'out_of_action'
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
  const nextCawdorFaithDice = {
    player:
      next.playerHouseId === 'cawdor'
        ? Math.min(
            6,
            refreshedFighters.filter((f) => f.team === 'player' && f.condition !== 'out_of_action').length
          )
        : 0,
    enemy:
      next.enemyHouseId === 'cawdor'
        ? Math.min(
            6,
            refreshedFighters.filter((f) => f.team === 'enemy' && f.condition !== 'out_of_action').length
          )
        : 0,
  };

  return {
    ...next,
    round: nextRound,
    priorityTeam,
    activeTeam: priorityTeam,
    selectedFighterId: firstActive?.id ?? null,
    actionMode: 'select',
    fighters: refreshedFighters,
    reinforcements: nextReinforcements,
    smokeClouds: remainingSmoke,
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

  const facing = Math.atan2(destX - fighter.x, destZ - fighter.z);
  const remaining = fighter.actionsRemaining - 1;

  // Check Looters extraction at home edge
  let extractedLoot = false;
  let lootExtracted = { ...state.lootExtracted };
  let lootBonusCredits = { ...state.lootBonusCredits };
  const reachedHomeEdge =
    fighter.team === 'player' ? destZ >= state.arena.depth - 2.25 : destZ <= 1.25;
  if (state.arena.missionId === 'looters' && fighter.carryingLoot && reachedHomeEdge) {
    extractedLoot = true;
    lootExtracted[fighter.team] += 1;
    lootBonusCredits[fighter.team] += 40;
  }

  // Check Ambush breakout across far north edge (row 0) for player
  let escapedAmbush = false;
  let escapedFighters = { ...state.escapedFighters };
  if (state.arena.missionId === 'ambush' && fighter.team === 'player' && destZ <= 0.35) {
    escapedAmbush = true;
    escapedFighters.player += 1;
    lootBonusCredits.player += 25;
  }

  // Check Fragile Rusted Catwalk collapse when stepping onto a fragile elevated gantry tile!
  let nextCollapsed = state.collapsedTiles || [];
  let destElev = getEffectiveTileElevation(state, destTile);
  let collapsedNote = '';
  let collapseWounds = fighter.currentWounds;
  let collapseCond = escapedAmbush ? ('out_of_action' as const) : fighter.condition;
  let collapseVfx: SkirmishVfxEvent | null = null;
  const tileKey = `${destTile.x},${destTile.z}`;
  if (
    !escapedAmbush &&
    destTile.fragile &&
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
      from: { x: destX, y: drop, z: destZ },
      to: { x: destX, y: 0, z: destZ },
      color: 0xf97316,
      label: 'CATWALK COLLAPSED!',
      subLabel: initSave ? 'PINNED AT L0' : '-1W FALL DMG',
    };
  }

  const fighters = state.fighters.map((f) =>
    f.id === fighterId
      ? {
          ...f,
          x: destX,
          z: destZ,
          elevation: destElev,
          facing,
          currentWounds: collapseWounds,
          carryingLoot: extractedLoot ? false : f.carryingLoot,
          condition: collapseCond,
          actionsRemaining: escapedAmbush || collapsedNote ? 0 : remaining,
          activated: escapedAmbush || Boolean(collapsedNote) || remaining <= 0,
          xpEarnedThisBattle: f.xpEarnedThisBattle + (extractedLoot || escapedAmbush ? 2 : 0),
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
  const missionNote = extractedLoot
    ? ' — EXTRACTED LOOT CASKET (+40 Cr)!'
    : escapedAmbush
    ? ' — BROKE OUT OF AMBUSH (+25 Cr)!'
    : '';

  let next: SkirmishState = {
    ...state,
    fighters,
    collapsedTiles: nextCollapsed,
    lootExtracted,
    escapedFighters,
    lootBonusCredits,
    lastVfx: collapseVfx || state.lastVfx,
    actionMode: 'select',
    logs: appendLog(state, {
      round: state.round,
      team: fighter.team,
      headline: `${fighter.name} ${isCrawl ? 'crawled' : 'moved'}${elevNote}${collapsedNote ? ' · CATWALK COLLAPSED!' : extractedLoot ? ' · LOOT EXTRACTED!' : escapedAmbush ? ' · ESCAPED!' : ''}`,
      detail: `Repositioned to sector (${toX}, ${toZ}) at elevation L${destElev}.${missionNote}${collapsedNote}`,
    }),
  };

  if (!escapedAmbush && !isCrawl && !collapsedNote) {
    next = triggerOverwatchReactions(next, fighterId);
  }

  return advanceTurnIfNeeded(next);
}

export function executeStandUp(state: SkirmishState, fighterId: string): SkirmishState {
  const fighter = state.fighters.find((f) => f.id === fighterId);
  if (!fighter || fighter.condition !== 'pinned' || fighter.actionsRemaining <= 0) return state;

  // Spring Up skill: pass Initiative check (Escher gets +1) to stand up for 0 AP!
  let freeStand = false;
  let rollNote = '';
  if (hasSkill(fighter, 'spring_up')) {
    const mod = fighter.houseId === 'escher' ? 1 : 0;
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
  if (hasSkill(fighter, 'overwatch')) return true;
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
  const maxAllies = leader.role === 'Leader' ? 2 : leader.role === 'Champion' ? 1 : 0;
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
  if (attacker.condition !== 'standing' || attacker.actionsRemaining < 1) return [];
  return state.fighters.filter(
    (f) =>
      f.team !== attacker.team &&
      f.condition === 'seriously_injured' &&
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
  if (!attacker || !target || target.condition !== 'seriously_injured' || attacker.actionsRemaining < 1) {
    return state;
  }

  const remaining = attacker.actionsRemaining - 1;
  const spyrerHeal = attacker.houseId === 'spyrers' ? 1 : 0;

  const fighters = state.fighters.map((f) => {
    if (f.id === attackerId) {
      return {
        ...f,
        facing: Math.atan2(target.x - attacker.x, target.z - attacker.z),
        currentWounds: Math.min(f.stats.w, f.currentWounds + spyrerHeal),
        actionsRemaining: remaining,
        activated: remaining <= 0,
        killsThisBattle: f.killsThisBattle + 1,
        xpEarnedThisBattle: f.xpEarnedThisBattle + 2,
        battleStats: addBattleStats(f, { kills: 1, meleeKills: 1 }),
      };
    }
    if (f.id === targetId) {
      return {
        ...f,
        currentWounds: 0,
        condition: 'out_of_action' as const,
        onFire: false,
      };
    }
    return f;
  });

  const vfx: SkirmishVfxEvent = {
    id: `vfx_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    type: 'ooa',
    attackerId: attacker.id,
    targetId: target.id,
    from: { x: attacker.x, y: attacker.elevation, z: attacker.z },
    to: { x: target.x, y: target.elevation, z: target.z },
    color: 0xf43f5e,
    label: 'COUP DE GRÂCE!',
    subLabel: spyrerHeal ? 'RIG REGEN +1W' : 'OUT OF ACTION',
    isCrit: true,
  };

  return advanceTurnIfNeeded({
    ...state,
    fighters,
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
    logs: appendLog(state, {
      round: state.round,
      team: attacker.team,
      headline: `${attacker.name} delivered Coup de Grâce to ${target.name}!`,
      detail: `${target.name} taken Out of Action (+2 XP).${spyrerHeal ? ' Hunting Rig regenerated +1W!' : ''}`,
    }),
  });
}

// --- INTERACTIVE DOORS, LOOT CASKETS, SABOTAGE CORE & SMOKE GRENADES ---

export function getAdjacentDoors(
  state: SkirmishState,
  fighter: SkirmishFighter
): { x: number; z: number; isClosed: boolean }[] {
  if (fighter.condition !== 'standing' || fighter.actionsRemaining < 1) return [];
  const doors: { x: number; z: number; isClosed: boolean }[] = [];
  for (const t of state.arena.tiles) {
    if (
      t.propType === 'doorway' &&
      t.elevation === fighter.elevation &&
      tileDistance(t.x, t.z, fighter.x, fighter.z) <= INTERACT_RANGE
    ) {
      doors.push({ x: t.x, z: t.z, isClosed: isDoorClosed(state, t.x, t.z) });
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
  const wasClosed = Boolean(state.doorStates[key]);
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
        : 'Bulkhead locked — blocks movement and Line of Sight.',
    }),
  });
}

export function getInteractableObjective(
  state: SkirmishState,
  fighter: SkirmishFighter
): { x: number; z: number; kind: 'loot_casket' | 'supply_crate' } | null {
  if (fighter.condition !== 'standing' || fighter.actionsRemaining < 1 || fighter.activated) return null;
  if (state.arena.missionId === 'sabotage') return null; // Sabotage uses Attack Generator Core
  if (state.arena.missionId === 'looters' && fighter.carryingLoot) return null;

  for (const t of state.arena.tiles) {
    if (!t.objective) continue;
    const key = `${t.x},${t.z}`;
    if (state.lootedTiles.includes(key)) continue;
    if (tileDistance(t.x, t.z, fighter.x, fighter.z) <= INTERACT_RANGE && t.elevation === fighter.elevation) {
      return {
        x: t.x,
        z: t.z,
        kind: state.arena.missionId === 'looters' ? 'loot_casket' : 'supply_crate',
      };
    }
  }
  return null;
}

export function executeInteractObjective(state: SkirmishState, fighterId: string): SkirmishState {
  const fighter = state.fighters.find((f) => f.id === fighterId);
  if (!fighter) return state;
  const obj = getInteractableObjective(state, fighter);
  if (!obj) return state;

  const key = `${obj.x},${obj.z}`;
  const remaining = fighter.actionsRemaining - 1;
  const isLooters = obj.kind === 'loot_casket';
  const lootBonusCredits = {
    ...state.lootBonusCredits,
    [fighter.team]: state.lootBonusCredits[fighter.team] + (isLooters ? 0 : 25),
  };

  const fighters = state.fighters.map((f) =>
    f.id === fighterId
      ? {
          ...f,
          carryingLoot: isLooters ? true : f.carryingLoot,
          outOfAmmoIds: isLooters ? f.outOfAmmoIds : [],
          actionsRemaining: remaining,
          activated: remaining <= 0,
          xpEarnedThisBattle: f.xpEarnedThisBattle + 1,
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
        : `${fighter.name} raided Supply Cache (+25 Cr)!`,
      detail: isLooters
        ? 'Carrying heavy casket (-1 Move). Reach your home deployment edge to extract (+40 Cr, 2 wins!).'
        : 'Secured +25 Cr salvage and reloaded all jammed weapons.',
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

// --- UNDERDOG-ONLY TACTICS CARDS ---

export function playUnderdogCard(
  state: SkirmishState,
  cardId: TacticsCardId,
  targetFighterId?: string
): SkirmishState {
  if (state.phase !== 'battle' || state.status !== 'active') return state;
  if (state.underdogTeam !== state.activeTeam) return state;
  if (!state.underdogCards.includes(cardId)) return state;

  const card = UNDERDOG_TACTICS_CARDS[cardId];
  const team = state.activeTeam;
  const remainingCards = state.underdogCards.filter((c) => c !== cardId);
  const selected = state.fighters.find((f) => f.id === state.selectedFighterId);

  if (cardId === 'click') {
    const enemy = state.fighters.find(
      (f) => f.id === targetFighterId && f.team !== team && f.condition !== 'out_of_action'
    );
    if (!enemy) return state;
    const targetWeapon =
      enemy.weapons.find((w) => w.id === enemy.selectedWeaponId && w.category !== 'Melee') ||
      enemy.weapons.find((w) => w.category !== 'Melee' && !enemy.outOfAmmoIds.includes(w.id));
    if (!targetWeapon) return state;

    return {
      ...state,
      underdogCards: remainingCards,
      pendingCardId: null,
      actionMode: 'select',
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
        headline: `Underdog Card: ${card.name} -> ${enemy.name}`,
        detail: `${enemy.name}'s ${targetWeapon.name} immediately jammed (Out of Ammo)!`,
      }),
    };
  }

  if (!selected || selected.team !== team) return state;

  if (cardId === 'lucky_find') {
    return {
      ...state,
      underdogCards: remainingCards,
      pendingCardId: null,
      fighters: state.fighters.map((f) => (f.id === selected.id ? { ...f, outOfAmmoIds: [] } : f)),
      logs: appendLog(state, {
        round: state.round,
        team,
        headline: `Underdog Card: ${card.name} (${selected.name})`,
        detail: 'All jammed and Scarce weapons immediately cleared & reloaded (0 AP)!',
      }),
    };
  }

  if (cardId === 'combat_stimms') {
    return {
      ...state,
      underdogCards: remainingCards,
      pendingCardId: null,
      fighters: state.fighters.map((f) =>
        f.id === selected.id ? { ...f, stimmed: true } : f
      ),
      logs: appendLog(state, {
        round: state.round,
        team,
        headline: `Underdog Card: ${card.name} (${selected.name})`,
        detail: '+1 Move, +1 Strength, +1 Melee Attack & ignores Pinning for this round!',
      }),
    };
  }

  if (cardId === 'chain_activation') {
    return {
      ...state,
      underdogCards: remainingCards,
      pendingCardId: null,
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
        headline: `Underdog Card: ${card.name}`,
        detail: 'Another Ready ally will immediately chain after this activation!',
      }),
    };
  }

  if (cardId === 'smoke_screen') {
    const cloud: SmokeCloud = {
      id: `smoke_card_${Date.now()}`,
      x: selected.x,
      z: selected.z,
      elevation: selected.elevation,
      roundsLeft: 2,
    };
    return {
      ...state,
      underdogCards: remainingCards,
      pendingCardId: null,
      smokeClouds: [...state.smokeClouds, cloud],
      lastVfx: {
        id: `vfx_${Date.now()}`,
        type: 'smoke',
        from: { x: selected.x, y: selected.elevation, z: selected.z },
        to: { x: selected.x, y: selected.elevation, z: selected.z },
        color: 0x94a3b8,
        label: 'EMERGENCY SMOKE',
        subLabel: '0 AP COVER',
      },
      logs: appendLog(state, {
        round: state.round,
        team,
        headline: `Underdog Card: ${card.name} (${selected.name})`,
        detail: 'Instant LOS-blocking Smoke Cloud deployed around fighter (0 AP)!',
      }),
    };
  }

  if (cardId === 'iron_will') {
    return {
      ...state,
      underdogCards: remainingCards,
      pendingCardId: null,
      ironWillActive: { ...state.ironWillActive, [team]: true },
      fighters: state.fighters.map((f) =>
        f.id === selected.id
          ? {
              ...f,
              currentWounds: Math.min(f.stats.w, f.currentWounds + 1),
              condition: f.condition === 'seriously_injured' ? 'pinned' : f.condition,
            }
          : f
      ),
      logs: appendLog(state, {
        round: state.round,
        team,
        headline: `Underdog Card: ${card.name} (${selected.name})`,
        detail: '+1 Wound restored and your next Bottle Test will automatically pass!',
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
  const weapon = fighter.weapons.find((w) => w.id === fighter.selectedWeaponId);
  if (!weapon || !fighter.outOfAmmoIds.includes(weapon.id)) return state;
  if (weapon.traits.includes('Scarce')) return state;

  const ammoJackBonus = (fighter.team === 'player' ? state.playerAmmoJack : state.enemyAmmoJack) ? 1 : 0;
  const bonus =
    (fighter.houseId === 'vansaar' ? 1 : 0) +
    (hasBoon(state, fighter.team, 'promethium_cache') ? 1 : 0) +
    ammoJackBonus;
  const roll = d6();
  const success = roll + bonus >= weapon.ammo;
  const remaining = fighter.actionsRemaining - 1;

  const fighters = state.fighters.map((f) =>
    f.id === fighterId
      ? {
          ...f,
          outOfAmmoIds: success
            ? f.outOfAmmoIds.filter((id) => id !== weapon.id)
            : f.outOfAmmoIds,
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

  const weapon =
    attacker.weapons.find((w) => w.id === attacker.selectedWeaponId) || attacker.weapons[0];
  const initialShot = evaluateShot(state, attacker, initialTarget, weapon);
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
        evaluateShot(state, attacker, f, weapon).canShoot
    );
    if (validTargets.length > 1) {
      const picked = validTargets[Math.floor(Math.random() * validTargets.length)];
      if (picked.id !== target.id) {
        target = picked;
        shot = evaluateShot(state, attacker, target, weapon);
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
          const ev = evaluateShot(state, attacker, other, weapon);
          return ev.canShoot && ev.distance + 0.5 < shot.distance;
        })
        .sort(
          (a, b) =>
            tileDistance(attacker.x, attacker.z, a.x, a.z) -
            tileDistance(attacker.x, attacker.z, b.x, b.z)
        );
      if (closerEnemies.length > 0) {
        target = closerEnemies[0];
        shot = evaluateShot(state, attacker, target, weapon);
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
  const isRadPhage = weapon.traits.includes('Rad-Phage');
  const isKnockback = weapon.traits.includes('Knockback');
  const isConcussion = weapon.traits.includes('Concussion');
  const isMelta = weapon.traits.includes('Melta');
  const isUnstable = weapon.traits.includes('Unstable');
  const isGas = weapon.traits.includes('Gas');

  const atkAncestry = attacker.team === 'player' ? state.playerAncestry : state.enemyAncestry;
  let hitRoll = isTemplate ? 6 : d6();
  // Ironhead Gunnery Clan Ancestry: re-roll natural 1s to Hit with Rapid Fire!
  if (!isTemplate && hitRoll === 1 && isRapidFire && attacker.houseId === 'squats' && atkAncestry === 'gunnery') {
    hitRoll = d6();
    preNotes.push(`Gunnery Clan re-rolled natural 1 -> ${hitRoll}`);
  }
  const scoredHit = isTemplate || hitRoll >= shot.neededRoll;

  // Rapid Fire (Squats Ancestral Grit triggers on 3+ instead of 4+!) & Fast Shot bonus volley
  let numHits = 0;
  if (scoredHit) {
    numHits = 1;
    if (isRapidFire) {
      const rfNeed = attacker.houseId === 'squats' ? 3 : 4;
      if (d6() >= rfNeed) numHits = 2;
    } else if (hasSkill(attacker, 'fast_shot') && !isTemplate && d6() >= 5) {
      numHits = 2;
    }
  }

  // Psychic Familiar: cancels first incoming hit per round on 3+!
  let familiarTriggered = false;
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
  if ((hitRoll === 1 || (isTemplate && d6() === 1)) && !weapon.traits.includes('Plentiful')) {
    const ammoJackBonus = (attacker.team === 'player' ? state.playerAmmoJack : state.enemyAmmoJack) ? 1 : 0;
    const gunneryAmmoBonus = attacker.houseId === 'squats' && atkAncestry === 'gunnery' ? 1 : 0;
    const ammoBonus =
      (attacker.houseId === 'vansaar' ? 1 : 0) +
      (hasBoon(state, attacker.team, 'promethium_cache') ? 1 : 0) +
      ammoJackBonus +
      gunneryAmmoBonus;
    let ammoCheck = d6() + ammoBonus;
    if (ammoCheck < weapon.ammo && attacker.legendaryName === 'bullet_lord') {
      ammoCheck = d6() + ammoBonus;
    }
    if (ammoCheck < weapon.ammo) {
      if (attacker.exoticBeast === 'cyber_arachnid' && !attacker.arachnidUsed) {
        arachnidClearedJam = true;
        preNotes.push('Cyber-Arachnid instantly cleared weapon jam!');
      } else {
        ammoFailed = true;
      }
    }
  }

  // Unstable weapon overheat on natural 1 to Hit (1-3 on D6 = S5 AP-2 self-hit!)
  let attackerSelfWounds = attacker.currentWounds;
  let attackerSelfCond: SkirmishFighter['condition'] = attacker.condition;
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
  let strayWounds = 0;
  let strayCond: SkirmishFighter['condition'] = 'standing';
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
        strayWounds = engagedAlly.currentWounds;
        strayCond = 'pinned';
        const effAllyT = Math.max(1, engagedAlly.stats.t - engagedAlly.fleshWounds);
        if (d6() >= woundTargetRoll(weapon.strength, effAllyT)) {
          const svNeed = isGas ? 7 : Math.max(2, engagedAlly.stats.sv - weapon.ap);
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
  let newX = target.x;
  let newZ = target.z;
  let newElev = target.elevation;
  let killed = false;
  let totalUnsaved = 0;
  let savedAny = false;
  let savesMadeCount = 0;
  let blazeTriggered = false;
  let knockbackTriggered = false;
  let resistedPin = false;
  let meltaAutoOoa = false;
  let rollSummary = isTemplate ? 'Template Auto-Hit' : `Hit ${hitRoll} (need ${shot.neededRoll}+)`;
  let outcomeText = 'Missed target.';
  const traitNotes: string[] = [...preNotes];

  if (numHits > 0) {
    if (newCondition === 'standing') {
      if (target.stimmed) {
        resistedPin = true;
        traitNotes.push('Stimmed (ignored Pin)');
      } else if (hasSkill(target, 'nerves_of_steel')) {
        const coolBonus = target.houseId === 'orlock' ? 2 : 0;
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

    const perHitDamage = hasSkill(target, 'true_grit')
      ? Math.max(1, weapon.damage - 1)
      : weapon.damage;

    for (let h = 0; h < numHits; h++) {
      const autoWound = isShock && !isTemplate && hitRoll === 6 && h === 0;
      const wRoll = autoWound ? 6 : d6();
      rollSummary += autoWound ? ' · Shock Auto-Wnd' : ` · Wnd ${wRoll}/${shot.woundNeed}+`;
      if (autoWound || wRoll >= shot.woundNeed) {
        if (shot.saveNeed <= 6) {
          const svRoll = d6();
          rollSummary += ` · Sv ${svRoll}/${shot.saveNeed}+`;
          if (svRoll < shot.saveNeed) {
            totalUnsaved += perHitDamage;
          } else {
            savedAny = true;
            savesMadeCount++;
          }
        } else {
          totalUnsaved += perHitDamage;
        }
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

    // Van Saar Rad-Phage: on 4+ after any hit, inflicts an extra Flesh Wound (-1 Toughness)!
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

    // Knockback (Squats Ancestral Grit is immune to Knockback!) — including TOXIC SUMP HAZARD!
    if (isKnockback && newCondition !== 'out_of_action' && target.houseId !== 'squats') {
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
          totalUnsaved += drop;
          traitNotes.push(`Knocked off ledge (-${drop}L, +${drop} fall dmg)`);
        } else {
          traitNotes.push('Knocked back 1"');
        }
      } else if (kTile && kTile.type === 'blocked') {
        knockbackTriggered = true;
        if (d6() >= 4) {
          totalUnsaved += 1;
          traitNotes.push('Slammed into bulkhead (+1 dmg)');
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
          totalUnsaved += drop;
          traitNotes.push(`Fell off ledge (I ${initRoll}/${target.stats.i}+ · +${drop} fall dmg)`);
        }
      }
    }

    // Blaze ignite check (Cawdor Articles of Faith ignites on 3+!)
    if (isBlaze && !newOnFire) {
      const blazeNeed = attacker.houseId === 'cawdor' ? 3 : 4;
      if (d6() >= blazeNeed) {
        newOnFire = true;
        blazeTriggered = true;
        traitNotes.push('IGNITED (Blaze)');
      }
    }

    // Concussion (Goliath Gene-Smithed & Van Saar Cranial Cyber ignore Concussion!)
    if (isConcussion && target.houseId !== 'goliath' && !hasBionic(target, 'cranial_cyber')) {
      newConcussed = true;
      traitNotes.push('Concussed (-1 AP next turn)');
    }
    if (luckyTriggered) {
      // flag handled in target state update below via luckyUsedCheck
    }

    if (meltaAutoOoa) {
      newWounds = 0;
      newCondition = 'out_of_action';
      newOnFire = false;
      killed = true;
      outcomeText = `MELTA VAPORIZED! ${target.name} taken Out of Action!`;
    } else if (totalUnsaved > 0) {
      newWounds = Math.max(0, newWounds - totalUnsaved);
      if (newWounds === 0) {
        const injMod =
          (weapon.traits.includes('Sever') ? 1 : 0) -
          (target.houseId === 'goliath' ? 1 : 0) -
          (hasSkill(target, 'true_grit') ? 1 : 0) -
          (target.chemElixir === 'night_night' ? 1 : 0);
        const injRoll = Math.max(1, d6() + injMod);
        if (injRoll >= 5 || target.condition === 'seriously_injured') {
          newCondition = 'out_of_action';
          newOnFire = false;
          killed = true;
          outcomeText = `OUT OF ACTION! (${weapon.name} dealt ${totalUnsaved} damage)`;
        } else if (injRoll >= 3) {
          newCondition = 'seriously_injured';
          outcomeText = `Seriously Injured! (${weapon.name})`;
        } else {
          newFleshWounds += 1;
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
    } else {
      outcomeText = savedAny
        ? `${resistedPin ? 'Hit' : 'Pinned'} ${target.name} (Armor saved the hit).`
        : `${resistedPin ? 'Hit' : 'Pinned'} ${target.name} (shot glanced off).`;
    }
  }

  // Blast & Template splash hits
  const splashAffected = new Map<
    string,
    {
      wounds: number;
      cond: SkirmishFighter['condition'];
      onFire: boolean;
      concussed: boolean;
      killed: boolean;
      dmgDealt: number;
      saved: number;
    }
  >();
  const secondaryPoints: { x: number; y: number; z: number }[] = [];
  let extraKills = 0;
  let splashTotalWounds = 0;

  if (numHits > 0 && (isBlast || isTemplate)) {
    const splashCandidates = state.fighters.filter(
      (f) =>
        f.id !== target.id &&
        f.id !== attacker.id &&
        f.condition !== 'out_of_action' &&
        tileDistance(f.x, f.z, target.x, target.z) <= 1.55 &&
        Math.abs(f.elevation - target.elevation) <= 1 &&
        (!isTemplate || f.team !== attacker.team)
    );
    const splashed = isTemplate ? splashCandidates.slice(0, 2) : splashCandidates;
    for (const sf of splashed) {
      secondaryPoints.push({ x: sf.x, y: sf.elevation, z: sf.z });
      let sCond = sf.condition === 'standing' ? ('pinned' as const) : sf.condition;
      let sWounds = sf.currentWounds;
      const blazeNeed = attacker.houseId === 'cawdor' ? 3 : 4;
      let sFire = Boolean(sf.onFire) || (isBlaze && d6() >= blazeNeed);
      const sConc = Boolean(sf.concussed) || (isConcussion && sf.houseId !== 'goliath');
      let sKilled = false;
      let sDmgDealt = 0;
      let sSaved = 0;

      const sRespBonus = isGas && hasWargear(sf, 'respirator') ? 2 : 0;
      const sEffT = Math.max(1, sf.stats.t - sf.fleshWounds + sRespBonus);
      const sWndNeed =
        weapon.traits.includes('Toxin') || isGas
          ? Math.max(2, Math.max(3, sEffT) - (attacker.houseId === 'escher' ? 1 : 0))
          : woundTargetRoll(weapon.strength, sEffT);
      if (d6() >= sWndNeed) {
        let sSvNeed = isGas ? 7 : sf.stats.sv - weapon.ap;
        if (!isGas && hasWargear(sf, 'refractor_field')) sSvNeed = Math.min(sSvNeed, 5);
        if (sSvNeed > 6 || d6() < sSvNeed) {
          const sDmg = hasSkill(sf, 'true_grit') ? Math.max(1, weapon.damage - 1) : weapon.damage;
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
      splashAffected.set(sf.id, {
        wounds: sWounds,
        cond: sCond,
        onFire: sFire,
        concussed: sConc,
        killed: sKilled,
        dmgDealt: sDmgDealt,
        saved: sSaved,
      });
    }
    if (splashed.length > 0) {
      traitNotes.push(`Splash hit ${splashed.length} nearby fighter${splashed.length > 1 ? 's' : ''}`);
    }
  }

  if (traitNotes.length > 0) {
    outcomeText += ` ${traitNotes.join(' · ')}.`;
  }
  if (ammoFailed) {
    outcomeText += ` ${weapon.name} jammed (Out of Ammo)!`;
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

  const spyrerHeal = attacker.houseId === 'spyrers' && (killed || extraKills > 0) ? 1 : 0;
  const apSpent = isOverwatchShot ? 1 : shot.apCost;
  const remaining = Math.max(0, attacker.actionsRemaining - apSpent);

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

  const fighters = state.fighters.map((f) => {
    if (f.id === attackerId) {
      return {
        ...f,
        facing,
        aimed: false,
        blessedWrath: false,
        arachnidUsed: f.arachnidUsed || arachnidClearedJam,
        revealedThisRound: true,
        currentWounds: Math.min(f.stats.w, attackerSelfWounds + spyrerHeal),
        condition: attackerSelfCond,
        actionsRemaining: attackerSelfCond === 'standing' ? remaining : 0,
        activated: attackerSelfCond !== 'standing' || remaining <= 0,
        outOfAmmoIds: ammoFailed ? [...f.outOfAmmoIds, weapon.id] : f.outOfAmmoIds,
        killsThisBattle: f.killsThisBattle + (killed ? 1 : 0) + extraKills,
        xpEarnedThisBattle:
          f.xpEarnedThisBattle + (killed ? 2 : numHits > 0 ? 1 : 0) + extraKills * 2,
        battleStats: addBattleStats(f, {
          shotsFired: 1,
          shotsHit: numHits > 0 ? 1 : 0,
          woundsDealt: totalShotWounds,
          rangedWounds: totalShotWounds,
          kills: (killed ? 1 : 0) + extraKills,
        }),
      };
    }
    if (f.id === target.id) {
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
        battleStats: addBattleStats(f, {
          savesMade: sp.saved,
          damageTaken: sp.dmgDealt,
        }),
      };
    }
    return f;
  });

  const vfxLabel = killed
    ? meltaAutoOoa
      ? 'MELTA OOA!'
      : 'OUT OF ACTION!'
    : unstableBackfire
    ? 'OVERHEAT!'
    : numHits === 0
    ? strayVictimId
      ? 'STRAY HIT!'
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
    isGas ? 'GAS CLOUD' : null,
    blazeTriggered ? 'BLAZE!' : null,
    knockbackTriggered ? 'KNOCKBACK' : null,
    isConcussion && numHits > 0 && target.houseId !== 'goliath' ? 'CONCUSSED' : null,
    ammoFailed ? 'JAMMED!' : null,
    numHits > 1 ? 'RAPID VOLLEY x2' : null,
    spyrerHeal ? 'RIG REGEN +1W' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const vfx: SkirmishVfxEvent = {
    id: `vfx_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    type: killed ? 'ooa' : isBlast ? 'explosion' : numHits === 0 ? 'miss' : 'shot',
    weaponVisual: weapon.visualType,
    attackerId: attacker.id,
    targetId: target.id,
    from: { x: attacker.x, y: attacker.elevation, z: attacker.z },
    to: { x: newX, y: newElev, z: newZ },
    color: vfxColorForWeapon(weapon),
    label: vfxLabel,
    subLabel: vfxSubLabel || undefined,
    hitCount: numHits,
    damage: totalUnsaved,
    isCrit: killed || totalUnsaved >= 2 || (isShock && hitRoll === 6),
    isMiss: numHits === 0,
    isSaved: numHits > 0 && totalUnsaved === 0 && savedAny,
    isBlaze: blazeTriggered || isBlaze,
    isKnockback: knockbackTriggered,
    isBlast,
    isTemplate,
    isJammed: ammoFailed,
    secondaryPoints: secondaryPoints.length > 0 ? secondaryPoints : undefined,
  };

  return {
    ...state,
    fighters,
    collapsedTiles: nextCollapsedTiles,
    actionMode: 'select',
    lastVfx: vfx,
    killFeed: appendKillEvents(state, shootKillEvents),
    logs: appendLog(state, {
      round: state.round,
      team: attacker.team,
      headline: `${isOverwatchShot ? 'OVERWATCH: ' : ''}${attacker.name} fired ${weapon.name} at ${target.name}`,
      detail: outcomeText,
      rolls: rollSummary,
    }),
  };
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
  const selected = fighter.weapons.find((w) => w.id === fighter.selectedWeaponId);
  if (selected && (selected.category === 'Melee' || selected.traits.includes('Versatile'))) {
    return selected;
  }
  return (
    fighter.weapons.find((w) => w.category === 'Melee') ||
    fighter.weapons.find((w) => w.category === 'Pistol') ||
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

  // Dual-Wielding: +1 Attack if holding >= 2 Melee or Sidearm weapons (and not Disarmed)
  const closeCombatWeapons = attacker.weapons.filter(
    (w) => w.category === 'Melee' || w.traits.includes('Sidearm')
  );
  const dualWieldBonus = !isDisarmed && closeCombatWeapons.length >= 2 ? 1 : 0;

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
  const wsMod = Math.max(-2, Math.min(2, assistAllies - interferenceEnemies + (delaqueAmbush ? 1 : 0)));
  const neededWs = Math.min(6, Math.max(2, attacker.stats.ws - wsMod));

  const chargeBonus = isCharge ? (attacker.houseId === 'corpsegrinder' ? 2 : 1) : 0;
  const combatMasterBonus = hasSkill(attacker, 'combat_master') ? 1 : 0;
  const stimAtkBonus = attacker.stimmed ? 1 : 0;
  const petMeleeBonus =
    attacker.exoticBeast === 'phyrr_cat' ||
    attacker.exoticBeast === 'sumpkroc' ||
    attacker.exoticBeast === 'cyber_mastiff' ||
    attacker.exoticBeast === 'cyber_arachnid'
      ? 1
      : 0;
  const thirdArmBonus = attacker.thirdArm ? 1 : 0;
  const attacks =
    attacker.stats.a +
    chargeBonus +
    combatMasterBonus +
    stimAtkBonus +
    dualWieldBonus +
    petMeleeBonus +
    thirdArmBonus;

  const effectiveT = Math.max(1, target.stats.t - target.fleshWounds);
  const slagStrBonus =
    (attacker.role === 'Leader' || attacker.role === 'Champion') &&
    hasBoon(state, attacker.team, 'slag_furnace')
      ? 1
      : 0;
  const isBackstab =
    (!isDisarmed && meleeWeapon.traits.includes('Backstab') && !isInFrontArc(target, landingX, landingZ)) ||
    delaqueAmbush;
  const baseWeaponStr = isDisarmed ? attacker.stats.s : Math.max(attacker.stats.s, meleeWeapon.strength);
  const sumpkrocMinStr = attacker.exoticBeast === 'sumpkroc' ? Math.max(5, baseWeaponStr) : baseWeaponStr;
  const bionicArmBonus = hasBionic(attacker, 'bionic_arm') ? 1 : 0;
  const atkStrength =
    sumpkrocMinStr +
    (attacker.stimmed ? 1 : 0) +
    slagStrBonus +
    bionicArmBonus +
    (isBackstab ? 1 : 0);

  const escherToxinBonus =
    !isDisarmed && attacker.houseId === 'escher' && meleeWeapon.traits.includes('Toxin') ? 1 : 0;
  const chemVenomBonus = attacker.chemElixir === 'bane_venom' ? 1 : 0;
  const cawdorWrathBonus = attacker.blessedWrath ? 1 : 0;
  const woundNeed =
    !isDisarmed && meleeWeapon.traits.includes('Toxin')
      ? Math.max(2, Math.max(3, effectiveT) - escherToxinBonus - chemVenomBonus - cawdorWrathBonus)
      : Math.max(2, woundTargetRoll(atkStrength, effectiveT) - chemVenomBonus - cawdorWrathBonus);

  const isShock = (!isDisarmed && meleeWeapon.traits.includes('Shock')) || attacker.exoticBeast === 'cyber_arachnid';
  const isRending = (!isDisarmed && meleeWeapon.traits.includes('Rending')) || attacker.exoticBeast === 'phyrr_cat';
  const isDisarmTrait = !isDisarmed && meleeWeapon.traits.includes('Disarm');
  const isMeleeRadPhage = hasBionic(attacker, 'torsonic_cyber');
  const weaponAp = isDisarmed ? 0 : meleeWeapon.ap;
  const weaponDmg = isDisarmed ? 1 : meleeWeapon.damage;

  const targetSlagSaveBonus = hasBoon(state, target.team, 'slag_furnace') ? 1 : 0;
  const bladeBreakerSaveBonus = target.legendaryName === 'blade_breaker' ? 1 : 0;
  const frontalShieldBonus =
    hasWargear(target, 'assault_shield') && isInFrontArc(target, landingX, landingZ) ? 2 : 0;
  const perHitDamage = hasSkill(target, 'true_grit') ? Math.max(1, weaponDmg - 1) : weaponDmg;

  // Defender Parry check (standing, not disarmed, holding a Parry weapon or Orlock Blade Breaker!)
  const defenderCanParry =
    target.condition === 'standing' &&
    !target.disarmed &&
    (target.weapons.some((w) => w.traits.includes('Parry')) || target.legendaryName === 'blade_breaker');
  let parryUsed = false;
  let parryBlocked = false;
  let familiarUsedNow = false;
  let luckyUsedNow = false;
  let radPhageBonusFw = 0;

  let hits = 0;
  let unsaved = 0;
  let targetSavesMade = 0;
  let shockAuto = false;
  let rendingTriggered = false;
  let disarmedTarget = false;

  for (let i = 0; i < attacks; i++) {
    let hRoll = d6();
    if (hRoll >= neededWs && defenderCanParry && !parryUsed) {
      parryUsed = true;
      const reroll = d6();
      if (reroll < neededWs) {
        parryBlocked = true;
        continue;
      }
      hRoll = reroll;
    }
    if (hRoll >= neededWs) {
      if (target.exoticBeast === 'psychic_familiar' && !target.familiarUsedThisRound && !familiarUsedNow) {
        familiarUsedNow = true;
        if (d6() >= 3) {
          continue;
        }
      }
      hits++;
      if (isDisarmTrait && hRoll === 6) {
        disarmedTarget = true;
      }
      const autoWound = isShock && hRoll === 6;
      if (autoWound) shockAuto = true;
      const wRoll = autoWound ? 6 : d6();
      if (autoWound || wRoll >= woundNeed) {
        let svNeed = Math.max(
          2,
          target.stats.sv - weaponAp - targetSlagSaveBonus - bladeBreakerSaveBonus - frontalShieldBonus
        );
        if (hasWargear(target, 'refractor_field')) {
          svNeed = Math.min(svNeed, 5);
        }
        if (svNeed > 6 || d6() < svNeed) {
          if (target.legendaryName === 'lucky' && !target.luckyUsed && !luckyUsedNow) {
            luckyUsedNow = true;
            if (d6() >= 4) {
              targetSavesMade++;
              continue;
            }
          }
          let hitDmg = perHitDamage;
          if (isRending && wRoll === 6) {
            hitDmg += 1;
            rendingTriggered = true;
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
  if (target.stats.t - targetFleshWounds <= 0) {
    targetWounds = 0;
    targetCond = 'out_of_action';
    targetKilled = true;
  }

  if (unsaved > 0 && targetWounds === 0) {
    const injMod =
      (!isDisarmed && meleeWeapon.traits.includes('Sever') ? 1 : 0) -
      (target.houseId === 'goliath' ? 1 : 0) -
      (hasSkill(target, 'true_grit') ? 1 : 0) -
      (target.chemElixir === 'night_night' ? 1 : 0);
    const inj = Math.max(1, d6() + injMod);
    if (inj >= 4 || target.condition === 'seriously_injured') {
      targetCond = 'out_of_action';
      targetKilled = true;
    } else if (inj >= 2) {
      targetCond = 'seriously_injured';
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

  // Reaction counter-attack (skipped if target killed, Versatile reach, or attacker has Combat Master)
  let attackerWounds = attacker.currentWounds;
  let attackerCond: SkirmishFighter['condition'] = attacker.condition;
  let counterNote = '';
  let counterDamage = 0;
  let counterSaved = 0;
  let counterKilled = false;
  const immuneToCounter = isVersatileReach || hasSkill(attacker, 'combat_master');
  if (!targetKilled && targetCond === 'standing' && !immuneToCounter) {
    const cRoll = d6();
    if (cRoll >= target.stats.ws) {
      const targetStr = disarmedTarget || target.disarmed ? target.stats.s : Math.max(target.stats.s, getBestMeleeWeapon(target).strength);
      const cwRoll = d6();
      if (cwRoll >= woundTargetRoll(targetStr, attacker.stats.t)) {
        let atkSv = Math.max(2, attacker.stats.sv - (hasBoon(state, attacker.team, 'slag_furnace') ? 1 : 0));
        if (hasWargear(attacker, 'refractor_field')) atkSv = Math.min(atkSv, 5);
        if (d6() < atkSv) {
          attackerWounds = Math.max(0, attackerWounds - 1);
          counterDamage = 1;
          counterNote = ` ${target.name} landed a reaction blow!`;
          if (attackerWounds === 0) {
            attackerCond = d6() >= 5 ? 'out_of_action' : 'seriously_injured';
            if (attackerCond === 'out_of_action') counterKilled = true;
          }
        } else {
          counterSaved = 1;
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

  const spyrerHeal = attacker.houseId === 'spyrers' && targetKilled ? 1 : 0;
  const remaining = isCharge ? 0 : Math.max(0, attacker.actionsRemaining - 1);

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

  const meleeBlazeIgnite = !targetKilled && hits > 0 && Boolean(attacker.blessedWrath) && d6() >= 3;
  const fighters = state.fighters.map((f) => {
    if (f.id === attackerId) {
      return {
        ...f,
        x: finalX,
        z: finalZ,
        elevation: finalElev,
        facing,
        blessedWrath: false,
        currentWounds: Math.min(f.stats.w, attackerWounds + spyrerHeal),
        condition: attackerCond,
        actionsRemaining: attackerCond === 'standing' ? remaining : 0,
        activated: attackerCond !== 'standing' || remaining <= 0,
        aimed: false,
        killsThisBattle: f.killsThisBattle + (targetKilled ? 1 : 0),
        xpEarnedThisBattle: f.xpEarnedThisBattle + (targetKilled ? 2 : unsaved > 0 ? 1 : 0),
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
        currentWounds: targetWounds,
        fleshWounds: targetFleshWounds,
        condition: targetCond,
        disarmed: f.disarmed || disarmedTarget,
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
  if (dualWieldBonus > 0) meleeMods.push('Dual-Wield +1A');
  if (assistAllies > 0) meleeMods.push(`Assist +${assistAllies}`);
  if (interferenceEnemies > 0) meleeMods.push(`Interference -${interferenceEnemies}`);
  if (isBackstab) meleeMods.push('Backstab +1S');
  if (parryBlocked) meleeMods.push('Parried 1 hit');
  if (rendingTriggered) meleeMods.push('Rending +1D');
  if (disarmedTarget) meleeMods.push('Disarmed foe!');
  if (consolidated) meleeMods.push('Consolidated');

  const verb = isCharge ? 'Charged' : isVersatileReach ? 'Versatile Strike' : 'Fought';
  const weaponLabel = isDisarmed ? 'Unarmed (Disarmed)' : meleeWeapon.name;
  const modsTxt = meleeMods.length > 0 ? ` [${meleeMods.join(' · ')}]` : '';
  const detail = targetKilled
    ? `${verb} with ${weaponLabel}: ${hits}/${attacks} hits — ${target.name} OUT OF ACTION!${modsTxt}${spyrerHeal ? ' Rig regenerated +1W!' : ''}`
    : `${verb} with ${weaponLabel}: ${hits}/${attacks} hits, ${unsaved} damage.${modsTxt}${isVersatileReach ? ' (No reaction — Versatile)' : hasSkill(attacker, 'combat_master') ? ' (Combat Master — no counter)' : ''}${counterNote}`;

  const vfx: SkirmishVfxEvent = {
    id: `vfx_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    type: targetKilled ? 'ooa' : 'melee',
    weaponVisual: meleeWeapon.visualType,
    attackerId: attacker.id,
    targetId: target.id,
    from: { x: landingX, y: landTile.elevation, z: landingZ },
    to: { x: target.x, y: target.elevation, z: target.z },
    color: meleeWeapon.traits.includes('Toxin')
      ? 0x4ade80
      : meleeWeapon.traits.includes('Shock')
      ? 0x38bdf8
      : 0xe89b2d,
    label: targetKilled
      ? 'OUT OF ACTION!'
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
        disarmedTarget ? 'DISARMED!' : null,
        shockAuto ? 'SHOCK!' : null,
        counterNote ? 'COUNTER HIT!' : null,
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
  };

  return advanceTurnIfNeeded({
    ...state,
    fighters,
    actionMode: 'select',
    lastVfx: vfx,
    killFeed: appendKillEvents(state, meleeKillEvents),
    logs: appendLog(state, {
      round: state.round,
      team: attacker.team,
      headline: `${attacker.name} ${isCharge ? 'charged' : 'fought'} ${target.name}!`,
      detail,
      rolls: `${attacks} Atk · WS ${neededWs}+ · S${atkStrength} vs T${effectiveT}`,
    }),
  });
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
  const initRoll = d6();
  let newWounds = fighter.currentWounds;
  let newCond: SkirmishFighter['condition'] = fighter.condition;
  let reactionNote = `Initiative passed (${initRoll} vs I${fighter.stats.i}+) — clean disengage!`;

  if (initRoll < fighter.stats.i && enemies.length > 0) {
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

export function getFighterWyrdPowers(fighter: SkirmishFighter): WyrdPowerId[] {
  return getWyrdPowersForFighter(fighter.houseId, fighter.role).map((p) => p.id);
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
  const wpRoll = twoD6() + choirCount;
  if (wpRoll < caster.stats.ld) {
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
        detail: `Willpower test failed (${wpRoll}${choirCount > 0 ? ` incl. +${choirCount} Choir` : ''} vs Ld ${caster.stats.ld}+).`,
      }),
    });
  }

  if (powerId === 'psychic_shroud') {
    const fighters = state.fighters.map((f) =>
      f.id === casterId
        ? { ...f, psychicShroud: true, actionsRemaining: remaining, activated: remaining <= 0 }
        : f
    );
    return advanceTurnIfNeeded({
      ...state,
      fighters,
      pendingWyrdPower: null,
      actionMode: 'select',
      lastVfx: {
        id: `vfx_wyrd_${Date.now()}`,
        type: 'smoke',
        from: { x: caster.x, y: caster.elevation, z: caster.z },
        to: { x: caster.x, y: caster.elevation, z: caster.z },
        color: 0x818cf8,
        label: 'PSYCHIC SHROUD',
        subLabel: choirCount > 0 ? `CHOIR +${choirCount} · -2 HIT` : '-2 TO BE HIT',
      },
      logs: appendLog(state, {
        round: state.round,
        team: caster.team,
        headline: `${caster.name} manifested Psychic Shroud`,
        detail: `Willpower ${wpRoll}/${caster.stats.ld}+ passed${choirCount > 0 ? ` (Psychoteric Choir +${choirCount})` : ''} — -2 Hit penalty against ${caster.name}.`,
      }),
    });
  }

  const target = state.fighters.find(
    (f) => f.id === targetId && f.team !== caster.team && f.condition !== 'out_of_action'
  );
  if (!target) return state;
  const dist = tileDistance(caster.x, caster.z, target.x, target.z);
  const effectiveRange = power.rangeTiles + (choirCount >= 1 ? 1 : 0);
  if (dist > effectiveRange + 0.35) return state;

  if (powerId === 'hypnosis') {
    const fighters = state.fighters.map((f) => {
      if (f.id === casterId) {
        return { ...f, actionsRemaining: remaining, activated: remaining <= 0 };
      }
      if (f.id === target.id) {
        return {
          ...f,
          condition: f.condition === 'standing' ? ('pinned' as const) : f.condition,
          concussed: true,
        };
      }
      return f;
    });
    return advanceTurnIfNeeded({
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
        color: 0xa855f7,
        label: 'HYPNOTIZED!',
        subLabel: 'PINNED · -1 AP',
      },
      logs: appendLog(state, {
        round: state.round,
        team: caster.team,
        headline: `${caster.name} cast Hypnosis on ${target.name}`,
        detail: `Willpower ${wpRoll}/${caster.stats.ld}+ passed — ${target.name} is Pinned and Concussed (-1 AP)!`,
      }),
    });
  }

  // mind_control (Telepathic Spike): S4 AP-2 D1 psychic blast bypassing cover!
  let newWounds = target.currentWounds;
  let newCond: SkirmishFighter['condition'] =
    target.condition === 'standing' ? 'pinned' : target.condition;
  let killed = false;
  const effT = Math.max(1, target.stats.t - target.fleshWounds);
  if (d6() >= woundTargetRoll(4, effT)) {
    let sv = Math.max(2, target.stats.sv + 2);
    if (hasWargear(target, 'refractor_field')) sv = Math.min(sv, 5);
    if (sv > 6 || d6() < sv) {
      newWounds = Math.max(0, newWounds - 1);
      if (newWounds === 0) {
        if (d6() >= 5 || target.condition === 'seriously_injured') {
          newCond = 'out_of_action';
          killed = true;
        } else {
          newCond = 'seriously_injured';
        }
      }
    }
  }

  const wyrdDmg = Math.max(0, target.currentWounds - newWounds);
  const fighters = state.fighters.map((f) => {
    if (f.id === casterId) {
      return {
        ...f,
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
        currentWounds: newWounds,
        condition: newCond,
        battleStats: addBattleStats(f, { damageTaken: wyrdDmg }),
      };
    }
    return f;
  });

  return advanceTurnIfNeeded({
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
            weaponName: 'Telepathic Spike',
            method: 'wyrd',
          },
        ])
      : state.killFeed,
    lastVfx: {
      id: `vfx_wyrd_${Date.now()}`,
      type: killed ? 'ooa' : 'shot',
      weaponVisual: 'plasma',
      attackerId: caster.id,
      targetId: target.id,
      from: { x: caster.x, y: caster.elevation, z: caster.z },
      to: { x: target.x, y: target.elevation, z: target.z },
      color: 0xc084fc,
      label: killed ? 'MIND SHATTERED!' : newWounds < target.currentWounds ? 'PSYCHIC -1W' : 'MIND PINNED',
      subLabel: 'TELEPATHIC SPIKE',
      isCrit: killed,
    },
    logs: appendLog(state, {
      round: state.round,
      team: caster.team,
      headline: `${caster.name} unleashed Telepathic Spike on ${target.name}`,
      detail: killed
        ? `Willpower ${wpRoll}/${caster.stats.ld}+ — ${target.name} collapsed Out of Action!`
        : `Willpower ${wpRoll}/${caster.stats.ld}+ — psychic lance bypassed cover (${newWounds}W left).`,
    }),
  });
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
      type: 'explosion',
      attackerId: fighter.id,
      from: { x: fighter.x, y: fighter.elevation, z: fighter.z },
      to: { x: bx, y: barrelTile.elevation, z: bz },
      color: 0xf97316,
      label: 'PROMETHIUM BLAST!',
      subLabel: victims.length > 0 ? `HIT ${victims.length} · S5 BLAZE` : 'BARREL DETONATED',
      isBlast: true,
      isBlaze: true,
      isCrit: true,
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

  // 0. If AI is Broken, flee toward home edge!
  if (aiFighter.broken) {
    return executeBrokenFlee(state, aiFighter.id);
  }

  // 0a. Use Stimm-Slug Stash (0 AP) if equipped and healthy
  let workState = state;
  if (canUseStimmSlug(aiFighter) && aiFighter.actionsRemaining === 2) {
    workState = executeUseStimmSlug(workState, aiFighter.id);
  }

  // 0b. If AI is the Underdog and holds a Tactics Card, use it tactically!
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

  // 0c. AI Cawdor uses Faith Dice & AI Nomad Officer summons Ash Storm!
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

  // 6b. Wyrd Powers for Delaque / Genestealer Leaders & Champions
  const wyrdPowers = getFighterWyrdPowers(activeAi);
  if (wyrdPowers.length > 0 && !isEngaged(workState, activeAi)) {
    const nearest = playerTargets.reduce((b, c) =>
      tileDistance(activeAi.x, activeAi.z, c.x, c.z) < tileDistance(activeAi.x, activeAi.z, b.x, b.z) ? c : b
    );
    const nDist = tileDistance(activeAi.x, activeAi.z, nearest.x, nearest.z);
    if (wyrdPowers.includes('mind_control') && nDist <= 6) {
      return executeWyrdPower(workState, activeAi.id, 'mind_control', nearest.id);
    }
    if (wyrdPowers.includes('hypnosis') && nDist <= 5 && nearest.condition === 'standing') {
      return executeWyrdPower(workState, activeAi.id, 'hypnosis', nearest.id);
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

  // 12. Fallback Overwatch or Psychic Shroud if available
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
