"""Guided initial grimoire construction: Starting Cores + 3 coherent complementary offers."""

from __future__ import annotations

import random
from dataclasses import dataclass
from typing import Dict, List, Sequence, Tuple

from arcane_poker.config.balance import PowerCategory, PowerId
from arcane_poker.lab.grimoire import FORMATION_SIZE
from arcane_poker.lab.power_catalog import GRIMOIRE_CONDITION, power_ids, power_spec
from arcane_poker.progression.models import PowerInventory, RunBuildState

INITIAL_FRAGMENTS = 40
INITIAL_LIVES = 3

# High-ceiling powers withheld from guaranteed turn-1 completion so the build evolves during the run.
CAPSTONE_POWERS: frozenset[PowerId] = frozenset({
    PowerId.ORACULO,
    PowerId.ESCOLHA_ARCANA,
    PowerId.REESCREVER_DESTINO,
    PowerId.ECO_DO_PASSADO,
    PowerId.TRANSPOSICAO_ARCANA,
})


@dataclass(frozen=True)
class StartingCoreSpec:
    core_id: str
    name: str
    playstyle: str
    summary: str
    powers: Tuple[PowerId, PowerId, PowerId]

    def to_dict(self) -> dict:
        return {
            "core_id": self.core_id,
            "name": self.name,
            "playstyle": self.playstyle,
            "summary": self.summary,
            "powers": [p.value for p in self.powers],
        }


STARTING_CORES: Dict[str, StartingCoreSpec] = {
    "nucleo_vidente": StartingCoreSpec(
        core_id="nucleo_vidente",
        name="Núcleo do Vidente",
        playstyle="Informação e Precisão",
        summary="Lê o topo do baralho e a mão rival para transformar Foco em trocas precisas.",
        powers=(PowerId.PRESSAGIO, PowerId.OLHO_ARCANO, PowerId.TRANSMUTACAO),
    ),
    "nucleo_cadinho": StartingCoreSpec(
        core_id="nucleo_cadinho",
        name="Núcleo do Cadinho",
        playstyle="Abertura e Remodelagem",
        summary="Acelera a mão inicial com Investida e sustenta trocas protegidas por Escudo.",
        powers=(PowerId.INVESTIDA_ARCANA, PowerId.TRANSMUTACAO, PowerId.ESCUDO_ARCANO),
    ),
    "nucleo_balanca": StartingCoreSpec(
        core_id="nucleo_balanca",
        name="Núcleo da Balança",
        playstyle="Economia de Fases",
        summary="Prepara descontos para fases seguintes enquanto ancora cartas-chave da mesa.",
        powers=(PowerId.CATALISADOR, PowerId.PRESSAGIO, PowerId.ANCORA),
    ),
    "nucleo_sabotador": StartingCoreSpec(
        core_id="nucleo_sabotador",
        name="Núcleo do Sabotador",
        playstyle="Pressão e Perturbação",
        summary="Descobre as forças do rival antes de forçar descartes e resguardar suas peças.",
        powers=(PowerId.OLHO_ARCANO, PowerId.DESORIENTAR, PowerId.ESCUDO_ARCANO),
    ),
    "nucleo_pacto": StartingCoreSpec(
        core_id="nucleo_pacto",
        name="Núcleo do Pacto",
        playstyle="Risco e Arcana",
        summary="Converte sacrifícios no Despertar em fôlego de Arcana e ajustes na própria mão.",
        powers=(PowerId.PACTO_ARCANO, PowerId.ESCUDO_ARCANO, PowerId.TRANSMUTACAO),
    ),
    "nucleo_sentinela": StartingCoreSpec(
        core_id="nucleo_sentinela",
        name="Núcleo da Sentinela",
        playstyle="Defesa e Rastreio",
        summary="Combina proteções de mão e mesa com Marca do Destino para punir trocas rivais.",
        powers=(PowerId.ESCUDO_ARCANO, PowerId.ANCORA, PowerId.MARCA_DO_DESTINO),
    ),
    "nucleo_espelho": StartingCoreSpec(
        core_id="nucleo_espelho",
        name="Núcleo do Espelho",
        playstyle="Reatividade e Controle",
        summary="Responde aos planos do oponente copiando e dissipando efeitos ativos.",
        powers=(PowerId.PRESSAGIO, PowerId.ESPELHO, PowerId.DISSIPACAO),
    ),
    "nucleo_fluxo": StartingCoreSpec(
        core_id="nucleo_fluxo",
        name="Núcleo do Fluxo",
        playstyle="Ritmo e Bloqueio",
        summary="Abre com Investida e Catalisador enquanto controla o tempo rival com Silêncio.",
        powers=(PowerId.CATALISADOR, PowerId.INVESTIDA_ARCANA, PowerId.SILENCIO),
    ),
}

ORDERED_CORE_IDS: Tuple[str, ...] = tuple(STARTING_CORES.keys())


def create_starter_build(initial_fragments: int = INITIAL_FRAGMENTS) -> RunBuildState:
    return RunBuildState(
        inventory=PowerInventory(),
        fragments=initial_fragments,
    )


def generate_core_offers(rng: random.Random) -> List[StartingCoreSpec]:
    """Select 3 distinct Starting Cores deterministically for a new run."""
    ids = list(ORDERED_CORE_IDS)
    rng.shuffle(ids)
    return [STARTING_CORES[cid] for cid in ids[:3]]


def apply_starter_core(build: RunBuildState, core_id: str) -> None:
    if core_id not in STARTING_CORES:
        raise ValueError(f"Núcleo inicial desconhecido: {core_id}")
    if build.inventory.collection:
        raise ValueError("O núcleo inicial já foi selecionado nesta jornada.")
    core = STARTING_CORES[core_id]
    build.inventory.collection = list(core.powers)
    build.validate()


def generate_starter_draft_offer(
    step: int,
    owned_powers: Sequence[PowerId],
    rng: random.Random,
) -> List[dict]:
    """Generate 3 coherent complementary options for starter draft steps 0, 1, or 2."""
    owned = set(owned_powers)
    all_18 = list(power_ids(GRIMOIRE_CONDITION))
    unowned = [p for p in all_18 if p not in owned]

    if step == 0:
        # Step 0: Solidify opening / hand manipulation or info support (non-capstone)
        role = "complemento_tatico"
        label = "Complemento Inicial"
        preferred = [
            p for p in unowned
            if p not in CAPSTONE_POWERS
            and power_spec(p, GRIMOIRE_CONDITION).category in (PowerCategory.MANIPULATION, PowerCategory.INFORMATION)
        ]
        fallback = [p for p in unowned if p not in CAPSTONE_POWERS]
        pool = preferred if len(preferred) >= 3 else (preferred + [p for p in fallback if p not in preferred])
        rng.shuffle(pool)
        chosen = pool[:3]
    elif step == 1:
        # Step 1: Cover missing Protection or Interference gaps (non-capstone)
        role = "equilibrio_defensivo"
        label = "Proteção ou Interferência"
        preferred = [
            p for p in unowned
            if p not in CAPSTONE_POWERS
            and power_spec(p, GRIMOIRE_CONDITION).category in (PowerCategory.PROTECTION, PowerCategory.INTERFERENCE)
        ]
        fallback = [p for p in unowned if p not in CAPSTONE_POWERS]
        pool = preferred if len(preferred) >= 3 else (preferred + [p for p in fallback if p not in preferred])
        rng.shuffle(pool)
        chosen = pool[:3]
    elif step == 2:
        # Step 2: 2 non-capstone tactical options + at most 1 capstone teaser so full build still awaits growth
        role = "especializacao_inicial"
        label = "Especialização de Reserva"
        non_caps = [p for p in unowned if p not in CAPSTONE_POWERS]
        caps = [p for p in unowned if p in CAPSTONE_POWERS]
        rng.shuffle(non_caps)
        rng.shuffle(caps)
        chosen = non_caps[:2] + (caps[:1] if caps else non_caps[2:3])
        rng.shuffle(chosen)
    else:
        raise ValueError(f"Etapa de construção inicial inválida: {step}")

    offers: List[dict] = []
    for p in chosen:
        sp = power_spec(p, GRIMOIRE_CONDITION)
        offers.append({
            "power_id": p.value,
            "slot_role": role,
            "reason": f"{label} ({sp.category.value})",
        })
    return offers


def apply_starter_draft_pick(build: RunBuildState, offered_ids: Sequence[PowerId], power_id: PowerId) -> bool:
    """Append picked power; returns True when the 6-power initial grimoire is complete."""
    if power_id not in offered_ids:
        raise ValueError("Poder escolhido não pertence à oferta inicial atual.")
    if power_id in build.inventory.collection:
        raise ValueError("Poder já pertence ao grimório inicial.")
    build.inventory.collection.append(power_id)
    if len(build.inventory.collection) == FORMATION_SIZE:
        build.inventory.grimoire = tuple(build.inventory.collection)
    build.validate()
    return len(build.inventory.collection) == FORMATION_SIZE
