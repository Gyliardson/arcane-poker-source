"""Manage the Journey economy, optional duel challenges, and Sanctuary events."""

from __future__ import annotations

import random
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple

from arcane_poker.player_text import PlayerText
from arcane_poker.config.balance import PowerId
from arcane_poker.lab.power_catalog import GRIMOIRE_CONDITION, power_spec
from arcane_poker.progression.artifacts import ARTIFACT_CATALOG, ORDERED_ARTIFACT_IDS
from arcane_poker.progression.inventory import add_artifact, apply_build_upgrade, apply_power_upgrade
from arcane_poker.progression.models import ActiveWager, NodeKind, RunBuildState
from arcane_poker.progression.upgrades import (
    BUILD_UPGRADE_CATALOG,
    ORDERED_BUILD_UPGRADE_IDS,
    get_power_upgrade_options,
)

AMULET_DUEL_BONUS_FRAGMENTS = 10
DEFEAT_CONSOLATION_FRAGMENTS = 20

WAGER_CATALOG: Dict[str, ActiveWager] = {
    "aposta_duelista": ActiveWager(
        wager_id="aposta_duelista",
        name="Desafio do Duelista",
        stake=0,
        payout_fragments=20,
        bonus_rerolls=0,
        rival_hand1_focus=0,
        description="Vença o duelo sem ceder ponto ao rival.",
        objective="clean_win",
    ),
    "contrato_pressao": ActiveWager(
        wager_id="contrato_pressao",
        name="Contrato de Pressão",
        stake=0,
        payout_fragments=25,
        bonus_rerolls=1,
        rival_hand1_focus=1,
        description="Vença após conceder 1 Foco inicial ao rival na primeira mão. A vitória também concede uma renovação.",
    ),
    "vantagem_abertura": ActiveWager(
        wager_id="vantagem_abertura",
        name="Vantagem de Abertura",
        stake=0,
        payout_fragments=25,
        bonus_rerolls=0,
        rival_hand1_focus=0,
        description="O rival começa com +1 Arcana. Vença a primeira mão e o duelo.",
        objective="first_hand_win",
        rival_hand1_arcana=1,
    ),
    "prova_adaptacao": ActiveWager(
        wager_id="prova_adaptacao",
        name="Prova de Adaptação",
        stake=0,
        payout_fragments=25,
        bonus_rerolls=0,
        rival_hand1_focus=1,
        description="O rival começa com +1 Foco. Troque o poder adaptável e vença o duelo.",
        objective="grimoire_swap",
    ),
}


def compute_duel_payout(
    build: RunBuildState,
    *,
    act: int,
    node_kind: NodeKind,
    won: bool,
    lives_remaining_after: int,
    grant_amulet_bonus: bool = True,
) -> dict:
    """Compute fair Fragmentos Arcanos earned from duel outcome (never rewards Arcana overspend or speed)."""
    if won:
        if node_kind == NodeKind.BOSS:
            base = 80
        elif node_kind == NodeKind.ELITE:
            base = 65
        elif act >= 2:
            base = 50
        else:
            base = 35
    else:
        base = DEFEAT_CONSOLATION_FRAGMENTS if lives_remaining_after > 0 else 0

    amulet_bonus = (AMULET_DUEL_BONUS_FRAGMENTS
                    if grant_amulet_bonus and "amuleto_do_mercador" in build.equipped_artifacts else 0)
    if not won and lives_remaining_after <= 0:
        amulet_bonus = 0

    total = base + amulet_bonus
    return {
        "base_fragments": base,
        "amulet_bonus": amulet_bonus,
        "total_fragments": total,
        "is_consolation": (not won and lives_remaining_after > 0),
    }


def reserve_wager(build: RunBuildState, wager_id: str) -> ActiveWager:
    """Select an optional challenge without changing the player's balance."""
    wid = str(wager_id)
    if wid not in WAGER_CATALOG:
        raise ValueError(PlayerText("errors.wagerUnavailable", f"Desafio desconhecido: {wid}"))
    return WAGER_CATALOG[wid]


def settle_wager(
    build: RunBuildState, wager: Optional[ActiveWager], won: bool, *, clean_win: bool = False,
    first_hand_win: bool = False, grimoire_swap: bool = False,
) -> dict:
    """Award the bonus only after the duel meets its saved condition."""
    if wager is None:
        return {
            "wager_id": None,
            "name": None,
            "stake": 0,
            "won": False,
            "payout_fragments": 0,
            "bonus_rerolls": 0,
            "net_fragments": 0,
        }
    goals = {None: True, "clean_win": clean_win, "first_hand_win": first_hand_win,
             "grimoire_swap": grimoire_swap}
    fulfilled = won and goals.get(wager.objective, False)
    reward = wager.payout_fragments if fulfilled else 0
    rerolls = wager.bonus_rerolls if fulfilled else 0
    build.fragments += reward
    build.free_rerolls += rerolls
    build.validate()
    return {
        "wager_id": wager.wager_id,
        "name": wager.name,
        "stake": 0,
        "won": fulfilled,
        "payout_fragments": reward,
        "bonus_rerolls": rerolls,
        "net_fragments": reward,
    }


@dataclass(frozen=True)
class JourneyEventChoice:
    choice_id: str
    title: str
    subtitle: str
    detail: str
    enabled: bool
    disabled_reason: Optional[str] = None
    payload: Optional[Dict[str, object]] = None

    def to_dict(self) -> dict:
        return {
            "choice_id": self.choice_id,
            "title": self.title,
            "subtitle": self.subtitle,
            "detail": self.detail,
            "enabled": self.enabled,
            "disabled_reason": self.disabled_reason,
            "payload": dict(self.payload or {}),
        }

    @classmethod
    def from_dict(cls, data: dict) -> "JourneyEventChoice":
        return cls(
            choice_id=str(data["choice_id"]),
            title=str(data["title"]),
            subtitle=str(data["subtitle"]),
            detail=str(data["detail"]),
            enabled=bool(data.get("enabled", True)),
            disabled_reason=data.get("disabled_reason"),
            payload=dict(data.get("payload", {})),
        )


def generate_journey_event(
    build: RunBuildState,
    *,
    rng: random.Random,
    lives: int,
    max_lives: int,
    node_id: str,
) -> dict:
    """Create the Sanctuary interlude event between Act I and Act II."""
    injured = lives < max_lives
    if injured:
        vitality_choice = JourneyEventChoice(
            choice_id="restaurar_vitalidade",
            title="Fonte da Vitalidade",
            subtitle="Recuperação e Reserva",
            detail="Restaura +1 Vida e concede +15 Fragmentos Arcanos.",
            enabled=True,
            payload={"heal_lives": 1, "fragments": 15, "free_rerolls": 0},
        )
    else:
        vitality_choice = JourneyEventChoice(
            choice_id="restaurar_vitalidade",
            title="Vigília Plena",
            subtitle="Preparo Econômico",
            detail="Vida já está completa: concede +35 Fragmentos Arcanos e +1 Reroll Gratuito.",
            enabled=True,
            payload={"heal_lives": 0, "fragments": 35, "free_rerolls": 1},
        )

    # Forge choice: free upgrade for active un-upgraded power (deterministic choice A) or unowned build upgrade
    unupgraded = [p for p in build.inventory.grimoire if p.value not in build.power_upgrades]
    if unupgraded:
        target_p = rng.choice(unupgraded)
        sp = power_spec(target_p, GRIMOIRE_CONDITION)
        up_spec = get_power_upgrade_options(target_p.value)[0]
        forge_choice = JourneyEventChoice(
            choice_id="forja_arcana",
            title=f"Forja do Santuário: {up_spec.name}",
            subtitle=f"Aprimoramento Gratuito · {sp.name}",
            detail=up_spec.summary,
            enabled=True,
            payload={"kind": "power", "power_id": target_p.value, "upgrade_id": up_spec.upgrade_id},
        )
    else:
        unowned_build = [b for b in ORDERED_BUILD_UPGRADE_IDS if b not in build.build_upgrades]
        if unowned_build:
            bid = rng.choice(unowned_build)
            bspec = BUILD_UPGRADE_CATALOG[bid]
            forge_choice = JourneyEventChoice(
                choice_id="forja_arcana",
                title=f"Forja do Santuário: {bspec.name}",
                subtitle="Capacidade da Build Gratuita",
                detail=bspec.summary,
                enabled=True,
                payload={"kind": "build", "upgrade_id": bid},
            )
        else:
            forge_choice = JourneyEventChoice(
                choice_id="forja_arcana",
                title="Forja do Santuário: Reserva",
                subtitle="Excedente Arcano",
                detail="Grimório já aprimorado: concede +40 Fragmentos Arcanos.",
                enabled=True,
                payload={"kind": "fragments", "fragments": 40},
            )

    # Risk treasure choice: trade 1 life for curated artifact if >1 life and unowned artifacts remain, else +45 Fragments + 1 reroll
    unowned_arts = [a for a in ORDERED_ARTIFACT_IDS if a not in build.owned_artifacts]
    if unowned_arts:
        picked_art = rng.choice(unowned_arts)
        aspec = ARTIFACT_CATALOG[picked_art]
        can_pay_life = lives > 1
        risk_choice = JourneyEventChoice(
            choice_id="tesouro_arriscado",
            title=f"Relicário de Sangue: {aspec.name}",
            subtitle="Sacrifício Opcional (-1 Vida)",
            detail=f"Sacrifique 1 Vida para obter {aspec.name} ({aspec.summary}) e +1 Reroll Gratuito.",
            enabled=can_pay_life,
            disabled_reason="Exige ao menos 2 Vidas para não encerrar a jornada." if not can_pay_life else None,
            payload={"kind": "artifact_sacrifice", "artifact_id": picked_art, "life_cost": 1, "free_rerolls": 1},
        )
    else:
        risk_choice = JourneyEventChoice(
            choice_id="tesouro_arriscado",
            title="Cofre Antigo",
            subtitle="Tesouro Opcional",
            detail="Receba +45 Fragmentos Arcanos e +1 Reroll Gratuito.",
            enabled=True,
            payload={"kind": "fragments", "fragments": 45, "free_rerolls": 1},
        )

    return {
        "node_id": node_id,
        "title": "Santuário da Travessia",
        "description": "Antes de enfrentar os desafios do Ato II, escolha uma bênção do santuário para consolidar sua jornada.",
        "choices": [vitality_choice.to_dict(), forge_choice.to_dict(), risk_choice.to_dict()],
        "chosen_id": None,
    }


def apply_journey_event_choice(
    build: RunBuildState,
    event_state: dict,
    choice_id: str,
    *,
    lives: int,
    max_lives: int,
) -> dict:
    """Validate and apply the player's chosen Sanctuary event action atomically."""
    if event_state.get("chosen_id"):
        raise ValueError(PlayerText("errors.eventAlreadyResolved", "Este evento do santuário já foi resolvido."))
    choices = {c["choice_id"]: JourneyEventChoice.from_dict(c) for c in event_state.get("choices", [])}
    choice = choices.get(choice_id)
    if choice is None:
        raise ValueError(PlayerText("errors.invalidEventChoice", f"Escolha inválida no santuário: {choice_id}"))
    if not choice.enabled:
        raise ValueError(choice.disabled_reason or "Escolha indisponível no momento.")

    payload = choice.payload or {}
    new_lives = lives
    if choice.choice_id == "restaurar_vitalidade":
        heal = int(payload.get("heal_lives", 0))
        frag = int(payload.get("fragments", 0))
        free = int(payload.get("free_rerolls", 0))
        build.fragments += frag
        build.free_rerolls += free
        new_lives = min(max_lives, lives + heal)
    elif choice.choice_id == "forja_arcana":
        kind = str(payload.get("kind"))
        if kind == "power":
            apply_power_upgrade(build, PowerId(str(payload["power_id"])), str(payload["upgrade_id"]))
        elif kind == "build":
            apply_build_upgrade(build, str(payload["upgrade_id"]))
        else:
            build.fragments += int(payload.get("fragments", 40))
    elif choice.choice_id == "tesouro_arriscado":
        kind = str(payload.get("kind"))
        if kind == "artifact_sacrifice":
            life_cost = int(payload.get("life_cost", 1))
            if lives - life_cost < 1:
                raise ValueError(PlayerText("errors.healthRequired", "Vidas insuficientes para realizar o sacrifício."))
            aid = str(payload["artifact_id"])
            add_artifact(build, aid, auto_equip=True)
            build.free_rerolls += int(payload.get("free_rerolls", 0))
            new_lives = lives - life_cost
        else:
            build.fragments += int(payload.get("fragments", 45))
            build.free_rerolls += int(payload.get("free_rerolls", 0))
    else:
        raise ValueError(f"Escolha desconhecida no santuário: {choice_id}")

    build.validate()
    event_state["chosen_id"] = choice_id
    return {"choice_id": choice_id, "title": choice.title, "lives": new_lives}
