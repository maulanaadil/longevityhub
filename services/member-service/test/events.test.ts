import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { enqueueEvent, outbox, systemContext } from "@repo/service-kit";
import { setupMember } from "./helpers";

let t: Awaited<ReturnType<typeof setupMember>>;

beforeAll(async () => {
  t = await setupMember();
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await t.reset();
});

const enqueue = () =>
  enqueueEvent(t.db, systemContext("member-service"), {
    type: "notification.requested.v1",
    aggregateId: randomUUID(),
    hubId: null,
    data: {
      userIds: [randomUUID()],
      hubId: null,
      type: "ORDER_PROGRAM",
      title: "Order program baru",
      body: "Seorang member sudah menyetujui ketentuan.",
      target: null,
    },
  });

describe("events-prune job", () => {
  it("deletes published outbox rows past the retention and never unpublished ones", async () => {
    await enqueue();
    await t.publisher.publishPending();
    await enqueue();
    await t.db.execute(
      sql`update outbox set created_at = now() - interval '31 days',
        published_at = published_at - interval '31 days'`,
    );

    const res = await t.call("POST", "/internal/jobs/events-prune", undefined, {
      headers: { "x-internal-caller": "scheduler" },
    });

    expect(res.body).toEqual({ processedEvents: 0, outbox: 1 });
    const left = await t.db.select().from(outbox);
    expect(left.map((r) => r.publishedAt)).toEqual([null]);
  });

  it("does not expose /internal/events, since member-service consumes nothing", async () => {
    const res = await t.call(
      "POST",
      "/internal/events",
      {},
      {
        headers: { "x-internal-caller": "member-service" },
      },
    );

    expect(res.status).toBe(404);
  });
});
