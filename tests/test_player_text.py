import ast
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from arcane_poker.api.app import create_app
from arcane_poker.api.events import serialize_authorized_step_events
from arcane_poker.config.balance import ARCHETYPE_CONFIGS, MODIFIER_CONFIGS, UNLOCK_DEFINITIONS, PowerId
from arcane_poker.engine import Action, ActionType, MatchEngine
from arcane_poker.lab import LabMatchEngine, resolve_variant_config
from arcane_poker.lab.power_catalog import GRIMOIRE_CONDITION, power_ids, power_text_id
from arcane_poker.lab.scenarios import materialize_hand_cards
from arcane_poker.lab.session import LabSessionManager
from arcane_poker.progression.artifacts import ARTIFACT_CATALOG
from arcane_poker.progression.economy import WAGER_CATALOG
from arcane_poker.progression.events import ARCHIVE_EVENT_SPEC, EVENT_SPECS, apply_catalog_event_choice, public_event_state
from arcane_poker.progression.guardians import GUARDIAN_ABILITIES
from arcane_poker.progression.starter import STARTING_CORES, create_starter_build
from arcane_poker.progression.upgrades import BUILD_UPGRADE_CATALOG, POWER_UPGRADES_BY_ID


ROOT = Path(__file__).resolve().parents[1]


def test_chronicle_and_step_events_keep_the_same_public_message():
    sink = []
    state = MatchEngine.create_match(
        [PowerId.PRESSAGIO], [PowerId.TRANSMUTACAO], match_seed=27, starting_player=0,
        event_sink=sink, event_viewer_id=1,
    )
    MatchEngine.step(state, 0, Action(ActionType.USE_POWER, PowerId.PRESSAGIO), sink, 1)
    [opened, cast] = serialize_authorized_step_events(sink, viewer_id=1)
    view = MatchEngine.get_authorized_view(state, 1).to_dict()

    assert opened["message_key"] == "chronicle.handStart"
    assert opened["message_params"] == {"number": 1, "firstActorSeat": 0}
    assert cast["message_key"] == "chronicle.sawDeck"
    assert set(cast["message_params"]) == {"cost", "focusGained"}
    assert cast["actor_is_me"] is False
    assert cast["snapshot"]["private_intel"]["deck_predictions"] == []
    assert cast["revealed_card"] is None

    row = view["public_log"][-1]
    assert row["seq"] == cast["log_seq"]
    assert row["message_key"] == cast["message_key"]
    assert row["message_params"] == cast["message_params"]
    assert row["message"] == cast["log_message"]
    assert view["concentrate_disabled_reason_key"] == "availability.concentrateTiming"
    assert view["power_availability"][0]["disabled_reason_key"] == "availability.notYourTurn"


@pytest.mark.parametrize("viewer", [0, 1])
def test_blocked_spell_message_uses_public_power_ids_without_revealing_the_target(viewer):
    sink = []
    state = MatchEngine.create_match(
        [PowerId.OLHO_ARCANO], [PowerId.ESCUDO_ARCANO], match_seed=27, starting_player=0,
        event_sink=sink, event_viewer_id=viewer,
    )
    MatchEngine.step(state, 0, Action(ActionType.USE_POWER, PowerId.OLHO_ARCANO, target_slot=0), sink, viewer)
    MatchEngine.step(state, 1, Action(ActionType.REACT_POWER, PowerId.ESCUDO_ARCANO, target_slot=0), sink, viewer)
    blocked = next(event for event in serialize_authorized_step_events(sink, viewer) if event["kind"] == "reaction_blocked")
    public_log = MatchEngine.get_authorized_view(state, viewer).to_dict()["public_log"]
    row = next(entry for entry in public_log if entry["seq"] == blocked["log_seq"])

    assert row["message_key"] == blocked["message_key"] == "chronicle.reactionBlocked"
    assert row["message_params"] == blocked["message_params"]
    assert row["power_id"] == blocked["power_id"] == PowerId.ESCUDO_ARCANO.value
    assert row["effective_power_id"] == blocked["blocked_effective_power_id"] == PowerId.OLHO_ARCANO.value
    assert blocked["revealed_card"] is None
    assert blocked["actor_is_me"] == (viewer == 1)


def test_p02_chronicle_distinguishes_a_tied_hand_from_a_draw_at_the_hand_limit(monkeypatch):
    def tied_deal(config, match_seed, hand_number, scenario):
        return materialize_hand_cards(config, 213, 0, scenario)

    monkeypatch.setattr("arcane_poker.lab.engine.materialize_hand_cards", tied_deal)
    config = resolve_variant_config("hybrid_5p_6c", hands_to_win_match=3)
    powers = [PowerId.PRESSAGIO, PowerId.ESCOLHA_ARCANA, PowerId.ESCUDO_ARCANO]
    state = LabMatchEngine.create_match(config, powers, powers, 213)
    for hand in range(config.hand_limit):
        sink = []
        while not state.current_hand.finished:
            actor, _ = LabMatchEngine.get_decision_context(state)
            LabMatchEngine.step(state, actor, Action(ActionType.PASS), sink, 0)
        at_limit = hand == config.hand_limit - 1
        row = LabMatchEngine.get_authorized_view(state, 0).to_dict()["public_log"][-1]
        step = serialize_authorized_step_events(sink, 0)[-1]
        assert row["message_key"] == step["message_key"] == "chronicle.showdownTie"
        assert row["message_params"] == step["message_params"]
        assert row["message_params"]["drawLimit"] == (config.hand_limit if at_limit else 0)
        if not at_limit:
            LabMatchEngine.start_next_hand(state)


def test_journey_error_keeps_http_status_and_legacy_detail(tmp_path):
    with TestClient(create_app(data_dir=tmp_path, mode="local")) as client:
        response = client.post("/api/journey/starter/core", json={"core_id": "nucleo_balanca"})

    assert response.status_code == 400
    assert response.json() == {
        "detail": "Nenhuma seleção de núcleo inicial ativa.",
        "message_key": "errors.noCoreChoice",
        "message_params": {},
    }


def test_standalone_reload_regenerates_semantic_chronicle_from_the_save(tmp_path):
    session = LabSessionManager(tmp_path / "duel")
    session.start_session({"power_condition": GRIMOIRE_CONDITION, "seed": 40, "open_reproduction": True,
                           "opponent_policy_id": "passive"})
    current = session.submit_action({"type": "pass"})["match"]
    saved = json.loads(session.active_file.read_text(encoding="utf-8"))
    assert saved["action_trace"]
    assert "public_log" not in saved
    assert any(row["message_key"] == "chronicle.pass" for row in current["public_log"])
    assert LabSessionManager(session.lab_dir).build_payload()["match"]["public_log"] == current["public_log"]

    # Legacy snapshots derive the current hand from the trace instead of an envelope field.
    legacy_path = LabSessionManager(tmp_path / "legacy").active_file
    legacy_path.parent.mkdir(parents=True, exist_ok=True)
    saved.pop("hand_number")
    legacy_path.write_text(json.dumps(saved), encoding="utf-8")
    legacy = LabSessionManager(legacy_path.parent).build_payload()["match"]
    assert legacy["public_log"] == current["public_log"]


@pytest.mark.parametrize("won", [False, True])
def test_oracle_localization_metadata_appears_only_after_resolving_the_choice(won):
    build = create_starter_build()
    power = next(power for power in power_ids(GRIMOIRE_CONDITION) if power not in build.inventory.collection)
    event = {
        "event_id": "camara_do_oraculo_cego",
        "title": "Câmara do Oráculo Cego",
        "choices": [{"choice_id": "oracle_gamble", "title": "Abra o selo", "payload": {
            "kind": "mystery_oracle", "won": won, "power_id": power.value, "power_name": "Poder raro",
        }}],
    }
    assert public_event_state(event)["choices"][0]["payload"] == {"kind": "mystery_oracle"}
    assert event["choices"][0]["payload"]["won"] is won

    resolution = apply_catalog_event_choice(build, event, "oracle_gamble", lives=2, max_lives=3)["result"]
    assert resolution["fragments"] == (15 if won else 10)
    assert resolution["rival_focus"] == (0 if won else 1)
    assert resolution.get("power_id") == (power.value if won else None)


@pytest.mark.parametrize("locale", ["pt-BR", "en", "es-419"])
def test_backend_catalog_covers_emitted_keys_and_static_rule_ids(locale):
    path = ROOT / "frontend" / "src" / "i18n" / "catalogs" / locale / "backend.json"
    catalog = json.loads(path.read_text(encoding="utf-8"))
    required = set()
    for directory in ("api", "engine", "lab", "progression"):
        for module in (ROOT / "backend" / "arcane_poker" / directory).glob("*.py"):
            tree = ast.parse(module.read_text(encoding="utf-8"), filename=str(module))
            for node in ast.walk(tree):
                if isinstance(node, ast.Call) and isinstance(node.func, ast.Name):
                    if node.func.id not in {"PlayerText", "player_error"}:
                        continue
                    key = node.args[0 if node.func.id == "PlayerText" else 1]
                    candidates = (key.body, key.orelse) if isinstance(key, ast.IfExp) else (key,)
                    required.update(candidate.value for candidate in candidates if isinstance(candidate, ast.Constant))

    powers = power_ids(GRIMOIRE_CONDITION)
    rule_ids = {power.value for power in powers} | {power_text_id(power, GRIMOIRE_CONDITION) for power in powers}
    rule_ids.add(power_text_id(PowerId.PRESSAGIO, None, unrestricted_pressagio=True))
    for domain, identifiers, fields in (
        ("power", rule_ids, ("name", "summary", "rules_detail")),
        ("artifact", ARTIFACT_CATALOG, ("name", "summary", "rules_detail")),
        ("core", STARTING_CORES, ("name", "summary")),
        ("event", {*EVENT_SPECS, ARCHIVE_EVENT_SPEC.event_id}, ("title", "subtitle", "reward_hint", "description")),
        ("guardian", GUARDIAN_ABILITIES, ("name", "summary", "counterplay")),
        ("wager", WAGER_CATALOG, ("name", "description")),
        ("upgrade", {*POWER_UPGRADES_BY_ID, *BUILD_UPGRADE_CATALOG, "transmutacao_precisa_journey"}, ("name", "summary")),
        ("archetype", [item.value for item in ARCHETYPE_CONFIGS], ("name", "title", "description")),
        ("modifier", [item.value for item in MODIFIER_CONFIGS], ("name", "description")),
        ("unlock", [item.id for item in UNLOCK_DEFINITIONS], ("name", "description", "condition_text")),
    ):
        required.update(f"content.{domain}.{identifier}.{field}" for identifier in identifiers for field in fields)

    assert not required - catalog.keys()
