"""Multi-axis post-duel rewards, bounded anti-waste rerolls, and safe skip mechanics (P05)."""

from __future__ import annotations

import random
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Sequence, Tuple

from arcane_poker.player_text import PlayerText
from arcane_poker.config.balance import PowerCategory, PowerId
from arcane_poker.lab.power_catalog import GRIMOIRE_CONDITION, power_ids, power_spec
from arcane_poker.progression.artifacts import ARTIFACT_CATALOG, ORDERED_ARTIFACT_IDS
from arcane_poker.progression.inventory import (
    add_artifact,
    add_power_to_collection,
    apply_build_upgrade,
    apply_power_upgrade,
)
from arcane_poker.progression.models import MAX_COLLECTION_SIZE, NodeKind, RunBuildState
from arcane_poker.progression.starter import CAPSTONE_POWERS
from arcane_poker.progression.offer_policy import ADVANCED_ARTIFACTS, OfferPolicy
from arcane_poker.progression.upgrades import (
    PRECISE_TRANSMUTATION_JOURNEY_SUMMARY,
    BUILD_UPGRADE_CATALOG,
    ORDERED_BUILD_UPGRADE_IDS,
    get_power_upgrade_options,
)

DEFAULT_REROLL_COSTS: Tuple[int, int] = (15, 25)
MAX_REWARD_REROLLS = 2
SKIP_REWARD_FRAGMENTS = 15


@dataclass(frozen=True)
class RewardOffer:
    offer_id: str
    axis: str  # "power" | "upgrade" | "artifact" | "cache"
    title: str
    subtitle: str
    detail: str
    payload: Dict[str, object]
    branches: Optional[List[dict]] = None

    def to_dict(self) -> dict:
        return {
            "offer_id": self.offer_id,
            "axis": self.axis,
            "title": self.title,
            "subtitle": self.subtitle,
            "detail": self.detail,
            "payload": dict(self.payload),
            "branches": [dict(b) for b in self.branches] if self.branches is not None else None,
        }

    @classmethod
    def from_dict(cls, data: dict) -> "RewardOffer":
        branches_raw = data.get("branches")
        return cls(
            offer_id=str(data["offer_id"]),
            axis=str(data["axis"]),
            title=str(data["title"]),
            subtitle=str(data["subtitle"]),
            detail=str(data["detail"]),
            payload=dict(data.get("payload", {})),
            branches=[dict(b) for b in branches_raw] if branches_raw is not None else None,
        )


@dataclass
class RewardScreenState:
    source_node_id: str
    is_recovery: bool
    offers: List[RewardOffer]
    rerolls_used: int = 0
    max_rerolls: int = MAX_REWARD_REROLLS
    reroll_costs: Tuple[int, ...] = DEFAULT_REROLL_COSTS
    seen_offer_ids: List[str] = field(default_factory=list)
    skip_fragments: int = SKIP_REWARD_FRAGMENTS
    free_reroll_granted: bool = False
    claimed_offer_id: Optional[str] = None

    def next_reroll_cost(self, build: RunBuildState) -> Optional[int]:
        if self.rerolls_used >= self.max_rerolls:
            return None
        if build.free_rerolls > 0:
            return 0
        idx = min(self.rerolls_used, len(self.reroll_costs) - 1)
        return self.reroll_costs[idx]

    def to_public_dict(self, build: RunBuildState, *, precise_transmutation: bool = False) -> dict:
        next_cost = self.next_reroll_cost(build)
        offers = [o.to_dict() for o in self.offers]
        if precise_transmutation:
            for offer in offers:
                for branch in offer["branches"] or ():
                    if branch["upgrade_id"] == "transmutacao_precisa":
                        offer["detail"] = offer["detail"].replace(branch["summary"], PRECISE_TRANSMUTATION_JOURNEY_SUMMARY)
                        branch["summary"] = PRECISE_TRANSMUTATION_JOURNEY_SUMMARY
        return {
            "source_node_id": self.source_node_id,
            "is_recovery": self.is_recovery,
            "offers": offers,
            "rerolls_used": self.rerolls_used,
            "max_rerolls": self.max_rerolls,
            "next_reroll_cost": next_cost,
            "can_reroll": next_cost is not None and build.fragments >= next_cost,
            "skip_fragments": self.skip_fragments,
            "seen_offer_ids": list(self.seen_offer_ids),
            "free_reroll_granted": self.free_reroll_granted,
        }

    def to_storage_dict(self) -> dict:
        return {
            "source_node_id": self.source_node_id,
            "is_recovery": self.is_recovery,
            "offers": [o.to_dict() for o in self.offers],
            "rerolls_used": self.rerolls_used,
            "max_rerolls": self.max_rerolls,
            "reroll_costs": list(self.reroll_costs),
            "seen_offer_ids": list(self.seen_offer_ids),
            "skip_fragments": self.skip_fragments,
            "free_reroll_granted": self.free_reroll_granted,
            "claimed_offer_id": self.claimed_offer_id,
        }

    @classmethod
    def from_storage_dict(cls, data: dict) -> "RewardScreenState":
        return cls(
            source_node_id=str(data.get("source_node_id", "")),
            is_recovery=bool(data.get("is_recovery", False)),
            offers=[RewardOffer.from_dict(o) for o in data.get("offers", [])],
            rerolls_used=int(data.get("rerolls_used", 0)),
            max_rerolls=int(data.get("max_rerolls", MAX_REWARD_REROLLS)),
            reroll_costs=tuple(int(c) for c in data.get("reroll_costs", DEFAULT_REROLL_COSTS)),
            seen_offer_ids=[str(x) for x in data.get("seen_offer_ids", [])],
            skip_fragments=int(data.get("skip_fragments", SKIP_REWARD_FRAGMENTS)),
            free_reroll_granted=bool(data.get("free_reroll_granted", False)),
            claimed_offer_id=data.get("claimed_offer_id"),
        )


def _pick_power_offer(
    build: RunBuildState,
    rng: random.Random,
    *,
    act: int,
    node_kind: NodeKind,
    seen: set[str],
    allow_seen_fallback: bool = True,
    policy: OfferPolicy | None = None,
) -> Optional[RewardOffer]:
    if len(build.inventory.collection) >= MAX_COLLECTION_SIZE:
        return None
    owned = set(build.inventory.collection)
    all_18 = list(power_ids(GRIMOIRE_CONDITION))
    unowned = [p for p in all_18 if p not in owned and (policy is None or policy.advanced or p not in CAPSTONE_POWERS)]
    if not unowned:
        return None

    fresh = [p for p in unowned if f"power:{p.value}" not in seen]
    pool = fresh if fresh else (unowned if allow_seen_fallback else [])
    if not pool:
        return None

    if policy and policy.prioritize_advanced:
        pool = [power for power in pool if power in CAPSTONE_POWERS] or pool

    # Weight toward capstones in Elite / Act II and categories complementing owned artifacts
    owned_cats = {power_spec(p, GRIMOIRE_CONDITION).category for p in owned}
    weights: List[float] = []
    for p in pool:
        sp = power_spec(p, GRIMOIRE_CONDITION)
        w = 1.0
        if p in CAPSTONE_POWERS and (act >= 2 or node_kind == NodeKind.ELITE):
            w += 1.6
        if sp.category not in owned_cats:
            w += 0.5
        if sp.category == PowerCategory.MANIPULATION and "pacto_carmesim" in build.equipped_artifacts:
            w += 1.2
        if sp.category == PowerCategory.INFORMATION and "lente_astral" in build.equipped_artifacts:
            w += 1.2
        if sp.category == PowerCategory.INTERFERENCE and "selo_do_sabotador" in build.equipped_artifacts:
            w += 1.2
        if sp.category == PowerCategory.PROTECTION and "egide_recursiva" in build.equipped_artifacts:
            w += 1.2
        weights.append(w)

    picked = rng.choices(pool, weights=weights, k=1)[0]
    sp = power_spec(picked, GRIMOIRE_CONDITION)
    capstone_tag = " · Avançado" if picked in CAPSTONE_POWERS else ""
    return RewardOffer(
        offer_id=f"power:{picked.value}",
        axis="power",
        title=sp.name,
        subtitle=f"Novo Poder · {sp.category.value.capitalize()}{capstone_tag}",
        detail=sp.summary,
        payload={"power_id": picked.value, **({"advanced": True} if policy and picked in CAPSTONE_POWERS else {})},
    )


def _pick_upgrade_offer(
    build: RunBuildState,
    rng: random.Random,
    seen: set[str],
    *,
    allow_seen_fallback: bool = True,
    exclude_ids: set[str] = frozenset(),
    policy: OfferPolicy | None = None,
) -> Optional[RewardOffer]:
    # Priority: active 6-slot grimoire un-upgraded powers -> vault powers -> build capacity upgrades
    active_unupgraded = [
        p for p in build.inventory.grimoire
        if p.value not in build.power_upgrades
    ]
    vault_unupgraded = [
        p for p in build.inventory.vault_powers
        if p.value not in build.power_upgrades
    ]
    build_avail = [
        bid for bid in ORDERED_BUILD_UPGRADE_IDS
        if bid not in build.build_upgrades
    ]

    fresh_active = [
        p for p in active_unupgraded
        if f"upgrade_power:{p.value}" not in seen and f"upgrade_power:{p.value}" not in exclude_ids
    ]
    fresh_build = [
        bid for bid in build_avail
        if f"upgrade_build:{bid}" not in seen and f"upgrade_build:{bid}" not in exclude_ids
    ]
    fresh_vault = [
        p for p in vault_unupgraded
        if f"upgrade_power:{p.value}" not in seen and f"upgrade_power:{p.value}" not in exclude_ids
    ]

    candidates: List[Tuple[str, object]] = []
    for p in fresh_active:
        candidates.append(("power", p))
    for bid in fresh_build:
        candidates.append(("build", bid))
    for p in fresh_vault:
        candidates.append(("power", p))

    if not candidates and allow_seen_fallback:
        for p in active_unupgraded:
            if f"upgrade_power:{p.value}" not in exclude_ids:
                candidates.append(("power", p))
        for bid in build_avail:
            if f"upgrade_build:{bid}" not in exclude_ids:
                candidates.append(("build", bid))
        for p in vault_unupgraded:
            if f"upgrade_power:{p.value}" not in exclude_ids:
                candidates.append(("power", p))

    if not candidates:
        return None

    # Prefer active grimoire branching/power upgrades when available, leaving build upgrades balanced
    weights: List[float] = []
    for kind, item in candidates:
        if kind == "power":
            pid = item  # type: ignore[assignment]
            in_active = pid in build.inventory.grimoire
            is_branching = len(get_power_upgrade_options(pid.value)) == 2
            weight = 2.2 if (in_active and is_branching) else (1.7 if in_active else 0.9)
            if policy and policy.specialize and pid in build.inventory.grimoire[:4]:
                weight *= 2
            weights.append(weight)
        else:
            weights.append(1.4)

    kind, chosen = rng.choices(candidates, weights=weights, k=1)[0]
    if kind == "power":
        pid = chosen  # type: ignore[assignment]
        sp = power_spec(pid, GRIMOIRE_CONDITION)
        specs = get_power_upgrade_options(pid.value)
        branches = [s.to_dict() for s in specs]
        if len(specs) == 2:
            return RewardOffer(
                offer_id=f"upgrade_power:{pid.value}",
                axis="upgrade",
                title=f"Especializar {sp.name}",
                subtitle="Aprimoramento Ramificado · Escolha 1 Caminho",
                detail=f"A: {specs[0].name} ({specs[0].summary}) | B: {specs[1].name} ({specs[1].summary})",
                payload={"upgrade_kind": "power", "power_id": pid.value},
                branches=branches,
            )
        only = specs[0]
        return RewardOffer(
            offer_id=f"upgrade_power:{pid.value}",
            axis="upgrade",
            title=only.name,
            subtitle=f"Aprimorar Poder · {sp.name}",
            detail=only.summary,
            payload={"upgrade_kind": "power", "power_id": pid.value, "upgrade_id": only.upgrade_id},
            branches=branches,
        )

    bid = str(chosen)
    bspec = BUILD_UPGRADE_CATALOG[bid]
    return RewardOffer(
        offer_id=f"upgrade_build:{bid}",
        axis="upgrade",
        title=bspec.name,
        subtitle="Aprimoramento de Capacidade",
        detail=bspec.summary,
        payload={"upgrade_kind": "build", "upgrade_id": bid},
    )


def _pick_artifact_offer(
    build: RunBuildState,
    rng: random.Random,
    seen: set[str],
    *,
    allow_seen_fallback: bool = True,
    policy: OfferPolicy | None = None,
) -> Optional[RewardOffer]:
    owned = set(build.owned_artifacts)
    unowned = [aid for aid in ORDERED_ARTIFACT_IDS if aid not in owned
               and (policy is None or policy.advanced or aid not in ADVANCED_ARTIFACTS)]
    if not unowned:
        return None
    fresh = [aid for aid in unowned if f"artifact:{aid}" not in seen]
    pool = fresh if fresh else (unowned if allow_seen_fallback else [])
    if not pool:
        return None
    if policy and policy.prioritize_advanced:
        pool = [artifact for artifact in pool if artifact in ADVANCED_ARTIFACTS] or pool
    picked = rng.choice(pool)
    spec = ARTIFACT_CATALOG[picked]
    return RewardOffer(
        offer_id=f"artifact:{picked}",
        axis="artifact",
        title=spec.name,
        subtitle=f"Artefato Passivo · {spec.category.capitalize()}",
        detail=spec.summary,
        payload={"artifact_id": picked, **({"advanced": True} if policy and picked in ADVANCED_ARTIFACTS else {})},
    )


def _build_cache_offer(
    *,
    is_recovery: bool,
    lives: Optional[int],
    max_lives: int,
    node_kind: NodeKind,
) -> RewardOffer:
    if is_recovery:
        return RewardOffer(
            offer_id="cache:recovery_consolation",
            axis="cache",
            title="Reserva de Consolação",
            subtitle="Fôlego Econômico",
            detail="Receba +25 Fragmentos Arcanos e +1 Reroll Gratuito para ajustar sua build no próximo encontro.",
            payload={"fragments": 25, "free_rerolls": 1, "heal_lives": 0},
        )
    frag_bonus = 40 if node_kind == NodeKind.ELITE else 30
    return RewardOffer(
        offer_id=f"cache:fragments_{frag_bonus}",
        axis="cache",
        title=f"Reserva de {frag_bonus} Fragmentos",
        subtitle="Investimento Econômico",
        detail=f"Receba +{frag_bonus} Fragmentos Arcanos e +1 Reroll Gratuito para futuras lojas e recompensas.",
        payload={"fragments": frag_bonus, "free_rerolls": 1, "heal_lives": 0},
    )


def generate_post_duel_rewards(
    build: RunBuildState,
    *,
    rng: random.Random,
    act: int,
    node_kind: NodeKind,
    is_recovery: bool = False,
    seen_offer_ids: Sequence[str] = (),
    source_node_id: str = "",
    free_reroll_granted: bool = False,
    lives: Optional[int] = None,
    max_lives: int = 3,
    allow_seen_fallback: bool = True,
    grant_amulet_refresh: bool = True,
    policy: OfferPolicy | None = None,
) -> RewardScreenState:
    """Generate 4 curated multi-axis post-duel reward choices."""
    if grant_amulet_refresh and not free_reroll_granted and "amuleto_do_mercador" in build.equipped_artifacts:
        build.free_rerolls += 1
        free_reroll_granted = True

    seen = set(seen_offer_ids)
    offers: List[RewardOffer] = []

    p_offer = _pick_power_offer(
        build, rng, act=act, node_kind=node_kind, seen=seen, allow_seen_fallback=allow_seen_fallback, policy=policy
    )
    if p_offer is not None:
        offers.append(p_offer)

    u_offer = _pick_upgrade_offer(build, rng, seen, allow_seen_fallback=allow_seen_fallback, policy=policy)
    if u_offer is not None:
        offers.append(u_offer)
    if len(offers) < 2:
        u_extra = _pick_upgrade_offer(
            build, rng, seen, allow_seen_fallback=allow_seen_fallback,
            exclude_ids={o.offer_id for o in offers}, policy=policy,
        )
        if u_extra is not None:
            offers.append(u_extra)

    a_offer = _pick_artifact_offer(build, rng, seen, allow_seen_fallback=allow_seen_fallback, policy=policy)
    if a_offer is not None:
        offers.append(a_offer)

    offers.append(_build_cache_offer(is_recovery=is_recovery, lives=lives, max_lives=max_lives, node_kind=node_kind))

    merged_seen = list(dict.fromkeys([*seen_offer_ids, *(o.offer_id for o in offers if o.axis != "cache")]))
    return RewardScreenState(
        source_node_id=source_node_id,
        is_recovery=is_recovery,
        offers=offers,
        seen_offer_ids=merged_seen,
        free_reroll_granted=free_reroll_granted,
    )


def reroll_reward_offers(
    build: RunBuildState,
    reward_state: RewardScreenState,
    *,
    rng: random.Random,
    act: int,
    node_kind: NodeKind,
    lives: Optional[int] = None,
    max_lives: int = 3,
    grant_amulet_refresh: bool = True,
    policy: OfferPolicy | None = None,
) -> RewardScreenState:
    """Reroll non-cache offers with bounded cap (2), free-reroll consumption, and unseen pool guard."""
    if reward_state.rerolls_used >= reward_state.max_rerolls:
        raise ValueError(PlayerText("errors.rewardRefreshLimit", "Limite máximo de rerolls atingido nesta recompensa."))

    cost = reward_state.next_reroll_cost(build)
    if cost is None:
        raise ValueError(PlayerText("errors.rewardRefreshLimit", "Limite máximo de rerolls atingido nesta recompensa."))
    if cost > 0 and build.fragments < cost:
        raise ValueError(PlayerText("errors.shardsRequired", f"Fragmentos insuficientes para reroll (necessário: {cost}).", cost=cost))

    # Probe unseen offers strictly before charging cost so exhausted pools remain atomic
    seen_before = list(dict.fromkeys([*reward_state.seen_offer_ids, *(o.offer_id for o in reward_state.offers if o.axis != "cache")]))
    if policy is not None and node_kind == NodeKind.RELIC:
        probe = generate_relic_node_rewards(
            build, rng=rng, seen_offer_ids=seen_before, source_node_id=reward_state.source_node_id,
            policy=policy, allow_seen_fallback=False,
        )
    else:
        probe = generate_post_duel_rewards(
            build,
            rng=rng,
            act=act,
            node_kind=node_kind,
            is_recovery=reward_state.is_recovery,
            seen_offer_ids=seen_before,
            source_node_id=reward_state.source_node_id,
            free_reroll_granted=reward_state.free_reroll_granted,
            lives=lives,
            max_lives=max_lives,
            allow_seen_fallback=False,
            grant_amulet_refresh=grant_amulet_refresh,
            policy=policy,
        )
    fresh_non_cache = [o for o in probe.offers if o.axis != "cache"]
    if not fresh_non_cache:
        raise ValueError(PlayerText("errors.noDifferentRewards", "Não há novas recompensas inéditas disponíveis para reroll."))

    if cost == 0:
        build.free_rerolls -= 1
    else:
        build.fragments -= cost
    build.validate()

    reward_state.offers = probe.offers
    reward_state.rerolls_used += 1
    reward_state.seen_offer_ids = probe.seen_offer_ids
    return reward_state


def claim_reward_offer(
    build: RunBuildState,
    reward_state: RewardScreenState,
    offer_id: str,
    *,
    branch_upgrade_id: Optional[str] = None,
    lives: Optional[int] = None,
    max_lives: int = 3,
) -> dict:
    """Validate and apply a selected reward offer atomically; returns applied summary & new lives."""
    offer = next((o for o in reward_state.offers if o.offer_id == offer_id), None)
    if offer is None:
        raise ValueError(PlayerText("errors.rewardUnavailable", f"Oferta de recompensa inválida: {offer_id}"))

    if offer.axis == "power":
        pid = PowerId(str(offer.payload["power_id"]))
        add_power_to_collection(build, pid)
        reward_state.claimed_offer_id = offer_id
        return {"axis": "power", "power_id": pid.value, "title": offer.title, "lives": lives}

    if offer.axis == "upgrade":
        ukind = str(offer.payload.get("upgrade_kind"))
        if ukind == "power":
            pid = PowerId(str(offer.payload["power_id"]))
            specs = get_power_upgrade_options(pid.value)
            chosen_uid = branch_upgrade_id or (str(offer.payload["upgrade_id"]) if "upgrade_id" in offer.payload else None)
            if chosen_uid is None:
                raise ValueError(PlayerText("errors.chooseUpgradePath", "Selecione qual caminho de especialização deseja aplicar."))
            apply_power_upgrade(build, pid, chosen_uid)
            chosen_spec = next(s for s in specs if s.upgrade_id == chosen_uid)
            reward_state.claimed_offer_id = offer_id
            return {
                "axis": "upgrade",
                "upgrade_kind": "power",
                "power_id": pid.value,
                "upgrade_id": chosen_uid,
                "title": chosen_spec.name,
                "lives": lives,
            }
        bid = str(offer.payload["upgrade_id"])
        apply_build_upgrade(build, bid)
        reward_state.claimed_offer_id = offer_id
        return {"axis": "upgrade", "upgrade_kind": "build", "upgrade_id": bid, "title": offer.title, "lives": lives}

    if offer.axis == "artifact":
        aid = str(offer.payload["artifact_id"])
        add_artifact(build, aid, auto_equip=True)
        reward_state.claimed_offer_id = offer_id
        return {"axis": "artifact", "artifact_id": aid, "title": offer.title, "lives": lives}

    if offer.axis == "cache":
        frag = int(offer.payload.get("fragments", 0))
        free = int(offer.payload.get("free_rerolls", 0))
        heal = int(offer.payload.get("heal_lives", 0))
        build.fragments += frag
        build.free_rerolls += free
        build.validate()
        new_lives = min(max_lives, lives + heal) if (lives is not None and heal > 0) else lives
        reward_state.claimed_offer_id = offer_id
        return {
            "axis": "cache",
            "fragments": frag,
            "free_rerolls": free,
            "heal_lives": heal if new_lives != lives else 0,
            "lives": new_lives,
            "title": offer.title,
        }

    raise ValueError(f"Eixo de recompensa desconhecido: {offer.axis}")


def skip_reward_offers(build: RunBuildState, reward_state: RewardScreenState) -> int:
    """Safely skip taking an unwanted reward card and grant skip_fragments."""
    bonus = reward_state.skip_fragments
    build.fragments += bonus
    build.validate()
    reward_state.claimed_offer_id = "skip"
    return bonus


def generate_relic_node_rewards(
    build: RunBuildState,
    *,
    rng: random.Random,
    seen_offer_ids: Sequence[str] = (),
    source_node_id: str = "",
    policy: OfferPolicy | None = None,
    allow_seen_fallback: bool = True,
) -> RewardScreenState:
    """Generate dedicated Relic Chamber reward offers (up to 3 distinct passive artifacts)."""
    seen = set(seen_offer_ids)
    owned = set(build.owned_artifacts)
    unowned = [aid for aid in ORDERED_ARTIFACT_IDS if aid not in owned
               and (policy is None or policy.advanced or aid not in ADVANCED_ARTIFACTS)]
    fresh = [aid for aid in unowned if f"artifact:{aid}" not in seen]
    pool = fresh if len(fresh) >= 2 or not allow_seen_fallback else unowned
    rng.shuffle(pool)

    offers: List[RewardOffer] = []
    if policy and policy.prioritize_advanced:
        pool.sort(key=lambda aid: aid not in ADVANCED_ARTIFACTS)
    for aid in pool[:3]:
        spec = ARTIFACT_CATALOG[aid]
        offers.append(
            RewardOffer(
                offer_id=f"artifact:{aid}",
                axis="artifact",
                title=spec.name,
                subtitle=f"Relíquia Passiva · {spec.category.capitalize()}",
                detail=spec.summary,
                payload={"artifact_id": aid, **({"advanced": True} if policy and aid in ADVANCED_ARTIFACTS else {})},
            )
        )

    if len(offers) < 2:
        for bid in ORDERED_BUILD_UPGRADE_IDS:
            if (bid not in build.build_upgrades and len(offers) < 3
                    and (allow_seen_fallback or f"upgrade_build:{bid}" not in seen)):
                bspec = BUILD_UPGRADE_CATALOG[bid]
                offers.append(
                    RewardOffer(
                        offer_id=f"upgrade_build:{bid}",
                        axis="upgrade",
                        title=bspec.name,
                        subtitle="Capacidade do Relicário",
                        detail=bspec.summary,
                        payload={"upgrade_kind": "build", "upgrade_id": bid},
                    )
                )

    offers.append(
        RewardOffer(
            offer_id="cache:relic_fragments_45",
            axis="cache",
            title="Reserva de 45 Fragmentos",
            subtitle="Tesouro do Relicário",
            detail="Receba +45 Fragmentos Arcanos e +1 Reroll Gratuito.",
            payload={"fragments": 45, "free_rerolls": 1, "heal_lives": 0},
        )
    )
    merged_seen = list(dict.fromkeys([*seen_offer_ids, *(o.offer_id for o in offers if o.axis != "cache")]))
    return RewardScreenState(
        source_node_id=source_node_id,
        is_recovery=False,
        offers=offers,
        max_rerolls=1,
        reroll_costs=(20,),
        seen_offer_ids=merged_seen,
        skip_fragments=25,
    )
