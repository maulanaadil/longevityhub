# Shared multi-stage image for every service (P1-A10).
#   docker build --build-arg SERVICE=identity-service --build-arg SERVICE_DIR=services/identity-service -t identity-service .
#   docker build --build-arg SERVICE=gateway --build-arg SERVICE_DIR=apps/gateway -t gateway .
ARG BUN_VERSION=1.3.14

FROM oven/bun:${BUN_VERSION} AS pruner
ARG SERVICE
WORKDIR /repo
COPY . .
RUN bunx turbo prune ${SERVICE} --docker

FROM oven/bun:${BUN_VERSION} AS builder
ARG SERVICE
WORKDIR /repo
COPY --from=pruner /repo/out/json/ .
RUN bun install --frozen-lockfile --ignore-scripts
COPY --from=pruner /repo/out/full/ .
RUN bunx turbo run build --filter=${SERVICE}
# runtime dependencies only
RUN rm -rf node_modules */*/node_modules && bun install --frozen-lockfile --production --ignore-scripts

FROM node:24-slim AS runtime
ARG SERVICE_DIR
ENV NODE_ENV=production
WORKDIR /repo
COPY --from=builder --chown=node:node /repo /repo
WORKDIR /repo/${SERVICE_DIR}
USER node
EXPOSE 8080
CMD ["node", "dist/index.mjs"]
