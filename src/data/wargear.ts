import {
  BionicDef,
  BionicId,
  DramatisPersonaeId,
  ExoticBeastDef,
  ExoticBeastId,
  FaithActDef,
  FaithActId,
  FighterVariantId,
  GuildAllianceId,
  HangerOnDef,
  HangerOnId,
  HouseId,
  LegendaryNameDef,
  LegendaryNameId,
  OutcastArchetypeId,
  SquatAncestryDef,
  SquatAncestryId,
  WargearId,
  WargearItem,
  WeaponAttachmentDef,
  WeaponAttachmentId,
  WyrdDisciplineId,
  WyrdPower,
  WyrdPowerId,
} from '../types/game';

export const WARGEAR_CATALOG: Record<WargearId, WargearItem> = {
  suspensors: {
    id: 'suspensors',
    name: 'Weapon Suspensors',
    cost: 60,
    rarity: 'Rare',
    shortTag: 'Susp',
    description: 'Removes Unwieldy (2 AP) penalty on Heavy weapons so you can Move & Shoot in 1 AP.',
  },
  stimm_slug: {
    id: 'stimm_slug',
    name: 'Stimm-Slug Stash',
    cost: 30,
    rarity: 'Common',
    shortTag: 'Stimm',
    description: 'Once per battle (0 AP): +1 Move, +2 Strength, +2 Toughness & Pinning immunity for 1 round.',
  },
  respirator: {
    id: 'respirator',
    name: 'Respirator',
    cost: 15,
    rarity: 'Common',
    shortTag: 'Resp',
    description: 'Industrial filter mask granting +2 Toughness against Gas & Choke weapons.',
  },
  filter_plugs: {
    id: 'filter_plugs',
    name: 'Filter Plugs',
    cost: 10,
    rarity: 'Common',
    shortTag: 'Fltr',
    description: 'Nasal sump filters granting +1 Toughness against Gas weapons and Toxic Sump Clouds.',
  },
  photo_goggles: {
    id: 'photo_goggles',
    name: 'Photo-Goggles',
    cost: 35,
    rarity: 'Rare',
    shortTag: 'Photo',
    description: 'Ignores Pitch Black darkness limits and sees cleanly through 3D Smoke Clouds & Ash Storms.',
  },
  armored_undersuit: {
    id: 'armored_undersuit',
    name: 'Armored Undersuit',
    cost: 25,
    rarity: 'Common',
    shortTag: 'Under',
    description: 'Layered ballistic mesh improving the fighter’s Armor Save by +1 (min 2+).',
  },
  refractor_field: {
    id: 'refractor_field',
    name: 'Refractor Field',
    cost: 50,
    rarity: 'Rare',
    shortTag: 'Refr',
    description: 'Generates a 5+ Invulnerable Field Save that completely ignores enemy weapon AP.',
  },
  conversion_field: {
    id: 'conversion_field',
    name: 'Conversion Field',
    cost: 65,
    rarity: 'Rare',
    shortTag: 'Conv',
    description: 'Generates a 4+ Invulnerable Field Save ignoring AP; saving flashes close attackers (Concussion).',
  },
  displacer_field: {
    id: 'displacer_field',
    name: 'Displacer Field',
    cost: 70,
    rarity: 'Rare',
    shortTag: 'Dspl',
    description: 'Generates a 4+ Invulnerable Field Save ignoring AP and warps the wearer 1 tile out of danger on save.',
  },
  grapple_launcher: {
    id: 'grapple_launcher',
    name: 'Grapple Launcher',
    cost: 30,
    rarity: 'Common',
    shortTag: 'Grap',
    description: 'Ascend or descend any gantry elevation directly without needing stairs or ladders.',
  },
  drop_rig: {
    id: 'drop_rig',
    name: 'Drop Rig',
    cost: 15,
    rarity: 'Common',
    shortTag: 'Drop',
    description: 'Descend any gantry elevation without ladders and completely ignore fall damage.',
  },
  grav_chute: {
    id: 'grav_chute',
    name: 'Grav-Chute',
    cost: 40,
    rarity: 'Rare',
    shortTag: 'Grav',
    description: 'Allows free elevation drops, ignores all falling damage, and grants +1 Move from high ground.',
  },
  assault_shield: {
    id: 'assault_shield',
    name: 'Subjugator Vigilance Shield',
    cost: 35,
    rarity: 'Common',
    shortTag: 'Shld',
    description: 'Heavy riot shield granting +2 Armor Save vs attacks within the fighter’s frontal 180° arc.',
  },
  cameleoline_cloak: {
    id: 'cameleoline_cloak',
    name: 'Cameleoline Cloak',
    cost: 35,
    rarity: 'Rare',
    shortTag: 'Camo',
    description: 'Optical stealth weave: enemies suffer an extra -1 Hit shooting you in Cover or Pitch Black.',
  },
  bio_booster: {
    id: 'bio_booster',
    name: 'Bio-Booster',
    cost: 35,
    rarity: 'Rare',
    shortTag: 'BioB',
    description: 'Auto-injector: once per battle, when reduced to 0 Wounds, immediately recovers +1 Wound instead of falling!',
  },
  medicae_kit: {
    id: 'medicae_kit',
    name: 'Medicae Kit',
    cost: 30,
    rarity: 'Common',
    shortTag: 'MedK',
    description: 'Field trauma pack: grants self & allies within 2 tiles +1 Injury recovery & +1 post-battle Doc survival.',
  },
  blindsnake_pouch: {
    id: 'blindsnake_pouch',
    name: 'Blindsnake Pouch',
    cost: 30,
    rarity: 'Rare',
    shortTag: 'Snke',
    description: 'Underhive charm granting an unmodifiable 6+ instinctual Dodge Save against all attacks.',
  },
  ammo_belt: {
    id: 'ammo_belt',
    name: 'Stripper Ammo Belt',
    cost: 20,
    rarity: 'Common',
    shortTag: 'Belt',
    description: 'Quick-feed munitions harness granting +1 bonus to all Ammo & Reload checks.',
  },
  frenzon_collar: {
    id: 'frenzon_collar',
    name: 'Frenzon Collar',
    cost: 30,
    rarity: 'Rare',
    shortTag: 'Frnz',
    description: 'Chem-collar pumping permanent rage: Pinning & Broken immunity plus +1 Melee Attack.',
  },
  web_solvent: {
    id: 'web_solvent',
    name: 'Web Solvent',
    cost: 20,
    rarity: 'Common',
    shortTag: 'Solv',
    description: 'Chemical counter-agent granting immunity to Concussion AP drain and Web/Shock stun effects.',
  },
};

export const WARGEAR_LIST: WargearItem[] = Object.values(WARGEAR_CATALOG);

export const EXOTIC_BEASTS: Record<ExoticBeastId, ExoticBeastDef> = {
  phyrr_cat: {
    id: 'phyrr_cat',
    name: 'Phyrr Cat',
    cost: 55,
    houses: ['escher', 'venators'],
    shortTag: 'Phyrr',
    summary: 'Razor-clawed feline companion: +1 Melee Attack with Rending (+1 Dmg on Wound 6) & +1 Initiative.',
  },
  phelynx: {
    id: 'phelynx',
    name: 'Escher Phelynx',
    cost: 45,
    houses: ['escher', 'venators', 'outcasts'],
    shortTag: 'Phely',
    summary: 'Venomous chem-lizard: +2 Toughness vs Gas/Toxin & adds Toxin bite (+1 Attack) in melee.',
  },
  sumpkroc: {
    id: 'sumpkroc',
    name: 'Sumpkroc',
    cost: 60,
    houses: ['goliath', 'corpsegrinder'],
    shortTag: 'Kroc',
    summary: 'Armored sump reptile: +1 Max Wound & +1 ferocious S5 Melee bite attack.',
  },
  millisaurs: {
    id: 'millisaurs',
    name: 'Cawdor / Sump Millisaurs',
    cost: 35,
    houses: ['goliath', 'cawdor', 'outcasts', 'chaos_helot'],
    shortTag: 'Milli',
    summary: 'Swarming centipede pack: enemies engaged in melee suffer -1 WS and +1 bonus bite Attack.',
  },
  cyber_mastiff: {
    id: 'cyber_mastiff',
    name: 'Hardcase Cyber-Mastiff',
    cost: 50,
    houses: ['orlock', 'enforcers', 'squats', 'venators', 'outcasts'],
    shortTag: 'Mastiff',
    summary: 'Guard hound: +1 Melee Attack & spots hidden enemies within 4 tiles during Pitch Black or Ash Storms.',
  },
  grapplehawk: {
    id: 'grapplehawk',
    name: 'Orlock Grapplehawk',
    cost: 45,
    houses: ['orlock', 'venators'],
    shortTag: 'GHawk',
    summary: 'Cybernetic war-falcon: ignores Half Cover within 6 tiles and strips enemy Overwatch on hits.',
  },
  sheen_bird: {
    id: 'sheen_bird',
    name: 'Cawdor Sheen Bird',
    cost: 40,
    houses: ['cawdor', 'nomads'],
    shortTag: 'Sheen',
    summary: 'Clockwork avian spotter: +1 to Hit within 6 tiles and ignores Partial Cover.',
  },
  giant_rat: {
    id: 'giant_rat',
    name: 'Bomb Delivery Rat',
    cost: 30,
    houses: ['cawdor', 'outcasts', 'chaos_helot', 'genestealer'],
    shortTag: 'BRat',
    summary: 'Explosive sump vermin: +1 Melee Attack & once per battle triggers an S4 Blast on an adjacent foe.',
  },
  psychic_familiar: {
    id: 'psychic_familiar',
    name: 'Psychic Familiar',
    cost: 35,
    houses: ['genestealer', 'delaque', 'chaos_helot', 'outcasts'],
    shortTag: 'Famil',
    summary: 'Warp-touched omen creature: once per round, cancels the first incoming hit on a 3+.',
  },
  cyber_arachnid: {
    id: 'cyber_arachnid',
    name: 'Cyber-Arachnid',
    cost: 45,
    houses: ['vansaar', 'spyrers'],
    shortTag: 'Arach',
    summary: 'Servo-spider drone: auto-clears the owner’s first Out-of-Ammo jam & adds +1 Melee shock sting.',
  },
  psyber_eagle: {
    id: 'psyber_eagle',
    name: 'Enforcer Psyber-Eagle',
    cost: 50,
    houses: ['enforcers', 'venators', 'squats'],
    shortTag: 'Eagle',
    summary: 'Recon raptor: +1 Priority Roll, ignores Pitch Black within 6 tiles, and +1 Hit when Aiming.',
  },
};

export const EXOTIC_BEAST_LIST: ExoticBeastDef[] = Object.values(EXOTIC_BEASTS);

export const WEAPON_ATTACHMENTS: Record<WeaponAttachmentId, WeaponAttachmentDef> = {
  infra_sight: {
    id: 'infra_sight',
    name: 'Infra-Sight',
    cost: 35,
    rarity: 'Rare',
    shortTag: 'Infra',
    summary: 'Thermal optic: ignores Pitch Black, Smoke Clouds, and Ash Storms, and reduces Cover penalties by 1.',
  },
  telescopic_sight: {
    id: 'telescopic_sight',
    name: 'Telescopic Sight',
    cost: 25,
    rarity: 'Common',
    shortTag: 'Scope',
    summary: 'Precision scope: Aiming grants an extra +1 to Hit (+2 total) at Long Range.',
  },
  mono_sight: {
    id: 'mono_sight',
    name: 'Mono-Sight',
    cost: 35,
    rarity: 'Rare',
    shortTag: 'Mono',
    summary: 'Stabilized holo-reticle: Aiming grants an extra +1 to Hit at ALL ranges and ignores Half Cover.',
  },
  las_projector: {
    id: 'las_projector',
    name: 'Las-Projector',
    cost: 20,
    rarity: 'Common',
    shortTag: 'LasPr',
    summary: 'Under-barrel targeting laser: grants +1 to Hit at Short Range on all ranged shots.',
  },
  suspensor_web: {
    id: 'suspensor_web',
    name: 'Suspensor Web',
    cost: 35,
    rarity: 'Common',
    shortTag: 'SWeb',
    summary: 'Light recoil harness: lets Heavy Unwieldy weapons fire in 1 AP at Short Range.',
  },
  dumdum_rounds: {
    id: 'dumdum_rounds',
    name: 'Dum-Dum Rounds',
    cost: 10,
    rarity: 'Common',
    shortTag: 'DumDum',
    summary: 'Hollow-point slugs: +1 Strength on Stub, Pistol & Autogun shots.',
  },
  hotshot_las_pack: {
    id: 'hotshot_las_pack',
    name: 'Hotshot Las-Pack',
    cost: 20,
    rarity: 'Common',
    shortTag: 'HotSh',
    summary: 'Overcharged power cells: +1 Strength & -1 AP on Lasgun, Laspistol, Las Carbine & Long-Las shots.',
  },
  inferno_ammo: {
    id: 'inferno_ammo',
    name: 'Inferno Ammo',
    cost: 30,
    rarity: 'Rare',
    shortTag: 'Inferno',
    summary: 'Incendiary shells: adds the Blaze trait (4+ ignites target) to non-melee shots.',
  },
  manstopper_shells: {
    id: 'manstopper_shells',
    name: 'Manstopper Shells',
    cost: 25,
    rarity: 'Common',
    shortTag: 'Manstp',
    summary: 'Heavy kinetic loads: improves AP by -1 and extends Short Range by +1 tile on ranged shots.',
  },
  rad_rounds: {
    id: 'rad_rounds',
    name: 'Rad-Rounds',
    cost: 30,
    rarity: 'Rare',
    shortTag: 'RadRd',
    summary: 'Irradiated slugs: adds the Rad-Phage trait (4+ extra Flesh Wound) to ranged hits.',
  },
  executioner_ammo: {
    id: 'executioner_ammo',
    name: 'Executioner Shells',
    cost: 30,
    rarity: 'Rare',
    shortTag: 'Exec',
    summary: 'Smart-seeking shotgun & bolt rounds: +1 to Hit and -1 AP on Shotguns & Boltguns.',
  },
  gunshroud: {
    id: 'gunshroud',
    name: 'Gunshroud Silencer',
    cost: 20,
    rarity: 'Common',
    shortTag: 'Shrd',
    summary: 'Acoustic dampener: shooting in Pitch Black does not reveal fighter & suppresses enemy reactions.',
  },
};

export const WEAPON_ATTACHMENT_LIST: WeaponAttachmentDef[] = Object.values(WEAPON_ATTACHMENTS);

export const BIONICS_CATALOG: Record<BionicId, BionicDef> = {
  bionic_eye: {
    id: 'bionic_eye',
    name: 'Bionic Eye',
    cost: 35,
    curesKeyword: 'Eye',
    shortTag: 'BioEye',
    summary: 'Cures Eye/BS injuries & grants +1 to Hit against targets in Cover.',
  },
  bionic_arm: {
    id: 'bionic_arm',
    name: 'Bionic Arm',
    cost: 35,
    curesKeyword: 'Hand',
    shortTag: 'BioArm',
    summary: 'Cures Hand/Arm/WS injuries & adds +1 Strength in Melee combat.',
  },
  bionic_leg: {
    id: 'bionic_leg',
    name: 'Bionic Leg',
    cost: 35,
    curesKeyword: 'Leg',
    shortTag: 'BioLeg',
    summary: 'Cures Leg/Move injuries & adds +1 tile to Charge distance.',
  },
  bionic_heart: {
    id: 'bionic_heart',
    name: 'Bionic Heart',
    cost: 40,
    curesKeyword: 'Chest',
    shortTag: 'BioHrt',
    summary: 'Cures Chest/Heart injuries, +1 Toughness vs Gas, and +1 Injury survival resilience.',
  },
  bionic_chest: {
    id: 'bionic_chest',
    name: 'Bionic Chest Plate',
    cost: 40,
    curesKeyword: 'Spine',
    shortTag: 'BioChs',
    summary: 'Cures Spine/Torso injuries and permanently improves Armor Save by +1.',
  },
  lobo_chip: {
    id: 'lobo_chip',
    name: 'Lobo-Chip',
    cost: 25,
    curesKeyword: 'Head',
    shortTag: 'Lobo',
    summary: 'Cures Head/Concussion injuries; immune to Broken morale & resists Pinning on 5+.',
  },
  servo_harness: {
    id: 'servo_harness',
    name: 'Augmetic Servo-Harness',
    cost: 55,
    curesKeyword: 'Arm',
    shortTag: 'ServoH',
    summary: 'Heavy industrial exoskeleton: +1 Strength, +1 Melee Attack, and ignores Unwieldy recoil.',
  },
  sub_dermal_armor: {
    id: 'sub_dermal_armor',
    name: 'Sub-Dermal Armor',
    cost: 45,
    curesKeyword: 'Scar',
    shortTag: 'SubDrm',
    summary: 'Implanted carapace mesh improving Armor Save by +1 (stacks with Undersuit & Armor).',
  },
  ocular_cyber: {
    id: 'ocular_cyber',
    name: 'Ocular Cyberteknika',
    cost: 40,
    houseExclusive: ['vansaar'],
    curesKeyword: 'Eye',
    shortTag: 'OculCyb',
    summary: 'Van Saar optic: cures Eye injuries, grants +1 Hit vs Cover & ignores Pitch Black.',
  },
  cranial_cyber: {
    id: 'cranial_cyber',
    name: 'Cranial Cyberteknika',
    cost: 35,
    houseExclusive: ['vansaar'],
    curesKeyword: 'Concussion',
    shortTag: 'CranCyb',
    summary: 'Van Saar neural rig: cures Head/Cool injuries, +2 Cool & immunity to Concussion.',
  },
  motive_cyber: {
    id: 'motive_cyber',
    name: 'Motive Cyberteknika',
    cost: 35,
    houseExclusive: ['vansaar'],
    curesKeyword: 'Leg',
    shortTag: 'MotvCyb',
    summary: 'Van Saar servo-legs: cures Leg injuries & permanently boosts Movement +1 tile.',
  },
  torsonic_cyber: {
    id: 'torsonic_cyber',
    name: 'Torsonic Cyberteknika',
    cost: 45,
    houseExclusive: ['vansaar'],
    curesKeyword: 'Spine',
    shortTag: 'TorsCyb',
    summary: 'Van Saar exo-spine: cures Chest/Spine injuries, +1 Strength & adds Rad-Phage to Melee strikes.',
  },
};

export const BIONICS_LIST: BionicDef[] = Object.values(BIONICS_CATALOG);

export const LEGENDARY_NAMES: Record<LegendaryNameId, LegendaryNameDef> = {
  too_pretty: {
    id: 'too_pretty',
    name: 'Too Pretty for Primus',
    cost: 25,
    perk: '+2 Cool & auto-passes Nerve/Bottle tests.',
    quirk: 'Refuses to dive blindly: -1 to Hit if Pinned.',
  },
  bullet_lord: {
    id: 'bullet_lord',
    name: 'Bullet Lord',
    cost: 30,
    perk: '+1 to Hit with Rapid Fire weapons & re-rolls 1st Ammo check.',
    quirk: 'Trigger-happy: always subject to Target Priority.',
  },
  blade_breaker: {
    id: 'blade_breaker',
    name: 'Blade Breaker',
    cost: 25,
    perk: '+1 Armor Save in Melee & built-in Parry.',
    quirk: 'Heavy iron plate: -1 Move tile (min 2).',
  },
  lucky: {
    id: 'lucky',
    name: 'One-in-a-Million Lucky',
    cost: 30,
    perk: 'Once per battle, ignores a failed Armor Save on a 4+.',
    quirk: 'Cocky: +1 to enemy Charge success against them.',
  },
};

export const LEGENDARY_NAME_LIST: LegendaryNameDef[] = Object.values(LEGENDARY_NAMES);

export const SQUAT_ANCESTRIES: Record<SquatAncestryId, SquatAncestryDef> = {
  vartijan: {
    id: 'vartijan',
    name: 'Vartijan Resilience',
    summary: 'Stoic exo-line: all Squats gain +1 Toughness against Blast/Template weapons & +1 Cool.',
  },
  gunnery: {
    id: 'gunnery',
    name: 'Ironhead Gunnery Clan',
    summary: 'Master gunsmiths: re-roll natural 1s to Hit with Rapid Fire weapons & +1 Ammo reliability.',
  },
  prospectors: {
    id: 'prospectors',
    name: 'Claim-Stake Prospectors',
    summary: 'Rich veins: +25 Cr bonus income per owned Territory after every battle & +1 Loot extraction bonus.',
  },
};

export const SQUAT_ANCESTRY_LIST: SquatAncestryDef[] = Object.values(SQUAT_ANCESTRIES);

export const CAWDOR_FAITH_ACTS: Record<FaithActId, FaithActDef> = {
  emperors_wrath: {
    id: 'emperors_wrath',
    name: "Emperor's Wrath",
    faithCost: 2,
    summary: '0 AP: Next attack this activation gains Blaze and +1 to Wound rolls.',
  },
  path_of_fanatic: {
    id: 'path_of_fanatic',
    name: 'Path of the Fanatic',
    faithCost: 2,
    summary: '0 AP: Instantly Stands Up / clears Broken & gains +1 Move tile this activation.',
  },
  sacred_devotion: {
    id: 'sacred_devotion',
    name: 'Sacred Devotion',
    faithCost: 3,
    summary: '0 AP: Restores +1 Wound (or clears 1 Flesh Wound) & auto-passes Cool/Bottle this round.',
  },
};

export const CAWDOR_FAITH_ACT_LIST: FaithActDef[] = Object.values(CAWDOR_FAITH_ACTS);

export const WYRD_DISCIPLINE_LABELS: Record<
  WyrdDisciplineId,
  { name: string; color: string; group: 'Universal' | 'Psychoterica' | 'Cult' }
> = {
  biomancy: { name: 'Biomancy', color: '#22c55e', group: 'Universal' },
  chronomancy: { name: 'Chronomancy', color: '#38bdf8', group: 'Universal' },
  pyromancy: { name: 'Pyromancy', color: '#f97316', group: 'Universal' },
  telekinesis: { name: 'Telekinesis', color: '#60a5fa', group: 'Universal' },
  telepathy: { name: 'Telepathy', color: '#a855f7', group: 'Universal' },
  technomancy: { name: 'Technomancy', color: '#eab308', group: 'Universal' },
  madness: { name: 'Madness', color: '#f43f5e', group: 'Psychoterica' },
  delusion: { name: 'Delusion', color: '#14b8a6', group: 'Psychoterica' },
  darkness: { name: 'Darkness', color: '#6366f1', group: 'Psychoterica' },
  cult_warp: { name: 'Cult Warp', color: '#c084fc', group: 'Cult' },
};

/** Powers the caster uses on themself are Simple and attacks are Basic, unless the power says otherwise. */
export function getWyrdPowerAction(id: WyrdPowerId): 'simple' | 'basic' | 'double' {
  const power = WYRD_POWERS[id];
  return power.action ?? (power.targetMode === 'self' ? 'simple' : 'basic');
}

export function getWyrdPowerCost(id: WyrdPowerId): number {
  return getWyrdPowerAction(id) === 'double' ? 2 : 1;
}

export const WYRD_POWERS: Record<WyrdPowerId, WyrdPower> = {
  // ======================== BIOMANCY (6) ========================
  iron_arm: {
    id: 'iron_arm',
    name: 'Iron Arm',
    discipline: 'biomancy',
    houses: ['outcasts', 'genestealer', 'chaos_helot', 'delaque'],
    universal: true,
    targetMode: 'self',
    rangeTiles: 0,
    summary: '1 AP Willpower: Biomantic flesh-hardening grants +2 Strength and +1 Toughness. Continuous.',
  },
  quickening: {
    id: 'quickening',
    name: 'Quickening',
    discipline: 'biomancy',
    houses: ['outcasts', 'genestealer', 'chaos_helot', 'delaque'],
    universal: true,
    targetMode: 'self',
    rangeTiles: 0,
    summary: '1 AP Willpower: +3" Movement and +1 to Weapon Skill, Ballistic Skill and Initiative. Continuous: test Willpower each round to keep it.',
  },
  arachnosis: {
    id: 'arachnosis',
    name: 'Arachnosis',
    discipline: 'biomancy',
    houses: ['outcasts', 'genestealer', 'chaos_helot', 'delaque'],
    universal: true,
    targetMode: 'self',
    rangeTiles: 0,
    summary: '1 AP Willpower: Climb any elevation directly (like Grapple) & melee strikes gain Toxin. Continuous.',
  },
  flesh_mend: {
    id: 'flesh_mend',
    name: 'Mend Flesh',
    discipline: 'biomancy',
    houses: ['outcasts', 'genestealer', 'chaos_helot', 'delaque'],
    universal: true,
    targetMode: 'self',
    rangeTiles: 0,
    summary: '1 AP Willpower: Knits torn tissue — heals +1 Wound, clears 1 Flesh Wound & cures On Fire.',
  },
  hammerhand: {
    id: 'hammerhand',
    name: 'Hammerhand',
    discipline: 'biomancy',
    houses: ['outcasts', 'genestealer', 'chaos_helot', 'delaque'],
    universal: true,
    targetMode: 'self',
    rangeTiles: 0,
    summary: '1 AP Willpower: Fists glow with kinetic force — +2 Strength & Knockback on all melee strikes this round.',
  },
  bio_lightning: {
    id: 'bio_lightning',
    name: 'Bio-Lightning',
    discipline: 'biomancy',
    houses: ['outcasts', 'genestealer', 'chaos_helot', 'delaque'],
    universal: true,
    targetMode: 'enemy',
    rangeTiles: 5,
    summary: '1 AP Willpower: Unleashes crackling bio-arc (S4 AP-1 Shock) hitting target and chaining to 1 nearby enemy.',
  },

  // ======================== CHRONOMANCY (6) ========================
  freeze_time: {
    id: 'freeze_time',
    name: 'Freeze Time',
    discipline: 'chronomancy',
    houses: ['outcasts', 'delaque', 'genestealer', 'chaos_helot'],
    universal: true,
    targetMode: 'self',
    rangeTiles: 0,
    action: 'double',
    summary: '2 AP Willpower: Every enemy within 6" can make only one action in their next activation.',
  },
  chrono_crystal: {
    id: 'chrono_crystal',
    name: 'Chrono-Crystal',
    discipline: 'chronomancy',
    houses: ['outcasts', 'delaque', 'genestealer', 'chaos_helot'],
    universal: true,
    targetMode: 'enemy',
    rangeTiles: 6,
    summary: '1 AP Willpower: Slows target’s temporal flow — inflicts -2 Hit & -1 Move (Chrono-Slow) until next round.',
  },
  echoes_of_the_past: {
    id: 'echoes_of_the_past',
    name: 'Echoes of the Past',
    discipline: 'chronomancy',
    houses: ['outcasts', 'delaque', 'genestealer', 'chaos_helot'],
    universal: true,
    targetMode: 'self',
    rangeTiles: 0,
    summary: '1 AP Willpower: Rewinds momentum — grants +1 Aim precision, clears jammed weapons & heals +1 Flesh Wound.',
  },
  snap_back: {
    id: 'snap_back',
    name: 'Snap Back',
    discipline: 'chronomancy',
    houses: ['outcasts', 'delaque', 'genestealer', 'chaos_helot'],
    universal: true,
    targetMode: 'self',
    rangeTiles: 0,
    summary: '1 AP Willpower: Reverts recent trauma — heals +1 Wound and clears On Fire, Broken, and Concussed.',
  },
  time_warp: {
    id: 'time_warp',
    name: 'Time Warp',
    discipline: 'chronomancy',
    houses: ['outcasts', 'delaque', 'genestealer', 'chaos_helot'],
    universal: true,
    targetMode: 'self',
    rangeTiles: 0,
    summary: '1 AP Willpower: Accelerates local time — grants +2 Move tiles, Pinning immunity & +1 Melee Attack.',
  },
  warp_speed: {
    id: 'warp_speed',
    name: 'Warp Speed',
    discipline: 'chronomancy',
    houses: ['outcasts', 'delaque', 'genestealer', 'chaos_helot'],
    universal: true,
    targetMode: 'self',
    rangeTiles: 0,
    summary: '1 AP Willpower: Steals a heartbeat from tomorrow — refunds the 1 AP spent and grants +1 Aim & +1 Move.',
  },

  // ======================== PYROMANCY (6) ========================
  scouring: {
    id: 'scouring',
    name: 'Scouring',
    discipline: 'pyromancy',
    houses: ['chaos_helot', 'outcasts', 'genestealer'],
    universal: true,
    targetMode: 'enemy',
    rangeTiles: 5,
    summary: '1 AP Willpower: Unleashes warp-fire (S4 AP-1 Blaze) ignoring Cover against a visible enemy within 10".',
  },
  flame_blast: {
    id: 'flame_blast',
    name: 'Flame Blast',
    discipline: 'pyromancy',
    houses: ['outcasts', 'chaos_helot', 'genestealer'],
    universal: true,
    targetMode: 'enemy',
    rangeTiles: 6,
    summary: '1 AP Willpower: Hurls an exploding 3" Blast fireball (S4 AP-1 Blaze) hitting the target and adjacent enemies.',
  },
  fire_shield: {
    id: 'fire_shield',
    name: 'Fire Shield',
    discipline: 'pyromancy',
    houses: ['outcasts', 'chaos_helot', 'genestealer'],
    universal: true,
    targetMode: 'self',
    rangeTiles: 0,
    summary: '1 AP Willpower: Wraps caster in flames — +1 Armor Save, -1 enemy Hit & melee attackers catch On Fire on 4+.',
  },
  molten_beam: {
    id: 'molten_beam',
    name: 'Molten Beam',
    discipline: 'pyromancy',
    houses: ['outcasts', 'chaos_helot', 'genestealer'],
    universal: true,
    targetMode: 'enemy',
    rangeTiles: 6,
    summary: '1 AP Willpower: Superheated searing lance deals an S6 AP-3 Melta strike (2 Dmg) ignoring Cover.',
  },
  spontaneous_combustion: {
    id: 'spontaneous_combustion',
    name: 'Spontaneous Combustion',
    discipline: 'pyromancy',
    houses: ['outcasts', 'chaos_helot', 'genestealer'],
    universal: true,
    targetMode: 'enemy',
    rangeTiles: 6,
    summary: '1 AP Willpower: Ignites target from within — S5 AP-2 automatic Blaze ignition + splash heat to adjacent foes.',
  },
  wall_of_flame: {
    id: 'wall_of_flame',
    name: 'Wall of Flame',
    discipline: 'pyromancy',
    houses: ['outcasts', 'chaos_helot', 'genestealer'],
    universal: true,
    targetMode: 'enemy',
    rangeTiles: 5,
    summary: '1 AP Willpower: Erupts an LOS-blocking smoke/fire screen at target, dealing S3 Blaze to enemies nearby.',
  },

  // ======================== TELEKINESIS (6) ========================
  assail: {
    id: 'assail',
    name: 'Assail',
    discipline: 'telekinesis',
    houses: ['outcasts', 'genestealer', 'delaque', 'chaos_helot'],
    universal: true,
    targetMode: 'enemy',
    rangeTiles: 6,
    summary: '1 AP Willpower: Pins an enemy within 12" and throws them D3" back. No damage.',
  },
  dark_shield: {
    id: 'dark_shield',
    name: 'Force Dome / Dark Shield',
    discipline: 'telekinesis',
    houses: ['chaos_helot', 'outcasts', 'delaque', 'genestealer'],
    universal: true,
    targetMode: 'self',
    rangeTiles: 0,
    summary: '1 AP Willpower: +1 to the saves of the caster and every friend within 3". Continuous.',
  },
  crush: {
    id: 'crush',
    name: 'Telekinetic Crush',
    discipline: 'telekinesis',
    houses: ['outcasts', 'genestealer', 'delaque', 'chaos_helot'],
    universal: true,
    targetMode: 'enemy',
    rangeTiles: 5,
    summary: '1 AP Willpower: Invisible vise deals an S6 AP-3 crushing strike (ignores Cover & inflicts Concussion).',
  },
  force_blast: {
    id: 'force_blast',
    name: 'Force Blast',
    discipline: 'telekinesis',
    houses: ['outcasts', 'genestealer', 'delaque', 'chaos_helot'],
    universal: true,
    targetMode: 'self',
    rangeTiles: 0,
    action: 'basic',
    summary: '1 AP Willpower: Pushes every enemy within 3" directly away by D3+1". No damage.',
  },
  levitation: {
    id: 'levitation',
    name: 'Levitation',
    discipline: 'telekinesis',
    houses: ['outcasts', 'genestealer', 'delaque', 'chaos_helot'],
    universal: true,
    targetMode: 'self',
    rangeTiles: 0,
    summary: '1 AP Willpower: +3" Movement, moves over terrain and up or down any level, and cannot fall. Continuous.',
  },
  shockwave: {
    id: 'shockwave',
    name: 'Psychic Shockwave',
    discipline: 'telekinesis',
    houses: ['outcasts', 'genestealer', 'delaque', 'chaos_helot'],
    universal: true,
    targetMode: 'self',
    rangeTiles: 0,
    summary: '1 AP Willpower: Unleashes a 3-tile radial kinetic pulse around caster — S4 Knockback & Pins all nearby enemies!',
  },

  // ======================== TELEPATHY (6) ========================
  hypnosis: {
    id: 'hypnosis',
    name: 'Hypnosis',
    discipline: 'telepathy',
    houses: ['genestealer', 'delaque', 'outcasts'],
    universal: true,
    targetMode: 'enemy',
    rangeTiles: 6,
    summary: '1 AP Willpower: One enemy within 12" tests Willpower. If they fail, they can only make one Move action in their next activation.',
  },
  mind_control: {
    id: 'mind_control',
    name: 'Telepathic Spike',
    discipline: 'telepathy',
    houses: ['genestealer', 'outcasts', 'delaque'],
    universal: true,
    targetMode: 'enemy',
    rangeTiles: 5,
    summary: '1 AP Willpower: Psychic assault deals an automatic S5 AP-2 mental strike (ignores cover).',
  },
  psychic_shroud: {
    id: 'psychic_shroud',
    name: 'Psychic Shroud',
    discipline: 'telepathy',
    houses: ['delaque', 'genestealer', 'outcasts'],
    universal: true,
    targetMode: 'self',
    rangeTiles: 0,
    summary: '1 AP Willpower: Bends underhive shadows so enemies suffer -2 to Hit this fighter. Continuous.',
  },
  hallucinations: {
    id: 'hallucinations',
    name: 'Hallucinations',
    discipline: 'telepathy',
    houses: ['chaos_helot', 'outcasts', 'delaque'],
    universal: true,
    targetMode: 'enemy',
    rangeTiles: 6,
    summary: '1 AP Willpower: Shatters enemy sanity, inflicting Broken, Pinned & Concussed (Initiative worsened by 2).',
  },
  maddening_visions: {
    id: 'maddening_visions',
    name: 'Maddening Visions',
    discipline: 'telepathy',
    houses: ['outcasts', 'delaque', 'chaos_helot', 'genestealer'],
    universal: true,
    targetMode: 'enemy',
    rangeTiles: 6,
    summary: '1 AP Willpower: Psychic terror wave inflicts Broken & Pinned on target AND adjacent enemies within 2 tiles.',
  },
  terrifying_scream: {
    id: 'terrifying_scream',
    name: 'Terrifying Scream',
    discipline: 'telepathy',
    houses: ['outcasts', 'delaque', 'chaos_helot', 'genestealer'],
    universal: true,
    targetMode: 'self',
    rangeTiles: 0,
    summary: '1 AP Willpower: Mental shriek hits all enemies within 4 tiles — forces Broken morale & strips Overwatch.',
  },

  // ======================== TECHNOMANCY (6) ========================
  sabotage_weapon: {
    id: 'sabotage_weapon',
    name: 'Weapon Jinx',
    discipline: 'technomancy',
    houses: ['outcasts', 'delaque', 'genestealer', 'chaos_helot'],
    universal: true,
    targetMode: 'enemy',
    rangeTiles: 6,
    summary: '1 AP Willpower: Corrupts machine-spirits — immediately jams target’s active weapon and deals an S3 Shock jolt.',
  },
  overcharge_weapon: {
    id: 'overcharge_weapon',
    name: 'Overcharge Weapon',
    discipline: 'technomancy',
    houses: ['outcasts', 'delaque', 'genestealer', 'chaos_helot'],
    universal: true,
    targetMode: 'self',
    rangeTiles: 0,
    summary: '1 AP Willpower: Supercharges gear — clears all jams and grants +1 Strength & -1 AP on attacks this round.',
  },
  machine_curse: {
    id: 'machine_curse',
    name: 'Machine Curse',
    discipline: 'technomancy',
    houses: ['outcasts', 'delaque', 'genestealer', 'chaos_helot'],
    universal: true,
    targetMode: 'enemy',
    rangeTiles: 6,
    summary: '1 AP Willpower: Jams ALL ranged weapons on the target and deals an S4 AP-1 Shock overload.',
  },
  repair_automaton: {
    id: 'repair_automaton',
    name: 'Mend Machine',
    discipline: 'technomancy',
    houses: ['outcasts', 'delaque', 'genestealer', 'chaos_helot'],
    universal: true,
    targetMode: 'self',
    rangeTiles: 0,
    summary: '1 AP Willpower: Clears all Out-of-Ammo jams across allies within 3 tiles and heals +1 Wound on nearest Brute/self.',
  },
  scrambler_field: {
    id: 'scrambler_field',
    name: 'Scrambler Field',
    discipline: 'technomancy',
    houses: ['outcasts', 'delaque', 'genestealer', 'chaos_helot'],
    universal: true,
    targetMode: 'self',
    rangeTiles: 0,
    summary: '1 AP Willpower: Disruptive static aura — enemies suffer -1 Hit shooting caster & nearby enemy Overwatch is stripped.',
  },
  telemetry_link: {
    id: 'telemetry_link',
    name: 'Telemetry Link',
    discipline: 'technomancy',
    houses: ['outcasts', 'delaque', 'genestealer', 'chaos_helot'],
    universal: true,
    targetMode: 'self',
    rangeTiles: 0,
    summary: '1 AP Willpower: Links optics to tactical mesh — grants +2 to Hit & ignores Cover/Pitch Black this round.',
  },

  // ======================== DELAQUE PSYCHOTERICA: MADNESS (3) ========================
  penumbral_mirror: {
    id: 'penumbral_mirror',
    name: 'Penumbral Mirror',
    discipline: 'madness',
    houses: ['delaque'],
    targetMode: 'self',
    rangeTiles: 0,
    summary: 'Delaque Psychoterica: Warps shadow-geometry — gains Levitation (+2 Move), Shroud (-2 Hit) & free Disengage.',
  },
  eternal_slumber: {
    id: 'eternal_slumber',
    name: 'Eternal Slumber',
    discipline: 'madness',
    houses: ['delaque'],
    targetMode: 'enemy',
    rangeTiles: 6,
    summary: 'Delaque Psychoterica: Forces enemy into waking coma — S5 mental shock, Pinned, Concussed & Overwatch stripped.',
  },
  suicidal_embrace: {
    id: 'suicidal_embrace',
    name: 'Suicidal Embrace',
    discipline: 'madness',
    houses: ['delaque'],
    targetMode: 'enemy',
    rangeTiles: 5,
    summary: 'Delaque Psychoterica: Compels victim to turn blade inward — automatic S5 AP-2 strike & Broken morale.',
  },

  // ======================== DELAQUE PSYCHOTERICA: DELUSION (3) ========================
  unbreakable_mirror: {
    id: 'unbreakable_mirror',
    name: 'Unbreakable Mirror',
    discipline: 'delusion',
    houses: ['delaque'],
    targetMode: 'self',
    rangeTiles: 0,
    summary: 'Delaque Psychoterica: Projects phantom duplicates — +2 Armor Save & reflects/cancels the first incoming hit.',
  },
  phantom_whisper: {
    id: 'phantom_whisper',
    name: 'Phantom Whisper',
    discipline: 'delusion',
    houses: ['delaque'],
    targetMode: 'enemy',
    rangeTiles: 7,
    summary: 'Delaque Psychoterica: Long-range dread whisper inflicting Broken morale and Chrono-Slow (-2 Hit) on target.',
  },
  false_orders: {
    id: 'false_orders',
    name: 'False Orders',
    discipline: 'delusion',
    houses: ['delaque'],
    targetMode: 'enemy',
    rangeTiles: 6,
    summary: 'Delaque Psychoterica: Mimics rival leader’s vox — strips Overwatch, knocks target 1 tile out of cover & Pins.',
  },

  // ======================== DELAQUE PSYCHOTERICA: DARKNESS (3) ========================
  spatial_psychosis: {
    id: 'spatial_psychosis',
    name: 'Spatial Psychosis',
    discipline: 'darkness',
    houses: ['delaque'],
    targetMode: 'self',
    rangeTiles: 0,
    summary: 'Delaque Psychoterica: Plunges the dome into Pitch Black darkness and conceals caster in Psychic Shroud!',
  },
  void_siphon: {
    id: 'void_siphon',
    name: 'Void Siphon',
    discipline: 'darkness',
    houses: ['delaque'],
    targetMode: 'enemy',
    rangeTiles: 5,
    summary: 'Delaque Psychoterica: Drains life-force (S4 AP-2) from an enemy and heals +1 Wound on the caster if it wounds!',
  },
  shadow_step: {
    id: 'shadow_step',
    name: 'Shadow Step',
    discipline: 'darkness',
    houses: ['delaque'],
    targetMode: 'self',
    rangeTiles: 0,
    summary: 'Delaque Psychoterica: Dissolves into shadow — drops a 3D Smoke Cloud on self and gains +2 Move & Shroud.',
  },

  // ======================== CULT / CHAOS / GENESTEALER WARP (3) ========================
  warp_strength: {
    id: 'warp_strength',
    name: 'Warp Strength',
    discipline: 'cult_warp',
    houses: ['chaos_helot', 'genestealer'],
    targetMode: 'self',
    rangeTiles: 0,
    summary: 'Cult Warp Power: Channels dark vigor — +2 Strength, +1 Melee Attack & Pinning immunity until next round.',
  },
  mass_hypnosis: {
    id: 'mass_hypnosis',
    name: 'Mass Hypnosis',
    discipline: 'cult_warp',
    houses: ['genestealer'],
    targetMode: 'enemy',
    rangeTiles: 6,
    summary: 'Broodmind Power: Mesmerizes target & all enemies within 2 tiles — Pinned, Concussed & strips Overwatch!',
  },
  warp_flame_storm: {
    id: 'warp_flame_storm',
    name: 'Warp-Flame Storm',
    discipline: 'cult_warp',
    houses: ['chaos_helot'],
    targetMode: 'enemy',
    rangeTiles: 6,
    summary: 'Chaos Witch Power: Calls a roaring S5 AP-2 Blaze 3" Blast of warpfire engulfing target and nearby foes.',
  },
};

export const WYRD_POWER_LIST: WyrdPower[] = Object.values(WYRD_POWERS);

export function getWyrdPowersForFighter(
  houseId: HouseId,
  role: string,
  options?: {
    outcastArchetype?: OutcastArchetypeId | null;
    guildAlliance?: GuildAllianceId | null;
    fighterVariantId?: FighterVariantId | null;
    dramatisId?: DramatisPersonaeId | null;
    customPowers?: WyrdPowerId[];
  }
): WyrdPower[] {
  const result = new Map<WyrdPowerId, WyrdPower>();
  const addList = (list: WyrdPower[]) => {
    for (const p of list) result.set(p.id, p);
  };

  // Thaetos 23-2 (Legendary Wyrd Bounty Hunter) knows all Universal Wyrd Disciplines
  if (options?.dramatisId === 'thaetos_23_2') {
    addList(WYRD_POWER_LIST.filter((p) => p.universal));
  }
  // Psi-Syndica Criminal Alliance grants any gang's Leader all 36 Universal Wyrd Powers
  if (role === 'Leader' && options?.guildAlliance === 'psi_syndica') {
    addList(WYRD_POWER_LIST.filter((p) => p.universal));
  }
  // Underhive Outcasts Elevated Wyrd Leader or Outcast Wyrd Specialist unlocks all 6 Universal Disciplines
  if (
    houseId === 'outcasts' &&
    ((role === 'Leader' && options?.outcastArchetype === 'wyrd') ||
      options?.fighterVariantId === 'outcast_wyrd')
  ) {
    addList(WYRD_POWER_LIST.filter((p) => p.universal));
  }
  // Nomad Stormcaller Specialist channels Weather / Chronomancy / Telekinesis / Telepathy Wyrd arts
  if (houseId === 'nomads' && options?.fighterVariantId === 'nomad_stormcaller') {
    addList(
      WYRD_POWER_LIST.filter(
        (p) =>
          p.discipline === 'chronomancy' ||
          p.discipline === 'telekinesis' ||
          p.discipline === 'telepathy'
      )
    );
  }
  // Chaos Helot Cult Witch / Demagogue
  if (
    houseId === 'chaos_helot' &&
    (role === 'Specialist' || role === 'Leader' || options?.fighterVariantId === 'chaos_witch')
  ) {
    addList(WYRD_POWER_LIST.filter((p) => p.houses.includes('chaos_helot')));
  }
  // House Delaque Master of Shadow, Phantom, Psy-Gheist (Psychoterica + Universal)
  if (
    houseId === 'delaque' &&
    (role === 'Leader' ||
      role === 'Champion' ||
      role === 'Prospect' ||
      options?.fighterVariantId === 'delaque_psy_gheist')
  ) {
    addList(WYRD_POWER_LIST.filter((p) => p.houses.includes('delaque')));
  }
  // Genestealer Cult Adept, Champion, Prospect (Broodmind + Universal)
  if (
    houseId === 'genestealer' &&
    (role === 'Leader' ||
      role === 'Champion' ||
      role === 'Prospect' ||
      options?.fighterVariantId === 'gsc_adept')
  ) {
    addList(WYRD_POWER_LIST.filter((p) => p.houses.includes('genestealer')));
  }
  // Any fighter who explicitly unlocked Wyrd Powers via Campaign progression
  if (options?.customPowers?.length) {
    for (const pid of options.customPowers) {
      if (WYRD_POWERS[pid]) result.set(pid, WYRD_POWERS[pid]);
    }
  }

  return Array.from(result.values());
}

export const HANGERS_ON_CATALOG: Record<HangerOnId, HangerOnDef> = {
  ammo_jack: {
    id: 'ammo_jack',
    name: 'Ammo-Jack',
    kind: 'Hanger-On',
    cost: 50,
    summary: 'Permanent camp armorer: grants +1 to all Ammo & Reload checks for your entire gang.',
  },
  rogue_doc: {
    id: 'rogue_doc',
    name: 'Rogue Doc',
    kind: 'Hanger-On',
    cost: 50,
    summary: 'Permanent medic: treats Recovery and Critical Injuries FREE (0 Cr), so nobody dies at the Doc.',
  },
  slopper: {
    id: 'slopper',
    name: 'Slopper',
    kind: 'Hanger-On',
    cost: 35,
    summary: 'Permanent camp cook: +15 Cr income after every battle and +1 to Seriously Injured recovery.',
  },
  dome_runner: {
    id: 'dome_runner',
    name: 'Dome Runner',
    kind: 'Hanger-On',
    cost: 40,
    summary: 'Permanent underhive guide: +1 Priority Roll on Round 1 & +20 Cr bonus salvage on every battle.',
  },
  propagandist: {
    id: 'propagandist',
    name: 'Propagandist',
    kind: 'Hanger-On',
    cost: 45,
    summary: 'Permanent hype-herald: +1 bonus Reputation after every battle & +1 Cool on Bottle Tests.',
  },
  agitator: {
    id: 'agitator',
    name: 'Agitator',
    kind: 'Hanger-On',
    cost: 40,
    summary: 'Permanent outlaw rabble-rouser: +1 to Rare Trade Rolls & recruits Hive Scum / Juves at -10 Cr.',
  },
  whisper_merchant: {
    id: 'whisper_merchant',
    name: 'Whisper Merchant',
    kind: 'Hanger-On',
    cost: 45,
    summary: 'Permanent intel broker: +1 Rare Trade Roll & +1 Priority Roll every round.',
  },
  scabber: {
    id: 'scabber',
    name: 'Scabber',
    kind: 'Hanger-On',
    cost: 35,
    summary: 'Permanent scrap peddler: -15% Black Market pricing & +20 Cr post-battle salvage.',
  },
  cadaver_merchant: {
    id: 'cadaver_merchant',
    name: 'Cadaver Merchant',
    kind: 'Hanger-On',
    cost: 40,
    summary: 'Permanent flesh-broker: pays +20 Cr for every enemy fighter taken Out of Action.',
  },
  bullet_merchant: {
    id: 'bullet_merchant',
    name: 'Bullet Merchant',
    kind: 'Hanger-On',
    cost: 45,
    summary: 'Permanent munitions dealer: -20% Weapon Attachment cost & +1 Ammo check gang-wide.',
  },
  hive_watcher: {
    id: 'hive_watcher',
    name: 'Hive Watcher',
    kind: 'Hanger-On',
    cost: 35,
    summary: 'Permanent lookout: +1 Round 1 Priority & grants +1 Cool against Ambush/Bottle tests.',
  },
  chymist: {
    id: 'chymist',
    name: 'Clan Chymist',
    kind: 'Hanger-On',
    cost: 55,
    summary: 'Permanent alchemist: -50% Chem Elixir cost & +1 Wound survival for chem-enhanced fighters.',
  },
  heretek: {
    id: 'heretek',
    name: 'Rogue Heretek',
    kind: 'Hanger-On',
    cost: 60,
    summary: 'Permanent dark tech-priest: prevents Unstable weapon overheats & -15% Bionics cost.',
  },
  hive_scum: {
    id: 'hive_scum',
    name: 'Hive Scum Merc',
    kind: 'Hired Gun',
    cost: 30,
    summary: 'Recruits an expendable mercenary Ganger armed with dual autopistols into your roster.',
  },
  bounty_hunter: {
    id: 'bounty_hunter',
    name: 'Underhive Bounty Hunter',
    kind: 'Hired Gun',
    cost: 65,
    summary: 'Recruits an elite veteran Specialist with a Boltgun, Power Sword & Photo-Goggles.',
  },
  pit_slave_merc: {
    id: 'pit_slave_merc',
    name: 'Pit Slave Gladiator',
    kind: 'Hired Gun',
    cost: 75,
    summary: 'Recruits a cyber-armed Pit Slave Champion with Servo Claw, Chainaxe & Bionic Arm.',
  },
};

export const HANGERS_ON_LIST: HangerOnDef[] = Object.values(HANGERS_ON_CATALOG);

export const ESCHER_CHEMS = [
  {
    id: 'night_night',
    name: 'Night Night Elixir',
    cost: 25,
    effect: '+1 Injury survival & ignores first Flesh Wound in battle.',
  },
  {
    id: 'frenzon_mix',
    name: 'Hyper-Frenzon Brew',
    cost: 25,
    effect: 'Starts Round 1 Stimmed (+1 Move, +1 S, +1 A, Pin immune).',
  },
  {
    id: 'bane_venom',
    name: 'Bane Toxin Vial',
    cost: 25,
    effect: 'Adds +1 Strength & +1 Wound roll bonus to melee/Toxin strikes.',
  },
  {
    id: 'icrotic_slime',
    name: 'Icrotic Slime Tonic',
    cost: 30,
    effect: 'Grants +1 Move, +1 Toughness & immune to Broken morale this battle.',
  },
  {
    id: 'acidic_blood',
    name: 'Pyro-Acid Blood Elixir',
    cost: 30,
    effect: 'Melee attackers suffer automatic S3 AP-1 acid splash on hits.',
  },
] as const;
