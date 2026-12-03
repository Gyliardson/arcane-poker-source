"""Between-encounter arcane events (after Encounters 2 and 4)."""

from __future__ import annotations

import random
from dataclasses import dataclass
from typing import List, Optional, Sequence

from arcane_poker.config.balance import POWER_SPECS, PowerId


@dataclass(frozen=True)
class EventChoice:
    choice_id: str
    title: str
    description: str
    effect_summary: str
    offered_power_id: Optional[PowerId] = None

    def to_dict(self) -> dict:
        return {
            "choice_id": self.choice_id,
            "title": self.title,
            "description": self.description,
            "effect_summary": self.effect_summary,
            "offered_power_id": self.offered_power_id.value if self.offered_power_id else None,
        }


@dataclass(frozen=True)
class ArcaneEvent:
    event_id: str
    title: str
    narrative: str
    choices: List[EventChoice]

    def to_dict(self) -> dict:
        return {
            "event_id": self.event_id,
            "title": self.title,
            "narrative": self.narrative,
            "choices": [c.to_dict() for c in self.choices],
        }


def generate_event(
    after_encounter: int,
    grimoire: Sequence[PowerId],
    unlocked_powers: Sequence[PowerId],
    lives: int,
    max_lives: int,
    rng: random.Random,
) -> ArcaneEvent:
    owned = set(grimoire)
    unowned = [p for p in unlocked_powers if p not in owned]
    offered = rng.choice(unowned) if unowned else None

    if after_encounter == 2:
        choices: List[EventChoice] = [
            EventChoice(
                choice_id="gain_reroll",
                title="Calibrar o Grimório",
                description="Reorganize seus selos de oferta para ganhar flexibilidade nas recompensas.",
                effect_summary="+1 Reroll de recompensa nesta run.",
            ),
            EventChoice(
                choice_id="vital_meditation",
                title="Meditação do Selo Vital",
                description="Recupere fôlego antes de entrar no Ato II.",
                effect_summary=(
                    "+1 Vida restaurada." if lives < max_lives else "Vidas cheias: recebe +1 Reroll extra."
                ),
            ),
        ]
        if offered is not None:
            spec = POWER_SPECS[offered]
            choices.append(
                EventChoice(
                    choice_id="arcane_exchange",
                    title=f"Altar da Troca: {spec.name}",
                    description=f"O altar oferece {spec.name} ({spec.summary}) em troca de um poder à sua escolha (ou adição se houver espaço).",
                    effect_summary=f"Adiciona ou troca por {spec.name}.",
                    offered_power_id=offered,
                )
            )
        return ArcaneEvent(
            event_id="santuario_ato1",
            title="Santuário entre Atos",
            narrative=(
                "Ao cruzar o portal para o Ato II, você encontra uma mesa de obsidiana iluminada por velas azuis. "
                "Três caminhos seguros se apresentam antes dos duelos mais complexos."
            ),
            choices=choices,
        )

    # After Encounter 4 (entering Act III)
    choices_act3: List[EventChoice] = [
        EventChoice(
            choice_id="scout_next_enemy",
            title="Lente do Conclave",
            description="Espione integralmente o grimório do próximo adversário antes do Ato III.",
            effect_summary="Revela os 3 poderes do Encontro 5 + concede +1 Reroll.",
        ),
        EventChoice(
            choice_id="vital_meditation",
            title="Chama Restauradora",
            description="Prepare-se para a reta final do Ato III e o Chefe.",
            effect_summary=(
                "+1 Vida restaurada (máx. 3)." if lives < max_lives else "Vidas cheias: recebe +2 Rerolls."
            ),
        ),
    ]
    if offered is not None:
        spec = POWER_SPECS[offered]
        choices_act3.append(
            EventChoice(
                choice_id="arcane_exchange",
                title=f"Relíquia do Véu: {spec.name}",
                description=f"Adquira {spec.name} ({spec.summary}) diretamente para o seu grimório.",
                effect_summary=f"Recebe {spec.name} (ou substitui se grimório cheio).",
                offered_power_id=offered,
            )
        )
    return ArcaneEvent(
        event_id="encruzilhada_ato3",
        title="Encruzilhada do Véu",
        narrative=(
            "O Ato III aguarda adiante. A pressão arcana na sala é palpável, mas você tem um momento "
            "para escolher uma preparação estratégica antes do confronto final."
        ),
        choices=choices_act3,
    )
