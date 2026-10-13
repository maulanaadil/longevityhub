import { ERROR_TITLES, type ErrorCode, type Problem } from "@repo/contracts";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { ACCESS_COOKIE } from "@/lib/session";

export const GATEWAY_URL = process.env.GATEWAY_URL ?? "http://localhost:8080";

export class GatewayError extends Error {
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

type Init = { method?: string; body?: unknown; token?: string | null };

/** Server-side call to the public gateway; forwards the browser's IP so per-client rate limits still apply. */
export async function gateway<T>(path: string, init: Init = {}): Promise<T> {
  const forwardedFor = (await headers()).get("x-forwarded-for");
  const method = init.method ?? (init.body === undefined ? "GET" : "POST");
  let res: Response;
  try {
    res = await fetch(`${GATEWAY_URL}${path}`, {
      method,
      cache: "no-store",
      headers: {
        accept: "application/json",
        ...(init.body !== undefined
          ? { "content-type": "application/json" }
          : {}),
        ...(init.token ? { authorization: `Bearer ${init.token}` } : {}),
        ...(method !== "GET" ? { "idempotency-key": crypto.randomUUID() } : {}),
        ...(forwardedFor ? { "x-forwarded-for": forwardedFor } : {}),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new GatewayError(
      0,
      "NETWORK_ERROR",
      "Tidak dapat terhubung ke server.",
    );
  }
  const text = await res.text();
  const body = text ? (JSON.parse(text) as unknown) : undefined;
  if (!res.ok) {
    const problem = body as Problem | undefined;
    const code = problem?.code ?? "INTERNAL_ERROR";
    throw new GatewayError(
      res.status,
      code,
      problem?.detail ?? ERROR_TITLES[code] ?? "Terjadi kesalahan",
      problem,
    );
  }
  return body as T;
}

/** Authenticated call for pages and actions; an expired session goes back to the sign-in page. */
export async function staffApi<T>(
  path: string,
  init: Omit<Init, "token"> = {},
): Promise<T> {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!token) redirect("/login");
  try {
    return await gateway<T>(path, { ...init, token });
  } catch (error) {
    if (error instanceof GatewayError && error.status === 401)
      redirect("/login");
    throw error;
  }
}
