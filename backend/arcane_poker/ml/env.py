"""Headless RL training environment wrapping the authoritative MatchEngine directly."""

from __future__ import annotations

import random
from typing import Dict, List, Optional, Sequence, Tuple

import numpy as np

from arcane_poker.config.balance import (
    ALL_POWER_IDS,
    ArchetypeId,
    MatchModifierId,
    PowerId,
)
from arcane_poker.engine.actions import Action
from arcane_poker.engine.match_engine import MatchEngine
from arcane_poker.engine.state import MatchState
from arcane_poker.ml.baselines import PolicyBase, RandomPolicy, sample_loadout
from arcane_poker.ml.encoding import build_action_map_and_mask, encode_observation


class ArcanePokerEnv:
    """Single-agent training environment backed by the single authoritative MatchEngine."""

    def __init__(
        self,
        opponent_policy: Optional[PolicyBase] = None,
        power_pool: Sequence[PowerId] = ALL_POWER_IDS,
        agent_archetype: Optional[ArchetypeId] = None,
        include_modifiers: bool = True,
        seed: int = 42,
        hand_win_shaping: float = 1.0,
    ) -> None:
        self.opponent_policy: PolicyBase = opponent_policy or RandomPolicy()
        self.power_pool = tuple(power_pool)
        self.agent_archetype = agent_archetype
        self.include_modifiers = include_modifiers
        self.rng = random.Random(seed)
        self.hand_win_shaping = hand_win_shaping

        self.state: Optional[MatchState] = None
        self.agent_seat: int = 0
        self.last_hands_seen: int = 0
        self._current_idx_map: Dict[int, Action] = {}

    def set_opponent(self, policy: PolicyBase) -> None:
        self.opponent_policy = policy

    def reset(
        self,
        match_seed: Optional[int] = None,
        agent_seat: Optional[int] = None,
        agent_powers: Optional[Sequence[PowerId]] = None,
        opp_powers: Optional[Sequence[PowerId]] = None,
        modifier_id: Optional[MatchModifierId] = None,
    ) -> Tuple[np.ndarray, np.ndarray]:
        self.agent_seat = agent_seat if agent_seat is not None else self.rng.randint(0, 1)
        m_seed = match_seed if match_seed is not None else self.rng.randint(1, 2**30)
        a_pow = tuple(agent_powers) if agent_powers is not None else sample_loadout(
            self.rng, self.power_pool, self.agent_archetype
        )
        o_pow = tuple(opp_powers) if opp_powers is not None else sample_loadout(
            self.rng, self.power_pool, None
        )
        if modifier_id is None:
            if self.include_modifiers and self.rng.random() < 0.30:
                mod = self.rng.choice(list(MatchModifierId))
            else:
                mod = MatchModifierId.NONE
        else:
            mod = modifier_id

        p0_pow = a_pow if self.agent_seat == 0 else o_pow
        p1_pow = o_pow if self.agent_seat == 0 else a_pow

        self.state = MatchEngine.create_match(
            p0_powers=p0_pow,
            p1_powers=p1_pow,
            match_seed=m_seed,
            starting_player=self.rng.randint(0, 1),
            modifier_id=mod,
            p0_initial_scouted_powers=(p0_pow[0],),
            p1_initial_scouted_powers=(p1_pow[0],),
        )
        self.last_hands_seen = 0
        self._advance_opponent_turns()
        return self._get_obs_and_mask()

    def _advance_opponent_turns(self) -> float:
        """Execute opponent decisions & deal subsequent hands until agent must act or match ends."""
        assert self.state is not None
        shaping_reward = 0.0
        while not self.state.is_finished:
            if self.state.awaiting_next_hand:
                shaping_reward += self._collect_new_hand_rewards()
                MatchEngine.start_next_hand(self.state)
                continue
            actor, _ = MatchEngine.get_decision_context(self.state)
            if actor == self.agent_seat:
                break
            assert actor is not None
            opp_view = MatchEngine.get_authorized_view(self.state, actor)
            opp_action = self.opponent_policy.select_action(opp_view, self.rng, deterministic=False)
            MatchEngine.step(self.state, actor, opp_action)
        shaping_reward += self._collect_new_hand_rewards()
        return shaping_reward

    def _collect_new_hand_rewards(self) -> float:
        assert self.state is not None
        rew = 0.0
        while self.last_hands_seen < len(self.state.hand_history):
            hr = self.state.hand_history[self.last_hands_seen]
            self.last_hands_seen += 1
            if hr.winner == self.agent_seat:
                rew += self.hand_win_shaping
            elif hr.winner == (1 - self.agent_seat):
                rew -= self.hand_win_shaping
        return rew

    def _get_obs_and_mask(self) -> Tuple[np.ndarray, np.ndarray]:
        assert self.state is not None
        view = MatchEngine.get_authorized_view(self.state, self.agent_seat)
        obs = encode_observation(view)
        mask, idx_map = build_action_map_and_mask(view)
        self._current_idx_map = idx_map
        return obs, mask

    def step(self, action_idx: int) -> Tuple[np.ndarray, np.ndarray, float, bool, dict]:
        assert self.state is not None and not self.state.is_finished
        action = self._current_idx_map[action_idx]
        hands_before = len(self.state.hand_history)
        MatchEngine.step(self.state, self.agent_seat, action)
        reward = self._advance_opponent_turns()
        hand_ended = len(self.state.hand_history) > hands_before
        done = self.state.is_finished
        info: dict = {"hand_ended": hand_ended}
        if done:
            won = self.state.winner == self.agent_seat
            # Pure game outcome reward: per-hand win (+1/-1) is mathematically aligned with Bo3 match win
            info.update({
                "won": won,
                "scores": list(self.state.scores),
                "hands_played": len(self.state.hand_history),
                "agent_seat": self.agent_seat,
            })
            view = MatchEngine.get_authorized_view(self.state, self.agent_seat)
            obs = encode_observation(view)
            mask = np.zeros(49, dtype=np.bool_)
            mask[0] = True
            return obs, mask, reward, True, info

        obs, mask = self._get_obs_and_mask()
        return obs, mask, reward, False, info
