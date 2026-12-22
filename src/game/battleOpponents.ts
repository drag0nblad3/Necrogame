import { createDramatisFighter } from '../data/expansionContent';
import { CampaignPlayerGang, CampaignState, RivalGang } from '../types/game';
import { getActiveCampaignPlayer, getCampaignPlayers, getGangOwnedTerritoryIds } from './campaignLogic';
import { createSkirmishState } from './skirmishLogic';

type SkirmishParams = Parameters<typeof createSkirmishState>[0];

type EnemyGangParams = Required<Pick<SkirmishParams, 'enemyRoster' | 'enemyHouseId' | 'enemyGangName'>> &
  Pick<
    SkirmishParams,
    | 'enemyGangId'
    | 'enemyTerritoryBoons'
    | 'enemyGuildAlliance'
    | 'enemyChaosPatron'
    | 'enemyDarkRitualActive'
    | 'enemyVenatorLegacy'
    | 'enemyOutcastArchetype'
    | 'enemyDomeRunner'
    | 'enemyAmmoJack'
    | 'enemySlopper'
    | 'enemyAncestry'
    | 'enemyBloodFeast'
  >;

/** The other human gangs, starting with whoever plays next after the active player. */
export function getHumanOpponentsInTurnOrder(campaign: CampaignState): CampaignPlayerGang[] {
  const players = getCampaignPlayers(campaign);
  const activeIdx = players.findIndex((p) => p.id === getActiveCampaignPlayer(campaign).id);
  return [...players.slice(activeIdx + 1), ...players.slice(0, activeIdx)];
}

/**
 * The human gang defending a territory: the chosen opponent, else its human owner, else the next
 * player in turn order when the campaign has no AI rivals. Undefined means an AI rival defends.
 */
export function resolveHumanDefender(
  campaign: CampaignState,
  territoryOwnerId: string | null,
  chosenDefenderId?: string | null
): CampaignPlayerGang | undefined {
  const opponents = getHumanOpponentsInTurnOrder(campaign);
  const defender = opponents.find((p) => p.id === (chosenDefenderId || territoryOwnerId));
  if (defender) return defender;
  return campaign.rivals.length === 0 ? opponents[0] : undefined;
}

export function getHumanEnemyParams(campaign: CampaignState, gang: CampaignPlayerGang): EnemyGangParams {
  return {
    enemyGangId: gang.id,
    enemyRoster: gang.hiredDramatis
      ? [...gang.roster, createDramatisFighter(gang.hiredDramatis)]
      : gang.roster,
    enemyHouseId: gang.houseId,
    enemyGangName: gang.name,
    enemyTerritoryBoons: getGangOwnedTerritoryIds(campaign, gang.id),
    enemyGuildAlliance:
      gang.guildAlliance && !gang.guildAlliance.brokePact ? gang.guildAlliance.guildId : null,
    enemyChaosPatron: gang.chaosPatron ?? null,
    enemyDarkRitualActive: Boolean(gang.darkRitualActive),
    enemyVenatorLegacy: gang.venatorLegacy ?? null,
    enemyOutcastArchetype: gang.outcastArchetype ?? null,
    enemyDomeRunner: gang.hangersOn?.includes('dome_runner'),
    enemyAmmoJack: gang.hangersOn?.includes('ammo_jack'),
    enemySlopper: gang.hangersOn?.includes('slopper'),
    enemyAncestry: gang.squatAncestry,
    enemyBloodFeast: gang.bloodFeastReady,
  };
}

/** AI gangs never pick a specialisation, so they use the same defaults as a newly created gang. */
export function getAiEnemyParams(
  campaign: CampaignState,
  gang: Pick<RivalGang, 'id' | 'name' | 'houseId' | 'fighters'>
): EnemyGangParams {
  return {
    enemyGangId: gang.id,
    enemyRoster: gang.fighters,
    enemyHouseId: gang.houseId,
    enemyGangName: gang.name,
    enemyTerritoryBoons: getGangOwnedTerritoryIds(campaign, gang.id),
    enemyAncestry: gang.houseId === 'squats' ? 'vartijan' : undefined,
    enemyChaosPatron: gang.houseId === 'chaos_helot' ? 'khorne' : null,
    enemyVenatorLegacy: gang.houseId === 'venators' ? 'orlock' : null,
    enemyOutcastArchetype:
      gang.houseId === 'outcasts'
        ? gang.fighters.find((f) => f.role === 'Leader')?.outcastArchetype || 'survivor'
        : null,
  };
}
