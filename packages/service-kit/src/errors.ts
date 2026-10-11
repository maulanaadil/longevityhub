import { ERROR_TITLES, type ErrorCode, type Problem } from "@repo/contracts";
import { z } from "zod";

z.config(z.locales.id());

const STATUS_BY_CODE: Partial<Record<ErrorCode, number>> = {
  VALIDATION_FAILED: 400,
  IDEMPOTENCY_KEY_REQUIRED: 400,
  UNAUTHENTICATED: 401,
  INVALID_CREDENTIALS: 401,
  INVALID_REFRESH_TOKEN: 401,
  MFA_REQUIRED: 401,
  INVALID_MFA_CODE: 401,
  FORBIDDEN: 403,
  MFA_ENROLLMENT_REQUIRED: 403,
  ROLE_GRANT_FORBIDDEN: 403,
  SELF_APPROVAL_FORBIDDEN: 403,
  ACCOUNT_DISABLED: 403,
  NOT_FOUND: 404,
  HUB_NOT_FOUND: 404,
  REGISTRATION_NOT_FOUND: 404,
  DOCUMENT_NOT_FOUND: 404,
  CONFLICT: 409,
  PHONE_ALREADY_REGISTERED: 409,
  EMAIL_ALREADY_REGISTERED: 409,
  HUB_CODE_TAKEN: 409,
  IDEMPOTENCY_IN_PROGRESS: 409,
  REGISTRATION_LOCKED: 409,
  SECTION_NOT_EDITABLE: 409,
  INVALID_STATUS_TRANSITION: 409,
  REVIEW_NOT_CLAIMED: 409,
  DUPLICATE_ALREADY_RESOLVED: 409,
  CORRECTION_ALREADY_DECIDED: 409,
  MFA_ALREADY_ENABLED: 409,
  CONSENT_NOT_WITHDRAWABLE: 409,
  REQUIREMENTS_NOT_MET: 422,
  IDEMPOTENCY_KEY_REUSED: 422,
  INVALID_PHONE: 422,
  WEAK_PASSWORD: 422,
  INVITATION_INVALID: 422,
  CONSENT_TEXT_NOT_ACTIVE: 422,
  VERSION_CONFLICT: 412,
  PRECONDITION_REQUIRED: 428,
  ACCOUNT_LOCKED: 423,
  RATE_LIMITED: 429,
  UPSTREAM_UNAVAILABLE: 503,
  INTERNAL_ERROR: 500,
};

export const statusForCode = (code: ErrorCode): number =>
  STATUS_BY_CODE[code] ?? 400;

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly detail?: string;
  readonly extra?: Record<string, unknown>;
  readonly fieldErrors?: { path: string; message: string }[];

  constructor(
    code: ErrorCode,
    opts: {
      detail?: string;
      status?: number;
      extra?: Record<string, unknown>;
      fieldErrors?: { path: string; message: string }[];
    } = {},
  ) {
    super(opts.detail ?? ERROR_TITLES[code]);
    this.name = "AppError";
    this.code = code;
    this.status = opts.status ?? statusForCode(code);
    this.detail = opts.detail;
    this.extra = opts.extra;
    this.fieldErrors = opts.fieldErrors;
  }

  toProblem(traceId?: string): Problem {
    return {
      type: `https://errors.longevityhub.id/${this.code.toLowerCase().replaceAll("_", "-")}`,
      title: ERROR_TITLES[this.code],
      status: this.status,
      code: this.code,
      ...(this.detail ? { detail: this.detail } : {}),
      ...(traceId ? { traceId } : {}),
      ...(this.fieldErrors ? { errors: this.fieldErrors } : {}),
      ...(this.extra ? { extra: this.extra } : {}),
    };
  }
}

export const zodToAppError = (error: z.ZodError): AppError =>
  new AppError("VALIDATION_FAILED", {
    fieldErrors: error.issues.map((issue) => ({
      path: issue.path.join(".") || "(root)",
      message: issue.message,
    })),
  });

export const notFound = (code: ErrorCode = "NOT_FOUND", detail?: string) =>
  new AppError(code, { detail });
export const forbidden = (detail?: string) =>
  new AppError("FORBIDDEN", { detail });
