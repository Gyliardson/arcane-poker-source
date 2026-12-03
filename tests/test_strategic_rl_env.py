import copy
import random
from dataclasses import replace

import numpy as np
import pytest

from arcane_poker.config.balance import PowerId as P
from arcane_poker.engine.actions import Action, ActionType as A, DecisionType
from arcane_poker.lab.engine import LabMatchEngine
from arcane_poker.lab.grimoire_builds import BUILDS
from arcane_poker.ml.strategic_encoding import (
    ACTIONS, ACTION_INDICES, OBS_DIM, POWERS, Adaptation, action_mask, encode_observation, legal_decisions,
)
from arcane_poker.ml.strategic_env import Baseline, DuelSeat, DuelSetup, StrategicDuelEnv, strategic_rules
from arcane_poker.ml.strategic_scenarios import sample_setup
from arcane_poker.progression.modifiers import compile_seat_modifiers


def test_strategic_mask_is_stable_under_hidden_card_and_formation_changes():
    # Force Transposition at its first playable phase, with a sealed rival slot
    # and hidden private discards still outside the viewer's information.
    own = (P.TRANSPOSICAO_ARCANA, P.ESPELHO, P.DISSIPACAO, P.ECO_DO_PASSADO, P.REESCREVER_DESTINO, P.ANCORA)
    other = BUILDS["economica"][1]
    state = LabMatchEngine.create_match(strategic_rules(), own, other, 882)
    for _ in range(4):
        actor, _ = LabMatchEngine.get_decision_context(state)
        LabMatchEngine.step(state, actor, Action(A.PASS))
    actor, _ = LabMatchEngine.get_decision_context(state)
    assert actor == 0
    base = LabMatchEngine.get_authorized_view(state, 0)
    assert any(a.power_id == P.TRANSPOSICAO_ARCANA for a in base.legal_actions)
    alternative = copy.deepcopy(state)
    hand = alternative.current_hand
    hand.players[1].hand[0], hand.deck[-1] = hand.deck[-1], hand.players[1].hand[0]
    hand.deck[-2], hand.deck[-3] = hand.deck[-3], hand.deck[-2]
    grimoire = alternative.grimoires[1]
    grimoire.formation = (*grimoire.formation[:4], *reversed(grimoire.formation[4:]))
    alternative.match_seed += 438
    alternative.assert_invariants()
    changed = LabMatchEngine.get_authorized_view(alternative, 0)
    assert np.array_equal(encode_observation(base), encode_observation(changed))
    assert np.array_equal(action_mask(base), action_mask(changed))
    reordered = replace(base, legal_actions=tuple(reversed(base.legal_actions)))
    assert np.array_equal(action_mask(base), action_mask(reordered))
    assert np.array_equal(encode_observation(base), encode_observation(reordered))
    hidden_upgrade = compile_seat_modifiers(power_upgrades={P.TRANSMUTACAO.value: "transmutacao_precisa"})
    original_setup = DuelSetup((DuelSeat(own), DuelSeat(other)))
    hidden_setup = DuelSetup((DuelSeat(own), DuelSeat(other, hidden_upgrade)))
    assert original_setup.dossier(0) == hidden_setup.dossier(0)


def test_precise_transmutation_choice_is_private_and_bijectively_encoded():
    formation = (P.TRANSMUTACAO, P.PRESSAGIO, P.ANCORA, P.ESPELHO, P.ORACULO, P.CATALISADOR)
    mods = compile_seat_modifiers(power_upgrades={P.TRANSMUTACAO.value: "transmutacao_precisa"})
    state = LabMatchEngine.create_match(strategic_rules(), formation, formation, 881, seat_modifiers=(mods, mods))
    action = Action(A.USE_POWER, P.TRANSMUTACAO, target_slot=0)
    while action not in LabMatchEngine.get_legal_actions(state, 0):
        actor, _ = LabMatchEngine.get_decision_context(state)
        LabMatchEngine.step(state, actor, Action(A.PASS))
    LabMatchEngine.step(state, 0, action)
    owner, rival = (LabMatchEngine.get_authorized_view(state, i) for i in (0, 1))
    assert owner.decision_type == DecisionType.TRANSMUTACAO_SCRY
    assert owner.pending_choice_cards
    assert rival.pending_choice_cards is None
    changed = copy.deepcopy(state)
    hand = changed.current_hand
    hand.deck[0], hand.deck[-1] = hand.deck[-1], hand.deck[0]
    hand.pending_choice.cards = (hand.deck[0],)
    rival_changed = LabMatchEngine.get_authorized_view(changed, 1)
    assert np.array_equal(encode_observation(rival), encode_observation(rival_changed))
    assert np.array_equal(action_mask(rival), action_mask(rival_changed))
    assert np.flatnonzero(action_mask(owner)).tolist() == [
        ACTION_INDICES[Action(A.CHOOSE_TRANSMUTACAO_SCRY, secondary_index=choice)] for choice in range(2)
    ]


def test_strategic_duel_full_episode_reward_and_seat_private_adaptation():
    formation = BUILDS["hibrida"][1]
    setup = DuelSetup((DuelSeat(formation), DuelSeat(formation)), "reserve_echo")
    adaptation_views = []

    class SwappingBaseline(Baseline):
        def choose(self, view, dossier, rng, deterministic):
            if view.awaiting_next_hand:
                assert not view.grimoire["confirmed"]
                assert not view.legal_actions
                adaptation_views.append(view.grimoire["formation"])
                return Adaptation.FIRST_RESERVE if view.grimoire["can_swap"] else Adaptation.KEEP
            return super().choose(view, dossier, rng, deterministic)

    env = StrategicDuelEnv(setup, seed=220, learner=0, opponent=SwappingBaseline("passive"))
    mask = env.observe()[1]
    with pytest.raises(ValueError, match="Illegal strategic action"):
        env.step(int(np.flatnonzero(~mask)[0]))
    swapped = 0
    for _ in range(180):
        if env.view.awaiting_next_hand:
            choice = Adaptation.SECOND_RESERVE
            swapped += 1
        else:
            choice = Action(A.PASS)
        reward, done = env.step(ACTION_INDICES[choice])
        if done:
            break
        assert reward == 0
    assert done and env.view is None and swapped == len(adaptation_views) >= 2
    expected_reward = {0: 1, 1: -1, -1: 0}[env.state.winner]
    assert reward == expected_reward
    assert any(row["arcana_carried"] for row in env.state.hand_telemetry_records if row["hand_number"] > 0)
    env.state.assert_invariants()


def test_legal_masks_cover_all_catalog_casts_in_seeded_diverse_duels():
    # Give Eco a deterministic eligible discard before sampling the rest.
    formation = (P.TRANSMUTACAO, P.ECO_DO_PASSADO, P.PRESSAGIO, P.ANCORA, P.ORACULO, P.CATALISADOR)
    state = LabMatchEngine.create_match(strategic_rules(), formation, formation, 309)
    cast = Action(A.USE_POWER, P.TRANSMUTACAO, target_slot=0)
    while cast not in LabMatchEngine.get_legal_actions(state, 0):
        actor, _ = LabMatchEngine.get_decision_context(state)
        LabMatchEngine.step(state, actor, Action(A.PASS))
    LabMatchEngine.step(state, 0, cast)
    eco = Action(A.USE_POWER, P.ECO_DO_PASSADO, target_slot=0, secondary_index=0)
    while eco not in LabMatchEngine.get_legal_actions(state, 0):
        actor, _ = LabMatchEngine.get_decision_context(state)
        assert state.hand_number == 0
        LabMatchEngine.step(state, actor, Action(A.PASS))
    assert action_mask(LabMatchEngine.get_authorized_view(state, 0))[ACTION_INDICES[eco]]
    LabMatchEngine.step(state, 0, eco)
    state.assert_invariants()
    powers = {P.ECO_DO_PASSADO}
    choices = set()
    for index in range(36):
        seed = 100_400 + index
        setup = sample_setup(seed, "train", index)
        policy = Baseline("random")
        rng = random.Random(seed)
        env = StrategicDuelEnv(setup, seed=seed, learner=index % 2, opponent=policy)
        while env.view is not None:
            obs, mask = env.observe()
            decisions = legal_decisions(env.view)
            assert obs.shape == (OBS_DIM,) and np.isfinite(obs).all()
            assert set(decisions) == {ACTIONS[i] for i in np.flatnonzero(mask)}
            powers.update(a.power_id for a in decisions if isinstance(a, Action) and a.type == A.USE_POWER)
            choices.update(a.type for a in decisions if isinstance(a, Action))
            env.step(env.select_index(policy, rng, False))
        assert 3 <= len(env.state.hand_history) <= 8
    assert powers == set(POWERS)
    assert {A.CHOOSE_ESCOLHA_ARCANA, A.CHOOSE_ORACULO_ORDER, A.CHOOSE_INVESTIDA, A.REACT_POWER} <= choices
