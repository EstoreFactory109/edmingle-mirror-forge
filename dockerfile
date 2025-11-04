# -------- Base Stage --------
    FROM node:22.17.1 AS base
    WORKDIR /app
    RUN corepack enable
    # Install specific pnpm version that matches the lockfile
    RUN corepack prepare pnpm@9.12.3 --activate
    
    # Copy root package files
    COPY package.json pnpm-lock.yaml tsconfig.json ./
    COPY server ./server
    
    
    # -------- Build Stage --------
    FROM base AS build
    WORKDIR /app
    
    # Build args for frontend environment variables (from GitHub Actions)
    ARG VITE_API_BASE_URL
    ARG VITE_GOOGLE_CLIENT_ID
    ARG VITE_API_BASE
    
    # Make them available during the Vite build
    ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
    ENV VITE_GOOGLE_CLIENT_ID=${VITE_GOOGLE_CLIENT_ID}
    ENV VITE_API_BASE=${VITE_API_BASE}
    
    # Debug: Log whether Google Client ID is set (without exposing the value)
    RUN if [ -z "$VITE_GOOGLE_CLIENT_ID" ] || [ "$VITE_GOOGLE_CLIENT_ID" = "your-google-client-id-here" ]; then \
        echo "⚠️  WARNING: VITE_GOOGLE_CLIENT_ID is not set or is using placeholder value"; \
    else \
        echo "✅ VITE_GOOGLE_CLIENT_ID is configured (length: $(echo -n "$VITE_GOOGLE_CLIENT_ID" | wc -c))"; \
    fi
    
    # Install dependencies for backend
    RUN pnpm install --frozen-lockfile
    
    # Build the frontend
    WORKDIR /app/client
    # Copy client package files first for better caching
    COPY client/package.json client/pnpm-lock.yaml ./
    # Install client dependencies (client has its own package.json and lockfile)
    RUN pnpm install --frozen-lockfile
    # Copy rest of client files for build
    COPY client ./
    RUN pnpm run build
    
    # Build the backend
    WORKDIR /app
    RUN pnpm run build
    
    
    # -------- Production Stage --------
    FROM node:22.17.1-alpine AS production
    WORKDIR /app
    RUN corepack enable
    # Install specific pnpm version that matches the lockfile
    RUN corepack prepare pnpm@9.12.3 --activate
    
    # Copy only necessary files from build stage
    COPY package.json pnpm-lock.yaml ./
    COPY --from=build /app/server/dist ./server/dist
    COPY --from=build /app/client/dist ./client/dist
    
    # Install only production dependencies
    RUN pnpm install --prod --frozen-lockfile
    
    EXPOSE 3000
    
    # Start the application
    CMD ["pnpm", "start"]
    