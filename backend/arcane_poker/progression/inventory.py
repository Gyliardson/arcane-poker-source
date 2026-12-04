"""Inventory management for expanded run collection, 6-slot duel grimoire, artifacts, and upgrades."""

from __future__ import annotations

from typing import Sequence

from arcane_poker.config.balance import PowerId
from arcane_poker.lab.grimoire import FORMATION_SIZE
from arcane_poker.lab.power_catalog import GRIMOIRE_CONDITION, power_ids
from arcane_poker.progression.artifacts import ARTIFACT_CATALOG, MAX_EQUIPPED_ARTIFACTS
from arcane_poker.progression.models import MAX_COLLECTION_SIZE, RunBuildState
from arcane_poker.progression.upgrades import (
    BUILD_UPGRADE_CATALOG,
    POWER_UPGRADE_CATALOG,
    POWER_UPGRADES_BY_ID,
)

POWER_SELL_REFUND_BASE = 20
POWER_SELL_REFUND_UPGRADED = 30
_ALL_VALID_POWERS = frozenset(power_ids(GRIMOIRE_CONDITION))


def set_grimoire_formation(build: RunBuildState, formation: Sequence[PowerId]) -> None:
    """Reorder or swap powers between the run collection and the 6-slot duel grimoire."""
    parsed = tuple(PowerId(p) for p in formation)
    if len(parsed) != FORMATION_SIZE or len(set(parsed)) != FORMATION_SIZE:
        raise ValueError(f"O grimório de duelo exige exatamente {FORMATION_SIZE} poderes distintos.")
    collection_set = set(build.inventory.collection)
    if any(p not in collection_set for p in parsed):
        raise ValueError("Todos os poderes selecionados devem pertencer à coleção da jornada.")
    build.inventory.grimoire = parsed
    build.validate()


def set_equipped_artifacts(build: RunBuildState, artifact_ids: Sequence[str]) -> None:
    """Set the active equipped passive artifacts (up to 4 distinct owned artifacts)."""
    chosen = [str(a) for a in artifact_ids]
    if len(set(chosen)) != len(chosen):
        raise ValueError("Não é permitido equipar artefatos duplicados.")
    if len(chosen) > MAX_EQUIPPED_ARTIFACTS:
        raise ValueError(f"Limite máximo de {MAX_EQUIPPED_ARTIFACTS} artefatos equipados.")
    owned = set(build.owned_artifacts)
    if any(a not in owned for a in chosen):
        raise ValueError("Todos os artefatos equipados precisam estar no inventário da jornada.")
    build.equipped_artifacts = chosen
    build.validate()


def add_power_to_collection(build: RunBuildState, power_id: PowerId) -> None:
    """Add an unowned power to the run collection (up to 12); syncs grimoire only while < 6."""
    pid = PowerId(power_id)
    if pid not in _ALL_VALID_POWERS:
        raise ValueError(f"Poder inválido para a jornada: {pid.value}")
    if pid in build.inventory.collection:
        raise ValueError(f"O poder '{pid.value}' já pertence à coleção.")
    if len(build.inventory.collection) >= MAX_COLLECTION_SIZE:
        raise ValueError(f"A coleção de poderes atingiu o limite de {MAX_COLLECTION_SIZE} espaços.")
    build.inventory.collection.append(pid)
    if len(build.inventory.collection) == FORMATION_SIZE and not build.inventory.grimoire:
        build.inventory.grimoire = tuple(build.inventory.collection)
    build.validate()


def add_artifact(build: RunBuildState, artifact_id: str, *, auto_equip: bool = True) -> None:
    """Add a passive artifact to the run inventory and optionally auto-equip if a slot is open."""
    aid = str(artifact_id)
    if aid not in ARTIFACT_CATALOG:
        raise ValueError(f"Artefato desconhecido: {aid}")
    if aid in build.owned_artifacts:
        raise ValueError(f"O artefato '{aid}' já pertence à jornada.")
    build.owned_artifacts.append(aid)
    if auto_equip and len(build.equipped_artifacts) < MAX_EQUIPPED_ARTIFACTS:
        build.equipped_artifacts.append(aid)
    build.validate()


def apply_power_upgrade(build: RunBuildState, power_id: PowerId, upgrade_id: str) -> None:
    """Apply a specialized upgrade to an owned, un-upgraded power."""
    pid = PowerId(power_id)
    if pid not in build.inventory.collection:
        raise ValueError(f"Poder '{pid.value}' não pertence à coleção da jornada.")
    if pid.value in build.power_upgrades:
        raise ValueError(f"O poder '{pid.value}' já possui aprimoramento ativo.")
    spec = POWER_UPGRADES_BY_ID.get(str(upgrade_id))
    valid_ids = {s.upgrade_id for s in POWER_UPGRADE_CATALOG.get(pid.value, ())}
    if spec is None or spec.upgrade_id not in valid_ids:
        raise ValueError(f"Aprimoramento inválido '{upgrade_id}' para '{pid.value}'.")
    build.power_upgrades[pid.value] = spec.upgrade_id
    build.validate()


def apply_build_upgrade(build: RunBuildState, upgrade_id: str) -> None:
    """Apply a unique permanent build capacity upgrade."""
    uid = str(upgrade_id)
    if uid not in BUILD_UPGRADE_CATALOG:
        raise ValueError(f"Aprimoramento de build desconhecido: {uid}")
    if uid in build.build_upgrades:
        raise ValueError(f"O aprimoramento '{uid}' já está ativo nesta jornada.")
    build.build_upgrades.append(uid)
    build.validate()


def power_sell_refund(build: RunBuildState, power_id: PowerId) -> int:
    return POWER_SELL_REFUND_UPGRADED if power_id.value in build.power_upgrades else POWER_SELL_REFUND_BASE


def sell_power(build: RunBuildState, power_id: PowerId) -> int:
    """Sell an extra power outside duels (collection must stay >= 6); returns Fragmentos refunded."""
    pid = PowerId(power_id)
    if pid not in build.inventory.collection:
        raise ValueError(f"O poder '{pid.value}' não pertence à coleção.")
    if len(build.inventory.collection) <= FORMATION_SIZE:
        raise ValueError(f"O grimório exige ao menos {FORMATION_SIZE} poderes; não é possível vender abaixo desse mínimo.")

    refund = power_sell_refund(build, pid)

    vault_candidates = [p for p in build.inventory.vault_powers if p != pid]
    if pid in build.inventory.grimoire:
        if not vault_candidates:
            raise ValueError("Não há poder na reserva da coleção para substituir o espaço vendido.")
        replacement = vault_candidates[0]
        new_grimoire = tuple(replacement if p == pid else p for p in build.inventory.grimoire)
        build.inventory.grimoire = new_grimoire

    build.inventory.collection = [p for p in build.inventory.collection if p != pid]
    build.power_upgrades.pop(pid.value, None)
    build.fragments += refund
    build.validate()
    return refund


def sell_artifact(build: RunBuildState, artifact_id: str) -> int:
    """Sell an owned passive artifact for 50% of its catalog price; returns Fragmentos refunded."""
    aid = str(artifact_id)
    if aid not in build.owned_artifacts:
        raise ValueError(f"O artefato '{aid}' não pertence ao inventário da jornada.")
    spec = ARTIFACT_CATALOG[aid]
    refund = spec.price // 2
    build.owned_artifacts = [a for a in build.owned_artifacts if a != aid]
    build.equipped_artifacts = [a for a in build.equipped_artifacts if a != aid]
    build.fragments += refund
    build.validate()
    return refund
