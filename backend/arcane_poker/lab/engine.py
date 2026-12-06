"""Authoritative experimental match engine for Strategic Lab P01.

Supports Original Control (v0.5.3 parity), 4-phase and 5-phase hybrids, 3 private cards
with Sealed Card lifecycle, exact 2+3 composition, configurable power caps, and rich
hand/match telemetry without mutating production v1.1.0 rules.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Sequence, Set, Tuple

from arcane_poker.player_text import PlayerText, message_fields
from arcane_poker.config.balance import (
    BALANCE,
    GAME_VERSION,
    MatchModifierId,
    PowerCategory,
    PowerId,
)
from arcane_poker.engine.actions import (
    Action,
    ActionType,
    DecisionType,
    IllegalActionError,
    PendingChoice,
    PendingEffect,
    PowerAvailability,
)
from arcane_poker.engine.cards import Card, Suit, verify_deck_partition
from arcane_poker.engine.duel_rules import deal_arcana
from arcane_poker.engine.evaluator import hand_comparison_detail
from arcane_poker.engine.observation import AuthorizedDeckPrediction
from arcane_poker.lab.evaluator_2plus3 import (
    CompositionHandEvaluation,
    compare_lab_hands,
    evaluate_exact_2_plus_3,
    evaluate_lab_hand,
)
from arcane_poker.lab.grimoire import FORMATION_SIZE, Grimoire
from arcane_poker.lab.power_catalog import (
    CATALISADOR, DISSIPACAO, EXPERIMENTAL_POWERS, INVESTIDA, MARCA, OPENING_POWERS, PACTO, TRANSPOSICAO,
    power_ids, power_spec,
)
from arcane_poker.lab.scenarios import LAB_SCENARIOS, LabScenario, materialize_hand_cards
from arcane_poker.progression.modifiers import DEFAULT_SEAT_MODIFIERS, SeatBuildModifiers
from arcane_poker.progression.guardians import GUARDIAN_ABILITIES
from arcane_poker.lab.variants import (
    LabRuleConfig,
    get_power_valid_phase_indices,
    get_power_valid_phase_labels,
)


@dataclass
class Catalyst:
    charges: int = 2
    last_discount_phase: int = 0


@dataclass(frozen=True)
class LabEffect:
    power: PowerId
    owner_id: int
    slot: Optional[int] = None

    def target_zone(self, viewer_id: int) -> str:
        if self.power == PowerId.ANCORA:
            return "board"
        own = (self.owner_id == viewer_id) != (self.power == MARCA)
        if self.power == CATALISADOR:
            return "my_hero" if own else "opp_hero"
        return "my_hand" if own else "opp_hand"

    def to_dict(self, index: int, viewer_id: int) -> dict:
        return {
            "index": index, "power_id": self.power.value, "owner_is_me": self.owner_id == viewer_id,
            "target_zone": self.target_zone(viewer_id), "target_slot": self.slot,
        }


_REACTION_WARDS = {
    PowerId.OLHO_ARCANO: PowerId.ESCUDO_ARCANO,
    PowerId.DESORIENTAR: PowerId.ESCUDO_ARCANO,
    PowerId.REESCREVER_DESTINO: PowerId.ANCORA,
    MARCA: PowerId.ESCUDO_ARCANO,
}


@dataclass
class LabPlayerHandState:
    player_id: int
    hand: List[Card] = field(default_factory=list)  # len 2 or 3
    arcana: int = BALANCE.starting_arcana
    powers_used_this_hand: int = 0
    used_powers: Set[PowerId] = field(default_factory=set)
    concentrated_this_hand: bool = False
    acted_this_phase: bool = False
    normal_powers_this_phase: int = 0
    prep_powers_this_phase: int = 0
    focus: int = 0
    silenced: bool = False
    shielded_slots: Set[int] = field(default_factory=set)
    discarded_private: List[Card] = field(default_factory=list)
    known_opponent_slots: Dict[int, Card] = field(default_factory=dict)
    known_opponent_discards: Set[Card] = field(default_factory=set)
    known_deck_positions: Dict[int, Card] = field(default_factory=dict)
    last_non_mirror_power: Optional[PowerId] = None
    catalyst: Optional[Catalyst] = None
    pact_credit: int = 0
    marked_opponent_slot: Optional[int] = None
    first_manip_discount_used: bool = False
    first_interf_discount_used: bool = False
    lente_astral_refund_used: bool = False
    cadinho_focus_used: bool = False
    cadinho_arcana_used: bool = False
    transposition_uses_this_hand: int = 0
    guardian_ability_spent: bool = False


@dataclass(frozen=True)
class LabLogEntry:
    seq: int
    hand_number: int
    phase: str
    actor_id: Optional[int]
    event_type: str
    message: str
    power_id: Optional[PowerId] = None
    effective_power_id: Optional[PowerId] = None
    target_slot: Optional[int] = None
    cancelled: bool = False

    def to_dict(self) -> dict:
        return {
            "seq": self.seq,
            "hand_number": self.hand_number,
            "phase": self.phase,
            "actor_id": self.actor_id,
            "event_type": self.event_type,
            "message": self.message,
            "power_id": self.power_id.value if self.power_id else None,
            "effective_power_id": self.effective_power_id.value if self.effective_power_id else None,
            "target_slot": self.target_slot,
            "cancelled": self.cancelled,
        }


@dataclass(frozen=True)
class LabHandResult:
    hand_number: int
    winner: int  # 0, 1, or -1 for tie
    p0_hand: Tuple[Card, ...]
    p1_hand: Tuple[Card, ...]
    community: Tuple[Card, ...]
    p0_eval: CompositionHandEvaluation
    p1_eval: CompositionHandEvaluation
    scores_after: Tuple[int, int]
    comparison_explanation: str
    composition_mode: str

    def to_dict(self) -> dict:
        return {
            "hand_number": self.hand_number,
            "winner": self.winner,
            "p0_hand": [c.to_dict() for c in self.p0_hand],
            "p1_hand": [c.to_dict() for c in self.p1_hand],
            "community": [c.to_dict() for c in self.community],
            "p0_eval": self.p0_eval.to_dict(),
            "p1_eval": self.p1_eval.to_dict(),
            "scores_after": list(self.scores_after),
            "comparison_explanation": self.comparison_explanation,
            "composition_mode": self.composition_mode,
        }

    def to_player_dict(self) -> dict:
        return {
            **self.to_dict(),
            "comparison_detail": hand_comparison_detail(
                self.winner, self.p0_eval.evaluation, self.p1_eval.evaluation
            ),
        }


@dataclass
class LabPlayerHandTelemetry:
    arcana_initial: int = 4
    arcana_carried: int = 0
    arcana_recovered: int = 0
    reached_arcana_capacity: bool = False
    arcana_gained_concentrate: int = 0
    arcana_spent: int = 0
    arcana_before_concentrate: Optional[int] = None
    arcana_spent_after_concentrate: int = 0
    concentrate_used: bool = False
    concentrate_count: int = 0
    concentrate_focus_spent: int = 0
    concentrate_phase: Optional[str] = None
    normal_decisions: int = 0
    pass_count: int = 0
    steps_with_magic_available: int = 0
    steps_without_magic_available: int = 0
    steps_passed_despite_legal_magic: int = 0
    block_reasons: Dict[str, int] = field(default_factory=dict)
    powers_used_list: List[str] = field(default_factory=list)
    reactions_offered: int = 0
    reactions_taken: int = 0
    catalyst_discounts: int = 0
    arcana_gained_pact: int = 0
    arcana_gained_artifacts: int = 0
    arcana_gained_guardian: int = 0
    guardian_activations: int = 0
    marks_triggered: int = 0
    dispelled_effects: List[str] = field(default_factory=list)
    transposition_result: Optional[str] = None
    investida_choice: Optional[int] = None
    arcana_spent_by_phase: Dict[str, int] = field(default_factory=dict)
    actions_by_phase: Dict[str, List[str]] = field(default_factory=dict)
    combo_before_reveal: Optional[str] = None
    combo_after_reveal: Optional[str] = None
    combo_final: Optional[str] = None
    sealed_used_in_best_five: bool = False
    sealed_in_any_optimum: bool = False
    sealed_improved_rank: bool = False


@dataclass
class LabHandState:
    hand_number: int
    phase_index: int
    first_actor_of_hand: int
    deck: List[Card]
    deck_cursor: int
    community: List[Card]
    sealed_revealed: bool
    sealed_revealed_seats: List[bool] = field(default_factory=lambda: [False, False])
    anchored_community_slots: Set[int] = field(default_factory=set)
    anchor_owners: Dict[int, int] = field(default_factory=dict)
    public_discard: List[Card] = field(default_factory=list)
    players: Tuple[LabPlayerHandState, LabPlayerHandState] = field(
        default_factory=lambda: (LabPlayerHandState(0), LabPlayerHandState(1))
    )
    pending_effect: Optional[PendingEffect] = None
    pending_choice: Optional[PendingChoice] = None
    finished: bool = False
    telemetry: Tuple[LabPlayerHandTelemetry, LabPlayerHandTelemetry] = field(
        default_factory=lambda: (LabPlayerHandTelemetry(), LabPlayerHandTelemetry())
    )

    def current_phase_id(self, config: LabRuleConfig) -> str:
        if self.finished:
            return "showdown"
        return config.phases[self.phase_index].id

    def first_actor_of_phase(self, phase_index: Optional[int] = None) -> int:
        idx = self.phase_index if phase_index is None else phase_index
        return (self.first_actor_of_hand + idx) % 2


@dataclass
class LabMatchState:
    config: LabRuleConfig
    match_seed: int
    starting_player: int
    equipped_powers: Tuple[Tuple[PowerId, ...], Tuple[PowerId, ...]]
    scenario_id: str = "random_free"
    publicly_known_powers: Tuple[Set[PowerId], Set[PowerId]] = field(
        default_factory=lambda: (set(), set())
    )
    scores: List[int] = field(default_factory=lambda: [0, 0])
    hand_number: int = 0
    current_hand: Optional[LabHandState] = None
    hand_history: List[LabHandResult] = field(default_factory=list)
    hand_telemetry_records: List[dict] = field(default_factory=list)
    public_log: List[LabLogEntry] = field(default_factory=list)
    action_trace: List[Tuple[int, dict]] = field(default_factory=list)
    awaiting_next_hand: bool = False
    is_finished: bool = False
    winner: Optional[int] = None
    grimoires: Optional[Tuple[Grimoire, Grimoire]] = None
    observed_powers: Tuple[Dict[PowerId, int], Dict[PowerId, int]] = field(
        default_factory=lambda: ({}, {})
    )
    seat_modifiers: Tuple[SeatBuildModifiers, SeatBuildModifiers] = (
        DEFAULT_SEAT_MODIFIERS,
        DEFAULT_SEAT_MODIFIERS,
    )

    def assert_invariants(self) -> None:
        if self.grimoires is not None:
            assert self.equipped_powers == tuple(g.active for g in self.grimoires)
            for grimoire in self.grimoires:
                assert len(set(grimoire.formation)) == FORMATION_SIZE
        if self.current_hand is None:
            return
        h = self.current_hand
        staged: List[Card] = []
        if h.pending_choice is not None and h.pending_choice.cards_removed_from_deck:
            staged = list(h.pending_choice.cards)

        verify_deck_partition([
            h.deck,
            h.players[0].hand,
            h.players[1].hand,
            h.community,
            h.players[0].discarded_private,
            h.players[1].discarded_private,
            h.public_discard,
            staged,
        ])

        expected_priv = self.config.private_cards_count
        for p in h.players:
            mods = self.seat_modifiers[p.player_id]
            seat_max_arcana = mods.effective_max_arcana(self.config.max_arcana)
            seat_max_focus = mods.effective_focus_max(self.config.focus_max)
            assert len(p.hand) == expected_priv, f"Player {p.player_id} hand len {len(p.hand)} != {expected_priv}"
            assert 0 <= p.arcana <= seat_max_arcana, f"Arcana out of range: {p.arcana}"
            assert 0 <= p.focus <= seat_max_focus, f"Focus out of range: {p.focus}"
            assert len(p.used_powers) <= p.powers_used_this_hand
            if self.config.single_use_powers_per_hand:
                assert len(p.used_powers) == p.powers_used_this_hand
            if self.config.max_powers_per_hand is not None:
                assert 0 <= p.powers_used_this_hand <= self.config.max_powers_per_hand
            assert 0 <= p.normal_powers_this_phase <= BALANCE.max_powers_per_phase
            assert 0 <= p.prep_powers_this_phase <= 1
            if p.catalyst:
                assert not h.finished and 1 <= p.catalyst.charges <= 3
                assert 0 <= p.catalyst.last_discount_phase <= h.phase_index
            assert p.pact_credit in (0, 2, 3)
            if p.pact_credit:
                assert h.phase_index == 0 and not h.finished
            if p.marked_opponent_slot is not None:
                assert not h.finished and 0 <= p.marked_opponent_slot < expected_priv
            if self.config.power_condition:
                for position, card in p.known_deck_positions.items():
                    if position >= h.deck_cursor:
                        assert h.deck[position - h.deck_cursor] == card
            for s in p.shielded_slots:
                assert 0 <= s < expected_priv
            assert p.known_opponent_discards.issubset(h.players[1 - p.player_id].discarded_private)

        if h.finished:
            expected_comm = self.config.final_community_count
        else:
            expected_comm = self.config.phases[h.phase_index].target_community_count
        assert len(h.community) == expected_comm, f"Community len {len(h.community)} != {expected_comm}"
        for a in h.anchored_community_slots:
            assert 0 <= a < len(h.community)


@dataclass(frozen=True)
class LabAuthorizedView:
    """Information-safe snapshot for Strategic Lab P01 (superset of AuthorizedPlayerView dict)."""

    viewer_id: int
    config: LabRuleConfig
    scenario_id: str
    scores: Tuple[int, int]
    hand_number: int
    phase: str
    phase_index: int
    decision_type: DecisionType
    active_player_is_me: bool
    first_actor_of_phase_is_me: bool
    is_finished: bool
    awaiting_next_hand: bool
    winner_is_me: Optional[bool]
    arcana_refill: Optional[Dict[str, Dict[str, int]]]

    my_hand: Tuple[Optional[Card], ...]
    my_sealed_slots: Tuple[int, ...]
    my_sealed_opened_slots: Tuple[int, ...]
    my_arcana: int
    my_max_arcana: int
    my_powers_used: int
    my_concentrated: bool
    my_acted_this_phase: bool
    my_focus: int
    my_silenced: bool
    my_shielded_slots: Tuple[int, ...]
    my_known_by_opponent_slots: Tuple[int, ...]
    my_discarded_private: Tuple[Card, ...]
    my_equipped_powers: Tuple[PowerId, ...]
    my_used_powers: Tuple[PowerId, ...]
    my_current_eval: Optional[CompositionHandEvaluation]
    eval_unavailable_reason: Optional[str]

    opp_hand_visible: Tuple[Optional[Card], ...]
    opp_sealed_slots: Tuple[int, ...]
    opp_arcana: int
    opp_powers_used: int
    opp_concentrated: bool
    opp_acted_this_phase: bool
    opp_focus: int
    opp_silenced: bool
    opp_shielded_slots: Tuple[int, ...]
    opp_discarded_private_count: int
    opp_known_powers: Tuple[PowerId, ...]
    opp_used_powers: Tuple[PowerId, ...]
    opp_last_non_mirror_power: Optional[PowerId]

    community: Tuple[Card, ...]
    anchored_community_slots: Tuple[int, ...]
    deck_remaining_count: int
    public_discard: Tuple[Card, ...]

    deck_predictions: Tuple[AuthorizedDeckPrediction, ...]
    pending_choice_cards: Optional[Tuple[Card, ...]]
    pending_choice_target_slot: Optional[int]
    my_catalyst_charges: int
    opp_catalyst_charges: int
    pending_reaction_power: Optional[PowerId]
    pending_reaction_source_power: Optional[PowerId]
    pending_reaction_target_slot: Optional[int]
    pending_reaction_allowed_power: Optional[PowerId]
    pending_reaction_actor_is_me: Optional[bool]

    legal_actions: Tuple[Action, ...]
    power_availability: Tuple[PowerAvailability, ...]
    can_concentrate: bool
    concentrate_disabled_reason: Optional[str]

    public_log: Tuple[LabLogEntry, ...]
    last_hand_result: Optional[LabHandResult]
    grimoire: Optional[dict] = None
    opp_power_history: Tuple[Tuple[PowerId, Optional[int]], ...] = ()
    effects: Optional[Tuple[dict, ...]] = None
    pact_credits: Optional[Tuple[int, int]] = None
    pending_requested_suit: Optional[str] = None
    opp_max_arcana: Optional[int] = None
    my_max_focus: int = 1
    my_concentrate_gain: Optional[int] = None
    my_concentrate_preserves_focus: bool = False
    my_active_artifacts: Tuple[str, ...] = ()
    opp_active_artifacts: Tuple[str, ...] = ()
    my_guardian_ready: Optional[bool] = None
    opp_guardian_ready: Optional[bool] = None
    my_guardian_ability: Optional[str] = None
    known_opponent_discards: Tuple[Card, ...] = ()

    def _effect_payload(self) -> dict:
        if self.effects is None:
            return {}
        assert self.pact_credits is not None
        return {"effects": list(self.effects), "pact_credits": {"me": self.pact_credits[0], "opponent": self.pact_credits[1]}}

    def _phase_order_payload(self) -> List[dict]:
        return [
            {
                "id": ph.id,
                "label": ph.label,
                "target_community_count": ph.target_community_count,
                "reveals_sealed": (
                    self.config.sealed_slot_index is not None
                    and self.config.sealed_reveal_phase_index == idx
                ),
            }
            for idx, ph in enumerate(self.config.phases)
        ]

    def to_dict(self) -> dict:
        return {
            **({"grimoire": self.grimoire} if self.grimoire is not None else {}),
            **self._effect_payload(),
            "viewer_id": self.viewer_id,
            "game_version": GAME_VERSION,
            "rules_version": self.config.rules_version,
            **({"investida_v2": self.config.investida_v2} if self.config.uses_grimoire else {}),
            "modifier_id": MatchModifierId.NONE.value,
            "variant_id": self.config.variant_id,
            "variant_name": self.config.name,
            "scenario_id": self.scenario_id,
            "composition_mode": self.config.composition_mode,
            "private_cards_count": self.config.private_cards_count,
            "community_max_count": self.config.final_community_count,
            "phase_order": self._phase_order_payload(),
            "scores": {"me": self.scores[0], "opponent": self.scores[1]},
            "hand_number": self.hand_number,
            "phase": self.phase,
            "phase_index": self.phase_index,
            "decision_type": self.decision_type.value,
            "active_player_is_me": self.active_player_is_me,
            "first_actor_of_phase_is_me": self.first_actor_of_phase_is_me,
            "max_powers_per_hand": self.config.max_powers_per_hand,
            "single_use_powers_per_hand": self.config.single_use_powers_per_hand,
            "is_finished": self.is_finished,
            "awaiting_next_hand": self.awaiting_next_hand,
            "winner_is_me": self.winner_is_me,
            "hands_to_win_match": self.config.hands_to_win_match,
            "concentrate_mode": self.config.concentrate_mode,
            "concentrate_gain": self.my_concentrate_gain if self.my_concentrate_gain is not None else self.config.concentrate_gain,
            "arcana_refill": self.arcana_refill,
            "me": {
                "hand": [c.to_dict() if c else None for c in self.my_hand],
                "sealed_slots": list(self.my_sealed_slots),
                "sealed_opened_slots": list(self.my_sealed_opened_slots),
                "arcana": self.my_arcana,
                "max_arcana": self.my_max_arcana,
                "powers_used": self.my_powers_used,
                "concentrated": self.my_concentrated,
                "acted_this_phase": self.my_acted_this_phase,
                "focus": self.my_focus,
                **({"max_focus": self.my_max_focus} if self.my_max_focus != 1 else {}),
                **({"concentrate_preserves_focus": True} if self.my_concentrate_preserves_focus else {}),
                **({"active_artifacts": list(self.my_active_artifacts)} if self.my_active_artifacts else {}),
                **({"catalyst_charges": self.my_catalyst_charges} if self.config.power_condition else {}),
                "silenced": self.my_silenced,
                "shielded_slots": list(self.my_shielded_slots),
                "known_by_opponent_slots": list(self.my_known_by_opponent_slots),
                "discarded_private": [c.to_dict() for c in self.my_discarded_private],
                "equipped_powers": [p.value for p in self.my_equipped_powers],
                "used_powers": [p.value for p in self.my_used_powers],
                "current_eval": self.my_current_eval.to_dict() if self.my_current_eval else None,
                "eval_unavailable_reason": self.eval_unavailable_reason,
            },
            "opponent": {
                "hand_visible": [c.to_dict() if c else None for c in self.opp_hand_visible],
                "sealed_slots": list(self.opp_sealed_slots),
                "arcana": self.opp_arcana,
                **({"max_arcana": self.opp_max_arcana} if self.opp_max_arcana is not None else {}),
                **({"active_artifacts": list(self.opp_active_artifacts)} if self.opp_active_artifacts else {}),
                **({"guardian_ready": self.opp_guardian_ready} if self.opp_guardian_ready is not None else {}),
                "powers_used": self.opp_powers_used,
                "concentrated": self.opp_concentrated,
                "acted_this_phase": self.opp_acted_this_phase,
                "focus": self.opp_focus,
                **({"catalyst_charges": self.opp_catalyst_charges} if self.config.power_condition else {}),
                "silenced": self.opp_silenced,
                "shielded_slots": list(self.opp_shielded_slots),
                "discarded_private_count": self.opp_discarded_private_count,
                "known_powers": [p.value for p in self.opp_known_powers],
                "used_powers": [p.value for p in self.opp_used_powers],
                "last_non_mirror_power": (
                    self.opp_last_non_mirror_power.value if self.opp_last_non_mirror_power else None
                ),
                **({"power_history": [
                    {"power_id": power.value, "last_seen_hand": hand}
                    for power, hand in self.opp_power_history
                ]} if self.grimoire is not None else {}),
            },
            "board": {
                "community": [c.to_dict() for c in self.community],
                "anchored_slots": list(self.anchored_community_slots),
                "deck_remaining_count": self.deck_remaining_count,
                "public_discard": [c.to_dict() for c in self.public_discard],
            },
            "private_intel": {
                "deck_predictions": [p.to_dict() for p in self.deck_predictions],
                **({"pending_choice_target_slot": self.pending_choice_target_slot} if self.config.power_condition else {}),
                "pending_choice_cards": (
                    [c.to_dict() for c in self.pending_choice_cards]
                    if self.pending_choice_cards
                    else None
                ),
            },
            "pending_reaction": (
                {
                    "power_id": self.pending_reaction_power.value,
                    "source_power_id": (
                        self.pending_reaction_source_power.value
                        if self.pending_reaction_source_power
                        else self.pending_reaction_power.value
                    ),
                    "target_slot": self.pending_reaction_target_slot,
                    **({"requested_suit": self.pending_requested_suit} if self.pending_requested_suit else {}),
                    "allowed_reaction_power": (
                        self.pending_reaction_allowed_power.value
                        if self.pending_reaction_allowed_power
                        else None
                    ),
                    "actor_is_me": self.pending_reaction_actor_is_me,
                }
                if self.pending_reaction_power
                else None
            ),
            "legal_actions": [a.to_dict() for a in self.legal_actions],
            "power_availability": [pa.to_dict() for pa in self.power_availability],
            "can_concentrate": self.can_concentrate,
            "concentrate_disabled_reason": self.concentrate_disabled_reason,
            **message_fields(self.concentrate_disabled_reason, "concentrate_disabled_reason"),
            "public_log": [
                {**e.to_dict(), **message_fields(e.message)}
                for e in (self.public_log if self.config.power_condition else self.public_log[-25:])
            ],
            "last_hand_result": self.last_hand_result.to_player_dict() if self.last_hand_result else None,
        }

    def to_step_snapshot_dict(self) -> dict:
        return {
            **self._effect_payload(),
            "hand_number": self.hand_number,
            "phase": self.phase,
            "phase_index": self.phase_index,
            "decision_type": self.decision_type.value,
            "active_player_is_me": self.active_player_is_me,
            "first_actor_of_phase_is_me": self.first_actor_of_phase_is_me,
            "max_powers_per_hand": self.config.max_powers_per_hand,
            "is_finished": self.is_finished,
            "awaiting_next_hand": self.awaiting_next_hand,
            "winner_is_me": self.winner_is_me,
            "arcana_refill": self.arcana_refill,
            "scores": {"me": self.scores[0], "opponent": self.scores[1]},
            "me": {
                "hand": [c.to_dict() if c else None for c in self.my_hand],
                "sealed_slots": list(self.my_sealed_slots),
                "sealed_opened_slots": list(self.my_sealed_opened_slots),
                "arcana": self.my_arcana,
                "max_arcana": self.my_max_arcana,
                "powers_used": self.my_powers_used,
                "concentrated": self.my_concentrated,
                "acted_this_phase": self.my_acted_this_phase,
                "focus": self.my_focus,
                **({"max_focus": self.my_max_focus} if self.my_max_focus != 1 else {}),
                **({"concentrate_preserves_focus": True} if self.my_concentrate_preserves_focus else {}),
                **({"active_artifacts": list(self.my_active_artifacts)} if self.my_active_artifacts else {}),
                **({"catalyst_charges": self.my_catalyst_charges} if self.config.power_condition else {}),
                "silenced": self.my_silenced,
                "shielded_slots": list(self.my_shielded_slots),
                "known_by_opponent_slots": list(self.my_known_by_opponent_slots),
                "discarded_private": [c.to_dict() for c in self.my_discarded_private],
                "used_powers": [p.value for p in self.my_used_powers],
                "current_eval": self.my_current_eval.to_dict() if self.my_current_eval else None,
                "eval_unavailable_reason": self.eval_unavailable_reason,
            },
            "opponent": {
                "hand_visible": [c.to_dict() if c else None for c in self.opp_hand_visible],
                "sealed_slots": list(self.opp_sealed_slots),
                "arcana": self.opp_arcana,
                **({"max_arcana": self.opp_max_arcana} if self.opp_max_arcana is not None else {}),
                **({"active_artifacts": list(self.opp_active_artifacts)} if self.opp_active_artifacts else {}),
                **({"guardian_ready": self.opp_guardian_ready} if self.opp_guardian_ready is not None else {}),
                "powers_used": self.opp_powers_used,
                "concentrated": self.opp_concentrated,
                "acted_this_phase": self.opp_acted_this_phase,
                "focus": self.opp_focus,
                **({"catalyst_charges": self.opp_catalyst_charges} if self.config.power_condition else {}),
                "silenced": self.opp_silenced,
                "shielded_slots": list(self.opp_shielded_slots),
                "discarded_private_count": self.opp_discarded_private_count,
                "known_powers": [p.value for p in self.opp_known_powers],
                **({"power_history": [
                    {"power_id": power.value, "last_seen_hand": hand}
                    for power, hand in self.opp_power_history
                ]} if self.grimoire is not None else {}),
                "used_powers": [p.value for p in self.opp_used_powers],
                "last_non_mirror_power": (
                    self.opp_last_non_mirror_power.value if self.opp_last_non_mirror_power else None
                ),
            },
            "board": {
                "community": [c.to_dict() for c in self.community],
                "anchored_slots": list(self.anchored_community_slots),
                "deck_remaining_count": self.deck_remaining_count,
                "public_discard": [c.to_dict() for c in self.public_discard],
            },
            "private_intel": {
                "deck_predictions": [p.to_dict() for p in self.deck_predictions],
                **({"pending_choice_target_slot": self.pending_choice_target_slot} if self.config.power_condition else {}),
                "pending_choice_cards": (
                    [c.to_dict() for c in self.pending_choice_cards]
                    if self.pending_choice_cards
                    else None
                ),
            },
            "pending_reaction": (
                {
                    "power_id": self.pending_reaction_power.value,
                    "source_power_id": (
                        self.pending_reaction_source_power.value
                        if self.pending_reaction_source_power
                        else self.pending_reaction_power.value
                    ),
                    "target_slot": self.pending_reaction_target_slot,
                    **({"requested_suit": self.pending_requested_suit} if self.pending_requested_suit else {}),
                    "allowed_reaction_power": (
                        self.pending_reaction_allowed_power.value
                        if self.pending_reaction_allowed_power
                        else None
                    ),
                    "actor_is_me": self.pending_reaction_actor_is_me,
                }
                if self.pending_reaction_power
                else None
            ),
        }


class LabMatchEngine:
    """Stateless deterministic experimental engine parameterized by LabRuleConfig."""

    @classmethod
    def create_match(
        cls,
        config: LabRuleConfig,
        p0_powers: Sequence[PowerId],
        p1_powers: Sequence[PowerId],
        match_seed: int,
        starting_player: int = 0,
        scenario_id: str = "random_free",
        p1_initial_scouted_powers: Sequence[PowerId] = (),
        p0_initial_scouted_powers: Sequence[PowerId] = (),
        event_sink: Optional[List[dict]] = None,
        event_viewer_id: Optional[int] = None,
        seat_modifiers: Tuple[SeatBuildModifiers, SeatBuildModifiers] = (
            DEFAULT_SEAT_MODIFIERS,
            DEFAULT_SEAT_MODIFIERS,
        ),
    ) -> LabMatchState:
        p0_tuple = tuple(p0_powers)
        p1_tuple = tuple(p1_powers)
        if len(set(p0_tuple)) != len(p0_tuple) or len(set(p1_tuple)) != len(p1_tuple):
            raise ValueError("Equipped powers must be distinct per player.")
        grimoires = None
        if config.uses_grimoire:
            if len(p0_tuple) != FORMATION_SIZE or len(p1_tuple) != FORMATION_SIZE:
                raise ValueError("O grimório precisa de seis poderes distintos.")
            grimoires = (
                Grimoire(p0_tuple, minimum_hands=config.adaptation_min_hands),
                Grimoire(p1_tuple, minimum_hands=config.adaptation_min_hands),
            )
        elif not (1 <= len(p0_tuple) <= BALANCE.equipped_slots) or not (
            1 <= len(p1_tuple) <= BALANCE.equipped_slots
        ):
            raise ValueError(f"Each player must equip 1..{BALANCE.equipped_slots} powers.")

        allowed_powers = power_ids(config.power_condition)
        if any(pid not in allowed_powers for pid in (*p0_tuple, *p1_tuple)):
            raise ValueError("Poder indisponível nesta condição.")

        state = LabMatchState(
            config=config,
            match_seed=match_seed,
            starting_player=starting_player % 2,
            equipped_powers=(grimoires[0].active, grimoires[1].active) if grimoires else (p0_tuple, p1_tuple),
            grimoires=grimoires,
            scenario_id=scenario_id,
            publicly_known_powers=(
                set(p0_initial_scouted_powers),
                set(p1_initial_scouted_powers),
            ),
            seat_modifiers=seat_modifiers,
        )
        cls._deal_hand(state, hand_number=0, event_sink=event_sink, event_viewer_id=event_viewer_id)
        state.assert_invariants()
        return state

    @classmethod
    def _emit_event(
        cls,
        state: LabMatchState,
        event_sink: Optional[List[dict]],
        event_viewer_id: Optional[int],
        kind: str,
        **payload: Any,
    ) -> None:
        if event_sink is None:
            return
        if state.config.power_condition and event_viewer_id not in (0, 1):
            raise ValueError("O playback experimental exige um assento autorizado.")
        if event_viewer_id == 1 and kind != "sealed_reveal":
            zone = payload.get("target_zone")
            if isinstance(zone, str) and zone.startswith(("my_", "opp_")):
                payload["target_zone"] = ("opp_" if zone.startswith("my_") else "my_") + zone.split("_", 1)[1]
        h = state.current_hand
        item = {
            "seq": len(event_sink),
            "log_seq": state.public_log[-1].seq if state.public_log else -1,
            "hand_number": state.hand_number,
            "phase": h.current_phase_id(state.config) if h else state.config.phases[0].id,
            "kind": kind,
            **payload,
        }
        if event_viewer_id in (0, 1):
            item["snapshot"] = cls.get_authorized_view(state, event_viewer_id).to_step_snapshot_dict()
        event_sink.append(item)

    @classmethod
    def _deal_hand(
        cls,
        state: LabMatchState,
        hand_number: int,
        event_sink: Optional[List[dict]] = None,
        event_viewer_id: Optional[int] = None,
        *,
        swapped_seats: Tuple[bool, bool] = (False, False),
    ) -> None:
        scenario: Optional[LabScenario] = LAB_SCENARIOS.get(state.scenario_id)
        p0_hand, p1_hand, community, deck = materialize_hand_cards(
            state.config, state.match_seed, hand_number, scenario=scenario
        )

        sealed_slot = state.config.sealed_slot_index
        reveal_idx = state.config.sealed_reveal_phase_index
        mods0, mods1 = state.seat_modifiers
        rev0_idx = mods0.effective_sealed_reveal_phase(reveal_idx)
        rev1_idx = mods1.effective_sealed_reveal_phase(reveal_idx)
        seat0_rev = sealed_slot is None or rev0_idx is None or rev0_idx == 0
        seat1_rev = sealed_slot is None or rev1_idx is None or rev1_idx == 0
        sealed_revealed = seat0_rev and seat1_rev

        first_actor = (state.starting_player + hand_number) % 2
        config = state.config
        previous = state.current_hand
        recovery = config.arcana_recovery if previous is not None else None
        carried = (
            (previous.players[0].arcana, previous.players[1].arcana)
            if previous is not None and recovery is not None else (0, 0)
        )

        def _init_seat(pid: int, hand_cards: List[Card], mods: SeatBuildModifiers) -> Tuple[LabPlayerHandState, LabPlayerHandTelemetry]:
            seat_max_arcana = mods.effective_max_arcana(config.max_arcana)
            seat_max_focus = mods.effective_focus_max(config.focus_max)
            if previous is None or recovery is None:
                opening_target = min(seat_max_arcana, config.starting_arcana + mods.hand1_starting_arcana_delta)
                balance = max(0, opening_target)
                rec_gained = 0
                init_focus = min(seat_max_focus, mods.hand1_focus_bonus) if previous is None else 0
            else:
                seat_rec = mods.effective_recovery(recovery)
                assert seat_rec is not None
                extra_rec = 0
                extra_focus = 0
                if mods.residual_arcana_threshold is not None and carried[pid] >= mods.residual_arcana_threshold:
                    extra_rec += mods.residual_recovery_bonus
                    extra_focus += mods.residual_focus_bonus
                if swapped_seats[pid]:
                    extra_rec += mods.swap_recovery_bonus
                    extra_focus += mods.swap_focus_bonus
                balance, rec_gained = deal_arcana(
                    config.starting_arcana, seat_max_arcana, seat_rec + extra_rec, carried[pid]
                )
                init_focus = min(seat_max_focus, extra_focus)

            pl = LabPlayerHandState(player_id=pid, hand=hand_cards, arcana=balance, focus=init_focus)
            if mods.despertar_top_deck_peek and deck:
                pl.known_deck_positions[0] = deck[0]
            tel = LabPlayerHandTelemetry(
                arcana_initial=balance,
                arcana_carried=carried[pid],
                arcana_recovered=rec_gained,
                reached_arcana_capacity=balance == seat_max_arcana,
            )
            return pl, tel

        p0, t0 = _init_seat(0, p0_hand, mods0)
        p1, t1 = _init_seat(1, p1_hand, mods1)
        balance0, recovery0 = p0.arcana, t0.arcana_recovered
        balance1, recovery1 = p1.arcana, t1.arcana_recovered

        state.hand_number = hand_number
        state.awaiting_next_hand = False
        state.current_hand = LabHandState(
            hand_number=hand_number,
            phase_index=0,
            first_actor_of_hand=first_actor,
            deck=deck,
            deck_cursor=0,
            community=community,
            sealed_revealed=sealed_revealed,
            sealed_revealed_seats=[seat0_rev, seat1_rev],
            players=(p0, p1),
            telemetry=(t0, t1),
        )
        first_phase = state.config.phases[0]
        refill_note = "" if recovery is None else (
            f" Arcana inicial: Jogador {carried[0]} + {recovery0} = {balance0}, "
            f"Adversário {carried[1]} + {recovery1} = {balance1}."
        )
        cls._log(
            state,
            actor_id=None,
            event_type="hand_start",
            message=PlayerText(
                "chronicle.handStart" if recovery is None else "chronicle.handStartRecovery",
                f"Mão #{hand_number + 1} iniciada em {first_phase.label}. "
                f"Prioridade: {'Jogador' if first_actor == 0 else 'Adversário'}.{refill_note}",
                number=hand_number + 1, firstActorSeat=first_actor,
                **({"carry0": carried[0], "recovery0": recovery0, "balance0": balance0,
                    "carry1": carried[1], "recovery1": recovery1, "balance1": balance1}
                   if recovery is not None else {}),
            ),
        )
        cls._emit_event(
            state,
            event_sink,
            event_viewer_id,
            "hand_start",
            actor_id=None,
            first_actor_id=first_actor,
            log_message=state.public_log[-1].message,
        )

    @classmethod
    def start_next_hand(
        cls,
        state: LabMatchState,
        event_sink: Optional[List[dict]] = None,
        event_viewer_id: Optional[int] = None,
    ) -> None:
        if state.grimoires is not None:
            raise IllegalActionError("Confirme a formação para a próxima mão.")
        if state.is_finished:
            raise IllegalActionError("Match is already finished.")
        if not state.awaiting_next_hand:
            raise IllegalActionError("Current hand is still in progress.")
        cls._deal_hand(state, state.hand_number + 1, event_sink=event_sink, event_viewer_id=event_viewer_id)
        state.assert_invariants()

    @classmethod
    def confirm_grimoire(
        cls,
        state: LabMatchState,
        player_id: int,
        hand_number: int,
        reserve: Optional[PowerId],
        event_sink: Optional[List[dict]] = None,
        event_viewer_id: Optional[int] = None,
    ) -> bool:
        if state.grimoires is None or player_id not in (0, 1):
            raise IllegalActionError("Grimório indisponível.")
        grimoire = state.grimoires[player_id]
        if hand_number in grimoire.confirmations:
            if grimoire.confirmations[hand_number] != reserve:
                raise IllegalActionError("A formação desta mão já foi confirmada.")
            return False
        if state.is_finished or not state.awaiting_next_hand or hand_number != state.hand_number:
            raise IllegalActionError("A formação não está aberta para esta mão.")
        if reserve is not None and (reserve not in grimoire.reserves or hand_number < grimoire.next_swap_after):
            raise IllegalActionError("Este poder não pode entrar na próxima mão.")

        grimoire.confirmations[hand_number] = reserve
        state.action_trace.append((player_id, {
            "type": "confirm_grimoire", "hand_number": hand_number,
            "reserve": reserve.value if reserve is not None else None,
        }))
        if any(hand_number not in g.confirmations for g in state.grimoires):
            return False
        first, second = state.grimoires
        swapped = (first.confirmations[hand_number] is not None, second.confirmations[hand_number] is not None)
        first.apply(hand_number)
        second.apply(hand_number)
        state.equipped_powers = (first.active, second.active)
        cls._deal_hand(state, hand_number + 1, event_sink, event_viewer_id, swapped_seats=swapped)
        state.assert_invariants()
        return True

    @classmethod
    def get_decision_context(cls, state: LabMatchState) -> Tuple[Optional[int], DecisionType]:
        if state.is_finished:
            return None, DecisionType.MATCH_COMPLETE
        if state.awaiting_next_hand or state.current_hand is None or state.current_hand.finished:
            return None, DecisionType.HAND_COMPLETE
        h = state.current_hand
        if h.pending_choice is not None:
            return h.pending_choice.actor_id, h.pending_choice.choice_type
        if h.pending_effect is not None:
            return h.pending_effect.reactor_id, DecisionType.REACTION
        first = h.first_actor_of_phase()
        second = 1 - first
        if not h.players[first].acted_this_phase:
            return first, DecisionType.NORMAL
        if not h.players[second].acted_this_phase:
            return second, DecisionType.NORMAL
        return None, DecisionType.HAND_COMPLETE

    @classmethod
    def _accessible_private_slots(cls, state: LabMatchState, owner_id: int) -> Tuple[int, ...]:
        h = state.current_hand
        assert h is not None
        n = len(h.players[owner_id].hand)
        sealed_slot = state.config.sealed_slot_index
        if sealed_slot is None or h.sealed_revealed_seats[owner_id] or state.config.allow_sealed_power_exception:
            return tuple(range(n))
        return tuple(i for i in range(n) if i != sealed_slot)

    @classmethod
    def _effective_cost_details(
        cls,
        state: LabMatchState,
        player_id: int,
        power_id: PowerId,
        copied_power_id: Optional[PowerId] = None,
        *,
        reaction: bool = False,
    ) -> Tuple[int, bool, bool, bool, bool]:
        h = state.current_hand
        assert h is not None
        config = state.config
        p = h.players[player_id]
        mods = state.seat_modifiers[player_id]
        if power_id == PowerId.ESPELHO:
            espelho_upg = mods.upgrade_for(PowerId.ESPELHO.value)
            mirror_min = 1 if espelho_upg == "espelho_adaptado" else config.mirror_min_cost
            copied_spec = power_spec(copied_power_id, config.power_condition) if copied_power_id else None
            base_cost = copied_spec.base_cost if copied_spec else 0
            cost = max(mirror_min, base_cost)
            focus_disc = False
            if (
                not reaction
                and espelho_upg == "espelho_adaptado"
                and copied_spec is not None
                and copied_spec.category == PowerCategory.MANIPULATION
                and copied_spec.id != INVESTIDA
                and p.focus > 0
            ):
                reduced = max(config.min_power_cost, cost - config.focus_discount)
                if reduced < cost:
                    cost = reduced
                    focus_disc = True
            used_interf = False
            if not reaction and mods.first_interference_discount > 0 and not p.first_interf_discount_used:
                reduced = max(config.min_power_cost, cost - mods.first_interference_discount)
                if reduced < cost:
                    cost = reduced
                    used_interf = True
            return cost, focus_disc, False, False, used_interf
        spec = power_spec(power_id, config.power_condition)
        upg = mods.upgrade_for(power_id.value)
        base = spec.base_cost
        if power_id == INVESTIDA and config.investida_v2 and h.phase_index >= 1:
            base = 1 if upg == "investida_fluida" else 2
        elif upg in (
            "transmutacao_eficiente",
            "eco_economico",
            "ancora_eficiente",
        ):
            base = 1
        elif upg in (
            "escolha_economica",
            "reescrita_fluida",
            "oraculo_eficiente",
            "desorientar_eficiente",
        ):
            base = 2
        if power_id == TRANSPOSICAO and upg != "transposicao_maestral":
            return base, False, False, False, False
        cost = base
        focus_disc = False
        cat_disc = False
        if not reaction and power_id != INVESTIDA and spec.category == PowerCategory.MANIPULATION and p.focus > 0:
            discounted = max(config.min_power_cost, cost - config.focus_discount)
            if discounted < cost:
                cost = discounted
                focus_disc = True
        catalyst = p.catalyst
        if (
            not reaction and not focus_disc and catalyst and h.phase_index > catalyst.last_discount_phase
            and spec.consumes_phase_action and cost >= 2 and cost > config.min_power_cost
        ):
            cost = cost - 1
            cat_disc = True
        used_manip = False
        used_interf = False
        if not reaction:
            if spec.category == PowerCategory.MANIPULATION and mods.first_manipulation_discount > 0 and not p.first_manip_discount_used:
                reduced = max(config.min_power_cost, cost - mods.first_manipulation_discount)
                if reduced < cost:
                    cost = reduced
                    used_manip = True
            elif spec.category == PowerCategory.INTERFERENCE and mods.first_interference_discount > 0 and not p.first_interf_discount_used:
                reduced = max(config.min_power_cost, cost - mods.first_interference_discount)
                if reduced < cost:
                    cost = reduced
                    used_interf = True
        return cost, focus_disc, cat_disc, used_manip, used_interf

    @classmethod
    def _effective_cost(
        cls,
        state: LabMatchState,
        player_id: int,
        power_id: PowerId,
        copied_power_id: Optional[PowerId] = None,
        *,
        reaction: bool = False,
    ) -> Tuple[int, bool, bool]:
        cost, focus_disc, cat_disc, _, _ = cls._effective_cost_details(
            state, player_id, power_id, copied_power_id, reaction=reaction
        )
        return cost, focus_disc, cat_disc

    @classmethod
    def _opponent_has_future_magic_opportunity(cls, state: LabMatchState, actor_id: int) -> bool:
        h = state.current_hand
        assert h is not None
        opp_id = 1 - actor_id
        opp = h.players[opp_id]
        cap = state.config.max_powers_per_hand
        if cap is not None and opp.powers_used_this_hand >= cap:
            return False
        if state.config.single_use_powers_per_hand and opp.used_powers.issuperset(state.equipped_powers[opp_id]):
            return False
        if not opp.acted_this_phase:
            return True
        if h.phase_index < len(state.config.phases) - 1:
            return True
        return False

    @staticmethod
    def _persistent_effects(h: LabHandState) -> List[LabEffect]:
        if h.finished:
            return []
        effects = [LabEffect(PowerId.ANCORA, h.anchor_owners.get(slot, 0), slot)
                   for slot in sorted(h.anchored_community_slots)]
        for player in h.players:
            effects.extend(LabEffect(PowerId.ESCUDO_ARCANO, player.player_id, slot)
                           for slot in sorted(player.shielded_slots))
            if player.catalyst is not None:
                effects.append(LabEffect(CATALISADOR, player.player_id))
            if player.marked_opponent_slot is not None:
                effects.append(LabEffect(MARCA, player.player_id, player.marked_opponent_slot))
        return effects

    @staticmethod
    def _replace_private(h: LabHandState, owner_id: int, slot: int, new_card: Card,
                         *, private_discard: bool = True, state: Optional[LabMatchState] = None) -> None:
        owner = h.players[owner_id]
        observer = h.players[1 - owner_id]
        owner.hand[slot] = new_card
        owner.shielded_slots.discard(slot)
        before = observer.known_opponent_slots.pop(slot, None)
        if before is not None and private_discard:
            observer.known_opponent_discards.add(before)
        if observer.marked_opponent_slot == slot:
            observer.marked_opponent_slot = None
            observer.known_opponent_slots[slot] = new_card
            h.telemetry[observer.player_id].marks_triggered += 1
            if state is not None:
                obs_mods = state.seat_modifiers[observer.player_id]
                if obs_mods.upgrade_for(MARCA.value) == "marca_lucrativa":
                    obs_max = obs_mods.effective_max_arcana(state.config.max_arcana)
                    gain = min(1, obs_max - observer.arcana)
                    if gain > 0:
                        observer.arcana += gain
                        h.telemetry[observer.player_id].arcana_gained_artifacts += gain

    @classmethod
    def _legal_actions_for_effective_power(
        cls,
        state: LabMatchState,
        player_id: int,
        source_power_id: PowerId,
        effective_power_id: PowerId,
    ) -> Tuple[List[Action], Optional[str]]:
        h = state.current_hand
        assert h is not None
        p = h.players[player_id]
        opp_id = 1 - player_id
        opp = h.players[opp_id]

        mods = state.seat_modifiers[player_id]
        valid_indices = get_power_valid_phase_indices(effective_power_id, state.config, mods)
        if h.phase_index not in valid_indices:
            labels = get_power_valid_phase_labels(effective_power_id, state.config, mods)
            if state.config.power_condition and len(labels) > 2:
                return [], PlayerText("availability.wrongPhase", f"Disponível de {labels[0]} a {labels[-1]}.")
            return [], PlayerText("availability.wrongPhase", f"Disponível apenas nas fases: {', '.join(labels)}.")

        own_slots = cls._accessible_private_slots(state, player_id)
        opp_slots = cls._accessible_private_slots(state, opp_id)

        if effective_power_id == INVESTIDA:
            if len(h.deck) < 2:
                return [], PlayerText("availability.needsTwoDeckCards", "Baralho sem duas cartas disponíveis.")
            return [Action(ActionType.USE_POWER, source_power_id, target_slot=s) for s in own_slots], None

        if effective_power_id == CATALISADOR:
            return [Action(ActionType.USE_POWER, source_power_id)], None

        if effective_power_id == PACTO:
            if mods.upgrade_for(PACTO.value) != "pacto_amplo" and p.arcana >= mods.effective_max_arcana(state.config.max_arcana):
                return [], PlayerText("availability.pactNeedsRoom", "Requer espaço na reserva de Arcana antes do pagamento.")
            if not h.deck:
                return [], PlayerText("availability.deckEmpty", "Baralho vazio.")
            return [Action(ActionType.USE_POWER, source_power_id, target_slot=slot) for slot in own_slots], None

        if effective_power_id == MARCA:
            if p.marked_opponent_slot is not None:
                return [], PlayerText("availability.markActive", "Já existe uma Marca sua em jogo.")
            slots = [slot for slot in opp_slots if slot not in opp.shielded_slots]
            return ([Action(ActionType.USE_POWER, source_power_id, target_slot=slot) for slot in slots],
                    None if slots else PlayerText("availability.noUnprotectedOpenRivalCard",
                                                  "Nenhuma carta rival aberta e desprotegida disponível."))

        if effective_power_id == DISSIPACAO:
            effects = cls._persistent_effects(h)
            return ([Action(ActionType.USE_POWER, source_power_id, target_slot=index) for index in range(len(effects))],
                    None if effects else PlayerText("availability.noEffectToDispel",
                                                    "Nenhum efeito em jogo pode ser dissipado."))

        if effective_power_id == TRANSPOSICAO:
            max_transp = 2 if mods.upgrade_for(TRANSPOSICAO.value) == "transposicao_maestral" else 1
            if p.transposition_uses_this_hand >= max_transp:
                return [], PlayerText("availability.transpositionAttempted", "Já houve uma tentativa de Transposição nesta mão.")
            excluded = {*h.community, *h.public_discard, *p.discarded_private, *p.known_opponent_discards}
            excluded.update(card for slot, card in p.known_opponent_slots.items() if slot in opp.shielded_slots)
            actions = [Action(ActionType.USE_POWER, source_power_id, target_slot=slot, secondary_index=int(suit))
                       for slot, card in enumerate(h.community) if slot not in h.anchored_community_slots
                       for suit in Suit if Card(card.rank, suit) not in excluded]
            return (actions, None if actions else PlayerText("availability.noTranspositionTarget", "Nenhuma comunitária ou face elegível para troca."))

        if effective_power_id == PowerId.TRANSMUTACAO:
            if len(h.deck) < 1:
                return [], PlayerText("availability.deckTooSmall", "Baralho sem cartas suficientes.")
            return [Action(ActionType.USE_POWER, source_power_id, target_slot=s) for s in own_slots], None

        if effective_power_id == PowerId.ESCOLHA_ARCANA:
            if len(h.deck) < 2:
                return [], PlayerText("availability.needsTwoDeckCards", "Baralho sem cartas suficientes para comprar duas cartas.")
            return [Action(ActionType.USE_POWER, source_power_id)], None

        if effective_power_id == PowerId.REESCREVER_DESTINO:
            if len(h.deck) < 1:
                return [], PlayerText("availability.deckTooSmall", "Baralho sem cartas suficientes.")
            unanchored = [i for i in range(len(h.community)) if i not in h.anchored_community_slots]
            if not unanchored:
                return [], PlayerText("availability.boardAnchored", "Todas as cartas comunitárias reveladas estão ancoradas.")
            return [Action(ActionType.USE_POWER, source_power_id, target_slot=i) for i in unanchored], None

        if effective_power_id == PowerId.ECO_DO_PASSADO:
            if not p.discarded_private:
                return [], PlayerText("availability.noPrivateDiscard", "Nenhuma carta privada descartada nesta mão para recuperar.")
            actions = [
                Action(ActionType.USE_POWER, source_power_id, target_slot=slot, secondary_index=disc_idx)
                for slot in own_slots
                for disc_idx in range(len(p.discarded_private))
            ]
            return actions, None

        if effective_power_id == PowerId.OLHO_ARCANO:
            valid_slots = [
                s for s in opp_slots if s not in p.known_opponent_slots and s not in opp.shielded_slots
            ]
            if not valid_slots:
                return [], PlayerText("availability.noUnprotectedOpenRivalCard", "Nenhuma carta adversária aberta e desprotegida disponível.")
            return [Action(ActionType.USE_POWER, source_power_id, target_slot=s) for s in valid_slots], None

        if effective_power_id == PowerId.PRESSAGIO:
            if len(h.deck) < 1:
                return [], PlayerText("availability.deckEmpty", "Baralho vazio.")
            return [Action(ActionType.USE_POWER, source_power_id)], None

        if effective_power_id == PowerId.ORACULO:
            if len(h.deck) < 2:
                return [], PlayerText("availability.needsTwoDeckCards", "Baralho sem duas cartas disponíveis.")
            return [Action(ActionType.USE_POWER, source_power_id)], None

        if effective_power_id == PowerId.DESORIENTAR:
            valid_slots = [s for s in opp_slots if s not in opp.shielded_slots]
            if not valid_slots:
                return [], PlayerText("availability.noUnprotectedRivalCard", "Nenhuma carta adversária elegível e desprotegida disponível.")
            if len(h.deck) < 1:
                return [], PlayerText("availability.deckTooSmall", "Baralho sem cartas suficientes.")
            return [Action(ActionType.USE_POWER, source_power_id, target_slot=s) for s in valid_slots], None

        if effective_power_id == PowerId.SILENCIO:
            if opp.silenced:
                return [], PlayerText("availability.rivalSilenced", "O adversário já está sob efeito de Silêncio.")
            if not cls._opponent_has_future_magic_opportunity(state, player_id):
                cap = state.config.max_powers_per_hand
                if cap is not None and opp.powers_used_this_hand >= cap:
                    return [], PlayerText("availability.rivalHandLimit", "O adversário atingiu o limite de poderes nesta mão.")
                return [], PlayerText("availability.noRivalCastRemaining", "O adversário não possui oportunidade futura válida de magia nesta mão.")
            return [Action(ActionType.USE_POWER, source_power_id)], None

        if effective_power_id == PowerId.ESCUDO_ARCANO:
            unshielded = [s for s in own_slots if s not in p.shielded_slots]
            if not unshielded:
                return [], PlayerText("availability.myHandShielded", "Todas as cartas privadas elegíveis já estão protegidas.")
            return [Action(ActionType.USE_POWER, source_power_id, target_slot=s) for s in unshielded], None

        if effective_power_id == PowerId.ANCORA:
            unanchored = [i for i in range(len(h.community)) if i not in h.anchored_community_slots]
            if not unanchored:
                return [], PlayerText("availability.boardAnchored", "Todas as cartas comunitárias já estão ancoradas.")
            return [Action(ActionType.USE_POWER, source_power_id, target_slot=i) for i in unanchored], None

        return [], PlayerText("availability.mirrorRecursion", "Poder não pode ser copiado recursivamente.")

    @classmethod
    def get_power_availability(cls, state: LabMatchState, player_id: int) -> List[PowerAvailability]:
        h = state.current_hand
        if h is None:
            return []
        active_player, decision_type = cls.get_decision_context(state)
        p = h.players[player_id]
        opp = h.players[1 - player_id]
        cap = state.config.max_powers_per_hand
        results: List[PowerAvailability] = []

        for pid in state.equipped_powers[player_id]:
            copied_id = opp.last_non_mirror_power if pid == PowerId.ESPELHO else None
            uncopyable = copied_id in EXPERIMENTAL_POWERS
            if uncopyable:
                copied_id = None
            is_reaction = decision_type == DecisionType.REACTION and active_player == player_id
            cost, discounted, catalyst_discounted = cls._effective_cost(
                state, player_id, pid, copied_id, reaction=is_reaction,
            )

            if decision_type == DecisionType.REACTION and active_player == player_id:
                pe = h.pending_effect
                assert pe is not None
                reaction_slot = dict(cls._reaction_options(pe)).get(pid)
                if reaction_slot is not None:
                    if state.config.single_use_powers_per_hand and pid in p.used_powers:
                        results.append(PowerAvailability(pid, False, cost, False, None, PlayerText("availability.powerAlreadyUsed", "Já utilizado nesta mão.")))
                    elif p.silenced:
                        results.append(PowerAvailability(pid, False, cost, False, None, PlayerText("availability.silencedReaction", "Bloqueado por Silêncio.")))
                    elif cap is not None and p.powers_used_this_hand >= cap:
                        results.append(PowerAvailability(pid, False, cost, False, None, PlayerText("availability.handLimit", "Limite de poderes da mão atingido.")))
                    elif p.arcana < cost:
                        results.append(PowerAvailability(pid, False, cost, False, None, PlayerText("availability.insufficientArcanaReaction", f"Arcana insuficiente (precisa {cost}).", cost=cost)))
                    else:
                        act = Action(ActionType.REACT_POWER, pid, target_slot=reaction_slot)
                        results.append(PowerAvailability(pid, True, cost, False, None, None, (act,)))
                else:
                    results.append(
                        PowerAvailability(
                            pid, False, cost, discounted, copied_id,
                            PlayerText("availability.incompatibleReaction", "Reação incompatível.") if state.config.uses_grimoire else
                            PlayerText("availability.incompatibleReaction", "Apenas a reação defensiva compatível pode responder agora."),
                        )
                    )
                continue

            if decision_type != DecisionType.NORMAL or active_player != player_id:
                reason = PlayerText("availability.pendingResolution", "Aguardando resolução pendente.") if active_player == player_id else PlayerText("availability.notYourTurn", "Não é seu turno de ação.")
                eff = copied_id if pid == PowerId.ESPELHO and copied_id else pid
                results.append(
                    PowerAvailability(
                        pid, False, cost, discounted, copied_id, reason,
                        consumes_phase_action=power_spec(eff, state.config.power_condition).consumes_phase_action,
                    )
                )
                continue

            effective_id = copied_id if pid == PowerId.ESPELHO else pid
            consumes_phase = (
                power_spec(effective_id, state.config.power_condition).consumes_phase_action if effective_id is not None else True
            )

            if state.config.single_use_powers_per_hand and pid in p.used_powers:
                results.append(
                    PowerAvailability(pid, False, cost, discounted, copied_id, PlayerText("availability.powerAlreadyUsed", "Já utilizado nesta mão."), consumes_phase_action=consumes_phase, catalyst_discounted=catalyst_discounted)
                )
                continue
            if cap is not None and p.powers_used_this_hand >= cap:
                results.append(
                    PowerAvailability(pid, False, cost, discounted, copied_id, PlayerText("availability.handLimitCount", f"Limite de {cap} poderes por mão atingido.", count=cap), consumes_phase_action=consumes_phase, catalyst_discounted=catalyst_discounted)
                )
                continue
            if p.silenced:
                results.append(
                    PowerAvailability(pid, False, cost, discounted, copied_id, PlayerText("availability.silencedTurn", "Silenciado nesta oportunidade (apenas Passar ou Concentrar)."), consumes_phase_action=consumes_phase, catalyst_discounted=catalyst_discounted)
                )
                continue
            if pid == PowerId.ESPELHO and copied_id is None:
                results.append(
                    PowerAvailability(
                        pid, False, cost, False, None,
                        PlayerText("availability.uncopyableRivalPower", "O último poder do adversário não pode ser copiado.") if uncopyable
                        else PlayerText("availability.noRivalPowerToCopy", "O adversário ainda não usou um poder copiável nesta mão."),
                    )
                )
                continue

            assert effective_id is not None
            if consumes_phase and p.normal_powers_this_phase >= BALANCE.max_powers_per_phase:
                results.append(
                    PowerAvailability(pid, False, cost, discounted, copied_id, PlayerText("availability.normalPhaseLimit", f"Limite de {BALANCE.max_powers_per_phase} poder normal por fase atingido.", count=BALANCE.max_powers_per_phase), consumes_phase_action=True)
                )
                continue
            if not consumes_phase and p.prep_powers_this_phase >= 1:
                results.append(
                    PowerAvailability(pid, False, cost, discounted, copied_id, PlayerText("availability.prepPhaseLimit", "Limite de 1 preparo instantâneo por fase atingido."), consumes_phase_action=False)
                )
                continue
            if (
                pid in OPENING_POWERS
                and not (pid == INVESTIDA and state.config.investida_v2)
                and not (pid == CATALISADOR and state.seat_modifiers[player_id].upgrade_for(CATALISADOR.value) == "catalisador_flexivel" and h.phase_index in (0, 1))
                and h.phase_index != 0
            ):
                results.append(PowerAvailability(pid, False, cost, False, None, PlayerText("availability.awakeningOnly", "Disponível apenas no Despertar.")))
                continue
            if p.arcana < cost:
                results.append(
                    PowerAvailability(pid, False, cost, discounted, copied_id, PlayerText("availability.insufficientArcana", f"Arcana insuficiente ({p.arcana}/{cost}).", balance=p.arcana, cost=cost), consumes_phase_action=consumes_phase, catalyst_discounted=catalyst_discounted)
                )
                continue

            acts, reason = cls._legal_actions_for_effective_power(state, player_id, pid, effective_id)
            if not acts:
                results.append(
                    PowerAvailability(pid, False, cost, discounted, copied_id, reason, consumes_phase_action=consumes_phase, catalyst_discounted=catalyst_discounted)
                )
            else:
                results.append(
                    PowerAvailability(pid, True, cost, discounted, copied_id, None, tuple(acts), consumes_phase_action=consumes_phase, catalyst_discounted=catalyst_discounted)
                )

        return results

    @classmethod
    def _can_concentrate(cls, state: LabMatchState, player_id: int) -> Tuple[bool, Optional[str]]:
        active_player, decision_type = cls.get_decision_context(state)
        if decision_type != DecisionType.NORMAL or active_player != player_id:
            return False, PlayerText("availability.concentrateTiming", "Disponível apenas em sua oportunidade normal.")
        h = state.current_hand
        assert h is not None
        p = h.players[player_id]
        if p.concentrated_this_hand and state.config.concentrate_mode == "once":
            return False, PlayerText("availability.concentrateUsed", "Concentrar já foi usado nesta mão.")
        seat_max = state.seat_modifiers[player_id].effective_max_arcana(state.config.max_arcana)
        if p.arcana >= seat_max:
            return False, PlayerText("availability.arcanaFull", f"Arcana já está no máximo ({seat_max}).", limit=seat_max)
        return True, None

    @classmethod
    def get_legal_actions(cls, state: LabMatchState, player_id: int) -> List[Action]:
        active_player, decision_type = cls.get_decision_context(state)
        if active_player != player_id or state.current_hand is None:
            return []
        h = state.current_hand

        if decision_type == DecisionType.ESCOLHA_ARCANA:
            own_slots = cls._accessible_private_slots(state, player_id)
            return [
                Action(ActionType.CHOOSE_ESCOLHA_ARCANA, target_slot=slot, secondary_index=drawn_idx)
                for drawn_idx in (0, 1)
                for slot in own_slots
            ]

        if decision_type == DecisionType.INVESTIDA:
            return [Action(ActionType.CHOOSE_INVESTIDA, secondary_index=i)
                    for i in range(2 if state.config.investida_v2 else 3)]

        if decision_type == DecisionType.ORACULO:
            return [
                Action(ActionType.CHOOSE_ORACULO_ORDER, secondary_index=0),
                Action(ActionType.CHOOSE_ORACULO_ORDER, secondary_index=1),
            ]

        if decision_type == DecisionType.TRANSMUTACAO_SCRY:
            return [
                Action(ActionType.CHOOSE_TRANSMUTACAO_SCRY, secondary_index=0),
                Action(ActionType.CHOOSE_TRANSMUTACAO_SCRY, secondary_index=1),
            ]

        if decision_type == DecisionType.REACTION:
            pe = h.pending_effect
            assert pe is not None
            actions = [Action(ActionType.REACT_PASS)]
            for pa in cls.get_power_availability(state, player_id):
                if pa.available:
                    actions.extend(pa.legal_actions)
            return actions

        if decision_type == DecisionType.NORMAL:
            actions: List[Action] = [Action(ActionType.PASS)]
            can_conc, _ = cls._can_concentrate(state, player_id)
            if can_conc:
                actions.append(Action(ActionType.CONCENTRATE))
            for pa in cls.get_power_availability(state, player_id):
                if pa.available:
                    actions.extend(pa.legal_actions)
            return actions

        return []

    @classmethod
    def _can_defender_react(
        cls,
        state: LabMatchState,
        defender_id: int,
        effective_power_id: PowerId,
        *, candidate: Optional[PowerId] = None,
    ) -> Optional[PowerId]:
        h = state.current_hand
        assert h is not None
        defender = h.players[defender_id]
        if defender.acted_this_phase or defender.silenced:
            return None
        cap = state.config.max_powers_per_hand
        if cap is not None and defender.powers_used_this_hand >= cap:
            return None

        candidate = candidate or _REACTION_WARDS.get(effective_power_id)
        if candidate is None or candidate not in state.equipped_powers[defender_id]:
            return None
        if state.config.single_use_powers_per_hand and candidate in defender.used_powers:
            return None
        cost, _, _ = cls._effective_cost(state, defender_id, candidate, reaction=True)
        if defender.arcana < cost:
            return None
        return candidate

    @staticmethod
    def _reaction_options(effect: PendingEffect) -> Tuple[Tuple[PowerId, int], ...]:
        if effect.allowed_reaction_power is None:
            return effect.reaction_options
        return ((effect.allowed_reaction_power, effect.target_slot),)

    @classmethod
    def _transposition_defenses(cls, state: LabMatchState, defender: int, board_slot: int,
                               requested: Card) -> Tuple[Tuple[PowerId, int], ...]:
        h = state.current_hand
        assert h is not None
        options = []
        if cls._can_defender_react(state, defender, TRANSPOSICAO, candidate=PowerId.ANCORA):
            options.append((PowerId.ANCORA, board_slot))
        rival = h.players[defender]
        if requested in rival.hand:
            slot = rival.hand.index(requested)
            if (slot in cls._accessible_private_slots(state, defender) and slot not in rival.shielded_slots
                    and cls._can_defender_react(state, defender, TRANSPOSICAO, candidate=PowerId.ESCUDO_ARCANO)):
                options.append((PowerId.ESCUDO_ARCANO, slot))
        return tuple(options)

    @classmethod
    def _record_decision_telemetry(
        cls,
        state: LabMatchState,
        player_id: int,
        action: Action,
        decision_type: DecisionType,
        power_avail: Sequence[PowerAvailability],
    ) -> None:
        h = state.current_hand
        assert h is not None
        tel = h.telemetry[player_id]
        phase_id = h.current_phase_id(state.config)
        if state.config.power_condition and decision_type == DecisionType.REACTION and not any(
            pa.available for pa in power_avail
        ):
            return
        tel.actions_by_phase.setdefault(phase_id, []).append(
            f"{action.type.value}:{action.power_id.value}" if action.power_id else action.type.value
        )

        if decision_type == DecisionType.REACTION:
            tel.reactions_offered += any(pa.available for pa in power_avail)
            if action.type == ActionType.REACT_POWER:
                tel.reactions_taken += 1
            return

        if decision_type != DecisionType.NORMAL:
            return

        tel.normal_decisions += 1
        any_magic = any(pa.available for pa in power_avail)
        if any_magic:
            tel.steps_with_magic_available += 1
        else:
            tel.steps_without_magic_available += 1

        if action.type == ActionType.PASS:
            tel.pass_count += 1
            if any_magic:
                tel.steps_passed_despite_legal_magic += 1

        for pa in power_avail:
            if pa.available or not pa.disabled_reason:
                continue
            r = pa.disabled_reason
            if "Limite de" in r and "mão" in r:
                bucket = "cap_hand"
            elif "Arcana insuficiente" in r:
                bucket = "arcana"
            elif r.startswith(("Apenas nas fases", "Disponível apenas", "Disponível de")):
                bucket = "phase_window"
            elif "Silenciado" in r:
                bucket = "silenced"
            elif "Já utilizado" in r:
                bucket = "already_used"
            else:
                bucket = "no_target_or_precondition"
            tel.block_reasons[bucket] = tel.block_reasons.get(bucket, 0) + 1

    @classmethod
    def step(
        cls,
        state: LabMatchState,
        player_id: int,
        action: Action,
        event_sink: Optional[List[dict]] = None,
        event_viewer_id: Optional[int] = None,
    ) -> None:
        legal = cls.get_legal_actions(state, player_id)
        if action not in legal:
            raise IllegalActionError(
                f"Illegal action {action} for player {player_id}. Legal actions: {legal}"
            )

        assert state.current_hand is not None
        h = state.current_hand
        _, decision_type = cls.get_decision_context(state)
        power_avail = cls.get_power_availability(state, player_id)
        cls._record_decision_telemetry(state, player_id, action, decision_type, power_avail)

        p = h.players[player_id]
        opp_id = 1 - player_id
        opp = h.players[opp_id]
        tel = h.telemetry[player_id]

        state.action_trace.append((player_id, action.to_dict()))
        actor_label = "Jogador" if player_id == 0 else "Adversário"

        if action.type == ActionType.PASS:
            p.acted_this_phase = True
            expired_silence = p.silenced
            if p.silenced:
                p.silenced = False
                cls._log(state, player_id, "pass", PlayerText("chronicle.passSilenceEnded", f"{actor_label} passou (Silêncio expirado)."))
            else:
                cls._log(state, player_id, "pass", PlayerText("chronicle.pass", f"{actor_label} passou."))
            cls._emit_event(
                state, event_sink, event_viewer_id, "pass",
                actor_id=player_id, expired_silence=expired_silence,
                log_message=state.public_log[-1].message,
            )
            cls._advance_if_phase_complete(state, event_sink=event_sink, event_viewer_id=event_viewer_id)

        elif action.type == ActionType.CONCENTRATE:
            mods = state.seat_modifiers[player_id]
            seat_max_arcana = mods.effective_max_arcana(state.config.max_arcana)
            conc_gain = mods.effective_concentrate_gain(state.config.concentrate_gain)
            arcana_before = p.arcana
            focus_before = p.focus
            p.arcana = min(seat_max_arcana, p.arcana + conc_gain)
            if state.config.concentrate_mode == "spend_focus" and not mods.concentrate_preserves_focus:
                p.focus = 0
            gained = p.arcana - arcana_before
            if not tel.concentrate_used:
                tel.concentrate_phase = h.current_phase_id(state.config)
                tel.arcana_before_concentrate = arcana_before
            tel.concentrate_used = True
            tel.concentrate_count += 1
            tel.concentrate_focus_spent += focus_before - p.focus
            tel.arcana_gained_concentrate += gained
            tel.reached_arcana_capacity |= p.arcana == seat_max_arcana

            p.concentrated_this_hand = True
            p.acted_this_phase = True
            expired_silence = p.silenced
            p.silenced = False
            changes = [f"+{gained} Arcana, agora {p.arcana}"]
            if focus_before > p.focus:
                changes.append(f"gastou {focus_before - p.focus} Foco")
            if expired_silence:
                changes.append("Silêncio expirado")
            cls._log(state, player_id, "concentrate", PlayerText("chronicle.concentrate", f"{actor_label} concentrou ({', '.join(changes)}).", gain=gained, balance=p.arcana, focusSpent=focus_before - p.focus, silenceEnded=expired_silence))
            cls._emit_event(
                state, event_sink, event_viewer_id, "concentrate",
                actor_id=player_id, arcana_before=arcana_before, arcana_after=p.arcana,
                focus_before=focus_before, focus_after=p.focus,
                expired_silence=expired_silence, log_message=state.public_log[-1].message,
            )
            if arcana_before <= 2 and state.scores[player_id] < state.scores[opp_id]:
                cls._award_guardian_bonus(state, player_id, "ampulheta", event_sink, event_viewer_id)
            cls._advance_if_phase_complete(state, event_sink=event_sink, event_viewer_id=event_viewer_id)

        elif action.type == ActionType.USE_POWER:
            assert action.power_id is not None
            source_pid = action.power_id
            copied_id = opp.last_non_mirror_power if source_pid == PowerId.ESPELHO else None
            effective_pid = copied_id if source_pid == PowerId.ESPELHO else source_pid
            assert effective_pid is not None
            effective_spec = power_spec(effective_pid, state.config.power_condition)
            effective_consumes_phase = effective_spec.consumes_phase_action

            mods = state.seat_modifiers[player_id]
            seat_max_arcana = mods.effective_max_arcana(state.config.max_arcana)
            seat_max_focus = mods.effective_focus_max(state.config.focus_max)
            cost, focus_discounted, catalyst_discounted, used_manip_disc, used_interf_disc = cls._effective_cost_details(
                state, player_id, source_pid, copied_id
            )
            arcana_before = p.arcana
            focus_before = p.focus
            p.arcana -= cost
            tel.arcana_spent += cost
            phase = h.current_phase_id(state.config)
            tel.arcana_spent_by_phase[phase] = tel.arcana_spent_by_phase.get(phase, 0) + cost
            if tel.concentrate_used:
                tel.arcana_spent_after_concentrate += cost
            tel.powers_used_list.append(source_pid.value)

            if focus_discounted:
                p.focus = max(0, p.focus - 1)
            if used_manip_disc:
                p.first_manip_discount_used = True
            if used_interf_disc:
                p.first_interf_discount_used = True
            if catalyst_discounted:
                assert p.catalyst is not None
                p.catalyst.charges -= 1
                p.catalyst.last_discount_phase = h.phase_index
                tel.catalyst_discounts += 1
                if p.catalyst.charges == 0:
                    p.catalyst = None
            p.used_powers.add(source_pid)
            p.powers_used_this_hand += 1
            if (
                power_spec(source_pid, state.config.power_condition).category == PowerCategory.INFORMATION
                and mods.info_first_cast_refund > 0
                and not p.lente_astral_refund_used
            ):
                p.lente_astral_refund_used = True
                refund = min(mods.info_first_cast_refund, seat_max_arcana - p.arcana)
                if refund > 0:
                    p.arcana += refund
                    tel.arcana_gained_artifacts += refund
            if p.powers_used_this_hand == 2 and mods.second_cast_focus_bonus > 0 and not p.cadinho_focus_used:
                p.cadinho_focus_used = True
                p.focus = min(seat_max_focus, p.focus + mods.second_cast_focus_bonus)
            if p.powers_used_this_hand == 3 and mods.third_cast_arcana_bonus > 0 and not p.cadinho_arcana_used:
                p.cadinho_arcana_used = True
                bonus = min(mods.third_cast_arcana_bonus, seat_max_arcana - p.arcana)
                if bonus > 0:
                    p.arcana += bonus
                    tel.arcana_gained_artifacts += bonus
            if effective_consumes_phase:
                p.acted_this_phase = True
                p.normal_powers_this_phase += 1
            else:
                p.prep_powers_this_phase += 1
            state.publicly_known_powers[player_id].add(source_pid)
            if state.grimoires is not None:
                state.observed_powers[player_id][source_pid] = state.hand_number

            if source_pid != PowerId.ESPELHO:
                p.last_non_mirror_power = source_pid

            power_name = (
                f"Espelho ({effective_spec.name})"
                if source_pid == PowerId.ESPELHO
                else effective_spec.name
            )

            reaction_power = cls._can_defender_react(state, opp_id, effective_pid)
            transposition = effective_pid == TRANSPOSICAO
            announces_threat = state.config.power_condition is not None and (effective_pid in _REACTION_WARDS or transposition)
            if (reaction_power is not None or announces_threat) and action.target_slot is not None:
                requested = None
                options = ()
                if transposition:
                    assert action.secondary_index is not None
                    requested = Card(h.community[action.target_slot].rank, Suit(action.secondary_index))
                    options = cls._transposition_defenses(state, opp_id, action.target_slot, requested)
                h.pending_effect = PendingEffect(
                    actor_id=player_id,
                    source_power_id=source_pid,
                    effective_power_id=effective_pid,
                    target_slot=action.target_slot,
                    reactor_id=opp_id,
                    allowed_reaction_power=reaction_power,
                    cost_paid=cost,
                    secondary_index=action.secondary_index,
                    reaction_options=options,
                )
                announcement = (f"{actor_label} pediu {requested.label} em troca de {h.community[action.target_slot].label} (custo {cost})."
                                if requested else f"{actor_label} anunciou {power_name} (custo {cost}).")
                legacy_announcement = announcement + ("" if state.config.power_condition else " Janela de reação aberta!")
                announced_message = (
                    PlayerText("chronicle.transposeAnnounced", legacy_announcement, cost=cost,
                               oldCard=h.community[action.target_slot].label, newCard=requested.label)
                    if requested else PlayerText("chronicle.powerAnnounced", legacy_announcement, cost=cost)
                )
                cls._log(
                    state, player_id, "power_announced",
                    announced_message,
                    power_id=source_pid, effective_power_id=effective_pid, target_slot=action.target_slot,
                )
                tzone = (
                    "board"
                    if effective_pid in (PowerId.REESCREVER_DESTINO, TRANSPOSICAO)
                    else ("opp_hand" if player_id == 0 else "my_hand")
                )
                cls._emit_event(
                    state, event_sink, event_viewer_id, "power_announced",
                    actor_id=player_id, power_id=source_pid.value, effective_power_id=effective_pid.value,
                    allowed_reaction_power=(
                        reaction_power.value
                        if reaction_power and (not state.config.power_condition or event_viewer_id == opp_id)
                        else None
                    ),
                    target_zone=tzone, target_slot=action.target_slot,
                    **({"requested_suit": requested.suit.code} if requested else {}),
                    cost_paid=cost, arcana_before=arcana_before, arcana_after=p.arcana,
                    focus_before=focus_before, focus_after=p.focus, focus_discounted=focus_discounted,
                    log_message=state.public_log[-1].message,
                )
            else:
                cls._resolve_power_effect(
                    state, actor_id=player_id, source_power_id=source_pid, effective_power_id=effective_pid,
                    target_slot=action.target_slot, secondary_index=action.secondary_index,
                    cost_paid=cost, arcana_before=arcana_before, focus_before=focus_before,
                    focus_discounted=focus_discounted, consumes_phase_action=effective_consumes_phase,
                    event_sink=event_sink, event_viewer_id=event_viewer_id,
                )
                if h.pending_choice is None:
                    cls._advance_if_phase_complete(state, event_sink=event_sink, event_viewer_id=event_viewer_id)

        elif action.type == ActionType.REACT_PASS:
            pe = h.pending_effect
            assert pe is not None
            h.pending_effect = None
            if not state.config.power_condition:
                cls._log(state, player_id, "reaction_passed", PlayerText("chronicle.reactionPassed", f"{actor_label} não reagiu ao efeito pendente."))
                cls._emit_event(
                    state, event_sink, event_viewer_id, "reaction_passed",
                    actor_id=player_id, power_id=pe.source_power_id.value,
                    effective_power_id=pe.effective_power_id.value, target_slot=pe.target_slot,
                    log_message=state.public_log[-1].message,
                )
            attacker = h.players[pe.actor_id]
            cls._resolve_power_effect(
                state, actor_id=pe.actor_id, source_power_id=pe.source_power_id,
                effective_power_id=pe.effective_power_id, target_slot=pe.target_slot,
                secondary_index=pe.secondary_index, cost_paid=pe.cost_paid,
                arcana_before=attacker.arcana, focus_before=attacker.focus,
                focus_discounted=False,
                consumes_phase_action=power_spec(pe.effective_power_id, state.config.power_condition).consumes_phase_action,
                event_sink=event_sink, event_viewer_id=event_viewer_id,
            )
            if h.pending_choice is None:
                cls._advance_if_phase_complete(state, event_sink=event_sink, event_viewer_id=event_viewer_id)

        elif action.type == ActionType.REACT_POWER:
            pe = h.pending_effect
            assert pe is not None and (action.power_id, action.target_slot) in cls._reaction_options(pe)
            react_pid = action.power_id
            ward_slot = action.target_slot
            assert ward_slot is not None
            cost, _, _ = cls._effective_cost(state, player_id, react_pid, reaction=True)
            arcana_before = p.arcana

            p.arcana -= cost
            tel.arcana_spent += cost
            phase = h.current_phase_id(state.config)
            tel.arcana_spent_by_phase[phase] = tel.arcana_spent_by_phase.get(phase, 0) + cost
            if tel.concentrate_used:
                tel.arcana_spent_after_concentrate += cost
            tel.powers_used_list.append(react_pid.value)

            p.used_powers.add(react_pid)
            p.powers_used_this_hand += 1
            react_mods = state.seat_modifiers[player_id]
            if react_mods.reaction_block_arcana_bonus > 0:
                rmax = react_mods.effective_max_arcana(state.config.max_arcana)
                r_gain = min(react_mods.reaction_block_arcana_bonus, rmax - p.arcana)
                if r_gain > 0:
                    p.arcana += r_gain
                    tel.arcana_gained_artifacts += r_gain
            if react_mods.reaction_block_focus_bonus > 0:
                rfmax = react_mods.effective_focus_max(state.config.focus_max)
                p.focus = min(rfmax, p.focus + react_mods.reaction_block_focus_bonus)
            p.acted_this_phase = True
            p.normal_powers_this_phase += 1
            p.last_non_mirror_power = react_pid
            state.publicly_known_powers[player_id].add(react_pid)
            if state.grimoires is not None:
                state.observed_powers[player_id][react_pid] = state.hand_number

            if react_pid == PowerId.ESCUDO_ARCANO:
                p.shielded_slots.add(ward_slot)
                ward_applied = "shield"
                tzone = "my_hand" if player_id == 0 else "opp_hand"
                if react_mods.upgrade_for(PowerId.ESCUDO_ARCANO.value) == "escudo_reflexivo":
                    rfmax = react_mods.effective_focus_max(state.config.focus_max)
                    p.focus = min(rfmax, p.focus + 1)
            elif react_pid == PowerId.ANCORA:
                h.anchored_community_slots.add(ward_slot)
                h.anchor_owners[ward_slot] = player_id
                ward_applied = "anchor"
                tzone = "board"
            else:
                ward_applied = None
                tzone = None

            h.pending_effect = None
            if pe.effective_power_id == TRANSPOSICAO:
                h.telemetry[pe.actor_id].transposition_result = "reaction"
            cls._log(
                state, player_id, "reaction_blocked",
                PlayerText("chronicle.reactionBlocked", f"{actor_label} reagiu com {power_spec(react_pid, state.config.power_condition).name} (custo {cost}) e bloqueou {power_spec(pe.effective_power_id, state.config.power_condition).name}!", cost=cost),
                power_id=react_pid, effective_power_id=pe.effective_power_id,
                target_slot=ward_slot, cancelled=True,
            )
            cls._emit_event(
                state, event_sink, event_viewer_id, "reaction_blocked",
                actor_id=player_id, power_id=react_pid.value, effective_power_id=react_pid.value,
                blocked_source_power_id=pe.source_power_id.value,
                blocked_effective_power_id=pe.effective_power_id.value,
                target_zone=tzone, target_slot=ward_slot, ward_applied=ward_applied,
                cost_paid=cost, arcana_before=arcana_before, arcana_after=p.arcana,
                cancelled=True, log_message=state.public_log[-1].message,
            )
            cls._advance_if_phase_complete(state, event_sink=event_sink, event_viewer_id=event_viewer_id)

        elif action.type == ActionType.CHOOSE_ESCOLHA_ARCANA:
            pc = h.pending_choice
            assert pc is not None and pc.choice_type == DecisionType.ESCOLHA_ARCANA
            own_slots = cls._accessible_private_slots(state, player_id)
            assert action.target_slot in own_slots and action.secondary_index in (0, 1)
            chosen_card = pc.cards[action.secondary_index]
            discarded_drawn = pc.cards[1 - action.secondary_index]
            old_private = p.hand[action.target_slot]

            had_shield = action.target_slot in p.shielded_slots
            had_reveal = action.target_slot in opp.known_opponent_slots
            cls._replace_private(h, player_id, action.target_slot, chosen_card, state=state)
            p.discarded_private.append(old_private)
            h.public_discard.append(discarded_drawn)

            h.pending_choice = None
            if state.seat_modifiers[player_id].upgrade_for(PowerId.ESCOLHA_ARCANA.value) == "escolha_clarividente":
                fmax = state.seat_modifiers[player_id].effective_focus_max(state.config.focus_max)
                p.focus = min(fmax, p.focus + 1)
            cls._log(
                state, player_id, "power_resolved",
                PlayerText("chronicle.choiceResolved", f"{actor_label} concluiu Escolha Arcana, substituindo sua carta privada #{action.target_slot + 1}.", slot=action.target_slot + 1),
                power_id=pc.source_power_id, effective_power_id=PowerId.ESCOLHA_ARCANA,
                target_slot=action.target_slot,
            )
            tzone = "my_hand" if player_id == 0 else "opp_hand"
            is_viewer_actor = event_viewer_id is None or player_id == event_viewer_id
            cls._emit_event(
                state, event_sink, event_viewer_id, "power_resolved",
                actor_id=player_id, power_id=pc.source_power_id.value,
                effective_power_id=PowerId.ESCOLHA_ARCANA.value, consumes_phase_action=True,
                target_zone=tzone, target_slot=action.target_slot,
                old_card=old_private.to_dict() if is_viewer_actor else None,
                new_card=chosen_card.to_dict() if is_viewer_actor else None,
                public_discard_card=discarded_drawn.to_dict(),
                cleared_shield=had_shield, cleared_reveal=had_reveal,
                log_message=state.public_log[-1].message,
            )
            cls._advance_if_phase_complete(state, event_sink=event_sink, event_viewer_id=event_viewer_id)

        elif action.type == ActionType.CHOOSE_INVESTIDA:
            pc = h.pending_choice
            assert pc is not None and pc.choice_type == DecisionType.INVESTIDA
            slot = pc.target_slot
            choice = action.secondary_index
            assert slot is not None and choice in (0, 1, 2)
            tel.investida_choice = choice
            old_card = p.hand[slot]
            new_card = None
            cleared_shield = cleared_reveal = False
            if choice in (0, 1):
                # One physical removal. Absolute positions deeper than the inspected pair
                # stay stable. Neither of the rival's first two predictions is certain.
                cursor = h.deck_cursor
                new_card = h.deck.pop(choice)
                h.deck_cursor += 1
                for observer in h.players:
                    observer.known_deck_positions.pop(cursor, None)
                    observer.known_deck_positions.pop(cursor + 1, None)
                p.known_deck_positions[h.deck_cursor] = h.deck[0]
                cleared_shield = slot in p.shielded_slots
                cleared_reveal = slot in opp.known_opponent_slots
                cls._replace_private(h, player_id, slot, new_card, state=state)
                p.discarded_private.append(old_card)
            else:
                p.known_deck_positions[h.deck_cursor] = pc.cards[0]
                p.known_deck_positions[h.deck_cursor + 1] = pc.cards[1]

            h.pending_choice = None
            if state.seat_modifiers[player_id].upgrade_for(INVESTIDA.value) == "investida_focada":
                fmax = state.seat_modifiers[player_id].effective_focus_max(state.config.focus_max)
                p.focus = min(fmax, p.focus + 1)
            swapped = new_card is not None
            message = (
                PlayerText("chronicle.rushSwapped", f"{actor_label} substituiu sua carta privada #{slot + 1} com Investida Arcana.",
                           slot=slot + 1)
                if swapped else PlayerText("chronicle.rushKept", f"{actor_label} conservou sua carta com Investida Arcana.")
            )
            cls._log(
                state, player_id, "power_resolved", message,
                power_id=INVESTIDA, effective_power_id=INVESTIDA, target_slot=slot if swapped else None,
            )
            viewer_is_actor = event_viewer_id == player_id
            cls._emit_event(
                state, event_sink, event_viewer_id, "power_resolved",
                actor_id=player_id, power_id=INVESTIDA.value, effective_power_id=INVESTIDA.value,
                consumes_phase_action=True,
                target_zone=("my_hand" if player_id == 0 else "opp_hand") if swapped else None,
                target_slot=slot if swapped else None,
                old_card=old_card.to_dict() if swapped and viewer_is_actor else None,
                new_card=new_card.to_dict() if new_card and viewer_is_actor else None,
                cleared_shield=cleared_shield, cleared_reveal=cleared_reveal,
                log_message=message,
            )
            cls._advance_if_phase_complete(state, event_sink=event_sink, event_viewer_id=event_viewer_id)

        elif action.type == ActionType.CHOOSE_ORACULO_ORDER:
            pc = h.pending_choice
            assert pc is not None and pc.choice_type == DecisionType.ORACULO
            assert action.secondary_index in (0, 1)
            invalidated_for_viewer = False
            if action.secondary_index == 1:
                h.deck[0], h.deck[1] = h.deck[1], h.deck[0]
            if action.secondary_index == 1 or state.config.power_condition:
                had_c0 = h.deck_cursor in opp.known_deck_positions
                had_c1 = (h.deck_cursor + 1) in opp.known_deck_positions
                opp.known_deck_positions.pop(h.deck_cursor, None)
                opp.known_deck_positions.pop(h.deck_cursor + 1, None)
                if event_viewer_id == opp_id and (had_c0 or had_c1):
                    invalidated_for_viewer = True
            p.known_deck_positions[h.deck_cursor] = h.deck[0]
            p.known_deck_positions[h.deck_cursor + 1] = h.deck[1]
            h.pending_choice = None
            if state.seat_modifiers[player_id].upgrade_for(PowerId.ORACULO.value) == "oraculo_eficiente":
                fmax = state.seat_modifiers[player_id].effective_focus_max(state.config.focus_max)
                p.focus = min(fmax, p.focus + 1)
            cls._log(
                state, player_id, "power_resolved",
                PlayerText("chronicle.oracleResolved", f"{actor_label} concluiu Oráculo e definiu a ordem das duas próximas cartas do baralho."),
                power_id=pc.source_power_id, effective_power_id=PowerId.ORACULO,
            )
            is_viewer_actor = event_viewer_id is None or player_id == event_viewer_id
            cls._emit_event(
                state, event_sink, event_viewer_id, "power_resolved",
                actor_id=player_id, power_id=pc.source_power_id.value,
                effective_power_id=PowerId.ORACULO.value, consumes_phase_action=True,
                target_zone="deck",
                oracle_order_kept=(action.secondary_index == 0) if is_viewer_actor else None,
                invalidated_prediction=invalidated_for_viewer,
                log_message=state.public_log[-1].message,
            )
            cls._advance_if_phase_complete(state, event_sink=event_sink, event_viewer_id=event_viewer_id)

        elif action.type == ActionType.CHOOSE_TRANSMUTACAO_SCRY:
            pc = h.pending_choice
            assert pc is not None and pc.choice_type == DecisionType.TRANSMUTACAO_SCRY
            assert action.secondary_index in (0, 1) and len(h.deck) >= 1
            sent_to_bottom = action.secondary_index == 1
            cursor = h.deck_cursor
            rival_had_predictions = any(pos >= cursor for pos in opp.known_deck_positions)
            # The choice is private. Even when the top is kept, the rival can no longer
            # rely on positions whose order could have changed.
            opp.known_deck_positions = {pos: card for pos, card in opp.known_deck_positions.items() if pos < cursor}
            if sent_to_bottom:
                top_card = h.deck.pop(0)
                h.deck.append(top_card)
                p.known_deck_positions = {
                    pos - 1 if pos > cursor else pos: card
                    for pos, card in p.known_deck_positions.items() if pos != cursor
                }
            else:
                p.known_deck_positions[cursor] = h.deck[0]
            h.pending_choice = None
            msg = PlayerText("chronicle.preciseScry", f"{actor_label} concluiu a previsão da Transmutação Precisa.")
            cls._log(
                state, player_id, "power_resolved", msg,
                power_id=pc.source_power_id, effective_power_id=PowerId.TRANSMUTACAO,
            )
            cls._emit_event(
                state, event_sink, event_viewer_id, "transmutation_scry_resolved",
                actor_id=player_id, power_id=pc.source_power_id.value,
                effective_power_id=PowerId.TRANSMUTACAO.value, consumes_phase_action=True,
                target_zone="deck",
                scry_kept_top=(not sent_to_bottom) if event_viewer_id == player_id else None,
                invalidated_prediction=event_viewer_id == opp_id and rival_had_predictions,
                log_message=msg,
            )
            cls._advance_if_phase_complete(state, event_sink=event_sink, event_viewer_id=event_viewer_id)

        state.assert_invariants()

    @classmethod
    def _draw_top(cls, h: LabHandState) -> Card:
        card = h.deck.pop(0)
        h.deck_cursor += 1
        return card

    @classmethod
    def _resolve_power_effect(
        cls,
        state: LabMatchState,
        actor_id: int,
        source_power_id: PowerId,
        effective_power_id: PowerId,
        target_slot: Optional[int],
        secondary_index: Optional[int],
        cost_paid: Optional[int],
        arcana_before: Optional[int] = None,
        focus_before: Optional[int] = None,
        focus_discounted: bool = False,
        consumes_phase_action: bool = True,
        event_sink: Optional[List[dict]] = None,
        event_viewer_id: Optional[int] = None,
    ) -> None:
        h = state.current_hand
        assert h is not None
        p = h.players[actor_id]
        opp_id = 1 - actor_id
        opp = h.players[opp_id]
        actor_label = "Jogador" if actor_id == 0 else "Adversário"
        target_owner_genitive = "do Adversário" if actor_id == 0 else "do Jogador"
        title = (
            f"Espelho ({power_spec(effective_power_id, state.config.power_condition).name})"
            if source_power_id == PowerId.ESPELHO
            else power_spec(effective_power_id, state.config.power_condition).name
        )
        cost_note = f" (custo {cost_paid})" if cost_paid is not None else ""
        a_before = p.arcana if arcana_before is None else arcana_before
        f_before = p.focus if focus_before is None else focus_before
        is_viewer_actor = event_viewer_id is None or actor_id == event_viewer_id
        actor_mods = state.seat_modifiers[actor_id]
        actor_max_arcana = actor_mods.effective_max_arcana(state.config.max_arcana)
        actor_max_focus = actor_mods.effective_focus_max(state.config.focus_max)
        actor_tel = h.telemetry[actor_id]

        if effective_power_id == PACTO:
            assert target_slot is not None
            old_card = p.hand[target_slot]
            next_card = cls._draw_top(h)
            cls._replace_private(h, actor_id, target_slot, next_card, private_discard=False, state=state)
            h.public_discard.append(old_card)
            pacto_upg = actor_mods.upgrade_for(PACTO.value)
            p.pact_credit = 3 if pacto_upg == "pacto_generoso" else 2
            if pacto_upg == "pacto_amplo":
                p.focus = min(actor_max_focus, p.focus + 1)
            cls._log(state, actor_id, "power_resolved",
                     PlayerText("chronicle.pactSacrifice", f"{actor_label} sacrificou {old_card.label} com {title}{cost_note}.", card=old_card.label, cost=cost_paid if cost_paid is not None else -1),
                     power_id=source_power_id, effective_power_id=effective_power_id, target_slot=target_slot)
            cls._emit_event(
                state, event_sink, event_viewer_id, "power_resolved", actor_id=actor_id,
                power_id=source_power_id.value, effective_power_id=effective_power_id.value,
                consumes_phase_action=True, target_zone="my_hand" if actor_id == 0 else "opp_hand", target_slot=target_slot,
                old_card=old_card.to_dict(), public_discard_card=old_card.to_dict(),
                new_card=next_card.to_dict() if is_viewer_actor else None,
                cost_paid=cost_paid, arcana_before=a_before, arcana_after=p.arcana,
                log_message=state.public_log[-1].message,
            )
            cls._award_guardian_bonus(state, actor_id, "sacrificio", event_sink, event_viewer_id)
            return

        if effective_power_id == MARCA:
            assert target_slot is not None
            p.marked_opponent_slot = target_slot
            if actor_mods.upgrade_for(MARCA.value) == "marca_lucrativa":
                p.focus = min(actor_max_focus, p.focus + 1)
            cls._log(state, actor_id, "power_resolved",
                     PlayerText("chronicle.marked", f"{actor_label} marcou a carta privada #{target_slot + 1} {target_owner_genitive}.", slot=target_slot + 1),
                     power_id=source_power_id, effective_power_id=effective_power_id, target_slot=target_slot)
            cls._emit_event(
                state, event_sink, event_viewer_id, "power_resolved", actor_id=actor_id,
                power_id=source_power_id.value, effective_power_id=effective_power_id.value,
                consumes_phase_action=True, target_zone="opp_hand" if actor_id == 0 else "my_hand", target_slot=target_slot,
                cost_paid=cost_paid, arcana_before=a_before, arcana_after=p.arcana,
                log_message=state.public_log[-1].message,
            )
            return

        if effective_power_id == DISSIPACAO:
            assert target_slot is not None
            effect = cls._persistent_effects(h)[target_slot]
            owner = h.players[effect.owner_id]
            if effect.power == PowerId.ANCORA:
                h.anchored_community_slots.remove(effect.slot)
                h.anchor_owners.pop(effect.slot, None)
            elif effect.power == PowerId.ESCUDO_ARCANO:
                owner.shielded_slots.remove(effect.slot)
            elif effect.power == CATALISADOR:
                owner.catalyst = None
            elif effect.power == MARCA:
                owner.marked_opponent_slot = None
            effect_name = power_spec(effect.power, state.config.power_condition).name
            zone = effect.target_zone(0)
            if effect.power == CATALISADOR:
                zone = zone.replace("hero", "arcana")
            h.telemetry[actor_id].dispelled_effects.append(effect.power.value)
            if actor_mods.upgrade_for(DISSIPACAO.value) == "dissipacao_eficiente" and effect.owner_id != actor_id:
                p.focus = min(actor_max_focus, p.focus + 1)
                d_gain = min(1, actor_max_arcana - p.arcana)
                if d_gain > 0:
                    p.arcana += d_gain
                    actor_tel.arcana_gained_artifacts += d_gain
            cls._log(
                state, actor_id, "power_resolved",
                PlayerText("chronicle.dispelled", f"{actor_label} dissipou {effect_name}.", removedPowerId=effect.power.value),
                power_id=source_power_id, effective_power_id=effective_power_id, target_slot=effect.slot,
            )
            cls._emit_event(
                state, event_sink, event_viewer_id, "power_resolved", actor_id=actor_id,
                power_id=source_power_id.value, effective_power_id=effective_power_id.value,
                consumes_phase_action=True, target_zone=zone, target_slot=effect.slot,
                removed_power_id=effect.power.value, cost_paid=cost_paid, arcana_before=a_before, arcana_after=p.arcana,
                log_message=state.public_log[-1].message,
            )
            if effect.owner_id != actor_id:
                cls._award_guardian_bonus(state, actor_id, "tear", event_sink, event_viewer_id)
            return

        if effective_power_id == TRANSPOSICAO:
            assert target_slot is not None and secondary_index is not None
            cls._transpose(state, actor_id, target_slot, Suit(secondary_index), event_sink, event_viewer_id)
            return

        if effective_power_id == INVESTIDA:
            assert target_slot is not None
            h.pending_choice = PendingChoice(
                actor_id, DecisionType.INVESTIDA, INVESTIDA, (h.deck[0], h.deck[1]),
                cards_removed_from_deck=False, target_slot=target_slot,
            )
            cls._log(
                state, actor_id, "power_started",
                PlayerText("chronicle.rushStarted", f"{actor_label} usou {title}{cost_note} e observou as duas próximas cartas.", cost=cost_paid if cost_paid is not None else -1),
                power_id=INVESTIDA, effective_power_id=INVESTIDA,
            )
            cls._emit_event(
                state, event_sink, event_viewer_id, "power_started",
                actor_id=actor_id, power_id=INVESTIDA.value, effective_power_id=INVESTIDA.value,
                consumes_phase_action=True, target_zone="deck", cost_paid=cost_paid,
                arcana_before=a_before, arcana_after=p.arcana, focus_before=f_before, focus_after=p.focus,
                log_message=state.public_log[-1].message,
            )

        elif effective_power_id == CATALISADOR:
            charges = 3 if actor_mods.upgrade_for(CATALISADOR.value) == "catalisador_triplo" else 2
            p.catalyst = Catalyst(charges=charges)
            cls._log(
                state, actor_id, "power_resolved",
                PlayerText("chronicle.catalystInstalled", f"{actor_label} instalou {title}{cost_note}.", cost=cost_paid if cost_paid is not None else -1),
                power_id=CATALISADOR, effective_power_id=CATALISADOR,
            )
            cls._emit_event(
                state, event_sink, event_viewer_id, "power_resolved",
                actor_id=actor_id, power_id=CATALISADOR.value, effective_power_id=CATALISADOR.value,
                consumes_phase_action=True, target_zone="my_arcana" if actor_id == 0 else "opp_arcana",
                cost_paid=cost_paid, arcana_before=a_before, arcana_after=p.arcana,
                log_message=state.public_log[-1].message,
            )

        elif effective_power_id == PowerId.TRANSMUTACAO:
            assert target_slot is not None and 0 <= target_slot < len(p.hand)
            old_cursor = h.deck_cursor
            old_card = p.hand[target_slot]
            new_card = cls._draw_top(h)
            had_shield = target_slot in p.shielded_slots
            had_reveal = target_slot in opp.known_opponent_slots
            cls._replace_private(h, actor_id, target_slot, new_card, state=state)
            p.discarded_private.append(old_card)
            if actor_mods.upgrade_for(PowerId.TRANSMUTACAO.value) == "transmutacao_precisa" and h.deck:
                if state.config.transmutacao_precisa_scry_pilot:
                    h.pending_choice = PendingChoice(
                        actor_id=actor_id,
                        choice_type=DecisionType.TRANSMUTACAO_SCRY,
                        source_power_id=source_power_id,
                        cards=(h.deck[0],),
                        cards_removed_from_deck=False,
                    )
                else:
                    p.known_deck_positions[h.deck_cursor] = h.deck[0]
            cls._log(
                state, actor_id, "power_resolved",
                PlayerText("chronicle.transmuted", f"{actor_label} usou {title}{cost_note} e transmutou sua carta privada #{target_slot + 1}.", slot=target_slot + 1, cost=cost_paid if cost_paid is not None else -1),
                power_id=source_power_id, effective_power_id=effective_power_id, target_slot=target_slot,
            )
            viewer_p = h.players[event_viewer_id] if event_viewer_id in (0, 1) else p
            invalidated_pred = old_cursor in viewer_p.known_deck_positions and not is_viewer_actor
            cls._emit_event(
                state, event_sink, event_viewer_id, "power_resolved",
                actor_id=actor_id, power_id=source_power_id.value, effective_power_id=effective_power_id.value,
                consumes_phase_action=consumes_phase_action,
                target_zone="my_hand" if actor_id == 0 else "opp_hand", target_slot=target_slot,
                cost_paid=cost_paid, arcana_before=a_before, arcana_after=p.arcana,
                focus_before=f_before, focus_after=p.focus, focus_discounted=focus_discounted,
                old_card=old_card.to_dict() if is_viewer_actor else None,
                new_card=new_card.to_dict() if is_viewer_actor else None,
                cleared_shield=had_shield, cleared_reveal=had_reveal,
                invalidated_prediction=invalidated_pred, log_message=state.public_log[-1].message,
            )
            if p.known_deck_positions.get(old_cursor) == new_card:
                cls._award_guardian_bonus(state, actor_id, "lente", event_sink, event_viewer_id)

        elif effective_power_id == PowerId.ESCOLHA_ARCANA:
            old_cursor = h.deck_cursor
            c0 = cls._draw_top(h)
            c1 = cls._draw_top(h)
            h.pending_choice = PendingChoice(
                actor_id=actor_id,
                choice_type=DecisionType.ESCOLHA_ARCANA,
                source_power_id=source_power_id,
                cards=(c0, c1),
                cards_removed_from_deck=True,
            )
            cls._log(
                state, actor_id, "power_started",
                PlayerText("chronicle.choiceStarted", f"{actor_label} ativou {title}{cost_note} e comprou duas cartas para escolher.", cost=cost_paid if cost_paid is not None else -1),
                power_id=source_power_id, effective_power_id=effective_power_id,
            )
            viewer_p = h.players[event_viewer_id] if event_viewer_id in (0, 1) else p
            invalidated_pred = (
                (old_cursor in viewer_p.known_deck_positions or (old_cursor + 1) in viewer_p.known_deck_positions)
                and not is_viewer_actor
            )
            cls._emit_event(
                state, event_sink, event_viewer_id, "power_started",
                actor_id=actor_id, power_id=source_power_id.value, effective_power_id=effective_power_id.value,
                consumes_phase_action=consumes_phase_action, target_zone="deck",
                cost_paid=cost_paid, arcana_before=a_before, arcana_after=p.arcana,
                focus_before=f_before, focus_after=p.focus, focus_discounted=focus_discounted,
                invalidated_prediction=invalidated_pred, log_message=state.public_log[-1].message,
            )

        elif effective_power_id == PowerId.REESCREVER_DESTINO:
            assert target_slot is not None and 0 <= target_slot < len(h.community)
            old_cursor = h.deck_cursor
            old_comm = h.community[target_slot]
            new_comm = cls._draw_top(h)
            h.community[target_slot] = new_comm
            h.public_discard.append(old_comm)
            if actor_mods.upgrade_for(PowerId.REESCREVER_DESTINO.value) == "reescrita_ancorada":
                h.anchored_community_slots.add(target_slot)
                h.anchor_owners[target_slot] = actor_id
            cls._log(
                state, actor_id, "power_resolved",
                PlayerText("chronicle.rewrote", f"{actor_label} usou {title}{cost_note}: carta comunitária #{target_slot + 1} mudou de {old_comm.label} para {new_comm.label}.", slot=target_slot + 1, oldCard=old_comm.label, newCard=new_comm.label, cost=cost_paid if cost_paid is not None else -1),
                power_id=source_power_id, effective_power_id=effective_power_id, target_slot=target_slot,
            )
            viewer_p = h.players[event_viewer_id] if event_viewer_id in (0, 1) else p
            was_pred = old_cursor in viewer_p.known_deck_positions
            cls._emit_event(
                state, event_sink, event_viewer_id, "power_resolved",
                actor_id=actor_id, power_id=source_power_id.value, effective_power_id=effective_power_id.value,
                consumes_phase_action=consumes_phase_action, target_zone="board", target_slot=target_slot,
                cost_paid=cost_paid, arcana_before=a_before, arcana_after=p.arcana,
                focus_before=f_before, focus_after=p.focus, focus_discounted=focus_discounted,
                old_card=old_comm.to_dict(), new_card=new_comm.to_dict(),
                was_predicted=was_pred, log_message=state.public_log[-1].message,
            )

        elif effective_power_id == PowerId.ECO_DO_PASSADO:
            assert target_slot is not None and 0 <= target_slot < len(p.hand) and secondary_index is not None
            recovered = p.discarded_private.pop(secondary_index)
            opp.known_opponent_discards.clear()
            replaced = p.hand[target_slot]
            had_shield = target_slot in p.shielded_slots
            had_reveal = target_slot in opp.known_opponent_slots
            cls._replace_private(h, actor_id, target_slot, recovered, state=state)
            if had_shield and actor_mods.upgrade_for(PowerId.ECO_DO_PASSADO.value) == "eco_economico":
                p.shielded_slots.add(target_slot)
                had_shield = False
            p.discarded_private.append(replaced)
            cls._log(
                state, actor_id, "power_resolved",
                PlayerText("chronicle.echoed", f"{actor_label} usou {title}{cost_note} e recuperou uma carta privada descartada.", cost=cost_paid if cost_paid is not None else -1),
                power_id=source_power_id, effective_power_id=effective_power_id, target_slot=target_slot,
            )
            cls._emit_event(
                state, event_sink, event_viewer_id, "power_resolved",
                actor_id=actor_id, power_id=source_power_id.value, effective_power_id=effective_power_id.value,
                consumes_phase_action=consumes_phase_action,
                target_zone="my_hand" if actor_id == 0 else "opp_hand", target_slot=target_slot,
                cost_paid=cost_paid, arcana_before=a_before, arcana_after=p.arcana,
                focus_before=f_before, focus_after=p.focus, focus_discounted=focus_discounted,
                old_card=replaced.to_dict() if is_viewer_actor else None,
                new_card=recovered.to_dict() if is_viewer_actor else None,
                cleared_shield=had_shield, cleared_reveal=had_reveal,
                log_message=state.public_log[-1].message,
            )

        elif effective_power_id == PowerId.OLHO_ARCANO:
            assert target_slot is not None and 0 <= target_slot < len(opp.hand)
            revealed = opp.hand[target_slot]
            p.known_opponent_slots[target_slot] = revealed
            seat_fmax = state.seat_modifiers[actor_id].effective_focus_max(state.config.focus_max)
            prev_focus = p.focus
            p.focus = min(seat_fmax, p.focus + 1)
            gained_focus = p.focus > prev_focus
            if not gained_focus and actor_mods.upgrade_for(PowerId.OLHO_ARCANO.value) == "olho_penetrante":
                o_gain = min(1, actor_max_arcana - p.arcana)
                if o_gain > 0:
                    p.arcana += o_gain
                    actor_tel.arcana_gained_artifacts += o_gain
            focus_phrase = (
                "ganhou +1 Foco Arcano"
                if gained_focus
                else f"Foco Arcano já está no máximo ({p.focus}/{seat_fmax})"
            )
            cls._log(
                state, actor_id, "power_resolved",
                PlayerText("chronicle.sawRivalCard", f"{actor_label} usou {title}{cost_note} na carta privada #{target_slot + 1} {target_owner_genitive}; {focus_phrase}.", focusGained=gained_focus, slot=target_slot + 1, cost=cost_paid if cost_paid is not None else -1),
                power_id=source_power_id, effective_power_id=effective_power_id, target_slot=target_slot,
            )
            cls._emit_event(
                state, event_sink, event_viewer_id, "power_resolved",
                actor_id=actor_id, power_id=source_power_id.value, effective_power_id=effective_power_id.value,
                consumes_phase_action=consumes_phase_action,
                target_zone="opp_hand" if actor_id == 0 else "my_hand", target_slot=target_slot,
                cost_paid=cost_paid, arcana_before=a_before, arcana_after=p.arcana,
                focus_before=prev_focus, focus_after=p.focus,
                focus_gained=gained_focus, focus_capped=not gained_focus,
                new_card=revealed.to_dict() if is_viewer_actor else None,
                log_message=state.public_log[-1].message,
            )

        elif effective_power_id == PowerId.PRESSAGIO:
            top_card = h.deck[0]
            p.known_deck_positions[h.deck_cursor] = top_card
            if actor_mods.upgrade_for(PowerId.PRESSAGIO.value) == "pressagio_profundo" and len(h.deck) >= 2:
                p.known_deck_positions[h.deck_cursor + 1] = h.deck[1]
            seat_fmax = state.seat_modifiers[actor_id].effective_focus_max(state.config.focus_max)
            prev_focus = p.focus
            p.focus = min(seat_fmax, p.focus + 1)
            gained_focus = p.focus > prev_focus
            focus_phrase = (
                "ganhou +1 Foco Arcano"
                if gained_focus
                else f"Foco Arcano já está no máximo ({p.focus}/{seat_fmax})"
            )
            cls._log(
                state, actor_id, "power_resolved",
                PlayerText("chronicle.sawDeck", f"{actor_label} usou {title}{cost_note}, observou o topo do baralho; {focus_phrase}.", focusGained=gained_focus, cost=cost_paid if cost_paid is not None else -1),
                power_id=source_power_id, effective_power_id=effective_power_id,
            )
            cls._emit_event(
                state, event_sink, event_viewer_id, "power_resolved",
                actor_id=actor_id, power_id=source_power_id.value, effective_power_id=effective_power_id.value,
                consumes_phase_action=consumes_phase_action, target_zone="deck",
                cost_paid=cost_paid, arcana_before=a_before, arcana_after=p.arcana,
                focus_before=prev_focus, focus_after=p.focus,
                focus_gained=gained_focus, focus_capped=not gained_focus,
                new_card=top_card.to_dict() if is_viewer_actor else None,
                log_message=state.public_log[-1].message,
            )

        elif effective_power_id == PowerId.ORACULO:
            h.pending_choice = PendingChoice(
                actor_id=actor_id,
                choice_type=DecisionType.ORACULO,
                source_power_id=source_power_id,
                cards=(h.deck[0], h.deck[1]),
                cards_removed_from_deck=False,
            )
            cls._log(
                state, actor_id, "power_started",
                PlayerText("chronicle.oracleStarted", f"{actor_label} ativou {title}{cost_note} para inspecionar e ordenar o topo do baralho.", cost=cost_paid if cost_paid is not None else -1),
                power_id=source_power_id, effective_power_id=effective_power_id,
            )
            cls._emit_event(
                state, event_sink, event_viewer_id, "power_started",
                actor_id=actor_id, power_id=source_power_id.value, effective_power_id=effective_power_id.value,
                consumes_phase_action=consumes_phase_action, target_zone="deck",
                cost_paid=cost_paid, arcana_before=a_before, arcana_after=p.arcana,
                log_message=state.public_log[-1].message,
            )

        elif effective_power_id == PowerId.DESORIENTAR:
            assert target_slot is not None and 0 <= target_slot < len(opp.hand)
            old_cursor = h.deck_cursor
            old_opp_card = opp.hand[target_slot]
            new_opp_card = cls._draw_top(h)
            had_reveal = target_slot in p.known_opponent_slots
            cls._replace_private(h, opp_id, target_slot, new_opp_card, state=state)
            opp.discarded_private.append(old_opp_card)
            cls._log(
                state, actor_id, "power_resolved",
                PlayerText("chronicle.disoriented", f"{actor_label} usou {title}{cost_note}, forçando a troca da carta privada #{target_slot + 1} {target_owner_genitive}.", slot=target_slot + 1, cost=cost_paid if cost_paid is not None else -1),
                power_id=source_power_id, effective_power_id=effective_power_id, target_slot=target_slot,
            )
            is_viewer_victim = event_viewer_id == opp_id
            viewer_p = h.players[event_viewer_id] if event_viewer_id in (0, 1) else p
            invalidated_pred = old_cursor in viewer_p.known_deck_positions and not is_viewer_victim
            cls._emit_event(
                state, event_sink, event_viewer_id, "power_resolved",
                actor_id=actor_id, power_id=source_power_id.value, effective_power_id=effective_power_id.value,
                consumes_phase_action=consumes_phase_action,
                target_zone="opp_hand" if actor_id == 0 else "my_hand", target_slot=target_slot,
                cost_paid=cost_paid, arcana_before=a_before, arcana_after=p.arcana,
                focus_before=f_before, focus_after=p.focus,
                old_card=old_opp_card.to_dict() if is_viewer_victim else None,
                new_card=new_opp_card.to_dict()
                if is_viewer_victim or (is_viewer_actor and target_slot in p.known_opponent_slots) else None,
                cleared_reveal=had_reveal, invalidated_prediction=invalidated_pred,
                log_message=state.public_log[-1].message,
            )

        elif effective_power_id == PowerId.SILENCIO:
            opp.silenced = True
            if actor_mods.upgrade_for(PowerId.SILENCIO.value) == "silencio_preciso":
                p.focus = min(actor_max_focus, p.focus + 1)
                if opp.arcana >= 3:
                    s_gain = min(1, actor_max_arcana - p.arcana)
                    if s_gain > 0:
                        p.arcana += s_gain
                        actor_tel.arcana_gained_artifacts += s_gain
            cls._log(
                state, actor_id, "power_resolved",
                PlayerText("chronicle.silenced", f"{actor_label} usou {title}{cost_note}, bloqueando a próxima magia adversária.", cost=cost_paid if cost_paid is not None else -1),
                power_id=source_power_id, effective_power_id=effective_power_id,
            )
            cls._emit_event(
                state, event_sink, event_viewer_id, "power_resolved",
                actor_id=actor_id, power_id=source_power_id.value, effective_power_id=effective_power_id.value,
                consumes_phase_action=consumes_phase_action,
                target_zone="opp_hero" if actor_id == 0 else "my_hero",
                cost_paid=cost_paid, arcana_before=a_before, arcana_after=p.arcana,
                log_message=state.public_log[-1].message,
            )

        elif effective_power_id == PowerId.ESCUDO_ARCANO:
            assert target_slot is not None and 0 <= target_slot < len(p.hand)
            p.shielded_slots.add(target_slot)
            if actor_mods.upgrade_for(PowerId.ESCUDO_ARCANO.value) == "escudo_reflexivo":
                p.focus = min(actor_max_focus, p.focus + 1)
            cls._log(
                state, actor_id, "power_resolved",
                PlayerText("chronicle.shielded", f"{actor_label} usou {title}{cost_note} para proteger sua carta privada #{target_slot + 1}.", slot=target_slot + 1, cost=cost_paid if cost_paid is not None else -1),
                power_id=source_power_id, effective_power_id=effective_power_id, target_slot=target_slot,
            )
            cls._emit_event(
                state, event_sink, event_viewer_id, "power_resolved",
                actor_id=actor_id, power_id=source_power_id.value, effective_power_id=effective_power_id.value,
                consumes_phase_action=consumes_phase_action,
                target_zone="my_hand" if actor_id == 0 else "opp_hand", target_slot=target_slot,
                ward_applied="shield", cost_paid=cost_paid, arcana_before=a_before, arcana_after=p.arcana,
                log_message=state.public_log[-1].message,
            )
            cls._award_guardian_bonus(state, actor_id, "bastiao", event_sink, event_viewer_id)

        elif effective_power_id == PowerId.ANCORA:
            assert target_slot is not None and 0 <= target_slot < len(h.community)
            h.anchored_community_slots.add(target_slot)
            h.anchor_owners[target_slot] = actor_id
            cls._log(
                state, actor_id, "power_resolved",
                PlayerText("chronicle.anchored", f"{actor_label} usou {title}{cost_note} para ancorar a carta comunitária {h.community[target_slot].label}.", card=h.community[target_slot].label, cost=cost_paid if cost_paid is not None else -1),
                power_id=source_power_id, effective_power_id=effective_power_id, target_slot=target_slot,
            )
            cls._emit_event(
                state, event_sink, event_viewer_id, "power_resolved",
                actor_id=actor_id, power_id=source_power_id.value, effective_power_id=effective_power_id.value,
                consumes_phase_action=consumes_phase_action, target_zone="board", target_slot=target_slot,
                ward_applied="anchor", cost_paid=cost_paid, arcana_before=a_before, arcana_after=p.arcana,
                log_message=state.public_log[-1].message,
            )
            cls._award_guardian_bonus(state, actor_id, "bastiao", event_sink, event_viewer_id)

    @classmethod
    def _award_guardian_bonus(cls, state: LabMatchState, actor_id: int, ability_id: str,
                              event_sink: Optional[List[dict]], event_viewer_id: Optional[int]) -> None:
        h = state.current_hand
        assert h is not None
        mods = state.seat_modifiers[actor_id]
        p = h.players[actor_id]
        if mods.guardian_ability != ability_id or p.guardian_ability_spent:
            return
        ability = GUARDIAN_ABILITIES[ability_id]
        arcana_before, focus_before = p.arcana, p.focus
        arcana_gain = min(ability.arcana, mods.effective_max_arcana(state.config.max_arcana) - p.arcana)
        focus_gain = min(ability.focus, mods.effective_focus_max(state.config.focus_max) - p.focus)
        if arcana_gain == focus_gain == 0:
            return
        p.arcana += arcana_gain
        p.focus += focus_gain
        p.guardian_ability_spent = True
        h.telemetry[actor_id].arcana_gained_guardian += arcana_gain
        h.telemetry[actor_id].guardian_activations += 1
        gains = " e ".join(f"+{amount} {name}" for amount, name in ((arcana_gain, "Arcana"), (focus_gain, "Foco")) if amount)
        message = PlayerText("chronicle.guardianAbility", f"{ability.name} concedeu {gains}.",
                             guardianId=ability_id, arcana=arcana_gain, focus=focus_gain)
        cls._log(state, actor_id, "guardian_ability", message)
        cls._emit_event(
            state, event_sink, event_viewer_id, "guardian_ability", actor_id=actor_id,
            guardian_ability_id=ability_id,
            target_zone="my_arcana" if actor_id == 0 else "opp_arcana",
            arcana_before=arcana_before, arcana_after=p.arcana, focus_before=focus_before, focus_after=p.focus,
            log_message=message,
        )

    @classmethod
    def _transpose(cls, state: LabMatchState, actor_id: int, slot: int, suit: Suit,
                   event_sink: Optional[List[dict]], event_viewer_id: Optional[int]) -> None:
        h = state.current_hand
        assert h is not None
        old = h.community[slot]
        requested = Card(old.rank, suit)
        origin = None
        if requested in h.deck:
            position = h.deck.index(requested)
            h.deck[position], h.community[slot] = old, requested
            absolute_position = h.deck_cursor + position
            for observer in h.players:
                if observer.known_deck_positions.get(absolute_position) == requested:
                    observer.known_deck_positions[absolute_position] = old
            origin = "deck"
        else:
            for owner_id, owner in enumerate(h.players):
                if requested not in owner.hand:
                    continue
                private_slot = owner.hand.index(requested)
                if private_slot not in cls._accessible_private_slots(state, owner_id):
                    break
                if owner_id != actor_id and private_slot in owner.shielded_slots:
                    break
                observer = h.players[1 - owner_id]
                could_track = observer.known_opponent_slots.get(private_slot) == requested
                cls._replace_private(h, owner_id, private_slot, old, private_discard=False, state=state)
                if could_track:
                    observer.known_opponent_slots[private_slot] = old
                h.community[slot] = requested
                origin = "own_hand" if owner_id == actor_id else "opponent_hand"
                break

        h.players[actor_id].transposition_uses_this_hand += 1
        h.telemetry[actor_id].transposition_result = origin or "failed"
        state.assert_invariants()
        message = (
            PlayerText("chronicle.transposed", f"Transposição Arcana trocou {old.label} por {requested.label}.",
                       oldCard=old.label, newCard=requested.label)
            if origin else PlayerText("chronicle.transposeFailed", "A troca de Transposição Arcana não se completou.")
        )
        cls._log(state, actor_id, "power_resolved", message, power_id=TRANSPOSICAO,
                 effective_power_id=TRANSPOSICAO, target_slot=slot)
        cls._emit_event(
            state, event_sink, event_viewer_id, "power_resolved", actor_id=actor_id,
            power_id=TRANSPOSICAO.value, effective_power_id=TRANSPOSICAO.value,
            consumes_phase_action=True, target_zone="board", target_slot=slot, requested_suit=suit.code,
            old_card=old.to_dict() if origin else None, new_card=requested.to_dict() if origin else None,
            log_message=message,
        )
        if origin:
            cls._award_guardian_bonus(state, actor_id, "fenda", event_sink, event_viewer_id)

    @classmethod
    def _advance_if_phase_complete(
        cls,
        state: LabMatchState,
        event_sink: Optional[List[dict]] = None,
        event_viewer_id: Optional[int] = None,
    ) -> None:
        h = state.current_hand
        assert h is not None
        if h.pending_effect is not None or h.pending_choice is not None:
            return
        if not (h.players[0].acted_this_phase and h.players[1].acted_this_phase):
            return

        if h.phase_index >= len(state.config.phases) - 1:
            cls._resolve_showdown(state, event_sink=event_sink, event_viewer_id=event_viewer_id)
            return

        from_phase = state.config.phases[h.phase_index]
        next_idx = h.phase_index + 1
        to_phase = state.config.phases[next_idx]
        cards_needed = to_phase.target_community_count - len(h.community)

        revealed_cards: List[Card] = []
        revealed_slots: List[int] = []
        any_predicted = False
        viewer_p = h.players[event_viewer_id] if event_viewer_id in (0, 1) else h.players[0]

        for _ in range(cards_needed):
            old_cursor = h.deck_cursor
            if old_cursor in viewer_p.known_deck_positions:
                any_predicted = True
            card = cls._draw_top(h)
            revealed_slots.append(len(h.community))
            h.community.append(card)
            revealed_cards.append(card)

        h.phase_index = next_idx
        for pl in h.players:
            pl.acted_this_phase = False
            pl.normal_powers_this_phase = 0
            pl.prep_powers_this_phase = 0

        cards_label = ", ".join(c.label for c in revealed_cards)
        cls._log(
            state, None, "phase_advance",
            PlayerText("chronicle.phaseRevealed", f"{to_phase.label} revelado: {cards_label}. Prioridade: {'Jogador' if h.first_actor_of_phase() == 0 else 'Adversário'}.", cards=cards_label, firstActorSeat=h.first_actor_of_phase()),
        )
        cls._emit_event(
            state, event_sink, event_viewer_id, "phase_advance",
            actor_id=None,
            from_phase=from_phase.id,
            to_phase=to_phase.id,
            community_slot=revealed_slots[0] if revealed_slots else None,
            community_slots=revealed_slots,
            revealed_card=revealed_cards[0].to_dict() if revealed_cards else None,
            revealed_cards=[c.to_dict() for c in revealed_cards],
            was_predicted=any_predicted,
            first_actor_id=h.first_actor_of_phase(),
            log_message=state.public_log[-1].message,
        )

        if next_idx == 1:
            for player in h.players:
                if not player.pact_credit:
                    continue
                seat_max = state.seat_modifiers[player.player_id].effective_max_arcana(state.config.max_arcana)
                before = player.arcana
                player.arcana = min(seat_max, before + player.pact_credit)
                player.pact_credit = 0
                telemetry = h.telemetry[player.player_id]
                telemetry.arcana_gained_pact += player.arcana - before
                telemetry.reached_arcana_capacity |= player.arcana == seat_max
                cls._log(state, player.player_id, "pact_recovery",
                         PlayerText("chronicle.pactRecovery", f"Pacto Arcano recuperou {player.arcana - before} Arcana para "
                         f"{'o Jogador' if player.player_id == 0 else 'o Adversário'}.", gain=player.arcana - before))
                cls._emit_event(state, event_sink, event_viewer_id, "pact_recovery", actor_id=player.player_id,
                                arcana_before=before, arcana_after=player.arcana,
                                log_message=state.public_log[-1].message)

        # Automatic non-action Sealed Card reveal (supports per-seat timing e.g. Ampulheta da Convergência)
        sealed_slot = state.config.sealed_slot_index
        reveal_idx = state.config.sealed_reveal_phase_index
        if sealed_slot is not None:
            newly_revealed = [
                pid
                for pid in (0, 1)
                if not h.sealed_revealed_seats[pid]
                and state.seat_modifiers[pid].effective_sealed_reveal_phase(reveal_idx) == next_idx
            ]
            if newly_revealed:
                for pid in newly_revealed:
                    ev_pre = evaluate_lab_hand(
                        h.players[pid].hand[:2], h.community, state.config.composition_mode, sealed_slot_index=None
                    )
                    h.telemetry[pid].combo_before_reveal = ev_pre.name_pt if ev_pre else None
                    h.sealed_revealed_seats[pid] = True
                    ev_post = evaluate_lab_hand(
                        h.players[pid].hand, h.community, state.config.composition_mode, sealed_slot_index=sealed_slot
                    )
                    h.telemetry[pid].combo_after_reveal = ev_post.name_pt if ev_post else None

                    s_mods = state.seat_modifiers[pid]
                    if s_mods.sealed_open_arcana_bonus > 0:
                        s_max = s_mods.effective_max_arcana(state.config.max_arcana)
                        gain = min(s_mods.sealed_open_arcana_bonus, s_max - h.players[pid].arcana)
                        if gain > 0:
                            h.players[pid].arcana += gain
                            h.telemetry[pid].arcana_gained_artifacts += gain
                    if s_mods.sealed_open_focus_bonus > 0:
                        sfmax = s_mods.effective_focus_max(state.config.focus_max)
                        h.players[pid].focus = min(sfmax, h.players[pid].focus + s_mods.sealed_open_focus_bonus)

                h.sealed_revealed = all(h.sealed_revealed_seats)
                if len(newly_revealed) == 2:
                    cls._log(
                        state, None, "sealed_reveal",
                        PlayerText("chronicle.sealedBoth", f"{to_phase.label}: Carta Selada (#{sealed_slot + 1}) aberta privadamente para cada participante.", slot=sealed_slot + 1),
                        target_slot=sealed_slot,
                    )
                    viewer_revealed = (
                        h.players[event_viewer_id].hand[sealed_slot].to_dict()
                        if event_viewer_id in (0, 1)
                        else None
                    )
                    cls._emit_event(
                        state, event_sink, event_viewer_id, "sealed_reveal",
                        actor_id=None,
                        target_zone="my_hand" if event_viewer_id in (0, 1) else None,
                        target_slot=sealed_slot,
                        sealed_slot=sealed_slot,
                        revealed_card=viewer_revealed,
                        log_message=state.public_log[-1].message,
                    )
                else:
                    pid = newly_revealed[0]
                    who = "Jogador" if pid == 0 else "Adversário"
                    cls._log(
                        state, pid, "sealed_reveal",
                        PlayerText("chronicle.sealedEarly", f"{to_phase.label}: {who} antecipou a abertura da Carta Selada (#{sealed_slot + 1}).", slot=sealed_slot + 1),
                        target_slot=sealed_slot,
                    )
                    viewer_revealed = (
                        h.players[pid].hand[sealed_slot].to_dict()
                        if event_viewer_id == pid
                        else None
                    )
                    tzone = ("my_hand" if event_viewer_id == pid else "opp_hand") if event_viewer_id in (0, 1) else None
                    cls._emit_event(
                        state, event_sink, event_viewer_id, "sealed_reveal",
                        actor_id=pid,
                        target_zone=tzone,
                        target_slot=sealed_slot,
                        sealed_slot=sealed_slot,
                        revealed_card=viewer_revealed,
                        log_message=state.public_log[-1].message,
                    )

    @classmethod
    def _resolve_showdown(
        cls,
        state: LabMatchState,
        event_sink: Optional[List[dict]] = None,
        event_viewer_id: Optional[int] = None,
    ) -> None:
        h = state.current_hand
        assert h is not None
        h.sealed_revealed = True
        h.sealed_revealed_seats = [True, True]
        h.finished = True
        p0, p1 = h.players
        p0.catalyst = p1.catalyst = None
        p0.marked_opponent_slot = p1.marked_opponent_slot = None
        p0.pact_credit = p1.pact_credit = 0

        winner, ev0, ev1, explanation = compare_lab_hands(
            p0.hand, p1.hand, h.community, state.config.composition_mode, state.config.sealed_slot_index
        )
        if winner in (0, 1):
            state.scores[winner] += 1

        result = LabHandResult(
            hand_number=h.hand_number,
            winner=winner,
            p0_hand=tuple(p0.hand),
            p1_hand=tuple(p1.hand),
            community=tuple(h.community),
            p0_eval=ev0,
            p1_eval=ev1,
            scores_after=(state.scores[0], state.scores[1]),
            comparison_explanation=explanation,
            composition_mode=state.config.composition_mode,
        )
        state.hand_history.append(result)

        # Finalize rich hand telemetry for both seats
        for pid, (pl, ev, tel) in enumerate(((p0, ev0, h.telemetry[0]), (p1, ev1, h.telemetry[1]))):
            tel.combo_final = ev.name_pt
            tel.sealed_used_in_best_five = ev.sealed_card_used
            tel.sealed_in_any_optimum = ev.sealed_card_in_any_optimum
            if state.config.private_cards_count == 3 and state.config.composition_mode == "exact_2_plus_3":
                ev_no_third = evaluate_exact_2_plus_3(pl.hand[:2], h.community, None)
                tel.sealed_improved_rank = bool(ev_no_third is not None and ev.score_tuple > ev_no_third.score_tuple)

            state.hand_telemetry_records.append({
                "variant_id": state.config.variant_id,
                "scenario_id": state.scenario_id,
                "match_seed": state.match_seed,
                **({
                    "rules_version": state.config.rules_version,
                    "power_condition": state.config.power_condition,
                    "catalyst_discounts": tel.catalyst_discounts,
                    **({"arcana_gained_pact": tel.arcana_gained_pact, "marks_triggered": tel.marks_triggered,
                        "dispelled_effects": tel.dispelled_effects} if PACTO in power_ids(state.config.power_condition) else {}),
                    **({"transposition_origin": tel.transposition_result} if TRANSPOSICAO in power_ids(state.config.power_condition) else {}),
                    "investida_choice": tel.investida_choice,
                    "arcana_spent_by_phase": dict(tel.arcana_spent_by_phase),
                } if state.config.power_condition else {}),
                "hand_number": h.hand_number,
                "seat": pid,
                "num_phases": len(state.config.phases),
                "community_count": len(h.community),
                "composition_mode": state.config.composition_mode,
                "max_powers_per_hand": state.config.max_powers_per_hand,
                "single_use_powers_per_hand": state.config.single_use_powers_per_hand,
                "hands_to_win_match": state.config.hands_to_win_match,
                "max_arcana": state.config.max_arcana,
                "arcana_recovery": state.config.arcana_recovery,
                "concentrate_mode": state.config.concentrate_mode,
                "sealed_reveal_phase_index": state.config.sealed_reveal_phase_index,
                "winner": winner,
                "seat_won": winner == pid,
                "is_tie": winner == -1,
                "arcana_initial": tel.arcana_initial,
                "arcana_carried": tel.arcana_carried,
                "arcana_recovered": tel.arcana_recovered,
                "reached_arcana_capacity": tel.reached_arcana_capacity,
                "arcana_gained_concentrate": tel.arcana_gained_concentrate,
                "arcana_gained_artifacts": tel.arcana_gained_artifacts,
                **({"guardian_activations": tel.guardian_activations,
                    "arcana_gained_guardian": tel.arcana_gained_guardian}
                   if state.seat_modifiers[pid].guardian_ability else {}),
                "arcana_spent": tel.arcana_spent,
                "arcana_remaining": pl.arcana,
                "concentrate_used": tel.concentrate_used,
                "concentrate_count": tel.concentrate_count,
                "concentrate_focus_spent": tel.concentrate_focus_spent,
                "concentrate_phase": tel.concentrate_phase,
                "arcana_before_concentrate": tel.arcana_before_concentrate,
                "arcana_spent_after_concentrate": tel.arcana_spent_after_concentrate,
                "concentrate_enabled_extra_cast": bool(
                    tel.concentrate_used and tel.arcana_spent > tel.arcana_initial
                ),
                "normal_decisions": tel.normal_decisions,
                "pass_count": tel.pass_count,
                "steps_with_magic_available": tel.steps_with_magic_available,
                "steps_without_magic_available": tel.steps_without_magic_available,
                "steps_passed_despite_legal_magic": tel.steps_passed_despite_legal_magic,
                "block_reasons": dict(tel.block_reasons),
                "powers_used_count": pl.powers_used_this_hand,
                "powers_used_list": list(tel.powers_used_list),
                "repeat_casts": pl.powers_used_this_hand - len(pl.used_powers),
                "actions_by_phase": dict(tel.actions_by_phase),
                "more_than_two_powers_used": pl.powers_used_this_hand > 2,
                "reactions_offered": tel.reactions_offered,
                "reactions_taken": tel.reactions_taken,
                "sealed_used_in_best_five": tel.sealed_used_in_best_five,
                "sealed_in_any_optimum": tel.sealed_in_any_optimum,
                "sealed_improved_rank": tel.sealed_improved_rank,
                "combo_before_reveal": tel.combo_before_reveal,
                "combo_after_reveal": tel.combo_after_reveal,
                "combo_final": tel.combo_final,
                "combo_changed_after_reveal": bool(
                    tel.combo_before_reveal and tel.combo_after_reveal and tel.combo_before_reveal != tel.combo_after_reveal
                ),
            })

        if winner == 0:
            msg = f"Showdown: Jogador venceu com {ev0.name_pt} contra {ev1.name_pt}! Placar {state.scores[0]}–{state.scores[1]}."
        elif winner == 1:
            msg = f"Showdown: Adversário venceu com {ev1.name_pt} contra {ev0.name_pt}. Placar {state.scores[0]}–{state.scores[1]}."
        else:
            msg = f"Showdown: Empate real ({ev0.name_pt}). Nenhuma vitória atribuída."

        if state.scores[0] >= state.config.hands_to_win_match:
            state.is_finished = True
            state.winner = 0
            state.awaiting_next_hand = False
        elif state.scores[1] >= state.config.hands_to_win_match:
            state.is_finished = True
            state.winner = 1
            state.awaiting_next_hand = False
        elif h.hand_number + 1 >= state.config.hand_limit:
            state.is_finished = True
            if state.config.uses_p02_rules:
                msg += f" Limite de {state.config.hand_limit} mãos atingido. O confronto terminou empatado."
            else:
                state.winner = 0 if state.scores[0] >= state.scores[1] else 1
        else:
            state.awaiting_next_hand = True
        draw_limit = state.config.hand_limit if state.is_finished and state.winner is None else 0
        msg = (
            PlayerText("chronicle.showdownTie", msg, winningCategory=int(ev0.category), drawLimit=draw_limit)
            if winner == -1 else PlayerText(
                "chronicle.showdownWin", msg, score0=state.scores[0], score1=state.scores[1], drawLimit=draw_limit,
                winningCategory=int((ev0, ev1)[winner].category), losingCategory=int((ev0, ev1)[1 - winner].category),
            )
        )
        cls._log(state, None if winner == -1 else winner, "showdown", msg)

        cls._emit_event(
            state, event_sink, event_viewer_id, "showdown",
            actor_id=None if winner == -1 else winner,
            winner_id=winner,
            scores_after=list(state.scores),
            comparison_explanation=explanation,
            log_message=msg,
        )

    @classmethod
    def get_authorized_view(cls, state: LabMatchState, viewer_id: int) -> LabAuthorizedView:
        assert viewer_id in (0, 1)
        h = state.current_hand
        assert h is not None
        me = h.players[viewer_id]
        opp_id = 1 - viewer_id
        opp = h.players[opp_id]

        active_player, decision_type = cls.get_decision_context(state)
        legal_actions = tuple(cls.get_legal_actions(state, viewer_id))
        power_avail = tuple(cls.get_power_availability(state, viewer_id))
        can_conc, conc_reason = cls._can_concentrate(state, viewer_id)

        sealed_slot = state.config.sealed_slot_index
        my_sealed_now = sealed_slot is not None and not h.sealed_revealed_seats[viewer_id]
        opp_sealed_now = sealed_slot is not None and not h.sealed_revealed_seats[opp_id]

        my_hand_visible = tuple(
            None if (my_sealed_now and idx == sealed_slot) else card
            for idx, card in enumerate(me.hand)
        )
        my_sealed_slots = (sealed_slot,) if (my_sealed_now and sealed_slot is not None) else ()
        my_sealed_opened_slots = (
            (sealed_slot,) if (sealed_slot is not None and h.sealed_revealed_seats[viewer_id]) else ()
        )

        if h.finished:
            opp_hand_visible = tuple(opp.hand)
        else:
            opp_hand_visible = tuple(me.known_opponent_slots.get(i) for i in range(len(opp.hand)))
        opp_sealed_slots = (sealed_slot,) if (opp_sealed_now and sealed_slot is not None) else ()

        visible_own_cards = [c for c in my_hand_visible if c is not None]
        my_eval = evaluate_lab_hand(
            visible_own_cards,
            h.community,
            state.config.composition_mode,
            sealed_slot_index=sealed_slot if not my_sealed_now else None,
        )
        eval_reason: Optional[str] = None
        if my_eval is None:
            if state.config.composition_mode == "exact_2_plus_3":
                eval_reason = "Combinação (2+3) disponível a partir da 3ª carta comunitária."
            else:
                eval_reason = "Aguardando 5 cartas visíveis."

        preds: List[AuthorizedDeckPrediction] = []
        for pos, card in sorted(me.known_deck_positions.items()):
            offset = pos - h.deck_cursor
            if offset >= 0:
                preds.append(AuthorizedDeckPrediction(offset_from_top=offset, card=card))

        pending_choice_cards = None
        pending_choice_target_slot = None
        if h.pending_choice is not None and h.pending_choice.actor_id == viewer_id:
            pending_choice_cards = h.pending_choice.cards
            pending_choice_target_slot = h.pending_choice.target_slot

        pe = h.pending_effect
        grimoire = None
        opp_power_history = ()
        effects = None
        pact_credits = None
        if state.grimoires is not None:
            own = state.grimoires[viewer_id]
            confirmed = state.hand_number in own.confirmations
            grimoire = {
                "formation": [power.value for power in own.formation],
                "can_swap": (state.awaiting_next_hand and not state.is_finished
                             and not confirmed and state.hand_number >= own.next_swap_after),
                "next_swap_hand": own.next_swap_after + 2,
                "adaptation_min_hands": state.config.adaptation_min_hands,
                "confirmed": confirmed,
                "confirmed_reserve": own.confirmations[state.hand_number].value
                if confirmed and own.confirmations[state.hand_number] is not None else None,
            }
            opp_known = tuple(sorted(state.publicly_known_powers[opp_id], key=lambda power: power.value))
            opp_power_history = tuple((power, state.observed_powers[opp_id].get(power)) for power in opp_known)
            if PACTO in power_ids(state.config.power_condition):
                effects = tuple(effect.to_dict(index, viewer_id) for index, effect in enumerate(cls._persistent_effects(h)))
                pact_credits = (me.pact_credit, opp.pact_credit)
        else:
            opp_known = tuple(
                pid for pid in state.equipped_powers[opp_id] if pid in state.publicly_known_powers[opp_id]
            )
        arcana_refill = None
        if h.hand_number > 0 and state.config.arcana_recovery is not None and not h.telemetry[viewer_id].actions_by_phase:
            arcana_refill = {
                side: {"carried": h.telemetry[seat].arcana_carried, "recovered": h.telemetry[seat].arcana_recovered}
                for side, seat in (("me", viewer_id), ("opponent", opp_id))
            }

        return LabAuthorizedView(
            viewer_id=viewer_id,
            config=state.config,
            scenario_id=state.scenario_id,
            scores=(state.scores[viewer_id], state.scores[opp_id]),
            hand_number=state.hand_number,
            phase=h.current_phase_id(state.config),
            phase_index=h.phase_index,
            decision_type=decision_type,
            active_player_is_me=(active_player == viewer_id),
            first_actor_of_phase_is_me=(h.first_actor_of_phase() == viewer_id),
            is_finished=state.is_finished,
            awaiting_next_hand=state.awaiting_next_hand,
            winner_is_me=(None if state.winner is None else state.winner == viewer_id),
            arcana_refill=arcana_refill,
            my_hand=my_hand_visible,
            my_sealed_slots=my_sealed_slots,
            my_sealed_opened_slots=my_sealed_opened_slots,
            my_arcana=me.arcana,
            my_max_arcana=state.seat_modifiers[viewer_id].effective_max_arcana(state.config.max_arcana),
            my_powers_used=me.powers_used_this_hand,
            my_concentrated=me.concentrated_this_hand,
            my_acted_this_phase=me.acted_this_phase,
            my_focus=me.focus,
            my_silenced=me.silenced,
            my_shielded_slots=tuple(sorted(me.shielded_slots)),
            my_known_by_opponent_slots=tuple(sorted(opp.known_opponent_slots.keys())),
            my_discarded_private=tuple(me.discarded_private),
            my_equipped_powers=state.equipped_powers[viewer_id],
            my_used_powers=tuple(sorted(me.used_powers, key=lambda x: x.value)),
            my_current_eval=my_eval,
            eval_unavailable_reason=eval_reason,
            opp_hand_visible=opp_hand_visible,
            opp_sealed_slots=opp_sealed_slots,
            opp_arcana=opp.arcana,
            opp_powers_used=opp.powers_used_this_hand,
            opp_concentrated=opp.concentrated_this_hand,
            opp_acted_this_phase=opp.acted_this_phase,
            opp_focus=opp.focus,
            opp_silenced=opp.silenced,
            opp_shielded_slots=tuple(sorted(opp.shielded_slots)),
            opp_discarded_private_count=len(opp.discarded_private),
            opp_known_powers=opp_known,
            opp_used_powers=tuple(sorted(opp.used_powers, key=lambda x: x.value)),
            opp_last_non_mirror_power=opp.last_non_mirror_power,
            community=tuple(h.community),
            anchored_community_slots=tuple(sorted(h.anchored_community_slots)),
            deck_remaining_count=len(h.deck),
            public_discard=tuple(h.public_discard),
            deck_predictions=tuple(preds),
            pending_choice_cards=pending_choice_cards,
            pending_choice_target_slot=pending_choice_target_slot,
            my_catalyst_charges=me.catalyst.charges if me.catalyst else 0,
            opp_catalyst_charges=opp.catalyst.charges if opp.catalyst else 0,
            pending_reaction_power=pe.effective_power_id if pe else None,
            pending_reaction_source_power=pe.source_power_id if pe else None,
            pending_reaction_target_slot=pe.target_slot if pe else None,
            pending_reaction_allowed_power=(
                pe.allowed_reaction_power if pe and (not state.config.power_condition or pe.reactor_id == viewer_id)
                else None
            ),
            pending_requested_suit=(Suit(pe.secondary_index).code
                                    if pe and pe.effective_power_id == TRANSPOSICAO and pe.secondary_index is not None else None),
            pending_reaction_actor_is_me=(pe.actor_id == viewer_id) if pe else None,
            legal_actions=legal_actions,
            power_availability=power_avail,
            can_concentrate=can_conc,
            concentrate_disabled_reason=conc_reason,
            public_log=tuple(state.public_log),
            last_hand_result=state.hand_history[-1] if state.hand_history else None,
            grimoire=grimoire,
            opp_power_history=opp_power_history,
            effects=effects,
            pact_credits=pact_credits,
            opp_max_arcana=state.seat_modifiers[opp_id].effective_max_arcana(state.config.max_arcana)
            if (state.seat_modifiers[opp_id].artifacts or state.seat_modifiers[opp_id].build_upgrades)
            else None,
            my_max_focus=state.seat_modifiers[viewer_id].effective_focus_max(state.config.focus_max),
            my_concentrate_gain=state.seat_modifiers[viewer_id].effective_concentrate_gain(state.config.concentrate_gain),
            my_concentrate_preserves_focus=state.seat_modifiers[viewer_id].concentrate_preserves_focus,
            my_active_artifacts=state.seat_modifiers[viewer_id].artifacts,
            opp_active_artifacts=state.seat_modifiers[opp_id].artifacts,
            my_guardian_ready=not me.guardian_ability_spent if state.seat_modifiers[viewer_id].guardian_ability else None,
            opp_guardian_ready=not opp.guardian_ability_spent if state.seat_modifiers[opp_id].guardian_ability else None,
            my_guardian_ability=state.seat_modifiers[viewer_id].guardian_ability,
            known_opponent_discards=tuple(sorted(me.known_opponent_discards)),
        )

    @classmethod
    def replay_match(
        cls,
        config: LabRuleConfig,
        p0_powers: Sequence[PowerId],
        p1_powers: Sequence[PowerId],
        match_seed: int,
        starting_player: int,
        scenario_id: str,
        action_trace: Sequence[Tuple[int, dict]],
        hand_number: Optional[int] = None,
        p0_initial_scouted_powers: Sequence[PowerId] = (),
        p1_initial_scouted_powers: Sequence[PowerId] = (),
        seat_modifiers: Tuple[SeatBuildModifiers, SeatBuildModifiers] = (
            DEFAULT_SEAT_MODIFIERS,
            DEFAULT_SEAT_MODIFIERS,
        ),
    ) -> LabMatchState:
        state = cls.create_match(
            config=config,
            p0_powers=p0_powers,
            p1_powers=p1_powers,
            match_seed=match_seed,
            starting_player=starting_player,
            scenario_id=scenario_id,
            p0_initial_scouted_powers=p0_initial_scouted_powers,
            p1_initial_scouted_powers=p1_initial_scouted_powers,
            seat_modifiers=seat_modifiers,
        )
        for player_id, action_dict in action_trace:
            if state.grimoires is not None and action_dict.get("type") == "confirm_grimoire":
                choice = action_dict["reserve"]
                cls.confirm_grimoire(state, int(player_id), action_dict["hand_number"],
                                     PowerId(choice) if choice is not None else None)
                continue
            if state.awaiting_next_hand and state.grimoires is None:
                cls.start_next_hand(state)
            cls.step(state, int(player_id), Action.from_dict(action_dict))
        if hand_number is not None and hand_number != state.hand_number:
            if state.grimoires is not None or hand_number != state.hand_number + 1:
                raise ValueError("Número da mão incompatível com o histórico de ações.")
            cls.start_next_hand(state)
        return state

    @classmethod
    def _log(
        cls,
        state: LabMatchState,
        actor_id: Optional[int],
        event_type: str,
        message: str,
        power_id: Optional[PowerId] = None,
        effective_power_id: Optional[PowerId] = None,
        target_slot: Optional[int] = None,
        cancelled: bool = False,
    ) -> None:
        phase = state.current_hand.current_phase_id(state.config) if state.current_hand else state.config.phases[0].id
        state.public_log.append(
            LabLogEntry(
                seq=len(state.public_log),
                hand_number=state.hand_number,
                phase=phase,
                actor_id=actor_id,
                event_type=event_type,
                message=message,
                power_id=power_id,
                effective_power_id=effective_power_id,
                target_slot=target_slot,
                cancelled=cancelled,
            )
        )
