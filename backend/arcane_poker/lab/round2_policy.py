"""Second-round tactical policies using the same authorized decision contract."""

from __future__ import annotations

import random
from collections import Counter
from dataclasses import dataclass, replace
from functools import cached_property
from math import sqrt

from arcane_poker.config.balance import PowerCategory
from arcane_poker.config.balance import PowerId as P
from arcane_poker.engine.actions import Action
from arcane_poker.engine.actions import ActionType as A
from arcane_poker.engine.actions import DecisionType as D
from arcane_poker.lab.advanced_policy import (
    BOARD_THREATS,
    DECK_USERS,
    PRIVATE_THREATS,
    AdvancedOpponent,
    ObservedBehavior,
    PlanningBudget,
    TacticalDecision,
)
from arcane_poker.lab.duel_forecast import CARD_EFFECTS, DuelForecast, replace_card
from arcane_poker.lab.engine import LabAuthorizedView
from arcane_poker.lab.evaluator_2plus3 import evaluate_lab_hand
from arcane_poker.lab.policies import StrategicPreferences
from arcane_poker.lab.power_catalog import (
    CATALISADOR,
    DISSIPACAO,
    INVESTIDA,
    MARCA,
    PACTO,
    TRANSPOSICAO,
    power_spec,
)
from arcane_poker.lab.variants import get_power_valid_phase_indices

DIRECT_CARD_POWERS = CARD_EFFECTS - {P.ORACULO}
INFORMATION = frozenset({P.PRESSAGIO, P.OLHO_ARCANO, P.ORACULO, MARCA})
THREATS = PRIVATE_THREATS | BOARD_THREATS
OPENING_COST = {"transmutacao_eficiente": 1, "eco_economico": 1, "ancora_eficiente": 1,
                "escolha_economica": 2, "reescrita_fluida": 2, "oraculo_eficiente": 2,
                "desorientar_eficiente": 2}
MAGIC_VALUE = {
    P.TRANSMUTACAO: .085, P.ESCOLHA_ARCANA: .115, P.REESCREVER_DESTINO: .090, P.DESORIENTAR: .050,
    P.ECO_DO_PASSADO: .080, TRANSPOSICAO: .075, INVESTIDA: .105, PACTO: .078, P.ORACULO: .045,
}


@dataclass(frozen=True)
class TacticalProfile:
    samples: int
    horizon: int
    followups: int
    counterplay: bool
    reference_prior: float
    shortlist_samples: int = 0


PROFILES = {
    "iniciante": TacticalProfile(5, 4, 0, False, .045),
    "tatico": TacticalProfile(10, 6, 1, True, .047),
    "veterano": TacticalProfile(16, 6, 2, True, .045),
    "especialista": TacticalProfile(22, 6, 2, True, .042, shortlist_samples=10),
}


class PlanningOpponent(AdvancedOpponent):
    policy_id = "lab_planning"
    display_name = "Rival experimental · rodada 2"

    def __init__(self, level: str, preferences: StrategicPreferences | None = None, *, plan: bool = True,
                 distinct: bool = False) -> None:
        super().__init__(level, preferences)
        self.profile = PROFILES[level]
        self.plan = plan
        self.distinct = distinct

    def select_action(self, view: LabAuthorizedView, rng: random.Random, deterministic: bool = False) -> Action:
        if not view.legal_actions:
            raise ValueError("A rival decision requires legal actions.")
        if len(view.legal_actions) == 1:
            return view.legal_actions[0]
        if view.config.composition_mode != "exact_2_plus_3":
            return self.reference.select_action(view, rng, deterministic)

        # Keep equity estimation stable under repeated queries. Bounded variation
        # uses a separate draw only after the tactical values have been compared.
        visible_cards = tuple(card.id if card else None for card in (*view.my_hand, *view.community))
        simulation_rng = random.Random(repr((visible_cards, view.phase_index, view.hand_number)))
        plan = self.decision(view, simulation_rng)
        reference = self.reference.select_action(view, rng, deterministic=True)
        safe_finish = plan.close_won_hand()
        if safe_finish is not None:
            return safe_finish
        values = plan.values(reference)
        if self.distinct and view.decision_type == D.NORMAL:
            values = plan.express_preference(values)
        best = max(values, key=values.get)
        if deterministic or not self.profile.counterplay or view.decision_type != D.NORMAL:
            return best
        # Near-equivalent positive plans can vary their line, never over a
        # reaction, mandatory choice, protected win, or a material equity loss.
        equivalent = [action for action, value in values.items() if action.type == A.USE_POWER
                      and value >= .040 and values[best] - value <= .016
                      and plan.safe_variation(action, best)]
        return rng.choice(equivalent) if best in equivalent and len(equivalent) > 1 else best

    def decision(self, view: LabAuthorizedView, rng: random.Random) -> PlannedDecision:
        return PlannedDecision(view, self.profile, self.preferences, rng, plan=self.plan)

    def choose_reserve(self, view: LabAuthorizedView, rng: random.Random) -> P | None:
        if self.profile.followups >= 2:
            return super().choose_reserve(view, rng)
        if self.profile.followups:
            return self.reference.choose_reserve(view, rng)
        return None


class PlannedDecision(TacticalDecision):
    def __init__(self, view, profile, personality, rng, *, plan):
        # The uniform prior remains the default until the retrospective range
        # model can be calibrated independently of the changed policy.
        super().__init__(view, PlanningBudget(profile.samples, profile.horizon, profile.followups > 0),
                         personality, rng)
        self.profile = profile
        self.schedule_depth = profile.followups if plan else 0
        self.deep_counterplay = plan and profile.shortlist_samples > 0
        card_choices = sum(self.available[action.power_id].power_id in DIRECT_CARD_POWERS
                           for action in view.legal_actions if action.type == A.USE_POWER)
        self.refine = self.deep_counterplay and card_choices >= 7
        self.samples = profile.shortlist_samples if self.refine else profile.samples
        self.sample_seed = rng.getstate()
        self.behavior = WeightedBehavior(view) if profile.counterplay else self.behavior
        self.future = self.last_phase > self.phase
        self.effective = {power: item.copied_power_id or power for power, item in self.available.items()}
        self.top = next((prediction.card for prediction in view.deck_predictions if prediction.offset_from_top == 0), None)
        self.known_rival = sum(card is not None for card in view.opp_hand_visible)
        self._future_values = {}
        self._projected_values = {}

    def close_won_hand(self):
        view = self.view
        if (not self.profile.counterplay or self.future or view.decision_type != D.NORMAL
                or not view.opp_acted_this_phase or self.known_rival != len(view.opp_hand_visible)
                or view.my_current_eval is None):
            return None
        rival = evaluate_lab_hand(view.opp_hand_visible, view.community, view.config.composition_mode)
        if view.my_current_eval.score_tuple <= rival.score_tuple:
            return None
        concentrate = Action(A.CONCENTRATE)
        if (concentrate in view.legal_actions and view.scores[0] + 1 < view.config.hands_to_win_match
                and view.hand_number + 1 < view.config.hand_limit
                and self._carry(min(view.my_max_arcana, view.my_arcana + (view.my_concentrate_gain or view.config.concentrate_gain)))
                > self._carry(view.my_arcana)):
            return concentrate
        return Action(A.PASS)

    @cached_property
    def forecast(self):
        rng = random.Random()
        rng.setstate(self.sample_seed)
        return DuelForecast(self.view, rng, self.samples, self.profile.horizon)

    def values(self, reference):
        values = {action: self._with_prior(action, reference) for action in self.view.legal_actions}
        if not self.refine:
            return self._after_reply(values)
        card_actions = sorted((action for action in values if self.effective.get(action.power_id) in DIRECT_CARD_POWERS),
                              key=values.get, reverse=True)
        shortlist = set(card_actions[:4])
        if reference in card_actions:
            shortlist.add(reference)
        self.samples = self.profile.samples
        self.__dict__.pop("forecast", None)
        self._projected_values.clear()
        for action in card_actions:
            if action in shortlist:
                values[action] = self._with_prior(action, reference)
            else:
                del values[action]
        return self._after_reply(values)

    @cached_property
    def replies(self):
        view = self.view
        if (not self.deep_counterplay or view.decision_type != D.NORMAL or self.phase < 2
                or view.opp_acted_this_phase or view.opp_silenced or view.opp_powers_used >= self.max_casts):
            return ()
        candidates = []
        for power in sorted(self.known & {P.TRANSMUTACAO, P.DESORIENTAR, P.REESCREVER_DESTINO}, key=lambda p: p.value):
            spec = power_spec(power, view.config.power_condition)
            cost = spec.base_cost - int(bool(view.opp_focus and spec.category == PowerCategory.MANIPULATION))
            if view.opp_arcana < cost or self.phase not in get_power_valid_phase_indices(power, view.config):
                continue
            if view.config.single_use_powers_per_hand and power in view.opp_used_powers:
                continue
            if power == P.TRANSMUTACAO:
                slots = [i for i in range(len(view.opp_hand_visible)) if i not in view.opp_sealed_slots]
                # The simulated opponent selects its slot from its own cards.
                target = None
            elif power == P.REESCREVER_DESTINO:
                slots = [i for i in range(len(view.community)) if i not in view.anchored_community_slots]
                target = min(slots, key=lambda i: view.community[i].rank, default=None)
            else:
                known = set(view.my_known_by_opponent_slots)
                slots = [i for i in range(len(view.my_hand))
                         if i not in {*view.my_sealed_slots, *view.my_shielded_slots}]
                target = max(slots, key=lambda i: (i in known, self._attachment(i) if i in known else 0.),
                             default=None)
            if slots:
                probability = min(.60, .17 + self.behavior.tendency(frozenset({power}), {power}) * .60)
                candidates.append((power, target, probability))
        return tuple(sorted(candidates, key=lambda item: item[2], reverse=True)[:2])

    def _reply_loss(self, action=None):
        forecast = self.forecast
        power = self.effective.get(action.power_id) if action else None
        if power == P.SILENCIO:
            return 0.
        losses = []
        for reply, slot, probability in self.replies:
            if (power == P.ANCORA and reply == P.REESCREVER_DESTINO or
                    power == P.ESCUDO_ARCANO and reply == P.DESORIENTAR) and action.target_slot == slot:
                continue
            swing = 0.
            for deal in forecast.deals:
                played = forecast._project(deal, action, power) if power in DIRECT_CARD_POWERS else deal
                if not played.deck:
                    continue
                if reply == P.REESCREVER_DESTINO:
                    changed = replace(played, board=replace_card(played.board, slot, played.deck[0]), deck=played.deck[1:])
                elif reply == P.DESORIENTAR:
                    changed = replace(played, own=replace_card(played.own, slot, played.deck[0]), deck=played.deck[1:])
                else:
                    visible = [i for i in range(len(played.rival)) if i not in self.view.opp_sealed_slots]
                    weakest = min(visible, key=lambda i: played.rival[i].rank)
                    changed = replace(played, rival=replace_card(played.rival, weakest, played.deck[0]), deck=played.deck[1:])
                swing += forecast._outcome(played) - forecast._outcome(changed)
            losses.append(probability * max(0., swing / len(forecast.deals)))
        return max(losses, default=0.)

    def _after_reply(self, values):
        if not self.replies:
            return values
        baseline = self._reply_loss()
        edges = sorted((action for action in values if self.effective.get(action.power_id) in DIRECT_CARD_POWERS),
                       key=values.get, reverse=True)
        affected = set(edges[:3])
        affected.update(action for action in values if self.effective.get(action.power_id) in
                        {P.SILENCIO, P.ANCORA, P.ESCUDO_ARCANO} and values[action] > -.14)
        # Every root alternative is compared against the same public threat;
        # the reply model only refines the candidates within the tactical beam.
        for action in affected:
            power = self.effective.get(action.power_id)
            if power == P.SILENCIO:
                # Avoid counting the same prevention twice.
                values[action] += max(0., baseline - self._effect_value(action, power, 0, 0))
            else:
                values[action] += baseline - self._reply_loss(action)
        return values

    def _with_prior(self, action, reference):
        value = self.score(action)
        if (self.view.decision_type == D.NORMAL and action == reference
                and self.effective.get(action.power_id) not in INFORMATION and value >= -.018):
            value += self.profile.reference_prior
        return value

    def express_preference(self, values):
        preferences = self.personality
        if preferences is None or not self.future:
            return values
        best = max(values.values())
        # Personality can settle a narrow strategic tradeoff only after a
        # plan earned a positive value and survived all tactical vetoes.
        return {action: value + .043 if value > .010 and best - value <= .037
                and self.effective.get(action.power_id) in preferences.favored_powers
                else value for action, value in values.items()}

    def safe_variation(self, action: Action, best: Action) -> bool:
        power = self.effective[action.power_id]
        if best.type != A.USE_POWER or not self.future or self.known_rival == len(self.view.opp_hand_visible):
            return False
        if power in DIRECT_CARD_POWERS:
            return self._gain(action, power) >= .035
        return power in INFORMATION or power in {CATALISADOR, P.SILENCIO, P.ANCORA, P.ESCUDO_ARCANO, DISSIPACAO}

    def _gain(self, action: Action, power: P | None) -> float:
        key = (action, power)
        if key not in self._projected_values:
            self._projected_values[key] = self._estimate_gain(action, power)
        return self._projected_values[key]

    def _estimate_gain(self, action: Action, power: P | None) -> float:
        deltas = self.forecast.differences(action, power)
        mean = sum(deltas) / len(deltas)
        if self.view.decision_type != D.NORMAL:
            return mean
        # Selected targets have usually been compared against several similar
        # alternatives. Penalize noisy positive estimates before taking a maximum.
        uncertainty = sqrt(sum((delta - mean) ** 2 for delta in deltas)) / len(deltas)
        if mean <= 0:
            return mean
        base_equity = sum(self.forecast.baseline) / len(deltas)
        shrinkage = .20 if base_equity < .32 and self.phase >= 2 else .47
        return mean - shrinkage * uncertainty

    def _threat(self, powers: frozenset[P]) -> float:
        if not self.profile.counterplay:
            return super()._threat(powers)
        view = self.view
        if view.opp_powers_used >= self.max_casts or view.opp_arcana == 0:
            return 0.0
        first = self.phase + int(view.opp_acted_this_phase or view.opp_silenced)
        if first > self.last_phase:
            return 0.0
        eligible = frozenset(power for power in powers if any(idx >= first for idx in
                             get_power_valid_phase_indices(power, view.config)))
        available = {power for power in eligible & self.known if
                     power_spec(power, view.config.power_condition).base_cost <=
                     view.opp_arcana + int(bool(view.opp_focus or view.opp_catalyst_charges))
                     and not (view.config.single_use_powers_per_hand and power in view.opp_used_powers)}
        prior = self.behavior.tendency(eligible, available) if eligible else 0.0
        return prior * (1 if available else .35)

    def _ward_probability(self, power):
        ward = P.ESCUDO_ARCANO if power in {P.DESORIENTAR, P.OLHO_ARCANO, MARCA} else P.ANCORA
        view = self.view
        if (view.opp_silenced or view.opp_powers_used >= self.max_casts
                or view.opp_arcana < power_spec(ward, view.config.power_condition).base_cost
                or view.config.single_use_powers_per_hand and ward in view.opp_used_powers):
            return 0.0
        if not self.profile.counterplay:
            return .30 if ward in self.known else 0.
        refused, accepted = self.behavior.reactions(ward, power)
        if ward not in self.known and not accepted:
            return .07
        return min(.78, (accepted + 1.5) / (accepted + refused + 4))

    def _future_price(self, power, phase, focus, charges):
        view = self.view
        spec = power_spec(power, view.config.power_condition)
        upgrade = view.my_build.upgrade_for(power.value)
        base = OPENING_COST.get(upgrade, spec.base_cost)
        if power == INVESTIDA and view.config.investida_v2 and phase > 0 and upgrade != "investida_fluida":
            base = 2
        unmodified_transposition = power == TRANSPOSICAO and upgrade != "transposicao_maestral"
        if unmodified_transposition:
            return base, focus, charges
        if (focus and power != INVESTIDA and spec.category == PowerCategory.MANIPULATION
                and base > view.config.min_power_cost):
            return max(view.config.min_power_cost, base - view.config.focus_discount), focus - 1, charges
        if charges and spec.consumes_phase_action and base >= 2 and base > view.config.min_power_cost:
            return base - 1, focus, charges - 1
        return base, focus, charges

    def _continuation(self, phase, arcana, focus, charges, casts, spent, depth):
        if not depth or not casts or phase > self.last_phase:
            return 0.
        key = (phase, arcana, focus, charges, casts, spent, depth)
        if key in self._future_values:
            return self._future_values[key]
        options = []
        for source in sorted(self.own, key=lambda p: p.value):
            power = self.effective[source]
            if source == P.ESPELHO or power not in MAGIC_VALUE or source in spent:
                continue
            if power == P.ECO_DO_PASSADO and not self.view.my_discarded_private:
                continue
            window = next(iter(self._windows(source, from_phase=phase)), None)
            if window is None:
                continue
            cost, next_focus, next_charges = self._future_price(power, window, focus, charges)
            if cost > arcana:
                continue
            consumed = spent | {source} if self.view.config.single_use_powers_per_hand or power in {PACTO, TRANSPOSICAO} else spent
            utility = MAGIC_VALUE[power] * .87 ** (window - self.phase)
            if power == P.DESORIENTAR and not self.known_rival:
                utility *= .55
            options.append(utility + .69 * self._continuation(
                window + 1, arcana - cost, next_focus, next_charges, casts - 1, consumed, depth - 1,
            ))
        self._future_values[key] = max(options, default=0.)
        return self._future_values[key]

    def _resources(self, arcana, focus, casts, *, same_phase=False):
        if not self.schedule_depth:
            return super()._resources(arcana, focus, casts, same_phase=same_phase)
        carry_weight = .013 * (self.personality.carry_weight / .11 if self.personality else 1.)
        # At match point the other seat can still lose or tie this hand.
        carry = carry_weight * self._carry(arcana)
        if self.could_end:
            carry *= .32 if self.view.hand_number + 1 < self.view.config.hand_limit else 0.
        return carry + .76 * self._continuation(
            self.phase + int(not same_phase), arcana, focus, self.view.my_catalyst_charges,
            casts, frozenset(), self.schedule_depth,
        )

    def _effect_value(self, action, power, arcana, focus):
        view = self.view
        slot = action.target_slot
        same = not self.available[action.power_id].consumes_phase_action
        follows = self.casts_left >= 2
        if power in DIRECT_CARD_POWERS:
            delta = self._gain(action, power)
            if power == P.DESORIENTAR and view.opp_hand_visible[slot] is None:
                # A chosen replacement may represent improved opponent cards,
                # but an untouched unknown target remains exchangeable.
                selected = self.behavior.selected_recently(view, slot) if self.profile.counterplay else False
                if not selected and self.top is None:
                    return min(.003, delta)
                if not selected:
                    delta *= .62
            if power in THREATS and delta > 0:
                delta *= 1 - self._ward_probability(power)
            return delta
        if power == P.PRESSAGIO:
            if self.top is not None and not self.future and not self._known_top_followup(arcana, focus):
                return -.19
            if not follows:
                return 0.
            users = self._followups(DECK_USERS, arcana, focus, same_phase=same)
            information = .069 if users and self.top is None else 0.
            if not self.future and not users:
                return 0.
            discount = (view.my_focus < view.my_max_focus and self._followups(
                frozenset({P.TRANSMUTACAO, P.ESCOLHA_ARCANA, P.REESCREVER_DESTINO, P.ECO_DO_PASSADO}),
                arcana, focus, same_phase=same))
            return information + .025 * bool(discount)
        if power == P.OLHO_ARCANO:
            if not follows:
                return 0.
            uses = self._followups(THREATS, arcana, focus, same_phase=same)
            return (.065 if uses else 0.) * (1 - self._ward_probability(power))
        if power == P.ORACULO:
            if not self.future:
                return 0.
            future = .024 * bool(follows and self._followups(DECK_USERS, arcana, focus))
            return self._gain(action, power) + future
        if power == CATALISADOR and self.schedule_depth:
            inputs = (self.phase + 1, arcana, focus)
            tail = (self.casts_left - 1, frozenset({action.power_id}), self.schedule_depth)
            charges = 3 if view.my_build.upgrade_for(power.value) == "catalisador_triplo" else 2
            return .90 * (self._continuation(*inputs, charges, *tail)
                          - self._continuation(*inputs, view.my_catalyst_charges, *tail))
        if power == P.SILENCIO and self.profile.counterplay:
            if view.opp_acted_this_phase and not self.future:
                return 0.
            # A closing phase can still contain the rival's defensive reaction.
            attack = bool(self._followups(THREATS, arcana, focus, same_phase=same))
            wards = self.known & {P.ESCUDO_ARCANO, P.ANCORA}
            return .36 * self._threat(DIRECT_CARD_POWERS) + .06 * bool(follows and attack and wards)
        return super()._effect_value(action, power, arcana, focus)

    def _known_top_followup(self, arcana, focus):
        for source in self.own:
            item = self.available[source]
            power = self.effective[source]
            if power not in DECK_USERS or power == P.ESCOLHA_ARCANA:
                continue
            price, _, _ = self._future_price(power, self.phase, focus, 0)
            if min(price, item.effective_cost) > arcana or not self._windows(source, from_phase=self.phase):
                continue
            # The current authorized availability is the source of legal
            # targets. Affordability-only changes are valued in prior phases.
            if any(self._gain(action, power) > .025 for action in item.legal_actions):
                return True
        return False

    def score(self, action):
        if self.view.decision_type not in (D.NORMAL, D.REACTION):
            return self._gain(action, None)
        value = super().score(action)
        if self.view.decision_type == D.NORMAL and action.type == A.USE_POWER:
            power = self.effective[action.power_id]
            cost = self.available[action.power_id].effective_cost
            if power == P.PRESSAGIO and self.top is not None and self.view.my_focus >= self.view.my_max_focus:
                return min(-.05, value)
            if power in DIRECT_CARD_POWERS and not self.future and self.could_end:
                value += .009 * min(cost, 3) if self._gain(action, power) >= .025 else 0.
            if self.personality and value > 0:
                # Temperament chooses between credible effects: early initiative,
                # resources, preparation, and protection use distinct context.
                if power in DIRECT_CARD_POWERS and self.phase <= 2:
                    value += .20 * self.personality.early_pressure
                if power in INFORMATION and self.future:
                    value += .17 * self.personality.setup_bonus
                if power in {P.ESCUDO_ARCANO, P.ANCORA}:
                    value += .5 * self.personality.reaction_margin
        return value


class WeightedBehavior(ObservedBehavior):
    def __init__(self, view):
        super().__init__(view)
        self.entries = tuple(entry for entry in view.public_log if entry.hand_number >= view.hand_number - 2)
        self.rival = 1 - view.viewer_id
        self.view = view
        self.powers = Counter()
        for entry in self.entries:
            if entry.actor_id == self.rival and entry.event_type in {"power_resolved", "reaction_blocked"}:
                self.powers[entry.power_id] += .7 ** (view.hand_number - entry.hand_number)

    def tendency(self, powers, known):
        count = sum(self.powers[power] for power in powers)
        return min(.85, (.29 if known else .08) + .19 * count) * (.55 + self.cast_prior)

    def reactions(self, ward, threat):
        accepted = sum(.7 ** (self.view.hand_number - entry.hand_number) for entry in self.entries
                       if entry.actor_id == self.rival and entry.event_type == "reaction_blocked"
                       and entry.power_id == ward and entry.effective_power_id == threat)
        # Declining a prompt is censored: a ward may have been absent, so
        # resolved attacks contribute weak evidence, never a proof of coverage.
        declined = sum(.30 * .7 ** (self.view.hand_number - entry.hand_number) for entry in self.entries
                       if entry.actor_id != self.rival and entry.event_type == "power_resolved"
                       and entry.effective_power_id == threat)
        return declined, accepted

    def selected_recently(self, view, slot):
        for entry in reversed(self.entries):
            if entry.hand_number != view.hand_number:
                break
            if entry.target_slot != slot or entry.event_type != "power_resolved":
                continue
            if entry.actor_id == self.rival and entry.effective_power_id in {INVESTIDA, P.ESCOLHA_ARCANA}:
                return True
            if ((entry.actor_id == self.rival and entry.effective_power_id in {PACTO, P.TRANSMUTACAO, P.ECO_DO_PASSADO})
                    or (entry.actor_id != self.rival and entry.effective_power_id == P.DESORIENTAR)):
                return False
        return False
