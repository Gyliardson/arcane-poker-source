"""Pydantic schemas for the Arcane Poker local REST API."""

from __future__ import annotations

from typing import List, Optional

from pydantic import BaseModel, Field


class NewRunRequest(BaseModel):
    seed: Optional[int] = None


class DraftPickRequest(BaseModel):
    power_id: str


class EquipPowersRequest(BaseModel):
    power_ids: List[str] = Field(..., min_length=3, max_length=3)


class MatchActionRequest(BaseModel):
    type: str
    power_id: Optional[str] = None
    target_slot: Optional[int] = None
    secondary_index: Optional[int] = None


class ClaimRewardRequest(BaseModel):
    power_id: Optional[str] = None
    replace_power_id: Optional[str] = None


class EventChoiceRequest(BaseModel):
    choice_id: str
    replace_power_id: Optional[str] = None


class UpdateSettingsRequest(BaseModel):
    animation_speed: Optional[str] = None
    reduced_motion: Optional[bool] = None
    ai_policy_mode: Optional[str] = None
    master_volume: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    sfx_volume: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    ambient_volume: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    music_volume: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    muted: Optional[bool] = None


class RunAiEvalRequest(BaseModel):
    archetype: str = "general"
    opponent: str = "random"  # "random" | "heuristic"
    pairs: int = Field(default=15, ge=5, le=100)
    seed: int = 77777
