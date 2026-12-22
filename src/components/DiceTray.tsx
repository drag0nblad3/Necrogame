import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Dices,
  Flame,
  HeartCrack,
  RotateCcw,
  Skull,
  Zap,
} from 'lucide-react';
import { DiceDieResult, DiceRollBreakdown } from '../types/game';

interface DiceTrayProps {
  roll: DiceRollBreakdown | null;
  hidden?: boolean;
}

const SPEED_KEY = 'necromunda_dice_speed_v1';

function loadSpeedPref(): 'normal' | 'fast' {
  try {
    return localStorage.getItem(SPEED_KEY) === 'fast' ? 'fast' : 'normal';
  } catch {
    return 'normal';
  }
}

function PipGrid({ value, colorClass }: { value: number; colorClass: string }) {
  const pips: Record<number, number[]> = {
    1: [4],
    2: [0, 8],
    3: [0, 4, 8],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8],
  };
  const active = pips[Math.max(1, Math.min(6, value))] || [4];
  return (
    <div className="grid grid-cols-3 grid-rows-3 gap-[2.5px] w-5 h-5">
      {Array.from({ length: 9 }).map((_, idx) => (
        <span
          key={idx}
          className={`w-[4.5px] h-[4.5px] rounded-full m-auto ${
            active.includes(idx) ? colorClass : 'bg-transparent'
          }`}
        />
      ))}
    </div>
  );
}

function DieTile({
  die,
  rolling,
  displayVal,
}: {
  die: DiceDieResult;
  rolling: boolean;
  displayVal: number;
}) {
  const firepowerHits = die.symbol === 'rf3' ? 3 : die.symbol === 'rf2' ? 2 : 0;
  const toneStyles = rolling
    ? 'bg-[#161d27] border-[#3b4a5e] text-[#cbd5e1]'
    : die.outcome === 'crit'
    ? 'bg-[#2a1a08] border-[#e89b2d] text-[#fcd34d]'
    : die.outcome === 'success'
    ? 'bg-[#0c2319] border-[#22c55e] text-[#4ade80]'
    : die.outcome === 'jam'
    ? 'bg-[#2a150b] border-[#f97316] text-[#fb923c]'
    : die.outcome === 'fail'
    ? 'bg-[#261115] border-[#ef4444] text-[#f87171]'
    : 'bg-[#141a22] border-[#334155] text-[#cbd5e1]';

  const pipBg = rolling
    ? 'bg-[#94a3b8]'
    : die.outcome === 'crit'
    ? 'bg-[#fcd34d]'
    : die.outcome === 'success'
    ? 'bg-[#4ade80]'
    : die.outcome === 'jam'
    ? 'bg-[#fb923c]'
    : die.outcome === 'fail'
    ? 'bg-[#f87171]'
    : 'bg-[#cbd5e1]';

  return (
    <div className="flex flex-col items-center gap-0.5">
      <div
        className={`relative w-9 h-9 rounded-lg border flex items-center justify-center transition-transform duration-150 ${toneStyles} ${
          rolling ? 'scale-95 rotate-3' : 'scale-100 rotate-0'
        }`}
        title={
          die.rerolledFrom !== undefined
            ? `Re-rolled from ${die.rerolledFrom} to ${die.value}`
            : die.target
            ? `Rolled ${die.value} (needed ${die.target}+)`
            : `Rolled ${die.value}`
        }
      >
        {rolling ? (
          <PipGrid value={displayVal} colorClass={pipBg} />
        ) : die.kind === 'injury' ? (
          die.symbol === 'ooa' ? (
            <Skull className="w-5 h-5 text-[#f87171]" />
          ) : die.symbol === 'serious' ? (
            <HeartCrack className="w-4 h-4 text-[#fbbf24]" />
          ) : (
            <Flame className="w-4 h-4 text-[#fb923c]" />
          )
        ) : die.kind === 'ammo' && die.symbol === 'ammo' ? (
          <AlertTriangle className="w-4 h-4 text-[#fb923c]" />
        ) : die.kind === 'firepower' && firepowerHits > 0 ? (
          <div className="flex flex-col items-center leading-none">
            <Zap className="w-3.5 h-3.5 text-[#fcd34d]" />
            <span className="font-mono-tabular text-[9px] font-bold">{firepowerHits}x</span>
          </div>
        ) : die.symbol === 'auto' ? (
          <span className="font-mono-tabular text-[10px] font-bold tracking-tight">AUTO</span>
        ) : (
          <PipGrid value={die.value} colorClass={pipBg} />
        )}

        {!rolling && die.rerolledFrom !== undefined && (
          <span
            className="absolute -top-1.5 -right-1.5 px-1 rounded bg-[#0d1117] border border-[#e89b2d] text-[8px] font-mono-tabular text-[#fcd34d] flex items-center gap-0.5 leading-tight"
            title={`Re-rolled ${die.rerolledFrom} -> ${die.value}`}
          >
            <RotateCcw className="w-2 h-2" />
            {die.rerolledFrom}
          </span>
        )}
      </div>

      {!rolling && (
        <span className="font-mono-tabular text-[9px] text-[#94a3b8] leading-none">
          {die.kind === 'injury'
            ? die.symbol === 'ooa'
              ? 'OOA'
              : die.symbol === 'serious'
              ? 'SI'
              : 'FW'
            : die.kind === 'ammo' && die.symbol === 'ammo'
            ? 'JAM'
            : die.kind === 'firepower' && firepowerHits > 0
            ? `${firepowerHits} HITS`
            : die.note || String(die.value)}
        </span>
      )}
    </div>
  );
}

export function DiceTray({ roll, hidden }: DiceTrayProps) {
  const [speed, setSpeed] = useState<'normal' | 'fast'>(() => loadSpeedPref());
  const [collapsed, setCollapsed] = useState(false);
  const [revealedStages, setRevealedStages] = useState(0);
  const [tumbleTick, setTumbleTick] = useState(1);
  const [settled, setSettled] = useState(true);

  const toggleSpeed = () => {
    const next = speed === 'normal' ? 'fast' : 'normal';
    setSpeed(next);
    try {
      localStorage.setItem(SPEED_KEY, next);
    } catch {
      // ignore storage failures
    }
  };

  useEffect(() => {
    if (!roll) return;
    setCollapsed(false);
    setSettled(false);
    setRevealedStages(0);

    const stageCount = Math.max(1, roll.stages.length);
    const stepMs = speed === 'fast' ? 85 : 210;

    const tumbleTimer = window.setInterval(() => {
      setTumbleTick((t) => (t % 6) + 1);
    }, 55);

    const stageTimers: number[] = [];
    for (let i = 1; i <= stageCount; i++) {
      const id = window.setTimeout(() => {
        setRevealedStages(i);
        if (i === stageCount) {
          setSettled(true);
          window.clearInterval(tumbleTimer);
        }
      }, i * stepMs);
      stageTimers.push(id);
    }

    return () => {
      window.clearInterval(tumbleTimer);
      stageTimers.forEach((t) => window.clearTimeout(t));
    };
  }, [roll?.id, speed]);

  if (!roll || hidden) return null;

  const instantSettle = () => {
    setRevealedStages(roll.stages.length);
    setSettled(true);
  };

  const outcomeToneClass =
    roll.outcomeTone === 'crit'
      ? 'text-[#fcd34d]'
      : roll.outcomeTone === 'success'
      ? 'text-[#4ade80]'
      : roll.outcomeTone === 'jam'
      ? 'text-[#fb923c]'
      : roll.outcomeTone === 'fail'
      ? 'text-[#f87171]'
      : 'text-[#cbd5e1]';

  if (collapsed) {
    return (
      <div className="pointer-events-auto">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="h-8 px-2.5 rounded-lg bg-[#0d1117]/95 border border-[#252f3b] hover:border-[#3c4b5e] text-xs text-[#cbd5e1] flex items-center gap-2 transition-colors"
        >
          <Dices className="w-3.5 h-3.5 text-[#e89b2d]" />
          <span className="font-medium">Last Roll</span>
          <span className={`font-mono-tabular font-semibold ${outcomeToneClass}`}>
            {roll.outcomeLabel}
          </span>
          <ChevronUp className="w-3.5 h-3.5 text-[#7c8c9e]" />
        </button>
      </div>
    );
  }

  return (
    <div
      onClick={!settled ? instantSettle : undefined}
      className="pointer-events-auto w-[308px] sm:w-[336px] rounded-xl bg-[#0d1117]/95 border border-[#252f3b] shadow-2xl overflow-hidden transition-all duration-150"
      role="region"
      aria-label="Combat Dice Tray"
    >
      {/* Crisp Header */}
      <div className="px-3 py-2 border-b border-[#1e2733] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Dices className="w-3.5 h-3.5 text-[#e89b2d] shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white truncate">
              <span>{roll.title}</span>
              {roll.subtitle && (
                <>
                  <span className="text-[#475569]">·</span>
                  <span className="text-[#94a3b8] font-normal truncate">{roll.subtitle}</span>
                </>
              )}
            </div>
            <div className="text-[10px] text-[#7c8c9e] truncate">
              <span className={roll.team === 'player' ? 'text-[#38bdf8]' : 'text-[#f87171]'}>
                {roll.attackerName}
              </span>
              {roll.targetName ? (
                <>
                  <span> vs </span>
                  <span className="text-[#cbd5e1]">{roll.targetName}</span>
                </>
              ) : null}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleSpeed();
            }}
            className="h-6 px-1.5 rounded border border-[#252f3b] hover:border-[#3c4b5e] text-[10px] font-mono-tabular text-[#94a3b8] hover:text-white transition-colors"
            title="Toggle dice animation speed"
          >
            {speed === 'fast' ? 'Fast' : 'Normal'}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setCollapsed(true);
            }}
            className="w-6 h-6 rounded border border-[#252f3b] hover:border-[#3c4b5e] text-[#94a3b8] hover:text-white flex items-center justify-center transition-colors"
            aria-label="Collapse dice tray"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Dice Stages Row */}
      <div className="px-3 py-2.5 flex flex-wrap items-start gap-x-3 gap-y-2">
        {roll.stages.map((stage, idx) => {
          const isRolling = idx >= revealedStages;
          return (
            <div
              key={`${roll.id}_${stage.id}_${idx}`}
              className={`flex flex-col gap-1 ${
                idx > 0 ? 'pl-2.5 border-l border-[#1e2733]' : ''
              }`}
            >
              <div className="flex items-baseline gap-1 text-[10px] leading-none">
                <span className="font-semibold text-[#cbd5e1]">{stage.label}</span>
                {stage.targetLabel && (
                  <span className="font-mono-tabular text-[#7c8c9e]">{stage.targetLabel}</span>
                )}
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {stage.dice.map((die, dIdx) => (
                  <DieTile
                    key={dIdx}
                    die={die}
                    rolling={isRolling}
                    displayVal={((tumbleTick + idx * 2 + dIdx) % 6) + 1}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Outcome Footer */}
      <div className="px-3 py-1.5 border-t border-[#1e2733] bg-[#0a0e13] flex items-center justify-between gap-2 text-[11px]">
        <span className="text-[#7c8c9e]">
          {settled ? 'Result' : 'Rolling dice...'}
        </span>
        <span className={`font-mono-tabular font-bold ${settled ? outcomeToneClass : 'text-[#94a3b8]'}`}>
          {settled ? roll.outcomeLabel : '···'}
        </span>
      </div>
    </div>
  );
}
