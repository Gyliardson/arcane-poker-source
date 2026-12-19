"""Practice and Codex use the real engine without writing progression."""

from fastapi.testclient import TestClient

from arcane_poker.api.app import create_app
from arcane_poker.engine.cards import Card
from arcane_poker.engine.evaluator import HandCategory, evaluate_hand
from arcane_poker.lab.evaluator_2plus3 import evaluate_exact_2_plus_3


def practice(client, history=(), command=None):
    response = client.post("/api/chronicles/practice", json={
        "version": 1, "history": list(history), "command": command,
    })
    assert response.status_code == 200, response.text
    return response.json()


def action(kind, power_id=None, target_slot=None):
    return {"kind": "action", "type": kind, "power_id": power_id, "target_slot": target_slot}


def test_reference_follows_evaluator_and_live_journey_rules(tmp_path):
    client = TestClient(create_app(data_dir=tmp_path))
    assert client.post("/api/chronicles/practice", json={"version": 1, "history": []}).status_code == 404
    reference = client.get("/api/rules/reference").json()
    assert [entry["category_key"] for entry in reference["hands"]] == [
        category.name for category in reversed(HandCategory)
    ]
    assert all(len(entry["best_five"]) == 5 for entry in reference["hands"])
    cfg = reference["chronicles"]
    assert (cfg["composition_mode"], cfg["hands_to_win_match"], cfg["hand_limit"]) == ("exact_2_plus_3", 3, 8)
    assert [phase["target_community_count"] for phase in cfg["phases"]] == [2, 3, 4, 5, 6]
    assert [phase["id"] for phase in cfg["phases"] if phase["reveals_sealed"]] == ["convergencia"]


def test_practice_resume_win_loss_and_no_progression(tmp_path, monkeypatch):
    monkeypatch.setenv("ARCANE_CHRONICLES_ONBOARDING", "1")
    client = TestClient(create_app(data_dir=tmp_path))
    path = "/api/journey/session?mode=chronicle"
    assert client.post("/api/journey/new", json={"mode": "chronicle"}).status_code == 200
    before = client.get(path).json()
    initial = practice(client)
    assert initial == practice(client)
    assert initial["match"]["opponent"]["hand_visible"] == [None] * 3
    assert initial["match"]["me"]["hand"][2] is None
    for key in ("match_seed", "deck_order", "action_trace", "telemetry"):
        assert key not in initial["match"]
    assert [step["kind"] for step in initial["step_events"]] == ["hand_start"]

    for first, won in [(action("pass"), False), (action("use_power", "transmutacao", 0), True)]:
        history = []
        for command in [first, *[action("pass")] * 4]:
            advanced = practice(client, history, command)
            history.append(command)
            resumed = practice(client, history)
            assert advanced["match"] == resumed["match"]
            assert resumed["step_events"] == []
        assert advanced["match"]["winner_is_me"] is won
        assert advanced["match"]["is_finished"]
        assert advanced["step_events"][-1]["kind"] == "showdown"
        assert set(advanced) == {"match", "step_events", "powers_catalog"}
        assert client.post("/api/chronicles/practice", json={
            "version": 1, "history": history, "command": action("pass"),
        }).status_code == 400

    assert client.get(path).json() == before
    assert client.get("/api/journey/records").json()["total_duels_won"] == 0
    for body in (
        {"version": 2, "history": []},
        {"version": 1, "history": [action("pass")] * 129},
        {"version": 1, "history": [], "seed": 2},
    ):
        assert client.post("/api/chronicles/practice", json=body).status_code in (400, 422)


def test_visual_codex_examples_and_concentrate_focus_rule(tmp_path, monkeypatch):
    def cards(codes: str):
        return [Card.from_code(code) for code in codes.split()]

    # Category beats rank: Three sevens > Pair of kings
    three_7 = evaluate_hand(cards("7S 7H 7D AC 4S"))
    pair_k = evaluate_hand(cards("KS KD AH QC 9S"))
    assert three_7.category == HandCategory.THREE_OF_A_KIND
    assert pair_k.category == HandCategory.ONE_PAIR
    assert three_7.score_tuple > pair_k.score_tuple

    # Kicker tiebreaker: Pair of kings + Ace > Pair of kings + Jack
    k_ace = evaluate_hand(cards("KS KD AH 8C 4S"))
    k_jack = evaluate_hand(cards("KH KC JD 8D 4C"))
    assert k_ace.category == k_jack.category == HandCategory.ONE_PAIR
    assert k_ace.score_tuple > k_jack.score_tuple

    # Ace-low wheel straight (5-high) loses to 6-high straight
    six_high = evaluate_hand(cards("6C 5D 4S 3H 2C"))
    wheel = evaluate_hand(cards("5S 4H 3D 2S AH"))
    assert six_high.category == wheel.category == HandCategory.STRAIGHT
    assert six_high.score_tuple > wheel.score_tuple

    # Exact 2+3 rule: 4 hearts on table + 1 heart in hand cannot form a 1+4 Flush
    board = cards("AH 9H 6H 2H KC")
    p_pair = evaluate_exact_2_plus_3(cards("KD 8C 4D"), board)
    p_high = evaluate_exact_2_plus_3(cards("QH 3S 5C"), board)
    assert p_pair.evaluation.category == HandCategory.ONE_PAIR
    assert p_high.evaluation.category == HandCategory.HIGH_CARD
    assert p_pair.evaluation.score_tuple > p_high.evaluation.score_tuple

    # Real 2+3 diagram: KD + 9D private + KS + 7C + 9C board = Two Pair (K, 9)
    diagram = evaluate_exact_2_plus_3(cards("KD 9D 8C"), cards("2C 4D KS 3S 7C 9C"))
    assert diagram.evaluation.category == HandCategory.TWO_PAIR
    assert {c.code for c in diagram.used_private_cards} == {"KD", "9D"}
    assert {c.code for c in diagram.used_community_cards} == {"KS", "7C", "9C"}

    # Concentrate rule: does NOT require Focus; discards active Focus when used
    monkeypatch.setenv("ARCANE_CHRONICLES_ONBOARDING", "1")
    client = TestClient(create_app(data_dir=tmp_path))
    initial = practice(client)
    assert initial["match"]["me"]["focus"] == 0
    assert initial["match"]["me"]["arcana"] == 4
    assert initial["match"]["can_concentrate"] is True

    # Concentrate with 0 Focus still gains +1 Arcana
    after_no_focus = practice(client, [], action("concentrate"))
    assert after_no_focus["match"]["me"]["arcana"] == 5
    assert after_no_focus["match"]["me"]["focus"] == 0

    # Cast Pressagio (gains 1 Focus, drops Arcana 4 -> 3), then Concentrate (gains +1 Arcana, loses Focus 1 -> 0)
    omen_cmd = action("use_power", "pressagio")
    after_omen = practice(client, [], omen_cmd)
    assert after_omen["match"]["me"]["focus"] == 1
    assert after_omen["match"]["me"]["arcana"] == 3
    after_conc_with_focus = practice(client, [omen_cmd], action("concentrate"))
    assert after_conc_with_focus["match"]["me"]["arcana"] == 4
    assert after_conc_with_focus["match"]["me"]["focus"] == 0
