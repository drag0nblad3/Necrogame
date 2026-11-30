import {
  BionicDef,
  BionicId,
  ExoticBeastDef,
  ExoticBeastId,
  FaithActDef,
  FaithActId,
  HangerOnDef,
  HangerOnId,
  HouseId,
  LegendaryNameDef,
  LegendaryNameId,
  SquatAncestryDef,
  SquatAncestryId,
  WargearId,
  WargearItem,
  WeaponAttachmentDef,
  WeaponAttachmentId,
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
    shortTag: 'Field',
    description: 'Generates a 5+ Invulnerable Field Save that completely ignores enemy weapon AP.',
  },
  grapple_launcher: {
    id: 'grapple_launcher',
    name: 'Grapple Launcher',
    cost: 30,
    rarity: 'Common',
    shortTag: 'Grap',
    description: 'Ascend or descend any gantry elevation directly without needing stairs or ladders.',
  },
  assault_shield: {
    id: 'assault_shield',
    name: 'Subjugator Vigilance Shield',
    cost: 35,
    rarity: 'Common',
    shortTag: 'Shield',
    description: 'Heavy riot shield granting +2 Armor Save vs attacks within the fighter’s frontal 180° arc.',
  },
};

export const WARGEAR_LIST: WargearItem[] = Object.values(WARGEAR_CATALOG);

export const EXOTIC_BEASTS: Record<ExoticBeastId, ExoticBeastDef> = {
  phyrr_cat: {
    id: 'phyrr_cat',
    name: 'Phyrr Cat',
    cost: 55,
    houses: ['escher'],
    shortTag: 'Phyrr',
    summary: 'Razor-clawed feline companion: +1 Melee Attack with Rending (+1 Dmg on Wound 6) & +1 Initiative.',
  },
  sumpkroc: {
    id: 'sumpkroc',
    name: 'Sumpkroc',
    cost: 60,
    houses: ['goliath', 'corpsegrinder'],
    shortTag: 'Kroc',
    summary: 'Armored sump reptile: +1 Max Wound & +1 ferocious S5 Melee bite attack.',
  },
  cyber_mastiff: {
    id: 'cyber_mastiff',
    name: 'Hardcase Cyber-Mastiff',
    cost: 50,
    houses: ['orlock', 'enforcers', 'squats'],
    shortTag: 'Mastiff',
    summary: 'Guard hound: +1 Melee Attack & spots hidden enemies within 4 tiles during Pitch Black or Ash Storms.',
  },
  sheen_bird: {
    id: 'sheen_bird',
    name: 'Cawdor Sheen Bird',
    cost: 40,
    houses: ['cawdor', 'nomads'],
    shortTag: 'Sheen',
    summary: 'Clockwork avian spotter: +1 to Hit within 6 tiles and ignores Partial Cover.',
  },
  psychic_familiar: {
    id: 'psychic_familiar',
    name: 'Psychic Familiar',
    cost: 35,
    houses: ['genestealer', 'delaque'],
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
  dumdum_rounds: {
    id: 'dumdum_rounds',
    name: 'Dum-Dum Rounds',
    cost: 10,
    rarity: 'Common',
    shortTag: 'DumDum',
    summary: 'Hollow-point slugs: +1 Strength on Stub, Pistol & Autogun shots.',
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

export const WYRD_POWERS: Record<WyrdPowerId, WyrdPower> = {
  hypnosis: {
    id: 'hypnosis',
    name: 'Hypnosis (Wyrd)',
    houses: ['genestealer', 'delaque'],
    targetMode: 'enemy',
    rangeTiles: 6,
    summary: '1 AP Willpower test: forces a visible enemy within 12" to become Pinned & Concussed (-1 AP).',
  },
  mind_control: {
    id: 'mind_control',
    name: 'Telepathic Spike (Wyrd)',
    houses: ['genestealer'],
    targetMode: 'enemy',
    rangeTiles: 5,
    summary: '1 AP Willpower test: psychic assault deals an automatic S5 AP-2 mental strike (ignores cover).',
  },
  psychic_shroud: {
    id: 'psychic_shroud',
    name: 'Psychic Shroud (Wyrd)',
    houses: ['delaque', 'genestealer'],
    targetMode: 'self',
    rangeTiles: 0,
    summary: '1 AP Willpower test: bends underhive shadows so enemies suffer -2 to Hit this fighter until next round.',
  },
};

export const WYRD_POWER_LIST: WyrdPower[] = Object.values(WYRD_POWERS);

export function getWyrdPowersForFighter(houseId: HouseId, role: string): WyrdPower[] {
  if (role !== 'Leader' && role !== 'Champion') return [];
  return WYRD_POWER_LIST.filter((p) => p.houses.includes(houseId));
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
    summary: 'Permanent medic: treats Recovery injuries FREE (0 Cr) with zero risk of Doc Malpractice.',
  },
  slopper: {
    id: 'slopper',
    name: 'Slopper',
    kind: 'Hanger-On',
    cost: 35,
    summary: 'Permanent camp cook: +15 Cr income after every battle and +1 to Seriously Injured recovery.',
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
] as const;

