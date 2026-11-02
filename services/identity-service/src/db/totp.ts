/**
 * Dev helper: prints the current TOTP code of a seeded staff user.
 * Usage: bun run totp <email>   (reads the secret from the local DB)
 *        bun run totp <BASE32_SECRET>
 */
import { eq } from "drizzle-orm";
import { createDb, createFieldCipher } from "@repo/service-kit";
import { currentTotp } from "../domain/totp";
import { users } from "../modules/users/schema";

const arg = process.argv[2];
if (!arg) throw new Error("Usage: bun run totp <email | BASE32_SECRET>");

const secretFor = async (email: string) => {
  if (process.env.NODE_ENV === "production") throw new Error("Dev helper only");
  const { db, close } = createDb(process.env.DATABASE_URL!, { max: 1 });
  const [user] = await db.select().from(users).where(eq(users.email, email));
  await close();
  if (!user?.totpSecretEnc) throw new Error(`No TOTP secret for ${email}`);
  return createFieldCipher(process.env.MFA_ENCRYPTION_KEY!).decrypt(
    user.totpSecretEnc,
  );
};

const secret = arg.includes("@") ? await secretFor(arg) : arg;
console.log(`secret ${secret}\ncode   ${currentTotp(secret)}`);
