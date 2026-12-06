FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json* tsconfig.base.json ./
COPY packages/contracts/package.json packages/contracts/tsconfig.json packages/contracts/
COPY services/api-gateway/package.json services/api-gateway/tsconfig.json services/api-gateway/
RUN npm ci --workspace=@loghunt/contracts --workspace=@loghunt/api-gateway --include-workspace-root=false
COPY packages/contracts/src packages/contracts/src
COPY services/api-gateway/src services/api-gateway/src
RUN npm run build --workspace=@loghunt/api-gateway

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/contracts ./packages/contracts
COPY --from=builder /app/services/api-gateway/dist ./services/api-gateway/dist
COPY --from=builder /app/services/api-gateway/package.json ./services/api-gateway/package.json
USER node
EXPOSE 3000
CMD ["node", "services/api-gateway/dist/server.js"]
