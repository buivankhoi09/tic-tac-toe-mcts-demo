import type { GameState } from "../types/mcts";
import {
  findWinningLine,
  formatCellCoord,
  getBranchFirstMove,
  getCellAriaLabel,
} from "../utils/board";

interface GameBoardProps {
  gameState: GameState | null;
  observe: boolean;
  selectedNodeId: string | null;
  isBusy: boolean;
  pendingAction: string | null;
  onPlayCell: (index: number) => void;
}

function getStatusBanner(
  gameState: GameState | null,
  observe: boolean,
  pendingAction: string | null,
): { title: string; tone: "human" | "ai" | "win-x" | "win-o" | "draw" | "idle" } {
  if (!gameState) {
    return { title: "Đang khởi tạo ván đấu...", tone: "idle" };
  }
  if (gameState.status === "human_turn") {
    return { title: "Lượt của bạn", tone: "human" };
  }
  if (gameState.status === "ai_turn") {
    if (pendingAction === "auto") {
      return { title: "Lượt AI (đang tính nước đi...)", tone: "ai" };
    }
    return {
      title: observe ? "Lượt AI (đang chờ điều khiển MCTS)" : "Lượt AI",
      tone: "ai",
    };
  }
  if (gameState.result === "X") {
    return { title: "Bạn thắng", tone: "win-x" };
  }
  if (gameState.result === "O") {
    return { title: "AI thắng", tone: "win-o" };
  }
  return { title: "Hòa", tone: "draw" };
}

export function GameBoard({
  gameState,
  observe,
  selectedNodeId,
  isBusy,
  pendingAction,
  onPlayCell,
}: GameBoardProps) {
  const banner = getStatusBanner(gameState, observe, pendingAction);
  const board = gameState?.board ?? Array(9).fill(null);
  const winningLine = gameState
    ? findWinningLine(gameState.board, gameState.result)
    : null;

  const isAiTurn = gameState?.status === "ai_turn";
  const search = isAiTurn ? gameState?.search ?? null : null;
  const isNodeSelected =
    search !== null &&
    selectedNodeId !== null &&
    search.nodes.some((n) => n.id === selectedNodeId);
  const isRootSelected = isNodeSelected && selectedNodeId === search!.rootId;

  const branchFirstMove =
    isNodeSelected && !isRootSelected
      ? getBranchFirstMove(search!.nodes, search!.rootId, selectedNodeId)
      : null;

  const recommendedMove =
    search !== null && !isNodeSelected ? search.recommendedMove : null;

  const canHumanClick =
    Boolean(gameState) && gameState?.status === "human_turn" && !isBusy;

  return (
    <section className="board-panel" aria-label="Bàn cờ Tic-Tac-Toe">
      <div className="players-header">
        <div
          className={`player-chip ${
            gameState?.status === "human_turn" ? "player-chip-active-x" : ""
          }`}
        >
          <span className="player-mark mark-x">X</span>
          <span>Bạn · X</span>
        </div>
        <div
          className={`player-chip ${
            gameState?.status === "ai_turn" ? "player-chip-active-o" : ""
          }`}
        >
          <span className="player-mark mark-o">O</span>
          <span>AI · O</span>
        </div>
      </div>

      <div
        className={`status-banner status-${banner.tone}`}
        role="status"
        aria-live="polite"
        data-testid="game-status-banner"
      >
        {banner.title}
      </div>

      <div className="board-grid" role="grid" aria-label="Bàn cờ 3×3">
        {board.map((cell, index) => {
          const isLastAi =
            gameState?.lastAiMove === index && cell === "O";
          const isBranchHighlight = branchFirstMove === index;
          const isRecommended =
            branchFirstMove === null && recommendedMove === index;
          const isWinning = winningLine?.includes(index) ?? false;
          const disabled = !canHumanClick || cell !== null;

          const classNames = [
            "board-cell",
            cell === "X" ? "cell-x" : cell === "O" ? "cell-o" : "cell-empty",
            isLastAi ? "cell-last-ai" : "",
            isBranchHighlight ? "cell-branch-highlight" : "",
            isRecommended ? "cell-recommended" : "",
            isWinning ? "cell-winning" : "",
          ]
            .filter(Boolean)
            .join(" ");

          return (
            <button
              key={index}
              type="button"
              className={classNames}
              disabled={disabled}
              aria-label={getCellAriaLabel(index, cell)}
              data-testid={`board-cell-${index}`}
              onClick={() => onPlayCell(index)}
            >
              <span className="cell-index-hint" aria-hidden="true">
                {index}
              </span>
              <span className="cell-symbol">{cell ?? ""}</span>
              {isLastAi && (
                <span className="cell-tag cell-tag-ai">Vừa đánh</span>
              )}
              {isBranchHighlight && (
                <span className="cell-tag cell-tag-branch">Đang xem nhánh</span>
              )}
              {!isBranchHighlight && isRecommended && (
                <span className="cell-tag cell-tag-rec">AI đề xuất</span>
              )}
            </button>
          );
        })}
      </div>

      <div className="board-legends">
        {branchFirstMove !== null && (
          <div className="legend-pill legend-branch" data-testid="legend-branch">
            <strong>Đang xem nhánh:</strong> nước đầu tiên tại ô {branchFirstMove} (
            {formatCellCoord(branchFirstMove)})
          </div>
        )}
        {branchFirstMove === null && recommendedMove !== null && isAiTurn && (
          <div className="legend-pill legend-rec" data-testid="legend-recommended">
            <strong>AI đề xuất:</strong> ô {recommendedMove} (
            {formatCellCoord(recommendedMove)})
          </div>
        )}
        {gameState?.lastAiMove !== null &&
          gameState?.lastAiMove !== undefined &&
          gameState.board[gameState.lastAiMove] === "O" && (
            <div className="legend-pill legend-last-ai">
              <strong>Nước O gần nhất:</strong> ô {gameState.lastAiMove} (
              {formatCellCoord(gameState.lastAiMove)})
            </div>
          )}
      </div>

      {gameState && (
        <div className="game-meta" data-testid="game-meta">
          <span>
            Mã ván: <code>{gameState.gameId}</code>
          </span>
          <span>
            Revision: <strong data-testid="game-revision">{gameState.revision}</strong>
          </span>
          <span>
            Thế cờ: <strong>{gameState.preset === "tactical" ? "Thế mẫu" : "Trống"}</strong>
          </span>
          <span>
            Seed: <strong>{gameState.seed}</strong>
          </span>
        </div>
      )}
    </section>
  );
}
