"""Core domain models for the P04/P05 roguelike progression and P06-ready journey graph."""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import Dict, List, Optional, Sequence, Tuple

from arcane_poker.config.balance import ARCHETYPE_CONFIGS, ArchetypeId, PowerId
from arcane_poker.lab.grimoire import FORMATION_SIZE

MAX_COLLECTION_SIZE = 12
MAX_EQUIPPED_ARTIFACTS = 4


class JourneyStage(str, Enum):
    INITIAL_CORE = "initial_core"
    INITIAL_DRAFT = "initial_draft"
    MAP = "map"
    PREP = "prep"
    MATCH = "match"
    REWARD = "reward"
    MERCHANT = "merchant"
    EVENT = "event"
    ACT_COMPLETE = "act_complete"
    VOLUNTARY_END = "voluntary_end"
    VICTORY = "victory"
    DEFEAT = "defeat"


class NodeKind(str, Enum):
    DUEL = "duel"
    ELITE = "elite"
    BOSS = "boss"
    MERCHANT = "merchant"
    SANCTUARY = "sanctuary"
    EVENT = "event"
    SHRINE = "shrine"
    MYSTERY = "mystery"
    RELIC = "relic"
    PREPARATION = "preparation"
    CHALLENGE = "challenge"


@dataclass(frozen=True)
class JourneyEnemySpec:
    enemy_id: str
    name: str
    title: str
    act: int
    node_kind: NodeKind
    archetype: ArchetypeId
    grimoire_powers: Tuple[PowerId, ...]
    scouted_powers: Tuple[PowerId, ...]
    artifacts: Tuple[str, ...] = ()
    flavor: str = ""
    strategy: Optional[str] = None
    power_upgrades: Tuple[Tuple[str, str], ...] = ()
    counterplay: str = ""
    guardian_ability: Optional[str] = None

    def to_public_dict(self, *, extra_scout_count: int = 0) -> dict:
        from arcane_poker.progression.upgrades import POWER_UPGRADES_BY_ID
        from arcane_poker.progression.guardians import GUARDIAN_ABILITIES

        arch = ARCHETYPE_CONFIGS[self.archetype]
        total_shown = min(len(self.grimoire_powers), len(self.scouted_powers) + max(0, extra_scout_count))
        shown = tuple(dict.fromkeys((*self.scouted_powers, *self.grimoire_powers)))[:total_shown]
        return {
            "enemy_id": self.enemy_id,
            "name": self.name,
            "title": self.title,
            "act": self.act,
            "node_kind": self.node_kind.value,
            "is_boss": self.node_kind == NodeKind.BOSS,
            "is_elite": self.node_kind == NodeKind.ELITE,
            "archetype": {
                "id": arch.id.value,
                "name": arch.name,
                "title": arch.title,
                "description": arch.description,
                "accent_color": arch.accent_color,
            },
            "scouted_powers": [p.value for p in shown],
            "total_equipped_count": 4,
            "grimoire_size": len(self.grimoire_powers),
            "artifacts": list(self.artifacts),
            "flavor": self.flavor,
            "power_upgrades": [POWER_UPGRADES_BY_ID[upgrade].to_dict() for power, upgrade in self.power_upgrades
                               if PowerId(power) in shown],
            "counterplay": self.counterplay,
            "guardian_ability": ({"id": self.guardian_ability,
                                  **GUARDIAN_ABILITIES[self.guardian_ability].to_public_dict()}
                                 if self.guardian_ability else None),
        }

    def to_storage_dict(self) -> dict:
        return {
            "enemy_id": self.enemy_id,
            "name": self.name,
            "title": self.title,
            "act": self.act,
            "node_kind": self.node_kind.value,
            "archetype": self.archetype.value,
            "grimoire_powers": [p.value for p in self.grimoire_powers],
            "scouted_powers": [p.value for p in self.scouted_powers],
            "artifacts": list(self.artifacts),
            "flavor": self.flavor,
            "strategy": self.strategy,
            "power_upgrades": dict(self.power_upgrades),
            "counterplay": self.counterplay,
            "guardian_ability": self.guardian_ability,
        }

    @classmethod
    def from_storage_dict(cls, data: dict) -> "JourneyEnemySpec":
        return cls(
            enemy_id=str(data["enemy_id"]),
            name=str(data["name"]),
            title=str(data["title"]),
            act=int(data["act"]),
            node_kind=NodeKind(data["node_kind"]),
            archetype=ArchetypeId(data["archetype"]),
            grimoire_powers=tuple(PowerId(p) for p in data["grimoire_powers"]),
            scouted_powers=tuple(PowerId(p) for p in data["scouted_powers"]),
            artifacts=tuple(str(a) for a in data.get("artifacts", ())),
            flavor=str(data.get("flavor", "")),
            strategy=data.get("strategy"),
            power_upgrades=tuple(sorted(data.get("power_upgrades", {}).items())),
            counterplay=str(data.get("counterplay", "")),
            guardian_ability=data.get("guardian_ability"),
        )


@dataclass
class JourneyNode:
    node_id: str
    index: int
    act: int
    kind: NodeKind
    title: str
    subtitle: str
    enemy: Optional[JourneyEnemySpec] = None
    next_node_ids: Tuple[str, ...] = ()
    layer: int = 0
    lane: int = 0
    x: float = 0.0
    y: float = 0.5
    route_tag: str = ""
    risk_level: str = "medio"
    reward_hint: str = ""
    visibility: str = "revealed"
    event_id: Optional[str] = None
    resolved_kind: Optional[NodeKind] = None
    lore_note: str = ""
    is_optional_challenge: bool = False
    challenge_modifier: Optional[str] = None
    encounter_condition: Optional[str] = None

    @property
    def effective_kind(self) -> NodeKind:
        return self.resolved_kind or self.kind

    @property
    def is_combat(self) -> bool:
        return self.effective_kind in (NodeKind.DUEL, NodeKind.ELITE, NodeKind.BOSS, NodeKind.CHALLENGE)

    def public_encounter_condition(self) -> Optional[dict]:
        if self.encounter_condition is None:
            return None
        from arcane_poker.progression.encounter_conditions import ENCOUNTER_CONDITIONS

        return {"id": self.encounter_condition, **ENCOUNTER_CONDITIONS[self.encounter_condition].to_public_dict()}

    def to_public_dict(
        self,
        *,
        current_index: int,
        finished: bool,
        extra_scout_count: int = 0,
        node_status: Optional[str] = None,
        effective_visibility: Optional[str] = None,
        extra_next_ids: Tuple[str, ...] = (),
        is_last_visited: bool = False,
    ) -> dict:
        status = node_status or (
            "completed"
            if (self.index < current_index or finished)
            else ("current" if (self.index == current_index and not finished) else "future")
        )
        completed = status == "completed"
        current = status == "current"
        vis = effective_visibility or self.visibility
        merged_next = list(dict.fromkeys([*self.next_node_ids, *extra_next_ids]))

        # Strict anti-spoiler sanitization for veiled Mystery nodes & distant combat nodes
        is_veiled_mystery = (
            self.kind == NodeKind.MYSTERY
            and status not in ("current", "completed")
            and vis != "revealed"
        )
        if is_veiled_mystery:
            display_kind = NodeKind.MYSTERY.value
            display_subtitle = "Destino Velado"
            display_risk = "variavel"
            display_reward = "Resultado oculto até a exploração"
            enemy_payload = None
        else:
            display_kind = self.effective_kind.value
            display_subtitle = self.subtitle
            display_risk = self.risk_level
            display_reward = self.reward_hint
            if self.enemy is None:
                enemy_payload = None
            elif vis == "type_only" and status not in ("current", "completed"):
                enemy_payload = None
            else:
                enemy_payload = self.enemy.to_public_dict(extra_scout_count=extra_scout_count)

        return {
            "node_id": self.node_id,
            "index": self.index,
            "act": self.act,
            "kind": display_kind,
            "raw_kind": self.kind.value,
            **({"event_id": self.event_id} if display_kind == NodeKind.EVENT.value and self.event_id else {}),
            "title": self.title,
            "subtitle": display_subtitle,
            "completed": completed,
            "current": current,
            "status": status,
            "is_last_visited": is_last_visited,
            "layer": self.layer,
            "lane": self.lane,
            "x": self.x,
            "y": self.y,
            "route_tag": self.route_tag,
            "risk_level": display_risk,
            "reward_hint": display_reward,
            "visibility": vis,
            "lore_note": self.lore_note,
            "is_optional_challenge": self.is_optional_challenge,
            "challenge_modifier": self.challenge_modifier if (not is_veiled_mystery and vis == "revealed") else None,
            "encounter_condition": self.public_encounter_condition() if not is_veiled_mystery else None,
            "next_node_ids": merged_next,
            "enemy": enemy_payload,
        }

    def to_storage_dict(self) -> dict:
        return {
            "node_id": self.node_id,
            "index": self.index,
            "act": self.act,
            "kind": self.kind.value,
            "title": self.title,
            "subtitle": self.subtitle,
            "enemy": self.enemy.to_storage_dict() if self.enemy else None,
            "next_node_ids": list(self.next_node_ids),
            "layer": self.layer,
            "lane": self.lane,
            "x": self.x,
            "y": self.y,
            "route_tag": self.route_tag,
            "risk_level": self.risk_level,
            "reward_hint": self.reward_hint,
            "visibility": self.visibility,
            "event_id": self.event_id,
            "resolved_kind": self.resolved_kind.value if self.resolved_kind else None,
            "lore_note": self.lore_note,
            "is_optional_challenge": self.is_optional_challenge,
            "challenge_modifier": self.challenge_modifier,
            "encounter_condition": self.encounter_condition,
        }

    @classmethod
    def from_storage_dict(cls, data: dict) -> "JourneyNode":
        enemy_raw = data.get("enemy")
        rk_raw = data.get("resolved_kind")
        return cls(
            node_id=str(data["node_id"]),
            index=int(data["index"]),
            act=int(data["act"]),
            kind=NodeKind(data["kind"]),
            title=str(data["title"]),
            subtitle=str(data["subtitle"]),
            enemy=JourneyEnemySpec.from_storage_dict(enemy_raw) if enemy_raw else None,
            next_node_ids=tuple(str(x) for x in data.get("next_node_ids", ())),
            layer=int(data.get("layer", 0)),
            lane=int(data.get("lane", 0)),
            x=float(data.get("x", 0.0)),
            y=float(data.get("y", 0.5)),
            route_tag=str(data.get("route_tag", "")),
            risk_level=str(data.get("risk_level", "medio")),
            reward_hint=str(data.get("reward_hint", "")),
            visibility=str(data.get("visibility", "revealed")),
            event_id=data.get("event_id"),
            resolved_kind=NodeKind(rk_raw) if rk_raw else None,
            lore_note=str(data.get("lore_note", "")),
            is_optional_challenge=bool(data.get("is_optional_challenge", False)),
            challenge_modifier=data.get("challenge_modifier"),
            encounter_condition=data.get("encounter_condition"),
        )


@dataclass
class PowerInventory:
    collection: List[PowerId] = field(default_factory=list)
    grimoire: Tuple[PowerId, ...] = ()

    def validate(self) -> None:
        if len(set(self.collection)) != len(self.collection):
            raise ValueError("A coleção de poderes não pode conter duplicatas.")
        if len(self.collection) > MAX_COLLECTION_SIZE:
            raise ValueError(f"A coleção de poderes excede o limite de {MAX_COLLECTION_SIZE}.")
        if self.grimoire:
            if len(self.grimoire) != FORMATION_SIZE or len(set(self.grimoire)) != FORMATION_SIZE:
                raise ValueError(f"O grimório de duelo exige exatamente {FORMATION_SIZE} poderes distintos.")
            missing = [p for p in self.grimoire if p not in self.collection]
            if missing:
                raise ValueError("Todos os poderes do grimório devem pertencer à coleção da jornada.")

    @property
    def fixed_powers(self) -> Tuple[PowerId, ...]:
        return self.grimoire[:3]

    @property
    def adaptable_power(self) -> Optional[PowerId]:
        return self.grimoire[3] if len(self.grimoire) >= 4 else None

    @property
    def reserve_powers(self) -> Tuple[PowerId, ...]:
        return self.grimoire[4:6]

    @property
    def vault_powers(self) -> Tuple[PowerId, ...]:
        equipped = set(self.grimoire)
        return tuple(p for p in self.collection if p not in equipped)


@dataclass(frozen=True)
class ActiveWager:
    wager_id: str
    name: str
    stake: int
    payout_fragments: int
    bonus_rerolls: int
    rival_hand1_focus: int
    description: str
    objective: Optional[str] = None
    rival_hand1_arcana: int = 0

    def to_dict(self) -> dict:
        return {
            "wager_id": self.wager_id,
            "name": self.name,
            "stake": self.stake,
            "payout_fragments": self.payout_fragments,
            "bonus_rerolls": self.bonus_rerolls,
            "rival_hand1_focus": self.rival_hand1_focus,
            "description": self.description,
            **({"objective": self.objective} if self.objective else {}),
            **({"rival_hand1_arcana": self.rival_hand1_arcana} if self.rival_hand1_arcana else {}),
        }

    def to_storage_dict(self) -> dict:
        data = self.to_dict()
        # A rollback reader can resume this duel without paying a bonus it cannot evaluate.
        if self.objective:
            data.update(challenge_reward=self.payout_fragments, payout_fragments=0)
        return data

    @classmethod
    def from_dict(cls, data: dict) -> "ActiveWager":
        return cls(
            wager_id=str(data["wager_id"]),
            name=str(data["name"]),
            stake=int(data["stake"]),
            payout_fragments=int(data.get("challenge_reward", data["payout_fragments"])),
            bonus_rerolls=int(data.get("bonus_rerolls", 0)),
            rival_hand1_focus=int(data.get("rival_hand1_focus", 0)),
            description=str(data.get("description", "")),
            objective=data.get("objective"),
            rival_hand1_arcana=int(data.get("rival_hand1_arcana", 0)),
        )


@dataclass
class RunBuildState:
    inventory: PowerInventory = field(default_factory=PowerInventory)
    owned_artifacts: List[str] = field(default_factory=list)
    equipped_artifacts: List[str] = field(default_factory=list)
    power_upgrades: Dict[str, str] = field(default_factory=dict)
    build_upgrades: List[str] = field(default_factory=list)
    fragments: int = 40
    free_rerolls: int = 0

    def validate(self) -> None:
        self.inventory.validate()
        if self.fragments < 0:
            raise ValueError("O saldo de Fragmentos Arcanos não pode ser negativo.")
        if self.free_rerolls < 0:
            raise ValueError("Rerolls gratuitos não podem ser negativos.")
        if len(set(self.owned_artifacts)) != len(self.owned_artifacts):
            raise ValueError("Artefatos duplicados não são permitidos na mesma jornada.")
        if len(set(self.equipped_artifacts)) != len(self.equipped_artifacts):
            raise ValueError("Artefatos equipados devem ser distintos.")
        if len(self.equipped_artifacts) > MAX_EQUIPPED_ARTIFACTS:
            raise ValueError(f"Limite máximo de {MAX_EQUIPPED_ARTIFACTS} artefatos equipados.")
        if any(a not in self.owned_artifacts for a in self.equipped_artifacts):
            raise ValueError("Artefato equipado precisa estar no inventário da jornada.")
        owned_power_vals = {p.value for p in self.inventory.collection}
        if any(pid not in owned_power_vals for pid in self.power_upgrades):
            raise ValueError("Aprimoramento associado a poder ausente da coleção.")
        if len(set(self.build_upgrades)) != len(self.build_upgrades):
            raise ValueError("Aprimoramentos de capacidade da build não podem repetir.")

    def to_public_dict(self) -> dict:
        return {
            "power_collection": [p.value for p in self.inventory.collection],
            "collection_max_size": MAX_COLLECTION_SIZE,
            "grimoire_formation": [p.value for p in self.inventory.grimoire],
            "vault_powers": [p.value for p in self.inventory.vault_powers],
            "owned_artifacts": list(self.owned_artifacts),
            "equipped_artifacts": list(self.equipped_artifacts),
            "max_equipped_artifacts": MAX_EQUIPPED_ARTIFACTS,
            "power_upgrades": dict(self.power_upgrades),
            "build_upgrades": list(self.build_upgrades),
            "fragments": self.fragments,
            "free_rerolls": self.free_rerolls,
        }

    def to_storage_dict(self) -> dict:
        return {
            "power_collection": [p.value for p in self.inventory.collection],
            "grimoire_formation": [p.value for p in self.inventory.grimoire],
            "owned_artifacts": list(self.owned_artifacts),
            "equipped_artifacts": list(self.equipped_artifacts),
            "power_upgrades": dict(self.power_upgrades),
            "build_upgrades": list(self.build_upgrades),
            "fragments": self.fragments,
            "free_rerolls": self.free_rerolls,
        }

    @classmethod
    def from_storage_dict(cls, data: dict) -> "RunBuildState":
        inv = PowerInventory(
            collection=[PowerId(p) for p in data.get("power_collection", [])],
            grimoire=tuple(PowerId(p) for p in data.get("grimoire_formation", [])),
        )
        obj = cls(
            inventory=inv,
            owned_artifacts=[str(a) for a in data.get("owned_artifacts", [])],
            equipped_artifacts=[str(a) for a in data.get("equipped_artifacts", [])],
            power_upgrades={str(k): str(v) for k, v in data.get("power_upgrades", {}).items()},
            build_upgrades=[str(b) for b in data.get("build_upgrades", [])],
            fragments=int(data.get("fragments", 0)),
            free_rerolls=int(data.get("free_rerolls", 0)),
        )
        obj.validate()
        return obj
