import json
from uuid import uuid4

import pytest

pytest.importorskip("psycopg")
pytest.importorskip("psycopg_pool")
pytest.importorskip("jwt")

from scripts import feedback_staging_smoke as smoke


COMMIT = "a" * 40
ACCESS = {"CF-Access-Client-Id": "access-fixture", "CF-Access-Client-Secret": "not-a-secret"}


def staging_fixture(responses, *, manifest=None, denial=403):
    calls = []
    release = {"commit": COMMIT, "origin": smoke.STAGING_ORIGIN, "environment": "staging"}
    replies = iter([(denial, None), (200, release if manifest is None else manifest), *responses])

    def send(url, **kwargs):
        assert url.startswith(smoke.STAGING_ORIGIN + "/")
        calls.append((url.removeprefix(smoke.STAGING_ORIGIN), kwargs))
        status, body = next(replies)
        return status, {"Cache-Control": "private, no-store"}, json.dumps(body).encode()

    return send, calls


@pytest.mark.parametrize(("denial", "manifest"), [(200, None), (302, {}), (403, {"commit": "b" * 40})])
def test_feedback_smoke_refuses_wrong_or_unprotected_release(denial, manifest):
    send, calls = staging_fixture([], manifest=manifest, denial=denial)
    with pytest.raises(ValueError):
        smoke.run(COMMIT, ACCESS, ("guest", "registered"), send=send)
    assert all(path == "/release.json" for path, _ in calls)


def test_closed_feedback_smoke_makes_no_writes():
    send, calls = staging_fixture([(404, None)])
    assert smoke.run(COMMIT, ACCESS, send=send) == {"intake": "closed", "commit": COMMIT}
    assert calls[-1][0] == smoke.STATUS and calls[-1][1]["method"] == "GET"
    assert "Authorization" not in calls[-1][1]["headers"]


def test_open_feedback_smoke_respects_buckets_and_tests_owner_replay():
    first, second = ({"receipt_id": str(uuid4())} for _ in range(2))
    send, calls = staging_fixture([(200, {"contact_enabled": False}), (401, None), (201, first),
                                  (200, first), (409, None), (201, second), (422, None)])
    waits = []
    result = smoke.run(COMMIT, ACCESS, ("guest", "registered"), send=send, wait=waits.append)
    assert result["receipts"] == [first["receipt_id"], second["receipt_id"]]
    assert waits == [31] * 6
    posts = [args for path, args in calls if path == smoke.SUBMIT]
    assert [args["headers"].get("Authorization") for args in posts] == [
        None, "Bearer guest", "Bearer guest", "Bearer guest", "Bearer registered", "Bearer registered"
    ]
    assert posts[1]["data"] == posts[2]["data"]
    assert posts[1]["data"]["submission_id"] == posts[4]["data"]["submission_id"] == result["run"]
