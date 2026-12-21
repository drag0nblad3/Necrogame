import {
  BionicId,
  EquipmentSource,
  ExoticBeastId,
  Fighter,
  FighterRole,
  GangAlignment,
  HouseId,
  WargearId,
  WeaponAttachmentId,
} from '../types/game';
import { ARMOR_CATALOG, WEAPON_CATALOG } from './weapons';
import { BIONICS_CATALOG, EXOTIC_BEASTS, WARGEAR_CATALOG, WEAPON_ATTACHMENTS } from './wargear';
import { hasGeneSmithUpgrade } from './geneSmithing';

export type EquipmentKind = 'weapon' | 'armor' | 'wargear' | 'attachment' | 'beast' | 'bionic';

export interface HouseEquipmentList {
  weapons: string[];
  armor: string[];
  wargear: WargearId[];
  attachments: WeaponAttachmentId[];
  beasts: ExoticBeastId[];
  bionics: BionicId[];
}

/**
 * Authentic per-House Equipment Lists for all 12 Necromunda Houses / Factions.
 * Items on a House's list are available during Gang Founding (1000 Cr) and in
 * Campaigns without requiring a Rare Trade Roll or Trading Post Access.
 */
export const HOUSE_EQUIPMENT_LISTS: Record<HouseId, HouseEquipmentList> = {
  escher: {
    weapons: [
      'lasgun',
      'autogun',
      'shotgun',
      'combat_shotgun',
      'sawn_off',
      'needle_rifle',
      'chem_thrower',
      'flamer',
      'laspistol',
      'autopistol',
      'stub_gun',
      'needle_pistol',
      'plasma_pistol',
      'stiletto_knife',
      'venom_claw',
      'shock_whip',
      'fighting_knife',
      'shock_stave',
      'power_sword',
      'frag_grenade',
      'krak_grenade',
      'smoke_grenade',
      'choke_gas_grenade',
      'photon_flash_grenade',
      'scare_gas_grenade',
    ],
    armor: ['none', 'flak', 'mesh', 'ablative_overlay'],
    wargear: ['respirator', 'filter_plugs', 'stimm_slug', 'photo_goggles', 'cameleoline_cloak', 'bio_booster', 'medicae_kit'],
    attachments: ['dumdum_rounds', 'hotshot_las_pack', 'telescopic_sight', 'las_projector'],
    beasts: ['phyrr_cat', 'phelynx'],
    bionics: ['bionic_eye', 'bionic_arm', 'bionic_leg'],
  },
  goliath: {
    weapons: [
      'stub_cannon',
      'shotgun',
      'combat_shotgun',
      'sawn_off',
      'boltgun',
      'grenade_launcher',
      'rivet_cannon',
      'storm_welder',
      'heavy_stubber',
      'stub_gun',
      'bolt_pistol',
      'renderizer',
      'servo_claw',
      'spud_jacker',
      'chainaxe',
      'power_hammer',
      'chainsword',
      'fighting_knife',
      'frag_grenade',
      'krak_grenade',
      'smoke_grenade',
      'incendiary_charge',
    ],
    armor: ['none', 'flak', 'furnace', 'light_carapace', 'heavy_carapace'],
    wargear: ['stimm_slug', 'respirator', 'filter_plugs', 'armored_undersuit', 'frenzon_collar', 'ammo_belt'],
    attachments: ['dumdum_rounds', 'manstopper_shells', 'executioner_ammo', 'suspensor_web'],
    beasts: ['sumpkroc', 'millisaurs'],
    bionics: ['bionic_arm', 'bionic_leg', 'bionic_heart', 'servo_harness', 'sub_dermal_armor'],
  },
  vansaar: {
    weapons: [
      'lasgun',
      'las_carbine',
      'las_sub_carbine',
      'suppression_laser',
      'plasma_gun',
      'plasma_cannon',
      'meltagun',
      'multi_melta',
      'lascannon',
      'graviton_gun',
      'rad_cannon',
      'long_rifle',
      'laspistol',
      'plasma_pistol',
      'grav_pistol',
      'power_sword',
      'power_axe',
      'shock_stave',
      'fighting_knife',
      'frag_grenade',
      'krak_grenade',
      'smoke_grenade',
      'photon_flash_grenade',
      'melta_bomb',
    ],
    armor: ['none', 'flak', 'mesh', 'bodiglove', 'light_carapace'],
    wargear: ['photo_goggles', 'respirator', 'refractor_field', 'conversion_field', 'suspensors', 'armored_undersuit', 'grav_chute', 'medicae_kit'],
    attachments: ['telescopic_sight', 'mono_sight', 'infra_sight', 'hotshot_las_pack', 'rad_rounds', 'las_projector'],
    beasts: ['cyber_arachnid'],
    bionics: ['ocular_cyber', 'cranial_cyber', 'motive_cyber', 'torsonic_cyber', 'bionic_eye', 'bionic_heart'],
  },
  orlock: {
    weapons: [
      'autogun',
      'shotgun',
      'combat_shotgun',
      'sawn_off',
      'scav_scattergun',
      'boltgun',
      'grenade_launcher',
      'harpoon_launcher',
      'heavy_stubber',
      'heavy_bolter',
      'autocannon',
      'stub_gun',
      'autopistol',
      'bolt_pistol',
      'laspistol',
      'arc_hammer',
      'servo_claw',
      'power_maul',
      'chainaxe',
      'chainsword',
      'flail',
      'fighting_knife',
      'frag_grenade',
      'krak_grenade',
      'smoke_grenade',
      'incendiary_charge',
    ],
    armor: ['none', 'flak', 'mesh', 'light_carapace', 'ablative_overlay'],
    wargear: ['respirator', 'filter_plugs', 'photo_goggles', 'grapple_launcher', 'drop_rig', 'ammo_belt', 'medicae_kit'],
    attachments: ['dumdum_rounds', 'manstopper_shells', 'executioner_ammo', 'telescopic_sight', 'suspensor_web'],
    beasts: ['cyber_mastiff', 'grapplehawk'],
    bionics: ['bionic_eye', 'bionic_arm', 'bionic_leg', 'servo_harness'],
  },
  cawdor: {
    weapons: [
      'blunderpole',
      'polearm_autogun',
      'autogun',
      'reclaimed_autogun',
      'sawn_off',
      'scav_scattergun',
      'long_rifle',
      'heavy_crossbow',
      'flamer',
      'heavy_flamer',
      'stub_gun',
      'autopistol',
      'hand_flamer',
      'eviscerator',
      'chainglaive',
      'power_sword',
      'shock_stave',
      'chainsword',
      'flail',
      'fighting_knife',
      'frag_grenade',
      'krak_grenade',
      'smoke_grenade',
      'incendiary_charge',
    ],
    armor: ['none', 'flak', 'mesh'],
    wargear: ['respirator', 'filter_plugs', 'grapple_launcher', 'frenzon_collar', 'blindsnake_pouch'],
    attachments: ['dumdum_rounds', 'inferno_ammo'],
    beasts: ['sheen_bird', 'giant_rat', 'millisaurs'],
    bionics: ['bionic_arm', 'bionic_leg', 'lobo_chip'],
  },
  delaque: {
    weapons: [
      'lasgun',
      'autogun',
      'shotgun',
      'long_rifle',
      'needle_rifle',
      'web_gun',
      'graviton_gun',
      'laspistol',
      'autopistol',
      'stub_gun',
      'flechette_pistol',
      'needle_pistol',
      'plasma_pistol',
      'web_pistol',
      'web_gauntlet',
      'force_stave',
      'stiletto_knife',
      'fighting_knife',
      'frag_grenade',
      'smoke_grenade',
      'choke_gas_grenade',
      'photon_flash_grenade',
      'scare_gas_grenade',
    ],
    armor: ['none', 'flak', 'mesh', 'ablative_overlay'],
    wargear: ['photo_goggles', 'grapple_launcher', 'respirator', 'cameleoline_cloak', 'web_solvent', 'displacer_field'],
    attachments: ['infra_sight', 'telescopic_sight', 'mono_sight', 'gunshroud', 'hotshot_las_pack'],
    beasts: ['psychic_familiar'],
    bionics: ['bionic_eye', 'bionic_heart'],
  },
  enforcers: {
    weapons: [
      'enforcer_boltgun',
      'enforcer_shotgun',
      'enforcer_sniper_rifle',
      'concussion_carbine',
      'heavy_concussion_ram',
      'grenade_launcher',
      'combat_shotgun',
      'long_rifle',
      'stub_gun',
      'bolt_pistol',
      'power_maul',
      'shock_stave',
      'fighting_knife',
      'frag_grenade',
      'krak_grenade',
      'smoke_grenade',
      'choke_gas_grenade',
      'photon_flash_grenade',
    ],
    armor: ['flak', 'mesh', 'carapace', 'light_carapace', 'heavy_carapace'],
    wargear: ['assault_shield', 'photo_goggles', 'respirator', 'armored_undersuit', 'medicae_kit', 'ammo_belt', 'web_solvent'],
    attachments: ['telescopic_sight', 'mono_sight', 'infra_sight', 'manstopper_shells', 'executioner_ammo', 'las_projector'],
    beasts: ['cyber_mastiff', 'psyber_eagle'],
    bionics: ['bionic_eye', 'bionic_arm', 'bionic_chest'],
  },
  corpsegrinder: {
    weapons: [
      'rotary_flensing_saw',
      'heavy_chain_cleaver',
      'chainglaive',
      'boning_sword',
      'chainaxe',
      'chainsword',
      'flail',
      'fighting_knife',
      'stub_gun',
      'autopistol',
      'laspistol',
      'hand_flamer',
      'flamer',
      'autogun',
      'sawn_off',
      'frag_grenade',
      'krak_grenade',
      'smoke_grenade',
      'incendiary_charge',
    ],
    armor: ['none', 'flak', 'furnace', 'ablative_overlay'],
    wargear: ['stimm_slug', 'respirator', 'frenzon_collar', 'bio_booster'],
    attachments: ['dumdum_rounds', 'inferno_ammo'],
    beasts: ['sumpkroc'],
    bionics: ['bionic_arm', 'bionic_leg', 'lobo_chip', 'sub_dermal_armor'],
  },
  nomads: {
    weapons: [
      'blast_carbine',
      'nomad_longblast',
      'long_rifle',
      'autogun',
      'reclaimed_autogun',
      'sawn_off',
      'scav_scattergun',
      'stub_gun',
      'autopistol',
      'laspistol',
      'shock_stave',
      'force_stave',
      'chainglaive',
      'fighting_knife',
      'frag_grenade',
      'krak_grenade',
      'smoke_grenade',
      'photon_flash_grenade',
    ],
    armor: ['none', 'flak', 'mesh', 'ash_cloak'],
    wargear: ['respirator', 'filter_plugs', 'photo_goggles', 'grapple_launcher', 'cameleoline_cloak', 'blindsnake_pouch'],
    attachments: ['telescopic_sight', 'infra_sight', 'dumdum_rounds', 'gunshroud'],
    beasts: ['sheen_bird'],
    bionics: ['bionic_eye', 'bionic_leg'],
  },
  squats: {
    weapons: [
      'ironhead_autogun',
      'ironhead_boltgun',
      'ironhead_heavy_stubber',
      'shotgun',
      'combat_shotgun',
      'mining_laser',
      'heavy_stubber',
      'heavy_bolter',
      'autocannon',
      'meltagun',
      'flamer',
      'stub_gun',
      'bolt_pistol',
      'power_pick',
      'power_hammer',
      'power_fist',
      'fighting_knife',
      'frag_grenade',
      'krak_grenade',
      'smoke_grenade',
      'melta_bomb',
    ],
    armor: ['flak', 'mesh', 'squat_carapace', 'light_carapace', 'heavy_carapace'],
    wargear: ['respirator', 'filter_plugs', 'photo_goggles', 'armored_undersuit', 'suspensors', 'ammo_belt', 'medicae_kit'],
    attachments: ['manstopper_shells', 'executioner_ammo', 'telescopic_sight', 'suspensor_web'],
    beasts: ['cyber_mastiff', 'psyber_eagle'],
    bionics: ['bionic_arm', 'bionic_chest', 'servo_harness', 'sub_dermal_armor'],
  },
  spyrers: {
    weapons: [
      'orrus_bolt_launchers',
      'orrus_power_fists',
      'orrus_power_talons',
      'jakara_monomolecular_blade',
      'jakara_naga_blade',
      'yeld_laser_gauntlets',
      'yeld_missile_gauntlets',
      'malcadon_whip_claws',
      'malcadon_web_spinner',
      'malcadon_toxin_spines',
    ],
    armor: ['orrus_rig', 'jakara_rig', 'yeld_rig', 'malcadon_rig', 'hunting_rig'],
    wargear: ['assault_shield', 'photo_goggles', 'grapple_launcher', 'grav_chute', 'cameleoline_cloak', 'bio_booster'],
    attachments: [],
    beasts: ['cyber_arachnid'],
    bionics: [],
  },
  genestealer: {
    weapons: [
      'autogun',
      'reclaimed_autogun',
      'lasgun',
      'shotgun',
      'combat_shotgun',
      'sawn_off',
      'grenade_launcher',
      'flamer',
      'seismic_cannon',
      'mining_laser',
      'web_pistol',
      'hand_flamer',
      'autopistol',
      'stub_gun',
      'laspistol',
      'heavy_rock_cutter',
      'power_pick',
      'power_hammer',
      'power_maul',
      'rending_claws',
      'force_stave',
      'fighting_knife',
      'frag_grenade',
      'krak_grenade',
      'smoke_grenade',
      'incendiary_charge',
    ],
    armor: ['none', 'flak', 'mesh', 'hazard_suit', 'ablative_overlay'],
    wargear: ['respirator', 'filter_plugs', 'grapple_launcher', 'armored_undersuit', 'drop_rig', 'web_solvent'],
    attachments: ['dumdum_rounds', 'manstopper_shells', 'gunshroud'],
    beasts: ['psychic_familiar', 'giant_rat'],
    bionics: ['bionic_arm', 'bionic_leg'],
  },
  chaos_helot: {
    weapons: [
      'autogun',
      'reclaimed_autogun',
      'lasgun',
      'shotgun',
      'sawn_off',
      'scav_scattergun',
      'grenade_launcher',
      'flamer',
      'heavy_stubber',
      'heavy_flamer',
      'hand_flamer',
      'autopistol',
      'plasma_pistol',
      'stub_gun',
      'laspistol',
      'chaos_ritual_blade',
      'mutated_claws',
      'force_stave',
      'chainaxe',
      'chainglaive',
      'chainsword',
      'flail',
      'fighting_knife',
      'frag_grenade',
      'krak_grenade',
      'smoke_grenade',
      'incendiary_charge',
    ],
    armor: ['none', 'flak', 'mesh', 'cult_robes'],
    wargear: ['respirator', 'stimm_slug', 'frenzon_collar', 'blindsnake_pouch'],
    attachments: ['dumdum_rounds', 'inferno_ammo', 'rad_rounds'],
    beasts: ['psychic_familiar', 'millisaurs', 'giant_rat'],
    bionics: ['bionic_arm', 'lobo_chip'],
  },
  venators: {
    weapons: [
      'venator_carbine',
      'autogun',
      'lasgun',
      'shotgun',
      'combat_shotgun',
      'boltgun',
      'grenade_launcher',
      'flamer',
      'long_rifle',
      'sniper_long_las',
      'plasma_gun',
      'heavy_bolter',
      'autocannon',
      'lascannon',
      'missile_launcher',
      'plasma_pistol',
      'bolt_pistol',
      'needle_pistol',
      'laspistol',
      'autopistol',
      'stub_gun',
      'dueling_saber',
      'chainsword',
      'chainaxe',
      'power_sword',
      'power_axe',
      'power_maul',
      'power_fist',
      'fighting_knife',
      'frag_grenade',
      'krak_grenade',
      'smoke_grenade',
      'photon_flash_grenade',
      'melta_bomb',
    ],
    armor: ['flak', 'mesh', 'bounty_coat', 'carapace', 'light_carapace', 'heavy_carapace', 'ablative_overlay'],
    wargear: ['photo_goggles', 'respirator', 'grapple_launcher', 'drop_rig', 'grav_chute', 'suspensors', 'armored_undersuit', 'cameleoline_cloak', 'bio_booster', 'medicae_kit', 'ammo_belt'],
    attachments: ['telescopic_sight', 'mono_sight', 'infra_sight', 'las_projector', 'manstopper_shells', 'executioner_ammo', 'dumdum_rounds', 'hotshot_las_pack', 'gunshroud'],
    beasts: ['cyber_mastiff', 'phyrr_cat', 'phelynx', 'grapplehawk', 'psyber_eagle'],
    bionics: ['bionic_eye', 'bionic_arm', 'bionic_leg', 'bionic_heart', 'bionic_chest', 'servo_harness', 'sub_dermal_armor'],
  },
  outcasts: {
    weapons: [
      'autogun',
      'reclaimed_autogun',
      'lasgun',
      'shotgun',
      'combat_shotgun',
      'sawn_off',
      'scav_scattergun',
      'boltgun',
      'grenade_launcher',
      'flamer',
      'heavy_stubber',
      'heavy_crossbow',
      'stub_gun',
      'autopistol',
      'laspistol',
      'plasma_pistol',
      'hand_flamer',
      'chainsword',
      'chainaxe',
      'spud_jacker',
      'flail',
      'force_stave',
      'fighting_knife',
      'shock_stave',
      'frag_grenade',
      'krak_grenade',
      'smoke_grenade',
      'incendiary_charge',
    ],
    armor: ['none', 'flak', 'mesh', 'hazard_suit', 'ablative_overlay'],
    wargear: ['respirator', 'filter_plugs', 'stimm_slug', 'grapple_launcher', 'drop_rig', 'photo_goggles', 'blindsnake_pouch', 'ammo_belt'],
    attachments: ['dumdum_rounds', 'manstopper_shells', 'telescopic_sight', 'suspensor_web'],
    beasts: ['cyber_mastiff', 'psychic_familiar', 'phelynx', 'millisaurs', 'giant_rat'],
    bionics: ['bionic_eye', 'bionic_arm', 'bionic_leg', 'bionic_heart', 'lobo_chip'],
  },
};

export type SpyrerRigId = 'orrus' | 'jakara' | 'yeld' | 'malcadon';

export interface SpyrerRigOption {
  id: string;
  label: string;
  weaponId: string;
  note: string;
}

export interface SpyrerRigSet {
  id: SpyrerRigId;
  name: string;
  armorId: string;
  saveLabel: string;
  roleTag: string;
  accentColor: string;
  /** Weapons that always come integrated together on this armor suit */
  bundledWeapons: string[];
  /** Wargear integrated into this armor suit */
  bundledWargear: WargearId[];
  bundledSummary: string;
  /** Mutually-exclusive choice out of several weapon modules intended for this armor */
  choicePrompt: string;
  choices: SpyrerRigOption[];
  /** All weapon IDs that legally belong to this Hunting Rig */
  intendedWeapons: string[];
}

export const SPYRER_RIG_SETS: Record<SpyrerRigId, SpyrerRigSet> = {
  orrus: {
    id: 'orrus',
    name: 'Orrus Hunting Rig',
    armorId: 'orrus_rig',
    saveLabel: '3+ Save',
    roleTag: 'Heavy Assault Exo-Rig',
    accentColor: '#f59e0b',
    bundledWeapons: ['orrus_bolt_launchers'],
    bundledWargear: [],
    bundledSummary: 'Orrus Hunting Rig (3+) + Shoulder Bolt Launchers',
    choicePrompt: 'Choose 1 Paired Arm Weapon:',
    choices: [
      {
        id: 'orrus_fists',
        label: 'Power Fists',
        weaponId: 'orrus_power_fists',
        note: 'S7 AP-2 D2 · Knockback & Sever',
      },
      {
        id: 'orrus_talons',
        label: 'Power Talons',
        weaponId: 'orrus_power_talons',
        note: 'S5 AP-2 D2 · Parry, Rending & Sever',
      },
    ],
    intendedWeapons: ['orrus_bolt_launchers', 'orrus_power_fists', 'orrus_power_talons'],
  },
  jakara: {
    id: 'jakara',
    name: 'Jakara Hunting Rig',
    armorId: 'jakara_rig',
    saveLabel: '3+ Save',
    roleTag: 'Mirror-Shield Duelist',
    accentColor: '#38bdf8',
    bundledWeapons: [],
    bundledWargear: ['assault_shield'],
    bundledSummary: 'Jakara Hunting Rig (3+) + Integrated Mirror Shield',
    choicePrompt: 'Choose 1 Spire Blade:',
    choices: [
      {
        id: 'jakara_mono',
        label: 'Monomolecular Blade',
        weaponId: 'jakara_monomolecular_blade',
        note: 'S4 AP-3 D2 · Parry & Sever',
      },
      {
        id: 'jakara_naga',
        label: 'Naga-Blade',
        weaponId: 'jakara_naga_blade',
        note: 'S4 AP-2 D2 · Versatile & Toxin',
      },
    ],
    intendedWeapons: ['jakara_monomolecular_blade', 'jakara_naga_blade'],
  },
  yeld: {
    id: 'yeld',
    name: 'Yeld Hunting Rig',
    armorId: 'yeld_rig',
    saveLabel: '4+ Save',
    roleTag: 'Winged Marksman Rig',
    accentColor: '#a855f7',
    bundledWeapons: [],
    bundledWargear: ['photo_goggles'],
    bundledSummary: 'Yeld Hunting Rig (4+) + Chameleoline Optics',
    choicePrompt: 'Choose 1 Gauntlet Array:',
    choices: [
      {
        id: 'yeld_laser',
        label: 'Laser Gauntlets',
        weaponId: 'yeld_laser_gauntlets',
        note: '16" S4 AP-1 · Rapid Fire & Plentiful',
      },
      {
        id: 'yeld_missile',
        label: 'Missile Gauntlets',
        weaponId: 'yeld_missile_gauntlets',
        note: '16" S4 AP-1 D2 · Blast & Concussion',
      },
    ],
    intendedWeapons: ['yeld_laser_gauntlets', 'yeld_missile_gauntlets'],
  },
  malcadon: {
    id: 'malcadon',
    name: 'Malcadon Hunting Rig',
    armorId: 'malcadon_rig',
    saveLabel: '4+ Save',
    roleTag: 'Web-Stalker Assassin',
    accentColor: '#22c55e',
    bundledWeapons: ['malcadon_whip_claws'],
    bundledWargear: ['grapple_launcher'],
    bundledSummary: 'Malcadon Rig (4+) + Grapnel + Paired Claws',
    choicePrompt: 'Choose 1 Wrist Launcher:',
    choices: [
      {
        id: 'malcadon_web',
        label: 'Web Spinner',
        weaponId: 'malcadon_web_spinner',
        note: 'Template · Auto-Hit & Concussion',
      },
      {
        id: 'malcadon_spines',
        label: 'Toxin Spines',
        weaponId: 'malcadon_toxin_spines',
        note: 'Sidearm · Rapid Fire & Toxin',
      },
    ],
    intendedWeapons: ['malcadon_whip_claws', 'malcadon_web_spinner', 'malcadon_toxin_spines'],
  },
};

export const SPYRER_RIG_LIST: SpyrerRigSet[] = [
  SPYRER_RIG_SETS.orrus,
  SPYRER_RIG_SETS.jakara,
  SPYRER_RIG_SETS.yeld,
  SPYRER_RIG_SETS.malcadon,
];

export const SPYRER_ARMOR_IDS = new Set<string>([
  'hunting_rig',
  'orrus_rig',
  'jakara_rig',
  'yeld_rig',
  'malcadon_rig',
]);

export function getSpyrerRigForArmor(armorId: string): SpyrerRigSet | null {
  return SPYRER_RIG_LIST.find((r) => r.armorId === armorId) || null;
}

export function getSpyrerRigForWeapon(weaponId: string): SpyrerRigSet | null {
  return SPYRER_RIG_LIST.find((r) => r.intendedWeapons.includes(weaponId)) || null;
}

export function inferFighterSpyrerRig(fighter: Pick<Fighter, 'armorId' | 'weapons'>): SpyrerRigId {
  const byArmor = getSpyrerRigForArmor(fighter.armorId);
  if (byArmor) return byArmor.id;
  for (const wid of fighter.weapons) {
    const byWep = getSpyrerRigForWeapon(wid);
    if (byWep) return byWep.id;
  }
  return 'orrus';
}

/**
 * Illicit / contraband items sold exclusively through the Black Market
 * (unless natively listed on a House's own House Equipment List).
 */
export const BLACK_MARKET_WEAPONS = new Set<string>([
  'plasma_gun',
  'plasma_cannon',
  'plasma_pistol',
  'meltagun',
  'multi_melta',
  'lascannon',
  'heavy_bolter',
  'graviton_gun',
  'grav_pistol',
  'hand_flamer',
  'heavy_flamer',
  'choke_gas_grenade',
  'scare_gas_grenade',
  'incendiary_charge',
  'melta_bomb',
  'force_stave',
]);

export const BLACK_MARKET_ARMOR = new Set<string>(['furnace', 'heavy_carapace']);

export const BLACK_MARKET_WARGEAR = new Set<WargearId>([
  'stimm_slug',
  'refractor_field',
  'conversion_field',
  'displacer_field',
  'photo_goggles',
  'suspensors',
  'frenzon_collar',
  'cameleoline_cloak',
  'bio_booster',
  'blindsnake_pouch',
]);

export const BLACK_MARKET_ATTACHMENTS = new Set<WeaponAttachmentId>([
  'inferno_ammo',
  'infra_sight',
  'rad_rounds',
  'executioner_ammo',
]);

export const RARE_TRADING_POST_ARMOR = new Set<string>(['carapace', 'light_carapace', 'heavy_carapace']);

export function isOnHouseList(houseId: HouseId, kind: EquipmentKind, itemId: string): boolean {
  const list = HOUSE_EQUIPMENT_LISTS[houseId];
  switch (kind) {
    case 'weapon':
      return list.weapons.includes(itemId);
    case 'armor':
      return list.armor.includes(itemId);
    case 'wargear':
      return list.wargear.includes(itemId as WargearId);
    case 'attachment':
      return list.attachments.includes(itemId as WeaponAttachmentId);
    case 'beast':
      return list.beasts.includes(itemId as ExoticBeastId);
    case 'bionic':
      return list.bionics.includes(itemId as BionicId);
  }
}

/**
 * Classifies where a specific item comes from for a given House:
 * - 'house_list': Native to this House's Equipment List
 * - 'trading_post': Universal Underhive Trading Post (off-list)
 * - 'black_market': Illicit / Contraband Black Market (off-list)
 * - 'restricted': Exclusive to a different House (never stocked here)
 */
export function getItemMarketSource(
  houseId: HouseId,
  kind: EquipmentKind,
  itemId: string
): EquipmentSource | 'restricted' {
  if (isOnHouseList(houseId, kind, itemId)) {
    return 'house_list';
  }

  switch (kind) {
    case 'weapon': {
      const w = WEAPON_CATALOG[itemId];
      if (!w) return 'restricted';
      if (w.houseExclusive && !w.houseExclusive.includes(houseId)) return 'restricted';
      return BLACK_MARKET_WEAPONS.has(itemId) ? 'black_market' : 'trading_post';
    }
    case 'armor': {
      const a = ARMOR_CATALOG[itemId];
      if (!a) return 'restricted';
      if (SPYRER_ARMOR_IDS.has(itemId) && houseId !== 'spyrers') return 'restricted';
      if (itemId === 'squat_carapace' && houseId !== 'squats') return 'restricted';
      if (itemId === 'bodiglove' && houseId !== 'vansaar') return 'restricted';
      if (BLACK_MARKET_ARMOR.has(itemId)) return 'black_market';
      return 'trading_post';
    }
    case 'wargear': {
      if (!(itemId in WARGEAR_CATALOG)) return 'restricted';
      return BLACK_MARKET_WARGEAR.has(itemId as WargearId) ? 'black_market' : 'trading_post';
    }
    case 'attachment': {
      if (!(itemId in WEAPON_ATTACHMENTS)) return 'restricted';
      return BLACK_MARKET_ATTACHMENTS.has(itemId as WeaponAttachmentId)
        ? 'black_market'
        : 'trading_post';
    }
    case 'beast': {
      const b = EXOTIC_BEASTS[itemId as ExoticBeastId];
      if (!b) return 'restricted';
      if (b.houses.length > 0 && !b.houses.includes(houseId)) return 'restricted';
      return 'trading_post';
    }
    case 'bionic': {
      const b = BIONICS_CATALOG[itemId as BionicId];
      if (!b) return 'restricted';
      if (b.houseExclusive && !b.houseExclusive.includes(houseId)) return 'restricted';
      return 'trading_post';
    }
  }
}

/**
 * In Necromunda, Leaders, Champions, Specialists, and Brutes have Trading Post / Black Market
 * access post-founding; Core Gangers, Prospects, and Juves are restricted to their House List
 * unless promoted to Specialist or explicitly granted Special Access.
 */
export function roleHasPostFoundingMarketAccess(houseId: HouseId, role: FighterRole): boolean {
  if (houseId === 'spyrers') return false;
  return role === 'Leader' || role === 'Champion' || role === 'Specialist' || role === 'Brute';
}

export function fighterCanAccessMarketSource(
  fighter: Pick<Fighter, 'houseId' | 'role' | 'specialMarketAccess'> &
    Partial<Pick<Fighter, 'geneSmith' | 'geneSmithUpgrades'>>,
  source: EquipmentSource,
  context: 'founding' | 'campaign' | 'open'
): { allowed: boolean; reason?: string } {
  if (source === 'house_list') {
    return { allowed: true };
  }
  if (context === 'open') {
    return { allowed: true };
  }
  if (fighter.specialMarketAccess) {
    return { allowed: true };
  }
  if (hasGeneSmithUpgrade(fighter, 'guild_taught_savant')) {
    return { allowed: true };
  }
  if (context === 'founding') {
    return {
      allowed: false,
      reason:
        source === 'black_market'
          ? 'Founding fighters use House List only — grant Special Access or switch to Open mode for Black Market'
          : 'Founding fighters use House List only — grant Special Access or switch to Open mode for Trading Post',
    };
  }
  // Campaign mode
  if (fighter.houseId === 'spyrers') {
    return {
      allowed: false,
      reason: 'Spyre Hunting Rigs use Spire House List tech only (no Underhive market)',
    };
  }
  if (roleHasPostFoundingMarketAccess(fighter.houseId, fighter.role)) {
    return { allowed: true };
  }
  return {
    allowed: false,
    reason: `${fighter.role}s are House List only — Trading Post / Black Market requires Leader, Champion, Specialist, or Brute`,
  };
}

/**
 * Returns the minimum Rare Trade Score required to purchase an item in Campaign mode.
 * 0 = always stocked (Common / House List / Outlaw Common Black Market).
 * 10 = requires Rare Trade Roll ≥ 10.
 */
export function getRequiredTradeScore(
  houseId: HouseId,
  kind: EquipmentKind,
  itemId: string,
  alignment: GangAlignment = 'law_abiding'
): number {
  const source = getItemMarketSource(houseId, kind, itemId);
  if (source === 'house_list') return 0;
  if (source === 'restricted') return 99;

  let isRare = false;
  switch (kind) {
    case 'weapon':
      isRare = WEAPON_CATALOG[itemId]?.rarity === 'Rare';
      break;
    case 'armor':
      isRare = RARE_TRADING_POST_ARMOR.has(itemId);
      break;
    case 'wargear':
      isRare = WARGEAR_CATALOG[itemId as WargearId]?.rarity === 'Rare';
      break;
    case 'attachment':
      isRare = WEAPON_ATTACHMENTS[itemId as WeaponAttachmentId]?.rarity === 'Rare';
      break;
    case 'beast':
      isRare = (EXOTIC_BEASTS[itemId as ExoticBeastId]?.cost ?? 0) >= 80;
      break;
    case 'bionic':
      isRare = (BIONICS_CATALOG[itemId as BionicId]?.cost ?? 0) >= 45;
      break;
  }

  if (source === 'black_market') {
    // Outlaws can acquire Common contraband without a Rare Trade roll; Law-Abiding gangs must always roll 10+ in the Black Market
    if (!isRare && alignment === 'outlaw') return 0;
    return 10;
  }

  return isRare ? 10 : 0;
}

export const EQUIPMENT_SOURCE_LABELS: Record<
  EquipmentSource,
  { label: string; shortTag: string; badgeClass: string; desc: string }
> = {
  house_list: {
    label: 'House List',
    shortTag: 'House',
    badgeClass: 'bg-[#1a281d] border-[#22c55e]/50 text-[#86efac]',
    desc: 'Native House Equipment List — always available during founding & campaigns with no Trade Roll.',
  },
  trading_post: {
    label: 'Trading Post',
    shortTag: 'TP',
    badgeClass: 'bg-[#172334] border-[#38bdf8]/50 text-[#7dd3fc]',
    desc: 'Universal Guild Trading Post — requires Special Access (or Officer/Specialist in Campaign); Rare items need Trade 10+.',
  },
  black_market: {
    label: 'Black Market',
    shortTag: 'BM',
    badgeClass: 'bg-[#2a151b] border-[#f43f5e]/50 text-[#fda4af]',
    desc: 'Illicit Underhive Black Market — requires Special Access & Trade 10+; Outlaws get -15% cost & +2 Trade Roll.',
  },
};
