export type Player = "X" | "O";
export type Cell = Player | null;
export type Preset = "empty" | "tactical";
export type GameStatus = "human_turn" | "ai_turn" | "finished";
export type GameResult = Player | "draw" | null;
export type Phase = "selection" | "expansion" | "simulation" | "backpropagation";

export interface NodeView {
  id: string;
  parentId: string | null;
  move: number | null;
  board: Cell[];
  toPlay: Player | null;
  visits: number;
  q: number | null;
}

export interface SelectedEdge {
  parentId: string;
  childId: string;
  score: number | null;
  unvisited: boolean;
}

export interface RolloutMove {
  player: Player;
  index: number;
}

export interface Rollout {
  startBoard: Cell[];
  moves: RolloutMove[];
  result: Player | "draw";
}

export interface NodeUpdate {
  nodeId: string;
  visitsBefore: number;
  visitsAfter: number;
  qBefore: number | null;
  qAfter: number | null;
}

export interface Trace {
  iteration: number;
  phase: Phase;
  path: string[];
  selectedEdges: SelectedEdge[];
  expandedNodeId: string | null;
  rollout: Rollout | null;
  updates: NodeUpdate[];
}

export interface SearchSnapshot {
  completedIterations: number;
  maxIterations: number;
  nextPhase: Phase | null;
  canCommit: boolean;
  rootId: string;
  nodes: NodeView[];
  recommendedMove: number | null;
  trace: Trace | null;
}

export interface GameState {
  gameId: string;
  revision: number;
  preset: Preset;
  seed: number;
  board: Cell[];
  status: GameStatus;
  turn: Player | null;
  result: GameResult;
  lastAiMove: number | null;
  search: SearchSnapshot | null;
}

export interface ComparisonMoveStat {
  index: number;
  visits: number;
  q: number | null;
}

export interface ComparisonCheckpoint {
  iterations: 10 | 500;
  elapsedMs: number;
  recommendedMove: number;
  isOptimal: boolean;
  moves: ComparisonMoveStat[];
}

export interface ComparisonResponse {
  board: Cell[];
  toPlay: "O";
  seed: number;
  optimalMoves: number[];
  checkpoints: ComparisonCheckpoint[];
}

export type SearchRequestBody =
  | { action: "step" | "commit" | "auto"; expectedRevision: number }
  | { action: "run"; iterations: number; expectedRevision: number };

export type ApiErrorCode =
  | "GAME_NOT_FOUND"
  | "STALE_REVISION"
  | "WRONG_TURN"
  | "CELL_OCCUPIED"
  | "SEARCH_NOT_READY"
  | "ITERATION_LIMIT"
  | "INVALID_REQUEST"
  | "SESSION_CAPACITY";

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
  };
}
