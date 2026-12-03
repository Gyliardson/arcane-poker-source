"""Centralized balance parameters, rules version, power catalog, archetypes, and unlocks.

All gameplay tuning values live here so balance benchmarks can compare rule versions
reproducibly without hunting through engine code.
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import Enum
from typing import FrozenSet, Tuple

RULES_VERSION = "1.1.0"
GAME_VERSION = "0.5.3"


class Phase(str, Enum):
    FLOP = "flop"
    TURN = "turn"
    RIVER = "river"
    SHOWDOWN = "showdown"


class PowerCategory(str, Enum):
    MANIPULATION = "manipulation"
    INFORMATION = "information"
    PROTECTION = "protection"
    INTERFERENCE = "interference"


class PowerId(str, Enum):
    TRANSMUTACAO = "transmutacao"
    ESCOLHA_ARCANA = "escolha_arcana"
    REESCREVER_DESTINO = "reescrever_destino"
    ECO_DO_PASSADO = "eco_do_passado"
    OLHO_ARCANO = "olho_arcano"
    PRESSAGIO = "pressagio"
    ORACULO = "oraculo"
    DESORIENTAR = "desorientar"
    SILENCIO = "silencio"
    ESPELHO = "espelho"
    ESCUDO_ARCANO = "escudo_arcano"
    ANCORA = "ancora"

    INVESTIDA_ARCANA = "investida_arcana"
    CATALISADOR = "catalisador"
    PACTO_ARCANO = "pacto_arcano"
    MARCA_DO_DESTINO = "marca_do_destino"
    DISSIPACAO = "dissipacao"
    TRANSPOSICAO_ARCANA = "transposicao_arcana"


@dataclass(frozen=True)
class PowerSpec:
    id: PowerId
    name: str
    category: PowerCategory
    base_cost: int
    valid_phases: FrozenSet[Phase]
    grants_focus: bool
    is_reactive: bool
    reactive_against: FrozenSet[PowerId]
    summary: str
    rules_detail: str
    initial_unlocked: bool = True
    consumes_phase_action: bool = True


POWER_SPECS: dict[PowerId, PowerSpec] = {
    PowerId.TRANSMUTACAO: PowerSpec(
        id=PowerId.TRANSMUTACAO,
        name="Transmutação",
        category=PowerCategory.MANIPULATION,
        base_cost=2,
        valid_phases=frozenset({Phase.FLOP, Phase.TURN}),
        grants_focus=False,
        is_reactive=False,
        reactive_against=frozenset(),
        summary="Substitui uma carta privada por outra do baralho.",
        rules_detail=(
            "Escolha uma de suas cartas privadas. Ela vai para seu descarte privado "
            "e é substituída pela carta do topo do baralho. Beneficia-se de Foco Arcano (-1)."
        ),
        initial_unlocked=True,
    ),
    PowerId.ESCOLHA_ARCANA: PowerSpec(
        id=PowerId.ESCOLHA_ARCANA,
        name="Escolha Arcana",
        category=PowerCategory.MANIPULATION,
        base_cost=3,
        valid_phases=frozenset({Phase.FLOP, Phase.TURN}),
        grants_focus=False,
        is_reactive=False,
        reactive_against=frozenset(),
        summary="Compra duas cartas, escolhe uma para trocar por uma privada e descarta a outra.",
        rules_detail=(
            "Compra as duas cartas do topo do baralho privadamente. Escolha qual carta manter "
            "e qual de suas cartas privadas substituir. A carta privada antiga vai ao seu descarte "
            "privado e a carta comprada não escolhida vai ao descarte público. Beneficia-se de Foco (-1)."
        ),
        initial_unlocked=True,
    ),
    PowerId.REESCREVER_DESTINO: PowerSpec(
        id=PowerId.REESCREVER_DESTINO,
        name="Reescrever Destino",
        category=PowerCategory.MANIPULATION,
        base_cost=3,
        valid_phases=frozenset({Phase.TURN, Phase.RIVER}),
        grants_focus=False,
        is_reactive=False,
        reactive_against=frozenset(),
        summary="Substitui uma carta comunitária revelada por outra do baralho.",
        rules_detail=(
            "Escolha uma carta comunitária revelada não ancorada. Ela é enviada ao descarte público "
            "e substituída pelo topo do baralho. Afeta ambos os participantes. Pode ser bloqueado por Âncora."
        ),
        initial_unlocked=True,
    ),
    PowerId.ECO_DO_PASSADO: PowerSpec(
        id=PowerId.ECO_DO_PASSADO,
        name="Eco do Passado",
        category=PowerCategory.MANIPULATION,
        base_cost=2,
        valid_phases=frozenset({Phase.TURN, Phase.RIVER}),
        grants_focus=False,
        is_reactive=False,
        reactive_against=frozenset(),
        summary="Recupera uma carta privada descartada nesta mão, trocando por uma atual.",
        rules_detail=(
            "Exige ao menos uma carta em seu descarte privado desta mão. Recupera a carta escolhida "
            "para sua mão e envia a carta substituída para o descarte privado. Beneficia-se de Foco (-1)."
        ),
        initial_unlocked=False,  # Unlocked cleanly after 1st completed encounter
    ),
    PowerId.OLHO_ARCANO: PowerSpec(
        id=PowerId.OLHO_ARCANO,
        name="Olho Arcano",
        category=PowerCategory.INFORMATION,
        base_cost=1,
        valid_phases=frozenset({Phase.FLOP, Phase.TURN}),
        grants_focus=True,
        is_reactive=False,
        reactive_against=frozenset(),
        summary="Revela privadamente uma carta desconhecida do adversário e concede +1 Foco.",
        rules_detail=(
            "Escolha uma carta privada adversária ainda desconhecida e desprotegida. "
            "Revela a carta apenas para você e concede 1 ponto de Foco Arcano. Pode ser bloqueado por Escudo Arcano."
        ),
        initial_unlocked=True,
    ),
    PowerId.PRESSAGIO: PowerSpec(
        id=PowerId.PRESSAGIO,
        name="Presságio",
        category=PowerCategory.INFORMATION,
        base_cost=1,
        valid_phases=frozenset({Phase.FLOP, Phase.TURN}),
        grants_focus=True,
        is_reactive=False,
        reactive_against=frozenset(),
        summary="Preparo Instantâneo: revela privadamente o topo do baralho (+1 Foco) sem passar a vez.",
        rules_detail=(
            "Preparo Instantâneo (1x por fase): observa a carta no topo atual do baralho sem removê-la e "
            "concede +1 Foco Arcano (máx. 1). Não consome sua ação normal nem transfere prioridade, "
            "mas conta no limite de poderes da mão e respeita Silêncio."
        ),
        initial_unlocked=True,
        consumes_phase_action=False,
    ),
    PowerId.ORACULO: PowerSpec(
        id=PowerId.ORACULO,
        name="Oráculo",
        category=PowerCategory.INFORMATION,
        base_cost=3,
        valid_phases=frozenset({Phase.FLOP, Phase.TURN}),
        grants_focus=False,
        is_reactive=False,
        reactive_against=frozenset(),
        summary="Vê as duas próximas cartas da pilha de compra e escolhe sua ordem.",
        rules_detail=(
            "Observa privadamente as duas cartas no topo do baralho e permite manter a ordem "
            "ou invertê-las. Consome sua ação normal da fase; invalida previsões antigas naquelas posições se inverter."
        ),
        initial_unlocked=False,  # Unlocked after winning 2 encounters or activating Focus twice
    ),
    PowerId.DESORIENTAR: PowerSpec(
        id=PowerId.DESORIENTAR,
        name="Desorientar",
        category=PowerCategory.INTERFERENCE,
        base_cost=3,
        valid_phases=frozenset({Phase.FLOP, Phase.TURN, Phase.RIVER}),
        grants_focus=False,
        is_reactive=False,
        reactive_against=frozenset(),
        summary="Força a substituição de uma carta privada adversária desprotegida pelo topo do baralho.",
        rules_detail=(
            "Escolha um espaço de carta privada desprotegida do adversário. A carta vai para o "
            "descarte privado adversário e é substituída pelo topo do baralho. Pode ser bloqueado por Escudo Arcano."
        ),
        initial_unlocked=True,
    ),
    PowerId.SILENCIO: PowerSpec(
        id=PowerId.SILENCIO,
        name="Silêncio",
        category=PowerCategory.INTERFERENCE,
        base_cost=2,
        valid_phases=frozenset({Phase.FLOP, Phase.TURN, Phase.RIVER}),
        grants_focus=False,
        is_reactive=False,
        reactive_against=frozenset(),
        summary="Bloqueia a próxima oportunidade válida de magia (ou reação) adversária.",
        rules_detail=(
            "Impede o adversário de ativar poderes e reações defensivas até sua próxima ação normal na mão "
            "(atravessa fases se necessário; expira após o alvo Passar ou Concentrar). Exige oportunidade futura válida."
        ),
        initial_unlocked=True,
    ),
    PowerId.ESPELHO: PowerSpec(
        id=PowerId.ESPELHO,
        name="Espelho",
        category=PowerCategory.INTERFERENCE,
        base_cost=2,
        valid_phases=frozenset({Phase.FLOP, Phase.TURN, Phase.RIVER}),
        grants_focus=False,
        is_reactive=False,
        reactive_against=frozenset(),
        summary="Copia o último poder válido do adversário na mão (custo mínimo 2 ou original).",
        rules_detail=(
            "Replica o último poder não-Espelho ativado pelo adversário nesta mão (inclusive reações usadas na mão), "
            "respeitando fases e alvos. Custo efetivo = max(2, custo base do poder copiado), sem desconto de Foco."
        ),
        initial_unlocked=True,
    ),
    PowerId.ESCUDO_ARCANO: PowerSpec(
        id=PowerId.ESCUDO_ARCANO,
        name="Escudo Arcano",
        category=PowerCategory.PROTECTION,
        base_cost=1,
        valid_phases=frozenset({Phase.FLOP, Phase.TURN, Phase.RIVER}),
        grants_focus=False,
        is_reactive=True,
        reactive_against=frozenset({PowerId.OLHO_ARCANO, PowerId.DESORIENTAR}),
        summary="Protege uma carta privada contra revelação ou substituição hostil (preventivo ou reação).",
        rules_detail=(
            "Escolhe uma de suas cartas privadas para proteger até o fim da mão (ou até você substituí-la) contra "
            "Olho Arcano e Desorientar. Também pode responder como Reação Defensiva se você ainda não agiu na fase."
        ),
        initial_unlocked=True,
    ),
    PowerId.ANCORA: PowerSpec(
        id=PowerId.ANCORA,
        name="Âncora",
        category=PowerCategory.PROTECTION,
        base_cost=2,
        valid_phases=frozenset({Phase.FLOP, Phase.TURN, Phase.RIVER}),
        grants_focus=False,
        is_reactive=True,
        reactive_against=frozenset({PowerId.REESCREVER_DESTINO}),
        summary="Protege uma carta comunitária revelada contra alterações (preventivo ou reação).",
        rules_detail=(
            "Ancora uma carta comunitária revelada até o fim da mão, impedindo Reescrever Destino. "
            "Também pode responder como Reação Defensiva se você ainda não agiu na fase (consome sua ação da fase)."
        ),
        initial_unlocked=True,
    ),
}

# This insertion order defines campaign unlocks and PPO observation indices.
ALL_POWER_IDS: Tuple[PowerId, ...] = tuple(POWER_SPECS)


@dataclass(frozen=True)
class BalanceConfig:
    rules_version: str = RULES_VERSION
    starting_arcana: int = 4
    max_arcana: int = 5
    concentrate_gain: int = 1
    max_powers_per_hand: int = 2
    max_powers_per_phase: int = 1
    focus_max: int = 1
    focus_discount: int = 1
    min_power_cost: int = 1
    mirror_min_cost: int = 2
    hands_to_win_match: int = 2
    max_tied_hands_safety: int = 30
    # Roguelike run parameters
    regular_encounters: int = 5
    initial_lives: int = 3
    grimoire_max_size: int = 6
    equipped_slots: int = 3
    initial_rerolls: int = 2
    draft_options_per_offer: int = 3
    reward_options_per_offer: int = 3
    modifier_encounters: Tuple[int, ...] = (3, 5)  # 1-indexed regular encounters
    event_after_encounters: Tuple[int, ...] = (2, 4)  # 1-indexed regular encounters


BALANCE = BalanceConfig()


class ArchetypeId(str, Enum):
    CALCULISTA = "calculista"
    ALQUIMISTA = "alquimista"
    SENTINELA = "sentinela"
    TRAPACEIRO = "trapaceiro"


@dataclass(frozen=True)
class ArchetypeConfig:
    id: ArchetypeId
    name: str
    title: str
    description: str
    signature_powers: Tuple[PowerId, ...]
    secondary_powers: Tuple[PowerId, ...]
    accent_color: str


ARCHETYPE_CONFIGS: dict[ArchetypeId, ArchetypeConfig] = {
    ArchetypeId.CALCULISTA: ArchetypeConfig(
        id=ArchetypeId.CALCULISTA,
        name="Calculista",
        title="O Observador das Linhas",
        description="Valoriza informação oculta, previsão do baralho e Foco Arcano para jogadas cirúrgicas.",
        signature_powers=(PowerId.OLHO_ARCANO, PowerId.PRESSAGIO, PowerId.ORACULO),
        secondary_powers=(PowerId.TRANSMUTACAO, PowerId.ESCOLHA_ARCANA, PowerId.ESPELHO),
        accent_color="#38bdf8",
    ),
    ArchetypeId.ALQUIMISTA: ArchetypeConfig(
        id=ArchetypeId.ALQUIMISTA,
        name="Alquimista",
        title="O Transmutador do Destino",
        description="Remodela a mão e a mesa comunitária em busca de combinações raras de alto valor.",
        signature_powers=(
            PowerId.TRANSMUTACAO,
            PowerId.ESCOLHA_ARCANA,
            PowerId.REESCREVER_DESTINO,
            PowerId.ECO_DO_PASSADO,
        ),
        secondary_powers=(PowerId.PRESSAGIO, PowerId.ANCORA, PowerId.OLHO_ARCANO),
        accent_color="#f59e0b",
    ),
    ArchetypeId.SENTINELA: ArchetypeConfig(
        id=ArchetypeId.SENTINELA,
        name="Sentinela",
        title="O Guardião do Selo",
        description="Conserva Arcana, defende cartas-chave com reações precisas e estabiliza a mesa.",
        signature_powers=(PowerId.ESCUDO_ARCANO, PowerId.ANCORA, PowerId.SILENCIO),
        secondary_powers=(PowerId.TRANSMUTACAO, PowerId.PRESSAGIO, PowerId.ECO_DO_PASSADO),
        accent_color="#34d399",
    ),
    ArchetypeId.TRAPACEIRO: ArchetypeConfig(
        id=ArchetypeId.TRAPACEIRO,
        name="Trapaceiro",
        title="O Tecelão do Caos",
        description="Perturba o plano adversário com bloqueios, trocas forçadas e espelhamentos oportunistas.",
        signature_powers=(PowerId.DESORIENTAR, PowerId.SILENCIO, PowerId.ESPELHO),
        secondary_powers=(PowerId.OLHO_ARCANO, PowerId.REESCREVER_DESTINO, PowerId.TRANSMUTACAO),
        accent_color="#c084fc",
    ),
}


class MatchModifierId(str, Enum):
    NONE = "none"
    FLUXO_ABUNDANTE = "fluxo_abundante"
    NEVOA_ARCANICA = "nevoa_arcanica"
    MESA_INSTAVEL = "mesa_instavel"
    SELO_DA_ECONOMIA = "selo_da_economia"
    TEMPESTADE_ESPELHADA = "tempestade_espelhada"


@dataclass(frozen=True)
class MatchModifierConfig:
    id: MatchModifierId
    name: str
    description: str
    starting_arcana_delta: int = 0
    starting_focus: int = 0
    max_powers_per_hand_override: int | None = None
    initial_unlocked: bool = True


MODIFIER_CONFIGS: dict[MatchModifierId, MatchModifierConfig] = {
    MatchModifierId.NONE: MatchModifierConfig(
        id=MatchModifierId.NONE,
        name="Mesa Clássica",
        description="Regras padrão do duelo arcano sem modificadores especiais.",
    ),
    MatchModifierId.FLUXO_ABUNDANTE: MatchModifierConfig(
        id=MatchModifierId.FLUXO_ABUNDANTE,
        name="Fluxo Abundante",
        description="Ambos os duelistas iniciam cada mão com 5 de Arcana em vez de 4.",
        starting_arcana_delta=1,
    ),
    MatchModifierId.NEVOA_ARCANICA: MatchModifierConfig(
        id=MatchModifierId.NEVOA_ARCANICA,
        name="Escassez Arcana",
        description="Ambos os duelistas iniciam cada mão com 3 de Arcana, valorizando Concentrar e Foco.",
        starting_arcana_delta=-1,
    ),
    MatchModifierId.MESA_INSTAVEL: MatchModifierConfig(
        id=MatchModifierId.MESA_INSTAVEL,
        name="Visão Convergente",
        description="Ambos os duelistas começam cada mão com 1 ponto de Foco Arcano ativo.",
        starting_focus=1,
    ),
    MatchModifierId.SELO_DA_ECONOMIA: MatchModifierConfig(
        id=MatchModifierId.SELO_DA_ECONOMIA,
        name="Selo de Contenção",
        description="Limite de ativações reduzido para 1 poder por mão para ambos os duelistas.",
        max_powers_per_hand_override=1,
    ),
    MatchModifierId.TEMPESTADE_ESPELHADA: MatchModifierConfig(
        id=MatchModifierId.TEMPESTADE_ESPELHADA,
        name="Tempestade Arcana",
        description="Ambos começam com 5 de Arcana e podem ativar até 3 poderes por mão (máx. 1 por fase).",
        starting_arcana_delta=1,
        max_powers_per_hand_override=3,
        initial_unlocked=False,  # Unlocked permanently upon reaching Act III
    ),
}


@dataclass(frozen=True)
class UnlockDefinition:
    id: str
    kind: str  # "power" | "modifier" | "boss"
    target_id: str
    name: str
    description: str
    condition_text: str


UNLOCK_DEFINITIONS: Tuple[UnlockDefinition, ...] = (
    UnlockDefinition(
        id="unlock_eco_do_passado",
        kind="power",
        target_id=PowerId.ECO_DO_PASSADO.value,
        name="Poder: Eco do Passado",
        description="Libera Eco do Passado no pool de ofertas e recompensas das próximas runs.",
        condition_text="Vença 1 confronto em qualquer run.",
    ),
    UnlockDefinition(
        id="unlock_oraculo",
        kind="power",
        target_id=PowerId.ORACULO.value,
        name="Poder: Oráculo",
        description="Libera Oráculo no pool de ofertas e recompensas das próximas runs.",
        condition_text="Vença 2 confrontos acumulados ou alcance o Ato II.",
    ),
    UnlockDefinition(
        id="unlock_tempestade_arcana",
        kind="modifier",
        target_id=MatchModifierId.TEMPESTADE_ESPELHADA.value,
        name="Modificador: Tempestade Arcana",
        description="Adiciona o modificador Tempestade Arcana aos encontros avançados.",
        condition_text="Alcance o Ato III em uma run.",
    ),
    UnlockDefinition(
        id="unlock_boss_cronomante",
        kind="boss",
        target_id="boss_cronomante",
        name="Chefe Alternativo: O Cronomante",
        description="Habilita O Cronomante como possível chefe final nas próximas runs.",
        condition_text="Derrote um Chefe Final pela primeira vez.",
    ),
)
