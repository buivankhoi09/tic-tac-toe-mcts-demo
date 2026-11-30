from dataclasses import dataclass, field
from math import inf, log, sqrt
from random import Random

from . import schemas as api
from .errors import GameError
from .game import Board, Player, empty_cells, opponent, outcome, place, reward

MAX_ITERATIONS = 1000


@dataclass
class Node:
    id: str
    parent: str | None
    move: int | None
    board: Board
    to_play: Player | None
    perspective: Player
    children: list[str] = field(default_factory=list)
    untried: list[int] = field(init=False)
    visits: int = 0
    value_sum: int = 0

    def __post_init__(self):
        self.untried = empty_cells(self.board) if self.to_play else []

    @property
    def q(self):
        return self.value_sum / self.visits if self.visits else None

    def score(self, parent_visits):
        if not self.visits:
            return inf
        return self.q + sqrt(2) * sqrt(log(parent_visits) / self.visits)

    def view(self):
        return api.NodeView(id=self.id, parentId=self.parent, move=self.move,
                            board=self.board, toPlay=self.to_play, visits=self.visits, q=self.q)


class Search:
    def __init__(self, board: Board, seed: int):
        self.rng = Random(seed)
        self.root = Node("n0", None, None, board, "O", "O")
        self.nodes = {self.root.id: self.root}
        self.completed = 0
        self.next_phase: api.Phase | None = "selection"
        self.trace: api.Trace | None = None

    def _select(self):
        node = self.root
        path = [node.id]
        edges = []
        while node.to_play and not node.untried:
            children = (self.nodes[key] for key in node.children)
            child = max(children, key=lambda c: (c.score(node.visits), -c.move))
            edges.append(api.Edge(parentId=node.id, childId=child.id,
                                  score=child.score(node.visits) if child.visits else None,
                                  unvisited=child.visits == 0))
            path.append(child.id)
            node = child
        self.trace = api.Trace(iteration=self.completed + 1, phase="selection", path=path,
                               selectedEdges=edges, expandedNodeId=None, rollout=None, updates=[])
        self.next_phase = "expansion"

    def _expand(self):
        parent = self.nodes[self.trace.path[-1]]
        if parent.untried:
            move = self.rng.choice(parent.untried)
            parent.untried.remove(move)
            board = place(parent.board, move, parent.to_play)
            to_play = opponent(parent.to_play) if outcome(board) is None else None
            node = Node(f"n{len(self.nodes)}", parent.id, move, board, to_play, parent.to_play)
            self.nodes[node.id] = node
            parent.children.append(node.id)
            self.trace.path.append(node.id)
            self.trace.expandedNodeId = node.id
        self.next_phase = "simulation"

    def _simulate(self):
        node = self.nodes[self.trace.path[-1]]
        board, player = node.board, node.to_play
        moves = []
        while (result := outcome(board)) is None:
            index = self.rng.choice(empty_cells(board))
            moves.append(api.RolloutMove(player=player, index=index))
            board = place(board, index, player)
            player = opponent(player)
        self.trace.rollout = api.Rollout(startBoard=node.board, moves=moves, result=result)
        self.next_phase = "backpropagation"

    def _backpropagate(self):
        for key in reversed(self.trace.path):
            node = self.nodes[key]
            before = node.q
            node.visits += 1
            node.value_sum += reward(self.trace.rollout.result, node.perspective)
            self.trace.updates.append(api.Update(nodeId=key, visitsBefore=node.visits - 1,
                                                 visitsAfter=node.visits, qBefore=before, qAfter=node.q))
        self.completed += 1
        self.next_phase = "selection" if self.completed < MAX_ITERATIONS else None

    def step(self):
        phase = self.next_phase
        if phase is None:
            raise GameError("ITERATION_LIMIT", "Iteration limit reached.")
        if phase == "selection":
            self._select()
        elif phase == "expansion":
            self._expand()
        elif phase == "simulation":
            self._simulate()
        else:
            self._backpropagate()
        self.trace.phase = phase

    def run(self, count: int):
        target = self.completed + count
        if target > MAX_ITERATIONS:
            raise GameError("ITERATION_LIMIT", "Request exceeds the remaining iterations.")
        while self.completed < target:
            self.step()

    @property
    def in_progress(self):
        return self.next_phase not in ("selection", None)

    def prepare_auto(self):
        target = max(100, self.completed + int(self.in_progress))
        self.run(target - self.completed)

    def recommendation(self):
        visited = [self.nodes[key] for key in self.root.children if self.nodes[key].visits]
        if visited:
            return max(visited, key=lambda child: (child.visits, -child.move)).move
        return None

    def snapshot(self):
        visible = [self.root.id, *self.root.children]
        if self.trace:
            visible.extend(self.trace.path)
        return api.SearchSnapshot(completedIterations=self.completed, maxIterations=MAX_ITERATIONS,
                                  nextPhase=self.next_phase, canCommit=self.completed > 0 and not self.in_progress,
                                  rootId=self.root.id, nodes=[self.nodes[k].view() for k in dict.fromkeys(visible)],
                                  recommendedMove=self.recommendation(),
                                  trace=self.trace.model_copy(deep=True) if self.trace else None)
