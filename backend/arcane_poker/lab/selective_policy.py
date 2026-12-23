"""Grounded evaluation with narrow continuations based on authorized evidence."""

from dataclasses import dataclass, replace

from arcane_poker.config.balance import PowerId as P
from arcane_poker.engine.actions import Action, ActionType
from arcane_poker.engine.actions import DecisionType as D
from arcane_poker.lab.power_catalog import CATALISADOR, DISSIPACAO
from arcane_poker.lab.round2_policy import (
    DECK_USERS,
    DIRECT_CARD_POWERS,
    PlannedDecision,
    PlanningOpponent,
    WeightedBehavior,
)

PREVENTION = frozenset({P.SILENCIO, P.ANCORA, P.ESCUDO_ARCANO})
KNOWN_DRAW = DECK_USERS & {P.TRANSMUTACAO, P.REESCREVER_DESTINO, P.DESORIENTAR}


@dataclass(frozen=True)
class SelectiveBudget:
    depth: int
    prevent_loss: bool


SELECTIVE_BUDGETS = {
    "iniciante": SelectiveBudget(0, False),
    "tatico": SelectiveBudget(1, True),
    "veterano": SelectiveBudget(2, True),
    "especialista": SelectiveBudget(2, True),
}


class SelectiveOpponent(PlanningOpponent):
    policy_id = "lab_selective"
    display_name = "Rival experimental · planejamento seletivo"

    def __init__(self, level, preferences=None, *, distinct: bool | None = None):
        super().__init__(level, preferences, plan=False, distinct=preferences is not None if distinct is None else distinct)
        self.selective_budget = SELECTIVE_BUDGETS[level]

    def decision(self, view, rng):
        return SelectiveDecision(view, self.profile, self.preferences, rng, self.selective_budget)

    def reserve_behavior(self, view):
        return ReserveBehavior(view)


class ReserveBehavior(WeightedBehavior):
    def tendency(self, powers, known):
        # Scouting a spell in one school does not establish a threat from
        # another. Actual public casts retain their recent-history weight.
        return super().tendency(powers, known & powers)


class SelectiveDecision(PlannedDecision):
    def __init__(self, view, profile, personality, rng, selective):
        super().__init__(view, profile, personality, rng, plan=False)
        self.selective = selective
        self.deep_counterplay = selective.prevent_loss

    def _after_reply(self, values):
        if self.view.decision_type != D.NORMAL or not self.selective.prevent_loss:
            return values
        # Keep the grounded scores of ordinary actions. Model a reply only
        # where we can prevent it using a legal action during this priority.
        wards = [action for action, value in values.items()
                 if value >= -.14 and self.effective.get(action.power_id) in PREVENTION]
        if not wards or not self.replies:
            return values
        exposed = self._reply_loss()
        if exposed < (.055 if self.profile.shortlist_samples else .075):
            return values
        for action in wards:
            prevention = exposed - self._reply_loss(action)
            already_credited = max(0., self._effect_value(action, self.effective[action.power_id], 0, 0))
            values[action] += max(0., prevention - .4 * already_credited)
        return values

    def _continuation_bonus(self, before, after, *, spent=frozenset(), consumed=0):
        if not self.selective.depth or not self.future or self.casts_left <= consumed:
            return 0.
        # A known consumer has a concrete reason to value this currency.
        # A generic continuation would reward hoarding in ordinary hands.
        if self.top is None or not self.own & KNOWN_DRAW:
            return 0.
        start, casts = self.phase + 1, self.casts_left - consumed
        tail = (casts, spent, self.selective.depth)
        available = self._continuation(start, *before, *tail)
        unlocked = self._continuation(start, *after, *tail)
        return min(.038, max(0., .50 * (unlocked - available)))

    def score(self, action: Action) -> float:
        value = super().score(action)
        if self.view.decision_type != D.NORMAL:
            return value
        view = self.view
        before = (view.my_arcana, view.my_focus, view.my_catalyst_charges)
        if action.type == ActionType.CONCENTRATE:
            gain = view.my_concentrate_gain if view.my_concentrate_gain is not None else view.config.concentrate_gain
            focus = 0 if view.config.concentrate_mode == "spend_focus" and not view.my_concentrate_preserves_focus else view.my_focus
            after = (min(view.my_max_arcana, view.my_arcana + gain), focus, view.my_catalyst_charges)
            return value + self._continuation_bonus(before, after)
        if action.type == ActionType.USE_POWER and self.effective[action.power_id] == CATALISADOR:
            price = self.available[action.power_id].effective_cost
            arcana = view.my_arcana - price
            charges = 3 if view.my_build.upgrade_for(CATALISADOR.value) == "catalisador_triplo" else 2
            return value + self._continuation_bonus(
                (arcana, view.my_focus, view.my_catalyst_charges),
                (arcana, view.my_focus, charges), spent=frozenset({action.power_id}), consumed=1,
            )
        return value


class CalibratedOpponent(SelectiveOpponent):
    policy_id = "lab_calibrated"

    def decision(self, view, rng):
        # Direct evaluation already solved the funding fixture. Preserve the
        # demonstrated defence without awarding generic continuation value.
        budget = replace(self.selective_budget, depth=0)
        return CalibratedDecision(view, self.profile, self.preferences, rng, budget)


class CalibratedDecision(SelectiveDecision):
    def express_preference(self, values):
        if self.personality is None:
            return values
        best = max(values.values())
        return {
            action: value + self._style_fit(action)
            if value >= .018 and best - value <= .032 else value
            for action, value in values.items()
        }

    def _style_fit(self, action):
        view = self.view
        style = self.personality
        power = self.effective.get(action.power_id)
        known = self.known | self.behavior.powers.keys()
        private_threat = bool(known & {P.DESORIENTAR, P.OLHO_ARCANO})
        board_threat = P.REESCREVER_DESTINO in known
        protection = ((power == P.ANCORA and board_threat)
                      or (power == P.ESCUDO_ARCANO and private_threat))
        if style.adaptation_bonus >= .2:
            # Recent successful opposing plans make their counters attractive
            # only when the same risk is relevant to the current position.
            disrupted = view.opp_last_non_mirror_power
            countered = (protection or
                         (power == DISSIPACAO and view.effects and disrupted in {P.ANCORA, P.ESCUDO_ARCANO, CATALISADOR})
                         or (action.power_id == P.ESPELHO and disrupted in DIRECT_CARD_POWERS))
            return .040 if countered else 0.
        if power == P.DESORIENTAR and P.SILENCIO in style.favored_powers and action.target_slot is not None:
            return .038 if view.opp_hand_visible[action.target_slot] is not None else 0.
        if protection and power in style.favored_powers and view.opp_arcana > 0:
            return .040
        if not self.future:
            return 0.
        if action.type == ActionType.CONCENTRATE and style.carry_weight >= .16 and view.my_arcana <= 2:
            return .033
        return .037 if power in style.favored_powers else 0.
