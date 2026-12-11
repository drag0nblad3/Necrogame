export type HouseId =
  | 'escher'
  | 'goliath'
  | 'vansaar'
  | 'orlock'
  | 'cawdor'
  | 'delaque'
  | 'enforcers'
  | 'corpsegrinder'
  | 'nomads'
  | 'squats'
  | 'spyrers'
  | 'genestealer';

export type PlayMode = 'solo' | 'hotseat';

export type FighterRole =
  | 'Leader'
  | 'Champion'
  | 'Specialist'
  | 'Ganger'
  | 'Prospect'
  | 'Juve'
  | 'Brute';

export type SkillId =
  | 'overwatch'
  | 'nerves_of_steel'
  | 'spring_up'
  | 'fast_shot'
  | 'true_grit'
  | 'infiltrate'
  | 'hip_shooting'
  | 'combat_master';

export type TacticsCardId =
  | 'click'
  | 'lucky_find'
  | 'combat_stimms'
  | 'chain_activation'
  | 'smoke_screen'
  | 'iron_will';

export interface TacticsCard {
  id: TacticsCardId;
  name: string;
  summary: string;
  targetMode: 'self' | 'enemy' | 'instant';
}

export type WargearId =
  | 'suspensors'
  | 'stimm_slug'
  | 'respirator'
  | 'photo_goggles'
  | 'armored_undersuit'
  | 'refractor_field'
  | 'grapple_launcher'
  | 'assault_shield';

export type ExoticBeastId =
  | 'phyrr_cat'
  | 'sumpkroc'
  | 'cyber_mastiff'
  | 'sheen_bird'
  | 'psychic_familiar'
  | 'cyber_arachnid';

export interface ExoticBeastDef {
  id: ExoticBeastId;
  name: string;
  cost: number;
  houses: HouseId[];
  shortTag: string;
  summary: string;
}

export type WeaponAttachmentId =
  | 'infra_sight'
  | 'telescopic_sight'
  | 'dumdum_rounds'
  | 'inferno_ammo'
  | 'manstopper_shells';

export interface WeaponAttachmentDef {
  id: WeaponAttachmentId;
  name: string;
  cost: number;
  rarity: 'Common' | 'Rare';
  shortTag: string;
  summary: string;
}

export type BionicId =
  | 'bionic_eye'
  | 'bionic_arm'
  | 'bionic_leg'
  | 'ocular_cyber'
  | 'cranial_cyber'
  | 'motive_cyber'
  | 'torsonic_cyber';

export interface BionicDef {
  id: BionicId;
  name: string;
  cost: number;
  houseExclusive?: HouseId[];
  curesKeyword: string;
  shortTag: string;
  summary: string;
}

export type LegendaryNameId = 'too_pretty' | 'bullet_lord' | 'blade_breaker' | 'lucky';

export interface LegendaryNameDef {
  id: LegendaryNameId;
  name: string;
  cost: number;
  perk: string;
  quirk: string;
}

export type SquatAncestryId = 'vartijan' | 'gunnery' | 'prospectors';

export interface SquatAncestryDef {
  id: SquatAncestryId;
  name: string;
  summary: string;
}

export type FaithActId = 'emperors_wrath' | 'path_of_fanatic' | 'sacred_devotion';

export interface FaithActDef {
  id: FaithActId;
  name: string;
  faithCost: number;
  summary: string;
}

export type GangAlignment = 'law_abiding' | 'outlaw';

export type EquipmentSource = 'house_list' | 'trading_post' | 'black_market';

export interface WargearItem {
  id: WargearId;
  name: string;
  cost: number;
  rarity: 'Common' | 'Rare';
  shortTag: string;
  description: string;
}

export type WyrdPowerId = 'hypnosis' | 'mind_control' | 'psychic_shroud';

export interface WyrdPower {
  id: WyrdPowerId;
  name: string;
  houses: HouseId[];
  targetMode: 'enemy' | 'self';
  rangeTiles: number;
  summary: string;
}

export type HangerOnId = 'ammo_jack' | 'rogue_doc' | 'slopper' | 'hive_scum' | 'bounty_hunter';

export interface HangerOnDef {
  id: HangerOnId;
  name: string;
  kind: 'Hanger-On' | 'Hired Gun';
  cost: number;
  summary: string;
}

export type WeaponTrait =
  | 'Rapid Fire'
  | 'Toxin'
  | 'Blaze'
  | 'Knockback'
  | 'Blast'
  | 'Melee'
  | 'Versatile'
  | 'Scarce'
  | 'Shock'
  | 'Plentiful'
  | 'Template'
  | 'Sever'
  | 'Concussion'
  | 'Smoke'
  | 'Parry'
  | 'Backstab'
  | 'Disarm'
  | 'Rending'
  | 'Sidearm'
  | 'Unwieldy'
  | 'Unstable'
  | 'Melta'
  | 'Gas'
  | 'Reckless'
  | 'Rad-Phage';

export interface Weapon {
  id: string;
  name: string;
  category: 'Ranged' | 'Pistol' | 'Melee' | 'Heavy' | 'Grenade';
  cost: number;
  shortRange: number; // in grid tiles (1 tile = 2")
  longRange: number;  // in grid tiles
  accShort: number;
  accLong: number;
  strength: number;
  ap: number;         // negative integer e.g. -1, -2
  damage: number;
  ammo: number;       // 2+ to 6+
  traits: WeaponTrait[];
  rarity: 'Common' | 'House' | 'Rare';
  houseExclusive?: HouseId[];
  visualType: 'las' | 'bolter' | 'plasma' | 'shotgun' | 'stub' | 'sniper' | 'flamer' | 'blade' | 'heavyaxe' | 'web';
}

export interface ArmorItem {
  id: string;
  name: string;
  save: number; // 6+, 5+, 4+, 3+
  cost: number;
  description: string;
}

export interface FighterStats {
  m: number;   // Movement in tiles (e.g. 3 = 6", 2 = 4")
  ws: number;  // Weapon Skill (e.g. 3 means 3+)
  bs: number;  // Ballistic Skill (e.g. 3 means 3+)
  s: number;   // Strength
  t: number;   // Toughness
  w: number;   // Wounds
  i: number;   // Initiative
  a: number;   // Attacks
  ld: number;  // Leadership
  cl: number;  // Cool
  sv: number;  // Armor Save (7 = none, 6 = 6+, 5 = 5+, 4 = 4+, 3 = 3+)
}

export interface LastingInjury {
  id: string;
  name: string;
  effect: string;
  statPenalty?: Partial<FighterStats>;
  inRecovery?: boolean;
}

export interface Fighter {
  id: string;
  name: string;
  role: FighterRole;
  houseId: HouseId;
  cost: number;
  stats: FighterStats;
  weapons: string[]; // Weapon IDs
  armorId: string;
  wargear?: WargearId[];
  exoticBeast?: ExoticBeastId;
  attachments?: WeaponAttachmentId[];
  bionics?: BionicId[];
  legendaryName?: LegendaryNameId;
  thirdArm?: boolean;
  chemElixir?: string;
  geneSmith?: 'natborn' | 'vatborn';
  rigUpgrades?: number;
  isMercenary?: boolean;
  specialMarketAccess?: boolean;
  xp: number;
  advances: number;
  kills: number;
  injuries: LastingInjury[];
  inRecovery: boolean;
  skills: string[];
  careerStats?: FighterCareerStats;
}

export interface FighterCareerStats {
  battles: number;
  woundsDealt: number;
  shotsFired: number;
  shotsHit: number;
  barrelsDetonated: number;
  mvpAwards: number;
  awardHistory: string[];
}

export interface FighterBattleStats {
  shotsFired: number;
  shotsHit: number;
  meleeSwings: number;
  meleeHits: number;
  woundsDealt: number;
  rangedWounds: number;
  meleeWounds: number;
  kills: number;
  meleeKills: number;
  savesMade: number;
  barrelsDetonated: number;
  objectivesSecured: number;
  damageTaken: number;
}

export interface BattleKillEvent {
  id: string;
  round: number;
  killerId?: string;
  killerName: string;
  killerTeam: 'player' | 'enemy' | 'hazard';
  killerHouseId?: HouseId;
  victimId: string;
  victimName: string;
  victimTeam: 'player' | 'enemy';
  victimHouseId: HouseId;
  weaponName: string;
  method: 'ranged' | 'melee' | 'blast' | 'blaze' | 'fall' | 'coup_de_grace' | 'wyrd';
}

export type BattleAwardId =
  | 'mvp'
  | 'deadeye'
  | 'butcher'
  | 'ironclad'
  | 'demolitionist'
  | 'scavenger';

export interface BattleAward {
  id: BattleAwardId;
  title: string;
  fighterId: string;
  sourceFighterId: string;
  fighterName: string;
  team: 'player' | 'enemy';
  houseId: HouseId;
  statLine: string;
}

export interface SavedGang {
  id: string;
  name: string;
  houseId: HouseId;
  fighters: Fighter[];
  budgetCredits: number; // e.g. 1000 standard, 0 = open
  createdAt: number;
  updatedAt: number;
}

export interface HouseDefinition {
  id: HouseId;
  name: string;
  shortName: string;
  epithet: string;
  category: 'Clan House' | 'Hive Faction';
  summary: string;
  houseRuleName: string;
  houseRuleDesc: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  armorHex: number;
  clothHex: number;
  accentHex: number;
  skinHex: number;
  silhouette:
    | 'agile'
    | 'brute'
    | 'tech'
    | 'biker'
    | 'zealot'
    | 'coat'
    | 'armored'
    | 'butcher'
    | 'nomad'
    | 'squat'
    | 'spyrer'
    | 'cult';
  baseStats: Record<FighterRole, FighterStats>;
  roleCosts: Record<FighterRole, number>;
  roleTitles: Record<FighterRole, string>;
  signatureWeapons: string[];
  defaultArmor: string;
  namePool: string[];
}

// --- 3D TERRAIN & SKIRMISH TYPES ---

export type BoardStyle = 'sector_mechanicus' | 'zone_mortalis';
export type BoardSize = 'compact' | 'standard' | 'large';
export type AiDifficulty = 'recruit' | 'ganger' | 'veteran';

export type MissionId =
  | 'stand_off'
  | 'tunnel_skirmish'
  | 'looters'
  | 'ambush'
  | 'sabotage'
  | 'sneak_attack';

export interface BookMission {
  id: MissionId;
  name: string;
  bookRef: string;
  defaultStyle: BoardStyle;
  defaultSize: BoardSize;
  deployment: 'opposing' | 'ambush' | 'breach';
  objectiveCount: number;
  summary: string;
  tacticalNote: string;
}

export type TileType = 'floor' | 'gantry' | 'tower' | 'sump' | 'blocked';
export type CoverType = 'none' | 'half' | 'full';
export type CardinalDir = 'n' | 's' | 'e' | 'w';

export interface ArenaTile {
  x: number;
  z: number;
  elevation: number; // 0 = ground, 1 = gantry (+1.65u), 2 = tower (+3.3u)
  type: TileType;
  cover: CoverType;
  hasLadder?: boolean;
  hasStairs?: boolean;
  stairDir?: CardinalDir; // direction ascending toward higher elevation
  objective?: boolean;
  fragile?: boolean;
  propType?:
    | 'crate'
    | 'barricade'
    | 'bulkhead'
    | 'high_wall'
    | 'container'
    | 'doorway'
    | 'pipe'
    | 'vat'
    | 'pillar'
    | 'fuel_barrel'
    | 'none';
}

export interface ArenaBlueprint {
  id: string;
  name: string;
  subtitle: string;
  boardStyle: BoardStyle;
  boardSize: BoardSize;
  missionId: MissionId;
  seed: number;
  maxSightlineInches: number;
  wallCount: number;
  stairCount: number;
  width: number;
  depth: number;
  fogColor: number;
  keyLightColor: number;
  sumpColor: number;
  tiles: ArenaTile[];
}

export type FighterCondition = 'standing' | 'pinned' | 'seriously_injured' | 'out_of_action';

export interface SkirmishFighter {
  id: string;
  sourceFighterId: string;
  name: string;
  role: FighterRole;
  houseId: HouseId;
  team: 'player' | 'enemy';
  x: number;
  z: number;
  elevation: number;
  facing: number; // radians
  stats: FighterStats;
  currentWounds: number;
  fleshWounds: number;
  weapons: Weapon[];
  armorId?: string;
  selectedWeaponId: string;
  outOfAmmoIds: string[];
  condition: FighterCondition;
  onFire?: boolean;
  concussed?: boolean;
  onOverwatch?: boolean;
  carryingLoot?: boolean;
  stimmed?: boolean;
  stimmUsed?: boolean;
  broken?: boolean;
  assistedRecovery?: boolean;
  disarmed?: boolean;
  revealedThisRound?: boolean;
  psychicShroud?: boolean;
  wargear: WargearId[];
  exoticBeast?: ExoticBeastId;
  attachments?: WeaponAttachmentId[];
  bionics?: BionicId[];
  legendaryName?: LegendaryNameId;
  thirdArm?: boolean;
  familiarUsedThisRound?: boolean;
  arachnidUsed?: boolean;
  luckyUsed?: boolean;
  blessedWrath?: boolean;
  blessedDevotion?: boolean;
  chemElixir?: string;
  geneSmith?: 'natborn' | 'vatborn';
  skills: SkillId[];
  actionsRemaining: number;
  activated: boolean;
  aimed: boolean;
  killsThisBattle: number;
  xpEarnedThisBattle: number;
  xp: number;
  battleStats?: FighterBattleStats;
}

export type SkirmishActionMode =
  | 'select'
  | 'move'
  | 'shoot'
  | 'charge'
  | 'fight'
  | 'smoke'
  | 'card_enemy'
  | 'wyrd';

export interface SmokeCloud {
  id: string;
  x: number;
  z: number;
  elevation: number;
  roundsLeft: number;
}

export interface GeneratorTarget {
  x: number;
  z: number;
  elevation: number;
  wounds: number;
  maxWounds: number;
  toughness: number;
}

export interface CombatLogEntry {
  id: string;
  round: number;
  team: 'player' | 'enemy' | 'system';
  headline: string;
  detail: string;
  rolls?: string;
}

export interface SkirmishVfxEvent {
  id: string;
  type: 'shot' | 'melee' | 'explosion' | 'hit' | 'miss' | 'ooa' | 'blaze' | 'smoke';
  weaponVisual?: Weapon['visualType'];
  attackerId?: string;
  targetId?: string;
  from: { x: number; y: number; z: number };
  to: { x: number; y: number; z: number };
  color: number;
  label?: string;
  subLabel?: string;
  hitCount?: number;
  damage?: number;
  isCrit?: boolean;
  isMiss?: boolean;
  isSaved?: boolean;
  isBlaze?: boolean;
  isKnockback?: boolean;
  isBlast?: boolean;
  isTemplate?: boolean;
  isJammed?: boolean;
  secondaryPoints?: { x: number; y: number; z: number }[];
}

export interface SkirmishState {
  arena: ArenaBlueprint;
  playMode: PlayMode;
  aiDifficulty?: AiDifficulty;
  phase: 'deploy' | 'battle';
  deployZones: {
    player: { x: number; z: number }[];
    enemy: { x: number; z: number }[];
  };
  territoryId?: string;
  territoryName: string;
  rescueFighterId?: string;
  round: number;
  maxRounds: number;
  priorityTeam: 'player' | 'enemy';
  activeTeam: 'player' | 'enemy';
  selectedFighterId: string | null;
  actionMode: SkirmishActionMode;
  fighters: SkirmishFighter[];
  playerGangId?: string;
  enemyGangId?: string;
  playerHouseId: HouseId;
  enemyHouseId: HouseId;
  playerGangName: string;
  enemyGangName: string;
  playerBottled: boolean;
  enemyBottled: boolean;
  playerObjectivesHeld: number;
  enemyObjectivesHeld: number;
  // Interactive terrain, mission mechanics & smoke
  doorStates: Record<string, boolean>; // "x,z" => true if CLOSED/SEALED
  lootedTiles: string[]; // "x,z" of looted caskets
  lootExtracted: { player: number; enemy: number };
  escapedFighters: { player: number; enemy: number };
  generatorTarget?: GeneratorTarget;
  smokeClouds: SmokeCloud[];
  // Group Activation & Underdog Tactics Cards (STRICTLY underdog boon!)
  groupActivationChain: {
    team: 'player' | 'enemy';
    remaining: number;
    originX: number;
    originZ: number;
    maxRange: number;
  } | null;
  underdogTeam: 'player' | 'enemy' | null;
  underdogRatingDiff: number;
  underdogCards: TacticsCardId[];
  ironWillActive: { player: boolean; enemy: boolean };
  pendingCardId?: TacticsCardId | null;
  // Active campaign territory boons
  playerTerritoryBoons: string[];
  enemyTerritoryBoons: string[];
  lootBonusCredits: { player: number; enemy: number };
  // Pitch Black, Wyrd Powers, Reinforcements & Hangers-On
  pitchBlack?: boolean;
  pendingWyrdPower?: WyrdPowerId | null;
  reinforcements?: { player: Fighter[]; enemy: Fighter[] };
  fullPlayerRoster?: Fighter[];
  playerAmmoJack?: boolean;
  enemyAmmoJack?: boolean;
  playerSlopper?: boolean;
  enemySlopper?: boolean;
  // Interactive 3D Hazards & House Faction Systems
  detonatedBarrels?: string[];
  collapsedTiles?: string[];
  cawdorFaithDice?: { player: number; enemy: number };
  ashStormRounds?: number;
  ashStormUsed?: { player: boolean; enemy: boolean };
  playerAncestry?: SquatAncestryId;
  enemyAncestry?: SquatAncestryId;
  playerBloodFeast?: boolean;
  enemyBloodFeast?: boolean;
  status: 'active' | 'victory' | 'defeat';
  endReason?: string;
  logs: CombatLogEntry[];
  killFeed?: BattleKillEvent[];
  lastVfx: SkirmishVfxEvent | null;
  aiThinking: boolean;
}

// --- DOMINION CAMPAIGN TYPES ---

export interface Territory {
  id: string;
  name: string;
  sector: string;
  arenaId: string;
  missionId: MissionId;
  preferredStyle: BoardStyle;
  mapX: number; // 0..100 SVG coordinate
  mapY: number; // 0..100 SVG coordinate
  connections: string[];
  ownerId: string | null; // 'player' or human player id ('p1','p2'...) or rival gang id or null
  incomeCredits: number;
  reputationBonus: number;
  boonTitle: string;
  boonDesc: string;
}

export interface RivalGang {
  id: string;
  name: string;
  houseId: HouseId;
  rating: number;
  reputation: number;
  wins: number;
  losses: number;
  fighters: Fighter[];
}

export interface CapturedFighterRecord {
  fighter: Fighter;
  capturedById: string;
  capturedByName: string;
  capturedByHouseId: HouseId;
  ransomCost: number;
}

export interface CampaignPlayerGang {
  id: string; // 'player' for solo/P1, 'player_2', 'player_3', 'player_4' for hot-seat
  name: string;
  houseId: HouseId;
  credits: number;
  reputation: number;
  battlesFought: number;
  battlesWon: number;
  roster: Fighter[];
  stashWeapons: string[];
  capturedFighters?: CapturedFighterRecord[];
  rareTradeRoll?: number;
  hangersOn?: HangerOnId[];
  alignment?: GangAlignment;
  meatStash?: number;
  bloodFeastReady?: boolean;
  squatAncestry?: SquatAncestryId;
}

export interface CampaignState {
  id: string;
  mode?: PlayMode; // defaults to 'solo' for legacy saves
  players?: CampaignPlayerGang[]; // present in hot-seat campaigns (and synced for solo)
  activePlayerIndex?: number; // index into players[] for hot-seat turn rotation
  gangName: string;
  houseId: HouseId;
  credits: number;
  reputation: number;
  cycle: number; // 1..6 (1-3 Occupation, 4-6 Takeover)
  phase: 'Occupation' | 'Downtime' | 'Takeover' | 'Dominion Complete';
  downtimeClaimed?: boolean;
  battlesFought: number;
  battlesWon: number;
  roster: Fighter[];
  stashWeapons: string[]; // owned weapon IDs in stash
  capturedFighters?: CapturedFighterRecord[];
  rareTradeRoll?: number;
  hangersOn?: HangerOnId[];
  alignment?: GangAlignment;
  meatStash?: number;
  bloodFeastReady?: boolean;
  squatAncestry?: SquatAncestryId;
  territories: Territory[];
  rivals: RivalGang[];
  history: { cycle: number; summary: string; outcome: 'win' | 'loss' | 'event' }[];
}

export interface PostBattleGangSummary {
  gangName: string;
  houseId: HouseId;
  won: boolean;
  creditsEarned: number;
  reputationDelta: number;
  capturedFighterName?: string;
  rescuedFighterName?: string;
  fighterReports: {
    fighterId: string;
    name: string;
    xpGained: number;
    kills: number;
    injuryRolled?: LastingInjury;
    recoveredFromPrior?: boolean;
  }[];
}

export interface PostBattleReport {
  outcome: 'victory' | 'defeat';
  playMode?: PlayMode;
  winnerName?: string;
  loserName?: string;
  territoryId?: string;
  territoryName: string;
  territoryClaimed: boolean;
  claimedByName?: string;
  creditsEarned: number;
  reputationDelta: number;
  fighterReports: {
    fighterId: string;
    name: string;
    xpGained: number;
    kills: number;
    injuryRolled?: LastingInjury;
    recoveredFromPrior?: boolean;
  }[];
  attackerSummary?: PostBattleGangSummary;
  defenderSummary?: PostBattleGangSummary;
  awards?: BattleAward[];
  killFeed?: BattleKillEvent[];
  rivalEvent?: string;
}
