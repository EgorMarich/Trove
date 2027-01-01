FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY tsconfig.json .eslintrc.js .prettierrc.json ./
COPY src ./src
RUN pnpm build && test -f dist/server.mjs

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --prod --frozen-lockfile
COPY --from=build /app/dist ./dist
COPY db ./db
COPY scripts/migrate.mjs scripts/migration-runner.mjs scripts/check-release.mjs ./scripts/
COPY scripts-migrate.sh ./scripts-migrate.sh
RUN chmod +x ./scripts-migrate.sh
EXPOSE 3001
USER node
CMD ["node", "dist/server.mjs"]
