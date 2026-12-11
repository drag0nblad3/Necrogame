import { BoardSize, BookMission, MissionId } from '../types/game';

export interface BoardSizeSpec {
  id: BoardSize;
  label: string;
  shortLabel: string;
  tiles: number;
  inches: number;
  maxRounds: number;
  deployCap: number;
  description: string;
}

export const BOARD_SIZES: Record<BoardSize, BoardSizeSpec> = {
  compact: {
    id: 'compact',
    label: 'Compact',
    shortLabel: "2'×2'",
    tiles: 12,
    inches: 24,
    maxRounds: 6,
    deployCap: 6,
    description: '24"×24" close-quarters Underhive',
  },
  standard: {
    id: 'standard',
    label: 'Standard',
    shortLabel: "3'×3'",
    tiles: 18,
    inches: 36,
    maxRounds: 7,
    deployCap: 7,
    description: '36"×36" balanced tactical tabletop',
  },
  large: {
    id: 'large',
    label: 'Large',
    shortLabel: "4'×4'",
    tiles: 24,
    inches: 48,
    maxRounds: 8,
    deployCap: 8,
    description: '48"×48" full-scale Necromunda board',
  },
};

export const BOARD_SIZE_LIST: BoardSizeSpec[] = [
  BOARD_SIZES.compact,
  BOARD_SIZES.standard,
  BOARD_SIZES.large,
];

export const BOOK_MISSIONS: Record<MissionId, BookMission> = {
  stand_off: {
    id: 'stand_off',
    name: 'Stand-Off',
    bookRef: 'Rulebook Scenario 1',
    defaultStyle: 'sector_mechanicus',
    defaultSize: 'standard',
    deployment: 'opposing',
    objectiveCount: 3,
    summary: 'Two rival gangs clash across a congested industrial sector for turf and reputation.',
    tacticalNote: 'Balanced opposing deployment with staggered walls breaking cross-board lanes.',
  },
  tunnel_skirmish: {
    id: 'tunnel_skirmish',
    name: 'Tunnel Skirmish',
    bookRef: 'Underhive Scenario 1',
    defaultStyle: 'zone_mortalis',
    defaultSize: 'compact',
    deployment: 'opposing',
    objectiveCount: 3,
    summary: 'Claustrophobic firefight through intersecting bulkhead corridors and armored blast doors.',
    tacticalNote: 'Tight Zone Mortalis alleys favor shotguns, templates, and melee charges.',
  },
  looters: {
    id: 'looters',
    name: 'Looters',
    bookRef: 'Rulebook Scenario 2',
    defaultStyle: 'sector_mechanicus',
    defaultSize: 'standard',
    deployment: 'breach',
    objectiveCount: 4,
    summary: 'Seize four Archeotech Loot Caskets guarded inside a fortified central compound.',
    tacticalNote: 'Multiple stair approaches and breaching lanes into the central vault.',
  },
  ambush: {
    id: 'ambush',
    name: 'Ambush',
    bookRef: 'Rulebook Scenario 3',
    defaultStyle: 'sector_mechanicus',
    defaultSize: 'standard',
    deployment: 'ambush',
    objectiveCount: 2,
    summary: 'A patrol convoy is caught in a killing box flanked by dense walls and catwalk overhangs.',
    tacticalNote: 'Close-range crossfire with heavy cover along the central convoy track.',
  },
  sabotage: {
    id: 'sabotage',
    name: 'Sabotage',
    bookRef: 'Rulebook Scenario 4',
    defaultStyle: 'zone_mortalis',
    defaultSize: 'compact',
    deployment: 'breach',
    objectiveCount: 2,
    summary: 'Infiltrate a heavily walled sump generator bay and secure the promethium core.',
    tacticalNote: 'Layered bulkhead rooms and short sightlines protect the central core.',
  },
  sneak_attack: {
    id: 'sneak_attack',
    name: 'Sneak Attack',
    bookRef: 'Rulebook Scenario 5',
    defaultStyle: 'sector_mechanicus',
    defaultSize: 'standard',
    deployment: 'opposing',
    objectiveCount: 3,
    summary: 'Advance under cover of high walls, stairs, and gantry shadows to raid enemy supply relays.',
    tacticalNote: 'High-density LOS blockers let agile fighters slip into close range.',
  },
};

export const BOOK_MISSION_LIST: BookMission[] = Object.values(BOOK_MISSIONS);
