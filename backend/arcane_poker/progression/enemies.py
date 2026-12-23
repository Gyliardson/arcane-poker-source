"""P06-ready 7-node experimental journey graph and strategic enemy specifications."""

from __future__ import annotations

import random
from dataclasses import replace
from typing import List, Optional, Set, Tuple

from arcane_poker.config.balance import ArchetypeId, PowerId as P
from arcane_poker.progression.artifacts import MAX_EQUIPPED_ARTIFACTS
from arcane_poker.progression.models import JourneyEnemySpec, JourneyNode, NodeKind

_ACT1_DUEL_POOL: Tuple[JourneyEnemySpec, ...] = (
    JourneyEnemySpec(
        enemy_id="act1_vigia_das_runas",
        name="Vigia das Runas",
        title="Sentinela de Abertura",
        act=1,
        node_kind=NodeKind.DUEL,
        archetype=ArchetypeId.CALCULISTA,
        grimoire_powers=(P.PRESSAGIO, P.OLHO_ARCANO, P.ESCUDO_ARCANO, P.TRANSMUTACAO, P.ANCORA, P.CATALISADOR),
        scouted_powers=(P.PRESSAGIO, P.ESCUDO_ARCANO),
        artifacts=(),
        flavor="Estuda o topo do baralho e protege suas cartas antes de ajustar o próprio jogo.",
    ),
    JourneyEnemySpec(
        enemy_id="act1_duelista_carmesim",
        name="Duelista da Brasa",
        title="Mago de Cadência",
        act=1,
        node_kind=NodeKind.DUEL,
        archetype=ArchetypeId.ALQUIMISTA,
        grimoire_powers=(P.INVESTIDA_ARCANA, P.TRANSMUTACAO, P.PACTO_ARCANO, P.SILENCIO, P.ESCUDO_ARCANO, P.DESORIENTAR),
        scouted_powers=(P.INVESTIDA_ARCANA, P.SILENCIO),
        artifacts=(),
        flavor="Pressiona o Despertar com trocas rápidas e tenta silenciar respostas defensivas.",
    ),
    JourneyEnemySpec(
        enemy_id="act1_tecelao_silente",
        name="Tecelão Silente",
        title="Guardador de Véus",
        act=1,
        node_kind=NodeKind.DUEL,
        archetype=ArchetypeId.TRAPACEIRO,
        grimoire_powers=(P.CATALISADOR, P.ANCORA, P.MARCA_DO_DESTINO, P.OLHO_ARCANO, P.DISSIPACAO, P.PRESSAGIO),
        scouted_powers=(P.CATALISADOR, P.MARCA_DO_DESTINO),
        artifacts=(),
        flavor="Prepara descontos graduais e marca a mão oponente para colher informação.",
    ),
)

_ACT1_ELITE_POOL: Tuple[JourneyEnemySpec, ...] = (
    JourneyEnemySpec(
        enemy_id="elite_inquisidor_sombrio",
        name="Inquisidor Sombrio",
        title="Elite · Arbitro de Interferência",
        act=1,
        node_kind=NodeKind.ELITE,
        archetype=ArchetypeId.TRAPACEIRO,
        grimoire_powers=(P.DESORIENTAR, P.SILENCIO, P.ESCUDO_ARCANO, P.ESPELHO, P.DISSIPACAO, P.ANCORA),
        scouted_powers=(P.DESORIENTAR, P.SILENCIO),
        artifacts=("selo_do_sabotador",),
        flavor="Porta o Selo do Sabotador para reduzir o custo de suas interferências iniciais.",
    ),
    JourneyEnemySpec(
        enemy_id="elite_oraculo_astral",
        name="Oráculo Astral",
        title="Elite · Lente do Baralho",
        act=1,
        node_kind=NodeKind.ELITE,
        archetype=ArchetypeId.CALCULISTA,
        grimoire_powers=(P.PRESSAGIO, P.ORACULO, P.OLHO_ARCANO, P.TRANSMUTACAO, P.ANCORA, P.ESCOLHA_ARCANA),
        scouted_powers=(P.PRESSAGIO, P.ORACULO),
        artifacts=("lente_astral",),
        flavor="Abre o Despertar lendo o topo do baralho com a Lente Astral e reordena o futuro.",
    ),
    JourneyEnemySpec(
        enemy_id="elite_executor_carmesim",
        name="Executor Carmesim",
        title="Elite · Sangue e Troca",
        act=1,
        node_kind=NodeKind.ELITE,
        archetype=ArchetypeId.ALQUIMISTA,
        grimoire_powers=(P.INVESTIDA_ARCANA, P.TRANSMUTACAO, P.ESCOLHA_ARCANA, P.PACTO_ARCANO, P.ESCUDO_ARCANO, P.REESCREVER_DESTINO),
        scouted_powers=(P.INVESTIDA_ARCANA, P.ESCOLHA_ARCANA),
        artifacts=("pacto_carmesim",),
        flavor="Sacrifica recuperação futura por aberturas explosivas com Pacto Carmesim.",
    ),
)

_ACT2_DUEL_POOL: Tuple[JourneyEnemySpec, ...] = (
    JourneyEnemySpec(
        enemy_id="act2_arconte_dourado",
        name="Arconte Dourado",
        title="Vanguarda da Convergência",
        act=2,
        node_kind=NodeKind.DUEL,
        archetype=ArchetypeId.CALCULISTA,
        grimoire_powers=(P.CATALISADOR, P.REESCREVER_DESTINO, P.ORACULO, P.ANCORA, P.ESCUDO_ARCANO, P.TRANSMUTACAO),
        scouted_powers=(P.CATALISADOR, P.REESCREVER_DESTINO),
        artifacts=("fluxo_residual",),
        flavor="Conserva Arcana entre mãos para alimentar Fluxo Residual e reescrever a mesa.",
    ),
    JourneyEnemySpec(
        enemy_id="act2_mestre_espelhos",
        name="Mestre dos Espelhos",
        title="Reflexo e Contra-Feitiço",
        act=2,
        node_kind=NodeKind.DUEL,
        archetype=ArchetypeId.SENTINELA,
        grimoire_powers=(P.ESPELHO, P.ESCUDO_ARCANO, P.ANCORA, P.ECO_DO_PASSADO, P.DISSIPACAO, P.MARCA_DO_DESTINO),
        scouted_powers=(P.ESPELHO, P.ECO_DO_PASSADO),
        artifacts=("egide_recursiva",),
        flavor="Converte defesas em reação em Arcana extra via Égide Recursiva e copia jogadas.",
    ),
    JourneyEnemySpec(
        enemy_id="act2_arauto_cadinho",
        name="Arauto do Cadinho",
        title="Sequências Arcanas",
        act=2,
        node_kind=NodeKind.DUEL,
        archetype=ArchetypeId.ALQUIMISTA,
        grimoire_powers=(P.PRESSAGIO, P.INVESTIDA_ARCANA, P.TRANSMUTACAO, P.SILENCIO, P.ESCOLHA_ARCANA, P.OLHO_ARCANO),
        scouted_powers=(P.INVESTIDA_ARCANA, P.TRANSMUTACAO),
        artifacts=("cadinho_duplo",),
        flavor="Encadeia múltiplas magias por mão para ativar os bônus do Cadinho Duplo.",
    ),
)

_ACT2_BOSS_POOL: Tuple[JourneyEnemySpec, ...] = (
    JourneyEnemySpec(
        enemy_id="boss_soberano_selado",
        name="Soberano do Véu Selado",
        title="Chefe Final · Mestre da 2+3",
        act=2,
        node_kind=NodeKind.BOSS,
        archetype=ArchetypeId.CALCULISTA,
        grimoire_powers=(P.ORACULO, P.REESCREVER_DESTINO, P.ESCOLHA_ARCANA, P.ESCUDO_ARCANO, P.TRANSPOSICAO_ARCANA, P.ANCORA),
        scouted_powers=(P.ORACULO, P.REESCREVER_DESTINO),
        artifacts=("reservatorio_arcano", "ressonancia_do_destino"),
        flavor="Combina capacidade ampliada com Ressonância do Destino para dominar a Convergência.",
    ),
    JourneyEnemySpec(
        enemy_id="boss_regente_ampulheta",
        name="Regente da Ampulheta",
        title="Chefe Final · Senhor do Tempo",
        act=2,
        node_kind=NodeKind.BOSS,
        archetype=ArchetypeId.SENTINELA,
        grimoire_powers=(P.PRESSAGIO, P.SILENCIO, P.TRANSPOSICAO_ARCANA, P.ECO_DO_PASSADO, P.ANCORA, P.DISSIPACAO),
        scouted_powers=(P.SILENCIO, P.TRANSPOSICAO_ARCANA),
        artifacts=("meditacao_profunda", "ampulheta_da_convergencia"),
        flavor="Lê a própria Carta Selada antecipadamente e acumula reservas com Meditação Profunda.",
    ),
)


_ACT1_BOSS_POOL: Tuple[JourneyEnemySpec, ...] = (
    JourneyEnemySpec(
        enemy_id="boss_guardiao_claustro",
        name="Guardião do Claustro",
        title="Guardião do Ato I · Selo Esmeralda",
        act=1,
        node_kind=NodeKind.BOSS,
        archetype=ArchetypeId.SENTINELA,
        grimoire_powers=(P.ESCUDO_ARCANO, P.ANCORA, P.PRESSAGIO, P.OLHO_ARCANO, P.TRANSMUTACAO, P.SILENCIO),
        scouted_powers=(P.ESCUDO_ARCANO, P.ANCORA),
        artifacts=("egide_recursiva",),
        flavor="Protege os salões de entrada com Égide Recursiva, punindo ofensivas apressadas.",
    ),
    JourneyEnemySpec(
        enemy_id="boss_vigia_esmeralda",
        name="Vigia do Selo Esmeralda",
        title="Guardião do Ato I · Lente Antiga",
        act=1,
        node_kind=NodeKind.BOSS,
        archetype=ArchetypeId.CALCULISTA,
        grimoire_powers=(P.PRESSAGIO, P.CATALISADOR, P.OLHO_ARCANO, P.TRANSMUTACAO, P.ESCOLHA_ARCANA, P.ESCUDO_ARCANO),
        scouted_powers=(P.CATALISADOR, P.PRESSAGIO),
        artifacts=("lente_astral",),
        flavor="Lê o topo do baralho desde o Despertar para alinhar uma mão 2+3 precisa.",
    ),
)

_ACT2_ELITE_POOL: Tuple[JourneyEnemySpec, ...] = (
    JourneyEnemySpec(
        enemy_id="elite_cronomante_ambar",
        name="Cronomante de Âmbar",
        title="Elite · Ecos da Convergência",
        act=2,
        node_kind=NodeKind.ELITE,
        archetype=ArchetypeId.CALCULISTA,
        grimoire_powers=(P.ORACULO, P.PRESSAGIO, P.TRANSMUTACAO, P.ANCORA, P.ECO_DO_PASSADO, P.ESCUDO_ARCANO),
        scouted_powers=(P.ORACULO, P.ECO_DO_PASSADO),
        artifacts=("ampulheta_da_convergencia", "fluxo_residual"),
        flavor="Antecipa sua Carta Selada e recicla cartas descartadas com precisão.",
    ),
    JourneyEnemySpec(
        enemy_id="elite_artifice_cadinho",
        name="Artífice do Cadinho",
        title="Elite · Forja de Pressão",
        act=2,
        node_kind=NodeKind.ELITE,
        archetype=ArchetypeId.ALQUIMISTA,
        grimoire_powers=(P.INVESTIDA_ARCANA, P.CATALISADOR, P.ESCOLHA_ARCANA, P.PACTO_ARCANO, P.SILENCIO, P.TRANSMUTACAO),
        scouted_powers=(P.CATALISADOR, P.ESCOLHA_ARCANA),
        artifacts=("cadinho_duplo", "pacto_carmesim"),
        flavor="Acumula descontos e dispara sequências de manipulação em cada fase.",
    ),
    JourneyEnemySpec(
        enemy_id="elite_juiz_astrolabio",
        name="Juiz do Astrolábio",
        title="Elite · Balança Quebrada",
        act=2,
        node_kind=NodeKind.ELITE,
        archetype=ArchetypeId.TRAPACEIRO,
        grimoire_powers=(P.DESORIENTAR, P.DISSIPACAO, P.SILENCIO, P.MARCA_DO_DESTINO, P.ESPELHO, P.ANCORA),
        scouted_powers=(P.DESORIENTAR, P.DISSIPACAO),
        artifacts=("selo_do_sabotador",),
        flavor="Desfaz proteções da mesa e sabota o ritmo de conjuração do rival.",
    ),
)

_ACT3_DUEL_POOL: Tuple[JourneyEnemySpec, ...] = (
    JourneyEnemySpec(
        enemy_id="act3_espectro_veu",
        name="Espectro do Véu",
        title="Sentinela do Abismo",
        act=3,
        node_kind=NodeKind.DUEL,
        archetype=ArchetypeId.TRAPACEIRO,
        grimoire_powers=(P.MARCA_DO_DESTINO, P.DESORIENTAR, P.SILENCIO, P.ESPELHO, P.OLHO_ARCANO, P.DISSIPACAO),
        scouted_powers=(P.MARCA_DO_DESTINO, P.ESPELHO),
        artifacts=("selo_do_sabotador", "lente_astral"),
        flavor="Lê a mão adversária e devolve cada investida ofensiva com juros.",
    ),
    JourneyEnemySpec(
        enemy_id="act3_alquimista_fenda",
        name="Alquimista da Fenda",
        title="Mestre da Transposição",
        act=3,
        node_kind=NodeKind.DUEL,
        archetype=ArchetypeId.ALQUIMISTA,
        grimoire_powers=(P.TRANSPOSICAO_ARCANA, P.REESCREVER_DESTINO, P.TRANSMUTACAO, P.CATALISADOR, P.ESCUDO_ARCANO, P.PACTO_ARCANO),
        scouted_powers=(P.TRANSPOSICAO_ARCANA, P.REESCREVER_DESTINO),
        artifacts=("ressonancia_do_destino", "cadinho_duplo"),
        flavor="Altera valores comunitários na Ascensão e protege suas próprias peças.",
    ),
    JourneyEnemySpec(
        enemy_id="act3_guarda_ametista",
        name="Guarda de Ametista",
        title="Bastião da Convergência",
        act=3,
        node_kind=NodeKind.DUEL,
        archetype=ArchetypeId.SENTINELA,
        grimoire_powers=(P.ANCORA, P.ESCUDO_ARCANO, P.ECO_DO_PASSADO, P.ORACULO, P.DISSIPACAO, P.PRESSAGIO),
        scouted_powers=(P.ANCORA, P.ORACULO),
        artifacts=("egide_recursiva", "reservatorio_arcano"),
        flavor="Trava a mesa comunitária enquanto constrói mãos sólidas com reservas amplas.",
    ),
)

_ACT3_ELITE_POOL: Tuple[JourneyEnemySpec, ...] = (
    JourneyEnemySpec(
        enemy_id="elite_prelado_vazio",
        name="Prelado do Vazio",
        title="Elite · Ruptura Arcana",
        act=3,
        node_kind=NodeKind.ELITE,
        archetype=ArchetypeId.CALCULISTA,
        grimoire_powers=(P.ORACULO, P.REESCREVER_DESTINO, P.TRANSPOSICAO_ARCANA, P.ESCOLHA_ARCANA, P.ANCORA, P.SILENCIO),
        scouted_powers=(P.ORACULO, P.TRANSPOSICAO_ARCANA),
        artifacts=("reservatorio_arcano", "ressonancia_do_destino"),
        flavor="Domina o topo do baralho e manipula a mesa em dupla cadência.",
    ),
    JourneyEnemySpec(
        enemy_id="elite_dama_cinzas",
        name="Dama das Cinzas",
        title="Elite · Contrajogo Implacável",
        act=3,
        node_kind=NodeKind.ELITE,
        archetype=ArchetypeId.TRAPACEIRO,
        grimoire_powers=(P.SILENCIO, P.DISSIPACAO, P.DESORIENTAR, P.ESPELHO, P.ECO_DO_PASSADO, P.ESCUDO_ARCANO),
        scouted_powers=(P.SILENCIO, P.ESPELHO),
        artifacts=("selo_do_sabotador", "meditacao_profunda"),
        flavor="Neutraliza grimórios dependentes de um único poder e retalia cada magia.",
    ),
    JourneyEnemySpec(
        enemy_id="elite_forjador_selos",
        name="Forjador de Selos",
        title="Elite · Convergência Armada",
        act=3,
        node_kind=NodeKind.ELITE,
        archetype=ArchetypeId.ALQUIMISTA,
        grimoire_powers=(P.INVESTIDA_ARCANA, P.PACTO_ARCANO, P.ESCOLHA_ARCANA, P.REESCREVER_DESTINO, P.ESCUDO_ARCANO, P.CATALISADOR),
        scouted_powers=(P.INVESTIDA_ARCANA, P.REESCREVER_DESTINO),
        artifacts=("pacto_carmesim", "fluxo_residual"),
        flavor="Mantém pressão constante de Arcana e troca cartas privadas até a Convergência.",
    ),
)

_ACT3_BOSS_POOL: Tuple[JourneyEnemySpec, ...] = (
    JourneyEnemySpec(
        enemy_id="boss_arconte_veu_partido",
        name="Arconte do Véu Partido",
        title="Guardião do Ato III · Soberano da Fenda",
        act=3,
        node_kind=NodeKind.BOSS,
        archetype=ArchetypeId.CALCULISTA,
        grimoire_powers=(P.ORACULO, P.TRANSPOSICAO_ARCANA, P.REESCREVER_DESTINO, P.ESCUDO_ARCANO, P.SILENCIO, P.ANCORA),
        scouted_powers=(P.ORACULO, P.TRANSPOSICAO_ARCANA),
        artifacts=("reservatorio_arcano", "ressonancia_do_destino", "ampulheta_da_convergencia"),
        flavor="O regente máximo do Abismo: lê a Carta Selada cedo, transmuta o destino e trava respostas.",
    ),
    JourneyEnemySpec(
        enemy_id="boss_tecela_abismo",
        name="Tecelã do Abismo",
        title="Guardiã do Ato III · Espelho Eterno",
        act=3,
        node_kind=NodeKind.BOSS,
        archetype=ArchetypeId.TRAPACEIRO,
        grimoire_powers=(P.ESPELHO, P.DISSIPACAO, P.DESORIENTAR, P.ECO_DO_PASSADO, P.ESCOLHA_ARCANA, P.ANCORA),
        scouted_powers=(P.ESPELHO, P.ECO_DO_PASSADO),
        artifacts=("meditacao_profunda", "egide_recursiva", "selo_do_sabotador"),
        flavor="Desfaz efeitos do oponente, espelha jogadas ofensivas e recicla reservas sem trégua.",
    ),
)


_OPPONENT_STYLES = {
    "act1_vigia_das_runas": "previsao",
    "act1_duelista_carmesim": "pressao",
    "act1_tecelao_silente": "preparo",
    "elite_inquisidor_sombrio": "sabotagem",
    "elite_oraculo_astral": "previsao",
    "elite_executor_carmesim": "pressao",
    "act2_arconte_dourado": "economia",
    "act2_mestre_espelhos": "defesa",
    "act2_arauto_cadinho": "pressao",
    "elite_cronomante_ambar": "previsao",
    "elite_artifice_cadinho": "preparo",
    "elite_juiz_astrolabio": "sabotagem",
    "act3_espectro_veu": "adaptacao",
    "act3_alquimista_fenda": "manipulacao",
    "act3_guarda_ametista": "defesa",
    "elite_prelado_vazio": "manipulacao",
    "elite_dama_cinzas": "sabotagem",
    "elite_forjador_selos": "economia",
    "boss_guardiao_claustro": "defesa",
    "boss_vigia_esmeralda": "preparo",
    "boss_soberano_selado": "previsao",
    "boss_regente_ampulheta": "economia",
    "boss_arconte_veu_partido": "manipulacao",
    "boss_tecela_abismo": "adaptacao",
}

_DUEL_FORMATIONS = {
    "act1_vigia_das_runas": (P.PRESSAGIO, P.ESCUDO_ARCANO, P.TRANSMUTACAO, P.ORACULO, P.ANCORA, P.OLHO_ARCANO),
    "act1_duelista_carmesim": (P.INVESTIDA_ARCANA, P.TRANSMUTACAO, P.SILENCIO, P.PACTO_ARCANO, P.ESCUDO_ARCANO, P.DESORIENTAR),
    "act1_tecelao_silente": (P.CATALISADOR, P.MARCA_DO_DESTINO, P.DESORIENTAR, P.ESCOLHA_ARCANA, P.ANCORA, P.DISSIPACAO),
    "act2_mestre_espelhos": (P.ESPELHO, P.ESCUDO_ARCANO, P.ECO_DO_PASSADO, P.ESCOLHA_ARCANA, P.ANCORA, P.DISSIPACAO),
}

_ELITE_SPECIALTIES = {
    "elite_inquisidor_sombrio": (P.DESORIENTAR, "desorientar_eficiente",
        "O Selo do Sabotador barateia a abertura. Preserve alternâncias entre cartas privadas e espere a primeira interferência antes de gastar sua defesa."),
    "elite_oraculo_astral": (P.PRESSAGIO, "pressagio_profundo",
        "O Presságio aprofunda a previsão da Lente Astral. Reserve suas decisões de mesa para depois que as cartas previstas forem compradas."),
    "elite_executor_carmesim": (P.INVESTIDA_ARCANA, "investida_fluida",
        "A Investida estende a pressão inicial a duas fases. Se sua abertura for fraca, guarde Arcana para alterar a mesa após a Revelação."),
    "elite_cronomante_ambar": (P.ORACULO, "oraculo_eficiente",
        "Oráculo Eficiente e Fluxo Residual sustentam a previsão. Observe o saldo do rival antes de investir em uma mão disputada."),
    "elite_artifice_cadinho": (P.CATALISADOR, "catalisador_triplo",
        "O Catalisador alimenta uma sequência de trocas. Use a vantagem que suas cartas já mostram e guarde uma resposta para a troca mais decisiva."),
    "elite_juiz_astrolabio": (P.DISSIPACAO, "dissipacao_eficiente",
        "Dissipação rende Arcana e Foco ao remover um efeito rival. Prefira proteções de reação ou invista nos efeitos depois que ele agir."),
    "elite_prelado_vazio": (P.TRANSPOSICAO_ARCANA, "transposicao_maestral",
        "A Transposição pode ser repetida. Prepare uma segunda combinação 2+3 para depender menos de um único naipe."),
    "elite_dama_cinzas": (P.ESPELHO, "espelho_adaptado",
        "Espelho pode reproduzir sua última magia por menos Arcana. Preserve sua jogada mais forte para depois do turno dela."),
    "elite_forjador_selos": (P.INVESTIDA_ARCANA, "investida_focada",
        "A Investida prepara um desconto para a próxima troca. Guarde uma linha de jogo que funcione após o Despertar."),
}

_GUARDIAN_FORMATIONS = {
    "boss_guardiao_claustro": ("bastiao", (P.ESCUDO_ARCANO, P.ANCORA, P.TRANSMUTACAO, P.PRESSAGIO, P.DISSIPACAO, P.SILENCIO)),
    "boss_vigia_esmeralda": ("lente", (P.PRESSAGIO, P.CATALISADOR, P.TRANSMUTACAO, P.ESCOLHA_ARCANA, P.ESCUDO_ARCANO, P.OLHO_ARCANO)),
    "boss_soberano_selado": ("sacrificio", (P.PACTO_ARCANO, P.ORACULO, P.REESCREVER_DESTINO, P.ESCOLHA_ARCANA, P.ANCORA, P.ESCUDO_ARCANO)),
    "boss_regente_ampulheta": ("ampulheta", (P.PRESSAGIO, P.TRANSPOSICAO_ARCANA, P.ECO_DO_PASSADO, P.SILENCIO, P.ANCORA, P.DISSIPACAO)),
    "boss_arconte_veu_partido": ("fenda", (P.ORACULO, P.TRANSPOSICAO_ARCANA, P.REESCREVER_DESTINO, P.ESCUDO_ARCANO, P.SILENCIO, P.ANCORA)),
    "boss_tecela_abismo": ("tear", (P.ESPELHO, P.DISSIPACAO, P.DESORIENTAR, P.ECO_DO_PASSADO, P.ESCOLHA_ARCANA, P.ANCORA)),
}

_CLAUSTRO_ECHO_ARTIFACTS = {
    "act1_vigia_das_runas": "lente_astral",
    "act1_duelista_carmesim": "cadinho_duplo",
    "act1_tecelao_silente": "fluxo_residual",
    "elite_inquisidor_sombrio": "egide_recursiva",
    "elite_oraculo_astral": "ressonancia_do_destino",
    "elite_executor_carmesim": "meditacao_profunda",
    "boss_guardiao_claustro": "reservatorio_arcano",
    "boss_vigia_esmeralda": "cadinho_duplo",
}

def pick_enemy_for_node(
    rng: random.Random,
    *,
    act: int,
    node_kind: NodeKind,
    used_enemy_ids: Optional[Set[str]] = None,
) -> JourneyEnemySpec:
    """Select an appropriate enemy deterministically for any act (unbounded via Eco scaling)."""
    used = used_enemy_ids if used_enemy_ids is not None else set()
    tier = ((max(1, act) - 1) % 3) + 1
    if node_kind == NodeKind.BOSS:
        pool = _ACT1_BOSS_POOL if tier == 1 else (_ACT2_BOSS_POOL if tier == 2 else _ACT3_BOSS_POOL)
    elif node_kind in (NodeKind.ELITE, NodeKind.CHALLENGE):
        pool = _ACT1_ELITE_POOL if tier == 1 else (_ACT2_ELITE_POOL if tier == 2 else _ACT3_ELITE_POOL)
    else:
        pool = _ACT1_DUEL_POOL if tier == 1 else (_ACT2_DUEL_POOL if tier == 2 else _ACT3_DUEL_POOL)

    fresh = [e for e in pool if e.enemy_id not in used]
    chosen = rng.choice(fresh if fresh else pool)
    used.add(chosen.enemy_id)
    chosen = replace(
        chosen,
        strategy=_OPPONENT_STYLES[chosen.enemy_id],
        grimoire_powers=_DUEL_FORMATIONS.get(chosen.enemy_id, chosen.grimoire_powers),
    )
    specialty = _ELITE_SPECIALTIES.get(chosen.enemy_id)
    if specialty is not None:
        power, upgrade, counterplay = specialty
        chosen = replace(chosen, power_upgrades=((power.value, upgrade),), counterplay=counterplay)
    guardian = _GUARDIAN_FORMATIONS.get(chosen.enemy_id)
    if guardian is not None:
        ability, formation = guardian
        title = chosen.title.replace("Chefe Final", "Guardião do Ato II")
        chosen = replace(chosen, title=title, guardian_ability=ability,
                         grimoire_powers=formation, scouted_powers=formation[:3])
    echo_artifact = _CLAUSTRO_ECHO_ARTIFACTS.get(chosen.enemy_id) if act >= 4 else None
    if echo_artifact is not None:
        chosen = replace(chosen, artifacts=(*chosen.artifacts, echo_artifact))

    cycle = ((max(1, act) - 1) // 3) + 1
    if act == chosen.act and node_kind != NodeKind.CHALLENGE and cycle == 1:
        return chosen

    title = chosen.title
    if node_kind == NodeKind.CHALLENGE:
        title = f"Desafio Opcional · {chosen.name}"
    elif cycle > 1:
        title = f"{chosen.title} · Eco {cycle}"

    return replace(
        chosen,
        title=title,
        act=act,
        node_kind=node_kind,
    )


_ECHO_SPECIALTIES = {
    P.INVESTIDA_ARCANA: "investida_focada", P.ORACULO: "oraculo_eficiente",
    P.REESCREVER_DESTINO: "reescrita_ancorada", P.TRANSMUTACAO: "transmutacao_precisa",
    P.ESCOLHA_ARCANA: "escolha_clarividente", P.DESORIENTAR: "desorientar_eficiente",
    P.SILENCIO: "silencio_preciso", P.PACTO_ARCANO: "pacto_amplo",
}

_ECHO_RELICS = (
    ("lente_astral", {P.PRESSAGIO, P.ORACULO, P.OLHO_ARCANO},
     {P.TRANSMUTACAO, P.REESCREVER_DESTINO, P.ESCOLHA_ARCANA}),
    ("egide_recursiva", {P.ANCORA, P.ESCUDO_ARCANO},
     {P.TRANSMUTACAO, P.SILENCIO, P.ECO_DO_PASSADO}),
    ("selo_do_sabotador", {P.SILENCIO, P.DESORIENTAR}, {P.DISSIPACAO, P.MARCA_DO_DESTINO, P.ESPELHO}),
    ("grimorio_fluido", {P.ESPELHO, P.DISSIPACAO, P.ECO_DO_PASSADO}, {P.ANCORA, P.ESCUDO_ARCANO, P.OLHO_ARCANO}),
)


def specialize_echo(enemy: JourneyEnemySpec, variation: int) -> JourneyEnemySpec:
    """Vary the adaptable slot, specialization, and compatible relic in later cycles."""
    if enemy.act < 4:
        return enemy
    formation = list(enemy.grimoire_powers)
    swaps = [index for index in (4, 5) if formation[index] not in enemy.scouted_powers]
    if formation[3] not in enemy.scouted_powers and swaps and variation % 3:
        swap = swaps[(variation - 1) % len(swaps)]
        formation[3], formation[swap] = formation[swap], formation[3]
    upgrades = dict(enemy.power_upgrades)
    eligible = [power for power in formation[:4]
                if power in enemy.scouted_powers and power in _ECHO_SPECIALTIES and power.value not in upgrades]
    if eligible and enemy.act >= 7 and (enemy.node_kind != NodeKind.DUEL or enemy.act >= 10):
        power = eligible[variation % len(eligible)]
        upgrades[power.value] = _ECHO_SPECIALTIES[power]
    relics = enemy.artifacts
    if (enemy.act >= 12 and enemy.node_kind in {NodeKind.ELITE, NodeKind.BOSS, NodeKind.CHALLENGE}
            and len(relics) < MAX_EQUIPPED_ARTIFACTS):
        active = set(formation[:4])
        compatible = [artifact for artifact, setup, payoff in _ECHO_RELICS
                      if artifact not in relics and active & setup and active & payoff]
        if compatible:
            relics = (*relics, compatible[variation % len(compatible)])
    return replace(enemy, grimoire_powers=tuple(formation), power_upgrades=tuple(upgrades.items()), artifacts=relics)


def build_journey_nodes(seed: int) -> List[JourneyNode]:
    """Build the 7-node P06-compatible progression graph for a single journey run."""
    rng = random.Random(seed ^ 0x5EED42)
    duel1 = rng.choice(_ACT1_DUEL_POOL)
    elite1 = rng.choice(_ACT1_ELITE_POOL)
    duel2 = rng.choice(_ACT2_DUEL_POOL)
    boss = rng.choice(_ACT2_BOSS_POOL)

    return [
        JourneyNode(
            node_id="act1_duel",
            index=0,
            act=1,
            kind=NodeKind.DUEL,
            title="Ato I · Confronto",
            subtitle=duel1.name,
            enemy=duel1,
            next_node_ids=("act1_merchant",),
        ),
        JourneyNode(
            node_id="act1_merchant",
            index=1,
            act=1,
            kind=NodeKind.MERCHANT,
            title="Empório Arcano",
            subtitle="Trocas e Aprimoramentos",
            enemy=None,
            next_node_ids=("act1_elite",),
        ),
        JourneyNode(
            node_id="act1_elite",
            index=2,
            act=1,
            kind=NodeKind.ELITE,
            title="Ato I · Elite",
            subtitle=elite1.name,
            enemy=elite1,
            next_node_ids=("interlude_sanctuary",),
        ),
        JourneyNode(
            node_id="interlude_sanctuary",
            index=3,
            act=1,
            kind=NodeKind.SANCTUARY,
            title="Santuário",
            subtitle="Travessia para o Ato II",
            enemy=None,
            next_node_ids=("act2_duel",),
        ),
        JourneyNode(
            node_id="act2_duel",
            index=4,
            act=2,
            kind=NodeKind.DUEL,
            title="Ato II · Confronto",
            subtitle=duel2.name,
            enemy=duel2,
            next_node_ids=("act2_merchant",),
        ),
        JourneyNode(
            node_id="act2_merchant",
            index=5,
            act=2,
            kind=NodeKind.MERCHANT,
            title="Empório Final",
            subtitle="Último Preparo",
            enemy=None,
            next_node_ids=("act2_boss",),
        ),
        JourneyNode(
            node_id="act2_boss",
            index=6,
            act=2,
            kind=NodeKind.BOSS,
            title="Soberano Final",
            subtitle=boss.name,
            enemy=boss,
            next_node_ids=(),
        ),
    ]
