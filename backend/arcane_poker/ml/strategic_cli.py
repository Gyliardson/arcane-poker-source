"""Train, resume, select, and evaluate local strategic Maskable PPO checkpoints."""

import argparse
from hashlib import sha256
import json
from pathlib import Path

import torch

from arcane_poker.ml.strategic_env import Baseline
from arcane_poker.ml.strategic_evaluate import evaluate_pair
from arcane_poker.ml.strategic_model import StrategicNeuralPolicy, checkpoint_contract, read_checkpoint
from arcane_poker.ml.strategic_train import StrategicTrainer, TrainingConfig, write_json


def select_update(training: dict) -> int:
    available = [row for row in training["validation"] if row["update"] > 0]
    if not available:
        raise ValueError("The run has no validation metric for checkpoint selection.")

    def rank(row: dict) -> tuple[float, float, int]:
        groups = row["groups"]
        score = (groups["strategic"]["win_rate"] + groups["styled"]["win_rate"]) / 2
        return score, groups["random"]["win_rate"], -row["update"]

    return max(available, key=rank)["update"]


def _evaluate(args) -> None:
    torch.set_num_threads(args.threads)
    candidate = StrategicNeuralPolicy.load(args.checkpoint)
    groups = {kind: (Baseline(kind), False) for kind in ("random", "passive", "strategic", "styled")}
    for name, path in (("untrained", args.untrained), ("peer", args.peer)):
        if path:
            groups[name] = (StrategicNeuralPolicy.load(path), True)
    results = {}
    for name, (opponent, deterministic) in groups.items():
        results[name] = evaluate_pair(
            candidate, opponent, pairs=args.pairs, split="final", seed=args.seed,
            deterministic=(True, deterministic),
        )
        print(json.dumps({"group": name, "outcomes": results[name]["outcomes"]}), flush=True)
    # Independent control: test the Goal 04 heuristic on the same setups and schedules.
    for name in ("random", "passive", "styled"):
        results[f"goal04_vs_{name}"] = evaluate_pair(
            Baseline(), Baseline(name), pairs=args.pairs, split="final", seed=args.seed,
        )
    checkpoint = read_checkpoint(args.checkpoint)
    write_json(args.output, {
        "contract": checkpoint_contract(), "config": checkpoint["config"], "update": checkpoint["counts"][0],
        "checkpoint": args.checkpoint.name, "sha256": sha256(args.checkpoint.read_bytes()).hexdigest(),
        "opponent_checkpoints": {name: {"name": path.name, "sha256": sha256(path.read_bytes()).hexdigest()}
                                 for name, path in (("untrained", args.untrained), ("peer", args.peer)) if path},
        "groups": results,
    })


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    tasks = parser.add_subparsers(dest="task", required=True)
    train = tasks.add_parser("train")
    train.add_argument("--output", type=Path, required=True)
    train.add_argument("--updates", type=int, required=True)
    train.add_argument("--rollout-steps", type=int, default=512)
    train.add_argument("--eval-pairs", type=int, default=4)
    train.add_argument("--seed", type=int, default=202605)
    train.add_argument("--threads", type=int, default=2)
    train.add_argument("--max-seconds", type=float)
    resume = tasks.add_parser("resume")
    resume.add_argument("--checkpoint", type=Path, required=True)
    resume.add_argument("--additional-updates", type=int, required=True)
    resume.add_argument("--max-seconds", type=float)
    select = tasks.add_parser("select")
    select.add_argument("--training", type=Path, required=True)
    evaluate = tasks.add_parser("evaluate")
    evaluate.add_argument("--checkpoint", type=Path, required=True)
    evaluate.add_argument("--untrained", type=Path)
    evaluate.add_argument("--peer", type=Path)
    evaluate.add_argument("--output", type=Path, required=True)
    evaluate.add_argument("--pairs", type=int, default=24)
    evaluate.add_argument("--seed", type=int, default=1_673_050_527)
    evaluate.add_argument("--threads", type=int, default=2)
    args = parser.parse_args()
    if args.task == "train":
        config = TrainingConfig(seed=args.seed, rollout_steps=args.rollout_steps,
                                eval_pairs=args.eval_pairs, threads=args.threads)
        StrategicTrainer(config, args.output).fit(args.updates, args.max_seconds)
    elif args.task == "resume":
        trainer = StrategicTrainer.resume(args.checkpoint)
        trainer.fit(trainer.update + args.additional_updates, args.max_seconds)
    elif args.task == "select":
        training = json.loads(args.training.read_text(encoding="utf-8"))
        update = select_update(training)
        print(args.training.parent / f"update-{update:06d}.pt")
    else:
        _evaluate(args)


if __name__ == "__main__":
    main()
