import os
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Body, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from . import schemas as api
from .errors import GameError
from .minimax import tactical_comparison
from .service import Registry


def create_app(registry: Registry | None = None):
    games = registry or Registry()
    app = FastAPI(title="Tic-Tac-Toe MCTS", version="1.0")
    origins = os.getenv("MCTS_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
    app.add_middleware(CORSMiddleware, allow_origins=[s.strip() for s in origins.split(",") if s.strip() and s.strip() != "*"],
                       allow_methods=["GET", "POST", "OPTIONS"], allow_headers=["Content-Type"])

    @app.exception_handler(GameError)
    async def game_error(request: Request, exc: GameError):
        return JSONResponse({"error": {"code": exc.code, "message": str(exc)}}, status_code=exc.status)

    @app.exception_handler(RequestValidationError)
    async def invalid_request(request: Request, exc: RequestValidationError):
        return JSONResponse({"error": {"code": "INVALID_REQUEST", "message": "Invalid request."}}, status_code=422)

    validation_error = {422: {"model": api.ErrorResponse}}
    session_errors = {404: {"model": api.ErrorResponse}, **validation_error}
    mutation_errors = {409: {"model": api.ErrorResponse}, **session_errors}
    routes = APIRouter(prefix="/api/v1")

    @routes.get("/health")
    def health():
        return {"status": "ok"}

    @routes.post("/games", status_code=201, responses={503: {"model": api.ErrorResponse}, **validation_error})
    def create_game(body: api.Create) -> api.GameState:
        return games.create(body)

    @routes.get("/games/{gameId}", responses=session_errors)
    def get_game(gameId: UUID) -> api.GameState:
        return games.get(gameId)

    @routes.post("/games/{gameId}/moves", responses=mutation_errors)
    def human_move(gameId: UUID, body: api.Move) -> api.GameState:
        return games.mutate(gameId, body)

    @routes.post("/games/{gameId}/search", responses=mutation_errors)
    def search(gameId: UUID, body: Annotated[api.SingleAction | api.Run, Body(discriminator="action")]) -> api.GameState:
        return games.mutate(gameId, body)

    routes.add_api_route("/presets/tactical/comparison", tactical_comparison, methods=["GET"], response_model=api.Comparison)
    app.include_router(routes)
    static_dir = os.getenv("MCTS_STATIC_DIR")
    if static_dir:
        app.mount("/", StaticFiles(directory=static_dir, html=True), name="frontend")
    return app


app = create_app()
