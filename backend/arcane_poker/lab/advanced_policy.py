"""Experimental rival policies for the strategic engine."""

import random
from collections import Counter
from dataclasses import dataclass
from functools import cached_property

from arcane_poker.config.balance import PowerCategory
from arcane_poker.config.balance import PowerId as P
from arcane_poker.engine.actions import Action
from arcane_poker.engine.actions import ActionType as A
from arcane_poker.engine.actions import DecisionType as D
from arcane_poker.engine.cards import Suit
from arcane_poker.engine.duel_rules import deal_arcana
from arcane_poker.lab.duel_forecast import CARD_EFFECTS, DuelForecast
from arcane_poker.lab.engine import LabAuthorizedView
from arcane_poker.lab.policies import LabStrategicPolicy, StrategicPreferences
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
from arcane_poker.progression.guardians import GUARDIAN_ABILITIES

DECK_USERS = frozenset({P.TRANSMUTACAO, P.REESCREVER_DESTINO, P.DESORIENTAR, INVESTIDA, PACTO, P.ESCOLHA_ARCANA})
PRIVATE_CHANGES = frozenset({P.TRANSMUTACAO, INVESTIDA, PACTO, P.ESCOLHA_ARCANA, P.ECO_DO_PASSADO})
PRIVATE_THREATS = frozenset({P.DESORIENTAR, TRANSPOSICAO})
BOARD_THREATS = frozenset({P.REESCREVER_DESTINO, TRANSPOSICAO})


@dataclass(frozen=True)
class PlanningBudget:
    samples: int
    board_horizon: int
    plan_resources: bool
    infer_rival_choices: bool = False


BUDGETS = {
    "iniciante": PlanningBudget(4, 3, False),
    "tatico": PlanningBudget(10, 5, False),
    "veterano": PlanningBudget(14, 6, True),
    "especialista": PlanningBudget(18, 6, True, infer_rival_choices=True),
}


class ObservedBehavior:
    def __init__(self, view: LabAuthorizedView):
        powers = Counter()
        normal_yields = 0
        for entry in reversed(view.public_log):
            if entry.hand_number < view.hand_number - 2:
                break
            if entry.actor_id == 1 - view.viewer_id:
                if entry.event_type in {"pass", "concentrate"}:
                    normal_yields += 1
                if entry.event_type == "power_resolved" and entry.effective_power_id is not None:
                    powers[entry.effective_power_id] += 1
        self.powers = powers
        self.cast_prior = (sum(powers.values()) + 2) / (sum(powers.values()) + normal_yields + 4)

    def tendency(self, powers: frozenset[P], known: set[P]) -> float:
        count = sum(self.powers[power] for power in powers)
        prior = 0.31 if known & powers else 0.10
        return min(0.90, prior + 0.14 * count) * (0.5 + self.cast_prior)


class AdvancedOpponent(LabStrategicPolicy):
    policy_id = "lab_advanced"
    display_name = "Rival experimental"

    def __init__(self, level: str, preferences: StrategicPreferences | None = None) -> None:
        super().__init__(preferences)
        self.level = level
        self.budget = BUDGETS[level]
        self.reference = LabStrategicPolicy(preferences)

    def select_action(self, view: LabAuthorizedView, rng: random.Random, deterministic: bool = False) -> Action:
        if len(view.legal_actions) == 1:
            return view.legal_actions[0]
        if view.config.composition_mode != "exact_2_plus_3":
            return super().select_action(view, rng, deterministic)
        # Deterministic inference uses the same samples for identical observations.
        # The gameplay RNG is separate from the engine's cards and is never inspected.
        decision_rng = rng
        if deterministic:
            fingerprint = (view.hand_number, view.phase_index, tuple(c.id for c in (*view.my_hand, *view.community) if c))
            decision_rng = random.Random(repr(fingerprint))
        plan = TacticalDecision(view, self.budget, self.preferences, decision_rng)
        scores = [(action, plan.score(action)) for action in view.legal_actions]
        if self.budget.plan_resources and view.decision_type == D.NORMAL:
            preferred = self.reference.select_action(view, decision_rng, deterministic=True)
            # Use the established tactical heuristic as a prior for close calls.
            # A forecasted loss vetoes the prior, even if the cast is affordable.
            scores = [(action, score + 0.082 if action == preferred and score >= -0.018 else score)
                      for action, score in scores]
        return max(scores, key=lambda item: item[1])[0]

    def choose_reserve(self, view: LabAuthorizedView, rng: random.Random) -> P | None:
        formation = view.grimoire
        if not formation or not formation["can_swap"] or not self.budget.plan_resources:
            return None
        core = tuple(P(power) for power in formation["formation"][:3])
        current, *reserves = (P(power) for power in formation["formation"][3:])
        behavior = self.reserve_behavior(view)
        known = set(view.opp_known_powers)
        recovery = view.my_build.effective_recovery(view.config.arcana_recovery)
        next_arcana, _ = deal_arcana(view.config.starting_arcana, view.my_max_arcana, recovery, view.my_arcana)
        private_risk = behavior.tendency(PRIVATE_THREATS | {P.OLHO_ARCANO, MARCA}, known)
        board_risk = behavior.tendency(BOARD_THREATS, known)

        def value(power: P) -> float:
            spec = power_spec(power, view.config.power_condition)
            score = -0.18 * max(0, spec.base_cost - next_arcana + 1)
            if power == P.ESCUDO_ARCANO:
                score += 0.94 * private_risk
            elif power == P.ANCORA:
                score += 0.92 * board_risk
            elif power == DISSIPACAO:
                score += 0.72 * behavior.tendency(frozenset({P.ANCORA, P.ESCUDO_ARCANO, CATALISADOR}), known)
            elif power == CATALISADOR:
                score += 0.11 * sum(power_spec(p, view.config.power_condition).base_cost >= 2 for p in core)
            elif power == P.PRESSAGIO:
                score += 0.12 * sum(p in DECK_USERS for p in core)
                score -= 0.12 * view.my_build.despertar_top_deck_peek
            elif power in CARD_EFFECTS - {P.ORACULO, P.ECO_DO_PASSADO, P.DESORIENTAR}:
                score += 0.36 if not CARD_EFFECTS.intersection(core) else 0.16
            if power == P.ECO_DO_PASSADO and PRIVATE_CHANGES.intersection(core) - {PACTO}:
                score += 0.19
            if self.preferences and power in self.preferences.favored_powers:
                score += self.preferences.adaptation_bonus * 0.55
            return score

        candidate = max(reserves, key=value)
        advantage = value(candidate) - value(current)
        # A visible swap law or equipped relic can tip a close formation choice.
        swap_bonus = 0.05 * (view.my_build.swap_recovery_bonus + view.my_build.swap_focus_bonus)
        return candidate if advantage > 0.035 and advantage + swap_bonus > 0.10 else None

    def reserve_behavior(self, view):
        return ObservedBehavior(view)


class TacticalDecision:
    def __init__(self, view, budget, personality, rng):
        self.view = view
        self.budget = budget
        self.personality = personality
        self.rng = rng
        self.available = {item.power_id: item for item in view.power_availability}
        self.own = set(view.my_equipped_powers)
        self.known = set(view.opp_known_powers)
        self.behavior = ObservedBehavior(view)
        self.last_phase = len(view.config.phases) - 1
        self.phase = view.phase_index
        self.remaining = self.last_phase - self.phase
        self.max_casts = view.config.max_powers_per_hand or len(view.config.phases) + 2
        self.casts_left = self.max_casts - view.my_powers_used
        self.could_end = (
            max(view.scores) + 1 >= view.config.hands_to_win_match
            or view.hand_number + 1 >= view.config.hand_limit
        )

    @cached_property
    def forecast(self):
        return DuelForecast(self.view, self.rng, self.budget.samples, self.budget.board_horizon,
                            adaptive=self.budget.infer_rival_choices)

    def _windows(self, power: P, *, from_phase: int) -> tuple[int, ...]:
        view = self.view
        if view.config.single_use_powers_per_hand and power in view.my_used_powers:
            return ()
        return tuple(i for i in get_power_valid_phase_indices(power, view.config, view.my_build) if i >= from_phase)

    def _followups(self, powers: frozenset[P], arcana: int, focus: int, *, same_phase: bool = False) -> tuple[int, ...]:
        start = self.phase if same_phase else self.phase + 1
        options = []
        for power in sorted(self.own & powers, key=lambda p: p.value):
            if not self._windows(power, from_phase=start):
                continue
            spec = power_spec(power, self.view.config.power_condition)
            cost = self.available[power].effective_cost
            if focus and spec.category == PowerCategory.MANIPULATION and power not in {INVESTIDA, TRANSPOSICAO}:
                cost = min(cost, max(self.view.config.min_power_cost, spec.base_cost - self.view.config.focus_discount))
            if not same_phase and power == INVESTIDA and self.view.config.investida_v2:
                cost = 1 if self.view.my_build.upgrade_for(power.value) == "investida_fluida" else 2
            if cost <= arcana:
                options.append(cost)
        return tuple(options)

    def _carry(self, arcana: int) -> int:
        view = self.view
        mods = view.my_build
        recovery = mods.effective_recovery(view.config.arcana_recovery)
        amount, _ = deal_arcana(view.config.starting_arcana, view.my_max_arcana, recovery, arcana)
        if mods.residual_arcana_threshold is not None and arcana >= mods.residual_arcana_threshold:
            amount = min(view.my_max_arcana, amount + mods.residual_recovery_bonus)
        return amount

    def _resources(self, arcana: int, focus: int, casts: int, *, same_phase: bool = False) -> float:
        carry_weight = 0.019 if self.budget.plan_resources else 0.012
        if self.personality:
            carry_weight *= self.personality.carry_weight / 0.11
        carry = carry_weight * self._carry(arcana) if not self.could_end else 0.0
        if casts <= 0 or (self.remaining == 0 and not same_phase):
            return carry
        options = self._followups(CARD_EFFECTS - {P.ECO_DO_PASSADO}, arcana, focus, same_phase=same_phase)
        hand_value = 0.012 * min(arcana, 4) + 0.030 * bool(options)
        if self.budget.plan_resources and options:
            hand_value += 0.022 * (casts >= 2 and self.remaining >= 2 and arcana >= min(options) + 2)
        return carry + hand_value

    def _guardian(self, effect: str, arcana: int, focus: int) -> tuple[int, int]:
        view = self.view
        if view.my_guardian_ready and view.my_guardian_ability == effect:
            rule = GUARDIAN_ABILITIES[effect]
            return min(view.my_max_arcana, arcana + rule.arcana), min(view.my_max_focus, focus + rule.focus)
        return arcana, focus

    def _threat(self, powers: frozenset[P]) -> float:
        view = self.view
        if view.opp_powers_used >= self.max_casts or (self.remaining == 0 and view.opp_acted_this_phase):
            return 0.0
        if view.opp_silenced and not self.remaining:
            return 0.0
        return self.behavior.tendency(powers, self.known) * (0.45 if view.opp_arcana < 2 else 1.0)

    def _attachment(self, slot: int, *, board: bool = False) -> float:
        evaluation = self.view.my_current_eval
        if evaluation is None:
            return 0.28
        used = evaluation.used_community_cards if board else evaluation.used_private_cards
        card = (self.view.community if board else self.view.my_hand)[slot]
        return 0.65 if card in used else 0.09

    def _effect_value(self, action: Action, power: P, arcana: int, focus: int) -> float:
        view = self.view
        slot = action.target_slot
        same_phase = not self.available[action.power_id].consumes_phase_action
        follow = self.casts_left >= 2
        if power in CARD_EFFECTS and power != P.ORACULO:
            delta = self.forecast.improvement(action, power)
            if power == P.DESORIENTAR and view.opp_hand_visible[slot] is None:
                delta = min(0.04, delta * 0.30)
            if power in (P.DESORIENTAR, P.REESCREVER_DESTINO, TRANSPOSICAO):
                ward = P.ESCUDO_ARCANO if power == P.DESORIENTAR else P.ANCORA
                if ward in self.known and view.opp_arcana >= power_spec(ward, view.config.power_condition).base_cost:
                    delta *= 0.63
            return delta
        if power == P.PRESSAGIO:
            if not follow:
                return 0.0
            users = self._followups(DECK_USERS, arcana, focus, same_phase=same_phase)
            knows_top = any(pred.offset_from_top == 0 for pred in view.deck_predictions)
            return 0.069 if users and not knows_top else 0.0
        if power == P.OLHO_ARCANO:
            users = self._followups(frozenset({P.DESORIENTAR, P.REESCREVER_DESTINO, TRANSPOSICAO}),
                                    arcana, focus, same_phase=same_phase)
            return 0.071 if follow and users else 0.007
        if power == P.ORACULO:
            if not self.remaining:
                return 0.0
            known = {prediction.offset_from_top for prediction in view.deck_predictions}
            information = 0.052 * bool(follow and self._followups(DECK_USERS, arcana, focus))
            return self.forecast.improvement(action, power) + information - 0.018 * len(known & {0, 1})
        if power == CATALISADOR:
            opportunities = self._followups(CARD_EFFECTS, arcana + 1, focus)
            return 0.051 * min(self.remaining, self.casts_left - 1, sum(cost >= 2 for cost in opportunities))
        if power == MARCA:
            if not follow:
                return 0.0
            response = self._followups(PRIVATE_THREATS | BOARD_THREATS, arcana, focus, same_phase=same_phase)
            return 0.12 * bool(response) * self._threat(PRIVATE_CHANGES)
        if power == P.SILENCIO:
            return 0.23 * self._threat(CARD_EFFECTS) if not view.opp_silenced else 0.0
        if power == P.ESCUDO_ARCANO:
            risk = self._threat(PRIVATE_THREATS | {P.OLHO_ARCANO})
            return 0.24 * self._attachment(slot) * risk
        if power == P.ANCORA:
            return 0.27 * self._attachment(slot, board=True) * self._threat(BOARD_THREATS)
        if power == DISSIPACAO:
            effect = view.effects[slot]
            if effect["owner_is_me"]:
                return -0.2
            target = P(effect["power_id"])
            if target == CATALISADOR:
                return 0.032 * min(view.opp_catalyst_charges, self.remaining) * (0.5 + self.behavior.cast_prior)
            if target == MARCA:
                return 0.043 * bool(follow and self._followups(PRIVATE_CHANGES, arcana, focus))
            counters = PRIVATE_THREATS if target == P.ESCUDO_ARCANO else BOARD_THREATS
            return 0.106 * bool(follow and self._followups(counters, arcana, focus))
        return 0.0

    def _reaction(self, action: Action) -> float:
        view = self.view
        if action.type == A.REACT_PASS:
            return 0.0
        power = view.pending_reaction_power
        slot = view.pending_reaction_target_slot
        if power in (P.DESORIENTAR, P.REESCREVER_DESTINO, TRANSPOSICAO):
            suit = view.pending_requested_suit
            threatened = Action(A.USE_POWER, power, slot, int(Suit.from_code(suit)) if suit else None)
            loss = -self.forecast.improvement(threatened, power, reaction=True)
        else:
            loss = 0.13 * self._attachment(slot) * self._threat(PRIVATE_THREATS | BOARD_THREATS)
        arcana = min(view.my_max_arcana, view.my_arcana - self.available[action.power_id].effective_cost
                     + view.my_build.reaction_block_arcana_bonus)
        focus = min(view.my_max_focus, view.my_focus + view.my_build.reaction_block_focus_bonus)
        style = self.personality.reaction_margin if self.personality else 0.0
        return (loss + style - 0.014 + self._resources(arcana, focus, self.casts_left - 1)
                - self._resources(view.my_arcana, view.my_focus, self.casts_left))

    def score(self, action: Action) -> float:
        view = self.view
        if view.decision_type == D.REACTION:
            return self._reaction(action)
        if view.decision_type != D.NORMAL:
            return self.forecast.improvement(action)

        before = self._resources(view.my_arcana, view.my_focus, self.casts_left)
        if action.type == A.PASS:
            return 0.0
        if action.type == A.CONCENTRATE:
            gain = view.my_concentrate_gain if view.my_concentrate_gain is not None else view.config.concentrate_gain
            arcana = min(view.my_max_arcana, view.my_arcana + gain)
            focus = max(0, view.my_focus - int(view.config.concentrate_mode == "spend_focus"
                                                and not view.my_concentrate_preserves_focus))
            if view.scores[0] < view.scores[1] and view.my_arcana <= 2:
                arcana, focus = self._guardian("ampulheta", arcana, focus)
            return self._resources(arcana, focus, self.casts_left) - before - 0.006

        availability = self.available[action.power_id]
        power = availability.copied_power_id or action.power_id
        spec = power_spec(power, view.config.power_condition)
        arcana = view.my_arcana - availability.effective_cost
        focus = view.my_focus - int(availability.focus_discounted)
        upgrade = view.my_build.upgrade_for(power.value)
        if spec.grants_focus or upgrade in {"investida_focada", "escolha_clarividente", "oraculo_eficiente", "pacto_amplo", "silencio_preciso"}:
            focus = min(view.my_max_focus, focus + 1)
        if (spec.category == PowerCategory.INFORMATION and view.my_build.info_first_cast_refund
                and not any(power_spec(p, view.config.power_condition).category == PowerCategory.INFORMATION
                            for p in view.my_used_powers)):
            arcana = min(view.my_max_arcana, arcana + view.my_build.info_first_cast_refund)
        if power == PACTO and self.remaining:
            arcana = min(view.my_max_arcana, arcana + (3 if upgrade == "pacto_generoso" else 2))
        guardian = {PACTO: "sacrificio", DISSIPACAO: "tear", TRANSPOSICAO: "fenda",
                    P.ESCUDO_ARCANO: "bastiao", P.ANCORA: "bastiao"}
        if power == P.TRANSMUTACAO and any(pred.offset_from_top == 0 for pred in view.deck_predictions):
            guardian[power] = "lente"
        if power != DISSIPACAO or not view.effects[action.target_slot]["owner_is_me"]:
            arcana, focus = self._guardian(guardian.get(power, ""), arcana, focus)
        effect = self._effect_value(action, power, arcana, focus)
        same_phase = not availability.consumes_phase_action
        options = self._resources(arcana, focus, self.casts_left - 1, same_phase=same_phase)
        focus_value = 0.019 * (focus - view.my_focus) if self.remaining and self.casts_left >= 2 else 0.0
        bias = 0.0
        if self.personality and effect > 0.018:
            if power in self.personality.favored_powers:
                bias += 0.023
            if power in CARD_EFFECTS and self.phase <= 1:
                bias += self.personality.early_pressure * 0.21
            if spec.category == PowerCategory.INFORMATION:
                bias += self.personality.setup_bonus * 0.22
        threshold = 0.011 if power in CARD_EFFECTS else 0.030
        if power not in CARD_EFFECTS and spec.category == PowerCategory.INFORMATION and view.my_focus == 0:
            threshold -= 0.015
        if same_phase:
            threshold -= 0.008
        if power in CARD_EFFECTS - {P.ORACULO} and effect < -0.022:
            return min(-0.025, effect + options - before)
        return effect + bias + options - before + focus_value - threshold
