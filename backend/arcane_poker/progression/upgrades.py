"""Strategic Power Upgrades (with branching specializations) and Build Capacity Upgrades (P04)."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, Tuple

PRECISE_TRANSMUTATION_JOURNEY_SUMMARY = (
    "Após a troca, observe a próxima carta em segredo e escolha mantê-la no topo ou enviá-la ao fundo."
)


@dataclass(frozen=True)
class PowerUpgradeSpec:
    upgrade_id: str
    power_id: str
    name: str
    path_label: str
    price: int
    summary: str

    def to_dict(self) -> dict:
        return {
            "upgrade_id": self.upgrade_id,
            "power_id": self.power_id,
            "name": self.name,
            "path_label": self.path_label,
            "price": self.price,
            "summary": self.summary,
        }


@dataclass(frozen=True)
class BuildUpgradeSpec:
    upgrade_id: str
    name: str
    price: int
    summary: str

    def to_dict(self) -> dict:
        return {
            "upgrade_id": self.upgrade_id,
            "name": self.name,
            "price": self.price,
            "summary": self.summary,
        }


POWER_UPGRADE_CATALOG: Dict[str, Tuple[PowerUpgradeSpec, ...]] = {
    # 6 Flagship powers with 2 branching specialization paths
    "investida_arcana": (
        PowerUpgradeSpec(
            "investida_fluida",
            "investida_arcana",
            "Investida Fluida",
            "Caminho A · Cadência",
            40,
            "Custa apenas 1 Arcana tanto no Despertar quanto na Revelação.",
        ),
        PowerUpgradeSpec(
            "investida_focada",
            "investida_arcana",
            "Investida Focada",
            "Caminho B · Sinergia",
            45,
            "Concede +1 Foco Arcano após concluir a substituição.",
        ),
    ),
    "catalisador": (
        PowerUpgradeSpec(
            "catalisador_triplo",
            "catalisador",
            "Catalisador Triplo",
            "Caminho A · Carga",
            45,
            "Instala 3 cargas de desconto em vez de 2.",
        ),
        PowerUpgradeSpec(
            "catalisador_flexivel",
            "catalisador",
            "Catalisador Flexível",
            "Caminho B · Janela",
            40,
            "Pode ser conjurado tanto no Despertar quanto na Revelação.",
        ),
    ),
    "transmutacao": (
        PowerUpgradeSpec(
            "transmutacao_precisa",
            "transmutacao",
            "Transmutação Precisa",
            "Caminho A · Clarividência",
            45,
            "Após trocar sua carta, revela privadamente o novo topo do baralho.",
        ),
        PowerUpgradeSpec(
            "transmutacao_eficiente",
            "transmutacao",
            "Transmutação Eficiente",
            "Caminho B · Economia",
            40,
            "Reduz o custo base de 2 para 1 Arcana.",
        ),
    ),
    "escolha_arcana": (
        PowerUpgradeSpec(
            "escolha_economica",
            "escolha_arcana",
            "Escolha Econômica",
            "Caminho A · Economia",
            45,
            "Reduz o custo base de 3 para 2 Arcana.",
        ),
        PowerUpgradeSpec(
            "escolha_clarividente",
            "escolha_arcana",
            "Escolha Clarividente",
            "Caminho B · Foco",
            50,
            "Concede +1 Foco Arcano ao concluir a escolha.",
        ),
    ),
    "reescrever_destino": (
        PowerUpgradeSpec(
            "reescrita_fluida",
            "reescrever_destino",
            "Reescrita Fluida",
            "Caminho A · Economia",
            45,
            "Reduz o custo base de 3 para 2 Arcana.",
        ),
        PowerUpgradeSpec(
            "reescrita_ancorada",
            "reescrever_destino",
            "Reescrita Ancorada",
            "Caminho B · Controle",
            50,
            "Ancora automaticamente a nova carta comunitária revelada.",
        ),
    ),
    "pacto_arcano": (
        PowerUpgradeSpec(
            "pacto_generoso",
            "pacto_arcano",
            "Pacto Generoso",
            "Caminho A · Retorno",
            45,
            "Recupera +3 Arcana na Revelação em vez de +2.",
        ),
        PowerUpgradeSpec(
            "pacto_amplo",
            "pacto_arcano",
            "Pacto Amplo",
            "Caminho B · Foco",
            45,
            "Pode ser conjurado mesmo com Arcana cheia e concede +1 Foco.",
        ),
    ),
    # 12 remaining powers (1 focused strategic upgrade each)
    "pressagio": (
        PowerUpgradeSpec(
            "pressagio_profundo",
            "pressagio",
            "Presságio Profundo",
            "Aprimoramento",
            40,
            "Observa as duas próximas cartas do topo do baralho em vez de uma.",
        ),
    ),
    "olho_arcano": (
        PowerUpgradeSpec(
            "olho_penetrante",
            "olho_arcano",
            "Olho Penetrante",
            "Aprimoramento",
            40,
            "Fica disponível em todas as 5 fases; se já tiver Foco máximo, reembolsa +1 Arcana.",
        ),
    ),
    "oraculo": (
        PowerUpgradeSpec(
            "oraculo_eficiente",
            "oraculo",
            "Oráculo Eficiente",
            "Aprimoramento",
            45,
            "Reduz o custo base de 3 para 2 Arcana e concede +1 Foco após ordenar.",
        ),
    ),
    "eco_do_passado": (
        PowerUpgradeSpec(
            "eco_economico",
            "eco_do_passado",
            "Eco Econômico",
            "Aprimoramento",
            40,
            "Reduz o custo base de 2 para 1 Arcana e preserva Escudo no espaço recuperado.",
        ),
    ),
    "escudo_arcano": (
        PowerUpgradeSpec(
            "escudo_reflexivo",
            "escudo_arcano",
            "Escudo Reflexivo",
            "Aprimoramento",
            40,
            "Concede +1 Foco Arcano sempre que proteger uma carta (preventivo ou reação).",
        ),
    ),
    "ancora": (
        PowerUpgradeSpec(
            "ancora_eficiente",
            "ancora",
            "Âncora Eficiente",
            "Aprimoramento",
            40,
            "Reduz o custo base de 2 para 1 Arcana (inclusive em reações defensivas).",
        ),
    ),
    "desorientar": (
        PowerUpgradeSpec(
            "desorientar_eficiente",
            "desorientar",
            "Desorientar Eficiente",
            "Aprimoramento",
            45,
            "Reduz o custo base de 3 para 2 Arcana.",
        ),
    ),
    "silencio": (
        PowerUpgradeSpec(
            "silencio_preciso",
            "silencio",
            "Silêncio Preciso",
            "Aprimoramento",
            45,
            "Concede +1 Foco e reembolsa +1 Arcana se o rival possuir 3+ Arcana.",
        ),
    ),
    "espelho": (
        PowerUpgradeSpec(
            "espelho_adaptado",
            "espelho",
            "Espelho Adaptado",
            "Aprimoramento",
            45,
            "Reduz o custo mínimo de 2 para 1 e aplica desconto de Foco ao copiar Manipulação.",
        ),
    ),
    "marca_do_destino": (
        PowerUpgradeSpec(
            "marca_lucrativa",
            "marca_do_destino",
            "Marca Lucrativa",
            "Aprimoramento",
            40,
            "Concede +1 Foco ao instalar e +1 Arcana quando a Marca for disparada.",
        ),
    ),
    "dissipacao": (
        PowerUpgradeSpec(
            "dissipacao_eficiente",
            "dissipacao",
            "Dissipação Eficiente",
            "Aprimoramento",
            45,
            "Ao dissipar um efeito do adversário, ganha +1 Foco e +1 Arcana.",
        ),
    ),
    "transposicao_arcana": (
        PowerUpgradeSpec(
            "transposicao_maestral",
            "transposicao_arcana",
            "Transposição Maestral",
            "Aprimoramento",
            55,
            "Aceita descontos de Foco/Catalisador e permite até 2 tentativas por mão.",
        ),
    ),
}

POWER_UPGRADES_BY_ID: Dict[str, PowerUpgradeSpec] = {
    spec.upgrade_id: spec
    for specs in POWER_UPGRADE_CATALOG.values()
    for spec in specs
}

BUILD_UPGRADE_CATALOG: Dict[str, BuildUpgradeSpec] = {
    "capacidade_arcana_plus": BuildUpgradeSpec(
        "capacidade_arcana_plus",
        "Capacidade Arcana +1",
        55,
        "Aumenta permanentemente sua reserva máxima de Arcana em +1 (até o teto de 7).",
    ),
    "recuperacao_arcana_plus": BuildUpgradeSpec(
        "recuperacao_arcana_plus",
        "Recuperação entre Mãos +1",
        55,
        "Aumenta permanentemente sua recuperação de Arcana entre mãos em +1.",
    ),
    "foco_duplo": BuildUpgradeSpec(
        "foco_duplo",
        "Foco Duplo",
        50,
        "Permite acumular até 2 cargas simultâneas de Foco Arcano.",
    ),
    "iniciativa_arcana": BuildUpgradeSpec(
        "iniciativa_arcana",
        "Iniciativa Arcana",
        45,
        "Inicia a 1ª mão de cada duelo já com +1 Foco Arcano.",
    ),
}

ORDERED_BUILD_UPGRADE_IDS: Tuple[str, ...] = tuple(BUILD_UPGRADE_CATALOG.keys())


def get_power_upgrade_options(power_id: str) -> Tuple[PowerUpgradeSpec, ...]:
    return POWER_UPGRADE_CATALOG.get(power_id, ())
