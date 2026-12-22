import { FighterRole, FighterStats, HouseId } from '../types/game';

/**
 * Willpower and Intelligence, rolled on 2D6 like Leadership and Cool.
 * The fighter data predates these two characteristics, so they are derived from
 * the fighter's role and House unless a stat line sets them explicitly.
 */
const BASE_WILLPOWER: Record<FighterRole, number> = {
  Leader: 5,
  Champion: 6,
  Specialist: 7,
  Ganger: 7,
  Prospect: 8,
  Juve: 8,
  Brute: 8,
};

const BASE_INTELLIGENCE: Record<FighterRole, number> = {
  Leader: 5,
  Champion: 6,
  Specialist: 6,
  Ganger: 7,
  Prospect: 8,
  Juve: 8,
  Brute: 9,
};

const HOUSE_WILLPOWER: Partial<Record<HouseId, number>> = { goliath: 1, delaque: -1 };
const HOUSE_INTELLIGENCE: Partial<Record<HouseId, number>> = { goliath: 1, vansaar: -2, delaque: -1 };

interface MentalProfile {
  stats: FighterStats;
  role: FighterRole;
  houseId: HouseId;
}

function clampCharacteristic(value: number): number {
  return Math.max(3, Math.min(11, value));
}

export function getWillpower(fighter: MentalProfile): number {
  return (
    fighter.stats.wil ??
    clampCharacteristic(BASE_WILLPOWER[fighter.role] + (HOUSE_WILLPOWER[fighter.houseId] ?? 0))
  );
}

export function getIntelligence(fighter: MentalProfile): number {
  return (
    fighter.stats.int ??
    clampCharacteristic(BASE_INTELLIGENCE[fighter.role] + (HOUSE_INTELLIGENCE[fighter.houseId] ?? 0))
  );
}
