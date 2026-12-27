FROM node:24-bookworm-slim AS build
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /build/dist ./dist
COPY server.mjs ./
RUN mkdir -p /app/cards && chown node:node /app/cards
USER node
ENV HOST=0.0.0.0 PORT=4173 CARD_DIR=/app/cards
EXPOSE 4173
CMD ["node","server.mjs"]
