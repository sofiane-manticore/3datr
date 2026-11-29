# Debian (glibc) et non Alpine : onnxruntime-node, qui calcule les vecteurs sémantiques, n'existe pas pour musl.
FROM node:22-bookworm-slim AS base
RUN corepack enable
WORKDIR /app

FROM base AS build
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/web/package.json apps/web/
COPY apps/api/package.json apps/api/
COPY packages/core/package.json packages/core/
COPY packages/content/package.json packages/content/
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build
RUN pnpm deploy --filter @3datr/api --prod --legacy /out/api \
  # Binaires onnxruntime des autres systèmes : ~220 Mo inutiles dans l'image.
  && find /out/api/node_modules -type d \( -path '*/onnxruntime-node/bin/napi-v*/darwin' -o -path '*/onnxruntime-node/bin/napi-v*/win32' \) -prune -exec rm -rf {} +

# Modèle de vecteurs (multilingual-e5-small, ~120 Mo) embarqué dans l'image : rien à télécharger au démarrage.
# Si Hugging Face ne répond pas pendant le build, le conteneur le téléchargera à son premier démarrage.
FROM build AS modele
ENV MODELES_DIR=/modeles
RUN mkdir -p /modeles && (node apps/api/dist/cli/telecharger-modele.js || echo "Modèle non téléchargé pendant le build, il le sera au démarrage.")

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production PORT=3000 WEB_DIST=/app/web MODELES_DIR=/app/modeles
WORKDIR /app
COPY --from=build /out/api ./api
COPY --from=build /app/apps/api/dist ./api/dist
COPY --from=build /app/apps/web/dist/client ./web
COPY --from=modele --chown=node:node /modeles ./modeles
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "api/dist/server.js"]
