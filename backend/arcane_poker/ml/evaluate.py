"""Reproducible paired-seed, seat-swapped policy evaluation harness."""

from __future__ import annotations

import math
import random
from dataclasses import dataclass, field
from typing import Dict, Optional, Sequence

from arcane_poker.config.balance import ALL_POWER_IDS, ArchetypeId, MatchModifierId, PowerId
from arcane_poker.engine.actions import ActionType
from arcane_poker.engine.match_engine import MatchEngine
from arcane_poker.ml.baselines import PolicyBase, sample_loadout


@dataclass
class EvalResult:
    policy_a_id: str
    policy_b_id: str
    num_matches: int
    a_wins: int
    b_wins: int
    a_hand_wins: int
    b_hand_wins: int
    hand_ties: int
    total_hands: int
    win_rate: float
    ci95_half_width: float
    avg_hands_per_match: float
    power_usage_a: Dict[str, int] = field(default_factory=dict)
    power_usage_b: Dict[str, int] = field(default_factory=dict)
    base_seed: int = 0

    def to_dict(self) -> dict:
        return {
            "policy_a_id": self.policy_a_id,
            "policy_b_id": self.policy_b_id,
            "num_matches": self.num_matches,
            "a_wins": self.a_wins,
            "b_wins": self.b_wins,
            "a_hand_wins": self.a_hand_wins,
            "b_hand_wins": self.b_hand_wins,
            "hand_ties": self.hand_ties,
            "total_hands": self.total_hands,
            "win_rate": round(self.win_rate, 4),
            "ci95_half_width": round(self.ci95_half_width, 4),
            "avg_hands_per_match": round(self.avg_hands_per_match, 3),
            "power_usage_a": dict(self.power_usage_a),
            "power_usage_b": dict(self.power_usage_b),
            "base_seed": self.base_seed,
        }


def evaluate_policy_pair(
    policy_a: PolicyBase,
    policy_b: PolicyBase,
    num_pairs: int = 50,
    base_seed: int = 50000,
    power_pool: Sequence[PowerId] = ALL_POWER_IDS,
    archetype_a: Optional[ArchetypeId] = None,
    archetype_b: Optional[ArchetypeId] = None,
    include_modifiers: bool = False,
    deterministic_a: bool = True,
    deterministic_b: bool = False,
) -> EvalResult:
    """Evaluate policy_a vs policy_b across num_pairs paired seeds (2 * num_pairs matches total).

    Each pair replays the exact same deck seed and power loadouts with seats and starting priority swapped,
    sharply reducing Monte Carlo variance.
    """
    a_wins = 0
    b_wins = 0
    a_hand_wins = 0
    b_hand_wins = 0
    hand_ties = 0
    total_hands = 0
    power_usage_a: Dict[str, int] = {p.value: 0 for p in ALL_POWER_IDS}
    power_usage_b: Dict[str, int] = {p.value: 0 for p in ALL_POWER_IDS}

    setup_rng = random.Random(base_seed)

    for pair_idx in range(num_pairs):
        match_seed = base_seed + pair_idx * 7919
        loadout_1 = sample_loadout(setup_rng, power_pool, archetype_a)
        loadout_2 = sample_loadout(setup_rng, power_pool, archetype_b)
        mod = setup_rng.choice(list(MatchModifierId)) if include_modifiers else MatchModifierId.NONE

        for swap in (0, 1):
            # swap=0: A is seat 0 with loadout_1, B is seat 1 with loadout_2
            # swap=1: A is seat 1 with loadout_2 (or archetype_a loadout), B is seat 0 with loadout_1
            if swap == 0:
                a_seat = 0
                p0_pow, p1_pow = loadout_1, loadout_2
                start_player = 0
            else:
                a_seat = 1
                if archetype_a is not None and archetype_b is None:
                    # Keep A on its archetype loadout when evaluating archetype specialization
                    p0_pow, p1_pow = loadout_2, loadout_1
                else:
                    p0_pow, p1_pow = loadout_1, loadout_2
                start_player = 0  # Same starting seat -> A now goes second on Hand 0 Flop!

            state = MatchEngine.create_match(
                p0_powers=p0_pow,
                p1_powers=p1_pow,
                match_seed=match_seed,
                starting_player=start_player,
                modifier_id=mod,
                p0_initial_scouted_powers=(p0_pow[0],),
                p1_initial_scouted_powers=(p1_pow[0],),
            )
            act_rng_a = random.Random(match_seed ^ 0xA11CE ^ swap)
            act_rng_b = random.Random(match_seed ^ 0xB0B ^ swap)

            while not state.is_finished:
                if state.awaiting_next_hand:
                    MatchEngine.start_next_hand(state)
                actor, _ = MatchEngine.get_decision_context(state)
                assert actor in (0, 1)
                view = MatchEngine.get_authorized_view(state, actor)
                if actor == a_seat:
                    act = policy_a.select_action(view, act_rng_a, deterministic=deterministic_a)
                    if act.type in (ActionType.USE_POWER, ActionType.REACT_POWER) and act.power_id:
                        power_usage_a[act.power_id.value] += 1
                else:
                    act = policy_b.select_action(view, act_rng_b, deterministic=deterministic_b)
                    if act.type in (ActionType.USE_POWER, ActionType.REACT_POWER) and act.power_id:
                        power_usage_b[act.power_id.value] += 1
                MatchEngine.step(state, actor, act)

            if state.winner == a_seat:
                a_wins += 1
            else:
                b_wins += 1

            for hr in state.hand_history:
                total_hands += 1
                if hr.winner == a_seat:
                    a_hand_wins += 1
                elif hr.winner == (1 - a_seat):
                    b_hand_wins += 1
                else:
                    hand_ties += 1

    num_matches = 2 * num_pairs
    win_rate = a_wins / max(1, num_matches)
    ci95 = 1.96 * math.sqrt(max(0.0, win_rate * (1.0 - win_rate)) / max(1, num_matches))

    return EvalResult(
        policy_a_id=policy_a.policy_id,
        policy_b_id=policy_b.policy_id,
        num_matches=num_matches,
        a_wins=a_wins,
        b_wins=b_wins,
        a_hand_wins=a_hand_wins,
        b_hand_wins=b_hand_wins,
        hand_ties=hand_ties,
        total_hands=total_hands,
        win_rate=win_rate,
        ci95_half_width=ci95,
        avg_hands_per_match=total_hands / max(1, num_matches),
        power_usage_a=power_usage_a,
        power_usage_b=power_usage_b,
        base_seed=base_seed,
    )
