import { afterEach, describe, expect, it, vi } from "vitest";
import { createLogger } from "@repo/service-kit";
import { httpTransport } from "../src";

const envelope = {
  id: "01a12c05-df41-75cd-a151-427d76917eff",
  type: "notification.requested.v1",
  source: "member-service",
  occurredAt: "2026-10-12T03:00:00.000Z",
  aggregateId: "01a12c05-df41-75cd-a151-427d76917eff",
  aggregateVersion: 1,
  hubId: null,
  actor: { userId: null, role: "system" },
  data: {},
};

const transport = () =>
  httpTransport({
    subscribers: ["http://subscriber/internal/events"],
    logger: createLogger({ service: "transport-test", level: "silent" }),
  });

const answer = (status: number) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("{}", { status })),
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("httpTransport", () => {
  it("drops an event the subscriber rejects, so the outbox moves on", async () => {
    answer(422);
    await expect(transport().publish("t", envelope)).resolves.toBeUndefined();
  });

  it.each([401, 500])("retries on %i", async (status) => {
    answer(status);
    await expect(transport().publish("t", envelope)).rejects.toThrow(
      String(status),
    );
  });
});
