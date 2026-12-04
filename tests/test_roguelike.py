"""Automated tests for roguelike run lifecycle, draft, rewards, rerolls, 6-cap, lives, boss retries, unlocks, persistence."""

import pytest

from arcane_poker.config.balance import BALANCE, POWER_SPECS, PowerCategory, PowerId
from arcane_poker.persistence import LocalStore, PersistentProfile
from arcane_poker.roguelike import (
    RunManager,
    RunStage,
    evaluate_permanent_unlocks,
    get_unlocked_pools,
)
from arcane_poker.roguelike.run_manager import RunState


def _complete_initial_draft(run):
    assert run.stage == RunStage.DRAFT
    # Offer 0: Manipulation
    assert len(run.current_offer) == 3
    assert all(POWER_SPECS[o.power_id].category == PowerCategory.MANIPULATION for o in run.current_offer)
    RunManager.pick_draft_power(run, run.current_offer[0].power_id)

    # Offer 1: Information or Protection
    assert len(run.current_offer) == 3
    assert all(
        POWER_SPECS[o.power_id].category in (PowerCategory.INFORMATION, PowerCategory.PROTECTION)
        for o in run.current_offer
    )
    RunManager.pick_draft_power(run, run.current_offer[0].power_id)

    # Offer 2: Interference
    assert len(run.current_offer) == 3
    assert all(POWER_SPECS[o.power_id].category == PowerCategory.INTERFERENCE for o in run.current_offer)
    RunManager.pick_draft_power(run, run.current_offer[0].power_id)

    assert run.stage == RunStage.EQUIP
    assert len(run.grimoire) == 3
    assert len(run.equipped_powers) == 3


def test_full_victory_run_with_rerolls_events_and_grimoire_cap():
    run = RunManager.create_run(run_seed=12345, unlocked_ids=["unlock_eco_do_passado", "unlock_oraculo"])
    _complete_initial_draft(run)

    # Play through all 5 regular encounters
    for enc_num in range(1, 6):
        assert run.stage == RunStage.EQUIP
        assert run.encounter_index == enc_num - 1
        RunManager.set_equipped_and_start_match(run, run.grimoire[:3])
        assert run.stage == RunStage.MATCH

        RunManager.complete_match(run, player_won=True, scores=(2, 0), hands_played=2)
        assert run.stage == RunStage.REWARD
        assert len(run.current_offer) == 3
        roles = [o.slot_role for o in run.current_offer]
        assert roles == ["synergy", "versatility", "wildcard"]

        # Test reroll on encounter 1 and 2
        if enc_num in (1, 2):
            prev_rem = run.rerolls_remaining
            RunManager.reroll_reward(run)
            assert run.rerolls_remaining == prev_rem - 1
            assert len(run.current_offer) == 3

        pick = run.current_offer[0].power_id
        if len(run.grimoire) >= BALANCE.grimoire_max_size:
            # Must fail without explicit replacement!
            with pytest.raises(ValueError):
                RunManager.claim_reward(run, pick)
            # Explicit replacement succeeds cleanly without losing powers accidentally
            replaced = run.grimoire[-1]
            RunManager.claim_reward(run, pick, replace_power_id=replaced)
            assert pick in run.grimoire
            assert replaced not in run.grimoire
            assert len(run.grimoire) == BALANCE.grimoire_max_size
        else:
            RunManager.claim_reward(run, pick)

        if enc_num in (2, 4):
            assert run.stage == RunStage.EVENT
            assert run.current_event is not None
            RunManager.resolve_event(run, run.current_event.choices[0].choice_id)

    # Now at Boss (encounter_index == 5)
    assert run.stage == RunStage.EQUIP
    assert run.current_encounter.is_boss is True

    # Lose once to Boss -> lives 3 -> 2, boss rematch allowed with NO reward!
    RunManager.set_equipped_and_start_match(run, run.grimoire[:3])
    RunManager.complete_match(run, player_won=False, scores=(1, 2), hands_played=3)
    assert run.lives == 2
    assert run.boss_attempts == 1
    assert run.stage == RunStage.EQUIP
    assert run.current_encounter.is_boss is True

    # Win Boss rematch -> VICTORY!
    RunManager.set_equipped_and_start_match(run, run.grimoire[:3])
    RunManager.complete_match(run, player_won=True, scores=(2, 1), hands_played=3)
    assert run.stage == RunStage.VICTORY


def test_losing_three_lives_ends_run_in_defeat():
    run = RunManager.create_run(run_seed=999)
    _complete_initial_draft(run)

    # Lose enc 1 (lives 3 -> 2, still advances!)
    RunManager.set_equipped_and_start_match(run, run.grimoire[:3])
    RunManager.complete_match(run, player_won=False, scores=(0, 2), hands_played=2)
    assert run.lives == 2
    assert run.stage == RunStage.REWARD
    RunManager.claim_reward(run, None)  # Skip reward

    # Lose enc 2 (lives 2 -> 1, still advances!)
    RunManager.set_equipped_and_start_match(run, run.grimoire[:3])
    RunManager.complete_match(run, player_won=False, scores=(1, 2), hands_played=3)
    assert run.lives == 1
    assert run.stage == RunStage.REWARD
    RunManager.claim_reward(run, None)
    assert run.stage == RunStage.EVENT
    RunManager.resolve_event(run, "gain_reroll")

    # Lose enc 3 (lives 1 -> 0 -> DEFEAT!)
    RunManager.set_equipped_and_start_match(run, run.grimoire[:3])
    RunManager.complete_match(run, player_won=False, scores=(0, 2), hands_played=2)
    assert run.lives == 0
    assert run.stage == RunStage.DEFEAT


def test_permanent_unlocks_and_local_persistence(tmp_path):
    store = LocalStore(tmp_path)
    prof = store.load_profile()
    assert prof.unlocked_ids == []

    # Initial pool has 10 unlocked powers (3 manipulation, 4 info/prot, 3 interference)
    powers, mods, bosses = get_unlocked_pools(prof.unlocked_ids)
    assert PowerId.ECO_DO_PASSADO not in powers
    assert PowerId.ORACULO not in powers
    assert "boss_cronomante" not in bosses

    newly = evaluate_permanent_unlocks(
        existing_unlocks=prof.unlocked_ids,
        total_encounters_won=3,
        highest_act_reached=3,
        bosses_defeated=1,
    )
    assert set(newly) == {
        "unlock_eco_do_passado",
        "unlock_oraculo",
        "unlock_tempestade_arcana",
        "unlock_boss_cronomante",
    }
    prof.unlocked_ids.extend(newly)
    store.save_profile(prof)

    reloaded = store.load_profile()
    assert reloaded.unlocked_ids == prof.unlocked_ids
    powers2, _, bosses2 = get_unlocked_pools(reloaded.unlocked_ids)
    assert PowerId.ECO_DO_PASSADO in powers2
    assert PowerId.ORACULO in powers2
    assert "boss_cronomante" in bosses2


def test_reward_reason_round_trip_with_and_without_locale_metadata():
    run = RunManager.create_run(run_seed=12345, unlocked_ids=["unlock_eco_do_passado", "unlock_oraculo"])
    _complete_initial_draft(run)
    RunManager.set_equipped_and_start_match(run, run.grimoire[:3])
    RunManager.complete_match(run, player_won=True, scores=(2, 0), hands_played=2)

    current = run.to_public_dict()
    expected = current["current_offer"]
    assert expected[0]["reason_key"].startswith("classic.reward.synergy.")
    assert all(row["enemy_id"] for row in current["encounters_overview"])

    saved = run.to_storage_dict()
    reloaded = RunState.from_storage_dict(saved)
    assert reloaded.to_public_dict()["current_offer"] == expected
    assert reloaded.to_storage_dict()["current_offer"] == saved["current_offer"]

    for offer in saved["current_offer"]:
        offer.pop("reason_key", None)
    legacy = RunState.from_storage_dict(saved)
    assert legacy.to_public_dict()["current_offer"] == expected
    assert legacy.to_storage_dict()["current_offer"] == saved["current_offer"]
