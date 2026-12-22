import { Check, ChevronRight, Compass, X } from 'lucide-react';
import { SkirmishState } from '../types/game';

export type TutorialHighlightAction =
  | 'deploy'
  | 'move'
  | 'shoot'
  | 'aim'
  | 'overwatch'
  | 'end'
  | null;

export interface TutorialStepDef {
  id: string;
  title: string;
  tip: string;
  highlight: TutorialHighlightAction;
}

export const TUTORIAL_STEPS: TutorialStepDef[] = [
  {
    id: 'deploy',
    title: 'Deploy & Survey Sector',
    tip: 'Click any fighter then tap a blue tile to adjust positions. Press Start Battle when ready.',
    highlight: 'deploy',
  },
  {
    id: 'move',
    title: 'Move Into Cover',
    tip: 'Select a ready fighter, choose Move, and position beside crates or barricades for Cover (-1 to -2 Hit). Fighters shoot at what is in front of them, so watch which way they face.',
    highlight: 'move',
  },
  {
    id: 'preview',
    title: 'Read Live 3D Shot Odds',
    tip: 'Switch to Shoot and hover any enemy miniature to inspect the 3D laser sightline, Cover, Wound, and Save odds.',
    highlight: 'shoot',
  },
  {
    id: 'shoot',
    title: 'Open Fire & Watch the Dice',
    tip: 'Click an enemy to fire (or use Aim first for +1 Hit). Watch the Dice Tray resolve Hit, Wound, Save, and Injury.',
    highlight: 'aim',
  },
  {
    id: 'tactics',
    title: 'Overwatch or Close Combat',
    tip: 'Charge into contact to Fight. Fighters with the Overwatch skill can wait and shoot the first enemy who acts in sight.',
    highlight: 'overwatch',
  },
  {
    id: 'activation',
    title: 'Alternating Activations',
    tip: 'Each fighter spends 2 AP per round. Finish their actions (or tap End Activation) to hand priority across the board.',
    highlight: 'end',
  },
];

interface TutorialCoachProps {
  visible: boolean;
  stepIndex: number;
  state: SkirmishState;
  onSkipStep: () => void;
  onDismiss: () => void;
}

export function TutorialCoach({
  visible,
  stepIndex,
  onSkipStep,
  onDismiss,
}: TutorialCoachProps) {
  if (!visible) return null;

  const isComplete = stepIndex >= TUTORIAL_STEPS.length;
  const current = !isComplete ? TUTORIAL_STEPS[stepIndex] : null;

  return (
    <div
      className="pointer-events-auto w-[284px] sm:w-[316px] rounded-xl bg-[#0d1117]/95 border border-[#2b3746] shadow-2xl overflow-hidden transition-all duration-150"
      role="region"
      aria-label="Tactical Tutorial Coach"
    >
      <div className="px-3 py-2 border-b border-[#1e2733] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Compass className="w-3.5 h-3.5 text-[#e89b2d] shrink-0" />
          <span className="text-[11px] font-semibold text-white truncate">
            {isComplete ? 'Tactical Briefing Complete' : `Tactical Coach`}
          </span>
          {!isComplete && (
            <span className="font-mono-tabular text-[10px] text-[#e89b2d] shrink-0">
              {stepIndex + 1}/{TUTORIAL_STEPS.length}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="w-6 h-6 rounded border border-[#252f3b] hover:border-[#3c4b5e] text-[#94a3b8] hover:text-white flex items-center justify-center transition-colors"
          aria-label="Hide tutorial coach"
          title="Hide Tutorial Coach"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Hairline progress bar */}
      <div className="h-[2px] w-full bg-[#1a222c]">
        <div
          className="h-full bg-[#e89b2d] transition-all duration-200"
          style={{
            width: `${Math.min(100, Math.round((stepIndex / TUTORIAL_STEPS.length) * 100))}%`,
          }}
        />
      </div>

      {isComplete ? (
        <div className="p-3 space-y-2.5">
          <div className="flex items-start gap-2 text-xs text-[#cbd5e1]">
            <Check className="w-4 h-4 text-[#4ade80] shrink-0 mt-0.5" />
            <span>
              You know the core Underhive cadence: Cover, 3D Sightlines, Dice Resolution, and Alternating Activations.
            </span>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onDismiss}
              className="h-7 px-3 rounded-lg bg-[#e89b2d] hover:bg-[#f2a93f] text-[#0e1114] text-[11px] font-bold transition-colors"
            >
              Finish
            </button>
          </div>
        </div>
      ) : (
        current && (
          <div className="p-3 space-y-2.5">
            <div>
              <div className="text-xs font-bold text-white">{current.title}</div>
              <p className="text-[11px] text-[#9fb0c2] leading-relaxed mt-1">{current.tip}</p>
            </div>
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <button
                type="button"
                onClick={onDismiss}
                className="text-[11px] text-[#7c8c9e] hover:text-white transition-colors"
              >
                Hide Coach
              </button>
              <button
                type="button"
                onClick={onSkipStep}
                className="h-7 px-2.5 rounded-lg bg-[#161e29] hover:bg-[#1e2938] border border-[#2b3746] text-[11px] font-semibold text-[#e2e8f0] flex items-center gap-1 transition-colors"
              >
                <span>Skip Step</span>
                <ChevronRight className="w-3 h-3 text-[#e89b2d]" />
              </button>
            </div>
          </div>
        )
      )}
    </div>
  );
}
