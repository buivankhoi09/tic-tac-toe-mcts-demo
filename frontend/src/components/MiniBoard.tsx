import type { Cell } from "../types/mcts";
import { getCellAriaLabel } from "../utils/board";

interface MiniBoardProps {
  board: Cell[];
  label: string;
  highlightIndex?: number | null;
  testId?: string;
}

export function MiniBoard({
  board,
  label,
  highlightIndex = null,
  testId,
}: MiniBoardProps) {
  return (
    <div className="mini-board-wrapper" data-testid={testId}>
      <div className="mini-board-label">{label}</div>
      <div className="mini-board" role="grid" aria-label={label}>
        {board.map((cell, idx) => {
          const isHighlight = highlightIndex === idx;
          return (
            <div
              key={idx}
              role="gridcell"
              aria-label={getCellAriaLabel(idx, cell)}
              className={`mini-cell ${
                cell === "X" ? "cell-x" : cell === "O" ? "cell-o" : "cell-empty"
              } ${isHighlight ? "mini-cell-highlight" : ""}`}
            >
              {cell ?? ""}
            </div>
          );
        })}
      </div>
    </div>
  );
}
