"""Synthetic tactical positions for local evaluation, resolved by the duel engine."""

from dataclasses import dataclass

from arcane_poker.config.balance import PowerId as P
from arcane_poker.engine.actions import Action
from arcane_poker.engine.actions import ActionType as A
from arcane_poker.engine.cards import STANDARD_DECK, Card
from arcane_poker.lab.engine import LabMatchEngine, LabMatchState
from arcane_poker.lab.grimoire_builds import BUILDS
from arcane_poker.lab.power_catalog import GRIMOIRE_CONDITION
from arcane_poker.lab.variants import resolve_power_condition


@dataclass(frozen=True)
class TacticalCase:
    id: str
    dimension: str
    expectation: str
    formation: tuple[P, ...]
    own: str
    other: str
    board: str
    top: str
    expect: tuple[Action, ...]
    arcana: int = 3
    focus: int = 0
    seen: int = 3
    predicted: int = 1
    rival_already_acted: bool = True
    trigger: Action | None = None
    match_point: bool = False
    scouted: tuple[P, ...] = ()
    anchored: tuple[int, ...] = ()


STANDARD = (P.TRANSMUTACAO, P.PRESSAGIO, P.ANCORA, P.DESORIENTAR, P.ORACULO, P.DISSIPACAO)
NO_DRAW = (P.PRESSAGIO, P.ESCUDO_ARCANO, P.ANCORA, P.OLHO_ARCANO, P.DISSIPACAO, P.MARCA_DO_DESTINO)
BOARD_PLAY = (P.TRANSMUTACAO, P.PRESSAGIO, P.SILENCIO, P.REESCREVER_DESTINO, P.ORACULO, P.ANCORA)

CASES = (
    TacticalCase(
        "top-royal", "known_top", "A compra prevista completa o royal flush por qualquer privada baixa.",
        STANDARD, "AS 2H 4H", "KH QH JH", "KS QS JS 9H 8H 7H", "TS",
        (Action(A.USE_POWER, P.TRANSMUTACAO, 1), Action(A.USE_POWER, P.TRANSMUTACAO, 2)), match_point=True,
    ),
    TacticalCase(
        "hold-royal", "protect_winner", "A mão já é vencedora e o rival encerrou sua vez.",
        STANDARD, "AS TS 4H", "KH QH JH", "KS QS JS 9H 8H 7H", "3D",
        (Action(A.PASS),), focus=1, match_point=True,
    ),
    TacticalCase(
        "no-second-scry", "resources", "Já conhece o topo, tem Foco cheio e nenhum poder consumidor.",
        NO_DRAW, "AS TS 4H", "KH QH JH", "KS QS JS 9H 8H 7H", "3D",
        (Action(A.PASS),), focus=1, match_point=True,
    ),
    TacticalCase(
        "avoid-gifting-royal", "known_rival", "A carta prevista pode completar o royal rival se ela substituir uma privada secundária.",
        STANDARD, "AH 8H 2C", "AS JC 3D", "KS QS JS 9H 7H 6H", "TS",
        (Action(A.PASS), Action(A.CONCENTRATE)), match_point=True,
    ),
    TacticalCase(
        "buy-denial", "known_rival", "Desorientar o ás conhecido remove o royal vencedor do rival.",
        STANDARD, "AH 8H 2C", "AS TS 3D", "KS QS JS 9H 7H 6H", "4C",
        (Action(A.USE_POWER, P.DESORIENTAR, 0), Action(A.USE_POWER, P.DESORIENTAR, 1)), match_point=True,
    ),
    TacticalCase(
        "react-to-board-loss", "reaction", "Âncora preserva a única comunitária que completa a sequência de mesmo naipe.",
        STANDARD, "AS TS 4H", "KH QH JH", "KS QS JS 9H 8H 7H", "3D",
        (Action(A.REACT_POWER, P.ANCORA, 2),), trigger=Action(A.USE_POWER, P.REESCREVER_DESTINO, 2), match_point=True,
    ),
    TacticalCase(
        "let-rival-improve-you", "reaction", "Aceitar a reescrita completa seu royal. Âncora bloquearia a vitória.",
        STANDARD, "AS TS 4H", "KH QH JH", "KS QS 3C 9H 8H 7H", "JS",
        (Action(A.REACT_PASS),), trigger=Action(A.USE_POWER, P.REESCREVER_DESTINO, 2), match_point=True,
    ),
    TacticalCase(
        "choose-oracle-order", "private_choice", "Coloque a segunda previsão no topo. Só uma comunitária falta.",
        (P.ORACULO, P.PRESSAGIO, P.ANCORA, P.DESORIENTAR, P.TRANSMUTACAO, P.DISSIPACAO),
        "AS TS 4H", "KH QH JH", "KS QS 9H 8H 7H", "3D JS",
        (Action(A.CHOOSE_ORACULO_ORDER, secondary_index=1),), trigger=Action(A.USE_POWER, P.ORACULO),
        focus=1, predicted=2, match_point=True,
    ),
    TacticalCase(
        "fund-next-phase", "next_phase", "Concentrar libera Reescrever Destino na próxima fase.",
        BOARD_PLAY, "AS TS 4H", "KH QH JH", "KS QS 9H 8H 7H", "3D 2C JS",
        (Action(A.CONCENTRATE),), arcana=1, focus=1, predicted=3, match_point=True,
    ),
    TacticalCase(
        "no-laid-threat", "tempo", "Silêncio em Destino não impede nenhuma conjuração do rival que já passou.",
        BOARD_PLAY, "AS TS 4H", "KH QH JH", "KS QS JS 9H 8H 7H", "3D",
        (Action(A.PASS),), focus=1, match_point=True,
    ),
    TacticalCase(
        "prevent-final-rewrite", "reply", "Âncora impede a reescrita prevista da única comunitária exposta.",
        STANDARD, "AS TS 4H", "KH QH JH", "KS QS JS 9H 8H 7H", "3D",
        (Action(A.USE_POWER, P.ANCORA, 2),), focus=1, match_point=True, rival_already_acted=False,
        scouted=(P.REESCREVER_DESTINO,), anchored=(0, 1, 3, 4, 5),
    ),
    TacticalCase(
        "known-investida", "opening", "Investida pode escolher a carta que completa a linha de quatro espadas.",
        BUILDS["hibrida"][1], "AS 2D 4H", "KH QH JH", "KS QS", "3D JS",
        (Action(A.USE_POWER, P.INVESTIDA_ARCANA, 1),), predicted=2, seen=0,
    ),
)


def make_position(case: TacticalCase) -> LabMatchState:
    """Build an independently reproducible engine fixture without exposing its state to a policy."""
    own, other, board, known_deck = (
        [Card.from_code(face) for face in source.split()]
        for source in (case.own, case.other, case.board, case.top)
    )
    config = resolve_power_condition(GRIMOIRE_CONDITION)
    phase = next(i for i, item in enumerate(config.phases) if item.target_community_count == len(board))
    first = (case.trigger is not None and case.trigger.type == A.USE_POWER and case.trigger.power_id == P.REESCREVER_DESTINO)
    starting = (phase + (first or case.rival_already_acted)) % 2
    if case.trigger is not None and case.trigger.power_id == P.ORACULO:
        starting = phase % 2
    state = LabMatchEngine.create_match(config, case.formation, BUILDS["agressiva"][1], 9817, starting)
    hand = state.current_hand
    assert hand is not None
    hand.phase_index = phase
    hand.players[0].hand = own
    hand.players[1].hand = other
    hand.community = board
    hand.sealed_revealed_seats = [phase >= 2, phase >= 2]
    hand.anchored_community_slots = set(case.anchored)
    state.publicly_known_powers[1].update(case.scouted)
    hand.players[0].arcana = case.arcana
    hand.players[0].focus = case.focus
    hand.players[1].arcana = config.max_arcana
    hand.players[1].acted_this_phase = case.rival_already_acted and case.trigger is None
    hand.deck = known_deck + [card for card in STANDARD_DECK if card not in {*own, *other, *board, *known_deck}]
    hand.players[0].known_opponent_slots = {i: face for i, face in enumerate(other[:case.seen])}
    hand.players[0].known_deck_positions = {hand.deck_cursor + i: card
                                            for i, card in enumerate(known_deck[:case.predicted])}
    if case.match_point:
        # Synthetic readiness for a decisive hand. No previous hands are replayed.
        state.scores[0] = state.scores[1] = config.hands_to_win_match - 1
    state.assert_invariants()
    if case.trigger:
        actor, _ = LabMatchEngine.get_decision_context(state)
        LabMatchEngine.step(state, actor, case.trigger)
    return state
