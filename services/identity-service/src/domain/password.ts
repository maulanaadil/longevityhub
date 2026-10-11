import {
  randomBytes,
  scrypt as scryptCb,
  timingSafeEqual,
  type ScryptOptions,
} from "node:crypto";
import { AppError } from "@repo/service-kit";

const scrypt = (
  password: string,
  salt: Buffer,
  keylen: number,
  opts: ScryptOptions,
) =>
  new Promise<Buffer>((resolve, reject) =>
    scryptCb(password, salt, keylen, opts, (err, key) =>
      err ? reject(err) : resolve(key),
    ),
  );

const LOG_N = 15;
const R = 8;
const P = 1;
const KEYLEN = 64;
const MAXMEM = 128 * 1024 * 1024;

/** `scrypt$<logN>$<r>$<p>$<salt>$<hash>` */
export const hashPassword = async (password: string): Promise<string> => {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, KEYLEN, {
    N: 2 ** LOG_N,
    r: R,
    p: P,
    maxmem: MAXMEM,
  });
  return [
    "scrypt",
    LOG_N,
    R,
    P,
    salt.toString("base64"),
    hash.toString("base64"),
  ].join("$");
};

export const verifyPassword = async (
  password: string,
  stored: string,
): Promise<boolean> => {
  const [alg, logN, r, p, salt, hash] = stored.split("$");
  if (alg !== "scrypt" || !logN || !r || !p || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64");
  const actual = await scrypt(
    password,
    Buffer.from(salt, "base64"),
    expected.length,
    {
      N: 2 ** Number(logN),
      r: Number(r),
      p: Number(p),
      maxmem: MAXMEM,
    },
  );
  return actual.length === expected.length && timingSafeEqual(actual, expected);
};

/** Fixed dummy hash so unknown accounts take as long as known ones (no user enumeration by timing). */
let dummyHash: Promise<string> | undefined;
export const burnPasswordCheck = async (password: string) => {
  dummyHash ??= hashPassword("dummy-password-for-timing");
  await verifyPassword(password, await dummyHash);
};

/** Small offline list of the most common passwords (NF-04: strong passwords). */
const COMMON = new Set([
  "1234567890",
  "12345678910",
  "0123456789",
  "qwertyuiop",
  "password12",
  "password123",
  "password1234",
  "katasandi123",
  "rahasia123",
  "bismillah123",
  "indonesia123",
  "iloveyou123",
  "1111111111",
  "0000000000",
  "abcdefghij",
  "abc1234567",
  "qwerty12345",
  "admin12345",
  "jakarta123",
  "sayang12345",
]);

export const assertPasswordPolicy = (
  password: string,
  context: { phone?: string | null; email?: string | null },
) => {
  const lower = password.toLowerCase();
  const digits = context.phone?.replace(/\D/g, "");
  const tooWeak =
    COMMON.has(lower) ||
    /^(.)\1+$/.test(password) ||
    (digits && digits.length >= 6 && lower.includes(digits.slice(-8))) ||
    (context.email &&
      lower.includes(context.email.split("@")[0]!.toLowerCase()));
  if (tooWeak) {
    throw new AppError("WEAK_PASSWORD", {
      detail:
        "Gunakan kata sandi yang tidak umum dan tidak memuat nomor telepon/email Anda",
    });
  }
};
