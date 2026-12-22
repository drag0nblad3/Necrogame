import { FighterRole, HouseId, SkillId, SkillTreeId, TacticsCard, TacticsCardId } from '../types/game';

export interface SkillDefinition {
  id: SkillId;
  name: string;
  tree: SkillTreeId;
  shortTag: string;
  summary: string;
  houseExclusive?: HouseId[];
}

export const SKILL_TREE_ORDER: SkillTreeId[] = [
  'Agility',
  'Brawn',
  'Combat',
  'Cunning',
  'Ferocity',
  'Leadership',
  'Savant',
  'Shooting',
  'House',
];

export const SKILL_CATALOG: Record<SkillId, SkillDefinition> = {
  // ======================== AGILITY (6) ========================
  spring_up: {
    id: 'spring_up',
    name: 'Spring Up',
    tree: 'Agility',
    shortTag: 'SprUp',
    summary: 'Automatically tests Initiative at start of activation to stand up from Pinned for 0 AP.',
  },
  dodge: {
    id: 'dodge',
    name: 'Dodge',
    tree: 'Agility',
    shortTag: 'Dodge',
    summary: 'Grants an unmodifiable 6+ Dodge Save against all ranged and melee attacks, ignoring AP.',
  },
  catfall: {
    id: 'catfall',
    name: 'Catfall',
    tree: 'Agility',
    shortTag: 'Catfl',
    summary: 'Halves fall damage, ignores Pinning from falls, and descends elevated gantries safely.',
  },
  clamber: {
    id: 'clamber',
    name: 'Clamber',
    tree: 'Agility',
    shortTag: 'Clmb',
    summary: 'Scales ladders, stairs, and elevations directly without vertical movement penalties.',
  },
  mighty_leap: {
    id: 'mighty_leap',
    name: 'Mighty Leap',
    tree: 'Agility',
    shortTag: 'Leap',
    summary: 'Adds +1 tile to Charge reach and lets the fighter vault gaps and elevation changes.',
  },
  sprint: {
    id: 'sprint',
    name: 'Sprint',
    tree: 'Agility',
    shortTag: 'Sprnt',
    summary: 'Permanently boosts Movement reach by +1 tile on every Move action.',
  },

  // ======================== BRAWN (6) ========================
  bulging_biceps: {
    id: 'bulging_biceps',
    name: 'Bulging Biceps',
    tree: 'Brawn',
    shortTag: 'Bicep',
    summary: 'Wields Unwieldy Heavy & Melee weapons in 1 AP (like Suspensors) without penalty.',
  },
  bull_charge: {
    id: 'bull_charge',
    name: 'Bull Charge',
    tree: 'Brawn',
    shortTag: 'Bull',
    summary: 'Melee Charge attacks gain +1 Strength and inflict Knockback displacement.',
  },
  crushing_blow: {
    id: 'crushing_blow',
    name: 'Crushing Blow',
    tree: 'Brawn',
    shortTag: 'Crush',
    summary: 'Melee attacks gain +1 Strength and +1 Damage on the primary devastating strike.',
  },
  headbutt: {
    id: 'headbutt',
    name: 'Headbutt',
    tree: 'Brawn',
    shortTag: 'Hbutt',
    summary: 'Adds +1 bonus close-combat Attack that inflicts Concussion (-1 AP) on a hit.',
  },
  hurl: {
    id: 'hurl',
    name: 'Hurl',
    tree: 'Brawn',
    shortTag: 'Hurl',
    summary: 'All melee hits slam foes back with Knockback (hurling enemies off gantries!).',
  },
  iron_jaw: {
    id: 'iron_jaw',
    name: 'Iron Jaw',
    tree: 'Brawn',
    shortTag: 'IrnJw',
    summary: '+1 Toughness in close combat and complete immunity to Concussion AP drain.',
  },

  // ======================== COMBAT (6) ========================
  combat_master: {
    id: 'combat_master',
    name: 'Combat Master',
    tree: 'Combat',
    shortTag: 'Cmbt',
    summary: '+1 Melee Attack and immune to enemy Reaction counter-attacks in close combat.',
  },
  counter_attack: {
    id: 'counter_attack',
    name: 'Counter-Attack',
    tree: 'Combat',
    shortTag: 'Cntr',
    summary: 'Delivers +1 bonus Reaction attack at +1 WS whenever defending in close combat.',
  },
  disarm: {
    id: 'disarm',
    name: 'Disarm',
    tree: 'Combat',
    shortTag: 'Dsrm',
    summary: 'Natural 5+ melee hits knock the enemy’s weapon away (Disarmed for the round).',
  },
  parry: {
    id: 'parry',
    name: 'Parry',
    tree: 'Combat',
    shortTag: 'Parry',
    summary: 'Grants built-in Melee Parry to force an enemy to re-roll a successful melee hit.',
  },
  rain_of_blows: {
    id: 'rain_of_blows',
    name: 'Rain of Blows',
    tree: 'Combat',
    shortTag: 'Rain',
    summary: 'Unleashes +1 extra Melee Attack on every Fight or Charge close-combat exchange.',
  },
  step_aside: {
    id: 'step_aside',
    name: 'Step Aside',
    tree: 'Combat',
    shortTag: 'Step',
    summary: 'Tests Initiative in close combat to completely negate 1 incoming melee hit.',
  },

  // ======================== CUNNING (6) ========================
  backstab: {
    id: 'backstab',
    name: 'Backstab',
    tree: 'Cunning',
    shortTag: 'Bkstb',
    summary: '+1 Strength & -1 AP in melee when striking flanked targets or outnumbering foes.',
  },
  escape_artist: {
    id: 'escape_artist',
    name: 'Escape Artist',
    tree: 'Cunning',
    shortTag: 'Escp',
    summary: 'Automatically disengages without reaction strikes and +1 Move when retreating.',
  },
  evade: {
    id: 'evade',
    name: 'Evade',
    tree: 'Cunning',
    shortTag: 'Evade',
    summary: 'Enemies suffer -1 to Hit shooting this fighter (and -2 at Long Range when standing).',
  },
  infiltrate: {
    id: 'infiltrate',
    name: 'Infiltrate',
    tree: 'Cunning',
    shortTag: 'Infil',
    summary: 'Deploys 2 tiles further forward into No-Man’s-Land during Pre-Battle Deployment.',
  },
  lie_low: {
    id: 'lie_low',
    name: 'Lie Low',
    tree: 'Cunning',
    shortTag: 'LieLw',
    summary: 'While Pinned in cover, enemies beyond 5 tiles suffer -2 to Hit targeting this fighter.',
  },
  overwatch: {
    id: 'overwatch',
    name: 'Overwatch',
    tree: 'Cunning',
    shortTag: 'OW',
    summary: 'Spend 1 AP to watch a firing lane; auto-shoots the first enemy moving into LOS.',
  },

  // ======================== FEROCITY (6) ========================
  berserker: {
    id: 'berserker',
    name: 'Berserker',
    tree: 'Ferocity',
    shortTag: 'Brsrk',
    summary: 'Gains +1 furious Melee Attack whenever making a Charge action.',
  },
  fearsome: {
    id: 'fearsome',
    name: 'Fearsome',
    tree: 'Ferocity',
    shortTag: 'Fear',
    summary: 'Enemies charging this fighter suffer -1 Hit & -1 Attack unless they pass Willpower.',
  },
  impetuous: {
    id: 'impetuous',
    name: 'Impetuous',
    tree: 'Ferocity',
    shortTag: 'Impet',
    summary: '+1 tile Charge distance and +1 Hit on melee Charge strikes.',
  },
  nerves_of_steel: {
    id: 'nerves_of_steel',
    name: 'Nerves of Steel',
    tree: 'Ferocity',
    shortTag: 'NoS',
    summary: 'Pass a Cool check when hit by ranged fire to stay standing and ignore Pinning.',
  },
  true_grit: {
    id: 'true_grit',
    name: 'True Grit',
    tree: 'Ferocity',
    shortTag: 'Grit',
    summary: 'Reduces incoming multi-damage attacks by 1 (min 1) and +1 to Injury survival.',
  },
  unstoppable: {
    id: 'unstoppable',
    name: 'Unstoppable',
    tree: 'Ferocity',
    shortTag: 'Unstp',
    summary: 'Heals 1 Flesh Wound on 4+ at start of activation and +1 to Seriously Injured recovery.',
  },

  // ======================== LEADERSHIP (6) ========================
  commanding_presence: {
    id: 'commanding_presence',
    name: 'Commanding Presence',
    tree: 'Leadership',
    shortTag: 'CmdPr',
    summary: 'Increases Group Activation chain by +1 extra Ready ally within command radius.',
  },
  inspirational: {
    id: 'inspirational',
    name: 'Inspirational',
    tree: 'Leadership',
    shortTag: 'Inspr',
    summary: 'Friendly fighters within 3 tiles gain +2 Cool on Bottle, Pinning, and Rally checks.',
  },
  iron_will_skill: {
    id: 'iron_will_skill',
    name: 'Iron Will',
    tree: 'Leadership',
    shortTag: 'IrnWl',
    summary: 'Grants +2 gang-wide Cool bonus to all Bottle Tests while this fighter stands.',
  },
  mentor: {
    id: 'mentor',
    name: 'Mentor',
    tree: 'Leadership',
    shortTag: 'Mentr',
    summary: 'Allies within 4 tiles earn +1 bonus XP whenever scoring a wound or OOA kill.',
  },
  overseer: {
    id: 'overseer',
    name: 'Overseer',
    tree: 'Leadership',
    shortTag: 'Ovrsr',
    summary: 'Tactical order: Standing allies starting activation within 3 tiles gain +1 Hit & free Rally.',
  },
  regroup: {
    id: 'regroup',
    name: 'Regroup',
    tree: 'Leadership',
    shortTag: 'Rgrp',
    summary: 'Automatically clears Broken morale from all friendly fighters within 4 tiles on activation.',
  },

  // ======================== SAVANT (6) ========================
  ballistics_expert: {
    id: 'ballistics_expert',
    name: 'Ballistics Expert',
    tree: 'Savant',
    shortTag: 'Balst',
    summary: 'Re-rolls natural 1s to Hit when Aiming and gains +1 Hit at Long Range.',
  },
  connected: {
    id: 'connected',
    name: 'Connected',
    tree: 'Savant',
    shortTag: 'Cnctd',
    summary: 'Campaign Perk: +2 bonus to Rare Trade Rolls in the Trading Post & Black Market.',
  },
  fixer: {
    id: 'fixer',
    name: 'Fixer',
    tree: 'Savant',
    shortTag: 'Fixer',
    summary: 'Campaign Perk: Generates +25 Cr extra gang income after every battle survived.',
  },
  medicae: {
    id: 'medicae',
    name: 'Medicae',
    tree: 'Savant',
    shortTag: 'Medic',
    summary: 'Allies within 2 tiles get +1 Injury survival & 1 free post-battle Recovery treatment.',
  },
  munitioneer: {
    id: 'munitioneer',
    name: 'Munitioneer',
    tree: 'Savant',
    shortTag: 'Munit',
    summary: 'Self and allies within 3 tiles gain +1 bonus to all Ammo & Reload checks.',
  },
  savvy_trader: {
    id: 'savvy_trader',
    name: 'Savvy Trader',
    tree: 'Savant',
    shortTag: 'Tradr',
    summary: 'Campaign Perk: Grants a 15% discount on Trading Post & House List purchases.',
  },

  // ======================== SHOOTING (6) ========================
  fast_shot: {
    id: 'fast_shot',
    name: 'Fast Shot',
    tree: 'Shooting',
    shortTag: 'Fast',
    summary: 'Adds +1 bonus hit roll chance (Rapid Volley) on Shoot actions and +1 Hit when Aiming.',
  },
  gunfighter: {
    id: 'gunfighter',
    name: 'Gunfighter',
    tree: 'Shooting',
    shortTag: 'Gunfg',
    summary: 'Pistols & Sidearms gain +1 to Hit and an extra twin-gun bonus hit roll on 4+.',
  },
  hip_shooting: {
    id: 'hip_shooting',
    name: 'Hip Shooting',
    tree: 'Shooting',
    shortTag: 'Hip',
    summary: '+1 tile Move agility and +1 Hit at Short Range on run-and-gun shots.',
  },
  marksman: {
    id: 'marksman',
    name: 'Marksman',
    tree: 'Shooting',
    shortTag: 'Mrksm',
    summary: 'Natural 6s to Hit deal +1 critical Damage and ignore Partial Cover.',
  },
  precision_shot: {
    id: 'precision_shot',
    name: 'Precision Shot',
    tree: 'Shooting',
    shortTag: 'Prcsn',
    summary: 'Natural 6s to Hit bypass enemy Armor Saves completely (critical weak-point hit).',
  },
  trick_shot: {
    id: 'trick_shot',
    name: 'Trick Shot',
    tree: 'Shooting',
    shortTag: 'Trick',
    summary: 'Completely ignores Half Cover and reduces Full Cover penalties by 1.',
  },

  // ======================== HOUSE / FACTION SPECIALTY (12) ========================
  finesse_combat_virtuoso: {
    id: 'finesse_combat_virtuoso',
    name: 'Combat Virtuoso',
    tree: 'House',
    shortTag: 'Virtu',
    houseExclusive: ['escher'],
    summary: 'Escher Finesse: +1 Hit & +1 Parry with Blades/Versatile weapons; lethal Toxin grace.',
  },
  muscle_ironman: {
    id: 'muscle_ironman',
    name: 'Ironman',
    tree: 'House',
    shortTag: 'Irnmn',
    houseExclusive: ['goliath'],
    summary: 'Goliath Muscle: Ignores Flesh Wound Toughness penalties and +1 Save vs Blast.',
  },
  tech_weaponsmith: {
    id: 'tech_weaponsmith',
    name: 'Weaponsmith',
    tree: 'House',
    shortTag: 'Wsmth',
    houseExclusive: ['vansaar'],
    summary: 'Van Saar Tech: Weapons ignore Scarce reload blocks and Unstable overheat explosions.',
  },
  bravado_big_brother: {
    id: 'bravado_big_brother',
    name: 'Big Brother',
    tree: 'House',
    shortTag: 'BigBr',
    houseExclusive: ['orlock'],
    summary: 'Orlock Bravado: Allies within 3 tiles get +1 Cool and +1 Hit against Toughness 4+ foes.',
  },
  piety_devotional_frenzy: {
    id: 'piety_devotional_frenzy',
    name: 'Devotional Frenzy',
    tree: 'House',
    shortTag: 'Piety',
    houseExclusive: ['cawdor'],
    summary: 'Cawdor Piety: +1 Melee Strength & Blaze ignition whenever your gang holds Faith Dice.',
  },
  obfuscation_faceless: {
    id: 'obfuscation_faceless',
    name: 'Faceless',
    tree: 'House',
    shortTag: 'Fclss',
    houseExclusive: ['delaque'],
    summary: 'Delaque Obfuscation: Enemies beyond 5 tiles suffer -2 to Hit targeting this operative.',
  },
  drill_got_your_six: {
    id: 'drill_got_your_six',
    name: 'Got Your Six',
    tree: 'House',
    shortTag: 'YrSix',
    houseExclusive: ['enforcers'],
    summary: 'Palanite Drill: Overwatch shots gain +1 Hit and automatically fire at Charging enemies.',
  },
  savagery_slaughterborn: {
    id: 'savagery_slaughterborn',
    name: 'Slaughterborn',
    tree: 'House',
    shortTag: 'Slght',
    houseExclusive: ['corpsegrinder'],
    summary: 'Corpse Savagery: Each OOA kill permanently grants +1 Move & +1 Strength for the battle.',
  },
  wastes_born_in_the_saddle: {
    id: 'wastes_born_in_the_saddle',
    name: 'Wasteland Stalker',
    tree: 'House',
    shortTag: 'Wstld',
    houseExclusive: ['nomads'],
    summary: 'Nomad Wastes: Ignores Acid Rain, Toxic Gas, & Ash Storms; +1 Armor Save in Cover.',
  },
  wisdom_dependable_like_kin: {
    id: 'wisdom_dependable_like_kin',
    name: 'Dependable Like Kin',
    tree: 'House',
    shortTag: 'Kin',
    houseExclusive: ['squats'],
    summary: 'Squat Wisdom: Rapid Fire weapons gain +2 Ammo reliability and never jam on first check.',
  },
  spire_hunting_instinct: {
    id: 'spire_hunting_instinct',
    name: 'Apex Hunting Instinct',
    tree: 'House',
    shortTag: 'Apex',
    houseExclusive: ['spyrers'],
    summary: 'Spyrer Spire: First OOA takedown each round immediately refunds +1 Action Point.',
  },
  underhive_scavenger_king: {
    id: 'underhive_scavenger_king',
    name: 'Underhive Scavenger',
    tree: 'House',
    shortTag: 'Scav',
    houseExclusive: ['outcasts', 'venators', 'genestealer', 'chaos_helot'],
    summary: 'Outlaw Grit: +15 Cr bounty per OOA kill and +1 Hit when near Loot or Objectives.',
  },
};

export const SKILL_LIST: SkillDefinition[] = Object.values(SKILL_CATALOG);

/**
 * Primary skill sets by House. Everything else is Secondary and costs more XP.
 * Leaders also treat Leadership as Primary. The House's own skills always count as Primary.
 */
const HOUSE_PRIMARY_SKILL_TREES: Record<HouseId, SkillTreeId[]> = {
  escher: ['Agility', 'Combat'],
  goliath: ['Brawn', 'Ferocity'],
  vansaar: ['Savant', 'Shooting'],
  orlock: ['Ferocity', 'Savant'],
  cawdor: ['Combat', 'Ferocity'],
  delaque: ['Agility', 'Cunning'],
  enforcers: ['Brawn', 'Shooting'],
  corpsegrinder: ['Combat', 'Ferocity'],
  nomads: ['Agility', 'Cunning'],
  squats: ['Brawn', 'Savant'],
  spyrers: ['Agility', 'Combat'],
  genestealer: ['Combat', 'Cunning'],
  chaos_helot: ['Combat', 'Ferocity'],
  venators: ['Cunning', 'Shooting'],
  outcasts: ['Cunning', 'Savant'],
};

export function isPrimarySkillTree(houseId: HouseId, role: FighterRole, tree: SkillTreeId): boolean {
  if (tree === 'House') return true;
  if (tree === 'Leadership') return role === 'Leader';
  return HOUSE_PRIMARY_SKILL_TREES[houseId].includes(tree);
}

/** XP price of a skill: Primary 9 chosen or 6 random, Secondary 12 chosen or 9 random. */
export function getSkillXpCost(
  houseId: HouseId,
  role: FighterRole,
  tree: SkillTreeId,
  mode: 'chosen' | 'random'
): number {
  const chosen = isPrimarySkillTree(houseId, role, tree) ? 9 : 12;
  return mode === 'chosen' ? chosen : chosen - 3;
}

export function getAvailableSkillsForHouse(houseId: HouseId): SkillDefinition[] {
  return SKILL_LIST.filter(
    (sk) => !sk.houseExclusive || sk.houseExclusive.includes(houseId)
  );
}

export const UNDERDOG_TACTICS_CARDS: Record<TacticsCardId, TacticsCard> = {
  // --- 6 SHARED UNDERDOG / UNIVERSAL CARDS ---
  click: {
    id: 'click',
    name: 'Click!',
    summary: 'Select an enemy fighter — their active weapon immediately jams (Out of Ammo).',
    targetMode: 'enemy',
  },
  lucky_find: {
    id: 'lucky_find',
    name: 'Lucky Find',
    summary: 'Instantly clears all jammed/Out-of-Ammo weapons (even Scarce!) on selected fighter for 0 AP.',
    targetMode: 'self',
  },
  combat_stimms: {
    id: 'combat_stimms',
    name: 'Frenzon Stimms',
    summary: 'Selected fighter gains +1 Move, +1 Strength, +1 Attack and ignores Pinning this round.',
    targetMode: 'self',
  },
  chain_activation: {
    id: 'chain_activation',
    name: 'Seize Momentum',
    summary: 'Immediately chains 1 extra Ready ally activation after this fighter finishes.',
    targetMode: 'self',
  },
  smoke_screen: {
    id: 'smoke_screen',
    name: 'Emergency Smoke',
    summary: 'Drops a 3D LOS-blocking Smoke Cloud directly on the selected fighter (0 AP).',
    targetMode: 'self',
  },
  iron_will: {
    id: 'iron_will',
    name: 'Never Say Die',
    summary: 'Heals +1 Wound on selected fighter and auto-passes your next Bottle Test.',
    targetMode: 'self',
  },

  // --- 15 SIGNATURE HOUSE TACTICS CARDS ---
  escher_chems_of_war: {
    id: 'escher_chems_of_war',
    name: 'Chems of War',
    houseId: 'escher',
    summary: 'Escher House Card: Selected fighter surges with +1 Move, +1 Attack, and lethal Toxin edge this round.',
    targetMode: 'self',
  },
  goliath_adrenaline_surge: {
    id: 'goliath_adrenaline_surge',
    name: 'Adrenaline Surge',
    houseId: 'goliath',
    summary: 'Goliath House Card: Selected fighter immediately gains +1 bonus Action Point and ignores Pinning.',
    targetMode: 'self',
  },
  vansaar_overcharged_capacitors: {
    id: 'vansaar_overcharged_capacitors',
    name: 'Overcharged Capacitors',
    houseId: 'vansaar',
    summary: 'Van Saar House Card: Selected fighter auto-Aims (+2 Hit) and clears jammed weapons for 0 AP.',
    targetMode: 'self',
  },
  orlock_grit_and_iron: {
    id: 'orlock_grit_and_iron',
    name: 'Grit & Iron',
    houseId: 'orlock',
    summary: 'Orlock House Card: Rallies all Broken/Pinned allies within 4 tiles and auto-passes your next Bottle Test.',
    targetMode: 'self',
  },
  cawdor_path_of_the_doomed: {
    id: 'cawdor_path_of_the_doomed',
    name: 'Path of the Doomed',
    houseId: 'cawdor',
    summary: 'Cawdor House Card: Grants +3 Faith Dice immediately and blesses selected zealot with +1 Strength.',
    targetMode: 'self',
  },
  delaque_lights_out: {
    id: 'delaque_lights_out',
    name: 'Lights Out',
    houseId: 'delaque',
    summary: 'Delaque House Card: Plunges the arena into Pitch Black darkness and drops a 3D Smoke Cloud on selected fighter.',
    targetMode: 'self',
  },
  enforcers_breach_and_clear: {
    id: 'enforcers_breach_and_clear',
    name: 'Breach & Clear',
    houseId: 'enforcers',
    summary: 'Enforcer House Card: Selected officer gains +1 AP and immediately enters Overwatch after attacking.',
    targetMode: 'self',
  },
  corpsegrinder_bloodlust_frenzy: {
    id: 'corpsegrinder_bloodlust_frenzy',
    name: 'Bloodlust Frenzy',
    houseId: 'corpsegrinder',
    summary: 'Corpse Grinder House Card: Selected butcher gains +1 Move, +1 Strength, +1 Attack, and heals +1 Flesh Wound.',
    targetMode: 'self',
  },
  nomads_dust_veil: {
    id: 'nomads_dust_veil',
    name: 'Dust Veil',
    houseId: 'nomads',
    summary: 'Nomad House Card: Calls an Ash Storm (2 rounds) and wraps selected fighter in a 3D Smoke Cloud.',
    targetMode: 'self',
  },
  squats_grudge_settled: {
    id: 'squats_grudge_settled',
    name: 'Grudge Settled',
    houseId: 'squats',
    summary: 'Squat House Card: Marks an enemy fighter — they immediately lose Overwatch and suffer a Concussion stagger.',
    targetMode: 'enemy',
  },
  spyrers_apex_ambush: {
    id: 'spyrers_apex_ambush',
    name: 'Apex Ambush',
    houseId: 'spyrers',
    summary: 'Spyrer House Card: Selected Hunter immediately gains +1 AP and regenerates +1 Wound.',
    targetMode: 'self',
  },
  genestealer_lurking_horror: {
    id: 'genestealer_lurking_horror',
    name: 'Lurking Horror',
    houseId: 'genestealer',
    summary: 'Genestealer House Card: Chains an extra Ready ally activation and conceals selected fighter in Psychic Shroud.',
    targetMode: 'self',
  },
  chaos_dark_benediction: {
    id: 'chaos_dark_benediction',
    name: 'Dark Benediction',
    houseId: 'chaos_helot',
    summary: 'Chaos Helot House Card: Invokes Chaos Patron — heals +1 Wound, activates Dark Shield (+2 Save), and +1 Attack.',
    targetMode: 'self',
  },
  venators_dead_or_alive: {
    id: 'venators_dead_or_alive',
    name: 'Dead or Alive',
    houseId: 'venators',
    summary: 'Venator House Card: Marks an enemy fighter with a Guild Warrant — jams their cover advantage (Pinned) and +30 Cr bounty.',
    targetMode: 'enemy',
  },
  outcasts_scum_swarm: {
    id: 'outcasts_scum_swarm',
    name: 'Swarm of the Underhive',
    houseId: 'outcasts',
    summary: 'Outcasts House Card: Rallies all Pinned/Broken Scum within 4 tiles, chains +1 Ready ally activation, and grants +1 Hit.',
    targetMode: 'self',
  },
};

export const UNIVERSAL_UNDERDOG_CARD_IDS: TacticsCardId[] = [
  'click',
  'lucky_find',
  'combat_stimms',
  'chain_activation',
  'smoke_screen',
  'iron_will',
];

export const UNDERDOG_CARD_LIST: TacticsCard[] = UNIVERSAL_UNDERDOG_CARD_IDS.map(
  (id) => UNDERDOG_TACTICS_CARDS[id]
);

export const ALL_TACTICS_CARDS_LIST: TacticsCard[] = Object.values(UNDERDOG_TACTICS_CARDS);

/** Active in-battle passive House rules for all 15 Necromunda factions */
export const HOUSE_ACTIVE_RULES: Record<
  HouseId,
  { name: string; battleEffect: string }
> = {
  escher: {
    name: 'Chem-Synth',
    battleEffect: 'Toxin weapons gain +1 to Wound; +1 Initiative bonus on Spring Up checks.',
  },
  goliath: {
    name: 'Gene-Smithed',
    battleEffect: 'Immune to Concussion AP loss and +1 Injury roll resilience against Out of Action.',
  },
  vansaar: {
    name: 'Archeotek Precision',
    battleEffect: 'Aim grants +2 Hit instead of +1, and +1 bonus on all Ammo reload checks.',
  },
  orlock: {
    name: 'Iron Discipline',
    battleEffect: '+2 resilience on Bottle Tests and Cool checks to resist Pinning.',
  },
  cawdor: {
    name: 'Articles of Faith',
    battleEffect: 'Blaze ignites on 3+ instead of 4+, and +1 Hit when within 2 tiles of an ally.',
  },
  delaque: {
    name: 'Shadow Stalkers',
    battleEffect: 'Enemies suffer an extra -1 Hit penalty when shooting Delaque fighters in Cover.',
  },
  enforcers: {
    name: 'Precinct Discipline',
    battleEffect: 'Concussion & Blast weapons gain +1 Hit; free Overwatch stance available to all officers.',
  },
  corpsegrinder: {
    name: 'Mask of the Butcher',
    battleEffect: '+1 Charge Attack, and enemies shooting within 4 tiles suffer -1 Hit dread penalty.',
  },
  nomads: {
    name: 'Ash Waste Survivalists',
    battleEffect: 'See cleanly through Smoke Clouds and gain +1 Armor Save while in Cover.',
  },
  squats: {
    name: 'Ancestral Grit',
    battleEffect: 'Immune to Knockback displacement and Rapid Fire extra hits trigger on 3+ instead of 4+.',
  },
  spyrers: {
    name: 'Hunting Rig Evolution',
    battleEffect: 'Regenerate +1 Wound on every Out-of-Action takedown and resist Pinning on 4+.',
  },
  genestealer: {
    name: 'Broodmind',
    battleEffect: '+1 Priority roll bonus and extended 4-tile Group Activation telepathic range.',
  },
  chaos_helot: {
    name: 'Dark Ritual & Chaos Favour',
    battleEffect: 'Active Dark Ritual grants Patron Boon; Cult Witches unleash Scouring, Dark Shield & Hallucinations.',
  },
  venators: {
    name: 'House Legacy & Bounty Claim',
    battleEffect: 'Inherits chosen Clan House trait and earns +35 Cr bounty per enemy Leader or Champion taken Out of Action.',
  },
  outcasts: {
    name: 'Elevated Leader & Scum Mob',
    battleEffect: 'Elevated Leader Archetype (Survivor, Gunslinger, Mastermind, or Wyrd) empowers swarming Hive Scum (+1 Hit when outnumbering nearby foes).',
  },
};

/** Authentic default starting skills for Leaders, Champions, and Prospects per House */
export function getDefaultSkillsForRole(houseId: HouseId, role: FighterRole): SkillId[] {
  if (role === 'Leader') {
    switch (houseId) {
      case 'escher':
        return ['spring_up', 'finesse_combat_virtuoso'];
      case 'goliath':
        return ['nerves_of_steel', 'bulging_biceps'];
      case 'vansaar':
        return ['fast_shot', 'tech_weaponsmith'];
      case 'orlock':
        return ['nerves_of_steel', 'iron_will_skill'];
      case 'cawdor':
        return ['inspirational', 'piety_devotional_frenzy'];
      case 'delaque':
        return ['infiltrate', 'obfuscation_faceless'];
      case 'enforcers':
        return ['overwatch', 'drill_got_your_six'];
      case 'corpsegrinder':
        return ['combat_master', 'savagery_slaughterborn'];
      case 'nomads':
        return ['infiltrate', 'wastes_born_in_the_saddle'];
      case 'squats':
        return ['true_grit', 'wisdom_dependable_like_kin'];
      case 'spyrers':
        return ['combat_master', 'spire_hunting_instinct'];
      case 'genestealer':
        return ['infiltrate', 'commanding_presence'];
      case 'chaos_helot':
        return ['nerves_of_steel', 'fearsome'];
      case 'venators':
        return ['fast_shot', 'marksman'];
      case 'outcasts':
        return ['nerves_of_steel', 'underhive_scavenger_king'];
    }
  }
  if (role === 'Champion') {
    switch (houseId) {
      case 'escher':
        return ['dodge'];
      case 'goliath':
        return ['true_grit'];
      case 'vansaar':
        return ['ballistics_expert'];
      case 'orlock':
        return ['munitioneer'];
      case 'cawdor':
        return ['nerves_of_steel'];
      case 'delaque':
        return ['overwatch'];
      case 'enforcers':
        return ['overwatch'];
      case 'corpsegrinder':
        return ['berserker'];
      case 'nomads':
        return ['infiltrate'];
      case 'squats':
        return ['true_grit'];
      case 'spyrers':
        return ['hip_shooting'];
      case 'genestealer':
        return ['infiltrate'];
      case 'chaos_helot':
        return ['nerves_of_steel'];
      case 'venators':
        return ['trick_shot'];
      case 'outcasts':
        return ['gunfighter'];
    }
  }
  if (role === 'Prospect') {
    return houseId === 'delaque' ||
      houseId === 'nomads' ||
      houseId === 'genestealer' ||
      houseId === 'venators' ||
      houseId === 'outcasts'
      ? ['infiltrate']
      : ['spring_up'];
  }
  if (role === 'Brute') {
    return ['true_grit', 'nerves_of_steel'];
  }
  return [];
}
