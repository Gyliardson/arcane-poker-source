"""Physical Transposição, authorized target masks and defensive choices."""

from copy import deepcopy
from dataclasses import replace

import pytest

from arcane_poker.api.events import serialize_authorized_step_events
from arcane_poker.config.balance import PowerId as P
from arcane_poker.engine.actions import Action, ActionType as A
from arcane_poker.engine.cards import Card, Suit
from arcane_poker.lab.engine import Catalyst, LabMatchEngine as E
from arcane_poker.lab.power_catalog import GRIMOIRE_CONDITION, power_ids
from arcane_poker.lab.variants import resolve_power_condition


RULES = resolve_power_condition(GRIMOIRE_CONDITION)
KIT = (P.TRANSPOSICAO_ARCANA, P.MARCA_DO_DESTINO, P.PRESSAGIO, P.ESPELHO, P.ANCORA, P.ESCUDO_ARCANO)
WARD = (P.ESCUDO_ARCANO, P.ANCORA, P.TRANSMUTACAO, P.DISSIPACAO, P.ORACULO, P.OLHO_ARCANO)
PASS = Action(A.PASS)
DECLINE = Action(A.REACT_PASS)


def starting_state(rules=RULES, seat=0):
    kits = (KIT, WARD) if seat == 0 else (WARD, KIT)
    state = E.create_match(rules, *kits, 40, seat)
    while state.current_hand.phase_index < 2:
        actor, _ = E.get_decision_context(state)
        E.step(state, actor, PASS)
    return state


def wanted_card(state):
    h = state.current_hand
    current = h.community[0]
    return next(Card(current.rank, suit) for suit in Suit if Card(current.rank, suit) not in h.community)


def put(state, wanted, destination, slot):
    h = state.current_hand
    zones = [h.deck, h.community, h.public_discard]
    for player in h.players:
        zones.extend([player.hand, player.discarded_private])
    origin = next(zone for zone in zones if wanted in zone)
    index = origin.index(wanted)
    origin[index], destination[slot] = destination[slot], origin[index]


def cast(wanted):
    return Action(A.USE_POWER, P.TRANSPOSICAO_ARCANA, target_slot=0, secondary_index=int(wanted.suit))


@pytest.mark.parametrize('seat', [0, 1])
@pytest.mark.parametrize('zone', ['deck', 'own', 'rival'])
def test_physical_swaps_keep_slots_predictions_and_rank(zone, seat):
    state = starting_state(seat=seat)
    h = state.current_hand
    wanted = wanted_card(state)
    old = h.community[0]
    me, rival = h.players[seat], h.players[1 - seat]
    destination = {'deck': h.deck, 'own': me.hand, 'rival': rival.hand}[zone]
    put(state, wanted, destination, 0)
    if zone == 'own':
        me.shielded_slots.add(0)
        rival.known_opponent_slots[0] = wanted
    if zone == 'rival':
        me.marked_opponent_slot = 0
    cursor = h.deck_cursor
    for player in h.players:
        player.known_deck_positions.update({cursor: h.deck[0], cursor + 1: h.deck[1]})
    unchanged_prediction = h.deck[1]
    me.focus = 1
    me.catalyst = Catalyst()
    events = []
    E.step(state, seat, cast(wanted), events, seat)
    assert me.arcana == 1 and me.focus == 1 and me.catalyst.charges == 2
    E.step(state, 1 - seat, DECLINE, events, seat)
    assert h.community[0] == wanted and destination[0] == old and h.deck_cursor == cursor
    assert h.community[0].rank == old.rank and h.community[0].suit != old.suit
    assert h.players[seat].known_deck_positions[cursor] == h.deck[0]
    assert h.players[seat].known_deck_positions[cursor + 1] == unchanged_prediction
    if zone == 'own':
        assert not me.shielded_slots and rival.known_opponent_slots[0] == old
    if zone == 'rival':
        assert me.marked_opponent_slot is None and me.known_opponent_slots[0] == old
    assert events[-1]['old_card']['id'] == old.id and events[-1]['new_card']['id'] == wanted.id
    assert 'transposition_origin' not in events[-1]['snapshot']
    state.assert_invariants()


@pytest.mark.parametrize('defense', [P.ANCORA, P.ESCUDO_ARCANO])
def test_both_defenses_single_payment_and_private_slots(defense):
    state = starting_state()
    h = state.current_hand
    wanted = wanted_card(state)
    put(state, wanted, h.players[1].hand, 1)
    events = []
    E.step(state, 0, cast(wanted), events, 0)
    assert events[0]['snapshot']['pending_reaction']['allowed_reaction_power'] is None
    assert events[0]['requested_suit'] == wanted.suit.code
    offered = [act for act in E.get_legal_actions(state, 1) if act.type == A.REACT_POWER]
    assert {(act.power_id, act.target_slot) for act in offered} == {(P.ANCORA, 0), (P.ESCUDO_ARCANO, 1)}
    E.step(state, 1, next(act for act in offered if act.power_id == defense), events, 0)
    assert h.players[1].arcana == 4 - (2 if defense == P.ANCORA else 1)
    assert h.players[0].arcana == 1 and h.players[1].hand[1] == wanted
    assert P.TRANSPOSICAO_ARCANA in h.players[0].used_powers
    assert events[1]['blocked_effective_power_id'] == P.TRANSPOSICAO_ARCANA.value


def test_hidden_failures_indistinguishable_from_attacker_and_public_discard_excluded():
    state = starting_state()
    h = state.current_hand
    wanted = wanted_card(state)
    h.players[1].discarded_private.append(h.deck.pop())
    h.players[1].shielded_slots.add(0)
    put(state, wanted, h.players[1].hand, 0)
    discarded = deepcopy(state)
    put(discarded, wanted, discarded.current_hand.players[1].discarded_private, 0)
    assert E.get_legal_actions(state, 0) == E.get_legal_actions(discarded, 0)
    for match in (state, discarded):
        sink = []
        E.step(match, 0, cast(wanted), sink, 0)
        E.step(match, 1, DECLINE, sink, 0)
        response = (serialize_authorized_step_events(sink), E.get_authorized_view(match, 0).to_dict())
        if match is state:
            baseline = response
        else:
            assert response == baseline
    excluded = starting_state()
    discarded_card = wanted_card(excluded)
    excluded.current_hand.public_discard.append(excluded.current_hand.deck.pop())
    put(excluded, discarded_card, excluded.current_hand.public_discard, 0)
    assert cast(discarded_card) not in E.get_legal_actions(excluded, 0)


def test_opening_or_previous_catalog_never_offers_transposition_and_replay_keeps_it():
    assert len(power_ids('grimorio-efeitos')) == 17 and len(power_ids(GRIMOIRE_CONDITION)) == 18
    state = starting_state()
    act = next(act for act in E.get_legal_actions(state, 0) if act.power_id == P.TRANSPOSICAO_ARCANA)
    E.step(state, 0, act)
    E.step(state, 1, DECLINE)
    restored = E.replay_match(RULES, KIT, WARD, 40, 0, 'random_free', state.action_trace)
    assert restored == state
    for profile in (RULES, replace(RULES, sealed_reveal_phase_index=4)):
        opening = E.create_match(profile, KIT, WARD, 40)
        assert all(act.power_id != P.TRANSPOSICAO_ARCANA for act in E.get_legal_actions(opening, 0))


def test_announcement_and_declined_resolution_hide_private_defense_offer():
    in_deck = starting_state()
    wanted = wanted_card(in_deck)
    put(in_deck, wanted, in_deck.current_hand.deck, 1)
    in_private = deepcopy(in_deck)
    put(in_private, wanted, in_private.current_hand.players[1].hand, 0)
    views = []
    for state, offers in ((in_deck, 1), (in_private, 2)):
        sink = []
        E.step(state, 0, cast(wanted), sink, 0)
        assert sum(action.type == A.REACT_POWER for action in E.get_legal_actions(state, 1)) == offers
        E.step(state, 1, DECLINE, sink, 0)
        views.append(serialize_authorized_step_events(sink))
    assert views[0] == views[1]


def test_sealed_and_discard_locations_private_while_authorized_discard_is_excluded():
    rules = replace(RULES, sealed_reveal_phase_index=4)
    state = starting_state(rules)
    wanted = wanted_card(state)
    h = state.current_hand
    put(state, wanted, h.players[1].hand, 2)
    assert cast(wanted) in E.get_legal_actions(state, 0)
    E.step(state, 0, cast(wanted))
    assert all(action.power_id != P.ESCUDO_ARCANO for action in E.get_legal_actions(state, 1))
    E.step(state, 1, DECLINE)
    assert h.players[1].hand[2] == wanted and h.telemetry[0].transposition_result == 'failed'

    known = starting_state()
    h = known.current_hand
    wanted = wanted_card(known)
    h.players[1].discarded_private.append(h.deck.pop())
    put(known, wanted, h.players[1].discarded_private, 0)
    assert cast(wanted) in E.get_legal_actions(known, 0)
    h.players[0].known_opponent_discards.add(wanted)
    assert cast(wanted) not in E.get_legal_actions(known, 0)
    h.players[0].known_opponent_discards.clear()
    put(known, wanted, h.community, 1)
    assert cast(wanted) not in E.get_legal_actions(known, 0)
