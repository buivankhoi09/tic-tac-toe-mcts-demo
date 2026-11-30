import { useMemo, useState } from "react";
import { createHttpApiClient, resolveApiBaseUrl, type MctsApiClient } from "./api/client";
import { ComparisonDialog } from "./components/ComparisonDialog";
import { GameBoard } from "./components/GameBoard";
import { MctsPanel } from "./components/MctsPanel";
import { createFixtureApiClient } from "./fixtures/devFixtures";
import { useMctsGame } from "./hooks/useMctsGame";
import "./App.css";

interface AppProps {
  apiClient?: MctsApiClient;
  autoInit?: boolean;
}

function getInitialFixtureFlag(): boolean {
  if (!import.meta.env.DEV) {
    return false;
  }
  if (import.meta.env.VITE_USE_FIXTURES === "true") {
    return true;
  }
  if (typeof window !== "undefined") {
    const params = new URLSearchParams(window.location.search);
    return params.get("fixture") === "1";
  }
  return false;
}

export function App({ apiClient: injectedClient, autoInit = true }: AppProps) {
  const [useDevFixture, setUseDevFixture] = useState<boolean>(getInitialFixtureFlag);

  const activeClient = useMemo<MctsApiClient>(() => {
    if (injectedClient) {
      return injectedClient;
    }
    if (import.meta.env.DEV && useDevFixture) {
      return createFixtureApiClient();
    }
    return createHttpApiClient();
  }, [injectedClient, useDevFixture]);

  const {
    gameState,
    observe,
    selectedNodeId,
    pendingAction,
    isBusy,
    autoPaused,
    errorState,
    comparison,
    setSelectedNodeId,
    clearError,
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
  } = useMctsGame(activeClient, { autoInit });

  const showDevToggle = import.meta.env.DEV && !injectedClient;

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="top-bar-title">
          <h1>Demo Tic-Tac-Toe &amp; MCTS</h1>
          <span className="top-bar-sub">
            Nhập môn AI · Chơi với Monte Carlo Tree Search
          </span>
        </div>

        <div className="top-bar-env">
          {useDevFixture && import.meta.env.DEV ? (
            <span className="env-pill env-pill-fixture" data-testid="fixture-badge">
              Chế độ Dev Fixture (không dùng backend)
            </span>
          ) : (
            <span className="env-pill env-pill-api" title={resolveApiBaseUrl()}>
              API: <code>{resolveApiBaseUrl()}</code>
            </span>
          )}
          {showDevToggle && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={isBusy}
              onClick={() => setUseDevFixture((prev) => !prev)}
              data-testid="btn-toggle-fixture"
            >
              {useDevFixture ? "Chuyển sang API thật" : "[Dev] Bật Fixture"}
            </button>
          )}
        </div>
      </header>

      <main
        className={`workspace ${
          observe ? "workspace-observing" : "workspace-normal"
        }`}
      >
        <div className="workspace-left">
          <div className="action-toolbar" role="toolbar" aria-label="Điều khiển ván đấu">
            <button
              type="button"
              className={`btn ${observe ? "btn-primary" : "btn-secondary"}`}
              disabled={isBusy}
              onClick={toggleObserve}
              data-testid="btn-toggle-observe"
            >
              {observe ? "Đóng quan sát" : "Quan sát MCTS"}
            </button>

            <button
              type="button"
              className="btn btn-secondary"
              disabled={isBusy}
              onClick={() => void createNewGame("empty", 42)}
              data-testid="btn-new-game"
            >
              Ván mới
            </button>

            <button
              type="button"
              className="btn btn-secondary"
              disabled={isBusy}
              onClick={() =>
                void createNewGame("tactical", 42, {
                  enableObserveOnSuccess: true,
                })
              }
              data-testid="btn-tactical-preset"
            >
              Mở thế cờ mẫu
            </button>

            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void openComparison()}
              data-testid="btn-open-comparison"
            >
              So sánh 10/500 vòng
            </button>
          </div>

          {errorState && (
            <div
              className="callout callout-error"
              role="alert"
              data-testid="error-banner"
            >
              <div className="callout-body">
                <strong>Thông báo lỗi:</strong> {errorState.message}
              </div>
              <div className="callout-actions">
                {(errorState.kind === "create_lost" ||
                  errorState.kind === "session_capacity") && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={isBusy}
                    onClick={() => void retryCreateGame()}
                    data-testid="btn-retry-create"
                  >
                    Thử lại
                  </button>
                )}
                {errorState.kind === "game_not_found" && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={isBusy}
                    onClick={() => void createNewGame("empty", 42)}
                    data-testid="btn-recreate-after-404"
                  >
                    Tạo ván mới
                  </button>
                )}
                {errorState.kind === "sync_failed" && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={isBusy}
                    onClick={() => void syncCurrentGame()}
                    data-testid="btn-retry-sync"
                  >
                    Thử đồng bộ lại
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={clearError}
                >
                  Ẩn
                </button>
              </div>
            </div>
          )}

          {!observe &&
            autoPaused &&
            gameState?.status === "ai_turn" &&
            errorState?.kind !== "sync_failed" &&
            errorState?.kind !== "game_not_found" && (
            <div
              className="callout callout-warning"
              role="status"
              data-testid="resume-ai-banner"
            >
              <div className="callout-body">
                Tự động đánh của AI đang tạm dừng sau khi đồng bộ trạng thái.
              </div>
              <div className="callout-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={isBusy}
                  onClick={() => void resumeAutoPlay()}
                  data-testid="btn-resume-ai"
                >
                  Tiếp tục lượt AI
                </button>
              </div>
            </div>
          )}

          {observe ? (
            <MctsPanel
              gameState={gameState}
              selectedNodeId={selectedNodeId}
              isBusy={isBusy}
              onSelectNode={setSelectedNodeId}
              onStep={() => void stepSearch()}
              onRun={(iterations) => void runSearch(iterations)}
              onCommit={() => void commitSearch()}
            />
          ) : (
            <div className="normal-mode-card" data-testid="normal-mode-card">
              <h3>Chế độ chơi thường</h3>
              <p>
                Bạn đi quân <strong>X</strong> trước, AI đi quân{" "}
                <strong>O</strong> bằng thuật toán Monte Carlo Tree Search.
              </p>
              <ul>
                <li>
                  Bấm <strong>Quan sát MCTS</strong> bất kỳ lúc nào để mở cây tìm
                  kiếm và đi từng pha trên chính ván hiện tại.
                </li>
                <li>
                  Bấm <strong>Mở thế cờ mẫu</strong> để mở ngay thế cờ trình
                  diễn (seed 42) và dừng ở lượt AI.
                </li>
                <li>
                  Bấm <strong>So sánh 10/500 vòng</strong> để đối chiếu hiệu quả
                  ngân sách tìm kiếm với nước tối ưu theo Minimax.
                </li>
              </ul>
            </div>
          )}
        </div>

        <div className="workspace-right">
          <GameBoard
            gameState={gameState}
            observe={observe}
            selectedNodeId={selectedNodeId}
            isBusy={isBusy}
            pendingAction={pendingAction}
            onPlayCell={(idx) => void playCell(idx)}
          />
        </div>
      </main>

      <ComparisonDialog
        comparison={comparison}
        onClose={closeComparison}
        onRetry={() => void retryComparison()}
      />
    </div>
  );
}

export default App;
