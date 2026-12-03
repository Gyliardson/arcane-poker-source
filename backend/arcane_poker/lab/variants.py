"""Experimental rule variants, phase schemas, and temporary power-window mappings for Strategic Lab P01."""

from __future__ import annotations

from dataclasses import dataclass, replace
from typing import Dict, List, Optional, Tuple

from arcane_poker.config.balance import BALANCE, POWER_SPECS, Phase, PowerId
from arcane_poker.engine.duel_rules import (
    ConcentrateMode, P02_ARCANA_RECOVERY, P02_CONCENTRATE_MODE, P02_HAND_LIMIT, P02_WINS_TO_FINISH,
)
from arcane_poker.lab.power_catalog import (
    DISSIPACAO, GRIMOIRE_PILOTS, GRIMOIRE_VERSIONS, GRIMOIRE_V1_CONTROL, INVESTIDA, MARCA, OPENING_POWERS,
    P03_2A_VERSION, PACTO, TRANSPOSICAO, power_condition,
)


@dataclass(frozen=True)
class LabPhaseSpec:
    id: str
    label: str
    target_community_count: int


@dataclass(frozen=True)
class LabRuleConfig:
    variant_id: str
    name: str
    short_label: str
    category: str  # "control" | "primary" | "controlled_comparison"
    description: str
    rules_summary: str
    private_cards_count: int
    sealed_slot_index: Optional[int]
    sealed_reveal_phase_index: Optional[int]
    phases: Tuple[LabPhaseSpec, ...]
    composition_mode: str  # "free" | "exact_2_plus_3"
    max_powers_per_hand: Optional[int]  # None = no global cap
    use_v053_power_windows: bool
    single_use_powers_per_hand: bool = False
    starting_arcana: int = BALANCE.starting_arcana
    max_arcana: int = BALANCE.max_arcana
    concentrate_gain: int = BALANCE.concentrate_gain
    focus_max: int = BALANCE.focus_max
    focus_discount: int = BALANCE.focus_discount
    min_power_cost: int = BALANCE.min_power_cost
    mirror_min_cost: int = BALANCE.mirror_min_cost
    hands_to_win_match: int = BALANCE.hands_to_win_match
    allow_sealed_power_exception: bool = False
    max_tied_hands_safety: int = BALANCE.max_tied_hands_safety
    arcana_recovery: Optional[int] = None  # None resets to starting_arcana.
    concentrate_mode: ConcentrateMode = "once"
    power_condition: Optional[str] = None
    adaptation_min_hands: int = 1
    transmutacao_precisa_scry_pilot: bool = False

    @property
    def uses_grimoire(self) -> bool:
        return self.power_condition in GRIMOIRE_VERSIONS

    @property
    def investida_v2(self) -> bool:
        return self.power_condition in GRIMOIRE_PILOTS and self.power_condition != GRIMOIRE_V1_CONTROL

    @property
    def rules_version(self) -> str:
        if self.uses_grimoire:
            return GRIMOIRE_VERSIONS[self.power_condition]
        if self.power_condition is not None:
            return P03_2A_VERSION
        return f"lab-{'p02' if self.uses_p02_rules else 'p01'}:{self.variant_id}"

    @property
    def uses_p02_rules(self) -> bool:
        return (
            self.hands_to_win_match == P02_WINS_TO_FINISH
            or self.arcana_recovery is not None
            or self.concentrate_mode != "once"
        )

    @property
    def hand_limit(self) -> int:
        if self.hands_to_win_match == P02_WINS_TO_FINISH:
            return P02_HAND_LIMIT
        return self.max_tied_hands_safety

    @property
    def is_hybrid(self) -> bool:
        return self.private_cards_count == 3 and self.composition_mode == "exact_2_plus_3"

    @property
    def initial_community_count(self) -> int:
        return self.phases[0].target_community_count

    @property
    def final_community_count(self) -> int:
        return self.phases[-1].target_community_count

    def to_dict(self) -> dict:
        global_limit = f"Teto de {self.max_powers_per_hand} por mão" if self.max_powers_per_hand is not None else "Sem teto global"
        individual_limit = "1 uso por poder" if self.single_use_powers_per_hand else "Reutilização permitida"
        return {
            "variant_id": self.variant_id,
            **({"investida_v2": self.investida_v2, "adaptation_min_hands": self.adaptation_min_hands}
               if self.uses_grimoire else {}),
            **({"power_condition": self.power_condition, "rules_version": self.rules_version}
               if self.power_condition is not None else {}),
            "name": self.name,
            "short_label": self.short_label,
            "category": self.category,
            "description": self.description,
            "rules_summary": f"{self.rules_summary} | {global_limit} · {individual_limit}.",
            "private_cards_count": self.private_cards_count,
            "sealed_slot_index": self.sealed_slot_index,
            "sealed_reveal_phase_index": self.sealed_reveal_phase_index,
            "phases": [
                {
                    "id": ph.id,
                    "label": ph.label,
                    "target_community_count": ph.target_community_count,
                    "reveals_sealed": (
                        self.sealed_slot_index is not None and self.sealed_reveal_phase_index == idx
                    ),
                }
                for idx, ph in enumerate(self.phases)
            ],
            "composition_mode": self.composition_mode,
            "max_powers_per_hand": self.max_powers_per_hand,
            "single_use_powers_per_hand": self.single_use_powers_per_hand,
            "use_v053_power_windows": self.use_v053_power_windows,
            "starting_arcana": self.starting_arcana,
            "max_arcana": self.max_arcana,
            "arcana_recovery": self.arcana_recovery,
            "concentrate_gain": self.concentrate_gain,
            "concentrate_mode": self.concentrate_mode,
            "hands_to_win_match": self.hands_to_win_match,
            "hand_limit": self.hand_limit,
            "draw_at_hand_limit": self.uses_p02_rules,
            "allow_sealed_power_exception": self.allow_sealed_power_exception,
        }


LAB_VARIANTS: Dict[str, LabRuleConfig] = {
    "original_control": LabRuleConfig(
        variant_id="original_control",
        name="Original — Controle (v0.5.3)",
        short_label="Original (v0.5.3)",
        category="control",
        description=(
            "Referência intacta da v0.5.3 (RULES_VERSION 1.1.0): 2 privadas, 5 comunitárias, "
            "Flop/Turn/River, melhor 5-de-7 livre e limite de 2 poderes por mão."
        ),
        rules_summary=(
            "2 privadas abertas | 3->4->5 comunitárias | Avaliação livre (0 a 2 privadas) | "
            "Janelas clássicas Flop/Turn/River."
        ),
        private_cards_count=2,
        sealed_slot_index=None,
        sealed_reveal_phase_index=None,
        phases=(
            LabPhaseSpec("flop", "Flop", 3),
            LabPhaseSpec("turn", "Turn", 4),
            LabPhaseSpec("river", "River", 5),
        ),
        composition_mode="free",
        max_powers_per_hand=2,
        use_v053_power_windows=True,
        single_use_powers_per_hand=True,
    ),
    "hybrid_4p_5c": LabRuleConfig(
        variant_id="hybrid_4p_5c",
        name="Variante A — Híbrido 4 Fases (5 Comunitárias)",
        short_label="Variante A (4F / 5C)",
        category="primary",
        description=(
            "3 privadas (2 abertas + 1 Carta Selada que abre na Convergência), 4 fases "
            "(2->3->4->5 comunitárias) e composição obrigatória 2+3."
        ),
        rules_summary=(
            "3 privadas (slot #3 Selada até Convergência) | 2->3->4->5 comunitárias | "
            "Composição exata 2+3."
        ),
        private_cards_count=3,
        sealed_slot_index=2,
        sealed_reveal_phase_index=2,
        phases=(
            LabPhaseSpec("despertar", "Despertar", 2),
            LabPhaseSpec("revelacao", "Revelação", 3),
            LabPhaseSpec("convergencia", "Convergência", 4),
            LabPhaseSpec("destino", "Destino", 5),
        ),
        composition_mode="exact_2_plus_3",
        max_powers_per_hand=None,
        use_v053_power_windows=False,
    ),
    "hybrid_5p_6c": LabRuleConfig(
        variant_id="hybrid_5p_6c",
        name="Variante B — Híbrido 5 Fases (6 Comunitárias)",
        short_label="Variante B (5F / 6C)",
        category="primary",
        description=(
            "3 privadas (2 abertas + 1 Carta Selada que abre na Convergência), 5 fases "
            "(2->3->4->5->6 comunitárias) e composição obrigatória 2+3."
        ),
        rules_summary=(
            "3 privadas (slot #3 Selada até Convergência) | 2->3->4->5->6 comunitárias | "
            "Composição exata 2+3."
        ),
        private_cards_count=3,
        sealed_slot_index=2,
        sealed_reveal_phase_index=2,
        phases=(
            LabPhaseSpec("despertar", "Despertar", 2),
            LabPhaseSpec("revelacao", "Revelação", 3),
            LabPhaseSpec("convergencia", "Convergência", 4),
            LabPhaseSpec("ascensao", "Ascensão", 5),
            LabPhaseSpec("destino", "Destino", 6),
        ),
        composition_mode="exact_2_plus_3",
        max_powers_per_hand=None,
        use_v053_power_windows=False,
    ),
    "hybrid_4p_6c_start3": LabRuleConfig(
        variant_id="hybrid_4p_6c_start3",
        name="Controle Avançado — 4 Fases · 6 Comunitárias (3/4/5/6)",
        short_label="Controle 4F / 6C (3-6)",
        category="controlled_comparison",
        description=(
            "Comparação controlada do Codex (E4 4f_3456_revela3): mantém 6 comunitárias finais em 4 fases "
            "iniciando com 3 na mesa, isolando o efeito da fase inicial de 2 cartas da Variante B."
        ),
        rules_summary=(
            "3 privadas (slot #3 Selada até Convergência) | 3->4->5->6 comunitárias | "
            "Composição exata 2+3."
        ),
        private_cards_count=3,
        sealed_slot_index=2,
        sealed_reveal_phase_index=2,
        phases=(
            LabPhaseSpec("despertar", "Despertar", 3),
            LabPhaseSpec("revelacao", "Revelação", 4),
            LabPhaseSpec("convergencia", "Convergência", 5),
            LabPhaseSpec("destino", "Destino", 6),
        ),
        composition_mode="exact_2_plus_3",
        max_powers_per_hand=None,
        use_v053_power_windows=False,
    ),
    "hybrid_4p_6c_double": LabRuleConfig(
        variant_id="hybrid_4p_6c_double",
        name="Controle Avançado — 4 Fases · 6 Comunitárias (2/4/5/6 Revelação Dupla)",
        short_label="Controle 4F / 6C (2-4-5-6)",
        category="controlled_comparison",
        description=(
            "Comparação controlada: inicia com 2 comunitárias e termina com 6 em 4 fases ao revelar "
            "duas comunitárias na Revelação (2->4->5->6), isolando estritamente a quantidade de fases."
        ),
        rules_summary=(
            "3 privadas (slot #3 Selada até Convergência) | 2->4->5->6 comunitárias (2 cartas na Revelação) | "
            "Composição exata 2+3."
        ),
        private_cards_count=3,
        sealed_slot_index=2,
        sealed_reveal_phase_index=2,
        phases=(
            LabPhaseSpec("despertar", "Despertar", 2),
            LabPhaseSpec("revelacao", "Revelação", 4),
            LabPhaseSpec("convergencia", "Convergência", 5),
            LabPhaseSpec("destino", "Destino", 6),
        ),
        composition_mode="exact_2_plus_3",
        max_powers_per_hand=None,
        use_v053_power_windows=False,
    ),
}


ORDERED_VARIANT_IDS: Tuple[str, ...] = (
    "original_control",
    "hybrid_4p_5c",
    "hybrid_5p_6c",
    "hybrid_4p_6c_start3",
    "hybrid_4p_6c_double",
)


def resolve_variant_config(
    variant_id: str,
    *,
    sealed_reveal_phase_index: Optional[int] = -999,
    max_powers_per_hand: Optional[int] = -999,
    single_use_powers_per_hand: Optional[bool] = None,
    allow_sealed_power_exception: Optional[bool] = None,
    hands_to_win_match: Optional[int] = None,
    arcana_recovery: Optional[int] = None,
    concentrate_mode: ConcentrateMode = "once",
    max_arcana: Optional[int] = None,
) -> LabRuleConfig:
    if variant_id not in LAB_VARIANTS:
        raise ValueError(f"Variante experimental desconhecida: {variant_id}")
    base = LAB_VARIANTS[variant_id]
    updates: dict = {}

    if hands_to_win_match is not None:
        if hands_to_win_match not in (1, 2, 3):
            raise ValueError("Escolha Mão Única, Melhor de 3 ou Melhor de 5.")
        updates["hands_to_win_match"] = hands_to_win_match

    if concentrate_mode not in ("once", "capacity", "spend_focus"):
        raise ValueError("Regra de Concentrar desconhecida.")
    if arcana_recovery is not None and not 0 <= arcana_recovery <= 5:
        raise ValueError("A recuperação de Arcana deve estar entre 0 e 5.")
    if max_arcana is not None and not base.starting_arcana <= max_arcana <= 6:
        raise ValueError("A capacidade de Arcana deve estar entre 4 e 6.")
    if not base.is_hybrid and (arcana_recovery is not None or concentrate_mode != "once" or max_arcana is not None):
        raise ValueError("A economia experimental está disponível nas variantes híbridas.")
    updates["arcana_recovery"] = arcana_recovery
    updates["concentrate_mode"] = concentrate_mode
    if max_arcana is not None:
        updates["max_arcana"] = max_arcana

    if base.is_hybrid:
        if sealed_reveal_phase_index != -999:
            if sealed_reveal_phase_index is None:
                updates["sealed_slot_index"] = None
                updates["sealed_reveal_phase_index"] = None
            else:
                if not (0 <= sealed_reveal_phase_index < len(base.phases)):
                    raise ValueError(
                        f"Momento de revelação inválido ({sealed_reveal_phase_index}) para {variant_id}."
                    )
                updates["sealed_slot_index"] = 2
                updates["sealed_reveal_phase_index"] = sealed_reveal_phase_index
                if sealed_reveal_phase_index == 0:
                    # Revealed immediately at Despertar before first decision
                    pass
        if max_powers_per_hand != -999:
            if max_powers_per_hand not in (None, 2):
                raise ValueError("max_powers_per_hand experimental deve ser None ou 2.")
            updates["max_powers_per_hand"] = max_powers_per_hand
        if single_use_powers_per_hand is not None:
            updates["single_use_powers_per_hand"] = single_use_powers_per_hand
        if allow_sealed_power_exception is not None:
            updates["allow_sealed_power_exception"] = bool(allow_sealed_power_exception)

    return replace(base, **updates)


def resolve_power_condition(condition: str) -> LabRuleConfig:
    name = power_condition(condition).name
    base = resolve_variant_config(
        "hybrid_5p_6c", hands_to_win_match=P02_WINS_TO_FINISH,
        arcana_recovery=P02_ARCANA_RECOVERY, concentrate_mode=P02_CONCENTRATE_MODE,
    )
    version = GRIMOIRE_VERSIONS.get(condition)
    min_hands = 2 if version in ("lab-p03:1", "lab-p03:2", "lab-p03:3", "lab-p03:4") else 1
    return replace(base, name=name, short_label=name, power_condition=condition, adaptation_min_hands=min_hands)


_LEGACY_PHASE_INDEX = {
    Phase.FLOP: 0,
    Phase.TURN: 1,
    Phase.RIVER: 2,
}


def get_power_valid_phase_indices(
    power_id: PowerId, config: LabRuleConfig, modifiers=None
) -> Tuple[int, ...]:
    """Map power windows by strategic role instead of hardcoding Flop/Turn/River."""
    upgrade_id = modifiers.upgrade_for(power_id.value) if modifiers is not None else None
    if power_id == INVESTIDA and config.investida_v2:
        return (0, 1)
    if power_id == PowerId.CATALISADOR and upgrade_id == "catalisador_flexivel":
        return (0, 1)
    if power_id in OPENING_POWERS or power_id == PACTO:
        return (0,)
    n = len(config.phases)
    if power_id == MARCA:
        return tuple(range(n - 1))
    if power_id == DISSIPACAO:
        return tuple(range(1, n))
    if power_id == TRANSPOSICAO:
        return (2, 3)
    if config.use_v053_power_windows:
        spec = POWER_SPECS[power_id]
        return tuple(sorted(_LEGACY_PHASE_INDEX[ph] for ph in spec.valid_phases if ph in _LEGACY_PHASE_INDEX))

    # Hybrid strategic phase mapping (temporary P01 adaptation):
    # - Manipulation/Prep/Disruption/Defense stay available across phases when preconditions hold.
    # - Reescrever Destino requires at least 3 community cards on the felt (evaluating a real 2+3 board).
    # - Pure reconnaissance (Olho Arcano / Oraculo) closes before the final phase so information arrives with room to act.
    if power_id == PowerId.REESCREVER_DESTINO:
        return tuple(i for i, ph in enumerate(config.phases) if ph.target_community_count >= 3)
    if power_id == PowerId.OLHO_ARCANO and upgrade_id == "olho_penetrante":
        return tuple(range(n))
    if power_id in (PowerId.OLHO_ARCANO, PowerId.ORACULO):
        return tuple(range(max(1, n - 1)))
    return tuple(range(n))


def get_power_valid_phase_labels(power_id: PowerId, config: LabRuleConfig, modifiers=None) -> List[str]:
    return [config.phases[idx].label for idx in get_power_valid_phase_indices(power_id, config, modifiers)]
