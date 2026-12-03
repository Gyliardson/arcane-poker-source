"""Model registry loading best validated trained checkpoints with honest fallback labeling."""

from __future__ import annotations

import json
from pathlib import Path
from typing import TYPE_CHECKING, Dict, List, Optional

from arcane_poker.config.balance import RULES_VERSION, ArchetypeId
from arcane_poker.ml.baselines import HeuristicPolicy, PolicyBase, RandomPolicy
if TYPE_CHECKING:
    from arcane_poker.ml.model import NeuralPolicy


class ModelRegistry:
    """Loads validated RL checkpoints per archetype/general and falls back transparently if absent."""

    def __init__(
        self,
        checkpoint_dir: Path | str,
        summary_path: Optional[Path | str] = None,
        *,
        load_models: bool = True,
    ) -> None:
        self.checkpoint_dir = Path(checkpoint_dir)
        self.summary_path = Path(summary_path) if summary_path else None
        self._policies: Dict[str, NeuralPolicy] = {}
        self._incompatible_models: List[dict] = []
        self._heuristic = HeuristicPolicy()
        self._random = RandomPolicy()
        if load_models:
            self.reload()

    def reload(self) -> None:
        self._policies.clear()
        self._incompatible_models.clear()
        if not self.checkpoint_dir.exists():
            return
        final = sorted(self.checkpoint_dir.glob("*_final.pt"))
        latest = sorted(self.checkpoint_dir.glob("*_latest.pt"))
        if not (final or latest):
            return
        try:
            import torch
            from arcane_poker.ml.model import IncompatibleCheckpointError, NeuralPolicy
        except (ImportError, OSError):
            return

        def _try_load(ckpt: Path, allow_existing: bool = False) -> None:
            try:
                pol = NeuralPolicy.load_checkpoint(ckpt, require_compatible=True)
                arch_key = pol.metadata.get("archetype", "general")
                if allow_existing or arch_key not in self._policies:
                    self._policies[arch_key] = pol
            except IncompatibleCheckpointError as exc:
                meta = {}
                cfg = {}
                try:
                    raw = torch.load(ckpt, map_location="cpu", weights_only=False)
                    meta = raw.get("metadata") or {}
                    cfg = raw.get("model_config") or {}
                except Exception:
                    pass
                self._incompatible_models.append({
                    "filename": ckpt.name,
                    "policy_id": meta.get("policy_id", ckpt.stem),
                    "display_name": meta.get("display_name", ckpt.stem),
                    "archetype": meta.get("archetype", "general"),
                    "checkpoint_rules_version": meta.get("rules_version"),
                    "current_rules_version": RULES_VERSION,
                    "obs_dim": cfg.get("obs_dim"),
                    "action_dim": cfg.get("action_dim"),
                    "reason": str(exc),
                })
            except Exception as exc:
                self._incompatible_models.append({
                    "filename": ckpt.name,
                    "policy_id": ckpt.stem,
                    "display_name": ckpt.stem,
                    "archetype": "unknown",
                    "checkpoint_rules_version": None,
                    "current_rules_version": RULES_VERSION,
                    "obs_dim": None,
                    "action_dim": None,
                    "reason": f"Falha ao ler checkpoint: {exc}",
                })

        for ckpt in final:
            _try_load(ckpt, allow_existing=True)
        # Also allow *_latest.pt if no *_final.pt for a key
        for ckpt in latest:
            _try_load(ckpt, allow_existing=False)

    def get_opponent_policy(
        self, archetype: ArchetypeId, mode: str = "auto"
    ) -> PolicyBase:
        """Select opponent policy honestly according to mode and validated checkpoints."""
        if mode == "random_baseline":
            return self._random
        if mode == "heuristic_fallback":
            return self._heuristic

        # Prefer archetype-specialized trained checkpoint, then general trained checkpoint
        if archetype.value in self._policies:
            return self._policies[archetype.value]
        if "general" in self._policies:
            return self._policies["general"]
        return self._heuristic

    def describe_policy(self, policy: PolicyBase) -> dict:
        if policy.policy_kind == "trained_rl":
            meta = policy.metadata
            latest = meta.get("latest_eval") or {}
            return {
                "policy_id": policy.policy_id,
                "policy_kind": policy.policy_kind,
                "display_name": policy.display_name,
                "is_trained_ml": True,
                "archetype": meta.get("archetype", "general"),
                "algorithm": meta.get("algorithm", "Maskable PPO (PyTorch)"),
                "total_episodes": meta.get("total_episodes", 0),
                "total_env_steps": meta.get("total_env_steps", 0),
                "vs_random_win_rate": (latest.get("vs_random") or {}).get("win_rate"),
                "vs_heuristic_win_rate": (latest.get("vs_heuristic") or {}).get("win_rate"),
            }
        return {
            "policy_id": policy.policy_id,
            "policy_kind": policy.policy_kind,
            "display_name": policy.display_name,
            "is_trained_ml": False,
            "archetype": "none",
            "algorithm": "Regras heurísticas (Fallback)" if policy.policy_kind == "heuristic_fallback" else "Aleatório (Diagnóstico)",
            "total_episodes": 0,
            "total_env_steps": 0,
            "vs_random_win_rate": None,
            "vs_heuristic_win_rate": None,
        }

    def list_loaded_models(self) -> List[dict]:
        return [self.describe_policy(p) for p in self._policies.values()]

    def list_incompatible_models(self) -> List[dict]:
        return list(self._incompatible_models)

    def load_training_summary(self) -> Optional[dict]:
        if self.summary_path and self.summary_path.exists():
            try:
                return json.loads(self.summary_path.read_text(encoding="utf-8"))
            except Exception:
                return None
        return None
