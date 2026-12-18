# Nitro Legends game server (Colyseus + shared Rapier physics) for Fly.io or any Docker host.
# Build from the repository root:  docker build -f deploy/Dockerfile -t nitro-legends-server .
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY tsconfig.json ./
COPY shared ./shared
COPY server ./server
RUN npm run build:server

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8080 SERVE_CLIENT=0
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY --from=build /app/dist/server ./dist/server
EXPOSE 8080
USER node
CMD ["node", "dist/server/index.js"]
