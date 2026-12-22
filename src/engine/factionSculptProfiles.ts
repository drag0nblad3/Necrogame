import {
  AbhumanLineageId,
  BruteVariantId,
  FighterRole,
  HouseId,
  SkirmishFighter,
} from '../types/game';
import { HOUSES } from '../data/houses';
import { inferFighterSpyrerRig, SpyrerRigId } from '../data/equipmentLists';
import { getDefaultBruteForHouse } from '../data/expansionContent';

export type UniversalHeadVariantId =
  | 'queen_mohawk'
  | 'liberty_spikes'
  | 'undercut_sweep'
  | 'battle_braids'
  | 'topknot_shave'
  | 'wild_mane'
  | 'chem_dreads'
  | 'biker_quiff'
  | 'scarred_buzzcut'
  | 'muttonchops_vet'
  | 'braided_beard_bare'
  | 'bionic_veteran'
  | 'chem_rebreather'
  | 'skull_mask'
  | 'visor_helm'
  | 'goggled_diadem'
  | 'forge_mohawk'
  | 'butcher_helm'
  | 'squat_beard_helm'
  | 'hooded_cowl'
  | 'shadow_bald_optics'
  | 'hybrid_ridged';

export interface UniversalHeadMeta {
  id: UniversalHeadVariantId;
  label: string;
  summary: string;
}

export const UNIVERSAL_HEAD_VARIANTS: UniversalHeadMeta[] = [
  {
    id: 'queen_mohawk',
    label: 'Punk Mohawk',
    summary: 'Sharp cheekbones, swept layered punk mohawk & braided nape tail',
  },
  {
    id: 'liberty_spikes',
    label: 'Liberty Spikes',
    summary: 'Towering fanned punk liberty spikes, brow piercings & ear rings',
  },
  {
    id: 'undercut_sweep',
    label: 'Punk Undercut',
    summary: 'Shaved-side punk undercut with sweeping layered hair & cheek scar',
  },
  {
    id: 'battle_braids',
    label: 'War Braids',
    summary: 'Sculpted features with twin heavy shoulder braids & brass rings',
  },
  {
    id: 'topknot_shave',
    label: 'War Topknot',
    summary: 'High cinched topknot plume, shaved temples & grimdark bandana',
  },
  {
    id: 'wild_mane',
    label: 'Wild Mane',
    summary: 'Windswept layered outlaw mane & battle-scarred jaw',
  },
  {
    id: 'chem_dreads',
    label: 'Hive Dreads',
    summary: 'Clustered heavy underhive dreadlocks bound with iron rings',
  },
  {
    id: 'biker_quiff',
    label: 'Iron Quiff',
    summary: 'Swept industrial biker quiff, welding goggles pushed on brow & tough jaw',
  },
  {
    id: 'scarred_buzzcut',
    label: 'Scarred Vet',
    summary: 'Grizzled buzzcut veteran with heavy scars, stubble & ear-comms',
  },
  {
    id: 'muttonchops_vet',
    label: 'Iron Chops',
    summary: 'Swept hair, thick industrial muttonchops, handlebar mustache & brow goggles',
  },
  {
    id: 'braided_beard_bare',
    label: 'Braided Beard',
    summary: 'Bare scarred brow with heavy triple-braided beard & brass clasps',
  },
  {
    id: 'bionic_veteran',
    label: 'Bionic Optic',
    summary: 'Weathered veteran jaw, monocular augmetic optic & temple conduit cable',
  },
  {
    id: 'chem_rebreather',
    label: 'Rebreather',
    summary: 'Dual-canister chem respirator with collar hoses & forehead goggles',
  },
  {
    id: 'skull_mask',
    label: 'Skull Mask',
    summary: 'Sculpted bone half-skull war mask, metallic brow crest & twin braids',
  },
  {
    id: 'visor_helm',
    label: 'Visor Helm',
    summary: 'Faceted tactical carapace helmet, wraparound glowing visor & comms aerial',
  },
  {
    id: 'goggled_diadem',
    label: 'Goggled Crest',
    summary: 'Scarred face, low-slung tactical eye-goggles & ornate metal brow crest',
  },
  {
    id: 'forge_mohawk',
    label: 'Forge Mohawk',
    summary: 'Heavy square jaw, riveted iron chin-guard & bolted industrial crest',
  },
  {
    id: 'butcher_helm',
    label: 'Butcher Mask',
    summary: 'Horned iron flensing cage-helm with vertical grille & hanging cheek chains',
  },
  {
    id: 'squat_beard_helm',
    label: 'Beard & Helm',
    summary: 'Stout mining visor-helm paired with a heavy sculpted braided beard & brass clasps',
  },
  {
    id: 'hooded_cowl',
    label: 'Hooded Cowl',
    summary: 'Seamless cloth hood flowing into neck cowl & shoulder mantle over shadowed eyes',
  },
  {
    id: 'shadow_bald_optics',
    label: 'Stalker Optics',
    summary: 'Gaunt bald cranium, twin recessed spy-goggles & cranial data-jacks',
  },
  {
    id: 'hybrid_ridged',
    label: 'Chitin Ridge',
    summary: 'Pronounced ribbed xenos forehead ridges, brow plates & mining collar',
  },
];

export type TorsoArmorStyle =
  | 'cuirass_corset'
  | 'furnace_plate'
  | 'bodiglove_tech'
  | 'biker_vest'
  | 'tattered_robe'
  | 'collared_coat'
  | 'riot_carapace'
  | 'butcher_harness'
  | 'nomad_wrap'
  | 'exo_mining'
  | 'spyrer_exo'
  | 'mining_hybrid'
  | 'chaos_plate'
  | 'bounty_duster'
  | 'scum_patchwork';

export type LowerGarmentStyle =
  | 'battle_skirt'
  | 'heavy_greaves'
  | 'tech_leggings'
  | 'biker_boots'
  | 'long_coat'
  | 'tattered_cassock'
  | 'butcher_apron'
  | 'work_trousers';

export type CloakMantleStyle =
  | 'feathered_mantle'
  | 'trench_coat'
  | 'ash_cloak'
  | 'fur_pelt'
  | 'tattered_shroud'
  | 'spyrer_fins'
  | 'shoulder_cape'
  | 'none';

export type BackPackStyle =
  | 'chem_tanks'
  | 'furnace_stacks'
  | 'rad_reactor'
  | 'ammo_pack'
  | 'relic_brazier'
  | 'stealth_spine'
  | 'enforcer_comms'
  | 'butcher_hooks'
  | 'waste_canteen'
  | 'mining_core'
  | 'spyrer_thruster'
  | 'cult_manifold'
  | 'chaos_icon'
  | 'bounty_rig'
  | 'scav_pack';

export interface BodyProportions {
  heightScale: number;
  legRatio: number;
  torsoRatio: number;
  hipWidth: number;
  waistWidth: number;
  chestWidth: number;
  chestDepth: number;
  shoulderSpan: number;
  armThickness: number;
  legThickness: number;
  headScale: number;
  hunch: number;
  bustCurve: number;
  neckThickness: number;
}

export interface ModularEquipmentFlags {
  backPack: boolean;
  cloakOrMantle: boolean;
  beltGear: boolean;
  heavyCarapace: boolean;
}

export const DEFAULT_MODULAR_EQUIPMENT: ModularEquipmentFlags = {
  backPack: true,
  cloakOrMantle: true,
  beltGear: true,
  heavyCarapace: false,
};

export interface FactionSculptProfile {
  houseId: HouseId;
  proportions: BodyProportions;
  torsoStyle: TorsoArmorStyle;
  lowerStyle: LowerGarmentStyle;
  cloakStyle: CloakMantleStyle;
  packStyle: BackPackStyle;
  armorHex: number;
  clothHex: number;
  leatherHex: number;
  trimHex: number;
  accentHex: number;
  hairHex: number;
  skinPalette: number[];
  armorMetalness: number;
  armorRoughness: number;
  bareArms: boolean;
  bareMidriffOrThigh: boolean;
  hasChains: boolean;
  hasFurPelt: boolean;
  hasPuritySeals: boolean;
  hasTrophies: boolean;
  hasWeaponSling: boolean;
  headPool: UniversalHeadVariantId[];
  leaderHead: UniversalHeadVariantId;
  bruteHead: UniversalHeadVariantId;
}

export const FACTION_SCULPT_PROFILES: Record<HouseId, FactionSculptProfile> = {
  escher: {
    houseId: 'escher',
    proportions: {
      heightScale: 1.05,
      legRatio: 1.12,
      torsoRatio: 0.96,
      hipWidth: 0.98,
      waistWidth: 0.76,
      chestWidth: 0.93,
      chestDepth: 0.90,
      shoulderSpan: 0.91,
      armThickness: 0.86,
      legThickness: 0.90,
      headScale: 0.90,
      hunch: 0.02,
      bustCurve: 1.0,
      neckThickness: 0.85,
    },
    torsoStyle: 'cuirass_corset',
    lowerStyle: 'battle_skirt',
    cloakStyle: 'feathered_mantle',
    packStyle: 'chem_tanks',
    armorHex: 0x3b1246,
    clothHex: 0xb91c8c,
    leatherHex: 0x261428,
    trimHex: 0xd9a036,
    accentHex: 0xfacc15,
    hairHex: 0xf43f5e,
    skinPalette: [0xe3b89c, 0xd49f7d, 0xb57c59, 0x8a563b, 0xebd0bd],
    armorMetalness: 0.58,
    armorRoughness: 0.34,
    bareArms: true,
    bareMidriffOrThigh: true,
    hasChains: false,
    hasFurPelt: false,
    hasPuritySeals: false,
    hasTrophies: true,
    hasWeaponSling: true,
    headPool: [
      'queen_mohawk',
      'liberty_spikes',
      'undercut_sweep',
      'battle_braids',
      'topknot_shave',
      'wild_mane',
      'skull_mask',
      'goggled_diadem',
      'bionic_veteran',
    ],
    leaderHead: 'queen_mohawk',
    bruteHead: 'butcher_helm',
  },
  goliath: {
    houseId: 'goliath',
    proportions: {
      heightScale: 1.18,
      legRatio: 1.02,
      torsoRatio: 1.14,
      hipWidth: 1.16,
      waistWidth: 1.04,
      chestWidth: 1.44,
      chestDepth: 1.36,
      shoulderSpan: 1.38,
      armThickness: 1.44,
      legThickness: 1.34,
      headScale: 0.88,
      hunch: 0.08,
      bustCurve: 0.0,
      neckThickness: 1.38,
    },
    torsoStyle: 'furnace_plate',
    lowerStyle: 'heavy_greaves',
    cloakStyle: 'fur_pelt',
    packStyle: 'furnace_stacks',
    armorHex: 0xb22818,
    clothHex: 0x262c36,
    leatherHex: 0x422618,
    trimHex: 0xd9a226,
    accentHex: 0xff8c1a,
    hairHex: 0xef4444,
    skinPalette: [0xd49268, 0xbf7c54, 0xa36644, 0xdba27d, 0x8b543a],
    armorMetalness: 0.76,
    armorRoughness: 0.38,
    bareArms: true,
    bareMidriffOrThigh: false,
    hasChains: true,
    hasFurPelt: true,
    hasPuritySeals: false,
    hasTrophies: true,
    hasWeaponSling: true,
    headPool: [
      'forge_mohawk',
      'liberty_spikes',
      'scarred_buzzcut',
      'topknot_shave',
      'bionic_veteran',
      'chem_rebreather',
      'butcher_helm',
    ],
    leaderHead: 'forge_mohawk',
    bruteHead: 'forge_mohawk',
  },
  vansaar: {
    houseId: 'vansaar',
    proportions: {
      heightScale: 1.03,
      legRatio: 1.06,
      torsoRatio: 1.0,
      hipWidth: 0.96,
      waistWidth: 0.89,
      chestWidth: 1.05,
      chestDepth: 1.02,
      shoulderSpan: 1.04,
      armThickness: 0.98,
      legThickness: 0.98,
      headScale: 0.90,
      hunch: 0.01,
      bustCurve: 0.25,
      neckThickness: 0.98,
    },
    torsoStyle: 'bodiglove_tech',
    lowerStyle: 'tech_leggings',
    cloakStyle: 'spyrer_fins',
    packStyle: 'rad_reactor',
    armorHex: 0x155e75,
    clothHex: 0x172538,
    leatherHex: 0x1e293b,
    trimHex: 0xcbd5e1,
    accentHex: 0x22d3ee,
    hairHex: 0x38bdf8,
    skinPalette: [0xd9b8a2, 0xc9a38b, 0xe4cbb8, 0xb48a72],
    armorMetalness: 0.78,
    armorRoughness: 0.25,
    bareArms: false,
    bareMidriffOrThigh: false,
    hasChains: false,
    hasFurPelt: false,
    hasPuritySeals: false,
    hasTrophies: false,
    hasWeaponSling: true,
    headPool: [
      'visor_helm',
      'undercut_sweep',
      'bionic_veteran',
      'shadow_bald_optics',
      'goggled_diadem',
      'scarred_buzzcut',
    ],
    leaderHead: 'visor_helm',
    bruteHead: 'visor_helm',
  },
  orlock: {
    houseId: 'orlock',
    proportions: {
      heightScale: 1.02,
      legRatio: 1.02,
      torsoRatio: 1.03,
      hipWidth: 1.04,
      waistWidth: 0.98,
      chestWidth: 1.14,
      chestDepth: 1.12,
      shoulderSpan: 1.13,
      armThickness: 1.14,
      legThickness: 1.10,
      headScale: 0.92,
      hunch: 0.04,
      bustCurve: 0.0,
      neckThickness: 1.12,
    },
    torsoStyle: 'biker_vest',
    lowerStyle: 'biker_boots',
    cloakStyle: 'shoulder_cape',
    packStyle: 'ammo_pack',
    armorHex: 0x455160,
    clothHex: 0x542c17,
    leatherHex: 0x361e12,
    trimHex: 0xf5b800,
    accentHex: 0xfacc15,
    hairHex: 0x292524,
    skinPalette: [0xd6a483, 0xc28e6c, 0xa87150, 0x85553b, 0xe0b599],
    armorMetalness: 0.64,
    armorRoughness: 0.44,
    bareArms: false,
    bareMidriffOrThigh: false,
    hasChains: true,
    hasFurPelt: false,
    hasPuritySeals: false,
    hasTrophies: true,
    hasWeaponSling: true,
    headPool: [
      'biker_quiff',
      'muttonchops_vet',
      'goggled_diadem',
      'scarred_buzzcut',
      'bionic_veteran',
      'chem_rebreather',
      'forge_mohawk',
      'wild_mane',
    ],
    leaderHead: 'biker_quiff',
    bruteHead: 'chem_rebreather',
  },
  cawdor: {
    houseId: 'cawdor',
    proportions: {
      heightScale: 0.99,
      legRatio: 1.01,
      torsoRatio: 0.98,
      hipWidth: 0.94,
      waistWidth: 0.88,
      chestWidth: 0.96,
      chestDepth: 0.96,
      shoulderSpan: 0.95,
      armThickness: 0.93,
      legThickness: 0.94,
      headScale: 0.90,
      hunch: 0.14,
      bustCurve: 0.0,
      neckThickness: 0.94,
    },
    torsoStyle: 'tattered_robe',
    lowerStyle: 'tattered_cassock',
    cloakStyle: 'tattered_shroud',
    packStyle: 'relic_brazier',
    armorHex: 0x4b4540,
    clothHex: 0x73451c,
    leatherHex: 0x3f2918,
    trimHex: 0xb4761c,
    accentHex: 0xfacc15,
    hairHex: 0x44403c,
    skinPalette: [0xcfa68a, 0xbb8f72, 0xd8b9a3, 0x9b7257],
    armorMetalness: 0.48,
    armorRoughness: 0.72,
    bareArms: false,
    bareMidriffOrThigh: false,
    hasChains: true,
    hasFurPelt: false,
    hasPuritySeals: true,
    hasTrophies: true,
    hasWeaponSling: true,
    headPool: [
      'hooded_cowl',
      'chem_dreads',
      'wild_mane',
      'skull_mask',
      'scarred_buzzcut',
      'chem_rebreather',
    ],
    leaderHead: 'hooded_cowl',
    bruteHead: 'hooded_cowl',
  },
  delaque: {
    houseId: 'delaque',
    proportions: {
      heightScale: 1.14,
      legRatio: 1.13,
      torsoRatio: 1.04,
      hipWidth: 0.88,
      waistWidth: 0.80,
      chestWidth: 0.90,
      chestDepth: 0.86,
      shoulderSpan: 0.93,
      armThickness: 0.85,
      legThickness: 0.86,
      headScale: 0.88,
      hunch: 0.09,
      bustCurve: 0.0,
      neckThickness: 0.86,
    },
    torsoStyle: 'collared_coat',
    lowerStyle: 'long_coat',
    cloakStyle: 'trench_coat',
    packStyle: 'stealth_spine',
    armorHex: 0x0f172a,
    clothHex: 0x11363a,
    leatherHex: 0x141923,
    trimHex: 0x0d9488,
    accentHex: 0x2dd4bf,
    hairHex: 0x1e293b,
    skinPalette: [0xd6dadf, 0xc4c9d1, 0xe1e4ea, 0xb6bcc6],
    armorMetalness: 0.44,
    armorRoughness: 0.52,
    bareArms: false,
    bareMidriffOrThigh: false,
    hasChains: false,
    hasFurPelt: false,
    hasPuritySeals: false,
    hasTrophies: false,
    hasWeaponSling: true,
    headPool: ['shadow_bald_optics', 'chem_rebreather', 'visor_helm', 'bionic_veteran', 'hooded_cowl'],
    leaderHead: 'shadow_bald_optics',
    bruteHead: 'shadow_bald_optics',
  },
  enforcers: {
    houseId: 'enforcers',
    proportions: {
      heightScale: 1.08,
      legRatio: 1.03,
      torsoRatio: 1.06,
      hipWidth: 1.08,
      waistWidth: 0.99,
      chestWidth: 1.20,
      chestDepth: 1.18,
      shoulderSpan: 1.18,
      armThickness: 1.16,
      legThickness: 1.16,
      headScale: 0.94,
      hunch: 0.01,
      bustCurve: 0.0,
      neckThickness: 1.14,
    },
    torsoStyle: 'riot_carapace',
    lowerStyle: 'heavy_greaves',
    cloakStyle: 'shoulder_cape',
    packStyle: 'enforcer_comms',
    armorHex: 0x1d3557,
    clothHex: 0x111827,
    leatherHex: 0x1f2937,
    trimHex: 0xd4a024,
    accentHex: 0xfbbf24,
    hairHex: 0x1e293b,
    skinPalette: [0xd6a587, 0xbe8b6c, 0x9b6b4f],
    armorMetalness: 0.74,
    armorRoughness: 0.3,
    bareArms: false,
    bareMidriffOrThigh: false,
    hasChains: false,
    hasFurPelt: false,
    hasPuritySeals: true,
    hasTrophies: false,
    hasWeaponSling: true,
    headPool: ['visor_helm', 'scarred_buzzcut', 'bionic_veteran', 'chem_rebreather', 'goggled_diadem'],
    leaderHead: 'visor_helm',
    bruteHead: 'visor_helm',
  },
  corpsegrinder: {
    houseId: 'corpsegrinder',
    proportions: {
      heightScale: 1.12,
      legRatio: 1.03,
      torsoRatio: 1.08,
      hipWidth: 1.08,
      waistWidth: 0.94,
      chestWidth: 1.28,
      chestDepth: 1.22,
      shoulderSpan: 1.24,
      armThickness: 1.24,
      legThickness: 1.18,
      headScale: 0.96,
      hunch: 0.16,
      bustCurve: 0.0,
      neckThickness: 1.24,
    },
    torsoStyle: 'butcher_harness',
    lowerStyle: 'butcher_apron',
    cloakStyle: 'fur_pelt',
    packStyle: 'butcher_hooks',
    armorHex: 0x252224,
    clothHex: 0x6b1d1b,
    leatherHex: 0x361c17,
    trimHex: 0xd8ccb6,
    accentHex: 0xff1e2d,
    hairHex: 0x1c1917,
    skinPalette: [0xd0b7aa, 0xbfa397, 0xae9084, 0xdac4b8],
    armorMetalness: 0.68,
    armorRoughness: 0.56,
    bareArms: true,
    bareMidriffOrThigh: false,
    hasChains: true,
    hasFurPelt: true,
    hasPuritySeals: false,
    hasTrophies: true,
    hasWeaponSling: false,
    headPool: ['butcher_helm', 'skull_mask', 'chem_dreads', 'forge_mohawk', 'liberty_spikes', 'hooded_cowl'],
    leaderHead: 'butcher_helm',
    bruteHead: 'butcher_helm',
  },
  nomads: {
    houseId: 'nomads',
    proportions: {
      heightScale: 1.03,
      legRatio: 1.07,
      torsoRatio: 0.99,
      hipWidth: 0.96,
      waistWidth: 0.89,
      chestWidth: 1.02,
      chestDepth: 1.00,
      shoulderSpan: 1.02,
      armThickness: 0.96,
      legThickness: 0.98,
      headScale: 0.91,
      hunch: 0.10,
      bustCurve: 0.0,
      neckThickness: 0.98,
    },
    torsoStyle: 'nomad_wrap',
    lowerStyle: 'long_coat',
    cloakStyle: 'ash_cloak',
    packStyle: 'waste_canteen',
    armorHex: 0x455430,
    clothHex: 0x7c4d25,
    leatherHex: 0x4b2e19,
    trimHex: 0xa16207,
    accentHex: 0xa3e635,
    hairHex: 0x44403c,
    skinPalette: [0xb48b6c, 0x9e7457, 0x876045],
    armorMetalness: 0.42,
    armorRoughness: 0.62,
    bareArms: false,
    bareMidriffOrThigh: false,
    hasChains: false,
    hasFurPelt: true,
    hasPuritySeals: false,
    hasTrophies: true,
    hasWeaponSling: true,
    headPool: ['hooded_cowl', 'chem_rebreather', 'wild_mane', 'chem_dreads', 'goggled_diadem', 'skull_mask'],
    leaderHead: 'hooded_cowl',
    bruteHead: 'chem_rebreather',
  },
  squats: {
    houseId: 'squats',
    proportions: {
      heightScale: 0.86,
      legRatio: 0.78,
      torsoRatio: 1.08,
      hipWidth: 1.24,
      waistWidth: 1.22,
      chestWidth: 1.34,
      chestDepth: 1.34,
      shoulderSpan: 1.30,
      armThickness: 1.28,
      legThickness: 1.28,
      headScale: 1.08,
      hunch: 0.03,
      bustCurve: 0.0,
      neckThickness: 1.34,
    },
    torsoStyle: 'exo_mining',
    lowerStyle: 'heavy_greaves',
    cloakStyle: 'fur_pelt',
    packStyle: 'mining_core',
    armorHex: 0xb4690e,
    clothHex: 0x334155,
    leatherHex: 0x4a2c18,
    trimHex: 0xd4af37,
    accentHex: 0x38bdf8,
    hairHex: 0xb45309,
    skinPalette: [0xdba788, 0xc89272, 0xe4baa0, 0xb07c5e],
    armorMetalness: 0.76,
    armorRoughness: 0.34,
    bareArms: false,
    bareMidriffOrThigh: false,
    hasChains: false,
    hasFurPelt: true,
    hasPuritySeals: false,
    hasTrophies: true,
    hasWeaponSling: true,
    headPool: ['squat_beard_helm', 'braided_beard_bare', 'muttonchops_vet', 'goggled_diadem', 'visor_helm', 'bionic_veteran'],
    leaderHead: 'squat_beard_helm',
    bruteHead: 'visor_helm',
  },
  spyrers: {
    houseId: 'spyrers',
    proportions: {
      heightScale: 1.13,
      legRatio: 1.11,
      torsoRatio: 1.04,
      hipWidth: 0.98,
      waistWidth: 0.85,
      chestWidth: 1.14,
      chestDepth: 1.10,
      shoulderSpan: 1.16,
      armThickness: 1.08,
      legThickness: 1.06,
      headScale: 0.90,
      hunch: 0.05,
      bustCurve: 0.35,
      neckThickness: 1.02,
    },
    torsoStyle: 'spyrer_exo',
    lowerStyle: 'tech_leggings',
    cloakStyle: 'spyrer_fins',
    packStyle: 'spyrer_thruster',
    armorHex: 0x2e2a72,
    clothHex: 0x17153b,
    leatherHex: 0x1e1b4b,
    trimHex: 0xe0b24c,
    accentHex: 0xf43f5e,
    hairHex: 0xe2e8f0,
    skinPalette: [0xe0c8b8],
    armorMetalness: 0.88,
    armorRoughness: 0.2,
    bareArms: false,
    bareMidriffOrThigh: false,
    hasChains: false,
    hasFurPelt: false,
    hasPuritySeals: false,
    hasTrophies: true,
    hasWeaponSling: false,
    headPool: ['visor_helm', 'undercut_sweep', 'topknot_shave', 'skull_mask', 'goggled_diadem'],
    leaderHead: 'visor_helm',
    bruteHead: 'visor_helm',
  },
  genestealer: {
    houseId: 'genestealer',
    proportions: {
      heightScale: 1.01,
      legRatio: 1.0,
      torsoRatio: 1.02,
      hipWidth: 1.02,
      waistWidth: 0.95,
      chestWidth: 1.12,
      chestDepth: 1.12,
      shoulderSpan: 1.11,
      armThickness: 1.08,
      legThickness: 1.06,
      headScale: 0.96,
      hunch: 0.14,
      bustCurve: 0.0,
      neckThickness: 1.08,
    },
    torsoStyle: 'mining_hybrid',
    lowerStyle: 'work_trousers',
    cloakStyle: 'tattered_shroud',
    packStyle: 'cult_manifold',
    armorHex: 0x452459,
    clothHex: 0x475569,
    leatherHex: 0x2d2438,
    trimHex: 0xd97706,
    accentHex: 0xc084fc,
    hairHex: 0x27272a,
    skinPalette: [0xb9a1c4, 0xa88eb8, 0xc7b2d1, 0x967ea8],
    armorMetalness: 0.58,
    armorRoughness: 0.5,
    bareArms: false,
    bareMidriffOrThigh: false,
    hasChains: true,
    hasFurPelt: false,
    hasPuritySeals: false,
    hasTrophies: true,
    hasWeaponSling: true,
    headPool: ['hybrid_ridged', 'chem_rebreather', 'scarred_buzzcut', 'goggled_diadem', 'hooded_cowl'],
    leaderHead: 'hybrid_ridged',
    bruteHead: 'hybrid_ridged',
  },
  chaos_helot: {
    houseId: 'chaos_helot',
    proportions: {
      heightScale: 1.01,
      legRatio: 1.02,
      torsoRatio: 1.01,
      hipWidth: 0.98,
      waistWidth: 0.90,
      chestWidth: 1.06,
      chestDepth: 1.04,
      shoulderSpan: 1.06,
      armThickness: 1.02,
      legThickness: 1.0,
      headScale: 0.91,
      hunch: 0.11,
      bustCurve: 0.0,
      neckThickness: 1.02,
    },
    torsoStyle: 'chaos_plate',
    lowerStyle: 'tattered_cassock',
    cloakStyle: 'fur_pelt',
    packStyle: 'chaos_icon',
    armorHex: 0x3f1018,
    clothHex: 0x5c111d,
    leatherHex: 0x261214,
    trimHex: 0xb45309,
    accentHex: 0xf43f5e,
    hairHex: 0x1c1917,
    skinPalette: [0xc7b2a6, 0xb0998d, 0x9a8379, 0xd4c1b6],
    armorMetalness: 0.54,
    armorRoughness: 0.62,
    bareArms: false,
    bareMidriffOrThigh: false,
    hasChains: true,
    hasFurPelt: true,
    hasPuritySeals: false,
    hasTrophies: true,
    hasWeaponSling: true,
    headPool: ['hooded_cowl', 'chem_dreads', 'butcher_helm', 'wild_mane', 'skull_mask', 'liberty_spikes'],
    leaderHead: 'hooded_cowl',
    bruteHead: 'butcher_helm',
  },
  venators: {
    houseId: 'venators',
    proportions: {
      heightScale: 1.05,
      legRatio: 1.05,
      torsoRatio: 1.02,
      hipWidth: 1.02,
      waistWidth: 0.94,
      chestWidth: 1.10,
      chestDepth: 1.08,
      shoulderSpan: 1.11,
      armThickness: 1.08,
      legThickness: 1.06,
      headScale: 0.92,
      hunch: 0.03,
      bustCurve: 0.15,
      neckThickness: 1.06,
    },
    torsoStyle: 'bounty_duster',
    lowerStyle: 'long_coat',
    cloakStyle: 'trench_coat',
    packStyle: 'bounty_rig',
    armorHex: 0x334155,
    clothHex: 0x5c3a1e,
    leatherHex: 0x2e1f14,
    trimHex: 0xd97706,
    accentHex: 0xf59e0b,
    hairHex: 0x292524,
    skinPalette: [0xd6a483, 0xc28e6c, 0xa87150, 0x85553b, 0xe0b599],
    armorMetalness: 0.66,
    armorRoughness: 0.44,
    bareArms: false,
    bareMidriffOrThigh: false,
    hasChains: false,
    hasFurPelt: true,
    hasPuritySeals: true,
    hasTrophies: true,
    hasWeaponSling: true,
    headPool: [
      'biker_quiff',
      'wild_mane',
      'muttonchops_vet',
      'goggled_diadem',
      'bionic_veteran',
      'visor_helm',
      'hooded_cowl',
      'battle_braids',
    ],
    leaderHead: 'biker_quiff',
    bruteHead: 'bionic_veteran',
  },
  outcasts: {
    houseId: 'outcasts',
    proportions: {
      heightScale: 0.99,
      legRatio: 1.0,
      torsoRatio: 0.98,
      hipWidth: 0.98,
      waistWidth: 0.92,
      chestWidth: 1.02,
      chestDepth: 1.0,
      shoulderSpan: 1.02,
      armThickness: 0.98,
      legThickness: 0.98,
      headScale: 0.94,
      hunch: 0.08,
      bustCurve: 0.1,
      neckThickness: 1.0,
    },
    torsoStyle: 'scum_patchwork',
    lowerStyle: 'work_trousers',
    cloakStyle: 'tattered_shroud',
    packStyle: 'scav_pack',
    armorHex: 0x44403c,
    clothHex: 0x57534e,
    leatherHex: 0x3b2618,
    trimHex: 0xd97706,
    accentHex: 0xf59e0b,
    hairHex: 0x44403c,
    skinPalette: [0xd6a483, 0xc28e6c, 0xa87150, 0x8f6246, 0xddb79d],
    armorMetalness: 0.48,
    armorRoughness: 0.62,
    bareArms: false,
    bareMidriffOrThigh: false,
    hasChains: true,
    hasFurPelt: true,
    hasPuritySeals: false,
    hasTrophies: true,
    hasWeaponSling: true,
    headPool: [
      'wild_mane',
      'chem_dreads',
      'scarred_buzzcut',
      'liberty_spikes',
      'chem_rebreather',
      'hooded_cowl',
      'biker_quiff',
    ],
    leaderHead: 'bionic_veteran',
    bruteHead: 'forge_mohawk',
  },
};

export type BootArchetypeId =
  | 'heeled_knee'
  | 'spiked_stomper'
  | 'exo_sabaton'
  | 'combat_wrap';

export type PauldronAsymmetryMode =
  | 'both'
  | 'heavy_left'
  | 'heavy_right'
  | 'left_only'
  | 'right_only';

export type PauldronOrnamentStyle =
  | 'none'
  | 'spikes'
  | 'trim_ridge'
  | 'studs'
  | 'chain_drape';

export type ChestOrnamentStyle =
  | 'badge'
  | 'twin_bars'
  | 'skull_medallion'
  | 'vent_grille'
  | 'clean';

export type FacialHairStyle =
  | 'none'
  | 'stubble'
  | 'goatee'
  | 'muttonchops'
  | 'full_beard'
  | 'braided_beard';

export interface IndividualVarianceProfile {
  pauldronMode: PauldronAsymmetryMode;
  pauldronOrnament: PauldronOrnamentStyle;
  chestOrnament: ChestOrnamentStyle;
  holsterSide: -1 | 1;
  hasBandolier: boolean;
  bandolierDir: -1 | 1;
  pouchLayout: 0 | 1 | 2 | 3;
  kneeGuardStyle: 'symmetrical' | 'asym_left' | 'studded' | 'fluted';
  wearDelta: number;
  idleTempo: number;
  headTiltAttitude: number;
  stanceBias: number;
  facialHairStyle: FacialHairStyle;
  scarStyle: 0 | 1 | 2 | 3;
  earJewelry: boolean;
  hasPuritySeals: boolean;
  puritySealCount: 0 | 1 | 2 | 3;
  hasChemVials: boolean;
  knifeMount: 'back_belt' | 'chest' | 'thigh';
  hasHazardStripes: boolean;
}

export interface ResolvedFighterSculptConfig {
  /** Set when a fighter uses a complete bespoke sculpt instead of the shared faction kit. */
  sculptId?: 'kiln_warden';
  houseId: HouseId;
  role: FighterRole;
  bruteVariant: BruteVariantId | null;
  spyrerRig: SpyrerRigId | null;
  abhuman: AbhumanLineageId | null;
  profile: FactionSculptProfile;
  proportions: BodyProportions;
  widthScale: number;
  bootStyle: BootArchetypeId;
  headVariant: UniversalHeadVariantId;
  equipment: ModularEquipmentFlags;
  variance: IndividualVarianceProfile;
  skinHex: number;
  hairHex: number;
  armorHex: number;
  clothHex: number;
  trimHex: number;
  accentHex: number;
  hasBanner: boolean;
  hasPennant: boolean;
  hasCape: boolean;
  hasLongcoat: boolean;
  hasRagSkirt: boolean;
  hasApron: boolean;
  hasTabard: boolean;
  hasHipSash: boolean;
  bionicLeftArm: boolean;
  bionicRightLeg: boolean;
  battleScarLevel: 0 | 1 | 2;
  trophyTier: 0 | 1 | 2;
  seed: number;
}

export function hashFighterSeed(text: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function seededUnit(seed: number, salt: number): number {
  let x = (seed ^ Math.imul(salt + 1, 2654435761)) >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 2246822519) >>> 0;
  x ^= x >>> 13;
  x = Math.imul(x, 3266489917) >>> 0;
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

function seededSigned(seed: number, salt: number): number {
  return seededUnit(seed, salt) * 2 - 1;
}

function shiftColorHex(hex: number, lShift: number, sShift: number, warmShift: number): number {
  let r = ((hex >> 16) & 0xff) / 255;
  let g = ((hex >> 8) & 0xff) / 255;
  let b = (hex & 0xff) / 255;
  const avg = (r + g + b) / 3;
  r = avg + (r - avg) * (1 + sShift) + lShift + warmShift;
  g = avg + (g - avg) * (1 + sShift) + lShift + warmShift * 0.35;
  b = avg + (b - avg) * (1 + sShift) + lShift - warmShift * 0.7;
  const rc = Math.max(0, Math.min(255, Math.round(r * 255)));
  const gc = Math.max(0, Math.min(255, Math.round(g * 255)));
  const bc = Math.max(0, Math.min(255, Math.round(b * 255)));
  return (rc << 16) | (gc << 8) | bc;
}

const FACTION_WIDTH_SCALE: Record<HouseId, number> = {
  escher: 0.96,
  goliath: 1.24,
  vansaar: 1.0,
  orlock: 1.08,
  cawdor: 0.95,
  delaque: 0.88,
  enforcers: 1.12,
  corpsegrinder: 1.18,
  nomads: 0.98,
  squats: 1.22,
  spyrers: 1.04,
  genestealer: 1.04,
  chaos_helot: 1.02,
  venators: 1.04,
  outcasts: 0.98,
};

const SPYRER_PALETTE: Record<
  SpyrerRigId,
  { armorHex: number; trimHex: number; accentHex: number; hMult: number; wMult: number; shMult: number }
> = {
  orrus: { armorHex: 0x3b2c59, trimHex: 0xeab308, accentHex: 0xf97316, hMult: 1.08, wMult: 1.18, shMult: 1.24 },
  jakara: { armorHex: 0x2e2a72, trimHex: 0xe0b24c, accentHex: 0x38bdf8, hMult: 1.01, wMult: 0.96, shMult: 1.02 },
  yeld: { armorHex: 0x1e3a5f, trimHex: 0xcbd5e1, accentHex: 0x22d3ee, hMult: 1.03, wMult: 0.98, shMult: 1.08 },
  malcadon: { armorHex: 0x1e1b3a, trimHex: 0x94a3b8, accentHex: 0xf43f5e, hMult: 1.0, wMult: 0.95, shMult: 1.06 },
};

const BRUTE_PROPORTION_OVERRIDES: Record<
  BruteVariantId,
  {
    heightScale: number;
    widthScale: number;
    legRatio: number;
    torsoRatio: number;
    shoulderSpan: number;
    chestWidth: number;
    chestDepth: number;
    waistWidth: number;
    armThickness: number;
    legThickness: number;
    headScale: number;
    hunch: number;
    armorHex?: number;
    trimHex?: number;
    accentHex?: number;
    skinHex?: number;
  }
> = {
  ambot: {
    heightScale: 1.26, widthScale: 1.42, legRatio: 0.90, torsoRatio: 1.22,
    shoulderSpan: 1.48, chestWidth: 1.54, chestDepth: 1.48, waistWidth: 1.24,
    armThickness: 1.44, legThickness: 1.42, headScale: 0.96, hunch: 0.14,
    armorHex: 0xb45309, trimHex: 0x64748b, accentHex: 0x38bdf8,
  },
  servitor_ogryn: {
    heightScale: 1.32, widthScale: 1.38, legRatio: 0.94, torsoRatio: 1.16,
    shoulderSpan: 1.42, chestWidth: 1.46, chestDepth: 1.40, waistWidth: 1.22,
    armThickness: 1.46, legThickness: 1.40, headScale: 0.92, hunch: 0.12,
  },
  khimerix: {
    heightScale: 1.14, widthScale: 1.26, legRatio: 1.04, torsoRatio: 1.12,
    shoulderSpan: 1.34, chestWidth: 1.38, chestDepth: 1.32, waistWidth: 0.88,
    armThickness: 1.24, legThickness: 1.22, headScale: 0.98, hunch: 0.30,
    accentHex: 0x4ade80, skinHex: 0x435440,
  },
  zerker: {
    heightScale: 1.36, widthScale: 1.46, legRatio: 0.94, torsoRatio: 1.20,
    shoulderSpan: 1.52, chestWidth: 1.56, chestDepth: 1.48, waistWidth: 1.20,
    armThickness: 1.52, legThickness: 1.44, headScale: 0.88, hunch: 0.18,
  },
  arachni_rig: {
    heightScale: 1.26, widthScale: 1.28, legRatio: 1.04, torsoRatio: 1.10,
    shoulderSpan: 1.38, chestWidth: 1.42, chestDepth: 1.36, waistWidth: 1.06,
    armThickness: 1.26, legThickness: 1.24, headScale: 0.92, hunch: 0.08,
  },
  orlock_lugger: {
    heightScale: 1.20, widthScale: 1.46, legRatio: 0.86, torsoRatio: 1.20,
    shoulderSpan: 1.46, chestWidth: 1.52, chestDepth: 1.44, waistWidth: 1.26,
    armThickness: 1.42, legThickness: 1.38, headScale: 0.90, hunch: 0.10,
    armorHex: 0x3f3f46, trimHex: 0xf59e0b,
  },
  stig_shambler: {
    heightScale: 1.28, widthScale: 1.38, legRatio: 0.92, torsoRatio: 1.18,
    shoulderSpan: 1.40, chestWidth: 1.46, chestDepth: 1.42, waistWidth: 1.20,
    armThickness: 1.38, legThickness: 1.36, headScale: 0.94, hunch: 0.24,
  },
  piscean_spektor: {
    heightScale: 1.22, widthScale: 1.16, legRatio: 0.98, torsoRatio: 1.10,
    shoulderSpan: 1.18, chestWidth: 1.22, chestDepth: 1.18, waistWidth: 0.94,
    armThickness: 1.06, legThickness: 1.04, headScale: 1.06, hunch: 0.08,
    armorHex: 0x1e293b, trimHex: 0x64748b, accentHex: 0x22d3ee,
  },
  sanctioner: {
    heightScale: 1.28, widthScale: 1.40, legRatio: 0.92, torsoRatio: 1.20,
    shoulderSpan: 1.44, chestWidth: 1.48, chestDepth: 1.44, waistWidth: 1.22,
    armThickness: 1.40, legThickness: 1.38, headScale: 0.90, hunch: 0.05,
  },
  corpse_harvester: {
    heightScale: 1.34, widthScale: 1.44, legRatio: 0.96, torsoRatio: 1.20,
    shoulderSpan: 1.50, chestWidth: 1.52, chestDepth: 1.44, waistWidth: 1.16,
    armThickness: 1.48, legThickness: 1.42, headScale: 0.94, hunch: 0.22,
    armorHex: 0x7f1d1d, trimHex: 0xd97706,
  },
  arthromite_duneskuttler: {
    heightScale: 1.18, widthScale: 1.36, legRatio: 0.90, torsoRatio: 1.16,
    shoulderSpan: 1.40, chestWidth: 1.44, chestDepth: 1.40, waistWidth: 0.96,
    armThickness: 1.26, legThickness: 1.26, headScale: 0.96, hunch: 0.30,
    armorHex: 0x78350f, trimHex: 0xd97706, accentHex: 0x84cc16,
  },
  exo_driller: {
    heightScale: 1.14, widthScale: 1.48, legRatio: 0.82, torsoRatio: 1.22,
    shoulderSpan: 1.48, chestWidth: 1.56, chestDepth: 1.50, waistWidth: 1.30,
    armThickness: 1.46, legThickness: 1.44, headScale: 0.96, hunch: 0.06,
  },
  genestealer_aberrant: {
    heightScale: 1.28, widthScale: 1.40, legRatio: 0.94, torsoRatio: 1.18,
    shoulderSpan: 1.44, chestWidth: 1.48, chestDepth: 1.42, waistWidth: 1.12,
    armThickness: 1.44, legThickness: 1.38, headScale: 0.96, hunch: 0.26,
    skinHex: 0x6d5d7a,
  },
  chaos_spawn_brute: {
    heightScale: 1.30, widthScale: 1.42, legRatio: 0.92, torsoRatio: 1.18,
    shoulderSpan: 1.46, chestWidth: 1.48, chestDepth: 1.44, waistWidth: 1.06,
    armThickness: 1.38, legThickness: 1.34, headScale: 1.02, hunch: 0.28,
    skinHex: 0x6b2c3e, accentHex: 0xc084fc,
  },
  outcast_mutated_ogryn: {
    heightScale: 1.32, widthScale: 1.42, legRatio: 0.94, torsoRatio: 1.18,
    shoulderSpan: 1.44, chestWidth: 1.48, chestDepth: 1.42, waistWidth: 1.22,
    armThickness: 1.46, legThickness: 1.42, headScale: 0.92, hunch: 0.14,
  },
};

export function resolveFighterSculptConfig(
  fighter: SkirmishFighter,
  overrides?: {
    headVariant?: UniversalHeadVariantId;
    equipment?: Partial<ModularEquipmentFlags>;
    variantSeed?: number;
  }
): ResolvedFighterSculptConfig {
  const houseId = fighter.houseId;
  const house = HOUSES[houseId];
  const base = FACTION_SCULPT_PROFILES[houseId];
  const baseSeed = hashFighterSeed(`${fighter.sourceFighterId || fighter.id}|${fighter.name}|${houseId}|${fighter.role}`);
  const seed =
    overrides?.variantSeed !== undefined
      ? hashFighterSeed(`${baseSeed}|v${overrides.variantSeed}`)
      : baseSeed;

  const p: BodyProportions = { ...base.proportions };
  let widthScale = FACTION_WIDTH_SCALE[houseId] ?? 1.0;

  const isBrute = fighter.role === 'Brute';
  const isLeader = fighter.role === 'Leader';
  const isChamp = fighter.role === 'Champion';
  const isSpecialist = fighter.role === 'Specialist';
  const isJuve = fighter.role === 'Juve';
  const isProspect = fighter.role === 'Prospect';
  const abhuman: AbhumanLineageId | null = fighter.abhumanLineage ?? null;

  // Auto-resolve faction's iconic Brute chassis even when bruteVariantId isn't set on studio fixtures!
  const bruteVariant: BruteVariantId | null = isBrute
    ? fighter.bruteVariantId || getDefaultBruteForHouse(houseId) || 'ambot'
    : null;

  // Resolve Spyrer rig subtype (Orrus / Jakara / Yeld / Malcadon)
  const spyrerRig: SpyrerRigId | null =
    houseId === 'spyrers'
      ? inferFighterSpyrerRig({
          armorId: fighter.armorId || house.defaultArmor || 'jakara_rig',
          weapons: fighter.weapons.map((w) => w.id),
        })
      : null;

  let armorHex = base.armorHex;
  let clothHex = base.clothHex;
  let trimHex = base.trimHex;
  let accentHex = base.accentHex;
  let skinHex = base.skinPalette[seed % base.skinPalette.length] ?? house.skinHex;

  if (spyrerRig) {
    const sp = SPYRER_PALETTE[spyrerRig];
    armorHex = sp.armorHex;
    trimHex = sp.trimHex;
    accentHex = sp.accentHex;
    p.heightScale *= sp.hMult;
    widthScale *= sp.wMult;
    p.shoulderSpan *= sp.shMult;
    p.chestWidth *= sp.wMult;
  }

  // --- STRONG TIER STATURE & BUILD DIFFERENTIATION (LEADER -> CHAMPION -> SPECIALIST -> GANGER -> PROSPECT -> JUVE) ---
  if (isLeader) {
    // Commanding taller, broader, upright heroic boss silhouette
    p.heightScale *= 1.13;
    widthScale *= 1.09;
    p.shoulderSpan *= 1.11;
    p.chestWidth *= 1.10;
    p.chestDepth *= 1.06;
    p.armThickness *= 1.05;
    p.hunch *= 0.68;
  } else if (isChamp) {
    // Broad, stocky, heavy-shouldered veteran bruiser
    p.heightScale *= 1.07;
    widthScale *= 1.08;
    p.shoulderSpan *= 1.09;
    p.chestWidth *= 1.09;
    p.armThickness *= 1.08;
    p.legThickness *= 1.06;
  } else if (isSpecialist) {
    // Steady athletic tech-gunner / heavy-weapon specialist
    p.heightScale *= 1.03;
    widthScale *= 1.01;
    p.chestDepth *= 1.04;
    p.hunch += 0.03;
  } else if (isProspect) {
    // Sleek, rangy, lean fast-attack scout / daredevil
    p.heightScale *= 0.96;
    widthScale *= 0.92;
    p.waistWidth *= 0.89;
    p.shoulderSpan *= 0.93;
    p.armThickness *= 0.90;
    p.legRatio *= 1.06;
    p.hunch += 0.05;
  } else if (isJuve) {
    // Noticeably smaller, wiry young rookie silhouette
    p.heightScale *= 0.86;
    widthScale *= 0.86;
    p.shoulderSpan *= 0.86;
    p.chestWidth *= 0.87;
    p.armThickness *= 0.84;
    p.legThickness *= 0.86;
    p.headScale *= 1.07;
    p.hunch += 0.02;
  }

  // Apply Abhuman proportion overrides (when not overridden by a Brute chassis)
  if (!isBrute && abhuman) {
    if (abhuman === 'ogryn') {
      p.heightScale = 1.32;
      widthScale = 1.38;
      p.legRatio = 0.94;
      p.torsoRatio = 1.14;
      p.shoulderSpan = 1.38;
      p.chestWidth = 1.44;
      p.chestDepth = 1.38;
      p.waistWidth = 1.18;
      p.armThickness = 1.42;
      p.legThickness = 1.38;
      p.headScale = 0.92;
      p.hunch = 0.12;
      p.bustCurve = 0;
    } else if (abhuman === 'squat') {
      p.heightScale = 0.85;
      widthScale = 1.18;
      p.legRatio = 0.78;
      p.torsoRatio = 1.06;
      p.shoulderSpan = 1.28;
      p.chestWidth = 1.34;
      p.chestDepth = 1.32;
      p.waistWidth = 1.18;
      p.armThickness = 1.26;
      p.legThickness = 1.28;
      p.headScale = 1.06;
      p.hunch = 0.03;
      p.bustCurve = 0;
    } else if (abhuman === 'beastman') {
      p.heightScale = 1.09;
      widthScale = 1.12;
      p.shoulderSpan = 1.18;
      p.chestWidth = 1.22;
      p.armThickness = 1.16;
      p.legThickness = 1.14;
      p.hunch = 0.14;
      p.bustCurve = 0;
      skinHex = [0x7a573e, 0x694833, 0x8a6449][seed % 3];
    } else if (abhuman === 'ratling') {
      p.heightScale = 0.72;
      widthScale = 0.86;
      p.legRatio = 0.74;
      p.torsoRatio = 0.92;
      p.shoulderSpan = 0.88;
      p.armThickness = 0.86;
      p.legThickness = 0.86;
      p.headScale = 1.12;
      p.hunch = 0.08;
      p.bustCurve = 0;
    }
  }

  // Apply full 15-Brute chassis overrides
  if (isBrute && bruteVariant) {
    const bo = BRUTE_PROPORTION_OVERRIDES[bruteVariant];
    p.heightScale = bo.heightScale;
    widthScale = bo.widthScale;
    p.legRatio = bo.legRatio;
    p.torsoRatio = bo.torsoRatio;
    p.shoulderSpan = bo.shoulderSpan;
    p.chestWidth = bo.chestWidth;
    p.chestDepth = bo.chestDepth;
    p.waistWidth = bo.waistWidth;
    p.hipWidth = Math.max(1.18, bo.waistWidth * 1.02);
    p.armThickness = bo.armThickness;
    p.legThickness = bo.legThickness;
    p.neckThickness = Math.max(1.30, bo.armThickness * 0.94);
    p.headScale = bo.headScale;
    p.hunch = bo.hunch;
    p.bustCurve = 0;
    if (bo.armorHex !== undefined) armorHex = bo.armorHex;
    if (bo.trimHex !== undefined) trimHex = bo.trimHex;
    if (bo.accentHex !== undefined) accentHex = bo.accentHex;
    if (bo.skinHex !== undefined) skinHex = bo.skinHex;
  }

  // Tier-distinct paint richness: Leaders gleam with richer regal cloth & gilded trim,
  // Champions wear darker battle-hardened plate, Prospects pop with bold accent contrast, Juves look raw & faded!
  if (isLeader) {
    trimHex = shiftColorHex(trimHex, 0.09, 0.18, 0.045);
    clothHex = shiftColorHex(clothHex, 0.045, 0.18, 0.01);
  } else if (isChamp) {
    armorHex = shiftColorHex(armorHex, -0.045, 0.05, 0);
    trimHex = shiftColorHex(trimHex, 0.04, 0.08, 0.015);
  } else if (isProspect) {
    clothHex = shiftColorHex(clothHex, 0.06, 0.14, 0);
  } else if (isJuve) {
    clothHex = shiftColorHex(clothHex, 0.055, -0.20, 0);
    armorHex = shiftColorHex(armorHex, 0.03, -0.14, 0);
    trimHex = shiftColorHex(trimHex, -0.08, -0.22, 0);
  }

  // Deterministic hair palette
  const hairShifts = [base.hairHex, 0x26201c, 0x5c3720, 0x9a3412, 0xb8b2a8, accentHex];
  const hairHex =
    houseId === 'escher'
      ? [0xf43f5e, 0xec4899, 0x22d3ee, 0xfacc15, 0xa855f7][seed % 5]
      : hairShifts[(seed >>> 3) % hairShifts.length];

  // Armor tier drives heavyCarapace default (Juves & Prospects stay nimble unless explicitly wearing carapace!)
  const heavyArmorIds = new Set([
    'carapace',
    'heavy_carapace',
    'squat_carapace',
    'orrus_rig',
    'jakara_rig',
    'yeld_rig',
    'malcadon_rig',
    'furnace',
  ]);
  const hasHeavyArmor =
    isBrute ||
    heavyArmorIds.has(fighter.armorId || '') ||
    (isLeader && (houseId === 'goliath' || houseId === 'enforcers' || houseId === 'squats' || houseId === 'spyrers'));

  // Strict faction-faithful tier defaults so each tier matches its gang's visual culture!
  const isDisciplinedTechHouse =
    houseId === 'vansaar' || houseId === 'enforcers' || houseId === 'spyrers' || houseId === 'squats';
  const isStealthHouse = houseId === 'delaque';
  const isCoreCoatHouse =
    base.cloakStyle === 'trench_coat' ||
    base.cloakStyle === 'ash_cloak' ||
    base.cloakStyle === 'tattered_shroud';
  const defaultEquip: ModularEquipmentFlags = {
    backPack:
      isLeader ||
      isChamp ||
      isBrute ||
      isSpecialist ||
      isProspect ||
      (isJuve && (houseId === 'vansaar' || houseId === 'squats')) ||
      (!isJuve && (seed & 1) === 0),
    cloakOrMantle:
      isLeader ||
      (isChamp && houseId !== 'vansaar' && houseId !== 'enforcers' && houseId !== 'spyrers') ||
      (!isJuve && !isProspect && isCoreCoatHouse) ||
      (isJuve && (houseId === 'cawdor' || houseId === 'nomads')),
    beltGear: !isJuve || houseId === 'enforcers' || houseId === 'squats',
    heavyCarapace: hasHeavyArmor,
  };

  const equipment: ModularEquipmentFlags = {
    backPack: overrides?.equipment?.backPack ?? defaultEquip.backPack,
    cloakOrMantle: overrides?.equipment?.cloakOrMantle ?? defaultEquip.cloakOrMantle,
    beltGear: overrides?.equipment?.beltGear ?? defaultEquip.beltGear,
    heavyCarapace: overrides?.equipment?.heavyCarapace ?? defaultEquip.heavyCarapace,
  };

  // Boot archetype selection per faction/Brute
  const bootStyle: BootArchetypeId =
    houseId === 'escher' && !isBrute
      ? 'heeled_knee'
      : isBrute || houseId === 'goliath' || houseId === 'corpsegrinder' || houseId === 'chaos_helot'
      ? 'spiked_stomper'
      : houseId === 'vansaar' || houseId === 'spyrers' || houseId === 'enforcers' || houseId === 'squats'
      ? 'exo_sabaton'
      : 'combat_wrap';

  // Faction-authentic flowing garment & banner flags across tiers!
  const hasLongcoat =
    !isBrute &&
    !isJuve &&
    !isProspect &&
    equipment.cloakOrMantle &&
    (houseId === 'delaque' || houseId === 'nomads' || houseId === 'venators');
  const hasRagSkirt =
    !isBrute &&
    !isProspect &&
    (houseId === 'cawdor' ||
      (!isJuve && houseId === 'chaos_helot') ||
      (!isJuve && houseId === 'outcasts' && equipment.cloakOrMantle));
  const hasApron = !isBrute && houseId === 'corpsegrinder';
  const hasHipSash = !isBrute && houseId === 'escher';
  // Leaders get faction-appropriate command capes (skip clunky capes on hi-tech Van Saar/Spyrers);
  // Champions get rugged half-capes in outlaw/tribal/biker houses, while Enforcer/Van Saar/Spyrer Champions stay sleek!
  const hasCape =
    equipment.cloakOrMantle &&
    !hasLongcoat &&
    houseId !== 'vansaar' &&
    houseId !== 'spyrers' &&
    (isLeader || (isChamp && houseId !== 'enforcers'));
  // Heraldic tabards belong to Leaders, Champions in martial/zealot houses, and Cawdor/Chaos Gangers
  const hasTabard =
    !isBrute &&
    !hasLongcoat &&
    !hasApron &&
    !isJuve &&
    !isProspect &&
    !isSpecialist &&
    houseId !== 'vansaar' &&
    houseId !== 'orlock' &&
    houseId !== 'squats' &&
    (isLeader ||
      isChamp ||
      ((houseId === 'cawdor' || houseId === 'chaos_helot') && (seed & 1) === 0));
  // ALL Leaders get a FACTION-SPECIFIC towering boss standard/crest/beacon; ALL Champions get a faction-tuned lieutenant icon/pennant!
  const hasBanner = isLeader && !isBrute;
  const hasPennant = isChamp && !isBrute;

  // Head selection: explicit override > faction-faithful tier archetype > deterministic house pool
  const pool = base.headPool;
  let headVariant: UniversalHeadVariantId = overrides?.headVariant ?? pool[(seed >>> 5) % pool.length];
  if (!overrides?.headVariant) {
    const pickFirstInPool = (preferred: UniversalHeadVariantId[], fallback: UniversalHeadVariantId) => {
      const matches = preferred.filter((id) => pool.includes(id));
      if (matches.length > 0) return matches[(seed >>> 5) % matches.length];
      return fallback;
    };
    if (isBrute) {
      headVariant = base.bruteHead;
    } else if (isLeader) {
      headVariant = base.leaderHead;
    } else if (isChamp) {
      headVariant = pickFirstInPool(
        ['skull_mask', 'butcher_helm', 'squat_beard_helm', 'forge_mohawk', 'muttonchops_vet', 'visor_helm', 'bionic_veteran', 'battle_braids'],
        pool[Math.min(1, pool.length - 1)]
      );
    } else if (isSpecialist) {
      headVariant =
        houseId === 'cawdor'
          ? 'hooded_cowl'
          : houseId === 'corpsegrinder'
          ? 'butcher_helm'
          : houseId === 'nomads'
          ? 'chem_rebreather'
          : houseId === 'escher'
          ? 'goggled_diadem'
          : pickFirstInPool(
              ['bionic_veteran', 'goggled_diadem', 'visor_helm', 'chem_rebreather', 'shadow_bald_optics'],
              houseId === 'delaque' ? 'shadow_bald_optics' : 'bionic_veteran'
            );
    } else if (isProspect) {
      headVariant =
        houseId === 'nomads' || houseId === 'cawdor'
          ? 'hooded_cowl'
          : houseId === 'delaque'
          ? 'shadow_bald_optics'
          : houseId === 'vansaar' || houseId === 'enforcers' || houseId === 'spyrers'
          ? 'visor_helm'
          : houseId === 'orlock'
          ? 'goggled_diadem'
          : houseId === 'escher'
          ? 'liberty_spikes'
          : pickFirstInPool(
              ['goggled_diadem', 'liberty_spikes', 'undercut_sweep', 'topknot_shave', 'biker_quiff', 'wild_mane'],
              'goggled_diadem'
            );
    } else if (isJuve) {
      // Faction-authentic rookie heads (Enforcer cadets, Nomad dust-wraps, Cawdor cowls, punk hair for House youth!)
      headVariant =
        houseId === 'nomads'
          ? 'chem_rebreather'
          : houseId === 'cawdor'
          ? 'hooded_cowl'
          : houseId === 'corpsegrinder'
          ? 'skull_mask'
          : houseId === 'delaque'
          ? 'shadow_bald_optics'
          : houseId === 'enforcers'
          ? (seed & 1) === 0
            ? 'scarred_buzzcut'
            : 'visor_helm'
          : houseId === 'squats'
          ? 'goggled_diadem'
          : houseId === 'genestealer'
          ? 'hybrid_ridged'
          : pickFirstInPool(
              ['undercut_sweep', 'liberty_spikes', 'scarred_buzzcut', 'wild_mane', 'topknot_shave', 'biker_quiff', 'chem_dreads'],
              'undercut_sweep'
            );
    }
  }

  // Real gameplay bionics, lasting injuries, and veteran kill/advance counts drive mechanical & scar details!
  const bionicList = fighter.bionics || [];
  const injuries = fighter.lastingInjuries || [];
  const hasBionicArm =
    bionicList.some((b) => /arm|hand|claw/i.test(b)) ||
    (isBrute && bruteVariant !== 'zerker' && bruteVariant !== 'khimerix' && bruteVariant !== 'genestealer_aberrant' && bruteVariant !== 'chaos_spawn_brute') ||
    (isLeader && (seed & 3) === 0) ||
    (isChamp && (seed & 3) === 1) ||
    (!isJuve && injuries.length >= 2 && (seed & 1) === 0);
  const hasBionicLeg =
    bionicList.some((b) => /leg|foot|knee/i.test(b)) ||
    (!isJuve && injuries.length >= 1 && (seed & 3) === 1);

  const vetScore = (fighter.careerKills || 0) + (fighter.advances || 0);
  const battleScarLevel: 0 | 1 | 2 = isJuve || isProspect
    ? (injuries.length >= 2 ? 1 : 0)
    : injuries.length >= 2 || (isChamp && !isDisciplinedTechHouse && (seed & 1) === 0)
    ? 2
    : injuries.length >= 1 || vetScore >= 3 || isLeader || isChamp
    ? 1
    : 0;
  // Disciplined/high-tech/stealth houses don't hang severed skulls on belts!
  const takesSkullTrophies = !isDisciplinedTechHouse && !isStealthHouse;
  const trophyTier: 0 | 1 | 2 =
    isJuve || isProspect || !takesSkullTrophies
      ? 0
      : isBrute || isLeader || vetScore >= 5
      ? 2
      : isChamp || vetScore >= 2
      ? 1
      : 0;

  // --- SUBTLE PER-FIGHTER INDIVIDUAL VARIANCE (TIGHTENED SO TIER STATURE REMAINS UNMISTAKABLE!) ---
  const varScale = isBrute ? 0.50 : 0.68;
  p.heightScale *= 1 + seededSigned(seed, 11) * 0.032 * varScale;
  widthScale *= 1 + seededSigned(seed, 12) * 0.036 * varScale;
  p.chestWidth *= 1 + seededSigned(seed, 13) * 0.034 * varScale;
  p.shoulderSpan *= 1 + seededSigned(seed, 14) * 0.032 * varScale;
  p.waistWidth *= 1 + seededSigned(seed, 15) * 0.036 * varScale;
  p.armThickness *= 1 + seededSigned(seed, 16) * 0.040 * varScale;
  p.legThickness *= 1 + seededSigned(seed, 17) * 0.036 * varScale;
  p.headScale *= 1 + seededSigned(seed, 18) * 0.025 * varScale;
  p.hunch = Math.max(0, p.hunch + seededSigned(seed, 19) * 0.026 * varScale);

  // Subtle hand-painted tonal variation across individuals of the same house
  armorHex = shiftColorHex(
    armorHex,
    seededSigned(seed, 21) * 0.038,
    seededSigned(seed, 22) * 0.07,
    seededSigned(seed, 23) * 0.015
  );
  clothHex = shiftColorHex(
    clothHex,
    seededSigned(seed, 24) * 0.042,
    seededSigned(seed, 25) * 0.075,
    seededSigned(seed, 26) * 0.015
  );
  trimHex = shiftColorHex(
    trimHex,
    seededSigned(seed, 27) * 0.032,
    seededSigned(seed, 28) * 0.05,
    seededSigned(seed, 29) * 0.012
  );

  // Faction-authentic tier pauldron layout:
  // Uniformed armored houses (Enforcers, Van Saar, Squats, Spyrers) stay cleanly symmetric on upper tiers,
  // while punk/tribal/biker/cult gangs rock bold asymmetric heavy shoulders on Champions & single pads on Prospects/Juves!
  const heavyUniformHouse =
    isBrute ||
    equipment.heavyCarapace ||
    isDisciplinedTechHouse;
  const pauldronRoll = seededUnit(seed, 31);
  const pauldronMode: PauldronAsymmetryMode = isLeader
    ? 'both'
    : isChamp
    ? isDisciplinedTechHouse
      ? 'both'
      : (seed & 1) === 0
      ? 'heavy_left'
      : 'heavy_right'
    : isSpecialist
    ? isDisciplinedTechHouse
      ? 'both'
      : 'heavy_left'
    : isProspect || isJuve
    ? isDisciplinedTechHouse && !isJuve
      ? 'both'
      : (seed & 1) === 0
      ? 'left_only'
      : 'right_only'
    : heavyUniformHouse
    ? pauldronRoll < 0.72
      ? 'both'
      : pauldronRoll < 0.86
      ? 'heavy_left'
      : 'heavy_right'
    : isStealthHouse
    ? pauldronRoll < 0.55
      ? 'left_only'
      : 'both'
    : pauldronRoll < 0.36
    ? 'both'
    : pauldronRoll < 0.58
    ? 'heavy_left'
    : pauldronRoll < 0.76
    ? 'heavy_right'
    : pauldronRoll < 0.88
    ? 'left_only'
    : 'right_only';

  const ornRoll = seededUnit(seed, 32);
  const pauldronOrnament: PauldronOrnamentStyle =
    isJuve
      ? 'none'
      : isProspect
      ? 'trim_ridge'
      : isLeader
      ? houseId === 'goliath' || houseId === 'corpsegrinder' || houseId === 'chaos_helot'
        ? 'spikes'
        : 'trim_ridge'
      : isChamp
      ? houseId === 'enforcers' || houseId === 'vansaar' || houseId === 'spyrers'
        ? 'trim_ridge'
        : 'spikes'
      : houseId === 'goliath' || houseId === 'corpsegrinder' || houseId === 'chaos_helot' || isBrute
      ? ornRoll < 0.58
        ? 'spikes'
        : ornRoll < 0.82
        ? 'studs'
        : 'chain_drape'
      : houseId === 'enforcers' || houseId === 'vansaar' || houseId === 'spyrers'
      ? ornRoll < 0.7
        ? 'trim_ridge'
        : 'studs'
      : ornRoll < 0.34
      ? 'trim_ridge'
      : ornRoll < 0.62
      ? 'studs'
      : ornRoll < 0.8
      ? 'chain_drape'
      : 'none';

  const chestRoll = seededUnit(seed, 33);
  const chestOrnament: ChestOrnamentStyle = isJuve
    ? 'clean'
    : isLeader
    ? (['twin_bars', 'vent_grille', 'clean'] as const)[Math.floor(chestRoll * 3)]
    : isChamp
    ? 'badge'
    : isSpecialist
    ? 'vent_grille'
    : chestRoll < 0.32
    ? 'badge'
    : chestRoll < 0.56
    ? 'twin_bars'
    : chestRoll < 0.76
    ? 'skull_medallion'
    : chestRoll < 0.9
    ? 'vent_grille'
    : 'clean';

  const kneeRoll = seededUnit(seed, 34);
  const kneeGuardStyle: IndividualVarianceProfile['kneeGuardStyle'] = isJuve
    ? 'asym_left'
    : isLeader || isChamp
    ? 'fluted'
    : heavyUniformHouse
    ? kneeRoll < 0.55
      ? 'fluted'
      : 'studded'
    : kneeRoll < 0.35
    ? 'symmetrical'
    : kneeRoll < 0.6
    ? 'asym_left'
    : kneeRoll < 0.82
    ? 'studded'
    : 'fluted';

  // Deterministic facial hair (Juves stay clean-shaven rookies!), scars, ear jewelry, purity seals, chem vials, knife stowage & industrial hazard stripes
  const fhRoll = seededUnit(seed, 43);
  let facialHairStyle: FacialHairStyle = 'none';
  if (isJuve) {
    facialHairStyle = 'none';
  } else if (headVariant === 'muttonchops_vet') {
    facialHairStyle = 'muttonchops';
  } else if (headVariant === 'braided_beard_bare' || headVariant === 'squat_beard_helm') {
    facialHairStyle = 'braided_beard';
  } else if (houseId === 'escher' || houseId === 'delaque' || houseId === 'genestealer') {
    facialHairStyle = 'none';
  } else if (houseId === 'squats') {
    facialHairStyle = fhRoll < 0.65 ? 'braided_beard' : 'full_beard';
  } else if (houseId === 'orlock' || houseId === 'venators' || houseId === 'outcasts') {
    facialHairStyle =
      fhRoll < 0.28
        ? 'muttonchops'
        : fhRoll < 0.54
        ? 'goatee'
        : fhRoll < 0.74
        ? 'full_beard'
        : fhRoll < 0.9
        ? 'stubble'
        : 'none';
  } else if (houseId === 'goliath' || houseId === 'enforcers' || houseId === 'cawdor') {
    facialHairStyle = fhRoll < 0.25 ? 'goatee' : fhRoll < 0.52 ? 'stubble' : 'none';
  } else {
    facialHairStyle = fhRoll < 0.2 ? 'goatee' : fhRoll < 0.38 ? 'stubble' : 'none';
  }

  const sealBase =
    !isJuve &&
    !isProspect &&
    (base.hasPuritySeals ||
      isLeader ||
      isChamp ||
      houseId === 'cawdor' ||
      houseId === 'enforcers' ||
      houseId === 'venators' ||
      seededUnit(seed, 44) < 0.30);
  const puritySealCount = (
    sealBase
      ? isLeader
        ? 3
        : isChamp || houseId === 'cawdor'
        ? 2
        : 1
      : 0
  ) as 0 | 1 | 2 | 3;

  const hasChemVials =
    !isJuve &&
    (houseId === 'escher' ||
      houseId === 'goliath' ||
      houseId === 'vansaar' ||
      houseId === 'corpsegrinder' ||
      isSpecialist ||
      seededUnit(seed, 45) < 0.32);

  const knifeRoll = seededUnit(seed, 46);
  const knifeMount: IndividualVarianceProfile['knifeMount'] =
    knifeRoll < 0.45 ? 'back_belt' : knifeRoll < 0.78 ? 'chest' : 'thigh';

  const hasHazardStripes =
    houseId === 'orlock' ||
    (houseId === 'squats' && seededUnit(seed, 47) < 0.58) ||
    (houseId === 'genestealer' && seededUnit(seed, 47) < 0.48) ||
    (houseId === 'goliath' && seededUnit(seed, 47) < 0.32);

  const variance: IndividualVarianceProfile = {
    pauldronMode,
    pauldronOrnament,
    chestOrnament,
    holsterSide: seededUnit(seed, 35) < 0.68 ? 1 : -1,
    hasBandolier:
      !isJuve &&
      !isProspect &&
      (isChamp ||
        isSpecialist ||
        houseId === 'orlock' ||
        houseId === 'venators' ||
        houseId === 'nomads' ||
        houseId === 'outcasts' ||
        houseId === 'goliath' ||
        seededUnit(seed, 36) < 0.32),
    bandolierDir: seededUnit(seed, 37) < 0.5 ? 1 : -1,
    pouchLayout: Math.floor(seededUnit(seed, 38) * 4) as 0 | 1 | 2 | 3,
    kneeGuardStyle,
    wearDelta: (isJuve ? 0.08 : isChamp ? 0.24 : 0.14) + seededUnit(seed, 39) * 0.22,
    idleTempo: (isJuve || isProspect ? 1.08 : isLeader ? 0.90 : 0.96) + seededUnit(seed, 40) * 0.18,
    headTiltAttitude: seededSigned(seed, 41) * 0.075,
    stanceBias: seededSigned(seed, 42) * 0.08,
    facialHairStyle,
    scarStyle: (isJuve || isProspect ? 0 : Math.floor(seededUnit(seed, 48) * 4)) as 0 | 1 | 2 | 3,
    earJewelry:
      houseId === 'escher' ||
      houseId === 'orlock' ||
      houseId === 'goliath' ||
      houseId === 'outcasts' ||
      isJuve ||
      seededUnit(seed, 49) < 0.42,
    hasPuritySeals: sealBase,
    puritySealCount,
    hasChemVials,
    knifeMount,
    hasHazardStripes,
  };

  // Allow non-leader/non-brute or Sculpt Lab variantSeed shuffles to diversify head variants cleanly
  if (!overrides?.headVariant && overrides?.variantSeed !== undefined && overrides.variantSeed > 0) {
    headVariant = pool[(seed >>> 5) % pool.length];
  }

  // Goliath Leaders use the bespoke Kiln Warden model unless a head is picked in the Sculpt Lab
  const useKilnWarden = houseId === 'goliath' && isLeader && !overrides?.headVariant;
  if (useKilnWarden) {
    p.chestWidth *= 0.9;
    p.shoulderSpan *= 0.92;
    p.armThickness *= 0.9;
    p.legThickness *= 1.04;
    p.headScale *= 1.06;
    armorHex = 0x3f7468;
    trimHex = 0xcdbb98;
    clothHex = 0x3a3432;
    accentHex = 0xffa53a;
  }

  return {
    sculptId: useKilnWarden ? 'kiln_warden' : undefined,
    houseId,
    role: fighter.role,
    bruteVariant,
    spyrerRig,
    abhuman,
    profile: base,
    proportions: p,
    widthScale,
    bootStyle,
    headVariant,
    equipment,
    variance,
    skinHex,
    hairHex,
    armorHex,
    clothHex,
    trimHex,
    accentHex,
    hasBanner: hasBanner && !useKilnWarden,
    hasPennant,
    hasCape: hasCape && !useKilnWarden,
    hasLongcoat,
    hasRagSkirt,
    hasApron,
    hasTabard,
    hasHipSash,
    bionicLeftArm: hasBionicArm && !useKilnWarden,
    bionicRightLeg: hasBionicLeg,
    battleScarLevel,
    trophyTier,
    seed,
  };
}
