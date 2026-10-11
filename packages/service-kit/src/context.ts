import type { Role } from "@repo/contracts";
import type { Logger } from "./logger";

/** The authenticated end user, taken from a verified access token. */
export interface Principal {
  userId: string;
  roles: Role[];
  hubIds: string[];
  memberId: string | null;
  mfa: boolean;
  tokenVersion: number;
  /** Raw bearer token, forwarded on service-to-service calls. */
  token: string;
}

export interface AppVariables {
  requestId: string;
  logger: Logger;
  principal?: Principal;
  /** Name of the internal caller (service) after internal authentication. */
  internalCaller?: string;
}

export interface AppEnv {
  Variables: AppVariables;
}
