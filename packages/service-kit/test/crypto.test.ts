import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createFieldCipher, createLookupHasher } from "../src/crypto";
import { normalizePhone } from "../src/phone";
import { AppError } from "../src/errors";

describe("PII helpers", () => {
  const key = randomBytes(32).toString("base64");

  it("encrypts with a random IV and decrypts back", () => {
    const c = createFieldCipher(key);
    const a = c.encrypt("3171234567890001");
    const b = c.encrypt("3171234567890001");
    expect(a).not.toBe(b);
    expect(a).not.toContain("3171234567890001");
    expect(c.decrypt(a)).toBe("3171234567890001");
  });

  it("rejects tampered ciphertext", () => {
    const c = createFieldCipher(key);
    const [v, iv, tag, ct] = c.encrypt("rahasia").split(".");
    const tampered = [v, iv, tag, `${ct!.slice(0, -2)}AA`].join(".");
    expect(() => c.decrypt(tampered)).toThrow();
  });

  it("hashes deterministically per key", () => {
    const h1 = createLookupHasher(key);
    const h2 = createLookupHasher(randomBytes(32).toString("base64"));
    expect(h1("abc")).toBe(h1("abc"));
    expect(h1("abc")).not.toBe(h2("abc"));
  });

  it("normalises Indonesian phone numbers to E.164", () => {
    expect(normalizePhone("0812-3456-7890")).toBe("+6281234567890");
    expect(normalizePhone("+62 812 3456 7890")).toBe("+6281234567890");
    expect(normalizePhone("123")).toBeNull();
  });

  it("renders problem+json with Indonesian titles", () => {
    const p = new AppError("REQUIREMENTS_NOT_MET", {
      extra: { gaps: [] },
    }).toProblem("req-1");
    expect(p).toMatchObject({
      status: 422,
      code: "REQUIREMENTS_NOT_MET",
      title: "Persyaratan pendaftaran belum lengkap",
      traceId: "req-1",
    });
  });
});
