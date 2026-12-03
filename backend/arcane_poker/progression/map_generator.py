"""Deterministic procedural Act map generator and hand-crafted Chronicle I map (Goal 03)."""

from __future__ import annotations

import hashlib
import random
from typing import Dict, List, Set, Tuple

from arcane_poker.progression.enemies import pick_enemy_for_node
from arcane_poker.progression.encounter_conditions import ENCOUNTER_CONDITIONS
from arcane_poker.progression.events import EVENT_SPECS
from arcane_poker.progression.map_models import ActMapState, get_domain_for_act
from arcane_poker.progression.models import JourneyNode, NodeKind

_MANDATORY_COMBAT_KINDS = frozenset({NodeKind.DUEL, NodeKind.ELITE, NodeKind.BOSS})

_NODE_META: Dict[NodeKind, Tuple[str, str, str, str]] = {
    NodeKind.DUEL: ("Confronto", "Duelo Arcano", "medio", "+Fragmentos e Recompensa de Grimório"),
    NodeKind.ELITE: ("Guarda de Elite", "Adversário com Relíquias", "alto", "+65 Fragmentos, Relíquias e Capstones"),
    NodeKind.BOSS: ("Guardião do Domínio", "Chefe do Ato", "extremo", "Selo do Ato e Continuidade da Expedição"),
    NodeKind.MERCHANT: ("Empório Arcano", "Comércio de Poderes e Relíquias", "baixo", "Comprar, Vender ou Renovar Estoque"),
    NodeKind.SANCTUARY: ("Santuário", "Repouso e Forja", "baixo", "Vitalidade, Aprimoramento ou Pacto"),
    NodeKind.EVENT: ("Câmara do Véu", "Decisão Narrativa", "medio", "Pactos, Trocas ou Alteração de Rota"),
    NodeKind.RELIC: ("Relicário Antigo", "Descoberta de Artefato", "baixo", "Escolha de Artefato Passivo"),
    NodeKind.PREPARATION: ("Altar de Preparo", "Reorganização & Reconhecimento", "baixo", "+1 Reconhecimento e Ajuste de Build"),
    NodeKind.MYSTERY: ("Névoa Cartográfica", "Encontro Velado", "variavel", "Destino revelado apenas ao explorar"),
    NodeKind.CHALLENGE: ("Desafio de Risco", "Combate Opcional", "alto", "+20 Fragmentos Bônus ou Contornar"),
}

_LORE_NOTES: Dict[NodeKind, Tuple[str, ...]] = {
    NodeKind.DUEL: (
        "Um sentinela guarda a passagem com seu grimório aberto.",
        "Cartas antigas vibram sobre o feltro desta câmara.",
    ),
    NodeKind.ELITE: (
        "Portador de relíquias raras: vitória rende recursos superiores.",
        "Poucos duelistas atravessam esta ala sem ajustar o grimório.",
    ),
    NodeKind.BOSS: (
        "O guardião que sustenta os selos deste domínio.",
        "Derrote-o para abrir o portal do próximo Ato ou consagrar sua retirada.",
    ),
    NodeKind.MERCHANT: (
        "Mercador ambulante que aceita apenas Fragmentos Arcanos.",
        "Relíquias, aprimoramentos e tônicos de vitalidade aguardam.",
    ),
    NodeKind.SANCTUARY: (
        "Um recesso sereno onde o Véu perde força por um instante.",
        "Recupere forças ou tempere seu grimório antes do próximo confronto.",
    ),
    NodeKind.EVENT: (
        "Vestígios de pactos antigos pedem uma escolha irreversível.",
        "Cada benefício neste salão cobra um preço claro ou sutil.",
    ),
    NodeKind.RELIC: (
        "Pedestais de latão preservam artefatos passivos esquecidos.",
        "Uma relíquia certa transforma o ritmo de todo o Ato.",
    ),
    NodeKind.PREPARATION: (
        "Mesa de calibração para reorganizar poderes e ler sinais adiante.",
        "Espaço seguro para refinar estratégia antes das camadas finais.",
    ),
    NodeKind.MYSTERY: (
        "O mapa se dobra sob névoa arcana: só entrando saberá o que aguarda.",
        "Pode ocultar um evento raro, relicário, mercador ou emboscada.",
    ),
    NodeKind.CHALLENGE: (
        "Um desafio voluntário: enfrente sob pressão por glória extra ou contorne.",
        "Recusar não custa vidas, mas cede uma chance de Fragmentos extras.",
    ),
}

_ROUTE_TAG_LABELS = {
    "risco": "risco",
    "economia": "economia",
    "misterio": "misterio",
    "santuario": "santuario",
    "equilibrio": "equilibrio",
    "guardiao": "guardiao",
}


def _seed_rng(run_seed: int, act_number: int, salt: str = "arcane_map_v1", *, private_seed: bool = False) -> Tuple[int, random.Random]:
    digest = hashlib.sha256(f"{salt}:{run_seed}:{act_number}".encode("utf-8")).digest()
    map_seed = int.from_bytes(digest[:16], "big") if private_seed else int.from_bytes(digest[:8], "big") & 0x7FFFFFFF
    return map_seed, random.Random(map_seed)


def _connect_layers_planar(
    n_left: int, n_right: int, rng: random.Random, *, min_extra: int = 1
) -> List[List[int]]:
    """Build strictly monotonic non-crossing edges from n_left nodes to n_right nodes."""
    edges: Set[Tuple[int, int]] = set()
    i, j = 0, 0
    edges.add((0, 0))
    while i < n_left - 1 or j < n_right - 1:
        if i == n_left - 1:
            j += 1
        elif j == n_right - 1:
            i += 1
        else:
            rem_i = n_left - 1 - i
            rem_j = n_right - 1 - j
            roll = rng.random()
            if roll < 0.42 and rem_i > 0 and rem_j > 0:
                i += 1
                j += 1
            elif roll < 0.71:
                i += 1
            else:
                j += 1
        edges.add((i, j))

    # Add extra non-crossing edges to create meaningful bifurcations & convergences
    candidates: List[Tuple[int, int]] = []
    for a in range(n_left):
        for b in range(n_right):
            if (a, b) in edges:
                continue
            candidates.append((a, b))
    rng.shuffle(candidates)

    added = 0
    for a, b in candidates:
        if added >= min_extra and rng.random() < 0.55:
            continue
        crossing = any((x < a and y > b) or (x > a and y < b) for (x, y) in edges)
        if not crossing:
            edges.add((a, b))
            added += 1
            if added >= min_extra + 1:
                break

    out: List[List[int]] = [[] for _ in range(n_left)]
    for a, b in sorted(edges):
        out[a].append(b)
    return out


def _enumerate_paths(adj: List[List[int]], start: int, target: int) -> List[List[int]]:
    paths: List[List[int]] = []

    def dfs(u: int, cur: List[int]) -> None:
        if u == target:
            paths.append(list(cur))
            return
        for v in adj[u]:
            cur.append(v)
            dfs(v, cur)
            cur.pop()

    dfs(start, [start])
    return paths


def _build_node_coords(layer_sizes: List[int], rng: random.Random) -> Dict[Tuple[int, int], Tuple[float, float]]:
    coords: Dict[Tuple[int, int], Tuple[float, float]] = {}
    base_xs = [0.09, 0.30, 0.52, 0.73, 0.91]
    for layer, size in enumerate(layer_sizes):
        if size == 1:
            coords[(layer, 0)] = (base_xs[layer], 0.50)
            continue
        span_top, span_bot = (0.28, 0.72) if size == 2 else ((0.18, 0.82) if size == 3 else (0.14, 0.86))
        step = (span_bot - span_top) / max(1, size - 1)
        for lane in range(size):
            jx = rng.uniform(-0.022, 0.022) if 0 < layer < len(layer_sizes) - 1 else 0.0
            jy = rng.uniform(-0.024, 0.024)
            x = round(min(0.94, max(0.06, base_xs[layer] + jx)), 4)
            y = round(min(0.88, max(0.12, span_top + lane * step + jy)), 4)
            coords[(layer, lane)] = (x, y)
    return coords


def _pick_wing_for_lane(lane: int, size: int, wing_order: Tuple[str, str, str]) -> str:
    if size <= 1:
        return "guardiao"
    if lane == 0:
        return wing_order[0]
    if lane == size - 1:
        return wing_order[2]
    return wing_order[1]


def generate_procedural_act_map(run_seed: int, act_number: int, *, private_seed: bool = False) -> ActMapState:
    """Generate a deterministic, validated branching ActMapState for Expeditions."""
    act = max(1, int(act_number))
    map_seed, rng = _seed_rng(run_seed, act, private_seed=private_seed)
    domain = get_domain_for_act(act)

    mid_size = rng.choice([3, 4])
    layer_sizes = [2, 3, mid_size, 3, 1]
    total_layers = len(layer_sizes)

    # Index nodes per (layer, lane)
    layer_offsets: List[List[int]] = []
    idx_counter = 0
    for sz in layer_sizes:
        layer_offsets.append(list(range(idx_counter, idx_counter + sz)))
        idx_counter += sz
    total_nodes = idx_counter
    boss_idx = layer_offsets[-1][0]

    # Build planar non-crossing DAG across consecutive layers
    adj: List[List[int]] = [[] for _ in range(total_nodes)]
    for l_idx in range(total_layers - 1):
        extra = 2 if l_idx in (0, 1, 2) else 0
        local_edges = _connect_layers_planar(layer_sizes[l_idx], layer_sizes[l_idx + 1], rng, min_extra=extra)
        for a, targets in enumerate(local_edges):
            src = layer_offsets[l_idx][a]
            adj[src] = [layer_offsets[l_idx + 1][b] for b in targets]

    # Ensure >= 2 bifurcations across layers 0..2
    bifs = sum(1 for u in range(boss_idx) if len(adj[u]) >= 2)
    if bifs < 2:
        for l_idx in (0, 1, 2):
            for a, u in enumerate(layer_offsets[l_idx]):
                if len(adj[u]) == 1 and layer_sizes[l_idx + 1] >= 2:
                    for b in range(layer_sizes[l_idx + 1]):
                        v = layer_offsets[l_idx + 1][b]
                        if v not in adj[u]:
                            crossing = any(
                                (u2 < u and v2 > v) or (u2 > u and v2 < v)
                                for u2 in layer_offsets[l_idx]
                                for v2 in adj[u2]
                            )
                            if not crossing:
                                adj[u].append(v)
                                adj[u].sort()
                                bifs += 1
                                break
                if bifs >= 2:
                    break
            if bifs >= 2:
                break

    # Assign strategic wing personalities per seed & act
    wing_profiles = ["risco", "economia", "misterio"]
    rng.shuffle(wing_profiles)
    wing_order = (wing_profiles[0], wing_profiles[1], wing_profiles[2])

    node_layer_lane: Dict[int, Tuple[int, int]] = {}
    node_wing: Dict[int, str] = {}
    for l_idx, offs in enumerate(layer_offsets):
        for lane, gid in enumerate(offs):
            node_layer_lane[gid] = (l_idx, lane)
            node_wing[gid] = _pick_wing_for_lane(lane, len(offs), wing_order)

    # Start with structured strategic roles per layer & wing, ensuring exact pacing
    kinds: List[NodeKind] = [NodeKind.EVENT] * total_nodes
    kinds[boss_idx] = NodeKind.BOSS

    # Layer 0: Entry 0 & Entry 1 -> one DUEL, one contrasting DUEL or PREPARATION/EVENT
    l0_a, l0_b = layer_offsets[0]
    if rng.random() < 0.55:
        kinds[l0_a] = NodeKind.DUEL
        kinds[l0_b] = rng.choice([NodeKind.PREPARATION, NodeKind.EVENT])
    else:
        kinds[l0_a] = rng.choice([NodeKind.PREPARATION, NodeKind.RELIC])
        kinds[l0_b] = NodeKind.DUEL

    # Layer 1 (3 nodes): mix of DUEL, MERCHANT, MYSTERY, EVENT, RELIC
    l1 = layer_offsets[1]
    l1_choices = [NodeKind.DUEL, NodeKind.MERCHANT, NodeKind.MYSTERY]
    if kinds[l0_a] != NodeKind.DUEL or kinds[l0_b] != NodeKind.DUEL:
        # Ensure entry without duel meets a duel or tactical node cleanly
        l1_choices = [NodeKind.DUEL, NodeKind.EVENT, NodeKind.MERCHANT]
    rng.shuffle(l1_choices)
    for gid, k in zip(l1, l1_choices):
        kinds[gid] = k

    # Layer 2 (3 or 4 nodes): Elite wing, Relic/Mystery, Merchant/Event
    l2 = layer_offsets[2]
    l2_pool = [NodeKind.ELITE, NodeKind.MYSTERY, NodeKind.RELIC]
    if len(l2) == 4:
        l2_pool.append(rng.choice([NodeKind.EVENT, NodeKind.CHALLENGE, NodeKind.PREPARATION]))
    # Align Elite to the "risco" wing when possible
    risk_l2 = next((gid for gid in l2 if node_wing[gid] == "risco"), l2[0])
    other_l2 = [gid for gid in l2 if gid != risk_l2]
    kinds[risk_l2] = NodeKind.ELITE
    rest_l2_kinds = [k for k in l2_pool if k != NodeKind.ELITE]
    rng.shuffle(rest_l2_kinds)
    for gid, k in zip(other_l2, rest_l2_kinds):
        kinds[gid] = k

    # Layer 3 (3 nodes): Sanctuary, Merchant/Preparation, Duel/Challenge/Relic
    l3 = layer_offsets[3]
    l3_pool = [NodeKind.SANCTUARY, NodeKind.MERCHANT, rng.choice([NodeKind.RELIC, NodeKind.PREPARATION, NodeKind.EVENT])]
    rng.shuffle(l3_pool)
    for gid, k in zip(l3, l3_pool):
        kinds[gid] = k

    # Enumerate ALL paths from Layer 0 entries to Boss and enforce combat budget [2, 3]
    all_paths: List[List[int]] = []
    for entry_id in layer_offsets[0]:
        all_paths.extend(_enumerate_paths(adj, entry_id, boss_idx))

    non_combat_fillers = [NodeKind.EVENT, NodeKind.RELIC, NodeKind.PREPARATION, NodeKind.MYSTERY, NodeKind.MERCHANT, NodeKind.SANCTUARY]

    for _ in range(12):
        fixed_any = False
        for path in all_paths:
            combats = [u for u in path if kinds[u] in _MANDATORY_COMBAT_KINDS]
            if len(combats) > 3:
                # Demote a non-boss DUEL (preferring Layer 1 or 3, then 0) to non-combat
                demote_candidates = [u for u in path[:-1] if kinds[u] == NodeKind.DUEL] or [
                    u for u in path[:-1] if kinds[u] == NodeKind.ELITE
                ]
                if demote_candidates:
                    u = demote_candidates[-1]
                    kinds[u] = rng.choice([NodeKind.EVENT, NodeKind.PREPARATION, NodeKind.RELIC])
                    fixed_any = True
            elif len(combats) < 2:
                # Promote a Layer 1 or Layer 0 or Layer 2 node to DUEL
                promo_candidates = [u for u in path[1:-1] if kinds[u] not in _MANDATORY_COMBAT_KINDS and kinds[u] not in (NodeKind.SANCTUARY, NodeKind.MERCHANT)]
                if not promo_candidates:
                    promo_candidates = [path[0]]
                u = promo_candidates[0]
                kinds[u] = NodeKind.DUEL
                fixed_any = True
        if not fixed_any:
            break

    # Fix any missing mandatory Act node categories without breaking combat budget
    def _count_kind(k: NodeKind) -> int:
        return sum(1 for x in kinds if x == k)

    required_singles = [NodeKind.MERCHANT, NodeKind.SANCTUARY, NodeKind.ELITE, NodeKind.EVENT, NodeKind.MYSTERY]
    for req_k in required_singles:
        if _count_kind(req_k) > 0:
            continue
        # Pick a replaceable non-boss node in Layers 1..3
        candidates = [
            gid for l_idx in (3, 1, 2) for gid in layer_offsets[l_idx]
            if kinds[gid] not in _MANDATORY_COMBAT_KINDS
            and _count_kind(kinds[gid]) > 1
        ]
        if not candidates:
            candidates = [
                gid for l_idx in (2, 1, 3) for gid in layer_offsets[l_idx]
                if kinds[gid] not in _MANDATORY_COMBAT_KINDS
                and kinds[gid] not in (NodeKind.MERCHANT, NodeKind.SANCTUARY, NodeKind.MYSTERY, NodeKind.EVENT)
            ]
        if not candidates and req_k == NodeKind.ELITE:
            candidates = [gid for gid in layer_offsets[2] if kinds[gid] == NodeKind.DUEL] or [layer_offsets[2][0]]
        if candidates:
            kinds[candidates[0]] = req_k

    # Ensure at least 1 RELIC or PREPARATION exists
    if _count_kind(NodeKind.RELIC) + _count_kind(NodeKind.PREPARATION) == 0:
        for gid in (*layer_offsets[3], *layer_offsets[2], *layer_offsets[1]):
            if kinds[gid] not in _MANDATORY_COMBAT_KINDS and _count_kind(kinds[gid]) > 1:
                kinds[gid] = rng.choice([NodeKind.RELIC, NodeKind.PREPARATION])
                break

    # Helper to check if a node kind can be replaced without losing a required singleton
    def _is_protected_singleton(k: NodeKind) -> bool:
        if k in (NodeKind.MERCHANT, NodeKind.SANCTUARY, NodeKind.ELITE, NodeKind.EVENT, NodeKind.MYSTERY):
            return _count_kind(k) <= 1
        if k in (NodeKind.RELIC, NodeKind.PREPARATION):
            return (_count_kind(NodeKind.RELIC) + _count_kind(NodeKind.PREPARATION)) <= 1
        return False

    # Keep Layer 3 strictly non-combat (Sanctuary / Merchant / Relic / Prep) so pre-boss prep is clean
    for gid in l3:
        if kinds[gid] in _MANDATORY_COMBAT_KINDS:
            kinds[gid] = rng.choice([NodeKind.RELIC, NodeKind.PREPARATION, NodeKind.EVENT])

    # Ensure required singletons exist without touching Layer 3 Sanctuary/Merchant unnecessarily
    for req_k in required_singles:
        if _count_kind(req_k) > 0:
            continue
        candidates = [
            gid for l_idx in (1, 2, 3, 0) for gid in layer_offsets[l_idx]
            if not _is_protected_singleton(kinds[gid]) and kinds[gid] not in _MANDATORY_COMBAT_KINDS
        ]
        if candidates:
            kinds[candidates[0]] = req_k

    # Guarantee combat budget [2, 3] on EVERY path from Layer 0 to Boss
    for _ in range(16):
        changed = False
        for path in all_paths:
            combats = [u for u in path if kinds[u] in _MANDATORY_COMBAT_KINDS]
            if len(combats) > 3:
                for u in (path[1], path[2], path[0]):
                    if kinds[u] == NodeKind.DUEL:
                        alt = NodeKind.PREPARATION if _count_kind(NodeKind.PREPARATION) == 0 else (
                            NodeKind.RELIC if _count_kind(NodeKind.RELIC) == 0 else NodeKind.EVENT
                        )
                        kinds[u] = alt
                        changed = True
                        break
            elif len(combats) < 2:
                # Try Layer 1/2 nodes that do NOT push any overlapping path above 3 combats; else promote Layer 0 entry
                promoted = False
                for u in (path[1], path[2]):
                    if kinds[u] not in _MANDATORY_COMBAT_KINDS and not _is_protected_singleton(kinds[u]):
                        paths_with_u = [p for p in all_paths if u in p]
                        if all(sum(1 for x in p if kinds[x] in _MANDATORY_COMBAT_KINDS) <= 2 for p in paths_with_u):
                            kinds[u] = NodeKind.DUEL
                            promoted = True
                            changed = True
                            break
                if not promoted and kinds[path[0]] not in _MANDATORY_COMBAT_KINDS:
                    kinds[path[0]] = NodeKind.DUEL
                    changed = True
        if not changed:
            break

    # Final safety pass for required categories (replace only duplicate non-combats, never altering combat count)
    for req_k in required_singles:
        if _count_kind(req_k) > 0:
            continue
        candidates = [
            gid for l_idx in (3, 1, 2, 0) for gid in layer_offsets[l_idx]
            if kinds[gid] not in _MANDATORY_COMBAT_KINDS and not _is_protected_singleton(kinds[gid])
        ]
        if candidates:
            kinds[candidates[0]] = req_k

    if _count_kind(NodeKind.RELIC) + _count_kind(NodeKind.PREPARATION) == 0:
        candidates = [
            gid for l_idx in (3, 2, 1, 0) for gid in layer_offsets[l_idx]
            if kinds[gid] not in _MANDATORY_COMBAT_KINDS and not _is_protected_singleton(kinds[gid])
        ]
        if candidates:
            kinds[candidates[0]] = rng.choice([NodeKind.RELIC, NodeKind.PREPARATION])

    # Eliminate consecutive identical non-combat NodeKind along edges without breaking singletons
    for u in range(boss_idx):
        if kinds[u] in _MANDATORY_COMBAT_KINDS:
            continue
        for v in adj[u]:
            if v == boss_idx or kinds[v] != kinds[u]:
                continue
            if not _is_protected_singleton(kinds[v]):
                alts = [k for k in non_combat_fillers if k != kinds[u] and all(kinds[w] != k for w in adj[u])]
                if alts:
                    kinds[v] = alts[0]

    # Build final JourneyNode objects with deterministic enemies, events, and mystery pre-rolls
    coords = _build_node_coords(layer_sizes, rng)
    used_enemies: Set[str] = set()
    used_events: List[str] = []
    event_keys = list(EVENT_SPECS.keys())
    rng.shuffle(event_keys)

    def _pick_event_id(layer: int) -> str:
        if layer == 3 and "vigilia_do_guardiao" not in used_events:
            used_events.append("vigilia_do_guardiao")
            return "vigilia_do_guardiao"
        for ek in event_keys:
            if ek not in used_events:
                used_events.append(ek)
                return ek
        return event_keys[layer % len(event_keys)]

    id_by_gid = {
        gid: ("boss" if gid == boss_idx else f"a{act}_l{node_layer_lane[gid][0]}_{node_layer_lane[gid][1]}")
        for gid in range(total_nodes)
    }

    nodes: List[JourneyNode] = []
    condition_ids = tuple(ENCOUNTER_CONDITIONS)
    domain_condition = "channel_focus" if act == 2 else "reserve_echo" if act == 3 else None
    for gid in range(total_nodes):
        layer, lane = node_layer_lane[gid]
        k = kinds[gid]
        x, y = coords[(layer, lane)]
        wing = node_wing[gid]
        nid = id_by_gid[gid]
        next_ids = tuple(id_by_gid[v] for v in adj[gid])

        title, subtitle, risk, reward_hint = _NODE_META[k]
        lore = rng.choice(_LORE_NOTES[k])
        enemy = None
        event_id = None
        resolved_kind = None
        is_opt_challenge = k == NodeKind.CHALLENGE
        challenge_mod = None

        if k in (NodeKind.DUEL, NodeKind.ELITE, NodeKind.BOSS, NodeKind.CHALLENGE):
            enemy = pick_enemy_for_node(rng, act=act, node_kind=k, used_enemy_ids=used_enemies)
            subtitle = enemy.name
            if k == NodeKind.CHALLENGE:
                challenge_mod = "rival_focus_1"
                title = f"Desafio · {enemy.name}"
                reward_hint = "+20 Fragmentos Bônus + Relíquia/Recompensa (ou Contornar)"
        elif k == NodeKind.EVENT:
            event_id = _pick_event_id(layer)
            ev_spec = EVENT_SPECS[event_id]
            title = ev_spec.title
            subtitle = ev_spec.subtitle
            reward_hint = ev_spec.reward_hint
        elif k == NodeKind.MYSTERY:
            # Pre-roll deterministic hidden identity (sanitized out by ActMapState until stepped on!)
            roll = rng.random()
            if roll < 0.48:
                resolved_kind = NodeKind.EVENT
                event_id = _pick_event_id(layer)
            elif roll < 0.72:
                resolved_kind = NodeKind.RELIC
            elif roll < 0.86:
                resolved_kind = NodeKind.MERCHANT
            else:
                resolved_kind = NodeKind.CHALLENGE
                challenge_mod = "rival_focus_1"
                enemy = pick_enemy_for_node(rng, act=act, node_kind=NodeKind.CHALLENGE, used_enemy_ids=used_enemies)

        condition_id = None
        if enemy and enemy.node_kind in (NodeKind.ELITE, NodeKind.BOSS, NodeKind.CHALLENGE):
            condition_id = domain_condition
            if act >= 4:
                condition_id = condition_ids[(map_seed + gid + act) % len(condition_ids)]
        nodes.append(
            JourneyNode(
                node_id=nid,
                index=gid,
                act=act,
                kind=k,
                title=title if k != NodeKind.BOSS else f"Ato {act} · {enemy.name if enemy else title}",
                subtitle=subtitle,
                enemy=enemy,
                next_node_ids=next_ids,
                layer=layer,
                lane=lane,
                x=x,
                y=y,
                route_tag="guardiao" if k == NodeKind.BOSS else wing,
                risk_level=risk,
                reward_hint=reward_hint,
                visibility="veiled" if k == NodeKind.MYSTERY else ("type_only" if k in (NodeKind.DUEL, NodeKind.ELITE, NodeKind.BOSS) else "revealed"),
                event_id=event_id,
                resolved_kind=resolved_kind,
                lore_note=lore,
                is_optional_challenge=is_opt_challenge,
                challenge_modifier=challenge_mod,
                encounter_condition=condition_id,
            )
        )

    condition = ENCOUNTER_CONDITIONS.get(domain_condition)
    act_map = ActMapState(
        act_number=act,
        domain_id=domain.domain_id,
        domain_name=domain.name,
        domain_subtitle=domain.subtitle,
        domain_theme=domain.theme,
        domain_lore=domain.lore,
        domain_modifier_id=domain.modifier_id,
        domain_modifier_name=condition.name if condition else ("Leis do Eco" if act >= 4 else domain.modifier_name),
        domain_modifier_summary=(
            f"Elites, desafios e guardiões. {condition.summary}" if condition else
            "Elites, desafios e guardiões têm condições próprias, descritas no dossiê do mapa." if act >= 4 else
            domain.modifier_summary
        ),
        is_procedural=True,
        map_seed=map_seed,
        total_layers=total_layers,
        nodes=nodes,
        entry_node_ids=tuple(id_by_gid[gid] for gid in layer_offsets[0]),
        boss_node_id=id_by_gid[boss_idx],
    )
    validate_generated_act_map(act_map)
    return act_map


def validate_generated_act_map(act_map: ActMapState) -> None:
    """Strict structural, pacing, non-crossing, and diversity checks for procedural maps."""
    act_map.validate_graph()
    nm = act_map.node_map()

    # Check non-crossing between consecutive layers
    by_layer: Dict[int, List[JourneyNode]] = {}
    for n in act_map.nodes:
        by_layer.setdefault(n.layer, []).append(n)
    for layer, l_nodes in by_layer.items():
        l_nodes.sort(key=lambda x: x.lane)
        for i in range(len(l_nodes) - 1):
            if abs(l_nodes[i + 1].y - l_nodes[i].y) < 0.14:
                raise ValueError(f"Nós muito próximos na camada {layer}: {l_nodes[i].node_id} e {l_nodes[i+1].node_id}")
        edges_in_layer = [(u.lane, nm[v].lane) for u in l_nodes for v in u.next_node_ids]
        for a1, b1 in edges_in_layer:
            for a2, b2 in edges_in_layer:
                if a1 < a2 and b1 > b2:
                    raise ValueError(f"Cruzamento de caminhos detectado na camada {layer}: ({a1}->{b1}) x ({a2}->{b2})")

    # Check mandatory Act presence
    kinds_present = {n.kind for n in act_map.nodes}
    for req in (NodeKind.MERCHANT, NodeKind.SANCTUARY, NodeKind.ELITE, NodeKind.EVENT, NodeKind.MYSTERY):
        if req not in kinds_present:
            raise ValueError(f"Tipo obrigatório ausente no Ato {act_map.act_number}: {req.value}")
    if NodeKind.RELIC not in kinds_present and NodeKind.PREPARATION not in kinds_present:
        raise ValueError("Ato precisa conter ao menos um Relicário ou Altar de Preparo.")

    # Check path combat budget [2, 3]
    def _all_node_paths(nid: str, acc: List[JourneyNode]) -> List[List[JourneyNode]]:
        cur = nm[nid]
        nxt_acc = [*acc, cur]
        if nid == act_map.boss_node_id:
            return [nxt_acc]
        out: List[List[JourneyNode]] = []
        for dst in cur.next_node_ids:
            out.extend(_all_node_paths(dst, nxt_acc))
        return out

    paths: List[List[JourneyNode]] = []
    for eid in act_map.entry_node_ids:
        paths.extend(_all_node_paths(eid, []))

    assert len(paths) >= 4, "Mapa precisa de múltiplas rotas até o guardião."
    for p in paths:
        mandatory_combats = sum(1 for n in p if n.kind in _MANDATORY_COMBAT_KINDS)
        if not (2 <= mandatory_combats <= 3):
            raise ValueError(f"Rota com {mandatory_combats} combates obrigatórios fora da faixa [2, 3]: {[n.node_id for n in p]}")


CHRONICLE_PASSAGES = {
    1: ("Observatório de Âmbar", "O primeiro selo abre o mapa estelar. Leve o Tabuleiro dos Selos Partidos ao Observatório para descobrir a origem da fenda."),
    2: ("Abismo de Ametista", "As órbitas apontam para o Abismo. Atravesse a fenda e reúna a última peça do Tabuleiro."),
}


def _build_chronicle_final_domains(act: int) -> ActMapState:
    domain = get_domain_for_act(act)
    if act == 2:
        subtitle = "O Mapa das Órbitas"
        lore = "O Tabuleiro dos Selos Partidos encaixa-se no astrolábio. Os pactos do Observatório mostram como a fenda devolve o que recebe."
        paths = (
            (NodeKind.MERCHANT, "Banca das Órbitas", "Use os Fragmentos do Claustro para ajustar um poder ou adquirir uma relíquia."),
            (NodeKind.RELIC, "Relicário do Zênite", "Escolha um artefato que complemente as quatro magias ativas."),
        )
        excluded_boss = "boss_regente_ampulheta"
        boss_lore = "O Soberano protege o astrolábio que revela o caminho ao Abismo."
        boss_reward = "Carta celeste e passagem para o Abismo"
    else:
        subtitle = "O Último Selo"
        lore = "Sob o Abismo, ecos de partidas antigas mantêm a fenda aberta. Reúna os selos para estabilizar a travessia de quem vier depois."
        paths = (
            (NodeKind.SANCTUARY, "Refúgio dos Ecos", "Recupere vitalidade ou aprimore uma magia antes de enfrentar o Arconte."),
            (NodeKind.PREPARATION, "Altar da Fenda", "Prepare dois caminhos para a combinação 2+3 e escolha uma reserva para adaptar o grimório entre mãos."),
        )
        excluded_boss = "boss_tecela_abismo"
        boss_lore = "A Fenda muda os naipes em jogo. Acompanhe quais cartas da mesa ainda sustentam a sua melhor combinação 2+3."
        boss_reward = "Tabuleiro reunido e abertura das Expedições"
    boss = pick_enemy_for_node(random.Random(202601 + act), act=act, node_kind=NodeKind.BOSS,
                               used_enemy_ids={excluded_boss})
    boss_id = f"c{act}_guardian"
    nodes = [
        JourneyNode(
            node_id=f"c{act}_{kind.value}", index=lane, act=act, kind=kind, title=title,
            subtitle=_NODE_META[kind][1], next_node_ids=(boss_id,), layer=0, lane=lane, x=0.22,
            y=0.27 + lane * 0.46, risk_level="baixo", reward_hint=_NODE_META[kind][3], lore_note=note,
        )
        for lane, (kind, title, note) in enumerate(paths)
    ]
    entry = tuple(node.node_id for node in nodes)
    nodes.append(JourneyNode(
        node_id=boss_id, index=2, act=act, kind=NodeKind.BOSS,
        title=f"Guardião · {boss.name}", subtitle=boss.name, enemy=boss,
        layer=1, x=0.78, y=0.50, route_tag="guardiao", risk_level="extremo",
        reward_hint=boss_reward, visibility="type_only", lore_note=boss_lore,
    ))
    chapter = ActMapState(
        act_number=act, domain_id=domain.domain_id, domain_name=domain.name, domain_subtitle=subtitle,
        domain_theme=domain.theme, domain_lore=lore, domain_modifier_id=domain.modifier_id,
        domain_modifier_name="Travessia Narrativa", domain_modifier_summary="Escolha um preparo antes do Guardião.",
        is_procedural=False, map_seed=202601 + act, total_layers=2, nodes=nodes, entry_node_ids=entry,
        boss_node_id=boss_id,
    )
    chapter.validate_graph()
    return chapter


def build_chronicle_act_map(chapter_id: str = "chronicle_1") -> ActMapState:
    """Build the hand-crafted introductory Chronicle map (Crônica I: A Primeira Travessia)."""
    if chapter_id in ("chronicle_2", "chronicle_3"):
        return _build_chronicle_final_domains(int(chapter_id[-1]))
    if chapter_id != "chronicle_1":
        raise ValueError("Capítulo de Crônicas desconhecido.")
    domain = get_domain_for_act(1)
    rng = random.Random(202601)
    used: Set[str] = set()
    duel_gate = pick_enemy_for_node(rng, act=1, node_kind=NodeKind.DUEL, used_enemy_ids=used)
    duel_mid = pick_enemy_for_node(rng, act=1, node_kind=NodeKind.DUEL, used_enemy_ids=used)
    elite_mid = pick_enemy_for_node(rng, act=1, node_kind=NodeKind.ELITE, used_enemy_ids=used)
    boss_gate = pick_enemy_for_node(rng, act=1, node_kind=NodeKind.BOSS, used_enemy_ids=used)

    nodes = [
        JourneyNode(
            node_id="c1_gate",
            index=0,
            act=1,
            kind=NodeKind.DUEL,
            title="Portão do Claustro",
            subtitle=duel_gate.name,
            enemy=duel_gate,
            next_node_ids=("c1_prep", "c1_archive"),
            layer=0,
            lane=0,
            x=0.09,
            y=0.50,
            route_tag="equilibrio",
            risk_level="baixo",
            reward_hint="+35 Fragmentos e Primeira Recompensa",
            visibility="revealed",
            lore_note="Monte sua mão com duas cartas privadas e três da mesa. A Carta Selada abre na Convergência. A Arcana que você guardar ajuda na próxima mão.",
        ),
        JourneyNode(
            node_id="c1_prep",
            index=1,
            act=1,
            kind=NodeKind.PREPARATION,
            title="Altar de Calibração",
            subtitle="Preparo do Grimório",
            next_node_ids=("c1_merchant", "c1_duel_mid"),
            layer=1,
            lane=0,
            x=0.30,
            y=0.28,
            route_tag="economia",
            risk_level="baixo",
            reward_hint="Reorganizar 3+1+2 e +1 Reconhecimento",
            visibility="revealed",
            lore_note="Um altar sereno para ajustar espaços Fixos, Adaptável e Reservas antes da travessia.",
        ),
        JourneyNode(
            node_id="c1_archive",
            index=2,
            act=1,
            kind=NodeKind.EVENT,
            title="Arquivo dos Selos",
            subtitle="Memória do Véu",
            next_node_ids=("c1_duel_mid", "c1_elite"),
            layer=1,
            lane=1,
            x=0.30,
            y=0.72,
            route_tag="misterio",
            risk_level="medio",
            reward_hint="Conhecimento do Mapa, Relíquia ou Fragmentos",
            visibility="revealed",
            event_id="arquivo_dos_selos",
            lore_note="Pergaminhos preservam a origem dos duelos arcanos e os nomes dos primeiros guardiões.",
        ),
        JourneyNode(
            node_id="c1_merchant",
            index=3,
            act=1,
            kind=NodeKind.MERCHANT,
            title="Empório do Cartógrafo",
            subtitle="Comércio de Fragmentos",
            next_node_ids=("c1_sanctuary",),
            layer=2,
            lane=0,
            x=0.52,
            y=0.20,
            route_tag="economia",
            risk_level="baixo",
            reward_hint="Comprar Poderes, Relíquias e Aprimoramentos",
            visibility="revealed",
            lore_note="Troque Fragmentos acumulados por ferramentas que permanecem até o fim da crônica.",
        ),
        JourneyNode(
            node_id="c1_duel_mid",
            index=4,
            act=1,
            kind=NodeKind.DUEL,
            title="Salão das Brasas",
            subtitle=duel_mid.name,
            enemy=duel_mid,
            next_node_ids=("c1_sanctuary", "c1_relic"),
            layer=2,
            lane=1,
            x=0.52,
            y=0.50,
            route_tag="equilibrio",
            risk_level="medio",
            reward_hint="+35 Fragmentos e Recompensa Multi-Eixo",
            visibility="type_only",
            lore_note="Um duelista de cadência rápida testa sua leitura das fases iniciais.",
        ),
        JourneyNode(
            node_id="c1_elite",
            index=5,
            act=1,
            kind=NodeKind.ELITE,
            title="Ala da Inquisição",
            subtitle=elite_mid.name,
            enemy=elite_mid,
            next_node_ids=("c1_relic",),
            layer=2,
            lane=2,
            x=0.52,
            y=0.80,
            route_tag="risco",
            risk_level="alto",
            reward_hint="+65 Fragmentos e Maior Chance de Capstones",
            visibility="type_only",
            lore_note="Rota arriscada: o inquisidor carrega uma relíquia ativa, mas entrega rica recompensa.",
        ),
        JourneyNode(
            node_id="c1_sanctuary",
            index=6,
            act=1,
            kind=NodeKind.SANCTUARY,
            title="Santuário da Vigília",
            subtitle="Repouso Antes do Guardião",
            next_node_ids=("c1_guardian",),
            layer=3,
            lane=0,
            x=0.73,
            y=0.30,
            route_tag="santuario",
            risk_level="baixo",
            reward_hint="Vitalidade, Forja Gratuita ou Pacto",
            visibility="revealed",
            lore_note="Fonte de esmeralda onde viajantes recuperam vitalidade antes do selo final.",
        ),
        JourneyNode(
            node_id="c1_relic",
            index=7,
            act=1,
            kind=NodeKind.RELIC,
            title="Relicário Esquecido",
            subtitle="Tesouro do Claustro",
            next_node_ids=("c1_guardian",),
            layer=3,
            lane=1,
            x=0.73,
            y=0.70,
            route_tag="risco",
            risk_level="baixo",
            reward_hint="Escolha 1 Artefato Passivo",
            visibility="revealed",
            lore_note="Um pedestal intocado oferece uma relíquia para equilibrar a batalha final.",
        ),
        JourneyNode(
            node_id="c1_guardian",
            index=8,
            act=1,
            kind=NodeKind.BOSS,
            title=f"Guardião · {boss_gate.name}",
            subtitle=boss_gate.name,
            enemy=boss_gate,
            next_node_ids=(),
            layer=4,
            lane=0,
            x=0.91,
            y=0.50,
            route_tag="guardiao",
            risk_level="extremo",
            reward_hint="Primeiro selo e passagem para o Observatório",
            visibility="type_only",
            lore_note="O guardião guarda a primeira peça do Tabuleiro dos Selos Partidos. Reconquiste o selo para abrir a passagem ao Observatório.",
        ),
    ]

    chronicle_map = ActMapState(
        act_number=1,
        domain_id=domain.domain_id,
        domain_name="Claustro de Esmeralda",
        domain_subtitle="A Primeira Travessia",
        domain_theme=domain.theme,
        domain_lore=(
            "O Véu se rompeu e as três peças do Tabuleiro foram dispersas. "
            "Atravesse o Claustro para recuperar o primeiro selo e reencontrar o caminho entre os domínios."
        ),
        domain_modifier_id=domain.modifier_id,
        domain_modifier_name="Travessia Narrativa",
        domain_modifier_summary="Percurso guiado com bifurcações claras e progressão narrativa introdutória.",
        is_procedural=False,
        map_seed=202601,
        total_layers=5,
        nodes=nodes,
        entry_node_ids=("c1_gate",),
        boss_node_id="c1_guardian",
    )
    chronicle_map.validate_graph()
    return chronicle_map
