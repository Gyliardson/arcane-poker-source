"""Goal 05 tests for orthogonal competence levels, style identity, manifest qualification, and fallback."""

from __future__ import annotations

from dataclasses import replace
from hashlib import sha256
import json
from pathlib import Path
import random

import pytest
import torch

from arcane_poker.config.balance import PowerId as P
from arcane_poker.lab.engine import LabMatchEngine
from arcane_poker.lab.grimoire_builds import BUILDS
from arcane_poker.lab.policies import (
    COMPETENCE_LEVELS,
    COMPETENCE_PROFILES,
    choose_grimoire_reserve,
    get_lab_policy,
)
from arcane_poker.lab.power_catalog import GRIMOIRE_CONDITION
from arcane_poker.lab.variants import resolve_power_condition
from arcane_poker.ml.strategic_encoding import Adaptation, legal_decisions
from arcane_poker.ml.strategic_env import Baseline, DuelSeat, DuelSetup, StrategicDuelEnv
from arcane_poker.ml.strategic_model import StrategicNeuralPolicy, checkpoint_contract, create_model
from arcane_poker.progression.journey_manager import JourneySessionManager
from arcane_poker.progression.models import NodeKind
from arcane_poker.progression.opponents import get_journey_opponent_policy, resolve_opponent_competence
from arcane_poker.progression.strategic_rival import ExpeditionPolicy

STYLES = ("pressao", "previsao", "economia", "defesa", "sabotagem", "manipulacao", "preparo", "adaptacao")


def test_competence_tiers_are_orthogonal_information_safe_and_preserve_style_divergence():
    config = resolve_power_condition(GRIMOIRE_CONDITION)
    formation = (P.INVESTIDA_ARCANA, P.PRESSAGIO, P.CATALISADOR, P.ESCOLHA_ARCANA, P.ANCORA, P.SILENCIO)

    for style in STYLES:
        assert get_journey_opponent_policy(style) is get_journey_opponent_policy(style, "veterano")
        for level in COMPETENCE_LEVELS:
            policy = get_journey_opponent_policy(style, level)
            assert policy.competence == COMPETENCE_PROFILES[level]

    # Hidden opponent hand cards & sealed card cannot affect any competence tier's deterministic decision.
    for level in COMPETENCE_LEVELS:
        for style in ("pressao", "defesa", "preparo", "adaptacao"):
            policy = get_journey_opponent_policy(style, level)
            for seed in range(6):
                m1 = LabMatchEngine.create_match(config, formation, formation, seed, starting_player=0)
                m2 = LabMatchEngine.create_match(config, formation, formation, seed, starting_player=0)
                # Mutate hidden opponent cards in m2 without altering viewer 0's authorized view
                h1 = m1.current_hand
                h2 = m2.current_hand
                h2.players[1].hand = list(reversed(h2.players[1].hand))
                v1 = LabMatchEngine.get_authorized_view(m1, viewer_id=0)
                v2 = LabMatchEngine.get_authorized_view(m2, viewer_id=0)
                assert v1.my_hand == v2.my_hand
                a1 = policy.select_action(v1, random.Random(seed), deterministic=True)
                a2 = policy.select_action(v2, random.Random(seed), deterministic=True)
                assert a1 == a2 and a1 in v1.legal_actions
                assert h1.players[1].hand != h2.players[1].hand or len(set(h2.players[1].hand)) == 1

    # Contrasting styles must stay distinct at every competence level.
    sample_formations = (
        (P.SILENCIO, P.PRESSAGIO, P.CATALISADOR, P.ESCOLHA_ARCANA, P.ANCORA, P.DESORIENTAR),
        BUILDS["agressiva"][1],
        BUILDS["controle"][1],
        BUILDS["economica"][1],
        BUILDS["hibrida"][1],
    )
    driver = get_lab_policy("strategic")
    for level in COMPETENCE_LEVELS:
        for s_a, s_b in (("pressao", "preparo"), ("defesa", "sabotagem"), ("economia", "manipulacao")):
            p_a = get_journey_opponent_policy(s_a, level)
            p_b = get_journey_opponent_policy(s_b, level)
            diffs = 0
            for idx in range(25):
                form = sample_formations[idx % len(sample_formations)]
                m = LabMatchEngine.create_match(config, form, form, idx + 10, starting_player=0)
                for _ in range(10):
                    if m.is_finished:
                        break
                    if m.awaiting_next_hand:
                        for seat in (0, 1):
                            LabMatchEngine.confirm_grimoire(m, seat, m.hand_number, None)
                        continue
                    actor, _ = LabMatchEngine.get_decision_context(m)
                    assert actor is not None
                    view = LabMatchEngine.get_authorized_view(m, viewer_id=actor)
                    if len(view.legal_actions) > 1 and p_a.select_action(
                        view, random.Random(idx), deterministic=True
                    ) != p_b.select_action(view, random.Random(idx), deterministic=True):
                        diffs += 1
                    LabMatchEngine.step(m, actor, driver.select_action(view, random.Random(idx), deterministic=False))
            assert diffs >= 2, f"Styles {s_a} vs {s_b} collapsed at competence {level}"

    with pytest.raises(ValueError, match="competência"):
        get_journey_opponent_policy("pressao", "inexistente")
    assert get_journey_opponent_policy(None) is get_lab_policy("strategic")


def test_chronicles_and_expedition_competence_progression():
    order = {name: idx for idx, name in enumerate(COMPETENCE_LEVELS)}

    assert COMPETENCE_LEVELS == ("iniciante", "tatico", "veterano")

    # Chronicles preserve an introductory Claustro and graduate through the 3 domains.
    assert resolve_opponent_competence("chronicle", 1, NodeKind.DUEL, "c1_gate") == "iniciante"
    assert resolve_opponent_competence("chronicle", 1, NodeKind.DUEL, "c1_duel_mid") == "iniciante"
    assert resolve_opponent_competence("chronicle", 1, NodeKind.ELITE, "c1_elite") == "tatico"
    assert resolve_opponent_competence("chronicle", 1, NodeKind.BOSS, "c1_guardian") == "tatico"
    assert resolve_opponent_competence("chronicle", 2, NodeKind.BOSS, "c2_guardian") == "tatico"
    assert resolve_opponent_competence("chronicle", 3, NodeKind.BOSS, "c3_guardian") == "veterano"

    # Expeditions progress monotonically across node tiers and Acts 1..5.
    for act in range(1, 6):
        d = order[resolve_opponent_competence("expedition", act, NodeKind.DUEL)]
        e = order[resolve_opponent_competence("expedition", act, NodeKind.ELITE)]
        b = order[resolve_opponent_competence("expedition", act, NodeKind.BOSS)]
        assert d <= e <= b
    for kind in (NodeKind.DUEL, NodeKind.ELITE, NodeKind.BOSS):
        acts = [order[resolve_opponent_competence("expedition", act, kind)] for act in range(1, 6)]
        assert acts == sorted(acts)
    assert resolve_opponent_competence("expedition", 1, NodeKind.DUEL) == "iniciante"
    assert resolve_opponent_competence("expedition", 1, NodeKind.BOSS) == "tatico"
    assert resolve_opponent_competence("expedition", 2, NodeKind.DUEL) == "tatico"
    assert resolve_opponent_competence("expedition", 2, NodeKind.BOSS) == "veterano"
    assert resolve_opponent_competence("expedition", 3, NodeKind.BOSS) == "veterano"

    # Beginner tier keeps opening grimoire intact while veteran adapts when reserves improve matchup.
    form = (P.PRESSAGIO, P.OLHO_ARCANO, P.TRANSMUTACAO, P.PACTO_ARCANO, P.ESCUDO_ARCANO, P.ANCORA)
    setup = DuelSetup((DuelSeat(form, style="defesa"), DuelSeat(BUILDS["agressiva"][1], style="pressao")))
    env = StrategicDuelEnv(setup, seed=42, learner=0, opponent=Baseline("strategic"))
    # Play hand 1 to awaiting_next_hand
    while env.view is not None and not env.view.awaiting_next_hand:
        _, done = env.step(env.select_index(Baseline("strategic"), random.Random(42), True))
        if done:
            break
    if env.view is not None and env.view.awaiting_next_hand:
        view_adapt = replace(env.view, opp_known_powers=(P.DESORIENTAR, P.REESCREVER_DESTINO))
        assert choose_grimoire_reserve(view_adapt, get_journey_opponent_policy("defesa", "iniciante"), random.Random(1)) is None
        assert choose_grimoire_reserve(view_adapt, get_journey_opponent_policy("defesa", "veterano"), random.Random(1)) is not None


def _write_qualified_manifest(root: Path, *, eval_overrides: dict | None = None, role: str = "expedition") -> tuple[Path, str]:
    root.mkdir(parents=True, exist_ok=True)
    ckpt_path = root / "qualified.pt"
    eval_path = root / "evaluation.json"
    manifest_path = root / "manifest.json"
    model = create_model(hidden_dim=16, seed=7)
    torch.save({
        "contract": checkpoint_contract(),
        "config": {"hidden_dim": 16},
        "model": model.state_dict(),
        "counts": [4, 128, 8],
    }, ckpt_path)
    digest = sha256(ckpt_path.read_bytes()).hexdigest()
    eval_payload = {
        "contract": checkpoint_contract(),
        "sha256": digest,
        "update": 4,
        "checkpoint": ckpt_path.name,
        "groups": {
            "strategic": {
                "split": "final",
                "pairs": 24,
                "win_interval_95": [0.54, 0.78],
                "decision_latency_ms": {"median": 1.2, "p95": 4.5},
                "candidate_deterministic": True,
            },
            "styled": {
                "split": "final",
                "pairs": 24,
                "win_interval_95": [0.52, 0.75],
                "decision_latency_ms": {"median": 1.3, "p95": 5.0},
                "candidate_deterministic": True,
            },
        },
    }
    if eval_overrides:
        eval_payload.update(eval_overrides)
    eval_path.write_text(json.dumps(eval_payload, indent=2), encoding="utf-8")
    manifest_path.write_text(
        json.dumps({"role": role, "checkpoint": ckpt_path.name, "evaluation": eval_path.name}),
        encoding="utf-8",
    )
    return manifest_path, digest


def test_expedition_manifest_qualification_compatibility_and_fallback(tmp_path):
    # Pilot checkpoint (if present locally) must NOT pass Expedition qualification thresholds.
    pilot_eval = Path("training_data/goal05/pilot/evaluation-detailed.json")
    pilot_ckpt = Path("training_data/goal05/pilot/update-000008.pt")
    if pilot_eval.is_file() and pilot_ckpt.is_file():
        probe_dir = tmp_path / "pilot_probe"
        probe_dir.mkdir()
        (probe_dir / "manifest.json").write_text(
            json.dumps({
                "role": "expedition",
                "checkpoint": str(pilot_ckpt.resolve()),
                "evaluation": str(pilot_eval.resolve()),
            }),
            encoding="utf-8",
        )
        assert ExpeditionPolicy.load(str(probe_dir / "manifest.json")) is None

    # Valid synthetic qualified manifest loads and integrates into Expedition (never Chronicles).
    manifest_path, digest = _write_qualified_manifest(tmp_path)
    loaded = ExpeditionPolicy.load(str(manifest_path))
    assert loaded is not None and loaded.digest == digest

    # Invalid manifests are rejected cleanly.
    bad_role, _ = _write_qualified_manifest(tmp_path / "bad_role", role="chronicle")
    assert ExpeditionPolicy.load(str(bad_role)) is None
    bad_ci, _ = _write_qualified_manifest(
        tmp_path / "bad_ci",
        eval_overrides={
            "groups": {
                "strategic": {
                    "split": "final", "pairs": 24, "win_interval_95": [0.49, 0.75],
                    "decision_latency_ms": {"p95": 5.0}, "candidate_deterministic": True,
                },
                "styled": {
                    "split": "final", "pairs": 24, "win_interval_95": [0.55, 0.80],
                    "decision_latency_ms": {"p95": 5.0}, "candidate_deterministic": True,
                },
            }
        },
    )
    assert ExpeditionPolicy.load(str(bad_ci)) is None
    bad_contract, _ = _write_qualified_manifest(
        tmp_path / "bad_contract",
        eval_overrides={"contract": {**checkpoint_contract(), "obs_dim": 999}},
    )
    assert ExpeditionPolicy.load(str(bad_contract)) is None

    # Integration with JourneySessionManager + reload + Chronicle isolation + runtime fallback.
    mgr = JourneySessionManager(tmp_path / "save", expedition_policy=loaded)
    exp = mgr.start_new_journey(777, mode="expedition")
    exp = mgr.pick_starter_core(exp["starter"]["core_offers"][0]["core_id"], mode="expedition")
    for _ in range(3):
        exp = mgr.pick_starter_draft(exp["starter"]["draft_offers"][0]["power_id"], mode="expedition")
    duel_node = next(
        nid for nid in exp["act_map"]["available_node_ids"]
        if next(n for n in exp["nodes"] if n["node_id"] == nid)["kind"] == "duel"
    )
    mgr.travel_to_node(duel_node, mode="expedition")
    mgr.start_duel(mode="expedition")
    assert mgr._slot("expedition").run.match_strategic_policy == digest

    # Reload without manifest must fall back transparently to heuristic without crashing.
    reloaded = JourneySessionManager(tmp_path / "save", expedition_policy=None)
    assert reloaded._slot("expedition").run.match_strategic_policy == digest
    match = reloaded._slot("expedition").active_match
    view0 = LabMatchEngine.get_authorized_view(match, 0)
    reloaded.submit_match_action(view0.legal_actions[0].to_dict(), mode="expedition")
    assert reloaded._slot("expedition").run.match_strategic_policy is None

    # Chronicles never attach the expedition strategic manifest.
    chr_data = mgr.start_new_journey(202601, mode="chronicle")
    chr_data = mgr.pick_starter_core(chr_data["starter"]["core_offers"][0]["core_id"], mode="chronicle")
    for _ in range(3):
        chr_data = mgr.pick_starter_draft(chr_data["starter"]["draft_offers"][0]["power_id"], mode="chronicle")
    mgr.travel_to_node("c1_gate", mode="chronicle")
    mgr.start_duel(mode="chronicle")
    assert mgr._slot("chronicle").run.match_strategic_policy is None


def test_journey_merchant_preserves_rng_calls_and_balance_when_stock_repeats(tmp_path):
    mgr = JourneySessionManager(tmp_path)
    data = mgr.start_new_journey(101, mode="expedition")
    data = mgr.pick_starter_core(data["starter"]["core_offers"][0]["core_id"], mode="expedition")
    for _ in range(3):
        data = mgr.pick_starter_draft(data["starter"]["draft_offers"][0]["power_id"], mode="expedition")

    run = mgr._slot("expedition").run
    run.build.inventory.collection = list(P)[:12]
    run.build.inventory.grimoire = tuple(run.build.inventory.collection[:6])
    from arcane_poker.progression.artifacts import ARTIFACT_CATALOG
    from arcane_poker.progression.upgrades import BUILD_UPGRADE_CATALOG, get_power_upgrade_options

    run.build.owned_artifacts = list(ARTIFACT_CATALOG)
    run.build.build_upgrades = list(BUILD_UPGRADE_CATALOG)
    run.build.power_upgrades = {
        power.value: get_power_upgrade_options(power.value)[0].upgrade_id
        for power in run.build.inventory.collection
    }
    run.build.fragments = 400
    run.build.free_rerolls = 1

    merchant_node = next(n["node_id"] for n in data["nodes"] if n["kind"] == "merchant")
    from arcane_poker.progression.models import JourneyStage
    from arcane_poker.progression.merchant import generate_merchant_stock

    run.act_map.current_node_id = merchant_node
    run.merchant_state = generate_merchant_stock(
        run.build, rng=mgr._next_rng(run, 300), act=5, lives=run.lives, max_lives=run.max_lives, node_id=merchant_node
    )
    run.stage = JourneyStage.MERCHANT
    payload = mgr.build_payload(mode="expedition")
    assert payload["merchant"]["can_reroll"] is False
    assert payload["merchant"]["reroll_unavailable_reason"]

    rng_calls_before = run.rng_calls
    with pytest.raises(ValueError, match="Sem ofertas diferentes"):
        mgr.reroll_merchant(mode="expedition")
    assert run.rng_calls == rng_calls_before
    assert run.build.fragments == 400
    assert run.build.free_rerolls == 1
