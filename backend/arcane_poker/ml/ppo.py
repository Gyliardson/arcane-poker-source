"""Real Maskable PPO trainer with GAE, opponent league/self-play, checkpoints, and resume."""

from __future__ import annotations

import copy
import json
import random
import time
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence

import numpy as np
import torch

from arcane_poker.config.balance import ALL_POWER_IDS, RULES_VERSION, ArchetypeId, PowerId
from arcane_poker.ml.baselines import HeuristicPolicy, PolicyBase, RandomPolicy
from arcane_poker.ml.encoding import ACTION_SPACE_SIZE, OBS_DIM
from arcane_poker.ml.env import ArcanePokerEnv
from arcane_poker.ml.evaluate import evaluate_policy_pair
from arcane_poker.ml.model import ArcaneActorCritic, IncompatibleCheckpointError, NeuralPolicy, validate_checkpoint_compatibility

from arcane_poker.ml.ppo_core import generalized_advantage, update_ppo


@dataclass
class PPOConfig:
    experiment_name: str = "general_ppo_v1"
    display_name: str = "Arcane PPO Geral"
    archetype: Optional[str] = None  # None = general all-12 powers; or ArchetypeId.value
    hidden_dim: int = 192
    total_updates: int = 40
    rollout_steps: int = 1024
    ppo_epochs: int = 4
    minibatch_size: int = 256
    learning_rate: float = 3e-4
    gamma: float = 0.99
    gae_lambda: float = 0.95
    clip_eps: float = 0.2
    value_coef: float = 0.5
    entropy_coef: float = 0.015
    max_grad_norm: float = 0.5
    seed: int = 2026
    eval_every_updates: int = 10
    eval_pairs: int = 30
    self_play_prob: float = 0.35
    heuristic_prob: float = 0.40
    random_prob: float = 0.25
    include_modifiers: bool = True
    device: str = "cpu"


class MaskablePPOTrainer:
    """Authentic PyTorch Maskable PPO with checkpoint save/resume and real metric logging."""

    def __init__(
        self,
        config: PPOConfig,
        checkpoint_dir: Path | str,
        init_from_checkpoint: Optional[Path | str] = None,
    ) -> None:
        self.config = config
        self.checkpoint_dir = Path(checkpoint_dir)
        self.checkpoint_dir.mkdir(parents=True, exist_ok=True)
        self.device = torch.device(config.device)

        torch.manual_seed(config.seed)
        np.random.seed(config.seed)
        self.rng = random.Random(config.seed)

        self.model = ArcaneActorCritic(
            obs_dim=OBS_DIM,
            action_dim=ACTION_SPACE_SIZE,
            hidden_dim=config.hidden_dim,
        ).to(self.device)
        self.optimizer = torch.optim.Adam(self.model.parameters(), lr=config.learning_rate, eps=1e-5)

        self.updates_completed = 0
        self.total_env_steps = 0
        self.total_episodes = 0
        self.total_train_seconds = 0.0
        self.history: List[dict] = []
        self.eval_history: List[dict] = []

        self.archetype_enum = ArchetypeId(config.archetype) if config.archetype else None
        self.random_opp = RandomPolicy()
        self.heuristic_opp = HeuristicPolicy()
        self.self_play_pool: List[NeuralPolicy] = []

        if init_from_checkpoint is not None:
            self._load_weights_only(Path(init_from_checkpoint))

        self.env = ArcanePokerEnv(
            opponent_policy=self.random_opp,
            power_pool=ALL_POWER_IDS,
            agent_archetype=self.archetype_enum,
            include_modifiers=config.include_modifiers,
            seed=config.seed,
            hand_win_shaping=1.0,
        )

    def _load_weights_only(self, ckpt_path: Path) -> None:
        payload = torch.load(ckpt_path, map_location=self.device, weights_only=False)
        self.model.load_state_dict(payload["model_state_dict"])

    def _snapshot_self_play(self) -> None:
        snap_model = copy.deepcopy(self.model).to(self.device)
        snap_model.eval()
        snap = NeuralPolicy(
            model=snap_model,
            policy_id=f"{self.config.experiment_name}_snap_u{self.updates_completed}",
            display_name=f"Self-Play Snapshot u{self.updates_completed}",
            device=self.config.device,
        )
        self.self_play_pool.append(snap)
        if len(self.self_play_pool) > 5:
            self.self_play_pool.pop(0)

    def _sample_opponent(self) -> PolicyBase:
        r = self.rng.random()
        if self.self_play_pool and r < self.config.self_play_prob:
            return self.rng.choice(self.self_play_pool)
        if r < self.config.self_play_prob + self.config.heuristic_prob:
            return self.heuristic_opp
        return self.random_opp

    def _as_neural_policy(self, policy_id: Optional[str] = None) -> NeuralPolicy:
        self.model.eval()
        return NeuralPolicy(
            model=self.model,
            policy_id=policy_id or f"{self.config.experiment_name}_u{self.updates_completed}",
            display_name=self.config.display_name,
            metadata=self.build_metadata(),
            device=self.config.device,
        )

    def build_metadata(self) -> Dict[str, Any]:
        latest_eval = self.eval_history[-1] if self.eval_history else None
        return {
            "policy_id": self.config.experiment_name,
            "display_name": self.config.display_name,
            "archetype": self.config.archetype or "general",
            "algorithm": "Maskable PPO (PyTorch)",
            "rules_version": RULES_VERSION,
            "trained_powers": [p.value for p in ALL_POWER_IDS],
            "updates_completed": self.updates_completed,
            "total_episodes": self.total_episodes,
            "total_env_steps": self.total_env_steps,
            "total_train_seconds": round(self.total_train_seconds, 2),
            "latest_eval": latest_eval,
            "config": asdict(self.config),
        }

    def save_checkpoint(self, filename: Optional[str] = None) -> Path:
        fname = filename or f"{self.config.experiment_name}.pt"
        path = self.checkpoint_dir / fname
        payload = {
            "model_config": {
                "obs_dim": self.model.obs_dim,
                "action_dim": self.model.action_dim,
                "hidden_dim": self.model.hidden_dim,
            },
            "model_state_dict": self.model.state_dict(),
            "optimizer_state_dict": self.optimizer.state_dict(),
            "training_state": {
                "updates_completed": self.updates_completed,
                "total_env_steps": self.total_env_steps,
                "total_episodes": self.total_episodes,
                "total_train_seconds": self.total_train_seconds,
                "history": self.history,
                "eval_history": self.eval_history,
            },
            "metadata": self.build_metadata(),
        }
        torch.save(payload, path)
        return path

    @classmethod
    def resume_from_checkpoint(
        cls, checkpoint_path: Path | str, additional_updates: int = 10
    ) -> "MaskablePPOTrainer":
        path = Path(checkpoint_path)
        payload = torch.load(path, map_location="cpu", weights_only=False)
        ok, reason = validate_checkpoint_compatibility(payload)
        if not ok:
            raise IncompatibleCheckpointError(reason or f"Checkpoint incompatível para retomada: {path.name}")
        cfg_dict = payload["metadata"]["config"]
        cfg = PPOConfig(**cfg_dict)
        ts = payload["training_state"]
        cfg.total_updates = int(ts["updates_completed"]) + additional_updates
        trainer = cls(config=cfg, checkpoint_dir=path.parent)
        trainer.model.load_state_dict(payload["model_state_dict"])
        trainer.optimizer.load_state_dict(payload["optimizer_state_dict"])
        trainer.updates_completed = int(ts["updates_completed"])
        trainer.total_env_steps = int(ts["total_env_steps"])
        trainer.total_episodes = int(ts["total_episodes"])
        trainer.total_train_seconds = float(ts["total_train_seconds"])
        trainer.history = list(ts.get("history", []))
        trainer.eval_history = list(ts.get("eval_history", []))
        trainer._snapshot_self_play()
        return trainer

    def run_evaluation(self, eval_seed: int = 80000, pairs: Optional[int] = None) -> dict:
        n_pairs = pairs if pairs is not None else self.config.eval_pairs
        pol = self._as_neural_policy()
        vs_rand = evaluate_policy_pair(
            pol,
            self.random_opp,
            num_pairs=n_pairs,
            base_seed=eval_seed,
            archetype_a=self.archetype_enum,
            deterministic_a=True,
            deterministic_b=False,
        )
        vs_heur = evaluate_policy_pair(
            pol,
            self.heuristic_opp,
            num_pairs=n_pairs,
            base_seed=eval_seed + 10000,
            archetype_a=self.archetype_enum,
            deterministic_a=True,
            deterministic_b=True,
        )
        record = {
            "update": self.updates_completed,
            "episodes": self.total_episodes,
            "env_steps": self.total_env_steps,
            "train_seconds": round(self.total_train_seconds, 2),
            "vs_random": vs_rand.to_dict(),
            "vs_heuristic": vs_heur.to_dict(),
        }
        return record

    def train(self, verbose: bool = True) -> dict:
        """Execute Maskable PPO training up to config.total_updates and return full report."""
        cfg = self.config
        start_wall = time.perf_counter()

        # Baseline evaluation before any updates (update 0) if fresh run
        if self.updates_completed == 0 and not self.eval_history:
            init_eval = self.run_evaluation(eval_seed=80000)
            self.eval_history.append(init_eval)
            self.save_checkpoint(f"{cfg.experiment_name}_u0.pt")
            if verbose:
                print(
                    f"[{cfg.experiment_name}] u=0 (untrained) | "
                    f"vs Random={init_eval['vs_random']['win_rate']:.3f} | "
                    f"vs Heuristic={init_eval['vs_heuristic']['win_rate']:.3f}"
                )

        self.env.set_opponent(self._sample_opponent())
        obs, mask = self.env.reset()

        while self.updates_completed < cfg.total_updates:
            upd_start = time.perf_counter()
            self.model.eval()

            buf_obs = np.zeros((cfg.rollout_steps, OBS_DIM), dtype=np.float32)
            buf_mask = np.zeros((cfg.rollout_steps, ACTION_SPACE_SIZE), dtype=np.bool_)
            buf_act = np.zeros(cfg.rollout_steps, dtype=np.int64)
            buf_logp = np.zeros(cfg.rollout_steps, dtype=np.float32)
            buf_val = np.zeros(cfg.rollout_steps, dtype=np.float32)
            buf_rew = np.zeros(cfg.rollout_steps, dtype=np.float32)
            buf_done = np.zeros(cfg.rollout_steps, dtype=np.float32)

            ep_wins: List[int] = []
            ep_returns: List[float] = []
            cur_ep_ret = 0.0

            for step_i in range(cfg.rollout_steps):
                buf_obs[step_i] = obs
                buf_mask[step_i] = mask

                with torch.no_grad():
                    obs_t = torch.from_numpy(obs).unsqueeze(0).to(self.device)
                    mask_t = torch.from_numpy(mask).unsqueeze(0).to(self.device)
                    act_t, logp_t, _, val_t = self.model.get_action_and_value(obs_t, mask_t)

                action_idx = int(act_t.item())
                buf_act[step_i] = action_idx
                buf_logp[step_i] = float(logp_t.item())
                buf_val[step_i] = float(val_t.item())

                next_obs, next_mask, reward, done, info = self.env.step(action_idx)
                buf_rew[step_i] = reward
                # Isolate GAE across independent poker hands (hand boundary resets deck/Arcana/powers)
                buf_done[step_i] = 1.0 if (done or info.get("hand_ended")) else 0.0
                cur_ep_ret += reward
                self.total_env_steps += 1

                if done:
                    self.total_episodes += 1
                    ep_wins.append(1 if info.get("won") else 0)
                    ep_returns.append(cur_ep_ret)
                    cur_ep_ret = 0.0
                    self.env.set_opponent(self._sample_opponent())
                    obs, mask = self.env.reset()
                else:
                    obs, mask = next_obs, next_mask

            # Linear learning-rate schedule across updates
            frac = max(0.2, 1.0 - (self.updates_completed / max(1, cfg.total_updates)) * 0.8)
            for pg in self.optimizer.param_groups:
                pg["lr"] = cfg.learning_rate * frac

            # Bootstrap last value for GAE
            with torch.no_grad():
                _, last_val_t = self.model(torch.from_numpy(obs).unsqueeze(0).to(self.device))
                last_val = float(last_val_t.item())

            advantages, returns = generalized_advantage(
                buf_rew, buf_val, buf_done, last_val, cfg.gamma, cfg.gae_lambda,
            )
            losses = update_ppo(
                self.model, self.optimizer, cfg, self.device, buf_obs, buf_mask, buf_act,
                buf_logp, advantages, returns, shuffle=np.random.shuffle,
            )

            self.updates_completed += 1
            upd_sec = time.perf_counter() - upd_start
            self.total_train_seconds += upd_sec

            hist_row = {
                "update": self.updates_completed,
                "episodes": self.total_episodes,
                "env_steps": self.total_env_steps,
                "train_win_rate": round(float(np.mean(ep_wins)) if ep_wins else 0.0, 4),
                "mean_return": round(float(np.mean(ep_returns)) if ep_returns else 0.0, 4),
                "pg_loss": round(losses["pg_loss"], 5),
                "vf_loss": round(losses["vf_loss"], 5),
                "entropy": round(losses["entropy"], 4),
                "elapsed_sec": round(self.total_train_seconds, 2),
            }
            self.history.append(hist_row)

            if self.updates_completed % 5 == 0:
                self._snapshot_self_play()

            if (
                self.updates_completed % cfg.eval_every_updates == 0
                or self.updates_completed == cfg.total_updates
            ):
                ev = self.run_evaluation(eval_seed=80000)
                self.eval_history.append(ev)
                self.save_checkpoint(f"{cfg.experiment_name}_latest.pt")
                if verbose:
                    print(
                        f"[{cfg.experiment_name}] u={self.updates_completed}/{cfg.total_updates} "
                        f"eps={self.total_episodes} steps={self.total_env_steps} ({self.total_train_seconds:.1f}s) | "
                        f"vs Random={ev['vs_random']['win_rate']:.3f} | "
                        f"vs Heuristic={ev['vs_heuristic']['win_rate']:.3f} | "
                        f"ent={hist_row['entropy']:.3f}"
                    )

        # Save final checkpoint and compare against u0 checkpoint!
        final_ckpt = self.save_checkpoint(f"{cfg.experiment_name}_final.pt")
        vs_u0_dict = None
        u0_path = self.checkpoint_dir / f"{cfg.experiment_name}_u0.pt"
        if u0_path.exists():
            u0_pol = NeuralPolicy.load_checkpoint(u0_path)
            final_pol = self._as_neural_policy(f"{cfg.experiment_name}_final")
            vs_u0 = evaluate_policy_pair(
                final_pol,
                u0_pol,
                num_pairs=cfg.eval_pairs,
                base_seed=95000,
                archetype_a=self.archetype_enum,
                deterministic_a=True,
                deterministic_b=True,
            )
            vs_u0_dict = vs_u0.to_dict()

        return {
            "experiment_name": cfg.experiment_name,
            "display_name": cfg.display_name,
            "archetype": cfg.archetype or "general",
            "rules_version": RULES_VERSION,
            "algorithm": "Maskable PPO (PyTorch CPU)",
            "checkpoint_path": str(final_ckpt),
            "updates_completed": self.updates_completed,
            "total_episodes": self.total_episodes,
            "total_env_steps": self.total_env_steps,
            "total_train_seconds": round(self.total_train_seconds, 2),
            "wall_session_seconds": round(time.perf_counter() - start_wall, 2),
            "trained_powers": [p.value for p in ALL_POWER_IDS],
            "history": self.history,
            "eval_history": self.eval_history,
            "final_vs_u0": vs_u0_dict,
        }
