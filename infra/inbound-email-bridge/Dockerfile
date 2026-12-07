FROM node:22-alpine
WORKDIR /app
COPY package.json gmail-pubsub-handler.mjs ./
USER node
CMD ["node", "gmail-pubsub-handler.mjs"]
