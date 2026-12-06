FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY scripts/build-service.mjs ./scripts/build-service.mjs
COPY packages/contracts/package.json packages/contracts/tsconfig.json packages/contracts/
COPY services/api-gateway/package.json services/api-gateway/tsconfig.json services/api-gateway/
COPY services/identity-service/package.json services/identity-service/
COPY services/records-service/package.json services/records-service/
COPY services/audit-service/package.json services/audit-service/
RUN npm ci
COPY packages/contracts/src packages/contracts/src
COPY services/api-gateway/src services/api-gateway/src
RUN npm run build --workspace=@loghunt/api-gateway

FROM node:22-alpine AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/contracts/package.json packages/contracts/
COPY services/api-gateway/package.json services/api-gateway/
COPY services/identity-service/package.json services/identity-service/
COPY services/records-service/package.json services/records-service/
COPY services/audit-service/package.json services/audit-service/
RUN npm ci --omit=dev --workspace=@loghunt/contracts --workspace=@loghunt/api-gateway --include-workspace-root=false

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=builder /app/services/api-gateway/dist ./services/api-gateway/dist
COPY --from=builder /app/services/api-gateway/package.json ./services/api-gateway/package.json
USER node
EXPOSE 3000
CMD ["node", "services/api-gateway/dist/server.js"]
