"""Duel preferences and orthogonal competence tiers for Journey opponents."""

from functools import lru_cache

from arcane_poker.config.balance import PowerId as P
from arcane_poker.lab.policies import (
    COMPETENCE_LEVELS,
    COMPETENCE_PROFILES,
    LabStrategicPolicy,
    StrategicPreferences,
    get_lab_policy,
)
from arcane_poker.lab.selective_policy import CalibratedOpponent
from arcane_poker.progression.models import NodeKind

_PROFILES = {
    "pressao": StrategicPreferences(
        frozenset({P.INVESTIDA_ARCANA, P.ESCOLHA_ARCANA, P.SILENCIO}),
        carry_weight=0.07, early_pressure=0.13,
    ),
    "previsao": StrategicPreferences(
        frozenset({P.PRESSAGIO, P.ORACULO, P.REESCREVER_DESTINO}),
        carry_weight=0.12, setup_bonus=0.08,
    ),
    "economia": StrategicPreferences(
        frozenset({P.PACTO_ARCANO, P.CATALISADOR, P.ECO_DO_PASSADO}),
        carry_weight=0.18, setup_bonus=0.06,
    ),
    "defesa": StrategicPreferences(
        frozenset({P.ESCUDO_ARCANO, P.ANCORA, P.ECO_DO_PASSADO}),
        carry_weight=0.15, reaction_margin=0.035,
    ),
    "sabotagem": StrategicPreferences(
        frozenset({P.SILENCIO, P.DESORIENTAR, P.DISSIPACAO}),
        carry_weight=0.10,
    ),
    "manipulacao": StrategicPreferences(
        frozenset({P.TRANSMUTACAO, P.REESCREVER_DESTINO, P.TRANSPOSICAO_ARCANA}),
        early_pressure=0.08,
    ),
    "preparo": StrategicPreferences(
        frozenset({P.CATALISADOR, P.MARCA_DO_DESTINO, P.ANCORA}),
        setup_bonus=0.17,
    ),
    "adaptacao": StrategicPreferences(
        frozenset({P.ESPELHO, P.DISSIPACAO, P.ECO_DO_PASSADO}),
        reaction_margin=0.015, adaptation_bonus=0.23,
    ),
}

_POLICIES = {style: LabStrategicPolicy(profile) for style, profile in _PROFILES.items()}
_POLICIES_BY_COMPETENCE = {
    (style, level): (
        _POLICIES[style]
        if level == "veterano"
        else LabStrategicPolicy(profile, competence=COMPETENCE_PROFILES[level])
    )
    for style, profile in _PROFILES.items()
    for level in COMPETENCE_LEVELS
}
_NEUTRAL_POLICIES_BY_COMPETENCE = {
    level: LabStrategicPolicy(None, competence=COMPETENCE_PROFILES[level])
    for level in COMPETENCE_LEVELS
}


@lru_cache(maxsize=36)
def get_calibrated_opponent(level: str, style: str | None = None) -> CalibratedOpponent:
    return CalibratedOpponent(level, _PROFILES.get(style))


def resolve_calibrated_competence(mode: str, act: int, kind: NodeKind) -> str | None:
    """Keep the introductory reference until the player has learned the table."""
    if mode == "chronicle":
        return "tatico" if act >= 3 else None
    if act < 2:
        return None
    if act == 2:
        return "iniciante" if kind == NodeKind.DUEL else "tatico"
    if act >= 5 and kind in {NodeKind.BOSS, NodeKind.CHALLENGE, NodeKind.ELITE}:
        return "especialista"
    return "veterano" if act >= 4 or kind == NodeKind.BOSS else "tatico"


def resolve_opponent_competence(
    mode: str,
    act: int,
    node_kind: NodeKind,
    node_id: str | None = None,
) -> str:
    """Select the opponent competence tier from mode, act, and node kind without changing style."""
    normalized_mode = str(mode or "expedition").strip().lower()
    act_num = max(1, int(act))
    if normalized_mode == "chronicle":
        if act_num == 1:
            return "iniciante" if node_kind == NodeKind.DUEL else "tatico"
        if act_num == 2:
            return "tatico"
        return "veterano" if node_kind == NodeKind.BOSS else "tatico"

    if act_num == 1:
        return "iniciante" if node_kind == NodeKind.DUEL else "tatico"
    if act_num == 2:
        return "tatico" if node_kind == NodeKind.DUEL else "veterano"
    return "veterano"


def get_journey_opponent_policy(style: str | None, competence: str | None = None):
    if style is None and competence is None:
        return get_lab_policy("strategic")
    level = competence or "veterano"
    if level not in COMPETENCE_PROFILES:
        raise ValueError(f"Nível de competência desconhecido: {level}")
    if style is None:
        return _NEUTRAL_POLICIES_BY_COMPETENCE[level]
    return _POLICIES_BY_COMPETENCE[(style, level)]
