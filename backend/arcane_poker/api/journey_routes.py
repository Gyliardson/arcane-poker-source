"""FastAPI routes for Arcane Poker Expeditions & Chronicles (/api/journey/*)."""

from contextlib import contextmanager
from typing import Annotated, Callable, List, Optional

from fastapi import APIRouter, Depends, FastAPI, Header, HTTPException, Query
from pydantic import BaseModel, Field

from arcane_poker.engine import IllegalActionError
from arcane_poker.progression.journey_manager import JourneySessionManager


class JourneyModeRequest(BaseModel):
    mode: str = "expedition"


class JourneyNewRequest(BaseModel):
    seed: Optional[int] = Field(default=None, ge=0, le=2**53 - 1)
    mode: str = "expedition"


class StarterCoreRequest(BaseModel):
    core_id: str
    mode: str = "expedition"


class StarterDraftRequest(BaseModel):
    power_id: str
    mode: str = "expedition"


class MapTravelRequest(BaseModel):
    node_id: str
    mode: str = "expedition"


class JourneyLoadoutRequest(BaseModel):
    grimoire_formation: Optional[List[str]] = Field(default=None, min_length=6, max_length=6)
    equipped_artifacts: Optional[List[str]] = Field(default=None, max_length=4)
    mode: str = "expedition"


class SellPowerRequest(BaseModel):
    power_id: str
    mode: str = "expedition"


class SellArtifactRequest(BaseModel):
    artifact_id: str
    mode: str = "expedition"


class StartJourneyDuelRequest(BaseModel):
    wager_id: Optional[str] = None
    mode: str = "expedition"


class JourneyActionRequest(BaseModel):
    type: str
    power_id: Optional[str] = None
    target_slot: Optional[int] = None
    secondary_index: Optional[int] = None
    decision_token: Optional[str] = None
    mode: str = "expedition"


class JourneyNextHandRequest(BaseModel):
    hand_number: int = Field(ge=0)
    decision_token: Optional[str] = None
    reserve_power: Optional[str] = None
    mode: str = "expedition"


class ClaimRewardOfferRequest(BaseModel):
    offer_id: str
    branch_upgrade_id: Optional[str] = None
    mode: str = "expedition"


class BuyMerchantOfferRequest(BaseModel):
    offer_id: str
    mode: str = "expedition"


class ChooseEventRequest(BaseModel):
    choice_id: str
    mode: str = "expedition"


def register_journey_routes(app: FastAPI, resolve_journey: Callable, *, isolated: bool = False) -> None:
    Journey = Annotated[JourneySessionManager, Depends(resolve_journey, scope="function")]
    Revision = Annotated[str | None, Header(alias="If-Match", max_length=96)]

    @contextmanager
    def mutation(journey_session: JourneySessionManager, mode: str, revision: str | None):
        with journey_session.lock:
            if isolated and revision != journey_session.revision_token(mode):
                raise HTTPException(412, detail="A jornada mudou. Tente novamente para retomar.")
            with journey_session.transaction(mode):
                yield
    router = APIRouter(prefix="/api/journey")

    @router.get("/catalog")
    def catalog(journey_session: Journey):
        return journey_session.get_catalog()

    @router.get("/overview")
    def overview(journey_session: Journey):
        with journey_session.lock:
            return journey_session.get_overview()

    @router.get("/records")
    def records(journey_session: Journey):
        with journey_session.lock:
            return journey_session.get_records()

    @router.get("/session")
    def current_session(journey_session: Journey, mode: str = Query(default="expedition")):
        try:
            with journey_session.lock:
                return journey_session.build_payload(include_step_events=False, mode=mode)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e

    @router.post("/new")
    def new_journey(journey_session: Journey, req: Optional[JourneyNewRequest] = None, revision: Revision = None):
        if isolated and req and req.seed is not None:
            raise HTTPException(400, detail="O sorteio é definido pelo servidor.")
        mode = req.mode if req else "expedition"
        try:
            with mutation(journey_session, mode, revision):
                return journey_session.start_new_journey(seed=req.seed if req else None, mode=mode)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e

    @router.post("/abandon")
    def abandon_journey(journey_session: Journey, req: Optional[JourneyModeRequest] = None, revision: Revision = None):
        mode = req.mode if req else "expedition"
        try:
            with mutation(journey_session, mode, revision):
                return journey_session.abandon_journey(mode=mode)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e

    @router.post("/starter/core")
    def starter_core(journey_session: Journey, req: StarterCoreRequest, revision: Revision = None):
        try:
            with mutation(journey_session, req.mode, revision):
                return journey_session.pick_starter_core(req.core_id, mode=req.mode)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e

    @router.post("/starter/draft")
    def starter_draft(journey_session: Journey, req: StarterDraftRequest, revision: Revision = None):
        try:
            with mutation(journey_session, req.mode, revision):
                return journey_session.pick_starter_draft(req.power_id, mode=req.mode)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e

    @router.post("/map/travel")
    def map_travel(journey_session: Journey, req: MapTravelRequest, revision: Revision = None):
        try:
            with mutation(journey_session, req.mode, revision):
                return journey_session.travel_to_node(req.node_id, mode=req.mode)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e

    @router.post("/prep/decline-challenge")
    def prep_decline_challenge(journey_session: Journey, req: Optional[JourneyModeRequest] = None, revision: Revision = None):
        mode = req.mode if req else "expedition"
        try:
            with mutation(journey_session, mode, revision):
                return journey_session.decline_optional_challenge(mode=mode)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e

    @router.post("/prep/loadout")
    def prep_loadout(journey_session: Journey, req: JourneyLoadoutRequest, revision: Revision = None):
        try:
            with mutation(journey_session, req.mode, revision):
                return journey_session.update_loadout(
                    grimoire_formation=req.grimoire_formation,
                    equipped_artifacts=req.equipped_artifacts,
                    mode=req.mode,
                )
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e

    @router.post("/prep/sell-power")
    def prep_sell_power(journey_session: Journey, req: SellPowerRequest, revision: Revision = None):
        try:
            with mutation(journey_session, req.mode, revision):
                return journey_session.sell_collection_power(req.power_id, mode=req.mode)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e

    @router.post("/prep/sell-artifact")
    def prep_sell_artifact(journey_session: Journey, req: SellArtifactRequest, revision: Revision = None):
        try:
            with mutation(journey_session, req.mode, revision):
                return journey_session.sell_owned_artifact(req.artifact_id, mode=req.mode)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e

    @router.post("/prep/start-duel")
    def prep_start_duel(journey_session: Journey, req: Optional[StartJourneyDuelRequest] = None, revision: Revision = None):
        mode = req.mode if req else "expedition"
        try:
            with mutation(journey_session, mode, revision):
                return journey_session.start_duel(wager_id=req.wager_id if req else None, mode=mode)
        except (IllegalActionError, ValueError) as e:
            raise HTTPException(status_code=400, detail=str(e)) from e

    @router.post("/match/action")
    def match_action(journey_session: Journey, req: JourneyActionRequest, revision: Revision = None):
        try:
            with mutation(journey_session, req.mode, revision):
                return journey_session.submit_match_action(
                    req.model_dump(exclude={"decision_token", "mode"}),
                    decision_token=req.decision_token,
                    mode=req.mode,
                )
        except (IllegalActionError, ValueError) as e:
            raise HTTPException(status_code=400, detail=str(e)) from e

    @router.post("/match/next-hand")
    def match_next_hand(journey_session: Journey, req: JourneyNextHandRequest, revision: Revision = None):
        try:
            with mutation(journey_session, req.mode, revision):
                return journey_session.continue_match_next_hand(
                    req.hand_number,
                    decision_token=req.decision_token,
                    reserve_power=req.reserve_power,
                    mode=req.mode,
                )
        except (IllegalActionError, ValueError) as e:
            raise HTTPException(status_code=400, detail=str(e)) from e

    @router.post("/match/continue")
    def match_continue(journey_session: Journey, req: Optional[JourneyModeRequest] = None, revision: Revision = None):
        mode = req.mode if req else "expedition"
        try:
            with mutation(journey_session, mode, revision):
                return journey_session.finish_match(mode=mode)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e

    @router.post("/reward/claim")
    def reward_claim(journey_session: Journey, req: ClaimRewardOfferRequest, revision: Revision = None):
        try:
            with mutation(journey_session, req.mode, revision):
                return journey_session.claim_reward(
                    req.offer_id,
                    branch_upgrade_id=req.branch_upgrade_id,
                    mode=req.mode,
                )
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e

    @router.post("/reward/reroll")
    def reward_reroll(journey_session: Journey, req: Optional[JourneyModeRequest] = None, revision: Revision = None):
        mode = req.mode if req else "expedition"
        try:
            with mutation(journey_session, mode, revision):
                return journey_session.reroll_reward(mode=mode)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e

    @router.post("/reward/skip")
    def reward_skip(journey_session: Journey, req: Optional[JourneyModeRequest] = None, revision: Revision = None):
        mode = req.mode if req else "expedition"
        try:
            with mutation(journey_session, mode, revision):
                return journey_session.skip_reward(mode=mode)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e

    @router.post("/merchant/buy")
    def merchant_buy(journey_session: Journey, req: BuyMerchantOfferRequest, revision: Revision = None):
        try:
            with mutation(journey_session, req.mode, revision):
                return journey_session.buy_merchant(req.offer_id, mode=req.mode)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e

    @router.post("/merchant/reroll")
    def merchant_reroll(journey_session: Journey, req: Optional[JourneyModeRequest] = None, revision: Revision = None):
        mode = req.mode if req else "expedition"
        try:
            with mutation(journey_session, mode, revision):
                return journey_session.reroll_merchant(mode=mode)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e

    @router.post("/merchant/sell-power")
    def merchant_sell_power(journey_session: Journey, req: SellPowerRequest, revision: Revision = None):
        try:
            with mutation(journey_session, req.mode, revision):
                return journey_session.sell_collection_power(req.power_id, mode=req.mode)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e

    @router.post("/merchant/sell-artifact")
    def merchant_sell_artifact(journey_session: Journey, req: SellArtifactRequest, revision: Revision = None):
        try:
            with mutation(journey_session, req.mode, revision):
                return journey_session.sell_owned_artifact(req.artifact_id, mode=req.mode)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e

    @router.post("/merchant/leave")
    def merchant_leave(journey_session: Journey, req: Optional[JourneyModeRequest] = None, revision: Revision = None):
        mode = req.mode if req else "expedition"
        try:
            with mutation(journey_session, mode, revision):
                return journey_session.leave_merchant(mode=mode)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e

    @router.post("/event/choose")
    def event_choose(journey_session: Journey, req: ChooseEventRequest, revision: Revision = None):
        try:
            with mutation(journey_session, req.mode, revision):
                return journey_session.choose_event(req.choice_id, mode=req.mode)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e

    @router.post("/act/advance")
    def act_advance(journey_session: Journey, req: Optional[JourneyModeRequest] = None, revision: Revision = None):
        mode = req.mode if req else "expedition"
        try:
            with mutation(journey_session, mode, revision):
                return journey_session.advance_to_next_act(mode=mode)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e

    @router.post("/act/conclude")
    def act_conclude(journey_session: Journey, req: Optional[JourneyModeRequest] = None, revision: Revision = None):
        mode = req.mode if req else "expedition"
        try:
            with mutation(journey_session, mode, revision):
                return journey_session.conclude_expedition_voluntarily(mode=mode)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e

    app.include_router(router)
