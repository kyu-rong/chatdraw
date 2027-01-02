# Build from the root of the repository: docker build -f apps/server/Dockerfile .
FROM node:24-alpine AS build
WORKDIR /repo
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile --filter @chatdraw/server... --filter @chatdraw/web... --filter chatdraw-workspace
RUN pnpm server:build
RUN pnpm --filter @chatdraw/server deploy --prod --legacy /app

FROM node:24-alpine
WORKDIR /app
COPY --from=build /app/node_modules node_modules
COPY --from=build /repo/apps/server/dist dist
COPY --from=build /app/package.json .
# For prisma db migrate, which runs before a new version starts
COPY --from=build /repo/apps/server/prisma.config.ts .
COPY --from=build /repo/apps/server/prisma prisma
COPY --from=build /repo/apps/server/migrations migrations
ENV DO_NOT_TRACK=1
USER node
CMD ["node", "dist/main.js"]
