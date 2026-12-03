"""Balance benchmark suite investigating power winrates, pairs, seat advantage, modifiers, and luck vs strategy."""

from __future__ import annotations

import json
import random
from pathlib import Path
from typing import Dict, List, Optional

from arcane_poker.config.balance import (
    ALL_POWER_IDS,
    POWER_SPECS,
    RULES_VERSION,
    MatchModifierId,
    PowerId,
)
from arcane_poker.engine.actions import Action, ActionType
from arcane_poker.engine.match_engine import MatchEngine
from arcane_poker.ml.baselines import HeuristicPolicy, PolicyBase, RandomPolicy


def run_balance_benchmark(
    policy: Optional[PolicyBase] = None,
    num_matches: int = 300,
    seed: int = 424242,
    output_path: Optional[Path | str] = None,
) -> dict:
    """Run controlled multi-match simulations to audit power balance, seat fairness, modifiers, and skill impact."""
    pol = policy or HeuristicPolicy()
    rng = random.Random(seed)

    power_equipped_games: Dict[str, int] = {p.value: 0 for p in ALL_POWER_IDS}
    power_equipped_wins: Dict[str, int] = {p.value: 0 for p in ALL_POWER_IDS}
    power_activations: Dict[str, int] = {p.value: 0 for p in ALL_POWER_IDS}
    pair_games: Dict[str, int] = {}
    pair_wins: Dict[str, int] = {}
    modifier_stats: Dict[str, Dict[str, float]] = {
        m.value: {"matches": 0, "p0_wins": 0, "total_hands": 0, "total_actions": 0}
        for m in MatchModifierId
    }

    first_starter_wins = 0
    total_hands = 0
    total_actions = 0
    # Measure how often a player wins WITHOUT casting any power vs casting powers
    pure_luck_diff_matches = 0
    magic_decided_matches = 0

    modifiers = list(MatchModifierId)

    for i in range(num_matches):
        p0_pow = tuple(rng.sample(list(ALL_POWER_IDS), 3))
        p1_pow = tuple(rng.sample(list(ALL_POWER_IDS), 3))
        mod = modifiers[i % len(modifiers)]
        start_p = i % 2
        m_seed = seed + i * 31

        state = MatchEngine.create_match(
            p0_powers=p0_pow,
            p1_powers=p1_pow,
            match_seed=m_seed,
            starting_player=start_p,
            modifier_id=mod,
            p0_initial_scouted_powers=(p0_pow[0],),
            p1_initial_scouted_powers=(p1_pow[0],),
        )
        act_rng = random.Random(m_seed ^ 0x55AA)
        actions_in_match = 0
        while not state.is_finished:
            if state.awaiting_next_hand:
                MatchEngine.start_next_hand(state)
            actor, _ = MatchEngine.get_decision_context(state)
            assert actor in (0, 1)
            view = MatchEngine.get_authorized_view(state, actor)
            act = pol.select_action(view, act_rng, deterministic=False)
            if act.type in (ActionType.USE_POWER, ActionType.REACT_POWER) and act.power_id:
                power_activations[act.power_id.value] += 1
            MatchEngine.step(state, actor, act)
            actions_in_match += 1

        # Also simulate identical deck with PASS-ONLY to see how often magic changed the winner!
        pass_state = MatchEngine.create_match(
            p0_powers=p0_pow,
            p1_powers=p1_pow,
            match_seed=m_seed,
            starting_player=start_p,
            modifier_id=mod,
        )
        while not pass_state.is_finished:
            if pass_state.awaiting_next_hand:
                MatchEngine.start_next_hand(pass_state)
            actor, _ = MatchEngine.get_decision_context(pass_state)
            assert actor in (0, 1)
            MatchEngine.step(pass_state, actor, Action(ActionType.PASS))

        if state.winner != pass_state.winner:
            magic_decided_matches += 1
        else:
            pure_luck_diff_matches += 1

        winner = state.winner
        assert winner in (0, 1)
        if winner == start_p:
            first_starter_wins += 1

        total_hands += len(state.hand_history)
        total_actions += actions_in_match

        ms = modifier_stats[mod.value]
        ms["matches"] += 1
        if winner == 0:
            ms["p0_wins"] += 1
        ms["total_hands"] += len(state.hand_history)
        ms["total_actions"] += actions_in_match

        for seat, loadout in ((0, p0_pow), (1, p1_pow)):
            won = winner == seat
            for p in loadout:
                power_equipped_games[p.value] += 1
                if won:
                    power_equipped_wins[p.value] += 1
            sorted_l = sorted(p.value for p in loadout)
            for a_i in range(3):
                for b_i in range(a_i + 1, 3):
                    key = f"{sorted_l[a_i]} + {sorted_l[b_i]}"
                    pair_games[key] = pair_games.get(key, 0) + 1
                    if won:
                        pair_wins[key] = pair_wins.get(key, 0) + 1

    power_table = []
    for p in ALL_POWER_IDS:
        g = power_equipped_games[p.value]
        w = power_equipped_wins[p.value]
        power_table.append({
            "power_id": p.value,
            "name": POWER_SPECS[p].name,
            "category": POWER_SPECS[p].category.value,
            "base_cost": POWER_SPECS[p].base_cost,
            "equipped_matches": g,
            "win_rate": round(w / max(1, g), 4),
            "activations": power_activations[p.value],
            "activations_per_match": round(power_activations[p.value] / max(1, g), 3),
        })
    power_table.sort(key=lambda r: r["win_rate"], reverse=True)

    pair_list = [
        {
            "pair": k,
            "matches": g,
            "win_rate": round(pair_wins.get(k, 0) / g, 4),
        }
        for k, g in pair_games.items()
        if g >= 10
    ]
    pair_list.sort(key=lambda r: r["win_rate"], reverse=True)

    mod_summary = {}
    for mid, ms in modifier_stats.items():
        m = max(1, ms["matches"])
        mod_summary[mid] = {
            "matches": int(ms["matches"]),
            "p0_win_rate": round(ms["p0_wins"] / m, 4),
            "avg_hands": round(ms["total_hands"] / m, 2),
            "avg_actions": round(ms["total_actions"] / m, 2),
        }

    report = {
        "rules_version": RULES_VERSION,
        "policy_evaluated": pol.policy_id,
        "num_matches": num_matches,
        "seed": seed,
        "first_mover_win_rate": round(first_starter_wins / max(1, num_matches), 4),
        "avg_hands_per_match": round(total_hands / max(1, num_matches), 2),
        "avg_actions_per_match": round(total_actions / max(1, num_matches), 2),
        "magic_outcome_flip_rate": round(magic_decided_matches / max(1, num_matches), 4),
        "power_metrics": power_table,
        "top_synergy_pairs": pair_list[:8],
        "bottom_synergy_pairs": pair_list[-5:],
        "modifier_metrics": mod_summary,
    }

    if output_path is not None:
        out = Path(output_path)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")

    return report


if __name__ == "__main__":
    rep = run_balance_benchmark(num_matches=300, output_path="reports/balance_report.json")
    print(json.dumps(rep, indent=2, ensure_ascii=False))
