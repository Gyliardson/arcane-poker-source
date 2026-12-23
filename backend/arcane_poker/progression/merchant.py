"""Atomic Arcana Merchant: curated stock, amulet discount, bounded rerolls, buy & sell (P05)."""

from __future__ import annotations

import math
import random
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Sequence

from arcane_poker.player_text import PlayerText
from arcane_poker.config.balance import PowerId
from arcane_poker.lab.power_catalog import GRIMOIRE_CONDITION, power_ids, power_spec
from arcane_poker.progression.artifacts import ARTIFACT_CATALOG, ORDERED_ARTIFACT_IDS
from arcane_poker.progression.inventory import (
    add_artifact,
    add_power_to_collection,
    apply_build_upgrade,
    apply_power_upgrade,
)
from arcane_poker.progression.models import MAX_COLLECTION_SIZE, RunBuildState
from arcane_poker.progression.starter import CAPSTONE_POWERS
from arcane_poker.progression.offer_policy import ADVANCED_ARTIFACTS, OfferPolicy
from arcane_poker.progression.upgrades import (
    PRECISE_TRANSMUTATION_JOURNEY_SUMMARY,
    BUILD_UPGRADE_CATALOG,
    ORDERED_BUILD_UPGRADE_IDS,
    get_power_upgrade_options,
)

MAX_MERCHANT_REROLLS = 2
BASE_MERCHANT_REROLL_COST = 20
NO_DIFFERENT_OFFERS = "Sem ofertas diferentes para renovar."
AMULET_DISCOUNT_RATE = 0.20
STANDARD_POWER_PRICE = 45
CAPSTONE_POWER_PRICE = 60
SERVICE_HEAL_PRICE = 45
SERVICE_SCOUT_PRICE = 30


def _discounted_price(build: RunBuildState, base_price: int) -> int:
    if "amuleto_do_mercador" in build.equipped_artifacts:
        return max(1, int(math.floor(base_price * (1.0 - AMULET_DISCOUNT_RATE))))
    return base_price


@dataclass
class MerchantOffer:
    offer_id: str
    kind: str  # "power" | "artifact" | "power_upgrade" | "build_upgrade" | "service"
    target_id: str
    name: str
    subtitle: str
    detail: str
    base_price: int
    price: int
    purchased: bool = False
    payload: Dict[str, object] = field(default_factory=dict)

    def to_dict(self) -> dict:
        return {
            "offer_id": self.offer_id,
            "kind": self.kind,
            "target_id": self.target_id,
            "name": self.name,
            "subtitle": self.subtitle,
            "detail": self.detail,
            "base_price": self.base_price,
            "price": self.price,
            "purchased": self.purchased,
            "payload": dict(self.payload),
        }

    @classmethod
    def from_dict(cls, data: dict) -> "MerchantOffer":
        return cls(
            offer_id=str(data["offer_id"]),
            kind=str(data["kind"]),
            target_id=str(data["target_id"]),
            name=str(data["name"]),
            subtitle=str(data["subtitle"]),
            detail=str(data["detail"]),
            base_price=int(data["base_price"]),
            price=int(data["price"]),
            purchased=bool(data.get("purchased", False)),
            payload=dict(data.get("payload", {})),
        )


@dataclass
class MerchantStockState:
    node_id: str
    offers: List[MerchantOffer]
    rerolls_used: int = 0
    max_rerolls: int = MAX_MERCHANT_REROLLS
    reroll_cost: int = BASE_MERCHANT_REROLL_COST
    discount_pct: int = 0
    seen_ids: List[str] = field(default_factory=list)
    free_reroll_granted: bool = False

    def next_reroll_cost(self, build: RunBuildState) -> Optional[int]:
        if self.rerolls_used >= self.max_rerolls:
            return None
        if build.free_rerolls > 0:
            return 0
        return _discounted_price(build, self.reroll_cost)

    def to_public_dict(self, build: RunBuildState, *, precise_transmutation: bool = False,
                       has_different_offers: bool = True) -> dict:
        next_cost = self.next_reroll_cost(build)
        unavailable = NO_DIFFERENT_OFFERS if next_cost is not None and not has_different_offers else None
        return {
            "node_id": self.node_id,
            "offers": [
                {**o.to_dict(), "detail": PRECISE_TRANSMUTATION_JOURNEY_SUMMARY}
                if precise_transmutation and o.target_id == "transmutacao_precisa" else o.to_dict()
                for o in self.offers
            ],
            "rerolls_used": self.rerolls_used,
            "max_rerolls": self.max_rerolls,
            "next_reroll_cost": next_cost,
            "can_reroll": next_cost is not None and build.fragments >= next_cost and unavailable is None,
            "reroll_unavailable_reason": unavailable,
            "discount_pct": self.discount_pct,
            "seen_ids": list(self.seen_ids),
            "free_reroll_granted": self.free_reroll_granted,
        }

    def to_storage_dict(self) -> dict:
        return {
            "node_id": self.node_id,
            "offers": [o.to_dict() for o in self.offers],
            "rerolls_used": self.rerolls_used,
            "max_rerolls": self.max_rerolls,
            "reroll_cost": self.reroll_cost,
            "discount_pct": self.discount_pct,
            "seen_ids": list(self.seen_ids),
            "free_reroll_granted": self.free_reroll_granted,
        }

    @classmethod
    def from_storage_dict(cls, data: dict) -> "MerchantStockState":
        return cls(
            node_id=str(data.get("node_id", "")),
            offers=[MerchantOffer.from_dict(o) for o in data.get("offers", [])],
            rerolls_used=int(data.get("rerolls_used", 0)),
            max_rerolls=int(data.get("max_rerolls", MAX_MERCHANT_REROLLS)),
            reroll_cost=int(data.get("reroll_cost", BASE_MERCHANT_REROLL_COST)),
            discount_pct=int(data.get("discount_pct", 0)),
            seen_ids=[str(x) for x in data.get("seen_ids", [])],
            free_reroll_granted=bool(data.get("free_reroll_granted", False)),
        )


def _generate_stock_offers(
    build: RunBuildState,
    *,
    rng: random.Random,
    act: int,
    lives: int,
    max_lives: int,
    seen: set[str],
    purchased_offers: Sequence[MerchantOffer] = (),
    policy: OfferPolicy | None = None,
) -> List[MerchantOffer]:
    purchased_targets = {o.offer_id for o in purchased_offers}
    offers: List[MerchantOffer] = list(purchased_offers)

    # 1. Up to 2 powers
    slots = policy.merchant_slots if policy else 2
    want_powers = max(0, slots - sum(1 for o in purchased_offers if o.kind == "power"))
    if want_powers > 0 and len(build.inventory.collection) < MAX_COLLECTION_SIZE:
        owned_p = set(build.inventory.collection)
        pool_p = [
            p for p in power_ids(GRIMOIRE_CONDITION)
            if p not in owned_p
            and f"power:{p.value}" not in purchased_targets
            and (p not in CAPSTONE_POWERS or (policy.advanced if policy else act >= 2 or len(owned_p) >= 6))
        ]
        fresh_p = [p for p in pool_p if f"power:{p.value}" not in seen]
        use_p = fresh_p if len(fresh_p) >= want_powers else (fresh_p + [p for p in pool_p if p not in fresh_p])
        rng.shuffle(use_p)
        for p in use_p[:want_powers]:
            sp = power_spec(p, GRIMOIRE_CONDITION)
            base_p = CAPSTONE_POWER_PRICE if p in CAPSTONE_POWERS else STANDARD_POWER_PRICE
            offers.append(
                MerchantOffer(
                    offer_id=f"power:{p.value}",
                    kind="power",
                    target_id=p.value,
                    name=sp.name,
                    subtitle=f"Poder · {sp.category.value.capitalize()}",
                    detail=sp.summary,
                    base_price=base_p,
                    price=_discounted_price(build, base_p),
                    payload={"power_id": p.value, **({"advanced": True} if policy and p in CAPSTONE_POWERS else {})},
                )
            )

    # 2. Up to 2 artifacts
    want_arts = max(0, slots - sum(1 for o in purchased_offers if o.kind == "artifact"))
    if want_arts > 0:
        owned_a = set(build.owned_artifacts)
        pool_a = [
            aid for aid in ORDERED_ARTIFACT_IDS
            if aid not in owned_a and f"artifact:{aid}" not in purchased_targets
            and (policy is None or policy.advanced or aid not in ADVANCED_ARTIFACTS)
        ]
        fresh_a = [a for a in pool_a if f"artifact:{a}" not in seen]
        use_a = fresh_a if len(fresh_a) >= want_arts else (fresh_a + [a for a in pool_a if a not in fresh_a])
        rng.shuffle(use_a)
        for aid in use_a[:want_arts]:
            aspec = ARTIFACT_CATALOG[aid]
            offers.append(
                MerchantOffer(
                    offer_id=f"artifact:{aid}",
                    kind="artifact",
                    target_id=aid,
                    name=aspec.name,
                    subtitle=f"Artefato · {aspec.category.capitalize()}",
                    detail=aspec.summary,
                    base_price=aspec.price,
                    price=_discounted_price(build, aspec.price),
                    payload={"artifact_id": aid, **({"advanced": True} if policy and aid in ADVANCED_ARTIFACTS else {})},
                )
            )

    # 3. 1 power upgrade (for an un-upgraded owned power; picks one clear branch for shop immediacy)
    if not any(o.kind == "power_upgrade" for o in purchased_offers):
        eligible_p = [
            p for p in [*build.inventory.grimoire, *build.inventory.vault_powers]
            if p.value not in build.power_upgrades
        ]
        spec_choices = []
        for p in eligible_p:
            for sp_u in get_power_upgrade_options(p.value):
                oid = f"power_upgrade:{sp_u.upgrade_id}"
                if oid not in purchased_targets:
                    spec_choices.append((p, sp_u))
        fresh_u = [pair for pair in spec_choices if f"power_upgrade:{pair[1].upgrade_id}" not in seen]
        pool_u = fresh_u if fresh_u else spec_choices
        if pool_u:
            p, u_spec = rng.choice(pool_u)
            pspec = power_spec(p, GRIMOIRE_CONDITION)
            offers.append(
                MerchantOffer(
                    offer_id=f"power_upgrade:{u_spec.upgrade_id}",
                    kind="power_upgrade",
                    target_id=u_spec.upgrade_id,
                    name=u_spec.name,
                    subtitle=f"Aprimoramento · {pspec.name}",
                    detail=u_spec.summary,
                    base_price=u_spec.price,
                    price=_discounted_price(build, u_spec.price),
                    payload={"power_id": p.value, "upgrade_id": u_spec.upgrade_id},
                )
            )

    # 4. 1 build capacity upgrade
    if not any(o.kind == "build_upgrade" for o in purchased_offers):
        avail_b = [
            bid for bid in ORDERED_BUILD_UPGRADE_IDS
            if bid not in build.build_upgrades and f"build_upgrade:{bid}" not in purchased_targets
        ]
        fresh_b = [b for b in avail_b if f"build_upgrade:{b}" not in seen]
        pool_b = fresh_b if fresh_b else avail_b
        if pool_b:
            bid = rng.choice(pool_b)
            bspec = BUILD_UPGRADE_CATALOG[bid]
            offers.append(
                MerchantOffer(
                    offer_id=f"build_upgrade:{bid}",
                    kind="build_upgrade",
                    target_id=bid,
                    name=bspec.name,
                    subtitle="Capacidade da Build",
                    detail=bspec.summary,
                    base_price=bspec.price,
                    price=_discounted_price(build, bspec.price),
                    payload={"upgrade_id": bid},
                )
            )

    # 5. 1 service (heal +1 life if injured, else advanced rival dossier scouting)
    if not any(o.kind == "service" for o in purchased_offers):
        if lives < max_lives:
            offers.append(
                MerchantOffer(
                    offer_id="service:heal_life",
                    kind="service",
                    target_id="heal_life",
                    name="Tônico de Vitalidade",
                    subtitle="Serviço · Recuperação",
                    detail="Restaura +1 Vida imediatamente antes do próximo confronto.",
                    base_price=SERVICE_HEAL_PRICE,
                    price=_discounted_price(build, SERVICE_HEAL_PRICE),
                    payload={"service": "heal_life", "amount": 1},
                )
            )
        else:
            offers.append(
                MerchantOffer(
                    offer_id="service:scout_dossier",
                    kind="service",
                    target_id="scout_dossier",
                    name="Dossiê de Espionagem",
                    subtitle="Serviço · Informação",
                    detail="Revela +2 poderes ocultos do próximo adversário antes do duelo.",
                    base_price=SERVICE_SCOUT_PRICE,
                    price=_discounted_price(build, SERVICE_SCOUT_PRICE),
                    payload={"service": "scout_dossier", "amount": 2},
                )
            )

    return offers


def generate_merchant_stock(
    build: RunBuildState,
    *,
    rng: random.Random,
    act: int,
    lives: int,
    max_lives: int,
    node_id: str,
    seen_ids: Sequence[str] = (),
    free_reroll_granted: bool = False,
    grant_amulet_refresh: bool = True,
    policy: OfferPolicy | None = None,
) -> MerchantStockState:
    """Generate curated shop inventory for a Merchant node."""
    if grant_amulet_refresh and not free_reroll_granted and "amuleto_do_mercador" in build.equipped_artifacts:
        build.free_rerolls += 1
        free_reroll_granted = True

    discount_pct = int(AMULET_DISCOUNT_RATE * 100) if "amuleto_do_mercador" in build.equipped_artifacts else 0
    offers = _generate_stock_offers(
        build, rng=rng, act=act, lives=lives, max_lives=max_lives, seen=set(seen_ids), policy=policy
    )
    merged_seen = list(dict.fromkeys([*seen_ids, *(o.offer_id for o in offers if o.kind != "service")]))
    return MerchantStockState(
        node_id=node_id,
        offers=offers,
        discount_pct=discount_pct,
        seen_ids=merged_seen,
        free_reroll_granted=free_reroll_granted,
    )


def buy_merchant_offer(
    build: RunBuildState,
    stock: MerchantStockState,
    offer_id: str,
    *,
    lives: int,
    max_lives: int,
    extra_scout_count: int = 0,
) -> dict:
    """Atomically purchase a single item/service from the Merchant; zero partial mutation on failure."""
    offer = next((o for o in stock.offers if o.offer_id == offer_id), None)
    if offer is None:
        raise ValueError(PlayerText("errors.merchantOfferUnavailable", f"Oferta inexistente nesta loja: {offer_id}"))
    if offer.purchased:
        raise ValueError(PlayerText("errors.merchantOfferBought", "Esta oferta já foi adquirida nesta visita."))
    if build.fragments < offer.price:
        raise ValueError(PlayerText("errors.shardsBalance", f"Fragmentos insuficientes (custa {offer.price}, saldo {build.fragments}).", cost=offer.price, balance=build.fragments))

    new_lives = lives
    new_scout = extra_scout_count

    # Pre-validate domain operation on a scratch copy concept / strict checks before deducting fragments
    if offer.kind == "power":
        pid = PowerId(str(offer.payload["power_id"]))
        add_power_to_collection(build, pid)
    elif offer.kind == "artifact":
        add_artifact(build, str(offer.payload["artifact_id"]), auto_equip=True)
    elif offer.kind == "power_upgrade":
        apply_power_upgrade(build, PowerId(str(offer.payload["power_id"])), str(offer.payload["upgrade_id"]))
    elif offer.kind == "build_upgrade":
        apply_build_upgrade(build, str(offer.payload["upgrade_id"]))
    elif offer.kind == "service":
        srv = str(offer.payload.get("service"))
        amt = int(offer.payload.get("amount", 1))
        if srv == "heal_life":
            if lives >= max_lives:
                raise ValueError(PlayerText("errors.healthFull", "Sua vitalidade já está no máximo."))
            new_lives = min(max_lives, lives + amt)
        elif srv == "scout_dossier":
            new_scout += amt
        else:
            raise ValueError(f"Serviço desconhecido: {srv}")
    else:
        raise ValueError(f"Tipo de oferta inválido: {offer.kind}")

    build.fragments -= offer.price
    build.validate()
    offer.purchased = True
    return {
        "offer_id": offer.offer_id,
        "kind": offer.kind,
        "name": offer.name,
        "price_paid": offer.price,
        "lives": new_lives,
        "extra_scout_count": new_scout,
    }


def preview_merchant_reroll(
    build: RunBuildState,
    stock: MerchantStockState,
    *,
    rng: random.Random,
    act: int,
    lives: int,
    max_lives: int,
    policy: OfferPolicy | None = None,
) -> tuple[list[MerchantOffer], list[str]] | None:
    """Plan the next stock without charging or changing the current offers."""
    purchased = [o for o in stock.offers if o.purchased]
    seen = list(dict.fromkeys([*stock.seen_ids, *(o.offer_id for o in stock.offers if o.kind != "service")]))
    offers = _generate_stock_offers(
        build, rng=rng, act=act, lives=lives, max_lives=max_lives,
        seen=set(seen), purchased_offers=purchased, policy=policy,
    )
    current = {o.offer_id for o in stock.offers if not o.purchased}
    if not any(o.offer_id not in current for o in offers if not o.purchased):
        return None
    return offers, seen


def reroll_merchant_stock(
    build: RunBuildState,
    stock: MerchantStockState,
    *,
    rng: random.Random,
    act: int,
    lives: int,
    max_lives: int,
    policy: OfferPolicy | None = None,
) -> MerchantStockState:
    """Reroll unpurchased items in Merchant stock with bounded cap and atomic cost deduction."""
    if stock.rerolls_used >= stock.max_rerolls:
        raise ValueError(PlayerText("errors.stockRefreshLimit", "Limite máximo de renovações de estoque atingido nesta loja."))
    cost = stock.next_reroll_cost(build)
    if cost is None:
        raise ValueError(PlayerText("errors.stockRefreshLimit", "Limite máximo de renovações de estoque atingido nesta loja."))
    if cost > 0 and build.fragments < cost:
        raise ValueError(PlayerText("errors.shardsRequired", f"Fragmentos insuficientes para renovar a loja (custa {cost}).", cost=cost))

    preview_rng = random.Random()
    preview_rng.setstate(rng.getstate())
    preview = preview_merchant_reroll(
        build, stock, rng=preview_rng, act=act, lives=lives, max_lives=max_lives, policy=policy,
    )
    if preview is None:
        raise ValueError(PlayerText("errors.noDifferentStock", NO_DIFFERENT_OFFERS))
    new_offers, seen_before = preview

    if cost == 0:
        build.free_rerolls -= 1
    else:
        build.fragments -= cost
    build.validate()

    stock.offers = new_offers
    stock.rerolls_used += 1
    stock.discount_pct = int(AMULET_DISCOUNT_RATE * 100) if "amuleto_do_mercador" in build.equipped_artifacts else 0
    stock.seen_ids = list(dict.fromkeys([*seen_before, *(o.offer_id for o in new_offers if o.kind != "service")]))
    rng.setstate(preview_rng.getstate())
    return stock
