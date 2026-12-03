"""Optional use of an evaluated strategic model in eligible Expedition duels."""

from __future__ import annotations

from dataclasses import dataclass
from hashlib import sha256
import json
import logging
from pathlib import Path
import pickle
from typing import TYPE_CHECKING

from arcane_poker.ml.strategic_encoding import DuelDossier, legal_decisions
if TYPE_CHECKING:
    from arcane_poker.ml.strategic_env import StrategicPolicy


logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class ExpeditionPolicy:
    digest: str
    policy: StrategicPolicy

    @classmethod
    def load(cls, manifest_path: str | None) -> "ExpeditionPolicy | None":
        if not manifest_path:
            return None
        try:
            manifest = Path(manifest_path)
            files = json.loads(manifest.read_text(encoding="utf-8"))
            if files.get("role") != "expedition":
                raise ValueError("The manifest must qualify the Expedition role.")
            model_path = manifest.parent / files["checkpoint"]
            evaluation = json.loads((manifest.parent / files["evaluation"]).read_text(encoding="utf-8"))
            digest = sha256(model_path.read_bytes()).hexdigest()
            from arcane_poker.ml.strategic_model import StrategicNeuralPolicy, checkpoint_contract

            if (evaluation.get("sha256") != digest or evaluation.get("contract") != checkpoint_contract()
                    or evaluation.get("update", 0) <= 0):
                raise ValueError("Evaluation does not identify this trained checkpoint.")
            for name in ("strategic", "styled"):
                group = evaluation["groups"][name]
                if (group["split"] != "final" or group["pairs"] < 24 or not 0.5 < group["win_interval_95"][0] <= 1
                        or not 0 <= group["decision_latency_ms"]["p95"] <= 30
                        or group.get("candidate_deterministic") is not True):
                    raise ValueError(f"Insufficient evidence against {name}.")
            return cls(digest, StrategicNeuralPolicy.load(model_path))
        except (OSError, ImportError, ValueError, KeyError, TypeError, RuntimeError, AttributeError,
                IndexError, pickle.UnpicklingError) as error:
            logger.warning("Strategic model unavailable for Expedition: %s", error)
            return None

    def choose(self, view, dossier: DuelDossier, rng):
        try:
            action = self.policy.choose(view, dossier, rng, deterministic=True)
            if action in legal_decisions(view):
                return action
            logger.warning("Strategic model selected an unavailable duel decision.")
        except (ValueError, RuntimeError, IndexError) as error:
            logger.warning("Strategic model inference failed: %s", error)
        return None
