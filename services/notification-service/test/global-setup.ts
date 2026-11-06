import type { TestProject } from "vitest/node";
import { createDb, runMigrations } from "@repo/service-kit";
import { startPostgres } from "@repo/service-kit/testing";
import { fileURLToPath } from "node:url";

declare module "vitest" {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

export default async function setup(project: TestProject) {
  const { url, container } = await startPostgres();
  const { db, close } = createDb(url, { max: 1 });
  await runMigrations(
    db,
    fileURLToPath(new URL("../drizzle", import.meta.url)),
  );
  await close();
  project.provide("databaseUrl", url);
  return async () => {
    await container.stop();
  };
}
