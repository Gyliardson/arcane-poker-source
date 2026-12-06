"""Exhaustive tests for Texas Hold'em 5-of-7 poker hand evaluator."""

from itertools import combinations
import random

from arcane_poker.engine.cards import Card, create_shuffled_deck
from arcane_poker.engine.evaluator import HandCategory, compare_hands, evaluate_hand, explain_hand_comparison


def _cards(codes: str) -> list[Card]:
    return [Card.from_code(c) for c in codes.split()]


def _brute_force_5card(cards: list[Card]):
    """Reference brute-force 5-card evaluator across all C(n,5) subsets."""
    best = None
    for sub in combinations(cards, 5):
        ranks = sorted((c.rank for c in sub), reverse=True)
        suits = [c.suit for c in sub]
        is_flush = len(set(suits)) == 1
        uniq = sorted(set(ranks), reverse=True)
        is_straight = False
        st_high = 0
        if len(uniq) == 5:
            if uniq[0] - uniq[4] == 4:
                is_straight = True
                st_high = uniq[0]
            elif uniq == [14, 5, 4, 3, 2]:
                is_straight = True
                st_high = 5

        counts: dict[int, int] = {}
        for r in ranks:
            counts[r] = counts.get(r, 0) + 1
        groups = sorted(counts.items(), key=lambda kv: (kv[1], kv[0]), reverse=True)
        freq = [g[1] for g in groups]
        granks = tuple(g[0] for g in groups)

        if is_flush and is_straight:
            score = (int(HandCategory.ROYAL_FLUSH if st_high == 14 else HandCategory.STRAIGHT_FLUSH), st_high)
        elif freq == [4, 1]:
            score = (int(HandCategory.FOUR_OF_A_KIND), granks[0], granks[1])
        elif freq == [3, 2]:
            score = (int(HandCategory.FULL_HOUSE), granks[0], granks[1])
        elif is_flush:
            score = (int(HandCategory.FLUSH),) + tuple(ranks)
        elif is_straight:
            score = (int(HandCategory.STRAIGHT), st_high)
        elif freq == [3, 1, 1]:
            score = (int(HandCategory.THREE_OF_A_KIND), granks[0], granks[1], granks[2])
        elif freq == [2, 2, 1]:
            score = (int(HandCategory.TWO_PAIR), granks[0], granks[1], granks[2])
        elif freq == [2, 1, 1, 1]:
            score = (int(HandCategory.ONE_PAIR), granks[0], granks[1], granks[2], granks[3])
        else:
            score = (int(HandCategory.HIGH_CARD),) + tuple(ranks)

        if best is None or score > best:
            best = score
    return best


def test_all_ten_hand_categories():
    cases = [
        ("AS KS QS JS TS 2C 3D", HandCategory.ROYAL_FLUSH, (14,)),
        ("9H 8H 7H 6H 5H AC KD", HandCategory.STRAIGHT_FLUSH, (9,)),
        ("AC 2C 3C 4C 5C KH QD", HandCategory.STRAIGHT_FLUSH, (5,)),  # Wheel SF
        ("KD KH KS KC 9S 2D 3C", HandCategory.FOUR_OF_A_KIND, (13, 9)),
        ("QD QH QS JC JS 9D 9H", HandCategory.FULL_HOUSE, (12, 11)),  # Picks higher pair (J over 9)
        ("QD QH QS JD JH JS 2C", HandCategory.FULL_HOUSE, (12, 11)),  # Double trips -> full house
        ("AS 9S 7S 4S 2S KH QD", HandCategory.FLUSH, (14, 9, 7, 4, 2)),
        ("AC 2D 3H 4S 5C KH 9D", HandCategory.STRAIGHT, (5,)),  # Wheel straight
        ("TC JD QH KS AD 2C 3H", HandCategory.STRAIGHT, (14,)),  # Broadway straight
        ("8C 8D 8H AS KD 4C 2S", HandCategory.THREE_OF_A_KIND, (8, 14, 13)),
        ("AC AD KS KH QD QC 2S", HandCategory.TWO_PAIR, (14, 13, 12)),  # 3 pairs -> top 2 + kicker
        ("JC JD AS KH 9C 4D 2S", HandCategory.ONE_PAIR, (11, 14, 13, 9)),
        ("AS KH QD 9C 7S 4D 2C", HandCategory.HIGH_CARD, (14, 13, 12, 9, 7)),
    ]
    for code_str, expected_cat, expected_tb in cases:
        ev = evaluate_hand(_cards(code_str))
        assert ev.category == expected_cat, f"Failed for {code_str}: got {ev}"
        assert ev.tiebreakers == expected_tb, f"Tiebreaker mismatch for {code_str}: {ev.tiebreakers} != {expected_tb}"
        assert len(ev.best_five) == 5


def test_tiebreakers_and_real_ties():
    # Kicker decides one pair
    board = _cards("AC 7D 4H 2S 9C")
    winner, ev0, ev1 = compare_hands(_cards("AH KD") + board, _cards("AS QD") + board)
    assert winner == 0
    assert ev0.category == HandCategory.ONE_PAIR and ev1.category == HandCategory.ONE_PAIR

    # Wheel loses to 6-high straight
    winner, _, _ = compare_hands(_cards("AC 2D") + _cards("3H 4S 5C 9D KD"), _cards("6S 2H") + _cards("3H 4S 5C 9D KD"))
    assert winner == 1

    # Board plays -> real tie!
    board = _cards("AS KS QS JS TS")
    winner, ev0, ev1 = compare_hands(_cards("2C 3D") + board, _cards("7H 8D") + board)
    assert winner == -1
    assert ev0.score_tuple == ev1.score_tuple


def test_exact_equivalence_against_bruteforce_2000_random_hands():
    rng = random.Random(20261123)
    for i in range(2000):
        deck = create_shuffled_deck(rng.randint(0, 10**9))
        seven = deck[:7]
        ev = evaluate_hand(seven)
        bf = _brute_force_5card(seven)
        assert ev.score_tuple == bf, f"Mismatch on hand #{i}: {seven} -> {ev.score_tuple} != {bf}"


def test_explain_hand_comparison_covers_categories_kickers_and_ties():
    # 1. Category superiority (Flush beats Straight)
    w, ev0, ev1 = compare_hands(
        _cards("AH 9H") + _cards("KH 7H 2H 6D 5C"),
        _cards("9S 8C") + _cards("KH 7H 2H 6D 5C"),
    )
    assert w == 0
    msg = explain_hand_comparison(w, ev0, ev1)
    assert "Flush" in msg and "Sequência" in msg and "categoria" in msg.lower()

    # 2. Same category (Pair of 10s), kicker decides (matches specification example: 8 vs 6)
    board = _cards("TD 4C 2S 3H 9D")
    w, ev0, ev1 = compare_hands(_cards("TH 8S") + board, _cards("TC 6H") + board)
    assert w == 0
    msg = explain_hand_comparison(w, ev0, ev1)
    assert "Par de 10" in msg and "kicker" in msg.lower() and "8" in msg and "6" in msg

    # 3. Same category, different pair rank
    board2 = _cards("AC 7D 4H 2S 9C")
    w, ev0, ev1 = compare_hands(_cards("KH 7S") + board2, _cards("QS 4D") + board2)
    assert w == 0
    msg = explain_hand_comparison(w, ev0, ev1)
    assert "Par de 7" in msg and "Par de 4" in msg

    # 4. Two Pair: kicker tiebreaker (both have Aces and Kings, 7 vs 4)
    tp_board = _cards("AC KH KC 2D 3H")
    w, ev0, ev1 = compare_hands(_cards("AH 7D") + tp_board, _cards("AD 4S") + tp_board)
    assert w == 0
    msg = explain_hand_comparison(w, ev0, ev1)
    assert "kicker 7" in msg and "4" in msg

    # 4b. Two Pair: second pair decides (both have Aces, Q pair beats J pair)
    tp2_board = _cards("AC AD 8C 3H 2S")
    w, ev0, ev1 = compare_hands(_cards("QH QD") + tp2_board, _cards("JH JD") + tp2_board)
    assert w == 0
    msg = explain_hand_comparison(w, ev0, ev1)
    assert "segundo par de Q" in msg and "J" in msg

    # 5. Wheel Straight A-5 loses to 6-high Straight
    st_board = _cards("3H 4S 5C 9D KD")
    w, ev0, ev1 = compare_hands(_cards("AC 2D") + st_board, _cards("6S 2H") + st_board)
    assert w == 1
    msg = explain_hand_comparison(w, ev0, ev1)
    assert "até 6" in msg and "A-5" in msg

    # 6. Full House secondary pair tiebreak
    fh_board = _cards("KC KH KD 2C 5S")
    w, ev0, ev1 = compare_hands(_cards("QH QD") + fh_board, _cards("JH JD") + fh_board)
    assert w == 0
    msg = explain_hand_comparison(w, ev0, ev1)
    assert "Full House" in msg and "Q" in msg and "J" in msg

    # 7. Real tie
    tie_board = _cards("TH TD 9S 4C 2H")
    w, ev0, ev1 = compare_hands(_cards("AH KD") + tie_board, _cards("AS KC") + tie_board)
    assert w == -1
    msg = explain_hand_comparison(w, ev0, ev1)
    assert "Empate real" in msg and "Par de 10" in msg and "A, K, 9" in msg


def test_revealed_comparison_identifies_second_pair_and_full_house_pair():
    from arcane_poker.engine.evaluator import hand_comparison_detail

    for winning, losing, metric in (
        ("AH AD 9C 9D KS", "AS AC 8C 8D KH", "higherSecondPair"),
        ("KH KD KS 9C 9D", "KC KS KH 8C 8D", "higherFullHousePair"),
    ):
        winner = evaluate_hand(_cards(winning))
        loser = evaluate_hand(_cards(losing))
        detail = hand_comparison_detail(1, loser, winner)
        assert detail == {
            "kind": "rank",
            "metric": metric,
            "winning_rank": "9",
            "losing_rank": "8",
            "winning_cards": [card.id for card in winner.best_five if card.rank == 9],
            "losing_cards": [card.id for card in loser.best_five if card.rank == 8],
        }
        assert len(detail["winning_cards"]) == len(detail["losing_cards"]) == 2
        assert hand_comparison_detail(-1, winner, winner) == {"kind": "tie"}
