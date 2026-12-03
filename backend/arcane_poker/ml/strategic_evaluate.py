"""Paired, seat-swapped evaluation with one sample unit per duel seed."""

from collections import Counter
from dataclasses import replace
import hashlib
import json
import random
import statistics
from time import perf_counter

from arcane_poker.engine.actions import ActionType
from arcane_poker.ml.strategic_encoding import ACTIONS, Adaptation
from arcane_poker.ml.strategic_env import StrategicDuelEnv, StrategicPolicy
from arcane_poker.ml.strategic_scenarios import SEED_RANGES, sample_setup


def _run(env, policy, seed, deterministic):
    rng = random.Random(seed)
    elapsed = []
    adaptation, available = Counter(), Counter()
    while env.view is not None:
        available.update({action.power_id.value for action in env.view.legal_actions
                          if action.type in (ActionType.USE_POWER, ActionType.REACT_POWER)})
        started = perf_counter()
        index = env.select_index(policy, rng, deterministic)
        elapsed.append((perf_counter() - started) * 1_000)
        action = ACTIONS[index]
        if isinstance(action, Adaptation):
            adaptation[action.name.lower()] += 1
        env.step(index)
    return elapsed, adaptation, available


def percentile(values, fraction):
    ordered = sorted(values)
    return ordered[round((len(ordered) - 1) * fraction)] if ordered else None


def paired_interval(samples: list[float]) -> list[float]:
    rng = random.Random(1729)
    if not samples:
        raise ValueError("A confidence interval needs a seed pair.")
    means = [statistics.mean(rng.choices(samples, k=len(samples))) for _ in range(2000)]
    return [percentile(means, 0.025), percentile(means, 0.975)]


def evaluate_pair(
    candidate: StrategicPolicy,
    opponent: StrategicPolicy,
    *,
    pairs: int,
    split: str,
    seed: int,
    deterministic: tuple[bool, bool] = (True, False),
    setup_factory=sample_setup,
) -> dict:
    start, stop = SEED_RANGES[split]
    if split == "train" or not start <= seed < seed + pairs <= stop:
        raise ValueError("Evaluation needs positive pairs and an in-range validation or final seed.")
    rows, latencies, seed_scores = [], [], []
    for index in range(pairs):
        deal_seed = seed + index
        matchup = setup_factory(deal_seed, split, index)
        pair_wins = []
        for learner in (0, 1):
            setup = matchup if learner == 0 else replace(matchup, seats=matchup.seats[::-1])
            env = StrategicDuelEnv(
                setup, seed=deal_seed, learner=learner, opponent=opponent,
                deterministic_opponent=deterministic[1],
            )
            times, adaptation, available = _run(env, candidate, deal_seed ^ 0x584E, deterministic[0])
            latencies.extend(times)
            state = env.state
            telemetry = [record for record in state.hand_telemetry_records if record["seat"] == learner]
            other = [record for record in state.hand_telemetry_records if record["seat"] != learner]
            powers = Counter(power for record in telemetry for power in record["powers_used_list"])
            other_powers = Counter(power for record in other for power in record["powers_used_list"])
            wins = [hand.winner for hand in state.hand_history]
            pair_wins.append(int(state.winner == learner))
            rows.append({
                "seed": deal_seed, "seat": learner, "style": setup.seats[learner].style,
                "opponent_style": setup.seats[1 - learner].style,
                "opponent_guardian": setup.seats[1 - learner].modifiers.guardian_ability,
                "formation": [power.value for power in setup.seats[learner].formation],
                "opponent_formation": [power.value for power in setup.seats[1 - learner].formation],
                "encounter": setup.encounter,
                "result": "draw" if state.winner == -1 else "win" if state.winner == learner else "loss",
                "score": [state.scores[learner], state.scores[1 - learner]], "hands": len(wins),
                "hand_outcomes": [0 if winner == -1 else 1 if winner == learner else -1 for winner in wins],
                "powers": dict(powers), "opponent_powers": dict(other_powers),
                "power_opportunities": dict(available),
                "adaptation": dict(adaptation),
                "arcana_spent": sum(row["arcana_spent"] for row in telemetry),
                "arcana_carried": sum(row["arcana_carried"] for row in telemetry),
                "normal_decisions": sum(row["normal_decisions"] for row in telemetry),
                "opportunities": sum(row["steps_with_magic_available"] for row in telemetry),
                "passed_with_magic": sum(row["steps_passed_despite_legal_magic"] for row in telemetry),
                "reactions_offered": sum(row["reactions_offered"] for row in telemetry),
                "reactions_taken": sum(row["reactions_taken"] for row in telemetry),
                "concentrations": sum(row["concentrate_count"] for row in telemetry),
                "opponent_guardian_activations": sum(row.get("guardian_activations", 0) for row in other),
                "dispelled_effects": [effect for row in telemetry for effect in row.get("dispelled_effects", ())],
                "trace_sha256": hashlib.sha256(json.dumps(state.action_trace, sort_keys=True).encode()).hexdigest(),
            })
        seed_scores.append(statistics.mean(pair_wins))
    outcomes = Counter(row["result"] for row in rows)
    starts_behind = [row for row in rows if row["hand_outcomes"][0] == -1]
    return {
        "seed_start": seed, "split": split, "pairs": pairs, "outcomes": dict(outcomes),
        "candidate_deterministic": deterministic[0], "opponent_deterministic": deterministic[1],
        "win_rate": outcomes["win"] / len(rows), "win_interval_95": paired_interval(seed_scores),
        "mean_hands": statistics.mean(row["hands"] for row in rows),
        "first_hand_losses": len(starts_behind),
        "wins_after_first_hand_loss": sum(row["result"] == "win" for row in starts_behind),
        "decision_latency_ms": {"median": percentile(latencies, .5), "p95": percentile(latencies, .95)},
        "duels": rows,
    }
