import type { MctsApiClient } from "../api/client";
import { ApiClientError, mapErrorCodeToVietnamese } from "../api/errors";
import type {
  Cell,
  ComparisonResponse,
  GameResult,
  GameState,
  NodeUpdate,
  NodeView,
  Phase,
  Player,
  Preset,
  RolloutMove,
  SearchRequestBody,
  SearchSnapshot,
  SelectedEdge,
  Trace,
} from "../types/mcts";

const TACTICAL_BOARD: Cell[] = ["O", "O", null, "X", "X", null, null, "X", null];
const EMPTY_BOARD: Cell[] = [null, null, null, null, null, null, null, null, null];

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

function checkWinner(board: Cell[]): GameResult {
  for (const [a, b, c] of WIN_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a];
    }
  }
  if (board.every((c) => c !== null)) {
    return "draw";
  }
  return null;
}

function getLegalMoves(board: Cell[]): number[] {
  const moves: number[] = [];
  for (let i = 0; i < 9; i += 1) {
    if (board[i] === null) {
      moves.push(i);
    }
  }
  return moves;
}

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface InternalNode {
  id: string;
  parentId: string | null;
  move: number | null;
  board: Cell[];
  toPlay: Player | null;
  playerJustMoved: Player | null;
  childrenIds: string[];
  untriedMoves: number[];
  visits: number;
  valueSum: number;
}

interface InternalSearch {
  completedIterations: number;
  maxIterations: number;
  nextPhase: Phase | null;
  rootId: string;
  nodes: Map<string, InternalNode>;
  nodeOrder: string[];
  nextNodeSeq: number;
  rng: () => number;
  trace: Trace | null;
  activePath: string[];
  activeRolloutResult: Exclude<GameResult, null> | null;
}

interface InternalGame {
  gameId: string;
  revision: number;
  preset: Preset;
  seed: number;
  board: Cell[];
  status: "human_turn" | "ai_turn" | "finished";
  turn: Player | null;
  result: GameResult;
  lastAiMove: number | null;
  search: InternalSearch | null;
}

function createSearchTree(board: Cell[], seed: number): InternalSearch {
  const root: InternalNode = {
    id: "n0",
    parentId: null,
    move: null,
    board: [...board],
    toPlay: "O",
    playerJustMoved: null,
    childrenIds: [],
    untriedMoves: getLegalMoves(board),
    visits: 0,
    valueSum: 0,
  };
  return {
    completedIterations: 0,
    maxIterations: 1000,
    nextPhase: "selection",
    rootId: "n0",
    nodes: new Map([["n0", root]]),
    nodeOrder: ["n0"],
    nextNodeSeq: 1,
    rng: createMulberry32(seed),
    trace: null,
    activePath: [],
    activeRolloutResult: null,
  };
}

function computeRecommendedMove(search: InternalSearch): number | null {
  const root = search.nodes.get(search.rootId);
  if (!root || search.completedIterations === 0) {
    return null;
  }
  let bestMove: number | null = null;
  let bestVisits = -1;
  for (const childId of root.childrenIds) {
    const child = search.nodes.get(childId);
    if (!child || child.visits <= 0 || child.move === null) {
      continue;
    }
    if (
      child.visits > bestVisits ||
      (child.visits === bestVisits && bestMove !== null && child.move < bestMove)
    ) {
      bestVisits = child.visits;
      bestMove = child.move;
    }
  }
  return bestMove;
}

function pickBestUctChild(
  search: InternalSearch,
  parent: InternalNode,
): { child: InternalNode; edge: SelectedEdge } {
  let bestChild: InternalNode | null = null;
  let bestEdge: SelectedEdge | null = null;
  let bestNumericScore = -Infinity;

  for (const childId of parent.childrenIds) {
    const child = search.nodes.get(childId)!;
    if (child.visits === 0) {
      return {
        child,
        edge: {
          parentId: parent.id,
          childId: child.id,
          score: null,
          unvisited: true,
        },
      };
    }
    const q = child.valueSum / child.visits;
    const score = q + Math.SQRT2 * Math.sqrt(Math.log(parent.visits) / child.visits);
    if (
      bestChild === null ||
      score > bestNumericScore ||
      (score === bestNumericScore && (child.move ?? 99) < (bestChild.move ?? 99))
    ) {
      bestChild = child;
      bestNumericScore = score;
      bestEdge = {
        parentId: parent.id,
        childId: child.id,
        score: Number(score.toFixed(6)),
        unvisited: false,
      };
    }
  }

  return { child: bestChild!, edge: bestEdge! };
}

function runOnePhase(search: InternalSearch, deterministicFirstPick: boolean): void {
  if (search.nextPhase === null) {
    throw new ApiClientError({
      kind: "http",
      status: 409,
      code: "ITERATION_LIMIT",
      userMessage: mapErrorCodeToVietnamese("ITERATION_LIMIT"),
    });
  }

  const phase = search.nextPhase;

  if (phase === "selection") {
    const path = [search.rootId];
    const selectedEdges: SelectedEdge[] = [];
    let current = search.nodes.get(search.rootId)!;

    while (
      checkWinner(current.board) === null &&
      current.untriedMoves.length === 0 &&
      current.childrenIds.length > 0
    ) {
      const { child, edge } = pickBestUctChild(search, current);
      selectedEdges.push(edge);
      path.push(child.id);
      current = child;
    }

    search.activePath = path;
    search.activeRolloutResult = null;
    search.trace = {
      iteration: search.completedIterations + 1,
      phase: "selection",
      path: [...path],
      selectedEdges,
      expandedNodeId: null,
      rollout: null,
      updates: [],
    };
    search.nextPhase = "expansion";
    return;
  }

  if (phase === "expansion") {
    const leafId = search.activePath[search.activePath.length - 1];
    const leaf = search.nodes.get(leafId)!;
    let expandedNodeId: string | null = null;

    if (checkWinner(leaf.board) === null && leaf.untriedMoves.length > 0) {
      let chosenIdx = 0;
      if (!deterministicFirstPick || leaf.id !== search.rootId) {
        chosenIdx = Math.floor(search.rng() * leaf.untriedMoves.length);
      }
      const move = leaf.untriedMoves.splice(chosenIdx, 1)[0];
      const nextBoard = [...leaf.board];
      const mover = leaf.toPlay ?? "O";
      nextBoard[move] = mover;
      const terminal = checkWinner(nextBoard);
      const nextToPlay: Player | null = terminal === null ? (mover === "O" ? "X" : "O") : null;

      const newNode: InternalNode = {
        id: `n${search.nextNodeSeq}`,
        parentId: leaf.id,
        move,
        board: nextBoard,
        toPlay: nextToPlay,
        playerJustMoved: mover,
        childrenIds: [],
        untriedMoves: terminal === null ? getLegalMoves(nextBoard) : [],
        visits: 0,
        valueSum: 0,
      };
      search.nextNodeSeq += 1;
      search.nodes.set(newNode.id, newNode);
      search.nodeOrder.push(newNode.id);
      leaf.childrenIds.push(newNode.id);
      search.activePath.push(newNode.id);
      expandedNodeId = newNode.id;
    }

    search.trace = {
      ...search.trace!,
      phase: "expansion",
      path: [...search.activePath],
      expandedNodeId,
    };
    search.nextPhase = "simulation";
    return;
  }

  if (phase === "simulation") {
    const tailId = search.activePath[search.activePath.length - 1];
    const tail = search.nodes.get(tailId)!;
    const startBoard = [...tail.board];
    const simBoard = [...tail.board];
    const moves: RolloutMove[] = [];
    let currentPlayer: Player | null = tail.toPlay;
    let simResult = checkWinner(simBoard);

    while (simResult === null && currentPlayer !== null) {
      const legal = getLegalMoves(simBoard);
      const pick = legal[Math.floor(search.rng() * legal.length)];
      simBoard[pick] = currentPlayer;
      moves.push({ player: currentPlayer, index: pick });
      simResult = checkWinner(simBoard);
      currentPlayer = currentPlayer === "O" ? "X" : "O";
    }

    const finalResult = simResult ?? "draw";
    search.activeRolloutResult = finalResult;
    search.trace = {
      ...search.trace!,
      phase: "simulation",
      rollout: {
        startBoard,
        moves,
        result: finalResult,
      },
    };
    search.nextPhase = "backpropagation";
    return;
  }

  // backpropagation
  const rolloutResult = search.activeRolloutResult ?? "draw";
  const updates: NodeUpdate[] = [];
  for (const nodeId of search.activePath) {
    const node = search.nodes.get(nodeId)!;
    const visitsBefore = node.visits;
    const qBefore = visitsBefore === 0 ? null : node.valueSum / visitsBefore;

    const perspective: Player = node.playerJustMoved ?? "O";
    let delta = 0;
    if (rolloutResult === perspective) {
      delta = 1;
    } else if (rolloutResult !== "draw") {
      delta = -1;
    }

    node.visits += 1;
    node.valueSum += delta;
    const qAfter = node.valueSum / node.visits;
    updates.push({
      nodeId: node.id,
      visitsBefore,
      visitsAfter: node.visits,
      qBefore,
      qAfter,
    });
  }

  search.completedIterations += 1;
  search.trace = {
    ...search.trace!,
    phase: "backpropagation",
    updates,
  };
  search.nextPhase =
    search.completedIterations >= search.maxIterations ? null : "selection";
}

function projectSearchSnapshot(search: InternalSearch): SearchSnapshot {
  const root = search.nodes.get(search.rootId)!;
  const keepIds = new Set<string>([search.rootId, ...root.childrenIds]);
  if (search.trace) {
    for (const id of search.trace.path) {
      keepIds.add(id);
    }
  }

  const nodes: NodeView[] = [];
  for (const id of search.nodeOrder) {
    if (!keepIds.has(id)) {
      continue;
    }
    const n = search.nodes.get(id)!;
    nodes.push({
      id: n.id,
      parentId: n.parentId,
      move: n.move,
      board: [...n.board],
      toPlay: n.toPlay,
      visits: n.visits,
      q: n.visits === 0 ? null : n.valueSum / n.visits,
    });
  }

  const canCommit =
    search.completedIterations >= 1 &&
    (search.nextPhase === "selection" || search.nextPhase === null);

  return {
    completedIterations: search.completedIterations,
    maxIterations: search.maxIterations,
    nextPhase: search.nextPhase,
    canCommit,
    rootId: search.rootId,
    nodes,
    recommendedMove: computeRecommendedMove(search),
    trace: search.trace
      ? {
          ...search.trace,
          path: [...search.trace.path],
          selectedEdges: search.trace.selectedEdges.map((e) => ({ ...e })),
          rollout: search.trace.rollout
            ? {
                startBoard: [...search.trace.rollout.startBoard],
                moves: search.trace.rollout.moves.map((m) => ({ ...m })),
                result: search.trace.rollout.result,
              }
            : null,
          updates: search.trace.updates.map((u) => ({ ...u })),
        }
      : null,
  };
}

function toGameState(game: InternalGame): GameState {
  return {
    gameId: game.gameId,
    revision: game.revision,
    preset: game.preset,
    seed: game.seed,
    board: [...game.board],
    status: game.status,
    turn: game.turn,
    result: game.result,
    lastAiMove: game.lastAiMove,
    search: game.search ? projectSearchSnapshot(game.search) : null,
  };
}

export function createFixtureApiClient(): MctsApiClient {
  const games = new Map<string, InternalGame>();
  let gameCounter = 1;

  function requireGame(gameId: string): InternalGame {
    const game = games.get(gameId);
    if (!game) {
      throw new ApiClientError({
        kind: "http",
        status: 404,
        code: "GAME_NOT_FOUND",
        userMessage: mapErrorCodeToVietnamese("GAME_NOT_FOUND"),
      });
    }
    return game;
  }

  function assertRevision(game: InternalGame, expectedRevision: number): void {
    if (game.revision !== expectedRevision) {
      throw new ApiClientError({
        kind: "http",
        status: 409,
        code: "STALE_REVISION",
        userMessage: mapErrorCodeToVietnamese("STALE_REVISION"),
      });
    }
  }

  return {
    async health() {
      return { status: "ok" };
    },

    async createGame(preset: Preset, seed = 42) {
      const id = `fixture-game-${gameCounter}`;
      gameCounter += 1;

      if (preset === "tactical") {
        const board = [...TACTICAL_BOARD];
        const game: InternalGame = {
          gameId: id,
          revision: 0,
          preset,
          seed,
          board,
          status: "ai_turn",
          turn: "O",
          result: null,
          lastAiMove: null,
          search: createSearchTree(board, seed),
        };
        games.set(id, game);
        return toGameState(game);
      }

      const game: InternalGame = {
        gameId: id,
        revision: 0,
        preset,
        seed,
        board: [...EMPTY_BOARD],
        status: "human_turn",
        turn: "X",
        result: null,
        lastAiMove: null,
        search: null,
      };
      games.set(id, game);
      return toGameState(game);
    },

    async getGame(gameId: string) {
      return toGameState(requireGame(gameId));
    },

    async playMove(gameId: string, index: number, expectedRevision: number) {
      const game = requireGame(gameId);
      assertRevision(game, expectedRevision);

      if (game.status !== "human_turn") {
        throw new ApiClientError({
          kind: "http",
          status: 409,
          code: "WRONG_TURN",
          userMessage: mapErrorCodeToVietnamese("WRONG_TURN"),
        });
      }
      if (game.board[index] !== null) {
        throw new ApiClientError({
          kind: "http",
          status: 409,
          code: "CELL_OCCUPIED",
          userMessage: mapErrorCodeToVietnamese("CELL_OCCUPIED"),
        });
      }

      game.board[index] = "X";
      game.revision += 1;

      const result = checkWinner(game.board);
      if (result !== null) {
        game.status = "finished";
        game.turn = null;
        game.result = result;
        game.search = null;
      } else {
        game.status = "ai_turn";
        game.turn = "O";
        game.search = createSearchTree(game.board, game.seed + game.revision);
      }

      return toGameState(game);
    },

    async search(gameId: string, body: SearchRequestBody) {
      const game = requireGame(gameId);
      assertRevision(game, body.expectedRevision);

      if (game.status !== "ai_turn" || !game.search) {
        throw new ApiClientError({
          kind: "http",
          status: 409,
          code: "WRONG_TURN",
          userMessage: mapErrorCodeToVietnamese("WRONG_TURN"),
        });
      }

      const search = game.search;
      const deterministicTactical = game.preset === "tactical" && game.seed === 42;

      if (body.action === "step") {
        runOnePhase(search, deterministicTactical);
        game.revision += 1;
        return toGameState(game);
      }

      if (body.action === "run") {
        const remaining = search.maxIterations - search.completedIterations;
        if (body.iterations < 1 || body.iterations > 500) {
          throw new ApiClientError({
            kind: "http",
            status: 422,
            code: "INVALID_REQUEST",
            userMessage: mapErrorCodeToVietnamese("INVALID_REQUEST"),
          });
        }
        if (body.iterations > remaining) {
          throw new ApiClientError({
            kind: "http",
            status: 409,
            code: "ITERATION_LIMIT",
            userMessage: mapErrorCodeToVietnamese("ITERATION_LIMIT"),
          });
        }

        const targetCompleted = search.completedIterations + body.iterations;
        while (search.completedIterations < targetCompleted) {
          runOnePhase(search, deterministicTactical);
        }
        game.revision += 1;
        return toGameState(game);
      }

      if (body.action === "commit") {
        const canCommit =
          search.completedIterations >= 1 &&
          (search.nextPhase === "selection" || search.nextPhase === null);
        if (!canCommit) {
          throw new ApiClientError({
            kind: "http",
            status: 409,
            code: "SEARCH_NOT_READY",
            userMessage: mapErrorCodeToVietnamese("SEARCH_NOT_READY"),
          });
        }
        const move = computeRecommendedMove(search);
        if (move === null) {
          throw new ApiClientError({
            kind: "http",
            status: 409,
            code: "SEARCH_NOT_READY",
            userMessage: mapErrorCodeToVietnamese("SEARCH_NOT_READY"),
          });
        }
        game.board[move] = "O";
        game.lastAiMove = move;
        game.revision += 1;
        const result = checkWinner(game.board);
        if (result !== null) {
          game.status = "finished";
          game.turn = null;
          game.result = result;
        } else {
          game.status = "human_turn";
          game.turn = "X";
        }
        game.search = null;
        return toGameState(game);
      }

      // action === "auto"
      if (search.nextPhase !== "selection" && search.nextPhase !== null) {
        const target = search.completedIterations + 1;
        while (search.completedIterations < target) {
          runOnePhase(search, deterministicTactical);
        }
      }
      while (search.completedIterations < 100 && search.nextPhase !== null) {
        runOnePhase(search, deterministicTactical);
      }
      const move = computeRecommendedMove(search)!;
      game.board[move] = "O";
      game.lastAiMove = move;
      game.revision += 1;
      const result = checkWinner(game.board);
      if (result !== null) {
        game.status = "finished";
        game.turn = null;
        game.result = result;
      } else {
        game.status = "human_turn";
        game.turn = "X";
      }
      game.search = null;
      return toGameState(game);
    },

    async getTacticalComparison(): Promise<ComparisonResponse> {
      const search = createSearchTree(TACTICAL_BOARD, 42);
      while (search.completedIterations < 10) {
        runOnePhase(search, true);
      }
      const root = search.nodes.get(search.rootId)!;
      const stats10 = getLegalMoves(TACTICAL_BOARD).map((idx) => {
        const node = root.childrenIds
          .map((id) => search.nodes.get(id)!)
          .find((n) => n.move === idx);
        return {
          index: idx,
          visits: node ? node.visits : 0,
          q: node && node.visits > 0 ? node.valueSum / node.visits : null,
        };
      });
      const rec10 = computeRecommendedMove(search) ?? 2;

      while (search.completedIterations < 500) {
        runOnePhase(search, true);
      }
      const stats500 = getLegalMoves(TACTICAL_BOARD).map((idx) => {
        const node = root.childrenIds
          .map((id) => search.nodes.get(id)!)
          .find((n) => n.move === idx);
        return {
          index: idx,
          visits: node ? node.visits : 0,
          q: node && node.visits > 0 ? node.valueSum / node.visits : null,
        };
      });
      const rec500 = computeRecommendedMove(search) ?? 2;

      return {
        board: [...TACTICAL_BOARD],
        toPlay: "O",
        seed: 42,
        optimalMoves: [2],
        checkpoints: [
          {
            iterations: 10,
            elapsedMs: 1.4,
            recommendedMove: rec10,
            isOptimal: rec10 === 2,
            moves: stats10,
          },
          {
            iterations: 500,
            elapsedMs: 42.8,
            recommendedMove: rec500,
            isOptimal: rec500 === 2,
            moves: stats500,
          },
        ],
      };
    },
  };
}
