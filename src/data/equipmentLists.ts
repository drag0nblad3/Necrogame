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
      'combat_shotgun',
      'sawn_off',
      'needle_rifle',
      'chem_thrower',
      'laspistol',
      'stub_gun',
      'plasma_pistol',
      'stiletto_knife',
      'fighting_knife',
      'shock_stave',
      'power_sword',
      'frag_grenade',
      'krak_grenade',
      'smoke_grenade',
      'choke_gas_grenade',
    ],
    armor: ['none', 'flak', 'mesh'],
    wargear: ['respirator', 'stimm_slug', 'photo_goggles'],
    attachments: ['dumdum_rounds', 'telescopic_sight'],
    beasts: ['phyrr_cat'],
    bionics: [],
  },
  goliath: {
    weapons: [
      'stub_cannon',
      'combat_shotgun',
      'sawn_off',
      'boltgun',
      'rivet_cannon',
      'heavy_stubber',
      'stub_gun',
      'renderizer',
      'servo_claw',
      'chainsword',
      'fighting_knife',
      'frag_grenade',
      'krak_grenade',
      'smoke_grenade',
    ],
    armor: ['none', 'flak', 'furnace'],
    wargear: ['stimm_slug', 'respirator', 'armored_undersuit'],
    attachments: ['dumdum_rounds', 'manstopper_shells'],
    beasts: ['sumpkroc'],
    bionics: [],
  },
  vansaar: {
    weapons: [
      'lasgun',
      'las_carbine',
      'suppression_laser',
      'plasma_gun',
      'meltagun',
      'rad_cannon',
      'long_rifle',
      'laspistol',
      'plasma_pistol',
      'power_sword',
      'shock_stave',
      'fighting_knife',
      'frag_grenade',
      'krak_grenade',
      'smoke_grenade',
    ],
    armor: ['none', 'flak', 'mesh', 'bodiglove'],
    wargear: ['photo_goggles', 'respirator', 'refractor_field', 'suspensors', 'armored_undersuit'],
    attachments: ['telescopic_sight', 'infra_sight'],
    beasts: ['cyber_arachnid'],
    bionics: ['ocular_cyber', 'cranial_cyber', 'motive_cyber', 'torsonic_cyber'],
  },
  orlock: {
    weapons: [
      'autogun',
      'combat_shotgun',
      'sawn_off',
      'scav_scattergun',
      'boltgun',
      'heavy_stubber',
      'stub_gun',
      'laspistol',
      'servo_claw',
      'chainsword',
      'fighting_knife',
      'frag_grenade',
      'krak_grenade',
      'smoke_grenade',
    ],
    armor: ['none', 'flak', 'mesh'],
    wargear: ['respirator', 'photo_goggles', 'grapple_launcher'],
    attachments: ['dumdum_rounds', 'manstopper_shells', 'telescopic_sight'],
    beasts: ['cyber_mastiff'],
    bionics: [],
  },
  cawdor: {
    weapons: [
      'blunderpole',
      'autogun',
      'sawn_off',
      'scav_scattergun',
      'long_rifle',
      'stub_gun',
      'hand_flamer',
      'power_sword',
      'shock_stave',
      'chainsword',
      'fighting_knife',
      'frag_grenade',
      'krak_grenade',
      'smoke_grenade',
    ],
    armor: ['none', 'flak', 'mesh'],
    wargear: ['respirator', 'grapple_launcher'],
    attachments: ['dumdum_rounds', 'inferno_ammo'],
    beasts: ['sheen_bird'],
    bionics: [],
  },
  delaque: {
    weapons: [
      'lasgun',
      'autogun',
      'long_rifle',
      'needle_rifle',
      'web_gun',
      'laspistol',
      'stub_gun',
      'plasma_pistol',
      'web_pistol',
      'web_gauntlet',
      'stiletto_knife',
      'fighting_knife',
      'frag_grenade',
      'smoke_grenade',
      'choke_gas_grenade',
    ],
    armor: ['none', 'flak', 'mesh'],
    wargear: ['photo_goggles', 'grapple_launcher', 'respirator'],
    attachments: ['infra_sight', 'telescopic_sight'],
    beasts: ['psychic_familiar'],
    bionics: [],
  },
  enforcers: {
    weapons: [
      'enforcer_boltgun',
      'concussion_carbine',
      'combat_shotgun',
      'long_rifle',
      'stub_gun',
      'shock_stave',
      'fighting_knife',
      'frag_grenade',
      'krak_grenade',
      'smoke_grenade',
      'choke_gas_grenade',
    ],
    armor: ['flak', 'mesh', 'carapace'],
    wargear: ['assault_shield', 'photo_goggles', 'respirator', 'armored_undersuit'],
    attachments: ['telescopic_sight', 'infra_sight', 'manstopper_shells'],
    beasts: ['cyber_mastiff'],
    bionics: [],
  },
  corpsegrinder: {
    weapons: [
      'rotary_flensing_saw',
      'boning_sword',
      'chainsword',
      'fighting_knife',
      'stub_gun',
      'laspistol',
      'hand_flamer',
      'autogun',
      'sawn_off',
      'frag_grenade',
      'krak_grenade',
      'smoke_grenade',
    ],
    armor: ['none', 'flak', 'furnace'],
    wargear: ['stimm_slug', 'respirator'],
    attachments: ['dumdum_rounds'],
    beasts: ['sumpkroc'],
    bionics: [],
  },
  nomads: {
    weapons: [
      'blast_carbine',
      'long_rifle',
      'autogun',
      'sawn_off',
      'scav_scattergun',
      'stub_gun',
      'laspistol',
      'shock_stave',
      'fighting_knife',
      'frag_grenade',
      'krak_grenade',
      'smoke_grenade',
    ],
    armor: ['none', 'flak', 'mesh'],
    wargear: ['respirator', 'photo_goggles', 'grapple_launcher'],
    attachments: ['telescopic_sight', 'dumdum_rounds'],
    beasts: ['sheen_bird'],
    bionics: [],
  },
  squats: {
    weapons: [
      'ironhead_autogun',
      'ironhead_boltgun',
      'combat_shotgun',
      'mining_laser',
      'heavy_stubber',
      'meltagun',
      'stub_gun',
      'power_pick',
      'fighting_knife',
      'frag_grenade',
      'krak_grenade',
      'smoke_grenade',
    ],
    armor: ['flak', 'mesh', 'squat_carapace'],
    wargear: ['respirator', 'photo_goggles', 'armored_undersuit', 'suspensors'],
    attachments: ['manstopper_shells', 'telescopic_sight'],
    beasts: ['cyber_mastiff'],
    bionics: [],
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
    wargear: ['assault_shield', 'photo_goggles', 'grapple_launcher'],
    attachments: [],
    beasts: ['cyber_arachnid'],
    bionics: [],
  },
  genestealer: {
    weapons: [
      'autogun',
      'lasgun',
      'combat_shotgun',
      'sawn_off',
      'seismic_cannon',
      'mining_laser',
      'web_pistol',
      'hand_flamer',
      'stub_gun',
      'laspistol',
      'heavy_rock_cutter',
      'power_pick',
      'rending_claws',
      'fighting_knife',
      'frag_grenade',
      'krak_grenade',
      'smoke_grenade',
    ],
    armor: ['none', 'flak', 'mesh', 'hazard_suit'],
    wargear: ['respirator', 'grapple_launcher', 'armored_undersuit'],
    attachments: ['dumdum_rounds', 'manstopper_shells'],
    beasts: ['psychic_familiar'],
    bionics: [],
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
  'plasma_pistol',
  'meltagun',
  'heavy_bolter',
  'hand_flamer',
  'choke_gas_grenade',
]);

export const BLACK_MARKET_ARMOR = new Set<string>(['furnace']);

export const BLACK_MARKET_WARGEAR = new Set<WargearId>([
  'stimm_slug',
  'refractor_field',
  'photo_goggles',
  'suspensors',
]);

export const BLACK_MARKET_ATTACHMENTS = new Set<WeaponAttachmentId>([
  'inferno_ammo',
  'infra_sight',
]);

export const RARE_TRADING_POST_ARMOR = new Set<string>(['carapace']);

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
  fighter: Pick<Fighter, 'houseId' | 'role' | 'specialMarketAccess'>,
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
