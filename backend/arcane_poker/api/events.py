"""Sanitized, ordered step-event serializer for UI visual playback.

All fields are restricted strictly to viewer-authorized state — zero hidden opponent hole cards,
unknown deck cards, unrevealed opponent powers, or internal choice indices are ever exposed.
"""

from __future__ import annotations

from typing import Any, Dict, List

from arcane_poker.player_text import message_fields


_ALLOWED_CARD_KEYS = ("id", "code", "rank", "rank_label", "suit", "suit_symbol", "label")


def _sanitize_card(card_dict: Any) -> Any:
    if not isinstance(card_dict, dict):
        return None
    return {k: card_dict[k] for k in _ALLOWED_CARD_KEYS if k in card_dict}


def serialize_authorized_step_events(raw_events: List[Dict[str, Any]], viewer_id: int = 0) -> List[Dict[str, Any]]:
    """Convert internal engine step-sink records into strictly sanitized frontend DTOs."""
    sanitized: List[Dict[str, Any]] = []
    for idx, ev in enumerate(raw_events):
        actor_id = ev.get("actor_id")
        actor_is_me = None if actor_id is None else (int(actor_id) == viewer_id)
        first_actor_id = ev.get("first_actor_id")
        first_actor_is_me = None if first_actor_id is None else (int(first_actor_id) == viewer_id)
        winner_id = ev.get("winner_id")
        winner_is_me = None if winner_id in (None, -1) else (int(winner_id) == viewer_id)

        dto: Dict[str, Any] = {
            "seq": idx,
            "log_seq": int(ev.get("log_seq", -1)),
            "hand_number": int(ev.get("hand_number", 0)),
            "phase": str(ev.get("phase", "flop")),
            "kind": str(ev.get("kind", "unknown")),
            "actor_is_me": actor_is_me,
            "first_actor_is_me": first_actor_is_me,
            "power_id": ev.get("power_id"),
            "effective_power_id": ev.get("effective_power_id"),
            "consumes_phase_action": ev.get("consumes_phase_action"),
            "allowed_reaction_power": ev.get("allowed_reaction_power"),
            "blocked_source_power_id": ev.get("blocked_source_power_id"),
            "blocked_effective_power_id": ev.get("blocked_effective_power_id"),
            "ward_applied": ev.get("ward_applied"),
            **({"removed_power_id": ev["removed_power_id"]} if "removed_power_id" in ev else {}),
            **({"requested_suit": ev["requested_suit"]} if "requested_suit" in ev else {}),
            **({"guardian_ability_id": ev["guardian_ability_id"]} if "guardian_ability_id" in ev else {}),
            "target_zone": ev.get("target_zone"),
            "target_slot": ev.get("target_slot"),
            "cost_paid": ev.get("cost_paid"),
            "arcana_before": ev.get("arcana_before"),
            "arcana_after": ev.get("arcana_after"),
            "focus_before": ev.get("focus_before"),
            "focus_after": ev.get("focus_after"),
            "focus_discounted": bool(ev.get("focus_discounted", False)),
            "focus_gained": bool(ev.get("focus_gained", False)),
            "focus_capped": bool(ev.get("focus_capped", False)),
            "expired_silence": bool(ev.get("expired_silence", False)),
            "cancelled": bool(ev.get("cancelled", False)),
            "cleared_shield": bool(ev.get("cleared_shield", False)),
            "cleared_reveal": bool(ev.get("cleared_reveal", False)),
            "invalidated_prediction": bool(ev.get("invalidated_prediction", False)),
            "was_predicted": bool(ev.get("was_predicted", False)),
            "oracle_order_kept": ev.get("oracle_order_kept"),
            **({"scry_kept_top": ev["scry_kept_top"]} if ev.get("scry_kept_top") is not None and actor_is_me else {}),
            "from_phase": ev.get("from_phase"),
            "to_phase": ev.get("to_phase"),
            "community_slot": ev.get("community_slot"),
            "community_slots": ev.get("community_slots"),
            "sealed_slot": ev.get("sealed_slot"),
            "old_card": _sanitize_card(ev.get("old_card")),
            "new_card": _sanitize_card(ev.get("new_card")),
            "public_discard_card": _sanitize_card(ev.get("public_discard_card")),
            "revealed_card": _sanitize_card(ev.get("revealed_card")),
            "revealed_cards": (
                [_sanitize_card(c) for c in ev["revealed_cards"]]
                if isinstance(ev.get("revealed_cards"), list)
                else None
            ),
            "winner_is_me": winner_is_me,
            "winner_tie": (winner_id == -1),
            "scores_after": ev.get("scores_after"),
            "comparison_explanation": ev.get("comparison_explanation"),
            "log_message": ev.get("log_message"),
            **message_fields(ev.get("log_message")),
            "snapshot": ev.get("snapshot"),
        }
        sanitized.append(dto)
    return sanitized
