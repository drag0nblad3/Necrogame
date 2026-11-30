import { Award, Coins, ShieldAlert, TrendingUp } from 'lucide-react';
import { HOUSES } from '../data/houses';
import { PostBattleGangSummary, PostBattleReport } from '../types/game';
import { HouseCrest } from './HouseCrest';

interface PostBattleModalProps {
  report: PostBattleReport;
  onContinue: () => void;
}

function GangSummarySection({ summary }: { summary: PostBattleGangSummary }) {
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

      <div className="divide-y divide-[#232c36] rounded-xl bg-[#161c24] border border-[#252f3b]">
        {summary.fighterReports.map((fr) => (
          <div key={fr.fighterId} className="px-4 py-2.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white truncate">{fr.name}</div>
              {fr.recoveredFromPrior ? (
                <div className="text-xs text-[#4ade80] mt-0.5">
                  Returned from Recovery — Ready for next skirmish
                </div>
              ) : fr.injuryRolled ? (
                <div className="text-xs text-[#f87171] mt-0.5 flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                  <span>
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
        ))}
      </div>
    </div>
  );
}

export function PostBattleModal({ report, onContinue }: PostBattleModalProps) {
  const isWin = report.outcome === 'victory';
  const isDualHuman = Boolean(report.attackerSummary && report.defenderSummary);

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

          {/* Fighter XP & Lasting Injuries */}
          {isDualHuman && report.attackerSummary && report.defenderSummary ? (
            <div className="space-y-5">
              <GangSummarySection summary={report.attackerSummary} />
              <GangSummarySection summary={report.defenderSummary} />
            </div>
          ) : (
            <div className="space-y-3">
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
              <h3 className="text-xs font-semibold text-[#94a3b8]">
                Fighter Experience & Lasting Injuries
              </h3>
              <div className="divide-y divide-[#232c36] rounded-xl bg-[#161c24] border border-[#252f3b]">
                {report.fighterReports.map((fr) => (
                  <div key={fr.fighterId} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">{fr.name}</div>
                      {fr.recoveredFromPrior ? (
                        <div className="text-xs text-[#4ade80] mt-0.5">
                          Returned from Recovery — Ready for next skirmish
                        </div>
                      ) : fr.injuryRolled ? (
                        <div className="text-xs text-[#f87171] mt-0.5 flex items-center gap-1">
                          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                          <span>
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
                ))}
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
