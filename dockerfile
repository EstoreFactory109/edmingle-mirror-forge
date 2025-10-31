FROM node:22.17.1 AS base
WORKDIR /app
RUN corepack enable

COPY package.json pnpm-lock.yaml tsconfig.json ./
COPY server ./server
COPY client ./client


# Build stage

FROM base AS build
WORKDIR /app

# Install root dependencies (server)
RUN pnpm install --frozen-lockfile

# Build frontend (React) - install and build in client directory
WORKDIR /app/client
RUN pnpm install --frozen-lockfile
RUN pnpm run build

# Return to root for backend build
WORKDIR /app

# Build backend (TypeScript)
RUN pnpm run build


#  Production stage

FROM node:22.17.1-alpine AS production
WORKDIR /app
RUN corepack enable

# Copy necessary files
COPY package.json pnpm-lock.yaml ./
COPY --from=build /app/server/dist ./server/dist
COPY --from=build /app/client/dist ./client/dist
COPY --from=build /app/server/.env ./server/.env

# Install only production dependencies
RUN pnpm install --prod --frozen-lockfile

EXPOSE 3000
CMD ["pnpm", "start"]
