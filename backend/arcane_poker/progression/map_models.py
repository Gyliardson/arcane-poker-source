"""Authoritative branching act map contracts, narrative domains, and path validation (Goal 03)."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Dict, List, Optional, Set, Tuple

from arcane_poker.progression.models import JourneyNode, NodeKind


@dataclass(frozen=True)
class DomainSpec:
    domain_id: str
    name: str
    theme: str  # "emerald" | "amber" | "amethyst"
    subtitle: str
    lore: str
    modifier_id: str
    modifier_name: str
    modifier_summary: str


DOMAIN_SPECS: Tuple[DomainSpec, ...] = (
    DomainSpec(
        domain_id="claustro_esmeralda",
        name="Claustro de Esmeralda",
        theme="emerald",
        subtitle="Os Salões dos Selos",
        lore=(
            "Antigos corredores de feltro consagrado onde os primeiros selos mantêm as leis "
            "do tabuleiro estáveis antes da ruptura do Véu."
        ),
        modifier_id="saloes_dos_selos",
        modifier_name="Salões dos Selos",
        modifier_summary="Domínio de abertura equilibrado: oponentes operam com grimórios clássicos e raras relíquias.",
    ),
    DomainSpec(
        domain_id="observatorio_ambar",
        name="Observatório de Âmbar",
        theme="amber",
        subtitle="As Câmaras da Convergência",
        lore=(
            "Astrolábios de latão giram sobre mesas suspensas; aqui a clarividência, os pactos "
            "e as relíquias reordenam o próprio destino das cartas."
        ),
        modifier_id="ecos_da_convergencia",
        modifier_name="Ecos da Convergência",
        modifier_summary="Guardas e sentinelas portam artefatos passivos sinérgicos e grimórios avançados.",
    ),
    DomainSpec(
        domain_id="abismo_ametista",
        name="Abismo de Ametista",
        theme="amethyst",
        subtitle="O Santuário do Véu Partido",
        lore=(
            "Onde os selos se estilhaçam, os caminhos dobram sobre si mesmos e os guardiões "
            "dominam contrajogo, transposição e múltiplas relíquias."
        ),
        modifier_id="veu_instavel",
        modifier_name="Véu Instável",
        modifier_summary="Adversários de elite e guardiões combinam contrajogo tático e múltiplos artefatos.",
    ),
)


def to_roman_numeral(n: int) -> str:
    num = max(1, int(n))
    table = (
        (1000, "M"), (900, "CM"), (500, "D"), (400, "CD"),
        (100, "C"), (90, "XC"), (50, "L"), (40, "XL"),
        (10, "X"), (9, "IX"), (5, "V"), (4, "IV"), (1, "I"),
    )
    out: List[str] = []
    for val, sym in table:
        while num >= val:
            out.append(sym)
            num -= val
    return "".join(out)


def get_domain_for_act(act_number: int) -> DomainSpec:
    idx = (max(1, int(act_number)) - 1) % len(DOMAIN_SPECS)
    return DOMAIN_SPECS[idx]


@dataclass
class ActMapState:
    act_number: int
    domain_id: str
    domain_name: str
    domain_subtitle: str
    domain_theme: str
    domain_lore: str
    domain_modifier_id: str
    domain_modifier_name: str
    domain_modifier_summary: str
    is_procedural: bool
    map_seed: int
    total_layers: int
    nodes: List[JourneyNode]
    entry_node_ids: Tuple[str, ...]
    boss_node_id: str
    current_node_id: Optional[str] = None
    completed_node_ids: List[str] = field(default_factory=list)
    visited_path: List[str] = field(default_factory=list)
    revealed_node_ids: List[str] = field(default_factory=list)
    extra_connections: List[Tuple[str, str]] = field(default_factory=list)

    def node_map(self) -> Dict[str, JourneyNode]:
        return {n.node_id: n for n in self.nodes}

    def get_node(self, node_id: str) -> JourneyNode:
        nm = self.node_map()
        if node_id not in nm:
            raise ValueError(f"Nó inexistente no mapa: {node_id}")
        return nm[node_id]

    def get_outgoing_ids(self, node_id: str) -> Tuple[str, ...]:
        node = self.get_node(node_id)
        extras = [dst for src, dst in self.extra_connections if src == node_id]
        return tuple(dict.fromkeys([*node.next_node_ids, *extras]))

    def is_current_node_resolved(self) -> bool:
        if self.current_node_id is None:
            return True
        return self.current_node_id in self.completed_node_ids

    def get_available_next_node_ids(self) -> Tuple[str, ...]:
        if not self.is_current_node_resolved():
            return ()
        if self.current_node_id is None:
            return tuple(nid for nid in self.entry_node_ids if nid not in self.completed_node_ids)
        return tuple(
            nid for nid in self.get_outgoing_ids(self.current_node_id)
            if nid not in self.completed_node_ids
        )

    def can_travel_to(self, node_id: str) -> bool:
        return node_id in self.get_available_next_node_ids()

    def compute_reachable_future_ids(self) -> Set[str]:
        avail = list(self.get_available_next_node_ids())
        reachable: Set[str] = set()
        queue: List[str] = list(avail)
        while queue:
            cur = queue.pop(0)
            if cur in reachable:
                continue
            reachable.add(cur)
            for nxt in self.get_outgoing_ids(cur):
                if nxt not in reachable:
                    queue.append(nxt)
        return reachable

    def compute_node_statuses(self) -> Dict[str, str]:
        completed = set(self.completed_node_ids)
        available = set(self.get_available_next_node_ids())
        reachable_future = self.compute_reachable_future_ids()
        statuses: Dict[str, str] = {}
        for n in self.nodes:
            if n.node_id == self.current_node_id and n.node_id not in completed:
                statuses[n.node_id] = "current"
            elif n.node_id in completed:
                statuses[n.node_id] = "completed"
            elif n.node_id in available:
                statuses[n.node_id] = "available"
            elif n.node_id in reachable_future:
                statuses[n.node_id] = "future"
            else:
                statuses[n.node_id] = "locked"
        return statuses

    def reveal_all_nodes(self) -> List[str]:
        newly_revealed = [n.node_id for n in self.nodes if n.node_id not in self.revealed_node_ids]
        self.revealed_node_ids = list(dict.fromkeys([*self.revealed_node_ids, *(n.node_id for n in self.nodes)]))
        return newly_revealed

    def add_shortcut_edge(self, from_id: str, to_id: str) -> bool:
        src = self.get_node(from_id)
        dst = self.get_node(to_id)
        if dst.layer <= src.layer:
            raise ValueError("Atalho cartográfico deve avançar para uma camada futura.")
        if to_id in self.get_outgoing_ids(from_id):
            return False
        self.extra_connections.append((from_id, to_id))
        if to_id not in self.revealed_node_ids:
            self.revealed_node_ids.append(to_id)
        return True

    def validate_graph(self) -> None:
        if not self.nodes:
            raise ValueError("Mapa sem nós.")
        nm = self.node_map()
        if len(nm) != len(self.nodes):
            raise ValueError("IDs de nós duplicados no mapa.")
        if not self.entry_node_ids:
            raise ValueError("Mapa precisa de ao menos um nó de entrada.")
        for eid in self.entry_node_ids:
            if eid not in nm:
                raise ValueError(f"Nó de entrada ausente: {eid}")
            if nm[eid].layer != 0:
                raise ValueError(f"Nó de entrada {eid} deve estar na camada 0.")
        if self.boss_node_id not in nm:
            raise ValueError(f"Chefe ausente: {self.boss_node_id}")
        boss = nm[self.boss_node_id]
        if boss.kind != NodeKind.BOSS:
            raise ValueError("Nó final do mapa deve ser do tipo BOSS.")

        # Validate edges are strictly forward (DAG) and targets exist
        in_deg: Dict[str, int] = {nid: 0 for nid in nm}
        for n in self.nodes:
            outs = self.get_outgoing_ids(n.node_id)
            if n.node_id != self.boss_node_id and not outs:
                raise ValueError(f"Nó sem saída antes do chefe: {n.node_id}")
            for target_id in outs:
                if target_id not in nm:
                    raise ValueError(f"Aresta aponta para nó inexistente: {n.node_id} -> {target_id}")
                target = nm[target_id]
                if target.layer <= n.layer:
                    raise ValueError(f"Aresta não avança camada (ciclo ou retrocesso): {n.node_id} -> {target_id}")
                in_deg[target_id] += 1

        for n in self.nodes:
            if n.node_id not in self.entry_node_ids and in_deg[n.node_id] == 0:
                raise ValueError(f"Nó órfão inacessível no mapa: {n.node_id}")

        # Verify every entry node reaches boss AND every node in the graph lies on a valid path to boss
        can_reach_boss: Dict[str, bool] = {self.boss_node_id: True}
        for n in sorted(self.nodes, key=lambda x: x.layer, reverse=True):
            if n.node_id == self.boss_node_id:
                continue
            can_reach_boss[n.node_id] = any(can_reach_boss.get(t, False) for t in self.get_outgoing_ids(n.node_id))
            if not can_reach_boss[n.node_id]:
                raise ValueError(f"Nó sem caminho até o guardião do ato: {n.node_id}")
        for eid in self.entry_node_ids:
            if not can_reach_boss.get(eid, False):
                raise ValueError(f"Entrada {eid} não alcança o guardião {self.boss_node_id}.")

    def _effective_visibility_for(self, node: JourneyNode, status: str) -> str:
        if status in ("current", "completed"):
            return "revealed"
        if node.node_id in self.revealed_node_ids:
            return "revealed"
        if node.kind == NodeKind.MYSTERY:
            return "veiled"
        if status == "available":
            return "revealed"
        if node.is_combat:
            return "type_only"
        return "revealed"

    def to_public_dict(self, *, extra_scout_count: int = 0) -> dict:
        statuses = self.compute_node_statuses()
        available = list(self.get_available_next_node_ids())
        traversed_pairs = {
            (self.visited_path[i], self.visited_path[i + 1])
            for i in range(max(0, len(self.visited_path) - 1))
        }
        extra_pairs = set(self.extra_connections)
        completed_set = set(self.completed_node_ids)
        last_visited = self.visited_path[-1] if self.visited_path else None

        edges: List[dict] = []
        for n in self.nodes:
            for dst_id in self.get_outgoing_ids(n.node_id):
                pair = (n.node_id, dst_id)
                is_shortcut = pair in extra_pairs and dst_id not in n.next_node_ids
                if pair in traversed_pairs:
                    edge_status = "traversed"
                elif n.node_id == self.current_node_id and dst_id in available:
                    edge_status = "shortcut" if is_shortcut else "available"
                elif statuses.get(n.node_id) in ("available", "future") and statuses.get(dst_id) in ("available", "future"):
                    edge_status = "shortcut" if is_shortcut else "future"
                elif n.node_id in completed_set or statuses.get(n.node_id) == "locked" or statuses.get(dst_id) == "locked":
                    edge_status = "locked"
                else:
                    edge_status = "future"
                edges.append({
                    "from_id": n.node_id,
                    "to_id": dst_id,
                    "status": edge_status,
                    "is_shortcut": is_shortcut,
                })

        current_layer = self.get_node(self.current_node_id).layer if self.current_node_id else -1
        nodes_public = []
        for n in self.nodes:
            st = statuses[n.node_id]
            vis = self._effective_visibility_for(n, st)
            extras = tuple(dst for src, dst in self.extra_connections if src == n.node_id)
            nodes_public.append(
                n.to_public_dict(
                    current_index=n.index,
                    finished=False,
                    extra_scout_count=extra_scout_count if n.node_id == self.current_node_id else 0,
                    node_status=st,
                    effective_visibility=vis,
                    extra_next_ids=extras,
                    is_last_visited=(n.node_id == last_visited),
                )
            )

        cycle_idx = ((max(1, self.act_number) - 1) // len(DOMAIN_SPECS)) + 1
        cycle_label = f" · Eco {to_roman_numeral(cycle_idx)}" if cycle_idx > 1 else ""
        return {
            "act_number": self.act_number,
            "act_roman": to_roman_numeral(self.act_number),
            "domain_id": self.domain_id,
            "domain_name": f"{self.domain_name}{cycle_label}",
            "domain_subtitle": self.domain_subtitle,
            "domain_theme": self.domain_theme,
            "domain_lore": self.domain_lore,
            "domain_modifier_id": self.domain_modifier_id,
            "domain_modifier_name": self.domain_modifier_name,
            "domain_modifier_summary": self.domain_modifier_summary,
            "is_procedural": self.is_procedural,
            "map_seed": self.map_seed,
            "total_layers": self.total_layers,
            "current_layer": current_layer,
            "current_node_id": self.current_node_id,
            "entry_node_ids": list(self.entry_node_ids),
            "boss_node_id": self.boss_node_id,
            "available_node_ids": available,
            "completed_node_ids": list(self.completed_node_ids),
            "visited_path": list(self.visited_path),
            "nodes": nodes_public,
            "edges": edges,
        }

    def to_storage_dict(self) -> dict:
        return {
            "act_number": self.act_number,
            "domain_id": self.domain_id,
            "domain_name": self.domain_name,
            "domain_subtitle": self.domain_subtitle,
            "domain_theme": self.domain_theme,
            "domain_lore": self.domain_lore,
            "domain_modifier_id": self.domain_modifier_id,
            "domain_modifier_name": self.domain_modifier_name,
            "domain_modifier_summary": self.domain_modifier_summary,
            "is_procedural": self.is_procedural,
            "map_seed": self.map_seed,
            "total_layers": self.total_layers,
            "nodes": [n.to_storage_dict() for n in self.nodes],
            "entry_node_ids": list(self.entry_node_ids),
            "boss_node_id": self.boss_node_id,
            "current_node_id": self.current_node_id,
            "completed_node_ids": list(self.completed_node_ids),
            "visited_path": list(self.visited_path),
            "revealed_node_ids": list(self.revealed_node_ids),
            "extra_connections": [[src, dst] for src, dst in self.extra_connections],
        }

    @classmethod
    def from_storage_dict(cls, data: dict) -> "ActMapState":
        return cls(
            act_number=int(data["act_number"]),
            domain_id=str(data["domain_id"]),
            domain_name=str(data["domain_name"]),
            domain_subtitle=str(data["domain_subtitle"]),
            domain_theme=str(data["domain_theme"]),
            domain_lore=str(data["domain_lore"]),
            domain_modifier_id=str(data["domain_modifier_id"]),
            domain_modifier_name=str(data["domain_modifier_name"]),
            domain_modifier_summary=str(data["domain_modifier_summary"]),
            is_procedural=bool(data.get("is_procedural", True)),
            map_seed=int(data.get("map_seed", 0)),
            total_layers=int(data["total_layers"]),
            nodes=[JourneyNode.from_storage_dict(n) for n in data["nodes"]],
            entry_node_ids=tuple(str(x) for x in data["entry_node_ids"]),
            boss_node_id=str(data["boss_node_id"]),
            current_node_id=data.get("current_node_id"),
            completed_node_ids=[str(x) for x in data.get("completed_node_ids", [])],
            visited_path=[str(x) for x in data.get("visited_path", [])],
            revealed_node_ids=[str(x) for x in data.get("revealed_node_ids", [])],
            extra_connections=[(str(pair[0]), str(pair[1])) for pair in data.get("extra_connections", [])],
        )
