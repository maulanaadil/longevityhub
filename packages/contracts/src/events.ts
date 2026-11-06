import { z } from "zod";
import { HubStatus, HubTimezone, NotificationType, Role } from "./enums";
import { NotificationTarget } from "./program";

/**
 * Integration events. Payloads never carry PII (no names, phone numbers, identity numbers,
 * addresses) or health status; notification copy is lock-screen safe for the same reason.
 */
export const EventActor = z.object({
  userId: z.uuid().nullable(),
  role: z.string().nullable(),
});
export type EventActor = z.infer<typeof EventActor>;

export const EventEnvelope = z.object({
  id: z.uuid(),
  type: z.string(),
  source: z.string(),
  occurredAt: z.iso.datetime({ offset: true }),
  aggregateId: z.string(),
  aggregateVersion: z.number().int(),
  hubId: z.uuid().nullable(),
  actor: EventActor,
  traceparent: z.string().optional(),
  data: z.unknown(),
});
export type EventEnvelope<T = unknown> = Omit<
  z.infer<typeof EventEnvelope>,
  "data"
> & {
  data: T;
};

const HubPayload = z.object({
  hubId: z.uuid(),
  code: z.string(),
  name: z.string(),
  timezone: HubTimezone,
  status: HubStatus,
});

export const EventPayloads = {
  "user.registered.v1": z.object({ userId: z.uuid() }),
  "user.invited.v1": z.object({
    userId: z.uuid(),
    role: Role,
    hubId: z.uuid().nullable(),
  }),
  "user.activated.v1": z.object({ userId: z.uuid() }),
  "user.deactivated.v1": z.object({ userId: z.uuid(), reason: z.string() }),
  "hub.created.v1": HubPayload,
  "hub.updated.v1": HubPayload,
  "role.assigned.v1": z.object({
    assignmentId: z.uuid(),
    userId: z.uuid(),
    role: Role,
    hubId: z.uuid().nullable(),
  }),
  "role.revoked.v1": z.object({
    assignmentId: z.uuid(),
    userId: z.uuid(),
    role: Role,
    hubId: z.uuid().nullable(),
  }),
  "notification.requested.v1": z.object({
    userIds: z.array(z.uuid()).min(1),
    hubId: z.uuid().nullable(),
    type: NotificationType,
    title: z.string().min(1).max(120),
    body: z.string().min(1).max(1000),
    target: NotificationTarget.nullable(),
  }),
  "audit.recorded.v1": z.object({
    auditId: z.uuid(),
    action: z.string(),
    entity: z.string(),
    entityId: z.string(),
    reason: z.string().nullable(),
  }),
} as const;

export type EventType = keyof typeof EventPayloads;
export type EventPayload<T extends EventType> = z.infer<
  (typeof EventPayloads)[T]
>;

export const isKnownEventType = (type: string): type is EventType =>
  Object.hasOwn(EventPayloads, type);

/**
 * Consumers reject an event whose envelope `source` is not listed here. Defence in depth: in GCP,
 * publish permission on each service's topic is the real control.
 */
export const EventProducers = {
  "user.registered.v1": ["identity-service"],
  "user.invited.v1": ["identity-service"],
  "user.activated.v1": ["identity-service"],
  "user.deactivated.v1": ["identity-service"],
  "hub.created.v1": ["identity-service"],
  "hub.updated.v1": ["identity-service"],
  "role.assigned.v1": ["identity-service"],
  "role.revoked.v1": ["identity-service"],
  "notification.requested.v1": ["member-service"],
  "audit.recorded.v1": ["identity-service", "member-service"],
} as const satisfies { [K in EventType]: readonly string[] };

export const isAllowedProducer = (type: EventType, source: string) => {
  const producers: readonly string[] = EventProducers[type];
  return producers.includes(source);
};

/** Pub/Sub topic per producing service. */
export const topicFor = (source: string) => `${source}-events`;
