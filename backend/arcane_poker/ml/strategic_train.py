"""Bounded local CPU training on complete strategic duels."""

from collections import Counter
from dataclasses import asdict, dataclass
import hashlib
import json
from pathlib import Path
import platform
import random
from tempfile import NamedTemporaryFile
from time import perf_counter, process_time

import numpy as np
import torch

from arcane_poker.ml.ppo_core import generalized_advantage, update_ppo
from arcane_poker.ml.strategic_env import Baseline, StrategicDuelEnv
from arcane_poker.ml.strategic_evaluate import evaluate_pair
from arcane_poker.ml.strategic_model import StrategicNeuralPolicy, checkpoint_contract, create_model, read_checkpoint
from arcane_poker.ml.strategic_scenarios import SCENARIO_VERSION, SEED_RANGES, sample_setup


@dataclass(frozen=True)
class TrainingConfig:
    seed: int = 202605
    hidden_dim: int = 128
    rollout_steps: int = 512
    ppo_epochs: int = 4
    minibatch_size: int = 128
    learning_rate: float = 3e-4
    gamma: float = 0.995
    gae_lambda: float = 0.97
    clip_eps: float = 0.2
    value_coef: float = 0.5
    entropy_coef: float = 0.015
    max_grad_norm: float = 0.5
    eval_every: int = 8
    eval_pairs: int = 4
    snapshot_every: int = 4
    checkpoint_every: int = 4
    threads: int = 2

    def __post_init__(self):
        if min(self.rollout_steps, self.minibatch_size, self.hidden_dim) < 2:
            raise ValueError("Rollout, minibatch, and hidden dimensions must be at least 2.")
        if min(self.ppo_epochs, self.eval_every, self.snapshot_every, self.checkpoint_every, self.threads) < 1:
            raise ValueError("Epochs, intervals, and CPU threads must be positive.")
        if not 0 <= self.eval_pairs <= 128:
            raise ValueError("Periodic evaluation accepts 0 to 128 seed pairs.")


def write_json(path: Path, payload: dict) -> None:
    _write_atomic(path, lambda filename: filename.write_text(
        json.dumps(payload, indent=2, ensure_ascii=False, allow_nan=False) + "\n", encoding="utf-8",
    ))


def _write_atomic(path: Path, writer) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=path.parent, suffix=".tmp", delete=False) as handle:
        scratch = Path(handle.name)
    try:
        writer(scratch)
        scratch.replace(path)
    finally:
        scratch.unlink(missing_ok=True)


def _weights_digest(model) -> str:
    fingerprint = hashlib.sha256()
    for name, param in model.state_dict().items():
        fingerprint.update(name.encode())
        fingerprint.update(param.numpy().tobytes())
    return fingerprint.hexdigest()


class StrategicTrainer:
    def __init__(self, config: TrainingConfig, output: Path):
        self.config = config
        self.output = output
        torch.set_num_threads(config.threads)
        self.model = create_model(config.hidden_dim, config.seed)
        self.optimizer = torch.optim.Adam(self.model.parameters(), lr=config.learning_rate, eps=1e-5)
        self.rng = random.Random(config.seed)
        self.shuffle = np.random.default_rng(config.seed)
        self.actions_rng = torch.Generator().manual_seed(config.seed)
        self.update = 0
        self.resumed = False
        self.steps = 0
        self.episodes = 0
        self.history: list[dict] = []
        self.validation: list[dict] = []
        self.league: dict[str, StrategicNeuralPolicy] = {}
        self.initial_weights = _weights_digest(self.model)

    @classmethod
    def resume(cls, path: Path) -> "StrategicTrainer":
        if any(p.name > path.name for p in path.parent.glob("update-*.pt")):
            raise ValueError("A newer checkpoint exists. Resume the latest or copy the checkpoint and ancestors to a new folder.")
        payload = read_checkpoint(path)
        if payload.get("scenario_version") != SCENARIO_VERSION:
            raise ValueError("The checkpoint uses a different training scenario recipe.")
        trainer = cls(TrainingConfig(**payload["config"]), path.parent)
        trainer.model.load_state_dict(payload["model"], strict=True)
        trainer.optimizer.load_state_dict(payload["optimizer"])
        trainer.rng.setstate(payload["rng"])
        trainer.shuffle.bit_generator.state = payload["shuffle"]
        trainer.actions_rng.set_state(payload["actions_rng"])
        trainer.update, trainer.steps, trainer.episodes = payload["counts"]
        trainer.resumed = True
        trainer.history = payload["history"]
        trainer.validation = payload["validation"]
        trainer.initial_weights = payload["initial_weights"]
        for name in payload["league"]:
            trainer.league[name] = StrategicNeuralPolicy.load(path.parent / name)
        return trainer

    def _name(self) -> str:
        return f"update-{self.update:06d}.pt"

    def _report(self) -> dict:
        return {
            "contract": checkpoint_contract(), "scenario_version": SCENARIO_VERSION,
            "config": asdict(self.config), "python": platform.python_version(),
            "torch": str(torch.__version__), "device": "cpu", "platform": platform.platform(),
            "training_cpu_seconds": sum(row["cpu_seconds"] for row in self.history),
            "training_wall_seconds": sum(row["wall_seconds"] for row in self.history),
            "updates": self.update, "steps": self.steps, "episodes": self.episodes,
            "checkpoint": self._name(), "initial_weights_sha256": self.initial_weights,
            "weights_sha256": _weights_digest(self.model),
            "history": self.history, "validation": self.validation,
        }

    def _save(self, *, snapshot: bool = False) -> None:
        name = self._name()
        path = self.output / name
        league = [*self.league, name][-4:] if snapshot else list(self.league)
        payload = {
            "contract": checkpoint_contract(), "scenario_version": SCENARIO_VERSION, "config": asdict(self.config),
            "model": self.model.state_dict(), "optimizer": self.optimizer.state_dict(),
            "rng": self.rng.getstate(), "shuffle": self.shuffle.bit_generator.state,
            "actions_rng": self.actions_rng.get_state(), "counts": (self.update, self.steps, self.episodes),
            "history": self.history, "validation": self.validation, "league": league,
            "initial_weights": self.initial_weights,
        }
        _write_atomic(path, lambda tmp: torch.save(payload, tmp))
        if snapshot:
            current = StrategicNeuralPolicy.load(path)
            self.league = {key: current if key == name else self.league[key] for key in league}
        write_json(self.output / "training.json", self._report())

    def _opponent(self):
        kind = self.rng.choices(("random", "passive", "strategic", "styled", "league"),
                                (25, 15, 25, 25, 10), k=1)[0]
        if kind == "league" and self.league:
            return kind, self.rng.choice(list(self.league.values()))
        if kind == "league":
            kind = "styled"
        return kind, Baseline(kind)

    def _validate(self) -> None:
        if not self.config.eval_pairs:
            return
        policy = StrategicNeuralPolicy(self.model)
        entries = {}
        for kind in ("random", "strategic", "styled"):
            entries[kind] = evaluate_pair(
                policy, Baseline(kind), pairs=self.config.eval_pairs,
                split="validation", seed=1_013_052_202,
            )
        self.validation.append({"update": self.update, "groups": entries})

    @torch.no_grad()
    def _choose_training(self, obs, mask):
        logits, value = self.model(torch.from_numpy(obs).unsqueeze(0))
        log_probs = logits[0].masked_fill(~torch.from_numpy(mask), -torch.inf).log_softmax(-1)
        index = int(torch.multinomial(log_probs.exp(), 1, generator=self.actions_rng).item())
        return index, float(log_probs[index]), float(value[0])

    def _train_once(self) -> dict:
        self.model.eval()
        columns = ([], [], [], [], [], [], [])
        opponents = Counter()
        results = Counter()
        while len(columns[0]) < self.config.rollout_steps:
            seed = self.rng.randrange(*SEED_RANGES["train"])
            setup = sample_setup(seed, "train", self.episodes)
            kind, opponent = self._opponent()
            opponents[kind] += 1
            env = StrategicDuelEnv(setup, seed=seed, learner=self.episodes % 2, opponent=opponent,
                                   starting_player=self.rng.randrange(2))
            while env.view is not None:
                obs, mask = env.observe()
                index, logp, value = self._choose_training(obs, mask)
                reward, done = env.step(index)
                for column, item in zip(columns, (obs, mask, index, logp, value, reward, done), strict=True):
                    column.append(item)
            self.episodes += 1
            results[{1: "win", -1: "loss", 0: "draw"}[int(reward)]] += 1
        observations, masks, actions, logp, values, rewards, terminal = (
            np.asarray(column, dtype=dtype)
            for column, dtype in zip(columns, (np.float32, np.bool_, np.int64, np.float32,
                                               np.float32, np.float32, np.float32), strict=True)
        )
        advantages, returns = generalized_advantage(
            rewards, values, terminal, 0.0, self.config.gamma, self.config.gae_lambda,
        )
        losses = update_ppo(
            self.model, self.optimizer, self.config, torch.device("cpu"), observations, masks, actions,
            logp, advantages, returns, shuffle=self.shuffle.shuffle,
        )
        self.steps += len(actions)
        return {"rollout_steps": len(actions), "opponents": dict(opponents), "outcomes": dict(results), **losses}

    def fit(self, target: int, max_seconds: float | None = None) -> dict:
        if target <= self.update or (max_seconds is not None and max_seconds <= 0):
            raise ValueError("Target must advance training and any wall limit must be positive.")
        started = perf_counter()
        if self.update == 0 and not self.resumed:
            if any(self.output.glob("update-*.pt")):
                raise FileExistsError("The output already contains checkpoints.")
            self._validate()
            self._save()
        while self.update < target:
            wall, cpu = perf_counter(), process_time()
            stats = self._train_once()
            self.update += 1
            row = {"update": self.update, "steps": self.steps, "episodes": self.episodes, **stats,
                   "wall_seconds": perf_counter() - wall, "cpu_seconds": process_time() - cpu}
            self.history.append(row)
            print(json.dumps(row, allow_nan=False), flush=True)
            if self.update % self.config.eval_every == 0:
                self._validate()
            snapshot = self.update % self.config.snapshot_every == 0
            expired = max_seconds is not None and perf_counter() - started >= max_seconds
            if snapshot or self.update % self.config.checkpoint_every == 0 or self.update == target or expired:
                self._save(snapshot=snapshot)
            if expired:
                break
        return self._report()
