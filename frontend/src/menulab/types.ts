/**
 * Goal 07.2A - Shared contract for the three experimental main-menu proposals.
 *
 * Every proposal consumes the same view-model so that artistic freedom is limited only by
 * presentation, never by data access. No proposal talks to the backend or the rules engine.
 */

export type ModeId = 'expedition' | 'chronicle' | 'duel';

export interface MenuMode {
  id: ModeId;
  /** Primary label shown on the object / door / card. */
  title: string;
  /** One short line that explains the mode (never more than ~48 characters). */
  kicker: string;
  /** Optional second line. Proposals decide whether to show it. */
  blurb: string;
  /** Whether a run of this kind is already in progress. */
  inProgress: boolean;
  /** Natural-language progress hint such as "Ato 1" (null when not applicable). */
  progressLabel: string | null;
  disabled: boolean;
  /** Same data-testid the official menu uses, so navigation tests transfer. */
  testId: string;
  onSelect: () => void;
}

export interface MenuUtility {
  id: 'codex' | 'settings' | 'dev';
  label: string;
  testId: string;
  title: string;
  onSelect: () => void;
}

export interface MenuRecords {
  bestActs: number;
  duelsWon: number;
  bestStreak: number;
  bossesDefeated: number;
  voluntaryEnds: number;
  chroniclesCompleted: number;
}

export interface MenuModel {
  modes: Record<ModeId, MenuMode>;
  /** Only present when an expedition is already in progress. */
  newExpedition: { label: string; testId: string; disabled: boolean; onSelect: () => void } | null;
  utilities: MenuUtility[];
  records: MenuRecords;
  /** Plain-text summary of the records for assistive technology. */
  recordsSummary: string;
}

export interface ProposalProps {
  model: MenuModel;
  /** True when the player selected Movimento Reduzido or the OS asks for reduced motion. */
  reducedMotion: boolean;
}

export type ProposalId = 'current' | 'a' | 'b' | 'c';

export interface ProposalMeta {
  id: ProposalId;
  shortLabel: string;
  name: string;
  tagline: string;
}

export const PROPOSALS: readonly ProposalMeta[] = [
  { id: 'current', shortLabel: 'Histórico', name: 'Menu histórico (07.1)', tagline: 'Referência histórica corrigida do Goal 07.1.' },
  { id: 'a', shortLabel: 'A', name: 'Mesa do Cartomante', tagline: 'Arquivo experimental: objetos físicos sobre mesa.' },
  { id: 'b', shortLabel: 'B', name: 'Portal do Véu (Oficial)', tagline: 'Direção artística oficial promovida no Goal 07.2B.' },
  { id: 'c', shortLabel: 'C', name: 'Mão Arcana', tagline: 'Arquivo experimental: composição gráfica com cartas.' },
] as const;
