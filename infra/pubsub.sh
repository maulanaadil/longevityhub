#!/usr/bin/env bash
# Pub/Sub wiring from docs/architecture/infrastructure.md: one topic per producer, a dead-letter topic
# each, and notification-service's push subscription. Safe to re-run; it updates what already exists.
#
# Needs the Cloud Run services and the sa-* service accounts to exist.
# Usage: PROJECT_ID=longevityhub-staging infra/pubsub.sh
set -euo pipefail

: "${PROJECT_ID:?set PROJECT_ID}"
REGION="${REGION:-asia-southeast2}"
MAX_DELIVERY_ATTEMPTS="${MAX_DELIVERY_ATTEMPTS:-5}"

sa() { echo "serviceAccount:$1@${PROJECT_ID}.iam.gserviceaccount.com"; }
PROJECT_NUMBER="$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')"
PUBSUB_AGENT="serviceAccount:service-${PROJECT_NUMBER}@gcp-sa-pubsub.iam.gserviceaccount.com"
PUSH_SA="sa-pubsub-push@${PROJECT_ID}.iam.gserviceaccount.com"
g=(--project "$PROJECT_ID" --quiet)

ensure_topic() {
  gcloud pubsub topics describe "$1" "${g[@]}" >/dev/null 2>&1 ||
    gcloud pubsub topics create "$1" "${g[@]}"
}

for producer in identity-service member-service; do
  topic="${producer}-events"
  ensure_topic "$topic"
  ensure_topic "${topic}-dlq"
  gcloud pubsub topics add-iam-policy-binding "$topic" "${g[@]}" \
    --member "$(sa "sa-${producer}")" --role roles/pubsub.publisher >/dev/null
  # A topic without a subscription discards messages, so dead letters need one to be kept for replay.
  gcloud pubsub subscriptions describe "${topic}-dlq--hold" "${g[@]}" >/dev/null 2>&1 ||
    gcloud pubsub subscriptions create "${topic}-dlq--hold" "${g[@]}" \
      --topic "${topic}-dlq" --message-retention-duration 7d --expiration-period never
  gcloud pubsub topics add-iam-policy-binding "${topic}-dlq" "${g[@]}" \
    --member "$PUBSUB_AGENT" --role roles/pubsub.publisher >/dev/null
done

# Pub/Sub signs push requests as sa-pubsub-push; notification-service checks that OIDC token.
gcloud iam service-accounts add-iam-policy-binding "$PUSH_SA" "${g[@]}" \
  --member "$PUBSUB_AGENT" --role roles/iam.serviceAccountTokenCreator >/dev/null
gcloud run services add-iam-policy-binding notification-service "${g[@]}" --region "$REGION" \
  --member "serviceAccount:${PUSH_SA}" --role roles/run.invoker >/dev/null

NOTIFICATION_URL="$(gcloud run services describe notification-service "${g[@]}" \
  --region "$REGION" --format='value(status.url)')"
SUBSCRIPTION="notification-service--member-service-events"
# A rejected event answers 422, so after MAX_DELIVERY_ATTEMPTS it moves to the dead-letter topic.
delivery=(
  --push-endpoint "${NOTIFICATION_URL}/internal/events"
  --push-auth-service-account "$PUSH_SA"
  --push-auth-token-audience "$NOTIFICATION_URL"
  --dead-letter-topic member-service-events-dlq
  --max-delivery-attempts "$MAX_DELIVERY_ATTEMPTS"
  --min-retry-delay 10s
  --max-retry-delay 600s
  --ack-deadline 30
)
if gcloud pubsub subscriptions describe "$SUBSCRIPTION" "${g[@]}" >/dev/null 2>&1; then
  gcloud pubsub subscriptions update "$SUBSCRIPTION" "${g[@]}" "${delivery[@]}"
else
  gcloud pubsub subscriptions create "$SUBSCRIPTION" "${g[@]}" \
    --topic member-service-events \
    --message-filter 'attributes.type = "notification.requested.v1"' \
    "${delivery[@]}"
fi
gcloud pubsub subscriptions add-iam-policy-binding "$SUBSCRIPTION" "${g[@]}" \
  --member "$PUBSUB_AGENT" --role roles/pubsub.subscriber >/dev/null

echo "✓ member-service-events → ${SUBSCRIPTION} → ${NOTIFICATION_URL}/internal/events (dead letters: member-service-events-dlq)"
