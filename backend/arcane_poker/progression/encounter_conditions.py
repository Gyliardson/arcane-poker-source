"""Shared, previewable duel conditions for advanced Expeditions."""

from dataclasses import dataclass, replace

from arcane_poker.progression.modifiers import SeatBuildModifiers


@dataclass(frozen=True)
class EncounterCondition:
    name: str
    summary: str

    def to_public_dict(self) -> dict:
        return {"name": self.name, "summary": self.summary}


ENCOUNTER_CONDITIONS = {
    "opening_focus": EncounterCondition(
        "Selo de Abertura", "Ambos iniciam a primeira mão com pelo menos 1 Foco. Planeje uma primeira troca ou concentração.",
    ),
    "channel_focus": EncounterCondition(
        "Canal de Âmbar", "Concentrar preserva o Foco dos dois duelistas. A ação continua disponível nas mesmas condições.",
    ),
    "reserve_echo": EncounterCondition(
        "Eco da Reserva", "Uma troca do poder adaptável recupera até 1 Arcana adicional na mão seguinte para qualquer duelista.",
    ),
}


def with_encounter_condition(mods: SeatBuildModifiers, condition: str | None) -> SeatBuildModifiers:
    if condition == "opening_focus":
        return replace(mods, hand1_focus_bonus=max(1, mods.hand1_focus_bonus))
    if condition == "channel_focus":
        return replace(mods, concentrate_preserves_focus=True)
    if condition == "reserve_echo":
        return replace(mods, swap_recovery_bonus=max(1, mods.swap_recovery_bonus))
    return mods
