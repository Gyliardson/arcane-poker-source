"""Versioned policy input for the authorized strategic duel."""

from __future__ import annotations

from dataclasses import dataclass
from enum import IntEnum
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    import numpy as np

from arcane_poker.config.balance import ArchetypeId, PowerId as P
from arcane_poker.engine.actions import Action, ActionType as A, DecisionType
from arcane_poker.engine.cards import Card, STANDARD_DECK, Suit
from arcane_poker.lab.engine import LabAuthorizedView
from arcane_poker.lab.grimoire import ACTIVE_COUNT, FORMATION_SIZE
from arcane_poker.lab.power_catalog import GRIMOIRE_CONDITION, power_ids
from arcane_poker.progression.artifacts import ARTIFACT_CATALOG
from arcane_poker.progression.encounter_conditions import ENCOUNTER_CONDITIONS
from arcane_poker.progression.guardians import GUARDIAN_ABILITIES
from arcane_poker.progression.upgrades import BUILD_UPGRADE_CATALOG, POWER_UPGRADES_BY_ID


ACTION_VERSION = "1.0.0"
OBSERVATION_VERSION = "1.0.0"
POWERS = power_ids(GRIMOIRE_CONDITION)
PRIVATE_SLOTS = 3
BOARD_SLOTS = 6
DECK_SIZE = len(STANDARD_DECK)
# One per card slot and one Catalyst and Mark per seat.
EFFECT_SLOTS = BOARD_SLOTS + 2 * (PRIVATE_SLOTS + 2)


class Adaptation(IntEnum):
    KEEP = 0
    FIRST_RESERVE = 1
    SECOND_RESERVE = 2

    def reserve(self, view: LabAuthorizedView) -> P | None:
        if self == Adaptation.KEEP:
            return None
        assert view.grimoire is not None
        return P(view.grimoire["formation"][ACTIVE_COUNT + int(self) - 1])


Decision = Action | Adaptation


def _cast_targets() -> dict[P, tuple[tuple[int | None, int | None], ...]]:
    private = tuple((slot, None) for slot in range(PRIVATE_SLOTS))
    board = tuple((slot, None) for slot in range(BOARD_SLOTS))
    targets = dict.fromkeys(POWERS, ((None, None),))
    for power in (P.TRANSMUTACAO, P.OLHO_ARCANO, P.ESCUDO_ARCANO, P.DESORIENTAR,
                  P.INVESTIDA_ARCANA, P.PACTO_ARCANO, P.MARCA_DO_DESTINO):
        targets[power] = private
    targets[P.REESCREVER_DESTINO] = targets[P.ANCORA] = board
    targets[P.DISSIPACAO] = tuple((index, None) for index in range(EFFECT_SLOTS))
    targets[P.ECO_DO_PASSADO] = tuple(
        (slot, discard) for slot in range(PRIVATE_SLOTS) for discard in range(DECK_SIZE)
    )
    targets[P.TRANSPOSICAO_ARCANA] = tuple(
        (slot, int(suit)) for slot in range(BOARD_SLOTS) for suit in Suit
    )
    targets[P.ESPELHO] = ((None, None), *board, *targets[P.ECO_DO_PASSADO])
    return targets


ACTIONS: tuple[Decision, ...] = (
    Action(A.PASS), Action(A.CONCENTRATE), Action(A.REACT_PASS),
    *(Action(A.USE_POWER, power, slot, secondary)
      for power, targets in _cast_targets().items() for slot, secondary in targets),
    *(Action(A.REACT_POWER, power, slot)
      for power, count in ((P.ESCUDO_ARCANO, PRIVATE_SLOTS), (P.ANCORA, BOARD_SLOTS))
      for slot in range(count)),
    *(Action(A.CHOOSE_ESCOLHA_ARCANA, target_slot=slot, secondary_index=choice)
      for slot in range(PRIVATE_SLOTS) for choice in range(2)),
    *(Action(kind, secondary_index=choice)
      for kind in (A.CHOOSE_INVESTIDA, A.CHOOSE_ORACULO_ORDER, A.CHOOSE_TRANSMUTACAO_SCRY)
      for choice in range(2)),
    *Adaptation,
)
ACTION_INDICES = {action: index for index, action in enumerate(ACTIONS)}
ACTION_DIM = len(ACTIONS)
assert len(ACTION_INDICES) == ACTION_DIM


def legal_decisions(view: LabAuthorizedView) -> tuple[Decision, ...]:
    if view.awaiting_next_hand and not view.is_finished and view.grimoire:
        if view.grimoire["confirmed"]:
            return ()
        if view.grimoire["can_swap"]:
            return tuple(Adaptation)
        return (Adaptation.KEEP,)
    return view.legal_actions


def action_mask(view: LabAuthorizedView) -> np.ndarray:
    import numpy as np

    mask = np.zeros(ACTION_DIM, dtype=np.bool_)
    for action in legal_decisions(view):
        mask[ACTION_INDICES[action]] = True
    return mask


@dataclass(frozen=True)
class DuelDossier:
    """Own loadout details and facts explicitly disclosed before combat."""

    own_style: str | None = None
    encounter: str | None = None
    own_power_upgrades: tuple[str, ...] = ()
    own_build_upgrades: tuple[str, ...] = ()
    known_opponent_upgrades: tuple[str, ...] = ()
    opponent_guardian: str | None = None
    opponent_archetype: str | None = None


STYLES = ("pressao", "previsao", "economia", "defesa", "sabotagem", "manipulacao", "preparo", "adaptacao")
ARCHETYPES = tuple(item.value for item in ArchetypeId)
UPGRADES = tuple(sorted(POWER_UPGRADES_BY_ID))
BUILD_UPGRADES = tuple(sorted(BUILD_UPGRADE_CATALOG))
ARTIFACTS = tuple(sorted(ARTIFACT_CATALOG))
GUARDIANS = tuple(sorted(GUARDIAN_ABILITIES))
ENCOUNTERS = tuple(sorted(ENCOUNTER_CONDITIONS))
DECISIONS = tuple(DecisionType)
EFFECT_POWERS = (P.ANCORA, P.ESCUDO_ARCANO, P.CATALISADOR, P.MARCA_DO_DESTINO)
LOG_TYPES = ("pass", "concentrate", "power_announced", "power_resolved", "reaction_blocked",
             "phase_advance", "showdown", "guardian_activation")
LOG_LENGTH = 8
FACE_WIDTH = 5
EFFECT_WIDTH = 2 + len(EFFECT_POWERS)
LOG_WIDTH = 5 + len(LOG_TYPES) + 2 * len(POWERS)

# Features are grouped in the same order as encode_observation.
OBS_DIM = (
    41 + len(DECISIONS) + len(Suit) + 4
    + (2 * PRIVATE_SLOTS + BOARD_SLOTS + DECK_SIZE + DECK_SIZE + 2) * FACE_WIDTH + 2 * DECK_SIZE
    + 6 * PRIVATE_SLOTS + BOARD_SLOTS
    + (FORMATION_SIZE + 4 + 3) * len(POWERS) + 3
    + len(POWERS) * 6 + EFFECT_SLOTS * EFFECT_WIDTH + LOG_LENGTH * LOG_WIDTH
    + 2 * len(ARTIFACTS) + 2 * len(UPGRADES) + len(BUILD_UPGRADES)
    + 2 * len(GUARDIANS) + len(ENCOUNTERS) + len(STYLES) + len(ARCHETYPES)
)


def _face(card: Card | None) -> list[float]:
    if card is None:
        return [0.0] * FACE_WIDTH
    return [card.rank / 14, *(float(card.suit == suit) for suit in Suit)]


def _bits(active, vocabulary) -> list[float]:
    return [float(item in active) for item in vocabulary]


def _cards(cards, slots: int) -> list[float]:
    return [x for slot in range(slots) for x in _face(cards[slot] if slot < len(cards) else None)]


def _events(view: LabAuthorizedView) -> list[float]:
    values = []
    for entry in reversed(view.public_log[-LOG_LENGTH:]):
        values.extend((
            1,
            0 if entry.actor_id is None else (1 if entry.actor_id == view.viewer_id else -1),
            (view.hand_number - entry.hand_number) / 8,
            (entry.target_slot + 1) / EFFECT_SLOTS if entry.target_slot is not None else 0,
            entry.cancelled,
            *_bits((entry.event_type,), LOG_TYPES),
            *_bits((entry.power_id,), POWERS),
            *_bits((entry.effective_power_id,), POWERS),
        ))
    return values + [0.0] * (LOG_WIDTH * LOG_LENGTH - len(values))


def encode_observation(view: LabAuthorizedView, dossier: DuelDossier = DuelDossier()) -> np.ndarray:
    """Encode only viewer-relative state, with stable positions for every legal operand."""
    import numpy as np

    grimoire = view.grimoire or {}
    evaluation = view.my_current_eval
    last = view.last_hand_result
    refill = view.arcana_refill or {}
    pact_me, pact_opp = view.pact_credits or (0, 0)
    values = [
        view.hand_number / 8, view.phase_index / 4,
        view.scores[0] / 3, view.scores[1] / 3, view.active_player_is_me,
        view.first_actor_of_phase_is_me, view.awaiting_next_hand, view.is_finished,
        view.my_arcana / 7, view.opp_arcana / 7, view.my_max_arcana / 7,
        (view.opp_max_arcana or view.config.max_arcana) / 7, view.my_focus / 3,
        view.opp_focus / 3, view.my_max_focus / 3, view.my_silenced, view.opp_silenced,
        view.my_acted_this_phase, view.opp_acted_this_phase, view.my_concentrated,
        view.opp_concentrated, view.my_powers_used / 10, view.opp_powers_used / 10,
        view.opp_discarded_private_count / DECK_SIZE, view.deck_remaining_count / DECK_SIZE,
        view.my_catalyst_charges / 3, view.opp_catalyst_charges / 3, pact_me / 3, pact_opp / 3,
        (view.my_concentrate_gain or 0) / 3, view.my_concentrate_preserves_focus,
        view.my_guardian_ready is True, view.opp_guardian_ready is True,
        (view.pending_choice_target_slot + 1) / PRIVATE_SLOTS if view.pending_choice_target_slot is not None else 0,
        (view.pending_reaction_target_slot + 1) / BOARD_SLOTS if view.pending_reaction_target_slot is not None else 0,
        view.pending_reaction_actor_is_me is True, view.can_concentrate,
        evaluation.normalized_strength if evaluation else 0,
        0 if last is None or last.winner == -1 else (1 if last.winner == view.viewer_id else -1),
        view.config.transmutacao_precisa_scry_pilot, last is not None,
        *_bits((view.decision_type,), DECISIONS), *_bits((view.pending_requested_suit,), tuple(s.code for s in Suit)),
    ]
    for side in ("me", "opponent"):
        values.extend((refill.get(side, {}).get("carried", 0) / 7, refill.get(side, {}).get("recovered", 0) / 7))
    for cards, slots in (
        (view.my_hand, PRIVATE_SLOTS), (view.opp_hand_visible, PRIVATE_SLOTS),
        (view.community, BOARD_SLOTS), (view.my_discarded_private, DECK_SIZE),
        (view.pending_choice_cards or (), 2),
    ):
        values.extend(_cards(cards, slots))
    predictions = {p.offset_from_top: p.card for p in view.deck_predictions}
    for slot in range(DECK_SIZE):
        values.extend(_face(predictions.get(slot)))
    for discards in (view.public_discard, view.known_opponent_discards):
        values.extend(_bits({card.id for card in discards}, range(DECK_SIZE)))
    for slots in (view.my_sealed_slots, view.opp_sealed_slots, view.my_sealed_opened_slots,
                  view.my_shielded_slots, view.opp_shielded_slots, view.my_known_by_opponent_slots):
        values.extend(_bits(slots, range(PRIVATE_SLOTS)))
    values.extend(_bits(view.anchored_community_slots, range(BOARD_SLOTS)))
    formation = grimoire.get("formation", ())
    for slot in range(FORMATION_SIZE):
        values.extend(_bits((P(formation[slot]),) if slot < len(formation) else (), POWERS))
    for powers in (view.my_used_powers, view.opp_used_powers, view.opp_known_powers,
                   (view.opp_last_non_mirror_power,), (view.pending_reaction_power,),
                   (view.pending_reaction_source_power,), (view.pending_reaction_allowed_power,)):
        values.extend(_bits(powers, POWERS))
    values.extend((bool(grimoire.get("can_swap")), bool(grimoire.get("confirmed")),
                   grimoire.get("next_swap_hand", 0) / 8))
    availability = {entry.power_id: entry for entry in view.power_availability}
    history = dict(view.opp_power_history)
    for power in POWERS:
        entry = availability.get(power)
        seen = history.get(power)
        values.extend((
            entry.effective_cost / 5 if entry else 0, entry.available if entry else False,
            entry.focus_discounted if entry else False, entry.catalyst_discounted if entry else False,
            entry.consumes_phase_action if entry else False,
            (seen + 1) / 8 if seen is not None else 0,
        ))
    effects = view.effects or ()
    for index in range(EFFECT_SLOTS):
        effect = effects[index] if index < len(effects) else None
        if effect:
            slot = effect["target_slot"]
            values.extend((
                1 if effect["owner_is_me"] else -1,
                (slot + 1) / BOARD_SLOTS if slot is not None else 0,
                *_bits((P(effect["power_id"]),), EFFECT_POWERS),
            ))
        else:
            values.extend([0.0] * EFFECT_WIDTH)
    values.extend(_events(view))
    for active, vocabulary in (
        (view.my_active_artifacts, ARTIFACTS), (view.opp_active_artifacts, ARTIFACTS),
        (dossier.own_power_upgrades, UPGRADES), (dossier.known_opponent_upgrades, UPGRADES),
        (dossier.own_build_upgrades, BUILD_UPGRADES),
        ((view.my_guardian_ability,), GUARDIANS), ((dossier.opponent_guardian,), GUARDIANS),
        ((dossier.encounter,), ENCOUNTERS), ((dossier.own_style,), STYLES),
        ((dossier.opponent_archetype,), ARCHETYPES),
    ):
        values.extend(_bits(active, vocabulary))
    assert len(values) == OBS_DIM, (len(values), OBS_DIM)
    return np.asarray(values, dtype=np.float32)
