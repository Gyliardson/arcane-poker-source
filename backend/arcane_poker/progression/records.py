"""Local personal Expedition & Chronicle records store with strict idempotent deduplication (Goal 03)."""

from __future__ import annotations

import json
import time
from pathlib import Path
from typing import List

from arcane_poker.persistence.compatibility import SnapshotProblem, require_version, snapshot_object
from arcane_poker.persistence.json_files import write_json_atomic
from arcane_poker.persistence.journey_snapshots import PlayerSnapshots


RECORDS_SCHEMA_VERSION = 1


def _default_records() -> dict:
    return {
        "schema_version": RECORDS_SCHEMA_VERSION,
        "recorded_journey_ids": [],
        "latest_journey_ids": {},
        "total_expeditions_finished": 0,
        "voluntary_completions": 0,
        "defeats": 0,
        "chronicles_completed": 0,
        "best_acts_completed": 0,
        "best_duels_won": 0,
        "best_bosses_defeated": 0,
        "best_win_streak": 0,
        "total_acts_completed": 0,
        "total_duels_won": 0,
        "total_bosses_defeated": 0,
        "recent_runs": [],
    }


class ExpeditionRecordsStore:
    """Persistent atomic personal records for Expeditions and Chronicles."""

    def __init__(self, path: Path, *, strict: bool = False, snapshots: PlayerSnapshots | None = None) -> None:
        self.path = Path(path)
        self.strict = strict
        self.snapshots = snapshots

    def load(self) -> dict:
        try:
            raw = self.snapshots.read("records") if self.snapshots is not None else json.loads(
                self.path.read_text(encoding="utf-8")
            )
            if raw is None:
                return _default_records()
            raw = snapshot_object(raw)
            base = _default_records()
            if self.strict:
                require_version(raw.get("schema_version"), RECORDS_SCHEMA_VERSION)
                for field, default in base.items():
                    if field in raw and type(raw[field]) is not type(default):
                        raise SnapshotProblem("Invalid records field")
                if any(not isinstance(entry, dict) for entry in raw.get("recent_runs", [])):
                    raise SnapshotProblem("Invalid recent run record")
            base.update({k: v for k, v in raw.items() if k in base})
            return base
        except FileNotFoundError:
            return _default_records()
        except (OSError, SnapshotProblem):
            if self.strict:
                raise
            return _default_records()
        except ValueError as exc:
            if self.strict:
                raise SnapshotProblem("Invalid records data") from exc
            return _default_records()

    def record_completion(
        self,
        *,
        journey_id: str,
        mode: str,
        seed: int,
        outcome: str,  # "voluntary_exit" | "defeat" | "chronicle_victory"
        acts_completed: int,
        duels_won: int,
        bosses_defeated: int,
        max_win_streak: int,
        chosen_core_id: str | None,
        final_grimoire: List[str],
        equipped_artifacts: List[str],
    ) -> dict:
        data = self.load()
        recorded_ids: List[str] = list(data.get("recorded_journey_ids", []))
        latest = data["latest_journey_ids"]
        if journey_id in recorded_ids or latest.get(mode) == journey_id:
            return data
        if self.snapshots is not None and not self.snapshots.claim_completion(journey_id):
            return data

        latest[mode] = journey_id
        recorded_ids.append(journey_id)
        data["recorded_journey_ids"] = recorded_ids[-200:]

        if mode == "chronicle":
            if outcome == "chronicle_victory":
                data["chronicles_completed"] = int(data["chronicles_completed"]) + 1
        else:
            data["total_expeditions_finished"] = int(data["total_expeditions_finished"]) + 1
            if outcome == "voluntary_exit":
                data["voluntary_completions"] = int(data["voluntary_completions"]) + 1
            else:
                data["defeats"] = int(data["defeats"]) + 1

        data["total_acts_completed"] = int(data["total_acts_completed"]) + int(acts_completed)
        data["total_duels_won"] = int(data["total_duels_won"]) + int(duels_won)
        data["total_bosses_defeated"] = int(data["total_bosses_defeated"]) + int(bosses_defeated)

        if mode != "chronicle":
            data["best_acts_completed"] = max(int(data["best_acts_completed"]), int(acts_completed))
            data["best_duels_won"] = max(int(data["best_duels_won"]), int(duels_won))
            data["best_bosses_defeated"] = max(int(data["best_bosses_defeated"]), int(bosses_defeated))
            data["best_win_streak"] = max(int(data["best_win_streak"]), int(max_win_streak))

        entry = {
            "journey_id": journey_id,
            "mode": mode,
            "seed": seed,
            "outcome": outcome,
            "acts_completed": acts_completed,
            "duels_won": duels_won,
            "bosses_defeated": bosses_defeated,
            "max_win_streak": max_win_streak,
            "chosen_core_id": chosen_core_id,
            "final_grimoire": list(final_grimoire),
            "equipped_artifacts": list(equipped_artifacts),
            "timestamp": time.time(),
        }
        recent = list(data.get("recent_runs", []))
        recent.insert(0, entry)
        data["recent_runs"] = recent[:12]

        if self.snapshots is not None:
            self.snapshots.write("records", data)
        else:
            write_json_atomic(self.path, data)
        return data

    def public_summary(self, *, include_seed: bool = True) -> dict:
        data = self.load()
        if not include_seed:
            data["recent_runs"] = [{**run, "seed": None} for run in data["recent_runs"]]
        return {k: v for k, v in data.items() if k not in {"recorded_journey_ids", "latest_journey_ids"}}
