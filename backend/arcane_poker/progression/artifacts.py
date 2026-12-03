"""Catalog of 12 distinctive Passive Artifacts for Arcane Poker (P04)."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, Tuple

GLOBAL_MAX_ARCANA_CAP = 7
MAX_EQUIPPED_ARTIFACTS = 4


@dataclass(frozen=True)
class ArtifactSpec:
    artifact_id: str
    name: str
    category: str  # "economia" | "destino" | "informacao" | "protecao" | "interferencia" | "sinergia" | "adaptacao" | "risco" | "jornada"
    price: int
    summary: str
    rules_detail: str
    synergy_tags: Tuple[str, ...]

    def to_dict(self) -> dict:
        return {
            "artifact_id": self.artifact_id,
            "name": self.name,
            "category": self.category,
            "price": self.price,
            "summary": self.summary,
            "rules_detail": self.rules_detail,
            "synergy_tags": list(self.synergy_tags),
        }


ARTIFACT_CATALOG: Dict[str, ArtifactSpec] = {
    "reservatorio_arcano": ArtifactSpec(
        artifact_id="reservatorio_arcano",
        name="Reservatório Arcano",
        category="economia",
        price=65,
        summary="Capacidade máxima de Arcana +1 e +1 Arcana inicial na 1ª mão.",
        rules_detail=(
            "Aumenta sua capacidade máxima de Arcana em +1 (até o teto global de 7) e "
            "concede +1 Arcana na abertura da primeira mão de cada duelo."
        ),
        synergy_tags=("arcana", "economia", "abertura"),
    ),
    "ressonancia_do_destino": ArtifactSpec(
        artifact_id="ressonancia_do_destino",
        name="Ressonância do Destino",
        category="destino",
        price=60,
        summary="Ao abrir sua Carta Selada, ganha +1 Arcana e +1 Foco.",
        rules_detail=(
            "Sempre que sua Carta Selada for aberta durante a mão, recupera +1 Arcana "
            "(dentro da capacidade) e concede +1 Foco Arcano."
        ),
        synergy_tags=("selada", "foco", "convergencia"),
    ),
    "meditacao_profunda": ArtifactSpec(
        artifact_id="meditacao_profunda",
        name="Meditação Profunda",
        category="economia",
        price=65,
        summary="Concentrar concede +2 Arcana e não consome o Foco ativo.",
        rules_detail=(
            "Transforma Concentrar em uma ferramenta de acúmulo superior: passa a conceder "
            "+2 Arcana (respeitando sua capacidade) e preserva seu Foco Arcano ativo."
        ),
        synergy_tags=("concentrar", "foco", "economia"),
    ),
    "fluxo_residual": ArtifactSpec(
        artifact_id="fluxo_residual",
        name="Fluxo Residual",
        category="economia",
        price=60,
        summary="Terminar a mão com 2+ Arcana concede +1 recuperação e +1 Foco na seguinte.",
        rules_detail=(
            "Recompensa economia paciente: ao encerrar uma mão com pelo menos 2 de Arcana restante, "
            "inicia a mão seguinte com +1 recuperação extra e +1 Foco Arcano."
        ),
        synergy_tags=("economia", "foco", "controle"),
    ),
    "pacto_carmesim": ArtifactSpec(
        artifact_id="pacto_carmesim",
        name="Pacto Carmesim",
        category="risco",
        price=55,
        summary="1ª Manipulação por mão custa -1 (mín. 1) e Mão 1 +1 Arcana; recuperação -1.",
        rules_detail=(
            "Acelera builds ofensivas de cartas: +1 Arcana na 1ª mão do duelo e a primeira magia "
            "de Manipulação em cada mão custa 1 a menos (mínimo 1). Em troca, sua recuperação "
            "entre mãos cai em 1."
        ),
        synergy_tags=("manipulacao", "desconto", "risco"),
    ),
    "lente_astral": ArtifactSpec(
        artifact_id="lente_astral",
        name="Lente Astral",
        category="informacao",
        price=60,
        summary="Espia o topo no Despertar e a 1ª magia de Informação por mão reembolsa 1 Arcana.",
        rules_detail=(
            "No início do Despertar, revela privadamente a carta no topo do baralho. Além disso, "
            "sua primeira conjuração de Informação em cada mão reembolsa +1 Arcana."
        ),
        synergy_tags=("informacao", "baralho", "reembolso"),
    ),
    "egide_recursiva": ArtifactSpec(
        artifact_id="egide_recursiva",
        name="Égide Recursiva",
        category="protecao",
        price=55,
        summary="Bloquear magia rival com Reação Defensiva concede +1 Arcana e +1 Foco.",
        rules_detail=(
            "Transforma defesas bem-sucedidas em contra-ataque: sempre que bloquear um poder rival "
            "com Escudo Arcano ou Âncora em reação, ganha +1 Arcana e +1 Foco."
        ),
        synergy_tags=("reacao", "protecao", "foco"),
    ),
    "cadinho_duplo": ArtifactSpec(
        artifact_id="cadinho_duplo",
        name="Cadinho Duplo",
        category="sinergia",
        price=65,
        summary="2ª magia da mão concede +1 Foco; 3ª magia concede +1 Arcana.",
        rules_detail=(
            "Premia sequências bem planejadas dentro da mesma mão: sua segunda conjuração ativa "
            "+1 Foco e a terceira devolve +1 Arcana (dentro da capacidade)."
        ),
        synergy_tags=("combo", "foco", "reuso"),
    ),
    "grimorio_fluido": ArtifactSpec(
        artifact_id="grimorio_fluido",
        name="Grimório Fluido",
        category="adaptacao",
        price=55,
        summary="Trocar o poder adaptável entre mãos concede +1 recuperação e +1 Foco.",
        rules_detail=(
            "Valoriza o espaço adaptável 3+1+2: sempre que você substituir o poder adaptável por uma "
            "reserva entre mãos, ganha +1 de recuperação de Arcana e +1 Foco na mão seguinte."
        ),
        synergy_tags=("adaptacao", "grimorio", "foco"),
    ),
    "selo_do_sabotador": ArtifactSpec(
        artifact_id="selo_do_sabotador",
        name="Selo do Sabotador",
        category="interferencia",
        price=55,
        summary="A 1ª magia de Interferência em cada mão custa -1 Arcana (mín. 1).",
        rules_detail=(
            "Reduz em 1 o custo da primeira magia da escola de Interferência que você conjurar em "
            "cada mão (respeitando o mínimo de 1 Arcana)."
        ),
        synergy_tags=("interferencia", "desconto"),
    ),
    "amuleto_do_mercador": ArtifactSpec(
        artifact_id="amuleto_do_mercador",
        name="Amuleto do Mercador",
        category="jornada",
        price=60,
        summary="+10 Fragmentos por duelo, 20% de desconto no Mercador e +1 reroll por visita.",
        rules_detail=(
            "Artefato econômico da jornada: rende +10 Fragmentos Arcanos extras após cada confronto, "
            "reduz preços do Mercador em 20% e concede +1 reroll gratuito ao abrir recompensas ou lojas."
        ),
        synergy_tags=("economia", "mercador", "reroll"),
    ),
    "ampulheta_da_convergencia": ArtifactSpec(
        artifact_id="ampulheta_da_convergencia",
        name="Ampulheta da Convergência",
        category="destino",
        price=75,
        summary="Sua Carta Selada abre privadamente na Revelação, uma fase antes.",
        rules_detail=(
            "Antecipa a abertura da sua Carta Selada para a fase de Revelação (apenas para você), "
            "liberando informação de composição 2+3 e alvos antes do adversário."
        ),
        synergy_tags=("selada", "tempo", "2+3"),
    ),
}

ORDERED_ARTIFACT_IDS: Tuple[str, ...] = tuple(ARTIFACT_CATALOG.keys())
