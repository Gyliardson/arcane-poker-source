"""Observation tensor encoding and bijective discrete action space (49 actions) for RL.

STRICT PRIVACY GUARANTEE: encode_observation accepts ONLY AuthorizedPlayerView — never MatchState.
"""

from __future__ import annotations

from typing import List, Optional, Sequence, Tuple

import numpy as np

from arcane_poker.config.balance import (
    ALL_POWER_IDS,
    BALANCE,
    MatchModifierId,
    Phase,
    PowerId,
)
from arcane_poker.engine.actions import Action, ActionType, DecisionType
from arcane_poker.engine.cards import Card
from arcane_poker.engine.evaluator import HandCategory, evaluate_hand, evaluate_partial_cards
from arcane_poker.engine.observation import AuthorizedPlayerView

ACTION_SPACE_SIZE = 49
POWER_INDEX = {p: i for i, p in enumerate(ALL_POWER_IDS)}
MODIFIER_INDEX = {m: i for i, m in enumerate(MatchModifierId)}
PHASE_INDEX = {Phase.FLOP: 0, Phase.TURN: 1, Phase.RIVER: 2, Phase.SHOWDOWN: 2}
DECISION_INDEX = {
    DecisionType.NORMAL: 0,
    DecisionType.REACTION: 1,
    DecisionType.ESCOLHA_ARCANA: 2,
    DecisionType.ORACULO: 3,
}


def action_to_index(action: Action, view: AuthorizedPlayerView) -> int:
    """Map any legal Action to its fixed discrete index in [0, 48]."""
    t = action.type
    if t == ActionType.PASS:
        return 0
    if t == ActionType.CONCENTRATE:
        return 1
    if t == ActionType.REACT_PASS:
        return 40
    if t == ActionType.REACT_POWER:
        if action.power_id == PowerId.ESCUDO_ARCANO:
            return 41
        if action.power_id == PowerId.ANCORA:
            return 42
        raise ValueError(f"Unsupported reaction power: {action.power_id}")
    if t == ActionType.CHOOSE_ESCOLHA_ARCANA:
        assert action.secondary_index in (0, 1) and action.target_slot in (0, 1)
        return 43 + action.secondary_index * 2 + action.target_slot
    if t == ActionType.CHOOSE_ORACULO_ORDER:
        assert action.secondary_index in (0, 1)
        return 47 + action.secondary_index

    assert t == ActionType.USE_POWER and action.power_id is not None
    pid = action.power_id
    if pid == PowerId.TRANSMUTACAO:
        assert action.target_slot in (0, 1)
        return 2 + action.target_slot
    if pid == PowerId.ESCOLHA_ARCANA:
        return 4
    if pid == PowerId.REESCREVER_DESTINO:
        assert action.target_slot is not None and 0 <= action.target_slot < 5
        return 5 + action.target_slot
    if pid == PowerId.ECO_DO_PASSADO:
        assert action.target_slot in (0, 1) and action.secondary_index is not None
        disc_idx = min(3, action.secondary_index)
        return 10 + action.target_slot * 4 + disc_idx
    if pid == PowerId.OLHO_ARCANO:
        assert action.target_slot in (0, 1)
        return 18 + action.target_slot
    if pid == PowerId.PRESSAGIO:
        return 20
    if pid == PowerId.ORACULO:
        return 21
    if pid == PowerId.DESORIENTAR:
        assert action.target_slot in (0, 1)
        return 22 + action.target_slot
    if pid == PowerId.SILENCIO:
        return 24
    if pid == PowerId.ESCUDO_ARCANO:
        assert action.target_slot in (0, 1)
        return 25 + action.target_slot
    if pid == PowerId.ANCORA:
        assert action.target_slot is not None and 0 <= action.target_slot < 5
        return 27 + action.target_slot
    if pid == PowerId.ESPELHO:
        copied = view.opp_last_non_mirror_power
        if copied == PowerId.ECO_DO_PASSADO:
            assert action.target_slot in (0, 1) and action.secondary_index is not None
            offset = action.target_slot * 4 + min(3, action.secondary_index)
        elif action.target_slot is not None:
            offset = action.target_slot
        else:
            offset = 0
        return 32 + offset
    raise ValueError(f"Unmapped action: {action}")


def build_action_map_and_mask(
    view: AuthorizedPlayerView,
) -> Tuple[np.ndarray, dict[int, Action]]:
    """Return (bool mask of shape (49,), index -> legal Action dict)."""
    mask = np.zeros(ACTION_SPACE_SIZE, dtype=np.bool_)
    idx_map: dict[int, Action] = {}
    for act in view.legal_actions:
        idx = action_to_index(act, view)
        mask[idx] = True
        idx_map[idx] = act
    return mask, idx_map


def _encode_card(card: Optional[Card]) -> List[float]:
    if card is None:
        return [0.0, 0.0, 0.0, 0.0, 0.0, 0.0]
    suit_oh = [0.0, 0.0, 0.0, 0.0]
    suit_oh[int(card.suit)] = 1.0
    return [1.0, (card.rank - 2) / 12.0] + suit_oh


def _draw_potentials(cards: Sequence[Card]) -> Tuple[float, float]:
    """Compute (flush_draw_4_to_flush, straight_draw_4_in_5_window) strictly from visible cards."""
    if len(cards) < 4:
        return 0.0, 0.0
    suit_counts = [0, 0, 0, 0]
    ranks = set()
    for c in cards:
        suit_counts[int(c.suit)] += 1
        ranks.add(c.rank)
        if c.rank == 14:
            ranks.add(1)
    flush_draw = 1.0 if max(suit_counts) == 4 else 0.0
    straight_draw = 0.0
    for low in range(1, 11):
        in_win = sum(1 for r in range(low, low + 5) if r in ranks)
        if in_win == 4:
            straight_draw = 1.0
            break
    return flush_draw, straight_draw


def encode_observation(
    view: AuthorizedPlayerView,
    opponent_behavior_vec: Optional[Sequence[float]] = None,
) -> np.ndarray:
    """Encode AuthorizedPlayerView into a fixed float32 feature vector."""
    feats: List[float] = []

    # 1. Match & turn context (16 features)
    feats.append(view.scores[0] / float(BALANCE.hands_to_win_match))
    feats.append(view.scores[1] / float(BALANCE.hands_to_win_match))
    feats.append(min(1.0, view.hand_number / 10.0))
    feats.append(1.0 if view.first_actor_of_phase_is_me else 0.0)
    feats.append(view.max_powers_per_hand / 3.0)
    feats.append(view.deck_remaining_count / 52.0)

    phase_oh = [0.0, 0.0, 0.0]
    phase_oh[PHASE_INDEX[view.phase]] = 1.0
    feats.extend(phase_oh)

    dec_oh = [0.0, 0.0, 0.0, 0.0]
    if view.decision_type in DECISION_INDEX:
        dec_oh[DECISION_INDEX[view.decision_type]] = 1.0
    feats.extend(dec_oh)

    mod_oh = [0.0] * len(MatchModifierId)
    mod_oh[MODIFIER_INDEX[view.modifier_id]] = 1.0
    feats.extend(mod_oh)

    # 2. Resources & status (12 features)
    feats.extend([
        view.my_arcana / float(BALANCE.max_arcana),
        view.my_powers_used / float(max(1, view.max_powers_per_hand)),
        1.0 if view.my_concentrated else 0.0,
        1.0 if view.my_acted_this_phase else 0.0,
        float(view.my_focus),
        1.0 if view.my_silenced else 0.0,
        view.opp_arcana / float(BALANCE.max_arcana),
        view.opp_powers_used / float(max(1, view.max_powers_per_hand)),
        1.0 if view.opp_concentrated else 0.0,
        1.0 if view.opp_acted_this_phase else 0.0,
        float(view.opp_focus),
        1.0 if view.opp_silenced else 0.0,
    ])

    # 3. Power masks (5 * 12 = 60 features)
    n_p = len(ALL_POWER_IDS)
    my_eq = [0.0] * n_p
    my_used = [0.0] * n_p
    opp_known = [0.0] * n_p
    opp_used = [0.0] * n_p
    opp_last = [0.0] * n_p
    for p in view.my_equipped_powers:
        my_eq[POWER_INDEX[p]] = 1.0
    for p in view.my_used_powers:
        my_used[POWER_INDEX[p]] = 1.0
    for p in view.opp_known_powers:
        opp_known[POWER_INDEX[p]] = 1.0
    for p in view.opp_used_powers:
        opp_used[POWER_INDEX[p]] = 1.0
    if view.opp_last_non_mirror_power is not None:
        opp_last[POWER_INDEX[view.opp_last_non_mirror_power]] = 1.0
    feats.extend(my_eq)
    feats.extend(my_used)
    feats.extend(opp_known)
    feats.extend(opp_used)
    feats.extend(opp_last)

    # 4. Visible cards & protections
    # My 2 private cards (12) + shield flags (2)
    for i in range(2):
        feats.extend(_encode_card(view.my_hand[i]))
        feats.append(1.0 if i in view.my_shielded_slots else 0.0)

    # Community 5 slots (30) + anchor flags (5)
    for i in range(5):
        card = view.community[i] if i < len(view.community) else None
        feats.extend(_encode_card(card))
        feats.append(1.0 if i in view.anchored_community_slots else 0.0)

    # Opponent visible hole cards (only if legally revealed!) + shield flags (2 * 7 = 14)
    for i in range(2):
        feats.extend(_encode_card(view.opp_hand_visible[i]))
        feats.append(1.0 if i in view.opp_shielded_slots else 0.0)

    # My private discarded cards (up to 4 -> 24)
    for i in range(4):
        card = view.my_discarded_private[i] if i < len(view.my_discarded_private) else None
        feats.extend(_encode_card(card))
    feats.append(min(1.0, view.opp_discarded_private_count / 4.0))

    # Active deck predictions (offsets 0 and 1 -> 12)
    pred_by_off = {p.offset_from_top: p.card for p in view.deck_predictions}
    feats.extend(_encode_card(pred_by_off.get(0)))
    feats.extend(_encode_card(pred_by_off.get(1)))

    # Pending choice cards (2 -> 12)
    if view.pending_choice_cards is not None:
        feats.extend(_encode_card(view.pending_choice_cards[0]))
        feats.extend(_encode_card(view.pending_choice_cards[1]))
    else:
        feats.extend([0.0] * 12)

    # Pending reaction context (8 features)
    react_type = [0.0, 0.0, 0.0]
    if view.pending_reaction_power == PowerId.OLHO_ARCANO:
        react_type[0] = 1.0
    elif view.pending_reaction_power == PowerId.DESORIENTAR:
        react_type[1] = 1.0
    elif view.pending_reaction_power == PowerId.REESCREVER_DESTINO:
        react_type[2] = 1.0
    feats.extend(react_type)
    react_slot_oh = [0.0] * 5
    if view.pending_reaction_target_slot is not None and 0 <= view.pending_reaction_target_slot < 5:
        react_slot_oh[view.pending_reaction_target_slot] = 1.0
    feats.extend(react_slot_oh)

    # 5. Legal Poker Strength & Tactical Features (computed STRICTLY from visible cards!)
    my_cat_oh = [0.0] * 10
    my_strength = 0.0
    if view.my_current_eval is not None:
        my_cat_oh[int(view.my_current_eval.category)] = 1.0
        my_strength = view.my_current_eval.normalized_strength
    feats.extend(my_cat_oh)
    feats.append(my_strength)

    board_cat, board_strength = evaluate_partial_cards(view.community)
    board_cat_oh = [0.0] * 10
    board_cat_oh[int(board_cat)] = 1.0
    feats.extend(board_cat_oh)
    feats.append(board_strength)
    feats.append(my_strength - board_strength)

    # Per-hole-card contribution & draw potentials
    all_vis = list(view.my_hand) + list(view.community)
    flush_draw, straight_draw = _draw_potentials(all_vis)
    pocket_pair = 1.0 if view.my_hand[0].rank == view.my_hand[1].rank else 0.0
    suited_hole = 1.0 if view.my_hand[0].suit == view.my_hand[1].suit else 0.0

    # Does each hole card appear in my best 5 cards?
    best5_ids = {c.id for c in view.my_current_eval.best_five} if view.my_current_eval else set()
    slot0_in_best5 = 1.0 if view.my_hand[0].id in best5_ids else 0.0
    slot1_in_best5 = 1.0 if view.my_hand[1].id in best5_ids else 0.0

    # Marginal drop if we evaluate without slot 0 vs without slot 1
    _, s_no0 = evaluate_partial_cards([view.my_hand[1]] + list(view.community))
    _, s_no1 = evaluate_partial_cards([view.my_hand[0]] + list(view.community))
    slot0_marginal = max(0.0, my_strength - s_no0)
    slot1_marginal = max(0.0, my_strength - s_no1)
    feats.extend([
        flush_draw,
        straight_draw,
        pocket_pair,
        suited_hole,
        slot0_in_best5,
        slot1_in_best5,
        slot0_marginal,
        slot1_marginal,
    ])

    # Hypothetical choice evaluations (only from viewer's own visible cards!)
    choice_evals = [0.0] * 6  # 4 for Escolha Arcana + 2 for Oraculo
    if view.pending_choice_cards is not None and view.decision_type == DecisionType.ESCOLHA_ARCANA:
        for d_idx in (0, 1):
            for h_slot in (0, 1):
                new_hand = list(view.my_hand)
                new_hand[h_slot] = view.pending_choice_cards[d_idx]
                ev = evaluate_hand(new_hand + list(view.community))
                choice_evals[d_idx * 2 + h_slot] = ev.normalized_strength - my_strength
    elif view.pending_choice_cards is not None and view.decision_type == DecisionType.ORACULO:
        if len(view.community) < 5:
            ev0 = evaluate_hand(list(view.my_hand) + list(view.community) + [view.pending_choice_cards[0]])
            ev1 = evaluate_hand(list(view.my_hand) + list(view.community) + [view.pending_choice_cards[1]])
            choice_evals[4] = ev0.normalized_strength - my_strength
            choice_evals[5] = ev1.normalized_strength - my_strength
    feats.extend(choice_evals)

    # Opponent visible hand estimate (strictly from revealed opp cards + board)
    revealed_opp = [c for c in view.opp_hand_visible if c is not None]
    if revealed_opp:
        _, opp_vis_str = evaluate_partial_cards(revealed_opp + list(view.community))
        feats.extend([float(len(revealed_opp)) / 2.0, opp_vis_str - my_strength])
    else:
        feats.extend([0.0, 0.0])

    # 6. Public behavioral adaptation features (6 features)
    if opponent_behavior_vec is not None and len(opponent_behavior_vec) == 6:
        feats.extend(float(x) for x in opponent_behavior_vec)
    else:
        feats.extend([0.0] * 6)

    # 7. Legal action availability mask (49 authorized public features)
    legal_mask = [0.0] * ACTION_SPACE_SIZE
    for act in view.legal_actions:
        legal_mask[action_to_index(act, view)] = 1.0
    feats.extend(legal_mask)

    return np.asarray(feats, dtype=np.float32)


def get_obs_dim() -> int:
    """Compute exact observation dimension programmatically from a sample match."""
    from arcane_poker.engine.match_engine import MatchEngine

    s = MatchEngine.create_match(
        [PowerId.TRANSMUTACAO, PowerId.OLHO_ARCANO, PowerId.SILENCIO],
        [PowerId.ESCOLHA_ARCANA, PowerId.PRESSAGIO, PowerId.ESCUDO_ARCANO],
        match_seed=1,
    )
    v = MatchEngine.get_authorized_view(s, 0)
    return int(encode_observation(v).shape[0])


OBS_DIM: int = get_obs_dim()
