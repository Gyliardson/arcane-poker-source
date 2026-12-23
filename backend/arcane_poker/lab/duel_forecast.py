"""Bounded counterfactuals drawn only from a duelist's authorized information set."""

import random
from dataclasses import dataclass, replace
from functools import lru_cache
from itertools import combinations

from arcane_poker.config.balance import PowerId as P
from arcane_poker.engine.actions import Action
from arcane_poker.engine.actions import ActionType as A
from arcane_poker.engine.actions import DecisionType as D
from arcane_poker.engine.cards import STANDARD_DECK, Card, Suit
from arcane_poker.engine.evaluator import evaluate_hand
from arcane_poker.lab.engine import LabAuthorizedView
from arcane_poker.lab.evaluator_2plus3 import evaluate_lab_hand
from arcane_poker.lab.policies import _score_visible_cards
from arcane_poker.lab.power_catalog import INVESTIDA, PACTO, TRANSPOSICAO

CARD_EFFECTS = frozenset({
    INVESTIDA, PACTO, TRANSPOSICAO, P.TRANSMUTACAO, P.ESCOLHA_ARCANA,
    P.ORACULO, P.REESCREVER_DESTINO, P.DESORIENTAR, P.ECO_DO_PASSADO,
})


@dataclass(frozen=True)
class PossibleDeal:
    own: tuple[Card, ...]
    rival: tuple[Card, ...]
    board: tuple[Card, ...]
    deck: tuple[Card, ...]


def replace_card(cards: tuple[Card, ...], slot: int, card: Card) -> tuple[Card, ...]:
    return (*cards[:slot], card, *cards[slot + 1:])


def possible_deals(view: LabAuthorizedView, rng: random.Random, size: int, *, adaptive: bool = False) -> tuple[PossibleDeal, ...]:
    known_deck = {p.offset_from_top: p.card for p in view.deck_predictions}
    choice = view.pending_choice_cards or ()
    if view.decision_type in (D.ORACULO, D.INVESTIDA, D.TRANSMUTACAO_SCRY):
        known_deck.update(enumerate(choice))
    excluded = {
        *view.my_hand, *view.opp_hand_visible, *view.community, *view.my_discarded_private,
        *view.known_opponent_discards, *view.public_discard, *known_deck.values(), *choice,
    }
    pool = [card for card in STANDARD_DECK if card not in excluded]
    deliberate_slots = {}
    if adaptive:
        for entry in reversed(view.public_log):
            if entry.hand_number != view.hand_number:
                break
            slot = entry.target_slot
            if (entry.event_type != "power_resolved" or slot is None or slot >= len(view.opp_hand_visible)
                    or view.opp_hand_visible[slot] is not None):
                continue
            if entry.actor_id == 1 - view.viewer_id and entry.effective_power_id in (
                INVESTIDA, P.ESCOLHA_ARCANA, P.TRANSMUTACAO, PACTO, P.ECO_DO_PASSADO,
            ):
                deliberate_slots.setdefault(slot, entry.effective_power_id in {INVESTIDA, P.ESCOLHA_ARCANA})
            elif entry.actor_id == view.viewer_id and entry.effective_power_id == P.DESORIENTAR:
                deliberate_slots.setdefault(slot, False)
    deals = []
    for _ in range(size):
        remaining = iter(rng.sample(pool, len(pool)))
        own = tuple(card if card is not None else next(remaining) for card in view.my_hand)
        rival = tuple(card if card is not None else next(remaining) for card in view.opp_hand_visible)
        reservoir = []
        for slot, selected in deliberate_slots.items():
            if not selected or rng.random() >= 0.65:
                continue
            alternative = next(remaining, None)
            if alternative is None:
                break
            other = replace_card(rival, slot, alternative)
            visible_slots = tuple(i for i in range(len(rival)) if i not in view.opp_sealed_slots)
            suggested = tuple(other[i] for i in visible_slots)
            initial = tuple(rival[i] for i in visible_slots)
            mode = view.config.composition_mode
            if _score_visible_cards(suggested, view.community, mode) > _score_visible_cards(initial, view.community, mode):
                reservoir.append(rival[slot])
                rival = other
            else:
                reservoir.append(alternative)
        if reservoir:
            reservoir.extend(remaining)
            rng.shuffle(reservoir)
            remaining = iter(reservoir)
        # Unknown discards are among the unassigned faces. Drawing a prefix of the
        # shuffled remainder leaves exactly that many faces out of the deck.
        deck = tuple(known_deck[i] if i in known_deck else next(remaining)
                     for i in range(view.deck_remaining_count))
        deals.append(PossibleDeal(own, rival, view.community, deck))
    return tuple(deals)


@lru_cache(maxsize=8192)
def _five_rank(ranks: tuple[int, ...], flush: bool) -> tuple[int, ...]:
    # For five cards the rank multiset and flush flag determine all tiebreakers.
    # Canonical cards keep the result in the authoritative evaluator. This cache
    # stores scores of possible hands and contains no match or player data.
    return evaluate_hand(tuple(Card(rank, Suit(0 if flush else i % 4)) for i, rank in enumerate(ranks))).score_tuple


class DuelForecast:
    def __init__(self, view: LabAuthorizedView, rng: random.Random, samples: int, horizon: int, *, adaptive: bool = False):
        self.view = view
        self.deals = possible_deals(view, rng, samples, adaptive=adaptive)
        self.horizon = min(view.config.final_community_count, max(len(view.community), horizon))

        # Cache the combinations by compact card ID. The ordering agrees with
        # Card's rank and suit ordering, without hashing five objects per lookup.
        @lru_cache(maxsize=4096)
        def rank(cards: tuple[int, ...]):
            ranks = tuple(sorted(card // 4 + 2 for card in cards))
            first, second, third, fourth, fifth = cards
            flush = first % 4 == second % 4 == third % 4 == fourth % 4 == fifth % 4
            return _five_rank(ranks, flush)

        @lru_cache(maxsize=2048)
        def pair_strength(pair, board):
            return max(rank((*pair, *triple)) for triple in combinations(board, 3))

        @lru_cache(maxsize=2048)
        def strength(private, board):
            if view.config.composition_mode == "exact_2_plus_3":
                return max(pair_strength(pair, board) for pair in combinations(private, 2))
            evaluated = evaluate_lab_hand(
                tuple(STANDARD_DECK[card] for card in private),
                tuple(STANDARD_DECK[card] for card in board),
                view.config.composition_mode,
            )
            return evaluated.score_tuple

        self.strength = strength
        self.visible_strength = lru_cache(maxsize=1024)(_score_visible_cards)
        self.baseline = tuple(self._outcome(deal) for deal in self.deals)
        self.shifted_baselines = {}

    def _outcome(self, deal: PossibleDeal, skip: int = 0) -> float:
        board = deal.board + deal.deck[skip:skip + self.horizon - len(deal.board)]
        if len(board) < 3:
            return 0.5
        if self.view.config.composition_mode != "exact_2_plus_3":
            if len(board) + len(deal.own) < 5 or len(board) + len(deal.rival) < 5:
                return 0.5
        board_ids = tuple(sorted(card.id for card in board))
        own = self.strength(tuple(sorted(card.id for card in deal.own)), board_ids)
        rival = self.strength(tuple(sorted(card.id for card in deal.rival)), board_ids)
        equity = 1.0 if own > rival else 0.0 if own < rival else 0.5
        # A small rank margin breaks ties in the sampled win rate. The engine's
        # full kicker comparison still determines the actual sampled result.
        return 0.84 * equity + 0.16 * (0.5 + (own[0] - rival[0]) / 18)

    def _transpose(self, deal: PossibleDeal, slot: int, suit: int) -> PossibleDeal:
        old = deal.board[slot]
        wanted = Card(old.rank, Suit(suit))
        for side, cards, reserved in (
            ("own", deal.own, self.view.my_sealed_slots),
            ("rival", deal.rival, (*self.view.opp_sealed_slots, *self.view.opp_shielded_slots)),
            ("deck", deal.deck, ()),
        ):
            if wanted in cards and (index := cards.index(wanted)) not in reserved:
                return replace(deal, board=replace_card(deal.board, slot, wanted),
                               **{side: replace_card(cards, index, old)})
        return deal

    def _visible_replacement(self, cards: tuple[Card, ...], slots: tuple[int, ...]):
        # Before actually opening a choice, the continuation sees only the cards
        # it would have inspected. Sampled rival faces and future board stay out.
        own = tuple(card for card in self.view.my_hand if card is not None)
        visible_slots = tuple(i for i, card in enumerate(self.view.my_hand) if card is not None)
        return max(
            ((slot, index) for slot in slots for index in range(len(cards))),
            key=lambda pair: self.visible_strength(
                replace_card(own, visible_slots.index(pair[0]), cards[pair[1]]),
                self.view.community, self.view.config.composition_mode,
            ),
        )

    def _project(self, deal: PossibleDeal, action: Action, power: P | None) -> PossibleDeal:
        slot = action.target_slot
        index = action.secondary_index
        if action.type == A.CHOOSE_ESCOLHA_ARCANA:
            return replace(deal, own=replace_card(deal.own, slot, self.view.pending_choice_cards[index]))
        if action.type == A.CHOOSE_INVESTIDA:
            if index == 2:
                return deal
            return replace(deal, own=replace_card(deal.own, self.view.pending_choice_target_slot, deal.deck[index]),
                           deck=deal.deck[:index] + deal.deck[index + 1:])
        if action.type == A.CHOOSE_ORACULO_ORDER:
            return replace(deal, deck=(deal.deck[1], deal.deck[0], *deal.deck[2:])) if index else deal
        if action.type == A.CHOOSE_TRANSMUTACAO_SCRY:
            return replace(deal, deck=(*deal.deck[1:], deal.deck[0])) if index else deal

        if power in (P.TRANSMUTACAO, PACTO):
            return replace(deal, own=replace_card(deal.own, slot, deal.deck[0]), deck=deal.deck[1:])
        if power == P.DESORIENTAR:
            return replace(deal, rival=replace_card(deal.rival, slot, deal.deck[0]), deck=deal.deck[1:])
        if power == P.REESCREVER_DESTINO:
            return replace(deal, board=replace_card(deal.board, slot, deal.deck[0]), deck=deal.deck[1:])
        if power == P.ECO_DO_PASSADO:
            return replace(deal, own=replace_card(deal.own, slot, self.view.my_discarded_private[index]))
        if power == TRANSPOSICAO:
            return self._transpose(deal, slot, index)
        if power == INVESTIDA:
            _, chosen = self._visible_replacement(deal.deck[:2], (slot,))
            if not self.view.config.investida_v2:
                old = tuple(card for card in self.view.my_hand if card is not None)
                position = sum(card is not None for card in self.view.my_hand[:slot])
                mode = self.view.config.composition_mode
                if self.visible_strength(replace_card(old, position, deal.deck[chosen]), deal.board, mode) <= (
                    self.visible_strength(old, deal.board, mode)
                ):
                    return deal
            return replace(deal, own=replace_card(deal.own, slot, deal.deck[chosen]),
                           deck=deal.deck[:chosen] + deal.deck[chosen + 1:])
        if power == P.ORACULO:
            own = tuple(card for card in self.view.my_hand if card is not None)
            mode = self.view.config.composition_mode
            top, second = deal.deck[:2]
            if self.visible_strength(own, (*deal.board, second), mode) > self.visible_strength(own, (*deal.board, top), mode):
                return replace(deal, deck=(second, top, *deal.deck[2:]))
        if power == P.ESCOLHA_ARCANA:
            slots = tuple(i for i, card in enumerate(self.view.my_hand) if card is not None)
            slot, chosen = self._visible_replacement(deal.deck[:2], slots)
            return replace(deal, own=replace_card(deal.own, slot, deal.deck[chosen]), deck=deal.deck[2:])
        return deal

    def improvement(self, action: Action, power: P | None = None, *, reaction: bool = False) -> float:
        changes = self.differences(action, power, reaction=reaction)
        return sum(changes) / len(changes)

    def differences(self, action: Action, power: P | None = None, *, reaction: bool = False) -> tuple[float, ...]:
        changes = []
        known_offsets = {pred.offset_from_top for pred in self.view.deck_predictions}
        blind_single_draw = (power in {PACTO, P.TRANSMUTACAO, P.DESORIENTAR, P.REESCREVER_DESTINO}
                             and not known_offsets)
        blind_choice_draw = power == P.ESCOLHA_ARCANA and not known_offsets
        # Deck manipulation can precede an opposing draw instead of a community
        # reveal. Blend that continuation in when the rival still has priority.
        may_draw = (not self.view.opp_acted_this_phase and not self.view.opp_silenced
                    and self.view.opp_powers_used < (self.view.config.max_powers_per_hand or 99)
                    and self.view.opp_arcana >= 1
                    and bool(CARD_EFFECTS.intersection(self.view.opp_known_powers)))
        deck_choice = action.type in (A.CHOOSE_ORACULO_ORDER, A.CHOOSE_TRANSMUTACAO_SCRY, A.CHOOSE_INVESTIDA)
        skip = 1 if blind_single_draw else 2 if blind_choice_draw else 0
        if skip and skip not in self.shifted_baselines:
            self.shifted_baselines[skip] = tuple(self._outcome(deal, skip) for deal in self.deals)
        # With an exchangeable deck, compare the branches on shared future
        # cards. Known offsets retain their physical positions.
        baselines = self.shifted_baselines[skip] if skip else self.baseline
        for deal, baseline in zip(self.deals, baselines, strict=True):
            if reaction and power == P.DESORIENTAR:
                changed = replace(deal, own=replace_card(deal.own, action.target_slot, deal.deck[0]), deck=deal.deck[1:])
            else:
                changed = self._project(deal, action, power)
            if changed == deal:
                changes.append(0.0)
                continue
            delta = self._outcome(changed) - baseline
            if may_draw and deck_choice and len(changed.deck) > self.horizon - len(changed.board):
                delta = 0.7 * delta + 0.3 * (self._outcome(changed, 1) - self._outcome(deal, 1))
            changes.append(delta)
        return tuple(changes)
