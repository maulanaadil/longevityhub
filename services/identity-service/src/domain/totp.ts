import { Secret, TOTP } from "otpauth";

const ISSUER = "LongevityHub";

const totpFor = (secretBase32: string, label = "staf") =>
  new TOTP({
    issuer: ISSUER,
    label,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(secretBase32),
  });

export const generateTotpSecret = (label: string) => {
  const secret = new Secret({ size: 20 });
  const totp = new TOTP({
    issuer: ISSUER,
    label,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret,
  });
  return { secret: secret.base32, otpauthUrl: totp.toString() };
};

/** Accepts the current code and ±1 time step for clock drift. */
export const verifyTotp = (secretBase32: string, code: string) =>
  totpFor(secretBase32).validate({ token: code, window: 1 }) !== null;

/** Current code (seed script / tests). */
export const currentTotp = (secretBase32: string) =>
  totpFor(secretBase32).generate();
