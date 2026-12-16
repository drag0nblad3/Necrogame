import { useEffect } from 'react';
import {
  BookOpen,
  Building2,
  Home,
  Layers,
  LogOut,
  Map,
  Menu,
  Play,
  PlusCircle,
  ShoppingBag,
  Swords,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { HOUSES } from '../data/houses';
import { getCampaignPlayers, isHotSeatCampaign } from '../game/campaignLogic';
import { CampaignState } from '../types/game';
import { HouseCrest } from './HouseCrest';

export type CampaignNavTab = 'map' | 'gang' | 'market' | 'houses';

interface AppNavMenuButtonProps {
  onOpen: () => void;
  compact?: boolean;
  className?: string;
}

export function AppNavMenuButton({ onOpen, compact = false, className = '' }: AppNavMenuButtonProps) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="Open navigation menu"
      className={`min-h-[38px] px-2.5 sm:px-3 rounded-lg bg-[#171f29] hover:bg-[#222d3c] border border-[#2c3849] text-[#e2e8f0] hover:text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 ${className}`}
    >
      <Menu className="w-4 h-4 text-[#e89b2d]" />
      {!compact && <span>Menu</span>}
    </button>
  );
}

interface AppNavDrawerProps {
  open: boolean;
  onClose: () => void;
  currentScreen: 'home' | 'campaign' | 'skirmish';
  campaign: CampaignState | null;
  activeCampaignTab?: CampaignNavTab;
  savedGangCount: number;
  onGoHome: () => void;
  onGoCampaign: (tab?: CampaignNavTab) => void;
  onNewCampaign: () => void;
  onQuickSkirmish: () => void;
  onOpenGangBuilder: () => void;
  onOpenSculptStudio?: () => void;
  onOpenRules: () => void;
  onExitSkirmish?: () => void;
}

export function AppNavDrawer({
  open,
  onClose,
  currentScreen,
  campaign,
  activeCampaignTab,
  savedGangCount,
  onGoHome,
  onGoCampaign,
  onNewCampaign,
  onQuickSkirmish,
  onOpenGangBuilder,
  onOpenSculptStudio,
  onOpenRules,
  onExitSkirmish,
}: AppNavDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const runAndClose = (fn: () => void) => {
    onClose();
    fn();
  };

  const hotseat = campaign ? isHotSeatCampaign(campaign) : false;
  const playerCount = campaign ? getCampaignPlayers(campaign).length : 0;

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/75 flex justify-start"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="App Navigation"
    >
      <aside
        className="w-full max-w-[310px] h-full bg-[#10151c] border-r border-[#25303f] flex flex-col justify-between shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Brand + Close */}
        <div className="px-4 py-3.5 pt-safe border-b border-[#1f2936] flex items-center justify-between gap-2">
          <div>
            <div className="font-display text-base font-bold text-white tracking-tight">
              Underhive Dominion
            </div>
            <div className="text-[11px] font-mono-tabular text-[#8b9bb0]">
              {currentScreen === 'skirmish'
                ? 'Active 3D Skirmish'
                : currentScreen === 'campaign'
                ? 'Dominion Campaign'
                : 'Command Deck'}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="w-9 h-9 rounded-lg bg-[#18202b] hover:bg-[#232f3f] border border-[#2a3646] flex items-center justify-center text-[#94a3b8] hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Navigation Sections */}
        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
          {/* Active Skirmish Exit Action */}
          {currentScreen === 'skirmish' && onExitSkirmish && (
            <div className="space-y-1">
              <div className="px-2 text-[10px] font-mono-tabular uppercase tracking-[0.14em] text-[#f59e0b]">
                Battle Control
              </div>
              <button
                type="button"
                onClick={() => runAndClose(onExitSkirmish)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#271819] hover:bg-[#362022] border border-[#52292d] text-[#fca5a5] text-xs font-semibold flex items-center gap-2.5 transition-colors text-left"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Leave Current Skirmish</span>
              </button>
            </div>
          )}

          {/* Core Destinations */}
          <div className="space-y-1">
            <div className="px-2 text-[10px] font-mono-tabular uppercase tracking-[0.14em] text-[#64748b]">
              Navigation
            </div>

            <button
              type="button"
              onClick={() => runAndClose(onGoHome)}
              className={`w-full min-h-[42px] px-3 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors text-left border ${
                currentScreen === 'home'
                  ? 'bg-[#1a2330] border-[#e89b2d]/60 text-white'
                  : 'bg-transparent hover:bg-[#161e28] border-transparent text-[#cbd5e1]'
              }`}
            >
              <Home className="w-4 h-4 text-[#e89b2d] shrink-0" />
              <span>Home</span>
            </button>

            <button
              type="button"
              onClick={() => runAndClose(onQuickSkirmish)}
              className="w-full min-h-[42px] px-3 rounded-xl bg-transparent hover:bg-[#161e28] border border-transparent text-[#cbd5e1] text-xs font-semibold flex items-center gap-2.5 transition-colors text-left"
            >
              <Swords className="w-4 h-4 text-[#38bdf8] shrink-0" />
              <span>3D Quick Skirmish</span>
            </button>

            <button
              type="button"
              onClick={() => runAndClose(onNewCampaign)}
              className="w-full min-h-[42px] px-3 rounded-xl bg-transparent hover:bg-[#161e28] border border-transparent text-[#cbd5e1] text-xs font-semibold flex items-center gap-2.5 transition-colors text-left"
            >
              <PlusCircle className="w-4 h-4 text-[#22c55e] shrink-0" />
              <span>New Dominion Campaign</span>
            </button>

            <button
              type="button"
              onClick={() => runAndClose(onOpenGangBuilder)}
              className="w-full min-h-[42px] px-3 rounded-xl bg-transparent hover:bg-[#161e28] border border-transparent text-[#cbd5e1] text-xs font-semibold flex items-center justify-between gap-2 transition-colors text-left"
            >
              <span className="flex items-center gap-2.5">
                <Wrench className="w-4 h-4 text-[#e89b2d] shrink-0" />
                <span>Custom Gang Builder</span>
              </span>
              {savedGangCount > 0 && (
                <span className="text-[11px] font-mono-tabular text-[#94a3b8]">
                  {savedGangCount}
                </span>
              )}
            </button>

            {onOpenSculptStudio && (
              <button
                type="button"
                onClick={() => runAndClose(onOpenSculptStudio)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-transparent hover:bg-[#161e28] border border-transparent text-[#cbd5e1] text-xs font-semibold flex items-center gap-2.5 transition-colors text-left"
              >
                <Layers className="w-4 h-4 text-[#e89b2d] shrink-0" />
                <span>Sculpt Lab (3D Preview)</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => runAndClose(onOpenRules)}
              className="w-full min-h-[42px] px-3 rounded-xl bg-transparent hover:bg-[#161e28] border border-transparent text-[#cbd5e1] text-xs font-semibold flex items-center gap-2.5 transition-colors text-left"
            >
              <BookOpen className="w-4 h-4 text-[#a78bfa] shrink-0" />
              <span>Rules Reference</span>
            </button>
          </div>

          {/* Active Campaign Direct Shortcuts */}
          {campaign && (
            <div className="space-y-1.5 pt-2 border-t border-[#1e2733]">
              <div className="px-2 flex items-center justify-between">
                <span className="text-[10px] font-mono-tabular uppercase tracking-[0.14em] text-[#64748b]">
                  Active Campaign
                </span>
                <span className="text-[10px] font-mono-tabular text-[#94a3b8]">
                  Cycle {campaign.cycle}
                </span>
              </div>

              <button
                type="button"
                onClick={() => runAndClose(() => onGoCampaign())}
                className="w-full px-3 py-2.5 rounded-xl bg-[#151d27] hover:bg-[#1b2532] border border-[#263242] flex items-center gap-2.5 text-left transition-colors"
              >
                <HouseCrest houseId={campaign.houseId} size={26} className="shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-white truncate">
                    {hotseat ? `${playerCount}P Hot-Seat Dominion` : campaign.gangName}
                  </div>
                  <div className="text-[10px] font-mono-tabular text-[#94a3b8] truncate">
                    {HOUSES[campaign.houseId].shortName} · {campaign.credits} Cr
                  </div>
                </div>
                <Play className="w-3.5 h-3.5 text-[#e89b2d] shrink-0" />
              </button>

              <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                {(
                  [
                    { id: 'map', label: 'Territories', Icon: Map },
                    { id: 'gang', label: 'Gang Roster', Icon: Users },
                    { id: 'market', label: 'Market & Stash', Icon: ShoppingBag },
                    { id: 'houses', label: '12 Houses', Icon: Building2 },
                  ] as const
                ).map(({ id, label, Icon }) => {
                  const isCurrent = currentScreen === 'campaign' && activeCampaignTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => runAndClose(() => onGoCampaign(id))}
                      className={`min-h-[38px] px-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 border transition-colors ${
                        isCurrent
                          ? 'bg-[#1f2937] border-[#e89b2d]/60 text-white'
                          : 'bg-[#131922] hover:bg-[#1b2431] border-[#222d3c] text-[#cbd5e1]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 text-[#e89b2d] shrink-0" />
                      <span className="truncate">{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </nav>

        {/* Bottom Tip */}
        <div className="px-4 py-3 pb-safe border-t border-[#1e2733] text-[11px] text-[#7c8ea3] leading-snug">
          Tip: Long-press (or right-click) any weapon, trait, armor, skill, or status for an instant rule reminder.
        </div>
      </aside>
    </div>
  );
}
