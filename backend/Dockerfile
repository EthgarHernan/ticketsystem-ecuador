FROM node:20-bookworm-slim AS base

WORKDIR /app

RUN apt-get update -y \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm install

COPY prisma ./prisma
RUN npx prisma generate

COPY server.js ./
COPY src ./src
COPY nodemon.json ./nodemon.json

FROM base AS development

ENV NODE_ENV=development

EXPOSE 3001

CMD ["npm", "run", "dev"]

FROM base AS production-deps

ENV NODE_ENV=production

RUN npm prune --omit=dev

FROM node:20-bookworm-slim AS production

WORKDIR /app

RUN apt-get update -y \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production

COPY --from=production-deps /app/node_modules ./node_modules
COPY --from=production-deps /app/package*.json ./
COPY --from=production-deps /app/prisma ./prisma
COPY --from=production-deps /app/server.js ./server.js
COPY --from=production-deps /app/src ./src

EXPOSE 3001

CMD ["npm", "start"]
