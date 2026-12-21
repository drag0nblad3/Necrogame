import { Check, Dna } from 'lucide-react';
import {
  canToggleGeneSmithUpgrade,
  GENE_SMITH_ORIGIN_LIST,
  GENE_SMITH_ORIGINS,
  getGeneSmithCostDelta,
  getGeneSmithUpgradesForOrigin,
} from '../data/geneSmithing';
import { getGeneSmithOriginReminder, getGeneSmithUpgradeReminder } from '../data/ruleReminders';
import { GeneSmithOriginId, GeneSmithUpgradeId } from '../types/game';
import { LongPressRule } from './RuleReminderProvider';

interface GeneSmithEditorProps {
  mode: 'forge' | 'recruit' | 'campaign_apply';
  origin?: GeneSmithOriginId;
  upgrades?: GeneSmithUpgradeId[];
  onChange: (origin: GeneSmithOriginId | undefined, upgrades: GeneSmithUpgradeId[]) => void;
  availableCredits?: number;
  onApplyCampaign?: () => void;
  compact?: boolean;
}

export function GeneSmithEditor({
  mode,
  origin,
  upgrades = [],
  onChange,
  availableCredits,
  onApplyCampaign,
  compact = false,
}: GeneSmithEditorProps) {
  const activeOriginDef = origin ? GENE_SMITH_ORIGINS[origin] : null;
  const availableUpgrades = origin ? getGeneSmithUpgradesForOrigin(origin) : [];
  const netDelta = getGeneSmithCostDelta(origin, upgrades);
  const campaignCharge = Math.max(0, netDelta);
  const canAffordCampaign =
    availableCredits === undefined || availableCredits >= campaignCharge;

  const handleSelectOrigin = (nextOrigin: GeneSmithOriginId | undefined) => {
    if (nextOrigin === origin) return;
    onChange(nextOrigin, []);
  };

  const handleToggleUpgrade = (uid: GeneSmithUpgradeId) => {
    if (!origin) return;
    const isSelected = upgrades.includes(uid);
    if (isSelected) {
      onChange(
        origin,
        upgrades.filter((id) => id !== uid)
      );
      return;
    }
    const check = canToggleGeneSmithUpgrade(origin, upgrades, uid);
    if (!check.allowed) return;
    onChange(origin, [...upgrades, uid]);
  };

  return (
    <div className={`rounded-xl bg-[#11161d] border border-[#ef4444]/30 ${compact ? 'p-2.5' : 'p-3'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Dna className="w-4 h-4 text-[#f87171] shrink-0" />
          <span className="text-xs font-bold text-[#fca5a5] tracking-tight">
            Goliath Gene-Smithing
          </span>
          <span className="text-[10px] text-[#94a3b8]">(House of Chains)</span>
        </div>
        <div className="flex items-center gap-2 font-mono-tabular text-[11px]">
          {origin ? (
            <>
              <span className="text-[#94a3b8]">{upgrades.length}/2 upgrades</span>
              <span
                className={
                  netDelta < 0
                    ? 'font-bold text-[#4ade80]'
                    : netDelta > 0
                    ? 'font-semibold text-[#e89b2d]'
                    : 'text-[#cbd5e1]'
                }
              >
                {netDelta < 0
                  ? `${netDelta} Cr discount`
                  : netDelta > 0
                  ? `+${netDelta} Cr`
                  : '0 Cr'}
              </span>
            </>
          ) : (
            <span className="text-[#64748b]">Standard Strain</span>
          )}
        </div>
      </div>

      {/* Origin Selector */}
      <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        {mode !== 'campaign_apply' && (
          <button
            type="button"
            onClick={() => handleSelectOrigin(undefined)}
            className={`min-h-[38px] px-2.5 py-1.5 rounded-lg border text-left transition-colors ${
              !origin
                ? 'bg-[#2a1a1a] border-[#f87171]/60 text-white'
                : 'bg-[#0e1114] border-[#232c36] text-[#94a3b8] hover:border-[#374657] hover:text-white'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold">Standard</span>
              <span className="text-[10px] font-mono-tabular text-[#64748b]">0 Cr</span>
            </div>
            <div className="text-[10px] text-[#94a3b8] truncate">No gene-mod</div>
          </button>
        )}

        {GENE_SMITH_ORIGIN_LIST.map((o) => {
          const active = origin === o.id;
          return (
            <LongPressRule key={o.id} reminder={getGeneSmithOriginReminder(o.id)}>
              <button
                type="button"
                onClick={() => handleSelectOrigin(o.id)}
                className={`w-full min-h-[38px] px-2.5 py-1.5 rounded-lg border text-left transition-colors ${
                  active
                    ? 'bg-[#2b1518] border-[#ef4444]/75 text-white'
                    : 'bg-[#0e1114] border-[#232c36] text-[#cbd5e1] hover:border-[#374657]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-bold">{o.name}</span>
                  <span className="text-[10px] font-mono-tabular text-[#e89b2d]">
                    {o.baseCost > 0 ? `+${o.baseCost} Cr` : '0 Cr'}
                  </span>
                </div>
                <div className="text-[10px] text-[#94a3b8] truncate">{o.tagline}</div>
              </button>
            </LongPressRule>
          );
        })}
      </div>

      {/* Origin Summary & Selectable Upgrades */}
      {activeOriginDef && (
        <div className="mt-2.5 space-y-2">
          <p className="text-[11px] text-[#94a3b8] leading-snug">
            <span className="text-[#fca5a5] font-semibold">{activeOriginDef.name}:</span>{' '}
            {activeOriginDef.summary}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {availableUpgrades.map((upg) => {
              const selected = upgrades.includes(upg.id);
              const check = canToggleGeneSmithUpgrade(activeOriginDef.id, upgrades, upg.id);
              const disabled = !selected && !check.allowed;

              return (
                <LongPressRule key={upg.id} reminder={getGeneSmithUpgradeReminder(upg.id)}>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => handleToggleUpgrade(upg.id)}
                    title={disabled ? check.reason : upg.summary}
                    className={`w-full min-h-[44px] px-2.5 py-2 rounded-lg border text-left transition-colors ${
                      selected
                        ? upg.isFlaw
                          ? 'bg-[#12261c] border-[#4ade80]/65 text-white'
                          : 'bg-[#2a191b] border-[#f87171]/70 text-white'
                        : disabled
                        ? 'bg-[#0d1116] border-[#1e2730] text-[#475569] opacity-55 cursor-not-allowed'
                        : 'bg-[#0e1114] border-[#232c36] text-[#cbd5e1] hover:border-[#3a495a]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold leading-tight">
                        {selected && (
                          <Check
                            className={`w-3.5 h-3.5 shrink-0 ${
                              upg.isFlaw ? 'text-[#4ade80]' : 'text-[#f87171]'
                            }`}
                          />
                        )}
                        <span>{upg.name}</span>
                      </span>
                      <span
                        className={`text-[11px] font-mono-tabular font-bold shrink-0 ${
                          upg.costDelta < 0 ? 'text-[#4ade80]' : 'text-[#e89b2d]'
                        }`}
                      >
                        {upg.costDelta > 0 ? `+${upg.costDelta} Cr` : `${upg.costDelta} Cr`}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[10px] text-[#94a3b8] leading-snug">
                      <span className="text-[#cbd5e1] font-medium">{upg.statTag}</span>
                      {' · '}
                      {upg.battleEffect}
                    </div>
                  </button>
                </LongPressRule>
              );
            })}
          </div>

          {mode === 'campaign_apply' && onApplyCampaign && (
            <div className="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-[#232c36]">
              <span className="text-[10px] text-[#94a3b8]">
                {netDelta < 0
                  ? 'Post-founding flaws offset upgrade cost (0 Cr min).'
                  : 'Permanent Goliath genetic template.'}
              </span>
              <button
                type="button"
                disabled={!canAffordCampaign}
                onClick={onApplyCampaign}
                className="h-9 px-3.5 rounded-lg bg-[#dc2626] hover:bg-[#ef4444] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-bold transition-colors whitespace-nowrap"
              >
                Apply Gene-Smithing ({campaignCharge} Cr)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
