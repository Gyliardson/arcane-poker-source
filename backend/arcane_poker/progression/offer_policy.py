"""Availability parameters for an individual reward or merchant stock."""
from dataclasses import dataclass

ADVANCED_ARTIFACTS = frozenset({
    "ampulheta_da_convergencia", "grimorio_fluido", "selo_do_sabotador",
})


@dataclass(frozen=True)
class OfferPolicy:
    advanced: bool = False
    prioritize_advanced: bool = False
    specialize: bool = True
    merchant_slots: int = 1
