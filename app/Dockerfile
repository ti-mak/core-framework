# Core Framework (self-hosted): builds the open-source editor from a pinned commit,
# then serves it with the frameworks library page from nginx.

# ---- 1. Build the editor (packages/www of CoreBunch/Core-Framework, MIT) ----
FROM oven/bun:1.3 AS editor
ARG CF_REPO=https://github.com/CoreBunch/Core-Framework.git
# Pinned so a rebuild gives the same editor; change it to update (see README).
ARG CF_COMMIT=b61291b3a1ce9a88825cc66e13f9f8c749c99a7a
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /src
RUN git init -q && git remote add origin "$CF_REPO" \
 && git fetch -q --depth 1 origin "$CF_COMMIT" && git checkout -q FETCH_HEAD
RUN bun install --frozen-lockfile --ignore-scripts
WORKDIR /src/packages/www
# Served under /editor/ so the library can live at the site root.
RUN bunx vite build --base /editor/ --outDir /out/editor
RUN find /src -path "*fontsource-variable/inter/files/inter-latin-wght-normal.woff2" -print -quit | xargs -I{} cp {} /out/inter.woff2 && test -s /out/inter.woff2 \
 && cp /src/LICENSE /out/editor/LICENSE.txt

# ---- 2. Serve ----
FROM nginx:1.29-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=editor /out/editor /usr/share/nginx/html/editor
COPY --from=editor /out/inter.woff2 /usr/share/nginx/html/fonts/inter.woff2
COPY public/ /usr/share/nginx/html/
HEALTHCHECK --interval=10s --timeout=3s --retries=5 CMD wget -qO- http://127.0.0.1/health >/dev/null || exit 1
