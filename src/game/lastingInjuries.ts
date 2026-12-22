import { Fighter, FighterStats, HouseId, FighterRole, LastingInjury } from '../types/game';
import { getIntelligence, getWillpower } from './characteristics';

export interface D66InjuryEntry {
  /** The D66 results (tens die, then ones die) that give this injury. */
  rolls: number[];
  injury: LastingInjury;
}

/** Lasting Injury table of the 2017-2025 edition, by how many of the 36 results each entry has. */
export const D66_LASTING_INJURY_TABLE: D66InjuryEntry[] = [
  {
    rolls: [11],
    injury: {
      id: 'lesson_learned',
      name: 'Lesson Learned',
      d66Range: '11',
      effect: 'Gains D3 XP, but misses the next battle while recovering.',
      inRecovery: true,
    },
  },
  {
    rolls: [12],
    injury: {
      id: 'impressive_scars',
      name: 'Impressive Scars',
      d66Range: '12',
      effect: 'Survived a brutal blow: Cool improves by 1.',
      statPenalty: { cl: -1 },
    },
  },
  {
    rolls: [13],
    injury: {
      id: 'horrid_scars',
      name: 'Horrid Scars',
      d66Range: '13',
      effect: 'A terrible sight: gains the Fearsome skill.',
      grantsSkill: 'fearsome',
    },
  },
  {
    rolls: [14],
    injury: {
      id: 'bitter_enmity',
      name: 'Bitter Enmity',
      d66Range: '14',
      effect: 'Swore vengeance against the rival gang: Cool improves by 1.',
      statPenalty: { cl: -1 },
      bitterEnmity: true,
    },
  },
  {
    rolls: [15, 16, 21, 22, 23, 24, 25, 26],
    injury: {
      id: 'out_cold',
      name: 'Out Cold',
      d66Range: '15–26',
      effect: 'Full recovery, no lasting harm.',
    },
  },
  {
    rolls: [31, 32, 33, 34, 35, 36],
    injury: {
      id: 'convalescence',
      name: 'Convalescence',
      d66Range: '31–36',
      effect: 'Battered and bruised: misses the next battle and takes no Post-Battle Action.',
      inRecovery: true,
    },
  },
  {
    rolls: [41],
    injury: {
      id: 'old_battle_wound',
      name: 'Old Battle Wound',
      d66Range: '41',
      effect: 'After every battle, roll a D6: on a 1 the wound flares up and the fighter misses the next one.',
    },
  },
  {
    rolls: [42],
    injury: {
      id: 'partially_deafened',
      name: 'Partially Deafened',
      d66Range: '42',
      effect: 'Ringing ears: Leadership worsens by 1.',
      statPenalty: { ld: 1 },
    },
  },
  {
    rolls: [43],
    injury: {
      id: 'humiliated',
      name: 'Humiliated',
      d66Range: '43',
      effect: 'Shaken pride: Leadership and Cool worsen by 1. Misses the next battle.',
      statPenalty: { ld: 1, cl: 1 },
      inRecovery: true,
    },
  },
  {
    rolls: [44],
    injury: {
      id: 'eye_injury',
      name: 'Eye Injury',
      d66Range: '44',
      effect: 'Ballistic Skill worsens by 1. Misses the next battle.',
      statPenalty: { bs: 1 },
      inRecovery: true,
    },
  },
  {
    rolls: [45],
    injury: {
      id: 'hand_injury',
      name: 'Hand Injury',
      d66Range: '45',
      effect: 'Weapon Skill worsens by 1. Misses the next battle.',
      statPenalty: { ws: 1 },
      inRecovery: true,
    },
  },
  {
    rolls: [46],
    injury: {
      id: 'hobbled',
      name: 'Hobbled',
      d66Range: '46',
      effect: 'Shattered knee: Movement drops. Misses the next battle.',
      statPenalty: { m: -1 },
      inRecovery: true,
    },
  },
  {
    rolls: [51],
    injury: {
      id: 'spinal_injury',
      name: 'Spinal Injury',
      d66Range: '51',
      effect: 'Strength drops by 1. Misses the next battle.',
      statPenalty: { s: -1 },
      inRecovery: true,
    },
  },
  {
    rolls: [52],
    injury: {
      id: 'enfeebled',
      name: 'Enfeebled',
      d66Range: '52',
      effect: 'Toughness drops by 1. Misses the next battle.',
      statPenalty: { t: -1 },
      inRecovery: true,
    },
  },
  {
    rolls: [53],
    injury: {
      id: 'head_injury',
      name: 'Head Injury',
      d66Range: '53',
      effect: 'Intelligence and Willpower worsen by 1. Misses the next battle.',
      statPenalty: { int: 1, wil: 1 },
      inRecovery: true,
    },
  },
  {
    rolls: [54],
    injury: {
      id: 'multiple_injuries',
      name: 'Multiple Injuries',
      d66Range: '54',
      effect: 'Rolls D3 more times on this table.',
      multipleInjuries: true,
    },
  },
  {
    rolls: [55, 56],
    injury: {
      id: 'captured',
      name: 'Captured',
      d66Range: '55–56',
      effect: 'The enemy tries to drag the fighter away. They escape on a 4+ after a win, or a 6 after a loss.',
      captured: true,
    },
  },
  {
    rolls: [61, 62, 63, 64, 65],
    injury: {
      id: 'critical_injury',
      name: 'Critical Injury',
      d66Range: '61–65',
      effect: 'Dying: a Medical Escort must take them to the Doc before the next battle ends, or they are lost.',
      inRecovery: true,
      criticalInjury: true,
    },
  },
  {
    rolls: [66],
    injury: {
      id: 'memorable_death',
      name: 'Memorable Death',
      d66Range: '66',
      effect: 'Slain outright in the underhive. Weapons are salvaged to the Gang Stash.',
      memorableDeath: true,
    },
  },
];

const rollD6 = () => Math.floor(Math.random() * 6) + 1;

export function rollD66LastingInjury(): LastingInjury {
  const roll = rollD6() * 10 + rollD6();
  const entry = D66_LASTING_INJURY_TABLE.find((e) => e.rolls.includes(roll))!;
  return { ...entry.injury, d66Roll: roll };
}

/** Extra rolls (Multiple Injuries, the Doc) re-roll the results that would end the fighter's career. */
export function rollMinorLastingInjury(): LastingInjury {
  for (;;) {
    const rolled = rollD66LastingInjury();
    if (!rolled.captured && !rolled.criticalInjury && !rolled.memorableDeath && !rolled.multipleInjuries) {
      return rolled;
    }
  }
}

interface InjuredProfile {
  stats: FighterStats;
  role: FighterRole;
  houseId: HouseId;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Applies an injury's characteristic changes, or takes them back again when it is cured. */
export function applyInjuryStats(fighter: InjuredProfile, injury: LastingInjury, cured = false): FighterStats {
  const penalty = injury.statPenalty;
  const s = { ...fighter.stats };
  if (!penalty) return s;
  const sign = cured ? -1 : 1;
  if (penalty.ws) s.ws = clamp(s.ws + sign * penalty.ws, 2, 6);
  if (penalty.bs) s.bs = clamp(s.bs + sign * penalty.bs, 2, 6);
  if (penalty.i) s.i = clamp(s.i + sign * penalty.i, 2, 6);
  if (penalty.cl) s.cl = clamp(s.cl + sign * penalty.cl, 3, 10);
  if (penalty.ld) s.ld = clamp(s.ld + sign * penalty.ld, 3, 10);
  if (penalty.wil) s.wil = clamp(getWillpower(fighter) + sign * penalty.wil, 3, 11);
  if (penalty.int) s.int = clamp(getIntelligence(fighter) + sign * penalty.int, 3, 11);
  if (penalty.m) s.m = Math.max(2, s.m + sign * penalty.m);
  if (penalty.s) s.s = Math.max(1, s.s + sign * penalty.s);
  if (penalty.t) s.t = Math.max(1, s.t + sign * penalty.t);
  return s;
}

/** Everything a survivable result does to a fighter: characteristics, skills, scars, XP and Recovery. */
export function applyLastingInjury(fighter: Fighter, injury: LastingInjury): Fighter {
  const skills = [...fighter.skills];
  if (injury.grantsSkill && !skills.includes(injury.grantsSkill)) skills.push(injury.grantsSkill);
  const leavesMark = !['out_cold', 'lesson_learned', 'convalescence', 'multiple_injuries'].includes(injury.id);
  return {
    ...fighter,
    stats: applyInjuryStats(fighter, injury),
    skills,
    injuries: leavesMark ? [...fighter.injuries, injury] : fighter.injuries,
    inRecovery: fighter.inRecovery || Boolean(injury.inRecovery),
  };
}

export function hasOldBattleWound(fighter: Fighter): boolean {
  return fighter.injuries.some((inj) => inj.id === 'old_battle_wound');
}
