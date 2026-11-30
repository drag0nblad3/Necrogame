import { FighterRole, HouseId, SkillId, TacticsCard, TacticsCardId } from '../types/game';

export interface SkillDefinition {
  id: SkillId;
  name: string;
  tree: 'Shooting' | 'Ferocity' | 'Agility' | 'Combat' | 'Cunning';
  shortTag: string;
  summary: string;
}

export const SKILL_CATALOG: Record<SkillId, SkillDefinition> = {
  overwatch: {
    id: 'overwatch',
    name: 'Overwatch',
    tree: 'Cunning',
    shortTag: 'OW',
    summary: 'Spend 1 AP to watch a firing lane; auto-shoots the first enemy moving into LOS.',
  },
  nerves_of_steel: {
    id: 'nerves_of_steel',
    name: 'Nerves of Steel',
    tree: 'Ferocity',
    shortTag: 'NoS',
    summary: 'Pass a Cool check when hit by ranged fire to stay standing and ignore Pinning.',
  },
  spring_up: {
    id: 'spring_up',
    name: 'Spring Up',
    tree: 'Agility',
    shortTag: 'SprUp',
    summary: 'Automatically tests Initiative at start of activation to stand up from Pinned for 0 AP.',
  },
  fast_shot: {
    id: 'fast_shot',
    name: 'Fast Shot',
    tree: 'Shooting',
    shortTag: 'Fast',
    summary: 'Adds +1 bonus hit roll chance (Rapid Volley) on Shoot actions and +1 Hit when Aiming.',
  },
  true_grit: {
    id: 'true_grit',
    name: 'True Grit',
    tree: 'Ferocity',
    shortTag: 'Grit',
    summary: 'Reduces incoming multi-damage attacks by 1 (min 1) and +1 to Injury survival.',
  },
  infiltrate: {
    id: 'infiltrate',
    name: 'Infiltrate',
    tree: 'Cunning',
    shortTag: 'Infil',
    summary: 'Deploys 2 tiles further forward into No-Man’s-Land during the Pre-Battle Deployment phase.',
  },
  hip_shooting: {
    id: 'hip_shooting',
    name: 'Hip Shooting',
    tree: 'Shooting',
    shortTag: 'Hip',
    summary: '+1 tile Move agility and +1 Hit at Short Range on run-and-gun shots.',
  },
  combat_master: {
    id: 'combat_master',
    name: 'Combat Master',
    tree: 'Combat',
    shortTag: 'Cmbt',
    summary: '+1 Melee Attack and immune to enemy Reaction counter-attacks in close combat.',
  },
};

export const SKILL_LIST: SkillDefinition[] = Object.values(SKILL_CATALOG);

export const UNDERDOG_TACTICS_CARDS: Record<TacticsCardId, TacticsCard> = {
  click: {
    id: 'click',
    name: 'Click!',
    summary: 'Select an enemy fighter — their active weapon immediately jams (Out of Ammo).',
    targetMode: 'enemy',
  },
  lucky_find: {
    id: 'lucky_find',
    name: 'Lucky Find',
    summary: 'Instantly clears all jammed/Out-of-Ammo weapons (even Scarce!) on selected fighter for 0 AP.',
    targetMode: 'self',
  },
  combat_stimms: {
    id: 'combat_stimms',
    name: 'Frenzon Stimms',
    summary: 'Selected fighter gains +1 Move, +1 Strength, +1 Attack and ignores Pinning this round.',
    targetMode: 'self',
  },
  chain_activation: {
    id: 'chain_activation',
    name: 'Seize Momentum',
    summary: 'Immediately chains 1 extra Ready ally activation after this fighter finishes.',
    targetMode: 'self',
  },
  smoke_screen: {
    id: 'smoke_screen',
    name: 'Emergency Smoke',
    summary: 'Drops a 3D LOS-blocking Smoke Cloud directly on the selected fighter (0 AP).',
    targetMode: 'self',
  },
  iron_will: {
    id: 'iron_will',
    name: 'Never Say Die',
    summary: 'Heals +1 Wound on selected fighter and auto-passes your next Bottle Test.',
    targetMode: 'self',
  },
};

export const UNDERDOG_CARD_LIST: TacticsCard[] = Object.values(UNDERDOG_TACTICS_CARDS);

/** Active in-battle passive House rules for all 12 Necromunda factions */
export const HOUSE_ACTIVE_RULES: Record<
  HouseId,
  { name: string; battleEffect: string }
> = {
  escher: {
    name: 'Chem-Synth',
    battleEffect: 'Toxin weapons gain +1 to Wound; +1 Initiative bonus on Spring Up checks.',
  },
  goliath: {
    name: 'Gene-Smithed',
    battleEffect: 'Immune to Concussion AP loss and +1 Injury roll resilience against Out of Action.',
  },
  vansaar: {
    name: 'Archeotek Precision',
    battleEffect: 'Aim grants +2 Hit instead of +1, and +1 bonus on all Ammo reload checks.',
  },
  orlock: {
    name: 'Iron Discipline',
    battleEffect: '+2 resilience on Bottle Tests and Cool checks to resist Pinning.',
  },
  cawdor: {
    name: 'Articles of Faith',
    battleEffect: 'Blaze ignites on 3+ instead of 4+, and +1 Hit when within 2 tiles of an ally.',
  },
  delaque: {
    name: 'Shadow Stalkers',
    battleEffect: 'Enemies suffer an extra -1 Hit penalty when shooting Delaque fighters in Cover.',
  },
  enforcers: {
    name: 'Precinct Discipline',
    battleEffect: 'Concussion & Blast weapons gain +1 Hit; free Overwatch stance available to all officers.',
  },
  corpsegrinder: {
    name: 'Mask of the Butcher',
    battleEffect: '+1 Charge Attack, and enemies shooting within 4 tiles suffer -1 Hit dread penalty.',
  },
  nomads: {
    name: 'Ash Waste Survivalists',
    battleEffect: 'See cleanly through Smoke Clouds and gain +1 Armor Save while in Cover.',
  },
  squats: {
    name: 'Ancestral Grit',
    battleEffect: 'Immune to Knockback displacement and Rapid Fire extra hits trigger on 3+ instead of 4+.',
  },
  spyrers: {
    name: 'Hunting Rig Evolution',
    battleEffect: 'Regenerate +1 Wound on every Out-of-Action takedown and resist Pinning on 4+.',
  },
  genestealer: {
    name: 'Broodmind',
    battleEffect: '+1 Priority roll bonus and extended 4-tile Group Activation telepathic range.',
  },
};

/** Authentic default starting skills for Leaders, Champions, and Prospects per House */
export function getDefaultSkillsForRole(houseId: HouseId, role: FighterRole): SkillId[] {
  if (role === 'Leader') {
    switch (houseId) {
      case 'escher':
        return ['spring_up', 'combat_master'];
      case 'goliath':
        return ['nerves_of_steel', 'true_grit'];
      case 'vansaar':
        return ['fast_shot', 'overwatch'];
      case 'orlock':
        return ['nerves_of_steel', 'hip_shooting'];
      case 'cawdor':
        return ['nerves_of_steel', 'combat_master'];
      case 'delaque':
        return ['infiltrate', 'overwatch'];
      case 'enforcers':
        return ['overwatch', 'fast_shot'];
      case 'corpsegrinder':
        return ['combat_master', 'nerves_of_steel'];
      case 'nomads':
        return ['infiltrate', 'hip_shooting'];
      case 'squats':
        return ['true_grit', 'fast_shot'];
      case 'spyrers':
        return ['combat_master', 'spring_up'];
      case 'genestealer':
        return ['infiltrate', 'combat_master'];
    }
  }
  if (role === 'Champion') {
    switch (houseId) {
      case 'escher':
        return ['spring_up'];
      case 'goliath':
        return ['true_grit'];
      case 'vansaar':
        return ['fast_shot'];
      case 'orlock':
        return ['hip_shooting'];
      case 'cawdor':
        return ['nerves_of_steel'];
      case 'delaque':
        return ['overwatch'];
      case 'enforcers':
        return ['overwatch'];
      case 'corpsegrinder':
        return ['combat_master'];
      case 'nomads':
        return ['infiltrate'];
      case 'squats':
        return ['true_grit'];
      case 'spyrers':
        return ['hip_shooting'];
      case 'genestealer':
        return ['infiltrate'];
    }
  }
  if (role === 'Prospect') {
    return houseId === 'delaque' || houseId === 'nomads' || houseId === 'genestealer'
      ? ['infiltrate']
      : ['spring_up'];
  }
  if (role === 'Brute') {
    return ['true_grit', 'nerves_of_steel'];
  }
  return [];
}
