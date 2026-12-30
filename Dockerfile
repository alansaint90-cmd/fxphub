FROM node:22-alpine AS deps
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS builder
WORKDIR /app

ENV NEXT_TELEMETRY_DISABLED=1

COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000

COPY --from=deps /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/src/lib/db ./src/lib/db
COPY --from=builder /app/scripts ./scripts
COPY --from=builder /app/docs/smart-ia ./docs/smart-ia
COPY package.json package-lock.json next.config.ts drizzle.config.ts tsconfig.json ./

EXPOSE 3000

CMD ["npm", "start"]
