import type { Phase, SearchSnapshot } from "../types/mcts";
import { formatPhaseVi } from "../utils/format";

interface PhaseBarProps {
  search: SearchSnapshot;
}

const PHASES: ReadonlyArray<{ key: Phase; title: string; subtitle: string }> = [
  { key: "selection", title: "Selection", subtitle: "Chọn nhánh" },
  { key: "expansion", title: "Expansion", subtitle: "Mở rộng" },
  { key: "simulation", title: "Simulation", subtitle: "Mô phỏng" },
  { key: "backpropagation", title: "Backpropagation", subtitle: "Cập nhật ngược" },
];

export function PhaseBar({ search }: PhaseBarProps) {
  const ranPhase = search.trace?.phase ?? null;
  const nextPhase = search.nextPhase;

  return (
    <div className="phase-section" data-testid="phase-bar">
      <div className="phase-header">
        <span className="phase-title">Tiến trình 4 pha MCTS</span>
        <span className="iteration-badge" data-testid="iteration-counter">
          Đã xong: <strong>{search.completedIterations}</strong> /{" "}
          {search.maxIterations} vòng
        </span>
      </div>

      <div className="phase-steps">
        {PHASES.map((p, idx) => {
          const isRan = ranPhase === p.key;
          const isNext = nextPhase === p.key;
          return (
            <div
              key={p.key}
              data-testid={`phase-item-${p.key}`}
              className={`phase-card ${isRan ? "phase-ran" : ""} ${
                isNext ? "phase-next" : ""
              }`}
            >
              <div className="phase-card-top">
                <span className="phase-num">{idx + 1}</span>
                <span className="phase-name">{p.title}</span>
              </div>
              <div className="phase-sub">{p.subtitle}</div>
              <div className="phase-tags">
                {isRan && <span className="phase-badge badge-ran">Vừa chạy</span>}
                {isNext && <span className="phase-badge badge-next">Tiếp theo</span>}
              </div>
            </div>
          );
        })}
      </div>

      <div className="phase-summary" data-testid="phase-summary">
        {search.trace === null ? (
          <span>
            Trạng thái: <strong>Chưa bắt đầu</strong> · Pha tiếp theo:{" "}
            <strong>{nextPhase ? formatPhaseVi(nextPhase) : "—"}</strong>
          </span>
        ) : (
          <span>
            Vòng {search.trace.iteration} · Vừa chạy:{" "}
            <strong>{formatPhaseVi(search.trace.phase)}</strong> · Tiếp theo:{" "}
            <strong>
              {nextPhase
                ? formatPhaseVi(nextPhase)
                : search.canCommit
                  ? "Đã đạt giới hạn (có thể cho AI đánh)"
                  : "Đã đạt giới hạn"}
            </strong>
          </span>
        )}
      </div>
    </div>
  );
}
