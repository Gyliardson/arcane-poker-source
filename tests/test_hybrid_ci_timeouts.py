import subprocess

import pytest

from scripts import hybrid_ci


def test_read_timeout_does_not_cancel_healthy_run(monkeypatch):
    monkeypatch.setattr(hybrid_ci.time, "sleep", lambda _: None)
    reads = iter((subprocess.TimeoutExpired("gh", 35), None, {"conclusion": "success"}))

    def read():
        result = next(reads)
        if isinstance(result, Exception):
            raise result
        return result

    assert hybrid_ci.wait_for("run evidence", 90, read) == {"conclusion": "success"}


def test_read_timeout_ends_at_original_deadline(monkeypatch):
    timeline = iter((0, 1, 35, 36))
    monkeypatch.setattr(hybrid_ci.time, "monotonic", lambda: next(timeline))
    monkeypatch.setattr(hybrid_ci.time, "sleep", lambda _: None)
    error = subprocess.TimeoutExpired("docker", 35)

    def read():
        raise error

    with pytest.raises(TimeoutError, match="local capacity") as captured:
        hybrid_ci.wait_for("local capacity", 35, read)
    assert captured.value.__cause__ is error


def test_read_does_not_retry_permanent_failure():
    error = subprocess.CalledProcessError(1, "gh")

    def read():
        raise error

    with pytest.raises(subprocess.CalledProcessError):
        hybrid_ci.wait_for("run evidence", 90, read)


def test_canonical_runner_accepts_only_owner_first_develop_execution():
    repo = {"full_name": hybrid_ci.REPO, "private": True, "owner": {"id": 1}}
    candidate = "a" * 40
    run = {"event": "push", "path": hybrid_ci.CANONICAL_WORKFLOW, "head_branch": "develop",
           "head_sha": candidate, "run_attempt": 1, "repository": repo, "head_repository": repo,
           "actor": {"id": 1}, "triggering_actor": {"id": 1}}
    hybrid_ci.validate_canonical_run(run, candidate)
    for change in ({"head_branch": "main"}, {"event": "pull_request"}, {"run_attempt": 2},
                   {"repository": repo | {"private": False}}, {"triggering_actor": {"id": 2}},
                   {"head_repository": {"full_name": "fork/arcane-poker"}}):
        with pytest.raises(RuntimeError, match="canonical develop push"):
            hybrid_ci.validate_canonical_run(run | change, candidate)


def test_canonical_runner_rejects_assignment_to_a_general_runner(monkeypatch):
    candidate = "a" * 40
    label = f"arcane-ci-browser-{candidate}"
    job = {"name": hybrid_ci.CANONICAL_JOBS["browser"], "head_sha": candidate, "labels": [label]}
    monkeypatch.setattr(hybrid_ci, "gh", lambda _: {"jobs": [job]})
    assert hybrid_ci.canonical_job(123, candidate, "browser", label) == job
    job["labels"] = ["ubuntu-24.04"]
    with pytest.raises(RuntimeError, match="different executor"):
        hybrid_ci.canonical_job(123, candidate, "browser", label)


def test_canonical_runner_names_fit_github_registration():
    workflow = (hybrid_ci.ROOT / hybrid_ci.CANONICAL_WORKFLOW).read_text(encoding="utf-8")
    checks = (hybrid_ci.ROOT / "ops/ci/development_checks.py").read_text(encoding="utf-8")
    for role in hybrid_ci.CANONICAL_JOBS:
        assert f"format('arcane-ci-{role}-{{0}}', github.sha)" in workflow
        assert len(hybrid_ci.canonical_label(role, "a" * 40)) <= 64
    assert 'arcane-ci-{canonical}' in checks


def test_main_canonical_runner_requires_reviewed_editorial_actor():
    repo = {"full_name": hybrid_ci.REPO, "private": True, "owner": {"id": 1}}
    candidate = "a" * 40
    run = {"event": "push", "path": hybrid_ci.CANONICAL_WORKFLOW, "head_branch": "main",
           "head_sha": candidate, "run_attempt": 1, "repository": repo, "head_repository": repo,
           "actor": {"id": 3}, "triggering_actor": {"id": 3}}
    hybrid_ci.validate_canonical_run(run, candidate, main_actor=3)
    with pytest.raises(RuntimeError):
        hybrid_ci.validate_canonical_run(run, candidate, main_actor=4)
    with pytest.raises(RuntimeError):
        hybrid_ci.validate_canonical_run(run | {"run_attempt": 2}, candidate, main_actor=3)


def test_main_runner_labels_are_distinct_and_fit_github_limit():
    workflow = (hybrid_ci.ROOT / hybrid_ci.CANONICAL_WORKFLOW).read_text(encoding="utf-8")
    candidate = "a" * 40
    for role in (*hybrid_ci.CANONICAL_JOBS, "reuse"):
        assert f"format('arcane-main-{role}-{{0}}', github.sha)" in workflow
        assert len(hybrid_ci.canonical_label(role, candidate, "main")) <= 64
        assert hybrid_ci.canonical_label(role, candidate, "main") != hybrid_ci.canonical_label(role, candidate)
    assert "ARCANE_MAIN_CLOUD_BUDGET_SHA == github.sha" in workflow
    assert "ARCANE_PR_CLOUD_BUDGET_SHA == github.event.pull_request.head.sha" in workflow
