# ==============================================================================
# MiniLoad Logistics Platform — Multi-Stage Production Dockerfile
# Stage 1 (Builder): Compiles Vite React PWA bundle
# Stage 2 (Runtime): Minimal Node 22 Alpine image with non-root user + healthcheck
# ==============================================================================

# --- STAGE 1: Frontend Build ---
FROM node:22-alpine AS frontend-builder
WORKDIR /app

COPY package.json ./
COPY miniload-frontend/package.json ./miniload-frontend/
COPY miniload-backend/package.json ./miniload-backend/

RUN npm ci --workspace=miniload-frontend --include=dev

COPY miniload-frontend ./miniload-frontend
RUN npm run build --workspace=miniload-frontend

# --- STAGE 2: Production Runtime ---
FROM node:22-alpine AS production
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

COPY package.json ./
COPY miniload-backend/package.json ./miniload-backend/

RUN npm ci --omit=dev --workspace=miniload-backend \
 && npm cache clean --force

COPY miniload-backend ./miniload-backend
COPY --from=frontend-builder /app/miniload-frontend/dist ./miniload-frontend/dist

# Enforce least-privilege non-root container user
RUN chown -R node:node /app
USER node

EXPOSE 3000

HEALTHCHECK --interval=20s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health/live || exit 1

CMD ["node", "miniload-backend/server.js"]
