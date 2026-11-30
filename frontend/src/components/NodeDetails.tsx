import type { NodeView, SearchSnapshot } from "../types/mcts";
import { formatCellCoord } from "../utils/board";
import { formatQ, formatScore } from "../utils/format";
import { MiniBoard } from "./MiniBoard";

interface NodeDetailsProps {
  search: SearchSnapshot;
  selectedNode: NodeView | null;
}

export function NodeDetails({ search, selectedNode }: NodeDetailsProps) {
  if (!selectedNode) {
    return (
      <div className="detail-card" data-testid="node-details-empty">
        <h4>Chi tiết nút</h4>
        <p className="muted-text">
          Chọn một nút trong cây bên trên để xem bàn cờ tại nút đó, lượt đi tiếp
          theo, điểm Q và điểm UCT (nếu có trong pha Selection).
        </p>
      </div>
    );
  }

  const trace = search.trace;
  const selectedEdge =
    trace?.selectedEdges.find((edge) => edge.childId === selectedNode.id) ?? null;
  const nodeUpdate =
    trace?.updates.find((u) => u.nodeId === selectedNode.id) ?? null;

  const isRoot = selectedNode.id === search.rootId;
  const perspectivePlayer =
    !isRoot && selectedNode.move !== null
      ? selectedNode.board[selectedNode.move] ?? "O"
      : "O";

  return (
    <div className="detail-card" data-testid="node-details">
      <div className="detail-header">
        <h4>
          Chi tiết nút: <code>{selectedNode.id}</code>
          {selectedNode.move !== null
            ? ` (Ô ${selectedNode.move} · ${formatCellCoord(selectedNode.move)})`
            : " (Nút gốc)"}
        </h4>
      </div>

      <div className="detail-body">
        <MiniBoard
          board={selectedNode.board}
          label="Bàn cờ của nút"
          highlightIndex={selectedNode.move}
          testId="node-mini-board"
        />

        <div className="detail-metrics">
          <div className="metric-row">
            <span>Lượt tiếp theo (toPlay):</span>
            <strong>
              {selectedNode.toPlay === null ? "Kết thúc" : selectedNode.toPlay}
            </strong>
          </div>
          <div className="metric-row">
            <span>Số lượt thăm (N):</span>
            <strong data-testid="node-detail-visits">{selectedNode.visits}</strong>
          </div>
          <div className="metric-row">
            <span>Điểm trung bình (Q):</span>
            <strong data-testid="node-detail-q">{formatQ(selectedNode.q)}</strong>
          </div>
          <div className="metric-note">
            Góc nhìn Q: theo quân <strong>{perspectivePlayer}</strong>{" "}
            {isRoot ? "(nút gốc luôn tính theo O)" : "(người vừa đi nước tạo nút này)"}
          </div>

          {selectedEdge && (
            <div className="metric-highlight" data-testid="node-detail-uct">
              <span>Điểm UCT khi Selection chọn cạnh này: </span>
              <strong>
                {selectedEdge.unvisited
                  ? "Ưu tiên vì chưa thăm"
                  : formatScore(selectedEdge.score)}
              </strong>
            </div>
          )}

          {nodeUpdate && (
            <div className="metric-update" data-testid="node-detail-update">
              <strong>Cập nhật Backpropagation:</strong> N{" "}
              {nodeUpdate.visitsBefore} → {nodeUpdate.visitsAfter} · Q{" "}
              {formatQ(nodeUpdate.qBefore)} → {formatQ(nodeUpdate.qAfter)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
