"""PyTorch Actor-Critic neural network with exact legal-action logit masking."""

from __future__ import annotations

import random
from pathlib import Path
from typing import Any, Dict, Optional, Sequence, Tuple

import numpy as np
import torch
import torch.nn as nn
from torch.distributions import Categorical

from arcane_poker.config.balance import ALL_POWER_IDS, RULES_VERSION
from arcane_poker.engine.actions import Action
from arcane_poker.engine.observation import AuthorizedPlayerView
from arcane_poker.ml.baselines import PolicyBase
from arcane_poker.ml.encoding import ACTION_SPACE_SIZE, OBS_DIM, build_action_map_and_mask, encode_observation


class IncompatibleCheckpointError(ValueError):
    """Raised when a saved checkpoint does not match the current rules/encoding contract."""


def validate_checkpoint_compatibility(payload: Dict[str, Any]) -> Tuple[bool, Optional[str]]:
    """Validate structural AND semantic compatibility of a PPO checkpoint against live engine rules."""
    cfg = payload.get("model_config") or {}
    meta = payload.get("metadata") or {}
    ckpt_obs = cfg.get("obs_dim")
    ckpt_act = cfg.get("action_dim")
    if ckpt_obs != OBS_DIM or ckpt_act != ACTION_SPACE_SIZE:
        return (
            False,
            f"Dimensão incompatível (checkpoint obs={ckpt_obs}/act={ckpt_act}; atual obs={OBS_DIM}/act={ACTION_SPACE_SIZE}).",
        )
    ckpt_rules = meta.get("rules_version")
    if ckpt_rules != RULES_VERSION:
        return (
            False,
            f"Versão de regras incompatível: treinado em v{ckpt_rules or 'desconhecida'}, motor atual é v{RULES_VERSION}.",
        )
    expected_powers = [p.value for p in ALL_POWER_IDS]
    ckpt_powers = meta.get("trained_powers")
    if ckpt_powers is not None and list(ckpt_powers) != expected_powers:
        return False, "Catálogo de poderes do checkpoint difere do catálogo atual."
    return True, None


class ArcaneActorCritic(nn.Module):
    """Compact residual MLP Actor-Critic optimized for fast CPU training and inference."""

    def __init__(
        self,
        obs_dim: int = OBS_DIM,
        action_dim: int = ACTION_SPACE_SIZE,
        hidden_dim: int = 192,
    ) -> None:
        super().__init__()
        self.obs_dim = obs_dim
        self.action_dim = action_dim
        self.hidden_dim = hidden_dim

        self.input_norm = nn.LayerNorm(obs_dim)
        self.fc_in = nn.Linear(obs_dim, hidden_dim)
        self.act = nn.SiLU()

        self.res_fc1 = nn.Linear(hidden_dim, hidden_dim)
        self.res_norm1 = nn.LayerNorm(hidden_dim)
        self.res_fc2 = nn.Linear(hidden_dim, hidden_dim)
        self.res_norm2 = nn.LayerNorm(hidden_dim)

        self.actor_head = nn.Sequential(
            nn.Linear(hidden_dim, hidden_dim // 2),
            nn.SiLU(),
            nn.Linear(hidden_dim // 2, action_dim),
        )
        self.critic_head = nn.Sequential(
            nn.Linear(hidden_dim, hidden_dim // 2),
            nn.SiLU(),
            nn.Linear(hidden_dim // 2, 1),
        )
        self._init_weights()

    def _init_weights(self) -> None:
        for m in self.modules():
            if isinstance(m, nn.Linear):
                nn.init.orthogonal_(m.weight, gain=np.sqrt(2.0))
                nn.init.zeros_(m.bias)
        nn.init.orthogonal_(self.actor_head[-1].weight, gain=0.01)
        nn.init.orthogonal_(self.critic_head[-1].weight, gain=1.0)

    def forward(self, obs: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
        x = self.act(self.fc_in(self.input_norm(obs)))
        r = self.act(self.res_norm1(self.res_fc1(x)))
        r = self.res_norm2(self.res_fc2(r))
        h = self.act(x + r)
        logits = self.actor_head(h)
        value = self.critic_head(h).squeeze(-1)
        return logits, value

    def get_action_and_value(
        self,
        obs: torch.Tensor,
        legal_mask: torch.Tensor,
        action: Optional[torch.Tensor] = None,
        deterministic: bool = False,
    ) -> Tuple[torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor]:
        logits, value = self.forward(obs)
        masked_logits = logits.masked_fill(~legal_mask, -1e9)
        dist = Categorical(logits=masked_logits)
        if action is None:
            if deterministic:
                action = masked_logits.argmax(dim=-1)
            else:
                action = dist.sample()
        log_prob = dist.log_prob(action)
        entropy = dist.entropy()
        return action, log_prob, entropy, value


class NeuralPolicy(PolicyBase):
    """Wraps a trained ArcaneActorCritic checkpoint as a live PolicyBase opponent."""

    policy_kind = "trained_rl"

    def __init__(
        self,
        model: ArcaneActorCritic,
        policy_id: str,
        display_name: str,
        metadata: Optional[Dict[str, Any]] = None,
        device: str = "cpu",
    ) -> None:
        self.model = model.to(device)
        self.model.eval()
        self.policy_id = policy_id
        self.display_name = display_name
        self.metadata = metadata or {}
        self.device = device

    @torch.no_grad()
    def select_action(
        self,
        view: AuthorizedPlayerView,
        rng: random.Random,
        deterministic: bool = False,
        opponent_behavior_vec: Optional[Sequence[float]] = None,
    ) -> Action:
        mask_np, idx_map = build_action_map_and_mask(view)
        obs_np = encode_observation(view, opponent_behavior_vec)
        obs_t = torch.from_numpy(obs_np).unsqueeze(0).to(self.device)
        mask_t = torch.from_numpy(mask_np).unsqueeze(0).to(self.device)

        logits, _ = self.model(obs_t)
        masked_logits = logits.masked_fill(~mask_t, -1e9).squeeze(0)
        if deterministic:
            chosen_idx = int(masked_logits.argmax().item())
        else:
            probs = torch.softmax(masked_logits, dim=-1).cpu().numpy()
            # Deterministic reproducibility via passed rng!
            legal_indices = [i for i, ok in enumerate(mask_np) if ok]
            weights = [float(probs[i]) for i in legal_indices]
            total = sum(weights)
            if total <= 0.0:
                chosen_idx = rng.choice(legal_indices)
            else:
                chosen_idx = rng.choices(legal_indices, weights=weights, k=1)[0]
        return idx_map[chosen_idx]

    @classmethod
    def load_checkpoint(
        cls,
        checkpoint_path: Path | str,
        device: str = "cpu",
        require_compatible: bool = True,
    ) -> "NeuralPolicy":
        path = Path(checkpoint_path)
        payload = torch.load(path, map_location=device, weights_only=False)
        if require_compatible:
            ok, reason = validate_checkpoint_compatibility(payload)
            if not ok:
                raise IncompatibleCheckpointError(reason or f"Checkpoint incompatível: {path.name}")
        cfg = payload["model_config"]
        model = ArcaneActorCritic(
            obs_dim=int(cfg["obs_dim"]),
            action_dim=int(cfg["action_dim"]),
            hidden_dim=int(cfg["hidden_dim"]),
        )
        model.load_state_dict(payload["model_state_dict"])
        meta = payload.get("metadata", {})
        policy_id = meta.get("policy_id", path.stem)
        display_name = meta.get("display_name", f"Política PPO ({policy_id})")
        return cls(model=model, policy_id=policy_id, display_name=display_name, metadata=meta, device=device)
