/**
 * Creates topics and push subscriptions on the local Pub/Sub emulator
 * (`docker compose --profile pubsub up`), mirroring production:
 *   identity-service-events (no consumer yet)
 *   member-service-events   → notification-service /internal/events
 *
 * Run: PUBSUB_EMULATOR_HOST=localhost:8085 bun run --cwd packages/events dev:pubsub
 * Then set EVENT_TRANSPORT=pubsub and GCP_PROJECT_ID=longevityhub-local in identity-service and member-service.
 * (Push endpoints use host.docker.internal because the emulator runs in Docker.)
 */
import { PubSub } from "@google-cloud/pubsub";

const projectId = process.env.GCP_PROJECT_ID ?? "longevityhub-local";
if (!process.env.PUBSUB_EMULATOR_HOST)
  throw new Error("Set PUBSUB_EMULATOR_HOST=localhost:8085");
const pubsub = new PubSub({ projectId });

const wiring: { topic: string; consumer?: string; endpoint?: string }[] = [
  { topic: "identity-service-events" },
  {
    topic: "member-service-events",
    consumer: "notification-service",
    endpoint: "http://host.docker.internal:8083/internal/events",
  },
];

for (const w of wiring) {
  const [topic] = await pubsub.topic(w.topic).get({ autoCreate: true });
  if (!w.consumer || !w.endpoint) {
    console.log(`✓ ${w.topic} (no subscription)`);
    continue;
  }
  const name = `${w.consumer}--${w.topic}`;
  const [exists] = await pubsub.subscription(name).exists();
  if (!exists) {
    await topic.createSubscription(name, {
      pushConfig: { pushEndpoint: w.endpoint },
    });
  }
  console.log(`✓ ${w.topic} → ${name} → ${w.endpoint}`);
}
