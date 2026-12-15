# Build from the repository root with -f tradie-mate-api/Dockerfile.
FROM node:22-bookworm-slim AS builder

WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/domain/package.json packages/domain/
COPY packages/contracts/package.json packages/contracts/
COPY tradie-mate-api/package.json tradie-mate-api/
RUN npm ci --workspace @tradiemate/domain --workspace @tradiemate/contracts \
    --workspace tradie-mate-api --include=dev --no-audit --no-fund

COPY packages/domain/ packages/domain/
COPY packages/contracts/ packages/contracts/
COPY tradie-mate-api/ tradie-mate-api/
RUN npm run build --workspace @tradiemate/domain \
    && npm run build --workspace @tradiemate/contracts \
    && npm run build --workspace tradie-mate-api

FROM node:22-bookworm-slim AS runtime

COPY --from=builder /app /app

WORKDIR /app/tradie-mate-api
ENV NODE_ENV=production
USER node

FROM runtime AS worker
CMD ["node", "dist/queues/worker.js"]

FROM runtime AS runner
EXPOSE 3000

CMD ["node", "dist/server.js"]
