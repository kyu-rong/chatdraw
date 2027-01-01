# Build from the root of the repository: docker build -f apps/server/Dockerfile .
FROM node:24-alpine AS build
WORKDIR /repo
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile --filter @chatdraw/server... --filter chatdraw-workspace
RUN pnpm exec vp -C apps/server pack
RUN pnpm --filter @chatdraw/server deploy --prod --legacy /app

# Runs before a new version starts: docker build --target migrate
FROM build AS migrate
WORKDIR /repo/apps/server
CMD ["pnpm", "exec", "prisma", "db", "migrate", "--no-advance-ref"]

FROM node:24-alpine
WORKDIR /app
COPY --from=build /app/node_modules node_modules
COPY --from=build /repo/apps/server/dist dist
COPY --from=build /app/package.json .
USER node
CMD ["node", "dist/main.js"]
