import {
  ArenaTile,
  BionicId,
  ExoticBeastId,
  FaithActId,
  GeneSmithOriginId,
  GeneSmithUpgradeId,
  HangerOnId,
  HouseId,
  LegendaryNameId,
  SkillId,
  SkirmishFighter,
  SkirmishState,
  SquatAncestryId,
  TacticsCardId,
  WargearId,
  Weapon,
  WeaponAttachmentId,
  WeaponTrait,
  WyrdPowerId,
} from '../types/game';
import {
  formatGeneSmithLabel,
  GENE_SMITH_ORIGINS,
  GENE_SMITH_UPGRADES,
  getGeneSmithCostDelta,
} from './geneSmithing';
import {
  ABHUMAN_LINEAGES,
  BRUTE_VARIANTS,
  FIGHTER_VARIANTS,
  OUTCAST_ARCHETYPES,
} from './expansionContent';
import {
  getSpyrerRigForArmor,
  getSpyrerRigForWeapon,
  SPYRER_RIG_SETS,
  SpyrerRigId,
} from './equipmentLists';
import { getIntelligence, getWillpower } from '../game/characteristics';
import { HOUSES } from './houses';
import { WEAPON_TRAIT_RULES } from './rules';
import { HOUSE_ACTIVE_RULES, SKILL_CATALOG, UNDERDOG_TACTICS_CARDS } from './skills';
import {
  BIONICS_CATALOG,
  CAWDOR_FAITH_ACTS,
  ESCHER_CHEMS,
  EXOTIC_BEASTS,
  getWyrdPowerCost,
  HANGERS_ON_CATALOG,
  LEGENDARY_NAMES,
  SQUAT_ANCESTRIES,
  WARGEAR_CATALOG,
  WEAPON_ATTACHMENTS,
  WYRD_DISCIPLINE_LABELS,
  WYRD_POWERS,
} from './wargear';
import { ARMOR_CATALOG, formatWeaponStrength, WEAPON_CATALOG } from './weapons';

export interface RuleReminderStat {
  label: string;
  value: string;
}

export interface RuleReminderSubItem {
  title: string;
  detail: string;
}

export interface RuleReminderContent {
  kind: string;
  title: string;
  subtitle?: string;
  summary: string;
  stats?: RuleReminderStat[];
  subItems?: RuleReminderSubItem[];
  footerNote?: string;
}

function formatMod(n: number): string {
  if (n > 0) return `+${n}`;
  return `${n}`;
}

export function getWeaponReminder(
  weaponOrId: Weapon | string,
  attachments?: WeaponAttachmentId[]
): RuleReminderContent | null {
  const weapon = typeof weaponOrId === 'string' ? WEAPON_CATALOG[weaponOrId] : weaponOrId;
  if (!weapon) return null;

  const isMelee = weapon.category === 'Melee';
  const shortIn = weapon.shortRange * 2;
  const longIn = weapon.longRange * 2;

  const stats: RuleReminderStat[] = [
    {
      label: 'Range',
      value: isMelee
        ? weapon.traits.includes('Versatile')
          ? 'Eng / 2"'
          : 'Engaged'
        : `${shortIn}" / ${longIn}"`,
    },
    {
      label: 'Acc',
      value: isMelee
        ? formatMod(weapon.accShort)
        : `${formatMod(weapon.accShort)} / ${formatMod(weapon.accLong)}`,
    },
    { label: 'Str', value: isMelee ? formatWeaponStrength(weapon) : `${weapon.strength}` },
    { label: 'AP', value: weapon.ap === 0 ? '—' : `${weapon.ap}` },
    { label: 'Dmg', value: `${weapon.damage}` },
    { label: 'Ammo', value: isMelee ? '—' : `${weapon.ammo}+` },
  ];

  const subItems: RuleReminderSubItem[] = weapon.traits.map((trait) => {
    const info = WEAPON_TRAIT_RULES[trait];
    return {
      title: info?.shortLabel || trait,
      detail: info?.description || 'Special Necromunda weapon trait.',
    };
  });

  if (weapon.altProfile) {
    const ap = weapon.altProfile;
    subItems.unshift({
      title: `Alt Mode: ${ap.label} (${ap.shortRange * 2}"/${ap.longRange * 2}")`,
      detail: `S${ap.strength} · AP ${ap.ap === 0 ? '—' : ap.ap} · D${ap.damage} · Ammo ${ap.ammo}+${
        ap.traits.length > 0 ? ` · ${ap.traits.join(', ')}` : ''
      }. Toggle inline in the combat weapon bar.`,
    });
  }

  if (attachments && attachments.length > 0) {
    for (const aid of attachments) {
      const att = WEAPON_ATTACHMENTS[aid];
      if (att) {
        subItems.push({
          title: `Equipped: ${att.name}`,
          detail: att.summary,
        });
      }
    }
  }

  const rig = getSpyrerRigForWeapon(weapon.id);
  const subtitleParts: string[] = [weapon.category, `${weapon.cost} Cr`, weapon.rarity];
  if (weapon.houseExclusive && weapon.houseExclusive.length > 0) {
    subtitleParts.push(weapon.houseExclusive.map((h) => HOUSES[h]?.shortName || h).join(' / '));
  }

  const summary = rig
    ? `Integrated ${rig.name} weapon module (${rig.roleTag}). ${isMelee ? 'Used in Charge or Fight actions.' : 'Fires during Shoot actions; the Ammo symbol on the Firepower die forces an Ammo check.'}`
    : isMelee
    ? 'Close-quarters melee weapon used during Charge (2 AP Double) or Fight (1 AP Basic) actions.'
    : weapon.category === 'Heavy'
    ? 'Heavy support weapon. Requires a Double (2 AP) Shoot action if Unwieldy unless paired with Weapon Suspensors.'
    : weapon.category === 'Grenade'
    ? 'Thrown weapon. A failed Ammo check means the fighter has run out, and grenades cannot be reloaded.'
    : weapon.category === 'Pistol'
    ? 'Close-range sidearm usable both for Shoot actions and in Melee combat.'
    : 'Ranged firearm used during Shoot (1 AP Basic) actions. Any hit automatically Pins a standing target.';

  return {
    kind: rig ? 'Spyrer Rig Weapon' : 'Weapon Profile',
    title: weapon.name,
    subtitle: subtitleParts.join(' · '),
    summary,
    stats,
    subItems: subItems.length > 0 ? subItems : undefined,
    footerNote: rig
      ? `Intended for ${rig.name} (${rig.bundledSummary}).`
      : '1 grid tile = 2". Every shot rolls a Firepower die: its Ammo symbol forces an Ammo check.',
  };
}

export function getTraitReminder(trait: WeaponTrait): RuleReminderContent | null {
  const info = WEAPON_TRAIT_RULES[trait];
  if (!info) return null;
  return {
    kind: 'Weapon Trait',
    title: info.shortLabel,
    summary: info.description,
  };
}

export function getArmorReminder(armorId: string): RuleReminderContent | null {
  const armor = ARMOR_CATALOG[armorId];
  if (!armor) return null;

  const rig = getSpyrerRigForArmor(armorId);
  const subItems: RuleReminderSubItem[] = [];

  if (rig) {
    subItems.push({
      title: 'Included Automatically',
      detail: rig.bundledSummary,
    });
    subItems.push({
      title: rig.choicePrompt.replace(/:$/, ''),
      detail: rig.choices.map((c) => `${c.label} (${c.note})`).join(' OR '),
    });
  }

  return {
    kind: rig ? 'Spyrer Hunting Rig' : 'Armor',
    title: armor.name,
    subtitle: `${armor.save >= 7 ? 'No Save' : `${armor.save}+ Save`} · ${armor.cost} Cr`,
    summary: armor.description,
    stats: [
      { label: 'Save', value: armor.save >= 7 ? 'None' : `${armor.save}+` },
      { label: 'Cost', value: `${armor.cost} Cr` },
      ...(rig ? [{ label: 'Class', value: rig.roleTag }] : []),
    ],
    subItems: subItems.length > 0 ? subItems : undefined,
    footerNote:
      'Armor Save is reduced by enemy AP. Armored Undersuit improves Save by +1 (min 2+); Refractor Field provides a 5+ AP-ignoring Field Save.',
  };
}

export function getSpyrerRigReminder(rigId: SpyrerRigId): RuleReminderContent | null {
  const rig = SPYRER_RIG_SETS[rigId];
  if (!rig) return null;
  const armor = ARMOR_CATALOG[rig.armorId];

  const subItems: RuleReminderSubItem[] = [
    {
      title: 'Integrated Gear Set',
      detail: rig.bundledSummary,
    },
    ...rig.choices.map((choice) => ({
      title: `Option: ${choice.label}`,
      detail: choice.note,
    })),
  ];

  return {
    kind: 'Spyrer Hunting Rig Set',
    title: rig.name,
    subtitle: `${rig.saveLabel} · ${rig.roleTag} · ${armor?.cost ?? 70} Cr`,
    summary: armor?.description || rig.bundledSummary,
    subItems,
    footerNote:
      'Spyrer rigs lock their weapon slots to the modules built into that specific Spire suit.',
  };
}

export function getWargearReminder(id: WargearId | string): RuleReminderContent | null {
  const item = WARGEAR_CATALOG[id as WargearId];
  if (!item) return null;
  return {
    kind: 'Wargear',
    title: item.name,
    subtitle: `${item.cost} Cr · ${item.rarity}`,
    summary: item.description,
    stats: [
      { label: 'Cost', value: `${item.cost} Cr` },
      { label: 'Rarity', value: item.rarity },
    ],
  };
}

export function getAttachmentReminder(id: WeaponAttachmentId | string): RuleReminderContent | null {
  const item = WEAPON_ATTACHMENTS[id as WeaponAttachmentId];
  if (!item) return null;
  return {
    kind: 'Weapon Attachment / Ammo',
    title: item.name,
    subtitle: `${item.cost} Cr · ${item.rarity}`,
    summary: item.summary,
    stats: [
      { label: 'Cost', value: `${item.cost} Cr` },
      { label: 'Rarity', value: item.rarity },
    ],
  };
}

export function getBionicReminder(id: BionicId | string): RuleReminderContent | null {
  const item = BIONICS_CATALOG[id as BionicId];
  if (!item) return null;
  return {
    kind: item.houseExclusive ? 'Cyberteknika Implant' : 'Bionic Implant',
    title: item.name,
    subtitle: `${item.cost} Cr · Cures ${item.curesKeyword} injuries`,
    summary: item.summary,
    stats: [
      { label: 'Cost', value: `${item.cost} Cr` },
      { label: 'Cures', value: item.curesKeyword },
    ],
  };
}

export function getBeastReminder(id: ExoticBeastId | string): RuleReminderContent | null {
  const item = EXOTIC_BEASTS[id as ExoticBeastId];
  if (!item) return null;
  return {
    kind: 'Exotic Beast Companion',
    title: item.name,
    subtitle: `${item.cost} Cr · ${item.houses.map((h) => HOUSES[h]?.shortName || h).join(' / ')}`,
    summary: item.summary,
    stats: [{ label: 'Cost', value: `${item.cost} Cr` }],
    footerNote: 'Deploys alongside its handler as a 3D companion miniature on the battlefield.',
  };
}

export function getSkillReminder(id: SkillId | string): RuleReminderContent | null {
  const item = SKILL_CATALOG[id as SkillId];
  if (!item) return null;
  return {
    kind: `${item.tree} Skill`,
    title: item.name,
    subtitle: `${item.tree} Tree`,
    summary: item.summary,
  };
}

export function getWyrdPowerReminder(id: WyrdPowerId | string): RuleReminderContent | null {
  const item = WYRD_POWERS[id as WyrdPowerId];
  if (!item) return null;
  const disc = WYRD_DISCIPLINE_LABELS[item.discipline];
  return {
    kind: `${disc?.name || item.discipline} Wyrd Power`,
    title: item.name,
    subtitle: `${disc?.name || item.discipline} · ${item.rangeTiles > 0 ? `${item.rangeTiles * 2}" Range` : 'Self'} · ${getWyrdPowerCost(id as WyrdPowerId)} AP · 2D6 against Willpower`,
    summary: item.summary,
    stats: [
      { label: 'Discipline', value: disc?.name || item.discipline },
      { label: 'Target', value: item.targetMode === 'enemy' ? 'Enemy' : 'Self' },
      { label: 'Range', value: item.rangeTiles > 0 ? `${item.rangeTiles * 2}"` : 'Self' },
    ],
  };
}

export function getTacticsCardReminder(id: TacticsCardId | string): RuleReminderContent | null {
  const card = UNDERDOG_TACTICS_CARDS[id as TacticsCardId];
  if (!card) return null;
  const houseTag = card.houseId ? `${HOUSES[card.houseId]?.shortName || card.houseId} House Tactics Card` : 'Underdog Tactics Card';
  return {
    kind: houseTag,
    title: card.name,
    subtitle: `Single-use · 0 AP (${card.targetMode})`,
    summary: card.summary,
  };
}

export function getFaithActReminder(id: FaithActId | string): RuleReminderContent | null {
  const act = CAWDOR_FAITH_ACTS[id as FaithActId];
  if (!act) return null;
  return {
    kind: 'Cawdor Act of Faith',
    title: act.name,
    subtitle: `Costs ${act.faithCost} Faith Dice · 0 AP`,
    summary: act.summary,
  };
}

export function getHangerOnReminder(id: HangerOnId | string): RuleReminderContent | null {
  const item = HANGERS_ON_CATALOG[id as HangerOnId];
  if (!item) return null;
  return {
    kind: item.kind,
    title: item.name,
    subtitle: `${item.cost} Cr`,
    summary: item.summary,
  };
}

export function getLegendaryNameReminder(id: LegendaryNameId | string): RuleReminderContent | null {
  const item = LEGENDARY_NAMES[id as LegendaryNameId];
  if (!item) return null;
  return {
    kind: 'Orlock Legendary Name',
    title: item.name,
    subtitle: `${item.cost} Cr`,
    summary: `Perk: ${item.perk}`,
    subItems: [{ title: 'Quirk', detail: item.quirk }],
  };
}

export function getSquatAncestryReminder(id: SquatAncestryId | string): RuleReminderContent | null {
  const item = SQUAT_ANCESTRIES[id as SquatAncestryId];
  if (!item) return null;
  return {
    kind: 'Ironhead Squat Ancestry',
    title: item.name,
    summary: item.summary,
  };
}

export function getChemReminder(id: string): RuleReminderContent | null {
  const item = ESCHER_CHEMS.find((c) => c.id === id);
  if (!item) return null;
  return {
    kind: 'Escher Chem-Alchemy',
    title: item.name,
    subtitle: `${item.cost} Cr · Single-battle dose`,
    summary: item.effect,
  };
}

export function getHouseRuleReminder(houseId: HouseId): RuleReminderContent | null {
  const house = HOUSES[houseId];
  const active = HOUSE_ACTIVE_RULES[houseId];
  if (!house || !active) return null;
  return {
    kind: 'Faction House Rule',
    title: `${house.shortName} — ${active.name}`,
    subtitle: house.epithet,
    summary: active.battleEffect,
    subItems: [
      {
        title: `Campaign / Trait: ${house.houseRuleName}`,
        detail: house.houseRuleDesc,
      },
    ],
  };
}

const STATUS_REMINDERS: Record<string, RuleReminderContent> = {
  pinned: {
    kind: 'Fighter Status',
    title: 'Pinned',
    summary:
      'Lying face down. Spend one action to Stand Up before doing anything else, except Crawl half their Movement or use Blind Fire (both actions, -2 to hit). A Pinned fighter does not hit back in close combat.',
  },
  seriously_injured: {
    kind: 'Fighter Status',
    title: 'Seriously Injured',
    summary:
      'Down and badly hurt. They can only Crawl half their Movement. At the end of the round they roll an Injury die: 1–2 they recover with a Flesh Wound, 3–5 they stay down and take a Flesh Wound, 6 Out of Action. A friend in contact can Assist to add a die. An enemy in contact can finish them with a Coup de Grâce.',
  },
  blaze: {
    kind: 'Status Condition',
    title: 'On Fire (Blaze)',
    summary:
      'When a burning fighter activates, they roll a D6 and need 6+ to put the fire out (+1 for each friend in contact, +4 if they use both actions to drop and roll). On a failure they take a Strength 3, AP -1 hit, run 2D6" in a random direction and their activation ends.',
  },
  concussed: {
    kind: 'Status Condition',
    title: 'Concussed',
    summary:
      'Initiative is 2 worse until the end of the round.',
  },
  broken: {
    kind: 'Morale Condition',
    title: 'Broken',
    summary:
      'Lost their nerve after seeing a friend go down. They can only run for cover, and hit back in close combat at -2. At the end of the round a Cool test lets them Rally.',
  },
  overwatch: {
    kind: 'Tactical Stance',
    title: 'Overwatch',
    summary:
      'This fighter is waiting for a target. While they are still Ready, they shoot the first enemy they see start an action. If that Pins or injures the enemy, the action is lost. Shooting uses up this fighter’s activation.',
  },
  aimed: {
    kind: 'Tactical Bonus',
    title: 'Aimed',
    summary:
      '+1 to hit with the next shot this activation. Van Saar and Ballistics Expert get more.',
  },
  stimmed: {
    kind: 'Chem Buff',
    title: 'Stimmed',
    summary:
      'Boosted by stimms until the end of the round: more Movement and Strength, and the fighter cannot be Pinned.',
  },
  psychic_shroud: {
    kind: 'Wyrd Buff',
    title: 'Psychic Shroud',
    summary: 'Veiled in warp shadow: enemies suffer -2 to Hit this fighter until the next round.',
  },
  disarmed: {
    kind: 'Combat Condition',
    title: 'Disarmed',
    summary: 'Weapon knocked clear in close combat — restricted to unarmed Strength attacks for the rest of the round.',
  },
  out_of_ammo: {
    kind: 'Weapon Condition',
    title: 'Out of Ammo',
    summary:
      'Spend one action to Reload with an Ammo check. Plentiful weapons reload without a roll. Scarce weapons, grenades and weapons jammed by Rapid Fire stay empty for the battle.',
  },
  loot: {
    kind: 'Mission Objective',
    title: 'Carrying Loot Casket',
    summary: 'Hauling a mission Loot Casket. Extract or survive with it for bonus Credits and Victory Points.',
  },
  pitch_black: {
    kind: 'Battlefield Condition',
    title: 'Pitch Black',
    summary:
      'Darkness limits Line of Sight to 3 tiles (6") unless the target fired/is burning, or the shooter has Photo-Goggles / Infra-Sight.',
  },
  ash_storm: {
    kind: 'Battlefield Condition',
    title: 'Ash Storm',
    summary:
      'Blinding ash gale caps Line of Sight to 6 tiles (12") and inflicts -1 to Hit on non-Nomad shooters without Photo-Goggles or Infra-Sight.',
  },
  third_arm: {
    kind: 'Genestealer Mutation',
    title: 'Extra Third Arm',
    summary:
      'Adds +1 Melee Attack and lets the fighter wield Unwieldy two-handed weapons more effectively.',
  },
  gene_natborn: {
    kind: 'Goliath Gene-Smithing',
    title: 'Natborn',
    summary: 'Natural-born pure-strain Goliath: +1 Cool & +1 Initiative baseline, unlocking elite command and combat upgrades.',
  },
  gene_vatborn: {
    kind: 'Goliath Gene-Smithing',
    title: 'Vatborn',
    summary: 'Vat-grown Goliath strain: baseline profile with access to cost-reducing flaws and heavy vat-muscle bulk.',
  },
  gene_unborn: {
    kind: 'Goliath Gene-Smithing',
    title: 'Unborn',
    summary: 'Outsider grafted into House Goliath: +1 Move & +1 Willpower baseline, unlocking Guild Savant and sump-runner traits.',
  },
  acid_rain: {
    kind: 'Badzone Hazard',
    title: 'Acid Rain',
    summary: 'Corrosive dome runoff pours across the sector — fighters outside Full Cover suffer -1 Armor Save against ranged attacks.',
  },
  dark_shield: {
    kind: 'Telekinesis / Warp Ward',
    title: 'Force Dome / Dark Shield',
    summary:
      '+1 to the saves of this fighter and every friend within 3".',
  },
  iron_arm: {
    kind: 'Biomancy Wyrd Buff',
    title: 'Iron Arm',
    summary: 'Biomantic hardening grants +2 Strength and +1 Toughness until the end of the round.',
  },
  quickening: {
    kind: 'Biomancy Wyrd Buff',
    title: 'Quickening',
    summary:
      '+3" Movement and +1 to Weapon Skill, Ballistic Skill and Initiative.',
  },
  arachnosis: {
    kind: 'Biomancy Wyrd Buff',
    title: 'Arachnosis',
    summary: 'Scales vertical elevation freely without ladders and adds Toxin to melee strikes until next round.',
  },
  hammerhand: {
    kind: 'Biomancy Wyrd Buff',
    title: 'Hammerhand',
    summary: 'Psychic impact grants +2 Strength and Knockback on all melee hits until next round.',
  },
  fire_shield: {
    kind: 'Pyromancy Wyrd Buff',
    title: 'Wall of Flame / Fire Shield',
    summary: '+1 Armor Save, -1 incoming ranged Hit, and melee attackers catch On Fire on a 4+.',
  },
  levitation: {
    kind: 'Telekinesis Wyrd Buff',
    title: 'Levitation',
    summary:
      '+3" Movement, moves over terrain and up or down any level, and cannot fall.',
  },
  overcharge: {
    kind: 'Technomancy Wyrd Buff',
    title: 'Overcharge',
    summary: 'Supercharged weaponry gains +1 Strength and -1 AP on all attacks until next round.',
  },
  scrambler: {
    kind: 'Technomancy Wyrd Buff',
    title: 'Scrambler Field',
    summary: 'Static interference imposes -1 to Hit on incoming ranged fire until next round.',
  },
  telemetry: {
    kind: 'Technomancy Wyrd Buff',
    title: 'Telemetry Link',
    summary: 'Neural targeting grants +2 to Hit and ignores Cover and Pitch Black until next round.',
  },
  unbreakable_mirror: {
    kind: 'Psychoterica Wyrd Buff',
    title: 'Unbreakable Mirror',
    summary: 'Negates the first incoming hit completely and grants +2 Armor Save until next round.',
  },
  warp_strength: {
    kind: 'Chaos Cult Wyrd Buff',
    title: 'Warp Strength',
    summary: 'Dark surge grants +2 Strength, +1 Melee Attack, and Pinning immunity until next round.',
  },
  time_warp: {
    kind: 'Chronomancy Wyrd Buff',
    title: 'Time Warp',
    summary: 'Accelerated local time grants +2 Move tiles, +1 Melee Attack, and Pinning immunity until next round.',
  },
  chrono_slowed: {
    kind: 'Chronomancy Debuff',
    title: 'Chrono-Slowed',
    summary: 'Locked in sluggish time: -1 Move and -2 to Hit on ranged attacks until next round.',
  },
  booby_trap: {
    kind: 'Zone Mortalis Hazard',
    title: 'Booby Trap (Frag / Gas / Melta)',
    summary:
      'Hidden corridor mine planted during Deployment. Enemy fighters within 2 tiles spot it and can Disarm adjacent traps (Intelligence check); moving within 1 tile triggers immediate detonation.',
  },
  door_breach: {
    kind: 'Zone Mortalis Bulkhead',
    title: 'Mag-Locked / Breachable Blast Door',
    summary:
      'Sealed Zone Mortalis doors have T5, 4 Wounds, and a 4+ Save. Adjacent fighters can Mag-Lock or Hack terminals (Intelligence check), or shoot/force-breach the door permanently open.',
  },
  wall_slam: {
    kind: 'Knockback Impact',
    title: 'Wall-Slam (+1 Damage)',
    summary:
      'When Knockback drives a fighter into a solid wall, pillar, or sealed bulkhead door that blocks movement, they suffer +1 bonus Damage and are automatically Pinned.',
  },
  webbed: {
    kind: 'Status Condition',
    title: 'Webbed',
    summary:
      'Trapped, and cannot act. At the end of each round they roll an Injury die: 1–2 frees them, 3–5 they stay stuck, 6 takes them Out of Action. A friend who Assists, or Web Solvent, adds a die.',
  },
  blind: {
    kind: 'Status Condition',
    title: 'Blind (Photon Flash)',
    summary:
      'Dazzled by a Flash detonation: loses Ready marker and cannot act until vision clears in the End Phase. Photo-Goggles grant immunity.',
  },
  insane: {
    kind: 'Status Condition',
    title: 'Insane',
    summary:
      'Overwhelmed by terror or scare gas: must roll D6 on activation (1–2 flee, 3–4 attack nearest fighter, 5–6 act normally). Tests Cool in the End Phase to recover.',
  },
  sentry: {
    kind: 'Stealth Patrol',
    title: 'Unaware Sentry',
    summary:
      'Patrolling defender watching a 100° amber vision cone. Entering their cone, firing loud weapons (without Gunshroud), Blast ordnance, or failing to kill them in melee raises the Sector Alarm.',
  },
  stealth_alarm: {
    kind: 'Mission State',
    title: 'Stealth & Sector Alarm',
    summary:
      'Defenders patrol as Sentries until alerted. Use Silent/Gunshroud shots, Web, or clean melee takedowns to stay undetected before the Alarm wakes the whole gang.',
  },
  graviton_well: {
    kind: 'Battlefield Hazard',
    title: 'Graviton Well (Difficult Terrain)',
    summary:
      'Residual gravity distortion created by a Graviton Pulse blast. Costs 2× movement points to step into or through until dispersing in the End Phase.',
  },
  perils: {
    kind: 'Psychic Backlash',
    title: 'Perils of the Warp',
    summary:
      'A double 1 or double 6 when using a Wyrd Power causes Perils of the Warp. Double 1 always fails and double 6 always works. Either way roll a D6: 1 hits everyone within 3" at Strength 3, 2–3 hits the psyker at Strength 4, 4 drives them Insane, 5 Pins them, 6 does nothing.',
  },
  psychic_deny: {
    kind: 'Psychic Counter',
    title: 'Psychic Deny',
    summary:
      'A standing enemy psyker within 18" rolls 2D6 against the caster’s 2D6. If they roll higher, the power is blocked. A double 6 cannot be blocked.',
  },
  stray_shot: {
    kind: 'Line-of-Fire Hazard',
    title: 'Stray Shot Risk',
    summary:
      'Someone is in the line of fire, or fighting the target. If the shot misses, a D6 roll of 1–3 hits them instead, friend or foe.',
  },
};

export function getStatusReminder(statusKey: string): RuleReminderContent | null {
  return STATUS_REMINDERS[statusKey] || null;
}

export function getGeneSmithOriginReminder(originId: GeneSmithOriginId): RuleReminderContent {
  const origin = GENE_SMITH_ORIGINS[originId];
  return {
    kind: 'Goliath Gene-Smithing · Origin',
    title: origin.name,
    subtitle: `${origin.baseCost > 0 ? `+${origin.baseCost} Cr` : '0 Cr base'} · ${origin.tagline}`,
    summary: origin.summary,
    footerNote: 'Goliath fighters may take up to 2 Gene-Smithing upgrades from their chosen origin (max 1 Vatborn cost-reducing flaw).',
  };
}

export function getGeneSmithUpgradeReminder(upgradeId: GeneSmithUpgradeId): RuleReminderContent {
  const upg = GENE_SMITH_UPGRADES[upgradeId];
  const origin = GENE_SMITH_ORIGINS[upg.origin];
  const costStr = upg.costDelta > 0 ? `+${upg.costDelta} Cr` : `${upg.costDelta} Cr discount`;
  return {
    kind: `Gene-Smithing · ${origin.name}`,
    title: upg.name,
    subtitle: `${costStr} · ${upg.statTag}`,
    summary: `${upg.summary} ${upg.battleEffect}`.trim(),
    footerNote: upg.isFlaw
      ? 'Vatborn genetic flaw — lowers fighter hire/founding cost (at most 1 flaw per fighter).'
      : 'Applied permanently to this Goliath fighter.',
  };
}

export function getGeneSmithSummaryReminder(
  originId: GeneSmithOriginId,
  upgrades?: GeneSmithUpgradeId[]
): RuleReminderContent {
  const origin = GENE_SMITH_ORIGINS[originId];
  const delta = getGeneSmithCostDelta(originId, upgrades);
  const subItems: RuleReminderSubItem[] = (upgrades || []).map((uid) => {
    const u = GENE_SMITH_UPGRADES[uid];
    return {
      title: `${u.name} (${u.costDelta > 0 ? `+${u.costDelta}` : u.costDelta} Cr)`,
      detail: `${u.statTag} — ${u.battleEffect}`,
    };
  });
  return {
    kind: 'Goliath Gene-Smithing',
    title: formatGeneSmithLabel(originId, upgrades),
    subtitle: `${delta >= 0 ? `+${delta}` : delta} Cr net · ${origin.tagline}`,
    summary: origin.summary,
    subItems,
  };
}

export function getFighterInspectionReminder(
  fighter: SkirmishFighter,
  tile?: ArenaTile | null
): RuleReminderContent {
  const house = HOUSES[fighter.houseId];
  const activeRule = HOUSE_ACTIVE_RULES[fighter.houseId];
  const armor = fighter.armorId ? ARMOR_CATALOG[fighter.armorId] : null;
  const variantDef = fighter.fighterVariantId ? FIGHTER_VARIANTS[fighter.fighterVariantId] : null;
  const roleTitle = variantDef ? variantDef.name : house?.roleTitles?.[fighter.role] || fighter.role;
  const lineageDef =
    fighter.abhumanLineage && fighter.abhumanLineage !== 'human'
      ? ABHUMAN_LINEAGES[fighter.abhumanLineage]
      : null;
  const teamLabel = fighter.team === 'player' ? 'Your Gang' : 'Rival Gang';

  const statusTags: string[] = [];
  if (lineageDef) statusTags.push(lineageDef.shortLabel);
  if (fighter.condition === 'standing') statusTags.push('Standing');
  else if (fighter.condition === 'pinned') statusTags.push('Pinned');
  else if (fighter.condition === 'seriously_injured') statusTags.push('Seriously Injured');
  else statusTags.push('Out of Action');

  if (fighter.activated) statusTags.push('Activated');
  else statusTags.push(`${fighter.actionsRemaining} AP Ready`);

  if (fighter.onFire) statusTags.push('On Fire');
  if (fighter.webbed) statusTags.push('Webbed');
  if (fighter.blind) statusTags.push('Blind');
  if (fighter.insane) statusTags.push('Insane');
  if (fighter.isSentry) statusTags.push('Sentry');
  if (fighter.concussed) statusTags.push('Concussed');
  if (fighter.broken) statusTags.push('Broken');
  if (fighter.onOverwatch) statusTags.push('Overwatch');
  if (fighter.aimed) statusTags.push('Aimed');
  if (fighter.stimmed) statusTags.push('Stimmed');
  if (fighter.psychicShroud) statusTags.push('Psychic Shroud');
  if (fighter.darkShieldActive) statusTags.push('Force Dome');
  if (fighter.ironArmActive) statusTags.push('Iron Arm');
  if (fighter.quickenedActive) statusTags.push('Quickened');
  if (fighter.fireShieldActive) statusTags.push('Fire Shield');
  if (fighter.levitatingActive) statusTags.push('Levitating');
  if (fighter.overchargeActive) statusTags.push('Overcharged');
  if (fighter.telemetryActive) statusTags.push('Telemetry');
  if (fighter.unbreakableMirrorActive) statusTags.push('Mirror');
  if (fighter.warpStrengthActive) statusTags.push('Warp Str');
  if (fighter.timeWarpActive) statusTags.push('Time Warp');
  if (fighter.chronoSlowed) statusTags.push('Chrono-Slow');
  if (fighter.disarmed) statusTags.push('Disarmed');
  if (fighter.carryingLoot) statusTags.push('Carrying Loot');

  const coverNote = tile
    ? tile.elevation > 0
      ? `Elevated on Level ${tile.elevation} gantry (${tile.cover === 'full' ? 'Full Cover' : tile.cover === 'half' ? 'Half Cover' : 'High Ground'}).`
      : tile.cover === 'full'
      ? 'Positioned in Full Cover (-2 to incoming ranged hits).'
      : tile.cover === 'half'
      ? 'Positioned in Half Cover (-1 to incoming ranged hits).'
      : 'Standing on open underhive deck.'
    : '';

  const stats: RuleReminderStat[] = [
    { label: 'Wounds', value: `${fighter.currentWounds}/${fighter.stats.w}` },
    { label: 'Move', value: `${fighter.stats.m * 2}"` },
    { label: 'WS / BS', value: `${fighter.stats.ws}+ / ${fighter.stats.bs}+` },
    { label: 'S / T', value: `${fighter.stats.s} / ${fighter.stats.t}` },
    { label: 'Save', value: fighter.stats.sv <= 6 ? `${fighter.stats.sv}+` : 'None' },
    { label: 'I / A', value: `${fighter.stats.i}+ / ${fighter.stats.a}` },
    { label: 'Ld / Cl', value: `${fighter.stats.ld}+ / ${fighter.stats.cl}+` },
    { label: 'Wil / Int', value: `${getWillpower(fighter)}+ / ${getIntelligence(fighter)}+` },
    { label: 'Elevation', value: `Lv ${fighter.elevation}` },
  ];

  const subItems: RuleReminderSubItem[] = [];

  for (const w of fighter.weapons) {
    const isMelee = w.category === 'Melee';
    const rangeStr = isMelee
      ? w.traits.includes('Versatile')
        ? 'Eng/2"'
        : 'Melee'
      : `${w.shortRange * 2}"/${w.longRange * 2}"`;
    const ooaFlag = fighter.outOfAmmoIds?.includes(w.id) ? ' [OUT OF AMMO]' : '';
    const traitStr = w.traits.length > 0 ? ` · ${w.traits.join(', ')}` : '';
    subItems.push({
      title: `${w.name}${w.id === fighter.selectedWeaponId ? ' (Active)' : ''}${ooaFlag}`,
      detail: `${rangeStr} · ${isMelee ? `Str ${formatWeaponStrength(w)}` : `S${w.strength}`} · AP${w.ap === 0 ? '—' : w.ap} · D${w.damage}${isMelee ? '' : ` · Am ${w.ammo}+`}${traitStr}`,
    });
  }

  const bruteDef = fighter.bruteVariantId ? BRUTE_VARIANTS[fighter.bruteVariantId] : null;
  const archetypeDef =
    fighter.houseId === 'outcasts' && fighter.role === 'Leader' && fighter.outcastArchetype
      ? OUTCAST_ARCHETYPES[fighter.outcastArchetype]
      : null;

  if (lineageDef) {
    subItems.push({
      title: `Abhuman Lineage: ${lineageDef.name} — ${lineageDef.traitName}`,
      detail: `${lineageDef.traitSummary} (${lineageDef.statSummary})`,
    });
  }

  if (variantDef) {
    subItems.push({
      title: `House Specialist Variant: ${variantDef.name}`,
      detail: variantDef.summary,
    });
  }

  if (bruteDef) {
    subItems.push({
      title: `Iconic Brute: ${bruteDef.name} — ${bruteDef.passiveName}`,
      detail: bruteDef.passiveDesc,
    });
  }

  if (archetypeDef) {
    subItems.push({
      title: `Elevated Archetype: ${archetypeDef.name} — ${archetypeDef.traitName}`,
      detail: archetypeDef.battleEffect,
    });
  }

  if (armor) {
    subItems.push({
      title: `Armor: ${armor.name}`,
      detail: armor.description,
    });
  }

  if (fighter.wargear && fighter.wargear.length > 0) {
    subItems.push({
      title: 'Wargear',
      detail: fighter.wargear
        .map((id) => {
          const wg = WARGEAR_CATALOG[id];
          return wg ? `${wg.name} (${wg.shortTag})` : id;
        })
        .join(' · '),
    });
  }

  if (fighter.attachments && fighter.attachments.length > 0) {
    subItems.push({
      title: 'Weapon Attachments & Ammo',
      detail: fighter.attachments
        .map((id) => WEAPON_ATTACHMENTS[id]?.name || id)
        .join(' · '),
    });
  }

  if (fighter.bionics && fighter.bionics.length > 0) {
    subItems.push({
      title: 'Bionics & Cyberteknika',
      detail: fighter.bionics
        .map((id) => BIONICS_CATALOG[id]?.name || id)
        .join(' · '),
    });
  }

  if (fighter.skills.length > 0) {
    subItems.push({
      title: 'Skills',
      detail: fighter.skills
        .map((id) => {
          const sk = SKILL_CATALOG[id];
          return sk ? `${sk.name}: ${sk.summary}` : id;
        })
        .join(' | '),
    });
  }

  if (fighter.exoticBeast && EXOTIC_BEASTS[fighter.exoticBeast]) {
    const beast = EXOTIC_BEASTS[fighter.exoticBeast];
    subItems.push({
      title: `Exotic Beast: ${beast.name}`,
      detail: beast.summary,
    });
  }

  if (fighter.legendaryName && LEGENDARY_NAMES[fighter.legendaryName]) {
    const ln = LEGENDARY_NAMES[fighter.legendaryName];
    subItems.push({
      title: `Legendary Name: "${ln.name}"`,
      detail: `${ln.perk} (${ln.quirk})`,
    });
  }

  if (fighter.geneSmith) {
    const origin = GENE_SMITH_ORIGINS[fighter.geneSmith];
    const upgNames = (fighter.geneSmithUpgrades || [])
      .map((uid) => {
        const u = GENE_SMITH_UPGRADES[uid];
        return u ? `${u.name} (${u.statTag})` : uid;
      })
      .join(' · ');
    subItems.push({
      title: `Gene-Smithing: ${origin.name}`,
      detail: upgNames ? `${origin.tagline} · ${upgNames}` : `${origin.tagline} — ${origin.summary}`,
    });
  }

  if (activeRule) {
    subItems.push({
      title: `House Rule: ${activeRule.name}`,
      detail: activeRule.battleEffect,
    });
  }

  return {
    kind: `${teamLabel} · ${house?.shortName || fighter.houseId}`,
    title: fighter.name,
    subtitle: `${roleTitle} · ${statusTags.join(' · ')}`,
    summary: `${coverNote} ${fighter.team === 'player' ? 'Long-press weapons or badges in the dock for trait specifics.' : 'Tap this rival during your turn to preview their movement and weapon threat range.'}`.trim(),
    stats,
    subItems,
    footerNote: `Grid (${fighter.x}, ${fighter.z}) · ${fighter.xp} XP · ${fighter.killsThisBattle} kills this battle${fighter.fleshWounds > 0 ? ` · ${fighter.fleshWounds} Flesh Wound${fighter.fleshWounds > 1 ? 's' : ''}` : ''}.`,
  };
}

export function getBattlefieldTileReminder(
  tile: ArenaTile,
  state: SkirmishState
): RuleReminderContent {
  const key = `${tile.x},${tile.z}`;
  const occupant = state.fighters.find(
    (f) => f.condition !== 'out_of_action' && f.x === tile.x && f.z === tile.z
  );
  const activeSmoke = state.smokeClouds.find(
    (c) => Math.hypot(c.x - tile.x, c.z - tile.z) <= 1.5
  );
  const isGenerator =
    Boolean(state.generatorTarget) &&
    state.generatorTarget!.x === tile.x &&
    state.generatorTarget!.z === tile.z &&
    state.generatorTarget!.wounds > 0;
  const isLootActive =
    Boolean(tile.objective) &&
    !isGenerator &&
    !state.lootedTiles.includes(key);
  const isBarrelIntact =
    tile.propType === 'fuel_barrel' &&
    !(state.detonatedBarrels || []).includes(key);
  const isFragileCollapsed =
    Boolean(tile.fragile) &&
    (state.collapsedTiles || []).includes(key);
  const isDoorClosed =
    tile.propType === 'doorway' && Boolean(state.doorStates[key]);

  let kind = 'Battlefield Terrain';
  let title = 'Underhive Deck Tile';
  let summary =
    'Standard industrial plating. Walkable open ground with no cover bonus against incoming ranged fire.';
  const stats: RuleReminderStat[] = [
    { label: 'Elevation', value: `Level ${tile.elevation}` },
    { label: 'Coords', value: `(${tile.x}, ${tile.z})` },
  ];
  const subItems: RuleReminderSubItem[] = [];

  if (isGenerator && state.generatorTarget) {
    kind = 'Mission Objective';
    title = 'Promethium Generator Core';
    summary =
      'Primary Sabotage target. Fighters with Line of Sight or in melee reach can attack the core to destroy it and win the mission.';
    stats.push(
      {
        label: 'Integrity',
        value: `${state.generatorTarget.wounds}/${state.generatorTarget.maxWounds} W`,
      },
      { label: 'Toughness', value: `T${state.generatorTarget.toughness}` }
    );
    subItems.push({
      title: 'Destroying the Core',
      detail: 'Shoot or strike the core when in range. Reducing it to 0 Wounds triggers immediate Sabotage victory.',
    });
  } else if (isLootActive) {
    kind = 'Mission Objective';
    title = 'Archeotech Loot Casket';
    summary =
      'Valuable underhive cache. Move onto or adjacent to this tile and use Interact (1 AP) to claim or haul the Loot Casket.';
    stats.push(
      { label: 'Cover', value: tile.cover === 'full' ? 'Full (-2)' : tile.cover === 'half' ? 'Half (-1)' : 'Open' },
      { label: 'Status', value: 'Unclaimed' }
    );
  } else if (isBarrelIntact) {
    kind = 'Interactive Hazard';
    title = 'Explosive Promethium Barrels';
    summary =
      'Volatile fuel drums providing Half Cover (-1 to Hit), but any fighter with LOS can Shoot Barrel (1 AP) to detonate a 3" blast!';
    stats.push(
      { label: 'Cover', value: 'Half (-1 Hit)' },
      { label: 'Blast', value: 'S5 AP-1 + Blaze' }
    );
    subItems.push({
      title: 'Chain Detonation Hazard',
      detail: 'Deals S5 AP-1 hits and sets nearby fighters On Fire (Blaze) within 1.5 tiles (3"). Destroyed once detonated.',
    });
  } else if (tile.propType === 'doorway') {
    kind = 'Interactive Structure';
    title = isDoorClosed ? 'Sealed Armored Blast Door' : 'Open Armored Blast Door';
    summary = isDoorClosed
      ? 'Currently SEALED: blocks both movement and Line of Sight completely. Adjacent standing fighters can spend 1 AP to Open it.'
      : 'Currently OPEN: allows movement and Line of Sight through the bulkhead frame. Adjacent fighters can spend 1 AP to Seal it shut.';
    stats.push(
      { label: 'State', value: isDoorClosed ? 'Sealed' : 'Open' },
      { label: 'LOS / Move', value: isDoorClosed ? 'Blocked' : 'Passable' }
    );
  } else if (tile.type === 'sump') {
    kind = 'Deadly Environmental Hazard';
    title = 'Toxic Sump Pit';
    summary =
      'Recessed chemical sludge basin. Impassable on foot — fighters Knocked Back or Falling into a sump pit suffer catastrophic toxic damage or immediate Out of Action.';
    stats.push(
      { label: 'Movement', value: 'Impassable' },
      { label: 'LOS', value: 'Clear Over' }
    );
  } else if (tile.propType === 'high_wall') {
    kind = 'Impassable Bastion';
    title = 'High Sector Bulkhead Wall';
    summary =
      'Multi-story reinforced bastion (3.3u tall). Blocks movement and breaks Line of Sight even from Level 1 elevated gantries.';
    stats.push(
      { label: 'Movement', value: 'Impassable' },
      { label: 'LOS', value: 'Full Block' }
    );
  } else if (tile.propType === 'bulkhead') {
    kind = 'Impassable Wall';
    title = 'Zone Mortalis Bulkhead';
    summary =
      'Solid armored steel wall. Completely blocks movement and ground-level Line of Sight. Fighters on high gantries may see over it.';
    stats.push(
      { label: 'Movement', value: 'Impassable' },
      { label: 'LOS', value: 'Blocks Ground' }
    );
  } else if (tile.propType === 'container') {
    kind = 'Impassable Obstacle';
    title = 'Munitorum Shipping Container';
    summary =
      'Heavy corrugated cargo hull. Blocks movement and ground-level Line of Sight, creating flanking corridors and ambush angles.';
    stats.push(
      { label: 'Movement', value: 'Impassable' },
      { label: 'LOS', value: 'Blocks Ground' }
    );
  } else if (tile.propType === 'pillar') {
    kind = 'Impassable Structure';
    title = 'Hive Support Pillar';
    summary =
      'Massive conduit-wrapped structural column. Completely blocks movement and cuts firing lanes across the sector.';
    stats.push(
      { label: 'Movement', value: 'Impassable' },
      { label: 'LOS', value: 'Full Block' }
    );
  } else if (tile.propType === 'rubble') {
    kind = 'Tactical Cover';
    title = 'Collapsed Wall Rubble';
    summary =
      'A wall that has given way, leaving a gap you can walk through at normal speed. Fighters in the rubble gain Half Cover (-1 to Hit against incoming ranged attacks; Full Cover -2 if Pinned).';
    stats.push(
      { label: 'Cover', value: 'Half (-1 Hit)' },
      { label: 'Movement', value: 'Walkable' }
    );
  } else if (tile.propType === 'crate' || tile.propType === 'barricade' || tile.propType === 'pipe') {
    kind = 'Tactical Cover';
    title =
      tile.propType === 'crate'
        ? 'Supply Crates & Chem Drum'
        : tile.propType === 'barricade'
        ? 'Welded Scrap Barricade'
        : 'Pressurized Pipe Manifold';
    summary =
      'Walkable defensive cover. Fighters positioned on or behind this cover gain Half Cover (-1 to Hit against incoming ranged attacks; Full Cover -2 if Pinned).';
    stats.push(
      { label: 'Cover', value: 'Half (-1 Hit)' },
      { label: 'Movement', value: 'Walkable' }
    );
  } else if (tile.fragile) {
    kind = 'Hazardous Elevation';
    title = isFragileCollapsed ? 'Collapsed Catwalk Section' : 'Fragile Rusted Catwalk';
    summary = isFragileCollapsed
      ? 'This rusted catwalk has already given way! Only ground deck remains below.'
      : 'Structurally compromised elevated grating marked with hazard stripes. Blast hits or heavy impacts can collapse it, sending fighters plummeting below!';
    stats.push(
      { label: 'Integrity', value: isFragileCollapsed ? 'Collapsed' : 'Fragile' },
      { label: 'Fall Risk', value: 'High' }
    );
  } else if (tile.hasLadder) {
    kind = 'Vertical Access';
    title = 'Industrial Access Ladder';
    summary =
      'Connects ground and elevated gantry levels. Fighters climb freely using normal Move points without risking a dangerous leap.';
    stats.push(
      { label: 'Movement', value: 'Climb Access' },
      { label: 'Cover', value: tile.cover === 'full' ? 'Full (-2)' : tile.cover === 'half' ? 'Half (-1)' : 'Open' }
    );
  } else if (tile.hasStairs) {
    kind = 'Vertical Access';
    title = 'Steel Industrial Staircase';
    summary =
      'Walkable ramp connecting adjacent elevation levels. Allows rapid charges and smooth multi-level repositioning.';
    stats.push(
      { label: 'Movement', value: 'Walkable Ramp' },
      { label: 'Direction', value: (tile.stairDir || 'up').toUpperCase() }
    );
  } else if (tile.elevation >= 2) {
    kind = 'High Vantage Point';
    title = 'Level 2 Watchtower Deck';
    summary =
      'Commanding elevated vantage platform. Sees over low walls and cover; beware of Knockback or Pinning near ledges (failed Initiative causes a high-damage fall!).';
    stats.push(
      { label: 'Height', value: 'Level 2 (High)' },
      { label: 'Falling', value: 'Init Check on Edge' }
    );
  } else if (tile.elevation === 1) {
    kind = 'Elevated Walkway';
    title = 'Level 1 Sector Gantry';
    summary =
      'Elevated steel catwalk offering improved sightlines over crates and ground barricades. Watch edges against Knockback and Pinned falls.';
    stats.push(
      { label: 'Height', value: 'Level 1' },
      { label: 'Falling', value: 'Init Check on Edge' }
    );
  } else {
    stats.push(
      { label: 'Cover', value: 'Open' },
      { label: 'Movement', value: 'Walkable' }
    );
  }

  if (tile.elevation > 0 && !tile.fragile && tile.type !== 'sump' && tile.type !== 'blocked') {
    subItems.push({
      title: 'High Ground & Falling Rules',
      detail:
        'Height gives no bonus to hit by itself. Fighters Pinned or Knocked Back at a ledge must pass an Initiative check or fall to the deck below, taking impact damage based on height.',
    });
  }

  if (activeSmoke) {
    subItems.push({
      title: `Active Smoke Cloud (${activeSmoke.roundsLeft} rd left)`,
      detail:
        'Dense 3" smoke screen completely blocks Line of Sight through this tile (unless shooting with Photo-Goggles or Infra-Sight).',
    });
  }

  if (state.pitchBlack) {
    subItems.push({
      title: 'Pitch Black Active',
      detail:
        'Line of Sight is limited to 6" (3 tiles) unless the target is revealed or the shooter has Photo-Goggles / Infra-Sight.',
    });
  }

  if ((state.ashStormRounds || 0) > 0) {
    subItems.push({
      title: `Ash Storm (${state.ashStormRounds} rd left)`,
      detail: 'Caps Line of Sight to 12" (6 tiles) and imposes -1 to Hit for non-Nomads without optics.',
    });
  }

  const activeGravWell = (state.gravitonZones || []).find(
    (g) => Math.hypot(g.x - tile.x, g.z - tile.z) <= 1.25 && Math.abs(g.elevation - tile.elevation) <= 1
  );
  if (activeGravWell) {
    subItems.push({
      title: `Active Graviton Well (${activeGravWell.roundsLeft} rd left)`,
      detail: 'Crushing gravity distortion — Difficult Terrain costing 2× Movement to cross.',
    });
  }

  const tileKey = `${tile.x},${tile.z}`;
  if (tile.propType === 'doorway') {
    const breached = Boolean(state.doorBreached?.[tileKey]);
    const locked = Boolean(state.doorLocked?.[tileKey]);
    const hp = state.doorHp?.[tileKey] ?? 4;
    subItems.push({
      title: breached
        ? 'Breached Bulkhead'
        : locked
        ? `Mag-Locked Blast Door (W${hp}/4 · T5 · 4+ Sv)`
        : `Zone Mortalis Blast Door (W${hp}/4 · T5 · 4+ Sv)`,
      detail: breached
        ? 'Blasted permanently open — clear passage and Line of Sight.'
        : locked
        ? 'Secured by mag-locks. Adjacent fighters must Hack (Intelligence check) or Shoot/Force-Breach to pass.'
        : 'Can be Opened, Sealed, Mag-Locked, or Breached by firepower.',
    });
  }

  const visibleTrap = (state.boobyTraps || []).find(
    (t) => !t.triggered && t.x === tile.x && t.z === tile.z && (t.ownerTeam === 'player' || t.revealed)
  );
  if (visibleTrap) {
    subItems.push({
      title: `${visibleTrap.type.toUpperCase()} Booby Trap (${visibleTrap.ownerTeam === 'player' ? 'Friendly' : 'Spotted Enemy'})`,
      detail:
        visibleTrap.type === 'melta'
          ? 'S8 AP-4 D3 Melta mine — triggers when an opposing fighter enters within 1 tile.'
          : visibleTrap.type === 'gas'
          ? 'Toxic Gas trap — deals Gas hit and leaves a lingering sump cloud.'
          : 'Frag mine — S3 Blast + Knockback detonation on proximity.',
    });
  }

  if (occupant) {
    subItems.push({
      title: `Occupied by ${occupant.name}`,
      detail: `${HOUSES[occupant.houseId]?.shortName || occupant.houseId} ${occupant.role} · ${occupant.currentWounds}/${occupant.stats.w} Wounds · ${occupant.condition.replace('_', ' ')}.`,
    });
  }

  return {
    kind,
    title,
    subtitle: `${state.arena.boardStyle === 'zone_mortalis' ? 'Zone Mortalis' : 'Sector Mechanicus'} · Level ${tile.elevation}`,
    summary,
    stats,
    subItems: subItems.length > 0 ? subItems : undefined,
    footerNote: 'Tip: Long-press any 3D fighter or terrain tile, or use Inspect Mode in the top bar.',
  };
}
