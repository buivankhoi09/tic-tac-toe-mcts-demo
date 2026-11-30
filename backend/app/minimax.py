from functools import lru_cache
from time import perf_counter

from . import schemas as api
from .game import Board, Player, TACTICAL, empty_cells, opponent, outcome, place, reward
from .mcts import Search


@lru_cache(maxsize=6000)
def minimax(board: Board, player: Player) -> int:
    result = outcome(board)
    if result is not None:
        return reward(result, "O")
    scores = (minimax(place(board, index, player), opponent(player)) for index in empty_cells(board))
    return max(scores) if player == "O" else min(scores)


def tactical_comparison():
    legal = empty_cells(TACTICAL)
    scores = {i: minimax(place(TACTICAL, i, "O"), "X") for i in legal}
    optimal = [i for i in legal if scores[i] == max(scores.values())]
    tree = Search(TACTICAL, 42)
    checkpoints = []
    elapsed = 0.0
    for budget in (10, 500):
        start = perf_counter()
        tree.run(budget - tree.completed)
        elapsed += (perf_counter() - start) * 1000
        children = {tree.nodes[k].move: tree.nodes[k] for k in tree.root.children}
        moves = [api.MoveStats(index=i, visits=children[i].visits if i in children else 0,
                               q=children[i].q if i in children else None) for i in legal]
        move = tree.recommendation()
        checkpoints.append(api.Checkpoint(iterations=budget, elapsedMs=elapsed, recommendedMove=move,
                                          isOptimal=move in optimal, moves=moves))
    return api.Comparison(board=TACTICAL, toPlay="O", seed=42, optimalMoves=optimal, checkpoints=checkpoints)
