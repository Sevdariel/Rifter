FROM node:26.8.1-bookworm-slim AS build
RUN npm i -g pnpm@12.15.0
WORKDIR /app

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/web/package.json apps/web/
COPY packages/analysis/package.json packages/analysis/
RUN pnpm install --frozen-lockfile --filter @rifter/web...

COPY packages/analysis packages/analysis
# Topological order: the workspace dependency builds in its own layer, so web
# source edits do not recompile it.
RUN pnpm -C packages/analysis build

COPY apps/web apps/web
RUN pnpm -C apps/web build

FROM nginx:1.29-alpine
COPY --from=build /app/apps/web/dist/web/browser /usr/share/nginx/html
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
