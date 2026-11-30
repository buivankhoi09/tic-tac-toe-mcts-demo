import pytest

from app.game import EMPTY, LINES, TACTICAL, opponent, outcome, place, reward
from app.mcts import Node, Search


@pytest.mark.parametrize("line", LINES)
@pytest.mark.parametrize("player", ["X", "O"])
def test_win_lines(line, player):
    board = tuple(player if i in line else None for i in range(9))
    assert outcome(board) == player


def test_full_board_and_illegal_moves():
    assert outcome(tuple("XOXXOOOXX")) == "draw"
    assert outcome(tuple("XOXOXOXOX")) == "X"
    assert outcome(EMPTY) is None
    with pytest.raises(ValueError):
        place(TACTICAL, 0, "O")
    with pytest.raises(ValueError):
        place(("X", "X", "X", "O", "O", None, None, None, None), 5, "O")


def test_phases_projection_rewards_and_rollouts():
    tree = Search(TACTICAL, 42)
    terminal_selection = False
    for iteration in range(1, 101):
        previous = {key: (n.visits, n.q) for key, n in tree.nodes.items()}
        tree.step()
        trace = tree.trace
        assert trace.phase == "selection" and trace.iteration == iteration
        assert trace.rollout is None and trace.updates == []
        if iteration == 5:
            assert len(trace.selectedEdges) == 1
        tree.step()
        assert trace.phase == "expansion"
        leaf = tree.nodes[trace.path[-1]]
        if trace.expandedNodeId is None:
            assert outcome(leaf.board) is not None
            terminal_selection = True
        tree.step()
        assert trace.phase == "simulation" and tree.root.board == TACTICAL
        board, turn = leaf.board, leaf.to_play
        assert trace.rollout.startBoard == board
        for move in trace.rollout.moves:
            assert move.player == turn and outcome(board) is None
            board = place(board, move.index, turn)
            turn = opponent(turn)
        assert outcome(board) == trace.rollout.result
        assert all((tree.nodes[k].visits, tree.nodes[k].q) == v for k, v in previous.items())
        tree.step()
        assert tree.completed == iteration and trace.phase == "backpropagation"
        assert [u.nodeId for u in trace.updates] == trace.path[::-1]
        for u in trace.updates:
            node = tree.nodes[u.nodeId]
            assert node.perspective == ("O" if node.move is None else node.board[node.move])
            assert u.visitsAfter == u.visitsBefore + 1
            delta = reward(trace.rollout.result, node.perspective)
            assert u.qAfter == pytest.approx(((u.qBefore or 0) * u.visitsBefore + delta) / u.visitsAfter)
        snap = tree.snapshot()
        visible = [n.id for n in snap.nodes]
        assert len(visible) == len(set(visible))
        assert set(visible) == {tree.root.id, *tree.root.children, *trace.path}
    assert terminal_selection


def test_win_then_loss_reduces_root_q():
    tree = Search(TACTICAL, 1)
    tree.run(1)
    assert tree.trace.rollout.result == "O"
    assert (tree.root.visits, tree.root.q) == (1, 1)
    tree.run(1)
    assert tree.trace.rollout.result == "X"
    assert (tree.root.visits, tree.root.q) == (2, 0)


@pytest.mark.parametrize(("result", "x_value", "o_value"), [("X", 1, -1), ("O", -1, 1), ("draw", 0, 0)])
def test_zero_sum_payoffs(result, x_value, o_value):
    assert reward(result, "X") == x_value
    assert reward(result, "O") == o_value


def test_x_turn_uct_and_unvisited_ties():
    tree = Search(TACTICAL, 42)
    tree.run(4)
    parent = next(n for n in tree.nodes.values() if n.move == 5)
    for key in tree.root.children:
        tree.nodes[key].visits = 100
    parent.visits = 4
    tree.root.visits = 304
    assert parent.to_play == "X"
    for move in reversed(parent.untried):
        board = place(parent.board, move, "X")
        child = Node(f"x{move}", parent.id, move, board, None if outcome(board) else "O", "X")
        parent.children.append(child.id)
        tree.nodes[child.id] = child
    parent.untried.clear()
    tree.step()
    edge = tree.trace.selectedEdges[-1]
    assert edge.parentId == parent.id and edge.childId == "x2"
    assert edge.unvisited and edge.score is None
    for key in parent.children:
        child = tree.nodes[key]
        child.visits = 1
        child.value_sum = 1 if child.move == 8 else -1
    tree._select()
    assert tree.trace.selectedEdges[-1].childId == "x8"


@pytest.mark.parametrize("phases", [0, 1, 2, 3, 4])
def test_run_and_step_equivalence(phases):
    reference = Search(TACTICAL, 42)
    tree = Search(TACTICAL, 42)
    for _ in range(phases):
        tree.step()
    tree.run(1)
    for _ in range(4 * (1 + phases // 4)):
        reference.step()
    assert tree.snapshot() == reference.snapshot()
    assert tree.rng.getstate() == reference.rng.getstate()


@pytest.mark.parametrize(("completed", "partial", "target"), [(0, True, 100), (100, True, 101),
                                                             (104, False, 104), (999, True, 1000)])
def test_auto_budget(completed, partial, target):
    tree = Search(TACTICAL, 42)
    tree.run(completed)
    if partial:
        tree.step()
    tree.prepare_auto()
    assert tree.completed == target and not tree.in_progress
