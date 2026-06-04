FROM node:22.21.1-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/backend/package.json apps/backend/package.json
COPY apps/frontend/package.json apps/frontend/package.json
RUN npm ci

FROM node:22.21.1-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/backend apps/backend
RUN npm --workspace @jira-project-assistant/backend run build

FROM node:22.21.1-alpine AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/backend/package.json apps/backend/package.json
RUN npm ci --omit=dev --workspace @jira-project-assistant/backend --include-workspace-root=false

FROM node:22.21.1-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node apps/backend/package.json apps/backend/package.json
COPY --chown=node:node --from=prod-deps /app/node_modules ./node_modules
COPY --chown=node:node --from=build /app/apps/backend/dist apps/backend/dist
EXPOSE 4000
USER node
CMD ["npm", "--workspace", "@jira-project-assistant/backend", "run", "start"]
