import {
  AbhumanLineageId,
  ActiveBadzoneEvent,
  ActiveSubPlotState,
  AllianceCategory,
  BadzoneConditionId,
  BadzoneEventId,
  BruteVariantId,
  CampaignMode,
  ChaosPatronId,
  DramatisPersonaeId,
  Fighter,
  FighterRole,
  FighterStats,
  FighterVariantId,
  GangAlignment,
  GuildAllianceId,
  HouseId,
  OutcastArchetypeId,
  SkillId,
  SubPlotId,
  TacticsCardId,
  WargearId,
} from '../types/game';
import { ARMOR_CATALOG, WEAPON_CATALOG } from './weapons';

// ============================================================================
// 1. MERCHANT GUILD ALLIANCES (Book of Peril / Dominion Campaign)
// ============================================================================

export interface GuildAllianceDef {
  id: GuildAllianceId;
  category: AllianceCategory;
  name: string;
  shortName: string;
  epithet: string;
  preferredAlignment: GangAlignment | 'any';
  accentColor: string;
  campaignPerkTitle: string;
  campaignPerkDesc: string;
  battleBoonTitle: string;
  battleBoonDesc: string;
  testFailureDesc: string;
}

export const GUILD_ALLIANCES: Record<GuildAllianceId, GuildAllianceDef> = {
  // --- MERCHANT GUILDS ---
  water_guild: {
    id: 'water_guild',
    category: 'merchant_guild',
    name: 'Nautican Syphoning Delegation',
    shortName: 'Water Guild',
    epithet: 'Keepers of the Hive Aqueducts',
    preferredAlignment: 'law_abiding',
    accentColor: '#38bdf8',
    campaignPerkTitle: 'Purified Hydrants',
    campaignPerkDesc: 'Free field-med recovery for 1 fighter per cycle & -15 Cr off Bionics.',
    battleBoonTitle: 'Syphon Immunity',
    battleBoonDesc: 'Your fighters ignore Toxic Sump Gas checks and start with +1 Cool vs Blaze.',
    testFailureDesc: 'Guild demands 30 Cr water tithe or withdraws clean supply privileges.',
  },
  promethium_guild: {
    id: 'promethium_guild',
    category: 'merchant_guild',
    name: 'Pyromantic Conclave',
    shortName: 'Promethium Guild',
    epithet: 'Lords of the Fuel Conduits',
    preferredAlignment: 'any',
    accentColor: '#f97316',
    campaignPerkTitle: 'Refined Fuel Stock',
    campaignPerkDesc: '+20 Cr fuel stipend after every battle & 25% discount on Blaze weapons.',
    battleBoonTitle: 'High-Octane Mix',
    battleBoonDesc: 'Blaze & Template weapons gain +1 Strength; fuel barrels detonate with +1 Blast impact.',
    testFailureDesc: 'Guild demands 35 Cr fuel levy or cuts promethium ignition bonuses.',
  },
  corpse_guild: {
    id: 'corpse_guild',
    category: 'merchant_guild',
    name: 'Corpse Harvesting Party',
    shortName: 'Corpse Guild',
    epithet: 'Reclaimers of the Flesh-Vats',
    preferredAlignment: 'any',
    accentColor: '#ef4444',
    campaignPerkTitle: 'Reclamation Bounty',
    campaignPerkDesc: 'Earn +15 Cr per enemy fighter taken Out of Action during battle.',
    battleBoonTitle: 'Grisly Tithe',
    battleBoonDesc: '+1 to Coup de Grace XP and enemy fighters within 3 tiles suffer -1 Cool.',
    testFailureDesc: 'Harvesters claim 25 Cr flesh-tax or withhold reclamation payouts.',
  },
  slave_guild: {
    id: 'slave_guild',
    category: 'merchant_guild',
    name: 'Narco-Chains & Slaver Entourage',
    shortName: 'Slave Guild',
    epithet: 'Brokers of the Chain-Gangs',
    preferredAlignment: 'outlaw',
    accentColor: '#a855f7',
    campaignPerkTitle: 'Pit-Fighter Brokers',
    campaignPerkDesc: '+40 Cr bonus when capturing rival fighters & +10% capture odds.',
    battleBoonTitle: 'Shock-Stave Enforcers',
    battleBoonDesc: 'Melee Charge attacks gain +1 Hit and +10% chance to pin retreating foes.',
    testFailureDesc: 'Slavers demand 35 Cr tribute or revoke capture brokerage.',
  },
  coin_guild: {
    id: 'coin_guild',
    category: 'merchant_guild',
    name: 'Toll Collectors of the Mercator',
    shortName: 'Coin Guild',
    epithet: 'Bankers of the Underhive',
    preferredAlignment: 'law_abiding',
    accentColor: '#eab308',
    campaignPerkTitle: 'Mercator Credit Line',
    campaignPerkDesc: '+15% Trading Post discount & +1 to every Rare Trade Roll.',
    battleBoonTitle: 'Bribed Sentries',
    battleBoonDesc: '+1 Priority Roll every round and +20 Cr bonus when securing objectives.',
    testFailureDesc: 'Toll Collectors levy a 40 Cr audit fine or freeze your credit line.',
  },

  // --- CRIMINAL ORGANIZATIONS (Book of Judgement) ---
  cold_traders: {
    id: 'cold_traders',
    category: 'criminal_org',
    name: 'Cold Traders Smuggling Ring',
    shortName: 'Cold Traders',
    epithet: 'Void-Smugglers of Forbidden Xenos Tech',
    preferredAlignment: 'outlaw',
    accentColor: '#10b981',
    campaignPerkTitle: 'Illicit Black Market Pipeline',
    campaignPerkDesc: '+1 to Rare Trade Rolls & -20% Black Market contraband pricing.',
    battleBoonTitle: 'Smuggled Archeotech',
    battleBoonDesc: 'Ranged attacks gain +1 AP on natural 6s to Hit and +25 Cr per Loot Casket.',
    testFailureDesc: 'Smugglers demand 40 Cr hush-money or cut off off-world contraband.',
  },
  psi_syndica: {
    id: 'psi_syndica',
    category: 'criminal_org',
    name: 'The Psi-Syndica',
    shortName: 'Psi-Syndica',
    epithet: 'Cabal of Rogue Underhive Wyrds',
    preferredAlignment: 'outlaw',
    accentColor: '#8b5cf6',
    campaignPerkTitle: 'Wyrd Awakening',
    campaignPerkDesc: 'Unlocks Universal Wyrd Psyker Disciplines for your Leader in battle (+15 Cr warp-tithe on wins).',
    battleBoonTitle: 'Psychic Conduit',
    battleBoonDesc: 'Leader gains Universal Wyrd Powers & +1 bonus on all Willpower Wyrd checks.',
    testFailureDesc: 'Syndica seers demand 35 Cr psychic tribute or sever warp patronage.',
  },
  narco_lords: {
    id: 'narco_lords',
    category: 'criminal_org',
    name: 'Narco Lords Cartel',
    shortName: 'Narco Lords',
    epithet: 'Kingpins of Frenzon, Spook & Ghast',
    preferredAlignment: 'outlaw',
    accentColor: '#ec4899',
    campaignPerkTitle: 'Chem-Syndicate Kickbacks',
    campaignPerkDesc: '+30 Cr narcotics dividend after every battle & half-price Stimm-Slugs.',
    battleBoonTitle: 'Combat Frenzon Supply',
    battleBoonDesc: 'Leader and Champions start Round 1 with +1 Move and immune to Pinning.',
    testFailureDesc: 'Cartel enforcers demand 35 Cr cut or choke off stimm shipments.',
  },
  imperial_imposters: {
    id: 'imperial_imposters',
    category: 'criminal_org',
    name: 'Imperial Imposters Syndicate',
    shortName: 'Imperial Imposters',
    epithet: 'Master Forgers & Fake Administratum Officials',
    preferredAlignment: 'outlaw',
    accentColor: '#f59e0b',
    campaignPerkTitle: 'Forged Charters',
    campaignPerkDesc: 'Outlaw gangs avoid bounty penalties, gain +1 Reputation per win & +20 Cr skimmed taxes.',
    battleBoonTitle: 'Counterfeit Orders',
    battleBoonDesc: '+1 Priority Roll and enemy Bottle Tests suffer -1 Cool confusion.',
    testFailureDesc: 'Syndicate demands 30 Cr forgery fee or exposes your falsified writs.',
  },

  // --- NOBLE HOUSES (House of Chains / Iron / Artifice) ---
  house_greim: {
    id: 'house_greim',
    category: 'noble_house',
    name: 'Noble House Greim',
    shortName: 'House Greim',
    epithet: 'Aristocratic Military Patrons of the Spire',
    preferredAlignment: 'law_abiding',
    accentColor: '#60a5fa',
    campaignPerkTitle: 'Military Attaché Support',
    campaignPerkDesc: '+1 XP to every surviving fighter after battles & -15% cost on Carapace and Boltguns.',
    battleBoonTitle: 'Spire Tactical Drill',
    battleBoonDesc: 'All standing fighters gain +1 Hit when Aiming and +1 Cool on Bottle Tests.',
    testFailureDesc: 'House Greim demands 45 Cr martial indemnity or recalls their attaché.',
  },
  house_ulanti: {
    id: 'house_ulanti',
    category: 'noble_house',
    name: 'Noble House Ulanti',
    shortName: 'House Ulanti',
    epithet: 'Decadent Court of Mirror-Masks & Duelists',
    preferredAlignment: 'law_abiding',
    accentColor: '#f472b6',
    campaignPerkTitle: 'Spire Court Stipend',
    campaignPerkDesc: '+35 Cr aristocratic patronage on victories & +1 Reputation from high-society wagers.',
    battleBoonTitle: 'Duelist’s Poise',
    battleBoonDesc: 'Melee fighters gain +1 Weapon Skill on Charge & +1 Initiative on Spring Up.',
    testFailureDesc: 'Court advisors demand 40 Cr scandal fee or withdraw noble favor.',
  },
  house_koiron: {
    id: 'house_koiron',
    category: 'noble_house',
    name: 'Noble House Ko’iron',
    shortName: 'House Ko’iron',
    epithet: 'Ministorum Zealots of the Upper Spire',
    preferredAlignment: 'law_abiding',
    accentColor: '#facc15',
    campaignPerkTitle: 'Ecclesiarchal Tithe',
    campaignPerkDesc: 'Free injury treatment for 1 fighter per cycle & +20 Cr crusade alms.',
    battleBoonTitle: 'Righteous Fervor',
    battleBoonDesc: '+2 Cool against Bottle & Broken morale; Blaze weapons ignite on 3+.',
    testFailureDesc: 'Ministorum envoys demand 35 Cr penance tithe or revoke holy sanction.',
  },
  house_ran_lo: {
    id: 'house_ran_lo',
    category: 'noble_house',
    name: 'Noble House Ran Lo',
    shortName: 'House Ran Lo',
    epithet: 'Master Auditors of the Planetary Exchequer',
    preferredAlignment: 'law_abiding',
    accentColor: '#34d399',
    campaignPerkTitle: 'Exchequer Audit Grants',
    campaignPerkDesc: '+25 Cr guaranteed every battle (win or lose) & +15 Cr per controlled Territory/Racket.',
    battleBoonTitle: 'Precision Logistics',
    battleBoonDesc: '+1 to all Ammo & Reload checks and +15 Cr per objective secured.',
    testFailureDesc: 'Auditors assess a 45 Cr compliance surcharge or suspend stipends.',
  },
};

export const GUILD_ALLIANCE_LIST: GuildAllianceDef[] = Object.values(GUILD_ALLIANCES);

export function getAlliancesByCategory(category: AllianceCategory): GuildAllianceDef[] {
  return GUILD_ALLIANCE_LIST.filter((a) => a.category === category);
}

export const ALLIANCE_CATEGORY_META: Record<
  AllianceCategory,
  { label: string; shortLabel: string; subtitle: string }
> = {
  merchant_guild: {
    label: 'Merchant Guilds',
    shortLabel: 'Guilds',
    subtitle: 'Necromunda’s monopolistic trade cartels (Book of Peril).',
  },
  criminal_org: {
    label: 'Criminal Organizations',
    shortLabel: 'Criminal Orgs',
    subtitle: 'Underworld syndicates favoring Outlaw gangs (Book of Judgement).',
  },
  noble_house: {
    label: 'Noble Houses',
    shortLabel: 'Noble Houses',
    subtitle: 'Up-Hive Spire aristocrats backing Law-Abiding House gangs.',
  },
};

// ============================================================================
// 2. DRAMATIS PERSONAE (Iconic Hireable Underhive Legends)
// ============================================================================

export interface DramatisPersonaeDef {
  id: DramatisPersonaeId;
  name: string;
  epithet: string;
  contractCost: number;
  alignment: GangAlignment | 'any';
  houseStyle: HouseId;
  accentColor: string;
  summary: string;
  specialRuleName: string;
  specialRuleDesc: string;
  weapons: string[];
  armorId: string;
  wargear: Fighter['wargear'];
  skills: Fighter['skills'];
  stats: Fighter['stats'];
  barks: string[];
}

export const DRAMATIS_PERSONAE: Record<DramatisPersonaeId, DramatisPersonaeDef> = {
  kal_jerico: {
    id: 'kal_jerico',
    name: 'Kal Jerico',
    epithet: 'Scion of the Spire & Dashing Bounty Hunter',
    contractCost: 115,
    alignment: 'any',
    houseStyle: 'venators',
    accentColor: '#f59e0b',
    summary: 'Flamboyant Underhive folk hero armed with twin master-crafted laspistols and a Spire dueling saber.',
    specialRuleName: 'Devil’s Own Luck',
    specialRuleDesc: 'Once per battle ignores a failed save and springs up from Pinning automatically.',
    weapons: ['laspistol', 'dueling_saber', 'frag_grenade'],
    armorId: 'bounty_coat',
    wargear: ['photo_goggles'],
    skills: ['spring_up', 'hip_shooting', 'combat_master'],
    stats: { m: 4, ws: 2, bs: 2, s: 3, t: 3, w: 3, i: 2, a: 3, ld: 5, cl: 4, sv: 5 },
    barks: [
      'Smile for the bounty poster, darling!',
      'Kal Jerico does not miss — I merely add drama.',
      'Careful with the coat, this is genuine Spire silk!',
    ],
  },
  mad_donna: {
    id: 'mad_donna',
    name: 'Mad Donna Ulanti',
    epithet: 'Crimson Princess of the Underhive',
    contractCost: 110,
    alignment: 'outlaw',
    houseStyle: 'escher',
    accentColor: '#ec4899',
    summary: 'Unhinged noblewoman-turned-blade-queen tearing through foes with chainsword and plasma pistol.',
    specialRuleName: 'Psycho Noble',
    specialRuleDesc: 'Immune to Broken morale and gains +1 Attack when charging wounded foes.',
    weapons: ['plasma_pistol', 'chainsword', 'stiletto_knife'],
    armorId: 'mesh',
    wargear: ['stimm_slug'],
    skills: ['combat_master', 'nerves_of_steel', 'spring_up'],
    stats: { m: 4, ws: 2, bs: 3, s: 3, t: 3, w: 3, i: 2, a: 4, ld: 5, cl: 4, sv: 5 },
    barks: [
      'Let’s paint these bulkheads crimson!',
      'Run faster, little hive-rats!',
      'Daddy always said I had a sharp temper!',
    ],
  },
  krotos_hark: {
    id: 'krotos_hark',
    name: 'Krotos Hark',
    epithet: 'Ironclad Bounty Enforcer',
    contractCost: 130,
    alignment: 'law_abiding',
    houseStyle: 'enforcers',
    accentColor: '#3b82f6',
    summary: 'Towering former precinct veteran clad in carapace plate, laying down devastating Heavy Bolter fire.',
    specialRuleName: 'Walking Precinct',
    specialRuleDesc: 'Suspensor-stabilized Heavy Bolter fires after moving and dominates Overwatch corridors.',
    weapons: ['heavy_bolter', 'stub_gun', 'shock_stave'],
    armorId: 'carapace',
    wargear: ['suspensors', 'respirator'],
    skills: ['overwatch', 'true_grit', 'nerves_of_steel'],
    stats: { m: 3, ws: 3, bs: 2, s: 4, t: 4, w: 3, i: 4, a: 2, ld: 5, cl: 4, sv: 4 },
    barks: [
      'Bounty warrant verified. Opening fire.',
      'Hold the corridor. Heavy bolter cycling.',
      'Surrender is optional. Compliance is mandatory.',
    ],
  },
  yar_umbra: {
    id: 'yar_umbra',
    name: 'Yar Umbra',
    epithet: 'The Deserter Ghost of Sector 11',
    contractCost: 105,
    alignment: 'any',
    houseStyle: 'delaque',
    accentColor: '#14b8a6',
    summary: 'Silent sniper legend haunting elevated gantries with an Archeotek long-las and infra-optics.',
    specialRuleName: 'Phantom Marksman',
    specialRuleDesc: 'Infiltrates forward and gains +1 Hit from elevation or Pitch Black shadows.',
    weapons: ['sniper_long_las', 'fighting_knife', 'smoke_grenade'],
    armorId: 'mesh',
    wargear: ['photo_goggles', 'grapple_launcher'],
    skills: ['infiltrate', 'fast_shot', 'overwatch'],
    stats: { m: 3, ws: 3, bs: 2, s: 3, t: 3, w: 2, i: 2, a: 2, ld: 6, cl: 5, sv: 5 },
    barks: [
      'Windage zero. Target acquired.',
      'One pulse, one ghost.',
      'They never look up until it is too late.',
    ],
  },
  gor_half_horn: {
    id: 'gor_half_horn',
    name: 'Gor Half-Horn',
    epithet: 'Abhuman Beastman Bounty Hunter',
    contractCost: 120,
    alignment: 'any',
    houseStyle: 'goliath',
    accentColor: '#d97706',
    summary: 'Ferocious sanctioned abhuman tracker armed with a chainsword and plasma pistol who shrugs off blows.',
    specialRuleName: 'Abhuman Fury',
    specialRuleDesc: 'Toughness 4, True Grit damage reduction, and terrifying close-combat momentum.',
    weapons: ['plasma_pistol', 'chainsword', 'frag_grenade'],
    armorId: 'bounty_coat',
    wargear: ['respirator'],
    skills: ['true_grit', 'combat_master', 'nerves_of_steel'],
    stats: { m: 3, ws: 2, bs: 3, s: 4, t: 4, w: 3, i: 3, a: 3, ld: 6, cl: 4, sv: 5 },
    barks: [
      'I smell blood and guild coin!',
      'Horn and chain — nobody escapes Gor!',
      'Bring them in alive? No promises.',
    ],
  },
  eyros_slagmyst: {
    id: 'eyros_slagmyst',
    name: 'Eyros Slagmyst',
    epithet: 'The Sump-Scarred Wanderer',
    contractCost: 95,
    alignment: 'outlaw',
    houseStyle: 'nomads',
    accentColor: '#22c55e',
    summary: 'Chem-mutated outlaw bounty hunter wielding a sump chem-thrower and laughing through toxic gas.',
    specialRuleName: 'Sump-Born Regeneration',
    specialRuleDesc: 'Immune to Toxic Sump Gas and Acid Rain; deadly short-range chem template specialist.',
    weapons: ['chem_thrower', 'fighting_knife', 'choke_gas_grenade'],
    armorId: 'hazard_suit',
    wargear: ['respirator', 'stimm_slug'],
    skills: ['infiltrate', 'true_grit'],
    stats: { m: 3, ws: 3, bs: 3, s: 3, t: 4, w: 3, i: 3, a: 2, ld: 6, cl: 5, sv: 5 },
    barks: [
      'Breathe deep — the sump remembers!',
      'Toxins only make me faster.',
      'Melt their armor to slag!',
    ],
  },
  scabs: {
    id: 'scabs',
    name: 'Scabs',
    epithet: 'Kal Jerico’s Half-Rat Underhive Sidekick',
    contractCost: 75,
    alignment: 'any',
    houseStyle: 'outcasts',
    accentColor: '#eab308',
    summary: 'Wiry mutant-ratling scavenger armed with a stub gun, autopistol, and uncanny survival instincts.',
    specialRuleName: 'Slippery Scavenger',
    specialRuleDesc: 'Evade & Dodge expert who loots caskets for +25 Cr extra salvage and slips past enemy shots.',
    weapons: ['autopistol', 'stub_gun', 'fighting_knife'],
    armorId: 'flak',
    wargear: ['blindsnake_pouch', 'cameleoline_cloak'],
    skills: ['evade', 'dodge', 'underhive_scavenger_king'],
    stats: { m: 4, ws: 4, bs: 3, s: 2, t: 3, w: 2, i: 2, a: 2, ld: 7, cl: 6, sv: 6 },
    barks: [
      'Hold on Kal, I found a shiny one!',
      'You can’t shoot what you can’t catch!',
      'Check their pockets after they drop!',
    ],
  },
  belladonna: {
    id: 'belladonna',
    name: 'Belladonna',
    epithet: 'Noble-Born Escher Duelist',
    contractCost: 120,
    alignment: 'law_abiding',
    houseStyle: 'escher',
    accentColor: '#f472b6',
    summary: 'High-born mercenary blade-mistress weaving through firefights with power axe and needle pistol.',
    specialRuleName: 'Spire Blade-Master',
    specialRuleDesc: 'Built-in Step Aside & Parry duelist with lethal Close Combat elegance and High-Born poise.',
    weapons: ['power_axe', 'needle_pistol', 'photon_flash_grenade'],
    armorId: 'light_carapace',
    wargear: ['conversion_field', 'bio_booster'],
    skills: ['finesse_combat_virtuoso', 'step_aside', 'spring_up'],
    stats: { m: 4, ws: 2, bs: 3, s: 3, t: 3, w: 3, i: 2, a: 3, ld: 5, cl: 5, sv: 4 },
    barks: [
      'A pity to ruin good silk with sump blood.',
      'En garde, underhive scum!',
      'Precision separates nobles from rabble.',
    ],
  },
  baertrum_arturos: {
    id: 'baertrum_arturos',
    name: 'Baertrum Arturos III',
    epithet: 'Archeotek Bounty Hunter of the Spire',
    contractCost: 135,
    alignment: 'law_abiding',
    houseStyle: 'vansaar',
    accentColor: '#22d3ee',
    summary: 'Cybernetic aristocrat hunting high-value targets with an overcharged plasma pistol and power sword.',
    specialRuleName: 'Master Weaponsmith',
    specialRuleDesc: 'Ignores Unstable overheat and Scarce reload limits; Ballistics Expert with thermal optics.',
    weapons: ['plasma_gun', 'power_sword', 'photon_flash_grenade'],
    armorId: 'bodiglove',
    wargear: ['refractor_field', 'photo_goggles'],
    skills: ['tech_weaponsmith', 'ballistics_expert', 'marksman'],
    stats: { m: 3, ws: 3, bs: 2, s: 3, t: 3, w: 3, i: 3, a: 2, ld: 5, cl: 5, sv: 4 },
    barks: [
      'Telemetry locked. Calculating kill probability.',
      'Archeotek superiority proven once again.',
      'Your primitive slugs cannot pierce my field.',
    ],
  },
  slate_merdena: {
    id: 'slate_merdena',
    name: 'Slate Merdena',
    epithet: 'Iron Road Legend & Cyber-Mastiff Handler',
    contractCost: 125,
    alignment: 'law_abiding',
    houseStyle: 'orlock',
    accentColor: '#f59e0b',
    summary: 'Hard-bitten House Orlock road veteran leading from the front with combat shotgun, power hammer, and Macula.',
    specialRuleName: 'Road Captain’s Grit',
    specialRuleDesc: 'Inspires nearby allies (+2 Cool), carries a Power Hammer, and refuses to yield under fire.',
    weapons: ['combat_shotgun', 'power_hammer', 'frag_grenade'],
    armorId: 'light_carapace',
    wargear: ['ammo_belt', 'medicae_kit'],
    skills: ['iron_will_skill', 'bravado_big_brother', 'true_grit'],
    stats: { m: 3, ws: 3, bs: 3, s: 4, t: 4, w: 3, i: 3, a: 3, ld: 4, cl: 4, sv: 4 },
    barks: [
      'House Orlock holds this road — move or get flattened!',
      'Sic ’em, Macula!',
      'Iron never bends, and neither do we.',
    ],
  },
  thaetos_23_2: {
    id: 'thaetos_23_2',
    name: 'Thaetos 23-2',
    epithet: 'Unsanctioned Wyrd Bounty Hunter',
    contractCost: 125,
    alignment: 'outlaw',
    houseStyle: 'delaque',
    accentColor: '#a855f7',
    summary: 'Enigmatic rogue psyker who channels all 6 Universal Wyrd Disciplines and wields a Force Stave.',
    specialRuleName: 'Omniscient Wyrd',
    specialRuleDesc: 'Unlocks ALL 36 Universal Wyrd Powers in battle with +1 Willpower bonus and Force Stave mastery.',
    weapons: ['force_stave', 'laspistol', 'smoke_grenade'],
    armorId: 'mesh',
    wargear: ['displacer_field', 'photo_goggles'],
    skills: ['infiltrate', 'nerves_of_steel', 'evade'],
    stats: { m: 3, ws: 3, bs: 3, s: 3, t: 3, w: 3, i: 2, a: 2, ld: 4, cl: 5, sv: 5 },
    barks: [
      'I foresaw your death three cycles ago.',
      'Your mind is an open doorway.',
      'Reality bends to those who dare see.',
    ],
  },
  grendl_grendlsen: {
    id: 'grendl_grendlsen',
    name: 'Grendl Grendlsen',
    epithet: 'Ironhead Squat Bounty Legend',
    contractCost: 135,
    alignment: 'any',
    houseStyle: 'squats',
    accentColor: '#fbbf24',
    summary: 'Grizzled Squat mercenary packing an Ironhead Boltgun, Heavy Power Hammer, and ancestral stubbornness.',
    specialRuleName: 'Unbreakable Kyn',
    specialRuleDesc: 'Immune to Knockback, True Grit damage reduction, and Bulging Biceps heavy weapon mastery.',
    weapons: ['ironhead_boltgun', 'power_hammer', 'melta_bomb'],
    armorId: 'squat_carapace',
    wargear: ['armored_undersuit', 'ammo_belt'],
    skills: ['true_grit', 'bulging_biceps', 'wisdom_dependable_like_kin'],
    stats: { m: 2, ws: 3, bs: 2, s: 4, t: 4, w: 3, i: 4, a: 3, ld: 5, cl: 4, sv: 4 },
    barks: [
      'Another grudge settled in bolter brass!',
      'Hit me harder — I barely felt that!',
      'Pay in gold or pay in teeth.',
    ],
  },
};

export const DRAMATIS_LIST: DramatisPersonaeDef[] = Object.values(DRAMATIS_PERSONAE);

export function createDramatisFighter(id: DramatisPersonaeId): Fighter {
  const def = DRAMATIS_PERSONAE[id];
  const armor = ARMOR_CATALOG[def.armorId] || ARMOR_CATALOG.mesh;
  const weaponsCost = def.weapons.reduce((sum, wid) => sum + (WEAPON_CATALOG[wid]?.cost ?? 0), 0);
  return {
    id: `dramatis_${id}_${Date.now()}`,
    name: def.name,
    role: 'Champion',
    houseId: def.houseStyle,
    cost: def.contractCost + Math.round(weaponsCost * 0.25) + Math.round(armor.cost * 0.25),
    stats: { ...def.stats },
    weapons: [...def.weapons],
    armorId: def.armorId,
    wargear: def.wargear ? [...def.wargear] : [],
    isMercenary: true,
    dramatisId: id,
    legendaryName: id === 'kal_jerico' ? 'lucky' : undefined,
    xp: 4,
    advances: 1,
    kills: 0,
    injuries: [],
    inRecovery: false,
    skills: [...def.skills],
  };
}

// ============================================================================
// 3. PRE-BATTLE SUB-PLOTS (Secret Objectives Tracked Live in Skirmish)
// ============================================================================

export interface SubPlotDef {
  id: SubPlotId;
  name: string;
  category: 'Combat' | 'Tactical' | 'Cunning' | 'Plunder';
  target: number;
  summary: string;
  rewardCredits: number;
  rewardRep: number;
  rewardXp: number;
  rewardSummary: string;
}

export const SUB_PLOTS: Record<SubPlotId, SubPlotDef> = {
  assassinate_officer: {
    id: 'assassinate_officer',
    name: 'Assassinate the Officer',
    category: 'Combat',
    target: 1,
    summary: 'Take the enemy Leader or a Champion Out of Action during the battle.',
    rewardCredits: 45,
    rewardRep: 2,
    rewardXp: 2,
    rewardSummary: '+45 Cr · +2 Rep · +2 XP',
  },
  hold_high_ground: {
    id: 'hold_high_ground',
    name: 'Hold the High Ground',
    category: 'Tactical',
    target: 2,
    summary: 'End 2 separate rounds with at least one standing fighter on elevated gantries (Elevation 1+).',
    rewardCredits: 35,
    rewardRep: 1,
    rewardXp: 1,
    rewardSummary: '+35 Cr · +1 Rep · +1 XP',
  },
  loot_and_pillage: {
    id: 'loot_and_pillage',
    name: 'Loot & Pillage',
    category: 'Plunder',
    target: 1,
    summary: 'Open a Loot Casket or secure an Objective Beacon during the skirmish.',
    rewardCredits: 50,
    rewardRep: 1,
    rewardXp: 1,
    rewardSummary: '+50 Cr · +1 Rep',
  },
  no_mercy: {
    id: 'no_mercy',
    name: 'No Mercy',
    category: 'Combat',
    target: 2,
    summary: 'Take at least 2 enemy fighters Out of Action before the skirmish ends.',
    rewardCredits: 40,
    rewardRep: 2,
    rewardXp: 1,
    rewardSummary: '+40 Cr · +2 Rep · +1 XP',
  },
  blood_feud: {
    id: 'blood_feud',
    name: 'Blood Feud',
    category: 'Combat',
    target: 1,
    summary: 'Score at least 1 close-combat Melee or Coup de Grace takedown.',
    rewardCredits: 35,
    rewardRep: 2,
    rewardXp: 2,
    rewardSummary: '+35 Cr · +2 Rep · +2 XP',
  },
  sabotage_supply: {
    id: 'sabotage_supply',
    name: 'Sabotage the Supply',
    category: 'Cunning',
    target: 1,
    summary: 'Detonate a Volatile Fuel Barrel, damage a Generator, or seal/breach a Bulkhead Door.',
    rewardCredits: 40,
    rewardRep: 1,
    rewardXp: 1,
    rewardSummary: '+40 Cr · +1 Rep',
  },
  first_blood: {
    id: 'first_blood',
    name: 'First Blood',
    category: 'Combat',
    target: 1,
    summary: 'Inflict the first Out of Action takedown of the battle before the rival gang does.',
    rewardCredits: 30,
    rewardRep: 2,
    rewardXp: 1,
    rewardSummary: '+30 Cr · +2 Rep · +1 XP',
  },
  stealth_strike: {
    id: 'stealth_strike',
    name: 'Stealth Strike',
    category: 'Cunning',
    target: 2,
    summary: 'Land 2 ranged hits while shooting from Cover or Smoke concealment.',
    rewardCredits: 35,
    rewardRep: 1,
    rewardXp: 2,
    rewardSummary: '+35 Cr · +1 Rep · +2 XP',
  },
  trial_by_fire: {
    id: 'trial_by_fire',
    name: 'Trial by Fire',
    category: 'Tactical',
    target: 1,
    summary: 'Have a Juve, Prospect, or Ganger inflict at least 1 wound on an enemy fighter.',
    rewardCredits: 25,
    rewardRep: 1,
    rewardXp: 3,
    rewardSummary: '+25 Cr · +1 Rep · +3 XP',
  },
  stand_your_ground: {
    id: 'stand_your_ground',
    name: 'Stand Your Ground',
    category: 'Tactical',
    target: 3,
    summary: 'Reach Round 3 without bottling out.',
    rewardCredits: 35,
    rewardRep: 2,
    rewardXp: 1,
    rewardSummary: '+35 Cr · +2 Rep',
  },
  bounty_hunt: {
    id: 'bounty_hunt',
    name: 'Bounty Hunt',
    category: 'Plunder',
    target: 3,
    summary: 'Deal 3 total wounds across enemy fighters during the match.',
    rewardCredits: 45,
    rewardRep: 1,
    rewardXp: 1,
    rewardSummary: '+45 Cr · +1 Rep',
  },
  relic_recovery: {
    id: 'relic_recovery',
    name: 'Relic Recovery',
    category: 'Plunder',
    target: 1,
    summary: 'Play a Tactics Card or trigger a House/Wyrd power during the skirmish and win or survive 3 rounds.',
    rewardCredits: 40,
    rewardRep: 2,
    rewardXp: 1,
    rewardSummary: '+40 Cr · +2 Rep',
  },
};

export const SUB_PLOT_LIST: SubPlotDef[] = Object.values(SUB_PLOTS);

export function createActiveSubPlot(id: SubPlotId): ActiveSubPlotState {
  const def = SUB_PLOTS[id];
  return {
    id,
    progress: 0,
    target: def.target,
    completed: false,
  };
}

export function drawSubPlotOptions(seed?: number, count = 3): SubPlotDef[] {
  const pool = [...SUB_PLOT_LIST];
  const picked: SubPlotDef[] = [];
  let s = seed ?? Date.now();
  for (let i = 0; i < count && pool.length > 0; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const idx = s % pool.length;
    picked.push(pool.splice(idx, 1)[0]);
  }
  return picked;
}

// ============================================================================
// 4. BADZONE SECTOR CONDITIONS & 2D6 LIVE ROUND EVENTS
// ============================================================================

export interface BadzoneConditionDef {
  id: BadzoneConditionId;
  name: string;
  shortTag: string;
  accentColor: string;
  summary: string;
  tabletopRule: string;
}

export const BADZONE_CONDITIONS: Record<BadzoneConditionId, BadzoneConditionDef> = {
  standard: {
    id: 'standard',
    name: 'Stable Underhive Dome',
    shortTag: 'Stable',
    accentColor: '#94a3b8',
    summary: 'Normal industrial lighting and footing with occasional Badzone round hazards.',
    tabletopRule: 'Standard 2D6 Badzone Event roll from Round 2 onward.',
  },
  pitch_black: {
    id: 'pitch_black',
    name: 'Pitch Black Outage',
    shortTag: 'Pitch Black',
    accentColor: '#6366f1',
    summary: 'Dome lumen-grids have failed. Emergency beacons cast stark crimson pools.',
    tabletopRule: 'Visibility capped at 6" (3 tiles) unless wearing Photo-Goggles or targeting revealed/burning foes.',
  },
  toxic_sump: {
    id: 'toxic_sump',
    name: 'Toxic Sump Drift',
    shortTag: 'Toxic Gas',
    accentColor: '#22c55e',
    summary: 'Drifting clouds of corrosive chemical mist rise from open drainage grates.',
    tabletopRule: 'Starts with 2 drifting 3D Toxic Gas Clouds; unprotected fighters inside test Toughness or take a Flesh Wound.',
  },
  hive_quake: {
    id: 'hive_quake',
    name: 'Unstable Hive Strata',
    shortTag: 'Hive Quake',
    accentColor: '#f59e0b',
    summary: 'Structural groans shake the dome foundations; fragile gantries buckle under fire.',
    tabletopRule: 'Heightened Hive Quake tremors shake the 3D arena, risking Initiative Pinning on elevation 1+.',
  },
  acid_rain: {
    id: 'acid_rain',
    name: 'Acid Rain & Rad-Leak',
    shortTag: 'Acid Rain',
    accentColor: '#84cc16',
    summary: 'Corrosive condensate pours from cracked upper-hive condensers.',
    tabletopRule: 'Exposed fighters outside Full Cover suffer -1 Armor Save against ranged attacks while rain falls.',
  },
  ripperjack_nest: {
    id: 'ripperjack_nest',
    name: 'Ripperjack Nesting Dome',
    shortTag: 'Swarm Nest',
    accentColor: '#ef4444',
    summary: 'Leathery sump-predators roost along darkened struts and ambush isolated gangers.',
    tabletopRule: 'Spawns animated 3D Ripperjack Swarms that stalk the nearest exposed fighter each round.',
  },
};

export const BADZONE_CONDITION_LIST: BadzoneConditionDef[] = Object.values(BADZONE_CONDITIONS);

export function rollBadzoneRoundEvent(
  round: number,
  condition: BadzoneConditionId = 'standard'
): ActiveBadzoneEvent {
  const d1 = Math.floor(Math.random() * 6) + 1;
  const d2 = Math.floor(Math.random() * 6) + 1;
  let roll = d1 + d2;

  // Bias subtly toward the sector's signature hazard while keeping full 2D6 unpredictability
  if (condition === 'hive_quake' && roll >= 6 && roll <= 8) roll = 7;
  if (condition === 'toxic_sump' && roll >= 5 && roll <= 6) roll = 5;
  if (condition === 'acid_rain' && roll >= 8 && roll <= 9) roll = 9;
  if (condition === 'ripperjack_nest' && roll >= 9 && roll <= 10) roll = 10;

  let id: BadzoneEventId = 'calm';
  let name = 'Lull in the Dome';
  let summary = 'Ventilation fans groan back to life — no new Badzone hazard this round.';

  if (roll <= 3) {
    id = 'power_outage';
    name = 'Lumen Grid Failure (Pitch Black)';
    summary = 'Power shorts across the dome! Pitch Black engaged — LOS capped to 6" without Photo-Goggles.';
  } else if (roll <= 5) {
    id = 'sump_gas_drift';
    name = 'Toxic Sump Gas Drift';
    summary = 'Glowing green sump fumes billow across the sector — unprotected fighters test Toughness or take a Flesh Wound.';
  } else if (roll === 7) {
    id = 'hive_quake';
    name = 'Hive Quake Tremor';
    summary = 'The dome shudders violently! Fighters on elevated gantries test Initiative or fall Pinned; fragile walkways crack.';
  } else if (roll === 8 || roll === 9) {
    id = 'acid_rain';
    name = 'Corrosive Acid Rain';
    summary = 'Seeping condenser acid pours across the arena — fighters outside Full Cover suffer -1 Armor Save this round.';
  } else if (roll === 10 || roll === 11) {
    id = 'ripperjack_swarm';
    name = 'Ripperjack Swarm Ambush';
    summary = 'A screeching Ripperjack swarm descends from the rafters and lunges toward the nearest exposed fighter!';
  } else if (roll === 12) {
    id = 'promethium_leak';
    name = 'Faulty Promethium Pipe Burst';
    summary = 'A ruptured fuel line ignites near the center — nearby fighters must evade Blaze ignition!';
  }

  return {
    id,
    roll,
    name,
    summary,
    roundTriggered: round,
  };
}

// ============================================================================
// 5. CHAOS HELOT CULT PATRONS & VENATOR HOUSE LEGACIES
// ============================================================================

export interface ChaosPatronDef {
  id: ChaosPatronId;
  name: string;
  epithet: string;
  accentColor: string;
  boonTitle: string;
  boonDesc: string;
  ritualBonusDesc: string;
}

export const CHAOS_PATRONS: Record<ChaosPatronId, ChaosPatronDef> = {
  khorne: {
    id: 'khorne',
    name: 'Khorne',
    epithet: 'Lord of Skulls',
    accentColor: '#dc2626',
    boonTitle: 'Blood-Frenzied Charge',
    boonDesc: '+1 Melee Strength and +1 Attack on Charge while Dark Ritual holds.',
    ritualBonusDesc: 'Ritual 7+: Unstoppable melee carnage; roll of 2 risks mutating a Cultist into a Chaos Spawn.',
  },
  nurgle: {
    id: 'nurgle',
    name: 'Nurgle',
    epithet: 'Plague Father',
    accentColor: '#65a30d',
    boonTitle: 'Bloated Resilience',
    boonDesc: 'Immune to Toxic Sump Gas & +1 Injury survival resilience.',
    ritualBonusDesc: 'Ritual 7+: Shrugs off gas and serious injuries; roll of 2 risks Chaos Spawn mutation.',
  },
  tzeentch: {
    id: 'tzeentch',
    name: 'Tzeentch',
    epithet: 'Architect of Fate',
    accentColor: '#38bdf8',
    boonTitle: 'Warp-Touched Aim',
    boonDesc: '+1 Hit on Wyrd Powers & +1 Save vs ranged fire from shimmering warp-wards.',
    ritualBonusDesc: 'Ritual 7+: Empowered Cult Witch & warp-warded cultists; roll of 2 risks Chaos Spawn.',
  },
  slaanesh: {
    id: 'slaanesh',
    name: 'Slaanesh',
    epithet: 'Dark Prince',
    accentColor: '#e879f9',
    boonTitle: 'Quicksilver Excess',
    boonDesc: '+1 Priority Roll and +1 Move agility on activation.',
    ritualBonusDesc: 'Ritual 7+: Blinding strike speed; roll of 2 risks Chaos Spawn mutation.',
  },
};

export const CHAOS_PATRON_LIST: ChaosPatronDef[] = Object.values(CHAOS_PATRONS);

export interface VenatorLegacyDef {
  houseId: HouseId;
  name: string;
  shortTag: string;
  bonusDesc: string;
}

export const VENATOR_LEGACIES: VenatorLegacyDef[] = [
  { houseId: 'orlock', name: 'Iron Road Legacy (Orlock)', shortTag: 'Orlock', bonusDesc: '+2 Cool on Bottle & Pinning checks.' },
  { houseId: 'escher', name: 'Chem-Blade Legacy (Escher)', shortTag: 'Escher', bonusDesc: '+1 Initiative & Toxin lethality.' },
  { houseId: 'goliath', name: 'Furnace-Born Legacy (Goliath)', shortTag: 'Goliath', bonusDesc: '+1 Injury survival & Concussion immunity.' },
  { houseId: 'vansaar', name: 'Archeotek Legacy (Van Saar)', shortTag: 'Van Saar', bonusDesc: '+2 Hit when Aiming & +1 Ammo reload.' },
  { houseId: 'delaque', name: 'Shadow-Spy Legacy (Delaque)', shortTag: 'Delaque', bonusDesc: 'Enemies suffer -1 Hit shooting you in Cover.' },
  { houseId: 'squats', name: 'Ironhead Legacy (Squats)', shortTag: 'Squats', bonusDesc: 'Knockback immunity & may re-roll Rapid Fire dice that show only 1 hit.' },
];

// ============================================================================
// 6. HOUSE SIGNATURE TACTICS CARD MAPPING
// ============================================================================

export const HOUSE_SIGNATURE_CARD: Record<HouseId, TacticsCardId> = {
  escher: 'escher_chems_of_war',
  goliath: 'goliath_adrenaline_surge',
  vansaar: 'vansaar_overcharged_capacitors',
  orlock: 'orlock_grit_and_iron',
  cawdor: 'cawdor_path_of_the_doomed',
  delaque: 'delaque_lights_out',
  enforcers: 'enforcers_breach_and_clear',
  corpsegrinder: 'corpsegrinder_bloodlust_frenzy',
  nomads: 'nomads_dust_veil',
  squats: 'squats_grudge_settled',
  spyrers: 'spyrers_apex_ambush',
  genestealer: 'genestealer_lurking_horror',
  chaos_helot: 'chaos_dark_benediction',
  venators: 'venators_dead_or_alive',
  outcasts: 'outcasts_scum_swarm',
};

// ============================================================================
// 7. VENATOR ABHUMAN LINEAGES (Apocrypha Necromunda: Venator Gangs)
// ============================================================================

export interface AbhumanLineageDef {
  id: AbhumanLineageId;
  name: string;
  shortLabel: string;
  costDelta: number;
  traitName: string;
  traitSummary: string;
  statSummary: string;
  description: string;
  namePool: string[];
}

export const ABHUMAN_LINEAGES: Record<AbhumanLineageId, AbhumanLineageDef> = {
  human: {
    id: 'human',
    name: 'Human Hunter',
    shortLabel: 'Human',
    costDelta: 0,
    traitName: 'Adaptable Outlaw',
    traitSummary: 'Balanced stats with no credit surcharge.',
    statSummary: 'Standard Venator profile',
    description: 'Versatile underhive bounty hunters, hive-noble exiles, and disgraced watchmen.',
    namePool: ['Vance', 'Jarek', 'Kora', 'Balthazar', 'Rook', 'Maren', 'Stryker', 'Locke'],
  },
  beastman: {
    id: 'beastman',
    name: 'Beastman Hunter',
    shortLabel: 'Beastman',
    costDelta: 20,
    traitName: 'Horns & Feral Charge',
    traitSummary: '+1 Attack and Knockback when charging into melee.',
    statSummary: '+1 S, +1 T (min 4), -1 BS (max 5+), +1 Cool',
    description: 'Sanctioned horned abhuman trackers prized for ferocious close-quarters shock assaults.',
    namePool: ['Gorak', 'Khorg', 'Bramhor', 'Vrax', 'Horgun', 'Tusk', 'Morgh', 'Drakhorn'],
  },
  ogryn: {
    id: 'ogryn',
    name: 'Ogryn Heavy',
    shortLabel: 'Ogryn',
    costDelta: 65,
    traitName: 'Loyal Giant',
    traitSummary: 'Knockback immune, +1 melee damage on Charge, ignores Unwieldy recoil.',
    statSummary: 'S5+, T5+, +1 W (min 3), BS 5+',
    description: 'Towering gene-dense abhuman powerhouses who anchor firefights and shatter barricades.',
    namePool: ['Krag', 'Nork', 'Brog', 'Thud', 'Grug', 'Slab', 'Mogg', 'Brunt'],
  },
  squat: {
    id: 'squat',
    name: 'Squat Prospector',
    shortLabel: 'Squat',
    costDelta: 25,
    traitName: 'Stout & Steadfast',
    traitSummary: 'Knockback immune, +1 Rapid Fire hit bonus, resilient weapon handling.',
    statSummary: '-1 M (min 2), +1 T (min 4), +1 Cool',
    description: 'Stocky abhuman exiles from the Ironhead Charter Clans with iron nerves and heavy firepower.',
    namePool: ['Bram', 'Thrain', 'Orrik', 'Dvalin', 'Kraggi', 'Haldor', 'Grom', 'Vorn'],
  },
  ratling: {
    id: 'ratling',
    name: 'Ratling Marksman',
    shortLabel: 'Ratling',
    costDelta: -10,
    traitName: "Sniper's Nest & Slippery",
    traitSummary: '+1 Hit at Long Range, ignores Half Cover when Aiming, +1 Cover Save.',
    statSummary: '+1 BS (min 2+), -1 S (min 2), -1 T (min 2)',
    description: 'Compact, eagle-eyed abhuman sharpshooters who vanish into ruined gantries and pick off leaders.',
    namePool: ['Pip', 'Toby', 'Bramble', 'Crumb', 'Fenn', 'Nibbs', 'Lark', 'Milo'],
  },
};

export const ABHUMAN_LINEAGE_LIST: AbhumanLineageDef[] = [
  ABHUMAN_LINEAGES.human,
  ABHUMAN_LINEAGES.beastman,
  ABHUMAN_LINEAGES.ogryn,
  ABHUMAN_LINEAGES.squat,
  ABHUMAN_LINEAGES.ratling,
];

export function getAbhumanLineageCostDelta(
  lineage: AbhumanLineageId | undefined,
  role?: FighterRole
): number {
  if (!lineage || lineage === 'human') return 0;
  // Venator Brutes already have Ogryn Bodyguard base cost/stats built in.
  if (role === 'Brute' && lineage === 'ogryn') return 0;
  return ABHUMAN_LINEAGES[lineage]?.costDelta ?? 0;
}

export function applyAbhumanLineageStats(
  baseStats: FighterStats,
  lineage: AbhumanLineageId | undefined,
  role?: FighterRole
): FighterStats {
  const s = { ...baseStats };
  if (!lineage || lineage === 'human') return s;

  switch (lineage) {
    case 'beastman':
      return {
        ...s,
        s: Math.min(6, s.s + 1),
        t: Math.min(6, Math.max(4, s.t + 1)),
        bs: Math.min(5, s.bs + 1),
        cl: Math.max(4, s.cl - 1),
      };
    case 'ogryn':
      if (role === 'Brute') {
        return {
          ...s,
          s: Math.max(5, s.s),
          t: Math.max(5, s.t),
          w: Math.max(3, s.w),
          bs: Math.max(5, s.bs),
        };
      }
      return {
        ...s,
        s: Math.min(6, Math.max(5, s.s + 2)),
        t: Math.min(6, Math.max(5, s.t + 2)),
        w: Math.min(5, Math.max(3, s.w + 1)),
        bs: Math.max(5, s.bs),
        i: Math.min(5, s.i + 1),
      };
    case 'squat':
      return {
        ...s,
        m: Math.max(2, s.m - 1),
        t: Math.min(6, Math.max(4, s.t + 1)),
        cl: Math.max(4, s.cl - 1),
        ld: Math.max(4, s.ld - 1),
      };
    case 'ratling':
      return {
        ...s,
        bs: Math.max(2, s.bs - 1),
        s: Math.max(2, s.s - 1),
        t: Math.max(2, s.t - 1),
        i: Math.max(2, s.i - 1),
      };
    default:
      return s;
  }
}

export function pickAbhumanName(lineage: AbhumanLineageId | undefined): string {
  const def = ABHUMAN_LINEAGES[lineage || 'human'] || ABHUMAN_LINEAGES.human;
  return def.namePool[Math.floor(Math.random() * def.namePool.length)];
}

// ============================================================================
// 8. UNDERHIVE OUTCASTS — ELEVATED LEADER ARCHETYPES (Book of the Outcast)
// ============================================================================

export interface OutcastArchetypeDef {
  id: OutcastArchetypeId;
  name: string;
  shortLabel: string;
  accentColor: string;
  traitName: string;
  summary: string;
  battleEffect: string;
  statNote: string;
}

export const OUTCAST_ARCHETYPES: Record<OutcastArchetypeId, OutcastArchetypeDef> = {
  survivor: {
    id: 'survivor',
    name: 'Iron Survivor',
    shortLabel: 'Survivor',
    accentColor: '#f59e0b',
    traitName: 'Unkillable Scavenger',
    summary: 'Hardened underhive veteran scarred by a dozen dome collapses and ambush alleys.',
    battleEffect: '+1 Max Wound, +1 Injury survival, and ignores the first Flesh Wound each battle.',
    statNote: '+1 W · Injury Resilience',
  },
  gunslinger: {
    id: 'gunslinger',
    name: 'Twin-Iron Gunslinger',
    shortLabel: 'Gunslinger',
    accentColor: '#ef4444',
    traitName: 'Quick-Draw Barrage',
    summary: 'Lightning-fast desperado firing twin stubbers and pistols from the hip.',
    battleEffect: '+1 to Hit with Pistols & Sidearms, plus Rapid Fire surges trigger on 3+.',
    statNote: '+1 Pistol Hit · 3+ Rapid Fire',
  },
  mastermind: {
    id: 'mastermind',
    name: 'Syndicate Mastermind',
    shortLabel: 'Mastermind',
    accentColor: '#38bdf8',
    traitName: 'Underhive Fixer',
    summary: 'Calculating racket boss orchestrating Hive Scum mobs and bribed informants.',
    battleEffect: '+1 Priority Roll every round, 4-tile Group Activation range, and +20 Cr post-battle skim.',
    statNote: '+1 Priority · 4-Tile Group Act',
  },
  wyrd: {
    id: 'wyrd',
    name: 'Unsanctioned Wyrd',
    shortLabel: 'Wyrd',
    accentColor: '#a855f7',
    traitName: 'Rogue Psyker Conduit',
    summary: 'Hunted warp-touched outcast channeling all 6 Universal Wyrd Disciplines.',
    battleEffect: 'Unlocks all Universal Wyrd Disciplines in battle with +1 Willpower cast bonus.',
    statNote: 'Full 6-Discipline Wyrd',
  },
};

export const OUTCAST_ARCHETYPE_LIST: OutcastArchetypeDef[] = [
  OUTCAST_ARCHETYPES.survivor,
  OUTCAST_ARCHETYPES.gunslinger,
  OUTCAST_ARCHETYPES.mastermind,
  OUTCAST_ARCHETYPES.wyrd,
];

// ============================================================================
// 9. ICONIC NECROMUNDA BRUTES (Universal & House-Exclusive 3D Sculpt Variants)
// ============================================================================

export interface BruteVariantDef {
  id: BruteVariantId;
  name: string;
  shortName: string;
  houseExclusive?: HouseId[]; // undefined = Universal (Ambot & Servitor Ogryn)
  cost: number;
  defaultWeapons: string[];
  defaultArmor: string;
  stats: FighterStats;
  passiveName: string;
  passiveDesc: string;
  visualNote: string;
  namePool: string[];
}

export const BRUTE_VARIANTS: Record<BruteVariantId, BruteVariantDef> = {
  ambot: {
    id: 'ambot',
    name: 'Luther Pattern Ambot',
    shortName: 'Ambot',
    cost: 215,
    defaultWeapons: ['servo_claw', 'heavy_rock_cutter'],
    defaultArmor: 'carapace',
    stats: { m: 2, ws: 3, bs: 5, s: 5, t: 5, w: 3, i: 4, a: 3, ld: 7, cl: 4, sv: 4 },
    passiveName: 'Tunneling Claws & Infiltrate',
    passiveDesc: 'Deploys forward via Infiltrate, immune to Pinning & Knockback, and deals +1 Melee AP on Charge.',
    visualNote: 'Squat armored automaton with recessed visor dome, hydraulic pistons, and heavy tunneling claws.',
    namePool: ['AM-409', 'Excavator-9', 'Iron-Jaws', 'Tunnel-King', 'Bore-Unit 7'],
  },
  servitor_ogryn: {
    id: 'servitor_ogryn',
    name: 'Jotunn H-Grade Servitor Ogryn',
    shortName: 'Servitor Ogryn',
    cost: 210,
    defaultWeapons: ['servo_claw', 'rivet_cannon'],
    defaultArmor: 'furnace',
    stats: { m: 3, ws: 3, bs: 5, s: 5, t: 5, w: 4, i: 4, a: 3, ld: 8, cl: 4, sv: 4 },
    passiveName: 'Lobo-Chip & Augmetic Fist',
    passiveDesc: 'Immune to Broken morale and Knockback; ignores Unwieldy recoil and +1 Damage on Melee Charge.',
    visualNote: 'Furnace-plated abhuman brute with cranial lobo-halo, backpack generator, and massive augmetic fist.',
    namePool: ['Jotunn-4', 'Slab-09', 'Hulk-Unit', 'Brog-Serv', 'Grinder-12'],
  },
  khimerix: {
    id: 'khimerix',
    name: 'Escher Khimerix',
    shortName: 'Khimerix',
    houseExclusive: ['escher'],
    cost: 195,
    defaultWeapons: ['mutated_claws', 'chem_thrower'],
    defaultArmor: 'mesh',
    stats: { m: 4, ws: 3, bs: 5, s: 5, t: 4, w: 3, i: 2, a: 4, ld: 7, cl: 5, sv: 4 },
    passiveName: 'Chem-Mutated Regeneration',
    passiveDesc: 'Regenerates +1 Wound on Out-of-Action takedowns and adds Toxin lethality to melee attacks.',
    visualNote: 'Hunched chem-bred apex predator with dorsal toxin spines, clawed forelimbs, and glowing vials.',
    namePool: ['Venom-Maw', 'Viper-Rex', 'Toxin-Stalker', 'Sable-Fang', 'Chimaera'],
  },
  zerker: {
    id: 'zerker',
    name: "Goliath 'Zerker",
    shortName: "'Zerker",
    houseExclusive: ['goliath'],
    cost: 215,
    defaultWeapons: ['renderizer', 'servo_claw'],
    defaultArmor: 'furnace',
    stats: { m: 3, ws: 3, bs: 6, s: 6, t: 5, w: 4, i: 4, a: 4, ld: 8, cl: 3, sv: 4 },
    passiveName: 'Feral Stimm Rampage',
    passiveDesc: '+1 Move & +1 Attack when Charging; immune to Pinning, Concussion, and Knockback.',
    visualNote: 'Towering gene-warped colossus with erupting bone spurs, oversized battering fist, and stimm-tanks.',
    namePool: ['Bone-Crusher', 'Slag-Beast', 'Ruin-Hulk', 'Gorgon', 'Maul-Vat'],
  },
  arachni_rig: {
    id: 'arachni_rig',
    name: 'Van Saar Arachni-Rig',
    shortName: 'Arachni-Rig',
    houseExclusive: ['vansaar'],
    cost: 235,
    defaultWeapons: ['suppression_laser', 'servo_claw'],
    defaultArmor: 'bodiglove',
    stats: { m: 3, ws: 3, bs: 3, s: 4, t: 4, w: 3, i: 3, a: 3, ld: 6, cl: 5, sv: 3 },
    passiveName: 'Carapace Exo-Frame & Servo-Arms',
    passiveDesc: 'Built-in 3+ heavy carapace, +1 Melee Attack from dorsal servo-arms, and 5+ Refractor ward.',
    visualNote: 'Multi-armed Archeotek exo-suit with upper articulated servo-arms, spider-eye visor, and thruster carapace.',
    namePool: ['Arachne-1', 'Optic-Prime', 'Valkyr-Rig', 'Servo-8', 'Apex-Tek'],
  },
  stig_shambler: {
    id: 'stig_shambler',
    name: 'Cawdor Stig-Shambler',
    shortName: 'Stig-Shambler',
    houseExclusive: ['cawdor'],
    cost: 185,
    defaultWeapons: ['heavy_stubber', 'shock_stave'],
    defaultArmor: 'flak',
    stats: { m: 2, ws: 3, bs: 4, s: 5, t: 5, w: 3, i: 5, a: 3, ld: 8, cl: 5, sv: 5 },
    passiveName: 'Shoulder Gunner & Zealot Bulk',
    passiveDesc: 'Perched scavenger gunner ignores Unwieldy on Heavy weapons and grants +1 Faith Die per round.',
    visualNote: 'Hulking mutant wrapped in scrap plates with a scavenged twin-barrel shoulder gun-turret.',
    namePool: ['Lazarus-Hulk', 'Ash-Bearer', 'Pious-Giant', 'Cinder-Back', 'Bell-Ringer'],
  },
  piscean_spektor: {
    id: 'piscean_spektor',
    name: 'Delaque Piscean Spektor',
    shortName: 'Piscean Spektor',
    houseExclusive: ['delaque'],
    cost: 210,
    defaultWeapons: ['web_gauntlet', 'web_gun'],
    defaultArmor: 'mesh',
    stats: { m: 4, ws: 3, bs: 4, s: 4, t: 4, w: 3, i: 2, a: 3, ld: 6, cl: 5, sv: 4 },
    passiveName: 'Suspensor Hover & Silent Terror',
    passiveDesc: 'Hovers freely across elevations (like Grapple Launcher) and enemies suffer -1 Hit shooting it.',
    visualNote: 'Floating metallic cephalopod construct with trailing segmented tentacles and glowing cyan optic lens.',
    namePool: ['Spektor-Zero', 'Deep-Whisper', 'Nautilus-9', 'Abyssal-Eye', 'Cephalon'],
  },
  sanctioner: {
    id: 'sanctioner',
    name: 'Enforcer Sanctioner Automata',
    shortName: 'Sanctioner',
    houseExclusive: ['enforcers'],
    cost: 225,
    defaultWeapons: ['concussion_carbine', 'shock_stave'],
    defaultArmor: 'carapace',
    stats: { m: 2, ws: 3, bs: 4, s: 5, t: 5, w: 3, i: 5, a: 3, ld: 6, cl: 4, sv: 3 },
    passiveName: 'Precinct Riot Protocol',
    passiveDesc: '3+ armored hull, immune to Pinning, and all attacks inflict Concussion (Initiative 2 worse) on hits.',
    visualNote: 'Heavy dome-armored Precinct mech with twin shoulder riot-barrels, blue strobe beacon, and concussion ram.',
    namePool: ['Unit-404', 'Sanction-1', 'Gavel-Prime', 'Precinct-Rex', 'Warden-IX'],
  },
  exo_driller: {
    id: 'exo_driller',
    name: 'Squat Vartijan Exo-Driller',
    shortName: 'Exo-Driller',
    houseExclusive: ['squats'],
    cost: 240,
    defaultWeapons: ['heavy_rock_cutter', 'mining_laser'],
    defaultArmor: 'squat_carapace',
    stats: { m: 2, ws: 3, bs: 3, s: 5, t: 5, w: 4, i: 5, a: 3, ld: 6, cl: 4, sv: 3 },
    passiveName: 'Seismic Drill & 3+ Exo-Plate',
    passiveDesc: 'Immune to Knockback & Pinning; melee strikes gain Knockback and +1 Strength vs armored foes.',
    visualNote: 'Riveted Squat mining exo-suit with glowing cage visor, rotary seismic drill arm, and fuel canister.',
    namePool: ['Vartijan-7', 'Seismic-Kyn', 'Deep-Bore', 'Iron-Heart', 'Grom-Rig'],
  },
  orlock_lugger: {
    id: 'orlock_lugger',
    name: 'Orlock Lugger Cargo Servitor',
    shortName: 'Lugger Servitor',
    houseExclusive: ['orlock'],
    cost: 205,
    defaultWeapons: ['heavy_stubber', 'harpoon_launcher'],
    defaultArmor: 'light_carapace',
    stats: { m: 2, ws: 4, bs: 3, s: 5, t: 5, w: 3, i: 5, a: 2, ld: 7, cl: 4, sv: 4 },
    passiveName: 'Mobile Munitions Rig',
    passiveDesc: 'Ignores Unwieldy on Heavy weapons, immune to Knockback, and grants +1 Ammo checks to allies within 3 tiles.',
    visualNote: 'Tracked industrial gun-platform servitor with heavy chassis plates, ammo hoppers, and tripod cannon.',
    namePool: ['Lugger-88', 'Haul-Rig', 'Convoy-IX', 'Tread-King', 'Iron-Mule'],
  },
  corpse_harvester: {
    id: 'corpse_harvester',
    name: 'Corpse Grinder Harvester Brute',
    shortName: 'Harvester Brute',
    houseExclusive: ['corpsegrinder'],
    cost: 225,
    defaultWeapons: ['heavy_chain_cleaver', 'rotary_flensing_saw'],
    defaultArmor: 'furnace',
    stats: { m: 3, ws: 2, bs: 6, s: 6, t: 5, w: 4, i: 3, a: 4, ld: 7, cl: 3, sv: 4 },
    passiveName: 'Terrifying Flesh-Engine',
    passiveDesc: 'Fearsome dread aura in melee, heals +1 Wound on melee OOA kills, and +1 Attack on Charge.',
    visualNote: 'Towering apron-clad butcher giant draped in meat-hooks, horned iron mask, and roaring twin cleavers.',
    namePool: ['Marrow-Lord', 'Cleaver-King', 'Abattoir-1', 'Gorge-Hulk', 'Red-Maw'],
  },
  arthromite_duneskuttler: {
    id: 'arthromite_duneskuttler',
    name: 'Arthromite Duneskuttler',
    shortName: 'Duneskuttler',
    houseExclusive: ['nomads'],
    cost: 215,
    defaultWeapons: ['mutated_claws', 'shock_stave'],
    defaultArmor: 'ash_cloak',
    stats: { m: 4, ws: 3, bs: 6, s: 5, t: 5, w: 4, i: 2, a: 4, ld: 7, cl: 4, sv: 3 },
    passiveName: 'Chitin Carapace & Burrow Ambush',
    passiveDesc: '3+ natural armored carapace, deploys via Infiltrate, ignores Ash Storms/Gas, and Rending claw strikes.',
    visualNote: 'Armored giant ash-waste insectoid predator with segmented bronze carapace, mandibles, and scythe-limbs.',
    namePool: ['Skuttler-Rex', 'Dune-Maw', 'Chitin-Fang', 'Dust-Stalker', 'Krak-Claw'],
  },
  genestealer_aberrant: {
    id: 'genestealer_aberrant',
    name: 'Genestealer Cult Aberrant',
    shortName: 'Aberrant',
    houseExclusive: ['genestealer'],
    cost: 205,
    defaultWeapons: ['power_hammer', 'heavy_rock_cutter'],
    defaultArmor: 'hazard_suit',
    stats: { m: 3, ws: 3, bs: 6, s: 6, t: 5, w: 3, i: 4, a: 3, ld: 7, cl: 4, sv: 4 },
    passiveName: 'Hypermorph Resilience',
    passiveDesc: 'Rolls one Injury die fewer when a hit causes more than one (True Grit), immune to Concussion & Pinning, and +1 Melee Damage.',
    visualNote: 'Hulking three-armed alien-hybrid mutant hoisting an industrial power hammer with chitinous ridge-back.',
    namePool: ['Hypermorph-1', 'Brood-Hulk', 'Sump-Titan', 'Gorg-Hybrid', 'Ruin-Kin'],
  },
  chaos_spawn_brute: {
    id: 'chaos_spawn_brute',
    name: 'Mutated Chaos Spawn',
    shortName: 'Chaos Spawn',
    houseExclusive: ['chaos_helot'],
    cost: 195,
    defaultWeapons: ['mutated_claws', 'chaos_ritual_blade'],
    defaultArmor: 'cult_robes',
    stats: { m: 4, ws: 3, bs: 6, s: 6, t: 5, w: 4, i: 3, a: 4, ld: 8, cl: 3, sv: 5 },
    passiveName: 'Warp-Flesh Regeneration',
    passiveDesc: 'Fearsome horror immune to Broken & Pinning; regenerates +1 Wound on kills and inflicts Knockback.',
    visualNote: 'Twisted warp-mutated horror bristling with bone-spikes, writhing tendrils, and glowing chaos sigils.',
    namePool: ['Warp-Maw', 'Gibber-Beast', 'Blight-Spawn', 'Rift-Horror', 'Thrice-Cursed'],
  },
  outcast_mutated_ogryn: {
    id: 'outcast_mutated_ogryn',
    name: 'Slave Ogryn Lobo-Hulk',
    shortName: 'Slave Ogryn',
    houseExclusive: ['outcasts', 'venators'],
    cost: 200,
    defaultWeapons: ['servo_claw', 'spud_jacker'],
    defaultArmor: 'furnace',
    stats: { m: 3, ws: 3, bs: 5, s: 5, t: 5, w: 4, i: 4, a: 3, ld: 8, cl: 4, sv: 4 },
    passiveName: 'Unchained Pit-Brute',
    passiveDesc: 'Immune to Knockback & Broken; Unstoppable recovery on 4+ and +1 Strength on Melee Charge.',
    visualNote: 'Massive scarred underhive slave-ogryn with welded scrap pauldrons, heavy chains, and hydraulic claw.',
    namePool: ['Brog-Chains', 'Sump-Slab', 'Grug-Iron', 'Krush', 'Pit-King'],
  },
};

export const BRUTE_VARIANT_LIST: BruteVariantDef[] = Object.values(BRUTE_VARIANTS);

// ============================================================================
// 9B. PUBLISHED HOUSE FIGHTER ARCHETYPES / SPECIALIST SUB-TYPES (21 Variants)
// ============================================================================

export interface FighterVariantDef {
  id: FighterVariantId;
  houseId: HouseId;
  role: FighterRole;
  name: string;
  shortName: string;
  cost: number;
  defaultWeapons: string[];
  defaultArmor: string;
  defaultWargear?: WargearId[];
  defaultSkills: SkillId[];
  stats: FighterStats;
  summary: string;
}

export const FIGHTER_VARIANTS: Record<FighterVariantId, FighterVariantDef> = {
  escher_matriarch: {
    id: 'escher_matriarch',
    houseId: 'escher',
    role: 'Champion',
    name: 'Escher Matriarch',
    shortName: 'Matriarch',
    cost: 100,
    defaultWeapons: ['needle_rifle', 'power_sword'],
    defaultArmor: 'mesh',
    defaultSkills: ['fast_shot', 'dodge'],
    stats: { m: 3, ws: 3, bs: 3, s: 3, t: 3, w: 2, i: 2, a: 2, ld: 5, cl: 6, sv: 5 },
    summary: 'Command-focused Escher Champion blending ranged needle precision with graceful Finesse.',
  },
  escher_death_maiden: {
    id: 'escher_death_maiden',
    houseId: 'escher',
    role: 'Champion',
    name: 'Escher Death Maiden',
    shortName: 'Death Maiden',
    cost: 115,
    defaultWeapons: ['venom_claw', 'needle_pistol'],
    defaultArmor: 'mesh',
    defaultSkills: ['combat_master', 'finesse_combat_virtuoso'],
    stats: { m: 4, ws: 2, bs: 4, s: 3, t: 3, w: 2, i: 2, a: 3, ld: 6, cl: 5, sv: 5 },
    summary: 'Chem-reanimated toxin assassin (WS 2+, A 3, M 4) carving through armored foes in melee.',
  },
  goliath_stimmer: {
    id: 'goliath_stimmer',
    houseId: 'goliath',
    role: 'Champion',
    name: 'Goliath Stimmer',
    shortName: 'Stimmer',
    cost: 125,
    defaultWeapons: ['renderizer', 'spud_jacker'],
    defaultArmor: 'furnace',
    defaultWargear: ['stimm_slug'],
    defaultSkills: ['berserker', 'nerves_of_steel'],
    stats: { m: 3, ws: 3, bs: 5, s: 5, t: 4, w: 3, i: 3, a: 3, ld: 7, cl: 4, sv: 5 },
    summary: 'Chem-pumped Goliath shock-Champion (S5, W3, A3) starting with Stimm-Slug Stash and Berserker fury.',
  },
  vansaar_archeotek: {
    id: 'vansaar_archeotek',
    houseId: 'vansaar',
    role: 'Champion',
    name: 'Van Saar Archeotek',
    shortName: 'Archeotek',
    cost: 125,
    defaultWeapons: ['rad_cannon', 'laspistol'],
    defaultArmor: 'bodiglove',
    defaultWargear: ['photo_goggles', 'refractor_field'],
    defaultSkills: ['tech_weaponsmith', 'ballistics_expert'],
    stats: { m: 2, ws: 4, bs: 2, s: 3, t: 3, w: 2, i: 3, a: 2, ld: 6, cl: 6, sv: 4 },
    summary: 'Cyberteknika master Champion wielding forbidden Dark Age rad & graviton weaponry.',
  },
  vansaar_neotek: {
    id: 'vansaar_neotek',
    houseId: 'vansaar',
    role: 'Prospect',
    name: 'Van Saar Neotek (Grav-Cutter)',
    shortName: 'Neotek',
    cost: 75,
    defaultWeapons: ['las_sub_carbine', 'photon_flash_grenade'],
    defaultArmor: 'bodiglove',
    defaultWargear: ['grapple_launcher', 'grav_chute'],
    defaultSkills: ['hip_shooting', 'clamber'],
    stats: { m: 4, ws: 4, bs: 3, s: 3, t: 3, w: 1, i: 2, a: 1, ld: 8, cl: 7, sv: 4 },
    summary: 'Anti-grav hoverboard Prospect soaring freely across gantries and flanking with Las Sub-Carbines.',
  },
  orlock_arms_master: {
    id: 'orlock_arms_master',
    houseId: 'orlock',
    role: 'Champion',
    name: 'Orlock Arms Master',
    shortName: 'Arms Master',
    cost: 105,
    defaultWeapons: ['arc_hammer', 'combat_shotgun'],
    defaultArmor: 'mesh',
    defaultSkills: ['bravado_big_brother', 'nerves_of_steel'],
    stats: { m: 3, ws: 3, bs: 3, s: 4, t: 3, w: 2, i: 3, a: 2, ld: 6, cl: 4, sv: 5 },
    summary: 'Hard-hitting Orlock Champion anchoring the line with an Arc Hammer and iron morale aura.',
  },
  orlock_wrecker: {
    id: 'orlock_wrecker',
    houseId: 'orlock',
    role: 'Prospect',
    name: 'Orlock Wrecker (Jump-Pack)',
    shortName: 'Wrecker',
    cost: 65,
    defaultWeapons: ['sawn_off', 'flail', 'frag_grenade'],
    defaultArmor: 'flak',
    defaultWargear: ['grapple_launcher', 'drop_rig'],
    defaultSkills: ['mighty_leap', 'impetuous'],
    stats: { m: 4, ws: 3, bs: 4, s: 3, t: 3, w: 1, i: 3, a: 2, ld: 8, cl: 6, sv: 6 },
    summary: 'Jump-booster daredevil Prospect leaping over cover to drop Frag Grenades and shotgun blasts.',
  },
  cawdor_redemptionist_priest: {
    id: 'cawdor_redemptionist_priest',
    houseId: 'cawdor',
    role: 'Leader',
    name: 'Redemptionist Priest',
    shortName: 'Redemption Priest',
    cost: 120,
    defaultWeapons: ['eviscerator', 'hand_flamer'],
    defaultArmor: 'mesh',
    defaultSkills: ['piety_devotional_frenzy', 'inspirational'],
    stats: { m: 3, ws: 3, bs: 3, s: 4, t: 3, w: 2, i: 3, a: 3, ld: 4, cl: 5, sv: 5 },
    summary: 'Fanatical Redemptionist crusade Leader armed with an Eviscerator and purging holy flame.',
  },
  cawdor_deacon: {
    id: 'cawdor_deacon',
    houseId: 'cawdor',
    role: 'Champion',
    name: 'Redemptionist Deacon',
    shortName: 'Deacon',
    cost: 90,
    defaultWeapons: ['flamer', 'chainglaive'],
    defaultArmor: 'flak',
    defaultSkills: ['nerves_of_steel', 'piety_devotional_frenzy'],
    stats: { m: 3, ws: 3, bs: 4, s: 3, t: 3, w: 2, i: 3, a: 2, ld: 6, cl: 5, sv: 6 },
    summary: 'Zealot Champion advancing behind purifying Flamer templates and Chainglaive sweeps.',
  },
  delaque_nacht_ghul: {
    id: 'delaque_nacht_ghul',
    houseId: 'delaque',
    role: 'Champion',
    name: 'Delaque Nacht-Ghul',
    shortName: 'Nacht-Ghul',
    cost: 120,
    defaultWeapons: ['stiletto_knife', 'flechette_pistol'],
    defaultArmor: 'mesh',
    defaultWargear: ['cameleoline_cloak'],
    defaultSkills: ['infiltrate', 'backstab', 'spring_up'],
    stats: { m: 4, ws: 2, bs: 3, s: 3, t: 3, w: 2, i: 2, a: 3, ld: 6, cl: 5, sv: 5 },
    summary: 'Shadow-assassin Champion (WS 2+, M 4, Infiltrate + Backstab) ambushing isolated officers.',
  },
  delaque_psy_gheist: {
    id: 'delaque_psy_gheist',
    houseId: 'delaque',
    role: 'Prospect',
    name: 'Delaque Psy-Gheist',
    shortName: 'Psy-Gheist',
    cost: 70,
    defaultWeapons: ['force_stave', 'laspistol'],
    defaultArmor: 'flak',
    defaultSkills: ['evade', 'infiltrate'],
    stats: { m: 3, ws: 4, bs: 4, s: 3, t: 3, w: 1, i: 3, a: 1, ld: 5, cl: 6, sv: 6 },
    summary: 'Psychoterica conduit Prospect channeling Madness, Delusion, and Darkness Wyrd powers.',
  },
  enforcer_subjugator_sergeant: {
    id: 'enforcer_subjugator_sergeant',
    houseId: 'enforcers',
    role: 'Champion',
    name: 'Subjugator Sergeant',
    shortName: 'Subjugator Sgt',
    cost: 115,
    defaultWeapons: ['heavy_concussion_ram', 'power_maul'],
    defaultArmor: 'heavy_carapace',
    defaultWargear: ['assault_shield'],
    defaultSkills: ['drill_got_your_six', 'true_grit'],
    stats: { m: 2, ws: 3, bs: 3, s: 4, t: 4, w: 2, i: 4, a: 2, ld: 5, cl: 5, sv: 3 },
    summary: 'Heavy riot-breacher Champion in 3+ Heavy Carapace with Vigilance Shield & Concussion Ram.',
  },
  enforcer_subjugator_patrolman: {
    id: 'enforcer_subjugator_patrolman',
    houseId: 'enforcers',
    role: 'Ganger',
    name: 'Subjugator Patrolman',
    shortName: 'Subjugator',
    cost: 80,
    defaultWeapons: ['grenade_launcher', 'shock_stave'],
    defaultArmor: 'light_carapace',
    defaultWargear: ['assault_shield'],
    defaultSkills: ['nerves_of_steel'],
    stats: { m: 2, ws: 4, bs: 4, s: 3, t: 3, w: 1, i: 4, a: 1, ld: 7, cl: 6, sv: 4 },
    summary: 'Shield-wall riot officer armed with Grenade Launcher & Vigilance Shield (+2 frontal Save).',
  },
  corpse_initiate: {
    id: 'corpse_initiate',
    houseId: 'corpsegrinder',
    role: 'Juve',
    name: 'Corpse Grinder Initiate',
    shortName: 'Initiate',
    cost: 35,
    defaultWeapons: ['hand_flamer', 'boning_sword'],
    defaultArmor: 'flak',
    defaultSkills: ['infiltrate', 'spring_up'],
    stats: { m: 3, ws: 4, bs: 4, s: 3, t: 3, w: 1, i: 3, a: 1, ld: 8, cl: 7, sv: 6 },
    summary: 'Infiltrating ranged scout Juve who softens up targets with Hand Flamers for the Butchers.',
  },
  nomad_stormcaller: {
    id: 'nomad_stormcaller',
    houseId: 'nomads',
    role: 'Specialist',
    name: 'Ash Waste Stormcaller',
    shortName: 'Stormcaller',
    cost: 95,
    defaultWeapons: ['force_stave', 'blast_carbine'],
    defaultArmor: 'ash_cloak',
    defaultWargear: ['photo_goggles'],
    defaultSkills: ['wastes_born_in_the_saddle', 'infiltrate'],
    stats: { m: 3, ws: 4, bs: 3, s: 3, t: 3, w: 2, i: 3, a: 1, ld: 5, cl: 5, sv: 5 },
    summary: 'Mystic Nomad weather-wyrd channeling Chronomancy, Telekinesis & Telepathy powers in battle.',
  },
  squat_exo_master: {
    id: 'squat_exo_master',
    houseId: 'squats',
    role: 'Champion',
    name: 'Ironhead Exo-Master',
    shortName: 'Exo-Master',
    cost: 130,
    defaultWeapons: ['ironhead_boltgun', 'power_fist'],
    defaultArmor: 'heavy_carapace',
    defaultWargear: ['suspensors'],
    defaultSkills: ['bulging_biceps', 'true_grit'],
    stats: { m: 2, ws: 3, bs: 3, s: 4, t: 4, w: 3, i: 4, a: 2, ld: 5, cl: 4, sv: 3 },
    summary: '3+ Armored Exo-Suit Champion wielding Power Fists and heavy prospecting firepower.',
  },
  spyrer_sovereign: {
    id: 'spyrer_sovereign',
    houseId: 'spyrers',
    role: 'Leader',
    name: 'Spyrer Hunting Sovereign',
    shortName: 'Sovereign',
    cost: 215,
    defaultWeapons: ['orrus_bolt_launchers', 'jakara_monomolecular_blade'],
    defaultArmor: 'orrus_rig',
    defaultWargear: ['conversion_field', 'photo_goggles'],
    defaultSkills: ['spire_hunting_instinct', 'combat_master', 'dodge'],
    stats: { m: 4, ws: 2, bs: 2, s: 4, t: 4, w: 4, i: 2, a: 4, ld: 4, cl: 4, sv: 3 },
    summary: 'Master Spire noble clad in a Sovereign hybrid hunting rig with 4 Wounds and lethal apex reflexes.',
  },
  gsc_alpha: {
    id: 'gsc_alpha',
    houseId: 'genestealer',
    role: 'Leader',
    name: 'Genestealer Cult Alpha',
    shortName: 'Cult Alpha',
    cost: 135,
    defaultWeapons: ['rending_claws', 'web_pistol'],
    defaultArmor: 'hazard_suit',
    defaultSkills: ['infiltrate', 'combat_master', 'commanding_presence'],
    stats: { m: 4, ws: 2, bs: 3, s: 4, t: 4, w: 3, i: 2, a: 3, ld: 5, cl: 5, sv: 5 },
    summary: 'Apex ambush Cult Leader (WS 2+, S4, T4, W3) tearing through enemy lines with Rending Claws.',
  },
  gsc_adept: {
    id: 'gsc_adept',
    houseId: 'genestealer',
    role: 'Leader',
    name: 'Genestealer Cult Adept',
    shortName: 'Cult Adept',
    cost: 130,
    defaultWeapons: ['force_stave', 'autopistol'],
    defaultArmor: 'hazard_suit',
    defaultSkills: ['infiltrate', 'inspirational', 'evade'],
    stats: { m: 3, ws: 3, bs: 3, s: 3, t: 3, w: 3, i: 2, a: 2, ld: 4, cl: 5, sv: 5 },
    summary: 'High-Willpower Broodmind psyker Leader (Ld 4+) dominating the battlefield with Mass Hypnosis.',
  },
  chaos_witch: {
    id: 'chaos_witch',
    houseId: 'chaos_helot',
    role: 'Specialist',
    name: 'Chaos Cult Witch',
    shortName: 'Cult Witch',
    cost: 85,
    defaultWeapons: ['force_stave', 'chaos_ritual_blade'],
    defaultArmor: 'cult_robes',
    defaultSkills: ['nerves_of_steel', 'evade'],
    stats: { m: 3, ws: 4, bs: 4, s: 3, t: 3, w: 2, i: 3, a: 1, ld: 5, cl: 6, sv: 6 },
    summary: 'Warp-channeling Chaos psyker unleashing Warp-Flame Storm, Scouring, and Dark Shield.',
  },
  outcast_wyrd: {
    id: 'outcast_wyrd',
    houseId: 'outcasts',
    role: 'Specialist',
    name: 'Unsanctioned Underhive Wyrd',
    shortName: 'Rogue Wyrd',
    cost: 85,
    defaultWeapons: ['force_stave', 'stub_gun'],
    defaultArmor: 'flak',
    defaultSkills: ['infiltrate', 'evade'],
    stats: { m: 3, ws: 4, bs: 4, s: 3, t: 3, w: 2, i: 3, a: 1, ld: 5, cl: 6, sv: 6 },
    summary: 'Fugitive psyker Specialist unlocking all 36 Universal Wyrd Powers across all 6 disciplines.',
  },
};

export const FIGHTER_VARIANT_LIST: FighterVariantDef[] = Object.values(FIGHTER_VARIANTS);

export function getFighterVariantsForHouse(houseId: HouseId): FighterVariantDef[] {
  return FIGHTER_VARIANT_LIST.filter((v) => v.houseId === houseId);
}

export function getAvailableBrutesForHouse(houseId: HouseId): BruteVariantDef[] {
  const houseSpecific = BRUTE_VARIANT_LIST.filter(
    (b) => b.houseExclusive && b.houseExclusive.includes(houseId)
  );
  const universal = BRUTE_VARIANT_LIST.filter((b) => !b.houseExclusive);
  return [...houseSpecific, ...universal];
}

export function getDefaultBruteForHouse(houseId: HouseId): BruteVariantId {
  const avail = getAvailableBrutesForHouse(houseId);
  return avail[0]?.id || 'ambot';
}

export function applyBruteVariantStats(
  baseStats: FighterStats,
  variantId: BruteVariantId | undefined
): FighterStats {
  if (!variantId || !BRUTE_VARIANTS[variantId]) return { ...baseStats };
  return { ...BRUTE_VARIANTS[variantId].stats };
}

// ============================================================================
// 10. INDOOR CAMPAIGN MODES & HOUSE FAVOURS (2D6)
// ============================================================================

export interface CampaignModeDef {
  id: CampaignMode;
  name: string;
  shortName: string;
  bookRef: string;
  accentColor: string;
  mapEntityLabel: string;
  mapEntityPlural: string;
  summary: string;
  mechanicsNote: string;
}

export const CAMPAIGN_MODES: Record<CampaignMode, CampaignModeDef> = {
  dominion: {
    id: 'dominion',
    name: 'Dominion Campaign',
    shortName: 'Dominion',
    bookRef: 'Core Rulebook',
    accentColor: '#e89b2d',
    mapEntityLabel: 'Territory',
    mapEntityPlural: 'Territories',
    summary: 'Classic 16-Territory Underhive conquest across Occupation, Downtime, and Takeover cycles.',
    mechanicsNote: 'Capture high-value domes, forge Alliances, and claim Hive Primus Spire Access.',
  },
  law_and_misrule: {
    id: 'law_and_misrule',
    name: 'Law & Misrule',
    shortName: 'Law & Misrule',
    bookRef: 'Book of Judgement',
    accentColor: '#ec4899',
    mapEntityLabel: 'Racket',
    mapEntityPlural: 'Rackets',
    summary: '12 illicit Criminal Rackets, Black Market trade booms, and Enforcer vs. Outlaw turf wars.',
    mechanicsNote: 'Rackets pay rich contraband dividends (+15% Black Market edge & enhanced Syndicate favors).',
  },
  underhells: {
    id: 'underhells',
    name: 'The Underhells',
    shortName: 'Underhells',
    bookRef: 'Hive Secundus',
    accentColor: '#22d3ee',
    mapEntityLabel: 'Abyss Sector',
    mapEntityPlural: 'Abyss Sectors',
    summary: '12 quarantined Hive Secundus abyss sectors rich in Archeotech Data-Crystals and dark hazards.',
    mechanicsNote: 'Scavenge Data-Crystals (+35 Cr each) as escalating Underhells Threat intensifies Badzone hazards.',
  },
};

export const CAMPAIGN_MODE_LIST: CampaignModeDef[] = [
  CAMPAIGN_MODES.dominion,
  CAMPAIGN_MODES.law_and_misrule,
  CAMPAIGN_MODES.underhells,
];

export interface HouseFavourResult {
  roll: number;
  title: string;
  summary: string;
  creditsDelta: number;
  reputationDelta: number;
  freeJuve?: boolean;
  freeWeaponId?: string;
}

export function rollHouseFavoursTable(underdogBonus: number): HouseFavourResult {
  const d1 = Math.floor(Math.random() * 6) + 1;
  const d2 = Math.floor(Math.random() * 6) + 1;
  const raw = d1 + d2;
  const roll = Math.min(12, Math.max(2, raw + Math.max(0, Math.min(3, underdogBonus))));

  if (roll <= 4) {
    return {
      roll,
      title: 'Cold Shoulder (Snubbed)',
      summary: `Rolled ${raw}${underdogBonus > 0 ? `+${underdogBonus}` : ''} (${roll}): House elders dismiss your plea, tossing a meager 15 Cr scrap stipend.`,
      creditsDelta: 15,
      reputationDelta: 0,
    };
  }
  if (roll <= 6) {
    return {
      roll,
      title: 'Armory Surplus',
      summary: `Rolled ${raw}${underdogBonus > 0 ? `+${underdogBonus}` : ''} (${roll}): Quartermasters ship +40 Cr and a spare Combat Shotgun into your stash.`,
      creditsDelta: 40,
      reputationDelta: 0,
      freeWeaponId: 'combat_shotgun',
    };
  }
  if (roll <= 8) {
    return {
      roll,
      title: 'Emergency War-Chest',
      summary: `Rolled ${raw}${underdogBonus > 0 ? `+${underdogBonus}` : ''} (${roll}): Clan backers wire +65 Cr and +1 Reputation to hold the sector.`,
      creditsDelta: 65,
      reputationDelta: 1,
    };
  }
  if (roll <= 10) {
    return {
      roll,
      title: 'Fresh Reinforcements',
      summary: `Rolled ${raw}${underdogBonus > 0 ? `+${underdogBonus}` : ''} (${roll}): A free Juve/Hive Scum volunteer joins your gang alongside +35 Cr.`,
      creditsDelta: 35,
      reputationDelta: 1,
      freeJuve: true,
    };
  }
  return {
    roll,
    title: 'Grand House Patronage',
    summary: `Rolled ${raw}${underdogBonus > 0 ? `+${underdogBonus}` : ''} (${roll}): High-House intervention! +100 Cr, +2 Reputation, and a master-crafted Boltgun added to stash.`,
    creditsDelta: 100,
    reputationDelta: 2,
    freeWeaponId: 'boltgun',
  };
}

