FROM node:26.15.1-bookworm-slim AS build
WORKDIR /app
# compila o better-sqlite3 quando não há binário pronto para este Node
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:26.15.1-bookworm-slim
WORKDIR /app
ENV NPM_CONFIG_UPDATE_NOTIFIER=false NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 TZ=America/Sao_Paulo
COPY --from=build --chown=node:node /app ./
RUN mkdir -p data && chown node:node data
USER node
EXPOSE 3080
# faz uma cópia do banco e sobe o app
CMD ["sh", "-c", "node_modules/.bin/tsx scripts/backup.ts; exec node_modules/.bin/next start -H 0.0.0.0 -p 3080"]
