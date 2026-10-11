import { randomUUID } from "node:crypto";
import { OpenAPIHono } from "@hono/zod-openapi";
import { Scalar } from "@scalar/hono-api-reference";
import { HTTPException } from "hono/http-exception";
import { secureHeaders } from "hono/secure-headers";
import { ZodError } from "zod";
import type { AppEnv } from "./context";
import { AppError, zodToAppError } from "./errors";
import type { Logger } from "./logger";

export interface CreateServiceOptions {
  name: string;
  version?: string;
  logger: Logger;
  /** Expose /openapi.json and /docs (default: off in production). */
  docs?: boolean;
  /** Readiness check (e.g. DB ping). */
  ready?: () => Promise<void>;
}

export const problemResponse = (err: AppError, requestId?: string) =>
  new Response(JSON.stringify(err.toProblem(requestId)), {
    status: err.status,
    headers: { "content-type": "application/problem+json" },
  });

export const toAppError = (err: unknown): AppError => {
  if (err instanceof AppError) return err;
  if (err instanceof ZodError) return zodToAppError(err);
  if (err instanceof HTTPException) {
    if (err.status === 401) return new AppError("UNAUTHENTICATED");
    if (err.status === 404) return new AppError("NOT_FOUND");
    return new AppError("VALIDATION_FAILED", {
      status: err.status,
      detail: err.message,
    });
  }
  return new AppError("INTERNAL_ERROR");
};

export type ServiceApp = OpenAPIHono<AppEnv>;

/** Creates a Hono app with request ids, logging, problem+json errors, health checks and OpenAPI docs. */
export const createService = (opts: CreateServiceOptions): ServiceApp => {
  const app = new OpenAPIHono<AppEnv>({
    defaultHook: (result) => {
      if (!result.success) throw zodToAppError(result.error);
    },
  });

  app.use("*", secureHeaders());
  app.use("*", async (c, next) => {
    const requestId = c.req.header("x-request-id") ?? randomUUID();
    const logger = opts.logger.child({ requestId });
    c.set("requestId", requestId);
    c.set("logger", logger);
    c.header("x-request-id", requestId);
    const start = performance.now();
    await next();
    if (c.req.path === "/healthz") return;
    logger.info(
      {
        method: c.req.method,
        path: c.req.path,
        status: c.res.status,
        latencyMs: Math.round(performance.now() - start),
        userId: c.get("principal")?.userId,
      },
      "request completed",
    );
  });

  app.onError((err, c) => {
    const appErr = toAppError(err);
    const logger = c.get("logger") ?? opts.logger;
    if (appErr.status >= 500) logger.error({ err }, "request failed");
    else logger.debug({ code: appErr.code }, "request rejected");
    return problemResponse(appErr, c.get("requestId"));
  });

  app.notFound((c) =>
    problemResponse(new AppError("NOT_FOUND"), c.get("requestId")),
  );

  app.get("/healthz", (c) => c.json({ status: "ok", service: opts.name }));
  app.get("/readyz", async (c) => {
    try {
      await opts.ready?.();
      return c.json({ status: "ready" });
    } catch (err) {
      c.get("logger").warn({ err }, "readiness failed");
      return c.json({ status: "not-ready" }, 503);
    }
  });

  if (opts.docs) {
    app.openAPIRegistry.registerComponent("securitySchemes", "bearer", {
      type: "http",
      scheme: "bearer",
      bearerFormat: "JWT",
    });
    app.doc31("/openapi.json", {
      openapi: "3.1.0",
      info: { title: opts.name, version: opts.version ?? "0.1.0" },
    });
    app.get("/docs", Scalar({ url: "/openapi.json", pageTitle: opts.name }));
  }

  return app;
};
