"""Paired deal generation and curated reproducible scenarios for Strategic Lab P01."""

from __future__ import annotations

import hashlib
import random
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple

from arcane_poker.config.balance import ArchetypeId, PowerId
from arcane_poker.engine.cards import Card, STANDARD_DECK, create_shuffled_deck, verify_deck_partition
from arcane_poker.lab.variants import LabRuleConfig


@dataclass(frozen=True)
class PairedDeal:
    p0_base_2: Tuple[Card, Card]
    p0_third: Card
    p1_base_2: Tuple[Card, Card]
    p1_third: Card
    board_6: Tuple[Card, Card, Card, Card, Card, Card]
    draw_reserve: Tuple[Card, ...]


@dataclass(frozen=True)
class LabScenario:
    scenario_id: str
    name: str
    category: str
    description: str
    playtest_focus: str
    default_seed: int
    recommended_p0_powers: Tuple[PowerId, PowerId, PowerId]
    recommended_opponent_archetype: ArchetypeId
    recommended_opponent_powers: Tuple[PowerId, PowerId, PowerId]
    starting_player: int = 0
    hand_0_fixture: Optional[Tuple[str, ...]] = None  # Explicit ordered codes: p0(3), p1(3), board(6), top_draws(...)

    def to_dict(self) -> dict:
        return {
            "scenario_id": self.scenario_id,
            "name": self.name,
            "category": self.category,
            "description": self.description,
            "playtest_focus": self.playtest_focus,
            "default_seed": self.default_seed,
            "recommended_p0_powers": [p.value for p in self.recommended_p0_powers],
            "recommended_opponent_archetype": self.recommended_opponent_archetype.value,
            "starting_player": self.starting_player,
            "has_fixed_deal": self.hand_0_fixture is not None,
        }


def _derive_lab_hand_seed(match_seed: int, hand_number: int) -> int:
    digest = hashlib.sha256(f"arcane-poker-lab:{match_seed}:hand:{hand_number}".encode()).digest()
    return int.from_bytes(digest[:8], "big")


def _derive_v053_hand_seed(match_seed: int, hand_number: int) -> int:
    digest = hashlib.sha256(f"arcane-poker:{match_seed}:hand:{hand_number}".encode()).digest()
    return int.from_bytes(digest[:8], "big")


def generate_paired_deal(match_seed: int, hand_number: int) -> PairedDeal:
    """Create a canonical 52-card paired deal preserving initial 2 private cards & board order across variants."""
    rng = random.Random(_derive_lab_hand_seed(match_seed, hand_number))
    deck = list(STANDARD_DECK)
    rng.shuffle(deck)
    return PairedDeal(
        p0_base_2=(deck[0], deck[1]),
        p1_base_2=(deck[2], deck[3]),
        p0_third=deck[4],
        p1_third=deck[5],
        board_6=(deck[6], deck[7], deck[8], deck[9], deck[10], deck[11]),
        draw_reserve=tuple(deck[12:]),
    )


def build_deal_from_fixture(fixture_codes: Tuple[str, ...], fill_seed: int) -> PairedDeal:
    """Build a valid 52-card PairedDeal starting with explicit card codes for hand #1."""
    fixed_cards = [Card.from_code(c) for c in fixture_codes]
    if len(fixed_cards) < 12:
        raise ValueError("Fixture must specify at least 12 cards (3 p0 + 3 p1 + 6 board).")
    used_ids = {c.id for c in fixed_cards}
    if len(used_ids) != len(fixed_cards):
        raise ValueError(f"Duplicate cards in fixture: {fixture_codes}")

    remaining = [c for c in STANDARD_DECK if c.id not in used_ids]
    rng = random.Random(fill_seed ^ 0x5EED)
    rng.shuffle(remaining)
    reserve = tuple(fixed_cards[12:]) + tuple(remaining)
    return PairedDeal(
        p0_base_2=(fixed_cards[0], fixed_cards[1]),
        p0_third=fixed_cards[2],
        p1_base_2=(fixed_cards[3], fixed_cards[4]),
        p1_third=fixed_cards[5],
        board_6=(
            fixed_cards[6],
            fixed_cards[7],
            fixed_cards[8],
            fixed_cards[9],
            fixed_cards[10],
            fixed_cards[11],
        ),
        draw_reserve=reserve,
    )


def materialize_hand_cards(
    config: LabRuleConfig,
    match_seed: int,
    hand_number: int,
    scenario: Optional[LabScenario] = None,
) -> Tuple[List[Card], List[Card], List[Card], List[Card]]:
    """Return (p0_hand, p1_hand, initial_community, deck) obeying exact 52-card partition.

    In original_control with random_free (no fixture), uses the exact v0.5.3 shuffle order for 1:1 parity.
    For paired scenario comparisons or hybrid variants, builds from PairedDeal so initial private cards
    and board sequence match across 2/3 privates and 4/5 phases.
    """
    use_fixture = scenario is not None and scenario.hand_0_fixture is not None and hand_number == 0
    if (
        config.variant_id == "original_control"
        and not use_fixture
        and (scenario is None or scenario.scenario_id == "random_free")
    ):
        deck = create_shuffled_deck(_derive_v053_hand_seed(match_seed, hand_number))
        p0 = [deck.pop(0), deck.pop(0)]
        p1 = [deck.pop(0), deck.pop(0)]
        comm = [deck.pop(0), deck.pop(0), deck.pop(0)]
        verify_deck_partition([p0, p1, comm, deck])
        return p0, p1, comm, deck

    if use_fixture:
        assert scenario is not None and scenario.hand_0_fixture is not None
        deal = build_deal_from_fixture(scenario.hand_0_fixture, match_seed)
    else:
        deal = generate_paired_deal(match_seed, hand_number)

    if config.private_cards_count == 3:
        p0 = [deal.p0_base_2[0], deal.p0_base_2[1], deal.p0_third]
        p1 = [deal.p1_base_2[0], deal.p1_base_2[1], deal.p1_third]
        unused_thirds: List[Card] = []
    else:
        p0 = [deal.p0_base_2[0], deal.p0_base_2[1]]
        p1 = [deal.p1_base_2[0], deal.p1_base_2[1]]
        unused_thirds = [deal.p0_third, deal.p1_third]

    n_init = config.initial_community_count
    n_final = config.final_community_count
    initial_comm = list(deal.board_6[:n_init])
    future_board = list(deal.board_6[n_init:n_final])
    unused_board = list(deal.board_6[n_final:])
    deck = future_board + list(deal.draw_reserve) + unused_thirds + unused_board
    verify_deck_partition([p0, p1, initial_comm, deck])
    return p0, p1, initial_comm, deck


LAB_SCENARIOS: Dict[str, LabScenario] = {
    "random_free": LabScenario(
        scenario_id="random_free",
        name="Partida Aleatória (Seed Livre)",
        category="Livre",
        description="Distribuição natural e pareada pela seed escolhida, sem arranjo prévio.",
        playtest_focus="Avaliar ritmo natural, frequência de decisões úteis e fluidez entre fases.",
        default_seed=6247496,
        recommended_p0_powers=(PowerId.PRESSAGIO, PowerId.TRANSMUTACAO, PowerId.ESCUDO_ARCANO),
        recommended_opponent_archetype=ArchetypeId.CALCULISTA,
        recommended_opponent_powers=(PowerId.OLHO_ARCANO, PowerId.PRESSAGIO, PowerId.TRANSMUTACAO),
        starting_player=0,
        hand_0_fixture=None,
    ),
    "weak_start_sealed_rescue": LabScenario(
        scenario_id="weak_start_sealed_rescue",
        name="Abertura Fraca + Carta Selada Decisiva",
        category="Carta Selada",
        description="Uma abertura fraca pode ganhar força quando a Carta Selada se abre.",
        playtest_focus="Verificar se a abertura da Carta Selada altera o plano de troca para proteção.",
        default_seed=10101,
        recommended_p0_powers=(PowerId.PRESSAGIO, PowerId.TRANSMUTACAO, PowerId.ANCORA),
        recommended_opponent_archetype=ArchetypeId.ALQUIMISTA,
        recommended_opponent_powers=(PowerId.REESCREVER_DESTINO, PowerId.TRANSMUTACAO, PowerId.PRESSAGIO),
        starting_player=0,
        hand_0_fixture=(
            # p0(3), p1(3), board(6), top_draws(4)
            "2C", "7D", "7S",
            "JD", "9H", "3C",
            "4H", "QC", "8D", "7H", "JC", "KS",
            "8S", "AC", "5D", "TH",
        ),
    ),
    "strong_start_interference": LabScenario(
        scenario_id="strong_start_interference",
        name="Mão Forte + Interferência Adversária",
        category="Contra-Jogo",
        description="Uma mão forte enfrenta interferência e pode precisar de proteção.",
        playtest_focus="Testar reações defensivas (Escudo Arcano / Âncora) e economia de reserva em 4 vs 5 fases.",
        default_seed=20202,
        recommended_p0_powers=(PowerId.ESCUDO_ARCANO, PowerId.ANCORA, PowerId.TRANSMUTACAO),
        recommended_opponent_archetype=ArchetypeId.TRAPACEIRO,
        recommended_opponent_powers=(PowerId.OLHO_ARCANO, PowerId.DESORIENTAR, PowerId.REESCREVER_DESTINO),
        starting_player=1,
        hand_0_fixture=(
            "QS", "QH", "AD",
            "KC", "TD", "5S",
            "QD", "9C", "4D", "2H", "8C", "JH",
            "AS", "6C", "3H", "9S",
        ),
    ),
    "sealed_neutral_pivot": LabScenario(
        scenario_id="sealed_neutral_pivot",
        name="Carta Selada Sem Melhora Direta",
        category="Carta Selada",
        description="Explore a adaptação quando a Carta Selada não melhora a combinação.",
        playtest_focus="Avaliar se a abertura sem melhoria ainda gera replanejamento real com recursos restantes.",
        default_seed=30303,
        recommended_p0_powers=(PowerId.PRESSAGIO, PowerId.ESCOLHA_ARCANA, PowerId.REESCREVER_DESTINO),
        recommended_opponent_archetype=ArchetypeId.SENTINELA,
        recommended_opponent_powers=(PowerId.ANCORA, PowerId.ESCUDO_ARCANO, PowerId.SILENCIO),
        starting_player=0,
        hand_0_fixture=(
            "AS", "TD", "3C",
            "KH", "KS", "8H",
            "JC", "7S", "4D", "9C", "2D", "6S",
            "AD", "TC", "QH", "5C",
        ),
    ),
    "concentrate_three_powers": LabScenario(
        scenario_id="concentrate_three_powers",
        name="Concentrar + Mais de 2 Poderes na Mão",
        category="Economia",
        description=(
            "Kit Presságio (1) + Escolha Arcana (3) + Reescrever Destino (3). Concentrar financia o 3º poder "
            "quando o teto global está desligado."
        ),
        playtest_focus="Comparar uso de Concentrar e 3 conjurações com teto desligado vs teto 2.",
        default_seed=40404,
        recommended_p0_powers=(PowerId.PRESSAGIO, PowerId.ESCOLHA_ARCANA, PowerId.REESCREVER_DESTINO),
        recommended_opponent_archetype=ArchetypeId.CALCULISTA,
        recommended_opponent_powers=(PowerId.PRESSAGIO, PowerId.ORACULO, PowerId.TRANSMUTACAO),
        starting_player=0,
        hand_0_fixture=(
            "8H", "9H", "AC",
            "KD", "QC", "4S",
            "2H", "TH", "5D", "JS", "AD", "7C",
            "QH", "3S", "6D", "KH",
        ),
    ),
    "private_manipulation_echo": LabScenario(
        scenario_id="private_manipulation_echo",
        name="Manipulação de Privadas & Recuperação (Eco)",
        category="Manipulação",
        description=(
            "Permite testar Transmutação seguida de Eco do Passado após a entrada de novas cartas comunitárias "
            "ou pressão do rival."
        ),
        playtest_focus="Verificar se fases extras e 3 privadas aumentam a utilidade prática de Eco do Passado.",
        default_seed=50505,
        recommended_p0_powers=(PowerId.PRESSAGIO, PowerId.TRANSMUTACAO, PowerId.ECO_DO_PASSADO),
        recommended_opponent_archetype=ArchetypeId.TRAPACEIRO,
        recommended_opponent_powers=(PowerId.DESORIENTAR, PowerId.SILENCIO, PowerId.ESPELHO),
        starting_player=0,
        hand_0_fixture=(
            "9S", "6C", "JH",
            "AH", "8D", "2C",
            "KS", "7C", "3D", "9D", "6H", "QS",
            "4C", "JD", "5S", "AC",
        ),
    ),
    "spellcasting_freedom": LabScenario(
        scenario_id="spellcasting_freedom",
        name="Concentrar e Reutilizar Poderes",
        category="Economia",
        description="Acumule Arcana e observe o topo antes de escolher o que transmutar em fases diferentes.",
        playtest_focus="Repita Presságio e Transmutação sem gastar Escudo Arcano por obrigação.",
        default_seed=41101,
        recommended_p0_powers=(PowerId.PRESSAGIO, PowerId.TRANSMUTACAO, PowerId.ESCUDO_ARCANO),
        recommended_opponent_archetype=ArchetypeId.CALCULISTA,
        recommended_opponent_powers=(PowerId.PRESSAGIO, PowerId.TRANSMUTACAO, PowerId.ESCUDO_ARCANO),
        hand_0_fixture=(
            "2C", "7D", "9S", "KD", "QC", "4S",
            "2H", "TH", "5D", "JS", "AD", "7C",
            "QH", "3S", "6D", "KH",
        ),
    ),
    "final_decision_destiny": LabScenario(
        scenario_id="final_decision_destiny",
        name="Última Oportunidade de Decisão (Destino)",
        category="Decisão Final",
        description=(
            "Confronto equilibrado que chega às fases finais com Reescrever Destino, Âncora e Desorientar "
            "disputando a resolução."
        ),
        playtest_focus="Observar tensão e contra-jogo na última janela (Destino vs Ascensão+Destino).",
        default_seed=60606,
        recommended_p0_powers=(PowerId.REESCREVER_DESTINO, PowerId.ANCORA, PowerId.OLHO_ARCANO),
        recommended_opponent_archetype=ArchetypeId.ALQUIMISTA,
        recommended_opponent_powers=(PowerId.REESCREVER_DESTINO, PowerId.DESORIENTAR, PowerId.ESCUDO_ARCANO),
        starting_player=1,
        hand_0_fixture=(
            "KC", "JC", "7D",
            "AD", "QD", "4H",
            "TS", "9D", "3H", "JD", "6C", "2S",
            "8S", "KH", "5C", "TH",
        ),
    ),
    "tie_structure_contrast": LabScenario(
        scenario_id="tie_structure_contrast",
        name="Contraste de Empates (Livre vs 2+3)",
        category="Avaliador",
        description=(
            "Compare como a avaliação livre e a composição obrigatória 2+3 resolvem a mesma mesa."
        ),
        playtest_focus="Validar visualmente e mecanicamente como a regra 2+3 elimina empates só de mesa.",
        default_seed=70707,
        recommended_p0_powers=(PowerId.ANCORA, PowerId.ESCUDO_ARCANO, PowerId.TRANSMUTACAO),
        recommended_opponent_archetype=ArchetypeId.SENTINELA,
        recommended_opponent_powers=(PowerId.ANCORA, PowerId.PRESSAGIO, PowerId.REESCREVER_DESTINO),
        starting_player=0,
        hand_0_fixture=(
            "AD", "8H", "KD",
            "9C", "4D", "7S",
            "TS", "JS", "QS", "KS", "AS", "2D",
            "3C", "5H", "6D", "9H",
        ),
    ),
}

ORDERED_SCENARIO_IDS: Tuple[str, ...] = tuple(LAB_SCENARIOS.keys())
