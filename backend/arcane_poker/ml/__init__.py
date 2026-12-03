from importlib import import_module

from arcane_poker.ml.baselines import HeuristicPolicy, PolicyBase, RandomPolicy, sample_loadout
from arcane_poker.ml.evaluate import EvalResult, evaluate_policy_pair
from arcane_poker.ml.registry import ModelRegistry


def __getattr__(name: str):
    if name in ("ACTION_SPACE_SIZE", "OBS_DIM", "action_to_index", "build_action_map_and_mask", "encode_observation"):
        return getattr(import_module("arcane_poker.ml.encoding"), name)
    if name == "ArcanePokerEnv":
        return getattr(import_module("arcane_poker.ml.env"), name)
    if name in ("ArcaneActorCritic", "NeuralPolicy"):
        return getattr(import_module("arcane_poker.ml.model"), name)
    if name in ("MaskablePPOTrainer", "PPOConfig"):
        return getattr(import_module("arcane_poker.ml.ppo"), name)
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")

__all__ = [
    "PolicyBase",
    "RandomPolicy",
    "HeuristicPolicy",
    "ACTION_SPACE_SIZE",
    "OBS_DIM",
    "action_to_index",
    "build_action_map_and_mask",
    "encode_observation",
    "ArcanePokerEnv",
    "sample_loadout",
    "EvalResult",
    "evaluate_policy_pair",
    "ArcaneActorCritic",
    "NeuralPolicy",
    "PPOConfig",
    "MaskablePPOTrainer",
    "ModelRegistry",
]
