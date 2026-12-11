import { AiDifficulty, SkirmishState } from '../types/game';

const ACTIVE_SKIRMISH_KEY = 'underhive_active_skirmish_v1';
const AI_DIFFICULTY_PREF_KEY = 'underhive_ai_difficulty_v1';

export interface SavedSkirmishSession {
  state: SkirmishState;
  isCampaignBattle: boolean;
  savedAt: number;
}

export function saveActiveSkirmish(state: SkirmishState, isCampaignBattle: boolean): void {
  if (state.status !== 'active') {
    clearActiveSkirmish();
    return;
  }
  try {
    // Strip transient VFX so resuming doesn't replay an old explosion/muzzle flash
    const sanitized: SkirmishState = {
      ...state,
      lastVfx: null,
      actionMode: 'select',
      pendingCardId: null,
      pendingWyrdPower: null,
    };
    const payload: SavedSkirmishSession = {
      state: sanitized,
      isCampaignBattle,
      savedAt: Date.now(),
    };
    localStorage.setItem(ACTIVE_SKIRMISH_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function loadActiveSkirmish(): SavedSkirmishSession | null {
  try {
    const raw = localStorage.getItem(ACTIVE_SKIRMISH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedSkirmishSession;
    if (
      !parsed ||
      !parsed.state ||
      parsed.state.status !== 'active' ||
      !parsed.state.arena ||
      !Array.isArray(parsed.state.fighters) ||
      parsed.state.fighters.length === 0
    ) {
      clearActiveSkirmish();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearActiveSkirmish(): void {
  try {
    localStorage.removeItem(ACTIVE_SKIRMISH_KEY);
  } catch {
    // Ignore storage failures
  }
}

export function loadAiDifficultyPref(): AiDifficulty {
  try {
    const raw = localStorage.getItem(AI_DIFFICULTY_PREF_KEY);
    if (raw === 'recruit' || raw === 'ganger' || raw === 'veteran') return raw;
  } catch {
    // Ignore
  }
  return 'ganger';
}

export function saveAiDifficultyPref(difficulty: AiDifficulty): void {
  try {
    localStorage.setItem(AI_DIFFICULTY_PREF_KEY, difficulty);
  } catch {
    // Ignore
  }
}
