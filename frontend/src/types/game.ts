import type { MessageParams } from '../i18n';

export type PowerCategory = 'manipulation' | 'information' | 'protection' | 'interference';
export type Phase =
  | 'flop'
  | 'turn'
  | 'river'
  | 'despertar'
  | 'revelacao'
  | 'convergencia'
  | 'ascensao'
  | 'destino'
  | 'showdown';
export type DecisionType =
  | 'normal'
  | 'reaction'
  | 'escolha_arcana'
  | 'oraculo'
  | 'investida_arcana'
  | 'transmutacao_scry'
  | 'hand_complete'
  | 'match_complete';
export type RunStage = 'draft' | 'equip' | 'match' | 'reward' | 'event' | 'victory' | 'defeat';

export interface CardDTO {
  id: number;
  code: string;
  rank: number;
  rank_label: string;
  suit: 'C' | 'D' | 'H' | 'S';
  suit_symbol: string;
  label: string;
}

export interface HandEvalDTO {
  category: number;
  category_key: string;
  name: string;
  tiebreakers: number[];
  best_five: CardDTO[];
  used_private_ids?: number[];
  used_community_ids?: number[];
  unused_private_ids?: number[];
  sealed_card_used?: boolean;
  sealed_card_in_any_optimum?: boolean;
  composition_rule?: 'free' | 'exact_2_plus_3';
}

export interface PowerCatalogItem {
  id: string;
  text_id?: string;
  name: string;
  category: PowerCategory;
  base_cost: number;
  phase_costs?: Partial<Record<Phase, number>>;
  valid_phases: string[];
  valid_phase_labels?: string[];
  grants_focus: boolean;
  is_reactive: boolean;
  consumes_phase_action?: boolean;
  summary: string;
  rules_detail: string;
  unlocked: boolean;
  upgrade_id?: string;
  upgrade_text_id?: string;
  upgrade_name?: string;
  upgrade_summary?: string;
}

export interface ModifierItem {
  id: string;
  name: string;
  description: string;
  unlocked?: boolean;
}

export interface ArchetypeItem {
  id: string;
  name: string;
  title: string;
  description: string;
  signature_powers?: string[];
  accent_color: string;
}

export interface UnlockItem {
  id: string;
  kind: string;
  target_id: string;
  name: string;
  description: string;
  condition_text: string;
  unlocked: boolean;
}

export interface ActionDTO {
  type:
    | 'pass'
    | 'concentrate'
    | 'use_power'
    | 'react_pass'
    | 'react_power'
    | 'choose_escolha_arcana'
    | 'choose_oraculo_order'
    | 'choose_investida'
    | 'choose_transmutacao_scry';
  power_id?: string | null;
  target_slot?: number | null;
  secondary_index?: number | null;
}

export interface PowerAvailabilityDTO {
  power_id: string;
  available: boolean;
  effective_cost: number;
  focus_discounted: boolean;
  catalyst_discounted?: boolean;
  copied_power_id: string | null;
  disabled_reason: string | null;
  disabled_reason_key?: string | null;
  disabled_reason_params?: MessageParams;
  legal_actions: ActionDTO[];
  consumes_phase_action?: boolean;
}

export interface PublicLogEntryDTO {
  seq: number;
  hand_number: number;
  phase: Phase;
  actor_id: number | null;
  event_type: string;
  message: string;
  message_key?: string | null;
  message_params?: MessageParams;
  power_id: string | null;
  effective_power_id: string | null;
  target_slot: number | null;
  cancelled: boolean;
}

export interface HandResultDTO {
  hand_number: number;
  winner: number; // 0 = player, 1 = opp, -1 = tie
  p0_hand: CardDTO[];
  p1_hand: CardDTO[];
  community: CardDTO[];
  p0_eval: HandEvalDTO;
  p1_eval: HandEvalDTO;
  scores_after: [number, number];
  comparison_explanation: string;
  comparison_detail?: { kind: 'tie' | 'category' | 'unavailable' } | {
    kind: 'rank';
    metric: string;
    winning_rank: string;
    losing_rank: string;
    winning_cards: number[];
    losing_cards: number[];
  };
  composition_mode?: 'free' | 'exact_2_plus_3';
}

export interface PhaseOrderItemDTO {
  id: Phase;
  label: string;
  target_community_count: number;
  reveals_sealed?: boolean;
}

export type ConcentrateMode = 'once' | 'capacity' | 'spend_focus';

type ArcanaRefill = { carried: number; recovered: number };
type HandArcanaRefill = { me: ArcanaRefill; opponent: ArcanaRefill };

export interface StepSnapshotDTO {
  effects?: PersistentPowerEffect[];
  pact_credits?: { me: number; opponent: number };
  hand_number: number;
  phase: Phase;
  phase_index?: number;
  decision_type: DecisionType;
  active_player_is_me: boolean;
  first_actor_of_phase_is_me: boolean;
  max_powers_per_hand: number | null;
  is_finished: boolean;
  awaiting_next_hand: boolean;
  winner_is_me: boolean | null;
  arcana_refill?: HandArcanaRefill | null;
  scores: { me: number; opponent: number };
  me: {
    hand: (CardDTO | null)[];
    sealed_slots?: number[];
    sealed_opened_slots?: number[];
    arcana: number;
    max_arcana: number;
    powers_used: number;
    concentrated: boolean;
    acted_this_phase: boolean;
    focus: number;
    max_focus?: number;
    concentrate_preserves_focus?: boolean;
    active_artifacts?: string[];
    catalyst_charges?: number;
    silenced: boolean;
    shielded_slots: number[];
    known_by_opponent_slots?: number[];
    discarded_private: CardDTO[];
    used_powers: string[];
    current_eval: HandEvalDTO | null;
    eval_unavailable_reason?: string | null;
  };
  opponent: {
    hand_visible: (CardDTO | null)[];
    sealed_slots?: number[];
    arcana: number;
    max_arcana?: number;
    active_artifacts?: string[];
    guardian_ready?: boolean;
    powers_used: number;
    concentrated: boolean;
    acted_this_phase: boolean;
    focus: number;
    catalyst_charges?: number;
    silenced: boolean;
    shielded_slots: number[];
    discarded_private_count: number;
    known_powers: string[];
    power_history?: OpponentPowerObservation[];
    used_powers: string[];
    last_non_mirror_power: string | null;
  };
  board: {
    community: CardDTO[];
    anchored_slots: number[];
    deck_remaining_count: number;
    public_discard: CardDTO[];
  };
  private_intel: {
    deck_predictions: { offset_from_top: number; card: CardDTO }[];
    pending_choice_cards: CardDTO[] | null;
    pending_choice_target_slot?: number | null;
  };
  pending_reaction: {
    power_id: string;
    source_power_id?: string;
    requested_suit?: CardDTO['suit'];
    target_slot: number;
    allowed_reaction_power: string | null;
    actor_is_me: boolean;
  } | null;
}

export interface StepEventDTO {
  seq: number;
  log_seq: number;
  hand_number: number;
  phase: Phase;
  kind:
    | 'hand_start'
    | 'pass'
    | 'concentrate'
    | 'power_announced'
    | 'power_started'
    | 'power_resolved'
    | 'reaction_passed'
    | 'reaction_blocked'
    | 'phase_advance'
    | 'sealed_reveal'
    | 'showdown'
    | string;
  actor_is_me: boolean | null;
  first_actor_is_me: boolean | null;
  power_id: string | null;
  effective_power_id: string | null;
  consumes_phase_action: boolean | null;
  allowed_reaction_power: string | null;
  blocked_source_power_id: string | null;
  blocked_effective_power_id: string | null;
  ward_applied: 'shield' | 'anchor' | null;
  removed_power_id?: string;
  requested_suit?: CardDTO['suit'];
  guardian_ability_id?: string;
  target_zone: 'my_hand' | 'opp_hand' | 'board' | 'deck' | 'my_hero' | 'opp_hero' | 'my_arcana' | 'opp_arcana' | null;
  target_slot: number | null;
  cost_paid: number | null;
  arcana_before: number | null;
  arcana_after: number | null;
  focus_before: number | null;
  focus_after: number | null;
  focus_discounted: boolean;
  catalyst_discounted?: boolean;
  focus_gained: boolean;
  focus_capped: boolean;
  expired_silence: boolean;
  cancelled: boolean;
  cleared_shield: boolean;
  cleared_reveal: boolean;
  invalidated_prediction: boolean;
  was_predicted: boolean;
  oracle_order_kept: boolean | null;
  scry_kept_top?: boolean;
  from_phase: Phase | null;
  to_phase: Phase | null;
  community_slot: number | null;
  community_slots?: number[] | null;
  sealed_slot?: number | null;
  old_card: CardDTO | null;
  new_card: CardDTO | null;
  public_discard_card: CardDTO | null;
  revealed_card: CardDTO | null;
  revealed_cards?: CardDTO[] | null;
  winner_is_me: boolean | null;
  winner_tie: boolean;
  scores_after: [number, number] | null;
  comparison_explanation: string | null;
  log_message: string | null;
  message_key?: string | null;
  message_params?: MessageParams;
  snapshot: StepSnapshotDTO | null;
}

export interface LegacyRunNoticeDTO {
  run_id: string;
  saved_rules_version: string;
  current_rules_version: string;
  act: number;
  encounter_number: number;
  lives: number;
  grimoire_count: number;
  match_seed: number | null;
  message: string;
}

export interface IncompatibleModelNoticeDTO {
  filename: string;
  policy_id: string;
  display_name: string;
  archetype: string;
  checkpoint_rules_version: string | null;
  current_rules_version: string;
  obs_dim: number | null;
  action_dim: number | null;
  reason: string;
}

export interface MatchViewDTO {
  effects?: PersistentPowerEffect[];
  pact_credits?: { me: number; opponent: number };
  grimoire?: GrimoireView;
  investida_v2?: boolean;
  viewer_id: number;
  game_version?: string;
  rules_version: string;
  modifier_id: string;
  variant_id?: string;
  variant_name?: string;
  scenario_id?: string;
  composition_mode?: 'free' | 'exact_2_plus_3';
  private_cards_count?: number;
  community_max_count?: number;
  phase_order?: PhaseOrderItemDTO[];
  single_use_powers_per_hand?: boolean;
  scores: { me: number; opponent: number };
  hand_number: number;
  phase: Phase;
  phase_index?: number;
  decision_type: DecisionType;
  active_player_is_me: boolean;
  first_actor_of_phase_is_me: boolean;
  max_powers_per_hand: number | null;
  is_finished: boolean;
  awaiting_next_hand: boolean;
  winner_is_me: boolean | null;
  hands_to_win_match?: number;
  concentrate_mode?: ConcentrateMode;
  concentrate_gain?: number;
  arcana_refill?: HandArcanaRefill | null;
  me: {
    hand: (CardDTO | null)[];
    sealed_slots?: number[];
    sealed_opened_slots?: number[];
    arcana: number;
    max_arcana: number;
    powers_used: number;
    concentrated: boolean;
    acted_this_phase: boolean;
    focus: number;
    max_focus?: number;
    concentrate_preserves_focus?: boolean;
    active_artifacts?: string[];
    catalyst_charges?: number;
    silenced: boolean;
    shielded_slots: number[];
    known_by_opponent_slots?: number[];
    discarded_private: CardDTO[];
    equipped_powers: string[];
    used_powers: string[];
    current_eval: HandEvalDTO | null;
    eval_unavailable_reason?: string | null;
  };
  opponent: {
    hand_visible: (CardDTO | null)[];
    sealed_slots?: number[];
    arcana: number;
    max_arcana?: number;
    active_artifacts?: string[];
    guardian_ready?: boolean;
    powers_used: number;
    concentrated: boolean;
    acted_this_phase: boolean;
    focus: number;
    catalyst_charges?: number;
    silenced: boolean;
    shielded_slots: number[];
    discarded_private_count: number;
    known_powers: string[];
    power_history?: OpponentPowerObservation[];
    used_powers: string[];
    last_non_mirror_power: string | null;
  };
  board: {
    community: CardDTO[];
    anchored_slots: number[];
    deck_remaining_count: number;
    public_discard: CardDTO[];
  };
  private_intel: {
    deck_predictions: { offset_from_top: number; card: CardDTO }[];
    pending_choice_cards: CardDTO[] | null;
    pending_choice_target_slot?: number | null;
  };
  pending_reaction: {
    power_id: string;
    source_power_id?: string;
    requested_suit?: CardDTO['suit'];
    target_slot: number;
    allowed_reaction_power: string | null;
    actor_is_me: boolean;
  } | null;
  legal_actions: ActionDTO[];
  power_availability: PowerAvailabilityDTO[];
  can_concentrate: boolean;
  concentrate_disabled_reason: string | null;
  concentrate_disabled_reason_key?: string | null;
  concentrate_disabled_reason_params?: MessageParams;
  public_log: PublicLogEntryDTO[];
  last_hand_result: HandResultDTO | null;
}

export interface RewardOptionDTO {
  power_id: string;
  slot_role: string;
  reason: string;
  reason_key?: string;
  name: string;
  category: PowerCategory;
  base_cost: number;
  summary: string;
  rules_detail: string;
  valid_phases: string[];
}

export interface EventChoiceDTO {
  choice_id: string;
  title: string;
  description: string;
  effect_summary: string;
  offered_power_id: string | null;
}

export interface ArcaneEventDTO {
  event_id: string;
  title: string;
  narrative: string;
  choices: EventChoiceDTO[];
}

export interface EncounterOverviewDTO {
  index: number;
  encounter_number: number;
  act: number;
  name: string;
  enemy_id?: string;
  archetype: string;
  is_boss: boolean;
  modifier_id: string;
  completed: boolean;
  current: boolean;
}

export interface EnemyPublicDTO {
  enemy_id: string;
  name: string;
  title: string;
  act: number;
  encounter_index: number;
  is_boss: boolean;
  archetype: ArchetypeItem;
  scouted_powers: string[];
  total_equipped_count: number;
  modifier: ModifierItem;
  flavor: string;
  guardian_ability?: GuardianAbilityDTO | null;
}

export interface RunDTO {
  run_id: string;
  run_seed: number;
  rules_version: string;
  stage: RunStage;
  lives: number;
  max_lives: number;
  rerolls_remaining: number;
  encounter_index: number;
  encounter_number: number;
  total_encounters: number;
  current_act: number;
  current_encounter: EnemyPublicDTO;
  encounters_overview: EncounterOverviewDTO[];
  grimoire: string[];
  grimoire_max_size: number;
  equipped_powers: string[];
  equipped_slots: number;
  draft_stage: number;
  current_offer: RewardOptionDTO[];
  current_event: ArcaneEventDTO | null;
  boss_attempts: number;
  encounters_won: number;
  encounters_lost: number;
  newly_unlocked_ids: string[];
  last_match_summary: {
    encounter_number: number;
    enemy_id?: string;
    enemy_name: string;
    is_boss: boolean;
    player_won: boolean;
    scores: [number, number];
    hands_played: number;
  } | null;
  telemetry: {
    total_duration_sec: number;
    avg_decision_sec: number;
    avg_hand_sec: number;
    avg_match_sec: number;
    hand_durations_sec: number[];
    match_durations_sec: number[];
    reward_durations_sec: number[];
  };
}

export interface AiPolicyDescDTO {
  policy_id: string;
  policy_kind: 'trained_rl' | 'heuristic_fallback' | 'random_baseline';
  display_name: string;
  is_trained_ml: boolean;
  archetype: string;
  algorithm: string;
  total_episodes: number;
  total_env_steps: number;
  vs_random_win_rate: number | null;
  vs_heuristic_win_rate: number | null;
}

export interface SessionPayloadDTO {
  active: boolean;
  run: RunDTO | null;
  match: MatchViewDTO | null;
  opponent_ai: AiPolicyDescDTO | null;
  step_events?: StepEventDTO[];
  legacy_run_notice?: LegacyRunNoticeDTO | null;
}

export interface UserSettingsDTO {
  animation_speed: 'normal' | 'fast' | 'reduced';
  reduced_motion: boolean;
  ai_policy_mode: 'auto' | 'heuristic_fallback' | 'random_baseline';
  master_volume?: number;
  sfx_volume?: number;
  ambient_volume?: number;
  music_volume?: number;
  muted?: boolean;
}

export type SnapshotIssue = 'incompatible_snapshot' | 'corrupt_snapshot';

export interface BootstrapDTO {
  chronicles_onboarding?: boolean;
  profile_issue?: SnapshotIssue;
  local_tools?: boolean;
  account?: 'none' | 'visitor' | 'registered';
  release?: string;
  web_version?: string;
  game_version?: string;
  rules_version: string;
  classic_rules_version?: string;
  strategic_rules_version?: string;
  balance: {
    starting_arcana: number;
    max_arcana: number;
    max_powers_per_hand: number;
    hands_to_win_match: number;
    regular_encounters: number;
    initial_lives: number;
    grimoire_max_size: number;
    equipped_slots: number;
    initial_rerolls: number;
  };
  powers: PowerCatalogItem[];
  modifiers: ModifierItem[];
  archetypes: ArchetypeItem[];
  unlocks: UnlockItem[];
  unlocked_bosses: string[];
  profile: {
    runs_started: number;
    runs_completed_victory: number;
    runs_completed_defeat: number;
    runs_abandoned: number;
    total_encounters_won: number;
    total_encounters_lost: number;
    highest_act_reached: number;
    bosses_defeated: number;
    unlocked_ids: string[];
    behavior: {
      total_actions: number;
      power_rate: number;
      concentrate_rate: number;
      reaction_rate: number;
      category_counts: Record<string, number>;
      top_powers: { power_id: string; count: number }[];
    };
    settings: UserSettingsDTO;
    recent_runs: {
      run_id: string;
      run_seed: number;
      outcome: string;
      act_reached: number;
      encounters_won: number;
      duration_sec: number;
    }[];
  };
  has_active_run: boolean;
  active_run_preview: {
    run_id: string;
    stage: RunStage;
    act: number;
    encounter_number: number;
    lives: number;
    grimoire_count: number;
  } | null;
  legacy_run_notice?: LegacyRunNoticeDTO | null;
  ai_models: AiPolicyDescDTO[];
  incompatible_ai_models?: IncompatibleModelNoticeDTO[];
}

/* === STRATEGIC GAMEPLAY LAB P01 TYPES === */

export interface LabVariantDTO {
  variant_id: string;
  name: string;
  short_label: string;
  category: 'control' | 'primary' | 'controlled_comparison';
  description: string;
  rules_summary: string;
  private_cards_count: number;
  sealed_slot_index: number | null;
  sealed_reveal_phase_index: number | null;
  phases: PhaseOrderItemDTO[];
  composition_mode: 'free' | 'exact_2_plus_3';
  max_powers_per_hand: number | null;
  use_v053_power_windows: boolean;
  single_use_powers_per_hand: boolean;
  starting_arcana: number;
  max_arcana: number;
  arcana_recovery: number | null;
  concentrate_gain: number;
  concentrate_mode: ConcentrateMode;
  hands_to_win_match: number;
  hand_limit: number;
  draw_at_hand_limit: boolean;
  allow_sealed_power_exception: boolean;
}

export interface LabScenarioDTO {
  scenario_id: string;
  name: string;
  category: string;
  description: string;
  playtest_focus: string;
  default_seed: number;
  recommended_p0_powers: string[];
  recommended_opponent_archetype: string;
  starting_player: number;
  has_fixed_deal: boolean;
}

export interface LabCatalogDTO {
  variants: LabVariantDTO[];
  scenarios: LabScenarioDTO[];
  powers: PowerCatalogItem[];
  archetypes: ArchetypeItem[];
  policies: { id: string; name: string; description: string }[];
}

export interface PowerLabConditionDTO {
  id: string;
  name: string;
  example: string[];
  powers: PowerCatalogItem[];
}

export interface PowerLabStart {
  power_condition: string;
  p0_powers: string[];
  opponent_policy_id: string;
  open_reproduction: boolean;
  seed?: number;
}

export interface LabSessionConfigDTO {
  variant_id: string;
  scenario_id: string;
  seed?: number;
  power_condition?: string;
  open_reproduction?: boolean;
  p0_powers: string[];
  opponent_archetype: string;
  opponent_policy_id: string;
  sealed_reveal_phase_index: number | null;
  max_powers_per_hand: number | null;
  allow_sealed_power_exception: boolean | null;
  single_use_powers_per_hand: boolean | null;
  hands_to_win_match: number;
  arcana_recovery: number | null;
  concentrate_mode: ConcentrateMode;
  max_arcana: number | null;
}

export interface LabSessionPayloadDTO {
  snapshot_issue?: SnapshotIssue;
  revision_token?: string;
  active: boolean;
  decision_token?: string;
  grimoire_token?: string;
  config: LabSessionConfigDTO | null;
  variant: LabVariantDTO | null;
  scenario: LabScenarioDTO | null;
  encounter_meta: {
    enemy_id: string;
    name: string;
    title: string;
    archetype: ArchetypeItem;
    total_equipped_count: number;
    modifier: ModifierItem;
  } | null;
  match: MatchViewDTO | null;
  powers_catalog: PowerCatalogItem[];
  opponent_ai: AiPolicyDescDTO | null;
  step_events?: StepEventDTO[];
  match_telemetry?: any[];
}

export interface GrimoireView {
  formation: string[];
  can_swap: boolean;
  next_swap_hand: number;
  adaptation_min_hands?: number;
  confirmed: boolean;
  confirmed_reserve: string | null;
}

export interface OpponentPowerObservation {
  power_id: string;
  last_seen_hand: number | null;
}

export interface PersistentPowerEffect {
  index: number;
  power_id: string;
  owner_is_me: boolean;
  target_zone: 'my_hand' | 'opp_hand' | 'board' | 'my_hero' | 'opp_hero';
  target_slot: number | null;
}

export interface GrimoireCatalog {
  rules_version: string;
  example: string[];
  powers: PowerCatalogItem[];
  profiles: { id: string; name: string; powers: PowerCatalogItem[] }[];
  builds: { id: string; name: string; formation: string[] }[];
  rivals: { id: string; name: string; title: string; description: string; known_powers: string[] }[];
}

export type GrimoireStart = PowerLabStart & { opponent_archetype: string };

export interface JourneyArtifactSpec {
  artifact_id: string;
  name: string;
  category: string;
  price: number;
  summary: string;
  rules_detail: string;
  synergy_tags: string[];
}

export interface JourneyPowerUpgradeSpec {
  upgrade_id: string;
  text_id?: string;
  power_id: string;
  name: string;
  path_label: string;
  price: number;
  summary: string;
}

export interface JourneyBuildUpgradeSpec {
  upgrade_id: string;
  name: string;
  price: number;
  summary: string;
}

export interface JourneyWagerSpec {
  wager_id: string;
  name: string;
  stake: number;
  payout_fragments: number;
  bonus_rerolls: number;
  rival_hand1_focus: number;
  description: string;
  affordable?: boolean;
  unavailable_reason?: string | null;
}

export interface JourneyPrepService {
  id: string;
  kind: 'specialize' | 'reforge' | 'exchange' | 'preparation' | 'adaptation' | 'channeling';
  price: number;
  power?: string | null;
  upgrade?: string | null;
  outgoing?: string | null;
  affordable: boolean;
}

export interface GuardianAbilityDTO {
  id?: string;
  name: string;
  domain: 'emerald' | 'amber' | 'amethyst';
  summary: string;
  counterplay: string;
}

export interface JourneyEnemyDTO {
  enemy_id: string;
  name: string;
  title: string;
  act: number;
  node_kind: string;
  is_boss: boolean;
  is_elite: boolean;
  archetype: ArchetypeItem;
  scouted_powers: string[];
  total_equipped_count: number;
  grimoire_size: number;
  artifacts: string[];
  flavor: string;
  power_upgrades?: Array<{ upgrade_id: string; name: string; summary: string }>;
  counterplay?: string;
  guardian_ability?: GuardianAbilityDTO | null;
}

export type JourneyMode = 'expedition' | 'chronicle';

export interface JourneyNodeDTO {
  acquisition_hint?: string;
  node_id: string;
  event_id?: string | null;
  index: number;
  act: number;
  kind: string;
  raw_kind?: string;
  title: string;
  subtitle: string;
  completed: boolean;
  current: boolean;
  status?: 'current' | 'completed' | 'available' | 'future' | 'locked' | string;
  is_last_visited?: boolean;
  layer?: number;
  lane?: number;
  x?: number;
  y?: number;
  route_tag?: string;
  risk_level?: string;
  reward_hint?: string;
  visibility?: string;
  lore_note?: string;
  is_optional_challenge?: boolean;
  challenge_modifier?: string | null;
  encounter_condition?: { id?: string; name: string; summary: string } | null;
  next_node_ids: string[];
  enemy: JourneyEnemyDTO | null;
}

export interface MapEdgeDTO {
  from_id: string;
  to_id: string;
  status: 'traversed' | 'available' | 'future' | 'locked' | 'shortcut' | string;
  is_shortcut?: boolean;
}

export interface ActMapDTO {
  act_number: number;
  act_roman: string;
  domain_id: string;
  domain_name: string;
  domain_subtitle: string;
  domain_theme: 'emerald' | 'amber' | 'amethyst' | string;
  domain_lore: string;
  domain_modifier_id: string;
  domain_modifier_name: string;
  domain_modifier_summary: string;
  is_procedural: boolean;
  map_seed?: number;
  total_layers: number;
  current_layer: number;
  current_node_id: string | null;
  entry_node_ids: string[];
  boss_node_id: string;
  available_node_ids: string[];
  completed_node_ids: string[];
  visited_path: string[];
  nodes: JourneyNodeDTO[];
  edges: MapEdgeDTO[];
}

export interface ExpeditionRecordEntryDTO {
  journey_id: string;
  mode: string;
  seed: number | null;
  outcome: 'voluntary_exit' | 'defeat' | 'chronicle_victory' | string;
  acts_completed: number;
  duels_won: number;
  bosses_defeated: number;
  max_win_streak: number;
  chosen_core_id: string | null;
  final_grimoire: string[];
  equipped_artifacts: string[];
  timestamp: number;
}

export interface ExpeditionRecordsDTO {
  total_expeditions_finished: number;
  voluntary_completions: number;
  defeats: number;
  chronicles_completed: number;
  best_acts_completed: number;
  best_duels_won: number;
  best_bosses_defeated: number;
  best_win_streak: number;
  total_acts_completed: number;
  total_duels_won: number;
  total_bosses_defeated: number;
  recent_runs: ExpeditionRecordEntryDTO[];
}

export interface JourneyActivePreviewDTO {
  journey_id: string;
  mode: JourneyMode;
  seed: number | null;
  stage: string;
  act_number: number;
  domain_name: string;
  lives: number;
  max_lives: number;
  fragments: number;
  acts_completed: number;
  duels_won: number;
}

export interface JourneyOverviewDTO {
  expedition: JourneyActivePreviewDTO | null;
  chronicle: JourneyActivePreviewDTO | null;
  records: ExpeditionRecordsDTO | null;
  records_issue?: SnapshotIssue;
}

export interface PracticeDTO {
  match: MatchViewDTO;
  step_events: StepEventDTO[];
  powers_catalog: PowerCatalogItem[];
}

export interface RulesReferenceDTO {
  hands: { category: number; category_key: string; best_five: CardDTO[] }[];
  chronicles: {
    rules_version: string;
    phases: { id: string; label: string; target_community_count: number; reveals_sealed: boolean }[];
    hands_to_win_match: number;
    hand_limit: number;
    private_cards_count: number;
    composition_mode: string;
  };
}

export interface JourneyBuildStateDTO {
  power_collection: string[];
  collection_max_size: number;
  grimoire_formation: string[];
  vault_powers: string[];
  owned_artifacts: string[];
  equipped_artifacts: string[];
  max_equipped_artifacts: number;
  power_upgrades: Record<string, string>;
  build_upgrades: string[];
  fragments: number;
  free_rerolls: number;
}

export interface JourneyRewardOffer {
  offer_id: string;
  axis: 'power' | 'upgrade' | 'artifact' | 'cache' | string;
  title: string;
  subtitle: string;
  detail: string;
  payload: Record<string, any>;
  branches: JourneyPowerUpgradeSpec[] | null;
}

export interface JourneyRewardStateDTO {
  source_node_id: string;
  is_recovery: boolean;
  offers: JourneyRewardOffer[];
  rerolls_used: number;
  max_rerolls: number;
  next_reroll_cost: number | null;
  can_reroll: boolean;
  skip_fragments: number;
  seen_offer_ids: string[];
  free_reroll_granted: boolean;
}

export interface JourneyMerchantOffer {
  offer_id: string;
  kind: 'power' | 'artifact' | 'power_upgrade' | 'build_upgrade' | 'service' | string;
  target_id: string;
  name: string;
  subtitle: string;
  detail: string;
  base_price: number;
  price: number;
  purchased: boolean;
  payload: Record<string, any>;
}

export interface JourneyMerchantStateDTO {
  node_id: string;
  offers: JourneyMerchantOffer[];
  rerolls_used: number;
  max_rerolls: number;
  next_reroll_cost: number | null;
  can_reroll: boolean;
  reroll_unavailable_reason?: string | null;
  discount_pct: number;
  seen_ids: string[];
  free_reroll_granted: boolean;
}

export interface JourneyEventStateDTO {
  event_id?: string;
  node_id: string;
  motif?: string;
  title: string;
  subtitle?: string;
  description: string;
  choices: {
    choice_id: string;
    title: string;
    subtitle: string;
    detail: string;
    gain_summary?: string;
    risk_summary?: string;
    risk_level?: string;
    enabled: boolean;
    disabled_reason: string | null;
    payload: Record<string, any>;
  }[];
  chosen_id: string | null;
}

export interface JourneyConditionalBountyDTO {
  source_event: string;
  source_event_id?: string;
  win_fragments: number;
  win_rerolls: number;
  loss_penalty: number;
  objective?: 'keep_formation' | 'win_opening_hand';
  challenge_fragments?: number;
  challenge_rerolls?: number;
}

export interface JourneySessionPayloadDTO {
  snapshot_issue?: SnapshotIssue;
  records_issue?: SnapshotIssue;
  revision_token?: string;
  chronicle_stages?: number | null;
  chronicle_passage?: { id?: number; domain: string; text: string } | null;
  active: boolean;
  is_experimental: boolean;
  mode?: JourneyMode;
  journey_id: string | null;
  seed?: number | null;
  stage:
    | 'initial_core'
    | 'initial_draft'
    | 'map'
    | 'prep'
    | 'match'
    | 'reward'
    | 'merchant'
    | 'event'
    | 'act_complete'
    | 'voluntary_end'
    | 'victory'
    | 'defeat'
    | null;
  state_revision?: number;
  lives: number;
  max_lives: number;
  act_number?: number;
  acts_completed?: number;
  duels_won?: number;
  duels_played?: number;
  bosses_defeated?: number;
  current_win_streak?: number;
  max_win_streak?: number;
  current_node_index: number;
  current_node?: JourneyNodeDTO | null;
  act_map?: ActMapDTO | null;
  nodes: JourneyNodeDTO[];
  build: JourneyBuildStateDTO | null;
  starter?: {
    core_offers: {
      core_id: string;
      name: string;
      playstyle: string;
      summary: string;
      powers: string[];
    }[];
    chosen_core_id: string | null;
    draft_step: number;
    draft_offers: { power_id: string; slot_role: string; reason: string }[];
  };
  prep?: {
    node_id: string;
    title: string;
    is_optional_challenge?: boolean;
    challenge_modifier?: string | null;
    encounter_condition?: { id?: string; name: string; summary: string } | null;
    briefing?: string | null;
    pending_rival_focus?: number;
    pending_bounty?: JourneyConditionalBountyDTO | null;
    enemy: JourneyEnemyDTO;
    available_wagers: JourneyWagerSpec[];
    services?: JourneyPrepService[];
    service_used?: Omit<JourneyPrepService, 'affordable'> | null;
    reserve_ready?: boolean;
    extra_scout_count: number;
  } | null;
  active_wager?: JourneyWagerSpec | null;
  amulet_discount_only?: boolean;
  pending_next_duel_rival_focus?: number;
  pending_conditional_bounty?: JourneyConditionalBountyDTO | null;
  last_event_outcome?: {
    event_id?: string;
    choice_id?: string;
    event_title: string;
    title: string;
    outcome_detail: string;
    lives: number;
    result?: {
      kind: string;
      fragments: number;
      refreshes: number;
      lives_delta: number;
      rival_focus: number;
      scout: number;
      routes_added: number;
      revealed_all: boolean;
      power_id?: string;
      artifact_id?: string;
      upgrade_id?: string;
    };
  } | null;
  extra_scout_count?: number;
  match: MatchViewDTO | null;
  variant?: LabVariantDTO | null;
  encounter_meta?: {
    enemy_id: string;
    name: string;
    title: string;
    archetype: ArchetypeItem;
    total_equipped_count: number;
    modifier: ModifierItem;
  } | null;
  decision_token?: string;
  grimoire_token?: string;
  step_events?: StepEventDTO[];
  powers_catalog: PowerCatalogItem[];
  reward?: JourneyRewardStateDTO | null;
  merchant?: JourneyMerchantStateDTO | null;
  event?: JourneyEventStateDTO | null;
  last_duel_summary?: {
    node_id: string;
    node_title: string;
    enemy_id?: string;
    enemy_name: string;
    won: boolean;
    scores: [number, number];
    hands_played: number;
    payout: { base_fragments: number; amulet_bonus: number; challenge_bonus?: number; total_fragments: number; is_consolation: boolean };
    wager: { wager_id: string | null; name: string | null; stake: number; won: boolean; payout_fragments: number; bonus_rerolls: number; net_fragments: number };
    bounty?: { source: string | null; source_id?: string; fulfilled?: boolean; net_fragments: number; bonus_rerolls: number };
    lives_remaining: number;
  } | null;
  initial_build_snapshot?: { core_id: string | null; grimoire: string[]; fragments: number } | null;
  visited_acts_summary?: { act_number: number; domain_name: string; boss_name: string; nodes_visited: number }[];
  fragments_earned_total: number;
  fragments_spent_total: number;
  history: any[];
  records?: ExpeditionRecordsDTO | null;
  catalogs?: {
    powers: (Pick<PowerCatalogItem, 'id' | 'text_id' | 'name' | 'category' | 'base_cost' | 'summary' | 'rules_detail' | 'grants_focus' | 'is_reactive'> & {
      upgrades: JourneyPowerUpgradeSpec[];
    })[];
    artifacts: JourneyArtifactSpec[];
    build_upgrades: JourneyBuildUpgradeSpec[];
    wagers: JourneyWagerSpec[];
    starting_cores: any[];
    events?: { event_id: string; title: string; subtitle: string; reward_hint: string }[];
    limits: { max_collection_size: number; max_equipped_artifacts: number; grimoire_size: number };
  };
}

export interface LabTelemetrySummaryDTO {
  total_hand_records: number;
  by_variant: {
    variant_id: string;
    variant_name: string;
    max_powers_per_hand: number | null;
    single_use_powers_per_hand: boolean;
    hands_to_win_match: number;
    arcana_recovery: number | null;
    max_arcana: number;
    concentrate_mode: ConcentrateMode;
    hands_played: number;
    p0_win_rate: number;
    tie_rate: number;
    avg_powers_per_hand: number;
    more_than_two_powers_rate: number;
    hands_with_repeat_cast_rate: number;
    avg_arcana_spent: number;
    avg_arcana_remaining: number;
    concentrate_rate: number;
    concentrate_enabled_extra_cast_rate: number;
    pass_rate: number;
    no_magic_step_rate: number;
    pass_despite_magic_rate: number;
    third_used_rate: number | null;
    third_improved_rank_rate: number | null;
    combo_changed_after_reveal_rate: number | null;
  }[];
  recent_hands: any[];
}
