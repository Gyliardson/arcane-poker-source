"""Authoritative GameSessionManager bridging RunManager, MatchEngine, ModelRegistry, and LocalStore."""

from __future__ import annotations

import json
from copy import copy
import random
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

from arcane_poker.player_text import PlayerText
from arcane_poker.config.balance import (
    ALL_POWER_IDS,
    ARCHETYPE_CONFIGS,
    BALANCE,
    GAME_VERSION,
    MODIFIER_CONFIGS,
    POWER_SPECS,
    RULES_VERSION,
    UNLOCK_DEFINITIONS,
    ArchetypeId,
    MatchModifierId,
    PowerId,
)
from arcane_poker.api.events import serialize_authorized_step_events
from arcane_poker.engine import Action, IllegalActionError, MatchEngine, MatchState
from arcane_poker.ml import HeuristicPolicy, ModelRegistry, RandomPolicy, evaluate_policy_pair
from arcane_poker.persistence import LocalStore, PersistentProfile
from arcane_poker.persistence.store import SnapshotProfileStore
from arcane_poker.roguelike import (
    RunManager,
    RunStage,
    RunState,
    evaluate_permanent_unlocks,
    get_unlocked_pools,
)


class GameSessionManager:
    """Single-user local session controller backed by authoritative engine & disk persistence."""

    def __init__(
        self,
        data_dir: Path | str = "data",
        checkpoint_dir: Path | str = "training_data/checkpoints",
        reports_dir: Path | str = "reports",
        *,
        profile_only: bool = False,
        profile_store: SnapshotProfileStore | None = None,
    ) -> None:
        self.store = LocalStore(data_dir, create_directories=not profile_only)
        self.reports_dir = Path(reports_dir)
        self.registry = ModelRegistry(
            checkpoint_dir=checkpoint_dir,
            summary_path=self.reports_dir / "training_summary.json",
            load_models=not profile_only,
        )
        self.profile_store = profile_store if profile_store is not None else self.store
        self.profile: PersistentProfile = self.profile_store.load_profile(strict=profile_only)
        self.active_run: Optional[RunState] = None
        self.active_match: Optional[MatchState] = None
        self._match_ai_rng: Optional[random.Random] = None
        self._current_ai_desc: Optional[dict] = None
        self._last_step_events: List[dict] = []
        self.legacy_incompatible_run: Optional[dict] = None
        if not profile_only:
            self._restore_active_run_from_disk()

    def _restore_active_run_from_disk(self) -> None:
        saved = self.store.load_active_run()
        if not saved:
            return
        saved_rules = saved.get("rules_version") or (saved.get("run") or {}).get("rules_version")
        try:
            run = RunState.from_storage_dict(saved["run"])
            if run.stage in (RunStage.VICTORY, RunStage.DEFEAT):
                self.store.clear_active_run()
                return
            mrec = saved.get("active_match")
            if run.stage == RunStage.MATCH and mrec and saved_rules != RULES_VERSION:
                # Non-destructive preservation: NEVER overwrite data/active_run.json on startup!
                self.active_run = None
                self.active_match = None
                self.legacy_incompatible_run = {
                    "run_id": run.run_id,
                    "saved_rules_version": saved_rules or "desconhecida",
                    "current_rules_version": RULES_VERSION,
                    "act": run.current_act,
                    "encounter_number": run.encounter_index + 1,
                    "lives": run.lives,
                    "grimoire_count": len(run.grimoire),
                    "match_seed": mrec.get("match_seed"),
                    "message": (
                        f"Run ativa salva sob regras v{saved_rules or '1.0.0'} (motor atual v{RULES_VERSION}). "
                        "Os dados originais em data/ foram preservados intactos; você pode migrar o encontro para v1.1.0 ou iniciar uma nova run após backup."
                    ),
                }
                return

            if saved_rules != RULES_VERSION:
                # Non-match stage (draft/equip/reward/event) can be resumed non-destructively after bumping runtime version marker
                run.rules_version = RULES_VERSION

            self.active_run = run
            if run.stage == RunStage.MATCH and mrec:
                p0_pow = [PowerId(p) for p in mrec["p0_powers"]]
                p1_pow = [PowerId(p) for p in mrec["p1_powers"]]
                mod = MatchModifierId(mrec["modifier_id"])
                p1_scouted = [PowerId(p) for p in mrec.get("p1_scouted_powers", [])]
                replayed = MatchEngine.create_match(
                    p0_powers=p0_pow,
                    p1_powers=p1_pow,
                    match_seed=int(mrec["match_seed"]),
                    starting_player=int(mrec["starting_player"]),
                    modifier_id=mod,
                    p1_initial_scouted_powers=p1_scouted,
                )
                for pid, act_dict in mrec.get("action_trace", []):
                    if replayed.awaiting_next_hand:
                        MatchEngine.start_next_hand(replayed)
                    MatchEngine.step(replayed, int(pid), Action.from_dict(act_dict))
                if replayed.awaiting_next_hand and mrec.get("hand_number") == replayed.hand_number + 1:
                    MatchEngine.start_next_hand(replayed)
                self.active_match = replayed
                self._match_ai_rng = random.Random(int(mrec["match_seed"]) ^ 0xA1B2C3)
                if mrec.get("opponent_rng_state") is not None:
                    version, values, gaussian = mrec["opponent_rng_state"]
                    self._match_ai_rng.setstate((version, tuple(values), gaussian))
                pol = self.registry.get_opponent_policy(
                    run.current_encounter.archetype, self.profile.settings.ai_policy_mode
                )
                self._current_ai_desc = self.registry.describe_policy(pol)
        except Exception as exc:
            # Never clear data/active_run.json silently on incompatible trace or corruption
            self.active_run = None
            self.active_match = None
            run_data = saved.get("run") or {}
            self.legacy_incompatible_run = {
                "run_id": run_data.get("run_id", "desconhecido"),
                "saved_rules_version": saved_rules or "desconhecida",
                "current_rules_version": RULES_VERSION,
                "act": int(run_data.get("encounter_index", 0)) // 2 + 1,
                "encounter_number": int(run_data.get("encounter_index", 0)) + 1,
                "lives": int(run_data.get("lives", BALANCE.initial_lives)),
                "grimoire_count": len(run_data.get("grimoire") or []),
                "match_seed": (saved.get("active_match") or {}).get("match_seed"),
                "message": (
                    f"Não foi possível reconstruir a partida salva (regras v{saved_rules or '?'} -> atual v{RULES_VERSION}: {exc}). "
                    "O arquivo original foi preservado intacto."
                ),
            }

    def _persist_active_run(self) -> None:
        if self.active_run is None:
            self.store.clear_active_run()
            return
        if self.active_run.stage in (RunStage.VICTORY, RunStage.DEFEAT):
            self.store.clear_active_run()
            return
        match_rec = None
        if self.active_run.stage == RunStage.MATCH and self.active_match is not None:
            enc = self.active_run.current_encounter
            reveal_all = self.active_run.encounter_index in self.active_run.fully_scouted_encounter_indices
            scouted = enc.equipped_powers if reveal_all else enc.scouted_powers
            match_rec = {
                "match_seed": self.active_match.match_seed,
                "starting_player": self.active_match.starting_player,
                "modifier_id": self.active_match.modifier_id.value,
                "p0_powers": [p.value for p in self.active_match.equipped_powers[0]],
                "p1_powers": [p.value for p in self.active_match.equipped_powers[1]],
                "p1_scouted_powers": [p.value for p in scouted],
                "action_trace": self.active_match.action_trace,
                "hand_number": self.active_match.hand_number,
                "opponent_rng_state": self._match_ai_rng.getstate() if self._match_ai_rng else None,
            }
        self.store.save_active_run(self.active_run.to_storage_dict(), match_rec)

    def get_bootstrap(self) -> dict:
        unlocked_powers, unlocked_mods, unlocked_bosses = get_unlocked_pools(self.profile.unlocked_ids)
        unlocked_power_set = set(unlocked_powers)
        unlocked_mod_set = set(unlocked_mods)
        unlocked_id_set = set(self.profile.unlocked_ids)

        phase_order = {"flop": 0, "turn": 1, "river": 2, "showdown": 3}
        powers_catalog = []
        for pid in ALL_POWER_IDS:
            sp = POWER_SPECS[pid]
            powers_catalog.append({
                "id": sp.id.value,
                "name": sp.name,
                "category": sp.category.value,
                "base_cost": sp.base_cost,
                "valid_phases": [ph.value for ph in sorted(sp.valid_phases, key=lambda x: phase_order.get(x.value, 9))],
                "grants_focus": sp.grants_focus,
                "is_reactive": sp.is_reactive,
                "summary": sp.summary,
                "rules_detail": sp.rules_detail,
                "consumes_phase_action": sp.consumes_phase_action,
                "unlocked": pid in unlocked_power_set,
            })

        modifiers_catalog = [
            {
                "id": m.id.value,
                "name": m.name,
                "description": m.description,
                "unlocked": m.id in unlocked_mod_set,
            }
            for m in MODIFIER_CONFIGS.values()
        ]

        unlocks_catalog = [
            {
                "id": u.id,
                "kind": u.kind,
                "target_id": u.target_id,
                "name": u.name,
                "description": u.description,
                "condition_text": u.condition_text,
                "unlocked": u.id in unlocked_id_set,
            }
            for u in UNLOCK_DEFINITIONS
        ]

        archetypes_catalog = [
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

        preview = None
        if self.active_run is not None and self.active_run.stage not in (RunStage.VICTORY, RunStage.DEFEAT):
            preview = {
                "run_id": self.active_run.run_id,
                "stage": self.active_run.stage.value,
                "act": self.active_run.current_act,
                "encounter_number": self.active_run.encounter_index + 1,
                "lives": self.active_run.lives,
                "grimoire_count": len(self.active_run.grimoire),
            }

        return {
            "game_version": GAME_VERSION,
            "rules_version": RULES_VERSION,
            "balance": {
                "starting_arcana": BALANCE.starting_arcana,
                "max_arcana": BALANCE.max_arcana,
                "max_powers_per_hand": BALANCE.max_powers_per_hand,
                "hands_to_win_match": BALANCE.hands_to_win_match,
                "regular_encounters": BALANCE.regular_encounters,
                "initial_lives": BALANCE.initial_lives,
                "grimoire_max_size": BALANCE.grimoire_max_size,
                "equipped_slots": BALANCE.equipped_slots,
                "initial_rerolls": BALANCE.initial_rerolls,
            },
            "powers": powers_catalog,
            "modifiers": modifiers_catalog,
            "archetypes": archetypes_catalog,
            "unlocks": unlocks_catalog,
            "unlocked_bosses": unlocked_bosses,
            "profile": {
                "runs_started": self.profile.runs_started,
                "runs_completed_victory": self.profile.runs_completed_victory,
                "runs_completed_defeat": self.profile.runs_completed_defeat,
                "runs_abandoned": self.profile.runs_abandoned,
                "total_encounters_won": self.profile.total_encounters_won,
                "total_encounters_lost": self.profile.total_encounters_lost,
                "highest_act_reached": self.profile.highest_act_reached,
                "bosses_defeated": self.profile.bosses_defeated,
                "unlocked_ids": list(self.profile.unlocked_ids),
                "behavior": self.profile.behavior.summary_dict(),
                "settings": self.profile.settings.to_dict(),
                "recent_runs": self.profile.run_history[-10:],
            },
            "has_active_run": preview is not None,
            "active_run_preview": preview,
            "legacy_run_notice": self.legacy_incompatible_run,
            "ai_models": self.registry.list_loaded_models(),
            "incompatible_ai_models": self.registry.list_incompatible_models(),
        }

    def update_settings(
        self,
        animation_speed: Optional[str] = None,
        reduced_motion: Optional[bool] = None,
        ai_policy_mode: Optional[str] = None,
        master_volume: Optional[float] = None,
        sfx_volume: Optional[float] = None,
        ambient_volume: Optional[float] = None,
        music_volume: Optional[float] = None,
        muted: Optional[bool] = None,
    ) -> dict:
        previous = copy(self.profile.settings)
        if animation_speed in ("normal", "fast", "reduced"):
            self.profile.settings.animation_speed = animation_speed
        if reduced_motion is not None:
            self.profile.settings.reduced_motion = reduced_motion
        if ai_policy_mode in ("auto", "heuristic_fallback", "random_baseline"):
            self.profile.settings.ai_policy_mode = ai_policy_mode
        if master_volume is not None:
            self.profile.settings.master_volume = round(max(0.0, min(1.0, float(master_volume))), 3)
        if sfx_volume is not None:
            self.profile.settings.sfx_volume = round(max(0.0, min(1.0, float(sfx_volume))), 3)
        if ambient_volume is not None:
            self.profile.settings.ambient_volume = round(max(0.0, min(1.0, float(ambient_volume))), 3)
        if music_volume is not None:
            self.profile.settings.music_volume = round(max(0.0, min(1.0, float(music_volume))), 3)
        if muted is not None:
            self.profile.settings.muted = bool(muted)
        try:
            self.profile_store.save_profile(self.profile)
        except OSError:
            self.profile.settings = previous
            raise
        return self.profile.settings.to_dict()

    def build_session_payload(self, include_step_events: bool = False) -> dict:
        if self.active_run is None:
            return {
                "active": False,
                "run": None,
                "match": None,
                "opponent_ai": None,
                "step_events": [],
                "legacy_run_notice": self.legacy_incompatible_run,
            }
        match_view = None
        if self.active_match is not None:
            match_view = MatchEngine.get_authorized_view(self.active_match, viewer_id=0).to_dict()
        events = (
            serialize_authorized_step_events(self._last_step_events)
            if include_step_events
            else []
        )
        return {
            "active": True,
            "run": self.active_run.to_public_dict(),
            "match": match_view,
            "opponent_ai": self._current_ai_desc,
            "step_events": events,
            "legacy_run_notice": self.legacy_incompatible_run,
        }

    def migrate_legacy_run(self) -> dict:
        """Non-destructively backup legacy 1.0.0 active_run.json and reset only the in-flight encounter to EquipScreen."""
        saved = self.store.load_active_run()
        if not saved:
            raise ValueError(PlayerText("errors.noLegacyCampaign", "Nenhuma run legada encontrada para migração."))
        saved_ver = saved.get("rules_version") or (saved.get("run") or {}).get("rules_version") or "1.0.0"
        self.store.backup_legacy_active_run(str(saved_ver))
        run = RunState.from_storage_dict(saved["run"])
        run.rules_version = RULES_VERSION
        if run.stage == RunStage.MATCH:
            run.stage = RunStage.EQUIP
        self.active_run = run
        self.active_match = None
        self._current_ai_desc = None
        self._last_step_events = []
        self.legacy_incompatible_run = None
        self._persist_active_run()
        return self.build_session_payload(include_step_events=False)

    def start_new_run(self, seed: Optional[int] = None) -> dict:
        if self.legacy_incompatible_run is not None:
            self.store.backup_legacy_active_run(str(self.legacy_incompatible_run.get("saved_rules_version", "1.0.0")))
            self.legacy_incompatible_run = None
        if self.active_run is not None and self.active_run.stage not in (RunStage.VICTORY, RunStage.DEFEAT):
            self.profile.runs_abandoned += 1
        actual_seed = seed if seed is not None else random.SystemRandom().randint(10000, 9999999)
        self.active_run = RunManager.create_run(actual_seed, unlocked_ids=self.profile.unlocked_ids)
        self.active_match = None
        self._current_ai_desc = None
        self._last_step_events = []
        self.profile.runs_started += 1
        self.store.save_profile(self.profile)
        self._persist_active_run()
        return self.build_session_payload(include_step_events=False)

    def abandon_run(self) -> dict:
        if self.legacy_incompatible_run is not None:
            self.store.backup_legacy_active_run(str(self.legacy_incompatible_run.get("saved_rules_version", "1.0.0")))
            self.legacy_incompatible_run = None
        if self.active_run is not None and self.active_run.stage not in (RunStage.VICTORY, RunStage.DEFEAT):
            self.profile.runs_abandoned += 1
            self.store.save_profile(self.profile)
        self.active_run = None
        self.active_match = None
        self._current_ai_desc = None
        self._last_step_events = []
        self.store.clear_active_run()
        return {"abandoned": True}

    def pick_draft(self, power_id_str: str) -> dict:
        if self.active_run is None:
            raise ValueError(PlayerText("errors.noCampaign", "No active run."))
        RunManager.pick_draft_power(self.active_run, PowerId(power_id_str))
        self._persist_active_run()
        return self.build_session_payload()

    def equip_and_start_match(self, power_ids: List[str]) -> dict:
        if self.active_run is None:
            raise ValueError(PlayerText("errors.noCampaign", "No active run."))
        powers = [PowerId(p) for p in power_ids]
        RunManager.set_equipped_and_start_match(self.active_run, powers)

        enc = self.active_run.current_encounter
        match_seed = self.active_run.derive_match_seed()
        reveal_all = self.active_run.encounter_index in self.active_run.fully_scouted_encounter_indices
        scouted = enc.equipped_powers if reveal_all else enc.scouted_powers

        sink: List[dict] = []
        self.active_match = MatchEngine.create_match(
            p0_powers=powers,
            p1_powers=enc.equipped_powers,
            match_seed=match_seed,
            starting_player=self.active_run.encounter_index % 2,
            modifier_id=enc.modifier_id,
            p0_initial_scouted_powers=(powers[0],),
            p1_initial_scouted_powers=scouted,
            event_sink=sink,
            event_viewer_id=0,
        )
        self._match_ai_rng = random.Random(match_seed ^ 0xA1B2C3)
        pol = self.registry.get_opponent_policy(enc.archetype, self.profile.settings.ai_policy_mode)
        self._current_ai_desc = self.registry.describe_policy(pol)
        self._last_step_events = sink

        self.active_run.telemetry.current_hand_start = time.time()
        self.active_run.telemetry.current_decision_start = time.time()
        self._run_opponent_until_player_turn(sink)
        self._persist_active_run()
        return self.build_session_payload(include_step_events=True)

    def _run_opponent_until_player_turn(self, event_sink: Optional[List[dict]] = None) -> None:
        assert self.active_run is not None and self.active_match is not None
        enc = self.active_run.current_encounter
        pol = self.registry.get_opponent_policy(enc.archetype, self.profile.settings.ai_policy_mode)
        self._current_ai_desc = self.registry.describe_policy(pol)
        rng = self._match_ai_rng or random.Random(self.active_match.match_seed ^ 0xA1B2C3)
        beh_vec = self.profile.behavior.to_feature_vector()

        while not self.active_match.is_finished and not self.active_match.awaiting_next_hand:
            actor, _ = MatchEngine.get_decision_context(self.active_match)
            if actor != 1:
                break
            opp_view = MatchEngine.get_authorized_view(self.active_match, viewer_id=1)
            opp_act = pol.select_action(
                opp_view, rng, deterministic=False, opponent_behavior_vec=beh_vec
            )
            MatchEngine.step(
                self.active_match,
                1,
                opp_act,
                event_sink=event_sink,
                event_viewer_id=0,
            )

        # Record hand duration when hand reaches showdown
        if (self.active_match.awaiting_next_hand or self.active_match.is_finished) and (
            self.active_run.telemetry.current_hand_start is not None
        ):
            self.active_run.telemetry.hand_durations_sec.append(
                max(0.0, time.time() - self.active_run.telemetry.current_hand_start)
            )
            self.active_run.telemetry.current_hand_start = None

        self.active_run.telemetry.current_decision_start = time.time()

    def submit_match_action(self, action_dict: dict) -> dict:
        if self.active_run is None or self.active_match is None:
            raise ValueError(PlayerText("errors.noDuel", "No active match."))
        if self.active_match.is_finished or self.active_match.awaiting_next_hand:
            raise IllegalActionError("Current hand/match is awaiting continuation.")

        action = Action.from_dict(action_dict)
        if self.active_run.telemetry.current_decision_start is not None:
            dt = max(0.0, time.time() - self.active_run.telemetry.current_decision_start)
            self.active_run.telemetry.decision_durations_sec.append(dt)

        sink: List[dict] = []
        self._last_step_events = sink
        MatchEngine.step(
            self.active_match,
            0,
            action,
            event_sink=sink,
            event_viewer_id=0,
        )
        self.profile.behavior.record_action(action)
        self._run_opponent_until_player_turn(sink)
        self.store.save_profile(self.profile)
        self._persist_active_run()
        return self.build_session_payload(include_step_events=True)

    def start_next_hand(self) -> dict:
        if self.active_run is None or self.active_match is None:
            raise ValueError(PlayerText("errors.noDuel", "No active match."))
        sink: List[dict] = []
        self._last_step_events = sink
        MatchEngine.start_next_hand(
            self.active_match,
            event_sink=sink,
            event_viewer_id=0,
        )
        self.active_run.telemetry.current_hand_start = time.time()
        self._run_opponent_until_player_turn(sink)
        self._persist_active_run()
        return self.build_session_payload(include_step_events=True)

    def continue_after_match(self) -> dict:
        if self.active_run is None or self.active_match is None:
            raise ValueError(PlayerText("errors.noDuel", "No active match."))
        if not self.active_match.is_finished:
            raise ValueError(PlayerText("errors.duelInProgress", "Match is not finished yet."))

        player_won = self.active_match.winner == 0
        scores = (self.active_match.scores[0], self.active_match.scores[1])
        hands_played = len(self.active_match.hand_history)
        enc = self.active_run.current_encounter

        # Save match replay for deterministic reproduction
        replay_id = f"{self.active_run.run_id}_enc{enc.encounter_index}_try{self.active_run.boss_attempts}"
        self.store.save_match_replay(
            replay_id,
            {
                "rules_version": RULES_VERSION,
                "run_id": self.active_run.run_id,
                "enemy": enc.to_storage_dict(),
                "match_seed": self.active_match.match_seed,
                "starting_player": self.active_match.starting_player,
                "modifier_id": self.active_match.modifier_id.value,
                "p0_powers": [p.value for p in self.active_match.equipped_powers[0]],
                "p1_powers": [p.value for p in self.active_match.equipped_powers[1]],
                "opponent_ai": self._current_ai_desc,
                "winner": self.active_match.winner,
                "scores": list(scores),
                "action_trace": self.active_match.action_trace,
            },
        )

        # Update persistent stats & check permanent unlocks
        if player_won:
            self.profile.total_encounters_won += 1
            if enc.is_boss:
                self.profile.bosses_defeated += 1
        else:
            self.profile.total_encounters_lost += 1

        RunManager.complete_match(self.active_run, player_won, scores, hands_played)
        self.profile.highest_act_reached = max(
            self.profile.highest_act_reached, self.active_run.current_act
        )

        newly = evaluate_permanent_unlocks(
            existing_unlocks=self.profile.unlocked_ids,
            total_encounters_won=self.profile.total_encounters_won,
            highest_act_reached=self.profile.highest_act_reached,
            bosses_defeated=self.profile.bosses_defeated,
        )
        if newly:
            self.profile.unlocked_ids.extend(newly)
            self.active_run.newly_unlocked_ids.extend(newly)

        if self.active_run.stage == RunStage.VICTORY:
            self.profile.runs_completed_victory += 1
            self._record_finished_run_history("victory")
        elif self.active_run.stage == RunStage.DEFEAT:
            self.profile.runs_completed_defeat += 1
            self._record_finished_run_history("defeat")

        self.active_match = None
        self._last_step_events = []
        self.store.save_profile(self.profile)
        self._persist_active_run()
        return self.build_session_payload()

    def _record_finished_run_history(self, outcome: str) -> None:
        assert self.active_run is not None
        self.profile.run_history.append({
            "run_id": self.active_run.run_id,
            "run_seed": self.active_run.run_seed,
            "outcome": outcome,
            "act_reached": self.active_run.current_act,
            "encounters_won": self.active_run.encounters_won,
            "encounters_lost": self.active_run.encounters_lost,
            "grimoire": [p.value for p in self.active_run.grimoire],
            "duration_sec": self.active_run.telemetry.total_duration_sec,
            "finished_at": time.time(),
        })

    def reroll_reward(self) -> dict:
        if self.active_run is None:
            raise ValueError(PlayerText("errors.noCampaign", "No active run."))
        RunManager.reroll_reward(self.active_run)
        self._persist_active_run()
        return self.build_session_payload()

    def claim_reward(self, power_id_str: Optional[str], replace_power_id_str: Optional[str]) -> dict:
        if self.active_run is None:
            raise ValueError(PlayerText("errors.noCampaign", "No active run."))
        pid = PowerId(power_id_str) if power_id_str else None
        rep = PowerId(replace_power_id_str) if replace_power_id_str else None
        RunManager.claim_reward(self.active_run, pid, replace_power_id=rep)
        self.profile.highest_act_reached = max(
            self.profile.highest_act_reached, self.active_run.current_act
        )
        newly = evaluate_permanent_unlocks(
            existing_unlocks=self.profile.unlocked_ids,
            total_encounters_won=self.profile.total_encounters_won,
            highest_act_reached=self.profile.highest_act_reached,
            bosses_defeated=self.profile.bosses_defeated,
        )
        if newly:
            self.profile.unlocked_ids.extend(newly)
            self.active_run.newly_unlocked_ids.extend(newly)
        self.store.save_profile(self.profile)
        self._persist_active_run()
        return self.build_session_payload()

    def resolve_event(self, choice_id: str, replace_power_id_str: Optional[str]) -> dict:
        if self.active_run is None:
            raise ValueError(PlayerText("errors.noCampaign", "No active run."))
        rep = PowerId(replace_power_id_str) if replace_power_id_str else None
        RunManager.resolve_event(self.active_run, choice_id, replace_power_id=rep)
        self._persist_active_run()
        return self.build_session_payload()

    def get_ai_lab_data(self) -> dict:
        self.registry.reload()
        training_summary = self.registry.load_training_summary()
        balance_report = None
        bal_path = self.reports_dir / "balance_report.json"
        if bal_path.exists():
            try:
                balance_report = json.loads(bal_path.read_text(encoding="utf-8"))
            except Exception:
                balance_report = None
        return {
            "game_version": GAME_VERSION,
            "rules_version": RULES_VERSION,
            "loaded_models": self.registry.list_loaded_models(),
            "incompatible_models": self.registry.list_incompatible_models(),
            "replays": self.store.list_match_replays(),
            "training_summary": training_summary,
            "balance_report": balance_report,
            "player_behavior": self.profile.behavior.summary_dict(),
        }

    def run_live_ai_evaluation(
        self, archetype: str, opponent: str, pairs: int, seed: int
    ) -> dict:
        self.registry.reload()
        if archetype == "general":
            pol = self.registry._policies.get("general") or HeuristicPolicy()
            arch_enum = None
        else:
            arch_enum = ArchetypeId(archetype)
            pol = self.registry.get_opponent_policy(arch_enum, mode="auto")

        opp_pol = HeuristicPolicy() if opponent == "heuristic" else RandomPolicy()
        res = evaluate_policy_pair(
            pol,
            opp_pol,
            num_pairs=pairs,
            base_seed=seed,
            archetype_a=arch_enum,
            deterministic_a=True,
            deterministic_b=(opponent == "heuristic"),
        )
        return {
            "evaluated_policy": self.registry.describe_policy(pol),
            "opponent_policy": self.registry.describe_policy(opp_pol),
            "result": res.to_dict(),
        }
