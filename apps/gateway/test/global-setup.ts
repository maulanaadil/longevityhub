import type { TestProject } from "vitest/node";
import pg from "pg";
import { createDb, runMigrations } from "@repo/service-kit";
import { startPostgres } from "@repo/service-kit/testing";
import { fileURLToPath } from "node:url";

declare module "vitest" {
  export interface ProvidedContext {
    identityDbUrl: string;
    memberDbUrl: string;
    notificationDbUrl: string;
  }
}

const withDb = (url: string, db: string) => {
  const u = new URL(url);
  u.pathname = `/${db}`;
  return u.toString();
};

export default async function setup(project: TestProject) {
  const { url, container } = await startPostgres();
  const admin = new pg.Client({ connectionString: url });
  await admin.connect();
  await admin.query("create database identity_db");
  await admin.query("create database member_db");
  await admin.query("create database notification_db");
  await admin.end();
  const identityDbUrl = withDb(url, "identity_db");
  const memberDbUrl = withDb(url, "member_db");
  const notificationDbUrl = withDb(url, "notification_db");
  for (const [dbUrl, service] of [
    [identityDbUrl, "identity-service"],
    [memberDbUrl, "member-service"],
    [notificationDbUrl, "notification-service"],
  ] as const) {
    const { db, close } = createDb(dbUrl, { max: 1 });
    await runMigrations(
      db,
      fileURLToPath(
        new URL(`../../../services/${service}/drizzle`, import.meta.url),
      ),
    );
    await close();
  }
  project.provide("identityDbUrl", identityDbUrl);
  project.provide("memberDbUrl", memberDbUrl);
  project.provide("notificationDbUrl", notificationDbUrl);
  return async () => {
    await container.stop();
  };
}
