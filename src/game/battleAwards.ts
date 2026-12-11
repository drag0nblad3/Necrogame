import {
  BattleAward,
  FighterBattleStats,
  SkirmishFighter,
  SkirmishState,
} from '../types/game';

export function createEmptyBattleStats(): FighterBattleStats {
  return {
    shotsFired: 0,
    shotsHit: 0,
    meleeSwings: 0,
    meleeHits: 0,
    woundsDealt: 0,
    rangedWounds: 0,
    meleeWounds: 0,
    kills: 0,
    meleeKills: 0,
    savesMade: 0,
    barrelsDetonated: 0,
    objectivesSecured: 0,
    damageTaken: 0,
  };
}

export function getFighterStats(f: SkirmishFighter): FighterBattleStats {
  return f.battleStats || createEmptyBattleStats();
}

export function computeFighterImpactScore(f: SkirmishFighter): number {
  const s = getFighterStats(f);
  const kills = Math.max(f.killsThisBattle, s.kills);
  return (
    kills * 36 +
    s.woundsDealt * 14 +
    s.objectivesSecured * 24 +
    s.barrelsDetonated * 18 +
    s.savesMade * 6 +
    s.shotsHit * 3 +
    s.meleeHits * 4 +
    (f.condition !== 'out_of_action' ? 6 : 0)
  );
}

/**
 * Computes earned Post-Battle MVP & Tactical Awards from a completed SkirmishState.
 * Only awards genuinely earned honors (never fabricates zero-stat awards).
 */
export function computeBattleAwards(state: SkirmishState): BattleAward[] {
  const fighters = state.fighters;
  if (fighters.length === 0) return [];

  const awards: BattleAward[] = [];

  // 1. Battle MVP — highest composite battlefield impact
  let mvpFighter: SkirmishFighter | null = null;
  let mvpScore = 0;
  for (const f of fighters) {
    const score = computeFighterImpactScore(f);
    if (score > mvpScore) {
      mvpScore = score;
      mvpFighter = f;
    }
  }
  if (mvpFighter && mvpScore >= 14) {
    const s = getFighterStats(mvpFighter);
    const kills = Math.max(mvpFighter.killsThisBattle, s.kills);
    const parts: string[] = [];
    if (kills > 0) parts.push(`${kills} OOA`);
    if (s.woundsDealt > 0) parts.push(`${s.woundsDealt} W dealt`);
    if (s.objectivesSecured > 0) parts.push(`${s.objectivesSecured} obj`);
    if (s.barrelsDetonated > 0) parts.push(`${s.barrelsDetonated} barrel`);
    if (parts.length === 0 && s.savesMade > 0) parts.push(`${s.savesMade} saves`);
    if (parts.length === 0) parts.push(`${s.shotsHit + s.meleeHits} hits`);
    awards.push({
      id: 'mvp',
      title: 'Battle MVP',
      fighterId: mvpFighter.id,
      sourceFighterId: mvpFighter.sourceFighterId,
      fighterName: mvpFighter.name,
      team: mvpFighter.team,
      houseId: mvpFighter.houseId,
      statLine: parts.slice(0, 3).join(' · '),
    });
  }

  // 2. Deadeye — top marksman by ranged wounds + accuracy
  let deadeye: SkirmishFighter | null = null;
  let deadeyeScore = 0;
  for (const f of fighters) {
    const s = getFighterStats(f);
    if (s.shotsHit < 1 && s.rangedWounds < 1) continue;
    const acc = s.shotsFired > 0 ? s.shotsHit / s.shotsFired : 0;
    const sc = s.rangedWounds * 18 + s.shotsHit * 7 + Math.round(acc * 16);
    if (sc > deadeyeScore) {
      deadeyeScore = sc;
      deadeye = f;
    }
  }
  if (deadeye) {
    const s = getFighterStats(deadeye);
    const pct = s.shotsFired > 0 ? Math.round((s.shotsHit / s.shotsFired) * 100) : 100;
    awards.push({
      id: 'deadeye',
      title: 'Deadeye',
      fighterId: deadeye.id,
      sourceFighterId: deadeye.sourceFighterId,
      fighterName: deadeye.name,
      team: deadeye.team,
      houseId: deadeye.houseId,
      statLine: `${s.shotsHit}/${Math.max(s.shotsFired, s.shotsHit)} hits (${pct}%) · ${s.rangedWounds}W`,
    });
  }

  // 3. Butcher — top close-combat killer / brawler
  let butcher: SkirmishFighter | null = null;
  let butcherScore = 0;
  for (const f of fighters) {
    const s = getFighterStats(f);
    if (s.meleeKills < 1 && s.meleeWounds < 1) continue;
    const sc = s.meleeKills * 30 + s.meleeWounds * 14 + s.meleeHits * 3;
    if (sc > butcherScore) {
      butcherScore = sc;
      butcher = f;
    }
  }
  if (butcher) {
    const s = getFighterStats(butcher);
    awards.push({
      id: 'butcher',
      title: 'Butcher',
      fighterId: butcher.id,
      sourceFighterId: butcher.sourceFighterId,
      fighterName: butcher.name,
      team: butcher.team,
      houseId: butcher.houseId,
      statLine:
        s.meleeKills > 0
          ? `${s.meleeKills} melee OOA · ${s.meleeWounds}W`
          : `${s.meleeWounds} melee W · ${s.meleeHits} hits`,
    });
  }

  // 4. Ironclad — weathered the heaviest fire / armor saves while staying in the fight
  let ironclad: SkirmishFighter | null = null;
  let ironcladScore = 0;
  for (const f of fighters) {
    const s = getFighterStats(f);
    if (s.savesMade < 2 && !(s.savesMade >= 1 && f.condition !== 'out_of_action' && s.damageTaken >= 1)) {
      continue;
    }
    const sc = s.savesMade * 16 + (f.condition !== 'out_of_action' ? 12 : 0) + s.damageTaken * 5;
    if (sc > ironcladScore) {
      ironcladScore = sc;
      ironclad = f;
    }
  }
  if (ironclad) {
    const s = getFighterStats(ironclad);
    awards.push({
      id: 'ironclad',
      title: 'Ironclad',
      fighterId: ironclad.id,
      sourceFighterId: ironclad.sourceFighterId,
      fighterName: ironclad.name,
      team: ironclad.team,
      houseId: ironclad.houseId,
      statLine: `${s.savesMade} armor save${s.savesMade === 1 ? '' : 's'}${
        ironclad.condition !== 'out_of_action' ? ' · Survived' : ''
      }`,
    });
  }

  // 5. Demolitionist — blew up promethium barrels
  let demo: SkirmishFighter | null = null;
  let demoScore = 0;
  for (const f of fighters) {
    const s = getFighterStats(f);
    if (s.barrelsDetonated > demoScore) {
      demoScore = s.barrelsDetonated;
      demo = f;
    }
  }
  if (demo && demoScore > 0) {
    awards.push({
      id: 'demolitionist',
      title: 'Demolitionist',
      fighterId: demo.id,
      sourceFighterId: demo.sourceFighterId,
      fighterName: demo.name,
      team: demo.team,
      houseId: demo.houseId,
      statLine: `${demoScore} promethium barrel${demoScore === 1 ? '' : 's'} detonated`,
    });
  }

  // 6. Scavenger — secured mission objectives / loot caskets
  let scav: SkirmishFighter | null = null;
  let scavScore = 0;
  for (const f of fighters) {
    const s = getFighterStats(f);
    if (s.objectivesSecured > scavScore) {
      scavScore = s.objectivesSecured;
      scav = f;
    }
  }
  if (scav && scavScore > 0) {
    awards.push({
      id: 'scavenger',
      title: 'Scavenger',
      fighterId: scav.id,
      sourceFighterId: scav.sourceFighterId,
      fighterName: scav.name,
      team: scav.team,
      houseId: scav.houseId,
      statLine: `${scavScore} objective${scavScore === 1 ? '' : 's'} secured`,
    });
  }

  return awards.slice(0, 4);
}
