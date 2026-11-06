import { PubSub, type Topic } from "@google-cloud/pubsub";
import type { EventEnvelope } from "@repo/contracts";
import type { Logger } from "@repo/service-kit";

export interface EventTransport {
  publish(topic: string, envelope: EventEnvelope): Promise<void>;
}

/** Pub/Sub push-subscription request body. */
export interface PushBody {
  message: {
    data: string;
    attributes?: Record<string, string>;
    messageId?: string;
  };
  subscription?: string;
}

export const toPushBody = (envelope: EventEnvelope): PushBody => ({
  message: {
    data: Buffer.from(JSON.stringify(envelope)).toString("base64"),
    attributes: { type: envelope.type, source: envelope.source },
    messageId: envelope.id,
  },
  subscription: "direct",
});

/** Google Cloud Pub/Sub (also works against the emulator via PUBSUB_EMULATOR_HOST). */
export const pubSubTransport = (opts: {
  projectId: string;
}): EventTransport => {
  const client = new PubSub({ projectId: opts.projectId });
  const topics = new Map<string, Topic>();
  return {
    async publish(topicName, envelope) {
      let topic = topics.get(topicName);
      if (!topic) {
        topic = client.topic(topicName);
        topics.set(topicName, topic);
      }
      await topic.publishMessage({
        data: Buffer.from(JSON.stringify(envelope)),
        attributes: {
          type: envelope.type,
          source: envelope.source,
          ...(envelope.traceparent
            ? { traceparent: envelope.traceparent }
            : {}),
        },
      });
    },
  };
};

/**
 * Local development without Pub/Sub: POSTs the push body directly to subscriber URLs
 * (`EVENT_HTTP_SUBSCRIBERS`), mimicking push subscriptions. There is no dead-letter topic, so an
 * event the subscriber rejects (422) is logged and dropped rather than blocking the outbox.
 */
export const httpTransport = (opts: {
  subscribers: string[];
  logger: Logger;
}): EventTransport => ({
  async publish(_topic, envelope) {
    for (const url of opts.subscribers) {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-internal-caller": envelope.source,
        },
        body: JSON.stringify(toPushBody(envelope)),
        signal: AbortSignal.timeout(5000),
      });
      if (res.status === 422) {
        opts.logger.error(
          { url, eventId: envelope.id, type: envelope.type },
          "subscriber rejected event; dropped",
        );
        continue;
      }
      if (!res.ok) throw new Error(`subscriber ${url} responded ${res.status}`);
    }
  },
});

export const memoryTransport = () => {
  const published: { topic: string; envelope: EventEnvelope }[] = [];
  const transport: EventTransport = {
    async publish(topic, envelope) {
      published.push({ topic, envelope });
    },
  };
  return { transport, published };
};

export const logTransport = (logger: Logger): EventTransport => ({
  async publish(topic, envelope) {
    logger.debug(
      { topic, type: envelope.type, id: envelope.id },
      "event (not delivered)",
    );
  },
});
