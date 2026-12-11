"""Versioned snapshot readers and the persisted strategic replay envelope."""

from dataclasses import dataclass
import hashlib
import json


STRATEGIC_REPLAY_VERSION = 1
GRIMOIRE_SNAPSHOT_VERSION = 1
LEGACY_GRIMOIRE_RULES_VERSION = "lab-p03:4"
# Journey snapshots before the replay envelope were written against these rules.
UNVERSIONED_JOURNEY_ENGINE_RULES = "lab-p03:5"
UNVERSIONED_JOURNEY_RULES = "1.1.0"


class SnapshotReadUnavailable(OSError):
    """A snapshot could not be read from its backing store."""


class SnapshotProblem(ValueError):
    kind = "corrupt_snapshot"

    def __init__(self, message: str, *, source: bytes | None = None):
        super().__init__(message)
        self.source = source


class IncompatibleSnapshot(SnapshotProblem):
    kind = "incompatible_snapshot"


def snapshot_object(value) -> dict:
    if not isinstance(value, dict):
        raise SnapshotProblem("Expected a snapshot object")
    return value


def require_version(actual, expected) -> None:
    if type(actual) is not type(expected):
        raise SnapshotProblem("Malformed snapshot version")
    if actual != expected:
        raise IncompatibleSnapshot("Unsupported snapshot version")


def replay_trace(value) -> list[tuple[int, dict]]:
    if not isinstance(value, (list, tuple)):
        raise SnapshotProblem("Invalid replay trace")
    trace = []
    for actor, action in value:
        if type(actor) is not int or actor not in (0, 1):
            raise SnapshotProblem("Invalid replay actor")
        trace.append((actor, snapshot_object(action)))
    return trace


def restore_rng(rng, saved) -> None:
    if saved is None:
        return
    version, state, gauss_next = saved
    if type(version) is not int:
        raise SnapshotProblem("Malformed random state version")
    if version not in (2, 3):
        raise IncompatibleSnapshot("Unsupported Python random state version")
    if gauss_next is not None and type(gauss_next) not in (int, float):
        raise SnapshotProblem("Malformed random state cache")
    rng.setstate((version, tuple(state), gauss_next))


@dataclass(frozen=True)
class SnapshotRecovery:
    kind: str
    revision: str

    @classmethod
    def from_error(cls, scope: str, raw, error: Exception):
        source = error.source if isinstance(error, SnapshotProblem) else None
        if source is None:
            source = json.dumps(raw, sort_keys=True, separators=(",", ":")).encode()
        digest = hashlib.sha256(scope.encode() + b"\0" + source).hexdigest()
        kind = error.kind if isinstance(error, SnapshotProblem) else SnapshotProblem.kind
        return cls(kind, f'"recovery:{digest}"')
