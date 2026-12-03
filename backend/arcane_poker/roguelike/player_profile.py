"""Local non-cheating behavioral observation profile of the human player.

Tracks ONLY public tendencies (power frequency, category affinity, Concentrate rate,
reaction frequency, Arcana expenditure) so adaptive AI features never peek at hidden state.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Dict, List

from arcane_poker.config.balance import POWER_SPECS, PowerCategory, PowerId
from arcane_poker.engine.actions import Action, ActionType


@dataclass
class PlayerBehaviorProfile:
    total_actions: int = 0
    passes: int = 0
    concentrates: int = 0
    power_activations: int = 0
    reactions_triggered: int = 0
    reaction_opportunities: int = 0
    category_counts: Dict[str, int] = field(
        default_factory=lambda: {c.value: 0 for c in PowerCategory}
    )
    power_counts: Dict[str, int] = field(default_factory=dict)

    def record_action(self, action: Action) -> None:
        self.total_actions += 1
        if action.type == ActionType.PASS:
            self.passes += 1
        elif action.type == ActionType.CONCENTRATE:
            self.concentrates += 1
        elif action.type == ActionType.REACT_PASS:
            self.reaction_opportunities += 1
        elif action.type == ActionType.REACT_POWER and action.power_id is not None:
            self.reaction_opportunities += 1
            self.reactions_triggered += 1
            self.power_activations += 1
            self._inc_power(action.power_id)
        elif action.type == ActionType.USE_POWER and action.power_id is not None:
            self.power_activations += 1
            self._inc_power(action.power_id)

    def _inc_power(self, power_id: PowerId) -> None:
        key = power_id.value
        self.power_counts[key] = self.power_counts.get(key, 0) + 1
        cat = POWER_SPECS[power_id].category.value
        self.category_counts[cat] = self.category_counts.get(cat, 0) + 1

    def to_feature_vector(self) -> List[float]:
        """Return 6 normalized public behavioral features in [0.0, 1.0]."""
        tot = max(1, self.total_actions)
        p_tot = max(1, self.power_activations)
        r_opp = max(1, self.reaction_opportunities)
        return [
            min(1.0, self.power_activations / tot),
            min(1.0, self.concentrates / tot),
            min(1.0, self.category_counts.get(PowerCategory.MANIPULATION.value, 0) / p_tot),
            min(1.0, self.category_counts.get(PowerCategory.INFORMATION.value, 0) / p_tot),
            min(1.0, self.category_counts.get(PowerCategory.INTERFERENCE.value, 0) / p_tot),
            min(1.0, self.reactions_triggered / r_opp),
        ]

    def summary_dict(self) -> dict:
        tot = max(1, self.total_actions)
        top_powers = sorted(self.power_counts.items(), key=lambda kv: kv[1], reverse=True)[:5]
        return {
            "total_actions": self.total_actions,
            "power_rate": round(self.power_activations / tot, 3),
            "concentrate_rate": round(self.concentrates / tot, 3),
            "reaction_rate": round(
                self.reactions_triggered / max(1, self.reaction_opportunities), 3
            ),
            "category_counts": dict(self.category_counts),
            "top_powers": [{"power_id": k, "count": v} for k, v in top_powers],
        }

    def to_dict(self) -> dict:
        return {
            "total_actions": self.total_actions,
            "passes": self.passes,
            "concentrates": self.concentrates,
            "power_activations": self.power_activations,
            "reactions_triggered": self.reactions_triggered,
            "reaction_opportunities": self.reaction_opportunities,
            "category_counts": dict(self.category_counts),
            "power_counts": dict(self.power_counts),
        }

    @classmethod
    def from_dict(cls, data: dict) -> "PlayerBehaviorProfile":
        if not data:
            return cls()
        return cls(
            total_actions=int(data.get("total_actions", 0)),
            passes=int(data.get("passes", 0)),
            concentrates=int(data.get("concentrates", 0)),
            power_activations=int(data.get("power_activations", 0)),
            reactions_triggered=int(data.get("reactions_triggered", 0)),
            reaction_opportunities=int(data.get("reaction_opportunities", 0)),
            category_counts=dict(
                data.get("category_counts", {c.value: 0 for c in PowerCategory})
            ),
            power_counts=dict(data.get("power_counts", {})),
        )
