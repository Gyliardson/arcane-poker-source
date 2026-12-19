import type { ActionDTO, JourneyOverviewDTO } from '../types/game';

export const PRACTICE_VERSION = 1;
export const GUIDANCE_VERSION = 2;
export const onboardingEnabled = import.meta.env.MODE === 'qa' || import.meta.env.VITE_CHRONICLES_ONBOARDING === '1';
const key = 'arcane_poker_chronicles_onboarding_v1';

export type PracticeCommand =
  | ({ kind: 'action' } & ActionDTO)
  | { kind: 'next_hand'; hand_number: number; reserve_power?: string };

export interface OnboardingProgress {
  status: 'ready' | 'playing' | 'completed' | 'skipped' | 'disabled';
  history: PracticeCommand[];
  dismissed: string[];
  guideIndex?: number;
  guidanceVersion?: number;
}

const scopedKey = (scope?: string) => scope ? `${key}:${scope}` : key;

export function readOnboarding(scope?: string): OnboardingProgress {
  try {
    const saved = JSON.parse(localStorage.getItem(scopedKey(scope)) ?? 'null');
    if (saved && ['ready', 'playing', 'completed', 'skipped', 'disabled'].includes(saved.status)
      && Array.isArray(saved.history) && saved.history.length <= 128
      && saved.history.every((item: PracticeCommand | null) =>
        item?.kind === 'action' ? typeof item.type === 'string'
          : item?.kind === 'next_hand' && Number.isInteger(item.hand_number))
      && Array.isArray(saved.dismissed) && saved.dismissed.every((id: unknown) => typeof id === 'string')) {
      const { guideIndex, guidanceVersion, ...rest } = saved;
      const savedVersion = Number.isInteger(guidanceVersion) ? guidanceVersion : 1;
      // Upgrade players from pre-v2 text ribbons so the new guided chamber tours appear once,
      // while always respecting an explicit opt-out ('disabled').
      const migratedDismissed = saved.status !== 'disabled' && savedVersion < GUIDANCE_VERSION
        ? []
        : Array.from(new Set(rest.dismissed as string[]));
      const base: OnboardingProgress = {
        status: rest.status,
        history: rest.history,
        dismissed: migratedDismissed,
        guidanceVersion: GUIDANCE_VERSION,
      };
      return Number.isInteger(guideIndex) && guideIndex >= 0 ? { ...base, guideIndex } : base;
    }
  } catch {
    // An unreadable browser preference falls back to a fresh introduction.
  }
  return { status: 'ready', history: [], dismissed: [], guidanceVersion: GUIDANCE_VERSION };
}

export function writeOnboarding(progress: OnboardingProgress, scope?: string) {
  try {
    const payload: OnboardingProgress = {
      ...progress,
      dismissed: Array.from(new Set(progress.dismissed)),
      guidanceVersion: GUIDANCE_VERSION,
    };
    localStorage.setItem(scopedKey(scope), JSON.stringify(payload));
  } catch {
    // Practice remains playable with storage blocked.
  }
}

export function startOrRestartIntro(
  progress: OnboardingProgress,
  history: PracticeCommand[],
  guideIndex: number | undefined,
  reset: boolean,
): OnboardingProgress {
  return {
    status: 'playing',
    history,
    guideIndex: reset ? 0 : guideIndex,
    dismissed: reset ? [] : Array.from(new Set(progress.dismissed)),
    guidanceVersion: GUIDANCE_VERSION,
  };
}

export function completeIntroDuel(progress: OnboardingProgress): OnboardingProgress {
  return {
    status: 'completed',
    history: [],
    dismissed: Array.from(new Set(progress.dismissed)),
    guidanceVersion: GUIDANCE_VERSION,
  };
}

export function skipIntroDuel(progress: OnboardingProgress): OnboardingProgress {
  return {
    status: 'skipped',
    history: [],
    dismissed: Array.from(new Set(progress.dismissed)),
    guidanceVersion: GUIDANCE_VERSION,
  };
}

export function disableAllOnboarding(progress: OnboardingProgress): OnboardingProgress {
  return {
    status: 'disabled',
    history: [],
    dismissed: Array.from(new Set(progress.dismissed)),
    guidanceVersion: GUIDANCE_VERSION,
  };
}

export function dismissChamberLesson(progress: OnboardingProgress, lessonId: string): OnboardingProgress {
  if (progress.dismissed.includes(lessonId)) {
    return { ...progress, guidanceVersion: GUIDANCE_VERSION };
  }
  return {
    ...progress,
    dismissed: [...progress.dismissed, lessonId],
    guidanceVersion: GUIDANCE_VERSION,
  };
}

export function clearOnboarding(scope: string) {
  try {
    localStorage.removeItem(scopedKey(scope));
  } catch {
    // Storage can be unavailable in private contexts.
  }
}

export function isNewToJourneys(overview: JourneyOverviewDTO | null, unauthenticated: boolean) {
  if (!overview) return unauthenticated;
  const records = overview.records;
  return !overview.chronicle && !overview.expedition && !overview.records_issue
    && !records?.total_duels_won && !records?.best_acts_completed
    && !records?.chronicles_completed && !records?.total_expeditions_finished && !records?.recent_runs?.length;
}

type TeachingEvent = { type: 'journey_stage'; stage: string | null };
const lessons = [
  { id: 'core', event: { type: 'journey_stage', stage: 'initial_core' } },
  { id: 'draft', event: { type: 'journey_stage', stage: 'initial_draft' } },
  { id: 'map', event: { type: 'journey_stage', stage: 'map' } },
  { id: 'prep', event: { type: 'journey_stage', stage: 'prep' } },
  { id: 'reward', event: { type: 'journey_stage', stage: 'reward' } },
  { id: 'merchant', event: { type: 'journey_stage', stage: 'merchant' } },
  { id: 'event', event: { type: 'journey_stage', stage: 'event' } },
] as const;

export function lessonFor(event: TeachingEvent, progress: OnboardingProgress) {
  if (progress.status === 'disabled') return;
  return lessons.find(lesson => !progress.dismissed.includes(lesson.id)
    && lesson.event.type === event.type && lesson.event.stage === event.stage)?.id;
}
