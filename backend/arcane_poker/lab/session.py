"""Isolated session & telemetry controller for Strategic Lab P01."""

from __future__ import annotations

import hashlib
import json
import logging
import random
import secrets
import time
from time import perf_counter_ns
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path
from threading import RLock
from typing import Any, Dict, List, Optional, Sequence

from arcane_poker.player_text import PlayerText
from arcane_poker.config.balance import ALL_POWER_IDS, ARCHETYPE_CONFIGS, POWER_SPECS, ArchetypeId, PowerId
from arcane_poker.engine.actions import Action, ActionType, DecisionType, IllegalActionError
from arcane_poker.engine.duel_rules import ConcentrateMode
from arcane_poker.lab.engine import LabMatchEngine, LabMatchState
from arcane_poker.lab.grimoire import FORMATION_SIZE
from arcane_poker.lab.grimoire_builds import BUILDS
from arcane_poker.lab.power_catalog import (
    CONDITIONS, GRIMOIRE, GRIMOIRE_CONDITION, GRIMOIRE_LEGACY_CD2, GRIMOIRE_PILOTS, GRIMOIRE_VERSION, GRIMOIRE_VERSIONS, INVESTIDA,
    P03_2A_VERSION, PLANNED_POWERS, power_condition, power_ids, power_spec, power_text_id,
)
from arcane_poker.lab.policies import choose_grimoire_reserve, describe_lab_policy, get_lab_policy
from arcane_poker.lab.scenarios import LAB_SCENARIOS, ORDERED_SCENARIO_IDS
from arcane_poker.lab.variants import (
    LAB_VARIANTS,
    ORDERED_VARIANT_IDS,
    LabRuleConfig,
    get_power_valid_phase_indices,
    get_power_valid_phase_labels,
    resolve_variant_config,
    resolve_power_condition,
)


from arcane_poker.persistence.compatibility import (
    GRIMOIRE_SNAPSHOT_VERSION, LEGACY_GRIMOIRE_RULES_VERSION, STRATEGIC_REPLAY_VERSION,
    IncompatibleSnapshot, SnapshotProblem, SnapshotReadUnavailable, SnapshotRecovery,
    replay_trace, require_version, restore_rng, snapshot_object,
)
from arcane_poker.persistence.json_files import write_json_atomic as _atomic_write_json
from arcane_poker.persistence.journey_snapshots import JourneySnapshots

logger = logging.getLogger(__name__)


@dataclass
class LabSessionConfig:
    variant_id: str = "hybrid_5p_6c"
    scenario_id: str = "random_free"
    seed: int = 6247496
    p0_powers: tuple[PowerId, ...] = (PowerId.PRESSAGIO, PowerId.TRANSMUTACAO, PowerId.ESCUDO_ARCANO)
    opponent_archetype: ArchetypeId = ArchetypeId.CALCULISTA
    opponent_policy_id: str = "heuristic"
    opponent_powers: Optional[tuple[PowerId, ...]] = None
    sealed_reveal_phase_index: Optional[int] = -999
    max_powers_per_hand: Optional[int] = -999
    single_use_powers_per_hand: Optional[bool] = None
    allow_sealed_power_exception: Optional[bool] = None
    hands_to_win_match: int = 2
    arcana_recovery: Optional[int] = None
    concentrate_mode: ConcentrateMode = "once"
    max_arcana: Optional[int] = None
    power_condition: Optional[str] = None
    rules_version: Optional[str] = None
    open_reproduction: bool = False

    def to_dict(self) -> dict:
        return {
            "variant_id": self.variant_id,
            **({
                "power_condition": self.power_condition,
                "rules_version": self.rules_version,
                "open_reproduction": self.open_reproduction,
            } if self.power_condition else {}),
            "scenario_id": self.scenario_id,
            "seed": self.seed,
            "p0_powers": [p.value for p in self.p0_powers],
            "opponent_archetype": self.opponent_archetype.value,
            "opponent_policy_id": self.opponent_policy_id,
            "opponent_powers": [p.value for p in self.opponent_powers] if self.opponent_powers else None,
            "sealed_reveal_phase_index": self.sealed_reveal_phase_index,
            "max_powers_per_hand": self.max_powers_per_hand,
            "single_use_powers_per_hand": self.single_use_powers_per_hand,
            "allow_sealed_power_exception": self.allow_sealed_power_exception,
            "hands_to_win_match": self.hands_to_win_match,
            "arcana_recovery": self.arcana_recovery,
            "concentrate_mode": self.concentrate_mode,
            "max_arcana": self.max_arcana,
        }

    @classmethod
    def from_dict(cls, data: dict) -> "LabSessionConfig":
        return cls(
            variant_id=str(data.get("variant_id", "hybrid_5p_6c")),
            scenario_id=str(data.get("scenario_id", "random_free")),
            seed=int(data.get("seed", 6247496)),
            p0_powers=tuple(PowerId(p) for p in data.get("p0_powers", ["pressagio", "transmutacao", "escudo_arcano"])),
            opponent_archetype=ArchetypeId(data.get("opponent_archetype", "calculista")),
            opponent_policy_id=str(data.get("opponent_policy_id", "heuristic")),
            opponent_powers=(
                tuple(PowerId(p) for p in data["opponent_powers"])
                if data.get("opponent_powers")
                else None
            ),
            sealed_reveal_phase_index=data.get("sealed_reveal_phase_index", -999),
            max_powers_per_hand=data.get("max_powers_per_hand", -999),
            # P01 replays keep the legality under which their action trace was recorded.
            single_use_powers_per_hand=data.get("single_use_powers_per_hand", True),
            allow_sealed_power_exception=data.get("allow_sealed_power_exception"),
            hands_to_win_match=int(data.get("hands_to_win_match", 2)),
            arcana_recovery=data.get("arcana_recovery"),
            concentrate_mode=data.get("concentrate_mode", "once"),
            max_arcana=data.get("max_arcana"),
            power_condition=data.get("power_condition"),
            rules_version=data.get("rules_version"),
            open_reproduction=data.get("open_reproduction", False),
        )

    def resolve_rules(self) -> LabRuleConfig:
        if self.power_condition is not None or self.rules_version is not None:
            if self.power_condition is None:
                raise SnapshotProblem("Missing power condition")
            if self.power_condition == GRIMOIRE_CONDITION and self.rules_version == LEGACY_GRIMOIRE_RULES_VERSION:
                return resolve_power_condition(GRIMOIRE_LEGACY_CD2)
            rules = resolve_power_condition(self.power_condition)
            require_version(self.rules_version, rules.rules_version)
            return rules
        return resolve_variant_config(
            self.variant_id,
            sealed_reveal_phase_index=self.sealed_reveal_phase_index,
            max_powers_per_hand=self.max_powers_per_hand,
            single_use_powers_per_hand=self.single_use_powers_per_hand,
            allow_sealed_power_exception=self.allow_sealed_power_exception,
            hands_to_win_match=self.hands_to_win_match,
            arcana_recovery=self.arcana_recovery,
            concentrate_mode=self.concentrate_mode,
            max_arcana=self.max_arcana,
        )


def _select_opponent_powers(archetype: ArchetypeId, seed: int) -> tuple[PowerId, PowerId, PowerId]:
    cfg = ARCHETYPE_CONFIGS[archetype]
    sig = list(cfg.signature_powers)
    if len(sig) >= 3:
        return (sig[0], sig[1], sig[2])
    rng = random.Random(seed ^ 0x4F2A)
    pool = sig + [p for p in cfg.secondary_powers if p not in sig]
    return tuple(pool[:3])  # type: ignore[return-value]


def _grimoire_rival(archetype: ArchetypeId) -> dict:
    cfg = ARCHETYPE_CONFIGS[archetype]
    return {
        "id": archetype.value, "name": f"Rival {cfg.name}", "title": cfg.title,
        "description": cfg.description, "known_powers": [cfg.signature_powers[0].value],
    }


class LabSessionManager:
    """Manages playable Strategic Lab sessions isolated under data/lab_p01."""

    def __init__(self, lab_dir: Path | str, *, isolated: bool = False, snapshots: JourneySnapshots | None = None) -> None:
        self.lab_dir = Path(lab_dir)
        self.isolated = isolated
        self.snapshots = snapshots
        if not isolated:
            self.lab_dir.mkdir(parents=True, exist_ok=True)
        self.active_file = self.lab_dir / "active_lab_session.json"
        self.telemetry_file = self.lab_dir / "telemetry.jsonl"
        self.lock = RLock()
        self.session_config: Optional[LabSessionConfig] = None
        self.active_match: Optional[LabMatchState] = None
        self._ai_rng: Optional[random.Random] = None
        self._last_step_events: List[dict] = []
        self._match_nonce: Optional[str] = None
        self._current_hand_start_ts: Optional[float] = None
        self._recorded_hand_count: int = 0
        self.snapshot_recovery: SnapshotRecovery | None = None
        self._loaded = False
        if not isolated:
            try:
                self.load_snapshot()
            except OSError:
                logger.warning("Could not read a local duel snapshot")

    def load_snapshot(self) -> None:
        if not self._loaded:
            self._restore_from_disk()
            self._loaded = True

    def _restore_from_disk(self) -> None:
        raw = None
        self.snapshot_recovery = None
        try:
            if self.snapshots is not None:
                raw = self.snapshots.read("grimoire")
                if raw is None:
                    return
            else:
                try:
                    source = self.active_file.read_bytes()
                except FileNotFoundError:
                    return
                try:
                    raw = json.loads(source.decode("utf-8"))
                except ValueError as exc:
                    raise SnapshotProblem("Invalid duel snapshot", source=source) from exc
            raw = snapshot_object(raw)
            require_version(raw.get("schema_version", 1), GRIMOIRE_SNAPSHOT_VERSION)
            require_version(raw.get("replay_version", 1), STRATEGIC_REPLAY_VERSION)
            cfg = LabSessionConfig.from_dict(snapshot_object(raw["config"]))
            rule_cfg = cfg.resolve_rules()
            if self.isolated:
                if type(raw["config"]["seed"]) is not int or type(raw["hand_number"]) is not int:
                    raise SnapshotProblem("Invalid duel replay coordinates")
                if type(raw["starting_player"]) is not int or raw["starting_player"] not in (0, 1):
                    raise SnapshotProblem("Invalid duel starting player")
                if cfg.power_condition != GRIMOIRE_CONDITION or cfg.open_reproduction:
                    raise IncompatibleSnapshot("Unsupported standalone duel configuration")
                # The original v4 writer recorded rules only inside config.
                outer_version = raw.get("rules_version", LEGACY_GRIMOIRE_RULES_VERSION
                                        if cfg.rules_version == LEGACY_GRIMOIRE_RULES_VERSION else None)
                require_version(outer_version, rule_cfg.rules_version)
            p1_pow = tuple(PowerId(p) for p in raw["p1_powers"])
            replayed = LabMatchEngine.replay_match(
                config=rule_cfg,
                p0_powers=cfg.p0_powers,
                p1_powers=p1_pow,
                match_seed=cfg.seed,
                starting_player=int(raw.get("starting_player", 0)),
                scenario_id=cfg.scenario_id,
                p0_initial_scouted_powers=() if cfg.power_condition else (cfg.p0_powers[0],),
                p1_initial_scouted_powers=(p1_pow[0],) if rule_cfg.uses_grimoire or not cfg.power_condition else (),
                action_trace=replay_trace(raw["action_trace"] if self.isolated else raw.get("action_trace", [])),
                hand_number=raw.get("hand_number"),
            )
            rng = random.Random(cfg.seed ^ 0xA1B2C3)
            restore_rng(rng, raw.get("opponent_rng_state"))
            self._match_nonce = raw.get("match_nonce") or (secrets.token_hex(16) if cfg.power_condition else None)
            self.session_config = cfg
            self.active_match = replayed
            self._ai_rng = rng
            self._current_hand_start_ts = raw.get("hand_started_at")
            self._recorded_hand_count = len(replayed.hand_telemetry_records)
        except (ValueError, TypeError, LookupError, AttributeError, OverflowError, IllegalActionError) as exc:
            self.snapshot_recovery = SnapshotRecovery.from_error(str(self.lab_dir), raw, exc)
            logger.warning("Duel snapshot cannot be restored (%s)", self.snapshot_recovery.kind)
        except OSError as exc:
            raise SnapshotReadUnavailable("Could not read duel snapshot") from exc

    def _persist(self) -> None:
        if self.session_config is None or self.active_match is None:
            if self.snapshots is not None:
                self.snapshots.delete("grimoire")
            elif self.active_file.exists():
                self.active_file.unlink()
            return
        payload = {
            "schema_version": GRIMOIRE_SNAPSHOT_VERSION,
            "replay_version": STRATEGIC_REPLAY_VERSION,
            "config": self.session_config.to_dict(),
            "rules_version": self.active_match.config.rules_version,
            **({"match_nonce": self._match_nonce} if self.session_config.power_condition else {}),
            "starting_player": self.active_match.starting_player,
            "p1_powers": [p.value for p in self.session_config.opponent_powers or self.active_match.equipped_powers[1]],
            "action_trace": self.active_match.action_trace,
            "hand_number": self.active_match.hand_number,
            "opponent_rng_state": self._ai_rng.getstate() if self._ai_rng is not None else None,
            "hand_started_at": self._current_hand_start_ts,
        }
        if self.snapshots is not None:
            self.snapshots.write("grimoire", payload)
        else:
            _atomic_write_json(self.active_file, payload)
        self.snapshot_recovery = None

    @contextmanager
    def power_transaction(self):
        """Restore the last atomically persisted state after a failed experimental command."""
        with self.lock:
            try:
                yield
            except Exception:
                if self.snapshots is None:
                    self.active_match = None
                    self.session_config = None
                    self._last_step_events = []
                    self._loaded = False
                    self.load_snapshot()
                raise

    def decision_token(self) -> Optional[str]:
        if self._match_nonce is None or self.active_match is None:
            return None
        revision = f"{self._match_nonce}:{self.active_match.hand_number}:{len(self.active_match.action_trace)}"
        return hashlib.sha256(revision.encode()).hexdigest()

    def revision_token(self) -> str:
        self.load_snapshot()
        if self.snapshot_recovery:
            return self.snapshot_recovery.revision
        current = self.decision_token() or hashlib.sha256(f"{self.lab_dir.parent.name}:grimoire".encode()).hexdigest()
        return f'"{current}"'

    def require_current_decision(self, token: Optional[str]) -> None:
        if self.active_match and token != self.decision_token():
            raise IllegalActionError("A mesa avançou. Atualize a partida para continuar.")

    def grimoire_token(self, hand_number: int) -> str:
        return hashlib.sha256(f"{self._match_nonce}:grimoire:{hand_number}".encode()).hexdigest()

    def _flush_new_telemetry(self) -> None:
        if self.active_match is None or self.session_config is None:
            return
        if self.session_config.power_condition:
            return  # Experimental telemetry is reconstructed from the private save when needed.
        records = self.active_match.hand_telemetry_records
        if len(records) <= self._recorded_hand_count:
            return
        now = time.time()
        dur = (
            max(0.0, round(now - self._current_hand_start_ts, 3))
            if self._current_hand_start_ts is not None
            else None
        )
        self._current_hand_start_ts = now
        self.telemetry_file.parent.mkdir(parents=True, exist_ok=True)
        with self.telemetry_file.open("a", encoding="utf-8") as fh:
            for rec in records[self._recorded_hand_count:]:
                enriched = {
                    **rec,
                    "timestamp": now,
                    "hand_duration_sec": dur,
                    "opponent_archetype": self.session_config.opponent_archetype.value,
                    "opponent_policy": self.session_config.opponent_policy_id,
                }
                fh.write(json.dumps(enriched, ensure_ascii=False) + "\n")
        self._recorded_hand_count = len(records)

    def get_catalog(self) -> dict:
        variants = [LAB_VARIANTS[vid].to_dict() for vid in ORDERED_VARIANT_IDS]
        scenarios = [LAB_SCENARIOS[sid].to_dict() for sid in ORDERED_SCENARIO_IDS]
        powers = [
            {
                "id": sp.id.value,
                "name": sp.name,
                "category": sp.category.value,
                "base_cost": sp.base_cost,
                "summary": sp.summary,
                "rules_detail": sp.rules_detail,
                "grants_focus": sp.grants_focus,
                "is_reactive": sp.is_reactive,
                "consumes_phase_action": sp.consumes_phase_action,
            }
            for sp in (POWER_SPECS[pid] for pid in ALL_POWER_IDS)
        ]
        archetypes = [
            {
                "id": a.id.value,
                "name": a.name,
                "title": a.title,
                "description": a.description,
                "signature_powers": [p.value for p in a.signature_powers],
                "accent_color": a.accent_color,
            }
            for a in ARCHETYPE_CONFIGS.values()
        ]
        policies = [
            {"id": "heuristic", "name": "Heurística Arcana", "description": "Usa informações visíveis e avalia o custo de gastar Arcana agora quando a economia é persistente."},
            {"id": "random", "name": "Aleatório Legal", "description": "Escolhe ações legais uniformemente ao acaso."},
            {"id": "passive", "name": "Passivo (Sem Poderes)", "description": "Sempre passa, útil para isolar a distribuição das cartas."},
        ]
        return {
            "variants": variants,
            "scenarios": scenarios,
            "powers": powers,
            "archetypes": archetypes,
            "policies": policies,
        }

    def get_power_lab_catalog(self) -> dict:
        return {
            "rules_version": P03_2A_VERSION,
            "planned_powers": [
                {"id": pid, "name": name, "milestone": milestone} for pid, name, milestone in PLANNED_POWERS
            ],
            "conditions": [
                {
                    "id": condition,
                    "name": entry.name,
                    "example": [pid.value for pid in entry.example],
                    "powers": self._build_power_catalog_for_config(resolve_power_condition(condition)),
                }
                for condition, entry in CONDITIONS.items()
            ],
        }

    @staticmethod
    def get_grimoire_catalog(*, include_lab_profiles: bool = True) -> dict:
        return {
            "rules_version": GRIMOIRE_VERSION,
            "example": [power.value for power in GRIMOIRE.example],
            "powers": LabSessionManager._build_power_catalog_for_config(resolve_power_condition(GRIMOIRE_CONDITION)),
            "profiles": [
                {"id": condition, "name": name,
                 "powers": LabSessionManager._build_power_catalog_for_config(resolve_power_condition(condition))}
                for condition, name in GRIMOIRE_PILOTS.items()
                if include_lab_profiles or condition == GRIMOIRE_CONDITION
            ],
            "builds": [{"id": key, "name": name, "formation": [power.value for power in formation]}
                       for key, (name, formation) in BUILDS.items()],
            "rivals": [_grimoire_rival(archetype) for archetype in ARCHETYPE_CONFIGS],
        }

    def start_session(self, req: Dict[str, Any]) -> dict:
        self.load_snapshot()
        condition = req.get("power_condition")
        experimental_rules = resolve_power_condition(condition) if condition is not None else None
        uses_grimoire = experimental_rules is not None and experimental_rules.uses_grimoire
        open_reproduction = bool(req.get("open_reproduction"))
        variant_id = str(req.get("variant_id", "hybrid_5p_6c"))
        scenario_id = str(req.get("scenario_id", "random_free"))
        if scenario_id not in LAB_SCENARIOS:
            raise ValueError(f"Cenário desconhecido: {scenario_id}")
        scenario = LAB_SCENARIOS[scenario_id]

        raw_seed = req.get("seed")
        if experimental_rules and not open_reproduction:
            if raw_seed is not None or scenario_id != "random_free":
                raise ValueError("Seeds e cenários fixos exigem reprodução aberta.")
            seed = secrets.randbits(128)
        else:
            seed = int(raw_seed) if raw_seed is not None else scenario.default_seed

        raw_p0 = req.get("p0_powers")
        if raw_p0:
            p0_powers = tuple(PowerId(p) for p in raw_p0)
        elif uses_grimoire and self.session_config and self.session_config.power_condition in GRIMOIRE_VERSIONS:
            p0_powers = self.session_config.p0_powers
        elif experimental_rules:
            p0_powers = power_condition(condition).example
        else:
            p0_powers = scenario.recommended_p0_powers

        arch_val = req.get("opponent_archetype") or scenario.recommended_opponent_archetype.value
        arch = ArchetypeId(arch_val)
        opp_policy_id = str(req.get("opponent_policy_id") or "heuristic")
        get_lab_policy(opp_policy_id)  # validate

        if req.get("opponent_powers"):
            p1_powers = tuple(PowerId(p) for p in req["opponent_powers"])
        elif uses_grimoire:
            archetype = ARCHETYPE_CONFIGS[arch]
            rng = random.Random(seed ^ 0x4F2A) if open_reproduction else secrets.SystemRandom()
            known = archetype.signature_powers[0]
            preferred = tuple(dict.fromkeys((*archetype.signature_powers[1:], *archetype.secondary_powers)))
            core = (known, *rng.sample(preferred, 2))
            pool = [power for power in power_ids(condition) if power not in core]
            p1_powers = (*core, *rng.sample(pool, FORMATION_SIZE - len(core)))
        elif experimental_rules:
            # Reproduction tours share the same rival draw across cost conditions.
            rival_rng = random.Random(seed ^ 0x4F2A) if open_reproduction else secrets.SystemRandom()
            pool = ALL_POWER_IDS if open_reproduction else power_ids(condition)
            p1_powers = tuple(rival_rng.sample(pool, 3))
        elif req.get("opponent_archetype") and req.get("opponent_archetype") != scenario.recommended_opponent_archetype.value:
            p1_powers = _select_opponent_powers(arch, seed)
        else:
            p1_powers = scenario.recommended_opponent_powers

        reveal_override = req.get("sealed_reveal_phase_index", -999)
        cap_override = req.get("max_powers_per_hand", -999)
        single_use_override = req.get("single_use_powers_per_hand")
        exc_override = req.get("allow_sealed_power_exception")
        hands_to_win = int(req.get("hands_to_win_match") or 2)

        if experimental_rules:
            variant_id = experimental_rules.variant_id
            reveal_override = experimental_rules.sealed_reveal_phase_index
            cap_override = experimental_rules.max_powers_per_hand
            single_use_override = experimental_rules.single_use_powers_per_hand
            exc_override = experimental_rules.allow_sealed_power_exception
            hands_to_win = experimental_rules.hands_to_win_match

        cfg = LabSessionConfig(
            variant_id=variant_id,
            scenario_id=scenario_id,
            seed=seed,
            p0_powers=p0_powers,
            opponent_archetype=arch,
            opponent_policy_id=opp_policy_id,
            opponent_powers=p1_powers,
            sealed_reveal_phase_index=reveal_override,
            max_powers_per_hand=cap_override,
            single_use_powers_per_hand=single_use_override,
            allow_sealed_power_exception=exc_override,
            hands_to_win_match=hands_to_win,
            arcana_recovery=experimental_rules.arcana_recovery if experimental_rules else req.get("arcana_recovery"),
            concentrate_mode=experimental_rules.concentrate_mode if experimental_rules else req.get("concentrate_mode", "once"),
            max_arcana=experimental_rules.max_arcana if experimental_rules else req.get("max_arcana"),
            power_condition=condition,
            rules_version=experimental_rules.rules_version if experimental_rules else None,
            open_reproduction=open_reproduction if experimental_rules else False,
        )

        sink: List[dict] = []
        match = LabMatchEngine.create_match(
            config=cfg.resolve_rules(),
            p0_powers=p0_powers,
            p1_powers=p1_powers,
            match_seed=seed,
            starting_player=scenario.starting_player,
            scenario_id=scenario_id,
            p0_initial_scouted_powers=() if experimental_rules else (p0_powers[0],),
            p1_initial_scouted_powers=(p1_powers[0],) if uses_grimoire or not experimental_rules else (),
            event_sink=sink,
            event_viewer_id=0,
        )
        self._match_nonce = secrets.token_hex(16) if experimental_rules else None
        self.session_config = cfg
        self.active_match = match
        policy_seed = secrets.randbits(128) if experimental_rules and not open_reproduction else seed ^ 0xA1B2C3
        self._ai_rng = random.Random(policy_seed)
        self._last_step_events = sink
        self._current_hand_start_ts = time.time()
        self._recorded_hand_count = 0

        self._run_opponent_until_player_turn(sink)
        self._flush_new_telemetry()
        self._persist()
        return self.build_payload(include_step_events=True)

    def switch_variant(self, variant_id: str) -> dict:
        if self.session_config is None:
            return self.start_session({"variant_id": variant_id})
        req = {
            "variant_id": variant_id,
            "scenario_id": self.session_config.scenario_id,
            "seed": self.session_config.seed,
            "p0_powers": [p.value for p in self.session_config.p0_powers],
            "opponent_archetype": self.session_config.opponent_archetype.value,
            "opponent_policy_id": self.session_config.opponent_policy_id,
            "opponent_powers": [p.value for p in self.session_config.opponent_powers] if self.session_config.opponent_powers else None,
            "max_powers_per_hand": self.session_config.max_powers_per_hand,
            "single_use_powers_per_hand": self.session_config.single_use_powers_per_hand,
            "hands_to_win_match": self.session_config.hands_to_win_match,
        }
        if LAB_VARIANTS.get(variant_id) and LAB_VARIANTS[variant_id].is_hybrid:
            req.update({
                "arcana_recovery": self.session_config.arcana_recovery,
                "concentrate_mode": self.session_config.concentrate_mode,
                "max_arcana": self.session_config.max_arcana,
            })
        return self.start_session(req)

    def restart_session(self, new_seed: Optional[int] = None) -> dict:
        if self.session_config is None:
            return self.start_session({"seed": new_seed} if new_seed is not None else {})
        req = self.session_config.to_dict()
        if new_seed is not None:
            req["seed"] = int(new_seed)
        return self.start_session(req)

    def _run_opponent_until_player_turn(self, event_sink: Optional[List[dict]] = None) -> None:
        assert self.active_match is not None and self.session_config is not None
        pol = get_lab_policy(self.session_config.opponent_policy_id)
        rng = self._ai_rng or random.Random(self.active_match.match_seed ^ 0xA1B2C3)

        while not self.active_match.is_finished and not self.active_match.awaiting_next_hand:
            actor, decision = LabMatchEngine.get_decision_context(self.active_match)
            if self.session_config.power_condition and decision == DecisionType.REACTION:
                assert actor is not None
                actions = LabMatchEngine.get_legal_actions(self.active_match, actor)
                if actions == [Action(ActionType.REACT_PASS)]:
                    LabMatchEngine.step(self.active_match, actor, actions[0], event_sink, 0)
                    continue
            if actor != 1:
                break
            opp_view = LabMatchEngine.get_authorized_view(self.active_match, viewer_id=1)
            observe = getattr(self, "_analytics_decision", None)
            if observe:
                started = perf_counter_ns()
            opp_act = pol.select_action(opp_view, rng, deterministic=False)
            if observe:
                observe("grimoire_strategic", None, opp_act, started)
            LabMatchEngine.step(
                self.active_match, 1, opp_act,
                event_sink=event_sink, event_viewer_id=0,
            )

    def submit_action(self, action_dict: dict) -> dict:
        if self.active_match is None or self.session_config is None:
            raise ValueError(PlayerText("errors.noLabSession", "Nenhuma sessão ativa no Laboratório."))
        if self.active_match.is_finished or self.active_match.awaiting_next_hand:
            raise IllegalActionError("Mão ou confronto aguardando continuação.")

        action = Action.from_dict(action_dict)
        sink: List[dict] = []
        self._last_step_events = sink
        LabMatchEngine.step(
            self.active_match, 0, action, event_sink=sink, event_viewer_id=0,
            observe_eligible_powers=getattr(self, "_analytics_eligible_powers", None),
        )
        self._run_opponent_until_player_turn(sink)
        self._flush_new_telemetry()
        self._persist()
        return self.build_payload(include_step_events=True)

    def start_next_hand(self, hand_number: Optional[int] = None) -> dict:
        if self.active_match is None:
            raise ValueError(PlayerText("errors.noLabSession", "Nenhuma sessão ativa no Laboratório."))
        if hand_number is not None and hand_number != self.active_match.hand_number:
            raise IllegalActionError("Esta mão já foi encerrada. Atualize o duelo para continuar.")
        sink: List[dict] = []
        self._last_step_events = sink
        LabMatchEngine.start_next_hand(self.active_match, event_sink=sink, event_viewer_id=0)
        self._current_hand_start_ts = time.time()
        self._run_opponent_until_player_turn(sink)
        self._flush_new_telemetry()
        self._persist()
        return self.build_payload(include_step_events=True)

    def continue_grimoire(self, hand_number: int, token: Optional[str], reserve_id: Optional[str]) -> dict:
        state = self.active_match
        if state is None or self.session_config is None or state.grimoires is None:
            raise IllegalActionError("Nenhum grimório em duelo.")
        if token != self.grimoire_token(hand_number):
            raise IllegalActionError("A mesa avançou. Atualize a partida para continuar.")
        reserve = PowerId(reserve_id) if reserve_id is not None else None
        if hand_number in state.grimoires[0].confirmations and state.hand_number != hand_number:
            LabMatchEngine.confirm_grimoire(state, 0, hand_number, reserve)
            return self.build_payload()

        sink: List[dict] = []
        if hand_number not in state.grimoires[1].confirmations:
            policy = get_lab_policy(self.session_config.opponent_policy_id)
            assert self._ai_rng is not None
            view = LabMatchEngine.get_authorized_view(state, 1)
            observe = getattr(self, "_analytics_decision", None)
            if observe:
                started = perf_counter_ns()
            choice = choose_grimoire_reserve(view, policy, self._ai_rng)
            if observe:
                observe("grimoire_strategic", None, None, started)
            LabMatchEngine.confirm_grimoire(state, 1, hand_number, choice, sink, 0)
        LabMatchEngine.confirm_grimoire(state, 0, hand_number, reserve, sink, 0)
        self._last_step_events = sink
        self._current_hand_start_ts = time.time()
        self._run_opponent_until_player_turn(sink)
        self._persist()
        return self.build_payload(include_step_events=True)

    @staticmethod
    def _build_power_catalog_for_config(cfg: LabRuleConfig, seat_modifiers=None) -> List[dict]:
        from arcane_poker.progression.upgrades import POWER_UPGRADES_BY_ID
        out = []
        for pid in power_ids(cfg.power_condition):
            sp = power_spec(pid, cfg.power_condition)
            upg_id = seat_modifiers.upgrade_for(pid.value) if seat_modifiers is not None else None
            upg_spec = POWER_UPGRADES_BY_ID.get(upg_id) if upg_id else None
            base_cost = sp.base_cost
            if upg_id in ("transmutacao_eficiente", "eco_economico", "ancora_eficiente"):
                base_cost = 1
            elif upg_id in ("escolha_economica", "reescrita_fluida", "oraculo_eficiente", "desorientar_eficiente"):
                base_cost = 2
            phase_costs = None
            if pid == INVESTIDA and cfg.investida_v2:
                phase_costs = {"despertar": 1, "revelacao": 1 if upg_id == "investida_fluida" else 2}
            rules_detail = (
                "Uma vez por fase, observe privadamente o topo atual do baralho e ganhe +1 Foco. "
                "Mantém sua vez, paga Arcana e respeita Silêncio."
                if pid == PowerId.PRESSAGIO and not cfg.use_v053_power_windows
                else sp.rules_detail
            )
            if upg_spec is not None:
                rules_detail = f"{rules_detail} [Aprimoramento — {upg_spec.name}: {upg_spec.summary}]"
            out.append({
                "id": sp.id.value,
                "text_id": power_text_id(pid, cfg.power_condition,
                                         unrestricted_pressagio=not cfg.use_v053_power_windows),
                "name": sp.name,
                "category": sp.category.value,
                "base_cost": base_cost,
                **({"phase_costs": phase_costs} if phase_costs else {}),
                "valid_phases": [cfg.phases[idx].id for idx in get_power_valid_phase_indices(pid, cfg, seat_modifiers)],
                "valid_phase_labels": get_power_valid_phase_labels(pid, cfg, seat_modifiers),
                "grants_focus": sp.grants_focus,
                "is_reactive": sp.is_reactive,
                "summary": sp.summary,
                "rules_detail": rules_detail,
                "consumes_phase_action": sp.consumes_phase_action,
                "unlocked": True,
                **({"upgrade_id": upg_spec.upgrade_id, "upgrade_name": upg_spec.name, "upgrade_summary": upg_spec.summary}
                   if upg_spec is not None else {}),
            })
        return out

    def build_payload(self, include_step_events: bool = False) -> dict:
        self.load_snapshot()
        if self.active_match is None or self.session_config is None:
            return {
                "active": False,
                **({"snapshot_issue": self.snapshot_recovery.kind} if self.isolated and self.snapshot_recovery else {}),
                **({"revision_token": self.revision_token()} if self.isolated else {}),
                "config": None,
                "variant": None,
                "scenario": None,
                "encounter_meta": None,
                "match": None,
                "powers_catalog": [],
                "opponent_ai": None,
                "step_events": [],
                "match_telemetry": [],
            }

        cfg = self.active_match.config
        variant = cfg.to_dict()
        sc = LAB_SCENARIOS.get(self.session_config.scenario_id)
        arch = ARCHETYPE_CONFIGS[self.session_config.opponent_archetype]
        pol = get_lab_policy(self.session_config.opponent_policy_id)
        match_view = LabMatchEngine.get_authorized_view(self.active_match, viewer_id=0).to_dict()
        if include_step_events:
            from arcane_poker.api.events import serialize_authorized_step_events

            events = serialize_authorized_step_events(self._last_step_events)
        else:
            events = []

        public_config = self.session_config.to_dict()
        public_config.pop("opponent_powers")
        records = self.active_match.hand_telemetry_records
        if cfg.power_condition:
            if not self.session_config.open_reproduction:
                public_config.pop("seed")
            records = [
                {key: value for key, value in record.items() if key not in {"match_seed", "transposition_origin"}}
                for record in records if record["seat"] == 0
            ]

        return {
            "active": True,
            **({"revision_token": self.revision_token()} if self.isolated else {}),
            "config": public_config,
            **({"decision_token": self.decision_token()} if cfg.power_condition else {}),
            **({"grimoire_token": self.grimoire_token(self.active_match.hand_number)}
               if cfg.uses_grimoire and self.active_match.awaiting_next_hand else {}),
            "variant": variant,
            "scenario": sc.to_dict() if sc and (not cfg.power_condition or self.session_config.open_reproduction) else None,
            "encounter_meta": {
                "enemy_id": f"lab_{arch.id.value}",
                "name": f"Rival {arch.name}",
                "title": arch.title,
                "archetype": {
                    "id": arch.id.value,
                    "name": arch.name,
                    "title": arch.title,
                    "description": arch.description,
                    "accent_color": arch.accent_color,
                },
                "total_equipped_count": len(self.active_match.equipped_powers[1]),
                "modifier": {"id": "none", "name": cfg.short_label, "description": variant["rules_summary"]},
            },
            "match": match_view,
            "powers_catalog": self._build_power_catalog_for_config(cfg),
            "opponent_ai": describe_lab_policy(pol),
            "step_events": events,
            "match_telemetry": [] if self.isolated else records,
        }

    def get_telemetry_summary(self) -> dict:
        rows: List[dict] = []
        if self.telemetry_file.exists():
            for line in self.telemetry_file.read_text(encoding="utf-8").splitlines():
                line = line.strip()
                if line:
                    try:
                        rows.append(json.loads(line))
                    except json.JSONDecodeError:
                        continue

        # P01 records predate the individual-limit field and all used the individual limit.
        by_config: Dict[tuple[str, Optional[int], bool, int, Optional[int], int, str], List[dict]] = {}
        for row in rows:
            if row["seat"] == 0 and row["variant_id"] in LAB_VARIANTS:
                key = (
                    row["variant_id"], row["max_powers_per_hand"], row.get("single_use_powers_per_hand", True),
                    row.get("hands_to_win_match", 2), row.get("arcana_recovery"),
                    row.get("max_arcana", 5), row.get("concentrate_mode", "once"),
                )
                by_config.setdefault(key, []).append(row)

        summary_rows = []
        ordered_keys = sorted(
            by_config,
            key=lambda key: (ORDERED_VARIANT_IDS.index(key[0]), key[1] or 0, key[2], key[3], -1 if key[4] is None else key[4], key[5], key[6]),
        )
        for vid, cap, single_use, wins, recovery, capacity, concentrate in ordered_keys:
            p0_grp = by_config[vid, cap, single_use, wins, recovery, capacity, concentrate]
            n_hands = len(p0_grp)
            total_decisions = sum(r["normal_decisions"] for r in p0_grp)
            no_magic = sum(r["steps_without_magic_available"] for r in p0_grp)
            passed_legal = sum(r["steps_passed_despite_legal_magic"] for r in p0_grp)
            conc_rows = [r for r in p0_grp if r["concentrate_used"]]
            sealed_applicable = [r for r in p0_grp if r["composition_mode"] == "exact_2_plus_3"]
            summary_rows.append({
                "variant_id": vid,
                "variant_name": LAB_VARIANTS[vid].short_label,
                "max_powers_per_hand": cap,
                "single_use_powers_per_hand": single_use,
                "hands_to_win_match": wins,
                "arcana_recovery": recovery,
                "max_arcana": capacity,
                "concentrate_mode": concentrate,
                "hands_played": n_hands,
                "p0_win_rate": round(sum(1 for r in p0_grp if r["seat_won"]) / n_hands, 4),
                "tie_rate": round(sum(1 for r in p0_grp if r["is_tie"]) / n_hands, 4),
                "avg_powers_per_hand": round(sum(r["powers_used_count"] for r in p0_grp) / n_hands, 3),
                "more_than_two_powers_rate": round(sum(1 for r in p0_grp if r["more_than_two_powers_used"]) / n_hands, 4),
                "hands_with_repeat_cast_rate": round(sum(r.get("repeat_casts", 0) > 0 for r in p0_grp) / n_hands, 4),
                "avg_arcana_spent": round(sum(r["arcana_spent"] for r in p0_grp) / n_hands, 3),
                "avg_arcana_remaining": round(sum(r["arcana_remaining"] for r in p0_grp) / n_hands, 3),
                "concentrate_rate": round(len(conc_rows) / n_hands, 4),
                "concentrate_enabled_extra_cast_rate": (
                    round(sum(1 for r in conc_rows if r["concentrate_enabled_extra_cast"]) / len(conc_rows), 4)
                    if conc_rows
                    else 0.0
                ),
                "pass_rate": round(sum(r["pass_count"] for r in p0_grp) / max(1, total_decisions), 4),
                "no_magic_step_rate": round(no_magic / max(1, total_decisions), 4),
                "pass_despite_magic_rate": round(passed_legal / max(1, total_decisions), 4),
                "third_used_rate": (
                    round(sum(1 for r in sealed_applicable if r["sealed_used_in_best_five"]) / len(sealed_applicable), 4)
                    if sealed_applicable
                    else None
                ),
                "third_improved_rank_rate": (
                    round(sum(1 for r in sealed_applicable if r["sealed_improved_rank"]) / len(sealed_applicable), 4)
                    if sealed_applicable
                    else None
                ),
                "combo_changed_after_reveal_rate": (
                    round(sum(1 for r in sealed_applicable if r["combo_changed_after_reveal"]) / len(sealed_applicable), 4)
                    if sealed_applicable
                    else None
                ),
            })

        return {
            "total_hand_records": len(rows) // 2,
            "by_variant": summary_rows,
            "recent_hands": [r for r in rows if r["seat"] == 0][-20:][::-1],
        }

    def reset_telemetry(self) -> dict:
        if self.telemetry_file.exists():
            self.telemetry_file.unlink()
        return {"cleared": True}
