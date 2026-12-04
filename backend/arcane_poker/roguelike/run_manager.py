"""Full roguelike RunState & RunManager with duration telemetry and permanent unlocks."""

from __future__ import annotations

import hashlib
import random
import time
from dataclasses import dataclass, field
from enum import Enum
from typing import Dict, List, Optional, Sequence, Tuple

from arcane_poker.config.balance import (
    ALL_POWER_IDS,
    BALANCE,
    MODIFIER_CONFIGS,
    POWER_SPECS,
    RULES_VERSION,
    UNLOCK_DEFINITIONS,
    MatchModifierId,
    PowerId,
)
from arcane_poker.roguelike.enemies import EnemySpec, generate_run_encounters
from arcane_poker.roguelike.events import ArcaneEvent, generate_event
from arcane_poker.roguelike.grimoire import (
    RewardOption,
    generate_initial_draft_offer,
    generate_reward_offer,
)


class RunStage(str, Enum):
    DRAFT = "draft"
    EQUIP = "equip"
    MATCH = "match"
    REWARD = "reward"
    EVENT = "event"
    VICTORY = "victory"
    DEFEAT = "defeat"


@dataclass
class RunTelemetry:
    started_at: float = field(default_factory=time.time)
    ended_at: Optional[float] = None
    hand_durations_sec: List[float] = field(default_factory=list)
    match_durations_sec: List[float] = field(default_factory=list)
    decision_durations_sec: List[float] = field(default_factory=list)
    reward_durations_sec: List[float] = field(default_factory=list)
    current_hand_start: Optional[float] = None
    current_match_start: Optional[float] = None
    current_decision_start: Optional[float] = None
    current_reward_start: Optional[float] = None

    @property
    def total_duration_sec(self) -> float:
        end = self.ended_at if self.ended_at is not None else time.time()
        return max(0.0, round(end - self.started_at, 2))

    def to_dict(self) -> dict:
        return {
            "started_at": self.started_at,
            "ended_at": self.ended_at,
            "total_duration_sec": self.total_duration_sec,
            "hand_durations_sec": [round(x, 2) for x in self.hand_durations_sec],
            "match_durations_sec": [round(x, 2) for x in self.match_durations_sec],
            "avg_decision_sec": (
                round(sum(self.decision_durations_sec) / len(self.decision_durations_sec), 2)
                if self.decision_durations_sec
                else 0.0
            ),
            "avg_hand_sec": (
                round(sum(self.hand_durations_sec) / len(self.hand_durations_sec), 2)
                if self.hand_durations_sec
                else 0.0
            ),
            "avg_match_sec": (
                round(sum(self.match_durations_sec) / len(self.match_durations_sec), 2)
                if self.match_durations_sec
                else 0.0
            ),
            "reward_durations_sec": [round(x, 2) for x in self.reward_durations_sec],
        }

    @classmethod
    def from_dict(cls, data: dict) -> "RunTelemetry":
        if not data:
            return cls()
        return cls(
            started_at=float(data.get("started_at", time.time())),
            ended_at=data.get("ended_at"),
            hand_durations_sec=list(data.get("hand_durations_sec", [])),
            match_durations_sec=list(data.get("match_durations_sec", [])),
            decision_durations_sec=[],
            reward_durations_sec=list(data.get("reward_durations_sec", [])),
        )


@dataclass
class RunState:
    run_id: str
    run_seed: int
    rules_version: str
    stage: RunStage
    lives: int
    max_lives: int
    rerolls_remaining: int
    encounter_index: int  # 0..5 index into encounters list
    encounters: List[EnemySpec]
    grimoire: List[PowerId] = field(default_factory=list)
    equipped_powers: List[PowerId] = field(default_factory=list)
    draft_stage: int = 0  # 0, 1, 2
    current_offer: List[RewardOption] = field(default_factory=list)
    current_event: Optional[ArcaneEvent] = None
    offer_rng_step: int = 0
    boss_attempts: int = 0
    encounters_won: int = 0
    encounters_lost: int = 0
    fully_scouted_encounter_indices: List[int] = field(default_factory=list)
    unlocked_powers_snapshot: List[PowerId] = field(default_factory=list)
    newly_unlocked_ids: List[str] = field(default_factory=list)
    last_match_summary: Optional[dict] = None
    telemetry: RunTelemetry = field(default_factory=RunTelemetry)

    @property
    def current_encounter(self) -> EnemySpec:
        idx = min(self.encounter_index, len(self.encounters) - 1)
        return self.encounters[idx]

    @property
    def current_act(self) -> int:
        return self.current_encounter.act

    def derive_match_seed(self) -> int:
        token = f"run:{self.run_seed}:enc:{self.encounter_index}:try:{self.boss_attempts}"
        return int.from_bytes(hashlib.sha256(token.encode()).digest()[:8], "big") % (2**31)

    def _offer_rng(self) -> random.Random:
        self.offer_rng_step += 1
        token = f"offer:{self.run_seed}:{self.offer_rng_step}"
        seed = int.from_bytes(hashlib.sha256(token.encode()).digest()[:8], "big")
        return random.Random(seed)

    def to_public_dict(self) -> dict:
        enc = self.current_encounter
        reveal_all = self.encounter_index in self.fully_scouted_encounter_indices
        return {
            "run_id": self.run_id,
            "run_seed": self.run_seed,
            "rules_version": self.rules_version,
            "stage": self.stage.value,
            "lives": self.lives,
            "max_lives": self.max_lives,
            "rerolls_remaining": self.rerolls_remaining,
            "encounter_index": self.encounter_index,
            "encounter_number": self.encounter_index + 1,
            "total_encounters": len(self.encounters),
            "current_act": self.current_act,
            "current_encounter": enc.to_public_dict(reveal_all_powers=reveal_all),
            "encounters_overview": [
                {
                    "index": i,
                    "encounter_number": i + 1,
                    "act": e.act,
                    "name": e.name,
                    "enemy_id": e.enemy_id,
                    "archetype": e.archetype.value,
                    "is_boss": e.is_boss,
                    "modifier_id": e.modifier_id.value,
                    "completed": i < self.encounter_index or self.stage == RunStage.VICTORY,
                    "current": i == self.encounter_index and self.stage not in (RunStage.VICTORY, RunStage.DEFEAT),
                }
                for i, e in enumerate(self.encounters)
            ],
            "grimoire": [p.value for p in self.grimoire],
            "grimoire_max_size": BALANCE.grimoire_max_size,
            "equipped_powers": [p.value for p in self.equipped_powers],
            "equipped_slots": BALANCE.equipped_slots,
            "draft_stage": self.draft_stage,
            "current_offer": [o.to_dict() for o in self.current_offer],
            "current_event": self.current_event.to_dict() if self.current_event else None,
            "boss_attempts": self.boss_attempts,
            "encounters_won": self.encounters_won,
            "encounters_lost": self.encounters_lost,
            "newly_unlocked_ids": list(self.newly_unlocked_ids),
            "last_match_summary": self.last_match_summary,
            "telemetry": self.telemetry.to_dict(),
        }

    def to_storage_dict(self) -> dict:
        return {
            "run_id": self.run_id,
            "run_seed": self.run_seed,
            "rules_version": self.rules_version,
            "stage": self.stage.value,
            "lives": self.lives,
            "max_lives": self.max_lives,
            "rerolls_remaining": self.rerolls_remaining,
            "encounter_index": self.encounter_index,
            "encounters": [e.to_storage_dict() for e in self.encounters],
            "grimoire": [p.value for p in self.grimoire],
            "equipped_powers": [p.value for p in self.equipped_powers],
            "draft_stage": self.draft_stage,
            "current_offer": [
                {
                    "power_id": o.power_id.value,
                    "slot_role": o.slot_role,
                    "reason": o.reason,
                    **({"reason_key": o.reason_key} if o.reason_key else {}),
                }
                for o in self.current_offer
            ],
            "current_event": (
                {
                    "event_id": self.current_event.event_id,
                    "title": self.current_event.title,
                    "narrative": self.current_event.narrative,
                    "choices": [c.to_dict() for c in self.current_event.choices],
                }
                if self.current_event
                else None
            ),
            "offer_rng_step": self.offer_rng_step,
            "boss_attempts": self.boss_attempts,
            "encounters_won": self.encounters_won,
            "encounters_lost": self.encounters_lost,
            "fully_scouted_encounter_indices": list(self.fully_scouted_encounter_indices),
            "unlocked_powers_snapshot": [p.value for p in self.unlocked_powers_snapshot],
            "newly_unlocked_ids": list(self.newly_unlocked_ids),
            "last_match_summary": self.last_match_summary,
            "telemetry": self.telemetry.to_dict(),
        }

    @classmethod
    def from_storage_dict(cls, data: dict) -> "RunState":
        from arcane_poker.roguelike.events import EventChoice

        ev_data = data.get("current_event")
        ev_obj = None
        if ev_data:
            ev_obj = ArcaneEvent(
                event_id=ev_data["event_id"],
                title=ev_data["title"],
                narrative=ev_data["narrative"],
                choices=[
                    EventChoice(
                        choice_id=c["choice_id"],
                        title=c["title"],
                        description=c["description"],
                        effect_summary=c["effect_summary"],
                        offered_power_id=PowerId(c["offered_power_id"]) if c.get("offered_power_id") else None,
                    )
                    for c in ev_data["choices"]
                ],
            )
        return cls(
            run_id=data["run_id"],
            run_seed=int(data["run_seed"]),
            rules_version=data.get("rules_version", RULES_VERSION),
            stage=RunStage(data["stage"]),
            lives=int(data["lives"]),
            max_lives=int(data["max_lives"]),
            rerolls_remaining=int(data["rerolls_remaining"]),
            encounter_index=int(data["encounter_index"]),
            encounters=[EnemySpec.from_storage_dict(e) for e in data["encounters"]],
            grimoire=[PowerId(p) for p in data["grimoire"]],
            equipped_powers=[PowerId(p) for p in data["equipped_powers"]],
            draft_stage=int(data.get("draft_stage", 0)),
            current_offer=[
                RewardOption(PowerId(o["power_id"]), o["slot_role"], o["reason"], o.get("reason_key"))
                for o in data.get("current_offer", [])
            ],
            current_event=ev_obj,
            offer_rng_step=int(data.get("offer_rng_step", 0)),
            boss_attempts=int(data.get("boss_attempts", 0)),
            encounters_won=int(data.get("encounters_won", 0)),
            encounters_lost=int(data.get("encounters_lost", 0)),
            fully_scouted_encounter_indices=list(data.get("fully_scouted_encounter_indices", [])),
            unlocked_powers_snapshot=[PowerId(p) for p in data.get("unlocked_powers_snapshot", [])],
            newly_unlocked_ids=list(data.get("newly_unlocked_ids", [])),
            last_match_summary=data.get("last_match_summary"),
            telemetry=RunTelemetry.from_dict(data.get("telemetry", {})),
        )


def get_unlocked_pools(unlocked_ids: Sequence[str]) -> Tuple[List[PowerId], List[MatchModifierId], List[str]]:
    """Resolve currently unlocked powers, modifiers, and bosses from permanent unlock IDs."""
    unlocked_set = set(unlocked_ids)
    powers = [
        p
        for p in ALL_POWER_IDS
        if POWER_SPECS[p].initial_unlocked
        or any(u.id in unlocked_set and u.kind == "power" and u.target_id == p.value for u in UNLOCK_DEFINITIONS)
    ]
    modifiers = [
        m
        for m in MatchModifierId
        if MODIFIER_CONFIGS[m].initial_unlocked
        or any(u.id in unlocked_set and u.kind == "modifier" and u.target_id == m.value for u in UNLOCK_DEFINITIONS)
    ]
    bosses = ["boss_arconte"] + [
        u.target_id
        for u in UNLOCK_DEFINITIONS
        if u.kind == "boss" and u.id in unlocked_set
    ]
    return powers, modifiers, bosses


def evaluate_permanent_unlocks(
    existing_unlocks: Sequence[str],
    total_encounters_won: int,
    highest_act_reached: int,
    bosses_defeated: int,
) -> List[str]:
    """Return newly earned unlock IDs (strictly expanding content variety, never stat boosts)."""
    have = set(existing_unlocks)
    newly: List[str] = []
    if "unlock_eco_do_passado" not in have and total_encounters_won >= 1:
        newly.append("unlock_eco_do_passado")
    if "unlock_oraculo" not in have and (total_encounters_won >= 2 or highest_act_reached >= 2):
        newly.append("unlock_oraculo")
    if "unlock_tempestade_arcana" not in have and highest_act_reached >= 3:
        newly.append("unlock_tempestade_arcana")
    if "unlock_boss_cronomante" not in have and bosses_defeated >= 1:
        newly.append("unlock_boss_cronomante")
    return newly


class RunManager:
    """State-machine transitions for a roguelike run."""

    @classmethod
    def create_run(cls, run_seed: int, unlocked_ids: Sequence[str] = ()) -> RunState:
        powers, modifiers, bosses = get_unlocked_pools(unlocked_ids)
        encounters = generate_run_encounters(run_seed, modifiers, bosses)
        run_id = f"run-{run_seed}-{int(time.time() * 1000) % 100000}"
        run = RunState(
            run_id=run_id,
            run_seed=run_seed,
            rules_version=RULES_VERSION,
            stage=RunStage.DRAFT,
            lives=BALANCE.initial_lives,
            max_lives=BALANCE.initial_lives,
            rerolls_remaining=BALANCE.initial_rerolls,
            encounter_index=0,
            encounters=encounters,
            unlocked_powers_snapshot=list(powers),
        )
        run.current_offer = generate_initial_draft_offer(0, powers, run._offer_rng())
        return run

    @classmethod
    def pick_draft_power(cls, run: RunState, power_id: PowerId) -> None:
        if run.stage != RunStage.DRAFT:
            raise ValueError("Run is not in DRAFT stage.")
        valid = [o.power_id for o in run.current_offer]
        if power_id not in valid:
            raise ValueError(f"Power {power_id} is not in current draft offer {valid}.")
        run.grimoire.append(power_id)
        run.draft_stage += 1
        if run.draft_stage < 3:
            run.current_offer = generate_initial_draft_offer(
                run.draft_stage, run.unlocked_powers_snapshot, run._offer_rng()
            )
        else:
            run.current_offer = []
            run.equipped_powers = list(run.grimoire[: BALANCE.equipped_slots])
            run.stage = RunStage.EQUIP

    @classmethod
    def set_equipped_and_start_match(cls, run: RunState, equipped: Sequence[PowerId]) -> None:
        if run.stage != RunStage.EQUIP:
            raise ValueError("Run is not in EQUIP stage.")
        if len(equipped) != BALANCE.equipped_slots or len(set(equipped)) != BALANCE.equipped_slots:
            raise ValueError(f"Must equip exactly {BALANCE.equipped_slots} distinct powers.")
        for p in equipped:
            if p not in run.grimoire:
                raise ValueError(f"Power {p} is not in player's grimoire.")
        run.equipped_powers = list(equipped)
        run.stage = RunStage.MATCH
        run.telemetry.current_match_start = time.time()

    @classmethod
    def complete_match(
        cls, run: RunState, player_won: bool, scores: Tuple[int, int], hands_played: int
    ) -> None:
        if run.stage != RunStage.MATCH:
            raise ValueError("Run is not in MATCH stage.")

        if run.telemetry.current_match_start is not None:
            run.telemetry.match_durations_sec.append(
                max(0.0, time.time() - run.telemetry.current_match_start)
            )
            run.telemetry.current_match_start = None

        enc = run.current_encounter
        run.last_match_summary = {
            "encounter_number": enc.encounter_index,
            "enemy_id": enc.enemy_id,
            "enemy_name": enc.name,
            "is_boss": enc.is_boss,
            "player_won": player_won,
            "scores": list(scores),
            "hands_played": hands_played,
        }

        if player_won:
            run.encounters_won += 1
            if enc.is_boss:
                run.stage = RunStage.VICTORY
                run.telemetry.ended_at = time.time()
                return
            # Regular encounter victory -> reward offer!
            run.stage = RunStage.REWARD
            run.telemetry.current_reward_start = time.time()
            run.current_offer = generate_reward_offer(
                run.grimoire, run.unlocked_powers_snapshot, run._offer_rng()
            )
            return

        # Player lost the match
        run.encounters_lost += 1
        run.lives -= 1
        if run.lives <= 0:
            run.lives = 0
            run.stage = RunStage.DEFEAT
            run.telemetry.ended_at = time.time()
            return

        if enc.is_boss:
            # Spec: Boss must be defeated. If lives remain, allow rematch with NO extra rewards!
            run.boss_attempts += 1
            run.stage = RunStage.EQUIP
            return

        # Regular encounter loss with lives remaining: still advance to next encounter (reward offered)
        run.stage = RunStage.REWARD
        run.telemetry.current_reward_start = time.time()
        run.current_offer = generate_reward_offer(
            run.grimoire, run.unlocked_powers_snapshot, run._offer_rng()
        )

    @classmethod
    def reroll_reward(cls, run: RunState) -> None:
        if run.stage != RunStage.REWARD:
            raise ValueError("Can only reroll during REWARD stage.")
        if run.rerolls_remaining <= 0:
            raise ValueError("No rerolls remaining.")
        prev = [o.power_id for o in run.current_offer]
        run.rerolls_remaining -= 1
        run.current_offer = generate_reward_offer(
            run.grimoire, run.unlocked_powers_snapshot, run._offer_rng(), avoid_powers=prev
        )

    @classmethod
    def claim_reward(
        cls,
        run: RunState,
        power_id: Optional[PowerId],
        replace_power_id: Optional[PowerId] = None,
    ) -> None:
        """Pick a reward power (with explicit replacement if grimoire is full) or pass None to skip."""
        if run.stage != RunStage.REWARD:
            raise ValueError("Run is not in REWARD stage.")

        if power_id is not None:
            valid = [o.power_id for o in run.current_offer]
            if power_id not in valid:
                raise ValueError(f"Power {power_id} is not in current reward offer.")
            if power_id in run.grimoire:
                raise ValueError(f"Power {power_id} is already in grimoire.")
            if len(run.grimoire) >= BALANCE.grimoire_max_size:
                if replace_power_id is None or replace_power_id not in run.grimoire:
                    raise ValueError(
                        "Grimoire is at max capacity (6). Must specify an existing power to replace or skip."
                    )
                idx = run.grimoire.index(replace_power_id)
                run.grimoire[idx] = power_id
                if replace_power_id in run.equipped_powers:
                    eq_idx = run.equipped_powers.index(replace_power_id)
                    run.equipped_powers[eq_idx] = power_id
            else:
                run.grimoire.append(power_id)

        if run.telemetry.current_reward_start is not None:
            run.telemetry.reward_durations_sec.append(
                max(0.0, time.time() - run.telemetry.current_reward_start)
            )
            run.telemetry.current_reward_start = None

        run.current_offer = []
        completed_encounter_num = run.encounter_index + 1  # 1-indexed
        run.encounter_index += 1

        if completed_encounter_num in BALANCE.event_after_encounters:
            run.current_event = generate_event(
                after_encounter=completed_encounter_num,
                grimoire=run.grimoire,
                unlocked_powers=run.unlocked_powers_snapshot,
                lives=run.lives,
                max_lives=run.max_lives,
                rng=run._offer_rng(),
            )
            run.stage = RunStage.EVENT
        else:
            run.stage = RunStage.EQUIP

    @classmethod
    def resolve_event(
        cls,
        run: RunState,
        choice_id: str,
        replace_power_id: Optional[PowerId] = None,
    ) -> None:
        if run.stage != RunStage.EVENT or run.current_event is None:
            raise ValueError("Run is not in EVENT stage.")
        choice = next((c for c in run.current_event.choices if c.choice_id == choice_id), None)
        if choice is None:
            raise ValueError(f"Unknown event choice: {choice_id}")

        if choice_id == "gain_reroll":
            run.rerolls_remaining += 1
        elif choice_id == "vital_meditation":
            if run.lives < run.max_lives:
                run.lives += 1
            else:
                bonus = 2 if run.current_event.event_id == "encruzilhada_ato3" else 1
                run.rerolls_remaining += bonus
        elif choice_id == "scout_next_enemy":
            if run.encounter_index not in run.fully_scouted_encounter_indices:
                run.fully_scouted_encounter_indices.append(run.encounter_index)
            run.rerolls_remaining += 1
        elif choice_id == "arcane_exchange" and choice.offered_power_id is not None:
            offered = choice.offered_power_id
            if len(run.grimoire) >= BALANCE.grimoire_max_size:
                if replace_power_id is None or replace_power_id not in run.grimoire:
                    raise ValueError("Grimoire full: must select an existing power to replace.")
                idx = run.grimoire.index(replace_power_id)
                run.grimoire[idx] = offered
                if replace_power_id in run.equipped_powers:
                    run.equipped_powers[run.equipped_powers.index(replace_power_id)] = offered
            elif offered not in run.grimoire:
                run.grimoire.append(offered)

        run.current_event = None
        run.stage = RunStage.EQUIP
