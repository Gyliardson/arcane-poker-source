"""Versioned power catalogs and isolated P03.2A playtest conditions."""

from dataclasses import dataclass, replace
from functools import lru_cache

from arcane_poker.config.balance import ALL_POWER_IDS, POWER_SPECS, PowerCategory, PowerId, PowerSpec

P03_2A_VERSION = "lab-p03.2a:1"
GRIMOIRE_CONDITION = "grimorio-estrategico"
GRIMOIRE_V1_CONTROL = "grimorio-cartas"
GRIMOIRE_LEGACY_CD2 = "grimorio-legado-cd2"
GRIMOIRE_PILOTS = {
    GRIMOIRE_CONDITION: "Duelo Estratégico (Adaptação por mão)",
    GRIMOIRE_LEGACY_CD2: "Histórico P03.4 (Trava 2 mãos)",
    GRIMOIRE_V1_CONTROL: "Investida V1",
    "grimorio-oraculo2": "Investida V2 · Oráculo por 2",
    "grimorio-ancora1": "Investida V2 · Âncora por 1",
}
GRIMOIRE_VERSIONS = {
    "grimorio": "lab-p03:1",
    "grimorio-efeitos": "lab-p03:2",
    GRIMOIRE_V1_CONTROL: "lab-p03:3",
    GRIMOIRE_LEGACY_CD2: "lab-p03:4",
    "grimorio-oraculo2": "lab-p03:4",
    "grimorio-ancora1": "lab-p03:4",
    GRIMOIRE_CONDITION: "lab-p03:5",
}
GRIMOIRE_VERSION = GRIMOIRE_VERSIONS[GRIMOIRE_CONDITION]
INVESTIDA = PowerId.INVESTIDA_ARCANA
CATALISADOR = PowerId.CATALISADOR
PACTO = PowerId.PACTO_ARCANO
MARCA = PowerId.MARCA_DO_DESTINO
DISSIPACAO = PowerId.DISSIPACAO
TRANSPOSICAO = PowerId.TRANSPOSICAO_ARCANA
PLANNED_POWERS = (
    ("pacto_arcano", "Pacto Arcano", "P03.2B"),
    ("marca_do_destino", "Marca do Destino", "P03.2B"),
    ("dissipacao", "Dissipação", "P03.2B"),
    ("transposicao_arcana", "Transposição Arcana", "P03.2C"),
)
OPENING_POWERS = {
    INVESTIDA: PowerSpec(
        INVESTIDA, "Investida Arcana", PowerCategory.MANIPULATION, 2,
        frozenset(), False, False, frozenset(),
        "Escolha uma privada antes de olhar as duas próximas cartas.",
        "No Despertar, escolha uma privada aberta e pague 2 Arcana. Observe as duas próximas cartas. "
        "Troque pela primeira ou pela segunda, ou conserve a sua. Só a carta escolhida sai do baralho. "
        "Conservar também gasta a ação e a Arcana. Foco não reduz o custo.",
    ),
    CATALISADOR: PowerSpec(
        CATALISADOR, "Catalisador", PowerCategory.INFORMATION, 1,
        frozenset(), False, False, frozenset(),
        "Instala duas cargas para reduzir custos em fases posteriores.",
        "No Despertar, pague 1 Arcana e instale duas cargas até o fim da mão. "
        "Cada carga reduz em 1 o custo de uma conjuração normal direta de custo-base 2 ou mais, "
        "em fases posteriores diferentes. Foco tem prioridade. Espelho e reações ficam de fora. "
        "A carga é gasta no pagamento, mesmo se o efeito for bloqueado.",
    ),
}

PERSISTENT_POWERS = {
    PACTO: PowerSpec(
        PACTO, "Pacto Arcano", PowerCategory.MANIPULATION, 1, frozenset(), False, False, frozenset(),
        "Sacrifica uma privada e agenda até 2 Arcana na Revelação.",
        "No Despertar, com 1 a 4 Arcana, pague 1. Descarte publicamente uma privada aberta e compre o topo. "
        "Na Revelação, recupere até 2 Arcana dentro da capacidade. A nova face permanece privada. "
        "O sacrifício público fica fora de Eco do Passado.",
    ),
    MARCA: PowerSpec(
        MARCA, "Marca do Destino", PowerCategory.INFORMATION, 1, frozenset(), False, False, frozenset(),
        "Observa a próxima troca de uma privada rival.",
        "Marque uma privada rival aberta e desprotegida. Na primeira troca física daquele slot, "
        "a Marca se desfaz e você vê a nova face em privado. Você pode manter uma Marca por mão de cada vez. "
        "Escudo impede a instalação. Dissipação pode apagar a Marca ativa.",
    ),
    DISSIPACAO: PowerSpec(
        DISSIPACAO, "Dissipação", PowerCategory.INTERFERENCE, 1, frozenset(), False, False, frozenset(),
        "Remove uma proteção, Marca ou Catalisador em jogo.",
        "Escolha um Escudo, Âncora, Marca ou Catalisador ativo de qualquer lado. "
        "Remova somente o efeito escolhido. Conjurações resolvidas, leituras adquiridas, Foco, Silêncio "
        "e o crédito do Pacto permanecem.",
    ),
}
TRANSPOSITION_SPEC = PowerSpec(
    TRANSPOSICAO, "Transposição Arcana", PowerCategory.MANIPULATION, 3, frozenset(), False, False, frozenset(),
    "Troca uma carta da mesa pela de mesmo valor e outro naipe.",
    "Em Convergência ou Ascensão, escolha uma comunitária sem Âncora e outro naipe do mesmo valor. "
    "A troca usa as duas cartas físicas. Âncora e Escudo podem defender, conforme o alvo. "
    "Uma tentativa paga por mão, mesmo se bloqueada. Custa 3 Arcana e fica fora de descontos e Espelho neste piloto.",
)
EXPERIMENTAL_POWERS = {**OPENING_POWERS, **PERSISTENT_POWERS, TRANSPOSICAO: TRANSPOSITION_SPEC}
INVESTIDA_V2 = replace(
    OPENING_POWERS[INVESTIDA], base_cost=1,
    summary="Comprometa uma privada e substitua por uma de duas cartas.",
    rules_detail=(
        "No Despertar por 1 Arcana ou na Revelação por 2, escolha uma privada aberta antes de ver as próximas duas cartas. "
        "Uma das duas substitui a carta escolhida e a outra permanece no topo conhecido enquanto sua posição for válida. "
        "Foco não reduz o preço."
    ),
)


@dataclass(frozen=True)
class PowerCondition:
    name: str
    opening_powers: tuple[PowerId, ...] = ()
    costs: tuple[tuple[PowerId, int], ...] = ()
    example: tuple[PowerId, ...] = (PowerId.ORACULO, PowerId.ANCORA, PowerId.TRANSMUTACAO)


CONDITIONS = {
    "control": PowerCondition("Controle P02"),
    "investida": PowerCondition(
        "Investida Arcana", (INVESTIDA,), example=(INVESTIDA, PowerId.PRESSAGIO, PowerId.TRANSMUTACAO),
    ),
    "catalisador": PowerCondition(
        "Catalisador", (CATALISADOR,), example=(CATALISADOR, PowerId.ORACULO, PowerId.REESCREVER_DESTINO),
    ),
    "oraculo_2": PowerCondition("Oráculo por 2", costs=((PowerId.ORACULO, 2),)),
    "ancora_1": PowerCondition("Âncora por 1", costs=((PowerId.ANCORA, 1),)),
    "aberturas": PowerCondition(
        "Investida e Catalisador", (INVESTIDA, CATALISADOR),
        example=(INVESTIDA, CATALISADOR, PowerId.REESCREVER_DESTINO),
    ),
}

GRIMOIRE = PowerCondition(
    "Grimório Estratégico", (INVESTIDA, CATALISADOR),
    example=(INVESTIDA, PowerId.REESCREVER_DESTINO, PowerId.PRESSAGIO,
             PowerId.ESCUDO_ARCANO, PowerId.ORACULO, PowerId.ANCORA),
)


def power_condition(condition: str) -> PowerCondition:
    if condition in GRIMOIRE_VERSIONS:
        if condition == "grimorio-oraculo2":
            return replace(GRIMOIRE, costs=((PowerId.ORACULO, 2),))
        if condition == "grimorio-ancora1":
            return replace(GRIMOIRE, costs=((PowerId.ANCORA, 1),))
        return GRIMOIRE
    if condition not in CONDITIONS:
        raise ValueError("Condição de poderes desconhecida.")
    return CONDITIONS[condition]


def power_ids(condition: str | None) -> tuple[PowerId, ...]:
    active = ALL_POWER_IDS + (power_condition(condition).opening_powers if condition else ())
    if condition == "grimorio-efeitos" or condition in GRIMOIRE_PILOTS:
        active += tuple(PERSISTENT_POWERS)
    return active + (TRANSPOSICAO,) if condition in GRIMOIRE_PILOTS else active


def power_text_id(power_id: PowerId, condition: str | None, *, unrestricted_pressagio: bool = False) -> str:
    """Select the text that describes the active rule, independent of its display name."""
    if power_id == INVESTIDA and condition in GRIMOIRE_PILOTS and condition != GRIMOIRE_V1_CONTROL:
        return "investida_arcana_v2"
    if power_id == PowerId.ORACULO and condition:
        return "oraculo_ordering"
    if power_id == PowerId.PRESSAGIO and unrestricted_pressagio:
        return "pressagio_unrestricted"
    return power_id.value


@lru_cache(maxsize=None)
def power_spec(power_id: PowerId, condition: str | None) -> PowerSpec:
    if power_id == INVESTIDA and condition in GRIMOIRE_PILOTS and condition != GRIMOIRE_V1_CONTROL:
        return INVESTIDA_V2
    if power_id in EXPERIMENTAL_POWERS:
        return EXPERIMENTAL_POWERS[power_id]
    spec = POWER_SPECS[power_id]
    if condition:
        if power_id == PowerId.ORACULO:
            spec = replace(
                spec,
                rules_detail=(
                    "Observe privadamente as duas cartas no topo. Escolha manter ou inverter a ordem. "
                    "Consome a ação normal. Previsões rivais das duas posições perdem a certeza após a escolha."
                ),
            )
        for candidate, cost in power_condition(condition).costs:
            if power_id == candidate:
                return replace(spec, base_cost=cost)
    return spec
