import type { GameState } from "../types/mcts";
import { formatQ } from "../utils/format";
import { NodeDetails } from "./NodeDetails";
import { PhaseBar } from "./PhaseBar";
import { RolloutPlayer } from "./RolloutPlayer";
import { SearchTree } from "./SearchTree";

interface MctsPanelProps {
  gameState: GameState | null;
  selectedNodeId: string | null;
  isBusy: boolean;
  onSelectNode: (nodeId: string | null) => void;
  onStep: () => void;
  onRun: (iterations: number) => void;
  onCommit: () => void;
}

export function MctsPanel({
  gameState,
  selectedNodeId,
  isBusy,
  onSelectNode,
  onStep,
  onRun,
  onCommit,
}: MctsPanelProps) {
  if (!gameState) {
    return (
      <div className="mcts-panel-empty">
        Đang chờ khởi tạo ván đấu để quan sát MCTS...
      </div>
    );
  }

  if (gameState.status === "human_turn") {
    return (
      <div className="mcts-panel-waiting" data-testid="mcts-human-turn-notice">
        <h3>Bảng quan sát MCTS</h3>
        <div className="callout callout-info">
          <strong>Chờ bạn đánh (lượt X).</strong> Hãy chọn một ô trống trên bàn
          cờ bên phải để bắt đầu lượt tìm kiếm của AI.
        </div>
      </div>
    );
  }

  if (gameState.status === "finished" || !gameState.search) {
    return (
      <div className="mcts-panel-waiting" data-testid="mcts-finished-notice">
        <h3>Bảng quan sát MCTS</h3>
        <div className="callout callout-neutral">
          Ván đấu đã kết thúc. Bấm <strong>Ván mới</strong> hoặc{" "}
          <strong>Mở thế cờ mẫu</strong> để tiếp tục quan sát MCTS.
        </div>
      </div>
    );
  }

  const search = gameState.search;
  const remainingIterations = Math.max(
    0,
    search.maxIterations - search.completedIterations,
  );
  const runBatchSize = Math.min(100, remainingIterations);
  const canStep = !isBusy && search.nextPhase !== null;
  const canRun = !isBusy && remainingIterations > 0;
  const canCommit = !isBusy && search.canCommit;

  const selectedNode =
    selectedNodeId !== null
      ? search.nodes.find((n) => n.id === selectedNodeId) ?? null
      : null;

  const updates = search.trace?.updates ?? [];

  return (
    <div className="mcts-panel" data-testid="mcts-panel">
      <div className="mcts-controls">
        <button
          type="button"
          className="btn btn-primary"
          disabled={!canStep}
          onClick={onStep}
          data-testid="btn-mcts-step"
        >
          Từng bước
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={!canRun}
          onClick={() => onRun(runBatchSize)}
          data-testid="btn-mcts-run"
        >
          {remainingIterations === 0
            ? "Đã đủ 1.000 vòng"
            : `Chạy ${runBatchSize} vòng`}
        </button>
        <button
          type="button"
          className="btn btn-accent"
          disabled={!canCommit}
          onClick={onCommit}
          data-testid="btn-mcts-commit"
        >
          Cho AI đánh
        </button>
      </div>

      {!search.canCommit && (
        <div className="commit-hint" data-testid="commit-hint">
          {search.completedIterations === 0
            ? "Chưa thể chốt nước: hãy chạy xong ít nhất 1 vòng (qua Backpropagation) hoặc chạy theo lô."
            : "Đang chạy dở một vòng: hãy hoàn tất Backpropagation trước khi cho AI đánh."}
        </div>
      )}

      <PhaseBar search={search} />

      <SearchTree
        search={search}
        selectedNodeId={selectedNodeId}
        onSelectNode={(nodeId) =>
          onSelectNode(selectedNodeId === nodeId ? null : nodeId)
        }
      />

      {updates.length > 0 && (
        <div className="detail-card" data-testid="backprop-updates-card">
          <h4>Cập nhật ngược (Backpropagation)</h4>
          <ul className="updates-list">
            {updates.map((u) => (
              <li key={u.nodeId}>
                <code>{u.nodeId}</code>: N {u.visitsBefore} → {u.visitsAfter} · Q{" "}
                {formatQ(u.qBefore)} → {formatQ(u.qAfter)}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="details-grid">
        <NodeDetails search={search} selectedNode={selectedNode} />
        <RolloutPlayer gameId={gameState.gameId} trace={search.trace} />
      </div>
    </div>
  );
}
