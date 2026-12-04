"""Action types, pending effects/choices, and power availability descriptors."""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import List, Optional, Tuple

from arcane_poker.player_text import message_fields
from arcane_poker.config.balance import PowerId
from arcane_poker.engine.cards import Card


class DecisionType(str, Enum):
    NORMAL = "normal"
    REACTION = "reaction"
    ESCOLHA_ARCANA = "escolha_arcana"
    ORACULO = "oraculo"
    INVESTIDA = "investida_arcana"
    TRANSMUTACAO_SCRY = "transmutacao_scry"
    HAND_COMPLETE = "hand_complete"
    MATCH_COMPLETE = "match_complete"


class ActionType(str, Enum):
    PASS = "pass"
    CONCENTRATE = "concentrate"
    USE_POWER = "use_power"
    REACT_PASS = "react_pass"
    REACT_POWER = "react_power"
    CHOOSE_ESCOLHA_ARCANA = "choose_escolha_arcana"
    CHOOSE_ORACULO_ORDER = "choose_oraculo_order"
    CHOOSE_INVESTIDA = "choose_investida"
    CHOOSE_TRANSMUTACAO_SCRY = "choose_transmutacao_scry"


@dataclass(frozen=True)
class Action:
    """Atomic deterministic action accepted by MatchEngine.step()."""

    type: ActionType
    power_id: Optional[PowerId] = None
    # Target slots depending on power:
    # - transmutacao / escudo_arcano: target_slot in {0, 1} (own private slot)
    # - olho_arcano / desorientar: target_slot in {0, 1} (opponent private slot)
    # - reescrever_destino / ancora: target_slot in {0..len(community)-1} (community slot)
    # - eco_do_passado: target_slot in {0, 1} (own private slot), secondary_index in {0..len(discarded)-1}
    # - choose_escolha_arcana: target_slot in {0, 1} (own private slot), secondary_index in {0, 1} (drawn card idx)
    # - choose_oraculo_order: secondary_index in {0 (keep), 1 (swap)}
    target_slot: Optional[int] = None
    secondary_index: Optional[int] = None

    def to_dict(self) -> dict:
        return {
            "type": self.type.value,
            "power_id": self.power_id.value if self.power_id else None,
            "target_slot": self.target_slot,
            "secondary_index": self.secondary_index,
        }

    @classmethod
    def from_dict(cls, data: dict) -> "Action":
        pid = PowerId(data["power_id"]) if data.get("power_id") else None
        return cls(
            type=ActionType(data["type"]),
            power_id=pid,
            target_slot=data.get("target_slot"),
            secondary_index=data.get("secondary_index"),
        )


@dataclass
class PendingEffect:
    """An announced offensive/board power awaiting optional opponent defensive reaction."""

    actor_id: int
    source_power_id: PowerId          # Actual power slot activated (could be ESPELHO)
    effective_power_id: PowerId       # Underlying power being resolved (e.g. DESORIENTAR)
    target_slot: int
    reactor_id: int
    allowed_reaction_power: Optional[PowerId]  # Private to the defender
    cost_paid: Optional[int] = None
    secondary_index: Optional[int] = None
    reaction_options: Tuple[Tuple[PowerId, int], ...] = ()

    def to_dict(self) -> dict:
        return {
            "actor_id": self.actor_id,
            "source_power_id": self.source_power_id.value,
            "effective_power_id": self.effective_power_id.value,
            "target_slot": self.target_slot,
            "reactor_id": self.reactor_id,
            "allowed_reaction_power": self.allowed_reaction_power.value if self.allowed_reaction_power else None,
            "cost_paid": self.cost_paid,
        }


@dataclass
class PendingChoice:
    """Private multi-step resolution for Escolha Arcana or Oráculo."""

    actor_id: int
    choice_type: DecisionType  # ESCOLHA_ARCANA or ORACULO
    source_power_id: PowerId
    cards: Tuple[Card, ...]  # Drawn cards, peeked top-2 cards, or Transmutacao Precisa top card
    cards_removed_from_deck: bool  # True only for staged draws
    target_slot: Optional[int] = None


@dataclass(frozen=True)
class PowerAvailability:
    power_id: PowerId
    available: bool
    effective_cost: int
    focus_discounted: bool
    copied_power_id: Optional[PowerId] = None
    disabled_reason: Optional[str] = None
    legal_actions: Tuple[Action, ...] = field(default_factory=tuple)
    consumes_phase_action: bool = True
    catalyst_discounted: bool = False

    def to_dict(self) -> dict:
        return {
            "power_id": self.power_id.value,
            "available": self.available,
            "effective_cost": self.effective_cost,
            "focus_discounted": self.focus_discounted,
            **({"catalyst_discounted": True} if self.catalyst_discounted else {}),
            "copied_power_id": self.copied_power_id.value if self.copied_power_id else None,
            "disabled_reason": self.disabled_reason,
            **message_fields(self.disabled_reason, "disabled_reason"),
            "legal_actions": [a.to_dict() for a in self.legal_actions],
            "consumes_phase_action": self.consumes_phase_action,
        }


class IllegalActionError(ValueError):
    """Raised when an invalid action is submitted to MatchEngine; state remains unchanged."""
