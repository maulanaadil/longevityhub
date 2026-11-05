import type { ErrorCode, Problem } from "@repo/contracts";

/** Separate from `http.ts` so client components can catch it without pulling in `next/headers`. */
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
