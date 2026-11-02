import { ERROR_TITLES, type ErrorCode, type Problem } from "@repo/contracts";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { ACCESS_COOKIE } from "@/lib/session";

export const GATEWAY_URL = process.env.GATEWAY_URL ?? "http://localhost:8080";

export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode | "NETWORK_ERROR";
  readonly problem?: Problem;

  constructor(
    status: number,
    code: ErrorCode | "NETWORK_ERROR",
    message: string,
    problem?: Problem,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.problem = problem;
  }
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
type Params = Record<string, string | number | boolean | null | undefined>;
type Options = { params?: Params; anonymous?: boolean };

const withQuery = (path: string, params: Params = {}) => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params))
    if (value !== undefined && value !== null) query.set(key, String(value));
  return query.size ? `${path}?${query}` : path;
};

/** Server-side call to the public gateway; forwards the browser's IP so per-client rate limits still apply. */
async function send<T>(
  method: Method,
  url: string,
  body: unknown,
  token: string | undefined,
): Promise<T> {
  const forwardedFor = (await headers()).get("x-forwarded-for");
  let res: Response;
  try {
    res = await fetch(`${GATEWAY_URL}${url}`, {
      method,
      cache: "no-store",
      headers: {
        accept: "application/json",
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(method !== "GET" ? { "idempotency-key": crypto.randomUUID() } : {}),
        ...(forwardedFor ? { "x-forwarded-for": forwardedFor } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Tidak dapat terhubung ke server.");
  }
  const text = await res.text();
  const json = text ? (JSON.parse(text) as unknown) : undefined;
  if (!res.ok) {
    const problem = json as Problem | undefined;
    const code = problem?.code ?? "INTERNAL_ERROR";
    throw new ApiError(
      res.status,
      code,
      problem?.detail ?? ERROR_TITLES[code] ?? "Terjadi kesalahan",
      problem,
    );
  }
  return json as T;
}

/** Calls as the signed-in staff member unless `anonymous`; an expired session goes back to the sign-in page. */
async function request<T>(
  method: Method,
  path: string,
  body: unknown,
  { params, anonymous }: Options = {},
): Promise<T> {
  const url = withQuery(path, params);
  if (anonymous) return send<T>(method, url, body, undefined);
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!token) redirect("/login");
  try {
    return await send<T>(method, url, body, token);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect("/login");
    throw error;
  }
}

export const http = {
  get: <T>(path: string, options?: Options) =>
    request<T>("GET", path, undefined, options),
  post: <T>(path: string, body: unknown, options?: Options) =>
    request<T>("POST", path, body, options),
  put: <T>(path: string, body: unknown, options?: Options) =>
    request<T>("PUT", path, body, options),
  patch: <T>(path: string, body: unknown, options?: Options) =>
    request<T>("PATCH", path, body, options),
  delete: <T>(path: string, options?: Options) =>
    request<T>("DELETE", path, undefined, options),
};
