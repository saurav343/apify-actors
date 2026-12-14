FROM node:24.24.0-bookworm-slim
WORKDIR /home/node/actor
ENV NODE_ENV=production
RUN chown node:node /home/node/actor
COPY --chown=node:node package*.json ./
USER node
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY --chown=node:node .actor ./.actor
COPY --chown=node:node main.mjs ./
CMD ["node", "main.mjs"]
