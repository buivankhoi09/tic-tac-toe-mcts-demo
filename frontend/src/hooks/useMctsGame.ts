import { useCallback, useEffect, useRef, useState } from "react";
import type { MctsApiClient } from "../api/client";
import { ApiClientError } from "../api/errors";
import type {
  ComparisonResponse,
  GameState,
  Preset,
  SearchRequestBody,
} from "../types/mcts";

export type PendingAction =
  | "create"
  | "move"
  | "step"
  | "run"
  | "commit"
  | "auto"
  | "sync"
  | null;

export type UiErrorKind =
  | "create_lost"
  | "game_not_found"
  | "session_capacity"
  | "sync_failed"
  | "general";

export interface UiErrorState {
  message: string;
  kind: UiErrorKind;
  failedCreate?: {
    preset: Preset;
    seed: number;
    enableObserveOnSuccess?: boolean;
  };
}

export interface ComparisonState {
  open: boolean;
  loading: boolean;
  data: ComparisonResponse | null;
  error: string | null;
}

export interface UseMctsGameResult {
  gameState: GameState | null;
  observe: boolean;
  selectedNodeId: string | null;
  pendingAction: PendingAction;
  isBusy: boolean;
  autoPaused: boolean;
  errorState: UiErrorState | null;
  comparison: ComparisonState;
  setSelectedNodeId: (nodeId: string | null) => void;
  clearError: () => void;
  createNewGame: (
    preset: Preset,
    seed?: number,
    options?: { enableObserveOnSuccess?: boolean },
  ) => Promise<void>;
  retryCreateGame: () => Promise<void>;
  playCell: (index: number) => Promise<void>;
  stepSearch: () => Promise<void>;
  runSearch: (iterations: number) => Promise<void>;
  commitSearch: () => Promise<void>;
  resumeAutoPlay: () => Promise<void>;
  toggleObserve: () => void;
  syncCurrentGame: () => Promise<void>;
  openComparison: () => Promise<void>;
  closeComparison: () => void;
  retryComparison: () => Promise<void>;
}

export function useMctsGame(
  apiClient: MctsApiClient,
  options?: { autoInit?: boolean },
): UseMctsGameResult {
  const autoInit = options?.autoInit ?? true;

  const [gameState, setGameState] = useState<GameState | null>(null);
  const [observe, setObserve] = useState<boolean>(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [autoPaused, setAutoPaused] = useState<boolean>(false);
  const [errorState, setErrorState] = useState<UiErrorState | null>(null);
  const [comparison, setComparison] = useState<ComparisonState>({
    open: false,
    loading: false,
    data: null,
    error: null,
  });

  const mutationInFlightRef = useRef<boolean>(false);
  const activeGameTokenRef = useRef<number>(0);
  const currentGameIdRef = useRef<string | null>(null);
  const dispatchedAutoKeyRef = useRef<string | null>(null);
  const didInitRef = useRef<boolean>(false);
  const prevApiClientRef = useRef<MctsApiClient>(apiClient);
  const comparisonReqTokenRef = useRef<number>(0);

  const applyServerSnapshot = useCallback((next: GameState, nextObserve?: boolean) => {
    currentGameIdRef.current = next.gameId;
    setGameState(next);
    if (nextObserve !== undefined) {
      setObserve(nextObserve);
    }
    setSelectedNodeId((prev) => {
      if (next.status !== "ai_turn" || !next.search) {
        return null;
      }
      if (!prev) {
        return null;
      }
      return next.search.nodes.some((n) => n.id === prev) ? prev : null;
    });
  }, []);

  const resyncByGameId = useCallback(
    async (
      gameId: string,
      tokenAtStart: number,
      syncedMessage?: string,
    ): Promise<boolean> => {
      try {
        const synced = await apiClient.getGame(gameId);
        if (
          tokenAtStart !== activeGameTokenRef.current ||
          currentGameIdRef.current !== gameId
        ) {
          return false;
        }
        applyServerSnapshot(synced);
        if (synced.status !== "ai_turn") {
          setAutoPaused(false);
        }
        if (syncedMessage) {
          setErrorState({
            message: syncedMessage,
            kind: "general",
          });
        }
        return true;
      } catch (err) {
        if (
          tokenAtStart !== activeGameTokenRef.current ||
          currentGameIdRef.current !== gameId
        ) {
          return false;
        }
        if (err instanceof ApiClientError && err.code === "GAME_NOT_FOUND") {
          setErrorState({
            message: err.userMessage,
            kind: "game_not_found",
          });
        } else {
          setErrorState({
            message:
              "Đồng bộ trạng thái ván đấu từ máy chủ thất bại. Vui lòng thử đồng bộ lại.",
            kind: "sync_failed",
          });
        }
        return false;
      }
    },
    [apiClient, applyServerSnapshot],
  );

  const createNewGame = useCallback(
    async (
      preset: Preset,
      seed = 42,
      createOptions?: { enableObserveOnSuccess?: boolean },
    ) => {
      if (mutationInFlightRef.current) {
        return;
      }
      mutationInFlightRef.current = true;
      setPendingAction("create");
      setErrorState(null);

      const enableObserveOnSuccess = createOptions?.enableObserveOnSuccess;
      const clientSnapshot = apiClient;
      const failedCreate = {
        preset,
        seed,
        enableObserveOnSuccess,
      };

      try {
        const created = await apiClient.createGame(preset, seed);
        if (clientSnapshot !== prevApiClientRef.current) {
          return;
        }
        activeGameTokenRef.current += 1;
        dispatchedAutoKeyRef.current = null;
        setAutoPaused(false);
        setSelectedNodeId(null);
        applyServerSnapshot(created, enableObserveOnSuccess);
      } catch (err) {
        if (clientSnapshot !== prevApiClientRef.current) {
          return;
        }
        if (err instanceof ApiClientError) {
          if (err.kind === "network" || err.kind === "invalid_response") {
            setErrorState({
              message: "Chưa nhận được phản hồi khi tạo ván",
              kind: "create_lost",
              failedCreate,
            });
          } else if (err.code === "SESSION_CAPACITY") {
            setErrorState({
              message: err.userMessage,
              kind: "session_capacity",
              failedCreate,
            });
          } else {
            setErrorState({
              message: err.userMessage,
              kind: "general",
            });
          }
        } else {
          setErrorState({
            message: "Chưa nhận được phản hồi khi tạo ván",
            kind: "create_lost",
            failedCreate,
          });
        }
      } finally {
        mutationInFlightRef.current = false;
        setPendingAction(null);
      }
    },
    [apiClient, applyServerSnapshot],
  );

  const retryCreateGame = useCallback(async () => {
    const failed = errorState?.failedCreate;
    if (!failed) {
      await createNewGame("empty", 42);
      return;
    }
    await createNewGame(
      failed.preset,
      failed.seed,
      failed.enableObserveOnSuccess !== undefined
        ? { enableObserveOnSuccess: failed.enableObserveOnSuccess }
        : undefined,
    );
  }, [createNewGame, errorState]);

  const handleMutationError = useCallback(
    async (
      err: unknown,
      gameId: string,
      tokenAtStart: number,
      actionName: PendingAction,
    ) => {
      if (
        tokenAtStart !== activeGameTokenRef.current ||
        currentGameIdRef.current !== gameId
      ) {
        return;
      }
      if (!(err instanceof ApiClientError)) {
        setAutoPaused(true);
        await resyncByGameId(
          gameId,
          tokenAtStart,
          "Chưa nhận được phản hồi từ máy chủ. Đã đồng bộ lại trạng thái ván đấu.",
        );
        return;
      }

      if (err.code === "GAME_NOT_FOUND") {
        setErrorState({
          message: err.userMessage,
          kind: "game_not_found",
        });
        return;
      }

      const isServerError = err.status !== undefined && err.status >= 500;
      if (
        err.code === "STALE_REVISION" ||
        err.kind === "network" ||
        err.kind === "invalid_response" ||
        isServerError
      ) {
        setAutoPaused(true);
        const syncedMessage =
          err.code === "STALE_REVISION"
            ? err.userMessage
            : isServerError
              ? `Máy chủ gặp lỗi HTTP ${err.status} khi ${
                  actionName === "move" ? "gửi nước đi" : "chạy tìm kiếm"
                }. Đã đồng bộ lại ván từ máy chủ.`
              : `Chưa nhận được phản hồi khi ${
                  actionName === "move" ? "gửi nước đi" : "chạy tìm kiếm"
                }. Đã đồng bộ lại ván từ máy chủ.`;
        await resyncByGameId(gameId, tokenAtStart, syncedMessage);
        return;
      }

      if (
        err.code === "WRONG_TURN" ||
        err.code === "CELL_OCCUPIED" ||
        err.code === "ITERATION_LIMIT"
      ) {
        await resyncByGameId(gameId, tokenAtStart, err.userMessage);
        return;
      }

      setErrorState({
        message: err.userMessage,
        kind: "general",
      });
    },
    [resyncByGameId],
  );

  const playCell = useCallback(
    async (index: number) => {
      if (
        mutationInFlightRef.current ||
        !gameState ||
        gameState.status !== "human_turn" ||
        gameState.board[index] !== null
      ) {
        return;
      }

      mutationInFlightRef.current = true;
      setPendingAction("move");
      setErrorState(null);

      const targetGameId = gameState.gameId;
      const expectedRevision = gameState.revision;
      const tokenAtStart = activeGameTokenRef.current;

      try {
        const next = await apiClient.playMove(targetGameId, index, expectedRevision);
        if (
          tokenAtStart !== activeGameTokenRef.current ||
          currentGameIdRef.current !== targetGameId
        ) {
          return;
        }
        setAutoPaused(false);
        applyServerSnapshot(next);
      } catch (err) {
        await handleMutationError(err, targetGameId, tokenAtStart, "move");
      } finally {
        mutationInFlightRef.current = false;
        setPendingAction(null);
      }
    },
    [apiClient, applyServerSnapshot, gameState, handleMutationError],
  );

  const runSearchAction = useCallback(
    async (body: SearchRequestBody, actionType: Exclude<PendingAction, null>) => {
      if (mutationInFlightRef.current || !gameState || gameState.status !== "ai_turn") {
        return;
      }

      mutationInFlightRef.current = true;
      setPendingAction(actionType);
      setErrorState(null);

      const targetGameId = gameState.gameId;
      const tokenAtStart = activeGameTokenRef.current;

      try {
        const next = await apiClient.search(targetGameId, body);
        if (
          tokenAtStart !== activeGameTokenRef.current ||
          currentGameIdRef.current !== targetGameId
        ) {
          return;
        }
        setAutoPaused(false);
        applyServerSnapshot(next);
      } catch (err) {
        await handleMutationError(err, targetGameId, tokenAtStart, actionType);
      } finally {
        mutationInFlightRef.current = false;
        setPendingAction(null);
      }
    },
    [apiClient, applyServerSnapshot, gameState, handleMutationError],
  );

  const stepSearch = useCallback(async () => {
    if (!gameState || !gameState.search || gameState.search.nextPhase === null) {
      return;
    }
    await runSearchAction(
      { action: "step", expectedRevision: gameState.revision },
      "step",
    );
  }, [gameState, runSearchAction]);

  const runSearch = useCallback(
    async (iterations: number) => {
      if (!gameState || !gameState.search || iterations <= 0) {
        return;
      }
      await runSearchAction(
        { action: "run", iterations, expectedRevision: gameState.revision },
        "run",
      );
    },
    [gameState, runSearchAction],
  );

  const commitSearch = useCallback(async () => {
    if (!gameState || !gameState.search || !gameState.search.canCommit) {
      return;
    }
    await runSearchAction(
      { action: "commit", expectedRevision: gameState.revision },
      "commit",
    );
  }, [gameState, runSearchAction]);

  const resumeAutoPlay = useCallback(async () => {
    if (!gameState || gameState.status !== "ai_turn" || mutationInFlightRef.current) {
      return;
    }
    const autoKey = `${gameState.gameId}:${gameState.revision}`;
    dispatchedAutoKeyRef.current = autoKey;
    setAutoPaused(false);
    await runSearchAction(
      { action: "auto", expectedRevision: gameState.revision },
      "auto",
    );
  }, [gameState, runSearchAction]);

  const toggleObserve = useCallback(() => {
    if (mutationInFlightRef.current) {
      return;
    }
    const nextObserve = !observe;
    if (nextObserve) {
      dispatchedAutoKeyRef.current = null;
    } else {
      setSelectedNodeId(null);
      setAutoPaused(false);
    }
    setObserve(nextObserve);
  }, [observe]);

  const syncCurrentGame = useCallback(async () => {
    if (!gameState || mutationInFlightRef.current) {
      return;
    }
    mutationInFlightRef.current = true;
    setPendingAction("sync");
    setErrorState(null);
    const targetGameId = gameState.gameId;
    const tokenAtStart = activeGameTokenRef.current;
    try {
      await resyncByGameId(targetGameId, tokenAtStart);
    } finally {
      mutationInFlightRef.current = false;
      setPendingAction(null);
    }
  }, [gameState, resyncByGameId]);

  const fetchComparison = useCallback(async () => {
    const reqToken = ++comparisonReqTokenRef.current;
    const clientSnapshot = apiClient;
    setComparison((prev) => ({ ...prev, open: true, loading: true, error: null }));
    try {
      const data = await apiClient.getTacticalComparison();
      if (
        reqToken !== comparisonReqTokenRef.current ||
        clientSnapshot !== prevApiClientRef.current
      ) {
        return;
      }
      setComparison({ open: true, loading: false, data, error: null });
    } catch (err) {
      if (
        reqToken !== comparisonReqTokenRef.current ||
        clientSnapshot !== prevApiClientRef.current
      ) {
        return;
      }
      const message =
        err instanceof ApiClientError
          ? err.userMessage
          : "Không thể tải dữ liệu so sánh ngân sách tìm kiếm.";
      setComparison((prev) => ({ ...prev, open: true, loading: false, error: message }));
    }
  }, [apiClient]);

  const openComparison = useCallback(async () => {
    await fetchComparison();
  }, [fetchComparison]);

  const closeComparison = useCallback(() => {
    comparisonReqTokenRef.current += 1;
    setComparison((prev) => ({ ...prev, open: false, loading: false }));
  }, []);

  const retryComparison = useCallback(async () => {
    await fetchComparison();
  }, [fetchComparison]);

  // Handle initial load once (StrictMode-safe) and explicit client switch (e.g. dev fixture toggle)
  useEffect(() => {
    if (prevApiClientRef.current !== apiClient) {
      prevApiClientRef.current = apiClient;
      activeGameTokenRef.current += 1;
      currentGameIdRef.current = null;
      dispatchedAutoKeyRef.current = null;
      mutationInFlightRef.current = false;
      setGameState(null);
      setObserve(false);
      setSelectedNodeId(null);
      setAutoPaused(false);
      setErrorState(null);
      setComparison({ open: false, loading: false, data: null, error: null });
      if (autoInit) {
        void createNewGame("empty", 42);
      }
      return;
    }

    if (!autoInit || didInitRef.current) {
      return;
    }
    didInitRef.current = true;
    void createNewGame("empty", 42);
  }, [apiClient, autoInit, createNewGame]);

  // Normal-mode AI auto-play: strictly one "auto" request per (gameId, revision)
  useEffect(() => {
    if (
      !gameState ||
      observe ||
      autoPaused ||
      gameState.status !== "ai_turn" ||
      pendingAction !== null ||
      mutationInFlightRef.current
    ) {
      return;
    }

    const autoKey = `${gameState.gameId}:${gameState.revision}`;
    if (dispatchedAutoKeyRef.current === autoKey) {
      return;
    }
    dispatchedAutoKeyRef.current = autoKey;
    void runSearchAction(
      { action: "auto", expectedRevision: gameState.revision },
      "auto",
    );
  }, [autoPaused, gameState, observe, pendingAction, runSearchAction]);

  return {
    gameState,
    observe,
    selectedNodeId,
    pendingAction,
    isBusy: pendingAction !== null,
    autoPaused,
    errorState,
    comparison,
    setSelectedNodeId,
    clearError: () => setErrorState(null),
    createNewGame,
    retryCreateGame,
    playCell,
    stepSearch,
    runSearch,
    commitSearch,
    resumeAutoPlay,
    toggleObserve,
    syncCurrentGame,
    openComparison,
    closeComparison,
    retryComparison,
  };
}
