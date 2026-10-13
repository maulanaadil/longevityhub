import { z } from "zod";
import { HubStatus, HubTimezone, Role } from "./enums";

/**
 * Integration events. Payloads carry IDs and statuses only — never PII
 * (no names, phone numbers, identity numbers, addresses).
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
  // identity-service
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
  // every service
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
  type in EventPayloads;

/** Pub/Sub topic per producing service. */
export const topicFor = (source: string) => `${source}-events`;
