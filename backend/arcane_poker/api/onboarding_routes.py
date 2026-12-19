"""Read-only rules reference and opt-in, stateless practice commands."""

from typing import Annotated, Literal

from fastapi import APIRouter, FastAPI
from pydantic import BaseModel, ConfigDict, Field

from arcane_poker.api.events import serialize_authorized_step_events
from arcane_poker.api.player_errors import command_error
from arcane_poker.config.balance import PowerId
from arcane_poker.engine.actions import Action, ActionType
from arcane_poker.engine.cards import Card
from arcane_poker.engine.evaluator import HandCategory, evaluate_hand
from arcane_poker.lab.engine import LabMatchEngine
from arcane_poker.progression.journey_manager import JourneySessionManager
from arcane_poker.progression.modifiers import DEFAULT_SEAT_MODIFIERS
from arcane_poker.progression.onboarding import (
    CHRONICLES_RULES, MAX_PRACTICE_COMMANDS, PRACTICE_VERSION, replay_practice,
)

_HAND_EXAMPLES = {
    HandCategory.HIGH_CARD: "AC JD 8S 5H 2C",
    HandCategory.ONE_PAIR: "AC AD 8S 5H 2C",
    HandCategory.TWO_PAIR: "AC AD 8S 8H 2C",
    HandCategory.THREE_OF_A_KIND: "AC AD AS 5H 2C",
    HandCategory.STRAIGHT: "5C 4D 3S 2H AC",
    HandCategory.FLUSH: "AH JH 8H 5H 2H",
    HandCategory.FULL_HOUSE: "AC AD AS 5H 5C",
    HandCategory.FOUR_OF_A_KIND: "AC AD AS AH 2C",
    HandCategory.STRAIGHT_FLUSH: "9H 8H 7H 6H 5H",
    HandCategory.ROYAL_FLUSH: "AH KH QH JH TH",
}


def rules_reference() -> dict:
    hands = [
        evaluate_hand([Card.from_code(code) for code in _HAND_EXAMPLES[category].split()]).to_dict()
        for category in reversed(HandCategory)
    ]
    return {"hands": hands, "chronicles": CHRONICLES_RULES.to_dict()}


class PracticeAction(BaseModel):
    model_config = ConfigDict(extra="forbid")
    kind: Literal["action"]
    type: ActionType
    power_id: PowerId | None = None
    target_slot: int | None = Field(default=None, ge=0, le=5)
    secondary_index: int | None = Field(default=None, ge=0, le=51)

    def to_engine(self) -> Action:
        return Action(self.type, self.power_id, self.target_slot, self.secondary_index)


class PracticeNextHand(BaseModel):
    model_config = ConfigDict(extra="forbid")
    kind: Literal["next_hand"]
    hand_number: int = Field(ge=0, lt=MAX_PRACTICE_COMMANDS)
    reserve_power: PowerId | None = None

    def to_engine(self) -> tuple[int, PowerId | None]:
        return self.hand_number, self.reserve_power


PracticeCommand = Annotated[PracticeAction | PracticeNextHand, Field(discriminator="kind")]


class PracticeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    version: Literal[PRACTICE_VERSION]
    history: list[PracticeCommand] = Field(max_length=MAX_PRACTICE_COMMANDS)
    command: PracticeCommand | None = None


def register_onboarding_routes(app: FastAPI, *, practice_enabled: bool) -> None:
    router = APIRouter()
    router.get("/api/rules/reference")(rules_reference)

    if practice_enabled:
        @router.post("/api/chronicles/practice")
        def practice(req: PracticeRequest):
            try:
                match, events = replay_practice(
                    [item.to_engine() for item in req.history],
                    req.command.to_engine() if req.command else None,
                )
            except ValueError as error:
                raise command_error(error) from error
            return {
                "match": LabMatchEngine.get_authorized_view(match, viewer_id=0).to_dict(),
                "step_events": serialize_authorized_step_events(events),
                "powers_catalog": JourneySessionManager.build_power_catalog_for_seat(
                    DEFAULT_SEAT_MODIFIERS, True,
                ),
            }

    app.include_router(router)
