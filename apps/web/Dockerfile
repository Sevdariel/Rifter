FROM node:26.8.1-bookworm-slim AS build
RUN npm i -g pnpm@12.15.0
WORKDIR /app

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/web/package.json apps/web/
COPY packages/analysis/package.json packages/analysis/
COPY packages/design-tokens/package.json packages/design-tokens/
COPY packages/ui/package.json packages/ui/
RUN pnpm install --frozen-lockfile --filter @rifter/web...

COPY packages/analysis packages/analysis
COPY packages/design-tokens packages/design-tokens
COPY packages/ui packages/ui
# Topological order: the workspace dependency builds in its own layer, so web
# source edits do not recompile it.
RUN pnpm -C packages/analysis build && pnpm -C packages/design-tokens build && pnpm -C packages/ui build

COPY apps/web apps/web
RUN pnpm -C apps/web build

FROM nginx:1.29-alpine
COPY --from=build /app/apps/web/dist/web/browser /usr/share/nginx/html
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY apps/web/docker/40-write-config.sh /docker-entrypoint.d/40-write-config.sh
RUN chmod +x /docker-entrypoint.d/40-write-config.sh
EXPOSE 80
