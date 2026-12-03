"""Tests for Checkpoint 04: Branching Power Upgrades (all 18 powers) and Build Capacity Upgrades."""

from arcane_poker.config.balance import PowerId as P
from arcane_poker.engine.actions import Action, ActionType as A
from arcane_poker.engine.cards import Card, Suit
from arcane_poker.lab.engine import LabMatchEngine as E
from arcane_poker.lab.grimoire_builds import BUILDS
from arcane_poker.lab.power_catalog import GRIMOIRE_CONDITION
from arcane_poker.lab.variants import resolve_power_condition
from arcane_poker.progression.modifiers import DEFAULT_SEAT_MODIFIERS, compile_seat_modifiers
from arcane_poker.progression.upgrades import (
    BUILD_UPGRADE_CATALOG,
    POWER_UPGRADE_CATALOG,
    get_power_upgrade_options,
)

RULES = resolve_power_condition(GRIMOIRE_CONDITION)
PASS = Action(A.PASS)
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


def test_upgrade_catalog_coverage_and_branching_paths():
    assert len(POWER_UPGRADE_CATALOG) == 18
    assert len(BUILD_UPGRADE_CATALOG) == 4
    branching = [pid for pid, specs in POWER_UPGRADE_CATALOG.items() if len(specs) == 2]
    assert len(branching) == 6
    assert len(get_power_upgrade_options("investida_arcana")) == 2


def test_build_capacity_upgrades_foco_duplo_and_iniciativa():
    mods0 = compile_seat_modifiers(
        build_upgrades=["capacidade_arcana_plus", "recuperacao_arcana_plus", "foco_duplo", "iniciativa_arcana"]
    )
    kit = (P.PRESSAGIO, P.TRANSMUTACAO, P.ESCUDO_ARCANO, P.ANCORA, P.ORACULO, P.SILENCIO)
    state = E.create_match(RULES, kit, BUILD_B, 40, seat_modifiers=(mods0, DEFAULT_SEAT_MODIFIERS))
    h = state.current_hand
    assert E.get_authorized_view(state, 0).my_max_arcana == 6
    assert h.players[0].focus == 1  # iniciativa_arcana on hand 1
    E.step(state, 0, Action(A.USE_POWER, P.PRESSAGIO))  # focus 1 -> 2 (foco_duplo!)
    assert h.players[0].focus == 2
    E.step(state, 0, Action(A.USE_POWER, P.TRANSMUTACAO, target_slot=0))  # spends 1 focus -> 1 remaining
    assert h.players[0].focus == 1
    assert h.players[0].arcana == 2
    _finish_hand(state)
    E.confirm_grimoire(state, 0, 0, None)
    E.confirm_grimoire(state, 1, 0, None)
    # Carried 2 + (base 3 + 1 recuperacao_arcana_plus) = 6
    assert state.current_hand.players[0].arcana == 6


def test_branching_flagship_upgrades_paths():
    # Path A vs B for Investida, Catalisador, Transmutacao, Escolha, Reescrever, Pacto
    mods_a = compile_seat_modifiers(
        power_upgrades={
            "investida_arcana": "investida_fluida",
            "catalisador": "catalisador_triplo",
            "transmutacao": "transmutacao_precisa",
            "escolha_arcana": "escolha_economica",
            "reescrever_destino": "reescrita_ancorada",
            "pacto_arcano": "pacto_generoso",
        }
    )
    kit = (P.INVESTIDA_ARCANA, P.CATALISADOR, P.TRANSMUTACAO, P.PACTO_ARCANO, P.ESCOLHA_ARCANA, P.REESCREVER_DESTINO)
    state = E.create_match(RULES, kit, BUILD_B, 40, seat_modifiers=(mods_a, DEFAULT_SEAT_MODIFIERS))
    h = state.current_hand
    # Catalisador Triplo -> 3 charges
    E.step(state, 0, Action(A.USE_POWER, P.CATALISADOR))
    assert h.players[0].catalyst.charges == 3
    _advance_to_phase(state, 1, 0)
    # Investida Fluida in Revelacao costs 1 (instead of 2)
    E.step(state, 0, Action(A.USE_POWER, P.INVESTIDA_ARCANA, target_slot=0))
    assert h.players[0].arcana == 2  # 4 - 1 (Catalisador) - 1 (Investida Fluida)
    E.step(state, 0, Action(A.CHOOSE_INVESTIDA, secondary_index=0))
    # Transmutacao Precisa peeks new deck top
    _advance_to_phase(state, 2, 0)
    E.step(state, 0, Action(A.USE_POWER, P.TRANSMUTACAO, target_slot=0))
    assert h.deck_cursor in h.players[0].known_deck_positions

    # Path B + Reescrita Ancorada + Pacto Generoso
    mods_b = compile_seat_modifiers(
        power_upgrades={
            "investida_arcana": "investida_focada",
            "catalisador": "catalisador_flexivel",
            "transmutacao": "transmutacao_eficiente",
            "escolha_arcana": "escolha_clarividente",
            "reescrever_destino": "reescrita_ancorada",
            "pacto_arcano": "pacto_generoso",
        }
    )
    state_b = E.create_match(RULES, kit, BUILD_B, 40, seat_modifiers=(mods_b, DEFAULT_SEAT_MODIFIERS))
    hb = state_b.current_hand
    # Pacto Generoso: sacrifices slot 0 and schedules +3 credit at Revelacao
    E.step(state_b, 0, Action(A.USE_POWER, P.PACTO_ARCANO, target_slot=0))
    assert hb.players[0].pact_credit == 3
    _advance_to_phase(state_b, 1, 0)
    assert hb.players[0].arcana == 5  # 4 - 1 = 3 -> +3 capped at 5
    # Catalisador Flexivel usable in Revelacao (phase 1)
    E.step(state_b, 0, Action(A.USE_POWER, P.CATALISADOR))
    assert hb.players[0].catalyst.charges == 2
    assert E.replay_match(RULES, kit, BUILD_B, 40, 0, "random_free", state_b.action_trace,
                          seat_modifiers=(mods_b, DEFAULT_SEAT_MODIFIERS)).equipped_powers == state_b.equipped_powers

    # Pacto Amplo usable at full Arcana + Investida Focada + Escolha Clarividente + Reescrita Ancorada
    kit_c = (P.PACTO_ARCANO, P.INVESTIDA_ARCANA, P.REESCREVER_DESTINO, P.ESCOLHA_ARCANA, P.CATALISADOR, P.TRANSMUTACAO)
    mods_c = compile_seat_modifiers(
        power_upgrades={
            "pacto_arcano": "pacto_amplo",
            "investida_arcana": "investida_focada",
            "escolha_arcana": "escolha_clarividente",
            "reescrever_destino": "reescrita_ancorada",
        },
        build_upgrades=["foco_duplo"],
    )
    state_c = E.create_match(RULES, kit_c, BUILD_B, 40, seat_modifiers=(mods_c, DEFAULT_SEAT_MODIFIERS))
    hc = state_c.current_hand
    hc.players[0].arcana = 5
    E.step(state_c, 0, Action(A.USE_POWER, P.PACTO_ARCANO, target_slot=0))
    assert hc.players[0].focus == 1
    _advance_to_phase(state_c, 1, 0)
    E.step(state_c, 0, Action(A.USE_POWER, P.INVESTIDA_ARCANA, target_slot=0))
    E.step(state_c, 0, Action(A.CHOOSE_INVESTIDA, secondary_index=0))
    assert hc.players[0].focus == 2  # investida_focada +1 Focus!
    _advance_to_phase(state_c, 2, 0)
    E.step(state_c, 0, Action(A.USE_POWER, P.REESCREVER_DESTINO, target_slot=0))
    E.step(state_c, 1, Action(A.REACT_PASS))
    assert 0 in hc.anchored_community_slots  # reescrita_ancorada!


def test_remaining_power_upgrades_and_transposicao_maestral():
    mods = compile_seat_modifiers(
        power_upgrades={
            "pressagio": "pressagio_profundo",
            "olho_arcano": "olho_penetrante",
            "oraculo": "oraculo_eficiente",
            "eco_do_passado": "eco_economico",
            "escudo_arcano": "escudo_reflexivo",
            "ancora": "ancora_eficiente",
            "desorientar": "desorientar_eficiente",
            "silencio": "silencio_preciso",
            "espelho": "espelho_adaptado",
            "marca_do_destino": "marca_lucrativa",
            "dissipacao": "dissipacao_eficiente",
            "transposicao_arcana": "transposicao_maestral",
        },
        build_upgrades=["foco_duplo"],
    )
    kit = (P.PRESSAGIO, P.ESCUDO_ARCANO, P.TRANSPOSICAO_ARCANA, P.SILENCIO, P.ORACULO, P.OLHO_ARCANO)
    state = E.create_match(RULES, kit, BUILD_B, 40, seat_modifiers=(mods, DEFAULT_SEAT_MODIFIERS))
    h = state.current_hand
    # Pressagio Profundo peeks top 2
    E.step(state, 0, Action(A.USE_POWER, P.PRESSAGIO))
    assert len(E.get_authorized_view(state, 0).deck_predictions) == 2
    # Silencio Preciso grants +1 Focus and +1 Arcana refund when opp >= 3 Arcana
    E.step(state, 0, Action(A.USE_POWER, P.SILENCIO))  # cost 2 -> 3 - 2 + 1 refund = 2, focus 1 -> 2
    assert h.players[0].arcana == 2
    assert h.players[0].focus == 2
    # Advance to Convergencia (phase 2): Transposicao Maestral takes Focus discount (3 -> 2)!
    _advance_to_phase(state, 2, 0)
    comm0 = h.community[0]
    other_suit = next(s for s in Suit if s != comm0.suit and Card(comm0.rank, s) in h.deck)
    E.step(state, 0, Action(A.USE_POWER, P.TRANSPOSICAO_ARCANA, target_slot=0, secondary_index=int(other_suit)))
    if E.get_decision_context(state)[1].value == "reaction":
        E.step(state, 1, Action(A.REACT_PASS))
    assert h.players[0].arcana == 0  # 2 - (3 - 1 focus) = 0
    assert h.players[0].transposition_uses_this_hand == 1
    assert E.replay_match(RULES, kit, BUILD_B, 40, 0, "random_free", state.action_trace,
                          seat_modifiers=(mods, DEFAULT_SEAT_MODIFIERS)) == state
