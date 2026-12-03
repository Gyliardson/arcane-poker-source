"""ML verification tests: obs shape/bounds, legal mask match, zero leak in tensor, real gradient update, checkpoint save/resume, reproducible eval, live inference."""

import copy
import random

import numpy as np
import torch

from arcane_poker.config.balance import ALL_POWER_IDS, PowerId
from arcane_poker.engine import MatchEngine
from arcane_poker.ml import (
    ACTION_SPACE_SIZE,
    OBS_DIM,
    ArcanePokerEnv,
    HeuristicPolicy,
    MaskablePPOTrainer,
    NeuralPolicy,
    PPOConfig,
    RandomPolicy,
    build_action_map_and_mask,
    encode_observation,
    evaluate_policy_pair,
)


def test_observation_bounds_and_zero_hidden_info_leakage_in_tensor():
    state = MatchEngine.create_match(
        p0_powers=[PowerId.TRANSMUTACAO, PowerId.OLHO_ARCANO, PowerId.SILENCIO],
        p1_powers=[PowerId.ESCOLHA_ARCANA, PowerId.DESORIENTAR, PowerId.ESCUDO_ARCANO],
        match_seed=2026,
        starting_player=0,
        p1_initial_scouted_powers=[PowerId.DESORIENTAR],
    )
    view0 = MatchEngine.get_authorized_view(state, 0)
    obs0 = encode_observation(view0)
    mask0, idx_map = build_action_map_and_mask(view0)

    assert obs0.shape == (OBS_DIM,)
    assert obs0.dtype == np.float32
    assert np.all(np.isfinite(obs0))
    assert np.all(obs0 >= -1.05) and np.all(obs0 <= 1.05)
    assert mask0.shape == (ACTION_SPACE_SIZE,)
    assert int(mask0.sum()) == len(view0.legal_actions) == len(idx_map)

    # Mutate opponent hidden cards, deck order, and seed -> encoded tensor MUST be bit-for-bit identical!
    mutated = copy.deepcopy(state)
    mutated.match_seed = 999999
    h = mutated.current_hand
    h.players[1].hand[0], h.deck[3] = h.deck[3], h.players[1].hand[0]
    h.players[1].hand[1], h.deck[4] = h.deck[4], h.players[1].hand[1]
    h.deck.reverse()
    mutated.assert_invariants()

    obs0_mut = encode_observation(MatchEngine.get_authorized_view(mutated, 0))
    assert np.array_equal(obs0, obs0_mut)


def test_env_completes_episodes_across_all_12_powers():
    env = ArcanePokerEnv(opponent_policy=HeuristicPolicy(), power_pool=ALL_POWER_IDS, seed=42)
    rng = random.Random(42)
    completed = 0
    for _ in range(15):
        obs, mask = env.reset()
        done = False
        steps = 0
        while not done:
            legal_indices = [i for i, ok in enumerate(mask) if ok]
            assert len(legal_indices) >= 1
            obs, mask, reward, done, info = env.step(rng.choice(legal_indices))
            steps += 1
            assert steps < 300
        assert "won" in info
        completed += 1
    assert completed == 15


def test_ppo_real_weight_update_checkpoint_resume_and_reproducible_eval(tmp_path):
    cfg = PPOConfig(
        experiment_name="smoke_ppo",
        total_updates=2,
        rollout_steps=128,
        ppo_epochs=2,
        minibatch_size=64,
        eval_every_updates=2,
        eval_pairs=6,
        seed=123,
    )
    trainer = MaskablePPOTrainer(cfg, checkpoint_dir=tmp_path)
    params_before = [p.detach().clone() for p in trainer.model.parameters()]

    report = trainer.train(verbose=False)
    assert report["updates_completed"] == 2
    assert report["total_episodes"] > 0
    assert report["total_env_steps"] == 256

    # Prove network parameters genuinely updated through gradient descent!
    changed = any(
        not torch.allclose(before, after)
        for before, after in zip(params_before, trainer.model.parameters())
    )
    assert changed, "Model weights did not update during PPO training!"

    ckpt_path = tmp_path / "smoke_ppo_final.pt"
    assert ckpt_path.exists()

    # Load checkpoint and verify reproducible paired-seed evaluation
    loaded_pol = NeuralPolicy.load_checkpoint(ckpt_path)
    ev1 = evaluate_policy_pair(loaded_pol, RandomPolicy(), num_pairs=6, base_seed=5555)
    ev2 = evaluate_policy_pair(loaded_pol, RandomPolicy(), num_pairs=6, base_seed=5555)
    assert ev1.to_dict() == ev2.to_dict()

    # Verify resume training from checkpoint increments updates and episodes cleanly
    resumed = MaskablePPOTrainer.resume_from_checkpoint(ckpt_path, additional_updates=1)
    assert resumed.updates_completed == 2
    rep2 = resumed.train(verbose=False)
    assert rep2["updates_completed"] == 3
    assert rep2["total_env_steps"] == 384

    # Verify loaded policy plays a real full match legally from start to finish!
    state = MatchEngine.create_match(
        [PowerId.TRANSMUTACAO, PowerId.PRESSAGIO, PowerId.SILENCIO],
        [PowerId.ESCOLHA_ARCANA, PowerId.OLHO_ARCANO, PowerId.ESCUDO_ARCANO],
        match_seed=8888,
    )
    rng = random.Random(8888)
    heur = HeuristicPolicy()
    while not state.is_finished:
        if state.awaiting_next_hand:
            MatchEngine.start_next_hand(state)
        actor, _ = MatchEngine.get_decision_context(state)
        view = MatchEngine.get_authorized_view(state, actor)
        act = loaded_pol.select_action(view, rng, deterministic=True) if actor == 1 else heur.select_action(view, rng)
        MatchEngine.step(state, actor, act)
    assert state.winner in (0, 1)


def test_incompatible_checkpoint_isolation_and_fallback(tmp_path):
    import pytest
    from arcane_poker.config.balance import ArchetypeId
    from arcane_poker.ml import ModelRegistry
    from arcane_poker.ml.model import IncompatibleCheckpointError, validate_checkpoint_compatibility

    trainer = MaskablePPOTrainer(PPOConfig(experiment_name="legacy_test", total_updates=1, rollout_steps=64, minibatch_size=32), checkpoint_dir=tmp_path)
    ckpt_file = tmp_path / "general_final.pt"
    trainer.save_checkpoint(ckpt_file)

    # Tamper checkpoint metadata to simulate legacy v1.0.0 rules_version
    payload = torch.load(ckpt_file, map_location="cpu", weights_only=False)
    payload["metadata"]["rules_version"] = "1.0.0"
    torch.save(payload, ckpt_file)

    ok, reason = validate_checkpoint_compatibility(payload)
    assert ok is False
    assert reason is not None and "1.0.0" in reason

    with pytest.raises(IncompatibleCheckpointError):
        NeuralPolicy.load_checkpoint(ckpt_file, require_compatible=True)

    with pytest.raises(IncompatibleCheckpointError):
        MaskablePPOTrainer.resume_from_checkpoint(ckpt_file, additional_updates=1)

    # ModelRegistry MUST isolate incompatible checkpoints cleanly and fall back to HeuristicPolicy
    reg = ModelRegistry(checkpoint_dir=tmp_path)
    assert reg.list_loaded_models() == []
    incompat = reg.list_incompatible_models()
    assert len(incompat) == 1
    assert incompat[0]["checkpoint_rules_version"] == "1.0.0"
    pol = reg.get_opponent_policy(ArchetypeId.ALQUIMISTA, mode="auto")
    assert pol.policy_kind == "heuristic_fallback"

