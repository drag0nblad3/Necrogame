import { useState } from 'react';
import {
  Award,
  Coins,
  Crosshair,
  Flame,
  HeartPulse,
  Package,
  Shield,
  ShieldAlert,
  Skull,
  Swords,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { HOUSES } from '../data/houses';
import { BattleAwardId, PostBattleGangSummary, PostBattleReport } from '../types/game';
import { HouseCrest } from './HouseCrest';

function AwardIcon({ id }: { id: BattleAwardId }) {
  switch (id) {
    case 'mvp':
      return <Trophy className="w-4 h-4 text-[#e89b2d] shrink-0" />;
    case 'deadeye':
      return <Crosshair className="w-4 h-4 text-[#38bdf8] shrink-0" />;
    case 'butcher':
      return <Swords className="w-4 h-4 text-[#f87171] shrink-0" />;
    case 'ironclad':
      return <Shield className="w-4 h-4 text-[#93c5fd] shrink-0" />;
    case 'demolitionist':
      return <Flame className="w-4 h-4 text-[#fb923c] shrink-0" />;
    case 'scavenger':
      return <Package className="w-4 h-4 text-[#4ade80] shrink-0" />;
  }
}

interface PostBattleModalProps {
  report: PostBattleReport;
  credits?: number;
  readyOfficerCount?: number;
  onPayMedicalEscort?: (fighterId: string) => void;
  onContinue: () => void;
}

function GangSummarySection({
  summary,
  stabilizedIds,
  credits,
  readyOfficerCount,
  onPayMedicalEscort,
}: {
  summary: PostBattleGangSummary;
  stabilizedIds: Set<string>;
  credits?: number;
  readyOfficerCount?: number;
  onPayMedicalEscort?: (fighterId: string) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <HouseCrest houseId={summary.houseId} size={30} className="shrink-0" />
          <div className="min-w-0">
            <div className="font-display text-sm font-bold text-white truncate">
              {summary.gangName}{' '}
              <span className={summary.won ? 'text-[#e89b2d]' : 'text-[#94a3b8]'}>
                ({summary.won ? 'Winner' : 'Defender'})
              </span>
            </div>
            <div className="text-[11px] font-mono-tabular text-[#8c9baa]">
              {HOUSES[summary.houseId].shortName} · +{summary.creditsEarned} Cr · Rep{' '}
              {summary.reputationDelta >= 0 ? `+${summary.reputationDelta}` : summary.reputationDelta}
            </div>
          </div>
        </div>
      </div>

      {summary.promotedLeaderName && (
        <div className="px-3 py-2 rounded-lg bg-[#1a1813] border border-[#b45309] text-xs text-[#fde68a]">
          <span className="font-semibold text-white">Leader Succession:</span> {summary.promotedLeaderName} stepped up to lead the gang!
        </div>
      )}
      {summary.enemyCapturedName && (
        <div className="px-3 py-2 rounded-lg bg-[#121e2b] border border-[#2563eb] text-xs text-[#bae6fd]">
          <span className="font-semibold text-white">Enemy Captive Taken:</span> {summary.enemyCapturedName} was dragged to Detention — sell to the Guilders from the Campaign Hub!
        </div>
      )}
      {summary.capturedFighterName && (
        <div className="px-3 py-2 rounded-lg bg-[#241417] border border-[#7f1d1d] text-xs text-[#fca5a5]">
          <span className="font-semibold text-white">Captured!</span> {summary.capturedFighterName} was taken prisoner — pay ransom or launch a Rescue Raid from the Campaign Hub.
        </div>
      )}
      {summary.rescuedFighterName && (
        <div className="px-3 py-2 rounded-lg bg-[#10261b] border border-[#166534] text-xs text-[#86efac]">
          <span className="font-semibold text-white">Rescued!</span> {summary.rescuedFighterName} returned safely to your active roster.
        </div>
      )}
      {summary.subPlotSummary && (
        <div className="px-3 py-2 rounded-lg bg-[#161c24] border border-[#2f3c4c] text-xs text-[#fde68a]">
          {summary.subPlotSummary}
        </div>
      )}
      {summary.guildTestSummary && (
        <div className="px-3 py-2 rounded-lg bg-[#121e2b] border border-[#1e3a5f] text-xs text-[#bae6fd]">
          {summary.guildTestSummary}
        </div>
      )}
      {summary.factionNote && (
        <div className="px-3 py-2 rounded-lg bg-[#1b1724] border border-[#3b2e52] text-xs text-[#ddd6fe]">
          {summary.factionNote}
        </div>
      )}

      <div className="divide-y divide-[#232c36] rounded-xl bg-[#161c24] border border-[#252f3b]">
        {summary.fighterReports.map((fr) => {
          const stabilized = stabilizedIds.has(fr.fighterId);
          const medCost = fr.medicalCost ?? 25;
          const hasOfficerSlot = readyOfficerCount === undefined || readyOfficerCount > 0;
          const canPay = (credits === undefined || credits >= medCost) && hasOfficerSlot;
          return (
            <div key={fr.fighterId} className="px-4 py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-white truncate">{fr.name}</div>
                {fr.died ? (
                  <div className="text-xs text-[#f87171] mt-0.5 flex items-center gap-1">
                    <Skull className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      [D66 66] Memorable Death — Slain in action; weapons salvaged to Stash.
                    </span>
                  </div>
                ) : fr.criticalInjury && !stabilized ? (
                  <div className="text-xs text-[#fbbf24] mt-0.5 flex flex-wrap items-center gap-2">
                    <span className="flex items-center gap-1">
                      <HeartPulse className="w-3.5 h-3.5 shrink-0 text-[#ef4444]" />
                      <span>
                        [D66 {fr.injuryRolled?.d66Roll || '64–65'}] Critical Injury — Requires Medical Escort to survive!
                      </span>
                    </span>
                    {onPayMedicalEscort && (
                      <button
                        disabled={!canPay}
                        onClick={() => onPayMedicalEscort(fr.fighterId)}
                        className="px-2.5 py-1 rounded bg-[#e89b2d] hover:bg-[#f2a93f] disabled:opacity-40 text-[#0e1114] text-[11px] font-bold"
                      >
                        {!hasOfficerSlot ? 'Needs Ready Officer' : `Pay Medical Escort (${medCost} Cr)`}
                      </button>
                    )}
                  </div>
                ) : fr.criticalInjury && stabilized ? (
                  <div className="text-xs text-[#4ade80] mt-0.5">
                    Stabilized via Medical Escort — moved to Recovery
                  </div>
                ) : fr.recoveredFromPrior ? (
                  <div className="text-xs text-[#4ade80] mt-0.5">
                    Returned from Recovery — Ready for next skirmish
                  </div>
                ) : fr.injuryRolled ? (
                  <div className="text-xs text-[#f87171] mt-0.5 flex items-center gap-1">
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {fr.injuryRolled.d66Roll ? `[D66 ${fr.injuryRolled.d66Roll}] ` : ''}
                      {fr.injuryRolled.name}: {fr.injuryRolled.effect}
                    </span>
                  </div>
                ) : (
                  <div className="text-xs text-[#8c9baa] mt-0.5">
                    Unscathed
                    {fr.kills > 0
                      ? ` · ${fr.kills} Out of Action takedown${fr.kills > 1 ? 's' : ''}`
                      : ''}
                  </div>
                )}
              </div>
              <div className="font-mono-tabular text-xs font-semibold text-[#e89b2d] whitespace-nowrap shrink-0">
                +{fr.xpGained} XP
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function PostBattleModal({
  report,
  credits,
  readyOfficerCount,
  onPayMedicalEscort,
  onContinue,
}: PostBattleModalProps) {
  const [stabilizedIds, setStabilizedIds] = useState<Set<string>>(() => new Set());
  const isWin = report.outcome === 'victory';
  const isDualHuman = Boolean(report.attackerSummary && report.defenderSummary);

  const handlePayMedicalEscort = (fighterId: string) => {
    if (!onPayMedicalEscort) return;
    onPayMedicalEscort(fighterId);
    setStabilizedIds((prev) => {
      const next = new Set(prev);
      next.add(fighterId);
      return next;
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/85 p-0 sm:p-4">
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-[#12171d] border border-[#2a3440] sm:rounded-2xl rounded-t-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#232c36]">
          <div className="text-xs font-mono-tabular text-[#94a3b8]">
            Post-Battle Sequence · {report.territoryName}
          </div>
          <h2
            className={`font-display text-2xl font-bold mt-1 ${
              isDualHuman || isWin ? 'text-[#e89b2d]' : 'text-[#f87171]'
            }`}
          >
            {isDualHuman
              ? `${report.winnerName || 'Victor'} Claimed Victory`
              : isWin
              ? 'Sector Secured'
              : 'Gang Forced Back'}
          </h2>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Summary Strip */}
          {!isDualHuman ? (
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-[#161c24] border border-[#252f3b]">
                <div className="flex items-center gap-1.5 text-xs text-[#94a3b8]">
                  <Coins className="w-3.5 h-3.5 text-[#e89b2d]" />
                  <span>Income</span>
                </div>
                <div className="font-mono-tabular text-xl font-bold text-white mt-1">
                  +{report.creditsEarned} Cr
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#161c24] border border-[#252f3b]">
                <div className="flex items-center gap-1.5 text-xs text-[#94a3b8]">
                  <TrendingUp className="w-3.5 h-3.5 text-[#38bdf8]" />
                  <span>Reputation</span>
                </div>
                <div className="font-mono-tabular text-xl font-bold text-white mt-1">
                  {report.reputationDelta >= 0 ? `+${report.reputationDelta}` : report.reputationDelta}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#161c24] border border-[#252f3b]">
                <div className="flex items-center gap-1.5 text-xs text-[#94a3b8]">
                  <Award className="w-3.5 h-3.5 text-[#4ade80]" />
                  <span>Turf</span>
                </div>
                <div className="text-sm font-semibold text-white mt-1.5">
                  {report.territoryClaimed ? 'Territory Claimed' : isWin ? 'Held' : 'Unclaimed'}
                </div>
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-[#161c24] border border-[#252f3b] flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-[#cbd5e1]">
                <Award className="w-4 h-4 text-[#e89b2d] shrink-0" />
                <span>
                  {report.territoryClaimed
                    ? `${report.claimedByName} claimed ${report.territoryName}.`
                    : `${report.winnerName} defended ${report.territoryName}.`}
                </span>
              </div>
              <span className="font-mono-tabular text-[#8c9baa] whitespace-nowrap">
                Hot-Seat Resolved
              </span>
            </div>
          )}

          {/* Post-Battle MVP Awards */}
          {report.awards && report.awards.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[#94a3b8]">Battle Honours</h3>
                <span className="text-[11px] font-mono-tabular text-[#7c8c9e]">
                  Honours only: awards give no XP
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {report.awards.map((award) => (
                  <div
                    key={`${award.id}-${award.fighterId}`}
                    className={`p-3 rounded-xl border flex items-center gap-3 ${
                      award.id === 'mvp'
                        ? 'bg-[#1a1813] border-[#6b4f1d]'
                        : 'bg-[#161c24] border-[#252f3b]'
                    }`}
                  >
                    <HouseCrest houseId={award.houseId} size={28} className="shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <AwardIcon id={award.id} />
                        <span
                          className={`text-xs font-bold truncate ${
                            award.id === 'mvp' ? 'text-[#e89b2d]' : 'text-[#e2e8f0]'
                          }`}
                        >
                          {award.title}
                        </span>
                      </div>
                      <div className="text-sm font-semibold text-white truncate mt-0.5">
                        {award.fighterName}
                      </div>
                      <div className="text-[11px] font-mono-tabular text-[#8c9baa] truncate">
                        {award.statLine}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Fighter Rivalries & Settled Grudges */}
          {((report.settledRivalries && report.settledRivalries.length > 0) ||
            (report.newRivalries && report.newRivalries.length > 0)) && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[#94a3b8]">Vendettas & Blood Feuds</h3>
                <span className="text-[11px] font-mono-tabular text-[#7c8c9e]">
                  Hatred: Re-roll 1s vs Nemesis · +1 XP Takedown
                </span>
              </div>
              <div className="space-y-1.5">
                {report.settledRivalries?.map((riv) => (
                  <div
                    key={riv.id}
                    className="px-3.5 py-2.5 rounded-xl bg-[#102119] border border-[#1d5e3a] flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Swords className="w-3.5 h-3.5 text-[#4ade80] shrink-0" />
                      <div className="min-w-0">
                        <span className="font-semibold text-[#4ade80]">Grudge Settled · </span>
                        <span className="text-white font-semibold">{riv.settledByName || riv.victimName}</span>
                        <span className="text-[#cbd5e1]"> avenged {riv.victimName} against </span>
                        <span className="text-white font-semibold">{riv.aggressorName}</span>
                      </div>
                    </div>
                    <span className="font-mono-tabular text-[11px] text-[#4ade80] shrink-0">
                      +1 XP
                    </span>
                  </div>
                ))}
                {report.newRivalries?.map((riv) => (
                  <div
                    key={riv.id}
                    className="px-3.5 py-2.5 rounded-xl bg-[#221216] border border-[#6e212b] flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Flame className="w-3.5 h-3.5 text-[#f87171] shrink-0" />
                      <div className="min-w-0">
                        <span className="font-semibold text-[#fca5a5]">Vendetta Forged · </span>
                        <span className="text-[#e2e8f0]">{riv.summary}</span>
                      </div>
                    </div>
                    <span className="font-mono-tabular text-[11px] text-[#f87171] shrink-0">
                      Active
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Fighter Kill Feed */}
          {report.killFeed && report.killFeed.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[#94a3b8]">Takedown Log</h3>
                <span className="text-[11px] font-mono-tabular text-[#7c8c9e]">
                  {report.killFeed.length} Out of Action
                </span>
              </div>
              <div className="divide-y divide-[#232c36] rounded-xl bg-[#161c24] border border-[#252f3b] max-h-44 overflow-y-auto">
                {report.killFeed.map((ev) => (
                  <div
                    key={ev.id}
                    className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono-tabular text-[11px] text-[#64748b] shrink-0">
                        R{ev.round}
                      </span>
                      <Skull className="w-3.5 h-3.5 text-[#f87171] shrink-0" />
                      <div className="truncate">
                        <span
                          className={`font-semibold ${
                            ev.killerTeam === 'player'
                              ? 'text-[#38bdf8]'
                              : ev.killerTeam === 'enemy'
                              ? 'text-[#f87171]'
                              : 'text-[#fb923c]'
                          }`}
                        >
                          {ev.killerName}
                        </span>
                        <span className="text-[#7c8c9e]"> downed </span>
                        <span
                          className={`font-semibold ${
                            ev.victimTeam === 'player' ? 'text-[#7dd3fc]' : 'text-[#fca5a5]'
                          }`}
                        >
                          {ev.victimName}
                        </span>
                      </div>
                    </div>
                    <span className="text-[11px] font-mono-tabular text-[#94a3b8] shrink-0">
                      {ev.weaponName}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Fighter XP & Lasting Injuries */}
          {isDualHuman && report.attackerSummary && report.defenderSummary ? (
            <div className="space-y-5">
              <GangSummarySection
                summary={report.attackerSummary}
                stabilizedIds={stabilizedIds}
              />
              <GangSummarySection
                summary={report.defenderSummary}
                stabilizedIds={stabilizedIds}
              />
            </div>
          ) : (
            <div className="space-y-3">
              {(report.promotedLeaderName || report.attackerSummary?.promotedLeaderName) && (
                <div className="px-3.5 py-2.5 rounded-xl bg-[#1a1813] border border-[#b45309] text-xs text-[#fde68a]">
                  <span className="font-semibold text-white">Leader Succession: </span>
                  {report.promotedLeaderName || report.attackerSummary?.promotedLeaderName} assumed command of the gang!
                </div>
              )}
              {(report.enemyCapturedName || report.attackerSummary?.enemyCapturedName) && (
                <div className="px-3.5 py-2.5 rounded-xl bg-[#121e2b] border border-[#2563eb] text-xs text-[#bae6fd]">
                  <span className="font-semibold text-white">Enemy Captive Taken: </span>
                  {report.enemyCapturedName || report.attackerSummary?.enemyCapturedName} is held in Detention — sell them to the Guilders in your Campaign Hub!
                </div>
              )}
              {report.attackerSummary?.capturedFighterName && (
                <div className="px-3.5 py-2.5 rounded-xl bg-[#241417] border border-[#7f1d1d] text-xs text-[#fca5a5]">
                  <span className="font-semibold text-white">Fighter Captured: </span>
                  {report.attackerSummary.capturedFighterName} was dragged into rival custody. Pay ransom (60 Cr) or launch a Rescue Raid from the Campaign Hub.
                </div>
              )}
              {report.attackerSummary?.rescuedFighterName && (
                <div className="px-3.5 py-2.5 rounded-xl bg-[#10261b] border border-[#166534] text-xs text-[#86efac]">
                  <span className="font-semibold text-white">Prisoner Freed: </span>
                  {report.attackerSummary.rescuedFighterName} has rejoined your active gang roster!
                </div>
              )}
              {report.subPlotSummary && (
                <div className="px-3.5 py-2.5 rounded-xl bg-[#1a1813] border border-[#6b4f1d] text-xs text-[#fde68a]">
                  {report.subPlotSummary}
                </div>
              )}
              {report.guildTestSummary && (
                <div className="px-3.5 py-2.5 rounded-xl bg-[#121e2b] border border-[#1e3a5f] text-xs text-[#bae6fd]">
                  {report.guildTestSummary}
                </div>
              )}
              {report.factionNote && (
                <div className="px-3.5 py-2.5 rounded-xl bg-[#1b1724] border border-[#3b2e52] text-xs text-[#ddd6fe]">
                  {report.factionNote}
                </div>
              )}
              <h3 className="text-xs font-semibold text-[#94a3b8]">
                Fighter Experience & Lasting Injuries (D66)
              </h3>
              <div className="divide-y divide-[#232c36] rounded-xl bg-[#161c24] border border-[#252f3b]">
                {report.fighterReports.map((fr) => {
                  const stabilized = stabilizedIds.has(fr.fighterId);
                  const medCost = fr.medicalCost ?? 25;
                  const hasOfficerSlot = readyOfficerCount === undefined || readyOfficerCount > 0;
                  const canPay = (credits === undefined || credits >= medCost) && hasOfficerSlot;
                  return (
                    <div key={fr.fighterId} className="px-4 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">{fr.name}</div>
                        {fr.died ? (
                          <div className="text-xs text-[#f87171] mt-0.5 flex items-center gap-1">
                            <Skull className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              [D66 66] Memorable Death — Slain in action; weapons salvaged to Stash.
                            </span>
                          </div>
                        ) : fr.criticalInjury && !stabilized ? (
                          <div className="text-xs text-[#fbbf24] mt-1 flex flex-wrap items-center gap-2">
                            <span className="flex items-center gap-1">
                              <HeartPulse className="w-3.5 h-3.5 shrink-0 text-[#ef4444]" />
                              <span>
                                [D66 {fr.injuryRolled?.d66Roll || '64–65'}] Critical Injury — Requires Medical Escort to survive!
                              </span>
                            </span>
                            {onPayMedicalEscort && (
                              <button
                                disabled={!canPay}
                                onClick={() => handlePayMedicalEscort(fr.fighterId)}
                                className="px-2.5 py-1 rounded-lg bg-[#e89b2d] hover:bg-[#f2a93f] disabled:opacity-40 text-[#0e1114] text-[11px] font-bold"
                              >
                                {!hasOfficerSlot ? 'Needs Ready Officer' : `Pay Medical Escort (${medCost} Cr)`}
                              </button>
                            )}
                          </div>
                        ) : fr.criticalInjury && stabilized ? (
                          <div className="text-xs text-[#4ade80] mt-0.5">
                            Stabilized via Medical Escort — moved to Recovery
                          </div>
                        ) : fr.recoveredFromPrior ? (
                          <div className="text-xs text-[#4ade80] mt-0.5">
                            Returned from Recovery — Ready for next skirmish
                          </div>
                        ) : fr.injuryRolled ? (
                          <div className="text-xs text-[#f87171] mt-0.5 flex items-center gap-1">
                            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {fr.injuryRolled.d66Roll ? `[D66 ${fr.injuryRolled.d66Roll}] ` : ''}
                              {fr.injuryRolled.name}: {fr.injuryRolled.effect}
                            </span>
                          </div>
                        ) : (
                          <div className="text-xs text-[#8c9baa] mt-0.5">
                            Unscathed
                            {fr.kills > 0
                              ? ` · ${fr.kills} Out of Action takedown${fr.kills > 1 ? 's' : ''}`
                              : ''}
                          </div>
                        )}
                      </div>
                      <div className="font-mono-tabular text-xs font-semibold text-[#e89b2d] whitespace-nowrap shrink-0">
                        +{fr.xpGained} XP
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Rival Activity */}
          {report.rivalEvent && (
            <div className="p-3.5 rounded-xl bg-[#161c24] border border-[#252f3b] text-xs text-[#cbd5e1]">
              <span className="font-semibold text-white">Underhive Dispatch: </span>
              {report.rivalEvent}
            </div>
          )}
        </div>

        <div className="px-5 py-4 border-t border-[#232c36] bg-[#0e1114] pb-safe">
          <button
            onClick={onContinue}
            className="w-full min-h-[46px] rounded-xl bg-[#e89b2d] hover:bg-[#f2a93f] text-[#0e1114] font-semibold text-sm transition-colors"
          >
            Return to Dominion Campaign
          </button>
        </div>
      </div>
    </div>
  );
}
