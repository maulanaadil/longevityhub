import { createHash, timingSafeEqual } from "node:crypto";
import type { MidtransNotification } from "@repo/contracts";
import { AppError, type Logger } from "@repo/service-kit";
import { z } from "zod";

export interface MidtransConfig {
  serverKey: string;
  production: boolean;
  logger: Logger;
  finishUrl?: string;
  /** Keeps environments that share one sandbox merchant from colliding on `order_id`. */
  orderPrefix?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

export interface SnapTransactionInput {
  orderId: string;
  grossAmount: number;
  item: { id: string; name: string };
  customerName: string;
  expiryMinutes: number;
}

const SnapResponse = z.object({
  token: z.string().min(1),
  redirect_url: z.string().url(),
});

const StatusResponse = z.looseObject({
  status_code: z.string(),
  order_id: z.string().optional(),
  transaction_status: z.string().optional(),
  fraud_status: z.string().optional(),
  gross_amount: z.string().optional(),
  payment_type: z.string().optional(),
  transaction_id: z.string().optional(),
});

export type MidtransOutcome = "PAID" | "PENDING" | "FAILED" | "OTHER";

export interface MidtransStatus {
  orderId: string;
  outcome: MidtransOutcome;
  transactionStatus: string;
  grossAmount: number | null;
  paymentType: string | null;
  transactionId: string | null;
}

const outcomeOf = (
  transactionStatus: string,
  fraudStatus?: string,
): MidtransOutcome => {
  switch (transactionStatus) {
    case "settlement":
      return "PAID";
    case "capture":
      return fraudStatus === "accept" ? "PAID" : "PENDING";
    case "pending":
      return "PENDING";
    case "deny":
    case "cancel":
    case "expire":
    case "failure":
      return "FAILED";
    default:
      return "OTHER";
  }
};

const sha512 = (s: string) => createHash("sha512").update(s).digest("hex");

const sameHex = (a: string, b: string) => {
  const x = Buffer.from(a, "utf8");
  const y = Buffer.from(b, "utf8");
  return x.length === y.length && timingSafeEqual(x, y);
};

const ENDPOINTS = {
  sandbox: {
    snap: "https://app.sandbox.midtrans.com/snap/v1/transactions",
    api: "https://api.sandbox.midtrans.com/v2",
  },
  production: {
    snap: "https://app.midtrans.com/snap/v1/transactions",
    api: "https://api.midtrans.com/v2",
  },
} as const;

const parseStatus = (orderId: string, body: unknown): MidtransStatus | null => {
  const parsed = StatusResponse.safeParse(body);
  if (!parsed.success) throw new AppError("PAYMENT_GATEWAY_UNAVAILABLE");
  const s = parsed.data;
  if (s.status_code === "404") return null;
  if (!s.transaction_status || (s.order_id && s.order_id !== orderId))
    throw new AppError("PAYMENT_GATEWAY_UNAVAILABLE");
  return {
    orderId,
    outcome: outcomeOf(s.transaction_status, s.fraud_status),
    transactionStatus: s.transaction_status,
    grossAmount: s.gross_amount ? Number(s.gross_amount) : null,
    paymentType: s.payment_type ?? null,
    transactionId: s.transaction_id ?? null,
  };
};

const snapBody = (input: SnapTransactionInput, finishUrl?: string) => ({
  transaction_details: {
    order_id: input.orderId,
    gross_amount: input.grossAmount,
  },
  item_details: [
    {
      id: input.item.id.slice(0, 50),
      name: input.item.name.slice(0, 50),
      price: input.grossAmount,
      quantity: 1,
    },
  ],
  customer_details: { first_name: input.customerName.slice(0, 255) },
  expiry: { unit: "minutes", duration: input.expiryMinutes },
  ...(finishUrl ? { callbacks: { finish: finishUrl } } : {}),
});

export const midtransGateway = (cfg: MidtransConfig) => {
  const doFetch = cfg.fetch ?? fetch;
  const urls = ENDPOINTS[cfg.production ? "production" : "sandbox"];
  const headers = {
    accept: "application/json",
    "content-type": "application/json",
    authorization: `Basic ${Buffer.from(`${cfg.serverKey}:`).toString("base64")}`,
  };

  const request = async (url: string, init: RequestInit) => {
    try {
      const res = await doFetch(url, {
        ...init,
        headers,
        signal: AbortSignal.timeout(cfg.timeoutMs ?? 10_000),
      });
      return { status: res.status, body: (await res.json()) as unknown };
    } catch (err) {
      cfg.logger.error({ err, url }, "midtrans call failed");
      throw new AppError("PAYMENT_GATEWAY_UNAVAILABLE");
    }
  };

  const path = (orderId: string, action: string) =>
    `${urls.api}/${encodeURIComponent(orderId)}/${action}`;

  return {
    orderId: (invoiceNumber: string, attempt: number) =>
      [cfg.orderPrefix, invoiceNumber, attempt]
        .filter(Boolean)
        .join("-")
        .replace(/[^A-Za-z0-9\-_.~]/g, "-")
        .slice(-50),

    createSnap: async (input: SnapTransactionInput) => {
      const res = await request(urls.snap, {
        method: "POST",
        body: JSON.stringify(snapBody(input, cfg.finishUrl)),
      });
      const parsed = SnapResponse.safeParse(res.body);
      if (res.status >= 300 || !parsed.success) {
        cfg.logger.error({ status: res.status }, "midtrans snap refused");
        throw new AppError("PAYMENT_GATEWAY_UNAVAILABLE");
      }
      return {
        token: parsed.data.token,
        redirectUrl: parsed.data.redirect_url,
      };
    },

    /** `null` when Midtrans has no transaction yet: the member opened Snap but picked no method. */
    status: async (orderId: string) =>
      parseStatus(
        orderId,
        (await request(path(orderId, "status"), { method: "GET" })).body,
      ),

    /** Stops a pending transaction; Midtrans refuses once it has settled, so callers re-read the status. */
    expire: async (orderId: string) => {
      await request(path(orderId, "expire"), { method: "POST" });
    },

    verifySignature: (n: MidtransNotification) =>
      sameHex(
        sha512(
          `${n.order_id}${n.status_code}${n.gross_amount}${cfg.serverKey}`,
        ),
        n.signature_key.toLowerCase(),
      ),
  };
};

export type MidtransGateway = ReturnType<typeof midtransGateway>;
