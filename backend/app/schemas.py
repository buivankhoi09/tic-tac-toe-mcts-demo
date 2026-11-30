from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from .game import Board, Player, Result

Preset = Literal["empty", "tactical"]
Phase = Literal["selection", "expansion", "simulation", "backpropagation"]
Grid = Annotated[Board, Field(min_length=9, max_length=9)]
Index = Annotated[int, Field(strict=True, ge=0, le=8)]
Seed = Annotated[int, Field(strict=True, ge=0, le=4294967295)]


class Request(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ErrorDetail(BaseModel):
    code: str
    message: str


class ErrorResponse(BaseModel):
    error: ErrorDetail


class Create(Request):
    preset: Preset = "empty"
    seed: Seed = 42


class Mutation(Request):
    expectedRevision: Annotated[int, Field(strict=True, ge=0)]


class Move(Mutation):
    index: Index


class SingleAction(Mutation):
    action: Literal["step", "commit", "auto"]


class Run(Mutation):
    action: Literal["run"]
    iterations: Annotated[int, Field(strict=True, ge=1, le=500)]


class NodeView(BaseModel):
    id: str
    parentId: str | None
    move: Index | None
    board: Grid
    toPlay: Player | None
    visits: int
    q: float | None


class Edge(BaseModel):
    parentId: str
    childId: str
    score: float | None
    unvisited: bool


class RolloutMove(BaseModel):
    player: Player
    index: Index


class Rollout(BaseModel):
    startBoard: Grid
    moves: list[RolloutMove]
    result: Result


class Update(BaseModel):
    nodeId: str
    visitsBefore: int
    visitsAfter: int
    qBefore: float | None
    qAfter: float


class Trace(BaseModel):
    iteration: int
    phase: Phase
    path: list[str]
    selectedEdges: list[Edge]
    expandedNodeId: str | None
    rollout: Rollout | None
    updates: list[Update]


class SearchSnapshot(BaseModel):
    completedIterations: int
    maxIterations: int
    nextPhase: Phase | None
    canCommit: bool
    rootId: str
    nodes: list[NodeView]
    recommendedMove: Index | None
    trace: Trace | None


class GameState(BaseModel):
    gameId: UUID
    revision: int
    preset: Preset
    seed: Seed
    board: Grid
    status: Literal["human_turn", "ai_turn", "finished"]
    turn: Player | None
    result: Result | None
    lastAiMove: Index | None
    search: SearchSnapshot | None


class MoveStats(BaseModel):
    index: Index
    visits: int
    q: float | None


class Checkpoint(BaseModel):
    iterations: Literal[10, 500]
    elapsedMs: float
    recommendedMove: Index
    isOptimal: bool
    moves: list[MoveStats]


class Comparison(BaseModel):
    board: Grid
    toPlay: Literal["O"]
    seed: Seed
    optimalMoves: list[Index]
    checkpoints: list[Checkpoint]
