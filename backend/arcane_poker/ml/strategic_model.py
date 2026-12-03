"""Local strategic policy and checkpoint compatibility."""

from dataclasses import asdict
import hashlib
import json
from pathlib import Path
import random

import numpy as np
import torch

from arcane_poker.lab.engine import LabAuthorizedView
from arcane_poker.ml.model import ArcaneActorCritic, IncompatibleCheckpointError
from arcane_poker.ml.strategic_encoding import (
    ACTION_DIM, ACTION_VERSION, ACTIONS, OBS_DIM, OBSERVATION_VERSION, POWERS,
    Decision, DuelDossier, action_mask, encode_observation,
)
from arcane_poker.ml.strategic_env import strategic_rules


RULES_VERSION = "1.0.0"


def checkpoint_contract() -> dict:
    rules = strategic_rules()
    config_hash = hashlib.sha256(json.dumps(asdict(rules), sort_keys=True).encode()).hexdigest()
    return {
        "rules_version": RULES_VERSION,
        "engine_rules_version": rules.rules_version,
        "engine_config_sha256": config_hash,
        "action_version": ACTION_VERSION,
        "observation_version": OBSERVATION_VERSION,
        "action_dim": ACTION_DIM,
        "obs_dim": OBS_DIM,
        "powers": [power.value for power in POWERS],
    }


def read_checkpoint(path: Path) -> dict:
    data = torch.load(path, map_location="cpu", weights_only=True)
    if not isinstance(data, dict) or data.get("contract") != checkpoint_contract():
        raise IncompatibleCheckpointError(f"Invalid strategic checkpoint contract: {path.name}")
    return data


def create_model(hidden_dim: int, seed: int = 0) -> ArcaneActorCritic:
    with torch.random.fork_rng(devices=[]):
        torch.manual_seed(seed)
        return ArcaneActorCritic(OBS_DIM, ACTION_DIM, hidden_dim)


class StrategicNeuralPolicy:
    def __init__(self, model: ArcaneActorCritic):
        self.model = model.eval()

    @classmethod
    def load(cls, path: Path) -> "StrategicNeuralPolicy":
        payload = read_checkpoint(path)
        model = create_model(payload["config"]["hidden_dim"])
        model.load_state_dict(payload["model"], strict=True)
        return cls(model)

    @torch.inference_mode()
    def choose(self, view: LabAuthorizedView, dossier: DuelDossier, rng: random.Random,
               deterministic: bool) -> Decision:
        legal = np.flatnonzero(action_mask(view))
        if not legal.size:
            raise ValueError("The strategic policy needs a legal decision.")
        if legal.size == 1:
            return ACTIONS[int(legal[0])]
        obs = torch.from_numpy(encode_observation(view, dossier)).unsqueeze(0)
        logits, _ = self.model(obs)
        candidates = logits[0, legal]
        if not torch.isfinite(candidates).all():
            raise ValueError("The strategic checkpoint produced non-finite scores.")
        if deterministic:
            index = int(legal[candidates.argmax().item()])
        else:
            index = rng.choices(legal.tolist(), weights=candidates.softmax(-1).tolist(), k=1)[0]
        return ACTIONS[index]
