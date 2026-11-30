from contextlib import contextmanager
from copy import deepcopy
from dataclasses import dataclass, field
from threading import Lock
from time import monotonic
from uuid import UUID, uuid4

from . import schemas as api
from .errors import GameError
from .game import Board, EMPTY, TACTICAL, Player, outcome, place
from .mcts import Search


@dataclass
class Game:
    id: UUID
    preset: api.Preset
    seed: int
    board: Board
    search: Search | None
    revision: int = 0
    last_ai_move: int | None = None

    def snapshot(self):
        result = outcome(self.board)
        turn: Player | None = None
        status = "finished"
        if result is None:
            turn = "O" if self.search else "X"
            status = "ai_turn" if self.search else "human_turn"
        return api.GameState(gameId=self.id, revision=self.revision, preset=self.preset, seed=self.seed,
                             board=self.board, status=status, turn=turn, result=result,
                             lastAiMove=self.last_ai_move, search=self.search.snapshot() if self.search else None)

    def apply(self, command):
        if isinstance(command, api.Move):
            if self.search or outcome(self.board) is not None:
                raise GameError("WRONG_TURN", "Expected a human turn.")
            if self.board[command.index] is not None:
                raise GameError("CELL_OCCUPIED", "Cell is occupied.")
            self.board = place(self.board, command.index, "X")
            if outcome(self.board) is None:
                self.search = Search(self.board, self.seed)
            return

        tree = self.search
        if tree is None:
            raise GameError("WRONG_TURN", "Expected an AI turn.")
        if command.action == "step":
            tree.step()
        elif command.action == "run":
            tree.run(command.iterations)
        else:
            if command.action == "auto":
                tree.prepare_auto()
            if not tree.completed or tree.in_progress:
                raise GameError("SEARCH_NOT_READY", "Complete the current iteration before committing.")
            move = tree.recommendation()
            self.board = place(self.board, move, "O")
            self.last_ai_move = move
            self.search = None


@dataclass
class Session:
    game: Game
    expires: float
    lock: Lock = field(default_factory=Lock)
    in_flight: int = 0


class Registry:
    def __init__(self, clock=monotonic, ttl=3600, capacity=64):
        self.clock, self.ttl, self.capacity = clock, ttl, capacity
        self.lock = Lock()
        self.sessions: dict[UUID, Session] = {}

    def create(self, request: api.Create):
        tactical = request.preset == "tactical"
        board = TACTICAL if tactical else EMPTY
        game = Game(uuid4(), request.preset, request.seed, board,
                    Search(board, request.seed) if tactical else None)
        snapshot = game.snapshot()
        with self.lock:
            now = self.clock()
            for key, session in list(self.sessions.items()):
                if session.expires <= now and session.in_flight == 0:
                    del self.sessions[key]
            if len(self.sessions) >= self.capacity:
                raise GameError("SESSION_CAPACITY", "Session capacity reached.", 503)
            self.sessions[game.id] = Session(game, now + self.ttl)
        return snapshot

    @contextmanager
    def access(self, game_id):
        with self.lock:
            session = self.sessions.get(game_id)
            if session is None or session.expires <= self.clock():
                raise GameError("GAME_NOT_FOUND", "Game not found or expired.", 404)
            session.in_flight += 1
        success = False
        try:
            with session.lock:
                yield session
                success = True
        finally:
            with self.lock:
                if success:
                    session.expires = self.clock() + self.ttl
                session.in_flight -= 1

    def get(self, game_id):
        with self.access(game_id) as session:
            return session.game.snapshot()

    def mutate(self, game_id, command: api.Move | api.SingleAction | api.Run):
        with self.access(game_id) as session:
            if session.game.revision != command.expectedRevision:
                raise GameError("STALE_REVISION", "Game revision has changed.")
            game = deepcopy(session.game)
            game.apply(command)
            game.revision += 1
            snapshot = game.snapshot()
            session.game = game
            return snapshot
