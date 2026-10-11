import { createHash } from "node:crypto";
import { and, eq, lt } from "drizzle-orm";
import type { Context, MiddlewareHandler } from "hono";
import type { AppEnv } from "./context";
import { idempotencyKeys, type Db } from "./db";
import { AppError } from "./errors";

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** Responses that must not be replayed: the client may legitimately retry them. */
const NOT_STORED = (status: number) =>
  status >= 500 || status === 401 || status === 429;

/**
 * `Idempotency-Key` support (X-R07): the first response for (key, user, path) is stored
 * for 24 h and replayed on retries. A different body with the same key is rejected.
 */
export const idempotency =
  (db: Db, opts: { required?: boolean } = {}): MiddlewareHandler<AppEnv> =>
  async (c, next) => {
    if (c.req.method === "GET" || c.req.method === "HEAD") return next();
    const key = c.req.header("idempotency-key");
    if (!key) {
      if (opts.required) throw new AppError("IDEMPOTENCY_KEY_REQUIRED");
      return next();
    }
    if (key.length > 200)
      throw new AppError("VALIDATION_FAILED", {
        detail: "Idempotency-Key terlalu panjang",
      });

    const scope =
      c.get("principal")?.userId ?? c.get("internalCaller") ?? "anonymous";
    const route = `${c.req.method} ${c.req.path}`;
    const body = await c.req.raw.clone().text();
    const requestHash = sha256(body);
    const where = and(
      eq(idempotencyKeys.key, key),
      eq(idempotencyKeys.scope, scope),
      eq(idempotencyKeys.route, route),
    );

    const inserted = await db
      .insert(idempotencyKeys)
      .values({ key, scope, route, requestHash })
      .onConflictDoNothing()
      .returning({ key: idempotencyKeys.key });

    if (inserted.length === 0) {
      const [existing] = await db.select().from(idempotencyKeys).where(where);
      if (!existing) throw new AppError("IDEMPOTENCY_IN_PROGRESS");
      if (existing.requestHash !== requestHash)
        throw new AppError("IDEMPOTENCY_KEY_REUSED");
      if (existing.statusCode == null)
        throw new AppError("IDEMPOTENCY_IN_PROGRESS");
      return new Response(existing.responseBody, {
        status: existing.statusCode,
        headers: {
          ...(existing.responseHeaders ?? {}),
          "idempotent-replayed": "true",
        },
      });
    }

    await next();

    const res = c.res;
    if (NOT_STORED(res.status)) {
      await db.delete(idempotencyKeys).where(where);
      return;
    }
    const headers: Record<string, string> = {};
    for (const h of ["content-type", "etag", "location"]) {
      const v = res.headers.get(h);
      if (v) headers[h] = v;
    }
    await db
      .update(idempotencyKeys)
      .set({
        statusCode: res.status,
        responseBody: await res.clone().text(),
        responseHeaders: headers,
      })
      .where(where);
  };

export const purgeIdempotencyKeys = (db: Db, olderThanHours = 24) =>
  db
    .delete(idempotencyKeys)
    .where(
      lt(
        idempotencyKeys.createdAt,
        new Date(Date.now() - olderThanHours * 3600_000),
      ),
    );

export const parseIfMatch = (c: Context): number | undefined => {
  const raw = c.req.header("if-match");
  if (!raw) return undefined;
  const m = raw.match(/^(?:W\/)?"?(\d+)"?$/);
  if (!m)
    throw new AppError("VALIDATION_FAILED", {
      detail: "Header If-Match tidak valid",
    });
  return Number(m[1]);
};

export const requireIfMatch = (c: Context): number => {
  const v = parseIfMatch(c);
  if (v === undefined) throw new AppError("PRECONDITION_REQUIRED");
  return v;
};

export const assertVersion = (
  current: number,
  expected: number | undefined,
) => {
  if (expected !== undefined && current !== expected) {
    throw new AppError("VERSION_CONFLICT", {
      extra: { currentVersion: current },
    });
  }
};

export const setEtag = (c: Context, version: number) =>
  c.header("ETag", `"${version}"`);
