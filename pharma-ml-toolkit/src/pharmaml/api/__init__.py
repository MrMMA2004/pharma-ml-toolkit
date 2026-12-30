"""The PharmaML Studio local backend service (part10 Phase Six →
part11 Phase Seven/Eleven).

``create_app()`` assembles the FastAPI application exactly as the
Tauri host will launch it:

* a fresh :class:`~pharmaml.api.security.SessionSecurity` (the token
  is generated here, stays in memory, and reaches the parent process
  only through the structured startup handshake);
* a narrowly scoped CORS preflight lane (part14 §3.2 — D-2): the
  packaged Tauri 2 WebView2 origin (``tauri.localhost``, scheme-strict
  and host-exact) and the loopback dev origins (any port — the Vite
  dev server) are the only origins whose cross-origin requests get
  answered with per-origin allow headers.  The lane NEVER bypasses
  the guard — an OPTIONS preflight is a policy probe, so it is
  answered before routing without the session token, but every
  actual request still needs the loopback Host + the valid session
  token exactly as before;
* a fresh :class:`~pharmaml.api.events.EventBus` and
  :class:`~pharmaml.api.jobs.JobManager`;
* the security dependency applied to *every* route (loopback +
  token), with the OpenAPI schema served locally so the TypeScript
  client can be generated from it (openapi-typescript/Orval — part11
  §12.2; one DTO definition, never two);
* versioned routes under ``/api/v1`` (health, capabilities, jobs,
  events, chemistry — the opening round; the second row added
  datasets, ml, artifacts + the file upload/download contracts; the
  third row added dl, semi-supervised, generative + the
  training-progress events; row four added the five domain surfaces:
  docking, pkpd, md, visualization and the applicability-domain
  analysis; **the part11 row adds the database surface** —
  ``/api/v1/database``: status, job history, preferences, backup);
* **persistence (part11 Phase Eleven)**: ``create_app(data_dir=...)``
  (or the ``PHARMAML_STUDIO_DATA`` environment variable) turns on
  SQLite + file-vault durability — stores write through, job history
  persists across restarts, and the prior registry is recovered on
  startup.  Without a data dir the app stays **ephemeral** — the
  documented library/test default the shipped host never takes
  (:func:`pharmaml.api.server.serve` always passes the platform
  user-data directory);
* the backend's typed errors (``DataValidationError``, ``ModelError``,
  ``DependencyError`` for an absent optional wheel such as torch) map
  to 422 responses with the error text, never a bare 500.

Run it with :func:`pharmaml.api.server.serve` — loopback-bound,
port-0 (no hardcoded port, no check-then-bind race), structured
handshake line on stdout, graceful shutdown.
"""

from __future__ import annotations

import logging
import math
import os
import re
import time
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from pharmaml.exceptions import (
    DataValidationError,
    DependencyError,
    ModelError,
)

_logger = logging.getLogger(__name__)

_TRUSTED_ORIGIN_RE = re.compile(
    r"^https?://tauri\.localhost$"
    r"|^https?://(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$"
)
_EXPOSED_RESPONSE_HEADERS = (
    "ETag",
    "X-Artifact-SHA256",
    "X-Artifact-Kind",
    "X-Zip-Version",
    "X-Request-ID",
)

from ..runtime.compute_scheduler import ComputeScheduler
from .audit import AuditStore
from .events import EventBus
from .jobs import JobManager
from .observability import install_recent_log_ring, new_request_id
from .persistence import Persistence, default_data_dir, recover_registry
from .routes import api_router, ws_router
from .runs import RunStore
from .security import SessionSecurity, reset_session_security
from .stores import (
    ActiveLearningRunStore,
    ArtifactStore,
    DatasetStore,
    MDTrajectoryStore,
    ModelStore,
    PriorStore,
)

__all__ = [
    "ActiveLearningRunStore",
    "ArtifactStore",
    "AuditStore",
    "DatasetStore",
    "EventBus",
    "JobManager",
    "MDTrajectoryStore",
    "ModelStore",
    "Persistence",
    "PriorStore",
    "SessionSecurity",
    "create_app",
    "default_data_dir",
]


def create_app(
    token: str | None = None,
    data_dir: str | Path | None = None,
) -> FastAPI:
    """Assemble the local backend app (fresh bus/jobs per app).

    ``data_dir``: pass a directory (or set ``PHARMAML_STUDIO_DATA``)
    to enable part11 Phase Eleven persistence — SQLite + file vault
    under that directory, recovered on startup.  ``None`` keeps the
    ephemeral session contract (nothing written to disk).
    """
    secure: SessionSecurity = reset_session_security(token=token)
    bus = EventBus()

    resolved = data_dir
    if resolved is None and os.environ.get("PHARMAML_STUDIO_DATA"):
        resolved = os.environ["PHARMAML_STUDIO_DATA"]
    persistence = (
        Persistence(Path(resolved).expanduser()) if resolved else None
    )
    if persistence is not None:
        persistence.recover_interrupted_nested_validation_runs()

    # part27 Phase 8 (r602): the central compute lane — the global
    # worker/native-thread/RAM budgets every expensive job draws
    # through (the overcommit prevention), owned by the lifespan
    compute_scheduler = ComputeScheduler()

    job_manager = JobManager(
        bus, persistence=persistence, compute_scheduler=compute_scheduler
    )

    # part34 close-out (r766) — W-01: the two legacy ``@app.on_event``
    # handlers are migrated to FastAPI's ``lifespan`` context manager.
    # Behavior is unchanged: a restarted lifespan revives a shut-down
    # manager instead of serving a dead one (the r438 lane, defense in
    # depth for an embedding host that recycles the lifespan on one app
    # instance), and the shutdown phase closes the CURRENT manager
    # (startup may have replaced it) and prunes job history.  The
    # ``finally`` also keeps shutdown on a serving exception.
    @asynccontextmanager
    async def _lifespan(application: FastAPI):
        if application.state.job_manager.is_shutdown:
            application.state.job_manager = JobManager(
                bus, persistence=persistence, compute_scheduler=compute_scheduler
            )
        try:
            yield
        finally:
            application.state.job_manager.shutdown()
            if persistence is not None:
                try:  # §16.4 retention rule: prune after every graceful stop
                    persistence.prune_jobs()
                except Exception:
                    _logger.debug("job-history prune failed at shutdown",
                                  exc_info=True)

    app = FastAPI(
        title="PharmaML Studio local backend",
        version="1",
        docs_url=None,  # §9.4: docs disabled unless explicitly required
        redoc_url=None,
        openapi_url="/api/openapi.json",
        lifespan=_lifespan,
    )

    app.state.instance_id = uuid.uuid4().hex
    app.state.security = secure
    app.state.bus = bus
    app.state.job_manager = job_manager
    app.state.persistence = persistence
    app.state.compute_scheduler = compute_scheduler
    # part25 Phase 8/9 — the append-only audit trail (downloads,
    # digest mismatches, and every lifecycle action)
    app.state.audit_store = AuditStore(persistence=persistence)
    app.state.dataset_store = DatasetStore(persistence=persistence)
    app.state.model_store = ModelStore(persistence=persistence)
    app.state.artifact_store = ArtifactStore(persistence=persistence)
    app.state.prior_store = PriorStore(persistence=persistence)
    # MD-5 (the roadmap's row 41) — the session registry of real
    # trajectory files decoded by the optional MDAnalysis wheel; the
    # hbond/plif/cv lanes re-analyze them via source: "session".
    app.state.md_trajectory_store = MDTrajectoryStore()
    # part35 Phase 4 (slice 5) — the active-learning run registry: the
    # session store whose exported-ID ledger lets the label-import route
    # verify IDs against a real query run before mutating the loop.
    app.state.active_learning_runs = ActiveLearningRunStore(
        persistence=persistence
    )
    # part16 §15.2 (Phase 12) — the experiment-run registry (run
    # lineage recorded at the ml.train completion/failure points).
    app.state.run_store = RunStore(persistence=persistence)
    # part24 (the tenth workspace) — the Bacteriology & AMR session
    # state: the isolate registry, the versioned breakpoint tables and
    # the accumulated raw observations + interpretations.
    from .routes.amr import AmrSessionStore

    app.state.amr_store = AmrSessionStore()

    recovery_report: dict | None = None
    if persistence is not None:
        recovery_report = recover_registry(
            persistence,
            app.state.dataset_store,
            app.state.model_store,
            app.state.prior_store,
            app.state.artifact_store,
            app.state.run_store,
        )
    app.state.recovery_report = recovery_report
    # part25 Phase 8/9 — the durable audit tail rehydrates into the
    # ring (the trail survives restarts alongside the records)
    if persistence is not None:
        app.state.audit_store.load_events(
            persistence.list_audit_events(limit=10_000)
        )
        try:
            app.state.active_learning_runs.recover(persistence)
        except Exception:
            _logger.warning(
                "active-learning run recovery was skipped", exc_info=True
            )

    def guard(request: Request) -> None:
        secure.guard_request(request)

    # part14 §3.2 (D-2) — the scoped CORS lane, BEFORE the routers so
    # it wraps the guard: preflights from the trusted origins are
    # answered here (200 + the exact-origin allow headers) instead of
    # 405-ing into the browser's "Failed to fetch"; every other origin
    # gets NO allow headers (the disallowed preflight answer carries
    # no ACAO, so the browser keeps blocking the actual request).  The
    # regex is fully anchored (starlette 0.50 fullmatches it) and
    # admits exactly: the two Tauri virtual-host origins, and loopback
    # origins with any port — nothing else.  ``allow_credentials``
    # stays false: the session token is a custom header, never a
    # cookie lane.
    #
    # part23 §1.4/§10.2 (RC-4) — ``expose_headers``: the artifact
    # digest contract (``ETag`` / ``X-Artifact-SHA256`` /
    # ``X-Artifact-Kind``, plus the release-zip lane's
    # ``X-Zip-Version``) is carried on response headers the browser
    # hides from cross-origin fetches unless the middleware lists
    # them.  Without this the Tauri WebView (origin
    # ``https://tauri.localhost``) reads ``null`` for the server
    # digest and every download reports a digest failure on
    # byte-intact payloads — the exact user-reported symptom.  Same-
    # origin TestClient lanes never saw it.
    app.add_middleware(
        CORSMiddleware,
        # Starlette's allow_origin_regex takes the regex STRING (it
        # compiles internally); the compiled pattern's own source is
        # the same expression, so the trusted-origin contract is
        # byte-identical while satisfying the middleware's typing.
        allow_origin_regex=_TRUSTED_ORIGIN_RE.pattern,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["content-type", "x-session-token", "authorization"],
        expose_headers=list(_EXPOSED_RESPONSE_HEADERS),
        allow_credentials=False,
        max_age=86400,
    )

    # part27 Phase 2 (r438) -- the nosniff lane: every response the
    # backend serves carries ``X-Content-Type-Options: nosniff`` (the
    # r437b ride-23 scan's 47 Low findings, plugin 10021).  A JSON
    # API never wants browser MIME sniffing; the header is set with
    # ``setdefault`` so a route that already set it (none today)
    # keeps its value.
    @app.middleware("http")
    async def _nosniff_header(request: Request, call_next):
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        return response

    # part34 Phase 6 (r765) — local-first observability: every response
    # carries a fresh X-Request-ID correlation header, and slow (>= 1 s)
    # or failed (>= 400) requests land in the bounded sanitized recent-log
    # ring the diagnostics bundle reports.  The ring is in memory only;
    # nothing leaves the machine.  A handler exception is recorded once as
    # a 500 request entry before it propagates to the error lane.
    recent_log_ring = install_recent_log_ring()

    @app.middleware("http")
    async def _request_correlation(request: Request, call_next):
        request_id = new_request_id()
        request.state.request_id = request_id
        started = time.perf_counter()
        try:
            response = await call_next(request)
        except Exception:
            elapsed_ms = (time.perf_counter() - started) * 1000.0
            recent_log_ring.add_request(
                request_id=request_id,
                method=request.method,
                path=request.url.path,
                status=500,
                duration_ms=elapsed_ms,
            )
            raise
        elapsed_ms = (time.perf_counter() - started) * 1000.0
        response.headers.setdefault("X-Request-ID", request_id)
        if response.status_code >= 400 or elapsed_ms >= 1000.0:
            recent_log_ring.add_request(
                request_id=request_id,
                method=request.method,
                path=request.url.path,
                status=response.status_code,
                duration_ms=elapsed_ms,
            )
        return response

    app.include_router(
        api_router,
        dependencies=[Depends(guard)],
    )
    app.include_router(ws_router)

    def _typed_error(request: Request, exc: Exception) -> JSONResponse:
        # a typed backend error → an honest 422 carrying its message
        return JSONResponse(status_code=422, content={"detail": str(exc)})

    app.add_exception_handler(DataValidationError, _typed_error)
    app.add_exception_handler(ModelError, _typed_error)

    def _request_validation_error(
        request: Request, exc: Exception
    ) -> JSONResponse:
        # r781 heal: FastAPI's default handler echoes the offending
        # `input` back into the 422 body. A lenient client may carry
        # non-JSON-compliant floats (the bare NaN/Infinity literals
        # Python's permissive encoder emits — the pose-rmsd finite-guard
        # probe), and the default serialization then dies encoding its
        # OWN error payload — a 500 for what is a client-side 422. The
        # handler keeps the exact response shape but makes every echoed
        # value JSON-compliant.
        def _compliant(value: Any) -> Any:
            if isinstance(value, float) and not math.isfinite(value):
                if math.isnan(value):
                    return "NaN"
                return "Infinity" if value > 0 else "-Infinity"
            if isinstance(value, dict):
                return {k: _compliant(v) for k, v in value.items()}
            if isinstance(value, (list, tuple)):
                return [_compliant(v) for v in value]
            return value

        assert isinstance(exc, RequestValidationError)
        errors = [
            {key: _compliant(val) for key, val in jsonable_encoder(err).items()}
            for err in exc.errors()
        ]
        return JSONResponse(status_code=422, content={"detail": errors})

    app.add_exception_handler(RequestValidationError, _request_validation_error)
    # part28 (the runtime probe) — a route that does not catch the
    # absent-wheel error (the three sync torch lanes did not) still gets
    # the same 422 its siblings give, never a bare 500.
    app.add_exception_handler(DependencyError, _typed_error)

    # Starlette's ServerErrorMiddleware creates unhandled-500 responses
    # OUTSIDE user middleware. Without this handler, those responses skip
    # _request_correlation, _nosniff_header and CORSMiddleware on the way
    # back out: the browser sees a fetch failure with no request ID, and
    # the diagnostics contract falsely claims every response is stamped.
    def _unhandled_error(request: Request, _exc: Exception) -> JSONResponse:
        response = JSONResponse(
            status_code=500,
            content={"detail": "Internal Server Error"},
        )
        request_id = getattr(request.state, "request_id", None)
        if request_id:
            response.headers["X-Request-ID"] = request_id
        response.headers["X-Content-Type-Options"] = "nosniff"
        origin = request.headers.get("origin")
        if origin and _TRUSTED_ORIGIN_RE.fullmatch(origin):
            response.headers["Access-Control-Allow-Origin"] = origin
            response.headers["Vary"] = "Origin"
            response.headers["Access-Control-Expose-Headers"] = ", ".join(
                _EXPOSED_RESPONSE_HEADERS
            )
        return response

    app.add_exception_handler(Exception, _unhandled_error)

    return app
