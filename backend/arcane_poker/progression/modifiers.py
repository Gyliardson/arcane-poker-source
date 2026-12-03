"""Deterministic compilation of passive artifacts and upgrades into per-seat match modifiers."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, Iterable, Mapping, Optional, Tuple

from arcane_poker.progression.artifacts import ARTIFACT_CATALOG, GLOBAL_MAX_ARCANA_CAP
from arcane_poker.progression.upgrades import BUILD_UPGRADE_CATALOG, POWER_UPGRADES_BY_ID


@dataclass(frozen=True)
class SeatBuildModifiers:
    """Immutable per-seat rule modifiers derived from equipped artifacts, upgrades, and contracts."""

    artifacts: Tuple[str, ...] = ()
    power_upgrades: Tuple[Tuple[str, str], ...] = ()
    build_upgrades: Tuple[str, ...] = ()
    guardian_ability: Optional[str] = None

    max_arcana_delta: int = 0
    hand1_starting_arcana_delta: int = 0
    arcana_recovery_delta: int = 0
    focus_max_override: Optional[int] = None
    hand1_focus_bonus: int = 0
    concentrate_gain_override: Optional[int] = None
    concentrate_preserves_focus: bool = False
    sealed_reveal_phase_index_override: Optional[int] = None

    first_manipulation_discount: int = 0
    first_interference_discount: int = 0
    info_first_cast_refund: int = 0
    despertar_top_deck_peek: bool = False

    sealed_open_arcana_bonus: int = 0
    sealed_open_focus_bonus: int = 0
    residual_arcana_threshold: Optional[int] = None
    residual_recovery_bonus: int = 0
    residual_focus_bonus: int = 0

    reaction_block_arcana_bonus: int = 0
    reaction_block_focus_bonus: int = 0
    second_cast_focus_bonus: int = 0
    third_cast_arcana_bonus: int = 0
    swap_recovery_bonus: int = 0
    swap_focus_bonus: int = 0

    def effective_max_arcana(self, base_max: int) -> int:
        return min(GLOBAL_MAX_ARCANA_CAP, max(base_max, base_max + self.max_arcana_delta))

    def effective_focus_max(self, base_focus_max: int) -> int:
        if self.focus_max_override is not None:
            return max(base_focus_max, self.focus_max_override)
        return base_focus_max

    def effective_recovery(self, base_recovery: Optional[int]) -> Optional[int]:
        if base_recovery is None:
            return None
        return max(0, base_recovery + self.arcana_recovery_delta)

    def effective_concentrate_gain(self, base_gain: int) -> int:
        if self.concentrate_gain_override is not None:
            return max(base_gain, self.concentrate_gain_override)
        return base_gain

    def effective_sealed_reveal_phase(self, default_idx: Optional[int]) -> Optional[int]:
        if default_idx is None:
            return None
        if self.sealed_reveal_phase_index_override is not None:
            return min(default_idx, self.sealed_reveal_phase_index_override)
        return default_idx

    def upgrade_for(self, power_id: str) -> Optional[str]:
        for pid, uid in self.power_upgrades:
            if pid == power_id:
                return uid
        return None


DEFAULT_SEAT_MODIFIERS = SeatBuildModifiers()


def compile_seat_modifiers(
    artifacts: Iterable[str] = (),
    power_upgrades: Optional[Mapping[str, str]] = None,
    build_upgrades: Iterable[str] = (),
    *,
    hand1_focus_bonus: int = 0,
) -> SeatBuildModifiers:
    unique_artifacts = tuple(dict.fromkeys(str(a) for a in artifacts))
    for aid in unique_artifacts:
        if aid not in ARTIFACT_CATALOG:
            raise ValueError(f"Artefato desconhecido: {aid}")

    unique_build = tuple(dict.fromkeys(str(b) for b in build_upgrades))
    for bu in unique_build:
        if bu not in BUILD_UPGRADE_CATALOG:
            raise ValueError(f"Aprimoramento de build desconhecido: {bu}")
    upgrades_tuple = tuple(sorted((str(k), str(v)) for k, v in (power_upgrades or {}).items()))
    for pid, uid in upgrades_tuple:
        spec = POWER_UPGRADES_BY_ID.get(uid)
        if spec is None or spec.power_id != pid:
            raise ValueError(f"Aprimoramento inválido '{uid}' para o poder '{pid}'.")

    max_arcana_delta = 0
    hand1_starting_arcana_delta = 0
    arcana_recovery_delta = 0
    focus_max_override: Optional[int] = None
    h1_focus = max(0, int(hand1_focus_bonus))
    concentrate_gain_override: Optional[int] = None
    concentrate_preserves_focus = False
    sealed_override: Optional[int] = None

    first_manip_disc = 0
    first_interf_disc = 0
    info_refund = 0
    despertar_peek = False
    sealed_arcana = 0
    sealed_focus = 0
    res_thresh: Optional[int] = None
    res_rec = 0
    res_foc = 0
    react_arcana = 0
    react_focus = 0
    second_focus = 0
    third_arcana = 0
    swap_rec = 0
    swap_foc = 0

    for aid in unique_artifacts:
        if aid == "reservatorio_arcano":
            max_arcana_delta += 1
            hand1_starting_arcana_delta += 1
        elif aid == "ressonancia_do_destino":
            sealed_arcana += 1
            sealed_focus += 1
        elif aid == "meditacao_profunda":
            concentrate_gain_override = 2
            concentrate_preserves_focus = True
        elif aid == "fluxo_residual":
            res_thresh = 2
            res_rec += 1
            res_foc += 1
        elif aid == "pacto_carmesim":
            hand1_starting_arcana_delta += 1
            first_manip_disc += 1
            arcana_recovery_delta -= 1
        elif aid == "lente_astral":
            despertar_peek = True
            info_refund += 1
        elif aid == "egide_recursiva":
            react_arcana += 1
            react_focus += 1
        elif aid == "cadinho_duplo":
            second_focus += 1
            third_arcana += 1
        elif aid == "grimorio_fluido":
            swap_rec += 1
            swap_foc += 1
        elif aid == "selo_do_sabotador":
            first_interf_disc += 1
        elif aid == "ampulheta_da_convergencia":
            sealed_override = 1
        # amuleto_do_mercador operates at run economy/merchant layer

    for bu in unique_build:
        if bu == "capacidade_arcana_plus":
            max_arcana_delta += 1
        elif bu == "recuperacao_arcana_plus":
            arcana_recovery_delta += 1
        elif bu == "foco_duplo":
            focus_max_override = 2
        elif bu == "iniciativa_arcana":
            h1_focus += 1

    return SeatBuildModifiers(
        artifacts=unique_artifacts,
        power_upgrades=upgrades_tuple,
        build_upgrades=unique_build,
        max_arcana_delta=max_arcana_delta,
        hand1_starting_arcana_delta=hand1_starting_arcana_delta,
        arcana_recovery_delta=arcana_recovery_delta,
        focus_max_override=focus_max_override,
        hand1_focus_bonus=h1_focus,
        concentrate_gain_override=concentrate_gain_override,
        concentrate_preserves_focus=concentrate_preserves_focus,
        sealed_reveal_phase_index_override=sealed_override,
        first_manipulation_discount=first_manip_disc,
        first_interference_discount=first_interf_disc,
        info_first_cast_refund=info_refund,
        despertar_top_deck_peek=despertar_peek,
        sealed_open_arcana_bonus=sealed_arcana,
        sealed_open_focus_bonus=sealed_focus,
        residual_arcana_threshold=res_thresh,
        residual_recovery_bonus=res_rec,
        residual_focus_bonus=res_foc,
        reaction_block_arcana_bonus=react_arcana,
        reaction_block_focus_bonus=react_focus,
        second_cast_focus_bonus=second_focus,
        third_cast_arcana_bonus=third_arcana,
        swap_recovery_bonus=swap_rec,
        swap_focus_bonus=swap_foc,
    )
