"""Journey acquisition, contracts and services used by the normal Portal."""

from dataclasses import dataclass, replace
from typing import TYPE_CHECKING

from arcane_poker.config.balance import PowerId
from arcane_poker.lab.power_catalog import GRIMOIRE_CONDITION, power_ids
from arcane_poker.lab.variants import resolve_journey_duel_rules
from arcane_poker.progression.economy import WAGER_CATALOG
from arcane_poker.progression.encounter_conditions import with_encounter_condition
from arcane_poker.progression.models import MAX_COLLECTION_SIZE, ActiveWager, JourneyStage, NodeKind
from arcane_poker.progression.modifiers import compile_seat_modifiers
from arcane_poker.progression.offer_policy import OfferPolicy
from arcane_poker.progression.rewards import RewardScreenState
from arcane_poker.progression.upgrades import get_power_upgrade_options

if TYPE_CHECKING:
    from arcane_poker.progression.journey_manager import JourneyRunState
    from arcane_poker.progression.models import JourneyNode

RULES = resolve_journey_duel_rules()
RESERVE_ID = "cache:adaptation_reserve"
HIGH_RISK = {NodeKind.ELITE, NodeKind.CHALLENGE, NodeKind.BOSS}
SERVICE_NODES = {NodeKind.ELITE, NodeKind.BOSS}
PROGRESSION_CONTRACTS = ("vantagem_abertura", "prova_adaptacao")
OPENING_CONTRACTS = ("aposta_duelista", "contrato_pressao")


def amulet_full_effect(run: "JourneyRunState") -> bool:
    return not run.uses_v080_rules or run.mode != "expedition" or run.act_number == 1


def acquisition_policy(run: "JourneyRunState", node: "JourneyNode | None") -> OfferPolicy | None:
    if not run.uses_v080_rules or node is None or node.act == 1:
        return None
    kind = node.effective_kind
    high_risk = kind in HIGH_RISK or kind == NodeKind.RELIC
    return OfferPolicy(
        advanced=high_risk or (run.mode == "expedition" and kind == NodeKind.MERCHANT and node.act >= 3),
        prioritize_advanced=high_risk,
        merchant_slots=2 if run.mode == "chronicle" or node.act == 2 else 1,
    )


def reserve_pending(run: "JourneyRunState") -> bool:
    return any(event.get("type") == "adaptation_reserve" and event.get("before_duel") == run.duels_played
               for event in reversed(run.history))


def apply_reserve_offer(run: "JourneyRunState", reward: RewardScreenState) -> None:
    if not run.uses_v080_rules or run.act_number < 2 or reward.is_recovery:
        return
    pending = reserve_pending(run)
    offers = []
    for offer in reward.offers:
        if offer.axis != "cache":
            offers.append(offer)
        elif not pending:
            offers.append(replace(
                offer, offer_id=RESERVE_ID, title="Reserva de Adaptação", subtitle="Preparo",
                detail="No próximo duelo, cada troca do poder adaptável concede até +1 Foco adicional.",
                payload={"fragments": 0, "free_rerolls": 0, "heal_lives": 0},
            ))
    reward.offers = offers


def rival_initial_focus(run: "JourneyRunState", node: "JourneyNode") -> int:
    return run.pending_next_duel_rival_focus + int(node.challenge_modifier == "rival_focus_1")


def contract_options(run: "JourneyRunState", node: "JourneyNode") -> list[tuple[ActiveWager, str | None]]:
    if not run.uses_v080_rules:
        return [(WAGER_CATALOG[contract_id], None) for contract_id in OPENING_CONTRACTS]

    opening = node.act == 1
    if not opening and (node.act < 2 or node.effective_kind not in HIGH_RISK):
        return []
    rival = node.enemy
    assert rival is not None
    modifiers = with_encounter_condition(
        compile_seat_modifiers(rival.artifacts, dict(rival.power_upgrades),
                               hand1_focus_bonus=rival_initial_focus(run, node)),
        node.encounter_condition,
    )
    block = None
    if run.pending_conditional_bounty:
        block = "pendingBounty"
    elif not opening:
        if any(event.get("type") == "journey_contract" and event.get("act") == node.act for event in run.history):
            block = "used"
        elif run.lives < 2:
            block = "needLives"

    offers = []
    for contract_id in OPENING_CONTRACTS if opening else PROGRESSION_CONTRACTS:
        wager = WAGER_CATALOG[contract_id]
        reason = block
        if not reason and wager.rival_hand1_focus and modifiers.hand1_focus_bonus >= modifiers.effective_focus_max(RULES.focus_max):
            reason = "focusFull"
        if not reason and wager.rival_hand1_arcana and (
            RULES.starting_arcana + modifiers.hand1_starting_arcana_delta >= modifiers.effective_max_arcana(RULES.max_arcana)
        ):
            reason = "arcanaFull"
        offers.append((wager, reason))
    return offers


@dataclass(frozen=True)
class Service:
    service_id: str
    kind: str
    price: int
    power: PowerId | None = None
    upgrade: str | None = None
    outgoing: PowerId | None = None

    def to_dict(self) -> dict:
        return {
            "id": self.service_id, "kind": self.kind, "price": self.price,
            "power": self.power.value if self.power else None,
            "upgrade": self.upgrade,
            "outgoing": self.outgoing.value if self.outgoing else None,
        }


def act_service(run: "JourneyRunState") -> dict | None:
    return next((event for event in reversed(run.history)
                 if event.get("type") == "journey_service" and event.get("act") == run.act_number), None)


def _upgrade_services(run: "JourneyRunState", *, allow_specialize: bool) -> list[Service]:
    services = []
    for power in run.build.inventory.grimoire[:4]:
        current = run.build.power_upgrades.get(power.value)
        if current is None and not allow_specialize:
            continue
        kind, price = ("reforge", 35) if current else ("specialize", 45)
        services.extend(Service(f"{kind}:{power.value}:{upgrade.upgrade_id}", kind, price, power, upgrade.upgrade_id)
                        for upgrade in get_power_upgrade_options(power.value) if upgrade.upgrade_id != current)
    return services


def _vault_services(run: "JourneyRunState", node: "JourneyNode") -> list[Service]:
    inventory = run.build.inventory
    if run.act_number < 7 or len(inventory.collection) < MAX_COLLECTION_SIZE:
        return []
    unowned = [power for power in power_ids(GRIMOIRE_CONDITION) if power not in inventory.collection]
    if not unowned:
        return []
    incoming = unowned[(run.seed + run.act_number + node.index) % len(unowned)]
    eligible = [power for power in inventory.vault_powers if power.value not in run.build.power_upgrades]
    return [Service(f"exchange:{power.value}:{incoming.value}", "exchange", 35, incoming, outgoing=power)
            for power in eligible[:2]]


def service_options(run: "JourneyRunState") -> list[Service]:
    node = run.current_node()
    if not run.uses_v080_rules or run.stage != JourneyStage.PREP or node is None or act_service(run):
        return []
    if node.is_optional_challenge or node.effective_kind == NodeKind.CHALLENGE:
        return []
    if run.mode == "chronicle":
        return (_upgrade_services(run, allow_specialize=True)
                if run.act_number >= 2 and node.effective_kind == NodeKind.BOSS else [])
    if run.act_number < 4:
        return []

    modifiers = with_encounter_condition(
        compile_seat_modifiers(run.build.equipped_artifacts, run.build.power_upgrades, run.build.build_upgrades),
        node.encounter_condition,
    )
    offers = []
    if RULES.starting_arcana + modifiers.hand1_starting_arcana_delta < modifiers.effective_max_arcana(RULES.max_arcana):
        offers.append(Service("preparation", "preparation", 35))
    if modifiers.swap_recovery_bonus == 0:
        offers.append(Service("adaptation", "adaptation", 30))
    if not modifiers.concentrate_preserves_focus:
        offers.append(Service("channeling", "channeling", 30))
    if node.effective_kind in SERVICE_NODES:
        offers.extend(_upgrade_services(run, allow_specialize=False))
        offers.extend(_vault_services(run, node))
    return offers
