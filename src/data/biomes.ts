import {
  LandmarkType,
  LayoutArchetypeId,
  SectorBiomeId,
  Territory,
} from '../types/game';

export interface SectorBiomeProfile {
  id: SectorBiomeId;
  name: string;
  shortName: string;
  description: string;
  swatchHex: string;
  fogColor: number;
  keyLightColor: number;
  hemiSkyColor: number;
  hemiGroundColor: number;
  sumpColor: number;
  accentColor: number;
  floorTint: number;
  bulkheadTint: number;
  gantryTint: number;
  grimeHex: [number, number, number]; // Normalized RGB 0..1 for miniature boot dust/grime
  defaultLandmark: LandmarkType;
  signTop: string;
  signBottom: string;
}

export const SECTOR_BIOMES: Record<SectorBiomeId, SectorBiomeProfile> = {
  slag_foundry: {
    id: 'slag_foundry',
    name: 'Slag Foundry',
    shortName: 'Foundry',
    description: 'Molten furnace channels, soot-black iron decks, and glowing ember heat vents.',
    swatchHex: '#ea580c',
    fogColor: 0x160e0b,
    keyLightColor: 0xff8c3a,
    hemiSkyColor: 0x4b332a,
    hemiGroundColor: 0x1b0e08,
    sumpColor: 0xff4d0a,
    accentColor: 0xff7a1a,
    floorTint: 0x9e8c82,
    bulkheadTint: 0x9b8679,
    gantryTint: 0xa68978,
    grimeHex: [0.34, 0.19, 0.11],
    defaultLandmark: 'plasma_reactor',
    signTop: 'FURNACE 9',
    signBottom: 'MOLTEN SLAG',
  },
  sump_docks: {
    id: 'sump_docks',
    name: 'Sump Docks',
    shortName: 'Sump Docks',
    description: 'Acid-green sludge canals, oxidized iron piers, cargo bollards, and cargo cranes.',
    swatchHex: '#10b981',
    fogColor: 0x0b1516,
    keyLightColor: 0xb9e3c6,
    hemiSkyColor: 0x2a4b4f,
    hemiGroundColor: 0x0a1a15,
    sumpColor: 0x39ff14,
    accentColor: 0x10b981,
    floorTint: 0x8ea4a0,
    bulkheadTint: 0x819896,
    gantryTint: 0x96aaa5,
    grimeHex: [0.16, 0.30, 0.20],
    defaultLandmark: 'cargo_crane',
    signTop: 'BERTH 19',
    signBottom: 'TOXIC SUMP',
  },
  underhive_bazaar: {
    id: 'underhive_bazaar',
    name: 'Underhive Bazaar',
    shortName: 'Bazaar',
    description: 'Corrugated hab-shacks, sodium market lanterns, strung tarps, and salvaged stalls.',
    swatchHex: '#d97706',
    fogColor: 0x15110e,
    keyLightColor: 0xffc069,
    hemiSkyColor: 0x524131,
    hemiGroundColor: 0x1a130e,
    sumpColor: 0xc28a1d,
    accentColor: 0xf59e0b,
    floorTint: 0xb09f8d,
    bulkheadTint: 0xb0957d,
    gantryTint: 0xbfa890,
    grimeHex: [0.36, 0.28, 0.19],
    defaultLandmark: 'watchtower',
    signTop: 'RUST MARKET',
    signBottom: 'GUILD TOLL',
  },
  fungal_warren: {
    id: 'fungal_warren',
    name: 'Fungal Warren',
    shortName: 'Fungal',
    description: 'Collapsed damp ferrocrete, bioluminescent spore caps, and eerie abyssal mist.',
    swatchHex: '#06b6d4',
    fogColor: 0x0a1219,
    keyLightColor: 0x8be2d8,
    hemiSkyColor: 0x264458,
    hemiGroundColor: 0x0b141d,
    sumpColor: 0x14d8c4,
    accentColor: 0x22d3ee,
    floorTint: 0x7d9299,
    bulkheadTint: 0x738694,
    gantryTint: 0x829ba1,
    grimeHex: [0.13, 0.27, 0.30],
    defaultLandmark: 'fungal_monolith',
    signTop: 'BADZONE 03',
    signBottom: 'SPORE ALERT',
  },
  promethium_refinery: {
    id: 'promethium_refinery',
    name: 'Promethium Refinery',
    shortName: 'Refinery',
    description: 'Pressurized fuel silos, overhead conduit manifolds, and volatile hazard decks.',
    swatchHex: '#eab308',
    fogColor: 0x121210,
    keyLightColor: 0xffcc70,
    hemiSkyColor: 0x454337,
    hemiGroundColor: 0x181510,
    sumpColor: 0xf59e0b,
    accentColor: 0xeab308,
    floorTint: 0xa6a090,
    bulkheadTint: 0x999282,
    gantryTint: 0xb2aa96,
    grimeHex: [0.27, 0.22, 0.14],
    defaultLandmark: 'plasma_reactor',
    signTop: 'PROMETHIUM',
    signBottom: 'NO OPEN FLAME',
  },
  archeotech_vault: {
    id: 'archeotech_vault',
    name: 'Archeotech Vault',
    shortName: 'Vault',
    description: 'Gothic ribbed vault walls, cold lumen strips, and glowing floor data conduits.',
    swatchHex: '#60a5fa',
    fogColor: 0x0c101a,
    keyLightColor: 0xaecff2,
    hemiSkyColor: 0x334766,
    hemiGroundColor: 0x0d121f,
    sumpColor: 0x38bdf8,
    accentColor: 0x60a5fa,
    floorTint: 0x8d9db5,
    bulkheadTint: 0x8293ae,
    gantryTint: 0x9cb0cc,
    grimeHex: [0.16, 0.20, 0.28],
    defaultLandmark: 'plasma_reactor',
    signTop: 'VAULT 01',
    signBottom: 'ARCHEOTECH',
  },
};

export const SECTOR_BIOME_LIST: SectorBiomeProfile[] = Object.values(SECTOR_BIOMES);

export interface LayoutArchetypeProfile {
  id: LayoutArchetypeId;
  name: string;
  shortName: string;
  summary: string;
}

export const LAYOUT_ARCHETYPES: Record<LayoutArchetypeId, LayoutArchetypeProfile> = {
  standard: {
    id: 'standard',
    name: 'Balanced Sector',
    shortName: 'Balanced',
    summary: 'Classic dense cover pockets, mid-board bulkheads, and linked catwalks.',
  },
  bridge_choke: {
    id: 'bridge_choke',
    name: 'Bridge Choke',
    shortName: 'Bridge Choke',
    summary: 'Central hazard canal split by reinforced crossings and flank sky-bridges.',
  },
  vertical_spire: {
    id: 'vertical_spire',
    name: 'Vertical Spire',
    shortName: 'Vertical Spire',
    summary: 'Multi-tier central ziggurat rising to Level 2 sniper decks and skywalks.',
  },
  courtyard_plaza: {
    id: 'courtyard_plaza',
    name: 'Courtyard Plaza',
    shortName: 'Courtyard',
    summary: 'Fortified perimeter bastions overlooking a landmark-anchored inner plaza.',
  },
};

export const LAYOUT_ARCHETYPE_LIST: LayoutArchetypeProfile[] = Object.values(LAYOUT_ARCHETYPES);

export const LANDMARK_LABELS: Record<LandmarkType, string> = {
  plasma_reactor: 'Plasma Reactor Core',
  cargo_crane: 'Overhead Sump Crane',
  watchtower: 'Salvage Hab-Watchtower',
  fungal_monolith: 'Bioluminescent Spore-Tree',
  sump_sluice_bridge: 'Reinforced Sluice Bridge',
};

const TERRITORY_BIOME_FALLBACK: Record<
  string,
  { biomeId: SectorBiomeId; layoutArchetype: LayoutArchetypeId }
> = {
  // Dominion
  settlement_alpha: { biomeId: 'underhive_bazaar', layoutArchetype: 'courtyard_plaza' },
  drinking_hole: { biomeId: 'underhive_bazaar', layoutArchetype: 'standard' },
  tunnels: { biomeId: 'archeotech_vault', layoutArchetype: 'standard' },
  sump_crossing: { biomeId: 'sump_docks', layoutArchetype: 'bridge_choke' },
  chem_pit: { biomeId: 'promethium_refinery', layoutArchetype: 'standard' },
  guilder_toll: { biomeId: 'underhive_bazaar', layoutArchetype: 'courtyard_plaza' },
  promethium_cache: { biomeId: 'promethium_refinery', layoutArchetype: 'vertical_spire' },
  mine_workings: { biomeId: 'slag_foundry', layoutArchetype: 'standard' },
  rogue_doc: { biomeId: 'fungal_warren', layoutArchetype: 'standard' },
  archeotech_device: { biomeId: 'archeotech_vault', layoutArchetype: 'courtyard_plaza' },
  slag_furnace: { biomeId: 'slag_foundry', layoutArchetype: 'vertical_spire' },
  spire_access: { biomeId: 'archeotech_vault', layoutArchetype: 'vertical_spire' },
  smugglers_den: { biomeId: 'underhive_bazaar', layoutArchetype: 'standard' },
  corpse_silos: { biomeId: 'fungal_warren', layoutArchetype: 'standard' },
  rad_docks: { biomeId: 'sump_docks', layoutArchetype: 'bridge_choke' },
  basilica_dome: { biomeId: 'archeotech_vault', layoutArchetype: 'courtyard_plaza' },
  // Law & Misrule
  racket_home_fence: { biomeId: 'underhive_bazaar', layoutArchetype: 'courtyard_plaza' },
  racket_whisper_broker: { biomeId: 'underhive_bazaar', layoutArchetype: 'standard' },
  racket_wildsnake_still: { biomeId: 'promethium_refinery', layoutArchetype: 'standard' },
  racket_gun_runners: { biomeId: 'sump_docks', layoutArchetype: 'bridge_choke' },
  racket_ghast_harvest: { biomeId: 'fungal_warren', layoutArchetype: 'standard' },
  racket_corpse_smuggling: { biomeId: 'underhive_bazaar', layoutArchetype: 'courtyard_plaza' },
  racket_fighting_pits: { biomeId: 'slag_foundry', layoutArchetype: 'courtyard_plaza' },
  racket_narco_labs: { biomeId: 'promethium_refinery', layoutArchetype: 'standard' },
  racket_slave_market: { biomeId: 'sump_docks', layoutArchetype: 'bridge_choke' },
  racket_xenos_auction: { biomeId: 'archeotech_vault', layoutArchetype: 'standard' },
  racket_precinct_bribes: { biomeId: 'archeotech_vault', layoutArchetype: 'vertical_spire' },
  racket_syndicate_vault: { biomeId: 'slag_foundry', layoutArchetype: 'vertical_spire' },
  // Underhells
  uh_breach_camp: { biomeId: 'underhive_bazaar', layoutArchetype: 'standard' },
  uh_collapsed_conduit: { biomeId: 'archeotech_vault', layoutArchetype: 'standard' },
  uh_rad_cistern: { biomeId: 'sump_docks', layoutArchetype: 'bridge_choke' },
  uh_ferryman_post: { biomeId: 'sump_docks', layoutArchetype: 'bridge_choke' },
  uh_spore_vents: { biomeId: 'fungal_warren', layoutArchetype: 'standard' },
  uh_cryo_morgue: { biomeId: 'archeotech_vault', layoutArchetype: 'courtyard_plaza' },
  uh_bone_chasm: { biomeId: 'slag_foundry', layoutArchetype: 'bridge_choke' },
  uh_data_relays: { biomeId: 'archeotech_vault', layoutArchetype: 'vertical_spire' },
  uh_brood_catacombs: { biomeId: 'fungal_warren', layoutArchetype: 'standard' },
  uh_biolab_ruins: { biomeId: 'fungal_warren', layoutArchetype: 'courtyard_plaza' },
  uh_reactor_shaft: { biomeId: 'slag_foundry', layoutArchetype: 'vertical_spire' },
  uh_secundan_vault: { biomeId: 'archeotech_vault', layoutArchetype: 'vertical_spire' },
};

export function resolveTerritoryBiome(territory: Pick<Territory, 'id' | 'arenaId' | 'biomeId' | 'layoutArchetype'>): {
  biomeId: SectorBiomeId;
  layoutArchetype: LayoutArchetypeId;
} {
  const mapped = TERRITORY_BIOME_FALLBACK[territory.id];
  const fallbackBiome: SectorBiomeId =
    territory.arenaId === 'slag_foundry'
      ? 'slag_foundry'
      : territory.arenaId === 'sump_crossing'
      ? 'sump_docks'
      : territory.arenaId === 'zone_mortalis'
      ? 'archeotech_vault'
      : 'promethium_refinery';

  return {
    biomeId: territory.biomeId ?? mapped?.biomeId ?? fallbackBiome,
    layoutArchetype: territory.layoutArchetype ?? mapped?.layoutArchetype ?? 'standard',
  };
}

export function getBiomeProfile(biomeId?: SectorBiomeId): SectorBiomeProfile {
  return SECTOR_BIOMES[biomeId ?? 'promethium_refinery'] ?? SECTOR_BIOMES.promethium_refinery;
}
