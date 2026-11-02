import { ERROR_TITLES, type ErrorCode, type Problem, type TokenResponse } from "@repo/contracts";
import { create, type AxiosError, type AxiosResponse } from "axios";
import Constants from "expo-constants";
import * as Crypto from "expo-crypto";

import { useSession } from "@/lib/session";

declare module "axios" {
  interface AxiosRequestConfig {
    anonymous?: boolean;
    accessToken?: string;
    retried?: boolean;
  }
}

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

export const http = create({ baseURL: API_URL, headers: { Accept: "application/json" } });

export const data = <T>(response: Promise<AxiosResponse<T>>) => response.then((r) => r.data);

let refreshing: Promise<boolean> | null = null;

/** Single-flight: identity-service revokes the whole token family when a rotated refresh token is reused. */
const refreshSession = () => {
  refreshing ??= (async () => {
    const { refreshToken, setTokens, signOut } = useSession.getState();
    if (!refreshToken) return false;
    try {
      await setTokens(await data(http.post<TokenResponse>("/v1/auth/refresh", { refreshToken }, { anonymous: true })));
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

const toApiError = (error: AxiosError<Problem>) => {
  if (!error.response)
    return new ApiError(0, "NETWORK_ERROR", "Tidak dapat terhubung ke server. Periksa koneksi Anda.");
  const problem = error.response.data || undefined;
  const code = problem?.code ?? "INTERNAL_ERROR";
  return new ApiError(
    error.response.status,
    code,
    problem?.detail ?? problem?.title ?? ERROR_TITLES[code] ?? "Terjadi kesalahan",
    problem,
  );
};

http.interceptors.request.use((config) => {
  const token = config.anonymous ? null : (config.accessToken ?? useSession.getState().accessToken);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  if (config.method !== "get") config.headers["Idempotency-Key"] = Crypto.randomUUID();
  return config;
});

http.interceptors.response.use(undefined, async (error: AxiosError<Problem>) => {
  const config = error.config;
  const expired = error.response?.status === 401 && config && !config.anonymous && !config.accessToken;
  if (expired && !config.retried && (await refreshSession())) return http({ ...config, retried: true });
  throw toApiError(error);
});
