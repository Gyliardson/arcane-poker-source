"""Full-duel episodes over the same engine used by Chronicles and Expeditions."""

from dataclasses import dataclass, replace
import random
from typing import Protocol

import numpy as np

from arcane_poker.config.balance import PowerId
from arcane_poker.engine.actions import Action
from arcane_poker.lab.engine import LabAuthorizedView, LabMatchEngine
from arcane_poker.lab.policies import choose_grimoire_reserve, get_lab_policy
from arcane_poker.lab.power_catalog import GRIMOIRE_CONDITION
from arcane_poker.lab.variants import resolve_power_condition
from arcane_poker.ml.strategic_encoding import (
    ACTIONS, ACTION_INDICES, Adaptation, Decision, DuelDossier, action_mask, encode_observation, legal_decisions,
)
from arcane_poker.progression.encounter_conditions import with_encounter_condition
from arcane_poker.progression.modifiers import DEFAULT_SEAT_MODIFIERS, SeatBuildModifiers
from arcane_poker.progression.opponents import get_journey_opponent_policy


def strategic_rules(precise_transmutation: bool = True):
    return replace(resolve_power_condition(GRIMOIRE_CONDITION),
                   transmutacao_precisa_scry_pilot=precise_transmutation)


@dataclass(frozen=True)
class DuelSeat:
    formation: tuple[PowerId, ...]
    modifiers: SeatBuildModifiers = DEFAULT_SEAT_MODIFIERS
    scouted_powers: tuple[PowerId, ...] = ()
    style: str | None = None
    public_archetype: str | None = None


@dataclass(frozen=True)
class DuelSetup:
    seats: tuple[DuelSeat, DuelSeat]
    encounter: str | None = None
    precise_transmutation: bool = True

    def dossier(self, seat: int) -> DuelDossier:
        own, opponent = self.seats[seat], self.seats[1 - seat]
        return DuelDossier(
            own_style=own.style,
            encounter=self.encounter,
            own_power_upgrades=tuple(upgrade for _, upgrade in own.modifiers.power_upgrades),
            own_build_upgrades=own.modifiers.build_upgrades,
            known_opponent_upgrades=tuple(upgrade for power, upgrade in opponent.modifiers.power_upgrades
                                          if PowerId(power) in opponent.scouted_powers),
            opponent_guardian=opponent.modifiers.guardian_ability,
            opponent_archetype=opponent.public_archetype,
        )


class StrategicPolicy(Protocol):
    def choose(self, view: LabAuthorizedView, dossier: DuelDossier, rng: random.Random,
               deterministic: bool) -> Decision: ...


@dataclass(frozen=True)
class Baseline:
    kind: str = "strategic"
    style: str | None = None
    competence: str | None = None

    def choose(self, view: LabAuthorizedView, dossier: DuelDossier, rng: random.Random,
               deterministic: bool) -> Decision:
        if self.kind == "styled":
            policy = get_journey_opponent_policy(self.style or dossier.own_style, self.competence)
        elif self.kind == "strategic" and self.competence is not None:
            policy = get_journey_opponent_policy(None, self.competence)
        else:
            policy = get_lab_policy(self.kind)
        if view.awaiting_next_hand:
            power = choose_grimoire_reserve(view, policy, rng)
            return next(choice for choice in Adaptation if choice.reserve(view) == power)
        return policy.select_action(view, rng, deterministic=deterministic)


class StrategicDuelEnv:
    """One learner seat. Opponent and forced decisions advance before the next observation."""

    def __init__(
        self,
        setup: DuelSetup,
        *,
        seed: int,
        learner: int,
        opponent: StrategicPolicy,
        starting_player: int = 0,
        opponent_seed: int | None = None,
        deterministic_opponent: bool = False,
    ) -> None:
        if learner not in (0, 1) or starting_player not in (0, 1):
            raise ValueError("Seats must be 0 or 1.")
        self.learner = learner
        self.opponent = opponent
        self.deterministic_opponent = deterministic_opponent
        self.opponent_rng = random.Random(seed ^ 0xA1B2C3 if opponent_seed is None else opponent_seed)
        self.dossiers = (setup.dossier(0), setup.dossier(1))
        self.state = LabMatchEngine.create_match(
            strategic_rules(setup.precise_transmutation),
            setup.seats[0].formation, setup.seats[1].formation, seed, starting_player,
            p0_initial_scouted_powers=setup.seats[0].scouted_powers,
            p1_initial_scouted_powers=setup.seats[1].scouted_powers,
            seat_modifiers=tuple(with_encounter_condition(seat.modifiers, setup.encounter) for seat in setup.seats),
        )
        self.view: LabAuthorizedView | None = None
        self._advance()

    def _opponent_choice(self, view: LabAuthorizedView) -> Decision:
        decision = self.opponent.choose(
            view, self.dossiers[view.viewer_id], self.opponent_rng, self.deterministic_opponent,
        )
        if decision not in legal_decisions(view):
            raise ValueError(f"Opponent selected illegal decision: {decision!r}")
        return decision

    def _adapt(self, views: tuple[LabAuthorizedView, LabAuthorizedView], choice: Adaptation) -> None:
        rival = 1 - self.learner
        other = self._opponent_choice(views[rival])
        assert isinstance(other, Adaptation)
        hand_number = self.state.hand_number
        LabMatchEngine.confirm_grimoire(self.state, rival, hand_number, other.reserve(views[rival]))
        LabMatchEngine.confirm_grimoire(self.state, self.learner, hand_number, choice.reserve(views[self.learner]))

    def _advance(self) -> None:
        self.view = None
        while not self.state.is_finished:
            if self.state.awaiting_next_hand:
                self.view = LabMatchEngine.get_authorized_view(self.state, self.learner)
                return
            actor, _ = LabMatchEngine.get_decision_context(self.state)
            assert actor is not None
            view = LabMatchEngine.get_authorized_view(self.state, actor)
            if actor == self.learner and len(view.legal_actions) > 1:
                self.view = view
                return
            action = view.legal_actions[0] if len(view.legal_actions) == 1 else self._opponent_choice(view)
            assert isinstance(action, Action)
            LabMatchEngine.step(self.state, actor, action)

    def observe(self) -> tuple[np.ndarray, np.ndarray]:
        if self.view is None:
            raise ValueError("The duel has ended.")
        return encode_observation(self.view, self.dossiers[self.learner]), action_mask(self.view)

    def step(self, index: int) -> tuple[float, bool]:
        view = self.view
        if view is None:
            raise ValueError("The duel has ended.")
        if not 0 <= index < len(ACTIONS) or ACTIONS[index] not in legal_decisions(view):
            raise ValueError(f"Illegal strategic action index: {index}")
        action = ACTIONS[index]
        if isinstance(action, Adaptation):
            rival_view = LabMatchEngine.get_authorized_view(self.state, 1 - self.learner)
            views = (view, rival_view) if self.learner == 0 else (rival_view, view)
            self._adapt(views, action)
        else:
            LabMatchEngine.step(self.state, self.learner, action)
        self._advance()
        if not self.state.is_finished:
            return 0.0, False
        return (0.0 if self.state.winner == -1 else 1.0 if self.state.winner == self.learner else -1.0), True

    def select_index(self, policy: StrategicPolicy, rng: random.Random, deterministic: bool) -> int:
        if self.view is None:
            raise ValueError("The duel has ended.")
        return ACTION_INDICES[policy.choose(self.view, self.dossiers[self.learner], rng, deterministic)]
