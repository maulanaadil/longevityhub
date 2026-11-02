import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({
  accessToken: "old-token" as string | null,
  refreshToken: "refresh-1" as string | null,
  setTokens: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("@/lib/session", () => ({ useSession: { getState: () => session } }));
vi.mock("expo-constants", () => ({ default: { expoConfig: null } }));
vi.mock("expo-crypto", () => ({ randomUUID: () => "idempotency-1" }));

import { ApiError, http } from "../src/config/http";

type Reply = { status: number; data?: unknown } | "network-down";
const calls: InternalAxiosRequestConfig[] = [];

const serve = (reply: (config: InternalAxiosRequestConfig) => Reply) => {
  http.defaults.adapter = async (config) => {
    calls.push(config);
    const r = reply(config);
    if (r === "network-down") throw new AxiosError("Network Error", "ERR_NETWORK", config);
    const response = { status: r.status, data: r.data, headers: {}, config, statusText: "" } as AxiosResponse;
    if (r.status >= 400) throw new AxiosError("failed", "ERR_BAD_RESPONSE", config, null, response);
    return response;
  };
};

const tokens = { accessToken: "new-token", refreshToken: "refresh-2" };

beforeEach(() => {
  calls.length = 0;
  session.accessToken = "old-token";
  session.refreshToken = "refresh-1";
  session.setTokens.mockReset().mockImplementation(async (t: typeof tokens) => {
    session.accessToken = t.accessToken;
  });
  session.signOut.mockReset().mockResolvedValue(undefined);
});

describe("http config", () => {
  it("sends the session token, and an idempotency key on writes only", async () => {
    serve(() => ({ status: 200, data: {} }));
    await http.get("/v1/me/registration");
    await http.post("/v1/me/agreements", {});
    await http.get("/v1/hubs", { anonymous: true });

    expect(calls[0]!.headers.Authorization).toBe("Bearer old-token");
    expect(calls[0]!.headers["Idempotency-Key"]).toBeUndefined();
    expect(calls[1]!.headers["Idempotency-Key"]).toBe("idempotency-1");
    expect(calls[2]!.headers.Authorization).toBeUndefined();
  });

  it("refreshes an expired session once and retries with the new token", async () => {
    serve((c) =>
      c.url === "/v1/auth/refresh"
        ? { status: 200, data: tokens }
        : c.headers.Authorization === "Bearer new-token"
          ? { status: 200, data: { ok: true } }
          : { status: 401, data: { code: "UNAUTHENTICATED" } },
    );
    const res = await http.get("/v1/me/registration");

    expect(res.data).toEqual({ ok: true });
    expect(calls.map((c) => c.url)).toEqual(["/v1/me/registration", "/v1/auth/refresh", "/v1/me/registration"]);
    expect(calls[1]!.headers.Authorization).toBeUndefined();
    expect(session.setTokens).toHaveBeenCalledWith(tokens);
  });

  it("signs out when the refresh fails, and surfaces the 401", async () => {
    serve(() => ({ status: 401, data: { code: "UNAUTHENTICATED", title: "Sesi berakhir" } }));
    const error = await http.get("/v1/me/registration").catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 401, code: "UNAUTHENTICATED" });
    expect(session.signOut).toHaveBeenCalledOnce();
  });

  it("never refreshes a call made with an explicit token", async () => {
    serve(() => ({ status: 401, data: { code: "UNAUTHENTICATED" } }));
    await http.post("/v1/me/registration", {}, { accessToken: "sign-up-token" }).catch(() => undefined);

    expect(calls).toHaveLength(1);
    expect(calls[0]!.headers.Authorization).toBe("Bearer sign-up-token");
  });

  it("turns problem+json into an ApiError with the server's detail and field errors", async () => {
    const problem = {
      code: "SLOT_UNAVAILABLE",
      title: "Jam ini sudah terisi. Pilih jam lain.",
      detail: "Jam 09:00 sudah terisi.",
      errors: [{ path: "time", message: "Pilih jam lain" }],
    };
    serve(() => ({ status: 409, data: problem }));
    const error = await http.put("/v1/me/screening/visit", {}).catch((e: unknown) => e);

    expect(error).toMatchObject({ status: 409, code: "SLOT_UNAVAILABLE", message: "Jam 09:00 sudah terisi." });
    expect((error as ApiError).fieldErrors).toEqual(problem.errors);
  });

  it("reports a network failure in Bahasa Indonesia", async () => {
    serve(() => "network-down");
    await expect(http.get("/v1/packages")).rejects.toMatchObject({
      status: 0,
      code: "NETWORK_ERROR",
      message: "Tidak dapat terhubung ke server. Periksa koneksi Anda.",
    });
  });
});
