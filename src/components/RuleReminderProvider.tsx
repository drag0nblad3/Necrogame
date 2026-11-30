import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { BookOpen, X } from 'lucide-react';
import { RuleReminderContent } from '../data/ruleReminders';

interface RuleReminderContextValue {
  openReminder: (content: RuleReminderContent) => void;
  closeReminder: () => void;
}

const RuleReminderContext = createContext<RuleReminderContextValue | null>(null);

export function useRuleReminder(): RuleReminderContextValue {
  const ctx = useContext(RuleReminderContext);
  if (!ctx) {
    return {
      openReminder: () => {},
      closeReminder: () => {},
    };
  }
  return ctx;
}

const LONG_PRESS_MS = 650;
const MOVE_CANCEL_PX = 10;

export interface LongPressHandlers {
  onPointerDown: (e: React.PointerEvent) => void;
  onPointerMove: (e: React.PointerEvent) => void;
  onPointerUp: () => void;
  onPointerCancel: () => void;
  onPointerLeave: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
  onClickCapture: (e: React.MouseEvent) => void;
}

/**
 * Attaches touch/mouse long-press (and desktop right-click) rule reminder pop-ups
 * to any element without breaking normal clicks or touch scrolling.
 */
export function useLongPressRule(
  getReminder: () => RuleReminderContent | null
): LongPressHandlers {
  const { openReminder } = useRuleReminder();
  const timerRef = useRef<number | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const firedRef = useRef(false);
  const getterRef = useRef(getReminder);
  getterRef.current = getReminder;

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startPosRef.current = null;
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      // Only primary touch/mouse button starts hold timer
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      clearTimer();
      firedRef.current = false;
      startPosRef.current = { x: e.clientX, y: e.clientY };

      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        const content = getterRef.current();
        if (content) {
          firedRef.current = true;
          openReminder(content);
          // Brief gentle haptic tap if supported on mobile
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            try {
              navigator.vibrate(14);
            } catch {
              // ignore
            }
          }
        }
      }, LONG_PRESS_MS);
    },
    [clearTimer, openReminder]
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!startPosRef.current || timerRef.current === null) return;
      const dx = e.clientX - startPosRef.current.x;
      const dy = e.clientY - startPosRef.current.y;
      if (Math.hypot(dx, dy) > MOVE_CANCEL_PX) {
        clearTimer();
      }
    },
    [clearTimer]
  );

  const onPointerUp = useCallback(() => {
    clearTimer();
  }, [clearTimer]);

  const onPointerCancel = useCallback(() => {
    clearTimer();
  }, [clearTimer]);

  const onPointerLeave = useCallback(() => {
    clearTimer();
  }, [clearTimer]);

  const onContextMenu = useCallback(
    (e: React.MouseEvent) => {
      const content = getterRef.current();
      if (!content) return;
      e.preventDefault();
      e.stopPropagation();
      clearTimer();
      firedRef.current = true;
      openReminder(content);
    },
    [clearTimer, openReminder]
  );

  const onClickCapture = useCallback((e: React.MouseEvent) => {
    if (firedRef.current) {
      firedRef.current = false;
      e.preventDefault();
      e.stopPropagation();
    }
  }, []);

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onPointerLeave,
    onContextMenu,
    onClickCapture,
  };
}

/**
 * Convenience wrapper for attaching long-press (and right-click) rule reminders to
 * any item, badge, button, or card — works seamlessly inside lists & grids.
 */
export function LongPressRule({
  reminder,
  className = '',
  as = 'span',
  title,
  children,
}: {
  reminder: RuleReminderContent | null;
  className?: string;
  as?: 'span' | 'div';
  title?: string;
  children: React.ReactNode;
}) {
  const handlers = useLongPressRule(() => reminder);
  const Tag = as;

  if (!reminder) {
    return <Tag className={className}>{children}</Tag>;
  }

  return (
    <Tag
      {...handlers}
      title={title ?? 'Hold or right-click for rule reminder'}
      className={`select-none [-webkit-touch-callout:none] ${className}`}
    >
      {children}
    </Tag>
  );
}

export function RuleReminderProvider({
  onOpenFullRules,
  children,
}: {
  onOpenFullRules?: () => void;
  children: React.ReactNode;
}) {
  const [active, setActive] = useState<RuleReminderContent | null>(null);

  const openReminder = useCallback((content: RuleReminderContent) => {
    setActive(content);
  }, []);

  const closeReminder = useCallback(() => {
    setActive(null);
  }, []);

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActive(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active]);

  return (
    <RuleReminderContext.Provider value={{ openReminder, closeReminder }}>
      {children}

      {active && (
        <div
          className="fixed inset-0 z-[80] bg-black/70 flex items-end sm:items-center justify-center p-3 sm:p-4"
          onClick={closeReminder}
          role="dialog"
          aria-modal="true"
          aria-label={active.title}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#11161d] border border-[#2d3948] shadow-2xl overflow-hidden text-[#e2e8f0]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-4 pt-3.5 pb-3 border-b border-[#222c38] flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[10px] font-mono-tabular uppercase tracking-[0.14em] text-[#e89b2d] font-semibold">
                  {active.kind}
                </div>
                <h3 className="font-display text-base sm:text-lg font-bold text-white leading-tight mt-0.5">
                  {active.title}
                </h3>
                {active.subtitle && (
                  <p className="text-[11px] font-mono-tabular text-[#94a3b8] mt-0.5">
                    {active.subtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={closeReminder}
                aria-label="Close rule reminder"
                className="w-9 h-9 rounded-lg bg-[#19212c] hover:bg-[#232f3e] border border-[#2a3646] flex items-center justify-center text-[#94a3b8] hover:text-white shrink-0 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="px-4 py-3.5 space-y-3 max-h-[65dvh] overflow-y-auto">
              {/* Tabular Stat Strip */}
              {active.stats && active.stats.length > 0 && (
                <div
                  className="grid gap-1.5 rounded-xl bg-[#0c1015] border border-[#1f2936] p-2.5"
                  style={{
                    gridTemplateColumns: `repeat(${Math.min(active.stats.length, 6)}, minmax(0, 1fr))`,
                  }}
                >
                  {active.stats.map((st) => (
                    <div key={st.label} className="text-center">
                      <div className="text-[9px] uppercase tracking-wider text-[#64748b] font-semibold">
                        {st.label}
                      </div>
                      <div className="text-xs font-mono-tabular font-bold text-white mt-0.5">
                        {st.value}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Core Summary */}
              <p className="text-xs sm:text-[13px] text-[#cbd5e1] leading-relaxed">
                {active.summary}
              </p>

              {/* Trait / Rule Breakdown */}
              {active.subItems && active.subItems.length > 0 && (
                <div className="space-y-1.5 pt-1 border-t border-[#1e2733]">
                  {active.subItems.map((sub, idx) => (
                    <div
                      key={`${sub.title}-${idx}`}
                      className="rounded-lg bg-[#151c25] border border-[#232e3d] px-3 py-2"
                    >
                      <div className="text-[11px] font-semibold text-[#f0b14d]">
                        {sub.title}
                      </div>
                      <p className="text-[11px] text-[#b4c2d3] leading-snug mt-0.5">
                        {sub.detail}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {active.footerNote && (
                <p className="text-[11px] text-[#8394a8] leading-snug pt-1 border-t border-[#1c2430]">
                  {active.footerNote}
                </p>
              )}
            </div>

            {/* Footer */}
            <div className="px-4 py-2.5 bg-[#0d1117] border-t border-[#202a36] flex items-center justify-between gap-2">
              {onOpenFullRules ? (
                <button
                  type="button"
                  onClick={() => {
                    closeReminder();
                    onOpenFullRules();
                  }}
                  className="text-[11px] font-medium text-[#e89b2d] hover:text-[#f4b04b] flex items-center gap-1.5 py-1 transition-colors"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Full Rules Reference</span>
                </button>
              ) : (
                <span className="text-[10px] font-mono-tabular text-[#64748b]">
                  Hold or right-click any gear or rule
                </span>
              )}
              <button
                type="button"
                onClick={closeReminder}
                className="min-h-[34px] px-3.5 rounded-lg bg-[#1c2531] hover:bg-[#263242] border border-[#2f3d4f] text-xs font-semibold text-white transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </RuleReminderContext.Provider>
  );
}
