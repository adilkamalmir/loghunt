FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json* tsconfig.base.json ./
COPY packages/contracts/package.json packages/contracts/tsconfig.json packages/contracts/
COPY services/records-service/package.json services/records-service/tsconfig.json services/records-service/
RUN npm ci --workspace=@loghunt/contracts --workspace=@loghunt/records-service --include-workspace-root=false
COPY packages/contracts/src packages/contracts/src
COPY services/records-service/src services/records-service/src
RUN npm run build --workspace=@loghunt/records-service

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/contracts ./packages/contracts
COPY --from=builder /app/services/records-service/dist ./services/records-service/dist
COPY --from=builder /app/services/records-service/migrations ./services/records-service/migrations
COPY --from=builder /app/services/records-service/package.json ./services/records-service/package.json
USER node
EXPOSE 3002
CMD ["node", "services/records-service/dist/server.js"]
