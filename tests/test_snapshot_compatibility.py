"""Golden reads of synthetic snapshots written by historical runtimes."""

from copy import deepcopy
import json
from pathlib import Path

import pytest

from arcane_poker.lab.session import LabSessionManager
from arcane_poker.progression.journey_manager import JourneySessionManager
from arcane_poker.progression.records import ExpeditionRecordsStore

FIXTURES = Path(__file__).parent / "fixtures" / "snapshot_compatibility"


class Snapshots:
    def __init__(self, slots):
        self.slots = deepcopy(slots)

    def read(self, slot):
        return deepcopy(self.slots.get(slot))

    def write(self, slot, payload):
        self.slots[slot] = json.loads(json.dumps(payload))


def assert_golden(payload, rng, golden):
    assert payload["active"]
    match = payload["match"]
    for field, expected in golden["match"].items():
        actual = match[field]
        if isinstance(expected, dict):
            actual = {key: actual[key] for key in expected}
        assert actual == expected, field
    assert "seed" not in (payload.get("config") or {})
    assert "opponent_powers" not in (payload.get("config") or {})
    assert "deck_order" not in match["board"]
    assert [rng.random() for _ in golden["rng_next"]] == golden["rng_next"]


@pytest.mark.parametrize("case", ["grimoire-v4", "grimoire-v5", "chronicle-v5"])
def test_historical_snapshot_replay_and_rewrite(tmp_path, case):
    fixture = json.loads((FIXTURES / (case + ".json")).read_text(encoding="utf-8"))
    slot = case.split("-")[0]
    snapshots = Snapshots({slot: fixture["snapshot"]})

    def restore():
        if slot == "grimoire":
            manager = LabSessionManager(tmp_path, isolated=True, snapshots=snapshots)
            payload = manager.build_payload()
            return payload, manager._ai_rng, manager._persist
        records = ExpeditionRecordsStore(tmp_path / "records.json", strict=True, snapshots=snapshots)
        manager = JourneySessionManager(tmp_path, isolated=True, snapshots=snapshots, records_store=records)
        payload = manager.build_payload(mode=slot)
        return payload, manager._slot(slot).ai_rng, lambda: manager._persist(slot)

    payload, rng, rewrite = restore()
    assert snapshots.read(slot) == fixture["snapshot"]
    state = rng.getstate()
    assert_golden(payload, rng, fixture["golden"])
    rng.setstate(state)
    rewrite()
    written = snapshots.read(slot)
    assert written["replay_version"] == 1
    assert written.get("engine_rules_version", written["rules_version"]) == fixture["golden"]["match"]["rules_version"]
    restored, rng, _ = restore()
    assert restored["revision_token"] == payload["revision_token"]
    assert_golden(restored, rng, fixture["golden"])
