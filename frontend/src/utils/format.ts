import type { GameResult, Phase } from "../types/mcts";

export function formatQ(q: number | null): string {
  if (q === null || Number.isNaN(q)) {
    return "—";
  }
  const normalized = Math.abs(q) < 0.005 ? 0 : q;
  return normalized.toFixed(2).replace(".", ",");
}

export function formatScore(score: number | null): string {
  if (score === null || Number.isNaN(score)) {
    return "—";
  }
  const normalized = Math.abs(score) < 0.0005 ? 0 : score;
  return normalized.toFixed(3).replace(".", ",");
}

export function formatElapsedMs(ms: number): string {
  if (ms < 1) {
    return `${ms.toFixed(2).replace(".", ",")} ms`;
  }
  return `${ms.toFixed(1).replace(".", ",")} ms`;
}

export function formatPhaseShort(phase: Phase): string {
  switch (phase) {
    case "selection":
      return "Selection";
    case "expansion":
      return "Expansion";
    case "simulation":
      return "Simulation";
    case "backpropagation":
      return "Backpropagation";
  }
}

export function formatPhaseVi(phase: Phase): string {
  switch (phase) {
    case "selection":
      return "Selection (Chọn nhánh)";
    case "expansion":
      return "Expansion (Mở rộng)";
    case "simulation":
      return "Simulation (Mô phỏng)";
    case "backpropagation":
      return "Backpropagation (Cập nhật ngược)";
  }
}

export function formatResultVi(result: Exclude<GameResult, null>): string {
  switch (result) {
    case "X":
      return "X thắng";
    case "O":
      return "O thắng";
    case "draw":
      return "Hòa";
  }
}
