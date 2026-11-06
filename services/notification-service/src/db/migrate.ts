import { createDb, runMigrations } from "@repo/service-kit";
import { fileURLToPath } from "node:url";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const { db, close } = createDb(url, { max: 1 });
await runMigrations(
  db,
  fileURLToPath(new URL("../../drizzle", import.meta.url)),
);
await close();
console.log("notification-service migrations applied");
