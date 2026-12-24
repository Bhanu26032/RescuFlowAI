FROM node:24-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY next.config.mjs postcss.config.mjs tsconfig*.json ./
COPY src/ ./src/
RUN npm run build:release && npm prune --omit=dev --ignore-scripts --no-audit --no-fund

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000
COPY --from=build /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/.next ./.next
COPY --from=build /app/dist ./dist
COPY package.json next.config.mjs ./
COPY scripts/start-web.mjs scripts/start-worker.mjs scripts/check-service.mjs scripts/check-judging.mjs scripts/migrate.mjs scripts/create-operator.mjs scripts/seed-workstation.mjs scripts/load-judge-pilot.mjs ./scripts/
COPY supabase/migrations/*.sql ./supabase/migrations/
USER node
EXPOSE 3000
CMD ["node","scripts/start-web.mjs"]
