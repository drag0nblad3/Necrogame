import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Info, Tag, X } from 'lucide-react';
import { PriceBreakdown } from '../types/game';

interface DiscountedPriceProps {
  breakdown: PriceBreakdown;
  size?: 'xs' | 'sm' | 'md';
  showZeroAsFree?: boolean;
  className?: string;
  labelPrefix?: string;
}

export function DiscountedPrice({
  breakdown,
  size = 'sm',
  showZeroAsFree = false,
  className = '',
  labelPrefix,
}: DiscountedPriceProps) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; placeAbove: boolean }>({
    top: 0,
    left: 0,
    placeAbove: true,
  });
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popWidth = 288;
    const approxHeight = 190 + breakdown.reasons.length * 36;
    const spaceAbove = rect.top;
    const spaceBelow = window.innerHeight - rect.bottom;
    const placeAbove = spaceAbove >= approxHeight || spaceAbove > spaceBelow;
    const rawLeft = rect.left + rect.width / 2 - popWidth / 2;
    const clampedLeft = Math.max(12, Math.min(window.innerWidth - popWidth - 12, rawLeft));
    const top = placeAbove ? Math.max(12, rect.top - 8) : Math.min(window.innerHeight - 12, rect.bottom + 8);
    setCoords({ top, left: clampedLeft, placeAbove });
  }, [breakdown.reasons.length]);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setPinned(false);
      }
    };
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
      setPinned(false);
    };
    const handleScrollOrResize = () => updatePosition();

    window.addEventListener('keydown', handleKey);
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('touchstart', handleOutside);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('touchstart', handleOutside);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [open, updatePosition]);

  useEffect(() => () => clearCloseTimer(), []);

  const finalLabel =
    showZeroAsFree && breakdown.finalCost === 0 ? 'Free' : `${breakdown.finalCost} Cr`;

  const sizeStyles =
    size === 'xs'
      ? {
          base: 'text-[10px]',
          final: 'text-[11px]',
          delta: 'text-[9px] px-1 py-0.5',
          icon: 'w-3 h-3',
        }
      : size === 'md'
      ? {
          base: 'text-xs',
          final: 'text-sm',
          delta: 'text-[11px] px-1.5 py-0.5',
          icon: 'w-3.5 h-3.5',
        }
      : {
          base: 'text-[11px]',
          final: 'text-xs',
          delta: 'text-[10px] px-1.5 py-0.5',
          icon: 'w-3 h-3',
        };

  if (!breakdown.hasDiscount || breakdown.reasons.length === 0) {
    return (
      <span
        className={`inline-flex items-center gap-1 font-mono-tabular font-semibold text-[#e89b2d] whitespace-nowrap ${sizeStyles.final} ${className}`}
      >
        {labelPrefix ? <span className="text-[#94a3b8] font-normal">{labelPrefix}</span> : null}
        {finalLabel}
      </span>
    );
  }

  const pctSaved =
    breakdown.baseCost > 0 ? Math.round((breakdown.totalSaved / breakdown.baseCost) * 100) : 0;
  const deltaText =
    showZeroAsFree && breakdown.finalCost === 0
      ? `-${breakdown.baseCost} Cr`
      : pctSaved >= 5
      ? `-${pctSaved}%`
      : `-${breakdown.totalSaved} Cr`;

  const handleMouseEnter = () => {
    clearCloseTimer();
    updatePosition();
    setOpen(true);
  };

  const handleMouseLeave = () => {
    if (pinned) return;
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
    }, 150);
  };

  const handleToggle = (e: React.MouseEvent | React.KeyboardEvent) => {
    e.preventDefault();
    e.stopPropagation();
    clearCloseTimer();
    if (open && pinned) {
      setOpen(false);
      setPinned(false);
    } else {
      updatePosition();
      setOpen(true);
      setPinned(true);
    }
  };

  return (
    <>
      <span
        ref={triggerRef}
        role="button"
        tabIndex={0}
        aria-label={`Discounted price ${finalLabel}, down from ${breakdown.baseCost} credits. Tap for breakdown.`}
        aria-expanded={open}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onClick={handleToggle}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            handleToggle(e);
          }
        }}
        className={`inline-flex items-center gap-1.5 font-mono-tabular whitespace-nowrap cursor-pointer select-none rounded-md px-1 -mx-1 transition-colors hover:bg-[#4ade80]/10 focus:outline-none focus:ring-1 focus:ring-[#4ade80]/60 ${className}`}
      >
        {labelPrefix ? (
          <span className={`text-[#94a3b8] font-normal ${sizeStyles.base}`}>{labelPrefix}</span>
        ) : null}
        <span className={`line-through text-[#64748b] ${sizeStyles.base}`}>
          {breakdown.baseCost} Cr
        </span>
        <span className={`font-bold text-[#4ade80] ${sizeStyles.final}`}>{finalLabel}</span>
        <span
          className={`inline-flex items-center gap-0.5 rounded bg-[#142a1e] border border-[#4ade80]/40 text-[#4ade80] font-semibold leading-none ${sizeStyles.delta}`}
        >
          <span>{deltaText}</span>
          <Info className={`${sizeStyles.icon} opacity-85 shrink-0`} />
        </span>
      </span>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: 288,
              transform: coords.placeAbove ? 'translateY(-100%)' : 'translateY(0)',
            }}
            className="z-[95] rounded-xl bg-[#0f151c] border border-[#4ade80]/45 shadow-2xl shadow-black/80 p-3 text-left transition-opacity duration-150"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#232c36]">
              <div className="flex items-center gap-1.5 min-w-0">
                <Tag className="w-3.5 h-3.5 text-[#4ade80] shrink-0" />
                <span className="text-xs font-semibold text-white truncate">
                  Discount Breakdown
                </span>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpen(false);
                  setPinned(false);
                }}
                aria-label="Close price breakdown"
                className="w-6 h-6 rounded-md flex items-center justify-center text-[#94a3b8] hover:text-white hover:bg-[#1e293b]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="mt-2 flex items-center justify-between text-[11px] text-[#94a3b8]">
              <span>Standard Base Cost</span>
              <span className="font-mono-tabular text-[#cbd5e1]">{breakdown.baseCost} Cr</span>
            </div>

            <div className="mt-2 space-y-1.5">
              {breakdown.reasons.map((r, idx) => (
                <div
                  key={`${r.label}_${idx}`}
                  className="rounded-lg bg-[#141c24] border border-[#232c36] px-2.5 py-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#e2e8f0] leading-tight">
                      {r.label}
                    </span>
                    <span className="text-[11px] font-mono-tabular font-bold text-[#4ade80] shrink-0">
                      {r.effect}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[10px] leading-snug text-[#94a3b8]">{r.detail}</p>
                </div>
              ))}
            </div>

            {breakdown.capApplied ? (
              <p className="mt-2 text-[10px] leading-snug text-[#facc15] bg-[#2a2110] border border-[#eab308]/30 rounded-md px-2 py-1">
                {breakdown.capApplied}
              </p>
            ) : null}

            <div className="mt-2.5 pt-2 border-t border-[#232c36] flex items-center justify-between text-xs">
              <span className="text-[#4ade80] font-semibold font-mono-tabular">
                Saved {breakdown.totalSaved} Cr
              </span>
              <span className="font-mono-tabular font-bold text-white">
                Final: <span className="text-[#4ade80]">{finalLabel}</span>
              </span>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
