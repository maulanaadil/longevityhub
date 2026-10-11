import { Problem } from "@repo/contracts";
import type { z } from "zod";

const problem = (description: string) => ({
  content: { "application/problem+json": { schema: Problem } },
  description,
});

/** Standard error responses to spread into a route's `responses`. */
export const errorResponses = {
  400: problem("Validation failed"),
  401: problem("Unauthenticated"),
  403: problem("Forbidden"),
  404: problem("Not found"),
  409: problem("Conflict"),
  412: problem("Version conflict"),
  422: problem("Business rule violated"),
} as const;

export const jsonContent = <T extends z.ZodType>(
  schema: T,
  description = "OK",
) => ({
  content: { "application/json": { schema } },
  description,
});

export const jsonBody = <T extends z.ZodType>(schema: T) => ({
  body: { content: { "application/json": { schema } }, required: true },
});

export const bearerSecurity = [{ bearer: [] }];

export const idempotencyHeader = {
  name: "Idempotency-Key",
  in: "header" as const,
  required: false,
  schema: { type: "string" as const },
};
