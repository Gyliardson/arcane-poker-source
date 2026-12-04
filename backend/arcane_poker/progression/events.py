"""Rich strategic Event Catalog, Sanctuary, Preparation Altar & Chronicle Archive events (Goal 03)."""

from __future__ import annotations

import random
from dataclasses import dataclass
from typing import Dict, List, Optional, Sequence, Tuple

from arcane_poker.player_text import PlayerText
from arcane_poker.config.balance import PowerId
from arcane_poker.lab.power_catalog import GRIMOIRE_CONDITION, power_ids, power_spec
from arcane_poker.progression.artifacts import ARTIFACT_CATALOG, ORDERED_ARTIFACT_IDS
from arcane_poker.progression.inventory import (
    add_artifact,
    add_power_to_collection,
    apply_build_upgrade,
    apply_power_upgrade,
    power_sell_refund,
    sell_power,
)
from arcane_poker.progression.map_models import ActMapState
from arcane_poker.progression.models import MAX_COLLECTION_SIZE, RunBuildState
from arcane_poker.progression.starter import CAPSTONE_POWERS
from arcane_poker.progression.upgrades import (
    BUILD_UPGRADE_CATALOG,
    ORDERED_BUILD_UPGRADE_IDS,
    get_power_upgrade_options,
)

_PAWN_BONUS = 25
_PAWN_FREE_REROLLS = 1
_BLOOD_BRIDGE_FALLBACK = 50


@dataclass(frozen=True)
class EventSpec:
    event_id: str
    title: str
    subtitle: str
    motif: str
    reward_hint: str
    description: str


EVENT_SPECS: Dict[str, EventSpec] = {
    "espelho_cartografico": EventSpec(
        event_id="espelho_cartografico",
        title="Espelho Cartográfico",
        subtitle="Clarividência de Rota",
        motif="mirror",
        reward_hint="Revelar Mapa, Atalho ou Fragmentos",
        description="Um espelho de mercúrio reflete os salões adiante, revelando nós velados ou dobrando um atalho arcano.",
    ),
    "balanca_do_escriba": EventSpec(
        event_id="balanca_do_escriba",
        title="Balança do Escriba",
        subtitle="Troca de Recursos",
        motif="scales",
        reward_hint="Refinar Poder ou Converter Reserva",
        description="Pratos de latão pesam poder contra liquidez: refine um feitiço agora ou converta reservas em Fragmentos.",
    ),
    "pacto_das_cinzas": EventSpec(
        event_id="pacto_das_cinzas",
        title="Pacto das Cinzas",
        subtitle="Contrato e Contrapartida",
        motif="ashes",
        reward_hint="Relíquia ou Capacidade por Risco",
        description="As brasas oferecem força imediata em troca de vitalidade ou vantagem tática concedida ao próximo rival.",
    ),
    "camara_do_oraculo_cego": EventSpec(
        event_id="camara_do_oraculo_cego",
        title="Câmara do Oráculo Cego",
        subtitle="Informação & Aposta",
        motif="oracle",
        reward_hint="Reconhecimento, Recompensa Condicional ou Sorte",
        description="Três selos cegos guardam o futuro do próximo duelo: estude o rival, jure vitória ou confie no acaso.",
    ),
    "forja_clandestina": EventSpec(
        event_id="forja_clandestina",
        title="Forja Clandestina",
        subtitle="Especialização de Grimório",
        motif="forge",
        reward_hint="Aprimoramento Pago ou Sob Pressão",
        description="Um artífice exilado tempera feitiços longe dos guardiões, aceitando Fragmentos ou ruído arcano.",
    ),
    "reliquia_soterrada": EventSpec(
        event_id="reliquia_soterrada",
        title="Relíquia Soterrada",
        subtitle="Descoberta de Artefato",
        motif="reliquary",
        reward_hint="Artefato Passivo Seguro ou Sacrifício",
        description="Sob cinzas cristalizadas repousa um artefato antigo protegido por um selo de sangue.",
    ),
    "taverna_dos_blefes": EventSpec(
        event_id="taverna_dos_blefes",
        title="Taverna dos Blefes",
        subtitle="Contrato de Risco",
        motif="tavern",
        reward_hint="Bônus de Vitória ou Revelar Mistérios",
        description="Cartomantes errantes apostam na sua próxima vitória e vendem rumores sobre as névoas do mapa.",
    ),
    "encruzilhada_do_veu": EventSpec(
        event_id="encruzilhada_do_veu",
        title="Encruzilhada do Véu",
        subtitle="Alteração de Caminho",
        motif="rift",
        reward_hint="Abrir Ponte para Toda a Camada Seguinte",
        description="Fendas entre corredores permitem traçar caminhos proibidos até qualquer câmara da camada seguinte.",
    ),
    "mercador_errante": EventSpec(
        event_id="mercador_errante",
        title="Colecionador Errante",
        subtitle="Permuta de Relíquias",
        motif="collector",
        reward_hint="Trocar Artefato ou Adquirir Capstone",
        description="Um colecionador mascarado busca peças raras e oferece permutas que o Empório comum jamais faria.",
    ),
    "vigilia_do_guardiao": EventSpec(
        event_id="vigilia_do_guardiao",
        title="Vigília do Guardião",
        subtitle="Preparo Final",
        motif="vigil",
        reward_hint="Reconhecimento do Chefe, Cura ou Forja",
        description="Na antecâmara do Guardião do Ato, vestígios revelam suas táticas antes do confronto decisivo.",
    ),
}

ARCHIVE_EVENT_SPEC = EventSpec(
    event_id="arquivo_dos_selos",
    title="Arquivo dos Selos",
    subtitle="Crônica I · Memória do Véu",
    motif="oracle",
    reward_hint="Conhecimento do Mapa, Relíquia ou Reserva",
    description=(
        "Nos pergaminhos do Claustro está escrito por que os duelos existem: cada selo partido "
        "reorganiza as câmaras do Véu, e apenas o domínio do 2+3 impede que a rota se feche."
    ),
)


def _choice(
    choice_id: str,
    title: str,
    subtitle: str,
    detail: str,
    *,
    gain_summary: str,
    risk_summary: str,
    risk_level: str,
    enabled: bool = True,
    disabled_reason: Optional[str] = None,
    payload: Optional[Dict[str, object]] = None,
) -> dict:
    return {
        "choice_id": choice_id,
        "title": title,
        "subtitle": subtitle,
        "detail": detail,
        "gain_summary": gain_summary,
        "risk_summary": risk_summary,
        "risk_level": risk_level,
        "enabled": enabled,
        "disabled_reason": disabled_reason,
        "payload": dict(payload or {}),
    }


def _pick_unowned_artifact(build: RunBuildState, rng: random.Random) -> Optional[str]:
    pool = [aid for aid in ORDERED_ARTIFACT_IDS if aid not in build.owned_artifacts]
    return rng.choice(pool) if pool else None


def _pick_unowned_power(build: RunBuildState, rng: random.Random, *, prefer_capstone: bool = False) -> Optional[PowerId]:
    if len(build.inventory.collection) >= MAX_COLLECTION_SIZE:
        return None
    owned = set(build.inventory.collection)
    pool = [p for p in power_ids(GRIMOIRE_CONDITION) if p not in owned]
    if prefer_capstone:
        caps = [p for p in pool if p in CAPSTONE_POWERS]
        if caps:
            pool = caps
    return rng.choice(pool) if pool else None


def _pick_power_upgrade(build: RunBuildState, rng: random.Random) -> Optional[Tuple[PowerId, object]]:
    pool = [p for p in [*build.inventory.grimoire, *build.inventory.vault_powers] if p.value not in build.power_upgrades]
    if not pool:
        return None
    target = rng.choice(pool)
    opts = get_power_upgrade_options(target.value)
    return (target, rng.choice(opts))


def _pick_build_upgrade(build: RunBuildState, rng: random.Random) -> Optional[str]:
    pool = [bid for bid in ORDERED_BUILD_UPGRADE_IDS if bid not in build.build_upgrades]
    return rng.choice(pool) if pool else None


def generate_catalog_event(
    event_id: str,
    build: RunBuildState,
    *,
    rng: random.Random,
    lives: int,
    max_lives: int,
    node_id: str,
    act_map: Optional[ActMapState] = None,
) -> dict:
    """Build a deterministic, contextualized event screen for any Goal 03 event ID."""
    if event_id == "arquivo_dos_selos":
        spec = ARCHIVE_EVENT_SPEC
        art = _pick_unowned_artifact(build, rng)
        art_spec = ARTIFACT_CATALOG[art] if art else None
        choices = [
            _choice(
                "estudar_mapas",
                "Decifrar Cartas do Claustro",
                "Conhecimento & Reconhecimento",
                "Revela todos os nós ocultos do Ato e concede +2 poderes reconhecidos no próximo duelo.",
                gain_summary="Revela mapa completo + 2 reconh.",
                risk_summary="Nenhum custo em recursos",
                risk_level="seguro",
                payload={"kind": "reveal_and_scout", "scout": 2, "fragments": 10},
            ),
            _choice(
                "reclamar_selo_antigo",
                f"Reivindicar {art_spec.name}" if art_spec else "Extrair Essência do Selo",
                "Investimento em Relíquia" if art_spec else "Reserva Arcana",
                (
                    f"Pague 20 Fragmentos para incorporar {art_spec.name}: {art_spec.summary}"
                    if art_spec
                    else "Receba +35 Fragmentos Arcanos."
                ),
                gain_summary=art_spec.name if art_spec else "+35 Fragmentos",
                risk_summary="Custa 20 Fragmentos" if art_spec else "Sem custo",
                risk_level="custo" if art_spec else "seguro",
                enabled=(build.fragments >= 20) if art_spec else True,
                disabled_reason="Exige 20 Fragmentos Arcanos." if (art_spec and build.fragments < 20) else None,
                payload={"kind": "buy_artifact", "artifact_id": art, "cost": 20} if art_spec else {"kind": "fragments", "fragments": 35},
            ),
            _choice(
                "provisoes_do_arquivo",
                "Colher Provisões de Viagem",
                "Economia Segura",
                "Receba +25 Fragmentos Arcanos e +1 Reroll Gratuito para futuras recompensas ou lojas.",
                gain_summary="+25 Fragmentos + 1 Reroll Grátis",
                risk_summary="Sem risco",
                risk_level="seguro",
                payload={"kind": "fragments_reroll", "fragments": 25, "free_rerolls": 1},
            ),
        ]
    elif event_id == "espelho_cartografico":
        spec = EVENT_SPECS[event_id]
        shortcut_target = _find_shortcut_target(act_map, node_id)
        choices = [
            _choice(
                "mirar_nevoas",
                "Fitar o Horizonte do Ato",
                "Conhecimento Total",
                "Pague 15 Fragmentos para revelar todos os nós ocultos (incluindo Mistérios e dossiês) e ganhar +1 Reconhecimento.",
                gain_summary="Revela mapa completo + 1 reconh.",
                risk_summary="Custa 15 Fragmentos",
                risk_level="custo",
                enabled=build.fragments >= 15,
                disabled_reason="Exige 15 Fragmentos Arcanos." if build.fragments < 15 else None,
                payload={"kind": "reveal_and_scout", "cost": 15, "scout": 1},
            ),
            _choice(
                "dobrar_atalho",
                "Dobrar Atalho no Espelho",
                "Alteração de Rota (-1 Vida)",
                (
                    "Sacrifique 1 Vida para abrir um atalho direto até o Santuário ou camada avançada e ganhar +25 Fragmentos."
                    if shortcut_target
                    else "Sacrifique 1 Vida para revelar todo o mapa e ganhar +50 Fragmentos."
                ),
                gain_summary=("Atalho direto + 25 Fragmentos" if shortcut_target else "Mapa completo + 50 Frag."),
                risk_summary="Sacrifica 1 Vida",
                risk_level="risco",
                enabled=lives >= 2,
                disabled_reason="Exige ao menos 2 Vidas para não encerrar a expedição." if lives < 2 else None,
                payload={
                    "kind": "blood_shortcut",
                    "life_cost": 1,
                    "fragments": 25 if shortcut_target else 50,
                    "target_node_id": shortcut_target,
                },
            ),
            _choice(
                "recolher_lascas",
                "Recolher Lascas da Moldura",
                "Ganho Seguro",
                "Ignore o reflexo e colete +20 Fragmentos Arcanos.",
                gain_summary="+20 Fragmentos",
                risk_summary="Sem custo",
                risk_level="seguro",
                payload={"kind": "fragments", "fragments": 20},
            ),
        ]
    elif event_id == "balanca_do_escriba":
        spec = EVENT_SPECS[event_id]
        upg = _pick_power_upgrade(build, rng)
        sellable_vault = list(build.inventory.vault_powers)
        can_pawn = len(build.inventory.collection) > 6 and bool(sellable_vault)
        pawn_pid = sellable_vault[0] if sellable_vault else None
        pawn_name = power_spec(pawn_pid, GRIMOIRE_CONDITION).name if pawn_pid else ""
        pawn_fragments = power_sell_refund(build, pawn_pid) + _PAWN_BONUS if pawn_pid else 0
        choices = [
            _choice(
                "temperar_escrita",
                f"Caligrafia Arcana: {upg[1].name}" if upg else "Manuscrito de Reserva",
                f"Aprimorar {power_spec(upg[0], GRIMOIRE_CONDITION).name}" if upg else "Capacidade",
                (
                    f"Pague 25 Fragmentos para aplicar {upg[1].name}: {upg[1].summary}"
                    if upg
                    else "Pague 25 Fragmentos para ganhar +2 Rerolls Gratuitos."
                ),
                gain_summary=upg[1].name if upg else "+2 Rerolls Grátis",
                risk_summary="Custa 25 Fragmentos",
                risk_level="custo",
                enabled=build.fragments >= 25,
                disabled_reason="Exige 25 Fragmentos Arcanos." if build.fragments < 25 else None,
                payload=(
                    {"kind": "buy_power_upgrade", "power_id": upg[0].value, "upgrade_id": upg[1].upgrade_id, "cost": 25}
                    if upg
                    else {"kind": "buy_rerolls", "cost": 25, "free_rerolls": 2}
                ),
            ),
            _choice(
                "empenhar_feiticaria",
                f"Liquidar {pawn_name}" if can_pawn else "Penhor Indisponível",
                "Liquidez Imediata",
                (
                    f"Entregue {pawn_name} da reserva por +{pawn_fragments} Fragmentos e +{_PAWN_FREE_REROLLS} Reroll Gratuito."
                    if can_pawn
                    else "Requer ao menos 1 poder extra na reserva além dos 6 espaços do grimório."
                ),
                gain_summary=f"+{pawn_fragments} Fragmentos + {_PAWN_FREE_REROLLS} Reroll Grátis" if can_pawn else "Indisponível",
                risk_summary=f"Remove {pawn_name} da coleção" if can_pawn else "Coleção no mínimo (6)",
                risk_level="custo",
                enabled=can_pawn,
                disabled_reason="Sua coleção possui apenas os 6 poderes mínimos do grimório." if not can_pawn else None,
                payload={"kind": "pawn_power", "power_id": pawn_pid.value if pawn_pid else "", "bonus": _PAWN_BONUS},
            ),
            _choice(
                "copiar_selo_branco",
                "Arquivar Rascunhos",
                "Flexibilidade",
                "Receba +1 Reroll Gratuito e +10 Fragmentos Arcanos.",
                gain_summary="+1 Reroll Grátis + 10 Fragmentos",
                risk_summary="Sem custo",
                risk_level="seguro",
                payload={"kind": "fragments_reroll", "fragments": 10, "free_rerolls": 1},
            ),
        ]
    elif event_id == "pacto_das_cinzas":
        spec = EVENT_SPECS[event_id]
        art = _pick_unowned_artifact(build, rng)
        b_upg = _pick_build_upgrade(build, rng)
        art_spec = ARTIFACT_CATALOG[art] if art else None
        b_spec = BUILD_UPGRADE_CATALOG[b_upg] if b_upg else None
        choices = [
            _choice(
                "pacto_de_sangue",
                f"Selo de Sangue: {art_spec.name}" if art_spec else "Brasa da Abundância",
                "Sacrifício de Vitalidade",
                (
                    f"Sacrifique 1 Vida para obter {art_spec.name} ({art_spec.summary}) e +25 Fragmentos."
                    if art_spec
                    else "Sacrifique 1 Vida para receber +65 Fragmentos Arcanos."
                ),
                gain_summary=(f"{art_spec.name} + 25 Frag." if art_spec else "+65 Fragmentos"),
                risk_summary="Sacrifica 1 Vida",
                risk_level="risco",
                enabled=lives >= 2,
                disabled_reason="Exige ao menos 2 Vidas para sobreviver ao pacto." if lives < 2 else None,
                payload=(
                    {"kind": "blood_artifact", "artifact_id": art, "life_cost": 1, "fragments": 25}
                    if art_spec
                    else {"kind": "blood_fragments", "life_cost": 1, "fragments": 65}
                ),
            ),
            _choice(
                "pacto_de_pressao",
                f"Juramento Árduo: {b_spec.name}" if b_spec else "Juramento de Lucro",
                "Contrapartida no Próximo Duelo",
                (
                    f"Receba {b_spec.name} ({b_spec.summary}), mas o próximo rival começa a Mão 1 com +1 Foco Arcano."
                    if b_spec
                    else "Receba +50 Fragmentos agora, mas o próximo rival começa a Mão 1 com +1 Foco."
                ),
                gain_summary=b_spec.name if b_spec else "+50 Fragmentos",
                risk_summary="Próximo rival ganha +1 Foco na Mão 1",
                risk_level="risco",
                payload=(
                    {"kind": "pressured_build_upgrade", "upgrade_id": b_upg, "rival_focus": 1}
                    if b_spec
                    else {"kind": "pressured_fragments", "fragments": 50, "rival_focus": 1}
                ),
            ),
            _choice(
                "extinguir_brasas",
                "Apagar as Cinzas",
                "Prudência",
                "Restaura +1 Vida se estiver ferido, ou concede +20 Fragmentos se estiver com vitalidade cheia.",
                gain_summary="+1 Vida" if lives < max_lives else "+20 Fragmentos",
                risk_summary="Sem contrapartida",
                risk_level="seguro",
                payload={"kind": "heal_or_fragments", "heal": 1, "fallback_fragments": 20},
            ),
        ]
    elif event_id == "camara_do_oraculo_cego":
        spec = EVENT_SPECS[event_id]
        gamble_win = rng.random() < 0.60
        rare_p = _pick_unowned_power(build, rng, prefer_capstone=True)
        rare_name = power_spec(rare_p, GRIMOIRE_CONDITION).name if rare_p else None
        choices = [
            _choice(
                "contrato_profecia",
                "Jurar Vitória Sobre o Próximo Rival",
                "Recompensa Condicional",
                "Pague 20 Fragmentos para revelar +3 poderes do próximo rival e firmar recompensa condicional: vencer o próximo duelo paga +55 Fragmentos.",
                gain_summary="+3 Reconhecimento + Bônus de 55 Frag. ao vencer",
                risk_summary="Custa 20 Frag. agora (sem retorno se perder)",
                risk_level="risco",
                enabled=build.fragments >= 20,
                disabled_reason="Exige 20 Fragmentos Arcanos." if build.fragments < 20 else None,
                payload={"kind": "bounty_scout", "cost": 20, "scout": 3, "bounty_fragments": 55},
            ),
            _choice(
                "roleta_cega",
                "Consultar o Selo Velado",
                "Desfecho Incerto",
                "Arrisque a leitura do Oráculo: pode revelar um poder raro +15 Fragmentos, ou conceder +10 Fragmentos enquanto o próximo rival ganha +1 Foco na Mão 1.",
                gain_summary="Possível poder avançado + Fragmentos",
                risk_summary="Pode fortalecer o próximo rival (+1 Foco)",
                risk_level="misterio",
                payload={
                    "kind": "mystery_oracle",
                    "won": gamble_win,
                    "power_id": rare_p.value if rare_p else None,
                    "power_name": rare_name,
                },
            ),
            _choice(
                "meditar_silencio",
                "Apenas Ouvir o Silêncio",
                "Preparo Calmo",
                "Receba +1 Reconhecimento para o próximo duelo e +15 Fragmentos.",
                gain_summary="+1 Reconhecimento + 15 Fragmentos",
                risk_summary="Sem risco",
                risk_level="seguro",
                payload={"kind": "reveal_and_scout", "cost": 0, "scout": 1, "fragments": 15, "reveal_all": False},
            ),
        ]
    elif event_id == "forja_clandestina":
        spec = EVENT_SPECS[event_id]
        upg = _pick_power_upgrade(build, rng)
        choices = [
            _choice(
                "forja_paga",
                f"Forja de Precisão: {upg[1].name}" if upg else "Calibração Paga",
                f"Aprimoramento · {power_spec(upg[0], GRIMOIRE_CONDITION).name}" if upg else "Rerolls",
                (
                    f"Pague 30 Fragmentos para aplicar {upg[1].name} ({upg[1].summary})."
                    if upg
                    else "Pague 25 Fragmentos para ganhar +2 Rerolls Gratuitos."
                ),
                gain_summary=upg[1].name if upg else "+2 Rerolls Grátis",
                risk_summary="Custa 30 Fragmentos" if upg else "Custa 25 Fragmentos",
                risk_level="custo",
                enabled=build.fragments >= (30 if upg else 25),
                disabled_reason="Fragmentos insuficientes para a forja." if build.fragments < (30 if upg else 25) else None,
                payload=(
                    {"kind": "buy_power_upgrade", "power_id": upg[0].value, "upgrade_id": upg[1].upgrade_id, "cost": 30}
                    if upg
                    else {"kind": "buy_rerolls", "cost": 25, "free_rerolls": 2}
                ),
            ),
            _choice(
                "forja_ruidosa",
                f"Forja Gratuita: {upg[1].name}" if upg else "Chama Improvisada",
                "Sem Custo Monetário · Atrai Atenção",
                (
                    f"Aplique {upg[1].name} sem gastar Fragmentos, mas o estrondo alerta o próximo rival (+1 Foco na Mão 1)."
                    if upg
                    else "Ganhe +35 Fragmentos sem pagar, mas o próximo rival começa com +1 Foco."
                ),
                gain_summary=f"{upg[1].name} grátis" if upg else "+35 Fragmentos grátis",
                risk_summary="Próximo rival inicia com +1 Foco na Mão 1",
                risk_level="risco",
                payload=(
                    {"kind": "pressured_power_upgrade", "power_id": upg[0].value, "upgrade_id": upg[1].upgrade_id, "rival_focus": 1}
                    if upg
                    else {"kind": "pressured_fragments", "fragments": 35, "rival_focus": 1}
                ),
            ),
            _choice(
                "vender_ferramentas",
                "Vender Sucata Arcana",
                "Lucro Limpo",
                "Receba +25 Fragmentos Arcanos sem atrair atenção.",
                gain_summary="+25 Fragmentos",
                risk_summary="Sem risco",
                risk_level="seguro",
                payload={"kind": "fragments", "fragments": 25},
            ),
        ]
    elif event_id == "reliquia_soterrada":
        spec = EVENT_SPECS[event_id]
        art = _pick_unowned_artifact(build, rng)
        art_spec = ARTIFACT_CATALOG[art] if art else None
        choices = [
            _choice(
                "escavar_com_cautela",
                f"Desenterrar {art_spec.name}" if art_spec else "Abrir Cofre Soterrado",
                "Escavação Metódica",
                (
                    f"Pague 25 Fragmentos em ferramentas para extrair {art_spec.name}: {art_spec.summary}"
                    if art_spec
                    else "Receba +35 Fragmentos Arcanos."
                ),
                gain_summary=art_spec.name if art_spec else "+35 Fragmentos",
                risk_summary="Custa 25 Fragmentos" if art_spec else "Sem risco",
                risk_level="custo" if art_spec else "seguro",
                enabled=(build.fragments >= 25) if art_spec else True,
                disabled_reason="Exige 25 Fragmentos Arcanos." if (art_spec and build.fragments < 25) else None,
                payload={"kind": "buy_artifact", "artifact_id": art, "cost": 25} if art_spec else {"kind": "fragments", "fragments": 35},
            ),
            _choice(
                "quebrar_lacre_sangue",
                f"Quebrar Lacre: {art_spec.name} + Bônus" if art_spec else "Selo de Sangue",
                "Sacrifício Voluntário (-1 Vida)",
                (
                    f"Sacrifique 1 Vida para obter {art_spec.name}, +35 Fragmentos e +1 Reroll Gratuito."
                    if art_spec
                    else "Sacrifique 1 Vida para receber +70 Fragmentos e +1 Reroll Gratuito."
                ),
                gain_summary=(f"{art_spec.name} + 35 Frag. + 1 Reroll" if art_spec else "+70 Frag. + 1 Reroll"),
                risk_summary="Sacrifica 1 Vida",
                risk_level="risco",
                enabled=lives >= 2,
                disabled_reason="Exige ao menos 2 Vidas." if lives < 2 else None,
                payload=(
                    {"kind": "blood_artifact", "artifact_id": art, "life_cost": 1, "fragments": 35, "free_rerolls": 1}
                    if art_spec
                    else {"kind": "blood_fragments", "life_cost": 1, "fragments": 70, "free_rerolls": 1}
                ),
            ),
            _choice(
                "marcar_ruina",
                "Registrar no Diário",
                "Ganho Moderado",
                "Receba +20 Fragmentos e revele todos os nós do mapa.",
                gain_summary="+20 Fragmentos + Mapa Revelado",
                risk_summary="Sem custo",
                risk_level="seguro",
                payload={"kind": "reveal_and_scout", "cost": 0, "scout": 0, "fragments": 20},
            ),
        ]
    elif event_id == "taverna_dos_blefes":
        spec = EVENT_SPECS[event_id]
        choices = [
            _choice(
                "apostar_vitoria",
                "Juramento da Próxima Vitória",
                "Contrato Condicional",
                "Firme um blefe sem depósito prévio: se vencer o próximo duelo ganha +50 Fragmentos e +1 Reroll; se perder, paga 20 Fragmentos de multa.",
                gain_summary="+50 Fragmentos + 1 Reroll se vencer",
                risk_summary="-20 Fragmentos se perder o próximo duelo",
                risk_level="risco",
                payload={"kind": "conditional_wager", "win_fragments": 50, "win_rerolls": 1, "loss_penalty": 20},
            ),
            _choice(
                "comprar_rumores",
                "Comprar Rumores de Cartógrafos",
                "Informação Estratégica",
                "Pague 15 Fragmentos para revelar todos os nós de Mistério/combate do mapa e ganhar +2 Reconhecimento.",
                gain_summary="Revela mapa completo + 2 reconh.",
                risk_summary="Custa 15 Fragmentos",
                risk_level="custo",
                enabled=build.fragments >= 15,
                disabled_reason="Exige 15 Fragmentos Arcanos." if build.fragments < 15 else None,
                payload={"kind": "reveal_and_scout", "cost": 15, "scout": 2},
            ),
            _choice(
                "coletar_fichas",
                "Recolher Sobras da Mesa",
                "Lucro Rápido",
                "Receba +20 Fragmentos Arcanos sem compromissos.",
                gain_summary="+20 Fragmentos",
                risk_summary="Sem risco",
                risk_level="seguro",
                payload={"kind": "fragments", "fragments": 20},
            ),
        ]
    elif event_id == "encruzilhada_do_veu":
        spec = EVENT_SPECS[event_id]
        next_layer_targets = _find_next_layer_nodes(act_map, node_id)
        rare_p = _pick_unowned_power(build, rng, prefer_capstone=True)
        rare_name = power_spec(rare_p, GRIMOIRE_CONDITION).name if rare_p else None
        choices = [
            _choice(
                "ponte_eterea",
                "Abrir Ponte para Toda a Camada Seguinte",
                "Alteração de Caminhos",
                "Pague 20 Fragmentos para conectar este ponto a TODOS os nós da próxima camada e revelá-los no mapa.",
                gain_summary=f"Libera {len(next_layer_targets)} caminhos à frente + Visão",
                risk_summary="Custa 20 Fragmentos",
                risk_level="custo",
                enabled=build.fragments >= 20,
                disabled_reason="Exige 20 Fragmentos Arcanos." if build.fragments < 20 else None,
                payload={"kind": "open_layer_bridge", "cost": 20, "targets": next_layer_targets},
            ),
            _choice(
                "atravessar_fenda",
                f"Fenda Profunda: {rare_name}" if rare_name else "Fenda de Energia",
                "Sacrifício e Poder (-1 Vida)",
                (
                    f"Sacrifique 1 Vida para abrir a ponte para toda a camada seguinte e adquirir {rare_name}."
                    if rare_name
                    else f"Sacrifique 1 Vida para abrir a ponte e ganhar +{_BLOOD_BRIDGE_FALLBACK} Fragmentos."
                ),
                gain_summary=(f"Ponte + {rare_name}" if rare_name else f"Ponte + {_BLOOD_BRIDGE_FALLBACK} Fragmentos"),
                risk_summary="Sacrifica 1 Vida",
                risk_level="risco",
                enabled=lives >= 2,
                disabled_reason="Exige ao menos 2 Vidas." if lives < 2 else None,
                payload={
                    "kind": "blood_bridge",
                    "life_cost": 1,
                    "targets": next_layer_targets,
                    "power_id": rare_p.value if rare_p else None,
                },
            ),
            _choice(
                "seguir_trilha",
                "Estabilizar a Trilha Atual",
                "Reserva Segura",
                "Receba +25 Fragmentos e +1 Reroll Gratuito.",
                gain_summary="+25 Fragmentos + 1 Reroll Grátis",
                risk_summary="Sem custo",
                risk_level="seguro",
                payload={"kind": "fragments_reroll", "fragments": 25, "free_rerolls": 1},
            ),
        ]
    elif event_id == "mercador_errante":
        spec = EVENT_SPECS[event_id]
        owned_art = build.owned_artifacts[0] if build.owned_artifacts else None
        new_art = _pick_unowned_artifact(build, rng)
        capstone = _pick_unowned_power(build, rng, prefer_capstone=True)
        can_swap = bool(owned_art and new_art)
        choices = [
            _choice(
                "permuta_reliquia",
                (
                    f"Permutar {ARTIFACT_CATALOG[owned_art].name} por {ARTIFACT_CATALOG[new_art].name}"
                    if can_swap
                    else "Permuta Indisponível"
                ),
                "Troca de Artefato",
                (
                    f"Troque {ARTIFACT_CATALOG[owned_art].name} por {ARTIFACT_CATALOG[new_art].name} ({ARTIFACT_CATALOG[new_art].summary}) e receba +20 Fragmentos."
                    if can_swap
                    else "Exige possuir ao menos 1 artefato para permutar."
                ),
                gain_summary=f"{ARTIFACT_CATALOG[new_art].name} + 20 Frag." if can_swap else "Indisponível",
                risk_summary=f"Entrega {ARTIFACT_CATALOG[owned_art].name}" if can_swap else "Sem artefato",
                risk_level="custo",
                enabled=can_swap,
                disabled_reason="Adquira um artefato primeiro para realizar permutas." if not can_swap else None,
                payload={"kind": "swap_artifact", "give_id": owned_art or "", "receive_id": new_art or "", "fragments": 20},
            ),
            _choice(
                "tomo_raro",
                f"Adquirir {power_spec(capstone, GRIMOIRE_CONDITION).name}" if capstone else "Comprar Sabedoria",
                "Poder Raro com Desconto",
                (
                    f"Pague 35 Fragmentos para adicionar {power_spec(capstone, GRIMOIRE_CONDITION).name} diretamente à sua coleção."
                    if capstone
                    else "Pague 25 Fragmentos por +2 Rerolls Gratuitos."
                ),
                gain_summary=power_spec(capstone, GRIMOIRE_CONDITION).name if capstone else "+2 Rerolls Grátis",
                risk_summary="Custa 35 Fragmentos" if capstone else "Custa 25 Fragmentos",
                risk_level="custo",
                enabled=build.fragments >= (35 if capstone else 25),
                disabled_reason="Fragmentos insuficientes." if build.fragments < (35 if capstone else 25) else None,
                payload=(
                    {"kind": "buy_power", "power_id": capstone.value, "cost": 35}
                    if capstone
                    else {"kind": "buy_rerolls", "cost": 25, "free_rerolls": 2}
                ),
            ),
            _choice(
                "despedida_corte",
                "Aceitar Cortesia de Estrada",
                "Sem Risco",
                "Receba +25 Fragmentos Arcanos antes de seguir viagem.",
                gain_summary="+25 Fragmentos",
                risk_summary="Sem custo",
                risk_level="seguro",
                payload={"kind": "fragments", "fragments": 25},
            ),
        ]
    elif event_id == "vigilia_do_guardiao":
        spec = EVENT_SPECS[event_id]
        upg = _pick_power_upgrade(build, rng)
        choices = [
            _choice(
                "vigilia_espelhada",
                "Espreitar a Câmara do Guardião",
                "Reconhecimento Avançado",
                "Revele todos os nós até o Guardião, ganhe +2 poderes reconhecidos e +15 Fragmentos.",
                gain_summary="+2 Reconhecimento + Visão do Chefe + 15 Frag.",
                risk_summary="Sem risco",
                risk_level="seguro",
                payload={"kind": "reveal_and_scout", "cost": 0, "scout": 2, "fragments": 15},
            ),
            _choice(
                "fogueira_vigilia",
                "Descanso na Fogueira" if lives < max_lives else "Vigília Revigorante",
                "Sustentação",
                (
                    "Restaura +1 Vida e concede +10 Fragmentos antes do Guardião."
                    if lives < max_lives
                    else "Vitalidade cheia: concede +30 Fragmentos e +1 Reroll Gratuito."
                ),
                gain_summary="+1 Vida + 10 Frag." if lives < max_lives else "+30 Frag. + 1 Reroll",
                risk_summary="Sem custo",
                risk_level="seguro",
                payload={"kind": "heal_or_fragments", "heal": 1, "fragments_with_heal": 10, "fallback_fragments": 30, "fallback_rerolls": 1},
            ),
            _choice(
                "afilamento_final",
                f"Tempera Rápida: {upg[1].name}" if upg else "Reserva de Emergência",
                "Investimento Pré-Chefe",
                (
                    f"Pague 25 Fragmentos para aplicar {upg[1].name} ({upg[1].summary})."
                    if upg
                    else "Receba +25 Fragmentos."
                ),
                gain_summary=upg[1].name if upg else "+25 Fragmentos",
                risk_summary="Custa 25 Fragmentos" if upg else "Sem risco",
                risk_level="custo" if upg else "seguro",
                enabled=(build.fragments >= 25) if upg else True,
                disabled_reason="Exige 25 Fragmentos Arcanos." if (upg and build.fragments < 25) else None,
                payload=(
                    {"kind": "buy_power_upgrade", "power_id": upg[0].value, "upgrade_id": upg[1].upgrade_id, "cost": 25}
                    if upg
                    else {"kind": "fragments", "fragments": 25}
                ),
            ),
        ]
    else:
        return generate_sanctuary_event(build, rng=rng, lives=lives, max_lives=max_lives, node_id=node_id)

    return {
        "event_id": event_id,
        "node_id": node_id,
        "motif": spec.motif,
        "title": spec.title,
        "subtitle": spec.subtitle,
        "description": spec.description,
        "choices": choices,
        "chosen_id": None,
    }


def generate_sanctuary_event(
    build: RunBuildState,
    *,
    rng: random.Random,
    lives: int,
    max_lives: int,
    node_id: str,
) -> dict:
    """Sanctuary event with explicit gain & risk summaries for the Goal 03 chamber UI."""
    injured = lives < max_lives
    upg = _pick_power_upgrade(build, rng)
    b_upg = _pick_build_upgrade(build, rng)
    art = _pick_unowned_artifact(build, rng)

    choices = [
        _choice(
            "restaurar_vitalidade",
            "Fonte da Vitalidade" if injured else "Vigília Plena",
            "Recuperação e Reserva" if injured else "Preparo Econômico",
            (
                "Restaura +1 Vida e concede +15 Fragmentos Arcanos."
                if injured
                else "Vida já está completa: concede +35 Fragmentos Arcanos e +1 Reroll Gratuito."
            ),
            gain_summary="+1 Vida + 15 Fragmentos" if injured else "+35 Fragmentos + 1 Reroll Grátis",
            risk_summary="Sem custo",
            risk_level="seguro",
            payload={"kind": "heal_or_fragments", "heal": 1, "fragments_with_heal": 15, "fallback_fragments": 35, "fallback_rerolls": 1},
        ),
        _choice(
            "forja_arcana",
            (
                f"Forja do Santuário: {upg[1].name}"
                if upg
                else (f"Forja do Santuário: {BUILD_UPGRADE_CATALOG[b_upg].name}" if b_upg else "Forja do Santuário: Reserva")
            ),
            (
                f"Aprimoramento Gratuito · {power_spec(upg[0], GRIMOIRE_CONDITION).name}"
                if upg
                else ("Capacidade Gratuita" if b_upg else "Excedente Arcano")
            ),
            (
                upg[1].summary
                if upg
                else (BUILD_UPGRADE_CATALOG[b_upg].summary if b_upg else "Grimório já aprimorado: concede +40 Fragmentos Arcanos.")
            ),
            gain_summary=upg[1].name if upg else (BUILD_UPGRADE_CATALOG[b_upg].name if b_upg else "+40 Fragmentos"),
            risk_summary="Bênção gratuita",
            risk_level="seguro",
            payload=(
                {"kind": "free_power_upgrade", "power_id": upg[0].value, "upgrade_id": upg[1].upgrade_id}
                if upg
                else ({"kind": "free_build_upgrade", "upgrade_id": b_upg} if b_upg else {"kind": "fragments", "fragments": 40})
            ),
        ),
        _choice(
            "tesouro_arriscado",
            f"Relicário de Sangue: {ARTIFACT_CATALOG[art].name}" if art else "Cofre Antigo",
            "Sacrifício Opcional (-1 Vida)" if art else "Tesouro Opcional",
            (
                f"Sacrifique 1 Vida para obter {ARTIFACT_CATALOG[art].name} ({ARTIFACT_CATALOG[art].summary}) e +1 Reroll Gratuito."
                if art
                else "Receba +45 Fragmentos Arcanos e +1 Reroll Gratuito."
            ),
            gain_summary=f"{ARTIFACT_CATALOG[art].name} + 1 Reroll" if art else "+45 Fragmentos + 1 Reroll",
            risk_summary="Sacrifica 1 Vida" if art else "Sem custo",
            risk_level="risco" if art else "seguro",
            enabled=(lives > 1) if art else True,
            disabled_reason="Exige ao menos 2 Vidas para não encerrar a jornada." if (art and lives <= 1) else None,
            payload=(
                {"kind": "blood_artifact", "artifact_id": art, "life_cost": 1, "fragments": 0, "free_rerolls": 1}
                if art
                else {"kind": "fragments_reroll", "fragments": 45, "free_rerolls": 1}
            ),
        ),
    ]
    return {
        "event_id": "sanctuary",
        "node_id": node_id,
        "motif": "sanctuary",
        "title": "Santuário da Travessia",
        "subtitle": "Recesso de Latão e Feltro",
        "description": "Um refúgio silencioso entre os salões do Véu. Escolha uma bênção para consolidar sua estratégia.",
        "choices": choices,
        "chosen_id": None,
    }


def generate_preparation_event(
    build: RunBuildState,
    *,
    rng: random.Random,
    lives: int,
    max_lives: int,
    node_id: str,
) -> dict:
    """Altar de Preparação: safe tactical tuning, scouting, or free rerolls."""
    upg = _pick_power_upgrade(build, rng)
    choices = [
        _choice(
            "calibra_reconhecimento",
            "Lente de Reconhecimento",
            "Preparo de Informação",
            "Revela todos os nós ocultos do mapa atual e concede +2 poderes reconhecidos para o próximo duelo.",
            gain_summary="Mapa completo + 2 reconh.",
            risk_summary="Sem custo",
            risk_level="seguro",
            payload={"kind": "reveal_and_scout", "cost": 0, "scout": 2, "fragments": 0},
        ),
        _choice(
            "calibrar_grimorio",
            "Alinhar Espaços e Rerolls",
            "Flexibilidade Tática",
            "Receba +1 Reroll Gratuito e +20 Fragmentos Arcanos antes de avançar.",
            gain_summary="+1 Reroll Grátis + 20 Fragmentos",
            risk_summary="Sem custo",
            risk_level="seguro",
            payload={"kind": "fragments_reroll", "fragments": 20, "free_rerolls": 1},
        ),
        _choice(
            "refino_altar",
            f"Refino Rápido: {upg[1].name}" if upg else "Fôlego de Reserva",
            "Investimento Opcional",
            (
                f"Pague 20 Fragmentos para aplicar {upg[1].name} ({upg[1].summary})."
                if upg
                else "Receba +25 Fragmentos."
            ),
            gain_summary=upg[1].name if upg else "+25 Fragmentos",
            risk_summary="Custa 20 Fragmentos" if upg else "Sem custo",
            risk_level="custo" if upg else "seguro",
            enabled=(build.fragments >= 20) if upg else True,
            disabled_reason="Exige 20 Fragmentos Arcanos." if (upg and build.fragments < 20) else None,
            payload=(
                {"kind": "buy_power_upgrade", "power_id": upg[0].value, "upgrade_id": upg[1].upgrade_id, "cost": 20}
                if upg
                else {"kind": "fragments", "fragments": 25}
            ),
        ),
    ]
    return {
        "event_id": "preparation",
        "node_id": node_id,
        "motif": "prep",
        "title": "Altar de Preparo",
        "subtitle": "Estudo e Calibração",
        "description": "Use este intervalo seguro para estudar as câmaras adiante e ajustar sua economia.",
        "choices": choices,
        "chosen_id": None,
    }


def _find_next_layer_nodes(act_map: Optional[ActMapState], node_id: str) -> List[str]:
    if act_map is None:
        return []
    cur = act_map.get_node(node_id)
    target_layer = cur.layer + 1
    return [n.node_id for n in act_map.nodes if n.layer == target_layer]


def _find_shortcut_target(act_map: Optional[ActMapState], node_id: str) -> Optional[str]:
    if act_map is None:
        return None
    cur = act_map.get_node(node_id)
    existing = set(act_map.get_outgoing_ids(node_id))
    candidates = [
        n for n in act_map.nodes
        if n.layer > cur.layer and n.node_id not in existing and n.node_id != act_map.boss_node_id
    ]
    # Prefer layer + 2 or Sanctuary/Relic
    candidates.sort(key=lambda n: (0 if n.layer >= cur.layer + 2 else 1, 0 if n.kind.value in ("sanctuary", "relic") else 1, n.index))
    return candidates[0].node_id if candidates else None


def public_event_state(event_state: Optional[dict], build: Optional[RunBuildState] = None) -> Optional[dict]:
    if event_state is None:
        return None
    choices = []
    for choice in event_state.get("choices", []):
        payload = choice.get("payload") or {}
        kind = payload.get("kind")
        if kind == "mystery_oracle":
            # The saved outcome stays sealed until the player confirms the choice.
            payload = {"kind": kind}
        elif kind == "pawn_power" and build is not None and payload.get("power_id"):
            refund = power_sell_refund(build, PowerId(payload["power_id"]))
            payload = {**payload, "fragments": refund + int(payload.get("bonus", 0)), "free_rerolls": _PAWN_FREE_REROLLS}
        elif kind == "blood_bridge" and not payload.get("power_id"):
            payload = {**payload, "fragments": _BLOOD_BRIDGE_FALLBACK}
        choices.append({**choice, "payload": payload})
    return {**event_state, "choices": choices}


def apply_catalog_event_choice(
    build: RunBuildState,
    event_state: dict,
    choice_id: str,
    *,
    lives: int,
    max_lives: int,
    act_map: Optional[ActMapState] = None,
) -> dict:
    """Validate and apply any Goal 03 Event / Sanctuary / Prep choice atomically."""
    if event_state.get("chosen_id"):
        raise ValueError(PlayerText("errors.eventAlreadyResolved", "Este evento já foi resolvido."))
    choices = {c["choice_id"]: c for c in event_state.get("choices", [])}
    choice = choices.get(choice_id)
    if choice is None:
        raise ValueError(PlayerText("errors.invalidEventChoice", f"Escolha inválida neste evento: {choice_id}"))
    if not choice.get("enabled", True):
        raise ValueError(choice.get("disabled_reason") or "Escolha indisponível no momento.")

    p = dict(choice.get("payload") or {})
    kind = str(p.get("kind", "fragments"))
    starting_fragments, starting_refreshes = build.fragments, build.free_rerolls
    node_id = str(event_state.get("node_id", ""))
    new_lives = lives
    extra_scout_delta = 0
    pending_rival_focus_delta = 0
    pending_bounty: Optional[dict] = None
    revealed_all = False
    shortcut_edges: List[Tuple[str, str]] = []
    outcome_detail = str(choice.get("detail", ""))

    # Pre-check cost and life safety before mutating
    cost = int(p.get("cost", 0))
    if cost > 0 and build.fragments < cost:
        raise ValueError(PlayerText("errors.shardsRequired", f"Fragmentos insuficientes (necessário: {cost}).", cost=cost))
    life_cost = int(p.get("life_cost", 0))
    if life_cost > 0 and lives - life_cost < 1:
        raise ValueError(PlayerText("errors.healthRequired", "Vidas insuficientes para realizar este sacrifício."))

    if kind == "reveal_and_scout":
        build.fragments -= cost
        build.fragments += int(p.get("fragments", 0))
        extra_scout_delta += int(p.get("scout", 0))
        if p.get("reveal_all", True) and act_map is not None:
            act_map.reveal_all_nodes()
            revealed_all = True
    elif kind == "blood_shortcut":
        new_lives -= life_cost
        build.fragments += int(p.get("fragments", 0))
        if act_map is not None:
            act_map.reveal_all_nodes()
            revealed_all = True
            target = p.get("target_node_id")
            if target and act_map.add_shortcut_edge(node_id, str(target)):
                shortcut_edges.append((node_id, str(target)))
    elif kind == "fragments":
        build.fragments += int(p.get("fragments", 0))
    elif kind == "fragments_reroll":
        build.fragments += int(p.get("fragments", 0))
        build.free_rerolls += int(p.get("free_rerolls", 0))
    elif kind == "buy_rerolls":
        build.fragments -= cost
        build.free_rerolls += int(p.get("free_rerolls", 0))
    elif kind == "buy_artifact":
        add_artifact(build, str(p["artifact_id"]), auto_equip=True)
        build.fragments -= cost
    elif kind == "blood_artifact":
        add_artifact(build, str(p["artifact_id"]), auto_equip=True)
        new_lives -= life_cost
        build.fragments += int(p.get("fragments", 0))
        build.free_rerolls += int(p.get("free_rerolls", 0))
    elif kind == "blood_fragments":
        new_lives -= life_cost
        build.fragments += int(p.get("fragments", 0))
        build.free_rerolls += int(p.get("free_rerolls", 0))
    elif kind == "buy_power":
        add_power_to_collection(build, PowerId(str(p["power_id"])))
        build.fragments -= cost
    elif kind == "buy_power_upgrade":
        apply_power_upgrade(build, PowerId(str(p["power_id"])), str(p["upgrade_id"]))
        build.fragments -= cost
    elif kind == "free_power_upgrade":
        apply_power_upgrade(build, PowerId(str(p["power_id"])), str(p["upgrade_id"]))
    elif kind == "free_build_upgrade":
        apply_build_upgrade(build, str(p["upgrade_id"]))
    elif kind == "pressured_power_upgrade":
        apply_power_upgrade(build, PowerId(str(p["power_id"])), str(p["upgrade_id"]))
        pending_rival_focus_delta += int(p.get("rival_focus", 1))
    elif kind == "pressured_build_upgrade":
        apply_build_upgrade(build, str(p["upgrade_id"]))
        pending_rival_focus_delta += int(p.get("rival_focus", 1))
    elif kind == "pressured_fragments":
        build.fragments += int(p.get("fragments", 0))
        pending_rival_focus_delta += int(p.get("rival_focus", 1))
    elif kind == "pawn_power":
        refund = sell_power(build, PowerId(str(p["power_id"])))
        build.fragments += int(p.get("bonus", 0))
        build.free_rerolls += _PAWN_FREE_REROLLS
        outcome_detail = f"Poder liquidado por {refund + int(p.get('bonus', 0))} Fragmentos e +{_PAWN_FREE_REROLLS} Reroll Gratuito."
    elif kind == "heal_or_fragments":
        if lives < max_lives:
            new_lives = min(max_lives, lives + int(p.get("heal", 1)))
            build.fragments += int(p.get("fragments_with_heal", 0))
        else:
            build.fragments += int(p.get("fallback_fragments", 20))
            build.free_rerolls += int(p.get("fallback_rerolls", 0))
    elif kind == "bounty_scout":
        build.fragments -= cost
        extra_scout_delta += int(p.get("scout", 0))
        pending_bounty = {
            "source_event": event_state.get("title", "Oráculo"),
            "source_event_id": event_state.get("event_id"),
            "win_fragments": int(p.get("bounty_fragments", 55)),
            "win_rerolls": 0,
            "loss_penalty": 0,
        }
    elif kind == "conditional_wager":
        pending_bounty = {
            "source_event": event_state.get("title", "Taverna dos Blefes"),
            "source_event_id": event_state.get("event_id"),
            "win_fragments": int(p.get("win_fragments", 50)),
            "win_rerolls": int(p.get("win_rerolls", 1)),
            "loss_penalty": int(p.get("loss_penalty", 20)),
        }
    elif kind == "mystery_oracle":
        if p.get("won") and p.get("power_id"):
            add_power_to_collection(build, PowerId(str(p["power_id"])))
            build.fragments += 15
            outcome_detail = f"O selo revelou {p.get('power_name', 'um poder raro')} e +15 Fragmentos Arcanos!"
        else:
            build.fragments += 10
            pending_rival_focus_delta += 1
            outcome_detail = "O Oráculo trouxe apenas +10 Fragmentos e alertou o próximo rival (+1 Foco na Mão 1)."
    elif kind == "open_layer_bridge":
        build.fragments -= cost
        if act_map is not None:
            for tid in p.get("targets", []):
                if act_map.add_shortcut_edge(node_id, str(tid)):
                    shortcut_edges.append((node_id, str(tid)))
    elif kind == "blood_bridge":
        new_lives -= life_cost
        if p.get("power_id"):
            add_power_to_collection(build, PowerId(str(p["power_id"])))
        else:
            build.fragments += _BLOOD_BRIDGE_FALLBACK
        if act_map is not None:
            for tid in p.get("targets", []):
                if act_map.add_shortcut_edge(node_id, str(tid)):
                    shortcut_edges.append((node_id, str(tid)))
    elif kind == "swap_artifact":
        give_id = str(p["give_id"])
        receive_id = str(p["receive_id"])
        if give_id not in build.owned_artifacts:
            raise ValueError(PlayerText("errors.artifactUnavailable", "Artefato de troca não está no inventário."))
        was_equipped = give_id in build.equipped_artifacts
        build.owned_artifacts = [a for a in build.owned_artifacts if a != give_id]
        build.equipped_artifacts = [a for a in build.equipped_artifacts if a != give_id]
        add_artifact(build, receive_id, auto_equip=was_equipped or len(build.equipped_artifacts) < 4)
        build.fragments += int(p.get("fragments", 0))
    else:
        raise ValueError(f"Tipo de efeito de evento desconhecido: {kind}")

    build.validate()
    event_state["chosen_id"] = choice_id
    result = {
        "kind": kind,
        "fragments": build.fragments - starting_fragments,
        "refreshes": build.free_rerolls - starting_refreshes,
        "lives_delta": new_lives - lives,
        "rival_focus": pending_rival_focus_delta,
        "scout": extra_scout_delta,
        "routes_added": len(shortcut_edges),
        "revealed_all": revealed_all,
    }
    if p.get("power_id") and (kind != "mystery_oracle" or p.get("won")):
        result["power_id"] = str(p["power_id"])
    if p.get("artifact_id") or p.get("receive_id"):
        result["artifact_id"] = str(p.get("artifact_id") or p["receive_id"])
    if p.get("upgrade_id"):
        result["upgrade_id"] = str(p["upgrade_id"])
    return {
        "choice_id": choice_id,
        "title": choice["title"],
        "event_title": event_state.get("title", "Evento"),
        "outcome_detail": outcome_detail,
        "result": result,
        "lives": new_lives,
        "extra_scout_delta": extra_scout_delta,
        "pending_rival_focus_delta": pending_rival_focus_delta,
        "pending_bounty": pending_bounty,
        "revealed_all": revealed_all,
        "shortcut_edges": shortcut_edges,
    }
