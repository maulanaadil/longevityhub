import {
  createOutboxPublisher,
  mountEventRoutes,
  type EventTransport,
} from "@repo/events";
import {
  authenticate,
  createJwtVerifier,
  createService,
  requireInternal,
  type InternalAuthOptions,
  type JwtVerifier,
} from "@repo/service-kit";
import { agreementsController } from "./modules/agreements/controller";
import { coachingController } from "./modules/coaching/controller";
import { communityController } from "./modules/community/controller";
import {
  invoicesController,
  midtransNotificationController,
} from "./modules/invoices/controller";
import { membershipController } from "./modules/membership/controller";
import { packagesController } from "./modules/packages/controller";
import { passportController } from "./modules/passport/controller";
import { programController } from "./modules/program/controller";
import { registrationController } from "./modules/registration/controller";
import { schedulesController } from "./modules/schedules/controller";
import { screeningController } from "./modules/screening/controller";
import { verificationController } from "./modules/verification/controller";
import { SERVICE, type MemberDeps } from "./shared/data";

export interface MemberAppDeps extends MemberDeps {
  verifier: JwtVerifier;
  transport: EventTransport;
  internalAuth: InternalAuthOptions;
  docs: boolean;
}

export const createVerifier = (opts: {
  issuer: string;
  audience: string;
  jwksUrl: string;
}) =>
  createJwtVerifier({
    issuer: opts.issuer,
    audience: opts.audience,
    jwksUrl: opts.jwksUrl,
  });

export const buildApp = (deps: MemberAppDeps) => {
  const app = createService({
    name: SERVICE,
    logger: deps.logger,
    docs: deps.docs,
    ready: async () => {
      await deps.db.execute("select 1");
    },
  });

  const publisher = createOutboxPublisher({
    db: deps.db,
    transport: deps.transport,
    topic: `${SERVICE}-events`,
    logger: deps.logger,
  });
  mountEventRoutes(app, {
    db: deps.db,
    internalAuth: requireInternal(deps.internalAuth),
    publisher,
  });

  midtransNotificationController(app, deps);
  app.use("/v1/*", authenticate(deps.verifier));

  registrationController(app, deps);
  screeningController(app, deps);
  agreementsController(app, deps);
  verificationController(app, deps);
  packagesController(app, deps);
  invoicesController(app, deps);
  membershipController(app, deps);
  schedulesController(app, deps);
  passportController(app, deps);
  programController(app, deps);
  communityController(app, deps);
  coachingController(app, deps);

  return { app, publisher };
};
