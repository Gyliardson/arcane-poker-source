"""Exact 2+3 and free-5-of-N hand evaluation for Strategic Lab P01."""

from __future__ import annotations

from dataclasses import dataclass
from itertools import combinations
from typing import Optional, Sequence, Tuple

from arcane_poker.engine.cards import Card
from arcane_poker.engine.evaluator import (
    HandCategory,
    HandEvaluation,
    describe_hand_eval_short,
    evaluate_hand,
    explain_hand_comparison,
)


@dataclass(frozen=True)
class CompositionHandEvaluation:
    evaluation: HandEvaluation
    used_private_cards: Tuple[Card, ...]
    used_community_cards: Tuple[Card, ...]
    unused_private_cards: Tuple[Card, ...]
    sealed_card_used: bool
    sealed_card_in_any_optimum: bool
    composition_rule: str  # "free" | "exact_2_plus_3"

    @property
    def category(self) -> HandCategory:
        return self.evaluation.category

    @property
    def score_tuple(self) -> Tuple[int, ...]:
        return self.evaluation.score_tuple

    @property
    def name_pt(self) -> str:
        return self.evaluation.name_pt

    @property
    def normalized_strength(self) -> float:
        return self.evaluation.normalized_strength

    def to_dict(self) -> dict:
        data = self.evaluation.to_dict()
        data.update({
            "used_private_ids": [c.id for c in self.used_private_cards],
            "used_community_ids": [c.id for c in self.used_community_cards],
            "unused_private_ids": [c.id for c in self.unused_private_cards],
            "sealed_card_used": self.sealed_card_used,
            "sealed_card_in_any_optimum": self.sealed_card_in_any_optimum,
            "composition_rule": self.composition_rule,
        })
        return data


def evaluate_exact_2_plus_3(
    private_cards: Sequence[Card],
    community_cards: Sequence[Card],
    sealed_slot_index: Optional[int] = None,
) -> Optional[CompositionHandEvaluation]:
    """Select the exact best 5-card hand using 2 private cards and 3 community cards."""
    if len(private_cards) < 2 or len(community_cards) < 3:
        return None

    sealed_card = (
        private_cards[sealed_slot_index]
        if sealed_slot_index is not None and 0 <= sealed_slot_index < len(private_cards)
        else None
    )

    best_score: Optional[Tuple[int, ...]] = None
    best_eval: Optional[HandEvaluation] = None
    best_priv: Tuple[Card, ...] = ()
    best_comm: Tuple[Card, ...] = ()
    best_canonical_tie: Tuple[int, ...] = ()
    sealed_in_any_opt = False

    for priv_pair in combinations(private_cards, 2):
        for comm_triple in combinations(community_cards, 3):
            ev = evaluate_hand(priv_pair + comm_triple)
            sc = ev.score_tuple
            # Deterministic visual tie-break when multiple 2+3 subsets produce identical score_tuple:
            # prefer subsets using higher card IDs, and keep original slot priority on exact match.
            canonical_tie = tuple(sorted((c.id for c in priv_pair), reverse=True)) + tuple(
                sorted((c.id for c in comm_triple), reverse=True)
            )
            if best_score is None or sc > best_score:
                best_score = sc
                best_eval = ev
                best_priv = tuple(priv_pair)
                best_comm = tuple(comm_triple)
                best_canonical_tie = canonical_tie
                sealed_in_any_opt = bool(sealed_card is not None and sealed_card in priv_pair)
            elif sc == best_score:
                if sealed_card is not None and sealed_card in priv_pair:
                    sealed_in_any_opt = True
                if canonical_tie > best_canonical_tie:
                    best_eval = ev
                    best_priv = tuple(priv_pair)
                    best_comm = tuple(comm_triple)
                    best_canonical_tie = canonical_tie

    assert best_eval is not None
    used_priv_ids = {c.id for c in best_priv}
    unused_priv = tuple(c for c in private_cards if c.id not in used_priv_ids)
    sealed_used = bool(sealed_card is not None and sealed_card.id in used_priv_ids)
    return CompositionHandEvaluation(
        evaluation=best_eval,
        used_private_cards=best_priv,
        used_community_cards=best_comm,
        unused_private_cards=unused_priv,
        sealed_card_used=sealed_used,
        sealed_card_in_any_optimum=sealed_in_any_opt,
        composition_rule="exact_2_plus_3",
    )


def evaluate_free_5_of_n(
    private_cards: Sequence[Card],
    community_cards: Sequence[Card],
    sealed_slot_index: Optional[int] = None,
) -> Optional[CompositionHandEvaluation]:
    """Evaluate traditional free 5-of-N hand (0..2 private cards) with explicit card partition metadata."""
    total = len(private_cards) + len(community_cards)
    if total < 5:
        return None
    if total <= 7:
        ev = evaluate_hand(list(private_cards) + list(community_cards))
    else:
        best_ev: Optional[HandEvaluation] = None
        for subset in combinations(list(private_cards) + list(community_cards), 5):
            cand = evaluate_hand(subset)
            if best_ev is None or cand.score_tuple > best_ev.score_tuple:
                best_ev = cand
        assert best_ev is not None
        ev = best_ev

    best_ids = {c.id for c in ev.best_five}
    used_priv = tuple(c for c in private_cards if c.id in best_ids)
    used_comm = tuple(c for c in community_cards if c.id in best_ids)
    unused_priv = tuple(c for c in private_cards if c.id not in best_ids)
    sealed_card = (
        private_cards[sealed_slot_index]
        if sealed_slot_index is not None and 0 <= sealed_slot_index < len(private_cards)
        else None
    )
    sealed_used = bool(sealed_card is not None and sealed_card.id in best_ids)
    return CompositionHandEvaluation(
        evaluation=ev,
        used_private_cards=used_priv,
        used_community_cards=used_comm,
        unused_private_cards=unused_priv,
        sealed_card_used=sealed_used,
        sealed_card_in_any_optimum=sealed_used,
        composition_rule="free",
    )


def evaluate_lab_hand(
    private_cards: Sequence[Card],
    community_cards: Sequence[Card],
    composition_mode: str,
    sealed_slot_index: Optional[int] = None,
) -> Optional[CompositionHandEvaluation]:
    if composition_mode == "exact_2_plus_3":
        return evaluate_exact_2_plus_3(private_cards, community_cards, sealed_slot_index)
    return evaluate_free_5_of_n(private_cards, community_cards, sealed_slot_index)


def compare_lab_hands(
    p0_private: Sequence[Card],
    p1_private: Sequence[Card],
    community: Sequence[Card],
    composition_mode: str,
    sealed_slot_index: Optional[int] = None,
) -> Tuple[int, CompositionHandEvaluation, CompositionHandEvaluation, str]:
    ev0 = evaluate_lab_hand(p0_private, community, composition_mode, sealed_slot_index)
    ev1 = evaluate_lab_hand(p1_private, community, composition_mode, sealed_slot_index)
    assert ev0 is not None and ev1 is not None
    if ev0.score_tuple > ev1.score_tuple:
        winner = 0
    elif ev1.score_tuple > ev0.score_tuple:
        winner = 1
    else:
        winner = -1

    base_expl = explain_hand_comparison(winner, ev0.evaluation, ev1.evaluation)
    if composition_mode == "exact_2_plus_3":
        p0_priv = " ".join(c.label for c in ev0.used_private_cards)
        p1_priv = " ".join(c.label for c in ev1.used_private_cards)
        prefix = (
            f"Regra 2+3 — Você ({describe_hand_eval_short(ev0.evaluation)} com {p0_priv}) "
            f"vs Rival ({describe_hand_eval_short(ev1.evaluation)} com {p1_priv}). "
        )
        return winner, ev0, ev1, prefix + base_expl
    return winner, ev0, ev1, base_expl
