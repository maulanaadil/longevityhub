/** Dev helper: prints the current TOTP code for a seeded staff secret. Usage: bun run totp <BASE32_SECRET> */
import { currentTotp } from "../domain/totp";

const secret = process.argv[2];
if (!secret) throw new Error("Usage: bun run totp <BASE32_SECRET>");
console.log(currentTotp(secret));
