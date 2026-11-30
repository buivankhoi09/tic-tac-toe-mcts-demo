import type { ComparisonState } from "../hooks/useMctsGame";
import { formatCellCoord, formatShortCoord } from "../utils/board";
import { formatElapsedMs, formatQ } from "../utils/format";
import { MiniBoard } from "./MiniBoard";

interface ComparisonDialogProps {
  comparison: ComparisonState;
  onClose: () => void;
  onRetry: () => void;
}

export function ComparisonDialog({
  comparison,
  onClose,
  onRetry,
}: ComparisonDialogProps) {
  if (!comparison.open) {
    return null;
  }

  const data = comparison.data;
  const samePick =
    data &&
    data.checkpoints.length >= 2 &&
    data.checkpoints[0].recommendedMove === data.checkpoints[1].recommendedMove;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="comparison-dialog-title"
      data-testid="comparison-dialog"
    >
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <h3 id="comparison-dialog-title">
              So sánh ngân sách tìm kiếm (10 vs 500 vòng)
            </h3>
            <p className="muted-text">
              Chạy độc lập trên thế cờ mẫu (seed 42), không làm thay đổi ván đấu
              hiện tại của bạn.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onClose}
            data-testid="btn-close-comparison"
          >
            Đóng
          </button>
        </div>

        {comparison.loading && (
          <div className="modal-loading">
            Đang chạy so sánh 10 vòng và 500 vòng trên backend...
          </div>
        )}

        {comparison.error && (
          <div className="callout callout-error" data-testid="comparison-error">
            <div>{comparison.error}</div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onRetry}
              data-testid="btn-retry-comparison"
            >
              Thử lại
            </button>
          </div>
        )}

        {data && !comparison.loading && (
          <div className="comparison-content" data-testid="comparison-content">
            <div className="comparison-overview">
              <MiniBoard
                board={data.board}
                label={`Thế cờ mẫu · Lượt ${data.toPlay} · Seed ${data.seed}`}
              />
              <div className="comparison-summary-box">
                <div>
                  <strong>Nước tối ưu theo Minimax:</strong>{" "}
                  <span data-testid="comparison-optimal-moves">
                    {data.optimalMoves
                      .map((idx) => `Ô ${idx} (${formatCellCoord(idx)})`)
                      .join(", ")}
                  </span>
                </div>
                {samePick && (
                  <div className="same-pick-note" data-testid="comparison-same-pick">
                    Cả hai mốc 10 và 500 vòng đều chọn ô{" "}
                    <strong>
                      {data.checkpoints[0].recommendedMove} (
                      {formatCellCoord(data.checkpoints[0].recommendedMove)})
                    </strong>
                    ; xem bảng lượt thăm và tỷ lệ bên dưới để thấy độ tập trung
                    khác nhau giữa hai ngân sách.
                  </div>
                )}
              </div>
            </div>

            <div className="checkpoints-grid">
              {data.checkpoints.map((cp) => (
                <div
                  key={cp.iterations}
                  className="checkpoint-card"
                  data-testid={`checkpoint-${cp.iterations}`}
                >
                  <div className="checkpoint-head">
                    <h4>Mốc {cp.iterations} vòng</h4>
                    <span
                      className={`optimal-badge ${
                        cp.isOptimal ? "optimal-yes" : "optimal-no"
                      }`}
                    >
                      {cp.isOptimal ? "Đạt tối ưu Minimax" : "Chưa tối ưu"}
                    </span>
                  </div>

                  <div className="checkpoint-meta">
                    <span>
                      Đề xuất:{" "}
                      <strong>
                        Ô {cp.recommendedMove} ({formatCellCoord(cp.recommendedMove)})
                      </strong>
                    </span>
                    <span>
                      Thời gian: <strong>{formatElapsedMs(cp.elapsedMs)}</strong>
                    </span>
                  </div>

                  <table className="comparison-table">
                    <thead>
                      <tr>
                        <th>Ô</th>
                        <th>Lượt thăm (N)</th>
                        <th>Tỷ lệ</th>
                        <th>Q</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cp.moves.map((m) => {
                        const pct =
                          cp.iterations > 0
                            ? Math.round((m.visits / cp.iterations) * 100)
                            : 0;
                        const isRec = m.index === cp.recommendedMove;
                        return (
                          <tr
                            key={m.index}
                            className={isRec ? "row-recommended" : ""}
                          >
                            <td>
                              Ô {m.index} ({formatShortCoord(m.index)})
                            </td>
                            <td>{m.visits}</td>
                            <td>
                              <div className="bar-cell">
                                <div
                                  className="bar-fill"
                                  style={{ width: `${Math.min(100, pct)}%` }}
                                />
                                <span>{pct}%</span>
                              </div>
                            </td>
                            <td>{formatQ(m.q)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
