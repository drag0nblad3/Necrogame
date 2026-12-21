import {
  AbhumanLineageId,
  BruteVariantId,
  Fighter,
  FighterRole,
  FighterVariantId,
  GeneSmithOriginId,
  GeneSmithUpgradeId,
  HouseDefinition,
  HouseId,
  OutcastArchetypeId,
} from '../types/game';
import {
  applyAbhumanLineageStats,
  applyBruteVariantStats,
  BRUTE_VARIANTS,
  FIGHTER_VARIANTS,
  getAbhumanLineageCostDelta,
  getDefaultBruteForHouse,
  pickAbhumanName,
} from './expansionContent';
import { applyGeneSmithStats, getGeneSmithCostDelta } from './geneSmithing';
import { ARMOR_CATALOG, WEAPON_CATALOG } from './weapons';
import { getDefaultSkillsForRole } from './skills';

export const HOUSES: Record<HouseId, HouseDefinition> = {
  escher: {
    id: 'escher',
    name: 'House Escher',
    shortName: 'Escher',
    epithet: 'Clan of Blades & Chem-Alchemy',
    category: 'Clan House',
    summary: 'Swift matriarchal chem-alchemists striking from elevated catwalks with toxin blades and rapid las-fire.',
    houseRuleName: 'Chem-Synth',
    houseRuleDesc: '+1 Move agility and lethal Toxin bonuses on close-range attacks.',
    primaryColor: '#d946ef',
    secondaryColor: '#facc15',
    accentColor: '#e879f9',
    armorHex: 0x3b1742,
    clothHex: 0xc026d3,
    accentHex: 0xfacc15,
    skinHex: 0xd9a78b,
    silhouette: 'agile',
    defaultArmor: 'flak',
    signatureWeapons: ['lasgun', 'stiletto_knife', 'needle_rifle', 'chem_thrower', 'plasma_pistol'],
    roleTitles: {
      Leader: 'Gang Queen',
      Champion: 'Death Maiden',
      Specialist: 'Chem-Specialist',
      Ganger: 'Gang Sister',
      Prospect: 'Wyld Runner',
      Juve: 'Little Sister',
      Brute: 'Khimerix',
    },
    roleCosts: { Leader: 125, Champion: 95, Specialist: 60, Ganger: 50, Prospect: 45, Juve: 30, Brute: 175 },
    baseStats: {
      Leader: { m: 3, ws: 3, bs: 3, s: 3, t: 3, w: 2, i: 2, a: 3, ld: 5, cl: 6, sv: 6 },
      Champion: { m: 3, ws: 2, bs: 3, s: 3, t: 3, w: 2, i: 2, a: 2, ld: 6, cl: 6, sv: 6 },
      Specialist: { m: 3, ws: 4, bs: 3, s: 3, t: 3, w: 1, i: 3, a: 1, ld: 7, cl: 7, sv: 6 },
      Ganger: { m: 3, ws: 4, bs: 4, s: 3, t: 3, w: 1, i: 3, a: 1, ld: 7, cl: 7, sv: 6 },
      Prospect: { m: 4, ws: 3, bs: 4, s: 3, t: 3, w: 1, i: 2, a: 2, ld: 8, cl: 7, sv: 6 },
      Juve: { m: 4, ws: 4, bs: 4, s: 3, t: 3, w: 1, i: 3, a: 1, ld: 8, cl: 8, sv: 7 },
      Brute: { m: 4, ws: 3, bs: 5, s: 5, t: 4, w: 3, i: 2, a: 3, ld: 7, cl: 5, sv: 4 },
    },
    namePool: ['Vexia', 'Nyx', 'Kalyx', 'Sera', 'Zora', 'Mirella', 'Vipera', 'Thalia', 'Roxy', 'Jinx', 'Sable'],
  },
  goliath: {
    id: 'goliath',
    name: 'House Goliath',
    shortName: 'Goliath',
    epithet: 'Gene-Forged Titans of the Furnace',
    category: 'Clan House',
    summary: 'Vat-born industrial brutes with furnace-forged armor, massive toughness, and crushing close-quarters weaponry.',
    houseRuleName: 'Gene-Smithed',
    houseRuleDesc: 'Base Toughness 4 and Strength 4 across core fighters with heavy Furnace Plates.',
    primaryColor: '#dc2626',
    secondaryColor: '#9ca3af',
    accentColor: '#f87171',
    armorHex: 0x7f1d1d,
    clothHex: 0x374151,
    accentHex: 0xef4444,
    skinHex: 0xc98d6e,
    silhouette: 'brute',
    defaultArmor: 'furnace',
    signatureWeapons: ['stub_cannon', 'renderizer', 'rivet_cannon', 'combat_shotgun', 'stub_gun'],
    roleTitles: {
      Leader: 'Forge Tyrant',
      Champion: 'Forge Boss',
      Specialist: 'Stimmer',
      Ganger: 'Forge Bruiser',
      Prospect: 'Forge-Born',
      Juve: 'Bully',
      Brute: 'Zerker',
    },
    roleCosts: { Leader: 145, Champion: 110, Specialist: 80, Ganger: 60, Prospect: 45, Juve: 35, Brute: 195 },
    baseStats: {
      Leader: { m: 2, ws: 3, bs: 4, s: 4, t: 4, w: 3, i: 4, a: 3, ld: 5, cl: 5, sv: 5 },
      Champion: { m: 2, ws: 3, bs: 4, s: 4, t: 4, w: 2, i: 4, a: 2, ld: 6, cl: 5, sv: 5 },
      Specialist: { m: 3, ws: 3, bs: 4, s: 4, t: 4, w: 2, i: 3, a: 2, ld: 7, cl: 5, sv: 5 },
      Ganger: { m: 2, ws: 4, bs: 4, s: 4, t: 4, w: 1, i: 4, a: 1, ld: 7, cl: 6, sv: 5 },
      Prospect: { m: 3, ws: 4, bs: 4, s: 4, t: 4, w: 1, i: 3, a: 2, ld: 8, cl: 6, sv: 5 },
      Juve: { m: 3, ws: 4, bs: 5, s: 3, t: 4, w: 1, i: 4, a: 1, ld: 8, cl: 7, sv: 6 },
      Brute: { m: 3, ws: 3, bs: 6, s: 5, t: 5, w: 4, i: 4, a: 3, ld: 7, cl: 4, sv: 4 },
    },
    namePool: ['Krag', 'Slagjaw', 'Vorn', 'Brutus', 'Maw', 'Torg', 'Drek', 'Ironhide', 'Grim', 'Ruk', 'Anvil'],
  },
  vansaar: {
    id: 'vansaar',
    name: 'House Van Saar',
    shortName: 'Van Saar',
    epithet: 'Keepers of the Dark Age Archeotek',
    category: 'Clan House',
    summary: 'Precision marksmen clad in environmental bodigloves wielding superior plasma and rapid-fire laser weaponry.',
    houseRuleName: 'Archeotek Precision',
    houseRuleDesc: 'Unmatched 2+ and 3+ Ballistic Skill with 4+ Armored Bodigloves.',
    primaryColor: '#06b6d4',
    secondaryColor: '#e2e8f0',
    accentColor: '#38bdf8',
    armorHex: 0x164e63,
    clothHex: 0x1e293b,
    accentHex: 0x22d3ee,
    skinHex: 0xd4b29c,
    silhouette: 'tech',
    defaultArmor: 'bodiglove',
    signatureWeapons: ['las_carbine', 'suppression_laser', 'plasma_gun', 'plasma_pistol', 'lasgun'],
    roleTitles: {
      Leader: 'Prime',
      Champion: 'Augmek',
      Specialist: 'Archeotek',
      Ganger: 'Tek',
      Prospect: 'Neotek',
      Juve: 'Subtek',
      Brute: 'Arachni-Rig',
    },
    roleCosts: { Leader: 135, Champion: 110, Specialist: 85, Ganger: 65, Prospect: 70, Juve: 35, Brute: 215 },
    baseStats: {
      Leader: { m: 2, ws: 4, bs: 2, s: 3, t: 3, w: 2, i: 3, a: 2, ld: 5, cl: 6, sv: 4 },
      Champion: { m: 2, ws: 4, bs: 2, s: 3, t: 3, w: 2, i: 3, a: 2, ld: 6, cl: 7, sv: 4 },
      Specialist: { m: 2, ws: 4, bs: 3, s: 3, t: 3, w: 2, i: 3, a: 1, ld: 6, cl: 7, sv: 4 },
      Ganger: { m: 2, ws: 4, bs: 3, s: 3, t: 3, w: 1, i: 4, a: 1, ld: 7, cl: 7, sv: 4 },
      Prospect: { m: 4, ws: 4, bs: 3, s: 3, t: 3, w: 1, i: 3, a: 1, ld: 8, cl: 7, sv: 4 },
      Juve: { m: 3, ws: 5, bs: 4, s: 3, t: 3, w: 1, i: 4, a: 1, ld: 8, cl: 8, sv: 5 },
      Brute: { m: 2, ws: 3, bs: 3, s: 4, t: 4, w: 3, i: 4, a: 3, ld: 6, cl: 6, sv: 3 },
    },
    namePool: ['Valken', 'Kael', 'Soren', 'Lyra', 'Tarkus', 'Cyrus', 'Orin', 'Nadia', 'Bram', 'Kestrel', 'Zane'],
  },
  orlock: {
    id: 'orlock',
    name: 'House Orlock',
    shortName: 'Orlock',
    epithet: 'The House of Iron & Ash Roads',
    category: 'Clan House',
    summary: 'Hardened convoy veterans balancing mid-range firepower, combat shotguns, heavy stubbers, and dependable grit.',
    houseRuleName: 'Iron Discipline',
    houseRuleDesc: 'Superior Cool checks against bottling and balanced combat versatility.',
    primaryColor: '#d97706',
    secondaryColor: '#52525b',
    accentColor: '#f59e0b',
    armorHex: 0x3f3f46,
    clothHex: 0x78350f,
    accentHex: 0xf59e0b,
    skinHex: 0xd19f7f,
    silhouette: 'biker',
    defaultArmor: 'mesh',
    signatureWeapons: ['combat_shotgun', 'autogun', 'heavy_stubber', 'servo_claw', 'boltgun'],
    roleTitles: {
      Leader: 'Road Captain',
      Champion: 'Road Sergeant',
      Specialist: 'Arms Master',
      Ganger: 'Gunner',
      Prospect: 'Wrecker',
      Juve: 'Greenhorn',
      Brute: 'Lugger Servitor',
    },
    roleCosts: { Leader: 120, Champion: 95, Specialist: 75, Ganger: 55, Prospect: 55, Juve: 30, Brute: 180 },
    baseStats: {
      Leader: { m: 3, ws: 3, bs: 3, s: 3, t: 3, w: 2, i: 3, a: 2, ld: 5, cl: 5, sv: 5 },
      Champion: { m: 3, ws: 3, bs: 3, s: 3, t: 3, w: 2, i: 3, a: 2, ld: 6, cl: 5, sv: 5 },
      Specialist: { m: 3, ws: 3, bs: 3, s: 4, t: 3, w: 2, i: 4, a: 2, ld: 6, cl: 5, sv: 5 },
      Ganger: { m: 3, ws: 4, bs: 4, s: 3, t: 3, w: 1, i: 4, a: 1, ld: 7, cl: 6, sv: 5 },
      Prospect: { m: 4, ws: 3, bs: 4, s: 3, t: 3, w: 1, i: 3, a: 2, ld: 8, cl: 6, sv: 5 },
      Juve: { m: 3, ws: 4, bs: 4, s: 3, t: 3, w: 1, i: 4, a: 1, ld: 8, cl: 7, sv: 6 },
      Brute: { m: 2, ws: 4, bs: 4, s: 5, t: 5, w: 3, i: 5, a: 2, ld: 7, cl: 5, sv: 4 },
    },
    namePool: ['Jax', 'Harlan', 'Riker', 'Mace', 'Tessa', 'Cole', 'Vance', 'Gunn', 'Rocco', 'Bess', 'Dante'],
  },
  cawdor: {
    id: 'cawdor',
    name: 'House Cawdor',
    shortName: 'Cawdor',
    epithet: 'Redemptionist Zealots of the Scrap',
    category: 'Clan House',
    summary: 'Fanatical scavengers overwhelming rivals through faith, flame-belching blunderpoles, and fearless numbers.',
    houseRuleName: 'Articles of Faith',
    houseRuleDesc: 'Low fighter costs allowing larger warbands armed with Blaze template weapons.',
    primaryColor: '#ca8a04',
    secondaryColor: '#a8a29e',
    accentColor: '#eab308',
    armorHex: 0x44403c,
    clothHex: 0x854d0e,
    accentHex: 0xfacc15,
    skinHex: 0xc9a084,
    silhouette: 'zealot',
    defaultArmor: 'flak',
    signatureWeapons: ['blunderpole', 'autogun', 'hand_flamer', 'shock_stave', 'stub_gun'],
    roleTitles: {
      Leader: 'Word-Keeper',
      Champion: 'Firebrand',
      Specialist: 'Redemptionist Deacon',
      Ganger: 'Brethren',
      Prospect: 'Zealot',
      Juve: 'Bonepicker',
      Brute: 'Stig-Shambler',
    },
    roleCosts: { Leader: 105, Champion: 80, Specialist: 60, Ganger: 45, Prospect: 40, Juve: 20, Brute: 170 },
    baseStats: {
      Leader: { m: 3, ws: 3, bs: 4, s: 3, t: 3, w: 2, i: 3, a: 2, ld: 5, cl: 6, sv: 6 },
      Champion: { m: 3, ws: 3, bs: 4, s: 3, t: 3, w: 2, i: 3, a: 2, ld: 6, cl: 6, sv: 6 },
      Specialist: { m: 3, ws: 3, bs: 4, s: 3, t: 3, w: 2, i: 4, a: 2, ld: 6, cl: 6, sv: 6 },
      Ganger: { m: 3, ws: 4, bs: 4, s: 3, t: 3, w: 1, i: 4, a: 1, ld: 7, cl: 7, sv: 6 },
      Prospect: { m: 3, ws: 3, bs: 4, s: 3, t: 3, w: 1, i: 3, a: 2, ld: 7, cl: 6, sv: 6 },
      Juve: { m: 3, ws: 4, bs: 5, s: 3, t: 3, w: 1, i: 4, a: 1, ld: 8, cl: 8, sv: 7 },
      Brute: { m: 2, ws: 3, bs: 5, s: 5, t: 5, w: 3, i: 5, a: 3, ld: 8, cl: 5, sv: 5 },
    },
    namePool: ['Malakai', 'Ezekiel', 'Cinder', 'Jude', 'Asher', 'Thaddeus', 'Pious', 'Mordecai', 'Silas', 'Lazarus'],
  },
  delaque: {
    id: 'delaque',
    name: 'House Delaque',
    shortName: 'Delaque',
    epithet: 'The Silent House of Shadows',
    category: 'Clan House',
    summary: 'Trench-coated spies and wyrd assassins dominating sightlines with long rifles, web weaponry, and silent precision.',
    houseRuleName: 'Shadow Stalkers',
    houseRuleDesc: 'Deadly long-range sharpshooters and paralyzing Web Gauntlets in ambush.',
    primaryColor: '#14b8a6',
    secondaryColor: '#1e293b',
    accentColor: '#2dd4bf',
    armorHex: 0x0f172a,
    clothHex: 0x134e4a,
    accentHex: 0x2dd4bf,
    skinHex: 0xd1cdc7,
    silhouette: 'coat',
    defaultArmor: 'flak',
    signatureWeapons: ['long_rifle', 'web_gun', 'web_gauntlet', 'needle_rifle', 'lasgun'],
    roleTitles: {
      Leader: 'Master of Shadow',
      Champion: 'Phantom',
      Specialist: 'Nacht-Ghul',
      Ganger: 'Ghost',
      Prospect: 'Psy-Gheist',
      Juve: 'Shadow',
      Brute: 'Piscean Spektor',
    },
    roleCosts: { Leader: 120, Champion: 95, Specialist: 80, Ganger: 50, Prospect: 65, Juve: 25, Brute: 190 },
    baseStats: {
      Leader: { m: 3, ws: 3, bs: 3, s: 3, t: 3, w: 2, i: 3, a: 2, ld: 5, cl: 6, sv: 6 },
      Champion: { m: 3, ws: 3, bs: 3, s: 3, t: 3, w: 2, i: 3, a: 2, ld: 6, cl: 6, sv: 6 },
      Specialist: { m: 3, ws: 2, bs: 4, s: 3, t: 3, w: 2, i: 2, a: 2, ld: 7, cl: 6, sv: 6 },
      Ganger: { m: 3, ws: 4, bs: 4, s: 3, t: 3, w: 1, i: 3, a: 1, ld: 7, cl: 7, sv: 6 },
      Prospect: { m: 3, ws: 4, bs: 3, s: 3, t: 3, w: 1, i: 3, a: 1, ld: 6, cl: 6, sv: 6 },
      Juve: { m: 3, ws: 4, bs: 4, s: 3, t: 3, w: 1, i: 3, a: 1, ld: 8, cl: 8, sv: 7 },
      Brute: { m: 3, ws: 3, bs: 4, s: 4, t: 4, w: 3, i: 2, a: 3, ld: 6, cl: 5, sv: 4 },
    },
    namePool: ['Vesper', 'Shade', 'Nihil', 'Corvus', 'Marrow', 'Sable', 'Wraith', 'Onyx', 'Vex', 'Noctis'],
  },
  enforcers: {
    id: 'enforcers',
    name: 'Palanite Enforcers',
    shortName: 'Enforcers',
    epithet: 'Lord Helmawr’s Iron Law',
    category: 'Hive Faction',
    summary: 'Heavily armored precinct squads imposing hive law with Enforcer boltguns, concussion carbines, and 4+ carapace.',
    houseRuleName: 'Precinct Discipline',
    houseRuleDesc: 'Standard 4+ Carapace Armor and reliable Enforcer Boltguns.',
    primaryColor: '#3b82f6',
    secondaryColor: '#facc15',
    accentColor: '#60a5fa',
    armorHex: 0x1e3a5f,
    clothHex: 0x111827,
    accentHex: 0xfbbf24,
    skinHex: 0xcfa48a,
    silhouette: 'armored',
    defaultArmor: 'carapace',
    signatureWeapons: ['enforcer_boltgun', 'concussion_carbine', 'combat_shotgun', 'shock_stave', 'stub_gun'],
    roleTitles: {
      Leader: 'Palanite Captain',
      Champion: 'Palanite Sergeant',
      Specialist: 'Subjugator',
      Ganger: 'Patrolman',
      Prospect: 'Precinct Hound-Handler',
      Juve: 'Rookie',
      Brute: 'Sanctioner Automata',
    },
    roleCosts: { Leader: 145, Champion: 110, Specialist: 80, Ganger: 70, Prospect: 65, Juve: 45, Brute: 210 },
    baseStats: {
      Leader: { m: 3, ws: 3, bs: 3, s: 3, t: 3, w: 2, i: 3, a: 2, ld: 5, cl: 5, sv: 4 },
      Champion: { m: 3, ws: 3, bs: 3, s: 3, t: 3, w: 2, i: 4, a: 2, ld: 6, cl: 5, sv: 4 },
      Specialist: { m: 2, ws: 3, bs: 4, s: 3, t: 4, w: 2, i: 4, a: 1, ld: 7, cl: 6, sv: 4 },
      Ganger: { m: 3, ws: 4, bs: 4, s: 3, t: 3, w: 1, i: 4, a: 1, ld: 7, cl: 6, sv: 4 },
      Prospect: { m: 3, ws: 3, bs: 4, s: 3, t: 3, w: 1, i: 3, a: 2, ld: 7, cl: 6, sv: 4 },
      Juve: { m: 3, ws: 4, bs: 4, s: 3, t: 3, w: 1, i: 4, a: 1, ld: 8, cl: 7, sv: 5 },
      Brute: { m: 2, ws: 3, bs: 4, s: 5, t: 5, w: 3, i: 5, a: 3, ld: 6, cl: 4, sv: 3 },
    },
    namePool: ['Voss', 'Dredd', 'Kovacs', 'Steele', 'Mercer', 'Caine', 'Halvorsen', 'Briggs', 'Warden', 'Kerr'],
  },
  corpsegrinder: {
    id: 'corpsegrinder',
    name: 'Corpse Grinder Cult',
    shortName: 'Corpse Grinders',
    epithet: 'Masked Butchers of the Sump',
    category: 'Hive Faction',
    summary: 'Terrifying melee cultists charging headlong across catwalks with rotary flensing saws and boning swords.',
    houseRuleName: 'Lord of Skin & Sinew',
    houseRuleDesc: 'Devastating 2+ and 3+ Weapon Skill with extra Charge attacks.',
    primaryColor: '#b91c1c',
    secondaryColor: '#e7e5e4',
    accentColor: '#f87171',
    armorHex: 0x450a0a,
    clothHex: 0x292524,
    accentHex: 0xe7e5e4,
    skinHex: 0xb98d78,
    silhouette: 'butcher',
    defaultArmor: 'furnace',
    signatureWeapons: ['rotary_flensing_saw', 'boning_sword', 'hand_flamer', 'stub_gun', 'fighting_knife'],
    roleTitles: {
      Leader: 'Butcher',
      Champion: 'Cutter',
      Specialist: 'Harvester',
      Ganger: 'Skinner',
      Prospect: 'Blood-Stalker',
      Juve: 'Initiate',
      Brute: 'Jotunn Ogryn',
    },
    roleCosts: { Leader: 140, Champion: 105, Specialist: 75, Ganger: 60, Prospect: 45, Juve: 25, Brute: 200 },
    baseStats: {
      Leader: { m: 3, ws: 2, bs: 5, s: 4, t: 4, w: 3, i: 3, a: 3, ld: 5, cl: 5, sv: 5 },
      Champion: { m: 3, ws: 2, bs: 5, s: 4, t: 3, w: 2, i: 3, a: 2, ld: 6, cl: 5, sv: 5 },
      Specialist: { m: 3, ws: 3, bs: 5, s: 4, t: 3, w: 2, i: 3, a: 2, ld: 7, cl: 6, sv: 5 },
      Ganger: { m: 3, ws: 3, bs: 5, s: 3, t: 3, w: 1, i: 3, a: 2, ld: 7, cl: 6, sv: 5 },
      Prospect: { m: 4, ws: 3, bs: 4, s: 3, t: 3, w: 1, i: 3, a: 2, ld: 8, cl: 6, sv: 5 },
      Juve: { m: 3, ws: 4, bs: 4, s: 3, t: 3, w: 1, i: 3, a: 1, ld: 8, cl: 7, sv: 6 },
      Brute: { m: 3, ws: 3, bs: 5, s: 5, t: 5, w: 4, i: 4, a: 3, ld: 8, cl: 5, sv: 4 },
    },
    namePool: ['Cleaver', 'Marrow', 'Flay', 'Gouge', 'Sunder', 'Rive', 'Gore', 'Hacksaw', 'Bone', 'Chopper'],
  },
  nomads: {
    id: 'nomads',
    name: 'Ash Waste Nomads',
    shortName: 'Nomads',
    epithet: 'Stalkers of the Great Wastes',
    category: 'Hive Faction',
    summary: 'Mysterious wasteland ambushers combining high mobility, long rifles, and shock blast carbines.',
    houseRuleName: 'Stormborn Mobility',
    houseRuleDesc: 'Superior movement across rough industrial footing and shock-tipped carbines.',
    primaryColor: '#84cc16',
    secondaryColor: '#a16207',
    accentColor: '#a3e635',
    armorHex: 0x3f4a2e,
    clothHex: 0x713f12,
    accentHex: 0x84cc16,
    skinHex: 0x9e8268,
    silhouette: 'nomad',
    defaultArmor: 'flak',
    signatureWeapons: ['blast_carbine', 'long_rifle', 'shock_stave', 'autogun', 'fighting_knife'],
    roleTitles: {
      Leader: 'Chieftain',
      Champion: 'Watcher',
      Specialist: 'Dune Runner',
      Ganger: 'War Party Warrior',
      Prospect: 'Stormcaller',
      Juve: 'Dustback',
      Brute: 'Arthromite Duneskuttler',
    },
    roleCosts: { Leader: 125, Champion: 95, Specialist: 65, Ganger: 55, Prospect: 65, Juve: 30, Brute: 195 },
    baseStats: {
      Leader: { m: 3, ws: 3, bs: 3, s: 3, t: 3, w: 2, i: 3, a: 2, ld: 5, cl: 6, sv: 5 },
      Champion: { m: 3, ws: 3, bs: 3, s: 3, t: 3, w: 2, i: 3, a: 2, ld: 6, cl: 6, sv: 5 },
      Specialist: { m: 3, ws: 4, bs: 3, s: 3, t: 3, w: 1, i: 3, a: 1, ld: 7, cl: 7, sv: 6 },
      Ganger: { m: 3, ws: 4, bs: 4, s: 3, t: 3, w: 1, i: 3, a: 1, ld: 7, cl: 7, sv: 6 },
      Prospect: { m: 4, ws: 4, bs: 3, s: 3, t: 3, w: 1, i: 3, a: 1, ld: 6, cl: 6, sv: 5 },
      Juve: { m: 4, ws: 4, bs: 4, s: 3, t: 3, w: 1, i: 3, a: 1, ld: 8, cl: 7, sv: 6 },
      Brute: { m: 4, ws: 3, bs: 5, s: 5, t: 5, w: 3, i: 3, a: 3, ld: 7, cl: 5, sv: 4 },
    },
    namePool: ['Khar', 'Vael', 'Shai', 'Dune', 'Okar', 'Taris', 'Silt', 'Rakh', 'Zeph', 'Nok'],
  },
  squats: {
    id: 'squats',
    name: 'Ironhead Squat Prospectors',
    shortName: 'Squats',
    epithet: 'Claim-Jumpers of the Ash Wastes',
    category: 'Hive Faction',
    summary: 'Stout, heavily armored abhuman prospectors marching behind Rapid Fire Ironhead bolters, mining lasers, and 4+ void-mining carapace.',
    houseRuleName: 'Ancestral Grit',
    houseRuleDesc: 'Base Toughness 4, 4+ Mining Carapace, and high-reliability Rapid Fire Ironhead weaponry.',
    primaryColor: '#eab308',
    secondaryColor: '#64748b',
    accentColor: '#fde047',
    armorHex: 0xa16207,
    clothHex: 0x334155,
    accentHex: 0xfacc15,
    skinHex: 0xd6a584,
    silhouette: 'squat',
    defaultArmor: 'squat_carapace',
    signatureWeapons: ['ironhead_boltgun', 'ironhead_autogun', 'mining_laser', 'power_pick', 'heavy_stubber'],
    roleTitles: {
      Leader: 'Charter Master',
      Champion: 'Drill Master',
      Specialist: 'Exo-kyn',
      Ganger: 'Drill-kyn',
      Prospect: 'Claim Jumper',
      Juve: 'Digger',
      Brute: 'Vartijan Exo-Driller',
    },
    roleCosts: { Leader: 140, Champion: 110, Specialist: 85, Ganger: 65, Prospect: 65, Juve: 35, Brute: 225 },
    baseStats: {
      Leader: { m: 2, ws: 3, bs: 3, s: 3, t: 4, w: 3, i: 4, a: 2, ld: 5, cl: 5, sv: 4 },
      Champion: { m: 2, ws: 3, bs: 3, s: 3, t: 4, w: 2, i: 4, a: 2, ld: 6, cl: 5, sv: 4 },
      Specialist: { m: 2, ws: 3, bs: 3, s: 4, t: 4, w: 2, i: 4, a: 2, ld: 6, cl: 6, sv: 3 },
      Ganger: { m: 2, ws: 4, bs: 4, s: 3, t: 4, w: 1, i: 4, a: 1, ld: 7, cl: 6, sv: 4 },
      Prospect: { m: 3, ws: 3, bs: 4, s: 3, t: 4, w: 1, i: 3, a: 2, ld: 7, cl: 6, sv: 4 },
      Juve: { m: 2, ws: 4, bs: 4, s: 3, t: 4, w: 1, i: 4, a: 1, ld: 7, cl: 7, sv: 5 },
      Brute: { m: 2, ws: 3, bs: 3, s: 5, t: 5, w: 4, i: 5, a: 3, ld: 6, cl: 5, sv: 3 },
    },
    namePool: ['Borrak', 'Durin', 'Kraggi', 'Thrain', 'Orsik', 'Valka', 'Snorri', 'Grom', 'Helga', 'Jardlan', 'Brundi'],
  },
  spyrers: {
    id: 'spyrers',
    name: 'Spyre Hunting Party',
    shortName: 'Spyrers',
    epithet: 'Spire-Noble Exo-Rig Predators',
    category: 'Hive Faction',
    summary: 'Elite Spire scions stalking the Underhive in self-repairing Orrus, Jakara, Yeld, and Malcadon cybernetic Hunting Rigs.',
    houseRuleName: 'Terror of the Spire',
    houseRuleDesc: '3+ Hunting Rig carapace, extreme mobility, and lethal integrated Spire-tech weapons.',
    primaryColor: '#818cf8',
    secondaryColor: '#f43f5e',
    accentColor: '#38bdf8',
    armorHex: 0x312e81,
    clothHex: 0x1e1b4b,
    accentHex: 0xf43f5e,
    skinHex: 0xd9c2b2,
    silhouette: 'spyrer',
    defaultArmor: 'orrus_rig',
    signatureWeapons: [
      'orrus_bolt_launchers',
      'orrus_power_fists',
      'jakara_monomolecular_blade',
      'yeld_laser_gauntlets',
      'malcadon_whip_claws',
    ],
    roleTitles: {
      Leader: 'Orrus Hunt Master',
      Champion: 'Jakara Hunter',
      Specialist: 'Yeld Hunter',
      Ganger: 'Malcadon Hunter',
      Prospect: 'Yeld Wing-Scout',
      Juve: 'Sovereign Initiate',
      Brute: 'Orrus Sovereign Rig',
    },
    roleCosts: { Leader: 215, Champion: 185, Specialist: 175, Ganger: 165, Prospect: 145, Juve: 120, Brute: 265 },
    baseStats: {
      Leader: { m: 3, ws: 2, bs: 3, s: 5, t: 4, w: 3, i: 2, a: 3, ld: 5, cl: 5, sv: 3 },
      Champion: { m: 4, ws: 2, bs: 3, s: 4, t: 3, w: 2, i: 2, a: 3, ld: 6, cl: 5, sv: 3 },
      Specialist: { m: 4, ws: 3, bs: 2, s: 3, t: 3, w: 2, i: 2, a: 2, ld: 6, cl: 6, sv: 3 },
      Ganger: { m: 4, ws: 2, bs: 3, s: 4, t: 3, w: 2, i: 2, a: 2, ld: 6, cl: 6, sv: 3 },
      Prospect: { m: 5, ws: 3, bs: 3, s: 3, t: 3, w: 2, i: 2, a: 2, ld: 7, cl: 6, sv: 3 },
      Juve: { m: 4, ws: 3, bs: 3, s: 3, t: 3, w: 2, i: 2, a: 2, ld: 7, cl: 6, sv: 4 },
      Brute: { m: 3, ws: 2, bs: 3, s: 6, t: 5, w: 4, i: 3, a: 4, ld: 5, cl: 4, sv: 3 },
    },
    namePool: ['Aurelius', 'Valeria', 'Cassian', 'Octavia', 'Lucius', 'Seraphina', 'Tiberius', 'Drusilla', 'Severus', 'Nero'],
  },
  genestealer: {
    id: 'genestealer',
    name: 'Genestealer Cult',
    shortName: 'Genestealer Cult',
    epithet: 'Four-Armed Children of the Star-Gods',
    category: 'Hive Faction',
    summary: 'Insurgent mining-guild mutants blending multi-limbed Acolyte Hybrids, hulking Aberrants, and fanatical Neophytes with seismic tools.',
    houseRuleName: 'Third Arm & Cult Ambush',
    houseRuleDesc: 'Extra close-quarters lethality from mutant limbs, industrial rock cutters, and seismic weapons.',
    primaryColor: '#a855f7',
    secondaryColor: '#f59e0b',
    accentColor: '#c084fc',
    armorHex: 0x3b224c,
    clothHex: 0x4b5563,
    accentHex: 0xc084fc,
    skinHex: 0xa689b8,
    silhouette: 'cult',
    defaultArmor: 'hazard_suit',
    signatureWeapons: ['heavy_rock_cutter', 'seismic_cannon', 'rending_claws', 'web_pistol', 'mining_laser'],
    roleTitles: {
      Leader: 'Cult Alpha',
      Champion: 'Acolyte Hybrid',
      Specialist: 'Aberrant',
      Ganger: 'Neophyte Hybrid',
      Prospect: 'Cult Adept',
      Juve: 'Brood Initiate',
      Brute: 'Aberrant Alpha',
    },
    roleCosts: { Leader: 145, Champion: 105, Specialist: 95, Ganger: 50, Prospect: 85, Juve: 30, Brute: 205 },
    baseStats: {
      Leader: { m: 3, ws: 2, bs: 3, s: 4, t: 4, w: 3, i: 2, a: 3, ld: 5, cl: 5, sv: 5 },
      Champion: { m: 3, ws: 3, bs: 4, s: 4, t: 3, w: 2, i: 3, a: 2, ld: 6, cl: 5, sv: 5 },
      Specialist: { m: 3, ws: 3, bs: 5, s: 5, t: 4, w: 2, i: 4, a: 2, ld: 7, cl: 5, sv: 5 },
      Ganger: { m: 3, ws: 4, bs: 4, s: 3, t: 3, w: 1, i: 3, a: 1, ld: 7, cl: 6, sv: 5 },
      Prospect: { m: 3, ws: 3, bs: 3, s: 3, t: 3, w: 2, i: 3, a: 2, ld: 5, cl: 5, sv: 5 },
      Juve: { m: 3, ws: 4, bs: 4, s: 3, t: 3, w: 1, i: 3, a: 1, ld: 8, cl: 7, sv: 6 },
      Brute: { m: 3, ws: 3, bs: 5, s: 6, t: 5, w: 4, i: 4, a: 3, ld: 7, cl: 4, sv: 4 },
    },
    namePool: ['Vexor', 'Kallik', 'Syrak', 'Mordra', 'Nephys', 'Drak', 'Zelith', 'Chitin', 'Orvak', 'Yssra', 'Tarn'],
  },
  chaos_helot: {
    id: 'chaos_helot',
    name: 'Chaos Helot Cult',
    shortName: 'Chaos Helots',
    epithet: 'Outlaw Devotees of the Ruinous Powers',
    category: 'Outlaw Faction',
    summary: 'Fanatical outlaw heretics performing Dark Rituals for Chaos Favours, led by a Cult Demagogue, psychic Cult Witch, and mutated Chaos Spawn.',
    houseRuleName: 'Dark Ritual & Chaos Favour',
    houseRuleDesc: 'Outlaw cultists who dedicate Dark Rituals to Khorne, Nurgle, Tzeentch, or Slaanesh—risking Chaos Spawn mutation.',
    primaryColor: '#e11d48',
    secondaryColor: '#f59e0b',
    accentColor: '#fb7185',
    armorHex: 0x3b0a14,
    clothHex: 0x1c1917,
    accentHex: 0xd97706,
    skinHex: 0xbda199,
    silhouette: 'chaos_helot',
    defaultArmor: 'cult_robes',
    signatureWeapons: ['chaos_ritual_blade', 'autogun', 'heavy_flamer', 'hand_flamer', 'mutated_claws'],
    roleTitles: {
      Leader: 'Cult Demagogue',
      Champion: 'Cult Disciple',
      Specialist: 'Cult Witch',
      Ganger: 'Helot Cultist',
      Prospect: 'Icon Bearer',
      Juve: 'Acolyte Neophyte',
      Brute: 'Chaos Spawn',
    },
    roleCosts: { Leader: 120, Champion: 85, Specialist: 90, Ganger: 45, Prospect: 50, Juve: 25, Brute: 185 },
    baseStats: {
      Leader: { m: 3, ws: 3, bs: 3, s: 3, t: 3, w: 2, i: 3, a: 2, ld: 5, cl: 5, sv: 6 },
      Champion: { m: 3, ws: 3, bs: 3, s: 3, t: 3, w: 2, i: 3, a: 2, ld: 6, cl: 6, sv: 6 },
      Specialist: { m: 3, ws: 4, bs: 3, s: 3, t: 3, w: 2, i: 3, a: 1, ld: 5, cl: 5, sv: 6 },
      Ganger: { m: 3, ws: 4, bs: 4, s: 3, t: 3, w: 1, i: 4, a: 1, ld: 7, cl: 7, sv: 6 },
      Prospect: { m: 3, ws: 4, bs: 4, s: 3, t: 3, w: 1, i: 3, a: 1, ld: 6, cl: 6, sv: 6 },
      Juve: { m: 3, ws: 4, bs: 5, s: 3, t: 3, w: 1, i: 4, a: 1, ld: 8, cl: 7, sv: 7 },
      Brute: { m: 3, ws: 3, bs: 6, s: 6, t: 5, w: 4, i: 4, a: 4, ld: 8, cl: 4, sv: 5 },
    },
    namePool: ['Malakor', 'Vexis', 'Mordrak', 'Sableth', 'Korvax', 'Zhar', 'Nyxara', 'Blight', 'Vorne', 'Kaelith'],
  },
  venators: {
    id: 'venators',
    name: 'Venator Bounty Hunters',
    shortName: 'Venators',
    epithet: 'Licensed Outland Killers & Guild Trackers',
    category: 'Outlaw Faction',
    summary: 'Hard-bitten bands of mismatched bounty hunters claiming House Legacies, custom weaponry, and rich Bounty Claims on rival Leaders.',
    houseRuleName: 'House Legacy & Bounty Claim',
    houseRuleDesc: 'Adopt a Clan House Legacy passive trait and earn +35 Cr Bounty Claims whenever you take enemy Officers Out of Action.',
    primaryColor: '#f59e0b',
    secondaryColor: '#38bdf8',
    accentColor: '#fbbf24',
    armorHex: 0x292524,
    clothHex: 0x713f12,
    accentHex: 0x38bdf8,
    skinHex: 0xc99c7e,
    silhouette: 'venator',
    defaultArmor: 'bounty_coat',
    signatureWeapons: ['venator_carbine', 'boltgun', 'sniper_long_las', 'dueling_saber', 'plasma_pistol'],
    roleTitles: {
      Leader: 'Hunt Leader',
      Champion: 'Hunt Champion',
      Specialist: 'Tracker-Sniper',
      Ganger: 'Hunter',
      Prospect: 'Bounty Scout',
      Juve: 'Spotter',
      Brute: 'Ogryn Bodyguard',
    },
    roleCosts: { Leader: 140, Champion: 110, Specialist: 85, Ganger: 65, Prospect: 60, Juve: 40, Brute: 205 },
    baseStats: {
      Leader: { m: 3, ws: 3, bs: 2, s: 3, t: 3, w: 3, i: 3, a: 3, ld: 5, cl: 5, sv: 5 },
      Champion: { m: 3, ws: 3, bs: 3, s: 3, t: 3, w: 2, i: 3, a: 2, ld: 6, cl: 5, sv: 5 },
      Specialist: { m: 3, ws: 4, bs: 2, s: 3, t: 3, w: 2, i: 3, a: 1, ld: 6, cl: 6, sv: 5 },
      Ganger: { m: 3, ws: 4, bs: 3, s: 3, t: 3, w: 1, i: 3, a: 1, ld: 7, cl: 6, sv: 5 },
      Prospect: { m: 4, ws: 4, bs: 3, s: 3, t: 3, w: 1, i: 3, a: 1, ld: 7, cl: 6, sv: 5 },
      Juve: { m: 3, ws: 4, bs: 4, s: 3, t: 3, w: 1, i: 3, a: 1, ld: 8, cl: 7, sv: 6 },
      Brute: { m: 3, ws: 3, bs: 5, s: 5, t: 5, w: 4, i: 4, a: 3, ld: 7, cl: 5, sv: 4 },
    },
    namePool: ['Vance', 'Jarek', 'Kora', 'Balthazar', 'Rook', 'Maren', 'Stryker', 'Dax', 'Riven', 'Locke'],
  },
  outcasts: {
    id: 'outcasts',
    name: 'Underhive Outcasts',
    shortName: 'Outcasts',
    epithet: 'Swarming Hive Scum & Elevated Renegades',
    category: 'Outlaw Faction',
    summary: 'Ragtag gangs of swarming Hive Scum rallied around a customizable Elevated Leader (Survivor, Gunslinger, Mastermind, or Rogue Wyrd).',
    houseRuleName: 'Elevated Leader & Hive Scum Swarm',
    houseRuleDesc: 'Choose an Elevated Leader Archetype and field cheap, expendable Hive Scum backed by ruthless Champions.',
    primaryColor: '#a3e635',
    secondaryColor: '#f59e0b',
    accentColor: '#bef264',
    armorHex: 0x363b2f,
    clothHex: 0x57534e,
    accentHex: 0xd97706,
    skinHex: 0xc99f84,
    silhouette: 'outcasts',
    defaultArmor: 'flak',
    signatureWeapons: ['autogun', 'sawn_off', 'stub_gun', 'laspistol', 'combat_shotgun'],
    roleTitles: {
      Leader: 'Outcast Leader',
      Champion: 'Outcast Champion',
      Specialist: 'Scum Specialist',
      Ganger: 'Hive Scum',
      Prospect: 'Underhive Runner',
      Juve: 'Sump Rat',
      Brute: 'Luther Ambot',
    },
    roleCosts: { Leader: 115, Champion: 80, Specialist: 50, Ganger: 30, Prospect: 35, Juve: 20, Brute: 210 },
    baseStats: {
      Leader: { m: 3, ws: 3, bs: 3, s: 3, t: 3, w: 3, i: 3, a: 2, ld: 5, cl: 5, sv: 6 },
      Champion: { m: 3, ws: 3, bs: 3, s: 3, t: 3, w: 2, i: 3, a: 2, ld: 6, cl: 6, sv: 6 },
      Specialist: { m: 3, ws: 4, bs: 3, s: 3, t: 3, w: 1, i: 3, a: 1, ld: 7, cl: 7, sv: 6 },
      Ganger: { m: 3, ws: 4, bs: 4, s: 3, t: 3, w: 1, i: 4, a: 1, ld: 8, cl: 7, sv: 7 },
      Prospect: { m: 4, ws: 4, bs: 4, s: 3, t: 3, w: 1, i: 3, a: 1, ld: 8, cl: 7, sv: 7 },
      Juve: { m: 4, ws: 4, bs: 5, s: 3, t: 3, w: 1, i: 4, a: 1, ld: 8, cl: 8, sv: 7 },
      Brute: { m: 2, ws: 3, bs: 5, s: 5, t: 5, w: 3, i: 4, a: 3, ld: 7, cl: 4, sv: 4 },
    },
    namePool: ['Rags', 'Skiv', 'Grifter', 'Cinder', 'Vex', 'Marrow', 'Patch', 'Knick', 'Sump-Jack', 'Bramble'],
  },
};

export const HOUSE_LIST: HouseDefinition[] = Object.values(HOUSES);

let fighterUidCounter = 1;

export function createFighter(
  houseId: HouseId,
  role: FighterRole,
  weaponIds: string[],
  customName?: string,
  armorOverride?: string,
  abhumanLineage?: AbhumanLineageId,
  bruteVariantId?: BruteVariantId,
  outcastArchetype?: OutcastArchetypeId,
  fighterVariantId?: FighterVariantId,
  geneSmith?: GeneSmithOriginId,
  geneSmithUpgrades?: GeneSmithUpgradeId[]
): Fighter {
  const house = HOUSES[houseId];
  const variantDef = fighterVariantId ? FIGHTER_VARIANTS[fighterVariantId] : null;
  const effectiveRole: FighterRole = variantDef ? variantDef.role : role;
  const resolvedBruteVariant: BruteVariantId | undefined =
    effectiveRole === 'Brute' ? bruteVariantId || getDefaultBruteForHouse(houseId) : undefined;
  const bruteDef = resolvedBruteVariant ? BRUTE_VARIANTS[resolvedBruteVariant] : null;
  const resolvedOutcastArchetype: OutcastArchetypeId | undefined =
    houseId === 'outcasts' && effectiveRole === 'Leader' ? outcastArchetype || 'survivor' : undefined;
  const effectiveGeneSmith: GeneSmithOriginId | undefined =
    houseId === 'goliath' ? geneSmith : undefined;
  const effectiveGeneUpgrades: GeneSmithUpgradeId[] | undefined =
    effectiveGeneSmith && geneSmithUpgrades && geneSmithUpgrades.length > 0
      ? [...geneSmithUpgrades]
      : undefined;

  const finalWeapons = weaponIds.length > 0 ? weaponIds : variantDef ? [...variantDef.defaultWeapons] : [];
  const armorId =
    armorOverride ||
    (variantDef ? variantDef.defaultArmor : bruteDef ? bruteDef.defaultArmor : house.defaultArmor);
  const armor = ARMOR_CATALOG[armorId] || ARMOR_CATALOG.flak;
  const effectiveLineage: AbhumanLineageId | undefined =
    houseId === 'venators'
      ? abhumanLineage || (effectiveRole === 'Brute' ? 'ogryn' : 'human')
      : undefined;
  const rawBase = variantDef
    ? { ...variantDef.stats, sv: Math.min(variantDef.stats.sv, armor.save) }
    : bruteDef
    ? { ...applyBruteVariantStats(house.baseStats[effectiveRole], resolvedBruteVariant), sv: Math.min(bruteDef.stats.sv, armor.save) }
    : { ...house.baseStats[effectiveRole], sv: Math.min(house.baseStats[effectiveRole].sv, armor.save) };
  const lineageStats = effectiveLineage
    ? applyAbhumanLineageStats(rawBase, effectiveLineage, effectiveRole)
    : rawBase;
  const baseStats = effectiveGeneSmith
    ? applyGeneSmithStats(lineageStats, effectiveGeneSmith, effectiveGeneUpgrades)
    : lineageStats;
  if (resolvedOutcastArchetype === 'survivor') {
    baseStats.w = Math.max(baseStats.w, 4);
  }
  const lineageCostDelta = effectiveLineage
    ? getAbhumanLineageCostDelta(effectiveLineage, effectiveRole)
    : 0;
  const geneSmithCostDelta = effectiveGeneSmith
    ? getGeneSmithCostDelta(effectiveGeneSmith, effectiveGeneUpgrades)
    : 0;
  const baseRoleCost = variantDef
    ? variantDef.cost
    : bruteDef
    ? bruteDef.cost
    : house.roleCosts[effectiveRole];
  const weaponsCost = finalWeapons.reduce((sum, wid) => sum + (WEAPON_CATALOG[wid]?.cost ?? 0), 0);
  const name =
    customName ||
    (variantDef
      ? `${house.namePool[Math.floor(Math.random() * house.namePool.length)]} (${variantDef.shortName})`
      : bruteDef
      ? `${bruteDef.namePool[Math.floor(Math.random() * bruteDef.namePool.length)]} (${bruteDef.shortName})`
      : effectiveLineage && effectiveLineage !== 'human'
      ? `${pickAbhumanName(effectiveLineage)} ${house.roleTitles[effectiveRole].split(' ')[0]}`
      : house.namePool[Math.floor(Math.random() * house.namePool.length)] +
        ' ' +
        house.roleTitles[effectiveRole].split(' ')[0]);

  return {
    id: `f_${houseId}_${Date.now()}_${fighterUidCounter++}`,
    name,
    role: effectiveRole,
    houseId,
    cost: Math.max(15, baseRoleCost + lineageCostDelta + geneSmithCostDelta + weaponsCost + armor.cost),
    stats: baseStats,
    weapons: finalWeapons,
    armorId,
    ...(variantDef?.defaultWargear?.length ? { wargear: [...variantDef.defaultWargear] } : {}),
    ...(effectiveLineage ? { abhumanLineage: effectiveLineage } : {}),
    ...(resolvedBruteVariant ? { bruteVariantId: resolvedBruteVariant } : {}),
    ...(resolvedOutcastArchetype ? { outcastArchetype: resolvedOutcastArchetype } : {}),
    ...(variantDef ? { fighterVariantId: variantDef.id } : {}),
    ...(effectiveGeneSmith ? { geneSmith: effectiveGeneSmith } : {}),
    ...(effectiveGeneUpgrades ? { geneSmithUpgrades: effectiveGeneUpgrades } : {}),
    xp: effectiveRole === 'Leader' ? 2 : effectiveRole === 'Champion' ? 1 : 0,
    advances: 0,
    kills: 0,
    injuries: [],
    inRecovery: false,
    skills: variantDef ? [...variantDef.defaultSkills] : getDefaultSkillsForRole(houseId, effectiveRole),
  };
}

export function createStarterRoster(houseId: HouseId): Fighter[] {
  const house = HOUSES[houseId];
  const names = [...house.namePool];
  const pickName = (idx: number) => names[idx % names.length];

  switch (houseId) {
    case 'escher':
      return [
        createFighter('escher', 'Leader', ['plasma_pistol', 'stiletto_knife', 'smoke_grenade'], pickName(0), 'mesh'),
        createFighter('escher', 'Champion', ['needle_rifle', 'stiletto_knife'], pickName(1), 'mesh'),
        createFighter('escher', 'Champion', ['chem_thrower', 'fighting_knife'], pickName(2), 'flak'),
        createFighter('escher', 'Ganger', ['lasgun', 'fighting_knife'], pickName(3)),
        createFighter('escher', 'Ganger', ['lasgun', 'laspistol'], pickName(4)),
        createFighter('escher', 'Juve', ['laspistol', 'stiletto_knife'], pickName(5)),
      ];
    case 'goliath':
      return [
        createFighter('goliath', 'Leader', ['renderizer', 'boltgun', 'frag_grenade'], pickName(0), 'furnace'),
        createFighter('goliath', 'Champion', ['rivet_cannon', 'fighting_knife'], pickName(1), 'furnace'),
        createFighter('goliath', 'Champion', ['combat_shotgun', 'servo_claw'], pickName(2), 'furnace'),
        createFighter('goliath', 'Ganger', ['stub_cannon', 'fighting_knife'], pickName(3), 'furnace'),
        createFighter('goliath', 'Ganger', ['stub_cannon', 'stub_gun'], pickName(4), 'furnace'),
      ];
    case 'vansaar':
      return [
        createFighter('vansaar', 'Leader', ['plasma_gun', 'power_sword', 'smoke_grenade'], pickName(0), 'bodiglove'),
        createFighter('vansaar', 'Champion', ['suppression_laser', 'laspistol'], pickName(1), 'bodiglove'),
        createFighter('vansaar', 'Champion', ['las_carbine', 'plasma_pistol'], pickName(2), 'bodiglove'),
        createFighter('vansaar', 'Ganger', ['las_carbine', 'fighting_knife'], pickName(3), 'bodiglove'),
        createFighter('vansaar', 'Ganger', ['lasgun', 'laspistol'], pickName(4), 'bodiglove'),
      ];
    case 'orlock':
      return [
        createFighter('orlock', 'Leader', ['boltgun', 'servo_claw', 'frag_grenade'], pickName(0), 'mesh'),
        createFighter('orlock', 'Champion', ['heavy_stubber', 'stub_gun'], pickName(1), 'mesh'),
        createFighter('orlock', 'Champion', ['combat_shotgun', 'fighting_knife'], pickName(2), 'mesh'),
        createFighter('orlock', 'Ganger', ['autogun', 'fighting_knife'], pickName(3), 'mesh'),
        createFighter('orlock', 'Ganger', ['combat_shotgun'], pickName(4), 'flak'),
        createFighter('orlock', 'Juve', ['sawn_off', 'fighting_knife'], pickName(5), 'flak'),
      ];
    case 'cawdor':
      return [
        createFighter('cawdor', 'Leader', ['blunderpole', 'power_sword', 'frag_grenade'], pickName(0), 'mesh'),
        createFighter('cawdor', 'Champion', ['blunderpole', 'fighting_knife'], pickName(1), 'flak'),
        createFighter('cawdor', 'Champion', ['hand_flamer', 'shock_stave'], pickName(2), 'flak'),
        createFighter('cawdor', 'Ganger', ['autogun', 'fighting_knife'], pickName(3), 'flak'),
        createFighter('cawdor', 'Ganger', ['autogun', 'stub_gun'], pickName(4), 'flak'),
        createFighter('cawdor', 'Juve', ['stub_gun', 'fighting_knife'], pickName(5), 'none'),
        createFighter('cawdor', 'Juve', ['sawn_off', 'fighting_knife'], pickName(6), 'none'),
      ];
    case 'delaque':
      return [
        createFighter('delaque', 'Leader', ['plasma_pistol', 'web_gauntlet', 'smoke_grenade'], pickName(0), 'mesh'),
        createFighter('delaque', 'Champion', ['web_gun', 'fighting_knife'], pickName(1), 'flak'),
        createFighter('delaque', 'Specialist', ['long_rifle', 'laspistol'], pickName(2), 'flak'),
        createFighter('delaque', 'Ganger', ['lasgun', 'fighting_knife'], pickName(3), 'flak'),
        createFighter('delaque', 'Ganger', ['needle_rifle', 'stub_gun'], pickName(4), 'flak'),
        createFighter('delaque', 'Juve', ['laspistol', 'fighting_knife'], pickName(5), 'none'),
      ];
    case 'enforcers':
      return [
        createFighter('enforcers', 'Leader', ['enforcer_boltgun', 'shock_stave', 'smoke_grenade'], pickName(0), 'carapace'),
        createFighter('enforcers', 'Champion', ['concussion_carbine', 'stub_gun'], pickName(1), 'carapace'),
        createFighter('enforcers', 'Specialist', ['combat_shotgun', 'shock_stave'], pickName(2), 'carapace'),
        createFighter('enforcers', 'Ganger', ['enforcer_boltgun', 'stub_gun'], pickName(3), 'carapace'),
        createFighter('enforcers', 'Ganger', ['concussion_carbine', 'fighting_knife'], pickName(4), 'carapace'),
      ];
    case 'corpsegrinder':
      return [
        createFighter('corpsegrinder', 'Leader', ['rotary_flensing_saw', 'boning_sword', 'smoke_grenade'], pickName(0), 'furnace'),
        createFighter('corpsegrinder', 'Champion', ['rotary_flensing_saw'], pickName(1), 'furnace'),
        createFighter('corpsegrinder', 'Ganger', ['boning_sword', 'fighting_knife'], pickName(2), 'furnace'),
        createFighter('corpsegrinder', 'Ganger', ['boning_sword', 'fighting_knife'], pickName(3), 'furnace'),
        createFighter('corpsegrinder', 'Juve', ['hand_flamer', 'fighting_knife'], pickName(4), 'flak'),
        createFighter('corpsegrinder', 'Juve', ['stub_gun', 'boning_sword'], pickName(5), 'flak'),
      ];
    case 'nomads':
      return [
        createFighter('nomads', 'Leader', ['blast_carbine', 'shock_stave', 'smoke_grenade'], pickName(0), 'mesh'),
        createFighter('nomads', 'Champion', ['long_rifle', 'fighting_knife'], pickName(1), 'flak'),
        createFighter('nomads', 'Champion', ['blast_carbine', 'fighting_knife'], pickName(2), 'flak'),
        createFighter('nomads', 'Ganger', ['autogun', 'fighting_knife'], pickName(3), 'flak'),
        createFighter('nomads', 'Ganger', ['long_rifle', 'stub_gun'], pickName(4), 'flak'),
        createFighter('nomads', 'Juve', ['sawn_off', 'shock_stave'], pickName(5), 'flak'),
      ];
    case 'squats':
      return [
        createFighter('squats', 'Leader', ['ironhead_boltgun', 'power_pick', 'krak_grenade'], pickName(0), 'squat_carapace'),
        createFighter('squats', 'Champion', ['mining_laser', 'stub_gun'], pickName(1), 'squat_carapace'),
        createFighter('squats', 'Champion', ['ironhead_boltgun', 'fighting_knife'], pickName(2), 'squat_carapace'),
        createFighter('squats', 'Ganger', ['ironhead_autogun', 'fighting_knife'], pickName(3), 'squat_carapace'),
        createFighter('squats', 'Ganger', ['ironhead_autogun', 'stub_gun'], pickName(4), 'squat_carapace'),
      ];
    case 'spyrers': {
      const orrus = createFighter('spyrers', 'Leader', ['orrus_bolt_launchers', 'orrus_power_fists'], pickName(0), 'orrus_rig');
      const jakara = createFighter('spyrers', 'Champion', ['jakara_monomolecular_blade'], pickName(1), 'jakara_rig');
      jakara.wargear = ['assault_shield'];
      const yeld = createFighter('spyrers', 'Specialist', ['yeld_laser_gauntlets'], pickName(2), 'yeld_rig');
      yeld.wargear = ['photo_goggles'];
      const malcadon = createFighter('spyrers', 'Ganger', ['malcadon_whip_claws', 'malcadon_web_spinner'], pickName(3), 'malcadon_rig');
      malcadon.wargear = ['grapple_launcher'];
      return [orrus, jakara, yeld, malcadon];
    }
    case 'genestealer':
      return [
        createFighter('genestealer', 'Leader', ['web_pistol', 'rending_claws', 'smoke_grenade'], pickName(0), 'hazard_suit'),
        createFighter('genestealer', 'Champion', ['heavy_rock_cutter', 'stub_gun'], pickName(1), 'hazard_suit'),
        createFighter('genestealer', 'Specialist', ['seismic_cannon', 'power_pick'], pickName(2), 'hazard_suit'),
        createFighter('genestealer', 'Ganger', ['autogun', 'rending_claws'], pickName(3), 'hazard_suit'),
        createFighter('genestealer', 'Ganger', ['combat_shotgun', 'fighting_knife'], pickName(4), 'hazard_suit'),
        createFighter('genestealer', 'Juve', ['stub_gun', 'fighting_knife'], pickName(5), 'flak'),
      ];
    case 'chaos_helot':
      return [
        createFighter('chaos_helot', 'Leader', ['plasma_pistol', 'chaos_ritual_blade', 'smoke_grenade'], pickName(0), 'mesh'),
        createFighter('chaos_helot', 'Champion', ['heavy_stubber', 'chaos_ritual_blade'], pickName(1), 'cult_robes'),
        createFighter('chaos_helot', 'Specialist', ['laspistol', 'chaos_ritual_blade'], `${pickName(2)} Witch`, 'cult_robes'),
        createFighter('chaos_helot', 'Ganger', ['autogun', 'fighting_knife'], pickName(3), 'cult_robes'),
        createFighter('chaos_helot', 'Ganger', ['autogun', 'stub_gun'], pickName(4), 'cult_robes'),
        createFighter('chaos_helot', 'Ganger', ['sawn_off', 'chaos_ritual_blade'], pickName(5), 'cult_robes'),
      ];
    case 'venators':
      return [
        createFighter('venators', 'Leader', ['boltgun', 'dueling_saber', 'frag_grenade'], 'Vance Locke', 'bounty_coat', 'human'),
        createFighter('venators', 'Champion', ['plasma_pistol', 'chainsword'], 'Gorak Horn-Taker', 'bounty_coat', 'beastman'),
        createFighter('venators', 'Specialist', ['sniper_long_las', 'stub_gun'], 'Pip Longshot', 'bounty_coat', 'ratling'),
        createFighter('venators', 'Ganger', ['venator_carbine', 'fighting_knife'], 'Bram Iron-Beard', 'bounty_coat', 'squat'),
        createFighter('venators', 'Ganger', ['combat_shotgun', 'fighting_knife'], 'Krag Slab-Shoulder', 'mesh', 'ogryn'),
      ];
    case 'outcasts':
      return [
        createFighter('outcasts', 'Leader', ['plasma_pistol', 'chainsword', 'frag_grenade'], 'Rags Iron-Jaw', 'mesh', undefined, undefined, 'survivor'),
        createFighter('outcasts', 'Champion', ['combat_shotgun', 'fighting_knife'], pickName(1), 'flak'),
        createFighter('outcasts', 'Champion', ['autogun', 'stub_gun'], pickName(2), 'flak'),
        createFighter('outcasts', 'Ganger', ['autogun', 'fighting_knife'], pickName(3), 'none'),
        createFighter('outcasts', 'Ganger', ['sawn_off', 'stub_gun'], pickName(4), 'none'),
        createFighter('outcasts', 'Ganger', ['laspistol', 'fighting_knife'], pickName(5), 'none'),
        createFighter('outcasts', 'Juve', ['stub_gun', 'fighting_knife'], pickName(6), 'none'),
      ];
  }
}

export function getDefaultGangName(houseId: HouseId): string {
  const map: Record<HouseId, string> = {
    escher: 'The Acid Vipers',
    goliath: 'Ironjaw Slagborn',
    vansaar: 'Tek-Cohort Aurelia',
    orlock: 'Rust Road Reavers',
    cawdor: 'The Cinder Choir',
    delaque: 'Whisper Syndicate',
    enforcers: 'Precinct 14 Subjugators',
    corpsegrinder: 'The Red Harvest',
    nomads: 'Silt-Walkers of Cinderak',
    squats: 'Jardlan Claim-Prospectors',
    spyrers: 'House Helmawr Hunt-Cadre',
    genestealer: 'Cult of the Sunken Wyrm',
    chaos_helot: 'Coven of the Eightfold Ash',
    venators: 'Iron-Warrant Syndicate',
    outcasts: 'The Sump-Rat Mob',
  };
  return map[houseId];
}
