"""Grimoire management: 3-stage initial draft, curated 3-slot rewards, rerolls, 6-cap, 3-equip."""

from __future__ import annotations

import random
from dataclasses import dataclass
from typing import List, Optional, Sequence, Tuple

from arcane_poker.config.balance import (
    ALL_POWER_IDS,
    BALANCE,
    POWER_SPECS,
    PowerCategory,
    PowerId,
)


@dataclass(frozen=True)
class RewardOption:
    power_id: PowerId
    slot_role: str  # "draft_manipulation" | "draft_info_prot" | "draft_interference" | "synergy" | "versatility" | "wildcard"
    reason: str
    reason_key: Optional[str] = None

    def to_dict(self) -> dict:
        spec = POWER_SPECS[self.power_id]
        order = {"flop": 0, "turn": 1, "river": 2, "showdown": 3}
        reason_key = self.reason_key or _LEGACY_SYNERGY_KEYS.get((self.power_id, self.reason))
        return {
            "power_id": self.power_id.value,
            "slot_role": self.slot_role,
            "reason": self.reason,
            **({"reason_key": reason_key} if reason_key else {}),
            "name": spec.name,
            "category": spec.category.value,
            "base_cost": spec.base_cost,
            "summary": spec.summary,
            "rules_detail": spec.rules_detail,
            "valid_phases": [ph.value for ph in sorted(spec.valid_phases, key=lambda x: order.get(x.value, 9))],
        }


# Known strategic synergy pairs (power_owned -> strongly synergistic candidates + explanation)
_SYNERGY_MAP: dict[PowerId, List[Tuple[PowerId, str]]] = {
    PowerId.OLHO_ARCANO: [
        (PowerId.ESCOLHA_ARCANA, "Aproveita o Foco Arcano para reduzir o custo de Escolha Arcana."),
        (PowerId.REESCREVER_DESTINO, "Usa a leitura da mão rival e o desconto de Foco para remodelar a mesa."),
        (PowerId.DESORIENTAR, "Se o Olho revelar uma carta forte do rival, Desorientar pode destruí-la."),
        (PowerId.TRANSMUTACAO, "Converte o Foco Arcano em Transmutação por apenas 1 de Arcana."),
    ],
    PowerId.PRESSAGIO: [
        (PowerId.TRANSMUTACAO, "Sabe exatamente a carta do topo antes de transmutar com desconto de Foco."),
        (PowerId.REESCREVER_DESTINO, "Prevê o topo do baralho e usa Foco para alterar a mesa com precisão."),
        (PowerId.ESCOLHA_ARCANA, "Combina visão do topo com compra dupla subsidiada por Foco Arcano."),
        (PowerId.ORACULO, "Expande o controle total da pilha de compra."),
    ],
    PowerId.ORACULO: [
        (PowerId.TRANSMUTACAO, "Ordena o topo do baralho e puxa imediatamente a carta desejada."),
        (PowerId.REESCREVER_DESTINO, "Escolhe exatamente qual carta cairá na mesa comunitária."),
        (PowerId.ESCOLHA_ARCANA, "Maximiza o valor de manipular o topo do baralho."),
    ],
    PowerId.TRANSMUTACAO: [
        (PowerId.ECO_DO_PASSADO, "Permite recuperar cartas privadas descartadas pela Transmutação."),
        (PowerId.PRESSAGIO, "Elimina o acaso da Transmutação e concede desconto de Foco."),
        (PowerId.ESCUDO_ARCANO, "Protege sua mão depois de encontrar a carta ideal."),
    ],
    PowerId.ESCOLHA_ARCANA: [
        (PowerId.ECO_DO_PASSADO, "Transforma descartes da Escolha Arcana em reserva tática recuperável."),
        (PowerId.OLHO_ARCANO, "Foco Arcano barateia Escolha Arcana para apenas 2 de Arcana."),
        (PowerId.PRESSAGIO, "Foco Arcano + visão do topo elevam Escolha Arcana."),
    ],
    PowerId.REESCREVER_DESTINO: [
        (PowerId.ANCORA, "Ancora as cartas comunitárias que ajudam você antes de reescrever as demais."),
        (PowerId.PRESSAGIO, "Permite prever a substituta da comunitária com desconto de Foco."),
        (PowerId.SILENCIO, "Impede o rival de reagir com Âncora à sua reescrita."),
    ],
    PowerId.DESORIENTAR: [
        (PowerId.OLHO_ARCANO, "Identifica qual carta privada rival merece ser forçada a trocar."),
        (PowerId.SILENCIO, "Bloqueia Escudo Arcano antes de perturbar a mão rival."),
        (PowerId.ESPELHO, "Pressiona o oponente em múltiplos eixos de interferência."),
    ],
    PowerId.SILENCIO: [
        (PowerId.REESCREVER_DESTINO, "Garante alterações de mesa sem resposta defensiva."),
        (PowerId.DESORIENTAR, "Abre caminho para ataques à mão adversária sem Escudo."),
        (PowerId.ANCORA, "Trava a mesa e o ritmo do adversário simultaneamente."),
    ],
    PowerId.ESPELHO: [
        (PowerId.SILENCIO, "Controla o ritmo para escolher qual poder adversário copiar."),
        (PowerId.ESCUDO_ARCANO, "Defesa barata enquanto espera o melhor feitiço para espelhar."),
        (PowerId.OLHO_ARCANO, "Informação barata enquanto acumula recursos para o Espelho."),
    ],
    PowerId.ESCUDO_ARCANO: [
        (PowerId.ANCORA, "Fecha defesa completa tanto da sua mão quanto da mesa comunitária."),
        (PowerId.TRANSMUTACAO, "Aprimora sua mão e protege a peça principal contra Desorientar."),
    ],
    PowerId.ANCORA: [
        (PowerId.ESCUDO_ARCANO, "Reforça a postura defensiva de conservação de vantagem."),
        (PowerId.REESCREVER_DESTINO, "Preserva boas comunitárias e reescreve apenas as desfavoráveis."),
    ],
    PowerId.ECO_DO_PASSADO: [
        (PowerId.TRANSMUTACAO, "Alimenta seu descarte privado com opções recuperáveis no Turn/River."),
        (PowerId.ESCOLHA_ARCANA, "Cria escolhas flexíveis entre o presente e o descarte privado."),
    ],
}


def _synergy_key(owned: PowerId, offered: PowerId) -> str:
    return f"classic.reward.synergy.{owned.value}.{offered.value}"


_LEGACY_SYNERGY_KEYS = {
    (candidate, reason): _synergy_key(owned, candidate)
    for owned, synergies in _SYNERGY_MAP.items()
    for candidate, reason in synergies
}


def generate_initial_draft_offer(
    stage: int, unlocked_powers: Sequence[PowerId], rng: random.Random
) -> List[RewardOption]:
    """Generate 3 options for draft stage 0 (Manipulation), 1 (Info/Protection), or 2 (Interference)."""
    unlocked_set = set(unlocked_powers)
    if stage == 0:
        role = "draft_manipulation"
        reason = "Manipulação de cartas"
        pool = [p for p in ALL_POWER_IDS if p in unlocked_set and POWER_SPECS[p].category == PowerCategory.MANIPULATION]
    elif stage == 1:
        role = "draft_info_prot"
        reason = "Informação ou Proteção"
        pool = [
            p
            for p in ALL_POWER_IDS
            if p in unlocked_set and POWER_SPECS[p].category in (PowerCategory.INFORMATION, PowerCategory.PROTECTION)
        ]
    elif stage == 2:
        role = "draft_interference"
        reason = "Interferência tática"
        pool = [p for p in ALL_POWER_IDS if p in unlocked_set and POWER_SPECS[p].category == PowerCategory.INTERFERENCE]
    else:
        raise ValueError(f"Invalid initial draft stage: {stage}")

    rng.shuffle(pool)
    chosen = pool[: BALANCE.draft_options_per_offer]
    return [RewardOption(power_id=p, slot_role=role, reason=reason) for p in chosen]


def generate_reward_offer(
    grimoire: Sequence[PowerId],
    unlocked_powers: Sequence[PowerId],
    rng: random.Random,
    avoid_powers: Sequence[PowerId] = (),
) -> List[RewardOption]:
    """Generate 3 distinct reward options: Synergy, Versatility, and Wildcard."""
    owned = set(grimoire)
    candidates = [p for p in unlocked_powers if p not in owned]
    if not candidates:
        candidates = [p for p in ALL_POWER_IDS if p not in owned]
    if not candidates:
        return []

    avoid = set(avoid_powers)
    preferred = [p for p in candidates if p not in avoid]
    working_pool = preferred if len(preferred) >= 3 else list(candidates)

    chosen: List[RewardOption] = []
    used: set[PowerId] = set()

    # 1. Synergy slot
    syn_scores: dict[PowerId, Tuple[int, str, PowerId]] = {}
    for owned_p in grimoire:
        for cand, why in _SYNERGY_MAP.get(owned_p, []):
            if cand in working_pool and cand not in used:
                prev_score, prev_why, source = syn_scores.get(cand, (0, why, owned_p))
                syn_scores[cand] = (prev_score + 1, prev_why, source)
    if syn_scores:
        max_sc = max(v[0] for v in syn_scores.values())
        top_syn = [p for p, (sc, _, _) in syn_scores.items() if sc == max_sc]
        rng.shuffle(top_syn)
        pick = top_syn[0]
        _, reason, source = syn_scores[pick]
        chosen.append(RewardOption(pick, "synergy", reason, _synergy_key(source, pick)))
        used.add(pick)
    else:
        rem = [p for p in working_pool if p not in used]
        if rem:
            pick = rng.choice(rem)
            chosen.append(RewardOption(pick, "synergy", "Complementa o perfil atual do seu grimório."))
            used.add(pick)

    # 2. Versatility / gap coverage slot
    cat_counts = {cat: 0 for cat in PowerCategory}
    for owned_p in grimoire:
        cat_counts[POWER_SPECS[owned_p].category] += 1
    rem = [p for p in working_pool if p not in used]
    if rem:
        min_count = min(cat_counts[POWER_SPECS[p].category] for p in rem)
        vers_cands = [p for p in rem if cat_counts[POWER_SPECS[p].category] == min_count]
        rng.shuffle(vers_cands)
        pick = vers_cands[0]
        cat_pt = {
            PowerCategory.MANIPULATION: "manipulação",
            PowerCategory.INFORMATION: "informação",
            PowerCategory.PROTECTION: "proteção",
            PowerCategory.INTERFERENCE: "interferência",
        }[POWER_SPECS[pick].category]
        chosen.append(
            RewardOption(
                pick,
                "versatility",
                f"Cobre lacunas do grimório reforçando {cat_pt}.",
            )
        )
        used.add(pick)

    # 3. Wildcard / pivot slot
    rem = [p for p in working_pool if p not in used]
    if not rem:
        rem = [p for p in candidates if p not in used]
    if rem:
        rng.shuffle(rem)
        pick = rem[0]
        chosen.append(
            RewardOption(
                pick,
                "wildcard",
                "Opção inesperada capaz de abrir uma linha estratégica alternativa.",
            )
        )
        used.add(pick)

    return chosen
