"""Strict authorized observation builder guaranteeing zero private information leakage.

Both the React frontend and the RL neural network receive ONLY AuthorizedPlayerView —
never raw MatchState, opponent hole cards, unknown deck cards, or internal RNG seeds.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple

from arcane_poker.player_text import message_fields
from arcane_poker.config.balance import (
    BALANCE,
    GAME_VERSION,
    MatchModifierId,
    Phase,
    PowerId,
)
from arcane_poker.engine.actions import Action, DecisionType, PowerAvailability
from arcane_poker.engine.cards import Card
from arcane_poker.engine.evaluator import HandEvaluation, evaluate_hand
from arcane_poker.engine.state import HandResult, MatchState, PublicLogEntry


@dataclass(frozen=True)
class AuthorizedDeckPrediction:
    offset_from_top: int  # 0 = next card drawn, 1 = second card
    card: Card

    def to_dict(self) -> dict:
        return {
            "offset_from_top": self.offset_from_top,
            "card": self.card.to_dict(),
        }


@dataclass(frozen=True)
class AuthorizedPlayerView:
    """Information-safe snapshot of a match for a single player_id (0 or 1)."""

    viewer_id: int
    rules_version: str
    modifier_id: MatchModifierId
    scores: Tuple[int, int]  # (my_score, opp_score)
    hand_number: int
    phase: Phase
    decision_type: DecisionType
    active_player_is_me: bool
    first_actor_of_phase_is_me: bool
    max_powers_per_hand: int
    is_finished: bool
    awaiting_next_hand: bool
    winner_is_me: Optional[bool]  # None if unfinished

    # My state
    my_hand: Tuple[Card, Card]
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
    my_current_eval: Optional[HandEvaluation]

    # Opponent state (STRICTLY filtered — zero hidden info!)
    opp_hand_visible: Tuple[Optional[Card], Optional[Card]]  # Only if Olho Arcano revealed OR Showdown
    opp_arcana: int
    opp_powers_used: int
    opp_concentrated: bool
    opp_acted_this_phase: bool
    opp_focus: int
    opp_silenced: bool
    opp_shielded_slots: Tuple[int, ...]
    opp_discarded_private_count: int
    opp_known_powers: Tuple[PowerId, ...]  # Only scouted + already used powers
    opp_used_powers: Tuple[PowerId, ...]
    opp_last_non_mirror_power: Optional[PowerId]

    # Shared board & public counts
    community: Tuple[Card, ...]
    anchored_community_slots: Tuple[int, ...]
    deck_remaining_count: int
    public_discard: Tuple[Card, ...]

    # Private predictions & private pending choices (only for viewer!)
    deck_predictions: Tuple[AuthorizedDeckPrediction, ...]
    pending_choice_cards: Optional[Tuple[Card, Card]]  # Only populated if viewer is making the choice!
    pending_reaction_power: Optional[PowerId]  # Underlying offensive power pending reaction
    pending_reaction_source_power: Optional[PowerId]  # Announced power slot (could be Espelho)
    pending_reaction_target_slot: Optional[int]
    pending_reaction_allowed_power: Optional[PowerId]
    pending_reaction_actor_is_me: Optional[bool]

    # Legal actions & availability for viewer
    legal_actions: Tuple[Action, ...]
    power_availability: Tuple[PowerAvailability, ...]
    can_concentrate: bool
    concentrate_disabled_reason: Optional[str]

    # Public log & last hand result
    public_log: Tuple[PublicLogEntry, ...]
    last_hand_result: Optional[HandResult]

    def to_dict(self) -> dict:
        return {
            "viewer_id": self.viewer_id,
            "game_version": GAME_VERSION,
            "rules_version": self.rules_version,
            "modifier_id": self.modifier_id.value,
            "scores": {"me": self.scores[0], "opponent": self.scores[1]},
            "hand_number": self.hand_number,
            "phase": self.phase.value,
            "decision_type": self.decision_type.value,
            "active_player_is_me": self.active_player_is_me,
            "first_actor_of_phase_is_me": self.first_actor_of_phase_is_me,
            "max_powers_per_hand": self.max_powers_per_hand,
            "is_finished": self.is_finished,
            "awaiting_next_hand": self.awaiting_next_hand,
            "winner_is_me": self.winner_is_me,
            "me": {
                "hand": [c.to_dict() for c in self.my_hand],
                "arcana": self.my_arcana,
                "max_arcana": self.my_max_arcana,
                "powers_used": self.my_powers_used,
                "concentrated": self.my_concentrated,
                "acted_this_phase": self.my_acted_this_phase,
                "focus": self.my_focus,
                "silenced": self.my_silenced,
                "shielded_slots": list(self.my_shielded_slots),
                "known_by_opponent_slots": list(self.my_known_by_opponent_slots),
                "discarded_private": [c.to_dict() for c in self.my_discarded_private],
                "equipped_powers": [p.value for p in self.my_equipped_powers],
                "used_powers": [p.value for p in self.my_used_powers],
                "current_eval": self.my_current_eval.to_dict() if self.my_current_eval else None,
            },
            "opponent": {
                "hand_visible": [c.to_dict() if c else None for c in self.opp_hand_visible],
                "arcana": self.opp_arcana,
                "powers_used": self.opp_powers_used,
                "concentrated": self.opp_concentrated,
                "acted_this_phase": self.opp_acted_this_phase,
                "focus": self.opp_focus,
                "silenced": self.opp_silenced,
                "shielded_slots": list(self.opp_shielded_slots),
                "discarded_private_count": self.opp_discarded_private_count,
                "known_powers": [p.value for p in self.opp_known_powers],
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
            "public_log": [{**e.to_dict(), **message_fields(e.message)} for e in self.public_log[-25:]],
            "last_hand_result": self.last_hand_result.to_player_dict() if self.last_hand_result else None,
        }

    def to_step_snapshot_dict(self) -> dict:
        """Compact authorized snapshot for visual sequential playback without repeating static lists."""
        return {
            "hand_number": self.hand_number,
            "phase": self.phase.value,
            "decision_type": self.decision_type.value,
            "active_player_is_me": self.active_player_is_me,
            "first_actor_of_phase_is_me": self.first_actor_of_phase_is_me,
            "max_powers_per_hand": self.max_powers_per_hand,
            "is_finished": self.is_finished,
            "awaiting_next_hand": self.awaiting_next_hand,
            "winner_is_me": self.winner_is_me,
            "scores": {"me": self.scores[0], "opponent": self.scores[1]},
            "me": {
                "hand": [c.to_dict() for c in self.my_hand],
                "arcana": self.my_arcana,
                "max_arcana": self.my_max_arcana,
                "powers_used": self.my_powers_used,
                "concentrated": self.my_concentrated,
                "acted_this_phase": self.my_acted_this_phase,
                "focus": self.my_focus,
                "silenced": self.my_silenced,
                "shielded_slots": list(self.my_shielded_slots),
                "known_by_opponent_slots": list(self.my_known_by_opponent_slots),
                "discarded_private": [c.to_dict() for c in self.my_discarded_private],
                "used_powers": [p.value for p in self.my_used_powers],
                "current_eval": self.my_current_eval.to_dict() if self.my_current_eval else None,
            },
            "opponent": {
                "hand_visible": [c.to_dict() if c else None for c in self.opp_hand_visible],
                "arcana": self.opp_arcana,
                "powers_used": self.opp_powers_used,
                "concentrated": self.opp_concentrated,
                "acted_this_phase": self.opp_acted_this_phase,
                "focus": self.opp_focus,
                "silenced": self.opp_silenced,
                "shielded_slots": list(self.opp_shielded_slots),
                "discarded_private_count": self.opp_discarded_private_count,
                "known_powers": [p.value for p in self.opp_known_powers],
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
