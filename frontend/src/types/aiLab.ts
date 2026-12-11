import type { AiPolicyDescDTO } from './game';

interface WinRate {
  win_rate: number;
}

interface IncompatibleModel {
  filename: string;
  reason: string;
}

interface TrainingSummary {
  display_name: string;
  total_episodes: number;
  total_train_seconds: number;
  final_vs_u0?: WinRate | null;
  eval_history?: { vs_random: WinRate; vs_heuristic: WinRate }[];
}

interface PowerMetric {
  power_id: string;
  name: string;
  category: string;
  base_cost: number;
  win_rate: number;
  activations_per_match: number;
}

interface BalanceReport {
  num_matches: number;
  rules_version: string;
  first_mover_win_rate: number;
  magic_outcome_flip_rate: number;
  avg_hands_per_match: number;
  power_metrics: PowerMetric[];
}

export interface AiLabDTO {
  rules_version: string;
  loaded_models: AiPolicyDescDTO[];
  incompatible_models: IncompatibleModel[];
  training_summary: { general_model?: TrainingSummary | null } | null;
  balance_report: BalanceReport | null;
}

export interface AiEvaluationDTO {
  evaluated_policy: AiPolicyDescDTO;
  opponent_policy: AiPolicyDescDTO;
  result: WinRate & {
    a_wins: number;
    b_wins: number;
    num_matches: number;
    avg_hands_per_match: number;
  };
}
