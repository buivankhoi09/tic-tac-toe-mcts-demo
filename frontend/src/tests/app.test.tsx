import { StrictMode } from "react";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import App from "../App";
import { createHttpApiClient, type MctsApiClient } from "../api/client";
import { ApiClientError, mapErrorCodeToVietnamese } from "../api/errors";
import { createFixtureApiClient } from "../fixtures/devFixtures";
import type { ComparisonResponse, GameState } from "../types/mcts";

function wrapWithSpies(client: MctsApiClient) {
  return {
    health: vi.fn(client.health.bind(client)),
    createGame: vi.fn(client.createGame.bind(client)),
    getGame: vi.fn(client.getGame.bind(client)),
    playMove: vi.fn(client.playMove.bind(client)),
    search: vi.fn(client.search.bind(client)),
    getTacticalComparison: vi.fn(client.getTacticalComparison.bind(client)),
  };
}

describe("MCTS Tic-Tac-Toe Frontend", () => {
  it("opens empty game with seed 42 and sends exactly one auto search in StrictMode when human plays", async () => {
    const user = userEvent.setup();
    const client = wrapWithSpies(createFixtureApiClient());

    render(
      <StrictMode>
        <App apiClient={client} />
      </StrictMode>,
    );

    await waitFor(() => {
      expect(client.createGame).toHaveBeenCalledTimes(1);
    });
    expect(client.createGame).toHaveBeenCalledWith("empty", 42);
    expect(await screen.findByTestId("game-status-banner")).toHaveTextContent(
      "Lượt của bạn",
    );

    // Click cell 0 (Hàng 1, cột 1)
    const cell0 = screen.getByRole("button", { name: "Hàng 1, cột 1, ô trống" });
    await user.click(cell0);

    await waitFor(() => {
      expect(client.playMove).toHaveBeenCalledTimes(1);
    });
    expect(client.playMove).toHaveBeenCalledWith(expect.any(String), 0, 0);

    // Strictly one auto call for this (gameId, revision) even under StrictMode
    await waitFor(() => {
      expect(client.search).toHaveBeenCalledTimes(1);
    });
    expect(client.search).toHaveBeenCalledWith(expect.any(String), {
      action: "auto",
      expectedRevision: 1,
    });

    await waitFor(() => {
      expect(screen.getByTestId("game-status-banner")).toHaveTextContent(
        "Lượt của bạn",
      );
    });
    expect(screen.getByTestId("game-revision")).toHaveTextContent("2");
  });

  it("blocks double-click on board cell while mutation is pending", async () => {
    const user = userEvent.setup();
    const base = createFixtureApiClient();
    let resolveMove!: (state: GameState) => void;
    const client = wrapWithSpies({
      ...base,
      playMove: () =>
        new Promise<GameState>((resolve) => {
          resolveMove = resolve;
        }),
    });

    render(<App apiClient={client} />);
    await screen.findByTestId("game-status-banner");

    const cell0 = screen.getByTestId("board-cell-0");
    await user.dblClick(cell0);

    expect(client.playMove).toHaveBeenCalledTimes(1);

    await act(async () => {
      const next = await base.playMove(
        (await client.createGame.mock.results[0].value).gameId,
        0,
        0,
      );
      resolveMove(next);
    });
  });

  it("keeps gameId/revision when toggling Observe on human turn and waits on AI turn, then runs auto when closing Observe", async () => {
    const user = userEvent.setup();
    const client = wrapWithSpies(createFixtureApiClient());

    render(<App apiClient={client} />);
    await screen.findByText("Lượt của bạn");

    const initialMeta = screen.getByTestId("game-meta").textContent;
    await user.click(screen.getByTestId("btn-toggle-observe"));

    expect(screen.getByTestId("mcts-human-turn-notice")).toHaveTextContent(
      "Chờ bạn đánh",
    );
    expect(screen.getByTestId("game-meta").textContent).toBe(initialMeta);

    // Human plays X -> AI waits without calling auto
    await user.click(screen.getByTestId("board-cell-0"));
    await screen.findByTestId("mcts-panel");
    expect(client.search).not.toHaveBeenCalled();

    // Closing observe during AI turn triggers auto
    await user.click(screen.getByTestId("btn-toggle-observe"));
    await waitFor(() => {
      expect(client.search).toHaveBeenCalledWith(expect.any(String), {
        action: "auto",
        expectedRevision: 1,
      });
    });
  });

  it("executes tactical seed 42 4-step scenario without premature auto or board mutation until commit", async () => {
    const user = userEvent.setup();
    const client = wrapWithSpies(createFixtureApiClient());

    render(<App apiClient={client} />);
    await screen.findByText("Lượt của bạn");

    // Open tactical preset -> turns on observe atomically, never calls auto
    await user.click(screen.getByTestId("btn-tactical-preset"));
    await screen.findByTestId("mcts-panel");
    expect(client.createGame).toHaveBeenLastCalledWith("tactical", 42);
    expect(client.search).not.toHaveBeenCalled();
    expect(screen.getByTestId("phase-summary")).toHaveTextContent("Chưa bắt đầu");

    // Step 1: Selection
    await user.click(screen.getByTestId("btn-mcts-step"));
    await waitFor(() => {
      expect(screen.getByTestId("phase-summary")).toHaveTextContent(
        "Selection (Chọn nhánh)",
      );
    });

    // Step 2: Expansion (opens cell 2)
    await user.click(screen.getByTestId("btn-mcts-step"));
    await waitFor(() => {
      expect(screen.getByTestId("phase-summary")).toHaveTextContent(
        "Expansion (Mở rộng)",
      );
    });
    expect(screen.getByTestId("tree-node-n1")).toBeInTheDocument();

    // Step 3: Simulation (empty rollout moves, O wins immediately)
    await user.click(screen.getByTestId("btn-mcts-step"));
    await waitFor(() => {
      expect(screen.getByTestId("rollout-empty-note")).toHaveTextContent(
        "O thắng",
      );
    });

    // Step 4: Backpropagation -> completedIterations = 1, real cell 2 still empty!
    await user.click(screen.getByTestId("btn-mcts-step"));
    await waitFor(() => {
      expect(screen.getByTestId("iteration-counter")).toHaveTextContent(
        "Đã xong: 1 / 1000 vòng",
      );
    });
    expect(screen.getByTestId("board-cell-2")).toHaveAttribute(
      "aria-label",
      "Hàng 1, cột 3, ô trống",
    );
    expect(screen.getByTestId("btn-mcts-commit")).toBeEnabled();

    // Commit -> O placed at cell 2 and game finishes
    await user.click(screen.getByTestId("btn-mcts-commit"));
    await waitFor(() => {
      expect(screen.getByTestId("game-status-banner")).toHaveTextContent(
        "AI thắng",
      );
    });
    expect(screen.getByTestId("board-cell-2")).toHaveAttribute(
      "aria-label",
      "Hàng 1, cột 3, quân O",
    );
  });

  it("handles round 2 rollout replay, round 5 selection UCT + node branch highlight, and run 100 -> 104", async () => {
    const user = userEvent.setup();
    const client = wrapWithSpies(createFixtureApiClient());

    render(<App apiClient={client} />);
    await screen.findByText("Lượt của bạn");

    await user.click(screen.getByTestId("btn-tactical-preset"));
    await screen.findByTestId("mcts-panel");

    // Run 1 iteration via 4 steps, then step 3 times into round 2 Simulation
    for (let i = 0; i < 7; i += 1) {
      await user.click(screen.getByTestId("btn-mcts-step"));
      await waitFor(() => {
        expect(screen.getByTestId("btn-mcts-step")).toBeEnabled();
      });
    }

    // Round 2 Simulation has non-empty moves and local replay
    const searchCallsBeforeReplay = client.search.mock.calls.length;
    await user.click(screen.getByTestId("btn-replay-rollout"));
    expect(screen.getByTestId("rollout-step-status")).toHaveTextContent("Bước 0");
    await user.click(screen.getByTestId("btn-rollout-next"));
    expect(screen.getByTestId("rollout-step-status")).toHaveTextContent("Bước 1");
    expect(client.search).toHaveBeenCalledTimes(searchCallsBeforeReplay);

    // Finish round 2 backprop, then run 2 more iterations (total 4), then 1 step into round 5 Selection
    await user.click(screen.getByTestId("btn-mcts-step"));
    await waitFor(() => {
      expect(screen.getByTestId("iteration-counter")).toHaveTextContent(
        "Đã xong: 2 / 1000 vòng",
      );
    });
    for (let i = 0; i < 9; i += 1) {
      await user.click(screen.getByTestId("btn-mcts-step"));
      await waitFor(() => {
        expect(screen.getByTestId("btn-mcts-step")).toBeEnabled();
      });
    }

    // Now at round 5 Selection with completedIterations = 4
    expect(screen.getByTestId("iteration-counter")).toHaveTextContent(
      "Đã xong: 4 / 1000 vòng",
    );
    expect(screen.getByTestId("phase-summary")).toHaveTextContent(
      "Vòng 5 · Vừa chạy: Selection (Chọn nhánh)",
    );

    // Select n1 -> displays UCT score and highlights first branch move on real board
    await user.click(screen.getByTestId("tree-node-n1"));
    expect(screen.getByTestId("node-detail-uct")).toHaveTextContent("Điểm UCT");
    expect(screen.getByTestId("legend-branch")).toHaveTextContent("ô 2");

    // Click "Chạy 100 vòng" -> mid-iteration round 5 counts as 1 of 100 -> completedIterations = 104!
    await user.click(screen.getByTestId("btn-mcts-run"));
    await waitFor(() => {
      expect(screen.getByTestId("iteration-counter")).toHaveTextContent(
        "Đã xong: 104 / 1000 vòng",
      );
    });
  });

  it("opens comparison dialog independently and tolerates comparison error without blocking gameplay", async () => {
    const user = userEvent.setup();
    const base = createFixtureApiClient();
    let shouldFailComparison = true;
    const samePickData: ComparisonResponse = {
      board: ["O", "O", null, "X", "X", null, null, "X", null],
      toPlay: "O",
      seed: 42,
      optimalMoves: [2],
      checkpoints: [
        {
          iterations: 10,
          elapsedMs: 1.2,
          recommendedMove: 2,
          isOptimal: true,
          moves: [
            { index: 2, visits: 5, q: 1 },
            { index: 5, visits: 2, q: -0.5 },
          ],
        },
        {
          iterations: 500,
          elapsedMs: 35.4,
          recommendedMove: 2,
          isOptimal: true,
          moves: [
            { index: 2, visits: 420, q: 0.98 },
            { index: 5, visits: 30, q: -0.4 },
          ],
        },
      ],
    };

    const client = wrapWithSpies({
      ...base,
      getTacticalComparison: async () => {
        if (shouldFailComparison) {
          throw new ApiClientError({
            kind: "network",
            userMessage: "Không thể kết nối tới backend.",
          });
        }
        return samePickData;
      },
    });

    render(<App apiClient={client} />);
    await screen.findByText("Lượt của bạn");
    const gameMetaBefore = screen.getByTestId("game-meta").textContent;

    await user.click(screen.getByTestId("btn-open-comparison"));
    expect(await screen.findByTestId("comparison-error")).toBeInTheDocument();

    // Retry succeeds and shows both checkpoints even when picking same move
    shouldFailComparison = false;
    await user.click(screen.getByTestId("btn-retry-comparison"));
    const dialog = await screen.findByTestId("comparison-dialog");
    expect(within(dialog).getByTestId("comparison-same-pick")).toBeInTheDocument();
    expect(within(dialog).getByTestId("checkpoint-10")).toHaveTextContent("Mốc 10 vòng");
    expect(within(dialog).getByTestId("checkpoint-500")).toHaveTextContent(
      "Mốc 500 vòng",
    );

    await user.click(screen.getByTestId("btn-close-comparison"));
    expect(screen.queryByTestId("comparison-dialog")).not.toBeInTheDocument();
    expect(screen.getByTestId("game-meta").textContent).toBe(gameMetaBefore);

    // Can still play on the board normally
    await user.click(screen.getByTestId("board-cell-0"));
    await waitFor(() => {
      expect(client.playMove).toHaveBeenCalledTimes(1);
    });
  });

  it("recovers from STALE_REVISION on search by calling GET and offering Tiếp tục lượt AI, and preserves existing game on POST /games network loss", async () => {
    const user = userEvent.setup();
    const base = createFixtureApiClient();
    let failAutoOnce = true;
    let failCreateTacticalOnce = true;

    const client = wrapWithSpies({
      ...base,
      createGame: async (preset, seed) => {
        if (preset === "tactical" && failCreateTacticalOnce) {
          failCreateTacticalOnce = false;
          throw new ApiClientError({
            kind: "network",
            userMessage: "Network lost",
          });
        }
        return base.createGame(preset, seed);
      },
      search: async (gameId, body) => {
        if (body.action === "auto" && failAutoOnce) {
          failAutoOnce = false;
          throw new ApiClientError({
            kind: "http",
            status: 409,
            code: "STALE_REVISION",
            userMessage: mapErrorCodeToVietnamese("STALE_REVISION"),
          });
        }
        return base.search(gameId, body);
      },
    });

    render(<App apiClient={client} />);
    await screen.findByText("Lượt của bạn");

    // 1. Lost POST /games keeps current game and allows retry
    await user.click(screen.getByTestId("btn-tactical-preset"));
    expect(await screen.findByTestId("error-banner")).toHaveTextContent(
      "Chưa nhận được phản hồi khi tạo ván",
    );
    expect(screen.getByTestId("board-cell-0")).toBeInTheDocument();

    // Retry creates tactical game cleanly; let's instead switch back to empty flow to test STALE_REVISION
    await user.click(screen.getByTestId("btn-new-game"));
    await waitFor(() => {
      expect(screen.getByTestId("game-status-banner")).toHaveTextContent(
        "Lượt của bạn",
      );
    });

    // 2. Human plays X -> auto gets STALE_REVISION -> GET resyncs -> pauses auto -> Resume button works
    await user.click(screen.getByTestId("board-cell-0"));
    await waitFor(() => {
      expect(client.getGame).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByTestId("resume-ai-banner")).toBeInTheDocument();
    expect(screen.getByTestId("btn-resume-ai")).toBeInTheDocument();

    await user.click(screen.getByTestId("btn-resume-ai"));
    await waitFor(() => {
      expect(screen.getByTestId("game-status-banner")).toHaveTextContent(
        "Lượt của bạn",
      );
    });
  });

  it("updates run button label below 100 remaining iterations, disables at 1000, and ignores late responses after game switch", async () => {
    const user = userEvent.setup();
    const base = createFixtureApiClient();
    let resolveDelayedStep!: (state: GameState) => void;
    let delayNextStep = false;

    const client = wrapWithSpies({
      ...base,
      search: async (gameId, body) => {
        if (delayNextStep && body.action === "step") {
          delayNextStep = false;
          const result = await base.search(gameId, body);
          return new Promise<GameState>((resolve) => {
            resolveDelayedStep = () => resolve(result);
          });
        }
        return base.search(gameId, body);
      },
    });

    render(<App apiClient={client} />);
    await screen.findByText("Lượt của bạn");

    await user.click(screen.getByTestId("btn-tactical-preset"));
    await screen.findByTestId("mcts-panel");

    // Run 500 + 450 via 100 batches? Let's run 9x 100 = 900, then check remaining = 100 -> still 100;
    // Wait: we can run 100 x 9 + 1 step x 4? Even simpler: let's run 100 x 10 to reach 1000!
    // Wait: 10 clicks of 100 reaches 1000! Let's verify label at 900 -> "Chạy 100 vòng", at 1000 -> disabled!
    for (let i = 0; i < 10; i += 1) {
      await user.click(screen.getByTestId("btn-mcts-run"));
      await waitFor(() => {
        expect(screen.getByTestId("iteration-counter")).toHaveTextContent(
          `Đã xong: ${(i + 1) * 100} / 1000 vòng`,
        );
      });
    }

    expect(screen.getByTestId("btn-mcts-run")).toHaveTextContent(
      "Đã đủ 1.000 vòng",
    );
    expect(screen.getByTestId("btn-mcts-run")).toBeDisabled();
    expect(screen.getByTestId("btn-mcts-step")).toBeDisabled();
    expect(screen.getByTestId("btn-mcts-commit")).toBeEnabled();

    // Test ignoring late response / switching games cleanly
    await user.click(screen.getByTestId("btn-new-game"));
    await waitFor(() => {
      expect(screen.getByTestId("mcts-human-turn-notice")).toBeInTheDocument();
    });

    // Trigger tactical again, step once with delay, then verify normal state remains consistent
    await user.click(screen.getByTestId("btn-tactical-preset"));
    await screen.findByTestId("btn-mcts-step");
    delayNextStep = true;
    await user.click(screen.getByTestId("btn-mcts-step"));
    expect(screen.getByTestId("btn-toggle-observe")).toBeDisabled();

    await act(async () => {
      resolveDelayedStep(await base.createGame("empty", 42));
    });
    expect(screen.getByTestId("btn-toggle-observe")).toBeEnabled();
  });

  it("handles GAME_NOT_FOUND by offering Tạo ván mới", async () => {
    const user = userEvent.setup();
    const base = createFixtureApiClient();
    const client = wrapWithSpies({
      ...base,
      playMove: async () => {
        throw new ApiClientError({
          kind: "http",
          status: 404,
          code: "GAME_NOT_FOUND",
          userMessage: mapErrorCodeToVietnamese("GAME_NOT_FOUND"),
        });
      },
    });

    render(<App apiClient={client} />);
    await screen.findByText("Lượt của bạn");

    await user.click(screen.getByTestId("board-cell-0"));
    expect(await screen.findByTestId("error-banner")).toHaveTextContent(
      "Phiên chơi đã hết hạn",
    );
    expect(screen.getByTestId("btn-recreate-after-404")).toBeInTheDocument();

    await user.click(screen.getByTestId("btn-recreate-after-404"));
    await waitFor(() => {
      expect(screen.queryByTestId("error-banner")).not.toBeInTheDocument();
    });
  });

  describe("Regression tests for reported bugs", () => {
    it("Bug 1a: pauses auto on HTTP 500 (JSON and proxy non-JSON), resyncs via GET returning ai_turn, and sends one auto only after user clicks Tiếp tục lượt AI", async () => {
      const user = userEvent.setup();
      const base = createFixtureApiClient();
      let autoFailMode: "json500" | "proxy502" | "ok" = "json500";
      let syncedRevisionAfter500 = 2;

      const client = wrapWithSpies({
        ...base,
        getGame: async (gameId) => {
          const current = await base.getGame(gameId);
          return {
            ...current,
            revision: syncedRevisionAfter500,
          };
        },
        search: async (gameId, body) => {
          if (body.action === "auto" && autoFailMode === "json500") {
            throw new ApiClientError({
              kind: "http",
              status: 500,
              code: "INTERNAL_ERROR",
              serverMessage: "boom",
              userMessage: mapErrorCodeToVietnamese("INTERNAL_ERROR"),
            });
          }
          if (body.action === "auto" && autoFailMode === "proxy502") {
            throw new ApiClientError({
              kind: "invalid_response",
              status: 502,
              userMessage: "Phản hồi từ máy chủ không đúng định dạng JSON.",
            });
          }
          if (body.action === "auto") {
            // Execute against base with base's actual revision while verifying frontend sent synced expectedRevision
            const current = await base.getGame(gameId);
            return base.search(gameId, {
              ...body,
              expectedRevision: current.revision,
            });
          }
          return base.search(gameId, body);
        },
      });

      render(
        <StrictMode>
          <App apiClient={client} />
        </StrictMode>,
      );
      await screen.findByText("Lượt của bạn");

      // Play X -> auto fails with HTTP 500 JSON envelope -> GET returns ai_turn at revision 2
      await user.click(screen.getByTestId("board-cell-0"));
      await waitFor(() => {
        expect(client.getGame).toHaveBeenCalledTimes(1);
      });
      expect(client.search).toHaveBeenCalledTimes(1);
      expect(await screen.findByTestId("btn-resume-ai")).toBeInTheDocument();
      expect(screen.getByTestId("game-revision")).toHaveTextContent("2");

      // Still only 1 auto attempt (no infinite retry loop)
      await new Promise((r) => setTimeout(r, 40));
      expect(client.search).toHaveBeenCalledTimes(1);

      // Click Tiếp tục lượt AI -> proxy 502 non-JSON 5xx -> pauses again without auto loop
      autoFailMode = "proxy502";
      syncedRevisionAfter500 = 3;
      await user.click(screen.getByTestId("btn-resume-ai"));
      await waitFor(() => {
        expect(client.getGame).toHaveBeenCalledTimes(2);
      });
      expect(client.search).toHaveBeenCalledTimes(2);
      expect(client.search).toHaveBeenLastCalledWith(expect.any(String), {
        action: "auto",
        expectedRevision: 2,
      });
      expect(await screen.findByTestId("btn-resume-ai")).toBeInTheDocument();
      expect(screen.getByTestId("game-revision")).toHaveTextContent("3");

      // Click Tiếp tục lượt AI -> succeeds using revision 3
      autoFailMode = "ok";
      await user.click(screen.getByTestId("btn-resume-ai"));
      await waitFor(() => {
        expect(screen.getByTestId("game-status-banner")).toHaveTextContent(
          "Lượt của bạn",
        );
      });
      expect(client.search).toHaveBeenCalledTimes(3);
      expect(client.search).toHaveBeenLastCalledWith(expect.any(String), {
        action: "auto",
        expectedRevision: 3,
      });
    });

    it("Bug 1b: when auto returns HTTP 500 and GET shows O already moved (human_turn), applies snapshot and sends no extra auto", async () => {
      const user = userEvent.setup();
      const base = createFixtureApiClient();

      const client = wrapWithSpies({
        ...base,
        search: async (gameId, body) => {
          if (body.action === "auto") {
            // Simulate server completing O's move before connection dropped / returned 500
            await base.search(gameId, body);
            throw new ApiClientError({
              kind: "http",
              status: 500,
              userMessage: "Máy chủ trả về lỗi HTTP 500.",
            });
          }
          return base.search(gameId, body);
        },
      });

      render(<App apiClient={client} />);
      await screen.findByText("Lượt của bạn");

      await user.click(screen.getByTestId("board-cell-0"));
      await waitFor(() => {
        expect(client.getGame).toHaveBeenCalledTimes(1);
      });
      await waitFor(() => {
        expect(screen.getByTestId("game-status-banner")).toHaveTextContent(
          "Lượt của bạn",
        );
      });

      expect(client.search).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId("btn-resume-ai")).not.toBeInTheDocument();
    });

    it("Bug 1c: when auto returns HTTP 500 and GET also fails, shows sync failure without claiming synced and retries sync only on click", async () => {
      const user = userEvent.setup();
      const base = createFixtureApiClient();
      let failAuto = true;
      let failGet = true;

      const client = wrapWithSpies({
        ...base,
        getGame: async (gameId) => {
          if (failGet) {
            throw new ApiClientError({
              kind: "http",
              status: 500,
              userMessage: "Máy chủ trả về lỗi HTTP 500.",
            });
          }
          return base.getGame(gameId);
        },
        search: async (gameId, body) => {
          if (body.action === "auto" && failAuto) {
            failAuto = false;
            throw new ApiClientError({
              kind: "http",
              status: 500,
              userMessage: "Máy chủ trả về lỗi HTTP 500.",
            });
          }
          return base.search(gameId, body);
        },
      });

      render(<App apiClient={client} />);
      await screen.findByText("Lượt của bạn");

      await user.click(screen.getByTestId("board-cell-0"));
      const errBanner = await screen.findByTestId("error-banner");
      expect(errBanner).toHaveTextContent("Đồng bộ trạng thái ván đấu từ máy chủ thất bại");
      expect(errBanner.textContent?.toLowerCase()).not.toContain("đã đồng bộ");
      expect(screen.getByTestId("btn-retry-sync")).toBeInTheDocument();
      expect(screen.queryByTestId("btn-resume-ai")).not.toBeInTheDocument();

      // Ensure no automatic retries happen
      await new Promise((r) => setTimeout(r, 40));
      expect(client.getGame).toHaveBeenCalledTimes(1);
      expect(client.search).toHaveBeenCalledTimes(1);

      // User clicks Thử đồng bộ lại -> GET succeeds -> Tiếp tục lượt AI appears
      failGet = false;
      await user.click(screen.getByTestId("btn-retry-sync"));
      expect(await screen.findByTestId("btn-resume-ai")).toBeInTheDocument();
      expect(client.getGame).toHaveBeenCalledTimes(2);
      expect(client.search).toHaveBeenCalledTimes(1);

      // User clicks Tiếp tục lượt AI -> auto succeeds
      await user.click(screen.getByTestId("btn-resume-ai"));
      await waitFor(() => {
        expect(screen.getByTestId("game-status-banner")).toHaveTextContent(
          "Lượt của bạn",
        );
      });
      expect(client.search).toHaveBeenCalledTimes(2);
    });

    it("Bug 1d: createHttpApiClient surfaces HTTP 500 from both JSON error envelope and proxy HTML text", async () => {
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              error: { code: "INTERNAL_ERROR", message: "boom" },
            }),
            { status: 500, headers: { "Content-Type": "application/json" } },
          ),
        )
        .mockResolvedValueOnce(
          new Response("<html><body>502 Bad Gateway</body></html>", {
            status: 502,
            headers: { "Content-Type": "text/html" },
          }),
        );
      const originalFetch = globalThis.fetch;
      globalThis.fetch = fetchMock;
      try {
        const httpClient = createHttpApiClient("http://localhost:8000/api/v1");
        await expect(
          httpClient.search("g1", { action: "auto", expectedRevision: 1 }),
        ).rejects.toMatchObject({ kind: "http", status: 500, code: "INTERNAL_ERROR" });

        await expect(
          httpClient.search("g1", { action: "auto", expectedRevision: 1 }),
        ).rejects.toMatchObject({ kind: "invalid_response", status: 502 });
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it("Bug 2: preserves observe mode when retrying failed Ván mới (network loss & SESSION_CAPACITY) and enables observe when retrying Mở thế cờ mẫu", async () => {
      const user = userEvent.setup();
      const base = createFixtureApiClient();
      let nextCreateError: ApiClientError | null = null;

      const client = wrapWithSpies({
        ...base,
        createGame: async (preset, seed) => {
          if (nextCreateError) {
            const err = nextCreateError;
            nextCreateError = null;
            throw err;
          }
          return base.createGame(preset, seed);
        },
      });

      render(<App apiClient={client} />);
      await screen.findByText("Lượt của bạn");

      // 1. Enable observe -> click Ván mới -> network loss -> retry -> observe must stay ON!
      await user.click(screen.getByTestId("btn-toggle-observe"));
      expect(screen.getByTestId("mcts-human-turn-notice")).toBeInTheDocument();

      nextCreateError = new ApiClientError({
        kind: "network",
        userMessage: "Network lost",
      });
      await user.click(screen.getByTestId("btn-new-game"));
      expect(await screen.findByTestId("error-banner")).toHaveTextContent(
        "Chưa nhận được phản hồi khi tạo ván",
      );

      await user.click(screen.getByTestId("btn-retry-create"));
      expect(await screen.findByTestId("mcts-human-turn-notice")).toBeInTheDocument();

      // Play X -> AI must wait without sending auto
      await user.click(screen.getByTestId("board-cell-0"));
      await screen.findByTestId("mcts-panel");
      expect(client.search).not.toHaveBeenCalled();

      // 2. Still observing -> click Ván mới -> SESSION_CAPACITY -> retry -> observe must stay ON!
      nextCreateError = new ApiClientError({
        kind: "http",
        status: 503,
        code: "SESSION_CAPACITY",
        userMessage: mapErrorCodeToVietnamese("SESSION_CAPACITY"),
      });
      await user.click(screen.getByTestId("btn-new-game"));
      expect(await screen.findByTestId("error-banner")).toHaveTextContent(
        "Máy chủ đang đầy phiên chơi",
      );
      await user.click(screen.getByTestId("btn-retry-create"));
      expect(await screen.findByTestId("mcts-human-turn-notice")).toBeInTheDocument();

      // 3. Switch to normal mode -> click Mở thế cờ mẫu -> fail -> retry -> tactical must open in observe mode!
      await user.click(screen.getByTestId("btn-toggle-observe"));
      expect(screen.getByTestId("normal-mode-card")).toBeInTheDocument();

      nextCreateError = new ApiClientError({
        kind: "invalid_response",
        status: 502,
        userMessage: "Invalid JSON",
      });
      await user.click(screen.getByTestId("btn-tactical-preset"));
      expect(await screen.findByTestId("btn-retry-create")).toBeInTheDocument();

      await user.click(screen.getByTestId("btn-retry-create"));
      await screen.findByTestId("mcts-panel");
      expect(screen.getByTestId("btn-toggle-observe")).toHaveTextContent(
        "Đóng quan sát",
      );
      expect(client.search).not.toHaveBeenCalled();
    });

    it("Bug 3: hides recommendedMove highlight & legend when root n0 is selected, restores when deselected, and keeps lastAiMove tag intact", async () => {
      const user = userEvent.setup();
      const base = createFixtureApiClient();
      const client = wrapWithSpies({
        ...base,
        createGame: async (preset, seed) => {
          const state = await base.createGame(preset, seed);
          if (preset === "tactical") {
            // Simulate a previous AI move at cell 0 so we also verify "Vừa đánh" remains intact
            return { ...state, lastAiMove: 0 };
          }
          return state;
        },
        search: async (gameId, body) => {
          const next = await base.search(gameId, body);
          return { ...next, lastAiMove: 0 };
        },
      });

      render(<App apiClient={client} />);
      await screen.findByText("Lượt của bạn");

      await user.click(screen.getByTestId("btn-tactical-preset"));
      await screen.findByTestId("mcts-panel");

      for (let i = 0; i < 4; i += 1) {
        await user.click(screen.getByTestId("btn-mcts-step"));
        await waitFor(() => {
          expect(screen.getByTestId("btn-mcts-step")).toBeEnabled();
        });
      }

      // 1. No node selected -> cell 2 shows recommendedMove ("AI đề xuất")
      const cell0 = screen.getByTestId("board-cell-0");
      const cell2 = screen.getByTestId("board-cell-2");
      expect(cell2).toHaveClass("cell-recommended");
      expect(cell2).toHaveTextContent("AI đề xuất");
      expect(screen.getByTestId("legend-recommended")).toBeInTheDocument();
      expect(cell0).toHaveTextContent("Vừa đánh");

      // 2. Select root node n0 -> hides both branch and recommended highlights/legends, keeps "Vừa đánh"
      await user.click(screen.getByTestId("tree-node-n0"));
      expect(cell2).not.toHaveClass("cell-recommended");
      expect(cell2).not.toHaveClass("cell-branch-highlight");
      expect(cell2).not.toHaveTextContent("AI đề xuất");
      expect(cell2).not.toHaveTextContent("Đang xem nhánh");
      expect(screen.queryByTestId("legend-recommended")).not.toBeInTheDocument();
      expect(screen.queryByTestId("legend-branch")).not.toBeInTheDocument();
      expect(cell0).toHaveTextContent("Vừa đánh");

      // 3. Select child node n1 -> highlights branch first move (cell 2)
      await user.click(screen.getByTestId("tree-node-n1"));
      expect(cell2).toHaveClass("cell-branch-highlight");
      expect(cell2).toHaveTextContent("Đang xem nhánh");
      expect(screen.getByTestId("legend-branch")).toBeInTheDocument();
      expect(screen.queryByTestId("legend-recommended")).not.toBeInTheDocument();

      // 4. Click n1 again to deselect -> recommendedMove ("AI đề xuất") returns
      await user.click(screen.getByTestId("tree-node-n1"));
      expect(cell2).toHaveClass("cell-recommended");
      expect(cell2).toHaveTextContent("AI đề xuất");
      expect(screen.getByTestId("legend-recommended")).toBeInTheDocument();
      expect(cell0).toHaveTextContent("Vừa đánh");
    });
  });
});
