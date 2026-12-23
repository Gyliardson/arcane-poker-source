"""Persistent session & atomic state manager for Expeditions & Chronicles (Goal 02 + Goal 03)."""

from __future__ import annotations

import hashlib
import json
import logging
import random
import secrets
import time
from collections import OrderedDict
from contextlib import contextmanager
from copy import deepcopy
from dataclasses import dataclass, field, replace
from pathlib import Path
from threading import RLock
from time import perf_counter_ns
from typing import Dict, List, Optional, Sequence, Tuple

from arcane_poker.player_text import PlayerText
from arcane_poker.config.balance import ARCHETYPE_CONFIGS, RULES_VERSION, PowerId
from arcane_poker.engine.actions import Action, ActionType, DecisionType, IllegalActionError
from arcane_poker.lab.engine import LabAuthorizedView, LabMatchEngine, LabMatchState
from arcane_poker.lab.policies import choose_grimoire_reserve
from arcane_poker.lab.power_catalog import GRIMOIRE_CONDITION, GRIMOIRE_VERSION, power_ids, power_spec, power_text_id
from arcane_poker.lab.variants import (
    get_power_valid_phase_indices,
    get_power_valid_phase_labels,
    resolve_journey_duel_rules,
    resolve_power_condition,
)
from arcane_poker.ml.strategic_encoding import Adaptation, DuelDossier
from arcane_poker.persistence.compatibility import (
    STRATEGIC_REPLAY_VERSION, UNVERSIONED_JOURNEY_ENGINE_RULES, UNVERSIONED_JOURNEY_RULES,
    SnapshotProblem, SnapshotReadUnavailable, SnapshotRecovery, replay_trace, require_version, restore_rng, snapshot_object,
)
from arcane_poker.persistence.journey_snapshots import JourneySnapshots, JsonJourneySnapshots
from arcane_poker.progression.artifacts import ARTIFACT_CATALOG, MAX_EQUIPPED_ARTIFACTS, ORDERED_ARTIFACT_IDS
from arcane_poker.progression.economy import WAGER_CATALOG, compute_duel_payout, settle_wager
from arcane_poker.progression.encounter_conditions import with_encounter_condition
from arcane_poker.progression.enemies import pick_enemy_for_node
from arcane_poker.progression.events import (
    EVENT_SPECS,
    apply_catalog_event_choice,
    generate_catalog_event,
    generate_preparation_event,
    generate_sanctuary_event,
    public_event_state,
    upgrade_event_challenge,
)
from arcane_poker.progression.inventory import (
    add_power_to_collection,
    apply_power_upgrade,
    sell_artifact,
    sell_power,
    set_equipped_artifacts,
    set_grimoire_formation,
)
from arcane_poker.progression.journey_economy import (
    PROGRESSION_CONTRACTS,
    RESERVE_ID,
    acquisition_policy,
    act_service,
    amulet_full_effect,
    apply_reserve_offer,
    contract_options,
    reserve_pending,
    rival_initial_focus,
    service_options,
)
from arcane_poker.progression.map_generator import CHRONICLE_PASSAGES, build_chronicle_act_map, generate_procedural_act_map
from arcane_poker.progression.map_models import ActMapState
from arcane_poker.progression.merchant import (
    MerchantStockState,
    buy_merchant_offer,
    generate_merchant_stock,
    preview_merchant_reroll,
    reroll_merchant_stock,
)
from arcane_poker.progression.models import (
    ActiveWager,
    JourneyNode,
    JourneyStage,
    MAX_COLLECTION_SIZE,
    NodeKind,
    RunBuildState,
)
from arcane_poker.progression.modifiers import SeatBuildModifiers, compile_seat_modifiers
from arcane_poker.progression.opponents import (
    get_calibrated_opponent,
    get_journey_opponent_policy,
    resolve_calibrated_competence,
    resolve_opponent_competence,
)
from arcane_poker.progression.records import ExpeditionRecordsStore
from arcane_poker.progression.rewards import (
    RewardScreenState,
    claim_reward_offer,
    generate_post_duel_rewards,
    generate_relic_node_rewards,
    reroll_reward_offers,
    skip_reward_offers,
)
from arcane_poker.progression.starter import (
    INITIAL_FRAGMENTS,
    INITIAL_LIVES,
    STARTING_CORES,
    StartingCoreSpec,
    apply_starter_core,
    apply_starter_draft_pick,
    create_starter_build,
    generate_core_offers,
    generate_starter_draft_offer,
)
from arcane_poker.progression.strategic_rival import ExpeditionPolicy
from arcane_poker.progression.upgrades import (
    BUILD_UPGRADE_CATALOG,
    POWER_UPGRADE_CATALOG,
    POWER_UPGRADES_BY_ID,
    PRECISE_TRANSMUTATION_JOURNEY_SUMMARY,
)

VALID_JOURNEY_MODES = ("expedition", "chronicle")
ACT_TRAVERSAL_BONUS_FRAGMENTS = 15
CHALLENGE_WIN_BONUS_FRAGMENTS = 20


def _validate_mode(mode: str) -> str:
    m = str(mode or "expedition").strip().lower()
    if m not in VALID_JOURNEY_MODES:
        raise ValueError(f"Modalidade de jornada inválida: {mode}")
    return m


logger = logging.getLogger(__name__)
LEGACY_JOURNEY_REVISION = 1
CURRENT_JOURNEY_REVISION = 2
DEFAULT_JOURNEY_REVISION = CURRENT_JOURNEY_REVISION
TERMINAL_OUTCOMES = {
    JourneyStage.DEFEAT: "defeat",
    JourneyStage.VICTORY: "chronicle_victory",
    JourneyStage.VOLUNTARY_END: "voluntary_exit",
}


@dataclass
class JourneyRunState:
    journey_id: str
    seed: int
    mode: str
    stage: JourneyStage
    lives: int
    max_lives: int
    act_number: int
    act_map: ActMapState
    build: RunBuildState
    rules_revision: int = LEGACY_JOURNEY_REVISION
    chronicle_stages: int = 1
    precise_transmutation: bool = False
    state_revision: int = 1
    rng_calls: int = 0
    core_offers: List[StartingCoreSpec] = field(default_factory=list)
    chosen_core_id: Optional[str] = None
    draft_step: int = 0
    draft_offers: List[dict] = field(default_factory=list)
    initial_build_snapshot: Optional[dict] = None
    extra_scout_count: int = 0
    pending_next_duel_rival_focus: int = 0
    pending_conditional_bounty: Optional[dict] = None
    last_event_outcome: Optional[dict] = None
    active_wager: Optional[ActiveWager] = None
    advance_after_reward: bool = True
    reward_state: Optional[RewardScreenState] = None
    merchant_state: Optional[MerchantStockState] = None
    event_state: Optional[dict] = None
    last_duel_summary: Optional[dict] = None
    history: List[dict] = field(default_factory=list)
    seen_reward_ids: List[str] = field(default_factory=list)
    seen_merchant_ids: List[str] = field(default_factory=list)
    seen_event_ids: List[str] = field(default_factory=list)
    visited_acts_summary: List[dict] = field(default_factory=list)
    acts_completed: int = 0
    duels_won: int = 0
    duels_played: int = 0
    bosses_defeated: int = 0
    current_win_streak: int = 0
    max_win_streak: int = 0
    fragments_earned_total: int = INITIAL_FRAGMENTS
    fragments_spent_total: int = 0

    # Active match persistence metadata
    match_seed: Optional[int] = None
    match_starting_player: int = 0
    match_p0_formation: Tuple[PowerId, ...] = ()
    match_p1_formation: Tuple[PowerId, ...] = ()
    match_p1_scouted: Tuple[PowerId, ...] = ()
    match_p0_artifacts: Tuple[str, ...] = ()
    match_p0_power_upgrades: Dict[str, str] = field(default_factory=dict)
    match_p0_build_upgrades: Tuple[str, ...] = ()
    match_p1_artifacts: Tuple[str, ...] = ()
    match_p1_hand1_focus: int = 0
    match_action_trace: List[Tuple[int, dict]] = field(default_factory=list)
    match_hand_number: int = 1
    match_opponent_rng_state: Optional[list] = None
    match_nonce: Optional[str] = None
    match_strategic_policy: Optional[str] = None

    @property
    def uses_v080_rules(self) -> bool:
        return self.rules_revision == CURRENT_JOURNEY_REVISION

    def adopt_current_rules_at_boundary(self) -> None:
        if self.stage in (JourneyStage.MAP, JourneyStage.ACT_COMPLETE):
            self.rules_revision = max(self.rules_revision, DEFAULT_JOURNEY_REVISION)

    def recognize_preview_rules(self) -> None:
        # The unpublished v0.8 preview still wrote schema 1. Recover its rules
        # when the save contains a choice or effect only that preview produced.
        if self.active_wager and (
            self.active_wager.wager_id in PROGRESSION_CONTRACTS or self.active_wager.rival_hand1_arcana
        ):
            self.rules_revision = CURRENT_JOURNEY_REVISION
        elif any(event.get("type") in {"journey_contract", "journey_service", "adaptation_reserve"}
                 for event in self.history):
            self.rules_revision = CURRENT_JOURNEY_REVISION
        else:
            offers = (self.reward_state or self.merchant_state)
            if offers and any(offer.offer_id == RESERVE_ID or offer.payload.get("advanced") for offer in offers.offers):
                self.rules_revision = CURRENT_JOURNEY_REVISION

    def current_node(self) -> Optional[JourneyNode]:
        if self.act_map.current_node_id is None:
            return None
        try:
            return self.act_map.get_node(self.act_map.current_node_id)
        except ValueError:
            return None


@dataclass
class _ModeSlot:
    run: Optional[JourneyRunState] = None
    active_match: Optional[LabMatchState] = None
    ai_rng: Optional[random.Random] = None
    last_step_events: List[dict] = field(default_factory=list)
    telemetry_flushed: bool = False
    terminal_recorded: bool = False
    empty_revision: str | None = None
    recovery: SnapshotRecovery | None = None
    loaded: bool = False


class ValidatedJourneyPreviews:
    """Remember opaque fingerprints of successfully restored portal snapshots."""

    def __init__(self) -> None:
        self._lock = RLock()
        self._digests: OrderedDict[bytes, None] = OrderedDict()

    def contains(self, digest: bytes) -> bool:
        with self._lock:
            if digest not in self._digests:
                return False
            self._digests.move_to_end(digest)
            return True

    def remember(self, digest: bytes) -> None:
        with self._lock:
            self._digests[digest] = None
            self._digests.move_to_end(digest)
            if len(self._digests) > 256:
                self._digests.popitem(last=False)


class JourneySessionManager:
    """Manages isolated concurrent Expedition & Chronicle runs under data/progression_p04."""

    def __init__(
        self, journey_dir: Path | str, *, expedition_policy: ExpeditionPolicy | None = None,
        isolated: bool = False,
        snapshots: JourneySnapshots | None = None,
        records_store: ExpeditionRecordsStore | None = None,
        local_revision_tokens: bool = False,
        validated_previews: ValidatedJourneyPreviews | None = None,
    ) -> None:
        self.journey_dir = Path(journey_dir)
        self.expedition_policy = expedition_policy
        self.isolated = isolated
        self.use_revision_tokens = isolated or local_revision_tokens
        if not isolated:
            self.journey_dir.mkdir(parents=True, exist_ok=True)
        self.transactional_snapshots = snapshots is not None and isolated
        self.snapshots = snapshots if snapshots is not None else JsonJourneySnapshots(self.journey_dir)
        self.validated_previews = validated_previews
        self.telemetry_file = self.journey_dir / "telemetry.jsonl"
        self.records_store = records_store if records_store is not None else ExpeditionRecordsStore(
            self.journey_dir / "expedition_records.json", strict=isolated,
        )
        self.lock = RLock()
        self._slots: Dict[str, _ModeSlot] = {
            "expedition": _ModeSlot(),
            "chronicle": _ModeSlot(),
        }
        if not isolated:
            for mode in VALID_JOURNEY_MODES:
                try:
                    self._slot(mode)
                except OSError:
                    logger.warning("Could not read a local %s snapshot", mode)

    def _slot_file(self, mode: str) -> Path:
        m = _validate_mode(mode)
        return self.journey_dir / f"active_{m}.json"

    def _slot(self, mode: str = "expedition") -> _ModeSlot:
        m = _validate_mode(mode)
        slot = self._slots[m]
        if not slot.loaded:
            self._restore_from_disk(m)
            slot.loaded = True
        return slot

    # Backward-compatible default ("expedition") properties for single-run helpers/scripts
    @property
    def active_file(self) -> Path:
        return self._slot_file("expedition")

    @property
    def run(self) -> Optional[JourneyRunState]:
        return self._slot().run

    @run.setter
    def run(self, value: Optional[JourneyRunState]) -> None:
        self._slots["expedition"].run = value

    @property
    def active_match(self) -> Optional[LabMatchState]:
        return self._slot().active_match

    @active_match.setter
    def active_match(self, value: Optional[LabMatchState]) -> None:
        self._slots["expedition"].active_match = value

    @property
    def _ai_rng(self) -> Optional[random.Random]:
        return self._slots["expedition"].ai_rng

    @_ai_rng.setter
    def _ai_rng(self, value: Optional[random.Random]) -> None:
        self._slots["expedition"].ai_rng = value

    @property
    def _last_step_events(self) -> List[dict]:
        return self._slots["expedition"].last_step_events

    @_last_step_events.setter
    def _last_step_events(self, value: List[dict]) -> None:
        self._slots["expedition"].last_step_events = value

    def _next_rng(self, run: JourneyRunState, salt: int, *, advance: bool = True) -> random.Random:
        calls = run.rng_calls + 1
        if advance:
            run.rng_calls = calls
        if self.isolated:
            digest = hashlib.sha256(f"journey:{run.seed}:{salt}:{calls}:{run.act_number}".encode()).digest()
            return random.Random(int.from_bytes(digest[:16], "big"))
        return random.Random((run.seed ^ (salt * 0x9E3779B9) ^ calls ^ (run.act_number * 0x517CC1B7)) & 0x7FFFFFFF)

    @contextmanager
    def transaction(self, mode: str = "expedition"):
        m = _validate_mode(mode)
        with self.lock:
            self._record_terminal(m)
            try:
                yield
            except Exception:
                if not self.transactional_snapshots:
                    self._slots[m] = _ModeSlot()
                    self._slot(m)
                raise

    def revision_token(self, mode: str) -> str:
        m = _validate_mode(mode)
        slot = self._slot(m)
        if slot.recovery:
            return slot.recovery.revision
        if slot.run is not None:
            return f'"{slot.run.journey_id}:{slot.run.state_revision}"'
        empty = slot.empty_revision or hashlib.sha256(f"{self.journey_dir.parent.name}:{m}".encode()).hexdigest()
        return f'"{empty}"'

    def snapshot_recovery(self, mode: str) -> SnapshotRecovery | None:
        return self._slot(mode).recovery

    def _compile_match_modifiers(self, run: JourneyRunState) -> Tuple[SeatBuildModifiers, SeatBuildModifiers]:
        m0 = compile_seat_modifiers(
            run.match_p0_artifacts,
            run.match_p0_power_upgrades,
            run.match_p0_build_upgrades,
        )
        node = run.current_node()
        enemy_upgrades = dict(node.enemy.power_upgrades) if node and node.enemy else None
        m1 = compile_seat_modifiers(
            run.match_p1_artifacts,
            enemy_upgrades,
            hand1_focus_bonus=run.match_p1_hand1_focus,
        )
        if node and node.enemy and node.enemy.guardian_ability:
            m1 = replace(m1, guardian_ability=node.enemy.guardian_ability)
        if run.active_wager and run.active_wager.rival_hand1_arcana:
            m1 = replace(m1, hand1_starting_arcana_delta=(
                m1.hand1_starting_arcana_delta + run.active_wager.rival_hand1_arcana
            ))
        if reserve_pending(run):
            m0 = replace(m0, swap_focus_bonus=m0.swap_focus_bonus + 1)
        service = act_service(run)
        if service and service["before_duel"] == run.duels_played:
            match service["kind"]:
                case "preparation":
                    m0 = replace(m0, hand1_starting_arcana_delta=m0.hand1_starting_arcana_delta + 1)
                case "adaptation":
                    m0 = replace(m0, swap_recovery_bonus=max(1, m0.swap_recovery_bonus))
                case "channeling":
                    m0 = replace(m0, concentrate_preserves_focus=True)
        condition = node.encounter_condition if node else None
        return with_encounter_condition(m0, condition), with_encounter_condition(m1, condition)

    def _restore_from_disk(self, mode: str = "expedition", *, preview_only: bool = False) -> JourneyRunState | None:
        m = _validate_mode(mode)
        slot = self._slots[m]
        raw = None
        try:
            raw = self.snapshots.read(m)
            if raw is None:
                return
            raw = snapshot_object(raw)
            schema = raw.get("schema_version", LEGACY_JOURNEY_REVISION)
            require_version(schema, LEGACY_JOURNEY_REVISION if schema == LEGACY_JOURNEY_REVISION
                            else CURRENT_JOURNEY_REVISION)
            require_version(raw.get("rules_version", UNVERSIONED_JOURNEY_RULES), RULES_VERSION)
            if "empty_revision" in raw:
                if not isinstance(raw["empty_revision"], str) or not raw["empty_revision"] or "journey_id" in raw:
                    raise SnapshotProblem("Invalid empty journey revision")
                slot.empty_revision = raw["empty_revision"]
                return
            if raw.get("mode", m) != m:
                raise SnapshotProblem("Snapshot belongs to another journey mode")
            require_version(raw.get("engine_rules_version", UNVERSIONED_JOURNEY_ENGINE_RULES), GRIMOIRE_VERSION)
            require_version(raw.get("replay_version", 1), STRATEGIC_REPLAY_VERSION)
            act_map = ActMapState.from_storage_dict(raw["act_map"])
            build = RunBuildState.from_storage_dict(raw["build"])
            core_offers = [STARTING_CORES[cid] for cid in raw.get("core_offers", []) if cid in STARTING_CORES]
            reward_raw = raw.get("reward_state")
            merchant_raw = raw.get("merchant_state")
            wager_raw = raw.get("active_wager")

            run = JourneyRunState(
                journey_id=str(raw["journey_id"]),
                seed=int(raw["seed"]),
                mode=_validate_mode(raw.get("mode", m)),
                stage=JourneyStage(raw["stage"]),
                lives=int(raw["lives"]),
                max_lives=int(raw.get("max_lives", INITIAL_LIVES)),
                act_number=int(raw.get("act_number", act_map.act_number)),
                act_map=act_map,
                build=build,
                rules_revision=schema,
                state_revision=int(raw.get("state_revision", 1)),
                rng_calls=int(raw.get("rng_calls", 0)),
                core_offers=core_offers,
                chosen_core_id=raw.get("chosen_core_id"),
                draft_step=int(raw.get("draft_step", 0)),
                draft_offers=list(raw.get("draft_offers", [])),
                initial_build_snapshot=raw.get("initial_build_snapshot"),
                extra_scout_count=int(raw.get("extra_scout_count", 0)),
                pending_next_duel_rival_focus=int(raw.get("pending_next_duel_rival_focus", 0)),
                pending_conditional_bounty=raw.get("pending_conditional_bounty"),
                last_event_outcome=raw.get("last_event_outcome"),
                active_wager=ActiveWager.from_dict(wager_raw) if wager_raw else None,
                advance_after_reward=bool(raw.get("advance_after_reward", True)),
                reward_state=RewardScreenState.from_storage_dict(reward_raw) if reward_raw else None,
                merchant_state=MerchantStockState.from_storage_dict(merchant_raw) if merchant_raw else None,
                event_state=upgrade_event_challenge(raw.get("event_state")),
                last_duel_summary=raw.get("last_duel_summary"),
                history=list(raw.get("history", [])),
                seen_reward_ids=list(raw.get("seen_reward_ids", [])),
                seen_merchant_ids=list(raw.get("seen_merchant_ids", [])),
                seen_event_ids=list(raw.get("seen_event_ids", [])),
                visited_acts_summary=list(raw.get("visited_acts_summary", [])),
                acts_completed=int(raw.get("acts_completed", 0)),
                duels_won=int(raw.get("duels_won", 0)),
                duels_played=int(raw.get("duels_played", 0)),
                bosses_defeated=int(raw.get("bosses_defeated", 0)),
                current_win_streak=int(raw.get("current_win_streak", 0)),
                max_win_streak=int(raw.get("max_win_streak", 0)),
                fragments_earned_total=int(raw.get("fragments_earned_total", INITIAL_FRAGMENTS)),
                fragments_spent_total=int(raw.get("fragments_spent_total", 0)),
                match_seed=raw.get("match_seed"),
                match_starting_player=int(raw.get("match_starting_player", 0)),
                match_p0_formation=tuple(PowerId(p) for p in raw.get("match_p0_formation", [])),
                match_p1_formation=tuple(PowerId(p) for p in raw.get("match_p1_formation", [])),
                match_p1_scouted=tuple(PowerId(p) for p in raw.get("match_p1_scouted", [])),
                match_p0_artifacts=tuple(str(a) for a in raw.get("match_p0_artifacts", [])),
                match_p0_power_upgrades={str(k): str(v) for k, v in raw.get("match_p0_power_upgrades", {}).items()},
                match_p0_build_upgrades=tuple(str(b) for b in raw.get("match_p0_build_upgrades", [])),
                match_p1_artifacts=tuple(str(a) for a in raw.get("match_p1_artifacts", [])),
                match_p1_hand1_focus=int(raw.get("match_p1_hand1_focus", 0)),
                match_action_trace=replay_trace(raw.get("match_action_trace", [])),
                match_hand_number=int(raw.get("match_hand_number", 1)),
                match_opponent_rng_state=raw.get("match_opponent_rng_state"),
                match_nonce=raw.get("match_nonce"),
                match_strategic_policy=raw.get("match_strategic_policy"),
                chronicle_stages=int(raw.get("chronicle_stages", 1)),
                precise_transmutation=bool(raw.get("precise_transmutation", False)),
            )

            if schema == LEGACY_JOURNEY_REVISION:
                run.recognize_preview_rules()
            run.adopt_current_rules_at_boundary()

            if run.active_wager and run.active_wager.stake:
                wager = run.active_wager
                run.build.fragments += wager.stake
                run.fragments_spent_total = max(0, run.fragments_spent_total - wager.stake)
                run.active_wager = replace(
                    wager, stake=0, payout_fragments=max(0, wager.payout_fragments - wager.stake),
                )
            elif (run.active_wager and run.active_wager.wager_id == "aposta_duelista"
                  and run.active_wager.payout_fragments == 0):
                # The older runtime may have re-saved the same unfinished duel.
                run.active_wager = WAGER_CATALOG["aposta_duelista"]
            if run.pending_conditional_bounty:
                run.pending_conditional_bounty = {**run.pending_conditional_bounty, "loss_penalty": 0}

            match_state: Optional[LabMatchState] = None
            ai_rng: Optional[random.Random] = None
            if run.stage == JourneyStage.MATCH:
                if type(run.match_seed) is not int:
                    raise SnapshotProblem("Missing or invalid match seed")
                if self.isolated and ("match_action_trace" not in raw or type(raw["match_hand_number"]) is not int
                                      or type(raw["match_starting_player"]) is not int):
                    raise SnapshotProblem("Invalid journey replay coordinates")
                if run.match_starting_player not in (0, 1):
                    raise SnapshotProblem("Invalid journey starting player")
                previews = self.validated_previews if preview_only else None
                if previews is not None:
                    # The complete persisted snapshot, authenticated owner and slot must match
                    # a successful replay in this process. Commands always restore the duel.
                    canonical = json.dumps((str(self.journey_dir), m, raw), sort_keys=True, separators=(",", ":"))
                    digest = hashlib.sha256(canonical.encode("utf-8")).digest()
                    if previews.contains(digest):
                        return run
                rules = resolve_journey_duel_rules(precise_transmutation=run.precise_transmutation)
                mods = self._compile_match_modifiers(run)
                match_state = LabMatchEngine.replay_match(
                    config=rules,
                    p0_powers=run.match_p0_formation,
                    p1_powers=run.match_p1_formation,
                    match_seed=run.match_seed,
                    starting_player=run.match_starting_player,
                    scenario_id="random_free",
                    action_trace=run.match_action_trace,
                    hand_number=run.match_hand_number,
                    p0_initial_scouted_powers=(),
                    p1_initial_scouted_powers=run.match_p1_scouted,
                    seat_modifiers=mods,
                )
                ai_rng = random.Random(run.match_seed ^ 0xA1B2C3)
                restore_rng(ai_rng, run.match_opponent_rng_state)
                if previews is not None:
                    previews.remember(digest)

            if preview_only:
                return run
            slot.run = run
            slot.active_match = match_state
            slot.ai_rng = ai_rng
            slot.telemetry_flushed = run.stage in TERMINAL_OUTCOMES
        except (ValueError, TypeError, LookupError, AttributeError, OverflowError, IllegalActionError) as exc:
            slot.recovery = SnapshotRecovery.from_error(f"{self.journey_dir}:{m}", raw, exc)
            logger.warning("Journey snapshot cannot be restored (%s, %s)", m, slot.recovery.kind)
        except OSError as exc:
            raise SnapshotReadUnavailable("Could not read journey snapshot") from exc
        return None

    def _persist(self, mode: str = "expedition") -> None:
        m = _validate_mode(mode)
        slot = self._slots[m]
        if slot.run is None:
            if self.isolated:
                self.snapshots.write(m, {"schema_version": LEGACY_JOURNEY_REVISION, "empty_revision": slot.empty_revision})
            else:
                self.snapshots.delete(m)
            return

        run = slot.run
        run.adopt_current_rules_at_boundary()
        if slot.active_match is not None:
            run.match_action_trace = list(slot.active_match.action_trace)
            run.match_hand_number = slot.active_match.hand_number
            run.match_starting_player = slot.active_match.starting_player
        if slot.ai_rng is not None:
            v, st, gn = slot.ai_rng.getstate()
            run.match_opponent_rng_state = [v, list(st), gn]

        payload = {
            "schema_version": run.rules_revision,
            "rules_version": RULES_VERSION,
            "engine_rules_version": GRIMOIRE_VERSION,
            "replay_version": STRATEGIC_REPLAY_VERSION,
            "journey_id": run.journey_id,
            "seed": run.seed,
            "mode": run.mode,
            "stage": run.stage.value,
            "lives": run.lives,
            "max_lives": run.max_lives,
            "act_number": run.act_number,
            "act_map": run.act_map.to_storage_dict(),
            "build": run.build.to_storage_dict(),
            "state_revision": run.state_revision,
            "rng_calls": run.rng_calls,
            "core_offers": [c.core_id for c in run.core_offers],
            "chosen_core_id": run.chosen_core_id,
            "draft_step": run.draft_step,
            "draft_offers": run.draft_offers,
            "initial_build_snapshot": run.initial_build_snapshot,
            "extra_scout_count": run.extra_scout_count,
            "pending_next_duel_rival_focus": run.pending_next_duel_rival_focus,
            "pending_conditional_bounty": run.pending_conditional_bounty,
            "last_event_outcome": run.last_event_outcome,
            "active_wager": run.active_wager.to_storage_dict() if run.active_wager else None,
            "advance_after_reward": run.advance_after_reward,
            "reward_state": run.reward_state.to_storage_dict() if run.reward_state else None,
            "merchant_state": run.merchant_state.to_storage_dict() if run.merchant_state else None,
            "event_state": run.event_state,
            "last_duel_summary": run.last_duel_summary,
            "history": run.history,
            "seen_reward_ids": run.seen_reward_ids,
            "seen_merchant_ids": run.seen_merchant_ids,
            "seen_event_ids": run.seen_event_ids,
            "visited_acts_summary": run.visited_acts_summary,
            "acts_completed": run.acts_completed,
            "duels_won": run.duels_won,
            "duels_played": run.duels_played,
            "bosses_defeated": run.bosses_defeated,
            "current_win_streak": run.current_win_streak,
            "max_win_streak": run.max_win_streak,
            "fragments_earned_total": run.fragments_earned_total,
            "fragments_spent_total": run.fragments_spent_total,
            "match_seed": run.match_seed,
            "match_starting_player": run.match_starting_player,
            "match_p0_formation": [p.value for p in run.match_p0_formation],
            "match_p1_formation": [p.value for p in run.match_p1_formation],
            "match_p1_scouted": [p.value for p in run.match_p1_scouted],
            "match_p0_artifacts": list(run.match_p0_artifacts),
            "match_p0_power_upgrades": dict(run.match_p0_power_upgrades),
            "match_p0_build_upgrades": list(run.match_p0_build_upgrades),
            "match_p1_artifacts": list(run.match_p1_artifacts),
            "match_p1_hand1_focus": run.match_p1_hand1_focus,
            "match_action_trace": run.match_action_trace,
            "match_hand_number": run.match_hand_number,
            "match_opponent_rng_state": run.match_opponent_rng_state,
            "match_nonce": run.match_nonce,
            "match_strategic_policy": run.match_strategic_policy,
            "chronicle_stages": run.chronicle_stages,
            "precise_transmutation": run.precise_transmutation,
        }
        self.snapshots.write(m, payload)

    def _record_terminal(self, mode: str, *, write_telemetry: bool = False) -> None:
        slot = self._slot(mode)
        run = slot.run
        if run is None or run.stage not in TERMINAL_OUTCOMES:
            return
        outcome = TERMINAL_OUTCOMES[run.stage]
        if not slot.terminal_recorded:
            self.records_store.record_completion(
                journey_id=run.journey_id,
                mode=run.mode,
                seed=run.seed,
                outcome=outcome,
                acts_completed=run.acts_completed,
                duels_won=run.duels_won,
                bosses_defeated=run.bosses_defeated,
                max_win_streak=run.max_win_streak,
                chosen_core_id=run.chosen_core_id,
                final_grimoire=[p.value for p in run.build.inventory.grimoire],
                equipped_artifacts=list(run.build.equipped_artifacts),
            )
            slot.terminal_recorded = True
        if write_telemetry and not self.isolated and not slot.telemetry_flushed:
            self.telemetry_file.parent.mkdir(parents=True, exist_ok=True)
            record = {
                "timestamp": time.time(),
                "journey_id": run.journey_id,
                "mode": run.mode,
                "seed": run.seed,
                "outcome": outcome,
                "acts_completed": run.acts_completed,
                "duels_won": run.duels_won,
                "bosses_defeated": run.bosses_defeated,
                "max_win_streak": run.max_win_streak,
                "lives_remaining": run.lives,
                "chosen_core_id": run.chosen_core_id,
                "initial_build": run.initial_build_snapshot,
                "final_build": run.build.to_public_dict(),
                "fragments_earned_total": run.fragments_earned_total,
                "fragments_spent_total": run.fragments_spent_total,
                "history": run.history,
            }
            with self.telemetry_file.open("a", encoding="utf-8") as fh:
                fh.write(json.dumps(record, ensure_ascii=False) + "\n")
            slot.telemetry_flushed = True

    @staticmethod
    def get_catalog(*, precise_transmutation: bool = True) -> dict:
        powers = []
        for pid in power_ids(GRIMOIRE_CONDITION):
            sp = power_spec(pid, GRIMOIRE_CONDITION)
            powers.append({
                "id": sp.id.value,
                "text_id": power_text_id(pid, GRIMOIRE_CONDITION),
                "name": sp.name,
                "category": sp.category.value,
                "base_cost": sp.base_cost,
                "summary": sp.summary,
                "rules_detail": sp.rules_detail,
                "grants_focus": sp.grants_focus,
                "is_reactive": sp.is_reactive,
                "upgrades": [
                    {**u.to_dict(), "text_id": "transmutacao_precisa_journey",
                     "summary": PRECISE_TRANSMUTATION_JOURNEY_SUMMARY}
                    if precise_transmutation and u.upgrade_id == "transmutacao_precisa" else u.to_dict()
                    for u in POWER_UPGRADE_CATALOG.get(pid.value, ())
                ],
            })
        return {
            "powers": powers,
            "artifacts": [ARTIFACT_CATALOG[aid].to_dict() for aid in ORDERED_ARTIFACT_IDS],
            "build_upgrades": [b.to_dict() for b in BUILD_UPGRADE_CATALOG.values()],
            "wagers": [w.to_dict() for w in WAGER_CATALOG.values()],
            "starting_cores": [c.to_dict() for c in STARTING_CORES.values()],
            "events": [
                {"event_id": ev.event_id, "title": ev.title, "subtitle": ev.subtitle, "reward_hint": ev.reward_hint}
                for ev in EVENT_SPECS.values()
            ],
            "limits": {
                "max_collection_size": MAX_COLLECTION_SIZE,
                "max_equipped_artifacts": MAX_EQUIPPED_ARTIFACTS,
                "grimoire_size": 6,
            },
        }

    def get_overview(self) -> dict:
        def _preview(mode: str) -> Optional[dict]:
            if self.validated_previews is not None and not self._slots[mode].loaded:
                run = self._restore_from_disk(mode, preview_only=True)
            else:
                run = self._slot(mode).run
            if run is None or run.stage in (JourneyStage.VICTORY, JourneyStage.DEFEAT, JourneyStage.VOLUNTARY_END):
                return None
            return {
                "journey_id": run.journey_id,
                "mode": run.mode,
                "seed": None if self.isolated else run.seed,
                "stage": run.stage.value,
                "act_number": run.act_number,
                "domain_name": run.act_map.domain_name,
                "lives": run.lives,
                "max_lives": run.max_lives,
                "fragments": run.build.fragments,
                "acts_completed": run.acts_completed,
                "duels_won": run.duels_won,
            }

        return {
            "expedition": _preview("expedition"),
            "chronicle": _preview("chronicle"),
            **self._embedded_records(),
        }

    def get_records(self) -> dict:
        if not self.transactional_snapshots:
            for mode in VALID_JOURNEY_MODES:
                self._record_terminal(mode)
        return self.records_store.public_summary(include_seed=not self.isolated)

    def _embedded_records(self) -> dict:
        try:
            return {"records": self.records_store.public_summary(include_seed=not self.isolated)}
        except SnapshotProblem as exc:
            return {"records": None, "records_issue": exc.kind}

    def start_new_journey(self, seed: Optional[int] = None, *, mode: str = "expedition") -> dict:
        m = _validate_mode(mode)
        if self.isolated:
            chosen_seed = secrets.randbits(128)
        else:
            chosen_seed = int(seed) if seed is not None else (
                202601 if m == "chronicle" else (secrets.randbelow(89_999_999) + 10_000_000)
            )
        rng = random.Random(chosen_seed ^ 0x13579)
        core_offers = generate_core_offers(rng)
        act_map = (build_chronicle_act_map("chronicle_1") if m == "chronicle"
                   else generate_procedural_act_map(chosen_seed, 1, private_seed=self.isolated))
        build = create_starter_build(INITIAL_FRAGMENTS)

        slot = self._slot(m)
        slot.recovery = None
        slot.run = JourneyRunState(
            journey_id=secrets.token_hex(8),
            seed=chosen_seed,
            mode=m,
            stage=JourneyStage.INITIAL_CORE,
            lives=INITIAL_LIVES,
            max_lives=INITIAL_LIVES,
            act_number=1,
            act_map=act_map,
            build=build,
            rules_revision=DEFAULT_JOURNEY_REVISION,
            chronicle_stages=len(CHRONICLE_PASSAGES) + 1 if m == "chronicle" else 1,
            precise_transmutation=True,
            core_offers=core_offers,
        )
        slot.active_match = None
        slot.ai_rng = None
        slot.last_step_events = []
        slot.telemetry_flushed = False
        slot.terminal_recorded = False
        slot.empty_revision = None
        self._persist(m)
        return self.build_payload(mode=m)

    def abandon_journey(self, *, mode: str = "expedition") -> dict:
        m = _validate_mode(mode)
        slot = self._slot(m)
        slot.recovery = None
        slot.run = None
        slot.empty_revision = secrets.token_hex(16) if self.isolated else None
        slot.active_match = None
        slot.ai_rng = None
        slot.last_step_events = []
        self._persist(m)
        return self.build_payload(mode=m)

    def pick_starter_core(self, core_id: str, *, mode: str = "expedition") -> dict:
        m = _validate_mode(mode)
        run = self._slots[m].run
        if run is None or run.stage != JourneyStage.INITIAL_CORE:
            raise ValueError(PlayerText("errors.noCoreChoice", "Nenhuma seleção de núcleo inicial ativa."))
        if core_id not in {c.core_id for c in run.core_offers}:
            raise ValueError(PlayerText("errors.invalidCoreChoice", "O núcleo selecionado não faz parte das ofertas desta jornada."))
        apply_starter_core(run.build, core_id)
        run.chosen_core_id = core_id
        run.stage = JourneyStage.INITIAL_DRAFT
        run.draft_step = 0
        run.draft_offers = generate_starter_draft_offer(
            0, run.build.inventory.collection, self._next_rng(run, 10)
        )
        run.state_revision += 1
        self._persist(m)
        return self.build_payload(mode=m)

    def pick_starter_draft(self, power_id: str, *, mode: str = "expedition") -> dict:
        m = _validate_mode(mode)
        run = self._slots[m].run
        if run is None or run.stage != JourneyStage.INITIAL_DRAFT:
            raise ValueError(PlayerText("errors.noDraft", "Nenhuma construção inicial de grimório ativa."))
        offered = [PowerId(o["power_id"]) for o in run.draft_offers]
        complete = apply_starter_draft_pick(run.build, offered, PowerId(power_id))
        if complete:
            run.initial_build_snapshot = {
                "core_id": run.chosen_core_id,
                "grimoire": [p.value for p in run.build.inventory.grimoire],
                "fragments": run.build.fragments,
            }
            run.stage = JourneyStage.MAP
            run.draft_offers = []
        else:
            run.draft_step += 1
            run.draft_offers = generate_starter_draft_offer(
                run.draft_step, run.build.inventory.collection, self._next_rng(run, 11 + run.draft_step)
            )
        run.state_revision += 1
        self._persist(m)
        return self.build_payload(mode=m)

    def _resolve_mystery_node(self, run: JourneyRunState, node: JourneyNode) -> NodeKind:
        if node.resolved_kind is None:
            digest = hashlib.sha256(f"mystery:{run.act_map.map_seed}:{node.node_id}".encode()).digest()
            mrng = random.Random(int.from_bytes(digest[:8], "big"))
            roll = mrng.random()
            if roll < 0.48:
                node.resolved_kind = NodeKind.EVENT
                pool = [eid for eid in EVENT_SPECS if eid not in run.seen_event_ids] or list(EVENT_SPECS)
                node.event_id = mrng.choice(pool)
            elif roll < 0.72:
                node.resolved_kind = NodeKind.RELIC
            elif roll < 0.86:
                node.resolved_kind = NodeKind.MERCHANT
            else:
                node.resolved_kind = NodeKind.CHALLENGE
                node.challenge_modifier = "rival_focus_1"
                node.enemy = pick_enemy_for_node(mrng, act=run.act_number, node_kind=NodeKind.CHALLENGE)
        if node.resolved_kind == NodeKind.CHALLENGE:
            node.is_optional_challenge = True
            if node.enemy is not None:
                node.title = f"Desafio · {node.enemy.name}"
                node.subtitle = node.enemy.name
        elif node.resolved_kind == NodeKind.EVENT:
            ev_id = node.event_id or "espelho_cartografico"
            node.event_id = ev_id
            if ev_id in EVENT_SPECS:
                node.title = EVENT_SPECS[ev_id].title
                node.subtitle = EVENT_SPECS[ev_id].subtitle
        elif node.resolved_kind == NodeKind.RELIC:
            node.title = "Relicário Velado"
            node.subtitle = "Descoberta de Artefato"
        elif node.resolved_kind == NodeKind.MERCHANT:
            node.title = "Empório Clandestino"
            node.subtitle = "Mercador das Névoas"
        node.visibility = "revealed"
        return node.resolved_kind

    def travel_to_node(self, node_id: str, *, mode: str = "expedition") -> dict:
        m = _validate_mode(mode)
        run = self._slots[m].run
        if run is None or run.stage != JourneyStage.MAP:
            raise ValueError(PlayerText("errors.mapNotActive", "Navegação pelo mapa disponível apenas na tela de exploração."))
        if not run.act_map.can_travel_to(node_id):
            raise ValueError(PlayerText("errors.routeUnavailable", f"Caminho inválido ou inacessível no mapa: {node_id}"))

        node = run.act_map.get_node(node_id)
        run.last_event_outcome = None
        run.act_map.current_node_id = node_id
        if not run.act_map.visited_path or run.act_map.visited_path[-1] != node_id:
            run.act_map.visited_path.append(node_id)
        if node_id not in run.act_map.revealed_node_ids:
            run.act_map.revealed_node_ids.append(node_id)

        eff_kind = self._resolve_mystery_node(run, node) if node.kind == NodeKind.MYSTERY else node.effective_kind
        run.history.append({
            "type": "map_travel",
            "act": run.act_number,
            "node_id": node.node_id,
            "kind": node.kind.value,
            "resolved_kind": eff_kind.value,
        })

        if eff_kind in (NodeKind.DUEL, NodeKind.ELITE, NodeKind.BOSS, NodeKind.CHALLENGE):
            run.stage = JourneyStage.PREP
        elif eff_kind == NodeKind.MERCHANT:
            stock = generate_merchant_stock(
                run.build,
                rng=self._next_rng(run, 300 + node.index),
                act=node.act,
                lives=run.lives,
                max_lives=run.max_lives,
                node_id=node.node_id,
                seen_ids=run.seen_merchant_ids,
                grant_amulet_refresh=amulet_full_effect(run),
                policy=acquisition_policy(run, node),
            )
            run.merchant_state = stock
            run.seen_merchant_ids = list(stock.seen_ids)
            run.stage = JourneyStage.MERCHANT
        elif eff_kind == NodeKind.RELIC:
            relic_reward = generate_relic_node_rewards(
                run.build,
                rng=self._next_rng(run, 380 + node.index),
                seen_offer_ids=run.seen_reward_ids,
                source_node_id=node.node_id,
                policy=acquisition_policy(run, node),
            )
            apply_reserve_offer(run, relic_reward)
            run.advance_after_reward = True
            run.reward_state = relic_reward
            run.seen_reward_ids = list(relic_reward.seen_offer_ids)
            run.stage = JourneyStage.REWARD
        elif eff_kind == NodeKind.SANCTUARY:
            run.event_state = generate_sanctuary_event(
                run.build,
                rng=self._next_rng(run, 400 + node.index),
                lives=run.lives,
                max_lives=run.max_lives,
                node_id=node.node_id,
            )
            run.stage = JourneyStage.EVENT
        elif eff_kind == NodeKind.PREPARATION:
            run.event_state = generate_preparation_event(
                run.build,
                rng=self._next_rng(run, 420 + node.index),
                lives=run.lives,
                max_lives=run.max_lives,
                node_id=node.node_id,
            )
            run.stage = JourneyStage.EVENT
        else:
            ev_id = node.event_id
            if not ev_id:
                pool = [k for k in EVENT_SPECS if k not in run.seen_event_ids] or list(EVENT_SPECS)
                ev_id = self._next_rng(run, 440 + node.index).choice(pool)
                node.event_id = ev_id
            if ev_id not in run.seen_event_ids:
                run.seen_event_ids.append(ev_id)
            run.event_state = generate_catalog_event(
                ev_id,
                run.build,
                rng=self._next_rng(run, 450 + node.index),
                lives=run.lives,
                max_lives=run.max_lives,
                node_id=node.node_id,
                act_map=run.act_map,
            )
            run.stage = JourneyStage.EVENT

        run.state_revision += 1
        self._persist(m)
        return self.build_payload(mode=m)

    def decline_optional_challenge(self, *, mode: str = "expedition") -> dict:
        m = _validate_mode(mode)
        run = self._slots[m].run
        if run is None or run.stage != JourneyStage.PREP:
            raise ValueError(PlayerText("errors.noOptionalChallenge", "Nenhum desafio opcional ativo para contornar."))
        node = run.current_node()
        if node is None or not (node.is_optional_challenge or node.effective_kind == NodeKind.CHALLENGE):
            raise ValueError(PlayerText("errors.requiredEncounter", "Apenas desafios opcionais podem ser contornados sem combate."))
        run.extra_scout_count += 1
        if node.node_id not in run.act_map.completed_node_ids:
            run.act_map.completed_node_ids.append(node.node_id)
        run.last_event_outcome = {
            "event_title": node.title,
            "title": "Desafio Contornado com Cautela",
            "outcome_detail": "Você evitou o confronto opcional, preservou vitalidade e obteve +1 Reconhecimento.",
            "lives": run.lives,
        }
        run.history.append({"type": "challenge_declined", "act": run.act_number, "node_id": node.node_id})
        run.stage = JourneyStage.MAP
        run.state_revision += 1
        self._persist(m)
        return self.build_payload(mode=m)

    def _require_out_of_duel_stage(self, mode: str) -> JourneyRunState:
        run = self._slots[_validate_mode(mode)].run
        if run is None:
            raise ValueError(PlayerText("errors.noJourney", "Nenhuma jornada ativa."))
        if run.stage not in (
            JourneyStage.MAP,
            JourneyStage.PREP,
            JourneyStage.MERCHANT,
            JourneyStage.REWARD,
            JourneyStage.ACT_COMPLETE,
        ):
            raise ValueError(PlayerText("errors.loadoutDuringDuel", "Reorganização ou venda disponível apenas fora dos duelos."))
        return run

    def update_loadout(
        self,
        *,
        grimoire_formation: Optional[Sequence[str]] = None,
        equipped_artifacts: Optional[Sequence[str]] = None,
        mode: str = "expedition",
    ) -> dict:
        m = _validate_mode(mode)
        run = self._require_out_of_duel_stage(m)
        if grimoire_formation is not None:
            set_grimoire_formation(run.build, [PowerId(p) for p in grimoire_formation])
        if equipped_artifacts is not None:
            set_equipped_artifacts(run.build, equipped_artifacts)
        run.state_revision += 1
        self._persist(m)
        return self.build_payload(mode=m)

    def sell_collection_power(self, power_id: str, *, mode: str = "expedition") -> dict:
        m = _validate_mode(mode)
        run = self._require_out_of_duel_stage(m)
        refund = sell_power(run.build, PowerId(power_id))
        run.fragments_earned_total += refund
        run.state_revision += 1
        self._persist(m)
        return self.build_payload(mode=m)

    def sell_owned_artifact(self, artifact_id: str, *, mode: str = "expedition") -> dict:
        m = _validate_mode(mode)
        run = self._require_out_of_duel_stage(m)
        refund = sell_artifact(run.build, artifact_id)
        run.fragments_earned_total += refund
        run.state_revision += 1
        self._persist(m)
        return self.build_payload(mode=m)

    def buy_prep_service(self, service_id: str, *, mode: str = "expedition") -> dict:
        m = _validate_mode(mode)
        run = self._slot(m).run
        service = next((offer for offer in service_options(run) if offer.service_id == service_id), None) if run else None
        if run is None or service is None:
            raise ValueError(PlayerText("errors.prepServiceUnavailable", "Serviço indisponível neste preparo."))
        if run.build.fragments < service.price:
            raise ValueError(PlayerText("errors.shardsRequired", "Fragmentos insuficientes.", cost=service.price))

        build = deepcopy(run.build)
        if service.power and service.upgrade:
            if service.kind == "reforge":
                del build.power_upgrades[service.power.value]
            apply_power_upgrade(build, service.power, service.upgrade)
        elif service.power and service.outgoing:
            build.inventory.collection.remove(service.outgoing)
            add_power_to_collection(build, service.power)
        build.fragments -= service.price
        build.validate()
        run.build = build
        run.fragments_spent_total += service.price
        run.history.append({**service.to_dict(), "type": "journey_service",
                            "act": run.act_number, "before_duel": run.duels_played})
        run.state_revision += 1
        self._persist(m)
        return self.build_payload(mode=m)

    def start_duel(self, wager_id: Optional[str] = None, *, mode: str = "expedition") -> dict:
        m = _validate_mode(mode)
        slot = self._slots[m]
        run = slot.run
        if run is None or run.stage != JourneyStage.PREP:
            raise ValueError(PlayerText("errors.noDuelPreparation", "A jornada não está na etapa de preparação para duelo."))
        node = run.current_node()
        if node is None or not node.is_combat or node.enemy is None:
            raise ValueError(PlayerText("errors.noDuelPreparation", "O nó atual não é um encontro de combate."))

        wager: Optional[ActiveWager] = None
        if wager_id:
            offer = next(((contract, reason) for contract, reason in contract_options(run, node)
                          if contract.wager_id == wager_id), None)
            if offer is None or offer[1] is not None:
                raise ValueError(PlayerText("errors.wagerUnavailable", "Contrato indisponível neste preparo."))
            wager = offer[0]

        enemy = node.enemy
        total_scouted = min(len(enemy.grimoire_powers), len(enemy.scouted_powers) + run.extra_scout_count)
        scouted_powers = tuple(dict.fromkeys((*enemy.scouted_powers, *enemy.grimoire_powers)))[:total_scouted]
        match_rng = self._next_rng(run, 100 + node.index)
        match_seed = secrets.randbits(128) if self.isolated else match_rng.randint(100_000, 99_999_999)
        starting_player = match_rng.randint(0, 1)

        total_rival_hand1_focus = rival_initial_focus(run, node) + (wager.rival_hand1_focus if wager else 0)

        run.active_wager = wager
        if wager and wager.wager_id in PROGRESSION_CONTRACTS:
            run.history.append({"type": "journey_contract", "act": run.act_number,
                                "node_id": node.node_id, "wager_id": wager.wager_id})
        run.match_seed = match_seed
        run.match_starting_player = starting_player
        run.match_p0_formation = tuple(run.build.inventory.grimoire)
        run.match_p1_formation = tuple(enemy.grimoire_powers)
        run.match_p1_scouted = scouted_powers
        run.match_p0_artifacts = tuple(run.build.equipped_artifacts)
        run.match_p0_power_upgrades = dict(run.build.power_upgrades)
        run.match_p0_build_upgrades = tuple(run.build.build_upgrades)
        run.match_p1_artifacts = tuple(enemy.artifacts)
        run.match_p1_hand1_focus = total_rival_hand1_focus
        run.match_nonce = secrets.token_hex(12)
        run.match_strategic_policy = (self.expedition_policy.digest
                                      if self.expedition_policy and m == "expedition" and run.precise_transmutation
                                      else None)

        rules = resolve_journey_duel_rules(precise_transmutation=run.precise_transmutation)
        mods = self._compile_match_modifiers(run)
        sink: List[dict] = []
        match_state = LabMatchEngine.create_match(
            config=rules,
            p0_powers=run.match_p0_formation,
            p1_powers=run.match_p1_formation,
            match_seed=match_seed,
            starting_player=starting_player,
            scenario_id="random_free",
            p1_initial_scouted_powers=run.match_p1_scouted,
            p0_initial_scouted_powers=(),
            event_sink=sink,
            event_viewer_id=0,
            seat_modifiers=mods,
        )
        run.stage = JourneyStage.MATCH
        slot.active_match = match_state
        slot.ai_rng = random.Random(match_seed ^ 0xA1B2C3)
        slot.last_step_events = sink
        self._run_opponent_until_player_turn(m, sink)
        run.state_revision += 1
        self._persist(m)
        return self.build_payload(mode=m, include_step_events=True)

    def _opponent_policy(self, mode: str, node: JourneyNode, *, calibrated: bool = True):
        assert node.enemy is not None
        style = node.enemy.strategy
        level = resolve_calibrated_competence(mode, node.act, node.effective_kind) if calibrated else None
        if level is not None:
            return get_calibrated_opponent(level, style)
        level = resolve_opponent_competence(mode, node.act, node.effective_kind, node.node_id) if style else None
        return get_journey_opponent_policy(style, level)

    def _run_opponent_until_player_turn(self, mode: str, event_sink: Optional[List[dict]] = None) -> None:
        slot = self._slots[mode]
        assert slot.active_match is not None and slot.ai_rng is not None and slot.run is not None
        node = slot.run.current_node()
        assert node is not None and node.enemy is not None
        pol = self._opponent_policy(mode, node, calibrated=slot.run.uses_v080_rules)
        while not slot.active_match.is_finished and not slot.active_match.awaiting_next_hand:
            actor, decision = LabMatchEngine.get_decision_context(slot.active_match)
            if decision == DecisionType.REACTION:
                assert actor is not None
                legal = LabMatchEngine.get_legal_actions(slot.active_match, actor)
                if legal == [Action(ActionType.REACT_PASS)]:
                    LabMatchEngine.step(slot.active_match, actor, legal[0], event_sink, 0)
                    continue
            if actor != 1:
                break
            opp_view = LabMatchEngine.get_authorized_view(slot.active_match, viewer_id=1)
            observe = getattr(self, "_analytics_decision", None)
            if observe:
                manifest = slot.run.match_strategic_policy
                started = perf_counter_ns()
            learned = self._strategic_choice(slot, opp_view)
            opp_act = learned if isinstance(learned, Action) else pol.select_action(opp_view, slot.ai_rng, deterministic=False)
            if observe:
                fallback = self._analytics_fallback(manifest, isinstance(learned, Action))
                observe("strategic_manifest" if manifest else "scripted", manifest, opp_act, started, fallback=fallback)
            LabMatchEngine.step(slot.active_match, 1, opp_act, event_sink=event_sink, event_viewer_id=0)

    def _analytics_fallback(self, manifest: str | None, matched: bool) -> str | None:
        if not manifest or matched:
            return None
        return "policy_unavailable" if not self.expedition_policy or self.expedition_policy.digest != manifest else "no_policy_action"

    def _strategic_choice(self, slot: _ModeSlot, view: LabAuthorizedView) -> Action | Adaptation | None:
        assert slot.run is not None and slot.ai_rng is not None
        if slot.run.match_strategic_policy is None:
            return None
        model = self.expedition_policy
        if model is None or model.digest != slot.run.match_strategic_policy:
            slot.run.match_strategic_policy = None
            return None
        node = slot.run.current_node()
        assert node is not None and node.enemy is not None
        dossier = DuelDossier(
            own_style=node.enemy.strategy,
            encounter=node.encounter_condition,
            own_power_upgrades=tuple(upgrade for _, upgrade in node.enemy.power_upgrades),
        )
        action = model.choose(view, dossier, slot.ai_rng)
        if action is None:
            slot.run.match_strategic_policy = None
        return action

    def _decision_token(self, mode: str = "expedition") -> Optional[str]:
        slot = self._slots[mode]
        if slot.run is None or slot.run.match_nonce is None or slot.active_match is None:
            return None
        rev = f"{slot.run.match_nonce}:{slot.active_match.hand_number}:{len(slot.active_match.action_trace)}"
        return hashlib.sha256(rev.encode()).hexdigest()

    def _grimoire_token(self, hand_number: int, mode: str = "expedition") -> Optional[str]:
        slot = self._slots[mode]
        if slot.run is None or slot.run.match_nonce is None:
            return None
        return hashlib.sha256(f"{slot.run.match_nonce}:grimoire:{hand_number}".encode()).hexdigest()

    def submit_match_action(
        self, action_dict: dict, decision_token: Optional[str] = None, *, mode: str = "expedition"
    ) -> dict:
        m = _validate_mode(mode)
        slot = self._slots[m]
        if slot.run is None or slot.run.stage != JourneyStage.MATCH or slot.active_match is None:
            raise ValueError(PlayerText("errors.noDuel", "Nenhum duelo de jornada ativo no momento."))
        if decision_token is not None and decision_token != self._decision_token(m):
            raise IllegalActionError("A mesa avançou. Atualize o duelo para continuar.")
        if slot.active_match.is_finished or slot.active_match.awaiting_next_hand:
            raise IllegalActionError("Mão ou confronto aguardando continuação.")

        action = Action.from_dict(action_dict)
        sink: List[dict] = []
        slot.last_step_events = sink
        LabMatchEngine.step(slot.active_match, 0, action, event_sink=sink, event_viewer_id=0,
                            observe_eligible_powers=getattr(self, "_analytics_eligible_powers", None))
        self._run_opponent_until_player_turn(m, sink)
        slot.run.state_revision += 1
        self._persist(m)
        return self.build_payload(mode=m, include_step_events=True)

    def continue_match_next_hand(
        self,
        hand_number: int,
        *,
        decision_token: Optional[str] = None,
        reserve_power: Optional[str] = None,
        mode: str = "expedition",
    ) -> dict:
        m = _validate_mode(mode)
        slot = self._slots[m]
        if slot.run is None or slot.run.stage != JourneyStage.MATCH or slot.active_match is None:
            raise IllegalActionError("Nenhum duelo de jornada ativo.")
        state = slot.active_match
        if state.grimoires is None:
            raise IllegalActionError("Grimório indisponível.")
        if decision_token is not None and decision_token != self._grimoire_token(hand_number, m):
            raise IllegalActionError("A mesa avançou. Atualize o duelo para continuar.")
        reserve = PowerId(reserve_power) if reserve_power is not None else None
        if hand_number in state.grimoires[0].confirmations and state.hand_number != hand_number:
            LabMatchEngine.confirm_grimoire(state, 0, hand_number, reserve)
            return self.build_payload(mode=m)

        sink: List[dict] = []
        if hand_number not in state.grimoires[1].confirmations:
            node = slot.run.current_node()
            assert node is not None and node.enemy is not None
            pol = self._opponent_policy(m, node, calibrated=slot.run.uses_v080_rules)
            assert slot.ai_rng is not None
            view = LabMatchEngine.get_authorized_view(state, 1)
            observe = getattr(self, "_analytics_decision", None)
            if observe:
                manifest = slot.run.match_strategic_policy
                started = perf_counter_ns()
            learned = self._strategic_choice(slot, view)
            choice = learned.reserve(view) if isinstance(learned, Adaptation) else choose_grimoire_reserve(view, pol, slot.ai_rng)
            if observe:
                fallback = self._analytics_fallback(manifest, isinstance(learned, Adaptation))
                observe("strategic_manifest" if manifest else "scripted", manifest, None, started, fallback=fallback)
            LabMatchEngine.confirm_grimoire(state, 1, hand_number, choice, sink, 0)
        LabMatchEngine.confirm_grimoire(state, 0, hand_number, reserve, sink, 0)
        slot.last_step_events = sink
        self._run_opponent_until_player_turn(m, sink)
        slot.run.state_revision += 1
        self._persist(m)
        return self.build_payload(mode=m, include_step_events=True)

    def finish_match(self, *, mode: str = "expedition") -> dict:
        m = _validate_mode(mode)
        slot = self._slots[m]
        run = slot.run
        if run is None or run.stage != JourneyStage.MATCH or slot.active_match is None:
            raise ValueError(PlayerText("errors.noDuel", "Nenhum duelo de jornada ativo."))
        if not slot.active_match.is_finished:
            raise ValueError(PlayerText("errors.duelInProgress", "O duelo ainda não foi concluído."))

        node = run.current_node()
        assert node is not None
        eff_kind = node.effective_kind
        won = slot.active_match.winner == 0
        final_scores = list(slot.active_match.scores)

        run.duels_played += 1
        if won:
            run.duels_won += 1
            run.current_win_streak += 1
            run.max_win_streak = max(run.max_win_streak, run.current_win_streak)
        else:
            run.current_win_streak = 0
            run.lives = max(0, run.lives - 1)

        payout = compute_duel_payout(
            run.build,
            act=node.act,
            node_kind=eff_kind,
            won=won,
            lives_remaining_after=run.lives,
            grant_amulet_bonus=amulet_full_effect(run),
        )
        challenge_bonus = CHALLENGE_WIN_BONUS_FRAGMENTS if (won and eff_kind == NodeKind.CHALLENGE) else 0
        payout["challenge_bonus"] = challenge_bonus
        payout["total_fragments"] += challenge_bonus

        match = slot.active_match
        wager_res = settle_wager(
            run.build, run.active_wager, won,
            clean_win=final_scores[0] > 0 and final_scores[1] == 0,
            first_hand_win=bool(match.hand_history and match.hand_history[0].winner == 0),
            grimoire_swap=bool(match.grimoires and any(match.grimoires[0].confirmations.values())),
        )

        bounty_res = {"source": None, "net_fragments": 0, "bonus_rerolls": 0}
        if run.pending_conditional_bounty and run.lives > 0:
            b = run.pending_conditional_bounty
            bounty_res["source"] = b.get("source_event")
            bounty_res["source_id"] = b.get("source_event_id")
            objective = b.get("objective")
            match = slot.active_match
            fulfilled = won and (
                objective is None
                or (objective == "win_opening_hand" and bool(match.hand_history) and match.hand_history[0].winner == 0)
                or (objective == "keep_formation" and not any(
                    player == 0 and action.get("type") == "confirm_grimoire" and action.get("reserve") is not None
                    for player, action in match.action_trace
                ))
            )
            bounty_res["fulfilled"] = fulfilled
            if fulfilled:
                wf = int(b.get("challenge_fragments", b.get("win_fragments", 0)))
                wr = int(b.get("challenge_rerolls", b.get("win_rerolls", 0)))
                run.build.fragments += wf
                run.build.free_rerolls += wr
                bounty_res["net_fragments"] = wf
                bounty_res["bonus_rerolls"] = wr

        run.build.fragments += payout["total_fragments"]
        run.build.validate()

        run.fragments_earned_total += payout["total_fragments"] + wager_res["payout_fragments"] + max(0, bounty_res["net_fragments"])
        run.extra_scout_count = 0
        run.pending_next_duel_rival_focus = 0
        run.pending_conditional_bounty = None
        run.active_wager = None
        run.last_duel_summary = {
            "node_id": node.node_id,
            "node_title": node.title,
            "enemy_id": node.enemy.enemy_id if node.enemy else None,
            "enemy_name": node.enemy.name if node.enemy else "",
            "won": won,
            "scores": final_scores,
            "hands_played": slot.active_match.hand_number,
            "payout": payout,
            "wager": wager_res,
            "bounty": bounty_res,
            "lives_remaining": run.lives,
        }
        run.history.append({
            "type": "duel",
            "node_id": node.node_id,
            "act": node.act,
            "kind": eff_kind.value,
            "won": won,
            "scores": final_scores,
            "payout_fragments": payout["total_fragments"],
            "wager_net": wager_res["net_fragments"],
            "bounty_net": bounty_res["net_fragments"],
            "fragments_after": run.build.fragments,
            "lives_after": run.lives,
            "grimoire": [p.value for p in run.build.inventory.grimoire],
            "artifacts": list(run.build.equipped_artifacts),
            "upgrades_count": len(run.build.power_upgrades) + len(run.build.build_upgrades),
        })

        slot.active_match = None
        slot.ai_rng = None
        slot.last_step_events = []
        run.match_seed = None
        run.match_nonce = None
        run.match_strategic_policy = None
        run.match_action_trace = []

        if not won and run.lives <= 0:
            run.stage = JourneyStage.DEFEAT
        elif won and eff_kind == NodeKind.BOSS:
            if node.node_id not in run.act_map.completed_node_ids:
                run.act_map.completed_node_ids.append(node.node_id)
            run.bosses_defeated += 1
            run.acts_completed += 1
            run.visited_acts_summary.append({
                "act_number": run.act_number,
                "domain_name": run.act_map.domain_name,
                "boss_name": node.enemy.name if node.enemy else node.title,
                "nodes_visited": len(run.act_map.visited_path),
            })
            if run.mode == "chronicle" and run.act_number >= run.chronicle_stages:
                run.stage = JourneyStage.VICTORY
            else:
                run.stage = JourneyStage.ACT_COMPLETE
        else:
            run.advance_after_reward = won or (eff_kind != NodeKind.BOSS)
            reward = generate_post_duel_rewards(
                run.build,
                rng=self._next_rng(run, 200 + node.index),
                act=node.act,
                node_kind=eff_kind,
                is_recovery=(not won),
                seen_offer_ids=run.seen_reward_ids,
                source_node_id=node.node_id,
                lives=run.lives,
                max_lives=run.max_lives,
                grant_amulet_refresh=amulet_full_effect(run),
                policy=acquisition_policy(run, node),
            )
            apply_reserve_offer(run, reward)
            run.reward_state = reward
            run.seen_reward_ids = list(reward.seen_offer_ids)
            run.stage = JourneyStage.REWARD

        run.state_revision += 1
        self._persist(m)
        self._record_terminal(m, write_telemetry=True)
        return self.build_payload(mode=m)

    def _finish_current_node_to_map(self, run: JourneyRunState, *, advance: bool = True) -> None:
        node = run.current_node()
        if advance and node is not None and node.node_id not in run.act_map.completed_node_ids:
            run.act_map.completed_node_ids.append(node.node_id)
        if not advance and node is not None and node.is_combat:
            run.stage = JourneyStage.PREP
            return
        run.stage = JourneyStage.MAP

    def claim_reward(self, offer_id: str, branch_upgrade_id: Optional[str] = None, *, mode: str = "expedition") -> dict:
        m = _validate_mode(mode)
        run = self._slots[m].run
        if run is None or run.stage != JourneyStage.REWARD or run.reward_state is None:
            raise ValueError(PlayerText("errors.noReward", "Nenhuma recompensa pendente para reivindicar."))
        res = claim_reward_offer(
            run.build,
            run.reward_state,
            offer_id,
            branch_upgrade_id=branch_upgrade_id,
            lives=run.lives,
            max_lives=run.max_lives,
        )
        if res.get("lives") is not None:
            run.lives = int(res["lives"])
        if res.get("axis") == "cache":
            run.fragments_earned_total += int(res.get("fragments", 0))
        node = run.current_node()
        run.history.append({"type": "reward_claim", "node_id": node.node_id if node else "", **res})
        if offer_id == RESERVE_ID:
            run.history.append({"type": "adaptation_reserve", "before_duel": run.duels_played})
        run.reward_state = None
        self._finish_current_node_to_map(run, advance=run.advance_after_reward)
        run.state_revision += 1
        self._persist(m)
        return self.build_payload(mode=m)

    def reroll_reward(self, *, mode: str = "expedition") -> dict:
        m = _validate_mode(mode)
        run = self._slots[m].run
        if run is None or run.stage != JourneyStage.REWARD or run.reward_state is None:
            raise ValueError(PlayerText("errors.noReward", "Nenhuma recompensa ativa para renovar."))
        node = run.current_node()
        before_frag = run.build.fragments
        reroll_reward_offers(
            run.build,
            run.reward_state,
            rng=self._next_rng(run, 250 + run.reward_state.rerolls_used),
            act=node.act if node else run.act_number,
            node_kind=node.effective_kind if node else NodeKind.DUEL,
            lives=run.lives,
            max_lives=run.max_lives,
            grant_amulet_refresh=amulet_full_effect(run),
            policy=acquisition_policy(run, node),
        )
        apply_reserve_offer(run, run.reward_state)
        run.fragments_spent_total += max(0, before_frag - run.build.fragments)
        run.seen_reward_ids = list(run.reward_state.seen_offer_ids)
        run.state_revision += 1
        self._persist(m)
        return self.build_payload(mode=m)

    def skip_reward(self, *, mode: str = "expedition") -> dict:
        m = _validate_mode(mode)
        run = self._slots[m].run
        if run is None or run.stage != JourneyStage.REWARD or run.reward_state is None:
            raise ValueError(PlayerText("errors.noReward", "Nenhuma recompensa ativa para pular."))
        bonus = skip_reward_offers(run.build, run.reward_state)
        run.fragments_earned_total += bonus
        node = run.current_node()
        run.history.append({"type": "reward_skip", "node_id": node.node_id if node else "", "fragments": bonus})
        run.reward_state = None
        self._finish_current_node_to_map(run, advance=run.advance_after_reward)
        run.state_revision += 1
        self._persist(m)
        return self.build_payload(mode=m)

    def buy_merchant(self, offer_id: str, *, mode: str = "expedition") -> dict:
        m = _validate_mode(mode)
        run = self._slots[m].run
        if run is None or run.stage != JourneyStage.MERCHANT or run.merchant_state is None:
            raise ValueError(PlayerText("errors.noMerchant", "Nenhum Mercador ativo no momento."))
        res = buy_merchant_offer(
            run.build,
            run.merchant_state,
            offer_id,
            lives=run.lives,
            max_lives=run.max_lives,
            extra_scout_count=run.extra_scout_count,
        )
        run.lives = int(res["lives"])
        run.extra_scout_count = int(res["extra_scout_count"])
        run.fragments_spent_total += int(res["price_paid"])
        node = run.current_node()
        run.history.append({"type": "merchant_buy", "node_id": node.node_id if node else "", **res})
        run.state_revision += 1
        self._persist(m)
        return self.build_payload(mode=m)

    def reroll_merchant(self, *, mode: str = "expedition") -> dict:
        m = _validate_mode(mode)
        run = self._slots[m].run
        if run is None or run.stage != JourneyStage.MERCHANT or run.merchant_state is None:
            raise ValueError(PlayerText("errors.noMerchant", "Nenhum Mercador ativo no momento."))
        node = run.current_node()
        before_frag = run.build.fragments
        reroll_merchant_stock(
            run.build,
            run.merchant_state,
            rng=self._next_rng(run, 350 + run.merchant_state.rerolls_used, advance=False),
            act=node.act if node else run.act_number,
            lives=run.lives,
            max_lives=run.max_lives,
            policy=acquisition_policy(run, node),
        )
        run.rng_calls += 1
        run.fragments_spent_total += max(0, before_frag - run.build.fragments)
        run.seen_merchant_ids = list(run.merchant_state.seen_ids)
        run.state_revision += 1
        self._persist(m)
        return self.build_payload(mode=m)

    def leave_merchant(self, *, mode: str = "expedition") -> dict:
        m = _validate_mode(mode)
        run = self._slots[m].run
        if run is None or run.stage != JourneyStage.MERCHANT:
            raise ValueError(PlayerText("errors.noMerchant", "Nenhum Mercador ativo para encerrar visita."))
        run.merchant_state = None
        self._finish_current_node_to_map(run, advance=True)
        run.state_revision += 1
        self._persist(m)
        return self.build_payload(mode=m)

    def _merchant_payload(self, run: JourneyRunState) -> dict | None:
        stock = run.merchant_state
        if stock is None:
            return None
        node = run.current_node()
        has_different_offers = (
            stock.rerolls_used >= stock.max_rerolls or preview_merchant_reroll(
                run.build, stock, rng=self._next_rng(run, 350 + stock.rerolls_used, advance=False),
                act=node.act if node else run.act_number, lives=run.lives, max_lives=run.max_lives,
                policy=acquisition_policy(run, node),
            ) is not None
        )
        return stock.to_public_dict(run.build, precise_transmutation=run.precise_transmutation,
                                    has_different_offers=has_different_offers)

    def choose_event(self, choice_id: str, *, mode: str = "expedition") -> dict:
        m = _validate_mode(mode)
        run = self._slots[m].run
        if run is None or run.stage != JourneyStage.EVENT or run.event_state is None:
            raise ValueError(PlayerText("errors.noEvent", "Nenhum evento ativo no momento."))
        before_frag = run.build.fragments
        res = apply_catalog_event_choice(
            run.build,
            run.event_state,
            choice_id,
            lives=run.lives,
            max_lives=run.max_lives,
            act_map=run.act_map,
        )
        run.lives = int(res["lives"])
        run.extra_scout_count += int(res.get("extra_scout_delta", 0))
        run.pending_next_duel_rival_focus += int(res.get("pending_rival_focus_delta", 0))
        if res.get("pending_bounty") is not None:
            run.pending_conditional_bounty = res["pending_bounty"]
        frag_diff = run.build.fragments - before_frag
        if frag_diff > 0:
            run.fragments_earned_total += frag_diff
        elif frag_diff < 0:
            run.fragments_spent_total += abs(frag_diff)
        run.last_event_outcome = {
            "event_id": run.event_state["event_id"],
            "choice_id": res["choice_id"],
            "event_title": res["event_title"],
            "title": res["title"],
            "outcome_detail": res["outcome_detail"],
            "result": res["result"],
            "lives": run.lives,
        }
        node = run.current_node()
        run.history.append({
            "type": "event",
            "node_id": node.node_id if node else "",
            "choice_id": res["choice_id"],
            "title": res["title"],
            "lives": run.lives,
        })
        run.event_state = None
        self._finish_current_node_to_map(run, advance=True)
        run.state_revision += 1
        self._persist(m)
        return self.build_payload(mode=m)

    def advance_to_next_act(self, *, mode: str = "expedition") -> dict:
        m = _validate_mode(mode)
        run = self._slots[m].run
        if run is None or run.stage != JourneyStage.ACT_COMPLETE:
            raise ValueError(PlayerText("errors.actInProgress", "Nenhum Ato concluído disponível para avançar."))
        is_chronicle = run.mode == "chronicle"
        if is_chronicle and run.act_number >= run.chronicle_stages:
            raise ValueError(PlayerText("errors.chronicleComplete", "A última passagem de Crônicas já foi concluída."))

        run.adopt_current_rules_at_boundary()
        run.act_number += 1
        run.build.fragments += ACT_TRAVERSAL_BONUS_FRAGMENTS
        run.fragments_earned_total += ACT_TRAVERSAL_BONUS_FRAGMENTS
        run.build.validate()

        if is_chronicle:
            run.act_map = build_chronicle_act_map(f"chronicle_{run.act_number}")
            run.lives = min(run.max_lives, run.lives + 1)
        else:
            run.act_map = generate_procedural_act_map(
                run.seed, run.act_number, private_seed=self.isolated, calibrated_encounters=run.uses_v080_rules,
            )
        run.last_event_outcome = {
            "event_title": f"Travessia para o Ato {run.act_number}",
            "title": run.act_map.domain_name,
            "outcome_detail": (
                f"Build, relíquias e aprimoramentos preservados. "
                f"+{ACT_TRAVERSAL_BONUS_FRAGMENTS} Fragmentos de travessia."
            ),
            "lives": run.lives,
        }
        run.history.append({
            "type": "act_advance",
            "new_act": run.act_number,
            "domain_id": run.act_map.domain_id,
            "bonus_fragments": ACT_TRAVERSAL_BONUS_FRAGMENTS,
        })
        run.stage = JourneyStage.MAP
        run.state_revision += 1
        self._persist(m)
        return self.build_payload(mode=m)

    def conclude_expedition_voluntarily(self, *, mode: str = "expedition") -> dict:
        m = _validate_mode(mode)
        run = self._slots[m].run
        if run is None or run.stage != JourneyStage.ACT_COMPLETE:
            raise ValueError(PlayerText("errors.endAfterGuardian", "Encerramento voluntário disponível após derrotar o Guardião de um Ato."))
        if run.mode != "expedition":
            raise ValueError(PlayerText("errors.endExpeditionOnly", "Encerramento voluntário exclusivo de Expedições."))
        run.stage = JourneyStage.VOLUNTARY_END
        run.history.append({
            "type": "voluntary_end",
            "acts_completed": run.acts_completed,
            "duels_won": run.duels_won,
            "bosses_defeated": run.bosses_defeated,
        })
        run.state_revision += 1
        self._persist(m)
        self._record_terminal(m, write_telemetry=True)
        return self.build_payload(mode=m)

    @staticmethod
    def build_power_catalog_for_seat(seat_mods: SeatBuildModifiers, precise_transmutation: bool) -> List[dict]:
        cfg = resolve_power_condition(GRIMOIRE_CONDITION)
        out = []
        for pid in power_ids(cfg.power_condition):
            sp = power_spec(pid, cfg.power_condition)
            upg_id = seat_mods.upgrade_for(pid.value)
            upg_spec = POWER_UPGRADES_BY_ID.get(upg_id) if upg_id else None
            if upg_spec and upg_id == "transmutacao_precisa" and precise_transmutation:
                upg_spec = replace(upg_spec, summary=PRECISE_TRANSMUTATION_JOURNEY_SUMMARY)
            base_cost = sp.base_cost
            if upg_id in ("transmutacao_eficiente", "eco_economico", "ancora_eficiente"):
                base_cost = 1
            elif upg_id in ("escolha_economica", "reescrita_fluida", "oraculo_eficiente", "desorientar_eficiente"):
                base_cost = 2
            phase_costs = None
            if pid == PowerId.INVESTIDA_ARCANA and cfg.investida_v2:
                phase_costs = {"despertar": 1, "revelacao": 1 if upg_id == "investida_fluida" else 2}
            rules_detail = sp.rules_detail
            if upg_spec is not None:
                rules_detail = f"{rules_detail} [Aprimoramento — {upg_spec.name}: {upg_spec.summary}]"
            out.append({
                "id": sp.id.value,
                "text_id": power_text_id(pid, cfg.power_condition),
                "name": sp.name,
                "category": sp.category.value,
                "base_cost": base_cost,
                **({"phase_costs": phase_costs} if phase_costs else {}),
                "valid_phases": [cfg.phases[idx].id for idx in get_power_valid_phase_indices(pid, cfg, seat_mods)],
                "valid_phase_labels": get_power_valid_phase_labels(pid, cfg, seat_mods),
                "grants_focus": sp.grants_focus,
                "is_reactive": sp.is_reactive,
                "summary": sp.summary,
                "rules_detail": rules_detail,
                "consumes_phase_action": sp.consumes_phase_action,
                "unlocked": True,
                **({"upgrade_id": upg_spec.upgrade_id, "upgrade_name": upg_spec.name, "upgrade_summary": upg_spec.summary}
                   if upg_spec is not None else {}),
                **({"upgrade_text_id": "transmutacao_precisa_journey"}
                   if upg_id == "transmutacao_precisa" and precise_transmutation else {}),
            })
        return out

    def build_payload(self, include_step_events: bool = False, *, mode: str = "expedition") -> dict:
        m = _validate_mode(mode)
        slot = self._slot(m)
        if slot.run is None:
            return {
                **({"snapshot_issue": slot.recovery.kind} if slot.recovery else {}),
                "active": False,
                "is_experimental": False,
                "mode": m,
                "journey_id": None,
                **({"revision_token": self.revision_token(m)} if self.use_revision_tokens else {}),
                "seed": None,
                "stage": None,
                "act_number": 1,
                "act_map": None,
                "build": None,
                "nodes": [],
                "match": None,
                "powers_catalog": [],
                **self._embedded_records(),
            }

        run = slot.run
        current_node = run.current_node()
        mods0 = compile_seat_modifiers(
            run.build.equipped_artifacts, run.build.power_upgrades, run.build.build_upgrades
        )
        act_map_public = run.act_map.to_public_dict(extra_scout_count=run.extra_scout_count)
        if self.isolated:
            act_map_public.pop("map_seed", None)
        public_nodes = act_map_public["nodes"]
        for node, public_node in zip(run.act_map.nodes, public_nodes, strict=True):
            policy = acquisition_policy(run, node)
            if policy and node.kind in {NodeKind.ELITE, NodeKind.CHALLENGE, NodeKind.RELIC}:
                public_node["acquisition_hint"] = "advancedRelics" if node.kind == NodeKind.RELIC else "advancedSpoils"
            elif policy and policy.advanced and node.kind == NodeKind.MERCHANT:
                public_node["acquisition_hint"] = "advancedStock"
        current_node_pub = next((n for n in public_nodes if current_node and n["node_id"] == current_node.node_id), None)

        match_payload = None
        step_events: List[dict] = []
        encounter_meta = None
        variant_dict = None
        decision_token = None
        grimoire_token = None

        if run.stage == JourneyStage.MATCH and slot.active_match is not None and current_node and current_node.enemy:
            cfg = slot.active_match.config
            variant_dict = cfg.to_dict()
            match_payload = LabMatchEngine.get_authorized_view(slot.active_match, viewer_id=0).to_dict()
            if include_step_events:
                from arcane_poker.api.events import serialize_authorized_step_events

                step_events = serialize_authorized_step_events(slot.last_step_events)
            enemy = current_node.enemy
            arch = ARCHETYPE_CONFIGS[enemy.archetype]
            encounter_meta = {
                "enemy_id": enemy.enemy_id,
                "name": enemy.name,
                "title": enemy.title,
                "archetype": {
                    "id": arch.id.value,
                    "name": arch.name,
                    "title": arch.title,
                    "description": arch.description,
                    "accent_color": arch.accent_color,
                },
                "total_equipped_count": len(slot.active_match.equipped_powers[1]),
                "modifier": {
                    "id": current_node.effective_kind.value,
                    "name": current_node.title,
                    "description": enemy.flavor,
                },
            }
            decision_token = self._decision_token(m)
            if cfg.uses_grimoire and slot.active_match.awaiting_next_hand:
                grimoire_token = self._grimoire_token(slot.active_match.hand_number, m)

        prep_payload = None
        if current_node and current_node.is_combat and current_node.enemy is not None:
            prep_payload = {
                "node_id": current_node.node_id,
                "title": current_node.title,
                "is_optional_challenge": current_node.is_optional_challenge or current_node.effective_kind == NodeKind.CHALLENGE,
                "challenge_modifier": current_node.challenge_modifier,
                "encounter_condition": current_node.public_encounter_condition(),
                "briefing": current_node.lore_note if run.mode == "chronicle" and run.chronicle_stages > 1 else None,
                "pending_rival_focus": run.pending_next_duel_rival_focus + (1 if current_node.challenge_modifier == "rival_focus_1" else 0),
                "pending_bounty": run.pending_conditional_bounty,
                "enemy": current_node.enemy.to_public_dict(extra_scout_count=run.extra_scout_count),
                "available_wagers": [
                    {**wager.to_dict(), "affordable": reason is None, "unavailable_reason": reason}
                    for wager, reason in contract_options(run, current_node)
                ] if run.stage == JourneyStage.PREP else [],
                "services": [{**service.to_dict(), "affordable": run.build.fragments >= service.price}
                             for service in service_options(run)],
                "service_used": act_service(run) if run.stage == JourneyStage.PREP else None,
                "reserve_ready": run.stage == JourneyStage.PREP and reserve_pending(run),
                "extra_scout_count": run.extra_scout_count,
            }

        passage = CHRONICLE_PASSAGES.get(run.act_number) if run.mode == "chronicle" and run.stage == JourneyStage.ACT_COMPLETE else None
        return {
            "active": True,
            "chronicle_stages": run.chronicle_stages if run.mode == "chronicle" else None,
            "chronicle_passage": {"id": run.act_number, "domain": passage[0], "text": passage[1]} if passage else None,
            "is_experimental": False,
            "mode": run.mode,
            "journey_id": run.journey_id,
            **({"revision_token": self.revision_token(m)} if self.use_revision_tokens else {}),
            "seed": None if self.isolated else run.seed,
            "stage": run.stage.value,
            "state_revision": run.state_revision,
            "lives": run.lives,
            "max_lives": run.max_lives,
            "act_number": run.act_number,
            "acts_completed": run.acts_completed,
            "duels_won": run.duels_won,
            "duels_played": run.duels_played,
            "bosses_defeated": run.bosses_defeated,
            "current_win_streak": run.current_win_streak,
            "max_win_streak": run.max_win_streak,
            "current_node_index": current_node.index if current_node else 0,
            "current_node": current_node_pub,
            "act_map": act_map_public,
            "nodes": public_nodes,
            "build": run.build.to_public_dict(),
            "starter": {
                "core_offers": [c.to_dict() for c in run.core_offers],
                "chosen_core_id": run.chosen_core_id,
                "draft_step": run.draft_step,
                "draft_offers": list(run.draft_offers),
            },
            "prep": prep_payload,
            "active_wager": run.active_wager.to_dict() if run.active_wager else None,
            "amulet_discount_only": not amulet_full_effect(run),
            "pending_next_duel_rival_focus": run.pending_next_duel_rival_focus,
            "pending_conditional_bounty": run.pending_conditional_bounty,
            "last_event_outcome": run.last_event_outcome,
            "extra_scout_count": run.extra_scout_count,
            "match": match_payload,
            "variant": variant_dict,
            "encounter_meta": encounter_meta,
            "decision_token": decision_token,
            "grimoire_token": grimoire_token,
            "step_events": step_events,
            "powers_catalog": self.build_power_catalog_for_seat(mods0, run.precise_transmutation),
            "reward": (run.reward_state.to_public_dict(run.build, precise_transmutation=run.precise_transmutation)
                       if run.reward_state else None),
            "merchant": self._merchant_payload(run),
            "event": public_event_state(run.event_state, run.build),
            "last_duel_summary": run.last_duel_summary,
            "initial_build_snapshot": run.initial_build_snapshot,
            "visited_acts_summary": list(run.visited_acts_summary),
            "fragments_earned_total": run.fragments_earned_total,
            "fragments_spent_total": run.fragments_spent_total,
            "history": list(run.history),
            **self._embedded_records(),
            "catalogs": self.get_catalog(precise_transmutation=run.precise_transmutation),
        }
