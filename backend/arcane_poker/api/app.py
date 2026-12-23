"""FastAPI local backend serving REST API and production frontend bundle."""

from __future__ import annotations

import os
from contextlib import asynccontextmanager, contextmanager
from functools import wraps
from pathlib import Path
from threading import Lock
from typing import Optional

from fastapi import APIRouter, FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from arcane_poker.api.journey_routes import register_journey_routes
from arcane_poker.api.lab_routes import register_lab_routes, register_public_grimoire
from arcane_poker.api.observability import RequestObservability
from arcane_poker.api.onboarding_routes import register_onboarding_routes
from arcane_poker.api.player_errors import (
    command_error,
    error_payload,
    localized_http_error,
    localized_snapshot_error,
    player_error,
)
from arcane_poker.api.player_sessions import PlayerSessions, PreviewIdentity
from arcane_poker.api.request_limits import CommandBodyLimit
from arcane_poker.api.schemas import (
    ClaimRewardRequest,
    DraftPickRequest,
    EquipPowersRequest,
    EventChoiceRequest,
    MatchActionRequest,
    NewRunRequest,
    RunAiEvalRequest,
    UpdateSettingsRequest,
)
from arcane_poker.api.session import GameSessionManager
from arcane_poker.config.balance import GAME_VERSION, RULES_VERSION
from arcane_poker.engine import IllegalActionError
from arcane_poker.lab.power_catalog import GRIMOIRE_VERSION
from arcane_poker.lab.session import LabSessionManager
from arcane_poker.persistence.compatibility import (
    SnapshotProblem,
    SnapshotReadUnavailable,
)
from arcane_poker.persistence.writer_lock import exclusive_writer
from arcane_poker.player_text import PlayerText
from arcane_poker.progression.journey_manager import JourneySessionManager
from arcane_poker.progression.strategic_rival import ExpeditionPolicy


def create_app(
    data_dir: Optional[Path | str] = None,
    checkpoint_dir: Optional[Path | str] = None,
    reports_dir: Optional[Path | str] = None,
    frontend_dist_dir: Optional[Path | str] = None,
    lab_data_dir: Optional[Path | str] = None,
    *,
    mode: str | None = None,
    session_key: str | None = None,
    session_capacity: int | None = None,
    secure_cookie: bool | None = None,
) -> FastAPI:
    root = Path(__file__).resolve().parents[3]
    mode = mode if mode is not None else os.environ.get("ARCANE_MODE", "local")
    if mode not in {"local", "isolated", "web"}:
        raise ValueError("ARCANE_MODE must be local, isolated or web")
    if (os.environ.get("RENDER") == "true" or os.environ.get("ARCANE_DEPLOY_ENVIRONMENT")) and mode != "web":
        raise ValueError("Hosted environments must use web mode")
    qa_dir = None
    if mode == "local" and os.environ.get("ARCANE_QA_ENABLED") == "1":
        from arcane_poker.qa.runtime import session_directory

        qa_dir = session_directory(root, overrides=(data_dir, checkpoint_dir, reports_dir, lab_data_dir, session_key))
    web = None
    if mode == "web":
        from arcane_poker.api.web_runtime import WEB_VERSION, WebRuntime
        from arcane_poker.persistence.postgres import StorageBusy

        web = WebRuntime()
    isolated = mode != "local"
    if mode == "isolated" and data_dir is None and not os.environ.get("ARCANE_DATA_DIR"):
        raise ValueError("ARCANE_DATA_DIR is required in isolated mode")
    if session_capacity is None:
        session_capacity = int(os.environ.get("ARCANE_SESSION_CAPACITY", "128")) if isolated else 128
    if session_capacity < 1:
        raise ValueError("The session capacity must be positive")
    if secure_cookie is None:
        secure_cookie = os.environ.get("ARCANE_COOKIE_SECURE", "1") != "0"
    d_dir = Path(data_dir) if data_dir is not None else Path(os.environ.get("ARCANE_DATA_DIR", root / "data"))
    c_dir = (
        Path(checkpoint_dir)
        if checkpoint_dir is not None
        else Path(os.environ.get("ARCANE_CHECKPOINT_DIR", root / "training_data" / "checkpoints"))
    )
    r_dir = (
        Path(reports_dir)
        if reports_dir is not None
        else Path(os.environ.get("ARCANE_REPORTS_DIR", root / "reports"))
    )
    f_dist = (
        Path(frontend_dist_dir)
        if frontend_dist_dir is not None
        else Path(os.environ.get("ARCANE_FRONTEND_DIST", root / "frontend" / "dist"))
    )
    l_dir = (
        Path(lab_data_dir)
        if lab_data_dir is not None
        else Path(os.environ.get("ARCANE_LAB_DATA_DIR", d_dir / "lab_p01"))
    )

    if qa_dir is not None:
        d_dir = qa_dir / "data"
        c_dir = qa_dir / "model-checkpoints"
        r_dir = qa_dir / "reports"
        l_dir = qa_dir / "labs"
        qa_dist = frontend_dist_dir or os.environ.get("ARCANE_FRONTEND_DIST") or qa_dir / "frontend"
        f_dist = Path(qa_dist).resolve()
        if qa_dir not in f_dist.parents:
            raise ValueError("Arcane QA frontend must be built inside the isolated session")
    elif web is None and (f_dist / "qa" / "index.html").is_file():
        raise ValueError("The QA frontend is available only in a dedicated local QA instance")

    hosted_analytics = None
    if web is not None and getattr(web, "environment", None) == "staging" and os.environ.get("ARCANE_TELEMETRY_STAGING") == "1":
        from arcane_poker.qa.telemetry.hosted import (
            configure as configure_stage_analytics,
        )

        hosted_analytics = configure_stage_analytics(web)
        web.analytics = hosted_analytics

    capture = None
    if qa_dir is not None and os.environ.get("ARCANE_QA_TELEMETRY") == "1":
        from arcane_poker.qa.telemetry.qa import configure

        capture = configure(qa_dir)

    @asynccontextmanager
    async def isolated_lifespan(app: FastAPI):
        if web is not None:
            web.store.pool.open()
            if hosted_analytics:
                hosted_analytics.collector.start()
            try:
                yield
            finally:
                if hosted_analytics:
                    hosted_analytics.collector.close()
                web.store.pool.close()
            return
        with exclusive_writer(qa_dir if qa_dir is not None else d_dir):
            if capture:
                capture.collector.start()
            try:
                yield
            finally:
                if capture:
                    capture.collector.close()

    app = FastAPI(
        title="Arcane Poker API", version=GAME_VERSION,
        docs_url=None if isolated else "/docs", redoc_url=None if isolated else "/redoc",
        openapi_url=None if isolated else "/openapi.json",
        lifespan=isolated_lifespan if isolated or qa_dir is not None else None,
    )
    # Hosted defaults travel with the Render commit, including on rollback.
    practice_enabled = qa_dir is not None or os.environ.get(
        "ARCANE_CHRONICLES_ONBOARDING", "1" if web is not None else "0",
    ) == "1"
    register_onboarding_routes(app, practice_enabled=practice_enabled)
    app.add_exception_handler(HTTPException, localized_http_error)
    app.add_exception_handler(SnapshotProblem, localized_snapshot_error)
    identity = None
    players = None
    session = None
    local_lock = Lock()
    if web is not None:
        from arcane_poker.api.feedback_routes import register_feedback_routes

        app.add_middleware(CommandBodyLimit, limit=16 * 1024)
        register_journey_routes(app, web.journey, isolated=True)
        register_public_grimoire(app, web.grimoire)
        if hosted_analytics:
            hosted_analytics.register(app)
        if web.feedback.enabled:
            register_feedback_routes(app, web)
    elif isolated:
        app.add_middleware(CommandBodyLimit, limit=16 * 1024)
        identity = PreviewIdentity(session_key or os.environ.get("ARCANE_SESSION_KEY", ""), secure=secure_cookie)
        players = PlayerSessions(d_dir / "players", session_capacity)
        register_journey_routes(app, players.journey_dependency(identity), isolated=True)
        register_public_grimoire(app, players.grimoire_dependency(identity))
    else:
        session = GameSessionManager(data_dir=d_dir, checkpoint_dir=c_dir, reports_dir=r_dir)
        app.state.session = session
        lab_session = LabSessionManager(lab_dir=l_dir)
        duel_session = LabSessionManager(lab_dir=l_dir / "duel_p02")
        if qa_dir is not None:
            from arcane_poker.qa.journey import QaJourneySession

            journey_session = QaJourneySession(d_dir / "progression_p04")
        else:
            journey_session = JourneySessionManager(
                journey_dir=d_dir / "progression_p04",
                expedition_policy=ExpeditionPolicy.load(os.environ.get("ARCANE_STRATEGIC_EXPEDITION_MANIFEST")),
            )
        app.state.journey_session = journey_session
        register_lab_routes(app, lab_session, duel_session, LabSessionManager(l_dir / "powers_p03_2a"),
                            LabSessionManager(l_dir / "duel_p03"), observe=capture.observe_duel if capture else None)
        if qa_dir is not None:
            from arcane_poker.qa.routes import register_qa_routes
            from arcane_poker.qa.runtime import protect_local_instance

            protect_local_instance(app)
            register_qa_routes(app, journey_session, qa_dir, capture=capture)
        else:
            register_journey_routes(app, lambda: journey_session)
            app.add_middleware(
                CORSMiddleware,
                allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
                allow_methods=["GET", "POST"],
                allow_headers=["Content-Type", "If-Match"],
            )

    @contextmanager
    def profile_session(request: Request, response: Response | None = None):
        if identity is None or players is None:
            with local_lock:
                yield session
            return
        owner = identity.resolve(request)
        if owner is None:
            if response is None:
                raise player_error(401, "errors.sessionExpired", "Sua sessão expirou. Volte ao menu para jogar.")
            owner = identity.issue(response)
        with players.lease(owner) as entry, entry.lock:
            if entry.game is None:
                entry.game = GameSessionManager(entry.root, c_dir, r_dir, profile_only=True)
            yield entry.game

    def serialize_local(handler):
        @wraps(handler)
        def locked(*args, **kwargs):
            with local_lock:
                return handler(*args, **kwargs)

        return locked

    local_routes = APIRouter()

    if isolated:
        @app.middleware("http")
        async def private_api(request: Request, call_next):
            if web is not None:
                return await web.protect(request, call_next)
            if not request.url.path.startswith("/api/"):
                return await call_next(request)
            origin = request.headers.get("origin")
            same_origin = f"{request.url.scheme}://{request.url.netloc}"
            if (origin and origin != same_origin) or request.headers.get("sec-fetch-site") == "cross-site":
                return JSONResponse(error_payload(PlayerText("errors.originUnavailable", "Origem indisponível.")), status_code=403)
            response = await call_next(request)
            response.headers["Cache-Control"] = "no-store"
            return response

        @app.exception_handler(RequestValidationError)
        async def invalid_request(request: Request, exc: RequestValidationError):
            return JSONResponse(error_payload(PlayerText("errors.invalidCommand", "Dados inválidos para esta ação.")), status_code=422)

    @app.exception_handler(SnapshotReadUnavailable)
    async def storage_error(request: Request, exc: OSError):
        request.state.api_error_code = "storage_unavailable"
        return JSONResponse(error_payload(PlayerText("errors.progressUnavailable", "Não foi possível acessar o progresso. Tente novamente.")), status_code=503)

    if isolated:
        app.add_exception_handler(OSError, storage_error)

    product_versions = {
        "game_version": GAME_VERSION,
        "classic_rules_version": RULES_VERSION,
        "strategic_rules_version": GRIMOIRE_VERSION,
    }

    @app.get("/api/health")
    def health():
        return {
            "status": "ok",
            **product_versions,
            "rules_version": GRIMOIRE_VERSION if web is not None else RULES_VERSION,
            "loaded_models_count": len(session.registry.list_loaded_models()) if session else 0,
            "incompatible_models_count": len(session.registry.list_incompatible_models()) if session else 0,
            **({"release": web.version, "web_version": WEB_VERSION} if web is not None else {}),
        }

    @app.get("/api/bootstrap")
    def bootstrap(request: Request, response: Response):
        if web is not None:
            # A signed-in player can reopen account controls to retry a pending deletion.
            with web.player(request, optional=True, read_only=True) as (principal, snapshots):
                try:
                    profile = web.profile(principal, snapshots)
                    profile_issue = {}
                except SnapshotProblem as exc:
                    # Authentication and game slots remain available while profile writes are blocked.
                    profile = web.profile(None, None)
                    profile_issue = {"profile_issue": exc.kind}
                account = "none" if principal is None else "visitor" if principal.anonymous else "registered"
                return {**profile.get_bootstrap(), **product_versions, **profile_issue,
                        "local_tools": False, "account": account, "chronicles_onboarding": practice_enabled,
                        "release": web.version, "web_version": WEB_VERSION}
        with profile_session(request, response) as profile:
            return {**profile.get_bootstrap(), **product_versions, "local_tools": not isolated,
                    "chronicles_onboarding": practice_enabled}

    @app.post("/api/settings")
    def update_settings(req: UpdateSettingsRequest, request: Request):
        if isolated and req.ai_policy_mode is not None:
            raise player_error(400, "errors.rivalConfigurationUnavailable", "Configuração de rival indisponível.")
        if web is not None:
            with web.player(request) as (principal, snapshots):
                return web.profile(principal, snapshots).update_settings(**req.model_dump())
        with profile_session(request) as profile:
            return profile.update_settings(**req.model_dump())

    if web is not None:
        @app.exception_handler(StorageBusy)
        async def storage_busy(request: Request, exc: StorageBusy):
            return await localized_http_error(request, web.busy_error())

        @app.get("/api/ready")
        def ready():
            if web.feedback.enabled:
                web.store.readiness(feedback=True, feedback_transfer_consent=web.feedback.require_transfer_consent)
            else:
                web.store.readiness()
            return {"status": "ready", "release": web.version, **product_versions, "rules_version": GRIMOIRE_VERSION,
                    **({"environment": web.environment} if web.environment else {})}

        @app.post("/api/account/delete", status_code=204)
        def delete_account(request: Request):
            web.delete_account(request)
            return Response(status_code=204)

    @local_routes.post("/api/run/new")
    @serialize_local
    def start_new_run(req: NewRunRequest):
        return session.start_new_run(seed=req.seed)

    @local_routes.post("/api/run/migrate-legacy")
    @serialize_local
    def migrate_legacy_run():
        try:
            return session.migrate_legacy_run()
        except ValueError as e:
            raise command_error(e) from None

    @local_routes.get("/api/replays")
    @serialize_local
    def list_replays():
        return {
            "rules_version": RULES_VERSION,
            "replays": session.store.list_match_replays(),
        }

    @local_routes.get("/api/run/current")
    @serialize_local
    def get_current_run():
        return session.build_session_payload()

    @local_routes.post("/api/run/abandon")
    @serialize_local
    def abandon_run():
        return session.abandon_run()

    @local_routes.post("/api/run/draft")
    @serialize_local
    def pick_draft(req: DraftPickRequest):
        try:
            return session.pick_draft(req.power_id)
        except ValueError as e:
            raise command_error(e) from None

    @local_routes.post("/api/run/equip")
    @serialize_local
    def equip_powers(req: EquipPowersRequest):
        try:
            return session.equip_and_start_match(req.power_ids)
        except ValueError as e:
            raise command_error(e) from None

    @local_routes.post("/api/match/action")
    @serialize_local
    def match_action(req: MatchActionRequest):
        try:
            return session.submit_match_action(req.model_dump())
        except (IllegalActionError, ValueError) as e:
            raise command_error(e) from None

    @local_routes.post("/api/match/next-hand")
    @serialize_local
    def next_hand():
        try:
            return session.start_next_hand()
        except (IllegalActionError, ValueError) as e:
            raise command_error(e) from None

    @local_routes.post("/api/match/continue")
    @serialize_local
    def continue_after_match():
        try:
            return session.continue_after_match()
        except ValueError as e:
            raise command_error(e) from None

    @local_routes.post("/api/run/reward/reroll")
    @serialize_local
    def reroll_reward():
        try:
            return session.reroll_reward()
        except ValueError as e:
            raise command_error(e) from None

    @local_routes.post("/api/run/reward/claim")
    @serialize_local
    def claim_reward(req: ClaimRewardRequest):
        try:
            return session.claim_reward(req.power_id, req.replace_power_id)
        except ValueError as e:
            raise command_error(e) from None

    @local_routes.post("/api/run/event/choose")
    @serialize_local
    def choose_event(req: EventChoiceRequest):
        try:
            return session.resolve_event(req.choice_id, req.replace_power_id)
        except ValueError as e:
            raise command_error(e) from None

    @local_routes.get("/api/ai/lab")
    @serialize_local
    def ai_lab():
        return session.get_ai_lab_data()

    @local_routes.post("/api/ai/evaluate")
    @serialize_local
    def run_ai_eval(req: RunAiEvalRequest):
        try:
            return session.run_live_ai_evaluation(
                archetype=req.archetype,
                opponent=req.opponent,
                pairs=req.pairs,
                seed=req.seed,
            )
        except ValueError as e:
            raise command_error(e) from None

    if not isolated:
        app.include_router(local_routes)
        review_audio_dir = root / "assets" / "audio_goal06_1_review"
        if review_audio_dir.is_dir():
            app.mount("/audio-review", StaticFiles(directory=review_audio_dir), name="audio-review")

    @app.api_route("/api/{unmatched:path}", methods=["GET", "POST"], include_in_schema=False)
    def unknown_api(unmatched: str):
        raise player_error(404, "errors.resourceUnavailable", "Recurso indisponível.")

    if web is None and f_dist.is_dir() and (f_dist / "index.html").is_file():
        app.mount("/", StaticFiles(directory=f_dist, html=True), name="frontend")

    app.add_middleware(RequestObservability, routes=app.routes, release=web.version if web is not None else mode,
                       trusted_edge=web.trusted_edge if web is not None else None)
    return app


app = create_app()

if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("ARCANE_PORT", "8000"))
    uvicorn.run("arcane_poker.api.app:app", host="127.0.0.1", port=port, reload=False, access_log=False)
