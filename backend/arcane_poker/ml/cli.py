"""CLI for training, resuming, evaluating Maskable PPO models and running balance benchmarks."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import List

from arcane_poker.config.balance import ARCHETYPE_CONFIGS, ArchetypeId, RULES_VERSION
from arcane_poker.ml.baselines import HeuristicPolicy, RandomPolicy
from arcane_poker.ml.evaluate import evaluate_policy_pair
from arcane_poker.ml.model import NeuralPolicy
from arcane_poker.ml.ppo import MaskablePPOTrainer, PPOConfig


def run_full_training_suite(
    checkpoint_dir: Path,
    report_path: Path,
    general_updates: int = 45,
    archetype_updates: int = 16,
    rollout_steps: int = 1024,
    eval_pairs: int = 50,
    seed: int = 2026,
) -> dict:
    """Train general 12-power PPO policy + 4 archetype-specialized policies and save honest report."""
    checkpoint_dir.mkdir(parents=True, exist_ok=True)
    report_path.parent.mkdir(parents=True, exist_ok=True)

    # 1. General policy across all 12 powers
    gen_cfg = PPOConfig(
        experiment_name="general_ppo_v1",
        display_name="Arcane PPO Geral (12 Poderes)",
        archetype=None,
        total_updates=general_updates,
        rollout_steps=rollout_steps,
        minibatch_size=512,
        learning_rate=4e-4,
        entropy_coef=0.012,
        eval_every_updates=max(5, general_updates // 6),
        eval_pairs=eval_pairs,
        seed=seed,
    )
    gen_trainer = MaskablePPOTrainer(gen_cfg, checkpoint_dir=checkpoint_dir)
    gen_report = gen_trainer.train(verbose=True)
    gen_ckpt = checkpoint_dir / "general_ppo_v1_final.pt"

    # 2. Archetype-specialized policies initialized from general_ppo_v1
    archetype_reports: List[dict] = []
    for idx, arch in enumerate(ArchetypeId):
        acfg_meta = ARCHETYPE_CONFIGS[arch]
        cfg = PPOConfig(
            experiment_name=f"archetype_{arch.value}_v1",
            display_name=f"PPO Especializado — {acfg_meta.name}",
            archetype=arch.value,
            total_updates=archetype_updates,
            rollout_steps=rollout_steps,
            minibatch_size=512,
            learning_rate=2.5e-4,
            entropy_coef=0.010,
            eval_every_updates=max(4, archetype_updates // 2),
            eval_pairs=eval_pairs,
            seed=seed + 100 * (idx + 1),
        )
        trainer = MaskablePPOTrainer(cfg, checkpoint_dir=checkpoint_dir, init_from_checkpoint=gen_ckpt)
        rep = trainer.train(verbose=True)
        archetype_reports.append(rep)

    # 3. Diagnostic baseline sanity check: Heuristic vs Random
    heur_vs_rand = evaluate_policy_pair(
        HeuristicPolicy(),
        RandomPolicy(),
        num_pairs=eval_pairs,
        base_seed=77777,
        deterministic_a=True,
        deterministic_b=False,
    ).to_dict()

    summary = {
        "rules_version": RULES_VERSION,
        "algorithm": "Maskable PPO (PyTorch CPU)",
        "general_model": gen_report,
        "archetype_models": archetype_reports,
        "diagnostic_baselines": {
            "heuristic_vs_random": heur_vs_rand,
        },
    }
    report_path.write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8")
    return summary


def main() -> None:
    parser = argparse.ArgumentParser(description="Arcane Poker RL Training & Evaluation CLI")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_train = sub.add_parser("train-suite", help="Train general + 4 archetype PPO models")
    p_train.add_argument("--checkpoint-dir", default="training_data/checkpoints")
    p_train.add_argument("--report-path", default="reports/training_summary.json")
    p_train.add_argument("--general-updates", type=int, default=45)
    p_train.add_argument("--archetype-updates", type=int, default=16)
    p_train.add_argument("--rollout-steps", type=int, default=1024)
    p_train.add_argument("--eval-pairs", type=int, default=50)
    p_train.add_argument("--seed", type=int, default=2026)

    p_resume = sub.add_parser("resume", help="Resume training an existing checkpoint")
    p_resume.add_argument("--checkpoint", required=True)
    p_resume.add_argument("--additional-updates", type=int, default=10)

    p_eval = sub.add_parser("eval", help="Evaluate a saved checkpoint against Random and Heuristic")
    p_eval.add_argument("--checkpoint", required=True)
    p_eval.add_argument("--pairs", type=int, default=60)
    p_eval.add_argument("--seed", type=int, default=99000)

    args = parser.parse_args()
    if args.cmd == "train-suite":
        summary = run_full_training_suite(
            checkpoint_dir=Path(args.checkpoint_dir),
            report_path=Path(args.report_path),
            general_updates=args.general_updates,
            archetype_updates=args.archetype_updates,
            rollout_steps=args.rollout_steps,
            eval_pairs=args.eval_pairs,
            seed=args.seed,
        )
        gen_last = summary["general_model"]["eval_history"][-1]
        print(
            f"\n=== TRAINING SUITE COMPLETE ===\n"
            f"General PPO ({summary['general_model']['total_episodes']} eps, "
            f"{summary['general_model']['total_train_seconds']}s): "
            f"vs Random={gen_last['vs_random']['win_rate']:.3f}, "
            f"vs Heuristic={gen_last['vs_heuristic']['win_rate']:.3f}"
        )
    elif args.cmd == "resume":
        trainer = MaskablePPOTrainer.resume_from_checkpoint(args.checkpoint, args.additional_updates)
        rep = trainer.train(verbose=True)
        print(json.dumps(rep["eval_history"][-1], indent=2))
    elif args.cmd == "eval":
        pol = NeuralPolicy.load_checkpoint(args.checkpoint)
        r_rand = evaluate_policy_pair(pol, RandomPolicy(), num_pairs=args.pairs, base_seed=args.seed)
        r_heur = evaluate_policy_pair(
            pol, HeuristicPolicy(), num_pairs=args.pairs, base_seed=args.seed + 5000, deterministic_b=True
        )
        print(json.dumps({"vs_random": r_rand.to_dict(), "vs_heuristic": r_heur.to_dict()}, indent=2))


if __name__ == "__main__":
    main()
