"""Diagnostic baseline and fallback policies (Random & Heuristic).

Explicitly tagged as non-ML baselines/fallbacks — NEVER represented as trained models.
"""

from __future__ import annotations

import random
from abc import ABC, abstractmethod
from typing import List, Optional, Sequence, Tuple

from arcane_poker.config.balance import ALL_POWER_IDS, ARCHETYPE_CONFIGS, ArchetypeId, Phase, PowerId
from arcane_poker.engine.actions import Action, ActionType, DecisionType
from arcane_poker.engine.evaluator import HandCategory, evaluate_hand, evaluate_partial_cards
from arcane_poker.engine.observation import AuthorizedPlayerView


def sample_loadout(
    rng: random.Random,
    power_pool: Sequence[PowerId] = ALL_POWER_IDS,
    archetype: Optional[ArchetypeId] = None,
) -> Tuple[PowerId, PowerId, PowerId]:
    if archetype is not None:
        cfg = ARCHETYPE_CONFIGS[archetype]
        sigs = [p for p in cfg.signature_powers if p in power_pool]
        secs = [p for p in cfg.secondary_powers if p in power_pool]
        rng.shuffle(sigs)
        rng.shuffle(secs)
        chosen: List[PowerId] = sigs[:2]
        rem = [p for p in sigs[2:] + secs if p not in chosen]
        if rem:
            chosen.append(rng.choice(rem))
        while len(chosen) < 3:
            cands = [p for p in power_pool if p not in chosen]
            chosen.append(rng.choice(cands))
        return (chosen[0], chosen[1], chosen[2])
    picked = rng.sample(list(power_pool), 3)
    return (picked[0], picked[1], picked[2])


class PolicyBase(ABC):
    policy_id: str
    policy_kind: str  # "trained_rl" | "heuristic_fallback" | "random_baseline"
    display_name: str

    @abstractmethod
    def select_action(
        self,
        view: AuthorizedPlayerView,
        rng: random.Random,
        deterministic: bool = False,
        opponent_behavior_vec: Optional[Sequence[float]] = None,
    ) -> Action:
        raise NotImplementedError


class RandomPolicy(PolicyBase):
    """Uniform random legal-action baseline for ML benchmarking."""

    policy_id = "baseline_random"
    policy_kind = "random_baseline"
    display_name = "Baseline Aleatório (Diagnóstico)"

    def select_action(
        self,
        view: AuthorizedPlayerView,
        rng: random.Random,
        deterministic: bool = False,
        opponent_behavior_vec: Optional[Sequence[float]] = None,
    ) -> Action:
        if deterministic:
            return view.legal_actions[0]
        return rng.choice(view.legal_actions)


class HeuristicPolicy(PolicyBase):
    """Rule-based diagnostic baseline and honest fallback using ONLY AuthorizedPlayerView."""

    policy_id = "fallback_heuristic"
    policy_kind = "heuristic_fallback"
    display_name = "Heurística de Referência (Fallback)"

    def select_action(
        self,
        view: AuthorizedPlayerView,
        rng: random.Random,
        deterministic: bool = False,
        opponent_behavior_vec: Optional[Sequence[float]] = None,
    ) -> Action:
        legal = list(view.legal_actions)
        if len(legal) == 1:
            return legal[0]

        my_strength = view.my_current_eval.normalized_strength if view.my_current_eval else 0.0
        _, board_strength = evaluate_partial_cards(view.community)
        hand_gain = my_strength - board_strength

        # 1. Pending choice: Escolha Arcana — pick exact highest legal resulting hand!
        if view.decision_type == DecisionType.ESCOLHA_ARCANA and view.pending_choice_cards:
            best_act = legal[0]
            best_val = -1.0
            for act in legal:
                assert act.target_slot is not None and act.secondary_index is not None
                cand_hand = list(view.my_hand)
                cand_hand[act.target_slot] = view.pending_choice_cards[act.secondary_index]
                sc = evaluate_hand(cand_hand + list(view.community)).normalized_strength
                if sc > best_val:
                    best_val = sc
                    best_act = act
            return best_act

        # 2. Pending choice: Oráculo — put the card that helps us most on top (or hurts if strong)
        if view.decision_type == DecisionType.ORACULO and view.pending_choice_cards:
            if len(view.community) < 5:
                s0 = evaluate_hand(list(view.my_hand) + list(view.community) + [view.pending_choice_cards[0]]).normalized_strength
                s1 = evaluate_hand(list(view.my_hand) + list(view.community) + [view.pending_choice_cards[1]]).normalized_strength
                want = 0 if s0 >= s1 else 1
                for act in legal:
                    if act.secondary_index == want:
                        return act
            return legal[0]

        # 3. Defensive Reactions: react if protecting a valuable card / strong hand!
        if view.decision_type == DecisionType.REACTION:
            react_acts = [a for a in legal if a.type == ActionType.REACT_POWER]
            if react_acts:
                react = react_acts[0]
                if react.power_id == PowerId.ESCUDO_ARCANO:
                    # Block Desorientar when our hand is above board, or block Olho on strong hand
                    if view.pending_reaction_power == PowerId.DESORIENTAR and hand_gain > 0.05:
                        return react
                    if my_strength >= 0.22:
                        return react
                elif react.power_id == PowerId.ANCORA:
                    if my_strength >= 0.20 and hand_gain > 0.04:
                        return react
            return Action(ActionType.REACT_PASS)

        # 4. Normal turn heuristic scoring
        # Identify weaker hole card slot
        _, s_no0 = evaluate_partial_cards([view.my_hand[1]] + list(view.community))
        _, s_no1 = evaluate_partial_cards([view.my_hand[0]] + list(view.community))
        # Lower marginal drop -> weaker card to replace!
        weak_slot = 0 if (my_strength - s_no0) <= (my_strength - s_no1) else 1
        strong_slot = 1 - weak_slot

        best_action = Action(ActionType.PASS)
        best_score = 0.05  # Small preference to conserve resources if hand is already solid

        for act in legal:
            score = 0.0
            if act.type == ActionType.PASS:
                score = 0.15 if my_strength >= 0.25 else 0.05
            elif act.type == ActionType.CONCENTRATE:
                score = 0.28 if (view.phase == Phase.FLOP and view.my_arcana <= 3) else 0.06
            elif act.type == ActionType.USE_POWER and act.power_id is not None:
                pid = act.power_id
                eff_pid = view.opp_last_non_mirror_power if pid == PowerId.ESPELHO else pid

                if eff_pid in (PowerId.PRESSAGIO, PowerId.OLHO_ARCANO):
                    # Cheap info + Focus generator on Flop!
                    score = 0.62 if (view.phase == Phase.FLOP and view.my_focus == 0) else 0.22
                elif eff_pid == PowerId.ORACULO:
                    score = 0.42 if view.phase == Phase.FLOP else 0.25
                elif eff_pid == PowerId.ESCOLHA_ARCANA:
                    # Huge value when hand is weak/mediocre, especially with Focus!
                    score = (0.78 if my_strength < 0.22 else 0.20) + (0.12 if view.my_focus > 0 else 0.0)
                elif eff_pid == PowerId.TRANSMUTACAO:
                    if act.target_slot == weak_slot:
                        score = (0.68 if my_strength < 0.18 else 0.12) + (0.10 if view.my_focus > 0 else 0.0)
                        # Bonus if we predicted the top card and it improves us!
                        for pred in view.deck_predictions:
                            if pred.offset_from_top == 0:
                                test_h = list(view.my_hand)
                                test_h[weak_slot] = pred.card
                                delta = evaluate_hand(test_h + list(view.community)).normalized_strength - my_strength
                                score = 0.92 if delta > 0.05 else -0.5
                    else:
                        score = -0.3
                elif eff_pid == PowerId.ECO_DO_PASSADO:
                    assert act.target_slot is not None and act.secondary_index is not None
                    test_h = list(view.my_hand)
                    test_h[act.target_slot] = view.my_discarded_private[act.secondary_index]
                    delta = evaluate_hand(test_h + list(view.community)).normalized_strength - my_strength
                    score = 0.85 if delta > 0.04 else -0.4
                elif eff_pid == PowerId.REESCREVER_DESTINO:
                    assert act.target_slot is not None
                    # Rewrite community card if our hand is weak and that card isn't helping us
                    if my_strength < 0.18:
                        # Prefer replacing a community card that doesn't match our hole ranks/suits
                        comm_card = view.community[act.target_slot]
                        helps = any(c.rank == comm_card.rank or c.suit == comm_card.suit for c in view.my_hand)
                        score = 0.55 if not helps else 0.10
                    else:
                        score = -0.2
                elif eff_pid == PowerId.DESORIENTAR:
                    # Target revealed strong card if we saw one, else pressure late
                    if act.target_slot is not None and view.opp_hand_visible[act.target_slot] is not None:
                        rev = view.opp_hand_visible[act.target_slot]
                        score = 0.72 if rev.rank >= 11 else 0.15
                    else:
                        score = 0.48 if view.phase == Phase.RIVER else 0.28
                elif eff_pid == PowerId.SILENCIO:
                    score = 0.52 if (view.opp_arcana >= 2 and view.opp_powers_used < view.max_powers_per_hand) else 0.12
                elif eff_pid == PowerId.ESCUDO_ARCANO:
                    score = 0.36 if (act.target_slot == strong_slot and my_strength >= 0.22) else 0.05
                elif eff_pid == PowerId.ANCORA:
                    if act.target_slot is not None and my_strength >= 0.22:
                        comm_card = view.community[act.target_slot]
                        helps = any(c.rank == comm_card.rank or c.suit == comm_card.suit for c in view.my_hand)
                        score = 0.44 if helps else 0.02
                    else:
                        score = 0.02

            if not deterministic:
                score += rng.uniform(-0.04, 0.04)

            if score > best_score:
                best_score = score
                best_action = act

        return best_action
