"""Authoritative game state dataclasses and strict deck/rule invariant assertions."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Dict, List, Optional, Set, Tuple

from arcane_poker.config.balance import (
    BALANCE,
    MODIFIER_CONFIGS,
    MatchModifierId,
    Phase,
    PowerId,
    RULES_VERSION,
)
from arcane_poker.engine.actions import Action, PendingChoice, PendingEffect
from arcane_poker.engine.cards import Card, verify_deck_partition
from arcane_poker.engine.evaluator import HandEvaluation, explain_hand_comparison, hand_comparison_detail


@dataclass
class PlayerHandState:
    player_id: int
    hand: List[Card] = field(default_factory=list)  # Always len 2 during a hand
    arcana: int = BALANCE.starting_arcana
    powers_used_this_hand: int = 0
    used_powers: Set[PowerId] = field(default_factory=set)
    concentrated_this_hand: bool = False
    acted_this_phase: bool = False
    normal_powers_this_phase: int = 0
    prep_powers_this_phase: int = 0
    focus: int = 0  # 0 or 1
    silenced: bool = False
    shielded_slots: Set[int] = field(default_factory=set)  # indices in {0, 1}
    discarded_private: List[Card] = field(default_factory=list)
    # Private knowledge belonging strictly to this player:
    known_opponent_slots: Dict[int, Card] = field(default_factory=dict)  # opp slot -> Card
    # Maps global deck draw index -> observed Card (from Presságio / Oráculo)
    known_deck_positions: Dict[int, Card] = field(default_factory=dict)
    # Last non-Espelho power announced by this player in this hand (public fact for Espelho)
    last_non_mirror_power: Optional[PowerId] = None


@dataclass(frozen=True)
class PublicLogEntry:
    seq: int
    hand_number: int
    phase: Phase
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
            "phase": self.phase.value,
            "actor_id": self.actor_id,
            "event_type": self.event_type,
            "message": self.message,
            "power_id": self.power_id.value if self.power_id else None,
            "effective_power_id": self.effective_power_id.value if self.effective_power_id else None,
            "target_slot": self.target_slot,
            "cancelled": self.cancelled,
        }


@dataclass(frozen=True)
class HandResult:
    hand_number: int
    winner: int  # 0, 1, or -1 for tie
    p0_hand: Tuple[Card, Card]
    p1_hand: Tuple[Card, Card]
    community: Tuple[Card, ...]
    p0_eval: HandEvaluation
    p1_eval: HandEvaluation
    scores_after: Tuple[int, int]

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
            "comparison_explanation": explain_hand_comparison(self.winner, self.p0_eval, self.p1_eval),
        }

    def to_player_dict(self) -> dict:
        return {
            **self.to_dict(),
            "comparison_detail": hand_comparison_detail(self.winner, self.p0_eval, self.p1_eval),
        }


@dataclass
class HandState:
    hand_number: int
    hand_seed: int
    phase: Phase
    first_actor_of_hand: int  # 0 or 1; alternates every hand
    deck: List[Card]
    deck_cursor: int  # Monotonic count of draws since Flop start (for Presságio/Oráculo)
    community: List[Card]
    anchored_community_slots: Set[int] = field(default_factory=set)
    public_discard: List[Card] = field(default_factory=list)
    players: Tuple[PlayerHandState, PlayerHandState] = field(default_factory=lambda: (PlayerHandState(0), PlayerHandState(1)))
    pending_effect: Optional[PendingEffect] = None
    pending_choice: Optional[PendingChoice] = None
    finished: bool = False

    def first_actor_of_phase(self, phase: Optional[Phase] = None) -> int:
        ph = phase or self.phase
        offset = {Phase.FLOP: 0, Phase.TURN: 1, Phase.RIVER: 2}.get(ph, 0)
        return (self.first_actor_of_hand + offset) % 2


@dataclass
class MatchState:
    match_seed: int
    starting_player: int  # 0 or 1
    equipped_powers: Tuple[Tuple[PowerId, ...], Tuple[PowerId, ...]]
    modifier_id: MatchModifierId = MatchModifierId.NONE
    rules_version: str = RULES_VERSION
    # Powers publicly revealed about each player (e.g., scouted before match + any used in match)
    publicly_known_powers: Tuple[Set[PowerId], Set[PowerId]] = field(
        default_factory=lambda: (set(), set())
    )
    scores: List[int] = field(default_factory=lambda: [0, 0])
    hand_number: int = 0
    current_hand: Optional[HandState] = None
    hand_history: List[HandResult] = field(default_factory=list)
    public_log: List[PublicLogEntry] = field(default_factory=list)
    action_trace: List[Tuple[int, dict]] = field(default_factory=list)
    awaiting_next_hand: bool = False
    is_finished: bool = False
    winner: Optional[int] = None

    @property
    def modifier(self):
        return MODIFIER_CONFIGS[self.modifier_id]

    @property
    def max_powers_per_hand(self) -> int:
        ov = self.modifier.max_powers_per_hand_override
        return ov if ov is not None else BALANCE.max_powers_per_hand

    @property
    def starting_arcana(self) -> int:
        val = BALANCE.starting_arcana + self.modifier.starting_arcana_delta
        return max(1, min(BALANCE.max_arcana, val))

    @property
    def starting_focus(self) -> int:
        return min(BALANCE.focus_max, self.modifier.starting_focus)

    def assert_invariants(self) -> None:
        """Verify all deck, resource, and state invariants."""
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

        for p in h.players:
            assert len(p.hand) == 2, f"Player {p.player_id} hand length != 2: {len(p.hand)}"
            assert 0 <= p.arcana <= BALANCE.max_arcana, f"Arcana out of range: {p.arcana}"
            assert 0 <= p.focus <= BALANCE.focus_max, f"Focus out of range: {p.focus}"
            assert 0 <= p.powers_used_this_hand <= self.max_powers_per_hand, (
                f"Powers used exceeded: {p.powers_used_this_hand} > {self.max_powers_per_hand}"
            )
            assert 0 <= p.normal_powers_this_phase <= BALANCE.max_powers_per_phase, (
                f"Normal phase powers exceeded: {p.normal_powers_this_phase}"
            )
            assert 0 <= p.prep_powers_this_phase <= 1, (
                f"Instant prep powers exceeded: {p.prep_powers_this_phase}"
            )
            for s in p.shielded_slots:
                assert s in (0, 1), f"Invalid shielded slot: {s}"

        expected_comm = {Phase.FLOP: 3, Phase.TURN: 4, Phase.RIVER: 5, Phase.SHOWDOWN: 5}[h.phase]
        assert len(h.community) == expected_comm, f"Community len {len(h.community)} != {expected_comm}"
        for a in h.anchored_community_slots:
            assert 0 <= a < len(h.community), f"Invalid anchored community slot: {a}"
