import {
  createJwtVerifier,
  createLogger,
  startServer,
} from "@repo/service-kit";
import { GoogleAuth } from "google-auth-library";
import { buildGateway } from "./app";
import { loadGatewayEnv } from "./env";

const env = loadGatewayEnv();
const logger = createLogger({
  service: "gateway",
  level: env.LOG_LEVEL,
  pretty: env.LOG_PRETTY,
});

const googleAuth = new GoogleAuth();
/** Cloud Run IAM: every upstream call carries a Google ID token for the target service. */
const upstreamAuth =
  env.INTERNAL_AUTH_MODE === "google"
    ? async (audience: string): Promise<Record<string, string>> => {
        const client = await googleAuth.getIdTokenClient(audience);
        const headers = await client.getRequestHeaders(audience);
        const auth = headers.get("authorization");
        return auth ? { authorization: auth } : ({} as Record<string, string>);
      }
    : undefined;

const app = buildGateway({
  logger,
  verifier: createJwtVerifier({
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
    jwksUrl: `${env.IDENTITY_URL}/.well-known/jwks.json`,
  }),
  upstreams: {
    identity: env.IDENTITY_URL,
    member: env.MEMBER_URL,
    notification: env.NOTIFICATION_URL,
  },
  upstreamAuth,
  docs: env.ENABLE_DOCS ?? env.NODE_ENV !== "production",
  limits: {
    signUpPerHour: env.RATE_LIMIT_SIGN_UP_PER_HOUR,
    signInPerMinute: env.RATE_LIMIT_SIGN_IN_PER_MINUTE,
    defaultPerMinute: env.RATE_LIMIT_DEFAULT_PER_MINUTE,
  },
});

startServer({ app, port: env.PORT, logger });
