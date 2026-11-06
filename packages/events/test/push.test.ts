import { describe, expect, it } from "vitest";
import { decodePushBody, toPushBody } from "../src";

const envelope = {
  id: "01a12c05-df41-75cd-a151-427d76917eff",
  type: "member.verified.v1",
  source: "member-service",
  occurredAt: "2026-10-12T03:00:00.000Z",
  aggregateId: "01a12c05-df41-75cd-a151-427d76917eff",
  aggregateVersion: 3,
  hubId: null,
  actor: { userId: null, role: "system" },
  data: {
    memberId: "01a12c05-df41-75cd-a151-427d76917eff",
    memberNumber: "LH-JKT01-2610-00001",
    hubId: "01a12c05-df41-75cd-a151-427d76917eff",
    userId: null,
  },
};

describe("Pub/Sub push format", () => {
  it("round-trips an envelope with type attributes", () => {
    const push = toPushBody(envelope);
    expect(push.message.attributes).toEqual({
      type: "member.verified.v1",
      source: "member-service",
    });
    expect(decodePushBody(push)).toEqual(envelope);
  });

  it("returns null for bodies that can never decode", () => {
    const encoded = (text: string) => ({
      message: { data: Buffer.from(text).toString("base64") },
    });
    expect(decodePushBody({})).toBeNull();
    expect(decodePushBody(null)).toBeNull();
    expect(decodePushBody(encoded("{}"))).toBeNull();
    expect(decodePushBody(encoded("not json"))).toBeNull();
  });
});
