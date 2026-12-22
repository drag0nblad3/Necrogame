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
  | 'genestealer'
  | 'chaos_helot'
  | 'venators'
  | 'outcasts';

export type PlayMode = 'solo' | 'hotseat';

export type FighterRole =
  | 'Leader'
  | 'Champion'
  | 'Specialist'
  | 'Ganger'
  | 'Prospect'
  | 'Juve'
  | 'Brute';

export type SkillTreeId =
  | 'Agility'
  | 'Brawn'
  | 'Combat'
  | 'Cunning'
  | 'Ferocity'
  | 'Leadership'
  | 'Savant'
  | 'Shooting'
  | 'House';

export type SkillId =
  // Agility (6)
  | 'spring_up'
  | 'dodge'
  | 'catfall'
  | 'clamber'
  | 'mighty_leap'
  | 'sprint'
  // Brawn (6)
  | 'bulging_biceps'
  | 'bull_charge'
  | 'crushing_blow'
  | 'headbutt'
  | 'hurl'
  | 'iron_jaw'
  // Combat (6)
  | 'combat_master'
  | 'counter_attack'
  | 'disarm'
  | 'parry'
  | 'rain_of_blows'
  | 'step_aside'
  // Cunning (6)
  | 'backstab'
  | 'escape_artist'
  | 'evade'
  | 'infiltrate'
  | 'lie_low'
  | 'overwatch'
  // Ferocity (6)
  | 'berserker'
  | 'fearsome'
  | 'impetuous'
  | 'nerves_of_steel'
  | 'true_grit'
  | 'unstoppable'
  // Leadership (6)
  | 'commanding_presence'
  | 'inspirational'
  | 'iron_will_skill'
  | 'mentor'
  | 'overseer'
  | 'regroup'
  // Savant (6)
  | 'ballistics_expert'
  | 'connected'
  | 'fixer'
  | 'medicae'
  | 'munitioneer'
  | 'savvy_trader'
  // Shooting (6)
  | 'fast_shot'
  | 'gunfighter'
  | 'hip_shooting'
  | 'marksman'
  | 'precision_shot'
  | 'trick_shot'
  // House / Faction Specialty (12)
  | 'finesse_combat_virtuoso'
  | 'muscle_ironman'
  | 'tech_weaponsmith'
  | 'bravado_big_brother'
  | 'piety_devotional_frenzy'
  | 'obfuscation_faceless'
  | 'drill_got_your_six'
  | 'savagery_slaughterborn'
  | 'wastes_born_in_the_saddle'
  | 'wisdom_dependable_like_kin'
  | 'spire_hunting_instinct'
  | 'underhive_scavenger_king';

export type TacticsCardId =
  // 6 Shared Underdog / Universal Tactics Cards
  | 'click'
  | 'lucky_find'
  | 'combat_stimms'
  | 'chain_activation'
  | 'smoke_screen'
  | 'iron_will'
  // 14 Signature House Tactics Cards
  | 'escher_chems_of_war'
  | 'goliath_adrenaline_surge'
  | 'vansaar_overcharged_capacitors'
  | 'orlock_grit_and_iron'
  | 'cawdor_path_of_the_doomed'
  | 'delaque_lights_out'
  | 'enforcers_breach_and_clear'
  | 'corpsegrinder_bloodlust_frenzy'
  | 'nomads_dust_veil'
  | 'squats_grudge_settled'
  | 'spyrers_apex_ambush'
  | 'genestealer_lurking_horror'
  | 'chaos_dark_benediction'
  | 'venators_dead_or_alive'
  | 'outcasts_scum_swarm';

export interface TacticsCard {
  id: TacticsCardId;
  name: string;
  summary: string;
  targetMode: 'self' | 'enemy' | 'instant';
  houseId?: HouseId;
}

export type ChaosPatronId = 'khorne' | 'nurgle' | 'tzeentch' | 'slaanesh';

export type AbhumanLineageId = 'human' | 'beastman' | 'ogryn' | 'squat' | 'ratling';

export type OutcastArchetypeId = 'survivor' | 'gunslinger' | 'mastermind' | 'wyrd';

export type GeneSmithOriginId = 'vatborn' | 'natborn' | 'unborn';

export type GeneSmithUpgradeId =
  // Vatborn
  | 'terminal_biology'
  | 'proto_goliath'
  | 'muscle_bound'
  | 'dermal_hardening'
  | 'over_developed_musculature'
  | 'corrupted_slough'
  // Natborn
  | 'prime_specimen'
  | 'iron_willed'
  | 'tyrants_own'
  | 'scarred_veteran'
  // Unborn
  | 'wasteland_cunning'
  | 'outsiders_eye'
  | 'sump_survivor'
  | 'guild_taught_savant';

export interface PriceModifierReason {
  label: string;
  effect: string;
  detail: string;
  kind?: 'percent' | 'flat' | 'override' | 'surcharge';
}

export interface PriceBreakdown {
  baseCost: number;
  finalCost: number;
  totalSaved: number;
  hasDiscount: boolean;
  percentOff: number;
  reasons: PriceModifierReason[];
  capApplied?: string;
}

export type BruteVariantId =
  | 'ambot'
  | 'servitor_ogryn'
  | 'khimerix'
  | 'zerker'
  | 'arachni_rig'
  | 'orlock_lugger'
  | 'stig_shambler'
  | 'piscean_spektor'
  | 'sanctioner'
  | 'corpse_harvester'
  | 'arthromite_duneskuttler'
  | 'exo_driller'
  | 'genestealer_aberrant'
  | 'chaos_spawn_brute'
  | 'outcast_mutated_ogryn';

export type FighterVariantId =
  | 'escher_matriarch'
  | 'escher_death_maiden'
  | 'goliath_stimmer'
  | 'vansaar_archeotek'
  | 'vansaar_neotek'
  | 'orlock_arms_master'
  | 'orlock_wrecker'
  | 'cawdor_redemptionist_priest'
  | 'cawdor_deacon'
  | 'delaque_nacht_ghul'
  | 'delaque_psy_gheist'
  | 'enforcer_subjugator_sergeant'
  | 'enforcer_subjugator_patrolman'
  | 'corpse_initiate'
  | 'nomad_stormcaller'
  | 'squat_exo_master'
  | 'spyrer_sovereign'
  | 'gsc_alpha'
  | 'gsc_adept'
  | 'chaos_witch'
  | 'outcast_wyrd';

export type AllianceCategory = 'merchant_guild' | 'criminal_org' | 'noble_house';

export type CampaignMode = 'dominion' | 'law_and_misrule' | 'underhells';

export type GuildAllianceId =
  // Merchant Guilds
  | 'water_guild'
  | 'promethium_guild'
  | 'corpse_guild'
  | 'slave_guild'
  | 'coin_guild'
  // Criminal Organizations
  | 'cold_traders'
  | 'psi_syndica'
  | 'narco_lords'
  | 'imperial_imposters'
  // Noble Houses
  | 'house_greim'
  | 'house_ulanti'
  | 'house_koiron'
  | 'house_ran_lo';

export interface GuildAllianceState {
  guildId: GuildAllianceId;
  standing: 'loyal' | 'favored' | 'strained';
  cyclesHeld: number;
  brokePact?: boolean;
  tributeOwed?: number;
}

export type DramatisPersonaeId =
  | 'kal_jerico'
  | 'mad_donna'
  | 'krotos_hark'
  | 'yar_umbra'
  | 'gor_half_horn'
  | 'eyros_slagmyst'
  | 'scabs'
  | 'belladonna'
  | 'baertrum_arturos'
  | 'slate_merdena'
  | 'thaetos_23_2'
  | 'grendl_grendlsen';

export type SubPlotId =
  | 'assassinate_officer'
  | 'hold_high_ground'
  | 'loot_and_pillage'
  | 'no_mercy'
  | 'blood_feud'
  | 'sabotage_supply'
  | 'first_blood'
  | 'stealth_strike'
  | 'trial_by_fire'
  | 'stand_your_ground'
  | 'bounty_hunt'
  | 'relic_recovery';

export interface ActiveSubPlotState {
  id: SubPlotId;
  progress: number;
  target: number;
  completed: boolean;
}

export type BadzoneConditionId =
  | 'standard'
  | 'pitch_black'
  | 'toxic_sump'
  | 'hive_quake'
  | 'acid_rain'
  | 'ripperjack_nest';

export type BadzoneEventId =
  | 'calm'
  | 'power_outage'
  | 'sump_gas_drift'
  | 'hive_quake'
  | 'acid_rain'
  | 'ripperjack_swarm'
  | 'promethium_leak';

export interface ActiveBadzoneEvent {
  id: BadzoneEventId;
  roll: number;
  name: string;
  summary: string;
  roundTriggered: number;
}

export interface ToxicGasCloud {
  id: string;
  x: number;
  z: number;
  elevation: number;
  roundsLeft: number;
}

export interface SwarmHazard {
  id: string;
  x: number;
  z: number;
  elevation: number;
  roundsLeft: number;
}

export type WargearId =
  | 'suspensors'
  | 'stimm_slug'
  | 'respirator'
  | 'photo_goggles'
  | 'armored_undersuit'
  | 'refractor_field'
  | 'grapple_launcher'
  | 'assault_shield'
  | 'cameleoline_cloak'
  | 'conversion_field'
  | 'displacer_field'
  | 'bio_booster'
  | 'medicae_kit'
  | 'drop_rig'
  | 'grav_chute'
  | 'filter_plugs'
  | 'blindsnake_pouch'
  | 'ammo_belt'
  | 'frenzon_collar'
  | 'web_solvent';

export type ExoticBeastId =
  | 'phyrr_cat'
  | 'sumpkroc'
  | 'cyber_mastiff'
  | 'sheen_bird'
  | 'psychic_familiar'
  | 'cyber_arachnid'
  | 'grapplehawk'
  | 'millisaurs'
  | 'giant_rat'
  | 'psyber_eagle'
  | 'phelynx';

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
  | 'manstopper_shells'
  | 'mono_sight'
  | 'las_projector'
  | 'suspensor_web'
  | 'hotshot_las_pack'
  | 'rad_rounds'
  | 'executioner_ammo'
  | 'gunshroud';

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
  | 'torsonic_cyber'
  | 'bionic_heart'
  | 'bionic_chest'
  | 'lobo_chip'
  | 'servo_harness'
  | 'sub_dermal_armor';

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

export type WyrdDisciplineId =
  | 'biomancy'
  | 'chronomancy'
  | 'pyromancy'
  | 'telekinesis'
  | 'telepathy'
  | 'technomancy'
  | 'madness'
  | 'delusion'
  | 'darkness'
  | 'cult_warp';

export type WyrdPowerId =
  // Biomancy (6)
  | 'iron_arm'
  | 'quickening'
  | 'arachnosis'
  | 'flesh_mend'
  | 'hammerhand'
  | 'bio_lightning'
  // Chronomancy (6)
  | 'freeze_time'
  | 'chrono_crystal'
  | 'echoes_of_the_past'
  | 'snap_back'
  | 'time_warp'
  | 'warp_speed'
  // Pyromancy (6)
  | 'scouring'
  | 'flame_blast'
  | 'fire_shield'
  | 'molten_beam'
  | 'spontaneous_combustion'
  | 'wall_of_flame'
  // Telekinesis (6)
  | 'assail'
  | 'dark_shield'
  | 'crush'
  | 'force_blast'
  | 'levitation'
  | 'shockwave'
  // Telepathy (6)
  | 'hypnosis'
  | 'mind_control'
  | 'psychic_shroud'
  | 'hallucinations'
  | 'maddening_visions'
  | 'terrifying_scream'
  // Technomancy (6)
  | 'sabotage_weapon'
  | 'overcharge_weapon'
  | 'machine_curse'
  | 'repair_automaton'
  | 'scrambler_field'
  | 'telemetry_link'
  // Delaque Psychoterica — Madness (3)
  | 'penumbral_mirror'
  | 'eternal_slumber'
  | 'suicidal_embrace'
  // Delaque Psychoterica — Delusion (3)
  | 'unbreakable_mirror'
  | 'phantom_whisper'
  | 'false_orders'
  // Delaque Psychoterica — Darkness (3)
  | 'spatial_psychosis'
  | 'void_siphon'
  | 'shadow_step'
  // Cult / Chaos / Genestealer Warp (3)
  | 'warp_strength'
  | 'mass_hypnosis'
  | 'warp_flame_storm';

export interface WyrdPower {
  id: WyrdPowerId;
  name: string;
  discipline: WyrdDisciplineId;
  houses: HouseId[];
  universal?: boolean;
  targetMode: 'enemy' | 'self' | 'ally';
  rangeTiles: number;
  action?: 'simple' | 'basic' | 'double'; // see getWyrdPowerAction for the default
  summary: string;
}

export type HangerOnId =
  | 'ammo_jack'
  | 'rogue_doc'
  | 'slopper'
  | 'hive_scum'
  | 'bounty_hunter'
  | 'dome_runner'
  | 'propagandist'
  | 'agitator'
  | 'whisper_merchant'
  | 'scabber'
  | 'cadaver_merchant'
  | 'bullet_merchant'
  | 'hive_watcher'
  | 'chymist'
  | 'heretek'
  | 'pit_slave_merc';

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
  | 'Rad-Phage'
  | 'Web'
  | 'Flash'
  | 'Insane'
  | 'Seismic'
  | 'Drag'
  | 'Pulverise'
  | 'Impale'
  | 'Power'
  | 'Paired'
  | 'Entangle'
  | 'Graviton Pulse'
  | 'Silent'
  | 'Combi'
  | 'Single Shot'
  | 'Limited'
  | 'Scattershot';

export interface WeaponAltProfile {
  label: string;
  shortRange: number;
  longRange: number;
  accShort: number;
  accLong: number;
  strength: number;
  ap: number;
  damage: number;
  ammo: number;
  traits: WeaponTrait[];
  visualType?: Weapon['visualType'];
  rapidFireDice?: number;
}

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
  primaryLabel?: string;
  altProfile?: WeaponAltProfile;
  rapidFireDice?: number; // Firepower dice rolled by Rapid Fire (X); 1 when omitted
  meleeStrengthBonus?: number; // melee only: added to the user's Strength (0 when omitted)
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
  wil?: number; // Willpower (derived from role and House when omitted)
  int?: number; // Intelligence (derived from role and House when omitted)
  sv: number;  // Armor Save (7 = none, 6 = 6+, 5 = 5+, 4 = 4+, 3 = 3+)
}

/** Characteristics a fighter can buy with XP. */
export type AdvanceStat = 'm' | 'ws' | 'bs' | 's' | 't' | 'w' | 'i' | 'a' | 'ld' | 'cl' | 'wil' | 'int';

export interface LastingInjury {
  id: string;
  name: string;
  effect: string;
  d66Range?: string;
  d66Roll?: number;
  statPenalty?: Partial<FighterStats>;
  inRecovery?: boolean;
  criticalInjury?: boolean;
  memorableDeath?: boolean;
  recoveryCost?: number;
  xpBonus?: number;
  bitterEnmity?: boolean;
  captured?: boolean;
  multipleInjuries?: boolean;
  grantsSkill?: SkillId;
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
  geneSmith?: GeneSmithOriginId;
  geneSmithUpgrades?: GeneSmithUpgradeId[];
  rigUpgrades?: number;
  isMercenary?: boolean;
  dramatisId?: DramatisPersonaeId;
  venatorLegacy?: HouseId;
  abhumanLineage?: AbhumanLineageId;
  outcastArchetype?: OutcastArchetypeId;
  bruteVariantId?: BruteVariantId;
  fighterVariantId?: FighterVariantId;
  wyrdPowers?: WyrdPowerId[];
  chaosSpawn?: boolean;
  specialMarketAccess?: boolean;
  xp: number;
  advances: number;
  statAdvances?: Partial<Record<AdvanceStat, number>>; // times each characteristic was improved: every repeat costs 2 XP more
  kills: number;
  injuries: LastingInjury[];
  inRecovery: boolean;
  criticalInjury?: boolean;
  criticalMedicalCost?: number;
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
  squatAncestry?: SquatAncestryId;
  chaosPatron?: ChaosPatronId;
  venatorLegacy?: HouseId;
  createdAt: number;
  updatedAt: number;
}

export interface HouseDefinition {
  id: HouseId;
  name: string;
  shortName: string;
  epithet: string;
  category: 'Clan House' | 'Hive Faction' | 'Outlaw Faction';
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
    | 'cult'
    | 'chaos_helot'
    | 'venator'
    | 'outcasts';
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

export type SectorBiomeId =
  | 'slag_foundry'
  | 'sump_docks'
  | 'underhive_bazaar'
  | 'fungal_warren'
  | 'promethium_refinery'
  | 'archeotech_vault';

export type LayoutArchetypeId =
  | 'standard'
  | 'bridge_choke'
  | 'vertical_spire'
  | 'courtyard_plaza';

export type LandmarkType =
  | 'plasma_reactor'
  | 'cargo_crane'
  | 'watchtower'
  | 'fungal_monolith'
  | 'sump_sluice_bridge';

export interface ArenaLandmark {
  type: LandmarkType;
  centerX: number;
  centerZ: number;
  label: string;
}

export type MissionId =
  | 'stand_off'
  | 'tunnel_skirmish'
  | 'looters'
  | 'ambush'
  | 'sabotage'
  | 'sneak_attack'
  | 'rescue_mission'
  | 'border_dispute'
  | 'caravan_heist'
  | 'king_of_the_spire';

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
    | 'rubble'
    | 'none';
}

export interface ArenaBlueprint {
  id: string;
  name: string;
  subtitle: string;
  boardStyle: BoardStyle;
  boardSize: BoardSize;
  biomeId?: SectorBiomeId;
  layoutArchetype?: LayoutArchetypeId;
  landmark?: ArenaLandmark;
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
  accentColor?: number;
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
  selectedMeleeWeaponId?: string;
  meleeAttackMode?: 'single' | 'split';
  weaponModes?: Record<string, 'primary' | 'alt'>;
  spentSingleShotIds?: string[];
  depletedLimitedAttachments?: WeaponAttachmentId[];
  outOfAmmoIds: string[];
  condition: FighterCondition;
  onFire?: boolean;
  concussed?: boolean;
  webbed?: boolean;
  blind?: boolean;
  insane?: boolean;
  isSentry?: boolean;
  onOverwatch?: boolean;
  carryingLoot?: boolean;
  stimmed?: boolean;
  stimmUsed?: boolean;
  broken?: boolean;
  assistedRecovery?: boolean;
  assistedById?: string; // earns 1 XP if the assisted fighter recovers
  fled?: boolean; // left the board alive: counts as Out of Action for the scenario, but is never injured or captured
  shotsThisActivation?: number;
  fightsThisActivation?: number;
  movesThisActivation?: number;
  freeTurn?: boolean; // moved or stood up: may face any direction before the next shot
  hipShotReady?: boolean; // Hip Shooting: one shot left after moving twice
  jammedForBattleIds?: string[]; // Rapid Fire weapons that failed two Ammo checks at once
  stimmSlugActive?: boolean;
  frozenInTime?: 'now' | 'next'; // one action only, in this activation or the next one
  hypnotised?: 'now' | 'next'; // one Move only, in this activation or the next one
  concentrating?: boolean;
  powersThisActivation?: WyrdPowerId[]; // Wyrd Powers tried this activation
  orderedWhileReady?: boolean; // acting on an Overseer's order before their own activation
  maintainedPower?: WyrdPowerId | null;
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
  geneSmith?: GeneSmithOriginId;
  geneSmithUpgrades?: GeneSmithUpgradeId[];
  dramatisId?: DramatisPersonaeId;
  venatorLegacy?: HouseId;
  abhumanLineage?: AbhumanLineageId;
  outcastArchetype?: OutcastArchetypeId;
  bruteVariantId?: BruteVariantId;
  fighterVariantId?: FighterVariantId;
  wyrdPowers?: WyrdPowerId[];
  chaosSpawn?: boolean;
  isCaptive?: boolean;
  captiveFreed?: boolean;
  darkShieldActive?: boolean;
  ironArmActive?: boolean;
  quickenedActive?: boolean;
  arachnosisActive?: boolean;
  hammerhandActive?: boolean;
  fireShieldActive?: boolean;
  levitatingActive?: boolean;
  overchargeActive?: boolean;
  scramblerActive?: boolean;
  telemetryActive?: boolean;
  unbreakableMirrorActive?: boolean;
  warpStrengthActive?: boolean;
  timeWarpActive?: boolean;
  chronoSlowed?: boolean;
  bioBoosterUsed?: boolean;
  ablativeUsed?: boolean;
  bombRatUsed?: boolean;
  overseerUsedThisRound?: boolean;
  spireKillApUsed?: boolean;
  slaughterbornStacks?: number;
  houseCardBuff?: string;
  skills: SkillId[];
  actionsRemaining: number;
  activated: boolean;
  aimed: boolean;
  killsThisBattle: number;
  xpEarnedThisBattle: number;
  xp: number;
  advances?: number;
  careerKills?: number;
  lastingInjuries?: string[];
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
  | 'take_cover'
  | 'turn'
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

export interface DiceDieResult {
  kind: 'd6' | 'firepower' | 'injury' | 'ammo';
  value: number;
  target?: number;
  outcome: 'success' | 'fail' | 'crit' | 'jam' | 'neutral';
  rerolledFrom?: number;
  symbol?: 'ammo' | 'flesh' | 'serious' | 'ooa' | 'auto' | 'rf1' | 'rf2' | 'rf3';
  note?: string;
}

export interface DiceRollStage {
  id: string;
  label: string;
  targetLabel?: string;
  dice: DiceDieResult[];
}

export interface DiceRollBreakdown {
  id: string;
  title: string;
  subtitle?: string;
  team: 'player' | 'enemy';
  attackerName: string;
  targetName?: string;
  weaponName?: string;
  outcomeLabel: string;
  outcomeTone: 'success' | 'fail' | 'crit' | 'jam' | 'neutral';
  stages: DiceRollStage[];
}

export interface FighterRivalry {
  id: string;
  cycleCreated: number;
  cycleSettled?: number;
  aggressorFighterId: string;
  aggressorName: string;
  aggressorGangId: string;
  aggressorHouseId: HouseId;
  victimFighterId: string;
  victimName: string;
  victimGangId: string;
  victimHouseId: HouseId;
  reason: 'ooa' | 'lasting_injury' | 'bitter_enmity' | 'captured' | 'killed';
  summary: string;
  status: 'active' | 'settled';
  settledByName?: string;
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
  isPinned?: boolean;
  isFleshWound?: boolean;
  isSeriouslyInjured?: boolean;
  isOverwatch?: boolean;
  isFirstBlood?: boolean;
  isWyrd?: boolean;
  isHighGround?: boolean;
  isExecution?: boolean;
  isWeb?: boolean;
  isFlash?: boolean;
  isInsane?: boolean;
  isDrag?: boolean;
  isScatter?: boolean;
  scatterFrom?: { x: number; y: number; z: number };
  isNerveFail?: boolean;
  isAlarm?: boolean;
  isGraviton?: boolean;
  isPerils?: boolean;
  isPsychicDeny?: boolean;
  isStrayShot?: boolean;
  isWallSlam?: boolean;
  isDoorBreach?: boolean;
  isTrapBlast?: boolean;
  denyFrom?: { x: number; y: number; z: number };
  weaponName?: string;
  killerName?: string;
  victimName?: string;
  secondaryPoints?: { x: number; y: number; z: number }[];
  diceRoll?: DiceRollBreakdown;
}

export interface GravitonZone {
  id: string;
  x: number;
  z: number;
  elevation: number;
  roundsLeft: number;
}

export type BoobyTrapType = 'frag' | 'gas' | 'melta';

export interface BoobyTrap {
  id: string;
  x: number;
  z: number;
  elevation: number;
  ownerTeam: 'player' | 'enemy';
  type: BoobyTrapType;
  revealed: boolean;
  triggered: boolean;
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
  doorLocked?: Record<string, boolean>; // "x,z" => true if Mag-Locked (requires Hack or Breach)
  doorHp?: Record<string, number>; // "x,z" => remaining wounds (default 4, T5, 4+ Sv)
  doorBreached?: Record<string, boolean>; // "x,z" => permanently blown open
  boobyTraps?: BoobyTrap[];
  trapsRemainingToPlace?: { player: number; enemy: number };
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
  // Grand Campaign Expansion: House Tactics, Guilds, Sub-Plots, Badzones & New Scenarios
  playerHouseCards?: TacticsCardId[];
  enemyHouseCards?: TacticsCardId[];
  playerSubPlot?: ActiveSubPlotState | null;
  enemySubPlot?: ActiveSubPlotState | null;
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
  badzoneCondition?: BadzoneConditionId;
  badzoneEventsEnabled?: boolean;
  activeBadzoneEvent?: ActiveBadzoneEvent | null;
  toxicGasClouds?: ToxicGasCloud[];
  swarmHazards?: SwarmHazard[];
  gravitonZones?: GravitonZone[];
  acidRainActive?: boolean;
  quakeTriggerSeq?: number;
  // New scenario state (Rescue Mission, Caravan Heist, King of the Spire, Border Dispute)
  rescueCagePos?: { x: number; z: number; elevation: number } | null;
  captiveFreed?: boolean;
  captiveExtracted?: boolean;
  spirePoints?: { player: number; enemy: number };
  bountyKills?: { player: number; enemy: number };
  // Stealth Sentry Patrols & Alarm State (Sneak Attack, Rescue Mission, Sabotage)
  stealthMode?: boolean;
  alarmRaised?: boolean;
  alarmRound?: number;
  alarmReason?: string;
  status: 'active' | 'victory' | 'defeat';
  endReason?: string;
  logs: CombatLogEntry[];
  killFeed?: BattleKillEvent[];
  lastVfx: SkirmishVfxEvent | null;
  lastDiceRoll?: DiceRollBreakdown | null;
  activeRivalries?: FighterRivalry[];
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
  badzoneCondition?: BadzoneConditionId;
  biomeId?: SectorBiomeId;
  layoutArchetype?: LayoutArchetypeId;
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
  enemyCaptives?: CapturedFighterRecord[];
  rareTradeRoll?: number;
  hangersOn?: HangerOnId[];
  alignment?: GangAlignment;
  meatStash?: number;
  bloodFeastReady?: boolean;
  squatAncestry?: SquatAncestryId;
  guildAlliance?: GuildAllianceState | null;
  hiredDramatis?: DramatisPersonaeId | null;
  chaosPatron?: ChaosPatronId | null;
  darkRitualActive?: boolean;
  venatorLegacy?: HouseId | null;
  outcastArchetype?: OutcastArchetypeId | null;
  houseFavoursUsedCycle?: number;
  dataCrystals?: number;
  postBattleActionsUsed?: Record<string, string>;
  savvyTraderUsed?: boolean; // Savvy Trader takes 20 credits off one item between battles
}

export interface CampaignState {
  id: string;
  mode?: PlayMode; // defaults to 'solo' for legacy saves
  campaignMode?: CampaignMode; // defaults to 'dominion' for legacy saves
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
  enemyCaptives?: CapturedFighterRecord[];
  rareTradeRoll?: number;
  hangersOn?: HangerOnId[];
  alignment?: GangAlignment;
  meatStash?: number;
  bloodFeastReady?: boolean;
  squatAncestry?: SquatAncestryId;
  guildAlliance?: GuildAllianceState | null;
  hiredDramatis?: DramatisPersonaeId | null;
  chaosPatron?: ChaosPatronId | null;
  darkRitualActive?: boolean;
  venatorLegacy?: HouseId | null;
  outcastArchetype?: OutcastArchetypeId | null;
  houseFavoursUsedCycle?: number;
  dataCrystals?: number;
  postBattleActionsUsed?: Record<string, string>;
  savvyTraderUsed?: boolean; // Savvy Trader takes 20 credits off one item between battles
  underhellsThreat?: number;
  territories: Territory[];
  rivals: RivalGang[];
  rivalries?: FighterRivalry[];
  history: { cycle: number; summary: string; outcome: 'win' | 'loss' | 'event'; territoryId?: string }[];
}

export interface PostBattleGangSummary {
  gangName: string;
  houseId: HouseId;
  won: boolean;
  creditsEarned: number;
  reputationDelta: number;
  capturedFighterName?: string;
  enemyCapturedName?: string;
  rescuedFighterName?: string;
  promotedLeaderName?: string;
  subPlotSummary?: string;
  guildTestSummary?: string;
  factionNote?: string;
  fighterReports: {
    fighterId: string;
    name: string;
    xpGained: number;
    kills: number;
    injuryRolled?: LastingInjury;
    recoveredFromPrior?: boolean;
    died?: boolean;
    criticalInjury?: boolean;
    medicalCost?: number;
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
  enemyCapturedName?: string;
  promotedLeaderName?: string;
  subPlotSummary?: string;
  guildTestSummary?: string;
  factionNote?: string;
  fighterReports: {
    fighterId: string;
    name: string;
    xpGained: number;
    kills: number;
    injuryRolled?: LastingInjury;
    recoveredFromPrior?: boolean;
    died?: boolean;
    criticalInjury?: boolean;
    medicalCost?: number;
  }[];
  attackerSummary?: PostBattleGangSummary;
  defenderSummary?: PostBattleGangSummary;
  awards?: BattleAward[];
  killFeed?: BattleKillEvent[];
  rivalEvent?: string;
  newRivalries?: FighterRivalry[];
  settledRivalries?: FighterRivalry[];
}
