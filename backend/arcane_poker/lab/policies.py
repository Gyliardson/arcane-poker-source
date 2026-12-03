"""Compatible opponent policies for Strategic Lab P01 (strictly information-safe)."""

from __future__ import annotations

import math
import random
from dataclasses import dataclass
from typing import Dict, List, Optional, Sequence, Tuple

from arcane_poker.config.balance import PowerCategory, PowerId
from arcane_poker.engine.actions import Action, ActionType, DecisionType
from arcane_poker.engine.cards import STANDARD_DECK, Card, Suit
from arcane_poker.engine.duel_rules import deal_arcana
from arcane_poker.engine.evaluator import evaluate_partial_cards
from arcane_poker.lab.engine import LabAuthorizedView
from arcane_poker.lab.evaluator_2plus3 import evaluate_lab_hand
from arcane_poker.lab.power_catalog import CATALISADOR, DISSIPACAO, INVESTIDA, MARCA, PACTO, TRANSPOSICAO, power_spec
from arcane_poker.lab.variants import get_power_valid_phase_indices


INTERVENTION_POWERS = frozenset({
    PowerId.ESCOLHA_ARCANA, PowerId.TRANSMUTACAO, PowerId.DESORIENTAR,
    PowerId.ECO_DO_PASSADO, PowerId.REESCREVER_DESTINO,
})


@dataclass(frozen=True)
class StrategicPreferences:
    favored_powers: frozenset[PowerId]
    carry_weight: float = 0.11
    early_pressure: float = 0.0
    reaction_margin: float = 0.0
    setup_bonus: float = 0.0
    adaptation_bonus: float = 0.1


@dataclass(frozen=True)
class CompetenceProfile:
    level: str
    carry_scale: float = 1.0
    lookahead_scale: float = 1.0
    endgame_scale: float = 1.0
    reaction_margin_delta: float = 0.0
    adapt_reserves: bool = True
    adaptation_threshold_delta: float = 0.0
    guardian_bonus_scale: float = 1.0
    decision_jitter: float = 0.04
    action_temperature: Optional[float] = None
    subchoice_temperature: float = 0.0
    investida_future_weight: float = 0.45


COMPETENCE_LEVELS: Tuple[str, ...] = ("iniciante", "tatico", "veterano")

COMPETENCE_PROFILES: Dict[str, CompetenceProfile] = {
    "iniciante": CompetenceProfile(
        level="iniciante",
        carry_scale=0.0,
        lookahead_scale=0.0,
        endgame_scale=0.0,
        reaction_margin_delta=-0.08,
        adapt_reserves=False,
        adaptation_threshold_delta=0.50,
        guardian_bonus_scale=0.85,
        decision_jitter=0.04,
        action_temperature=0.34,
        subchoice_temperature=0.14,
        investida_future_weight=0.0,
    ),
    "tatico": CompetenceProfile(
        level="tatico",
        carry_scale=0.55,
        lookahead_scale=0.55,
        endgame_scale=0.60,
        reaction_margin_delta=-0.02,
        adapt_reserves=True,
        adaptation_threshold_delta=0.15,
        guardian_bonus_scale=0.95,
        decision_jitter=0.04,
        action_temperature=0.14,
        subchoice_temperature=0.04,
        investida_future_weight=0.25,
    ),
    "veterano": CompetenceProfile(
        level="veterano",
    ),
}


def _softmax_select(
    scored: Sequence[Tuple[Action, float]], temperature: float, rng: random.Random
) -> Action:
    positive = [(act, sc) for act, sc in scored if sc > 0.0]
    if not positive:
        return max(scored, key=lambda item: item[1])[0]
    max_s = max(sc for _, sc in positive)
    weights = [math.exp((sc - max_s) / temperature) for _, sc in positive]
    return rng.choices([act for act, _ in positive], weights=weights, k=1)[0]


def _score_visible_cards(
    visible_private: Sequence[Card],
    community: Sequence[Card],
    composition_mode: str,
) -> float:
    ev = evaluate_lab_hand(visible_private, community, composition_mode)
    if ev is not None:
        return ev.normalized_strength
    _, partial = evaluate_partial_cards(list(visible_private) + list(community))
    # Reward pocket pairs / suitedness slightly during 2-community Despertar
    if len(visible_private) >= 2:
        ranks = [c.rank for c in visible_private]
        if len(set(ranks)) < len(ranks):
            partial += 0.08
        if len({c.suit for c in visible_private}) == 1:
            partial += 0.03
    return min(1.0, partial)


class LabRandomPolicy:
    policy_id = "lab_random"
    display_name = "Aleatório Legal (Lab)"

    def select_action(
        self, view: LabAuthorizedView, rng: random.Random, deterministic: bool = False
    ) -> Action:
        if deterministic:
            return view.legal_actions[0]
        return rng.choice(view.legal_actions)


class LabPassivePolicy:
    policy_id = "lab_passive"
    display_name = "Passivo (Sem Poderes)"

    def select_action(
        self, view: LabAuthorizedView, rng: random.Random, deterministic: bool = False
    ) -> Action:
        if view.decision_type == DecisionType.REACTION:
            return Action(ActionType.REACT_PASS)
        if view.decision_type == DecisionType.NORMAL:
            return Action(ActionType.PASS)
        if view.decision_type == DecisionType.INVESTIDA:
            return view.legal_actions[-1]
        return view.legal_actions[0]


class LabHeuristicPolicy:
    """Rule-based heuristic adapted for 2/3 privates, Sealed Card isolation, 2+3 eval, and 4/5 phases.

    Consumes strictly LabAuthorizedView — zero access to closed sealed cards or hidden opponent cards.
    """

    policy_id = "lab_heuristic"
    display_name = "Heurística Arcana"

    def __init__(self, *, avoid_redundant_scry: bool = True, manage_arcana: bool = True, strategic: bool = False,
                 preferences: Optional[StrategicPreferences] = None,
                 competence: Optional[CompetenceProfile] = None) -> None:
        self.avoid_redundant_scry = avoid_redundant_scry
        self.manage_arcana = manage_arcana
        self.strategic = strategic
        self.preferences = preferences
        self.competence = competence or COMPETENCE_PROFILES["veterano"]

    def select_action(
        self, view: LabAuthorizedView, rng: random.Random, deterministic: bool = False
    ) -> Action:
        legal = list(view.legal_actions)
        if len(legal) == 1:
            return legal[0]

        visible_slots: List[Tuple[int, Card]] = [
            (idx, card) for idx, card in enumerate(view.my_hand) if card is not None
        ]
        visible_cards = [card for _, card in visible_slots]
        comp_mode = view.config.composition_mode
        my_strength = _score_visible_cards(visible_cards, view.community, comp_mode)
        _, board_strength = evaluate_partial_cards(view.community)
        hand_gain = my_strength - board_strength
        phases_remaining = max(0, len(view.config.phases) - 1 - view.phase_index)
        recovery = view.config.arcana_recovery if self.manage_arcana else None
        wins_needed = view.config.hands_to_win_match - 1
        must_survive = view.scores[1] == wins_needed or view.hand_number + 1 == view.config.hand_limit
        can_clinch = view.scores[0] == wins_needed
        preferences = self.preferences
        comp = self.competence
        carry_weight = (preferences.carry_weight if preferences is not None else 0.11) * comp.carry_scale
        clinch_weight = (carry_weight * 0.4) if preferences is not None else (0.045 * comp.carry_scale)
        future_weight = 0.0 if must_survive else clinch_weight if can_clinch else carry_weight
        maximum = view.my_max_arcana if preferences is not None else view.config.max_arcana
        concentrate_gain = view.config.concentrate_gain
        if preferences is not None and view.my_concentrate_gain is not None:
            concentrate_gain = view.my_concentrate_gain
        costs = {power.power_id: power.effective_cost for power in view.power_availability}

        def future_balance(balance: int) -> int:
            return deal_arcana(view.config.starting_arcana, maximum, recovery, balance)[0]

        bank = future_balance(view.my_arcana)
        guardian_ability = view.my_guardian_ability if view.my_guardian_ready else None

        if view.decision_type == DecisionType.INVESTIDA:
            assert view.pending_choice_cards and view.pending_choice_target_slot is not None
            scored_inv = [
                (
                    act,
                    _investida_value(
                        view, view.pending_choice_target_slot, view.pending_choice_cards, act.secondary_index,
                        future_weight=comp.investida_future_weight,
                    ),
                )
                for act in reversed(legal)
            ]
            if not deterministic and comp.subchoice_temperature > 0.0:
                return _softmax_select(scored_inv, comp.subchoice_temperature, rng)
            return max(scored_inv, key=lambda item: item[1])[0]

        # 1. Escolha Arcana
        if view.decision_type == DecisionType.ESCOLHA_ARCANA and view.pending_choice_cards:
            scored_esc: List[Tuple[Action, float]] = []
            for act in legal:
                assert act.target_slot is not None and act.secondary_index is not None
                cand = list(visible_cards)
                slot_pos = next((i for i, (s, _) in enumerate(visible_slots) if s == act.target_slot), 0)
                cand[slot_pos] = view.pending_choice_cards[act.secondary_index]
                sc = _score_visible_cards(cand, view.community, comp_mode)
                scored_esc.append((act, sc))
            if not deterministic and comp.subchoice_temperature > 0.0:
                return _softmax_select(scored_esc, comp.subchoice_temperature, rng)
            return max(scored_esc, key=lambda item: item[1])[0]

        # 2. Oraculo
        if view.decision_type == DecisionType.ORACULO and view.pending_choice_cards:
            if len(view.community) < view.config.final_community_count:
                s0 = _score_visible_cards(
                    visible_cards, list(view.community) + [view.pending_choice_cards[0]], comp_mode
                )
                s1 = _score_visible_cards(
                    visible_cards, list(view.community) + [view.pending_choice_cards[1]], comp_mode
                )
                if not deterministic and comp.subchoice_temperature > 0.0:
                    scored_ora = [
                        (act, s0 if act.secondary_index == 0 else s1)
                        for act in legal if act.secondary_index in (0, 1)
                    ]
                    if scored_ora:
                        return _softmax_select(scored_ora, comp.subchoice_temperature, rng)
                want = 0 if s0 >= s1 else 1
                for act in legal:
                    if act.secondary_index == want:
                        return act
            return legal[0]

        # 2b. Transmutacao Precisa Scry Pilot (keep high-synergy top card, else send to bottom)
        if view.decision_type == DecisionType.TRANSMUTACAO_SCRY and view.pending_choice_cards:
            top_card = view.pending_choice_cards[0]
            with_top = _score_visible_cards(visible_cards, list(view.community) + [top_card], comp_mode)
            if not deterministic and comp.subchoice_temperature > 0.0:
                keep_score = max(0.01, with_top)
                bottom_score = max(0.01, my_strength + 0.03)
                scored_scry = [
                    (act, keep_score if act.secondary_index == 0 else bottom_score)
                    for act in legal if act.secondary_index in (0, 1)
                ]
                if scored_scry:
                    return _softmax_select(scored_scry, comp.subchoice_temperature, rng)
            want = 0 if with_top >= my_strength + 0.03 else 1
            for act in legal:
                if act.secondary_index == want:
                    return act
            return legal[0]

        # 3. Defensive Reactions
        if view.decision_type == DecisionType.REACTION:
            react_acts = [a for a in legal if a.type == ActionType.REACT_POWER]
            margin = (preferences.reaction_margin if preferences is not None else 0.0) + comp.reaction_margin_delta
            if react_acts and view.pending_reaction_power == TRANSPOSICAO:
                slot = view.pending_reaction_target_slot
                assert slot is not None and view.pending_requested_suit is not None
                wanted = Card(view.community[slot].rank, Suit.from_code(view.pending_requested_suit))
                projected = _transposition_score(visible_cards, view.community, slot, wanted, comp_mode)
                if my_strength - projected >= (0.035 if must_survive else 0.065) - margin:
                    return min(react_acts, key=lambda act: costs[act.power_id])
                return Action(ActionType.REACT_PASS)
            if react_acts:
                react = react_acts[0]
                if self.strategic:
                    slot = view.pending_reaction_target_slot
                    if react.power_id == PowerId.ESCUDO_ARCANO and slot is not None:
                        without = [card for idx, card in visible_slots if idx != slot]
                        attachment = my_strength - _score_visible_cards(without, view.community, comp_mode)
                        card = view.my_hand[slot]
                        if view.pending_reaction_power == PowerId.DESORIENTAR and card is not None:
                            if attachment > 0.06 - margin or card.rank >= 12:
                                return react
                        elif (view.pending_reaction_power in (PowerId.OLHO_ARCANO, MARCA)
                              and attachment > 0.13 - margin and phases_remaining >= 2):
                            return react
                    elif react.power_id == PowerId.ANCORA and slot is not None:
                        without = [card for idx, card in enumerate(view.community) if idx != slot]
                        if my_strength - _score_visible_cards(visible_cards, without, comp_mode) > 0.08 - margin:
                            return react
                    return Action(ActionType.REACT_PASS)
                if react.power_id == PowerId.ESCUDO_ARCANO:
                    if view.pending_reaction_power == PowerId.DESORIENTAR and hand_gain > 0.04:
                        return react
                    if my_strength >= (0.16 if recovery is not None and must_survive else 0.22):
                        return react
                elif react.power_id == PowerId.ANCORA:
                    if my_strength >= (0.15 if recovery is not None and must_survive else 0.20) and hand_gain > 0.03:
                        return react
            return Action(ActionType.REACT_PASS)

        # 4. Identify weakest & strongest visible slot (never touches closed sealed slot)
        slot_drops: List[Tuple[float, int]] = []
        for idx, card in visible_slots:
            others = [c for s, c in visible_slots if s != idx]
            s_without = _score_visible_cards(others, view.community, comp_mode)
            # Small bonus for high cards if tied
            tie_rank = card.rank / 1000.0
            slot_drops.append((my_strength - s_without + tie_rank, idx))
        slot_drops.sort(key=lambda x: x[0])
        weak_slot = slot_drops[0][1]
        strong_slot = slot_drops[-1][1]

        best_action = Action(ActionType.PASS)
        best_score = 0.06
        scored_actions: List[Tuple[Action, float]] = []

        for act in legal:
            score = 0.0
            if act.type == ActionType.PASS:
                score = 0.14 if my_strength >= 0.28 else 0.05
            elif act.type == ActionType.CONCENTRATE:
                if phases_remaining >= 1 and view.my_arcana <= 3:
                    score = 0.34
                elif phases_remaining >= 2 and view.my_arcana <= 4 and view.config.max_powers_per_hand is None:
                    score = 0.24
                else:
                    score = 0.04
                if recovery is not None:
                    charged = min(maximum, view.my_arcana + concentrate_gain)
                    carry_gain = future_balance(charged) - bank
                    if phases_remaining == 0:
                        score = 0.02 + future_weight * carry_gain
                    elif view.opp_arcana >= 3 and view.my_arcana <= 2:
                        score += 0.07
                    if (view.config.concentrate_mode == "spend_focus" and view.my_focus
                            and not (preferences is not None and view.my_concentrate_preserves_focus)):
                        # Keeping a discount is often worth as much as gaining one crystal.
                        score -= 0.20
                if guardian_ability == "ampulheta" and view.my_arcana <= 2 and view.scores[0] < view.scores[1]:
                    score += 0.16 * comp.guardian_bonus_scale
            elif act.type == ActionType.USE_POWER and act.power_id is not None:
                pid = act.power_id
                eff_pid = view.opp_last_non_mirror_power if pid == PowerId.ESPELHO else pid

                if eff_pid == INVESTIDA and self.strategic:
                    assert act.target_slot is not None
                    expected = _investida_opportunity(view, act.target_slot, my_strength)
                    if expected > 0.02:
                        # Compare early optional improvement with the established scores for a blind
                        # Transmutation or a more expensive Escolha. Budget still matters below.
                        score = 0.28 + min(0.65, expected * 7.5)
                        if view.config.investida_v2:
                            score += 0.12 if view.phase_index == 0 else -0.05
                elif eff_pid == CATALISADOR and self.strategic:
                    eligible = [
                        spec for pid in view.my_equipped_powers if pid != PowerId.ESPELHO
                        and (spec := power_spec(pid, view.config.power_condition)).base_cost >= 2
                        and spec.consumes_phase_action
                        and sum(i > view.phase_index for i in get_power_valid_phase_indices(pid, view.config)) >= 2
                    ]
                    if eligible:
                        score = 0.35 + (0.09 if len(eligible) >= 2 else 0.0)
                        if view.my_focus and all(spec.category == PowerCategory.MANIPULATION for spec in eligible):
                            score -= 0.1
                elif eff_pid == PACTO:
                    if act.target_slot == weak_slot:
                        score = 0.40 if my_strength < 0.23 else 0.04
                        top = next((p.card for p in view.deck_predictions if p.offset_from_top == 0), None)
                        if top is not None:
                            cards = [top if slot == weak_slot else card for slot, card in visible_slots]
                            delta = _score_visible_cards(cards, view.community, comp_mode) - my_strength
                            score += 3 * delta * min(1.0, comp.lookahead_scale)
                elif eff_pid == TRANSPOSICAO:
                    slot = act.target_slot
                    assert slot is not None and act.secondary_index is not None
                    wanted = Card(view.community[slot].rank, Suit(act.secondary_index))
                    own = _transposition_score(visible_cards, view.community, slot, wanted, comp_mode) - my_strength
                    rival_cards = [card for card in view.opp_hand_visible if card is not None]
                    rival = 0.0
                    if len(rival_cards) >= 2:
                        rival = (_transposition_score(rival_cards, view.community, slot, wanted, comp_mode)
                                 - _score_visible_cards(rival_cards, view.community, comp_mode))
                    opportunity = own - 0.65 * comp.lookahead_scale * rival
                    if opportunity > 0.025:
                        certainty = (wanted in visible_cards or wanted in rival_cards
                                     or any(pred.card == wanted for pred in view.deck_predictions))
                        score = 0.19 + min(0.72, opportunity * 4) + 0.10 * comp.lookahead_scale * certainty
                elif eff_pid == MARCA:
                    sources = {PowerId.TRANSMUTACAO, PowerId.ESCOLHA_ARCANA, PowerId.ECO_DO_PASSADO, INVESTIDA, PACTO}
                    prepares_attack = PowerId.DESORIENTAR in view.my_equipped_powers and view.my_arcana >= 3
                    if phases_remaining >= 2 and (prepares_attack or sources.intersection(view.opp_known_powers)):
                        score = 0.26 + 0.12 * prepares_attack
                        if act.target_slot is not None and view.opp_hand_visible[act.target_slot] is not None:
                            score -= 0.05
                elif eff_pid == DISSIPACAO and view.effects is not None and act.target_slot is not None:
                    effect = view.effects[act.target_slot]
                    power = PowerId(effect["power_id"])
                    slot = effect["target_slot"]
                    if not effect["owner_is_me"] and phases_remaining:
                        if power == CATALISADOR:
                            score = 0.17 + 0.18 * view.opp_catalyst_charges
                        elif power == MARCA and slot == weak_slot and set(view.my_equipped_powers) & INTERVENTION_POWERS:
                            score = 0.37
                        elif power == PowerId.ESCUDO_ARCANO and set(view.my_equipped_powers) & {PowerId.DESORIENTAR, TRANSPOSICAO}:
                            score = 0.30
                        elif power == PowerId.ANCORA and set(view.my_equipped_powers) & {PowerId.REESCREVER_DESTINO, TRANSPOSICAO}:
                            score = 0.29
                        if guardian_ability == "tear":
                            score += 0.16 * comp.guardian_bonus_scale
                elif eff_pid in (PowerId.PRESSAGIO, PowerId.OLHO_ARCANO):
                    score = 0.64 if (phases_remaining >= 1 and view.my_focus == 0) else 0.22
                    if eff_pid == PowerId.PRESSAGIO and view.config.is_hybrid and self.avoid_redundant_scry:
                        knows_top = any(pred.offset_from_top == 0 for pred in view.deck_predictions)
                        if knows_top and view.my_focus >= view.config.focus_max:
                            score = -1.0
                    if self.strategic and view.config.uses_grimoire and eff_pid == PowerId.OLHO_ARCANO:
                        follow = {PowerId.DESORIENTAR, PowerId.REESCREVER_DESTINO, TRANSPOSICAO}
                        score -= 0.13 if not follow.intersection(view.my_equipped_powers) else 0.0
                        if act.target_slot == 2 and view.phase_index == 2:
                            score += 0.07
                    if recovery is not None and eff_pid == PowerId.PRESSAGIO and phases_remaining == 0:
                        remaining = view.my_arcana - costs[pid]
                        can_follow = any(
                            p.available
                            and (p.copied_power_id or p.power_id) in INTERVENTION_POWERS
                            and remaining >= max(
                                view.config.min_power_cost,
                                p.effective_cost - (
                                    view.config.focus_discount
                                    if view.my_focus == 0 and power_spec(p.power_id, view.config.power_condition).category == PowerCategory.MANIPULATION
                                    else 0
                                ),
                            )
                            for p in view.power_availability
                        )
                        if not can_follow:
                            score = -1.0
                elif eff_pid == PowerId.ORACULO:
                    score = 0.42 if phases_remaining >= 1 else 0.20
                    if self.strategic:
                        known = len(view.deck_predictions)
                        score += 0.06 * (3 - costs[pid]) - 0.15 * known
                elif eff_pid == PowerId.ESCOLHA_ARCANA:
                    score = (0.76 if my_strength < 0.25 else 0.22) + (0.12 if view.my_focus > 0 else 0.0)
                elif eff_pid == PowerId.TRANSMUTACAO:
                    if act.target_slot == weak_slot:
                        score = (0.64 if my_strength < 0.20 else 0.14) + (0.10 if view.my_focus > 0 else 0.0)
                        for pred in view.deck_predictions:
                            if pred.offset_from_top == 0:
                                test_cards = [
                                    pred.card if s == weak_slot else c for s, c in visible_slots
                                ]
                                delta = _score_visible_cards(test_cards, view.community, comp_mode) - my_strength
                                informed = 0.92 if delta > 0.04 else -0.4
                                blend = min(1.0, comp.lookahead_scale)
                                score = score + (informed - score) * blend
                    else:
                        score = -0.3
                elif eff_pid == PowerId.ECO_DO_PASSADO:
                    assert act.target_slot is not None and act.secondary_index is not None
                    test_cards = [
                        view.my_discarded_private[act.secondary_index] if s == act.target_slot else c
                        for s, c in visible_slots
                    ]
                    delta = _score_visible_cards(test_cards, view.community, comp_mode) - my_strength
                    score = 0.85 if delta > 0.04 else -0.4
                elif eff_pid == PowerId.REESCREVER_DESTINO:
                    assert act.target_slot is not None
                    if my_strength < 0.20:
                        comm_card = view.community[act.target_slot]
                        helps = any(c.rank == comm_card.rank or c.suit == comm_card.suit for c in visible_cards)
                        score = 0.56 if not helps else 0.10
                    else:
                        score = -0.2
                    if self.strategic and view.config.uses_grimoire:
                        top = next((pred.card for pred in view.deck_predictions if pred.offset_from_top == 0), None)
                        if top is not None:
                            board = [top if i == act.target_slot else card for i, card in enumerate(view.community)]
                            gain = _score_visible_cards(visible_cards, board, comp_mode) - my_strength
                            informed = 0.35 + min(0.65, 5 * gain) if gain > 0.025 else -0.25
                            blend = min(1.0, comp.lookahead_scale)
                            score = score + (informed - score) * blend
                elif eff_pid == PowerId.DESORIENTAR:
                    if act.target_slot is not None and view.opp_hand_visible[act.target_slot] is not None:
                        rev = view.opp_hand_visible[act.target_slot]
                        assert rev is not None
                        score = 0.72 if rev.rank >= 11 else 0.15
                    else:
                        score = 0.48 if phases_remaining == 0 else 0.28
                elif eff_pid == PowerId.SILENCIO:
                    cap = view.config.max_powers_per_hand
                    opp_has_cap = cap is None or view.opp_powers_used < cap
                    score = 0.52 if (view.opp_arcana >= 2 and opp_has_cap) else 0.12
                    if preferences is not None and phases_remaining == 0 and view.opp_acted_this_phase:
                        score = 0.0
                elif eff_pid == PowerId.ESCUDO_ARCANO:
                    score = 0.36 if (act.target_slot == strong_slot and my_strength >= 0.22) else 0.05
                    if self.strategic:
                        threats = (PowerId.DESORIENTAR, PowerId.OLHO_ARCANO)
                        if view.effects is not None:
                            threats += (MARCA, TRANSPOSICAO)
                        score *= min(1.0, _ward_threat(view, threats) * comp.lookahead_scale)
                elif eff_pid == PowerId.ANCORA:
                    if act.target_slot is not None and my_strength >= 0.22:
                        comm_card = view.community[act.target_slot]
                        helps = any(c.rank == comm_card.rank or c.suit == comm_card.suit for c in visible_cards)
                        score = 0.44 if helps else 0.02
                    else:
                        score = 0.02
                    if self.strategic:
                        threats = (PowerId.REESCREVER_DESTINO, TRANSPOSICAO) if view.effects is not None else (PowerId.REESCREVER_DESTINO,)
                        score *= min(1.0, _ward_threat(view, threats) * comp.lookahead_scale)

                if preferences is not None and score > 0.15:
                    if eff_pid in preferences.favored_powers:
                        score += min(0.14, score * 0.30)
                    if eff_pid in INTERVENTION_POWERS or eff_pid in (INVESTIDA, PACTO, TRANSPOSICAO):
                        if view.phase_index <= 1 and my_strength < 0.26:
                            score += preferences.early_pressure
                    elif eff_pid in (CATALISADOR, MARCA, PowerId.ORACULO, PowerId.PRESSAGIO):
                        if phases_remaining >= 2:
                            score += preferences.setup_bonus
                    if guardian_ability == "bastiao" and eff_pid in (PowerId.ESCUDO_ARCANO, PowerId.ANCORA):
                        score += 0.18 * comp.guardian_bonus_scale
                    if ((guardian_ability == "sacrificio" and eff_pid == PACTO)
                            or (guardian_ability == "fenda" and eff_pid == TRANSPOSICAO)):
                        score += 0.12 * comp.guardian_bonus_scale

                if recovery is not None and score > 0:
                    cost = costs[pid]
                    lost_next_hand = bank - future_balance(view.my_arcana - cost)
                    score -= future_weight * lost_next_hand
                    if (eff_pid in INTERVENTION_POWERS or eff_pid in (INVESTIDA, TRANSPOSICAO)) and (must_survive or can_clinch):
                        score += 0.11 * comp.endgame_scale

            scored_actions.append((act, score))
            if not deterministic and comp.action_temperature is None:
                score += rng.uniform(-comp.decision_jitter, comp.decision_jitter)

            if score > best_score:
                best_score = score
                best_action = act

        if not deterministic and comp.action_temperature is not None:
            return _softmax_select(scored_actions, comp.action_temperature, rng)
        return best_action



def _transposition_score(private: Sequence[Card], community: Sequence[Card], slot: int,
                         wanted: Card, composition: str) -> float:
    old = community[slot]
    cards = [old if card == wanted else card for card in private]
    board = [wanted if i == slot else card for i, card in enumerate(community)]
    return _score_visible_cards(cards, board, composition)


def _ward_threat(view: LabAuthorizedView, attacks: tuple[PowerId, ...]) -> float:
    if view.opp_silenced or (view.opp_acted_this_phase and view.phase_index == len(view.config.phases) - 1):
        return 0.0
    plausible = False
    for attack in attacks:
        spec = power_spec(attack, view.config.power_condition)
        future = any(
            phase > view.phase_index or (phase == view.phase_index and not view.opp_acted_this_phase)
            for phase in get_power_valid_phase_indices(attack, view.config)
        )
        if not future or view.opp_arcana + bool(view.opp_catalyst_charges) < spec.base_cost:
            continue
        if attack in view.opp_known_powers:
            return 1.0
        # A previously observed Mirror may copy the last attack this player announced.
        plausible |= PowerId.ESPELHO in view.opp_known_powers and attack in view.my_used_powers
    return 0.45 if plausible else 0.0


def _investida_value(view: LabAuthorizedView, slot: int, options: tuple[Card, Card], index: Optional[int],
                     future_weight: float = 0.45) -> float:
    cards = [card for card in view.my_hand if card is not None]
    if index in (0, 1):
        cards[slot] = options[index]
        next_cards = (options[1 - index],)
    else:
        next_cards = options[:1] if view.opp_acted_this_phase else options
    # Rival play may consume the top. Compare the current configuration and its
    # synergy with the cards we have actually seen, under a shared Revealing board.
    immediate = _score_visible_cards(cards, view.community, view.config.composition_mode)
    future = sum(
        _score_visible_cards(cards, (*view.community, card), view.config.composition_mode)
        for card in next_cards
    ) / len(next_cards)
    return (1.0 - future_weight) * immediate + future_weight * future


def _investida_opportunity(view: LabAuthorizedView, slot: int, strength: float) -> float:
    known = {pred.offset_from_top: pred.card for pred in view.deck_predictions}
    excluded = {
        *view.my_hand, *view.opp_hand_visible, *view.community, *view.my_discarded_private,
        *view.public_discard, *known.values(),
    }
    def improvement(candidate: Card) -> float:
        cards = [candidate if i == slot else card for i, card in enumerate(view.my_hand) if card is not None]
        gain = _score_visible_cards(cards, view.community, view.config.composition_mode) - strength
        return gain if view.config.investida_v2 else max(0.0, gain)

    known_pair = [improvement(known[offset]) for offset in (0, 1) if offset in known]
    if len(known_pair) == 2:
        return max(known_pair)
    replacements = [improvement(candidate) for candidate in STANDARD_DECK if candidate not in excluded]
    if known_pair:
        return sum(max(known_pair[0], gain) for gain in replacements) / max(1, len(replacements))
    n = len(replacements)
    # E[max(X,Y)] of two distinct possibilities under an uninformed prior.
    return sum(index * gain for index, gain in enumerate(sorted(replacements))) * 2 / max(1, n * (n - 1))


class LabStrategicPolicy(LabHeuristicPolicy):
    policy_id = "lab_strategic"
    display_name = "Heurística P03.2A"

    def __init__(self, preferences: Optional[StrategicPreferences] = None, *,
                 competence: Optional[CompetenceProfile] = None) -> None:
        super().__init__(strategic=True, preferences=preferences, competence=competence)

LAB_POLICIES: Dict[str, object] = {
    "heuristic": LabHeuristicPolicy(),
    "strategic": LabStrategicPolicy(),
    "random": LabRandomPolicy(),
    "passive": LabPassivePolicy(),
}


def get_lab_policy(policy_id: str) -> LabHeuristicPolicy | LabRandomPolicy | LabPassivePolicy:
    if policy_id not in LAB_POLICIES:
        raise ValueError(f"Política experimental desconhecida: {policy_id}")
    return LAB_POLICIES[policy_id]  # type: ignore[return-value]


def choose_grimoire_reserve(view: LabAuthorizedView, policy: LabHeuristicPolicy | LabRandomPolicy | LabPassivePolicy,
                            rng: random.Random) -> Optional[PowerId]:
    formation = view.grimoire
    if not formation or not formation["can_swap"] or isinstance(policy, LabPassivePolicy):
        return None
    active = tuple(PowerId(power) for power in formation["formation"][:4])
    reserves = tuple(PowerId(power) for power in formation["formation"][4:])
    if isinstance(policy, LabRandomPolicy):
        return rng.choice((None, *reserves))

    comp = getattr(policy, "competence", COMPETENCE_PROFILES["veterano"])
    if not comp.adapt_reserves:
        return None
    private_attacks = {PowerId.OLHO_ARCANO, PowerId.DESORIENTAR, MARCA, TRANSPOSICAO}
    history = set(view.opp_known_powers)
    next_arcana, _ = deal_arcana(view.config.starting_arcana, view.config.max_arcana,
                                 view.config.arcana_recovery, view.my_arcana)
    core = set(active[:3])
    intervention = INTERVENTION_POWERS | {INVESTIDA, PACTO, TRANSPOSICAO}
    needs_intervention = not (core & intervention)
    decisive = max(view.scores) == view.config.hands_to_win_match - 1
    arcana_weight = 0.12 + 0.10 * (view.config.max_arcana - next_arcana)

    def value(power: PowerId) -> float:
        spec = power_spec(power, view.config.power_condition)
        score = -arcana_weight * spec.base_cost
        if power == PowerId.ESCUDO_ARCANO:
            score += (0.85 if history & private_attacks else -0.35) * comp.lookahead_scale
        if power == PowerId.ANCORA:
            score += (0.85 if history & {PowerId.REESCREVER_DESTINO, TRANSPOSICAO} else -0.35) * comp.lookahead_scale
        if power in intervention:
            score += 0.5 * needs_intervention + 0.2 * decisive
        if power == CATALISADOR:
            score += 0.2 * sum(power_spec(p, view.config.power_condition).base_cost >= 2 for p in core)
        if power == DISSIPACAO:
            score += (0.45 if history & {PowerId.ANCORA, PowerId.ESCUDO_ARCANO, MARCA, CATALISADOR} else -0.25) * comp.lookahead_scale
        if power == MARCA:
            score += (0.25 if history & intervention else -0.2) * comp.lookahead_scale
        if policy.preferences is not None and power in policy.preferences.favored_powers:
            score += policy.preferences.adaptation_bonus
        return score

    candidate = max(reserves, key=value)
    base_threshold = 0.10 if view.grimoire.get("adaptation_min_hands", 1) == 1 else 0.15
    threshold = max(0.04, base_threshold + comp.adaptation_threshold_delta)
    return candidate if value(candidate) > value(active[3]) + threshold else None


def describe_lab_policy(policy: LabHeuristicPolicy | LabRandomPolicy | LabPassivePolicy) -> dict:
    kind = "random_baseline" if policy.policy_id in ("lab_random", "lab_passive") else "heuristic_fallback"
    return {
        "policy_id": policy.policy_id,
        "policy_kind": kind,
        "display_name": policy.display_name,
        "is_trained_ml": False,
        "archetype": "experimental",
        "algorithm": "Política do Laboratório Estratégico",
        "total_episodes": 0,
        "total_env_steps": 0,
        "vs_random_win_rate": None,
        "vs_heuristic_win_rate": None,
    }
