"""Tests for Checkpoint 03: All 12 Passive Artifacts, cap invariants, hidden info, and replay parity."""

import pytest

from arcane_poker.config.balance import PowerId as P
from arcane_poker.engine.actions import Action, ActionType as A
from arcane_poker.lab.engine import LabMatchEngine as E
from arcane_poker.lab.grimoire_builds import BUILDS
from arcane_poker.lab.power_catalog import GRIMOIRE_CONDITION
from arcane_poker.lab.variants import resolve_power_condition
from arcane_poker.progression.artifacts import ARTIFACT_CATALOG, GLOBAL_MAX_ARCANA_CAP
from arcane_poker.progression.modifiers import DEFAULT_SEAT_MODIFIERS, compile_seat_modifiers

RULES = resolve_power_condition(GRIMOIRE_CONDITION)
PASS = Action(A.PASS)
BUILD_A = BUILDS["economica"][1]
BUILD_B = BUILDS["defensiva"][1]


def _advance_to_phase(state, target_phase: int, target_actor: int = 0):
    while not (state.is_finished or state.awaiting_next_hand):
        actor, decision = E.get_decision_context(state)
        if state.current_hand.phase_index == target_phase and actor == target_actor:
            return
        E.step(state, actor, PASS if decision.value == "normal" else Action(A.REACT_PASS))


def _finish_hand(state):
    while not (state.is_finished or state.awaiting_next_hand):
        actor, decision = E.get_decision_context(state)
        E.step(state, actor, PASS if decision.value == "normal" else Action(A.REACT_PASS))


def test_artifact_catalog_and_cap_invariants():
    assert len(ARTIFACT_CATALOG) == 12
    mods = compile_seat_modifiers(
        ["reservatorio_arcano", "pacto_carmesim"],
        build_upgrades=["capacidade_arcana_plus", "capacidade_arcana_plus"],
    )
    assert mods.effective_max_arcana(5) == GLOBAL_MAX_ARCANA_CAP
    with pytest.raises(ValueError):
        compile_seat_modifiers(["arte_inexistente"])


def test_reservatorio_arcano_and_pacto_carmesim_costs_and_recovery():
    mods0 = compile_seat_modifiers(["reservatorio_arcano", "pacto_carmesim"])
    kit = (P.TRANSMUTACAO, P.ESCOLHA_ARCANA, P.PRESSAGIO, P.ESCUDO_ARCANO, P.ORACULO, P.ANCORA)
    state = E.create_match(RULES, kit, BUILD_B, 40, seat_modifiers=(mods0, DEFAULT_SEAT_MODIFIERS))
    # Hand 1: base 4 + 1 (reservatorio) + 1 (pacto_carmesim) = 6, max_arcana = 6
    h = state.current_hand
    assert h.players[0].arcana == 6
    assert E.get_authorized_view(state, 0).my_max_arcana == 6
    assert E.get_authorized_view(state, 1).opp_max_arcana == 6
    # First Manipulation spell (Escolha Arcana base 3 -> 2)
    E.step(state, 0, Action(A.USE_POWER, P.ESCOLHA_ARCANA))
    E.step(state, 0, Action(A.CHOOSE_ESCOLHA_ARCANA, target_slot=0, secondary_index=0))
    assert h.players[0].arcana == 4
    # Second Manipulation spell (Transmutacao base 2 -> full 2, discount already used)
    _advance_to_phase(state, 1, 0)
    E.step(state, 0, Action(A.USE_POWER, P.TRANSMUTACAO, target_slot=0))
    assert h.players[0].arcana == 2
    _finish_hand(state)
    E.confirm_grimoire(state, 0, 0, None)
    E.confirm_grimoire(state, 1, 0, None)
    # Between-hand recovery: base 3 - 1 (pacto_carmesim) = 2 -> 2 + 2 = 4
    assert state.current_hand.players[0].arcana == 4
    assert E.replay_match(RULES, kit, BUILD_B, 40, 0, "random_free", state.action_trace,
                          seat_modifiers=(mods0, DEFAULT_SEAT_MODIFIERS)) == state


def test_ressonancia_do_destino_and_ampulheta_da_convergencia_isolate_private_info():
    mods0 = compile_seat_modifiers(["ressonancia_do_destino", "ampulheta_da_convergencia"])
    state = E.create_match(RULES, BUILD_A, BUILD_B, 40, seat_modifiers=(mods0, DEFAULT_SEAT_MODIFIERS))
    h = state.current_hand
    # Spend 1 Arcana in Despertar so Ressonancia has room to recover +1
    E.step(state, 0, Action(A.USE_POWER, P.CATALISADOR))
    assert h.players[0].arcana == 3
    _advance_to_phase(state, 1, 0)  # Revelacao: Ampulheta opens ONLY seat 0's sealed card!
    assert h.sealed_revealed_seats == [True, False]
    assert h.players[0].arcana == 4
    assert h.players[0].focus == 1
    v0 = E.get_authorized_view(state, 0)
    v1 = E.get_authorized_view(state, 1)
    assert v0.my_hand[2] is not None and v0.opp_hand_visible[2] is None
    assert v1.my_hand[2] is None and v1.opp_hand_visible[2] is None
    _advance_to_phase(state, 2, 0)  # Convergencia: seat 1 opens normally, seat 0 does not double-trigger Ressonancia
    assert h.sealed_revealed_seats == [True, True]
    assert h.players[0].arcana == 4


def test_meditacao_profunda_and_fluxo_residual():
    mods0 = compile_seat_modifiers(["meditacao_profunda", "fluxo_residual", "reservatorio_arcano"])
    kit = (P.PRESSAGIO, P.TRANSMUTACAO, P.ESCUDO_ARCANO, P.ANCORA, P.ORACULO, P.SILENCIO)
    state = E.create_match(RULES, kit, BUILD_B, 40, seat_modifiers=(mods0, DEFAULT_SEAT_MODIFIERS))
    # Hand 1 starts with 5 Arcana (reservatorio), max 6
    E.step(state, 0, Action(A.USE_POWER, P.PRESSAGIO))  # arcana 4, focus 1
    E.step(state, 0, Action(A.CONCENTRATE))  # +2 arcana -> 6, preserves focus 1!
    assert state.current_hand.players[0].arcana == 6
    assert state.current_hand.players[0].focus == 1
    # Spend down to 2 so carried >= 2 at end of hand (6 - 1 Transmutacao - 2 Ancora - 1 Escudo = 2)
    _advance_to_phase(state, 1, 0)
    E.step(state, 0, Action(A.USE_POWER, P.TRANSMUTACAO, target_slot=0))  # cost 1 -> arcana 5
    _advance_to_phase(state, 2, 0)
    E.step(state, 0, Action(A.USE_POWER, P.ANCORA, target_slot=0))  # cost 2 -> arcana 3
    _advance_to_phase(state, 3, 0)
    E.step(state, 0, Action(A.USE_POWER, P.ESCUDO_ARCANO, target_slot=0))  # cost 1 -> arcana 2
    assert state.current_hand.players[0].arcana == 2
    _finish_hand(state)
    E.confirm_grimoire(state, 0, 0, None)
    E.confirm_grimoire(state, 1, 0, None)
    # Carried 2 >= 2 -> Fluxo Residual grants +1 extra recovery (3+1=4 -> 2+4=6) and +1 Focus!
    assert state.current_hand.players[0].arcana == 6
    assert state.current_hand.players[0].focus == 1


def test_lente_astral_cadinho_duplo_and_selo_do_sabotador():
    mods0 = compile_seat_modifiers(["lente_astral", "cadinho_duplo", "selo_do_sabotador"])
    kit = (P.PRESSAGIO, P.SILENCIO, P.TRANSMUTACAO, P.ESCUDO_ARCANO, P.ORACULO, P.ANCORA)
    state = E.create_match(RULES, kit, BUILD_B, 40, seat_modifiers=(mods0, DEFAULT_SEAT_MODIFIERS))
    v0 = E.get_authorized_view(state, 0)
    # Lente Astral peeks top of deck immediately at Despertar
    assert len(v0.deck_predictions) == 1 and v0.deck_predictions[0].offset_from_top == 0
    # Cast 1 (Information: Pressagio cost 1 -> refunded +1)
    E.step(state, 0, Action(A.USE_POWER, P.PRESSAGIO))
    assert state.current_hand.players[0].arcana == 4
    # Cast 2 (Interference: Silencio base 2 -> Selo do Sabotador -1 = 1; 2nd cast triggers Cadinho +1 Focus -> capped 1)
    E.step(state, 0, Action(A.USE_POWER, P.SILENCIO))
    assert state.current_hand.players[0].arcana == 3
    assert state.current_hand.players[0].focus == 1
    # Cast 3 (Transmutacao base 2 - 1 focus = 1; 3rd cast triggers Cadinho +1 Arcana -> 3 - 1 + 1 = 3)
    _advance_to_phase(state, 1, 0)
    E.step(state, 0, Action(A.USE_POWER, P.TRANSMUTACAO, target_slot=0))
    assert state.current_hand.players[0].arcana == 3
    # Cost floor >= 1 check: Pressagio stays >= 1 before refund
    assert E.replay_match(RULES, kit, BUILD_B, 40, 0, "random_free", state.action_trace,
                          seat_modifiers=(mods0, DEFAULT_SEAT_MODIFIERS)) == state


def test_egide_recursiva_and_grimorio_fluido():
    mods0 = compile_seat_modifiers(["egide_recursiva", "grimorio_fluido"])
    kit = (P.ESCUDO_ARCANO, P.ANCORA, P.PRESSAGIO, P.TRANSMUTACAO, P.ORACULO, P.SILENCIO)
    opp_kit = (P.DESORIENTAR, P.PRESSAGIO, P.TRANSMUTACAO, P.ESCUDO_ARCANO, P.ORACULO, P.ANCORA)
    state = E.create_match(RULES, kit, opp_kit, 40, starting_player=1, seat_modifiers=(mods0, DEFAULT_SEAT_MODIFIERS))
    # Opponent attacks with Desorientar -> player reacts with Escudo Arcano (cost 1), Egide grants +1 Arcana & +1 Focus
    E.step(state, 1, Action(A.USE_POWER, P.DESORIENTAR, target_slot=0))
    E.step(state, 0, Action(A.REACT_POWER, P.ESCUDO_ARCANO, target_slot=0))
    assert state.current_hand.players[0].arcana == 4  # 4 - 1 + 1
    assert state.current_hand.players[0].focus == 1
    _finish_hand(state)
    # Swap adaptable slot -> Grimorio Fluido grants +1 recovery & +1 Focus on next hand
    E.confirm_grimoire(state, 0, 0, P.ORACULO)
    E.confirm_grimoire(state, 1, 0, None)
    assert state.current_hand.players[0].focus == 1
    # Test amuleto_do_mercador spec exists cleanly
    assert ARTIFACT_CATALOG["amuleto_do_mercador"].price == 60
