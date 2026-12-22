import { Fighter, FighterRole, HouseId, Weapon, WeaponTrait } from '../types/game';
import {
  getItemMarketSource,
  getSpyrerRigForArmor,
  getSpyrerRigForWeapon,
  isOnHouseList,
} from './equipmentLists';
import { HOUSES } from './houses';
import { ARMOR_CATALOG, getWeaponSlots, MAX_WEAPON_SLOTS, WEAPON_CATALOG } from './weapons';
import { BIONICS_CATALOG, EXOTIC_BEASTS, WARGEAR_CATALOG, WEAPON_ATTACHMENTS } from './wargear';

export interface TraitRuleInfo {
  trait: WeaponTrait;
  shortLabel: string;
  description: string;
}

export const WEAPON_TRAIT_RULES: Record<WeaponTrait, TraitRuleInfo> = {
  'Rapid Fire': {
    trait: 'Rapid Fire',
    shortLabel: 'Rapid Fire',
    description: 'Fires a burst: on a hit, the Firepower dice show how many hits you score (1, 2 or 3 each). Rolls the number of dice in brackets, usually one.',
  },
  Toxin: {
    trait: 'Toxin',
    shortLabel: 'Toxin',
    description: 'Roll a D6 equal to or over the target’s Toughness to wound (6 always works). If the save fails, skip Damage and roll an Injury die straight away.',
  },
  Blaze: {
    trait: 'Blaze',
    shortLabel: 'Blaze',
    description: 'On a hit, 4+ ignites the target. When a burning fighter activates they roll to put it out (6+). If they fail, they take a Strength 3, AP -1 hit, run in a random direction and can do nothing else.',
  },
  Knockback: {
    trait: 'Knockback',
    shortLabel: 'Knockback',
    description: 'If the Hit roll equals or beats the target’s Strength, they are pushed 1" away. If something blocks the way, the attack does +1 Damage.',
  },
  Blast: {
    trait: 'Blast',
    shortLabel: 'Blast (3")',
    description: 'Explosive area effect: hits the target and everyone within 1 tile of them, friend or foe. A miss scatters.',
  },
  Template: {
    trait: 'Template',
    shortLabel: 'Template',
    description: 'Flame/Web cone: automatically hits (ignores BS and Cover) and splashes onto adjacent foes.',
  },
  Melee: {
    trait: 'Melee',
    shortLabel: 'Melee',
    description: 'Close-quarters weapon used in a Charge (2 AP) or Fight (1 AP). Its Strength adds to the user’s own, so S+1 on a Strength 4 fighter is 5.',
  },
  Versatile: {
    trait: 'Versatile',
    shortLabel: 'Versatile (2")',
    description: 'Extended melee reach: can Fight targets up to 2 tiles away without provoking a reaction strike.',
  },
  Scarce: {
    trait: 'Scarce',
    shortLabel: 'Scarce',
    description: 'Rare ammunition: if this weapon runs Out of Ammo, it cannot be Reloaded for the rest of the battle.',
  },
  Shock: {
    trait: 'Shock',
    shortLabel: 'Shock',
    description: 'High-voltage discharge: an unmodified Hit roll of 6 automatically wounds the target.',
  },
  Plentiful: {
    trait: 'Plentiful',
    shortLabel: 'Plentiful',
    description: 'Reliable supply: it can run out of ammo like any weapon, but a Reload action always works without a roll.',
  },
  Sever: {
    trait: 'Sever',
    shortLabel: 'Sever',
    description: 'Dismembering blow: +1 to the Injury roll when reducing a target to 0 Wounds, so Out of Action is more likely.',
  },
  Concussion: {
    trait: 'Concussion',
    shortLabel: 'Concussion',
    description: 'Disorienting shockwave: hit targets have their Initiative worsened by 2 until the end of the round.',
  },
  Smoke: {
    trait: 'Smoke',
    shortLabel: 'Smoke',
    description: 'Deploys a 3D Smoke Cloud (1-tile radius) that blocks Line of Sight for 2 rounds (Nomads & Photo-Goggles see through).',
  },
  Parry: {
    trait: 'Parry',
    shortLabel: 'Parry',
    description: 'Defensive bladework: forces an enemy attacker in melee to re-roll 1 successful Hit die.',
  },
  Backstab: {
    trait: 'Backstab',
    shortLabel: 'Backstab',
    description: 'Assassination strike: +1 Strength when attacking a target from outside their 180° front vision arc.',
  },
  Disarm: {
    trait: 'Disarm',
    shortLabel: 'Disarm',
    description: 'An unmodified melee Hit roll of 6 knocks the enemy weapon away (unarmed S only for the rest of the round).',
  },
  Rending: {
    trait: 'Rending',
    shortLabel: 'Rending',
    description: 'Shredding teeth or claws: an unmodified Wound roll of 6 inflicts +1 bonus Damage.',
  },
  Sidearm: {
    trait: 'Sidearm',
    shortLabel: 'Sidearm',
    description: 'Close-quarters pistol usable in Melee and counts toward Dual-Wielding (+1 Attack with 2+ Melee/Sidearm weapons).',
  },
  Unwieldy: {
    trait: 'Unwieldy',
    shortLabel: 'Unwieldy (2 AP)',
    description: 'Massive two-handed weapon that takes both actions to Shoot, unless stabilized with Suspensors. It fills two weapon slots.',
  },
  Unstable: {
    trait: 'Unstable',
    shortLabel: 'Unstable',
    description: 'Volatile power core: if the Firepower die shows the Ammo symbol, also roll a D6. On 1–3 the shooter goes Out of Action.',
  },
  Melta: {
    trait: 'Melta',
    shortLabel: 'Melta',
    description: 'Superheated thermal beam: at Short range, a target reduced to 0 Wounds goes Out of Action with no Injury roll.',
  },
  Gas: {
    trait: 'Gas',
    shortLabel: 'Gas',
    description: 'Roll a D6 equal to or over the target’s Toughness. If it works there is no save: roll an Injury die straight away. Gas does not Pin, and a Respirator gives +2 Toughness against it.',
  },
  Reckless: {
    trait: 'Reckless',
    shortLabel: 'Reckless',
    description: 'Wild scatter fire: picks its target at random from every fighter in sight and in range, including friends.',
  },
  'Rad-Phage': {
    trait: 'Rad-Phage',
    shortLabel: 'Rad-Phage',
    description: 'Radioactive poisoning: on a 4+ after any hit, target suffers an extra Flesh Wound (-1 Toughness).',
  },
  Web: {
    trait: 'Web',
    shortLabel: 'Web',
    description:
      'Roll to wound, with no save. Instead of losing Wounds, the target is Webbed: they count as Seriously Injured, can be finished with a Coup de Grâce, and roll an Injury die at the end of each round. A Flesh Wound result frees them, and Out of Action takes them out.',
  },
  Flash: {
    trait: 'Flash',
    shortLabel: 'Flash',
    description:
      'Blinding detonation: hit targets must pass an Initiative check or become Blind (lose Ready marker / skip activation until End Phase). Photo-Goggles are immune.',
  },
  Insane: {
    trait: 'Insane',
    shortLabel: 'Insane',
    description:
      'Mind-shattering agent: hit targets must pass a Willpower check or become Insane, rolling D6 on their next activation (erratic flee, attack nearest, or act normally) until passing an End-Phase Cool test.',
  },
  Seismic: {
    trait: 'Seismic',
    shortLabel: 'Seismic',
    description:
      'Ground-shattering shockwave: automatically Pins standing targets on a hit, even those who can normally resist. A natural 6 to wound cannot be saved.',
  },
  Drag: {
    trait: 'Drag',
    shortLabel: 'Drag',
    description:
      'Tethered harpoon: after hitting, drags the target 1–2 tiles closer toward the shooter (if Strength >= target Toughness).',
  },
  Pulverise: {
    trait: 'Pulverise',
    shortLabel: 'Pulverise',
    description:
      'Bone-crushing impact: after a Flesh Wound result, roll a D6. If it equals or beats the target’s Toughness, or is a 6, it becomes a Serious Injury instead.',
  },
  Impale: {
    trait: 'Impale',
    shortLabel: 'Impale',
    description:
      'Over-penetrating bolt or beam: on an unsaved wound, pierces straight through the primary target to strike a second fighter standing directly behind along the line of fire.',
  },
  Power: {
    trait: 'Power',
    shortLabel: 'Power',
    description:
      'Disruption field blade: a natural 6 to hit cannot be saved and does +1 Damage. Only another Power weapon can Parry it.',
  },
  Paired: {
    trait: 'Paired',
    shortLabel: 'Paired',
    description:
      'Twin matched weapons: doubles the wielder’s base Attack characteristic when Charging into close combat.',
  },
  Entangle: {
    trait: 'Entangle',
    shortLabel: 'Entangle',
    description:
      'Wrapping chain or whip: hits cannot be Parried, but rolling a natural 1 to Hit tangles the wielder and inflicts a self-hit.',
  },
  'Graviton Pulse': {
    trait: 'Graviton Pulse',
    shortLabel: 'Graviton Pulse',
    description:
      'Crushing gravity beam: wounds against the target’s Strength instead of Toughness (bypassing Armor) and leaves a 1-round Difficult Terrain Gravity Well (2× movement cost).',
  },
  Silent: {
    trait: 'Silent',
    shortLabel: 'Silent',
    description:
      'Whisper-quiet projectile: firing this weapon during Stealth missions never raises the Sector Alarm, even without a Gunshroud.',
  },
  Combi: {
    trait: 'Combi',
    shortLabel: 'Combi',
    description:
      'Dual-barrel weapon with two distinct firing profiles. Toggle barrels inline in the weapon bar before shooting; secondary barrels check Ammo independently.',
  },
  'Single Shot': {
    trait: 'Single Shot',
    shortLabel: 'Single Shot',
    description:
      'One-use charge or underslung barrel: once fired, this profile is permanently expended for the remainder of the skirmish and cannot be reloaded.',
  },
  Scattershot: {
    trait: 'Scattershot',
    shortLabel: 'Scattershot',
    description: 'Spray of pellets: each hit makes D6 Wound rolls instead of one.',
  },
  Limited: {
    trait: 'Limited',
    shortLabel: 'Limited',
    description:
      'Special-issue ammunition: if an Ammo check fails while using Limited ammo, the stash is permanently depleted from the fighter’s campaign loadout after the battle.',
  },
};

export interface RoleRestrictionInfo {
  role: FighterRole;
  category: 'Hierarchy' | 'Core' | 'Hanger-On / Brute';
  allowedCategories: Weapon['category'][];
  summary: string;
}

export const ROLE_RESTRICTIONS: Record<FighterRole, RoleRestrictionInfo> = {
  Leader: {
    role: 'Leader',
    category: 'Hierarchy',
    allowedCategories: ['Ranged', 'Heavy', 'Pistol', 'Melee', 'Grenade'],
    summary:
      'Exactly 1 per gang. Full House List, Heavy & Special access + Trading Post / Black Market access in campaigns. Can activate up to 2 friends within 3" with them.',
  },
  Champion: {
    role: 'Champion',
    category: 'Hierarchy',
    allowedCategories: ['Ranged', 'Heavy', 'Pistol', 'Melee', 'Grenade'],
    summary:
      'Max 2 at founding. Full House List, Heavy & Special access + Trading Post / Black Market access in campaigns. Can activate 1 friend within 3" with them.',
  },
  Specialist: {
    role: 'Specialist',
    category: 'Hierarchy',
    allowedCategories: ['Ranged', 'Heavy', 'Pistol', 'Melee', 'Grenade'],
    summary:
      'Elite ganger upgrade. Unlocks Heavy/Special weaponry + Trading Post / Black Market access in campaigns.',
  },
  Ganger: {
    role: 'Ganger',
    category: 'Core',
    allowedCategories: ['Ranged', 'Pistol', 'Melee', 'Grenade'],
    summary:
      'Core gang backbone (Hierarchy). House List only (no Heavy, no Trading Post/Black Market unless promoted to Specialist).',
  },
  Prospect: {
    role: 'Prospect',
    category: 'Core',
    allowedCategories: ['Ranged', 'Pistol', 'Melee', 'Grenade'],
    summary:
      'High-mobility House initiate (Hierarchy). House List only — no Heavy weapons or off-list Trading Post gear.',
  },
  Juve: {
    role: 'Juve',
    category: 'Core',
    allowedCategories: ['Pistol', 'Melee', 'Grenade'],
    summary:
      'Cheap rookies (Hierarchy). House List only — restricted to Pistols, Melee, Grenades & Sawn-Off Shotguns until promoted.',
  },
  Brute: {
    role: 'Brute',
    category: 'Hanger-On / Brute',
    allowedCategories: ['Ranged', 'Heavy', 'Pistol', 'Melee', 'Grenade'],
    summary:
      'Max 1 at founding (1 per 5 Rep). Heavy armored monster/automaton with Heavy, Melee & Trading Post access.',
  },
};

export function canRoleEquipWeapon(
  houseId: HouseId,
  role: FighterRole,
  weapon: Weapon
): { allowed: boolean; reason?: string } {
  if (weapon.houseExclusive && !weapon.houseExclusive.includes(houseId)) {
    return { allowed: false, reason: 'Exclusive to another House' };
  }
  // Spyrers use specialized Hunting Rigs across all roles
  if (houseId === 'spyrers') {
    return { allowed: true };
  }
  // Corpse Grinder Cult: Only Initiates (Juves/Prospects) may carry Ranged/Heavy guns; Butchers, Cutters & Skinners are sworn to Melee/Pistol/Grenade
  if (houseId === 'corpsegrinder') {
    const isInitiate = role === 'Juve' || role === 'Prospect';
    if (!isInitiate && (weapon.category === 'Ranged' || weapon.category === 'Heavy')) {
      return {
        allowed: false,
        reason: 'Corpse Grinder Cult rule: only Initiates (Juves/Prospects) may wield Ranged weapons',
      };
    }
    if (isInitiate && weapon.category === 'Ranged') {
      return { allowed: true };
    }
  }
  const rule = ROLE_RESTRICTIONS[role];
  // Sawn-Off Shotguns are authentic Juve-legal close-quarters weapons in Necromunda
  if (role === 'Juve' && weapon.id === 'sawn_off') {
    return { allowed: true };
  }
  if (rule.allowedCategories.includes(weapon.category)) {
    return { allowed: true };
  }
  if (role === 'Juve') {
    return { allowed: false, reason: 'Juves may only equip Pistols, Melee, Grenades & Sawn-Off' };
  }
  if (weapon.category === 'Heavy') {
    return {
      allowed: false,
      reason: 'Heavy weapons require Leader, Champion, Specialist, or Brute',
    };
  }
  return { allowed: false, reason: `Not permitted for ${role}` };
}

export interface GangLegalityCheck {
  id: string;
  label: string;
  passed: boolean;
  severity: 'error' | 'warning';
  detail: string;
}

export interface GangLegalityReport {
  isBookLegal: boolean;
  checks: GangLegalityCheck[];
  otherCount: number;
  gangerCount: number;
  bruteCount: number;
}

/** Two Champions, plus one more for every 10 Reputation. */
export function getMaxChampions(houseId: HouseId, reputation: number): number {
  return (houseId === 'spyrers' ? 3 : 2) + Math.floor(Math.max(0, reputation) / 10);
}

/** Specialists are Gangers with better gear access. Brutes are hired help and count on neither side. */
export function countGangHierarchy(fighters: Pick<Fighter, 'role'>[]): { gangers: number; others: number } {
  const gangers = fighters.filter((f) => f.role === 'Ganger' || f.role === 'Specialist').length;
  const brutes = fighters.filter((f) => f.role === 'Brute').length;
  return { gangers, others: fighters.length - gangers - brutes };
}

/** Why a gang may not hire another fighter of this role, or null when it may. */
export function getRecruitLimitReason(
  houseId: HouseId,
  roster: Pick<Fighter, 'role'>[],
  role: FighterRole,
  reputation: number
): string | null {
  if (role === 'Champion') {
    const cap = getMaxChampions(houseId, reputation);
    const champions = roster.filter((f) => f.role === 'Champion').length;
    if (champions >= cap) return `Champion Cap (${champions}/${cap})`;
  }
  if (houseId !== 'spyrers' && role !== 'Ganger' && role !== 'Specialist' && role !== 'Brute' && role !== 'Leader') {
    const { gangers, others } = countGangHierarchy(roster);
    if (others + 1 > gangers) return `Hire Gangers First (${gangers} vs ${others})`;
  }
  return null;
}

export function validateGangComposition(
  houseId: HouseId,
  fighters: Fighter[],
  budgetCredits: number,
  totalCost: number,
  reputation = 1
): GangLegalityReport {
  const leaders = fighters.filter((f) => f.role === 'Leader').length;
  const champions = fighters.filter((f) => f.role === 'Champion').length;
  const { gangers, others } = countGangHierarchy(fighters);
  const brutes = fighters.filter((f) => f.role === 'Brute').length;

  const isSpyrer = houseId === 'spyrers';
  const maxBrutes = Math.max(1, Math.floor(reputation / 5) + 1);

  const checks: GangLegalityCheck[] = [];

  // 1. Leader check
  checks.push({
    id: 'leader',
    label: '1 Leader Required',
    passed: leaders === 1,
    severity: 'error',
    detail:
      leaders === 1
        ? `Led by 1 ${HOUSES[houseId].roleTitles.Leader}.`
        : leaders === 0
        ? `Add 1 ${HOUSES[houseId].roleTitles.Leader} to command the gang.`
        : `You have ${leaders} Leaders — Necromunda gangs allow only 1.`,
  });

  // 2. Champion cap
  const maxChamps = getMaxChampions(houseId, reputation);
  checks.push({
    id: 'champions',
    label: `Max ${maxChamps} Champions`,
    passed: champions <= maxChamps,
    severity: 'warning',
    detail:
      champions <= maxChamps
        ? `${champions}/${maxChamps} Champions. One more is allowed for every 10 Reputation.`
        : `${champions} Champions exceeds the cap of ${maxChamps}. One more is allowed for every 10 Reputation.`,
  });

  // 3. Gang Hierarchy (Gangers >= everyone else)
  if (isSpyrer) {
    checks.push({
      id: 'hierarchy',
      label: 'Spire Hunting Cadre (Elite)',
      passed: fighters.length >= 2 && fighters.length <= 6,
      severity: 'warning',
      detail: 'Spyre Hunting Parties are exempt from standard Ganger ratio rules (2–6 elite hunters).',
    });
  } else {
    checks.push({
      id: 'hierarchy',
      label: 'Gang Hierarchy (Gangers ≥ Others)',
      passed: gangers >= others,
      severity: 'warning',
      detail:
        gangers >= others
          ? `${gangers} Gangers and Specialists vs ${others} others.`
          : `Need at least ${others - gangers} more: ${gangers} Gangers and Specialists vs ${others} Leaders, Champions, Prospects and Juves.`,
    });
  }

  // 4. Brute limit
  checks.push({
    id: 'brutes',
    label: `Brute Cap (Max ${maxBrutes})`,
    passed: brutes <= maxBrutes,
    severity: 'warning',
    detail:
      brutes <= maxBrutes
        ? `${brutes}/${maxBrutes} Brutes assigned.`
        : `${brutes} Brutes exceeds current Reputation limit (${maxBrutes}).`,
  });

  // 5. Role weapon restrictions
  const illegalLoadouts: string[] = [];
  for (const f of fighters) {
    for (const wid of f.weapons) {
      const w = WEAPON_CATALOG[wid];
      if (!w) continue;
      const res = canRoleEquipWeapon(houseId, f.role, w);
      if (!res.allowed) {
        illegalLoadouts.push(`${f.name}: ${w.name}`);
      }
    }
    if (houseId !== 'spyrers' && getWeaponSlots(f.weapons) > MAX_WEAPON_SLOTS) {
      illegalLoadouts.push(`${f.name}: too many weapons (Unwieldy counts as two)`);
    }
  }
  checks.push({
    id: 'weapons',
    label: 'Role Weapon Restrictions',
    passed: illegalLoadouts.length === 0,
    severity: 'warning',
    detail:
      illegalLoadouts.length === 0
        ? 'All equipped weapons match fighter role limits (max 3 weapons each, Unwieldy counts as two).'
        : `Restricted gear: ${illegalLoadouts.slice(0, 2).join(', ')}${illegalLoadouts.length > 2 ? '…' : ''}.`,
  });

  // 5b. House Equipment List & Spyrer Rig Compliance (enforced during 1000 Cr Founding)
  if (budgetCredits > 0) {
    const offListItems: string[] = [];
    const rigMismatches: string[] = [];
    for (const f of fighters) {
      const hasSpecial = Boolean(f.specialMarketAccess);
      const wornRig = houseId === 'spyrers' ? getSpyrerRigForArmor(f.armorId) : null;

      if (!hasSpecial && !isOnHouseList(houseId, 'armor', f.armorId)) {
        const src = getItemMarketSource(houseId, 'armor', f.armorId);
        offListItems.push(
          `${f.name}: ${ARMOR_CATALOG[f.armorId]?.name || f.armorId} (${src === 'black_market' ? 'BM' : 'TP'})`
        );
      }
      for (const wid of f.weapons) {
        const w = WEAPON_CATALOG[wid];
        if (!w) continue;
        if (!hasSpecial && !isOnHouseList(houseId, 'weapon', wid)) {
          const src = getItemMarketSource(houseId, 'weapon', wid);
          offListItems.push(`${f.name}: ${w.name} (${src === 'black_market' ? 'BM' : 'TP'})`);
        }
        if (wornRig && !hasSpecial) {
          const wepRig = getSpyrerRigForWeapon(wid);
          if (wepRig && wepRig.id !== wornRig.id) {
            rigMismatches.push(`${f.name}: ${w.name} (${wepRig.name} gear on ${wornRig.name})`);
          }
        }
      }
      for (const gid of f.wargear || []) {
        if (!hasSpecial && !isOnHouseList(houseId, 'wargear', gid)) {
          offListItems.push(`${f.name}: ${WARGEAR_CATALOG[gid]?.name || gid}`);
        }
      }
      for (const aid of f.attachments || []) {
        if (!hasSpecial && !isOnHouseList(houseId, 'attachment', aid)) {
          offListItems.push(`${f.name}: ${WEAPON_ATTACHMENTS[aid]?.name || aid}`);
        }
      }
      if (f.exoticBeast && !hasSpecial && !isOnHouseList(houseId, 'beast', f.exoticBeast)) {
        offListItems.push(`${f.name}: ${EXOTIC_BEASTS[f.exoticBeast]?.name || f.exoticBeast}`);
      }
      for (const bid of f.bionics || []) {
        if (!hasSpecial && !isOnHouseList(houseId, 'bionic', bid)) {
          offListItems.push(`${f.name}: ${BIONICS_CATALOG[bid]?.name || bid}`);
        }
      }
    }

    checks.push({
      id: 'house_list',
      label: 'House Equipment List',
      passed: offListItems.length === 0,
      severity: 'warning',
      detail:
        offListItems.length === 0
          ? 'All founding gear comes from the House Equipment List (or Special Access fighters).'
          : `Off-list gear without Special Access: ${offListItems.slice(0, 2).join(', ')}${offListItems.length > 2 ? '…' : ''}.`,
    });

    if (houseId === 'spyrers') {
      checks.push({
        id: 'spyrer_rigs',
        label: 'Spyrer Hunting Rig Sets',
        passed: rigMismatches.length === 0,
        severity: 'warning',
        detail:
          rigMismatches.length === 0
            ? 'Every Spyrer carries weapons matched to their worn Hunting Rig armor.'
            : `Rig mismatch: ${rigMismatches.slice(0, 2).join(', ')}.`,
      });
    }
  }

  // 6. Budget check
  if (budgetCredits > 0) {
    checks.push({
      id: 'budget',
      label: `${budgetCredits} Cr Founding Budget`,
      passed: totalCost <= budgetCredits,
      severity: 'warning',
      detail:
        totalCost <= budgetCredits
          ? `${totalCost} / ${budgetCredits} Cr (${budgetCredits - totalCost} Cr remaining).`
          : `Over budget by ${totalCost - budgetCredits} Cr (switch to Open mode or trim gear).`,
    });
  }

  return {
    isBookLegal: checks.every((c) => c.passed),
    checks,
    otherCount: others,
    gangerCount: gangers,
    bruteCount: brutes,
  };
}

export const ACTION_RULES_REFERENCE = [
  {
    name: 'Activations',
    desc: 'Each fighter gets two actions (2 AP) per activation. A Simple action can be done twice. A Basic action, such as Shoot or Fight, can be done once. A Double action uses both.',
  },
  {
    name: 'Move (1 AP · Simple)',
    desc: 'Move up to M tiles (1 tile = 2"). Stairs cost 1 step, ladders cost 2, and dropping 1 level is free. After moving you may turn to face any direction.',
  },
  {
    name: 'Take Cover (1 AP · Basic)',
    desc: 'Move up to half your Movement and end Pinned.',
  },
  {
    name: 'Turn (1 AP · Simple)',
    desc: 'Face another direction. A fighter can shoot at anything in the 180° in front of them. The tabletop game uses 90°. This game uses the wider arc for now.',
  },
  {
    name: 'Shoot (1 AP · Basic)',
    desc: 'Fire the selected weapon, once per activation. Any hit Pins a standing target. Every shot also rolls a Firepower die: one of its six faces has the Ammo symbol, which forces an Ammo check. Fail it and the weapon is Out of Ammo.',
  },
  {
    name: 'Blind Fire (2 AP · Double)',
    desc: 'Shoot while Pinned, in any direction, at -2 to hit.',
  },
  {
    name: 'Aim (1 AP · Basic)',
    desc: 'Gain +1 to hit if you Shoot next in the same activation.',
  },
  {
    name: 'Charge (2 AP · Double)',
    desc: 'Move your Movement plus D3" into contact and Fight with +1 Attack. If the roll is too short you stop on the way and your activation ends. The game shows the odds first.',
  },
  {
    name: 'Fight (1 AP · Basic)',
    desc: 'Attack an enemy in contact, or up to 2 tiles away with Versatile, once per activation. If they are still standing they hit back with all their Attacks. If you leave them Seriously Injured you finish them off for free.',
  },
  {
    name: 'Stand Up (1 AP · Basic)',
    desc: 'Get up from being Pinned. You may turn to face any direction.',
  },
  {
    name: 'Reload (1 AP · Simple)',
    desc: 'Make an Ammo check to reload a weapon that is Out of Ammo. Plentiful weapons reload without a roll. Scarce weapons and grenades cannot be reloaded.',
  },
  {
    name: 'On Fire',
    desc: 'A burning fighter rolls a D6 when they activate and needs 6+ to put the fire out. Friends in contact add +1 each and being Pinned or Seriously Injured adds +4. On a failure they take a Strength 3, AP -1 hit, run 2D6" in a random direction and their activation ends.',
  },
  {
    name: 'Overwatch (Skill)',
    desc: 'Turn Overwatch on for free. While the fighter is still Ready, they shoot the first enemy in sight that starts an action. This uses up their activation for the round.',
  },
  {
    name: 'Group Activation (Leader 2 / Champion 1)',
    desc: 'When a Leader or Champion activates, Ready friends within 3" (4 tiles for Genestealer Broodmind) can activate straight after them, before the rival acts.',
  },
  {
    name: 'Coup de Grâce (1 AP · Simple)',
    desc: 'Take a Seriously Injured enemy in contact Out of Action.',
  },
  {
    name: 'Injury Dice',
    desc: 'Damage first removes Wounds. The point that takes the last Wound, and every point after it, rolls one Injury die: 1–2 Flesh Wound (-1 Toughness), 3–5 Seriously Injured, 6 Out of Action.',
  },
  {
    name: 'Operate Door / Loot / Sabotage (1 AP)',
    desc: 'Open or seal adjacent Zone Mortalis blast doors, grab Loot Caskets, or attack the Sabotage Promethium Core.',
  },
  {
    name: 'Smoke Grenade (1 AP · Basic)',
    desc: 'Throw a 3D Smoke Cloud within 5 tiles that blocks Line of Sight for 2 rounds.',
  },
  {
    name: 'Underdog Tactics Cards (Underdog Boon)',
    desc: 'Awarded strictly to the lower-rated gang when Rating difference is 50+ Cr (1–3 cards). Equal gangs receive none.',
  },
  {
    name: 'Engagement & Retreat (1 AP · Basic)',
    desc: 'Fighters in contact with a standing enemy are Engaged and cannot Move or Shoot normally. To Retreat, test Initiative. If you pass, you move D6" away, but each enemy who then passes their own Initiative test gets attacks at you first. If you fail, you stay put.',
  },
  {
    name: 'Crawl & Assist',
    desc: 'Seriously Injured fighters can only Crawl half their Movement. At the end of the round they roll an Injury die: 1–2 they recover with a Flesh Wound, 3–5 they stay down and take a Flesh Wound, 6 Out of Action. A friend in contact who Assists adds a die, and the best counts. Toughness 0 means Out of Action.',
  },
  {
    name: 'Wyrd Powers & Stimm-Slug',
    desc: 'Psykers roll 2D6 against Willpower to use a power. A Stimm-Slug Stash is free, once per battle: +1 Movement, +2 Strength and +2 Toughness until the end of the round.',
  },
  {
    name: 'Bottle Tests, Broken & Rally',
    desc: 'At the end of a round, a gang with anyone down rolls a D6 plus the number of fighters down. If the total beats the size of the gang, it Bottles Out. From then on, every fighter tests Cool each round and flees the battle if they fail. Broken fighters can only run for cover until they Rally with a Cool test. From round 2 you may also Bottle Out on purpose.',
  },
  {
    name: 'Pitch Black, Leaps & Falling',
    desc: 'Pitch Black limits LOS to 3 tiles unless firing/burning or using Photo-Goggles. Knockback or Pinning on a ledge risks falling; 1-tile gantry gaps can be Leapt on Initiative.',
  },
  {
    name: '3D Board Hazards (Fuel Barrels, Sump & Fragile Catwalks)',
    desc: 'Shoot red Promethium Barrels (3+) to detonate a 2-tile S5 AP-1 D2 Blaze explosion. Knockback into Toxic Sump inflicts S4 AP-2 acid damage. Rust-striped Fragile Catwalks collapse on a 1 (1–2 from Blast), dropping fighters below.',
  },
  {
    name: 'Cawdor Faith Dice & Nomad Ash Storms',
    desc: 'Cawdor generates Faith Dice each round for 0 AP Acts of Faith (Emperor’s Wrath, Path of the Fanatic, Sacred Devotion). Ash Waste Nomad Officers can Summon an Ash Storm (1 AP, 2 rounds) cutting LOS to 6 tiles with -1 Hit for non-Nomads.',
  },
  {
    name: 'Exotic Beasts, Attachments, Bionics & Alignment',
    desc: 'Handlers deploy 3D companion pets (Phyrr Cat, Sumpkroc, Cyber-Mastiff, Sheen Bird, Psychic Familiar, Cyber-Arachnid), Sights/Special Ammo, and Bionics/Cyberteknika that cure Lasting Injuries. Gangs operate as Law-Abiding (+20 Cr bounties) or Outlaw (-15% Black Market & +2 Rare Trade).',
  },
  {
    name: 'Nerve Tests & Blast Scatter',
    desc: 'Standing allies within 3" (1.5 tiles) of a comrade going Seriously Injured or Out of Action must pass a Cool test or turn Broken. Missed Blast ordnance scatters 1–2 tiles in a random compass direction before detonating.',
  },
  {
    name: 'Stealth Sentries & Sector Alarm',
    desc: 'Infiltration missions (Sneak Attack, Rescue, Sabotage, or Stealth toggle) deploy defenders as patrolling Sentries with 3D vision cones. Entering a cone, firing non-Gunshroud weapons, Blast blasts, or botched melee takedowns raises the Sector Alarm and wakes all defenders.',
  },
  {
    name: 'Webbed, Blind & Insane Conditions',
    desc: 'Webbed fighters cannot move or fight, may spend 1 AP to Struggle Free (or risk suffocation in the End Phase), and suffer Coup de Grâce. Blind fighters lose their Ready marker until End Phase. Insane fighters roll D6 madness at activation start until passing an End-Phase Cool check.',
  },
  {
    name: 'D66 Lasting Injuries, Medical Escort & Captives',
    desc: 'Out of Action fighters roll on the full D66 Lasting Injury table (11–66): 64–65 inflicts a Critical Injury requiring Medical Escort payment (or Camp Clinic/Rogue Doc) to stabilize; 66 is Memorable Death (weapons salvaged to Stash, automatic Leader succession). Victors can also capture downed rival fighters and sell them to the Guilders.',
  },
  {
    name: 'Perils of the Warp & Psychic Deny',
    desc: 'Manifesting a Wyrd Power rolls 2D6: double 1s cause a Warp Backlash hit & Insanity risk; double 6s Supercharge the power (+1 Dmg/AP) while also triggering Warp Backlash. Standing enemy Psykers within 18" (9 tiles) automatically contest with a 2D6 Willpower Deny roll.',
  },
  {
    name: 'Line-of-Fire Stray Shots & Graviton Wells',
    desc: 'Missed ranged shots check intervening fighters standing directly along the firing line (4+ deflects the shot into them, friend or foe). Graviton Pulse impacts leave a 1-round 3D Gravity Well that doubles tile movement cost.',
  },
  {
    name: 'Leader & Champion Post-Battle Actions',
    desc: 'Between battles, each ready (non-Recovery, non-Critical) Leader and Champion receives 1 Post-Battle Action to Seek Rare Trade, Work the Turf (+D6×10 Cr), escort a Critical ally to the Doc, or Sell Captives to Guilders.',
  },
  {
    name: 'Plasma Maximal, Combi Barrels & Single Shot / Limited',
    desc: 'Toggle Plasma weapons between safe Low and overcharged Maximal (+2 S, -1 AP, +1 Dmg, Unstable) or switch Combi barrels directly in the weapon bar. Single Shot charges expend after 1 use; failing Ammo with Limited special ammo depletes it post-battle.',
  },
  {
    name: 'Zone Mortalis Door Locking, Hacking & Breaching',
    desc: 'Adjacent fighters can Open, Seal, Mag-Lock, or Hack (Intelligence check) Zone Mortalis blast doors for 1 AP. Sealed or locked doors (T5, W4, 4+ Save) can also be shot or force-breached permanently open.',
  },
  {
    name: 'Booby Traps, Melee Split Attacks & Wall-Slam',
    desc: 'Deploy 2 hidden Frag, Gas, or Melta Booby Traps during Deployment; enemies moving within 2 tiles spot them (allowing adjacent Disarm), while entering 1 tile detonates them. Dual-wielding fighters can choose a specific melee weapon or Split attacks across two blades/sidearms; Knockback into solid walls deals +1 Wall-Slam Damage.',
  },
];
