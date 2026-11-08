import { getPrincipal, type ServiceApp } from "@repo/service-kit";
import type { MemberDeps } from "../../shared/data";
import { ctx } from "../../shared/http";
import * as routes from "./routes";
import * as billing from "./service";

export const invoicesController = (app: ServiceApp, deps: MemberDeps) => {
  app.openapi(routes.createInvoice, async (c) =>
    c.json(
      await billing.createInvoice(
        deps,
        ctx(c),
        getPrincipal(c).userId,
        c.req.valid("json"),
      ),
      201,
    ),
  );

  app.openapi(routes.cancelInvoice, async (c) =>
    c.json(
      await billing.cancelInvoice(
        deps,
        ctx(c),
        getPrincipal(c).userId,
        c.req.valid("param").invoiceId,
      ),
      200,
    ),
  );

  app.openapi(routes.createMidtransPayment, async (c) =>
    c.json(
      await billing.createMidtransPayment(
        deps,
        ctx(c),
        getPrincipal(c).userId,
        c.req.valid("param").invoiceId,
      ),
      201,
    ),
  );

  app.openapi(routes.syncMidtransPayment, async (c) =>
    c.json(
      await billing.syncMidtransPayment(
        deps,
        getPrincipal(c).userId,
        c.req.valid("param").invoiceId,
        c.get("requestId"),
      ),
      200,
    ),
  );

  app.openapi(routes.createProofUpload, async (c) =>
    c.json(
      await billing.createProofUpload(
        deps,
        getPrincipal(c).userId,
        c.req.valid("param").invoiceId,
        c.req.valid("json"),
      ),
      201,
    ),
  );

  app.openapi(routes.confirmProof, async (c) => {
    const { invoiceId, proofId } = c.req.valid("param");
    return c.json(
      await billing.confirmProof(
        deps,
        ctx(c),
        getPrincipal(c).userId,
        invoiceId,
        proofId,
      ),
      200,
    );
  });

  app.openapi(routes.listInvoices, async (c) =>
    c.json(
      await billing.listInvoices(deps, getPrincipal(c), c.req.valid("query")),
      200,
    ),
  );

  app.openapi(routes.getStaffInvoice, async (c) =>
    c.json(
      await billing.getStaffInvoice(
        deps,
        getPrincipal(c),
        c.req.valid("param").invoiceId,
      ),
      200,
    ),
  );

  app.openapi(routes.verifyInvoice, async (c) =>
    c.json(
      await billing.verifyInvoice(
        deps,
        ctx(c),
        getPrincipal(c),
        c.req.valid("param").invoiceId,
      ),
      200,
    ),
  );

  app.openapi(routes.rejectProof, async (c) =>
    c.json(
      await billing.rejectProof(
        deps,
        ctx(c),
        getPrincipal(c),
        c.req.valid("param").invoiceId,
        c.req.valid("json").reason,
      ),
      200,
    ),
  );
};

/** Mounted before `authenticate`: Midtrans sends no bearer token, the signature authenticates it. */
export const midtransNotificationController = (
  app: ServiceApp,
  deps: MemberDeps,
) => {
  app.openapi(routes.midtransNotification, async (c) =>
    c.json(
      await billing.handleMidtransNotification(
        deps,
        c.req.valid("json"),
        c.get("requestId"),
      ),
      200,
    ),
  );
};
