"""ML verification tests: obs shape/bounds, legal mask match, zero leak in tensor, real gradient update, checkpoint save/resume, reproducible eval, live inference."""

import copy
import random

import numpy as np
import pytest
import torch

from arcane_poker.config.balance import ALL_POWER_IDS, ArchetypeId, PowerId
from arcane_poker.engine import MatchEngine
from arcane_poker.ml import (
    ACTION_SPACE_SIZE,
    OBS_DIM,
    ArcanePokerEnv,
    HeuristicPolicy,
    MaskablePPOTrainer,
    ModelRegistry,
    NeuralPolicy,
    PPOConfig,
    RandomPolicy,
    build_action_map_and_mask,
    encode_observation,
    evaluate_policy_pair,
)
from arcane_poker.ml.model import (
    CheckpointReadError,
    IncompatibleCheckpointError,
    validate_checkpoint_compatibility,
)


class CheckpointNotes:
    """Benign metadata type outside the supported checkpoint format."""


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

    # Keep older exports without an explicit power order readable.
    legacy_checkpoint = tmp_path / "legacy.pt"
    legacy_payload = torch.load(ckpt_path, map_location="cpu", weights_only=True)
    legacy_payload["metadata"].pop("trained_powers")
    torch.save(legacy_payload, legacy_checkpoint)
    historical = NeuralPolicy.load_checkpoint(legacy_checkpoint)
    torch.testing.assert_close(historical.model.state_dict(), loaded_pol.model.state_dict(), rtol=0, atol=0)

    warm_start = MaskablePPOTrainer(cfg, tmp_path, init_from_checkpoint=legacy_checkpoint)
    torch.testing.assert_close(warm_start.model.state_dict(), loaded_pol.model.state_dict(), rtol=0, atol=0)
    assert not warm_start.optimizer.state_dict()["state"]

    # Verify resume restores optimizer state and continues the run.
    resumed = MaskablePPOTrainer.resume_from_checkpoint(legacy_checkpoint, additional_updates=1)
    assert resumed.updates_completed == 2
    assert resumed.eval_history == trainer.eval_history
    torch.testing.assert_close(
        resumed.optimizer.state_dict()["state"],
        trainer.optimizer.state_dict()["state"],
        rtol=0,
        atol=0,
    )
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


def test_incompatible_checkpoint_isolation_and_fallback(tmp_path, monkeypatch):
    config = PPOConfig(experiment_name="legacy_test", archetype=ArchetypeId.ALQUIMISTA, hidden_dim=16)
    trainer = MaskablePPOTrainer(config, checkpoint_dir=tmp_path)
    ckpt_file = tmp_path / "general_final.pt"
    trainer.save_checkpoint(ckpt_file)

    # Tamper checkpoint metadata to simulate legacy v1.0.0 rules_version
    payload = torch.load(ckpt_file, map_location="cpu", weights_only=True)
    assert payload["metadata"]["archetype"] == ArchetypeId.ALQUIMISTA.value
    assert payload["metadata"]["config"]["archetype"] == ArchetypeId.ALQUIMISTA.value
    payload["metadata"]["rules_version"] = "1.0.0"
    torch.save(payload, ckpt_file)

    ok, reason = validate_checkpoint_compatibility(payload)
    assert ok is False
    assert reason is not None and "1.0.0" in reason

    with pytest.raises(IncompatibleCheckpointError):
        NeuralPolicy.load_checkpoint(ckpt_file, require_compatible=True)

    with pytest.raises(IncompatibleCheckpointError):
        MaskablePPOTrainer.resume_from_checkpoint(ckpt_file, additional_updates=1)

    reads = []
    load = torch.load

    def record_load(path, **kwargs):
        reads.append((path, kwargs["weights_only"]))
        return load(path, **kwargs)

    monkeypatch.setattr(torch, "load", record_load)

    # The registry reports the original checkpoint's metadata from a single restricted read.
    reg = ModelRegistry(checkpoint_dir=tmp_path)
    assert reads == [(ckpt_file, True)]
    assert reg.list_loaded_models() == []
    incompat = reg.list_incompatible_models()
    assert len(incompat) == 1
    assert incompat[0]["checkpoint_rules_version"] == "1.0.0"
    pol = reg.get_opponent_policy(ArchetypeId.ALQUIMISTA, mode="auto")
    assert pol.policy_kind == "heuristic_fallback"


def test_classic_checkpoint_accepts_historical_archetype_members(tmp_path):
    archetype = ArchetypeId.ALQUIMISTA
    config = PPOConfig(experiment_name="legacy_archetype", archetype=archetype, hidden_dim=16)
    trainer = MaskablePPOTrainer(config, checkpoint_dir=tmp_path)
    checkpoint = tmp_path / "legacy_archetype_final.pt"
    trainer.save_checkpoint(checkpoint)
    payload = torch.load(checkpoint, map_location="cpu", weights_only=True)
    assert type(payload["metadata"]["archetype"]) is str
    assert type(payload["metadata"]["config"]["archetype"]) is str

    # Before normalization the classic writer passed both enum members to torch.save.
    payload["metadata"]["archetype"] = archetype
    payload["metadata"]["config"]["archetype"] = archetype
    torch.save(payload, checkpoint)
    # PyTorch stores these globals in a set whose iteration order can change.
    safe_globals_before = set(torch.serialization.get_safe_globals())

    policy = NeuralPolicy.load_checkpoint(checkpoint)
    assert type(policy.metadata["archetype"]) is str
    assert policy.metadata["archetype"] == archetype.value
    assert MaskablePPOTrainer.resume_from_checkpoint(checkpoint).config.archetype == archetype.value
    registry = ModelRegistry(tmp_path)
    assert registry.get_opponent_policy(archetype).policy_kind == "trained_rl"
    assert registry.list_incompatible_models() == []
    assert set(torch.serialization.get_safe_globals()) == safe_globals_before


@pytest.mark.parametrize("invalid_format", ["custom_object", "non_mapping", "empty"])
def test_unreadable_checkpoint_is_rejected_by_all_classic_loaders(
    tmp_path, monkeypatch, caplog, invalid_format,
):
    checkpoint = tmp_path / "invalid_final.pt"
    if invalid_format == "empty":
        checkpoint.touch()
    else:
        payload = {"metadata": CheckpointNotes()} if invalid_format == "custom_object" else []
        torch.save(payload, checkpoint)

    # PyTorch's setting for implicit loads must not relax the reader.
    monkeypatch.delenv("TORCH_FORCE_WEIGHTS_ONLY_LOAD", raising=False)
    monkeypatch.setenv("TORCH_FORCE_NO_WEIGHTS_ONLY_LOAD", "1")
    config = PPOConfig(hidden_dim=16)
    with pytest.raises(CheckpointReadError, match=checkpoint.name):
        NeuralPolicy.load_checkpoint(checkpoint)
    with pytest.raises(CheckpointReadError, match=checkpoint.name):
        MaskablePPOTrainer(config, tmp_path, init_from_checkpoint=checkpoint)
    with pytest.raises(CheckpointReadError, match=checkpoint.name):
        MaskablePPOTrainer.resume_from_checkpoint(checkpoint)

    registry = ModelRegistry(tmp_path)
    assert registry.list_loaded_models() == []
    assert registry.list_incompatible_models()[0]["filename"] == checkpoint.name
    assert registry.get_opponent_policy(ArchetypeId.ALQUIMISTA).policy_kind == "heuristic_fallback"
    assert "CheckpointReadError" in caplog.text
    assert checkpoint.name in caplog.text
