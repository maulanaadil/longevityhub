import { ERROR_TITLES, type ErrorCode, type Problem, type TokenResponse } from "@repo/contracts";
import Constants from "expo-constants";
import * as Crypto from "expo-crypto";

import { useSession } from "@/lib/session";

const devHostUrl = () => {
  const host = Constants.expoConfig?.hostUri?.split(":")[0];
  return host ? `http://${host}:8080` : undefined;
};

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? devHostUrl() ?? "http://localhost:8080";

export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode | "NETWORK_ERROR";
  readonly problem?: Problem;

  constructor(status: number, code: ErrorCode | "NETWORK_ERROR", message: string, problem?: Problem) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.problem = problem;
  }

  get fieldErrors() {
    return this.problem?.errors ?? [];
  }
}

type Init = { method?: string; body?: unknown; auth?: boolean; idempotent?: boolean; accessToken?: string };

let refreshing: Promise<boolean> | null = null;

/** One refresh at a time; every 401 waits on the same rotation. */
const refreshSession = () => {
  refreshing ??= (async () => {
    const { refreshToken, setTokens, signOut } = useSession.getState();
    if (!refreshToken) return false;
    try {
      const tokens = await request<TokenResponse>("/v1/auth/refresh", {
        method: "POST",
        body: { refreshToken },
        auth: false,
      });
      await setTokens(tokens);
      return true;
    } catch {
      await signOut();
      return false;
    }
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
};

const parse = async (res: Response) => {
  const text = await res.text();
  return text ? (JSON.parse(text) as unknown) : undefined;
};

async function request<T>(path: string, init: Init = {}, retried = false): Promise<T> {
  const method = init.method ?? (init.body === undefined ? "GET" : "POST");
  const headers: Record<string, string> = { accept: "application/json" };
  if (init.body !== undefined) headers["content-type"] = "application/json";
  if (init.auth !== false) {
    const token = init.accessToken ?? useSession.getState().accessToken;
    if (token) headers.authorization = `Bearer ${token}`;
  }
  if (init.idempotent ?? method !== "GET") headers["idempotency-key"] = Crypto.randomUUID();

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Tidak dapat terhubung ke server. Periksa koneksi Anda.");
  }

  if (res.status === 401 && init.auth !== false && !init.accessToken && !retried && (await refreshSession())) {
    return request<T>(path, init, true);
  }

  const body = await parse(res);
  if (!res.ok) {
    const problem = body as Problem | undefined;
    const code = problem?.code ?? "INTERNAL_ERROR";
    throw new ApiError(res.status, code, problem?.detail ?? problem?.title ?? ERROR_TITLES[code] ?? "Terjadi kesalahan", problem);
  }
  return body as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown, opts: Omit<Init, "body" | "method"> = {}) =>
    request<T>(path, { ...opts, method: "POST", body: body ?? {} }),
  put: <T>(path: string, body: unknown, opts: Omit<Init, "body" | "method"> = {}) =>
    request<T>(path, { ...opts, method: "PUT", body }),
  patch: <T>(path: string, body: unknown, opts: Omit<Init, "body" | "method"> = {}) =>
    request<T>(path, { ...opts, method: "PATCH", body }),
  del: <T>(path: string, body?: unknown, opts: Omit<Init, "body" | "method"> = {}) =>
    request<T>(path, { ...opts, method: "DELETE", body }),
  public: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: body === undefined ? "GET" : "POST", body, auth: false }),
};

/** Local fake-gcs URLs say `localhost`; on a physical device that host is the dev machine. */
export const reachableUploadUrl = (url: string) => {
  const apiHost = new URL(API_URL).hostname;
  return url.replace("//localhost:", `//${apiHost}:`);
};
