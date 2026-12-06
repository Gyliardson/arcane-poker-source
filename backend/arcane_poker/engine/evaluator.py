"""Exact Texas Hold'em hand evaluator (5 to 7 cards) and partial visible-card evaluator.

Supports all traditional poker rankings and kickers, including wheel straights (A-2-3-4-5).
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import IntEnum
from typing import List, Sequence, Tuple

from arcane_poker.engine.cards import Card


class HandCategory(IntEnum):
    HIGH_CARD = 0
    ONE_PAIR = 1
    TWO_PAIR = 2
    THREE_OF_A_KIND = 3
    STRAIGHT = 4
    FLUSH = 5
    FULL_HOUSE = 6
    FOUR_OF_A_KIND = 7
    STRAIGHT_FLUSH = 8
    ROYAL_FLUSH = 9


CATEGORY_NAMES_PT: dict[HandCategory, str] = {
    HandCategory.HIGH_CARD: "Carta Alta",
    HandCategory.ONE_PAIR: "Um Par",
    HandCategory.TWO_PAIR: "Dois Pares",
    HandCategory.THREE_OF_A_KIND: "Trinca",
    HandCategory.STRAIGHT: "Sequência",
    HandCategory.FLUSH: "Flush",
    HandCategory.FULL_HOUSE: "Full House",
    HandCategory.FOUR_OF_A_KIND: "Quadra",
    HandCategory.STRAIGHT_FLUSH: "Straight Flush",
    HandCategory.ROYAL_FLUSH: "Royal Flush",
}


@dataclass(frozen=True)
class HandEvaluation:
    category: HandCategory
    tiebreakers: Tuple[int, ...]
    best_five: Tuple[Card, ...]

    @property
    def score_tuple(self) -> Tuple[int, ...]:
        """Lexicographically comparable tuple for exact showdown comparison."""
        return (int(self.category),) + self.tiebreakers

    @property
    def name_pt(self) -> str:
        return CATEGORY_NAMES_PT[self.category]

    @property
    def normalized_strength(self) -> float:
        """Monotonic scalar in [0.0, 1.0] for ML features (not used for official tie-breaking)."""
        # Category contributes 0.1 each; primary tiebreaker refines within [0, 0.095].
        base = int(self.category) / 10.0
        sub = 0.0
        weight = 0.06
        for r in self.tiebreakers[:3]:
            sub += ((r - 2) / 12.0) * weight
            weight *= 0.25
        return min(1.0, base + sub)

    def to_dict(self) -> dict:
        return {
            "category": int(self.category),
            "category_key": self.category.name,
            "name": self.name_pt,
            "tiebreakers": list(self.tiebreakers),
            "best_five": [c.to_dict() for c in self.best_five],
        }


def _find_straight_high(unique_ranks_desc: Sequence[int]) -> int | None:
    """Return high rank of highest 5-card straight, or None. Handles wheel A-2-3-4-5 -> 5."""
    if len(unique_ranks_desc) < 5:
        return None
    rank_set = set(unique_ranks_desc)
    for high in range(14, 5, -1):
        if (
            high in rank_set
            and (high - 1) in rank_set
            and (high - 2) in rank_set
            and (high - 3) in rank_set
            and (high - 4) in rank_set
        ):
            return high
    # Wheel straight: A-5-4-3-2
    if {14, 5, 4, 3, 2}.issubset(rank_set):
        return 5
    return None


def _pick_straight_cards(cards_desc: Sequence[Card], high: int) -> Tuple[Card, ...]:
    needed = [5, 4, 3, 2, 14] if high == 5 else [high, high - 1, high - 2, high - 3, high - 4]
    chosen: List[Card] = []
    for r in needed:
        for c in cards_desc:
            if c.rank == r:
                chosen.append(c)
                break
    return tuple(chosen)


def evaluate_hand(cards: Sequence[Card]) -> HandEvaluation:
    """Evaluate the exact best 5-card Texas Hold'em hand from 5 to 7 unique cards."""
    n = len(cards)
    if n < 5 or n > 7:
        raise ValueError(f"evaluate_hand requires 5 to 7 cards, got {n}")

    cards_desc = sorted(cards, key=lambda c: (c.rank, int(c.suit)), reverse=True)

    # Group by suit and by rank
    by_suit: List[List[Card]] = [[], [], [], []]
    by_rank: dict[int, List[Card]] = {}
    for c in cards_desc:
        by_suit[int(c.suit)].append(c)
        by_rank.setdefault(c.rank, []).append(c)

    # 1. Check Flush & Straight Flush / Royal Flush
    flush_suit_cards: List[Card] | None = None
    for s_cards in by_suit:
        if len(s_cards) >= 5:
            flush_suit_cards = s_cards
            break

    if flush_suit_cards is not None:
        sf_high = _find_straight_high([c.rank for c in flush_suit_cards])
        if sf_high is not None:
            best_five = _pick_straight_cards(flush_suit_cards, sf_high)
            cat = HandCategory.ROYAL_FLUSH if sf_high == 14 else HandCategory.STRAIGHT_FLUSH
            return HandEvaluation(category=cat, tiebreakers=(sf_high,), best_five=best_five)

    # Group ranks by count descending, then rank descending
    quads = sorted((r for r, cs in by_rank.items() if len(cs) == 4), reverse=True)
    trips = sorted((r for r, cs in by_rank.items() if len(cs) == 3), reverse=True)
    pairs = sorted((r for r, cs in by_rank.items() if len(cs) == 2), reverse=True)

    # 2. Four of a Kind
    if quads:
        q_rank = quads[0]
        kicker_card = next(c for c in cards_desc if c.rank != q_rank)
        best_five = tuple(by_rank[q_rank]) + (kicker_card,)
        return HandEvaluation(
            category=HandCategory.FOUR_OF_A_KIND,
            tiebreakers=(q_rank, kicker_card.rank),
            best_five=best_five,
        )

    # 3. Full House (trips + highest remaining pair or second trips)
    if trips and (len(trips) >= 2 or pairs):
        t_rank = trips[0]
        pair_candidates = ([trips[1]] if len(trips) >= 2 else []) + pairs
        p_rank = max(pair_candidates)
        best_five = tuple(by_rank[t_rank][:3]) + tuple(by_rank[p_rank][:2])
        return HandEvaluation(
            category=HandCategory.FULL_HOUSE,
            tiebreakers=(t_rank, p_rank),
            best_five=best_five,
        )

    # 4. Flush
    if flush_suit_cards is not None:
        best_five = tuple(flush_suit_cards[:5])
        return HandEvaluation(
            category=HandCategory.FLUSH,
            tiebreakers=tuple(c.rank for c in best_five),
            best_five=best_five,
        )

    # 5. Straight
    unique_ranks_desc = sorted(by_rank.keys(), reverse=True)
    st_high = _find_straight_high(unique_ranks_desc)
    if st_high is not None:
        best_five = _pick_straight_cards(cards_desc, st_high)
        return HandEvaluation(
            category=HandCategory.STRAIGHT,
            tiebreakers=(st_high,),
            best_five=best_five,
        )

    # 6. Three of a Kind
    if trips:
        t_rank = trips[0]
        kickers = [c for c in cards_desc if c.rank != t_rank][:2]
        best_five = tuple(by_rank[t_rank]) + tuple(kickers)
        return HandEvaluation(
            category=HandCategory.THREE_OF_A_KIND,
            tiebreakers=(t_rank, kickers[0].rank, kickers[1].rank),
            best_five=best_five,
        )

    # 7. Two Pair
    if len(pairs) >= 2:
        p1, p2 = pairs[0], pairs[1]
        kicker_card = next(c for c in cards_desc if c.rank != p1 and c.rank != p2)
        best_five = tuple(by_rank[p1]) + tuple(by_rank[p2]) + (kicker_card,)
        return HandEvaluation(
            category=HandCategory.TWO_PAIR,
            tiebreakers=(p1, p2, kicker_card.rank),
            best_five=best_five,
        )

    # 8. One Pair
    if pairs:
        p1 = pairs[0]
        kickers = [c for c in cards_desc if c.rank != p1][:3]
        best_five = tuple(by_rank[p1]) + tuple(kickers)
        return HandEvaluation(
            category=HandCategory.ONE_PAIR,
            tiebreakers=(p1,) + tuple(c.rank for c in kickers),
            best_five=best_five,
        )

    # 9. High Card
    best_five = tuple(cards_desc[:5])
    return HandEvaluation(
        category=HandCategory.HIGH_CARD,
        tiebreakers=tuple(c.rank for c in best_five),
        best_five=best_five,
    )


def evaluate_partial_cards(cards: Sequence[Card]) -> Tuple[HandCategory, float]:
    """Evaluate 1 to 7 visible cards (e.g. board-only on Flop/Turn) for legal feature extraction."""
    if not cards:
        return HandCategory.HIGH_CARD, 0.0
    if len(cards) >= 5:
        ev = evaluate_hand(cards)
        return ev.category, ev.normalized_strength
    counts: dict[int, int] = {}
    for c in cards:
        counts[c.rank] = counts.get(c.rank, 0) + 1
    freq = sorted(counts.values(), reverse=True)
    max_r = max(c.rank for c in cards)
    sub = ((max_r - 2) / 12.0) * 0.06
    if freq[0] == 4:
        return HandCategory.FOUR_OF_A_KIND, 0.7 + sub
    if freq[0] == 3:
        return HandCategory.THREE_OF_A_KIND, 0.3 + sub
    if len(freq) >= 2 and freq[0] == 2 and freq[1] == 2:
        return HandCategory.TWO_PAIR, 0.2 + sub
    if freq[0] == 2:
        return HandCategory.ONE_PAIR, 0.1 + sub
    return HandCategory.HIGH_CARD, sub


def compare_hands(cards_p0: Sequence[Card], cards_p1: Sequence[Card]) -> Tuple[int, HandEvaluation, HandEvaluation]:
    """Return (winner: 0, 1, or -1 for tie, eval_p0, eval_p1)."""
    ev0 = evaluate_hand(cards_p0)
    ev1 = evaluate_hand(cards_p1)
    if ev0.score_tuple > ev1.score_tuple:
        return 0, ev0, ev1
    if ev1.score_tuple > ev0.score_tuple:
        return 1, ev0, ev1
    return -1, ev0, ev1


RANK_SHORT_PT: dict[int, str] = {
    2: "2",
    3: "3",
    4: "4",
    5: "5",
    6: "6",
    7: "7",
    8: "8",
    9: "9",
    10: "10",
    11: "J",
    12: "Q",
    13: "K",
    14: "A",
}


def describe_hand_eval_short(ev: HandEvaluation) -> str:
    """Short human-readable Portuguese description derived from HandEvaluation."""
    tb = ev.tiebreakers
    if ev.category == HandCategory.HIGH_CARD:
        return f"Carta Alta ({RANK_SHORT_PT[tb[0]]})"
    if ev.category == HandCategory.ONE_PAIR:
        return f"Um Par de {RANK_SHORT_PT[tb[0]]}"
    if ev.category == HandCategory.TWO_PAIR:
        return f"Dois Pares ({RANK_SHORT_PT[tb[0]]} e {RANK_SHORT_PT[tb[1]]})"
    if ev.category == HandCategory.THREE_OF_A_KIND:
        return f"Trinca de {RANK_SHORT_PT[tb[0]]}"
    if ev.category == HandCategory.STRAIGHT:
        return "Sequência baixa (A-5)" if tb[0] == 5 else f"Sequência até {RANK_SHORT_PT[tb[0]]}"
    if ev.category == HandCategory.FLUSH:
        return f"Flush (carta alta {RANK_SHORT_PT[tb[0]]})"
    if ev.category == HandCategory.FULL_HOUSE:
        return f"Full House ({RANK_SHORT_PT[tb[0]]} com {RANK_SHORT_PT[tb[1]]})"
    if ev.category == HandCategory.FOUR_OF_A_KIND:
        return f"Quadra de {RANK_SHORT_PT[tb[0]]}"
    if ev.category == HandCategory.STRAIGHT_FLUSH:
        return "Straight Flush (A-5)" if tb[0] == 5 else f"Straight Flush até {RANK_SHORT_PT[tb[0]]}"
    return "Royal Flush"


def hand_comparison_detail(winner: int, ev0: HandEvaluation, ev1: HandEvaluation) -> dict:
    """Describe the decisive part of the official score for a revealed showdown."""
    if winner == -1:
        return {"kind": "tie"}
    winning, losing = (ev0, ev1) if winner == 0 else (ev1, ev0)
    if winning.category != losing.category:
        return {"kind": "category"}
    metrics = {
        (HandCategory.HIGH_CARD, 0): "higherCard",
        (HandCategory.ONE_PAIR, 0): "higherPair",
        (HandCategory.TWO_PAIR, 0): "higherPair",
        (HandCategory.TWO_PAIR, 1): "higherSecondPair",
        (HandCategory.THREE_OF_A_KIND, 0): "higherThree",
        (HandCategory.STRAIGHT, 0): "higherStraight",
        (HandCategory.FLUSH, 0): "higherCard",
        (HandCategory.FULL_HOUSE, 0): "higherThree",
        (HandCategory.FULL_HOUSE, 1): "higherFullHousePair",
        (HandCategory.FOUR_OF_A_KIND, 0): "higherFour",
        (HandCategory.STRAIGHT_FLUSH, 0): "higherStraightFlush",
    }
    for index, (winning_rank, losing_rank) in enumerate(zip(winning.tiebreakers, losing.tiebreakers)):
        if winning_rank == losing_rank:
            continue
        return {
            "kind": "rank",
            "metric": metrics.get((winning.category, index), "higherKicker"),
            "winning_rank": RANK_SHORT_PT[winning_rank],
            "losing_rank": RANK_SHORT_PT[losing_rank],
            "winning_cards": [card.id for card in winning.best_five if card.rank == winning_rank],
            "losing_cards": [card.id for card in losing.best_five if card.rank == losing_rank],
        }
    return {"kind": "unavailable"}


def explain_hand_comparison(winner: int, ev0: HandEvaluation, ev1: HandEvaluation) -> str:
    """Explain in concise Portuguese why a showdown hand won or tied using official evaluator data."""
    if winner == -1:
        if ev0.category == HandCategory.ONE_PAIR:
            kickers = ", ".join(RANK_SHORT_PT[r] for r in ev0.tiebreakers[1:])
            return (
                f"Empate real: ambos formaram Um Par de {RANK_SHORT_PT[ev0.tiebreakers[0]]} "
                f"com mesmos kickers ({kickers}) — nenhum ponto atribuído."
            )
        if ev0.category == HandCategory.TWO_PAIR:
            return (
                f"Empate real: ambos formaram Dois Pares ({RANK_SHORT_PT[ev0.tiebreakers[0]]} e "
                f"{RANK_SHORT_PT[ev0.tiebreakers[1]]}) com kicker {RANK_SHORT_PT[ev0.tiebreakers[2]]} — nenhum ponto atribuído."
            )
        if ev0.category == HandCategory.THREE_OF_A_KIND:
            kickers = ", ".join(RANK_SHORT_PT[r] for r in ev0.tiebreakers[1:])
            return (
                f"Empate real: ambos formaram Trinca de {RANK_SHORT_PT[ev0.tiebreakers[0]]} "
                f"com mesmos kickers ({kickers}) — nenhum ponto atribuído."
            )
        if ev0.category == HandCategory.FOUR_OF_A_KIND:
            return (
                f"Empate real: ambos formaram Quadra de {RANK_SHORT_PT[ev0.tiebreakers[0]]} "
                f"com kicker {RANK_SHORT_PT[ev0.tiebreakers[1]]} — nenhum ponto atribuído."
            )
        if ev0.category in (HandCategory.HIGH_CARD, HandCategory.FLUSH):
            ranks_str = ", ".join(RANK_SHORT_PT[r] for r in ev0.tiebreakers)
            return (
                f"Empate real: ambos formaram {describe_hand_eval_short(ev0)} "
                f"({ranks_str}) — nenhum ponto atribuído."
            )
        return f"Empate real: ambos formaram {describe_hand_eval_short(ev0)} — nenhum ponto atribuído."

    win_ev, lose_ev = (ev0, ev1) if winner == 0 else (ev1, ev0)
    if win_ev.category != lose_ev.category:
        return f"{describe_hand_eval_short(win_ev)} supera {describe_hand_eval_short(lose_ev)} por categoria superior."

    diff_idx = 0
    for idx, (w_val, l_val) in enumerate(zip(win_ev.tiebreakers, lose_ev.tiebreakers)):
        if w_val != l_val:
            diff_idx = idx
            break

    w_r = RANK_SHORT_PT[win_ev.tiebreakers[diff_idx]]
    l_r = RANK_SHORT_PT[lose_ev.tiebreakers[diff_idx]]
    cat = win_ev.category

    if cat == HandCategory.HIGH_CARD:
        if diff_idx == 0:
            return f"Carta mais alta: {w_r} vence {l_r}."
        return f"Empate na carta alta ({RANK_SHORT_PT[win_ev.tiebreakers[0]]}); desempate pelo kicker {w_r} contra {l_r}."

    if cat == HandCategory.ONE_PAIR:
        if diff_idx == 0:
            return f"Um Par de {w_r} supera Um Par de {l_r}."
        return f"Ambos têm Um Par de {RANK_SHORT_PT[win_ev.tiebreakers[0]]}; desempate pelo kicker {w_r} contra {l_r}."

    if cat == HandCategory.TWO_PAIR:
        if diff_idx == 0:
            return f"Par maior de {w_r} supera par maior de {l_r}."
        if diff_idx == 1:
            return f"Mesmo par maior ({RANK_SHORT_PT[win_ev.tiebreakers[0]]}); segundo par de {w_r} supera {l_r}."
        return (
            f"Mesmos Dois Pares ({RANK_SHORT_PT[win_ev.tiebreakers[0]]} e {RANK_SHORT_PT[win_ev.tiebreakers[1]]}); "
            f"desempate pelo kicker {w_r} contra {l_r}."
        )

    if cat == HandCategory.THREE_OF_A_KIND:
        if diff_idx == 0:
            return f"Trinca de {w_r} supera Trinca de {l_r}."
        return f"Mesma Trinca de {RANK_SHORT_PT[win_ev.tiebreakers[0]]}; desempate pelo kicker {w_r} contra {l_r}."

    if cat in (HandCategory.STRAIGHT, HandCategory.STRAIGHT_FLUSH):
        return f"{describe_hand_eval_short(win_ev)} supera {describe_hand_eval_short(lose_ev)}."

    if cat == HandCategory.FLUSH:
        if diff_idx == 0:
            return f"Flush com carta alta {w_r} supera Flush com {l_r}."
        return f"Mesmo Flush até {RANK_SHORT_PT[win_ev.tiebreakers[0]]}; desempate pela carta {w_r} contra {l_r}."

    if cat == HandCategory.FULL_HOUSE:
        if diff_idx == 0:
            return f"Full House de {w_r} supera Full House de {l_r}."
        return f"Mesma trinca de {RANK_SHORT_PT[win_ev.tiebreakers[0]]} no Full House; par de {w_r} supera {l_r}."

    if cat == HandCategory.FOUR_OF_A_KIND:
        if diff_idx == 0:
            return f"Quadra de {w_r} supera Quadra de {l_r}."
        return f"Mesma Quadra de {RANK_SHORT_PT[win_ev.tiebreakers[0]]}; desempate pelo kicker {w_r} contra {l_r}."

    return f"{describe_hand_eval_short(win_ev)} vence no desempate."
