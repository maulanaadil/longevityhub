import {
  EventPayloads,
  type EventEnvelope,
  type EventPayload,
  type EventType,
} from "@repo/contracts";
import type { Context } from "hono";
import type { AppEnv } from "./context";
import { auditLog, outbox, uuidv7, type Db, type DbOrTx, type Tx } from "./db";

/** Who/what is performing a state change; carried into events and audit rows. */
export interface ActionContext {
  source: string;
  actorUserId: string | null;
  actorRole: string | null;
  requestId?: string;
  traceparent?: string;
}

export const actionContext = (
  c: Context<AppEnv>,
  source: string,
): ActionContext => {
  const p = c.get("principal");
  const role = p
    ? (p.roles.find((r) => r !== "MEMBER") ?? p.roles[0] ?? null)
    : null;
  return {
    source,
    actorUserId: p?.userId ?? null,
    actorRole:
      role ??
      (c.get("internalCaller") ? `service:${c.get("internalCaller")}` : null),
    requestId: c.get("requestId"),
    traceparent: c.req.header("traceparent"),
  };
};

export const systemContext = (
  source: string,
  requestId?: string,
): ActionContext => ({
  source,
  actorUserId: null,
  actorRole: "system",
  requestId,
});

/** Writes an integration event into the outbox in the caller's transaction. */
export const enqueueEvent = async <T extends EventType>(
  tx: DbOrTx,
  ctx: ActionContext,
  event: {
    type: T;
    aggregateId: string;
    aggregateVersion?: number;
    hubId?: string | null;
    data: EventPayload<T>;
  },
): Promise<EventEnvelope<EventPayload<T>>> => {
  const data = EventPayloads[event.type].parse(event.data) as EventPayload<T>;
  const envelope: EventEnvelope<EventPayload<T>> = {
    id: uuidv7(),
    type: event.type,
    source: ctx.source,
    occurredAt: new Date().toISOString(),
    aggregateId: event.aggregateId,
    aggregateVersion: event.aggregateVersion ?? 1,
    hubId: event.hubId ?? null,
    actor: { userId: ctx.actorUserId, role: ctx.actorRole },
    ...(ctx.traceparent ? { traceparent: ctx.traceparent } : {}),
    data,
  };
  await tx.insert(outbox).values({
    id: envelope.id,
    type: envelope.type,
    aggregateId: envelope.aggregateId,
    envelope,
  });
  return envelope;
};

export interface AuditEntry {
  action: string;
  entity: string;
  entityId: string;
  hubId?: string | null;
  before?: unknown;
  after?: unknown;
  reason?: string | null;
}

/**
 * Appends to the service's `log_audit` table and emits `audit.recorded.v1`
 * (without before/after values, so no PII leaves the service).
 */
export const audit = async (
  tx: DbOrTx,
  ctx: ActionContext,
  entry: AuditEntry,
) => {
  const id = uuidv7();
  await tx.insert(auditLog).values({
    id,
    source: ctx.source,
    actorUserId: ctx.actorUserId,
    actorRole: ctx.actorRole,
    hubId: entry.hubId ?? null,
    action: entry.action,
    entity: entry.entity,
    entityId: entry.entityId,
    before: entry.before ?? null,
    after: entry.after ?? null,
    reason: entry.reason ?? null,
    requestId: ctx.requestId ?? null,
  });
  await enqueueEvent(tx, ctx, {
    type: "audit.recorded.v1",
    aggregateId: entry.entityId,
    hubId: entry.hubId ?? null,
    data: {
      auditId: id,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId,
      reason: entry.reason ?? null,
    },
  });
  return id;
};

type OutboxListener = () => void;
const listeners = new Set<OutboxListener>();

/** Registered by the outbox publisher (packages/events) to publish right after commit. */
export const onOutboxCommitted = (fn: OutboxListener) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** Runs `fn` in a transaction, then wakes the outbox publisher. */
export const withTransaction = async <T>(
  db: Db,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> => {
  const result = await db.transaction(fn);
  for (const l of listeners) l();
  return result;
};
