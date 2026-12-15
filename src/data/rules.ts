import { Fighter, FighterRole, HouseId, Weapon, WeaponTrait } from '../types/game';
import {
  getItemMarketSource,
  getSpyrerRigForArmor,
  getSpyrerRigForWeapon,
  isOnHouseList,
} from './equipmentLists';
import { HOUSES } from './houses';
import { ARMOR_CATALOG, WEAPON_CATALOG } from './weapons';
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
    description: 'Fires a burst: on a hit, rolls an extra Firepower die (4+ scores a 2nd hit).',
  },
  Toxin: {
    trait: 'Toxin',
    shortLabel: 'Toxin',
    description: 'Bypasses Strength vs Toughness — wounds directly against Toughness and triggers lethal Injury checks.',
  },
  Blaze: {
    trait: 'Blaze',
    shortLabel: 'Blaze',
    description: 'On a hit, 4+ ignites the target. Burning fighters suffer S3 flame hits at the start of their turn until extinguished.',
  },
  Knockback: {
    trait: 'Knockback',
    shortLabel: 'Knockback',
    description: 'Pushes target 1 tile away. Slamming into a wall or off a ledge deals an extra impact hit.',
  },
  Blast: {
    trait: 'Blast',
    shortLabel: 'Blast (3")',
    description: 'Explosive area effect: hits the primary target AND splashes onto all fighters within 1 tile.',
  },
  Template: {
    trait: 'Template',
    shortLabel: 'Template',
    description: 'Flame/Web cone: automatically hits (ignores BS and Cover) and splashes onto adjacent foes.',
  },
  Melee: {
    trait: 'Melee',
    shortLabel: 'Melee',
    description: 'Close-quarters weapon used during Charge (2 AP Double) or Fight (1 AP) engagements.',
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
    description: 'Reliable supply: never jams on a natural 1 and reloads automatically.',
  },
  Sever: {
    trait: 'Sever',
    shortLabel: 'Sever',
    description: 'Dismembering blow: +1 bonus to the Injury roll when reducing a target to 0 Wounds (higher Out of Action chance).',
  },
  Concussion: {
    trait: 'Concussion',
    shortLabel: 'Concussion',
    description: 'Disorienting shockwave: hit targets are Concussed and lose 1 Action Point on their next activation.',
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
    description: 'Massive two-handed weapon requiring a Double (2 AP) Shoot action unless stabilized with Suspensors.',
  },
  Unstable: {
    trait: 'Unstable',
    shortLabel: 'Unstable',
    description: 'Volatile power core: rolling a natural 1 to Hit risks a plasma overheat (1–3 on D6 inflicts an S5 AP-2 self-hit).',
  },
  Melta: {
    trait: 'Melta',
    shortLabel: 'Melta',
    description: 'Superheated thermal beam: an unsaved wound at Short Range instantly takes the target Out of Action.',
  },
  Gas: {
    trait: 'Gas',
    shortLabel: 'Gas',
    description: 'Toxic cloud bypasses Armor and Field saves entirely; targets with a Respirator gain +2 Toughness against it.',
  },
  Reckless: {
    trait: 'Reckless',
    shortLabel: 'Reckless',
    description: 'Wild scatter fire: automatically selects a random visible enemy within weapon range.',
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
      'Entangles hit fighters in a silk cocoon instead of wounding. Webbed fighters cannot move/act, may Struggle Free (1 AP), are vulnerable to Coup de Grâce, and roll End-Phase escape/suffocation (+2 with Web Solvent).',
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
      'Ground-shattering shockwave: automatically Pins standing targets on hit (ignoring Nerves of Steel and Brute Resilience) and concusses melee foes.',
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
      'Bone-crushing impact: after inflicting a Flesh Wound, rolls a D6 — on 4+ upgrades the result directly to a Serious Injury.',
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
      'Disruption field blade: unmodified Wound rolls of 6 inflict +1 bonus Damage, and hits cannot be Parried except by another Power weapon or Energy Shield.',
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
      'Exactly 1 per gang. Full House List, Heavy & Special access + Trading Post / Black Market access in campaigns. Group Activates +2.',
  },
  Champion: {
    role: 'Champion',
    category: 'Hierarchy',
    allowedCategories: ['Ranged', 'Heavy', 'Pistol', 'Melee', 'Grenade'],
    summary:
      'Max 2 at founding. Full House List, Heavy & Special access + Trading Post / Black Market access in campaigns. Group Activates +1.',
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
  hierarchyCount: number;
  coreCount: number;
  bruteCount: number;
}

export function validateGangComposition(
  houseId: HouseId,
  fighters: Fighter[],
  budgetCredits: number,
  totalCost: number,
  reputation = 3
): GangLegalityReport {
  const leaders = fighters.filter((f) => f.role === 'Leader').length;
  const champions = fighters.filter((f) => f.role === 'Champion').length;
  const specialists = fighters.filter((f) => f.role === 'Specialist').length;
  const gangers = fighters.filter((f) => f.role === 'Ganger').length;
  const prospects = fighters.filter((f) => f.role === 'Prospect').length;
  const juves = fighters.filter((f) => f.role === 'Juve').length;
  const brutes = fighters.filter((f) => f.role === 'Brute').length;

  const hierarchyCount = leaders + champions + specialists;
  const coreCount = gangers + prospects + juves;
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
  const maxChamps = isSpyrer ? 3 : 2;
  checks.push({
    id: 'champions',
    label: `Max ${maxChamps} Champions`,
    passed: champions <= maxChamps,
    severity: 'warning',
    detail:
      champions <= maxChamps
        ? `${champions}/${maxChamps} Champions at gang founding.`
        : `${champions} Champions exceeds the standard founding cap of ${maxChamps}.`,
  });

  // 3. Gang Hierarchy (Core >= Hierarchy)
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
      label: 'Gang Hierarchy (Core ≥ Officers)',
      passed: coreCount >= hierarchyCount,
      severity: 'warning',
      detail:
        coreCount >= hierarchyCount
          ? `${coreCount} Core (Gangers/Prospects/Juves) vs ${hierarchyCount} Officers.`
          : `Need at least ${hierarchyCount - coreCount} more Ganger, Prospect, or Juve (${coreCount} Core vs ${hierarchyCount} Officers).`,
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
  }
  checks.push({
    id: 'weapons',
    label: 'Role Weapon Restrictions',
    passed: illegalLoadouts.length === 0,
    severity: 'warning',
    detail:
      illegalLoadouts.length === 0
        ? 'All equipped weapons match fighter role limits (max 3 slots each).'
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
    hierarchyCount,
    coreCount,
    bruteCount: brutes,
  };
}

export const ACTION_RULES_REFERENCE = [
  {
    name: 'Move (1 AP · Simple)',
    desc: 'Move up to M tiles (1 tile = 2"). Stairs cost 1 step; ladders cost 2 steps; dropping 1 level is free.',
  },
  {
    name: 'Shoot (1 AP · Basic)',
    desc: 'Fire selected ranged weapon. Any hit automatically Pins a Standing target. Natural 1 triggers an Ammo Check.',
  },
  {
    name: 'Aim (1 AP · Basic)',
    desc: 'Gain +1 to Hit on your next Shoot action during this activation.',
  },
  {
    name: 'Charge (2 AP · Double)',
    desc: 'Sprint M + 2 tiles (D3") into melee contact and immediately make a Fight attack with +1 bonus Attack.',
  },
  {
    name: 'Fight (1 AP · Basic)',
    desc: 'Strike an adjacent enemy (or up to 2 tiles away with Versatile). Standing defenders get a Reaction counter-strike unless struck by Versatile.',
  },
  {
    name: 'Stand Up (1 AP · Basic)',
    desc: 'Recover from Pinned status so you can Move, Shoot, or Fight with your remaining AP.',
  },
  {
    name: 'Reload (1 AP · Basic)',
    desc: 'Attempt an Ammo Check to clear an Out of Ammo weapon. Scarce weapons cannot be reloaded.',
  },
  {
    name: 'Douse Fire (1 AP · Basic)',
    desc: 'Drop and extinguish Blaze flames (auto-clears fire and leaves you Pinned).',
  },
  {
    name: 'Overwatch (2 AP · Skill)',
    desc: 'Fighters with Overwatch hold fire and automatically interrupt & shoot the first enemy who moves into sight.',
  },
  {
    name: 'Group Activation (Leader +2 / Champ +1)',
    desc: 'Chain Ready allies within 2 tiles (4 tiles for Genestealer Broodmind) to activate back-to-back before the rival acts.',
  },
  {
    name: 'Coup de Grâce (1 AP · Simple)',
    desc: 'Instantly finish off an adjacent Seriously Injured enemy, taking them Out of Action (+2 XP).',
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
    name: 'Engagement Lock & Retreat (1 AP)',
    desc: 'Fighters adjacent to a standing enemy are Engaged (cannot normal Move/Shoot). Retreat tests Initiative to disengage; failing triggers a free enemy reaction strike.',
  },
  {
    name: 'Crawl & Assist Recovery (1 AP)',
    desc: 'Seriously Injured fighters may Crawl half Move; adjacent allies can Assist Recovery (+1 Recovery roll). Flesh Wounds reducing T to 0 cause instant OOA.',
  },
  {
    name: 'Wyrd Powers & Stimm-Slug (0–1 AP)',
    desc: 'Delaque & Genestealer Officers test Leadership to cast Hypnosis, Telepathic Spike, or Psychic Shroud. Stimm-Slug Stash grants 0 AP +2 S/+2 T once per battle.',
  },
  {
    name: 'Broken Morale & Voluntary Bottle',
    desc: 'Failing a Bottle Test (or Voluntarily Bottling from Round 2+) forces Cool checks — failed fighters turn Broken and flee toward their board edge.',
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
