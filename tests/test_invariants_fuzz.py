"""Randomized property/fuzz testing verifying zero invariant failures across all 12 powers."""

import random

from arcane_poker.config.balance import ALL_POWER_IDS, MatchModifierId
from arcane_poker.engine import MatchEngine


def test_fuzz_250_full_matches_all_12_powers_and_modifiers():
    rng = random.Random(999123)
    modifiers = list(MatchModifierId)
    power_activations = {pid: 0 for pid in ALL_POWER_IDS}

    for i in range(250):
        p0_powers = rng.sample(ALL_POWER_IDS, 3)
        p1_powers = rng.sample(ALL_POWER_IDS, 3)
        mod = modifiers[i % len(modifiers)]
        state = MatchEngine.create_match(
            p0_powers=p0_powers,
            p1_powers=p1_powers,
            match_seed=10000 + i,
            starting_player=i % 2,
            modifier_id=mod,
        )

        steps = 0
        while not state.is_finished:
            if state.awaiting_next_hand:
                MatchEngine.start_next_hand(state)
            actor, _ = MatchEngine.get_decision_context(state)
            assert actor in (0, 1)
            legal = MatchEngine.get_legal_actions(state, actor)
            assert len(legal) >= 1

            # Strongly prefer power & reaction actions so all 12 powers get heavy stress testing
            power_acts = [a for a in legal if a.power_id is not None]
            if power_acts and rng.random() < 0.75:
                act = rng.choice(power_acts)
            else:
                act = rng.choice(legal)

            if act.power_id is not None:
                power_activations[act.power_id] += 1

            MatchEngine.step(state, actor, act)
            # Invariants are already asserted inside step(), verify authorized views build cleanly too
            MatchEngine.get_authorized_view(state, 0)
            MatchEngine.get_authorized_view(state, 1)
            steps += 1
            assert steps < 500, f"Match {i} did not terminate within 500 steps"

        assert state.winner in (0, 1)

    # Confirm every single one of the 12 powers was actually exercised during fuzzing!
    for pid, count in power_activations.items():
        assert count > 0, f"Power {pid} was never activated during 250-match fuzz run!"
