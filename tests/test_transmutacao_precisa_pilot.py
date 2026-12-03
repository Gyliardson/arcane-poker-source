"""Tests for the isolated and reversible Transmutacao Precisa scry keep/bottom pilot."""

from dataclasses import replace
from copy import deepcopy
import json

from arcane_poker.api.events import serialize_authorized_step_events
from arcane_poker.config.balance import PowerId as P
from arcane_poker.engine.actions import Action, ActionType, DecisionType
from arcane_poker.lab.engine import LabMatchEngine as E
from arcane_poker.lab.grimoire_builds import BUILDS
from arcane_poker.lab.power_catalog import GRIMOIRE_CONDITION
from arcane_poker.lab.variants import resolve_power_condition
from arcane_poker.progression.modifiers import DEFAULT_SEAT_MODIFIERS, compile_seat_modifiers
from arcane_poker.progression.journey_manager import JourneySessionManager


def test_transmutacao_precisa_default_off_and_isolated_pilot_on():
    base_cfg = resolve_power_condition(GRIMOIRE_CONDITION)
    assert base_cfg.transmutacao_precisa_scry_pilot is False

    mods = compile_seat_modifiers((), {"transmutacao": "transmutacao_precisa"}, ())
    p0 = (P.TRANSMUTACAO, P.PRESSAGIO, P.ESCUDO_ARCANO, P.ANCORA, P.CATALISADOR, P.SILENCIO)
    p1 = BUILDS["agressiva"][1]

    # 1. Default OFF: resolves directly without pending choice, predicting top card
    st_off = E.create_match(base_cfg, p0, p1, 900, starting_player=0, seat_modifiers=(mods, DEFAULT_SEAT_MODIFIERS))
    E.step(st_off, 0, Action(ActionType.USE_POWER, P.TRANSMUTACAO, target_slot=0))
    assert st_off.current_hand.pending_choice is None
    assert st_off.current_hand.deck_cursor in st_off.current_hand.players[0].known_deck_positions

    # 2. Pilot ON: opens private TRANSMUTACAO_SCRY choice (keep top vs send to bottom)
    pilot_cfg = replace(base_cfg, transmutacao_precisa_scry_pilot=True)
    st_on = E.create_match(pilot_cfg, p0, p1, 900, starting_player=0, seat_modifiers=(mods, DEFAULT_SEAT_MODIFIERS))
    E.step(st_on, 0, Action(ActionType.USE_POWER, P.TRANSMUTACAO, target_slot=0))
    assert st_on.current_hand.pending_choice is not None
    assert st_on.current_hand.pending_choice.choice_type == DecisionType.TRANSMUTACAO_SCRY

    top_card = st_on.current_hand.deck[0]
    second_card = st_on.current_hand.deck[1]
    view_p0 = E.get_authorized_view(st_on, 0)
    view_p1 = E.get_authorized_view(st_on, 1)
    assert view_p0.pending_choice_cards == (top_card,)
    assert view_p1.pending_choice_cards is None  # Zero hidden info leak to opponent!

    # Send to bottom -> top_card moves to deck[-1], second_card becomes deck[0], 52-card partition intact
    E.step(st_on, 0, Action(ActionType.CHOOSE_TRANSMUTACAO_SCRY, secondary_index=1))
    assert st_on.current_hand.pending_choice is None
    assert st_on.current_hand.deck[0] == second_card
    assert st_on.current_hand.deck[-1] == top_card
    st_on.assert_invariants()

    # Keep on top branch
    st_keep = E.create_match(pilot_cfg, p0, p1, 901, starting_player=0, seat_modifiers=(mods, DEFAULT_SEAT_MODIFIERS))
    E.step(st_keep, 0, Action(ActionType.USE_POWER, P.TRANSMUTACAO, target_slot=0))
    kept_card = st_keep.current_hand.deck[0]
    E.step(st_keep, 0, Action(ActionType.CHOOSE_TRANSMUTACAO_SCRY, secondary_index=0))
    assert st_keep.current_hand.deck[0] == kept_card
    assert st_keep.current_hand.players[0].known_deck_positions[st_keep.current_hand.deck_cursor] == kept_card
    st_keep.assert_invariants()


def test_predictions_follow_known_cards_without_revealing_rival_choice():
    rules = replace(resolve_power_condition(GRIMOIRE_CONDITION), transmutacao_precisa_scry_pilot=True)
    kit = (P.TRANSMUTACAO, P.PRESSAGIO, P.ESCUDO_ARCANO, P.ANCORA, P.CATALISADOR, P.SILENCIO)
    upgraded = compile_seat_modifiers((), {"transmutacao": "transmutacao_precisa"})
    state = E.create_match(rules, kit, kit, 900, starting_player=1, seat_modifiers=(DEFAULT_SEAT_MODIFIERS, upgraded))
    E.step(state, 1, Action(ActionType.USE_POWER, P.TRANSMUTACAO, target_slot=0))
    h = state.current_hand
    cursor = h.deck_cursor
    top, second = h.deck[:2]
    h.players[0].known_deck_positions.update({cursor: top, cursor + 1: second})
    h.players[1].known_deck_positions[cursor + 1] = second
    views = []
    for choice in (0, 1):
        branch = deepcopy(state)
        events = []
        E.step(branch, 1, Action(ActionType.CHOOSE_TRANSMUTACAO_SCRY, secondary_index=choice), events, 0)
        [view] = serialize_authorized_step_events(events)
        views.append(view)
        assert "scry_kept_top" not in view and view["invalidated_prediction"]
        assert not view["snapshot"]["private_intel"]["deck_predictions"]
        prediction = E.get_authorized_view(branch, 1).deck_predictions
        assert [(item.offset_from_top, item.card) for item in prediction] == (
            [(0, second)] if choice else [(0, top), (1, second)]
        )
        branch.assert_invariants()
    assert views[0] == views[1]


def test_new_journey_resumes_private_choice_and_old_journey_defaults_to_original(tmp_path):
    mode = "chronicle"
    manager = JourneySessionManager(tmp_path)
    data = manager.start_new_journey(202601, mode=mode)
    core = next(c for c in data["starter"]["core_offers"] if "transmutacao" in c["powers"])
    data = manager.pick_starter_core(core["core_id"], mode=mode)
    for _ in range(3):
        data = manager.pick_starter_draft(data["starter"]["draft_offers"][0]["power_id"], mode=mode)
    manager._slot(mode).run.build.power_upgrades["transmutacao"] = "transmutacao_precisa"
    manager.travel_to_node("c1_gate", mode=mode)
    data = manager.start_duel(mode=mode)
    act = next(a for a in data["match"]["legal_actions"] if a["power_id"] == P.TRANSMUTACAO.value)
    data = manager.submit_match_action(act, data["decision_token"], mode=mode)
    assert data["match"]["decision_type"] == "transmutacao_scry"
    restored = JourneySessionManager(tmp_path)
    resumed = restored.build_payload(mode=mode)
    assert resumed["match"]["private_intel"] == data["match"]["private_intel"]
    continued = restored.submit_match_action(
        Action(ActionType.CHOOSE_TRANSMUTACAO_SCRY, secondary_index=1).to_dict(),
        resumed["decision_token"], mode=mode,
    )
    assert continued["match"]["decision_type"] != "transmutacao_scry"

    old_manager = JourneySessionManager(tmp_path / "legacy")
    old_manager.start_new_journey(202601, mode=mode)
    path = old_manager._slot_file(mode)
    content = json.loads(path.read_text(encoding="utf-8"))
    del content["precise_transmutation"]
    path.write_text(json.dumps(content), encoding="utf-8")
    assert not JourneySessionManager(path.parent)._slot(mode).run.precise_transmutation
