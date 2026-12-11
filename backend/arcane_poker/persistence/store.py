"""Versioned local JSON persistence for profile, unlocks, active runs, settings, and replays."""

from __future__ import annotations

import json
import shutil
import time
from dataclasses import dataclass, field
from pathlib import Path

from arcane_poker.persistence.compatibility import SnapshotProblem, require_version, snapshot_object
from typing import Any, Dict, List, Optional

from arcane_poker.config.balance import RULES_VERSION
from arcane_poker.persistence.json_files import write_json_atomic
from arcane_poker.persistence.journey_snapshots import JourneySnapshots
from arcane_poker.roguelike.player_profile import PlayerBehaviorProfile

SCHEMA_VERSION = 1


def _clamp_vol(val: Any, default: float) -> float:
    try:
        return round(max(0.0, min(1.0, float(val))), 3)
    except (TypeError, ValueError):
        return default


@dataclass
class UserSettings:
    animation_speed: str = "normal"  # "normal" | "fast" | "reduced"
    reduced_motion: bool = False
    ai_policy_mode: str = "auto"  # "auto" (trained checkpoint if available) | "heuristic_fallback" | "random_baseline"
    master_volume: float = 0.85
    sfx_volume: float = 0.90
    ambient_volume: float = 0.35
    music_volume: float = 0.28
    muted: bool = False

    def to_dict(self) -> dict:
        return {
            "animation_speed": self.animation_speed,
            "reduced_motion": self.reduced_motion,
            "ai_policy_mode": self.ai_policy_mode,
            "master_volume": self.master_volume,
            "sfx_volume": self.sfx_volume,
            "ambient_volume": self.ambient_volume,
            "music_volume": self.music_volume,
            "muted": self.muted,
        }

    @classmethod
    def from_dict(cls, data: dict) -> "UserSettings":
        if not data:
            return cls()
        return cls(
            animation_speed=str(data.get("animation_speed", "normal")),
            reduced_motion=bool(data.get("reduced_motion", False)),
            ai_policy_mode=str(data.get("ai_policy_mode", "auto")),
            master_volume=_clamp_vol(data.get("master_volume", 0.85), 0.85),
            sfx_volume=_clamp_vol(data.get("sfx_volume", 0.90), 0.90),
            ambient_volume=_clamp_vol(data.get("ambient_volume", 0.35), 0.35),
            music_volume=_clamp_vol(data.get("music_volume", 0.28), 0.28),
            muted=bool(data.get("muted", False)),
        )


@dataclass
class PersistentProfile:
    schema_version: int = SCHEMA_VERSION
    unlocked_ids: List[str] = field(default_factory=list)
    runs_started: int = 0
    runs_completed_victory: int = 0
    runs_completed_defeat: int = 0
    runs_abandoned: int = 0
    total_encounters_won: int = 0
    total_encounters_lost: int = 0
    highest_act_reached: int = 1
    bosses_defeated: int = 0
    run_history: List[dict] = field(default_factory=list)
    behavior: PlayerBehaviorProfile = field(default_factory=PlayerBehaviorProfile)
    settings: UserSettings = field(default_factory=UserSettings)

    def to_dict(self) -> dict:
        return {
            "schema_version": self.schema_version,
            "unlocked_ids": list(self.unlocked_ids),
            "runs_started": self.runs_started,
            "runs_completed_victory": self.runs_completed_victory,
            "runs_completed_defeat": self.runs_completed_defeat,
            "runs_abandoned": self.runs_abandoned,
            "total_encounters_won": self.total_encounters_won,
            "total_encounters_lost": self.total_encounters_lost,
            "highest_act_reached": self.highest_act_reached,
            "bosses_defeated": self.bosses_defeated,
            "run_history": self.run_history[-50:],
            "behavior": self.behavior.to_dict(),
            "settings": self.settings.to_dict(),
        }

    @classmethod
    def from_dict(cls, data: dict) -> "PersistentProfile":
        if not data:
            return cls()
        return cls(
            schema_version=int(data.get("schema_version", SCHEMA_VERSION)),
            unlocked_ids=list(data.get("unlocked_ids", [])),
            runs_started=int(data.get("runs_started", 0)),
            runs_completed_victory=int(data.get("runs_completed_victory", 0)),
            runs_completed_defeat=int(data.get("runs_completed_defeat", 0)),
            runs_abandoned=int(data.get("runs_abandoned", 0)),
            total_encounters_won=int(data.get("total_encounters_won", 0)),
            total_encounters_lost=int(data.get("total_encounters_lost", 0)),
            highest_act_reached=int(data.get("highest_act_reached", 1)),
            bosses_defeated=int(data.get("bosses_defeated", 0)),
            run_history=list(data.get("run_history", [])),
            behavior=PlayerBehaviorProfile.from_dict(data.get("behavior", {})),
            settings=UserSettings.from_dict(data.get("settings", {})),
        )


class SnapshotProfileStore:
    def __init__(self, snapshots: JourneySnapshots | None) -> None:
        self.snapshots = snapshots

    def load_profile(self, *, strict: bool = False) -> PersistentProfile:
        payload = self.snapshots.read("profile") if self.snapshots is not None else None
        if payload is None:
            return PersistentProfile()
        payload = snapshot_object(payload)
        if strict:
            require_version(payload.get("schema_version"), SCHEMA_VERSION)
        try:
            return PersistentProfile.from_dict(payload)
        except (ValueError, TypeError, AttributeError, OverflowError) as exc:
            raise SnapshotProblem("Invalid profile data") from exc

    def save_profile(self, profile: PersistentProfile) -> None:
        if self.snapshots is None:
            raise OSError("Profile storage requires a player")
        self.snapshots.write("profile", profile.to_dict())


class LocalStore:
    """Atomic JSON file persistence under a configurable local directory."""

    def __init__(self, root_dir: Path | str, *, create_directories: bool = True) -> None:
        self.root = Path(root_dir)
        self.replays_dir = self.root / "match_replays"
        if create_directories:
            self.replays_dir.mkdir(parents=True, exist_ok=True)
        self.profile_path = self.root / "profile.json"
        self.active_run_path = self.root / "active_run.json"

    def _write_json_atomic(self, path: Path, payload: Dict[str, Any]) -> None:
        write_json_atomic(path, payload)

    def load_profile(self, *, strict: bool = False) -> PersistentProfile:
        if not self.profile_path.exists():
            return PersistentProfile()
        try:
            data = json.loads(self.profile_path.read_text(encoding="utf-8"))
            if strict and (not isinstance(data, dict) or data.get("schema_version") != SCHEMA_VERSION):
                raise ValueError("Invalid profile schema")
            return PersistentProfile.from_dict(data)
        except Exception:
            if strict:
                raise OSError("Could not load player profile") from None
            return PersistentProfile()

    def save_profile(self, profile: PersistentProfile) -> None:
        self._write_json_atomic(self.profile_path, profile.to_dict())

    def save_active_run(self, run_dict: dict, active_match_record: Optional[dict] = None) -> None:
        payload = {
            "schema_version": SCHEMA_VERSION,
            "rules_version": RULES_VERSION,
            "saved_at": time.time(),
            "run": run_dict,
            "active_match": active_match_record,
        }
        self._write_json_atomic(self.active_run_path, payload)

    def load_active_run(self) -> Optional[dict]:
        if not self.active_run_path.exists():
            return None
        try:
            return json.loads(self.active_run_path.read_text(encoding="utf-8"))
        except Exception:
            return None

    def clear_active_run(self) -> None:
        if self.active_run_path.exists():
            self.active_run_path.unlink()

    def save_match_replay(self, replay_id: str, record: dict) -> Path:
        path = self.replays_dir / f"{replay_id}.json"
        self._write_json_atomic(path, record)
        return path

    def backup_legacy_active_run(self, legacy_version: str = "unknown") -> Optional[Path]:
        """Copy an existing active_run.json into data/legacy_backups before destructive writes."""
        if not self.active_run_path.exists():
            return None
        backup_dir = self.root / "legacy_backups"
        backup_dir.mkdir(parents=True, exist_ok=True)
        stamp = time.strftime("%Y%m%d-%H%M%S")
        safe_ver = str(legacy_version).replace("/", "_").replace("\\", "_")
        target = backup_dir / f"active_run_v{safe_ver}_{stamp}.json"
        idx = 1
        while target.exists():
            target = backup_dir / f"active_run_v{safe_ver}_{stamp}_{idx}.json"
            idx += 1
        shutil.copy2(self.active_run_path, target)
        return target

    def list_match_replays(self) -> List[dict]:
        items: List[dict] = []
        if not self.replays_dir.exists():
            return items
        for path in sorted(self.replays_dir.glob("*.json"), reverse=True):
            try:
                raw = json.loads(path.read_text(encoding="utf-8"))
                items.append({
                    "replay_id": path.stem,
                    "rules_version": raw.get("rules_version", "1.0.0"),
                    "compatible": raw.get("rules_version") == RULES_VERSION,
                    "match_seed": raw.get("match_seed"),
                    "enemy_name": (raw.get("enemy") or {}).get("name"),
                    "winner": raw.get("winner"),
                    "scores": raw.get("scores"),
                    "actions_count": len(raw.get("action_trace") or []),
                })
            except Exception:
                continue
        return items
