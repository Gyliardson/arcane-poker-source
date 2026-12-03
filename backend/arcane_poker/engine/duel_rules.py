"""Rules shared by both seats of the experimental Arcane Duel."""

from typing import Literal


ConcentrateMode = Literal["once", "capacity", "spend_focus"]
P02_WINS_TO_FINISH = 3
P02_HAND_LIMIT = 8
P02_ARCANA_RECOVERY = 3
P02_CONCENTRATE_MODE: ConcentrateMode = "spend_focus"


def deal_arcana(initial: int, capacity: int, recovery: int | None, remaining: int) -> tuple[int, int]:
    """Return the opening balance and effective recovery of a new hand."""
    if recovery is None:
        return initial, 0
    recovered = min(recovery, capacity - remaining)
    return remaining + recovered, recovered
