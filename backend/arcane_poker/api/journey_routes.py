"""FastAPI routes for Arcane Poker Expeditions & Chronicles (/api/journey/*)."""

from contextlib import contextmanager, nullcontext
from typing import Annotated, Callable, List, Optional

from fastapi import APIRouter, Depends, FastAPI, Header, Query
from fastapi.routing import APIRoute
from pydantic import BaseModel, Field

from arcane_poker.api.player_errors import (
    command_error,
    player_error,
    require_recovery_confirmation,
)
from arcane_poker.engine import IllegalActionError
from arcane_poker.progression.journey_manager import JourneySessionManager


class JourneyModeRequest(BaseModel):
    mode: str = "expedition"


class JourneyRecoveryRequest(JourneyModeRequest):
    replace_unreadable: bool = False


class JourneyNewRequest(JourneyRecoveryRequest):
    seed: Optional[int] = Field(default=None, ge=0, le=2**53 - 1)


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


class BuyPrepServiceRequest(JourneyModeRequest):
    service_id: str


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


def register_journey_routes(
    app: FastAPI, resolve_journey: Callable, *, isolated: bool = False,
    route_class: type[APIRoute] = APIRoute, record_command: Callable[[str], None] | None = None,
    observe_command: Callable | None = None,
) -> None:
    Journey = Annotated[JourneySessionManager, Depends(resolve_journey, scope="function")]
    Revision = Annotated[str | None, Header(alias="If-Match", max_length=96)]

    @contextmanager
    def mutation(journey_session: JourneySessionManager, mode: str, revision: str | None, command: str,
                 *, replace_unreadable=False, selection=None):
        with journey_session.lock:
            if journey_session.use_revision_tokens and revision != journey_session.revision_token(mode):
                raise player_error(412, "errors.journeyChanged", "A jornada mudou. Tente novamente para retomar.")
            if isolated:
                require_recovery_confirmation(journey_session.snapshot_recovery(mode), replace_unreadable)
            observer = observe_command or getattr(journey_session, "_analytics_observer", None)
            observation = observer(mode, command, selection) if observer else nullcontext()
            with observation, journey_session.transaction(mode):
                yield
                if record_command is not None:
                    record_command(mode)
    router = APIRouter(prefix="/api/journey", route_class=route_class)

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
            raise command_error(e) from e

    @router.post("/new")
    def new_journey(journey_session: Journey, req: Optional[JourneyNewRequest] = None, revision: Revision = None):
        if isolated and req and req.seed is not None:
            raise player_error(400, "errors.serverDeterminesDraw", "O sorteio é definido pelo servidor.")
        mode = req.mode if req else "expedition"
        try:
            with mutation(journey_session, mode, revision, "new", replace_unreadable=bool(req and req.replace_unreadable)):
                return journey_session.start_new_journey(seed=req.seed if req else None, mode=mode)
        except ValueError as e:
            raise command_error(e) from e

    @router.post("/abandon")
    def abandon_journey(journey_session: Journey, req: Optional[JourneyRecoveryRequest] = None, revision: Revision = None):
        mode = req.mode if req else "expedition"
        try:
            with mutation(journey_session, mode, revision, "abandon", replace_unreadable=bool(req and req.replace_unreadable)):
                return journey_session.abandon_journey(mode=mode)
        except ValueError as e:
            raise command_error(e) from e

    @router.post("/starter/core")
    def starter_core(journey_session: Journey, req: StarterCoreRequest, revision: Revision = None):
        try:
            with mutation(journey_session, req.mode, revision, "starter/core"):
                return journey_session.pick_starter_core(req.core_id, mode=req.mode)
        except ValueError as e:
            raise command_error(e) from e

    @router.post("/starter/draft")
    def starter_draft(journey_session: Journey, req: StarterDraftRequest, revision: Revision = None):
        try:
            with mutation(journey_session, req.mode, revision, "starter/draft"):
                return journey_session.pick_starter_draft(req.power_id, mode=req.mode)
        except ValueError as e:
            raise command_error(e) from e

    @router.post("/map/travel")
    def map_travel(journey_session: Journey, req: MapTravelRequest, revision: Revision = None):
        try:
            with mutation(journey_session, req.mode, revision, "map/travel"):
                return journey_session.travel_to_node(req.node_id, mode=req.mode)
        except ValueError as e:
            raise command_error(e) from e

    @router.post("/prep/decline-challenge")
    def prep_decline_challenge(journey_session: Journey, req: Optional[JourneyModeRequest] = None, revision: Revision = None):
        mode = req.mode if req else "expedition"
        try:
            with mutation(journey_session, mode, revision, "prep/decline-challenge"):
                return journey_session.decline_optional_challenge(mode=mode)
        except ValueError as e:
            raise command_error(e) from e

    @router.post("/prep/loadout")
    def prep_loadout(journey_session: Journey, req: JourneyLoadoutRequest, revision: Revision = None):
        try:
            with mutation(journey_session, req.mode, revision, "prep/loadout"):
                return journey_session.update_loadout(
                    grimoire_formation=req.grimoire_formation,
                    equipped_artifacts=req.equipped_artifacts,
                    mode=req.mode,
                )
        except ValueError as e:
            raise command_error(e) from e

    @router.post("/prep/sell-power")
    def prep_sell_power(journey_session: Journey, req: SellPowerRequest, revision: Revision = None):
        try:
            with mutation(journey_session, req.mode, revision, "prep/sell-power"):
                return journey_session.sell_collection_power(req.power_id, mode=req.mode)
        except ValueError as e:
            raise command_error(e) from e

    @router.post("/prep/sell-artifact")
    def prep_sell_artifact(journey_session: Journey, req: SellArtifactRequest, revision: Revision = None):
        try:
            with mutation(journey_session, req.mode, revision, "prep/sell-artifact"):
                return journey_session.sell_owned_artifact(req.artifact_id, mode=req.mode)
        except ValueError as e:
            raise command_error(e) from e

    @router.post("/prep/service")
    def prep_buy_service(journey_session: Journey, req: BuyPrepServiceRequest, revision: Revision = None):
        try:
            with mutation(journey_session, req.mode, revision, "prep/service"):
                return journey_session.buy_prep_service(req.service_id, mode=req.mode)
        except ValueError as e:
            raise command_error(e) from e

    @router.post("/prep/start-duel")
    def prep_start_duel(journey_session: Journey, req: Optional[StartJourneyDuelRequest] = None, revision: Revision = None):
        mode = req.mode if req else "expedition"
        try:
            with mutation(journey_session, mode, revision, "prep/start-duel", selection={"wager_id": req.wager_id if req else None}):
                return journey_session.start_duel(wager_id=req.wager_id if req else None, mode=mode)
        except (IllegalActionError, ValueError) as e:
            raise command_error(e) from e

    @router.post("/match/action")
    def match_action(journey_session: Journey, req: JourneyActionRequest, revision: Revision = None):
        try:
            with mutation(journey_session, req.mode, revision, "match/action", selection={"type": req.type, "power_id": req.power_id}):
                return journey_session.submit_match_action(
                    req.model_dump(exclude={"decision_token", "mode"}),
                    decision_token=req.decision_token,
                    mode=req.mode,
                )
        except (IllegalActionError, ValueError) as e:
            raise command_error(e) from e

    @router.post("/match/next-hand")
    def match_next_hand(journey_session: Journey, req: JourneyNextHandRequest, revision: Revision = None):
        try:
            with mutation(journey_session, req.mode, revision, "match/next-hand", selection={"reserve_power": req.reserve_power}):
                return journey_session.continue_match_next_hand(
                    req.hand_number,
                    decision_token=req.decision_token,
                    reserve_power=req.reserve_power,
                    mode=req.mode,
                )
        except (IllegalActionError, ValueError) as e:
            raise command_error(e) from e

    @router.post("/match/continue")
    def match_continue(journey_session: Journey, req: Optional[JourneyModeRequest] = None, revision: Revision = None):
        mode = req.mode if req else "expedition"
        try:
            with mutation(journey_session, mode, revision, "match/continue"):
                return journey_session.finish_match(mode=mode)
        except ValueError as e:
            raise command_error(e) from e

    @router.post("/reward/claim")
    def reward_claim(journey_session: Journey, req: ClaimRewardOfferRequest, revision: Revision = None):
        try:
            with mutation(journey_session, req.mode, revision, "reward/claim", selection={"offer_id": req.offer_id, "branch_upgrade_id": req.branch_upgrade_id}):
                return journey_session.claim_reward(
                    req.offer_id,
                    branch_upgrade_id=req.branch_upgrade_id,
                    mode=req.mode,
                )
        except ValueError as e:
            raise command_error(e) from e

    @router.post("/reward/reroll")
    def reward_reroll(journey_session: Journey, req: Optional[JourneyModeRequest] = None, revision: Revision = None):
        mode = req.mode if req else "expedition"
        try:
            with mutation(journey_session, mode, revision, "reward/reroll"):
                return journey_session.reroll_reward(mode=mode)
        except ValueError as e:
            raise command_error(e) from e

    @router.post("/reward/skip")
    def reward_skip(journey_session: Journey, req: Optional[JourneyModeRequest] = None, revision: Revision = None):
        mode = req.mode if req else "expedition"
        try:
            with mutation(journey_session, mode, revision, "reward/skip"):
                return journey_session.skip_reward(mode=mode)
        except ValueError as e:
            raise command_error(e) from e

    @router.post("/merchant/buy")
    def merchant_buy(journey_session: Journey, req: BuyMerchantOfferRequest, revision: Revision = None):
        try:
            with mutation(journey_session, req.mode, revision, "merchant/buy", selection={"offer_id": req.offer_id}):
                return journey_session.buy_merchant(req.offer_id, mode=req.mode)
        except ValueError as e:
            raise command_error(e) from e

    @router.post("/merchant/reroll")
    def merchant_reroll(journey_session: Journey, req: Optional[JourneyModeRequest] = None, revision: Revision = None):
        mode = req.mode if req else "expedition"
        try:
            with mutation(journey_session, mode, revision, "merchant/reroll"):
                return journey_session.reroll_merchant(mode=mode)
        except ValueError as e:
            raise command_error(e) from e

    @router.post("/merchant/sell-power")
    def merchant_sell_power(journey_session: Journey, req: SellPowerRequest, revision: Revision = None):
        try:
            with mutation(journey_session, req.mode, revision, "merchant/sell-power"):
                return journey_session.sell_collection_power(req.power_id, mode=req.mode)
        except ValueError as e:
            raise command_error(e) from e

    @router.post("/merchant/sell-artifact")
    def merchant_sell_artifact(journey_session: Journey, req: SellArtifactRequest, revision: Revision = None):
        try:
            with mutation(journey_session, req.mode, revision, "merchant/sell-artifact"):
                return journey_session.sell_owned_artifact(req.artifact_id, mode=req.mode)
        except ValueError as e:
            raise command_error(e) from e

    @router.post("/merchant/leave")
    def merchant_leave(journey_session: Journey, req: Optional[JourneyModeRequest] = None, revision: Revision = None):
        mode = req.mode if req else "expedition"
        try:
            with mutation(journey_session, mode, revision, "merchant/leave"):
                return journey_session.leave_merchant(mode=mode)
        except ValueError as e:
            raise command_error(e) from e

    @router.post("/event/choose")
    def event_choose(journey_session: Journey, req: ChooseEventRequest, revision: Revision = None):
        try:
            with mutation(journey_session, req.mode, revision, "event/choose"):
                return journey_session.choose_event(req.choice_id, mode=req.mode)
        except ValueError as e:
            raise command_error(e) from e

    @router.post("/act/advance")
    def act_advance(journey_session: Journey, req: Optional[JourneyModeRequest] = None, revision: Revision = None):
        mode = req.mode if req else "expedition"
        try:
            with mutation(journey_session, mode, revision, "act/advance"):
                return journey_session.advance_to_next_act(mode=mode)
        except ValueError as e:
            raise command_error(e) from e

    @router.post("/act/conclude")
    def act_conclude(journey_session: Journey, req: Optional[JourneyModeRequest] = None, revision: Revision = None):
        mode = req.mode if req else "expedition"
        try:
            with mutation(journey_session, mode, revision, "act/conclude"):
                return journey_session.conclude_expedition_voluntarily(mode=mode)
        except ValueError as e:
            raise command_error(e) from e

    app.include_router(router)
