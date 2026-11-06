import {
  EventEnvelope,
  EventPayloads,
  isAllowedProducer,
  isKnownEventType,
  type EventPayload,
  type EventType,
} from "@repo/contracts";
import {
  processedEvents,
  type Db,
  type Logger,
  type Tx,
} from "@repo/service-kit";
import { lt } from "drizzle-orm";
import { z } from "zod";

export type EventHandler<T extends EventType> = (
  tx: Tx,
  event: EventEnvelope<EventPayload<T>>,
) => Promise<void>;

export type EventHandlers = { [K in EventType]?: EventHandler<K> };

const PushBodySchema = z.object({ message: z.object({ data: z.string() }) });

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

/** Returns null for a body that can never become a valid envelope, so the caller can acknowledge it. */
export const decodePushBody = (body: unknown): EventEnvelope | null => {
  const push = PushBodySchema.safeParse(body);
  if (!push.success) return null;
  const json = parseJson(
    Buffer.from(push.data.message.data, "base64").toString("utf8"),
  );
  const envelope = EventEnvelope.safeParse(json);
  return envelope.success ? envelope.data : null;
};

export type ConsumeResult = "processed" | "duplicate" | "ignored" | "rejected";

/**
 * Idempotent event consumer: each event id is recorded in `processed_events` in the same
 * transaction as the handler's side effects, so redelivered events are no-ops.
 * Unknown/unhandled event types are acknowledged and ignored. An event from a producer that may not
 * send it, or with an invalid payload, is `rejected`: acknowledged and logged, because redelivery
 * would fail the same way and block the producer's outbox.
 */
export const createEventConsumer = (opts: {
  db: Db;
  handlers: EventHandlers;
  logger: Logger;
}) => {
  return async (envelope: EventEnvelope): Promise<ConsumeResult> => {
    if (!isKnownEventType(envelope.type)) return "ignored";
    const handler = opts.handlers[envelope.type] as
      EventHandler<EventType> | undefined;
    if (!handler) return "ignored";
    const event = { eventId: envelope.id, type: envelope.type };
    if (!isAllowedProducer(envelope.type, envelope.source)) {
      opts.logger.error(
        { ...event, source: envelope.source },
        "event rejected: producer not allowed",
      );
      return "rejected";
    }
    const parsed = EventPayloads[envelope.type].safeParse(envelope.data);
    if (!parsed.success) {
      opts.logger.error(
        {
          ...event,
          issues: parsed.error.issues.map((i) => ({
            path: i.path.join("."),
            code: i.code,
          })),
        },
        "event rejected: invalid payload",
      );
      return "rejected";
    }
    const { data } = parsed;
    return opts.db.transaction(async (tx) => {
      const inserted = await tx
        .insert(processedEvents)
        .values({ eventId: envelope.id, type: envelope.type })
        .onConflictDoNothing()
        .returning({ id: processedEvents.eventId });
      if (inserted.length === 0) return "duplicate";
      await handler(tx, { ...envelope, data } as EventEnvelope<
        EventPayload<EventType>
      >);
      opts.logger.info(
        { eventId: envelope.id, type: envelope.type },
        "event processed",
      );
      return "processed";
    });
  };
};

export type EventConsumer = ReturnType<typeof createEventConsumer>;

export const pruneProcessedEvents = async (db: Db, before: Date) =>
  (
    await db
      .delete(processedEvents)
      .where(lt(processedEvents.processedAt, before))
      .returning({ id: processedEvents.eventId })
  ).length;
