"""The six-power formation and private choices between completed hands."""

from dataclasses import dataclass, field

from arcane_poker.config.balance import PowerId

ACTIVE_COUNT = 4
FORMATION_SIZE = 6
ADAPTABLE_SLOT = 3
MINIMUM_HANDS = 2
HOMOLOGATED_MINIMUM_HANDS = 1


@dataclass
class Grimoire:
    formation: tuple[PowerId, ...]
    next_swap_after: int = 0
    # The completed hand number is zero-based, like the match trace.
    confirmations: dict[int, PowerId | None] = field(default_factory=dict)
    minimum_hands: int = HOMOLOGATED_MINIMUM_HANDS

    @property
    def active(self) -> tuple[PowerId, ...]:
        return self.formation[:ACTIVE_COUNT]

    @property
    def reserves(self) -> tuple[PowerId, ...]:
        return self.formation[ACTIVE_COUNT:]

    def apply(self, hand_number: int) -> None:
        reserve = self.confirmations[hand_number]
        if reserve is None:
            return
        slots = list(self.formation)
        index = slots.index(reserve, ACTIVE_COUNT)
        slots[ADAPTABLE_SLOT], slots[index] = slots[index], slots[ADAPTABLE_SLOT]
        self.formation = tuple(slots)
        self.next_swap_after = hand_number + self.minimum_hands
