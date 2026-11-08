import { createHash } from "node:crypto";

export const MIDTRANS_TEST_KEY = "SB-Mid-server-test";

type Status = {
  transaction_status: string;
  gross_amount: string;
  fraud_status?: string;
  payment_type?: string;
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

/** Stands in for Snap and the Core API; tests set what Midtrans would report for an order. */
export const fakeMidtrans = () => {
  const statuses = new Map<string, Status>();
  const snapRequests: { transaction_details: { order_id: string } }[] = [];
  const expired: string[] = [];
  const state: { snapDown: boolean; whileSnap?: () => Promise<unknown> } = {
    snapDown: false,
  };

  const fakeFetch = (async (
    input: string | URL | Request,
    init?: RequestInit,
  ) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.pathname === "/snap/v1/transactions") {
      if (state.snapDown) return json(500, { error_messages: ["down"] });
      const during = state.whileSnap;
      state.whileSnap = undefined;
      await during?.();
      const body = JSON.parse(String(init?.body));
      snapRequests.push(body);
      const token = `tok-${body.transaction_details.order_id}`;
      return json(201, {
        token,
        redirect_url: `https://app.sandbox.midtrans.com/snap/v4/redirection/${token}`,
      });
    }
    const [, , rawId, action] = url.pathname.split("/");
    const orderId = decodeURIComponent(rawId ?? "");
    const s = statuses.get(orderId);
    if (action === "expire") {
      expired.push(orderId);
      if (s?.transaction_status === "pending") s.transaction_status = "expire";
    }
    return json(
      200,
      s
        ? { status_code: "200", order_id: orderId, ...s }
        : { status_code: "404", status_message: "Transaction doesn't exist." },
    );
  }) as typeof globalThis.fetch;

  const notification = (
    orderId: string,
    s: Status,
    opts: { statusCode?: string; key?: string } = {},
  ) => {
    const statusCode = opts.statusCode ?? "200";
    return {
      order_id: orderId,
      status_code: statusCode,
      gross_amount: s.gross_amount,
      transaction_status: s.transaction_status,
      signature_key: createHash("sha512")
        .update(
          `${orderId}${statusCode}${s.gross_amount}${opts.key ?? MIDTRANS_TEST_KEY}`,
        )
        .digest("hex"),
    };
  };

  const reset = () => {
    statuses.clear();
    snapRequests.length = 0;
    expired.length = 0;
    state.snapDown = false;
    state.whileSnap = undefined;
  };

  return {
    fetch: fakeFetch,
    statuses,
    snapRequests,
    expired,
    state,
    notification,
    reset,
  };
};
