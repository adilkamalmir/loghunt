FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json* tsconfig.base.json ./
COPY packages/contracts/package.json packages/contracts/tsconfig.json packages/contracts/
COPY services/identity-service/package.json services/identity-service/tsconfig.json services/identity-service/
RUN npm ci --workspace=@loghunt/contracts --workspace=@loghunt/identity-service --include-workspace-root=false
COPY packages/contracts/src packages/contracts/src
COPY services/identity-service/src services/identity-service/src
RUN npm run build --workspace=@loghunt/identity-service

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/contracts ./packages/contracts
COPY --from=builder /app/services/identity-service/dist ./services/identity-service/dist
COPY --from=builder /app/services/identity-service/migrations ./services/identity-service/migrations
COPY --from=builder /app/services/identity-service/package.json ./services/identity-service/package.json
USER node
EXPOSE 3001
CMD ["node", "services/identity-service/dist/server.js"]
