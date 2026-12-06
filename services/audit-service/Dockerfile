FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json* tsconfig.base.json ./
COPY packages/contracts/package.json packages/contracts/tsconfig.json packages/contracts/
COPY services/audit-service/package.json services/audit-service/tsconfig.json services/audit-service/
RUN npm ci --workspace=@loghunt/contracts --workspace=@loghunt/audit-service --include-workspace-root=false
COPY packages/contracts/src packages/contracts/src
COPY services/audit-service/src services/audit-service/src
RUN npm run build --workspace=@loghunt/audit-service

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/contracts ./packages/contracts
COPY --from=builder /app/services/audit-service/dist ./services/audit-service/dist
COPY --from=builder /app/services/audit-service/migrations ./services/audit-service/migrations
COPY --from=builder /app/services/audit-service/package.json ./services/audit-service/package.json
USER node
EXPOSE 3003
CMD ["node", "services/audit-service/dist/server.js"]
