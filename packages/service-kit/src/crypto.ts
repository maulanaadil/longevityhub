import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
} from "node:crypto";

const decodeKey = (base64Key: string, name: string) => {
  const key = Buffer.from(base64Key, "base64");
  if (key.length !== 32)
    throw new Error(`${name} must be 32 bytes, base64-encoded`);
  return key;
};

/**
 * AES-256-GCM field encryption for PII (identity numbers, TOTP secrets).
 * Output format: `v1.<iv>.<tag>.<ciphertext>` (base64url parts).
 */
export const createFieldCipher = (base64Key: string) => {
  const key = decodeKey(base64Key, "Encryption key");
  return {
    encrypt(plain: string): string {
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
      const tag = cipher.getAuthTag();
      return [
        "v1",
        iv.toString("base64url"),
        tag.toString("base64url"),
        ct.toString("base64url"),
      ].join(".");
    },
    decrypt(payload: string): string {
      const [v, iv, tag, ct] = payload.split(".");
      if (v !== "v1" || !iv || !tag || !ct)
        throw new Error("Unsupported ciphertext format");
      const decipher = createDecipheriv(
        "aes-256-gcm",
        key,
        Buffer.from(iv, "base64url"),
      );
      decipher.setAuthTag(Buffer.from(tag, "base64url"));
      return Buffer.concat([
        decipher.update(Buffer.from(ct, "base64url")),
        decipher.final(),
      ]).toString("utf8");
    },
  };
};
export type FieldCipher = ReturnType<typeof createFieldCipher>;

/** Keyed hash for equality lookups on encrypted values (e.g. duplicate identity numbers). */
export const createLookupHasher = (base64Key: string) => {
  const key = decodeKey(base64Key, "HMAC key");
  return (value: string) =>
    createHmac("sha256", key).update(value).digest("hex");
};

export const sha256Hex = (value: string) =>
  createHash("sha256").update(value).digest("hex");

/** URL-safe random token (refresh tokens, invitation and reset links). */
export const randomToken = (bytes = 32) =>
  randomBytes(bytes).toString("base64url");
