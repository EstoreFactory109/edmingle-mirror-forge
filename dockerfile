# -------- Base Stage --------
    FROM node:22.17.1 AS base
    WORKDIR /app
    
    # Install pnpm
    RUN npm install -g pnpm@9.12.3
    
    # -------- Build Stage --------
    FROM base AS build
    WORKDIR /app
    
    # Build args for frontend environment variables
    ARG VITE_API_BASE_URL
    ARG VITE_GOOGLE_CLIENT_ID
    ARG VITE_API_BASE
    # Microsoft Clarity project id. Unset = no session replay in the build.
    ARG VITE_CLARITY_PROJECT_ID
    
    # Make them available during the Vite build
    ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
    ENV VITE_GOOGLE_CLIENT_ID=${VITE_GOOGLE_CLIENT_ID}
    ENV VITE_API_BASE=${VITE_API_BASE}
    ENV VITE_CLARITY_PROJECT_ID=${VITE_CLARITY_PROJECT_ID}
    
    # Debug: Log whether Google Client ID is set
    RUN if [ -z "$VITE_GOOGLE_CLIENT_ID" ] || [ "$VITE_GOOGLE_CLIENT_ID" = "your-google-client-id-here" ]; then \
        echo "⚠️  WARNING: VITE_GOOGLE_CLIENT_ID is not set or is using placeholder value"; \
    else \
        echo "✅ VITE_GOOGLE_CLIENT_ID is configured (length: $(echo -n "$VITE_GOOGLE_CLIENT_ID" | wc -c))"; \
    fi
    
    # Copy package files for backend
    COPY package.json ./
    COPY pnpm-lock.yaml* ./
    COPY tsconfig.json ./
    
    # Install backend dependencies
    RUN pnpm install --no-frozen-lockfile || npm install
    
    # Copy server source
    COPY server ./server
    
    # Build backend
    RUN pnpm run build || npm run build
    
    # Build the frontend
    WORKDIR /app/client
    # Copy client files
    COPY client/package.json ./
    COPY client/pnpm-lock.yaml* ./
    # Install client dependencies
    RUN pnpm install --no-frozen-lockfile || npm install
    # Copy rest of client files
    COPY client ./
    # Build client
    RUN pnpm run build || npm run build
    
    # Go back to app root
    WORKDIR /app
    
    
    # -------- Production Stage --------
    FROM node:22.17.1-alpine AS production
    WORKDIR /app
    
    # Set timezone to Asia/Kolkata
    RUN apk add --no-cache tzdata
    ENV TZ=Asia/Kolkata
    
    # Install pnpm
    RUN npm install -g pnpm@9.12.3
    
    # Copy package files
    COPY package.json ./
    COPY pnpm-lock.yaml* ./
    
    # Install only production dependencies
    RUN pnpm install --prod --no-frozen-lockfile || npm install --production
    
    # Copy built files from build stage
    COPY --from=build /app/server/dist ./server/dist
    COPY --from=build /app/client/dist ./client/dist

    # Runtime config files the AI services dynamically import via `await import()`.
    # tsup cannot bundle dynamic imports, so these must be present on disk at
    # process.cwd() (which is /app under WORKDIR): the student AI loads the student
    # catalog and the admin AI loads the admin catalog. BOTH are required — omitting
    # the admin one makes admin "pmate" fail with "Could not determine the service."
    COPY student-portal-services.config.js ./
    COPY admin-portal-services.config.js ./
    
    # Create public directory for serving static files
    RUN mkdir -p server/public && cp -r client/dist/* server/public/
    
    EXPOSE 3000
    
    # Start the application
    CMD ["node", "-r", "tsconfig-paths/register", "server/dist/index.js"]
    