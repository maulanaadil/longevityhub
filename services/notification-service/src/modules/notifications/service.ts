import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type {
  EventEnvelope,
  EventPayload,
  NotificationView,
  RegisterDeviceRequest,
} from "@repo/contracts";
import { createEventConsumer, type EventConsumer } from "@repo/events";
import type { Tx } from "@repo/service-kit";
import type { NotificationDeps } from "../../shared/http";
import { notifications, pushDevices } from "./schema";

type Requested = EventEnvelope<EventPayload<"notification.requested.v1">>;

const recordRequested = async (tx: Tx, event: Requested) => {
  const { data } = event;
  await tx
    .insert(notifications)
    .values(
      [...new Set(data.userIds)].map((userId) => ({
        sourceEventId: event.id,
        userId,
        hubId: data.hubId,
        type: data.type,
        title: data.title,
        body: data.body,
        target: data.target,
      })),
    )
    .onConflictDoNothing();
};

/**
 * Best effort, like the old in-process push: the inbox row is the source of truth, so a failed
 * push is logged and never fails the event delivery.
 */
const deliverPush = async (deps: NotificationDeps, sourceEventId: string) => {
  try {
    const rows = await deps.db
      .select()
      .from(notifications)
      .where(eq(notifications.sourceEventId, sourceEventId));
    if (!rows.length) return;
    const devices = await deps.db
      .select()
      .from(pushDevices)
      .where(
        inArray(
          pushDevices.userId,
          rows.map((r) => r.userId),
        ),
      );
    if (!devices.length) return;
    const byUser = new Map(rows.map((r) => [r.userId, r]));
    const { invalidTokens } = await deps.push.send(
      devices.flatMap((d) => {
        const n = byUser.get(d.userId);
        if (!n) return [];
        return [
          {
            to: d.token,
            title: n.title,
            body: n.body,
            data: {
              notificationId: n.id,
              type: n.type,
              ...(n.target ? { target: n.target } : {}),
            },
          },
        ];
      }),
    );
    if (invalidTokens.length)
      await deps.db
        .delete(pushDevices)
        .where(inArray(pushDevices.token, invalidTokens));
  } catch (err) {
    deps.logger.warn({ err, sourceEventId }, "push not delivered");
  }
};

/** Inbox rows commit with the event's `processed_events` row; push goes out only after that commit. */
export const notificationEvents = (deps: NotificationDeps): EventConsumer => {
  const consume = createEventConsumer({
    db: deps.db,
    logger: deps.logger,
    handlers: { "notification.requested.v1": recordRequested },
  });
  return async (envelope) => {
    const result = await consume(envelope);
    if (result === "processed") await deliverPush(deps, envelope.id);
    return result;
  };
};

const toView = (n: typeof notifications.$inferSelect): NotificationView => ({
  notificationId: n.id,
  type: n.type,
  title: n.title,
  body: n.body,
  target: n.target,
  readAt: n.readAt?.toISOString() ?? null,
  createdAt: n.createdAt.toISOString(),
});

export const listMine = async (deps: NotificationDeps, userId: string) => {
  const items = await deps.db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(50);
  const [{ unread }] = (await deps.db
    .select({ unread: sql<number>`count(*)::int` })
    .from(notifications)
    .where(
      and(eq(notifications.userId, userId), isNull(notifications.readAt)),
    )) as [{ unread: number }];
  return { items: items.map(toView), unreadCount: unread };
};

export const markRead = async (
  deps: NotificationDeps,
  userId: string,
  ids: string[] | undefined,
) => {
  await deps.db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(notifications.userId, userId),
        isNull(notifications.readAt),
        ids ? inArray(notifications.id, ids) : undefined,
      ),
    );
  return listMine(deps, userId);
};

const MAX_DEVICES_PER_USER = 10;

/**
 * A device token belongs to whoever signed in last on that phone. Expo cannot prove the caller holds
 * the phone, so a move between accounts is logged for detection. Past 10 devices the oldest are
 * forgotten, which bounds the Expo calls per notification.
 */
export const registerDevice = async (
  deps: NotificationDeps,
  userId: string,
  input: RegisterDeviceRequest,
) => {
  const previous = await deps.db.transaction(async (tx) => {
    // A row lock cannot cover a token that is not stored yet; this serialises its first registrations too.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${input.token}))`,
    );
    const [existing] = await tx
      .select({ userId: pushDevices.userId })
      .from(pushDevices)
      .where(eq(pushDevices.token, input.token));
    await tx
      .insert(pushDevices)
      .values({ userId, token: input.token, platform: input.platform })
      .onConflictDoUpdate({
        target: pushDevices.token,
        set: { userId, platform: input.platform, updatedAt: new Date() },
      });
    const stale = tx
      .select({ id: pushDevices.id })
      .from(pushDevices)
      .where(eq(pushDevices.userId, userId))
      .orderBy(desc(pushDevices.updatedAt))
      .offset(MAX_DEVICES_PER_USER);
    await tx.delete(pushDevices).where(inArray(pushDevices.id, stale));
    return existing?.userId;
  });
  if (previous && previous !== userId)
    deps.logger.warn(
      { userId, previousUserId: previous },
      "push token moved to another account",
    );
};

export const unregisterDevice = async (
  deps: NotificationDeps,
  userId: string,
  token: string,
) => {
  await deps.db
    .delete(pushDevices)
    .where(and(eq(pushDevices.userId, userId), eq(pushDevices.token, token)));
};
