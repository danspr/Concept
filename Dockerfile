# ---- Build Stage ----
FROM node:22-alpine AS builder

WORKDIR /app

# Install native toolchain required to compile better-sqlite3 on Alpine
RUN apk add --no-cache python3 make g++

COPY package.json ./
RUN npm install --no-audit --no-fund

COPY . .

ENV NODE_ENV=production
RUN npm run build

# ---- Runtime Stage ----
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production \
    PORT=3000 \
    DATABASE_PATH=/app/data/concept.db \
    DISABLE_HMR=true

# Install su-exec so the entrypoint can fix bind-mount permissions and drop to the node user
RUN apk add --no-cache su-exec

# Copy compiled frontend and runtime dependencies/source (server.ts runs via tsx)
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server.ts ./server.ts
COPY --from=builder /app/server ./server
COPY --from=builder /app/src/types.ts ./src/types.ts
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh

# Create persistent data directory owned by the non-root node user
RUN mkdir -p /app/data && chmod +x /usr/local/bin/docker-entrypoint.sh && chown -R node:node /app

EXPOSE 3000

VOLUME ["/app/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/auth/status').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["./node_modules/.bin/tsx", "server.ts"]
