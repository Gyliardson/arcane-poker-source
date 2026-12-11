"""The product version may advance without rewriting compatibility markers."""

import json
from pathlib import Path
from shutil import copyfile

import pytest

from arcane_poker.config.balance import GAME_VERSION, RULES_VERSION
from scripts.sync_product_version import READMES, read_version, sync_versions


ROOT = Path(__file__).resolve().parents[1]
PROJECTIONS = (
    "pyproject.toml",
    "frontend/package.json",
    "frontend/package-lock.json",
    "backend/arcane_poker/config/balance.py",
    *READMES,
)


def test_product_version_projections_are_current():
    assert GAME_VERSION == read_version(ROOT)
    assert sync_versions(ROOT, check=True) == []


def test_advancing_product_version_preserves_rules_and_historical_references(tmp_path):
    for name in PROJECTIONS:
        target = tmp_path / name
        target.parent.mkdir(parents=True, exist_ok=True)
        copyfile(ROOT / name, target)
    candidate_version = "0.999.0"
    (tmp_path / "VERSION").write_text(candidate_version + "\n", encoding="ascii")
    lockfile = tmp_path / "frontend/package-lock.json"
    original_lock = json.loads(lockfile.read_bytes())
    assert set(sync_versions(tmp_path, check=True)) == set(PROJECTIONS)
    assert json.loads(lockfile.read_bytes()) == original_lock

    assert set(sync_versions(tmp_path, check=False)) == set(PROJECTIONS)
    assert sync_versions(tmp_path, check=True) == []
    expected_lock = original_lock
    expected_lock["version"] = candidate_version
    expected_lock["packages"][""]["version"] = candidate_version
    assert json.loads(lockfile.read_bytes()) == expected_lock
    assert f'RULES_VERSION = "{RULES_VERSION}"' in (tmp_path / PROJECTIONS[3]).read_text(encoding="utf-8")
    for readme in READMES:
        original = (ROOT / readme).read_text(encoding="utf-8")
        expected = original.replace(f"-{GAME_VERSION}-f0cf7b?", f"-{candidate_version}-f0cf7b?", 1)
        assert (tmp_path / readme).read_text(encoding="utf-8") == expected


@pytest.mark.parametrize("content", ["00.5.3", "0.5.3\n0.6.0", "0.5.3-web.beta.1", "0.5.3-source.3"])
def test_version_file_requires_one_stable_semver_value(tmp_path, content):
    (tmp_path / "VERSION").write_text(content + "\n", encoding="ascii")
    with pytest.raises(ValueError, match="single stable SemVer"):
        read_version(tmp_path)
