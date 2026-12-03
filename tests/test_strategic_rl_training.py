import random
import subprocess
import sys

import pytest
import torch

from arcane_poker.lab.grimoire_builds import BUILDS
from arcane_poker.ml.model import IncompatibleCheckpointError
from arcane_poker.ml.strategic_encoding import legal_decisions
from arcane_poker.ml.strategic_env import Baseline, DuelSeat, DuelSetup, StrategicDuelEnv
from arcane_poker.ml.strategic_evaluate import evaluate_pair
from arcane_poker.ml.strategic_model import StrategicNeuralPolicy, read_checkpoint
from arcane_poker.ml.strategic_train import StrategicTrainer, TrainingConfig
from arcane_poker.progression.strategic_rival import ExpeditionPolicy


def test_full_duel_training_resumes_with_identical_weights_and_holdout_trace(tmp_path):
    config = TrainingConfig(rollout_steps=64, minibatch_size=32, hidden_dim=32, ppo_epochs=2,
                            checkpoint_every=1, snapshot_every=1, eval_pairs=0, threads=1)
    straight = StrategicTrainer(config, tmp_path / "straight").fit(2)
    first = StrategicTrainer(config, tmp_path / "split").fit(1)
    assert first["weights_sha256"] != first["initial_weights_sha256"]
    checkpoint = tmp_path / "split" / first["checkpoint"]
    resumed = StrategicTrainer.resume(checkpoint).fit(2)
    assert straight["steps"] == resumed["steps"]
    assert straight["episodes"] == resumed["episodes"]
    assert straight["weights_sha256"] == resumed["weights_sha256"]

    model = StrategicNeuralPolicy.load(checkpoint.parent / resumed["checkpoint"])
    options = {"pairs": 2, "split": "final", "seed": 1_500_000_450}
    one = evaluate_pair(model, Baseline("random"), **options)
    other = evaluate_pair(model, Baseline("random"), **options)
    assert one["duels"] == other["duels"]
    assert one["win_interval_95"] == other["win_interval_95"]
    assert [row["seat"] for row in one["duels"]] == [0, 1, 0, 1]

    payload = read_checkpoint(checkpoint)
    payload["contract"]["action_version"] = "2.0.0"
    incompatible = tmp_path / "incompatible.pt"
    torch.save(payload, incompatible)
    with pytest.raises(IncompatibleCheckpointError):
        StrategicNeuralPolicy.load(incompatible)


def test_game_and_classic_fallback_start_without_pytorch(tmp_path):
    environment = """
import builtins
import sys
from pathlib import Path
sys.path.insert(0, 'backend')
base_dir = Path(sys.argv[1])
original_import = builtins.__import__
def without_torch(name, *args, **kwargs):
    if name.split('.')[0] == 'torch':
        raise ModuleNotFoundError(name)
    return original_import(name, *args, **kwargs)
builtins.__import__ = without_torch
from fastapi.testclient import TestClient
from arcane_poker.api.app import create_app
from arcane_poker.config.balance import ArchetypeId
assert TestClient(create_app(data_dir=base_dir, checkpoint_dir=base_dir)).get('/api/health').status_code == 200
from arcane_poker.ml.registry import ModelRegistry
assert ModelRegistry(base_dir).get_opponent_policy(ArchetypeId.ALQUIMISTA).policy_kind == 'heuristic_fallback'
"""
    (tmp_path / "legacy_final.pt").touch()
    result = subprocess.run([sys.executable, "-c", environment, str(tmp_path)], capture_output=True, text=True)
    assert result.returncode == 0, result.stderr


def test_expedition_policy_filters_unavailable_inference_and_bad_manifest(tmp_path):
    class FailingPolicy:
        def choose(self, view, dossier, rng, deterministic):
            assert deterministic
            raise ValueError("invalid logits")

    class LegalPolicy:
        def choose(self, view, dossier, rng, deterministic):
            return legal_decisions(view)[0]

    formation = DuelSeat(BUILDS["hibrida"][1])
    env = StrategicDuelEnv(DuelSetup((formation, formation)), seed=14, learner=0, opponent=Baseline())
    args = (env.view, env.dossiers[0], random.Random(1))
    assert ExpeditionPolicy("x", FailingPolicy()).choose(*args) is None
    assert ExpeditionPolicy("x", LegalPolicy()).choose(*args) in legal_decisions(env.view)
    assert ExpeditionPolicy.load(str(tmp_path / "unavailable.json")) is None
