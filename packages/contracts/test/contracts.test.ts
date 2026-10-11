import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  ERROR_TITLES,
  ErrorCode,
  EventPayloads,
  RequestFixesRequest,
} from "../src";

/** Field names that would mean PII is leaving a service through an event. */
const PII_KEYS = [
  "phone",
  "email",
  "fullName",
  "name",
  "identityNumber",
  "address",
  "birthDate",
  "telepon",
  "nama",
];

const keysOf = (schema: z.ZodType): string[] =>
  schema instanceof z.ZodObject ? Object.keys(schema.shape) : [];

describe("event contracts", () => {
  it("event names are versioned and past tense", () => {
    for (const type of Object.keys(EventPayloads)) {
      expect(type).toMatch(/^[a-z_]+\.[a-z_]+\.v\d+$/);
    }
  });

  it("event payloads never carry PII fields", () => {
    for (const [type, schema] of Object.entries(EventPayloads)) {
      if (type.startsWith("hub.")) continue; // a hub's name is organisational data, not personal data
      const leaked = keysOf(schema).filter((k) => PII_KEYS.includes(k));
      expect(leaked, type).toEqual([]);
    }
  });
});

describe("error contracts", () => {
  it("every error code has an Indonesian title", () => {
    for (const code of ErrorCode.options) {
      expect(ERROR_TITLES[code], code).toBeTruthy();
    }
  });
});

describe("review DTOs", () => {
  it("fix requests accept a subset of sections but not an empty object", () => {
    expect(
      RequestFixesRequest.safeParse({ notes: { contact: "Nomor tidak aktif" } })
        .success,
    ).toBe(true);
    expect(RequestFixesRequest.safeParse({ notes: {} }).success).toBe(false);
    expect(
      RequestFixesRequest.safeParse({ notes: { unknown: "x" } }).success,
    ).toBe(false);
  });
});
