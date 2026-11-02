import { asc, eq } from "drizzle-orm";
import type { HubView } from "@repo/contracts";
import {
  AppError,
  audit,
  enqueueEvent,
  isUniqueViolation,
  withTransaction,
  type ActionContext,
  type Db,
  type DbOrTx,
} from "@repo/service-kit";
import { hubs } from "./schema";

type HubRow = typeof hubs.$inferSelect;

export const toHubView = (h: HubRow): HubView => ({
  id: h.id,
  code: h.code,
  name: h.name,
  address: h.address,
  city: h.city,
  timezone: h.timezone as HubView["timezone"],
  status: h.status,
  version: h.version,
});

const hubPayload = (h: HubRow) => ({
  hubId: h.id,
  code: h.code,
  name: h.name,
  timezone: h.timezone as HubView["timezone"],
  status: h.status,
});

export const listHubs = async (db: Db, opts: { includeInactive: boolean }) => {
  const rows = await db
    .select()
    .from(hubs)
    .where(opts.includeInactive ? undefined : eq(hubs.status, "AKTIF"))
    .orderBy(asc(hubs.code));
  return rows.map(toHubView);
};

export const createHub = async (
  db: Db,
  ctx: ActionContext,
  input: {
    code: string;
    name: string;
    address?: string;
    city?: string;
    timezone: string;
  },
) =>
  withTransaction(db, async (tx) => {
    let hub: HubRow;
    try {
      [hub] = (await tx
        .insert(hubs)
        .values({ ...input, createdBy: ctx.actorUserId })
        .returning()) as [HubRow];
    } catch (err) {
      if (isUniqueViolation(err)) throw new AppError("HUB_CODE_TAKEN");
      throw err;
    }
    await enqueueEvent(tx, ctx, {
      type: "hub.created.v1",
      aggregateId: hub.id,
      hubId: hub.id,
      data: hubPayload(hub),
    });
    await audit(tx, ctx, {
      action: "hub.created",
      entity: "hub",
      entityId: hub.id,
      hubId: hub.id,
      after: hub,
    });
    return toHubView(hub);
  });

export const updateHub = async (
  db: Db,
  ctx: ActionContext,
  id: string,
  expectedVersion: number | undefined,
  patch: Partial<{
    name: string;
    address: string;
    city: string;
    timezone: string;
    status: "AKTIF" | "NONAKTIF";
  }>,
) =>
  withTransaction(db, async (tx) => {
    const [before] = await tx
      .select()
      .from(hubs)
      .where(eq(hubs.id, id))
      .for("update");
    if (!before) throw new AppError("HUB_NOT_FOUND");
    if (expectedVersion !== undefined && before.version !== expectedVersion) {
      throw new AppError("VERSION_CONFLICT", {
        extra: { currentVersion: before.version },
      });
    }
    const [hub] = await tx
      .update(hubs)
      .set({
        ...patch,
        version: before.version + 1,
        updatedBy: ctx.actorUserId,
      })
      .where(eq(hubs.id, id))
      .returning();
    await enqueueEvent(tx, ctx, {
      type: "hub.updated.v1",
      aggregateId: id,
      aggregateVersion: hub!.version,
      hubId: id,
      data: hubPayload(hub!),
    });
    await audit(tx, ctx, {
      action: "hub.updated",
      entity: "hub",
      entityId: id,
      hubId: id,
      before,
      after: hub,
    });
    return toHubView(hub!);
  });

export const assertHubExists = async (db: DbOrTx, hubId: string) => {
  const [hub] = await db
    .select({ id: hubs.id })
    .from(hubs)
    .where(eq(hubs.id, hubId));
  if (!hub) throw new AppError("HUB_NOT_FOUND");
};
