"""FastAPI routes for the isolated Strategic Gameplay Lab (Prototype 01)."""

from contextlib import nullcontext
from typing import Annotated, Callable, List, Optional

from fastapi import APIRouter, Depends, FastAPI, Header
from pydantic import BaseModel, Field, StrictBool

from arcane_poker.api.player_errors import (
    command_error,
    player_error,
    require_recovery_confirmation,
)
from arcane_poker.engine import IllegalActionError
from arcane_poker.engine.duel_rules import (
    P02_ARCANA_RECOVERY,
    P02_CONCENTRATE_MODE,
    P02_WINS_TO_FINISH,
    ConcentrateMode,
)
from arcane_poker.lab.power_catalog import (
    GRIMOIRE_CONDITION,
    GRIMOIRE_PILOTS,
    GRIMOIRE_VERSIONS,
)
from arcane_poker.lab.session import LabSessionManager


class DuelStartRequest(BaseModel):
    seed: Optional[int] = None
    p0_powers: Optional[List[str]] = Field(default=None, min_length=3, max_length=3)
    opponent_archetype: Optional[str] = None


class LabStartRequest(DuelStartRequest):
    variant_id: str = "hybrid_5p_6c"
    scenario_id: str = "random_free"
    opponent_policy_id: str = "heuristic"
    opponent_powers: Optional[List[str]] = Field(default=None, min_length=3, max_length=3)
    sealed_reveal_phase_index: Optional[int] = -999
    max_powers_per_hand: Optional[int] = -999
    single_use_powers_per_hand: Optional[StrictBool] = None
    allow_sealed_power_exception: Optional[bool] = None
    hands_to_win_match: int = Field(default=2, ge=1, le=3)
    arcana_recovery: Optional[int] = Field(default=None, ge=0, le=5)
    concentrate_mode: ConcentrateMode = "once"
    max_arcana: Optional[int] = Field(default=None, ge=4, le=6)


class PowerLabStartRequest(BaseModel):
    power_condition: str = "aberturas"
    p0_powers: Optional[List[str]] = Field(default=None, min_length=3, max_length=3)
    opponent_policy_id: str = "strategic"
    open_reproduction: StrictBool = False
    seed: Optional[int] = Field(default=None, ge=0, le=2**53 - 1)


class GrimoireStartRequest(BaseModel):
    replace_unreadable: bool = False
    power_condition: str = GRIMOIRE_CONDITION
    p0_powers: Optional[List[str]] = Field(default=None, min_length=6, max_length=6)
    opponent_archetype: Optional[str] = None
    opponent_policy_id: str = "strategic"
    open_reproduction: StrictBool = False
    seed: Optional[int] = Field(default=None, ge=0, le=2**53 - 1)


class LabActionRequest(BaseModel):
    type: str
    power_id: Optional[str] = None
    target_slot: Optional[int] = None
    secondary_index: Optional[int] = None
    decision_token: Optional[str] = None


class LabSwitchVariantRequest(BaseModel):
    variant_id: str


class LabRestartRequest(BaseModel):
    seed: Optional[int] = None


class NextHandRequest(BaseModel):
    hand_number: int = Field(ge=0)
    decision_token: Optional[str] = None
    reserve_power: Optional[str] = None


def observe_grimoire(session, command, selection=None, fallback=None):
    observer = getattr(session, "_analytics_observer", None) or fallback
    return observer(session, command, selection) if observer else nullcontext()


def _match_routes(resolve_session: Callable, *, powers: bool = False, grimoire: bool = False,
                  observe=None) -> APIRouter:
    router = APIRouter()
    Match = Annotated[LabSessionManager, Depends(resolve_session, scope="function")]

    @router.get("/session")
    def current_session(session: Match):
        with session.lock:
            return session.build_payload(include_step_events=False)

    @router.post("/action")
    def action(session: Match, req: LabActionRequest):
        try:
            with (session.power_transaction() if powers else session.lock):
                session.load_snapshot()
                if session.isolated:
                    require_recovery_confirmation(session.snapshot_recovery, False)
                if powers:
                    if session.isolated and req.decision_token != session.decision_token():
                        raise player_error(412, "errors.tableChanged", "A mesa mudou. Tente novamente para retomar.")
                    session.require_current_decision(req.decision_token)
                with observe_grimoire(session, "duel/action", {"type": req.type, "power_id": req.power_id}, observe):
                    return session.submit_action(req.model_dump(exclude={"decision_token"}))
        except (IllegalActionError, ValueError) as e:
            detail = "Esta ação não está disponível. Atualize a mesa para continuar." if powers else str(e)
            raise command_error(e, legacy_detail=detail if powers else None) from e

    @router.post("/next-hand")
    def next_hand(session: Match, req: Optional[NextHandRequest] = None):
        try:
            with (session.power_transaction() if powers else session.lock):
                session.load_snapshot()
                if session.isolated:
                    require_recovery_confirmation(session.snapshot_recovery, False)
                if grimoire and req:
                    if session.isolated and session.active_match and req.hand_number != session.active_match.hand_number:
                        raise player_error(412, "errors.tableChanged", "A mesa mudou. Tente novamente para retomar.")
                    with observe_grimoire(session, "duel/next-hand", {"reserve_power": req.reserve_power}, observe):
                        return session.continue_grimoire(req.hand_number, req.decision_token, req.reserve_power)
                if powers:
                    session.require_current_decision(req.decision_token if req else None)
                return session.start_next_hand(req.hand_number if req else None)
        except (IllegalActionError, ValueError) as e:
            detail = "Esta ação não está disponível. Atualize a mesa para continuar." if powers else str(e)
            raise command_error(e, legacy_detail=detail if powers else None) from e

    return router


def register_public_grimoire(app: FastAPI, resolve_session: Callable) -> None:
    router = _match_routes(resolve_session, powers=True, grimoire=True)
    Match = Annotated[LabSessionManager, Depends(resolve_session, scope="function")]

    @router.get("/catalog")
    def catalog():
        return LabSessionManager.get_grimoire_catalog(include_lab_profiles=False)

    @router.post("/start")
    def start(session: Match, req: GrimoireStartRequest, revision: str | None = Header(None, alias="If-Match", max_length=96)):
        if (req.power_condition != GRIMOIRE_CONDITION or req.seed is not None or req.open_reproduction
                or req.opponent_policy_id != "strategic"):
            raise player_error(400, "errors.duelConfigurationUnavailable", "Configuração indisponível para este duelo.")
        with session.lock:
            if revision != session.revision_token():
                raise player_error(412, "errors.tableChanged", "A mesa mudou. Reconecte para continuar.")
            require_recovery_confirmation(session.snapshot_recovery, req.replace_unreadable)
            try:
                with observe_grimoire(session, "duel/start"), session.power_transaction():
                    return session.start_session(req.model_dump(exclude={"replace_unreadable"}))
            except ValueError as e:
                raise player_error(400, "errors.duelFormationUnavailable", "Formação ou rival indisponível para este duelo.") from e

    app.include_router(router, prefix="/api/grimoire")


def register_lab_routes(
    app: FastAPI, lab_session: LabSessionManager, duel_session: LabSessionManager,
    power_lab_session: LabSessionManager, grimoire_session: LabSessionManager, *, observe=None,
) -> None:
    app.state.lab_session = lab_session
    app.state.duel_session = duel_session
    app.include_router(_match_routes(lambda: lab_session), prefix="/api/lab")
    app.include_router(_match_routes(lambda: duel_session), prefix="/api/duel")
    app.include_router(_match_routes(lambda: power_lab_session, powers=True), prefix="/api/powers")
    app.include_router(_match_routes(lambda: grimoire_session, powers=True, grimoire=True, observe=observe), prefix="/api/grimoire")

    @app.get("/api/grimoire/catalog")
    def grimoire_catalog():
        return grimoire_session.get_grimoire_catalog()

    @app.post("/api/grimoire/start")
    def grimoire_start(req: GrimoireStartRequest):
        try:
            if req.power_condition not in GRIMOIRE_PILOTS:
                raise ValueError("Perfil experimental indisponível para um novo duelo.")
            with observe_grimoire(grimoire_session, "duel/start", fallback=observe), grimoire_session.power_transaction():
                return grimoire_session.start_session(req.model_dump())
        except ValueError as e:
            raise command_error(e) from e

    @app.get("/api/powers/catalog")
    def power_lab_catalog():
        return power_lab_session.get_power_lab_catalog()

    @app.post("/api/powers/start")
    def power_lab_start(req: PowerLabStartRequest):
        try:
            if req.power_condition in GRIMOIRE_VERSIONS:
                raise ValueError("Condição de poderes desconhecida.")
            with power_lab_session.power_transaction():
                return power_lab_session.start_session(req.model_dump())
        except ValueError as e:
            raise command_error(e)

    @app.get("/api/lab/catalog")
    def lab_catalog():
        return lab_session.get_catalog()

    @app.post("/api/duel/start")
    def duel_start(req: DuelStartRequest):
        try:
            with duel_session.lock:
                return duel_session.start_session({
                    **req.model_dump(),
                    "hands_to_win_match": P02_WINS_TO_FINISH,
                    "arcana_recovery": P02_ARCANA_RECOVERY,
                    "concentrate_mode": P02_CONCENTRATE_MODE,
                })
        except ValueError as e:
            raise command_error(e)

    @app.post("/api/lab/start")
    def lab_start(req: LabStartRequest):
        try:
            with lab_session.lock:
                return lab_session.start_session(req.model_dump())
        except ValueError as e:
            raise command_error(e)

    @app.post("/api/lab/restart")
    def lab_restart(req: LabRestartRequest):
        try:
            with lab_session.lock:
                return lab_session.restart_session(new_seed=req.seed)
        except ValueError as e:
            raise command_error(e)

    @app.post("/api/lab/switch-variant")
    def lab_switch_variant(req: LabSwitchVariantRequest):
        try:
            with lab_session.lock:
                return lab_session.switch_variant(req.variant_id)
        except ValueError as e:
            raise command_error(e)

    @app.get("/api/lab/telemetry")
    def lab_telemetry():
        with lab_session.lock:
            return lab_session.get_telemetry_summary()

    @app.post("/api/lab/telemetry/reset")
    def lab_telemetry_reset():
        with lab_session.lock:
            return lab_session.reset_telemetry()
