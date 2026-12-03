/**
 * Centralized Cognitive Reading-Time Budget, Experimental Pace Profiles & Exposure Telemetry
 * Arcane Poker v0.5.3 (Cognitive UX, Reading Time & Information Architecture)
 *
 * Architectural principle (see docs/COGNITIVE_UX_GUIDELINES.md):
 * - Permanent rules:
 *     1. Every temporary textual message MUST derive its duration from this centralized budget
 *        rather than scattered component constants.
 *     2. Enter/exit motion and fade intervals are NOT counted as full legible reading time.
 *     3. Visual animation speed (card deal/flip kinematics) is decoupled from reading duration.
 *     4. Reduced Motion disables animations without accelerating or auto-expiring reading.
 * - Experimental parameters:
 *     The CPS rates, orientation margins, and category floors below are experimental parameters
 *     calibrated for Arcane Poker's human playtesting evaluation (Moderate / Comfortable / Deliberate)
 *     and MUST NOT be treated as universal constants.
 */

export type AnimationSpeed = 'normal' | 'fast' | 'reduced';

export type ReadingProfileId = 'moderate' | 'comfortable' | 'deliberate';

export type MessageCategory =
  | 'priority_transfer'
  | 'trivial_action'
  | 'spell_cast'
  | 'strategic_detail'
  | 'phase_ceremony'
  | 'card_reveal'
  | 'visual_consequence';

export type CognitiveComplexity = 'low' | 'medium' | 'high';
export type PlayerFamiliarity = 'high' | 'medium' | 'low';
export type VisualCompetition = 'low' | 'medium' | 'high';
export type GazeShiftDistance = 'none' | 'short' | 'far';

export interface CognitiveMessageSpec {
  /** Primary visible text displayed to the player (used for character counting). */
  text: string;
  /** Optional secondary line displayed simultaneously in the same callout. */
  secondaryText?: string;
  /** Semantic category defining floors/ceilings and role on the table. */
  category: MessageCategory;
  /** Semantic density of the message (simple state vs tactical consequence). */
  complexity?: CognitiveComplexity;
  /** Expected player familiarity (recurring turn cues vs infrequent powers). */
  familiarity?: PlayerFamiliarity;
  /** Concurrent visual animation competition (e.g., 3D card flip or trajectory beam). */
  visualCompetition?: VisualCompetition;
  /** Expected eye saccade distance from the player's prior focus region. */
  gazeShift?: GazeShiftDistance;
  /** Whether the core information persists afterward (HUD, card badge, Chronicle). */
  hasPersistentFallback?: boolean;
  /** Whether the action was initiated directly by the human player (higher anticipation). */
  initiatedByPlayer?: boolean;
  /** Portion of the entrance animation during which text is still settling (<85% opacity or moving). */
  enterUnreadableMs?: number;
}

export interface CategoryBudgetBounds {
  minLegibleMs: number;
  maxLegibleMs: number;
}

export interface CognitiveReadingProfile {
  id: ReadingProfileId;
  code: 'A' | 'B' | 'C';
  name: string;
  shortLabel: string;
  description: string;
  /** Experimental reading rate baseline in characters per second (excluding fades/orientation). */
  baseCps: number;
  /** Base perceptual margin (ms) for visual onset detection, orienting saccade, and assimilation. */
  orientationBaseMs: number;
  /** Additional orientation time per gaze-shift tier (ms). */
  gazeShiftBonusMs: Record<GazeShiftDistance, number>;
  /** Additional cognitive buffer when competing visual motion runs simultaneously (ms). */
  competitionBonusMs: Record<VisualCompetition, number>;
  /** Category legible duration bounds (ms, steady fully-opaque text only). */
  categoryBounds: Record<MessageCategory, CategoryBudgetBounds>;
  /** Smooth visual closure (fade-out) executed AFTER steady legible window completes. */
  actionCloseMs: number;
  /** Calm neutral tabletop breath separating distinct events (Event Segmentation boundary). */
  neutralRestMs: number;
  /** Brief non-verbal pulse separating consecutive actions by the same opponent. */
  consecutiveChainRestMs: number;
  /** Pre-verdict live table card reveal hold during Showdown (before Verdict modal). */
  showdownTableRevealMs: number;
  /** Idle cleanup delay for standalone player actions that keep priority (e.g. instant Presságio). */
  idleSelfCalloutClearMs: number;
}

export interface ReadingBudgetResult {
  charCount: number;
  targetLegibleMs: number;
  enterOverheadMs: number;
  exitCloseMs: number;
  nominalBeatMs: number;
  effectiveCps: number;
  category: MessageCategory;
  profileId: ReadingProfileId;
}

export interface CognitiveExposureRecord {
  id: number;
  timestampMs: number;
  profileId: ReadingProfileId;
  animationSpeed: AnimationSpeed;
  beatPhase: string;
  eventKind: string;
  category: MessageCategory;
  headline: string;
  detail: string;
  charCount: number;
  plannedNominalMs: number;
  plannedLegibleMs: number;
  enterOverheadMs: number;
  measuredNominalMs: number | null;
  measuredLegibleMs: number | null;
  effectiveCps: number;
  concurrentPriorityCount: number;
  concurrentCalloutCount: number;
  skippedOrInterrupted: boolean;
}

export const DEFAULT_READING_PROFILE_ID: ReadingProfileId = 'comfortable';
export const READING_PROFILE_STORAGE_KEY = 'arcane_poker_reading_profile';
export const READING_PROFILE_EVENT = 'arcane:reading-profile-change';

const COMPLEXITY_CPS_DIVISOR: Record<CognitiveComplexity, number> = {
  low: 0.92,
  medium: 1.0,
  high: 1.18,
};

const COMPETITION_CPS_DIVISOR: Record<VisualCompetition, number> = {
  low: 1.0,
  medium: 1.08,
  high: 1.18,
};

const FAMILIARITY_FACTOR: Record<PlayerFamiliarity, number> = {
  high: 0.82,
  medium: 1.0,
  low: 1.16,
};

export const READING_PROFILES: Record<ReadingProfileId, CognitiveReadingProfile> = {
  moderate: {
    id: 'moderate',
    code: 'A',
    name: 'Moderada',
    shortLabel: 'Moderada',
    description:
      'Ritmo mais ágil, mantendo exposição legível objetiva nas ações e transições da mesa.',
    baseCps: 15.5,
    orientationBaseMs: 400,
    gazeShiftBonusMs: { none: 0, short: 110, far: 220 },
    competitionBonusMs: { low: 0, medium: 120, high: 260 },
    categoryBounds: {
      priority_transfer: { minLegibleMs: 800, maxLegibleMs: 1150 },
      trivial_action: { minLegibleMs: 1050, maxLegibleMs: 1500 },
      spell_cast: { minLegibleMs: 1650, maxLegibleMs: 2250 },
      strategic_detail: { minLegibleMs: 2100, maxLegibleMs: 2900 },
      phase_ceremony: { minLegibleMs: 1200, maxLegibleMs: 1550 },
      card_reveal: { minLegibleMs: 1100, maxLegibleMs: 1550 },
      visual_consequence: { minLegibleMs: 650, maxLegibleMs: 1000 },
    },
    actionCloseMs: 200,
    neutralRestMs: 160,
    consecutiveChainRestMs: 300,
    showdownTableRevealMs: 1650,
    idleSelfCalloutClearMs: 1750,
  },

  comfortable: {
    id: 'comfortable',
    code: 'B',
    name: 'Confortável',
    shortLabel: 'Confortável',
    description:
      'Exposição equilibrada para localizar, ler e assimilar cada acontecimento sem pressa.',
    baseCps: 13.0,
    orientationBaseMs: 560,
    gazeShiftBonusMs: { none: 0, short: 150, far: 300 },
    competitionBonusMs: { low: 0, medium: 170, high: 340 },
    categoryBounds: {
      priority_transfer: { minLegibleMs: 1000, maxLegibleMs: 1350 },
      trivial_action: { minLegibleMs: 1350, maxLegibleMs: 1950 },
      spell_cast: { minLegibleMs: 2050, maxLegibleMs: 2800 },
      strategic_detail: { minLegibleMs: 2600, maxLegibleMs: 3600 },
      phase_ceremony: { minLegibleMs: 1500, maxLegibleMs: 1950 },
      card_reveal: { minLegibleMs: 1450, maxLegibleMs: 2000 },
      visual_consequence: { minLegibleMs: 850, maxLegibleMs: 1200 },
    },
    actionCloseMs: 240,
    neutralRestMs: 220,
    consecutiveChainRestMs: 420,
    showdownTableRevealMs: 2050,
    idleSelfCalloutClearMs: 2300,
  },

  deliberate: {
    id: 'deliberate',
    code: 'C',
    name: 'Deliberada',
    shortLabel: 'Deliberada',
    description:
      'Ritmo mais tranquilo e pausado, ideal para acompanhar sequências encadeadas com folga.',
    baseCps: 10.8,
    orientationBaseMs: 740,
    gazeShiftBonusMs: { none: 0, short: 190, far: 380 },
    competitionBonusMs: { low: 0, medium: 220, high: 420 },
    categoryBounds: {
      priority_transfer: { minLegibleMs: 1250, maxLegibleMs: 1650 },
      trivial_action: { minLegibleMs: 1700, maxLegibleMs: 2400 },
      spell_cast: { minLegibleMs: 2550, maxLegibleMs: 3450 },
      strategic_detail: { minLegibleMs: 3200, maxLegibleMs: 4300 },
      phase_ceremony: { minLegibleMs: 1850, maxLegibleMs: 2400 },
      card_reveal: { minLegibleMs: 1800, maxLegibleMs: 2450 },
      visual_consequence: { minLegibleMs: 1050, maxLegibleMs: 1450 },
    },
    actionCloseMs: 290,
    neutralRestMs: 300,
    consecutiveChainRestMs: 560,
    showdownTableRevealMs: 2550,
    idleSelfCalloutClearMs: 2900,
  },
};

/**
 * Fast-mode ("Rápida") reading profile preserves the agile turbo experience for experienced
 * players while still flowing through the same centralized budgeting contract.
 */
export const FAST_READING_PROFILE: CognitiveReadingProfile = {
  id: 'moderate',
  code: 'A',
  name: 'Rápida (Turbo)',
  shortLabel: 'Rápida',
  description: 'Modo Rápida para veteranos: transições compactas preservando clareza espacial e VFX.',
  baseCps: 48.0,
  orientationBaseMs: 90,
  gazeShiftBonusMs: { none: 0, short: 20, far: 45 },
  competitionBonusMs: { low: 0, medium: 30, high: 60 },
  categoryBounds: {
    priority_transfer: { minLegibleMs: 0, maxLegibleMs: 0 },
    trivial_action: { minLegibleMs: 160, maxLegibleMs: 240 },
    spell_cast: { minLegibleMs: 280, maxLegibleMs: 400 },
    strategic_detail: { minLegibleMs: 340, maxLegibleMs: 480 },
    phase_ceremony: { minLegibleMs: 0, maxLegibleMs: 0 },
    card_reveal: { minLegibleMs: 260, maxLegibleMs: 380 },
    visual_consequence: { minLegibleMs: 160, maxLegibleMs: 260 },
  },
  actionCloseMs: 50,
  neutralRestMs: 0,
  consecutiveChainRestMs: 65,
  showdownTableRevealMs: 480,
  idleSelfCalloutClearMs: 520,
};

export const ORDERED_READING_PROFILES: readonly CognitiveReadingProfile[] = [
  READING_PROFILES.moderate,
  READING_PROFILES.comfortable,
  READING_PROFILES.deliberate,
];

export function countReadableCharacters(primary: string, secondary?: string): number {
  const combined = [primary, secondary].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  return combined.length;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Computes the nominal beat duration and effective steady legible duration for any temporary
 * textual presentation on the table.
 *
 * Formula (experimental for Arcane Poker):
 *   effectiveCps = baseCps / (complexityDivisor * competitionDivisor)
 *   rawReadMs    = (charCount / effectiveCps) * 1000
 *   perceptualMs = orientationBaseMs + gazeShiftBonusMs + competitionBonusMs
 *   modulatedMs  = (rawReadMs + perceptualMs) * familiarityFactor * persistenceFactor * selfFactor
 *   legibleMs    = clamp(max(categoryMin, modulatedMs), categoryMin, categoryMax)
 *   nominalMs    = enterUnreadableMs + legibleMs   (exit fade is budgeted separately in action_close)
 */
export function computeReadingBudget(
  spec: CognitiveMessageSpec,
  profile: CognitiveReadingProfile = resolveActiveReadingProfile(),
  speed: AnimationSpeed = 'normal',
): ReadingBudgetResult {
  const activeProfile = speed === 'fast' ? FAST_READING_PROFILE : profile;
  const charCount = countReadableCharacters(spec.text, spec.secondaryText);
  const bounds = activeProfile.categoryBounds[spec.category];

  if (bounds.maxLegibleMs === 0) {
    return {
      charCount,
      targetLegibleMs: 0,
      enterOverheadMs: 0,
      exitCloseMs: 0,
      nominalBeatMs: 0,
      effectiveCps: 0,
      category: spec.category,
      profileId: activeProfile.id,
    };
  }

  const complexity = spec.complexity ?? 'medium';
  const familiarity = spec.familiarity ?? 'medium';
  const competition = spec.visualCompetition ?? 'low';
  const gazeShift = spec.gazeShift ?? 'short';
  const rawEnterMs = Math.max(0, Math.round(spec.enterUnreadableMs ?? 150));
  const enterOverheadMs =
    speed === 'reduced' ? 0 : speed === 'fast' ? Math.round(rawEnterMs * 0.45) : rawEnterMs;

  const adjustedCps =
    activeProfile.baseCps / (COMPLEXITY_CPS_DIVISOR[complexity] * COMPETITION_CPS_DIVISOR[competition]);
  const rawReadMs = charCount > 0 ? (charCount / adjustedCps) * 1000 : 0;
  const perceptualMarginMs =
    activeProfile.orientationBaseMs +
    activeProfile.gazeShiftBonusMs[gazeShift] +
    activeProfile.competitionBonusMs[competition];

  const persistenceFactor = spec.hasPersistentFallback ? 0.94 : 1.06;
  const selfInitiatedFactor = spec.initiatedByPlayer ? 0.84 : 1.0;

  const estimatedLegibleMs =
    (rawReadMs + perceptualMarginMs) *
    FAMILIARITY_FACTOR[familiarity] *
    persistenceFactor *
    selfInitiatedFactor;

  const targetLegibleMs = Math.round(
    clamp(Math.max(bounds.minLegibleMs, estimatedLegibleMs), bounds.minLegibleMs, bounds.maxLegibleMs),
  );
  const nominalBeatMs = enterOverheadMs + targetLegibleMs;
  const effectiveCps =
    charCount > 0 && targetLegibleMs > 0
      ? Number(((charCount * 1000) / targetLegibleMs).toFixed(2))
      : 0;

  return {
    charCount,
    targetLegibleMs,
    enterOverheadMs,
    exitCloseMs: activeProfile.actionCloseMs,
    nominalBeatMs,
    effectiveCps,
    category: spec.category,
    profileId: activeProfile.id,
  };
}

export function isReadingProfileId(value: string | null | undefined): value is ReadingProfileId {
  return value === 'moderate' || value === 'comfortable' || value === 'deliberate';
}

export function resolveActiveReadingProfileId(): ReadingProfileId {
  if (typeof window !== 'undefined') {
    const winProf = (window as unknown as { __ARCANE_READING_PROFILE?: string }).__ARCANE_READING_PROFILE;
    if (isReadingProfileId(winProf)) {
      return winProf;
    }
    try {
      const param = new URLSearchParams(window.location.search).get('reading');
      if (isReadingProfileId(param)) {
        return param;
      }
      const stored = window.localStorage.getItem(READING_PROFILE_STORAGE_KEY);
      if (isReadingProfileId(stored)) {
        return stored;
      }
    } catch {
      // Ignore restricted URL/storage environments
    }
  }
  return DEFAULT_READING_PROFILE_ID;
}

export function resolveActiveReadingProfile(): CognitiveReadingProfile {
  return READING_PROFILES[resolveActiveReadingProfileId()];
}

export function setActiveReadingProfileId(profileId: ReadingProfileId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(READING_PROFILE_STORAGE_KEY, profileId);
  } catch {
    // Ignore storage quota or privacy restrictions
  }
  (window as unknown as { __ARCANE_READING_PROFILE?: string }).__ARCANE_READING_PROFILE = profileId;
  window.dispatchEvent(new CustomEvent<ReadingProfileId>(READING_PROFILE_EVENT, { detail: profileId }));
}

/**
 * Runtime cognitive UX exposure tracker attached to `window.__arcaneCognitiveTelemetry`
 * for precise instrumentation of actual legible exposure, CPS, and redundancy checks.
 */
class CognitiveTelemetryStore {
  private records: CognitiveExposureRecord[] = [];
  private activeId: number | null = null;
  private activeStartedAtMs = 0;
  private pausedAccumMs = 0;
  private pauseStartedAtMs: number | null = null;
  private nextId = 1;

  startExposure(entry: {
    profileId: ReadingProfileId;
    animationSpeed: AnimationSpeed;
    beatPhase: string;
    eventKind: string;
    category: MessageCategory;
    headline: string;
    detail?: string;
    plannedNominalMs: number;
    plannedLegibleMs: number;
    enterOverheadMs: number;
    concurrentPriorityCount: number;
    concurrentCalloutCount: number;
  }): number {
    this.finishActive(false);
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const charCount = countReadableCharacters(entry.headline, entry.detail);
    const effectiveCps =
      charCount > 0 && entry.plannedLegibleMs > 0
        ? Number(((charCount * 1000) / entry.plannedLegibleMs).toFixed(2))
        : 0;
    const id = this.nextId++;
    this.records.push({
      id,
      timestampMs: Math.round(now),
      profileId: entry.profileId,
      animationSpeed: entry.animationSpeed,
      beatPhase: entry.beatPhase,
      eventKind: entry.eventKind,
      category: entry.category,
      headline: entry.headline,
      detail: entry.detail || '',
      charCount,
      plannedNominalMs: entry.plannedNominalMs,
      plannedLegibleMs: entry.plannedLegibleMs,
      enterOverheadMs: entry.enterOverheadMs,
      measuredNominalMs: null,
      measuredLegibleMs: null,
      effectiveCps,
      concurrentPriorityCount: entry.concurrentPriorityCount,
      concurrentCalloutCount: entry.concurrentCalloutCount,
      skippedOrInterrupted: false,
    });
    if (this.records.length > 250) {
      this.records = this.records.slice(-250);
    }
    this.activeId = id;
    this.activeStartedAtMs = now;
    this.pausedAccumMs = 0;
    this.pauseStartedAtMs = null;
    return id;
  }

  markPaused(paused: boolean): void {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (paused && this.pauseStartedAtMs === null) {
      this.pauseStartedAtMs = now;
    } else if (!paused && this.pauseStartedAtMs !== null) {
      this.pausedAccumMs += Math.max(0, now - this.pauseStartedAtMs);
      this.pauseStartedAtMs = null;
    }
  }

  finishActive(skippedOrInterrupted = false): void {
    if (this.activeId === null) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (this.pauseStartedAtMs !== null) {
      this.pausedAccumMs += Math.max(0, now - this.pauseStartedAtMs);
      this.pauseStartedAtMs = null;
    }
    const idx = this.records.findIndex((r) => r.id === this.activeId);
    if (idx !== -1) {
      const rec = this.records[idx];
      const measuredNominalMs = Math.max(0, Math.round(now - this.activeStartedAtMs));
      const measuredLegibleMs = Math.max(0, measuredNominalMs - rec.enterOverheadMs);
      const effectiveCps =
        rec.charCount > 0 && measuredLegibleMs > 0
          ? Number(((rec.charCount * 1000) / measuredLegibleMs).toFixed(2))
          : rec.effectiveCps;
      this.records[idx] = {
        ...rec,
        measuredNominalMs,
        measuredLegibleMs,
        effectiveCps,
        skippedOrInterrupted,
      };
    }
    this.activeId = null;
  }

  getRecords(): CognitiveExposureRecord[] {
    return this.records.map((r) => ({ ...r }));
  }

  clear(): void {
    this.records = [];
    this.activeId = null;
    this.pausedAccumMs = 0;
    this.pauseStartedAtMs = null;
  }

  getSummary() {
    const completed = this.records.filter((r) => r.charCount > 0 && !r.skippedOrInterrupted);
    const maxCps = completed.reduce((acc, r) => Math.max(acc, r.effectiveCps), 0);
    const avgCps =
      completed.length > 0
        ? Number((completed.reduce((acc, r) => acc + r.effectiveCps, 0) / completed.length).toFixed(2))
        : 0;
    const maxConcurrentPriority = this.records.reduce(
      (acc, r) => Math.max(acc, r.concurrentPriorityCount),
      0,
    );
    const maxConcurrentCallouts = this.records.reduce(
      (acc, r) => Math.max(acc, r.concurrentCalloutCount),
      0,
    );
    return {
      totalRecords: this.records.length,
      textualRecords: completed.length,
      maxEffectiveCps: maxCps,
      avgEffectiveCps: avgCps,
      maxConcurrentPriority,
      maxConcurrentCallouts,
      activeProfileId: resolveActiveReadingProfileId(),
    };
  }
}

export const cognitiveTelemetry = new CognitiveTelemetryStore();

if (typeof window !== 'undefined') {
  (window as unknown as { __arcaneCognitiveTelemetry?: CognitiveTelemetryStore }).__arcaneCognitiveTelemetry =
    cognitiveTelemetry;
}
