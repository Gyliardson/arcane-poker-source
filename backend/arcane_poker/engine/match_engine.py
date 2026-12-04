"""Authoritative deterministic MatchEngine for Arcane Poker.

Single source of truth for all rules, all 12 powers, reactions, Focus, Silence,
Mirror, Echo, Showdown evaluation, authorized views, and deterministic replay.
"""

from __future__ import annotations

import hashlib
from typing import List, Optional, Sequence, Tuple

from arcane_poker.player_text import PlayerText
from arcane_poker.config.balance import (
    BALANCE,
    POWER_SPECS,
    MatchModifierId,
    Phase,
    PowerCategory,
    PowerId,
)
from arcane_poker.engine.actions import (
    Action,
    ActionType,
    DecisionType,
    IllegalActionError,
    PendingChoice,
    PendingEffect,
    PowerAvailability,
)
from arcane_poker.engine.cards import Card, create_shuffled_deck
from arcane_poker.engine.evaluator import compare_hands, evaluate_hand
from arcane_poker.engine.observation import AuthorizedDeckPrediction, AuthorizedPlayerView
from arcane_poker.engine.state import (
    HandResult,
    HandState,
    MatchState,
    PlayerHandState,
    PublicLogEntry,
)


def _derive_hand_seed(match_seed: int, hand_number: int) -> int:
    digest = hashlib.sha256(f"arcane-poker:{match_seed}:hand:{hand_number}".encode()).digest()
    return int.from_bytes(digest[:8], "big")


class MatchEngine:
    """Stateless authoritative rules engine operating on MatchState."""

    @classmethod
    def create_match(
        cls,
        p0_powers: Sequence[PowerId],
        p1_powers: Sequence[PowerId],
        match_seed: int,
        starting_player: int = 0,
        modifier_id: MatchModifierId = MatchModifierId.NONE,
        p1_initial_scouted_powers: Sequence[PowerId] = (),
        p0_initial_scouted_powers: Sequence[PowerId] = (),
        event_sink: Optional[List[dict]] = None,
        event_viewer_id: Optional[int] = None,
    ) -> MatchState:
        p0_tuple = tuple(p0_powers)
        p1_tuple = tuple(p1_powers)
        if len(set(p0_tuple)) != len(p0_tuple) or len(set(p1_tuple)) != len(p1_tuple):
            raise ValueError("Equipped powers must be distinct per player.")
        if not (1 <= len(p0_tuple) <= BALANCE.equipped_slots) or not (
            1 <= len(p1_tuple) <= BALANCE.equipped_slots
        ):
            raise ValueError(f"Each player must equip 1..{BALANCE.equipped_slots} powers.")

        state = MatchState(
            match_seed=match_seed,
            starting_player=starting_player % 2,
            equipped_powers=(p0_tuple, p1_tuple),
            modifier_id=modifier_id,
            publicly_known_powers=(
                set(p0_initial_scouted_powers),
                set(p1_initial_scouted_powers),
            ),
        )
        cls._deal_hand(
            state,
            hand_number=0,
            event_sink=event_sink,
            event_viewer_id=event_viewer_id,
        )
        state.assert_invariants()
        return state

    @classmethod
    def _emit_event(
        cls,
        state: MatchState,
        event_sink: Optional[List[dict]],
        event_viewer_id: Optional[int],
        kind: str,
        **payload,
    ) -> None:
        if event_sink is None:
            return
        h = state.current_hand
        item = {
            "seq": len(event_sink),
            "log_seq": state.public_log[-1].seq if state.public_log else -1,
            "hand_number": state.hand_number,
            "phase": h.phase.value if h else Phase.FLOP.value,
            "kind": kind,
            **payload,
        }
        if event_viewer_id in (0, 1):
            item["snapshot"] = cls.get_authorized_view(state, event_viewer_id).to_step_snapshot_dict()
        event_sink.append(item)

    @classmethod
    def _deal_hand(
        cls,
        state: MatchState,
        hand_number: int,
        event_sink: Optional[List[dict]] = None,
        event_viewer_id: Optional[int] = None,
    ) -> None:
        hand_seed = _derive_hand_seed(state.match_seed, hand_number)
        deck = create_shuffled_deck(hand_seed)

        p0_hand = [deck.pop(0), deck.pop(0)]
        p1_hand = [deck.pop(0), deck.pop(0)]
        community = [deck.pop(0), deck.pop(0), deck.pop(0)]  # Flop: 3 cards, no burn

        first_actor = (state.starting_player + hand_number) % 2
        p0 = PlayerHandState(
            player_id=0,
            hand=p0_hand,
            arcana=state.starting_arcana,
            focus=state.starting_focus,
        )
        p1 = PlayerHandState(
            player_id=1,
            hand=p1_hand,
            arcana=state.starting_arcana,
            focus=state.starting_focus,
        )

        state.hand_number = hand_number
        state.awaiting_next_hand = False
        state.current_hand = HandState(
            hand_number=hand_number,
            hand_seed=hand_seed,
            phase=Phase.FLOP,
            first_actor_of_hand=first_actor,
            deck=deck,
            deck_cursor=0,
            community=community,
            players=(p0, p1),
        )
        cls._log(
            state,
            actor_id=None,
            event_type="hand_start",
            message=PlayerText(
                "chronicle.handStart",
                f"Mão #{hand_number + 1} iniciada no Flop. Prioridade: {'Jogador' if first_actor == 0 else 'Adversário'}.",
                number=hand_number + 1, firstActorSeat=first_actor,
            ),
        )
        cls._emit_event(
            state,
            event_sink,
            event_viewer_id,
            "hand_start",
            actor_id=None,
            first_actor_id=first_actor,
            log_message=state.public_log[-1].message,
        )

    @classmethod
    def start_next_hand(
        cls,
        state: MatchState,
        event_sink: Optional[List[dict]] = None,
        event_viewer_id: Optional[int] = None,
    ) -> None:
        if state.is_finished:
            raise IllegalActionError("Match is already finished.")
        if not state.awaiting_next_hand:
            raise IllegalActionError("Current hand is still in progress.")
        cls._deal_hand(
            state,
            state.hand_number + 1,
            event_sink=event_sink,
            event_viewer_id=event_viewer_id,
        )
        state.assert_invariants()

    @classmethod
    def get_decision_context(cls, state: MatchState) -> Tuple[Optional[int], DecisionType]:
        if state.is_finished:
            return None, DecisionType.MATCH_COMPLETE
        if state.awaiting_next_hand or state.current_hand is None or state.current_hand.finished:
            return None, DecisionType.HAND_COMPLETE
        h = state.current_hand
        if h.pending_choice is not None:
            return h.pending_choice.actor_id, h.pending_choice.choice_type
        if h.pending_effect is not None:
            return h.pending_effect.reactor_id, DecisionType.REACTION
        first = h.first_actor_of_phase()
        second = 1 - first
        if not h.players[first].acted_this_phase:
            return first, DecisionType.NORMAL
        if not h.players[second].acted_this_phase:
            return second, DecisionType.NORMAL
        return None, DecisionType.HAND_COMPLETE

    @classmethod
    def _effective_cost(
        cls,
        state: MatchState,
        player_id: int,
        power_id: PowerId,
        copied_power_id: Optional[PowerId] = None,
    ) -> Tuple[int, bool]:
        """Return (effective_cost, focus_discounted)."""
        h = state.current_hand
        assert h is not None
        p = h.players[player_id]
        if power_id == PowerId.ESPELHO:
            if copied_power_id is None:
                return BALANCE.mirror_min_cost, False
            # Spec: Espelho effective cost can never be below original power cost or 2.
            return max(BALANCE.mirror_min_cost, POWER_SPECS[copied_power_id].base_cost), False
        spec = POWER_SPECS[power_id]
        if spec.category == PowerCategory.MANIPULATION and p.focus > 0:
            discounted = max(BALANCE.min_power_cost, spec.base_cost - BALANCE.focus_discount)
            return discounted, discounted < spec.base_cost
        return spec.base_cost, False

    @classmethod
    def _opponent_has_future_magic_opportunity(cls, state: MatchState, actor_id: int) -> bool:
        """Check whether opponent still has a future normal action opportunity where magic could be cast."""
        h = state.current_hand
        assert h is not None
        opp_id = 1 - actor_id
        opp = h.players[opp_id]
        if opp.powers_used_this_hand >= state.max_powers_per_hand:
            return False
        if not opp.acted_this_phase:
            return True
        if h.phase in (Phase.FLOP, Phase.TURN):
            return True
        return False

    @classmethod
    def _legal_actions_for_effective_power(
        cls,
        state: MatchState,
        player_id: int,
        source_power_id: PowerId,
        effective_power_id: PowerId,
    ) -> Tuple[List[Action], Optional[str]]:
        """Compute legal Action objects for activating source_power_id with effective_power_id's rules."""
        h = state.current_hand
        assert h is not None
        p = h.players[player_id]
        opp = h.players[1 - player_id]
        spec = POWER_SPECS[effective_power_id]

        if h.phase not in spec.valid_phases:
            order = {Phase.FLOP: 0, Phase.TURN: 1, Phase.RIVER: 2, Phase.SHOWDOWN: 3}
            phases_str = ", ".join(ph.value.capitalize() for ph in sorted(spec.valid_phases, key=lambda x: order[x]))
            return [], PlayerText("availability.wrongPhase", f"Disponível apenas nas fases: {phases_str}.")

        actions: List[Action] = []

        if effective_power_id == PowerId.TRANSMUTACAO:
            if len(h.deck) < 1:
                return [], PlayerText("availability.deckTooSmall", "Baralho sem cartas suficientes.")
            actions = [
                Action(ActionType.USE_POWER, source_power_id, target_slot=s) for s in (0, 1)
            ]
        elif effective_power_id == PowerId.ESCOLHA_ARCANA:
            if len(h.deck) < 2:
                return [], PlayerText("availability.needsTwoDeckCards", "Baralho sem cartas suficientes para comprar duas cartas.")
            actions = [Action(ActionType.USE_POWER, source_power_id)]
        elif effective_power_id == PowerId.REESCREVER_DESTINO:
            if len(h.deck) < 1:
                return [], PlayerText("availability.deckTooSmall", "Baralho sem cartas suficientes.")
            unanchored = [i for i in range(len(h.community)) if i not in h.anchored_community_slots]
            if not unanchored:
                return [], PlayerText("availability.boardAnchored", "Todas as cartas comunitárias reveladas estão ancoradas.")
            actions = [
                Action(ActionType.USE_POWER, source_power_id, target_slot=i) for i in unanchored
            ]
        elif effective_power_id == PowerId.ECO_DO_PASSADO:
            if not p.discarded_private:
                return [], PlayerText("availability.noPrivateDiscard", "Nenhuma carta privada descartada nesta mão para recuperar.")
            for slot in (0, 1):
                for disc_idx in range(len(p.discarded_private)):
                    actions.append(
                        Action(
                            ActionType.USE_POWER,
                            source_power_id,
                            target_slot=slot,
                            secondary_index=disc_idx,
                        )
                    )
        elif effective_power_id == PowerId.OLHO_ARCANO:
            valid_slots = [
                s
                for s in (0, 1)
                if s not in p.known_opponent_slots and s not in opp.shielded_slots
            ]
            if not valid_slots:
                return [], PlayerText("availability.noUnknownUnprotectedRivalCard", "Nenhuma carta adversária desconhecida e desprotegida disponível.")
            actions = [
                Action(ActionType.USE_POWER, source_power_id, target_slot=s) for s in valid_slots
            ]
        elif effective_power_id == PowerId.PRESSAGIO:
            if len(h.deck) < 1:
                return [], PlayerText("availability.deckEmpty", "Baralho vazio.")
            actions = [Action(ActionType.USE_POWER, source_power_id)]
        elif effective_power_id == PowerId.ORACULO:
            if len(h.deck) < 2:
                return [], PlayerText("availability.needsTwoDeckCards", "Baralho sem duas cartas disponíveis.")
            actions = [Action(ActionType.USE_POWER, source_power_id)]
        elif effective_power_id == PowerId.DESORIENTAR:
            valid_slots = [s for s in (0, 1) if s not in opp.shielded_slots]
            if not valid_slots:
                return [], PlayerText("availability.rivalHandShielded", "Todas as cartas privadas do adversário estão protegidas por Escudo Arcano.")
            if len(h.deck) < 1:
                return [], PlayerText("availability.deckTooSmall", "Baralho sem cartas suficientes.")
            actions = [
                Action(ActionType.USE_POWER, source_power_id, target_slot=s) for s in valid_slots
            ]
        elif effective_power_id == PowerId.SILENCIO:
            if opp.silenced:
                return [], PlayerText("availability.rivalSilenced", "O adversário já está sob efeito de Silêncio.")
            if not cls._opponent_has_future_magic_opportunity(state, player_id):
                if opp.powers_used_this_hand >= state.max_powers_per_hand:
                    return [], PlayerText("availability.rivalHandLimit", "O adversário não possui oportunidade futura nesta mão (já atingiu o limite de poderes).")
                return [], PlayerText("availability.noRivalCastRemaining", "O adversário não possui oportunidade futura válida de magia nesta mão.")
            actions = [Action(ActionType.USE_POWER, source_power_id)]
        elif effective_power_id == PowerId.ESCUDO_ARCANO:
            unshielded = [s for s in (0, 1) if s not in p.shielded_slots]
            if not unshielded:
                return [], PlayerText("availability.myHandShielded", "Todas as suas cartas privadas já estão protegidas.")
            actions = [
                Action(ActionType.USE_POWER, source_power_id, target_slot=s) for s in unshielded
            ]
        elif effective_power_id == PowerId.ANCORA:
            unanchored = [i for i in range(len(h.community)) if i not in h.anchored_community_slots]
            if not unanchored:
                return [], PlayerText("availability.boardAnchored", "Todas as cartas comunitárias já estão ancoradas.")
            actions = [
                Action(ActionType.USE_POWER, source_power_id, target_slot=i) for i in unanchored
            ]
        else:
            return [], PlayerText("availability.mirrorRecursion", "Poder não pode ser copiado recursivamente.")

        return actions, None

    @classmethod
    def get_power_availability(cls, state: MatchState, player_id: int) -> List[PowerAvailability]:
        """Compute full availability & Portuguese disabled reasons for every equipped power."""
        h = state.current_hand
        if h is None:
            return []
        active_player, decision_type = cls.get_decision_context(state)
        p = h.players[player_id]
        opp = h.players[1 - player_id]
        results: List[PowerAvailability] = []

        for pid in state.equipped_powers[player_id]:
            copied_id = opp.last_non_mirror_power if pid == PowerId.ESPELHO else None
            cost, discounted = cls._effective_cost(state, player_id, pid, copied_id)

            # Handle reaction window availability
            if decision_type == DecisionType.REACTION and active_player == player_id:
                pe = h.pending_effect
                assert pe is not None
                if pid == pe.allowed_reaction_power:
                    if pid in p.used_powers:
                        results.append(
                            PowerAvailability(pid, False, cost, False, None, PlayerText("availability.powerAlreadyUsed", "Já utilizado nesta mão."))
                        )
                    elif p.silenced:
                        results.append(
                            PowerAvailability(pid, False, cost, False, None, PlayerText("availability.silencedReaction", "Bloqueado por Silêncio."))
                        )
                    elif p.powers_used_this_hand >= state.max_powers_per_hand:
                        results.append(
                            PowerAvailability(pid, False, cost, False, None, PlayerText("availability.handLimit", "Limite de poderes da mão atingido."))
                        )
                    elif p.arcana < cost:
                        results.append(
                            PowerAvailability(pid, False, cost, False, None, PlayerText("availability.insufficientArcanaReaction", f"Arcana insuficiente (precisa {cost}).", cost=cost))
                        )
                    else:
                        act = Action(ActionType.REACT_POWER, pid, target_slot=pe.target_slot)
                        results.append(PowerAvailability(pid, True, cost, False, None, None, (act,)))
                else:
                    results.append(
                        PowerAvailability(
                            pid, False, cost, discounted, copied_id, PlayerText("availability.incompatibleReaction", "Apenas a reação defensiva compatível pode responder agora.")
                        )
                    )
                continue

            if decision_type != DecisionType.NORMAL or active_player != player_id:
                reason = PlayerText("availability.pendingResolution", "Aguardando resolução pendente.") if active_player == player_id else PlayerText("availability.notYourTurn", "Não é seu turno de ação.")
                results.append(
                    PowerAvailability(
                        pid,
                        False,
                        cost,
                        discounted,
                        copied_id,
                        reason,
                        consumes_phase_action=POWER_SPECS[copied_id if pid == PowerId.ESPELHO and copied_id else pid].consumes_phase_action,
                    )
                )
                continue

            if pid == PowerId.ESPELHO:
                effective_id = copied_id
            else:
                effective_id = pid
            consumes_phase = (
                POWER_SPECS[effective_id].consumes_phase_action if effective_id is not None else True
            )

            if pid in p.used_powers:
                results.append(
                    PowerAvailability(
                        pid, False, cost, discounted, copied_id, PlayerText("availability.powerAlreadyUsed", "Já utilizado nesta mão."),
                        consumes_phase_action=consumes_phase,
                    )
                )
                continue
            if p.powers_used_this_hand >= state.max_powers_per_hand:
                results.append(
                    PowerAvailability(
                        pid, False, cost, discounted, copied_id,
                        PlayerText("availability.handLimitCount", f"Limite de {state.max_powers_per_hand} poderes por mão atingido.", count=state.max_powers_per_hand),
                        consumes_phase_action=consumes_phase,
                    )
                )
                continue
            if p.silenced:
                results.append(
                    PowerAvailability(
                        pid, False, cost, discounted, copied_id,
                        PlayerText("availability.silencedTurn", "Silenciado nesta oportunidade (apenas Passar ou Concentrar)."),
                        consumes_phase_action=consumes_phase,
                    )
                )
                continue

            if pid == PowerId.ESPELHO and copied_id is None:
                results.append(
                    PowerAvailability(
                        pid, False, cost, False, None,
                        PlayerText("availability.noRivalPowerToCopy", "O adversário ainda não usou um poder copiável nesta mão."),
                        consumes_phase_action=True,
                    )
                )
                continue

            assert effective_id is not None
            if consumes_phase and p.normal_powers_this_phase >= BALANCE.max_powers_per_phase:
                results.append(
                    PowerAvailability(
                        pid, False, cost, discounted, copied_id,
                        PlayerText("availability.normalPhaseLimit", f"Limite de {BALANCE.max_powers_per_phase} poder normal por fase atingido.", count=BALANCE.max_powers_per_phase),
                        consumes_phase_action=True,
                    )
                )
                continue
            if not consumes_phase and p.prep_powers_this_phase >= 1:
                results.append(
                    PowerAvailability(
                        pid, False, cost, discounted, copied_id,
                        PlayerText("availability.prepPhaseLimit", "Limite de 1 preparo instantâneo por fase atingido."),
                        consumes_phase_action=False,
                    )
                )
                continue

            if p.arcana < cost:
                results.append(
                    PowerAvailability(
                        pid, False, cost, discounted, copied_id, PlayerText("availability.insufficientArcana", f"Arcana insuficiente ({p.arcana}/{cost}).", balance=p.arcana, cost=cost),
                        consumes_phase_action=consumes_phase,
                    )
                )
                continue

            acts, reason = cls._legal_actions_for_effective_power(state, player_id, pid, effective_id)
            if not acts:
                results.append(
                    PowerAvailability(
                        pid, False, cost, discounted, copied_id, reason,
                        consumes_phase_action=consumes_phase,
                    )
                )
            else:
                results.append(
                    PowerAvailability(
                        pid, True, cost, discounted, copied_id, None, tuple(acts),
                        consumes_phase_action=consumes_phase,
                    )
                )

        return results

    @classmethod
    def _can_concentrate(cls, state: MatchState, player_id: int) -> Tuple[bool, Optional[str]]:
        active_player, decision_type = cls.get_decision_context(state)
        if decision_type != DecisionType.NORMAL or active_player != player_id:
            return False, PlayerText("availability.concentrateTiming", "Disponível apenas em sua oportunidade normal.")
        h = state.current_hand
        assert h is not None
        p = h.players[player_id]
        if p.concentrated_this_hand:
            return False, PlayerText("availability.concentrateUsed", "Concentrar já foi usado nesta mão.")
        if p.arcana >= BALANCE.max_arcana:
            return False, PlayerText("availability.arcanaFull", f"Arcana já está no máximo ({BALANCE.max_arcana}).", limit=BALANCE.max_arcana)
        return True, None

    @classmethod
    def get_legal_actions(cls, state: MatchState, player_id: int) -> List[Action]:
        active_player, decision_type = cls.get_decision_context(state)
        if active_player != player_id or state.current_hand is None:
            return []
        h = state.current_hand

        if decision_type == DecisionType.ESCOLHA_ARCANA:
            return [
                Action(ActionType.CHOOSE_ESCOLHA_ARCANA, target_slot=slot, secondary_index=drawn_idx)
                for drawn_idx in (0, 1)
                for slot in (0, 1)
            ]

        if decision_type == DecisionType.ORACULO:
            return [
                Action(ActionType.CHOOSE_ORACULO_ORDER, secondary_index=0),
                Action(ActionType.CHOOSE_ORACULO_ORDER, secondary_index=1),
            ]

        if decision_type == DecisionType.REACTION:
            pe = h.pending_effect
            assert pe is not None
            actions = [Action(ActionType.REACT_PASS)]
            for pa in cls.get_power_availability(state, player_id):
                if pa.available:
                    actions.extend(pa.legal_actions)
            return actions

        if decision_type == DecisionType.NORMAL:
            actions: List[Action] = [Action(ActionType.PASS)]
            can_conc, _ = cls._can_concentrate(state, player_id)
            if can_conc:
                actions.append(Action(ActionType.CONCENTRATE))
            for pa in cls.get_power_availability(state, player_id):
                if pa.available:
                    actions.extend(pa.legal_actions)
            return actions

        return []

    @classmethod
    def _can_defender_react(
        cls,
        state: MatchState,
        defender_id: int,
        effective_power_id: PowerId,
    ) -> Optional[PowerId]:
        """Return reactive PowerId if defender can legally react to effective_power_id, else None."""
        h = state.current_hand
        assert h is not None
        defender = h.players[defender_id]
        if defender.acted_this_phase:
            return None
        if defender.silenced:
            return None
        if defender.powers_used_this_hand >= state.max_powers_per_hand:
            return None

        if effective_power_id in (PowerId.OLHO_ARCANO, PowerId.DESORIENTAR):
            candidate = PowerId.ESCUDO_ARCANO
        elif effective_power_id == PowerId.REESCREVER_DESTINO:
            candidate = PowerId.ANCORA
        else:
            return None

        if candidate not in state.equipped_powers[defender_id]:
            return None
        if candidate in defender.used_powers:
            return None
        cost = POWER_SPECS[candidate].base_cost
        if defender.arcana < cost:
            return None
        return candidate

    @classmethod
    def step(
        cls,
        state: MatchState,
        player_id: int,
        action: Action,
        event_sink: Optional[List[dict]] = None,
        event_viewer_id: Optional[int] = None,
    ) -> None:
        """Validate and execute one atomic action deterministically.

        Raises IllegalActionError without modifying state if action is illegal.
        """
        legal = cls.get_legal_actions(state, player_id)
        if action not in legal:
            raise IllegalActionError(
                f"Illegal action {action} for player {player_id}. Legal actions: {legal}"
            )

        assert state.current_hand is not None
        h = state.current_hand
        p = h.players[player_id]
        opp_id = 1 - player_id
        opp = h.players[opp_id]

        state.action_trace.append((player_id, action.to_dict()))
        actor_label = "Jogador" if player_id == 0 else "Adversário"

        if action.type == ActionType.PASS:
            p.acted_this_phase = True
            expired_silence = p.silenced
            if p.silenced:
                p.silenced = False
                cls._log(state, player_id, "pass", PlayerText("chronicle.passSilenceEnded", f"{actor_label} passou (Silêncio expirado)."))
            else:
                cls._log(state, player_id, "pass", PlayerText("chronicle.pass", f"{actor_label} passou."))
            cls._emit_event(
                state,
                event_sink,
                event_viewer_id,
                "pass",
                actor_id=player_id,
                expired_silence=expired_silence,
                log_message=state.public_log[-1].message,
            )
            cls._advance_if_phase_complete(state, event_sink=event_sink, event_viewer_id=event_viewer_id)

        elif action.type == ActionType.CONCENTRATE:
            arcana_before = p.arcana
            p.arcana = min(BALANCE.max_arcana, p.arcana + BALANCE.concentrate_gain)
            p.concentrated_this_hand = True
            p.acted_this_phase = True
            expired_silence = p.silenced
            if p.silenced:
                p.silenced = False
                cls._log(
                    state,
                    player_id,
                    "concentrate",
                    PlayerText("chronicle.concentrate", f"{actor_label} concentrou (+1 Arcana, agora {p.arcana}; Silêncio expirado).", gain=1, balance=p.arcana, focusSpent=0, silenceEnded=True),
                )
            else:
                cls._log(
                    state,
                    player_id,
                    "concentrate",
                    PlayerText("chronicle.concentrate", f"{actor_label} concentrou (+1 Arcana, agora {p.arcana}).", gain=1, balance=p.arcana, focusSpent=0, silenceEnded=False),
                )
            cls._emit_event(
                state,
                event_sink,
                event_viewer_id,
                "concentrate",
                actor_id=player_id,
                arcana_before=arcana_before,
                arcana_after=p.arcana,
                expired_silence=expired_silence,
                log_message=state.public_log[-1].message,
            )
            cls._advance_if_phase_complete(state, event_sink=event_sink, event_viewer_id=event_viewer_id)

        elif action.type == ActionType.USE_POWER:
            assert action.power_id is not None
            source_pid = action.power_id
            copied_id = opp.last_non_mirror_power if source_pid == PowerId.ESPELHO else None
            effective_pid = copied_id if source_pid == PowerId.ESPELHO else source_pid
            assert effective_pid is not None
            effective_consumes_phase = POWER_SPECS[effective_pid].consumes_phase_action

            cost, focus_discounted = cls._effective_cost(state, player_id, source_pid, copied_id)
            arcana_before = p.arcana
            focus_before = p.focus
            p.arcana -= cost
            if focus_discounted:
                p.focus = 0
            p.used_powers.add(source_pid)
            p.powers_used_this_hand += 1
            if effective_consumes_phase:
                p.acted_this_phase = True
                p.normal_powers_this_phase += 1
            else:
                p.prep_powers_this_phase += 1
            state.publicly_known_powers[player_id].add(source_pid)

            if source_pid != PowerId.ESPELHO:
                p.last_non_mirror_power = source_pid

            power_name = POWER_SPECS[source_pid].name
            if source_pid == PowerId.ESPELHO:
                power_name = f"Espelho ({POWER_SPECS[effective_pid].name})"

            # Check if defender can legally open a defensive reaction window
            reaction_power = cls._can_defender_react(state, opp_id, effective_pid)
            if reaction_power is not None and action.target_slot is not None:
                h.pending_effect = PendingEffect(
                    actor_id=player_id,
                    source_power_id=source_pid,
                    effective_power_id=effective_pid,
                    target_slot=action.target_slot,
                    reactor_id=opp_id,
                    allowed_reaction_power=reaction_power,
                    cost_paid=cost,
                )
                cls._log(
                    state,
                    player_id,
                    "power_announced",
                    PlayerText("chronicle.powerAnnounced", f"{actor_label} anunciou {power_name} (custo {cost}). Janela de reação aberta!", cost=cost),
                    power_id=source_pid,
                    effective_power_id=effective_pid,
                    target_slot=action.target_slot,
                )
                tzone = (
                    "board"
                    if effective_pid == PowerId.REESCREVER_DESTINO
                    else ("opp_hand" if player_id == 0 else "my_hand")
                )
                cls._emit_event(
                    state,
                    event_sink,
                    event_viewer_id,
                    "power_announced",
                    actor_id=player_id,
                    power_id=source_pid.value,
                    effective_power_id=effective_pid.value,
                    allowed_reaction_power=reaction_power.value,
                    target_zone=tzone,
                    target_slot=action.target_slot,
                    cost_paid=cost,
                    arcana_before=arcana_before,
                    arcana_after=p.arcana,
                    focus_before=focus_before,
                    focus_after=p.focus,
                    focus_discounted=focus_discounted,
                    log_message=state.public_log[-1].message,
                )
            else:
                cls._resolve_power_effect(
                    state,
                    actor_id=player_id,
                    source_power_id=source_pid,
                    effective_power_id=effective_pid,
                    target_slot=action.target_slot,
                    secondary_index=action.secondary_index,
                    cost_paid=cost,
                    arcana_before=arcana_before,
                    focus_before=focus_before,
                    focus_discounted=focus_discounted,
                    consumes_phase_action=effective_consumes_phase,
                    event_sink=event_sink,
                    event_viewer_id=event_viewer_id,
                )
                if h.pending_choice is None:
                    cls._advance_if_phase_complete(state, event_sink=event_sink, event_viewer_id=event_viewer_id)

        elif action.type == ActionType.REACT_PASS:
            pe = h.pending_effect
            assert pe is not None
            h.pending_effect = None
            cls._log(
                state,
                player_id,
                "reaction_passed",
                PlayerText("chronicle.reactionPassed", f"{actor_label} não reagiu ao efeito pendente."),
            )
            cls._emit_event(
                state,
                event_sink,
                event_viewer_id,
                "reaction_passed",
                actor_id=player_id,
                power_id=pe.source_power_id.value,
                effective_power_id=pe.effective_power_id.value,
                target_slot=pe.target_slot,
                log_message=state.public_log[-1].message,
            )
            attacker = h.players[pe.actor_id]
            cls._resolve_power_effect(
                state,
                actor_id=pe.actor_id,
                source_power_id=pe.source_power_id,
                effective_power_id=pe.effective_power_id,
                target_slot=pe.target_slot,
                secondary_index=None,
                cost_paid=pe.cost_paid,
                arcana_before=attacker.arcana,
                focus_before=attacker.focus,
                focus_discounted=False,
                consumes_phase_action=POWER_SPECS[pe.effective_power_id].consumes_phase_action,
                event_sink=event_sink,
                event_viewer_id=event_viewer_id,
                cost_already_charged=True,
            )
            if h.pending_choice is None:
                cls._advance_if_phase_complete(state, event_sink=event_sink, event_viewer_id=event_viewer_id)

        elif action.type == ActionType.REACT_POWER:
            pe = h.pending_effect
            assert pe is not None
            assert action.power_id == pe.allowed_reaction_power
            react_pid = action.power_id
            cost = POWER_SPECS[react_pid].base_cost
            arcana_before = p.arcana

            p.arcana -= cost
            p.used_powers.add(react_pid)
            p.powers_used_this_hand += 1
            p.acted_this_phase = True
            p.normal_powers_this_phase += 1
            p.last_non_mirror_power = react_pid
            state.publicly_known_powers[player_id].add(react_pid)

            if react_pid == PowerId.ESCUDO_ARCANO:
                p.shielded_slots.add(pe.target_slot)
                ward_applied = "shield"
                tzone = "my_hand" if player_id == 0 else "opp_hand"
            elif react_pid == PowerId.ANCORA:
                h.anchored_community_slots.add(pe.target_slot)
                ward_applied = "anchor"
                tzone = "board"
            else:
                ward_applied = None
                tzone = None

            h.pending_effect = None
            cls._log(
                state,
                player_id,
                "reaction_blocked",
                PlayerText("chronicle.reactionBlocked", f"{actor_label} reagiu com {POWER_SPECS[react_pid].name} (custo {cost}) e bloqueou {POWER_SPECS[pe.effective_power_id].name}!", cost=cost),
                power_id=react_pid,
                effective_power_id=pe.effective_power_id,
                target_slot=pe.target_slot,
                cancelled=True,
            )
            cls._emit_event(
                state,
                event_sink,
                event_viewer_id,
                "reaction_blocked",
                actor_id=player_id,
                power_id=react_pid.value,
                effective_power_id=react_pid.value,
                blocked_source_power_id=pe.source_power_id.value,
                blocked_effective_power_id=pe.effective_power_id.value,
                target_zone=tzone,
                target_slot=pe.target_slot,
                ward_applied=ward_applied,
                cost_paid=cost,
                arcana_before=arcana_before,
                arcana_after=p.arcana,
                cancelled=True,
                log_message=state.public_log[-1].message,
            )
            cls._advance_if_phase_complete(state, event_sink=event_sink, event_viewer_id=event_viewer_id)

        elif action.type == ActionType.CHOOSE_ESCOLHA_ARCANA:
            pc = h.pending_choice
            assert pc is not None and pc.choice_type == DecisionType.ESCOLHA_ARCANA
            assert action.target_slot in (0, 1) and action.secondary_index in (0, 1)
            chosen_card = pc.cards[action.secondary_index]
            discarded_drawn = pc.cards[1 - action.secondary_index]
            old_private = p.hand[action.target_slot]

            had_shield = action.target_slot in p.shielded_slots
            had_reveal = action.target_slot in opp.known_opponent_slots
            p.hand[action.target_slot] = chosen_card
            p.discarded_private.append(old_private)
            h.public_discard.append(discarded_drawn)
            # Replacing own private card clears shield on that card and invalidates opponent's reveal
            p.shielded_slots.discard(action.target_slot)
            opp.known_opponent_slots.pop(action.target_slot, None)

            h.pending_choice = None
            cls._log(
                state,
                player_id,
                "power_resolved",
                PlayerText("chronicle.choiceResolved", f"{actor_label} concluiu Escolha Arcana, substituindo sua carta privada #{action.target_slot + 1}.", slot=action.target_slot + 1),
                power_id=pc.source_power_id,
                effective_power_id=PowerId.ESCOLHA_ARCANA,
                target_slot=action.target_slot,
            )
            tzone = "my_hand" if player_id == 0 else "opp_hand"
            is_viewer_actor = (event_viewer_id is None or player_id == event_viewer_id)
            cls._emit_event(
                state,
                event_sink,
                event_viewer_id,
                "power_resolved",
                actor_id=player_id,
                power_id=pc.source_power_id.value,
                effective_power_id=PowerId.ESCOLHA_ARCANA.value,
                consumes_phase_action=True,
                target_zone=tzone,
                target_slot=action.target_slot,
                old_card=old_private.to_dict() if is_viewer_actor else None,
                new_card=chosen_card.to_dict() if is_viewer_actor else None,
                public_discard_card=discarded_drawn.to_dict(),
                cleared_shield=had_shield,
                cleared_reveal=had_reveal,
                log_message=state.public_log[-1].message,
            )
            cls._advance_if_phase_complete(state, event_sink=event_sink, event_viewer_id=event_viewer_id)

        elif action.type == ActionType.CHOOSE_ORACULO_ORDER:
            pc = h.pending_choice
            assert pc is not None and pc.choice_type == DecisionType.ORACULO
            assert action.secondary_index in (0, 1)
            invalidated_for_viewer = False
            if action.secondary_index == 1:
                h.deck[0], h.deck[1] = h.deck[1], h.deck[0]
                had_c0 = h.deck_cursor in opp.known_deck_positions
                had_c1 = (h.deck_cursor + 1) in opp.known_deck_positions
                opp.known_deck_positions.pop(h.deck_cursor, None)
                opp.known_deck_positions.pop(h.deck_cursor + 1, None)
                if event_viewer_id == opp_id and (had_c0 or had_c1):
                    invalidated_for_viewer = True
            p.known_deck_positions[h.deck_cursor] = h.deck[0]
            p.known_deck_positions[h.deck_cursor + 1] = h.deck[1]
            h.pending_choice = None
            cls._log(
                state,
                player_id,
                "power_resolved",
                PlayerText("chronicle.oracleResolved", f"{actor_label} concluiu Oráculo e definiu a ordem das duas próximas cartas do baralho."),
                power_id=pc.source_power_id,
                effective_power_id=PowerId.ORACULO,
            )
            is_viewer_actor = (event_viewer_id is None or player_id == event_viewer_id)
            cls._emit_event(
                state,
                event_sink,
                event_viewer_id,
                "power_resolved",
                actor_id=player_id,
                power_id=pc.source_power_id.value,
                effective_power_id=PowerId.ORACULO.value,
                consumes_phase_action=True,
                target_zone="deck",
                oracle_order_kept=(action.secondary_index == 0) if is_viewer_actor else None,
                invalidated_prediction=invalidated_for_viewer,
                log_message=state.public_log[-1].message,
            )
            cls._advance_if_phase_complete(state, event_sink=event_sink, event_viewer_id=event_viewer_id)

        state.assert_invariants()

    @classmethod
    def _draw_top(cls, h: HandState) -> Card:
        card = h.deck.pop(0)
        h.deck_cursor += 1
        return card

    @classmethod
    def _resolve_power_effect(
        cls,
        state: MatchState,
        actor_id: int,
        source_power_id: PowerId,
        effective_power_id: PowerId,
        target_slot: Optional[int],
        secondary_index: Optional[int],
        cost_paid: Optional[int],
        arcana_before: Optional[int] = None,
        focus_before: Optional[int] = None,
        focus_discounted: bool = False,
        consumes_phase_action: bool = True,
        event_sink: Optional[List[dict]] = None,
        event_viewer_id: Optional[int] = None,
        cost_already_charged: bool = False,
    ) -> None:
        h = state.current_hand
        assert h is not None
        p = h.players[actor_id]
        opp_id = 1 - actor_id
        opp = h.players[opp_id]
        actor_label = "Jogador" if actor_id == 0 else "Adversário"
        target_owner_genitive = "do Adversário" if actor_id == 0 else "do Jogador"
        title = (
            f"Espelho ({POWER_SPECS[effective_power_id].name})"
            if source_power_id == PowerId.ESPELHO
            else POWER_SPECS[effective_power_id].name
        )
        cost_note = f" (custo {cost_paid})" if cost_paid is not None else ""
        a_before = p.arcana if arcana_before is None else arcana_before
        f_before = p.focus if focus_before is None else focus_before
        is_viewer_actor = (event_viewer_id is None or actor_id == event_viewer_id)
        shown_cost = cost_paid

        if effective_power_id == PowerId.TRANSMUTACAO:
            assert target_slot in (0, 1)
            old_cursor = h.deck_cursor
            old_card = p.hand[target_slot]
            new_card = cls._draw_top(h)
            had_shield = target_slot in p.shielded_slots
            had_reveal = target_slot in opp.known_opponent_slots
            p.hand[target_slot] = new_card
            p.discarded_private.append(old_card)
            p.shielded_slots.discard(target_slot)
            opp.known_opponent_slots.pop(target_slot, None)
            cls._log(
                state,
                actor_id,
                "power_resolved",
                PlayerText("chronicle.transmuted", f"{actor_label} usou {title}{cost_note} e transmutou sua carta privada #{target_slot + 1}.", slot=target_slot + 1, cost=cost_paid if cost_paid is not None else -1),
                power_id=source_power_id,
                effective_power_id=effective_power_id,
                target_slot=target_slot,
            )
            viewer_p = h.players[event_viewer_id] if event_viewer_id in (0, 1) else p
            invalidated_pred = old_cursor in viewer_p.known_deck_positions and not is_viewer_actor
            cls._emit_event(
                state,
                event_sink,
                event_viewer_id,
                "power_resolved",
                actor_id=actor_id,
                power_id=source_power_id.value,
                effective_power_id=effective_power_id.value,
                consumes_phase_action=consumes_phase_action,
                target_zone="my_hand" if actor_id == 0 else "opp_hand",
                target_slot=target_slot,
                cost_paid=shown_cost,
                arcana_before=a_before,
                arcana_after=p.arcana,
                focus_before=f_before,
                focus_after=p.focus,
                focus_discounted=focus_discounted,
                old_card=old_card.to_dict() if is_viewer_actor else None,
                new_card=new_card.to_dict() if is_viewer_actor else None,
                cleared_shield=had_shield,
                cleared_reveal=had_reveal,
                invalidated_prediction=invalidated_pred,
                log_message=state.public_log[-1].message,
            )

        elif effective_power_id == PowerId.ESCOLHA_ARCANA:
            old_cursor = h.deck_cursor
            c0 = cls._draw_top(h)
            c1 = cls._draw_top(h)
            h.pending_choice = PendingChoice(
                actor_id=actor_id,
                choice_type=DecisionType.ESCOLHA_ARCANA,
                source_power_id=source_power_id,
                cards=(c0, c1),
                cards_removed_from_deck=True,
            )
            cls._log(
                state,
                actor_id,
                "power_started",
                PlayerText("chronicle.choiceStarted", f"{actor_label} ativou {title}{cost_note} e comprou duas cartas para escolher.", cost=cost_paid if cost_paid is not None else -1),
                power_id=source_power_id,
                effective_power_id=effective_power_id,
            )
            viewer_p = h.players[event_viewer_id] if event_viewer_id in (0, 1) else p
            invalidated_pred = (
                (old_cursor in viewer_p.known_deck_positions or (old_cursor + 1) in viewer_p.known_deck_positions)
                and not is_viewer_actor
            )
            cls._emit_event(
                state,
                event_sink,
                event_viewer_id,
                "power_started",
                actor_id=actor_id,
                power_id=source_power_id.value,
                effective_power_id=effective_power_id.value,
                consumes_phase_action=consumes_phase_action,
                target_zone="deck",
                cost_paid=shown_cost,
                arcana_before=a_before,
                arcana_after=p.arcana,
                focus_before=f_before,
                focus_after=p.focus,
                focus_discounted=focus_discounted,
                invalidated_prediction=invalidated_pred,
                log_message=state.public_log[-1].message,
            )

        elif effective_power_id == PowerId.REESCREVER_DESTINO:
            assert target_slot is not None
            old_cursor = h.deck_cursor
            old_comm = h.community[target_slot]
            new_comm = cls._draw_top(h)
            h.community[target_slot] = new_comm
            h.public_discard.append(old_comm)
            cls._log(
                state,
                actor_id,
                "power_resolved",
                PlayerText("chronicle.rewrote", f"{actor_label} usou {title}{cost_note}: carta comunitária #{target_slot + 1} mudou de {old_comm.label} para {new_comm.label}.", slot=target_slot + 1, oldCard=old_comm.label, newCard=new_comm.label, cost=cost_paid if cost_paid is not None else -1),
                power_id=source_power_id,
                effective_power_id=effective_power_id,
                target_slot=target_slot,
            )
            viewer_p = h.players[event_viewer_id] if event_viewer_id in (0, 1) else p
            was_pred = old_cursor in viewer_p.known_deck_positions
            cls._emit_event(
                state,
                event_sink,
                event_viewer_id,
                "power_resolved",
                actor_id=actor_id,
                power_id=source_power_id.value,
                effective_power_id=effective_power_id.value,
                consumes_phase_action=consumes_phase_action,
                target_zone="board",
                target_slot=target_slot,
                cost_paid=shown_cost,
                arcana_before=a_before,
                arcana_after=p.arcana,
                focus_before=f_before,
                focus_after=p.focus,
                focus_discounted=focus_discounted,
                old_card=old_comm.to_dict(),
                new_card=new_comm.to_dict(),
                was_predicted=was_pred,
                log_message=state.public_log[-1].message,
            )

        elif effective_power_id == PowerId.ECO_DO_PASSADO:
            assert target_slot in (0, 1) and secondary_index is not None
            recovered = p.discarded_private.pop(secondary_index)
            replaced = p.hand[target_slot]
            had_shield = target_slot in p.shielded_slots
            had_reveal = target_slot in opp.known_opponent_slots
            p.hand[target_slot] = recovered
            p.discarded_private.append(replaced)
            p.shielded_slots.discard(target_slot)
            opp.known_opponent_slots.pop(target_slot, None)
            cls._log(
                state,
                actor_id,
                "power_resolved",
                PlayerText("chronicle.echoed", f"{actor_label} usou {title}{cost_note} e recuperou uma carta privada descartada.", cost=cost_paid if cost_paid is not None else -1),
                power_id=source_power_id,
                effective_power_id=effective_power_id,
                target_slot=target_slot,
            )
            cls._emit_event(
                state,
                event_sink,
                event_viewer_id,
                "power_resolved",
                actor_id=actor_id,
                power_id=source_power_id.value,
                effective_power_id=effective_power_id.value,
                consumes_phase_action=consumes_phase_action,
                target_zone="my_hand" if actor_id == 0 else "opp_hand",
                target_slot=target_slot,
                cost_paid=shown_cost,
                arcana_before=a_before,
                arcana_after=p.arcana,
                focus_before=f_before,
                focus_after=p.focus,
                focus_discounted=focus_discounted,
                old_card=replaced.to_dict() if is_viewer_actor else None,
                new_card=recovered.to_dict() if is_viewer_actor else None,
                cleared_shield=had_shield,
                cleared_reveal=had_reveal,
                log_message=state.public_log[-1].message,
            )

        elif effective_power_id == PowerId.OLHO_ARCANO:
            assert target_slot in (0, 1)
            revealed = opp.hand[target_slot]
            p.known_opponent_slots[target_slot] = revealed
            prev_focus = p.focus
            p.focus = min(BALANCE.focus_max, p.focus + 1)
            gained_focus = p.focus > prev_focus
            focus_phrase = (
                "ganhou +1 Foco Arcano"
                if gained_focus
                else f"Foco Arcano já está no máximo ({p.focus}/{BALANCE.focus_max})"
            )
            cls._log(
                state,
                actor_id,
                "power_resolved",
                PlayerText("chronicle.sawRivalCard", f"{actor_label} usou {title}{cost_note} na carta privada #{target_slot + 1} {target_owner_genitive}; {focus_phrase}.", focusGained=gained_focus, slot=target_slot + 1, cost=cost_paid if cost_paid is not None else -1),
                power_id=source_power_id,
                effective_power_id=effective_power_id,
                target_slot=target_slot,
            )
            cls._emit_event(
                state,
                event_sink,
                event_viewer_id,
                "power_resolved",
                actor_id=actor_id,
                power_id=source_power_id.value,
                effective_power_id=effective_power_id.value,
                consumes_phase_action=consumes_phase_action,
                target_zone="opp_hand" if actor_id == 0 else "my_hand",
                target_slot=target_slot,
                cost_paid=shown_cost,
                arcana_before=a_before,
                arcana_after=p.arcana,
                focus_before=prev_focus,
                focus_after=p.focus,
                focus_gained=gained_focus,
                focus_capped=not gained_focus,
                new_card=revealed.to_dict() if is_viewer_actor else None,
                log_message=state.public_log[-1].message,
            )

        elif effective_power_id == PowerId.PRESSAGIO:
            top_card = h.deck[0]
            p.known_deck_positions[h.deck_cursor] = top_card
            prev_focus = p.focus
            p.focus = min(BALANCE.focus_max, p.focus + 1)
            gained_focus = p.focus > prev_focus
            focus_phrase = (
                "ganhou +1 Foco Arcano"
                if gained_focus
                else f"Foco Arcano já está no máximo ({p.focus}/{BALANCE.focus_max})"
            )
            cls._log(
                state,
                actor_id,
                "power_resolved",
                PlayerText("chronicle.sawDeck", f"{actor_label} usou {title}{cost_note}, observou o topo do baralho; {focus_phrase}.", focusGained=gained_focus, cost=cost_paid if cost_paid is not None else -1),
                power_id=source_power_id,
                effective_power_id=effective_power_id,
            )
            cls._emit_event(
                state,
                event_sink,
                event_viewer_id,
                "power_resolved",
                actor_id=actor_id,
                power_id=source_power_id.value,
                effective_power_id=effective_power_id.value,
                consumes_phase_action=consumes_phase_action,
                target_zone="deck",
                cost_paid=shown_cost,
                arcana_before=a_before,
                arcana_after=p.arcana,
                focus_before=prev_focus,
                focus_after=p.focus,
                focus_gained=gained_focus,
                focus_capped=not gained_focus,
                new_card=top_card.to_dict() if is_viewer_actor else None,
                log_message=state.public_log[-1].message,
            )

        elif effective_power_id == PowerId.ORACULO:
            h.pending_choice = PendingChoice(
                actor_id=actor_id,
                choice_type=DecisionType.ORACULO,
                source_power_id=source_power_id,
                cards=(h.deck[0], h.deck[1]),
                cards_removed_from_deck=False,
            )
            cls._log(
                state,
                actor_id,
                "power_started",
                PlayerText("chronicle.oracleStarted", f"{actor_label} ativou {title}{cost_note} para inspecionar e ordenar o topo do baralho.", cost=cost_paid if cost_paid is not None else -1),
                power_id=source_power_id,
                effective_power_id=effective_power_id,
            )
            cls._emit_event(
                state,
                event_sink,
                event_viewer_id,
                "power_started",
                actor_id=actor_id,
                power_id=source_power_id.value,
                effective_power_id=effective_power_id.value,
                consumes_phase_action=consumes_phase_action,
                target_zone="deck",
                cost_paid=shown_cost,
                arcana_before=a_before,
                arcana_after=p.arcana,
                log_message=state.public_log[-1].message,
            )

        elif effective_power_id == PowerId.DESORIENTAR:
            assert target_slot in (0, 1)
            old_cursor = h.deck_cursor
            old_opp_card = opp.hand[target_slot]
            new_opp_card = cls._draw_top(h)
            had_reveal = target_slot in p.known_opponent_slots
            opp.hand[target_slot] = new_opp_card
            opp.discarded_private.append(old_opp_card)
            p.known_opponent_slots.pop(target_slot, None)
            cls._log(
                state,
                actor_id,
                "power_resolved",
                PlayerText("chronicle.disoriented", f"{actor_label} usou {title}{cost_note}, forçando a troca da carta privada #{target_slot + 1} {target_owner_genitive}.", slot=target_slot + 1, cost=cost_paid if cost_paid is not None else -1),
                power_id=source_power_id,
                effective_power_id=effective_power_id,
                target_slot=target_slot,
            )
            is_viewer_victim = (event_viewer_id == opp_id)
            viewer_p = h.players[event_viewer_id] if event_viewer_id in (0, 1) else p
            invalidated_pred = old_cursor in viewer_p.known_deck_positions and not is_viewer_victim
            cls._emit_event(
                state,
                event_sink,
                event_viewer_id,
                "power_resolved",
                actor_id=actor_id,
                power_id=source_power_id.value,
                effective_power_id=effective_power_id.value,
                consumes_phase_action=consumes_phase_action,
                target_zone="opp_hand" if actor_id == 0 else "my_hand",
                target_slot=target_slot,
                cost_paid=shown_cost,
                arcana_before=a_before,
                arcana_after=p.arcana,
                focus_before=f_before,
                focus_after=p.focus,
                old_card=old_opp_card.to_dict() if is_viewer_victim else None,
                new_card=new_opp_card.to_dict() if is_viewer_victim else None,
                cleared_reveal=had_reveal,
                invalidated_prediction=invalidated_pred,
                log_message=state.public_log[-1].message,
            )

        elif effective_power_id == PowerId.SILENCIO:
            opp.silenced = True
            cls._log(
                state,
                actor_id,
                "power_resolved",
                PlayerText("chronicle.silenced", f"{actor_label} usou {title}{cost_note}, bloqueando a próxima magia adversária.", cost=cost_paid if cost_paid is not None else -1),
                power_id=source_power_id,
                effective_power_id=effective_power_id,
            )
            cls._emit_event(
                state,
                event_sink,
                event_viewer_id,
                "power_resolved",
                actor_id=actor_id,
                power_id=source_power_id.value,
                effective_power_id=effective_power_id.value,
                consumes_phase_action=consumes_phase_action,
                target_zone="opp_hero" if actor_id == 0 else "my_hero",
                cost_paid=shown_cost,
                arcana_before=a_before,
                arcana_after=p.arcana,
                log_message=state.public_log[-1].message,
            )

        elif effective_power_id == PowerId.ESCUDO_ARCANO:
            assert target_slot in (0, 1)
            p.shielded_slots.add(target_slot)
            cls._log(
                state,
                actor_id,
                "power_resolved",
                PlayerText("chronicle.shielded", f"{actor_label} usou {title}{cost_note} para proteger sua carta privada #{target_slot + 1}.", slot=target_slot + 1, cost=cost_paid if cost_paid is not None else -1),
                power_id=source_power_id,
                effective_power_id=effective_power_id,
                target_slot=target_slot,
            )
            cls._emit_event(
                state,
                event_sink,
                event_viewer_id,
                "power_resolved",
                actor_id=actor_id,
                power_id=source_power_id.value,
                effective_power_id=effective_power_id.value,
                consumes_phase_action=consumes_phase_action,
                target_zone="my_hand" if actor_id == 0 else "opp_hand",
                target_slot=target_slot,
                ward_applied="shield",
                cost_paid=shown_cost,
                arcana_before=a_before,
                arcana_after=p.arcana,
                log_message=state.public_log[-1].message,
            )

        elif effective_power_id == PowerId.ANCORA:
            assert target_slot is not None
            h.anchored_community_slots.add(target_slot)
            cls._log(
                state,
                actor_id,
                "power_resolved",
                PlayerText("chronicle.anchored", f"{actor_label} usou {title}{cost_note} para ancorar a carta comunitária {h.community[target_slot].label}.", card=h.community[target_slot].label, cost=cost_paid if cost_paid is not None else -1),
                power_id=source_power_id,
                effective_power_id=effective_power_id,
                target_slot=target_slot,
            )
            cls._emit_event(
                state,
                event_sink,
                event_viewer_id,
                "power_resolved",
                actor_id=actor_id,
                power_id=source_power_id.value,
                effective_power_id=effective_power_id.value,
                consumes_phase_action=consumes_phase_action,
                target_zone="board",
                target_slot=target_slot,
                ward_applied="anchor",
                cost_paid=shown_cost,
                arcana_before=a_before,
                arcana_after=p.arcana,
                log_message=state.public_log[-1].message,
            )

    @classmethod
    def _advance_if_phase_complete(
        cls,
        state: MatchState,
        event_sink: Optional[List[dict]] = None,
        event_viewer_id: Optional[int] = None,
    ) -> None:
        h = state.current_hand
        assert h is not None
        if h.pending_effect is not None or h.pending_choice is not None:
            return
        if not (h.players[0].acted_this_phase and h.players[1].acted_this_phase):
            return

        if h.phase == Phase.FLOP:
            old_cursor = h.deck_cursor
            turn_card = cls._draw_top(h)
            h.community.append(turn_card)
            h.phase = Phase.TURN
            for pl in h.players:
                pl.acted_this_phase = False
                pl.normal_powers_this_phase = 0
                pl.prep_powers_this_phase = 0
            viewer_p = h.players[event_viewer_id] if event_viewer_id in (0, 1) else h.players[0]
            was_pred = old_cursor in viewer_p.known_deck_positions
            cls._log(
                state,
                None,
                "phase_advance",
                PlayerText("chronicle.phaseRevealed", f"Turn revelado: {turn_card.label}. Prioridade: {'Jogador' if h.first_actor_of_phase() == 0 else 'Adversário'}.", cards=turn_card.label, firstActorSeat=h.first_actor_of_phase()),
            )
            cls._emit_event(
                state,
                event_sink,
                event_viewer_id,
                "phase_advance",
                actor_id=None,
                from_phase=Phase.FLOP.value,
                to_phase=Phase.TURN.value,
                community_slot=3,
                revealed_card=turn_card.to_dict(),
                was_predicted=was_pred,
                first_actor_id=h.first_actor_of_phase(),
                log_message=state.public_log[-1].message,
            )
        elif h.phase == Phase.TURN:
            old_cursor = h.deck_cursor
            river_card = cls._draw_top(h)
            h.community.append(river_card)
            h.phase = Phase.RIVER
            for pl in h.players:
                pl.acted_this_phase = False
                pl.normal_powers_this_phase = 0
                pl.prep_powers_this_phase = 0
            viewer_p = h.players[event_viewer_id] if event_viewer_id in (0, 1) else h.players[0]
            was_pred = old_cursor in viewer_p.known_deck_positions
            cls._log(
                state,
                None,
                "phase_advance",
                PlayerText("chronicle.phaseRevealed", f"River revelado: {river_card.label}. Prioridade: {'Jogador' if h.first_actor_of_phase() == 0 else 'Adversário'}.", cards=river_card.label, firstActorSeat=h.first_actor_of_phase()),
            )
            cls._emit_event(
                state,
                event_sink,
                event_viewer_id,
                "phase_advance",
                actor_id=None,
                from_phase=Phase.TURN.value,
                to_phase=Phase.RIVER.value,
                community_slot=4,
                revealed_card=river_card.to_dict(),
                was_predicted=was_pred,
                first_actor_id=h.first_actor_of_phase(),
                log_message=state.public_log[-1].message,
            )
        elif h.phase == Phase.RIVER:
            cls._resolve_showdown(state, event_sink=event_sink, event_viewer_id=event_viewer_id)

    @classmethod
    def _resolve_showdown(
        cls,
        state: MatchState,
        event_sink: Optional[List[dict]] = None,
        event_viewer_id: Optional[int] = None,
    ) -> None:
        h = state.current_hand
        assert h is not None
        h.phase = Phase.SHOWDOWN
        h.finished = True
        p0, p1 = h.players[0], h.players[1]
        winner, ev0, ev1 = compare_hands(p0.hand + h.community, p1.hand + h.community)

        if winner in (0, 1):
            state.scores[winner] += 1

        result = HandResult(
            hand_number=h.hand_number,
            winner=winner,
            p0_hand=(p0.hand[0], p0.hand[1]),
            p1_hand=(p1.hand[0], p1.hand[1]),
            community=tuple(h.community),
            p0_eval=ev0,
            p1_eval=ev1,
            scores_after=(state.scores[0], state.scores[1]),
        )
        state.hand_history.append(result)

        if winner == 0:
            msg = f"Showdown: Jogador venceu com {ev0.name_pt} contra {ev1.name_pt}! Placar {state.scores[0]}–{state.scores[1]}."
        elif winner == 1:
            msg = f"Showdown: Adversário venceu com {ev1.name_pt} contra {ev0.name_pt}. Placar {state.scores[0]}–{state.scores[1]}."
        else:
            msg = f"Showdown: Empate real ({ev0.name_pt})! Nenhum ponto atribuído; nova mão será distribuída."
        msg = (
            PlayerText("chronicle.showdownTie", msg, winningCategory=int(ev0.category), drawLimit=0)
            if winner == -1 else PlayerText(
                "chronicle.showdownWin", msg, score0=state.scores[0], score1=state.scores[1], drawLimit=0,
                winningCategory=int((ev0, ev1)[winner].category), losingCategory=int((ev0, ev1)[1 - winner].category),
            )
        )
        cls._log(state, None if winner == -1 else winner, "showdown", msg)

        if state.scores[0] >= BALANCE.hands_to_win_match:
            state.is_finished = True
            state.winner = 0
            state.awaiting_next_hand = False
        elif state.scores[1] >= BALANCE.hands_to_win_match:
            state.is_finished = True
            state.winner = 1
            state.awaiting_next_hand = False
        elif h.hand_number + 1 >= BALANCE.max_tied_hands_safety:
            # Ultra-rare safety valve against pathological tie streaks
            state.is_finished = True
            state.winner = 0 if state.scores[0] >= state.scores[1] else 1
            state.awaiting_next_hand = False
        else:
            state.awaiting_next_hand = True

        cls._emit_event(
            state,
            event_sink,
            event_viewer_id,
            "showdown",
            actor_id=None if winner == -1 else winner,
            winner_id=winner,
            scores_after=list(state.scores),
            comparison_explanation=result.to_dict()["comparison_explanation"],
            log_message=msg,
        )

    @classmethod
    def get_authorized_view(cls, state: MatchState, viewer_id: int) -> AuthorizedPlayerView:
        """Build strictly information-safe view for viewer_id (0 or 1)."""
        assert viewer_id in (0, 1)
        h = state.current_hand
        assert h is not None
        me = h.players[viewer_id]
        opp_id = 1 - viewer_id
        opp = h.players[opp_id]

        active_player, decision_type = cls.get_decision_context(state)
        legal_actions = tuple(cls.get_legal_actions(state, viewer_id))
        power_avail = tuple(cls.get_power_availability(state, viewer_id))
        can_conc, conc_reason = cls._can_concentrate(state, viewer_id)

        # Reveal opponent cards ONLY if Showdown reached OR legally revealed by Olho Arcano
        if h.phase == Phase.SHOWDOWN:
            opp_hand_visible: Tuple[Optional[Card], Optional[Card]] = (opp.hand[0], opp.hand[1])
        else:
            opp_hand_visible = (
                me.known_opponent_slots.get(0),
                me.known_opponent_slots.get(1),
            )

        # Active deck predictions (only those at or after current deck_cursor)
        preds: List[AuthorizedDeckPrediction] = []
        for pos, card in sorted(me.known_deck_positions.items()):
            offset = pos - h.deck_cursor
            if offset >= 0:
                preds.append(AuthorizedDeckPrediction(offset_from_top=offset, card=card))

        # Pending choice cards visible ONLY to the player making the choice
        pending_choice_cards = None
        if h.pending_choice is not None and h.pending_choice.actor_id == viewer_id:
            pending_choice_cards = h.pending_choice.cards

        # Current poker evaluation of viewer's own visible 5..7 cards
        my_eval = evaluate_hand(me.hand + h.community) if len(h.community) >= 3 else None

        pe = h.pending_effect
        opp_known = tuple(
            pid for pid in state.equipped_powers[opp_id] if pid in state.publicly_known_powers[opp_id]
        )

        return AuthorizedPlayerView(
            viewer_id=viewer_id,
            rules_version=state.rules_version,
            modifier_id=state.modifier_id,
            scores=(state.scores[viewer_id], state.scores[opp_id]),
            hand_number=state.hand_number,
            phase=h.phase,
            decision_type=decision_type,
            active_player_is_me=(active_player == viewer_id),
            first_actor_of_phase_is_me=(h.first_actor_of_phase() == viewer_id),
            max_powers_per_hand=state.max_powers_per_hand,
            is_finished=state.is_finished,
            awaiting_next_hand=state.awaiting_next_hand,
            winner_is_me=(None if state.winner is None else state.winner == viewer_id),
            my_hand=(me.hand[0], me.hand[1]),
            my_arcana=me.arcana,
            my_max_arcana=BALANCE.max_arcana,
            my_powers_used=me.powers_used_this_hand,
            my_concentrated=me.concentrated_this_hand,
            my_acted_this_phase=me.acted_this_phase,
            my_focus=me.focus,
            my_silenced=me.silenced,
            my_shielded_slots=tuple(sorted(me.shielded_slots)),
            my_known_by_opponent_slots=tuple(sorted(opp.known_opponent_slots.keys())),
            my_discarded_private=tuple(me.discarded_private),
            my_equipped_powers=state.equipped_powers[viewer_id],
            my_used_powers=tuple(sorted(me.used_powers, key=lambda x: x.value)),
            my_current_eval=my_eval,
            opp_hand_visible=opp_hand_visible,
            opp_arcana=opp.arcana,
            opp_powers_used=opp.powers_used_this_hand,
            opp_concentrated=opp.concentrated_this_hand,
            opp_acted_this_phase=opp.acted_this_phase,
            opp_focus=opp.focus,
            opp_silenced=opp.silenced,
            opp_shielded_slots=tuple(sorted(opp.shielded_slots)),
            opp_discarded_private_count=len(opp.discarded_private),
            opp_known_powers=opp_known,
            opp_used_powers=tuple(sorted(opp.used_powers, key=lambda x: x.value)),
            opp_last_non_mirror_power=opp.last_non_mirror_power,
            community=tuple(h.community),
            anchored_community_slots=tuple(sorted(h.anchored_community_slots)),
            deck_remaining_count=len(h.deck),
            public_discard=tuple(h.public_discard),
            deck_predictions=tuple(preds),
            pending_choice_cards=pending_choice_cards,
            pending_reaction_power=pe.effective_power_id if pe else None,
            pending_reaction_source_power=pe.source_power_id if pe else None,
            pending_reaction_target_slot=pe.target_slot if pe else None,
            pending_reaction_allowed_power=pe.allowed_reaction_power if pe else None,
            pending_reaction_actor_is_me=(pe.actor_id == viewer_id) if pe else None,
            legal_actions=legal_actions,
            power_availability=power_avail,
            can_concentrate=can_conc,
            concentrate_disabled_reason=conc_reason,
            public_log=tuple(state.public_log),
            last_hand_result=state.hand_history[-1] if state.hand_history else None,
        )

    @classmethod
    def replay_match(
        cls,
        p0_powers: Sequence[PowerId],
        p1_powers: Sequence[PowerId],
        match_seed: int,
        starting_player: int,
        modifier_id: MatchModifierId,
        action_trace: Sequence[Tuple[int, dict]],
    ) -> MatchState:
        """Deterministically reconstruct the exact MatchState from seed + action trace."""
        state = cls.create_match(
            p0_powers=p0_powers,
            p1_powers=p1_powers,
            match_seed=match_seed,
            starting_player=starting_player,
            modifier_id=modifier_id,
        )
        for player_id, action_dict in action_trace:
            if state.awaiting_next_hand:
                cls.start_next_hand(state)
            cls.step(state, player_id, Action.from_dict(action_dict))
        return state

    @classmethod
    def _log(
        cls,
        state: MatchState,
        actor_id: Optional[int],
        event_type: str,
        message: str,
        power_id: Optional[PowerId] = None,
        effective_power_id: Optional[PowerId] = None,
        target_slot: Optional[int] = None,
        cancelled: bool = False,
    ) -> None:
        phase = state.current_hand.phase if state.current_hand else Phase.FLOP
        state.public_log.append(
            PublicLogEntry(
                seq=len(state.public_log),
                hand_number=state.hand_number,
                phase=phase,
                actor_id=actor_id,
                event_type=event_type,
                message=message,
                power_id=power_id,
                effective_power_id=effective_power_id,
                target_slot=target_slot,
                cancelled=cancelled,
            )
        )
