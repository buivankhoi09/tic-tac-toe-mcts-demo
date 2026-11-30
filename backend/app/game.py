from typing import Literal

Player = Literal["X", "O"]
Result = Literal["X", "O", "draw"]
Board = tuple[Player | None, ...]
EMPTY: Board = (None,) * 9
TACTICAL: Board = ("O", "O", None, "X", "X", None, None, "X", None)
LINES = ((0, 1, 2), (3, 4, 5), (6, 7, 8), (0, 3, 6), (1, 4, 7),
         (2, 5, 8), (0, 4, 8), (2, 4, 6))


def outcome(board: Board) -> Result | None:
    for a, b, c in LINES:
        if board[a] is not None and board[a] == board[b] == board[c]:
            return board[a]
    return None if None in board else "draw"


def opponent(player: Player) -> Player:
    return "O" if player == "X" else "X"


def empty_cells(board: Board) -> list[int]:
    return [i for i, cell in enumerate(board) if cell is None]


def place(board: Board, index: int, player: Player) -> Board:
    if not 0 <= index < 9 or board[index] is not None or outcome(board) is not None:
        raise ValueError("Illegal move")
    return board[:index] + (player,) + board[index + 1:]


def reward(result: Result, player: Player) -> int:
    if result == "draw":
        return 0
    return 1 if result == player else -1
