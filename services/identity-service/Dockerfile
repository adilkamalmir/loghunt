FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY scripts/build-service.mjs ./scripts/build-service.mjs
COPY packages/contracts/package.json packages/contracts/tsconfig.json packages/contracts/
COPY services/api-gateway/package.json services/api-gateway/
COPY services/identity-service/package.json services/identity-service/tsconfig.json services/identity-service/
COPY services/records-service/package.json services/records-service/
COPY services/audit-service/package.json services/audit-service/
RUN npm ci
COPY packages/contracts/src packages/contracts/src
COPY services/identity-service/src services/identity-service/src
COPY services/identity-service/migrations services/identity-service/migrations
RUN npm run build --workspace=@loghunt/identity-service

FROM node:22-alpine AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/contracts/package.json packages/contracts/
COPY services/api-gateway/package.json services/api-gateway/
COPY services/identity-service/package.json services/identity-service/
COPY services/records-service/package.json services/records-service/
COPY services/audit-service/package.json services/audit-service/
RUN npm ci --omit=dev --workspace=@loghunt/contracts --workspace=@loghunt/identity-service --include-workspace-root=false

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=builder /app/services/identity-service/dist ./services/identity-service/dist
COPY --from=builder /app/services/identity-service/migrations ./services/identity-service/migrations
COPY --from=builder /app/services/identity-service/package.json ./services/identity-service/package.json
USER node
EXPOSE 3001
CMD ["node", "services/identity-service/dist/server.js"]
