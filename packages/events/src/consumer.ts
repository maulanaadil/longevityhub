import {
  EventEnvelope,
  EventPayloads,
  isKnownEventType,
  type EventPayload,
  type EventType,
} from "@repo/contracts";
import {
  AppError,
  processedEvents,
  type Db,
  type Logger,
  type Tx,
} from "@repo/service-kit";
import type { PushBody } from "./transport";

export type EventHandler<T extends EventType> = (
  tx: Tx,
  event: EventEnvelope<EventPayload<T>>,
) => Promise<void>;

export type EventHandlers = { [K in EventType]?: EventHandler<K> };

export const decodePushBody = (body: unknown): EventEnvelope => {
  const push = body as PushBody;
  if (!push?.message?.data)
    throw new AppError("VALIDATION_FAILED", { detail: "Invalid push body" });
  const json = JSON.parse(
    Buffer.from(push.message.data, "base64").toString("utf8"),
  ) as unknown;
  return EventEnvelope.parse(json) as EventEnvelope;
};

/**
 * Idempotent event consumer: each event id is recorded in `processed_events` in the same
 * transaction as the handler's side effects, so redelivered events are no-ops.
 * Unknown/unhandled event types are acknowledged and ignored.
 */
export const createEventConsumer = (opts: {
  db: Db;
  handlers: EventHandlers;
  logger: Logger;
}) => {
  return async (
    envelope: EventEnvelope,
  ): Promise<"processed" | "duplicate" | "ignored"> => {
    if (!isKnownEventType(envelope.type)) return "ignored";
    const handler = opts.handlers[envelope.type] as
      EventHandler<EventType> | undefined;
    if (!handler) return "ignored";
    const data = EventPayloads[envelope.type].parse(envelope.data);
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
