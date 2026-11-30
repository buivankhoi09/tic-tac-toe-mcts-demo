import type { Cell, GameResult, NodeView } from "../types/mcts";

const WIN_LINES: ReadonlyArray<[number, number, number]> = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function getRowCol(index: number): { row: number; col: number } {
  return {
    row: Math.floor(index / 3) + 1,
    col: (index % 3) + 1,
  };
}

export function formatCellCoord(index: number): string {
  const { row, col } = getRowCol(index);
  return `Hàng ${row}, cột ${col}`;
}

export function formatShortCoord(index: number): string {
  const { row, col } = getRowCol(index);
  return `H${row}·C${col}`;
}

export function getCellAriaLabel(index: number, cell: Cell): string {
  const coord = formatCellCoord(index);
  if (cell === "X") {
    return `${coord}, quân X`;
  }
  if (cell === "O") {
    return `${coord}, quân O`;
  }
  return `${coord}, ô trống`;
}

/**
 * Pure visual helper to highlight a winning trio on the board when the server
 * has declared result === "X" or "O". Authority always remains server's result.
 */
export function findWinningLine(board: Cell[], result: GameResult): number[] | null {
  if (result !== "X" && result !== "O") {
    return null;
  }
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] === result && board[b] === result && board[c] === result) {
      return [a, b, c];
    }
  }
  return null;
}

/**
 * Walks up parentId from selectedNodeId to find the direct child of rootId
 * and returns its move index on the real board. Returns null for root or missing nodes.
 */
export function getBranchFirstMove(
  nodes: NodeView[],
  rootId: string,
  selectedNodeId: string | null,
): number | null {
  if (!selectedNodeId || selectedNodeId === rootId) {
    return null;
  }
  const byId = new Map<string, NodeView>();
  for (const node of nodes) {
    byId.set(node.id, node);
  }

  let current = byId.get(selectedNodeId);
  const visited = new Set<string>();
  while (current && current.parentId !== null) {
    if (visited.has(current.id)) {
      return null;
    }
    visited.add(current.id);
    if (current.parentId === rootId) {
      return current.move;
    }
    current = byId.get(current.parentId);
  }
  return null;
}
