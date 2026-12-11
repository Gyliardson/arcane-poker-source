"""Storage boundary for an owner's versioned journey snapshots."""

import json
from pathlib import Path
from typing import Protocol

from arcane_poker.persistence.compatibility import SnapshotProblem, snapshot_object
from arcane_poker.persistence.json_files import write_json_atomic


class JourneySnapshots(Protocol):
    def read(self, mode: str) -> dict | None: ...
    def write(self, mode: str, payload: dict) -> None: ...
    def delete(self, mode: str) -> None: ...


class PlayerSnapshots(JourneySnapshots, Protocol):
    def claim_completion(self, journey_id: str) -> bool: ...


class JsonJourneySnapshots:
    def __init__(self, root: Path) -> None:
        self.root = root

    def path(self, mode: str) -> Path:
        if mode not in {"expedition", "chronicle"}:
            raise ValueError("Unknown journey mode")
        return self.root / f"active_{mode}.json"

    def read(self, mode: str) -> dict | None:
        try:
            source = self.path(mode).read_bytes()
        except FileNotFoundError:
            return None
        try:
            return snapshot_object(json.loads(source.decode("utf-8")))
        except ValueError as exc:
            raise SnapshotProblem("Invalid journey snapshot", source=source) from exc

    def write(self, mode: str, payload: dict) -> None:
        write_json_atomic(self.path(mode), payload)

    def delete(self, mode: str) -> None:
        self.path(mode).unlink(missing_ok=True)
