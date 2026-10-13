import type { MiddlewareHandler } from "hono";
import { AppError, problemResponse, type AppEnv } from "@repo/service-kit";

/** Fixed-window in-memory limiter (per instance). Good enough for Phase 1; move to Cloud Armor later. */
export const createRateLimiter = () => {
  const windows = new Map<string, { count: number; resetAt: number }>();
  const hit = (key: string, limit: number, windowMs: number) => {
    const now = Date.now();
    const w = windows.get(key);
    if (!w || w.resetAt <= now) {
      windows.set(key, { count: 1, resetAt: now + windowMs });
      if (windows.size > 50_000) {
        for (const [k, v] of windows) if (v.resetAt <= now) windows.delete(k);
      }
      return { ok: true, retryAfterSec: 0 };
    }
    w.count++;
    return {
      ok: w.count <= limit,
      retryAfterSec: Math.ceil((w.resetAt - now) / 1000),
    };
  };
  return { hit };
};

export const clientIp = (c: {
  req: { header: (n: string) => string | undefined };
}) =>
  c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ||
  c.req.header("x-real-ip") ||
  "unknown";

export const rateLimit =
  (
    limiter: ReturnType<typeof createRateLimiter>,
    opts: {
      name: string;
      limit: number;
      windowMs: number;
      key?: "ip" | "user";
    },
  ): MiddlewareHandler<AppEnv> =>
  async (c, next) => {
    const who =
      opts.key === "user"
        ? (c.get("principal")?.userId ?? clientIp(c))
        : clientIp(c);
    const r = limiter.hit(`${opts.name}:${who}`, opts.limit, opts.windowMs);
    if (!r.ok) {
      const res = problemResponse(
        new AppError("RATE_LIMITED"),
        c.get("requestId"),
      );
      res.headers.set("retry-after", String(r.retryAfterSec));
      return res;
    }
    await next();
  };
