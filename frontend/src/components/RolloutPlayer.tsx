import { useEffect, useMemo, useState } from "react";
import type { Cell, Trace } from "../types/mcts";
import { formatCellCoord } from "../utils/board";
import { formatResultVi } from "../utils/format";
import { MiniBoard } from "./MiniBoard";

interface RolloutPlayerProps {
  gameId: string;
  trace: Trace | null;
}

export function RolloutPlayer({ gameId, trace }: RolloutPlayerProps) {
  const rollout = trace?.rollout ?? null;
  const totalMoves = rollout?.moves.length ?? 0;

  const [stepIndex, setStepIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  // Reset and cancel any old animation whenever gameId or trace changes
  useEffect(() => {
    setIsPlaying(false);
    setStepIndex(totalMoves);
  }, [gameId, trace, totalMoves]);

  useEffect(() => {
    if (!isPlaying || !rollout || totalMoves === 0) {
      return;
    }
    if (stepIndex >= totalMoves) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setStepIndex((prev) => Math.min(totalMoves, prev + 1));
    }, 550);
    return () => window.clearTimeout(timer);
  }, [isPlaying, rollout, stepIndex, totalMoves]);

  const currentBoard: Cell[] = useMemo(() => {
    if (!rollout) {
      return Array(9).fill(null);
    }
    const copy = [...rollout.startBoard];
    for (let i = 0; i < stepIndex && i < rollout.moves.length; i += 1) {
      const m = rollout.moves[i];
      copy[m.index] = m.player;
    }
    return copy;
  }, [rollout, stepIndex]);

  const lastMovedCell =
    rollout && stepIndex > 0 && stepIndex <= rollout.moves.length
      ? rollout.moves[stepIndex - 1].index
      : null;

  const lastMoveObj =
    rollout && stepIndex > 0 && stepIndex <= rollout.moves.length
      ? rollout.moves[stepIndex - 1]
      : null;

  const handleReplay = () => {
    if (!rollout || totalMoves === 0) {
      return;
    }
    setStepIndex(0);
    setIsPlaying(true);
  };

  const handleReset = () => {
    setIsPlaying(false);
    setStepIndex(0);
  };

  return (
    <div className="detail-card" data-testid="rollout-player">
      <div className="detail-header">
        <h4>Ván mô phỏng (Simulation)</h4>
        {rollout && (
          <span
            className={`rollout-result-badge result-${rollout.result}`}
            data-testid="rollout-result"
          >
            Kết quả: {formatResultVi(rollout.result)}
          </span>
        )}
      </div>

      {!rollout ? (
        <p className="muted-text">
          Chưa có dữ liệu mô phỏng. Hãy tiến tới pha Simulation để xem ván đấu
          ngẫu nhiên.
        </p>
      ) : (
        <div className="detail-body">
          <MiniBoard
            board={currentBoard}
            label="Ván mô phỏng"
            highlightIndex={lastMovedCell}
            testId="rollout-mini-board"
          />

          <div className="rollout-controls-col">
            {totalMoves === 0 ? (
              <div className="rollout-empty-note" data-testid="rollout-empty-note">
                Danh sách nước mô phỏng rỗng (nút đã kết thúc ngay trên bàn mô
                phỏng): <strong>{formatResultVi(rollout.result)}</strong>.
              </div>
            ) : (
              <>
                <div className="rollout-status" data-testid="rollout-step-status">
                  Bước <strong>{stepIndex}</strong> / {totalMoves}
                  {lastMoveObj
                    ? ` · Vừa đi: ${lastMoveObj.player} tại ô ${lastMoveObj.index} (${formatCellCoord(lastMoveObj.index)})`
                    : " · Đang ở bàn bắt đầu mô phỏng"}
                </div>

                {stepIndex === totalMoves && (
                  <div className="rollout-final-note">
                    Kết thúc mô phỏng: <strong>{formatResultVi(rollout.result)}</strong>
                  </div>
                )}

                <div className="rollout-buttons">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleReplay}
                    data-testid="btn-replay-rollout"
                  >
                    Phát lại mô phỏng
                  </button>
                  {isPlaying ? (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setIsPlaying(false)}
                    >
                      Tạm dừng
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={stepIndex >= totalMoves}
                      onClick={() => setIsPlaying(true)}
                    >
                      Tiếp tục phát
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={handleReset}
                  >
                    Về đầu
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={stepIndex <= 0}
                    onClick={() => {
                      setIsPlaying(false);
                      setStepIndex((prev) => Math.max(0, prev - 1));
                    }}
                  >
                    Lùi 1
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={stepIndex >= totalMoves}
                    onClick={() => {
                      setIsPlaying(false);
                      setStepIndex((prev) => Math.min(totalMoves, prev + 1));
                    }}
                    data-testid="btn-rollout-next"
                  >
                    Tiến 1
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
