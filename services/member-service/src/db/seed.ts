/** Development seed: DRAF package catalogue. Skips codes that already exist so dashboard edits survive. */
import { inArray } from "drizzle-orm";
import { PackageInput } from "@repo/contracts";
import {
  createDb,
  createLogger,
  DEFAULT_CALENDAR,
  systemContext,
} from "@repo/service-kit";
import { memoryDriver } from "@repo/storage";
import { SERVICE } from "../shared/data";
import { logPush } from "../modules/notifications/push";
import { createPackage } from "../modules/packages/service";
import { DRAFT_PACKAGES } from "./seed-data";
import { packages } from "../modules/packages/schema";

if (process.env.NODE_ENV === "production")
  throw new Error("Seed is for development only");
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");

const { db, close } = createDb(url, { max: 1 });
const deps = {
  db,
  logger: createLogger({ service: SERVICE, level: "warn" }),
  calendar: DEFAULT_CALENDAR,
  screeningSlaDays: 2,
  paymentVerificationSlaDays: 1,
  baselineSlaDays: 3,
  paymentInstructions: {
    bankName: "",
    accountNumber: "",
    accountHolder: "",
    note: "",
  },
  storage: memoryDriver().driver,
  identity: null,
  push: logPush(createLogger({ service: SERVICE, level: "warn" })),
};

const existing = new Set(
  (
    await db
      .select({ code: packages.code })
      .from(packages)
      .where(
        inArray(
          packages.code,
          DRAFT_PACKAGES.map((p) => p.code),
        ),
      )
  ).map((r) => r.code),
);

const created: { code: string; name: string }[] = [];
for (const input of DRAFT_PACKAGES) {
  if (existing.has(input.code)) continue;
  const view = await createPackage(
    deps,
    systemContext(SERVICE),
    PackageInput.parse(input),
  );
  created.push({ code: view.code, name: view.name });
}

if (created.length) console.table(created);
else console.log("Packages already seeded.");
await close();
