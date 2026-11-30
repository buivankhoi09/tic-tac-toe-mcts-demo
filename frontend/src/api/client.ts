import type {
  ApiErrorEnvelope,
  ComparisonResponse,
  GameState,
  Preset,
  SearchRequestBody,
} from "../types/mcts";
import { ApiClientError, mapErrorCodeToVietnamese } from "./errors";

export const DEFAULT_API_BASE_URL = "http://localhost:8000/api/v1";

export function resolveApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL;
  const base =
    typeof configured === "string" && configured.trim().length > 0
      ? configured.trim()
      : DEFAULT_API_BASE_URL;
  return base.replace(/\/+$/, "");
}

export interface MctsApiClient {
  health(): Promise<{ status: string }>;
  createGame(preset: Preset, seed?: number): Promise<GameState>;
  getGame(gameId: string): Promise<GameState>;
  playMove(gameId: string, index: number, expectedRevision: number): Promise<GameState>;
  search(gameId: string, body: SearchRequestBody): Promise<GameState>;
  getTacticalComparison(): Promise<ComparisonResponse>;
}

function isErrorEnvelope(payload: unknown): payload is ApiErrorEnvelope {
  if (!payload || typeof payload !== "object") {
    return false;
  }
  const maybeError = (payload as Record<string, unknown>).error;
  if (!maybeError || typeof maybeError !== "object") {
    return false;
  }
  const errObj = maybeError as Record<string, unknown>;
  return typeof errObj.code === "string" && typeof errObj.message === "string";
}

export function createHttpApiClient(baseUrl = resolveApiBaseUrl()): MctsApiClient {
  async function request<T>(path: string, init?: RequestInit): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`${baseUrl}${path}`, {
        ...init,
        headers: {
          "Content-Type": "application/json",
          ...(init?.headers ?? {}),
        },
      });
    } catch {
      throw new ApiClientError({
        kind: "network",
        userMessage:
          "Không thể kết nối tới máy chủ backend. Hãy kiểm tra backend đang chạy và thử lại.",
      });
    }

    const rawText = await response.text();
    let parsed: unknown = null;
    if (rawText.length > 0) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        throw new ApiClientError({
          kind: "invalid_response",
          status: response.status,
          userMessage: "Phản hồi từ máy chủ không đúng định dạng JSON.",
        });
      }
    }

    if (!response.ok) {
      if (isErrorEnvelope(parsed)) {
        const { code, message } = parsed.error;
        if (code === "INVALID_REQUEST" && import.meta.env.DEV) {
          console.error("[MCTS API] INVALID_REQUEST:", message);
        }
        throw new ApiClientError({
          kind: "http",
          status: response.status,
          code,
          serverMessage: message,
          userMessage: mapErrorCodeToVietnamese(code),
        });
      }
      throw new ApiClientError({
        kind: "http",
        status: response.status,
        userMessage: `Máy chủ trả về lỗi HTTP ${response.status}.`,
      });
    }

    if (parsed === null) {
      throw new ApiClientError({
        kind: "invalid_response",
        status: response.status,
        userMessage: "Máy chủ trả về phản hồi rỗng.",
      });
    }

    return parsed as T;
  }

  return {
    health() {
      return request<{ status: string }>("/health", { method: "GET" });
    },
    createGame(preset: Preset, seed = 42) {
      return request<GameState>("/games", {
        method: "POST",
        body: JSON.stringify({ preset, seed }),
      });
    },
    getGame(gameId: string) {
      return request<GameState>(`/games/${encodeURIComponent(gameId)}`, {
        method: "GET",
      });
    },
    playMove(gameId: string, index: number, expectedRevision: number) {
      return request<GameState>(`/games/${encodeURIComponent(gameId)}/moves`, {
        method: "POST",
        body: JSON.stringify({ index, expectedRevision }),
      });
    },
    search(gameId: string, body: SearchRequestBody) {
      return request<GameState>(`/games/${encodeURIComponent(gameId)}/search`, {
        method: "POST",
        body: JSON.stringify(body),
      });
    },
    getTacticalComparison() {
      return request<ComparisonResponse>("/presets/tactical/comparison", {
        method: "GET",
      });
    },
  };
}
